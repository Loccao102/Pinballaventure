import React, { useState } from 'react';
import {
  ArrowLeft,
  Backpack,
  BookOpen,
  Check,
  ChevronDown,
  Crown,
  Flame,
  Hammer,
  Heart,
  HelpCircle,
  ShoppingBag,
  Skull,
  Swords,
  Wrench,
  X,
} from 'lucide-react';
import {
  ActiveRunSave,
  DungeonMapNode,
  getAvailableNodeIds,
  getMysteryEvent,
  MapNodeKind,
  MysteryEventChoice,
  ROGUELIKE_ENCOUNTERS,
  ROGUELIKE_FLOORS,
  SaveSlotId,
  scaleEncounterForStake,
} from '../core/roguelikeRun';
import {
  getHeroClassSpec,
  getStakeSpec,
  pickBossBlindCurse,
} from '../core/combatDepth';
import {
  EquipmentId,
  FORGE_EQUIPMENT,
  getPinballFrameSpec,
  PinballFrameId,
} from '../core/pinballExpansion';
import {
  BOSS_SPRITE_ATLAS,
  CORE_SPRITE_ATLAS,
  EQUIP_SPRITE_ATLAS,
  NPC_PORTRAIT_BLACKSMITH,
  PIXEL_ASSET_URLS,
} from '../core/pixelSprites';
import {
  BALL_TYPE_SPECS,
  MAX_BALL_LOADOUT,
  MUTATION_CORES,
} from '../core/pinballLogic';
import { PixelSpriteBadge } from './PixelSpriteBadge';
import { ForgeWorkshopModal } from './ForgeWorkshopModal';
import { PortraitFrame } from './PortraitFrame';

interface DungeonMapScreenProps {
  slotId: SaveSlotId;
  profileName: string;
  run: ActiveRunSave;
  unlockedFrames: PinballFrameId[];
  metaOre?: number;
  previousClears?: number;
  onEnterCombatNode: (node: DungeonMapNode) => void;
  onResolveCampChoice: (nodeId: string, choice: 'heal' | 'upgrade_pegs' | 'forge_ball') => void;
  onResolveEventChoice: (nodeId: string, choice: MysteryEventChoice) => void;
  onCompleteShopNode: (nodeId: string) => void;
  onSelectFrame: (frameId: PinballFrameId) => void;
  onUnlockFrame: (frameId: PinballFrameId) => void;
  onBuyEquipment: (equipId: EquipmentId) => void;
  onOpenStory: () => void;
  onSaveAndExit: () => void;
}

function getNodeVisualMeta(kind: MapNodeKind): {
  tag: string;
  color: string;
  icon: React.ReactNode;
} {
  switch (kind) {
    case 'boss':
      return { tag: 'BOSS TẦNG', color: '#F5B700', icon: <Crown className="w-4 h-4" /> };
    case 'elite':
      return { tag: 'TINH ANH', color: '#EF4444', icon: <Skull className="w-3.5 h-3.5" /> };
    case 'forge_camp':
      return { tag: 'TRẠI RÈN', color: '#F97316', icon: <Flame className="w-3.5 h-3.5" /> };
    case 'shop':
      return { tag: 'THƯƠNG NHÂN', color: '#22D3EE', icon: <ShoppingBag className="w-3.5 h-3.5" /> };
    case 'event':
      return { tag: 'BÍ ẨN', color: '#C084FC', icon: <HelpCircle className="w-3.5 h-3.5" /> };
    case 'monster':
    default:
      return { tag: 'QUÁI VẬT', color: '#CBD5E1', icon: <Swords className="w-3.5 h-3.5" /> };
  }
}

// Tọa độ bản đồ dọc tối ưu cho màn 9:16 (viewBox 380x480: Boss trên cùng -> 2 cổng vào ở đáy)
function getPortraitNodeCoord(node: DungeonMapNode): { x: number; y: number } {
  const rowY = [428, 336, 242, 148, 52];
  const colX = [74, 190, 306];
  return {
    x: colX[node.col] ?? 190,
    y: rowY[node.row] ?? 242,
  };
}

export const DungeonMapScreen: React.FC<DungeonMapScreenProps> = ({
  slotId,
  profileName,
  run,
  unlockedFrames,
  metaOre = 0,
  previousClears = 0,
  onEnterCombatNode,
  onResolveCampChoice,
  onResolveEventChoice,
  onCompleteShopNode,
  onSelectFrame,
  onUnlockFrame,
  onBuyEquipment,
  onOpenStory,
  onSaveAndExit,
}) => {
  const availableIds = getAvailableNodeIds(run.mapNodes, run.clearedNodeIds);
  const floorSpec = ROGUELIKE_FLOORS.find((f) => f.floor === run.floor) ?? ROGUELIKE_FLOORS[0];
  const activeFrame = getPinballFrameSpec(run.activeFrameId);
  const heroSpec = getHeroClassSpec(run.heroId);
  const stakeSpec = getStakeSpec(run.stakeLevel);

  const defaultInspectNode =
    run.mapNodes.find((n) => availableIds.includes(n.id)) ??
    run.mapNodes.find((n) => n.kind === 'boss') ??
    run.mapNodes[0];

  const [inspectedNodeId, setInspectedNodeId] = useState<string>(defaultInspectNode.id);
  const [campNode, setCampNode] = useState<DungeonMapNode | null>(null);
  const [eventNode, setEventNode] = useState<DungeonMapNode | null>(null);
  const [shopNode, setShopNode] = useState<DungeonMapNode | null>(null);
  const [workshopOpen, setWorkshopOpen] = useState(false);
  const [workshopNotice, setWorkshopNotice] = useState('');
  const [buildSheetOpen, setBuildSheetOpen] = useState(false);

  const inspectedNode =
    run.mapNodes.find((n) => n.id === inspectedNodeId) ?? defaultInspectNode;
  const inspectedIsAvailable = availableIds.includes(inspectedNode.id);
  const inspectedIsCleared = run.clearedNodeIds.includes(inspectedNode.id);
  const baseEncounter = inspectedNode.encounterId
    ? ROGUELIKE_ENCOUNTERS[inspectedNode.encounterId]
    : ROGUELIKE_ENCOUNTERS[floorSpec.bossEncounterId];
  const inspectedEncounter = scaleEncounterForStake(baseEncounter, run.stakeLevel, previousClears);
  const inspectedBlind = pickBossBlindCurse(
    run.floor,
    inspectedEncounter.tier === 'boss',
    inspectedEncounter.tier === 'elite',
    run.stakeLevel
  );
  const bossSprite = BOSS_SPRITE_ATLAS[inspectedEncounter.spriteKey];

  const triggerNodeAction = (node: DungeonMapNode) => {
    if (!availableIds.includes(node.id)) return;
    if (node.kind === 'monster' || node.kind === 'elite' || node.kind === 'boss') {
      onEnterCombatNode(node);
    } else if (node.kind === 'forge_camp') {
      setCampNode(node);
    } else if (node.kind === 'event') {
      setEventNode(node);
    } else if (node.kind === 'shop') {
      setWorkshopNotice('Thương Nhân Hầm Lò đã mở kho! Mua sắm xong bấm đóng để đi tiếp.');
      setShopNode(node);
      setWorkshopOpen(true);
    }
  };

  const handleNodeTap = (node: DungeonMapNode) => {
    setInspectedNodeId(node.id);
    if (availableIds.includes(node.id)) {
      triggerNodeAction(node);
    }
  };

  return (
    <PortraitFrame ambientBackdrop="dungeon">
      {/* 16-bit Pixel Dungeon Cavern Backdrop */}
      <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden bg-[#090C12]">
        <img
          src={PIXEL_ASSET_URLS.dungeonMap}
          alt="Bản đồ hầm lò Roguelike 16-bit"
          referrerPolicy="no-referrer"
          className="pixel-canvas w-full h-full object-cover opacity-45"
        />
        <div className="absolute inset-0 bg-gradient-to-b from-[#090C12]/88 via-[#090C12]/62 to-[#090C12]/94" />
      </div>

      {/* Compact Top Run HUD Strip */}
      <header className="relative z-10 shrink-0 bg-[#0D111C]/95 border-b-2 border-[#232D45] px-3 py-2 space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onSaveAndExit}
            className="flex items-center gap-1 py-1 px-2 rounded-sm bg-[#161E30] hover:bg-[#202B45] border border-[#2D3B5B] text-[11px] font-pixel font-bold text-[#E2E8F0] cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Ô Lưu</span>
          </button>

          <div className="min-w-0 text-center flex-1">
            <div
              className="text-xs font-pixel font-bold truncate"
              style={{ color: floorSpec.accent }}
            >
              {floorSpec.name}
            </div>
            <div className="text-[10px] font-mono-num text-[#94A3B8] truncate">
              <span style={{ color: stakeSpec.badgeColor }} className="font-bold">
                Bậc {stakeSpec.level}
              </span>{' '}
              · {heroSpec.name} · {run.clearedNodeIds.length}/5
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => {
                setWorkshopNotice('');
                setShopNode(null);
                setWorkshopOpen(true);
              }}
              aria-label="Xưởng và Khung Pinball"
              title="Xưởng & Khung"
              className="flex items-center justify-center w-8 h-8 rounded-sm bg-[#16253A] hover:bg-[#1E3452] border border-[#22D3EE]/60 text-[#67E8F9] cursor-pointer"
            >
              <Wrench className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onOpenStory}
              aria-label="Biên niên sử"
              title="Cốt truyện"
              className="flex items-center justify-center w-8 h-8 rounded-sm bg-[#161D2E] hover:bg-[#1F2A42] border border-[#313E5E] text-[#F5B700] cursor-pointer"
            >
              <BookOpen className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Single-line Vital Metrics + Red Ore + Quick Build Sheet Trigger */}
        <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#1C253B] text-[11px] font-mono-num">
          <div className="flex items-center gap-2.5 min-w-0 truncate">
            <span>
              <span className="text-[#94A3B8]">HP </span>
              <strong className="text-[#4ADE80]" data-testid="map-hp">
                {run.playerHp}/{run.playerMaxHp}
              </strong>
              {run.playerShield > 0 && (
                <strong className="text-[#67E8F9]"> +{run.playerShield}G</strong>
              )}
            </span>
            <span>
              <strong className="text-[#F5B700]" data-testid="map-gold">
                {run.gold}V
              </strong>
            </span>
            <span>
              <strong className="text-[#F87171]" data-testid="map-ore">
                ◆{metaOre}
              </strong>
            </span>
            <span>
              <strong className="text-[#F8FAFC]">
                {run.ballLoadout.length}/{MAX_BALL_LOADOUT} Bi
              </strong>
            </span>
          </div>
          <button
            type="button"
            onClick={() => setBuildSheetOpen(true)}
            className="flex items-center gap-1 px-2 py-0.5 rounded-sm bg-[#151F33] hover:bg-[#1F2D4A] border border-[#2F4063] text-[10px] font-pixel font-bold text-[#CBD5E1] cursor-pointer"
          >
            <Backpack className="w-3 h-3 text-[#22D3EE]" />
            <span>Bộ Build</span>
          </button>
        </div>
      </header>

      {/* Middle Vertical Scrollable Branching Dungeon Map */}
      <main
        aria-label="Bản đồ phân nhánh tầng hầm"
        className="relative z-10 flex-1 overflow-y-auto px-2.5 py-2 flex flex-col items-center justify-center min-h-0"
      >
        <div className="relative w-full max-w-[396px] aspect-[380/480] my-auto select-none">
          <svg
            viewBox="0 0 380 480"
            className="pointer-events-none absolute inset-0 w-full h-full"
            aria-hidden="true"
          >
            {run.mapNodes.map((node) => {
              const from = getPortraitNodeCoord(node);
              const fromCleared = run.clearedNodeIds.includes(node.id);
              return node.nextIds.map((nextId) => {
                const target = run.mapNodes.find((n) => n.id === nextId);
                if (!target) return null;
                const to = getPortraitNodeCoord(target);
                const isActivePath = fromCleared && availableIds.includes(target.id);
                const isClearedPath = fromCleared && run.clearedNodeIds.includes(target.id);
                return (
                  <line
                    key={`${node.id}-${nextId}`}
                    x1={from.x}
                    y1={from.y}
                    x2={to.x}
                    y2={to.y}
                    stroke={
                      isClearedPath
                        ? '#22C55E'
                        : isActivePath
                          ? '#F5B700'
                          : '#334155'
                    }
                    strokeWidth={isActivePath || isClearedPath ? 3.5 : 2}
                    strokeDasharray={isClearedPath ? undefined : '6 5'}
                    opacity={isActivePath || isClearedPath ? 0.95 : 0.6}
                  />
                );
              });
            })}
          </svg>

          {run.mapNodes.map((node) => {
            const coord = getPortraitNodeCoord(node);
            const meta = getNodeVisualMeta(node.kind);
            const isCleared = run.clearedNodeIds.includes(node.id);
            const isAvailable = availableIds.includes(node.id);
            const isSelected = inspectedNode.id === node.id;
            const isBoss = node.kind === 'boss';

            return (
              <button
                key={node.id}
                type="button"
                data-testid={`map-node-${node.id}`}
                data-available={isAvailable ? 'true' : 'false'}
                onMouseEnter={() => setInspectedNodeId(node.id)}
                onFocus={() => setInspectedNodeId(node.id)}
                onClick={() => handleNodeTap(node)}
                style={{
                  left: `${(coord.x / 380) * 100}%`,
                  top: `${(coord.y / 480) * 100}%`,
                  borderColor: isCleared
                    ? '#22C55E'
                    : isAvailable
                      ? meta.color
                      : isSelected
                        ? '#64748B'
                        : '#27314A',
                }}
                className={`absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center justify-center rounded-sm border-2 transition-transform px-2 py-1.5 ${
                  isBoss ? 'min-w-[162px] py-2' : 'w-[108px]'
                } ${
                  isAvailable
                    ? 'bg-[#172238] hover:scale-105 cursor-pointer shadow-[0_0_16px_rgba(245,183,0,0.34)]'
                    : isCleared
                      ? 'bg-[#0E2118]/92 cursor-default'
                      : 'bg-[#0D111C]/88 opacity-75 hover:opacity-100 cursor-pointer'
                }`}
              >
                <div
                  className="flex items-center gap-1"
                  style={{ color: isCleared ? '#4ADE80' : meta.color }}
                >
                  {isCleared ? <Check className="w-3.5 h-3.5" /> : meta.icon}
                  <span className="text-[9px] font-pixel font-bold tracking-wide">
                    {isCleared ? 'ĐÃ QUA' : meta.tag}
                  </span>
                </div>
                <div className="mt-0.5 text-[10px] font-pixel font-bold text-[#F8FAFC] truncate w-full text-center">
                  {node.label.replace('Tinh Anh: ', '').replace('BOSS: ', '')}
                </div>
                {isAvailable && (
                  <div className="text-[9px] font-pixel font-bold text-[#F5B700]">Vào →</div>
                )}
              </button>
            );
          })}
        </div>
      </main>

      {/* Bottom Sticky Thumb-Zone Tactical Intel & Quick Launch Dock */}
      <footer className="relative z-10 shrink-0 bg-[#111624]/98 border-t-2 border-[#2A3652] px-3 py-2.5">
        <div className="flex items-center gap-2.5">
          <div className="w-12 h-11 flex items-center justify-center bg-[#080B12] border-2 border-[#2D3A58] shrink-0">
            <PixelSpriteBadge
              matrix={bossSprite.frames[0]}
              altMatrix={bossSprite.frames[1]}
              palette={bossSprite.palette}
              width={44}
              height={36}
              scale={1.8}
            />
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-1">
              <span className="text-xs font-pixel font-bold text-[#F8FAFC] truncate">
                {inspectedNode.encounterId ? inspectedEncounter.name : inspectedNode.label}
              </span>
              <span
                className="text-[10px] font-mono-num font-bold shrink-0"
                style={{ color: inspectedEncounter.accentColor }}
              >
                HP {inspectedEncounter.maxHp}
              </span>
            </div>
            <div className="text-[10px] font-pixel font-bold text-[#F5B700] truncate">
              Sân: {inspectedEncounter.arenaBadge}
              {inspectedBlind.id !== 'none' && (
                <span style={{ color: inspectedBlind.color }}> · Nguyền: {inspectedBlind.name}</span>
              )}
            </div>
            <div className="text-[10px] text-[#94A3B8] truncate">
              {inspectedEncounter.arenaHint}
            </div>
          </div>

          {inspectedIsAvailable ? (
            <button
              type="button"
              onClick={() => triggerNodeAction(inspectedNode)}
              className="pixel-btn py-2.5 px-3 rounded-sm bg-[#F5A623] hover:bg-[#FFB73B] text-[#0E1118] text-xs font-pixel font-bold cursor-pointer shrink-0 whitespace-nowrap"
            >
              Vào →
            </button>
          ) : (
            <div className="px-2 py-1.5 rounded-sm bg-[#0B0F1A] border border-[#24304B] text-[10px] font-pixel text-[#64748B] shrink-0">
              {inspectedIsCleared ? 'Đã qua' : 'Khóa'}
            </div>
          )}
        </div>
      </footer>

      {/* Bottom Sheet: Current Build (Khung Pinball, Băng Bi, 4 Lõi, Cổ Vật) */}
      {buildSheetOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Bộ Build Hiện Tại"
          className="absolute inset-0 z-40 flex flex-col justify-end bg-[#05070C]/80"
          onClick={() => setBuildSheetOpen(false)}
        >
          <div
            className="bg-[#121827] border-t-2 border-[#22D3EE] p-4 space-y-3.5 max-h-[80%] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-2 border-b border-[#222C44]">
              <div>
                <h2 className="text-sm font-pixel font-bold text-[#F8FAFC]">
                  {heroSpec.name} · {activeFrame.name}
                </h2>
                <div className="text-[10px] font-mono-num text-[#94A3B8]">
                  Ô #{slotId} ({profileName}) ·{' '}
                  <span style={{ color: stakeSpec.badgeColor }}>{stakeSpec.name}</span> · Quặng Đỏ ◆{metaOre}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setBuildSheetOpen(false)}
                aria-label="Đóng bộ build"
                className="p-1.5 rounded-sm bg-[#1A2236] border border-[#2E3C5C] text-[#CBD5E1] cursor-pointer"
              >
                <ChevronDown className="w-4 h-4" />
              </button>
            </div>

            {/* Ball Loadout */}
            <div>
              <div className="text-[11px] font-pixel font-bold text-[#94A3B8] mb-1.5">
                Băng Bi ({run.ballLoadout.length}/{MAX_BALL_LOADOUT})
              </div>
              <div className="flex flex-wrap gap-1.5">
                {run.ballLoadout.map((bk, idx) => {
                  const spec = BALL_TYPE_SPECS[bk];
                  return (
                    <span
                      key={`${bk}-${idx}`}
                      className="px-2 py-0.5 rounded-sm bg-[#0C111D] border text-[11px] font-pixel font-bold"
                      style={{ borderColor: spec.stroke, color: spec.color }}
                    >
                      {spec.shortLabel}
                    </span>
                  );
                })}
              </div>
            </div>

            {/* 4 Mutation Cores */}
            <div>
              <div className="text-[11px] font-pixel font-bold text-[#94A3B8] mb-1.5">
                4 Lõi Đột Biến
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {MUTATION_CORES.map((core) => {
                  const lv = run.coreLevels[core.id] ?? 0;
                  const spr = CORE_SPRITE_ATLAS[core.id];
                  return (
                    <div
                      key={core.id}
                      className={`flex items-center gap-2 p-1.5 rounded-sm border ${
                        lv > 0
                          ? 'bg-[#161F33] border-[#334466]'
                          : 'bg-[#0C101A] border-[#1D2539]'
                      }`}
                    >
                      <PixelSpriteBadge
                        matrix={spr.frames[0]}
                        altMatrix={lv > 0 ? spr.frames[1] : undefined}
                        palette={spr.palette}
                        width={24}
                        height={24}
                        scale={1.8}
                        dimmed={lv === 0}
                      />
                      <div className="min-w-0">
                        <div className="text-[11px] font-pixel font-bold text-[#F8FAFC] truncate">
                          {core.name.replace('Lõi ', '')}
                        </div>
                        <div
                          className="text-[10px] font-mono-num"
                          style={{ color: lv > 0 ? core.accent : '#64748B' }}
                        >
                          {lv > 0 ? `Lv.${lv}/3` : 'Chưa cấy'}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Owned Relics */}
            <div>
              <div className="text-[11px] font-pixel font-bold text-[#94A3B8] mb-1.5">
                Cổ Vật ({run.ownedEquipment.length}/{FORGE_EQUIPMENT.length})
              </div>
              {run.ownedEquipment.length === 0 ? (
                <div className="text-xs text-[#64748B]">
                  Chưa có Cổ Vật. Ghé phòng Thương Nhân hoặc nhấn nút Xưởng để mua bằng Vàng.
                </div>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {run.ownedEquipment.map((eqId) => {
                    const spr = EQUIP_SPRITE_ATLAS[eqId];
                    const spec = FORGE_EQUIPMENT.find((e) => e.id === eqId)!;
                    return (
                      <div
                        key={eqId}
                        title={`${spec.name}: ${spec.effectShort}`}
                        className="flex items-center gap-1.5 px-2 py-1 bg-[#0B0F1A] border border-[#2D3B5B]"
                      >
                        <PixelSpriteBadge
                          matrix={spr.matrix}
                          palette={spr.palette}
                          width={20}
                          height={20}
                          scale={1.6}
                        />
                        <span className="text-[10px] font-pixel text-[#E2E8F0]">{spec.name}</span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Trại Lò Rèn Bottom Sheet (Forge Camp Node) */}
      {campNode && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Trại Lò Rèn Dã Chiến"
          className="absolute inset-0 z-50 flex flex-col justify-end bg-[#05070C]/85"
        >
          <div className="bg-[#141926] border-t-2 border-[#F97316] p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Flame className="w-5 h-5 text-[#F97316]" />
                <div>
                  <h2 className="text-base font-pixel font-bold text-[#F8FAFC]">{campNode.label}</h2>
                  <p className="text-[11px] text-[#94A3B8]">Chọn 1 nâng cấp trước khi đi tiếp:</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCampNode(null)}
                aria-label="Đóng"
                className="p-1.5 bg-[#1B2336] border border-[#2D3A58] text-[#94A3B8] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2">
              <button
                type="button"
                onClick={() => {
                  onResolveCampChoice(campNode.id, 'heal');
                  setCampNode(null);
                }}
                className="w-full flex items-center justify-between p-3 rounded-sm bg-[#101A16] hover:bg-[#162921] border-2 border-[#22C55E]/70 text-left cursor-pointer"
              >
                <div className="flex items-center gap-2.5">
                  <Heart className="w-4 h-4 text-[#4ADE80] shrink-0" />
                  <div>
                    <div className="text-xs font-pixel font-bold text-[#F8FAFC]">
                      Nghỉ Ngơi Bên Bếp Lửa
                    </div>
                    <div className="text-[11px] text-[#94A3B8]">
                      Hồi +{Math.round(run.playerMaxHp * 0.35)} HP &amp; +8 Giáp
                    </div>
                  </div>
                </div>
                <span className="text-xs font-pixel font-bold text-[#4ADE80]">Chọn</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onResolveCampChoice(campNode.id, 'upgrade_pegs');
                  setCampNode(null);
                }}
                className="w-full flex items-center justify-between p-3 rounded-sm bg-[#121A2A] hover:bg-[#19253D] border-2 border-[#22D3EE]/70 text-left cursor-pointer"
              >
                <div className="flex items-center gap-2.5">
                  <Hammer className="w-4 h-4 text-[#22D3EE] shrink-0" />
                  <div>
                    <div className="text-xs font-pixel font-bold text-[#F8FAFC]">
                      Tôi Luyện Chốt Trên Đe
                    </div>
                    <div className="text-[11px] text-[#94A3B8]">
                      Nâng +1 Sao miễn phí cho 2 Chốt trên bàn
                    </div>
                  </div>
                </div>
                <span className="text-xs font-pixel font-bold text-[#22D3EE]">Chọn</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onResolveCampChoice(campNode.id, 'forge_ball');
                  setCampNode(null);
                }}
                className="w-full flex items-center justify-between p-3 rounded-sm bg-[#1C1810] hover:bg-[#292214] border-2 border-[#F5B700]/70 text-left cursor-pointer"
              >
                <div className="flex items-center gap-2.5">
                  <Wrench className="w-4 h-4 text-[#F5B700] shrink-0" />
                  <div>
                    <div className="text-xs font-pixel font-bold text-[#F8FAFC]">
                      {run.ballLoadout.length < MAX_BALL_LOADOUT
                        ? 'Đúc Thêm +1 Bi Sắt'
                        : 'Đúc Quặng Thành +30 Vàng'}
                    </div>
                    <div className="text-[11px] text-[#94A3B8]">
                      {run.ballLoadout.length < MAX_BALL_LOADOUT
                        ? `Băng đạn ${run.ballLoadout.length} → ${run.ballLoadout.length + 1} bi/lượt`
                        : 'Băng bi đã đầy · nhận ngay +30 Vàng'}
                    </div>
                  </div>
                </div>
                <span className="text-xs font-pixel font-bold text-[#F5B700]">Chọn</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Sự Kiện Bí Ẩn Bottom Sheet (Mystery Event Node) */}
      {eventNode && (() => {
        const ev = getMysteryEvent(eventNode.eventId);
        return (
          <div
            role="dialog"
            aria-modal="true"
            aria-label={ev.title}
            className="absolute inset-0 z-50 flex flex-col justify-end bg-[#05070C]/85"
          >
            <div className="bg-[#141926] border-t-2 border-[#C084FC] p-4 space-y-3">
              <div className="flex items-start gap-3">
                <div className="w-12 h-12 flex items-center justify-center bg-[#090C12] border-2 border-[#3A4666] shrink-0">
                  <PixelSpriteBadge
                    matrix={NPC_PORTRAIT_BLACKSMITH.frames[0]}
                    altMatrix={NPC_PORTRAIT_BLACKSMITH.frames[1]}
                    palette={NPC_PORTRAIT_BLACKSMITH.palette}
                    width={40}
                    height={40}
                    scale={2.5}
                  />
                </div>
                <div>
                  <div className="text-[11px] font-pixel font-bold text-[#C084FC]">
                    {ev.speaker}
                  </div>
                  <h2 className="text-base font-pixel font-bold text-[#F8FAFC]">{ev.title}</h2>
                  <p className="mt-1 text-xs text-[#CBD5E1] leading-relaxed">{ev.narrative}</p>
                </div>
              </div>

              <div className="space-y-2 pt-2 border-t border-[#242F47]">
                {ev.choices.map((ch) => (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => {
                      onResolveEventChoice(eventNode.id, ch);
                      setEventNode(null);
                    }}
                    className="w-full p-3 rounded-sm bg-[#101521] hover:bg-[#192238] border-2 border-[#314063] hover:border-[#C084FC] text-left transition-colors cursor-pointer"
                  >
                    <div className="text-xs font-pixel font-bold text-[#F8FAFC]">{ch.label}</div>
                    <div className="mt-0.5 text-[11px] text-[#94A3B8]">{ch.outcomeHint}</div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        );
      })()}

      {/* Xưởng Khung Pinball & Trang Bị */}
      <ForgeWorkshopModal
        open={workshopOpen}
        initialTab={shopNode ? 'equipment' : 'frames'}
        gold={run.gold}
        activeFrameId={run.activeFrameId}
        unlockedFrames={unlockedFrames}
        ownedEquipment={run.ownedEquipment}
        notice={workshopNotice}
        onSelectFrame={(fid) => {
          onSelectFrame(fid);
          setWorkshopNotice(`Đã lắp ${getPinballFrameSpec(fid).name}!`);
        }}
        onUnlockFrame={(fid) => {
          onUnlockFrame(fid);
          setWorkshopNotice(`Đã mở khóa & lắp ${getPinballFrameSpec(fid).name}!`);
        }}
        onBuyEquipment={(eid) => {
          onBuyEquipment(eid);
          const spec = FORGE_EQUIPMENT.find((e) => e.id === eid);
          if (spec) setWorkshopNotice(`Đã trang bị ${spec.name}!`);
        }}
        onClose={() => {
          setWorkshopOpen(false);
          if (shopNode) {
            onCompleteShopNode(shopNode.id);
            setShopNode(null);
          }
        }}
      />
    </PortraitFrame>
  );
};
