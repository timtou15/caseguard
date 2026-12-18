/**
 * Explainable, rule-based risk engine (transaction monitoring / KYC / AML).
 *
 * Every rule is a pure function that receives the case context and returns
 * either `null` (did not fire) or the evidence that made it fire. The score is
 * the sum of the weights of the rules that fired, capped at 100, so an analyst
 * can always answer "why is this case high risk?" — a hard requirement for
 * audit-ready decisions.
 */
import { screenName } from './fuzzy.js';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

export const RISK_LEVELS = ['low', 'medium', 'high', 'critical'];

export const RECOMMENDATIONS = {
  low: 'approve',
  medium: 'request_info',
  high: 'escalate',
  critical: 'restrict_escalate',
};

/** Illustrative list only. Real programmes follow FATF and internal risk appetite. */
export const DEFAULT_HIGH_RISK_COUNTRIES = ['KP', 'IR', 'MM', 'SY', 'YE', 'AF'];

const outgoing = (txs) => txs.filter((t) => t.direction === 'out');
const sum = (txs) => txs.reduce((acc, t) => acc + t.amount, 0);
const round2 = (n) => Math.round(n * 100) / 100;

/** Rule catalogue. Order matters only for display. */
export const RULES = [
  {
    id: 'SANCTIONS_MATCH',
    category: 'sanctions',
    critical: true,
    defaults: { weight: 45, enabled: true, params: { threshold: 0.88 } },
    evaluate({ transactions, watchlist }, { threshold }) {
      const seen = new Set();
      for (const tx of transactions) {
        if (seen.has(tx.counterparty)) continue;
        seen.add(tx.counterparty);
        const [best] = screenName(tx.counterparty, watchlist, threshold);
        if (best) {
          return {
            counterparty: tx.counterparty,
            listed: best.matchedName,
            list: best.entry.list,
            similarity: Math.round(best.score * 100),
          };
        }
      }
      return null;
    },
  },
  {
    id: 'STRUCTURING',
    category: 'aml',
    defaults: {
      weight: 30,
      enabled: true,
      params: { threshold: 10000, lowerPct: 0.85, minCount: 3, windowDays: 7 },
    },
    evaluate({ transactions, now }, { threshold, lowerPct, minCount, windowDays }) {
      const floor = threshold * lowerPct;
      const near = outgoing(transactions)
        .filter((t) => t.amount >= floor && t.amount < threshold && now - t.ts <= windowDays * DAY);
      if (near.length < minCount) return null;
      return { count: near.length, total: round2(sum(near)), threshold, windowDays };
    },
  },
  {
    id: 'PASS_THROUGH',
    category: 'aml',
    defaults: { weight: 25, enabled: true, params: { windowHours: 48, ratio: 0.9, minAmount: 3000 } },
    evaluate({ transactions }, { windowHours, ratio, minAmount }) {
      const sorted = [...transactions].sort((a, b) => a.ts - b.ts);
      for (const inbound of sorted) {
        if (inbound.direction !== 'in' || inbound.amount < minAmount) continue;
        const outbound = sorted.find(
          (t) =>
            t.direction === 'out' &&
            t.ts > inbound.ts &&
            t.ts - inbound.ts <= windowHours * HOUR &&
            t.amount >= inbound.amount * ratio,
        );
        if (outbound) {
          return {
            inAmount: inbound.amount,
            outAmount: outbound.amount,
            hours: Math.max(1, Math.round((outbound.ts - inbound.ts) / HOUR)),
          };
        }
      }
      return null;
    },
  },
  {
    id: 'HIGH_RISK_JURISDICTION',
    category: 'geography',
    defaults: { weight: 20, enabled: true, params: { countries: DEFAULT_HIGH_RISK_COUNTRIES } },
    evaluate({ transactions }, { countries }) {
      const list = new Set(countries);
      const hits = transactions.filter((t) => list.has(t.counterpartyCountry));
      if (!hits.length) return null;
      return {
        count: hits.length,
        countries: [...new Set(hits.map((t) => t.counterpartyCountry))].join(', '),
        total: round2(sum(hits)),
      };
    },
  },
  {
    id: 'NEW_ACCOUNT_LARGE',
    category: 'behaviour',
    defaults: { weight: 20, enabled: true, params: { maxAgeDays: 30, minVolume: 5000 } },
    evaluate({ customer, transactions }, { maxAgeDays, minVolume }) {
      if (customer.accountAgeDays > maxAgeDays) return null;
      const volume = sum(outgoing(transactions));
      if (volume < minVolume) return null;
      return { ageDays: customer.accountAgeDays, volume: round2(volume) };
    },
  },
  {
    id: 'HIGH_VALUE',
    category: 'behaviour',
    defaults: { weight: 15, enabled: true, params: { threshold: 10000 } },
    evaluate({ transactions }, { threshold }) {
      const big = transactions.filter((t) => t.amount >= threshold);
      if (!big.length) return null;
      return { count: big.length, max: Math.max(...big.map((t) => t.amount)), threshold };
    },
  },
  {
    id: 'KYC_INCOMPLETE',
    category: 'kyc',
    defaults: { weight: 15, enabled: true, params: { minOutflow: 1000 } },
    evaluate({ customer, transactions }, { minOutflow }) {
      if (customer.kycStatus === 'verified') return null;
      const outflow = sum(outgoing(transactions));
      if (outflow < minOutflow) return null;
      return { status: customer.kycStatus, outflow: round2(outflow) };
    },
  },
  {
    id: 'INCOME_MISMATCH',
    category: 'kyc',
    defaults: { weight: 15, enabled: true, params: { multiplier: 3 } },
    evaluate({ customer, transactions, now }, { multiplier }) {
      if (!customer.monthlyIncome) return null;
      const volume = sum(transactions.filter((t) => now - t.ts <= 30 * DAY));
      const ratio = volume / customer.monthlyIncome;
      if (ratio < multiplier) return null;
      return { volume: round2(volume), income: customer.monthlyIncome, ratio: round2(ratio) };
    },
  },
  {
    id: 'VELOCITY',
    category: 'behaviour',
    defaults: { weight: 15, enabled: true, params: { maxPerDay: 10 } },
    evaluate({ transactions }, { maxPerDay }) {
      const sorted = [...transactions].sort((a, b) => a.ts - b.ts);
      let start = 0;
      let peak = 0;
      for (let end = 0; end < sorted.length; end++) {
        while (sorted[end].ts - sorted[start].ts > DAY) start++;
        peak = Math.max(peak, end - start + 1);
      }
      if (peak <= maxPerDay) return null;
      return { peak, maxPerDay };
    },
  },
  {
    id: 'ROUND_AMOUNTS',
    category: 'behaviour',
    defaults: { weight: 10, enabled: true, params: { unit: 1000, minCount: 3 } },
    evaluate({ transactions }, { unit, minCount }) {
      const round = transactions.filter((t) => t.amount >= unit && t.amount % unit === 0);
      if (round.length < minCount) return null;
      return { count: round.length, unit };
    },
  },
];

export const RULES_BY_ID = Object.fromEntries(RULES.map((r) => [r.id, r]));

/** Default, user-editable configuration: { [ruleId]: { enabled, weight, params } }. */
export function defaultRuleConfig() {
  return Object.fromEntries(RULES.map((r) => [r.id, structuredClone(r.defaults)]));
}

/** Merge a stored configuration over the defaults so new rules/params appear automatically. */
export function mergeRuleConfig(stored = {}) {
  const base = defaultRuleConfig();
  for (const [id, cfg] of Object.entries(stored)) {
    if (!base[id]) continue;
    base[id] = {
      ...base[id],
      ...cfg,
      params: { ...base[id].params, ...(cfg.params ?? {}) },
    };
  }
  return base;
}

export function levelFor(score, criticalHit) {
  if (criticalHit || score >= 80) return 'critical';
  if (score >= 60) return 'high';
  if (score >= 30) return 'medium';
  return 'low';
}

/**
 * Evaluate all enabled rules.
 * @param {{customer: object, transactions: object[], now: number, watchlist: object[]}} context
 * @param {object} config rule configuration (see defaultRuleConfig)
 */
export function evaluateRisk(context, config = defaultRuleConfig()) {
  const ctx = { watchlist: [], ...context };
  const hits = [];
  for (const rule of RULES) {
    const cfg = config[rule.id] ?? rule.defaults;
    if (!cfg.enabled) continue;
    const evidence = rule.evaluate(ctx, { ...rule.defaults.params, ...cfg.params });
    if (evidence) {
      hits.push({ id: rule.id, category: rule.category, weight: cfg.weight, critical: !!rule.critical, evidence });
    }
  }
  const score = Math.min(100, hits.reduce((acc, h) => acc + h.weight, 0));
  const level = levelFor(score, hits.some((h) => h.critical));
  return { score, level, hits, recommendation: RECOMMENDATIONS[level] };
}
