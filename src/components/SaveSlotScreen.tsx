import React, { useState } from 'react';
import {
  ArrowLeft,
  ChevronDown,
  Flame,
  Lock,
  Play,
  Plus,
  RotateCcw,
  Shield,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  BALATRO_STAKES,
  getMetaUpgradeCost,
  HERO_CLASSES,
  HeroClassId,
  META_UPGRADES,
  MetaUpgradeId,
  StakeLevel,
} from '../core/combatDepth';
import { PINBALL_FRAMES, PinballFrameId } from '../core/pinballExpansion';
import { NPC_PORTRAIT_BLACKSMITH, PIXEL_ASSET_URLS } from '../core/pixelSprites';
import {
  ROGUELIKE_FLOORS,
  SaveSlotId,
  SaveSlotRecord,
} from '../core/roguelikeRun';
import { PixelSpriteBadge } from './PixelSpriteBadge';
import { PortraitFrame } from './PortraitFrame';

interface SaveSlotScreenProps {
  slots: Record<SaveSlotId, SaveSlotRecord>;
  onContinueSlot: (slotId: SaveSlotId) => void;
  onStartNewRunInSlot: (
    slotId: SaveSlotId,
    profileName: string,
    startingFrame: PinballFrameId,
    heroId: HeroClassId,
    stakeLevel: StakeLevel
  ) => void;
  onBuyMetaUpgrade: (slotId: SaveSlotId, upgradeId: MetaUpgradeId) => void;
  onUnlockHero: (slotId: SaveSlotId, heroId: HeroClassId) => void;
  onDeleteSlot: (slotId: SaveSlotId) => void;
  onBackToTitle: () => void;
}

function formatSavedTime(ts: number): string {
  if (!ts) return 'Trống';
  const d = new Date(ts);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const mo = String(d.getMonth() + 1).padStart(2, '0');
  return `${hh}:${mm} · ${dd}/${mo}`;
}

export const SaveSlotScreen: React.FC<SaveSlotScreenProps> = ({
  slots,
  onContinueSlot,
  onStartNewRunInSlot,
  onBuyMetaUpgrade,
  onUnlockHero,
  onDeleteSlot,
  onBackToTitle,
}) => {
  const [confirmDeleteSlot, setConfirmDeleteSlot] = useState<SaveSlotId | null>(null);
  const [setupSlot, setSetupSlot] = useState<SaveSlotId | null>(null);
  const [metaForgeSlot, setMetaForgeSlot] = useState<SaveSlotId | null>(null);
  const [draftName, setDraftName] = useState('');
  const [draftFrame, setDraftFrame] = useState<PinballFrameId>('classic_forge');
  const [draftHero, setDraftHero] = useState<HeroClassId>('pyro_smith');
  const [draftStake, setDraftStake] = useState<StakeLevel>(1);

  const slotIds: SaveSlotId[] = [1, 2, 3];

  const openNewRunSetup = (slot: SaveSlotRecord) => {
    setConfirmDeleteSlot(null);
    setSetupSlot(slot.slotId);
    setDraftName(slot.createdAt ? slot.profileName : `Thợ Rèn #${slot.slotId}`);
    setDraftFrame('classic_forge');
    setDraftHero('pyro_smith');
    setDraftStake(slot.highestStakeUnlocked);
  };

  const activeMetaSlot = metaForgeSlot ? slots[metaForgeSlot] : null;

  return (
    <PortraitFrame ambientBackdrop="dungeon">
      {/* Subtle 16-bit Cavern Backdrop */}
      <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden bg-[#090C12]">
        <img
          src={PIXEL_ASSET_URLS.dungeonMap}
          alt="Nền hầm lò lưu trữ Roguelike 16-bit"
          referrerPolicy="no-referrer"
          className="pixel-canvas w-full h-full object-cover opacity-30"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#090C12]/88 via-[#090C12]/82 to-[#090C12]/95" />
      </div>

      {/* Compact Sticky Top Bar */}
      <header className="relative z-10 flex items-center justify-between gap-2 px-3.5 py-2.5 bg-[#0D111C]/95 border-b-2 border-[#232D45] shrink-0">
        <button
          type="button"
          onClick={onBackToTitle}
          className="flex items-center gap-1.5 py-1.5 px-2.5 rounded-sm bg-[#151D2F] hover:bg-[#1E2942] border border-[#2B3754] text-xs font-pixel font-bold text-[#E2E8F0] cursor-pointer whitespace-nowrap"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Menu</span>
        </button>
        <h1 className="text-sm font-pixel font-bold text-[#F8FAFC] truncate">
          Chọn Ô Lưu Trữ (3 Ô)
        </h1>
        <div className="w-12 text-right text-[10px] font-mono-num text-[#67E8F9]">Tự lưu</div>
      </header>

      {/* Scrollable Vertical 3-Slot Stack */}
      <main className="relative z-10 flex-1 overflow-y-auto px-3.5 py-3.5 space-y-3">
        <p className="text-xs text-[#94A3B8] leading-snug">
          Mỗi ô lưu riêng tiến trình, Quặng Đỏ nâng cấp vĩnh viễn, Chức Nghiệp và Bậc Lò Luyện (Balatro 1–5).
        </p>

        {slotIds.map((slotId) => {
          const slot = slots[slotId];
          const isEmpty = slot.createdAt === 0 && slot.activeRun === null;
          const run = slot.activeRun;
          const isSettingUp = setupSlot === slotId;
          const isConfirmingDel = confirmDeleteSlot === slotId;
          const floorInfo = run
            ? ROGUELIKE_FLOORS.find((f) => f.floor === run.floor) ?? ROGUELIKE_FLOORS[0]
            : null;
          const selectedStakeSpec =
            BALATRO_STAKES.find((s) => s.level === draftStake) ?? BALATRO_STAKES[0];

          return (
            <section
              key={slotId}
              data-testid={`save-slot-${slotId}`}
              className={`pixel-box rounded-sm border-2 p-3.5 transition-colors ${
                run
                  ? 'bg-[#131A2A]/95 border-[#F5A623]'
                  : isSettingUp
                    ? 'bg-[#141C2E]/95 border-[#22D3EE]'
                    : 'bg-[#101522]/92 border-[#27324C]'
              }`}
            >
              {/* Slot Header */}
              <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#222C44]">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-10 h-10 flex items-center justify-center bg-[#090C12] border-2 border-[#31405E] shrink-0">
                    <PixelSpriteBadge
                      matrix={NPC_PORTRAIT_BLACKSMITH.frames[0]}
                      altMatrix={run ? NPC_PORTRAIT_BLACKSMITH.frames[1] : undefined}
                      palette={NPC_PORTRAIT_BLACKSMITH.palette}
                      width={32}
                      height={32}
                      scale={2}
                      dimmed={isEmpty}
                    />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[10px] font-mono-num text-[#94A3B8]">
                      Ô #{slotId} · {formatSavedTime(slot.lastPlayedAt)} · Bậc {slot.highestStakeUnlocked}/5
                    </div>
                    <h2 className="text-sm font-pixel font-bold text-[#F8FAFC] truncate">
                      {isEmpty ? 'Ô Lưu Trống' : slot.profileName}
                    </h2>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {!isEmpty && (
                    <button
                      type="button"
                      onClick={() => setMetaForgeSlot(slotId)}
                      data-testid={`meta-forge-btn-${slotId}`}
                      className="flex items-center gap-1 px-2 py-1.5 rounded-sm bg-[#23141B] hover:bg-[#331B26] border border-[#F43F5E]/60 text-[10px] font-pixel font-bold text-[#FDA4AF] cursor-pointer"
                    >
                      <Flame className="w-3 h-3 text-[#F43F5E]" />
                      <span>{slot.metaOre} Quặng</span>
                    </button>
                  )}
                  {!isEmpty && !isSettingUp && (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteSlot(isConfirmingDel ? null : slotId)}
                      aria-label={`Xóa Ô Lưu ${slotId}`}
                      className="p-1.5 rounded-sm bg-[#1A2033] hover:bg-[#3A1622] border border-[#2D3852] text-[#94A3B8] hover:text-[#FCA5A5] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* Inline 2-step Delete Confirmation */}
              {isConfirmingDel && (
                <div className="mt-2.5 p-2.5 rounded-sm bg-[#2A1219] border border-[#EF4444] space-y-2">
                  <div className="text-xs font-pixel text-[#FCA5A5]">
                    Xóa toàn bộ dữ liệu &amp; Quặng Đỏ của Ô #{slotId}?
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onDeleteSlot(slotId);
                        setConfirmDeleteSlot(null);
                      }}
                      className="flex-1 py-1.5 px-3 rounded-sm bg-[#EF4444] hover:bg-[#F87171] text-white text-xs font-pixel font-bold cursor-pointer"
                    >
                      Xác nhận xóa
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteSlot(null)}
                      className="py-1.5 px-3 rounded-sm bg-[#1B2336] text-xs font-pixel text-[#CBD5E1] cursor-pointer"
                    >
                      Hủy
                    </button>
                  </div>
                </div>
              )}

              {/* New Run Setup Drawer (Name + Hero Class + Balatro Stake 1–5 + Frame) */}
              {isSettingUp ? (
                <div className="mt-3 space-y-3">
                  <div>
                    <label
                      htmlFor={`slot-name-${slotId}`}
                      className="block text-[11px] font-pixel text-[#94A3B8] mb-1"
                    >
                      1. Tên Thợ Rèn
                    </label>
                    <input
                      id={`slot-name-${slotId}`}
                      type="text"
                      value={draftName}
                      onChange={(e) => setDraftName(e.target.value)}
                      maxLength={22}
                      className="w-full px-2.5 py-1.5 rounded-sm bg-[#0B0F19] border-2 border-[#31405E] focus:border-[#22D3EE] focus:outline-none text-xs font-pixel text-[#F8FAFC]"
                    />
                  </div>

                  {/* Hero Class Selector */}
                  <div>
                    <div className="text-[11px] font-pixel text-[#94A3B8] mb-1">
                      2. Chọn Chức Nghiệp &amp; Chiêu Cuối:
                    </div>
                    <div className="space-y-1.5">
                      {HERO_CLASSES.map((hero) => {
                        const unlocked = slot.unlockedHeroes.includes(hero.id);
                        const selected = draftHero === hero.id;
                        return (
                          <button
                            key={hero.id}
                            type="button"
                            disabled={!unlocked}
                            onClick={() => setDraftHero(hero.id)}
                            className={`w-full text-left px-2.5 py-2 rounded-sm border-2 transition-colors ${
                              !unlocked
                                ? 'bg-[#090C14] border-[#1E2538] opacity-60 cursor-not-allowed'
                                : selected
                                  ? 'bg-[#17263D] border-[#22D3EE] cursor-pointer'
                                  : 'bg-[#0C111C] border-[#253049] cursor-pointer'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span
                                className="text-xs font-pixel font-bold"
                                style={{ color: unlocked ? hero.accent : '#64748B' }}
                              >
                                {hero.name}
                              </span>
                              <span className="text-[10px] font-mono-num text-[#94A3B8]">
                                {unlocked ? hero.title : `Mở: ${hero.unlockOreCost} Quặng / Phá đảo`}
                              </span>
                            </div>
                            <div className="text-[10px] text-[#CBD5E1] mt-0.5 truncate">
                              Chiêu cuối: {hero.ultimateName}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Balatro-Style Stake Selector (Bậc 1–5) */}
                  <div>
                    <div className="flex items-center justify-between text-[11px] font-pixel text-[#94A3B8] mb-1">
                      <span>3. Bậc Lò Luyện (Kiểu Balatro):</span>
                      <span style={{ color: selectedStakeSpec.badgeColor }} className="font-bold">
                        {selectedStakeSpec.name}
                      </span>
                    </div>
                    <div className="grid grid-cols-5 gap-1">
                      {BALATRO_STAKES.map((st) => {
                        const unlocked = st.level <= slot.highestStakeUnlocked;
                        const active = draftStake === st.level;
                        return (
                          <button
                            key={st.level}
                            type="button"
                            disabled={!unlocked}
                            onClick={() => setDraftStake(st.level)}
                            className={`py-1.5 rounded-sm border-2 text-[11px] font-pixel font-bold flex items-center justify-center gap-0.5 ${
                              !unlocked
                                ? 'bg-[#090C14] border-[#1D2436] text-[#475569] cursor-not-allowed'
                                : active
                                  ? 'bg-[#1C2740] text-[#F8FAFC] cursor-pointer'
                                  : 'bg-[#0E1320] border-[#26324C] text-[#94A3B8] cursor-pointer'
                            }`}
                            style={active ? { borderColor: st.badgeColor } : undefined}
                          >
                            {!unlocked && <Lock className="w-2.5 h-2.5" />}
                            <span>B{st.level}</span>
                          </button>
                        );
                      })}
                    </div>
                    <div className="mt-1 text-[10px] text-[#94A3B8] leading-snug">
                      {selectedStakeSpec.summary}
                    </div>
                  </div>

                  {/* Starting Frame Selector */}
                  <div>
                    <div className="text-[11px] font-pixel text-[#94A3B8] mb-1">
                      4. Khung Pinball khởi đầu:
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {PINBALL_FRAMES.filter((f) => slot.unlockedFrames.includes(f.id)).map(
                        (frame) => {
                          const selected = draftFrame === frame.id;
                          return (
                            <button
                              key={frame.id}
                              type="button"
                              onClick={() => setDraftFrame(frame.id)}
                              className={`text-left px-2 py-1.5 rounded-sm border-2 transition-colors cursor-pointer ${
                                selected
                                  ? 'bg-[#17263D] border-[#22D3EE] text-[#F8FAFC]'
                                  : 'bg-[#0C111C] border-[#253049] text-[#94A3B8]'
                              }`}
                            >
                              <div className="text-[11px] font-pixel font-bold truncate">
                                {frame.name.replace('Khung ', '')}
                              </div>
                            </button>
                          );
                        }
                      )}
                    </div>
                  </div>
                </div>
              ) : run && floorInfo ? (
                <div className="mt-2.5 space-y-2">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-pixel font-bold truncate" style={{ color: floorInfo.accent }}>
                      ĐANG DỞ · {floorInfo.name}
                    </span>
                    <span className="text-[10px] font-pixel font-bold text-[#FDA4AF] shrink-0">
                      Bậc {run.stakeLevel}
                    </span>
                  </div>
                  <div className="grid grid-cols-4 gap-1.5 text-center font-mono-num">
                    <div className="p-1.5 bg-[#0B0F1A] border border-[#222D45]">
                      <div className="text-[9px] text-[#94A3B8]">HP</div>
                      <div className="text-xs text-[#4ADE80] font-bold">
                        {run.playerHp}/{run.playerMaxHp}
                      </div>
                    </div>
                    <div className="p-1.5 bg-[#0B0F1A] border border-[#222D45]">
                      <div className="text-[9px] text-[#94A3B8]">Vàng</div>
                      <div className="text-xs text-[#F5B700] font-bold">{run.gold}V</div>
                    </div>
                    <div className="p-1.5 bg-[#0B0F1A] border border-[#222D45]">
                      <div className="text-[9px] text-[#94A3B8]">Phòng</div>
                      <div className="text-xs text-[#E2E8F0] font-bold">
                        {run.clearedNodeIds.length}/5
                      </div>
                    </div>
                    <div className="p-1.5 bg-[#0B0F1A] border border-[#222D45]">
                      <div className="text-[9px] text-[#94A3B8]">Nộ / Bi</div>
                      <div className="text-xs text-[#67E8F9] font-bold">
                        {Math.round(run.ultCharge)}%·{run.ballLoadout.length}
                      </div>
                    </div>
                  </div>
                </div>
              ) : isEmpty ? (
                <p className="mt-2.5 text-xs text-[#94A3B8] leading-relaxed">
                  Khởi đầu hành trình với 1 Bi Sắt, chọn Chức Nghiệp, Cần Gạt Flipper chủ động &amp; leo 5 Bậc Lò Luyện.
                </p>
              ) : (
                <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-mono-num text-[#CBD5E1]">
                  <span>
                    Kỷ lục: <strong className="text-[#F5B700]">{slot.bestScore}</strong>
                  </span>
                  <span>
                    Phá đảo: <strong className="text-[#4ADE80]">{slot.clears}</strong>
                  </span>
                  <span>
                    Bậc mở: <strong className="text-[#C084FC]">B{slot.highestStakeUnlocked}/5</strong>
                  </span>
                </div>
              )}

              {/* Slot Action Buttons */}
              <div className="mt-3 pt-2.5 border-t border-[#222C44] space-y-2">
                {isSettingUp ? (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onStartNewRunInSlot(slotId, draftName, draftFrame, draftHero, draftStake);
                        setSetupSlot(null);
                      }}
                      className="pixel-btn flex-1 flex items-center justify-center gap-2 py-2.5 px-3 rounded-sm bg-[#F5A623] hover:bg-[#FFB73B] text-[#0E1118] text-xs font-pixel font-bold cursor-pointer whitespace-nowrap"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>Vào Tầng 1 · Bậc {draftStake}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setSetupSlot(null)}
                      className="py-2.5 px-3 rounded-sm bg-[#1B2336] hover:bg-[#26314A] border border-[#324060] text-xs font-pixel text-[#CBD5E1] cursor-pointer"
                    >
                      Hủy
                    </button>
                  </div>
                ) : run ? (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onContinueSlot(slotId)}
                      className="pixel-btn flex-1 flex items-center justify-center gap-2 py-2.5 px-3 rounded-sm bg-[#F5A623] hover:bg-[#FFB73B] text-[#0E1118] text-xs font-pixel font-bold cursor-pointer whitespace-nowrap"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>Tiếp Tục Ô Lưu #{slotId}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openNewRunSetup(slot)}
                      title="Chơi Lượt Mới Trên Ô Này"
                      className="flex items-center justify-center gap-1 py-2.5 px-2.5 rounded-sm bg-[#171F32] hover:bg-[#212C45] border border-[#2D3A58] text-xs font-pixel text-[#CBD5E1] cursor-pointer whitespace-nowrap"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Mới</span>
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => openNewRunSetup(slot)}
                    className="pixel-btn w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-sm bg-[#22D3EE] hover:bg-[#67E8F9] text-[#0E1118] text-xs font-pixel font-bold cursor-pointer whitespace-nowrap"
                  >
                    <Plus className="w-4 h-4" />
                    <span>{isEmpty ? `Tạo Ô Lưu #${slotId} & Chơi` : 'Bắt Đầu Lượt Mới'}</span>
                  </button>
                )}
              </div>
            </section>
          );
        })}
      </main>

      {/* Bottom Sheet: Lò Tinh Luyện Vĩnh Viễn (Meta-Progression bằng Quặng Đỏ) */}
      {activeMetaSlot && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Lò Tinh Luyện Vĩnh Viễn"
          className="absolute inset-0 z-40 flex flex-col justify-end bg-[#05070C]/85"
          onClick={() => setMetaForgeSlot(null)}
        >
          <div
            className="bg-[#121827] border-t-2 border-[#F43F5E] p-4 space-y-3 max-h-[84%] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-2 border-b border-[#242F49]">
              <div>
                <div className="text-[10px] font-mono-num text-[#FDA4AF]">
                  Ô #{activeMetaSlot.slotId} · Nâng cấp giữ vĩnh viễn qua mọi lượt chơi
                </div>
                <h2 className="text-sm font-pixel font-bold text-[#F8FAFC] flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-[#F43F5E]" />
                  <span>Lò Tinh Luyện · {activeMetaSlot.metaOre} Quặng Đỏ</span>
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setMetaForgeSlot(null)}
                aria-label="Đóng Lò Tinh Luyện"
                className="p-1.5 rounded-sm bg-[#1A2236] border border-[#2E3C5C] text-[#CBD5E1] cursor-pointer"
              >
                <ChevronDown className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2">
              {META_UPGRADES.map((upg) => {
                const lv = activeMetaSlot.metaUpgrades[upg.id] ?? 0;
                const maxed = lv >= upg.maxLevel;
                const cost = getMetaUpgradeCost(upg.id, lv);
                const canAfford = !maxed && activeMetaSlot.metaOre >= cost;
                return (
                  <div
                    key={upg.id}
                    className="flex items-center justify-between gap-2.5 p-2.5 rounded-sm bg-[#0B0F1A] border border-[#24304B]"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-pixel font-bold text-[#F8FAFC]">
                          {upg.name}
                        </span>
                        <span className="text-[10px] font-mono-num text-[#22D3EE]">
                          Lv.{lv}/{upg.maxLevel}
                        </span>
                      </div>
                      <div className="text-[10px] text-[#94A3B8] mt-0.5">{upg.effectPerLevel}</div>
                    </div>
                    <button
                      type="button"
                      disabled={!canAfford}
                      onClick={() => onBuyMetaUpgrade(activeMetaSlot.slotId, upg.id)}
                      className={`px-3 py-2 rounded-sm text-[11px] font-pixel font-bold shrink-0 ${
                        maxed
                          ? 'bg-[#13261C] text-[#4ADE80] border border-[#22C55E]/40 cursor-default'
                          : canAfford
                            ? 'bg-[#F43F5E] hover:bg-[#FB7185] text-white cursor-pointer'
                            : 'bg-[#192033] text-[#64748B] border border-[#26314A] cursor-not-allowed'
                      }`}
                    >
                      {maxed ? 'Tối đa' : `${cost} Quặng`}
                    </button>
                  </div>
                );
              })}
            </div>

            {/* Mở khóa Chức Nghiệp Hộ Vệ Thiết Vệ */}
            {!activeMetaSlot.unlockedHeroes.includes('iron_warden') && (
              <div className="p-2.5 rounded-sm bg-[#101B18] border border-[#22C55E]/50 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Shield className="w-4 h-4 text-[#4ADE80] shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs font-pixel font-bold text-[#4ADE80]">
                      Mở Chức Nghiệp: Hộ Vệ Thiết Vệ
                    </div>
                    <div className="text-[10px] text-[#94A3B8]">
                      95 HP · Lõi Giáp Gai Lv1 · Chiêu Búa Trời Phá Giáp
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={activeMetaSlot.metaOre < 35}
                  onClick={() => onUnlockHero(activeMetaSlot.slotId, 'iron_warden')}
                  className={`px-3 py-2 rounded-sm text-[11px] font-pixel font-bold shrink-0 ${
                    activeMetaSlot.metaOre >= 35
                      ? 'bg-[#22C55E] hover:bg-[#4ADE80] text-[#090C12] cursor-pointer'
                      : 'bg-[#192033] text-[#64748B] cursor-not-allowed'
                  }`}
                >
                  35 Quặng
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </PortraitFrame>
  );
};
