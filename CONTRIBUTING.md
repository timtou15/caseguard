# Contributing

Thanks for your interest! This is a portfolio project, but issues and suggestions are welcome.

## Setup

```bash
git clone https://github.com/timtou15/caseguard.git
cd caseguard
npm start    # http://localhost:5173
```

Node.js 20+ is enough. There are no dependencies to install.

## Before opening a pull request

```bash
npm test         # unit tests
npm run check    # i18n completeness and syntax
```

Both run in CI and must pass.

## Conventions

- **Branches:** `feat/...`, `fix/...`, `docs/...`, `chore/...`.
- **Commits:** [Conventional Commits](https://www.conventionalcommits.org/) (`feat: add velocity rule`).
- **Business logic** goes in `src/engine` as pure functions, with tests. Views must not contain business rules.
- **Never use `innerHTML`.** Build DOM with `h()` from `src/ui/dom.js`.
- **Every user-facing string** goes through `t()` and must exist in both languages.
- **Every state change** to a case goes through a store action, which writes the audit trail.
- Formatting follows `.editorconfig` (2 spaces, LF, single quotes).
