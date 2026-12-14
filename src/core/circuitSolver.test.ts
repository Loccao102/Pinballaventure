import test from 'node:test';
import assert from 'node:assert/strict';
import { CircuitTile, rotateDirClockwise, solveCircuitPulse } from './circuitSolver';

function emptyGrid(): Array<Array<CircuitTile | null>> {
  return Array.from({ length: 5 }, () => Array.from({ length: 5 }, () => null));
}

test('pulse travels from core through gem into weapon and carries elemental buff', () => {
  const grid = emptyGrid();
  grid[2][2] = { id: 'core', kind: 'core', level: 1, dir: 0 };
  grid[2][3] = { id: 'gem', kind: 'lightning_gem', level: 2, dir: 0 }; // points Up
  grid[1][3] = { id: 'cannon', kind: 'cannon', level: 1, dir: 0 };

  const result = solveCircuitPulse(grid);
  assert.equal(result.weaponTriggers.length, 1);
  const trig = result.weaponTriggers[0];
  assert.equal(trig.weaponKind, 'cannon');
  assert.equal(trig.element, 'lightning');
  assert.equal(trig.chainBonus, 2);
  assert.ok(trig.damageMultiplier > 1.3);
});

test('prism splits incoming energy pulse into two weapons simultaneously', () => {
  const grid = emptyGrid();
  grid[2][2] = { id: 'core', kind: 'core', level: 1, dir: 0 };
  grid[1][2] = { id: 'prism', kind: 'prism', level: 1, dir: 0 }; // outputs Up (0) and Right (1)
  grid[0][2] = { id: 'w1', kind: 'bow', level: 1, dir: 0 };
  grid[1][3] = { id: 'w2', kind: 'hammer', level: 1, dir: 1 };

  const result = solveCircuitPulse(grid);
  assert.equal(result.weaponTriggers.length, 2);
  const kinds = result.weaponTriggers.map((t) => t.weaponKind).sort();
  assert.deepEqual(kinds, ['bow', 'hammer']);
});

test('cyclic conduit loop terminates cleanly without infinite recursion', () => {
  const grid = emptyGrid();
  grid[2][2] = { id: 'core', kind: 'core', level: 1, dir: 0 };
  grid[1][2] = { id: 'c1', kind: 'conduit', level: 1, dir: 1 }; // Right
  grid[1][3] = { id: 'c2', kind: 'conduit', level: 1, dir: 2 }; // Down
  grid[2][3] = { id: 'c3', kind: 'conduit', level: 1, dir: 3 }; // Left (back to core)

  assert.equal(rotateDirClockwise(3), 0);
  const result = solveCircuitPulse(grid, 10);
  assert.ok(result.edges.length > 0 && result.edges.length < 30);
});
