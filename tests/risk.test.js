import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { evaluateRisk, defaultRuleConfig, mergeRuleConfig, levelFor } from '../src/engine/risk.js';
import { WATCHLIST } from '../src/data/content.js';

const NOW = Date.UTC(2026, 11, 18, 12);
const DAY = 86_400_000;
const HOUR = 3_600_000;

const customer = (over = {}) => ({
  id: 'CUS-1',
  accountAgeDays: 400,
  kycStatus: 'verified',
  monthlyIncome: 5000,
  ...over,
});
const tx = (over = {}) => ({
  ts: NOW - DAY,
  direction: 'out',
  amount: 120.5,
  counterparty: 'Maple Grocers',
  counterpartyCountry: 'BR',
  ...over,
});
const run = (c, transactions, config) => evaluateRisk({ customer: c, transactions, now: NOW, watchlist: WATCHLIST }, config);
const ids = (result) => result.hits.map((h) => h.id);

describe('risk engine', () => {
  test('clean profile is low risk and recommends approval', () => {
    const result = run(customer(), [tx(), tx({ amount: 80.1 })]);
    assert.equal(result.score, 0);
    assert.equal(result.level, 'low');
    assert.equal(result.recommendation, 'approve');
  });

  test('detects structuring just below the reporting threshold', () => {
    const txs = [9100, 9400, 9800].map((amount, i) => tx({ amount, ts: NOW - (i + 1) * DAY }));
    const result = run(customer(), txs);
    assert.ok(ids(result).includes('STRUCTURING'));
    const hit = result.hits.find((h) => h.id === 'STRUCTURING');
    assert.equal(hit.evidence.count, 3);
  });

  test('does not flag structuring outside the time window', () => {
    const txs = [9100, 9400, 9800].map((amount, i) => tx({ amount, ts: NOW - (10 + i) * DAY }));
    assert.ok(!ids(run(customer(), txs)).includes('STRUCTURING'));
  });

  test('sanctions near-match is critical even with a low score', () => {
    const result = run(customer(), [tx({ counterparty: 'Viktor Drazenco' })]);
    assert.ok(ids(result).includes('SANCTIONS_MATCH'));
    assert.equal(result.level, 'critical');
    assert.equal(result.recommendation, 'restrict_escalate');
  });

  test('detects pass-through (money in and out within 48h)', () => {
    const txs = [
      tx({ direction: 'in', amount: 15000, ts: NOW - 3 * DAY }),
      tx({ direction: 'out', amount: 14200, ts: NOW - 3 * DAY + 20 * HOUR }),
    ];
    const hit = run(customer(), txs).hits.find((h) => h.id === 'PASS_THROUGH');
    assert.ok(hit);
    assert.equal(hit.evidence.hours, 20);
  });

  test('detects velocity spikes inside a 24h window', () => {
    const txs = Array.from({ length: 12 }, (_, i) => tx({ ts: NOW - DAY + i * HOUR }));
    assert.ok(ids(run(customer(), txs)).includes('VELOCITY'));
  });

  test('new account moving large volume', () => {
    const txs = [tx({ amount: 3000 }), tx({ amount: 2600 })];
    assert.ok(ids(run(customer({ accountAgeDays: 5 }), txs)).includes('NEW_ACCOUNT_LARGE'));
    assert.ok(!ids(run(customer({ accountAgeDays: 500 }), txs)).includes('NEW_ACCOUNT_LARGE'));
  });

  test('KYC gap and income mismatch', () => {
    const txs = [tx({ amount: 6000 }), tx({ amount: 6000, direction: 'in' })];
    const result = run(customer({ kycStatus: 'pending', monthlyIncome: 2000 }), txs);
    assert.ok(ids(result).includes('KYC_INCOMPLETE'));
    assert.ok(ids(result).includes('INCOME_MISMATCH'));
  });

  test('score is capped at 100', () => {
    const txs = [
      ...[9100, 9400, 9800, 9900].map((amount) => tx({ amount })),
      tx({ counterparty: 'Orion Bay Trading', counterpartyCountry: 'IR', amount: 12000 }),
      tx({ direction: 'in', amount: 20000, ts: NOW - 2 * DAY }),
      tx({ direction: 'out', amount: 19500, ts: NOW - 2 * DAY + HOUR }),
    ];
    const result = run(customer({ accountAgeDays: 3, kycStatus: 'failed', monthlyIncome: 1000 }), txs);
    assert.equal(result.score, 100);
  });

  test('disabled rules do not fire and weights are configurable', () => {
    const config = defaultRuleConfig();
    config.SANCTIONS_MATCH.enabled = false;
    config.HIGH_RISK_JURISDICTION.weight = 50;
    const result = run(customer(), [tx({ counterparty: 'Viktor Drazenco', counterpartyCountry: 'KP' })], config);
    assert.ok(!ids(result).includes('SANCTIONS_MATCH'));
    assert.equal(result.score, 50);
    assert.equal(result.level, 'medium');
  });

  test('mergeRuleConfig keeps new defaults and ignores unknown rules', () => {
    const merged = mergeRuleConfig({ VELOCITY: { weight: 99, params: { maxPerDay: 3 } }, GHOST: { weight: 1 } });
    assert.equal(merged.VELOCITY.weight, 99);
    assert.equal(merged.VELOCITY.params.maxPerDay, 3);
    assert.equal(merged.VELOCITY.enabled, true);
    assert.equal(merged.GHOST, undefined);
    assert.ok(merged.STRUCTURING.params.threshold);
  });

  test('level boundaries', () => {
    assert.equal(levelFor(29, false), 'low');
    assert.equal(levelFor(30, false), 'medium');
    assert.equal(levelFor(60, false), 'high');
    assert.equal(levelFor(80, false), 'critical');
    assert.equal(levelFor(0, true), 'critical');
  });
});
