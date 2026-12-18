/**
 * Quality assurance scorecard and calibration.
 * Mirrors how QA teams in support and Trust & Safety audit a sample of closed cases.
 */

export const QA_CRITERIA = [
  { id: 'decision', weight: 40 }, // Correct outcome according to policy
  { id: 'justification', weight: 20 }, // Decision explained with policy reference
  { id: 'documentation', weight: 20 }, // Notes are audit-ready: evidence, context, next steps
  { id: 'communication', weight: 10 }, // Clear, empathetic, accurate customer message
  { id: 'sla', weight: 10 }, // Handled within the SLA
];

export const PASS_MARK = 85;

/**
 * @param {{[criterionId: string]: 0 | 0.5 | 1}} answers 1 = meets, 0.5 = partially, 0 = does not meet
 * @returns {{score: number, pass: boolean, autoFail: boolean}}
 */
export function scoreReview(answers) {
  const score = Math.round(
    QA_CRITERIA.reduce((acc, c) => acc + c.weight * (answers[c.id] ?? 0), 0),
  );
  // A wrong decision is a critical error: the review fails whatever the rest says.
  const autoFail = (answers.decision ?? 0) === 0;
  return { score, pass: !autoFail && score >= PASS_MARK, autoFail };
}

/** Aggregate QA results: average, pass rate and agreement between analyst and reviewer. */
export function qaSummary(reviews) {
  if (!reviews.length) return { count: 0, average: null, passRate: null, agreement: null };
  const average = reviews.reduce((a, r) => a + r.score, 0) / reviews.length;
  const passRate = (reviews.filter((r) => r.pass).length / reviews.length) * 100;
  const agreement = (reviews.filter((r) => r.reviewerDecision === r.agentDecision).length / reviews.length) * 100;
  return { count: reviews.length, average, passRate, agreement };
}
