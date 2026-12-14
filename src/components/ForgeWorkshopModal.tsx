import React, { useEffect, useState } from 'react';
import { Check, Lock, Shield, Wrench, X } from 'lucide-react';
import {
  EquipmentId,
  FORGE_EQUIPMENT,
  PINBALL_FRAMES,
  PinballFrameId,
} from '../core/pinballExpansion';
import { EQUIP_SPRITE_ATLAS, PIXEL_ASSET_URLS } from '../core/pixelSprites';
import { PixelSpriteBadge } from './PixelSpriteBadge';

interface ForgeWorkshopModalProps {
  open: boolean;
  initialTab?: 'frames' | 'equipment';
  gold: number;
  activeFrameId: PinballFrameId;
  unlockedFrames: PinballFrameId[];
  ownedEquipment: EquipmentId[];
  notice: string;
  onSelectFrame: (frameId: PinballFrameId) => void;
  onUnlockFrame: (frameId: PinballFrameId) => void;
  onBuyEquipment: (equipId: EquipmentId) => void;
  onClose: () => void;
}

export const ForgeWorkshopModal: React.FC<ForgeWorkshopModalProps> = ({
  open,
  initialTab = 'frames',
  gold,
  activeFrameId,
  unlockedFrames,
  ownedEquipment,
  notice,
  onSelectFrame,
  onUnlockFrame,
  onBuyEquipment,
  onClose,
}) => {
  const [tab, setTab] = useState<'frames' | 'equipment'>(initialTab);

  useEffect(() => {
    if (open) {
      setTab(initialTab);
    }
  }, [open, initialTab]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Xưởng Lò Rèn: Khung Bàn và Trang Bị"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#090C12]/88 p-3 sm:p-5"
    >
      <div className="pixel-box w-full max-w-4xl max-h-[90vh] flex flex-col rounded-sm bg-[#141926] border-2 border-[#34405E] overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b-2 border-[#2A344D] bg-[#111622] shrink-0">
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 text-[#F5B700]">
                <Wrench className="w-5 h-5" />
                <h2 className="text-xl sm:text-2xl font-pixel font-bold text-[#F8FAFC]">
                  Xưởng Lò Rèn · Khung Bàn &amp; Trang Bị
                </h2>
              </div>
              <p className="mt-1 text-xs sm:text-sm text-[#94A3B8]">
                Đổi Khung Pinball làm thay đổi trực tiếp địa hình đường ray &amp; bố cục chốt (giữ nguyên cấp sao chốt đã rèn).
              </p>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              <div className="text-right">
                <div className="text-[11px] text-[#94A3B8]">Vàng hiện có</div>
                <div
                  data-testid="workshop-gold"
                  className="font-mono-num text-base font-bold text-[#F5B700]"
                >
                  {gold}V
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Đóng Xưởng Lò Rèn"
                className="flex items-center justify-center w-9 h-9 rounded-sm bg-[#1E263A] hover:bg-[#2A3450] border border-[#3B486B] text-[#E2E8F0] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Interactive Tabs */}
          <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setTab('frames')}
                className={`px-3.5 py-1.5 rounded-sm text-xs font-pixel font-bold border-2 transition-colors cursor-pointer whitespace-nowrap ${
                  tab === 'frames'
                    ? 'bg-[#22D3EE] border-[#67E8F9] text-[#0E1118]'
                    : 'bg-[#182032] border-[#2D3852] text-[#CBD5E1] hover:text-white'
                }`}
              >
                Khung Pinball ({unlockedFrames.length}/{PINBALL_FRAMES.length})
              </button>
              <button
                type="button"
                onClick={() => setTab('equipment')}
                className={`px-3.5 py-1.5 rounded-sm text-xs font-pixel font-bold border-2 transition-colors cursor-pointer whitespace-nowrap ${
                  tab === 'equipment'
                    ? 'bg-[#F5A623] border-[#F5B700] text-[#0E1118]'
                    : 'bg-[#182032] border-[#2D3852] text-[#CBD5E1] hover:text-white'
                }`}
              >
                Trang Bị Cổ Vật ({ownedEquipment.length}/{FORGE_EQUIPMENT.length})
              </button>
            </div>
            {notice && (
              <span
                data-testid="workshop-notice"
                className="text-xs font-pixel text-[#67E8F9] truncate max-w-md"
              >
                {notice}
              </span>
            )}
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5">
          {tab === 'frames' ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {PINBALL_FRAMES.map((frame) => {
                const isUnlocked = unlockedFrames.includes(frame.id);
                const isActive = activeFrameId === frame.id;
                const canAfford = gold >= frame.cost;
                return (
                  <div
                    key={frame.id}
                    className={`flex flex-col justify-between gap-3 p-3.5 rounded-sm border-2 bg-[#101521] transition-colors ${
                      isActive ? 'border-[#22D3EE]' : 'border-[#27314A]'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      {/* Arena 16-bit Preview Thumbnail with Frame Tint */}
                      <div
                        className="relative w-20 h-28 rounded-sm overflow-hidden shrink-0 border-2 bg-[#0A0D15]"
                        style={{ borderColor: frame.wallHighlight }}
                      >
                        <img
                          src={PIXEL_ASSET_URLS[frame.arenaAssetKey]}
                          alt={frame.name}
                          referrerPolicy="no-referrer"
                          className="pixel-canvas w-full h-full object-cover opacity-85"
                        />
                        <div
                          className="pointer-events-none absolute inset-x-0 bottom-0 h-2"
                          style={{ backgroundColor: frame.wallAccent }}
                        />
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="text-sm font-pixel font-bold text-[#F8FAFC] truncate">
                            {frame.name}
                          </h3>
                          {isActive && (
                            <span className="text-[11px] font-pixel font-bold text-[#22D3EE] shrink-0">
                              Đang lắp
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 text-xs text-[#94A3B8]">{frame.subtitle}</div>
                        <p className="mt-2 text-xs text-[#CBD5E1] leading-relaxed">
                          {frame.passiveLabel}
                        </p>
                        <div className="mt-1.5 text-[11px] font-mono-num text-[#94A3B8]">
                          Đường ray: {frame.rails.length} thanh · Lò Xo:{' '}
                          {Math.round((frame.springEndRatio - frame.springStartRatio) * 100)}%
                          {frame.gateDamageBonusMult > 1
                            ? ` · Cánh Crit +${Math.round((frame.gateDamageBonusMult - 1) * 100)}%`
                            : ''}
                        </div>
                      </div>
                    </div>

                    <div className="pt-2 border-t border-[#1E263B] flex items-center justify-end">
                      {isActive ? (
                        <button
                          type="button"
                          disabled
                          className="flex items-center gap-1.5 py-2 px-4 rounded-sm bg-[#16283B] border border-[#22D3EE]/50 text-xs font-pixel font-bold text-[#67E8F9]"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Đang sử dụng</span>
                        </button>
                      ) : isUnlocked ? (
                        <button
                          type="button"
                          onClick={() => onSelectFrame(frame.id)}
                          className="pixel-btn py-2 px-4 rounded-sm bg-[#22D3EE] hover:bg-[#67E8F9] text-[#0E1118] text-xs font-pixel font-bold cursor-pointer whitespace-nowrap"
                        >
                          Lắp {frame.name}
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onUnlockFrame(frame.id)}
                          disabled={!canAfford}
                          className="pixel-btn flex items-center gap-1.5 py-2 px-4 rounded-sm bg-[#F5A623] hover:bg-[#FFB73B] disabled:bg-[#232B3D] disabled:text-[#64748B] text-[#0E1118] text-xs font-pixel font-bold cursor-pointer whitespace-nowrap"
                        >
                          <Lock className="w-3.5 h-3.5" />
                          <span>Mở khóa ({frame.cost}V)</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {FORGE_EQUIPMENT.map((item) => {
                const owned = ownedEquipment.includes(item.id);
                const canAfford = gold >= item.cost;
                const spr = EQUIP_SPRITE_ATLAS[item.id];
                return (
                  <div
                    key={item.id}
                    className={`flex items-start gap-3 p-3.5 rounded-sm border-2 bg-[#101521] ${
                      owned ? 'border-[#22C55E]/70' : 'border-[#27314A]'
                    }`}
                  >
                    <div className="w-12 h-12 flex items-center justify-center bg-[#0A0D15] border-2 border-[#253048] shrink-0">
                      <PixelSpriteBadge
                        matrix={spr.matrix}
                        palette={spr.palette}
                        width={36}
                        height={36}
                        scale={3}
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <h3
                          className="text-sm font-pixel font-bold truncate"
                          style={{ color: item.accent }}
                        >
                          {item.name}
                        </h3>
                        <span className="text-[11px] font-mono-num text-[#94A3B8] shrink-0">
                          {item.rarity}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-[#F1F5F9] leading-snug">
                        {item.effectShort}
                      </p>
                      <p className="mt-1 text-[11px] text-[#94A3B8] leading-snug">{item.lore}</p>

                      <div className="mt-2.5 flex items-center justify-end">
                        {owned ? (
                          <span className="inline-flex items-center gap-1 text-xs font-pixel font-bold text-[#4ADE80]">
                            <Shield className="w-3.5 h-3.5" />
                            Đã trang bị
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onBuyEquipment(item.id)}
                            disabled={!canAfford}
                            className="pixel-btn py-1.5 px-3.5 rounded-sm bg-[#F5A623] hover:bg-[#FFB73B] disabled:bg-[#232B3D] disabled:text-[#64748B] text-[#0E1118] text-xs font-pixel font-bold cursor-pointer whitespace-nowrap"
                          >
                            Mua {item.name} ({item.cost}V)
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t-2 border-[#252E44] bg-[#111622] flex items-center justify-between gap-2.5 shrink-0">
          <span className="text-xs text-[#94A3B8]">
            Trang bị có hiệu lực ngay trong trận · Khung Bàn mở khóa được lưu vĩnh viễn.
          </span>
          <button
            type="button"
            onClick={onClose}
            className="py-2 px-4 rounded-sm bg-[#1E263A] hover:bg-[#29344E] border border-[#33405E] text-xs font-pixel font-bold text-[#E2E8F0] cursor-pointer whitespace-nowrap"
          >
            Quay lại trận
          </button>
        </div>
      </div>
    </div>
  );
};
