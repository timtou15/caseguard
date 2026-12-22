import { h, icon, badge, card, fmt, toast, emptyState, PRIORITY_TONE, STATUS_TONE, SLA_TONE, RISK_TONE } from '../ui/dom.js';
import { meter } from '../ui/charts.js';
import { slaStatus, formatDuration, SLA_POLICY } from '../engine/sla.js';
import { renderTemplate } from '../engine/text.js';
import {
  getState, caseById, customerById, transactionsOf, caseRisk, agentById, agents, currentAgent,
  assign, setPriority, reply, addNote, requestInfo, escalate, resolve, reopen, FourEyesError,
} from '../store.js';
import { MACROS, POLICIES, PRIORITIES, ESCALATION_TEAMS } from '../data/content.js';
import { t, getLang } from '../i18n.js';
import { ruleEvidence, flaggedTransactions } from './shared.js';
import { initials } from './dashboard.js';
import { caseSubject, caseDescription, noteText, subjectSearchText } from '../ui/case-text.js';

const RISK_TYPES = new Set(['transaction_alert', 'kyc_review', 'chargeback']);
const MIN_JUSTIFICATION = 30;

/** Per-case drafts so typed text survives re-renders and navigation. */
const drafts = new Map();
const draftOf = (id) => {
  if (!drafts.has(id)) drafts.set(id, { mode: 'reply', text: '', macro: '', decision: '', policy: '', justification: '', approver: '', team: '', reason: '', escalateOpen: false, errors: {} });
  return drafts.get(id);
};

const rerender = () => window.dispatchEvent(new Event('caseguard:render'));

export function renderCase(id) {
  const c = caseById(id);
  if (!c) {
    return h('div', { class: 'page' }, emptyState(t('case.notFound', { id })), h('a', { class: 'btn', href: '#/queue' }, t('case.back')));
  }
  const now = Date.now();
  const customer = customerById(c.customerId);
  const txs = transactionsOf(customer.id);
  const risk = caseRisk(c);
  const sla = slaStatus(c, now);
  const draft = draftOf(c.id);
  const isMine = c.assignee === currentAgent.id;

  return h('div', { class: 'page' },
    h('a', { class: 'back', href: '#/queue' }, icon('arrowLeft', 16), t('case.back')),
    h('header', { class: 'case-header' },
      h('div', null,
        h('p', { class: 'case-header__id mono' }, c.id, ' · ', t(`type.${c.type}`), ' · ', t(`channel.${c.channel}`)),
        h('h1', { class: 'page__title' }, caseSubject(c)),
        h('div', { class: 'case-header__badges' },
          badge(t(`status.${c.status}`), STATUS_TONE[c.status]),
          badge(c.priority, PRIORITY_TONE[c.priority]),
          badge(`${t('risk.short')} ${risk.score}`, RISK_TONE[risk.level]),
          c.escalationTeam ? badge(t(`team.${c.escalationTeam}`), 'orange') : null,
          c.tags.map((tag) => badge(`#${t(`tag.${tag}`)}`, 'neutral')),
        ),
      ),
      h('div', { class: 'case-header__actions' },
        h('label', { class: 'field field--inline' },
          h('span', { class: 'field__label' }, t('case.priority')),
          h('select', {
            class: 'input input--select', disabled: c.status === 'resolved',
            onChange: (e) => { setPriority(c.id, e.target.value); toast(t('case.priorityToast', { p: e.target.value })); },
          }, PRIORITIES.map((p) => h('option', { value: p, selected: p === c.priority }, p))),
        ),
        !isMine && c.status !== 'resolved'
          ? h('button', { class: 'btn', onClick: () => { assign(c.id); toast(t('case.assignedToast')); } }, icon('user', 16), t('case.assignMe'))
          : null,
        c.status === 'resolved'
          ? h('button', { class: 'btn', onClick: () => { reopen(c.id); toast(t('case.reopenedToast'), 'info'); } }, icon('refresh', 16), t('case.reopen'))
          : null,
      ),
    ),

    h('div', { class: 'case-grid' },
      h('div', { class: 'case-main' },
        timeline(c, customer),
        c.status === 'resolved' ? resolutionSummary(c) : [composer(c, customer, draft), decisionPanel(c, risk, draft)],
      ),
      h('aside', { class: 'case-side' },
        slaCard(c, sla, now),
        riskCard(risk),
        customerCard(customer),
      ),
    ),
    transactionsCard(txs, risk),
  );
}

// Timeline ---------------------------------------------------------------------------
function timeline(c, customer) {
  const events = getState().data.audit
    .filter((e) => e.caseId === c.id && !['replied', 'note_added', 'info_requested'].includes(e.action))
    .map((e) => ({ ts: e.ts, kind: 'event', e }));
  const entries = [
    ...c.notes.map((n) => ({ ts: n.ts, kind: n.kind, n })),
    ...events,
  ].sort((a, b) => a.ts - b.ts);

  return card(t('case.conversation'), h('ol', { class: 'timeline' },
    h('li', { class: 'timeline__item timeline__item--customer' },
      h('div', { class: 'timeline__head' },
        h('span', { class: 'avatar avatar--sm avatar--customer' }, initials(customer.name)),
        h('strong', null, customer.name), h('span', { class: 'muted small' }, fmt.dateTime(c.createdAt))),
      h('p', { class: 'timeline__body' }, caseDescription(c))),
    entries.map((entry) => {
      if (entry.kind === 'event') {
        const { e } = entry;
        return h('li', { class: 'timeline__item timeline__item--event' },
          h('span', { class: 'timeline__dot' }),
          h('span', { class: 'small' }, auditText(e)),
          h('span', { class: 'muted small' }, fmt.dateTime(e.ts)));
      }
      const { n } = entry;
      const author = agentById(n.author);
      return h('li', { class: ['timeline__item', n.kind === 'note' ? 'timeline__item--note' : 'timeline__item--reply'] },
        h('div', { class: 'timeline__head' },
          h('span', { class: 'avatar avatar--sm' }, initials(author?.name ?? '?')),
          h('strong', null, author?.name ?? n.author),
          badge(t(n.kind === 'note' ? 'case.internalNote' : 'case.replySent'), n.kind === 'note' ? 'warning' : 'accent'),
          h('span', { class: 'muted small' }, fmt.dateTime(n.ts))),
        h('p', { class: 'timeline__body' }, noteText(n)));
    }),
  ));
}

export function auditText(e) {
  const actor = e.actor === 'system' ? t('audit.system') : agentById(e.actor)?.name ?? e.actor;
  const d = { ...e.details };
  if (d.assignee) d.assignee = agentById(d.assignee)?.name ?? d.assignee;
  if (d.team) d.team = t(`team.${d.team}`);
  if (d.decision) d.decision = t(`decision.${d.decision}`);
  if (d.channel) d.channel = t(`channel.${d.channel}`);
  if (d.secondApprover) d.secondApprover = agentById(d.secondApprover)?.name;
  if (d.rule) d.rule = t(`rule.${d.rule}.name`);
  const base = t(`audit.action.${e.action}`, d);
  return `${actor} · ${base}${e.details.secondApprover ? ` · ${t('audit.fourEyes', d)}` : ''}`;
}

// Composer ---------------------------------------------------------------------------
function composer(c, customer, draft) {
  const macros = MACROS.filter((m) => !m.types.length || m.types.includes(c.type));
  const lang = getLang();
  const vars = {
    customer: { firstName: customer.firstName, name: customer.name },
    agent: { name: currentAgent.name },
    case: { id: c.id, slaText: formatDuration(SLA_POLICY[c.priority].resolution * 60_000) },
  };
  const missing = renderTemplate(draft.text, vars).missing;

  const textarea = h('textarea', {
    class: 'input textarea', rows: 7, id: `composer-${c.id}`,
    placeholder: draft.mode === 'reply' ? t('case.replyPlaceholder') : t('case.notePlaceholder'),
    'aria-label': t('case.message'),
    onInput: (e) => { draft.text = e.target.value; },
  }, draft.text);

  const send = () => {
    const text = draft.text.trim();
    if (!text) return toast(t('case.emptyMessage'), 'danger');
    const { missing: gaps } = renderTemplate(text, vars);
    if (gaps.length) return toast(t('case.missingFields', { fields: gaps.join(', ') }), 'danger');
    if (draft.mode === 'reply') reply(c.id, text, draft.macro || null);
    else addNote(c.id, text);
    toast(draft.mode === 'reply' ? t('case.replyToast') : t('case.noteToast'));
    draft.text = '';
    draft.macro = '';
    rerender();
  };

  return card(null, h('div', { class: 'composer' },
    h('div', { class: 'segmented', role: 'tablist' },
      ['reply', 'note'].map((mode) => h('button', {
        class: ['segmented__btn', draft.mode === mode ? 'is-active' : null], role: 'tab', 'aria-selected': String(draft.mode === mode),
        onClick: () => { draft.mode = mode; rerender(); },
      }, t(mode === 'reply' ? 'case.tabReply' : 'case.tabNote'))),
    ),
    draft.mode === 'reply'
      ? h('label', { class: 'field' },
          h('span', { class: 'field__label' }, t('case.macro')),
          h('select', {
            class: 'input input--select',
            onChange: (e) => {
              const macro = MACROS.find((m) => m.id === e.target.value);
              draft.macro = e.target.value;
              if (macro) draft.text = renderTemplate(macro.body[lang], vars).text;
              rerender();
            },
          },
            h('option', { value: '' }, t('case.macroPick')),
            macros.map((m) => h('option', { value: m.id, selected: m.id === draft.macro }, m.title[lang]))))
      : null,
    textarea,
    missing.length ? h('p', { class: 'form-error' }, icon('alert', 14), t('case.missingFields', { fields: missing.join(', ') })) : null,
    h('div', { class: 'composer__actions' },
      h('span', { class: 'muted small' }, draft.mode === 'reply' ? t('case.replyHint') : t('case.noteHint')),
      h('button', { class: 'btn btn--primary', onClick: send }, icon('send', 16), t(draft.mode === 'reply' ? 'case.send' : 'case.saveNote')),
    ),
  ));
}

// Decision ---------------------------------------------------------------------------
function decisionPanel(c, risk, draft) {
  const decisions = RISK_TYPES.has(c.type) ? ['approved', 'declined', 'restricted'] : ['solved', 'declined'];
  const policies = POLICIES.filter((p) => !p.type.length || p.type.includes(c.type));
  const needsFourEyes = draft.decision === 'approved' && risk.level === 'critical';
  const approvers = agents.filter((a) => a.id !== currentAgent.id && a.role !== 'analyst');
  const err = draft.errors;
  const recommendation = t(`recommendation.${risk.recommendation}`);

  const field = (label, control, error) => h('label', { class: 'field' }, h('span', { class: 'field__label' }, label), control, error ? h('span', { class: 'form-error' }, error) : null);

  const submitResolve = () => {
    draft.errors = {};
    if (!draft.decision) draft.errors.decision = t('form.required');
    if (!draft.policy) draft.errors.policy = t('form.required');
    if (draft.justification.trim().length < MIN_JUSTIFICATION) draft.errors.justification = t('form.minChars', { n: MIN_JUSTIFICATION });
    if (needsFourEyes && !draft.approver) draft.errors.approver = t('form.required');
    if (Object.keys(draft.errors).length) return rerender();
    try {
      resolve(c.id, { decision: draft.decision, policy: draft.policy, justification: draft.justification.trim(), secondApprover: needsFourEyes ? draft.approver : null });
      drafts.delete(c.id);
      toast(t('case.resolvedToast', { id: c.id }));
    } catch (e) {
      if (e instanceof FourEyesError) {
        draft.errors.approver = t('case.fourEyesError');
        rerender();
      } else throw e;
    }
  };

  const submitEscalation = () => {
    draft.errors = {};
    if (!draft.team) draft.errors.team = t('form.required');
    if (draft.reason.trim().length < MIN_JUSTIFICATION) draft.errors.reason = t('form.minChars', { n: MIN_JUSTIFICATION });
    if (Object.keys(draft.errors).length) return rerender();
    escalate(c.id, draft.team, draft.reason.trim());
    draft.team = '';
    draft.reason = '';
    toast(t('case.escalatedToast'), 'info');
  };

  const submitRequestInfo = () => {
    const macro = MACROS.find((m) => m.id === 'request_docs');
    const customer = customerById(c.customerId);
    const text = renderTemplate(macro.body[getLang()], { customer, agent: currentAgent, case: { id: c.id } }).text;
    requestInfo(c.id, text);
    toast(t('case.infoRequestedToast'), 'info');
  };

  return card(t('case.decision'), h('div', { class: 'decision' },
    h('div', { class: ['callout', `callout--${RISK_TONE[risk.level]}`] },
      icon('shield', 18),
      h('div', null,
        h('strong', null, t('case.engineSays', { rec: recommendation })),
        h('p', { class: 'small' }, t(`recommendation.${risk.recommendation}.hint`)))),

    h('div', { class: 'form-grid' },
      field(t('case.outcome'), h('select', {
        class: 'input input--select',
        onChange: (e) => { draft.decision = e.target.value; rerender(); },
      }, h('option', { value: '' }, t('form.choose')), decisions.map((d) => h('option', { value: d, selected: d === draft.decision }, t(`decision.${d}`)))), err.decision),
      field(t('case.policy'), h('select', {
        class: 'input input--select',
        onChange: (e) => { draft.policy = e.target.value; },
      }, h('option', { value: '' }, t('form.choose')), policies.map((p) => h('option', { value: p.id, selected: p.id === draft.policy }, `${p.id} · ${t(`policy.${p.id}`)}`))), err.policy),
    ),

    needsFourEyes
      ? h('div', { class: 'callout callout--danger' },
          icon('alert', 18),
          h('div', { class: 'grow' },
            h('strong', null, t('case.fourEyesTitle')),
            h('p', { class: 'small' }, t('case.fourEyesText')),
            field(t('case.secondApprover'), h('select', {
              class: 'input input--select',
              onChange: (e) => { draft.approver = e.target.value; },
            }, h('option', { value: '' }, t('form.choose')), approvers.map((a) => h('option', { value: a.id, selected: a.id === draft.approver }, `${a.name} · ${t(`role.${a.role}`)}`))), err.approver)))
      : null,

    field(t('case.justification'), h('textarea', {
      class: 'input textarea', rows: 4, placeholder: t('case.justificationPlaceholder'),
      onInput: (e) => { draft.justification = e.target.value; },
    }, draft.justification), err.justification),

    h('div', { class: 'decision__actions' },
      h('button', { class: 'btn btn--primary', onClick: submitResolve }, icon('check', 16), t('case.resolve')),
      c.status !== 'pending_customer' && RISK_TYPES.has(c.type)
        ? h('button', { class: 'btn', onClick: submitRequestInfo }, t('case.requestInfo'))
        : null,
    ),

    h('details', { class: 'escalate', open: draft.escalateOpen || !!(err.team || err.reason), onToggle: (e) => { draft.escalateOpen = e.target.open; } },
      h('summary', null, icon('flag', 16), t('case.escalate')),
      h('div', { class: 'form-grid' },
        field(t('case.team'), h('select', {
          class: 'input input--select',
          onChange: (e) => { draft.team = e.target.value; },
        }, h('option', { value: '' }, t('form.choose')), ESCALATION_TEAMS.map((x) => h('option', { value: x, selected: x === draft.team }, t(`team.${x}`)))), err.team),
      ),
      field(t('case.escalationReason'), h('textarea', {
        class: 'input textarea', rows: 3, placeholder: t('case.escalationPlaceholder'),
        onInput: (e) => { draft.reason = e.target.value; },
      }, draft.reason), err.reason),
      h('button', { class: 'btn btn--warning', onClick: submitEscalation }, t('case.escalateBtn')),
    ),
  ));
}

function resolutionSummary(c) {
  const resolver = agentById(c.assignee);
  return card(t('case.resolution'), h('dl', { class: 'dl' },
    h('dt', null, t('case.outcome')), h('dd', null, badge(t(`decision.${c.decision}`), c.decision === 'approved' || c.decision === 'solved' ? 'success' : 'danger')),
    h('dt', null, t('case.policy')), h('dd', null, c.policy ? `${c.policy} · ${t(`policy.${c.policy}`)}` : '—'),
    h('dt', null, t('case.resolvedBy')), h('dd', null, resolver?.name ?? '—'),
    h('dt', null, t('case.resolvedAt')), h('dd', null, fmt.dateTime(c.resolvedAt)),
    h('dt', null, t('case.contacts')), h('dd', null, String(c.contacts)),
    h('dt', null, 'CSAT'), h('dd', null, c.csat ? `${'★'.repeat(c.csat)}${'☆'.repeat(5 - c.csat)}` : t('case.noCsat')),
  ));
}

// Sidebar cards ------------------------------------------------------------------------
function slaCard(c, sla, now) {
  const timer = (label, tm) => {
    const ratio = tm.elapsed / tm.target;
    const text = tm.open
      ? tm.remaining >= 0 ? t('sla.dueIn', { time: formatDuration(tm.remaining) }) : t('sla.overdueBy', { time: formatDuration(-tm.remaining) })
      : t('sla.doneIn', { time: formatDuration(tm.elapsed) });
    return h('div', { class: 'sla-timer' },
      h('div', { class: 'sla-timer__head' }, h('span', null, label), badge(t(`sla.state.${tm.state}`), SLA_TONE[tm.state])),
      meter(Math.min(ratio, 1), 1, SLA_TONE[tm.state], label),
      h('p', { class: 'small muted' }, text, ' · ', t('sla.target'), ' ', formatDuration(tm.target)));
  };
  return card(t('case.sla'), [
    timer(t('sla.firstResponse'), sla.firstResponse),
    timer(t('sla.resolution'), sla.resolution),
    h('p', { class: 'small muted' }, t('case.created'), ' ', fmt.dateTime(c.createdAt), ' (', fmt.relative(c.createdAt, now), ')'),
  ]);
}

function riskCard(risk) {
  return card(t('case.risk'), [
    h('div', { class: 'risk-score' },
      h('span', { class: ['risk-score__value', `tone-${RISK_TONE[risk.level]}`] }, String(risk.score)),
      h('div', { class: 'grow' },
        badge(t(`risk.level.${risk.level}`), RISK_TONE[risk.level]),
        meter(risk.score, 100, RISK_TONE[risk.level], t('risk.score')))),
    risk.hits.length
      ? h('ul', { class: 'hits' }, risk.hits.map((hit) => h('li', { class: 'hit' },
          h('div', { class: 'hit__head' },
            h('strong', null, t(`rule.${hit.id}.name`)),
            h('span', { class: ['hit__weight', hit.critical ? 'is-critical' : null] }, hit.critical ? t('risk.critical') : `+${hit.weight}`)),
          h('p', { class: 'small muted' }, ruleEvidence(hit)))))
      : h('p', { class: 'small muted' }, t('case.noHits')),
    h('a', { class: 'link small', href: '#/rules' }, t('case.tuneRules')),
  ], h('span', { class: 'muted small', title: t('case.explainable') }, icon('info', 16)));
}

function customerCard(customer) {
  const row = (label, value) => [h('dt', null, label), h('dd', null, value)];
  return card(t('case.customer'), [
    h('div', { class: 'customer' },
      h('span', { class: 'avatar avatar--customer' }, initials(customer.name)),
      h('div', null, h('strong', null, customer.name), h('p', { class: 'small muted mono' }, customer.id))),
    h('dl', { class: 'dl' },
      row(t('customer.email'), customer.email),
      row(t('customer.country'), customer.country),
      row(t('customer.accountAge'), t('customer.days', { n: customer.accountAgeDays })),
      row(t('customer.kyc'), badge(t(`kyc.${customer.kycStatus}`), customer.kycStatus === 'verified' ? 'success' : customer.kycStatus === 'pending' ? 'warning' : 'danger')),
      row(t('customer.occupation'), t(`occupation.${customer.occupation}`)),
      row(t('customer.income'), fmt.money(customer.monthlyIncome)),
      row(t('customer.tier'), t(`tier.${customer.tier}`)),
    ),
  ]);
}

function transactionsCard(txs, risk) {
  const flagged = flaggedTransactions(txs, risk.hits, getState().ruleConfig);
  return card(t('case.transactions', { n: txs.length }), h('div', { class: 'table-wrap' },
    h('table', { class: 'table table--compact' },
      h('thead', null, h('tr', null,
        h('th', null, t('tx.date')), h('th', null, t('tx.direction')), h('th', { class: 'num' }, t('tx.amount')),
        h('th', null, t('tx.counterparty')), h('th', null, t('tx.country')), h('th', null, t('tx.method')), h('th', null, t('tx.flags')))),
      h('tbody', null, txs.map((tx) => {
        const flags = flagged.get(tx.id) ?? [];
        return h('tr', { class: flags.length ? 'is-flagged' : null },
          h('td', { class: 'small' }, fmt.dateTime(tx.ts)),
          h('td', null, badge(t(`tx.${tx.direction}`), tx.direction === 'in' ? 'success' : 'neutral')),
          h('td', { class: 'num mono' }, `${tx.direction === 'out' ? '−' : '+'}${fmt.money(tx.amount)}`),
          h('td', null, tx.counterparty),
          h('td', null, tx.counterpartyCountry),
          h('td', { class: 'small' }, t(`method.${tx.method}`)),
          h('td', null, flags.map((f) => badge(t(`rule.${f}.short`), 'danger'))),
        );
      })),
    ),
  ), h('span', { class: 'muted small' }, t('case.flaggedHint')));
}
