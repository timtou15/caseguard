/**
 * Deterministic synthetic dataset. No real people, companies or transactions.
 *
 * Some customers receive an injected "scenario" (structuring, sanctions near
 * match, pass-through...) so the risk engine has realistic patterns to detect.
 */
import { createRandom } from '../engine/text.js';
import { evaluateRisk, defaultRuleConfig } from '../engine/risk.js';
import { SLA_POLICY } from '../engine/sla.js';
import { AGENTS, WATCHLIST, CURRENT_AGENT_ID } from './content.js';

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

const FIRST_NAMES = ['Ana', 'Lucas', 'Mariana', 'Rafael', 'Sofia', 'Daniel', 'Olivia', 'Liam', 'Aarav', 'Diya', 'Chinedu', 'Amara', 'Carlos', 'Valentina', 'Hannah', 'Felix', 'Miguel', 'Isabela', 'Noah', 'Grace', 'Kenji', 'Yuki', 'Tomás', 'Beatriz', 'Omar', 'Leila', 'Ethan', 'Chloe', 'Mateo', 'Camila'];
const LAST_NAMES = ['Silva', 'Santos', 'Oliveira', 'Costa', 'Smith', 'Johnson', 'Brown', 'Patel', 'Sharma', 'Okafor', 'Adeyemi', 'García', 'Hernández', 'Müller', 'Schmidt', 'Rossi', 'Tanaka', 'Mendes', 'Almeida', 'Walker', 'Nguyen', 'Kowalski', 'Haddad', 'Fernandes', 'Lopez'];
const COUNTRIES = ['BR', 'BR', 'BR', 'US', 'GB', 'PT', 'DE', 'MX', 'IN', 'NG', 'ES', 'CA', 'FR', 'PH'];
const OCCUPATIONS = ['software_engineer', 'teacher', 'nurse', 'student', 'freelancer', 'retail', 'business_owner', 'driver', 'accountant', 'designer'];
const MERCHANTS = ['Lumen Market', 'Blue Harbor Rentals', 'Atlas Freight', 'Pixel Forge Studio', 'Maple Grocers', 'Nimbus Cloud Ltd', 'Casa Verde Imóveis', 'Sunrise Pharmacy', 'Kite Travel', 'Brightpath Academy', 'Iron Peak Gym', 'Coral Telecom'];
const HIGH_RISK = ['KP', 'IR', 'MM', 'SY', 'YE', 'AF'];

const CASE_MIX = [
  ['transaction_alert', 24],
  ['kyc_review', 18],
  ['payment_issue', 18],
  ['account_access', 13],
  ['chargeback', 10],
  ['technical', 10],
  ['trust_safety', 7],
];

const PRIORITY_BY_TYPE = {
  transaction_alert: [['P1', 2], ['P2', 4], ['P3', 3], ['P4', 1]],
  kyc_review: [['P2', 2], ['P3', 5], ['P4', 3]],
  payment_issue: [['P2', 3], ['P3', 5], ['P4', 2]],
  account_access: [['P1', 4], ['P2', 4], ['P3', 2]],
  chargeback: [['P2', 2], ['P3', 5], ['P4', 3]],
  technical: [['P1', 1], ['P2', 3], ['P3', 4], ['P4', 2]],
  trust_safety: [['P1', 2], ['P2', 4], ['P3', 4]],
};

/** Canned case texts, in English. The UI shows them translated (see src/ui/case-text.js). */
export const SUBJECTS = {
  transaction_alert: ['Automated alert: unusual outgoing activity', 'Monitoring alert: rapid movement of funds', 'Alert: transfers to new counterparties', 'Watchlist screening alert on recipient'],
  kyc_review: ['Proof of address review', 'Identity verification failed – manual review', 'Source of funds documents submitted', 'Periodic KYC refresh'],
  payment_issue: ['Transfer delayed for more than 48h', 'Payment returned by recipient bank', 'Wrong amount received by recipient', 'Card payment declined abroad'],
  account_access: ['Locked out after changing phone', 'Suspicious login from new device', '2FA codes not arriving', 'Account takeover reported'],
  chargeback: ['Chargeback dispute – item not received', 'Chargeback – unauthorised card payment', 'Merchant refund not received'],
  technical: ['App crashes when uploading documents', 'API webhook returning HTTP 500', 'Statement export shows wrong balance', 'Push notifications stopped working'],
  trust_safety: ['Report: profile impersonating our brand', 'Scam message reported by customer', 'Phishing link shared in payment reference'],
};

export const DESCRIPTIONS = {
  transaction_alert: 'The monitoring system flagged the recent activity on this account for manual review.',
  kyc_review: 'The customer uploaded documents that need manual verification before limits can be restored.',
  payment_issue: 'The customer says the money has not arrived and the recipient is waiting for it.',
  account_access: 'The customer cannot access the account and is worried about the balance.',
  chargeback: 'A card dispute was opened and evidence must be submitted before the deadline.',
  technical: 'The issue started after the latest app release. The customer shared screenshots and logs.',
  trust_safety: 'A user report was received with screenshots of the conversation.',
};

const SCENARIOS = ['structuring', 'sanctions', 'passthrough', 'new_large', 'velocity', 'income', 'kyc_gap', 'jurisdiction'];
const RISK_TYPES = new Set(['transaction_alert', 'kyc_review', 'chargeback']);

const cents = (r, min, max) => Math.round(r.float(min, max) * 100) / 100;
const pad = (n, size) => String(n).padStart(size, '0');

function makeCustomer(r, i) {
  const first = r.pick(FIRST_NAMES);
  const last = r.pick(LAST_NAMES);
  return {
    id: `CUS-${pad(10000 + i * 7, 5)}`,
    firstName: first,
    name: `${first} ${last}`,
    email: `${first}.${last}`.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '') + '@example.com',
    country: r.pick(COUNTRIES),
    accountAgeDays: Math.round(30 + r.next() ** 1.6 * 1800),
    kycStatus: r.weighted([['verified', 82], ['pending', 12], ['failed', 6]]),
    occupation: r.pick(OCCUPATIONS),
    monthlyIncome: r.pick([1800, 2500, 3200, 4000, 5500, 7000, 9000, 12000]),
    tier: r.chance(0.18) ? 'business' : 'personal',
    scenario: null,
  };
}

function normalTransactions(r, customer, now, nextId) {
  const txs = [];
  const count = r.int(4, 12);
  for (let k = 0; k < count; k++) {
    const out = r.chance(0.6);
    txs.push({
      id: nextId(),
      customerId: customer.id,
      ts: now - r.float(0.2, 29) * DAY,
      direction: out ? 'out' : 'in',
      amount: Math.round(Math.exp(r.float(3, 6.9)) * 100) / 100 + 0.37,
      currency: 'USD',
      counterparty: out ? r.pick(MERCHANTS) : `${r.pick(FIRST_NAMES)} ${r.pick(LAST_NAMES)}`,
      counterpartyCountry: r.pick(COUNTRIES),
      method: r.pick(['bank_transfer', 'card', 'pix', 'wallet']),
    });
  }
  return txs;
}

/** Inject a suspicious pattern for the given scenario. Mutates the customer when needed. */
function scenarioTransactions(r, customer, scenario, now, nextId) {
  const base = (over) => ({
    id: nextId(),
    customerId: customer.id,
    currency: 'USD',
    method: 'bank_transfer',
    counterpartyCountry: customer.country,
    ...over,
  });
  const txs = [];
  switch (scenario) {
    case 'structuring':
      for (let k = 0; k < r.int(3, 5); k++) {
        txs.push(base({ ts: now - r.float(0.3, 6) * DAY, direction: 'out', amount: cents(r, 8600, 9950), counterparty: r.pick(MERCHANTS) }));
      }
      break;
    case 'sanctions': {
      const target = r.pick(['Viktor Drazenco', 'Orion Bay Trading', 'Lazar Petrovanne', 'Northwind Shell Holding Ltd', 'Golden Lantern Export']);
      txs.push(base({ ts: now - r.float(0.5, 5) * DAY, direction: 'out', amount: cents(r, 2400, 7800), counterparty: target, counterpartyCountry: r.pick(['AE', 'CY', 'TR']) }));
      break;
    }
    case 'passthrough': {
      const t0 = now - r.float(2, 10) * DAY;
      const amount = r.pick([15000, 12000, 18500]);
      txs.push(base({ ts: t0, direction: 'in', amount, counterparty: `${r.pick(FIRST_NAMES)} ${r.pick(LAST_NAMES)}` }));
      txs.push(base({ ts: t0 + r.float(3, 30) * HOUR, direction: 'out', amount: Math.round(amount * r.float(0.92, 0.98)), counterparty: r.pick(MERCHANTS), counterpartyCountry: r.pick(HIGH_RISK) }));
      break;
    }
    case 'new_large':
      customer.accountAgeDays = r.int(2, 20);
      for (let k = 0; k < 3; k++) {
        txs.push(base({ ts: now - r.float(0.2, 4) * DAY, direction: 'out', amount: cents(r, 2500, 5200), counterparty: r.pick(MERCHANTS) }));
      }
      break;
    case 'velocity': {
      const t0 = now - r.float(1, 6) * DAY;
      for (let k = 0; k < r.int(12, 18); k++) {
        txs.push(base({ ts: t0 + r.float(0, 20) * HOUR, direction: 'out', amount: cents(r, 40, 300), counterparty: r.pick(MERCHANTS), method: 'card' }));
      }
      break;
    }
    case 'income':
      customer.monthlyIncome = 1800;
      for (let k = 0; k < 4; k++) {
        txs.push(base({ ts: now - r.float(1, 25) * DAY, direction: r.chance(0.5) ? 'in' : 'out', amount: r.pick([3000, 4000, 5000, 6000]), counterparty: r.pick(MERCHANTS) }));
      }
      break;
    case 'kyc_gap':
      customer.kycStatus = r.pick(['pending', 'failed']);
      txs.push(base({ ts: now - r.float(1, 9) * DAY, direction: 'out', amount: cents(r, 1500, 4000), counterparty: r.pick(MERCHANTS) }));
      break;
    case 'jurisdiction':
      txs.push(base({ ts: now - r.float(1, 12) * DAY, direction: 'out', amount: cents(r, 800, 3500), counterparty: `${r.pick(FIRST_NAMES)} ${r.pick(LAST_NAMES)}`, counterpartyCountry: r.pick(HIGH_RISK) }));
      break;
    default:
      break;
  }
  return txs;
}

function decisionFor(r, type, recommendation) {
  if (!RISK_TYPES.has(type)) return 'solved';
  const consistent = r.chance(0.86);
  const map = { approve: 'approved', request_info: r.chance(0.7) ? 'approved' : 'declined', escalate: 'restricted', restrict_escalate: 'restricted' };
  return consistent ? map[recommendation] : r.pick(['approved', 'declined', 'restricted']);
}

/**
 * @param {{seed?: number, now?: number, cases?: number, customers?: number}} options
 */
export function generateDataset({ seed = 2026, now = Date.now(), cases: caseCount = 260, customers: customerCount = 90 } = {}) {
  const r = createRandom(seed);
  let txSeq = 1;
  const nextTxId = () => `TX-${pad(txSeq++, 6)}`;
  const ruleConfig = defaultRuleConfig();

  // Customers and transactions -------------------------------------------------
  const customers = [];
  const transactions = [];
  for (let i = 0; i < customerCount; i++) {
    const customer = makeCustomer(r, i);
    transactions.push(...normalTransactions(r, customer, now, nextTxId));
    if (i % 3 === 0) {
      customer.scenario = SCENARIOS[(i / 3) % SCENARIOS.length];
      transactions.push(...scenarioTransactions(r, customer, customer.scenario, now, nextTxId));
    }
    customers.push(customer);
  }
  const txByCustomer = Object.groupBy
    ? Object.groupBy(transactions, (t) => t.customerId)
    : transactions.reduce((acc, t) => ((acc[t.customerId] ??= []).push(t), acc), {});
  const riskOf = (customer) =>
    evaluateRisk({ customer, transactions: txByCustomer[customer.id] ?? [], now, watchlist: WATCHLIST }, ruleConfig);

  const scenarioCustomers = customers.filter((c) => c.scenario);
  const otherAgents = AGENTS.filter((a) => a.id !== CURRENT_AGENT_ID);

  // Cases ----------------------------------------------------------------------
  // Long tail over 30 days plus today's live inflow, so the queue always has fresh work.
  const createdTimes = [
    ...Array.from({ length: caseCount }, () => now - r.next() ** 1.35 * 30 * DAY),
    ...Array.from({ length: 14 }, () => now - r.float(0.05, 7) * HOUR),
  ].sort((a, b) => a - b);
  const cases = [];
  const audit = [];
  let auditSeq = 1;
  const log = (ts, caseId, actor, action, details = {}) =>
    audit.push({ id: `EV-${pad(auditSeq++, 6)}`, ts, caseId, actor, action, details });

  createdTimes.forEach((createdAt, idx) => {
    const id = `CG-${10421 + idx}`;
    const type = r.weighted(CASE_MIX);
    const customer = RISK_TYPES.has(type) && r.chance(0.7) ? r.pick(scenarioCustomers) : r.pick(customers);
    const priority = r.weighted(PRIORITY_BY_TYPE[type]);
    const sla = SLA_POLICY[priority];
    const ageH = (now - createdAt) / HOUR;
    const risk = riskOf(customer);

    const c = {
      id,
      type,
      subject: r.pick(SUBJECTS[type]),
      description: DESCRIPTIONS[type],
      channel: type === 'transaction_alert' ? 'system' : r.weighted([['email', 4], ['chat', 5], ['phone', 2]]),
      customerId: customer.id,
      priority,
      status: 'new',
      assignee: null,
      createdAt,
      firstResponseAt: null,
      resolvedAt: null,
      contacts: 1,
      escalated: false,
      escalationTeam: null,
      decision: null,
      policy: null,
      csat: null,
      tags: [],
      notes: [],
    };
    log(createdAt, id, 'system', 'created', { channel: c.channel, priority });

    // Decide whether the case is already resolved, based on its age.
    const resolveChance = ageH > 30 ? 0.995 : ageH > 8 ? 0.65 : 0.06;
    const willResolve = r.chance(resolveChance);
    const assignee = r.chance(0.12) ? CURRENT_AGENT_ID : r.pick(otherAgents).id;

    const frFactor = r.chance(0.86) ? r.float(0.1, 0.95) : r.float(1.05, 2.6);
    const frAt = createdAt + sla.firstResponse * MIN * frFactor;
    const resFactor = r.chance(0.84) ? r.float(0.2, 0.97) : r.float(1.05, 2.2);
    const resAt = Math.max(frAt + 5 * MIN, createdAt + sla.resolution * MIN * resFactor);

    const responded = frAt < now && (willResolve || r.chance(0.75));
    if (responded) {
      c.assignee = assignee;
      c.firstResponseAt = frAt;
      c.status = 'in_progress';
      log(frAt - 2 * MIN, id, 'system', 'assigned', { assignee });
      log(frAt, id, assignee, 'replied', {});
    }

    if (RISK_TYPES.has(type) && (risk.level === 'high' || risk.level === 'critical') && responded) {
      c.escalated = true;
      c.escalationTeam = 'fincrime';
    } else if (type === 'technical' && r.chance(0.3) && responded) {
      c.escalated = true;
      c.escalationTeam = 'tier2';
    } else if (type === 'trust_safety' && r.chance(0.35) && responded) {
      c.escalated = true;
      c.escalationTeam = 'trust_safety';
    }
    if (c.escalated) log(frAt + 10 * MIN, id, assignee, 'escalated', { team: c.escalationTeam });

    if (responded && willResolve && resAt < now) {
      c.status = 'resolved';
      c.resolvedAt = resAt;
      c.decision = decisionFor(r, type, risk.recommendation);
      c.contacts = r.chance(0.72) ? 1 : r.int(2, 4);
      if (r.chance(0.55)) {
        const breached = resFactor > 1 || frFactor > 1;
        c.csat = breached
          ? r.weighted([[5, 2], [4, 2], [3, 3], [2, 2], [1, 2]])
          : r.weighted([[5, 52], [4, 26], [3, 10], [2, 6], [1, 6]]);
      }
      c.policy = policyFor(type, risk);
      c.notes.push({
        id: `${id}-n1`,
        ts: resAt,
        author: assignee,
        kind: 'note',
        text: `Reviewed customer profile and last 30 days of activity. Risk score ${risk.score} (${risk.level}). Decision: ${c.decision} under ${c.policy}.`,
      });
      log(resAt, id, assignee, 'resolved', { decision: c.decision, policy: c.policy });
    } else if (responded) {
      c.status = c.escalated ? 'escalated' : r.weighted([['in_progress', 3], ['pending_customer', 2]]);
    }

    if (c.status === 'pending_customer') c.tags.push('waiting_docs');
    if (risk.hits.some((h) => h.id === 'SANCTIONS_MATCH')) c.tags.push('sanctions');
    if (customer.tier === 'business') c.tags.push('business');
    cases.push(c);
  });

  // Make sure the demo analyst has a few live cases in "My cases".
  cases
    .filter((c) => c.status !== 'resolved' && c.assignee && c.assignee !== CURRENT_AGENT_ID)
    .slice(-5)
    .forEach((c) => {
      c.assignee = CURRENT_AGENT_ID;
    });

  // Guarantee showcase cases for the guided tour: live alerts on a sanctions
  // near-match and on a structuring pattern, whatever the random draw was.
  const showcase = [
    { scenario: 'sanctions', type: 'transaction_alert', priority: 'P1', subject: SUBJECTS.transaction_alert[3] },
    { scenario: 'structuring', type: 'transaction_alert', priority: 'P2', subject: SUBJECTS.transaction_alert[0] },
    { scenario: 'passthrough', type: 'kyc_review', priority: 'P2', subject: SUBJECTS.kyc_review[2] },
  ];
  const slots = cases.filter((c) => (c.status === 'new' || c.status === 'in_progress') && !c.escalated).slice(-showcase.length);
  slots.forEach((c, k) => {
    const spec = showcase[k];
    const customer = scenarioCustomers.find((x) => x.scenario === spec.scenario);
    if (!customer) return;
    Object.assign(c, {
      type: spec.type,
      priority: spec.priority,
      subject: spec.subject,
      description: DESCRIPTIONS[spec.type],
      channel: spec.type === 'transaction_alert' ? 'system' : 'email',
      customerId: customer.id,
      tags: spec.scenario === 'sanctions' ? ['sanctions'] : [],
    });
    const created = audit.find((e) => e.caseId === c.id && e.action === 'created');
    created.details = { channel: c.channel, priority: c.priority };
  });

  // QA reviews -------------------------------------------------------------------
  const qaReviews = [];
  const resolved = cases.filter((c) => c.status === 'resolved' && c.assignee !== CURRENT_AGENT_ID);
  for (let k = 0; k < Math.min(26, resolved.length); k++) {
    const c = resolved[Math.floor((k * resolved.length) / 26)];
    const answers = {
      decision: r.chance(0.88) ? 1 : 0,
      justification: r.weighted([[1, 16], [0.5, 3], [0, 1]]),
      documentation: r.weighted([[1, 14], [0.5, 4], [0, 1]]),
      communication: r.weighted([[1, 8], [0.5, 2]]),
      sla: c.resolvedAt - c.createdAt <= SLA_POLICY[c.priority].resolution * MIN ? 1 : 0,
    };
    const reviewerDecision = answers.decision ? c.decision : r.pick(['approved', 'declined', 'restricted', 'solved'].filter((d) => d !== c.decision));
    qaReviews.push({ caseId: c.id, reviewer: c.assignee === 'a6' ? 'a4' : 'a6', agent: c.assignee, ts: c.resolvedAt + r.float(2, 30) * HOUR, answers, agentDecision: c.decision, reviewerDecision });
  }

  return {
    version: 1,
    seed,
    generatedAt: now,
    customers,
    transactions,
    cases,
    audit,
    qaReviews: qaReviews.filter((q) => q.ts < now),
  };
}

function policyFor(type, risk) {
  if (risk.hits.some((h) => h.id === 'SANCTIONS_MATCH') && (type === 'transaction_alert' || type === 'kyc_review')) return 'SAN-01';
  return {
    transaction_alert: risk.hits.some((h) => h.id === 'STRUCTURING') ? 'AML-04' : 'AML-07',
    kyc_review: 'KYC-02',
    chargeback: 'CB-03',
    account_access: 'ATO-01',
    payment_issue: 'PAY-05',
    technical: 'TEC-02',
    trust_safety: 'TS-02',
  }[type];
}

/**
 * Move every timestamp forward so a dataset generated days ago still looks "live".
 * Returns a new object; the input is not modified.
 */
export function rebaseDataset(dataset, now) {
  const delta = now - dataset.generatedAt;
  const shift = (v) => (typeof v === 'number' ? v + delta : v);
  return {
    ...dataset,
    generatedAt: now,
    transactions: dataset.transactions.map((t) => ({ ...t, ts: shift(t.ts) })),
    cases: dataset.cases.map((c) => ({
      ...c,
      createdAt: shift(c.createdAt),
      firstResponseAt: c.firstResponseAt == null ? null : shift(c.firstResponseAt),
      resolvedAt: c.resolvedAt == null ? null : shift(c.resolvedAt),
      notes: c.notes.map((n) => ({ ...n, ts: shift(n.ts) })),
    })),
    audit: dataset.audit.map((e) => ({ ...e, ts: shift(e.ts) })),
    qaReviews: dataset.qaReviews.map((q) => ({ ...q, ts: shift(q.ts) })),
  };
}
