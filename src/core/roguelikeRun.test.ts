import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advanceRunToNextFloor,
  createNewActiveRun,
  generateFloorMap,
  getAvailableNodeIds,
  MYSTERY_EVENTS,
  ROGUELIKE_ENCOUNTERS,
  ROGUELIKE_FLOORS,
} from './roguelikeRun';

test('3 dungeon floors each generate a connected 5-row branching map leading to a Floor Boss', () => {
  assert.equal(ROGUELIKE_FLOORS.length, 3);
  ([1, 2, 3] as const).forEach((floor) => {
    const nodes = generateFloorMap(floor, 42 + floor);
    assert.equal(nodes.length, 11);

    const row0 = nodes.filter((n) => n.row === 0);
    const bossNodes = nodes.filter((n) => n.kind === 'boss');
    assert.equal(row0.length, 2, 'Each floor starts with 2 entry monster choices');
    assert.equal(bossNodes.length, 1, 'Each floor ends with 1 Floor Boss');
    assert.equal(bossNodes[0].row, 4);

    // Every non-boss node connects to valid nodes in the next row
    const idSet = new Set(nodes.map((n) => n.id));
    nodes.forEach((node) => {
      if (node.kind === 'boss') {
        assert.equal(node.nextIds.length, 0);
      } else {
        assert.ok(node.nextIds.length >= 1);
        node.nextIds.forEach((nextId) => {
          assert.ok(idSet.has(nextId), `Edge ${node.id} -> ${nextId} must exist`);
        });
      }
      if (node.encounterId) {
        assert.ok(ROGUELIKE_ENCOUNTERS[node.encounterId], `Encounter ${node.encounterId} must exist`);
      }
    });
  });
});

test('getAvailableNodeIds unlocks entry nodes first, then follows chosen branching path', () => {
  const nodes = generateFloorMap(1, 100);
  const startAvail = getAvailableNodeIds(nodes, []);
  assert.deepEqual(startAvail, ['f1_r0_0', 'f1_r0_1']);

  const afterFirst = getAvailableNodeIds(nodes, ['f1_r0_0']);
  assert.deepEqual(afterFirst, ['f1_r1_0', 'f1_r1_1']);

  const afterCamp = getAvailableNodeIds(nodes, ['f1_r0_0', 'f1_r1_0', 'f1_r2_0', 'f1_r3_0']);
  assert.deepEqual(afterCamp, ['f1_r4_boss']);
});

test('new roguelike run starts with 1 iron ball, 80 HP, 30 gold, and advances floors cleanly', () => {
  const run = createNewActiveRun('diamond_funnel', 777);
  assert.equal(run.floor, 1);
  assert.deepEqual(run.ballLoadout, ['basic']);
  assert.equal(run.playerHp, 80);
  assert.equal(run.gold, 30);
  assert.equal(run.activeFrameId, 'diamond_funnel');
  assert.equal(run.pegs.length, 26);

  const damagedRun = { ...run, playerHp: 40, playerShield: 20, clearedNodeIds: ['f1_r4_boss'] };
  const floor2 = advanceRunToNextFloor(damagedRun);
  assert.equal(floor2.floor, 2);
  assert.equal(floor2.clearedNodeIds.length, 0);
  assert.equal(floor2.playerHp, 64, 'Advancing floor heals +24 HP');
  assert.equal(floor2.playerShield, 10, 'Advancing floor carries 50% shield');
  assert.ok(MYSTERY_EVENTS.length >= 2);
});
