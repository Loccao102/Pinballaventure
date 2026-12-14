import test from 'node:test';
import assert from 'node:assert/strict';
import {
  integrateBall,
  PhysicsBall,
  resolveCirclePegCollision,
  resolveSegmentBumperCollision,
  resolveWallBounds,
} from './physics2d';

function makeBall(overrides: Partial<PhysicsBall> = {}): PhysicsBall {
  return {
    id: 1,
    x: 100,
    y: 100,
    vx: 0,
    vy: 200,
    radius: 10,
    bounces: 0,
    combo: 0,
    damageBoost: 1,
    alive: true,
    ...overrides,
  };
}

test('integrateBall clamps large dt and applies gravity safely', () => {
  const ball = makeBall({ x: 50, y: 50, vx: 0, vy: 0 });
  integrateBall(ball, 1.5, 600); // dt must clamp to 0.05s
  assert.equal(ball.vy, 30);
  assert.equal(ball.y, 51.5);
});

test('resolveWallBounds reflects ball inward without escaping walls', () => {
  const ball = makeBall({ x: 5, y: 100, vx: -150, vy: 0, radius: 10 });
  const hit = resolveWallBounds(ball, 0, 300, 0, 0.8);
  assert.equal(hit, true);
  assert.equal(ball.x, 10);
  assert.ok(ball.vx > 0);
});

test('resolveCirclePegCollision pushes ball outward and bounces upward', () => {
  const ball = makeBall({ x: 100, y: 82, vx: 10, vy: 220, radius: 10 });
  const res = resolveCirclePegCollision(ball, 100, 100, 14, 0.9);
  assert.equal(res.hit, true);
  assert.ok(ball.vy < 0);
  assert.equal(ball.bounces, 1);
  const dist = Math.hypot(ball.x - 100, ball.y - 100);
  assert.ok(dist >= 24);
});

test('resolveSegmentBumperCollision deflects falling ball along angled shield', () => {
  // 45-degree sloped bumper deflecting downward ball to the right
  const ball = makeBall({ x: 100, y: 95, vx: 0, vy: 260, radius: 10 });
  const res = resolveSegmentBumperCollision(ball, 80, 80, 120, 120, 6, 0.95, 40);
  assert.equal(res.hit, true);
  assert.ok(ball.vx > 80);
});
