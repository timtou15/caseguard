import { h, icon, badge, card, fmt, toast, RISK_TONE } from '../ui/dom.js';
import { RULES, RISK_LEVELS, defaultRuleConfig } from '../engine/risk.js';
import { screenName } from '../engine/fuzzy.js';
import { getState, riskOf, updateRule, resetRules } from '../store.js';
import { WATCHLIST } from '../data/content.js';
import { t } from '../i18n.js';

const DEFAULTS = defaultRuleConfig();
let screeningQuery = 'Viktor Drazenco';

export function renderRules() {
  const { ruleConfig, data } = getState();

  return h('div', { class: 'page' },
    h('header', { class: 'page__header' },
      h('div', null,
        h('h1', { class: 'page__title' }, t('rules.title')),
        h('p', { class: 'page__subtitle' }, t('rules.subtitle'))),
      h('button', { class: 'btn', onClick: () => { resetRules(); toast(t('rules.resetToast'), 'info'); } }, icon('refresh', 16), t('rules.reset')),
    ),
    h('div', { class: 'grid grid--rules' },
      h('div', { class: 'rules' }, RULES.map((rule) => ruleCard(rule, ruleConfig[rule.id]))),
      h('div', { class: 'rules-side' },
        impactCard(data.cases, ruleConfig),
        screeningCard(),
        card(t('rules.levelsTitle'), h('ul', { class: 'levels' },
          RISK_LEVELS.map((lvl) => h('li', null, badge(t(`risk.level.${lvl}`), RISK_TONE[lvl]), h('span', { class: 'small' }, t(`rules.level.${lvl}`))))))),
    ),
  );
}

function ruleCard(rule, cfg) {
  const changed = JSON.stringify(cfg) !== JSON.stringify(DEFAULTS[rule.id]);
  const weightLabel = h('output', { class: 'mono' }, String(cfg.weight));
  return h('article', { class: ['rule', cfg.enabled ? null : 'is-disabled'] },
    h('header', { class: 'rule__head' },
      h('label', { class: 'switch', title: t('rules.toggle') },
        h('input', {
          type: 'checkbox', checked: cfg.enabled, 'aria-label': t('rules.toggleRule', { rule: t(`rule.${rule.id}.name`) }),
          onChange: (e) => updateRule(rule.id, { enabled: e.target.checked }),
        }),
        h('span', { class: 'switch__track' })),
      h('div', { class: 'grow' },
        h('h3', { class: 'rule__name' }, t(`rule.${rule.id}.name`), ' ', changed ? badge(t('rules.modified'), 'accent') : null),
        h('p', { class: 'small muted' }, t(`rule.${rule.id}.desc`))),
      h('span', { class: 'rule__badges' },
        badge(t(`category.${rule.category}`), 'neutral'),
        rule.critical ? badge(t('risk.critical'), 'danger') : null),
    ),
    h('div', { class: 'rule__controls' },
      h('label', { class: 'field field--range' },
        h('span', { class: 'field__label' }, t('rules.weight'), ' ', weightLabel),
        h('input', {
          type: 'range', min: 0, max: 60, step: 5, value: cfg.weight, disabled: !cfg.enabled,
          onInput: (e) => { weightLabel.textContent = e.target.value; },
          onChange: (e) => updateRule(rule.id, { weight: Number(e.target.value) }),
        })),
      Object.entries(cfg.params).map(([key, value]) => paramInput(rule.id, key, value, !cfg.enabled)),
    ),
  );
}

function paramInput(ruleId, key, value, disabled) {
  const isList = Array.isArray(value);
  return h('label', { class: 'field' },
    h('span', { class: 'field__label' }, t(`param.${key}`)),
    h('input', {
      class: 'input input--sm', disabled,
      type: isList ? 'text' : 'number',
      step: value < 1 ? 0.01 : 1,
      min: 0,
      value: isList ? value.join(', ') : value,
      onChange: (e) => {
        const next = isList
          ? e.target.value.split(',').map((x) => x.trim().toUpperCase()).filter(Boolean)
          : Number(e.target.value);
        if (!isList && (!Number.isFinite(next) || next < 0)) return toast(t('rules.invalid'), 'danger');
        updateRule(ruleId, { params: { [key]: next } });
      },
    }));
}

/** Compare level distribution under the default and the current configuration. */
function impactCard(cases, config) {
  const customers = [...new Set(cases.map((c) => c.customerId))];
  const before = Object.fromEntries(customers.map((id) => [id, riskOf(id, DEFAULTS).level]));
  const after = Object.fromEntries(customers.map((id) => [id, riskOf(id, config).level]));
  const tally = (map) => {
    const out = Object.fromEntries(RISK_LEVELS.map((l) => [l, 0]));
    cases.forEach((c) => out[map[c.customerId]]++);
    return out;
  };
  const b = tally(before);
  const a = tally(after);
  const changedCases = cases.filter((c) => before[c.customerId] !== after[c.customerId]).length;

  return card(t('rules.impact'), [
    h('p', { class: 'small muted' }, t('rules.impactHint', { n: cases.length })),
    h('table', { class: 'table table--compact' },
      h('thead', null, h('tr', null, h('th', null, t('rules.level')), h('th', { class: 'num' }, t('rules.default')), h('th', { class: 'num' }, t('rules.current')), h('th', { class: 'num' }, 'Δ'))),
      h('tbody', null, RISK_LEVELS.map((lvl) => {
        const delta = a[lvl] - b[lvl];
        return h('tr', null,
          h('td', null, badge(t(`risk.level.${lvl}`), RISK_TONE[lvl])),
          h('td', { class: 'num' }, fmt.number(b[lvl])),
          h('td', { class: 'num' }, fmt.number(a[lvl])),
          h('td', { class: ['num', delta > 0 ? 'tone-danger' : delta < 0 ? 'tone-success' : 'muted'] }, delta > 0 ? `+${delta}` : String(delta)));
      }))),
    h('p', { class: ['small', changedCases ? 'tone-warning' : 'muted'] }, t('rules.changed', { n: changedCases })),
  ]);
}

function screeningCard() {
  const results = h('div', { class: 'screening__results' });
  const paint = () => {
    const matches = screenName(screeningQuery, WATCHLIST, 0.75);
    results.replaceChildren(
      ...(matches.length
        ? matches.map((m) => h('div', { class: 'screening__row' },
            h('span', null, h('strong', null, m.matchedName), ' ', h('span', { class: 'muted small' }, m.entry.list)),
            badge(`${Math.round(m.score * 100)}%`, m.score >= 0.88 ? 'danger' : 'warning')))
        : [h('p', { class: 'small muted' }, t('rules.noMatch'))]),
    );
  };
  paint();
  return card(t('rules.screening'), [
    h('p', { class: 'small muted' }, t('rules.screeningHint')),
    h('input', {
      class: 'input', type: 'text', value: screeningQuery, 'aria-label': t('rules.screening'),
      onInput: (e) => { screeningQuery = e.target.value; paint(); },
    }),
    results,
    h('p', { class: 'small muted' }, t('rules.screeningNote')),
  ]);
}
