import React, { useEffect } from 'react';
import { Archive, BookOpen, Layers, Palette, Play, Volume2, VolumeX } from 'lucide-react';
import { ForgeEmblem } from './GameIcons';
import { PIXEL_ASSET_URLS } from '../core/pixelSprites';
import { SaveSlotId, SaveSlotRecord } from '../core/roguelikeRun';
import { PortraitFrame } from './PortraitFrame';

interface TitleHubProps {
  saveSlots: Record<SaveSlotId, SaveSlotRecord>;
  muted: boolean;
  onOpenSaveSlots: () => void;
  onOpenArtPack: () => void;
  onOpenStory: () => void;
  onOpenPrototypeVault: () => void;
  onToggleMute: () => void;
}

export const TitleHub: React.FC<TitleHubProps> = ({
  saveSlots,
  muted,
  onOpenSaveSlots,
  onOpenArtPack,
  onOpenStory,
  onOpenPrototypeVault,
  onToggleMute,
}) => {
  const slotList = [saveSlots[1], saveSlots[2], saveSlots[3]];
  const activeRunSlot =
    slotList
      .filter((s) => s.activeRun !== null)
      .sort((a, b) => b.lastPlayedAt - a.lastPlayedAt)[0] ?? null;
  const totalClears = slotList.reduce((acc, s) => acc + s.clears, 0);
  const highestBest = Math.max(0, ...slotList.map((s) => s.bestScore));
  const highestStake = Math.max(1, ...slotList.map((s) => s.highestStakeUnlocked ?? 1));
  const totalOre = slotList.reduce((acc, s) => acc + (s.metaOre ?? 0), 0);

  // Enter / Space mở nhanh màn Chọn Ô Lưu Trữ
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      if (e.key === 'Enter' || e.key === ' ') {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag === 'BUTTON' || tag === 'INPUT') return;
        e.preventDefault();
        onOpenSaveSlots();
      } else if (e.key.toLowerCase() === 'm') {
        e.preventDefault();
        onToggleMute();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onOpenSaveSlots, onToggleMute]);

  return (
    <PortraitFrame ambientBackdrop="title">
      {/* Upper Key Art Stage (16-bit Pixel Art Forge Bosses & Cannon) */}
      <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden bg-[#090C12]">
        <img
          src={PIXEL_ASSET_URLS.titleArt}
          alt="Đại Lò Rèn Pinball Pixel Art 16-bit"
          referrerPolicy="no-referrer"
          className="pixel-canvas w-full h-[64%] object-cover object-[70%_35%] opacity-85"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#090C12]/65 via-[#090C12]/25 to-[#090C12] via-[44%] to-[63%]" />
        <div className="absolute inset-x-0 bottom-0 h-[44%] bg-[#090C12]" />
      </div>

      {/* Top Minimal Utility Strip */}
      <div className="relative z-10 flex items-center justify-between px-4 pt-4">
        <div className="text-[11px] font-mono-num text-[#CBD5E1] bg-[#090C12]/75 border border-[#2B3754] px-2.5 py-1 rounded-sm">
          {totalClears > 0 || totalOre > 0
            ? `Bậc ${highestStake}/5 · ◆${totalOre} Quặng · Kỷ lục ${highestBest}`
            : '3 Tầng Hầm · 5 Bậc Lò · Cần Gạt Chủ Động'}
        </div>
        <button
          type="button"
          onClick={onToggleMute}
          aria-label={muted ? 'Bật âm thanh' : 'Tắt âm thanh'}
          className="flex items-center justify-center w-9 h-9 rounded-sm bg-[#111725]/90 hover:bg-[#1C263D] border-2 border-[#2E3A58] text-[#E2E8F0] transition-colors cursor-pointer"
        >
          {muted ? (
            <VolumeX className="w-4 h-4 text-[#94A3B8]" />
          ) : (
            <Volume2 className="w-4 h-4 text-[#22D3EE]" />
          )}
        </button>
      </div>

      {/* Main Vertical Composition: Key Art Showcase above + Thumb-Zone Menu below */}
      <main className="relative z-10 flex-1 flex flex-col justify-end px-5 pb-5">
        {/* Title Emblem & Hook */}
        <div className="mb-5">
          <div className="flex items-center gap-3.5">
            <ForgeEmblem className="w-13 h-13 shrink-0" />
            <div className="min-w-0">
              <h1 className="text-3xl font-pixel font-extrabold tracking-tight text-[#F8FAFC] leading-none">
                LÒ RÈN PINBALL
              </h1>
              <div className="mt-1.5 text-xs font-pixel text-[#F5B700]">
                Biên Niên Sử Hầm Lò · Roguelike 16-bit
              </div>
            </div>
          </div>

          <p className="mt-3 text-xs text-[#CBD5E1] leading-relaxed">
            Chọn Chức Nghiệp &amp; Bậc Lò (1–5), gạt Cần Pinball cứu bi, phá Điểm Yếu chặn chiêu Boss và kích hoạt Cộng Hưởng Nguyên Tố qua 3 Tầng Hầm phân nhánh.
          </p>
        </div>

        {/* One-Handed Thumb-Zone Menu Stack */}
        <div className="flex flex-col gap-2.5 w-full">
          <button
            type="button"
            data-start="true"
            onClick={onOpenSaveSlots}
            className="pixel-btn w-full flex items-center justify-between py-3.5 px-5 rounded-sm bg-[#F5A623] hover:bg-[#FFB73B] active:translate-y-0.5 text-[#0E1118] font-pixel font-bold text-base transition-colors cursor-pointer whitespace-nowrap"
          >
            <span className="flex items-center gap-2.5">
              <Play className="w-5 h-5 fill-current shrink-0" />
              <span>{activeRunSlot ? 'Tiếp Tục / Ô Lưu Trữ' : 'Bắt Đầu Hành Trình'}</span>
            </span>
            <Archive className="w-4 h-4 opacity-80 shrink-0" />
          </button>

          {activeRunSlot && activeRunSlot.activeRun && (
            <div className="px-2.5 py-1.5 rounded-sm bg-[#101929] border border-[#22D3EE]/40 text-[11px] font-mono-num text-[#67E8F9] text-center">
              Ô #{activeRunSlot.slotId}: Tầng {activeRunSlot.activeRun.floor}/3 ·{' '}
              {activeRunSlot.activeRun.playerHp}/{activeRunSlot.activeRun.playerMaxHp} HP ·{' '}
              {activeRunSlot.activeRun.gold}V
            </div>
          )}

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={onOpenArtPack}
              className="flex items-center justify-center gap-2 py-3 px-3 rounded-sm bg-[#141C2E] hover:bg-[#1D2842] border-2 border-[#314163] text-[#F8FAFC] font-pixel font-bold text-xs transition-colors cursor-pointer whitespace-nowrap"
            >
              <Palette className="w-4 h-4 text-[#F5B700] shrink-0" />
              <span>Đồ Họa &amp; Boss</span>
            </button>

            <button
              type="button"
              onClick={onOpenStory}
              className="flex items-center justify-center gap-2 py-3 px-3 rounded-sm bg-[#141C2E] hover:bg-[#1D2842] border-2 border-[#314163] text-[#F8FAFC] font-pixel font-bold text-xs transition-colors cursor-pointer whitespace-nowrap"
            >
              <BookOpen className="w-4 h-4 text-[#22D3EE] shrink-0" />
              <span>Biên Niên Sử</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onOpenPrototypeVault}
            className="w-full flex items-center justify-between gap-2 py-2.5 px-3.5 rounded-sm bg-[#0F1523] hover:bg-[#172035] border border-[#26314A] text-[#94A3B8] hover:text-[#E2E8F0] font-pixel text-xs transition-colors cursor-pointer whitespace-nowrap"
          >
            <span className="flex items-center gap-2 min-w-0">
              <Layers className="w-3.5 h-3.5 text-[#22D3EE] shrink-0" />
              <span className="truncate">Kho Prototype (Game 2, 3) &amp; Lõi Unity</span>
            </span>
            <span className="shrink-0 text-[#67E8F9]">Mở →</span>
          </button>
        </div>

        <div className="mt-3.5 text-center text-[10px] text-[#64748B]">
          Chơi 1 tay chuẩn dọc · Tự động lưu sau từng phòng
        </div>
      </main>
    </PortraitFrame>
  );
};
