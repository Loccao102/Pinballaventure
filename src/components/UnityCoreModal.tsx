import React from 'react';
import { X } from 'lucide-react';
import { platformKit, UNITY_CORE_BLUEPRINT } from '../core/platformKit';

interface UnityCoreModalProps {
  open: boolean;
  onClose: () => void;
}

export const UnityCoreModal: React.FC<UnityCoreModalProps> = ({ open, onClose }) => {
  if (!open) return null;
  const records = platformKit.getAllRecords();

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Kiến trúc lõi Unity dùng chung"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#090C12]/85 p-4"
    >
      <div className="w-full max-w-2xl max-h-[88vh] overflow-y-auto rounded-xl bg-[#141926] border border-[#2F3A54] p-5 sm:p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-xl sm:text-2xl font-display font-bold text-[#F8FAFC]">
              Bộ Khung Lõi Dùng Chung (Unity WebGL · Android · iOS)
            </h2>
            <p className="mt-1 text-sm text-[#94A3B8]">
              Cả 3 bản chơi thử hiện tại đều đang chạy chung 4 mô-đun cốt lõi dưới đây, thiết kế ánh xạ 1-1 sang Unity C#.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng cửa sổ kiến trúc"
            className="flex items-center justify-center w-9 h-9 rounded-lg bg-[#1F273B] hover:bg-[#2A344E] text-[#CBD5E1] shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* 4 Core Shared Modules */}
        <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-3">
          {UNITY_CORE_BLUEPRINT.map((mod) => (
            <div
              key={mod.name}
              className="rounded-lg bg-[#101420] border border-[#242D42] p-3.5 flex flex-col justify-between gap-2"
            >
              <div>
                <div className="text-sm font-display font-bold text-[#F5B700]">{mod.name}</div>
                <div className="text-[11px] font-mono-num text-[#22D3EE] mt-0.5">{mod.folder}</div>
                <p className="mt-2 text-xs text-[#CBD5E1] leading-relaxed">{mod.summary}</p>
              </div>
              <div className="pt-2 border-t border-[#1E263A] text-[11px] text-[#94A3B8]">
                {mod.usedBy}
              </div>
            </div>
          ))}
        </div>

        {/* Live PlatformKit Save State across all 3 games */}
        <div className="mt-5 pt-4 border-t border-[#242D42]">
          <div className="text-sm font-display font-bold text-[#F8FAFC]">
            Dữ liệu lưu thực tế qua PlatformKit (saveData / sendScore)
          </div>
          <div className="mt-2.5 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div className="rounded-lg bg-[#101420] border border-[#242D42] p-3">
              <div className="text-xs text-[#94A3B8]">1. Pinball Đánh Boss</div>
              <div className="mt-1 text-base font-mono-num font-bold text-[#F8FAFC]">
                {records.pinball_boss.bestScore} điểm
              </div>
              <div className="text-[11px] text-[#94A3B8] font-mono-num">
                Ải cao nhất: {records.pinball_boss.highestWave}/10 · Thắng: {records.pinball_boss.clears}
              </div>
            </div>
            <div className="rounded-lg bg-[#101420] border border-[#242D42] p-3">
              <div className="text-xs text-[#94A3B8]">2. Cỗ Máy Balo Pinball</div>
              <div className="mt-1 text-base font-mono-num font-bold text-[#F8FAFC]">
                {records.backpack_pinball.bestScore} điểm
              </div>
              <div className="text-[11px] text-[#94A3B8] font-mono-num">
                Ải cao nhất: {records.backpack_pinball.highestWave}/3 · Thắng: {records.backpack_pinball.clears}
              </div>
            </div>
            <div className="rounded-lg bg-[#101420] border border-[#242D42] p-3">
              <div className="text-xs text-[#94A3B8]">3. Balo Nối Mạch</div>
              <div className="mt-1 text-base font-mono-num font-bold text-[#F8FAFC]">
                {records.circuit_defense.bestScore} điểm
              </div>
              <div className="text-[11px] text-[#94A3B8] font-mono-num">
                Ải cao nhất: {records.circuit_defense.highestWave}/3 · Thắng: {records.circuit_defense.clears}
              </div>
            </div>
          </div>
        </div>

        {/* YouTube Playables Readiness Checklist */}
        <div className="mt-5 pt-4 border-t border-[#242D42] text-xs text-[#94A3B8] space-y-1.5">
          <div className="font-semibold text-[#CBD5E1]">Chuẩn đóng gói sang Unity YouTube Playables:</div>
          <div>• Initial Bundle &lt; 15 MiB (trần 30 MiB) · Compression Format = Disabled · Strip Engine Code = High.</div>
          <div>• RAM đỉnh &lt; 512 MB cho WebGL iOS nhờ Zero-GC Object Pool &amp; Sprite Atlas 2D dùng chung.</div>
          <div>• 100% Offline-first (không gọi API ngoài), lưu tiến độ bằng ytgame.game.saveData, kiếm tiền bằng Rewarded Ad.</div>
        </div>

        <div className="mt-5 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="py-2 px-5 rounded-lg bg-[#F5A623] hover:bg-[#FFB73B] text-[#0E1118] font-bold text-sm transition-colors cursor-pointer"
          >
            Đóng
          </button>
        </div>
      </div>
    </div>
  );
};
