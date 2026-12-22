import { h, icon, badge, fmt, riskBadge, emptyState, toast, PRIORITY_TONE, SLA_TONE, STATUS_TONE } from '../ui/dom.js';
import { slaStatus, formatDuration } from '../engine/sla.js';
import { isOpen } from '../engine/metrics.js';
import { getState, caseRisk, customerById, agentById, assign, currentAgent } from '../store.js';
import { CASE_TYPES, PRIORITIES } from '../data/content.js';
import { t } from '../i18n.js';
import { navigate } from '../router.js';
import { caseSubject, caseDescription, noteText, subjectSearchText } from '../ui/case-text.js';

const VIEWS = {
  open: (c) => isOpen(c),
  mine: (c) => isOpen(c) && c.assignee === currentAgent.id,
  unassigned: (c) => isOpen(c) && !c.assignee,
  sla: (c, ctx) => isOpen(c) && (ctx.sla.overall === 'breached' || ctx.sla.overall === 'at_risk'),
  risk: (c, ctx) => isOpen(c) && (ctx.risk.level === 'high' || ctx.risk.level === 'critical'),
  resolved: (c) => !isOpen(c),
};

const PRIORITY_RANK = { P1: 1, P2: 2, P3: 3, P4: 4 };
const SORTERS = {
  id: (a, b) => a.c.id.localeCompare(b.c.id),
  priority: (a, b) => PRIORITY_RANK[a.c.priority] - PRIORITY_RANK[b.c.priority],
  risk: (a, b) => b.risk.score - a.risk.score,
  sla: (a, b) => (a.sla.nextDue ?? Infinity) - (b.sla.nextDue ?? Infinity),
  created: (a, b) => b.c.createdAt - a.c.createdAt,
};

// Filters survive re-renders (state changes, live timer ticks).
const ui = { view: 'open', q: '', type: '', priority: '', sort: 'sla', selected: new Set(), cursor: 0 };

export function renderQueue(params) {
  if (params.get('view') && VIEWS[params.get('view')]) {
    ui.view = params.get('view');
    history.replaceState(null, '', '#/queue');
  }
  const now = Date.now();
  const all = getState().data.cases.map((c) => ({ c, sla: slaStatus(c, now), risk: caseRisk(c), customer: customerById(c.customerId) }));
  const q = ui.q.trim().toLowerCase();
  const rows = all
    .filter((x) => VIEWS[ui.view](x.c, x))
    .filter((x) => !ui.type || x.c.type === ui.type)
    .filter((x) => !ui.priority || x.c.priority === ui.priority)
    .filter((x) => !q || [x.c.id, subjectSearchText(x.c), x.customer.name, x.customer.id, x.customer.email].some((v) => v.toLowerCase().includes(q)))
    .sort(ui.view === 'resolved' && ui.sort === 'sla' ? SORTERS.created : SORTERS[ui.sort]);

  ui.cursor = Math.min(ui.cursor, Math.max(0, rows.length - 1));
  const counts = Object.fromEntries(Object.entries(VIEWS).map(([k, fn]) => [k, all.filter((x) => fn(x.c, x)).length]));

  const rerender = () => window.dispatchEvent(new Event('caseguard:render'));

  const tabs = h('div', { class: 'tabs', role: 'tablist' },
    Object.keys(VIEWS).map((key) =>
      h('button', {
        class: ['tab', ui.view === key ? 'is-active' : null], role: 'tab', 'aria-selected': String(ui.view === key),
        onClick: () => { ui.view = key; ui.selected.clear(); ui.cursor = 0; rerender(); },
      }, t(`queue.view.${key}`), h('span', { class: 'tab__count' }, counts[key])),
    ),
  );

  const search = h('input', {
    id: 'queue-search', class: 'input', type: 'search', placeholder: t('queue.search'), value: ui.q, 'aria-label': t('queue.search'),
    onInput: (e) => { ui.q = e.target.value; ui.cursor = 0; rerender(); restoreFocus(); },
  });

  const select = (value, options, label, onChange) =>
    h('select', { class: 'input input--select', 'aria-label': label, onChange: (e) => { onChange(e.target.value); rerender(); } },
      h('option', { value: '' }, label),
      options.map(([v, text]) => h('option', { value: v, selected: v === value }, text)));

  const bulk = ui.selected.size
    ? h('div', { class: 'bulk' },
        h('span', null, t('queue.selected', { n: ui.selected.size })),
        h('button', {
          class: 'btn btn--sm', onClick: () => {
            [...ui.selected].forEach((id) => assign(id));
            toast(t('queue.assignedToast', { n: ui.selected.size }));
            ui.selected.clear();
          },
        }, icon('user', 16), t('queue.assignMe')),
        h('button', { class: 'btn btn--sm btn--ghost', onClick: () => { ui.selected.clear(); rerender(); } }, t('common.clear')),
      )
    : null;

  const th = (key, label, cls = '') =>
    h('th', { class: cls, 'aria-sort': ui.sort === key ? 'ascending' : 'none' },
      SORTERS[key]
        ? h('button', { class: ['th-sort', ui.sort === key ? 'is-active' : null], onClick: () => { ui.sort = key; rerender(); } }, label)
        : label);

  const visibleIds = rows.map((x) => x.c.id);
  const allChecked = visibleIds.length > 0 && visibleIds.every((id) => ui.selected.has(id));

  const table = rows.length
    ? h('div', { class: 'table-wrap' }, h('table', { class: 'table table--hover', id: 'queue-table' },
        h('thead', null, h('tr', null,
          h('th', { class: 'check' }, h('input', {
            type: 'checkbox', checked: allChecked, 'aria-label': t('queue.selectAll'),
            onChange: (e) => { visibleIds.forEach((id) => (e.target.checked ? ui.selected.add(id) : ui.selected.delete(id))); rerender(); },
          })),
          th('id', t('queue.col.id')),
          h('th', null, t('queue.col.subject')),
          th('priority', t('queue.col.priority')),
          th('risk', t('queue.col.risk')),
          h('th', null, t('queue.col.status')),
          h('th', null, t('queue.col.assignee')),
          th('sla', t('queue.col.sla')),
          th('created', t('queue.col.created')),
        )),
        h('tbody', null, rows.map((x, i) => {
          const { c, sla, risk, customer } = x;
          const due = sla.nextDue != null ? sla.nextDue - now : null;
          return h('tr', {
            class: [i === ui.cursor ? 'is-cursor' : null, ui.selected.has(c.id) ? 'is-selected' : null],
            dataset: { id: c.id },
            onClick: (e) => { if (!e.target.closest('input,button,a')) navigate(`#/case/${c.id}`); },
          },
            h('td', { class: 'check' }, h('input', {
              type: 'checkbox', checked: ui.selected.has(c.id), 'aria-label': t('queue.select', { id: c.id }),
              onChange: (e) => { e.target.checked ? ui.selected.add(c.id) : ui.selected.delete(c.id); rerender(); },
            })),
            h('td', null, h('a', { class: 'mono link', href: `#/case/${c.id}` }, c.id)),
            h('td', { class: 'cell-subject' },
              h('span', { class: 'cell-subject__title' }, caseSubject(c)),
              h('span', { class: 'muted small' }, `${customer.name} · ${t(`type.${c.type}`)} · ${t(`channel.${c.channel}`)}`),
            ),
            h('td', null, badge(c.priority, PRIORITY_TONE[c.priority])),
            h('td', null, riskBadge(risk)),
            h('td', null, badge(t(`status.${c.status}`), STATUS_TONE[c.status])),
            h('td', { class: 'small' }, c.assignee ? agentById(c.assignee).name : h('span', { class: 'muted' }, t('queue.unassigned'))),
            h('td', null, due == null
              ? badge(t(`sla.state.${sla.overall}`), SLA_TONE[sla.overall])
              : badge(due < 0 ? `-${formatDuration(-due)}` : formatDuration(due), SLA_TONE[sla.overall], { title: t(`sla.state.${sla.overall}`) })),
            h('td', { class: 'small muted', title: fmt.dateTime(c.createdAt) }, fmt.relative(c.createdAt, now)),
          );
        })),
      ))
    : emptyState(t('queue.empty'));

  return h('div', { class: 'page' },
    h('header', { class: 'page__header' },
      h('div', null,
        h('h1', { class: 'page__title' }, t('queue.title')),
        h('p', { class: 'page__subtitle' }, t('queue.subtitle')),
      ),
      h('p', { class: 'kbd-hint' }, icon('keyboard', 16), h('kbd', null, 'J'), h('kbd', null, 'K'), t('queue.kbdMove'), h('kbd', null, 'Enter'), t('queue.kbdOpen'), h('kbd', null, '/'), t('queue.kbdSearch')),
    ),
    tabs,
    h('div', { class: 'toolbar' },
      h('div', { class: 'input-icon' }, icon('search', 16), search),
      select(ui.type, CASE_TYPES.map((x) => [x, t(`type.${x}`)]), t('queue.allTypes'), (v) => (ui.type = v)),
      select(ui.priority, PRIORITIES.map((x) => [x, x]), t('queue.allPriorities'), (v) => (ui.priority = v)),
      h('span', { class: 'muted small toolbar__count' }, t('queue.results', { n: rows.length })),
    ),
    bulk,
    h('div', { class: 'card card--flush' }, table),
  );
}

function restoreFocus() {
  requestAnimationFrame(() => {
    const el = document.getElementById('queue-search');
    if (el) {
      el.focus();
      el.setSelectionRange(el.value.length, el.value.length);
    }
  });
}

/** J/K to move, Enter to open, "/" to search. Returns true when the key was handled. */
export function queueKeydown(e) {
  const rows = [...document.querySelectorAll('#queue-table tbody tr')];
  if (e.key === '/') {
    e.preventDefault();
    document.getElementById('queue-search')?.focus();
    return true;
  }
  if (!rows.length) return false;
  if (e.key === 'j' || e.key === 'k') {
    ui.cursor = Math.max(0, Math.min(rows.length - 1, ui.cursor + (e.key === 'j' ? 1 : -1)));
    rows.forEach((r, i) => r.classList.toggle('is-cursor', i === ui.cursor));
    rows[ui.cursor].scrollIntoView({ block: 'nearest' });
    return true;
  }
  if (e.key === 'Enter') {
    navigate(`#/case/${rows[ui.cursor].dataset.id}`);
    return true;
  }
  return false;
}
