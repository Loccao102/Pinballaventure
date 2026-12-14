/**
 * CombatEngine (SynergyEngine + RunLoopKit)
 * Thuần TypeScript (không phụ thuộc React/DOM) để test đơn vị bằng node:test
 * và ánh xạ 1-1 sang Unity C# ScriptableObjects / Pure C# Services.
 */

export type ElementKind = 'steel' | 'fire' | 'lightning' | 'shield' | 'arcane';

export type ItemLevel = 1 | 2 | 3;

export interface ElementStyle {
  id: ElementKind;
  label: string;
  color: string;
  glow: string;
  critBonus: number;
  damageMultiplier: number;
}

export const ELEMENT_STYLES: Record<ElementKind, ElementStyle> = {
  steel: {
    id: 'steel',
    label: 'Thép',
    color: '#E2E8F0',
    glow: '#94A3B8',
    critBonus: 0.08,
    damageMultiplier: 1.0,
  },
  fire: {
    id: 'fire',
    label: 'Hỏa',
    color: '#F97316',
    glow: '#EF4444',
    critBonus: 0.16,
    damageMultiplier: 1.25,
  },
  lightning: {
    id: 'lightning',
    label: 'Lôi',
    color: '#22D3EE',
    glow: '#06B6D4',
    critBonus: 0.14,
    damageMultiplier: 1.15,
  },
  shield: {
    id: 'shield',
    label: 'Giáp',
    color: '#22C55E',
    glow: '#16A34A',
    critBonus: 0.0,
    damageMultiplier: 0.65,
  },
  arcane: {
    id: 'arcane',
    label: 'Bí Thuật',
    color: '#F5B700',
    glow: '#D97706',
    critBonus: 0.2,
    damageMultiplier: 1.1,
  },
};

export interface MergeableItem {
  kind: string;
  level: ItemLevel;
}

/** Kiểm tra hai món đồ có thể ghép lên cấp (Lv1 -> Lv2 -> Lv3) không */
export function canMergeItems(a: MergeableItem, b: MergeableItem): boolean {
  return a.kind === b.kind && a.level === b.level && a.level < 3;
}

/** Trả về cấp mới sau khi ghép, hoặc null nếu không hợp lệ */
export function resolveMergeLevel(a: MergeableItem, b: MergeableItem): ItemLevel | null {
  if (!canMergeItems(a, b)) return null;
  return (a.level + 1) as ItemLevel;
}

/** Hệ số sức mạnh theo cấp sao Lv1 / Lv2 / Lv3 */
export function levelPowerMultiplier(level: ItemLevel): number {
  if (level === 1) return 1.0;
  if (level === 2) return 1.85;
  return 3.1;
}

export interface DamageInput {
  baseDamage: number;
  level: ItemLevel;
  element: ElementKind;
  comboCount: number;
  bonusMultiplier?: number;
  critChanceOverride?: number;
  rngValue: number; // [0, 1) deterministic roll for testing
}

export interface DamageResult {
  damage: number;
  isCrit: boolean;
  comboMultiplier: number;
  element: ElementKind;
}

/**
 * Công thức sát thương & nổ Crit dùng chung cho cả 3 game.
 * Combo tăng dần mượt mà (tối đa +200% ở combo 20+).
 */
export function computeHitDamage(input: DamageInput): DamageResult {
  const style = ELEMENT_STYLES[input.element];
  const lvlMult = levelPowerMultiplier(input.level);
  const comboSteps = Math.min(20, Math.max(0, input.comboCount));
  const comboMultiplier = 1 + comboSteps * 0.1;
  const extraMult = input.bonusMultiplier ?? 1;

  const baseCritChance = input.critChanceOverride ?? (0.1 + style.critBonus + (input.level - 1) * 0.06);
  const isCrit = input.rngValue < Math.min(0.85, Math.max(0, baseCritChance));
  const critMult = isCrit ? 1.85 : 1.0;

  const raw = input.baseDamage * lvlMult * style.damageMultiplier * comboMultiplier * extraMult * critMult;
  return {
    damage: Math.max(1, Math.round(raw)),
    isCrit,
    comboMultiplier: Number(comboMultiplier.toFixed(2)),
    element: input.element,
  };
}

export type BossArchetype = 'iron_golem' | 'storm_warden' | 'inferno_wyrm';

export interface BossWaveConfig {
  wave: number;
  archetype: BossArchetype;
  name: string;
  subtitle: string;
  maxHp: number;
  attackDamage: number;
  armorFlat: number; // Giảm sát thương trực diện
  rewardGold: number;
  accentColor: string;
}

/** 3 đợt Boss với đặc tính chiến đấu rõ rệt dùng chung cho Game 1 & Game 2 */
export function createBossWave(wave: number): BossWaveConfig {
  if (wave <= 1) {
    return {
      wave: 1,
      archetype: 'iron_golem',
      name: 'Golem Đá Cổ',
      subtitle: 'Giáp dày · Đánh chậm',
      maxHp: 240,
      attackDamage: 16,
      armorFlat: 1,
      rewardGold: 45,
      accentColor: '#94A3B8',
    };
  }
  if (wave === 2) {
    return {
      wave: 2,
      archetype: 'storm_warden',
      name: 'Vệ Binh Lôi Điện',
      subtitle: 'Tụ sét nhanh · Đòn mạnh',
      maxHp: 440,
      attackDamage: 24,
      armorFlat: 2,
      rewardGold: 65,
      accentColor: '#22D3EE',
    };
  }
  return {
    wave: 3,
    archetype: 'inferno_wyrm',
    name: 'Hỏa Long Vương',
    subtitle: 'Trùm Cuối · Hơi thở lửa',
    maxHp: 720,
    attackDamage: 32,
    armorFlat: 3,
    rewardGold: 100,
    accentColor: '#F97316',
  };
}

/** Áp sát thương lên khiên trước, phần dư mới trừ máu người chơi */
export function applyIncomingPlayerDamage(
  hp: number,
  shield: number,
  incomingDamage: number
): { hp: number; shield: number; absorbed: number; hpLost: number } {
  const dmg = Math.max(0, Math.round(incomingDamage));
  const absorbed = Math.min(shield, dmg);
  const remainingShield = Math.max(0, shield - absorbed);
  const hpLost = Math.max(0, dmg - absorbed);
  const remainingHp = Math.max(0, hp - hpLost);
  return {
    hp: remainingHp,
    shield: remainingShield,
    absorbed,
    hpLost,
  };
}

/** Bộ sinh số giả ngẫu nhiên có seed (hỗ trợ Daily Seed offline trên Playables) */
export function mulberry32(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

export function rollShopSelection<T>(pool: readonly T[], count: number, seed: number): T[] {
  if (pool.length === 0 || count <= 0) return [];
  const rand = mulberry32(seed);
  const result: T[] = [];
  for (let i = 0; i < count; i++) {
    const idx = Math.floor(rand() * pool.length);
    result.push(pool[idx]);
  }
  return result;
}
