/**
 * Living design system. Swatches and contrast ratios are read from the computed
 * tokens, so this page cannot drift from the product.
 */
import { h } from './ui/dom.js';
import { badge } from './ui/dom.js';
import { riskShield } from './ui/shield.js';

const root = document.getElementById('ds');
const token = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

/** WCAG contrast ratio between two #rrggbb colours. */
function contrast(a, b) {
  const lum = (hex) => {
    const [r, g, bl] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

const section = (title, note, ...body) => h('section', null, h('div', null, h('h2', null, title), h('p', { class: 'ds__note' }, note)), h('div', null, body));

function swatches(names, on) {
  return h('ul', { class: 'ds__swatches' }, names.map((name) => {
    const chip = h('div', { class: 'ds__chip' });
    chip.style.background = token(name);
    return h('li', null, chip, h('b', null, name), h('span', null, token(name), on ? ` · ${contrast(token(name), token(on)).toFixed(1)}:1` : ''));
  }));
}

function render() {
  root.replaceChildren(
    h('div', { class: 'ds__top' }, h('a', { class: 'link', href: './' }, '← CaseGuard'),
      h('button', { class: 'btn', onClick: () => { document.documentElement.dataset.theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'; render(); } }, 'Switch theme')),
    h('h1', null, 'Colour means risk.'),
    h('p', { class: 'ds__lead' }, 'CaseGuard looks like an instrument panel: graphite surfaces, hairlines and one indigo signal for actions. Green, amber, orange and red are never decoration. They always say how risky something is.'),
    section('Surfaces', 'Depth comes from small steps of lightness and a hairline, not from shadows.', swatches(['--bg', '--surface', '--surface-2', '--surface-3', '--border', '--border-strong'])),
    section('Text and signal', 'Contrast measured live on cards. Body text needs 4.5:1.', swatches(['--text', '--text-2', '--text-3', '--accent'], '--surface')),
    section('Risk scale', 'Always paired with a word or a number, so colour is never the only cue.', swatches(['--success', '--warning', '--orange', '--danger'], '--surface'),
      h('div', { class: 'ds__row' }, badge('12 · Low', 'success'), badge('45 · Medium', 'warning'), badge('68 · High', 'orange'), badge('91 · Critical', 'danger'))),
    section('Typography', 'Geist with tight tracking at display sizes; Geist Mono for case IDs.', h('div', { class: 'ds__type' }, h('p', { class: 'command__title' }, '36 open cases.'), h('p', { class: 'page__title' }, 'Page title'), h('p', { class: 'command__lead' }, 'Lead text explains what the numbers below cover.'), h('p', { class: 'mono' }, 'CG-10658'))),
    section('Actions', 'One indigo button per view. Everything else is quiet.', h('div', { class: 'ds__row' }, h('button', { class: 'btn btn--primary' }, 'Open queue'), h('button', { class: 'btn' }, 'See high risk'), h('button', { class: 'btn', disabled: true }, 'Unavailable'), h('kbd', null, 'Ctrl K'))),
    section('Risk shield', 'The 3D signature is a chart. The shield is cut into one plate per open case. The edge shows the risk level and critical plates glow. It rests when motion is reduced, off-screen or in a background tab.',
      h('div', { class: 'ds__stage' }, riskShield(Array.from({ length: 36 }, (_, i) => ({ id: `demo-${i}`, level: i < 4 ? 'critical' : i < 7 ? 'high' : i < 15 ? 'medium' : 'low' })), { onHover() {}, onPick() {} }))),
  );
}
render();
