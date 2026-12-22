import { test } from 'node:test';
import assert from 'node:assert/strict';
import { shieldPoints, shieldWidth } from '../src/ui/shield.js';
import { hexToRgb } from '../src/ui/particles.js';

const cases = [...Array(20)].map((_, i) => ({ id: `CG-${i}`, level: ['low', 'medium', 'high', 'critical'][i % 4] }));

test('the shield shows every open case exactly once, inside its outline', () => {
  const lit = shieldPoints(cases, () => 0.5).filter((p) => p.item);
  assert.deepEqual(lit.map((p) => p.item.id).sort(), cases.map((c) => c.id).sort());
  for (const { from: [x, y] } of lit) assert.ok(Math.abs(x) <= shieldWidth(y) + 1e-9, `(${x}, ${y})`);
});

test('critical cases are the largest and use the pulsing colour', () => {
  const lit = shieldPoints(cases, () => 0.5).filter((p) => p.item);
  const size = (level) => lit.find((p) => p.item.level === level).size;
  assert.ok(size('critical') > size('high') && size('high') > size('medium') && size('medium') > size('low'));
  assert.ok(lit.filter((p) => p.item.level === 'critical').every((p) => p.tone === 5));
});

test('an empty queue still draws the shield', () => {
  const points = shieldPoints([], () => 0.5);
  assert.ok(points.length > 500 && points.every((p) => !p.item && p.from.every(Number.isFinite)));
});

test('theme colours are parsed and bad values fall back to grey', () => {
  assert.deepEqual(hexToRgb(' #ff0000 '), [1, 0, 0]);
  assert.deepEqual(hexToRgb('rgb(1 2 3)'), [0.5, 0.5, 0.5]);
});
