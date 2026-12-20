import {
  cloneDeterministicRngState,
  createDeterministicRngState,
  hashStringToSeed,
  ShuffleBagEntry,
} from './canonicalCombat';
import {
  buildCampaignNodesForAct,
  resolveMissionCardEnemies,
} from './campaignData';
import { createCombatMatch } from './combatEngine';
import { cloneDoctrineProfile } from './doctrine';
import { createDefaultUnitDraft } from './equipment';
import { generateAct1ArenaGrid, getGridDimensions } from './mapGenerator';
import {
  OBJECTIVE_CATALOG,
  resolveObjectiveConfigFromCardOrContract,
} from './objectives';
import { initializeRealtimeMatchState, stepRealtimeSimulation } from './realtimeEngine';
import {
  Act1RouteBranch,
  ArenaBiome,
  ArenaEnemySpec,
  CampaignActId,
  CombatContractRuntime,
  CombatObjectiveConfig,
  CombatObjectiveId,
  DoctrineProfile,
  GameState,
  GridCoord,
  MapSize,
  SpawnMode,
  TileData,
  UnitCustomizationDraft,
  WeatherType,
} from './types';

export const HEADLESS_TICK_HZ = 20;
export const LAST_COMBAT_STORAGE_KEY = 'bastion_grid_last_combat_v1';

/**
 * Seção 8, p. 19 — Estado mínimo serializável para determinismo do simulador headless.
 */
export interface DeterministicSnapshot {
  tick: number;
  elapsedSec: number;
  battleSeed: number;
  rngStateValue: number;
  shuffleBags: Record<string, ShuffleBagEntry>;
  units: Array<{
    id: string;
    name: string;
    team: 'blue' | 'red';
    x: number;
    z: number;
    worldX: number;
    worldZ: number;
    hp: number;
    maxHp: number;
    pm: number;
    maxPm: number;
    alive: boolean;
    casting: {
      skillId: string;
      remainingSec: number;
      totalSec: number;
    } | null;
    consuming: {
      consumableId: string;
      remainingSec: number;
      totalSec: number;
    } | null;
    cooldownsSec: Record<string, number>;
  }>;
}

export interface HeadlessCombatScenario {
  id: string;
  label: string;
  subtitle?: string;
  stageCode?: string;
  objectiveId?: CombatObjectiveId;
  objectiveName?: string;
  mapSize: MapSize;
  seed: number;
  weather: WeatherType;
  biome?: ArenaBiome;
  grid: TileData[][];
  drafts: UnitCustomizationDraft[];
  spawnMode?: SpawnMode;
  manualPositions?: Record<string, GridCoord>;
  contractRuntime?: CombatContractRuntime | null;
  objectiveConfig?: CombatObjectiveConfig | null;
  inRunMode?: boolean;
  metaBonus?: { hpBonus?: number; magicRdBonus?: number };
  maxDurationSec?: number;
  savedAt?: number;
}

export interface HeadlessTopRule {
  label: string;
  stanceName: string;
  ruleIndex: number;
  totalCount: number;
  avgPerBattle: number;
}

export interface HeadlessRunResult {
  seedVariant: number;
  winner: 'blue' | 'red' | 'timeout';
  durationSec: number;
  ticks: number;
  deaths: number;
  totalHeroes: number;
  remainingPmPct: number;
  stanceTransitions: number;
  heroRuleCounts: Record<
    string,
    {
      heroName: string;
      counts: Record<
        string,
        { label: string; stanceName: string; ruleIndex: number; count: number }
      >;
    }
  >;
  finalSnapshot?: DeterministicSnapshot;
}

export interface HeadlessDurationBucket {
  label: string;
  minSec: number;
  maxSec: number;
  wins: number;
  losses: number;
  total: number;
}

export interface HeadlessBatchReport {
  scenarioId: string;
  scenarioLabel: string;
  iterations: number;
  wins: number;
  losses: number;
  timeouts: number;
  winRatePct: number;
  lossRatePct: number;
  timeoutRatePct: number;
  avgDeaths: number;
  avgDurationSec: number;
  durationStdDevSec: number;
  minDurationSec: number;
  maxDurationSec: number;
  avgRemainingPmPct: number;
  avgStanceTransitions: number;
  topRules: HeadlessTopRule[];
  topRulesByHero: Record<
    string,
    {
      heroName: string;
      rules: HeadlessTopRule[];
    }
  >;
  durationHistogram: HeadlessDurationBucket[];
  elapsedWallMs: number;
  sampleSnapshot: DeterministicSnapshot | null;
}

export interface HeadlessBatchOptions {
  baseSeedSalt?: string;
  maxDurationSec?: number;
  chunkSize?: number;
  captureSampleSnapshot?: boolean;
  onProgress?: (done: number, total: number) => void;
  shouldCancel?: () => boolean;
}

function resolveMapSizeFromGrid(grid: TileData[][]): MapSize {
  const { width, height } = getGridDimensions(grid);
  const maxSide = Math.max(width, height);
  if (maxSide <= 9) return 1;
  if (maxSide <= 12) return 2;
  return 3;
}

/**
 * Serializa o estado mínimo exigido pela Seção 8 para replay/auditoria determinística.
 */
export function serializeDeterministicSnapshot(state: GameState): DeterministicSnapshot {
  const rngCloned = cloneDeterministicRngState(state.rngState, state.battleSeed ?? 0x1337beef);
  return {
    tick: state.rtTick ?? 0,
    elapsedSec: state.rtElapsedSec ?? 0,
    battleSeed: state.battleSeed ?? rngCloned.seed,
    rngStateValue: rngCloned.state,
    shuffleBags: rngCloned.bags,
    units: state.units.map((u) => ({
      id: u.id,
      name: u.name,
      team: u.team,
      x: u.x,
      z: u.z,
      worldX: Number((u.rt?.worldX ?? u.x).toFixed(3)),
      worldZ: Number((u.rt?.worldZ ?? u.z).toFixed(3)),
      hp: u.hp,
      maxHp: u.maxHp,
      pm: u.pm,
      maxPm: u.maxPm,
      alive: u.alive,
      casting: u.rt?.casting
        ? {
            skillId: u.rt.casting.skillId,
            remainingSec: Number(u.rt.casting.remainingSec.toFixed(3)),
            totalSec: Number(u.rt.casting.totalSec.toFixed(3)),
          }
        : null,
      consuming: u.rt?.consuming
        ? {
            consumableId: u.rt.consuming.consumableId,
            remainingSec: Number(u.rt.consuming.remainingSec.toFixed(3)),
            totalSec: Number(u.rt.consuming.totalSec.toFixed(3)),
          }
        : null,
      cooldownsSec: Object.fromEntries(
        Object.entries(u.rt?.skillCooldownsSec ?? {}).map(([k, v]) => [k, Number(v.toFixed(3))]),
      ),
    })),
  };
}

function cloneDraftWithDoctrines(
  draft: UnitCustomizationDraft,
  doctrineOverrides?: Record<string, DoctrineProfile>,
): UnitCustomizationDraft {
  const override = doctrineOverrides?.[draft.draftId];
  const doc = override ?? draft.doctrine;
  return {
    ...draft,
    humanBonusAttrs: [...draft.humanBonusAttrs] as [
      UnitCustomizationDraft['humanBonusAttrs'][0],
      UnitCustomizationDraft['humanBonusAttrs'][1],
    ],
    baseAttributesOverride: draft.baseAttributesOverride
      ? { ...draft.baseAttributesOverride }
      : undefined,
    allocatedAttributes: draft.allocatedAttributes
      ? { ...draft.allocatedAttributes }
      : undefined,
    skills: { ...draft.skills },
    loadout: { ...draft.loadout },
    forcedPos: draft.forcedPos ? { ...draft.forcedPos } : undefined,
    doctrine: doc ? cloneDoctrineProfile(doc) : undefined,
  };
}

export function applyDoctrineOverridesToScenario(
  scenario: HeadlessCombatScenario,
  doctrineOverrides: Record<string, DoctrineProfile>,
): HeadlessCombatScenario {
  return {
    ...scenario,
    drafts: scenario.drafts.map((d) =>
      d.team === 'blue' ? cloneDraftWithDoctrines(d, doctrineOverrides) : cloneDraftWithDoctrines(d),
    ),
  };
}

function resolveDefaultMaxDurationSec(scenario: HeadlessCombatScenario): number {
  if (scenario.maxDurationSec && scenario.maxDurationSec > 0) return scenario.maxDurationSec;
  const obj = scenario.objectiveConfig;
  const limit = obj?.timeLimitSec ?? obj?.surviveTargetSec ?? scenario.contractRuntime?.timeLimitSec;
  if (limit && limit > 0) return Math.max(60, limit + 15);
  return 110;
}

/**
 * Executa exatamente um combate completo no motor real de 20 Hz, sem DOM/áudio/Three.js.
 */
export function runSingleHeadlessCombat(
  scenario: HeadlessCombatScenario,
  seedVariant: number,
  maxDurationSecOverride?: number,
  captureSnapshot = false,
): HeadlessRunResult {
  const maxDurationSec = maxDurationSecOverride ?? resolveDefaultMaxDurationSec(scenario);
  const maxTicks = Math.max(20, Math.round(maxDurationSec * HEADLESS_TICK_HZ));

  const clonedDrafts = scenario.drafts.map((d) => cloneDraftWithDoctrines(d));
  const res = createCombatMatch(
    scenario.mapSize,
    scenario.seed,
    scenario.weather,
    scenario.grid,
    clonedDrafts,
    scenario.spawnMode ?? (scenario.manualPositions ? 'manual_deployment' : 'standard'),
    {
      manualPositions: scenario.manualPositions,
      metaBonus: scenario.metaBonus,
      biome: scenario.biome ?? 'default',
      inRunMode: scenario.inRunMode,
      contractRuntime: scenario.contractRuntime ?? null,
      objectiveConfig: scenario.objectiveConfig ?? null,
    },
  );

  let state = initializeRealtimeMatchState(res.state);
  // Injeta semente variante determinística para explorar o espaço de Monte Carlo
  state.battleSeed = seedVariant;
  state.rngState = createDeterministicRngState(seedVariant);

  for (let t = 0; t < maxTicks; t++) {
    if (state.phase !== 'combat') break;
    const step = stepRealtimeSimulation(state);
    state = step.state;
  }

  const heroes = state.units.filter((u) => u.team === 'blue' && !u.summonedByUnitId);
  const totalHeroes = Math.max(1, heroes.length);
  const deaths = heroes.filter((u) => !u.alive).length;
  const maxPmSum = heroes.reduce((acc, u) => acc + Math.max(0, u.maxPm), 0);
  const curPmSum = heroes.reduce((acc, u) => acc + (u.alive ? Math.max(0, u.pm) : 0), 0);
  const remainingPmPct = maxPmSum > 0 ? (curPmSum / maxPmSum) * 100 : 100;
  const stanceTransitions = heroes.reduce(
    (acc, u) => acc + (u.rt?.stanceTransitionsCount ?? 0),
    0,
  );

  const heroRuleCounts: HeadlessRunResult['heroRuleCounts'] = {};
  for (const h of heroes) {
    heroRuleCounts[h.draftId || h.id] = {
      heroName: h.name,
      counts: h.rt?.ruleTriggerCounts ? { ...h.rt.ruleTriggerCounts } : {},
    };
  }

  let winner: 'blue' | 'red' | 'timeout' = 'timeout';
  if (state.phase !== 'combat') {
    winner = state.winner === 'blue' ? 'blue' : 'red';
  } else {
    // Em timeout, objetivos de sobrevivência favorecem quem se manteve de pé se todos inimigos não venceram
    const objId = state.objectiveRuntime?.id;
    if (
      (objId === 'endurance' || objId === 'point_defense') &&
      deaths < heroes.length &&
      (state.objectiveRuntime?.holdProgressSec ?? 0) >=
        (state.objectiveRuntime?.surviveTargetSec ?? Infinity)
    ) {
      winner = 'blue';
    } else {
      winner = 'timeout';
    }
  }

  return {
    seedVariant,
    winner,
    durationSec: state.rtElapsedSec ?? state.rtTick ? (state.rtTick ?? 0) / HEADLESS_TICK_HZ : 0,
    ticks: state.rtTick ?? 0,
    deaths,
    totalHeroes,
    remainingPmPct,
    stanceTransitions,
    heroRuleCounts,
    finalSnapshot: captureSnapshot ? serializeDeterministicSnapshot(state) : undefined,
  };
}

function buildDurationHistogram(runs: HeadlessRunResult[]): HeadlessDurationBucket[] {
  if (runs.length === 0) return [];
  let minD = Infinity;
  let maxD = -Infinity;
  for (const r of runs) {
    if (r.durationSec < minD) minD = r.durationSec;
    if (r.durationSec > maxD) maxD = r.durationSec;
  }
  const bucketCount = 6;
  const span = Math.max(6, maxD - minD);
  const step = Math.ceil(span / bucketCount);
  const start = Math.floor(minD / 2) * 2;
  const buckets: HeadlessDurationBucket[] = [];
  for (let i = 0; i < bucketCount; i++) {
    const lo = start + i * step;
    const hi = lo + step;
    buckets.push({
      label: `${lo}–${hi}s`,
      minSec: lo,
      maxSec: hi,
      wins: 0,
      losses: 0,
      total: 0,
    });
  }
  for (const r of runs) {
    const idx = Math.max(
      0,
      Math.min(bucketCount - 1, Math.floor((r.durationSec - start) / step)),
    );
    buckets[idx].total += 1;
    if (r.winner === 'blue') buckets[idx].wins += 1;
    else buckets[idx].losses += 1;
  }
  return buckets.filter((b) => b.total > 0);
}

export function aggregateHeadlessResults(
  scenario: HeadlessCombatScenario,
  runs: HeadlessRunResult[],
  elapsedWallMs: number,
  sampleSnapshot: DeterministicSnapshot | null,
): HeadlessBatchReport {
  const n = Math.max(1, runs.length);
  let wins = 0;
  let losses = 0;
  let timeouts = 0;
  let sumDeaths = 0;
  let sumDur = 0;
  let minDur = Infinity;
  let maxDur = -Infinity;
  let sumPm = 0;
  let sumTrans = 0;

  const overallRuleTotals: Record<
    string,
    { label: string; stanceName: string; ruleIndex: number; count: number }
  > = {};
  const byHeroTotals: Record<
    string,
    {
      heroName: string;
      rules: Record<
        string,
        { label: string; stanceName: string; ruleIndex: number; count: number }
      >;
    }
  > = {};

  for (const r of runs) {
    if (r.winner === 'blue') wins += 1;
    else if (r.winner === 'red') losses += 1;
    else timeouts += 1;

    sumDeaths += r.deaths;
    sumDur += r.durationSec;
    if (r.durationSec < minDur) minDur = r.durationSec;
    if (r.durationSec > maxDur) maxDur = r.durationSec;
    sumPm += r.remainingPmPct;
    sumTrans += r.stanceTransitions;

    for (const [heroKey, hEntry] of Object.entries(r.heroRuleCounts)) {
      if (!byHeroTotals[heroKey]) {
        byHeroTotals[heroKey] = { heroName: hEntry.heroName, rules: {} };
      }
      for (const [ruleKey, ruleStat] of Object.entries(hEntry.counts)) {
        if (!byHeroTotals[heroKey].rules[ruleKey]) {
          byHeroTotals[heroKey].rules[ruleKey] = { ...ruleStat, count: 0 };
        }
        byHeroTotals[heroKey].rules[ruleKey].count += ruleStat.count;

        const aggKey = `${ruleStat.stanceName}|${ruleStat.ruleIndex}|${ruleStat.label}`;
        if (!overallRuleTotals[aggKey]) {
          overallRuleTotals[aggKey] = { ...ruleStat, count: 0 };
        }
        overallRuleTotals[aggKey].count += ruleStat.count;
      }
    }
  }

  const avgDur = sumDur / n;
  const variance =
    runs.reduce((acc, r) => acc + (r.durationSec - avgDur) ** 2, 0) / n;
  const stdDev = Math.sqrt(variance);

  const toTop3 = (
    map: Record<string, { label: string; stanceName: string; ruleIndex: number; count: number }>,
  ): HeadlessTopRule[] =>
    Object.values(map)
      .sort((a, b) => b.count - a.count)
      .slice(0, 3)
      .map((item) => ({
        label: item.label,
        stanceName: item.stanceName,
        ruleIndex: item.ruleIndex,
        totalCount: item.count,
        avgPerBattle: Number((item.count / n).toFixed(2)),
      }));

  const topRulesByHero: HeadlessBatchReport['topRulesByHero'] = {};
  for (const [heroKey, entry] of Object.entries(byHeroTotals)) {
    topRulesByHero[heroKey] = {
      heroName: entry.heroName,
      rules: toTop3(entry.rules),
    };
  }

  return {
    scenarioId: scenario.id,
    scenarioLabel: scenario.label,
    iterations: runs.length,
    wins,
    losses,
    timeouts,
    winRatePct: Number(((wins / n) * 100).toFixed(1)),
    lossRatePct: Number(((losses / n) * 100).toFixed(1)),
    timeoutRatePct: Number(((timeouts / n) * 100).toFixed(1)),
    avgDeaths: Number((sumDeaths / n).toFixed(2)),
    avgDurationSec: Number(avgDur.toFixed(1)),
    durationStdDevSec: Number(stdDev.toFixed(1)),
    minDurationSec: runs.length > 0 ? Number(minDur.toFixed(1)) : 0,
    maxDurationSec: runs.length > 0 ? Number(maxDur.toFixed(1)) : 0,
    avgRemainingPmPct: Number((sumPm / n).toFixed(1)),
    avgStanceTransitions: Number((sumTrans / n).toFixed(2)),
    topRules: toTop3(overallRuleTotals),
    topRulesByHero,
    durationHistogram: buildDurationHistogram(runs),
    elapsedWallMs: Math.round(elapsedWallMs),
    sampleSnapshot,
  };
}

/**
 * Executa um lote headless (ex.: 500×) em fatias assíncronas para manter a UI fluida.
 */
export async function runHeadlessBatchChunked(
  scenario: HeadlessCombatScenario,
  iterations: number,
  options?: HeadlessBatchOptions,
): Promise<HeadlessBatchReport | null> {
  const safeTotal = Math.max(1, Math.min(2000, Math.round(iterations)));
  const chunkSize = Math.max(1, options?.chunkSize ?? (safeTotal >= 200 ? 8 : 4));
  const salt = options?.baseSeedSalt ?? `batch_${scenario.seed}`;
  const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();

  const runs: HeadlessRunResult[] = [];
  let sampleSnapshot: DeterministicSnapshot | null = null;

  for (let i = 0; i < safeTotal; i++) {
    if (options?.shouldCancel?.()) return null;
    const seedVariant = hashStringToSeed(`${salt}#${i}`);
    const capture = Boolean(options?.captureSampleSnapshot && i === 0);
    const res = runSingleHeadlessCombat(scenario, seedVariant, options?.maxDurationSec, capture);
    if (capture && res.finalSnapshot) {
      sampleSnapshot = res.finalSnapshot;
    }
    runs.push(res);

    if ((i + 1) % chunkSize === 0 || i + 1 === safeTotal) {
      options?.onProgress?.(i + 1, safeTotal);
      if (i + 1 < safeTotal) {
        await new Promise<void>((resolve) => setTimeout(resolve, 0));
      }
    }
  }

  const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();
  return aggregateHeadlessResults(scenario, runs, t1 - t0, sampleSnapshot);
}

/**
 * Persiste a última sala jogada para que o Editor de Doutrina possa rodar 500× nela após derrota.
 */
export function saveLastCombatSnapshot(scenario: HeadlessCombatScenario): void {
  try {
    if (typeof localStorage === 'undefined') return;
    const payload: HeadlessCombatScenario = {
      ...scenario,
      savedAt: Date.now(),
    };
    localStorage.setItem(LAST_COMBAT_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Silencioso se quota de localStorage estiver cheia
  }
}

export function loadLastCombatSnapshot(): HeadlessCombatScenario | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(LAST_COMBAT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as HeadlessCombatScenario;
    if (!parsed || !Array.isArray(parsed.grid) || !Array.isArray(parsed.drafts)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

/**
 * Constrói um cenário rápido de fallback para testar Doutrinas no editor caso nenhuma luta tenha sido salva ainda.
 */
export function buildFallbackDoctrineTestScenario(
  heroes: UnitCustomizationDraft[],
): HeadlessCombatScenario {
  const safeHeroes =
    heroes.length > 0
      ? heroes.map((h) => ({ ...cloneDraftWithDoctrines(h), team: 'blue' as const }))
      : buildDefaultBenchmarkSquad(1);
  const enemies: ArenaEnemySpec[] = [
    { family: 'campos_prontera', subclass: 'poring', label: 'Poring' },
    { family: 'campos_prontera', subclass: 'fabre', label: 'Fabre' },
    { family: 'campos_prontera', subclass: 'lunatico', label: 'Lunático' },
  ];
  const card = {
    id: 'fallback_sim',
    title: 'Treino dos Portões',
    subtitle: 'Simulação padrão de referência',
    mapSize: 1 as MapSize,
    biome: 'prontera_woods' as ArenaBiome,
    weather: 'clear' as WeatherType,
    enemies,
    isBossArena: false,
  };
  const grid = generateAct1ArenaGrid(card as never, 1, 1337, safeHeroes.length + enemies.length);
  const redDrafts = enemies.map((spec) => {
    const d = createDefaultUnitDraft('red', spec.family, spec.label, false);
    d.monsterSubclass = spec.subclass;
    return d;
  });
  return {
    id: 'fallback_doctrine_test',
    label: 'Treino de Referência (Portões de Prontera)',
    subtitle: '3 inimigos básicos (Poring, Fabre, Lunático)',
    objectiveId: 'total_elimination',
    objectiveName: OBJECTIVE_CATALOG.total_elimination.name,
    mapSize: resolveMapSizeFromGrid(grid),
    seed: 1337,
    weather: 'clear',
    biome: 'prontera_woods',
    grid,
    drafts: [...safeHeroes, ...redDrafts],
    spawnMode: 'standard',
    objectiveConfig: {
      id: 'total_elimination',
      winConditionText: OBJECTIVE_CATALOG.total_elimination.defaultWinCondition,
      restrictions: [],
    },
  };
}

/**
 * Monta um esquadrão canônico de referência (Nível configurável) para o Laboratório de Balanceamento.
 */
export function buildDefaultBenchmarkSquad(level = 1): UnitCustomizationDraft[] {
  const safeLv = Math.max(1, Math.min(10, Math.round(level)));
  const templates: Array<{
    draftId: string;
    profession: UnitCustomizationDraft['profession'];
    label: string;
    weapon: UnitCustomizationDraft['loadout']['mainHand'];
  }> = [
    {
      draftId: 'bench_sword',
      profession: 'swordsman',
      label: 'Espadachim',
      weapon: safeLv >= 4 ? 'gladius_militar' : 'apprentice_sword_1h',
    },
    {
      draftId: 'bench_acolyte',
      profession: 'acolyte',
      label: 'Noviço',
      weapon: safeLv >= 4 ? 'lead_mace' : 'apprentice_mace_1h',
    },
    {
      draftId: 'bench_archer',
      profession: 'archer',
      label: 'Arqueiro',
      weapon: 'apprentice_bow',
    },
  ];

  return templates.map((t) => {
    const base = createDefaultUnitDraft('blue', 'combatant', t.label, false, {
      profession: t.profession,
      level: safeLv,
    });
    base.draftId = t.draftId;
    base.profession = t.profession;
    base.level = safeLv;
    base.loadout.mainHand = t.weapon;
    // Pequena progressão proporcional para Ato 1 (nível 6+)
    const extraPts = Math.max(0, safeLv - 1) * 2;
    const allocated: Partial<Record<'FOR' | 'AGI' | 'VIG' | 'INT' | 'DEX' | 'SOR', number>> = {
      ...(base.allocatedAttributes ?? {}),
    };
    if (t.profession === 'swordsman') {
      allocated.FOR = (allocated.FOR ?? 0) + Math.ceil(extraPts * 0.45);
      allocated.VIG = (allocated.VIG ?? 0) + Math.ceil(extraPts * 0.35);
      allocated.DEX = (allocated.DEX ?? 0) + Math.floor(extraPts * 0.2);
    } else if (t.profession === 'acolyte') {
      allocated.INT = (allocated.INT ?? 0) + Math.ceil(extraPts * 0.5);
      allocated.VIG = (allocated.VIG ?? 0) + Math.ceil(extraPts * 0.3);
      allocated.DEX = (allocated.DEX ?? 0) + Math.floor(extraPts * 0.2);
    } else {
      allocated.DEX = (allocated.DEX ?? 0) + Math.ceil(extraPts * 0.45);
      allocated.AGI = (allocated.AGI ?? 0) + Math.ceil(extraPts * 0.35);
      allocated.SOR = (allocated.SOR ?? 0) + Math.floor(extraPts * 0.2);
    }
    base.allocatedAttributes = allocated;
    return base;
  });
}

export interface ActBalanceLabOptions {
  actId: CampaignActId;
  route?: Act1RouteBranch | null;
  seed?: number;
  squadLevel?: number;
  /** Permite comparar a Pendência p. 21: Angeling 240 PV (Guia) vs 720 PV (Planilha atual). */
  angelingHpOverride?: 240 | 720 | null;
  bossHpMultiplier?: number;
  customBlueDrafts?: UnitCustomizationDraft[];
}

/**
 * Constrói todas as salas canônicas de combate do Ato 0 ou Ato 1 para varredura no simulador headless.
 */
export function buildActBalanceScenarios(
  options: ActBalanceLabOptions,
): HeadlessCombatScenario[] {
  const {
    actId,
    route = actId === 0 ? 'prontera_woods' : 'payon_cave',
    seed = 2026,
    squadLevel = actId === 0 ? 3 : 7,
    angelingHpOverride = null,
    bossHpMultiplier = 1,
    customBlueDrafts,
  } = options;

  const nodes = buildCampaignNodesForAct(actId, seed, route);
  const blueDrafts =
    customBlueDrafts && customBlueDrafts.length > 0
      ? customBlueDrafts.map((d) => ({ ...cloneDraftWithDoctrines(d), team: 'blue' as const }))
      : buildDefaultBenchmarkSquad(squadLevel);

  const scenarios: HeadlessCombatScenario[] = [];

  for (const node of nodes) {
    if (!node.arenaCard) continue;
    const card = node.arenaCard;
    const resolved = resolveMissionCardEnemies(card, blueDrafts.length, seed + node.index * 97);
    const grid = generateAct1ArenaGrid(
      { ...card, enemies: resolved.enemies },
      node.index + 1,
      seed + node.index * 313,
      blueDrafts.length + resolved.enemies.length,
    );

    const redDrafts: UnitCustomizationDraft[] = resolved.enemies.map((spec) => {
      const d = createDefaultUnitDraft('red', spec.family, spec.label, false);
      d.monsterSubclass = spec.subclass;
      let hpScale = spec.hpScale ?? 1;
      if (spec.isBoss || d.isBoss) {
        hpScale *= bossHpMultiplier;
        // Comparação canônica da Pendência p. 21: Angeling 240 PV (Guia) vs 720 PV (Planilha)
        if (spec.subclass === 'angeling' && angelingHpOverride === 240) {
          hpScale *= 240 / 720;
        }
      }
      d.hpScale = Number(Math.max(0.2, hpScale).toFixed(3));
      d.damageScale = spec.damageScale ?? 1;
      d.rdBonus = Math.max(0, spec.rdBonus ?? 0);
      d.dcBonus = Math.max(0, spec.dcBonus ?? 0);
      d.isBoss = Boolean(spec.isBoss);
      d.isSabotageTarget = spec.isSabotageTarget ? true : undefined;
      d.footprintSize = spec.footprintSize;
      d.visualScale = spec.visualScale;
      d.forcedPos = spec.forcedPos;
      return d;
    });

    const objectiveConfig = resolveObjectiveConfigFromCardOrContract(card, null);
    const objMeta = objectiveConfig ? OBJECTIVE_CATALOG[objectiveConfig.id] : null;

    scenarios.push({
      id: `${actId}_${node.id}_${route ?? 'base'}`,
      label: node.title,
      subtitle: node.subtitle,
      stageCode: node.stageCode,
      objectiveId: objectiveConfig?.id,
      objectiveName: objMeta?.name ?? 'Eliminação Total',
      mapSize: resolveMapSizeFromGrid(grid),
      seed: seed + node.index * 313,
      weather: card.weather ?? 'clear',
      biome: card.biome ?? 'default',
      grid,
      drafts: [...blueDrafts.map((b) => cloneDraftWithDoctrines(b)), ...redDrafts],
      spawnMode: 'standard',
      objectiveConfig,
      inRunMode: true,
    });
  }

  return scenarios;
}
