/**
 * PlatformKit — Lớp vỏ bọc đa nền tảng (YouTube Playables SDK + Android/iOS Local).
 * Tương ứng trực tiếp với IPlatformAdapter trong bộ khung Unity C#.
 */

import type { PinballFrameId } from './pinballExpansion';

export type GameId = 'pinball_boss' | 'backpack_pinball' | 'circuit_defense';

export interface GameSaveRecord {
  bestScore: number;
  highestWave: number;
  clears: number;
  lastPlayedAt: number;
}

export interface PlatformStore {
  muted: boolean;
  unlockedFrames: PinballFrameId[];
  selectedFrame: PinballFrameId;
  games: Record<GameId, GameSaveRecord>;
}

const STORAGE_KEY = 'loren_playable_core_v1';

const DEFAULT_RECORD: GameSaveRecord = {
  bestScore: 0,
  highestWave: 0,
  clears: 0,
  lastPlayedAt: 0,
};

function createDefaultStore(): PlatformStore {
  return {
    muted: false,
    unlockedFrames: ['classic_forge', 'diamond_funnel'],
    selectedFrame: 'classic_forge',
    games: {
      pinball_boss: { ...DEFAULT_RECORD },
      backpack_pinball: { ...DEFAULT_RECORD },
      circuit_defense: { ...DEFAULT_RECORD },
    },
  };
}

class PlatformKitService {
  private store: PlatformStore;
  private listeners = new Set<() => void>();
  private gameReadySent = false;

  constructor() {
    this.store = this.loadFromStorage();
  }

  private loadFromStorage(): PlatformStore {
    try {
      if (typeof window === 'undefined' || !window.localStorage) {
        return createDefaultStore();
      }
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return createDefaultStore();
      const parsed = JSON.parse(raw) as Partial<PlatformStore>;
      const base = createDefaultStore();
      const savedFrames = Array.isArray(parsed.unlockedFrames)
        ? parsed.unlockedFrames
        : base.unlockedFrames;
      const mergedFrames = Array.from(
        new Set<PinballFrameId>(['classic_forge', 'diamond_funnel', ...savedFrames])
      );
      return {
        muted: Boolean(parsed.muted),
        unlockedFrames: mergedFrames,
        selectedFrame: mergedFrames.includes(parsed.selectedFrame as PinballFrameId)
          ? (parsed.selectedFrame as PinballFrameId)
          : 'classic_forge',
        games: {
          pinball_boss: { ...DEFAULT_RECORD, ...(parsed.games?.pinball_boss ?? {}) },
          backpack_pinball: { ...DEFAULT_RECORD, ...(parsed.games?.backpack_pinball ?? {}) },
          circuit_defense: { ...DEFAULT_RECORD, ...(parsed.games?.circuit_defense ?? {}) },
        },
      };
    } catch {
      return createDefaultStore();
    }
  }

  private persist(): void {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(this.store));
      }
    } catch {
      // Ignore storage quota errors in private contexts
    }
    this.listeners.forEach((fn) => fn());
  }

  public subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  /** Tương ứng ytgame.game.firstFrameReady() + gameReady() */
  public signalGameReady(): void {
    if (this.gameReadySent) return;
    this.gameReadySent = true;
    const yt = (globalThis as { ytgame?: { game?: { firstFrameReady?: () => void; gameReady?: () => void } } }).ytgame;
    yt?.game?.firstFrameReady?.();
    yt?.game?.gameReady?.();
  }

  public isMuted(): boolean {
    return this.store.muted;
  }

  public setMuted(muted: boolean): void {
    if (this.store.muted === muted) return;
    this.store.muted = muted;
    this.persist();
  }

  public toggleMute(): boolean {
    this.setMuted(!this.store.muted);
    return this.store.muted;
  }

  public getRecord(gameId: GameId): GameSaveRecord {
    return this.store.games[gameId] ?? { ...DEFAULT_RECORD };
  }

  public getAllRecords(): Record<GameId, GameSaveRecord> {
    return this.store.games;
  }

  public getUnlockedFrames(): PinballFrameId[] {
    return [...this.store.unlockedFrames];
  }

  public getSelectedFrame(): PinballFrameId {
    return this.store.selectedFrame;
  }

  public setSelectedFrame(frameId: PinballFrameId): void {
    if (!this.store.unlockedFrames.includes(frameId)) return;
    this.store.selectedFrame = frameId;
    this.persist();
  }

  public unlockFrame(frameId: PinballFrameId): void {
    if (!this.store.unlockedFrames.includes(frameId)) {
      this.store.unlockedFrames.push(frameId);
    }
    this.store.selectedFrame = frameId;
    this.persist();
  }

  /** Tương ứng ytgame.engagement.sendScore() + ytgame.game.saveData() */
  public reportRunResult(gameId: GameId, score: number, waveReached: number, victory: boolean): GameSaveRecord {
    const prev = this.getRecord(gameId);
    const roundedScore = Math.max(0, Math.round(score));
    const next: GameSaveRecord = {
      bestScore: Math.max(prev.bestScore, roundedScore),
      highestWave: Math.max(prev.highestWave, waveReached),
      clears: prev.clears + (victory ? 1 : 0),
      lastPlayedAt: Date.now(),
    };
    this.store.games[gameId] = next;
    this.persist();

    const yt = (globalThis as { ytgame?: { engagement?: { sendScore?: (payload: { value: number }) => void } } }).ytgame;
    yt?.engagement?.sendScore?.({ value: roundedScore });
    return next;
  }

  /**
   * Giả lập Rewarded Ad trong prototype (trên Unity sẽ gọi YouTube Ad SDK / AdMob).
   * Luôn phản hồi nhanh để người dùng test mượt vòng lặp Reroll / Hồi máu.
   */
  public requestRewardGrant(): Promise<boolean> {
    return Promise.resolve(true);
  }
}

export const platformKit = new PlatformKitService();

export interface UnityModuleSpec {
  name: string;
  folder: string;
  summary: string;
  unityApi: string;
  usedBy: string;
}

export const UNITY_CORE_BLUEPRINT: UnityModuleSpec[] = [
  {
    name: 'PlatformKit',
    folder: 'Assets/_Core/Platform/',
    summary: 'Bọc YouTube Playables SDK (gameReady, saveData, sendScore, Audio) và nhánh Android/iOS (AdMob, LocalSave) qua duy nhất 1 interface IPlatformService.',
    unityApi: 'IPlatformService · YTPlayablesAdapter · MobileAdapter',
    usedBy: 'Dùng chung 100% cho cả 3 game',
  },
  {
    name: 'Combat & Merge Engine',
    folder: 'Assets/_Core/Combat/',
    summary: 'ScriptableObject chứa vũ khí/nguyên tố, luật ghép Lv1→Lv2→Lv3, công thức sát thương Crit/Lửa/Sét và cấu hình sóng Boss 3 hành vi.',
    unityApi: 'ItemDefSO · MergeResolver · DamagePipeline · WaveDirector',
    usedBy: 'Dùng chung 100% cho cả 3 game',
  },
  {
    name: 'Physics & Circuit Kernels',
    folder: 'Assets/_Core/Kernels/',
    summary: 'Bộ nhân vật lý nảy chốt (Physics2D) cho Game 1 & 2, cùng bộ giải mạch xung năng lượng BFS (CircuitSolver) cho Game 3.',
    unityApi: 'BouncePhysics2D · BackpackGrid · CircuitPulseSolver',
    usedBy: 'Game 1+2 (Vật lý) · Game 2+3 (Lưới 5×5)',
  },
  {
    name: 'JuiceKit & Pooling',
    folder: 'Assets/_Core/Juice/',
    summary: 'Object Pool không tạo rác GC (giữ RAM WebGL < 512 MB), số bay Crit, Hitstop 40ms, rung camera theo trauma và âm thanh tăng cao độ theo combo.',
    unityApi: 'ZeroGCPool<T> · HitstopController · ComboSynthAudio',
    usedBy: 'Dùng chung 100% cho cả 3 game',
  },
];
