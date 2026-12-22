import { h, card, fmt, icon, badge, SLA_TONE, PRIORITY_TONE, riskBadge, emptyState } from '../ui/dom.js';
import { lineChart, donutChart, barList } from '../ui/charts.js';
import { computeDashboard, isOpen } from '../engine/metrics.js';
import { slaStatus, formatDuration } from '../engine/sla.js';
import { getState, agents, caseRisk, customerById } from '../store.js';
import { t } from '../i18n.js';
import { riskShield } from '../ui/shield.js';
import { navigate } from '../router.js';
import { caseSubject, caseDescription, noteText, subjectSearchText } from '../ui/case-text.js';

const DAYS = 14;

/**
 * KPI definitions. `better` says which direction is good, so the delta arrow is
 * coloured correctly (a lower escalation rate is good news).
 */
const KPIS = [
  { key: 'backlog', better: 'down', format: (v) => fmt.number(v) },
  { key: 'firstResponseSla', better: 'up', format: (v) => fmt.pct(v), target: 90 },
  { key: 'resolutionSla', better: 'up', format: (v) => fmt.pct(v), target: 85 },
  { key: 'fcr', better: 'up', format: (v) => fmt.pct(v), target: 70 },
  { key: 'csat', better: 'up', format: (v) => fmt.pct(v), target: 80 },
  { key: 'escalationRate', better: 'down', format: (v) => fmt.pct(v) },
];

function kpiCard(def, current, previous) {
  const value = current[def.key];
  const prev = previous[def.key];
  let delta = null;
  if (value != null && prev != null && def.key !== 'backlog') {
    const diff = value - prev;
    const good = def.better === 'up' ? diff >= 0 : diff <= 0;
    delta = h('span', { class: ['kpi__delta', good ? 'is-good' : 'is-bad'], title: t('dashboard.vsPrevious') },
      icon(diff >= 0 ? 'arrowUp' : 'arrowDown', 14), `${fmt.number(Math.abs(diff), 1)} pp`);
  }
  const belowTarget = def.target && value != null && value < def.target;
  return h('article', { class: 'kpi' },
    h('p', { class: 'kpi__label' }, t(`kpi.${def.key}`)),
    h('p', { class: 'kpi__value' }, def.format(value)),
    h('div', { class: 'kpi__meta' },
      delta,
      def.target ? h('span', { class: ['kpi__target', belowTarget ? 'is-bad' : null] }, `${t('dashboard.target')} ${def.target}%`) : null,
    ),
    h('p', { class: 'kpi__hint' }, t(`kpi.${def.key}.hint`)),
  );
}

export function renderDashboard() {
  const now = Date.now();
  const { cases } = getState().data;
  const model = computeDashboard(cases, agents, now, DAYS);
  const current = { ...model.current, backlog: model.backlog };
  const open = cases.filter(isOpen);

  // Open cases by risk level
  const riskCounts = { low: 0, medium: 0, high: 0, critical: 0 };
  open.forEach((c) => riskCounts[caseRisk(c).level]++);

  // Cases that need attention first: breached / at-risk SLAs, soonest due first
  const attention = open
    .map((c) => ({ c, sla: slaStatus(c, now) }))
    .filter((x) => x.sla.overall === 'breached' || x.sla.overall === 'at_risk')
    .sort((a, b) => (a.sla.nextDue ?? Infinity) - (b.sla.nextDue ?? Infinity))
    .slice(0, 6);

  const typeItems = Object.entries(model.createdByType)
    .sort((a, b) => b[1] - a[1])
    .map(([type, value]) => ({ label: t(`type.${type}`), value }));

  return h('div', { class: 'page' },
    commandBand(open, riskCounts),

    h('div', { class: 'kpi-grid' }, KPIS.map((def) => kpiCard(def, current, model.previous))),

    h('div', { class: 'grid grid--2-1' },
      card(t('dashboard.volume'), lineChart({
        labels: model.series.map((d) => fmt.date(d.date)),
        series: [
          { name: t('dashboard.created'), color: 'var(--accent)', values: model.series.map((d) => d.created) },
          { name: t('dashboard.resolved'), color: 'var(--success)', values: model.series.map((d) => d.resolved) },
        ],
        ariaLabel: t('dashboard.volume'),
      })),
      card(t('dashboard.riskMix'), donutChart({
        segments: [
          { label: t('risk.level.low'), value: riskCounts.low, color: 'var(--success)' },
          { label: t('risk.level.medium'), value: riskCounts.medium, color: 'var(--warning)' },
          { label: t('risk.level.high'), value: riskCounts.high, color: 'var(--orange)' },
          { label: t('risk.level.critical'), value: riskCounts.critical, color: 'var(--danger)' },
        ],
        centerLabel: t('dashboard.openCases'),
        ariaLabel: t('dashboard.riskMix'),
      })),
    ),

    h('div', { class: 'grid grid--1-1' },
      card(t('dashboard.attention'),
        attention.length
          ? h('ul', { class: 'attention' }, attention.map(({ c, sla }) => {
              const customer = customerById(c.customerId);
              const due = sla.nextDue != null ? sla.nextDue - now : 0;
              return h('li', null,
                h('a', { class: 'attention__item', href: `#/case/${c.id}` },
                  h('span', { class: 'attention__main' },
                    h('span', { class: 'mono' }, c.id), ' ',
                    badge(c.priority, PRIORITY_TONE[c.priority]), ' ',
                    riskBadge(caseRisk(c)),
                    h('span', { class: 'attention__subject' }, caseSubject(c)),
                    h('span', { class: 'muted small' }, customer.name),
                  ),
                  badge(due < 0 ? t('sla.overdueBy', { time: formatDuration(-due) }) : t('sla.dueIn', { time: formatDuration(due) }), SLA_TONE[sla.overall]),
                ));
            }))
          : emptyState(t('dashboard.allGood')),
        h('a', { class: 'link small', href: '#/queue?view=sla' }, t('dashboard.seeAll')),
      ),
      card(t('dashboard.byType'), barList({ items: typeItems })),
    ),

    card(t('dashboard.team'), h('div', { class: 'table-wrap' },
      h('table', { class: 'table' },
        h('thead', null, h('tr', null,
          h('th', null, t('dashboard.agent')),
          h('th', { class: 'num' }, t('dashboard.open')),
          h('th', { class: 'num' }, t('dashboard.resolvedN', { days: DAYS })),
          h('th', { class: 'num' }, t('kpi.fcr')),
          h('th', { class: 'num' }, t('dashboard.avgCsat')),
        )),
        h('tbody', null, model.agents.map((row) => h('tr', null,
          h('td', null, h('span', { class: 'avatar avatar--sm' }, initials(row.agent.name)), row.agent.name, ' ', h('span', { class: 'muted small' }, t(`role.${row.agent.role}`))),
          h('td', { class: 'num' }, fmt.number(row.open)),
          h('td', { class: 'num' }, fmt.number(row.resolved)),
          h('td', { class: 'num' }, fmt.pct(row.fcr)),
          h('td', { class: 'num' }, row.csat == null ? '—' : `${fmt.number(row.csat, 2)} / 5`),
        ))),
      ),
    )),
  );
}

const LEVEL_TONE = { low: 'success', medium: 'warning', high: 'orange', critical: 'danger' };

/** The state of the operation in one sentence, beside the live risk shield. */
function commandBand(open, counts) {
  const tip = h('div', { class: 'webgl-tip', hidden: true });
  const shield = riskShield(open.map((c) => ({ id: c.id, subject: caseSubject(c), level: caseRisk(c).level })), {
    onPick: (c) => navigate(`#/case/${c.id}`),
    onHover: (hit) => {
      tip.hidden = !hit;
      if (!hit) return;
      tip.replaceChildren(h('span', { class: `mono tone-${LEVEL_TONE[hit.item.level]}` }, `${hit.item.id} · ${t(`risk.level.${hit.item.level}`)}`), h('strong', null, hit.item.subject));
      Object.assign(tip.style, { left: `${hit.x}px`, top: `${hit.y}px` });
    },
  });
  return h('section', { class: 'command' },
    h('div', { class: 'command__text' },
      h('h1', { class: 'command__title' }, t('dashboard.headOpen', { n: open.length }), ' ', h('em', null, t('dashboard.headCritical', { n: counts.critical }))),
      h('p', { class: 'command__lead' }, t('dashboard.subtitle', { days: DAYS })),
      h('ul', { class: 'command__levels', 'aria-label': t('dashboard.riskMix') },
        ['critical', 'high', 'medium', 'low'].map((level) => h('li', null, h('span', { class: `dot tone-${LEVEL_TONE[level]}` }), t(`risk.level.${level}`), h('strong', null, String(counts[level]))))),
      h('div', { class: 'row' },
        h('a', { class: 'btn btn--primary', href: '#/queue' }, icon('queue'), t('dashboard.openQueue')),
        h('a', { class: 'btn', href: '#/queue?view=risk' }, t('dashboard.seeRisk')))),
    h('div', { class: 'command__stage' }, shield, tip));
}

export const initials = (name) => name.split(' ').map((p) => p[0]).slice(0, 2).join('').toUpperCase();
