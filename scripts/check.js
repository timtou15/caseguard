/**
 * Static quality gate, run in CI:
 *  1. EN and PT dictionaries have exactly the same keys and placeholders.
 *  2. Every literal t('key') used in src/ exists.
 *  3. Every dynamic key family (types, statuses, rules...) is fully translated.
 *  4. Every JS file in src/ parses.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { en, pt } from '../src/i18n.js';
import { RULES, RISK_LEVELS, RECOMMENDATIONS } from '../src/engine/risk.js';
import { QA_CRITERIA } from '../src/engine/qa.js';
import { SUBJECTS, DESCRIPTIONS } from '../src/data/seed.js';
import { CASE_TYPES, STATUSES, CHANNELS, DECISIONS, ESCALATION_TEAMS, POLICIES, AGENTS, KB_ARTICLES } from '../src/data/content.js';

const errors = [];
const root = fileURLToPath(new URL('..', import.meta.url));

// 1. Same keys and placeholders ------------------------------------------------------
const placeholders = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',');
for (const key of Object.keys(en)) {
  if (!(key in pt)) errors.push(`Missing PT translation: ${key}`);
  else if (placeholders(en[key]) !== placeholders(pt[key])) errors.push(`Placeholder mismatch in ${key}`);
}
for (const key of Object.keys(pt)) if (!(key in en)) errors.push(`Missing EN translation: ${key}`);

// 2. Literal keys used in the code ---------------------------------------------------------
const files = [];
(function walk(dir) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path);
    else if (name.endsWith('.js')) files.push(path);
  }
})(join(root, 'src'));

for (const file of files) {
  const source = readFileSync(file, 'utf8');
  for (const match of source.matchAll(/\bt\(\s*'([^']+)'/g)) {
    if (!(match[1] in en)) errors.push(`${relative(root, file)}: unknown key '${match[1]}'`);
  }
  try {
    execFileSync(process.execPath, ['--check', file], { stdio: 'pipe' });
  } catch (e) {
    errors.push(`${relative(root, file)}: syntax error\n${e.stderr}`);
  }
}

// 3. Dynamic key families -------------------------------------------------------------------
const params = new Set(RULES.flatMap((r) => Object.keys(r.defaults.params)));
const families = [
  ...CASE_TYPES.map((x) => `type.${x}`),
  ...Object.entries(SUBJECTS).flatMap(([type, list]) => list.map((_, i) => `subject.${type}.${i}`)),
  ...Object.keys(DESCRIPTIONS).map((type) => `description.${type}`),
  ...STATUSES.map((x) => `status.${x}`),
  ...CHANNELS.map((x) => `channel.${x}`),
  ...DECISIONS.map((x) => `decision.${x}`),
  ...ESCALATION_TEAMS.map((x) => `team.${x}`),
  ...POLICIES.map((x) => `policy.${x.id}`),
  ...[...new Set(AGENTS.map((a) => a.role))].map((x) => `role.${x}`),
  ...[...new Set(KB_ARTICLES.map((a) => a.category))].map((x) => `kbcat.${x}`),
  ...[...new Set(RULES.map((r) => r.category))].map((x) => `category.${x}`),
  ...RULES.flatMap((r) => ['name', 'short', 'desc', 'evidence'].map((p) => `rule.${r.id}.${p}`)),
  ...[...params].map((x) => `param.${x}`),
  ...RISK_LEVELS.flatMap((x) => [`risk.level.${x}`, `rules.level.${x}`]),
  ...Object.values(RECOMMENDATIONS).flatMap((x) => [`recommendation.${x}`, `recommendation.${x}.hint`]),
  ...QA_CRITERIA.flatMap((c) => [`qa.criterion.${c.id}`, `qa.criterion.${c.id}.hint`]),
  ...['met', 'on_track', 'at_risk', 'breached'].map((x) => `sla.state.${x}`),
];
for (const key of families) if (!(key in en)) errors.push(`Missing dynamic key: ${key}`);

if (errors.length) {
  console.error(`✖ ${errors.length} problem(s):\n- ${errors.join('\n- ')}`);
  process.exit(1);
}
console.log(`✔ i18n OK (${Object.keys(en).length} keys × 2 languages), ${files.length} source files parsed.`);
