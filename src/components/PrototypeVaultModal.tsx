import React from 'react';
import { Layers, Play, X } from 'lucide-react';
import { GameId, platformKit } from '../core/platformKit';
import { PrismIcon, SpringIcon } from './GameIcons';

interface PrototypeVaultModalProps {
  open: boolean;
  onLaunchPrototype: (gameId: GameId) => void;
  onOpenUnityBlueprint: () => void;
  onClose: () => void;
}

export const PrototypeVaultModal: React.FC<PrototypeVaultModalProps> = ({
  open,
  onLaunchPrototype,
  onOpenUnityBlueprint,
  onClose,
}) => {
  if (!open) return null;

  const records = platformKit.getAllRecords();

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Kho Prototype và Lõi Unity Dùng Chung"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#090C12]/88 p-4"
    >
      <div className="pixel-box w-full max-w-2xl rounded-sm bg-[#141926] border-2 border-[#34405E] overflow-hidden">
        <div className="px-5 py-4 border-b-2 border-[#2A344D] bg-[#111622] flex items-start justify-between gap-4">
          <div>
            <h2 className="text-xl font-pixel font-bold text-[#F8FAFC]">
              Kho Prototype &amp; Khung Lõi Unity
            </h2>
            <p className="mt-1 text-xs text-[#94A3B8]">
              Chơi thử 2 bản mẫu còn lại cùng chung bộ lõi PlatformKit / Physics2D / CircuitSolver cho YouTube Playables.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng Kho Prototype"
            className="flex items-center justify-center w-9 h-9 rounded-sm bg-[#1E263A] hover:bg-[#2A3450] border border-[#3B486B] text-[#E2E8F0] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-sm bg-[#101521] border-2 border-[#27314A]">
            <div className="flex items-start gap-3">
              <SpringIcon className="w-7 h-7 shrink-0 mt-0.5" />
              <div>
                <div className="text-sm font-pixel font-bold text-[#F8FAFC]">
                  Game 2 · Cỗ Máy Balo Pinball
                </div>
                <p className="mt-0.5 text-xs text-[#94A3B8]">
                  Xếp ghép Balo 5×5 (Lv1→Lv3), xoay Khiên &amp; Lò Xo rồi thả bi đập Boss · Kỷ lục{' '}
                  {records.backpack_pinball.bestScore}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onLaunchPrototype('backpack_pinball')}
              className="pixel-btn flex items-center justify-center gap-1.5 py-2 px-4 rounded-sm bg-[#22D3EE] hover:bg-[#67E8F9] text-[#0E1118] text-xs font-pixel font-bold cursor-pointer whitespace-nowrap shrink-0"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>Chơi Game 2</span>
            </button>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-sm bg-[#101521] border-2 border-[#27314A]">
            <div className="flex items-start gap-3">
              <PrismIcon className="w-7 h-7 shrink-0 mt-0.5" />
              <div>
                <div className="text-sm font-pixel font-bold text-[#F8FAFC]">
                  Game 3 · Balo Nối Mạch Thủ Thành
                </div>
                <p className="mt-0.5 text-xs text-[#94A3B8]">
                  Xoay Bánh Răng &amp; Lăng Kính tách tia truyền xung năng lượng vào Pháo, Cung, Búa · Kỷ lục{' '}
                  {records.circuit_defense.bestScore}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onLaunchPrototype('circuit_defense')}
              className="pixel-btn flex items-center justify-center gap-1.5 py-2 px-4 rounded-sm bg-[#22D3EE] hover:bg-[#67E8F9] text-[#0E1118] text-xs font-pixel font-bold cursor-pointer whitespace-nowrap shrink-0"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>Chơi Game 3</span>
            </button>
          </div>

          <div className="pt-2 border-t border-[#222C44] flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenUnityBlueprint();
              }}
              className="flex items-center gap-2 py-2 px-3.5 rounded-sm bg-[#182136] hover:bg-[#222F4D] border border-[#324369] text-xs font-pixel font-bold text-[#67E8F9] cursor-pointer"
            >
              <Layers className="w-4 h-4" />
              <span>Xem Kiến Trúc Lõi Unity C# Dùng Chung</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="py-2 px-4 rounded-sm bg-[#1E263A] hover:bg-[#29344E] border border-[#33405E] text-xs font-pixel text-[#E2E8F0] cursor-pointer"
            >
              Đóng
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
