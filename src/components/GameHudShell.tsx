import React, { useEffect } from 'react';
import { ArrowLeft, Pause, Play, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import { GameId, platformKit } from '../core/platformKit';
import { PortraitFrame } from './PortraitFrame';

export type ShellStatus = 'playing' | 'paused' | 'victory' | 'defeat';

export interface RunSummaryStats {
  score: number;
  bestScore: number;
  waveReached: number;
  maxWaves: number;
  detailLabel: string;
  detailValue: string;
}

interface GameHudShellProps {
  gameId: GameId;
  gameTitle: string;
  wave: number;
  maxWaves: number;
  gold: number;
  score: number;
  status: ShellStatus;
  muted: boolean;
  portrait?: boolean;
  summary?: RunSummaryStats;
  onToggleMute: () => void;
  onTogglePause: () => void;
  onRestart: () => void;
  onExitToHub: () => void;
  onSwitchGame: (gameId: GameId) => void;
  children: React.ReactNode;
}

const QUICK_SWITCH_GAMES: Array<{ id: GameId; shortLabel: string }> = [
  { id: 'pinball_boss', shortLabel: '1. Pinball Boss' },
  { id: 'backpack_pinball', shortLabel: '2. Balo Pinball' },
  { id: 'circuit_defense', shortLabel: '3. Balo Mạch' },
];

export const GameHudShell: React.FC<GameHudShellProps> = ({
  gameId,
  gameTitle,
  wave,
  maxWaves,
  gold,
  score,
  status,
  muted,
  portrait = false,
  summary,
  onToggleMute,
  onTogglePause,
  onRestart,
  onExitToHub,
  onSwitchGame,
  children,
}) => {
  // Đồng bộ trạng thái chuẩn cho kiểm thử tự động & phím tắt P / Esc / M / R
  useEffect(() => {
    const mapped = status === 'victory' || status === 'defeat' ? 'gameover' : status;
    document.body.dataset.state = mapped;
  }, [status]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const key = e.key.toLowerCase();
      if (key === 'p' || e.key === 'Escape') {
        if (status === 'playing' || status === 'paused') {
          e.preventDefault();
          onTogglePause();
        }
      } else if (key === 'm') {
        e.preventDefault();
        onToggleMute();
      } else if (key === 'r' && status === 'paused') {
        e.preventDefault();
        onRestart();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [status, onTogglePause, onToggleMute, onRestart]);

  const bestScore = platformKit.getRecord(gameId).bestScore;

  const innerContent = (
    <>
      {/* Compact Perimeter HUD Top Bar */}
      <div
        className={`flex items-center justify-between gap-2 bg-[#121724] border-b-2 border-[#232D44] shrink-0 z-20 ${
          portrait ? 'px-2.5 py-1.5' : 'px-3 sm:px-5 py-2'
        }`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              onExitToHub();
            }}
            aria-label="Quay về sảnh chính"
            className={`flex items-center justify-center rounded-sm bg-[#1A2234] hover:bg-[#25304A] border border-[#2E3A54] text-[#E2E8F0] transition-colors shrink-0 cursor-pointer ${
              portrait ? 'w-8 h-8' : 'w-9 h-9 rounded-lg'
            }`}
          >
            <ArrowLeft className="w-4 h-4" />
          </button>

          <div className="min-w-0 overflow-hidden">
            <div
              className={`font-pixel font-bold leading-tight truncate text-[#F8FAFC] ${
                portrait ? 'text-xs' : 'text-sm sm:text-base font-display'
              }`}
            >
              {gameTitle}
            </div>
            <div className="flex items-center gap-1.5 text-[10px] text-[#94A3B8] font-mono-num truncate">
              <span>Ải {wave}/{maxWaves}</span>
              {!portrait && (
                <>
                  <span className="hidden sm:inline" aria-hidden="true">·</span>
                  <span className="hidden sm:inline">Kỷ lục {Math.max(bestScore, Math.round(score))}</span>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Live Game Metrics */}
        <div className={`flex items-center shrink-0 ${portrait ? 'gap-2' : 'gap-2.5 sm:gap-5'}`}>
          <div className="text-right">
            <div className="text-[9px] tracking-wider text-[#94A3B8] uppercase leading-none">Vàng</div>
            <div
              className={`font-mono-num font-bold leading-tight text-[#F5B700] ${
                portrait ? 'text-sm' : 'text-base sm:text-lg'
              }`}
              data-testid="hud-gold"
            >
              {Math.round(gold)}
            </div>
          </div>
          <div className="text-right">
            <div className="text-[9px] tracking-wider text-[#94A3B8] uppercase leading-none">Điểm</div>
            <div
              className={`font-mono-num font-bold leading-tight text-[#F8FAFC] ${
                portrait ? 'text-sm' : 'text-base sm:text-lg'
              }`}
              data-testid="hud-score"
            >
              {Math.round(score)}
            </div>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleMute();
              }}
              aria-label={muted ? 'Bật âm thanh' : 'Tắt âm thanh'}
              title="Âm thanh [M]"
              className={`flex items-center justify-center rounded-sm bg-[#1A2234] hover:bg-[#25304A] border border-[#2E3A54] text-[#E2E8F0] transition-colors cursor-pointer ${
                portrait ? 'w-8 h-8' : 'w-9 h-9 rounded-lg'
              }`}
            >
              {muted ? <VolumeX className="w-3.5 h-3.5 text-[#94A3B8]" /> : <Volume2 className="w-3.5 h-3.5 text-[#22D3EE]" />}
            </button>
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onTogglePause();
              }}
              aria-label={status === 'paused' ? 'Tiếp tục chơi' : 'Tạm dừng'}
              title="Tạm dừng [P]"
              className={`flex items-center justify-center rounded-sm bg-[#1A2234] hover:bg-[#25304A] border border-[#2E3A54] text-[#E2E8F0] transition-colors cursor-pointer ${
                portrait ? 'w-8 h-8' : 'w-9 h-9 rounded-lg'
              }`}
            >
              {status === 'paused' ? <Play className="w-3.5 h-3.5 text-[#F5B700]" /> : <Pause className="w-3.5 h-3.5" />}
            </button>
            {!portrait && (
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onRestart();
                }}
                aria-label="Chơi lại từ đầu"
                title="Chơi lại [R]"
                className="flex items-center justify-center w-9 h-9 rounded-lg bg-[#1D2436] hover:bg-[#273047] border border-[#2E3850] text-[#E2E8F0] transition-colors cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Main Playfield Area */}
      <main
        className={`relative flex-1 flex flex-col w-full overflow-hidden min-h-0 ${
          portrait ? 'p-0' : 'items-center justify-center p-2 sm:p-4'
        }`}
      >
        {children}
      </main>

      {/* Pause Modal */}
      {status === 'paused' && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Tạm dừng"
          className="fixed inset-0 z-40 flex items-center justify-center bg-[#090C12]/80 p-4"
        >
          <div className="w-full max-w-sm rounded-xl bg-[#161C2B] border border-[#323C55] p-6 shadow-2xl">
            <h2 className="text-2xl font-display font-bold text-[#F8FAFC] text-center">Tạm Dừng</h2>
            <p className="mt-1 text-sm text-[#94A3B8] text-center">{gameTitle} · Ải {wave}/{maxWaves}</p>

            <div className="mt-5 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={onTogglePause}
                className="w-full py-2.5 px-4 rounded-lg bg-[#F5A623] hover:bg-[#FFB73B] text-[#0E1118] font-bold text-sm transition-colors cursor-pointer"
              >
                Tiếp Tục
              </button>
              <button
                type="button"
                onClick={onRestart}
                className="w-full py-2.5 px-4 rounded-lg bg-[#232B3E] hover:bg-[#2E3850] text-[#F1F3F8] font-semibold text-sm transition-colors cursor-pointer"
              >
                Chơi Lại
              </button>
              <button
                type="button"
                onClick={onExitToHub}
                className="w-full py-2.5 px-4 rounded-lg bg-transparent hover:bg-[#1E2536] border border-[#323C55] text-[#CBD5E1] font-medium text-sm transition-colors cursor-pointer"
              >
                Về Sảnh Chính
              </button>
            </div>

            <div className="mt-5 pt-4 border-t border-[#263046]">
              <div className="text-xs text-[#94A3B8] mb-2">Chuyển nhanh bản chơi thử</div>
              <div className="grid grid-cols-3 gap-1.5">
                {QUICK_SWITCH_GAMES.map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => onSwitchGame(g.id)}
                    className={`py-2 px-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer truncate ${
                      g.id === gameId
                        ? 'bg-[#F5A623]/20 text-[#F5B700] border border-[#F5A623]/50'
                        : 'bg-[#1D2436] text-[#CBD5E1] hover:bg-[#273047]'
                    }`}
                  >
                    {g.shortLabel}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Victory / Defeat Modal */}
      {(status === 'victory' || status === 'defeat') && summary && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={status === 'victory' ? 'Chiến thắng' : 'Thất bại'}
          className="fixed inset-0 z-40 flex items-center justify-center bg-[#090C12]/85 p-4"
        >
          <div className="w-full max-w-sm rounded-xl bg-[#161C2B] border border-[#323C55] p-6 shadow-2xl">
            <h2
              className={`text-2xl font-display font-extrabold text-center ${
                status === 'victory' ? 'text-[#F5B700]' : 'text-[#F87171]'
              }`}
            >
              {status === 'victory' ? 'Phá Đảo Thành Công!' : 'Thất Bại'}
            </h2>
            <p className="mt-1 text-sm text-[#94A3B8] text-center">
              {status === 'victory'
                ? 'Tất cả ải Boss đã bị đánh bại và kỷ lục đã lưu.'
                : 'Lò rèn đã cạn sinh lực. Nâng cấp chiến thuật và thử lại!'}
            </p>

            <div className="mt-5 grid grid-cols-3 gap-2">
              <div className="rounded-lg bg-[#10141F] border border-[#252D40] p-2.5 text-center">
                <div className="text-[11px] text-[#94A3B8]">Điểm</div>
                <div className="mt-0.5 text-lg font-mono-num font-bold text-[#F8FAFC]">
                  {Math.round(summary.score)}
                </div>
              </div>
              <div className="rounded-lg bg-[#10141F] border border-[#252D40] p-2.5 text-center">
                <div className="text-[11px] text-[#94A3B8]">Kỷ lục</div>
                <div className="mt-0.5 text-lg font-mono-num font-bold text-[#F5B700]">
                  {Math.round(summary.bestScore)}
                </div>
              </div>
              <div className="rounded-lg bg-[#10141F] border border-[#252D40] p-2.5 text-center">
                <div className="text-[11px] text-[#94A3B8]">{summary.detailLabel}</div>
                <div className="mt-0.5 text-lg font-mono-num font-bold text-[#22D3EE]">
                  {summary.detailValue}
                </div>
              </div>
            </div>

            <div className="mt-5 flex flex-col gap-2.5">
              <button
                type="button"
                data-start="true"
                onClick={onRestart}
                className="w-full py-2.5 px-4 rounded-lg bg-[#F5A623] hover:bg-[#FFB73B] text-[#0E1118] font-bold text-sm transition-colors cursor-pointer"
              >
                Chơi Lại Ngay
              </button>
              <button
                type="button"
                onClick={onExitToHub}
                className="w-full py-2.5 px-4 rounded-lg bg-[#232B3E] hover:bg-[#2E3850] text-[#F1F3F8] font-semibold text-sm transition-colors cursor-pointer"
              >
                Chọn Game Khác
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );

  if (portrait) {
    return (
      <PortraitFrame ambientBackdrop="dungeon" className="select-none">
        {innerContent}
      </PortraitFrame>
    );
  }

  return (
    <div className="relative flex flex-col min-h-screen w-full bg-[#0E1118] text-[#F1F3F8] select-none">
      {innerContent}
    </div>
  );
};
