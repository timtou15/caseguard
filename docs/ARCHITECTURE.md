# Architecture

CaseGuard is a static single-page application. Everything runs in the browser; there is no backend and no build step.

## Layers

```
views  ──actions──▶  store  ──▶  engine (pure)
  ▲                    │
  └──── state ─────────┘
```

| Layer | Folder | Responsibility | Depends on |
|---|---|---|---|
| Engine | `src/engine` | Business rules: risk scoring, fuzzy matching, SLA timers, KPIs, QA scoring, macros, CSV. **No DOM, no globals, no clock** (the current time is always a parameter). | nothing |
| Data | `src/data` | Fictional domain content (watchlist, policies, macros, articles) and the deterministic dataset generator. | engine |
| Store | `src/store.js` | Single source of truth, persistence in `localStorage`, selectors, and the only place where data changes. Every action that touches a case appends an audit event. | engine, data |
| UI kit | `src/ui` | DOM helper `h()`, icons, formatting, badges, SVG charts. | i18n |
| Views | `src/views` | One module per screen. A view is a function `state → DOM`. | store, ui, engine |
| Shell | `src/main.js` | Layout, routing, command palette, keyboard shortcuts, live refresh. | everything above |

The engine never imports from the UI, so it can be tested with `node --test` without a browser.

## Rendering model

The app re-renders the current view whenever:

- the store changes (`subscribe`),
- the route changes (`hashchange`),
- a view asks for it (`caseguard:render` event, used for local UI state such as filters),
- every 30 seconds, so SLA countdowns stay live (skipped while the user is typing).

Views are cheap to rebuild (a few hundred nodes). State that must survive a re-render, such as a half-written reply, lives in module-level objects (`drafts` in `case.js`, `ui` in `queue.js`).

## Data flow of a decision

1. The analyst fills outcome, policy and justification in the case view.
2. The view validates the form (required fields, minimum justification length).
3. `store.resolve()` re-checks the **four-eyes rule** in the store, so the control does not depend on the form alone.
4. The case is updated, an internal note is added and a `resolved` audit event with the risk score (and second approver, when present) is appended.
5. Subscribers re-render; dashboards and QA pick up the change immediately.

## Risk evaluation

`evaluateRisk(context, config)` runs every enabled rule from `RULES` against the customer and their transactions. A rule returns `null` or an **evidence object**; the evidence is shown to the analyst through `rule.<ID>.evidence` translations. The score is the capped sum of weights. See [RISK_RULES.md](RISK_RULES.md).

Results are memoised per customer in the store and the cache is cleared when the rule configuration changes.

## Synthetic data

`generateDataset({ seed, now })` uses a seeded PRNG (mulberry32), so the same seed always produces the same customers, transactions and cases. One customer in three receives an injected scenario (structuring, sanctions near-match, pass-through...). A few showcase cases are guaranteed to be open so the guided tour always works.

When a saved dataset is older than 6 hours, `rebaseDataset()` moves every timestamp forward by the same delta, so SLAs and charts always look current.

## Security

- **No `innerHTML`.** `h()` creates text nodes for every string, so case content cannot inject markup.
- **Content-Security-Policy** in `index.html`: scripts and styles only from the same origin, no inline scripts, `form-action 'none'`.
- **CSV export** escapes cells that start with `=`, `+`, `-`, `@` (formula injection).
- **No real data.** All people, companies and watchlist entries are fictional.

## Internationalisation

`src/i18n.js` holds the English and Brazilian Portuguese dictionaries. `npm run check` fails the build when:

- a key exists in one language but not the other,
- the placeholders (`{name}`) differ between languages,
- the code uses a literal key that does not exist,
- a dynamic key family (case types, rules, policies...) is incomplete.
