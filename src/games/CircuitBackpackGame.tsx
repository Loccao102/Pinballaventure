import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  canMergeItems,
  computeHitDamage,
  ELEMENT_STYLES,
  ElementKind,
  ItemLevel,
  resolveMergeLevel,
} from '../core/combatEngine';
import {
  CardinalDir,
  CircuitTile,
  CircuitTileKind,
  rotateDirClockwise,
  solveCircuitPulse,
} from '../core/circuitSolver';
import { CameraJuice, FloatingTextPool, ParticlePool, soundEngine } from '../core/juiceKit';
import { GameId, platformKit } from '../core/platformKit';
import { GameHudShell, RunSummaryStats, ShellStatus } from '../components/GameHudShell';
import {
  BowIcon,
  CannonIcon,
  CoreIcon,
  FireIcon,
  GearIcon,
  HammerIcon,
  LightningIcon,
  PrismIcon,
} from '../components/GameIcons';

const LANE_W = 420;
const LANE_H = 225;
const GRID_SIZE = 5;
const MAX_WAVES = 3;

type EnemyArchetype = 'swarmer' | 'tank' | 'ranged' | 'boss';

interface LaneEnemy {
  id: number;
  archetype: EnemyArchetype;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  speed: number;
  armor: number;
  hitFlash: number;
  attackTimer: number;
  telegraphing: boolean;
  koTimer: number; // Hiệu ứng gục ngã 0.3s trước khi biến mất
}

interface LaneProjectile {
  x: number;
  y: number;
  vx: number;
  vy: number;
  damage: number;
  element: ElementKind;
  isCrit: boolean;
  chainBonus: number;
  splash: boolean;
  fromEnemy?: boolean;
}

interface ModuleOffer {
  kind: Exclude<CircuitTileKind, 'core'>;
  name: string;
  desc: string;
  cost: number;
  element: ElementKind;
}

const MODULE_CATALOG: ModuleOffer[] = [
  { kind: 'conduit', name: 'Bánh Răng', desc: 'Dẫn xung & +15% lực', cost: 10, element: 'steel' },
  { kind: 'prism', name: 'Lăng Kính', desc: 'Tách 1 xung thành 2 tia!', cost: 18, element: 'arcane' },
  { kind: 'lightning_gem', name: 'Ngọc Sét', desc: 'Giật lan sang nhiều quái', cost: 18, element: 'lightning' },
  { kind: 'fire_gem', name: 'Ngọc Lửa', desc: 'Tăng mạnh Crit & nổ lan', cost: 18, element: 'fire' },
  { kind: 'cannon', name: 'Pháo Nổ', desc: 'Bắn đạn pháo sát thương diện rộng', cost: 20, element: 'fire' },
  { kind: 'bow', name: 'Cung Tiễn', desc: 'Tốc độ nhanh, xuyên chuẩn', cost: 16, element: 'lightning' },
  { kind: 'hammer', name: 'Búa Chấn', desc: 'Đập đẩy lùi tuyến đầu', cost: 20, element: 'steel' },
];

function createStarterCircuit(): Array<Array<CircuitTile | null>> {
  const g: Array<Array<CircuitTile | null>> = Array.from({ length: GRID_SIZE }, () =>
    Array.from({ length: GRID_SIZE }, () => null)
  );
  // Lõi năng lượng ở chính giữa (2,2)
  g[2][2] = { id: 'core', kind: 'core', level: 1, dir: 0 };
  // Mạch khởi đầu hoạt động ngay từ giây đầu tiên!
  g[1][2] = { id: 'p1', kind: 'prism', level: 1, dir: 0 }; // Nhận từ Lõi -> bắn Lên (0) & Phải (1)
  g[0][2] = { id: 'w1', kind: 'cannon', level: 1, dir: 0 };
  g[1][3] = { id: 'w2', kind: 'bow', level: 1, dir: 1 };
  g[2][1] = { id: 'g1', kind: 'lightning_gem', level: 1, dir: 3 }; // Nhận từ Lõi -> truyền Sang Trái (3)
  g[2][0] = { id: 'w3', kind: 'hammer', level: 1, dir: 3 };
  return g;
}

const DIR_ARROW: Record<CardinalDir, string> = {
  0: '↑',
  1: '→',
  2: '↓',
  3: '←',
};

interface CircuitBackpackGameProps {
  muted: boolean;
  onToggleMute: () => void;
  onExitToHub: () => void;
  onSwitchGame: (gameId: GameId) => void;
}

export const CircuitBackpackGame: React.FC<CircuitBackpackGameProps> = ({
  muted,
  onToggleMute,
  onExitToHub,
  onSwitchGame,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [status, setStatus] = useState<ShellStatus>('playing');
  const [waveActive, setWaveActive] = useState(false);
  const [wave, setWave] = useState(1);
  const [gold, setGold] = useState(38);
  const [score, setScore] = useState(0);
  const [gateHp, setGateHp] = useState(100);
  const [enemiesLeft, setEnemiesLeft] = useState(0);
  const [grid, setGrid] = useState<Array<Array<CircuitTile | null>>>(() => createStarterCircuit());
  const [selectedOffer, setSelectedOffer] = useState<Exclude<CircuitTileKind, 'core'> | null>(null);
  const [pulseHighlightTick, setPulseHighlightTick] = useState(0);
  const [tip, setTip] = useState('Chạm ô trên Balo để xoay mũi tên nối mạch từ Lõi vàng → Vũ khí, rồi bấm Bắt Đầu Đợt!');
  const [summary, setSummary] = useState<RunSummaryStats | undefined>(undefined);

  // Giải mạch live để hiển thị đường nối sáng trực quan & nạp cho vòng lặp chiến đấu
  const solvedCircuit = useMemo(() => solveCircuitPulse(grid), [grid]);

  const simRef = useRef({
    status: 'playing' as ShellStatus,
    waveActive: false,
    wave: 1,
    gold: 38,
    score: 0,
    gateHp: 100,
    gateHitFlash: 0,
    enemies: [] as LaneEnemy[],
    spawnQueue: [] as EnemyArchetype[],
    spawnTimer: 0,
    pulseTimer: 0.4,
    projectiles: [] as LaneProjectile[],
    particles: new ParticlePool(240),
    texts: new FloatingTextPool(48),
    juice: new CameraJuice(),
    nextEnemyId: 1,
    nextTileId: 50,
    kills: 0,
    solved: solveCircuitPulse(createStarterCircuit()),
  });

  // Đồng bộ mạch đã giải vào ref mà không reset canvas
  useEffect(() => {
    simRef.current.solved = solvedCircuit;
  }, [solvedCircuit]);

  const syncHud = useCallback(() => {
    const s = simRef.current;
    setWaveActive(s.waveActive);
    setWave(s.wave);
    setGold(s.gold);
    setScore(s.score);
    setGateHp(s.gateHp);
    setEnemiesLeft(s.spawnQueue.length + s.enemies.filter((e) => e.hp > 0).length);
  }, []);

  const resetRun = useCallback(() => {
    const starter = createStarterCircuit();
    const s = simRef.current;
    s.status = 'playing';
    s.waveActive = false;
    s.wave = 1;
    s.gold = 38;
    s.score = 0;
    s.gateHp = 100;
    s.gateHitFlash = 0;
    s.enemies = [];
    s.spawnQueue = [];
    s.projectiles = [];
    s.particles.clear();
    s.texts.clear();
    s.juice.reset();
    s.kills = 0;
    s.solved = solveCircuitPulse(starter);

    setGrid(starter);
    setStatus('playing');
    setSelectedOffer(null);
    setSummary(undefined);
    setTip('Xoay mũi tên nối mạch từ Lõi → Lăng kính/Ngọc → Vũ khí, rồi bấm Bắt Đầu Đợt!');
    syncHud();
  }, [syncHud]);

  const startWave = useCallback(() => {
    const s = simRef.current;
    if (s.status !== 'playing' || s.waveActive) return;

    const queue: EnemyArchetype[] =
      s.wave === 1
        ? ['swarmer', 'swarmer', 'tank', 'swarmer', 'ranged', 'tank']
        : s.wave === 2
          ? ['swarmer', 'ranged', 'tank', 'swarmer', 'ranged', 'tank', 'swarmer', 'ranged']
          : ['tank', 'ranged', 'swarmer', 'tank', 'ranged', 'boss', 'swarmer', 'ranged'];

    s.spawnQueue = queue;
    s.spawnTimer = 0.2;
    s.pulseTimer = 0.35;
    s.waveActive = true;
    soundEngine.playMerge(2);
    syncHud();
  }, [syncHud]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {
        if (simRef.current.status === 'playing' && !simRef.current.waveActive) {
          e.preventDefault();
          startWave();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [startWave]);

  const handleGridCellClick = (r: number, c: number) => {
    const s = simRef.current;
    if (s.status !== 'playing') return;

    const current = grid[r][c];
    if (current?.kind === 'core') {
      setTip('Lõi Năng Lượng ở trung tâm tự phát xung ra cả 4 hướng xung quanh!');
      return;
    }

    if (selectedOffer) {
      const offer = MODULE_CATALOG.find((m) => m.kind === selectedOffer)!;
      if (!current) {
        if (s.gold < offer.cost) {
          setTip(`Chưa đủ vàng (cần ${offer.cost} Vàng cho ${offer.name}).`);
          return;
        }
        s.gold -= offer.cost;
        const nextGrid = grid.map((row) => [...row]);
        nextGrid[r][c] = {
          id: `t_${s.nextTileId++}`,
          kind: offer.kind,
          level: 1,
          dir: 0,
        };
        setGrid(nextGrid);
        soundEngine.playComboHit(3, offer.element);
        setTip(`Đã lắp ${offer.name}! Tắt chế độ mua và chạm vào ô để xoay hướng mũi tên.`);
        syncHud();
        return;
      }

      if (canMergeItems(current, { kind: offer.kind, level: 1 })) {
        if (s.gold < offer.cost) {
          setTip(`Cần ${offer.cost} Vàng để ghép ${offer.name} lên cấp.`);
          return;
        }
        const nextLvl = resolveMergeLevel(current, { kind: offer.kind, level: 1 });
        if (nextLvl) {
          s.gold -= offer.cost;
          const nextGrid = grid.map((row) => [...row]);
          nextGrid[r][c] = { ...current, level: nextLvl };
          setGrid(nextGrid);
          soundEngine.playMerge(nextLvl);
          setTip(`Ghép thành công ${offer.name} lên Cấp ${nextLvl}!`);
          syncHud();
          return;
        }
      }
      setTip('Ô này đã có linh kiện khác. Bấm "Chế độ Xoay" để xoay hướng mũi tên của nó.');
      return;
    }

    // Không chọn mua -> Xoay hướng mũi tên linh kiện 90 độ theo chiều kim đồng hồ!
    if (current) {
      const nextGrid = grid.map((row) => [...row]);
      nextGrid[r][c] = { ...current, dir: rotateDirClockwise(current.dir) };
      setGrid(nextGrid);
      soundEngine.playComboHit(2, 'steel');
      setTip(`Đã xoay hướng xuất năng lượng: ${DIR_ARROW[nextGrid[r][c]!.dir]}`);
    }
  };

  // Vòng lặp Canvas2D cho Chiến Trường Thủ Thành phía trên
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
      s.waveActive = false;
      const rec = platformKit.reportRunResult('circuit_defense', s.score, s.wave, victory);
      if (victory) soundEngine.playVictory();
      else soundEngine.playDefeat();
      setSummary({
        score: s.score,
        bestScore: rec.bestScore,
        waveReached: s.wave,
        maxWaves: MAX_WAVES,
        detailLabel: 'Quái hạ gục',
        detailValue: `${s.kills}`,
      });
      setStatus(s.status);
      syncHud();
    };

    const spawnEnemy = (arch: EnemyArchetype, waveNum: number) => {
      const s = simRef.current;
      const scale = 1 + (waveNum - 1) * 0.35;
      const yLane = 52 + Math.random() * 124;
      if (arch === 'swarmer') {
        s.enemies.push({
          id: s.nextEnemyId++,
          archetype: 'swarmer',
          x: LANE_W + 14,
          y: yLane,
          hp: Math.round(34 * scale),
          maxHp: Math.round(34 * scale),
          speed: 52,
          armor: 0,
          hitFlash: 0,
          attackTimer: 1.0,
          telegraphing: false,
          koTimer: 0,
        });
      } else if (arch === 'tank') {
        s.enemies.push({
          id: s.nextEnemyId++,
          archetype: 'tank',
          x: LANE_W + 18,
          y: yLane,
          hp: Math.round(95 * scale),
          maxHp: Math.round(95 * scale),
          speed: 24,
          armor: 4,
          hitFlash: 0,
          attackTimer: 1.4,
          telegraphing: false,
          koTimer: 0,
        });
      } else if (arch === 'ranged') {
        s.enemies.push({
          id: s.nextEnemyId++,
          archetype: 'ranged',
          x: LANE_W + 16,
          y: yLane,
          hp: Math.round(52 * scale),
          maxHp: Math.round(52 * scale),
          speed: 35,
          armor: 1,
          hitFlash: 0,
          attackTimer: 2.1,
          telegraphing: false,
          koTimer: 0,
        });
      } else {
        s.enemies.push({
          id: s.nextEnemyId++,
          archetype: 'boss',
          x: LANE_W + 26,
          y: LANE_H / 2,
          hp: 420,
          maxHp: 420,
          speed: 16,
          armor: 5,
          hitFlash: 0,
          attackTimer: 2.4,
          telegraphing: false,
          koTimer: 0,
        });
      }
    };

    const damageEnemy = (e: LaneEnemy, dmg: number, element: ElementKind, isCrit: boolean) => {
      const s = simRef.current;
      if (e.hp <= 0) return;
      const applied = Math.max(1, dmg - e.armor);
      e.hp = Math.max(0, e.hp - applied);
      e.hitFlash = 0.12;
      const color = isCrit ? '#FDE047' : ELEMENT_STYLES[element].color;
      s.texts.spawn(e.x, e.y - 16, isCrit ? `CRIT -${applied}` : `-${applied}`, color, isCrit);
      s.particles.burst(e.x, e.y, color, isCrit ? 12 : 6, 130);

      if (e.hp <= 0) {
        e.koTimer = 0.28;
        s.kills += 1;
        const bounty = e.archetype === 'boss' ? 40 : e.archetype === 'tank' ? 12 : 8;
        s.gold += bounty;
        s.score += bounty * 12;
        s.particles.burst(e.x, e.y, '#F5B700', 14, 150);
        soundEngine.playBossHurt();
        syncHud();
      }
    };

    const loop = (now: number) => {
      const rawDt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      const s = simRef.current;

      if (s.status === 'playing') {
        const { simDt, shakeX, shakeY } = s.juice.step(rawDt);
        s.gateHitFlash = Math.max(0, s.gateHitFlash - rawDt);
        s.particles.update(rawDt);
        s.texts.update(rawDt);

        if (simDt > 0 && s.waveActive) {
          // Ra quái theo hàng đợi
          if (s.spawnQueue.length > 0) {
            s.spawnTimer -= simDt;
            if (s.spawnTimer <= 0) {
              const nextArch = s.spawnQueue.shift()!;
              spawnEnemy(nextArch, s.wave);
              s.spawnTimer = nextArch === 'swarmer' ? 1.05 : 1.75;
              syncHud();
            }
          }

          // Nhịp phát xung từ Lõi Balo -> kích hoạt các vũ khí nối mạch!
          s.pulseTimer -= simDt;
          const aliveEnemies = s.enemies.filter((e) => e.hp > 0);
          if (s.pulseTimer <= 0 && aliveEnemies.length > 0) {
            s.pulseTimer = 1.02;
            setPulseHighlightTick((t) => t + 1);
            const triggers = s.solved.weaponTriggers;
            if (triggers.length > 0) {
              soundEngine.playComboHit(Math.min(8, triggers.length + 1), triggers[0].element);
            }

            triggers.forEach((trig, idx) => {
              // Chọn mục tiêu gần cổng nhất
              const sorted = [...aliveEnemies].sort((a, b) => a.x - b.x);
              const target = sorted[idx % sorted.length];
              if (!target) return;

              const startX = 48;
              const startY = 48 + ((trig.col * 37 + trig.row * 29) % 130);
              const dx = target.x - startX;
              const dy = target.y - startY;
              const dist = Math.hypot(dx, dy) || 1;
              const speed = trig.weaponKind === 'bow' ? 430 : trig.weaponKind === 'cannon' ? 300 : 250;
              const baseDmg = trig.weaponKind === 'cannon' ? 18 : trig.weaponKind === 'hammer' ? 20 : 14;
              const calc = computeHitDamage({
                baseDamage: baseDmg,
                level: trig.level,
                element: trig.element,
                comboCount: trig.step,
                bonusMultiplier: trig.damageMultiplier,
                rngValue: Math.random(),
              });

              s.projectiles.push({
                x: startX,
                y: startY,
                vx: (dx / dist) * speed,
                vy: (dy / dist) * speed,
                damage: calc.damage,
                element: trig.element,
                isCrit: calc.isCrit,
                chainBonus: trig.chainBonus,
                splash: trig.weaponKind === 'cannon' || trig.weaponKind === 'hammer',
              });
            });
          }

          // Cập nhật đạn
          for (let i = s.projectiles.length - 1; i >= 0; i--) {
            const p = s.projectiles[i];
            p.x += p.vx * simDt;
            p.y += p.vy * simDt;

            if (p.fromEnemy) {
              if (p.x <= 42) {
                s.gateHp = Math.max(0, s.gateHp - p.damage);
                s.gateHitFlash = 0.25;
                soundEngine.playPlayerHurt();
                s.juice.addTrauma(0.35);
                s.texts.spawn(48, p.y, `-${p.damage} Cổng`, '#F87171', false);
                s.projectiles.splice(i, 1);
                syncHud();
                if (s.gateHp <= 0) finishRun(false);
              }
              continue;
            }

            if (p.x > LANE_W + 20 || p.y < -10 || p.y > LANE_H + 10) {
              s.projectiles.splice(i, 1);
              continue;
            }

            // Va chạm quái
            let hitEnemy: LaneEnemy | null = null;
            for (let eIdx = 0; eIdx < s.enemies.length; eIdx++) {
              const en = s.enemies[eIdx];
              if (en.hp <= 0) continue;
              const hitR = en.archetype === 'boss' ? 24 : en.archetype === 'tank' ? 17 : 14;
              if (Math.hypot(p.x - en.x, p.y - en.y) <= hitR + 6) {
                hitEnemy = en;
                break;
              }
            }

            if (hitEnemy) {
              damageEnemy(hitEnemy, p.damage, p.element, p.isCrit);
              if (p.isCrit) {
                soundEngine.playCritHit();
                s.juice.triggerHitstop(0.03);
              }
              // Đẩy lùi / nổ lan
              if (p.splash) {
                hitEnemy.x = Math.min(LANE_W - 14, hitEnemy.x + 8);
                s.enemies.forEach((other) => {
                  if (other.id !== hitEnemy!.id && other.hp > 0 && Math.hypot(other.x - hitEnemy!.x, other.y - hitEnemy!.y) < 58) {
                    damageEnemy(other, Math.round(p.damage * 0.55), p.element, false);
                  }
                });
              }
              // Giật sét lan từ Ngọc Sét
              if (p.chainBonus > 0) {
                let chains = p.chainBonus;
                s.enemies.forEach((other) => {
                  if (chains > 0 && other.id !== hitEnemy!.id && other.hp > 0) {
                    chains -= 1;
                    damageEnemy(other, Math.round(p.damage * 0.6), 'lightning', false);
                  }
                });
              }
              s.projectiles.splice(i, 1);
            }
          }

          // Cập nhật hành vi riêng biệt cho 3+ loại quái
          for (let i = s.enemies.length - 1; i >= 0; i--) {
            const en = s.enemies[i];
            en.hitFlash = Math.max(0, en.hitFlash - simDt);

            if (en.hp <= 0) {
              en.koTimer -= simDt;
              if (en.koTimer <= 0) s.enemies.splice(i, 1);
              continue;
            }

            const stopX = en.archetype === 'ranged' ? 235 : 54;
            if (en.x > stopX) {
              en.x -= en.speed * simDt;
              if (en.archetype === 'swarmer') {
                en.y += Math.sin(now * 0.008 + en.id) * 28 * simDt;
                en.y = Math.max(36, Math.min(LANE_H - 34, en.y));
              }
            } else {
              // Tấn công có cảnh báo telegraph 0.65s
              en.attackTimer -= simDt;
              en.telegraphing = en.attackTimer <= 0.65;
              if (en.attackTimer <= 0) {
                en.telegraphing = false;
                if (en.archetype === 'ranged' || en.archetype === 'boss') {
                  en.attackTimer = en.archetype === 'boss' ? 2.2 : 2.0;
                  s.projectiles.push({
                    x: en.x - 14,
                    y: en.y,
                    vx: -175,
                    vy: 0,
                    damage: en.archetype === 'boss' ? 14 : 8,
                    element: 'fire',
                    isCrit: false,
                    chainBonus: 0,
                    splash: false,
                    fromEnemy: true,
                  });
                } else {
                  en.attackTimer = 1.25;
                  const meleeDmg = en.archetype === 'tank' ? 10 : 6;
                  s.gateHp = Math.max(0, s.gateHp - meleeDmg);
                  s.gateHitFlash = 0.25;
                  soundEngine.playPlayerHurt();
                  s.juice.addTrauma(0.35);
                  s.texts.spawn(48, en.y, `-${meleeDmg} Cổng`, '#F87171', false);
                  syncHud();
                  if (s.gateHp <= 0) finishRun(false);
                }
              }
            }
          }

          // Kiểm tra sạch đợt quái
          if (s.spawnQueue.length === 0 && s.enemies.length === 0 && s.gateHp > 0) {
            s.waveActive = false;
            s.projectiles = [];
            s.score += 220 * s.wave;
            s.gold += 30;
            if (s.wave >= MAX_WAVES) {
              finishRun(true);
            } else {
              soundEngine.playVictory();
              s.wave += 1;
              setTip(`Sạch đợt quái! Nhận +30 Vàng để nâng cấp mạch năng lượng cho Đợt ${s.wave}.`);
              syncHud();
            }
          }
        }

        // === RENDER CHIẾN TRƯỜNG ===
        ctx.save();
        ctx.clearRect(0, 0, LANE_W, LANE_H);
        ctx.translate(shakeX, shakeY);

        ctx.fillStyle = '#121723';
        ctx.fillRect(0, 0, LANE_W, LANE_H);

        // Làn đường tiến công
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.08)';
        ctx.lineWidth = 1;
        for (let ly = 45; ly < LANE_H; ly += 45) {
          ctx.beginPath();
          ctx.moveTo(46, ly);
          ctx.lineTo(LANE_W, ly);
          ctx.stroke();
        }

        // Cổng Thành bên trái + 3 ụ pháo mini
        ctx.fillStyle = s.gateHitFlash > 0 ? '#EF4444' : '#242F46';
        ctx.fillRect(8, 18, 34, LANE_H - 36);
        ctx.strokeStyle = '#F5A623';
        ctx.lineWidth = 2.5;
        ctx.strokeRect(8, 18, 34, LANE_H - 36);
        [56, 112, 168].forEach((ty) => {
          ctx.fillStyle = '#384664';
          ctx.fillRect(38, ty - 5, 10, 10);
          ctx.strokeStyle = '#F5A623';
          ctx.lineWidth = 1.4;
          ctx.strokeRect(38, ty - 5, 10, 10);
        });

        // Thanh máu Cổng ngay trên đỉnh
        ctx.fillStyle = '#0A0E17';
        ctx.fillRect(54, 10, 140, 12);
        ctx.fillStyle = '#22C55E';
        ctx.fillRect(54, 10, 140 * Math.max(0, s.gateHp / 100), 12);
        ctx.strokeStyle = '#334155';
        ctx.strokeRect(54, 10, 140, 12);
        ctx.font = '700 10px "JetBrains Mono", monospace';
        ctx.fillStyle = '#FFFFFF';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(`CỔNG ${s.gateHp}/100`, 58, 16);

        ctx.textAlign = 'right';
        ctx.fillStyle = '#94A3B8';
        ctx.fillText(
          s.waveActive
            ? `Đợt ${s.wave}/${MAX_WAVES} · ${s.solved.weaponTriggers.length} vũ khí đang nối mạch`
            : `Đang chuẩn bị Đợt ${s.wave}/${MAX_WAVES}`,
          LANE_W - 12,
          16
        );

        // Vẽ Quái với 3+ hình dáng phân biệt rõ
        for (let i = 0; i < s.enemies.length; i++) {
          const en = s.enemies[i];
          ctx.save();
          ctx.translate(en.x, en.y);
          if (en.hp <= 0) {
            ctx.globalAlpha = Math.max(0, en.koTimer / 0.28);
            ctx.rotate(0.5);
          }

          if (en.telegraphing) {
            ctx.beginPath();
            ctx.arc(0, 0, en.archetype === 'boss' ? 30 : 20, 0, Math.PI * 2);
            ctx.strokeStyle = '#EF4444';
            ctx.lineWidth = 2.5;
            ctx.stroke();
          }

          ctx.fillStyle =
            en.hitFlash > 0
              ? '#FFFFFF'
              : en.archetype === 'swarmer'
                ? '#F43F5E'
                : en.archetype === 'tank'
                  ? '#94A3B8'
                  : en.archetype === 'ranged'
                    ? '#F97316'
                    : '#EAB308';
          ctx.strokeStyle = '#0B0F17';
          ctx.lineWidth = 2.5;

          if (en.archetype === 'swarmer') {
            ctx.beginPath();
            ctx.moveTo(-12, 0);
            ctx.lineTo(10, -10);
            ctx.lineTo(10, 10);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();
          } else if (en.archetype === 'tank') {
            ctx.beginPath();
            ctx.roundRect(-15, -14, 30, 28, 5);
            ctx.fill();
            ctx.stroke();
          } else if (en.archetype === 'ranged') {
            ctx.beginPath();
            ctx.arc(0, 0, 12, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
          } else {
            ctx.beginPath();
            ctx.roundRect(-22, -20, 44, 40, 8);
            ctx.fill();
            ctx.stroke();
          }

          // Thanh HP nhỏ trên đầu quái
          if (en.hp > 0) {
            const bw = en.archetype === 'boss' ? 42 : 26;
            ctx.fillStyle = '#0B0F17';
            ctx.fillRect(-bw / 2, -22, bw, 4);
            ctx.fillStyle = '#EF4444';
            ctx.fillRect(-bw / 2, -22, bw * (en.hp / en.maxHp), 4);
          }
          ctx.restore();
        }

        // Vẽ Đạn
        for (let i = 0; i < s.projectiles.length; i++) {
          const p = s.projectiles[i];
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.fromEnemy ? 5 : p.splash ? 6 : 4.5, 0, Math.PI * 2);
          ctx.fillStyle = p.fromEnemy ? '#EF4444' : ELEMENT_STYLES[p.element].color;
          ctx.fill();
          ctx.strokeStyle = '#0E1118';
          ctx.lineWidth = 1.5;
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

  const renderTileIcon = (kind: CircuitTileKind) => {
    switch (kind) {
      case 'core':
        return <CoreIcon className="w-6 h-6" />;
      case 'conduit':
        return <GearIcon className="w-5 h-5" />;
      case 'prism':
        return <PrismIcon className="w-5 h-5" />;
      case 'lightning_gem':
        return <LightningIcon className="w-5 h-5" />;
      case 'fire_gem':
        return <FireIcon className="w-5 h-5" />;
      case 'cannon':
        return <CannonIcon className="w-5 h-5" />;
      case 'bow':
        return <BowIcon className="w-5 h-5" />;
      case 'hammer':
        return <HammerIcon className="w-5 h-5" />;
    }
  };

  // Kiểm tra ô nào đang nhận xung năng lượng để làm sáng trực quan
  const energizedCells = useMemo(() => {
    const set = new Set<string>(['2,2']);
    solvedCircuit.edges.forEach((e) => set.add(`${e.toCol},${e.toRow}`));
    return set;
  }, [solvedCircuit]);

  return (
    <GameHudShell
      gameId="circuit_defense"
      gameTitle="Balo Nối Mạch Thủ Thành"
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
        {/* Left Column: Top Defense Lane Canvas + Bottom 5x5 Energy Circuit Backpack */}
        <div className="w-full max-w-[420px] flex flex-col gap-3">
          <canvas
            ref={canvasRef}
            width={LANE_W}
            height={LANE_H}
            data-testid="game3-canvas"
            className="w-full aspect-[420/225] rounded-xl border-2 border-[#2A334A] shadow-xl bg-[#121723]"
          />

          {/* 5x5 Interactive Circuit Backpack */}
          <div className="relative rounded-xl bg-[#151B28] border-2 border-[#2E3852] p-2.5">
            <div className="flex items-center justify-between text-xs text-[#94A3B8] mb-2 px-1">
              <span>Balo Nối Mạch 5×5</span>
              <span className="font-mono-num text-[#22D3EE]" data-testid="game3-weapons-linked">
                {solvedCircuit.weaponTriggers.length} vũ khí kích hoạt / nhịp
              </span>
            </div>

            <div className="relative aspect-square w-full max-w-[360px] mx-auto">
              {/* SVG Energy Trace Overlay showing clear pulse connectors & moving energy nodes */}
              <svg
                viewBox="0 0 500 500"
                className="pointer-events-none absolute inset-0 w-full h-full z-30"
                aria-hidden="true"
              >
                {solvedCircuit.edges.map((edge, idx) => {
                  const x1 = edge.fromCol * 100 + 50;
                  const y1 = edge.fromRow * 100 + 50;
                  const x2 = edge.toCol * 100 + 50;
                  const y2 = edge.toRow * 100 + 50;
                  const mx = (x1 + x2) / 2;
                  const my = (y1 + y2) / 2;
                  const stroke = ELEMENT_STYLES[edge.element].color;
                  const pulseBright = pulseHighlightTick % 2 === 0 && waveActive;
                  return (
                    <g key={`${edge.fromCol}-${edge.fromRow}-${edge.toCol}-${edge.toRow}-${idx}`}>
                      <line
                        x1={x1}
                        y1={y1}
                        x2={x2}
                        y2={y2}
                        stroke={stroke}
                        strokeWidth={pulseBright ? 5 : 3.5}
                        strokeOpacity={pulseBright ? 0.85 : 0.48}
                        strokeDasharray="8 6"
                        strokeLinecap="round"
                      />
                      <circle
                        cx={mx}
                        cy={my}
                        r={pulseBright ? 6 : 4.5}
                        fill={stroke}
                        stroke="#0E1118"
                        strokeWidth="2"
                      />
                    </g>
                  );
                })}
              </svg>

              <div className="grid grid-cols-5 grid-rows-5 gap-1.5 w-full h-full relative z-20">
                {grid.map((row, r) =>
                  row.map((tile, c) => {
                    const energized = energizedCells.has(`${c},${r}`);
                    const canMergeHere =
                      selectedOffer && tile && canMergeItems(tile, { kind: selectedOffer, level: 1 });
                    return (
                      <button
                        key={`${r}-${c}`}
                        type="button"
                        aria-label={
                          tile
                            ? `Ô mạch ${c + 1}-${r + 1}: ${tile.kind} cấp ${tile.level} hướng ${DIR_ARROW[tile.dir]}`
                            : `Ô mạch trống ${c + 1}-${r + 1}`
                        }
                        onClick={() => handleGridCellClick(r, c)}
                        className={`relative flex flex-col items-center justify-center rounded-lg border transition-colors cursor-pointer ${
                          tile?.kind === 'core'
                            ? 'bg-[#2B2212] border-[#F5A623]'
                            : canMergeHere
                              ? 'bg-[#173024] border-[#22C55E]'
                              : energized && tile
                                ? 'bg-[#1D283D] border-[#22D3EE]/80'
                                : 'bg-[#10141F] border-[#232C42] hover:bg-[#192032]'
                        }`}
                      >
                        {tile ? (
                          <>
                            {renderTileIcon(tile.kind)}
                            {tile.kind !== 'core' && (
                              <span className="absolute top-0.5 right-1 text-[11px] font-mono-num font-bold text-[#F5B700]">
                                {tile.kind === 'prism'
                                  ? `${DIR_ARROW[tile.dir]}${DIR_ARROW[rotateDirClockwise(tile.dir)]}`
                                  : DIR_ARROW[tile.dir]}
                              </span>
                            )}
                            {tile.level > 1 && (
                              <span className="absolute bottom-0.5 left-1 text-[9px] text-[#FDE047]">
                                {'★'.repeat(tile.level)}
                              </span>
                            )}
                          </>
                        ) : (
                          <span className="text-[#2D3852] text-lg">+</span>
                        )}
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Wave Launch & Module Shop */}
        <aside className="w-full max-w-[420px] lg:w-80 flex flex-col justify-between gap-3 rounded-xl bg-[#141926] border border-[#252E42] p-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs text-[#94A3B8]">
              <span>Cổng Thành: <strong className="font-mono-num text-[#4ADE80]">{gateHp}/100</strong></span>
              <span className="font-mono-num text-[#F8FAFC]" data-testid="game3-enemies-left">
                Quái còn lại: {enemiesLeft}
              </span>
            </div>

            <button
              type="button"
              disabled={waveActive}
              onClick={startWave}
              className="w-full py-3 px-4 rounded-lg bg-[#F5A623] hover:bg-[#FFB73B] disabled:bg-[#2A3347] disabled:text-[#64748B] text-[#0E1118] font-bold text-sm transition-colors cursor-pointer whitespace-nowrap"
            >
              {waveActive ? `Đang Chiến Đấu Đợt ${wave}...` : `Bắt Đầu Đợt ${wave} (Space)`}
            </button>

            <div className="pt-2 border-t border-[#232B3E]">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-[#CBD5E1]">Linh kiện mạch &amp; Vũ khí</span>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedOffer(null);
                    setTip('Chế độ Xoay Mạch: Chạm trực tiếp vào linh kiện trên balo để xoay mũi tên 90°.');
                  }}
                  className={`text-xs px-2 py-1 rounded transition-colors cursor-pointer ${
                    selectedOffer === null
                      ? 'bg-[#22D3EE]/20 text-[#22D3EE] font-semibold'
                      : 'text-[#94A3B8] hover:text-white'
                  }`}
                >
                  Chế độ Xoay
                </button>
              </div>

              <div className="grid grid-cols-1 gap-1.5">
                {MODULE_CATALOG.map((mod) => {
                  const active = selectedOffer === mod.kind;
                  return (
                    <button
                      key={mod.kind}
                      type="button"
                      onClick={() => {
                        setSelectedOffer(mod.kind);
                        setTip(`Đang chọn ${mod.name} (${mod.cost}V). Chạm ô trống để lắp hoặc ô giống để ghép cấp!`);
                      }}
                      className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg border text-left transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#222B40] border-[#F5A623] text-white'
                          : 'bg-[#1A2132] border-[#263047] hover:bg-[#212A3E] text-[#CBD5E1]'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        {renderTileIcon(mod.kind)}
                        <div className="min-w-0">
                          <div className="text-xs font-bold leading-tight truncate">{mod.name}</div>
                          <div className="text-[11px] text-[#94A3B8] truncate">{mod.desc}</div>
                        </div>
                      </div>
                      <span className="font-mono-num text-xs font-bold text-[#F5B700] shrink-0">
                        {mod.cost}V
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="text-xs text-[#94A3B8] bg-[#101521] border border-[#222B3F] rounded-lg p-2.5 leading-relaxed">
            {tip}
          </div>
        </aside>
      </div>
    </GameHudShell>
  );
};
