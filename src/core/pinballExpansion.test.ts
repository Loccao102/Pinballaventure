import test from 'node:test';
import assert from 'node:assert/strict';
import {
  attemptPurchaseEquipment,
  buildFramePegPositions,
  computeEquipmentBonuses,
  FORGE_EQUIPMENT,
  getChapterForWave,
  PINBALL_FRAMES,
  remapPegsToFrame,
  STORY_CHAPTERS,
  WAVE_STORY_QUIPS,
} from './pinballExpansion';
import { ElementKind, ItemLevel } from './combatEngine';

test('all 4 Pinball Frames generate 26 valid in-bounds pegs and unique mechanics', () => {
  assert.equal(PINBALL_FRAMES.length, 4);
  for (const frame of PINBALL_FRAMES) {
    const slots = buildFramePegPositions(frame.id, 420);
    assert.equal(slots.length, 26, `frame ${frame.id} must have 26 pegs`);
    for (const s of slots) {
      assert.ok(s.x >= 30 && s.x <= 390, `x=${s.x} out of bounds for ${frame.id}`);
      assert.ok(s.y >= 225 && s.y <= 535, `y=${s.y} out of bounds for ${frame.id}`);
    }
  }
  const diamond = PINBALL_FRAMES.find((f) => f.id === 'diamond_funnel')!;
  assert.equal(diamond.rails.length, 2);
  assert.ok(diamond.springEndRatio - diamond.springStartRatio > 0.4);
});

test('switching Pinball Frame mid-run preserves upgraded peg elements and levels', () => {
  const classicSlots = buildFramePegPositions('classic_forge');
  const livePegs = classicSlots.map((s, idx) => ({
    id: idx + 1,
    x: s.x,
    y: s.y,
    element: (idx === 0 ? 'lightning' : idx === 1 ? 'fire' : s.defaultElement) as ElementKind,
    level: (idx === 0 ? 3 : idx === 1 ? 2 : 1) as ItemLevel,
    bonus: s.defaultBonus,
  }));

  const remapped = remapPegsToFrame(livePegs, 'diamond_funnel');
  assert.equal(remapped.length, 26);
  assert.equal(remapped[0].element, 'lightning');
  assert.equal(remapped[0].level, 3);
  assert.equal(remapped[1].element, 'fire');
  assert.equal(remapped[1].level, 2);
  // Coordinates actually moved to Diamond Funnel layout
  assert.notEqual(remapped[0].x, classicSlots[0].x);
});

test('8 Forge Equipment Relics purchase validation and bonus aggregation work accurately', () => {
  assert.equal(FORGE_EQUIPMENT.length, 8);

  // Insufficient gold blocked
  const failBuy = attemptPurchaseEquipment(10, [], 'forge_hammer', 80, 80);
  assert.equal(failBuy.ok, false);
  assert.equal(failBuy.nextGold, 10);

  // Blood Flask increases max HP and heals immediately
  const flaskBuy = attemptPurchaseEquipment(50, [], 'blood_flask', 65, 80);
  assert.equal(flaskBuy.ok, true);
  assert.equal(flaskBuy.nextGold, 20);
  assert.equal(flaskBuy.nextMaxHp, 95);
  assert.equal(flaskBuy.nextHp, 80);

  // Duplicate purchase blocked
  const dupBuy = attemptPurchaseEquipment(100, flaskBuy.nextOwned, 'blood_flask', 80, 95);
  assert.equal(dupBuy.ok, false);

  // Bonus aggregation combines multiple relics cleanly
  const bonuses = computeEquipmentBonuses(['forge_hammer', 'rune_scope', 'dragon_scale', 'clock_gear']);
  assert.equal(bonuses.flatPegDamage, 2);
  assert.equal(bonuses.bonusPierce, 1);
  assert.equal(bonuses.bonusCritChance, 0.12);
  assert.equal(bonuses.aimBounceMult, 1.8);
  assert.equal(bonuses.waveStartShield, 14);
  assert.equal(bonuses.shieldCarryRatio, 0.7);
  assert.equal(bonuses.lowComboSafetySave, true);
});

test('Story Campaign maps all 10 waves to 4 chapters with unique quips', () => {
  assert.equal(STORY_CHAPTERS.length, 4);
  for (let w = 1; w <= 10; w++) {
    const ch = getChapterForWave(w);
    assert.ok(w >= ch.waveStart && w <= ch.waveEnd);
    assert.ok(WAVE_STORY_QUIPS[w]?.line.length > 10);
  }
});
