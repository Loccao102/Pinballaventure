/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useState } from 'react';
import { ItemLevel } from './core/combatEngine';
import {
  attemptPurchaseEquipment,
  EquipmentId,
  PINBALL_FRAMES,
  PinballFrameId,
  remapPegsToFrame,
} from './core/pinballExpansion';
import { MAX_BALL_LOADOUT } from './core/pinballLogic';
import { GameId, platformKit } from './core/platformKit';
import {
  computeEncounterOreReward,
  HeroClassId,
  MetaUpgradeId,
  StakeLevel,
} from './core/combatDepth';
import {
  ActiveRunSave,
  advanceRunToNextFloor,
  buyMetaUpgradeInSlot,
  deleteSaveSlot,
  DungeonMapNode,
  finishRunInSlot,
  loadAllSaveSlots,
  MysteryEventChoice,
  ROGUELIKE_ENCOUNTERS,
  saveActiveRunInSlot,
  SaveSlotId,
  SaveSlotRecord,
  scaleEncounterForStake,
  startNewRunInSlot,
  unlockHeroInSlot,
} from './core/roguelikeRun';
import { TitleHub } from './components/TitleHub';
import { SaveSlotScreen } from './components/SaveSlotScreen';
import { DungeonMapScreen } from './components/DungeonMapScreen';
import { PrototypeVaultModal } from './components/PrototypeVaultModal';
import { UnityCoreModal } from './components/UnityCoreModal';
import { PixelArtPackModal } from './components/PixelArtPackModal';
import { StoryChronicleModal } from './components/StoryChronicleModal';
import { ElementalBounceGame } from './games/ElementalBounceGame';
import { BackpackPinballGame } from './games/BackpackPinballGame';
import { CircuitBackpackGame } from './games/CircuitBackpackGame';

type AppScreen = 'title' | 'saves' | 'map' | 'combat' | 'prototype';

function parseInitialQuery(): { autostart: boolean; game: GameId } {
  if (typeof window === 'undefined') {
    return { autostart: false, game: 'pinball_boss' };
  }
  const params = new URLSearchParams(window.location.search);
  const autostart = params.get('autostart') === '1';
  const g = params.get('game');
  const game: GameId =
    g === '2' || g === 'backpack_pinball'
      ? 'backpack_pinball'
      : g === '3' || g === 'circuit_defense'
        ? 'circuit_defense'
        : 'pinball_boss';
  return { autostart, game };
}

export default function App() {
  const initial = parseInitialQuery();
  const [screen, setScreen] = useState<AppScreen>(initial.autostart ? 'prototype' : 'title');
  const [prototypeGame, setPrototypeGame] = useState<GameId>(initial.game);
  const [saveSlots, setSaveSlots] = useState<Record<SaveSlotId, SaveSlotRecord>>(() =>
    loadAllSaveSlots()
  );
  const [activeSlotId, setActiveSlotId] = useState<SaveSlotId | null>(null);
  const [activeNode, setActiveNode] = useState<DungeonMapNode | null>(null);

  const [muted, setMuted] = useState<boolean>(() => platformKit.isMuted());
  const [coreModalOpen, setCoreModalOpen] = useState(false);
  const [artPackOpen, setArtPackOpen] = useState(false);
  const [storyOpen, setStoryOpen] = useState(false);
  const [vaultOpen, setVaultOpen] = useState(false);

  // Thông báo firstFrameReady + gameReady cho YouTube Playables SDK ngay khi mount
  useEffect(() => {
    platformKit.signalGameReady();
    const unsub = platformKit.subscribe(() => {
      setMuted(platformKit.isMuted());
    });
    return unsub;
  }, []);

  // Đồng bộ body[data-state] chuẩn Game Shell
  useEffect(() => {
    if (screen === 'title' || screen === 'saves') {
      document.body.dataset.state = 'title';
    } else if (screen === 'map') {
      document.body.dataset.state = 'playing';
    }
  }, [screen]);

  const refreshSlots = useCallback(() => {
    setSaveSlots(loadAllSaveSlots());
  }, []);

  const handleToggleMute = useCallback(() => {
    platformKit.toggleMute();
  }, []);

  const handleOpenSaveSlots = useCallback(() => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    refreshSlots();
    setScreen('saves');
  }, [refreshSlots]);

  const handleContinueSlot = useCallback((slotId: SaveSlotId) => {
    const latest = loadAllSaveSlots();
    setSaveSlots(latest);
    if (!latest[slotId].activeRun) return;
    setActiveSlotId(slotId);
    setActiveNode(null);
    setScreen('map');
  }, []);

  const handleStartNewRunInSlot = useCallback(
    (
      slotId: SaveSlotId,
      profileName: string,
      startingFrame: PinballFrameId,
      heroId: HeroClassId,
      stakeLevel: StakeLevel
    ) => {
      startNewRunInSlot(slotId, profileName, startingFrame, heroId, stakeLevel);
      setSaveSlots(loadAllSaveSlots());
      setActiveSlotId(slotId);
      setActiveNode(null);
      setScreen('map');
    },
    []
  );

  const handleBuyMetaUpgrade = useCallback((slotId: SaveSlotId, upgradeId: MetaUpgradeId) => {
    buyMetaUpgradeInSlot(slotId, upgradeId);
    setSaveSlots(loadAllSaveSlots());
  }, []);

  const handleUnlockHero = useCallback((slotId: SaveSlotId, heroId: HeroClassId) => {
    unlockHeroInSlot(slotId, heroId);
    setSaveSlots(loadAllSaveSlots());
  }, []);

  const handleDeleteSlot = useCallback((slotId: SaveSlotId) => {
    deleteSaveSlot(slotId);
    setSaveSlots(loadAllSaveSlots());
    setActiveSlotId((prev) => (prev === slotId ? null : prev));
  }, []);

  const commitRunPatch = useCallback(
    (
      updater: (run: ActiveRunSave, slot: SaveSlotRecord) => {
        run: ActiveRunSave;
        unlockedFrames?: PinballFrameId[];
      }
    ) => {
      if (!activeSlotId) return;
      const latest = loadAllSaveSlots();
      const slot = latest[activeSlotId];
      if (!slot || !slot.activeRun) return;
      const res = updater(slot.activeRun, slot);
      saveActiveRunInSlot(activeSlotId, res.run, res.unlockedFrames);
      setSaveSlots(loadAllSaveSlots());
    },
    [activeSlotId]
  );

  const handleResolveCampChoice = useCallback(
    (nodeId: string, choice: 'heal' | 'upgrade_pegs' | 'forge_ball') => {
      commitRunPatch((run) => {
        const next: ActiveRunSave = {
          ...run,
          clearedNodeIds: run.clearedNodeIds.includes(nodeId)
            ? run.clearedNodeIds
            : [...run.clearedNodeIds, nodeId],
          pegs: run.pegs.map((p) => ({ ...p })),
          ballLoadout: [...run.ballLoadout],
        };
        if (choice === 'heal') {
          next.playerHp = Math.min(
            next.playerMaxHp,
            next.playerHp + Math.round(next.playerMaxHp * 0.35)
          );
          next.playerShield = Math.min(99, next.playerShield + 8);
        } else if (choice === 'upgrade_pegs') {
          const candidates = next.pegs.filter((p) => p.level < 3);
          for (let i = 0; i < 2 && i < candidates.length; i++) {
            const pick = candidates[(i * 7 + next.clearedNodeIds.length * 3) % candidates.length];
            pick.level = Math.min(3, pick.level + 1) as ItemLevel;
          }
        } else if (choice === 'forge_ball') {
          if (next.ballLoadout.length < MAX_BALL_LOADOUT) {
            next.ballLoadout.push('basic');
          } else {
            next.gold += 30;
          }
        }
        return { run: next };
      });
    },
    [commitRunPatch]
  );

  const handleResolveEventChoice = useCallback(
    (nodeId: string, choice: MysteryEventChoice) => {
      commitRunPatch((run) => {
        const next: ActiveRunSave = {
          ...run,
          clearedNodeIds: run.clearedNodeIds.includes(nodeId)
            ? run.clearedNodeIds
            : [...run.clearedNodeIds, nodeId],
          pegs: run.pegs.map((p) => ({ ...p })),
        };
        if (choice.effectKind === 'heal_safe') {
          next.playerHp = Math.min(next.playerMaxHp, next.playerHp + 28);
        } else if (choice.effectKind === 'trade_hp_for_gold') {
          next.playerHp = Math.max(1, next.playerHp - 12);
          next.gold += 48;
        } else if (choice.effectKind === 'upgrade_random_pegs') {
          next.playerHp = Math.max(1, next.playerHp - 10);
          const candidates = next.pegs.filter((p) => p.level < 3);
          for (let i = 0; i < 3 && i < candidates.length; i++) {
            const pick = candidates[(i * 5 + next.clearedNodeIds.length) % candidates.length];
            pick.level = Math.min(3, pick.level + 1) as ItemLevel;
          }
        } else if (choice.effectKind === 'gain_shield_and_gold') {
          next.gold += 28;
          next.playerShield = Math.min(99, next.playerShield + 10);
        }
        return { run: next };
      });
    },
    [commitRunPatch]
  );

  const handleCompleteShopNode = useCallback(
    (nodeId: string) => {
      commitRunPatch((run) => ({
        run: {
          ...run,
          clearedNodeIds: run.clearedNodeIds.includes(nodeId)
            ? run.clearedNodeIds
            : [...run.clearedNodeIds, nodeId],
        },
      }));
    },
    [commitRunPatch]
  );

  const handleMapSelectFrame = useCallback(
    (frameId: PinballFrameId) => {
      commitRunPatch((run) => {
        const remapped = remapPegsToFrame(
          run.pegs.map((p) => ({ ...p, x: 0, y: 0 })),
          frameId
        ).map(({ id, element, level, bonus }) => ({ id, element, level, bonus }));
        platformKit.setSelectedFrame(frameId);
        return {
          run: {
            ...run,
            activeFrameId: frameId,
            pegs: remapped,
          },
        };
      });
    },
    [commitRunPatch]
  );

  const handleMapUnlockFrame = useCallback(
    (frameId: PinballFrameId) => {
      const spec = PINBALL_FRAMES.find((f) => f.id === frameId);
      if (!spec) return;
      commitRunPatch((run, slot) => {
        if (run.gold < spec.cost) return { run };
        platformKit.unlockFrame(frameId);
        const remapped = remapPegsToFrame(
          run.pegs.map((p) => ({ ...p, x: 0, y: 0 })),
          frameId
        ).map(({ id, element, level, bonus }) => ({ id, element, level, bonus }));
        return {
          run: {
            ...run,
            gold: run.gold - spec.cost,
            activeFrameId: frameId,
            pegs: remapped,
          },
          unlockedFrames: [...slot.unlockedFrames, frameId],
        };
      });
    },
    [commitRunPatch]
  );

  const handleMapBuyEquipment = useCallback(
    (equipId: EquipmentId) => {
      commitRunPatch((run) => {
        const res = attemptPurchaseEquipment(
          run.gold,
          run.ownedEquipment,
          equipId,
          run.playerHp,
          run.playerMaxHp
        );
        if (!res.ok) return { run };
        return {
          run: {
            ...run,
            gold: res.nextGold,
            ownedEquipment: res.nextOwned,
            playerHp: res.nextHp,
            playerMaxHp: res.nextMaxHp,
            playerShield:
              equipId === 'dragon_scale'
                ? Math.min(99, run.playerShield + 14)
                : run.playerShield,
          },
        };
      });
    },
    [commitRunPatch]
  );

  const handleLaunchPrototype = useCallback((gameId: GameId) => {
    setVaultOpen(false);
    setPrototypeGame(gameId);
    setScreen('prototype');
    document.body.dataset.state = 'playing';
  }, []);

  const handleExitToTitle = useCallback(() => {
    refreshSlots();
    setActiveNode(null);
    setScreen('title');
    document.body.dataset.state = 'title';
  }, [refreshSlots]);

  const currentSlot = activeSlotId ? saveSlots[activeSlotId] : null;
  const highestFloorOverall = Math.max(
    1,
    saveSlots[1].highestFloor,
    saveSlots[2].highestFloor,
    saveSlots[3].highestFloor
  );

  // 1. Màn hình Menu Chính (Real Indie Roguelike Title Screen)
  if (screen === 'title') {
    return (
      <>
        <TitleHub
          saveSlots={saveSlots}
          muted={muted}
          onOpenSaveSlots={handleOpenSaveSlots}
          onOpenArtPack={() => setArtPackOpen(true)}
          onOpenStory={() => setStoryOpen(true)}
          onOpenPrototypeVault={() => setVaultOpen(true)}
          onToggleMute={handleToggleMute}
        />
        <PrototypeVaultModal
          open={vaultOpen}
          onLaunchPrototype={handleLaunchPrototype}
          onOpenUnityBlueprint={() => setCoreModalOpen(true)}
          onClose={() => setVaultOpen(false)}
        />
        <UnityCoreModal open={coreModalOpen} onClose={() => setCoreModalOpen(false)} />
        <PixelArtPackModal
          open={artPackOpen}
          onClose={() => setArtPackOpen(false)}
          onPlayGame1={handleOpenSaveSlots}
        />
        <StoryChronicleModal
          open={storyOpen}
          currentWave={highestFloorOverall * 3 - 2}
          highestUnlockedWave={Math.max(1, highestFloorOverall * 3)}
          onClose={() => setStoryOpen(false)}
        />
      </>
    );
  }

  // 2. Màn hình Chọn 3 Ô Lưu Trữ (Save File Manager + Lò Tinh Luyện Vĩnh Viễn)
  if (screen === 'saves') {
    return (
      <SaveSlotScreen
        slots={saveSlots}
        onContinueSlot={handleContinueSlot}
        onStartNewRunInSlot={handleStartNewRunInSlot}
        onBuyMetaUpgrade={handleBuyMetaUpgrade}
        onUnlockHero={handleUnlockHero}
        onDeleteSlot={handleDeleteSlot}
        onBackToTitle={handleExitToTitle}
      />
    );
  }

  // 3. Màn hình Bản Đồ Phân Nhánh 3 Tầng Hầm Lò
  if (screen === 'map' && currentSlot && currentSlot.activeRun) {
    return (
      <>
        <DungeonMapScreen
          slotId={currentSlot.slotId}
          profileName={currentSlot.profileName}
          metaOre={currentSlot.metaOre}
          previousClears={currentSlot.clears}
          run={currentSlot.activeRun}
          unlockedFrames={currentSlot.unlockedFrames}
          onEnterCombatNode={(node) => {
            setActiveNode(node);
            setScreen('combat');
          }}
          onResolveCampChoice={handleResolveCampChoice}
          onResolveEventChoice={handleResolveEventChoice}
          onCompleteShopNode={handleCompleteShopNode}
          onSelectFrame={handleMapSelectFrame}
          onUnlockFrame={handleMapUnlockFrame}
          onBuyEquipment={handleMapBuyEquipment}
          onOpenStory={() => setStoryOpen(true)}
          onSaveAndExit={() => {
            refreshSlots();
            setScreen('saves');
          }}
        />
        <StoryChronicleModal
          open={storyOpen}
          currentWave={currentSlot.activeRun.floor * 3 - 2}
          highestUnlockedWave={Math.max(1, currentSlot.highestFloor * 3)}
          onClose={() => setStoryOpen(false)}
        />
      </>
    );
  }

  // 4. Màn hình Trận Đấu Pinball Roguelike (gắn liền Ô Lưu + Bậc Balatro + Cơ Chế Sân + Flippers)
  if (screen === 'combat' && currentSlot && currentSlot.activeRun && activeNode?.encounterId) {
    const rawEncounter = ROGUELIKE_ENCOUNTERS[activeNode.encounterId];
    const encounter = scaleEncounterForStake(
      rawEncounter,
      currentSlot.activeRun.stakeLevel,
      currentSlot.clears
    );
    return (
      <>
        <ElementalBounceGame
          key={`${currentSlot.slotId}-${activeNode.id}`}
          muted={muted}
          onToggleMute={handleToggleMute}
          onExitToHub={() => setScreen('map')}
          onSwitchGame={handleLaunchPrototype}
          onOpenArtPack={() => setArtPackOpen(true)}
          roguelikeContext={{
            run: currentSlot.activeRun,
            encounter,
            nodeId: activeNode.id,
            unlockedFrames: currentSlot.unlockedFrames,
            metaUpgrades: currentSlot.metaUpgrades,
            onEncounterComplete: (updatedRun, nextFrames, isFinalVictory) => {
              const oreAward = computeEncounterOreReward(
                encounter.tier,
                currentSlot.activeRun!.stakeLevel
              );
              if (isFinalVictory) {
                finishRunInSlot(currentSlot.slotId, updatedRun.score, 3, true);
                refreshSlots();
                return;
              }
              const cleared = updatedRun.clearedNodeIds.includes(activeNode.id)
                ? updatedRun.clearedNodeIds
                : [...updatedRun.clearedNodeIds, activeNode.id];
              const withCleared: ActiveRunSave = {
                ...updatedRun,
                clearedNodeIds: cleared,
                encountersCleared: updatedRun.encountersCleared + 1,
              };
              const nextRun =
                activeNode.kind === 'boss' ? advanceRunToNextFloor(withCleared) : withCleared;
              saveActiveRunInSlot(currentSlot.slotId, nextRun, nextFrames, oreAward);
              refreshSlots();
              setActiveNode(null);
              setScreen('map');
            },
            onRunDefeat: (finalScore, floorReached) => {
              finishRunInSlot(currentSlot.slotId, finalScore, floorReached, false);
              refreshSlots();
            },
            onReturnToMap: (updatedRun, nextFrames) => {
              saveActiveRunInSlot(currentSlot.slotId, updatedRun, nextFrames);
              refreshSlots();
              setActiveNode(null);
              setScreen('map');
            },
          }}
        />
        <PixelArtPackModal open={artPackOpen} onClose={() => setArtPackOpen(false)} />
      </>
    );
  }

  // 5. Chế độ Prototype / Quick-Play (?autostart=1 hoặc từ Kho Prototype)
  if (prototypeGame === 'backpack_pinball') {
    return (
      <BackpackPinballGame
        key="backpack_pinball"
        muted={muted}
        onToggleMute={handleToggleMute}
        onExitToHub={handleExitToTitle}
        onSwitchGame={handleLaunchPrototype}
      />
    );
  }

  if (prototypeGame === 'circuit_defense') {
    return (
      <CircuitBackpackGame
        key="circuit_defense"
        muted={muted}
        onToggleMute={handleToggleMute}
        onExitToHub={handleExitToTitle}
        onSwitchGame={handleLaunchPrototype}
      />
    );
  }

  return (
    <>
      <ElementalBounceGame
        key="pinball_boss_quick"
        muted={muted}
        onToggleMute={handleToggleMute}
        onExitToHub={handleExitToTitle}
        onSwitchGame={handleLaunchPrototype}
        onOpenArtPack={() => setArtPackOpen(true)}
      />
      <PixelArtPackModal open={artPackOpen} onClose={() => setArtPackOpen(false)} />
    </>
  );
}
