/**
 * Fuzzy name matching for sanctions / watchlist screening.
 *
 * Real screening tools compare names that were typed by humans, transliterated
 * from other alphabets or deliberately altered. We normalise both sides and then
 * score them with Jaro-Winkler, both on the raw order and on alphabetically
 * sorted tokens (so "Drazenko Viktor" still matches "Viktor Drazenko").
 */

const LEGAL_SUFFIXES = new Set([
  'llc', 'ltd', 'limited', 'inc', 'corp', 'corporation', 'co', 'company',
  'sa', 'ag', 'gmbh', 'plc', 'bv', 'srl', 'ltda', 'me', 'eireli', 'holding', 'holdings',
]);

/** Lowercase, strip accents and punctuation, drop legal suffixes. */
export function normalizeName(name) {
  return String(name ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((token) => token && !LEGAL_SUFFIXES.has(token))
    .join(' ');
}

/** Jaro similarity between two strings, 0..1. */
export function jaro(a, b) {
  if (a === b) return a.length ? 1 : 0;
  if (!a.length || !b.length) return 0;

  const window = Math.max(0, Math.floor(Math.max(a.length, b.length) / 2) - 1);
  const aMatches = new Array(a.length).fill(false);
  const bMatches = new Array(b.length).fill(false);
  let matches = 0;

  for (let i = 0; i < a.length; i++) {
    const start = Math.max(0, i - window);
    const end = Math.min(i + window + 1, b.length);
    for (let j = start; j < end; j++) {
      if (bMatches[j] || a[i] !== b[j]) continue;
      aMatches[i] = true;
      bMatches[j] = true;
      matches++;
      break;
    }
  }
  if (matches === 0) return 0;

  let transpositions = 0;
  let k = 0;
  for (let i = 0; i < a.length; i++) {
    if (!aMatches[i]) continue;
    while (!bMatches[k]) k++;
    if (a[i] !== b[k]) transpositions++;
    k++;
  }

  return (
    matches / a.length +
    matches / b.length +
    (matches - transpositions / 2) / matches
  ) / 3;
}

/** Jaro-Winkler: Jaro plus a bonus for a shared prefix (up to 4 chars). */
export function jaroWinkler(a, b, prefixScale = 0.1) {
  const j = jaro(a, b);
  let prefix = 0;
  while (prefix < 4 && prefix < a.length && prefix < b.length && a[prefix] === b[prefix]) {
    prefix++;
  }
  return j + prefix * prefixScale * (1 - j);
}

const sortTokens = (s) => s.split(' ').sort().join(' ');

/** Best similarity between two names, order-insensitive. */
export function nameSimilarity(a, b) {
  const na = normalizeName(a);
  const nb = normalizeName(b);
  if (!na || !nb) return 0;
  return Math.max(jaroWinkler(na, nb), jaroWinkler(sortTokens(na), sortTokens(nb)));
}

/**
 * Screen a name against a watchlist.
 * @param {string} name
 * @param {{name: string, list: string, aliases?: string[]}[]} watchlist
 * @param {number} threshold 0..1
 * @returns {{entry: object, matchedName: string, score: number}[]} best match per entry, sorted desc
 */
export function screenName(name, watchlist, threshold = 0.88) {
  const results = [];
  for (const entry of watchlist) {
    const candidates = [entry.name, ...(entry.aliases ?? [])];
    let best = { score: 0, matchedName: entry.name };
    for (const candidate of candidates) {
      const score = nameSimilarity(name, candidate);
      if (score > best.score) best = { score, matchedName: candidate };
    }
    if (best.score >= threshold) results.push({ entry, ...best });
  }
  return results.sort((x, y) => y.score - x.score);
}
