# Design

## Idea: an instrument panel where colour means risk

An analyst scans this screen all day. Graphite surfaces and hairlines stay quiet so that the only saturated colours, green to red, always answer one question: how risky is this? Indigo is reserved for actions.

The living reference is [`design-system.html`](../design-system.html). It reads the tokens in `styles/tokens.css` and measures contrast in the browser, so it cannot drift from the product.

## Decisions

| Decision | Why |
|---|---|
| The dashboard opens with a sentence ("36 open cases. 4 critical.") | It answers the first question of a shift before any chart does. |
| Six KPIs share one panel, split by hairlines | They are read as a row and compared, not opened as separate cards. |
| Depth from small steps of lightness, no shadows | Shadows disappear on near-black and add noise on white. |
| Geist and Geist Mono, self-hosted | Neutral, legible in dense tables, and `font-src` stays `'self'`. |
| Risk colours always come with a word or a number | Colour is never the only cue. |

## 3D signature: the risk shield

`src/ui/shield.js` turns the logo into a chart. The shield is cut into exactly one plate per open case: a Voronoi partition, relaxed until the plates have similar sizes. The riskiest cases take the central plates. Low-risk plates stay plain metal with a quiet edge, so the eye goes straight to the critical ones, which stand out and glow. Hover lifts a plate and names the case; click opens it. The same numbers are in the legend beside it, so the canvas is hidden from assistive technology.

`src/ui/stage.js` is the WebGL canvas: no dependencies, one context per session. It draws a still frame under `prefers-reduced-motion`, stops off-screen or in a background tab, and the band falls back to text when WebGL is missing.
