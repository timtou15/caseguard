# Security policy

CaseGuard is a static demo that runs entirely in the browser and stores data only in the visitor's `localStorage`. It contains no real personal data.

If you find a security issue (for example a way to inject markup or script through case data), please open a private report through **GitHub → Security → Report a vulnerability** on this repository instead of a public issue.

Defences already in place:

- DOM is built with text nodes only (no `innerHTML`).
- Strict Content-Security-Policy (no inline scripts, same-origin resources only).
- CSV export neutralises spreadsheet formula injection.
