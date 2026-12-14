/**
 * PinballExpansion — Hệ thống mở rộng chiều sâu cho Game 1 (Pinball Đánh Boss):
 * 1) 4 KHUNG PINBALL THAY ĐỔI ĐƯỢC (đổi hình dáng tường, ảnh nền, thanh đệm vật lý nghiêng, bố cục chốt và khay đáy!)
 * 2) 8 TRANG BỊ / CỔ VẬT LÒ RÈN MUA BẰNG VÀNG (tác động thực vào vật lý, sát thương, giáp, kinh tế)
 * 3) CỐT TRUYỆN 4 CHƯƠNG + LỜI THOẠI 10 BOSS (Biên Niên Sử Đại Lò Rèn)
 * Thuần TypeScript — kiểm thử unit test bằng node:test và ánh xạ trực tiếp sang Unity ScriptableObject.
 */

import { ElementKind, ItemLevel } from './combatEngine';
import type { EquipSpriteId } from './pixelSprites';

export type PinballFrameId = 'classic_forge' | 'diamond_funnel' | 'iron_bastion' | 'magma_altar';

export interface FrameRailSegment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  restitution: number;
}

export interface FramePegSlot {
  x: number;
  y: number;
  defaultElement: ElementKind;
  defaultBonus: 'none' | 'gold' | 'heal';
}

export interface PinballFrameSpec {
  id: PinballFrameId;
  name: string;
  subtitle: string;
  cost: number;
  defaultUnlocked: boolean;
  arenaAssetKey: 'arenaForge' | 'arenaStorm' | 'arenaMagma';
  wallBase: string;
  wallHighlight: string;
  wallAccent: string;
  borderGlow: string;
  springStartRatio: number;
  springEndRatio: number;
  gateDamageBonusMult: number;
  wallBounceShieldGain: number;
  wallBounceRestitution: number;
  springExtraBoost: number;
  passiveLabel: string;
  rails: readonly FrameRailSegment[];
}

export const PINBALL_FRAMES: readonly PinballFrameSpec[] = [
  {
    id: 'classic_forge',
    name: 'Khung Lò Rèn Chuẩn',
    subtitle: 'Bố cục 5 tầng cân đối · 3 khay đáy cổ điển',
    cost: 0,
    defaultUnlocked: true,
    arenaAssetKey: 'arenaForge',
    wallBase: '#252E42',
    wallHighlight: '#394663',
    wallAccent: '#F5B700',
    borderGlow: '#F5A623',
    springStartRatio: 0.34,
    springEndRatio: 0.66,
    gateDamageBonusMult: 1.0,
    wallBounceShieldGain: 0,
    wallBounceRestitution: 0.88,
    springExtraBoost: 0,
    passiveLabel: 'Cân bằng công – thủ, dễ làm quen nhịp nảy',
    rails: [],
  },
  {
    id: 'diamond_funnel',
    name: 'Khung Phễu Kim Cương',
    subtitle: '2 thanh đệm chéo dồn bi · Lò Xo mở rộng +20%',
    cost: 0,
    defaultUnlocked: true,
    arenaAssetKey: 'arenaStorm',
    wallBase: '#16324F',
    wallHighlight: '#22D3EE',
    wallAccent: '#67E8F9',
    borderGlow: '#22D3EE',
    springStartRatio: 0.28,
    springEndRatio: 0.72,
    gateDamageBonusMult: 1.0,
    wallBounceShieldGain: 0,
    wallBounceRestitution: 0.92,
    springExtraBoost: 35,
    passiveLabel: '2 thanh đệm nghiêng dồn bi vào giữa + Lò Xo rộng hơn',
    rails: [
      { x1: 16, y1: 422, x2: 78, y2: 478, restitution: 0.95 },
      { x1: 404, y1: 422, x2: 342, y2: 478, restitution: 0.95 },
    ],
  },
  {
    id: 'iron_bastion',
    name: 'Khung Pháo Đài Giáp Sắt',
    subtitle: '2 thanh chắn tầng giữa · Bật tường +1 Giáp',
    cost: 35,
    defaultUnlocked: false,
    arenaAssetKey: 'arenaForge',
    wallBase: '#18362B',
    wallHighlight: '#4ADE80',
    wallAccent: '#22C55E',
    borderGlow: '#22C55E',
    springStartRatio: 0.34,
    springEndRatio: 0.66,
    gateDamageBonusMult: 1.0,
    wallBounceShieldGain: 1,
    wallBounceRestitution: 0.94,
    springExtraBoost: 15,
    passiveLabel: 'Mỗi lần bi bật tường +1 Giáp · 5 Chốt Khiên xếp chữ V',
    rails: [
      { x1: 16, y1: 296, x2: 66, y2: 330, restitution: 0.96 },
      { x1: 404, y1: 296, x2: 354, y2: 330, restitution: 0.96 },
    ],
  },
  {
    id: 'magma_altar',
    name: 'Khung Đàn Tế Dung Nham',
    subtitle: 'Cánh Crit mở rộng +35% DMG · Lò Xo Siêu Đẩy',
    cost: 55,
    defaultUnlocked: false,
    arenaAssetKey: 'arenaMagma',
    wallBase: '#3A1515',
    wallHighlight: '#F97316',
    wallAccent: '#FDE047',
    borderGlow: '#F97316',
    springStartRatio: 0.39,
    springEndRatio: 0.61,
    gateDamageBonusMult: 1.35,
    wallBounceShieldGain: 0,
    wallBounceRestitution: 0.93,
    springExtraBoost: 80,
    passiveLabel: '2 khay Crit đáy mở rộng (+35% DMG) + 2 thanh hất dung nham',
    rails: [
      { x1: 138, y1: 222, x2: 182, y2: 204, restitution: 0.96 },
      { x1: 282, y1: 222, x2: 238, y2: 204, restitution: 0.96 },
    ],
  },
];

export function getPinballFrameSpec(frameId: PinballFrameId): PinballFrameSpec {
  return PINBALL_FRAMES.find((f) => f.id === frameId) ?? PINBALL_FRAMES[0];
}

/**
 * Tạo tọa độ 26 chốt tương ứng từng Khung Pinball (đều nằm trong vùng an toàn x: 34..386, y: 232..526).
 * Giữ cùng số lượng 26 chốt để chuyển khung giữa trận bảo toàn 100% nâng cấp sao & chốt đột biến!
 */
export function buildFramePegPositions(frameId: PinballFrameId, boardW = 420): FramePegSlot[] {
  const slots: FramePegSlot[] = [];

  if (frameId === 'diamond_funnel') {
    // Hình thoi Kim Cương tụ tâm (4 - 5 - 6 - 5 - 4 - 2 = 26 chốt)
    const rows = [
      { y: 242, cols: 4, margin: 92 },
      { y: 300, cols: 5, margin: 64 },
      { y: 358, cols: 6, margin: 44 },
      { y: 416, cols: 5, margin: 82 },
      { y: 472, cols: 4, margin: 108 },
      { y: 522, cols: 2, margin: 152 },
    ];
    rows.forEach((row, rIdx) => {
      const span = boardW - row.margin * 2;
      const step = row.cols > 1 ? span / (row.cols - 1) : 0;
      for (let c = 0; c < row.cols; c++) {
        const isShield = (rIdx === 2 && (c === 0 || c === 5)) || (rIdx === 4 && c === 1);
        const isGold = rIdx === 0 && (c === 1 || c === 2);
        const isHeal = rIdx === 5 && c === 0;
        slots.push({
          x: Math.round(row.margin + c * step),
          y: row.y,
          defaultElement: isShield ? 'shield' : 'steel',
          defaultBonus: isGold ? 'gold' : isHeal ? 'heal' : 'none',
        });
      }
    });
    return slots;
  }

  if (frameId === 'iron_bastion') {
    // Pháo đài chữ V bảo vệ 5 chốt Giáp ở sườn (5 - 6 - 5 - 6 - 4 = 26 chốt)
    const rows = [
      { y: 248, cols: 5, margin: 62 },
      { y: 314, cols: 6, margin: 74 },
      { y: 382, cols: 5, margin: 56 },
      { y: 448, cols: 6, margin: 46 },
      { y: 512, cols: 4, margin: 88 },
    ];
    rows.forEach((row, rIdx) => {
      const span = boardW - row.margin * 2;
      const step = row.cols > 1 ? span / (row.cols - 1) : 0;
      for (let c = 0; c < row.cols; c++) {
        const isShield =
          (rIdx === 1 && (c === 0 || c === 5)) ||
          (rIdx === 2 && (c === 0 || c === 4)) ||
          (rIdx === 4 && c === 1);
        const isGold = rIdx === 0 && (c === 1 || c === 3);
        const isHeal = rIdx === 4 && c === 2;
        slots.push({
          x: Math.round(row.margin + c * step),
          y: row.y,
          defaultElement: isShield ? 'shield' : 'steel',
          defaultBonus: isGold ? 'gold' : isHeal ? 'heal' : 'none',
        });
      }
    });
    return slots;
  }

  if (frameId === 'magma_altar') {
    // Đàn tế Vương Miện 2 cánh sát thương cao (6 - 4 - 6 - 4 - 6 = 26 chốt)
    const rows = [
      { y: 256, cols: 6, margin: 44 },
      { y: 318, cols: 4, margin: 84 },
      { y: 380, cols: 6, margin: 42 },
      { y: 444, cols: 4, margin: 86 },
      { y: 508, cols: 6, margin: 44 },
    ];
    rows.forEach((row, rIdx) => {
      const span = boardW - row.margin * 2;
      const step = row.cols > 1 ? span / (row.cols - 1) : 0;
      for (let c = 0; c < row.cols; c++) {
        const isShield = (rIdx === 2 && (c === 0 || c === 5)) || (rIdx === 4 && c === 2);
        const isGold = rIdx === 0 && (c === 2 || c === 3);
        const isHeal = rIdx === 4 && c === 3;
        slots.push({
          x: Math.round(row.margin + c * step),
          y: row.y,
          defaultElement: isShield ? 'shield' : 'steel',
          defaultBonus: isGold ? 'gold' : isHeal ? 'heal' : 'none',
        });
      }
    });
    return slots;
  }

  // Mặc định: classic_forge (5 - 6 - 5 - 6 - 4 = 26 chốt)
  const rows = [
    { y: 248, cols: 5, margin: 60 },
    { y: 314, cols: 6, margin: 44 },
    { y: 380, cols: 5, margin: 60 },
    { y: 446, cols: 6, margin: 44 },
    { y: 510, cols: 4, margin: 84 },
  ];
  rows.forEach((row, rIdx) => {
    const span = boardW - row.margin * 2;
    const step = row.cols > 1 ? span / (row.cols - 1) : 0;
    for (let c = 0; c < row.cols; c++) {
      const isStarterShield =
        (rIdx === 1 && c === 0) || (rIdx === 1 && c === 5) || (rIdx === 4 && c === 1);
      const isGoldPeg = (rIdx === 0 && c === 1) || (rIdx === 0 && c === 3);
      const isHealPeg = rIdx === 4 && c === 2;
      slots.push({
        x: Math.round(row.margin + c * step),
        y: row.y,
        defaultElement: isStarterShield ? 'shield' : 'steel',
        defaultBonus: isGoldPeg ? 'gold' : isHealPeg ? 'heal' : 'none',
      });
    }
  });
  return slots;
}

export interface RepositionablePeg {
  x: number;
  y: number;
  element: ElementKind;
  level: ItemLevel;
  bonus: 'none' | 'gold' | 'heal';
}

/** Đổi Khung Pinball giữa trận: giữ nguyên sao & nguyên tố đã nâng cấp của người chơi! */
export function remapPegsToFrame<T extends RepositionablePeg>(
  pegs: T[],
  frameId: PinballFrameId,
  boardW = 420
): T[] {
  const nextSlots = buildFramePegPositions(frameId, boardW);
  return pegs.map((peg, idx) => {
    const slot = nextSlots[idx % nextSlots.length];
    const isUpgradedOrMutated = peg.level > 1 || (peg.element !== 'steel' && peg.element !== 'shield');
    return {
      ...peg,
      x: slot.x,
      y: slot.y,
      element: isUpgradedOrMutated ? peg.element : slot.defaultElement,
      bonus: peg.bonus !== 'none' ? peg.bonus : slot.defaultBonus,
    };
  });
}

// =========================================================================
// 8 TRANG BỊ / CỔ VẬT LÒ RÈN (MUA BẰNG VÀNG — TÁC ĐỘNG THỰC VÀO TRẬN ĐẤU)
// =========================================================================

export type EquipmentId = EquipSpriteId;

export interface ForgeEquipmentSpec {
  id: EquipmentId;
  name: string;
  cost: number;
  rarity: 'Thông Dụng' | 'Hiếm' | 'Sử Thi';
  accent: string;
  effectShort: string;
  lore: string;
}

export const FORGE_EQUIPMENT: readonly ForgeEquipmentSpec[] = [
  {
    id: 'rune_scope',
    name: 'Kính Nhắm Cổ Ngữ',
    cost: 24,
    rarity: 'Thông Dụng',
    accent: '#22D3EE',
    effectShort: '+12% tỉ lệ Crit toàn bàn & kéo dài đường ngắm phản xạ x1.8',
    lore: 'Thấu kính khắc rune của Thợ Rèn Bách Hỏa giúp nhìn thấu quỹ đạo nảy thứ hai.',
  },
  {
    id: 'magnet_glove',
    name: 'Găng Tay Nam Châm',
    cost: 28,
    rarity: 'Thông Dụng',
    accent: '#EF4444',
    effectShort: 'Lò Xo nảy mạnh hơn +20% & tự thu thêm +3 Vàng cuối mỗi lượt',
    lore: 'Rút mạt vàng vụn từ tường hầm lò mỗi khi bi va chạm mạnh.',
  },
  {
    id: 'blood_flask',
    name: 'Bình Máu Hắc Diện',
    cost: 30,
    rarity: 'Thông Dụng',
    accent: '#F43F5E',
    effectShort: 'Mua ngay +15 HP tối đa & +15 HP · Hạ mỗi Boss hồi thêm +18 HP',
    lore: 'Nhựa khoáng nóng chảy trong lòng núi lửa giúp hồi phục sinh lực tức thì.',
  },
  {
    id: 'dragon_scale',
    name: 'Khiên Vảy Rồng',
    cost: 32,
    rarity: 'Hiếm',
    accent: '#22C55E',
    effectShort: 'Vào mỗi ải nhận +14 Giáp & giữ lại 70% Giáp khi qua ải mới',
    lore: 'Rèn từ mảnh vảy sót lại của Rồng Hỏa Luyện Kim tại Tầng 7.',
  },
  {
    id: 'forge_hammer',
    name: 'Búa Lò Rèn Cổ',
    cost: 36,
    rarity: 'Hiếm',
    accent: '#F5B700',
    effectShort: 'Mọi chốt đập trúng +2 DMG gốc & xuyên 1 điểm Giáp Boss',
    lore: 'Cây búa đầu tiên từng gõ nên Đại Lò Rèn — càng đánh Boss giáp dày càng thấm.',
  },
  {
    id: 'copper_coil',
    name: 'Tụ Điện Đồng Cổ',
    cost: 38,
    rarity: 'Hiếm',
    accent: '#F59E0B',
    effectShort: 'Chạm mốc 6 Combo trong lượt giật thẳng 18 DMG sét xuyên giáp vào Boss',
    lore: 'Tích tụ ma sát từ từng cú nảy bi rồi xả xung cao áp lên trần hầm.',
  },
  {
    id: 'ember_idol',
    name: 'Ngọc Tế Đàn Hỏa',
    cost: 40,
    rarity: 'Sử Thi',
    accent: '#F97316',
    effectShort: 'Mỗi lần chạm Lò Xo cộng ngay +2 tầng Thiêu Đốt lên Boss & +4 Giáp',
    lore: 'Báu vật giữ lửa từng đặt trên bệ thờ Tầng 10 trước ngày Thần Lò Rèn phản loạn.',
  },
  {
    id: 'clock_gear',
    name: 'Bánh Răng Thần Tốc',
    cost: 42,
    rarity: 'Sử Thi',
    accent: '#FDE047',
    effectShort: '1 lần/lượt: nếu bi rơi khay đáy bên khi Combo < 5, tự nảy cứu bi lên lại!',
    lore: 'Cơ cấu đảo chiều thời gian của thợ máy cổ đại, cứu những cú bắn lệch tay.',
  },
];

export interface EquipmentBonuses {
  flatPegDamage: number;
  bonusPierce: number;
  bonusCritChance: number;
  aimBounceMult: number;
  springBoostBonus: number;
  endTurnGold: number;
  waveStartShield: number;
  shieldCarryRatio: number;
  bossKillHeal: number;
  combo6LightningDamage: number;
  springBurnStacks: number;
  springShieldGain: number;
  lowComboSafetySave: boolean;
}

export function computeEquipmentBonuses(ownedIds: readonly EquipmentId[]): EquipmentBonuses {
  const has = (id: EquipmentId) => ownedIds.includes(id);
  return {
    flatPegDamage: has('forge_hammer') ? 2 : 0,
    bonusPierce: has('forge_hammer') ? 1 : 0,
    bonusCritChance: has('rune_scope') ? 0.12 : 0,
    aimBounceMult: has('rune_scope') ? 1.8 : 1.0,
    springBoostBonus: has('magnet_glove') ? 90 : 0,
    endTurnGold: has('magnet_glove') ? 3 : 0,
    waveStartShield: has('dragon_scale') ? 14 : 0,
    shieldCarryRatio: has('dragon_scale') ? 0.7 : 0.5,
    bossKillHeal: has('blood_flask') ? 18 : 0,
    combo6LightningDamage: has('copper_coil') ? 18 : 0,
    springBurnStacks: has('ember_idol') ? 2 : 0,
    springShieldGain: has('ember_idol') ? 4 : 0,
    lowComboSafetySave: has('clock_gear'),
  };
}

export function attemptPurchaseEquipment(
  gold: number,
  ownedIds: readonly EquipmentId[],
  equipId: EquipmentId,
  playerHp: number,
  playerMaxHp: number
): {
  ok: boolean;
  reason?: string;
  nextGold: number;
  nextOwned: EquipmentId[];
  nextHp: number;
  nextMaxHp: number;
  spec: ForgeEquipmentSpec;
} {
  const spec = FORGE_EQUIPMENT.find((e) => e.id === equipId)!;
  if (ownedIds.includes(equipId)) {
    return {
      ok: false,
      reason: 'Bạn đã trang bị cổ vật này rồi.',
      nextGold: gold,
      nextOwned: [...ownedIds],
      nextHp: playerHp,
      nextMaxHp: playerMaxHp,
      spec,
    };
  }
  if (gold < spec.cost) {
    return {
      ok: false,
      reason: `Cần ${spec.cost} Vàng để rèn ${spec.name}.`,
      nextGold: gold,
      nextOwned: [...ownedIds],
      nextHp: playerHp,
      nextMaxHp: playerMaxHp,
      spec,
    };
  }
  const nextMaxHp = equipId === 'blood_flask' ? playerMaxHp + 15 : playerMaxHp;
  const nextHp = equipId === 'blood_flask' ? Math.min(nextMaxHp, playerHp + 15) : playerHp;
  return {
    ok: true,
    nextGold: gold - spec.cost,
    nextOwned: [...ownedIds, equipId],
    nextHp,
    nextMaxHp,
    spec,
  };
}

// =========================================================================
// CỐT TRUYỆN 4 CHƯƠNG — BIÊN NIÊN SỬ ĐẠI LÒ RÈN (GẮN LIỀN 10 ẢI BOSS)
// =========================================================================

export interface StoryChapter {
  id: number;
  title: string;
  waveStart: number;
  waveEnd: number;
  unlockWave: number;
  speaker: string;
  quote: string;
  chronicle: string;
  bossNotes: string;
}

export const STORY_CHAPTERS: readonly StoryChapter[] = [
  {
    id: 1,
    title: 'Chương I · Hầm Mỏ Tắt Lửa',
    waveStart: 1,
    waveEnd: 2,
    unlockWave: 1,
    speaker: 'Thợ Rèn Già Bách Hỏa',
    quote:
      '“Ngọn lửa chính của Đại Lò Rèn đã tắt ngấm. Ta chỉ kịp đúc lại đúng 1 viên Bi Sắt thô này — hãy nhắm kỹ từng chốt Khiên mà mở đường xuống hầm sâu!”',
    chronicle:
      'Thành phố Hơi Nước tồn tại nhờ trái tim nhiệt hạch dưới đáy Hầm Lò 10 tầng. Đêm qua, Thần Lò Rèn Cổ Đại thức giấc, đánh cắp 10 Mảnh Hồn Lõi và biến các sinh vật mỏ sắt thành đội quân canh giữ.',
    bossNotes: 'Ải 1: Slime Sắt Thô · Ải 2: Dơi Hang Đá — Thử thách cơ bản rèn kỹ năng ngắm và ăn Giáp.',
  },
  {
    id: 2,
    title: 'Chương II · Hành Lang Sấm & Golem',
    waveStart: 3,
    waveEnd: 5,
    unlockWave: 3,
    speaker: 'Thợ Rèn Già Bách Hỏa',
    quote:
      '“Đừng ngạc nhiên nếu chiếc khung bàn bắt đầu phát sáng! Khi con cấy Lõi Đột Biến vào, cổ ngữ của thợ rèn đời trước sẽ đánh thức cả đường ray lẫn viên bi.”',
    chronicle:
      'Qua khỏi lớp quặng sắt, xưởng chế tác cổ đại hiện ra cùng những Khối Đá phong ấn, Pháp Sư Sấm Sét và tổ Nhện Hư Không giăng tơ hút năng lượng. Đây là nơi các Lõi Đột Biến đầu tiên được rèn ra.',
    bossNotes: 'Ải 3: Golem Đá Ngầm · Ải 4: Pháp Sư Sấm Sét · Ải 5: Nhện Hư Không.',
  },
  {
    id: 3,
    title: 'Chương III · Đấu Trường Hắc Nhiệt',
    waveStart: 6,
    waveEnd: 8,
    unlockWave: 6,
    speaker: 'Thợ Rèn Già Bách Hỏa',
    quote:
      '“Hiệp Sĩ Bọc Thép, Rồng Hỏa và Pháp Sư Băng Giá vốn là ba hộ vệ trung thành của Đại Lò Rèn. Muốn xuyên giáp chúng, con cần đổi Khung Bàn và mua Cổ Vật phù hợp!”',
    chronicle:
      'Càng xuống sâu, nhiệt độ và hàn khí giao tranh dữ dội. Lõi Dung Nham nóng rực xen lẫn Khối Băng vĩnh cửu — phá vỡ chướng ngại vật ngay trên bàn pinball trở thành chìa khóa xoay chuyển cục diện.',
    bossNotes: 'Ải 6: Hiệp Sĩ Bọc Thép · Ải 7: Rồng Hỏa Luyện Kim · Ải 8: Pháp Sư Băng Giá.',
  },
  {
    id: 4,
    title: 'Chương IV · Trái Tim Đại Lò Rèn',
    waveStart: 9,
    waveEnd: 10,
    unlockWave: 9,
    speaker: 'Thợ Rèn Già Bách Hỏa',
    quote:
      '“Cỗ Máy Hơi Nước và chính Thần Lò Rèn đang chờ phía trước. Hãy dùng toàn bộ Lõi Đột Biến, Trang Bị và Khung Bàn mạnh nhất để đoạt lại ngọn lửa vĩnh cửu!”',
    chronicle:
      'Tại Tầng 10, Thần Lò Rèn Cổ Đại giữ trong lồng ngực ngọn lửa nguyên thủy. Khi máu tụt xuống dưới 50%, vị thần bước vào pha Cuồng Nộ — mọi cú bắn đều là trận đấu trí sống còn.',
    bossNotes: 'Ải 9: Cỗ Máy Hơi Nước · Ải 10: Thần Lò Rèn Cổ Đại (Boss Cuối 2 Pha).',
  },
];

export const WAVE_STORY_QUIPS: Record<number, { speaker: string; line: string }> = {
  1: {
    speaker: 'Bách Hỏa',
    line: 'Khởi đầu bằng 1 Bi Sắt duy nhất. Hãy ngắm Chốt Khiên xanh trước khi Slime đập xuống!',
  },
  2: {
    speaker: 'Bách Hỏa',
    line: 'Dơi Hang Đá đánh rất nhanh — đập vỡ Khối Đá để kiếm thêm Vàng mua Trang Bị.',
  },
  3: {
    speaker: 'Bách Hỏa',
    line: 'Golem Đá Ngầm có Giáp dày và tự bọc Khiên. Thử mua Búa Lò Rèn Cổ hoặc đổi Khung Bàn!',
  },
  4: {
    speaker: 'Bách Hỏa',
    line: 'Pháp Sư Sấm Sét sẽ giật rút Giáp của con. Phá Tinh Thể Khiên tím để phản đòn!',
  },
  5: {
    speaker: 'Bách Hỏa',
    line: 'Nhện Hư Không giăng Tơ làm chậm bi — chém đứt Tơ để thu +10 Vàng mỗi sợi.',
  },
  6: {
    speaker: 'Bách Hỏa',
    line: 'Hiệp Sĩ Bọc Thép vào trận với sẵn Khiên và Cuồng Nộ dưới 50% máu!',
  },
  7: {
    speaker: 'Bách Hỏa',
    line: 'Rồng Hỏa thả Lõi Dung Nham — đánh vỡ chúng để nổ ngược 45 DMG xuyên giáp!',
  },
  8: {
    speaker: 'Bách Hỏa',
    line: 'Pháp Sư Băng Giá đóng băng chốt giữa bàn. Phá Khối Băng để gây 40 CRIT!',
  },
  9: {
    speaker: 'Bách Hỏa',
    line: 'Cỗ Máy Hơi Nước càng đánh càng tăng áp (+5 DMG mỗi đòn). Hạ gục nó thật nhanh!',
  },
  10: {
    speaker: 'Thần Lò Rèn',
    line: '“Ngươi dám dùng chính báu vật Lò Rèn để thách thức ta sao? Hãy chịu cơn thịnh nộ!”',
  },
};

export function getChapterForWave(wave: number): StoryChapter {
  return (
    STORY_CHAPTERS.find((c) => wave >= c.waveStart && wave <= c.waveEnd) ?? STORY_CHAPTERS[0]
  );
}
