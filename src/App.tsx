import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActionDock, SelectedActionMode } from './components/ActionDock';
import { Act1HubScreen } from './components/Act1HubScreen';
import { CameraControlsBox } from './components/CameraControlsBox';
import { CombatLogDrawer } from './components/CombatLogDrawer';
import { CombatSpeed, CombatSpeedControlsBox } from './components/CombatSpeedControlsBox';
import { CustomizeOverlay } from './components/CustomizeOverlay';
import { DeploymentScreen } from './components/DeploymentScreen';
import { DiceRollPopup } from './components/DiceRollPopup';
import { GameOverModal } from './components/GameOverModal';
import { InitiativeBar } from './components/InitiativeBar';
import { RecruitDraftScreen } from './components/RecruitDraftScreen';
import { RoadEventModal } from './components/RoadEventModal';
import { RunRewardModal } from './components/RunRewardModal';
import { SetupOverlay } from './components/SetupOverlay';
import { TacticalTooltip } from './components/TacticalTooltip';
import { TowerFloorSummaryModal } from './components/TowerFloorSummaryModal';
import { TowerHubScreen } from './components/TowerHubScreen';
import { VillageModal } from './components/VillageModal';
import { decideNextAiStep } from './game/aiController';
import {
  AI_PERSONAS,
  AiPersonaId,
  getDefaultPersonaForUnit,
  personaSupportsTargetAlly,
} from './game/aiPersonas';
import { audioEngine } from './game/audioEngine';
import { CONSUMABLE_ORDER, countConsumablesInBackpack } from './game/backpack';
import { getRoadEventById } from './game/campaignData';
import {
  ActionResolution,
  buildUnitDraftsFromSlotLists,
  canLiberateAdjacentRescueCaptive,
  createCombatMatch,
  createInitialStats,
  endUnitTurn,
  executeConsumableInCombat,
  executeLiberateRescueCaptive,
  executeMove,
  executeSkill,
  filterReachableTilesForTaunt,
  generateBalancedRandomMatchDrafts,
  getActiveTaunter,
  getActiveUnit,
  getAvailableMoveTiles,
  getEffectiveSkillRange,
  getSkillPreview,
  retreatFromContractCombat,
} from './game/combatEngine';
import {
  generateAct1ArenaGrid,
  generateProceduralMap,
  getGridDimensions,
  rollProceduralRoomDimensions,
  validateRoomDimensions,
} from './game/mapGenerator';
import {
  archivePartyLootAsLegacy,
  awardGloryShardsToMeta,
  getRelicSanctuaryBonuses,
  loadMetaProgress,
  moveLegacyItemToSpiritualChest,
  removePendingLegacyItem,
  upgradeVillageBuilding,
} from './game/metaProgression';
import {
  getArchetypeDisplayName,
  getUnitSkillById,
  getUnitSkillsForCombatUnit,
} from './game/monsters';
import {
  computeReachableTiles,
  evaluateLineOfSightAndCover,
  gridDistance,
  isTileOccupiedByUnit,
  reconstructPath,
} from './game/pathfinding';
import { PROFESSION_DEFINITIONS, resolveProfessionId } from './game/professions';
import {
  getMonsterSpriteKey,
} from './game/spriteCatalog';
import { getBgmTrackForArenaBiome } from './game/soundCatalog';
import { spriteManager, useSpriteStore } from './game/spriteStore';
import {
  abortMiniActBetweenStages,
  buildAct1MissionContext,
  buildMiniActCombatContext,
  advanceToAct1Payon,
  buildSideContractCombatContext,
  buyMarketOfferInRun,
  claimLegacyItemIntoRun,
  collectPartyItemsForLegacy,
  completeAct1Node4Outpost,
  createNewAct1RunState,
  depositRunItemToSpiritualChest,
  dismissDistrictEventResult,
  dispatchHeroOnWorkContract,
  enterDistrictStage,
  equipItemInRun,
  finalizeAct1CombatVictory,
  finalizeCampaignCombatDefeat,
  finalizeCampaignCombatOutcome,
  finishStageMarketNode,
  finishStageRestNode,
  imbueItemInBlacksmith,
  investAttributePointInRun,
  investSkillPointInRun,
  loadSavedRun,
  performCampShortRest,
  performCampTraining,
  prepareCampaignNodeCombatRun,
  recruitOutpostHeroInRun,
  refineItemInBlacksmith,
  resetMarketOffersInRun,
  resolveAct1Node2Bifurcation,
  resolveDistrictEventChoice,
  resolveRoadEventChoice,
  respecHeroInRun,
  retireAdventurersWithSpiritualChest,
  rewindRunToActCheckpoint,
  saveRunState,
  selectRunReward,
  sellItemInBlacksmith,
  setHeroAutoPersonaInRun,
  startAct1MarchFromBase,
  toggleDeployHeroInRun,
  transferBackpackEntryBetweenHeroes,
  useConsumableFromBackpackOutsideCombat,
  usePotionFromBackpackOutsideCombat,
  usePotionOutsideCombat,
  useSkillManualInRun,
  withdrawSpiritualChestItemIntoRun,
} from './game/runManager';
import {
  CAMPAIGN_RECRUIT_CONTRACT_POINTS,
  generateInitialRecruitPool,
  RECRUIT_STARTING_GOLD,
  RecruitCandidate,
} from './game/recruitDraft';
import {
  buildTowerCombatContext,
  buyTowerMarketOffer,
  createNewTowerState,
  dismissTowerFloorSummary,
  equipItemInTower,
  finalizeTowerCombatDefeat,
  finalizeTowerCombatVictory,
  finishTowerPause,
  healAtTowerPause,
  imbueItemInTower,
  investAttributePointInTower,
  investSkillPointInTower,
  loadSavedTower,
  loadTowerRecord,
  refineItemInTower,
  resetTowerMarketOffers,
  respecHeroInTower,
  saveTowerState,
  sellItemInTowerBlacksmith,
  setHeroAutoPersonaInTower,
  toggleDeployHeroInTower,
  transferBackpackEntryInTower,
  useConsumableOutsideCombatInTower,
  usePotionOutsideCombatInTower,
  useSkillManualInTower,
} from './game/towerManager';
import {
  ArenaBiome,
  ArenaDensitySelection,
  AssistMode,
  AttributeKey,
  BgmTrackId,
  CombatLogEntry,
  CombatUnit,
  ConsumableId,
  DicePopupEvent,
  DistrictId,
  ElementType,
  EquipmentSlotKey,
  GameState,
  GridCoord,
  MainHandId,
  MapDimensions,
  MapSize,
  MapSizePreset,
  MatchStats,
  MetaProgressState,
  RunState,
  SkillExecutionOptions,
  SkillPreview,
  SoundEventType,
  SpawnMode,
  TileData,
  TowerRecord,
  TowerState,
  UnitClassId,
  UnitCustomizationDraft,
  VillageBuildingId,
  VisualEvent,
  WeatherType,
} from './game/types';
import {
  ProjectedUnitPos,
  TacticalSceneManager,
} from './three/TacticalSceneManager';

interface FloatingTextItem {
  id: string;
  x: number;
  z: number;
  text: string;
  subtext?: string;
  color: string;
  isCrit?: boolean;
  stackIndex?: number;
}

const DEFAULT_BLUE_SLOTS: UnitClassId[] = ['combatant', 'combatant', 'combatant'];
const DEFAULT_RED_SLOTS: UnitClassId[] = ['combatant', 'combatant', 'combatant'];
const DEFAULT_ADD_CYCLE: UnitClassId[] = [
  'combatant',
  'combatant',
  'campos_prontera',
  'esgotos_catacumbas',
  'floresta_pantano',
  'deserto_savana',
];

function makeInitialSeed(): number {
  return Math.floor(10000 + Math.random() * 90000);
}

function resolveArenaDimensions(
  preset: MapSizePreset,
  entityCount: number,
  seed: number,
): MapDimensions {
  if (preset === 'procedural') {
    return rollProceduralRoomDimensions(entityCount, seed);
  }
  return validateRoomDimensions(preset, preset, entityCount);
}

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<TacticalSceneManager | null>(null);

  const [mapSizePreset, setMapSizePreset] = useState<MapSizePreset>('procedural');
  const [arenaBiome, setArenaBiome] = useState<ArenaBiome>('default');
  const [arenaDensity, setArenaDensity] = useState<ArenaDensitySelection>('random');
  const [arenaSpawnMode, setArenaSpawnMode] = useState<'standard' | 'scattered'>('standard');
  const [mapSeed, setMapSeed] = useState<number>(makeInitialSeed);
  const [weather, setWeather] = useState<WeatherType>('clear');
  const [blueSlots, setBlueSlots] = useState<UnitClassId[]>(DEFAULT_BLUE_SLOTS);
  const [redSlots, setRedSlots] = useState<UnitClassId[]>(DEFAULT_RED_SLOTS);
  const [customDrafts, setCustomDrafts] = useState<UnitCustomizationDraft[]>([]);
  const [muted, setMuted] = useState<boolean>(false);
  const [cameraLocked, setCameraLocked] = useState<boolean>(true);
  const {
    arenaRenderMode,
    spriteSmoothing,
    version: spriteVersion,
  } = useSpriteStore();

  const [metaProgress, setMetaProgress] = useState<MetaProgressState>(() =>
    loadMetaProgress(),
  );
  const [runState, setRunState] = useState<RunState | null>(() => loadSavedRun());
  const [inRunMatch, setInRunMatch] = useState<boolean>(false);
  const [towerState, setTowerState] = useState<TowerState | null>(() => loadSavedTower());
  const [towerRecord, setTowerRecord] = useState<TowerRecord>(() => loadTowerRecord());
  const [inTowerMatch, setInTowerMatch] = useState<boolean>(false);
  const [lastTowerCombatStats, setLastTowerCombatStats] = useState<MatchStats | null>(null);
  const [deploymentDistrict, setDeploymentDistrict] = useState<DistrictId | null>(null);
  const [deploymentSeed, setDeploymentSeed] = useState<number>(makeInitialSeed);
  const [recruitDraftSession, setRecruitDraftSession] = useState<{
    mode: 'act1' | 'tower';
    seed: number;
    candidates: RecruitCandidate[];
  } | null>(null);

  const [previewGrid, setPreviewGrid] = useState<TileData[][]>(() => {
    const dims = resolveArenaDimensions(
      'procedural',
      DEFAULT_BLUE_SLOTS.length + DEFAULT_RED_SLOTS.length,
      mapSeed,
    );
    return generateProceduralMap(dims, mapSeed, 'random');
  });

  const mapDimensions = useMemo(() => getGridDimensions(previewGrid), [previewGrid]);
  const [mapSize, setMapSize] = useState<MapSize>(() =>
    Math.max(previewGrid.length, previewGrid[0]?.length ?? 9),
  );

  const [gameState, setGameState] = useState<GameState>(() => {
    const initDims = getGridDimensions(previewGrid);
    return {
      phase: 'setup',
      mapSize: Math.max(initDims.width, initDims.height),
      mapWidth: initDims.width,
      mapHeight: initDims.height,
      mapSeed,
      weather: 'clear',
      grid: previewGrid,
      units: [],
      initiativeOrder: [],
      activeTurnIndex: 0,
      round: 1,
      winner: null,
      logs: [],
      stats: createInitialStats(),
    };
  });

  const [selectedAction, setSelectedAction] = useState<SelectedActionMode>(null);
  const [selectedElement, setSelectedElement] = useState<'Fogo' | 'Água' | 'Vento' | 'Terra'>('Fogo');
  const [selectedAssistMode, setSelectedAssistMode] = useState<AssistMode>('flee');
  const [hoveredCoord, setHoveredCoord] = useState<GridCoord | null>(null);
  const [pinnedUnitId, setPinnedUnitId] = useState<string | null>(null);
  const [isAnimating, setIsAnimating] = useState<boolean>(false);
  const [exhibitionAiVsAi, setExhibitionAiVsAi] = useState<boolean>(false);
  const [unitAutoPersonas, setUnitAutoPersonas] = useState<Record<string, AiPersonaId>>({});
  const [unitAutoPersonaTargets, setUnitAutoPersonaTargets] = useState<Record<string, string>>({});
  const [combatPaused, setCombatPaused] = useState<boolean>(false);
  const [combatSpeed, setCombatSpeed] = useState<CombatSpeed>(() => {
    try {
      const saved = window.localStorage.getItem('tactical_combat_speed');
      if (saved === '2') return 2;
      if (saved === '4') return 4;
    } catch {
      // Ignore storage access failures
    }
    return 1;
  });
  const [autoMenuOpen, setAutoMenuOpen] = useState<boolean>(false);
  const [tooltipAutoMenuOpen, setTooltipAutoMenuOpen] = useState<boolean>(false);
  const [showLog, setShowLog] = useState<boolean>(true);
  const [projectedPositions, setProjectedPositions] = useState<
    Record<string, ProjectedUnitPos>
  >({});
  const [floatingTexts, setFloatingTexts] = useState<FloatingTextItem[]>([]);
  const [activeDicePopup, setActiveDicePopup] = useState<{
    event: DicePopupEvent;
    durationMs: number;
    rollLockMs?: number;
  } | null>(null);
  const scheduledTasksRef = useRef<Array<{ id: number; remainingMs: number; fn: () => void }>>([]);
  const nextTaskIdRef = useRef<number>(1);
  const lastSpawnModeRef = useRef<SpawnMode>('standard');
  const lastDraftsRef = useRef<UnitCustomizationDraft[]>([]);
  const lastWeatherRef = useRef<WeatherType>('clear');
  const lastBiomeRef = useRef<ArenaBiome>('default');
  const processedRunEndRef = useRef<boolean>(false);
  const [contractFailureReason, setContractFailureReason] = useState<string | null>(null);

  const inCampaignOrTower = inRunMatch || inTowerMatch;
  const hasAliveBossInCombat = useMemo(
    () =>
      gameState.phase === 'combat' &&
      gameState.units.some((u) => u.alive && u.team === 'red' && u.isBoss),
    [gameState.phase, gameState.units],
  );

  useEffect(() => {
    let desiredTrack: BgmTrackId = 'bgm_menu';
    if (gameState.phase === 'village') {
      desiredTrack = 'bgm_village';
    } else if (gameState.phase === 'act1_hub' || gameState.phase === 'deployment') {
      desiredTrack = 'bgm_camp';
    } else if (gameState.phase === 'tower_hub' || gameState.phase === 'tower_setup') {
      desiredTrack = 'bgm_tower_hub';
    } else if (gameState.phase === 'gameover') {
      desiredTrack = gameState.winner === 'blue' ? 'bgm_victory_theme' : 'bgm_defeat_theme';
    } else if (gameState.phase === 'combat') {
      desiredTrack = hasAliveBossInCombat
        ? 'bgm_boss'
        : getBgmTrackForArenaBiome(gameState.biome ?? arenaBiome);
    } else {
      desiredTrack = 'bgm_menu';
    }
    audioEngine.setActiveBgmTrack(desiredTrack);
  }, [gameState.phase, gameState.winner, gameState.biome, arenaBiome, hasAliveBossInCombat]);

  const availableRunGold = Math.max(
    0,
    (inTowerMatch ? (towerState?.gold ?? 0) : (runState?.gold ?? 0)) -
      (gameState.stats.goldSpentInCombat ?? 0),
  );
  const availableRunPotions = inTowerMatch
    ? (towerState?.potions ?? 0)
    : inRunMatch
      ? (runState?.potions ?? 0)
      : 0;
  const skillExecOptions = useMemo<SkillExecutionOptions>(
    () => ({
      chosenElement: selectedElement,
      assistMode: selectedAssistMode,
      inRunMode: inCampaignOrTower,
      runGold: availableRunGold,
      availablePotions: availableRunPotions,
    }),
    [selectedElement, selectedAssistMode, inCampaignOrTower, availableRunGold, availableRunPotions],
  );

  // Refs for stable event callbacks inside Three.js manager
  const gameStateRef = useRef(gameState);
  gameStateRef.current = gameState;
  const selectedActionRef = useRef(selectedAction);
  selectedActionRef.current = selectedAction;
  const isAnimatingRef = useRef(isAnimating);
  isAnimatingRef.current = isAnimating;
  const exhibitionAiVsAiRef = useRef(exhibitionAiVsAi);
  exhibitionAiVsAiRef.current = exhibitionAiVsAi;
  const unitAutoPersonasRef = useRef(unitAutoPersonas);
  unitAutoPersonasRef.current = unitAutoPersonas;
  const unitAutoPersonaTargetsRef = useRef(unitAutoPersonaTargets);
  unitAutoPersonaTargetsRef.current = unitAutoPersonaTargets;
  const combatPausedRef = useRef(combatPaused);
  combatPausedRef.current = combatPaused;
  const combatSpeedRef = useRef<CombatSpeed>(combatSpeed);
  combatSpeedRef.current = combatSpeed;
  const autoMenuOpenRef = useRef(autoMenuOpen);
  autoMenuOpenRef.current = autoMenuOpen;
  const tooltipAutoMenuOpenRef = useRef(tooltipAutoMenuOpen);
  tooltipAutoMenuOpenRef.current = tooltipAutoMenuOpen;
  const effectiveAiPaused = combatPaused || autoMenuOpen || tooltipAutoMenuOpen;
  const skillExecOptionsRef = useRef(skillExecOptions);
  skillExecOptionsRef.current = skillExecOptions;
  const inRunMatchRef = useRef(inRunMatch);
  inRunMatchRef.current = inRunMatch;
  const inTowerMatchRef = useRef(inTowerMatch);
  inTowerMatchRef.current = inTowerMatch;
  const inCampaignOrTowerRef = useRef(inCampaignOrTower);
  inCampaignOrTowerRef.current = inCampaignOrTower;
  const runStateRef = useRef(runState);
  runStateRef.current = runState;
  const towerStateRef = useRef(towerState);
  towerStateRef.current = towerState;

  const activeUnit = useMemo(() => getActiveUnit(gameState), [gameState]);
  const isActiveUnitAutonomousNpc = Boolean(activeUnit?.isEscortNpc);
  const activeUnitAutoPersona: AiPersonaId | undefined =
    activeUnit && activeUnit.team === 'blue' && !activeUnit.isEscortNpc
      ? unitAutoPersonas[activeUnit.id]
      : undefined;
  const isActiveUnitAuto = Boolean(activeUnitAutoPersona) || isActiveUnitAutonomousNpc;

  const getUnitAutoPersona = (u?: CombatUnit): AiPersonaId | undefined =>
    u && u.team === 'blue' && !u.isEscortNpc
      ? unitAutoPersonasRef.current[u.id]
      : undefined;

  const clearScheduledTimeouts = useCallback(() => {
    scheduledTasksRef.current = [];
  }, []);

  const scheduleTimeout = useCallback((fn: () => void, ms: number) => {
    const id = nextTaskIdRef.current++;
    scheduledTasksRef.current.push({
      id,
      remainingMs: Math.max(0, ms),
      fn,
    });
    return id;
  }, []);

  // Simulation-clock scheduler for dice popups, combat choreography, and floating texts (scales live with 1x/2x/4x and freezes cleanly on Pause)
  useEffect(() => {
    let rafId = 0;
    let lastNow = performance.now();

    const tick = (now: number) => {
      const rawDtMs = Math.min(Math.max(0, now - lastNow), 50);
      lastNow = now;

      if (scheduledTasksRef.current.length > 0 && !combatPausedRef.current) {
        const simDtMs = rawDtMs * combatSpeedRef.current;
        const ready: Array<() => void> = [];
        const remaining: Array<{ id: number; remainingMs: number; fn: () => void }> = [];

        for (const task of scheduledTasksRef.current) {
          task.remainingMs -= simDtMs;
          if (task.remainingMs <= 0) {
            ready.push(task.fn);
          } else {
            remaining.push(task);
          }
        }

        scheduledTasksRef.current = remaining;
        for (const fn of ready) {
          fn();
        }
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  const spawnFloatingTexts = useCallback(
    (visuals: VisualEvent[]) => {
      const floatVisuals = visuals.filter((v) => v.type === 'floating_text' && v.text);
      if (floatVisuals.length === 0) return;

      const byDelay = new Map<number, VisualEvent[]>();
      for (const v of floatVisuals) {
        const d = Math.max(0, v.delayMs ?? 0);
        const list = byDelay.get(d);
        if (list) list.push(v);
        else byDelay.set(d, [v]);
      }

      const sortedDelays = [...byDelay.keys()].sort((a, b) => a - b);
      const tileBatchCount = new Map<string, number>();

      for (const delay of sortedDelays) {
        const group = byDelay.get(delay) ?? [];
        const batchItems: FloatingTextItem[] = group.map((v) => {
          const tileKey = `${v.to.x},${v.to.z}`;
          const stackIndex = tileBatchCount.get(tileKey) ?? 0;
          tileBatchCount.set(tileKey, stackIndex + 1);
          return {
            id: v.id,
            x: v.to.x,
            z: v.to.z,
            text: v.text!,
            subtext: v.subtext,
            color: v.color,
            isCrit: v.isCrit,
            stackIndex,
          };
        });

        const emitBatch = () => {
          setFloatingTexts((prev) => [...prev, ...batchItems]);
          scheduleTimeout(() => {
            const ids = new Set(batchItems.map((t) => t.id));
            setFloatingTexts((prev) => prev.filter((item) => !ids.has(item.id)));
          }, 4300);
        };

        if (delay > 0) {
          scheduleTimeout(emitBatch, delay);
        } else {
          emitBatch();
        }
      }
    },
    [scheduleTimeout],
  );

  const applyResolution = useCallback(
    (res: ActionResolution, onDone?: () => void) => {
      const mgr = sceneRef.current;
      if (!mgr) {
        setGameState(res.state);
        res.sounds.forEach((s) => audioEngine.play(s));
        onDone?.();
        return;
      }

      const runResolutionFeedback = () => {
        // 2. Paced dice popup + projectile/slash + hit/dodge reaction choreography
        if (res.dicePopups.length > 0) {
          setIsAnimating(true);
          mgr.setAimLine(null);

          const launchTypes = new Set(['projectile', 'slash', 'heal_ring', 'buff_ring']);
          const launchVisuals = res.visuals.filter((v) => launchTypes.has(v.type));
          const impactVisuals = res.visuals.filter((v) => !launchTypes.has(v.type));

        const launchSoundSet = new Set<SoundEventType>([
          'bow',
          'gunshot',
          'magic',
          'sword',
          'shield_bash',
          'heal',
          'buff',
          'skill_fire',
          'skill_water_ice',
          'skill_wind',
          'skill_earth',
          'skill_holy',
          'skill_shadow_poison',
          'skill_bow_barrage',
          'skill_heavy_melee',
          'summon',
          'dash_teleport',
          'debuff_apply',
          'reload_weapon',
          'reaction_trigger',
          'use_potion',
        ]);
        const endSoundSet = new Set<SoundEventType>(['victory', 'defeat']);

        const launchSounds = res.sounds.filter((s) => launchSoundSet.has(s));
        const endSounds = res.sounds.filter((s) => endSoundSet.has(s));
        const impactSounds = res.sounds.filter(
          (s) => !launchSoundSet.has(s) && !endSoundSet.has(s) && s !== 'dice',
        );

        const rollLockMs = 650;
        const popupDuration = 3150; // 650ms roll + 2500ms result on screen (-500ms snappier pacing)
        const projVisual = launchVisuals.find((v) => v.type === 'projectile');
        const hasDodge = impactVisuals.some(
          (v) => v.type === 'hit_reaction' && v.isHit === false,
        );
        const hasHitReaction = impactVisuals.some(
          (v) => v.type === 'hit_reaction' && v.isHit !== false,
        );
        // Projectile contacts at 450ms (bullet), 720ms (dart), 800ms (arrow), or 960ms (magic); melee is 0ms
        const flightMs = projVisual
          ? projVisual.style === 'bullet'
            ? 450
            : projVisual.style === 'dart'
              ? 720
              : projVisual.style === 'arrow'
                ? 800
                : 960
          : 0;
        const prevDeadCount = gameStateRef.current.units.filter((u) => !u.alive).length;
        const nextDeadCount = res.state.units.filter((u) => !u.alive).length;
        const anyUnitDied = nextDeadCount > prevDeadCount;
        const reactionTail = Math.max(
          hasDodge ? 2150 : hasHitReaction ? 1310 : 750,
          anyUnitDied ? 1050 : 0,
        );

        const maxVisualDelayMs = res.visuals.reduce(
          (maxD, v) => Math.max(maxD, v.delayMs ?? 0),
          0,
        );
        const dispatchStaggeredVisuals = (
          events: VisualEvent[],
          baseDelay: number,
          repeatSound?: SoundEventType,
        ) => {
          const byDelay = new Map<number, VisualEvent[]>();
          for (const ev of events) {
            const d = Math.max(0, ev.delayMs ?? 0);
            const bucket = byDelay.get(d);
            if (bucket) bucket.push(ev);
            else byDelay.set(d, [ev]);
          }
          for (const [d, bucket] of byDelay.entries()) {
            scheduleTimeout(() => {
              if (d > 0 && repeatSound) {
                audioEngine.play(repeatSound);
              }
              mgr.playVisualEvents(bucket);
            }, baseDelay + d);
          }
        };

        if (res.dicePopups[0].kind !== 'save') {
          // 1. Show primary inverted dodge / roll popup first
          setActiveDicePopup({
            event: res.dicePopups[0],
            durationMs: popupDuration,
            rollLockMs,
          });
          audioEngine.play('dice');

          // 2. Close popup cleanly, THEN launch attack animation(s) so nothing is hidden
          scheduleTimeout(() => {
            setActiveDicePopup(null);
          }, popupDuration);

          const attackStartDelay = popupDuration + 80;
          scheduleTimeout(() => {
            launchSounds.forEach((s) => audioEngine.play(s));
          }, attackStartDelay);
          if (launchVisuals.length > 0) {
            dispatchStaggeredVisuals(launchVisuals, attackStartDelay, launchSounds[0]);
          }

          // 3. Impact reaction, immediate HP drop & death fade-out start upon contact
          const impactDelay = attackStartDelay + flightMs;
          scheduleTimeout(() => {
            impactSounds.forEach((s) => audioEngine.play(s));
            const immediateState =
              res.state.phase === 'gameover'
                ? { ...res.state, phase: 'combat' as const }
                : res.state;
            setGameState(immediateState);
            mgr.syncObstacles(res.state.grid);
            mgr.syncUnits(res.state.units, getActiveUnit(res.state)?.id);
            mgr.syncContractObjects(res.state.contractRuntime, res.state.units);
            if (impactVisuals.length > 0) {
              spawnFloatingTexts(impactVisuals);
            }
          }, impactDelay);
          if (impactVisuals.length > 0) {
            dispatchStaggeredVisuals(
              impactVisuals.filter((v) => v.type !== 'floating_text'),
              impactDelay,
              impactSounds[0],
            );
          }

          // 4. Any secondary popups (e.g. multi-hit 2nd arrow, AoE extra targets, or barrel save) appear after impact
          let secondaryEnd = 0;
          if (res.dicePopups.length > 1) {
            const secondaryStart = impactDelay + maxVisualDelayMs + 250;
            for (let i = 1; i < res.dicePopups.length; i++) {
              const popup = res.dicePopups[i];
              const offset = secondaryStart + (i - 1) * popupDuration;
              scheduleTimeout(() => {
                setActiveDicePopup({
                  event: popup,
                  durationMs: popupDuration,
                  rollLockMs,
                });
                audioEngine.play('dice');
              }, offset);
            }
            secondaryEnd =
              secondaryStart + (res.dicePopups.length - 1) * popupDuration;
            scheduleTimeout(() => {
              setActiveDicePopup(null);
            }, secondaryEnd);
          }

          // 5. Commit final state (reveals gameover modal after 1s death fade-out)
          const totalDuration = Math.max(
            impactDelay + maxVisualDelayMs + reactionTail,
            secondaryEnd + 60,
          );
          scheduleTimeout(() => {
            setActiveDicePopup(null);
            setGameState(res.state);
            mgr.syncObstacles(res.state.grid);
            mgr.syncUnits(res.state.units, getActiveUnit(res.state)?.id);
            mgr.syncContractObjects(res.state.contractRuntime, res.state.units);
            endSounds.forEach((s) => audioEngine.play(s));
            setIsAnimating(false);
            onDone?.();
          }, totalDuration);
          return;
        } else {
          // Direct explosive barrel shot (save popups only): show saves -> close -> launch shot -> explode
          for (let i = 0; i < res.dicePopups.length; i++) {
            const popup = res.dicePopups[i];
            scheduleTimeout(() => {
              setActiveDicePopup({
                event: popup,
                durationMs: popupDuration,
                rollLockMs,
              });
              audioEngine.play('dice');
            }, i * popupDuration);
          }

          const popupsEnd = res.dicePopups.length * popupDuration;
          scheduleTimeout(() => {
            setActiveDicePopup(null);
          }, popupsEnd);

          const attackStartDelay = popupsEnd + 80;
          scheduleTimeout(() => {
            launchSounds.forEach((s) => audioEngine.play(s));
            if (launchVisuals.length > 0) {
              mgr.playVisualEvents(launchVisuals);
            }
          }, attackStartDelay);

          const impactDelay = attackStartDelay + flightMs;
          scheduleTimeout(() => {
            impactSounds.forEach((s) => audioEngine.play(s));
            const immediateState =
              res.state.phase === 'gameover'
                ? { ...res.state, phase: 'combat' as const }
                : res.state;
            setGameState(immediateState);
            mgr.syncObstacles(res.state.grid);
            mgr.syncUnits(res.state.units, getActiveUnit(res.state)?.id);
            if (impactVisuals.length > 0) {
              mgr.playVisualEvents(impactVisuals);
              spawnFloatingTexts(impactVisuals);
            }
          }, impactDelay);

          const totalDuration = impactDelay + reactionTail;
          scheduleTimeout(() => {
            setActiveDicePopup(null);
            setGameState(res.state);
            mgr.syncObstacles(res.state.grid);
            mgr.syncUnits(res.state.units, getActiveUnit(res.state)?.id);
            mgr.syncContractObjects(res.state.contractRuntime, res.state.units);
            endSounds.forEach((s) => audioEngine.play(s));
            setIsAnimating(false);
            onDone?.();
          }, totalDuration);
          return;
        }
      }

      // 3. Instant / status / end-turn actions (no dice roll)
      setGameState(res.state);
      res.sounds.forEach((s) => audioEngine.play(s));
      mgr.setAimLine(null);
      mgr.syncObstacles(res.state.grid);
      mgr.syncUnits(res.state.units, getActiveUnit(res.state)?.id);
      mgr.syncContractObjects(res.state.contractRuntime, res.state.units);

      if (res.visuals.length > 0) {
        mgr.playVisualEvents(res.visuals);
        spawnFloatingTexts(res.visuals);
        setIsAnimating(true);
        scheduleTimeout(() => {
          setIsAnimating(false);
          onDone?.();
        }, 1450);
        return;
      }

      onDone?.();
      };

      // 1. Movement path animation (always walks mover to destination/interception tile BEFORE Reaction shots & death sync)
      if (res.movePath && res.movePath.length > 0) {
        const moverId =
          res.movedUnitId ??
          getActiveUnit(res.state)?.id ??
          getActiveUnit(gameStateRef.current)?.id;
        if (moverId) {
          setIsAnimating(true);
          mgr.setAimLine(null);
          mgr.animateUnitMove(
            moverId,
            res.movePath,
            () => audioEngine.play('footstep'),
            () => {
              if (res.dicePopups.length > 0) {
                runResolutionFeedback();
                return;
              }
              setGameState(res.state);
              mgr.syncObstacles(res.state.grid);
              mgr.syncUnits(res.state.units, getActiveUnit(res.state)?.id);
              mgr.syncContractObjects(res.state.contractRuntime, res.state.units);
              if (res.visuals.length > 0) {
                mgr.playVisualEvents(res.visuals);
                spawnFloatingTexts(res.visuals);
              }
              setIsAnimating(false);
              onDone?.();
            },
          );
          return;
        }
      }

      runResolutionFeedback();
    },
    [scheduleTimeout, spawnFloatingTexts],
  );

  // Finalize Act 1 Run Mode combat end (Victory or Defeat) + Glory Shards award
  useEffect(() => {
    if (
      gameState.phase === 'gameover' &&
      gameState.winner &&
      inRunMatch &&
      runState &&
      !processedRunEndRef.current
    ) {
      processedRunEndRef.current = true;
      if (gameState.winner === 'blue' && runState.active) {
        const blueUnits = gameState.units.filter((u) => u.team === 'blue');
        const nextRun = runState.campaignMode
          ? finalizeCampaignCombatOutcome(
              runState,
              metaProgress,
              blueUnits,
              gameState.stats,
              gameState.contractRuntime,
            )
          : finalizeAct1CombatVictory(
              runState,
              metaProgress,
              blueUnits,
              gameState.stats,
            );
        if (nextRun.completedRun && !nextRun.act1Stats.gloryClaimed) {
          const nextMeta = awardGloryShardsToMeta(
            metaProgress,
            nextRun.act1Stats,
            true,
          );
          setMetaProgress(nextMeta);
          const claimedRun: RunState = {
            ...nextRun,
            act1Stats: { ...nextRun.act1Stats, gloryClaimed: true },
          };
          saveRunState(claimedRun);
          setRunState(claimedRun);
        } else {
          setRunState(nextRun);
          if (nextRun.campaignMode && !nextRun.awaitingReward && !nextRun.completedRun) {
            setGameState((prev) => ({
              ...prev,
              phase: 'act1_hub',
              units: [],
              winner: null,
            }));
          }
        }
      } else if (gameState.winner === 'red' && runState.active) {
        const blueUnits = gameState.units.filter((u) => u.team === 'blue');
        const cr = gameState.contractRuntime;
        let reason: string | undefined;
        if (cr?.retreated) {
          reason = 'O esquadrão recuou antes de concluir o objetivo do contrato.';
        } else if (cr?.kind === 'rescue') {
          reason = 'O batedor não sobreviveu ao resgate.';
        } else if (cr?.kind === 'escort') {
          reason = 'Todos os emissários caíram durante a escolta.';
        } else if (cr?.kind === 'defense') {
          reason = 'Todas as caixas de suprimentos foram destruídas.';
        } else if (cr?.kind === 'sabotage') {
          reason = 'Tempo esgotado antes de concluir a sabotagem.';
        } else if (cr?.kind === 'extraction') {
          reason = 'Todas as cargas de suprimentos foram perdidas.';
        }

        const defeatRes = finalizeCampaignCombatDefeat(
          runState,
          metaProgress,
          blueUnits,
          gameState.stats,
          cr,
          reason,
        );

        if (!defeatRes.isTpk) {
          setContractFailureReason(
            reason ?? 'O esquadrão foi derrotado em combate, mas restam heróis vivos na companhia.',
          );
          setRunState(defeatRes.run);
        } else {
          setContractFailureReason(null);
          if (!defeatRes.run.act1Stats.gloryClaimed) {
            const nextMeta = awardGloryShardsToMeta(
              metaProgress,
              defeatRes.run.act1Stats,
              false,
            );
            setMetaProgress(nextMeta);
            const claimedRun: RunState = {
              ...defeatRes.run,
              act1Stats: { ...defeatRes.run.act1Stats, gloryClaimed: true },
            };
            saveRunState(claimedRun);
            setRunState(claimedRun);
          } else {
            setRunState(defeatRes.run);
          }
        }
      }
    }
  }, [
    gameState.phase,
    gameState.winner,
    gameState.units,
    gameState.stats,
    gameState.contractRuntime,
    inRunMatch,
    runState,
    metaProgress,
  ]);

  // Finalize Endless Tower combat end (Victory or Defeat)
  useEffect(() => {
    if (
      gameState.phase === 'gameover' &&
      gameState.winner &&
      inTowerMatch &&
      towerState &&
      towerState.active &&
      !processedRunEndRef.current
    ) {
      processedRunEndRef.current = true;
      setLastTowerCombatStats(gameState.stats);
      const blueUnits = gameState.units.filter((u) => u.team === 'blue');
      if (gameState.winner === 'blue') {
        const nextTower = finalizeTowerCombatVictory(
          towerState,
          blueUnits,
          gameState.stats,
        );
        setTowerState(nextTower);
        setTowerRecord(loadTowerRecord());
      } else {
        const nextTower = finalizeTowerCombatDefeat(towerState, blueUnits);
        setTowerState(nextTower);
        setTowerRecord(loadTowerRecord());
      }
    }
  }, [
    gameState.phase,
    gameState.winner,
    gameState.units,
    gameState.stats,
    inTowerMatch,
    towerState,
  ]);

  // Reachable tiles for active blue unit
  const reachableMap = useMemo(() => {
    if (
      gameState.phase !== 'combat' ||
      isActiveUnitAuto ||
      !activeUnit ||
      activeUnit.team !== 'blue'
    ) {
      return new Map<string, { cost: number; parent: string | null }>();
    }
    const availMove = getAvailableMoveTiles(activeUnit);
    if (availMove <= 0) {
      return new Map<string, { cost: number; parent: string | null }>();
    }
    const rawReach = computeReachableTiles(
      gameState.grid,
      gameState.mapSize,
      gameState.units,
      activeUnit,
      availMove,
      gameState.weather,
    );
    return filterReachableTilesForTaunt(gameState, activeUnit, rawReach);
  }, [gameState, activeUnit, isActiveUnitAuto]);

  const handleTileClick = useCallback(
    (coord: GridCoord, clickedUnitId?: string | null) => {
      const st = gameStateRef.current;
      if (st.phase !== 'combat') return;

      const clickedUnit =
        (clickedUnitId
          ? st.units.find((u) => u.id === clickedUnitId && u.alive)
          : undefined) ?? isTileOccupiedByUnit(coord.x, coord.z, st.units);
      const targetCoord: GridCoord = clickedUnit
        ? { x: clickedUnit.x, z: clickedUnit.z }
        : coord;

      if (!isAnimatingRef.current) {
        const curUnit = getActiveUnit(st);
        const act = selectedActionRef.current;

        if (curUnit && curUnit.team === 'blue' && !getUnitAutoPersona(curUnit)) {
          // 1. If a skill is selected and target is valid, execute it
          if (act?.type === 'skill') {
            const skill = getUnitSkillById(curUnit, act.skillId, inCampaignOrTowerRef.current);
            if (skill) {
              const prev = getSkillPreview(
                st,
                curUnit,
                skill,
                targetCoord.x,
                targetCoord.z,
                skillExecOptionsRef.current,
              );
              if (prev.valid) {
                const res = executeSkill(
                  st,
                  curUnit.id,
                  skill.id,
                  targetCoord.x,
                  targetCoord.z,
                  skillExecOptionsRef.current,
                );
                setSelectedAction(null);
                if (combatPausedRef.current) setCombatPaused(false);
                applyResolution(res);
                return;
              }
            }
          }

          // 1b. If a consumable targeting mode is selected (self or adjacent ally)
          if (act?.type === 'consumable' && inCampaignOrTowerRef.current) {
            const targetUnit = clickedUnit;
            if (
              targetUnit &&
              targetUnit.alive &&
              targetUnit.team === 'blue' &&
              gridDistance(curUnit, targetUnit) <= 1
            ) {
              if (inTowerMatchRef.current && towerStateRef.current) {
                const curTower = towerStateRef.current;
                const towerCountForItem = (it: ConsumableId): number => {
                  if (it === 'potion') return curTower.potions;
                  if (it === 'greater_potion') return curTower.greaterPotions ?? 0;
                  if (it === 'mana_herb') return curTower.manaHerbs ?? 0;
                  if (it === 'antidote') return curTower.antidotes;
                  if (it === 'elemental_oil') return curTower.elementalOils ?? 0;
                  return curTower.wardScrolls ?? 0;
                };
                const hasStock = curUnit.backpack
                  ? countConsumablesInBackpack(curUnit.backpack, act.item) > 0
                  : towerCountForItem(act.item) > 0;
                if (hasStock) {
                  const res = executeConsumableInCombat(
                    st,
                    curUnit.id,
                    act.item,
                    targetUnit.id,
                    act.chosenElement,
                  );
                  if (res.state !== st) {
                    const nextTower: TowerState = {
                      ...curTower,
                      potions:
                        act.item === 'potion'
                          ? Math.max(0, curTower.potions - 1)
                          : curTower.potions,
                      greaterPotions:
                        act.item === 'greater_potion'
                          ? Math.max(0, (curTower.greaterPotions ?? 0) - 1)
                          : curTower.greaterPotions,
                      manaHerbs:
                        act.item === 'mana_herb'
                          ? Math.max(0, (curTower.manaHerbs ?? 0) - 1)
                          : curTower.manaHerbs,
                      antidotes:
                        act.item === 'antidote'
                          ? Math.max(0, curTower.antidotes - 1)
                          : curTower.antidotes,
                      elementalOils:
                        act.item === 'elemental_oil'
                          ? Math.max(0, (curTower.elementalOils ?? 0) - 1)
                          : curTower.elementalOils,
                      wardScrolls:
                        act.item === 'ward_scroll'
                          ? Math.max(0, (curTower.wardScrolls ?? 0) - 1)
                          : curTower.wardScrolls,
                    };
                    saveTowerState(nextTower);
                    setTowerState(nextTower);
                    setSelectedAction(null);
                    if (combatPausedRef.current) setCombatPaused(false);
                    applyResolution(res);
                    return;
                  }
                }
              } else if (inRunMatchRef.current && runStateRef.current) {
                const curRun = runStateRef.current;
                const runCountForItem = (it: ConsumableId): number => {
                  if (it === 'potion') return curRun.potions;
                  if (it === 'greater_potion') return curRun.greaterPotions ?? 0;
                  if (it === 'mana_herb') return curRun.manaHerbs ?? 0;
                  if (it === 'antidote') return curRun.antidotes;
                  if (it === 'elemental_oil') return curRun.elementalOils ?? 0;
                  return curRun.wardScrolls ?? 0;
                };
                const hasStock =
                  curRun.campaignMode && curUnit.backpack
                    ? countConsumablesInBackpack(curUnit.backpack, act.item) > 0
                    : runCountForItem(act.item) > 0;
                if (hasStock) {
                  const res = executeConsumableInCombat(
                    st,
                    curUnit.id,
                    act.item,
                    targetUnit.id,
                    act.chosenElement,
                  );
                  if (res.state !== st) {
                    const nextRun: RunState = {
                      ...curRun,
                      potions:
                        act.item === 'potion'
                          ? Math.max(0, curRun.potions - 1)
                          : curRun.potions,
                      greaterPotions:
                        act.item === 'greater_potion'
                          ? Math.max(0, (curRun.greaterPotions ?? 0) - 1)
                          : curRun.greaterPotions,
                      manaHerbs:
                        act.item === 'mana_herb'
                          ? Math.max(0, (curRun.manaHerbs ?? 0) - 1)
                          : curRun.manaHerbs,
                      antidotes:
                        act.item === 'antidote'
                          ? Math.max(0, curRun.antidotes - 1)
                          : curRun.antidotes,
                      elementalOils:
                        act.item === 'elemental_oil'
                          ? Math.max(0, (curRun.elementalOils ?? 0) - 1)
                          : curRun.elementalOils,
                      wardScrolls:
                        act.item === 'ward_scroll'
                          ? Math.max(0, (curRun.wardScrolls ?? 0) - 1)
                          : curRun.wardScrolls,
                    };
                    saveRunState(nextRun);
                    setRunState(nextRun);
                    setSelectedAction(null);
                    if (combatPausedRef.current) setCombatPaused(false);
                    applyResolution(res);
                    return;
                  }
                }
              }
            }
          }

          // 2. If in move mode (or no skill selected and clicked a reachable floor tile)
          const availMove = getAvailableMoveTiles(curUnit);
          if (!clickedUnit && availMove > 0 && (!act || act.type === 'move')) {
            const rawReach = computeReachableTiles(
              st.grid,
              st.mapSize,
              st.units,
              curUnit,
              availMove,
              st.weather,
            );
            const reach = filterReachableTilesForTaunt(st, curUnit, rawReach);
            if (reach.has(`${coord.x},${coord.z}`)) {
              const res = executeMove(st, curUnit.id, coord.x, coord.z);
              const movedUnit = getActiveUnit(res.state);
              const nextAvail = movedUnit ? getAvailableMoveTiles(movedUnit) : 0;
              setSelectedAction(nextAvail > 0 ? { type: 'move' } : null);
              if (combatPausedRef.current) setCombatPaused(false);
              applyResolution(res);
              return;
            }
          }
        }
      }

      // 3. Anytime token selection: clicking a unit token pins its status & AI controls (even during enemy turns or animations)
      if (clickedUnit && clickedUnit.alive) {
        setPinnedUnitId(clickedUnit.id);
        audioEngine.play('select');
      } else if (!isAnimatingRef.current) {
        setPinnedUnitId(null);
      }
    },
    [applyResolution],
  );

  // Initialize Three.js Scene once
  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const mgr = new TacticalSceneManager(mount, {
      onTileHover: (coord) => setHoveredCoord(coord),
      onTileClick: handleTileClick,
      onProjectUnits: (positions) => {
        setProjectedPositions((prev) => {
          const prevKeys = Object.keys(prev);
          if (prevKeys.length === positions.length) {
            let same = true;
            for (const p of positions) {
              const existing = prev[p.id];
              if (
                !existing ||
                existing.screenX !== p.screenX ||
                existing.screenY !== p.screenY
              ) {
                same = false;
                break;
              }
            }
            if (same) return prev;
          }
          const map: Record<string, ProjectedUnitPos> = {};
          for (const p of positions) map[p.id] = p;
          return map;
        });
      },
    });
    sceneRef.current = mgr;
    mgr.setWeather(weather);
    mgr.syncBoard(previewGrid, mapSize, true);

    return () => {
      clearScheduledTimeouts();
      mgr.dispose();
      sceneRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync setup/customize preview board & weather
  useEffect(() => {
    if (
      (gameState.phase !== 'setup' &&
        gameState.phase !== 'customize' &&
        gameState.phase !== 'tower_setup') ||
      !sceneRef.current
    ) {
      return;
    }
    sceneRef.current.setSetupOrbit(true);
    sceneRef.current.setWeather(weather);
    sceneRef.current.syncUnits([], undefined, false);
    sceneRef.current.syncContractObjects(null, []);
    sceneRef.current.syncBoard(previewGrid, mapSize, true, arenaBiome);
  }, [gameState.phase, previewGrid, mapSize, weather, arenaBiome]);

  // Compute grid highlights & path preview during combat
  useEffect(() => {
    const mgr = sceneRef.current;
    if (!mgr) return;

    if (
      gameState.phase !== 'combat' ||
      isActiveUnitAuto ||
      !activeUnit ||
      activeUnit.team !== 'blue' ||
      isAnimating
    ) {
      mgr.setHighlights({
        moveTiles: new Set(),
        attackTiles: new Set(),
        healTiles: new Set(),
        blastTiles: new Set(),
        hoveredTile: hoveredCoord,
        pathPreview: [],
      });
      mgr.setAimLine(null);
      return;
    }

    const moveTiles = new Set<string>();
    const attackTiles = new Set<string>();
    const healTiles = new Set<string>();
    const blastTiles = new Set<string>();
    let pathPreview: GridCoord[] = [];
    let aimLineStatus: { from: GridCoord; to: GridCoord; status: 'clear' | 'half' | 'blocked' } | null =
      null;

    if (selectedAction?.type === 'consumable') {
      for (const u of gameState.units) {
        if (!u.alive || u.team !== 'blue') continue;
        if (gridDistance(activeUnit, u) > 1) continue;
        if (selectedAction.item === 'potion' && u.hp >= u.maxHp) continue;
        healTiles.add(`${u.x},${u.z}`);
      }
    } else if (selectedAction?.type === 'skill') {
      const skill = getUnitSkillById(activeUnit, selectedAction.skillId, inCampaignOrTower);
      if (skill) {
        for (let z = 0; z < gameState.mapHeight; z++) {
          for (let x = 0; x < gameState.mapWidth; x++) {
            const p = getSkillPreview(gameState, activeUnit, skill, x, z, skillExecOptions);
            if (p.valid) {
              const key = `${x},${z}`;
              if (
                skill.targetType === 'ally' ||
                skill.targetType === 'self' ||
                skill.targetType === 'self_or_ally' ||
                skill.targetType === 'area_3x3_ally' ||
                skill.targetType === 'tile_barrier'
              ) {
                healTiles.add(key);
              } else if (skill.targetType === 'dash_tile') {
                moveTiles.add(key);
              } else if (skill.targetType === 'enemy_or_ally') {
                const occ = isTileOccupiedByUnit(x, z, gameState.units);
                if (occ && occ.alive && occ.team === activeUnit.team) {
                  healTiles.add(key);
                } else {
                  attackTiles.add(key);
                }
              } else {
                attackTiles.add(key);
              }
            }
          }
        }

        // 3D Aim Line / Line-of-Sight ray when hovering over a target tile
        const effectiveRange = getEffectiveSkillRange(activeUnit, skill);
        if (
          hoveredCoord &&
          skill.targetType !== 'self' &&
          skill.targetType !== 'area_3x3_self' &&
          !(hoveredCoord.x === activeUnit.x && hoveredCoord.z === activeUnit.z)
        ) {
          const dist = gridDistance(activeUnit, hoveredCoord);
          const los = evaluateLineOfSightAndCover(
            gameState.grid,
            gameState.mapSize,
            gameState.units,
            activeUnit.x,
            activeUnit.z,
            hoveredCoord.x,
            hoveredCoord.z,
          );
          let status: 'clear' | 'half' | 'blocked' = 'clear';
          if (skill.parabolicIgnoreObstacles) {
            status = dist > effectiveRange ? 'blocked' : 'clear';
          } else if (!los.hasLoS || dist > effectiveRange) {
            status = 'blocked';
          } else if (
            los.cover === 'half' &&
            !skill.ignoresHalfCover &&
            skill.targetType !== 'ally' &&
            skill.targetType !== 'self_or_ally' &&
            skill.targetType !== 'area_3x3_ally' &&
            skill.targetType !== 'tile_barrier' &&
            skill.targetType !== 'dash_tile'
          ) {
            status = 'half';
          }
          aimLineStatus = {
            from: { x: activeUnit.x, z: activeUnit.z },
            to: hoveredCoord,
            status,
          };
        }

        // Show AoE / cleave / pillar / explosive barrel preview
        if (skill.targetType === 'area_3x3_self') {
          const selfPreview = getSkillPreview(
            gameState,
            activeUnit,
            skill,
            activeUnit.x,
            activeUnit.z,
            skillExecOptions,
          );
          if (selfPreview.valid && selfPreview.aoeTiles) {
            for (const c of selfPreview.aoeTiles) {
              blastTiles.add(`${c.x},${c.z}`);
            }
          }
        } else if (hoveredCoord) {
          const hoverPrev = getSkillPreview(
            gameState,
            activeUnit,
            skill,
            hoveredCoord.x,
            hoveredCoord.z,
            skillExecOptions,
          );
          if (hoverPrev.valid && hoverPrev.aoeTiles) {
            for (const c of hoverPrev.aoeTiles) {
              blastTiles.add(`${c.x},${c.z}`);
            }
          }

          const ht = gameState.grid[hoveredCoord.z]?.[hoveredCoord.x];
          if (
            ht &&
            ht.obstacle === 'explosive_barrel' &&
            !ht.destroyed &&
            attackTiles.has(`${hoveredCoord.x},${hoveredCoord.z}`)
          ) {
            for (let dz = -1; dz <= 1; dz++) {
              for (let dx = -1; dx <= 1; dx++) {
                const bx = hoveredCoord.x + dx;
                const bz = hoveredCoord.z + dz;
                if (
                  bx >= 0 &&
                  bx < gameState.mapWidth &&
                  bz >= 0 &&
                  bz < gameState.mapHeight
                ) {
                  blastTiles.add(`${bx},${bz}`);
                }
              }
            }
          }
        }
      }
    } else if (getAvailableMoveTiles(activeUnit) > 0) {
      for (const k of reachableMap.keys()) {
        moveTiles.add(k);
      }
      if (hoveredCoord && reachableMap.has(`${hoveredCoord.x},${hoveredCoord.z}`)) {
        const path = reconstructPath(
          reachableMap,
          { x: activeUnit.x, z: activeUnit.z },
          hoveredCoord,
        );
        if (path.length > 0) {
          pathPreview = [{ x: activeUnit.x, z: activeUnit.z }, ...path];
        }
      }
    }

    mgr.setHighlights({
      moveTiles,
      attackTiles,
      healTiles,
      blastTiles,
      hoveredTile: hoveredCoord,
      pathPreview,
    });
    mgr.setAimLine(aimLineStatus);
  }, [
    gameState,
    activeUnit,
    selectedAction,
    hoveredCoord,
    reachableMap,
    isAnimating,
    isActiveUnitAuto,
    skillExecOptions,
    inCampaignOrTower,
  ]);

  // Sync camera follow lock state into Three.js scene manager
  useEffect(() => {
    sceneRef.current?.setCameraFollowLocked(cameraLocked);
  }, [cameraLocked]);

  // Sync combat playback speed (1x/2x/4x) and pause state into Three.js scene manager
  useEffect(() => {
    sceneRef.current?.setPlaybackState(
      combatSpeed,
      gameState.phase === 'combat' && combatPaused,
    );
  }, [combatSpeed, combatPaused, gameState.phase]);

  // Sync toggleable 2.5D Billboard Sprite Mode + layered hero body/head & monster sprite sheets into Three.js arena
  useEffect(() => {
    sceneRef.current?.setSpriteConfig(arenaRenderMode, spriteSmoothing, (u) => {
      if (u.isEscortNpc) {
        const npcUrl =
          spriteManager.resolve('npc:captive_escort').url ??
          spriteManager.resolve('npc:escort_vip').url ??
          null;
        return npcUrl ? { bodyUrl: npcUrl, bodyMode: 'monster' } : null;
      }
      if (u.monsterSubclass) {
        const monsterUrl = spriteManager.resolve(
          getMonsterSpriteKey(u.monsterSubclass),
        ).url;
        return monsterUrl ? { bodyUrl: monsterUrl, bodyMode: 'monster' } : null;
      }
      const profId = resolveProfessionId(u.profession);
      const layers = spriteManager.resolveHeroLayers(
        profId,
        u.gender ?? 'male',
        u.headSpriteId,
        u.draftId ?? u.id,
      );
      if (!layers.bodyUrl) return null;
      return {
        bodyUrl: layers.bodyUrl,
        bodyMode: 'body',
        headUrl: layers.headUrl,
        headAtlasRow: layers.headAtlasRow,
        headOffset: layers.headOffset,
        headOffsetsByAnim: layers.headOffsetsByAnim,
      };
    });
  }, [arenaRenderMode, spriteSmoothing, spriteVersion, gameState.phase]);

  // Keep camera centered on the active unit on turn change, dash/teleport, or when re-locking camera
  useEffect(() => {
    if (cameraLocked && gameState.phase === 'combat' && activeUnit) {
      sceneRef.current?.focusTile(activeUnit.x, activeUnit.z, activeUnit.footprintSize);
    }
  }, [cameraLocked, gameState.phase, gameState.activeTurnIndex, gameState.round, activeUnit?.id, activeUnit?.x, activeUnit?.z, activeUnit?.footprintSize]);

  // Default to move mode on turn change
  useEffect(() => {
    if (gameState.phase === 'combat' && activeUnit) {
      if (
        activeUnit.team === 'blue' &&
        !isActiveUnitAuto &&
        getAvailableMoveTiles(activeUnit) > 0
      ) {
        setSelectedAction({ type: 'move' });
      } else {
        setSelectedAction(null);
      }
    } else {
      setSelectedAction(null);
    }
  }, [gameState.phase, gameState.activeTurnIndex, gameState.round, activeUnit?.id, isActiveUnitAuto]);

  // Auto-reset combat pause state when leaving active combat
  useEffect(() => {
    if (gameState.phase !== 'combat') {
      setCombatPaused(false);
      setAutoMenuOpen(false);
      setTooltipAutoMenuOpen(false);
    }
  }, [gameState.phase]);

  // Tactical AI Turn Loop (Red team, plus any Blue character with an active AI persona)
  useEffect(() => {
    if (
      gameState.phase !== 'combat' ||
      !activeUnit ||
      (activeUnit.team !== 'red' && !isActiveUnitAuto) ||
      isAnimating ||
      effectiveAiPaused
    ) {
      return;
    }

    const baseStepDelayMs = activeUnit.team === 'blue' ? 500 : 370;
    const stepDelayMs = Math.max(40, Math.round(baseStepDelayMs / combatSpeed));
    const timer = window.setTimeout(() => {
      const latestState = gameStateRef.current;
      const latestUnit = getActiveUnit(latestState);
      const latestPersona = getUnitAutoPersona(latestUnit);
      if (
        latestState.phase !== 'combat' ||
        !latestUnit ||
        (latestUnit.team !== 'red' && !latestPersona && !latestUnit.isEscortNpc) ||
        isAnimatingRef.current ||
        combatPausedRef.current ||
        autoMenuOpenRef.current ||
        tooltipAutoMenuOpenRef.current
      ) {
        return;
      }

      const aiExecOptions =
        latestUnit.team === 'blue' ? skillExecOptionsRef.current : undefined;
      const step = decideNextAiStep(latestState, latestUnit, aiExecOptions, latestPersona, {
        unitAutoPersonas: unitAutoPersonasRef.current,
        unitAutoPersonaTargets: unitAutoPersonaTargetsRef.current,
      });

      const withTeamTacticalLog = (
        resolution: ActionResolution,
        reason?: string,
      ): ActionResolution => {
        if (
          !reason ||
          latestUnit.team !== 'blue' ||
          latestUnit.isMonster ||
          latestUnit.isEscortNpc ||
          resolution.state === latestState
        ) {
          return resolution;
        }
        const now = new Date();
        const timestamp = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;
        const noteEntry: CombatLogEntry = {
          id: `team_ai_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          timestamp,
          round: resolution.state.round,
          actorId: latestUnit.id,
          actorName: latestUnit.name,
          actorTeam: latestUnit.team,
          actorClass: latestUnit.unitClass,
          category: 'synergy',
          title: `[Equipe] ${latestUnit.name}`,
          summary: reason,
        };
        return {
          ...resolution,
          state: {
            ...resolution.state,
            logs: [...resolution.state.logs, noteEntry],
          },
        };
      };

      if (step.type === 'retreat_contract') {
        const res = retreatFromContractCombat(latestState);
        applyResolution(res.state === latestState ? endUnitTurn(latestState) : res);
      } else if (step.type === 'liberate_captive') {
        const res = executeLiberateRescueCaptive(latestState);
        applyResolution(res.state === latestState ? endUnitTurn(latestState) : res);
      } else if (step.type === 'consumable') {
        const res = executeConsumableInCombat(
          latestState,
          latestUnit.id,
          step.item,
          step.targetId,
          step.chosenElement,
        );
        if (res.state === latestState) {
          applyResolution(endUnitTurn(latestState));
        } else {
          if (latestUnit.team === 'blue') {
            if (inTowerMatchRef.current && towerStateRef.current) {
              const curTower = towerStateRef.current;
              const nextTower: TowerState = {
                ...curTower,
                potions:
                  step.item === 'potion' ? Math.max(0, curTower.potions - 1) : curTower.potions,
                greaterPotions:
                  step.item === 'greater_potion'
                    ? Math.max(0, (curTower.greaterPotions ?? 0) - 1)
                    : curTower.greaterPotions,
                manaHerbs:
                  step.item === 'mana_herb'
                    ? Math.max(0, (curTower.manaHerbs ?? 0) - 1)
                    : curTower.manaHerbs,
                antidotes:
                  step.item === 'antidote'
                    ? Math.max(0, curTower.antidotes - 1)
                    : curTower.antidotes,
                elementalOils:
                  step.item === 'elemental_oil'
                    ? Math.max(0, (curTower.elementalOils ?? 0) - 1)
                    : curTower.elementalOils,
                wardScrolls:
                  step.item === 'ward_scroll'
                    ? Math.max(0, (curTower.wardScrolls ?? 0) - 1)
                    : curTower.wardScrolls,
              };
              saveTowerState(nextTower);
              setTowerState(nextTower);
            } else if (inRunMatchRef.current && runStateRef.current) {
              const curRun = runStateRef.current;
              const nextRun: RunState = {
                ...curRun,
                potions:
                  step.item === 'potion' ? Math.max(0, curRun.potions - 1) : curRun.potions,
                greaterPotions:
                  step.item === 'greater_potion'
                    ? Math.max(0, (curRun.greaterPotions ?? 0) - 1)
                    : curRun.greaterPotions,
                manaHerbs:
                  step.item === 'mana_herb'
                    ? Math.max(0, (curRun.manaHerbs ?? 0) - 1)
                    : curRun.manaHerbs,
                antidotes:
                  step.item === 'antidote'
                    ? Math.max(0, curRun.antidotes - 1)
                    : curRun.antidotes,
                elementalOils:
                  step.item === 'elemental_oil'
                    ? Math.max(0, (curRun.elementalOils ?? 0) - 1)
                    : curRun.elementalOils,
                wardScrolls:
                  step.item === 'ward_scroll'
                    ? Math.max(0, (curRun.wardScrolls ?? 0) - 1)
                    : curRun.wardScrolls,
              };
              saveRunState(nextRun);
              setRunState(nextRun);
            }
          }
          applyResolution(withTeamTacticalLog(res, step.tacticalReason));
        }
      } else if (step.type === 'move') {
        const res = executeMove(latestState, latestUnit.id, step.x, step.z);
        applyResolution(
          res.state === latestState
            ? endUnitTurn(latestState)
            : withTeamTacticalLog(res, step.tacticalReason),
        );
      } else if (step.type === 'skill') {
        const skillOpts =
          step.chosenElement || step.assistMode
            ? {
                ...(aiExecOptions ?? {}),
                ...(step.chosenElement ? { chosenElement: step.chosenElement } : {}),
                ...(step.assistMode ? { assistMode: step.assistMode } : {}),
              }
            : aiExecOptions;
        const res = executeSkill(
          latestState,
          latestUnit.id,
          step.skillId,
          step.tx,
          step.tz,
          skillOpts,
        );
        if (res.state === latestState) {
          // Failsafe fallback: try basic_attack on any valid visible enemy, otherwise end turn cleanly
          const basicSkill = getUnitSkillById(
            latestUnit,
            'basic_attack',
            Boolean(aiExecOptions?.inRunMode),
          );
          let fallbackRes: ActionResolution | null = null;
          if (basicSkill) {
            const visibleEnemies = latestState.units.filter(
              (u) => u.alive && u.team !== latestUnit.team && u.status.hiddenTurns === 0,
            );
            for (const enemy of visibleEnemies) {
              if (
                getSkillPreview(
                  latestState,
                  latestUnit,
                  basicSkill,
                  enemy.x,
                  enemy.z,
                  aiExecOptions,
                ).valid
              ) {
                const attempt = executeSkill(
                  latestState,
                  latestUnit.id,
                  basicSkill.id,
                  enemy.x,
                  enemy.z,
                  aiExecOptions,
                );
                if (attempt.state !== latestState) {
                  fallbackRes = attempt;
                  break;
                }
              }
            }
          }
          applyResolution(fallbackRes ?? endUnitTurn(latestState));
        } else {
          applyResolution(withTeamTacticalLog(res, step.tacticalReason));
        }
      } else {
        const res = endUnitTurn(latestState);
        applyResolution(res);
      }
    }, stepDelayMs);

    return () => window.clearTimeout(timer);
  }, [
    gameState,
    activeUnit,
    isAnimating,
    isActiveUnitAuto,
    activeUnitAutoPersona,
    effectiveAiPaused,
    combatSpeed,
    applyResolution,
  ]);

  // Failsafe: if the active turn unit died during its own turn (e.g., killed by a Prepared Reaction or retaliation),
  // automatically advance to the next living unit once animations complete so combat never stalls.
  useEffect(() => {
    if (gameState.phase !== 'combat' || isAnimating || activeUnit || effectiveAiPaused) return;
    const hasBlue = gameState.units.some((u) => u.alive && u.team === 'blue');
    const hasRed = gameState.units.some((u) => u.alive && u.team === 'red');
    if (!hasBlue || !hasRed) return;

    const timer = window.setTimeout(() => {
      const latest = gameStateRef.current;
      if (
        latest.phase !== 'combat' ||
        isAnimatingRef.current ||
        combatPausedRef.current ||
        autoMenuOpenRef.current ||
        tooltipAutoMenuOpenRef.current ||
        getActiveUnit(latest)
      ) {
        return;
      }
      const res = endUnitTurn(latest);
      applyResolution(res);
    }, Math.max(30, Math.round(180 / combatSpeed)));

    return () => window.clearTimeout(timer);
  }, [gameState, activeUnit, isAnimating, effectiveAiPaused, combatSpeed, applyResolution]);

  // Keyboard shortcuts during combat
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (gameStateRef.current.phase !== 'combat') {
        return;
      }
      const targetEl = e.target as HTMLElement | null;
      if (
        targetEl &&
        (targetEl.tagName === 'INPUT' ||
          targetEl.tagName === 'TEXTAREA' ||
          targetEl.tagName === 'SELECT' ||
          targetEl.isContentEditable)
      ) {
        return;
      }
      if (e.code === 'KeyP' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        audioEngine.play('select');
        setCombatPaused((prev) => !prev);
        return;
      }
      if (isAnimatingRef.current) {
        return;
      }
      const cur = getActiveUnit(gameStateRef.current);
      if (!cur || cur.team !== 'blue' || getUnitAutoPersona(cur)) return;

      if (e.code === 'KeyM' && getAvailableMoveTiles(cur) > 0) {
        audioEngine.play('select');
        setSelectedAction((prev) =>
          prev?.type === 'move' ? null : { type: 'move' },
        );
      } else if (e.code === 'Space') {
        e.preventDefault();
        if (combatPausedRef.current) setCombatPaused(false);
        const res = endUnitTurn(gameStateRef.current);
        applyResolution(res);
      } else if (
        ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8'].includes(
          e.code,
        )
      ) {
        const idx = Number(e.code.replace('Digit', '')) - 1;
        const skill = getUnitSkillsForCombatUnit(cur, inCampaignOrTowerRef.current)[idx];
        if (skill) {
          if (skill.targetType === 'self') {
            const prev = getSkillPreview(
              gameStateRef.current,
              cur,
              skill,
              cur.x,
              cur.z,
              skillExecOptionsRef.current,
            );
            if (!prev.valid) return;
            audioEngine.play('select');
            const res = executeSkill(
              gameStateRef.current,
              cur.id,
              skill.id,
              cur.x,
              cur.z,
              skillExecOptionsRef.current,
            );
            const updatedSelf = getActiveUnit(res.state);
            const shouldSelectMove =
              Boolean(skill.grantsFullMove || skill.grantsMoveTiles) &&
              Boolean(updatedSelf && getAvailableMoveTiles(updatedSelf) > 0);
            setSelectedAction(shouldSelectMove ? { type: 'move' } : null);
            if (combatPausedRef.current) setCombatPaused(false);
            applyResolution(res);
          } else {
            audioEngine.play('select');
            setSelectedAction({ type: 'skill', skillId: skill.id });
          }
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [applyResolution]);

  // Setup Handlers
  const regeneratePreviewForConfig = (
    preset: MapSizePreset,
    density: ArenaDensitySelection,
    entityCount: number,
    seed: number,
    biome: ArenaBiome = arenaBiome,
  ) => {
    const dims = resolveArenaDimensions(preset, entityCount, seed);
    const nextGrid = generateProceduralMap(dims, seed, density, biome);
    const actualDims = getGridDimensions(nextGrid);
    setMapSize(Math.max(actualDims.width, actualDims.height));
    setPreviewGrid(nextGrid);
  };

  const handleChangeMapSizePreset = (preset: MapSizePreset) => {
    audioEngine.play('select');
    const seed = makeInitialSeed();
    setMapSizePreset(preset);
    setMapSeed(seed);
    regeneratePreviewForConfig(preset, arenaDensity, blueSlots.length + redSlots.length, seed, arenaBiome);
  };

  const handleChangeArenaBiome = (nextBiome: ArenaBiome) => {
    audioEngine.play('select');
    const seed = makeInitialSeed();
    setArenaBiome(nextBiome);
    setMapSeed(seed);
    regeneratePreviewForConfig(
      mapSizePreset,
      arenaDensity,
      blueSlots.length + redSlots.length,
      seed,
      nextBiome,
    );
  };

  const handleChangeArenaDensity = (nextDensity: ArenaDensitySelection) => {
    audioEngine.play('select');
    const seed = makeInitialSeed();
    setArenaDensity(nextDensity);
    setMapSeed(seed);
    regeneratePreviewForConfig(
      mapSizePreset,
      nextDensity,
      blueSlots.length + redSlots.length,
      seed,
      arenaBiome,
    );
  };

  const handleChangeWeather = (nextWeather: WeatherType) => {
    audioEngine.play('select');
    setWeather(nextWeather);
    sceneRef.current?.setWeather(nextWeather);
  };

  const handleRerollMap = () => {
    audioEngine.play('dice');
    const seed = makeInitialSeed();
    setMapSeed(seed);
    regeneratePreviewForConfig(
      mapSizePreset,
      arenaDensity,
      blueSlots.length + redSlots.length,
      seed,
      arenaBiome,
    );
  };

  const handleChangeTeamSize = (team: 'blue' | 'red', delta: number) => {
    audioEngine.play('select');
    const currentSlots = team === 'blue' ? blueSlots : redSlots;
    const nextLen = currentSlots.length + delta;
    if (nextLen < 1 || nextLen > 6) return;
    const nextSlots =
      delta < 0
        ? currentSlots.slice(0, nextLen)
        : [...currentSlots, DEFAULT_ADD_CYCLE[currentSlots.length % DEFAULT_ADD_CYCLE.length]];

    if (team === 'blue') setBlueSlots(nextSlots);
    else setRedSlots(nextSlots);

    const nextEntityCount =
      (team === 'blue' ? nextSlots.length : blueSlots.length) +
      (team === 'red' ? nextSlots.length : redSlots.length);
    const curDims = getGridDimensions(previewGrid);
    if (
      Math.min(curDims.width, curDims.height) < nextEntityCount ||
      Math.min(curDims.width, curDims.height) * 2 <= Math.max(curDims.width, curDims.height)
    ) {
      regeneratePreviewForConfig(mapSizePreset, arenaDensity, nextEntityCount, mapSeed);
    }
  };

  const handleChangeTeamSlot = (
    team: 'blue' | 'red',
    slotIndex: number,
    classId: UnitClassId,
  ) => {
    audioEngine.play('select');
    const updater = (prev: UnitClassId[]): UnitClassId[] =>
      prev.map((c, idx) => (idx === slotIndex ? classId : c));
    if (team === 'blue') setBlueSlots(updater);
    else setRedSlots(updater);
  };

  const handleApplyPreset = (preset: 'balanced' | 'skirmish' | 'siege') => {
    audioEngine.play('select');
    let nextCount = 6;
    if (preset === 'balanced') {
      setBlueSlots(['combatant', 'combatant', 'combatant']);
      setRedSlots(['combatant', 'combatant', 'combatant']);
      nextCount = 6;
    } else if (preset === 'skirmish') {
      setBlueSlots(['combatant', 'combatant']);
      setRedSlots(['combatant', 'combatant']);
      nextCount = 4;
    } else {
      setBlueSlots(['combatant', 'combatant', 'combatant', 'combatant']);
      setRedSlots(['combatant', 'combatant', 'combatant', 'combatant']);
      nextCount = 8;
    }
    const curDims = getGridDimensions(previewGrid);
    if (Math.min(curDims.width, curDims.height) < nextCount) {
      regeneratePreviewForConfig(mapSizePreset, arenaDensity, nextCount, mapSeed);
    }
  };

  const startMatchWithGrid = (
    grid: TileData[][],
    size: MapSize,
    seed: number,
    matchWeather: WeatherType,
    drafts: UnitCustomizationDraft[],
    spawnMode: SpawnMode = 'standard',
    matchOptions?: Parameters<typeof createCombatMatch>[6],
    isExhibitionAiVsAi: boolean = exhibitionAiVsAiRef.current,
  ) => {
    clearScheduledTimeouts();
    setPinnedUnitId(null);
    setFloatingTexts([]);
    setCombatPaused(false);
    setAutoMenuOpen(false);
    setContractFailureReason(null);
    processedRunEndRef.current = false;
    const biome = matchOptions?.biome ?? 'default';
    lastSpawnModeRef.current = spawnMode;
    lastDraftsRef.current = drafts;
    lastWeatherRef.current = matchWeather;
    lastBiomeRef.current = biome;

    const res = createCombatMatch(
      size,
      seed,
      matchWeather,
      grid,
      drafts,
      spawnMode,
      matchOptions,
    );
    const draftById = new Map<string, UnitCustomizationDraft>(
      drafts.map((d) => [d.draftId, d]),
    );
    const autoMap: Record<string, AiPersonaId> = {};
    const targetMap: Record<string, string> = {};
    const blueUnitIdByDraftId = new Map<string, string>();
    for (const u of res.state.units) {
      if (u.team === 'blue' && !u.isEscortNpc && u.draftId) {
        blueUnitIdByDraftId.set(u.draftId, u.id);
      }
    }
    for (const u of res.state.units) {
      if (u.team !== 'blue' || u.isEscortNpc) continue;
      if (isExhibitionAiVsAi) {
        autoMap[u.id] = getDefaultPersonaForUnit(u);
      } else {
        const presetDraft = u.draftId ? draftById.get(u.draftId) : undefined;
        const presetPersona = presetDraft?.defaultAutoPersona;
        if (presetPersona) {
          autoMap[u.id] = presetPersona;
          const targetDraftId = presetDraft?.defaultAutoPersonaTargetDraftId;
          if (targetDraftId && personaSupportsTargetAlly(presetPersona)) {
            const resolvedTargetUnitId = blueUnitIdByDraftId.get(targetDraftId);
            if (resolvedTargetUnitId && resolvedTargetUnitId !== u.id) {
              targetMap[u.id] = resolvedTargetUnitId;
            }
          }
        }
      }
    }
    setUnitAutoPersonas(autoMap);
    setUnitAutoPersonaTargets(targetMap);
    setGameState(res.state);

    if (sceneRef.current) {
      sceneRef.current.setSetupOrbit(false);
      sceneRef.current.setWeather(matchWeather);
      sceneRef.current.setAimLine(null);
      sceneRef.current.syncBoard(res.state.grid, size, false, biome);
      sceneRef.current.syncUnits(
        res.state.units,
        getActiveUnit(res.state)?.id,
      );
      sceneRef.current.syncContractObjects(res.state.contractRuntime, res.state.units);
      sceneRef.current.centerCamera();
    }

    const initPopup = res.dicePopups[0];
    if (initPopup) {
      const rollLockMs = 650;
      const initDuration = 3850;
      setIsAnimating(true);
      setActiveDicePopup({
        event: initPopup,
        durationMs: initDuration,
        rollLockMs,
      });
      audioEngine.play('dice');
      scheduleTimeout(() => {
        setActiveDicePopup(null);
        audioEngine.play('turn_start');
        setIsAnimating(false);
      }, initDuration);
    } else {
      res.sounds.forEach((s) => audioEngine.play(s));
      setIsAnimating(false);
    }
  };

  // Normal Combat -> opens intermediate customization screen (Free Lv 1-10)
  const handleStartCombat = () => {
    audioEngine.play('select');
    setExhibitionAiVsAi(false);
    setUnitAutoPersonas({});
    setUnitAutoPersonaTargets({});
    setInRunMatch(false);
    setInTowerMatch(false);
    const drafts = buildUnitDraftsFromSlotLists(blueSlots, redSlots, false);
    setCustomDrafts(drafts);
    setGameState((prev) => ({ ...prev, phase: 'customize', weather }));
  };

  // Auto Combat (IA vs IA) -> Normal opens customize; Random auto-equips balanced levels, skills, gear & assigns default persona by profession
  const handleAutoCombat = (mode: 'normal' | 'random') => {
    audioEngine.play('select');
    setExhibitionAiVsAi(true);
    setInRunMatch(false);
    setInTowerMatch(false);
    if (mode === 'random') {
      const sizeHint = mapSizePreset === 'procedural' ? 24 : mapSizePreset;
      const { blueSlots: rBlue, redSlots: rRed, drafts: randomDrafts } =
        generateBalancedRandomMatchDrafts(sizeHint);
      const newSeed = makeInitialSeed();
      const dims = resolveArenaDimensions(mapSizePreset, randomDrafts.length, newSeed);
      const newGrid = generateProceduralMap(dims, newSeed, arenaDensity, arenaBiome);
      const actualDims = getGridDimensions(newGrid);
      const maxDim = Math.max(actualDims.width, actualDims.height);
      setBlueSlots(rBlue);
      setRedSlots(rRed);
      setMapSize(maxDim);
      setMapSeed(newSeed);
      setPreviewGrid(newGrid);
      setCustomDrafts(randomDrafts);
      startMatchWithGrid(
        newGrid,
        maxDim,
        newSeed,
        weather,
        randomDrafts,
        'scattered',
        { biome: arenaBiome },
        true,
      );
    } else {
      const drafts = buildUnitDraftsFromSlotLists(blueSlots, redSlots, false);
      setCustomDrafts(drafts);
      setGameState((prev) => ({ ...prev, phase: 'customize', weather }));
    }
  };

  // Random Combat -> auto-picks balanced levels, skills, gear & scatters units
  const handleRandomCombat = () => {
    audioEngine.play('select');
    setExhibitionAiVsAi(false);
    setUnitAutoPersonas({});
    setUnitAutoPersonaTargets({});
    setInRunMatch(false);
    setInTowerMatch(false);
    const sizeHint = mapSizePreset === 'procedural' ? 24 : mapSizePreset;
    const { blueSlots: rBlue, redSlots: rRed, drafts: randomDrafts } =
      generateBalancedRandomMatchDrafts(sizeHint);
    const newSeed = makeInitialSeed();
    const dims = resolveArenaDimensions(mapSizePreset, randomDrafts.length, newSeed);
    const newGrid = generateProceduralMap(dims, newSeed, arenaDensity, arenaBiome);
    const actualDims = getGridDimensions(newGrid);
    const maxDim = Math.max(actualDims.width, actualDims.height);
    setBlueSlots(rBlue);
    setRedSlots(rRed);
    setMapSize(maxDim);
    setMapSeed(newSeed);
    setPreviewGrid(newGrid);
    setCustomDrafts(randomDrafts);
    startMatchWithGrid(
      newGrid,
      maxDim,
      newSeed,
      weather,
      randomDrafts,
      'scattered',
      { biome: arenaBiome },
      false,
    );
  };

  // =========================================================================
  // Endless Tower ("Subir a Torre") Handlers
  // =========================================================================

  const launchTowerFloorCombat = (targetTower: TowerState) => {
    // Entering combat closes any open pause cleanly
    const readyTower = targetTower.pauseActive ? finishTowerPause(targetTower) : targetTower;
    if (readyTower !== targetTower) {
      setTowerState(readyTower);
    }
    const ctx = buildTowerCombatContext(readyTower);
    if (!ctx) return;

    audioEngine.play('select');
    setExhibitionAiVsAi(false);
    setUnitAutoPersonas({});
    setUnitAutoPersonaTargets({});
    setInRunMatch(false);
    setInTowerMatch(true);

    const { floorSpec, grid, blueDrafts, redDrafts } = ctx;
    const allDrafts = [...blueDrafts, ...redDrafts];
    setMapSize(floorSpec.mapSize);
    setMapSeed(floorSpec.seed);
    setWeather(floorSpec.weather);
    setPreviewGrid(grid);
    setCustomDrafts(allDrafts);

    startMatchWithGrid(
      grid,
      floorSpec.mapSize,
      floorSpec.seed,
      floorSpec.weather,
      allDrafts,
      'split_random',
      { biome: floorSpec.biome, inRunMode: true },
      false,
    );
  };

  const handleStartNewTower = () => {
    clearScheduledTimeouts();
    audioEngine.play('dice');
    setExhibitionAiVsAi(false);
    setUnitAutoPersonas({});
    setUnitAutoPersonaTargets({});
    setInRunMatch(false);
    setInTowerMatch(false);
    const seed = Math.floor(Math.random() * 899999) + 100000;
    const candidates = generateInitialRecruitPool(seed, 'tower', metaProgress);
    setRecruitDraftSession({ mode: 'tower', seed, candidates });
    setGameState((prev) => ({
      ...prev,
      phase: 'recruit_draft',
      units: [],
      winner: null,
    }));
  };

  const handleContinueTower = () => {
    if (!towerState || !towerState.active || towerState.failed) return;
    clearScheduledTimeouts();
    audioEngine.play('select');
    setExhibitionAiVsAi(false);
    setUnitAutoPersonas({});
    setUnitAutoPersonaTargets({});
    setInRunMatch(false);
    setInTowerMatch(true);
    if (towerState.awaitingSummary) {
      processedRunEndRef.current = true;
      setGameState((prev) => ({ ...prev, phase: 'gameover', winner: 'blue' }));
      return;
    }
    setGameState((prev) => ({
      ...prev,
      phase: 'tower_hub',
      units: [],
      winner: null,
    }));
  };

  const handleAbandonTower = () => {
    clearScheduledTimeouts();
    audioEngine.play('select');
    saveTowerState(null);
    setTowerState(null);
    setInTowerMatch(false);
    setGameState((prev) => ({
      ...prev,
      phase: 'setup',
      units: [],
      winner: null,
    }));
  };

  const handleDismissTowerSummary = () => {
    if (!towerState) return;
    audioEngine.play('select');
    const next = dismissTowerFloorSummary(towerState);
    setTowerState(next);
    setGameState((prev) => ({
      ...prev,
      phase: 'tower_hub',
      units: [],
      winner: null,
    }));
  };

  const handleStartFreshTower = () => {
    saveTowerState(null);
    setTowerState(null);
    handleStartNewTower();
  };

  const handleReturnToTowerWithReserve = () => {
    if (!towerState || towerState.failed) return;
    audioEngine.play('select');
    setGameState((prev) => ({
      ...prev,
      phase: 'tower_hub',
      units: [],
      winner: null,
    }));
  };

  // Act 1 Roguelike Campaign & Meta-Progression Village Handlers
  const handleOpenVillage = () => {
    clearScheduledTimeouts();
    audioEngine.play('select');
    setGameState((prev) => ({
      ...prev,
      phase: 'village',
      units: [],
      winner: null,
    }));
  };

  const handleUpgradeVillageBuilding = (buildingId: VillageBuildingId) => {
    const nextMeta = upgradeVillageBuilding(metaProgress, buildingId);
    if (nextMeta !== metaProgress) {
      audioEngine.play('shop_coin');
      setMetaProgress(nextMeta);
    }
  };

  const handleStartNewRun = () => {
    clearScheduledTimeouts();
    audioEngine.play('dice');
    setExhibitionAiVsAi(false);
    setUnitAutoPersonas({});
    setUnitAutoPersonaTargets({});
    setInRunMatch(false);
    setInTowerMatch(false);
    setDeploymentDistrict(null);
    const seed = Math.floor(10000 + Math.random() * 89999);
    const candidates = generateInitialRecruitPool(seed, 'act1', metaProgress);
    setRecruitDraftSession({ mode: 'act1', seed, candidates });
    setGameState((prev) => ({
      ...prev,
      phase: 'recruit_draft',
      units: [],
      winner: null,
    }));
  };

  const handleConfirmRecruitDraft = (
    selectedDrafts: UnitCustomizationDraft[],
    remainingGold: number,
  ) => {
    if (!recruitDraftSession || selectedDrafts.length === 0) return;
    clearScheduledTimeouts();
    audioEngine.play('buff');
    const { mode, seed } = recruitDraftSession;
    setRecruitDraftSession(null);

    if (mode === 'tower') {
      setInRunMatch(false);
      setInTowerMatch(true);
      const newTower = createNewTowerState(selectedDrafts, seed, remainingGold);
      setTowerState(newTower);
      setTowerRecord(loadTowerRecord());
      setGameState((prev) => ({
        ...prev,
        phase: 'tower_hub',
        units: [],
        winner: null,
      }));
      return;
    }

    setInTowerMatch(false);
    setInRunMatch(true);
    setDeploymentDistrict(null);
    const newRun = createNewAct1RunState(metaProgress, selectedDrafts, remainingGold, seed);
    setRunState(newRun);
    setGameState((prev) => ({
      ...prev,
      phase: 'act1_hub',
      units: [],
      winner: null,
    }));
  };

  const handleCancelRecruitDraft = () => {
    audioEngine.play('select');
    setRecruitDraftSession(null);
    setGameState((prev) => ({
      ...prev,
      phase: 'setup',
      units: [],
      winner: null,
    }));
  };

  const handleContinueRun = () => {
    if (!runState || !runState.active || runState.completedRun || runState.failedRun) return;
    clearScheduledTimeouts();
    audioEngine.play('select');
    setExhibitionAiVsAi(false);
    setUnitAutoPersonas({});
    setUnitAutoPersonaTargets({});
    setInRunMatch(true);
    setDeploymentDistrict(null);

    if (runState.awaitingReward) {
      processedRunEndRef.current = true;
      setGameState((prev) => ({ ...prev, phase: 'gameover', winner: 'blue' }));
      return;
    }

    setGameState((prev) => ({
      ...prev,
      phase: 'act1_hub',
      units: [],
      winner: null,
    }));
  };

  const handleAbandonRun = () => {
    clearScheduledTimeouts();
    audioEngine.play('select');
    saveRunState(null);
    setRunState(null);
    setInRunMatch(false);
    setDeploymentDistrict(null);
    setGameState((prev) => ({
      ...prev,
      phase: 'setup',
      units: [],
      winner: null,
    }));
  };

  const handlePrepareMission = (districtId: DistrictId) => {
    audioEngine.play('select');
    setDeploymentDistrict(districtId);
    setDeploymentSeed(makeInitialSeed());
    setGameState((prev) => ({
      ...prev,
      phase: 'deployment',
      units: [],
      winner: null,
    }));
  };

  const deploymentContext = useMemo(() => {
    if (!runState || !deploymentDistrict) return null;
    if (runState.lockedDistrictId && runState.lockedDistrictId !== deploymentDistrict) {
      return null;
    }
    const d = runState.districts[deploymentDistrict];
    if (!d || d.completed) return null;
    const stage = d.stages[d.currentStageIndex];
    if (!stage || (stage.kind !== 'combat' && stage.kind !== 'boss') || !stage.arena) {
      return null;
    }
    const threatLevel = Math.min(
      6,
      (stage.combatThreat ?? 1) + ((runState.globalTier ?? 1) - 1),
    );
    const deployedCount = Math.max(1, runState.deployedIds.length || runState.squad.length);
    const grid = generateAct1ArenaGrid(
      stage.arena,
      threatLevel,
      deploymentSeed,
      deployedCount + stage.arena.enemies.length,
    );
    return {
      card: stage.arena,
      threatLevel,
      stageIndex: d.currentStageIndex,
      grid,
    };
  }, [runState, deploymentDistrict, deploymentSeed]);

  const handleToggleDeployHero = (draftId: string) => {
    if (!runState) return;
    audioEngine.play('select');
    setRunState(toggleDeployHeroInRun(runState, draftId));
  };

  const handleSetHeroAutoPersonaInRun = (
    draftId: string,
    personaId: AiPersonaId | null,
    targetDraftId?: string | null,
  ) => {
    if (!runState) return;
    audioEngine.play('select');
    setRunState(setHeroAutoPersonaInRun(runState, draftId, personaId, targetDraftId));
  };

  const handleCampShortRest = () => {
    if (!runState) return;
    const nextRun = performCampShortRest(runState, metaProgress);
    if (nextRun !== runState) {
      audioEngine.play('heal');
      setRunState(nextRun);
    }
  };

  const handleCampTraining = (draftId: string) => {
    if (!runState) return;
    const nextRun = performCampTraining(runState, draftId);
    if (nextRun !== runState) {
      audioEngine.play('level_up');
      setRunState(nextRun);
    }
  };

  const handleUsePotionOutsideCombat = (draftId: string) => {
    if (!runState) return;
    const nextRun = runState.campaignMode
      ? usePotionFromBackpackOutsideCombat(runState, draftId, metaProgress)
      : usePotionOutsideCombat(runState, draftId, metaProgress);
    if (nextRun !== runState) {
      audioEngine.play('use_potion');
      setRunState(nextRun);
    }
  };

  // =========================================================================
  // 4-Act Campaign, 7-Node Act 1 Route, 7 Side Contracts, Backpacks & Chest
  // =========================================================================

  const handleStartAct1March = () => {
    if (!runState || !runState.active) return;
    audioEngine.play('buff');
    setRunState(startAct1MarchFromBase(runState));
  };

  const handleAdvanceToAct1Payon = () => {
    if (!runState || !runState.active) return;
    audioEngine.play('buff');
    setRunState(advanceToAct1Payon(runState, metaProgress));
  };

  const handleResolveBifurcation = () => {
    if (!runState || !runState.active) return;
    audioEngine.play('dice');
    setRunState(resolveAct1Node2Bifurcation(runState, metaProgress));
  };

  const handleRecruitOutpostHero = (candidate: UnitCustomizationDraft, cost: number) => {
    if (!runState || !runState.active) return;
    const nextRun = recruitOutpostHeroInRun(runState, candidate, cost);
    if (nextRun !== runState) {
      audioEngine.play('shop_coin');
      setRunState(nextRun);
    }
  };

  const handleCompleteOutpost = () => {
    if (!runState || !runState.active) return;
    audioEngine.play('heal');
    setRunState(completeAct1Node4Outpost(runState, metaProgress));
  };

  const handleDispatchWorkContract = (draftId: string) => {
    if (!runState || !runState.active) return;
    const nextRun = dispatchHeroOnWorkContract(runState, draftId);
    if (nextRun !== runState) {
      audioEngine.play('select');
      setRunState(nextRun);
    }
  };

  const handleTransferBackpackEntry = (
    fromDraftId: string,
    toDraftId: string,
    entryId: string,
  ) => {
    if (!runState || !runState.active) return;
    const nextRun = transferBackpackEntryBetweenHeroes(runState, fromDraftId, toDraftId, entryId);
    if (nextRun !== runState) {
      audioEngine.play('select');
      setRunState(nextRun);
    }
  };

  const handleWithdrawSpiritualItem = (chestUid: number) => {
    if (!runState || !runState.active) return;
    const res = withdrawSpiritualChestItemIntoRun(runState, metaProgress, chestUid);
    if (res) {
      audioEngine.play('reward_chest');
      setRunState(res.run);
      setMetaProgress(res.meta);
    }
  };

  const handleDepositSpiritualItem = (runItemUid: number) => {
    if (!runState || !runState.active) return;
    const res = depositRunItemToSpiritualChest(runState, metaProgress, runItemUid);
    if (res) {
      audioEngine.play('select');
      setRunState(res.run);
      setMetaProgress(res.meta);
    }
  };

  const handleClaimLegacyItem = (legacyUid: number) => {
    if (!runState || !runState.active) return;
    const res = claimLegacyItemIntoRun(runState, metaProgress, legacyUid);
    if (res) {
      audioEngine.play('reward_chest');
      setRunState(res.run);
      setMetaProgress(res.meta);
    }
  };

  const handleStoreLegacyToChest = (legacyUid: number) => {
    audioEngine.play('select');
    setMetaProgress(moveLegacyItemToSpiritualChest(metaProgress, legacyUid));
  };

  const handleDiscardLegacyItem = (legacyUid: number) => {
    audioEngine.play('select');
    setMetaProgress(removePendingLegacyItem(metaProgress, legacyUid));
  };

  const handleRewindToCheckpoint = () => {
    if (!runState || !runState.actCheckpoint) return;
    clearScheduledTimeouts();
    audioEngine.play('buff');
    const rewound = rewindRunToActCheckpoint(runState);
    setRunState(rewound);
    setInRunMatch(true);
    setDeploymentDistrict(null);
    setGameState((prev) => ({
      ...prev,
      phase: 'act1_hub',
      units: [],
      winner: null,
      contractRuntime: null,
    }));
  };

  const handleAbandonWithLegacy = () => {
    clearScheduledTimeouts();
    audioEngine.play('select');
    if (runState) {
      const legacyItems = collectPartyItemsForLegacy(runState);
      if (legacyItems.length > 0) {
        const nextMeta = archivePartyLootAsLegacy(metaProgress, legacyItems);
        setMetaProgress(nextMeta);
      }
    }
    saveRunState(null);
    setRunState(null);
    setInRunMatch(false);
    setDeploymentDistrict(null);
    setGameState((prev) => ({
      ...prev,
      phase: 'setup',
      units: [],
      winner: null,
      contractRuntime: null,
    }));
  };

  const handleRetireAdventurers = (selectedItemUids: number[]) => {
    clearScheduledTimeouts();
    audioEngine.play('buff');
    let nextMeta = metaProgress;
    if (runState) {
      nextMeta = retireAdventurersWithSpiritualChest(runState, metaProgress, selectedItemUids);
      setMetaProgress(nextMeta);
    } else {
      saveRunState(null);
    }
    setRunState(null);
    setContractFailureReason(null);
    setExhibitionAiVsAi(false);
    setUnitAutoPersonas({});
    setUnitAutoPersonaTargets({});
    setInRunMatch(false);
    setInTowerMatch(false);
    setDeploymentDistrict(null);

    const seed = Math.floor(10000 + Math.random() * 89999);
    const candidates = generateInitialRecruitPool(seed, 'act1', nextMeta);
    setRecruitDraftSession({ mode: 'act1', seed, candidates });
    setGameState((prev) => ({
      ...prev,
      phase: 'recruit_draft',
      units: [],
      winner: null,
      contractRuntime: null,
    }));
  };

  const districtToBiome = (districtId: DistrictId): ArenaBiome => {
    if (districtId === 'wind_forest') return 'forest';
    if (districtId === 'snow_peaks') return 'snow';
    if (districtId === 'cavern_depths') return 'cavern';
    if (districtId === 'volcanic_ridge') return 'volcanic';
    return 'default';
  };

  const handleStartCampaignNode = (nodeId: string) => {
    if (!runState || !runState.active) return;
    const prepared = prepareCampaignNodeCombatRun(runState, metaProgress, nodeId);
    if (!prepared) return;
    const { run: preparedRun, ctx } = prepared;

    audioEngine.play('select');
    setExhibitionAiVsAi(false);
    setUnitAutoPersonas({});
    setUnitAutoPersonaTargets({});
    setInRunMatch(true);
    setInTowerMatch(false);

    const combatSeed = makeInitialSeed();
    const grid = generateAct1ArenaGrid(
      ctx.card,
      Math.min(6, Math.max(1, ctx.nodeIndex)),
      combatSeed,
      ctx.blueDrafts.length + ctx.redDrafts.length,
    );
    const gridDims = getGridDimensions(grid);
    const gridMaxSize = Math.max(gridDims.width, gridDims.height);

    const updatedRun: RunState = {
      ...preparedRun,
      inActActive: true,
      activeCampaignTarget: { kind: 'node', targetId: nodeId },
      lastContractSummary: null,
    };
    saveRunState(updatedRun);
    setRunState(updatedRun);

    const allDrafts = [...ctx.blueDrafts, ...ctx.redDrafts];
    setMapSize(gridMaxSize);
    setMapSeed(combatSeed);
    setWeather(ctx.card.weather);
    setPreviewGrid(grid);
    setCustomDrafts(allDrafts);

    startMatchWithGrid(
      grid,
      gridMaxSize,
      combatSeed,
      ctx.card.weather,
      allDrafts,
      'split_random',
      {
        metaBonus: getRelicSanctuaryBonuses(metaProgress),
        biome: ctx.card.biome ?? districtToBiome(ctx.card.districtId),
        inRunMode: true,
      },
      false,
    );
  };

  const handleStartSideContract = (contractId: string) => {
    if (!runState || !runState.active) return;
    const ctx = buildSideContractCombatContext(runState, contractId);
    if (!ctx) return;

    audioEngine.play('select');
    setExhibitionAiVsAi(false);
    setUnitAutoPersonas({});
    setUnitAutoPersonaTargets({});
    setInRunMatch(true);
    setInTowerMatch(false);

    const combatSeed = makeInitialSeed();
    const grid = generateAct1ArenaGrid(
      ctx.card,
      Math.min(6, Math.max(2, runState.currentNodeIndex ?? 2)),
      combatSeed,
      ctx.blueDrafts.length + ctx.redDrafts.length + 2,
    );
    const gridDims = getGridDimensions(grid);
    const gridMaxSize = Math.max(gridDims.width, gridDims.height);

    const updatedRun: RunState = {
      ...runState,
      inActActive: true,
      activeCampaignTarget: { kind: 'contract', targetId: contractId },
      lastContractSummary: null,
    };
    saveRunState(updatedRun);
    setRunState(updatedRun);

    const allDrafts = [...ctx.blueDrafts, ...ctx.redDrafts];
    setMapSize(gridMaxSize);
    setMapSeed(combatSeed);
    setWeather(ctx.card.weather);
    setPreviewGrid(grid);
    setCustomDrafts(allDrafts);

    startMatchWithGrid(
      grid,
      gridMaxSize,
      combatSeed,
      ctx.card.weather,
      allDrafts,
      'split_random',
      {
        metaBonus: getRelicSanctuaryBonuses(metaProgress),
        biome: ctx.card.biome ?? districtToBiome(ctx.card.districtId),
        inRunMode: true,
        contractRuntime: ctx.contractRuntime,
      },
      false,
    );
  };

  const handleRetreatFromContract = () => {
    if (gameState.phase !== 'combat' || isAnimating || !gameState.contractRuntime?.canRetreat) {
      return;
    }
    const res = retreatFromContractCombat(gameState);
    if (res.state !== gameState) {
      if (combatPausedRef.current) setCombatPaused(false);
      applyResolution(res);
    }
  };

  const handleLiberateRescueCaptive = () => {
    if (gameState.phase !== 'combat' || isAnimating) return;
    const res = executeLiberateRescueCaptive(gameState);
    if (res.state !== gameState) {
      setSelectedAction(null);
      applyResolution(res);
    }
  };

  const handleUseConsumableOutsideCombat = (
    draftId: string,
    consumableId: 'potion' | 'greater_potion' | 'mana_herb',
  ) => {
    if (!runState || !runState.active) return;
    const nextRun = useConsumableFromBackpackOutsideCombat(
      runState,
      draftId,
      consumableId,
      metaProgress,
    );
    if (nextRun !== runState) {
      audioEngine.play('use_potion');
      setRunState(nextRun);
    }
  };

  const handleResolveRoadEventChoice = (choiceId: string) => {
    if (!runState || !runState.active || !runState.pendingRoadEventId) return;
    const nextRun = resolveRoadEventChoice(
      runState,
      runState.pendingRoadEventId,
      choiceId,
      metaProgress,
    );
    if (nextRun !== runState) {
      audioEngine.play('buff');
      setRunState(nextRun);
    }
  };

  const handleStartMiniActStage = (stage: 1 | 2) => {
    if (!runState || !runState.active) return;
    const ctx = buildMiniActCombatContext(runState, stage);
    if (!ctx) return;

    audioEngine.play('select');
    setExhibitionAiVsAi(false);
    setUnitAutoPersonas({});
    setUnitAutoPersonaTargets({});
    setInRunMatch(true);
    setInTowerMatch(false);

    const combatSeed = makeInitialSeed();
    const grid = generateAct1ArenaGrid(
      ctx.card,
      stage === 2 ? 7 : 5,
      combatSeed,
      ctx.blueDrafts.length + ctx.redDrafts.length + 2,
    );
    const gridDims = getGridDimensions(grid);
    const gridMaxSize = Math.max(gridDims.width, gridDims.height);

    const updatedRun: RunState = {
      ...runState,
      inActActive: true,
      activeCampaignTarget: {
        kind: 'mini_act',
        targetId: stage === 1 ? 'mini_act_stage_1' : 'mini_act_stage_2',
      },
      activeMission: {
        districtId: ctx.card.districtId,
        stageIndex: stage - 1,
        arenaId: ctx.card.id,
        mapSeed: combatSeed,
        miniActStage: stage,
      },
      lastContractSummary: null,
    };
    saveRunState(updatedRun);
    setRunState(updatedRun);

    const allDrafts = [...ctx.blueDrafts, ...ctx.redDrafts];
    setMapSize(gridMaxSize);
    setMapSeed(combatSeed);
    setWeather(ctx.card.weather);
    setPreviewGrid(grid);
    setCustomDrafts(allDrafts);

    startMatchWithGrid(
      grid,
      gridMaxSize,
      combatSeed,
      ctx.card.weather,
      allDrafts,
      'split_random',
      {
        metaBonus: getRelicSanctuaryBonuses(metaProgress),
        biome: ctx.card.biome ?? districtToBiome(ctx.card.districtId),
        inRunMode: true,
      },
      false,
    );
  };

  const handleAbortMiniAct = () => {
    if (!runState || !runState.active) return;
    const nextRun = abortMiniActBetweenStages(runState);
    if (nextRun !== runState) {
      audioEngine.play('select');
      setRunState(nextRun);
    }
  };

  const handleEquipItemInRun = (
    draftId: string,
    slot: EquipmentSlotKey,
    targetUidOrNone: number | 'none' | 'unarmed_fists',
  ) => {
    if (!runState || !runState.active) return;
    audioEngine.play('equip_item');
    const nextRun = equipItemInRun(runState, draftId, slot, targetUidOrNone);
    setRunState(nextRun);
  };

  const handleBuyMarketOfferInRun = (offerId: string, mercenaryCombats?: number) => {
    if (!runState || !runState.active) return;
    const nextRun = buyMarketOfferInRun(runState, offerId, undefined, mercenaryCombats);
    if (nextRun !== runState) {
      audioEngine.play('shop_coin');
      setRunState(nextRun);
    }
  };

  const handleResetMarketOffersInRun = () => {
    if (!runState || !runState.active) return;
    const nextRun = resetMarketOffersInRun(runState, metaProgress);
    if (nextRun !== runState) {
      audioEngine.play('dice');
      setRunState(nextRun);
    }
  };

  const handleSellItemInBlacksmith = (uid: number) => {
    if (!runState || !runState.active) return;
    const nextRun = sellItemInBlacksmith(runState, uid);
    if (nextRun !== runState) {
      audioEngine.play('shop_coin');
      setRunState(nextRun);
    }
  };

  const handleImbueItemInBlacksmith = (uid: number, element: ElementType) => {
    if (!runState || !runState.active) return;
    const nextRun = imbueItemInBlacksmith(runState, uid, element);
    if (nextRun !== runState) {
      audioEngine.play('blacksmith_forge');
      setRunState(nextRun);
    }
  };

  const handleRefineItemInBlacksmith = (uid: number) => {
    if (!runState || !runState.active) return;
    const nextRun = refineItemInBlacksmith(runState, uid);
    if (nextRun !== runState) {
      audioEngine.play(nextRun.lastRefineResult?.success ? 'blacksmith_forge' : 'ui_error');
      setRunState(nextRun);
    }
  };

  const handleTriggerDistrictStage = (districtId: DistrictId) => {
    if (!runState || !runState.active) return;
    const nextRun = enterDistrictStage(runState, districtId, metaProgress);
    if (nextRun !== runState) {
      audioEngine.play('select');
      setRunState(nextRun);
    }
  };

  const handleResolveDistrictEventChoice = (choiceId: string) => {
    if (!runState || !runState.active) return;
    const nextRun = resolveDistrictEventChoice(runState, choiceId, metaProgress);
    if (nextRun !== runState) {
      audioEngine.play('dice');
      setRunState(nextRun);
    }
  };

  const handleDismissDistrictEventResult = () => {
    if (!runState || !runState.active) return;
    audioEngine.play('select');
    setRunState(dismissDistrictEventResult(runState));
  };

  const handleFinishStageRest = () => {
    if (!runState || !runState.active) return;
    audioEngine.play('select');
    setRunState(finishStageRestNode(runState));
  };

  const handleFinishStageMarket = () => {
    if (!runState || !runState.active) return;
    audioEngine.play('select');
    setRunState(finishStageMarketNode(runState));
  };

  const syncCustomDraftsFromRun = (nextRun: RunState) => {
    setCustomDrafts((prev) =>
      prev.map((d) => {
        const updated = nextRun.reserveSquad.find((h) => h.draftId === d.draftId);
        return updated ?? d;
      }),
    );
  };

  const handleInvestSkillPointInRun = (draftId: string, skillId: string) => {
    if (!runState) return;
    const nextRun = investSkillPointInRun(runState, draftId, skillId);
    if (nextRun !== runState) {
      audioEngine.play('level_up');
      setRunState(nextRun);
      syncCustomDraftsFromRun(nextRun);
    }
  };

  const handleInvestAttributePointInRun = (draftId: string, attr: AttributeKey) => {
    if (!runState) return;
    const nextRun = investAttributePointInRun(runState, draftId, attr, metaProgress);
    if (nextRun !== runState) {
      audioEngine.play('level_up');
      setRunState(nextRun);
      syncCustomDraftsFromRun(nextRun);
    }
  };

  const handleRespecHeroInRun = (draftId: string) => {
    if (!runState) return;
    const nextRun = respecHeroInRun(runState, draftId, metaProgress);
    if (nextRun !== runState) {
      audioEngine.play('select');
      setRunState(nextRun);
      syncCustomDraftsFromRun(nextRun);
    }
  };

  const handleUseSkillManualInRun = (draftId: string) => {
    if (!runState) return;
    const nextRun = useSkillManualInRun(runState, draftId);
    if (nextRun !== runState) {
      audioEngine.play('level_up');
      setRunState(nextRun);
      syncCustomDraftsFromRun(nextRun);
    }
  };

  const handleLaunchDeploymentCombat = () => {
    if (!runState || !deploymentDistrict || !deploymentContext) return;
    const ctx = buildAct1MissionContext(runState, deploymentDistrict);
    if (!ctx) return;

    audioEngine.play('select');
    setExhibitionAiVsAi(false);
    setUnitAutoPersonas({});
    setUnitAutoPersonaTargets({});
    setInRunMatch(true);

    const { card, grid } = deploymentContext;

    const updatedRun: RunState = {
      ...runState,
      lockedDistrictId: deploymentDistrict,
      activeMission: {
        districtId: deploymentDistrict,
        stageIndex: ctx.stageIndex,
        arenaId: card.id,
        mapSeed: deploymentSeed,
      },
    };
    saveRunState(updatedRun);
    setRunState(updatedRun);

    const stageDrafts = [...ctx.blueDrafts, ...ctx.redDrafts];
    const gridDims = getGridDimensions(grid);
    const gridMaxSize = Math.max(gridDims.width, gridDims.height);
    setMapSize(gridMaxSize);
    setMapSeed(deploymentSeed);
    setWeather(card.weather);
    setPreviewGrid(grid);
    setCustomDrafts(stageDrafts);

    const districtBiomeMap: Record<DistrictId, ArenaBiome> = {
      wind_forest: 'forest',
      snow_peaks: 'snow',
      cavern_depths: 'cavern',
      volcanic_ridge: 'volcanic',
    };

    startMatchWithGrid(
      grid,
      gridMaxSize,
      deploymentSeed,
      card.weather,
      stageDrafts,
      'split_random',
      {
        metaBonus: getRelicSanctuaryBonuses(metaProgress),
        biome: districtBiomeMap[deploymentDistrict] ?? 'default',
        inRunMode: true,
      },
      false,
    );
  };

  const handleRunSelectReward = (optionId: string) => {
    if (!runState) return;
    audioEngine.play('reward_chest');
    const nextRun = selectRunReward(runState, optionId);
    setRunState(nextRun);
    setDeploymentDistrict(null);
    setGameState((prev) => ({
      ...prev,
      phase: 'act1_hub',
      units: [],
      winner: null,
    }));
  };

  const handleStartFreshRun = () => {
    saveRunState(null);
    setRunState(null);
    handleStartNewRun();
  };

  const handleUseConsumableInCombat = (
    item: ConsumableId,
    chosenElement?: 'Fogo' | 'Água' | 'Vento' | 'Terra',
  ) => {
    if (gameState.phase !== 'combat' || isAnimating || isActiveUnitAuto) return;
    if (!inCampaignOrTower || !activeUnit || activeUnit.team !== 'blue') return;

    if (inTowerMatch && towerState) {
      const towerCountForItem = (it: ConsumableId): number => {
        if (it === 'potion') return towerState.potions;
        if (it === 'greater_potion') return towerState.greaterPotions ?? 0;
        if (it === 'mana_herb') return towerState.manaHerbs ?? 0;
        if (it === 'antidote') return towerState.antidotes;
        if (it === 'elemental_oil') return towerState.elementalOils ?? 0;
        return towerState.wardScrolls ?? 0;
      };
      const hasTowerConsumable = activeUnit.backpack
        ? countConsumablesInBackpack(activeUnit.backpack, item) > 0
        : towerCountForItem(item) > 0;
      if (!hasTowerConsumable) return;
      const res = executeConsumableInCombat(gameState, activeUnit.id, item, undefined, chosenElement);
      if (res.state === gameState) return;
      const nextTower: TowerState = {
        ...towerState,
        potions: item === 'potion' ? Math.max(0, towerState.potions - 1) : towerState.potions,
        greaterPotions:
          item === 'greater_potion'
            ? Math.max(0, (towerState.greaterPotions ?? 0) - 1)
            : towerState.greaterPotions,
        manaHerbs:
          item === 'mana_herb'
            ? Math.max(0, (towerState.manaHerbs ?? 0) - 1)
            : towerState.manaHerbs,
        antidotes:
          item === 'antidote' ? Math.max(0, towerState.antidotes - 1) : towerState.antidotes,
        elementalOils:
          item === 'elemental_oil'
            ? Math.max(0, (towerState.elementalOils ?? 0) - 1)
            : towerState.elementalOils,
        wardScrolls:
          item === 'ward_scroll'
            ? Math.max(0, (towerState.wardScrolls ?? 0) - 1)
            : towerState.wardScrolls,
      };
      saveTowerState(nextTower);
      setTowerState(nextTower);
      if (combatPausedRef.current) setCombatPaused(false);
      applyResolution(res);
      return;
    }

    if (!inRunMatch || !runState) return;
    const runCountForItem = (it: ConsumableId): number => {
      if (it === 'potion') return runState.potions;
      if (it === 'greater_potion') return runState.greaterPotions ?? 0;
      if (it === 'mana_herb') return runState.manaHerbs ?? 0;
      if (it === 'antidote') return runState.antidotes;
      if (it === 'elemental_oil') return runState.elementalOils ?? 0;
      return runState.wardScrolls ?? 0;
    };
    const hasRunConsumable =
      runState.campaignMode && activeUnit.backpack
        ? countConsumablesInBackpack(activeUnit.backpack, item) > 0
        : runCountForItem(item) > 0;
    if (!hasRunConsumable) return;

    const res = executeConsumableInCombat(gameState, activeUnit.id, item, undefined, chosenElement);
    if (res.state === gameState) return;

    const nextRun: RunState = {
      ...runState,
      potions: item === 'potion' ? Math.max(0, runState.potions - 1) : runState.potions,
      greaterPotions:
        item === 'greater_potion'
          ? Math.max(0, (runState.greaterPotions ?? 0) - 1)
          : runState.greaterPotions,
      manaHerbs:
        item === 'mana_herb' ? Math.max(0, (runState.manaHerbs ?? 0) - 1) : runState.manaHerbs,
      antidotes:
        item === 'antidote' ? Math.max(0, runState.antidotes - 1) : runState.antidotes,
      elementalOils:
        item === 'elemental_oil'
          ? Math.max(0, (runState.elementalOils ?? 0) - 1)
          : runState.elementalOils,
      wardScrolls:
        item === 'ward_scroll'
          ? Math.max(0, (runState.wardScrolls ?? 0) - 1)
          : runState.wardScrolls,
    };
    saveRunState(nextRun);
    setRunState(nextRun);
    if (combatPausedRef.current) setCombatPaused(false);
    applyResolution(res);
  };

  // Customize Screen Handlers
  const handleUpdateDraft = (
    draftId: string,
    updater: (d: UnitCustomizationDraft) => UnitCustomizationDraft,
  ) => {
    const nextDrafts = customDrafts.map((d) => (d.draftId === draftId ? updater(d) : d));
    setCustomDrafts(nextDrafts);
    if (inRunMatch && runState?.active) {
      const updatedHero = nextDrafts.find((d) => d.draftId === draftId);
      if (updatedHero && updatedHero.team === 'blue' && !updatedHero.isMonster) {
        const nextRun: RunState = {
          ...runState,
          squad: runState.squad.map((s) => (s.draftId === draftId ? updatedHero : s)),
        };
        setRunState(nextRun);
        saveRunState(nextRun);
      }
    }
  };

  const handleRandomizeAllCoherent = () => {
    audioEngine.play('dice');
    if (inRunMatch && runState?.active) {
      // Preserve run squad levels, skill points and HP
      return;
    }
    setCustomDrafts(buildUnitDraftsFromSlotLists(blueSlots, redSlots, true));
  };

  const handleResetRecommendedAll = () => {
    audioEngine.play('select');
    if (inRunMatch && runState?.active) return;
    setCustomDrafts(buildUnitDraftsFromSlotLists(blueSlots, redSlots, false));
  };

  const handleConfirmCustomStart = () => {
    audioEngine.play('select');
    const curDims = getGridDimensions(previewGrid);
    const minSide = Math.min(curDims.width, curDims.height);
    const maxSide = Math.max(curDims.width, curDims.height);
    let gridToUse = previewGrid;
    let sizeToUse = maxSide;
    if (minSide < customDrafts.length || minSide * 2 <= maxSide) {
      const safeDims = resolveArenaDimensions(mapSizePreset, customDrafts.length, mapSeed);
      gridToUse = generateProceduralMap(safeDims, mapSeed, arenaDensity, arenaBiome);
      const actualSafe = getGridDimensions(gridToUse);
      sizeToUse = Math.max(actualSafe.width, actualSafe.height);
      setMapSize(sizeToUse);
      setPreviewGrid(gridToUse);
    }
    startMatchWithGrid(
      gridToUse,
      sizeToUse,
      mapSeed,
      weather,
      customDrafts,
      arenaSpawnMode,
      { biome: arenaBiome },
    );
  };

  const handleRematchSameMap = () => {
    const drafts =
      lastDraftsRef.current.length > 0
        ? lastDraftsRef.current
        : buildUnitDraftsFromSlotLists(blueSlots, redSlots, false);
    const curDims = getGridDimensions(previewGrid);
    startMatchWithGrid(
      previewGrid,
      Math.max(curDims.width, curDims.height),
      mapSeed,
      lastWeatherRef.current,
      drafts,
      lastSpawnModeRef.current,
      { biome: lastBiomeRef.current },
    );
  };

  const handleRematchNewMap = () => {
    const newSeed = makeInitialSeed();
    const drafts =
      lastDraftsRef.current.length > 0
        ? lastDraftsRef.current
        : buildUnitDraftsFromSlotLists(blueSlots, redSlots, false);
    const dims = resolveArenaDimensions(mapSizePreset, drafts.length, newSeed);
    const newGrid = generateProceduralMap(dims, newSeed, arenaDensity, lastBiomeRef.current);
    const actualDims = getGridDimensions(newGrid);
    const maxDim = Math.max(actualDims.width, actualDims.height);
    setMapSize(maxDim);
    setMapSeed(newSeed);
    setPreviewGrid(newGrid);
    startMatchWithGrid(
      newGrid,
      maxDim,
      newSeed,
      lastWeatherRef.current,
      drafts,
      lastSpawnModeRef.current,
      { biome: lastBiomeRef.current },
    );
  };

  const handleBackToSetup = () => {
    clearScheduledTimeouts();
    setPinnedUnitId(null);
    setActiveDicePopup(null);
    setIsAnimating(false);
    setExhibitionAiVsAi(false);
    setUnitAutoPersonas({});
    setUnitAutoPersonaTargets({});
    setCombatPaused(false);
    setAutoMenuOpen(false);
    setDeploymentDistrict(null);
    setFloatingTexts([]);
    sceneRef.current?.setAimLine(null);
    audioEngine.play('select');
    if (runState?.completedRun || runState?.failedRun) {
      saveRunState(null);
      setRunState(null);
    }
    if (towerState?.failed) {
      saveTowerState(null);
      setTowerState(null);
    }
    setInRunMatch(false);
    setInTowerMatch(false);
    setGameState((prev) => ({
      ...prev,
      phase: 'setup',
      units: [],
      winner: null,
    }));
  };

  const handleToggleMute = () => {
    const nextMuted = audioEngine.toggleMute();
    setMuted(nextMuted);
    if (!nextMuted) audioEngine.play('select');
  };

  const handleToggleCombatPause = () => {
    audioEngine.play('select');
    setCombatPaused((prev) => !prev);
  };

  const handleSelectCombatSpeed = (speed: CombatSpeed) => {
    audioEngine.play('select');
    setCombatSpeed(speed);
    if (combatPaused) {
      setCombatPaused(false);
    }
    try {
      window.localStorage.setItem('tactical_combat_speed', String(speed));
    } catch {
      // Ignore storage access failures
    }
  };

  const handleSelectUnitAutoPersona = (
    unitId: string,
    personaId: AiPersonaId,
    targetAllyId?: string | null,
  ) => {
    audioEngine.play('select');
    if (getActiveUnit(gameStateRef.current)?.id === unitId) {
      setSelectedAction(null);
    }
    setUnitAutoPersonas((prev) => ({ ...prev, [unitId]: personaId }));
    setUnitAutoPersonaTargets((prev) => {
      const next = { ...prev };
      if (
        personaSupportsTargetAlly(personaId) &&
        targetAllyId &&
        targetAllyId !== unitId
      ) {
        next[unitId] = targetAllyId;
      } else {
        delete next[unitId];
      }
      return next;
    });
  };

  const handleDisableUnitAuto = (unitId: string) => {
    audioEngine.play('select');
    setUnitAutoPersonas((prev) => {
      if (!(unitId in prev)) return prev;
      const next = { ...prev };
      delete next[unitId];
      return next;
    });
    setUnitAutoPersonaTargets((prev) => {
      if (!(unitId in prev)) return prev;
      const next = { ...prev };
      delete next[unitId];
      return next;
    });
  };

  const handleSelectAction = (mode: SelectedActionMode) => {
    audioEngine.play('select');
    // If pure self-target skill, execute immediately on click!
    if (mode?.type === 'skill' && activeUnit && activeUnit.team === 'blue') {
      const skill = getUnitSkillById(activeUnit, mode.skillId, inCampaignOrTower);
      if (skill && skill.targetType === 'self') {
        const prev = getSkillPreview(
          gameState,
          activeUnit,
          skill,
          activeUnit.x,
          activeUnit.z,
          skillExecOptions,
        );
        if (!prev.valid) return;
        const res = executeSkill(
          gameState,
          activeUnit.id,
          skill.id,
          activeUnit.x,
          activeUnit.z,
          skillExecOptions,
        );
        const updatedSelf = getActiveUnit(res.state);
        const shouldSelectMove =
          Boolean(skill.grantsFullMove || skill.grantsMoveTiles) &&
          Boolean(updatedSelf && getAvailableMoveTiles(updatedSelf) > 0);
        setSelectedAction(shouldSelectMove ? { type: 'move' } : null);
        if (combatPausedRef.current) setCombatPaused(false);
        applyResolution(res);
        return;
      }
    }
    setSelectedAction(mode);
  };

  const handleEndTurn = () => {
    if (isAnimating) return;
    if (combatPausedRef.current) setCombatPaused(false);
    const res = endUnitTurn(gameState);
    applyResolution(res);
  };

  // Hover Tooltip Calculations
  const hoveredTileData = hoveredCoord
    ? gameState.grid[hoveredCoord.z]?.[hoveredCoord.x]
    : undefined;
  const hoveredUnitData = hoveredCoord
    ? isTileOccupiedByUnit(hoveredCoord.x, hoveredCoord.z, gameState.units)
    : undefined;
  const pinnedUnitData = pinnedUnitId
    ? gameState.units.find((u) => u.id === pinnedUnitId && u.alive)
    : undefined;

  const activeSkillDef =
    activeUnit && selectedAction?.type === 'skill'
      ? getUnitSkillById(activeUnit, selectedAction.skillId, inCampaignOrTower)
      : undefined;

  const hoverSkillPreview: SkillPreview | undefined = useMemo(() => {
    if (
      gameState.phase !== 'combat' ||
      isActiveUnitAuto ||
      !activeUnit ||
      activeUnit.team !== 'blue' ||
      !activeSkillDef ||
      !hoveredCoord
    ) {
      return undefined;
    }
    return getSkillPreview(
      gameState,
      activeUnit,
      activeSkillDef,
      hoveredCoord.x,
      hoveredCoord.z,
      skillExecOptions,
    );
  }, [gameState, activeUnit, activeSkillDef, hoveredCoord, isActiveUnitAuto, skillExecOptions]);

  // Project floating texts to screen using nearest unit or grid fallback
  const getScreenForGrid = (gx: number, gz: number): { x: number; y: number } | null => {
    const unitAt = isTileOccupiedByUnit(gx, gz, gameState.units);
    if (unitAt && projectedPositions[unitAt.id]) {
      return {
        x: projectedPositions[unitAt.id].screenX,
        y: projectedPositions[unitAt.id].screenY,
      };
    }
    const w = window.innerWidth / 2;
    const h = window.innerHeight / 2;
    const halfX = (gameState.mapWidth - 1) / 2;
    const halfZ = (gameState.mapHeight - 1) / 2;
    return {
      x: w + (gx - halfX) * 32,
      y: h + (gz - halfZ) * 20 - 30,
    };
  };

  const isCombatScreen =
    gameState.phase === 'combat' || gameState.phase === 'gameover';

  const showRunRewardModal =
    gameState.phase === 'gameover' &&
    gameState.winner === 'blue' &&
    inRunMatch &&
    Boolean(runState?.active) &&
    Boolean(runState?.awaitingReward) &&
    !runState?.completedRun;

  const showTowerSummaryModal =
    gameState.phase === 'gameover' &&
    gameState.winner === 'blue' &&
    inTowerMatch &&
    Boolean(towerState?.active) &&
    Boolean(towerState?.awaitingSummary);

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#0c0b0e]">
      {/* Isolated WebGL Canvas Mount */}
      <div ref={canvasMountRef} className="fixed inset-0 z-0" />

      {/* Overhead Screen-Projected Token HP/PM Bars & Floating Texts */}
      {isCombatScreen && (
        <div className="pointer-events-none fixed inset-0 z-10 overflow-hidden">
          {gameState.units
            .filter((u) => u.alive)
            .map((u) => {
              const pos = projectedPositions[u.id];
              if (!pos) return null;
              const isBlue = u.team === 'blue';
              const isActive = u.id === activeUnit?.id;
              const hpPct = Math.max(0, Math.round((u.hp / u.maxHp) * 100));
              const pmPct = u.maxPm > 0 ? Math.max(0, Math.round((u.pm / u.maxPm) * 100)) : 0;
              const isMarked = Boolean(u.status.markedByUnitId);
              const isIncapacitated =
                u.status.stunnedTurns > 0 ||
                u.status.paralyzedTurns > 0 ||
                u.status.petrifiedTurns > 0;
              const hasGuard =
                u.status.guardStanceTurns > 0 || u.status.shieldBlockActive;
              const hasAnyTag =
                isMarked ||
                u.status.bulwarkTurns > 0 ||
                u.status.unyieldingTurns > 0 ||
                u.status.blessedTurns > 0 ||
                u.status.dodgingTurns > 0 ||
                u.status.camouflagedTurns > 0 ||
                u.status.fortressTurns > 0 ||
                u.status.riposteTurns > 0 ||
                hasGuard ||
                u.status.agileRetreatTurns > 0 ||
                u.status.burnTurns > 0 ||
                u.status.bleedTurns > 0 ||
                u.status.poisonTurns > 0 ||
                u.status.rootedTurns > 0 ||
                u.status.slowedTurns > 0 ||
                u.status.blindTurns > 0 ||
                u.status.fearedTurns > 0 ||
                u.status.disarmedTurns > 0 ||
                u.status.tauntTurns > 0 ||
                u.status.shieldStrippedTurns > 0 ||
                u.status.statDebuffTurns > 0 ||
                u.status.viscousTurns > 0 ||
                (u.status.rotTurns ?? 0) > 0 ||
                (u.status.corrodedRdTurns ?? 0) > 0 ||
                (u.status.evasionDebuffTurns ?? 0) > 0 ||
                (u.status.cocoonTurns ?? 0) > 0 ||
                u.physicalRdShred > 0 ||
                u.status.prone ||
                u.status.hiddenTurns > 0 ||
                u.needsReload ||
                u.status.vigorTurns > 0 ||
                u.status.magicShieldTurns > 0 ||
                u.status.concentrateTurns > 0 ||
                u.status.blessingTurns > 0 ||
                u.status.agiUpTurns > 0 ||
                u.status.agiDownTurns > 0 ||
                u.status.warcryTurns > 0 ||
                u.status.coinFlipTurns > 0 ||
                u.status.gunslingerPanicTurns > 0 ||
                u.status.sandBlindTurns > 0 ||
                u.status.assistedFleeTurns > 0 ||
                u.status.assistedDcBonus > 0 ||
                Boolean(u.untargetable) ||
                isIncapacitated;

              const plateCode = u.isEscortNpc
                ? u.npcRescued
                  ? 'RES'
                  : 'CAT'
                : u.isMonster
                  ? getArchetypeDisplayName(u.unitClass).slice(0, 3).toUpperCase()
                  : PROFESSION_DEFINITIONS[resolveProfessionId(u.profession)].name
                      .slice(0, 3)
                      .toUpperCase();

              return (
                <div
                  key={u.id}
                  style={{
                    transform: `translate3d(${pos.screenX}px, ${pos.screenY}px, 0) translate(-50%, -100%)`,
                  }}
                  className="absolute top-0 left-0 flex flex-col items-center gap-0.5"
                >
                  {hasAnyTag && (
                    <div className="flex flex-wrap justify-center items-center gap-0.5 text-[9px] font-bold">
                      {u.untargetable && (
                        <span
                          className={`rounded px-1 text-[#14100d] ${
                            u.isEscortNpc && !u.npcRescued ? 'bg-amber-400' : 'bg-emerald-400'
                          }`}
                        >
                          {u.isEscortNpc && !u.npcRescued ? 'CATIVO' : 'INALVEJ.'}
                        </span>
                      )}
                      {isMarked && (
                        <span className="rounded bg-amber-500 px-1 text-[#14100d]">
                          MARCADO
                        </span>
                      )}
                      {u.status.hiddenTurns > 0 && (
                        <span className="rounded bg-violet-400 px-1 text-[#14100d]">
                          OCULTO
                        </span>
                      )}
                      {u.needsReload && (
                        <span className="rounded bg-amber-600 px-1 text-white">
                          RECARR.
                        </span>
                      )}
                      {u.status.vigorTurns > 0 && (
                        <span className="rounded bg-amber-400 px-1 text-[#14100d]">
                          VIGOR
                        </span>
                      )}
                      {u.status.magicShieldTurns > 0 && (
                        <span className="rounded bg-indigo-400 px-1 text-[#14100d]">
                          ESC.MÁG
                        </span>
                      )}
                      {u.status.concentrateTurns > 0 && (
                        <span className="rounded bg-emerald-300 px-1 text-[#14100d]">
                          CONC.
                        </span>
                      )}
                      {u.status.blessingTurns > 0 && (
                        <span className="rounded bg-yellow-300 px-1 text-[#14100d]">
                          BÊNÇÃO
                        </span>
                      )}
                      {u.status.agiUpTurns > 0 && (
                        <span className="rounded bg-cyan-300 px-1 text-[#14100d]">
                          +AGI
                        </span>
                      )}
                      {u.status.agiDownTurns > 0 && (
                        <span className="rounded bg-cyan-700 px-1 text-white">
                          -AGI
                        </span>
                      )}
                      {u.status.warcryTurns > 0 && (
                        <span className="rounded bg-amber-300 px-1 text-[#14100d]">
                          GRITO
                        </span>
                      )}
                      {u.status.coinFlipTurns > 0 && (
                        <span className="rounded bg-yellow-400 px-1 text-[#14100d]">
                          CARA
                        </span>
                      )}
                      {u.status.gunslingerPanicTurns > 0 && (
                        <span className="rounded bg-rose-400 px-1 text-[#14100d]">
                          PÂNICO
                        </span>
                      )}
                      {(u.status.assistedFleeTurns > 0 || u.status.assistedDcBonus > 0) && (
                        <span className="rounded bg-emerald-300 px-1 text-[#14100d]">
                          COBERT.
                        </span>
                      )}
                      {u.status.fortressTurns > 0 && (
                        <span className="rounded bg-amber-300 px-1 text-[#14100d]">
                          FORTAL.
                        </span>
                      )}
                      {u.status.bulwarkTurns > 0 && (
                        <span className="rounded bg-amber-400 px-1 text-[#14100d]">
                          BALUARTE
                        </span>
                      )}
                      {hasGuard && (
                        <span className="rounded bg-stone-300 px-1 text-[#14100d]">
                          GUARD.
                        </span>
                      )}
                      {u.status.riposteTurns > 0 && (
                        <span className="rounded bg-yellow-300 px-1 text-[#14100d]">
                          RIPOST.
                        </span>
                      )}
                      {u.status.unyieldingTurns > 0 && (
                        <span className="rounded bg-emerald-400 px-1 text-[#14100d]">
                          INABAL.
                        </span>
                      )}
                      {u.status.blessedTurns > 0 && (
                        <span className="rounded bg-sky-300 px-1 text-[#14100d]">
                          +2 ESQ
                        </span>
                      )}
                      {(u.status.dodgingTurns > 0 || u.status.agileRetreatTurns > 0) && (
                        <span className="rounded bg-stone-200 px-1 text-[#14100d]">
                          ESQUIVA
                        </span>
                      )}
                      {u.status.camouflagedTurns > 0 && (
                        <span className="rounded bg-lime-400 px-1 text-[#14100d]">
                          CAMUF.
                        </span>
                      )}
                      {u.status.tauntTurns > 0 && (
                        <span className="rounded bg-orange-300 px-1 text-[#14100d]">
                          PROVOC.
                        </span>
                      )}
                      {u.status.disarmedTurns > 0 && (
                        <span className="rounded bg-rose-300 px-1 text-[#14100d]">
                          DESARM.
                        </span>
                      )}
                      {u.status.shieldStrippedTurns > 0 && (
                        <span className="rounded bg-rose-400 px-1 text-[#14100d]">
                          -ESCUDO
                        </span>
                      )}
                      {u.status.statDebuffTurns > 0 && (
                        <span className="rounded bg-purple-400 px-1 text-[#14100d]">
                          PRAGA
                        </span>
                      )}
                      {u.status.burnTurns > 0 && (
                        <span className="rounded bg-orange-600 px-1 text-white">
                          FOGO
                        </span>
                      )}
                      {u.status.bleedTurns > 0 && (
                        <span className="rounded bg-rose-600 px-1 text-white">
                          SANGR.
                        </span>
                      )}
                      {u.status.poisonTurns > 0 && (
                        <span className="rounded bg-emerald-600 px-1 text-white">
                          VENENO
                        </span>
                      )}
                      {u.status.rootedTurns > 0 && (
                        <span className="rounded bg-cyan-400 px-1 text-[#14100d]">
                          ENRAIZ.
                        </span>
                      )}
                      {u.status.slowedTurns > 0 && (
                        <span className="rounded bg-sky-400 px-1 text-[#14100d]">
                          LENTO
                        </span>
                      )}
                      {(u.status.blindTurns > 0 || u.status.sandBlindTurns > 0) && (
                        <span className="rounded bg-stone-500 px-1 text-white">
                          CEGO
                        </span>
                      )}
                      {u.status.fearedTurns > 0 && (
                        <span className="rounded bg-fuchsia-400 px-1 text-[#14100d]">
                          MEDO
                        </span>
                      )}
                      {u.physicalRdShred > 0 && (
                        <span className="rounded bg-lime-300 px-1 text-[#14100d]">
                          -{u.physicalRdShred} RD
                        </span>
                      )}
                      {u.status.viscousTurns > 0 && (
                        <span className="rounded bg-lime-500 px-1 text-[#14100d]">
                          VISCOSO
                        </span>
                      )}
                      {(u.status.rotTurns ?? 0) > 0 && (
                        <span className="rounded bg-lime-800 px-1 text-lime-100">
                          PODRE
                        </span>
                      )}
                      {(u.status.corrodedRdTurns ?? 0) > 0 && (u.status.corrodedRdAmount ?? 0) > 0 && (
                        <span className="rounded bg-emerald-400 px-1 text-[#14100d]">
                          -{u.status.corrodedRdAmount} RD
                        </span>
                      )}
                      {(u.status.evasionDebuffTurns ?? 0) > 0 && (u.status.evasionDebuffAmount ?? 0) > 0 && (
                        <span className="rounded bg-amber-400 px-1 text-[#14100d]">
                          -{u.status.evasionDebuffAmount} ESQ
                        </span>
                      )}
                      {(u.status.cocoonTurns ?? 0) > 0 && (
                        <span className="rounded bg-emerald-500 px-1 text-[#14100d]">
                          CASULO
                        </span>
                      )}
                      {u.status.prone && (
                        <span className="rounded bg-orange-400 px-1 text-[#14100d]">
                          CAÍDO
                        </span>
                      )}
                      {isIncapacitated && (
                        <span className="rounded bg-rose-600 px-1 text-white">
                          ATORD.
                        </span>
                      )}
                    </div>
                  )}
                  <div
                    className={`w-14 rounded border px-1 py-0.5 bg-[#14100d]/92 ${
                      isActive
                        ? isBlue
                          ? 'border-sky-400'
                          : 'border-amber-400'
                        : 'border-[#4a3723]'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[9px] font-bold leading-none font-mono tabular-nums text-[#efe6d5] mb-0.5">
                      <span>{plateCode}</span>
                      <span>{u.hp}</span>
                    </div>
                    <div className="h-1.5 w-full rounded-sm bg-[#271d14] overflow-hidden">
                      <div
                        className={`h-full transition-all duration-200 ${
                          isBlue ? 'bg-sky-400' : 'bg-rose-500'
                        }`}
                        style={{ width: `${hpPct}%` }}
                      />
                    </div>
                    {u.maxPm > 0 && (
                      <div className="mt-0.5 h-0.5 w-full rounded-sm bg-[#271d14] overflow-hidden">
                        <div
                          className="h-full bg-indigo-400 transition-all duration-200"
                          style={{ width: `${pmPct}%` }}
                        />
                      </div>
                    )}
                  </div>
                </div>
              );
            })}

          {floatingTexts.map((ft) => {
            const screen = getScreenForGrid(ft.x, ft.z);
            if (!screen) return null;
            const isDodgeNotice = /^ESQUIVOU/i.test(ft.text);
            const dmgMatch = ft.text.match(/^(-\d+)(.*)$/);
            const isDamageNotice = Boolean(dmgMatch);
            const stackIdx = ft.stackIndex ?? 0;
            const stackOffsetY = stackIdx * 48;
            const stackOffsetX = stackIdx === 0 ? 0 : stackIdx % 2 === 1 ? 18 : -18;

            const floatAnimStyle = {
              animationDuration: `${(4.3 / combatSpeed).toFixed(2)}s`,
              animationPlayState: combatPaused ? ('paused' as const) : ('running' as const),
            };

            if (isDodgeNotice) {
              return (
                <div
                  key={ft.id}
                  style={{
                    left: screen.x + stackOffsetX,
                    top: screen.y - 40 - stackOffsetY,
                    ...floatAnimStyle,
                  }}
                  className="animate-float-damage absolute z-10 text-center whitespace-nowrap"
                >
                  <div className="inline-flex flex-col items-center rounded-xl border border-sky-300/55 bg-gradient-to-b from-sky-200/24 via-sky-900/38 to-slate-950/52 px-3.5 py-1.5 backdrop-blur-md backdrop-saturate-150 shadow-[inset_0_1px_0_rgba(255,255,255,0.45),inset_0_-1px_0_rgba(56,189,248,0.22),0_10px_28px_rgba(2,12,27,0.58)]">
                    <span className="font-display text-base sm:text-lg font-black uppercase tracking-wider text-sky-200 leading-none drop-shadow-[0_2px_6px_rgba(2,12,27,0.9)]">
                      ESQUIVOU
                    </span>
                    {ft.subtext && (
                      <span className="mt-0.5 font-mono text-[10px] font-semibold text-sky-100/90 tabular-nums drop-shadow-[0_1px_3px_rgba(0,0,0,0.85)]">
                        {ft.subtext}
                      </span>
                    )}
                  </div>
                </div>
              );
            }

            if (isDamageNotice && dmgMatch) {
              const dmgNumber = dmgMatch[1];
              const dmgRest = dmgMatch[2]?.trim();
              return (
                <div
                  key={ft.id}
                  style={{
                    left: screen.x + stackOffsetX,
                    top: screen.y - 42 - stackOffsetY,
                    ...floatAnimStyle,
                  }}
                  className="animate-float-damage absolute z-10 text-center whitespace-nowrap"
                >
                  <div
                    className={`inline-flex flex-col items-center rounded-xl border px-3.5 py-1.5 backdrop-blur-md backdrop-saturate-150 ${
                      ft.isCrit
                        ? 'border-amber-200/70 bg-gradient-to-b from-amber-200/28 via-amber-900/42 to-slate-950/55 shadow-[inset_0_1px_0_rgba(255,255,255,0.52),inset_0_-1px_0_rgba(251,191,36,0.35),0_10px_30px_rgba(24,14,2,0.65)]'
                        : 'border-rose-300/50 bg-gradient-to-b from-rose-200/22 via-rose-950/42 to-slate-950/56 shadow-[inset_0_1px_0_rgba(255,255,255,0.42),inset_0_-1px_0_rgba(244,63,94,0.28),0_10px_28px_rgba(20,4,8,0.62)]'
                    }`}
                  >
                    <div className="flex items-baseline gap-1.5 leading-none">
                      <span
                        className={`font-mono font-black tabular-nums drop-shadow-[0_2px_6px_rgba(0,0,0,0.92)] ${
                          ft.isCrit
                            ? 'text-2xl sm:text-3xl text-amber-200'
                            : 'text-xl sm:text-2xl text-rose-300'
                        }`}
                      >
                        {dmgNumber}
                      </span>
                      <span
                        className={`font-display text-[11px] font-black uppercase tracking-wider drop-shadow-[0_1px_4px_rgba(0,0,0,0.88)] ${
                          ft.isCrit ? 'text-amber-100' : 'text-rose-100'
                        }`}
                      >
                        {ft.isCrit ? 'CRÍTICO' : 'DANO'}
                      </span>
                    </div>
                    {(dmgRest || ft.subtext) && (
                      <span className="mt-0.5 text-[10px] font-semibold text-amber-100/90 drop-shadow-[0_1px_3px_rgba(0,0,0,0.85)]">
                        {[dmgRest, ft.subtext].filter(Boolean).join(' · ')}
                      </span>
                    )}
                  </div>
                </div>
              );
            }

            return (
              <div
                key={ft.id}
                style={{
                  left: screen.x + stackOffsetX,
                  top: screen.y - 32 - stackOffsetY,
                  color: ft.color,
                  ...floatAnimStyle,
                }}
                className="animate-float-damage absolute z-10 font-bold text-center whitespace-nowrap"
              >
                <div className="inline-flex flex-col items-center rounded-xl border border-white/32 bg-gradient-to-b from-white/20 via-slate-900/38 to-slate-950/52 px-3 py-1 backdrop-blur-md backdrop-saturate-150 shadow-[inset_0_1px_0_rgba(255,255,255,0.4),0_8px_24px_rgba(0,0,0,0.55)]">
                  <div
                    className={`drop-shadow-[0_2px_4px_rgba(0,0,0,0.9)] ${
                      ft.isCrit ? 'text-base tracking-wide font-display' : 'text-xs sm:text-sm'
                    }`}
                  >
                    {ft.text}
                  </div>
                  {ft.subtext && (
                    <div className="mt-0.5 text-[10px] font-semibold text-amber-100/90 drop-shadow-[0_1px_3px_rgba(0,0,0,0.85)]">
                      {ft.subtext}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Setup Screen */}
      {gameState.phase === 'setup' && (
        <SetupOverlay
          mapSizePreset={mapSizePreset}
          mapDimensions={mapDimensions}
          arenaBiome={arenaBiome}
          arenaDensity={arenaDensity}
          arenaSpawnMode={arenaSpawnMode}
          weather={weather}
          blueSlots={blueSlots}
          redSlots={redSlots}
          muted={muted}
          savedRun={runState}
          savedTower={towerState}
          towerRecord={towerRecord}
          metaProgress={metaProgress}
          onChangeMapSizePreset={handleChangeMapSizePreset}
          onChangeArenaBiome={handleChangeArenaBiome}
          onChangeArenaDensity={handleChangeArenaDensity}
          onChangeArenaSpawnMode={(mode) => {
            audioEngine.play('select');
            setArenaSpawnMode(mode);
          }}
          onChangeWeather={handleChangeWeather}
          onRerollMap={handleRerollMap}
          onChangeTeamSize={handleChangeTeamSize}
          onChangeTeamSlot={handleChangeTeamSlot}
          onApplyPreset={handleApplyPreset}
          onStartCombat={handleStartCombat}
          onRandomCombat={handleRandomCombat}
          onAutoCombat={handleAutoCombat}
          onStartNewRun={handleStartNewRun}
          onContinueRun={handleContinueRun}
          onAbandonRun={handleAbandonRun}
          onStartNewTower={handleStartNewTower}
          onContinueTower={handleContinueTower}
          onAbandonTower={handleAbandonTower}
          onOpenVillage={handleOpenVillage}
          onToggleMute={handleToggleMute}
        />
      )}

      {/* Vila dos Fragmentos de Glória (Meta-Progression) */}
      {gameState.phase === 'village' && (
        <VillageModal
          metaProgress={metaProgress}
          onUpgradeBuilding={handleUpgradeVillageBuilding}
          onBack={handleBackToSetup}
        />
      )}

      {/* Act 1 Hub: 4 Biome Districts (10-Stage Track), Camp & Reserve, Blacksmith & Market */}
      {gameState.phase === 'act1_hub' && runState?.active && (
        <Act1HubScreen
          run={runState}
          metaProgress={metaProgress}
          muted={muted}
          onPrepareMission={handlePrepareMission}
          onTriggerStage={handleTriggerDistrictStage}
          onResolveEventChoice={handleResolveDistrictEventChoice}
          onDismissEventResult={handleDismissDistrictEventResult}
          onFinishStageRest={handleFinishStageRest}
          onFinishStageMarket={handleFinishStageMarket}
          onToggleDeployHero={handleToggleDeployHero}
          onSetHeroAutoPersona={handleSetHeroAutoPersonaInRun}
          onEquipItem={handleEquipItemInRun}
          onCampRest={handleCampShortRest}
          onCampTrain={handleCampTraining}
          onUsePotionOutside={handleUsePotionOutsideCombat}
          onInvestSkill={handleInvestSkillPointInRun}
          onInvestAttribute={handleInvestAttributePointInRun}
          onRespecHero={handleRespecHeroInRun}
          onUseSkillManual={handleUseSkillManualInRun}
          onBuyMarketOffer={handleBuyMarketOfferInRun}
          onResetMarketOffers={handleResetMarketOffersInRun}
          onSellItem={handleSellItemInBlacksmith}
          onImbueItem={handleImbueItemInBlacksmith}
          onRefineItem={handleRefineItemInBlacksmith}
          onToggleMute={handleToggleMute}
          onReturnToMenu={handleBackToSetup}
          onAbandonRun={runState.campaignMode ? handleAbandonWithLegacy : handleAbandonRun}
          onRetireAdventurers={handleRetireAdventurers}
          onStartAct1March={handleStartAct1March}
          onAdvanceToAct1Payon={handleAdvanceToAct1Payon}
          onStartCampaignNode={handleStartCampaignNode}
          onResolveBifurcation={handleResolveBifurcation}
          onRecruitOutpostHero={handleRecruitOutpostHero}
          onCompleteOutpost={handleCompleteOutpost}
          onStartSideContract={handleStartSideContract}
          onDispatchWorkContract={handleDispatchWorkContract}
          onTransferBackpackEntry={handleTransferBackpackEntry}
          onUseConsumableOutside={handleUseConsumableOutsideCombat}
          onStartMiniActStage={handleStartMiniActStage}
          onAbortMiniAct={handleAbortMiniAct}
          onWithdrawSpiritualItem={handleWithdrawSpiritualItem}
          onDepositSpiritualItem={handleDepositSpiritualItem}
          onClaimLegacyItem={handleClaimLegacyItem}
          onStoreLegacyToChest={handleStoreLegacyToChest}
          onDiscardLegacyItem={handleDiscardLegacyItem}
          onRewindCheckpoint={handleRewindToCheckpoint}
          onAbandonWithLegacy={handleAbandonWithLegacy}
        />
      )}

      {/* Interactive Road Lore Event Modal (after Nodes 1, 3, and 5) */}
      {gameState.phase === 'act1_hub' &&
        runState?.active &&
        runState.pendingRoadEventId &&
        !runState.awaitingReward &&
        (() => {
          const roadEvent = getRoadEventById(runState.pendingRoadEventId);
          if (!roadEvent) return null;
          return (
            <RoadEventModal
              event={roadEvent}
              rosterCount={runState.reserveSquad.length}
              onSelectChoice={handleResolveRoadEventChoice}
            />
          );
        })()}

      {/* Act 1 Pre-Combat Tactical Deployment Screen */}
      {gameState.phase === 'deployment' &&
        runState?.active &&
        deploymentDistrict &&
        deploymentContext && (
          <DeploymentScreen
            run={runState}
            metaProgress={metaProgress}
            districtId={deploymentDistrict}
            card={deploymentContext.card}
            threatLevel={deploymentContext.threatLevel}
            missionGrid={deploymentContext.grid}
            onToggleDeployHero={handleToggleDeployHero}
            onUsePotionOutside={handleUsePotionOutsideCombat}
            onRerollDeploymentMap={() => {
              audioEngine.play('dice');
              setDeploymentSeed(makeInitialSeed());
            }}
            onBackToHub={() => {
              audioEngine.play('select');
              setGameState((prev) => ({ ...prev, phase: 'act1_hub' }));
            }}
            onLaunchCombat={handleLaunchDeploymentCombat}
          />
        )}

      {/* Endless Tower Hub (Next Floor Preview, Roster, Skill Trees, Gear, 3-Floor Pause, Memorial) */}
      {gameState.phase === 'tower_hub' && towerState?.active && (
        <TowerHubScreen
          tower={towerState}
          record={towerRecord}
          muted={muted}
          onToggleDeploy={(id) => {
            audioEngine.play('select');
            setTowerState(toggleDeployHeroInTower(towerState, id));
          }}
          onSetHeroAutoPersona={(id, personaId, targetId) => {
            audioEngine.play('select');
            setTowerState(setHeroAutoPersonaInTower(towerState, id, personaId, targetId));
          }}
          onInvestSkill={(id, sk) => {
            const next = investSkillPointInTower(towerState, id, sk);
            if (next !== towerState) {
              audioEngine.play('level_up');
              setTowerState(next);
            }
          }}
          onInvestAttribute={(id, attr) => {
            const next = investAttributePointInTower(towerState, id, attr);
            if (next !== towerState) {
              audioEngine.play('level_up');
              setTowerState(next);
            }
          }}
          onRespecHero={(id) => {
            const next = respecHeroInTower(towerState, id);
            if (next !== towerState) {
              audioEngine.play('select');
              setTowerState(next);
            }
          }}
          onUseSkillManual={(id) => {
            const next = useSkillManualInTower(towerState, id);
            if (next !== towerState) {
              audioEngine.play('level_up');
              setTowerState(next);
            }
          }}
          onEquipItem={(id, slot, targetUidOrNone) => {
            audioEngine.play('equip_item');
            setTowerState(equipItemInTower(towerState, id, slot, targetUidOrNone));
          }}
          onTransferBackpackEntry={(fromId, toId, entryId) => {
            const next = transferBackpackEntryInTower(towerState, fromId, toId, entryId);
            if (next !== towerState) {
              audioEngine.play('select');
              setTowerState(next);
            }
          }}
          onUseConsumableOutside={(id, consumableId) => {
            const next = useConsumableOutsideCombatInTower(towerState, id, consumableId);
            if (next !== towerState) {
              audioEngine.play('use_potion');
              setTowerState(next);
            }
          }}
          onUsePotion={(id) => {
            const next = usePotionOutsideCombatInTower(towerState, id);
            if (next !== towerState) {
              audioEngine.play('use_potion');
              setTowerState(next);
            }
          }}
          onBuyMarketOffer={(offerId) => {
            const next = buyTowerMarketOffer(towerState, offerId);
            if (next !== towerState) {
              audioEngine.play('shop_coin');
              setTowerState(next);
            }
          }}
          onResetMarketOffers={() => {
            const next = resetTowerMarketOffers(towerState);
            if (next !== towerState) {
              audioEngine.play('dice');
              setTowerState(next);
            }
          }}
          onSellItem={(uid) => {
            const next = sellItemInTowerBlacksmith(towerState, uid);
            if (next !== towerState) {
              audioEngine.play('shop_coin');
              setTowerState(next);
            }
          }}
          onImbueItem={(uid, el) => {
            const next = imbueItemInTower(towerState, uid, el);
            if (next !== towerState) {
              audioEngine.play('blacksmith_forge');
              setTowerState(next);
            }
          }}
          onRefineItem={(uid) => {
            const next = refineItemInTower(towerState, uid);
            if (next !== towerState) {
              audioEngine.play(next.lastRefineResult?.success ? 'blacksmith_forge' : 'ui_error');
              setTowerState(next);
            }
          }}
          onHealAtPause={(mode, id) => {
            const next = healAtTowerPause(towerState, mode, id);
            if (next !== towerState) {
              audioEngine.play('heal');
              setTowerState(next);
            }
          }}
          onFinishPause={() => {
            audioEngine.play('select');
            setTowerState(finishTowerPause(towerState));
          }}
          onEnterNextFloor={() => launchTowerFloorCombat(towerState)}
          onToggleMute={handleToggleMute}
          onBackToMenu={handleBackToSetup}
          onAbandonTower={handleAbandonTower}
        />
      )}

      {/* Initial Recruitment Draft (4 Contract Points for Campaign / 200 Gold for Tower) */}
      {gameState.phase === 'recruit_draft' && recruitDraftSession && (
        <RecruitDraftScreen
          mode={recruitDraftSession.mode}
          candidates={recruitDraftSession.candidates}
          budget={
            recruitDraftSession.mode === 'tower'
              ? RECRUIT_STARTING_GOLD
              : CAMPAIGN_RECRUIT_CONTRACT_POINTS
          }
          pendingLegacyCount={
            recruitDraftSession.mode === 'act1'
              ? (metaProgress.pendingLegacyItems?.length ?? 0)
              : 0
          }
          metaBonusGold={
            recruitDraftSession.mode === 'act1'
              ? ((metaProgress.buildings.mercenaryTavern ?? 0) >= 3 ? 10 : 0) +
                getRelicSanctuaryBonuses(metaProgress).extraGold
              : 0
          }
          onConfirm={handleConfirmRecruitDraft}
          onCancel={handleCancelRecruitDraft}
        />
      )}

      {/* Intermediate Profession, Skill Tree & Equipment Customization Screen */}
      {gameState.phase === 'customize' && (
        <CustomizeOverlay
          drafts={customDrafts}
          isAutoCombat={exhibitionAiVsAi}
          runState={inRunMatch ? runState : null}
          spawnMode={arenaSpawnMode}
          onChangeSpawnMode={(mode) => {
            audioEngine.play('select');
            setArenaSpawnMode(mode);
          }}
          onUpdateDraft={handleUpdateDraft}
          onRandomizeAllCoherent={handleRandomizeAllCoherent}
          onResetRecommendedAll={handleResetRecommendedAll}
          onInvestSkillInRun={handleInvestSkillPointInRun}
          onInvestAttributeInRun={handleInvestAttributePointInRun}
          onRespecHeroInRun={handleRespecHeroInRun}
          onUseSkillManualInRun={handleUseSkillManualInRun}
          onBack={handleBackToSetup}
          onConfirmStart={handleConfirmCustomStart}
        />
      )}

      {/* Combat HUD */}
      {isCombatScreen && (
        <>
          <InitiativeBar
            round={gameState.round}
            runLabel={
              inTowerMatch && towerState
                ? `TORRE · ANDAR ${towerState.floor}${
                    towerState.currentFloorSpec.isBossFloor
                      ? ' (CHEFE)'
                      : towerState.floor === 1
                        ? ` · ${towerState.currentFloorSpec.threatRating}`
                        : ''
                  }`
                : inRunMatch && runState?.campaignMode && gameState.contractRuntime
                  ? `CONTRATO · ${gameState.contractRuntime.title.toUpperCase()}`
                  : inRunMatch &&
                      runState?.campaignMode &&
                      runState.activeCampaignTarget?.kind === 'mini_act'
                    ? `MINI-ATO · ETAPA ${runState.activeMission?.miniActStage ?? 1}/2`
                    : inRunMatch && runState?.campaignMode && runState.activeCampaignTarget
                      ? `ATO ${runState.currentAct ?? 1} · ${
                          runState.campaignNodes?.find(
                            (n) => n.id === runState.activeCampaignTarget?.targetId,
                          )?.title ?? 'COMBATE'
                        }`
                    : inRunMatch && runState?.activeMission
                      ? `ATO 1 · ${
                          runState.districts[runState.activeMission.districtId]?.stages[
                            runState.activeMission.stageIndex
                          ]?.arena?.name ?? 'ARENA'
                        }`
                      : null
            }
            units={gameState.units}
            initiativeOrder={gameState.initiativeOrder}
            activeUnitId={activeUnit?.id}
            pinnedUnitId={pinnedUnitId}
            muted={muted}
            showLog={showLog}
            showAutoToggle={true}
            unitAutoPersonas={unitAutoPersonas}
            unitAutoPersonaTargets={unitAutoPersonaTargets}
            onFocusUnit={(u: CombatUnit) => {
              sceneRef.current?.focusTile(u.x, u.z, u.footprintSize);
              setPinnedUnitId(u.id);
              audioEngine.play('select');
            }}
            onToggleMute={handleToggleMute}
            onToggleLog={() => setShowLog((s) => !s)}
            onAutoMenuOpenChange={setAutoMenuOpen}
            onSelectUnitAutoPersona={handleSelectUnitAutoPersona}
            onDisableUnitAuto={handleDisableUnitAuto}
            onReturnToSetup={handleBackToSetup}
          />

          {/* Translucent Dark Frosted Contract Objective Tracker + Retreat/Extract Button */}
          {gameState.phase === 'combat' && gameState.contractRuntime && (
            <div className="pointer-events-auto fixed top-20 right-4 z-20 w-72 rounded-xl border border-amber-400/35 bg-black/45 backdrop-blur-sm px-3.5 py-2.5 text-xs text-[#f4efe6] shadow-xl space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                  {gameState.contractRuntime.title}
                </span>
                {gameState.contractRuntime.maxRounds && (
                  <span className="font-mono text-[10px] font-bold text-rose-300 tabular-nums">
                    Rodada {gameState.round}/{gameState.contractRuntime.maxRounds}
                  </span>
                )}
                {gameState.contractRuntime.surviveRounds && (
                  <span className="font-mono text-[10px] font-bold text-emerald-300 tabular-nums">
                    Sobreviva {Math.min(gameState.round, gameState.contractRuntime.surviveRounds)}/{gameState.contractRuntime.surviveRounds}
                  </span>
                )}
              </div>
              <p className="text-[11px] text-[#ded3bf] leading-snug">
                {gameState.contractRuntime.objectiveText}
              </p>
              <div className="flex flex-wrap gap-x-3 gap-y-1 font-mono text-[10px] text-amber-200 tabular-nums">
                {gameState.contractRuntime.kind === 'extraction' && (
                  <div className="flex flex-col gap-0.5">
                    <span>
                      Minérios Extraídos: {gameState.contractRuntime.cargoExtracted ?? 0}/
                      {gameState.contractRuntime.cargoTarget ?? 4}
                    </span>
                    <span className="text-amber-300/85">
                      Carregando: 2 slots · Diminuir Agilidade (-1 AGI / -1 ESQ)
                    </span>
                    <span className="text-sky-300/90">
                      {gameState.contractRuntime.firstCargoCollectedRound !== undefined
                        ? `Ondas Budget 3–4 ativas · Próx. Rodada ${gameState.contractRuntime.nextReinforcementRound ?? '-'}`
                        : 'Ondas Budget 3–4 iniciam 2 rodadas após o 1º pacote'}
                    </span>
                  </div>
                )}
                {gameState.contractRuntime.kind === 'sabotage' && (() => {
                  const cr = gameState.contractRuntime!;
                  if (cr.sabotageUnitMode) {
                    const total = cr.sabotageTotalUnits ?? 3;
                    const aliveTargets = gameState.units.filter(
                      (u) => u.alive && u.isSabotageTarget,
                    ).length;
                    const destroyed = Math.max(0, total - aliveTargets);
                    return (
                      <div className="flex flex-col gap-0.5">
                        <span>
                          Alvos Abatidos: {destroyed}/{total} (Ovos/Pupas reais)
                        </span>
                        <span className="text-emerald-300/90">
                          Impacto MVP: Escolta 4→2 e -15% PV máximo
                        </span>
                      </div>
                    );
                  }
                  return (
                    <span>
                      Alvos Destruídos:{' '}
                      {(cr.sabotageTargets ?? []).filter((t) => t.destroyed).length}/
                      {(cr.sabotageTargets ?? []).length}
                    </span>
                  );
                })()}
                {gameState.contractRuntime.kind === 'escort' && (
                  <span>
                    NPCs Salvos: {gameState.contractRuntime.escortEscapedCount ?? 0}/
                    {gameState.contractRuntime.escortTotalNpcs ?? 1}
                    {(gameState.contractRuntime.escortDeadCount ?? 0) > 0
                      ? ` · Caídos: ${gameState.contractRuntime.escortDeadCount}`
                      : ''}
                  </span>
                )}
                {gameState.contractRuntime.kind === 'rescue' && (() => {
                  const scout = gameState.units.find((u) => u.isEscortNpc);
                  const rescued = Boolean(scout?.npcRescued);
                  const alarmed = Boolean(gameState.contractRuntime?.rescueAlarmTriggered);
                  const hpPct = scout
                    ? Math.round((Math.max(0, scout.hp) / Math.max(1, scout.maxHp)) * 100)
                    : 100;
                  const tierLabel =
                    hpPct >= 100 ? 'Épico garantido' : hpPct > 50 ? 'Raro garantido' : 'Normal';
                  return (
                    <div className="flex flex-col gap-1">
                      <span className={rescued ? 'text-emerald-300' : 'text-amber-200'}>
                        {rescued
                          ? `Batedor: Resgatado (3 caselas/t · PV ${hpPct}% → ${tierLabel})`
                          : 'Batedor: Cativo — fique adjacente e gaste 1 PA para libertar'}
                      </span>
                      <span
                        className={
                          alarmed
                            ? 'text-red-300 font-semibold'
                            : 'text-amber-300/90'
                        }
                      >
                        {alarmed
                          ? 'Alarme: ATIVO — Ondas Budget 4–5 a cada 2 rodadas!'
                          : 'Alarme: Inativo — Cruzar metade inimiga ou libertar aciona a guarda'}
                      </span>
                    </div>
                  );
                })()}
                {gameState.contractRuntime.kind === 'defense' && (
                  <div className="flex flex-col gap-0.5">
                    <span>
                      Caixas Intactas:{' '}
                      {(gameState.contractRuntime.defenseCrates ?? []).filter((c) => !c.destroyed).length}/
                      {(gameState.contractRuntime.defenseCrates ?? []).length}
                    </span>
                    <span className="text-amber-300/90">
                      Ondas Budget 5–6 nas Rodadas 2 e 4
                    </span>
                  </div>
                )}
              </div>
              {gameState.contractRuntime.kind === 'rescue' &&
                !isActiveUnitAuto &&
                Boolean(canLiberateAdjacentRescueCaptive(gameState)) && (
                  <button
                    type="button"
                    disabled={isAnimating}
                    onClick={handleLiberateRescueCaptive}
                    className="w-full rounded-lg border border-emerald-400 bg-emerald-500/35 px-2.5 py-1.5 text-[11px] font-bold text-emerald-100 hover:bg-emerald-500/50 disabled:opacity-40 transition cursor-pointer"
                  >
                    Libertar Batedor (1 PA)
                  </button>
                )}
              {gameState.contractRuntime.canRetreat && (
                <button
                  type="button"
                  disabled={isAnimating}
                  onClick={handleRetreatFromContract}
                  className="w-full rounded-lg border border-emerald-400/55 bg-emerald-600/30 px-2.5 py-1.5 text-[11px] font-bold text-emerald-100 hover:bg-emerald-500/40 disabled:opacity-40 transition cursor-pointer"
                >
                  Recuar / Extrair Pela Zona Segura
                </button>
              )}
            </div>
          )}

          <TacticalTooltip
            hoveredTile={hoveredTileData}
            hoveredUnit={hoveredUnitData}
            pinnedUnit={pinnedUnitData}
            onUnpinUnit={() => setPinnedUnitId(null)}
            allUnits={gameState.units}
            selectedSkill={activeSkillDef}
            skillPreview={hoverSkillPreview}
            biome={gameState.biome}
            unitAutoPersonas={unitAutoPersonas}
            unitAutoPersonaTargets={unitAutoPersonaTargets}
            onSelectUnitAutoPersona={handleSelectUnitAutoPersona}
            onDisableUnitAuto={handleDisableUnitAuto}
            onAiMenuOpenChange={setTooltipAutoMenuOpen}
          />

          <CombatLogDrawer
            logs={gameState.logs}
            open={showLog}
            onClose={() => setShowLog(false)}
          />

          {gameState.phase === 'combat' && (
            <ActionDock
              activeUnit={activeUnit}
              allUnits={gameState.units}
              selectedAction={selectedAction}
              isAnimating={isAnimating}
              isAutoCombat={isActiveUnitAuto}
              autoPersonaName={
                isActiveUnitAutonomousNpc
                  ? 'Fuga Automática (Batedor)'
                  : activeUnitAutoPersona
                    ? (() => {
                        const baseName = AI_PERSONAS[activeUnitAutoPersona].name;
                        const linkedId =
                          activeUnit && personaSupportsTargetAlly(activeUnitAutoPersona)
                            ? unitAutoPersonaTargets[activeUnit.id]
                            : undefined;
                        const linkedUnit = linkedId
                          ? gameState.units.find((u) => u.id === linkedId)
                          : undefined;
                        if (!linkedUnit) return baseName;
                        const cleanLinked = linkedUnit.name
                          .replace(' (Azul)', '')
                          .replace(' (Vermelho)', '');
                        return `${baseName} (${cleanLinked})`;
                      })()
                    : undefined
              }
              isCombatPaused={combatPaused}
              onResumeCombat={() => {
                audioEngine.play('select');
                setCombatPaused(false);
              }}
              inRunMode={inCampaignOrTower}
              runGold={availableRunGold}
              taunterName={
                activeUnit ? getActiveTaunter(gameState, activeUnit)?.name : undefined
              }
              canLiberateCaptive={Boolean(canLiberateAdjacentRescueCaptive(gameState))}
              onLiberateCaptive={handleLiberateRescueCaptive}
              selectedElement={selectedElement}
              onChangeSelectedElement={setSelectedElement}
              selectedAssistMode={selectedAssistMode}
              onChangeSelectedAssistMode={setSelectedAssistMode}
              potions={
                inTowerMatch
                  ? activeUnit?.backpack
                    ? countConsumablesInBackpack(activeUnit.backpack, 'potion')
                    : (towerState?.potions ?? 0)
                  : inRunMatch
                    ? runState?.campaignMode && activeUnit?.backpack
                      ? countConsumablesInBackpack(activeUnit.backpack, 'potion')
                      : (runState?.potions ?? 0)
                    : 0
              }
              antidotes={
                inTowerMatch
                  ? activeUnit?.backpack
                    ? countConsumablesInBackpack(activeUnit.backpack, 'antidote')
                    : (towerState?.antidotes ?? 0)
                  : inRunMatch
                    ? runState?.campaignMode && activeUnit?.backpack
                      ? countConsumablesInBackpack(activeUnit.backpack, 'antidote')
                      : (runState?.antidotes ?? 0)
                    : 0
              }
              consumableCounts={
                inTowerMatch && towerState
                  ? Object.fromEntries(
                      CONSUMABLE_ORDER.map((cId) => [
                        cId,
                        activeUnit?.backpack
                          ? countConsumablesInBackpack(activeUnit.backpack, cId)
                          : cId === 'potion'
                            ? towerState.potions
                            : cId === 'greater_potion'
                              ? (towerState.greaterPotions ?? 0)
                              : cId === 'mana_herb'
                                ? (towerState.manaHerbs ?? 0)
                                : cId === 'antidote'
                                  ? towerState.antidotes
                                  : cId === 'elemental_oil'
                                    ? (towerState.elementalOils ?? 0)
                                    : (towerState.wardScrolls ?? 0),
                      ]),
                    )
                  : inRunMatch && runState
                    ? Object.fromEntries(
                        CONSUMABLE_ORDER.map((cId) => [
                          cId,
                          runState.campaignMode && activeUnit?.backpack
                            ? countConsumablesInBackpack(activeUnit.backpack, cId)
                            : cId === 'potion'
                              ? runState.potions
                              : cId === 'greater_potion'
                                ? (runState.greaterPotions ?? 0)
                                : cId === 'mana_herb'
                                  ? (runState.manaHerbs ?? 0)
                                  : cId === 'antidote'
                                    ? runState.antidotes
                                    : cId === 'elemental_oil'
                                      ? (runState.elementalOils ?? 0)
                                      : (runState.wardScrolls ?? 0),
                        ]),
                      )
                    : undefined
              }
              onUseConsumableSelf={inCampaignOrTower ? handleUseConsumableInCombat : undefined}
              onSelectAction={handleSelectAction}
              onEndTurn={handleEndTurn}
            />
          )}

          {gameState.phase === 'combat' && (
            <CombatSpeedControlsBox
              combatPaused={combatPaused}
              combatSpeed={combatSpeed}
              onTogglePause={handleToggleCombatPause}
              onSelectSpeed={handleSelectCombatSpeed}
            />
          )}

          <CameraControlsBox
            cameraLocked={cameraLocked}
            onToggleCameraLock={() => {
              audioEngine.play('select');
              setCameraLocked((prev) => !prev);
            }}
            onRotateCamera={(dir) => sceneRef.current?.rotateCameraStep(dir)}
            onZoomCamera={(d) => sceneRef.current?.zoomCamera(d)}
            onCenterCamera={() => sceneRef.current?.centerCamera()}
          />
        </>
      )}

      {/* Central/Left-Docked Auto-Closing Dice Roll Pop-up */}
      <DiceRollPopup
        popup={activeDicePopup?.event ?? null}
        durationMs={activeDicePopup?.durationMs}
        rollLockMs={activeDicePopup?.rollLockMs}
        speed={combatSpeed}
        paused={combatPaused}
      />

      {/* Roguelike Post-Arena Reward, Hero XP & Skill Manuals Modal */}
      {showRunRewardModal && runState && (
        <RunRewardModal
          run={runState}
          stats={gameState.stats}
          metaProgress={metaProgress}
          onUseSkillManual={handleUseSkillManualInRun}
          onSelectReward={handleRunSelectReward}
        />
      )}

      {/* Endless Tower Post-Floor Victory Summary Modal */}
      {showTowerSummaryModal && towerState && (
        <TowerFloorSummaryModal
          tower={towerState}
          lastCombatStats={lastTowerCombatStats ?? gameState.stats}
          onContinue={handleDismissTowerSummary}
        />
      )}

      {/* Standard Game Over / Act 1 Victory & Defeat / Endless Tower Defeat Modal */}
      {gameState.phase === 'gameover' &&
        gameState.winner &&
        !showRunRewardModal &&
        !showTowerSummaryModal && (
          <GameOverModal
            winner={gameState.winner}
            stats={gameState.stats}
            runState={inRunMatch ? runState : null}
            towerState={inTowerMatch ? towerState : null}
            towerRecord={inTowerMatch ? towerRecord : null}
            onRematchSameMap={handleRematchSameMap}
            onRematchNewMap={handleRematchNewMap}
            onBackToSetup={handleBackToSetup}
            onOpenVillage={() => {
              if (runState?.completedRun || runState?.failedRun) {
                saveRunState(null);
                setRunState(null);
              }
              setInRunMatch(false);
              handleOpenVillage();
            }}
            onStartFreshRun={handleStartFreshRun}
            onRewindToCheckpoint={runState?.actCheckpoint ? handleRewindToCheckpoint : undefined}
            onAbandonWithLegacy={runState?.campaignMode ? handleAbandonWithLegacy : undefined}
            onRetireAdventurers={runState ? handleRetireAdventurers : undefined}
            metaSpiritualChestCount={metaProgress.spiritualChest?.length ?? 0}
            onStartFreshTower={handleStartFreshTower}
            onContinueTowerReserve={handleReturnToTowerWithReserve}
            contractFailed={Boolean(contractFailureReason)}
            contractFailureReason={contractFailureReason}
            onReturnToCampaignHub={() => {
              setContractFailureReason(null);
              setInRunMatch(false);
              setGameState((prev) => ({
                ...prev,
                phase: 'act1_hub',
                units: [],
                winner: null,
              }));
            }}
          />
        )}
    </div>
  );
}
