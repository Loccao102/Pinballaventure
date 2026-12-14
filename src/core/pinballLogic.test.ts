import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALL_GAME1_BOSSES,
  applyMutationCore,
  computeAimPreview,
  computeBetweenWaveShieldCarry,
  computeBossNextIntent,
  computeGateBurstDamage,
  computePinballPegDamage,
  createGame1Wave,
  createInitialCoreLevels,
  findChainLightningTargets,
  GAME1_MAX_WAVES,
  getForgeExtraBallCost,
  INITIAL_BALL_LOADOUT,
  INITIAL_PLAYER_HP,
  isFeverActive,
  MutatablePeg,
  resolveBurnTick,
  resolveThornsDamage,
} from './pinballLogic';

test('Game 1 starts with strictly 1 basic iron ball, 80 HP, and 10 escalating bosses', () => {
  assert.deepEqual(INITIAL_BALL_LOADOUT, ['basic']);
  assert.equal(INITIAL_PLAYER_HP, 80);
  assert.equal(GAME1_MAX_WAVES, 10);
  assert.equal(ALL_GAME1_BOSSES.length, 10);

  const w1 = createGame1Wave(1);
  const w5 = createGame1Wave(5);
  const w10 = createGame1Wave(10);

  assert.equal(w1.name, 'Slime Sắt Thô');
  assert.equal(w1.maxHp, 220);
  assert.equal(w1.hazardCount, 0);
  assert.equal(w1.turnInterval, 2);
  assert.equal(w5.hazardKind, 'web_trap');
  assert.equal(w10.spriteKey, 'forge_god');
  assert.ok(w10.maxHp > w5.maxHp && w5.maxHp > w1.maxHp);
});

test('1 basic iron ball volley hitting 8 pegs + side gate cannot 1-shot Wave 1 Boss (220 HP)', () => {
  const w1 = createGame1Wave(1);
  let totalDamage = 0;
  for (let combo = 1; combo <= 8; combo++) {
    // Even if 2 hits crit, total damage stays realistic (~45-60 DMG out of 220 HP)
    const rng = combo % 4 === 0 ? 0.01 : 0.9;
    const hit = computePinballPegDamage({
      element: 'steel',
      pegLevel: 1,
      ballKind: 'basic',
      comboCount: combo,
      rngValue: rng,
    });
    totalDamage += hit.damage;
  }
  totalDamage += computeGateBurstDamage(8, 0);

  assert.ok(totalDamage >= 35, `Expected meaningful damage, got ${totalDamage}`);
  assert.ok(
    totalDamage < w1.maxHp * 0.4,
    `Single basic ball dealt ${totalDamage} vs ${w1.maxHp} HP — must require 4-6 turns, not 1-shot!`
  );
});

test('applyMutationCore evolves 1st ball at Lv1 and adds +1 ball at Lv2 (no free swarm on Wave 1)', () => {
  const pegs: MutatablePeg[] = Array.from({ length: 18 }, (_, i) => ({
    id: i + 1,
    element: 'steel',
    level: 1,
  }));
  const levels = createInitialCoreLevels();
  const balls = [...INITIAL_BALL_LOADOUT];

  const r1 = applyMutationCore(pegs, balls, levels, 'storm_core');
  assert.equal(r1.newTier, 1);
  assert.equal(r1.nextBalls.length, 1);
  assert.equal(r1.nextBalls[0], 'lightning');
  assert.equal(pegs.filter((p) => p.element === 'lightning').length, 4);

  const r2 = applyMutationCore(pegs, r1.nextBalls, r1.nextLevels, 'storm_core');
  assert.equal(r2.newTier, 2);
  assert.equal(r2.nextBalls.length, 2);
  assert.equal(r2.nextBalls[1], 'lightning');

  const r3 = applyMutationCore(pegs, r2.nextBalls, r2.nextLevels, 'storm_core');
  assert.equal(r3.newTier, 3);
  assert.ok(pegs.some((p) => p.element === 'lightning' && p.level === 3));
});

test('forge ball cost, boss intent countdown, gate burst, and shield carry work accurately', () => {
  assert.equal(getForgeExtraBallCost(1), 65);
  assert.equal(getForgeExtraBallCost(2), 115);
  assert.ok(getForgeExtraBallCost(3) > getForgeExtraBallCost(2));

  assert.equal(computeGateBurstDamage(5, 0), 11);
  assert.equal(computeGateBurstDamage(5, 1), 16);
  assert.equal(computeBetweenWaveShieldCarry(25), 12);

  const golem = createGame1Wave(3);
  const safeIntent = computeBossNextIntent(golem, 3, false);
  const dangerIntent = computeBossNextIntent(golem, 1, true);
  assert.equal(safeIntent.isDangerNow, false);
  assert.equal(dangerIntent.isDangerNow, true);
  assert.ok(dangerIntent.effectiveDamage > safeIntent.effectiveDamage);
});

test('computeAimPreview detects first peg hit and reflects ray accurately', () => {
  const pegs = [{ x: 210, y: 260, radius: 15 }];
  const preview = computeAimPreview(210, 166, Math.PI / 2, 8.5, 14, 406, 580, pegs);
  assert.equal(preview.hitType, 'peg');
  assert.equal(preview.points.length, 3);
  assert.ok(preview.points[1].y < 260);
  assert.ok(preview.points[2].y < preview.points[1].y);
});

test('findChainLightningTargets, burn tick, thorns, and fever thresholds hold', () => {
  const pegs = [
    { id: 1, x: 100, y: 200, level: 1 as const },
    { id: 2, x: 150, y: 210, level: 1 as const },
    { id: 3, x: 200, y: 220, level: 2 as const },
    { id: 4, x: 350, y: 400, level: 1 as const },
  ];
  const targets = findChainLightningTargets(1, 100, 200, pegs, 2, 125);
  assert.deepEqual(targets.map((t) => t.id), [2, 3]);

  assert.equal(resolveBurnTick(5, 1).damage, 15);
  assert.equal(resolveBurnTick(5, 3).damage, 30);
  assert.equal(resolveThornsDamage(20, 1), 0);
  assert.equal(resolveThornsDamage(20, 2), 24);
  assert.equal(isFeverActive(8, 0), false);
  assert.equal(isFeverActive(8, 3), true);
});
