/**
 * Physics2D Kernel — Dùng chung cho Game 1 (Pinball Đánh Boss) và Game 2 (Cỗ Máy Balo Pinball).
 * Thuần toán học xác định, tách khỏi Canvas/DOM để dễ kiểm thử bằng node:test.
 */

export interface Vec2 {
  x: number;
  y: number;
}

export interface PhysicsBall {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  bounces: number;
  combo: number;
  damageBoost: number;
  alive: boolean;
}

export interface BounceResult {
  hit: boolean;
  nx: number;
  ny: number;
  impactSpeed: number;
}

/** Tích phân vận tốc và vị trí có kẹp dt <= 0.05s và giới hạn tốc độ tối đa */
export function integrateBall(
  ball: PhysicsBall,
  dt: number,
  gravity: number,
  maxSpeed = 760
): void {
  const safeDt = Math.min(Math.max(dt, 0), 0.05);
  ball.vy += gravity * safeDt;
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed > maxSpeed) {
    const scale = maxSpeed / speed;
    ball.vx *= scale;
    ball.vy *= scale;
  }
  ball.x += ball.vx * safeDt;
  ball.y += ball.vy * safeDt;
}

/** Va chạm với 3 vách tường Trái / Phải / Đỉnh */
export function resolveWallBounds(
  ball: PhysicsBall,
  minX: number,
  maxX: number,
  minY: number,
  restitution = 0.84
): boolean {
  let bounced = false;
  if (ball.x - ball.radius < minX) {
    ball.x = minX + ball.radius;
    ball.vx = Math.abs(ball.vx) * restitution;
    bounced = true;
  } else if (ball.x + ball.radius > maxX) {
    ball.x = maxX - ball.radius;
    ball.vx = -Math.abs(ball.vx) * restitution;
    bounced = true;
  }
  if (ball.y - ball.radius < minY) {
    ball.y = minY + ball.radius;
    ball.vy = Math.abs(ball.vy) * restitution;
    bounced = true;
  }
  return bounced;
}

/** Va chạm Bi (hình tròn) với Chốt tròn (Peg) */
export function resolveCirclePegCollision(
  ball: PhysicsBall,
  pegX: number,
  pegY: number,
  pegRadius: number,
  restitution = 0.88,
  minBounceSpeed = 230
): BounceResult {
  const dx = ball.x - pegX;
  const dy = ball.y - pegY;
  const minDist = ball.radius + pegRadius;
  const distSq = dx * dx + dy * dy;

  if (distSq >= minDist * minDist) {
    return { hit: false, nx: 0, ny: 0, impactSpeed: 0 };
  }

  const dist = Math.sqrt(distSq) || 0.001;
  const nx = dx / dist;
  const ny = dy / dist;

  // Tách chồng lấn ngay lập tức để bi không bao giờ bị kẹt trong chốt
  const overlap = minDist - dist;
  ball.x += nx * (overlap + 0.5);
  ball.y += ny * (overlap + 0.5);

  const vn = ball.vx * nx + ball.vy * ny;
  const impactSpeed = Math.abs(vn);

  if (vn < 0) {
    ball.vx -= (1 + restitution) * vn * nx;
    ball.vy -= (1 + restitution) * vn * ny;
  }

  // Đảm bảo bi luôn có độ nảy sinh động, không lăn lì trên đỉnh chốt
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed < minBounceSpeed) {
    const nudgeX = Math.abs(nx) < 0.05 ? (ball.id % 2 === 0 ? 0.25 : -0.25) : nx;
    const len = Math.hypot(nudgeX, ny) || 1;
    ball.vx = (nudgeX / len) * minBounceSpeed;
    ball.vy = (ny / len) * minBounceSpeed;
  }

  ball.bounces += 1;
  return { hit: true, nx, ny, impactSpeed };
}

/**
 * Va chạm Bi với Thanh Nghiêng / Lò Xo trong Balo (đoạn thẳng có bán kính dày).
 * Dùng cho Game 2 để người chơi xoay góc (/, \, -) điều hướng quỹ đạo bi!
 */
export function resolveSegmentBumperCollision(
  ball: Pick<PhysicsBall, 'x' | 'y' | 'vx' | 'vy' | 'radius'> & { bounces?: number },
  ax: number,
  ay: number,
  bx: number,
  by: number,
  thickness: number,
  restitution = 0.96,
  extraImpulse = 0
): BounceResult {
  const abx = bx - ax;
  const aby = by - ay;
  const abLenSq = abx * abx + aby * aby || 1;
  const t = Math.max(0, Math.min(1, ((ball.x - ax) * abx + (ball.y - ay) * aby) / abLenSq));
  const closestX = ax + abx * t;
  const closestY = ay + aby * t;

  const dx = ball.x - closestX;
  const dy = ball.y - closestY;
  const minDist = ball.radius + thickness;
  const distSq = dx * dx + dy * dy;

  if (distSq >= minDist * minDist) {
    return { hit: false, nx: 0, ny: 0, impactSpeed: 0 };
  }

  const dist = Math.sqrt(distSq) || 0.001;
  const nx = dx / dist;
  const ny = dy / dist;

  const overlap = minDist - dist;
  ball.x += nx * (overlap + 0.5);
  ball.y += ny * (overlap + 0.5);

  const vn = ball.vx * nx + ball.vy * ny;
  const impactSpeed = Math.abs(vn);

  if (vn < 0) {
    ball.vx -= (1 + restitution) * vn * nx;
    ball.vy -= (1 + restitution) * vn * ny;
  }

  if (extraImpulse > 0) {
    ball.vx += nx * extraImpulse;
    ball.vy += ny * extraImpulse;
  }

  if (typeof ball.bounces === 'number') {
    ball.bounces += 1;
  }
  return { hit: true, nx, ny, impactSpeed };
}
