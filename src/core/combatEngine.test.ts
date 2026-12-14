import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyIncomingPlayerDamage,
  canMergeItems,
  computeHitDamage,
  createBossWave,
  resolveMergeLevel,
  rollShopSelection,
} from './combatEngine';

test('merge rules allow Lv1+Lv1->Lv2 and Lv2+Lv2->Lv3, blocking Lv3 or mismatched kinds', () => {
  assert.equal(canMergeItems({ kind: 'sword', level: 1 }, { kind: 'sword', level: 1 }), true);
  assert.equal(resolveMergeLevel({ kind: 'sword', level: 1 }, { kind: 'sword', level: 1 }), 2);
  assert.equal(resolveMergeLevel({ kind: 'sword', level: 2 }, { kind: 'sword', level: 2 }), 3);
  assert.equal(resolveMergeLevel({ kind: 'sword', level: 3 }, { kind: 'sword', level: 3 }), null);
  assert.equal(resolveMergeLevel({ kind: 'sword', level: 1 }, { kind: 'shield', level: 1 }), null);
  assert.equal(resolveMergeLevel({ kind: 'sword', level: 1 }, { kind: 'sword', level: 2 }), null);
});

test('computeHitDamage scales with level, combo, and deterministic crit roll', () => {
  const normal = computeHitDamage({
    baseDamage: 10,
    level: 1,
    element: 'steel',
    comboCount: 0,
    rngValue: 0.99,
  });
  assert.equal(normal.isCrit, false);
  assert.equal(normal.damage, 10);

  const critFireLv2 = computeHitDamage({
    baseDamage: 10,
    level: 2,
    element: 'fire',
    comboCount: 5,
    rngValue: 0.01,
  });
  assert.equal(critFireLv2.isCrit, true);
  assert.ok(critFireLv2.damage > normal.damage * 4);
});

test('shield absorbs incoming boss damage before player HP drops', () => {
  const res = applyIncomingPlayerDamage(80, 15, 25);
  assert.equal(res.absorbed, 15);
  assert.equal(res.shield, 0);
  assert.equal(res.hpLost, 10);
  assert.equal(res.hp, 70);

  const lethal = applyIncomingPlayerDamage(12, 0, 40);
  assert.equal(lethal.hp, 0);
});

test('boss waves scale across 3 distinct archetypes and seeded shop is deterministic', () => {
  const w1 = createBossWave(1);
  const w2 = createBossWave(2);
  const w3 = createBossWave(3);
  assert.ok(w1.maxHp < w2.maxHp && w2.maxHp < w3.maxHp);
  assert.notEqual(w1.archetype, w2.archetype);
  assert.notEqual(w2.archetype, w3.archetype);

  const pool = ['sword', 'fire', 'lightning', 'shield', 'spring'] as const;
  const a = rollShopSelection(pool, 3, 20261214);
  const b = rollShopSelection(pool, 3, 20261214);
  assert.deepEqual(a, b);
  assert.equal(a.length, 3);
});
