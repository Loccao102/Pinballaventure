import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  applyIncomingPlayerDamage,
  BossWaveConfig,
  canMergeItems,
  computeHitDamage,
  createBossWave,
  ELEMENT_STYLES,
  ElementKind,
  ItemLevel,
  resolveMergeLevel,
} from '../core/combatEngine';
import { CameraJuice, FloatingTextPool, ParticlePool, soundEngine } from '../core/juiceKit';
import {
  integrateBall,
  PhysicsBall,
  resolveCirclePegCollision,
  resolveSegmentBumperCollision,
  resolveWallBounds,
} from '../core/physics2d';
import { GameId, platformKit } from '../core/platformKit';
import { GameHudShell, RunSummaryStats, ShellStatus } from '../components/GameHudShell';
import { LightningIcon, ShieldIcon, SplitIcon, SpringIcon, SwordIcon } from '../components/GameIcons';

const BOARD_W = 420;
const BOARD_H = 600;
const GRID_COLS = 5;
const GRID_ROWS = 5;
const CELL_SIZE = 72;
const GRID_X = (BOARD_W - GRID_COLS * CELL_SIZE) / 2; // 30
const GRID_Y = 176;
const MAX_WAVES = 3;

type GearKind = 'sword' | 'lightning' | 'shield' | 'spring' | 'splitter';
type SlopeMode = 'slash' | 'backslash' | 'flat'; // / , \ , -

interface GearTile {
  id: number;
  kind: GearKind;
  level: ItemLevel;
  slope: SlopeMode;
  hitFlash: number;
  cooldown: number;
}

interface GearCatalogEntry {
  kind: GearKind;
  name: string;
  shortDesc: string;
  cost: number;
  element: ElementKind;
  defaultSlope: SlopeMode;
}

const GEAR_CATALOG: GearCatalogEntry[] = [
  {
    kind: 'sword',
    name: 'Kiếm Thép',
    shortDesc: 'Chém Boss sát thương cao',
    cost: 15,
    element: 'steel',
    defaultSlope: 'flat',
  },
  {
    kind: 'lightning',
    name: 'Gậy Sét',
    shortDesc: 'Giật sét 2 nhịp lên Boss',
    cost: 20,
    element: 'lightning',
    defaultSlope: 'flat',
  },
  {
    kind: 'shield',
    name: 'Khiên Nghiêng',
    shortDesc: 'Tạo Giáp & lái hướng bi',
    cost: 15,
    element: 'shield',
    defaultSlope: 'slash',
  },
  {
    kind: 'spring',
    name: 'Lò Xo Bật',
    shortDesc: 'Hất bi ngược lên trên!',
    cost: 20,
    element: 'arcane',
    defaultSlope: 'flat',
  },
  {
    kind: 'splitter',
    name: 'Cầu Phân Thân',
    shortDesc: 'Nhân đôi bi trong balo',
    cost: 25,
    element: 'fire',
    defaultSlope: 'flat',
  },
];

function createStarterGrid(): Array<Array<GearTile | null>> {
  const g: Array<Array<GearTile | null>> = Array.from({ length: GRID_ROWS }, () =>
    Array.from({ length: GRID_COLS }, () => null)
  );
  g[0][2] = { id: 1, kind: 'sword', level: 1, slope: 'flat', hitFlash: 0, cooldown: 0 };
  g[1][1] = { id: 2, kind: 'shield', level: 1, slope: 'backslash', hitFlash: 0, cooldown: 0 };
  g[1][3] = { id: 3, kind: 'lightning', level: 1, slope: 'flat', hitFlash: 0, cooldown: 0 };
  g[2][2] = { id: 4, kind: 'spring', level: 1, slope: 'flat', hitFlash: 0, cooldown: 0 };
  g[3][1] = { id: 5, kind: 'sword', level: 1, slope: 'flat', hitFlash: 0, cooldown: 0 };
  g[3][3] = { id: 6, kind: 'shield', level: 1, slope: 'slash', hitFlash: 0, cooldown: 0 };
  return g;
}

function nextSlope(s: SlopeMode): SlopeMode {
  if (s === 'slash') return 'backslash';
  if (s === 'backslash') return 'flat';
  return 'slash';
}

interface AttackBeam {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: string;
  life: number;
  maxLife: number;
}

interface BackpackPinballGameProps {
  muted: boolean;
  onToggleMute: () => void;
  onExitToHub: () => void;
  onSwitchGame: (gameId: GameId) => void;
}

export const BackpackPinballGame: React.FC<BackpackPinballGameProps> = ({
  muted,
  onToggleMute,
  onExitToHub,
  onSwitchGame,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [status, setStatus] = useState<ShellStatus>('playing');
  const [phase, setPhase] = useState<'prep' | 'dropping'>('prep');
  const [wave, setWave] = useState(1);
  const [gold, setGold] = useState(40);
  const [score, setScore] = useState(0);
  const [playerHp, setPlayerHp] = useState(100);
  const [playerShield, setPlayerShield] = useState(0);
  const [bossHp, setBossHp] = useState(240);
  const [bossMaxHp, setBossMaxHp] = useState(240);
  const [bossName, setBossName] = useState('Golem Đá Cổ');
  const [selectedShopKind, setSelectedShopKind] = useState<GearKind | null>('sword');
  const [selectedCell, setSelectedCell] = useState<{ r: number; c: number } | null>(null);
  const [tipMessage, setTipMessage] = useState('Chọn đồ ở cửa hàng rồi chạm ô trống để đặt hoặc chạm đồ giống nhau để ghép Lv2/Lv3.');
  const [summary, setSummary] = useState<RunSummaryStats | undefined>(undefined);
  const [, setGridVersion] = useState(0);

  const simRef = useRef({
    status: 'playing' as ShellStatus,
    phase: 'prep' as 'prep' | 'dropping',
    wave: 1,
    boss: createBossWave(1) as BossWaveConfig,
    bossHp: 240,
    bossGhostHp: 240,
    bossHitFlash: 0,
    bossTelegraph: 0,
    playerHp: 100,
    playerShield: 0,
    gold: 40,
    score: 0,
    grid: createStarterGrid(),
    nextItemId: 20,
    balls: [] as PhysicsBall[],
    nextBallId: 1,
    pendingDrops: 0,
    dropTimer: 0,
    roundTimer: 0,
    beams: [] as AttackBeam[],
    particles: new ParticlePool(240),
    texts: new FloatingTextPool(48),
    juice: new CameraJuice(),
    mergesDone: 0,
  });

  const syncHud = useCallback(() => {
    const s = simRef.current;
    setPhase(s.phase);
    setWave(s.wave);
    setGold(s.gold);
    setScore(s.score);
    setPlayerHp(s.playerHp);
    setPlayerShield(s.playerShield);
    setBossHp(s.bossHp);
    setBossMaxHp(s.boss.maxHp);
    setBossName(s.boss.name);
    setGridVersion((v) => v + 1);
  }, []);

  const resetRun = useCallback(() => {
    const s = simRef.current;
    const b1 = createBossWave(1);
    s.status = 'playing';
    s.phase = 'prep';
    s.wave = 1;
    s.boss = b1;
    s.bossHp = b1.maxHp;
    s.bossGhostHp = b1.maxHp;
    s.bossHitFlash = 0;
    s.bossTelegraph = 0;
    s.playerHp = 100;
    s.playerShield = 0;
    s.gold = 40;
    s.score = 0;
    s.grid = createStarterGrid();
    s.balls = [];
    s.pendingDrops = 0;
    s.beams = [];
    s.particles.clear();
    s.texts.clear();
    s.juice.reset();
    s.mergesDone = 0;
    setStatus('playing');
    setSelectedCell(null);
    setSelectedShopKind('sword');
    setTipMessage('Xếp & ghép trang bị trong balo, sau đó bấm Thả Bi để chạy cỗ máy!');
    setSummary(undefined);
    syncHud();
  }, [syncHud]);

  const startDropPhase = useCallback(() => {
    const s = simRef.current;
    if (s.status !== 'playing' || s.phase !== 'prep') return;
    s.phase = 'dropping';
    s.pendingDrops = 3;
    s.dropTimer = 0;
    s.roundTimer = 0;
    s.balls = [];
    setSelectedCell(null);
    syncHud();
  }, [syncHud]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {
        if (simRef.current.status === 'playing' && simRef.current.phase === 'prep') {
          e.preventDefault();
          startDropPhase();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [startDropPhase]);

  const handleCellClick = (r: number, c: number) => {
    const s = simRef.current;
    if (s.status !== 'playing' || s.phase !== 'prep') return;

    const existing = s.grid[r][c];
    const cx = GRID_X + c * CELL_SIZE + CELL_SIZE / 2;
    const cy = GRID_Y + r * CELL_SIZE + CELL_SIZE / 2;

    // 1. Nếu đang chọn mua đồ từ cửa hàng
    if (selectedShopKind) {
      const entry = GEAR_CATALOG.find((e) => e.kind === selectedShopKind)!;
      if (!existing) {
        if (s.gold < entry.cost) {
          setTipMessage(`Cần ${entry.cost} vàng để mua ${entry.name}.`);
          return;
        }
        s.gold -= entry.cost;
        s.grid[r][c] = {
          id: s.nextItemId++,
          kind: entry.kind,
          level: 1,
          slope: entry.defaultSlope,
          hitFlash: 0.25,
          cooldown: 0,
        };
        soundEngine.playComboHit(2, entry.element);
        s.particles.burst(cx, cy, ELEMENT_STYLES[entry.element].color, 10, 120);
        setTipMessage(`Đã đặt ${entry.name} vào ô (${c + 1},${r + 1}).`);
        syncHud();
        return;
      }

      // Ghép trực tiếp từ cửa hàng nếu trùng loại & Lv1
      if (canMergeItems(existing, { kind: entry.kind, level: 1 })) {
        if (s.gold < entry.cost) {
          setTipMessage(`Cần ${entry.cost} vàng để ghép lên Lv2.`);
          return;
        }
        const nextLvl = resolveMergeLevel(existing, { kind: entry.kind, level: 1 });
        if (nextLvl) {
          s.gold -= entry.cost;
          existing.level = nextLvl;
          existing.hitFlash = 0.4;
          s.mergesDone += 1;
          soundEngine.playMerge(nextLvl);
          s.particles.burst(cx, cy, '#F5B700', 18, 170);
          s.texts.spawn(cx, cy - 12, `GHÉP LV.${nextLvl}!`, '#FDE047', true);
          setTipMessage(`Ghép thành công ${entry.name} lên Cấp ${nextLvl}!`);
          syncHud();
          return;
        }
      }
    }

    // 2. Chế độ xoay hoặc ghép giữa 2 ô đã đặt trên balo
    if (selectedCell) {
      const src = s.grid[selectedCell.r][selectedCell.c];
      if (selectedCell.r === r && selectedCell.c === c && src) {
        // Nhấn lại chính nó -> xoay góc nảy!
        src.slope = nextSlope(src.slope);
        soundEngine.playComboHit(4, 'steel');
        setTipMessage(`Đã xoay góc chắn sang kiểu ${src.slope === 'slash' ? '/' : src.slope === 'backslash' ? '\\' : '—'}.`);
        setSelectedCell(null);
        syncHud();
        return;
      }
      if (src && existing && canMergeItems(src, existing)) {
        const nextLvl = resolveMergeLevel(src, existing);
        if (nextLvl) {
          existing.level = nextLvl;
          existing.hitFlash = 0.45;
          s.grid[selectedCell.r][selectedCell.c] = null;
          s.mergesDone += 1;
          soundEngine.playMerge(nextLvl);
          s.particles.burst(cx, cy, '#F5B700', 22, 180);
          s.texts.spawn(cx, cy - 12, `GHÉP LV.${nextLvl}!`, '#FDE047', true);
          setTipMessage(`Ghép 2 món thành công lên Cấp ${nextLvl}!`);
          setSelectedCell(null);
          syncHud();
          return;
        }
      }
      if (src && !existing) {
        // Di chuyển sang ô trống
        s.grid[r][c] = src;
        s.grid[selectedCell.r][selectedCell.c] = null;
        soundEngine.playComboHit(1, 'steel');
        setTipMessage('Đã di chuyển trang bị sang ô mới.');
        setSelectedCell(null);
        syncHud();
        return;
      }
      setSelectedCell(existing ? { r, c } : null);
      return;
    }

    if (existing) {
      setSelectedShopKind(null);
      setSelectedCell({ r, c });
      setTipMessage('Chạm lại chính ô đó để Xoay góc (/ \\ —), chạm ô trống để Di chuyển, hoặc chạm đồ cùng cấp để Ghép!');
    }
  };

  // Vòng lặp Canvas2D vật lý & vẽ balo
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let lastTime = performance.now();

    const finishRun = (victory: boolean) => {
      const s = simRef.current;
      s.status = victory ? 'victory' : 'defeat';
      const rec = platformKit.reportRunResult('backpack_pinball', s.score, s.wave, victory);
      if (victory) soundEngine.playVictory();
      else soundEngine.playDefeat();
      setSummary({
        score: s.score,
        bestScore: rec.bestScore,
        waveReached: s.wave,
        maxWaves: MAX_WAVES,
        detailLabel: 'Số lần ghép',
        detailValue: `${s.mergesDone}`,
      });
      setStatus(s.status);
      syncHud();
    };

    const damageBoss = (x: number, y: number, rawDmg: number, element: ElementKind, isCrit: boolean) => {
      const s = simRef.current;
      if (s.bossHp <= 0) return;
      const dmg = Math.max(1, rawDmg - s.boss.armorFlat);
      s.bossHp = Math.max(0, s.bossHp - dmg);
      s.score += dmg * (isCrit ? 2 : 1);
      s.bossHitFlash = 0.12;
      const col = isCrit ? '#FDE047' : ELEMENT_STYLES[element].color;

      s.beams.push({
        x1: x,
        y1: y,
        x2: BOARD_W / 2 + (Math.random() - 0.5) * 32,
        y2: 60,
        color: col,
        life: 0.22,
        maxLife: 0.22,
      });
      s.texts.spawn(
        BOARD_W / 2 + (Math.random() - 0.5) * 110,
        24 + Math.random() * 26,
        isCrit ? `CRIT -${dmg}` : `-${dmg}`,
        col,
        isCrit
      );
      s.particles.burst(BOARD_W / 2, 62, col, isCrit ? 15 : 6, 165);

      if (isCrit) {
        soundEngine.playCritHit();
        s.juice.addTrauma(0.4);
        s.juice.triggerHitstop(0.04);
      } else {
        soundEngine.playBossHurt();
        s.juice.addTrauma(0.14);
      }

      if (s.bossHp <= 0) {
        s.gold += s.boss.rewardGold;
        s.score += 200 * s.wave;
        s.balls = [];
        s.pendingDrops = 0;
        s.particles.burst(BOARD_W / 2, 64, '#F5B700', 34, 240);
        if (s.wave >= MAX_WAVES) {
          finishRun(true);
        } else {
          soundEngine.playVictory();
          const nextW = s.wave + 1;
          const nextBoss = createBossWave(nextW);
          s.wave = nextW;
          s.boss = nextBoss;
          s.bossHp = nextBoss.maxHp;
          s.bossGhostHp = nextBoss.maxHp;
          s.phase = 'prep';
          setTipMessage(`Hạ Boss thành công! Nhận +${s.boss.rewardGold} Vàng, nâng cấp balo đón ${nextBoss.name}!`);
        }
      }
      syncHud();
    };

    const loop = (now: number) => {
      const rawDt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      const s = simRef.current;

      if (s.status === 'playing') {
        const { simDt, shakeX, shakeY } = s.juice.step(rawDt);

        s.bossGhostHp += (s.bossHp - s.bossGhostHp) * Math.min(1, rawDt * 5.5);
        s.bossHitFlash = Math.max(0, s.bossHitFlash - rawDt);
        s.bossTelegraph = Math.max(0, s.bossTelegraph - rawDt);
        s.particles.update(rawDt);
        s.texts.update(rawDt);
        for (let i = s.beams.length - 1; i >= 0; i--) {
          s.beams[i].life -= rawDt;
          if (s.beams[i].life <= 0) s.beams.splice(i, 1);
        }

        for (let r = 0; r < GRID_ROWS; r++) {
          for (let c = 0; c < GRID_COLS; c++) {
            const tile = s.grid[r][c];
            if (!tile) continue;
            tile.hitFlash = Math.max(0, tile.hitFlash - rawDt);
            tile.cooldown = Math.max(0, tile.cooldown - rawDt);
          }
        }

        if (simDt > 0 && s.phase === 'dropping') {
          s.roundTimer += simDt;

          // Thả từng quả cầu năng lượng từ miệng balo
          if (s.pendingDrops > 0) {
            s.dropTimer -= simDt;
            if (s.dropTimer <= 0) {
              const dropCols = [1, 2, 3];
              const colIdx = dropCols[s.pendingDrops % dropCols.length];
              const startX = GRID_X + colIdx * CELL_SIZE + CELL_SIZE / 2 + (Math.random() - 0.5) * 18;
              s.balls.push({
                id: s.nextBallId++,
                x: startX,
                y: 152,
                vx: (Math.random() - 0.5) * 90,
                vy: 140,
                radius: 8.5,
                bounces: 0,
                combo: 0,
                damageBoost: 1,
                alive: true,
              });
              s.pendingDrops -= 1;
              s.dropTimer = 0.34;
              soundEngine.playComboHit(0, 'arcane');
            }
          }

          // Vật lý bi rơi xuyên qua Balo
          for (let i = s.balls.length - 1; i >= 0; i--) {
            if (s.bossHp <= 0 || s.phase !== 'dropping' || s.status !== 'playing') break;
            const b = s.balls[i];
            if (!b) continue;
            integrateBall(b, simDt, 610, 720);
            resolveWallBounds(b, GRID_X + 2, GRID_X + GRID_COLS * CELL_SIZE - 2, 146, 0.85);

            for (let r = 0; r < GRID_ROWS; r++) {
              if (s.bossHp <= 0 || s.phase !== 'dropping') break;
              for (let c = 0; c < GRID_COLS; c++) {
                if (s.bossHp <= 0 || s.phase !== 'dropping') break;
                const tile = s.grid[r][c];
                if (!tile) continue;
                const cx = GRID_X + c * CELL_SIZE + CELL_SIZE / 2;
                const cy = GRID_Y + r * CELL_SIZE + CELL_SIZE / 2;

                let hit = false;
                if (tile.kind === 'shield' || tile.kind === 'spring') {
                  const half = 24;
                  const ax = tile.slope === 'flat' ? cx - half : cx - half * 0.8;
                  const ay =
                    tile.slope === 'slash'
                      ? cy + half * 0.72
                      : tile.slope === 'backslash'
                        ? cy - half * 0.72
                        : cy;
                  const bx = tile.slope === 'flat' ? cx + half : cx + half * 0.8;
                  const by =
                    tile.slope === 'slash'
                      ? cy - half * 0.72
                      : tile.slope === 'backslash'
                        ? cy + half * 0.72
                        : cy;
                  const extra = tile.kind === 'spring' ? 310 + tile.level * 45 : 55;
                  const res = resolveSegmentBumperCollision(b, ax, ay, bx, by, 7, 0.96, extra);
                  hit = res.hit;
                  if (hit && tile.kind === 'spring') {
                    // Đảm bảo lò xo luôn hất mạnh lên trên tạo vòng lặp!
                    b.vy = -Math.max(430, Math.abs(b.vy) + 120);
                    b.vx += (Math.random() - 0.5) * 140;
                  }
                } else {
                  const res = resolveCirclePegCollision(b, cx, cy, 20, 0.88, 250);
                  hit = res.hit;
                }

                if (hit && tile.cooldown <= 0) {
                  tile.hitFlash = 0.28;
                  tile.cooldown = 0.14;
                  b.combo += 1;
                  const entry = GEAR_CATALOG.find((e) => e.kind === tile.kind)!;
                  const elStyle = ELEMENT_STYLES[entry.element];
                  soundEngine.playComboHit(b.combo, entry.element);
                  s.particles.burst(cx, cy, elStyle.color, 9, 130);

                  if (tile.kind === 'shield') {
                    const gain = 6 * tile.level;
                    s.playerShield = Math.min(90, s.playerShield + gain);
                    soundEngine.playShield();
                    s.texts.spawn(cx, cy - 12, `+${gain} Giáp`, '#4ADE80', false);
                    syncHud();
                  } else if (tile.kind === 'spring') {
                    b.damageBoost = Math.min(2.6, b.damageBoost + 0.25 * tile.level);
                    s.texts.spawn(cx, cy - 14, `HẤT x${b.damageBoost.toFixed(1)}`, '#F5B700', true);
                  } else if (tile.kind === 'splitter') {
                    if (s.balls.length < 5) {
                      s.balls.push({
                        id: s.nextBallId++,
                        x: cx + 10,
                        y: cy - 10,
                        vx: -b.vx * 0.95,
                        vy: -240,
                        radius: 8,
                        bounces: b.bounces,
                        combo: b.combo,
                        damageBoost: b.damageBoost,
                        alive: true,
                      });
                      s.texts.spawn(cx, cy - 12, 'NHÂN BI!', '#F97316', true);
                    }
                    const dmg = computeHitDamage({
                      baseDamage: 10,
                      level: tile.level,
                      element: 'fire',
                      comboCount: b.combo,
                      bonusMultiplier: b.damageBoost,
                      rngValue: Math.random(),
                    });
                    damageBoss(cx, cy, dmg.damage, 'fire', dmg.isCrit);
                  } else if (tile.kind === 'lightning') {
                    const dmg = computeHitDamage({
                      baseDamage: 12,
                      level: tile.level,
                      element: 'lightning',
                      comboCount: b.combo,
                      bonusMultiplier: b.damageBoost,
                      rngValue: Math.random(),
                    });
                    damageBoss(cx, cy, dmg.damage, 'lightning', dmg.isCrit);
                    if (s.bossHp > 0) {
                      damageBoss(cx + 12, cy - 8, Math.max(4, Math.round(dmg.damage * 0.45)), 'lightning', false);
                    }
                  } else {
                    const dmg = computeHitDamage({
                      baseDamage: 15,
                      level: tile.level,
                      element: 'steel',
                      comboCount: b.combo,
                      bonusMultiplier: b.damageBoost,
                      rngValue: Math.random(),
                    });
                    damageBoss(cx, cy, dmg.damage, 'steel', dmg.isCrit);
                  }
                }
              }
            }

            if (s.bossHp <= 0 || s.phase !== 'dropping') break;
            // Rơi khỏi đáy balo hoặc kẹt vòng lặp quá 11s -> thu hồi bi
            if (b.y - b.radius > GRID_Y + GRID_ROWS * CELL_SIZE + 26 || s.roundTimer > 11) {
              s.balls.splice(i, 1);
            }
          }

          // Kết thúc pha thả bi -> Boss phản đòn & nhận vàng thưởng
          if (s.pendingDrops === 0 && s.balls.length === 0 && s.bossHp > 0) {
            const hitRes = applyIncomingPlayerDamage(s.playerHp, s.playerShield, s.boss.attackDamage);
            s.playerHp = hitRes.hp;
            s.playerShield = hitRes.shield;
            s.bossTelegraph = 0.35;
            soundEngine.playPlayerHurt();
            s.juice.addTrauma(0.5);
            s.texts.spawn(
              BOARD_W / 2,
              130,
              hitRes.hpLost > 0 ? `Boss -${hitRes.hpLost} HP` : 'Khiên đỡ trọn!',
              hitRes.hpLost > 0 ? '#F87171' : '#4ADE80',
              hitRes.hpLost > 0
            );
            if (s.playerHp <= 0) {
              finishRun(false);
            } else {
              s.gold += 22;
              s.phase = 'prep';
              setTipMessage('Nhận +22 Vàng! Hãy mua, ghép lên sao hoặc xoay góc trước lượt thả bi tiếp theo.');
            }
            syncHud();
          }
        }

        // === RENDER ===
        ctx.save();
        ctx.clearRect(0, 0, BOARD_W, BOARD_H);
        ctx.translate(shakeX, shakeY);

        ctx.fillStyle = '#121622';
        ctx.fillRect(0, 0, BOARD_W, BOARD_H);

        // Khoang Boss
        ctx.fillStyle = s.bossTelegraph > 0 ? '#2D161E' : '#192031';
        ctx.fillRect(0, 0, BOARD_W, 134);
        ctx.strokeStyle = '#2B354D';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, 134);
        ctx.lineTo(BOARD_W, 134);
        ctx.stroke();

        // Boss silhouette
        const bx = BOARD_W / 2;
        const by = 54;
        ctx.save();
        ctx.translate(bx, by);
        const sc = s.bossHitFlash > 0 ? 1.1 : 1;
        ctx.scale(sc, sc);
        ctx.fillStyle = s.bossHitFlash > 0 ? '#FFFFFF' : s.boss.accentColor;
        ctx.strokeStyle = '#0B0E16';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.roundRect(-26, -22, 52, 44, 10);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#0E1118';
        ctx.fillRect(-11, -5, 7, 6);
        ctx.fillRect(4, -5, 7, 6);
        ctx.restore();

        // Boss HP Bar
        const barW = 264;
        const barX = (BOARD_W - barW) / 2;
        ctx.fillStyle = '#0B0F17';
        ctx.fillRect(barX, 92, barW, 15);
        ctx.fillStyle = '#FDE047';
        ctx.fillRect(barX, 92, barW * Math.max(0, s.bossGhostHp / s.boss.maxHp), 15);
        ctx.fillStyle = '#E84855';
        ctx.fillRect(barX, 92, barW * Math.max(0, s.bossHp / s.boss.maxHp), 15);
        ctx.strokeStyle = '#36415C';
        ctx.strokeRect(barX, 92, barW, 15);
        ctx.font = '700 11px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineWidth = 3;
        ctx.strokeStyle = 'rgba(10, 13, 20, 0.92)';
        const bossLabel = `${s.boss.name} · ${Math.ceil(s.bossHp)}/${s.boss.maxHp}`;
        ctx.strokeText(bossLabel, BOARD_W / 2, 100);
        ctx.fillStyle = '#FFFFFF';
        ctx.fillText(bossLabel, BOARD_W / 2, 100);

        ctx.font = '600 11px "Plus Jakarta Sans", sans-serif';
        ctx.fillStyle = '#94A3B8';
        ctx.fillText(`Miệng thả 3 bi năng lượng · Đòn Boss: ${s.boss.attackDamage} DMG`, BOARD_W / 2, 122);

        // 3 ống thả bi phía trên Balo
        [1, 2, 3].forEach((cIdx) => {
          const sx = GRID_X + cIdx * CELL_SIZE + CELL_SIZE / 2;
          ctx.fillStyle = '#252E42';
          ctx.fillRect(sx - 12, 140, 24, 18);
          ctx.strokeStyle = '#F5A623';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(sx - 12, 140, 24, 18);
        });

        // Khung Balo 5x5
        ctx.fillStyle = '#151B28';
        ctx.fillRect(GRID_X - 4, GRID_Y - 4, GRID_COLS * CELL_SIZE + 8, GRID_ROWS * CELL_SIZE + 8);
        ctx.strokeStyle = '#384461';
        ctx.lineWidth = 3;
        ctx.strokeRect(GRID_X - 4, GRID_Y - 4, GRID_COLS * CELL_SIZE + 8, GRID_ROWS * CELL_SIZE + 8);

        // Vẽ từng ô Balo & Trang bị
        for (let r = 0; r < GRID_ROWS; r++) {
          for (let c = 0; c < GRID_COLS; c++) {
            const x = GRID_X + c * CELL_SIZE;
            const y = GRID_Y + r * CELL_SIZE;
            const cx = x + CELL_SIZE / 2;
            const cy = y + CELL_SIZE / 2;

            ctx.fillStyle = '#101520';
            ctx.fillRect(x + 3, y + 3, CELL_SIZE - 6, CELL_SIZE - 6);
            ctx.strokeStyle = '#222B3F';
            ctx.lineWidth = 1.2;
            ctx.strokeRect(x + 3, y + 3, CELL_SIZE - 6, CELL_SIZE - 6);

            const tile = s.grid[r][c];
            if (!tile) continue;
            const entry = GEAR_CATALOG.find((e) => e.kind === tile.kind)!;
            const el = ELEMENT_STYLES[entry.element];
            const flash = tile.hitFlash > 0;

            if (tile.kind === 'shield' || tile.kind === 'spring') {
              const half = 22;
              const ax = tile.slope === 'flat' ? cx - half : cx - half * 0.78;
              const ay =
                tile.slope === 'slash'
                  ? cy + half * 0.7
                  : tile.slope === 'backslash'
                    ? cy - half * 0.7
                    : cy;
              const bx2 = tile.slope === 'flat' ? cx + half : cx + half * 0.78;
              const by2 =
                tile.slope === 'slash'
                  ? cy - half * 0.7
                  : tile.slope === 'backslash'
                    ? cy + half * 0.7
                    : cy;
              ctx.lineCap = 'round';
              ctx.lineWidth = 10;
              ctx.strokeStyle = flash ? '#FFFFFF' : el.color;
              ctx.beginPath();
              ctx.moveTo(ax, ay);
              ctx.lineTo(bx2, by2);
              ctx.stroke();

              ctx.font = '700 10px "Plus Jakarta Sans", sans-serif';
              ctx.fillStyle = '#CBD5E1';
              ctx.fillText(tile.kind === 'spring' ? 'LÒ XO' : 'KHIÊN', cx, y + CELL_SIZE - 11);
            } else {
              ctx.beginPath();
              ctx.arc(cx, cy, 20 + (flash ? 3 : 0), 0, Math.PI * 2);
              ctx.fillStyle = flash ? '#FFFFFF' : '#1E273A';
              ctx.fill();
              ctx.lineWidth = 2.8;
              ctx.strokeStyle = el.color;
              ctx.stroke();

              ctx.font = '700 11px "JetBrains Mono", monospace';
              ctx.fillStyle = flash ? '#0E1118' : el.color;
              const sym = tile.kind === 'sword' ? 'KIẾM' : tile.kind === 'lightning' ? 'SÉT' : 'x2';
              ctx.fillText(sym, cx, cy);
            }

            // Số sao cấp ghép
            ctx.font = '700 10px sans-serif';
            ctx.fillStyle = '#FDE047';
            ctx.fillText('★'.repeat(tile.level), cx, y + 12);
          }
        }

        // Tia công kích
        for (let i = 0; i < s.beams.length; i++) {
          const bm = s.beams[i];
          ctx.globalAlpha = Math.max(0, bm.life / bm.maxLife);
          ctx.strokeStyle = bm.color;
          ctx.lineWidth = 3.5;
          ctx.beginPath();
          ctx.moveTo(bm.x1, bm.y1);
          ctx.lineTo(bm.x2, bm.y2);
          ctx.stroke();
        }
        ctx.globalAlpha = 1;

        // Bi Năng Lượng đang rơi
        for (let i = 0; i < s.balls.length; i++) {
          const b = s.balls[i];
          ctx.beginPath();
          ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
          ctx.fillStyle = b.damageBoost > 1.2 ? '#FDE047' : '#F8FAFC';
          ctx.fill();
          ctx.strokeStyle = '#F5A623';
          ctx.lineWidth = 2;
          ctx.stroke();
        }

        s.particles.draw(ctx);
        s.texts.draw(ctx);
        ctx.restore();
      }

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [syncHud]);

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

  const renderGearIcon = (kind: GearKind) => {
    if (kind === 'sword') return <SwordIcon className="w-4 h-4 shrink-0" />;
    if (kind === 'lightning') return <LightningIcon className="w-4 h-4 shrink-0" />;
    if (kind === 'shield') return <ShieldIcon className="w-4 h-4 shrink-0" />;
    if (kind === 'spring') return <SpringIcon className="w-4 h-4 shrink-0" />;
    return <SplitIcon className="w-4 h-4 shrink-0" />;
  };

  return (
    <GameHudShell
      gameId="backpack_pinball"
      gameTitle="Cỗ Máy Balo Pinball"
      wave={wave}
      maxWaves={MAX_WAVES}
      gold={gold}
      score={score}
      status={status}
      muted={muted}
      summary={summary}
      onToggleMute={onToggleMute}
      onTogglePause={handleTogglePause}
      onRestart={resetRun}
      onExitToHub={onExitToHub}
      onSwitchGame={onSwitchGame}
    >
      <div className="w-full max-w-4xl flex flex-col lg:flex-row items-center lg:items-stretch justify-center gap-4">
        {/* Canvas + Accessible Transparent Grid Overlay during Prep */}
        <div className="relative w-full max-w-[390px] sm:max-w-[420px] aspect-[420/600]">
          <canvas
            ref={canvasRef}
            width={BOARD_W}
            height={BOARD_H}
            data-testid="game2-canvas"
            className="w-full h-full rounded-xl border-2 border-[#2A334A] shadow-2xl bg-[#121622]"
          />

          {/* Interactive 5x5 Cell Hit Buttons (chỉ bật trong pha Xếp Balo để đảm bảo Accessibility & Touch chính xác 100%) */}
          {phase === 'prep' && status === 'playing' && (
            <div
              className="absolute grid grid-cols-5 grid-rows-5"
              style={{
                left: `${(GRID_X / BOARD_W) * 100}%`,
                top: `${(GRID_Y / BOARD_H) * 100}%`,
                width: `${((GRID_COLS * CELL_SIZE) / BOARD_W) * 100}%`,
                height: `${((GRID_ROWS * CELL_SIZE) / BOARD_H) * 100}%`,
              }}
            >
              {simRef.current.grid.map((row, r) =>
                row.map((tile, c) => {
                  const isSel = selectedCell?.r === r && selectedCell?.c === c;
                  const canMergeHere =
                    selectedShopKind && tile && canMergeItems(tile, { kind: selectedShopKind, level: 1 });
                  return (
                    <button
                      key={`${r}-${c}`}
                      type="button"
                      aria-label={
                        tile
                          ? `Ô balo ${c + 1}-${r + 1}: ${tile.kind} cấp ${tile.level}`
                          : `Ô balo trống ${c + 1}-${r + 1}`
                      }
                      onClick={() => handleCellClick(r, c)}
                      className={`w-full h-full rounded transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#F5B700] ${
                        isSel
                          ? 'ring-2 ring-inset ring-[#F5B700] bg-[#F5B700]/15'
                          : canMergeHere
                            ? 'ring-2 ring-inset ring-[#22C55E] bg-[#22C55E]/15'
                            : 'hover:bg-white/10'
                      }`}
                    />
                  );
                })
              )}
            </div>
          )}
        </div>

        {/* Right Side Prep Shop & Action Panel */}
        <aside className="w-full max-w-[390px] lg:w-80 flex flex-col justify-between gap-3 rounded-xl bg-[#141926] border border-[#252E42] p-4">
          <div className="space-y-3">
            {/* Vitality + Boss */}
            <div className="flex items-center justify-between text-xs text-[#94A3B8]">
              <span>Sinh lực: <strong className="font-mono-num text-[#4ADE80]">{playerHp}/100</strong></span>
              <span>Giáp: <strong className="font-mono-num text-[#22D3EE]">{playerShield}</strong></span>
            </div>
            <div className="flex items-center justify-between text-xs text-[#94A3B8]">
              <span>{bossName}</span>
              <span className="font-mono-num text-[#F87171] font-semibold" data-testid="game2-boss-hp">
                {Math.ceil(bossHp)}/{bossMaxHp} HP
              </span>
            </div>

            {/* Primary Drop CTA */}
            <button
              type="button"
              disabled={phase !== 'prep'}
              onClick={startDropPhase}
              className="w-full py-3 px-4 rounded-lg bg-[#F5A623] hover:bg-[#FFB73B] disabled:bg-[#2A3347] disabled:text-[#64748B] text-[#0E1118] font-bold text-sm transition-colors cursor-pointer whitespace-nowrap"
            >
              {phase === 'prep' ? 'Thả Bi Chạy Máy (Space)' : 'Cỗ Máy Đang Hoạt Động...'}
            </button>

            {/* Gear Shop List */}
            <div className="pt-2 border-t border-[#232B3E]">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-[#CBD5E1]">Cửa hàng trang bị balo</span>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedShopKind(null);
                    setTipMessage('Chế độ Chỉnh Sửa: Chạm ô bất kỳ để Xoay góc, Di chuyển hoặc Ghép 2 món giống nhau.');
                  }}
                  className={`text-xs px-2 py-1 rounded transition-colors cursor-pointer ${
                    selectedShopKind === null
                      ? 'bg-[#22D3EE]/20 text-[#22D3EE] font-semibold'
                      : 'text-[#94A3B8] hover:text-white'
                  }`}
                >
                  Chế độ Xoay/Ghép
                </button>
              </div>

              <div className="space-y-1.5">
                {GEAR_CATALOG.map((item) => {
                  const active = selectedShopKind === item.kind;
                  return (
                    <button
                      key={item.kind}
                      type="button"
                      disabled={phase !== 'prep'}
                      onClick={() => {
                        setSelectedShopKind(item.kind);
                        setSelectedCell(null);
                        setTipMessage(`Đang chọn ${item.name} (${item.cost} Vàng). Chạm ô trống để đặt hoặc chạm món giống để ghép!`);
                      }}
                      className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg border text-left transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#222B40] border-[#F5A623] text-white'
                          : 'bg-[#1A2132] border-[#263047] hover:bg-[#212A3E] text-[#CBD5E1]'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        {renderGearIcon(item.kind)}
                        <div className="min-w-0">
                          <div className="text-xs font-bold leading-tight truncate">{item.name}</div>
                          <div className="text-[11px] text-[#94A3B8] truncate">{item.shortDesc}</div>
                        </div>
                      </div>
                      <span className="font-mono-num text-xs font-bold text-[#F5B700] shrink-0">
                        {item.cost}V
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="text-xs text-[#94A3B8] bg-[#101521] border border-[#222B3F] rounded-lg p-2.5 leading-relaxed">
            {tipMessage}
          </div>
        </aside>
      </div>
    </GameHudShell>
  );
};
