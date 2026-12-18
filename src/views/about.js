import { h, icon, card, badge } from '../ui/dom.js';
import { isOpen } from '../engine/metrics.js';
import { getState, caseRisk } from '../store.js';
import { t } from '../i18n.js';

export const REPO_URL = 'https://github.com/timtou15/caseguard';
export const LINKEDIN_URL = 'https://www.linkedin.com/in/luiz-carlos-g-431472240';

const SKILLS = ['support', 'tns', 'fincrime', 'qa', 'ops', 'tech'];

export function renderAbout() {
  const cases = getState().data.cases;
  const open = cases.filter(isOpen);
  const isCritical = (c) => caseRisk(c).level === 'critical';
  const isStructuring = (c) => caseRisk(c).hits.some((x) => x.id === 'STRUCTURING');
  const critical = open.find((c) => c.type === 'transaction_alert' && isCritical(c)) ?? open.find(isCritical) ?? cases.find(isCritical);
  const structuring = open.find(isStructuring) ?? cases.find(isStructuring);
  const newCase = open.find((c) => c.status === 'new');

  const steps = [
    newCase && { href: `#/case/${newCase.id}`, key: 'tour.reply', id: newCase.id },
    critical && { href: `#/case/${critical.id}`, key: 'tour.critical', id: critical.id },
    structuring && { href: `#/case/${structuring.id}`, key: 'tour.structuring', id: structuring.id },
    { href: '#/rules', key: 'tour.rules' },
    { href: '#/qa', key: 'tour.qa' },
    { href: '#/audit', key: 'tour.audit' },
  ].filter(Boolean);

  return h('div', { class: 'page page--narrow' },
    h('section', { class: 'hero' },
      h('p', { class: 'hero__eyebrow' }, t('about.eyebrow')),
      h('h1', { class: 'hero__title' }, t('about.title')),
      h('p', { class: 'hero__lead' }, t('about.lead')),
      h('div', { class: 'row' },
        h('a', { class: 'btn btn--primary', href: steps[0].href }, t('about.start')),
        h('a', { class: 'btn', href: REPO_URL, target: '_blank', rel: 'noopener' }, icon('github', 16), t('about.code')))),

    card(t('about.tourTitle'), h('ol', { class: 'tour' },
      steps.map((step, i) => h('li', null,
        h('span', { class: 'tour__n' }, String(i + 1)),
        h('a', { class: 'link', href: step.href }, t(step.key, { id: step.id ?? '' })))))),

    card(t('about.skillsTitle'), h('div', { class: 'skills' },
      SKILLS.map((key) => h('article', { class: 'skill' },
        h('h3', null, t(`about.skill.${key}`)),
        h('p', { class: 'small muted' }, t(`about.skill.${key}.text`)))))),

    card(t('about.techTitle'), [
      h('p', { class: 'small' }, t('about.tech')),
      h('div', { class: 'tags' }, ['JavaScript (ES2022)', 'HTML5', 'CSS3', 'SVG', 'Node.js test runner', 'GitHub Actions', 'GitHub Pages', 'i18n PT/EN', 'WCAG', 'localStorage']
        .map((x) => badge(x, 'neutral'))),
    ]),

    card(t('about.authorTitle'), h('div', { class: 'author' },
      h('div', null,
        h('strong', null, 'Luiz Carlos Gomes Cabral'),
        h('p', { class: 'small muted' }, t('about.authorRole'))),
      h('div', { class: 'row' },
        h('a', { class: 'btn btn--sm', href: LINKEDIN_URL, target: '_blank', rel: 'noopener' }, 'LinkedIn'),
        h('a', { class: 'btn btn--sm', href: REPO_URL, target: '_blank', rel: 'noopener' }, icon('github', 14), 'GitHub')))),

    h('p', { class: 'small muted center' }, t('about.disclaimer')),
  );
}
