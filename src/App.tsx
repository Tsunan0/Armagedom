import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActionDock, SelectedActionMode } from './components/ActionDock';
import { Act1HubScreen } from './components/Act1HubScreen';
import { CombatLogDrawer } from './components/CombatLogDrawer';
import { CustomizeOverlay } from './components/CustomizeOverlay';
import { DeploymentScreen } from './components/DeploymentScreen';
import { DiceRollPopup } from './components/DiceRollPopup';
import { GameOverModal } from './components/GameOverModal';
import { InitiativeBar } from './components/InitiativeBar';
import { RunRewardModal } from './components/RunRewardModal';
import { SetupOverlay } from './components/SetupOverlay';
import { TacticalTooltip } from './components/TacticalTooltip';
import { VillageModal } from './components/VillageModal';
import { decideNextAiStep } from './game/aiController';
import { audioEngine } from './game/audioEngine';
import {
  ActionResolution,
  buildUnitDraftsFromSlotLists,
  createCombatMatch,
  createInitialStats,
  endUnitTurn,
  executeConsumableInCombat,
  executeMove,
  executeSkill,
  generateBalancedRandomMatchDrafts,
  getActiveUnit,
  getAvailableMoveTiles,
  getEffectiveSkillRange,
  getSkillPreview,
} from './game/combatEngine';
import { generateAct1ArenaGrid, generateProceduralMap } from './game/mapGenerator';
import {
  awardGloryShardsToMeta,
  getRelicSanctuaryBonuses,
  loadMetaProgress,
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
import { APTITUDE_DEFINITIONS } from './game/proficiencies';
import {
  applyTrainingTomeInRun,
  buildAct1MissionContext,
  buyMarketOfferInRun,
  createNewAct1RunState,
  dismissDistrictEventResult,
  enterDistrictStage,
  equipItemInRun,
  finalizeAct1CombatDefeat,
  finalizeAct1CombatVictory,
  finishStageMarketNode,
  finishStageRestNode,
  imbueArmorInBlacksmith,
  imbueWeaponInBlacksmith,
  loadSavedRun,
  performCampShortRest,
  performCampTraining,
  resolveDistrictEventChoice,
  saveRunState,
  selectRunReward,
  sellItemInBlacksmith,
  setBranchChoiceInRun,
  toggleDeployHeroInRun,
  usePotionOutsideCombat,
} from './game/runManager';
import {
  ArenaDensitySelection,
  ArmorId,
  CombatUnit,
  ConsumableId,
  DicePopupEvent,
  DistrictId,
  ElementType,
  GameState,
  GridCoord,
  MainHandId,
  MapSize,
  MetaProgressState,
  ProficiencyBranch,
  ProficiencyCategoryId,
  RunState,
  SkillPreview,
  SoundEventType,
  SpawnMode,
  TileData,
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
}

const DEFAULT_BLUE_SLOTS: UnitClassId[] = ['combatant', 'combatant', 'combatant'];
const DEFAULT_RED_SLOTS: UnitClassId[] = ['combatant', 'combatant', 'combatant'];
const DEFAULT_ADD_CYCLE: UnitClassId[] = [
  'combatant',
  'combatant',
  'goblin',
  'orc_monster',
  'skeleton',
  'golem',
  'harpy_specter',
  'slime',
];

function makeInitialSeed(): number {
  return Math.floor(10000 + Math.random() * 90000);
}

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<TacticalSceneManager | null>(null);

  const [mapSize, setMapSize] = useState<MapSize>(9);
  const [arenaDensity, setArenaDensity] = useState<ArenaDensitySelection>('random');
  const [mapSeed, setMapSeed] = useState<number>(makeInitialSeed);
  const [weather, setWeather] = useState<WeatherType>('clear');
  const [blueSlots, setBlueSlots] = useState<UnitClassId[]>(DEFAULT_BLUE_SLOTS);
  const [redSlots, setRedSlots] = useState<UnitClassId[]>(DEFAULT_RED_SLOTS);
  const [customDrafts, setCustomDrafts] = useState<UnitCustomizationDraft[]>([]);
  const [muted, setMuted] = useState<boolean>(false);

  const [metaProgress, setMetaProgress] = useState<MetaProgressState>(() =>
    loadMetaProgress(),
  );
  const [runState, setRunState] = useState<RunState | null>(() => loadSavedRun());
  const [inRunMatch, setInRunMatch] = useState<boolean>(false);
  const [deploymentDistrict, setDeploymentDistrict] = useState<DistrictId | null>(null);
  const [deploymentSeed, setDeploymentSeed] = useState<number>(makeInitialSeed);

  const [previewGrid, setPreviewGrid] = useState<TileData[][]>(() =>
    generateProceduralMap(9, mapSeed, 'random'),
  );

  const [gameState, setGameState] = useState<GameState>(() => ({
    phase: 'setup',
    mapSize: 9,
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
  }));

  const [selectedAction, setSelectedAction] = useState<SelectedActionMode>(null);
  const [hoveredCoord, setHoveredCoord] = useState<GridCoord | null>(null);
  const [pinnedUnitId, setPinnedUnitId] = useState<string | null>(null);
  const [isAnimating, setIsAnimating] = useState<boolean>(false);
  const [autoAiMode, setAutoAiMode] = useState<boolean>(false);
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
  const timeoutsRef = useRef<number[]>([]);
  const lastSpawnModeRef = useRef<SpawnMode>('standard');
  const lastDraftsRef = useRef<UnitCustomizationDraft[]>([]);
  const lastWeatherRef = useRef<WeatherType>('clear');
  const processedRunEndRef = useRef<boolean>(false);

  // Refs for stable event callbacks inside Three.js manager
  const gameStateRef = useRef(gameState);
  gameStateRef.current = gameState;
  const selectedActionRef = useRef(selectedAction);
  selectedActionRef.current = selectedAction;
  const isAnimatingRef = useRef(isAnimating);
  isAnimatingRef.current = isAnimating;
  const autoAiModeRef = useRef(autoAiMode);
  autoAiModeRef.current = autoAiMode;

  const activeUnit = useMemo(() => getActiveUnit(gameState), [gameState]);

  const clearScheduledTimeouts = useCallback(() => {
    for (const id of timeoutsRef.current) {
      window.clearTimeout(id);
    }
    timeoutsRef.current = [];
  }, []);

  const scheduleTimeout = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      timeoutsRef.current = timeoutsRef.current.filter((t) => t !== id);
      fn();
    }, ms);
    timeoutsRef.current.push(id);
    return id;
  }, []);

  const spawnFloatingTexts = useCallback(
    (visuals: VisualEvent[]) => {
      const texts = visuals
        .filter((v) => v.type === 'floating_text' && v.text)
        .map((v) => ({
          id: v.id,
          x: v.to.x,
          z: v.to.z,
          text: v.text!,
          subtext: v.subtext,
          color: v.color,
          isCrit: v.isCrit,
        }));
      if (texts.length === 0) return;

      setFloatingTexts((prev) => [...prev, ...texts]);
      scheduleTimeout(() => {
        const ids = new Set(texts.map((t) => t.id));
        setFloatingTexts((prev) => prev.filter((item) => !ids.has(item.id)));
      }, 4800);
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

      // 1. Movement path animation
      if (res.movePath && res.movePath.length > 0) {
        setGameState(res.state);
        const movedUnit = getActiveUnit(res.state);
        if (movedUnit) {
          setIsAnimating(true);
          mgr.setAimLine(null);
          mgr.animateUnitMove(
            movedUnit.id,
            res.movePath,
            () => audioEngine.play('footstep'),
            () => {
              setIsAnimating(false);
              mgr.syncUnits(res.state.units, getActiveUnit(res.state)?.id);
              if (res.visuals.length > 0) {
                spawnFloatingTexts(res.visuals);
              }
              onDone?.();
            },
          );
          return;
        }
      }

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
        ]);
        const endSoundSet = new Set<SoundEventType>(['victory', 'defeat']);

        const launchSounds = res.sounds.filter((s) => launchSoundSet.has(s));
        const endSounds = res.sounds.filter((s) => endSoundSet.has(s));
        const impactSounds = res.sounds.filter(
          (s) => !launchSoundSet.has(s) && !endSoundSet.has(s) && s !== 'dice',
        );

        const rollLockMs = 650;
        const popupDuration = 3650; // 650ms roll + 3000ms result on screen
        const projVisual = launchVisuals.find((v) => v.type === 'projectile');
        const hasDodge = impactVisuals.some(
          (v) => v.type === 'hit_reaction' && v.isHit === false,
        );
        const hasHitReaction = impactVisuals.some(
          (v) => v.type === 'hit_reaction' && v.isHit !== false,
        );
        // Projectile contacts at 450ms (bullet), 720ms (dart), or 960ms (arrow/magic); melee is 0ms
        const flightMs = projVisual
          ? projVisual.style === 'bullet'
            ? 450
            : projVisual.style === 'dart'
              ? 720
              : 960
          : 0;
        const prevDeadCount = gameStateRef.current.units.filter((u) => !u.alive).length;
        const nextDeadCount = res.state.units.filter((u) => !u.alive).length;
        const anyUnitDied = nextDeadCount > prevDeadCount;
        const reactionTail = Math.max(
          hasDodge ? 2150 : hasHitReaction ? 1310 : 750,
          anyUnitDied ? 1050 : 0,
        );

        if (res.dicePopups[0].kind !== 'save') {
          // 1. Show primary inverted dodge / roll popup first
          setActiveDicePopup({
            event: res.dicePopups[0],
            durationMs: popupDuration,
            rollLockMs,
          });
          audioEngine.play('dice');

          // 2. Close popup cleanly, THEN launch attack animation so nothing is hidden
          scheduleTimeout(() => {
            setActiveDicePopup(null);
          }, popupDuration);

          const attackStartDelay = popupDuration + 80;
          scheduleTimeout(() => {
            launchSounds.forEach((s) => audioEngine.play(s));
            if (launchVisuals.length > 0) {
              mgr.playVisualEvents(launchVisuals);
            }
          }, attackStartDelay);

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
            if (impactVisuals.length > 0) {
              mgr.playVisualEvents(impactVisuals);
              spawnFloatingTexts(impactVisuals);
            }
          }, impactDelay);

          // 4. Any secondary popups (e.g. AoE extra targets or barrel save) appear after impact
          let secondaryEnd = 0;
          if (res.dicePopups.length > 1) {
            const secondaryStart = impactDelay + 250;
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
            impactDelay + reactionTail,
            secondaryEnd + 60,
          );
          scheduleTimeout(() => {
            setActiveDicePopup(null);
            setGameState(res.state);
            mgr.syncObstacles(res.state.grid);
            mgr.syncUnits(res.state.units, getActiveUnit(res.state)?.id);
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
        const nextRun = finalizeAct1CombatVictory(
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
        }
      } else if (gameState.winner === 'red' && runState.active) {
        const nextRun = finalizeAct1CombatDefeat(runState);
        if (!nextRun.act1Stats.gloryClaimed) {
          const nextMeta = awardGloryShardsToMeta(
            metaProgress,
            nextRun.act1Stats,
            false,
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
        }
      }
    }
  }, [
    gameState.phase,
    gameState.winner,
    gameState.units,
    gameState.stats,
    inRunMatch,
    runState,
    metaProgress,
  ]);

  // Reachable tiles for active blue unit
  const reachableMap = useMemo(() => {
    if (
      gameState.phase !== 'combat' ||
      autoAiMode ||
      !activeUnit ||
      activeUnit.team !== 'blue'
    ) {
      return new Map<string, { cost: number; parent: string | null }>();
    }
    const availMove = getAvailableMoveTiles(activeUnit);
    if (availMove <= 0) {
      return new Map<string, { cost: number; parent: string | null }>();
    }
    return computeReachableTiles(
      gameState.grid,
      gameState.mapSize,
      gameState.units,
      activeUnit,
      availMove,
      gameState.weather,
    );
  }, [gameState, activeUnit, autoAiMode]);

  const handleTileClick = useCallback(
    (coord: GridCoord) => {
      const st = gameStateRef.current;
      if (st.phase !== 'combat' || isAnimatingRef.current) return;
      const curUnit = getActiveUnit(st);
      const act = selectedActionRef.current;

      if (curUnit && curUnit.team === 'blue' && !autoAiModeRef.current) {
        // 1. If a skill is selected and target is valid, execute it
        if (act?.type === 'skill') {
          const skill = getUnitSkillById(curUnit, act.skillId);
          if (skill) {
            const prev = getSkillPreview(st, curUnit, skill, coord.x, coord.z);
            if (prev.valid) {
              const res = executeSkill(st, curUnit.id, skill.id, coord.x, coord.z);
              setSelectedAction(null);
              applyResolution(res);
              return;
            }
          }
        }

        // 2. If in move mode (or no skill selected and clicked a reachable floor tile)
        const availMove = getAvailableMoveTiles(curUnit);
        if (availMove > 0 && (!act || act.type === 'move')) {
          const reach = computeReachableTiles(
            st.grid,
            st.mapSize,
            st.units,
            curUnit,
            availMove,
            st.weather,
          );
          if (reach.has(`${coord.x},${coord.z}`)) {
            const res = executeMove(st, curUnit.id, coord.x, coord.z);
            const movedUnit = getActiveUnit(res.state);
            const nextAvail = movedUnit ? getAvailableMoveTiles(movedUnit) : 0;
            setSelectedAction(nextAvail > 0 ? { type: 'move' } : null);
            applyResolution(res);
            return;
          }
        }
      }

      // 3. No valid skill/move executed: clicking a unit token pins its status bar without interfering with attacks
      const clickedUnit = isTileOccupiedByUnit(coord.x, coord.z, st.units);
      if (clickedUnit && clickedUnit.alive) {
        setPinnedUnitId(clickedUnit.id);
        audioEngine.play('select');
      } else {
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
        const map: Record<string, ProjectedUnitPos> = {};
        for (const p of positions) map[p.id] = p;
        setProjectedPositions(map);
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
      (gameState.phase !== 'setup' && gameState.phase !== 'customize') ||
      !sceneRef.current
    ) {
      return;
    }
    sceneRef.current.setSetupOrbit(true);
    sceneRef.current.setWeather(weather);
    sceneRef.current.syncUnits([], undefined);
    sceneRef.current.syncBoard(previewGrid, mapSize, true);
  }, [gameState.phase, previewGrid, mapSize, weather]);

  // Compute grid highlights & path preview during combat
  useEffect(() => {
    const mgr = sceneRef.current;
    if (!mgr) return;

    if (
      gameState.phase !== 'combat' ||
      autoAiMode ||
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

    if (selectedAction?.type === 'skill') {
      const skill = getUnitSkillById(activeUnit, selectedAction.skillId);
      if (skill) {
        for (let z = 0; z < gameState.mapSize; z++) {
          for (let x = 0; x < gameState.mapSize; x++) {
            const p = getSkillPreview(gameState, activeUnit, skill, x, z);
            if (p.valid) {
              const key = `${x},${z}`;
              if (
                skill.targetType === 'ally' ||
                skill.targetType === 'self' ||
                skill.targetType === 'area_3x3_ally'
              ) {
                healTiles.add(key);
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
            skill.targetType !== 'area_3x3_ally' &&
            skill.id !== 'rw_mark_target'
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
                  bx < gameState.mapSize &&
                  bz >= 0 &&
                  bz < gameState.mapSize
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
  }, [gameState, activeUnit, selectedAction, hoveredCoord, reachableMap, isAnimating, autoAiMode]);

  // Center camera on the active unit and default to move mode on turn change
  useEffect(() => {
    if (gameState.phase === 'combat' && activeUnit) {
      sceneRef.current?.focusTile(activeUnit.x, activeUnit.z);
      if (
        activeUnit.team === 'blue' &&
        !autoAiMode &&
        getAvailableMoveTiles(activeUnit) > 0
      ) {
        setSelectedAction({ type: 'move' });
      } else {
        setSelectedAction(null);
      }
    } else {
      setSelectedAction(null);
    }
  }, [gameState.phase, gameState.activeTurnIndex, gameState.round, activeUnit?.id, autoAiMode]);

  // Tactical AI Turn Loop (Red team, plus Blue team during Combate Automático)
  useEffect(() => {
    if (
      gameState.phase !== 'combat' ||
      !activeUnit ||
      (activeUnit.team !== 'red' && !autoAiMode) ||
      isAnimating
    ) {
      return;
    }

    const timer = window.setTimeout(() => {
      const latestState = gameStateRef.current;
      const latestUnit = getActiveUnit(latestState);
      if (
        latestState.phase !== 'combat' ||
        !latestUnit ||
        (latestUnit.team !== 'red' && !autoAiModeRef.current) ||
        isAnimatingRef.current
      ) {
        return;
      }

      const step = decideNextAiStep(latestState, latestUnit);
      if (step.type === 'move') {
        const res = executeMove(latestState, latestUnit.id, step.x, step.z);
        applyResolution(res);
      } else if (step.type === 'skill') {
        const res = executeSkill(
          latestState,
          latestUnit.id,
          step.skillId,
          step.tx,
          step.tz,
        );
        applyResolution(res);
      } else {
        const res = endUnitTurn(latestState);
        applyResolution(res);
      }
    }, 370);

    return () => window.clearTimeout(timer);
  }, [gameState, activeUnit, isAnimating, autoAiMode, applyResolution]);

  // Keyboard shortcuts during combat
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        gameStateRef.current.phase !== 'combat' ||
        isAnimatingRef.current ||
        autoAiModeRef.current
      ) {
        return;
      }
      const cur = getActiveUnit(gameStateRef.current);
      if (!cur || cur.team !== 'blue') return;

      if (e.code === 'KeyM' && getAvailableMoveTiles(cur) > 0) {
        audioEngine.play('select');
        setSelectedAction((prev) =>
          prev?.type === 'move' ? null : { type: 'move' },
        );
      } else if (e.code === 'Space') {
        e.preventDefault();
        const res = endUnitTurn(gameStateRef.current);
        applyResolution(res);
      } else if (
        ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8'].includes(
          e.code,
        )
      ) {
        const idx = Number(e.code.replace('Digit', '')) - 1;
        const skill = getUnitSkillsForCombatUnit(cur)[idx];
        if (skill) {
          if (skill.targetType === 'self') {
            const prev = getSkillPreview(
              gameStateRef.current,
              cur,
              skill,
              cur.x,
              cur.z,
            );
            if (!prev.valid) return;
            audioEngine.play('select');
            const res = executeSkill(
              gameStateRef.current,
              cur.id,
              skill.id,
              cur.x,
              cur.z,
            );
            const updatedSelf = getActiveUnit(res.state);
            const shouldSelectMove =
              Boolean(skill.grantsFullMove || skill.grantsMoveTiles) &&
              Boolean(updatedSelf && getAvailableMoveTiles(updatedSelf) > 0);
            setSelectedAction(shouldSelectMove ? { type: 'move' } : null);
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
  const handleChangeMapSize = (size: MapSize) => {
    audioEngine.play('select');
    const seed = makeInitialSeed();
    setMapSize(size);
    setMapSeed(seed);
    setPreviewGrid(generateProceduralMap(size, seed, arenaDensity));
  };

  const handleChangeArenaDensity = (nextDensity: ArenaDensitySelection) => {
    audioEngine.play('select');
    const seed = makeInitialSeed();
    setArenaDensity(nextDensity);
    setMapSeed(seed);
    setPreviewGrid(generateProceduralMap(mapSize, seed, nextDensity));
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
    setPreviewGrid(generateProceduralMap(mapSize, seed, arenaDensity));
  };

  const handleChangeTeamSize = (team: 'blue' | 'red', delta: number) => {
    audioEngine.play('select');
    const updater = (prev: UnitClassId[]): UnitClassId[] => {
      const nextLen = prev.length + delta;
      if (nextLen < 1 || nextLen > 6) return prev;
      if (delta < 0) {
        return prev.slice(0, nextLen);
      }
      const nextClass = DEFAULT_ADD_CYCLE[prev.length % DEFAULT_ADD_CYCLE.length];
      return [...prev, nextClass];
    };
    if (team === 'blue') setBlueSlots(updater);
    else setRedSlots(updater);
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
    if (preset === 'balanced') {
      setBlueSlots(['combatant', 'combatant', 'combatant']);
      setRedSlots(['combatant', 'combatant', 'combatant']);
    } else if (preset === 'skirmish') {
      setBlueSlots(['combatant', 'combatant']);
      setRedSlots(['combatant', 'combatant']);
    } else {
      setBlueSlots(['combatant', 'combatant', 'combatant', 'combatant']);
      setRedSlots(['combatant', 'combatant', 'combatant', 'combatant']);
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
  ) => {
    clearScheduledTimeouts();
    setPinnedUnitId(null);
    setFloatingTexts([]);
    processedRunEndRef.current = false;
    lastSpawnModeRef.current = spawnMode;
    lastDraftsRef.current = drafts;
    lastWeatherRef.current = matchWeather;

    const res = createCombatMatch(
      size,
      seed,
      matchWeather,
      grid,
      drafts,
      spawnMode,
      matchOptions,
    );
    setGameState(res.state);

    if (sceneRef.current) {
      sceneRef.current.setSetupOrbit(false);
      sceneRef.current.setWeather(matchWeather);
      sceneRef.current.setAimLine(null);
      sceneRef.current.syncBoard(res.state.grid, size, false);
      sceneRef.current.syncUnits(
        res.state.units,
        getActiveUnit(res.state)?.id,
      );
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

  // Normal Combat -> opens intermediate customization screen (Free Lv 1-5)
  const handleStartCombat = () => {
    audioEngine.play('select');
    setAutoAiMode(false);
    setInRunMatch(false);
    const drafts = buildUnitDraftsFromSlotLists(blueSlots, redSlots, false);
    setCustomDrafts(drafts);
    setGameState((prev) => ({ ...prev, phase: 'customize', weather }));
  };

  // Auto Combat -> Normal opens customize; Random auto-equips coherent gear/subclasses & spawns scattered
  const handleAutoCombat = (mode: 'normal' | 'random') => {
    audioEngine.play('select');
    setAutoAiMode(true);
    setInRunMatch(false);
    if (mode === 'random') {
      const { blueSlots: rBlue, redSlots: rRed, drafts: randomDrafts } =
        generateBalancedRandomMatchDrafts(mapSize);
      const newSeed = makeInitialSeed();
      const newGrid = generateProceduralMap(mapSize, newSeed, arenaDensity);
      setBlueSlots(rBlue);
      setRedSlots(rRed);
      setMapSeed(newSeed);
      setPreviewGrid(newGrid);
      setCustomDrafts(randomDrafts);
      startMatchWithGrid(newGrid, mapSize, newSeed, weather, randomDrafts, 'scattered');
    } else {
      const drafts = buildUnitDraftsFromSlotLists(blueSlots, redSlots, false);
      setCustomDrafts(drafts);
      setGameState((prev) => ({ ...prev, phase: 'customize', weather }));
    }
  };

  // Random Combat -> auto-picks coherent race/gear/subclasses and scatters units
  const handleRandomCombat = () => {
    audioEngine.play('select');
    setAutoAiMode(false);
    setInRunMatch(false);
    const { blueSlots: rBlue, redSlots: rRed, drafts: randomDrafts } =
      generateBalancedRandomMatchDrafts(mapSize);
    const newSeed = makeInitialSeed();
    const newGrid = generateProceduralMap(mapSize, newSeed, arenaDensity);
    setBlueSlots(rBlue);
    setRedSlots(rRed);
    setMapSeed(newSeed);
    setPreviewGrid(newGrid);
    setCustomDrafts(randomDrafts);
    startMatchWithGrid(newGrid, mapSize, newSeed, weather, randomDrafts, 'scattered');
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
      audioEngine.play('buff');
      setMetaProgress(nextMeta);
    }
  };

  const handleStartNewRun = () => {
    clearScheduledTimeouts();
    audioEngine.play('select');
    setAutoAiMode(false);
    setInRunMatch(true);
    setDeploymentDistrict(null);
    const newRun = createNewAct1RunState(metaProgress);
    setRunState(newRun);
    setGameState((prev) => ({
      ...prev,
      phase: 'act1_hub',
      units: [],
      winner: null,
    }));
  };

  const handleContinueRun = () => {
    if (!runState || !runState.active || runState.completedRun || runState.failedRun) return;
    clearScheduledTimeouts();
    audioEngine.play('select');
    setAutoAiMode(false);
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
    const grid = generateAct1ArenaGrid(stage.arena, threatLevel, deploymentSeed);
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
      audioEngine.play('buff');
      setRunState(nextRun);
    }
  };

  const handleUsePotionOutsideCombat = (draftId: string) => {
    if (!runState) return;
    const nextRun = usePotionOutsideCombat(runState, draftId, metaProgress);
    if (nextRun !== runState) {
      audioEngine.play('heal');
      setRunState(nextRun);
    }
  };

  const handleEquipItemInRun = (
    draftId: string,
    slot: 'mainHand' | 'offHand' | 'armor' | 'ring' | 'amulet',
    itemId: string,
  ) => {
    if (!runState || !runState.active) return;
    audioEngine.play('select');
    const nextRun = equipItemInRun(runState, draftId, slot, itemId);
    setRunState(nextRun);
  };

  const handleBuyMarketOfferInRun = (offerId: string) => {
    if (!runState || !runState.active) return;
    const nextRun = buyMarketOfferInRun(runState, offerId);
    if (nextRun !== runState) {
      audioEngine.play('buff');
      setRunState(nextRun);
    }
  };

  const handleSellItemInBlacksmith = (
    slot: 'mainHand' | 'offHand' | 'armor' | 'ring' | 'amulet',
    itemId: string,
  ) => {
    if (!runState || !runState.active) return;
    const nextRun = sellItemInBlacksmith(runState, slot, itemId);
    if (nextRun !== runState) {
      audioEngine.play('select');
      setRunState(nextRun);
    }
  };

  const handleImbueWeaponInBlacksmith = (
    mainHandId: MainHandId,
    element: ElementType,
  ) => {
    if (!runState || !runState.active) return;
    const nextRun = imbueWeaponInBlacksmith(runState, mainHandId, element);
    if (nextRun !== runState) {
      audioEngine.play('buff');
      setRunState(nextRun);
    }
  };

  const handleImbueArmorInBlacksmith = (
    armorId: ArmorId,
    element: ElementType,
  ) => {
    if (!runState || !runState.active) return;
    const nextRun = imbueArmorInBlacksmith(runState, armorId, element);
    if (nextRun !== runState) {
      audioEngine.play('buff');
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

  const handleUseTomeInRun = (draftId: string, category: ProficiencyCategoryId) => {
    if (!runState) return;
    audioEngine.play('buff');
    const nextRun = applyTrainingTomeInRun(runState, draftId, category);
    setRunState(nextRun);
  };

  const handleChooseBranchInRun = (
    draftId: string,
    category: ProficiencyCategoryId,
    branch: ProficiencyBranch,
  ) => {
    if (!runState) return;
    audioEngine.play('select');
    const nextRun = setBranchChoiceInRun(runState, draftId, category, branch);
    setRunState(nextRun);
  };

  const handleLaunchDeploymentCombat = () => {
    if (!runState || !deploymentDistrict || !deploymentContext) return;
    const ctx = buildAct1MissionContext(runState, deploymentDistrict);
    if (!ctx) return;

    audioEngine.play('select');
    setAutoAiMode(false);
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
    setMapSize(card.mapSize);
    setMapSeed(deploymentSeed);
    setWeather(card.weather);
    setPreviewGrid(grid);
    setCustomDrafts(stageDrafts);

    startMatchWithGrid(
      grid,
      card.mapSize,
      deploymentSeed,
      card.weather,
      stageDrafts,
      'scattered',
      {
        metaBonus: getRelicSanctuaryBonuses(metaProgress),
      },
    );
  };

  const handleRunSelectReward = (optionId: string) => {
    if (!runState) return;
    audioEngine.play('select');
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

  const handleUseConsumableInCombat = (item: ConsumableId) => {
    if (gameState.phase !== 'combat' || isAnimating || autoAiMode) return;
    if (!inRunMatch || !runState || !activeUnit || activeUnit.team !== 'blue') return;
    if (item === 'potion' && runState.potions <= 0) return;
    if (item === 'antidote' && runState.antidotes <= 0) return;

    const res = executeConsumableInCombat(gameState, activeUnit.id, item);
    if (res.state === gameState) return;

    const nextRun: RunState = {
      ...runState,
      potions: item === 'potion' ? Math.max(0, runState.potions - 1) : runState.potions,
      antidotes:
        item === 'antidote' ? Math.max(0, runState.antidotes - 1) : runState.antidotes,
    };
    saveRunState(nextRun);
    setRunState(nextRun);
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
      // Preserve run squad proficiencies/HP, only randomize coherent gear within unlocked Run arsenal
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
    startMatchWithGrid(
      previewGrid,
      mapSize,
      mapSeed,
      weather,
      customDrafts,
      'standard',
    );
  };

  const handleRematchSameMap = () => {
    const drafts =
      lastDraftsRef.current.length > 0
        ? lastDraftsRef.current
        : buildUnitDraftsFromSlotLists(blueSlots, redSlots, false);
    startMatchWithGrid(
      previewGrid,
      mapSize,
      mapSeed,
      lastWeatherRef.current,
      drafts,
      lastSpawnModeRef.current,
    );
  };

  const handleRematchNewMap = () => {
    const newSeed = makeInitialSeed();
    const newGrid = generateProceduralMap(mapSize, newSeed, arenaDensity);
    setMapSeed(newSeed);
    setPreviewGrid(newGrid);
    const drafts =
      lastDraftsRef.current.length > 0
        ? lastDraftsRef.current
        : buildUnitDraftsFromSlotLists(blueSlots, redSlots, false);
    startMatchWithGrid(
      newGrid,
      mapSize,
      newSeed,
      lastWeatherRef.current,
      drafts,
      lastSpawnModeRef.current,
    );
  };

  const handleBackToSetup = () => {
    clearScheduledTimeouts();
    setPinnedUnitId(null);
    setActiveDicePopup(null);
    setIsAnimating(false);
    setAutoAiMode(false);
    setDeploymentDistrict(null);
    setFloatingTexts([]);
    sceneRef.current?.setAimLine(null);
    audioEngine.play('select');
    if (runState?.completedRun || runState?.failedRun) {
      saveRunState(null);
      setRunState(null);
    }
    setInRunMatch(false);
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

  const handleToggleAutoAi = () => {
    audioEngine.play('select');
    setAutoAiMode((prev) => {
      const next = !prev;
      if (next) {
        setSelectedAction(null);
      }
      return next;
    });
  };

  const handleSelectAction = (mode: SelectedActionMode) => {
    audioEngine.play('select');
    // If pure self-target skill, execute immediately on click!
    if (mode?.type === 'skill' && activeUnit && activeUnit.team === 'blue') {
      const skill = getUnitSkillById(activeUnit, mode.skillId);
      if (skill && skill.targetType === 'self') {
        const res = executeSkill(
          gameState,
          activeUnit.id,
          skill.id,
          activeUnit.x,
          activeUnit.z,
        );
        const updatedSelf = getActiveUnit(res.state);
        const shouldSelectMove =
          Boolean(skill.grantsFullMove || skill.grantsMoveTiles) &&
          Boolean(updatedSelf && getAvailableMoveTiles(updatedSelf) > 0);
        setSelectedAction(shouldSelectMove ? { type: 'move' } : null);
        applyResolution(res);
        return;
      }
    }
    setSelectedAction(mode);
  };

  const handleEndTurn = () => {
    if (isAnimating) return;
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
      ? getUnitSkillById(activeUnit, selectedAction.skillId)
      : undefined;

  const hoverSkillPreview: SkillPreview | undefined = useMemo(() => {
    if (
      gameState.phase !== 'combat' ||
      autoAiMode ||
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
    );
  }, [gameState, activeUnit, activeSkillDef, hoveredCoord, autoAiMode]);

  // Project floating texts to screen using nearest unit or grid fallback
  const getScreenForGrid = (gx: number, gz: number): { x: number; y: number } | null => {
    const unitAt = gameState.units.find((u) => u.x === gx && u.z === gz);
    if (unitAt && projectedPositions[unitAt.id]) {
      return {
        x: projectedPositions[unitAt.id].screenX,
        y: projectedPositions[unitAt.id].screenY,
      };
    }
    const w = window.innerWidth / 2;
    const h = window.innerHeight / 2;
    const half = (gameState.mapSize - 1) / 2;
    return {
      x: w + (gx - half) * 32,
      y: h + (gz - half) * 20 - 30,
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
                u.physicalRdShred > 0 ||
                u.status.prone ||
                isIncapacitated;

              const plateCode = u.isMonster
                ? getArchetypeDisplayName(u.unitClass).slice(0, 3).toUpperCase()
                : APTITUDE_DEFINITIONS[u.aptitude ?? 'balanced'].name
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
                      {isMarked && (
                        <span className="rounded bg-amber-500 px-1 text-[#14100d]">
                          MARCADO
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
                      {u.status.blindTurns > 0 && (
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
            return (
              <div
                key={ft.id}
                style={{ left: screen.x, top: screen.y - 26, color: ft.color }}
                className="animate-float-damage absolute font-bold drop-shadow-[0_2px_4px_rgba(0,0,0,0.95)] text-center whitespace-nowrap"
              >
                <div className={ft.isCrit ? 'text-lg tracking-wide font-display' : 'text-sm'}>
                  {ft.text}
                </div>
                {ft.subtext && (
                  <div className="text-[10px] font-semibold text-amber-300">
                    {ft.subtext}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Setup Screen */}
      {gameState.phase === 'setup' && (
        <SetupOverlay
          mapSize={mapSize}
          arenaDensity={arenaDensity}
          weather={weather}
          blueSlots={blueSlots}
          redSlots={redSlots}
          muted={muted}
          savedRun={runState}
          metaProgress={metaProgress}
          onChangeMapSize={handleChangeMapSize}
          onChangeArenaDensity={handleChangeArenaDensity}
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
          onEquipItem={handleEquipItemInRun}
          onCampRest={handleCampShortRest}
          onCampTrain={handleCampTraining}
          onUsePotionOutside={handleUsePotionOutsideCombat}
          onUseTome={handleUseTomeInRun}
          onChooseBranch={handleChooseBranchInRun}
          onBuyMarketOffer={handleBuyMarketOfferInRun}
          onSellItem={handleSellItemInBlacksmith}
          onImbueWeapon={handleImbueWeaponInBlacksmith}
          onImbueArmor={handleImbueArmorInBlacksmith}
          onToggleMute={handleToggleMute}
          onReturnToMenu={handleBackToSetup}
          onAbandonRun={handleAbandonRun}
        />
      )}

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

      {/* Intermediate Race, Aptitude, Proficiency & Equipment Customization Screen */}
      {gameState.phase === 'customize' && (
        <CustomizeOverlay
          drafts={customDrafts}
          isAutoCombat={autoAiMode}
          runState={inRunMatch ? runState : null}
          onUpdateDraft={handleUpdateDraft}
          onRandomizeAllCoherent={handleRandomizeAllCoherent}
          onResetRecommendedAll={handleResetRecommendedAll}
          onUseTomeInRun={handleUseTomeInRun}
          onChooseBranchInRun={handleChooseBranchInRun}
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
              inRunMatch && runState?.activeMission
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
            autoAiMode={autoAiMode}
            onFocusUnit={(u: CombatUnit) => {
              sceneRef.current?.focusTile(u.x, u.z);
              setPinnedUnitId(u.id);
              audioEngine.play('select');
            }}
            onToggleMute={handleToggleMute}
            onToggleLog={() => setShowLog((s) => !s)}
            onToggleAutoAi={handleToggleAutoAi}
            onReturnToSetup={handleBackToSetup}
          />

          <TacticalTooltip
            hoveredTile={hoveredTileData}
            hoveredUnit={hoveredUnitData}
            pinnedUnit={pinnedUnitData}
            onUnpinUnit={() => setPinnedUnitId(null)}
            allUnits={gameState.units}
            selectedSkill={activeSkillDef}
            skillPreview={hoverSkillPreview}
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
              isAutoCombat={autoAiMode}
              potions={inRunMatch ? (runState?.potions ?? 0) : 0}
              antidotes={inRunMatch ? (runState?.antidotes ?? 0) : 0}
              onUseConsumable={inRunMatch ? handleUseConsumableInCombat : undefined}
              onSelectAction={handleSelectAction}
              onEndTurn={handleEndTurn}
              onRotateCamera={(dir) => sceneRef.current?.rotateCameraStep(dir)}
              onZoomCamera={(d) => sceneRef.current?.zoomCamera(d)}
              onCenterCamera={() => sceneRef.current?.centerCamera()}
            />
          )}
        </>
      )}

      {/* Central/Left-Docked Auto-Closing Dice Roll Pop-up */}
      <DiceRollPopup
        popup={activeDicePopup?.event ?? null}
        durationMs={activeDicePopup?.durationMs}
        rollLockMs={activeDicePopup?.rollLockMs}
      />

      {/* Roguelike Post-Arena Reward, XP, Branch A/B & Tome Modal */}
      {showRunRewardModal && runState && (
        <RunRewardModal
          run={runState}
          stats={gameState.stats}
          metaProgress={metaProgress}
          onUseTome={handleUseTomeInRun}
          onChooseBranch={handleChooseBranchInRun}
          onSelectReward={handleRunSelectReward}
        />
      )}

      {/* Standard Game Over / Act 1 Victory / Act 1 Defeat Modal */}
      {gameState.phase === 'gameover' && gameState.winner && !showRunRewardModal && (
        <GameOverModal
          winner={gameState.winner}
          stats={gameState.stats}
          runState={inRunMatch ? runState : null}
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
        />
      )}
    </div>
  );
}
