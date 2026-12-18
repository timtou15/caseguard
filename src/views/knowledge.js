import { h, icon, badge, card, emptyState } from '../ui/dom.js';
import { KB_ARTICLES, MACROS } from '../data/content.js';
import { t, getLang } from '../i18n.js';
import { richText } from './shared.js';

const ui = { q: '', selected: KB_ARTICLES[0].id, tab: 'articles' };
const rerender = () => window.dispatchEvent(new Event('caseguard:render'));

export function renderKnowledge() {
  const lang = getLang();
  const q = ui.q.trim().toLowerCase();
  const articles = KB_ARTICLES.filter((a) => !q || `${a.title[lang]} ${a.body[lang]}`.toLowerCase().includes(q));
  const macros = MACROS.filter((m) => !q || `${m.title[lang]} ${m.body[lang]}`.toLowerCase().includes(q));
  const current = KB_ARTICLES.find((a) => a.id === ui.selected) ?? articles[0];

  const search = h('input', {
    id: 'kb-search', class: 'input', type: 'search', value: ui.q, placeholder: t('kb.search'), 'aria-label': t('kb.search'),
    onInput: (e) => {
      ui.q = e.target.value;
      rerender();
      requestAnimationFrame(() => { const el = document.getElementById('kb-search'); el?.focus(); el?.setSelectionRange(el.value.length, el.value.length); });
    },
  });

  return h('div', { class: 'page' },
    h('header', { class: 'page__header' },
      h('div', null,
        h('h1', { class: 'page__title' }, t('kb.title')),
        h('p', { class: 'page__subtitle' }, t('kb.subtitle')))),
    h('div', { class: 'toolbar' },
      h('div', { class: 'input-icon' }, icon('search', 16), search),
      h('div', { class: 'segmented' },
        ['articles', 'macros'].map((tab) => h('button', {
          class: ['segmented__btn', ui.tab === tab ? 'is-active' : null],
          onClick: () => { ui.tab = tab; rerender(); },
        }, t(`kb.tab.${tab}`), ' ', h('span', { class: 'tab__count' }, tab === 'articles' ? articles.length : macros.length))))),
    ui.tab === 'articles'
      ? h('div', { class: 'grid grid--kb' },
          h('nav', { class: 'kb-list', 'aria-label': t('kb.tab.articles') },
            articles.length
              ? articles.map((a) => h('button', {
                  class: ['kb-list__item', current?.id === a.id ? 'is-active' : null],
                  onClick: () => { ui.selected = a.id; rerender(); },
                }, h('span', null, a.title[lang]), badge(t(`kbcat.${a.category}`), 'neutral')))
              : emptyState(t('kb.empty'))),
          current && articles.includes(current)
            ? card(current.title[lang], h('article', { class: 'prose' }, richText(h, current.body[lang])), badge(t(`kbcat.${current.category}`), 'accent'))
            : null)
      : h('div', { class: 'grid grid--macros' },
          macros.length
            ? macros.map((m) => card(m.title[lang], [
                h('pre', { class: 'macro' }, m.body[lang]),
                h('p', { class: 'small muted' }, t('kb.usedIn'), ' ', m.types.length ? m.types.map((x) => t(`type.${x}`)).join(', ') : t('kb.allTypes')),
              ]))
            : emptyState(t('kb.empty'))),
  );
}
