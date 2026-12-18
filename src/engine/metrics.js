/**
 * Operational KPIs used by support / risk operations teams.
 * All functions are pure: same input, same output.
 */
import { slaStatus } from './sla.js';

const DAY = 86_400_000;
const mean = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const pct = (part, total) => (total ? (part / total) * 100 : null);

export const isOpen = (c) => c.status !== 'resolved';

/** KPIs for cases inside [from, to). */
export function windowKpis(cases, from, to, now = to) {
  const created = cases.filter((c) => c.createdAt >= from && c.createdAt < to);
  const resolved = cases.filter((c) => c.resolvedAt != null && c.resolvedAt >= from && c.resolvedAt < to);
  const responded = cases.filter((c) => c.firstResponseAt != null && c.firstResponseAt >= from && c.firstResponseAt < to);

  let frMet = 0;
  let frDecided = 0;
  let resMet = 0;
  let resDecided = 0;
  for (const c of created) {
    const sla = slaStatus(c, now);
    if (sla.firstResponse.state === 'met') frMet++;
    if (sla.firstResponse.state === 'met' || sla.firstResponse.state === 'breached') frDecided++;
    if (sla.resolution.state === 'met') resMet++;
    if (sla.resolution.state === 'met' || sla.resolution.state === 'breached') resDecided++;
  }

  const rated = resolved.filter((c) => c.csat != null);
  return {
    created: created.length,
    resolved: resolved.length,
    firstResponseSla: pct(frMet, frDecided),
    resolutionSla: pct(resMet, resDecided),
    fcr: pct(resolved.filter((c) => c.contacts === 1).length, resolved.length),
    avgFirstResponseMin: mean(responded.map((c) => (c.firstResponseAt - c.createdAt) / 60_000)),
    avgResolutionHours: mean(resolved.map((c) => (c.resolvedAt - c.createdAt) / 3_600_000)),
    csat: pct(rated.filter((c) => c.csat >= 4).length, rated.length),
    csatResponses: rated.length,
    escalationRate: pct(created.filter((c) => c.escalated).length, created.length),
  };
}

/** Daily created vs resolved series for the last `days` days (oldest first). */
export function dailySeries(cases, now, days = 14) {
  const startOfToday = new Date(now);
  startOfToday.setHours(0, 0, 0, 0);
  const series = [];
  for (let i = days - 1; i >= 0; i--) {
    const from = startOfToday.getTime() - i * DAY;
    const to = from + DAY;
    series.push({
      date: from,
      created: cases.filter((c) => c.createdAt >= from && c.createdAt < to).length,
      resolved: cases.filter((c) => c.resolvedAt != null && c.resolvedAt >= from && c.resolvedAt < to).length,
    });
  }
  return series;
}

export function countBy(items, key) {
  const out = {};
  for (const item of items) {
    const k = typeof key === 'function' ? key(item) : item[key];
    out[k] = (out[k] ?? 0) + 1;
  }
  return out;
}

/** Per-agent productivity and quality over a window. */
export function agentStats(cases, agents, from, to) {
  return agents
    .map((agent) => {
      const mine = cases.filter((c) => c.assignee === agent.id);
      const resolved = mine.filter((c) => c.resolvedAt != null && c.resolvedAt >= from && c.resolvedAt < to);
      const rated = resolved.filter((c) => c.csat != null);
      return {
        agent,
        open: mine.filter(isOpen).length,
        resolved: resolved.length,
        fcr: pct(resolved.filter((c) => c.contacts === 1).length, resolved.length),
        csat: mean(rated.map((c) => c.csat)),
      };
    })
    .sort((a, b) => b.resolved - a.resolved);
}

/** Full dashboard model: current window, previous window (for deltas), series and breakdowns. */
export function computeDashboard(cases, agents, now, days = 14) {
  const from = now - days * DAY;
  return {
    current: windowKpis(cases, from, now, now),
    previous: windowKpis(cases, from - days * DAY, from, now),
    series: dailySeries(cases, now, days),
    openByPriority: countBy(cases.filter(isOpen), 'priority'),
    openByType: countBy(cases.filter(isOpen), 'type'),
    createdByType: countBy(cases.filter((c) => c.createdAt >= from), 'type'),
    agents: agentStats(cases, agents, from, now),
    backlog: cases.filter(isOpen).length,
  };
}
