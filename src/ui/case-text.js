/**
 * Case texts in the visitor's language.
 * The dataset keeps the canned English texts (also in data saved by older versions);
 * these helpers swap them for the translation at display time. Text typed by the
 * analyst is shown as it was written.
 */
import { SUBJECTS, DESCRIPTIONS } from '../data/seed.js';
import { t } from '../i18n.js';

export function caseSubject(c) {
  const i = SUBJECTS[c.type]?.indexOf(c.subject) ?? -1;
  return i < 0 ? c.subject : t(`subject.${c.type}.${i}`);
}

export function caseDescription(c) {
  return c.description === DESCRIPTIONS[c.type] ? t(`description.${c.type}`) : c.description;
}

const AUTO_NOTE = /^Reviewed customer profile and last 30 days of activity\. Risk score (\d+) \((\w+)\)\. Decision: (\w+) under ([\w-]+)\.$/;

export function noteText(n) {
  const m = AUTO_NOTE.exec(n.text ?? '');
  if (!m) return n.text;
  return t('note.autoResolved', { score: m[1], level: t(`risk.level.${m[2]}`), decision: t(`decision.${m[3]}`), policy: m[4] });
}

/** Both languages, so search finds a case whichever language the visitor types in. */
export const subjectSearchText = (c) => `${c.subject} ${caseSubject(c)}`;
