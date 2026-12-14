import React from 'react';
import { BookOpen, Lock, X } from 'lucide-react';
import { getChapterForWave, STORY_CHAPTERS } from '../core/pinballExpansion';
import { NPC_PORTRAIT_BLACKSMITH, PIXEL_ASSET_URLS } from '../core/pixelSprites';
import { PixelSpriteBadge } from './PixelSpriteBadge';

interface StoryChronicleModalProps {
  open: boolean;
  currentWave: number;
  highestUnlockedWave: number;
  onClose: () => void;
}

export const StoryChronicleModal: React.FC<StoryChronicleModalProps> = ({
  open,
  currentWave,
  highestUnlockedWave,
  onClose,
}) => {
  if (!open) return null;

  const activeChapter = getChapterForWave(currentWave);
  const progressWave = Math.max(currentWave, highestUnlockedWave, 1);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Biên Niên Sử Đại Lò Rèn"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#090C12]/88 p-3 sm:p-5"
    >
      <div className="pixel-box w-full max-w-3xl max-h-[90vh] flex flex-col rounded-sm bg-[#141926] border-2 border-[#34405E] overflow-hidden">
        {/* Atmospheric Header */}
        <div className="relative px-5 py-4 border-b-2 border-[#2A344D] bg-[#111622] shrink-0 overflow-hidden">
          <img
            src={PIXEL_ASSET_URLS.bossVault}
            alt="Đại Lò Rèn Ngầm"
            referrerPolicy="no-referrer"
            className="pixel-canvas pointer-events-none absolute inset-0 w-full h-full object-cover opacity-30"
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#111622]/94 via-[#111622]/80 to-[#111622]/92" />
          <div className="relative z-10 flex items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 text-[#F5B700]">
                <BookOpen className="w-5 h-5" />
                <h2 className="text-xl sm:text-2xl font-pixel font-bold text-[#F8FAFC]">
                  Biên Niên Sử Đại Lò Rèn
                </h2>
              </div>
              <p className="mt-1 text-xs sm:text-sm text-[#CBD5E1]">
                Hành trình 4 Chương · 10 Tầng Hầm đoạt lại Ngọn Lửa Vĩnh Cửu (Đang ở Ải {currentWave}/10).
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng Cốt truyện"
              className="flex items-center justify-center w-9 h-9 rounded-sm bg-[#1E263A] hover:bg-[#2A3450] border border-[#3B486B] text-[#E2E8F0] shrink-0 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Chronicle */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {/* Active Blacksmith Dialogue Box */}
          <div className="flex items-start gap-4 p-4 rounded-sm bg-[#101521] border-2 border-[#F5B700]/60">
            <div className="w-16 h-16 flex items-center justify-center bg-[#090C12] border-2 border-[#3A4666] shrink-0">
              <PixelSpriteBadge
                matrix={NPC_PORTRAIT_BLACKSMITH.frames[0]}
                altMatrix={NPC_PORTRAIT_BLACKSMITH.frames[1]}
                palette={NPC_PORTRAIT_BLACKSMITH.palette}
                width={52}
                height={52}
                scale={3}
              />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-pixel font-bold text-[#F5B700]">
                {activeChapter.speaker} · {activeChapter.title}
              </div>
              <p className="mt-1.5 text-sm text-[#F8FAFC] leading-relaxed">
                {activeChapter.quote}
              </p>
            </div>
          </div>

          {/* 4 Story Chapters */}
          <div className="space-y-3">
            {STORY_CHAPTERS.map((chapter) => {
              const unlocked = progressWave >= chapter.unlockWave;
              const isCurrent = activeChapter.id === chapter.id;
              return (
                <article
                  key={chapter.id}
                  className={`p-4 rounded-sm border-2 ${
                    isCurrent
                      ? 'bg-[#161E31] border-[#22D3EE]'
                      : unlocked
                        ? 'bg-[#101521] border-[#27314A]'
                        : 'bg-[#0C101A] border-[#1D2436] opacity-75'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm sm:text-base font-pixel font-bold text-[#F8FAFC]">
                      {chapter.title}
                    </h3>
                    <span className="font-mono-num text-xs text-[#94A3B8] shrink-0">
                      Ải {chapter.waveStart}–{chapter.waveEnd}
                      {isCurrent ? ' · Đang chơi' : unlocked ? ' · Đã mở' : ' · Chưa tới'}
                    </span>
                  </div>

                  {unlocked ? (
                    <>
                      <p className="mt-2 text-xs sm:text-sm text-[#CBD5E1] leading-relaxed">
                        {chapter.chronicle}
                      </p>
                      <div className="mt-2 text-xs font-pixel text-[#F5B700]">
                        {chapter.bossNotes}
                      </div>
                    </>
                  ) : (
                    <div className="mt-2 flex items-center gap-2 text-xs text-[#64748B]">
                      <Lock className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        Tiến tới Ải {chapter.unlockWave} để mở khóa ghi chép chương này (
                        {chapter.bossNotes.replace(/\.$/, '')}).
                      </span>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t-2 border-[#252E44] bg-[#111622] flex items-center justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="pixel-btn py-2 px-5 rounded-sm bg-[#F5A623] hover:bg-[#FFB73B] text-[#0E1118] text-xs font-pixel font-bold cursor-pointer"
          >
            Tiếp tục hành trình
          </button>
        </div>
      </div>
    </div>
  );
};
