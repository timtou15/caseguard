# Risk rules

The risk engine (`src/engine/risk.js`) is rule-based on purpose: in compliance work, an analyst must be able to explain every decision to an auditor or a regulator. Each rule below returns the evidence that made it fire, and that evidence is shown in the case view.

> The thresholds and lists are illustrative defaults for a demo, not legal advice. Real programmes are set by each institution's risk appetite and local regulation.

## Scoring

- **Score** = sum of the weights of the rules that fired, capped at 100.
- **Level**: `low` 0–29 · `medium` 30–59 · `high` 60–79 · `critical` 80+ **or** any critical rule.
- **Recommendation**: low → approve · medium → request information · high → escalate to FinCrime · critical → restrict and escalate.

All weights and parameters can be changed on the **Risk rules** screen; the impact simulation shows how many cases change level.

## Catalogue

| Rule | Category | Default weight | Fires when | Parameters |
|---|---|---|---|---|
| `SANCTIONS_MATCH` | Sanctions | 45, **critical** | A counterparty name is ≥ 88% similar (Jaro-Winkler, accent- and order-insensitive, legal suffixes removed) to a watchlist entry or alias. | `threshold` |
| `STRUCTURING` | AML | 30 | ≥ 3 outgoing transfers between 85% and 100% of the reporting threshold within 7 days. | `threshold`, `lowerPct`, `minCount`, `windowDays` |
| `PASS_THROUGH` | AML | 25 | An inflow ≥ 3,000 is followed within 48 h by an outflow of ≥ 90% of it. | `windowHours`, `ratio`, `minAmount` |
| `HIGH_RISK_JURISDICTION` | Geography | 20 | Any transaction with a counterparty in a listed country. | `countries` |
| `NEW_ACCOUNT_LARGE` | Behaviour | 20 | Account younger than 30 days has sent ≥ 5,000. | `maxAgeDays`, `minVolume` |
| `HIGH_VALUE` | Behaviour | 15 | Any single transaction ≥ the reporting threshold. | `threshold` |
| `KYC_INCOMPLETE` | KYC | 15 | KYC is not verified and outflows ≥ 1,000. | `minOutflow` |
| `INCOME_MISMATCH` | KYC | 15 | 30-day volume ≥ 3× the declared monthly income. | `multiplier` |
| `VELOCITY` | Behaviour | 15 | More than 10 transactions inside any 24 h sliding window. | `maxPerDay` |
| `ROUND_AMOUNTS` | Behaviour | 10 | ≥ 3 transactions in exact multiples of 1,000. | `unit`, `minCount` |

## Controls around the engine

- **Four-eyes principle**: a case at `critical` level cannot be resolved as *approved* unless a senior analyst or team lead other than the current user is recorded as second approver. The check lives in `store.resolve()`, not only in the form.
- **No tipping-off**: the restriction macro deliberately does not tell the customer why the account was restricted.
- **Audit**: every rule change is written to the audit trail with the new values.

## Adding a rule

1. Add an object to `RULES` in `src/engine/risk.js` with `id`, `category`, `defaults` (`weight`, `enabled`, `params`) and a pure `evaluate(context, params)` that returns evidence or `null`.
2. Add `rule.<ID>.name`, `.short`, `.desc` and `.evidence` to both dictionaries in `src/i18n.js` (and `param.<name>` for new parameters). `npm run check` will tell you if something is missing.
3. Add tests in `tests/risk.test.js` for a case that fires and one that does not.
