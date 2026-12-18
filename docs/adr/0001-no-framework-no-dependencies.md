# ADR 0001: No framework and no runtime dependencies

- Status: accepted
- Date: 2026-12-18

## Context

CaseGuard is a portfolio project that recruiters and hiring managers open from a link. It must load instantly, run anywhere (including GitHub Pages) and stay readable for someone reviewing the code for a few minutes.

## Decision

Use plain ES modules, a small DOM helper (`h()`), a hash router and hand-written SVG charts. No React/Vue, no bundler, no npm dependencies.

## Consequences

- Zero install and zero build: `npm start` serves the folder, GitHub Pages serves it as is.
- No supply-chain risk and nothing to keep up to date.
- The whole app is visible in about 25 small files.
- We re-render a view on every change instead of diffing. This is fast enough for a few hundred nodes and keeps the model simple; a larger product would move to a framework with a virtual DOM or signals.
