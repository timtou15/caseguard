import { h, icon, card, fmt, download, emptyState, toast } from '../ui/dom.js';
import { toCSV } from '../engine/text.js';
import { getState, agents } from '../store.js';
import { t } from '../i18n.js';
import { auditText } from './case.js';

const PAGE_SIZE = 40;
const ui = { action: '', actor: '', q: '', page: 0 };
const rerender = () => window.dispatchEvent(new Event('caseguard:render'));

export function renderAudit() {
  const events = [...getState().data.audit].sort((a, b) => b.ts - a.ts);
  const actions = [...new Set(events.map((e) => e.action))].sort();
  const q = ui.q.trim().toLowerCase();
  const filtered = events
    .filter((e) => !ui.action || e.action === ui.action)
    .filter((e) => !ui.actor || e.actor === ui.actor)
    .filter((e) => !q || (e.caseId ?? '').toLowerCase().includes(q));
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  ui.page = Math.min(ui.page, pages - 1);
  const pageItems = filtered.slice(ui.page * PAGE_SIZE, (ui.page + 1) * PAGE_SIZE);

  const exportCsv = () => {
    const rows = filtered.map((e) => ({
      ...e,
      when: new Date(e.ts).toISOString(),
      description: auditText(e),
      details: JSON.stringify(e.details),
    }));
    const csv = toCSV(rows, [
      { key: 'id', label: 'event_id' },
      { key: 'when', label: 'timestamp_utc' },
      { key: 'caseId', label: 'case_id' },
      { key: 'actor', label: 'actor' },
      { key: 'action', label: 'action' },
      { key: 'description', label: 'description' },
      { key: 'details', label: 'details_json' },
    ]);
    download(`caseguard-audit-${new Date().toISOString().slice(0, 10)}.csv`, csv);
    toast(t('audit.exported', { n: rows.length }));
  };

  const set = (key) => (e) => { ui[key] = e.target.value; ui.page = 0; rerender(); };

  return h('div', { class: 'page' },
    h('header', { class: 'page__header' },
      h('div', null,
        h('h1', { class: 'page__title' }, t('audit.title')),
        h('p', { class: 'page__subtitle' }, t('audit.subtitle'))),
      h('button', { class: 'btn btn--primary', onClick: exportCsv }, icon('download', 16), t('audit.export'))),
    h('div', { class: 'toolbar' },
      h('div', { class: 'input-icon' }, icon('search', 16), h('input', {
        id: 'audit-search', class: 'input', type: 'search', value: ui.q, placeholder: t('audit.search'), 'aria-label': t('audit.search'),
        onChange: set('q'),
      })),
      h('select', { class: 'input input--select', onChange: set('action'), 'aria-label': t('audit.action') },
        h('option', { value: '' }, t('audit.allActions')),
        actions.map((a) => h('option', { value: a, selected: a === ui.action }, t(`audit.actionName.${a}`)))),
      h('select', { class: 'input input--select', onChange: set('actor'), 'aria-label': t('audit.actor') },
        h('option', { value: '' }, t('audit.allActors')),
        h('option', { value: 'system', selected: ui.actor === 'system' }, t('audit.system')),
        agents.map((a) => h('option', { value: a.id, selected: a.id === ui.actor }, a.name))),
      h('span', { class: 'muted small toolbar__count' }, t('audit.count', { n: filtered.length }))),
    h('div', { class: 'card card--flush' },
      pageItems.length
        ? h('div', { class: 'table-wrap' }, h('table', { class: 'table table--compact' },
            h('thead', null, h('tr', null, h('th', null, t('audit.when')), h('th', null, t('audit.case')), h('th', null, t('audit.event')), h('th', null, t('audit.id')))),
            h('tbody', null, pageItems.map((e) => h('tr', null,
              h('td', { class: 'small nowrap' }, fmt.dateTime(e.ts)),
              h('td', null, e.caseId ? h('a', { class: 'mono link', href: `#/case/${e.caseId}` }, e.caseId) : h('span', { class: 'muted' }, '—')),
              h('td', { class: 'small' }, auditText(e)),
              h('td', { class: 'mono small muted' }, e.id))))))
        : emptyState(t('audit.empty'))),
    h('nav', { class: 'pager', 'aria-label': t('audit.pagination') },
      h('button', { class: 'btn btn--sm', disabled: ui.page === 0, onClick: () => { ui.page--; rerender(); } }, t('common.previous')),
      h('span', { class: 'small muted' }, t('audit.page', { page: ui.page + 1, pages })),
      h('button', { class: 'btn btn--sm', disabled: ui.page >= pages - 1, onClick: () => { ui.page++; rerender(); } }, t('common.next'))),
    card(null, h('p', { class: 'small muted' }, icon('info', 14), ' ', t('audit.note'))),
  );
}
