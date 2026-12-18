# ADR 0003: Local-first state with deterministic synthetic data

- Status: accepted
- Date: 2026-12-18

## Context

The demo must work without a backend, never expose real personal data and still feel like a live operation (SLA timers that tick, a queue with fresh work).

## Decision

- Generate the dataset in the browser with a seeded PRNG, so it is reproducible and testable.
- Persist state in `localStorage`; "Reset demo data" regenerates it.
- When the stored data is more than 6 hours old, shift every timestamp by the same delta so relative times (SLA, "created 2 h ago") stay realistic.
- Keep every name, company and watchlist entry fictional.

## Consequences

- Each visitor has an isolated sandbox; nothing is shared or sent anywhere.
- Changes are lost if the visitor clears the browser storage, which is acceptable for a demo.
- Moving to a real backend means replacing the store's persistence and actions with API calls; views and engine stay the same.
