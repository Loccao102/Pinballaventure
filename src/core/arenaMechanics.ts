/**
 * ArenaMechanics — 6 Cơ Chế Sân Pinball Độc Bản theo từng Quái / Tinh Anh / Boss.
 * Giúp mỗi trận đánh trên bàn Pinball có vật lý & chiến thuật hoàn toàn khác nhau
 * (không chỉ đổi skin Boss hay màu chốt!).
 * Thuần TypeScript — unit-test bằng node:test & ánh xạ 1-1 sang Unity C#.
 */

import type { BossSpriteId } from './pixelSprites';
import { resolveSegmentBumperCollision } from './physics2d';

export interface ArenaBallBody {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
}

export type ArenaMechanicKind =
  | 'pop_bumpers'      // Nấm bật tốc độ arcade (Slime / Hầm Mỏ)
  | 'wind_band'        // Luồng gió ngang đảo chiều theo lượt (Dơi Hang Đá / Ma Vương Băng Giá)
  | 'moving_bumper'    // Thanh chắn đá/sắt di động ngang giữa bàn, đập 3 phát vỡ giáp Boss! (Golem / Hiệp Sĩ)
  | 'warp_portals'     // Cặp Cổng Dịch Chuyển không gian (Phù Thủy Lôi Điện / Nhện Tinh Thể)
  | 'gravity_vortex'   // Vòng Xoáy Trọng Lực hút cong quỹ đạo bi (Nhện / Cỗ Máy Hơi Nước)
  | 'lava_vents';      // Cột Dung Nham phun trào cường hóa Bi Hỏa +50% DMG & +2 Đốt (Hỏa Long / Thần Lò Rèn)

export interface PopBumperEntity {
  id: number;
  x: number;
  y: number;
  radius: number;
  hitFlash: number;
  bonusDamage: number;
  bonusShield: number;
}

export interface MovingBumperEntity {
  centerX: number;
  y: number;
  halfWidth: number;
  amplitude: number;
  speed: number;
  phase: number;
  currentX: number;
  hp: number;
  maxHp: number;
  brokenTurns: number;
  hitFlash: number;
}

export interface WarpPortalPair {
  ax: number;
  ay: number;
  bx: number;
  by: number;
  radius: number;
  boostMult: number;
}

export interface WindBandEntity {
  minY: number;
  maxY: number;
  direction: -1 | 1; // -1: thổi sang trái, 1: thổi sang phải
  forceX: number;    // gia tốc ngang (px/s^2)
}

export interface GravityVortexEntity {
  x: number;
  y: number;
  outerRadius: number;
  coreRadius: number;
  pullStrength: number;
  swirlStrength: number;
}

export interface LavaVentEntity {
  id: number;
  x: number;
  y: number;
  radius: number;
  active: boolean;
  pulseTimer: number;
}

export interface ArenaMechanicRuntime {
  kinds: ArenaMechanicKind[];
  badgeTitle: string;
  shortHint: string;
  accentColor: string;
  popBumpers: PopBumperEntity[];
  movingBumper: MovingBumperEntity | null;
  warpPortals: WarpPortalPair | null;
  windBand: WindBandEntity | null;
  vortex: GravityVortexEntity | null;
  lavaVents: LavaVentEntity[];
}

export interface ArenaMechanicDescriptor {
  kinds: ArenaMechanicKind[];
  badgeTitle: string;
  shortHint: string;
  accentColor: string;
}

/** Ánh xạ mỗi Boss / Quái với Cơ Chế Sân Đấu Độc Bản tương ứng */
export function describeArenaMechanicForSprite(
  spriteKey: BossSpriteId,
  tier: 'monster' | 'elite' | 'boss'
): ArenaMechanicDescriptor {
  switch (spriteKey) {
    case 'slime':
      return {
        kinds: ['pop_bumpers'],
        badgeTitle: 'Nấm Đập Tốc Độ',
        shortHint: '2 Nấm Pinball nảy siêu mạnh +6 DMG & +2 Giáp khi chạm!',
        accentColor: '#F5B700',
      };
    case 'bat':
      return {
        kinds: ['wind_band'],
        badgeTitle: 'Luồng Gió Hang Đá',
        shortHint: 'Gió ngang giữa bàn bẻ cong quỹ đạo bi (đổi chiều sau mỗi lượt)!',
        accentColor: '#A78BFA',
      };
    case 'golem':
      return {
        kinds: tier === 'boss' ? ['moving_bumper', 'pop_bumpers'] : ['moving_bumper'],
        badgeTitle: 'Thanh Chắn Đá Di Động',
        shortHint: 'Thanh Đá trượt ngang đỡ bi — đập 3 lần làm Vỡ Giáp trừ 25 Khiên Boss!',
        accentColor: '#F59E0B',
      };
    case 'storm':
      return {
        kinds: ['warp_portals'],
        badgeTitle: 'Cổng Dịch Chuyển Sét',
        shortHint: 'Bắn vào Cổng Dưới để dịch chuyển lên đỉnh bàn (+25% tốc & giật sét)!',
        accentColor: '#22D3EE',
      };
    case 'spider':
      return {
        kinds: tier === 'monster' ? ['gravity_vortex'] : ['gravity_vortex', 'warp_portals'],
        badgeTitle: 'Vòng Xoáy Tơ Hư Không',
        shortHint: 'Xoáy tâm hút cong bi quanh chốt — tận dụng lực ly tâm để ăn góc hẹp!',
        accentColor: '#C084FC',
      };
    case 'knight':
      return {
        kinds: ['moving_bumper'],
        badgeTitle: 'Khiên Sắt Tuần Tra',
        shortHint: 'Khiên sắt trượt nhanh giữa bàn — phá 3 nhịp để xuyên thủng phòng tuyến!',
        accentColor: '#EF4444',
      };
    case 'dragon':
      return {
        kinds: ['lava_vents', 'pop_bumpers'],
        badgeTitle: 'Cột Dung Nham Phun Trào',
        shortHint: 'Bi bay qua Cột Dung Nham hóa Cường Hóa Lửa (+50% DMG & +2 Đốt)!',
        accentColor: '#F97316',
      };
    case 'frost_lich':
      return {
        kinds: ['wind_band', 'warp_portals'],
        badgeTitle: 'Bão Tuyết & Cổng Hàn Băng',
        shortHint: 'Gió băng thổi mạnh kết hợp Cổng Dịch Chuyển giúp lách qua khối băng!',
        accentColor: '#38BDF8',
      };
    case 'mech':
      return {
        kinds: ['gravity_vortex', 'pop_bumpers'],
        badgeTitle: 'Tua-Bin Hơi Nước Xoáy',
        shortHint: 'Tua-bin hút xoáy giữa sân + 2 Nấm hơi nước đẩy bi bật siêu nhanh!',
        accentColor: '#F59E0B',
      };
    case 'forge_god':
    default:
      return {
        kinds: ['lava_vents', 'warp_portals', 'moving_bumper'],
        badgeTitle: 'Đại Lò Rèn Biến Hình',
        shortHint: 'Thanh chắn + Cổng Dịch Chuyển + Cột Dung Nham cùng kích hoạt trên sân!',
        accentColor: '#F5B700',
      };
  }
}

/** Khởi tạo trạng thái vật lý ban đầu cho Cơ Chế Sân Đấu của trận hiện tại */
export function createArenaMechanicRuntime(
  spriteKey: BossSpriteId,
  tier: 'monster' | 'elite' | 'boss' = 'boss',
  boardW = 420
): ArenaMechanicRuntime {
  const desc = describeArenaMechanicForSprite(spriteKey, tier);
  const cx = boardW / 2;

  const popBumpers: PopBumperEntity[] = desc.kinds.includes('pop_bumpers')
    ? [
        { id: 1, x: cx - 102, y: 348, radius: 16, hitFlash: 0, bonusDamage: 6, bonusShield: 2 },
        { id: 2, x: cx + 102, y: 348, radius: 16, hitFlash: 0, bonusDamage: 6, bonusShield: 2 },
      ]
    : [];

  const movingBumper: MovingBumperEntity | null = desc.kinds.includes('moving_bumper')
    ? {
        centerX: cx,
        y: spriteKey === 'forge_god' ? 284 : 344,
        halfWidth: spriteKey === 'knight' ? 42 : 46,
        amplitude: 98,
        speed: spriteKey === 'knight' ? 2.25 : spriteKey === 'forge_god' ? 2.4 : 1.7,
        phase: 0,
        currentX: cx,
        hp: 3,
        maxHp: 3,
        brokenTurns: 0,
        hitFlash: 0,
      }
    : null;

  const warpPortals: WarpPortalPair | null = desc.kinds.includes('warp_portals')
    ? {
        ax: 76,
        ay: 474,
        bx: boardW - 76,
        by: 244,
        radius: 17,
        boostMult: 1.22,
      }
    : null;

  const windBand: WindBandEntity | null = desc.kinds.includes('wind_band')
    ? {
        minY: 294,
        maxY: 422,
        direction: 1,
        forceX: spriteKey === 'frost_lich' ? 360 : 285,
      }
    : null;

  const vortex: GravityVortexEntity | null = desc.kinds.includes('gravity_vortex')
    ? {
        x: cx,
        y: 378,
        outerRadius: 96,
        coreRadius: 18,
        pullStrength: spriteKey === 'mech' ? 540 : 460,
        swirlStrength: 280,
      }
    : null;

  const lavaVents: LavaVentEntity[] = desc.kinds.includes('lava_vents')
    ? [
        { id: 1, x: cx - 94, y: 454, radius: 22, active: true, pulseTimer: 0 },
        { id: 2, x: cx + 94, y: 454, radius: 22, active: true, pulseTimer: Math.PI },
      ]
    : [];

  return {
    kinds: [...desc.kinds],
    badgeTitle: desc.badgeTitle,
    shortHint: desc.shortHint,
    accentColor: desc.accentColor,
    popBumpers,
    movingBumper,
    warpPortals,
    windBand,
    vortex,
    lavaVents,
  };
}

/** Cập nhật chuyển động theo thời gian của Thanh Chắn & Cột Dung Nham */
export function stepArenaMechanics(runtime: ArenaMechanicRuntime, dt: number): void {
  const safeDt = Math.min(Math.max(dt, 0), 0.05);
  for (let i = 0; i < runtime.popBumpers.length; i++) {
    runtime.popBumpers[i].hitFlash = Math.max(0, runtime.popBumpers[i].hitFlash - safeDt * 4.5);
  }
  if (runtime.movingBumper) {
    const mb = runtime.movingBumper;
    mb.hitFlash = Math.max(0, mb.hitFlash - safeDt * 4.5);
    if (mb.brokenTurns <= 0) {
      mb.phase += safeDt * mb.speed;
      mb.currentX = mb.centerX + Math.sin(mb.phase) * mb.amplitude;
    }
  }
  for (let i = 0; i < runtime.lavaVents.length; i++) {
    runtime.lavaVents[i].pulseTimer += safeDt * 2.8;
  }
}

/** Đảo chiều gió & hồi phục Thanh Chắn sau khi kết thúc 1 lượt bắn */
export function advanceArenaMechanicsTurn(runtime: ArenaMechanicRuntime): void {
  if (runtime.windBand) {
    runtime.windBand.direction = runtime.windBand.direction === 1 ? -1 : 1;
  }
  if (runtime.movingBumper && runtime.movingBumper.brokenTurns > 0) {
    runtime.movingBumper.brokenTurns -= 1;
    if (runtime.movingBumper.brokenTurns <= 0) {
      runtime.movingBumper.hp = runtime.movingBumper.maxHp;
    }
  }
}

export interface BallArenaEffectResult {
  popBumperHit: PopBumperEntity | null;
  movingBumperHit: boolean;
  movingBumperBroken: boolean;
  teleportedTo: { x: number; y: number } | null;
  ignitedByLava: boolean;
}

/**
 * Áp dụng tất cả lực & va chạm từ Cơ Chế Sân Đấu lên 1 viên bi trong mỗi substep vật lý.
 * Trả về các sự kiện (trúng Nấm, vỡ Thanh Chắn, dịch chuyển Cổng, cường hóa Dung Nham) để sinh FX & sát thương.
 */
export function applyArenaMechanicsToBall(
  ball: ArenaBallBody,
  runtime: ArenaMechanicRuntime,
  subDt: number,
  portalCooldownLeft: number,
  alreadyIgnited: boolean
): BallArenaEffectResult {
  const result: BallArenaEffectResult = {
    popBumperHit: null,
    movingBumperHit: false,
    movingBumperBroken: false,
    teleportedTo: null,
    ignitedByLava: false,
  };

  // 1) Luồng Gió Ngang (Wind Band)
  if (runtime.windBand) {
    const wb = runtime.windBand;
    if (ball.y >= wb.minY && ball.y <= wb.maxY) {
      ball.vx += wb.direction * wb.forceX * subDt;
    }
  }

  // 2) Vòng Xoáy Trọng Lực (Gravity Vortex)
  if (runtime.vortex) {
    const v = runtime.vortex;
    const dx = v.x - ball.x;
    const dy = v.y - ball.y;
    const dist = Math.hypot(dx, dy);
    if (dist < v.outerRadius && dist > v.coreRadius * 0.5) {
      const falloff = 1 - dist / v.outerRadius;
      const nx = dx / dist;
      const ny = dy / dist;
      // Lực hút tâm + lực xoáy tiếp tuyến theo chiều kim đồng hồ
      const tx = -ny;
      const ty = nx;
      ball.vx += (nx * v.pullStrength + tx * v.swirlStrength) * falloff * subDt;
      ball.vy += (ny * v.pullStrength + ty * v.swirlStrength) * falloff * subDt;
    }
  }

  // 3) Nấm Đập Tốc Độ (Pop-Bumpers)
  for (let i = 0; i < runtime.popBumpers.length; i++) {
    const pb = runtime.popBumpers[i];
    const dx = ball.x - pb.x;
    const dy = ball.y - pb.y;
    const dist = Math.hypot(dx, dy);
    const minDist = ball.radius + pb.radius;
    if (dist < minDist) {
      const nx = dist > 0.001 ? dx / dist : 0;
      const ny = dist > 0.001 ? dy / dist : -1;
      ball.x = pb.x + nx * (minDist + 1.5);
      ball.y = pb.y + ny * (minDist + 1.5);
      const kickSpeed = Math.max(460, Math.min(760, Math.hypot(ball.vx, ball.vy) * 1.35));
      ball.vx = nx * kickSpeed;
      ball.vy = ny * kickSpeed - 45;
      pb.hitFlash = 1;
      result.popBumperHit = pb;
    }
  }

  // 4) Thanh Chắn Di Động (Moving Shield Bumper)
  if (runtime.movingBumper && runtime.movingBumper.brokenTurns <= 0) {
    const mb = runtime.movingBumper;
    const hit = resolveSegmentBumperCollision(
      ball,
      mb.currentX - mb.halfWidth,
      mb.y,
      mb.currentX + mb.halfWidth,
      mb.y,
      1.02
    );
    if (hit) {
      mb.hitFlash = 1;
      mb.hp = Math.max(0, mb.hp - 1);
      result.movingBumperHit = true;
      if (mb.hp <= 0) {
        mb.brokenTurns = 1;
        result.movingBumperBroken = true;
      }
    }
  }

  // 5) Cặp Cổng Dịch Chuyển Không Gian (Warp Portals)
  if (runtime.warpPortals && portalCooldownLeft <= 0) {
    const wp = runtime.warpPortals;
    const distA = Math.hypot(ball.x - wp.ax, ball.y - wp.ay);
    const distB = Math.hypot(ball.x - wp.bx, ball.y - wp.by);
    if (distA <= wp.radius + ball.radius * 0.65) {
      ball.x = wp.bx;
      ball.y = wp.by + wp.radius + ball.radius + 4;
      ball.vx = Math.max(-520, Math.min(520, ball.vx * wp.boostMult - 55));
      ball.vy = Math.max(220, Math.min(620, Math.abs(ball.vy) * wp.boostMult));
      result.teleportedTo = { x: wp.bx, y: wp.by };
    } else if (distB <= wp.radius + ball.radius * 0.65) {
      ball.x = wp.ax;
      ball.y = wp.ay - wp.radius - ball.radius - 4;
      ball.vx = Math.max(-520, Math.min(520, ball.vx * wp.boostMult + 55));
      ball.vy = -Math.max(380, Math.min(640, Math.abs(ball.vy) * wp.boostMult));
      result.teleportedTo = { x: wp.ax, y: wp.ay };
    }
  }

  // 6) Cột Dung Nham Phun Trào (Lava Vents)
  if (!alreadyIgnited) {
    for (let i = 0; i < runtime.lavaVents.length; i++) {
      const lv = runtime.lavaVents[i];
      if (!lv.active) continue;
      if (Math.hypot(ball.x - lv.x, ball.y - lv.y) <= lv.radius + ball.radius) {
        result.ignitedByLava = true;
        break;
      }
    }
  }

  return result;
}
