/**
 * RoguelikeRun — Hệ thống game Roguelike hoàn chỉnh cho Lò Rèn Pinball:
 * - 3 Ô Lưu Trữ độc lập (Save Slots 1, 2, 3) lưu trong localStorage (tự động lưu giữa mọi phòng!)
 * - 3 Tầng Hầm Lò phân nhánh (5 hàng nút mỗi tầng: Quái Thường, Tinh Anh, Sự Kiện Bí Ẩn, Trại Rèn, Thương Nhân, Boss Tầng)
 * - Phân tách rõ Quái Thường / Quái Tinh Anh / Boss Tầng / Trùm Cuối với thông số & Cơ Chế Sân Đấu riêng!
 * Thuần TypeScript — unit-test bằng node:test và ánh xạ 1-1 sang Unity ScriptableObject + SaveSystem.
 */

import { ElementKind, ItemLevel } from './combatEngine';
import {
  applyMutationCore,
  BallKind,
  CoreLevels,
  createInitialCoreLevels,
  Game1HazardKind,
  Game1WaveConfig,
  INITIAL_BALL_LOADOUT,
  INITIAL_PLAYER_HP,
  BossSpecialAbility,
} from './pinballLogic';
import {
  buildFramePegPositions,
  EquipmentId,
  PinballFrameId,
} from './pinballExpansion';
import { describeArenaMechanicForSprite } from './arenaMechanics';
import {
  computeMetaBonuses,
  createInitialMetaUpgrades,
  getHeroClassSpec,
  getMetaUpgradeCost,
  getStakeSpec,
  HERO_CLASSES,
  HeroClassId,
  META_UPGRADES,
  MetaUpgradeId,
  MetaUpgradeLevels,
  StakeLevel,
} from './combatDepth';
import type { BossSpriteId } from './pixelSprites';

export type SaveSlotId = 1 | 2 | 3;

export type MapNodeKind = 'monster' | 'elite' | 'forge_camp' | 'shop' | 'event' | 'boss';

export interface SavedPegSnapshot {
  id: number;
  element: ElementKind;
  level: ItemLevel;
  bonus: 'none' | 'gold' | 'heal';
}

export interface DungeonMapNode {
  id: string;
  floor: number;
  row: number; // 0 (Đầu tầng) -> 4 (Boss Tầng)
  col: number; // 0..2
  kind: MapNodeKind;
  label: string;
  encounterId?: string;
  eventId?: string;
  nextIds: string[];
}

export interface FloorSpec {
  floor: 1 | 2 | 3;
  name: string;
  subtitle: string;
  accent: string;
  arenaAssetKey: 'arenaForge' | 'arenaStorm' | 'arenaMagma';
  bossEncounterId: string;
}

export const ROGUELIKE_FLOORS: readonly FloorSpec[] = [
  {
    floor: 1,
    name: 'Tầng 1 · Hầm Mỏ Sắt Tắt Lửa',
    subtitle: 'Quái hang sắt · Golem Đá Cổ giữ cổng',
    accent: '#F5B700',
    arenaAssetKey: 'arenaForge',
    bossEncounterId: 'f1_boss_golem',
  },
  {
    floor: 2,
    name: 'Tầng 2 · Hành Lang Sấm & Tơ',
    subtitle: 'Tinh thể lôi điện & Tổ nhện · Phù Thủy Lôi Điện',
    accent: '#22D3EE',
    arenaAssetKey: 'arenaStorm',
    bossEncounterId: 'f2_boss_storm',
  },
  {
    floor: 3,
    name: 'Tầng 3 · Trái Tim Đại Lò Rèn',
    subtitle: 'Hỏa Long, Cỗ Máy Hơi Nước & Thần Lò Rèn Cổ Đại',
    accent: '#F97316',
    arenaAssetKey: 'arenaMagma',
    bossEncounterId: 'f3_boss_forge_god',
  },
];

export interface RoguelikeEncounter extends Game1WaveConfig {
  encounterId: string;
  floor: 1 | 2 | 3;
  tier: 'monster' | 'elite' | 'boss';
  arenaBadge: string;
  arenaHint: string;
}

function makeEncounter(
  encounterId: string,
  floor: 1 | 2 | 3,
  tier: 'monster' | 'elite' | 'boss',
  waveIndex: number,
  spriteKey: BossSpriteId,
  name: string,
  subtitle: string,
  maxHp: number,
  attackDamage: number,
  armorFlat: number,
  rewardGold: number,
  accentColor: string,
  turnInterval: number,
  bossShieldGain: number,
  specialAbility: BossSpecialAbility,
  hazardKind: Game1HazardKind | null,
  hazardCount: number,
  enrageThreshold: number,
  mechanicHint: string
): RoguelikeEncounter {
  const arena = describeArenaMechanicForSprite(spriteKey, tier);
  const tierLabel =
    tier === 'boss'
      ? `BOSS TẦNG ${floor}`
      : tier === 'elite'
        ? `TINH ANH · TẦNG ${floor}`
        : `QUÁI THƯỜNG · TẦNG ${floor}`;
  return {
    encounterId,
    floor,
    tier,
    wave: waveIndex,
    archetype:
      spriteKey === 'dragon' || spriteKey === 'forge_god'
        ? 'inferno_wyrm'
        : spriteKey === 'storm' || spriteKey === 'spider' || spriteKey === 'frost_lich' || spriteKey === 'bat'
          ? 'storm_warden'
          : 'iron_golem',
    spriteKey,
    tierName: tierLabel,
    name,
    subtitle,
    maxHp,
    attackDamage,
    armorFlat,
    rewardGold,
    accentColor,
    biomeTint: `${accentColor}14`,
    turnInterval,
    bossShieldGain,
    specialAbility,
    hazardKind,
    hazardCount,
    enrageThreshold,
    mechanicHint,
    arenaBadge: arena.badgeTitle,
    arenaHint: arena.shortHint,
  };
}

export const ROGUELIKE_ENCOUNTERS: Record<string, RoguelikeEncounter> = {
  // ===== TẦNG 1: HẦM MỎ SẮT TẮT LỬA =====
  f1_m_slime: makeEncounter(
    'f1_m_slime',
    1,
    'monster',
    1,
    'slime',
    'Slime Sắt Thô',
    'Quái hang mỏ · Khởi đầu nhịp nảy',
    155,
    10,
    0,
    24,
    '#94A3B8',
    2,
    0,
    'none',
    null,
    0,
    0,
    'Chạm 2 Nấm Pinball trên bàn để bật siêu tốc +6 DMG & +2 Giáp!'
  ),
  f1_m_bat: makeEncounter(
    'f1_m_bat',
    1,
    'monster',
    2,
    'bat',
    'Dơi Hang Đá',
    'Quái bay · Quạt gió ngang giữa bàn',
    190,
    12,
    1,
    28,
    '#A78BFA',
    2,
    0,
    'none',
    'stone_block',
    2,
    0,
    'Ngắm ngược chiều Luồng Gió Hang Đá để ăn Chốt Vàng & phá Khối Đá!'
  ),
  f1_e_knight: makeEncounter(
    'f1_e_knight',
    1,
    'elite',
    3,
    'knight',
    'Vệ Binh Sắt Gỉ',
    'Quái Tinh Anh · Khiên tuần tra di động',
    290,
    15,
    2,
    46,
    '#EF4444',
    2,
    25,
    'fortify_shield',
    'stone_block',
    2,
    0,
    'Phá Khiên Tuần Tra (3 chạm) để tước 25 Khiên + nhận thưởng Lõi Đột Biến!'
  ),
  f1_boss_golem: makeEncounter(
    'f1_boss_golem',
    1,
    'boss',
    3,
    'golem',
    'Golem Đá Cổ',
    'Boss Tầng 1 · Thanh Chắn Đá + 2 Nấm Pinball + Bom Đá',
    520,
    20,
    3,
    70,
    '#F5B700',
    3,
    45,
    'fortify_shield',
    'stone_block',
    3,
    0.42,
    'Đập vỡ Thanh Chắn Đá & phá Điểm Yếu khi Boss tụ lực để làm choáng!'
  ),

  // ===== TẦNG 2: HÀNH LANG SẤM & TƠ =====
  f2_m_spider: makeEncounter(
    'f2_m_spider',
    2,
    'monster',
    5,
    'spider',
    'Nhện Thợ Săn',
    'Quái Hư Không · Vòng Xoáy hút bi',
    360,
    18,
    2,
    38,
    '#C084FC',
    2,
    0,
    'spawn_web',
    'web_trap',
    2,
    0,
    'Tận dụng Vòng Xoáy Tâm để bẻ cong quỹ đạo bi chém đứt Tơ Nhện!'
  ),
  f2_m_frost: makeEncounter(
    'f2_m_frost',
    2,
    'monster',
    6,
    'frost_lich',
    'Pháp Sư Hàn Tinh',
    'Quái Băng · Gió Tuyết & Cổng Dịch Chuyển',
    410,
    19,
    2,
    42,
    '#38BDF8',
    2,
    25,
    'freeze_pegs',
    'ice_block',
    2,
    0,
    'Bắn qua Cổng Dịch Chuyển để vòng qua Khối Băng và kích Nổ Băng 40 CRIT!'
  ),
  f2_e_spider: makeEncounter(
    'f2_e_spider',
    2,
    'elite',
    6,
    'spider',
    'Nhện Chúa Tinh Thể',
    'Tinh Anh · Vòng Xoáy + Cổng Dịch Chuyển',
    560,
    21,
    2,
    64,
    '#C084FC',
    2,
    30,
    'spawn_web',
    'web_trap',
    3,
    0.45,
    'Cả Xoáy Trọng Lực lẫn Cổng Dịch Chuyển đều mở — tạo vòng lặp Combo vô tận!'
  ),
  f2_boss_storm: makeEncounter(
    'f2_boss_storm',
    2,
    'boss',
    7,
    'storm',
    'Phù Thủy Lôi Điện',
    'Boss Tầng 2 · Cổng Dịch Chuyển + Khóa Băng + Rút Giáp',
    920,
    26,
    4,
    98,
    '#22D3EE',
    2,
    55,
    'shock_drain',
    'shield_crystal',
    2,
    0.45,
    'Ngắm thẳng Cổng Dưới để bi dịch chuyển lên đỉnh phá Điểm Yếu & giật sét!'
  ),

  // ===== TẦNG 3: TRÁI TIM ĐẠI LÒ RÈN =====
  f3_m_knight: makeEncounter(
    'f3_m_knight',
    3,
    'monster',
    8,
    'knight',
    'Hiệp Sĩ Sắt Đen',
    'Vệ binh Hắc Thiết · Khiên Tuần Tra tốc độ cao',
    680,
    24,
    3,
    54,
    '#EF4444',
    2,
    45,
    'parry_ward',
    'shield_crystal',
    2,
    0.4,
    'Phá Khiên Sắt di động (3 chạm) kết hợp Tinh Thể Tím để xuyên giáp 3!'
  ),
  f3_m_dragon: makeEncounter(
    'f3_m_dragon',
    3,
    'monster',
    8,
    'dragon',
    'Hỏa Long Canh Lò',
    'Long Tộc · 2 Cột Dung Nham cường hóa bi',
    790,
    26,
    3,
    62,
    '#F97316',
    2,
    0,
    'magma_drop',
    'magma_core',
    3,
    0.45,
    'Cho bi lướt qua Cột Dung Nham để hóa Bi Hỏa +50% DMG & phá Lõi Nổ 45 DMG!'
  ),
  f3_e_mech: makeEncounter(
    'f3_e_mech',
    3,
    'elite',
    9,
    'mech',
    'Cỗ Máy Hơi Nước',
    'Tinh Anh · Tua-Bin Xoáy + Nấm Tăng Áp',
    1020,
    26,
    4,
    88,
    '#F59E0B',
    2,
    60,
    'steam_overclock',
    'magma_core',
    3,
    0.5,
    'Mỗi chu kỳ tăng +5 DMG — tận dụng Tua-Bin Xoáy dồn sát thương sớm!'
  ),
  f3_boss_forge_god: makeEncounter(
    'f3_boss_forge_god',
    3,
    'boss',
    10,
    'forge_god',
    'Thần Lò Rèn Cổ Đại',
    'TRÙM CUỐI · 3 Cơ Chế Sân Đấu + 2 Pha Cuồng Nộ + Hút Giáp',
    1820,
    36,
    5,
    190,
    '#F5B700',
    2,
    95,
    'dual_phase',
    'magma_core',
    3,
    0.5,
    'Thanh Chắn + Cổng Dịch Chuyển + Dung Nham cùng kích hoạt — phá Điểm Yếu để sinh tồn!'
  ),
};

/**
 * Nhân sức mạnh Quái & Boss theo Bậc Lò Luyện (Balatro Stakes 1–5)
 * và số lần đã phá đảo (mỗi lần thắng cũ +6% HP tối đa +30% cho cảm giác leo hạng!).
 */
export function scaleEncounterForStake(
  base: RoguelikeEncounter,
  stakeLevel: StakeLevel,
  previousClears = 0
): RoguelikeEncounter {
  const stake = getStakeSpec(stakeLevel);
  const clearBonus = 1 + Math.min(5, Math.max(0, previousClears)) * 0.06;
  const hpMult = stake.bossHpMult * (base.tier === 'boss' || base.tier === 'elite' ? clearBonus : 1);
  const atkMult = stake.bossAtkMult;
  return {
    ...base,
    maxHp: Math.round(base.maxHp * hpMult),
    attackDamage: Math.round(base.attackDamage * atkMult),
    armorFlat: base.armorFlat + (stakeLevel >= 4 && base.tier !== 'monster' ? 1 : 0),
    bossShieldGain: Math.round(base.bossShieldGain * (1 + (stakeLevel - 1) * 0.15)),
  };
}

export interface MysteryEventChoice {
  id: string;
  label: string;
  outcomeHint: string;
  effectKind: 'trade_hp_for_gold' | 'heal_safe' | 'upgrade_random_pegs' | 'gain_shield_and_gold';
}

export interface MysteryEventSpec {
  id: string;
  title: string;
  speaker: string;
  narrative: string;
  choices: readonly MysteryEventChoice[];
}

export const MYSTERY_EVENTS: readonly MysteryEventSpec[] = [
  {
    id: 'ancient_anvil',
    title: 'Đe Cổ Phát Sáng',
    speaker: 'Thợ Rèn Già Bách Hỏa',
    narrative:
      'Giữa ngã ba hầm tối có một chiếc đe khắc cổ ngữ vẫn còn đỏ rực. Ngươi có thể nhỏ chút huyết lực để rèn gấp 2 chốt lên sao, hoặc nhặt mạt vàng rơi quanh chân đe.',
    choices: [
      {
        id: 'blood_forge',
        label: 'Hiến 10 HP · Nâng +1 Sao cho 3 Chốt ngẫu nhiên',
        outcomeHint: '-10 HP · +3 Chốt nâng cấp sức mạnh vĩnh viễn',
        effectKind: 'upgrade_random_pegs',
      },
      {
        id: 'collect_sparks',
        label: 'Thu nhặt quặng vàng quanh đe (+28 Vàng & +10 Giáp)',
        outcomeHint: 'An toàn · Nhận ngay 28 Vàng và 10 Giáp vào trận sau',
        effectKind: 'gain_shield_and_gold',
      },
    ],
  },
  {
    id: 'mineral_spring',
    title: 'Suối Khoáng Nóng Hầm Lò',
    speaker: 'Thợ Rèn Già Bách Hỏa',
    narrative:
      'Dòng suối khoáng nóng chảy qua lớp đá thạch anh tỏa hơi ấm dịu nhẹ. Một bình nước khoáng giúp hồi phục vết thương, hoặc ngươi có thể lặn xuống đáy tìm rương vàng cổ.',
    choices: [
      {
        id: 'drink_spring',
        label: 'Nghỉ ngơi uống suối khoáng (Hồi +28 HP)',
        outcomeHint: 'Hồi ngay 28 Sinh lực an toàn',
        effectKind: 'heal_safe',
      },
      {
        id: 'dive_chest',
        label: 'Lặn đáy suối cạy rương cổ (-12 HP · Nhận +48 Vàng)',
        outcomeHint: 'Rủi ro nhẹ · Đủ vàng mua Cổ Vật hoặc mở Khung Pinball mới',
        effectKind: 'trade_hp_for_gold',
      },
    ],
  },
];

export function getMysteryEvent(eventId?: string): MysteryEventSpec {
  return MYSTERY_EVENTS.find((e) => e.id === eventId) ?? MYSTERY_EVENTS[0];
}

export interface ActiveRunSave {
  floor: 1 | 2 | 3;
  seed: number;
  heroId: HeroClassId;
  stakeLevel: StakeLevel;
  ultCharge: number; // 0..100
  oreEarnedThisRun: number;
  mapNodes: DungeonMapNode[];
  clearedNodeIds: string[];
  activeNodeId: string | null;
  playerHp: number;
  playerMaxHp: number;
  playerShield: number;
  gold: number;
  score: number;
  ballLoadout: BallKind[];
  coreLevels: CoreLevels;
  ownedEquipment: EquipmentId[];
  activeFrameId: PinballFrameId;
  pegs: SavedPegSnapshot[];
  encountersCleared: number;
  updatedAt: number;
}

export interface SaveSlotRecord {
  slotId: SaveSlotId;
  profileName: string;
  createdAt: number;
  lastPlayedAt: number;
  runsPlayed: number;
  clears: number;
  bestScore: number;
  highestFloor: number;
  highestStakeUnlocked: StakeLevel;
  metaOre: number;
  metaUpgrades: MetaUpgradeLevels;
  unlockedHeroes: HeroClassId[];
  unlockedFrames: PinballFrameId[];
  activeRun: ActiveRunSave | null;
}

const SAVE_SLOTS_KEY = 'loren_roguelike_saves_v2';

export function createEmptySlot(slotId: SaveSlotId): SaveSlotRecord {
  return {
    slotId,
    profileName: `Hồ Sơ Thợ Rèn #${slotId}`,
    createdAt: 0,
    lastPlayedAt: 0,
    runsPlayed: 0,
    clears: 0,
    bestScore: 0,
    highestFloor: 0,
    highestStakeUnlocked: 1,
    metaOre: 0,
    metaUpgrades: createInitialMetaUpgrades(),
    unlockedHeroes: ['pyro_smith', 'storm_engineer'],
    unlockedFrames: ['classic_forge', 'diamond_funnel'],
    activeRun: null,
  };
}

/** Sinh bản đồ phân nhánh 5 hàng (DAG) chuẩn Roguelike cho từng Tầng (1, 2, 3) */
export function generateFloorMap(floor: 1 | 2 | 3, seed: number): DungeonMapNode[] {
  const m1 = floor === 1 ? 'f1_m_slime' : floor === 2 ? 'f2_m_spider' : 'f3_m_knight';
  const m2 = floor === 1 ? 'f1_m_bat' : floor === 2 ? 'f2_m_frost' : 'f3_m_dragon';
  const eliteId = floor === 1 ? 'f1_e_knight' : floor === 2 ? 'f2_e_spider' : 'f3_e_mech';
  const bossId =
    floor === 1 ? 'f1_boss_golem' : floor === 2 ? 'f2_boss_storm' : 'f3_boss_forge_god';
  const ev1 = seed % 2 === 0 ? 'ancient_anvil' : 'mineral_spring';
  const ev2 = seed % 2 === 0 ? 'mineral_spring' : 'ancient_anvil';

  const prefix = `f${floor}`;
  return [
    // Row 0: Cửa vào tầng (2 nhánh đầu chọn quái)
    {
      id: `${prefix}_r0_0`,
      floor,
      row: 0,
      col: 0,
      kind: 'monster',
      label: ROGUELIKE_ENCOUNTERS[m1].name,
      encounterId: m1,
      nextIds: [`${prefix}_r1_0`, `${prefix}_r1_1`],
    },
    {
      id: `${prefix}_r0_1`,
      floor,
      row: 0,
      col: 2,
      kind: 'monster',
      label: ROGUELIKE_ENCOUNTERS[m2].name,
      encounterId: m2,
      nextIds: [`${prefix}_r1_1`, `${prefix}_r1_2`],
    },

    // Row 1: Phân nhánh Sự Kiện / Quái / Xưởng Thương Nhân
    {
      id: `${prefix}_r1_0`,
      floor,
      row: 1,
      col: 0,
      kind: 'event',
      label: 'Sự Kiện Bí Ẩn',
      eventId: ev1,
      nextIds: [`${prefix}_r2_0`, `${prefix}_r2_1`],
    },
    {
      id: `${prefix}_r1_1`,
      floor,
      row: 1,
      col: 1,
      kind: 'monster',
      label: ROGUELIKE_ENCOUNTERS[m2].name,
      encounterId: m2,
      nextIds: [`${prefix}_r2_0`, `${prefix}_r2_1`, `${prefix}_r2_2`],
    },
    {
      id: `${prefix}_r1_2`,
      floor,
      row: 1,
      col: 2,
      kind: 'shop',
      label: 'Xưởng Cổ Vật',
      nextIds: [`${prefix}_r2_1`, `${prefix}_r2_2`],
    },

    // Row 2: Tầng giữa — Tinh Anh (rơi Lõi + Vàng cao) vs Quái vs Trại Rèn
    {
      id: `${prefix}_r2_0`,
      floor,
      row: 2,
      col: 0,
      kind: 'elite',
      label: `Tinh Anh: ${ROGUELIKE_ENCOUNTERS[eliteId].name}`,
      encounterId: eliteId,
      nextIds: [`${prefix}_r3_0`],
    },
    {
      id: `${prefix}_r2_1`,
      floor,
      row: 2,
      col: 1,
      kind: 'forge_camp',
      label: 'Trại Lò Rèn',
      nextIds: [`${prefix}_r3_0`, `${prefix}_r3_1`],
    },
    {
      id: `${prefix}_r2_2`,
      floor,
      row: 2,
      col: 2,
      kind: 'event',
      label: 'Phòng Bí Ẩn',
      eventId: ev2,
      nextIds: [`${prefix}_r3_1`],
    },

    // Row 3: Trạm chuẩn bị cuối trước Boss Tầng
    {
      id: `${prefix}_r3_0`,
      floor,
      row: 3,
      col: 0,
      kind: 'forge_camp',
      label: 'Lò Rèn Trước Boss',
      nextIds: [`${prefix}_r4_boss`],
    },
    {
      id: `${prefix}_r3_1`,
      floor,
      row: 3,
      col: 2,
      kind: 'shop',
      label: 'Thương Nhân Hầm Lò',
      nextIds: [`${prefix}_r4_boss`],
    },

    // Row 4: BOSS TẦNG
    {
      id: `${prefix}_r4_boss`,
      floor,
      row: 4,
      col: 1,
      kind: 'boss',
      label: `BOSS: ${ROGUELIKE_ENCOUNTERS[bossId].name}`,
      encounterId: bossId,
      nextIds: [],
    },
  ];
}

/** Xác định danh sách các nút người chơi được phép đi tiếp trên Bản Đồ Tầng */
export function getAvailableNodeIds(
  mapNodes: readonly DungeonMapNode[],
  clearedNodeIds: readonly string[]
): string[] {
  if (clearedNodeIds.length === 0) {
    return mapNodes.filter((n) => n.row === 0).map((n) => n.id);
  }
  const lastClearedId = clearedNodeIds[clearedNodeIds.length - 1];
  const lastNode = mapNodes.find((n) => n.id === lastClearedId);
  if (!lastNode) {
    return mapNodes.filter((n) => n.row === 0).map((n) => n.id);
  }
  return lastNode.nextIds.filter((id) => !clearedNodeIds.includes(id));
}

export function createInitialPegSnapshots(frameId: PinballFrameId): SavedPegSnapshot[] {
  return buildFramePegPositions(frameId).map((slot, idx) => ({
    id: idx + 1,
    element: slot.defaultElement,
    level: 1,
    bonus: slot.defaultBonus,
  }));
}

export function createNewActiveRun(
  frameId: PinballFrameId = 'classic_forge',
  seed = Date.now(),
  heroId: HeroClassId = 'pyro_smith',
  stakeLevel: StakeLevel = 1,
  metaUpgrades: MetaUpgradeLevels = createInitialMetaUpgrades()
): ActiveRunSave {
  const hero = getHeroClassSpec(heroId);
  const meta = computeMetaBonuses(metaUpgrades);
  const maxHp = (hero.baseHp || INITIAL_PLAYER_HP) + meta.bonusMaxHp;
  let coreLevels = createInitialCoreLevels();
  let ballLoadout: BallKind[] = [...INITIAL_BALL_LOADOUT];
  const pegs = createInitialPegSnapshots(frameId);
  if (hero.startingCore) {
    const mutated = applyMutationCore(pegs, ballLoadout, coreLevels, hero.startingCore);
    coreLevels = mutated.nextLevels;
    ballLoadout = mutated.nextBalls;
  }

  return {
    floor: 1,
    seed,
    heroId,
    stakeLevel,
    ultCharge: 0,
    oreEarnedThisRun: 0,
    mapNodes: generateFloorMap(1, seed),
    clearedNodeIds: [],
    activeNodeId: null,
    playerHp: maxHp,
    playerMaxHp: maxHp,
    playerShield: hero.startShield,
    gold: 30 + hero.startGoldBonus + meta.bonusStartGold,
    score: 0,
    ballLoadout,
    coreLevels,
    ownedEquipment: [],
    activeFrameId: frameId,
    pegs,
    encountersCleared: 0,
    updatedAt: Date.now(),
  };
}

/** Chuyển sang tầng tiếp theo (Tầng 1 → 2 → 3) sau khi hạ Boss Tầng */
export function advanceRunToNextFloor(run: ActiveRunSave): ActiveRunSave {
  const nextFloor = Math.min(3, run.floor + 1) as 1 | 2 | 3;
  const nextSeed = run.seed + nextFloor * 131;
  return {
    ...run,
    floor: nextFloor,
    seed: nextSeed,
    mapNodes: generateFloorMap(nextFloor, nextSeed),
    clearedNodeIds: [],
    activeNodeId: null,
    playerHp: Math.min(run.playerMaxHp, run.playerHp + 24),
    playerShield: Math.floor(run.playerShield * 0.5),
    updatedAt: Date.now(),
  };
}

// =========================================================================
// LƯU TRỮ 3 Ô SAVE TRONG LOCALSTORAGE
// =========================================================================

export function loadAllSaveSlots(): Record<SaveSlotId, SaveSlotRecord> {
  const defaults: Record<SaveSlotId, SaveSlotRecord> = {
    1: createEmptySlot(1),
    2: createEmptySlot(2),
    3: createEmptySlot(3),
  };
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return defaults;
    }
    const raw = window.localStorage.getItem(SAVE_SLOTS_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<Record<string, SaveSlotRecord>>;
    ([1, 2, 3] as SaveSlotId[]).forEach((id) => {
      const saved = parsed[String(id)];
      if (saved) {
        const frames: PinballFrameId[] = Array.isArray(saved.unlockedFrames)
          ? Array.from(
              new Set<PinballFrameId>([
                'classic_forge',
                'diamond_funnel',
                ...saved.unlockedFrames,
              ])
            )
          : ['classic_forge', 'diamond_funnel'];
        const heroes: HeroClassId[] = Array.isArray(saved.unlockedHeroes)
          ? Array.from(
              new Set<HeroClassId>(['pyro_smith', 'storm_engineer', ...saved.unlockedHeroes])
            )
          : ['pyro_smith', 'storm_engineer'];
        const normalizedRun: ActiveRunSave | null = saved.activeRun
          ? {
              ...saved.activeRun,
              heroId: saved.activeRun.heroId ?? 'pyro_smith',
              stakeLevel: (saved.activeRun.stakeLevel ?? 1) as StakeLevel,
              ultCharge: saved.activeRun.ultCharge ?? 0,
              oreEarnedThisRun: saved.activeRun.oreEarnedThisRun ?? 0,
            }
          : null;
        defaults[id] = {
          ...createEmptySlot(id),
          ...saved,
          slotId: id,
          highestStakeUnlocked: Math.max(
            1,
            Math.min(5, saved.highestStakeUnlocked ?? 1)
          ) as StakeLevel,
          metaOre: saved.metaOre ?? 0,
          metaUpgrades: {
            ...createInitialMetaUpgrades(),
            ...(saved.metaUpgrades ?? {}),
          },
          unlockedHeroes: heroes,
          unlockedFrames: frames,
          activeRun: normalizedRun,
        };
      }
    });
  } catch {
    return defaults;
  }
  return defaults;
}

export function persistAllSaveSlots(slots: Record<SaveSlotId, SaveSlotRecord>): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(SAVE_SLOTS_KEY, JSON.stringify(slots));
    }
  } catch {
    // Ignore private-mode quota limits
  }
}

export function startNewRunInSlot(
  slotId: SaveSlotId,
  profileName: string,
  startingFrame: PinballFrameId,
  heroId: HeroClassId = 'pyro_smith',
  stakeLevel: StakeLevel = 1
): SaveSlotRecord {
  const slots = loadAllSaveSlots();
  const prev = slots[slotId];
  const now = Date.now();
  const clampedStake = Math.max(1, Math.min(prev.highestStakeUnlocked, stakeLevel)) as StakeLevel;
  const nextRun = createNewActiveRun(
    startingFrame,
    now,
    heroId,
    clampedStake,
    prev.metaUpgrades
  );
  const updated: SaveSlotRecord = {
    ...prev,
    slotId,
    profileName: profileName.trim() || `Hồ Sơ Thợ Rèn #${slotId}`,
    createdAt: prev.createdAt || now,
    lastPlayedAt: now,
    runsPlayed: prev.runsPlayed + 1,
    highestFloor: Math.max(prev.highestFloor, 1),
    unlockedFrames: Array.from(new Set<PinballFrameId>([...prev.unlockedFrames, startingFrame])),
    activeRun: nextRun,
  };
  slots[slotId] = updated;
  persistAllSaveSlots(slots);
  return updated;
}

export function saveActiveRunInSlot(
  slotId: SaveSlotId,
  run: ActiveRunSave,
  unlockedFrames?: PinballFrameId[],
  bonusOreAward = 0
): SaveSlotRecord {
  const slots = loadAllSaveSlots();
  const prev = slots[slotId];
  const updated: SaveSlotRecord = {
    ...prev,
    lastPlayedAt: Date.now(),
    bestScore: Math.max(prev.bestScore, Math.round(run.score)),
    highestFloor: Math.max(prev.highestFloor, run.floor),
    metaOre: prev.metaOre + Math.max(0, Math.round(bonusOreAward)),
    unlockedFrames: unlockedFrames
      ? Array.from(new Set<PinballFrameId>([...prev.unlockedFrames, ...unlockedFrames]))
      : prev.unlockedFrames,
    activeRun: {
      ...run,
      oreEarnedThisRun: run.oreEarnedThisRun + Math.max(0, Math.round(bonusOreAward)),
      updatedAt: Date.now(),
    },
  };
  slots[slotId] = updated;
  persistAllSaveSlots(slots);
  return updated;
}

export function buyMetaUpgradeInSlot(
  slotId: SaveSlotId,
  upgradeId: MetaUpgradeId
): { ok: boolean; slot: SaveSlotRecord } {
  const slots = loadAllSaveSlots();
  const prev = slots[slotId];
  const spec = META_UPGRADES.find((u) => u.id === upgradeId);
  if (!spec) return { ok: false, slot: prev };
  const curLv = prev.metaUpgrades[upgradeId] ?? 0;
  if (curLv >= spec.maxLevel) return { ok: false, slot: prev };
  const cost = getMetaUpgradeCost(upgradeId, curLv);
  if (prev.metaOre < cost) return { ok: false, slot: prev };
  const updated: SaveSlotRecord = {
    ...prev,
    metaOre: prev.metaOre - cost,
    metaUpgrades: {
      ...prev.metaUpgrades,
      [upgradeId]: curLv + 1,
    },
    lastPlayedAt: Date.now(),
  };
  slots[slotId] = updated;
  persistAllSaveSlots(slots);
  return { ok: true, slot: updated };
}

export function unlockHeroInSlot(
  slotId: SaveSlotId,
  heroId: HeroClassId
): { ok: boolean; slot: SaveSlotRecord } {
  const slots = loadAllSaveSlots();
  const prev = slots[slotId];
  if (prev.unlockedHeroes.includes(heroId)) return { ok: true, slot: prev };
  const spec = HERO_CLASSES.find((h) => h.id === heroId);
  if (!spec || prev.metaOre < spec.unlockOreCost) return { ok: false, slot: prev };
  const updated: SaveSlotRecord = {
    ...prev,
    metaOre: prev.metaOre - spec.unlockOreCost,
    unlockedHeroes: [...prev.unlockedHeroes, heroId],
    lastPlayedAt: Date.now(),
  };
  slots[slotId] = updated;
  persistAllSaveSlots(slots);
  return { ok: true, slot: updated };
}

export function finishRunInSlot(
  slotId: SaveSlotId,
  finalScore: number,
  floorReached: number,
  victory: boolean
): SaveSlotRecord {
  const slots = loadAllSaveSlots();
  const prev = slots[slotId];
  const runStake = prev.activeRun?.stakeLevel ?? 1;
  const stakeMult = getStakeSpec(runStake).oreRewardMult;
  const bonusOre = victory ? Math.round(60 * stakeMult) : Math.round(floorReached * 6);
  const nextHighestStake = victory
    ? (Math.min(5, Math.max(prev.highestStakeUnlocked, runStake + 1)) as StakeLevel)
    : prev.highestStakeUnlocked;
  const nextHeroes: HeroClassId[] =
    victory && !prev.unlockedHeroes.includes('iron_warden')
      ? [...prev.unlockedHeroes, 'iron_warden']
      : prev.unlockedHeroes;

  const updated: SaveSlotRecord = {
    ...prev,
    lastPlayedAt: Date.now(),
    clears: prev.clears + (victory ? 1 : 0),
    bestScore: Math.max(prev.bestScore, Math.round(finalScore)),
    highestFloor: Math.max(prev.highestFloor, floorReached),
    highestStakeUnlocked: nextHighestStake,
    metaOre: prev.metaOre + bonusOre,
    unlockedHeroes: nextHeroes,
    activeRun: null,
  };
  slots[slotId] = updated;
  persistAllSaveSlots(slots);
  return updated;
}

export function deleteSaveSlot(slotId: SaveSlotId): SaveSlotRecord {
  const slots = loadAllSaveSlots();
  const empty = createEmptySlot(slotId);
  slots[slotId] = empty;
  persistAllSaveSlots(slots);
  return empty;
}
