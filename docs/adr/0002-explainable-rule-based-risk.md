# ADR 0002: Explainable, rule-based risk scoring

- Status: accepted
- Date: 2026-12-18

## Context

Risk decisions in KYC/AML and Trust & Safety must be explainable to the analyst, to QA and to auditors. A black-box score that says "73" without a reason cannot be defended in an audit and is hard to calibrate.

## Decision

The risk score is the capped sum of the weights of independent rules. Each rule is a pure function that returns the **evidence** that made it fire (for example "3 transfers totalling $28,400 just below $10,000 in 7 days"). Some rules are flagged **critical** and force the highest level whatever the score.

## Consequences

- Every point of the score can be traced to a rule and a piece of evidence.
- Operations can tune weights and thresholds without code changes, and see the impact before applying it.
- Rules are easy to unit-test in isolation.
- A rules engine does not learn on its own; in production it would complement (not replace) statistical models, with the same explainability requirement.
