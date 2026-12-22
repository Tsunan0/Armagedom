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
import { PreBattleDeploymentOverlay } from './components/PreBattleDeploymentOverlay';
import { RealtimeBattleBar } from './components/RealtimeBattleBar';
import { RealtimeUnitInspector } from './components/RealtimeUnitInspector';
import { RecruitDraftScreen } from './components/RecruitDraftScreen';
import { RoadEventModal } from './components/RoadEventModal';
import { RunRewardModal } from './components/RunRewardModal';
import { SetupOverlay } from './components/SetupOverlay';
import { TacticalTooltip } from './components/TacticalTooltip';
import { TowerFloorSummaryModal } from './components/TowerFloorSummaryModal';
import { TowerHubScreen } from './components/TowerHubScreen';
import { VillageModal } from './components/VillageModal';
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
  retreatFromCombat,
  retreatFromContractCombat,
} from './game/combatEngine';
import { cloneDoctrineProfile } from './game/doctrine';
import { markMonsterSpeciesRevealed } from './game/enemyArchetypes';
import { saveLastCombatSnapshot } from './game/headlessSimulator';
import {
  initializeRealtimeMatchState,
  issueManualDebugOrder,
  RT_TICK_DT,
  stepRealtimeSimulation,
} from './game/realtimeEngine';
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
  evaluateCombatRestrictionLive,
  OBJECTIVE_CATALOG,
  resolveObjectiveConfigFromCardOrContract,
  RESTRICTION_CATALOG,
} from './game/objectives';
import {
  computeReachableTiles,
  evaluateLineOfSightAndCover,
  gridDistance,
  isTileOccupiedByCorpse,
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
  cloneRunWithoutSnapshot,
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
  restoreRunFromPreBattleSnapshot,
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
  AutoPauseTriggerEvent,
  BgmTrackId,
  CombatLogEntry,
  CombatUnit,
  ConsumableId,
  DicePopupEvent,
  DistrictId,
  DoctrineProfile,
  ElementType,
  EquipmentSlotKey,
  GameState,
  GridCoord,
  MainHandId,
  ManualDebugOrder,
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

interface FloatingTextPresentation {
  label: string;
  color: string;
  kind: 'damage' | 'heal' | 'dodge' | 'status_dot' | 'status' | 'mp' | 'objective';
}

function cleanShortStatusLabel(raw: string): string {
  const trimmed = raw
    .replace(/\s*\([^)]*\)\s*/g, ' ')
    .replace(/!+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!trimmed) return raw.trim();
  // Convert SHOUTING CAPS labels to crisp Title Case for cleaner readability
  if (trimmed === trimmed.toUpperCase() && /[A-ZÀ-Ý]/.test(trimmed)) {
    return trimmed
      .toLowerCase()
      .replace(/(^|\s|[-/])([a-zà-ý])/g, (_, sep: string, ch: string) => `${sep}${ch.toUpperCase()}`);
  }
  return trimmed;
}

function formatFloatingTextPresentation(ft: FloatingTextItem): FloatingTextPresentation {
  const raw = ft.text.trim();

  // 1. Esquiva Perfeita / Esquiva / Imune / Interrompido
  if (/^ESQUIVA\s+PERFEITA/i.test(raw)) {
    return { label: 'Esquiva Perfeita', color: '#67e8f9', kind: 'dodge' };
  }
  if (/^ESQUIVOU/i.test(raw)) {
    return { label: 'Esquiva', color: '#f1f5f9', kind: 'dodge' };
  }
  if (/^IMUNE$/i.test(raw)) {
    return { label: 'Imune', color: '#c084fc', kind: 'status' };
  }
  if (/^(INTERROMPIDO|CONJURA[ÇC][ÃA]O\s+INTERROMPIDA)/i.test(raw)) {
    return { label: 'Interrompido', color: '#c084fc', kind: 'status' };
  }

  // 2. PM (+X PM / -X PM)
  const pmMatch = raw.match(/^([+-]\d+)\s*PM\b/i);
  if (pmMatch) {
    const isGain = pmMatch[1].startsWith('+');
    return {
      label: `${pmMatch[1]} PM`,
      color: isGain ? '#38bdf8' : '#c084fc',
      kind: 'mp',
    };
  }

  // 3. Status DoT (Veneno, Sangramento, Queimadura) -> Roxo
  const negMatch = raw.match(/^(-\d+)(.*)$/);
  if (negMatch) {
    const rest = (negMatch[2] ?? '').trim();
    const isStatDebuff = /\b(ESQ|MOV|DC|RD|FOR|DEX|INT|VIG|AGI)\b/i.test(rest);
    if (isStatDebuff) {
      return {
        label: cleanShortStatusLabel(raw),
        color: '#c084fc',
        kind: 'status',
      };
    }
    const isStatusDot =
      ft.color.toLowerCase() === '#c084fc' ||
      ft.subtext === 'Status' ||
      ft.subtext === 'Contínuo' ||
      /cont[ií]nuo|veneno|envenen|sangra|queima/i.test(rest);
    if (isStatusDot) {
      return {
        label: negMatch[1],
        color: '#c084fc',
        kind: 'status_dot',
      };
    }
    // Direct Damage -> Vermelho (somente número; ! em crítico)
    return {
      label: ft.isCrit ? `${negMatch[1]}!` : negMatch[1],
      color: ft.isCrit ? '#ff2a40' : '#ff4554',
      kind: 'damage',
    };
  }

  // Pit hazard damage like "FOSSO! -28" or "FOSSO DE ESPINHOS! -28" -> Vermelho
  const pitDmgMatch = raw.match(/FOSSO.*(-\d+)/i);
  if (pitDmgMatch) {
    return {
      label: pitDmgMatch[1],
      color: '#ff4554',
      kind: 'damage',
    };
  }

  // 4. Cura (+X PV, +X Dreno, +X PV Trono, PURIFICADO +X PV) -> Verde (somente número)
  const healMatch = raw.match(/^\+(\d+)\s*(PV|Dreno|PV\s+Trono)?$/i);
  if (healMatch) {
    return {
      label: `+${healMatch[1]}`,
      color: '#4ade80',
      kind: 'heal',
    };
  }
  const purifyHealMatch = raw.match(/PURIFICADO\s*(\+\d+)\s*PV/i);
  if (purifyHealMatch) {
    return {
      label: purifyHealMatch[1],
      color: '#4ade80',
      kind: 'heal',
    };
  }

  // 5. Eventos de contrato / arena (sem balão)
  if (/CARGA EXTRA[IÍ]DA|RESGATE CONCLU[IÍ]DO|A SALVO|ALVOS SABOTADOS|BATEDOR LIBERTADO/i.test(raw)) {
    return {
      label: cleanShortStatusLabel(raw),
      color: '#4ade80',
      kind: 'objective',
    };
  }
  if (/ALARME|ALERTA|REFOR[ÇC]O|MIN[EÉ]RIO|METAMORFOSE|ECLODIU|DESTRU[IÍ]DO|COBERTURA QUEBRADA/i.test(raw)) {
    return {
      label: cleanShortStatusLabel(raw),
      color: '#fbbf24',
      kind: 'objective',
    };
  }

  // 6. Veneno e demais status / buffs / debuffs -> Roxo
  return {
    label: cleanShortStatusLabel(raw),
    color: '#c084fc',
    kind: 'status',
  };
}

interface PendingDeploymentSession {
  title: string;
  subtitle: string;
  grid: TileData[][];
  size: MapSize;
  seed: number;
  deploySeed: number;
  weather: WeatherType;
  drafts: UnitCustomizationDraft[];
  spawnMode: SpawnMode;
  matchOptions?: Parameters<typeof createCombatMatch>[6];
  isExhibitionAiVsAi: boolean;
  returnPhase: GameState['phase'];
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
    spriteAnimSpeed,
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
  const [pendingDeployment, setPendingDeployment] = useState<PendingDeploymentSession | null>(null);
  const [combatSpeed, setCombatSpeed] = useState<CombatSpeed>(() => {
    try {
      const saved = window.localStorage.getItem('tactical_combat_speed');
      if (saved === '0.5') return 0.5;
      if (saved === '2') return 2;
      if (saved === '4') return 4;
    } catch {
      // Ignore storage access failures
    }
    return 1;
  });
  const [autoMenuOpen, setAutoMenuOpen] = useState<boolean>(false);
  const [tooltipAutoMenuOpen, setTooltipAutoMenuOpen] = useState<boolean>(false);
  const [showIntentOverlay, setShowIntentOverlay] = useState<boolean>(true);
  const [autoPauseEnabled, setAutoPauseEnabled] = useState<boolean>(true);
  const [autoPauseBanner, setAutoPauseBanner] = useState<AutoPauseTriggerEvent | null>(null);
  const [debugManualMode, setDebugManualMode] = useState<boolean>(false);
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
  const lastRunEntryRef = useRef<{
    kind: 'node' | 'contract' | 'mini_act' | 'district';
    id: string;
  } | null>(null);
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
  const pinnedUnitIdRef = useRef<string | null>(pinnedUnitId);
  pinnedUnitIdRef.current = pinnedUnitId;
  const pendingDeploymentRef = useRef<PendingDeploymentSession | null>(pendingDeployment);
  pendingDeploymentRef.current = pendingDeployment;
  const autoMenuOpenRef = useRef(autoMenuOpen);
  autoMenuOpenRef.current = autoMenuOpen;
  const tooltipAutoMenuOpenRef = useRef(tooltipAutoMenuOpen);
  tooltipAutoMenuOpenRef.current = tooltipAutoMenuOpen;
  const showIntentOverlayRef = useRef(showIntentOverlay);
  showIntentOverlayRef.current = showIntentOverlay;
  const autoPauseEnabledRef = useRef(autoPauseEnabled);
  autoPauseEnabledRef.current = autoPauseEnabled;
  const debugManualModeRef = useRef(debugManualMode);
  debugManualModeRef.current = debugManualMode;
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
          }, 1550);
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

      const hasCombatChoreography =
        res.dicePopups.length > 0 ||
        res.visuals.some(
          (v) =>
            v.type === 'projectile' ||
            v.type === 'slash' ||
            v.type === 'hit_reaction',
        );

      const runResolutionFeedback = () => {
        // 2. Paced dice popup (if any) + projectile/slash + hit/dodge reaction choreography
        if (hasCombatChoreography) {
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
          // Projectile contacts at 450ms (bullet), 720ms (dart), 400ms (arrow), or 960ms (magic); melee is 0ms
          const flightMs = projVisual
            ? projVisual.style === 'bullet'
              ? 450
              : projVisual.style === 'dart'
                ? 720
                : projVisual.style === 'arrow'
                  ? 400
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

          if (res.dicePopups.length === 0 || res.dicePopups[0].kind !== 'save') {
            const hasPrimaryPopup = res.dicePopups.length > 0;
            if (hasPrimaryPopup) {
              // 1. Show primary roll popup first (when present)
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
            }

            const attackStartDelay = hasPrimaryPopup ? popupDuration + 80 : 0;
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

            // 4. Any secondary popups (if any) appear after impact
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
            // Save popups only: show saves -> close -> launch shot -> impact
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

        // 3. Instant / status / end-turn actions (no combat attack choreography)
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
              if (hasCombatChoreography) {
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
        const rawNextRun = runState.campaignMode
          ? finalizeCampaignCombatOutcome(
              runState,
              metaProgress,
              blueUnits,
              gameState.stats,
              gameState.contractRuntime,
              gameState.objectiveRuntime,
            )
          : finalizeAct1CombatVictory(
              runState,
              metaProgress,
              blueUnits,
              gameState.stats,
            );
        const nextRun: RunState = {
          ...rawNextRun,
          preBattleRunSnapshot: undefined,
        };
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
          saveRunState(nextRun);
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
          reason = 'O esquadrão recuou antes de concluir o objetivo.';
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

        if (!lastRunEntryRef.current) {
          if (runState.activeCampaignTarget) {
            lastRunEntryRef.current = {
              kind: runState.activeCampaignTarget.kind,
              id: runState.activeCampaignTarget.targetId,
            };
          } else if (runState.activeMission?.districtId) {
            lastRunEntryRef.current = {
              kind: 'district',
              id: runState.activeMission.districtId,
            };
          }
        }

        const defeatRes = finalizeCampaignCombatDefeat(
          runState,
          metaProgress,
          blueUnits,
          gameState.stats,
          cr,
          reason,
        );

        setContractFailureReason(reason ?? null);
        setRunState(defeatRes.run);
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

      // In 20 Hz Real-Time Auto-Battler mode: inspect by default, or issue manual debug order when Dep. mode is ON
      if (st.units.some((u) => Boolean(u.rt))) {
        const pinnedHero = pinnedUnitIdRef.current
          ? st.units.find(
              (u) =>
                u.id === pinnedUnitIdRef.current &&
                u.alive &&
                u.team === 'blue' &&
                !u.isEscortNpc,
            )
          : undefined;

        if (debugManualModeRef.current && pinnedHero) {
          if (clickedUnit && clickedUnit.team === 'blue') {
            setPinnedUnitId(clickedUnit.id);
            audioEngine.play('select');
            sceneRef.current?.syncUnits(st.units, clickedUnit.id);
            sceneRef.current?.syncIntentOverlay(
              st.units,
              showIntentOverlayRef.current,
              clickedUnit.id,
            );
            return;
          }
          if (clickedUnit && clickedUnit.team === 'red' && clickedUnit.alive) {
            const nextState = issueManualDebugOrder(st, pinnedHero.id, {
              kind: 'attack',
              targetId: clickedUnit.id,
            });
            gameStateRef.current = nextState;
            setGameState(nextState);
            audioEngine.play('select');
            sceneRef.current?.syncUnits(nextState.units, pinnedHero.id);
            sceneRef.current?.syncIntentOverlay(
              nextState.units,
              showIntentOverlayRef.current,
              pinnedHero.id,
            );
            return;
          }
          if (!clickedUnit) {
            const nextState = issueManualDebugOrder(st, pinnedHero.id, {
              kind: 'move',
              x: coord.x,
              z: coord.z,
            });
            gameStateRef.current = nextState;
            setGameState(nextState);
            audioEngine.play('footstep');
            sceneRef.current?.syncUnits(nextState.units, pinnedHero.id);
            sceneRef.current?.syncIntentOverlay(
              nextState.units,
              showIntentOverlayRef.current,
              pinnedHero.id,
            );
            return;
          }
        }

        if (clickedUnit && (clickedUnit.alive || Boolean(clickedUnit.hasCorpse))) {
          setPinnedUnitId(clickedUnit.id);
          audioEngine.play('select');
          sceneRef.current?.syncUnits(st.units, clickedUnit.id);
          sceneRef.current?.syncIntentOverlay(
            st.units,
            showIntentOverlayRef.current,
            clickedUnit.id,
          );
        } else {
          setPinnedUnitId(null);
          sceneRef.current?.syncUnits(st.units, undefined);
          sceneRef.current?.syncIntentOverlay(st.units, showIntentOverlayRef.current, undefined);
        }
        return;
      }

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

    // In Real-Time Auto-Battler mode, keep the arena floor crisp (no turn-based move/attack grid overlays)
    if (gameState.units.some((u) => Boolean(u.rt))) {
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
    sceneRef.current?.setSpriteConfig(
      arenaRenderMode,
      spriteSmoothing,
      (u) => {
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
      },
      spriteAnimSpeed,
    );
  }, [arenaRenderMode, spriteSmoothing, spriteAnimSpeed, spriteVersion, gameState.phase]);

  // Keep camera following the inspected unit when camera lock is enabled in real-time combat
  useEffect(() => {
    if (!cameraLocked || gameState.phase !== 'combat' || !pinnedUnitId) return;
    const target = gameState.units.find((u) => u.id === pinnedUnitId && u.alive);
    if (target) {
      sceneRef.current?.focusTile(
        target.rt?.worldX ?? target.x,
        target.rt?.worldZ ?? target.z,
        target.footprintSize,
      );
    }
  }, [cameraLocked, gameState.phase, gameState.rtTick, pinnedUnitId, gameState.units]);

  // Auto-reset combat pause state when leaving active combat
  useEffect(() => {
    if (gameState.phase !== 'combat') {
      setCombatPaused(false);
      setAutoPauseBanner(null);
      setAutoMenuOpen(false);
      setTooltipAutoMenuOpen(false);
      sceneRef.current?.syncIntentOverlay([], false);
    }
  }, [gameState.phase]);

  // Reveal encountered monster scripts in Bestiary upon entering combat (Seção 1.9)
  useEffect(() => {
    if (gameState.phase !== 'combat') return;
    const encounteredIds = gameState.units
      .filter((u) => u.isMonster && u.monsterSubclass)
      .map((u) => u.monsterSubclass!);
    if (encounteredIds.length > 0) {
      markMonsterSpeciesRevealed(encounteredIds);
    }
  }, [gameState.phase, gameState.units.length]);

  // Keep 3D Intent Overlay synced when toggled, paused, or selection changes
  useEffect(() => {
    const enabled =
      gameState.phase === 'combat' && !pendingDeployment && showIntentOverlay;
    sceneRef.current?.syncIntentOverlay(
      gameState.units,
      enabled,
      pinnedUnitId ?? undefined,
    );
  }, [gameState.phase, gameState.units, pendingDeployment, showIntentOverlay, pinnedUnitId, combatPaused]);

  // 20 Hz Real-Time Auto-Battler Fixed-Timestep Simulation Loop
  useEffect(() => {
    if (gameState.phase !== 'combat' || combatPaused || pendingDeployment) {
      return;
    }
    let rafId = 0;
    let lastTime = performance.now();
    let accumulator = 0;

    const tickFrame = (now: number) => {
      const rawDt = Math.min(0.12, Math.max(0, (now - lastTime) / 1000));
      lastTime = now;

      if (
        gameStateRef.current.phase !== 'combat' ||
        combatPausedRef.current ||
        pendingDeploymentRef.current
      ) {
        return;
      }

      accumulator += rawDt * combatSpeedRef.current;

      let stepsRun = 0;
      let latestState = gameStateRef.current;
      const frameVisuals: VisualEvent[] = [];
      const frameSounds: SoundEventType[] = [];
      let anyGridChanged = false;
      let anyContractChanged = false;
      let anyRosterChanged = false;
      const frameAutoPauseEvents: AutoPauseTriggerEvent[] = [];

      while (accumulator >= RT_TICK_DT && stepsRun < 4 && latestState.phase === 'combat') {
        const res = stepRealtimeSimulation(latestState, skillExecOptionsRef.current);
        latestState = res.state;
        if (res.visuals.length > 0) frameVisuals.push(...res.visuals);
        if (res.sounds.length > 0) frameSounds.push(...res.sounds);
        if (res.gridChanged) anyGridChanged = true;
        if (res.contractChanged) anyContractChanged = true;
        if (res.unitRosterChanged) anyRosterChanged = true;
        if (res.autoPauseEvents && res.autoPauseEvents.length > 0) {
          frameAutoPauseEvents.push(...res.autoPauseEvents);
        }
        accumulator -= RT_TICK_DT;
        stepsRun += 1;

        if (autoPauseEnabledRef.current && frameAutoPauseEvents.length > 0) {
          break;
        }
      }

      if (stepsRun > 0) {
        gameStateRef.current = latestState;
        setGameState(latestState);

        if (anyRosterChanged) {
          const ids = latestState.units
            .filter((u) => u.isMonster && u.monsterSubclass)
            .map((u) => u.monsterSubclass!);
          if (ids.length > 0) markMonsterSpeciesRevealed(ids);
        }

        let triggeredPauseEvent: AutoPauseTriggerEvent | null = null;
        if (
          autoPauseEnabledRef.current &&
          frameAutoPauseEvents.length > 0 &&
          latestState.phase === 'combat'
        ) {
          const priorityRank = (k: AutoPauseTriggerEvent['kind']) =>
            k === 'boss_phase' ? 3 : k === 'boss_skill' ? 2 : 1;
          triggeredPauseEvent = [...frameAutoPauseEvents].sort(
            (a, b) => priorityRank(b.kind) - priorityRank(a.kind),
          )[0];
          combatPausedRef.current = true;
          setCombatPaused(true);
          setAutoPauseBanner(triggeredPauseEvent);
          if (triggeredPauseEvent.unitId) {
            pinnedUnitIdRef.current = triggeredPauseEvent.unitId;
            setPinnedUnitId(triggeredPauseEvent.unitId);
          }
        }

        const mgr = sceneRef.current;
        if (mgr) {
          mgr.syncUnits(latestState.units, pinnedUnitIdRef.current ?? undefined);
          mgr.syncIntentOverlay(
            latestState.units,
            showIntentOverlayRef.current,
            pinnedUnitIdRef.current ?? undefined,
          );
          if (anyGridChanged) {
            mgr.syncObstacles(latestState.grid);
          }
          if (anyContractChanged || latestState.objectiveRuntime?.id === 'hunt') {
            mgr.syncContractObjects(
              latestState.contractRuntime,
              latestState.units,
              latestState.objectiveRuntime,
            );
          }
          if (frameVisuals.length > 0) {
            mgr.playVisualEvents(frameVisuals);
            spawnFloatingTexts(frameVisuals);
          }
        }

        if (frameSounds.length > 0) {
          const uniqueSounds = Array.from(new Set(frameSounds)).slice(0, 3);
          uniqueSounds.forEach((s) => audioEngine.play(s));
        }

        if (triggeredPauseEvent) {
          return;
        }
      }

      if (latestState.phase === 'combat') {
        rafId = window.requestAnimationFrame(tickFrame);
      }
    };

    rafId = window.requestAnimationFrame(tickFrame);
    return () => window.cancelAnimationFrame(rafId);
  }, [gameState.phase, combatPaused, pendingDeployment, spawnFloatingTexts]);

  // Keyboard shortcuts during real-time combat (Space/P: Pause, I: Intent Overlay, 1-4: Speed 0.5x-4x, Esc: Close Inspector)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (gameStateRef.current.phase !== 'combat' || pendingDeploymentRef.current) {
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
      if ((e.code === 'KeyP' || e.code === 'Space') && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        audioEngine.play('select');
        setCombatPaused((prev) => {
          const next = !prev;
          if (!next) setAutoPauseBanner(null);
          return next;
        });
        return;
      }
      if (e.code === 'KeyI' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        audioEngine.play('select');
        setShowIntentOverlay((prev) => !prev);
        return;
      }
      if (e.code === 'Escape') {
        setPinnedUnitId(null);
        return;
      }
      if (e.code === 'Digit1') {
        audioEngine.play('select');
        setCombatSpeed(0.5);
      } else if (e.code === 'Digit2') {
        audioEngine.play('select');
        setCombatSpeed(1);
      } else if (e.code === 'Digit3') {
        audioEngine.play('select');
        setCombatSpeed(2);
      } else if (e.code === 'Digit4') {
        audioEngine.play('select');
        setCombatSpeed(4);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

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

  const openPreBattleDeployment = (
    session: Omit<PendingDeploymentSession, 'deploySeed'>,
  ) => {
    clearScheduledTimeouts();
    setPinnedUnitId(null);
    setFloatingTexts([]);
    setActiveDicePopup(null);
    setIsAnimating(false);
    setCombatPaused(false);
    const biome = session.matchOptions?.biome ?? 'default';
    if (sceneRef.current) {
      sceneRef.current.setSetupOrbit(true);
      sceneRef.current.setWeather(session.weather);
      sceneRef.current.syncBoard(session.grid, session.size, false, biome);
      sceneRef.current.syncUnits([], undefined);
      sceneRef.current.centerCamera();
    }
    setPendingDeployment({
      ...session,
      deploySeed: session.seed,
    });
  };

  const handleUpdatePendingDoctrine = (draftId: string, doctrine: DoctrineProfile) => {
    const cloned = cloneDoctrineProfile(doctrine);
    setPendingDeployment((prev) =>
      prev
        ? {
            ...prev,
            drafts: prev.drafts.map((d) =>
              d.draftId === draftId
                ? {
                    ...d,
                    doctrine: cloned,
                    defaultAutoPersona: cloned.archetypeId,
                    defaultAutoPersonaTargetDraftId: cloned.targetAllyDraftId ?? null,
                  }
                : d,
            ),
          }
        : prev,
    );
    setCustomDrafts((prev) =>
      prev.map((d) =>
        d.draftId === draftId
          ? {
              ...d,
              doctrine: cloned,
              defaultAutoPersona: cloned.archetypeId,
              defaultAutoPersonaTargetDraftId: cloned.targetAllyDraftId ?? null,
            }
          : d,
      ),
    );
    if (runState && runState.active) {
      const matched = runState.reserveSquad.some((h) => h.draftId === draftId);
      if (matched) {
        const updateDoctrineFields = (h: UnitCustomizationDraft): UnitCustomizationDraft =>
          h.draftId === draftId
            ? {
                ...h,
                doctrine: cloned,
                defaultAutoPersona: cloned.archetypeId,
                defaultAutoPersonaTargetDraftId: cloned.targetAllyDraftId ?? null,
              }
            : h;
        const nextSnap = runState.preBattleRunSnapshot
          ? {
              ...runState.preBattleRunSnapshot,
              reserveSquad: runState.preBattleRunSnapshot.reserveSquad.map(updateDoctrineFields),
              squad: runState.preBattleRunSnapshot.squad.map(updateDoctrineFields),
            }
          : undefined;
        const nextRun: RunState = {
          ...runState,
          reserveSquad: runState.reserveSquad.map(updateDoctrineFields),
          preBattleRunSnapshot: nextSnap,
        };
        saveRunState(nextRun);
        setRunState(nextRun);
      }
    }
    if (towerState && towerState.active) {
      const matched = towerState.roster.some((h) => h.draftId === draftId);
      if (matched) {
        const nextTower: TowerState = {
          ...towerState,
          roster: towerState.roster.map((h) =>
            h.draftId === draftId
              ? {
                  ...h,
                  doctrine: cloned,
                  defaultAutoPersona: cloned.archetypeId,
                  defaultAutoPersonaTargetDraftId: cloned.targetAllyDraftId ?? null,
                }
              : h,
          ),
        };
        saveTowerState(nextTower);
        setTowerState(nextTower);
      }
    }
  };

  const handleLaunchPendingDeployment = (manualPositions: Record<string, GridCoord>) => {
    if (!pendingDeployment) return;
    const session = pendingDeployment;
    setPendingDeployment(null);
    startMatchWithGrid(
      session.grid,
      session.size,
      session.seed,
      session.weather,
      session.drafts,
      session.spawnMode,
      {
        ...(session.matchOptions ?? {}),
        manualPositions,
      },
      session.isExhibitionAiVsAi,
    );
  };

  const handleCancelPendingDeployment = () => {
    if (!pendingDeployment) return;
    const returnPhase = pendingDeployment.returnPhase;
    if (
      (returnPhase === 'act1_hub' || returnPhase === 'deployment') &&
      runState?.preBattleRunSnapshot
    ) {
      const restored = restoreRunFromPreBattleSnapshot(runState, '');
      setRunState({ ...restored, lastContractSummary: null });
      saveRunState({ ...restored, lastContractSummary: null });
    }
    setPendingDeployment(null);
    setGameState((prev) => ({ ...prev, phase: returnPhase }));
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
    setPendingDeployment(null);
    setPinnedUnitId(null);
    setFloatingTexts([]);
    setActiveDicePopup(null);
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
    const rtState = initializeRealtimeMatchState(res.state);

    saveLastCombatSnapshot({
      id: `last_combat_${seed}`,
      label:
        rtState.objectiveRuntime?.title ??
        rtState.contractRuntime?.title ??
        `Combate (${rtState.mapWidth}×${rtState.mapHeight})`,
      subtitle: rtState.objectiveRuntime?.winConditionText,
      objectiveId: rtState.objectiveRuntime?.id,
      objectiveName: rtState.objectiveRuntime?.title,
      mapSize: size,
      seed,
      weather: matchWeather,
      biome,
      grid,
      drafts,
      spawnMode,
      manualPositions: matchOptions?.manualPositions,
      contractRuntime: matchOptions?.contractRuntime ?? null,
      objectiveConfig: matchOptions?.objectiveConfig ?? null,
      inRunMode: matchOptions?.inRunMode,
      metaBonus: matchOptions?.metaBonus,
    });

    setUnitAutoPersonas({});
    setUnitAutoPersonaTargets({});
    setIsAnimating(false);
    gameStateRef.current = rtState;
    setGameState(rtState);

    if (sceneRef.current) {
      sceneRef.current.setSetupOrbit(false);
      sceneRef.current.setWeather(matchWeather);
      sceneRef.current.setAimLine(null);
      sceneRef.current.syncBoard(rtState.grid, size, false, biome);
      sceneRef.current.syncUnits(rtState.units, undefined);
      sceneRef.current.syncContractObjects(
        rtState.contractRuntime,
        rtState.units,
        rtState.objectiveRuntime,
      );
      sceneRef.current.centerCamera();
    }

    audioEngine.play('turn_start');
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

  // Auto Combat (IA vs IA) -> Normal opens customize; Random opens Pre-Battle Deployment + Doctrine prep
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
      openPreBattleDeployment({
        title: 'Arena Rápida — Posicionamento & Doutrina',
        subtitle: 'Posicione seus heróis nas casas sorteadas e ajuste as Doutrinas antes da simulação',
        grid: newGrid,
        size: maxDim,
        seed: newSeed,
        weather,
        drafts: randomDrafts,
        spawnMode: 'split_random',
        matchOptions: { biome: arenaBiome },
        isExhibitionAiVsAi: true,
        returnPhase: 'setup',
      });
    } else {
      const drafts = buildUnitDraftsFromSlotLists(blueSlots, redSlots, false);
      setCustomDrafts(drafts);
      setGameState((prev) => ({ ...prev, phase: 'customize', weather }));
    }
  };

  // Random Combat -> generates balanced squad & opens Pre-Battle Deployment + Doctrine prep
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
    openPreBattleDeployment({
      title: 'Partida Aleatória — Posicionamento & Doutrina',
      subtitle: 'Casas sorteadas aleatoriamente nas 3 primeiras linhas · Ajuste a Doutrina dos heróis',
      grid: newGrid,
      size: maxDim,
      seed: newSeed,
      weather,
      drafts: randomDrafts,
      spawnMode: 'split_random',
      matchOptions: { biome: arenaBiome },
      isExhibitionAiVsAi: false,
      returnPhase: 'setup',
    });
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

    openPreBattleDeployment({
      title: `Torre Infinita · Andar ${readyTower.floor}${floorSpec.isBossFloor ? ' (Chefe)' : ''}`,
      subtitle: 'Posicione o esquadrão nas casas iniciais sorteadas e revise as Doutrinas de combate',
      grid,
      size: floorSpec.mapSize,
      seed: floorSpec.seed,
      weather: floorSpec.weather,
      drafts: allDrafts,
      spawnMode: 'split_random',
      matchOptions: { biome: floorSpec.biome, inRunMode: true },
      isExhibitionAiVsAi: false,
      returnPhase: 'tower_hub',
    });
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

  const handleStartCampaignNode = (nodeId: string, overrideRun?: RunState) => {
    const sourceRun = overrideRun ?? runState;
    if (!sourceRun || !sourceRun.active) return;
    const preBattleRunSnapshot = cloneRunWithoutSnapshot(sourceRun);
    const prepared = prepareCampaignNodeCombatRun(sourceRun, metaProgress, nodeId);
    if (!prepared) return;
    const { run: preparedRun, ctx } = prepared;
    lastRunEntryRef.current = { kind: 'node', id: nodeId };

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
      preBattleRunSnapshot,
    };
    saveRunState(updatedRun);
    setRunState(updatedRun);

    const allDrafts = [...ctx.blueDrafts, ...ctx.redDrafts];
    setMapSize(gridMaxSize);
    setMapSeed(combatSeed);
    setWeather(ctx.card.weather);
    setPreviewGrid(grid);
    setCustomDrafts(allDrafts);

    openPreBattleDeployment({
      title: `Campanha · ${ctx.card.name}`,
      subtitle:
        ctx.card.objectiveConfig?.winConditionText ??
        'Posicione os heróis nas casas sorteadas nas 3 primeiras linhas e ajuste as Doutrinas',
      grid,
      size: gridMaxSize,
      seed: combatSeed,
      weather: ctx.card.weather,
      drafts: allDrafts,
      spawnMode: 'split_random',
      matchOptions: {
        metaBonus: getRelicSanctuaryBonuses(metaProgress),
        biome: ctx.card.biome ?? districtToBiome(ctx.card.districtId),
        inRunMode: true,
        objectiveConfig: resolveObjectiveConfigFromCardOrContract(ctx.card, null),
      },
      isExhibitionAiVsAi: false,
      returnPhase: 'act1_hub',
    });
  };

  const handleStartSideContract = (contractId: string, overrideRun?: RunState) => {
    const sourceRun = overrideRun ?? runState;
    if (!sourceRun || !sourceRun.active) return;
    const preBattleRunSnapshot = cloneRunWithoutSnapshot(sourceRun);
    const ctx = buildSideContractCombatContext(sourceRun, contractId);
    if (!ctx) return;
    lastRunEntryRef.current = { kind: 'contract', id: contractId };

    audioEngine.play('select');
    setExhibitionAiVsAi(false);
    setUnitAutoPersonas({});
    setUnitAutoPersonaTargets({});
    setInRunMatch(true);
    setInTowerMatch(false);

    const combatSeed = makeInitialSeed();
    const grid = generateAct1ArenaGrid(
      ctx.card,
      Math.min(6, Math.max(2, sourceRun.currentNodeIndex ?? 2)),
      combatSeed,
      ctx.blueDrafts.length + ctx.redDrafts.length + 2,
    );
    const gridDims = getGridDimensions(grid);
    const gridMaxSize = Math.max(gridDims.width, gridDims.height);

    const updatedRun: RunState = {
      ...sourceRun,
      inActActive: true,
      activeCampaignTarget: { kind: 'contract', targetId: contractId },
      lastContractSummary: null,
      preBattleRunSnapshot,
    };
    saveRunState(updatedRun);
    setRunState(updatedRun);

    const allDrafts = [...ctx.blueDrafts, ...ctx.redDrafts];
    setMapSize(gridMaxSize);
    setMapSeed(combatSeed);
    setWeather(ctx.card.weather);
    setPreviewGrid(grid);
    setCustomDrafts(allDrafts);

    openPreBattleDeployment({
      title: `Contrato · ${ctx.contractRuntime.title}`,
      subtitle: ctx.contractRuntime.objectiveText,
      grid,
      size: gridMaxSize,
      seed: combatSeed,
      weather: ctx.card.weather,
      drafts: allDrafts,
      spawnMode: 'split_random',
      matchOptions: {
        metaBonus: getRelicSanctuaryBonuses(metaProgress),
        biome: ctx.card.biome ?? districtToBiome(ctx.card.districtId),
        inRunMode: true,
        contractRuntime: ctx.contractRuntime,
        objectiveConfig: resolveObjectiveConfigFromCardOrContract(ctx.card, ctx.contractRuntime),
      },
      isExhibitionAiVsAi: false,
      returnPhase: 'act1_hub',
    });
  };

  const handleRetreatFromContract = () => {
    const latest = gameStateRef.current;
    if (latest.phase !== 'combat') return;
    const res = latest.contractRuntime?.canRetreat
      ? retreatFromContractCombat(latest)
      : retreatFromCombat(latest);
    if (res.state !== latest) {
      setCombatPaused(false);
      gameStateRef.current = res.state;
      setGameState(res.state);
      res.sounds.forEach((s) => audioEngine.play(s));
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

  const handleStartMiniActStage = (stage: 1 | 2, overrideRun?: RunState) => {
    const sourceRun = overrideRun ?? runState;
    if (!sourceRun || !sourceRun.active) return;
    const preBattleRunSnapshot = cloneRunWithoutSnapshot(sourceRun);
    const ctx = buildMiniActCombatContext(sourceRun, stage);
    if (!ctx) return;
    lastRunEntryRef.current = {
      kind: 'mini_act',
      id: stage === 1 ? 'mini_act_stage_1' : 'mini_act_stage_2',
    };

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
      ...sourceRun,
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
      preBattleRunSnapshot,
    };
    saveRunState(updatedRun);
    setRunState(updatedRun);

    const allDrafts = [...ctx.blueDrafts, ...ctx.redDrafts];
    setMapSize(gridMaxSize);
    setMapSeed(combatSeed);
    setWeather(ctx.card.weather);
    setPreviewGrid(grid);
    setCustomDrafts(allDrafts);

    openPreBattleDeployment({
      title: `Mini-Ato · Etapa ${stage}/2`,
      subtitle: 'Posicione o esquadrão nas casas sorteadas e ajuste as Doutrinas para o combate',
      grid,
      size: gridMaxSize,
      seed: combatSeed,
      weather: ctx.card.weather,
      drafts: allDrafts,
      spawnMode: 'split_random',
      matchOptions: {
        metaBonus: getRelicSanctuaryBonuses(metaProgress),
        biome: ctx.card.biome ?? districtToBiome(ctx.card.districtId),
        inRunMode: true,
      },
      isExhibitionAiVsAi: false,
      returnPhase: 'act1_hub',
    });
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

  const handleLaunchDeploymentCombat = (overrideRun?: RunState) => {
    const sourceRun = overrideRun ?? runState;
    if (!sourceRun || !deploymentDistrict || !deploymentContext) return;
    const preBattleRunSnapshot = cloneRunWithoutSnapshot(sourceRun);
    const ctx = buildAct1MissionContext(sourceRun, deploymentDistrict);
    if (!ctx) return;
    lastRunEntryRef.current = { kind: 'district', id: deploymentDistrict };

    audioEngine.play('select');
    setExhibitionAiVsAi(false);
    setUnitAutoPersonas({});
    setUnitAutoPersonaTargets({});
    setInRunMatch(true);

    const { card, grid } = deploymentContext;

    const updatedRun: RunState = {
      ...sourceRun,
      lockedDistrictId: deploymentDistrict,
      activeMission: {
        districtId: deploymentDistrict,
        stageIndex: ctx.stageIndex,
        arenaId: card.id,
        mapSeed: deploymentSeed,
      },
      preBattleRunSnapshot,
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

    openPreBattleDeployment({
      title: `Ato 1 · ${card.name}`,
      subtitle: 'Posicione o esquadrão nas casas iniciais sorteadas e configure as Doutrinas',
      grid,
      size: gridMaxSize,
      seed: deploymentSeed,
      weather: card.weather,
      drafts: stageDrafts,
      spawnMode: 'split_random',
      matchOptions: {
        metaBonus: getRelicSanctuaryBonuses(metaProgress),
        biome: districtBiomeMap[deploymentDistrict] ?? 'default',
        inRunMode: true,
      },
      isExhibitionAiVsAi: false,
      returnPhase: 'deployment',
    });
  };

  const handleRetryRunRoom = () => {
    if (!runState) return;
    setContractFailureReason(null);
    const entry = lastRunEntryRef.current;
    const freshRun: RunState = {
      ...runState,
      preBattleRunSnapshot: undefined,
      lastContractSummary: null,
    };
    if (!entry) {
      saveRunState(freshRun);
      setRunState(freshRun);
      setInRunMatch(false);
      setGameState((prev) => ({
        ...prev,
        phase: 'act1_hub',
        units: [],
        winner: null,
      }));
      return;
    }
    if (entry.kind === 'node') {
      handleStartCampaignNode(entry.id, freshRun);
    } else if (entry.kind === 'contract') {
      handleStartSideContract(entry.id, freshRun);
    } else if (entry.kind === 'mini_act') {
      handleStartMiniActStage(entry.id === 'mini_act_stage_2' ? 2 : 1, freshRun);
    } else if (entry.kind === 'district' && deploymentDistrict && deploymentContext) {
      handleLaunchDeploymentCombat(freshRun);
    } else {
      saveRunState(freshRun);
      setRunState(freshRun);
      setInRunMatch(false);
      setGameState((prev) => ({
        ...prev,
        phase: 'act1_hub',
        units: [],
        winner: null,
      }));
    }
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
    openPreBattleDeployment({
      title: 'Arena Customizada — Posicionamento & Doutrina',
      subtitle: 'Escolha onde posicionar cada herói nas casas sorteadas e edite a Doutrina antes da batalha',
      grid: gridToUse,
      size: sizeToUse,
      seed: mapSeed,
      weather,
      drafts: customDrafts,
      spawnMode: arenaSpawnMode,
      matchOptions: { biome: arenaBiome },
      isExhibitionAiVsAi: exhibitionAiVsAiRef.current,
      returnPhase: 'customize',
    });
  };

  const handleRematchSameMap = () => {
    const drafts =
      lastDraftsRef.current.length > 0
        ? lastDraftsRef.current
        : buildUnitDraftsFromSlotLists(blueSlots, redSlots, false);
    const curDims = getGridDimensions(previewGrid);
    openPreBattleDeployment({
      title: 'Revanche — Mesmo Mapa',
      subtitle: 'Reposicione seus heróis ou ajuste as Doutrinas para tentar uma nova tática',
      grid: previewGrid,
      size: Math.max(curDims.width, curDims.height),
      seed: mapSeed,
      weather: lastWeatherRef.current,
      drafts,
      spawnMode: lastSpawnModeRef.current,
      matchOptions: { biome: lastBiomeRef.current },
      isExhibitionAiVsAi: exhibitionAiVsAiRef.current,
      returnPhase: 'setup',
    });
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
    openPreBattleDeployment({
      title: 'Revanche — Nova Arena',
      subtitle: 'Novas casas sorteadas nas 3 primeiras linhas · Ajuste a Doutrina antes de iniciar',
      grid: newGrid,
      size: maxDim,
      seed: newSeed,
      weather: lastWeatherRef.current,
      drafts,
      spawnMode: lastSpawnModeRef.current,
      matchOptions: { biome: lastBiomeRef.current },
      isExhibitionAiVsAi: exhibitionAiVsAiRef.current,
      returnPhase: 'setup',
    });
  };

  const handleBackToSetup = () => {
    clearScheduledTimeouts();
    setPendingDeployment(null);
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
    setCombatPaused((prev) => {
      const next = !prev;
      if (!next) setAutoPauseBanner(null);
      return next;
    });
  };

  const handleSelectCombatSpeed = (speed: CombatSpeed) => {
    audioEngine.play('select');
    setCombatSpeed(speed);
    if (combatPaused) {
      setCombatPaused(false);
      setAutoPauseBanner(null);
    }
    try {
      window.localStorage.setItem('tactical_combat_speed', String(speed));
    } catch {
      // Ignore storage access failures
    }
  };

  const handleToggleIntentOverlay = () => {
    audioEngine.play('select');
    setShowIntentOverlay((prev) => !prev);
  };

  const handleToggleAutoPause = () => {
    audioEngine.play('select');
    setAutoPauseEnabled((prev) => !prev);
  };

  const handleToggleDebugManualMode = () => {
    audioEngine.play('select');
    setDebugManualMode((prev) => !prev);
  };

  const handleIssueManualDebugOrder = (unitId: string, order: ManualDebugOrder | null) => {
    const st = gameStateRef.current;
    if (st.phase !== 'combat') return;
    const nextState = issueManualDebugOrder(st, unitId, order);
    gameStateRef.current = nextState;
    setGameState(nextState);
    audioEngine.play('select');
    sceneRef.current?.syncUnits(nextState.units, pinnedUnitIdRef.current ?? undefined);
    sceneRef.current?.syncIntentOverlay(
      nextState.units,
      showIntentOverlayRef.current,
      pinnedUnitIdRef.current ?? undefined,
    );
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
    ? gameState.units.find((u) => u.id === pinnedUnitId && (u.alive || Boolean(u.hasCorpse)))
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
                    {u.rt?.casting && (
                      <div className="mt-0.5">
                        <div className="h-1 w-full rounded-sm bg-[#2b2010] overflow-hidden">
                          <div
                            className="h-full bg-amber-400"
                            style={{
                              width: `${Math.max(
                                0,
                                Math.min(
                                  100,
                                  (1 -
                                    u.rt.casting.remainingSec /
                                      Math.max(0.05, u.rt.casting.totalSec)) *
                                    100,
                                ),
                              )}%`,
                            }}
                          />
                        </div>
                      </div>
                    )}
                    {!u.rt?.casting && u.rt?.consuming && (
                      <div className="mt-0.5">
                        <div className="h-1 w-full rounded-sm bg-[#0f2920] overflow-hidden">
                          <div
                            className="h-full bg-emerald-400"
                            style={{
                              width: `${Math.max(
                                0,
                                Math.min(
                                  100,
                                  (1 -
                                    u.rt.consuming.remainingSec /
                                      Math.max(0.05, u.rt.consuming.totalSec)) *
                                    100,
                                ),
                              )}%`,
                            }}
                          />
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}

          {floatingTexts.map((ft) => {
            const screen = getScreenForGrid(ft.x, ft.z);
            if (!screen) return null;

            const pres = formatFloatingTextPresentation(ft);
            const stackIdx = ft.stackIndex ?? 0;
            const stackOffsetY = stackIdx * 22;
            const stackOffsetX = stackIdx === 0 ? 0 : stackIdx % 2 === 1 ? 14 : -14;

            const floatAnimStyle = {
              left: screen.x + stackOffsetX,
              top: screen.y - 34 - stackOffsetY,
              color: pres.color,
              animationDuration: `${(1.55 / combatSpeed).toFixed(2)}s`,
              animationPlayState: combatPaused ? ('paused' as const) : ('running' as const),
            };

            const sizeClass =
              pres.kind === 'damage'
                ? ft.isCrit
                  ? 'font-mono text-2xl sm:text-[26px] font-black tabular-nums tracking-tight'
                  : 'font-mono text-lg sm:text-xl font-black tabular-nums tracking-tight'
                : pres.kind === 'heal' || pres.kind === 'status_dot'
                  ? 'font-mono text-lg sm:text-xl font-black tabular-nums tracking-tight'
                  : pres.kind === 'dodge'
                    ? 'text-xs sm:text-sm font-extrabold uppercase tracking-wider'
                    : pres.kind === 'mp'
                      ? 'font-mono text-xs sm:text-sm font-extrabold tabular-nums'
                      : 'text-xs sm:text-sm font-extrabold tracking-wide';

            return (
              <div
                key={ft.id}
                style={floatAnimStyle}
                className={`animate-float-damage combat-float-text pointer-events-none select-none absolute z-10 text-center whitespace-nowrap leading-none ${sizeClass}`}
              >
                {pres.label}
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
            onLaunchCombat={() => handleLaunchDeploymentCombat()}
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

      {/* Pre-Battle Tactical Deployment & Gladiabots Doctrine Preparation Overlay */}
      {pendingDeployment && (
        <PreBattleDeploymentOverlay
          title={pendingDeployment.title}
          subtitle={pendingDeployment.subtitle}
          weather={pendingDeployment.weather}
          grid={pendingDeployment.grid}
          seed={pendingDeployment.deploySeed}
          blueDrafts={pendingDeployment.drafts.filter((d) => d.team === 'blue')}
          redDrafts={pendingDeployment.drafts.filter((d) => d.team === 'red')}
          contractRuntime={pendingDeployment.matchOptions?.contractRuntime ?? null}
          objectiveConfig={pendingDeployment.matchOptions?.objectiveConfig ?? null}
          onUpdateHeroDoctrine={handleUpdatePendingDoctrine}
          onRerollDeploymentTiles={() =>
            setPendingDeployment((prev) =>
              prev ? { ...prev, deploySeed: makeInitialSeed() } : prev,
            )
          }
          onBack={handleCancelPendingDeployment}
          onLaunchCombat={handleLaunchPendingDeployment}
        />
      )}

      {/* Real-Time Auto-Battler Combat HUD */}
      {isCombatScreen && !pendingDeployment && (
        <>
          <RealtimeBattleBar
            round={gameState.round}
            rtElapsedSec={gameState.rtElapsedSec ?? 0}
            combatPaused={combatPaused}
            runLabel={
              inTowerMatch && towerState
                ? `TORRE · ANDAR ${towerState.floor}${
                    towerState.currentFloorSpec.isBossFloor ? ' (CHEFE)' : ''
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
            inspectedUnitId={pinnedUnitId}
            muted={muted}
            showLog={showLog}
            onSelectUnit={(u: CombatUnit) => {
              sceneRef.current?.focusTile(
                u.rt?.worldX ?? u.x,
                u.rt?.worldZ ?? u.z,
                u.footprintSize,
              );
              setPinnedUnitId(u.id);
              audioEngine.play('select');
            }}
            onToggleMute={handleToggleMute}
            onToggleLog={() => setShowLog((s) => !s)}
            onRetreat={handleRetreatFromContract}
            onReturnToSetup={handleBackToSetup}
          />

          {/* Unified Canonical Objective, Real-Time Timer & Reward Restrictions HUD (Seção 5) */}
          {gameState.phase === 'combat' && (gameState.objectiveRuntime || gameState.contractRuntime) && (() => {
            const obj = gameState.objectiveRuntime;
            const cr = gameState.contractRuntime;
            const elapsed = gameState.rtElapsedSec ?? 0;
            const timeLimit = obj?.timeLimitSec ?? cr?.timeLimitSec;
            const surviveTarget = obj?.surviveTargetSec ?? cr?.surviveTargetSec;
            const holdProgress = obj?.holdProgressSec ?? elapsed;
            const remainingSec = timeLimit !== undefined ? Math.max(0, timeLimit - elapsed) : null;
            const progressPct =
              surviveTarget !== undefined
                ? Math.min(100, Math.max(0, (holdProgress / Math.max(1, surviveTarget)) * 100))
                : timeLimit !== undefined
                  ? Math.min(100, Math.max(0, ((remainingSec ?? 0) / Math.max(1, timeLimit)) * 100))
                  : null;
            const fugitive =
              obj?.id === 'hunt' && obj.huntTargetUnitId
                ? gameState.units.find((u) => u.id === obj.huntTargetUnitId)
                : null;
            const blueHeroTotal = gameState.units.filter((u) => u.team === 'blue' && !u.isEscortNpc).length;
            const objMeta = obj ? OBJECTIVE_CATALOG[obj.id] : null;

            return (
              <div className="pointer-events-auto fixed top-20 right-3 z-20 w-76 rounded-xl border border-[#f4cc6c]/45 bg-[#0e1729] px-3.5 py-2.5 text-xs text-[#f4efe6] shadow-xl space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#f4cc6c] truncate">
                    {obj ? (objMeta?.name ?? obj.title) : cr?.title}
                  </span>
                  {surviveTarget !== undefined ? (
                    <span className="font-mono text-[11px] font-bold text-sky-300 tabular-nums shrink-0">
                      {Math.min(surviveTarget, holdProgress).toFixed(1)}s / {surviveTarget}s
                    </span>
                  ) : remainingSec !== null ? (
                    <span
                      className={`font-mono text-[11px] font-bold tabular-nums shrink-0 ${
                        remainingSec <= 10 ? 'text-rose-300' : 'text-amber-200'
                      }`}
                    >
                      {remainingSec.toFixed(1)}s restantes
                    </span>
                  ) : null}
                </div>

                {progressPct !== null && (
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#1a2944]">
                    <div
                      className={`h-full transition-all duration-150 ${
                        surviveTarget !== undefined
                          ? 'bg-sky-400'
                          : (remainingSec ?? 99) <= 10
                            ? 'bg-rose-400'
                            : 'bg-[#f4cc6c]'
                      }`}
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>
                )}

                <p className="text-[11px] text-[#cbd5e1] leading-snug">
                  {obj?.winConditionText ?? cr?.objectiveText}
                </p>

                {/* Live Objective-Specific Metrics */}
                <div className="flex flex-wrap gap-x-3 gap-y-1 font-mono text-[10px] text-amber-200 tabular-nums">
                  {obj?.id === 'selective_elimination' && (
                    <span className="text-rose-300">
                      Alvo: MVP principal (lacaios ignorados)
                    </span>
                  )}
                  {obj?.id === 'hunt' && fugitive && (
                    <span className="text-[#f4cc6c]">
                      Fugitivo: {fugitive.name} · {Math.max(0, fugitive.hp)}/{fugitive.maxHp} PV
                    </span>
                  )}
                  {obj?.id === 'point_defense' && (() => {
                    const blueInZone = gameState.units.filter(
                      (u) =>
                        u.alive &&
                        u.team === 'blue' &&
                        !u.isEscortNpc &&
                        obj.zoneTiles.some((t) => t.x === u.x && t.z === u.z),
                    ).length;
                    return (
                      <span className={blueInZone > 0 ? 'text-emerald-300' : 'text-amber-300'}>
                        Na Zona de Controle: {blueInZone} herói(s)
                      </span>
                    );
                  })()}
                  {(obj?.id === 'ordered_retreat' || obj?.id === 'evacuation') && (
                    <span className="text-emerald-300">
                      Na Borda: {obj.escapedHeroIds.length}/
                      {obj.requiredHeroEscapes ?? blueHeroTotal} heróis
                      {obj.id === 'ordered_retreat' ? ` (≥ ${obj.minHpPctForRetreat ?? 50}% PV)` : ''}
                    </span>
                  )}
                  {cr?.kind === 'extraction' && (
                    <div className="flex flex-col gap-0.5">
                      <span>
                        Minérios Extraídos: {cr.cargoExtracted ?? 0}/{cr.cargoTarget ?? 4}
                      </span>
                      <span className="text-sky-300">
                        {cr.nextReinforcementAtSec !== undefined
                          ? `Reforço a cada 8s · Próx. em ${Math.max(0, cr.nextReinforcementAtSec - elapsed).toFixed(1)}s`
                          : 'Reforços a cada 8s após o 1º pacote'}
                      </span>
                    </div>
                  )}
                  {cr?.kind === 'sabotage' && (() => {
                    const total = cr.sabotageUnitMode
                      ? (cr.sabotageTotalUnits ?? 3)
                      : (cr.sabotageTargets ?? []).length;
                    const destroyed = cr.sabotageUnitMode
                      ? Math.max(
                          0,
                          total - gameState.units.filter((u) => u.alive && u.isSabotageTarget).length,
                        )
                      : (cr.sabotageTargets ?? []).filter((t) => t.destroyed).length;
                    return (
                      <span>
                        Alvos Sabotados: {destroyed}/{total}
                        {destroyed >= total ? ' · Recue para a borda segura!' : ''}
                      </span>
                    );
                  })()}
                  {cr?.kind === 'rescue' && (() => {
                    const scout = gameState.units.find((u) => u.isEscortNpc);
                    const rescued = Boolean(scout?.npcRescued);
                    const alarmed = Boolean(cr.rescueAlarmTriggered);
                    return (
                      <div className="flex flex-col gap-0.5">
                        <span className={rescued ? 'text-emerald-300' : 'text-amber-200'}>
                          {rescued
                            ? 'Batedor liberto — escolte até a saída'
                            : 'Batedor cativo — 0,5 s adjacente para libertar'}
                        </span>
                        <span className={alarmed ? 'text-rose-300 font-semibold' : 'text-sky-300'}>
                          {alarmed ? 'Alarme ATIVO · Reforços a cada 8s' : 'Alarme: Inativo'}
                        </span>
                      </div>
                    );
                  })()}
                  {cr?.kind === 'defense' && (
                    <span>
                      Caixas Intactas:{' '}
                      {(cr.defenseCrates ?? []).filter((c) => !c.destroyed).length}/
                      {(cr.defenseCrates ?? []).length} · Ondas em 8s e 16s
                    </span>
                  )}
                </div>

                {/* Live Reward Restrictions (Seção 5.1: nunca altera condição de vitória) */}
                {obj && obj.restrictions.length > 0 && (
                  <div className="pt-1.5 border-t border-[#1e3150] space-y-1">
                    <div className="flex items-center justify-between text-[9px] uppercase tracking-wider text-[#8fa5c4]">
                      <span>Restrições de Recompensa</span>
                      <span>Bônus · não altera vitória</span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {obj.restrictions.map((rid) => {
                        const met = evaluateCombatRestrictionLive(rid, gameState);
                        return (
                          <span
                            key={rid}
                            title={RESTRICTION_CATALOG[rid]?.description}
                            className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${
                              met
                                ? 'border-emerald-400/50 bg-emerald-950/40 text-emerald-200'
                                : 'border-rose-400/40 bg-rose-950/35 text-rose-300 line-through'
                            }`}
                          >
                            {met ? '✓ ' : '✕ '}
                            {RESTRICTION_CATALOG[rid]?.name ?? rid}
                          </span>
                        );
                      })}
                    </div>
                  </div>
                )}

                {cr?.canRetreat && (
                  <button
                    type="button"
                    onClick={handleRetreatFromContract}
                    className="w-full rounded-lg border border-emerald-400/55 bg-emerald-700/40 px-2.5 py-1.5 text-[11px] font-bold text-emerald-100 hover:bg-emerald-600/50 transition cursor-pointer"
                  >
                    Recuar / Extrair Pela Zona Segura
                  </button>
                )}
              </div>
            );
          })()}

          {/* Auto-Pause Trigger Banner (Seção 2.6) */}
          {combatPaused && autoPauseBanner && (
            <div
              role="status"
              className="pointer-events-auto fixed left-1/2 top-[76px] z-20 -translate-x-1/2 flex items-center gap-3 rounded-xl border border-[#f4cc6c]/80 bg-[#0e1a30] px-4 py-2 text-[#f1f5f9] shadow-[0_12px_28px_rgba(2,8,20,0.72)]"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-[#f4cc6c]">
                  <span>
                    {autoPauseBanner.kind === 'boss_phase'
                      ? 'Auto-Pausa · Mudança de Fase do MVP'
                      : autoPauseBanner.kind === 'boss_skill'
                        ? 'Auto-Pausa · Habilidade de Chefe'
                        : 'Auto-Pausa · Primeira Morte'}
                  </span>
                </div>
                <div className="mt-0.5 text-xs text-[#dbeafe]">
                  <span className="font-semibold">{autoPauseBanner.title}</span>
                  {autoPauseBanner.detail ? ` — ${autoPauseBanner.detail}` : ''}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  audioEngine.play('select');
                  setAutoPauseBanner(null);
                  setCombatPaused(false);
                }}
                className="rounded-lg border border-[#f4cc6c]/75 bg-[#263f6e] px-3 py-1.5 text-xs font-bold text-[#fde6a8] hover:bg-[#31508a] transition cursor-pointer shrink-0"
              >
                Continuar (Espaço)
              </button>
            </div>
          )}

          {/* Subtle Contextual Legend for Intent Overlay / Debug Manual Mode */}
          {(debugManualMode || (showIntentOverlay && combatPaused)) && (
            <div className="pointer-events-none fixed bottom-14 left-3 z-20 flex flex-col gap-1">
              {debugManualMode && (
                <div className="rounded-lg border border-[#f59e0b]/70 bg-[#291b0d] px-2.5 py-1 text-[11px] font-medium text-[#fde68a]">
                  Modo Manual (Depuração): selecione um herói azul e clique em uma casela para mover ou em um inimigo para atacar.
                </div>
              )}
              {showIntentOverlay && combatPaused && (
                <div className="flex flex-wrap items-center gap-2.5 rounded-lg border border-[#2d4875] bg-[#0e1729] px-2.5 py-1 text-[10px] font-semibold text-[#cbd5e1]">
                  <span className="flex items-center gap-1">
                    <span className="inline-block h-2 w-2 rounded-full bg-[#f87171]" /> Ataque
                  </span>
                  <span className="flex items-center gap-1">
                    <span className="inline-block h-2 w-2 rounded-full bg-[#fbbf24]" /> Conjuração
                  </span>
                  <span className="flex items-center gap-1">
                    <span className="inline-block h-2 w-2 rounded-full bg-[#34d399]" /> Cura/Suporte
                  </span>
                  <span className="flex items-center gap-1">
                    <span className="inline-block h-2 w-2 rounded-full bg-[#38bdf8]" /> Movimento
                  </span>
                </div>
              )}
            </div>
          )}

          {/* Live Unit Inspector (click any hero/monster in the 3D arena or top strip) */}
          {pinnedUnitData && (
            <RealtimeUnitInspector
              unit={pinnedUnitData}
              allUnits={gameState.units}
              inRunMode={inCampaignOrTower}
              debugManualMode={debugManualMode}
              onIssueManualOrder={handleIssueManualDebugOrder}
              onClose={() => {
                setPinnedUnitId(null);
                sceneRef.current?.syncUnits(gameState.units, undefined);
                sceneRef.current?.syncIntentOverlay(
                  gameState.units,
                  showIntentOverlay,
                  undefined,
                );
              }}
              onFocusCamera={(u) =>
                sceneRef.current?.focusTile(
                  u.rt?.worldX ?? u.x,
                  u.rt?.worldZ ?? u.z,
                  u.footprintSize,
                )
              }
            />
          )}

          <CombatLogDrawer
            logs={gameState.logs}
            open={showLog}
            onClose={() => setShowLog(false)}
          />

          {gameState.phase === 'combat' && (
            <CombatSpeedControlsBox
              combatPaused={combatPaused}
              combatSpeed={combatSpeed}
              showIntentOverlay={showIntentOverlay}
              autoPauseEnabled={autoPauseEnabled}
              debugManualMode={debugManualMode}
              onTogglePause={handleToggleCombatPause}
              onSelectSpeed={handleSelectCombatSpeed}
              onToggleIntentOverlay={handleToggleIntentOverlay}
              onToggleAutoPause={handleToggleAutoPause}
              onToggleDebugManualMode={handleToggleDebugManualMode}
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
            onRetryRunRoom={inRunMatch && runState ? handleRetryRunRoom : undefined}
            onReturnToCampaignHub={() => {
              setContractFailureReason(null);
              if (runState?.preBattleRunSnapshot) {
                const restored = restoreRunFromPreBattleSnapshot(runState);
                setRunState(restored);
              }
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
