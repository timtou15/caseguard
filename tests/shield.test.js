import { test } from 'node:test';
import assert from 'node:assert/strict';
import { assignPlates, cutPlates, shieldOutline } from '../src/ui/shield.js';
import { hexToRgb } from '../src/ui/stage.js';

const cases = [...Array(20)].map((_, i) => ({ id: `CG-${i}`, level: ['low', 'medium', 'high', 'critical'][i % 4] }));
const area = (poly) => poly.reduce((sum, [x0, y0], i) => { const [x1, y1] = poly[(i + 1) % poly.length]; return sum + (x0 * y1 - x1 * y0) / 2; }, 0);

test('the shield has exactly one plate per open case', () => {
  const plates = assignPlates(cases);
  assert.deepEqual(plates.map((p) => p.item.id).sort(), cases.map((c) => c.id).sort());
  assert.equal(assignPlates([]).length, 0);
  assert.equal(assignPlates(cases.slice(0, 1)).length, 1);
});

test('plates cover the whole shield without overlap, at similar sizes', () => {
  for (const n of [1, 2, 7, 36, 90]) {
    const sizes = cutPlates(n).map(area);
    const total = area(shieldOutline());
    assert.ok(Math.abs(sizes.reduce((a, b) => a + b, 0) - total) < 1e-6, `${n} plates`);
    assert.ok(Math.min(...sizes) > (total / n) * 0.4, `${n} plates: smallest ${Math.min(...sizes)}`);
  }
});

test('the riskiest cases take the central plates', () => {
  assert.deepEqual(assignPlates(cases).map((p) => p.level), [...Array(20)].map((_, i) => ['critical', 'high', 'medium', 'low'][Math.floor(i / 5)]));
});

test('theme colours are parsed and bad values fall back to grey', () => {
  assert.deepEqual(hexToRgb(' #ff0000 '), [1, 0, 0]);
  assert.deepEqual(hexToRgb('rgb(1 2 3)'), [0.5, 0.5, 0.5]);
});
