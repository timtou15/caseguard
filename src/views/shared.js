import { fmt } from '../ui/dom.js';
import { t } from '../i18n.js';

const MONEY_KEYS = new Set(['total', 'volume', 'max', 'outflow', 'inAmount', 'outAmount', 'income', 'threshold']);

/** Human-readable evidence for a rule hit, e.g. "3 transfers totalling $28,400 just below $10,000". */
export function ruleEvidence(hit) {
  const vars = {};
  for (const [key, value] of Object.entries(hit.evidence)) {
    if (MONEY_KEYS.has(key) && typeof value === 'number') vars[key] = fmt.money(value);
    else if (key === 'status') vars[key] = t(`kyc.${value}`);
    else if (typeof value === 'number') vars[key] = fmt.number(value, Number.isInteger(value) ? 0 : 2);
    else vars[key] = value;
  }
  return t(`rule.${hit.id}.evidence`, vars);
}

/** Which transactions explain the rules that fired (highlighted in the case view). */
export function flaggedTransactions(transactions, hits, config) {
  const flagged = new Map();
  const mark = (tx, ruleId) => flagged.set(tx.id, [...(flagged.get(tx.id) ?? []), ruleId]);
  for (const hit of hits) {
    const params = config[hit.id]?.params ?? {};
    for (const tx of transactions) {
      if (hit.id === 'SANCTIONS_MATCH' && tx.counterparty === hit.evidence.counterparty) mark(tx, hit.id);
      if (hit.id === 'HIGH_RISK_JURISDICTION' && params.countries?.includes(tx.counterpartyCountry)) mark(tx, hit.id);
      if (hit.id === 'STRUCTURING' && tx.direction === 'out' && tx.amount >= params.threshold * params.lowerPct && tx.amount < params.threshold) mark(tx, hit.id);
      if (hit.id === 'HIGH_VALUE' && tx.amount >= params.threshold) mark(tx, hit.id);
      if (hit.id === 'PASS_THROUGH' && (tx.amount === hit.evidence.inAmount || tx.amount === hit.evidence.outAmount)) mark(tx, hit.id);
    }
  }
  return flagged;
}

/** Render "paragraph\n\n- bullet" text without innerHTML. */
export function richText(h, text) {
  return text.split('\n\n').map((block) => {
    const lines = block.split('\n');
    if (lines.every((l) => l.startsWith('- '))) return h('ul', null, lines.map((l) => h('li', null, l.slice(2))));
    return h('p', null, lines.flatMap((l, i) => (i ? [h('br'), l] : [l])));
  });
}
