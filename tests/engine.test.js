import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeName, jaroWinkler, nameSimilarity, screenName } from '../src/engine/fuzzy.js';
import { timerState, slaStatus, formatDuration } from '../src/engine/sla.js';
import { windowKpis, dailySeries, computeDashboard } from '../src/engine/metrics.js';
import { renderTemplate, toCSV, createRandom } from '../src/engine/text.js';
import { scoreReview, qaSummary } from '../src/engine/qa.js';
import { generateDataset, rebaseDataset } from '../src/data/seed.js';
import { WATCHLIST } from '../src/data/content.js';

const MIN = 60_000;
const NOW = Date.UTC(2026, 11, 18, 12);

describe('fuzzy matching', () => {
  test('normalises accents, punctuation and legal suffixes', () => {
    assert.equal(normalizeName('  João-Pereira LTDA. '), 'joao pereira');
    assert.equal(normalizeName('Orion Bay Trading, LLC'), 'orion bay trading');
  });

  test('jaro-winkler classic reference values', () => {
    assert.equal(jaroWinkler('martha', 'martha'), 1);
    assert.ok(Math.abs(jaroWinkler('martha', 'marhta') - 0.961) < 0.001);
    assert.equal(jaroWinkler('abc', ''), 0);
  });

  test('matches names in a different order', () => {
    assert.ok(nameSimilarity('Drazenko Viktor', 'Viktor Drazenko') > 0.99);
  });

  test('screening catches typos and aliases but not unrelated names', () => {
    assert.equal(screenName('Viktor Drazenco', WATCHLIST)[0].entry.name, 'Viktor Drazenko');
    assert.equal(screenName('Northwind Shell Holding Ltd', WATCHLIST)[0].entry.name, 'Northwind Shell Holdings');
    assert.equal(screenName('Maple Grocers', WATCHLIST).length, 0);
    assert.equal(screenName('Ana Silva', WATCHLIST).length, 0);
  });
});

describe('SLA', () => {
  test('timer states', () => {
    const start = NOW - 50 * MIN;
    assert.equal(timerState(start, null, 60, NOW).state, 'at_risk');
    assert.equal(timerState(start, null, 120, NOW).state, 'on_track');
    assert.equal(timerState(start, null, 30, NOW).state, 'breached');
    assert.equal(timerState(start, start + 20 * MIN, 30, NOW).state, 'met');
    assert.equal(timerState(start, start + 40 * MIN, 30, NOW).state, 'breached');
  });

  test('overall status is the worst timer and nextDue ignores stopped timers', () => {
    const c = { priority: 'P1', createdAt: NOW - 10 * MIN, firstResponseAt: NOW - 9 * MIN, resolvedAt: null };
    const sla = slaStatus(c, NOW);
    assert.equal(sla.firstResponse.state, 'met');
    assert.equal(sla.resolution.state, 'on_track');
    assert.equal(sla.overall, 'on_track');
    assert.equal(sla.nextDue, c.createdAt + 240 * MIN);
  });

  test('formatDuration', () => {
    assert.equal(formatDuration(5 * MIN), '5m');
    assert.equal(formatDuration(65 * MIN), '1h 05m');
    assert.equal(formatDuration(-12 * MIN), '-12m');
    assert.equal(formatDuration(3 * 1440 * MIN + 4 * 60 * MIN), '3d 4h');
  });
});

describe('metrics', () => {
  const H = 60 * MIN;
  const cases = [
    { priority: 'P3', createdAt: NOW - 10 * H, firstResponseAt: NOW - 9 * H, resolvedAt: NOW - 5 * H, contacts: 1, csat: 5, escalated: false, status: 'resolved' },
    { priority: 'P3', createdAt: NOW - 8 * H, firstResponseAt: NOW - 2 * H, resolvedAt: NOW - H, contacts: 3, csat: 2, escalated: true, status: 'resolved' },
    { priority: 'P2', createdAt: NOW - 3 * H, firstResponseAt: null, resolvedAt: null, contacts: 1, csat: null, escalated: false, status: 'new' },
  ];

  test('window KPIs', () => {
    const k = windowKpis(cases, NOW - 24 * H, NOW, NOW);
    assert.equal(k.created, 3);
    assert.equal(k.resolved, 2);
    assert.equal(k.fcr, 50);
    assert.equal(k.csat, 50);
    // case 1 met (1h <= 4h), case 2 breached (6h > 4h), case 3 breached (3h > 1h)
    assert.ok(Math.abs(k.firstResponseSla - 33.333) < 0.01);
    assert.ok(Math.abs(k.escalationRate - 33.333) < 0.01);
    assert.equal(k.avgFirstResponseMin, (60 + 360) / 2);
  });

  test('empty window returns nulls instead of NaN', () => {
    const k = windowKpis([], 0, 1, 1);
    assert.equal(k.fcr, null);
    assert.equal(k.csat, null);
  });

  test('dashboard model with per-agent stats and breakdowns', () => {
    const withAgents = cases.map((c, i) => ({ ...c, type: i ? 'kyc_review' : 'technical', assignee: i < 2 ? 'a1' : null }));
    const model = computeDashboard(withAgents, [{ id: 'a1', name: 'A' }, { id: 'a2', name: 'B' }], NOW, 14);
    assert.equal(model.backlog, 1);
    assert.deepEqual(model.openByPriority, { P2: 1 });
    assert.deepEqual(model.createdByType, { technical: 1, kyc_review: 2 });
    assert.equal(model.agents[0].agent.id, 'a1');
    assert.equal(model.agents[0].resolved, 2);
    assert.equal(model.agents[0].csat, 3.5);
    assert.equal(model.agents[1].csat, null);
    assert.equal(model.series.length, 14);
    assert.equal(model.previous.created, 0);
  });

  test('daily series has one bucket per day', () => {
    const series = dailySeries(cases, NOW, 7);
    assert.equal(series.length, 7);
    assert.equal(series.reduce((a, d) => a + d.created, 0), 3);
  });
});

describe('text utilities', () => {
  test('renderTemplate fills values and reports missing ones', () => {
    const { text, missing } = renderTemplate('Hi {{customer.firstName}}, case {{ case.id }} {{agent.team}}', {
      customer: { firstName: 'Ana' },
      case: { id: 'CG-1' },
      agent: {},
    });
    assert.equal(text, 'Hi Ana, case CG-1 {{agent.team}}');
    assert.deepEqual(missing, ['agent.team']);
  });

  test('toCSV escapes quotes, commas and blocks formula injection', () => {
    const csv = toCSV(
      [{ a: 'x,y', b: 'say "hi"', c: '=HYPERLINK("evil")' }],
      [{ key: 'a', label: 'A' }, { key: 'b', label: 'B' }, { key: 'c', label: 'C' }],
    );
    assert.equal(csv, 'A,B,C\r\n"x,y","say ""hi""","\'=HYPERLINK(""evil"")"');
  });

  test('seeded random is deterministic', () => {
    const a = createRandom(42);
    const b = createRandom(42);
    assert.deepEqual([a.next(), a.next(), a.int(1, 6)], [b.next(), b.next(), b.int(1, 6)]);
  });
});

describe('QA scorecard', () => {
  test('perfect review passes, wrong decision auto-fails', () => {
    const full = { decision: 1, justification: 1, documentation: 1, communication: 1, sla: 1 };
    assert.deepEqual(scoreReview(full), { score: 100, pass: true, autoFail: false });
    const wrong = { ...full, decision: 0 };
    assert.deepEqual(scoreReview(wrong), { score: 60, pass: false, autoFail: true });
  });

  test('partial credit and pass mark', () => {
    const r = scoreReview({ decision: 1, justification: 0.5, documentation: 1, communication: 1, sla: 1 });
    assert.equal(r.score, 90);
    assert.equal(r.pass, true);
  });

  test('summary', () => {
    const s = qaSummary([
      { score: 100, pass: true, agentDecision: 'approved', reviewerDecision: 'approved' },
      { score: 60, pass: false, agentDecision: 'approved', reviewerDecision: 'declined' },
    ]);
    assert.equal(s.average, 80);
    assert.equal(s.passRate, 50);
    assert.equal(s.agreement, 50);
  });
});

describe('synthetic dataset', () => {
  const data = generateDataset({ seed: 7, now: NOW });

  test('is deterministic for the same seed', () => {
    const again = generateDataset({ seed: 7, now: NOW });
    assert.deepEqual(again.cases.map((c) => c.id + c.status), data.cases.map((c) => c.id + c.status));
  });

  test('has referential integrity and consistent timestamps', () => {
    const customerIds = new Set(data.customers.map((c) => c.id));
    for (const c of data.cases) {
      assert.ok(customerIds.has(c.customerId));
      if (c.firstResponseAt != null) assert.ok(c.firstResponseAt >= c.createdAt);
      if (c.resolvedAt != null) {
        assert.ok(c.resolvedAt >= c.firstResponseAt);
        assert.equal(c.status, 'resolved');
        assert.ok(c.decision);
      }
      assert.ok(c.createdAt <= NOW);
    }
  });

  test('rebase shifts every timestamp by the same delta', () => {
    const later = NOW + 5 * 86_400_000;
    const moved = rebaseDataset(data, later);
    assert.equal(moved.cases[0].createdAt - data.cases[0].createdAt, 5 * 86_400_000);
    assert.equal(moved.transactions[0].ts - data.transactions[0].ts, 5 * 86_400_000);
    assert.equal(moved.generatedAt, later);
  });
});
