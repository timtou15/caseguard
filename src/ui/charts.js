/**
 * Dependency-free SVG charts. Colours come from CSS custom properties so they
 * follow the light/dark theme automatically.
 */
import { h, s, fmt } from './dom.js';

/**
 * Line/area chart.
 * @param {{labels: string[], series: {name: string, color: string, values: number[]}[], height?: number, ariaLabel: string}} opts
 */
export function lineChart({ labels, series, height = 220, ariaLabel }) {
  const width = 640;
  const pad = { top: 16, right: 16, bottom: 28, left: 34 };
  const innerW = width - pad.left - pad.right;
  const innerH = height - pad.top - pad.bottom;
  const max = Math.max(4, ...series.flatMap((x) => x.values));
  const niceMax = Math.ceil(max / 4) * 4;
  const x = (i) => pad.left + (labels.length === 1 ? innerW / 2 : (i / (labels.length - 1)) * innerW);
  const y = (v) => pad.top + innerH - (v / niceMax) * innerH;

  const grid = [0, 0.25, 0.5, 0.75, 1].map((f) => {
    const v = niceMax * f;
    return s('g', null,
      s('line', { x1: pad.left, x2: width - pad.right, y1: y(v), y2: y(v), class: 'chart__grid' }),
      s('text', { x: pad.left - 8, y: y(v) + 4, 'text-anchor': 'end', class: 'chart__tick' }, fmt.number(v)),
    );
  });

  const step = Math.ceil(labels.length / 7);
  const xLabels = labels.map((label, i) =>
    (i % step === 0 && labels.length - 1 - i >= step) || i === labels.length - 1
      ? s('text', { x: x(i), y: height - 8, 'text-anchor': 'middle', class: 'chart__tick' }, label)
      : null,
  );

  const lines = series.map((serie) => {
    const points = serie.values.map((v, i) => `${x(i)},${y(v)}`);
    const area = `M${x(0)},${y(0)} L${points.join(' L')} L${x(serie.values.length - 1)},${y(0)} Z`;
    return s('g', null,
      s('path', { d: area, fill: serie.color, opacity: 0.08 }),
      s('polyline', { points: points.join(' '), fill: 'none', stroke: serie.color, 'stroke-width': 2.25, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }),
      ...serie.values.map((v, i) =>
        s('circle', { cx: x(i), cy: y(v), r: 3.5, fill: 'var(--surface)', stroke: serie.color, 'stroke-width': 2 },
          s('title', null, `${labels[i]} · ${serie.name}: ${v}`)),
      ),
    );
  });

  return h('figure', { class: 'chart' },
    s('svg', { viewBox: `0 0 ${width} ${height}`, role: 'img', 'aria-label': ariaLabel, class: 'chart__svg' }, ...grid, ...xLabels, ...lines),
    legend(series.map((x) => ({ label: x.name, color: x.color }))),
  );
}

/**
 * Donut chart with a centred total.
 * @param {{segments: {label: string, value: number, color: string}[], centerLabel: string, ariaLabel: string}} opts
 */
export function donutChart({ segments, centerLabel, ariaLabel }) {
  const size = 180;
  const r = 70;
  const stroke = 22;
  const c = 2 * Math.PI * r;
  const total = segments.reduce((a, x) => a + x.value, 0);
  let offset = 0;
  const arcs = segments.filter((x) => x.value > 0).map((seg) => {
    const len = (seg.value / total) * c;
    const arc = s('circle', {
      cx: size / 2, cy: size / 2, r, fill: 'none', stroke: seg.color, 'stroke-width': stroke,
      'stroke-dasharray': `${len} ${c - len}`, 'stroke-dashoffset': -offset,
      transform: `rotate(-90 ${size / 2} ${size / 2})`,
    }, s('title', null, `${seg.label}: ${seg.value}`));
    offset += len;
    return arc;
  });
  return h('figure', { class: 'chart chart--donut' },
    s('svg', { viewBox: `0 0 ${size} ${size}`, role: 'img', 'aria-label': ariaLabel, class: 'chart__donut' },
      s('circle', { cx: size / 2, cy: size / 2, r, fill: 'none', stroke: 'var(--border)', 'stroke-width': stroke }),
      ...arcs,
      s('text', { x: size / 2, y: size / 2 + 2, 'text-anchor': 'middle', class: 'chart__total' }, String(total)),
      s('text', { x: size / 2, y: size / 2 + 22, 'text-anchor': 'middle', class: 'chart__tick' }, centerLabel),
    ),
    legend(segments.map((x) => ({ label: `${x.label} (${x.value})`, color: x.color }))),
  );
}

/**
 * Horizontal bars (HTML, accessible as a list).
 * @param {{items: {label: string, value: number, color?: string}[], format?: (n:number)=>string}} opts
 */
export function barList({ items, format = (n) => fmt.number(n) }) {
  const max = Math.max(1, ...items.map((i) => i.value));
  return h('ul', { class: 'bars' },
    items.map((item) =>
      h('li', { class: 'bars__row' },
        h('span', { class: 'bars__label' }, item.label),
        h('span', { class: 'bars__track' },
          h('span', { class: 'bars__fill', style: { width: `${(item.value / max) * 100}%`, background: item.color ?? 'var(--accent)' } })),
        h('span', { class: 'bars__value' }, format(item.value)),
      ),
    ),
  );
}

function legend(items) {
  return h('figcaption', { class: 'legend' },
    items.map((i) => h('span', { class: 'legend__item' }, h('span', { class: 'legend__swatch', style: { background: i.color } }), i.label)),
  );
}

/** Small progress bar used by SLA timers and the risk score. */
export function meter(value, max, tone = 'accent', label = '') {
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  return h('div', { class: ['meter', `meter--${tone}`], role: 'meter', 'aria-valuemin': 0, 'aria-valuemax': max, 'aria-valuenow': Math.round(value), 'aria-label': label },
    h('span', { class: 'meter__fill', style: { width: `${pct}%` } }));
}
