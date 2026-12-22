/**
 * Entry point: builds the app shell, routes between views and wires global
 * shortcuts (Ctrl/⌘+K command palette, "?" help, J/K in the queue).
 */
import { initStore, subscribe, getState, setPref, resetDemo, caseRisk, customerById, currentAgent } from './store.js';
import { isOpen } from './engine/metrics.js';
import { h, mount, icon, badge, toast, RISK_TONE } from './ui/dom.js';
import { t, setLang, getLang, detectLang } from './i18n.js';
import { parseRoute, navigate } from './router.js';
import { caseSubject, caseDescription, noteText, subjectSearchText } from './ui/case-text.js';
import { renderDashboard, initials } from './views/dashboard.js';
import { renderQueue, queueKeydown } from './views/queue.js';
import { renderCase } from './views/case.js';
import { renderRules } from './views/rules.js';
import { renderQa } from './views/qa.js';
import { renderKnowledge } from './views/knowledge.js';
import { renderAudit } from './views/audit.js';
import { renderAbout, REPO_URL } from './views/about.js';

const NAV = [
  { name: 'dashboard', icon: 'dashboard' },
  { name: 'queue', icon: 'queue' },
  { name: 'rules', icon: 'shield' },
  { name: 'qa', icon: 'check' },
  { name: 'kb', icon: 'book' },
  { name: 'audit', icon: 'audit' },
  { name: 'about', icon: 'info' },
];

const VIEWS = {
  dashboard: () => renderDashboard(),
  queue: (r) => renderQueue(r.params),
  case: (r) => renderCase(r.param),
  rules: () => renderRules(),
  qa: () => renderQa(),
  kb: () => renderKnowledge(),
  audit: () => renderAudit(),
  about: () => renderAbout(),
};

const app = document.getElementById('app');
let lastRoute = '';

function applyTheme() {
  const theme = getState().prefs.theme ?? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  document.documentElement.dataset.theme = theme;
  return theme;
}

function shell(route) {
  const openCount = getState().data.cases.filter(isOpen).length;
  const active = route.name === 'case' ? 'queue' : route.name;
  const theme = document.documentElement.dataset.theme;

  return [
    h('a', { class: 'skip-link', href: '#view' }, t('app.skip')),
    h('aside', { class: 'sidebar' },
      h('a', { class: 'brand', href: '#/dashboard', 'aria-label': 'CaseGuard' },
        h('span', { class: 'brand__logo' }, icon('shield', 20)),
        h('span', null, h('strong', null, 'CaseGuard'), h('span', { class: 'brand__tag' }, t('app.tagline')))),
      h('nav', { class: 'nav', 'aria-label': t('app.navigation') },
        NAV.map((item) => h('a', {
          class: ['nav__link', active === item.name ? 'is-active' : null],
          href: `#/${item.name}`,
          'aria-current': active === item.name ? 'page' : null,
        }, icon(item.icon), h('span', null, t(`nav.${item.name}`)), item.name === 'queue' ? h('span', { class: 'nav__count' }, String(openCount)) : null))),
      h('div', { class: 'sidebar__footer' },
        h('a', { class: 'nav__link', href: REPO_URL, target: '_blank', rel: 'noopener' }, icon('github'), h('span', null, t('app.source'))),
        h('a', { class: 'nav__link', href: 'design-system.html' }, icon('book'), h('span', null, 'Design system')),
        h('p', { class: 'small muted' }, t('app.demoData'))),
    ),
    h('div', { class: 'main' },
      h('header', { class: 'topbar' },
        h('button', { class: 'search-trigger', onClick: openPalette, 'aria-label': t('palette.open') },
          icon('search', 16), h('span', null, t('palette.placeholder')), h('kbd', null, 'Ctrl K')),
        h('div', { class: 'topbar__actions' },
          h('button', {
            class: 'icon-btn', title: t('app.language'), 'aria-label': t('app.language'),
            onClick: () => { setLang(getLang() === 'pt' ? 'en' : 'pt'); setPref('lang', getLang()); },
          }, icon('globe'), h('span', { class: 'icon-btn__text' }, getLang().toUpperCase())),
          h('button', {
            class: 'icon-btn', title: t('app.theme'), 'aria-label': t('app.theme'),
            onClick: () => { setPref('theme', theme === 'dark' ? 'light' : 'dark'); },
          }, icon(theme === 'dark' ? 'sun' : 'moon')),
          h('button', {
            class: 'icon-btn', title: t('app.reset'), 'aria-label': t('app.reset'),
            onClick: () => { if (confirm(t('app.resetConfirm'))) { resetDemo(); toast(t('app.resetToast'), 'info'); } },
          }, icon('refresh')),
          h('button', { class: 'icon-btn', title: t('help.title'), 'aria-label': t('help.title'), onClick: openHelp }, icon('keyboard')),
          h('span', { class: 'user' }, h('span', { class: 'avatar' }, initials(currentAgent.name)), h('span', { class: 'user__name' }, currentAgent.name)))),
      h('main', { id: 'view', class: 'view', tabindex: '-1' }, (VIEWS[route.name] ?? VIEWS.dashboard)(route)),
    ),
  ];
}

function render() {
  applyTheme();
  document.documentElement.lang = getLang() === 'pt' ? 'pt-BR' : 'en';
  const route = parseRoute();
  const key = `${route.name}/${route.param ?? ''}`;
  const sameRoute = key === lastRoute;
  const scroll = window.scrollY;
  const draw = () => mount(app, ...shell(route));
  // Only real page changes cross-fade; live refreshes must stay invisible.
  if (!sameRoute && lastRoute && document.startViewTransition && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    // A quick second navigation skips the animation, not the drawing.
    document.startViewTransition(draw).ready.catch(() => {});
  }
  else draw();
  document.title = `${t(`nav.${route.name === 'case' ? 'queue' : route.name}`)} · CaseGuard`;
  if (sameRoute) window.scrollTo(0, scroll);
  else window.scrollTo(0, 0);
  lastRoute = key;
}

// Command palette ------------------------------------------------------------------------
function openPalette() {
  const dialog = document.getElementById('palette');
  const input = h('input', { class: 'palette__input', type: 'search', placeholder: t('palette.placeholder'), 'aria-label': t('palette.placeholder') });
  const list = h('ul', { class: 'palette__list', role: 'listbox' });
  let items = [];
  let index = 0;

  const paint = () => {
    const q = input.value.trim().toLowerCase();
    const pages = NAV.map((n) => ({ label: t(`nav.${n.name}`), hint: t('palette.page'), href: `#/${n.name}` }));
    const cases = getState().data.cases
      .filter((c) => {
        if (!q) return isOpen(c);
        const customer = customerById(c.customerId);
        return [c.id, subjectSearchText(c), customer.name, customer.id].some((v) => v.toLowerCase().includes(q));
      })
      .slice(0, 8)
      .map((c) => ({ label: `${c.id} · ${caseSubject(c)}`, hint: customerById(c.customerId).name, href: `#/case/${c.id}`, risk: caseRisk(c) }));
    items = [...pages.filter((p) => !q || p.label.toLowerCase().includes(q)), ...cases];
    index = Math.min(index, Math.max(0, items.length - 1));
    list.replaceChildren(...(items.length
      ? items.map((item, i) => h('li', {
          class: ['palette__item', i === index ? 'is-active' : null], role: 'option', 'aria-selected': String(i === index),
          onClick: () => go(item),
          onMousemove: () => { if (index !== i) { index = i; paint(); } },
        }, h('span', { class: 'palette__label' }, item.label), item.risk ? badge(String(item.risk.score), RISK_TONE[item.risk.level]) : null, h('span', { class: 'muted small' }, item.hint)))
      : [h('li', { class: 'palette__empty muted' }, t('palette.empty'))]));
  };
  const go = (item) => { dialog.close(); navigate(item.href); };

  input.addEventListener('input', () => { index = 0; paint(); });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') { index = Math.min(items.length - 1, index + 1); paint(); e.preventDefault(); }
    if (e.key === 'ArrowUp') { index = Math.max(0, index - 1); paint(); e.preventDefault(); }
    if (e.key === 'Enter' && items[index]) go(items[index]);
  });
  dialog.replaceChildren(h('div', { class: 'palette' }, h('div', { class: 'palette__search' }, icon('search', 18), input), list,
    h('p', { class: 'palette__footer muted small' }, h('kbd', null, '↑'), h('kbd', null, '↓'), t('palette.navigate'), h('kbd', null, 'Enter'), t('palette.go'), h('kbd', null, 'Esc'), t('palette.close'))));
  paint();
  dialog.showModal();
  input.focus();
}

function openHelp() {
  const dialog = document.getElementById('palette');
  const rows = [['Ctrl/⌘ + K', 'help.palette'], ['?', 'help.help'], ['J / K', 'help.move'], ['Enter', 'help.open'], ['/', 'help.search'], ['Esc', 'help.close']];
  dialog.replaceChildren(h('div', { class: 'palette palette--help' },
    h('header', { class: 'palette__head' }, h('h2', null, t('help.title')), h('button', { class: 'icon-btn', 'aria-label': t('help.close'), onClick: () => dialog.close() }, icon('x'))),
    h('dl', { class: 'shortcuts' }, rows.map(([keys, label]) => [h('dt', null, h('kbd', null, keys)), h('dd', null, t(label))]))));
  dialog.showModal();
}

function isTyping(target) {
  return target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));
}

document.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    openPalette();
    return;
  }
  if (isTyping(e.target) || document.getElementById('palette').open || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.key === '?') { openHelp(); return; }
  if (parseRoute().name === 'queue' && queueKeydown(e)) e.preventDefault();
});

// Boot ------------------------------------------------------------------------------------
initStore();
setLang(getState().prefs.lang ?? detectLang());
subscribe(render);
window.addEventListener('hashchange', render);
window.addEventListener('caseguard:render', render);
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', render);

// Live SLA timers: refresh every 30 s unless the user is typing.
setInterval(() => {
  if (!isTyping(document.activeElement) && !document.getElementById('palette').open && !document.hidden) render();
}, 30_000);

render();
