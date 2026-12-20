import { getGridDimensions } from './mapGenerator';
import {
  ArenaMissionCard,
  CampaignNodeState,
  CombatContractRuntime,
  CombatObjectiveConfig,
  CombatObjectiveId,
  CombatObjectiveRuntime,
  CombatRestrictionId,
  CombatUnit,
  GameState,
  GridCoord,
  ReservedAct2ObjectiveId,
  TileData,
} from './types';

export interface ObjectiveCatalogMeta {
  id: CombatObjectiveId;
  name: string;
  shortName: string;
  defaultWinCondition: string;
  doctrineHint: string;
  category: 'combat' | 'mobility' | 'anchor' | 'contract';
}

export interface RestrictionCatalogMeta {
  id: CombatRestrictionId;
  name: string;
  description: string;
  defaultBonusGold: number;
}

// ============================================================================
// Seção 5.5 — Catálogo dos 12 Objetivos Ativos nos Atos 0 e 1
// (Canalização, Infiltração e Não letal reservados ao Ato 2 — Decisão 19)
// ============================================================================

export const OBJECTIVE_CATALOG: Record<CombatObjectiveId, ObjectiveCatalogMeta> = {
  total_elimination: {
    id: 'total_elimination',
    name: 'Eliminação Total',
    shortName: 'Eliminação',
    defaultWinCondition: 'Derrote todas as unidades inimigas.',
    doctrineHint: 'Foco em seleção de alvo e sobrevivência básica.',
    category: 'combat',
  },
  timed_elimination: {
    id: 'timed_elimination',
    name: 'Eliminação com Prazo',
    shortName: 'Prazo',
    defaultWinCondition: 'Derrote todos os inimigos antes do tempo se esgotar.',
    doctrineHint: 'Priorize dano e cadência; trocar dano passivamente desperdiça tempo.',
    category: 'combat',
  },
  selective_elimination: {
    id: 'selective_elimination',
    name: 'Eliminação Seletiva',
    shortName: 'Foco no MVP',
    defaultWinCondition: 'Apenas o MVP conta; lacaios invocados não contam.',
    doctrineHint: 'Foque o chefe com seletores de Maior PV / Alvo Marcado.',
    category: 'combat',
  },
  hunt: {
    id: 'hunt',
    name: 'Caçada',
    shortName: 'Caçada',
    defaultWinCondition: 'Derrote o alvo fugitivo antes que ele escape do mapa.',
    doctrineHint: 'Combine mobilidade, controle e seletor no alvo fugitivo.',
    category: 'mobility',
  },
  endurance: {
    id: 'endurance',
    name: 'Resistência',
    shortName: 'Resistência',
    defaultWinCondition: 'Sobreviva às ondas contínuas até o cronômetro zerar.',
    doctrineHint: 'Use cobertura total, sustentação e economia de PM.',
    category: 'anchor',
  },
  point_defense: {
    id: 'point_defense',
    name: 'Defesa de Ponto',
    shortName: 'Defesa Ponto',
    defaultWinCondition: 'Mantenha presença na zona de controle até completar o tempo.',
    doctrineHint: 'Ancore a linha de frente dentro da zona marcada no centro.',
    category: 'anchor',
  },
  ordered_retreat: {
    id: 'ordered_retreat',
    name: 'Retirada em Ordem',
    shortName: 'Retirada',
    defaultWinCondition: 'Saia pela borda com todos os heróis acima de 50% de PV no prazo.',
    doctrineHint: 'Configure Doutrina de Sair pela Borda, cura preventiva e kiting.',
    category: 'mobility',
  },
  evacuation: {
    id: 'evacuation',
    name: 'Evacuação',
    shortName: 'Evacuação',
    defaultWinCondition: 'Leve a maioria dos heróis (4 de 6 ou 2/3) à zona de fuga no prazo.',
    doctrineHint: 'Abandonar o campo é vitória: priorize velocidade e cobertura de saída.',
    category: 'mobility',
  },
  extraction: {
    id: 'extraction',
    name: 'Extração',
    shortName: 'Extração',
    defaultWinCondition: 'Colete pacotes de minério e recue pela zona segura (reforços a cada 8s).',
    doctrineHint: 'Combine coleta rápida com escolta ao portador do objeto.',
    category: 'contract',
  },
  sabotage: {
    id: 'sabotage',
    name: 'Sabotagem',
    shortName: 'Sabotagem',
    defaultWinCondition: 'Destrua os 3 alvos de sabotagem em 20 s e recue para a borda segura.',
    doctrineHint: 'Burst rápido nos alvos estruturais/ovos antes de recuar.',
    category: 'contract',
  },
  escort: {
    id: 'escort',
    name: 'Escolta',
    shortName: 'Escolta',
    defaultWinCondition: 'Liberte o NPC (0,5 s adjacente) e escolte-o até a saída com PV > 0.',
    doctrineHint: 'Use Proteger Alvo e Seguir NPC para bloquear a perseguição.',
    category: 'contract',
  },
  arena_duel: {
    id: 'arena_duel',
    name: 'Duelo de Arena',
    shortName: 'Duelo',
    defaultWinCondition: '1 ou 2 heróis derrotam a elite da arena dentro de 90 s.',
    doctrineHint: 'Ajuste posturas individuais de duelo e piso de PM.',
    category: 'contract',
  },
};

export const RESERVED_ACT2_OBJECTIVES: Record<
  ReservedAct2ObjectiveId,
  { id: ReservedAct2ObjectiveId; name: string; reason: string }
> = {
  channeling: {
    id: 'channeling',
    name: 'Canalização',
    reason: 'Reservado ao Ato 2 (Decisão 19 — exige objeto interativo dedicado).',
  },
  infiltration: {
    id: 'infiltration',
    name: 'Infiltração',
    reason: 'Reservado ao Ato 2 (Decisão 19 — exige IA completa de detecção e cones de visão).',
  },
  non_lethal: {
    id: 'non_lethal',
    name: 'Não Letal',
    reason: 'Reservado ao Ato 2 (Decisão 19 — exige kit amplo de controle em todo o esquadrão).',
  },
};

export const RESTRICTION_CATALOG: Record<CombatRestrictionId, RestrictionCatalogMeta> = {
  no_casualties: {
    id: 'no_casualties',
    name: 'Sem Baixas',
    description: 'Nenhum herói do esquadrão derrotado durante a sala.',
    defaultBonusGold: 24,
  },
  within_time: {
    id: 'within_time',
    name: 'Dentro do Tempo',
    description: 'Cumprir o objetivo principal com pelo menos 10 s de folga no relógio.',
    defaultBonusGold: 26,
  },
  terrain_intact: {
    id: 'terrain_intact',
    name: 'Intacto no Terreno',
    description: 'Nenhum obstáculo destrutível (barril/cobertura) destruído na sala.',
    defaultBonusGold: 24,
  },
  no_consumables: {
    id: 'no_consumables',
    name: 'Sem Consumíveis',
    description: 'Concluir a sala sem utilizar poções ou consumíveis.',
    defaultBonusGold: 25,
  },
  pm_economy: {
    id: 'pm_economy',
    name: 'Economia de PM',
    description: 'Terminar o combate com PM médio dos heróis vivos ≥ 35%.',
    defaultBonusGold: 28,
  },
  high_hp: {
    id: 'high_hp',
    name: 'Terminar com PV Alto',
    description: 'Terminar o combate com todos os heróis sobreviventes acima de 65% de PV.',
    defaultBonusGold: 28,
  },
};

function isTileWalkableForZone(grid: TileData[][], x: number, z: number): boolean {
  const tile = grid[z]?.[x];
  if (!tile) return false;
  if (tile.obstacle === 'wall' || tile.obstacle === 'pillar' || tile.obstacle === 'pit') {
    return false;
  }
  return true;
}

function buildCentralControlZone(grid: TileData[][]): GridCoord[] {
  const { width, height } = getGridDimensions(grid);
  const cx = Math.floor(width / 2);
  const cz = Math.floor(height / 2);
  const coords: GridCoord[] = [];
  for (let dz = -1; dz <= 1; dz++) {
    for (let dx = -1; dx <= 1; dx++) {
      const x = cx + dx;
      const z = cz + dz;
      if (x >= 1 && x < width - 1 && z >= 1 && z < height - 1 && isTileWalkableForZone(grid, x, z)) {
        coords.push({ x, z });
      }
    }
  }
  if (coords.length === 0) {
    coords.push({ x: cx, z: cz });
  }
  return coords;
}

function buildOppositeEscapeEdgeZone(grid: TileData[][]): GridCoord[] {
  const { width, height } = getGridDimensions(grid);
  const targetX = Math.max(1, width - 1);
  const midZ = Math.floor(height / 2);
  const coords: GridCoord[] = [];
  for (let dz = -2; dz <= 2; dz++) {
    const z = midZ + dz;
    if (z >= 0 && z < height && isTileWalkableForZone(grid, targetX, z)) {
      coords.push({ x: targetX, z });
    }
  }
  if (coords.length === 0) {
    for (let z = 0; z < height; z++) {
      if (isTileWalkableForZone(grid, targetX, z)) {
        coords.push({ x: targetX, z });
        if (coords.length >= 3) break;
      }
    }
  }
  return coords;
}

function buildHuntExitEdgeZone(grid: TileData[][]): GridCoord[] {
  const { width, height } = getGridDimensions(grid);
  const targetX = Math.max(1, width - 1);
  const coords: GridCoord[] = [];
  for (const z of [0, 1, height - 2, height - 1]) {
    if (z >= 0 && z < height && isTileWalkableForZone(grid, targetX, z)) {
      coords.push({ x: targetX, z });
    }
  }
  if (coords.length === 0) {
    return buildOppositeEscapeEdgeZone(grid);
  }
  return coords;
}

/**
 * Seleciona o alvo fugitivo canônico para salas de Caçada (Seção 5.2/5.3):
 * prioriza Creamy, Nove Caldas, Gato de Nove Caudas, ou a unidade inimiga mais valiosa.
 */
export function pickHuntFugitiveUnitId(units: CombatUnit[]): string | undefined {
  const redAlive = units.filter((u) => u.team === 'red' && u.alive && !u.isSabotageTarget);
  if (redAlive.length === 0) return undefined;
  const preferredOrder = ['creamy', 'nove_caldas', 'gato_nove_caudas', 'chonchon', 'lobo_bestiario'];
  for (const sub of preferredOrder) {
    const hit = redAlive.find((u) => u.monsterSubclass === sub);
    if (hit) return hit.id;
  }
  return [...redAlive].sort((a, b) => b.maxHp - a.maxHp)[0]?.id;
}

/**
 * Deriva a configuração canônica de objetivo a partir de um ArenaMissionCard ou ContractRuntime.
 */
export function resolveObjectiveConfigFromCardOrContract(
  card?: ArenaMissionCard | null,
  contractRuntime?: CombatContractRuntime | null,
): CombatObjectiveConfig {
  if (card?.objectiveConfig) {
    return card.objectiveConfig;
  }
  if (contractRuntime) {
    switch (contractRuntime.kind) {
      case 'extraction':
        return {
          id: 'extraction',
          title: 'Extração — Veio de Minério',
          winConditionText: '4 pacotes coletados e recuo pela zona de fuga (reforços a cada 8 s).',
          reinforcementIntervalSec: 8,
          restrictions: ['no_casualties'],
          restrictionBonusGold: 25,
        };
      case 'sabotage':
        return {
          id: 'sabotage',
          title: 'Sabotagem — Corte de Ninhadas',
          winConditionText: '3 alvos destruídos em 20 s e recuo para a borda segura.',
          timeLimitSec: 20,
          restrictions: ['within_time'],
          restrictionBonusGold: 30,
        };
      case 'defense':
        return {
          id: 'endurance',
          title: 'Resistência — Guarnição da Encosta',
          winConditionText: 'Defender as caixas por 20 s (ondas em 8 s e 16 s).',
          surviveTargetSec: 20,
          reinforcementTimesSec: [8, 16],
          restrictions: ['no_casualties'],
          restrictionBonusGold: 36,
        };
      case 'rescue':
      case 'escort':
        return {
          id: 'escort',
          title: 'Escolta — Batedores Perdidos',
          winConditionText: 'NPC libertado (0,5 s adjacente) chega à saída com PV > 0.',
          restrictions: ['no_casualties'],
          restrictionBonusGold: 42,
        };
      case 'arena':
        return {
          id: 'arena_duel',
          title: 'Duelo de Arena — Prova de Campeão',
          winConditionText: '1 ou 2 heróis derrotam a elite em até 90 s.',
          timeLimitSec: 90,
          restrictions: ['no_casualties'],
          restrictionBonusGold: 55,
        };
    }
  }
  if (card?.isBossArena) {
    return {
      id: 'selective_elimination',
      title: 'Eliminação Seletiva',
      winConditionText: 'Apenas o MVP conta; lacaios invocados não contam.',
      restrictions: ['no_casualties'],
      restrictionBonusGold: card.secondaryGoldBonus || 30,
    };
  }
  return {
    id: 'total_elimination',
    title: 'Eliminação Total',
    winConditionText: card?.primaryObjective || 'Todas as unidades inimigas derrotadas.',
    restrictions: [],
    restrictionBonusGold: card?.secondaryGoldBonus || 0,
  };
}

/**
 * Constrói o estado vivo `CombatObjectiveRuntime` no início do combate.
 */
export function buildInitialObjectiveRuntime(
  config: CombatObjectiveConfig,
  grid: TileData[][],
  units: CombatUnit[],
  contractRuntime?: CombatContractRuntime | null,
): CombatObjectiveRuntime {
  const meta = OBJECTIVE_CATALOG[config.id];
  const blueHeroCount = Math.max(
    1,
    units.filter((u) => u.team === 'blue' && !u.isEscortNpc && u.alive).length,
  );

  let zoneTiles: GridCoord[] = [];
  let zoneKind: CombatObjectiveRuntime['zoneKind'];
  let zoneLabel: string | undefined;
  let huntTargetUnitId: string | undefined;
  let requiredHeroEscapes: number | undefined;

  if (config.id === 'point_defense') {
    zoneTiles = buildCentralControlZone(grid);
    zoneKind = 'control_point';
    zoneLabel = 'Zona de Controle';
  } else if (config.id === 'ordered_retreat') {
    zoneTiles = buildOppositeEscapeEdgeZone(grid);
    zoneKind = 'escape_edge';
    zoneLabel = 'Borda de Retirada';
    requiredHeroEscapes = blueHeroCount;
  } else if (config.id === 'evacuation') {
    zoneTiles = buildOppositeEscapeEdgeZone(grid);
    zoneKind = 'escape_edge';
    zoneLabel = 'Zona de Evacuação';
    const frac = config.evacuationRequiredFraction ?? 4 / 6;
    requiredHeroEscapes = Math.min(blueHeroCount, Math.max(1, Math.ceil(blueHeroCount * frac)));
  } else if (config.id === 'hunt') {
    zoneTiles = buildHuntExitEdgeZone(grid);
    zoneKind = 'hunt_exit';
    zoneLabel = 'Saída do Fugitivo';
    huntTargetUnitId = pickHuntFugitiveUnitId(units);
  } else if (contractRuntime && contractRuntime.safeZoneTiles.length > 0) {
    zoneTiles = contractRuntime.safeZoneTiles.map((c) => ({ x: c.x, z: c.z }));
    zoneKind = 'escape_edge';
    zoneLabel = 'Zona Segura';
  }

  const intervalSec = config.reinforcementIntervalSec;
  const timesSec = config.reinforcementTimesSec ? [...config.reinforcementTimesSec] : undefined;

  return {
    id: config.id,
    title: config.title ?? meta.name,
    winConditionText: config.winConditionText || meta.defaultWinCondition,
    teachesText: config.teachesText ?? meta.doctrineHint,
    timeLimitSec: config.timeLimitSec,
    surviveTargetSec: config.surviveTargetSec,
    holdProgressSec: 0,
    zoneTiles,
    zoneKind,
    zoneLabel,
    huntTargetUnitId,
    huntFled: false,
    escapedHeroIds: [],
    requiredHeroEscapes,
    minHpPctForRetreat: config.minHpPctForRetreat,
    reinforcementIntervalSec: intervalSec,
    nextReinforcementAtSec: intervalSec ? intervalSec : undefined,
    reinforcementTimesSec: timesSec,
    reinforcementsTriggeredCount: 0,
    restrictions: (config.restrictions ?? []).slice(0, 2),
    restrictionBonusGold:
      config.restrictionBonusGold ??
      (config.restrictions ?? []).reduce(
        (sum, rid) => sum + (RESTRICTION_CATALOG[rid]?.defaultBonusGold ?? 20),
        0,
      ),
    consumablesUsedCount: 0,
    destructiblesBrokenCount: 0,
  };
}

/**
 * Avalia ao vivo se uma restrição de recompensa está sendo cumprida (Seção 5.1: nunca altera vitória).
 */
export function evaluateCombatRestrictionLive(
  restrictionId: CombatRestrictionId,
  state: GameState,
): boolean {
  const obj = state.objectiveRuntime;
  const elapsed = state.rtElapsedSec ?? 0;
  const blueHeroes = state.units.filter((u) => u.team === 'blue' && !u.isEscortNpc);
  const blueAlive = blueHeroes.filter((u) => u.alive || Boolean(u.rt?.escapedZone));

  switch (restrictionId) {
    case 'no_casualties':
      return (state.stats.blueDeaths ?? 0) === 0 && blueHeroes.every((u) => u.alive || Boolean(u.rt?.escapedZone));
    case 'within_time': {
      const limit = obj?.timeLimitSec ?? 60;
      return elapsed <= Math.max(5, limit - 10);
    }
    case 'terrain_intact':
      return (obj?.destructiblesBrokenCount ?? 0) === 0;
    case 'no_consumables':
      return (obj?.consumablesUsedCount ?? 0) === 0;
    case 'pm_economy': {
      const withPm = blueAlive.filter((u) => u.maxPm > 0);
      if (withPm.length === 0) return true;
      const avgRatio =
        withPm.reduce((sum, u) => sum + u.pm / Math.max(1, u.maxPm), 0) / withPm.length;
      return avgRatio >= 0.35;
    }
    case 'high_hp': {
      if (blueAlive.length === 0) return false;
      return blueAlive.every((u) => u.hp / Math.max(1, u.maxHp) >= 0.65);
    }
  }
}

export function evaluateAllRestrictionsSummary(
  state: GameState,
): Array<{ id: CombatRestrictionId; label: string; met: boolean }> {
  const restrictions = state.objectiveRuntime?.restrictions ?? [];
  return restrictions.map((id) => ({
    id,
    label: RESTRICTION_CATALOG[id]?.name ?? id,
    met: evaluateCombatRestrictionLive(id, state),
  }));
}

/**
 * Validador da Seção 5.1 regra 2: dois combates consecutivos na mesma rota nunca repetem o mesmo objetivo.
 */
export function validateRouteNoConsecutiveDuplicateObjectives(
  nodes: CampaignNodeState[],
): { valid: boolean; violations: string[] } {
  const violations: string[] = [];
  let prevObj: CombatObjectiveId | null = null;
  let prevTitle = '';
  for (const n of nodes) {
    if (!n.arenaCard?.objectiveConfig) continue;
    const curObj = n.arenaCard.objectiveConfig.id;
    if (prevObj && curObj === prevObj) {
      violations.push(`Objetivo repetido consecutivo (${curObj}): "${prevTitle}" → "${n.title}"`);
    }
    prevObj = curObj;
    prevTitle = n.title;
  }
  return { valid: violations.length === 0, violations };
}
