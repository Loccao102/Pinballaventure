/**
 * PinballLogic — Lõi luật chơi Game 1 (Pinball Đánh Boss) sát với game roguelike thật (kiểu Peglin):
 * - KHỞI ĐẦU ĐÚNG 1 VIÊN BI SẮT + 80 HP + CHỐT CƠ BẢN
 * - MỖI CHỐT BỊ ĐẬP SẼ NỔ RỖNG TRONG LƯỢT BẮN ĐÓ (chống kẹt nảy 25 lần 1-shot Boss!), sang lượt mới tự hồi lại
 * - CÔNG THỨC SÁT THƯƠNG CHẶT CHẼ: 1 lượt bắn 1 Bi Sắt cơ bản gây ~30-55 DMG (cần 4-6 lượt tính toán để hạ Boss Ải 1!)
 * - 10 BOSS ĐỘC ĐÁO với HP 220 -> 2,400, Giáp trừ thẳng từng hit, Khiên Boss, và Nhịp Đếm Ngược Lượt rõ ràng
 * Thuần TypeScript để unit-test bằng node:test và ánh xạ 1-1 sang Unity C#.
 */

import { BossWaveConfig, ElementKind, ItemLevel } from './combatEngine';
import { Vec2 } from './physics2d';
import type { BossSpriteId } from './pixelSprites';

export type BallKind = 'basic' | 'lightning' | 'fire' | 'bastion';

export const INITIAL_BALL_LOADOUT: readonly BallKind[] = ['basic'];
export const INITIAL_PLAYER_HP = 80;
export const MAX_BALL_LOADOUT = 5;

export interface BallTypeSpec {
  kind: BallKind;
  name: string;
  shortLabel: string;
  color: string;
  stroke: string;
  baseBonus: number;
  desc: string;
}

export const BALL_TYPE_SPECS: Record<BallKind, BallTypeSpec> = {
  basic: {
    kind: 'basic',
    name: 'Bi Sắt Cơ Bản',
    shortLabel: 'Sắt',
    color: '#CBD5E1',
    stroke: '#64748B',
    baseBonus: 1.0,
    desc: 'Viên bi khởi đầu duy nhất — ngắm chuẩn để ăn nhiều chốt nhất',
  },
  lightning: {
    kind: 'lightning',
    name: 'Bi Lôi Đột Biến',
    shortLabel: 'Lôi',
    color: '#67E8F9',
    stroke: '#0284C7',
    baseBonus: 1.12,
    desc: 'Phóng tia sét bậc thang giật lan chốt xung quanh',
  },
  fire: {
    kind: 'fire',
    name: 'Bi Hỏa Đột Biến',
    shortLabel: 'Hỏa',
    color: '#FDBA74',
    stroke: '#EA580C',
    baseBonus: 1.15,
    desc: 'Tăng +15% Crit & tích tầng Thiêu Đốt xuyên giáp Boss',
  },
  bastion: {
    kind: 'bastion',
    name: 'Bi Giáp Gai',
    shortLabel: 'Gai',
    color: '#86EFAC',
    stroke: '#16A34A',
    baseBonus: 1.2,
    desc: 'Xuyên 3 giáp Boss & cộng thêm +2 Giáp mỗi chốt đập trúng',
  },
};

export type MutationCoreId = 'storm_core' | 'inferno_core' | 'prism_core' | 'bastion_core';

export interface MutationCoreSpec {
  id: MutationCoreId;
  name: string;
  branchTag: string;
  accent: string;
  element: ElementKind;
  ballKind: BallKind;
  pegConvertCount: number;
  tierDesc: [string, string, string];
}

export const MUTATION_CORES: MutationCoreSpec[] = [
  {
    id: 'storm_core',
    name: 'Lõi Lôi Điện',
    branchTag: 'Đột biến Sét Lan',
    accent: '#22D3EE',
    element: 'lightning',
    ballKind: 'lightning',
    pegConvertCount: 4,
    tierDesc: [
      'Đột biến 4 chốt thành Chốt Sét + tiến hóa Bi Sắt thành Bi Lôi giật lan',
      'Quá Tải: Chốt Sét lan 2 mục tiêu + rèn thêm +1 Bi Lôi vào băng đạn',
      'Bão Sét: Nâng toàn bộ Chốt Sét +1 sao + Nộ kích hoạt sớm ở 7 Combo!',
    ],
  },
  {
    id: 'inferno_core',
    name: 'Lõi Hỏa Diệm',
    branchTag: 'Đột biến Crit & Đốt',
    accent: '#F97316',
    element: 'fire',
    ballKind: 'fire',
    pegConvertCount: 4,
    tierDesc: [
      'Đột biến 4 chốt thành Chốt Hỏa + tiến hóa Bi Sắt thành Bi Hỏa tích Đốt',
      'Lửa Bất Tận: Mỗi cú Crit cộng +2 tầng Đốt + rèn thêm +1 Bi Hỏa',
      'Siêu Tân Tinh: Nâng Chốt Hỏa +1 sao + sát thương Thiêu Đốt x2!',
    ],
  },
  {
    id: 'prism_core',
    name: 'Lõi Phân Thân',
    branchTag: 'Đột biến Nhân Bi',
    accent: '#F5B700',
    element: 'arcane',
    ballKind: 'basic',
    pegConvertCount: 3,
    tierDesc: [
      'Đột biến 3 chốt thành Chốt Nhân Bi (tách đôi giữa không trung) + Lò Xo x1.8',
      'Lò Xo Kép: Hất mỗi bi 2 lần + rèn thêm +1 Bi Sắt vào băng đạn',
      'Mưa Bi Vàng: Tăng giới hạn 6 bi cùng lúc + cổng CRIT thưởng +6 Vàng!',
    ],
  },
  {
    id: 'bastion_core',
    name: 'Lõi Giáp Gai',
    branchTag: 'Đột biến Phản Đòn',
    accent: '#22C55E',
    element: 'shield',
    ballKind: 'bastion',
    pegConvertCount: 4,
    tierDesc: [
      'Đột biến 4 chốt thành Chốt Giáp + tiến hóa Bi Sắt thành Bi Giáp Gai xuyên giáp',
      'Phản Đòn Gai: Đỡ đòn Boss phản ngược 120% sát thương + thêm +1 Bi Gai',
      'Pháo Đài Sắt: Nâng Chốt Giáp +1 sao + hồi ngay +30 HP & +20 Giáp!',
    ],
  },
];

export type CoreLevels = Record<MutationCoreId, number>;

export function createInitialCoreLevels(): CoreLevels {
  return {
    storm_core: 0,
    inferno_core: 0,
    prism_core: 0,
    bastion_core: 0,
  };
}

export interface MutatablePeg {
  id: number;
  element: ElementKind;
  level: ItemLevel;
}

/** Giá Vàng để tự rèn thêm 1 viên bi mới tại Lò Rèn Giữa Ải */
export function getForgeExtraBallCost(currentBallCount: number): number {
  if (currentBallCount <= 1) return 65;
  if (currentBallCount === 2) return 115;
  if (currentBallCount === 3) return 170;
  return 230;
}

/** Khi qua ải mới, Giáp giữ lại 50% để người chơi luôn phải chủ động phòng thủ từng Boss */
export function computeBetweenWaveShieldCarry(currentShield: number): number {
  return Math.max(0, Math.floor(currentShield * 0.5));
}

export interface PinballDamageInput {
  element: ElementKind;
  pegLevel: ItemLevel;
  ballKind: BallKind;
  comboCount: number;
  rngValue: number;
}

export interface PinballDamageResult {
  damage: number;
  isCrit: boolean;
}

/**
 * Công thức sát thương chuẩn roguelike cho Game 1 (chống lạm phát số & chống 1-shot Boss!):
 * - Chốt Sắt Lv1 cơ bản: 4 DMG (Lv2: 7 DMG, Lv3: 11 DMG)
 * - Combo cộng nhẹ +5% mỗi chốt (tối đa +60% ở 12 combo)
 * - Crit nhân 1.5x (tỉ lệ cơ bản 8% với Sắt, 16% với Hỏa, +15% khi dùng Bi Hỏa)
 */
export function computePinballPegDamage(input: PinballDamageInput): PinballDamageResult {
  const baseByElement: Record<ElementKind, number> = {
    steel: 4,
    lightning: 5,
    fire: 5.5,
    arcane: 4.5,
    shield: 2.5,
  };
  const levelMult = input.pegLevel === 1 ? 1.0 : input.pegLevel === 2 ? 1.75 : 2.7;
  const ballSpec = BALL_TYPE_SPECS[input.ballKind];
  const comboSteps = Math.min(12, Math.max(0, input.comboCount - 1));
  const comboMult = 1 + comboSteps * 0.05;

  const baseCrit =
    input.element === 'fire'
      ? 0.16
      : input.element === 'arcane'
        ? 0.14
        : input.element === 'lightning'
          ? 0.11
          : input.element === 'shield'
            ? 0.04
            : 0.08;
  const critChance = Math.min(
    0.65,
    baseCrit + (input.pegLevel - 1) * 0.04 + (input.ballKind === 'fire' ? 0.15 : 0)
  );
  const isCrit = input.rngValue < critChance;
  const critMult = isCrit ? 1.5 : 1.0;

  const raw = baseByElement[input.element] * levelMult * ballSpec.baseBonus * comboMult * critMult;
  return {
    damage: Math.max(1, Math.round(raw)),
    isCrit,
  };
}

/** Sát thương cộng thêm khi bi rơi vào 2 khay công kích bên đáy (giữ ở mức thưởng hợp lý, không vượt quá cả lượt đánh) */
export function computeGateBurstDamage(comboCount: number, prismCoreLevel: number): number {
  const base = 6 + Math.min(12, Math.max(0, comboCount));
  const mult = prismCoreLevel >= 1 ? 1.45 : 1.0;
  return Math.round(base * mult);
}

export function applyMutationCore<T extends MutatablePeg>(
  pegs: T[],
  ballLoadout: BallKind[],
  coreLevels: CoreLevels,
  coreId: MutationCoreId
): {
  nextLevels: CoreLevels;
  nextBalls: BallKind[];
  mutatedPegIds: number[];
  newTier: number;
} {
  const spec = MUTATION_CORES.find((c) => c.id === coreId)!;
  const currentTier = coreLevels[coreId] ?? 0;
  const newTier = Math.min(3, currentTier + 1);
  const nextLevels: CoreLevels = { ...coreLevels, [coreId]: newTier };
  const nextBalls: BallKind[] = [...ballLoadout];
  const mutatedPegIds: number[] = [];

  if (newTier <= 2) {
    const basicPegs = pegs.filter((p) => p.element === 'steel');
    const pool =
      basicPegs.length >= spec.pegConvertCount
        ? basicPegs
        : [...basicPegs, ...pegs.filter((p) => p.element !== spec.element && p.element !== 'steel')];
    const stride = Math.max(1, Math.floor(pool.length / spec.pegConvertCount));
    const picked = new Set<number>();
    for (let i = 0; i < pool.length && picked.size < spec.pegConvertCount; i++) {
      const candidate = pool[(i * stride + newTier) % pool.length];
      if (!picked.has(candidate.id)) {
        picked.add(candidate.id);
        candidate.element = spec.element;
        if (newTier === 2 && candidate.level < 2) {
          candidate.level = 2;
        }
        mutatedPegIds.push(candidate.id);
      }
    }
  } else {
    pegs.forEach((p) => {
      if (p.element === spec.element && p.level < 3) {
        p.level = (p.level + 1) as ItemLevel;
        mutatedPegIds.push(p.id);
      }
    });
  }

  if (newTier === 1) {
    if (spec.ballKind !== 'basic') {
      const basicIdx = nextBalls.indexOf('basic');
      if (basicIdx >= 0) {
        nextBalls[basicIdx] = spec.ballKind;
      } else if (nextBalls.length < MAX_BALL_LOADOUT) {
        nextBalls.push(spec.ballKind);
      }
    }
  } else if (newTier === 2 && nextBalls.length < MAX_BALL_LOADOUT) {
    nextBalls.push(spec.ballKind);
  }

  return { nextLevels, nextBalls, mutatedPegIds, newTier };
}

export type Game1HazardKind =
  | 'stone_block'
  | 'magma_core'
  | 'ice_block'
  | 'web_trap'
  | 'shield_crystal';

export type BossSpecialAbility =
  | 'none'
  | 'fortify_shield'
  | 'shock_drain'
  | 'spawn_web'
  | 'parry_ward'
  | 'magma_drop'
  | 'freeze_pegs'
  | 'steam_overclock'
  | 'dual_phase';

export interface Game1WaveConfig extends BossWaveConfig {
  spriteKey: BossSpriteId;
  tierName: string;
  biomeTint: string;
  turnInterval: number;
  bossShieldGain: number;
  specialAbility: BossSpecialAbility;
  hazardKind: Game1HazardKind | null;
  hazardCount: number;
  enrageThreshold: number;
  mechanicHint: string;
}

export const GAME1_MAX_WAVES = 10;

export const ALL_GAME1_BOSSES: readonly Game1WaveConfig[] = [
  {
    wave: 1,
    archetype: 'iron_golem',
    spriteKey: 'slime',
    tierName: 'Tầng 1 · Hầm Mỏ Sắt',
    name: 'Slime Sắt Thô',
    subtitle: 'Bắt đầu với 1 Bi Sắt · Chốt nổ rỗng sau khi đập',
    maxHp: 220,
    attackDamage: 12,
    armorFlat: 0,
    rewardGold: 32,
    accentColor: '#94A3B8',
    biomeTint: 'rgba(148, 163, 184, 0.06)',
    turnInterval: 2,
    bossShieldGain: 0,
    specialAbility: 'none',
    hazardKind: null,
    hazardCount: 0,
    enrageThreshold: 0,
    mechanicHint: 'Chốt đập trúng sẽ nổ rỗng hết lượt · Ngắm Lò Xo & Chốt Khiên để sống sót!',
  },
  {
    wave: 2,
    archetype: 'storm_warden',
    spriteKey: 'bat',
    tierName: 'Tầng 2 · Hang Dơi Đá',
    name: 'Dơi Đá Hầm Mỏ',
    subtitle: 'Giáp 1 · Thả Khối Đá chặn đường',
    maxHp: 340,
    attackDamage: 15,
    armorFlat: 1,
    rewardGold: 38,
    accentColor: '#A78BFA',
    biomeTint: 'rgba(139, 92, 246, 0.08)',
    turnInterval: 2,
    bossShieldGain: 0,
    specialAbility: 'none',
    hazardKind: 'stone_block',
    hazardCount: 2,
    enrageThreshold: 0,
    mechanicHint: 'Phá Khối Đá (2 chạm) để mở đường và nổ thưởng +8 Vàng',
  },
  {
    wave: 3,
    archetype: 'iron_golem',
    spriteKey: 'golem',
    tierName: 'Tầng 3 · Khoang Đá Cổ',
    name: 'Golem Đá Cổ',
    subtitle: 'Giáp 2 + Tự dựng Khiên Đá 35',
    maxHp: 480,
    attackDamage: 18,
    armorFlat: 2,
    rewardGold: 46,
    accentColor: '#F5B700',
    biomeTint: 'rgba(245, 183, 0, 0.07)',
    turnInterval: 3,
    bossShieldGain: 35,
    specialAbility: 'fortify_shield',
    hazardKind: 'stone_block',
    hazardCount: 3,
    enrageThreshold: 0,
    mechanicHint: 'Giáp 2 chặn chốt Lv1 rất gắt · Hãy nâng Sao chốt hoặc dùng Đốt / Xuyên Giáp!',
  },
  {
    wave: 4,
    archetype: 'storm_warden',
    spriteKey: 'storm',
    tierName: 'Tầng 4 · Đỉnh Sấm Sét',
    name: 'Phù Thủy Lôi Điện',
    subtitle: 'Giật rút 30% Giáp · Cuồng Nộ <45%',
    maxHp: 640,
    attackDamage: 20,
    armorFlat: 2,
    rewardGold: 54,
    accentColor: '#22D3EE',
    biomeTint: 'rgba(34, 211, 238, 0.08)',
    turnInterval: 2,
    bossShieldGain: 0,
    specialAbility: 'shock_drain',
    hazardKind: 'shield_crystal',
    hazardCount: 2,
    enrageThreshold: 0.45,
    mechanicHint: 'Phá Tinh Thể Tím để gây 30 DMG xuyên giáp trực tiếp lên Phù Thủy',
  },
  {
    wave: 5,
    archetype: 'storm_warden',
    spriteKey: 'spider',
    tierName: 'Tầng 5 · Tổ Nhện Tinh Thể',
    name: 'Nhện Tinh Thể',
    subtitle: 'Giăng Tơ làm chậm bi liên tục',
    maxHp: 820,
    attackDamage: 22,
    armorFlat: 2,
    rewardGold: 62,
    accentColor: '#C084FC',
    biomeTint: 'rgba(192, 132, 252, 0.08)',
    turnInterval: 2,
    bossShieldGain: 0,
    specialAbility: 'spawn_web',
    hazardKind: 'web_trap',
    hazardCount: 3,
    enrageThreshold: 0.4,
    mechanicHint: 'Chốt Tơ Nhện cản tốc độ bi nhưng khi đứt sẽ rơi +10 Vàng & +4 Giáp!',
  },
  {
    wave: 6,
    archetype: 'iron_golem',
    spriteKey: 'knight',
    tierName: 'Tầng 6 · Đại Sảnh Sắt Đen',
    name: 'Hiệp Sĩ Sắt Đen',
    subtitle: 'Khiên Phản Đòn 55 + Giáp 3',
    maxHp: 1050,
    attackDamage: 25,
    armorFlat: 3,
    rewardGold: 72,
    accentColor: '#EF4444',
    biomeTint: 'rgba(239, 68, 68, 0.08)',
    turnInterval: 2,
    bossShieldGain: 55,
    specialAbility: 'parry_ward',
    hazardKind: 'shield_crystal',
    hazardCount: 2,
    enrageThreshold: 0.45,
    mechanicHint: 'Phá Tinh Thể Khiên để bẻ gãy lớp Khiên 55 HP của Hiệp Sĩ!',
  },
  {
    wave: 7,
    archetype: 'inferno_wyrm',
    spriteKey: 'dragon',
    tierName: 'Tầng 7 · Hầm Dung Nham',
    name: 'Hỏa Long Hầm Lò',
    subtitle: 'Thả Lõi Dung Nham phát nổ',
    maxHp: 1300,
    attackDamage: 28,
    armorFlat: 3,
    rewardGold: 84,
    accentColor: '#F97316',
    biomeTint: 'rgba(249, 115, 22, 0.09)',
    turnInterval: 2,
    bossShieldGain: 0,
    specialAbility: 'magma_drop',
    hazardKind: 'magma_core',
    hazardCount: 3,
    enrageThreshold: 0.5,
    mechanicHint: 'Phá Chốt Dung Nham (2 chạm) để nổ ngược 45 DMG xuyên giáp vào Rồng!',
  },
  {
    wave: 8,
    archetype: 'storm_warden',
    spriteKey: 'frost_lich',
    tierName: 'Tầng 8 · Hầm Băng Vĩnh Cửu',
    name: 'Ma Vương Băng Giá',
    subtitle: 'Đóng băng chốt + Khiên 65',
    maxHp: 1600,
    attackDamage: 30,
    armorFlat: 4,
    rewardGold: 96,
    accentColor: '#38BDF8',
    biomeTint: 'rgba(56, 189, 248, 0.09)',
    turnInterval: 2,
    bossShieldGain: 65,
    specialAbility: 'freeze_pegs',
    hazardKind: 'ice_block',
    hazardCount: 3,
    enrageThreshold: 0.5,
    mechanicHint: 'Đập vỡ Chốt Băng (2 chạm) kích hoạt Nổ Băng CRIT 40 DMG vào Ma Vương!',
  },
  {
    wave: 9,
    archetype: 'iron_golem',
    spriteKey: 'mech',
    tierName: 'Tầng 9 · Xưởng Hơi Nước',
    name: 'Cỗ Máy Hơi Nước',
    subtitle: 'Tăng áp (+5 DMG mỗi đòn) + Giáp 4',
    maxHp: 1950,
    attackDamage: 28,
    armorFlat: 4,
    rewardGold: 110,
    accentColor: '#F59E0B',
    biomeTint: 'rgba(245, 158, 11, 0.09)',
    turnInterval: 2,
    bossShieldGain: 75,
    specialAbility: 'steam_overclock',
    hazardKind: 'magma_core',
    hazardCount: 3,
    enrageThreshold: 0.5,
    mechanicHint: 'Mỗi chu kỳ Boss tự tăng +5 sát thương · Phải dồn sát thương sớm!',
  },
  {
    wave: 10,
    archetype: 'inferno_wyrm',
    spriteKey: 'forge_god',
    tierName: 'Tầng 10 · Tâm Lò Cổ Đại',
    name: 'Thần Lò Rèn Cổ Đại',
    subtitle: 'Trùm Cuối 2 Pha · Giáp 5 & Khiên 95',
    maxHp: 2400,
    attackDamage: 35,
    armorFlat: 5,
    rewardGold: 200,
    accentColor: '#F5B700',
    biomeTint: 'rgba(245, 183, 0, 0.11)',
    turnInterval: 2,
    bossShieldGain: 95,
    specialAbility: 'dual_phase',
    hazardKind: 'magma_core',
    hazardCount: 3,
    enrageThreshold: 0.5,
    mechanicHint: 'Trùm Cuối 2 Pha: Pha 1 dựng Khiên 95 · Dưới 50% HP hóa Cuồng Nộ!',
  },
];

export function createGame1Wave(wave: number): Game1WaveConfig {
  const idx = Math.max(0, Math.min(ALL_GAME1_BOSSES.length - 1, Math.floor(wave) - 1));
  return ALL_GAME1_BOSSES[idx];
}

export interface BossIntentInfo {
  label: string;
  isDangerNow: boolean;
  effectiveDamage: number;
}

export function computeBossNextIntent(
  boss: Game1WaveConfig,
  turnsUntilAction: number,
  bossEnraged: boolean,
  steamStacks = 0
): BossIntentInfo {
  const effectiveDamage = Math.round(
    (boss.attackDamage + steamStacks * 5) * (bossEnraged ? 1.25 : 1)
  );
  const isDangerNow = turnsUntilAction <= 1;

  let actionDesc = `Đập ${effectiveDamage} DMG`;
  if (boss.specialAbility === 'fortify_shield') {
    actionDesc = `Đập ${effectiveDamage} + ${boss.bossShieldGain} Khiên`;
  } else if (boss.specialAbility === 'parry_ward' || boss.specialAbility === 'dual_phase') {
    actionDesc = bossEnraged
      ? `CUỒNG NỘ ${effectiveDamage} DMG`
      : `Đập ${effectiveDamage} + ${boss.bossShieldGain} Khiên`;
  } else if (boss.specialAbility === 'freeze_pegs') {
    actionDesc = `Băng Giá ${effectiveDamage} + Đông Chốt`;
  } else if (boss.specialAbility === 'magma_drop') {
    actionDesc = `Phun Lửa ${effectiveDamage} + Dung Nham`;
  } else if (boss.specialAbility === 'spawn_web') {
    actionDesc = `Cắn ${effectiveDamage} + Giăng Tơ`;
  } else if (boss.specialAbility === 'steam_overclock') {
    actionDesc = `Tăng Áp ${effectiveDamage} (+5 sau đòn)`;
  }

  return {
    label: isDangerNow ? `SẮP ĐÁNH: ${actionDesc}` : `Sau ${turnsUntilAction} lượt: ${actionDesc}`,
    isDangerNow,
    effectiveDamage,
  };
}

export interface AimPreviewPeg {
  x: number;
  y: number;
  radius: number;
}

export interface AimPreviewResult {
  points: Vec2[];
  hitType: 'none' | 'wall' | 'peg';
}

export function computeAimPreview(
  startX: number,
  startY: number,
  angleRad: number,
  ballRadius: number,
  minX: number,
  maxX: number,
  maxY: number,
  pegs: readonly AimPreviewPeg[],
  maxRayLen = 360,
  bounceLen = 88
): AimPreviewResult {
  const dx = Math.cos(angleRad);
  const dy = Math.sin(angleRad);

  let bestT = maxRayLen;
  let hitType: 'none' | 'wall' | 'peg' = 'none';
  let hitNx = 0;
  let hitNy = 0;

  if (dx < -0.0001) {
    const tLeft = (minX + ballRadius - startX) / dx;
    if (tLeft > 2 && tLeft < bestT) {
      bestT = tLeft;
      hitType = 'wall';
      hitNx = 1;
      hitNy = 0;
    }
  } else if (dx > 0.0001) {
    const tRight = (maxX - ballRadius - startX) / dx;
    if (tRight > 2 && tRight < bestT) {
      bestT = tRight;
      hitType = 'wall';
      hitNx = -1;
      hitNy = 0;
    }
  }
  if (dy > 0.0001) {
    const tBottom = (maxY - ballRadius - startY) / dy;
    if (tBottom > 2 && tBottom < bestT) {
      bestT = tBottom;
      hitType = 'wall';
      hitNx = 0;
      hitNy = -1;
    }
  }

  for (let i = 0; i < pegs.length; i++) {
    const p = pegs[i];
    const r = p.radius + ballRadius;
    const fx = startX - p.x;
    const fy = startY - p.y;
    const b = 2 * (fx * dx + fy * dy);
    const c = fx * fx + fy * fy - r * r;
    const disc = b * b - 4 * c;
    if (disc < 0) continue;
    const t = (-b - Math.sqrt(disc)) / 2;
    if (t > 2 && t < bestT) {
      bestT = t;
      hitType = 'peg';
      const hx = startX + dx * t;
      const hy = startY + dy * t;
      const len = Math.hypot(hx - p.x, hy - p.y) || 1;
      hitNx = (hx - p.x) / len;
      hitNy = (hy - p.y) / len;
    }
  }

  const hitX = startX + dx * bestT;
  const hitY = startY + dy * bestT;
  const points: Vec2[] = [
    { x: startX, y: startY },
    { x: hitX, y: hitY },
  ];

  if (hitType !== 'none') {
    const dot = dx * hitNx + dy * hitNy;
    const rx = dx - 2 * dot * hitNx;
    const ry = dy - 2 * dot * hitNy;
    points.push({
      x: hitX + rx * bounceLen,
      y: hitY + ry * bounceLen,
    });
  }

  return { points, hitType };
}

export interface ChainPegRef {
  id: number;
  x: number;
  y: number;
  level: ItemLevel;
}

export function findChainLightningTargets<T extends ChainPegRef>(
  sourceId: number,
  sourceX: number,
  sourceY: number,
  allPegs: readonly T[],
  maxTargets: number,
  maxRange = 125
): T[] {
  const candidates: Array<{ peg: T; dist: number }> = [];
  for (let i = 0; i < allPegs.length; i++) {
    const p = allPegs[i];
    if (p.id === sourceId) continue;
    const dist = Math.hypot(p.x - sourceX, p.y - sourceY);
    if (dist <= maxRange) {
      candidates.push({ peg: p, dist });
    }
  }
  candidates.sort((a, b) => a.dist - b.dist);
  return candidates.slice(0, Math.max(0, maxTargets)).map((c) => c.peg);
}

export function resolveBurnTick(
  burnStacks: number,
  infernoCoreLevel = 1
): { damage: number; remainingStacks: number } {
  const stacks = Math.max(0, Math.floor(burnStacks));
  if (stacks === 0) return { damage: 0, remainingStacks: 0 };
  const perStack = infernoCoreLevel >= 3 ? 6 : 3;
  const damage = stacks * perStack;
  const remainingStacks = Math.max(0, Math.floor(stacks * 0.65));
  return { damage, remainingStacks };
}

export function resolveThornsDamage(absorbedByShield: number, bastionCoreLevel: number): number {
  if (bastionCoreLevel < 2 || absorbedByShield <= 0) return 0;
  return Math.max(1, Math.round(absorbedByShield * 1.2));
}

export function isFeverActive(comboCount: number, stormCoreLevel: number): boolean {
  const threshold = stormCoreLevel >= 3 ? 7 : 10;
  return comboCount >= threshold;
}
