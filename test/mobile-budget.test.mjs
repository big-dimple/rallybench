import test from 'node:test';
import assert from 'node:assert/strict';
import { handheldPreset, price } from '../src/app/pace.ts';

test('phone detail follows measured cost and sustained pressure, without disabling reflections', () => {
  const fast = {fixed: 4, output: 5, world: 9};
  const mid = {fixed: 16, output: 15, world: 30};
  const slow = {fixed: 20, output: 20, world: 60};
  const a = handheldPreset(fast, false);
  const b = handheldPreset(mid, false);
  const c = handheldPreset(slow, false);
  assert.ok(a.size > b.size && b.size > c.size);
  assert.ok(a.mirror > b.mirror && b.mirror > c.mirror && c.mirror > 0);
  assert.equal(handheldPreset(fast, true), b);
  assert.equal(handheldPreset(fast, false, true), c);
  assert.ok(price(slow, c.size, c.scale[0]) < price(slow, a.size, a.scale[0]));
  for (const tier of [a,b,c]) {
    assert.ok(tier.size * tier.scale[0] > .4);
    assert.equal(tier.scale[1], 1);
  }
});
