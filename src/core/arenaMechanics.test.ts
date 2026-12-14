import test from 'node:test';
import assert from 'node:assert/strict';
import {
  advanceArenaMechanicsTurn,
  applyArenaMechanicsToBall,
  ArenaBallBody,
  createArenaMechanicRuntime,
  describeArenaMechanicForSprite,
  stepArenaMechanics,
} from './arenaMechanics';

function makeBall(x: number, y: number, vx = 0, vy = 260): ArenaBallBody {
  return { x, y, vx, vy, radius: 9 };
}

test('every boss/monster sprite gets a distinct Pinball Arena contraption', () => {
  const slime = describeArenaMechanicForSprite('slime', 'monster');
  const bat = describeArenaMechanicForSprite('bat', 'monster');
  const golem = describeArenaMechanicForSprite('golem', 'boss');
  const storm = describeArenaMechanicForSprite('storm', 'boss');
  const dragon = describeArenaMechanicForSprite('dragon', 'boss');
  const god = describeArenaMechanicForSprite('forge_god', 'boss');

  assert.ok(slime.kinds.includes('pop_bumpers'));
  assert.ok(bat.kinds.includes('wind_band'));
  assert.ok(golem.kinds.includes('moving_bumper'));
  assert.ok(storm.kinds.includes('warp_portals'));
  assert.ok(dragon.kinds.includes('lava_vents'));
  assert.equal(god.kinds.length, 3);
});

test('pop bumpers kick ball violently outward and award bonus damage/shield', () => {
  const rt = createArenaMechanicRuntime('slime', 'monster', 420);
  const pb = rt.popBumpers[0];
  const ball = makeBall(pb.x, pb.y - pb.radius - 4, 0, 120);
  const res = applyArenaMechanicsToBall(ball, rt, 0.016, 0, false);

  assert.ok(res.popBumperHit !== null);
  assert.ok(Math.hypot(ball.vx, ball.vy) >= 440, 'Pop bumper must launch ball at high speed');
  assert.equal(res.popBumperHit?.bonusDamage, 6);
});

test('moving shield bumper glides horizontally and cracks after 3 hits', () => {
  const rt = createArenaMechanicRuntime('golem', 'boss', 420);
  assert.ok(rt.movingBumper !== null);
  const startX = rt.movingBumper.currentX;
  stepArenaMechanics(rt, 0.05);
  assert.notEqual(rt.movingBumper.currentX, startX, 'Moving bumper must animate horizontally');

  for (let hitIdx = 1; hitIdx <= 3; hitIdx++) {
    const ball = makeBall(rt.movingBumper.currentX, rt.movingBumper.y - 6, 0, 260);
    const res = applyArenaMechanicsToBall(ball, rt, 0.016, 0, false);
    assert.equal(res.movingBumperHit, true);
    if (hitIdx < 3) {
      assert.equal(res.movingBumperBroken, false);
    } else {
      assert.equal(res.movingBumperBroken, true);
      assert.equal(rt.movingBumper.brokenTurns, 1);
    }
  }

  // Next turn restores the shield bumper
  advanceArenaMechanicsTurn(rt);
  assert.equal(rt.movingBumper.brokenTurns, 0);
  assert.equal(rt.movingBumper.hp, 3);
});

test('warp portals teleport ball from bottom Portal A to top Portal B with velocity boost', () => {
  const rt = createArenaMechanicRuntime('storm', 'boss', 420);
  assert.ok(rt.warpPortals !== null);
  const wp = rt.warpPortals;
  const ball = makeBall(wp.ax, wp.ay, 40, 250);
  const res = applyArenaMechanicsToBall(ball, rt, 0.016, 0, false);

  assert.ok(res.teleportedTo !== null);
  assert.equal(res.teleportedTo?.x, wp.bx);
  assert.equal(ball.x, wp.bx);
  assert.ok(ball.y < wp.ay - 150, 'Ball must warp up toward top Portal B');
});

test('wind band accelerates ball sideways and reverses direction each turn', () => {
  const rt = createArenaMechanicRuntime('bat', 'monster', 420);
  assert.ok(rt.windBand !== null);
  const ball = makeBall(210, 350, 0, 200);
  applyArenaMechanicsToBall(ball, rt, 0.05, 0, false);
  assert.ok(ball.vx > 0, 'Initial wind blows right (+vx)');

  advanceArenaMechanicsTurn(rt);
  assert.equal(rt.windBand.direction, -1);
  const ball2 = makeBall(210, 350, 0, 200);
  applyArenaMechanicsToBall(ball2, rt, 0.05, 0, false);
  assert.ok(ball2.vx < 0, 'Reversed wind blows left (-vx)');
});

test('gravity vortex bends trajectory and lava vents ignite ball', () => {
  const spiderRt = createArenaMechanicRuntime('spider', 'monster', 420);
  const ball = makeBall(260, 378, 0, 120);
  applyArenaMechanicsToBall(ball, spiderRt, 0.05, 0, false);
  assert.ok(ball.vx < 0, 'Vortex pulls ball to the right back toward center');

  const dragonRt = createArenaMechanicRuntime('dragon', 'boss', 420);
  const vent = dragonRt.lavaVents[0];
  const fireBall = makeBall(vent.x, vent.y, 0, 180);
  const res = applyArenaMechanicsToBall(fireBall, dragonRt, 0.016, 0, false);
  assert.equal(res.ignitedByLava, true);
});
