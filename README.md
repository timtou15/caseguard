<div align="center">

<img src="assets/favicon.svg" width="64" alt="CaseGuard logo">

# CaseGuard

**A support & risk operations console: live SLAs, an explainable AML/KYC risk engine, sanctions screening, four-eyes approvals, QA calibration and a full audit trail.**

[![CI](https://github.com/timtou15/caseguard/actions/workflows/ci.yml/badge.svg)](https://github.com/timtou15/caseguard/actions/workflows/ci.yml)
[![Deploy](https://github.com/timtou15/caseguard/actions/workflows/pages.yml/badge.svg)](https://github.com/timtou15/caseguard/actions/workflows/pages.yml)
![Dependencies](https://img.shields.io/badge/dependencies-0-success)
![Coverage](https://img.shields.io/badge/engine%20coverage-99%25-success)
![License](https://img.shields.io/badge/license-MIT-blue)

### [▶ Live demo](https://timtou15.github.io/caseguard/) · [Leia em português](README.pt-BR.md)

<img src="docs/demo.gif" alt="Walk-through: the risk shield, a critical case, the second approver, a rule change with its impact, and the audit trail" width="900">

</div>

---

## Why this project

Support, Trust & Safety and FinCrime teams all work the same way: **a queue of cases, a clock (SLA), a policy, a decision and a record of why**. CaseGuard is a working console built around that loop. It shows how I think about operations, not just about screens:

- Which case should be handled **first**? (SLA countdown per priority)
- **Why** is this customer risky? (every point of the risk score comes from a rule you can read)
- Who can **approve** a critical case? (four-eyes principle, enforced in code)
- How do we know the team is deciding **consistently**? (QA scorecard and calibration)
- Can an auditor **reconstruct** what happened? (append-only audit trail, CSV export)

> All people, companies, transactions and watchlist entries are fictional and generated in the browser.

## Features

| Area | What you can do |
|---|---|
| **Dashboard** | First-response and resolution SLA, FCR, CSAT, escalation rate and backlog, each compared with the previous period and its target. Created vs resolved trend, open cases by risk, team leaderboard, and a "needs attention now" list. |
| **Case queue** | Saved views (my cases, unassigned, SLA at risk, high risk), search, filters, sortable columns, live SLA countdowns, bulk assignment and keyboard navigation (`J`/`K`/`Enter`, `/`). |
| **Case workspace** | Conversation timeline, reply with **macros** (placeholders filled automatically, blocked if a field is missing), internal notes, request documents, escalate to a specialist team, and resolve with outcome + policy + justification. |
| **Risk engine** | 10 explainable rules: sanctions/PEP fuzzy match, structuring, pass-through (mule), high-risk jurisdiction, new account with large volume, high value, incomplete KYC, income mismatch, velocity and round amounts. Suspicious transactions are highlighted. |
| **Four-eyes control** | A *critical* case cannot be approved without a senior second approver, who is written to the audit trail. |
| **Rules lab** | Toggle rules, change weights and thresholds, and see an **impact simulation** (how many cases change risk level). Includes a live sanctions-screening tester (Jaro-Winkler). |
| **Quality (QA)** | Weighted scorecard with critical-error auto-fail, pass rate, average score and analyst–reviewer **calibration**. |
| **Knowledge base** | Playbooks (sanctions hits, structuring, KYC documents, account takeover, audit-ready notes, escalation matrix) and response macros. |
| **Audit trail** | Every action with actor and timestamp, filters, pagination and CSV export protected against formula injection. |
| **UX** | English / Portuguese, light / dark theme, command palette (`Ctrl/⌘ + K`), responsive layout, accessible markup. |

## Screenshots

| Case workspace (risk explained) | Risk rules + impact simulation |
|---|---|
| <img src="docs/screenshots/case.png" alt="Case view with risk assessment"> | <img src="docs/screenshots/rules.png" alt="Rules configuration and impact simulation"> |

| Case queue | Quality assurance |
|---|---|
| <img src="docs/screenshots/queue.png" alt="Case queue with SLA countdowns"> | <img src="docs/screenshots/qa.png" alt="QA scorecard and calibration"> |

## Try it in 3 minutes

1. Open the [live demo](https://timtou15.github.io/caseguard/#/about) and follow the guided tour.
2. Open a **new** case, insert a macro and send the first reply: the first-response SLA timer stops.
3. Open the **critical** case flagged by the sanctions rule and try to approve it: the four-eyes control asks for a second approver.
4. In **Risk rules**, raise the weight of a rule and watch the impact simulation.
5. In **Audit trail**, find your own actions and export them to CSV.

## Architecture

```mermaid
flowchart LR
  subgraph UI["UI (views)"]
    D[Dashboard] --- Q[Queue] --- C[Case] --- R[Rules] --- QA[QA] --- KB[Knowledge] --- A[Audit]
  end
  UI -->|actions| S[(Store<br/>localStorage)]
  S -->|state| UI
  S --> E
  subgraph E["Engine (pure functions, unit-tested)"]
    RISK[risk.js<br/>rules + score]
    FZ[fuzzy.js<br/>Jaro-Winkler]
    SLA[sla.js]
    M[metrics.js]
    QAE[qa.js]
    TX[text.js<br/>macros · CSV · PRNG]
  end
  SEED[seed.js<br/>synthetic data] --> S
  RISK --> FZ
```

- **No framework, no dependencies.** ES modules, a small store, a hash router and SVG charts written from scratch.
- **Business logic is pure and tested.** Everything in `src/engine` is free of DOM code and covered by `node:test`.
- **XSS-safe by construction.** The DOM helper only creates text nodes; there is no `innerHTML`. A strict Content-Security-Policy blocks inline scripts.
- **Reproducible data.** A seeded PRNG generates the same dataset every time, and timestamps are shifted so SLAs always look "live".

More detail in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), the rule catalogue in [docs/RISK_RULES.md](docs/RISK_RULES.md) and design decisions in [docs/adr](docs/adr).

## Project structure

```
caseguard/
├── index.html              # App shell, CSP, meta tags
├── styles/main.css         # Design tokens, light/dark themes, components
├── src/
│   ├── main.js             # Bootstrap, layout, command palette, shortcuts
│   ├── router.js           # Hash router
│   ├── store.js            # State, persistence, actions (+ audit logging)
│   ├── i18n.js             # EN / PT-BR dictionaries
│   ├── engine/             # Pure business logic (tested)
│   ├── data/               # Fictional content + synthetic data generator
│   ├── ui/                 # DOM helpers, icons, SVG charts
│   └── views/              # One module per screen
├── tests/                  # node:test unit tests
├── scripts/                # Dev server and i18n / syntax quality gate
└── docs/                   # Architecture, rules, design, ADRs, screenshots
```

## Running locally

Requires Node.js 22+ (only for the dev server and tests; the app itself is static).

```bash
git clone https://github.com/timtou15/caseguard.git
cd caseguard
npm start          # http://localhost:5173
npm test           # unit tests
npm run check      # i18n completeness + syntax check
npm run test:coverage
```

No `npm install` is needed: the project has zero dependencies.

## Quality

- **36 unit tests**, 99% line coverage of the engine (`npm run test:coverage`).
- **CI on every push** (GitHub Actions, Node 22 and 24): tests + i18n/syntax gate.
- **Continuous deployment** to GitHub Pages.
- **i18n gate:** both languages must have exactly the same 470+ keys and placeholders.
- **Accessibility:** semantic landmarks, skip link, labelled controls, `aria-sort`, `aria-current`, focus styles, `prefers-reduced-motion`.

## Domain glossary

| Term | Meaning |
|---|---|
| SLA | Service Level Agreement: target time for first response and resolution, by priority. |
| FCR | First Contact Resolution: solved without the customer coming back. |
| CSAT | Customer Satisfaction: share of 4–5 ratings. |
| KYC | Know Your Customer: identity and profile verification. |
| AML | Anti-Money Laundering. |
| Structuring | Splitting transfers to stay below a reporting threshold. |
| PEP | Politically Exposed Person. |
| Tipping-off | Telling a customer they are under investigation (forbidden). |
| Four-eyes | A decision that needs two people. |

## Author

**Luiz Carlos Gomes Cabral**, computer engineer with experience in customer and technical support, Trust & Safety (content moderation for Meta platforms) and operations. Bilingual Portuguese / English.

[LinkedIn](https://www.linkedin.com/in/luiz-carlos-g-431472240) · [GitHub](https://github.com/timtou15)

## License

[MIT](LICENSE)
