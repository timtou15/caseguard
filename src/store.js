/**
 * Application state: one source of truth, persisted to localStorage.
 * Views read through selectors and change data only through actions, and every
 * action that touches a case writes an entry to the audit trail.
 */
import { generateDataset, rebaseDataset } from './data/seed.js';
import { AGENTS, WATCHLIST, CURRENT_AGENT_ID } from './data/content.js';
import { evaluateRisk, mergeRuleConfig, defaultRuleConfig } from './engine/risk.js';
import { scoreReview } from './engine/qa.js';

const STORAGE_KEY = 'caseguard:v1';
const REBASE_AFTER = 6 * 3_600_000;

const listeners = new Set();
let state;
let riskCache = new Map();

function persist() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Storage full or disabled (private mode): the app keeps working in memory.
  }
}

function emit() {
  persist();
  listeners.forEach((fn) => fn(state));
}

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function initStore(now = Date.now()) {
  let saved = null;
  try {
    saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
  } catch {
    saved = null;
  }
  if (saved?.data?.version === 1) {
    state = { ...saved, ruleConfig: mergeRuleConfig(saved.ruleConfig) };
    if (now - state.data.generatedAt > REBASE_AFTER) state.data = rebaseDataset(state.data, now);
  } else {
    state = { data: generateDataset({ now }), ruleConfig: defaultRuleConfig(), prefs: saved?.prefs ?? {} };
  }
  riskCache = new Map();
  persist();
  return state;
}

export const getState = () => state;

// Selectors -------------------------------------------------------------------------
export const agents = AGENTS;
export const currentAgent = AGENTS.find((a) => a.id === CURRENT_AGENT_ID);
export const agentById = (id) => AGENTS.find((a) => a.id === id);
export const caseById = (id) => state.data.cases.find((c) => c.id === id);
export const customerById = (id) => state.data.customers.find((c) => c.id === id);
export const transactionsOf = (customerId) =>
  state.data.transactions.filter((t) => t.customerId === customerId).sort((a, b) => b.ts - a.ts);

/** Risk of a customer under the current rule configuration (memoised). */
export function riskOf(customerId, config = state.ruleConfig, now = Date.now()) {
  const useCache = config === state.ruleConfig;
  if (useCache && riskCache.has(customerId)) return riskCache.get(customerId);
  const customer = customerById(customerId);
  const result = evaluateRisk({ customer, transactions: transactionsOf(customerId), now, watchlist: WATCHLIST }, config);
  if (useCache) riskCache.set(customerId, result);
  return result;
}
export const caseRisk = (c) => riskOf(c.customerId);

export function qaReviews() {
  return state.data.qaReviews.map((r) => ({ ...r, ...scoreReview(r.answers) }));
}

// Actions ---------------------------------------------------------------------------
let auditSeq = 0;
function log(caseId, action, details = {}) {
  auditSeq++;
  state.data.audit.push({
    id: `EV-${Date.now().toString(36)}-${auditSeq}`,
    ts: Date.now(),
    caseId,
    actor: CURRENT_AGENT_ID,
    action,
    details,
  });
}

function mutateCase(id, fn) {
  const c = caseById(id);
  if (!c) throw new Error(`Case ${id} not found`);
  fn(c);
  emit();
  return c;
}

function addEntry(c, kind, text) {
  c.notes.push({ id: `${c.id}-n${c.notes.length + 1}-${Date.now().toString(36)}`, ts: Date.now(), author: CURRENT_AGENT_ID, kind, text });
}

export function assign(id, agentId = CURRENT_AGENT_ID) {
  return mutateCase(id, (c) => {
    c.assignee = agentId;
    if (c.status === 'new') c.status = 'in_progress';
    log(id, 'assigned', { assignee: agentId });
  });
}

export function setPriority(id, priority) {
  return mutateCase(id, (c) => {
    log(id, 'priority_changed', { from: c.priority, to: priority });
    c.priority = priority;
  });
}

export function reply(id, text, macroId = null) {
  return mutateCase(id, (c) => {
    addEntry(c, 'reply', text);
    if (c.firstResponseAt == null) c.firstResponseAt = Date.now();
    if (!c.assignee) c.assignee = CURRENT_AGENT_ID;
    if (c.status === 'new') c.status = 'in_progress';
    log(id, 'replied', macroId ? { macro: macroId } : {});
  });
}

export function addNote(id, text) {
  return mutateCase(id, (c) => {
    addEntry(c, 'note', text);
    log(id, 'note_added', {});
  });
}

export function requestInfo(id, text) {
  return mutateCase(id, (c) => {
    addEntry(c, 'reply', text);
    if (c.firstResponseAt == null) c.firstResponseAt = Date.now();
    c.status = 'pending_customer';
    if (!c.tags.includes('waiting_docs')) c.tags.push('waiting_docs');
    log(id, 'info_requested', {});
  });
}

export function escalate(id, team, reason) {
  return mutateCase(id, (c) => {
    c.escalated = true;
    c.escalationTeam = team;
    c.status = 'escalated';
    addEntry(c, 'note', reason);
    log(id, 'escalated', { team });
  });
}

export class FourEyesError extends Error {}

/**
 * Resolve a case. A critical-risk case can only be approved with a second,
 * senior approver (four-eyes principle); the approver is written to the audit trail.
 */
export function resolve(id, { decision, policy, justification, secondApprover = null }) {
  const c = caseById(id);
  const risk = caseRisk(c);
  if (decision === 'approved' && risk.level === 'critical') {
    const approver = agentById(secondApprover);
    if (!approver || approver.id === CURRENT_AGENT_ID || approver.role === 'analyst') {
      throw new FourEyesError('four_eyes_required');
    }
  }
  return mutateCase(id, (item) => {
    item.status = 'resolved';
    item.resolvedAt = Date.now();
    if (item.firstResponseAt == null) item.firstResponseAt = item.resolvedAt;
    if (!item.assignee) item.assignee = CURRENT_AGENT_ID;
    item.decision = decision;
    item.policy = policy;
    item.tags = item.tags.filter((tag) => tag !== 'waiting_docs');
    addEntry(item, 'note', justification);
    log(id, 'resolved', { decision, policy, riskScore: risk.score, ...(secondApprover ? { secondApprover } : {}) });
  });
}

export function reopen(id) {
  return mutateCase(id, (c) => {
    c.status = 'in_progress';
    c.resolvedAt = null;
    c.decision = null;
    c.contacts += 1;
    log(id, 'reopened', {});
  });
}

export function updateRule(ruleId, patch) {
  const current = state.ruleConfig[ruleId];
  state.ruleConfig = {
    ...state.ruleConfig,
    [ruleId]: { ...current, ...patch, params: { ...current.params, ...(patch.params ?? {}) } },
  };
  riskCache = new Map();
  log(null, 'rule_changed', { rule: ruleId, ...patch.params, ...(patch.weight != null ? { weight: patch.weight } : {}), ...(patch.enabled != null ? { enabled: patch.enabled } : {}) });
  emit();
}

export function resetRules() {
  state.ruleConfig = defaultRuleConfig();
  riskCache = new Map();
  log(null, 'rules_reset', {});
  emit();
}

export function addQaReview(caseId, answers, reviewerDecision) {
  const c = caseById(caseId);
  state.data.qaReviews.push({ caseId, reviewer: CURRENT_AGENT_ID, agent: c.assignee, ts: Date.now(), answers, agentDecision: c.decision, reviewerDecision });
  log(caseId, 'qa_reviewed', { score: scoreReview(answers).score });
  emit();
}

export function setPref(key, value) {
  state.prefs = { ...state.prefs, [key]: value };
  emit();
}

export function resetDemo() {
  const prefs = state.prefs;
  localStorage.removeItem(STORAGE_KEY);
  initStore();
  state.prefs = prefs;
  emit();
}
