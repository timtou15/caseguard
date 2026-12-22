import { h, icon, badge, card, fmt, toast, emptyState } from '../ui/dom.js';
import { QA_CRITERIA, PASS_MARK, scoreReview, qaSummary } from '../engine/qa.js';
import { getState, qaReviews, caseById, agentById, caseRisk, customerById, addQaReview, agents } from '../store.js';
import { DECISIONS } from '../data/content.js';
import { t } from '../i18n.js';
import { caseSubject, caseDescription, noteText, subjectSearchText } from '../ui/case-text.js';

const rerender = () => window.dispatchEvent(new Event('caseguard:render'));
const form = { caseId: null, answers: {}, reviewerDecision: '' };

function pickNext() {
  const reviewed = new Set(getState().data.qaReviews.map((r) => r.caseId));
  const pool = getState().data.cases.filter((c) => c.status === 'resolved' && !reviewed.has(c.id) && c.notes.length);
  const next = pool[Math.floor(Math.random() * pool.length)];
  form.caseId = next?.id ?? null;
  form.answers = {};
  form.reviewerDecision = next?.decision ?? '';
}

export function renderQa() {
  const reviews = qaReviews().sort((a, b) => b.ts - a.ts);
  const summary = qaSummary(reviews);

  const stat = (label, value, hint) => h('article', { class: 'kpi' },
    h('p', { class: 'kpi__label' }, label), h('p', { class: 'kpi__value' }, value), h('p', { class: 'kpi__hint' }, hint));

  const byAgent = agents
    .map((a) => ({ a, list: reviews.filter((r) => r.agent === a.id) }))
    .filter((x) => x.list.length)
    .map((x) => ({ ...x, s: qaSummary(x.list) }))
    .sort((p, q) => q.s.average - p.s.average);

  return h('div', { class: 'page' },
    h('header', { class: 'page__header' },
      h('div', null,
        h('h1', { class: 'page__title' }, t('qa.title')),
        h('p', { class: 'page__subtitle' }, t('qa.subtitle', { pass: PASS_MARK }))),
      h('button', { class: 'btn btn--primary', onClick: () => { pickNext(); rerender(); } }, icon('check', 16), t('qa.reviewNext')),
    ),
    h('div', { class: 'kpi-grid kpi-grid--4' },
      stat(t('qa.reviews'), fmt.number(summary.count), t('qa.reviewsHint')),
      stat(t('qa.average'), fmt.number(summary.average, 1), t('qa.averageHint')),
      stat(t('qa.passRate'), fmt.pct(summary.passRate), t('qa.passRateHint', { pass: PASS_MARK })),
      stat(t('qa.agreement'), fmt.pct(summary.agreement), t('qa.agreementHint')),
    ),
    form.caseId ? reviewForm() : null,
    h('div', { class: 'grid grid--2-1' },
      card(t('qa.recent'), h('div', { class: 'table-wrap' }, h('table', { class: 'table' },
        h('thead', null, h('tr', null,
          h('th', null, t('qa.case')), h('th', null, t('qa.agent')), h('th', null, t('qa.reviewer')),
          h('th', { class: 'num' }, t('qa.score')), h('th', null, t('qa.result')), h('th', null, t('qa.date')))),
        h('tbody', null, reviews.slice(0, 15).map((r) => h('tr', null,
          h('td', null, h('a', { class: 'mono link', href: `#/case/${r.caseId}` }, r.caseId)),
          h('td', null, agentById(r.agent)?.name ?? '—'),
          h('td', { class: 'small muted' }, agentById(r.reviewer)?.name ?? '—'),
          h('td', { class: 'num mono' }, String(r.score)),
          h('td', null, badge(r.autoFail ? t('qa.autoFail') : r.pass ? t('qa.pass') : t('qa.fail'), r.pass ? 'success' : 'danger')),
          h('td', { class: 'small muted' }, fmt.date(r.ts)))))))),
      card(t('qa.byAgent'), byAgent.length
        ? h('ul', { class: 'agent-qa' }, byAgent.map(({ a, s }) => h('li', null,
            h('span', null, a.name),
            h('span', { class: 'mono' }, fmt.number(s.average, 1)),
            badge(fmt.pct(s.passRate, 0), s.passRate >= 80 ? 'success' : 'warning'))))
        : emptyState(t('qa.none'))),
    ),
  );
}

function reviewForm() {
  const c = caseById(form.caseId);
  const customer = customerById(c.customerId);
  const risk = caseRisk(c);
  const lastNote = [...c.notes].reverse().find((n) => n.kind === 'note');
  const result = scoreReview(form.answers);
  const complete = QA_CRITERIA.every((cr) => form.answers[cr.id] != null) && form.reviewerDecision;

  const option = (criterion, value, label) => h('label', { class: ['choice', form.answers[criterion] === value ? 'is-active' : null] },
    h('input', {
      type: 'radio', name: `qa-${criterion}`, value, checked: form.answers[criterion] === value,
      onChange: () => { form.answers[criterion] = value; rerender(); },
    }), label);

  return card(t('qa.reviewing', { id: c.id }), h('div', { class: 'qa-form' },
    h('div', { class: 'qa-form__case' },
      h('dl', { class: 'dl' },
        h('dt', null, t('qa.subject')), h('dd', null, h('a', { class: 'link', href: `#/case/${c.id}` }, caseSubject(c))),
        h('dt', null, t('case.customer')), h('dd', null, customer.name),
        h('dt', null, t('qa.agent')), h('dd', null, agentById(c.assignee)?.name ?? '—'),
        h('dt', null, t('case.outcome')), h('dd', null, t(`decision.${c.decision}`), ' · ', c.policy ?? ''),
        h('dt', null, t('qa.engine')), h('dd', null, `${risk.score} · ${t(`risk.level.${risk.level}`)} → ${t(`recommendation.${risk.recommendation}`)}`)),
      lastNote ? h('blockquote', { class: 'quote' }, noteText(lastNote)) : null,
    ),
    h('div', { class: 'qa-form__criteria' },
      QA_CRITERIA.map((cr) => h('fieldset', { class: 'criterion' },
        h('legend', null, t(`qa.criterion.${cr.id}`), ' ', h('span', { class: 'muted small' }, `(${cr.weight} pts)`)),
        h('p', { class: 'small muted' }, t(`qa.criterion.${cr.id}.hint`)),
        h('div', { class: 'choices' },
          option(cr.id, 1, t('qa.meets')),
          option(cr.id, 0.5, t('qa.partial')),
          option(cr.id, 0, t('qa.misses'))))),
      h('label', { class: 'field' },
        h('span', { class: 'field__label' }, t('qa.reviewerDecision')),
        h('select', { class: 'input input--select', onChange: (e) => { form.reviewerDecision = e.target.value; } },
          DECISIONS.map((d) => h('option', { value: d, selected: d === form.reviewerDecision }, t(`decision.${d}`))))),
      h('div', { class: 'qa-form__footer' },
        h('div', null,
          h('span', { class: 'qa-score mono' }, String(result.score)), ' / 100 ',
          badge(result.autoFail && form.answers.decision === 0 ? t('qa.autoFail') : result.pass ? t('qa.pass') : t('qa.fail'), result.pass ? 'success' : 'danger')),
        h('div', { class: 'row' },
          h('button', { class: 'btn btn--ghost', onClick: () => { form.caseId = null; rerender(); } }, t('common.cancel')),
          h('button', {
            class: 'btn btn--primary', disabled: !complete,
            onClick: () => { addQaReview(c.id, { ...form.answers }, form.reviewerDecision); toast(t('qa.savedToast', { id: c.id })); form.caseId = null; },
          }, t('qa.submit')))),
    ),
  ));
}
