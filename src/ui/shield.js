/**
 * Risk shield: the dashboard's signature element. The dim points draw the shield;
 * each bright point is one real open case, coloured by its risk level. Critical
 * cases pulse. Hover shows the case, click opens it.
 */
import { createField } from './particles.js';

/** Small deterministic generator, so the shield always looks the same. */
function createRandom(seed) {
  let a = seed;
  return () => { a = (a * 1664525 + 1013904223) % 4294967296; return a / 4294967296; };
}

const TONE = { low: 1, medium: 2, high: 3, critical: 5 };
const SIZE = { low: 6, medium: 7.5, high: 9, critical: 11 };

/** Half-width of the shield at height y (−1 bottom … 1 top). */
export function shieldWidth(y) {
  if (y > 1 || y < -1) return 0;
  if (y > 0.1) return 0.8;
  const k = (y + 1) / 1.1;
  return 0.8 * Math.sin((k * Math.PI) / 2) ** 0.8;
}

export function shieldPoints(cases, random) {
  const points = [];
  const depth = (x, y, w) => 0.34 * Math.sqrt(Math.max(0, 1 - (x / (w || 1)) ** 2)) * (1 - 0.25 * y * y);
  // Shell: contour lines on the front and the back give the volume.
  for (let row = 0; row <= 46; row++) {
    const y = -1 + (row / 46) * 2;
    const w = shieldWidth(y);
    const n = Math.max(1, Math.round(w * 44));
    for (let i = 0; i <= n; i++) {
      const x = n === 1 ? 0 : -w + (i / n) * 2 * w;
      const crown = 0.2 * (1 - Math.abs(x) / 0.8) ** 1.4 * Math.max(0, y) ** 3;
      const edge = i === 0 || i === n || row === 46;
      for (const side of [1, -1]) {
        if (side === -1 && !edge && (row + i) % 3) continue;
        points.push({ from: [x, y + crown, side * depth(x, y, w)], tone: edge ? 4 : 0, size: edge ? 3.2 : 2.1, seed: random() });
      }
    }
  }
  // Cases: golden-angle distribution, riskiest near the centre.
  const rank = { critical: 0, high: 1, medium: 2, low: 3 };
  const sorted = [...cases].sort((a, b) => rank[a.level] - rank[b.level]);
  sorted.forEach((c, i) => {
    const r = Math.sqrt((i + 0.6) / sorted.length) * 0.74;
    const a = i * 2.39996;
    const y = 0.12 + Math.sin(a) * r * 0.95;
    const w = shieldWidth(y) * 0.86;
    const x = Math.max(-w, Math.min(w, Math.cos(a) * r * 0.9));
    points.push({ from: [x, y, depth(x, y, shieldWidth(y)) + 0.06], tone: TONE[c.level], size: SIZE[c.level], seed: random(), item: c });
  });
  return points;
}

let field;
let handlers = {};
/** One canvas for the whole session: views re-render often, a WebGL context should not. */
export function riskShield(cases, { onHover, onPick }) {
  handlers = { onHover, onPick };
  field ??= createField({
    tokens: ['--field-dim', '--success', '--warning', '--orange', '--field-edge', '--danger'],
    alphas: [0.9, 1, 1, 1, 1, 1],
    scale: 0.74,
    tilt: [-0.3, 0.06],
    drift: 0.35,
    onHover: (hit) => handlers.onHover(hit),
    onPick: (item) => handlers.onPick(item),
  });
  if (!field) return null;
  const key = cases.map((c) => c.id + c.level).join();
  if (field.key !== key) {
    field.key = key;
    field.setPoints(shieldPoints(cases, createRandom(7)));
  }
  return field.canvas;
}
