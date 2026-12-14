import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BALATRO_STAKES,
  checkWeakpointHit,
  computeEncounterOreReward,
  computeMetaBonuses,
  createBossWeakpoint,
  createFlipperSystem,
  createInitialMetaUpgrades,
  getMetaUpgradeCost,
  getStakeSpec,
  HERO_CLASSES,
  pickBossBlindCurse,
  resolveElementalReaction,
  resolveFlipperBallCollision,
  stepFlippers,
  triggerFlipper,
} from './combatDepth';

test('active flippers consume charges and launch falling balls forcefully upward', () => {
  const sys = createFlipperSystem(420, 3, 40);
  assert.equal(sys.charges, 3);
  assert.equal(triggerFlipper(sys, 'left'), true);
  assert.equal(sys.charges, 2);

  // Tiến góc thanh gạt lên
  stepFlippers(sys, 0.04);
  const ball = { x: 88, y: 534, vx: 30, vy: 280, radius: 9 };
  const res = resolveFlipperBallCollision(ball, sys.left, sys.bonusImpulse);
  assert.equal(res.hit, true);
  assert.equal(res.wasPowerSwing, true);
  assert.ok(ball.vy <= -460, `Expected strong upward kick, got vy=${ball.vy}`);
});

test('boss weakpoint orb breaks on hit and returns stun break flag', () => {
  const orb = createBossWeakpoint(420, true, 1);
  const ball = { x: orb.x, y: orb.y + 10, vx: 0, vy: -200, radius: 9 };
  const res = checkWeakpointHit(ball, orb);
  assert.equal(res.hit, true);
  assert.equal(res.broken, true);
  assert.equal(orb.active, false);
});

test('all 4 elemental reactions trigger with accurate bonuses', () => {
  const overload = resolveElementalReaction('fire', 'lightning', 1.15);
  assert.equal(overload?.id, 'overload');
  assert.equal(overload?.aoePegCount, 3);
  assert.ok((overload?.bonusDamage ?? 0) >= 18);

  const magnet = resolveElementalReaction('lightning', 'shield', 1);
  assert.equal(magnet?.id, 'magnet_pulse');
  assert.equal(magnet?.pullBallUpward, true);

  const meteor = resolveElementalReaction('fire', 'arcane', 1);
  assert.equal(meteor?.id, 'meteor_split');
  assert.equal(meteor?.spawnMiniBall, true);

  const thunder = resolveElementalReaction('bastion', 'lightning', 1);
  assert.equal(thunder?.id, 'thunder_thorns');
  assert.equal(thunder?.pierceBossArmor, true);

  assert.equal(resolveElementalReaction('basic', 'steel', 1), null);
});

test('Balatro stakes strictly escalate Boss HP, ATK, hazards, and Red Ore rewards', () => {
  assert.equal(BALATRO_STAKES.length, 5);
  for (let s = 1; s < 5; s++) {
    const cur = getStakeSpec(s);
    const next = getStakeSpec(s + 1);
    assert.ok(next.bossHpMult > cur.bossHpMult);
    assert.ok(next.bossAtkMult > cur.bossAtkMult);
    assert.ok(next.oreRewardMult > cur.oreRewardMult);
  }
  assert.equal(pickBossBlindCurse(1, true, false, 1).id, 'bomb_barrage');
  assert.equal(pickBossBlindCurse(2, true, false, 3).id, 'frost_lock');
  assert.ok(computeEncounterOreReward('boss', 5) > computeEncounterOreReward('boss', 1));
});

test('Hero classes and Red Ore meta upgrades compute bonuses accurately', () => {
  assert.equal(HERO_CLASSES.length, 3);
  const meta = createInitialMetaUpgrades();
  meta.forge_heart = 2;
  meta.flipper_coil = 1;
  meta.gold_pouch = 2;
  meta.fury_furnace = 1;
  const bonuses = computeMetaBonuses(meta);
  assert.equal(bonuses.bonusMaxHp, 20);
  assert.equal(bonuses.bonusFlipperCharges, 1);
  assert.equal(bonuses.bonusStartGold, 24);
  assert.ok(bonuses.ultChargeMult > 1.2);
  assert.ok(getMetaUpgradeCost('forge_heart', 2) > getMetaUpgradeCost('forge_heart', 0));
});
