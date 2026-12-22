# Changelog

All notable changes to this project are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [Semantic Versioning](https://semver.org/).

## [1.2.1] - 2026-12-22

### Fixed

- Case subjects, customer messages and the generated resolution note now follow the interface language. In Portuguese, the risk shield, queue, case page, QA and search no longer show them in English, and search finds a case in either language.

## [1.2.0] - 2026-12-22

### Changed

- The risk shield is now a solid object cut into one plate per open case (Voronoi partition, lit in WebGL). Critical plates stand out and glow; hover lifts a plate and names the case.

## [1.1.0] - 2026-12-22

### Added

- Risk shield: a WebGL chart on the dashboard where every bright point is an open case, coloured by risk. Hover names the case, click opens it.
- Living design system at `/design-system.html`, which reads the real tokens and measures contrast.
- Self-hosted Geist and Geist Mono; cross-fade between pages.

### Changed

- New visual identity: graphite surfaces, hairlines, one indigo signal, and colour that only means risk. Tokens moved to `styles/tokens.css`.
- Light-theme status colours now meet WCAG AA.

### Fixed

- `npm run check` and `npm start` work when the folder path has spaces.

## [1.0.0] - 2026-12-18

### Added

- Operations dashboard: SLA, FCR, CSAT, escalation rate and backlog with period comparison and targets; trend, risk mix, case mix and team performance.
- Case queue with saved views, search, filters, sorting, live SLA countdowns, bulk assignment and keyboard navigation.
- Case workspace: timeline, replies with macros, internal notes, document requests, escalation, resolution with policy and justification.
- Explainable risk engine with 10 rules, including sanctions fuzzy matching (Jaro-Winkler) and structuring detection.
- Four-eyes control for approving critical cases.
- Risk rules lab with impact simulation and sanctions-screening tester.
- QA scorecard with calibration metrics.
- Knowledge base with playbooks and response macros.
- Append-only audit trail with CSV export (formula-injection safe).
- English / Portuguese UI, light / dark theme, command palette, responsive layout.
- Unit tests, i18n quality gate, CI and GitHub Pages deployment.
