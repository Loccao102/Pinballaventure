import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  ChevronDown,
  FastForward,
  Flame,
  Info,
  ScrollText,
  Sparkles,
  Wrench,
  Zap,
} from 'lucide-react';
import {
  applyIncomingPlayerDamage,
  ELEMENT_STYLES,
  ElementKind,
  ItemLevel,
} from '../core/combatEngine';
import {
  BossBlindCurse,
  BossWeakpointOrb,
  checkWeakpointHit,
  computeMetaBonuses,
  createBossWeakpoint,
  createFlipperSystem,
  createInitialMetaUpgrades,
  FlipperSide,
  FlipperSystem,
  getFlipperSegment,
  getHeroClassSpec,
  getStakeSpec,
  HeroClassId,
  MetaUpgradeLevels,
  pickBossBlindCurse,
  resolveElementalReaction,
  resolveFlipperBallCollision,
  StakeLevel,
  stepBossWeakpoint,
  stepFlippers,
  triggerFlipper,
} from '../core/combatDepth';
import { CameraJuice, FloatingTextPool, ParticlePool, soundEngine } from '../core/juiceKit';
import {
  integrateBall,
  PhysicsBall,
  resolveCirclePegCollision,
  resolveSegmentBumperCollision,
  resolveWallBounds,
  Vec2,
} from '../core/physics2d';
import {
  attemptPurchaseEquipment,
  buildFramePegPositions,
  computeEquipmentBonuses,
  EquipmentId,
  FORGE_EQUIPMENT,
  getPinballFrameSpec,
  PINBALL_FRAMES,
  PinballFrameId,
  remapPegsToFrame,
  WAVE_STORY_QUIPS,
} from '../core/pinballExpansion';
import {
  applyMutationCore,
  BALL_TYPE_SPECS,
  BallKind,
  computeAimPreview,
  computeBossNextIntent,
  computeGateBurstDamage,
  computePinballPegDamage,
  CoreLevels,
  createGame1Wave,
  createInitialCoreLevels,
  findChainLightningTargets,
  GAME1_MAX_WAVES,
  Game1HazardKind,
  Game1WaveConfig,
  getForgeExtraBallCost,
  INITIAL_BALL_LOADOUT,
  INITIAL_PLAYER_HP,
  isFeverActive,
  MAX_BALL_LOADOUT,
  MUTATION_CORES,
  MutationCoreSpec,
  resolveBurnTick,
  resolveThornsDamage,
} from '../core/pinballLogic';
import {
  BALL_PALETTES,
  BALL_SPRITE_9X9,
  BOSS_SPRITE_ATLAS,
  CORE_SPRITE_ATLAS,
  drawPixelCannon,
  drawPixelLightning,
  drawPixelPinballRail,
  drawPixelSprite,
  drawPixelSquare,
  EQUIP_SPRITE_ATLAS,
  NPC_PORTRAIT_BLACKSMITH,
  PEG_PALETTES,
  PEG_SPRITE_BASIC,
  PEG_SPRITE_CRYSTAL,
  PEG_SPRITE_FIRE,
  PEG_SPRITE_GOLD,
  PEG_SPRITE_HEAL,
  PEG_SPRITE_ICE,
  PEG_SPRITE_LIGHTNING,
  PEG_SPRITE_MAGMA,
  PEG_SPRITE_SHIELD,
  PEG_SPRITE_SPLIT,
  PEG_SPRITE_STONE,
  PEG_SPRITE_WEB,
  PIXEL_ASSET_URLS,
  TORCH_FRAMES,
  TORCH_PALETTE,
} from '../core/pixelSprites';
import {
  advanceArenaMechanicsTurn,
  applyArenaMechanicsToBall,
  ArenaMechanicRuntime,
  createArenaMechanicRuntime,
  stepArenaMechanics,
} from '../core/arenaMechanics';
import {
  ActiveRunSave,
  RoguelikeEncounter,
  SavedPegSnapshot,
} from '../core/roguelikeRun';
import { GameId, platformKit } from '../core/platformKit';
import { ForgeWorkshopModal } from '../components/ForgeWorkshopModal';
import { GameHudShell, RunSummaryStats, ShellStatus } from '../components/GameHudShell';
import { PixelSpriteBadge } from '../components/PixelSpriteBadge';
import { StoryChronicleModal } from '../components/StoryChronicleModal';

const BOARD_W = 420;
const BOARD_H = 620;
const LAUNCH_X = BOARD_W / 2;
const LAUNCH_Y = 172;

type PegBonusKind = 'none' | 'gold' | 'heal';

interface PegEntity {
  id: number;
  x: number;
  y: number;
  radius: number;
  element: ElementKind;
  bonus: PegBonusKind;
  level: ItemLevel;
  hitFlash: number;
  cooldown: number;
  poppedThisVolley: boolean;
  hazard: Game1HazardKind | null;
  hazardHp: number;
  bombTurns: number;
  frozen: boolean;
}

interface EnhancedBall extends PhysicsBall {
  kind: BallKind;
  springUses: number;
  portalCooldown: number;
  lavaIgnited: boolean;
  trail: Vec2[];
}

interface AttackBeam {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: string;
  life: number;
  maxLife: number;
  jagged: boolean;
}

type ForgeTool = 'upgrade' | 'to_lightning' | 'to_fire' | 'to_shield' | 'to_split';

/**
 * Dựng 26 chốt khởi đầu theo đúng bố cục của Khung Pinball đang lắp (Lò Rèn / Kim Cương / Pháo Đài / Dung Nham).
 */
function buildBasicPegboard(
  frameId: PinballFrameId,
  savedPegs?: readonly SavedPegSnapshot[]
): PegEntity[] {
  const slots = buildFramePegPositions(frameId, BOARD_W);
  return slots.map((slot, idx) => {
    const saved = savedPegs?.[idx];
    return {
      id: saved?.id ?? idx + 1,
      x: slot.x,
      y: slot.y,
      radius: 15,
      element: saved?.element ?? slot.defaultElement,
      bonus: saved?.bonus ?? slot.defaultBonus,
      level: saved?.level ?? 1,
      hitFlash: 0,
      cooldown: 0,
      poppedThisVolley: false,
      hazard: null,
      hazardHp: 0,
      bombTurns: 0,
      frozen: false,
    };
  });
}

function drawArenaMechanicsPixel(
  ctx: CanvasRenderingContext2D,
  arena: ArenaMechanicRuntime,
  nowMs: number
): void {
  // 1) Luồng Gió Ngang (Wind Band)
  if (arena.windBand) {
    const wb = arena.windBand;
    const h = wb.maxY - wb.minY;
    ctx.fillStyle = 'rgba(167, 139, 250, 0.11)';
    ctx.fillRect(16, wb.minY, BOARD_W - 32, h);
    ctx.strokeStyle = 'rgba(167, 139, 250, 0.4)';
    ctx.lineWidth = 1;
    ctx.strokeRect(16, wb.minY, BOARD_W - 32, h);

    // Các vệt gió pixel trôi ngang theo hướng gió
    const scroll = ((nowMs * 0.14) % 90) * wb.direction;
    ctx.fillStyle = 'rgba(196, 181, 253, 0.55)';
    for (let row = 0; row < 4; row++) {
      const sy = wb.minY + 18 + row * 28;
      for (let k = 0; k < 4; k++) {
        let sx = 32 + k * 96 + scroll;
        while (sx < 20) sx += BOARD_W - 44;
        while (sx > BOARD_W - 36) sx -= BOARD_W - 44;
        ctx.fillRect(Math.round(sx), sy, 22, 3);
        ctx.fillRect(Math.round(sx + (wb.direction > 0 ? 18 : 0)), sy - 2, 4, 7);
      }
    }
    // Thẻ nhãn gió đặt gọn ngay mép trên vùng gió (khoảng trống giữa hàng chốt 1 và 2)
    const labelText = wb.direction > 0 ? 'GIÓ NGANG  >>>' : '<<<  GIÓ NGANG';
    ctx.fillStyle = 'rgba(20, 16, 38, 0.9)';
    ctx.fillRect(BOARD_W / 2 - 58, wb.minY - 15, 116, 15);
    ctx.strokeStyle = 'rgba(167, 139, 250, 0.65)';
    ctx.lineWidth = 1;
    ctx.strokeRect(BOARD_W / 2 - 58, wb.minY - 15, 116, 15);
    ctx.font = '700 10px "Chakra Petch", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#EDE9FE';
    ctx.fillText(labelText, BOARD_W / 2, wb.minY - 4);
  }

  // 2) Vòng Xoáy Trọng Lực (Gravity Vortex)
  if (arena.vortex) {
    const v = arena.vortex;
    const pulse = Math.sin(nowMs * 0.005) * 3;
    ctx.save();
    ctx.translate(v.x, v.y);
    ctx.strokeStyle = 'rgba(192, 132, 252, 0.25)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, v.outerRadius, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(192, 132, 252, 0.5)';
    ctx.beginPath();
    ctx.arc(0, 0, v.outerRadius * 0.58 + pulse, 0, Math.PI * 2);
    ctx.stroke();

    // 4 cánh xoáy pixel quay đều
    const rot = nowMs * 0.003;
    for (let k = 0; k < 4; k++) {
      const a = rot + (k * Math.PI) / 2;
      for (let step = 1; step <= 4; step++) {
        const r = 10 + step * 14;
        const sa = a + step * 0.35;
        drawPixelSquare(ctx, Math.cos(sa) * r, Math.sin(sa) * r, 4, '#C084FC');
      }
    }
    ctx.fillStyle = '#1E1033';
    ctx.fillRect(-10, -10, 20, 20);
    ctx.strokeStyle = '#E879F9';
    ctx.lineWidth = 2;
    ctx.strokeRect(-10, -10, 20, 20);
    ctx.restore();
  }

  // 3) Cột Dung Nham Phun Trào (Lava Vents)
  for (let i = 0; i < arena.lavaVents.length; i++) {
    const lv = arena.lavaVents[i];
    const glow = 0.55 + Math.sin(lv.pulseTimer) * 0.25;
    ctx.fillStyle = `rgba(249, 115, 22, ${glow * 0.35})`;
    ctx.fillRect(Math.round(lv.x - lv.radius), Math.round(lv.y - lv.radius), lv.radius * 2, lv.radius * 2);
    ctx.strokeStyle = '#F97316';
    ctx.lineWidth = 2;
    ctx.strokeRect(Math.round(lv.x - lv.radius), Math.round(lv.y - lv.radius), lv.radius * 2, lv.radius * 2);
    drawPixelSquare(ctx, lv.x, lv.y, 12, '#FACC15');
    const rise = ((nowMs * 0.04 + i * 19) % 18);
    drawPixelSquare(ctx, lv.x - 6, lv.y - rise, 4, '#FB923C');
    drawPixelSquare(ctx, lv.x + 6, lv.y - ((rise + 9) % 18), 4, '#FDE047');
  }

  // 4) Cặp Cổng Dịch Chuyển (Warp Portals)
  if (arena.warpPortals) {
    const wp = arena.warpPortals;
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.25)';
    ctx.setLineDash([5, 6]);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(wp.ax, wp.ay);
    ctx.lineTo(wp.bx, wp.by);
    ctx.stroke();
    ctx.setLineDash([]);

    const drawPortal = (x: number, y: number, color: string, label: string) => {
      const spin = nowMs * 0.004;
      ctx.fillStyle = '#071522';
      ctx.beginPath();
      ctx.arc(x, y, wp.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = color;
      ctx.lineWidth = 3;
      ctx.stroke();
      for (let k = 0; k < 4; k++) {
        const a = spin + (k * Math.PI) / 2;
        drawPixelSquare(ctx, x + Math.cos(a) * 10, y + Math.sin(a) * 10, 4, '#E0F2FE');
      }
      ctx.font = '700 9px "Chakra Petch", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText(label, x, y);
    };
    drawPortal(wp.ax, wp.ay, '#22D3EE', 'VÀO');
    drawPortal(wp.bx, wp.by, '#F5B700', 'RA');
  }

  // 5) Nấm Đập Tốc Độ Arcade (Pop-Bumpers)
  for (let i = 0; i < arena.popBumpers.length; i++) {
    const pb = arena.popBumpers[i];
    const r = pb.radius + (pb.hitFlash > 0 ? 3 : 0);
    ctx.fillStyle = pb.hitFlash > 0 ? '#FFFFFF' : '#DC2626';
    ctx.beginPath();
    ctx.arc(pb.x, pb.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#FDE047';
    ctx.lineWidth = 3;
    ctx.stroke();
    drawPixelSquare(ctx, pb.x, pb.y, 10, pb.hitFlash > 0 ? '#F5B700' : '#FEF08A');
    drawPixelSquare(ctx, pb.x, pb.y, 4, '#991B1B');
  }

  // 6) Thanh Chắn Di Động (Moving Shield Bumper)
  if (arena.movingBumper) {
    const mb = arena.movingBumper;
    const x0 = Math.round(mb.currentX - mb.halfWidth);
    const w = mb.halfWidth * 2;
    const y0 = Math.round(mb.y - 6);
    if (mb.brokenTurns > 0) {
      ctx.strokeStyle = 'rgba(245, 183, 0, 0.35)';
      ctx.setLineDash([4, 4]);
      ctx.lineWidth = 2;
      ctx.strokeRect(x0, y0, w, 12);
      ctx.setLineDash([]);
    } else {
      ctx.fillStyle = mb.hitFlash > 0 ? '#FFFFFF' : '#334155';
      ctx.fillRect(x0, y0, w, 12);
      ctx.strokeStyle = '#F5B700';
      ctx.lineWidth = 2;
      ctx.strokeRect(x0, y0, w, 12);
      // 3 đèn độ bền trên thanh chắn
      for (let p = 0; p < mb.maxHp; p++) {
        const px = Math.round(mb.currentX - 14 + p * 14);
        ctx.fillStyle = p < mb.hp ? '#FDE047' : '#0F172A';
        ctx.fillRect(px - 3, y0 + 3, 6, 6);
      }
    }
  }
}

function applyWaveHazards(pegs: PegEntity[], waveCfg: Game1WaveConfig): void {
  pegs.forEach((p) => {
    p.hazard = null;
    p.hazardHp = 0;
    p.bombTurns = 0;
    p.frozen = false;
    p.poppedThisVolley = false;
  });
  if (!waveCfg.hazardKind || waveCfg.hazardCount <= 0) return;

  const midPegs = pegs.filter(
    (p) => p.y >= 300 && p.y <= 460 && p.element !== 'arcane' && p.bonus === 'none'
  );
  const stride = Math.max(1, Math.floor(midPegs.length / waveCfg.hazardCount));
  for (let i = 0; i < waveCfg.hazardCount && i * stride < midPegs.length; i++) {
    const target = midPegs[(i * stride + waveCfg.wave) % midPegs.length];
    target.hazard = waveCfg.hazardKind;
    target.hazardHp = waveCfg.hazardKind === 'web_trap' ? 1 : 2;
  }
}

function spawnBombPeg(pegs: PegEntity[], seed: number, countdown = 2): boolean {
  const existing = pegs.filter((p) => p.bombTurns > 0).length;
  if (existing >= 3) return false;
  const open = pegs.filter(
    (p) =>
      p.hazard === null &&
      p.bombTurns === 0 &&
      !p.frozen &&
      !p.poppedThisVolley &&
      p.y >= 260 &&
      p.y <= 475
  );
  if (open.length === 0) return false;
  const pick = open[Math.abs(seed) % open.length];
  pick.bombTurns = countdown;
  pick.hitFlash = 0.45;
  return true;
}

function freezeRandomPegs(pegs: PegEntity[], count: number, seed: number): number {
  let frozenCount = 0;
  for (let i = 0; i < count; i++) {
    const open = pegs.filter(
      (p) => p.hazard === null && !p.frozen && p.bombTurns === 0 && p.y >= 245 && p.y <= 490
    );
    if (open.length === 0) break;
    const pick = open[Math.abs(seed + i * 5) % open.length];
    pick.frozen = true;
    pick.hitFlash = 0.35;
    frozenCount += 1;
  }
  return frozenCount;
}

function applyStakeStartHazards(
  pegs: PegEntity[],
  stakeLevel: StakeLevel,
  tier: 'monster' | 'elite' | 'boss',
  seed: number
): void {
  const stake = getStakeSpec(stakeLevel);
  const bombCount =
    tier === 'boss'
      ? Math.max(1, stake.extraBombsOnStart)
      : tier === 'elite'
        ? stake.extraBombsOnStart
        : Math.max(0, stake.extraBombsOnStart - 1);
  for (let i = 0; i < bombCount; i++) {
    spawnBombPeg(pegs, seed + i * 11, 2);
  }
  if (stake.extraFrozenPegs > 0 && tier !== 'monster') {
    freezeRandomPegs(pegs, stake.extraFrozenPegs, seed + 17);
  }
}

function drawPixelFlippers(
  ctx: CanvasRenderingContext2D,
  flippers: FlipperSystem,
  nowMs: number
): void {
  const pulse = 0.72 + Math.sin(nowMs / 140) * 0.28;
  for (const f of [flippers.left, flippers.right]) {
    const seg = getFlipperSegment(f);
    const isActive = f.activeTimer > 0.02;
    const hasEnergy = flippers.charges > 0 && !(f.side === 'left' && flippers.leftLocked);

    ctx.save();
    ctx.lineCap = 'round';
    // Viền tối pixel
    ctx.strokeStyle = '#090C12';
    ctx.lineWidth = f.thickness * 2 + 4;
    ctx.beginPath();
    ctx.moveTo(Math.round(seg.ax), Math.round(seg.ay));
    ctx.lineTo(Math.round(seg.bx), Math.round(seg.by));
    ctx.stroke();

    // Thân thanh gạt thép / phát sáng khi gạt
    ctx.strokeStyle = isActive
      ? '#67E8F9'
      : hasEnergy
        ? '#F59E0B'
        : '#475569';
    ctx.lineWidth = f.thickness * 2 - 2;
    ctx.beginPath();
    ctx.moveTo(Math.round(seg.ax), Math.round(seg.ay));
    ctx.lineTo(Math.round(seg.bx), Math.round(seg.by));
    ctx.stroke();

    // Lõi phản quang trên thanh gạt
    ctx.strokeStyle = isActive
      ? '#FFFFFF'
      : hasEnergy
        ? `rgba(254, 240, 138, ${pulse.toFixed(2)})`
        : '#94A3B8';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(Math.round(seg.ax), Math.round(seg.ay));
    ctx.lineTo(Math.round(seg.bx), Math.round(seg.by));
    ctx.stroke();

    // Trục xoay Pivot kiểu ốc vít pixel
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(Math.round(seg.ax - 8), Math.round(seg.ay - 8), 16, 16);
    ctx.fillStyle = isActive ? '#22D3EE' : '#F5B700';
    ctx.fillRect(Math.round(seg.ax - 5), Math.round(seg.ay - 5), 10, 10);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(Math.round(seg.ax - 2), Math.round(seg.ay - 2), 4, 4);
    ctx.restore();
  }
}

function drawBossWeakpointPixel(
  ctx: CanvasRenderingContext2D,
  orb: BossWeakpointOrb,
  nowMs: number
): void {
  if (!orb.active || orb.hp <= 0) return;
  const cx = Math.round(orb.x);
  const cy = Math.round(orb.y);
  const blink = Math.floor(nowMs / 170) % 2 === 0;
  const r = orb.radius;

  ctx.save();
  // Khung tâm ngắm 4 góc pixel
  ctx.fillStyle = blink ? '#FDE047' : '#F97316';
  ctx.fillRect(cx - r - 3, cy - r - 3, 7, 3);
  ctx.fillRect(cx - r - 3, cy - r - 3, 3, 7);
  ctx.fillRect(cx + r - 4, cy - r - 3, 7, 3);
  ctx.fillRect(cx + r, cy - r - 3, 3, 7);
  ctx.fillRect(cx - r - 3, cy + r, 7, 3);
  ctx.fillRect(cx - r - 3, cy + r - 4, 3, 7);
  ctx.fillRect(cx + r - 4, cy + r, 7, 3);
  ctx.fillRect(cx + r, cy + r - 4, 3, 7);

  // Hạt nhân vàng-đỏ lấp lánh
  ctx.fillStyle = '#090C12';
  ctx.fillRect(cx - 12, cy - 12, 24, 24);
  ctx.fillStyle = '#EF4444';
  ctx.fillRect(cx - 10, cy - 10, 20, 20);
  ctx.fillStyle = blink ? '#FDE047' : '#FB923C';
  ctx.fillRect(cx - 6, cy - 6, 12, 12);
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(cx - 2, cy - 2, 4, 4);

  ctx.font = '700 9px "Chakra Petch", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.strokeStyle = '#090C12';
  ctx.lineWidth = 3;
  const label = orb.hp > 1 ? `ĐIỂM YẾU ×${orb.hp}` : 'ĐIỂM YẾU';
  ctx.strokeText(label, cx, cy - r - 9);
  ctx.fillStyle = '#FDE047';
  ctx.fillText(label, cx, cy - r - 9);
  ctx.restore();
}

function spawnExtraHazard(pegs: PegEntity[], kind: Game1HazardKind, seed: number): boolean {
  const activeCount = pegs.filter((p) => p.hazard !== null).length;
  if (activeCount >= 3) return false;
  const openPegs = pegs.filter(
    (p) => p.hazard === null && p.y >= 280 && p.y <= 460 && p.bonus === 'none'
  );
  if (openPegs.length === 0) return false;
  const pick = openPegs[seed % openPegs.length];
  pick.hazard = kind;
  pick.hazardHp = kind === 'web_trap' ? 1 : 2;
  pick.hitFlash = 0.45;
  return true;
}

function drawPixelBrickWall(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  wallBase: string,
  wallHighlight: string,
  wallAccent: string
): void {
  ctx.fillStyle = '#0D111A';
  ctx.fillRect(x, y, w, h);
  const brickH = 14;
  let idx = 0;
  for (let by = y; by < y + h; by += brickH) {
    ctx.fillStyle = wallBase;
    ctx.fillRect(x + 2, by + 2, w - 4, brickH - 4);
    ctx.fillStyle = wallHighlight;
    ctx.fillRect(x + 2, by + 2, w - 4, 2);
    if (idx % 4 === 1) {
      ctx.fillStyle = wallAccent;
      ctx.fillRect(x + Math.floor(w / 2) - 1, by + 6, 3, 3);
    }
    ctx.fillStyle = '#090C12';
    ctx.fillRect(x, by + brickH - 2, w, 2);
    idx += 1;
  }
}

export interface RoguelikeCombatContext {
  run: ActiveRunSave;
  encounter: RoguelikeEncounter;
  nodeId: string;
  unlockedFrames: PinballFrameId[];
  metaUpgrades?: MetaUpgradeLevels;
  onEncounterComplete: (
    updatedRun: ActiveRunSave,
    unlockedFrames: PinballFrameId[],
    isFinalVictory: boolean
  ) => void;
  onRunDefeat: (finalScore: number, floorReached: number) => void;
  onReturnToMap: (updatedRun: ActiveRunSave, unlockedFrames: PinballFrameId[]) => void;
}

interface ElementalBounceGameProps {
  muted: boolean;
  onToggleMute: () => void;
  onExitToHub: () => void;
  onSwitchGame: (gameId: GameId) => void;
  onOpenArtPack?: () => void;
  roguelikeContext?: RoguelikeCombatContext;
}

export const ElementalBounceGame: React.FC<ElementalBounceGameProps> = ({
  muted,
  onToggleMute,
  onExitToHub,
  onSwitchGame,
  onOpenArtPack,
  roguelikeContext,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const arenaBakedRef = useRef<HTMLCanvasElement | null>(null);
  const dealBossDamageRef = useRef<
    ((
      fromX: number,
      fromY: number,
      rawDamage: number,
      element: ElementKind,
      isCrit: boolean,
      pierceArmor?: number,
      jagged?: boolean,
      shredShield?: number
    ) => void) | null
  >(null);
  const rlCtxRef = useRef<RoguelikeCombatContext | undefined>(roguelikeContext);
  rlCtxRef.current = roguelikeContext;

  const initialWave: Game1WaveConfig = roguelikeContext
    ? roguelikeContext.encounter
    : createGame1Wave(1);
  const initialTier: 'monster' | 'elite' | 'boss' = roguelikeContext
    ? roguelikeContext.encounter.tier
    : 'boss';
  const initialFloor = roguelikeContext ? roguelikeContext.run.floor : 1;
  const initialHeroId: HeroClassId = roguelikeContext?.run.heroId ?? 'pyro_smith';
  const initialStake: StakeLevel = roguelikeContext?.run.stakeLevel ?? 1;
  const initialMetaBonuses = computeMetaBonuses(
    roguelikeContext?.metaUpgrades ?? createInitialMetaUpgrades()
  );
  const initialHeroSpec = getHeroClassSpec(initialHeroId);
  const initialFlipperMax =
    3 + initialHeroSpec.extraFlipperCharges + initialMetaBonuses.bonusFlipperCharges;
  const initialBlind: BossBlindCurse = pickBossBlindCurse(
    initialFloor,
    initialTier === 'boss',
    initialTier === 'elite',
    initialStake
  );
  const initialWeakpoint = createBossWeakpoint(
    BOARD_W,
    initialTier === 'boss' || initialTier === 'elite',
    initialTier === 'boss' && initialStake >= 4 ? 2 : 1
  );
  const initialFrameId: PinballFrameId = roguelikeContext
    ? roguelikeContext.run.activeFrameId
    : platformKit.getSelectedFrame();
  const initialUnlockedFrames: PinballFrameId[] = roguelikeContext
    ? roguelikeContext.unlockedFrames
    : platformKit.getUnlockedFrames();
  const initialArena = createArenaMechanicRuntime(initialWave.spriteKey, initialTier, BOARD_W);
  const initialPegs = (() => {
    const p = buildBasicPegboard(initialFrameId, roguelikeContext?.run.pegs);
    applyWaveHazards(p, initialWave);
    applyStakeStartHazards(p, initialStake, initialTier, initialWave.wave * 19 + initialFloor * 7);
    return p;
  })();

  const [status, setStatus] = useState<ShellStatus>('playing');
  const [mode, setMode] = useState<'combat' | 'core_pick' | 'forge'>('combat');
  const [wave, setWave] = useState<number>(roguelikeContext ? roguelikeContext.run.floor : 1);
  const [gold, setGold] = useState(roguelikeContext ? roguelikeContext.run.gold : 30);
  const [score, setScore] = useState(roguelikeContext ? roguelikeContext.run.score : 0);
  const [playerHp, setPlayerHp] = useState(
    roguelikeContext ? roguelikeContext.run.playerHp : INITIAL_PLAYER_HP
  );
  const [playerMaxHp, setPlayerMaxHp] = useState(
    roguelikeContext ? roguelikeContext.run.playerMaxHp : INITIAL_PLAYER_HP
  );
  const [playerShield, setPlayerShield] = useState(
    roguelikeContext ? roguelikeContext.run.playerShield : 0
  );
  const [bossHp, setBossHp] = useState(initialWave.maxHp);
  const [bossMaxHp, setBossMaxHp] = useState(initialWave.maxHp);
  const [bossShield, setBossShield] = useState(
    initialWave.specialAbility === 'parry_ward' ? 25 : 0
  );
  const [bossName, setBossName] = useState(initialWave.name);
  const [bossTier, setBossTier] = useState(initialWave.tierName);
  const [arenaBadge, setArenaBadge] = useState(initialArena.badgeTitle);
  const [arenaHint, setArenaHint] = useState(initialArena.shortHint);
  const [arenaAccent, setArenaAccent] = useState(initialArena.accentColor);
  const [bossIntentLabel, setBossIntentLabel] = useState(
    computeBossNextIntent(initialWave, initialWave.turnInterval, false).label
  );
  const [bossDangerNow, setBossDangerNow] = useState(false);
  const [bossBurn, setBossBurn] = useState(0);
  const [bossEnraged, setBossEnraged] = useState(false);
  const [turnCombo, setTurnCombo] = useState(0);
  const [feverOn, setFeverOn] = useState(false);
  const [ballLoadout, setBallLoadout] = useState<BallKind[]>(
    roguelikeContext ? [...roguelikeContext.run.ballLoadout] : [...INITIAL_BALL_LOADOUT]
  );
  const [coreLevels, setCoreLevels] = useState<CoreLevels>(() =>
    roguelikeContext ? { ...roguelikeContext.run.coreLevels } : createInitialCoreLevels()
  );
  const [coreChoices, setCoreChoices] = useState<MutationCoreSpec[]>([]);
  const [activeFrameId, setActiveFrameId] = useState<PinballFrameId>(initialFrameId);
  const [unlockedFrames, setUnlockedFrames] = useState<PinballFrameId[]>(initialUnlockedFrames);
  const [ownedEquipment, setOwnedEquipment] = useState<EquipmentId[]>(
    roguelikeContext ? [...roguelikeContext.run.ownedEquipment] : []
  );
  const [workshopTab, setWorkshopTab] = useState<'frames' | 'equipment' | null>(null);
  const [workshopNotice, setWorkshopNotice] = useState('');
  const [storyOpen, setStoryOpen] = useState(false);
  const [infoSheetOpen, setInfoSheetOpen] = useState(false);
  const [forgeTool, setForgeTool] = useState<ForgeTool>('upgrade');
  const [forgeNotice, setForgeNotice] = useState(
    'Chạm trực tiếp chốt trên bàn để nâng sao, mua Trang Bị hoặc đổi Khung Pinball!'
  );
  const [fastMode, setFastMode] = useState(false);
  const [canShoot, setCanShoot] = useState(true);
  const [flipperCharges, setFlipperCharges] = useState(initialFlipperMax);
  const [flipperMaxCharges, setFlipperMaxCharges] = useState(initialFlipperMax);
  const [ultCharge, setUltCharge] = useState(roguelikeContext ? roguelikeContext.run.ultCharge : 0);
  const [bossBlind, setBossBlind] = useState<BossBlindCurse>(initialBlind);
  const [summary, setSummary] = useState<RunSummaryStats | undefined>(undefined);

  const simRef = useRef({
    status: 'playing' as ShellStatus,
    mode: 'combat' as 'combat' | 'core_pick' | 'forge',
    wave: (roguelikeContext ? roguelikeContext.run.floor : 1) as number,
    heroId: initialHeroId as HeroClassId,
    stakeLevel: initialStake as StakeLevel,
    metaBonuses: initialMetaBonuses,
    bossBlind: initialBlind as BossBlindCurse,
    flippers: createFlipperSystem(
      BOARD_W,
      initialFlipperMax,
      initialMetaBonuses.bonusFlipperImpulse
    ) as FlipperSystem,
    weakpoint: initialWeakpoint as BossWeakpointOrb,
    ultCharge: roguelikeContext ? roguelikeContext.run.ultCharge : 0,
    encounterTier: initialTier as 'monster' | 'elite' | 'boss',
    frameId: initialFrameId as PinballFrameId,
    ownedEquipment: (roguelikeContext ? [...roguelikeContext.run.ownedEquipment] : []) as EquipmentId[],
    combo6TriggeredThisTurn: false,
    clockGearUsedThisTurn: false,
    boss: initialWave as Game1WaveConfig,
    arena: initialArena as ArenaMechanicRuntime,
    bossHp: initialWave.maxHp,
    bossGhostHp: initialWave.maxHp,
    bossShield: initialWave.specialAbility === 'parry_ward' ? 25 : 0,
    bossHitFlash: 0,
    bossTurnsLeft: initialWave.turnInterval,
    bossTelegraphFlash: 0,
    bossBurn: 0,
    bossEnraged: false,
    bossSteamStacks: 0,
    turnNumber: 1,
    playerHp: roguelikeContext ? roguelikeContext.run.playerHp : INITIAL_PLAYER_HP,
    playerMaxHp: roguelikeContext ? roguelikeContext.run.playerMaxHp : INITIAL_PLAYER_HP,
    playerShield: roguelikeContext ? roguelikeContext.run.playerShield : 0,
    gold: roguelikeContext ? roguelikeContext.run.gold : 30,
    score: roguelikeContext ? roguelikeContext.run.score : 0,
    ballLoadout: (roguelikeContext
      ? [...roguelikeContext.run.ballLoadout]
      : [...INITIAL_BALL_LOADOUT]) as BallKind[],
    coreLevels: roguelikeContext
      ? { ...roguelikeContext.run.coreLevels }
      : createInitialCoreLevels(),
    dominantAccent: '#F5B700',
    pendingQueue: [] as BallKind[],
    launchCooldown: 0,
    cannonRecoil: 0,
    launchAngle: Math.PI * 0.5,
    aimAngle: Math.PI * 0.5,
    isAiming: false,
    balls: [] as EnhancedBall[],
    nextBallId: 1,
    pegs: initialPegs,
    beams: [] as AttackBeam[],
    particles: new ParticlePool(260),
    texts: new FloatingTextPool(56),
    juice: new CameraJuice(),
    turnCombo: 0,
    maxCombo: 0,
    turnActive: false,
    bossAttackPending: false,
    bossAttackDelay: 0,
    fastMode: false,
    keys: { left: false, right: false },
  });

  // Pre-bake nền Đấu Trường 16-bit & tường gạch theo đúng Khung Pinball đang chọn -> 60 FPS siêu nhẹ!
  useEffect(() => {
    const frame = getPinballFrameSpec(activeFrameId);
    const bakeArena = (img?: HTMLImageElement) => {
      const off = document.createElement('canvas');
      off.width = BOARD_W;
      off.height = BOARD_H;
      const octx = off.getContext('2d');
      if (!octx) return;
      octx.imageSmoothingEnabled = false;
      octx.fillStyle = '#0D1018';
      octx.fillRect(0, 0, BOARD_W, BOARD_H);

      if (img) {
        octx.globalAlpha = 0.64;
        octx.drawImage(img, 0, 0, BOARD_W, BOARD_H);
        octx.globalAlpha = 1;
        octx.fillStyle = 'rgba(9, 12, 20, 0.58)';
        octx.fillRect(14, 142, BOARD_W - 28, 438);
      }
      drawPixelBrickWall(octx, 0, 142, 14, 438, frame.wallBase, frame.wallHighlight, frame.wallAccent);
      drawPixelBrickWall(
        octx,
        BOARD_W - 14,
        142,
        14,
        438,
        frame.wallBase,
        frame.wallHighlight,
        frame.wallAccent
      );
      arenaBakedRef.current = off;
    };

    bakeArena();
    let cancelled = false;
    const img = new Image();
    img.src = PIXEL_ASSET_URLS[frame.arenaAssetKey];
    img.onload = () => {
      if (!cancelled) bakeArena(img);
    };
    return () => {
      cancelled = true;
    };
  }, [activeFrameId]);

  const syncHud = useCallback(() => {
    const s = simRef.current;
    const intent = computeBossNextIntent(s.boss, s.bossTurnsLeft, s.bossEnraged, s.bossSteamStacks);
    setMode(s.mode);
    setWave(s.wave);
    setGold(s.gold);
    setScore(s.score);
    setPlayerHp(s.playerHp);
    setPlayerMaxHp(s.playerMaxHp);
    setPlayerShield(s.playerShield);
    setBossHp(s.bossHp);
    setBossMaxHp(s.boss.maxHp);
    setBossShield(s.bossShield);
    setBossName(s.boss.name);
    setBossTier(s.boss.tierName);
    setArenaBadge(s.arena.badgeTitle);
    setArenaHint(s.arena.shortHint);
    setArenaAccent(s.arena.accentColor);
    setBossIntentLabel(intent.label);
    setBossDangerNow(intent.isDangerNow);
    setBossBurn(s.bossBurn);
    setBossEnraged(s.bossEnraged);
    setTurnCombo(s.turnCombo);
    setFeverOn(isFeverActive(s.turnCombo, s.coreLevels.storm_core));
    setBallLoadout([...s.ballLoadout]);
    setCoreLevels({ ...s.coreLevels });
    setOwnedEquipment([...s.ownedEquipment]);
    setActiveFrameId(s.frameId);
    setCanShoot(!s.turnActive && s.mode === 'combat' && s.status === 'playing');
    setFlipperCharges(s.flippers.charges);
    setFlipperMaxCharges(s.flippers.maxCharges);
    setUltCharge(Math.min(100, Math.round(s.ultCharge)));
    setBossBlind(s.bossBlind);
  }, []);

  const buildRunSnapshotFromSim = useCallback((): ActiveRunSave | null => {
    const rl = rlCtxRef.current;
    if (!rl) return null;
    const s = simRef.current;
    return {
      ...rl.run,
      playerHp: Math.max(0, Math.round(s.playerHp)),
      playerMaxHp: s.playerMaxHp,
      playerShield: Math.max(0, Math.round(s.playerShield)),
      gold: s.gold,
      score: s.score,
      ultCharge: Math.min(100, Math.round(s.ultCharge)),
      ballLoadout: [...s.ballLoadout],
      coreLevels: { ...s.coreLevels },
      ownedEquipment: [...s.ownedEquipment],
      activeFrameId: s.frameId,
      pegs: s.pegs.map((p) => ({
        id: p.id,
        element: p.element,
        level: p.level,
        bonus: p.bonus,
      })),
      updatedAt: Date.now(),
    };
  }, []);

  const resetRun = useCallback(() => {
    const s = simRef.current;
    const rl = rlCtxRef.current;
    const firstBoss: Game1WaveConfig = rl ? rl.encounter : createGame1Wave(1);
    const tier: 'monster' | 'elite' | 'boss' = rl ? rl.encounter.tier : 'boss';
    const chosenFrame = rl ? rl.run.activeFrameId : platformKit.getSelectedFrame();
    const freshPegs = buildBasicPegboard(chosenFrame, rl?.run.pegs);
    applyWaveHazards(freshPegs, firstBoss);
    const rHeroId: HeroClassId = rl?.run.heroId ?? 'pyro_smith';
    const rStake: StakeLevel = rl?.run.stakeLevel ?? 1;
    const rMeta = computeMetaBonuses(rl?.metaUpgrades ?? createInitialMetaUpgrades());
    const rHero = getHeroClassSpec(rHeroId);
    const rMaxCharges = 3 + rHero.extraFlipperCharges + rMeta.bonusFlipperCharges;
    applyStakeStartHazards(freshPegs, rStake, tier, firstBoss.wave * 19 + 5);

    s.status = 'playing';
    s.mode = 'combat';
    s.wave = rl ? rl.run.floor : 1;
    s.heroId = rHeroId;
    s.stakeLevel = rStake;
    s.metaBonuses = rMeta;
    s.encounterTier = tier;
    s.bossBlind = pickBossBlindCurse(s.wave, tier === 'boss', tier === 'elite', rStake);
    s.flippers = createFlipperSystem(BOARD_W, rMaxCharges, rMeta.bonusFlipperImpulse);
    s.weakpoint = createBossWeakpoint(
      BOARD_W,
      tier === 'boss' || tier === 'elite',
      tier === 'boss' && rStake >= 4 ? 2 : 1
    );
    s.ultCharge = rl ? rl.run.ultCharge : 0;
    s.frameId = chosenFrame;
    s.ownedEquipment = rl ? [...rl.run.ownedEquipment] : [];
    s.combo6TriggeredThisTurn = false;
    s.clockGearUsedThisTurn = false;
    s.boss = firstBoss;
    s.arena = createArenaMechanicRuntime(firstBoss.spriteKey, tier, BOARD_W);
    s.bossHp = firstBoss.maxHp;
    s.bossGhostHp = firstBoss.maxHp;
    s.bossShield = firstBoss.specialAbility === 'parry_ward' ? 25 : 0;
    s.bossHitFlash = 0;
    s.bossTurnsLeft = firstBoss.turnInterval;
    s.bossTelegraphFlash = 0;
    s.bossBurn = 0;
    s.bossEnraged = false;
    s.bossSteamStacks = 0;
    s.turnNumber = 1;
    s.playerHp = rl ? rl.run.playerHp : INITIAL_PLAYER_HP;
    s.playerMaxHp = rl ? rl.run.playerMaxHp : INITIAL_PLAYER_HP;
    s.playerShield = rl ? rl.run.playerShield : 0;
    s.gold = rl ? rl.run.gold : 30;
    s.score = rl ? rl.run.score : 0;
    s.ballLoadout = rl ? [...rl.run.ballLoadout] : [...INITIAL_BALL_LOADOUT];
    s.coreLevels = rl ? { ...rl.run.coreLevels } : createInitialCoreLevels();
    s.dominantAccent = '#F5B700';
    s.pendingQueue = [];
    s.launchCooldown = 0;
    s.cannonRecoil = 0;
    s.aimAngle = Math.PI * 0.5;
    s.isAiming = false;
    s.balls = [];
    s.pegs = freshPegs;
    s.beams = [];
    s.particles.clear();
    s.texts.clear();
    s.juice.reset();
    s.turnCombo = 0;
    s.maxCombo = 0;
    s.turnActive = false;
    s.bossAttackPending = false;
    s.bossAttackDelay = 0;
    s.fastMode = false;

    setStatus('playing');
    setFastMode(false);
    setForgeTool('upgrade');
    setCoreChoices([]);
    setWorkshopTab(null);
    setStoryOpen(false);
    setSummary(undefined);
    syncHud();
  }, [syncHud]);

  const fireVolley = useCallback(
    (angleRad?: number) => {
      const s = simRef.current;
      if (s.status !== 'playing' || s.mode !== 'combat' || s.turnActive) return;
      const clampedAngle = Math.max(0.24, Math.min(Math.PI - 0.24, angleRad ?? s.aimAngle));
      s.launchAngle = clampedAngle;
      s.pendingQueue = [...s.ballLoadout];
      s.launchCooldown = 0;
      s.turnCombo = 0;
      s.combo6TriggeredThisTurn = false;
      s.clockGearUsedThisTurn = false;
      s.turnActive = true;
      s.isAiming = false;
      s.flippers.charges = s.flippers.maxCharges;
      // Đảm bảo toàn bộ chốt sẵn sàng trước khi khai hỏa lượt bắn mới
      s.pegs.forEach((p) => {
        p.poppedThisVolley = false;
      });
      syncHud();
    },
    [syncHud]
  );

  const handleTriggerFlipper = useCallback(
    (side: FlipperSide) => {
      const s = simRef.current;
      if (s.status !== 'playing' || s.mode !== 'combat' || !s.turnActive) return;
      const ok = triggerFlipper(s.flippers, side);
      if (ok) {
        soundEngine.playFlipper();
        const f = side === 'left' ? s.flippers.left : s.flippers.right;
        const seg = getFlipperSegment(f);
        s.particles.burst(seg.bx, seg.by, '#67E8F9', 8, 130);
        syncHud();
      }
    },
    [syncHud]
  );

  const handleCastUltimate = useCallback(() => {
    const s = simRef.current;
    if (
      s.status !== 'playing' ||
      s.mode !== 'combat' ||
      s.ultCharge < 100 ||
      s.bossHp <= 0
    ) {
      return;
    }
    s.ultCharge = 0;
    soundEngine.playUltimate();
    s.juice.triggerHitstop(0.06);
    s.juice.addTrauma(0.5);
    const hero = getHeroClassSpec(s.heroId);

    if (s.heroId === 'pyro_smith') {
      // Đảo Trọng Lực / Bi Khổng Lồ: hất ngược mọi bi lên đỉnh + cường hóa lửa + Đốt Boss
      s.balls.forEach((b) => {
        b.vy = -Math.max(540, Math.abs(b.vy) * 1.4);
        b.vx = Math.max(-360, Math.min(360, b.vx + (Math.random() - 0.5) * 140));
        b.lavaIgnited = true;
      });
      s.bossBurn += 4;
      const dmg = 24 + s.wave * 7;
      s.texts.spawn(BOARD_W / 2, 195, `${hero.ultimateName.toUpperCase()}!`, '#FB923C', true);
      dealBossDamageRef.current?.(BOARD_W / 2, 195, dmg, 'fire', true, 3, false);
    } else if (s.heroId === 'storm_engineer') {
      // Bão Sét Quá Tải: giật 6 chốt + nạp đầy Cần Gạt + xuyên giáp Boss
      s.flippers.charges = s.flippers.maxCharges;
      const sample = s.pegs.filter((p) => !p.poppedThisVolley).slice(0, 6);
      sample.forEach((p) => {
        p.hitFlash = 0.45;
        s.beams.push({
          x1: p.x,
          y1: p.y,
          x2: BOARD_W / 2,
          y2: 52,
          color: '#22D3EE',
          life: 0.24,
          maxLife: 0.24,
          jagged: true,
        });
      });
      const dmg = 28 + s.wave * 8;
      s.texts.spawn(BOARD_W / 2, 195, `BÃO SÉT QUÁ TẢI!`, '#67E8F9', true);
      dealBossDamageRef.current?.(BOARD_W / 2, 195, dmg, 'lightning', true, 10, true);
    } else {
      // Hộ Vệ Thiết Vệ: xóa sạch Khiên Boss, gỡ hết Bom & Băng, +18 Giáp
      s.bossShield = 0;
      s.pegs.forEach((p) => {
        if (p.bombTurns > 0 || p.frozen) {
          p.bombTurns = 0;
          p.frozen = false;
          p.hitFlash = 0.5;
          s.particles.burst(p.x, p.y, '#4ADE80', 10, 140);
        }
      });
      s.playerShield = Math.min(99, s.playerShield + 18);
      const dmg = 22 + s.wave * 6;
      s.texts.spawn(BOARD_W / 2, 195, `BÚA TRỜI PHÁ GIÁP! +18G`, '#4ADE80', true);
      dealBossDamageRef.current?.(BOARD_W / 2, 195, dmg, 'shield', true, 10, false, 999);
    }
    syncHud();
  }, [syncHud]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const s = simRef.current;
      if (s.status !== 'playing' || s.mode !== 'combat') return;
      if (document.querySelector('[role="dialog"]')) return;
      const lower = e.key.toLowerCase();
      if (s.turnActive) {
        if ((e.key === 'ArrowLeft' || lower === 'a') && !e.repeat) {
          e.preventDefault();
          handleTriggerFlipper('left');
        } else if ((e.key === 'ArrowRight' || lower === 'd') && !e.repeat) {
          e.preventDefault();
          handleTriggerFlipper('right');
        } else if (e.key === ' ' && !e.repeat) {
          e.preventDefault();
          handleTriggerFlipper('left');
          handleTriggerFlipper('right');
        }
      } else {
        if (e.key === 'ArrowLeft' || lower === 'a') {
          s.keys.left = true;
        } else if (e.key === 'ArrowRight' || lower === 'd') {
          s.keys.right = true;
        } else if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {
          e.preventDefault();
          fireVolley();
        }
      }
      if ((lower === 'q' || lower === 'e') && !e.repeat) {
        handleCastUltimate();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      const s = simRef.current;
      if (e.key === 'ArrowLeft' || e.key.toLowerCase() === 'a') s.keys.left = false;
      if (e.key === 'ArrowRight' || e.key.toLowerCase() === 'd') s.keys.right = false;
    };
    const onBlur = () => {
      simRef.current.keys.left = false;
      simRef.current.keys.right = false;
      simRef.current.isAiming = false;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [fireVolley, handleCastUltimate, handleTriggerFlipper]);

  // Vòng lặp mô phỏng vật lý + vẽ 16-bit Pixel Art 60 FPS
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let lastTime = performance.now();

    const finishRun = (victory: boolean) => {
      const s = simRef.current;
      const rl = rlCtxRef.current;
      s.status = victory ? 'victory' : 'defeat';
      const rec = platformKit.reportRunResult('pinball_boss', s.score, s.wave, victory);
      if (victory) soundEngine.playVictory();
      else soundEngine.playDefeat();
      const totalCores = Object.values(s.coreLevels).reduce((a, b) => a + b, 0);
      setSummary({
        score: s.score,
        bestScore: rec.bestScore,
        waveReached: s.wave,
        maxWaves: rl ? 3 : GAME1_MAX_WAVES,
        detailLabel: 'Cấp Lõi',
        detailValue: `${totalCores} Lv`,
      });
      setStatus(s.status);
      syncHud();
      if (rl && !victory) {
        rl.onRunDefeat(s.score, rl.run.floor);
      }
    };

    const dealBossDamage = (
      fromX: number,
      fromY: number,
      rawDamage: number,
      element: ElementKind,
      isCrit: boolean,
      pierceArmor = 0,
      jagged = false,
      shredShield = 0
    ) => {
      const s = simRef.current;
      if (s.bossHp <= 0) return;

      const feverMult = isFeverActive(s.turnCombo, s.coreLevels.storm_core) ? 1.25 : 1.0;
      const effectiveArmor = Math.max(0, s.boss.armorFlat - pierceArmor);
      let mitigated = Math.max(1, Math.round(rawDamage * feverMult) - effectiveArmor);

      // Nếu đòn có hiệu ứng phá Khiên Boss (như Tinh Thể Khiên)
      if (shredShield > 0 && s.bossShield > 0) {
        s.bossShield = Math.max(0, s.bossShield - shredShield);
      }

      // Khiên Boss đỡ sát thương trước khi trừ máu Boss
      if (s.bossShield > 0 && pierceArmor < 9) {
        const absorbed = Math.min(s.bossShield, mitigated);
        s.bossShield -= absorbed;
        mitigated -= absorbed;
        if (absorbed > 0 && mitigated === 0) {
          s.texts.spawn(BOARD_W / 2 + (Math.random() - 0.5) * 38, 60, `KHIÊN -${absorbed}`, '#C084FC', false);
        }
      }

      if (mitigated > 0) {
        s.bossHp = Math.max(0, s.bossHp - mitigated);
        s.score += mitigated * (isCrit ? 2 : 1);
        s.texts.spawn(
          BOARD_W / 2 + (Math.random() - 0.5) * 44,
          44 + (Math.random() - 0.5) * 16,
          isCrit ? `CRIT -${mitigated}!` : `-${mitigated}`,
          isCrit ? '#FDE047' : ELEMENT_STYLES[element].color,
          isCrit
        );
      }

      s.bossHitFlash = 0.08;
      s.beams.push({
        x1: fromX,
        y1: fromY,
        x2: BOARD_W / 2 + (Math.random() - 0.5) * 34,
        y2: 52,
        color: ELEMENT_STYLES[element].color,
        life: 0.16,
        maxLife: 0.16,
        jagged,
      });

      s.particles.burst(
        BOARD_W / 2,
        52,
        isCrit ? '#FDE047' : ELEMENT_STYLES[element].color,
        isCrit ? 14 : 6,
        150
      );

      // Pha 2 Cuồng Nộ
      if (
        !s.bossEnraged &&
        s.boss.enrageThreshold > 0 &&
        s.bossHp > 0 &&
        s.bossHp / s.boss.maxHp <= s.boss.enrageThreshold
      ) {
        s.bossEnraged = true;
        s.bossTurnsLeft = Math.min(s.bossTurnsLeft, 1);
        s.juice.addTrauma(0.5);
        soundEngine.playBossHurt();
        s.texts.spawn(BOARD_W / 2, 74, 'BOSS CUỒNG NỘ!', '#EF4444', true);
      }

      if (isCrit) {
        s.juice.triggerHitstop(0.032);
        s.juice.addTrauma(0.28);
      }

      if (s.bossHp <= 0) {
        const eqKill = computeEquipmentBonuses(s.ownedEquipment);
        if (eqKill.bossKillHeal > 0) {
          s.playerHp = Math.min(s.playerMaxHp, s.playerHp + eqKill.bossKillHeal);
        }
        s.balls = [];
        s.pendingQueue = [];
        s.turnActive = false;
        s.bossAttackPending = false;
        s.gold += s.boss.rewardGold;
        s.score += s.wave * 180;
        s.juice.triggerHitstop(0.07);
        s.juice.addTrauma(0.55);
        s.particles.burst(BOARD_W / 2, 52, '#F5B700', 30, 220);
        soundEngine.playMerge(3);

        const rl = rlCtxRef.current;
        if (rl) {
          const isFinalBoss = rl.encounter.tier === 'boss' && rl.run.floor >= 3;
          if (isFinalBoss) {
            finishRun(true);
            const snap = buildRunSnapshotFromSim();
            if (snap) rl.onEncounterComplete(snap, unlockedFrames, true);
          } else if (rl.encounter.tier === 'elite' || rl.encounter.tier === 'boss') {
            const available = MUTATION_CORES.filter((c) => s.coreLevels[c.id] < 3);
            const pool = available.length > 0 ? available : MUTATION_CORES;
            const shuffled = [...pool].sort((a, b) => {
              const ha = ((a.id.charCodeAt(0) * 19 + s.wave * 31 + s.score) % 97);
              const hb = ((b.id.charCodeAt(0) * 19 + s.wave * 31 + s.score) % 97);
              return ha - hb;
            });
            setCoreChoices(shuffled.slice(0, 3));
            s.mode = 'core_pick';
            syncHud();
          } else {
            s.mode = 'forge';
            setForgeNotice(
              `Hạ gục ${s.boss.name} (+${s.boss.rewardGold}V)! Bạn có thể rèn chốt nhanh hoặc quay lại Bản Đồ Tầng.`
            );
            syncHud();
          }
        } else if (s.wave >= GAME1_MAX_WAVES) {
          finishRun(true);
        } else {
          // Rút 3 Lõi Đột Biến chưa chạm max cấp 3
          const available = MUTATION_CORES.filter((c) => s.coreLevels[c.id] < 3);
          const pool = available.length > 0 ? available : MUTATION_CORES;
          const shuffled = [...pool].sort((a, b) => {
            const ha = ((a.id.charCodeAt(0) * 19 + s.wave * 31 + s.score) % 97);
            const hb = ((b.id.charCodeAt(0) * 19 + s.wave * 31 + s.score) % 97);
            return ha - hb;
          });
          setCoreChoices(shuffled.slice(0, 3));
          s.mode = 'core_pick';
          syncHud();
        }
      }
    };
    dealBossDamageRef.current = dealBossDamage;

    const step = (now: number) => {
      const rawDt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
      lastTime = now;
      const s = simRef.current;

      if (s.status === 'playing') {
        const { simDt, shakeX, shakeY } = s.juice.step(rawDt);
        const effDt = simDt * (s.fastMode ? 1.85 : 1.0);

        if (s.mode === 'combat' && !s.turnActive) {
          if (s.keys.left) s.aimAngle = Math.min(Math.PI - 0.24, s.aimAngle + rawDt * 1.45);
          if (s.keys.right) s.aimAngle = Math.max(0.24, s.aimAngle - rawDt * 1.45);
        }

        s.bossHitFlash = Math.max(0, s.bossHitFlash - rawDt);
        s.bossTelegraphFlash = Math.max(0, s.bossTelegraphFlash - rawDt);
        s.cannonRecoil = Math.max(0, s.cannonRecoil - rawDt * 6);
        s.bossGhostHp += (s.bossHp - s.bossGhostHp) * Math.min(1, rawDt * 6);

        for (let i = 0; i < s.pegs.length; i++) {
          s.pegs[i].hitFlash = Math.max(0, s.pegs[i].hitFlash - rawDt);
          s.pegs[i].cooldown = Math.max(0, s.pegs[i].cooldown - effDt);
        }
        for (let i = s.beams.length - 1; i >= 0; i--) {
          s.beams[i].life -= rawDt;
          if (s.beams[i].life <= 0) s.beams.splice(i, 1);
        }

        s.particles.update(rawDt);
        s.texts.update(rawDt);
        stepArenaMechanics(s.arena, effDt);
        stepFlippers(s.flippers, effDt);
        stepBossWeakpoint(s.weakpoint, effDt);

        if (s.mode === 'combat' && s.turnActive) {
          if (s.pendingQueue.length > 0) {
            s.launchCooldown -= effDt;
            if (s.launchCooldown <= 0) {
              const kind = s.pendingQueue.shift()!;
              const speed = 530;
              const spread = (Math.random() - 0.5) * 0.04;
              const ang = s.launchAngle + spread;
              s.balls.push({
                id: s.nextBallId++,
                x: LAUNCH_X + Math.cos(ang) * 18,
                y: LAUNCH_Y + Math.sin(ang) * 18,
                vx: Math.cos(ang) * speed,
                vy: Math.sin(ang) * speed,
                radius: 8.5,
                bounces: 0,
                combo: 0,
                damageBoost: 1,
                alive: true,
                kind,
                springUses: 0,
                portalCooldown: 0,
                lavaIgnited: false,
                trail: [],
              });
              s.cannonRecoil = 1;
              s.launchCooldown = 0.22;
              soundEngine.playComboHit(0, 'steel');
            }
          }

          const frame = getPinballFrameSpec(s.frameId);
          const eq = computeEquipmentBonuses(s.ownedEquipment);
          const maxBallsCap = s.coreLevels.prism_core >= 3 ? 6 : 4;
          const maxSpringUses = s.coreLevels.prism_core >= 2 ? 2 : 1;

          for (let i = s.balls.length - 1; i >= 0; i--) {
            if (s.bossHp <= 0 || s.mode !== 'combat' || s.status !== 'playing') break;
            const b = s.balls[i];
            if (!b) continue;

            b.portalCooldown = Math.max(0, b.portalCooldown - effDt);
            b.trail.push({ x: b.x, y: b.y });
            if (b.trail.length > 5) b.trail.shift();

            const gravity = s.bossBlind.id === 'heavy_gravity' ? 875 : 740;
            integrateBall(b, effDt, gravity, 860);
            const wallHit = resolveWallBounds(
              b,
              14,
              BOARD_W - 14,
              142,
              frame.wallBounceRestitution
            );
            if (wallHit) {
              soundEngine.playComboHit(0, 'steel');
              if (frame.wallBounceShieldGain > 0) {
                s.playerShield = Math.min(99, s.playerShield + frame.wallBounceShieldGain);
              }
            }

            // Va chạm với Thanh Đệm Nghiêng vật lý của Khung Pinball (Kim Cương / Pháo Đài / Dung Nham)
            for (let rIdx = 0; rIdx < frame.rails.length; rIdx++) {
              const rail = frame.rails[rIdx];
              const railHit = resolveSegmentBumperCollision(
                b,
                rail.x1,
                rail.y1,
                rail.x2,
                rail.y2,
                rail.restitution
              );
              if (railHit.hit) {
                soundEngine.playComboHit(2, 'lightning');
                s.particles.burst(b.x, b.y, frame.wallHighlight, 6, 120);
              }
            }

            // Cơ Chế Sân Pinball Độc Bản theo từng Boss / Quái (Nấm, Gió, Thanh Chắn, Cổng, Xoáy, Dung Nham!)
            const arenaFx = applyArenaMechanicsToBall(
              b,
              s.arena,
              effDt,
              b.portalCooldown,
              b.lavaIgnited
            );
            if (arenaFx.popBumperHit) {
              const pb = arenaFx.popBumperHit;
              s.turnCombo += 1;
              s.playerShield = Math.min(99, s.playerShield + pb.bonusShield);
              soundEngine.playMerge(2);
              s.particles.burst(pb.x, pb.y, '#FDE047', 12, 180);
              s.texts.spawn(pb.x, pb.y - 18, `NẤM +${pb.bonusDamage}!`, '#FDE047', true);
              dealBossDamage(pb.x, pb.y, pb.bonusDamage, 'arcane', false, 1);
              syncHud();
            }
            if (arenaFx.movingBumperHit) {
              soundEngine.playBossHurt();
              s.particles.burst(b.x, b.y, '#F5B700', 8, 130);
              if (arenaFx.movingBumperBroken) {
                s.juice.triggerHitstop(0.05);
                s.juice.addTrauma(0.4);
                s.texts.spawn(b.x, b.y - 16, 'VỠ THANH CHẮN!', '#FDE047', true);
                dealBossDamage(b.x, b.y, 18, 'arcane', true, 10, true, 25);
                syncHud();
              }
            }
            if (arenaFx.teleportedTo) {
              b.portalCooldown = 0.38;
              b.trail = [];
              soundEngine.playComboHit(6, 'lightning');
              s.particles.burst(arenaFx.teleportedTo.x, arenaFx.teleportedTo.y, '#22D3EE', 14, 170);
              s.texts.spawn(
                arenaFx.teleportedTo.x,
                arenaFx.teleportedTo.y - 18,
                'DỊCH CHUYỂN!',
                '#67E8F9',
                true
              );
              if (s.bossHp > 0) {
                dealBossDamage(
                  arenaFx.teleportedTo.x,
                  arenaFx.teleportedTo.y,
                  10,
                  'lightning',
                  false,
                  2,
                  true
                );
                syncHud();
              }
            }
            if (arenaFx.ignitedByLava) {
              b.lavaIgnited = true;
              s.bossBurn += 2;
              soundEngine.playCritHit();
              s.particles.burst(b.x, b.y, '#F97316', 14, 165);
              s.texts.spawn(b.x, b.y - 18, 'CƯỜNG HÓA LỬA!', '#FB923C', true);
              syncHud();
            }

            // Cần Gạt Pinball chủ động (trái & phải ở đáy bàn y = 540)
            for (const f of [s.flippers.left, s.flippers.right]) {
              const fRes = resolveFlipperBallCollision(b, f, s.flippers.bonusImpulse);
              if (fRes.hit) {
                if (fRes.wasPowerSwing) {
                  soundEngine.playFlipper();
                  s.ultCharge = Math.min(100, s.ultCharge + 8 * s.metaBonuses.ultChargeMult);
                  s.particles.burst(b.x, b.y, '#67E8F9', 10, 175);
                  s.texts.spawn(b.x, b.y - 16, 'GẠT CỨU BI!', '#67E8F9', true);
                  syncHud();
                } else {
                  soundEngine.playComboHit(0, 'steel');
                }
              }
            }

            // Điểm Yếu Di Động của Boss (đập trúng gây sát thương chí mạng xuyên giáp & CHOÁNG +1 lượt!)
            if (s.weakpoint.active && s.bossHp > 0) {
              const wpHit = checkWeakpointHit(b, s.weakpoint);
              if (wpHit.hit) {
                soundEngine.playWeakpointBreak();
                s.juice.triggerHitstop(0.055);
                s.juice.addTrauma(0.42);
                s.particles.burst(s.weakpoint.x, s.weakpoint.y, '#FDE047', 18, 210);
                if (wpHit.broken) {
                  s.bossTurnsLeft += 1;
                  s.ultCharge = Math.min(100, s.ultCharge + 20 * s.metaBonuses.ultChargeMult);
                  s.texts.spawn(
                    s.weakpoint.x,
                    s.weakpoint.y - 16,
                    'PHÁ ĐIỂM YẾU! +1 LƯỢT',
                    '#FDE047',
                    true
                  );
                  dealBossDamage(
                    s.weakpoint.x,
                    s.weakpoint.y,
                    28 + s.wave * 6,
                    'arcane',
                    true,
                    10,
                    true,
                    30
                  );
                } else {
                  s.texts.spawn(s.weakpoint.x, s.weakpoint.y - 14, 'NỨT ĐIỂM YẾU!', '#F59E0B', true);
                  dealBossDamage(s.weakpoint.x, s.weakpoint.y, 14, 'arcane', false, 10, false);
                }
                syncHud();
                if (s.bossHp <= 0 || s.mode !== 'combat' || s.status !== 'playing') break;
              }
            }

            for (let pIdx = 0; pIdx < s.pegs.length; pIdx++) {
              if (s.bossHp <= 0 || s.mode !== 'combat' || s.status !== 'playing') break;
              const peg = s.pegs[pIdx];
              // Chốt đã nổ rỗng trong lượt bắn này sẽ để bi bay xuyên qua (chuẩn Peglin, chống kẹt nảy 1-shot!)
              if (peg.cooldown > 0 || peg.poppedThisVolley) continue;

              const hitResBounce = resolveCirclePegCollision(b, peg.x, peg.y, peg.radius, 0.9, 165);
              if (hitResBounce.hit) {
                peg.cooldown = 0.14;
                peg.hitFlash = 0.24;
                s.turnCombo += 1;
                s.maxCombo = Math.max(s.maxCombo, s.turnCombo);

                // Cổ vật Tụ Điện Đồng Cổ: Đạt 6 Combo xả tia sét 18 DMG xuyên giáp thẳng vào Boss!
                if (
                  eq.combo6LightningDamage > 0 &&
                  !s.combo6TriggeredThisTurn &&
                  s.turnCombo >= 6 &&
                  s.bossHp > 0
                ) {
                  s.combo6TriggeredThisTurn = true;
                  s.texts.spawn(peg.x, peg.y - 22, `TỤ ĐIỆN -${eq.combo6LightningDamage}!`, '#F59E0B', true);
                  dealBossDamage(peg.x, peg.y, eq.combo6LightningDamage, 'lightning', true, 10, true);
                }

                // 1) Xử lý 5 loại Chướng Ngại Boss (cần phá hết độ bền, khi vỡ sẽ nổ rỗng chốt đó luôn)
                if (peg.hazard) {
                  if (peg.hazard === 'web_trap') {
                    b.vx *= 0.68;
                    b.vy *= 0.68;
                  }
                  peg.hazardHp -= 1;
                  soundEngine.playBossHurt();
                  const hzColor =
                    peg.hazard === 'magma_core'
                      ? '#F97316'
                      : peg.hazard === 'ice_block'
                        ? '#38BDF8'
                        : peg.hazard === 'shield_crystal'
                          ? '#C084FC'
                          : '#94A3B8';
                  s.particles.burst(peg.x, peg.y, hzColor, 10, 145);

                  if (peg.hazardHp <= 0) {
                    const broken = peg.hazard;
                    peg.hazard = null;
                    peg.poppedThisVolley = true;
                    if (broken === 'stone_block') {
                      s.gold += 8;
                      s.texts.spawn(peg.x, peg.y - 10, '+8 VÀNG!', '#F5B700', true);
                      soundEngine.playMerge(2);
                    } else if (broken === 'web_trap') {
                      s.gold += 10;
                      s.playerShield = Math.min(99, s.playerShield + 4);
                      s.texts.spawn(peg.x, peg.y - 10, 'ĐỨT TƠ +10V', '#C084FC', true);
                      soundEngine.playMerge(2);
                    } else if (broken === 'shield_crystal') {
                      s.texts.spawn(peg.x, peg.y - 12, 'PHÁ KHIÊN!', '#C084FC', true);
                      dealBossDamage(peg.x, peg.y, 30, 'arcane', true, 10, true, 50);
                    } else if (broken === 'ice_block') {
                      s.texts.spawn(peg.x, peg.y - 12, 'NỔ BĂNG -40!', '#38BDF8', true);
                      dealBossDamage(peg.x, peg.y, 40, 'lightning', true, 10, true);
                    } else if (broken === 'magma_core') {
                      s.texts.spawn(peg.x, peg.y - 12, 'DUNG NHAM -45!', '#F97316', true);
                      dealBossDamage(peg.x, peg.y, 45, 'fire', true, 10, false);
                    }
                  } else {
                    s.texts.spawn(peg.x, peg.y - 8, 'NỨT!', '#CBD5E1', false);
                  }
                  syncHud();
                  continue;
                }

                // 1a) Chốt bị Đóng Băng (Lời nguyền Boss): hit đầu phá lớp băng
                if (peg.frozen) {
                  peg.frozen = false;
                  soundEngine.playBossHurt();
                  s.particles.burst(peg.x, peg.y, '#38BDF8', 12, 165);
                  s.texts.spawn(peg.x, peg.y - 12, 'PHÁ BĂNG!', '#67E8F9', true);
                  syncHud();
                  continue;
                }

                // 1b) Chốt Bom Đếm Ngược: đập trúng để GỠ BOM (+4 Giáp & 14 DMG nổ ngược vào Boss!)
                if (peg.bombTurns > 0) {
                  peg.bombTurns = 0;
                  peg.poppedThisVolley = true;
                  s.playerShield = Math.min(99, s.playerShield + 4);
                  s.ultCharge = Math.min(100, s.ultCharge + 10 * s.metaBonuses.ultChargeMult);
                  soundEngine.playMerge(2);
                  s.particles.burst(peg.x, peg.y, '#4ADE80', 14, 175);
                  s.texts.spawn(peg.x, peg.y - 14, 'GỠ BOM! +14 DMG', '#4ADE80', true);
                  dealBossDamage(peg.x, peg.y, 14, 'fire', true, 2, false);
                  syncHud();
                  continue;
                }

                // Chốt thường nổ rỗng ngay sau cú đập (sang lượt mới tự hồi lại)
                peg.poppedThisVolley = true;
                s.ultCharge = Math.min(100, s.ultCharge + 6 * s.metaBonuses.ultChargeMult);

                // 2) Thưởng từ Chốt Vàng / Chốt Hồi Máu
                if (peg.bonus === 'gold') {
                  s.gold += 4;
                  s.texts.spawn(peg.x, peg.y - 14, '+4V', '#FACC15', false);
                } else if (peg.bonus === 'heal') {
                  s.playerHp = Math.min(s.playerMaxHp, s.playerHp + 4);
                  s.texts.spawn(peg.x, peg.y - 14, '+4 HP', '#FB7185', false);
                }

                // 2b) Phản Ứng Cộng Hưởng Nguyên Tố (Bi x Chốt)
                const reaction = resolveElementalReaction(
                  b.kind,
                  peg.element,
                  s.metaBonuses.reactionDamageMult
                );
                if (reaction && s.bossHp > 0) {
                  soundEngine.playReaction();
                  s.juice.triggerHitstop(0.04);
                  s.juice.addTrauma(0.28);
                  s.ultCharge = Math.min(100, s.ultCharge + 12 * s.metaBonuses.ultChargeMult);
                  s.particles.burst(peg.x, peg.y, reaction.color, 16, 195);
                  s.texts.spawn(
                    peg.x,
                    peg.y - 24,
                    `${reaction.label} +${reaction.bonusDamage}`,
                    reaction.color,
                    true
                  );
                  if (reaction.bonusShield > 0) {
                    s.playerShield = Math.min(99, s.playerShield + reaction.bonusShield);
                  }
                  if (reaction.bonusBurn > 0) {
                    s.bossBurn += reaction.bonusBurn;
                  }
                  if (reaction.pullBallUpward) {
                    b.vy = -Math.max(460, Math.abs(b.vy) * 1.15);
                  }
                  if (reaction.spawnMiniBall && s.balls.length < maxBallsCap) {
                    s.balls.push({
                      id: s.nextBallId++,
                      x: b.x + (b.vx >= 0 ? -12 : 12),
                      y: b.y,
                      vx: -b.vx * 0.85 + (Math.random() - 0.5) * 110,
                      vy: -Math.max(260, Math.abs(b.vy) * 0.8),
                      radius: 8,
                      bounces: 0,
                      combo: b.combo,
                      damageBoost: b.damageBoost,
                      alive: true,
                      kind: 'fire',
                      springUses: b.springUses,
                      portalCooldown: 0.25,
                      lavaIgnited: true,
                      trail: [],
                    });
                  }
                  if (reaction.aoePegCount > 0) {
                    const neighbors = findChainLightningTargets(
                      peg.id,
                      peg.x,
                      peg.y,
                      s.pegs.filter((p) => !p.poppedThisVolley),
                      reaction.aoePegCount,
                      135
                    );
                    neighbors.forEach((nPeg) => {
                      nPeg.hitFlash = 0.3;
                      s.beams.push({
                        x1: peg.x,
                        y1: peg.y,
                        x2: nPeg.x,
                        y2: nPeg.y,
                        color: reaction.color,
                        life: 0.2,
                        maxLife: 0.2,
                        jagged: true,
                      });
                    });
                  }
                  dealBossDamage(
                    peg.x,
                    peg.y,
                    reaction.bonusDamage,
                    peg.element,
                    true,
                    reaction.pierceBossArmor ? 10 : 1,
                    true
                  );
                  if (s.bossHp <= 0 || s.mode !== 'combat' || s.status !== 'playing') {
                    syncHud();
                    break;
                  }
                }

                // 3) Kích hoạt hiệu ứng Chốt cơ bản & Chốt Đột Biến theo công thức roguelike chuẩn + Trang Bị
                soundEngine.playComboHit(s.turnCombo, peg.element);
                s.particles.burst(peg.x, peg.y, ELEMENT_STYLES[peg.element].color, 7, 130);

                const pierce = (b.kind === 'bastion' ? 3 : 0) + eq.bonusPierce;
                const critRoll = Math.max(0, Math.random() - eq.bonusCritChance);

                if (peg.element === 'shield') {
                  const shieldGain = 4 + peg.level * 2 + (b.kind === 'bastion' ? 2 : 0);
                  s.playerShield = Math.min(99, s.playerShield + shieldGain);
                  s.texts.spawn(peg.x, peg.y - 10, `+${shieldGain} Giáp`, '#4ADE80', false);
                  soundEngine.playShield();
                  if (s.bossHp > 0) {
                    const shieldHit = computePinballPegDamage({
                      element: 'shield',
                      pegLevel: peg.level,
                      ballKind: b.kind,
                      comboCount: s.turnCombo,
                      rngValue: critRoll,
                    });
                    dealBossDamage(
                      peg.x,
                      peg.y,
                      shieldHit.damage + eq.flatPegDamage,
                      'shield',
                      shieldHit.isCrit,
                      pierce
                    );
                  }
                } else if (peg.element === 'arcane') {
                  const hitRes = computePinballPegDamage({
                    element: 'arcane',
                    pegLevel: peg.level,
                    ballKind: b.kind,
                    comboCount: s.turnCombo,
                    rngValue: critRoll,
                  });
                  dealBossDamage(
                    peg.x,
                    peg.y,
                    hitRes.damage + eq.flatPegDamage,
                    'arcane',
                    hitRes.isCrit,
                    pierce
                  );

                  if (s.balls.length < maxBallsCap && s.bossHp > 0) {
                    s.balls.push({
                      id: s.nextBallId++,
                      x: b.x + (b.vx >= 0 ? -12 : 12),
                      y: b.y,
                      vx: -b.vx * 0.9 + (Math.random() - 0.5) * 90,
                      vy: Math.min(-180, b.vy - 40),
                      radius: 8.5,
                      bounces: 0,
                      combo: b.combo,
                      damageBoost: b.damageBoost,
                      alive: true,
                      kind: b.kind,
                      springUses: b.springUses,
                      portalCooldown: 0.25,
                      lavaIgnited: b.lavaIgnited,
                      trail: [],
                    });
                    s.texts.spawn(peg.x, peg.y - 16, 'NHÂN BI x2!', '#F5B700', true);
                  }
                } else {
                  const hitRes = computePinballPegDamage({
                    element: peg.element,
                    pegLevel: peg.level,
                    ballKind: b.kind,
                    comboCount: s.turnCombo,
                    rngValue: critRoll,
                  });
                  const lavaMult = b.lavaIgnited ? 1.5 : 1.0;
                  dealBossDamage(
                    peg.x,
                    peg.y,
                    Math.round((hitRes.damage + eq.flatPegDamage) * lavaMult),
                    b.lavaIgnited ? 'fire' : peg.element,
                    hitRes.isCrit || b.lavaIgnited,
                    pierce,
                    peg.element === 'lightning'
                  );

                  // Lõi Lôi Điện / Bi Lôi: Sét lan bậc thang sang các chốt còn nguyên xung quanh
                  if ((peg.element === 'lightning' || b.kind === 'lightning') && s.bossHp > 0) {
                    const maxArcs = s.coreLevels.storm_core >= 2 ? 2 : 1;
                    const activeNeighbors = s.pegs.filter((p) => !p.poppedThisVolley);
                    const targets = findChainLightningTargets(peg.id, peg.x, peg.y, activeNeighbors, maxArcs, 125);
                    targets.forEach((tPeg) => {
                      if (s.bossHp <= 0) return;
                      tPeg.hitFlash = 0.25;
                      s.beams.push({
                        x1: peg.x,
                        y1: peg.y,
                        x2: tPeg.x,
                        y2: tPeg.y,
                        color: '#67E8F9',
                        life: 0.18,
                        maxLife: 0.18,
                        jagged: true,
                      });
                      dealBossDamage(tPeg.x, tPeg.y, 3 + peg.level * 2, 'lightning', false, 1, true);
                    });
                  }

                  // Lõi Hỏa Diệm / Bi Hỏa: Tích tầng Thiêu Đốt
                  if (peg.element === 'fire' || b.kind === 'fire') {
                    const burnAdd =
                      1 +
                      (b.kind === 'fire' ? 1 : 0) +
                      (hitRes.isCrit && s.coreLevels.inferno_core >= 2 ? 2 : 0);
                    s.bossBurn += burnAdd;
                  }

                  // Bi Giáp Gai cộng thêm +2 Giáp mỗi chốt đập trúng
                  if (b.kind === 'bastion') {
                    s.playerShield = Math.min(99, s.playerShield + 2);
                  }
                }
                syncHud();
              }
            }

            if (s.bossHp <= 0 || s.mode !== 'combat' || s.status !== 'playing') break;

            // 4) Kiểm tra 3 khay đáy động theo từng Khung Pinball + Cổ Vật
            if (b.y > 582) {
              const leftEnd = BOARD_W * frame.springStartRatio;
              const rightStart = BOARD_W * frame.springEndRatio;

              if (b.x >= leftEnd && b.x <= rightStart && b.springUses < maxSpringUses) {
                b.y = 576;
                const baseBoost =
                  s.coreLevels.prism_core >= 2 ? -680 : s.coreLevels.prism_core >= 1 ? -640 : -580;
                b.vy = baseBoost - frame.springExtraBoost - eq.springBoostBonus;
                b.vx = (Math.random() - 0.5) * 230;
                b.springUses += 1;
                if (eq.springBurnStacks > 0) {
                  s.bossBurn += eq.springBurnStacks;
                }
                if (eq.springShieldGain > 0) {
                  s.playerShield = Math.min(99, s.playerShield + eq.springShieldGain);
                }
                soundEngine.playMerge(2);
                s.particles.burst(b.x, 582, frame.wallAccent, 12, 160);
                s.texts.spawn(
                  b.x,
                  562,
                  eq.springBurnStacks > 0 ? 'LÒ XO +ĐỐT!' : 'LÒ XO!',
                  '#F5B700',
                  true
                );
              } else if (
                eq.lowComboSafetySave &&
                !s.clockGearUsedThisTurn &&
                s.turnCombo < 5
              ) {
                // Bánh Răng Thần Tốc: Cứu 1 cú bắn lệch tay khi Combo < 5!
                s.clockGearUsedThisTurn = true;
                b.y = 574;
                b.vy = -610;
                b.vx = (BOARD_W / 2 - b.x) * 1.1;
                soundEngine.playMerge(3);
                s.particles.burst(b.x, 582, '#FDE047', 14, 170);
                s.texts.spawn(b.x, 558, 'CỨU BI!', '#FDE047', true);
              } else {
                const isSideCrit = b.x < leftEnd || b.x > rightStart;
                if (isSideCrit) {
                  const burst = Math.round(
                    computeGateBurstDamage(s.turnCombo, s.coreLevels.prism_core) *
                      frame.gateDamageBonusMult
                  );
                  soundEngine.playCritHit();
                  dealBossDamage(b.x, 582, burst, 'fire', true, 1);
                  if (s.coreLevels.prism_core >= 3) {
                    s.gold += 6;
                    s.texts.spawn(b.x, 554, '+6 VÀNG', '#FDE047', true);
                  }
                }
                s.balls.splice(i, 1);
                syncHud();
              }
            }
          }

          // 5) Kết thúc lượt bắn -> Găng Tay Nam Châm (+Vàng) -> Kích Thiêu Đốt -> Đếm ngược lượt Boss
          if (s.pendingQueue.length === 0 && s.balls.length === 0 && s.bossHp > 0 && s.mode === 'combat') {
            if (!s.bossAttackPending) {
              if (eq.endTurnGold > 0) {
                s.gold += eq.endTurnGold;
                s.texts.spawn(BOARD_W - 72, 166, `+${eq.endTurnGold}V NAM CHÂM`, '#F5B700', false);
              }
              if (s.bossBurn > 0) {
                const burnRes = resolveBurnTick(s.bossBurn, s.coreLevels.inferno_core);
                s.bossBurn = burnRes.remainingStacks;
                if (burnRes.damage > 0) {
                  s.texts.spawn(BOARD_W / 2, 76, `THIÊU ĐỐT -${burnRes.damage}`, '#F97316', true);
                  dealBossDamage(BOARD_W / 2, 118, burnRes.damage, 'fire', false, 10, false);
                }
              }

              if (s.bossHp > 0 && s.mode === 'combat') {
                // Đếm ngược & kích nổ các Chốt Bom chưa được gỡ cuối lượt!
                for (let bIdx = 0; bIdx < s.pegs.length; bIdx++) {
                  const bp = s.pegs[bIdx];
                  if (bp.bombTurns > 0) {
                    bp.bombTurns -= 1;
                    if (bp.bombTurns <= 0) {
                      const boomDmg = 12 + (s.stakeLevel >= 4 ? 4 : 0);
                      const boomRes = applyIncomingPlayerDamage(s.playerHp, s.playerShield, boomDmg);
                      s.playerHp = boomRes.hp;
                      s.playerShield = boomRes.shield;
                      soundEngine.playPlayerHurt();
                      s.juice.addTrauma(0.5);
                      s.particles.burst(bp.x, bp.y, '#EF4444', 20, 200);
                      s.texts.spawn(
                        bp.x,
                        bp.y - 14,
                        boomRes.hpLost > 0 ? `BOM NỔ -${boomRes.hpLost}!` : 'ĐỠ BOM!',
                        boomRes.hpLost > 0 ? '#EF4444' : '#4ADE80',
                        true
                      );
                    }
                  }
                }
                if (s.playerHp <= 0) {
                  finishRun(false);
                } else {
                  s.turnNumber += 1;
                  s.bossTurnsLeft -= 1;
                  s.flippers.charges = s.flippers.maxCharges;

                  // Boss Blind: Mưa Bom Đếm Ngược thả thêm bom mỗi 2 lượt
                  if (s.bossBlind.id === 'bomb_barrage' && s.turnNumber % 2 === 0) {
                    spawnBombPeg(s.pegs, s.turnNumber * 7 + s.wave * 3, 2);
                  }
                  // Hồi Điểm Yếu Di Động khi Boss chuẩn bị ra đòn lượt kế tiếp!
                  if (
                    s.bossTurnsLeft === 1 &&
                    (s.encounterTier === 'boss' || s.encounterTier === 'elite') &&
                    !s.weakpoint.active
                  ) {
                    s.weakpoint = createBossWeakpoint(
                      BOARD_W,
                      true,
                      s.encounterTier === 'boss' && s.stakeLevel >= 4 ? 2 : 1
                    );
                  }

                  if (s.bossTurnsLeft <= 0) {
                    s.bossAttackPending = true;
                    s.bossAttackDelay = 0.5;
                    s.bossTelegraphFlash = 0.5;
                    soundEngine.playBossHurt();
                  } else {
                    advanceArenaMechanicsTurn(s.arena);
                    s.pegs.forEach((p) => {
                      if (p.poppedThisVolley) {
                        p.poppedThisVolley = false;
                        p.hitFlash = 0.22;
                      }
                    });
                    s.turnActive = false;
                  }
                  syncHud();
                }
              }
            } else {
              s.bossAttackDelay -= effDt;
              if (s.bossAttackDelay <= 0) {
                if (s.bossHp > 0) {
                  const intent = computeBossNextIntent(
                    s.boss,
                    1,
                    s.bossEnraged,
                    s.bossSteamStacks
                  );

                  // Kỹ năng đặc trưng từng Boss trước/trong khi ra đòn
                  if (s.boss.specialAbility === 'shock_drain' && s.playerShield > 0) {
                    const drained = Math.max(2, Math.floor(s.playerShield * 0.3));
                    s.playerShield = Math.max(0, s.playerShield - drained);
                    s.texts.spawn(BOARD_W / 2, 146, `GIẬT RÚT -${drained} GIÁP`, '#22D3EE', false);
                  }

                  const res = applyIncomingPlayerDamage(
                    s.playerHp,
                    s.playerShield,
                    intent.effectiveDamage
                  );
                  s.playerHp = res.hp;
                  s.playerShield = res.shield;

                  // Lời Nguyền Boss Blind kích hoạt khi Boss tấn công!
                  if (s.bossBlind.id === 'frost_lock') {
                    const fz = freezeRandomPegs(s.pegs, 2, s.turnNumber * 11);
                    if (fz > 0) {
                      s.texts.spawn(BOARD_W / 2, 162, `PHONG ẤN ${fz} BĂNG!`, '#38BDF8', true);
                    }
                  } else if (s.bossBlind.id === 'shield_siphon') {
                    s.bossShield = Math.min(160, s.bossShield + 18);
                    s.texts.spawn(BOARD_W / 2, 64, 'HÚT +18 KHIÊN!', '#A78BFA', true);
                  } else if (s.bossBlind.id === 'gold_tax' && res.hpLost > 0) {
                    const stolen = Math.min(s.gold, 4);
                    if (stolen > 0) {
                      s.gold -= stolen;
                      s.texts.spawn(BOARD_W / 2, 158, `THUẾ LÒ -${stolen}V!`, '#FACC15', false);
                    }
                  }

                  // Boss tự tạo Khiên / thả Hazard / Tăng Áp / Bom áp lực
                  if (s.boss.bossShieldGain > 0 && !(s.boss.specialAbility === 'dual_phase' && s.bossEnraged)) {
                    s.bossShield = Math.min(160, s.bossShield + s.boss.bossShieldGain);
                    s.texts.spawn(BOARD_W / 2, 72, `BOSS +${s.boss.bossShieldGain} KHIÊN`, '#C084FC', true);
                  }
                  if (s.encounterTier === 'boss' && (s.stakeLevel >= 2 || s.bossEnraged)) {
                    spawnBombPeg(s.pegs, s.turnNumber * 13 + s.wave, 2);
                  }
                  if (s.boss.specialAbility === 'spawn_web') {
                    spawnExtraHazard(s.pegs, 'web_trap', s.turnNumber);
                  } else if (s.boss.specialAbility === 'magma_drop') {
                    spawnExtraHazard(s.pegs, 'magma_core', s.turnNumber);
                  } else if (s.boss.specialAbility === 'freeze_pegs') {
                    spawnExtraHazard(s.pegs, 'ice_block', s.turnNumber);
                  } else if (s.boss.specialAbility === 'steam_overclock') {
                    s.bossSteamStacks += 1;
                    s.texts.spawn(BOARD_W / 2, 72, 'TĂNG ÁP +5 DMG!', '#F59E0B', true);
                  }

                  // Reset nhịp đếm ngược Boss & bật lại Điểm Yếu cho chu kỳ sau
                  s.bossTurnsLeft = s.bossEnraged
                    ? Math.max(1, s.boss.turnInterval - 1)
                    : s.boss.turnInterval;
                  if (s.encounterTier === 'boss' || s.encounterTier === 'elite') {
                    s.weakpoint = createBossWeakpoint(
                      BOARD_W,
                      true,
                      s.encounterTier === 'boss' && s.stakeLevel >= 4 ? 2 : 1
                    );
                  }

                  soundEngine.playPlayerHurt();
                  s.juice.addTrauma(0.55);
                  s.particles.burst(BOARD_W / 2, 136, '#EF4444', 18, 175);
                  s.texts.spawn(
                    BOARD_W / 2,
                    124,
                    res.hpLost > 0 ? `-${res.hpLost} HP` : 'ĐỠ TRỌN!',
                    res.hpLost > 0 ? '#F87171' : '#4ADE80',
                    res.hpLost > 0
                  );

                  // Phản đòn Giáp Gai Lv2+
                  const thorns = resolveThornsDamage(res.absorbed, s.coreLevels.bastion_core);
                  if (thorns > 0 && s.bossHp > 0) {
                    s.texts.spawn(BOARD_W / 2, 86, `GIÁP GAI -${thorns}!`, '#4ADE80', true);
                    dealBossDamage(BOARD_W / 2, 130, thorns, 'shield', true, 10, false);
                  }

                  if (s.playerHp <= 0) {
                    finishRun(false);
                  }
                }
                advanceArenaMechanicsTurn(s.arena);
                s.pegs.forEach((p) => {
                  if (p.poppedThisVolley) {
                    p.poppedThisVolley = false;
                    p.hitFlash = 0.22;
                  }
                });
                s.bossAttackPending = false;
                s.turnActive = false;
                syncHud();
              }
            }
          }
        }

        // === 16-BIT PIXEL ART RENDER ===
        const feverActive = isFeverActive(s.turnCombo, s.coreLevels.storm_core);
        const animFrame = Math.floor(now / 360) % 2;
        const torchFrame = Math.floor(now / 180) % 2;

        ctx.imageSmoothingEnabled = false;
        ctx.save();
        ctx.clearRect(0, 0, BOARD_W, BOARD_H);
        ctx.translate(Math.round(shakeX), Math.round(shakeY));

        // 1. Nền Đấu Trường Lò Rèn 16-bit + tường gạch (đã pre-bake 1:1 ra offscreen canvas)
        if (arenaBakedRef.current) {
          ctx.drawImage(arenaBakedRef.current, 0, 0);
        } else {
          ctx.fillStyle = '#0D1018';
          ctx.fillRect(0, 0, BOARD_W, BOARD_H);
        }

        // Phủ sắc tầng hầm theo từng Boss
        ctx.fillStyle = s.boss.biomeTint;
        ctx.fillRect(14, 142, BOARD_W - 28, 438);

        // Mạch năng lượng khi đã cấy ít nhất 1 Lõi Đột Biến
        const totalCoreLvls = Object.values(s.coreLevels).reduce((a, b) => a + b, 0);
        if (totalCoreLvls > 0) {
          ctx.fillStyle = s.dominantAccent;
          ctx.globalAlpha = feverActive ? 0.28 : 0.14;
          ctx.fillRect(208, 186, 4, 386);
          ctx.fillRect(92, 314, 236, 4);
          ctx.fillRect(92, 446, 236, 4);
          ctx.globalAlpha = 1;
        }

        // 3. Khoang Boss 16-bit (0..142) với Đuốc lửa 2 frame
        ctx.fillStyle = s.bossEnraged ? 'rgba(48, 14, 24, 0.82)' : 'rgba(16, 20, 32, 0.72)';
        ctx.fillRect(0, 0, BOARD_W, 142);

        // 2 Đuốc lửa pixel bập bùng hai bên khoang Boss
        drawPixelSprite(ctx, TORCH_FRAMES[torchFrame], TORCH_PALETTE, 30, 58, 3);
        drawPixelSprite(ctx, TORCH_FRAMES[1 - torchFrame], TORCH_PALETTE, BOARD_W - 30, 58, 3);

        // Thanh chắn ngang ngăn Khoang Boss và Bàn Chốt
        ctx.fillStyle = s.bossEnraged ? '#EF4444' : '#334155';
        ctx.fillRect(0, 138, BOARD_W, 4);

        if (s.bossTelegraphFlash > 0) {
          ctx.fillStyle = `rgba(239, 68, 68, ${0.26 + (Math.floor(now / 85) % 2) * 0.16})`;
          ctx.fillRect(0, 0, BOARD_W, 138);
        }

        // Vẽ 20x16 Boss Pixel Art hoạt ảnh 2 frame (scale 3.5 -> 70x56px sắc nét!)
        const bossBundle = BOSS_SPRITE_ATLAS[s.boss.spriteKey];
        const bossBobY = animFrame === 0 ? 0 : -2;
        drawPixelSprite(
          ctx,
          bossBundle.frames[animFrame],
          bossBundle.palette,
          BOARD_W / 2,
          47 + bossBobY,
          3.5,
          s.bossHitFlash > 0 ? '#FFFFFF' : undefined
        );

        // Thanh máu Boss + Thanh Khiên Boss kiểu 16-bit
        const barW = 284;
        const barX = Math.round((BOARD_W - barW) / 2);
        const barY = 86;
        ctx.fillStyle = '#090C12';
        ctx.fillRect(barX - 2, barY - 2, barW + 4, 20);
        ctx.fillStyle = '#1B2233';
        ctx.fillRect(barX, barY, barW, 16);
        ctx.fillStyle = '#FDE047';
        ctx.fillRect(barX, barY, Math.round(barW * Math.max(0, s.bossGhostHp / s.boss.maxHp)), 16);
        ctx.fillStyle = '#E84855';
        ctx.fillRect(barX, barY, Math.round(barW * Math.max(0, s.bossHp / s.boss.maxHp)), 16);
        // Highlight cạnh trên thanh máu
        ctx.fillStyle = 'rgba(255,255,255,0.24)';
        ctx.fillRect(barX, barY, Math.round(barW * Math.max(0, s.bossHp / s.boss.maxHp)), 3);

        // Lớp Khiên Boss phủ phía dưới cạnh thanh máu nếu Boss có Khiên
        if (s.bossShield > 0) {
          const shieldW = Math.min(barW, Math.round(barW * (s.bossShield / 100)));
          ctx.fillStyle = '#A855F7';
          ctx.fillRect(barX, barY + 12, shieldW, 4);
        }

        ctx.font = '700 11px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineWidth = 3;
        ctx.strokeStyle = '#090C12';
        const shieldTxt = s.bossShield > 0 ? ` (+${Math.ceil(s.bossShield)}K)` : '';
        const bossLabel = `${s.boss.name} · ${Math.ceil(s.bossHp)}/${s.boss.maxHp}${shieldTxt}`;
        ctx.strokeText(bossLabel, BOARD_W / 2, barY + 8);
        ctx.fillStyle = '#FFFFFF';
        ctx.fillText(bossLabel, BOARD_W / 2, barY + 8);

        // Dòng Ý Định & Đếm Ngược Lượt Boss (tâm điểm chiến thuật game thật!)
        const liveIntent = computeBossNextIntent(s.boss, s.bossTurnsLeft, s.bossEnraged, s.bossSteamStacks);
        const intentBg = liveIntent.isDangerNow ? '#45121B' : '#131A2B';
        const intentBorder = liveIntent.isDangerNow ? '#EF4444' : '#334155';
        ctx.fillStyle = intentBg;
        ctx.fillRect(barX, 110, barW, 20);
        ctx.strokeStyle = intentBorder;
        ctx.lineWidth = 2;
        ctx.strokeRect(barX, 110, barW, 20);

        ctx.font = '700 10px "Chakra Petch", sans-serif';
        ctx.fillStyle = liveIntent.isDangerNow ? '#FCA5A5' : '#CBD5E1';
        const burnNote = s.bossBurn > 0 ? ` · ĐỐT ${s.bossBurn}` : '';
        const armorNote = s.boss.armorFlat > 0 ? ` · GIÁP ${s.boss.armorFlat}` : '';
        ctx.fillText(`${liveIntent.label}${armorNote}${burnNote}`, BOARD_W / 2, 120);

        const activeFrame = getPinballFrameSpec(s.frameId);
        const eqRender = computeEquipmentBonuses(s.ownedEquipment);

        // Viền phát sáng theo Khung Bàn hoặc Nộ Lò Rèn / Chế Độ Lò Rèn
        if (feverActive || s.mode === 'forge') {
          ctx.strokeStyle = s.mode === 'forge' ? '#22D3EE' : activeFrame.borderGlow;
          ctx.lineWidth = 4;
          ctx.strokeRect(14, 144, BOARD_W - 28, 434);
        } else {
          ctx.strokeStyle = activeFrame.wallHighlight;
          ctx.globalAlpha = 0.45;
          ctx.lineWidth = 2;
          ctx.strokeRect(14, 144, BOARD_W - 28, 434);
          ctx.globalAlpha = 1;
        }

        // Gắn 4 ổ Lõi Đột Biến Pixel 14x14 trực tiếp trên viền trên của khung máy Pinball khi đã kích hoạt!
        const activeCoreIds = MUTATION_CORES.filter((c) => s.coreLevels[c.id] > 0);
        activeCoreIds.forEach((core, idx) => {
          const coreSpr = CORE_SPRITE_ATLAS[core.id];
          const cx = idx < 2 ? 32 + idx * 28 : BOARD_W - 32 - (idx - 2) * 28;
          const cy = 166;
          ctx.fillStyle = '#090C12';
          ctx.fillRect(cx - 12, cy - 12, 24, 24);
          ctx.strokeStyle = core.accent;
          ctx.lineWidth = 1.5;
          ctx.strokeRect(cx - 12, cy - 12, 24, 24);
          drawPixelSprite(ctx, coreSpr.frames[animFrame], coreSpr.palette, cx, cy, 1.4);
        });

        // Vẽ các Thanh Đệm Nghiêng 16-bit Pixel Art của Khung Pinball đang lắp!
        for (let rIdx = 0; rIdx < activeFrame.rails.length; rIdx++) {
          const rail = activeFrame.rails[rIdx];
          drawPixelPinballRail(
            ctx,
            rail.x1,
            rail.y1,
            rail.x2,
            rail.y2,
            activeFrame.wallAccent,
            activeFrame.wallHighlight
          );
        }

        // Vẽ 6 Cơ Chế Sân Đấu Độc Bản (Gió, Xoáy, Dung Nham, Cổng Dịch Chuyển, Nấm Pinball, Thanh Chắn)
        drawArenaMechanicsPixel(ctx, s.arena, now);

        // Vẽ Điểm Yếu Di Động của Boss & 2 Cần Gạt Pinball Chủ Động ở đáy bàn!
        drawBossWeakpointPixel(ctx, s.weakpoint, now);
        drawPixelFlippers(ctx, s.flippers, now);

        // Chỉ báo Combo
        if (s.turnCombo > 0) {
          ctx.font = '700 12px "JetBrains Mono", monospace';
          ctx.textAlign = 'left';
          ctx.fillStyle = feverActive ? '#FDE047' : '#CBD5E1';
          ctx.fillText(
            feverActive ? `NỘ x1.25 · ${s.turnCombo}x` : `COMBO ${s.turnCombo}x`,
            24,
            activeCoreIds.length > 0 ? 192 : 162
          );
        }

        // 4. Đường ngắm chấm vuông phản xạ 1 nhịp + Pháo bắn Pixel Art xoay theo hướng ngắm!
        if (!s.turnActive && s.mode === 'combat') {
          const preview = computeAimPreview(
            LAUNCH_X,
            LAUNCH_Y,
            s.aimAngle,
            8.5,
            16,
            BOARD_W - 16,
            578,
            s.pegs.filter((p) => !p.poppedThisVolley),
            400,
            Math.round(88 * eqRender.aimBounceMult)
          );
          for (let seg = 0; seg < preview.points.length - 1; seg++) {
            const p0 = preview.points[seg];
            const p1 = preview.points[seg + 1];
            const dist = Math.hypot(p1.x - p0.x, p1.y - p0.y);
            const steps = Math.max(1, Math.floor(dist / 12));
            for (let k = 1; k <= steps; k++) {
              const t = k / steps;
              const px = p0.x + (p1.x - p0.x) * t;
              const py = p0.y + (p1.y - p0.y) * t;
              drawPixelSquare(ctx, px, py, seg === 0 ? 4 : 3, seg === 0 ? '#F5B700' : '#67E8F9');
            }
          }
          if (preview.points.length >= 2) {
            const hit = preview.points[1];
            ctx.strokeStyle = preview.hitType === 'peg' ? '#22D3EE' : '#F5B700';
            ctx.lineWidth = 2;
            ctx.strokeRect(Math.round(hit.x - 6), Math.round(hit.y - 6), 12, 12);
          }
        }

        drawPixelCannon(ctx, LAUNCH_X, LAUNCH_Y, s.aimAngle, activeFrame.wallAccent, s.cannonRecoil);

        // 5. Ba Khay Đáy Pixel động theo tỉ lệ của Khung Pinball!
        const gateY = 580;
        const gateH = 34;
        const midX = Math.round(BOARD_W * activeFrame.springStartRatio);
        const rightX = Math.round(BOARD_W * activeFrame.springEndRatio);
        const leftW = Math.max(40, midX - 14);
        const midW = Math.max(40, rightX - midX);
        const rightW = Math.max(40, BOARD_W - 14 - rightX);

        ctx.fillStyle = activeFrame.gateDamageBonusMult > 1 ? '#3B1418' : '#2A161F';
        ctx.fillRect(14, gateY, leftW, gateH);
        ctx.fillRect(rightX, gateY, rightW, gateH);
        ctx.strokeStyle = activeFrame.gateDamageBonusMult > 1 ? '#F97316' : '#E84855';
        ctx.lineWidth = 2;
        ctx.strokeRect(14, gateY, leftW, gateH);
        ctx.strokeRect(rightX, gateY, rightW, gateH);

        ctx.fillStyle = '#2C2210';
        ctx.fillRect(midX, gateY, midW, gateH);
        ctx.strokeStyle = activeFrame.wallAccent;
        ctx.strokeRect(midX, gateY, midW, gateH);

        const sideText =
          s.coreLevels.prism_core >= 3
            ? 'CRIT +6V'
            : activeFrame.gateDamageBonusMult > 1
              ? 'CRIT +35%'
              : s.coreLevels.prism_core >= 1
                ? 'CRIT +'
                : 'ĐÒN +';
        const midText =
          s.coreLevels.prism_core >= 2
            ? 'LÒ XO x2'
            : activeFrame.springExtraBoost >= 60
              ? 'SIÊU HẤT'
              : 'LÒ XO';

        ctx.font = '700 11px "Chakra Petch", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#FCA5A5';
        ctx.fillText(sideText, 14 + leftW / 2, gateY + gateH / 2);
        ctx.fillText(sideText, rightX + rightW / 2, gateY + gateH / 2);
        ctx.fillStyle = '#FDE047';
        ctx.fillText(midText, midX + midW / 2, gateY + gateH / 2);

        // 6. Vẽ 12 loại Chốt & Chướng Ngại Pixel 11x11 (scale 2.6 = ~29x29px)
        for (let i = 0; i < s.pegs.length; i++) {
          const peg = s.pegs[i];
          const flash = peg.hitFlash > 0;

          if (s.mode === 'forge' && !peg.hazard) {
            ctx.strokeStyle = 'rgba(34, 211, 238, 0.55)';
            ctx.lineWidth = 2;
            ctx.strokeRect(peg.x - 16, peg.y - 16, 32, 32);
          }

          if (peg.hazard) {
            const hMat =
              peg.hazard === 'magma_core'
                ? PEG_SPRITE_MAGMA
                : peg.hazard === 'ice_block'
                  ? PEG_SPRITE_ICE
                  : peg.hazard === 'web_trap'
                    ? PEG_SPRITE_WEB
                    : peg.hazard === 'shield_crystal'
                      ? PEG_SPRITE_CRYSTAL
                      : PEG_SPRITE_STONE;
            const hPal =
              peg.hazard === 'magma_core'
                ? PEG_PALETTES.magma
                : peg.hazard === 'ice_block'
                  ? PEG_PALETTES.ice
                  : peg.hazard === 'web_trap'
                    ? PEG_PALETTES.web
                    : peg.hazard === 'shield_crystal'
                      ? PEG_PALETTES.crystal
                      : PEG_PALETTES.stone;
            drawPixelSprite(ctx, hMat, hPal, peg.x, peg.y, 2.7, flash ? '#FFFFFF' : undefined);
            ctx.font = '700 10px "JetBrains Mono", monospace';
            ctx.fillStyle = '#FFFFFF';
            ctx.strokeStyle = '#090C12';
            ctx.lineWidth = 3;
            ctx.strokeText(`${peg.hazardHp}`, peg.x, peg.y + 1);
            ctx.fillText(`${peg.hazardHp}`, peg.x, peg.y + 1);
            continue;
          }

          // Chốt đã nổ trong lượt bắn này hiện thành ổ chốt rỗng pixel (sang lượt mới hồi lại)
          if (peg.poppedThisVolley) {
            ctx.strokeStyle = 'rgba(148, 163, 184, 0.34)';
            ctx.lineWidth = 2;
            ctx.strokeRect(peg.x - 9, peg.y - 9, 18, 18);
            ctx.fillStyle = 'rgba(148, 163, 184, 0.28)';
            ctx.fillRect(peg.x - 2, peg.y - 2, 4, 4);
            continue;
          }

          let mat = PEG_SPRITE_BASIC;
          let pal: Record<string, string> = PEG_PALETTES.basic;
          if (peg.element === 'lightning') {
            mat = PEG_SPRITE_LIGHTNING;
            pal = PEG_PALETTES.lightning;
          } else if (peg.element === 'fire') {
            mat = PEG_SPRITE_FIRE;
            pal = PEG_PALETTES.fire;
          } else if (peg.element === 'shield') {
            mat = PEG_SPRITE_SHIELD;
            pal = PEG_PALETTES.shield;
          } else if (peg.element === 'arcane') {
            mat = PEG_SPRITE_SPLIT;
            pal = PEG_PALETTES.split;
          } else if (peg.bonus === 'gold') {
            mat = PEG_SPRITE_GOLD;
            pal = PEG_PALETTES.gold_peg;
          } else if (peg.bonus === 'heal') {
            mat = PEG_SPRITE_HEAL;
            pal = PEG_PALETTES.heal_peg;
          }

          drawPixelSprite(ctx, mat, pal, peg.x, peg.y, 2.6, flash ? '#FFFFFF' : undefined);
          ctx.globalAlpha = 1;

          // Lớp phủ Chốt Đóng Băng (Băng Giá Phong Ấn)
          if (peg.frozen) {
            ctx.fillStyle = 'rgba(56, 189, 248, 0.36)';
            ctx.fillRect(Math.round(peg.x - 15), Math.round(peg.y - 15), 30, 30);
            ctx.strokeStyle = '#67E8F9';
            ctx.lineWidth = 2;
            ctx.strokeRect(Math.round(peg.x - 15), Math.round(peg.y - 15), 30, 30);
          }

          // Chốt Bom Đếm Ngược đỏ nhấp nháy
          if (peg.bombTurns > 0) {
            const blink = Math.floor(now / 150) % 2 === 0;
            ctx.fillStyle = blink ? 'rgba(239, 68, 68, 0.88)' : 'rgba(153, 27, 27, 0.88)';
            ctx.fillRect(Math.round(peg.x - 13), Math.round(peg.y - 13), 26, 26);
            ctx.strokeStyle = blink ? '#FDE047' : '#EF4444';
            ctx.lineWidth = 2;
            ctx.strokeRect(Math.round(peg.x - 13), Math.round(peg.y - 13), 26, 26);
            ctx.font = '700 12px "JetBrains Mono", monospace';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.strokeStyle = '#090C12';
            ctx.lineWidth = 3;
            ctx.strokeText(`${peg.bombTurns}`, peg.x, peg.y + 1);
            ctx.fillStyle = '#FFFFFF';
            ctx.fillText(`${peg.bombTurns}`, peg.x, peg.y + 1);
          }

          // Sao nâng cấp Lv2 / Lv3
          if (peg.level > 1 && peg.bombTurns === 0) {
            for (let st = 0; st < peg.level; st++) {
              const sx = peg.x - ((peg.level - 1) * 7) / 2 + st * 7;
              ctx.fillStyle = '#090C12';
              ctx.fillRect(Math.round(sx - 3), peg.y - 22, 6, 6);
              ctx.fillStyle = '#FDE047';
              ctx.fillRect(Math.round(sx - 2), peg.y - 21, 4, 4);
            }
          }
        }

        // 7. Vẽ Tia Công Kích / Tia Sét Bậc Thang Pixel
        for (let i = 0; i < s.beams.length; i++) {
          const bm = s.beams[i];
          ctx.globalAlpha = Math.max(0, bm.life / bm.maxLife);
          if (bm.jagged) {
            drawPixelLightning(ctx, bm.x1, bm.y1, bm.x2, bm.y2, bm.color, 3);
          } else {
            ctx.strokeStyle = bm.color;
            ctx.lineWidth = 4;
            ctx.beginPath();
            ctx.moveTo(Math.round(bm.x1), Math.round(bm.y1));
            ctx.lineTo(Math.round(bm.x2), Math.round(bm.y2));
            ctx.stroke();
          }
        }
        ctx.globalAlpha = 1;

        // 8. Vẽ Bi Pixel 9x9 + Đuôi ô vuông pixel
        for (let i = 0; i < s.balls.length; i++) {
          const b = s.balls[i];
          const spec = BALL_TYPE_SPECS[b.kind];
          for (let t = 0; t < b.trail.length; t++) {
            const pt = b.trail[t];
            const ratio = (t + 1) / (b.trail.length + 1);
            ctx.globalAlpha = ratio * 0.5;
            drawPixelSquare(ctx, pt.x, pt.y, Math.max(3, Math.round(9 * ratio)), spec.color);
          }
          ctx.globalAlpha = 1;
          const bPal =
            b.kind === 'lightning'
              ? BALL_PALETTES.lightning
              : b.kind === 'fire'
                ? BALL_PALETTES.fire
                : b.kind === 'bastion'
                  ? BALL_PALETTES.bastion
                  : BALL_PALETTES.basic;
          drawPixelSprite(ctx, BALL_SPRITE_9X9, bPal, b.x, b.y, 2.2);
        }

        // 9. Hạt nổ vuông pixel
        for (let i = 0; i < s.particles.slots.length; i++) {
          const p = s.particles.slots[i];
          if (!p.active) continue;
          ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
          drawPixelSquare(ctx, p.x, p.y, Math.max(3, Math.round(p.size * 1.4)), p.color);
        }
        ctx.globalAlpha = 1;

        s.texts.draw(ctx);
        ctx.restore();
      }

      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [syncHud]);

  const toWorldPoint = (clientX: number, clientY: number): Vec2 => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: LAUNCH_X, y: LAUNCH_Y + 80 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * BOARD_W,
      y: ((clientY - rect.top) / rect.height) * BOARD_H,
    };
  };

  const updateAimFromPointer = (clientX: number, clientY: number) => {
    const pt = toWorldPoint(clientX, clientY);
    const angle = Math.atan2(Math.max(22, pt.y - LAUNCH_Y), pt.x - LAUNCH_X);
    const clamped = Math.max(0.24, Math.min(Math.PI - 0.24, angle));
    simRef.current.aimAngle = clamped;
    return clamped;
  };

  const handleForgeCanvasClick = (clientX: number, clientY: number) => {
    const s = simRef.current;
    if (s.mode !== 'forge') return;
    const pt = toWorldPoint(clientX, clientY);
    const hitPeg = s.pegs.find((p) => !p.hazard && Math.hypot(p.x - pt.x, p.y - pt.y) <= p.radius + 10);
    if (!hitPeg) {
      setForgeNotice('Hãy chạm trực tiếp vào một chốt trên bàn để rèn nâng cấp!');
      return;
    }

    if (forgeTool === 'upgrade') {
      const cost = hitPeg.level === 1 ? 15 : 25;
      if (hitPeg.level >= 3) {
        setForgeNotice('Chốt này đã đạt tối đa 3 sao!');
        return;
      }
      if (s.gold < cost) {
        setForgeNotice(`Cần ${cost} Vàng để nâng chốt lên Cấp ${hitPeg.level + 1}.`);
        return;
      }
      s.gold -= cost;
      hitPeg.level = (hitPeg.level + 1) as ItemLevel;
      hitPeg.hitFlash = 0.4;
      soundEngine.playMerge(hitPeg.level);
      s.particles.burst(hitPeg.x, hitPeg.y, '#FDE047', 16, 160);
      s.texts.spawn(hitPeg.x, hitPeg.y - 12, `LV.${hitPeg.level}!`, '#FDE047', true);
      setForgeNotice(`Đã nâng chốt lên Cấp ${hitPeg.level}!`);
      syncHud();
      return;
    }

    const targetEl: ElementKind =
      forgeTool === 'to_lightning'
        ? 'lightning'
        : forgeTool === 'to_fire'
          ? 'fire'
          : forgeTool === 'to_split'
            ? 'arcane'
            : 'shield';
    const cost = 14;
    if (s.gold < cost) {
      setForgeNotice(`Cần ${cost} Vàng để cấy đột biến cho chốt này.`);
      return;
    }
    s.gold -= cost;
    hitPeg.element = targetEl;
    hitPeg.hitFlash = 0.35;
    soundEngine.playComboHit(5, targetEl);
    s.particles.burst(hitPeg.x, hitPeg.y, ELEMENT_STYLES[targetEl].color, 14, 150);
    setForgeNotice(`Đã đột biến chốt sang hệ ${ELEMENT_STYLES[targetEl].label}!`);
    syncHud();
  };

  const handlePickMutationCore = (core: MutationCoreSpec) => {
    const s = simRef.current;
    const res = applyMutationCore(s.pegs, s.ballLoadout, s.coreLevels, core.id);
    s.coreLevels = res.nextLevels;
    s.ballLoadout = res.nextBalls;
    s.dominantAccent = core.accent;

    s.pegs.forEach((p) => {
      if (res.mutatedPegIds.includes(p.id)) {
        p.hitFlash = 0.65;
        s.particles.burst(p.x, p.y, core.accent, 14, 160);
      }
    });

    if (core.id === 'bastion_core' && res.newTier === 3) {
      s.playerHp = Math.min(s.playerMaxHp, s.playerHp + 30);
      s.playerShield = Math.min(99, s.playerShield + 20);
    }

    soundEngine.playMerge(res.newTier);
    s.mode = 'forge';
    setCoreChoices([]);
    setForgeNotice(
      `Đã cấy ${core.name} (Cấp ${res.newTier})! ${res.mutatedPegIds.length} chốt đã đột biến. Rèn thêm hoặc vào Ải ${s.wave + 1}.`
    );
    syncHud();
  };

  const handleForgeExtraBall = () => {
    const s = simRef.current;
    if (s.ballLoadout.length >= MAX_BALL_LOADOUT) {
      setForgeNotice(`Băng đạn đã đạt tối đa ${MAX_BALL_LOADOUT} viên bi!`);
      return;
    }
    const cost = getForgeExtraBallCost(s.ballLoadout.length);
    if (s.gold < cost) {
      setForgeNotice(`Cần ${cost} Vàng để rèn thêm viên bi thứ ${s.ballLoadout.length + 1}.`);
      return;
    }
    s.gold -= cost;
    s.ballLoadout.push('basic');
    soundEngine.playMerge(3);
    setForgeNotice(`Đã rèn thêm +1 Bi Sắt! Băng đạn hiện có ${s.ballLoadout.length} bi.`);
    syncHud();
  };

  const handleBuyHeal = () => {
    const s = simRef.current;
    if (s.gold < 22) {
      setForgeNotice('Cần 22 Vàng để hồi phục tại Lò Rèn.');
      return;
    }
    s.gold -= 22;
    s.playerHp = Math.min(s.playerMaxHp, s.playerHp + 30);
    s.playerShield = Math.min(99, s.playerShield + 12);
    soundEngine.playShield();
    setForgeNotice('Đã hồi +30 HP và +12 Giáp!');
    syncHud();
  };

  const handleRewardGold = async () => {
    const ok = await platformKit.requestRewardGrant();
    if (ok) {
      simRef.current.gold += 25;
      soundEngine.playMerge(2);
      setForgeNotice('Đã nhận +25 Vàng (Mô phỏng Quảng cáo thưởng Playables)!');
      syncHud();
    }
  };

  const handleSelectFrame = (frameId: PinballFrameId) => {
    const s = simRef.current;
    if (s.turnActive) return;
    s.frameId = frameId;
    s.pegs = remapPegsToFrame(s.pegs, frameId, BOARD_W);
    s.pegs.forEach((p) => {
      p.hitFlash = 0.35;
    });
    platformKit.setSelectedFrame(frameId);
    soundEngine.playMerge(2);
    const spec = getPinballFrameSpec(frameId);
    setWorkshopNotice(`Đã lắp ${spec.name}! Địa hình & đường ray đã thay đổi.`);
    syncHud();
  };

  const handleUnlockFrame = (frameId: PinballFrameId) => {
    const s = simRef.current;
    if (s.turnActive) return;
    const spec = PINBALL_FRAMES.find((f) => f.id === frameId);
    if (!spec) return;
    if (s.gold < spec.cost) {
      setWorkshopNotice(`Cần ${spec.cost} Vàng để mở khóa ${spec.name}.`);
      return;
    }
    s.gold -= spec.cost;
    platformKit.unlockFrame(frameId);
    setUnlockedFrames(platformKit.getUnlockedFrames());
    s.frameId = frameId;
    s.pegs = remapPegsToFrame(s.pegs, frameId, BOARD_W);
    s.pegs.forEach((p) => {
      p.hitFlash = 0.4;
    });
    soundEngine.playMerge(3);
    setWorkshopNotice(`Đã mở khóa & lắp ${spec.name} vĩnh viễn!`);
    syncHud();
  };

  const handleBuyEquipment = (equipId: EquipmentId) => {
    const s = simRef.current;
    const res = attemptPurchaseEquipment(
      s.gold,
      s.ownedEquipment,
      equipId,
      s.playerHp,
      s.playerMaxHp
    );
    if (!res.ok) {
      setWorkshopNotice(res.reason ?? 'Không thể mua cổ vật lúc này.');
      return;
    }
    s.gold = res.nextGold;
    s.ownedEquipment = res.nextOwned;
    s.playerHp = res.nextHp;
    s.playerMaxHp = res.nextMaxHp;
    if (equipId === 'dragon_scale') {
      s.playerShield = Math.min(99, s.playerShield + 14);
    }
    soundEngine.playMerge(3);
    setWorkshopNotice(`Đã trang bị ${res.spec.name}! Hiệu ứng kích hoạt ngay.`);
    syncHud();
  };

  const handleStartNextWave = () => {
    const s = simRef.current;
    const rl = rlCtxRef.current;
    if (rl) {
      const snap = buildRunSnapshotFromSim();
      if (snap) {
        rl.onEncounterComplete(snap, unlockedFrames, false);
      }
      return;
    }
    const eq = computeEquipmentBonuses(s.ownedEquipment);
    const nextW = s.wave + 1;
    const nextBoss = createGame1Wave(nextW);
    s.wave = nextW;
    s.boss = nextBoss;
    s.arena = createArenaMechanicRuntime(nextBoss.spriteKey, 'boss', BOARD_W);
    s.bossHp = nextBoss.maxHp;
    s.bossGhostHp = nextBoss.maxHp;
    s.bossShield = nextBoss.specialAbility === 'parry_ward' ? 25 : 0;
    s.bossTurnsLeft = nextBoss.turnInterval;
    s.bossBurn = 0;
    s.bossEnraged = false;
    s.bossSteamStacks = 0;
    s.turnCombo = 0;
    s.playerShield = Math.min(
      99,
      Math.floor(s.playerShield * eq.shieldCarryRatio) + eq.waveStartShield
    );
    applyWaveHazards(s.pegs, nextBoss);
    s.mode = 'combat';
    syncHud();
  };

  const handleToggleFast = () => {
    const next = !simRef.current.fastMode;
    simRef.current.fastMode = next;
    setFastMode(next);
  };

  const handleTogglePause = useCallback(() => {
    const s = simRef.current;
    if (s.status === 'playing') {
      s.status = 'paused';
      setStatus('paused');
    } else if (s.status === 'paused') {
      s.status = 'playing';
      setStatus('playing');
    }
  }, []);

  const unlockedTools: Array<{ id: ForgeTool; label: string }> = [
    { id: 'upgrade', label: 'Nâng Sao (15/25V)' },
    ...(coreLevels.storm_core > 0 ? [{ id: 'to_lightning' as ForgeTool, label: 'Cấy Sét (14V)' }] : []),
    ...(coreLevels.inferno_core > 0 ? [{ id: 'to_fire' as ForgeTool, label: 'Cấy Hỏa (14V)' }] : []),
    ...(coreLevels.prism_core > 0 ? [{ id: 'to_split' as ForgeTool, label: 'Cấy Nhân Bi (14V)' }] : []),
    ...(coreLevels.bastion_core > 0 ? [{ id: 'to_shield' as ForgeTool, label: 'Cấy Giáp (14V)' }] : []),
  ];

  const totalCoreCount = Object.values(coreLevels).reduce((a, b) => a + b, 0);
  const nextBallCost = getForgeExtraBallCost(ballLoadout.length);
  const activeFrameSpec = getPinballFrameSpec(activeFrameId);
  const currentQuip = WAVE_STORY_QUIPS[wave] ?? WAVE_STORY_QUIPS[1];
  const savedRecord = platformKit.getRecord('pinball_boss');
  const activeHeroSpec = getHeroClassSpec(simRef.current.heroId);
  const activeStakeSpec = getStakeSpec(simRef.current.stakeLevel);

  return (
    <GameHudShell
      portrait
      gameId="pinball_boss"
      gameTitle={
        roguelikeContext
          ? `Tầng ${roguelikeContext.run.floor}/3 · ${bossName}`
          : 'Pinball Đánh Boss'
      }
      wave={wave}
      maxWaves={roguelikeContext ? 3 : GAME1_MAX_WAVES}
      gold={gold}
      score={score}
      status={status}
      muted={muted}
      summary={summary}
      onToggleMute={onToggleMute}
      onTogglePause={handleTogglePause}
      onRestart={resetRun}
      onExitToHub={() => {
        const rl = rlCtxRef.current;
        if (rl) {
          const snap = buildRunSnapshotFromSim();
          if (snap) {
            rl.onReturnToMap(snap, unlockedFrames);
            return;
          }
        }
        onExitToHub();
      }}
      onSwitchGame={onSwitchGame}
    >
      <div className="relative flex-1 flex flex-col w-full h-full min-h-0 overflow-hidden bg-[#0A0D15]">
        {/* TOP SLIM VITALITY, STAKE & ARENA CONTRAPTION BAR */}
        <div className="shrink-0 bg-[#101522] border-b border-[#222D46] px-2.5 py-1.5 space-y-1">
          <div className="flex items-center justify-between gap-2 text-[11px]">
            <div className="flex items-center gap-2 min-w-0 flex-1">
              <div className="h-2.5 w-20 sm:w-24 bg-[#080B12] border border-[#2B3650] p-px shrink-0">
                <div
                  className="h-full bg-[#22C55E] transition-transform duration-150 origin-left"
                  style={{ transform: `scaleX(${Math.max(0, playerHp / playerMaxHp)})` }}
                />
              </div>
              <span
                className="font-mono-num font-bold text-[#F8FAFC] truncate"
                data-testid="game1-player-hp"
              >
                {playerHp}/{playerMaxHp} HP
                {playerShield > 0 && (
                  <span className="text-[#67E8F9]"> · +{playerShield}G</span>
                )}
              </span>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <span
                className="px-1.5 py-0.5 bg-[#0A0E18] border border-[#2B3754] text-[9px] font-mono-num font-bold"
                style={{ color: activeStakeSpec.badgeColor }}
              >
                B{activeStakeSpec.level}
              </span>
              <span
                data-testid="game1-frame-name"
                className="text-[10px] font-pixel font-bold truncate"
                style={{ color: activeFrameSpec.wallAccent }}
              >
                {activeFrameSpec.name.replace('Khung ', '')}
              </span>
            </div>
          </div>

          {/* 1-Line Signature Arena Contraption & Boss Blind Curse Banner */}
          <button
            type="button"
            data-testid="game1-arena-mechanic"
            onClick={() => setInfoSheetOpen(true)}
            className="w-full flex items-center justify-between gap-2 px-2 py-1 rounded-sm bg-[#0B0F1A] hover:bg-[#131B2E] border border-[#24304B] text-left cursor-pointer"
          >
            <div className="min-w-0 flex-1 truncate text-[10px]">
              <span className="font-pixel font-bold" style={{ color: arenaAccent }}>
                {arenaBadge}
              </span>
              {bossBlind.id !== 'none' ? (
                <span className="font-pixel font-bold" style={{ color: bossBlind.color }}>
                  {' '}
                  · Nguyền: {bossBlind.name}
                </span>
              ) : (
                <span className="text-[#94A3B8]"> · {arenaHint}</span>
              )}
            </div>
            <Info className="w-3.5 h-3.5 text-[#67E8F9] shrink-0" />
          </button>
        </div>

        {/* CENTER EDGE-TO-EDGE 16-BIT PINBALL ARENA CANVAS */}
        <div className="relative flex-1 min-h-0 w-full flex items-center justify-center px-1.5 py-1 overflow-hidden">
          <canvas
            ref={canvasRef}
            width={BOARD_W}
            height={BOARD_H}
            data-testid="game1-canvas"
            onPointerDown={(e) => {
              if (simRef.current.status !== 'playing') return;
              if (simRef.current.mode === 'forge') {
                handleForgeCanvasClick(e.clientX, e.clientY);
                return;
              }
              if (simRef.current.mode !== 'combat') return;
              // Khi bi đang bay: chạm nửa trái/phải bàn lập tức Gạt Cần Pinball tương ứng!
              if (simRef.current.turnActive) {
                const pt = toWorldPoint(e.clientX, e.clientY);
                handleTriggerFlipper(pt.x < BOARD_W / 2 ? 'left' : 'right');
                return;
              }
              simRef.current.isAiming = true;
              updateAimFromPointer(e.clientX, e.clientY);
            }}
            onPointerMove={(e) => {
              if (simRef.current.mode !== 'combat' || simRef.current.turnActive) return;
              if (simRef.current.isAiming || e.pointerType === 'mouse') {
                updateAimFromPointer(e.clientX, e.clientY);
              }
            }}
            onPointerUp={(e) => {
              if (!simRef.current.isAiming) return;
              const angle = updateAimFromPointer(e.clientX, e.clientY);
              fireVolley(angle);
            }}
            className={`pixel-canvas max-h-full max-w-full h-full w-auto aspect-[420/620] rounded-sm border-2 touch-none bg-[#0D1018] ${
              mode === 'forge'
                ? 'border-[#22D3EE] cursor-pointer'
                : 'border-[#2F3B58] cursor-crosshair'
            }`}
          />
        </div>

        {/* BOTTOM THUMB-ZONE COMMAND DOCK */}
        <footer className="shrink-0 bg-[#111624] border-t-2 border-[#26324E] px-2.5 py-2">
          {mode === 'forge' ? (
            /* Compact 1-Handed Forge Dock right beneath interactive Peg Board */
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="font-pixel font-bold text-[#22D3EE] truncate">
                  Lò Rèn · Chạm chốt trên bàn để rèn
                </span>
                <span className="font-mono-num font-bold text-[#F5B700] shrink-0">{gold}V</span>
              </div>

              <div className="text-[10px] text-[#CBD5E1] bg-[#0B0F1A] border border-[#232F4A] px-2 py-1 truncate">
                {forgeNotice}
              </div>

              <div className="grid grid-cols-4 gap-1">
                {unlockedTools.map((tool) => (
                  <button
                    key={tool.id}
                    type="button"
                    onClick={() => setForgeTool(tool.id)}
                    className={`py-1.5 px-1 rounded-sm text-[10px] font-pixel font-bold border transition-colors cursor-pointer truncate ${
                      forgeTool === tool.id
                        ? 'bg-[#1D2B44] border-[#22D3EE] text-[#F8FAFC]'
                        : 'bg-[#161D2E] border-[#2A354D] text-[#94A3B8]'
                    }`}
                  >
                    {tool.label}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  onClick={handleForgeExtraBall}
                  disabled={ballLoadout.length >= MAX_BALL_LOADOUT}
                  className="py-1.5 px-1.5 rounded-sm bg-[#1B243A] hover:bg-[#253252] disabled:opacity-45 border border-[#3C507A] text-[10px] font-pixel font-bold text-[#F5B700] cursor-pointer truncate"
                >
                  {ballLoadout.length >= MAX_BALL_LOADOUT
                    ? `Max ${MAX_BALL_LOADOUT} Bi`
                    : `+1 Bi (${nextBallCost}V)`}
                </button>
                <button
                  type="button"
                  onClick={handleBuyHeal}
                  className="py-1.5 px-1.5 rounded-sm bg-[#15281F] hover:bg-[#1C3629] border border-[#244736] text-[10px] font-pixel text-[#4ADE80] font-bold cursor-pointer truncate"
                >
                  +30HP (22V)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setWorkshopNotice('');
                    setWorkshopTab('frames');
                  }}
                  className="py-1.5 px-1.5 rounded-sm bg-[#1A253A] hover:bg-[#23324E] border border-[#3A4D73] text-[10px] font-pixel text-[#22D3EE] font-bold cursor-pointer truncate"
                >
                  Xưởng ({ownedEquipment.length}/8)
                </button>
              </div>

              <button
                type="button"
                onClick={handleStartNextWave}
                className="pixel-btn w-full py-2.5 px-4 rounded-sm bg-[#F5A623] hover:bg-[#FFB73B] text-[#0E1118] font-pixel font-bold text-xs transition-colors cursor-pointer"
              >
                {roguelikeContext
                  ? 'Lưu & Về Bản Đồ Tầng →'
                  : `Vào Ải ${wave + 1}: ${createGame1Wave(wave + 1).name}`}
              </button>
            </div>
          ) : (
            /* One-Handed Combat Thumb Dock with Active Flippers & Ultimate Skill */
            <div className="space-y-2">
              {/* Row 1: 4 Compact Pixel Cores + Active Hero Ultimate Button */}
              <div className="flex items-center gap-1.5">
                <div
                  className="grid grid-cols-4 gap-1 flex-1 min-w-0"
                  data-testid="game1-core-grid"
                >
                  {MUTATION_CORES.map((core) => {
                    const lvl = coreLevels[core.id];
                    const spr = CORE_SPRITE_ATLAS[core.id];
                    return (
                      <button
                        key={core.id}
                        type="button"
                        onClick={() => setInfoSheetOpen(true)}
                        className={`flex items-center justify-center gap-1 px-1 py-1 rounded-sm border cursor-pointer transition-colors ${
                          lvl > 0
                            ? 'bg-[#192338] border-[#3B4F75] text-[#F8FAFC]'
                            : 'bg-[#0C101A] border-[#1F273B] text-[#64748B]'
                        }`}
                      >
                        <PixelSpriteBadge
                          matrix={spr.frames[0]}
                          altMatrix={spr.frames[1]}
                          palette={spr.palette}
                          width={18}
                          height={18}
                          scale={1.2}
                          dimmed={lvl === 0}
                        />
                        <span
                          className="text-[10px] font-mono-num font-bold truncate"
                          style={{ color: lvl > 0 ? core.accent : '#64748B' }}
                        >
                          {lvl > 0 ? `L${lvl}` : '—'}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Active Hero Ultimate Gauge / Cast Button */}
                <button
                  type="button"
                  data-testid="game1-ult-btn"
                  disabled={ultCharge < 100}
                  onClick={handleCastUltimate}
                  title={`${activeHeroSpec.ultimateName}: ${activeHeroSpec.ultimateDesc}`}
                  className={`relative overflow-hidden shrink-0 h-8 px-2.5 rounded-sm border-2 font-pixel font-bold text-[10px] flex items-center gap-1 transition-colors ${
                    ultCharge >= 100
                      ? 'bg-[#F97316] hover:bg-[#FB923C] border-[#FDE047] text-[#0E1118] cursor-pointer animate-pulse'
                      : 'bg-[#0E1422] border-[#2A3754] text-[#94A3B8] cursor-default'
                  }`}
                >
                  {ultCharge < 100 && (
                    <span
                      className="absolute inset-y-0 left-0 bg-[#F97316]/30 pointer-events-none"
                      style={{ width: `${ultCharge}%` }}
                    />
                  )}
                  <Flame className="w-3.5 h-3.5 relative z-10 shrink-0" />
                  <span className="relative z-10 whitespace-nowrap font-mono-num">
                    {ultCharge >= 100 ? 'CHIÊU CUỐI!' : `Nộ ${ultCharge}%`}
                  </span>
                </button>
              </div>

              {/* Row 2: Dynamic Thumb Action Bar (Aim/Shoot vs Active Left/Right Flippers Mid-Flight!) */}
              {canShoot ? (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    data-testid="game1-shoot-btn"
                    onClick={() => fireVolley()}
                    className="pixel-btn flex-1 h-11 px-3 rounded-sm bg-[#F5A623] hover:bg-[#FFB73B] text-[#0E1118] font-pixel font-bold text-sm transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Bắn {ballLoadout.length} Bi
                  </button>

                  <button
                    type="button"
                    onClick={handleToggleFast}
                    aria-label={fastMode ? 'Tắt tốc độ nhanh x2' : 'Bật tốc độ nhanh x2'}
                    className={`flex items-center justify-center gap-1 h-11 px-2.5 rounded-sm border-2 font-mono-num text-xs font-bold transition-colors cursor-pointer shrink-0 ${
                      fastMode
                        ? 'bg-[#22D3EE]/20 border-[#22D3EE] text-[#22D3EE]'
                        : 'bg-[#182032] border-[#2C3752] text-[#CBD5E1]'
                    }`}
                  >
                    <FastForward className="w-3.5 h-3.5" />
                    <span>{fastMode ? 'x2' : 'x1'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setWorkshopNotice('');
                      setWorkshopTab('frames');
                    }}
                    aria-label="Mở Xưởng và Khung Pinball"
                    className="flex flex-col items-center justify-center h-11 px-2.5 rounded-sm bg-[#162238] hover:bg-[#1E304F] border-2 border-[#314A70] text-[#22D3EE] cursor-pointer shrink-0"
                  >
                    <Wrench className="w-3.5 h-3.5" />
                    <span className="text-[9px] font-pixel font-bold leading-none mt-0.5">
                      Xưởng
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setInfoSheetOpen(true)}
                    aria-label="Chi tiết Boss và Bộ Build"
                    className="flex flex-col items-center justify-center h-11 px-2.5 rounded-sm bg-[#171E30] hover:bg-[#222D47] border-2 border-[#2F3B58] text-[#F5B700] cursor-pointer shrink-0"
                  >
                    <ScrollText className="w-3.5 h-3.5" />
                    <span className="text-[9px] font-pixel font-bold leading-none mt-0.5">
                      Chi tiết
                    </span>
                  </button>
                </div>
              ) : (
                <div className="flex items-center gap-1.5" data-testid="game1-flipper-dock">
                  <button
                    type="button"
                    data-testid="flipper-left-btn"
                    disabled={flipperCharges <= 0}
                    onPointerDown={(e) => {
                      e.preventDefault();
                      handleTriggerFlipper('left');
                    }}
                    onClick={() => handleTriggerFlipper('left')}
                    className="pixel-btn flex-1 h-11 px-2 rounded-sm bg-[#192844] hover:bg-[#22375E] active:bg-[#22D3EE] active:text-[#090C12] disabled:opacity-45 border-2 border-[#22D3EE] text-[#F8FAFC] font-pixel font-bold text-xs cursor-pointer whitespace-nowrap"
                  >
                    ◄ Gạt Trái
                  </button>

                  <div className="flex flex-col items-center justify-center h-11 px-2 rounded-sm bg-[#0B0F1A] border border-[#2A3754] shrink-0">
                    <div className="flex items-center gap-0.5 text-[#FDE047] font-mono-num text-[11px] font-bold">
                      <Zap className="w-3 h-3" />
                      <span>
                        {flipperCharges}/{flipperMaxCharges}
                      </span>
                    </div>
                    <span className="text-[9px] font-mono-num text-[#94A3B8]">
                      {feverOn ? `NỘ ${turnCombo}x` : `${turnCombo}x`}
                    </span>
                  </div>

                  <button
                    type="button"
                    data-testid="flipper-right-btn"
                    disabled={flipperCharges <= 0}
                    onPointerDown={(e) => {
                      e.preventDefault();
                      handleTriggerFlipper('right');
                    }}
                    onClick={() => handleTriggerFlipper('right')}
                    className="pixel-btn flex-1 h-11 px-2 rounded-sm bg-[#192844] hover:bg-[#22375E] active:bg-[#22D3EE] active:text-[#090C12] disabled:opacity-45 border-2 border-[#22D3EE] text-[#F8FAFC] font-pixel font-bold text-xs cursor-pointer whitespace-nowrap"
                  >
                    Gạt Phải ►
                  </button>

                  <button
                    type="button"
                    onClick={handleToggleFast}
                    aria-label={fastMode ? 'Tắt tốc độ nhanh x2' : 'Bật tốc độ nhanh x2'}
                    className={`flex items-center justify-center h-11 px-2 rounded-sm border-2 font-mono-num text-xs font-bold cursor-pointer shrink-0 ${
                      fastMode
                        ? 'bg-[#22D3EE]/20 border-[#22D3EE] text-[#22D3EE]'
                        : 'bg-[#182032] border-[#2C3752] text-[#CBD5E1]'
                    }`}
                  >
                    {fastMode ? 'x2' : 'x1'}
                  </button>
                </div>
              )}
            </div>
          )}
        </footer>

        {/* SLIDE-UP BOTTOM SHEET: Boss Intel, Arena Contraption, Relics, Story & Art Pack */}
        {infoSheetOpen && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Chi tiết trận đấu và Bộ Build"
            className="absolute inset-0 z-30 flex flex-col justify-end bg-[#05070C]/80"
            onClick={() => setInfoSheetOpen(false)}
          >
            <div
              className="bg-[#121827] border-t-2 border-[#22D3EE] p-4 space-y-3 max-h-[82%] overflow-y-auto"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between pb-2 border-b border-[#222C44]">
                <div>
                  <div className="text-[10px] font-mono-num text-[#94A3B8]">{bossTier}</div>
                  <h2 className="text-sm font-pixel font-bold text-[#F8FAFC]">
                    {bossName}
                    {bossEnraged ? ' · CUỒNG NỘ' : ''}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setInfoSheetOpen(false)}
                  aria-label="Đóng chi tiết"
                  className="p-1.5 rounded-sm bg-[#1A2236] border border-[#2E3C5C] text-[#CBD5E1] cursor-pointer"
                >
                  <ChevronDown className="w-4 h-4" />
                </button>
              </div>

              {/* Boss HP, Intent & Arena Contraption */}
              <div className="p-2.5 rounded-sm bg-[#0B0F1A] border border-[#24304B] space-y-1.5 text-xs">
                <div className="flex items-center justify-between font-mono-num">
                  <span className="text-[#F87171] font-bold" data-testid="game1-boss-hp">
                    HP: {Math.ceil(bossHp)}/{bossMaxHp}
                    {bossShield > 0 ? ` · Khiên ${Math.ceil(bossShield)}` : ''}
                  </span>
                  {bossBurn > 0 && <span className="text-[#F97316]">Đốt: {bossBurn}</span>}
                </div>
                <div
                  data-testid="game1-boss-intent"
                  className={`px-2 py-1 border text-[11px] font-pixel font-bold ${
                    bossDangerNow
                      ? 'bg-[#3A131C] border-[#EF4444] text-[#FCA5A5]'
                      : 'bg-[#101626] border-[#27324C] text-[#CBD5E1]'
                  }`}
                >
                  {bossIntentLabel}
                </div>
                <div className="pt-1">
                  <div className="text-[11px] font-pixel font-bold" style={{ color: arenaAccent }}>
                    Cơ chế sân: {arenaBadge}
                  </div>
                  <div className="text-[11px] text-[#94A3B8] leading-snug mt-0.5">{arenaHint}</div>
                </div>
                {bossBlind.id !== 'none' && (
                  <div className="pt-1.5 border-t border-[#1D2740]">
                    <div className="text-[11px] font-pixel font-bold" style={{ color: bossBlind.color }}>
                      Lời Nguyền ({activeStakeSpec.name}): {bossBlind.name}
                    </div>
                    <div className="text-[11px] text-[#CBD5E1] leading-snug mt-0.5">
                      {bossBlind.desc}
                    </div>
                  </div>
                )}
              </div>

              {/* Hero Class & Ultimate + Flipper Tip */}
              <div className="p-2.5 rounded-sm bg-[#0D1322] border border-[#243252] space-y-1 text-[11px]">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-pixel font-bold" style={{ color: activeHeroSpec.accent }}>
                    {activeHeroSpec.name} · {activeHeroSpec.ultimateName}
                  </span>
                  <span className="font-mono-num text-[#F97316] font-bold shrink-0">
                    Nộ {ultCharge}%
                  </span>
                </div>
                <div className="text-[#94A3B8] leading-snug">{activeHeroSpec.ultimateDesc}</div>
                <div className="text-[10px] text-[#67E8F9] pt-0.5">
                  Mẹo: Khi bi đang bay, chạm nửa trái/phải bàn hoặc bấm Gạt Trái/Phải ({flipperMaxCharges} lượt) để cứu bi &amp; đập Điểm Yếu phá chiêu Boss!
                </div>
              </div>

              {/* Ball Loadout & Cores Summary */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-pixel font-bold text-[#CBD5E1]">
                    Băng Đạn &amp; Lõi Đột Biến
                  </span>
                  <span className="font-mono-num text-[#94A3B8]" data-testid="game1-ball-count">
                    {ballLoadout.length}/{MAX_BALL_LOADOUT} bi · {totalCoreCount} bậc lõi
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {MUTATION_CORES.map((core) => {
                    const lvl = coreLevels[core.id];
                    const spr = CORE_SPRITE_ATLAS[core.id];
                    return (
                      <div
                        key={core.id}
                        className="flex items-center gap-2 p-1.5 bg-[#0C101B] border border-[#222D45]"
                      >
                        <PixelSpriteBadge
                          matrix={spr.frames[0]}
                          altMatrix={spr.frames[1]}
                          palette={spr.palette}
                          width={22}
                          height={22}
                          scale={1.5}
                          dimmed={lvl === 0}
                        />
                        <div className="min-w-0">
                          <div className="text-[11px] font-pixel font-bold text-[#F8FAFC] truncate">
                            {core.name.replace('Lõi ', '')}
                          </div>
                          <div
                            className="text-[10px] font-mono-num"
                            style={{ color: lvl > 0 ? core.accent : '#64748B' }}
                          >
                            {lvl > 0 ? `Lv.${lvl}/3` : 'Chưa cấy'}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Owned Equipment Relics */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-pixel font-bold text-[#CBD5E1]">
                    Trang Bị Cổ Vật ({ownedEquipment.length}/{FORGE_EQUIPMENT.length})
                  </span>
                  <button
                    type="button"
                    disabled={!canShoot}
                    onClick={() => {
                      setInfoSheetOpen(false);
                      setWorkshopNotice('');
                      setWorkshopTab('equipment');
                    }}
                    className="text-[11px] font-pixel font-bold text-[#22D3EE] cursor-pointer disabled:opacity-45"
                  >
                    Mở Xưởng →
                  </button>
                </div>
                {ownedEquipment.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5" data-testid="game1-equip-bar">
                    {ownedEquipment.map((eqId) => {
                      const spec = FORGE_EQUIPMENT.find((e) => e.id === eqId)!;
                      const spr = EQUIP_SPRITE_ATLAS[eqId];
                      return (
                        <div
                          key={eqId}
                          title={`${spec.name}: ${spec.effectShort}`}
                          className="flex items-center gap-1.5 px-2 py-1 bg-[#0A0E17] border border-[#35466A]"
                        >
                          <PixelSpriteBadge
                            matrix={spr.matrix}
                            palette={spr.palette}
                            width={18}
                            height={18}
                            scale={1.4}
                          />
                          <span className="text-[10px] font-pixel text-[#E2E8F0]">{spec.name}</span>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="text-[11px] text-[#64748B]" data-testid="game1-equip-bar">
                    Chưa có Cổ Vật. Mở Xưởng để đổi Khung Pinball hoặc mua Cổ Vật bằng Vàng ({gold}V).
                  </div>
                )}
              </div>

              {/* Bách Hỏa Story Tip + Quick Links */}
              <div className="flex items-start gap-2.5 p-2.5 bg-[#0C111E] border border-[#24304B]">
                <div className="w-9 h-9 flex items-center justify-center bg-[#090C12] border border-[#34405E] shrink-0">
                  <PixelSpriteBadge
                    matrix={NPC_PORTRAIT_BLACKSMITH.frames[0]}
                    altMatrix={NPC_PORTRAIT_BLACKSMITH.frames[1]}
                    palette={NPC_PORTRAIT_BLACKSMITH.palette}
                    width={32}
                    height={32}
                    scale={2}
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-[11px] font-pixel font-bold text-[#F5B700]">
                    {currentQuip.speaker}
                  </div>
                  <p className="mt-0.5 text-[11px] text-[#CBD5E1] leading-snug">
                    {currentQuip.line}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setInfoSheetOpen(false);
                    setStoryOpen(true);
                  }}
                  className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-sm bg-[#161F33] border border-[#314163] text-xs font-pixel font-bold text-[#67E8F9] cursor-pointer"
                >
                  <ScrollText className="w-3.5 h-3.5" />
                  <span>Biên Niên Sử</span>
                </button>
                {onOpenArtPack && (
                  <button
                    type="button"
                    onClick={() => {
                      setInfoSheetOpen(false);
                      onOpenArtPack();
                    }}
                    className="flex items-center justify-center gap-1.5 py-2 px-3 rounded-sm bg-[#161F33] border border-[#314163] text-xs font-pixel font-bold text-[#F5B700] cursor-pointer"
                  >
                    <BookOpen className="w-3.5 h-3.5" />
                    <span>Xem Đồ Họa</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Mutation Core Selection Modal (với Đồ Họa Lõi Pixel Art 14x14 hoạt ảnh!) */}
      {mode === 'core_pick' && status === 'playing' && coreChoices.length > 0 && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Chọn Lõi Đột Biến"
          className="fixed inset-0 z-30 flex items-center justify-center bg-[#090C12]/88 p-4"
        >
          <div className="pixel-box w-full max-w-md rounded-sm bg-[#161C2B] border-2 border-[#3A4666] p-5">
            <div className="flex items-center gap-2 text-[#F5B700]">
              <Sparkles className="w-5 h-5" />
              <h2 className="text-xl font-pixel font-bold">Hạ Boss Ải {wave} · Cấy Lõi Đột Biến</h2>
            </div>
            <p className="mt-1 text-xs text-[#94A3B8]">
              Cấp 1 tiến hóa viên bi &amp; chốt cơ bản. Lên Cấp 2 sẽ rèn thêm +1 viên bi mới!
            </p>

            <div className="mt-4 space-y-2.5">
              {coreChoices.map((core) => {
                const curLvl = coreLevels[core.id];
                const nextLvl = Math.min(3, curLvl + 1);
                const spr = CORE_SPRITE_ATLAS[core.id];
                return (
                  <button
                    key={core.id}
                    type="button"
                    onClick={() => handlePickMutationCore(core)}
                    className="w-full flex items-start gap-3 text-left p-3 rounded-sm bg-[#1C2438] hover:bg-[#25304A] border-2 border-[#33415F] transition-colors cursor-pointer"
                  >
                    <div className="w-12 h-12 flex items-center justify-center bg-[#090C12] border-2 border-[#2A354F] shrink-0">
                      <PixelSpriteBadge
                        matrix={spr.frames[0]}
                        altMatrix={spr.frames[1]}
                        palette={spr.palette}
                        width={42}
                        height={42}
                        scale={2.8}
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-pixel font-bold" style={{ color: core.accent }}>
                          {core.name}
                        </span>
                        <span className="font-mono-num text-xs font-bold text-[#FDE047] shrink-0">
                          Lv.{curLvl} → Lv.{nextLvl}
                        </span>
                      </div>
                      <div className="mt-1 text-xs text-[#CBD5E1] leading-relaxed">
                        {core.tierDesc[nextLvl - 1]}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Xưởng Lò Rèn: Đổi Khung Pinball & Mua 8 Trang Bị Cổ Vật */}
      <ForgeWorkshopModal
        open={workshopTab !== null}
        initialTab={workshopTab ?? 'frames'}
        gold={gold}
        activeFrameId={activeFrameId}
        unlockedFrames={unlockedFrames}
        ownedEquipment={ownedEquipment}
        notice={workshopNotice}
        onSelectFrame={handleSelectFrame}
        onUnlockFrame={handleUnlockFrame}
        onBuyEquipment={handleBuyEquipment}
        onClose={() => setWorkshopTab(null)}
      />

      {/* Nhật Ký Cốt Truyện 4 Chương */}
      <StoryChronicleModal
        open={storyOpen}
        currentWave={wave}
        highestUnlockedWave={Math.max(wave, savedRecord.highestWave)}
        onClose={() => setStoryOpen(false)}
      />
    </GameHudShell>
  );
};
