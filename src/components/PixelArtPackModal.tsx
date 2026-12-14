import React, { useEffect, useRef, useState } from 'react';
import { Play, X } from 'lucide-react';
import { ALL_GAME1_BOSSES, BALL_TYPE_SPECS, BallKind, MUTATION_CORES } from '../core/pinballLogic';
import { FORGE_EQUIPMENT } from '../core/pinballExpansion';
import {
  BALL_PALETTES,
  BALL_SPRITE_9X9,
  BOSS_SPRITE_ATLAS,
  BossSpriteId,
  CORE_SPRITE_ATLAS,
  drawPixelSprite,
  EQUIP_SPRITE_ATLAS,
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
  PixelMatrix,
} from '../core/pixelSprites';

interface PixelSpriteThumbProps {
  matrix: PixelMatrix;
  altMatrix?: PixelMatrix;
  palette: Record<string, string>;
  width: number;
  height: number;
  scale: number;
}

const PixelSpriteThumb: React.FC<PixelSpriteThumbProps> = ({
  matrix,
  altMatrix,
  palette,
  width,
  height,
  scale,
}) => {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const renderFrame = (useAlt: boolean) => {
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, width, height);
      drawPixelSprite(ctx, useAlt && altMatrix ? altMatrix : matrix, palette, width / 2, height / 2, scale);
    };

    renderFrame(false);
    if (!altMatrix) return;
    let toggle = false;
    const timer = window.setInterval(() => {
      toggle = !toggle;
      renderFrame(toggle);
    }, 360);
    return () => window.clearInterval(timer);
  }, [matrix, altMatrix, palette, width, height, scale]);

  return (
    <canvas
      ref={ref}
      width={width}
      height={height}
      className="pixel-canvas shrink-0"
      style={{ width, height }}
    />
  );
};

interface PegCatalogItem {
  name: string;
  role: string;
  matrix: PixelMatrix;
  palette: Record<string, string>;
}

const PEG_CATALOG: PegCatalogItem[] = [
  { name: 'Chốt Sắt', role: 'Chốt cơ bản Ải 1', matrix: PEG_SPRITE_BASIC, palette: PEG_PALETTES.basic },
  { name: 'Chốt Khiên', role: '+5 Giáp phòng thủ', matrix: PEG_SPRITE_SHIELD, palette: PEG_PALETTES.shield },
  { name: 'Chốt Vàng', role: '+4 Vàng mỗi lượt chạm', matrix: PEG_SPRITE_GOLD, palette: PEG_PALETTES.gold_peg },
  { name: 'Chốt Hồi Máu', role: '+4 HP sinh lực', matrix: PEG_SPRITE_HEAL, palette: PEG_PALETTES.heal_peg },
  { name: 'Chốt Sét', role: 'Đột biến · Giật sét lan', matrix: PEG_SPRITE_LIGHTNING, palette: PEG_PALETTES.lightning },
  { name: 'Chốt Hỏa', role: 'Đột biến · Crit & Đốt', matrix: PEG_SPRITE_FIRE, palette: PEG_PALETTES.fire },
  { name: 'Chốt Nhân Bi', role: 'Đột biến · Tách đôi bi', matrix: PEG_SPRITE_SPLIT, palette: PEG_PALETTES.split },
  { name: 'Khối Đá', role: 'Ải 2-3 · Vỡ nổ +8 Vàng', matrix: PEG_SPRITE_STONE, palette: PEG_PALETTES.stone },
  { name: 'Tinh Thể Khiên', role: 'Ải 4,6 · Phá giáp + 30 DMG', matrix: PEG_SPRITE_CRYSTAL, palette: PEG_PALETTES.crystal },
  { name: 'Tơ Nhện', role: 'Ải 5 · Chậm bi, đứt +10V', matrix: PEG_SPRITE_WEB, palette: PEG_PALETTES.web },
  { name: 'Lõi Dung Nham', role: 'Ải 7,9,10 · Vỡ nổ 45 DMG', matrix: PEG_SPRITE_MAGMA, palette: PEG_PALETTES.magma },
  { name: 'Khối Băng', role: 'Ải 8 · Vỡ nổ 40 CRIT', matrix: PEG_SPRITE_ICE, palette: PEG_PALETTES.ice },
];

const BALL_CATALOG: BallKind[] = ['basic', 'lightning', 'fire', 'bastion'];

interface PixelArtPackModalProps {
  open: boolean;
  onClose: () => void;
  onPlayGame1?: () => void;
}

export const PixelArtPackModal: React.FC<PixelArtPackModalProps> = ({
  open,
  onClose,
  onPlayGame1,
}) => {
  const [tab, setTab] = useState<'bosses' | 'cores' | 'sprites'>('bosses');

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Bộ đồ họa Pixel 16-bit và 10 Boss"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#090C12]/88 p-3 sm:p-5"
    >
      <div className="pixel-box w-full max-w-4xl max-h-[90vh] flex flex-col rounded-sm bg-[#141926] border-2 border-[#34405E] overflow-hidden">
        {/* Header with Pixel Boss Vault Backdrop */}
        <div className="relative px-5 py-4 border-b-2 border-[#2A344D] bg-[#111622] shrink-0 overflow-hidden">
          <img
            src={PIXEL_ASSET_URLS.bossVault}
            alt="Tường hầm lò rèn Pixel 16-bit"
            referrerPolicy="no-referrer"
            className="pixel-canvas pointer-events-none absolute inset-0 w-full h-full object-cover opacity-35"
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#111622]/92 via-[#111622]/70 to-[#111622]/88" />

          <div className="relative z-10 flex items-start justify-between gap-4">
            <div>
              <h2 className="text-xl sm:text-2xl font-pixel font-bold text-[#F8FAFC]">
                Bộ Đồ Họa Pixel Art 16-bit · 10 Boss, 4 Lõi &amp; 8 Cổ Vật
              </h2>
              <p className="mt-1 text-xs sm:text-sm text-[#CBD5E1]">
                10 Boss hoạt ảnh, 4 Lõi Đột Biến phát sáng, 8 Trang Bị, 12 Chốt/Chướng ngại &amp; 3 Đấu Trường Khung Bàn 16-bit.
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng bộ đồ họa"
              className="flex items-center justify-center w-9 h-9 rounded-sm bg-[#1E263A] hover:bg-[#2A3450] border border-[#3B486B] text-[#E2E8F0] shrink-0 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Interactive Tab Switcher */}
          <div className="relative z-10 mt-3.5 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setTab('bosses')}
              className={`px-3.5 py-1.5 rounded-sm text-xs font-pixel font-bold border-2 transition-colors cursor-pointer whitespace-nowrap ${
                tab === 'bosses'
                  ? 'bg-[#F5A623] border-[#F5B700] text-[#0E1118]'
                  : 'bg-[#182032] border-[#2D3852] text-[#CBD5E1] hover:text-white'
              }`}
            >
              10 Boss Pixel
            </button>
            <button
              type="button"
              onClick={() => setTab('cores')}
              className={`px-3.5 py-1.5 rounded-sm text-xs font-pixel font-bold border-2 transition-colors cursor-pointer whitespace-nowrap ${
                tab === 'cores'
                  ? 'bg-[#22C55E] border-[#4ADE80] text-[#0E1118]'
                  : 'bg-[#182032] border-[#2D3852] text-[#CBD5E1] hover:text-white'
              }`}
            >
              4 Lõi &amp; 8 Trang Bị
            </button>
            <button
              type="button"
              onClick={() => setTab('sprites')}
              className={`px-3.5 py-1.5 rounded-sm text-xs font-pixel font-bold border-2 transition-colors cursor-pointer whitespace-nowrap ${
                tab === 'sprites'
                  ? 'bg-[#22D3EE] border-[#67E8F9] text-[#0E1118]'
                  : 'bg-[#182032] border-[#2D3852] text-[#CBD5E1] hover:text-white'
              }`}
            >
              12 Chốt, Bi &amp; 3 Đấu Trường
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5">
          {tab === 'bosses' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {ALL_GAME1_BOSSES.map((boss) => {
                const bundle = BOSS_SPRITE_ATLAS[boss.spriteKey as BossSpriteId];
                return (
                  <div
                    key={boss.wave}
                    className="flex items-center gap-3.5 p-3 rounded-sm bg-[#101521] border border-[#27314A]"
                  >
                    <div className="w-20 h-16 flex items-center justify-center bg-[#0A0D15] border border-[#242E45] shrink-0">
                      <PixelSpriteThumb
                        matrix={bundle.frames[0]}
                        altMatrix={bundle.frames[1]}
                        palette={bundle.palette}
                        width={68}
                        height={54}
                        scale={3}
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-pixel font-bold text-[#F8FAFC] truncate">
                          Ải {boss.wave} · {boss.name}
                        </span>
                        <span className="font-mono-num text-[11px] font-bold text-[#F87171] shrink-0">
                          {boss.maxHp} HP
                        </span>
                      </div>
                      <div className="mt-0.5 text-[11px] font-mono-num text-[#94A3B8]">
                        Đòn {boss.attackDamage} DMG / {boss.turnInterval} lượt · Giáp {boss.armorFlat}
                        {boss.bossShieldGain > 0 ? ` · +${boss.bossShieldGain} Khiên` : ''}
                      </div>
                      <p className="mt-1 text-xs text-[#CBD5E1] leading-snug">
                        {boss.mechanicHint}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : tab === 'cores' ? (
            <div className="space-y-5">
              <div>
                <h3 className="text-sm font-pixel font-bold text-[#22C55E] mb-2.5">
                  4 Lõi Đột Biến Hoạt Ảnh 2 Frame (14×14)
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {MUTATION_CORES.map((core) => {
                    const spr = CORE_SPRITE_ATLAS[core.id];
                    return (
                      <div
                        key={core.id}
                        className="flex items-start gap-3.5 p-3 rounded-sm bg-[#101521] border border-[#27314A]"
                      >
                        <div className="w-14 h-14 flex items-center justify-center bg-[#0A0D15] border-2 border-[#253048] shrink-0">
                          <PixelSpriteThumb
                            matrix={spr.frames[0]}
                            altMatrix={spr.frames[1]}
                            palette={spr.palette}
                            width={46}
                            height={46}
                            scale={3}
                          />
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-pixel font-bold" style={{ color: core.accent }}>
                            {core.name} · {core.branchTag}
                          </div>
                          <p className="mt-1 text-xs text-[#CBD5E1] leading-snug">{core.tierDesc[0]}</p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div>
                <h3 className="text-sm font-pixel font-bold text-[#F5B700] mb-2.5">
                  8 Trang Bị / Cổ Vật Lò Rèn (11×11)
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {FORGE_EQUIPMENT.map((eq) => {
                    const spr = EQUIP_SPRITE_ATLAS[eq.id];
                    return (
                      <div
                        key={eq.id}
                        className="flex items-center gap-3 p-2.5 rounded-sm bg-[#101521] border border-[#253048]"
                      >
                        <div className="w-11 h-11 flex items-center justify-center bg-[#0A0D15] border border-[#222B40] shrink-0">
                          <PixelSpriteThumb
                            matrix={spr.matrix}
                            palette={spr.palette}
                            width={34}
                            height={34}
                            scale={3}
                          />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-pixel font-bold" style={{ color: eq.accent }}>
                              {eq.name}
                            </span>
                            <span className="font-mono-num text-[11px] text-[#F5B700]">{eq.cost}V</span>
                          </div>
                          <div className="text-[11px] text-[#CBD5E1] leading-tight mt-0.5">
                            {eq.effectShort}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              {/* 12 Peg & Hazard Sprites */}
              <div>
                <h3 className="text-sm font-pixel font-bold text-[#F5B700] mb-2.5">
                  12 Chốt &amp; Chướng Ngại Pixel (11×11)
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5">
                  {PEG_CATALOG.map((item) => (
                    <div
                      key={item.name}
                      className="flex items-center gap-2.5 p-2.5 rounded-sm bg-[#101521] border border-[#253048]"
                    >
                      <div className="w-10 h-10 flex items-center justify-center bg-[#0A0D15] border border-[#222B40] shrink-0">
                        <PixelSpriteThumb
                          matrix={item.matrix}
                          palette={item.palette}
                          width={34}
                          height={34}
                          scale={3}
                        />
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-pixel font-bold text-[#F8FAFC] truncate">
                          {item.name}
                        </div>
                        <div className="text-[11px] text-[#94A3B8] leading-tight">
                          {item.role}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* 4 Ball Sprites + Generated Arena Preview */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <h3 className="text-sm font-pixel font-bold text-[#22D3EE] mb-2.5">
                    4 Loại Bi Tiến Hóa (Khởi đầu 1 Bi Sắt)
                  </h3>
                  <div className="space-y-2">
                    {BALL_CATALOG.map((bk) => {
                      const sp = BALL_TYPE_SPECS[bk];
                      return (
                        <div
                          key={bk}
                          className="flex items-center gap-3 p-2.5 rounded-sm bg-[#101521] border border-[#253048]"
                        >
                          <div className="w-10 h-10 flex items-center justify-center bg-[#0A0D15] border border-[#222B40] shrink-0">
                            <PixelSpriteThumb
                              matrix={BALL_SPRITE_9X9}
                              palette={BALL_PALETTES[bk]}
                              width={30}
                              height={30}
                              scale={3}
                            />
                          </div>
                          <div>
                            <div className="text-xs font-pixel font-bold" style={{ color: sp.color }}>
                              {sp.name}
                            </div>
                            <div className="text-[11px] text-[#94A3B8]">{sp.desc}</div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <h3 className="text-sm font-pixel font-bold text-[#F97316] mb-2.5">
                    3 Đấu Trường Khung Pinball 16-bit
                  </h3>
                  <div className="grid grid-cols-3 gap-2">
                    <div className="rounded-sm overflow-hidden border-2 border-[#2A344D] bg-[#0A0D15]">
                      <img
                        src={PIXEL_ASSET_URLS.arenaForge}
                        alt="Khung Lò Rèn Chuẩn"
                        referrerPolicy="no-referrer"
                        className="pixel-canvas w-full h-40 object-cover"
                      />
                    </div>
                    <div className="rounded-sm overflow-hidden border-2 border-[#22D3EE]/60 bg-[#0A0D15]">
                      <img
                        src={PIXEL_ASSET_URLS.arenaStorm}
                        alt="Khung Phễu Kim Cương"
                        referrerPolicy="no-referrer"
                        className="pixel-canvas w-full h-40 object-cover"
                      />
                    </div>
                    <div className="rounded-sm overflow-hidden border-2 border-[#F97316]/60 bg-[#0A0D15]">
                      <img
                        src={PIXEL_ASSET_URLS.arenaMagma}
                        alt="Khung Đàn Tế Dung Nham"
                        referrerPolicy="no-referrer"
                        className="pixel-canvas w-full h-40 object-cover"
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t-2 border-[#252E44] bg-[#111622] flex items-center justify-end gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="py-2 px-4 rounded-sm bg-[#1E263A] hover:bg-[#29344E] border border-[#33405E] text-xs font-pixel font-bold text-[#CBD5E1] cursor-pointer"
          >
            Đóng
          </button>
          {onPlayGame1 && (
            <button
              type="button"
              onClick={() => {
                onClose();
                onPlayGame1();
              }}
              className="pixel-btn flex items-center gap-1.5 py-2 px-5 rounded-sm bg-[#F5A623] hover:bg-[#FFB73B] text-[#0E1118] text-xs font-pixel font-bold cursor-pointer"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>Vào Trận (1 Bi · 10 Boss)</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
