/**
 * CombatDepth — Lõi cơ chế chuyên sâu cho Lò Rèn Pinball:
 * 1. Active Pinball Flippers (2 cần gạt đáy bàn có vật lý góc xoay & năng lượng).
 * 2. Boss Tactical Board Hazards (Hạt Nhân Điểm Yếu phá chiêu, Chốt Bom đếm ngược, Chốt Băng khóa).
 * 3. Elemental Reactions (Cộng hưởng Bi x Chốt: Quá Tải, Từ Trường, Mưa Sao Băng, Lôi Giáp).
 * 4. 5 Bậc Lò Luyện (Balatro-style Stakes — Boss mạnh hơn & thêm Lời Nguyền qua từng lần phá đảo).
 * 5. 3 Chức Nghiệp Thợ Rèn + Thanh Nộ Chiêu Cuối + 4 Nâng Cấp Vĩnh Viễn (Quặng Đỏ).
 */

import { ElementKind } from './combatEngine';
import { BallKind, MutationCoreId } from './pinballLogic';

/* =========================
 * 1. ACTIVE PINBALL FLIPPERS
 * ========================= */

export type FlipperSide = 'left' | 'right';

export interface FlipperState {
  side: FlipperSide;
  pivotX: number;
  pivotY: number;
  length: number;
  thickness: number;
  restAngle: number; // radians
  activeAngle: number; // radians
  angle: number;
  angularVelocity: number;
  activeTimer: number;
}

export interface FlipperSystem {
  left: FlipperState;
  right: FlipperState;
  charges: number;
  maxCharges: number;
  bonusImpulse: number;
  leftLocked: boolean; // Lời nguyền Boss Blind có thể khóa nhẹ hoặc giảm lực
}

export function createFlipperSystem(
  boardW: number,
  maxCharges = 3,
  bonusImpulse = 0,
  leftLocked = false
): FlipperSystem {
  const pivotY = 540;
  const length = 104;
  return {
    left: {
      side: 'left',
      pivotX: 28,
      pivotY,
      length,
      thickness: 9,
      restAngle: 0.34, // nghiêng xuống phải ~19.5°
      activeAngle: -0.52, // hất vút lên ~-30°
      angle: 0.34,
      angularVelocity: 0,
      activeTimer: 0,
    },
    right: {
      side: 'right',
      pivotX: boardW - 28,
      pivotY,
      length,
      thickness: 9,
      restAngle: Math.PI - 0.34, // nghiêng xuống trái
      activeAngle: Math.PI + 0.52, // hất vút lên
      angle: Math.PI - 0.34,
      angularVelocity: 0,
      activeTimer: 0,
    },
    charges: maxCharges,
    maxCharges,
    bonusImpulse,
    leftLocked,
  };
}

export function getFlipperSegment(f: FlipperState): {
  ax: number;
  ay: number;
  bx: number;
  by: number;
} {
  return {
    ax: f.pivotX,
    ay: f.pivotY,
    bx: f.pivotX + Math.cos(f.angle) * f.length,
    by: f.pivotY + Math.sin(f.angle) * f.length,
  };
}

export function triggerFlipper(system: FlipperSystem, side: FlipperSide): boolean {
  if (system.charges <= 0) return false;
  if (side === 'left' && system.leftLocked) return false;
  const f = side === 'left' ? system.left : system.right;
  if (f.activeTimer > 0.1) return false; // chống spam mất nhiều charge cùng 1 nhịp bấm
  system.charges -= 1;
  f.activeTimer = 0.24;
  return true;
}

export function stepFlippers(system: FlipperSystem, dt: number): void {
  const safeDt = Math.min(Math.max(dt, 0), 0.05);
  for (const f of [system.left, system.right]) {
    const prevAngle = f.angle;
    if (f.activeTimer > 0) {
      f.activeTimer = Math.max(0, f.activeTimer - safeDt);
      const speed = 15;
      const diff = f.activeAngle - f.angle;
      f.angle += diff * Math.min(1, speed * safeDt);
    } else {
      const returnSpeed = 8.5;
      const diff = f.restAngle - f.angle;
      f.angle += diff * Math.min(1, returnSpeed * safeDt);
    }
    f.angularVelocity = safeDt > 0 ? (f.angle - prevAngle) / safeDt : 0;
  }
}

export interface FlipperCollisionResult {
  hit: boolean;
  wasPowerSwing: boolean;
}

export function resolveFlipperBallCollision(
  ball: { x: number; y: number; vx: number; vy: number; radius: number },
  f: FlipperState,
  bonusImpulse = 0
): FlipperCollisionResult {
  const { ax, ay, bx, by } = getFlipperSegment(f);
  const abx = bx - ax;
  const aby = by - ay;
  const abLenSq = abx * abx + aby * aby || 1;
  const t = Math.max(0, Math.min(1, ((ball.x - ax) * abx + (ball.y - ay) * aby) / abLenSq));
  const closestX = ax + abx * t;
  const closestY = ay + aby * t;

  const dx = ball.x - closestX;
  const dy = ball.y - closestY;
  const minDist = ball.radius + f.thickness;
  const distSq = dx * dx + dy * dy;

  if (distSq >= minDist * minDist) {
    return { hit: false, wasPowerSwing: false };
  }

  const dist = Math.sqrt(distSq) || 0.001;
  const nx = dx / dist;
  const ny = dy / dist;

  // Tách bi khỏi thanh gạt
  const overlap = minDist - dist;
  ball.x += nx * (overlap + 1);
  ball.y += ny * (overlap + 1);

  const isSwingingUp = f.activeTimer > 0.04;

  if (isSwingingUp) {
    // Cú gạt Pinball thực thụ: hất bi vút ngược lên cao & hướng về tâm bàn!
    const leverage = 0.65 + t * 0.55; // chạm càng gần đầu thanh gạt nảy càng mạnh
    const upwardSpeed = (590 + bonusImpulse) * leverage;
    const inwardDir = f.side === 'left' ? 1 : -1;
    const sideAngleKick = (130 + t * 140) * inwardDir + (ball.x - (ax + bx) * 0.5) * 1.4;
    ball.vx = Math.max(-460, Math.min(460, sideAngleKick));
    ball.vy = -Math.max(460, Math.min(720, upwardSpeed));
    return { hit: true, wasPowerSwing: true };
  }

  // Nếu thanh đang nghỉ: trượt nhẹ theo góc nghiêng thanh gạt (không chết bi)
  const vn = ball.vx * nx + ball.vy * ny;
  if (vn < 0) {
    ball.vx -= 1.68 * vn * nx;
    ball.vy -= 1.68 * vn * ny;
  }
  return { hit: true, wasPowerSwing: false };
}

/* =========================
 * 2. BOSS WEAKPOINT ORB & BOARD HAZARDS
 * ========================= */

export interface BossWeakpointOrb {
  x: number;
  y: number;
  baseX: number;
  radius: number;
  active: boolean;
  hp: number;
  maxHp: number;
  phase: number;
  brokenThisTurn: boolean;
}

export function createBossWeakpoint(boardW: number, active: boolean, hp = 1): BossWeakpointOrb {
  return {
    x: boardW / 2,
    y: 206,
    baseX: boardW / 2,
    radius: 15,
    active,
    hp,
    maxHp: hp,
    phase: 0,
    brokenThisTurn: false,
  };
}

export function stepBossWeakpoint(orb: BossWeakpointOrb, dt: number): void {
  if (!orb.active) return;
  orb.phase += dt * 2.1;
  orb.x = orb.baseX + Math.sin(orb.phase) * 86;
}

export function checkWeakpointHit(
  ball: { x: number; y: number; vx: number; vy: number; radius: number },
  orb: BossWeakpointOrb
): { hit: boolean; broken: boolean } {
  if (!orb.active || orb.hp <= 0) return { hit: false, broken: false };
  const dx = ball.x - orb.x;
  const dy = ball.y - orb.y;
  const minDist = ball.radius + orb.radius;
  if (dx * dx + dy * dy >= minDist * minDist) {
    return { hit: false, broken: false };
  }
  // Nảy nhẹ qua hạt nhân nhưng giữ động lượng tốt
  const dist = Math.hypot(dx, dy) || 1;
  const nx = dx / dist;
  const ny = dy / dist;
  ball.x = orb.x + nx * (minDist + 2);
  ball.y = orb.y + ny * (minDist + 2);
  ball.vx = nx * Math.max(260, Math.hypot(ball.vx, ball.vy) * 0.9);
  ball.vy = ny * Math.max(260, Math.hypot(ball.vx, ball.vy) * 0.9);

  orb.hp = Math.max(0, orb.hp - 1);
  if (orb.hp <= 0) {
    orb.active = false;
    orb.brokenThisTurn = true;
    return { hit: true, broken: true };
  }
  return { hit: true, broken: false };
}

/* =========================
 * 3. ELEMENTAL REACTIONS (BI x CHỐT)
 * ========================= */

export type ReactionId = 'overload' | 'magnet_pulse' | 'meteor_split' | 'thunder_thorns';

export interface ElementalReactionResult {
  id: ReactionId;
  label: string;
  color: string;
  bonusDamage: number;
  pierceBossArmor: boolean;
  bonusShield: number;
  bonusBurn: number;
  aoePegCount: number;
  pullBallUpward: boolean;
  spawnMiniBall: boolean;
}

/**
 * Cộng hưởng nguyên tố giữa Loại Bi đang bay và Hệ Chốt vừa chạm.
 */
export function resolveElementalReaction(
  ballKind: BallKind,
  pegElement: ElementKind,
  reactionBonusMult = 1
): ElementalReactionResult | null {
  // 1) Bi Lửa + Chốt Sét (hoặc Bi Sét + Chốt Lửa) => QUÁ TẢI (nổ lan 3 chốt + Burn)
  if (
    (ballKind === 'fire' && pegElement === 'lightning') ||
    (ballKind === 'lightning' && pegElement === 'fire')
  ) {
    return {
      id: 'overload',
      label: 'QUÁ TẢI!',
      color: '#FB923C',
      bonusDamage: Math.round(16 * reactionBonusMult),
      pierceBossArmor: false,
      bonusShield: 0,
      bonusBurn: 2,
      aoePegCount: 3,
      pullBallUpward: false,
      spawnMiniBall: false,
    };
  }

  // 2) Bi Sét + Chốt Khiên => TỪ TRƯỜNG (hút bi nảy ngược lên trên + Giáp)
  if (ballKind === 'lightning' && pegElement === 'shield') {
    return {
      id: 'magnet_pulse',
      label: 'TỪ TRƯỜNG!',
      color: '#38BDF8',
      bonusDamage: Math.round(10 * reactionBonusMult),
      pierceBossArmor: false,
      bonusShield: 5,
      bonusBurn: 0,
      aoePegCount: 0,
      pullBallUpward: true,
      spawnMiniBall: false,
    };
  }

  // 3) Bi Hỏa + Chốt Phân Thân => MƯA SAO BĂNG (tách thêm 1 bi mini + Đốt)
  if (ballKind === 'fire' && pegElement === 'arcane') {
    return {
      id: 'meteor_split',
      label: 'MƯA SAO BĂNG!',
      color: '#F43F5E',
      bonusDamage: Math.round(12 * reactionBonusMult),
      pierceBossArmor: false,
      bonusShield: 0,
      bonusBurn: 2,
      aoePegCount: 0,
      pullBallUpward: false,
      spawnMiniBall: true,
    };
  }

  // 4) Bi Giáp Gai + Chốt Sét => LÔI GIÁP (sét xuyên giáp Boss + 7 Giáp)
  if (ballKind === 'bastion' && pegElement === 'lightning') {
    return {
      id: 'thunder_thorns',
      label: 'LÔI GIÁP!',
      color: '#A78BFA',
      bonusDamage: Math.round(18 * reactionBonusMult),
      pierceBossArmor: true,
      bonusShield: 7,
      bonusBurn: 0,
      aoePegCount: 1,
      pullBallUpward: false,
      spawnMiniBall: false,
    };
  }

  return null;
}

/* =========================
 * 4. BALATRO-STYLE STAKES (BẬC LÒ LUYỆN 1–5) & BOSS BLINDS
 * ========================= */

export type StakeLevel = 1 | 2 | 3 | 4 | 5;

export interface StakeSpec {
  level: StakeLevel;
  name: string;
  badgeColor: string;
  bossHpMult: number;
  bossAtkMult: number;
  extraBombsOnStart: number;
  extraFrozenPegs: number;
  bossBlindEnabled: boolean;
  oreRewardMult: number;
  summary: string;
}

export const BALATRO_STAKES: StakeSpec[] = [
  {
    level: 1,
    name: 'Bậc 1 · Lò Sắt Chuẩn',
    badgeColor: '#94A3B8',
    bossHpMult: 1.0,
    bossAtkMult: 1.0,
    extraBombsOnStart: 0,
    extraFrozenPegs: 0,
    bossBlindEnabled: false,
    oreRewardMult: 1.0,
    summary: 'Chuẩn cân bằng · Boss thả Điểm Yếu & Chốt Bom theo chu kỳ',
  },
  {
    level: 2,
    name: 'Bậc 2 · Than Hồng Áp Lực',
    badgeColor: '#F97316',
    bossHpMult: 1.25,
    bossAtkMult: 1.15,
    extraBombsOnStart: 1,
    extraFrozenPegs: 0,
    bossBlindEnabled: false,
    oreRewardMult: 1.35,
    summary: '+25% Máu & +15% Công địch · Boss mở màn thả sẵn 1 Chốt Bom · Quặng ×1.35',
  },
  {
    level: 3,
    name: 'Bậc 3 · Bão Băng Hầm Sâu',
    badgeColor: '#22D3EE',
    bossHpMult: 1.5,
    bossAtkMult: 1.28,
    extraBombsOnStart: 1,
    extraFrozenPegs: 2,
    bossBlindEnabled: true,
    oreRewardMult: 1.75,
    summary: '+50% Máu địch · Khóa băng 2 chốt & kích hoạt Lời Nguyền Boss · Quặng ×1.75',
  },
  {
    level: 4,
    name: 'Bậc 4 · Huyết Đe Cổ Xưa',
    badgeColor: '#EF4444',
    bossHpMult: 1.85,
    bossAtkMult: 1.42,
    extraBombsOnStart: 2,
    extraFrozenPegs: 2,
    bossBlindEnabled: true,
    oreRewardMult: 2.1,
    summary: '+85% Máu địch · 2 Chốt Bom đầu trận + Lời Nguyền mạnh · Quặng ×2.1',
  },
  {
    level: 5,
    name: 'Bậc 5 · Hắc Lò Tận Thế',
    badgeColor: '#C084FC',
    bossHpMult: 2.25,
    bossAtkMult: 1.58,
    extraBombsOnStart: 2,
    extraFrozenPegs: 3,
    bossBlindEnabled: true,
    oreRewardMult: 2.6,
    summary: 'Cực hạn kiểu Balatro: +125% Máu, Boss giáp dày, 2 Bom + 3 Băng · Quặng ×2.6',
  },
];

export function getStakeSpec(level: number): StakeSpec {
  const clamped = Math.max(1, Math.min(5, Math.round(level))) as StakeLevel;
  return BALATRO_STAKES[clamped - 1];
}

export type BossBlindCurseId =
  | 'none'
  | 'bomb_barrage'
  | 'frost_lock'
  | 'shield_siphon'
  | 'heavy_gravity'
  | 'gold_tax';

export interface BossBlindCurse {
  id: BossBlindCurseId;
  name: string;
  desc: string;
  color: string;
}

export const BOSS_BLIND_CURSES: Record<BossBlindCurseId, BossBlindCurse> = {
  none: {
    id: 'none',
    name: 'Không Lời Nguyền',
    desc: 'Trận chiến chuẩn',
    color: '#94A3B8',
  },
  bomb_barrage: {
    id: 'bomb_barrage',
    name: 'Mưa Bom Đếm Ngược',
    desc: 'Mỗi 2 lượt Boss thả thêm 1 Chốt Bom đỏ xuống bàn!',
    color: '#EF4444',
  },
  frost_lock: {
    id: 'frost_lock',
    name: 'Băng Giá Phong Ấn',
    desc: 'Boss đóng băng 2 chốt ngẫu nhiên mỗi khi tấn công!',
    color: '#38BDF8',
  },
  shield_siphon: {
    id: 'shield_siphon',
    name: 'Hút Giáp Cổ Đại',
    desc: 'Boss tự cộng +18 Khiên mỗi khi ra đòn (hãy phá Điểm Yếu để chặn!).',
    color: '#A78BFA',
  },
  heavy_gravity: {
    id: 'heavy_gravity',
    name: 'Trọng Lực Nghiền Ép',
    desc: 'Trọng lực bàn Pinball nặng hơn +18%, đòi hỏi dùng Cần Gạt chuẩn nhịp!',
    color: '#F59E0B',
  },
  gold_tax: {
    id: 'gold_tax',
    name: 'Thuế Máu Đại Lò',
    desc: 'Boss đánh cướp 4 Vàng mỗi đòn trúng HP trực tiếp (hãy giữ Giáp!).',
    color: '#FACC15',
  },
};

export function pickBossBlindCurse(
  floor: number,
  isBoss: boolean,
  isElite: boolean,
  stakeLevel: StakeLevel
): BossBlindCurse {
  if (!isBoss && !isElite) return BOSS_BLIND_CURSES.none;
  if (stakeLevel < 3 && !isBoss) return BOSS_BLIND_CURSES.none;
  if (isBoss) {
    if (floor === 1) return BOSS_BLIND_CURSES.bomb_barrage;
    if (floor === 2) return BOSS_BLIND_CURSES.frost_lock;
    return BOSS_BLIND_CURSES.shield_siphon;
  }
  // Elite ở Stake >= 3
  return floor === 1
    ? BOSS_BLIND_CURSES.heavy_gravity
    : floor === 2
      ? BOSS_BLIND_CURSES.gold_tax
      : BOSS_BLIND_CURSES.bomb_barrage;
}

/* =========================
 * 5. HERO CLASSES (3 CHỨC NGHIỆP) + ACTIVE ULTIMATE + META FORGE (QUẶNG ĐỎ)
 * ========================= */

export type HeroClassId = 'pyro_smith' | 'storm_engineer' | 'iron_warden';

export interface HeroClassSpec {
  id: HeroClassId;
  name: string;
  title: string;
  accent: string;
  unlockOreCost: number;
  baseHp: number;
  startShield: number;
  startGoldBonus: number;
  extraFlipperCharges: number;
  startingCore?: MutationCoreId;
  ultimateName: string;
  ultimateDesc: string;
}

export const HERO_CLASSES: HeroClassSpec[] = [
  {
    id: 'pyro_smith',
    name: 'Thợ Rèn Bách Hỏa',
    title: 'Cân bằng · Bi Khổng Lồ',
    accent: '#F59E0B',
    unlockOreCost: 0,
    baseHp: 80,
    startShield: 0,
    startGoldBonus: 0,
    extraFlipperCharges: 0,
    ultimateName: 'Đảo Trọng Lực / Bi Khổng Lồ',
    ultimateDesc: 'Hất vút toàn bộ bi đang bay lên đỉnh (+40% lực) & gây 22 DMG Đốt Boss!',
  },
  {
    id: 'storm_engineer',
    name: 'Kỹ Sư Lôi Điện',
    title: 'Lõi Sét Lv1 · +1 Gạt',
    accent: '#22D3EE',
    unlockOreCost: 0,
    baseHp: 72,
    startShield: 4,
    startGoldBonus: 5,
    extraFlipperCharges: 1,
    startingCore: 'storm_core',
    ultimateName: 'Bão Sét Quá Tải',
    ultimateDesc: 'Giật sét 6 chốt ngẫu nhiên, nạp đầy Cần Gạt & giáng 26 DMG xuyên giáp!',
  },
  {
    id: 'iron_warden',
    name: 'Hộ Vệ Thiết Vệ',
    title: '95 HP · Lõi Giáp Gai Lv1',
    accent: '#4ADE80',
    unlockOreCost: 35,
    baseHp: 95,
    startShield: 12,
    startGoldBonus: 0,
    extraFlipperCharges: 0,
    startingCore: 'bastion_core',
    ultimateName: 'Búa Trời Phá Giáp',
    ultimateDesc: 'Xóa sạch Khiên Boss, gỡ hết Bom/Băng trên bàn & nhận ngay +18 Giáp!',
  },
];

export function getHeroClassSpec(id: HeroClassId): HeroClassSpec {
  return HERO_CLASSES.find((h) => h.id === id) ?? HERO_CLASSES[0];
}

export type MetaUpgradeId = 'forge_heart' | 'flipper_coil' | 'gold_pouch' | 'fury_furnace';

export interface MetaUpgradeLevels {
  forge_heart: number;
  flipper_coil: number;
  gold_pouch: number;
  fury_furnace: number;
}

export interface MetaUpgradeSpec {
  id: MetaUpgradeId;
  name: string;
  maxLevel: number;
  baseCost: number;
  costStep: number;
  effectPerLevel: string;
}

export const META_UPGRADES: MetaUpgradeSpec[] = [
  {
    id: 'forge_heart',
    name: 'Tim Lò Bền Bỉ',
    maxLevel: 5,
    baseCost: 12,
    costStep: 10,
    effectPerLevel: '+10 HP tối đa khởi đầu mỗi cấp',
  },
  {
    id: 'flipper_coil',
    name: 'Cần Gạt Quá Tải',
    maxLevel: 3,
    baseCost: 18,
    costStep: 16,
    effectPerLevel: '+1 năng lượng Gạt/lượt & +40 lực hất',
  },
  {
    id: 'gold_pouch',
    name: 'Túi Vàng Thợ Rèn',
    maxLevel: 4,
    baseCost: 14,
    costStep: 12,
    effectPerLevel: '+12 Vàng khởi đầu mỗi lượt chơi',
  },
  {
    id: 'fury_furnace',
    name: 'Lò Tụ Nộ Cổ',
    maxLevel: 3,
    baseCost: 20,
    costStep: 16,
    effectPerLevel: '+22% tốc độ nạp Nộ & +15% DMG Phản Ứng',
  },
];

export function createInitialMetaUpgrades(): MetaUpgradeLevels {
  return {
    forge_heart: 0,
    flipper_coil: 0,
    gold_pouch: 0,
    fury_furnace: 0,
  };
}

export function getMetaUpgradeCost(id: MetaUpgradeId, currentLevel: number): number {
  const spec = META_UPGRADES.find((u) => u.id === id)!;
  return spec.baseCost + currentLevel * spec.costStep;
}

export interface AggregatedMetaBonuses {
  bonusMaxHp: number;
  bonusFlipperCharges: number;
  bonusFlipperImpulse: number;
  bonusStartGold: number;
  ultChargeMult: number;
  reactionDamageMult: number;
}

export function computeMetaBonuses(levels: MetaUpgradeLevels): AggregatedMetaBonuses {
  return {
    bonusMaxHp: (levels.forge_heart || 0) * 10,
    bonusFlipperCharges: levels.flipper_coil || 0,
    bonusFlipperImpulse: (levels.flipper_coil || 0) * 40,
    bonusStartGold: (levels.gold_pouch || 0) * 12,
    ultChargeMult: 1 + (levels.fury_furnace || 0) * 0.22,
    reactionDamageMult: 1 + (levels.fury_furnace || 0) * 0.15,
  };
}

export function computeEncounterOreReward(
  kind: 'monster' | 'elite' | 'boss',
  stakeLevel: StakeLevel
): number {
  const base = kind === 'boss' ? 28 : kind === 'elite' ? 14 : 6;
  const mult = getStakeSpec(stakeLevel).oreRewardMult;
  return Math.round(base * mult);
}
