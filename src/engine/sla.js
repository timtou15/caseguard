/**
 * Service Level Agreement tracking.
 * Targets are in minutes, per priority, for first response and for resolution.
 */
const MINUTE = 60_000;

export const SLA_POLICY = {
  P1: { firstResponse: 15, resolution: 4 * 60 },
  P2: { firstResponse: 60, resolution: 8 * 60 },
  P3: { firstResponse: 4 * 60, resolution: 24 * 60 },
  P4: { firstResponse: 24 * 60, resolution: 72 * 60 },
};

/** Share of the target after which an open timer is flagged "at risk". */
export const AT_RISK_RATIO = 0.75;

/**
 * State of one SLA timer.
 * @returns {{target:number, elapsed:number, dueAt:number, remaining:number, open:boolean, state:'met'|'breached'|'at_risk'|'on_track'}}
 */
export function timerState(startedAt, stoppedAt, targetMinutes, now) {
  const target = targetMinutes * MINUTE;
  const dueAt = startedAt + target;
  const end = stoppedAt ?? now;
  const elapsed = Math.max(0, end - startedAt);
  let state;
  if (stoppedAt != null) state = elapsed <= target ? 'met' : 'breached';
  else if (elapsed > target) state = 'breached';
  else if (elapsed >= target * AT_RISK_RATIO) state = 'at_risk';
  else state = 'on_track';
  return { target, elapsed, dueAt, remaining: dueAt - now, state, open: stoppedAt == null };
}

const SEVERITY = { breached: 3, at_risk: 2, on_track: 1, met: 0 };

/** Both SLA timers of a case plus the worst of the two. */
export function slaStatus(caseItem, now, policy = SLA_POLICY) {
  const targets = policy[caseItem.priority] ?? policy.P3;
  const firstResponse = timerState(caseItem.createdAt, caseItem.firstResponseAt, targets.firstResponse, now);
  const resolution = timerState(caseItem.createdAt, caseItem.resolvedAt, targets.resolution, now);
  const overall = SEVERITY[firstResponse.state] >= SEVERITY[resolution.state] ? firstResponse : resolution;
  return { firstResponse, resolution, overall: overall.state, nextDue: nextDue(firstResponse, resolution) };
}

function nextDue(...timers) {
  const open = timers.filter((t) => t.open);
  return open.length ? Math.min(...open.map((t) => t.dueAt)) : null;
}

/** "1h 05m", "-12m", "3d 4h" style duration. */
export function formatDuration(ms) {
  const sign = ms < 0 ? '-' : '';
  let minutes = Math.round(Math.abs(ms) / MINUTE);
  const days = Math.floor(minutes / 1440);
  minutes -= days * 1440;
  const hours = Math.floor(minutes / 60);
  minutes -= hours * 60;
  if (days) return `${sign}${days}d ${hours}h`;
  if (hours) return `${sign}${hours}h ${String(minutes).padStart(2, '0')}m`;
  return `${sign}${minutes}m`;
}
