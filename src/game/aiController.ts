import { EXTRACTION_CARGO_SLOTS, getHeroBackpackUsage } from './backpack';
import {
  filterReachableTilesForTaunt,
  getActiveTaunter,
  getAvailableMoveTiles,
  getEffectiveSkillCooldown,
  getEffectiveSkillPmCost,
  getEffectiveSkillRange,
  getEffectiveSpeed,
  getSkillPreview,
  isUnitProtectedByMagicNullifyZone,
} from './combatEngine';
import { getElementMultiplier } from './elements';
import { AMULETS } from './equipment';
import { getUnitSkillById, getUnitSkillsForCombatUnit } from './monsters';
import {
  chebyshevDistance,
  computeReachableTiles,
  evaluateLineOfSightAndCover,
  getClosestFootprintTilePair,
  getUnitCenterCoord,
  isAdjacentToCover,
  isFlankingTarget,
  isTileFlyableOver,
  isTilePassable,
  unitGridDistance as gridDistance,
  unitOccupiesTile,
} from './pathfinding';
import { AI_PERSONAS, AiPersonaId, getDefaultPersonaForUnit } from './aiPersonas';
import {
  AssistMode,
  CombatUnit,
  ConsumableId,
  ContractStructureTarget,
  ElementType,
  GameState,
  GridCoord,
  SkillDefinition,
  SkillExecutionOptions,
  WeatherType,
} from './types';

export const AI_LOW_HP_POTION_THRESHOLD = 0.3;
export const AI_CRITICAL_HP_FLEE_THRESHOLD = 0.1;

export type ChoosableElement = 'Fogo' | 'Água' | 'Vento' | 'Terra';

export type AiStep =
  | {
      type: 'skill';
      skillId: string;
      tx: number;
      tz: number;
      chosenElement?: ChoosableElement;
      assistMode?: AssistMode;
      tacticalReason?: string;
    }
  | { type: 'move'; x: number; z: number; tacticalReason?: string }
  | {
      type: 'consumable';
      item: ConsumableId;
      targetId?: string;
      chosenElement?: ElementType;
      tacticalReason?: string;
    }
  | { type: 'liberate_captive' }
  | { type: 'retreat_contract' }
  | { type: 'end_turn' };

function findBestMoveTowardTargets(
  state: GameState,
  aiUnit: CombatUnit,
  targetCoords: GridCoord[],
  availMove: number,
  preferExactTarget = true,
  forbiddenKeys?: Set<string>,
): GridCoord | null {
  if (availMove <= 0 || targetCoords.length === 0) return null;
  const reachable = computeReachableTiles(
    state.grid,
    state.mapSize,
    state.units,
    aiUnit,
    availMove,
    state.weather,
  );
  if (preferExactTarget) {
    for (const target of targetCoords) {
      if (target.x === aiUnit.x && target.z === aiUnit.z) continue;
      const key = `${target.x},${target.z}`;
      if (forbiddenKeys?.has(key)) continue;
      if (reachable.has(key)) {
        return { x: target.x, z: target.z };
      }
    }
  }

  // BFS shortest-path distance from targetCoords around walls/obstacles
  const width = state.mapWidth ?? state.grid[0]?.length ?? state.mapSize;
  const height = state.mapHeight ?? state.grid.length ?? state.mapSize;
  const distGrid: number[][] = Array.from({ length: height }, () =>
    Array(width).fill(Infinity),
  );
  const queue: GridCoord[] = [];
  for (const t of targetCoords) {
    if (t.x >= 0 && t.x < width && t.z >= 0 && t.z < height) {
      distGrid[t.z][t.x] = 0;
      queue.push({ x: t.x, z: t.z });
    }
  }
  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];
  let head = 0;
  while (head < queue.length) {
    const cur = queue[head++];
    const curD = distGrid[cur.z][cur.x];
    for (const [dx, dz] of dirs) {
      const nx = cur.x + dx;
      const nz = cur.z + dz;
      if (nx < 0 || nx >= width || nz < 0 || nz >= height) continue;
      if (distGrid[nz][nx] <= curD + 1) continue;
      const tile = state.grid[nz][nx];
      const passable =
        aiUnit.incorporeal ||
        (aiUnit.canFly ? isTileFlyableOver(tile) : isTilePassable(tile));
      if (!passable) continue;
      distGrid[nz][nx] = curD + 1;
      queue.push({ x: nx, z: nz });
    }
  }

  const curDist = distGrid[aiUnit.z]?.[aiUnit.x] ?? Infinity;
  let bestTile: GridCoord | null = null;
  let bestDist = curDist;
  let bestManh = targetCoords.reduce((m, t) => Math.min(m, gridDistance(aiUnit, t)), Infinity);

  for (const key of reachable.keys()) {
    if (forbiddenKeys?.has(key)) continue;
    const [tx, tz] = key.split(',').map(Number);
    if (tx === aiUnit.x && tz === aiUnit.z) continue;
    const d = distGrid[tz]?.[tx] ?? Infinity;
    const manh = targetCoords.reduce((m, t) => Math.min(m, gridDistance({ x: tx, z: tz }, t)), Infinity);
    if (d < bestDist || (d === bestDist && d < Infinity && manh < bestManh)) {
      bestDist = d;
      bestManh = manh;
      bestTile = { x: tx, z: tz };
    }
  }
  return bestTile;
}

function findBestSabotageAttack(
  state: GameState,
  aiUnit: CombatUnit,
  intactTargets: ContractStructureTarget[],
  skills: SkillDefinition[],
  options?: SkillExecutionOptions,
): { step: AiStep; score: number; target: ContractStructureTarget; willDestroy: boolean } | null {
  const inRunMode = Boolean(options?.inRunMode);
  let best: {
    step: AiStep;
    score: number;
    target: ContractStructureTarget;
    willDestroy: boolean;
  } | null = null;

  for (const target of intactTargets) {
    if (target.destroyed || target.hp <= 0) continue;
    // If any living unit stands on the sabotage core tile, targeting it would hit the unit rather than the core
    const occupied = state.units.some((u) => u.alive && u.x === target.x && u.z === target.z);
    if (occupied) continue;

    for (const skill of skills) {
      if (!skill.damageKind) continue;
      if (
        skill.targetType !== 'enemy' &&
        skill.targetType !== 'enemy_or_barrel' &&
        skill.targetType !== 'cleave_2'
      ) {
        continue;
      }
      if (skill.id === 'merchant_mammonite') continue;
      if (!canAiAffordSkillGold(skill, options)) continue;

      const prev = getSkillPreview(state, aiUnit, skill, target.x, target.z, options);
      if (!prev.valid) continue;

      const estDmg = prev.expectedDamageAvg ?? 16;
      const willDestroy = estDmg >= target.hp;
      const pmCost = getEffectiveSkillPmCost(aiUnit, skill, inRunMode);
      const dist = gridDistance(aiUnit, target);

      // Structure damage is fixed regardless of skill, so strongly prefer basic attacks / 0-PM / 0-CD skills
      const score =
        122 +
        (willDestroy ? 36 : 0) +
        Math.max(0, 22 - target.hp * 0.5) +
        (skill.isBasicAttack ? 24 : 0) -
        pmCost * 2.5 -
        getEffectiveSkillCooldown(aiUnit, skill) * 6 -
        skill.paCost * 4 -
        dist * 1.5;

      if (!best || score > best.score) {
        best = {
          step: { type: 'skill', skillId: skill.id, tx: target.x, tz: target.z },
          score,
          target,
          willDestroy,
        };
      }
    }
  }

  return best;
}

function findBestSabotageApproachMove(
  state: GameState,
  aiUnit: CombatUnit,
  intactTargets: ContractStructureTarget[],
  skills: SkillDefinition[],
  availMove: number,
  enemies: CombatUnit[],
  options?: SkillExecutionOptions,
): { coord: GridCoord; canAttackThisTurn: boolean } | null {
  if (availMove <= 0 || intactTargets.length === 0) return null;

  const inRunMode = Boolean(options?.inRunMode);
  const isRanged = isUnitPrimarilyRanged(aiUnit, inRunMode);
  const intactKeySet = new Set(intactTargets.map((t) => `${t.x},${t.z}`));
  const reachable = computeReachableTiles(
    state.grid,
    state.mapSize,
    state.units,
    aiUnit,
    availMove,
    state.weather,
  );

  // Phase 1: Look for a reachable tile from which we can immediately attack an intact core this turn
  if (aiUnit.pa >= 1) {
    let bestTile: GridCoord | null = null;
    let bestTileScore = -Infinity;

    for (const [key, entry] of reachable.entries()) {
      if (intactKeySet.has(key)) continue;
      const [rx, rz] = key.split(',').map(Number);
      if (rx === aiUnit.x && rz === aiUnit.z) continue;

      const simUnit: CombatUnit = { ...aiUnit, x: rx, z: rz };
      const atk = findBestSabotageAttack(state, simUnit, intactTargets, skills, options);
      if (!atk) continue;

      let score =
        100 +
        (atk.willDestroy ? 32 : 0) +
        Math.max(0, 18 - atk.target.hp * 0.4) +
        (atk.step.type === 'skill' && atk.step.skillId === 'basic_attack' ? 12 : 0);

      if ((state.grid[rz][rx].fireTurns ?? 0) > 0 && !aiUnit.canFly) {
        score -= 35;
      }

      if (isRanged) {
        const minEnemyD = enemies.reduce(
          (m, e) => Math.min(m, gridDistance({ x: rx, z: rz }, e)),
          Infinity,
        );
        if (minEnemyD >= 3) score += 16;
        else if (minEnemyD === 2) score += 6;
        else if (minEnemyD <= 1) score -= 18;
        score += state.grid[rz][rx].elevation * 5 - entry.cost * 1.0;
      } else {
        const adjEnemies = enemies.filter(
          (e) => gridDistance({ x: rx, z: rz }, e) <= 1,
        ).length;
        score +=
          state.grid[rz][rx].elevation * 3 -
          entry.cost * 1.5 -
          Math.max(0, adjEnemies - 1) * 6;
      }

      if (score > bestTileScore) {
        bestTileScore = score;
        bestTile = { x: rx, z: rz };
      }
    }

    if (bestTile) {
      return { coord: bestTile, canAttackThisTurn: true };
    }
  }

  // Phase 2: Advance via BFS toward passable adjacent tiles of intact cores without stepping onto any core
  const mapW = state.mapWidth ?? state.grid[0]?.length ?? state.mapSize;
  const mapH = state.mapHeight ?? state.grid.length ?? state.mapSize;
  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];
  const freeAdjTargets: GridCoord[] = [];
  const allAdjTargets: GridCoord[] = [];
  const seenAdj = new Set<string>();

  for (const t of intactTargets) {
    for (const [dx, dz] of dirs) {
      const nx = t.x + dx;
      const nz = t.z + dz;
      if (nx < 0 || nx >= mapW || nz < 0 || nz >= mapH) continue;
      const key = `${nx},${nz}`;
      if (seenAdj.has(key) || intactKeySet.has(key)) continue;
      const tile = state.grid[nz][nx];
      const passable =
        aiUnit.incorporeal ||
        (aiUnit.canFly ? isTileFlyableOver(tile) : isTilePassable(tile));
      if (!passable) continue;
      seenAdj.add(key);
      allAdjTargets.push({ x: nx, z: nz });
      const occupiedByOther = state.units.some(
        (u) => u.alive && u.id !== aiUnit.id && u.x === nx && u.z === nz,
      );
      if (!occupiedByOther) {
        freeAdjTargets.push({ x: nx, z: nz });
      }
    }
  }

  const moveTargets =
    freeAdjTargets.length > 0
      ? freeAdjTargets
      : allAdjTargets.length > 0
        ? allAdjTargets
        : intactTargets.map((t) => ({ x: t.x, z: t.z }));

  const stepCoord = findBestMoveTowardTargets(
    state,
    aiUnit,
    moveTargets,
    availMove,
    freeAdjTargets.length > 0 || allAdjTargets.length > 0,
    intactKeySet,
  );
  return stepCoord ? { coord: stepCoord, canAttackThisTurn: false } : null;
}

function evaluateElementMatchup(
  attackElement: ElementType,
  target: CombatUnit,
  weather: WeatherType,
  attacker: CombatUnit,
): number {
  let mult = getElementMultiplier(attackElement, target.element);
  if (!target.isMonster && AMULETS[target.loadout.amulet]?.elementalAffinity === attackElement) {
    mult *= 0.75;
  }
  if (mult === 0) return 0;

  let weatherFactor = 1.0;
  if (weather === 'blizzard') {
    if (attackElement === 'Água') weatherFactor = 1.15;
    else if (attackElement === 'Fogo') weatherFactor = 0.8;
  } else if (weather === 'sunny') {
    if (attackElement === 'Fogo') weatherFactor = 1.15;
    else if (attackElement === 'Água') weatherFactor = 0.88;
  } else if (weather === 'storm') {
    if (attackElement === 'Vento') weatherFactor = 1.12;
  }

  let amuletFactor = 1.0;
  if (!attacker.isMonster && AMULETS[attacker.loadout.amulet]?.elementalAffinity === attackElement) {
    amuletFactor = 1.12;
  }

  return mult * weatherFactor * amuletFactor;
}

function getCurrentUnitPhysicalElement(unit: CombatUnit): ElementType {
  if (unit.status.tempImbueTurns > 0 && unit.status.tempImbueElement) {
    return unit.status.tempImbueElement;
  }
  if (!unit.isMonster && unit.loadout.imbuedElement && unit.loadout.imbuedElement !== 'Neutro') {
    return unit.loadout.imbuedElement;
  }
  return 'Neutro';
}

function resolveSkillAttackElement(
  attacker: CombatUnit,
  skill: SkillDefinition,
  chosenElement?: ChoosableElement,
): ElementType {
  if (chosenElement) return chosenElement;
  if (skill.requiresElementChoice && skill.requiresElementChoice.length > 0) {
    return skill.requiresElementChoice[0];
  }
  if (skill.element && skill.element !== 'Neutro') return skill.element;
  return getCurrentUnitPhysicalElement(attacker);
}

function pickBestElementForImbueSkill(
  state: GameState,
  aiUnit: CombatUnit,
  skill: SkillDefinition,
  enemies: CombatUnit[],
  availMove: number,
): {
  bestElement: ChoosableElement;
  bestAvgMult: number;
  currentAvgMult: number;
  gain: number;
} | null {
  const choices = skill.requiresElementChoice;
  if (!choices || choices.length === 0 || enemies.length === 0) return null;

  const engageRange = Math.max(1, aiUnit.weaponRange) + availMove + 2;
  const nearEnemies = enemies.filter((e) => gridDistance(aiUnit, e) <= engageRange);
  const pool = nearEnemies.length > 0 ? nearEnemies : enemies;

  const scoreElement = (elem: ElementType): number => {
    let weightedSum = 0;
    let totalWeight = 0;
    for (const e of pool) {
      const dist = gridDistance(aiUnit, e);
      const weight = (dist <= Math.max(1, aiUnit.weaponRange) + 1 ? 2.0 : 1.0) * (e.isBoss ? 1.8 : 1.0);
      weightedSum += evaluateElementMatchup(elem, e, state.weather, aiUnit) * weight;
      totalWeight += weight;
    }
    return totalWeight > 0 ? weightedSum / totalWeight : 1.0;
  };

  const currentElem = getCurrentUnitPhysicalElement(aiUnit);
  const currentAvgMult = scoreElement(currentElem);

  let bestElement: ChoosableElement = choices[0];
  let bestAvgMult = -Infinity;
  for (const cand of choices) {
    const avg = scoreElement(cand);
    if (avg > bestAvgMult) {
      bestAvgMult = avg;
      bestElement = cand;
    }
  }

  return {
    bestElement,
    bestAvgMult,
    currentAvgMult,
    gain: bestAvgMult - currentAvgMult,
  };
}

function getElementalScoreAdjustment(mult: number, hasUtilityCc: boolean): number {
  if (mult <= 0) return hasUtilityCc ? -55 : -120;
  if (mult >= 1.9) return 32;
  if (mult >= 1.4) return 22;
  if (mult >= 1.12) return 9;
  if (mult <= 0.55) return -26;
  if (mult <= 0.8) return -12;
  return 0;
}

function buildBfsDistanceFromEnemies(
  state: GameState,
  aiUnit: CombatUnit,
  enemies: CombatUnit[],
): number[][] {
  const width = state.mapWidth ?? state.grid[0]?.length ?? state.mapSize;
  const height = state.mapHeight ?? state.grid.length ?? state.mapSize;
  const distGrid: number[][] = Array.from({ length: height }, () =>
    Array(width).fill(Infinity),
  );
  const queue: GridCoord[] = [];

  for (const e of enemies) {
    if (e.z >= 0 && e.z < height && e.x >= 0 && e.x < width) {
      distGrid[e.z][e.x] = 0;
      queue.push({ x: e.x, z: e.z });
    }
  }

  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];
  let head = 0;
  while (head < queue.length) {
    const cur = queue[head++];
    const curD = distGrid[cur.z][cur.x];
    for (const [dx, dz] of dirs) {
      const nx = cur.x + dx;
      const nz = cur.z + dz;
      if (nx < 0 || nx >= width || nz < 0 || nz >= height) continue;
      if (distGrid[nz][nx] <= curD + 1) continue;

      const tile = state.grid[nz][nx];
      const passable =
        aiUnit.incorporeal ||
        (aiUnit.canFly ? isTileFlyableOver(tile) : isTilePassable(tile));
      if (!passable) continue;

      const blockingUnit = state.units.find(
        (u) =>
          u.alive &&
          u.id !== aiUnit.id &&
          u.x === nx &&
          u.z === nz &&
          u.team === aiUnit.team,
      );
      if (blockingUnit && !aiUnit.incorporeal) continue;

      distGrid[nz][nx] = curD + 1;
      queue.push({ x: nx, z: nz });
    }
  }

  return distGrid;
}

function canAiAffordSkillGold(
  skill: SkillDefinition,
  options?: SkillExecutionOptions,
): boolean {
  if (!options?.inRunMode || !skill.goldCostInRun) return true;
  return (options.runGold ?? 0) >= skill.goldCostInRun;
}

function isUnitPrimarilyRanged(unit: CombatUnit, inRunMode = false): boolean {
  if (!unit.isMonster) {
    return Boolean(
      unit.isRangedWeapon ||
        unit.profession === 'archer' ||
        unit.profession === 'gunslinger' ||
        unit.profession === 'mage' ||
        unit.profession === 'acolyte',
    );
  }
  if (unit.isRangedWeapon) return true;
  const skills = getUnitSkillsForCombatUnit(unit, inRunMode).filter(
    (s) =>
      s.id !== 'dodge' &&
      s.id !== 'sprint' &&
      s.category !== 'maneuver' &&
      s.targetType !== 'dash_tile' &&
      !s.chargeAndPush &&
      Boolean(s.damageKind || s.healBase),
  );
  return skills.some((s) => s.cooldown <= 1 && getEffectiveSkillRange(unit, s) >= 3);
}

function canEnemyActOrMoveNextTurn(
  state: GameState,
  enemy: CombatUnit,
  aiTeam: CombatUnit['team'],
): { canAct: boolean; moveBudget: number } {
  if (!enemy.alive || enemy.status.hiddenTurns > 0) {
    return { canAct: false, moveBudget: 0 };
  }
  if (enemy.aiProfile === 'static_incubator') {
    return { canAct: false, moveBudget: 0 };
  }
  if (
    enemy.status.stunnedTurns > 0 ||
    (enemy.status.asleepTurns ?? 0) > 0 ||
    enemy.status.paralyzedTurns > 0 ||
    enemy.status.petrifiedTurns > 0
  ) {
    return { canAct: false, moveBudget: 0 };
  }
  // Unengaged territorial/passive monsters sit still unless an opposing unit is already within 6 tiles
  if (enemy.aiProfile === 'territorial' && !enemy.territorialEngaged) {
    const intruderNear = state.units.some(
      (u) => u.alive && u.team === aiTeam && !u.isEscortNpc && gridDistance(u, enemy) <= 6,
    );
    if (!intruderNear) {
      return { canAct: false, moveBudget: 0 };
    }
  }
  const immobilized =
    enemy.status.rootedTurns > 0 ||
    (enemy.status.cocoonTurns ?? 0) > 0 ||
    enemy.speed <= 0;
  const moveBudget = immobilized ? 0 : Math.max(0, getEffectiveSpeed(enemy));
  return { canAct: true, moveBudget };
}

/**
 * Returns true if an enemy monster is currently passive / NOT in active combat:
 * - Static incubators (Pupa, Ovo de Besouro-Ladrão) — cannot move or attack
 * - Unalerted territorial/passive monsters (`aiProfile === 'territorial' && !territorialEngaged`)
 *   outside Extraction mode that haven't been aggroed or entered melee
 * - Immobile sentinels (`speed <= 0`, e.g. Mandrágora) when no living ally is within their attack range
 *
 * Bosses and active Sabotage mission targets (in sabotage mode) are never considered passive.
 */
function isPassiveUnengagedEnemy(
  state: GameState,
  enemy: CombatUnit,
  allies: CombatUnit[],
  inRunMode: boolean,
): boolean {
  if (!enemy.isMonster) return false;
  if (enemy.isBoss && !(enemy.aiProfile === 'territorial' && !enemy.territorialEngaged)) {
    return false;
  }
  if (state.contractRuntime?.kind === 'sabotage' && enemy.isSabotageTarget) {
    return false;
  }
  const inMeleeWithAlly = allies.some(
    (a) => a.alive && !a.isEscortNpc && gridDistance(a, enemy) <= 1,
  );
  if (enemy.aiProfile === 'static_incubator') {
    return true;
  }
  if (
    enemy.aiProfile === 'territorial' &&
    !enemy.territorialEngaged &&
    state.contractRuntime?.kind !== 'extraction' &&
    !inMeleeWithAlly
  ) {
    return true;
  }
  if (enemy.speed <= 0 && enemy.aiProfile === 'sentinel' && !inMeleeWithAlly) {
    const enemySkills = getUnitSkillsForCombatUnit(enemy, inRunMode).filter(
      (s) => Boolean(s.damageKind) && s.id !== 'dodge' && s.id !== 'sprint',
    );
    const maxAttackRange = enemySkills.reduce(
      (m, s) => Math.max(m, getEffectiveSkillRange(enemy, s)),
      Math.max(1, enemy.weaponRange),
    );
    const canThreatenAnyAlly = allies.some(
      (a) => a.alive && !a.isEscortNpc && gridDistance(a, enemy) <= maxAttackRange,
    );
    if (!canThreatenAnyAlly) {
      return true;
    }
  }
  return false;
}

/**
 * Filters candidate enemy targets so allied AI heroes attack passive/unengaged monsters
 * EXCLUSIVELY when no aggressive / active-combat enemies remain on the battlefield.
 */
function filterOutPassiveEnemiesWhileActiveExist(
  state: GameState,
  aiUnit: CombatUnit,
  candidateEnemies: CombatUnit[],
  allies: CombatUnit[],
  inRunMode: boolean,
): CombatUnit[] {
  if (aiUnit.team !== 'blue' || aiUnit.isMonster || aiUnit.isEscortNpc) {
    return candidateEnemies;
  }
  const activeEnemies = candidateEnemies.filter(
    (e) => !isPassiveUnengagedEnemy(state, e, allies, inRunMode),
  );
  return activeEnemies.length > 0 ? activeEnemies : candidateEnemies;
}

/**
 * Evaluates whether PREPARADO (Overwatch Reaction) can realistically trigger before aiUnit's next turn.
 * PREPARADO only triggers when a living enemy moves from a non-threatened tile INTO a tile within
 * aiUnit's basic attack range (with valid Line of Sight when range > 1).
 * Returns false whenever triggering is impossible so the AI preserves PA.
 */
function canPreparePossiblyTrigger(
  state: GameState,
  aiUnit: CombatUnit,
  enemies: CombatUnit[],
  inRunMode: boolean,
): boolean {
  if (aiUnit.needsReload && aiUnit.isRangedWeapon) return false;
  const basicAttack = getUnitSkillsForCombatUnit(aiUnit, inRunMode).find(
    (s) => s.isBasicAttack,
  );
  if (!basicAttack) return false;

  const effRange = getEffectiveSkillRange(aiUnit, basicAttack);
  const threatensCoord = (tx: number, tz: number): boolean => {
    const dist = gridDistance(aiUnit, { x: tx, z: tz });
    if (dist > effRange) return false;
    if (effRange > 1) {
      return evaluateLineOfSightAndCover(
        state.grid,
        state.mapSize,
        state.units,
        aiUnit.x,
        aiUnit.z,
        tx,
        tz,
        false,
      ).hasLoS;
    }
    return true;
  };

  for (const enemy of enemies) {
    const { canAct, moveBudget } = canEnemyActOrMoveNextTurn(state, enemy, aiUnit.team);
    if (!canAct || moveBudget <= 0) continue;

    // If enemy is ALREADY inside our threat zone, PREPARADO only triggers on entering from outside (!wasInThreat && nowThreat)
    if (threatensCoord(enemy.x, enemy.z)) continue;

    // An enemy already locked in melee with one of our allies will stay fighting them rather than walk into overwatch
    const lockedWithAlly = state.units.some(
      (a) =>
        a.alive &&
        a.team === aiUnit.team &&
        a.id !== aiUnit.id &&
        gridDistance(a, enemy) <= 1,
    );
    if (
      lockedWithAlly &&
      !(enemy.status.tauntTurns > 0 && enemy.status.tauntedByUnitId === aiUnit.id)
    ) {
      continue;
    }

    // Purely ranged enemies have no reason to walk into melee-only overwatch unless provoked by us
    if (
      effRange <= 2 &&
      isUnitPrimarilyRanged(enemy, inRunMode) &&
      !(enemy.status.tauntTurns > 0 && enemy.status.tauntedByUnitId === aiUnit.id)
    ) {
      continue;
    }

    // Distance lower bound: impossible to step into effRange within enemy's movement budget
    if (gridDistance(aiUnit, enemy) > moveBudget + effRange) continue;

    // Verify at least one actual reachable destination tile enters our threat zone with valid LoS
    const reachable = computeReachableTiles(
      state.grid,
      state.mapSize,
      state.units,
      enemy,
      moveBudget,
      state.weather,
    );
    for (const key of reachable.keys()) {
      const [tx, tz] = key.split(',').map(Number);
      if (tx === enemy.x && tz === enemy.z) continue;
      if (threatensCoord(tx, tz)) {
        return true;
      }
    }
  }

  return false;
}

function canAnyEnemyThreatenUnitNextTurn(
  state: GameState,
  aiUnit: CombatUnit,
  enemies: CombatUnit[],
  inRunMode: boolean,
): boolean {
  for (const enemy of enemies) {
    const { canAct, moveBudget } = canEnemyActOrMoveNextTurn(state, enemy, aiUnit.team);
    if (!canAct) continue;
    const enemySkills = getUnitSkillsForCombatUnit(enemy, inRunMode).filter(
      (s) => Boolean(s.damageKind) && s.id !== 'dodge' && s.id !== 'sprint',
    );
    const maxAttackRange = enemySkills.reduce(
      (m, s) => Math.max(m, getEffectiveSkillRange(enemy, s)),
      Math.max(1, enemy.weaponRange),
    );
    if (gridDistance(aiUnit, enemy) <= moveBudget + maxAttackRange) {
      return true;
    }
  }
  return false;
}

const NON_OFFENSIVE_SELF_IDS = new Set([
  'dodge',
  'sprint',
  'maneuver_stand_up',
  'maneuver_reload_pa',
  'maneuver_prepare',
  'orc_unyielding_stance',
  'goblin_evasive_retreat',
  'goblin_shadow_hide',
  'archer_concentrate',
  'archer_craft_arrows',
  'swordsman_endure',
  'thief_hiding',
  'gunslinger_coin_flip',
  'gunslinger_panic',
  'mage_magic_shield',
  'mage_sight',
  'merchant_warcry',
  'acolyte_ruwach',
  'taekwon_mild_wind',
  'fabre_protective_cocoon',
  'thief_bug_increase_agi',
  'female_bug_brood_frenzy',
  'hode_stealth',
  'frilldora_stealth',
  'stapo_block',
  'selvagem_increase_agi',
  'dokebi_increase_agi',
  'encouracado_block',
  'horong_teleport',
  'senhora_orc_increase_agi',
  'nove_caldas_teleport',
  'gato_nove_caudas_teleport',
  'flor_do_luar_sacred_shield',
  'angeling_blessing',
  'angeling_summon_porings',
  'deviling_summon_poporing',
  'sasquatch_block',
  'sasquatch_summon_minions',
  'besouro_dourado_assumptio',
  'besouro_dourado_reflect_shield',
  'besouro_dourado_teleport',
  'besouro_dourado_summon_minions',
]);

interface EndangeredAllyInfo {
  ally: CombatUnit;
  urgency: number;
  hpRatio: number;
  hasToxin: boolean;
  hasDebuff: boolean;
  threatIds: string[];
  isFragileRole: boolean;
}

interface TeamTacticalContext {
  turnsUntilAct: Map<string, number>;
  endangeredAllies: EndangeredAllyInfo[];
  endangeredById: Map<string, EndangeredAllyInfo>;
  threatToEndangered: Map<
    string,
    { urgency: number; allyId: string; allyName: string; actsBeforeAlly: boolean }
  >;
  teamFocusTarget: CombatUnit | null;
  teamFocusReason: string | null;
  allyTargetedEnemyIds: Set<string>;
  engagedByTeammateIds: Set<string>;
  healerAllies: CombatUnit[];
  tankAllies: CombatUnit[];
  squadCenter: { x: number; z: number } | null;
  hasEnemyAoeThreat: boolean;
  hasEnemyMagicThreat: boolean;
  physicalTeammateCount: number;
}

interface PersonaTacticalContext {
  persona?: AiPersonaId;
  fragileAlly: CombatUnit | null;
  threatsToFragile: Set<string>;
  hasActiveThreatToFragile: boolean;
  eliteTarget: CombatUnit | null;
  allyCentroid: { x: number; z: number } | null;
  majorityAllies: CombatUnit[];
  frontlineAllies: CombatUnit[];
  denseClusterCenter: { x: number; z: number; count: number } | null;
  hasUrgentHealAlly: boolean;
  hasCriticalAlly: boolean;
  urgentHealTarget: CombatUnit | null;
  hasIncapacitatedAlly: boolean;
  adjacentEnemyCount: number;
  allAlliesHealthy: boolean;
  isCleanupPhase: boolean;
  hasOtherAllies: boolean;
  explicitWardAlly: CombatUnit | null;
  leaderAlly: CombatUnit | null;
  leaderFocusTarget: CombatUnit | null;
  team?: TeamTacticalContext;
  sabotageUrgentMonsterIds?: Set<string>;
}

export interface AiSquadPersonaContext {
  unitAutoPersonas?: Record<string, AiPersonaId>;
  unitAutoPersonaTargets?: Record<string, string>;
}

function resolveFollowerEffectivePersona(
  startLeader: CombatUnit,
  allies: CombatUnit[],
  squadPersonaCtx?: AiSquadPersonaContext,
): { effectivePersona: AiPersonaId; inheritedWardAllyId?: string } {
  const visited = new Set<string>();
  let cur: CombatUnit | undefined = startLeader;
  while (cur && !visited.has(cur.id)) {
    visited.add(cur.id);
    const assigned = squadPersonaCtx?.unitAutoPersonas?.[cur.id];
    if (!assigned) {
      // Leader is under Manual control -> adopt the suggested persona for the leader's class
      return { effectivePersona: getDefaultPersonaForUnit(cur) };
    }
    if (assigned !== 'ally_follower') {
      return {
        effectivePersona: assigned,
        inheritedWardAllyId:
          assigned === 'protective_bulwark'
            ? squadPersonaCtx?.unitAutoPersonaTargets?.[cur.id]
            : undefined,
      };
    }
    const curId: string = cur.id;
    const nextLeaderId: string | undefined =
      squadPersonaCtx?.unitAutoPersonaTargets?.[curId];
    cur = nextLeaderId
      ? allies.find((a) => a.id === nextLeaderId && a.id !== curId)
      : undefined;
  }
  return { effectivePersona: getDefaultPersonaForUnit(startLeader) };
}

function unitHasIncapacitatingDebuff(u: CombatUnit): boolean {
  return (
    u.status.blindTurns > 0 ||
    u.status.sandBlindTurns > 0 ||
    u.status.poisonTurns > 0 ||
    u.status.stunnedTurns > 0 ||
    (u.status.asleepTurns ?? 0) > 0 ||
    (u.status.silencedTurns ?? 0) > 0 ||
    u.status.paralyzedTurns > 0 ||
    u.status.rootedTurns > 0 ||
    u.status.slowedTurns > 0 ||
    u.status.bleedTurns > 0 ||
    u.status.burnTurns > 0
  );
}

function unitHasToxinForAntidote(u: CombatUnit): boolean {
  return (
    u.status.poisonTurns > 0 ||
    u.status.bleedTurns > 0 ||
    u.status.burnTurns > 0 ||
    (u.status.rotTurns ?? 0) > 0
  );
}

function getAiConsumableCount(
  aiUnit: CombatUnit,
  item: ConsumableId,
  inRunMode: boolean,
  options?: SkillExecutionOptions,
): number {
  if (aiUnit.team === 'blue' && aiUnit.backpack) {
    const bpCount = aiUnit.backpack.reduce(
      (sum, entry) =>
        entry.kind === 'consumable' && entry.consumableId === item
          ? sum + Math.max(0, entry.quantity ?? 0)
          : sum,
      0,
    );
    if (bpCount > 0) return bpCount;
    if (item === 'potion' && !inRunMode) {
      return Math.max(0, aiUnit.potionsLeft ?? 0);
    }
    return 0;
  }
  if (item === 'potion') {
    return inRunMode && aiUnit.team === 'blue'
      ? Math.max(0, options?.availablePotions ?? 0)
      : Math.max(0, aiUnit.potionsLeft ?? 0);
  }
  return 0;
}

function isFragileAllyRole(u: CombatUnit): boolean {
  return (
    u.profession === 'mage' ||
    u.profession === 'acolyte' ||
    u.profession === 'archer' ||
    u.profession === 'gunslinger' ||
    u.maxHp <= 70 ||
    u.physicalRd <= 3
  );
}

function isHealerAllyUnit(u: CombatUnit, inRunMode: boolean): boolean {
  if (u.profession === 'acolyte') return true;
  return getUnitSkillsForCombatUnit(u, inRunMode).some((s) =>
    Boolean(
      s.healBase &&
        (s.targetType === 'ally' ||
          s.targetType === 'self_or_ally' ||
          s.targetType === 'enemy_or_ally' ||
          s.targetType === 'area_3x3_ally'),
    ),
  );
}

function isTankAllyUnit(u: CombatUnit): boolean {
  return (
    Boolean(u.hasShield) ||
    u.profession === 'swordsman' ||
    (u.physicalRd >= 7 && !u.isRangedWeapon)
  );
}

/**
 * In Sabotage contracts, identifies non-target monsters that are genuinely URGENT
 * (adjacent/close blocker, standing inside the corridor to the nearest Egg/Pupa/Core,
 * or actively threatening a teammate). Distant monsters outside the route are ignored.
 */
function findUrgentSabotagePathMonsters(
  aiUnit: CombatUnit,
  targetCoords: GridCoord[],
  nonTargetMonsters: CombatUnit[],
  allies: CombatUnit[],
  isRanged: boolean,
): CombatUnit[] {
  if (nonTargetMonsters.length === 0) return [];
  const otherAllies = allies.filter((a) => a.id !== aiUnit.id);

  let nearestTarget: GridCoord | null = null;
  let nearestTargetDist = Infinity;
  for (const t of targetCoords) {
    const d = gridDistance(aiUnit, t);
    if (d < nearestTargetDist) {
      nearestTargetDist = d;
      nearestTarget = t;
    }
  }

  const urgent: CombatUnit[] = [];
  for (const m of nonTargetMonsters) {
    const dHeroToM = gridDistance(aiUnit, m);

    // 1. Adjacent or immediate close-quarters blocker to this hero
    const isCloseBlocker =
      dHeroToM <= 1 ||
      (!m.isRangedWeapon && dHeroToM <= (isRanged ? 3 : 2)) ||
      ((m.isRangedWeapon || m.weaponRange >= 3) && dHeroToM <= 3);

    // 2. Standing in the corridor between this hero and the nearest Egg/Pupa/Core,
    //    guarding right next to the target, or strictly closer than the target within combat reach
    let isInCorridor = false;
    if (nearestTarget) {
      const dMToTarget = gridDistance(m, nearestTarget);
      const inCorridorBand =
        dHeroToM + dMToTarget <= nearestTargetDist + 2 && dMToTarget <= nearestTargetDist;
      const guardingTarget = dMToTarget <= 2 && dHeroToM <= nearestTargetDist + 1;
      const closerBlocker =
        dHeroToM < nearestTargetDist && dHeroToM <= Math.max(4, aiUnit.weaponRange + 1);
      isInCorridor = inCorridorBand || guardingTarget || closerBlocker;
    }

    // 3. Actively threatening a teammate (adjacent to an ally, or pressuring a wounded/fragile ally nearby)
    const threatensAlly = otherAllies.some((a) => {
      const dMToAlly = gridDistance(m, a);
      if (dMToAlly <= 1) return true;
      const allyHpRatio = a.hp / Math.max(1, a.maxHp);
      return (
        (allyHpRatio <= 0.55 || isFragileAllyRole(a)) &&
        dMToAlly <= 3 &&
        dHeroToM <= Math.max(5, aiUnit.weaponRange + 2)
      );
    });

    if (isCloseBlocker || isInCorridor || threatensAlly) {
      urgent.push(m);
    }
  }

  return urgent;
}

function getEnemyDebuffExploitScore(
  enemy: CombatUnit,
  skill: SkillDefinition,
): { bonus: number; label: string | null } {
  let bonus = 0;
  let label: string | null = null;
  if (
    skill.damageKind === 'physical' &&
    ((enemy.status.corrodedRdTurns ?? 0) > 0 ||
      enemy.status.provokedRdPenalty > 0 ||
      enemy.status.shieldStrippedTurns > 0)
  ) {
    bonus += 18;
    label = 'RD reduzida';
  }
  if (
    enemy.status.prone ||
    (enemy.status.evasionDebuffTurns ?? 0) > 0 ||
    enemy.status.agiDownTurns > 0 ||
    (enemy.status.zeroFleeTurns ?? 0) > 0
  ) {
    bonus += 14;
    label = label ?? 'alvo vulnerável';
  }
  if (enemy.status.tauntTurns > 0) {
    bonus += 12;
    label = label ?? 'inimigo provocado no tanque';
  }
  if (
    enemy.status.markedTurns > 0 ||
    enemy.status.sandBlindTurns > 0 ||
    enemy.status.blindTurns > 0
  ) {
    bonus += 10;
    label = label ?? 'alvo debilitado';
  }
  if (skill.freezeIfTargetSlowed && enemy.status.slowedTurns > 0) {
    label = 'combo de congelamento';
  }
  return { bonus, label };
}

function buildTeamTacticalContext(
  state: GameState,
  aiUnit: CombatUnit,
  enemies: CombatUnit[],
  allies: CombatUnit[],
  inRunMode: boolean,
): TeamTacticalContext | undefined {
  // Squad tactical intelligence applies strictly to player-side allied heroes (not monsters or escort NPCs)
  if (aiUnit.team !== 'blue' || aiUnit.isMonster || aiUnit.isEscortNpc) {
    return undefined;
  }

  const otherAllies = allies.filter((a) => a.id !== aiUnit.id);
  const turnsUntilAct = new Map<string, number>();
  const order = state.initiativeOrder ?? [];
  const curIdx = Math.max(0, state.activeTurnIndex ?? 0);
  if (order.length > 0) {
    for (let offset = 0; offset < order.length; offset++) {
      const uid = order[(curIdx + offset) % order.length];
      if (!turnsUntilAct.has(uid)) {
        turnsUntilAct.set(uid, offset);
      }
    }
  }

  const endangeredAllies: EndangeredAllyInfo[] = [];
  const endangeredById = new Map<string, EndangeredAllyInfo>();
  const threatToEndangered = new Map<
    string,
    { urgency: number; allyId: string; allyName: string; actsBeforeAlly: boolean }
  >();

  for (const ally of otherAllies) {
    const allyHpRatio = ally.hp / Math.max(1, ally.maxHp);
    const hasToxin = unitHasToxinForAntidote(ally);
    const hasDebuff = unitHasIncapacitatingDebuff(ally);
    const isFragile = isFragileAllyRole(ally);
    const allyTurnOrder = turnsUntilAct.get(ally.id) ?? 99;

    const threatIds: string[] = [];
    let threatActsBeforeCount = 0;
    for (const e of enemies) {
      const incapacitated =
        e.status.stunnedTurns > 0 ||
        (e.status.asleepTurns ?? 0) > 0 ||
        e.status.paralyzedTurns > 0 ||
        e.status.petrifiedTurns > 0 ||
        e.aiProfile === 'static_incubator';
      if (incapacitated) continue;
      const dist = gridDistance(e, ally);
      const reach = Math.min(7, Math.max(3, getEffectiveSpeed(e) + Math.max(1, e.weaponRange)));
      const eHpRatio = e.hp / Math.max(1, e.maxHp);
      const fleeingFar = eHpRatio <= 0.15 && dist > Math.max(2, e.weaponRange + 1);
      if (!fleeingFar && dist <= reach) {
        threatIds.push(e.id);
        const enemyTurnOrder = turnsUntilAct.get(e.id) ?? 99;
        if (enemyTurnOrder < allyTurnOrder) {
          threatActsBeforeCount += 1;
        }
      }
    }

    const isEndangered =
      allyHpRatio <= 0.4 ||
      (isFragile && allyHpRatio <= 0.58 && threatIds.length > 0) ||
      (allyHpRatio <= 0.55 && hasToxin) ||
      (hasDebuff && threatIds.length > 0 && allyHpRatio <= 0.72);

    if (isEndangered) {
      const urgency = Math.round(
        (1 - allyHpRatio) * 65 +
          (isFragile ? 16 : 0) +
          (hasToxin ? 14 : 0) +
          (hasDebuff ? 10 : 0) +
          threatIds.length * 10 +
          threatActsBeforeCount * 16,
      );
      const info: EndangeredAllyInfo = {
        ally,
        urgency,
        hpRatio: allyHpRatio,
        hasToxin,
        hasDebuff,
        threatIds,
        isFragileRole: isFragile,
      };
      endangeredAllies.push(info);
      endangeredById.set(ally.id, info);

      for (const tid of threatIds) {
        const enemyTurnOrder = turnsUntilAct.get(tid) ?? 99;
        const actsBeforeAlly = enemyTurnOrder < allyTurnOrder;
        const existing = threatToEndangered.get(tid);
        const threatUrgency = urgency + (actsBeforeAlly ? 18 : 0);
        if (!existing || threatUrgency > existing.urgency) {
          threatToEndangered.set(tid, {
            urgency: threatUrgency,
            allyId: ally.id,
            allyName: ally.name,
            actsBeforeAlly,
          });
        }
      }
    }
  }
  endangeredAllies.sort((a, b) => b.urgency - a.urgency);

  const allyTargetedEnemyIds = new Set<string>();
  const engagedByTeammateIds = new Set<string>();
  for (const ally of otherAllies) {
    if (ally.lastAttackedEnemyId) {
      allyTargetedEnemyIds.add(ally.lastAttackedEnemyId);
    }
    for (const e of enemies) {
      if (gridDistance(ally, e) <= 1) {
        engagedByTeammateIds.add(e.id);
      }
    }
  }

  // Collective Squad Focus Target (only activates when a genuinely high-value collective target exists)
  let teamFocusTarget: CombatUnit | null = null;
  let teamFocusReason: string | null = null;
  let bestFocusScore = 27;
  for (const e of enemies) {
    const eHpRatio = e.hp / Math.max(1, e.maxHp);
    const eTurn = turnsUntilAct.get(e.id) ?? 99;
    let fScore = 0;
    let reason = `concentrar fogo em ${e.name}`;

    if (eHpRatio < 0.85) {
      fScore += (1 - eHpRatio) * 56;
      if (eHpRatio <= 0.45) {
        fScore += 16;
        reason = `finalizar ${e.name} ferido`;
      }
    }
    if (allyTargetedEnemyIds.has(e.id)) {
      fScore += 24;
      if (eHpRatio < 0.85) reason = `foco coordenado em ${e.name}`;
    }
    if (engagedByTeammateIds.has(e.id)) {
      fScore += 20;
      if (reason === `concentrar fogo em ${e.name}`) {
        reason = `intervir contra ${e.name} em combate com aliado`;
      }
    }
    const hasTeamDebuff =
      (e.status.corrodedRdTurns ?? 0) > 0 ||
      (e.status.evasionDebuffTurns ?? 0) > 0 ||
      e.status.prone ||
      e.status.tauntTurns > 0 ||
      e.status.markedTurns > 0 ||
      e.status.slowedTurns > 0 ||
      e.status.sandBlindTurns > 0 ||
      e.status.blindTurns > 0;
    if (hasTeamDebuff) {
      fScore += 18;
      reason = `aproveitar debuff aliado em ${e.name}`;
    }
    if (eTurn <= 2) {
      fScore += 14;
    }
    const threatInfo = threatToEndangered.get(e.id);
    if (threatInfo) {
      fScore += 28 + (threatInfo.actsBeforeAlly ? 14 : 0);
      reason = `neutralizar ${e.name} que ameaça ${threatInfo.allyName}`;
    }
    if (
      e.profession === 'mage' ||
      e.profession === 'acolyte' ||
      e.monsterSubclass === 'skeleton_necromante'
    ) {
      fScore += 12;
    }

    if (fScore > bestFocusScore) {
      bestFocusScore = fScore;
      teamFocusTarget = e;
      teamFocusReason = reason;
    }
  }

  const healerAllies = otherAllies.filter((a) => isHealerAllyUnit(a, inRunMode));
  const tankAllies = otherAllies.filter((a) => isTankAllyUnit(a));
  const squadCenter =
    otherAllies.length > 0
      ? {
          x: otherAllies.reduce((s, a) => s + a.x, 0) / otherAllies.length,
          z: otherAllies.reduce((s, a) => s + a.z, 0) / otherAllies.length,
        }
      : null;

  const hasEnemyAoeThreat = enemies.some(
    (e) =>
      e.isBoss ||
      getUnitSkillsForCombatUnit(e, inRunMode).some(
        (sk) =>
          sk.targetType === 'area_2x2' ||
          sk.targetType === 'area_3x3' ||
          sk.targetType === 'area_3x3_self' ||
          sk.targetType === 'line',
      ),
  );
  const hasEnemyMagicThreat = enemies.some(
    (e) =>
      e.profession === 'mage' ||
      e.profession === 'acolyte' ||
      e.monsterSubclass === 'skeleton_necromante' ||
      getUnitSkillsForCombatUnit(e, inRunMode).some((sk) => sk.damageKind === 'magic'),
  );
  const physicalTeammateCount = otherAllies.filter(
    (a) => a.profession !== 'mage' && a.profession !== 'acolyte',
  ).length;

  return {
    turnsUntilAct,
    endangeredAllies,
    endangeredById,
    threatToEndangered,
    teamFocusTarget,
    teamFocusReason,
    allyTargetedEnemyIds,
    engagedByTeammateIds,
    healerAllies,
    tankAllies,
    squadCenter,
    hasEnemyAoeThreat,
    hasEnemyMagicThreat,
    physicalTeammateCount,
  };
}

function evaluateBlueTeamConsumable(
  state: GameState,
  aiUnit: CombatUnit,
  enemies: CombatUnit[],
  allies: CombatUnit[],
  skills: SkillDefinition[],
  pCtx: PersonaTacticalContext,
  inRunMode: boolean,
  phase: 'emergency_heal' | 'tactical_support',
  hasGuaranteedKillNow: boolean,
  options?: SkillExecutionOptions,
): AiStep | null {
  const team = pCtx.team;
  if (
    !team ||
    aiUnit.pa < 1 ||
    aiUnit.usedConsumableThisTurn ||
    aiUnit.status.hiddenTurns > 0
  ) {
    return null;
  }

  const potionCount = getAiConsumableCount(aiUnit, 'potion', inRunMode, options);
  const greaterPotionCount = getAiConsumableCount(aiUnit, 'greater_potion', inRunMode, options);
  const antidoteCount = getAiConsumableCount(aiUnit, 'antidote', inRunMode, options);
  const manaHerbCount = getAiConsumableCount(aiUnit, 'mana_herb', inRunMode, options);
  const wardScrollCount = getAiConsumableCount(aiUnit, 'ward_scroll', inRunMode, options);
  const oilCount = getAiConsumableCount(aiUnit, 'elemental_oil', inRunMode, options);

  const pickBestHealPotion = (target: CombatUnit): ConsumableId | null => {
    if (target.hp >= target.maxHp) return null;
    const missing = target.maxHp - target.hp;
    const ratio = target.hp / Math.max(1, target.maxHp);
    if (greaterPotionCount > 0 && (missing >= 52 || ratio <= 0.25)) {
      return 'greater_potion';
    }
    if (potionCount > 0) return 'potion';
    if (greaterPotionCount > 0 && (missing >= 36 || ratio <= 0.35)) {
      return 'greater_potion';
    }
    return null;
  };

  if (phase === 'emergency_heal') {
    const persona = pCtx.persona;
    const selfThreshold =
      persona === 'prudent_sentinel' || persona === 'pure_medic' || persona === 'flank_predator'
        ? 0.45
        : AI_LOW_HP_POTION_THRESHOLD;
    const selfRatio = aiUnit.hp / Math.max(1, aiUnit.maxHp);

    // 1. Self emergency heal
    if (selfRatio <= selfThreshold && aiUnit.hp < aiUnit.maxHp) {
      const chosen = pickBestHealPotion(aiUnit);
      if (chosen) {
        return {
          type: 'consumable',
          item: chosen,
          targetId: aiUnit.id,
          tacticalReason:
            chosen === 'greater_potion'
              ? 'Usando Poção Superior para segurar a posição em PV crítico'
              : undefined,
        };
      }
    }

    // 2. Adjacent critically endangered teammate rescue heal
    if (potionCount > 0 || greaterPotionCount > 0) {
      const adjacentCriticals = allies
        .filter((a) => {
          if (a.id === aiUnit.id || a.hp >= a.maxHp) return false;
          if (gridDistance(aiUnit, a) > 1) return false;
          const r = a.hp / Math.max(1, a.maxHp);
          const info = team.endangeredById.get(a.id);
          return r <= 0.38 || (Boolean(info?.isFragileRole) && r <= 0.48 && (info?.threatIds.length ?? 0) > 0);
        })
        .sort((a, b) => {
          const ua = team.endangeredById.get(a.id)?.urgency ?? 0;
          const ub = team.endangeredById.get(b.id)?.urgency ?? 0;
          if (ub !== ua) return ub - ua;
          return a.hp / Math.max(1, a.maxHp) - b.hp / Math.max(1, b.maxHp);
        });

      for (const adj of adjacentCriticals) {
        // Save consumable if hero already has a ready magical heal skill for this ally
        const canHealWithSkill = skills.some(
          (s) =>
            Boolean(s.healBase) &&
            (s.targetType === 'ally' ||
              s.targetType === 'self_or_ally' ||
              s.targetType === 'enemy_or_ally' ||
              s.targetType === 'area_3x3_ally') &&
            canAiAffordSkillGold(s, options) &&
            getSkillPreview(state, aiUnit, s, adj.x, adj.z, options).valid,
        );
        if (canHealWithSkill) continue;
        const chosen = pickBestHealPotion(adj);
        if (chosen) {
          const label = chosen === 'greater_potion' ? 'Poção Superior' : 'Poção de Cura';
          return {
            type: 'consumable',
            item: chosen,
            targetId: adj.id,
            tacticalReason: `Administrando ${label} em ${adj.name} adjacente em risco crítico`,
          };
        }
      }
    }
    return null;
  }

  // Phase: 'tactical_support' (evaluated after checking immediate guaranteed kills)
  // 3. Antidote on self or adjacent teammate suffering toxin (Veneno/Sangramento/Queimadura/Podre)
  if (antidoteCount > 0) {
    const toxinTargets = allies
      .filter((u) => {
        if (gridDistance(aiUnit, u) > 1 || !unitHasToxinForAntidote(u)) return false;
        const r = u.hp / Math.max(1, u.maxHp);
        const severeToxin =
          (u.status.rotTurns ?? 0) > 0 ||
          u.status.poisonTurns >= 2 ||
          u.status.burnTurns >= 2 ||
          u.status.bleedTurns >= 2;
        if (hasGuaranteedKillNow && r > 0.45) return false;
        return r <= 0.72 || severeToxin;
      })
      .sort((a, b) => a.hp / Math.max(1, a.maxHp) - b.hp / Math.max(1, b.maxHp));

    if (toxinTargets.length > 0) {
      const tgt = toxinTargets[0];
      return {
        type: 'consumable',
        item: 'antidote',
        targetId: tgt.id,
        tacticalReason:
          tgt.id === aiUnit.id
            ? 'Purificando toxina com Antídoto para preservar a linha'
            : `Aplicando Antídoto em ${tgt.name} adjacente`,
      };
    }
  }

  // 4. Mana Herb for self or adjacent caster/healer out of PM
  if (manaHerbCount > 0 && !hasGuaranteedKillNow) {
    const selfNeedsPm =
      aiUnit.maxPm >= 8 &&
      aiUnit.pm <= 2 &&
      aiUnit.pm < aiUnit.maxPm &&
      (aiUnit.profession === 'mage' ||
        aiUnit.profession === 'acolyte' ||
        skills.some((s) => !s.isBasicAttack && getEffectiveSkillPmCost(aiUnit, s, inRunMode) > aiUnit.pm));

    const adjCasterNeedsPm = allies.find(
      (a) =>
        a.id !== aiUnit.id &&
        gridDistance(aiUnit, a) <= 1 &&
        a.maxPm >= 8 &&
        a.pm <= 2 &&
        a.pm < a.maxPm &&
        (a.profession === 'acolyte' || a.profession === 'mage'),
    );

    if (selfNeedsPm && (enemies.length > 0 || pCtx.hasUrgentHealAlly)) {
      return {
        type: 'consumable',
        item: 'mana_herb',
        targetId: aiUnit.id,
        tacticalReason: 'Recuperando PM com Erva Azul para manter o suporte/magia da equipe',
      };
    }
    if (adjCasterNeedsPm && (enemies.length > 0 || pCtx.hasUrgentHealAlly)) {
      return {
        type: 'consumable',
        item: 'mana_herb',
        targetId: adjCasterNeedsPm.id,
        tacticalReason: `Entregando Erva Azul para ${adjCasterNeedsPm.name} recuperar PM`,
      };
    }
  }

  // 5. Ward Scroll on self or adjacent endangered/frontline ally against Boss or heavy magic/close pressure
  if (wardScrollCount > 0 && !hasGuaranteedKillNow && (aiUnit.pa >= 2 || enemies.length > 0)) {
    const highDangerBattle =
      team.hasEnemyMagicThreat ||
      enemies.some((e) => e.isBoss) ||
      team.endangeredAllies.length > 0;
    if (highDangerBattle) {
      const wardTarget = allies
        .filter((u) => {
          if (gridDistance(aiUnit, u) > 1 || (u.status.wardBarrierTurns ?? 0) > 0) return false;
          const isEndangered = team.endangeredById.has(u.id);
          const nearEnemy = enemies.some((e) => gridDistance(e, u) <= 4);
          return isEndangered || (nearEnemy && (isTankAllyUnit(u) || isFragileAllyRole(u)) && u.hp / Math.max(1, u.maxHp) < 0.8);
        })
        .sort((a, b) => {
          const ua = team.endangeredById.get(a.id)?.urgency ?? 0;
          const ub = team.endangeredById.get(b.id)?.urgency ?? 0;
          return ub - ua;
        })[0];

      if (wardTarget) {
        return {
          type: 'consumable',
          item: 'ward_scroll',
          targetId: wardTarget.id,
          tacticalReason:
            wardTarget.id === aiUnit.id
              ? 'Ativando Pergaminho de Barreira contra pressão inimiga'
              : `Protegendo ${wardTarget.name} com Pergaminho de Barreira`,
        };
      }
    }
  }

  // 6. Elemental Oil on self or adjacent physical striker when 2+ PA remain and strong elemental advantage exists
  if (oilCount > 0 && aiUnit.pa >= 2 && !hasGuaranteedKillNow && enemies.length > 0) {
    const nearToughEnemies = enemies.filter(
      (e) => (e.isBoss || e.hp >= 40) && gridDistance(aiUnit, e) <= 5,
    );
    if (nearToughEnemies.length > 0) {
      const oilCandidates = allies.filter(
        (u) =>
          gridDistance(aiUnit, u) <= 1 &&
          u.profession !== 'mage' &&
          u.profession !== 'acolyte' &&
          u.status.tempImbueTurns === 0 &&
          (u.id === aiUnit.id || (team.turnsUntilAct.get(u.id) ?? 99) <= 2),
      );
      if (oilCandidates.length > 0) {
        const target = oilCandidates.find((u) => u.id === aiUnit.id) ?? oilCandidates[0];
        const elems: ChoosableElement[] = ['Fogo', 'Água', 'Vento', 'Terra'];
        let bestElem: ChoosableElement = 'Fogo';
        let bestAvgMult = 0;
        for (const el of elems) {
          const avg =
            nearToughEnemies.reduce(
              (sum, e) => sum + evaluateElementMatchup(el, e, state.weather, target),
              0,
            ) / nearToughEnemies.length;
          if (avg > bestAvgMult) {
            bestAvgMult = avg;
            bestElem = el;
          }
        }
        const hasBoss = nearToughEnemies.some((e) => e.isBoss);
        if (bestAvgMult >= 1.25 || (hasBoss && bestAvgMult >= 1.0)) {
          return {
            type: 'consumable',
            item: 'elemental_oil',
            targetId: target.id,
            chosenElement: bestElem,
            tacticalReason:
              target.id === aiUnit.id
                ? `Aplicando Óleo Elemental (${bestElem}) para explorar fraqueza inimiga`
                : `Imbuindo arma de ${target.name} com Óleo Elemental (${bestElem})`,
          };
        }
      }
    }
  }

  return null;
}

function buildPersonaContext(
  state: GameState,
  aiUnit: CombatUnit,
  enemies: CombatUnit[],
  allies: CombatUnit[],
  inRunMode: boolean,
  persona?: AiPersonaId,
  explicitWardAlly: CombatUnit | null = null,
  leaderAlly: CombatUnit | null = null,
): PersonaTacticalContext {
  const otherAllies = allies.filter((a) => a.id !== aiUnit.id);
  const hasOtherAllies = otherAllies.length > 0;

  // Protected ally for Baluarte Protetor: explicit ward (if alive), otherwise most fragile ally
  const sortedFragile = [...otherAllies].sort(
    (a, b) => a.hp + a.physicalRd * 4 - (b.hp + b.physicalRd * 4),
  );
  const fragileAlly =
    explicitWardAlly && otherAllies.some((a) => a.id === explicitWardAlly.id)
      ? explicitWardAlly
      : sortedFragile[0] ?? null;

  // Real threat detection: enemy can genuinely strike or pressure the protected/fragile ally next turn
  // (excludes distant fleeing/critical-HP lone enemies so Baluarte switches to Vanguard Pursuit!)
  const threatsToFragile = new Set<string>();
  const topFragile =
    explicitWardAlly && fragileAlly?.id === explicitWardAlly.id
      ? [explicitWardAlly]
      : sortedFragile.slice(0, 2);
  const threatDistCap = explicitWardAlly ? 7 : 6;
  for (const e of enemies) {
    const enemyHpRatio = e.hp / Math.max(1, e.maxHp);
    const enemyReach = Math.max(3, getEffectiveSpeed(e) + Math.max(1, e.weaponRange));
    const isIncapacitated =
      e.status.stunnedTurns > 0 ||
      (e.status.asleepTurns ?? 0) > 0 ||
      e.status.paralyzedTurns > 0 ||
      e.status.petrifiedTurns > 0 ||
      e.aiProfile === 'static_incubator';
    for (const fa of topFragile) {
      const dist = gridDistance(e, fa);
      const isFleeingFar = enemyHpRatio <= 0.15 && dist > Math.max(2, e.weaponRange + 1);
      if (!isIncapacitated && !isFleeingFar && dist <= Math.min(threatDistCap, enemyReach + (explicitWardAlly ? 1 : 0))) {
        threatsToFragile.add(e.id);
        break;
      }
    }
  }
  const hasActiveThreatToFragile = fragileAlly !== null && threatsToFragile.size > 0;

  // Focus target for Seguidor: leader's last attacked living enemy, or closest enemy to leader
  let leaderFocusTarget: CombatUnit | null = null;
  if (leaderAlly && enemies.length > 0) {
    if (leaderAlly.lastAttackedEnemyId) {
      leaderFocusTarget =
        enemies.find((e) => e.id === leaderAlly.lastAttackedEnemyId) ?? null;
    }
    if (!leaderFocusTarget) {
      leaderFocusTarget = [...enemies].sort((a, b) => {
        const dDiff = gridDistance(leaderAlly, a) - gridDistance(leaderAlly, b);
        if (dDiff !== 0) return dDiff;
        return a.hp - b.hp;
      })[0];
    }
  }

  // Primary elite / boss target for Caçador de Elites
  const eliteTarget =
    enemies.length > 0
      ? [...enemies].sort((a, b) => {
          const bossDiff = (b.isBoss ? 1 : 0) - (a.isBoss ? 1 : 0);
          if (bossDiff !== 0) return bossDiff;
          const maxHpDiff = b.maxHp - a.maxHp;
          if (maxHpDiff !== 0) return maxHpDiff;
          return b.hp - a.hp;
        })[0]
      : null;

  // Majority cluster & geometric centroid of living teammates for Support personas
  let majorityAllies: CombatUnit[] = otherAllies.length > 0 ? otherAllies : allies;
  if (otherAllies.length >= 2) {
    let bestCluster: CombatUnit[] = [];
    let bestClusterEnemyDist = Infinity;
    for (const anchor of otherAllies) {
      const cluster = otherAllies.filter((other) => gridDistance(anchor, other) <= 4);
      const avgEnemyDist =
        enemies.length > 0
          ? cluster.reduce(
              (sum, member) =>
                sum + enemies.reduce((m, e) => Math.min(m, gridDistance(member, e)), Infinity),
              0,
            ) / Math.max(1, cluster.length)
          : 0;
      if (
        cluster.length > bestCluster.length ||
        (cluster.length === bestCluster.length && avgEnemyDist < bestClusterEnemyDist)
      ) {
        bestCluster = cluster;
        bestClusterEnemyDist = avgEnemyDist;
      }
    }
    if (bestCluster.length > 0) {
      majorityAllies = bestCluster;
    }
  }
  let allyCentroid: { x: number; z: number } | null = null;
  if (majorityAllies.length > 0) {
    const sumX = majorityAllies.reduce((s, a) => s + a.x, 0);
    const sumZ = majorityAllies.reduce((s, a) => s + a.z, 0);
    allyCentroid = {
      x: sumX / majorityAllies.length,
      z: sumZ / majorityAllies.length,
    };
  }

  // Frontline allies (melee / shield / closest to enemies) for Apoiador Combatente & Flanqueador
  const frontlineAllies = [...otherAllies]
    .sort((a, b) => {
      const aFront =
        (a.hasShield || a.profession === 'swordsman' || a.profession === 'taekwon' ? -2 : 0) +
        enemies.reduce((m, e) => Math.min(m, gridDistance(a, e)), 10);
      const bFront =
        (b.hasShield || b.profession === 'swordsman' || b.profession === 'taekwon' ? -2 : 0) +
        enemies.reduce((m, e) => Math.min(m, gridDistance(b, e)), 10);
      return aFront - bFront;
    })
    .slice(0, 2);

  // Densest enemy cluster for Bombardeiro de Área & Assaltante Ousado
  let denseClusterCenter: { x: number; z: number; count: number } | null = null;
  for (const e of enemies) {
    const nearby = enemies.filter((other) => chebyshevDistance(e, other) <= 1);
    if (nearby.length >= 2 && (!denseClusterCenter || nearby.length > denseClusterCenter.count)) {
      denseClusterCenter = { x: e.x, z: e.z, count: nearby.length };
    }
  }

  const hasUrgentHealAlly = allies.some((a) => a.hp / Math.max(1, a.maxHp) < 0.5);
  const hasCriticalAlly = allies.some((a) => a.hp / Math.max(1, a.maxHp) < 0.35);
  const urgentHealCutoff = persona === 'combat_supporter' ? 0.35 : 0.65;
  const woundedAllies = allies
    .filter((a) => a.hp / Math.max(1, a.maxHp) < urgentHealCutoff)
    .sort((a, b) => a.hp / Math.max(1, a.maxHp) - b.hp / Math.max(1, b.maxHp));
  const urgentHealTarget = woundedAllies[0] ?? null;

  const hasIncapacitatedAlly = allies.some((a) => unitHasIncapacitatingDebuff(a));
  const adjacentEnemyCount = enemies.filter((e) => gridDistance(aiUnit, e) <= 1).length;
  const allAlliesHealthy = allies.every(
    (a) => a.hp / Math.max(1, a.maxHp) >= 0.75 && !unitHasIncapacitatingDebuff(a),
  );
  const allEnemiesWeakened =
    enemies.length > 0 && enemies.every((e) => e.hp / Math.max(1, e.maxHp) <= 0.35);
  // True cleanup only when enemies are nearly defeated (never merely because enemies are far away at turn 1)
  const isCleanupPhase =
    allAlliesHealthy && (enemies.length <= 1 || allEnemiesWeakened);

  const team = buildTeamTacticalContext(state, aiUnit, enemies, allies, inRunMode);

  return {
    persona,
    fragileAlly,
    threatsToFragile,
    hasActiveThreatToFragile,
    eliteTarget,
    allyCentroid,
    majorityAllies,
    frontlineAllies,
    denseClusterCenter,
    hasUrgentHealAlly,
    hasCriticalAlly,
    urgentHealTarget,
    hasIncapacitatedAlly,
    adjacentEnemyCount,
    allAlliesHealthy,
    isCleanupPhase,
    hasOtherAllies,
    explicitWardAlly,
    leaderAlly,
    leaderFocusTarget,
    team,
  };
}

export function decideNextAiStep(
  state: GameState,
  aiUnit: CombatUnit,
  options?: SkillExecutionOptions,
  rawPersona?: AiPersonaId,
  squadPersonaCtx?: AiSquadPersonaContext,
): AiStep {
  if (aiUnit.aiProfile === 'static_incubator') {
    return { type: 'end_turn' };
  }
  if (aiUnit.pa <= 0 && getAvailableMoveTiles(aiUnit) <= 0) {
    return { type: 'end_turn' };
  }

  const inRunMode = Boolean(options?.inRunMode);

  // Hero-specific posture & reload management
  if (!aiUnit.isMonster) {
    if (aiUnit.status.hiddenTurns > 0) {
      return { type: 'end_turn' };
    }
    if (aiUnit.status.prone) {
      const standUp = getUnitSkillById(aiUnit, 'maneuver_stand_up', inRunMode);
      if (standUp && getSkillPreview(state, aiUnit, standUp, aiUnit.x, aiUnit.z, options).valid) {
        return { type: 'skill', skillId: standUp.id, tx: aiUnit.x, tz: aiUnit.z };
      }
    }
    if (aiUnit.needsReload) {
      const reloadPa = getUnitSkillById(aiUnit, 'maneuver_reload_pa', inRunMode);
      if (reloadPa && getSkillPreview(state, aiUnit, reloadPa, aiUnit.x, aiUnit.z, options).valid) {
        return { type: 'skill', skillId: reloadPa.id, tx: aiUnit.x, tz: aiUnit.z };
      }
    }
  }

  const rawEnemies = state.units.filter(
    (u) => u.alive && u.team !== aiUnit.team && !u.untargetable,
  );
  const allEnemies = rawEnemies.filter((u) => u.status.hiddenTurns === 0);
  const hiddenEnemies = rawEnemies.filter((u) => u.status.hiddenTurns > 0);
  const allies = state.units.filter(
    (u) => u.alive && u.team === aiUnit.team && !(u.isEscortNpc && u.untargetable),
  );

  // Resolve effective persona, explicit Baluarte ward, and Seguidor leader (with KO fallbacks)
  const rawTargetAllyId = squadPersonaCtx?.unitAutoPersonaTargets?.[aiUnit.id];
  let persona: AiPersonaId | undefined = rawPersona;
  let explicitWardAlly: CombatUnit | null = null;
  let leaderAlly: CombatUnit | null = null;

  if (rawPersona === 'ally_follower') {
    leaderAlly = rawTargetAllyId
      ? allies.find((a) => a.id === rawTargetAllyId && a.id !== aiUnit.id) ?? null
      : null;
    if (leaderAlly) {
      const resolved = resolveFollowerEffectivePersona(leaderAlly, allies, squadPersonaCtx);
      persona = resolved.effectivePersona;
      if (resolved.effectivePersona === 'protective_bulwark' && resolved.inheritedWardAllyId) {
        explicitWardAlly =
          allies.find((a) => a.id === resolved.inheritedWardAllyId && a.id !== aiUnit.id) ?? null;
      }
    } else {
      // Leader defeated (KO) or unavailable -> fallback to follower's own class suggested persona
      persona = getDefaultPersonaForUnit(aiUnit);
    }
  } else if (rawPersona === 'protective_bulwark') {
    explicitWardAlly = rawTargetAllyId
      ? allies.find((a) => a.id === rawTargetAllyId && a.id !== aiUnit.id) ?? null
      : null;
  }

  const skills = getUnitSkillsForCombatUnit(aiUnit, inRunMode);

  // Respect Provocação (Taunt) strictly: when provoked, unit can ONLY attack or advance toward taunter
  const taunter = getActiveTaunter(state, aiUnit);

  // Rescue Alert System: garrison enemies hold their posts passively until players cross into the enemy half
  // of the terrain (or attack a guard / liberate the captive).
  if (
    aiUnit.team === 'red' &&
    state.contractRuntime?.kind === 'rescue' &&
    !state.contractRuntime.rescueAlarmTriggered &&
    !taunter
  ) {
    return { type: 'end_turn' };
  }

  // If hidden enemies exist nearby and NOT provoked, try reveal skill
  if (!taunter && hiddenEnemies.length > 0) {
    const revealSkill = skills.find(
      (s) =>
        (s.revealsHiddenRadius ?? 0) > 0 &&
        canAiAffordSkillGold(s, options) &&
        getSkillPreview(state, aiUnit, s, aiUnit.x, aiUnit.z, options).valid &&
        hiddenEnemies.some(
          (he) => gridDistance(aiUnit, he) <= (s.revealsHiddenRadius ?? 0),
        ),
    );
    if (revealSkill) {
      return { type: 'skill', skillId: revealSkill.id, tx: aiUnit.x, tz: aiUnit.z };
    }
  }

  const availMove = getAvailableMoveTiles(aiUnit);
  const hpRatio = aiUnit.hp / Math.max(1, aiUnit.maxHp);

  let rescueOverrideEnemies: CombatUnit[] | null = null;
  let rescueLockNoFlee = false;

  // RESCUED SCOUT AUTO-AI: moves exactly 5 tiles per turn via BFS straight to the Safe Zone
  if (
    aiUnit.isEscortNpc &&
    aiUnit.npcRescued &&
    state.contractRuntime?.kind === 'rescue'
  ) {
    const safeTiles = state.contractRuntime.safeZoneTiles ?? [];
    const freeSafeTiles = safeTiles.filter(
      (t) => !state.units.some((u) => u.alive && u.id !== aiUnit.id && u.x === t.x && u.z === t.z),
    );
    const targets = freeSafeTiles.length > 0 ? freeSafeTiles : safeTiles;
    if (targets.length > 0 && availMove > 0) {
      const stepHome = findBestMoveTowardTargets(state, aiUnit, targets, availMove, true);
      if (stepHome) {
        return { type: 'move', x: stepHome.x, z: stepHome.z };
      }
    }
    return { type: 'end_turn' };
  }

  // RED RESCUE INTERCEPT AI: once the captive is liberated, monsters ALWAYS move toward and focus on the captive,
  // EXCEPT if a living player hero stands in the area between the captive and the monster (or provokes the monster).
  if (
    aiUnit.team === 'red' &&
    state.contractRuntime?.kind === 'rescue' &&
    !taunter
  ) {
    const rescuedCaptive = state.units.find(
      (u) => u.alive && u.isEscortNpc && u.npcRescued && !u.npcEscaped,
    );
    if (rescuedCaptive) {
      rescueLockNoFlee = true;
      const livingBlueHeroes = allEnemies.filter((e) => !e.isEscortNpc);
      const isHeroBetweenCaptiveAndMonster = (hero: CombatUnit): boolean => {
        const gMC = gridDistance(aiUnit, rescuedCaptive);
        const gMH = gridDistance(aiUnit, hero);
        const gHC = gridDistance(hero, rescuedCaptive);
        // When already right next to the captive (<= 2 tiles), any nearby screening hero intercepts
        if (gMC <= 2) {
          return gMH <= 2 && gHC <= 2;
        }
        const mCenter = getUnitCenterCoord(aiUnit);
        const cCenter = getUnitCenterCoord(rescuedCaptive);
        const hCenter = getUnitCenterCoord(hero);
        const vx = cCenter.x - mCenter.x;
        const vz = cCenter.z - mCenter.z;
        const lenSq = vx * vx + vz * vz;
        if (lenSq <= 0.001) return gMH <= 2;
        const t = ((hCenter.x - mCenter.x) * vx + (hCenter.z - mCenter.z) * vz) / lenSq;
        if (t < -0.05 || t > 1.05) return false;
        const projX = mCenter.x + t * vx;
        const projZ = mCenter.z + t * vz;
        const perpDist = Math.hypot(hCenter.x - projX, hCenter.z - projZ);
        return perpDist <= 2.2 || gMH + gHC <= gMC + 2;
      };

      const interceptingHeroes = livingBlueHeroes.filter(isHeroBetweenCaptiveAndMonster);
      if (interceptingHeroes.length > 0) {
        // A player stepped into the area between the monster and the captive -> focus on intercepting hero(es)
        rescueOverrideEnemies = interceptingHeroes;
      } else if (!rescuedCaptive.untargetable) {
        // No player between the monster and the captive -> focus movement AND attacks strictly on the liberated captive!
        rescueOverrideEnemies = [rescuedCaptive];
      } else {
        // Fallback if captive were untargetable: rush straight to the captive and hold
        const safeTiles = state.contractRuntime.safeZoneTiles ?? [];
        const mapW = state.mapWidth ?? state.grid[0]?.length ?? state.mapSize;
        const mapH = state.mapHeight ?? state.grid.length ?? state.mapSize;
        const adjDirs: [number, number][] = [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ];
        const freeAdj: GridCoord[] = [];
        for (const [dx, dz] of adjDirs) {
          const ax = rescuedCaptive.x + dx;
          const az = rescuedCaptive.z + dz;
          if (ax < 0 || az < 0 || ax >= mapW || az >= mapH) continue;
          const tile = state.grid[az]?.[ax];
          if (!tile || !(aiUnit.canFly ? isTileFlyableOver(tile) : isTilePassable(tile))) continue;
          const occupied = state.units.some(
            (u) => u.alive && u.id !== aiUnit.id && unitOccupiesTile(u, ax, az),
          );
          if (!occupied) freeAdj.push({ x: ax, z: az });
        }
        if (safeTiles.length > 0) {
          freeAdj.sort((a, b) => {
            const da = safeTiles.reduce((m, s) => Math.min(m, gridDistance(a, s)), Infinity);
            const db = safeTiles.reduce((m, s) => Math.min(m, gridDistance(b, s)), Infinity);
            return da - db;
          });
        }
        const chaseTargets =
          freeAdj.length > 0 ? freeAdj : [{ x: rescuedCaptive.x, z: rescuedCaptive.z }];
        if (gridDistance(aiUnit, rescuedCaptive) > 1 && availMove > 0) {
          const stepToCaptive = findBestMoveTowardTargets(
            state,
            aiUnit,
            chaseTargets,
            availMove,
            true,
          );
          if (stepToCaptive) {
            return { type: 'move', x: stepToCaptive.x, z: stepToCaptive.z };
          }
        }
        return { type: 'end_turn' };
      }
    }
  }

  // BLUE RESCUE AUTO-AI:
  // Phase A (captive not yet rescued): stay strictly focused on reaching & liberating the captive —
  // never wander away to chase fleeing monsters!
  // Phase B (captive rescued): escort & screen between the captive and chasing monsters toward the Safe Zone.
  if (
    aiUnit.team === 'blue' &&
    !aiUnit.isMonster &&
    !aiUnit.isEscortNpc &&
    !taunter &&
    state.contractRuntime?.kind === 'rescue'
  ) {
    const captive = state.units.find((u) => u.alive && u.isEscortNpc && !u.npcEscaped);
    if (captive && !captive.npcRescued) {
      // 1. Respect critical low-HP potion survival
      const rescuePotionThreshold =
        persona === 'prudent_sentinel' || persona === 'pure_medic' || persona === 'flank_predator'
          ? 0.45
          : AI_LOW_HP_POTION_THRESHOLD;
      const rescueHasPotion = inRunMode
        ? (options?.availablePotions ?? 0) > 0
        : (aiUnit.potionsLeft ?? 0) > 0;
      if (
        hpRatio <= rescuePotionThreshold &&
        rescueHasPotion &&
        aiUnit.pa >= 1 &&
        !aiUnit.usedConsumableThisTurn &&
        aiUnit.hp < aiUnit.maxHp
      ) {
        return { type: 'consumable', item: 'potion', targetId: aiUnit.id };
      }

      // 2. Build free passable tiles adjacent to the captive
      const mapW = state.mapWidth ?? state.grid[0]?.length ?? state.mapSize;
      const mapH = state.mapHeight ?? state.grid.length ?? state.mapSize;
      const adjDirs: [number, number][] = [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ];
      const captiveAdjTargets: GridCoord[] = [];
      for (const [dx, dz] of adjDirs) {
        const ax = captive.x + dx;
        const az = captive.z + dz;
        if (ax < 0 || az < 0 || ax >= mapW || az >= mapH) continue;
        const tile = state.grid[az]?.[ax];
        if (!tile || !(aiUnit.canFly ? isTileFlyableOver(tile) : isTilePassable(tile))) continue;
        const occupied = state.units.some(
          (u) => u.alive && u.id !== aiUnit.id && unitOccupiesTile(u, ax, az),
        );
        if (!occupied) captiveAdjTargets.push({ x: ax, z: az });
      }
      const rescueTargets =
        captiveAdjTargets.length > 0 ? captiveAdjTargets : [{ x: captive.x, z: captive.z }];

      // 3. Immediate liberation: if already adjacent with >= 1 PA, spend 1 PA to liberate the captive!
      if (gridDistance(aiUnit, captive) <= 1 && aiUnit.pa >= 1) {
        return { type: 'liberate_captive' };
      }
      // Otherwise if hero can step adjacent to captive right now (or via Sprint this turn), do it immediately!
      if (gridDistance(aiUnit, captive) > 1) {
        if (availMove > 0) {
          const reachable = computeReachableTiles(
            state.grid,
            state.mapSize,
            state.units,
            aiUnit,
            availMove,
            state.weather,
          );
          let liberateTile: GridCoord | null = null;
          let bestCost = Infinity;
          for (const [key, entry] of reachable.entries()) {
            const [rx, rz] = key.split(',').map(Number);
            if (rx === aiUnit.x && rz === aiUnit.z) continue;
            if (gridDistance({ x: rx, z: rz }, captive) <= 1 && entry.cost < bestCost) {
              bestCost = entry.cost;
              liberateTile = { x: rx, z: rz };
            }
          }
          if (liberateTile) {
            return { type: 'move', x: liberateTile.x, z: liberateTile.z };
          }
        }
      }

      // 4. Filter combat actions strictly to relevant threats (in range / near path to captive) without walking away
      const myDistToCaptive = gridDistance(aiUnit, captive);
      const activePoolRescue = filterOutPassiveEnemiesWhileActiveExist(
        state,
        aiUnit,
        allEnemies,
        allies,
        inRunMode,
      );
      const relevantEnemies = activePoolRescue.filter(
        (e) =>
          gridDistance(aiUnit, e) <= 2 ||
          gridDistance(e, captive) <= myDistToCaptive + 3,
      );
      const rescueCombatPool = relevantEnemies.length > 0 ? relevantEnemies : activePoolRescue;
      const pCtxRescue = buildPersonaContext(
        state,
        aiUnit,
        rescueCombatPool,
        allies,
        inRunMode,
        persona,
      );
      const immediateRescueAct =
        aiUnit.pa >= 1
          ? findBestAction(
              state,
              aiUnit,
              rescueCombatPool,
              allies,
              skills,
              options,
              pCtxRescue,
            )
          : null;

      // Execute heals/buffs or attacks against enemies already in range from current position
      if (immediateRescueAct) {
        return immediateRescueAct.step;
      }

      // 5. Move steadily toward the captive (NEVER walk away to chase a fleeing enemy!)
      if (availMove > 0 && gridDistance(aiUnit, captive) > 1) {
        const stepCaptive = findBestMoveTowardTargets(
          state,
          aiUnit,
          rescueTargets,
          availMove,
          true,
        );
        if (stepCaptive) {
          return { type: 'move', x: stepCaptive.x, z: stepCaptive.z };
        }
      }

      return { type: 'end_turn' };
    }

    // Phase B: Captive IS already rescued -> escort/screen around the captive toward Safe Zone
    // (ignore fleeing monsters that ran far away from both the captive and this hero)
    if (captive && captive.npcRescued) {
      const threateningEnemies = allEnemies.filter(
        (e) => gridDistance(e, captive) <= 7 || gridDistance(aiUnit, e) <= 3,
      );
      if (threateningEnemies.length > 0) {
        rescueOverrideEnemies = threateningEnemies;
      } else {
        const safeTiles = state.contractRuntime.safeZoneTiles ?? [];
        const escortTargets = [
          { x: captive.x, z: captive.z },
          ...safeTiles,
        ];
        if (availMove > 0 && gridDistance(aiUnit, captive) > 2) {
          const stepEscort = findBestMoveTowardTargets(
            state,
            aiUnit,
            escortTargets,
            availMove,
            true,
          );
          if (stepEscort) {
            return { type: 'move', x: stepEscort.x, z: stepEscort.z };
          }
        }
        if (aiUnit.pa >= 1) {
          const escortPool = filterOutPassiveEnemiesWhileActiveExist(
            state,
            aiUnit,
            allEnemies,
            allies,
            inRunMode,
          );
          const pCtxEscort = buildPersonaContext(state, aiUnit, escortPool, allies, inRunMode, persona);
          const supportAct = findBestAction(
            state,
            aiUnit,
            escortPool,
            allies,
            skills,
            options,
            pCtxEscort,
          );
          if (supportAct) return supportAct.step;
        }
        return { type: 'end_turn' };
      }
    }
  }

  // BLUE EXTRACTION AUTO-AI (runs even if all enemies are defeated or out of sight!):
  // 1. Heroes carrying cargo ALWAYS prioritize returning to Safe Zone tiles to deliver it (even the last item!).
  // 2. Once all cargo is collected & delivered (none intact, none carried, >= 1 extracted), regroup at Safe Zone & auto-retreat!
  // 3. Heroes with free backpack space actively pursue remaining intact cargo packages.
  if (
    aiUnit.team === 'blue' &&
    !aiUnit.isMonster &&
    !aiUnit.isEscortNpc &&
    !taunter &&
    state.contractRuntime?.kind === 'extraction' &&
    state.contractRuntime.cargoNodes
  ) {
    const cr = state.contractRuntime;
    const safeTiles = cr.safeZoneTiles ?? [];
    const intactCargo = (cr.cargoNodes ?? []).filter((n) => !n.collected && !n.destroyed);
    const livingHeroes = state.units.filter(
      (u) => u.alive && u.team === 'blue' && !u.isEscortNpc,
    );
    const anyCarrying = livingHeroes.some((u) => (u.cargoCarriedCount ?? 0) > 0);
    const carryingNow = (aiUnit.cargoCarriedCount ?? 0) > 0;

    const minDistToSafe = (u: GridCoord): number =>
      safeTiles.length > 0
        ? safeTiles.reduce((m, t) => Math.min(m, gridDistance(u, t)), Infinity)
        : 0;

    const freeSafeTiles = safeTiles.filter(
      (t) => !state.units.some((u) => u.alive && u.id !== aiUnit.id && u.x === t.x && u.z === t.z),
    );
    const preferredSafeTargets = freeSafeTiles.length > 0 ? freeSafeTiles : safeTiles;

    // 1. Carrying cargo -> return directly to Safe Zone to bank it!
    if (carryingNow && safeTiles.length > 0) {
      if (availMove > 0) {
        const stepHome = findBestMoveTowardTargets(
          state,
          aiUnit,
          preferredSafeTargets,
          availMove,
          true,
        );
        if (stepHome) {
          return { type: 'move', x: stepHome.x, z: stepHome.z };
        }
      }
      // Edge case: all Safe Zone tiles occupied by teammates & no intact cargo left & squad grouped at Safe Zone
      const allSafeNow = livingHeroes.every((h) => minDistToSafe(h) <= 2);
      if (intactCargo.length === 0 && freeSafeTiles.length === 0 && allSafeNow && cr.canRetreat) {
        return { type: 'retreat_contract' };
      }
      // If cannot move closer right now, allow attacking an enemy in range, but NEVER wander away!
      if (allEnemies.length > 0) {
        const extractPool = filterOutPassiveEnemiesWhileActiveExist(
          state,
          aiUnit,
          allEnemies,
          allies,
          inRunMode,
        );
        const pCtxExtract = buildPersonaContext(state, aiUnit, extractPool, allies, inRunMode, persona);
        const defensiveAct = findBestAction(
          state,
          aiUnit,
          extractPool,
          allies,
          skills,
          options,
          pCtxExtract,
        );
        if (defensiveAct) return defensiveAct.step;
      }
      return { type: 'end_turn' };
    }

    // 2. All cargo collected & delivered -> regroup to Safe Zone and auto-retreat once everyone is safe!
    if (
      intactCargo.length === 0 &&
      !anyCarrying &&
      (cr.cargoExtracted ?? 0) > 0 &&
      cr.canRetreat
    ) {
      const allHeroesSafe = livingHeroes.every((h) => minDistToSafe(h) <= 2);
      if (allHeroesSafe) {
        return { type: 'retreat_contract' };
      }
      const myDistSafe = minDistToSafe(aiUnit);
      if (myDistSafe > 1 && safeTiles.length > 0) {
        if (availMove > 0) {
          const stepHome = findBestMoveTowardTargets(
            state,
            aiUnit,
            preferredSafeTargets,
            availMove,
            true,
          );
          if (stepHome) {
            return { type: 'move', x: stepHome.x, z: stepHome.z };
          }
        }
      }
      // Already at Safe Zone waiting for teammates: attack enemies in range without leaving Safe Zone
      if (allEnemies.length > 0) {
        const safePool = filterOutPassiveEnemiesWhileActiveExist(
          state,
          aiUnit,
          allEnemies,
          allies,
          inRunMode,
        );
        const pCtxSafe = buildPersonaContext(state, aiUnit, safePool, allies, inRunMode, persona);
        const guardAct = findBestAction(
          state,
          aiUnit,
          safePool,
          allies,
          skills,
          options,
          pCtxSafe,
        );
        if (guardAct) return guardAct.step;
      }
      return { type: 'end_turn' };
    }

    // 3. Intact cargo still on ground and hero has backpack capacity -> pursue nearest cargo!
    if (intactCargo.length > 0 && !carryingNow) {
      const bpUsage = getHeroBackpackUsage(aiUnit.backpack, [], aiUnit.attributes.FOR);
      const canCarryComfortably = bpUsage.freeSlots >= EXTRACTION_CARGO_SLOTS;
      if (canCarryComfortably) {
        const cargoCoords = intactCargo.map((n) => ({ x: n.x, z: n.z }));
        const nearestEnemyDistNow = allEnemies.reduce(
          (m, e) => Math.min(m, gridDistance(aiUnit, e)),
          Infinity,
        );
        if (availMove > 0) {
          // If we can directly step onto a cargo package right now, or no enemy is adjacent, advance to cargo
          const directCargo = cargoCoords.find((c) => {
            const reach = computeReachableTiles(
              state.grid,
              state.mapSize,
              state.units,
              aiUnit,
              availMove,
              state.weather,
            );
            return reach.has(`${c.x},${c.z}`);
          });
          if (directCargo) {
            return { type: 'move', x: directCargo.x, z: directCargo.z };
          }
          if (nearestEnemyDistNow > 1) {
            const stepCargo = findBestMoveTowardTargets(
              state,
              aiUnit,
              cargoCoords,
              availMove,
              true,
            );
            if (stepCargo) {
              return { type: 'move', x: stepCargo.x, z: stepCargo.z };
            }
          }
        }
      }
    }
  }

  // BLUE SABOTAGE AUTO-AI (runs even if all enemies are defeated or out of sight!):
  // Prioritize approaching, sprinting toward, and destroying intact Sabotage cores instead of chasing distant enemies.
  if (
    aiUnit.team === 'blue' &&
    !aiUnit.isMonster &&
    !aiUnit.isEscortNpc &&
    !taunter &&
    state.contractRuntime?.kind === 'sabotage' &&
    state.contractRuntime.sabotageTargets
  ) {
    const cr = state.contractRuntime;
    const intactTargets = (cr.sabotageTargets ?? []).filter((t) => !t.destroyed && t.hp > 0);
    if (intactTargets.length > 0) {
      const intactKeySet = new Set(intactTargets.map((t) => `${t.x},${t.z}`));
      const standingOnCore = intactKeySet.has(`${aiUnit.x},${aiUnit.z}`);

      // 0. If somehow standing directly ON an intact core tile, step off so it can be attacked
      if (standingOnCore && availMove > 0) {
        const reach = computeReachableTiles(
          state.grid,
          state.mapSize,
          state.units,
          aiUnit,
          availMove,
          state.weather,
        );
        let stepOff: GridCoord | null = null;
        let bestCost = Infinity;
        for (const [key, entry] of reach.entries()) {
          if (intactKeySet.has(key)) continue;
          const [rx, rz] = key.split(',').map(Number);
          if (rx === aiUnit.x && rz === aiUnit.z) continue;
          if (entry.cost < bestCost) {
            bestCost = entry.cost;
            stepOff = { x: rx, z: rz };
          }
        }
        if (stepOff) {
          return { type: 'move', x: stepOff.x, z: stepOff.z };
        }
      }

      // 1. Respect critical low-HP potion survival before advancing
      const sabPotionThreshold =
        persona === 'prudent_sentinel' || persona === 'pure_medic' || persona === 'flank_predator'
          ? 0.45
          : AI_LOW_HP_POTION_THRESHOLD;
      const sabHasPotion = inRunMode
        ? (options?.availablePotions ?? 0) > 0
        : (aiUnit.potionsLeft ?? 0) > 0;
      if (
        hpRatio <= sabPotionThreshold &&
        sabHasPotion &&
        aiUnit.pa >= 1 &&
        !aiUnit.usedConsumableThisTurn &&
        aiUnit.hp < aiUnit.maxHp
      ) {
        return { type: 'consumable', item: 'potion' };
      }

      // 2. Keep emergency ally healing functional for medics before hitting cores
      const urgentHealNeeded =
        (persona === 'pure_medic' || persona === 'combat_supporter') &&
        allies.some((a) => a.hp / Math.max(1, a.maxHp) <= 0.55);
      let skipSabotageForUrgentHeal = false;
      if (urgentHealNeeded && aiUnit.pa >= 1) {
        const injuredAlly = [...allies]
          .filter((a) => a.hp / Math.max(1, a.maxHp) <= 0.55)
          .sort((a, b) => a.hp / Math.max(1, a.maxHp) - b.hp / Math.max(1, b.maxHp))[0];
        if (injuredAlly) {
          for (const s of skills) {
            if (!s.healBase || !canAiAffordSkillGold(s, options)) continue;
            if (
              s.targetType === 'ally' ||
              s.targetType === 'self_or_ally' ||
              s.targetType === 'enemy_or_ally' ||
              s.targetType === 'area_3x3_ally'
            ) {
              if (getSkillPreview(state, aiUnit, s, injuredAlly.x, injuredAlly.z, options).valid) {
                return { type: 'skill', skillId: s.id, tx: injuredAlly.x, tz: injuredAlly.z };
              }
            }
          }
          if (allEnemies.length > 0) {
            skipSabotageForUrgentHeal = true;
          }
        }
      }

      const isRangedNow = isUnitPrimarilyRanged(aiUnit, inRunMode);
      const urgentStructMonsters = findUrgentSabotagePathMonsters(
        aiUnit,
        intactTargets,
        allEnemies,
        allies,
        isRangedNow,
      );
      const hasAdjacentOrAttackableUrgentMonster = urgentStructMonsters.some(
        (m) =>
          gridDistance(aiUnit, m) <= 1 ||
          (aiUnit.pa >= 1 &&
            skills.some(
              (s) =>
                Boolean(s.damageKind) &&
                s.id !== 'merchant_mammonite' &&
                (s.targetType === 'enemy' ||
                  s.targetType === 'enemy_or_barrel' ||
                  s.targetType === 'cleave_2') &&
                canAiAffordSkillGold(s, options) &&
                getSkillPreview(state, aiUnit, s, m.x, m.z, options).valid,
            )),
      );

      if (!skipSabotageForUrgentHeal && !hasAdjacentOrAttackableUrgentMonster) {
        // 3. If an intact core is in valid attack range right now, attack it immediately!
        const sabotageAttackNow = findBestSabotageAttack(
          state,
          aiUnit,
          intactTargets,
          skills,
          options,
        );
        if (sabotageAttackNow) {
          return sabotageAttackNow.step;
        }

        // 4. If an enemy is standing directly ON top of an intact core, attack that enemy to clear the core
        const enemyOnCore = allEnemies.find((e) =>
          intactTargets.some((t) => t.x === e.x && t.z === e.z),
        );
        if (enemyOnCore && aiUnit.pa >= 1) {
          for (const s of skills) {
            if (!s.damageKind || s.id === 'merchant_mammonite') continue;
            if (
              s.targetType !== 'enemy' &&
              s.targetType !== 'enemy_or_barrel' &&
              s.targetType !== 'cleave_2'
            ) {
              continue;
            }
            if (!canAiAffordSkillGold(s, options)) continue;
            if (getSkillPreview(state, aiUnit, s, enemyOnCore.x, enemyOnCore.z, options).valid) {
              return { type: 'skill', skillId: s.id, tx: enemyOnCore.x, tz: enemyOnCore.z };
            }
          }
        }

        const nearestTargetDist = intactTargets.reduce(
          (m, t) => Math.min(m, gridDistance(aiUnit, t)),
          Infinity,
        );
        const nearestEnemyDist = allEnemies.reduce(
          (m, e) => Math.min(m, gridDistance(aiUnit, e)),
          Infinity,
        );
        const roundsLeft = (cr.maxRounds ?? 7) - state.round;

        const alreadyInCoreWeaponRange = intactTargets.some(
          (t) =>
            !state.units.some((u) => u.alive && u.x === t.x && u.z === t.z) &&
            gridDistance(aiUnit, t) <= Math.max(1, aiUnit.weaponRange) &&
            evaluateLineOfSightAndCover(
              state.grid,
              state.mapSize,
              state.units,
              aiUnit.x,
              aiUnit.z,
              t.x,
              t.z,
            ).hasLoS,
        );

        // If already in weapon range of a core and out of PA, hold position on the core instead of wandering off toward distant enemies
        if (alreadyInCoreWeaponRange && aiUnit.pa === 0 && nearestEnemyDist > 1) {
          return { type: 'end_turn' };
        }

        const hasImmediateCloserEnemyAttack = allEnemies.some((e) => {
          if (gridDistance(aiUnit, e) >= nearestTargetDist) return false;
          return skills.some(
            (s) =>
              Boolean(s.damageKind) &&
              s.id !== 'merchant_mammonite' &&
              (s.targetType === 'enemy' ||
                s.targetType === 'enemy_or_barrel' ||
                s.targetType === 'cleave_2') &&
              canAiAffordSkillGold(s, options) &&
              getSkillPreview(state, aiUnit, s, e.x, e.z, options).valid,
          );
        });

        // 5. Move into range of an intact core (or advance via BFS toward the nearest core)
        if (availMove > 0 && !alreadyInCoreWeaponRange) {
          const sabotageMove = findBestSabotageApproachMove(
            state,
            aiUnit,
            intactTargets,
            skills,
            availMove,
            allEnemies,
            options,
          );
          if (
            sabotageMove &&
            (sabotageMove.canAttackThisTurn ||
              allEnemies.length === 0 ||
              roundsLeft <= 2 ||
              !hasImmediateCloserEnemyAttack ||
              aiUnit.pa === 0)
          ) {
            return { type: 'move', x: sabotageMove.coord.x, z: sabotageMove.coord.z };
          }
        }
      }
    }
  }

  if (allEnemies.length === 0 && (!rescueOverrideEnemies || rescueOverrideEnemies.length === 0)) {
    return { type: 'end_turn' };
  }

  const isRanged = isUnitPrimarilyRanged(aiUnit, inRunMode);

  // Sabotage focus policy: Eggs/Pupas are the objective, but monsters adjacent, in the corridor
  // toward the target, or threatening an ally are URGENT and resolved first; distant monsters are ignored.
  let sabotageFocusEnemies: CombatUnit[] | null = null;
  let sabotageUrgentMonsterIds: Set<string> | undefined;
  if (
    aiUnit.team === 'blue' &&
    !aiUnit.isMonster &&
    !aiUnit.isEscortNpc &&
    !taunter &&
    state.contractRuntime?.kind === 'sabotage'
  ) {
    if (state.contractRuntime.sabotageUnitMode) {
      const sabotageTargets = allEnemies.filter((e) => e.isSabotageTarget);
      if (sabotageTargets.length > 0) {
        const nonTargetMonsters = allEnemies.filter((e) => !e.isSabotageTarget);
        const urgentPathMonsters = findUrgentSabotagePathMonsters(
          aiUnit,
          sabotageTargets,
          nonTargetMonsters,
          allies,
          isRanged,
        );
        if (urgentPathMonsters.length > 0) {
          sabotageUrgentMonsterIds = new Set(urgentPathMonsters.map((m) => m.id));
          sabotageFocusEnemies = [...urgentPathMonsters, ...sabotageTargets];
        } else {
          sabotageFocusEnemies = sabotageTargets;
        }
      }
    } else if (state.contractRuntime.sabotageTargets) {
      const intactCores = state.contractRuntime.sabotageTargets.filter(
        (t) => !t.destroyed && t.hp > 0,
      );
      if (intactCores.length > 0) {
        const urgentPathMonsters = findUrgentSabotagePathMonsters(
          aiUnit,
          intactCores,
          allEnemies,
          allies,
          isRanged,
        );
        if (urgentPathMonsters.length > 0) {
          sabotageUrgentMonsterIds = new Set(urgentPathMonsters.map((m) => m.id));
          sabotageFocusEnemies = urgentPathMonsters;
        }
      }
    }
  }

  const baseFocusEnemies = taunter
    ? [taunter]
    : rescueOverrideEnemies ?? sabotageFocusEnemies ?? allEnemies;

  // Strict Passive Monster Rule: allied heroes attack passive/unengaged monsters
  // EXCLUSIVELY when no aggressive / active-combat enemies exist on the battlefield.
  const focusEnemies = taunter
    ? baseFocusEnemies
    : filterOutPassiveEnemiesWhileActiveExist(state, aiUnit, baseFocusEnemies, allies, inRunMode);

  const pCtx = buildPersonaContext(
    state,
    aiUnit,
    focusEnemies,
    allies,
    inRunMode,
    persona,
    explicitWardAlly,
    leaderAlly,
  );
  if (sabotageUrgentMonsterIds && sabotageUrgentMonsterIds.size > 0) {
    pCtx.sabotageUrgentMonsterIds = sabotageUrgentMonsterIds;
  }
  const personaDef = persona ? AI_PERSONAS[persona] : undefined;

  const minEnemyDist = focusEnemies.reduce(
    (m, e) => Math.min(m, gridDistance(aiUnit, e)),
    Infinity,
  );

  // Last living enemy monster (or Boss, or post-liberation Rescue pursuer) NEVER flees at critical HP!
  const isLastStandMonster =
    aiUnit.isMonster && (allies.length <= 1 || aiUnit.isBoss || rescueLockNoFlee);

  // STRICT MONSTER 1-ACTION-PER-TURN RULE (Regular monsters):
  // Once a regular monster has performed ANY action, it only finishes remaining movement.
  // MVPs (isBoss) can perform up to 1 Basic Attack + 1 Skill per turn (as long as they have PA).
  const monsterExhaustedActions =
    aiUnit.isMonster &&
    (aiUnit.isBoss
      ? (aiUnit.usedBasicAttackThisTurn && aiUnit.usedMonsterSpecialSkillThisTurn) || aiUnit.pa <= 0
      : aiUnit.usedMonsterActionThisTurn);
  if (monsterExhaustedActions) {
    if (availMove > 0) {
      if (
        !taunter &&
        !isLastStandMonster &&
        (hpRatio <= AI_CRITICAL_HP_FLEE_THRESHOLD || aiUnit.monsterSubclass === 'goblin_salteador')
      ) {
        const fleeDest = findRetreatDestination(
          state,
          aiUnit,
          allEnemies,
          availMove,
          hpRatio <= AI_CRITICAL_HP_FLEE_THRESHOLD,
        );
        if (fleeDest) {
          return { type: 'move', x: fleeDest.x, z: fleeDest.z };
        }
      }
      const postActionMove = findBestMoveDestination(
        state,
        aiUnit,
        focusEnemies,
        allies,
        availMove,
        null,
        options,
        pCtx,
      );
      if (postActionMove) {
        return { type: 'move', x: postActionMove.x, z: postActionMove.z };
      }
    }
    return { type: 'end_turn' };
  }

  // Territorial & Passive monsters hold their ground until an intruder comes within 6 tiles,
  // they are attacked, an ally is attacked (Assistente), OR they are the last living regular monster.
  const canStayPassiveTerritorial = aiUnit.assistWakeOnAllyAttacked
    ? !rescueLockNoFlee
    : !isLastStandMonster;
  if (
    aiUnit.isMonster &&
    aiUnit.aiProfile === 'territorial' &&
    !aiUnit.territorialEngaged &&
    state.contractRuntime?.kind !== 'extraction' &&
    canStayPassiveTerritorial &&
    !taunter &&
    minEnemyDist > 6
  ) {
    return { type: 'end_turn' };
  }

  // UNIVERSAL AI RULE 1: Low HP (self or adjacent critically endangered ally for Blue heroes) -> Drink/Administer Potion (blocked while Provoked)
  if (!taunter) {
    if (pCtx.team) {
      const emergencyCons = evaluateBlueTeamConsumable(
        state,
        aiUnit,
        focusEnemies,
        allies,
        skills,
        pCtx,
        inRunMode,
        'emergency_heal',
        false,
        options,
      );
      if (emergencyCons) {
        return emergencyCons;
      }
    } else {
      const potionThreshold =
        persona === 'prudent_sentinel' || persona === 'pure_medic' || persona === 'flank_predator'
          ? 0.45
          : AI_LOW_HP_POTION_THRESHOLD;
      const hasPotionAvailable =
        inRunMode && aiUnit.team === 'blue'
          ? (options?.availablePotions ?? 0) > 0
          : (aiUnit.potionsLeft ?? 0) > 0;
      if (
        hpRatio <= potionThreshold &&
        hasPotionAvailable &&
        aiUnit.pa >= 1 &&
        !aiUnit.usedConsumableThisTurn &&
        aiUnit.status.hiddenTurns === 0 &&
        aiUnit.hp < aiUnit.maxHp
      ) {
        return { type: 'consumable', item: 'potion', targetId: aiUnit.id };
      }
    }
  }

  // Pre-evaluate immediate best action so personas can recognize guaranteed kills before retreating!
  const earlyImmediateAct = findBestAction(
    state,
    aiUnit,
    focusEnemies,
    allies,
    skills,
    options,
    pCtx,
  );
  const hasGuaranteedKillNow = Boolean(earlyImmediateAct && earlyImmediateAct.score >= 108);

  // TEAM CONSUMABLE SUPPORT (Antidote, Mana Herb, Ward Scroll, Elemental Oil) for Blue heroes
  if (!taunter && pCtx.team) {
    const supportCons = evaluateBlueTeamConsumable(
      state,
      aiUnit,
      focusEnemies,
      allies,
      skills,
      pCtx,
      inRunMode,
      'tactical_support',
      hasGuaranteedKillNow,
      options,
    );
    if (supportCons) {
      return supportCons;
    }
  }

  // PERSONA EMERGENCY DISENGAGE (before normal combat):
  // 1) A Sentinela Prudente (ranged) engaged in melee -> finish guaranteed kill if available, else escape/push/shove
  if (!taunter && persona === 'prudent_sentinel' && isRanged && minEnemyDist <= 1 && !hasGuaranteedKillNow) {
    const backSlide = skills.find(
      (s) => s.targetType === 'dash_tile' && s.isBackwardLeap && canAiAffordSkillGold(s, options),
    );
    if (backSlide) {
      const bestLeap = findBestEscapeDashTile(state, aiUnit, backSlide, allEnemies, options);
      if (bestLeap) {
        return { type: 'skill', skillId: backSlide.id, tx: bestLeap.x, tz: bestLeap.z };
      }
    }
    const pushSkill = skills.find(
      (s) =>
        ((s.pushDistance ?? 0) > 0 || Boolean(s.isShoveManeuver)) &&
        canAiAffordSkillGold(s, options) &&
        focusEnemies.some(
          (e) =>
            gridDistance(aiUnit, e) <= 1 &&
            !e.knockbackImmune &&
            getSkillPreview(state, aiUnit, s, e.x, e.z, options).valid,
        ),
    );
    if (pushSkill) {
      const adjEnemy = focusEnemies.find(
        (e) =>
          gridDistance(aiUnit, e) <= 1 &&
          !e.knockbackImmune &&
          getSkillPreview(state, aiUnit, pushSkill, e.x, e.z, options).valid,
      );
      if (adjEnemy) {
        return { type: 'skill', skillId: pushSkill.id, tx: adjEnemy.x, tz: adjEnemy.z };
      }
    }
    if (availMove > 0) {
      const escapeDest = findRetreatDestination(state, aiUnit, allEnemies, availMove, false);
      if (escapeDest) {
        return { type: 'move', x: escapeDest.x, z: escapeDest.z };
      }
    }
  }

  // 2) O Predador de Flancos surrounded by 2+ enemies OR HP <= 50% in direct melee -> immediately disengage/hide/leap
  if (
    !taunter &&
    persona === 'flank_predator' &&
    !hasGuaranteedKillNow &&
    (pCtx.adjacentEnemyCount >= 2 || (hpRatio <= 0.5 && minEnemyDist <= 2 && allEnemies.length > 1))
  ) {
    const backSlide = skills.find(
      (s) => s.targetType === 'dash_tile' && s.isBackwardLeap && canAiAffordSkillGold(s, options),
    );
    if (backSlide) {
      const bestLeap = findBestEscapeDashTile(state, aiUnit, backSlide, allEnemies, options);
      if (bestLeap) {
        return { type: 'skill', skillId: backSlide.id, tx: bestLeap.x, tz: bestLeap.z };
      }
    }
    for (const hideId of ['thief_hiding', 'gunslinger_panic']) {
      const hideSkill = getUnitSkillById(aiUnit, hideId, inRunMode);
      if (hideSkill && getSkillPreview(state, aiUnit, hideSkill, aiUnit.x, aiUnit.z, options).valid) {
        return { type: 'skill', skillId: hideSkill.id, tx: aiUnit.x, tz: aiUnit.z };
      }
    }
    if (availMove > 0) {
      const safeOut = findRetreatDestination(state, aiUnit, allEnemies, availMove, true);
      if (safeOut) {
        return { type: 'move', x: safeOut.x, z: safeOut.z };
      }
    }
  }

  // 3) O Socorrista Puro: if threatened in close range (<= 2) and no urgent heal ready and NOT solo melee cleanup, step back safely
  if (
    !taunter &&
    persona === 'pure_medic' &&
    isRanged &&
    minEnemyDist <= 2 &&
    !pCtx.hasUrgentHealAlly &&
    !hasGuaranteedKillNow &&
    availMove > 0
  ) {
    const medicRetreat = findBestMoveDestination(
      state,
      aiUnit,
      focusEnemies,
      allies,
      availMove,
      null,
      options,
      pCtx,
    );
    if (medicRetreat) {
      return { type: 'move', x: medicRetreat.x, z: medicRetreat.z };
    }
  }

  // UNIVERSAL AI RULE 2: Critical HP -> Flee & Survival Priority
  // Suppressed for: last surviving enemy monster / Boss (fights to the death!), Baluarte Protetor,
  // Assaltante Ousado with a guaranteed kill, or a hero who is the lone survivor on their team!
  const fleeThreshold = personaDef ? Math.min(0.28, personaDef.retreatHpThreshold) : AI_CRITICAL_HP_FLEE_THRESHOLD;
  const shouldSkipCriticalFlee =
    isLastStandMonster ||
    persona === 'protective_bulwark' ||
    (persona === 'bold_assaulter' && hasGuaranteedKillNow) ||
    (!aiUnit.isMonster && !pCtx.hasOtherAllies);

  if (!taunter && !shouldSkipCriticalFlee && hpRatio <= fleeThreshold) {
    // 2a. Move maximally away from enemies (seeking cover & safe tiles)
    if (availMove > 0) {
      const fleeDest = findRetreatDestination(state, aiUnit, allEnemies, availMove, true);
      if (fleeDest) {
        return { type: 'move', x: fleeDest.x, z: fleeDest.z };
      }
    }

    // 2b. Use Thief Back Slide / leap escape away from enemies if available
    const backSlide = skills.find(
      (s) => s.targetType === 'dash_tile' && s.isBackwardLeap && canAiAffordSkillGold(s, options),
    );
    if (backSlide) {
      const bestLeap = findBestEscapeDashTile(state, aiUnit, backSlide, allEnemies, options);
      if (bestLeap) {
        return { type: 'skill', skillId: backSlide.id, tx: bestLeap.x, tz: bestLeap.z };
      }
    }

    // 2c. Use stealth / evasive retreat / sprint-to-flee skills
    const escapeSelfIds = [
      'goblin_evasive_retreat',
      'thief_hiding',
      'goblin_shadow_hide',
      'gunslinger_panic',
    ];
    for (const escId of escapeSelfIds) {
      const escSkill = getUnitSkillById(aiUnit, escId, inRunMode);
      if (escSkill && getSkillPreview(state, aiUnit, escSkill, aiUnit.x, aiUnit.z, options).valid) {
        return { type: 'skill', skillId: escSkill.id, tx: aiUnit.x, tz: aiUnit.z };
      }
    }

    // 2d. Self-heal skill if available
    for (const s of skills) {
      if (
        s.healBase &&
        (s.targetType === 'self' ||
          s.targetType === 'self_or_ally' ||
          s.targetType === 'enemy_or_ally' ||
          s.targetType === 'area_3x3_ally') &&
        canAiAffordSkillGold(s, options) &&
        getSkillPreview(state, aiUnit, s, aiUnit.x, aiUnit.z, options).valid
      ) {
        return { type: 'skill', skillId: s.id, tx: aiUnit.x, tz: aiUnit.z };
      }
    }

    // 2e. If cornered (cannot flee further) and can land a desperate hit right now, fight instead of stalling!
    if (earlyImmediateAct && earlyImmediateAct.score >= 30) {
      return earlyImmediateAct.step;
    }

    // 2f. Defensive survival buff instead of marching toward danger
    const defenseSelfIds = ['mage_energy_coat', 'mage_magic_shield', 'swordsman_endure', 'orc_unyielding_stance'];
    for (const defId of defenseSelfIds) {
      const defSkill = getUnitSkillById(aiUnit, defId, inRunMode);
      if (
        defSkill &&
        getSkillPreview(state, aiUnit, defSkill, aiUnit.x, aiUnit.z, options).valid
      ) {
        return { type: 'skill', skillId: defSkill.id, tx: aiUnit.x, tz: aiUnit.z };
      }
    }

    return { type: 'end_turn' };
  }

  // UNIVERSAL CONTRACT OBJECTIVE AI (Red team when not provoked):
  // - Defense ("Última Barricada"): prioritize attacking and advancing toward standing supply crates.
  // - Extraction: monsters do NOT collect or destroy packages; all monsters are aggressive and hunt heroes.
  if (aiUnit.team === 'red' && !taunter && state.contractRuntime) {
    const basicSkill = getUnitSkillById(aiUnit, 'basic_attack', inRunMode);

    if (
      state.contractRuntime.kind === 'defense' &&
      state.contractRuntime.defenseCrates
    ) {
      const standingCrates = state.contractRuntime.defenseCrates.filter(
        (c) => !c.destroyed && c.hp > 0,
      );
      if (standingCrates.length > 0) {
        standingCrates.sort(
          (a, b) =>
            gridDistance(aiUnit, { x: a.x, z: a.z }) -
            gridDistance(aiUnit, { x: b.x, z: b.z }),
        );
        const targetCrate = standingCrates[0];
        if (basicSkill && aiUnit.pa >= basicSkill.paCost) {
          const prev = getSkillPreview(
            state,
            aiUnit,
            basicSkill,
            targetCrate.x,
            targetCrate.z,
            options,
          );
          if (prev.valid) {
            return {
              type: 'skill',
              skillId: basicSkill.id,
              tx: targetCrate.x,
              tz: targetCrate.z,
            };
          }
        }
        const heroInBasicRange = focusEnemies.some(
          (e) =>
            basicSkill &&
            getSkillPreview(state, aiUnit, basicSkill, e.x, e.z, options).valid,
        );
        if (availMove > 0 && !heroInBasicRange) {
          const reachable = computeReachableTiles(
            state.grid,
            state.mapSize,
            state.units,
            aiUnit,
            availMove,
          );
          const curDist = gridDistance(aiUnit, { x: targetCrate.x, z: targetCrate.z });
          let bestTile: { x: number; z: number } | null = null;
          let bestDist = curDist;
          for (const key of reachable.keys()) {
            const [tx, tz] = key.split(',').map(Number);
            if (tx === aiUnit.x && tz === aiUnit.z) continue;
            const d = gridDistance({ x: tx, z: tz }, { x: targetCrate.x, z: targetCrate.z });
            if (d < bestDist) {
              bestDist = d;
              bestTile = { x: tx, z: tz };
            }
          }
          if (bestTile) {
            return { type: 'move', x: bestTile.x, z: bestTile.z };
          }
        }
      }
    }
  }

  const immediateAct = findBestAction(state, aiUnit, focusEnemies, allies, skills, options, pCtx);

  // 0. Goblin Salteador kite away with leftover move (blocked while Provoked)
  if (
    !taunter &&
    aiUnit.monsterSubclass === 'goblin_salteador' &&
    aiUnit.moveTilesLeft > 0 &&
    aiUnit.pa === 0
  ) {
    const kiteDest = findRetreatDestination(state, aiUnit, allEnemies, availMove);
    if (kiteDest) {
      return { type: 'move', x: kiteDest.x, z: kiteDest.z };
    }
  }

  // 1. Low-cost (0-1 PA) tactical self buffs & smart elemental imbue (Taekwon Brisa Leve) before attacking
  if (!taunter) {
    const immediateCanKill = Boolean(immediateAct && immediateAct.score >= 88);
    const lowHpSelf = aiUnit.hp < aiUnit.maxHp * 0.55;
    for (const s of skills) {
      if (s.targetType !== 'self' || s.paCost > 1 || aiUnit.pa < s.paCost) continue;
      if (s.isStandUpAction || s.isReloadAction || s.isPrepareAction) continue;
      if (!canAiAffordSkillGold(s, options)) continue;

      if (s.imbueElementTurns && s.requiresElementChoice && s.requiresElementChoice.length > 0) {
        if (aiUnit.pa < s.paCost + 1) continue;
        if (immediateCanKill) continue;
        const imbueEval = pickBestElementForImbueSkill(state, aiUnit, s, focusEnemies, availMove);
        if (
          imbueEval &&
          minEnemyDist <= availMove + Math.max(2, aiUnit.weaponRange + 1) &&
          (imbueEval.gain >= 0.35 ||
            (aiUnit.status.tempImbueTurns === 0 && imbueEval.bestAvgMult >= 1.25)) &&
          imbueEval.bestAvgMult >= 1.0
        ) {
          const prev = getSkillPreview(state, aiUnit, s, aiUnit.x, aiUnit.z, {
            ...options,
            chosenElement: imbueEval.bestElement,
          });
          if (prev.valid) {
            return {
              type: 'skill',
              skillId: s.id,
              tx: aiUnit.x,
              tz: aiUnit.z,
              chosenElement: imbueEval.bestElement,
            };
          }
        }
        continue;
      }

      if (!getSkillPreview(state, aiUnit, s, aiUnit.x, aiUnit.z, options).valid) continue;

      const isEmergencySelfBuff =
        Boolean(s.gunslingerPanicFlee && minEnemyDist <= 2) ||
        Boolean(
          (s.vigorRdBonus ||
            s.magicShieldRdBonus ||
            s.blockRdBonus ||
            s.reflectMeleePct ||
            s.assumptioReductionPct) &&
            lowHpSelf,
        ) ||
        Boolean(s.summonSubclasses && s.summonSubclasses.length > 0) ||
        Boolean(s.summonRandomPool && s.summonRandomPool.length > 0) ||
        s.placesMagicNullifyZoneRadius !== undefined;
      if (s.paCost >= 1 && immediateCanKill && !isEmergencySelfBuff) continue;

      if (s.summonRandomPool && s.summonRandomPool.length > 0) {
        if (minEnemyDist <= 8) {
          return { type: 'skill', skillId: s.id, tx: aiUnit.x, tz: aiUnit.z };
        }
      }
      if (s.summonSubclasses && s.summonSubclasses.length > 0) {
        const activeSummons = state.units.filter(
          (u) => u.alive && u.summonedByUnitId === aiUnit.id,
        ).length;
        const canSummonMore =
          s.maxActiveSummons !== undefined
            ? activeSummons < s.maxActiveSummons
            : activeSummons === 0;
        if (canSummonMore && minEnemyDist <= 8) {
          return { type: 'skill', skillId: s.id, tx: aiUnit.x, tz: aiUnit.z };
        }
      }
      if (s.blessingRadius !== undefined) {
        const hasLiveMinion = state.units.some(
          (u) => u.alive && u.summonedByUnitId === aiUnit.id,
        );
        const canSummonFirst =
          !hasLiveMinion &&
          skills.some(
            (sk) =>
              ((sk.summonSubclasses && sk.summonSubclasses.length > 0) ||
                (sk.summonRandomPool && sk.summonRandomPool.length > 0)) &&
              sk.paCost <= aiUnit.pa &&
              (aiUnit.cooldowns[sk.id] ?? 0) === 0 &&
              getSkillPreview(state, aiUnit, sk, aiUnit.x, aiUnit.z, options).valid,
          );
        if (!canSummonFirst && minEnemyDist <= 7) {
          const unbuffedInRadius = allies.filter(
            (a) => gridDistance(aiUnit, a) <= s.blessingRadius! && a.status.blessingTurns === 0,
          );
          if (
            unbuffedInRadius.length >= 2 ||
            (aiUnit.status.blessingTurns === 0 && unbuffedInRadius.length >= 1)
          ) {
            return { type: 'skill', skillId: s.id, tx: aiUnit.x, tz: aiUnit.z };
          }
        }
      }
      if (
        s.placesMagicNullifyZoneRadius !== undefined &&
        !isUnitProtectedByMagicNullifyZone(state.grid, aiUnit) &&
        minEnemyDist <= 6
      ) {
        const hasMagicThreat = focusEnemies.some(
          (e) =>
            e.profession === 'mage' ||
            e.profession === 'acolyte' ||
            getUnitSkillsForCombatUnit(e, inRunMode).some((ek) => ek.damageKind === 'magic'),
        );
        if (hasMagicThreat || aiUnit.hp / Math.max(1, aiUnit.maxHp) < 0.72) {
          return { type: 'skill', skillId: s.id, tx: aiUnit.x, tz: aiUnit.z };
        }
      }
      if (
        s.assumptioReductionPct &&
        (aiUnit.status.assumptioTurns ?? 0) === 0 &&
        minEnemyDist <= 6
      ) {
        return { type: 'skill', skillId: s.id, tx: aiUnit.x, tz: aiUnit.z };
      }
      if (s.reflectMeleePct && (aiUnit.status.meleeReflectTurns ?? 0) === 0 && minEnemyDist <= 4) {
        return { type: 'skill', skillId: s.id, tx: aiUnit.x, tz: aiUnit.z };
      }
      if (
        s.blockRdBonus &&
        (aiUnit.status.blockRdTurns ?? 0) === 0 &&
        minEnemyDist <= 4 &&
        (lowHpSelf || minEnemyDist <= 2)
      ) {
        return { type: 'skill', skillId: s.id, tx: aiUnit.x, tz: aiUnit.z };
      }
      if (s.concentrateBonus && aiUnit.status.concentrateTurns === 0) {
        return { type: 'skill', skillId: s.id, tx: aiUnit.x, tz: aiUnit.z };
      }
      if (s.vigorRdBonus && aiUnit.status.vigorTurns === 0 && minEnemyDist <= 4) {
        return { type: 'skill', skillId: s.id, tx: aiUnit.x, tz: aiUnit.z };
      }
      if (s.magicShieldRdBonus && aiUnit.status.magicShieldTurns === 0 && minEnemyDist <= 6) {
        return { type: 'skill', skillId: s.id, tx: aiUnit.x, tz: aiUnit.z };
      }
      if (s.warcryForBonus && aiUnit.status.warcryTurns === 0 && minEnemyDist <= 4) {
        return { type: 'skill', skillId: s.id, tx: aiUnit.x, tz: aiUnit.z };
      }
      if (s.coinFlipBuff && aiUnit.status.coinFlipTurns === 0) {
        return { type: 'skill', skillId: s.id, tx: aiUnit.x, tz: aiUnit.z };
      }
      if (s.gunslingerPanicFlee && aiUnit.status.gunslingerPanicTurns === 0 && minEnemyDist <= 2) {
        return { type: 'skill', skillId: s.id, tx: aiUnit.x, tz: aiUnit.z };
      }
      if (
        s.appliesHiddenTurns &&
        (s.stealthAmbushDcBonus || s.stealthAmbushDmgPct) &&
        aiUnit.status.hiddenTurns === 0 &&
        (aiUnit.status.stealthAmbushTurns ?? 0) === 0 &&
        minEnemyDist <= 5
      ) {
        return { type: 'skill', skillId: s.id, tx: aiUnit.x, tz: aiUnit.z };
      }
      if (s.agiUpBonus && aiUnit.status.agiUpTurns === 0 && minEnemyDist > 1) {
        return { type: 'skill', skillId: s.id, tx: aiUnit.x, tz: aiUnit.z };
      }
    }

    // 1a. Smart Elemental Imbue (Archer Flecha Elemental — 2 PA): switch element when it unlocks weakness or removes resistance
    if (aiUnit.pa >= 2) {
      for (const s of skills) {
        if (
          s.targetType !== 'self' ||
          s.paCost > 2 ||
          aiUnit.pa < s.paCost ||
          !s.imbueElementTurns ||
          !s.requiresElementChoice ||
          s.requiresElementChoice.length === 0
        ) {
          continue;
        }
        if (!canAiAffordSkillGold(s, options)) continue;
        const imbueEval = pickBestElementForImbueSkill(state, aiUnit, s, focusEnemies, availMove);
        if (
          imbueEval &&
          minEnemyDist <= Math.max(2, aiUnit.weaponRange) + availMove + 1 &&
          imbueEval.bestAvgMult >= 1.1 &&
          (imbueEval.gain >= 0.4 ||
            (aiUnit.status.tempImbueTurns === 0 && imbueEval.bestAvgMult >= 1.35))
        ) {
          // Do not spend PA crafting arrows if an immediate kill is already lined up
          if (!immediateCanKill) {
            const prev = getSkillPreview(state, aiUnit, s, aiUnit.x, aiUnit.z, {
              ...options,
              chosenElement: imbueEval.bestElement,
            });
            if (prev.valid) {
              return {
                type: 'skill',
                skillId: s.id,
                tx: aiUnit.x,
                tz: aiUnit.z,
                chosenElement: imbueEval.bestElement,
              };
            }
          }
        }
      }
    }

    // 1b. Monster 1-PA setup skills when 2+ PA remain (or Brood Frenzy / Protective Cocoon)
    if (aiUnit.pa >= 2) {
      if (aiUnit.monsterSubclass === 'orc_guardiao' && aiUnit.status.unyieldingTurns === 0) {
        const stance = getUnitSkillById(aiUnit, 'orc_unyielding_stance', inRunMode);
        if (stance && getSkillPreview(state, aiUnit, stance, aiUnit.x, aiUnit.z, options).valid) {
          const nearAction =
            minEnemyDist <= 2 ||
            allies.some((a) => a.id !== aiUnit.id && gridDistance(aiUnit, a) <= 1);
          if (nearAction && (!immediateAct || immediateAct.score < 55)) {
            return { type: 'skill', skillId: stance.id, tx: aiUnit.x, tz: aiUnit.z };
          }
        }
      }

      const broodFrenzy = skills.find((s) => Boolean(s.allySubclassBlessingFilter));
      if (
        broodFrenzy &&
        getSkillPreview(state, aiUnit, broodFrenzy, aiUnit.x, aiUnit.z, options).valid
      ) {
        const unbuffedAllies = allies.filter(
          (a) =>
            a.id !== aiUnit.id &&
            a.monsterSubclass &&
            broodFrenzy.allySubclassBlessingFilter!.includes(a.monsterSubclass) &&
            a.status.blessingTurns === 0,
        );
        if (unbuffedAllies.length >= 1) {
          return { type: 'skill', skillId: broodFrenzy.id, tx: aiUnit.x, tz: aiUnit.z };
        }
      }
    }

    // 1c. Protective Bulwark & Elite Hunter personal defense stances (1 PA) before pure damage when threatened
    if (
      (persona === 'protective_bulwark' &&
        (pCtx.hasActiveThreatToFragile || minEnemyDist <= 2)) ||
      (persona === 'elite_hunter' &&
        pCtx.eliteTarget &&
        gridDistance(aiUnit, pCtx.eliteTarget) <= 3 &&
        hpRatio < 0.72)
    ) {
      const bulwarkDefIds = ['swordsman_endure', 'mage_magic_shield', 'swordsman_shield_block'];
      for (const defId of bulwarkDefIds) {
        const defSkill = getUnitSkillById(aiUnit, defId, inRunMode);
        if (
          defSkill &&
          defSkill.paCost <= aiUnit.pa &&
          canAiAffordSkillGold(defSkill, options) &&
          !(defId === 'swordsman_endure' && aiUnit.status.vigorTurns > 0) &&
          !(defId === 'mage_magic_shield' && aiUnit.status.magicShieldTurns > 0) &&
          !(defId === 'swordsman_shield_block' && aiUnit.status.shieldBlockActive) &&
          getSkillPreview(state, aiUnit, defSkill, aiUnit.x, aiUnit.z, options).valid
        ) {
          // Only activate defensive stance before attacking if we aren't skipping an immediate lethal/provoke
          if (!immediateAct || immediateAct.score < 105) {
            return { type: 'skill', skillId: defSkill.id, tx: aiUnit.x, tz: aiUnit.z };
          }
        }
      }
    }

    // 2. Cautious Ranged / Persona repositioning before attacking:
    // Ignore melee enemies already locked in melee with another ally (and passive unengaged monsters) when deciding whether to flee before firing.
    const unengagedMeleeEnemies = focusEnemies.filter(
      (e) =>
        !e.isRangedWeapon &&
        e.weaponRange <= 2 &&
        (gridDistance(aiUnit, e) <= 1 ||
          !allies.some((a) => a.id !== aiUnit.id && gridDistance(a, e) <= 1)),
    );
    const minMeleeThreatDist = unengagedMeleeEnemies.reduce(
      (m, e) => Math.min(m, gridDistance(aiUnit, e)),
      Infinity,
    );
    const inCoverNow = isAdjacentToCover(state.grid, state.mapSize, aiUnit.x, aiUnit.z);
    // Ranged units with a valid shot at safe distance (>= 2) ALWAYS shoot first, then kite with remaining movement!
    const hasSafeShotNow = Boolean(isRanged && minEnemyDist >= 2 && immediateAct && immediateAct.score >= 22);
    const sentinelNeedsReposition =
      persona === 'prudent_sentinel' &&
      isRanged &&
      !hasGuaranteedKillNow &&
      !hasSafeShotNow &&
      (minEnemyDist <= 1 || minMeleeThreatDist <= 2);
    const bombardierNeedsReposition =
      persona === 'area_bombardier' &&
      isRanged &&
      !hasGuaranteedKillNow &&
      !hasSafeShotNow &&
      minMeleeThreatDist <= 2;
    // Bulwark ONLY pulls back to escort when an enemy is genuinely threatening a fragile ally!
    const bulwarkNeedsEscort =
      persona === 'protective_bulwark' &&
      pCtx.hasActiveThreatToFragile &&
      pCtx.fragileAlly !== null &&
      gridDistance(aiUnit, pCtx.fragileAlly) > 2;
    // Healer walks into range of an urgent wounded ally before spending PA on non-heal actions
    const healerNeedsToReachPatient =
      (persona === 'pure_medic' || persona === 'combat_supporter') &&
      pCtx.urgentHealTarget !== null &&
      (!immediateAct || immediateAct.score < 110) &&
      skills.some(
        (s) =>
          Boolean(s.healBase) &&
          s.paCost <= aiUnit.pa &&
          getEffectiveSkillPmCost(aiUnit, s, inRunMode) <= aiUnit.pm &&
          gridDistance(aiUnit, pCtx.urgentHealTarget!) > getEffectiveSkillRange(aiUnit, s),
      );

    // Support & Acolyte move into buff range of unbuffed teammates (both same-turn cast AND multi-turn BFS march!)
    if (
      !healerNeedsToReachPatient &&
      availMove > 0 &&
      aiUnit.pa >= 1 &&
      (aiUnit.profession === 'acolyte' ||
        persona === 'pure_medic' ||
        persona === 'combat_supporter') &&
      (!immediateAct || immediateAct.score < 95)
    ) {
      const teammates = allies.filter((a) => a.id !== aiUnit.id);
      const buffSkills = skills.filter(
        (s) =>
          (Boolean(s.blessingStatBonus) ||
            Boolean(s.agiUpBonus) ||
            Boolean(s.warcryDmgBonus)) &&
          (s.targetType === 'ally' ||
            s.targetType === 'self_or_ally' ||
            s.targetType === 'enemy_or_ally' ||
            (Boolean(s.warcryDmgBonus) && s.targetType === 'self')) &&
          s.paCost <= aiUnit.pa &&
          getEffectiveSkillPmCost(aiUnit, s, inRunMode) <= aiUnit.pm &&
          (aiUnit.cooldowns[s.id] ?? 0) === 0 &&
          canAiAffordSkillGold(s, options),
      );
      if (teammates.length > 0 && buffSkills.length > 0) {
        let reachableBuffTile: GridCoord | null = null;
        let bestBuffTileScore = -Infinity;
        const reachMap = computeReachableTiles(
          state.grid,
          state.mapSize,
          state.units,
          aiUnit,
          availMove,
          state.weather,
        );
        const unbuffedApproachCoords: GridCoord[] = [];
        const seenApproachKey = new Set<string>();

        for (const buffSkill of buffSkills) {
          const needingTeammates = teammates.filter((a) =>
            buffSkill.blessingStatBonus
              ? a.status.blessingTurns === 0
              : buffSkill.agiUpBonus
                ? a.status.agiUpTurns === 0 || a.status.slowedTurns > 0
                : a.status.warcryTurns === 0,
          );
          if (needingTeammates.length === 0) continue;
          const isWarcry = Boolean(buffSkill.warcryDmgBonus);
          const anyAlreadyInRange = isWarcry
            ? needingTeammates.some((a) => gridDistance(aiUnit, a) <= buffSkill.range)
            : needingTeammates.some(
                (a) => getSkillPreview(state, aiUnit, buffSkill, a.x, a.z, options).valid,
              );
          if (anyAlreadyInRange) continue;

          for (const needy of needingTeammates) {
            const nk = `${needy.x},${needy.z}`;
            if (!seenApproachKey.has(nk)) {
              seenApproachKey.add(nk);
              unbuffedApproachCoords.push({ x: needy.x, z: needy.z });
            }
          }

          for (const [key, entry] of reachMap.entries()) {
            const [rx, rz] = key.split(',').map(Number);
            if (rx === aiUnit.x && rz === aiUnit.z) continue;
            const simUnit: CombatUnit = { ...aiUnit, x: rx, z: rz };
            const inRangeCount = isWarcry
              ? needingTeammates.filter((a) => gridDistance(simUnit, a) <= buffSkill.range).length
              : needingTeammates.filter(
                  (a) => getSkillPreview(state, simUnit, buffSkill, a.x, a.z, options).valid,
                ).length;
            if (inRangeCount === 0) continue;
            const tileMinEnemy = allEnemies.reduce(
              (m, e) => Math.min(m, gridDistance({ x: rx, z: rz }, e)),
              Infinity,
            );
            let score = inRangeCount * 24 - entry.cost * 1.5;
            if ((state.grid[rz][rx].fireTurns ?? 0) > 0 && !aiUnit.canFly) score -= 45;
            if (tileMinEnemy <= 1) score -= 42;
            else if (tileMinEnemy === 2) score -= 14;
            else score += 14;
            if (isAdjacentToCover(state.grid, state.mapSize, rx, rz)) score += 8;
            if (score > bestBuffTileScore) {
              bestBuffTileScore = score;
              reachableBuffTile = { x: rx, z: rz };
            }
          }
        }
        if (reachableBuffTile) {
          return { type: 'move', x: reachableBuffTile.x, z: reachableBuffTile.z };
        }

        // Multi-turn approach: unbuffed allies are beyond this turn's move+range -> advance safely via BFS!
        if (
          unbuffedApproachCoords.length > 0 &&
          (!immediateAct || immediateAct.score < (persona === 'pure_medic' ? 70 : 62))
        ) {
          const buffBfsMap = buildBfsDistanceFromCoords(state, aiUnit, unbuffedApproachCoords);
          const curDist = buffBfsMap[aiUnit.z]?.[aiUnit.x] ?? Infinity;
          let bestApproachTile: GridCoord | null = null;
          let bestApproachScore = -Infinity;
          for (const [key] of reachMap.entries()) {
            const [rx, rz] = key.split(',').map(Number);
            if (rx === aiUnit.x && rz === aiUnit.z) continue;
            if ((state.grid[rz][rx].fireTurns ?? 0) > 0 && !aiUnit.canFly) continue;
            const dBfs = buffBfsMap[rz]?.[rx] ?? Infinity;
            if (dBfs >= curDist) continue;
            const tileMinEnemy = allEnemies.reduce(
              (m, e) => Math.min(m, gridDistance({ x: rx, z: rz }, e)),
              Infinity,
            );
            if (tileMinEnemy <= 1 && persona === 'pure_medic') continue;
            let score = (curDist - dBfs) * 24 - dBfs * 4;
            if (tileMinEnemy <= 1) score -= 70;
            else if (tileMinEnemy === 2) score -= 24;
            else score += 12;
            if (isAdjacentToCover(state.grid, state.mapSize, rx, rz)) score += 4;
            if (score > bestApproachScore) {
              bestApproachScore = score;
              bestApproachTile = { x: rx, z: rz };
            }
          }
          if (bestApproachTile) {
            return { type: 'move', x: bestApproachTile.x, z: bestApproachTile.z };
          }
        }
      }
    }
    const flankerWantsAngle =
      persona === 'flank_predator' &&
      !isRanged &&
      minEnemyDist <= 2 &&
      !hasGuaranteedKillNow &&
      !focusEnemies.some(
        (e) => gridDistance(aiUnit, e) <= 1 && isFlankingTarget(aiUnit, e, state.units),
      );
    const rangedEndangered =
      (isRanged &&
        persona !== 'bold_assaulter' &&
        !hasGuaranteedKillNow &&
        !hasSafeShotNow &&
        (minEnemyDist <= 1 || (minMeleeThreatDist <= 2 && !inCoverNow))) ||
      sentinelNeedsReposition ||
      bombardierNeedsReposition;

    const followerNeedsRegroup =
      pCtx.leaderAlly !== null &&
      gridDistance(aiUnit, pCtx.leaderAlly) > 3 &&
      !hasGuaranteedKillNow &&
      (!immediateAct || immediateAct.score < 84);

    const supportNeedsRegroup =
      (persona === 'pure_medic' || persona === 'combat_supporter') &&
      pCtx.hasOtherAllies &&
      !pCtx.isCleanupPhase &&
      pCtx.majorityAllies.length > 0 &&
      pCtx.majorityAllies.every((a) => gridDistance(aiUnit, a) > 4) &&
      !hasGuaranteedKillNow &&
      (!immediateAct || immediateAct.score < 70);

    const canStillActFromTile = (dest: GridCoord): boolean => {
      const simUnit: CombatUnit = { ...aiUnit, x: dest.x, z: dest.z };
      const afterAct = findBestAction(state, simUnit, focusEnemies, allies, skills, options, pCtx);
      return Boolean(afterAct && afterAct.score >= 22);
    };

    if (
      (rangedEndangered ||
        bulwarkNeedsEscort ||
        followerNeedsRegroup ||
        supportNeedsRegroup ||
        flankerWantsAngle ||
        healerNeedsToReachPatient) &&
      availMove > 0 &&
      aiUnit.pa >= 1 &&
      (!immediateAct || immediateAct.score < (persona === 'prudent_sentinel' ? 92 : 88))
    ) {
      const bestKite = findBestMoveDestination(
        state,
        aiUnit,
        focusEnemies,
        allies,
        availMove,
        immediateAct,
        options,
        pCtx,
      );
      if (bestKite) {
        // Guarantee attack before retreating: if moving away would lose our attack (falling back to Preparar),
        // fire immediateAct FIRST and retreat with remaining movement afterward!
        if (
          immediateAct &&
          !healerNeedsToReachPatient &&
          !canStillActFromTile(bestKite)
        ) {
          return immediateAct.step;
        }
        return {
          type: 'move',
          x: bestKite.x,
          z: bestKite.z,
          tacticalReason: bestKite.tacticalReason,
        };
      }
      if (rangedEndangered && minEnemyDist <= 1) {
        const retreatTile = findRetreatDestination(state, aiUnit, allEnemies, availMove, false);
        if (retreatTile) {
          if (immediateAct && !canStillActFromTile(retreatTile)) {
            return immediateAct.step;
          }
          return { type: 'move', x: retreatTile.x, z: retreatTile.z };
        }
      }
    }
  }

  // 3. Fire immediate high-value action (only step back first if we can STILL attack from the new tile!)
  let rangedCanRetreatAndStillAttack = false;
  if (
    !taunter &&
    persona !== 'bold_assaulter' &&
    !hasGuaranteedKillNow &&
    isRanged &&
    minEnemyDist <= 1 &&
    availMove > 0 &&
    immediateAct &&
    immediateAct.score < 86
  ) {
    const probeMove = findBestMoveDestination(
      state,
      aiUnit,
      focusEnemies,
      allies,
      availMove,
      immediateAct,
      options,
      pCtx,
    );
    if (probeMove) {
      const simUnit: CombatUnit = { ...aiUnit, x: probeMove.x, z: probeMove.z };
      const afterAct = findBestAction(state, simUnit, focusEnemies, allies, skills, options, pCtx);
      rangedCanRetreatAndStillAttack = Boolean(afterAct && afterAct.score >= 22);
    }
  }
  const rangedShouldMoveFirst =
    !taunter &&
    persona !== 'bold_assaulter' &&
    !hasGuaranteedKillNow &&
    isRanged &&
    minEnemyDist <= 1 &&
    availMove > 0 &&
    (!immediateAct || (immediateAct.score < 86 && rangedCanRetreatAndStillAttack));
  const immediateThreshold =
    persona === 'pure_medic'
      ? pCtx.isCleanupPhase || !pCtx.hasOtherAllies
        ? 26
        : 70
      : persona === 'bold_assaulter'
        ? 28
        : 46;
  if (
    immediateAct &&
    !rangedShouldMoveFirst &&
    (availMove === 0 ||
      immediateAct.score >= immediateThreshold ||
      (isRanged && minEnemyDist >= 2 && immediateAct.score >= 22))
  ) {
    return immediateAct.step;
  }

  // 3b. Flanking & Evasive Teleport (Horong, Nove Caldas, Gato de Nove Caudas):
  // Teleport if surrounded (when teleportWhenSurrounded is set) or when no enemy is adjacent
  // and a fragile backline target sits behind a closer frontline unit within teleport reach.
  const adjacentEnemyCountNow = focusEnemies.filter((e) => gridDistance(aiUnit, e) <= 1).length;
  const teleportSkill = skills.find(
    (s) =>
      s.targetType === 'dash_tile' &&
      s.isTeleportTile &&
      (minEnemyDist > 1 || (Boolean(s.teleportWhenSurrounded) && adjacentEnemyCountNow >= 2)) &&
      canAiAffordSkillGold(s, options) &&
      (aiUnit.cooldowns[s.id] ?? 0) === 0 &&
      s.paCost <= aiUnit.pa &&
      getEffectiveSkillPmCost(aiUnit, s, inRunMode) <= aiUnit.pm,
  );
  if (
    teleportSkill &&
    focusEnemies.length > 0 &&
    !(aiUnit.monsterSubclass === 'besouro_ladrao_dourado' && availMove > 0)
  ) {
    const isEscapingSurround =
      Boolean(teleportSkill.teleportWhenSurrounded) && adjacentEnemyCountNow >= 2;
    const rankedFragile = [...focusEnemies].sort(
      (a, b) =>
        a.hp + a.physicalRd * 4 + a.magicRd * 3 - (b.hp + b.physicalRd * 4 + b.magicRd * 3),
    );
    const mostFragile = rankedFragile[0];
    const distToFragile = gridDistance(aiUnit, mostFragile);
    if (isEscapingSurround || distToFragile > minEnemyDist || availMove <= 0) {
      const flankSpot = findBestFlankTeleportTile(
        state,
        aiUnit,
        teleportSkill,
        focusEnemies,
        options,
      );
      if (
        flankSpot &&
        (isEscapingSurround
          ? focusEnemies.filter(
              (e) =>
                gridDistance(
                  { x: flankSpot.coord.x, z: flankSpot.coord.z, footprintSize: aiUnit.footprintSize },
                  e,
                ) <= 1,
            ).length <= 1
          : flankSpot.adjacentToFragile ||
            (availMove <= 0 &&
              flankSpot.score >= (aiUnit.monsterSubclass === 'besouro_ladrao_dourado' ? 20 : 52)))
      ) {
        return {
          type: 'skill',
          skillId: teleportSkill.id,
          tx: flankSpot.coord.x,
          tz: flankSpot.coord.z,
        };
      }
    }
  }

  // 4. Move toward tactical goal (0 PA)
  if (availMove > 0) {
    const bestMove = findBestMoveDestination(
      state,
      aiUnit,
      focusEnemies,
      allies,
      availMove,
      immediateAct,
      options,
      pCtx,
    );
    if (bestMove) {
      // Never walk away from a valid attack if the destination tile cannot attack (avoids retreating into Preparar)
      if (immediateAct) {
        const destMinEnemy = focusEnemies.reduce(
          (m, e) => Math.min(m, gridDistance(bestMove, e)),
          Infinity,
        );
        const isRetreating = destMinEnemy > minEnemyDist;
        if (isRetreating) {
          const simUnit: CombatUnit = { ...aiUnit, x: bestMove.x, z: bestMove.z };
          const afterAct = findBestAction(state, simUnit, focusEnemies, allies, skills, options, pCtx);
          if (!afterAct || afterAct.score < 22) {
            return immediateAct.step;
          }
        }
      }
      return {
        type: 'move',
        x: bestMove.x,
        z: bestMove.z,
        tacticalReason: bestMove.tacticalReason,
      };
    }
  }

  // 4b. Use teleport or offensive dash (Corrida & Salto) to close distance / flank if still out of melee range
  if (teleportSkill && focusEnemies.length > 0) {
    const flankSpot = findBestFlankTeleportTile(
      state,
      aiUnit,
      teleportSkill,
      focusEnemies,
      options,
    );
    const minTpScore = aiUnit.monsterSubclass === 'besouro_ladrao_dourado' ? 20 : 52;
    if (flankSpot && flankSpot.score >= minTpScore) {
      return {
        type: 'skill',
        skillId: teleportSkill.id,
        tx: flankSpot.coord.x,
        tz: flankSpot.coord.z,
      };
    }
  }

  // Baluarte Protetor ALSO uses dash when no fragile ally is currently threatened!
  const bulwarkFreeToPursue =
    persona === 'protective_bulwark' && (!pCtx.hasActiveThreatToFragile || !pCtx.fragileAlly);
  if (
    !isRanged &&
    minEnemyDist > 1 &&
    persona !== 'pure_medic' &&
    persona !== 'prudent_sentinel' &&
    (persona !== 'protective_bulwark' || bulwarkFreeToPursue)
  ) {
    const dashSkill = skills.find(
      (s) =>
        s.targetType === 'dash_tile' &&
        s.isDashCollision &&
        canAiAffordSkillGold(s, options) &&
        (aiUnit.cooldowns[s.id] ?? 0) === 0 &&
        s.paCost <= aiUnit.pa &&
        getEffectiveSkillPmCost(aiUnit, s, inRunMode) <= aiUnit.pm,
    );
    if (dashSkill) {
      const gapCloseTile = findBestApproachDashTile(state, aiUnit, dashSkill, focusEnemies, options);
      if (gapCloseTile) {
        return { type: 'skill', skillId: dashSkill.id, tx: gapCloseTile.x, tz: gapCloseTile.z };
      }
    }
  }

  // 5. Any remaining offensive/heal/assist action
  if (immediateAct) {
    return immediateAct.step;
  }

  // 6. Monster Defensive / Retreat skills & Hero Preparar (Reação) when no target is in reach (blocked while Provoked)
  if (!taunter && aiUnit.pa >= 1) {
    if (
      aiUnit.monsterSubclass === 'goblin_salteador' &&
      minEnemyDist <= 2 &&
      aiUnit.status.dodgingTurns === 0
    ) {
      const retreat = getUnitSkillById(aiUnit, 'goblin_evasive_retreat');
      if (retreat && getSkillPreview(state, aiUnit, retreat, aiUnit.x, aiUnit.z).valid) {
        return { type: 'skill', skillId: retreat.id, tx: aiUnit.x, tz: aiUnit.z };
      }
    }

    if (
      aiUnit.monsterSubclass === 'goblin_furtivo' &&
      minEnemyDist > 3 &&
      aiUnit.status.dodgingTurns === 0
    ) {
      const hide = getUnitSkillById(aiUnit, 'goblin_shadow_hide');
      if (hide && getSkillPreview(state, aiUnit, hide, aiUnit.x, aiUnit.z).valid) {
        return { type: 'skill', skillId: hide.id, tx: aiUnit.x, tz: aiUnit.z };
      }
    }

    // Fabre: Casulo Protetor (+12 RD Física) when injured or holding ground with leftover PA
    const cocoonSkill = skills.find((s) => Boolean(s.cocoonLockMoveTurns));
    if (
      cocoonSkill &&
      (aiUnit.status.cocoonTurns ?? 0) === 0 &&
      (hpRatio < 0.78 || minEnemyDist <= 2) &&
      getSkillPreview(state, aiUnit, cocoonSkill, aiUnit.x, aiUnit.z, options).valid
    ) {
      return { type: 'skill', skillId: cocoonSkill.id, tx: aiUnit.x, tz: aiUnit.z };
    }

    // Cautious Ranged units (both heroes AND ranged monsters) & heroes with spare PA use Preparar
    // ONLY when an unengaged enemy can actually step into trigger range before the next turn — otherwise preserve PA!
    if (
      (!aiUnit.isMonster || isRanged) &&
      persona !== 'pure_medic' &&
      !aiUnit.usedBasicAttackThisTurn &&
      !aiUnit.usedSkillThisTurn &&
      !aiUnit.status.preparedReaction &&
      !(aiUnit.needsReload && aiUnit.isRangedWeapon) &&
      canPreparePossiblyTrigger(state, aiUnit, allEnemies, inRunMode)
    ) {
      const prepareSkill = getUnitSkillById(aiUnit, 'maneuver_prepare', inRunMode);
      if (
        prepareSkill &&
        getSkillPreview(state, aiUnit, prepareSkill, aiUnit.x, aiUnit.z, options).valid
      ) {
        const team = pCtx.team;
        const prepReason = team
          ? team.endangeredAllies.length > 0
            ? `Armando Preparar para cobrir avanço contra ${team.endangeredAllies[0].ally.name}`
            : 'Armando Preparar para interceptar o avanço inimigo'
          : undefined;
        return {
          type: 'skill',
          skillId: prepareSkill.id,
          tx: aiUnit.x,
          tz: aiUnit.z,
          tacticalReason: prepReason,
        };
      }
    }
  }

  return { type: 'end_turn' };
}

function findBestAction(
  state: GameState,
  aiUnit: CombatUnit,
  enemies: CombatUnit[],
  allies: CombatUnit[],
  allSkills: SkillDefinition[],
  options?: SkillExecutionOptions,
  pCtx?: PersonaTacticalContext,
): { step: AiStep; score: number } | null {
  const skills = allSkills.filter(
    (s) => !NON_OFFENSIVE_SELF_IDS.has(s.id) && canAiAffordSkillGold(s, options),
  );
  const persona = pCtx?.persona;
  const inRunMode = Boolean(options?.inRunMode);
  const pmRatio = aiUnit.maxPm > 0 ? aiUnit.pm / aiUnit.maxPm : 1;

  // Offense multiplier for Pure Medic (low while team needs support, rises cleanly in cleanup/solo so no stalemate)
  const offenseScale =
    persona === 'pure_medic'
      ? pCtx?.isCleanupPhase || !pCtx?.hasOtherAllies
        ? 0.85
        : 0.25
      : 1.0;

  let bestStep: AiStep | null = null;
  let bestScore = -Infinity;

  // A. Ally Sanctuary 3x3 Heal
  for (const skill of skills) {
    if (skill.targetType !== 'area_3x3_ally') continue;
    for (const anchor of allies) {
      const prev = getSkillPreview(state, aiUnit, skill, anchor.x, anchor.z, options);
      if (!prev.valid || !prev.aoeTiles) continue;
      const healCutoff =
        persona === 'combat_supporter'
          ? 0.38
          : persona === 'pure_medic'
            ? 0.85
            : 0.78;
      const injured = allies.filter(
        (a) =>
          prev.aoeTiles!.some((c) => c.x === a.x && c.z === a.z) &&
          (a.hp < a.maxHp * healCutoff ||
            a.status.poisonTurns > 0 ||
            a.status.bleedTurns > 0 ||
            a.status.burnTurns > 0),
      );
      if (injured.length === 0) continue;
      let score = injured.reduce((s, a) => {
        const endInfo = pCtx?.team?.endangeredById.get(a.id);
        const triageBonus = endInfo ? Math.min(32, endInfo.urgency * 0.45) : 0;
        return s + (a.maxHp - a.hp) * 3.0 + 18 + triageBonus;
      }, 0);
      if (persona === 'pure_medic') {
        const hasSubHalf = injured.some((a) => a.hp / Math.max(1, a.maxHp) < 0.5);
        score += hasSubHalf ? 150 : 65;
      } else if (persona === 'combat_supporter') {
        const hasCrit = injured.some((a) => a.hp / Math.max(1, a.maxHp) < 0.35);
        score += hasCrit ? 120 : -15;
      }
      if (score > bestScore) {
        bestScore = score;
        const endangeredHit = injured.find((a) => pCtx?.team?.endangeredById.has(a.id));
        bestStep = {
          type: 'skill',
          skillId: skill.id,
          tx: anchor.x,
          tz: anchor.z,
          tacticalReason:
            pCtx?.team && (endangeredHit || injured.length >= 2)
              ? endangeredHit
                ? `Cura em área priorizando ${endangeredHit.name} em risco`
                : `Cura em área cobrindo ${injured.length} aliados feridos`
              : undefined,
        };
      }
    }
  }

  // B. Single Ally Heal / Buff / Cleanse (ally, self_or_ally, enemy_or_ally)
  for (const skill of skills) {
    if (
      skill.targetType !== 'ally' &&
      skill.targetType !== 'self_or_ally' &&
      skill.targetType !== 'enemy_or_ally'
    ) {
      continue;
    }
    for (const ally of allies) {
      const hpRatio = ally.hp / Math.max(1, ally.maxHp);
      const hasDebuff = unitHasIncapacitatingDebuff(ally);
      const healThreshold = ally.isBoss
        ? 0.9
        : persona === 'combat_supporter'
          ? 0.38
          : persona === 'pure_medic'
            ? 0.82
            : 0.72;

      if (skill.isAssistManeuver) {
        if (ally.id === aiUnit.id) continue;
        const allyHpRatio = ally.hp / Math.max(1, ally.maxHp);
        const allyNearEnemy = enemies.some((e) => gridDistance(e, ally) <= 4);
        const allyApproachingEnemy = enemies.some((e) => gridDistance(e, ally) <= 6);
        const isFragileTarget = pCtx?.fragileAlly?.id === ally.id;
        const team = pCtx?.team;
        const allyEndangered = team?.endangeredById.get(ally.id);
        const allyTurns = team?.turnsUntilAct.get(ally.id) ?? 99;
        let chosenAssistMode: AssistMode | null = null;
        let assistScore = 0;
        let assistReason: string | undefined;

        if (
          (persona === 'protective_bulwark' &&
            pCtx?.hasActiveThreatToFragile &&
            (isFragileTarget || allyHpRatio < 0.65) &&
            ally.status.assistedFleeTurns === 0) ||
          (persona === 'pure_medic' && allyNearEnemy && ally.status.assistedFleeTurns === 0)
        ) {
          chosenAssistMode = 'flee';
          assistScore = persona === 'protective_bulwark' ? 88 : 56;
          if (team) assistReason = `Cobertura com Ajudar (+ESQ) para proteger ${ally.name}`;
        } else if (
          team &&
          ally.status.assistedFleeTurns === 0 &&
          (allyEndangered || (allyHpRatio < 0.55 && allyNearEnemy))
        ) {
          chosenAssistMode = 'flee';
          assistScore = 48 + Math.min(20, (allyEndangered?.urgency ?? 10) * 0.25);
          assistReason = `Cobertura com Ajudar (+ESQ) para proteger ${ally.name} em risco`;
        } else if (
          (persona === 'combat_supporter' || persona === 'pure_medic') &&
          !ally.status.assistedDcBonus &&
          allyApproachingEnemy
        ) {
          chosenAssistMode = 'dc';
          assistScore = persona === 'combat_supporter' ? 52 : 44;
          if (team) assistReason = `Cobertura com Ajudar (+DC) para potencializar ataque de ${ally.name}`;
        } else if (
          team &&
          !ally.status.assistedDcBonus &&
          allyApproachingEnemy &&
          allyTurns <= 2 &&
          ally.profession !== 'acolyte'
        ) {
          chosenAssistMode = 'dc';
          assistScore = 40;
          assistReason = `Cobertura com Ajudar (+DC) para ${ally.name} que age logo na iniciativa`;
        } else if (
          persona === 'pure_medic' &&
          allyApproachingEnemy &&
          ally.status.assistedFleeTurns === 0
        ) {
          chosenAssistMode = 'flee';
          assistScore = 40;
        }
        if (!chosenAssistMode) continue;
        const prevAssist = getSkillPreview(state, aiUnit, skill, ally.x, ally.z, {
          ...options,
          assistMode: chosenAssistMode,
        });
        if (!prevAssist.valid) continue;
        if (assistScore > bestScore) {
          bestScore = assistScore;
          bestStep = {
            type: 'skill',
            skillId: skill.id,
            tx: ally.x,
            tz: ally.z,
            assistMode: chosenAssistMode,
            tacticalReason: assistReason,
          };
        }
        continue;
      }

      const isSelf = ally.id === aiUnit.id;
      const teammates = allies.filter((a) => a.id !== aiUnit.id);

      if (skill.healBase && !skill.cleanseNegativeCount) {
        if (skill.aiHealSelfBelowPct !== undefined || skill.aiHealAllyBelowPct !== undefined) {
          const customThresh = isSelf
            ? (skill.aiHealSelfBelowPct ?? 0.3)
            : (skill.aiHealAllyBelowPct ?? 0.6);
          if (hpRatio >= customThresh) continue;
        } else if (hpRatio > healThreshold && !hasDebuff) {
          continue;
        }
      } else if (skill.cleanseNegativeCount && !skill.healBase) {
        if (!hasDebuff) continue;
      } else if (skill.blessingStatBonus) {
        if (ally.status.blessingTurns > 0) continue;
        // Acolyte / support buffs MUST prioritize teammates before buffing self
        if (isSelf && teammates.some((a) => a.status.blessingTurns === 0)) continue;
      } else if (skill.agiUpBonus) {
        if (ally.status.agiUpTurns > 0 && ally.status.slowedTurns === 0) continue;
        if (
          isSelf &&
          teammates.some((a) => a.status.agiUpTurns === 0 || a.status.slowedTurns > 0)
        ) {
          continue;
        }
      } else if (!skill.healBase) {
        if (ally.status.blessedTurns > 0 || ally.hp === ally.maxHp) continue;
        if (isSelf && teammates.some((a) => a.status.blessedTurns === 0)) continue;
      }

      const prev = getSkillPreview(state, aiUnit, skill, ally.x, ally.z, options);
      if (!prev.valid) continue;

      const missing = ally.maxHp - ally.hp;
      const bossPriority = ally.isBoss ? 48 : 0;
      const isFrontlineTarget = Boolean(pCtx?.frontlineAllies.some((fa) => fa.id === ally.id));
      const endInfo = pCtx?.team?.endangeredById.get(ally.id);
      const threatBeforeAlly =
        endInfo !== undefined &&
        endInfo.threatIds.some((tid) => pCtx?.team?.threatToEndangered.get(tid)?.actsBeforeAlly);
      let score = 26;
      let supportReason: string | undefined;
      if (skill.healBase) {
        score = missing * 3.1 + (hpRatio < 0.45 ? 42 : 16) + (hasDebuff ? 12 : 0) + bossPriority;
        if (skill.aiHealSelfBelowPct !== undefined || skill.aiHealAllyBelowPct !== undefined) {
          score += isSelf ? 140 : 105;
        }
        if (persona === 'pure_medic') {
          score += hpRatio < 0.5 ? 165 : 55;
        } else if (persona === 'combat_supporter') {
          score += hpRatio < 0.35 ? 125 : -20;
        }
        if (endInfo && !isSelf) {
          score += Math.min(44, endInfo.urgency * 0.55) + (threatBeforeAlly ? 20 : 0);
          if (threatBeforeAlly) {
            supportReason = `Triagem de iniciativa: curando ${ally.name} antes do turno inimigo`;
          } else if (endInfo.hpRatio <= 0.42) {
            supportReason = `Resgatando ${ally.name} em estado crítico com cura`;
          }
        }
      } else if (skill.cleanseNegativeCount) {
        score = hasDebuff ? 48 : 0;
        if (persona === 'pure_medic' && hasDebuff) score += 130;
        else if (persona === 'combat_supporter' && hasDebuff) score += 45;
        if (endInfo && hasDebuff && !isSelf) {
          score += 26 + (threatBeforeAlly ? 16 : 0);
          supportReason = `Purificando debuff em ${ally.name} para mantê-lo em combate`;
        }
      } else if (skill.blessingStatBonus || skill.agiUpBonus) {
        const allyTurnsSoon = pCtx?.team ? (pCtx.team.turnsUntilAct.get(ally.id) ?? 99) <= 2 : false;
        const teammateBonus = !isSelf
          ? 28 +
            (aiUnit.profession === 'acolyte' ? 34 : 0) +
            (isFrontlineTarget ? 16 : 0) +
            (ally.profession !== 'acolyte' ? 10 : 0) +
            (skill.agiUpBonus && ally.status.slowedTurns > 0 ? 18 : 0) +
            (allyTurnsSoon ? 12 : 0)
          : 0;
        score = (skill.paCost <= 1 ? 54 : 34) + teammateBonus;
        if (persona === 'pure_medic') score += 92;
        else if (persona === 'combat_supporter') score += isFrontlineTarget ? 54 : 26;
      } else {
        const teammateBonus = !isSelf ? 24 + (aiUnit.profession === 'acolyte' ? 24 : 0) : 0;
        score = 28 + (ally.hasShield ? 10 : 4) + teammateBonus;
        if (persona === 'pure_medic') score += 85;
        else if (persona === 'combat_supporter') score += isFrontlineTarget ? 44 : 20;
      }

      if (score > bestScore) {
        bestScore = score;
        bestStep = {
          type: 'skill',
          skillId: skill.id,
          tx: ally.x,
          tz: ally.z,
          tacticalReason: supportReason,
        };
      }
    }
  }

  // C. AoE 3x3 Self (Golems, Impacto Explosivo, Chute do Tornado)
  for (const skill of skills) {
    if (skill.targetType !== 'area_3x3_self') continue;
    const elemChoices: Array<ChoosableElement | undefined> =
      skill.requiresElementChoice && skill.requiresElementChoice.length > 0
        ? skill.requiresElementChoice
        : [undefined];
    for (const candElem of elemChoices) {
      const evalOpts = candElem ? { ...options, chosenElement: candElem } : options;
      const prev = getSkillPreview(state, aiUnit, skill, aiUnit.x, aiUnit.z, evalOpts);
      if (!prev.valid || !prev.aoeTiles) continue;
      const hitEnemies = enemies.filter((e) =>
        prev.aoeTiles!.some((c) => unitOccupiesTile(e, c.x, c.z)),
      );
      if (hitEnemies.length === 0) continue;
      if (!skill.damageKind && skill.stunChancePct) {
        const unstunnedCount = hitEnemies.filter(
          (e) => e.status.stunnedTurns === 0 && e.status.fortressTurns === 0 && e.status.vigorTurns === 0,
        ).length;
        if (unstunnedCount === 0) continue;
        const score = unstunnedCount * 48 + (unstunnedCount >= 2 ? 28 : 0);
        if (score > bestScore) {
          bestScore = score;
          bestStep = {
            type: 'skill',
            skillId: skill.id,
            tx: aiUnit.x,
            tz: aiUnit.z,
            chosenElement: candElem,
          };
        }
        continue;
      }
      const atkElem = resolveSkillAttackElement(aiUnit, skill, candElem);
      const baseEstDmg = prev.expectedDamageAvg ?? 22;
      const sampleMult = Math.max(0.25, prev.elementMultiplier || 1);
      const ccBonus =
        skill.appliesStatus === 'stunned' ||
        skill.appliesStatus === 'asleep' ||
        skill.appliesStatus === 'paralyzed'
          ? 16
          : skill.appliesStatus === 'silenced'
            ? 12
            : 6;
      const hasCc = Boolean(skill.appliesStatus || skill.stunChancePct || skill.pushDistance);
      let score = 0;
      for (const he of hitEnemies) {
        const m = evaluateElementMatchup(atkElem, he, state.weather, aiUnit);
        const scaledDmg = (baseEstDmg / sampleMult) * m;
        score += scaledDmg * 2.5 + ccBonus + getElementalScoreAdjustment(m, hasCc) * 0.65;
      }
      if (skill.selfDestructHpPct !== undefined) {
        score += 220 + hitEnemies.length * 80;
      } else if (persona === 'area_bombardier') {
        score += hitEnemies.length >= 2 ? hitEnemies.length * 52 : -45;
      } else if (persona === 'bold_assaulter' && hitEnemies.length >= 2) {
        score += hitEnemies.length * 24;
      } else if (persona === 'tactical_controller' && hasCc) {
        score += hitEnemies.length * 28;
      }
      score *= offenseScale;
      if (score > bestScore) {
        bestScore = score;
        bestStep = {
          type: 'skill',
          skillId: skill.id,
          tx: aiUnit.x,
          tz: aiUnit.z,
          chosenElement: candElem,
        };
      }
    }
  }

  // D. AoE 2x2 / 3x3 Offensive (Chuva de Flechas, Tempestade de Raios, Bolas de Fogo, etc.)
  for (const skill of skills) {
    if (skill.targetType !== 'area_2x2' && skill.targetType !== 'area_3x3') continue;
    const mapH = state.mapHeight ?? state.grid.length;
    const mapW = state.mapWidth ?? state.grid[0]?.length ?? state.mapSize;
    const elemChoices: Array<ChoosableElement | undefined> =
      skill.requiresElementChoice && skill.requiresElementChoice.length > 0
        ? skill.requiresElementChoice
        : [undefined];
    const skillPm = getEffectiveSkillPmCost(aiUnit, skill, inRunMode);
    for (let z = 0; z < mapH; z++) {
      for (let x = 0; x < mapW; x++) {
        for (const candElem of elemChoices) {
          const evalOpts = candElem ? { ...options, chosenElement: candElem } : options;
          const prev = getSkillPreview(state, aiUnit, skill, x, z, evalOpts);
          if (!prev.valid || !prev.aoeTiles) continue;
          const hitEnemies = enemies.filter(
            (e) =>
              prev.aoeTiles!.some((c) => unitOccupiesTile(e, c.x, c.z)) &&
              !(skill.damageKind === 'magic' && isUnitProtectedByMagicNullifyZone(state.grid, e)),
          );
          const hitAllies = allies.filter((a) =>
            prev.aoeTiles!.some((c) => unitOccupiesTile(a, c.x, c.z)),
          );
          if (hitEnemies.length === 0 || hitAllies.length > 0) continue;
          const wakesUnalertedPassive =
            aiUnit.team === 'blue' &&
            !aiUnit.isMonster &&
            state.units.some(
              (u) =>
                u.alive &&
                u.team !== aiUnit.team &&
                u.aiProfile === 'territorial' &&
                !u.territorialEngaged &&
                !enemies.some((en) => en.id === u.id) &&
                prev.aoeTiles!.some((c) => unitOccupiesTile(u, c.x, c.z)),
            );

          const atkElem = resolveSkillAttackElement(aiUnit, skill, candElem);
          const baseEstDmg = prev.expectedDamageAvg ?? 22;
          const sampleMult = Math.max(0.25, prev.elementMultiplier || 1);
          const hasCc = Boolean(skill.appliesStatus || skill.freezeOrSlowSplit || skill.stunChancePct);
          const team = pCtx?.team;
          let score = 0;
          let aoeTeamBonus = 0;
          let aoeReason: string | undefined;
          for (const he of hitEnemies) {
            const m = evaluateElementMatchup(atkElem, he, state.weather, aiUnit);
            const scaledDmg = (baseEstDmg / sampleMult) * m;
            score += scaledDmg * 2.6 + 16 + getElementalScoreAdjustment(m, hasCc) * 0.7;
            if (team) {
              const threat = team.threatToEndangered.get(he.id);
              if (threat) {
                aoeTeamBonus += hasCc ? 24 : 16;
                if (!aoeReason) {
                  aoeReason = `Área tática contendo ${he.name} que ameaça ${threat.allyName}`;
                }
              }
              if (team.teamFocusTarget?.id === he.id) {
                aoeTeamBonus += 18;
              } else if (team.allyTargetedEnemyIds.has(he.id)) {
                aoeTeamBonus += 10;
              }
              if (he.hp <= scaledDmg && (team.turnsUntilAct.get(he.id) ?? 99) <= 2) {
                aoeTeamBonus += 16;
                if (!aoeReason) {
                  aoeReason = `Abatendo ${he.name} em área antes do turno dele`;
                }
              }
            }
            if (pCtx?.sabotageUrgentMonsterIds?.has(he.id)) {
              aoeTeamBonus += 46;
              if (!aoeReason) {
                aoeReason = `Limpando ${he.name} no caminho antes dos Ovos/Pupas`;
              }
            }
          }
          score += aoeTeamBonus;
          if (wakesUnalertedPassive) {
            score -= 42;
          }
          if (skill.leavesFireHazard) {
            score += (persona === 'tactical_controller' ? 42 : 10) * hitEnemies.length;
          }
          if (persona === 'area_bombardier') {
            if (hitEnemies.length >= 2) {
              score += hitEnemies.length * 64;
            } else if (skillPm >= 2) {
              // Bombardeiro de Área saves heavy AoE PM when enemies are dispersed
              score -= 52;
            }
          } else if (persona === 'bold_assaulter' && hitEnemies.length >= 2) {
            score += hitEnemies.length * 26;
          } else if (persona === 'tactical_controller' && (hasCc || skill.leavesFireHazard)) {
            score += hitEnemies.length * 32;
          } else if (
            persona === 'elite_hunter' &&
            pCtx?.eliteTarget &&
            !hitEnemies.some((e) => e.id === pCtx.eliteTarget!.id) &&
            skillPm >= 2
          ) {
            score -= 40;
          }
          if (
            pCtx?.leaderFocusTarget &&
            hitEnemies.some((e) => e.id === pCtx.leaderFocusTarget!.id)
          ) {
            score += 36;
          }
          score *= offenseScale;
          if (score > bestScore) {
            bestScore = score;
            bestStep = {
              type: 'skill',
              skillId: skill.id,
              tx: x,
              tz: z,
              chosenElement: candElem,
              tacticalReason: aoeTeamBonus >= 24 ? aoeReason : undefined,
            };
          }
        }
      }
    }
  }

  // E. Line Skills (Rajada Certeira, Relâmpago, etc.)
  for (const skill of skills) {
    if (skill.targetType !== 'line') continue;
    const elemChoices: Array<ChoosableElement | undefined> =
      skill.requiresElementChoice && skill.requiresElementChoice.length > 0
        ? skill.requiresElementChoice
        : [undefined];
    const skillPm = getEffectiveSkillPmCost(aiUnit, skill, inRunMode);
    for (const enemy of enemies) {
      const tgt = getClosestFootprintTilePair(aiUnit, enemy).to;
      for (const candElem of elemChoices) {
        const evalOpts = candElem ? { ...options, chosenElement: candElem } : options;
        const prev = getSkillPreview(state, aiUnit, skill, tgt.x, tgt.z, evalOpts);
        if (!prev.valid || !prev.aoeTiles) continue;
        const hitEnemies = enemies.filter((e) =>
          prev.aoeTiles!.some((c) => unitOccupiesTile(e, c.x, c.z)),
        );
        if (hitEnemies.length === 0) continue;
        const atkElem = resolveSkillAttackElement(aiUnit, skill, candElem);
        const hasCc = Boolean(skill.appliesStatus || skill.stunChancePct);
        let score = 0;
        for (const he of hitEnemies) {
          const m = evaluateElementMatchup(atkElem, he, state.weather, aiUnit);
          score += 36 * Math.max(0.15, m) + getElementalScoreAdjustment(m, hasCc) * 0.65;
        }
        if (persona === 'area_bombardier') {
          score += hitEnemies.length >= 2 ? hitEnemies.length * 52 : skillPm >= 2 ? -42 : 0;
        }
        score *= offenseScale;
        if (score > bestScore) {
          bestScore = score;
          bestStep = {
            type: 'skill',
            skillId: skill.id,
            tx: tgt.x,
            tz: tgt.z,
            chosenElement: candElem,
          };
        }
      }
    }
  }

  // F. Prisão Terrestre (ground_pillars) to block melee threat / control corridors
  for (const skill of skills) {
    if (skill.targetType !== 'ground_pillars') continue;
    for (const enemy of enemies) {
      if (gridDistance(aiUnit, enemy) < 2 || gridDistance(aiUnit, enemy) > 5) continue;
      const midX = Math.round((aiUnit.x + enemy.x) / 2);
      const midZ = Math.round((aiUnit.z + enemy.z) / 2);
      const prev = getSkillPreview(state, aiUnit, skill, midX, midZ, options);
      if (!prev.valid) continue;
      const threat = pCtx?.team?.threatToEndangered.get(enemy.id);
      const score =
        (persona === 'tactical_controller'
          ? 112
          : persona === 'protective_bulwark' && pCtx?.threatsToFragile.has(enemy.id)
            ? 88
            : 40) + (threat ? 32 : 0);
      if (score > bestScore) {
        bestScore = score;
        bestStep = {
          type: 'skill',
          skillId: skill.id,
          tx: midX,
          tz: midZ,
          tacticalReason: threat
            ? `Bloqueando avanço de ${enemy.name} contra ${threat.allyName}`
            : undefined,
        };
      }
    }
  }

  // F2. Escudo Sagrado (tile_barrier) against ranged enemies / protect teammates before self
  for (const skill of skills) {
    if (skill.targetType !== 'tile_barrier') continue;
    const hasRangedEnemy = enemies.some((e) => e.isRangedWeapon || e.weaponRange >= 3);
    if (!hasRangedEnemy && persona !== 'protective_bulwark' && persona !== 'pure_medic') continue;
    const teammatesOrdered = allies
      .filter((a) => a.id !== aiUnit.id)
      .sort((a, b) => {
        const aEnd = pCtx?.team?.endangeredById.get(a.id)?.urgency ?? 0;
        const bEnd = pCtx?.team?.endangeredById.get(b.id)?.urgency ?? 0;
        if (aEnd !== bEnd) return bEnd - aEnd;
        const aFragile = pCtx?.fragileAlly?.id === a.id ? -1 : 0;
        const bFragile = pCtx?.fragileAlly?.id === b.id ? -1 : 0;
        if (aFragile !== bFragile) return aFragile - bFragile;
        return a.hp / Math.max(1, a.maxHp) - b.hp / Math.max(1, b.maxHp);
      });
    const candidates = [...teammatesOrdered, aiUnit];
    for (const candidate of candidates) {
      const tile = state.grid[candidate.z]?.[candidate.x];
      if (!tile || (tile.sacredBarrierTurns ?? 0) > 0) continue;
      const prev = getSkillPreview(state, aiUnit, skill, candidate.x, candidate.z, options);
      if (!prev.valid) continue;
      const isSelfCandidate = candidate.id === aiUnit.id;
      const endInfo = pCtx?.team?.endangeredById.get(candidate.id);
      const baseScore =
        persona === 'pure_medic'
          ? 98
          : persona === 'protective_bulwark' || persona === 'tactical_controller'
            ? 82
            : persona === 'combat_supporter'
              ? 56
              : 36;
      const score = baseScore + (!isSelfCandidate ? 20 : 0) + (endInfo ? 28 : 0);
      if (score > bestScore) {
        bestScore = score;
        bestStep = {
          type: 'skill',
          skillId: skill.id,
          tx: candidate.x,
          tz: candidate.z,
          tacticalReason:
            endInfo && !isSelfCandidate
              ? `Erguendo Escudo Sagrado para proteger ${candidate.name}`
              : undefined,
        };
      }
      break;
    }
  }

  // G. Explosive Barrels
  const barrelH = state.mapHeight ?? state.grid.length;
  const barrelW = state.mapWidth ?? state.grid[0]?.length ?? state.mapSize;
  for (let z = 0; z < barrelH; z++) {
    for (let x = 0; x < barrelW; x++) {
      const tile = state.grid[z][x];
      if (tile.obstacle !== 'explosive_barrel' || tile.destroyed) continue;
      const enemyVictims = enemies.filter((e) => chebyshevDistance(e, { x, z }) <= 1).length;
      const allyRisk = allies.filter((u) => chebyshevDistance(u, { x, z }) <= 1).length;
      if (enemyVictims === 0 || allyRisk > 0) continue;

      for (const skill of skills) {
        if (skill.targetType !== 'enemy_or_barrel') continue;
        // Never waste Mammonita on barrels
        if (skill.id === 'merchant_mammonite') continue;
        const prev = getSkillPreview(state, aiUnit, skill, x, z, options);
        if (!prev.valid) continue;
        const score =
          enemyVictims * 48 +
          (persona === 'area_bombardier'
            ? enemyVictims * 32
            : persona === 'tactical_controller'
              ? enemyVictims * 20
              : 0);
        if (score > bestScore) {
          bestScore = score;
          bestStep = { type: 'skill', skillId: skill.id, tx: x, tz: z };
        }
      }
    }
  }

  // G2. Defense Contract Supply Crates (Red team tries to smash crates when in range)
  if (aiUnit.team === 'red' && state.contractRuntime?.kind === 'defense' && state.contractRuntime.defenseCrates) {
    for (const crate of state.contractRuntime.defenseCrates) {
      if (crate.destroyed) continue;
      for (const skill of skills) {
        if (!skill.damageKind) continue;
        if (
          skill.targetType !== 'enemy' &&
          skill.targetType !== 'enemy_or_barrel' &&
          skill.targetType !== 'cleave_2'
        ) {
          continue;
        }
        const prev = getSkillPreview(state, aiUnit, skill, crate.x, crate.z, options);
        if (!prev.valid) continue;
        const score = 58;
        if (score > bestScore) {
          bestScore = score;
          bestStep = { type: 'skill', skillId: skill.id, tx: crate.x, tz: crate.z };
        }
      }
    }
  }

  // G3. Sabotage Contract Targets (Blue team strongly prioritizes destroying intact cores in range)
  if (
    aiUnit.team === 'blue' &&
    !aiUnit.isMonster &&
    !aiUnit.isEscortNpc &&
    state.contractRuntime?.kind === 'sabotage' &&
    state.contractRuntime.sabotageTargets
  ) {
    const intactTargets = state.contractRuntime.sabotageTargets.filter(
      (t) => !t.destroyed && t.hp > 0,
    );
    const sabAtk = findBestSabotageAttack(state, aiUnit, intactTargets, skills, options);
    const sabAdjScore =
      sabAtk && pCtx?.sabotageUrgentMonsterIds && pCtx.sabotageUrgentMonsterIds.size > 0
        ? sabAtk.score - 65
        : sabAtk?.score ?? -Infinity;
    if (sabAtk && sabAdjScore > bestScore) {
      bestScore = sabAdjScore;
      bestStep = sabAtk.step;
    }
  }

  // H. Single Enemy Targets (includes cleave_2, enemy_or_ally vs Undead/Sombrio, and 0-PA debuffs)
  for (const skill of skills) {
    if (
      skill.targetType !== 'enemy' &&
      skill.targetType !== 'enemy_or_barrel' &&
      skill.targetType !== 'cleave_2' &&
      skill.targetType !== 'enemy_or_ally'
    ) {
      continue;
    }
    const elemChoices: Array<ChoosableElement | undefined> =
      skill.requiresElementChoice && skill.requiresElementChoice.length > 0
        ? skill.requiresElementChoice
        : [undefined];

    for (const enemy of enemies) {
      // AI reserves Mammonita exclusively for Boss enemies so it never drains party gold on regular mobs
      if (skill.id === 'merchant_mammonite' && !enemy.isBoss) {
        continue;
      }

      const tgt = getClosestFootprintTilePair(aiUnit, enemy).to;
      for (const candElem of elemChoices) {
        const evalOpts = candElem ? { ...options, chosenElement: candElem } : options;
        const prev = getSkillPreview(state, aiUnit, skill, tgt.x, tgt.z, evalOpts);
        if (!prev.valid) continue;

        // Pure debuffs & tactical maneuvers (Provocar, Diminuir Agilidade, Empurrar, Rasteira, etc.)
        if (!skill.damageKind && !skill.healCanDamageUndeadOrShadow) {
          if (skill.isShoveManeuver) {
            if (enemy.knockbackImmune) continue;
            const dx = Math.sign(enemy.x - aiUnit.x);
            const dz = Math.sign(enemy.z - aiUnit.z);
            const destTile = state.grid[enemy.z + dz]?.[enemy.x + dx];
            const intoHazardOrWall =
              !destTile ||
              !isTilePassable(destTile) ||
              destTile.obstacle === 'pit' ||
              (destTile.fireTurns ?? 0) > 0 ||
              destTile.terrainEffect === 'ice';
            const peelsFragile = Boolean(pCtx?.threatsToFragile.has(enemy.id));
            const teamThreat = pCtx?.team?.threatToEndangered.get(enemy.id);
            const threatenedAlly = teamThreat
              ? allies.find((a) => a.id === teamThreat.allyId)
              : undefined;
            const pushesAwayFromAlly =
              Boolean(threatenedAlly) &&
              gridDistance({ x: enemy.x + dx, z: enemy.z + dz }, threatenedAlly!) >
                gridDistance(enemy, threatenedAlly!);
            let shoveScore = intoHazardOrWall ? 52 : 14;
            if (persona === 'tactical_controller') {
              shoveScore += intoHazardOrWall ? 54 : 26;
            } else if (persona === 'protective_bulwark' && peelsFragile) {
              shoveScore += 62;
            } else if (persona === 'prudent_sentinel') {
              shoveScore += 48;
            } else if (teamThreat && pushesAwayFromAlly) {
              shoveScore += 48 + (teamThreat.actsBeforeAlly ? 16 : 0);
            } else if (!intoHazardOrWall) {
              continue;
            }
            if (shoveScore > bestScore) {
              bestScore = shoveScore;
              bestStep = {
                type: 'skill',
                skillId: skill.id,
                tx: tgt.x,
                tz: tgt.z,
                tacticalReason:
                  teamThreat && pushesAwayFromAlly
                    ? `Empurrando ${enemy.name} para afastar ameaça de ${teamThreat.allyName}`
                    : undefined,
              };
            }
            continue;
          }

          if (skill.provokeRdPenalty && enemy.status.tauntTurns > 0) continue;
          if (skill.agiDownMovePenalty && enemy.status.agiDownTurns > 0) continue;
          if (skill.appliesStatus === 'slowed' && enemy.status.slowedTurns > 0) continue;
          if (skill.blessingUndeadDcPenalty && enemy.status.blessingDebuffTurns > 0) continue;
          if (skill.sandDcPenalty && enemy.status.sandBlindTurns > 0) continue;
          if (skill.fleeDebuffAmount && (enemy.status.evasionDebuffTurns ?? 0) > 0) continue;
          let debuffScore =
            skill.paCost <= 1
              ? 64
              : skill.sandDcPenalty
                ? 42
                : 30;
          if (persona === 'protective_bulwark' && pCtx?.threatsToFragile.has(enemy.id)) {
            debuffScore += skill.provokeRdPenalty ? 95 : 42;
          } else if (persona === 'tactical_controller') {
            debuffScore +=
              skill.agiDownMovePenalty || skill.appliesStatus === 'slowed'
                ? 58 + (getEffectiveSpeed(enemy) >= 4 ? 22 : 0)
                : 36;
          } else if (persona === 'flank_predator') {
            debuffScore +=
              enemy.hp > 16 && (skill.sandDcPenalty || skill.fleeDebuffAmount) ? 44 : 10;
          } else if (persona === 'elite_hunter' && pCtx?.eliteTarget?.id === enemy.id) {
            debuffScore += 65;
          } else if (persona === 'relentless_fighter') {
            debuffScore += 34;
          } else if (persona === 'combat_supporter') {
            debuffScore += 40;
          } else if (persona === 'pure_medic') {
            debuffScore *= pCtx?.isCleanupPhase ? 0.65 : 0.3;
          }
          const team = pCtx?.team;
          let debuffReason: string | undefined;
          if (team) {
            const teamThreat = team.threatToEndangered.get(enemy.id);
            if (teamThreat) {
              const healthyTankProvoke =
                Boolean(skill.provokeRdPenalty) && aiUnit.hp / Math.max(1, aiUnit.maxHp) >= 0.45;
              debuffScore += healthyTankProvoke ? 56 : 30;
              debuffReason = healthyTankProvoke
                ? `Provocando ${enemy.name} para tirar pressão de ${teamThreat.allyName}`
                : `Debilitando ${enemy.name} que ameaça ${teamThreat.allyName}`;
            } else if (
              (team.teamFocusTarget?.id === enemy.id || team.engagedByTeammateIds.has(enemy.id)) &&
              (skill.provokeRdPenalty || skill.fleeDebuffAmount || skill.sandDcPenalty || skill.agiDownMovePenalty)
            ) {
              debuffScore += 20;
              debuffReason = `Preparando debuff em ${enemy.name} para os golpes da equipe`;
            }
          }
          if (pCtx?.sabotageUrgentMonsterIds?.has(enemy.id)) {
            debuffScore += 36;
            if (!debuffReason) {
              debuffReason = `Neutralizando ${enemy.name} no caminho antes dos Ovos/Pupas`;
            }
          } else if (
            enemy.isSabotageTarget &&
            pCtx?.sabotageUrgentMonsterIds &&
            pCtx.sabotageUrgentMonsterIds.size > 0
          ) {
            debuffScore -= 45;
          }
          if (debuffScore > bestScore) {
            bestScore = debuffScore;
            bestStep = {
              type: 'skill',
              skillId: skill.id,
              tx: tgt.x,
              tz: tgt.z,
              tacticalReason: debuffReason,
            };
          }
          continue;
        }

        const avgDmg = prev.expectedDamageAvg ?? 12;
        const hitFactor = prev.hitChancePct / 100;
        const killBonus = enemy.hp <= avgDmg ? 44 : 0;
        const flankBonus = prev.isFlanking ? (persona === 'flank_predator' ? 42 : 9) : 0;
        const armorPierceBonus =
          (skill.ignoresPhysicalRd || skill.rdSubtraction || skill.ignoreRdPct) &&
          enemy.physicalRd >= 6
            ? 14
            : 0;
        const cleaveExtra = prev.aoeTiles && prev.aoeTiles.length > 1 ? 22 : 0;
        const hasCc = Boolean(
          skill.appliesStatus ||
            skill.vigSaveOrStun ||
            skill.stripShieldsAndStances ||
            skill.stunChancePct ||
            skill.freezeOrSlowSplit ||
            skill.petrifyBaseChancePct ||
            skill.proneBaseChancePct,
        );
        const statusBonus = hasCc ? 9 : 0;
        const packFreezeBonus = skill.freezeIfTargetSlowed
          ? enemy.status.slowedTurns > 0
            ? 34
            : -16
          : 0;
        const priorityTargetBonus =
          enemy.profession === 'mage' ||
          enemy.profession === 'acolyte' ||
          enemy.monsterSubclass === 'skeleton_necromante'
            ? 8
            : 0;

        const atkElem = resolveSkillAttackElement(aiUnit, skill, candElem);
        const elemMatchup = evaluateElementMatchup(atkElem, enemy, state.weather, aiUnit);
        const elemAdjust = getElementalScoreAdjustment(elemMatchup, hasCc);
        const swoopBonus = skill.passThroughBehindTiles || skill.chargeLineMaxRange ? 14 : 0;
        const isCasterOrHealer =
          enemy.profession === 'mage' ||
          enemy.profession === 'acolyte' ||
          enemy.monsterSubclass === 'skeleton_necromante';
        const enemyAlreadyIncap =
          enemy.status.stunnedTurns > 0 ||
          (enemy.status.asleepTurns ?? 0) > 0 ||
          enemy.status.paralyzedTurns > 0;
        const specialDebuffBonus =
          (skill.appliesRotTurns && (enemy.status.rotTurns ?? 0) === 0 ? 12 : 0) +
          (skill.tempPhysicalRdDebuff && (enemy.status.corrodedRdTurns ?? 0) === 0 ? 10 : 0) +
          (skill.drainPmOnHit && enemy.pm > 0 ? 10 : 0) +
          (skill.cleaveFront3 ? 12 : 0) +
          (skill.appliesStatus === 'asleep'
            ? enemyAlreadyIncap
              ? -12
              : 24
            : 0) +
          (skill.appliesStatus === 'silenced'
            ? (enemy.status.silencedTurns ?? 0) > 0
              ? -10
              : isCasterOrHealer
                ? 28
                : 16
            : 0) +
          (skill.appliesStatus === 'blind'
            ? enemy.status.blindTurns > 0
              ? -14
              : 16 +
                (skill.aiPreferLowRdOrRanged
                  ? (enemy.isRangedWeapon ||
                    enemy.weaponRange >= 3 ||
                    enemy.profession === 'archer' ||
                    enemy.profession === 'gunslinger'
                      ? 26
                      : 0) +
                    (enemy.physicalRd <=
                    Math.min(...enemies.map((en) => en.physicalRd)) + 1
                      ? 20
                      : 0)
                  : 0)
            : 0) +
          (aiUnit.monsterSubclass === 'deviling' &&
          skill.isBasicAttack &&
          enemy.physicalRd <= Math.min(...enemies.map((en) => en.physicalRd)) + 1
            ? 12
            : 0) +
          (aiUnit.switchTargetOnProximityOrAssist
            ? (aiUnit.lastAllyAttackerId === enemy.id ? 32 : 0) +
              (gridDistance(aiUnit, enemy) <= 1 ? 18 : 0)
            : 0);

        // Persona-specific target priority, skill preference & PM economy modifiers
        let personaBonus = 0;
        const skillPmCost = getEffectiveSkillPmCost(aiUnit, skill, inRunMode);
        const distToEnemy = gridDistance(aiUnit, enemy);
        const isRangedOrCaster =
          enemy.isRangedWeapon ||
          enemy.weaponRange >= 3 ||
          enemy.profession === 'mage' ||
          enemy.profession === 'acolyte' ||
          enemy.profession === 'archer' ||
          enemy.profession === 'gunslinger' ||
          enemy.monsterSubclass === 'skeleton_necromante';

        if (persona === 'prudent_sentinel') {
          if (enemy.hp <= avgDmg) personaBonus += 34;
          if (isRangedOrCaster) personaBonus += 24;
          if ((skill.pushDistance ?? 0) > 0 && distToEnemy <= 2) personaBonus += 45;
        } else if (persona === 'bold_assaulter') {
          if (distToEnemy <= 2) personaBonus += 24;
          if (enemy.hp <= avgDmg) personaBonus += 22;
          if (!skill.isBasicAttack && avgDmg >= 14) personaBonus += 18;
          if (cleaveExtra > 0) personaBonus += 20;
        } else if (persona === 'protective_bulwark') {
          if (pCtx?.hasActiveThreatToFragile) {
            if (pCtx.threatsToFragile.has(enemy.id)) {
              personaBonus += 52;
              if (hasCc || (skill.pushDistance ?? 0) > 0 || skill.provokeRdPenalty) {
                personaBonus += 44;
              }
            } else if (enemy.hp <= avgDmg) {
              personaBonus += 24;
            } else if (distToEnemy > 2) {
              personaBonus -= 18;
            }
          } else {
            // No fragile ally under threat: finish off weakened or closest enemies decisively!
            if (enemy.hp <= avgDmg) personaBonus += 32;
            if (distToEnemy <= 1) personaBonus += 18;
          }
        } else if (persona === 'relentless_fighter') {
          const isMeleeFront = !enemy.isRangedWeapon && enemy.weaponRange <= 2;
          if (isMeleeFront) personaBonus += 20;
          if (enemy.isBoss || enemy.maxHp >= 60) personaBonus += 18;
          if (
            skill.proneBaseChancePct ||
            skill.stunChancePct ||
            skill.vigSaveOrStun ||
            skill.stripShieldsAndStances ||
            skill.tempPhysicalRdDebuff
          ) {
            personaBonus += 36;
          }
          // Cadenced PM usage: avoid emptying entire reserve on non-lethal / non-boss hit
          if (pmRatio < 0.35 && skillPmCost >= 3 && enemy.hp > avgDmg && !enemy.isBoss) {
            personaBonus -= 22;
          }
        } else if (persona === 'flank_predator') {
          const enemyIsolated = enemies.every(
            (other) => other.id === enemy.id || gridDistance(enemy, other) > 2,
          );
          const enemyBusyWithAlly = allies.some(
            (a) => a.id !== aiUnit.id && gridDistance(a, enemy) <= 1,
          );
          const enemyDisabled =
            enemy.status.prone ||
            enemy.status.stunnedTurns > 0 ||
            (enemy.status.asleepTurns ?? 0) > 0 ||
            enemy.status.paralyzedTurns > 0;
          if (enemyIsolated || enemyBusyWithAlly || enemyDisabled) personaBonus += 30;
          const wantsPoison =
            skill.appliesStatus === 'poisoned' && enemy.status.poisonTurns === 0 && enemy.hp > avgDmg;
          const wantsBleed =
            skill.appliesStatus === 'bleeding' && enemy.status.bleedTurns === 0 && enemy.hp > avgDmg;
          if (wantsPoison || wantsBleed || skill.sandDcPenalty || skill.fleeDebuffAmount) {
            personaBonus += 36;
          }
          if (prev.hitChancePct >= 80) personaBonus += 12;
        } else if (persona === 'tactical_controller') {
          if ((skill.pushDistance ?? 0) > 0 && !enemy.knockbackImmune) {
            personaBonus += 46;
            const dx = Math.sign(enemy.x - aiUnit.x);
            const dz = Math.sign(enemy.z - aiUnit.z);
            const destTile = state.grid[enemy.z + dz]?.[enemy.x + dx];
            if (
              !destTile ||
              !isTilePassable(destTile) ||
              destTile.obstacle === 'pit' ||
              (destTile.fireTurns ?? 0) > 0 ||
              destTile.terrainEffect === 'ice'
            ) {
              personaBonus += 40;
            }
          }
          if (
            skill.appliesStatus === 'slowed' ||
            skill.appliesStatus === 'rooted' ||
            skill.appliesStatus === 'asleep' ||
            skill.appliesStatus === 'silenced' ||
            skill.freezeOrSlowSplit ||
            skill.proneBaseChancePct ||
            skill.stunChancePct
          ) {
            personaBonus += 38 + (getEffectiveSpeed(enemy) >= 4 ? 18 : 0);
          }
        } else if (persona === 'area_bombardier') {
          if (cleaveExtra > 0) personaBonus += 36;
          else if (skillPmCost >= 3 && enemy.hp > avgDmg) personaBonus -= 32;
        } else if (persona === 'elite_hunter') {
          if (pCtx?.eliteTarget?.id === enemy.id) {
            personaBonus += 78;
            if (
              skill.tempPhysicalRdDebuff ||
              skill.ignoresPhysicalRd ||
              skill.rdSubtraction ||
              skill.ignoreRdPct ||
              skill.fleeDebuffAmount
            ) {
              personaBonus += 34;
            }
          } else if (enemy.hp <= avgDmg && skillPmCost <= 1) {
            // Cleanly eliminate 1-hit minions with cheap/basic attack without wasting PM
            personaBonus += 24;
          } else if (pCtx?.eliteTarget && skillPmCost >= 2) {
            // Save heavy PM exclusively for the primary elite threat
            personaBonus -= 36;
          }
        } else if (persona === 'combat_supporter') {
          const enemyWeakened =
            enemy.hp < enemy.maxHp * 0.78 || unitHasIncapacitatingDebuff(enemy);
          if (enemyWeakened) personaBonus += 30;
          if (hasCc || skill.tempPhysicalRdDebuff) personaBonus += 18;
        }

        // Seguidor: strong focus-fire priority on the Leader's current target (or enemies engaging the Leader)
        if (pCtx?.leaderFocusTarget) {
          if (enemy.id === pCtx.leaderFocusTarget.id) {
            personaBonus += 62;
          } else if (pCtx.leaderAlly && gridDistance(enemy, pCtx.leaderAlly) <= 2) {
            personaBonus += 16;
          }
        }

        // Balanced Squad Tactical Layer (Blue allied heroes ONLY — complements archetype on emergencies & opportunities)
        let teamBonus = 0;
        let teamActionReason: string | undefined;
        const team = pCtx?.team;
        if (team) {
          const enemyTurns = team.turnsUntilAct.get(enemy.id) ?? 99;
          const threatInfo = team.threatToEndangered.get(enemy.id);
          const willKill = enemy.hp <= avgDmg;

          // Pillar 1: Protect & Rescue endangered allies
          if (threatInfo) {
            const rescueScale = persona === 'elite_hunter' && pCtx?.eliteTarget?.id !== enemy.id && !willKill && !hasCc ? 0.55 : 1;
            const rescueVal =
              (20 +
                (threatInfo.actsBeforeAlly ? 14 : 0) +
                (willKill ? 20 : 0) +
                (hasCc || (skill.pushDistance ?? 0) > 0 ? 18 : 0)) *
              rescueScale;
            teamBonus += rescueVal;
            if (rescueVal >= 26) {
              teamActionReason = willKill
                ? `Abatendo ${enemy.name} para salvar ${threatInfo.allyName}`
                : hasCc || (skill.pushDistance ?? 0) > 0
                  ? `Contendo ${enemy.name} que ameaça ${threatInfo.allyName}`
                  : `Interceptando ${enemy.name} para aliviar pressão em ${threatInfo.allyName}`;
            }
          }

          // Pillar 2: Collective Focus Fire, Initiative Kill Urgency & Anti-Overkill PM Economy
          if (willKill && enemyTurns <= 2) {
            teamBonus += 18;
            if (!teamActionReason) {
              teamActionReason = `Foco coordenado para abater ${enemy.name} antes do turno dele`;
            }
          } else if (willKill && enemyTurns <= 4) {
            teamBonus += 10;
          }

          if (team.teamFocusTarget?.id === enemy.id) {
            teamBonus += 22;
            if (!teamActionReason && enemy.hp < enemy.maxHp * 0.85) {
              teamActionReason = `Foco conjunto em ${enemy.name} ferido`;
            }
          } else if (team.allyTargetedEnemyIds.has(enemy.id) && enemy.hp < enemy.maxHp * 0.85) {
            teamBonus += 12;
          }
          if (team.engagedByTeammateIds.has(enemy.id)) {
            teamBonus += 18;
            if (!teamActionReason) {
              teamActionReason = `Intervindo contra ${enemy.name} em combate com aliado`;
            }
          }

          // Anti-Overkill: avoid burning expensive PM nukes on almost-dead regular enemies when a cheap hit kills
          if (
            willKill &&
            !enemy.isBoss &&
            skillPmCost >= 2 &&
            enemy.hp <= Math.max(14, avgDmg * 0.45)
          ) {
            teamBonus -= 24;
          }

          // Pillar 3: Debuff Exploitation, Co-Flanking & RD-Shred Setup Synergy
          const exploit = getEnemyDebuffExploitScore(enemy, skill);
          if (exploit.bonus > 0) {
            teamBonus += exploit.bonus;
            if (!teamActionReason && exploit.label) {
              teamActionReason = `Aproveitando sinergia (${exploit.label}) contra ${enemy.name}`;
            }
          }
          if (prev.isFlanking && persona !== 'flank_predator') {
            teamBonus += 12;
            if (!teamActionReason) {
              teamActionReason = `Flanqueio coordenado com aliado contra ${enemy.name}`;
            }
          }
          if (
            skill.tempPhysicalRdDebuff &&
            (enemy.status.corrodedRdTurns ?? 0) === 0 &&
            enemy.physicalRd >= 6 &&
            team.physicalTeammateCount >= 1 &&
            !willKill
          ) {
            teamBonus += 16;
            if (!teamActionReason) {
              teamActionReason = `Reduzindo RD de ${enemy.name} para amplificar dano da equipe`;
            }
          }
        }

        // Sabotage Urgency Override: clear adjacent / in-corridor / ally-threatening monsters BEFORE hitting Eggs & Pupas
        if (pCtx?.sabotageUrgentMonsterIds && pCtx.sabotageUrgentMonsterIds.size > 0) {
          if (pCtx.sabotageUrgentMonsterIds.has(enemy.id)) {
            teamBonus += 75;
            if (!teamActionReason) {
              teamActionReason = `Resolvendo ${enemy.name} no caminho antes dos Ovos/Pupas`;
            }
          } else if (enemy.isSabotageTarget) {
            teamBonus -= 55;
          }
        }

        const score =
          (avgDmg * hitFactor * 3.2 +
            killBonus +
            flankBonus +
            armorPierceBonus +
            cleaveExtra +
            statusBonus +
            packFreezeBonus +
            swoopBonus +
            specialDebuffBonus +
            prev.synergies.length * 7 +
            priorityTargetBonus +
            elemAdjust +
            personaBonus +
            teamBonus) *
          offenseScale;

        if (score > bestScore) {
          bestScore = score;
          bestStep = {
            type: 'skill',
            skillId: skill.id,
            tx: tgt.x,
            tz: tgt.z,
            chosenElement: candElem,
            tacticalReason: teamBonus >= 22 ? teamActionReason : undefined,
          };
        }
      }
    }
  }

  // I. Offensive Dash Collision (Corrida & Salto — 0 PA collision + push)
  for (const skill of skills) {
    if (skill.targetType !== 'dash_tile' || !skill.isDashCollision) continue;
    for (const enemy of enemies) {
      const tgt = getClosestFootprintTilePair(aiUnit, enemy).to;
      const prev = getSkillPreview(state, aiUnit, skill, tgt.x, tgt.z, options);
      if (!prev.valid) continue;
      const avgDmg = prev.expectedDamageAvg ?? 12;
      const hitFactor = prev.hitChancePct / 100;
      const killBonus = enemy.hp <= avgDmg ? 44 : 0;
      const freePaBonus = skill.paCost <= 1 ? 20 : 0;
      const dashPersonaAdj =
        persona === 'bold_assaulter'
          ? 30
          : persona === 'prudent_sentinel' || persona === 'pure_medic'
            ? -80
            : persona === 'protective_bulwark' &&
                pCtx?.hasActiveThreatToFragile &&
                !pCtx.threatsToFragile.has(enemy.id)
              ? -45
              : 0;
      const dashLeaderBonus =
        pCtx?.leaderFocusTarget?.id === enemy.id ? 28 : 0;
      const dashThreat = pCtx?.team?.threatToEndangered.get(enemy.id);
      const dashTeamBonus =
        (dashThreat ? 26 : 0) + (pCtx?.team?.teamFocusTarget?.id === enemy.id ? 16 : 0);
      const score =
        (avgDmg * hitFactor * 3.0 +
          killBonus +
          freePaBonus +
          10 +
          dashPersonaAdj +
          dashLeaderBonus +
          dashTeamBonus) *
        offenseScale;
      if (score > bestScore) {
        bestScore = score;
        bestStep = {
          type: 'skill',
          skillId: skill.id,
          tx: tgt.x,
          tz: tgt.z,
          tacticalReason: dashThreat
            ? `Avançando contra ${enemy.name} para proteger ${dashThreat.allyName}`
            : undefined,
        };
      }
    }
  }

  return bestStep ? { step: bestStep, score: bestScore } : null;
}

function findBestApproachDashTile(
  state: GameState,
  aiUnit: CombatUnit,
  skill: SkillDefinition,
  enemies: CombatUnit[],
  options?: SkillExecutionOptions,
): GridCoord | null {
  const mapW = state.mapWidth ?? state.grid[0]?.length ?? state.mapSize;
  const mapH = state.mapHeight ?? state.grid.length ?? state.mapSize;
  const maxDash = skill.dashRange ?? getEffectiveSkillRange(aiUnit, skill);
  const bfsMap = buildBfsDistanceFromEnemies(state, aiUnit, enemies);
  const curDist = bfsMap[aiUnit.z]?.[aiUnit.x] ?? enemies.reduce((m, e) => Math.min(m, gridDistance(aiUnit, e)), Infinity);
  let bestCoord: GridCoord | null = null;
  let bestDist = curDist;

  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];
  for (const [dx, dz] of dirs) {
    for (let step = 1; step <= maxDash; step++) {
      const tx = aiUnit.x + dx * step;
      const tz = aiUnit.z + dz * step;
      if (tx < 0 || tx >= mapW || tz < 0 || tz >= mapH) break;
      if ((state.grid[tz][tx].fireTurns ?? 0) > 0 && !aiUnit.canFly) continue;
      const prev = getSkillPreview(state, aiUnit, skill, tx, tz, options);
      if (!prev.valid) continue;
      const nextDist = bfsMap[tz]?.[tx] ?? enemies.reduce((m, e) => Math.min(m, gridDistance({ x: tx, z: tz }, e)), Infinity);
      if (nextDist < bestDist) {
        bestDist = nextDist;
        bestCoord = { x: tx, z: tz };
      }
    }
  }
  return bestCoord;
}

function findBestFlankTeleportTile(
  state: GameState,
  aiUnit: CombatUnit,
  skill: SkillDefinition,
  enemies: CombatUnit[],
  options?: SkillExecutionOptions,
): { coord: GridCoord; adjacentToFragile: boolean; score: number } | null {
  if (enemies.length === 0) return null;
  const mapW = state.mapWidth ?? state.grid[0]?.length ?? state.mapSize;
  const mapH = state.mapHeight ?? state.grid.length ?? state.mapSize;
  const maxRange = skill.dashRange ?? getEffectiveSkillRange(aiUnit, skill);
  const fpSize = aiUnit.footprintSize ?? 1;

  const rankedByFragility = [...enemies].sort((a, b) => {
    const aPunish =
      aiUnit.switchTargetOnProximityOrAssist && aiUnit.lastAllyAttackerId === a.id ? -120 : 0;
    const bPunish =
      aiUnit.switchTargetOnProximityOrAssist && aiUnit.lastAllyAttackerId === b.id ? -120 : 0;
    return (
      a.hp + a.physicalRd * 4 + a.magicRd * 3 + aPunish -
      (b.hp + b.physicalRd * 4 + b.magicRd * 3 + bPunish)
    );
  });
  const fragileTarget = rankedByFragility[0];
  const curDistToFragile = gridDistance(aiUnit, fragileTarget);
  const curMinDist = enemies.reduce((m, e) => Math.min(m, gridDistance(aiUnit, e)), Infinity);

  let best: { coord: GridCoord; adjacentToFragile: boolean; score: number } | null = null;

  for (let z = 0; z < mapH; z++) {
    for (let x = 0; x < mapW; x++) {
      const distFromSelf = Math.abs(x - aiUnit.x) + Math.abs(z - aiUnit.z);
      if (distFromSelf < 1 || distFromSelf > maxRange) continue;
      if (!aiUnit.canFly) {
        let hitsFire = false;
        for (let fz = 0; fz < fpSize && !hitsFire; fz++) {
          for (let fx = 0; fx < fpSize; fx++) {
            if ((state.grid[z + fz]?.[x + fx]?.fireTurns ?? 0) > 0) {
              hitsFire = true;
              break;
            }
          }
        }
        if (hitsFire) continue;
      }
      const prev = getSkillPreview(state, aiUnit, skill, x, z, options);
      if (!prev.valid) continue;

      const hypotheticalSelf: CombatUnit = { ...aiUnit, x, z };
      const dFragile = gridDistance(hypotheticalSelf, fragileTarget);
      const adjacentToFragile = dFragile === 1;

      let score = 0;
      if (adjacentToFragile) {
        score += 220;
        if (isFlankingTarget(hypotheticalSelf, fragileTarget, state.units)) {
          score += 95;
        }
        const origDx = aiUnit.x - fragileTarget.x;
        const origDz = aiUnit.z - fragileTarget.z;
        const newDx = x - fragileTarget.x;
        const newDz = z - fragileTarget.z;
        if (origDx * newDx + origDz * newDz < 0) {
          score += 55;
        }
        const adjacentEnemies = enemies.filter(
          (e) => gridDistance(hypotheticalSelf, e) === 1,
        ).length;
        score -= Math.max(0, adjacentEnemies - 1) * 18;
      } else {
        const closestAdjEnemy = rankedByFragility.find(
          (e) => gridDistance(hypotheticalSelf, e) === 1,
        );
        if (closestAdjEnemy) {
          const rankIdx = rankedByFragility.indexOf(closestAdjEnemy);
          score += Math.max(95, 165 - rankIdx * 25);
          if (isFlankingTarget(hypotheticalSelf, closestAdjEnemy, state.units)) {
            score += 60;
          }
        } else {
          const nextMinDist = enemies.reduce(
            (m, e) => Math.min(m, gridDistance(hypotheticalSelf, e)),
            Infinity,
          );
          if (dFragile < curDistToFragile) {
            score += (curDistToFragile - dFragile) * 26;
          } else if (nextMinDist < curMinDist) {
            score += (curMinDist - nextMinDist) * 24;
          } else {
            continue;
          }
        }
      }

      if (!best || score > best.score) {
        best = { coord: { x, z }, adjacentToFragile, score };
      }
    }
  }

  return best;
}

function findBestEscapeDashTile(
  state: GameState,
  aiUnit: CombatUnit,
  skill: SkillDefinition,
  enemies: CombatUnit[],
  options?: SkillExecutionOptions,
): GridCoord | null {
  const mapW = state.mapWidth ?? state.grid[0]?.length ?? state.mapSize;
  const mapH = state.mapHeight ?? state.grid.length ?? state.mapSize;
  const maxDash = skill.dashRange ?? getEffectiveSkillRange(aiUnit, skill);
  const curMinDist = enemies.reduce((m, e) => Math.min(m, gridDistance(aiUnit, e)), Infinity);
  let bestCoord: GridCoord | null = null;
  let bestScore = curMinDist * 10 + 1;

  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];
  for (const [dx, dz] of dirs) {
    for (let step = 1; step <= maxDash; step++) {
      const tx = aiUnit.x + dx * step;
      const tz = aiUnit.z + dz * step;
      if (tx < 0 || tx >= mapW || tz < 0 || tz >= mapH) break;
      if ((state.grid[tz][tx].fireTurns ?? 0) > 0 && !aiUnit.canFly) continue;
      const prev = getSkillPreview(state, aiUnit, skill, tx, tz, options);
      if (!prev.valid) continue;
      const minDist = enemies.reduce((m, e) => Math.min(m, gridDistance({ x: tx, z: tz }, e)), Infinity);
      let score = minDist * 10;
      if (isAdjacentToCover(state.grid, state.mapSize, tx, tz)) score += 6;
      if (score > bestScore) {
        bestScore = score;
        bestCoord = { x: tx, z: tz };
      }
    }
  }
  return bestCoord;
}

function findRetreatDestination(
  state: GameState,
  aiUnit: CombatUnit,
  enemies: CombatUnit[],
  availMove: number,
  urgentFlee = false,
): GridCoord | null {
  const reachable = computeReachableTiles(
    state.grid,
    state.mapSize,
    state.units,
    aiUnit,
    availMove,
    state.weather,
  );
  if (reachable.size === 0) return null;

  const currentMinDist = enemies.reduce(
    (m, e) => Math.min(m, gridDistance(aiUnit, e)),
    Infinity,
  );
  const curCoverBonus = isAdjacentToCover(state.grid, state.mapSize, aiUnit.x, aiUnit.z) ? 6 : 0;
  let bestCoord: GridCoord | null = null;
  let bestScore = currentMinDist * 10 + (urgentFlee ? curCoverBonus + 1 : 4);

  for (const [key] of reachable.entries()) {
    const [xs, zs] = key.split(',').map(Number);
    if ((state.grid[zs][xs].fireTurns ?? 0) > 0 && !aiUnit.canFly) continue;
    const minDist = enemies.reduce(
      (m, e) => Math.min(m, gridDistance({ x: xs, z: zs }, e)),
      Infinity,
    );
    let score = minDist * 10;
    if (isAdjacentToCover(state.grid, state.mapSize, xs, zs)) score += 6;
    if (state.grid[zs][xs].elevation === 1) score += 4;
    if (urgentFlee) {
      // Bonus for breaking direct Line of Sight from enemies when fleeing at <= 10% HP
      const exposedCount = enemies.filter(
        (e) =>
          evaluateLineOfSightAndCover(
            state.grid,
            state.mapSize,
            state.units,
            e.x,
            e.z,
            xs,
            zs,
          ).hasLoS,
      ).length;
      score -= exposedCount * 4;
    }
    if (score > bestScore) {
      bestScore = score;
      bestCoord = { x: xs, z: zs };
    }
  }
  return bestCoord;
}

function buildBfsDistanceFromCoords(
  state: GameState,
  aiUnit: CombatUnit,
  targets: GridCoord[],
): number[][] {
  const width = state.mapWidth ?? state.grid[0]?.length ?? state.mapSize;
  const height = state.mapHeight ?? state.grid.length ?? state.mapSize;
  const distGrid: number[][] = Array.from({ length: height }, () =>
    Array(width).fill(Infinity),
  );
  const queue: GridCoord[] = [];
  for (const t of targets) {
    if (t.x >= 0 && t.x < width && t.z >= 0 && t.z < height && distGrid[t.z][t.x] > 0) {
      distGrid[t.z][t.x] = 0;
      queue.push({ x: t.x, z: t.z });
    }
  }
  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];
  let head = 0;
  while (head < queue.length) {
    const cur = queue[head++];
    const curD = distGrid[cur.z][cur.x];
    for (const [dx, dz] of dirs) {
      const nx = cur.x + dx;
      const nz = cur.z + dz;
      if (nx < 0 || nx >= width || nz < 0 || nz >= height) continue;
      if (distGrid[nz][nx] <= curD + 1) continue;
      const tile = state.grid[nz][nx];
      const passable =
        aiUnit.incorporeal ||
        (aiUnit.canFly ? isTileFlyableOver(tile) : isTilePassable(tile));
      if (!passable) continue;
      distGrid[nz][nx] = curD + 1;
      queue.push({ x: nx, z: nz });
    }
  }
  return distGrid;
}

function findBestMoveDestination(
  state: GameState,
  aiUnit: CombatUnit,
  enemies: CombatUnit[],
  allies: CombatUnit[],
  availMove: number,
  immediateAct: { step: AiStep; score: number } | null,
  options?: SkillExecutionOptions,
  pCtx?: PersonaTacticalContext,
): (GridCoord & { tacticalReason?: string }) | null {
  const rawReachable = computeReachableTiles(
    state.grid,
    state.mapSize,
    state.units,
    aiUnit,
    availMove,
    state.weather,
  );
  const reachable = filterReachableTilesForTaunt(state, aiUnit, rawReachable);
  if (reachable.size === 0) return null;

  const taunter = getActiveTaunter(state, aiUnit);
  const persona = pCtx?.persona;

  const inRunMode = Boolean(options?.inRunMode);
  const hasBossTarget = enemies.some((e) => e.isBoss);
  const bfsMap = buildBfsDistanceFromEnemies(state, aiUnit, enemies);
  const skills = getUnitSkillsForCombatUnit(aiUnit, inRunMode).filter(
    (s) =>
      !NON_OFFENSIVE_SELF_IDS.has(s.id) &&
      canAiAffordSkillGold(s, options) &&
      (s.id !== 'merchant_mammonite' || hasBossTarget),
  );
  const isRanged = isUnitPrimarilyRanged(aiUnit, inRunMode);
  const isMelee = !isRanged;
  const offensiveRangeSkills = skills.filter(
    (s) => s.targetType !== 'dash_tile' && Boolean(s.damageKind || s.healBase),
  );
  const maxSkillRange = Math.max(
    aiUnit.weaponRange,
    ...offensiveRangeSkills.map((s) => getEffectiveSkillRange(aiUnit, s)),
  );
  const supportReachRange = Math.max(
    3,
    ...skills
      .filter((s) =>
        Boolean(s.healBase || s.blessingStatBonus || s.agiUpBonus || s.warcryDmgBonus),
      )
      .map((s) => getEffectiveSkillRange(aiUnit, s)),
  );
  const isSupportPersona = persona === 'pure_medic' || persona === 'combat_supporter';
  const otherAlliesList = allies.filter((a) => a.id !== aiUnit.id);
  const majoritySupportGroup =
    pCtx?.majorityAllies && pCtx.majorityAllies.length > 0
      ? pCtx.majorityAllies.filter((a) => a.id !== aiUnit.id)
      : otherAlliesList;
  const supportGroupBfsMap =
    isSupportPersona && majoritySupportGroup.length > 0
      ? buildBfsDistanceFromCoords(
          state,
          aiUnit,
          majoritySupportGroup.map((a) => ({ x: a.x, z: a.z })),
        )
      : null;
  const urgentPatientBfsMap =
    isSupportPersona && pCtx?.urgentHealTarget && pCtx.urgentHealTarget.id !== aiUnit.id
      ? buildBfsDistanceFromCoords(state, aiUnit, [
          { x: pCtx.urgentHealTarget.x, z: pCtx.urgentHealTarget.z },
        ])
      : null;
  const curGroupBfsDist = supportGroupBfsMap
    ? (supportGroupBfsMap[aiUnit.z]?.[aiUnit.x] ?? Infinity)
    : 0;
  const curAlliesInSupportReach = majoritySupportGroup.filter(
    (a) => gridDistance(aiUnit, a) <= supportReachRange,
  ).length;
  const supportNeedsToCatchUp =
    isSupportPersona &&
    majoritySupportGroup.length > 0 &&
    !pCtx?.isCleanupPhase &&
    (curAlliesInSupportReach < Math.ceil(majoritySupportGroup.length / 2) ||
      curGroupBfsDist > Math.min(4, supportReachRange));

  const idealDist =
    persona === 'prudent_sentinel'
      ? Math.max(4, maxSkillRange)
      : persona === 'bold_assaulter'
        ? 1
        : persona === 'tactical_controller'
          ? Math.min(4, Math.max(3, maxSkillRange - 1))
          : persona === 'area_bombardier'
            ? Math.max(4, maxSkillRange)
            : isMelee
              ? 1
              : Math.min(5, Math.max(3, maxSkillRange - 1));

  const paAfterMove = aiUnit.pa;
  const affordableAttackRange = Math.max(
    0,
    ...offensiveRangeSkills
      .filter(
        (s) =>
          s.paCost <= paAfterMove &&
          getEffectiveSkillPmCost(aiUnit, s, inRunMode) <= aiUnit.pm &&
          canAiAffordSkillGold(s, options) &&
          (aiUnit.cooldowns[s.id] ?? 0) === 0,
      )
      .map((s) => getEffectiveSkillRange(aiUnit, s)),
  );

  const mapW = state.mapWidth ?? state.grid[0]?.length ?? state.mapSize;
  const mapH = state.mapHeight ?? state.grid.length ?? state.mapSize;

  const scoreTile = (tx: number, tz: number, distMoved: number): number => {
    let score = 0;

    if ((state.grid[tz][tx].fireTurns ?? 0) > 0 && !aiUnit.canFly) {
      score -= 40;
    }

    // Never stand directly on top of an intact Sabotage core tile (blocks allies from targeting it)
    if (
      aiUnit.team === 'blue' &&
      state.contractRuntime?.kind === 'sabotage' &&
      state.contractRuntime.sabotageTargets?.some(
        (t) => !t.destroyed && t.hp > 0 && t.x === tx && t.z === tz,
      )
    ) {
      score -= 220;
    }

    const candidateAt = { x: tx, z: tz, footprintSize: aiUnit.footprintSize };
    let minEnemyDist = Infinity;
    let bestTarget: CombatUnit | null = null;
    for (const e of enemies) {
      const d = gridDistance(candidateAt, e);
      if (d < minEnemyDist) {
        minEnemyDist = d;
        bestTarget = e;
      }
    }

    const bfsDist = bfsMap[tz]?.[tx] ?? minEnemyDist;
    const effectivePathDist = Number.isFinite(bfsDist) ? bfsDist : minEnemyDist + 4;
    const adjEnemyCount = enemies.filter((e) => gridDistance(candidateAt, e) <= 1).length;
    const meleeCanReachHere = enemies.some(
      (e) =>
        !e.isRangedWeapon &&
        e.weaponRange <= 2 &&
        !allies.some((a) => a.id !== aiUnit.id && gridDistance(a, e) <= 1) &&
        gridDistance(candidateAt, e) <= Math.max(2, getEffectiveSpeed(e) + 1),
    );

    if (taunter) {
      if (isMelee) {
        score -= Math.abs(effectivePathDist - 1) * 16;
        if (minEnemyDist <= 1) score += 30;
      } else {
        score -= Math.max(0, effectivePathDist - maxSkillRange) * 18;
        if (minEnemyDist <= maxSkillRange) score += 24;
      }
    } else if (persona === 'prudent_sentinel') {
      if (isMelee) {
        // Melee fallback for Prudent Sentinel: cautious hit-and-run & isolated targets instead of fleeing forever
        score -= Math.abs(effectivePathDist - 1) * 12;
        if (minEnemyDist <= 1 && adjEnemyCount <= 1) score += 24;
        if (adjEnemyCount >= 2) score -= 45;
      } else {
        // Maximize distance within weapon/skill range; avoid unengaged melee threats without abandoning firing range
        score -= Math.abs(minEnemyDist - idealDist) * 8;
        if (minEnemyDist > maxSkillRange) {
          score -= (minEnemyDist - maxSkillRange) * 14;
        }
        if (minEnemyDist <= 1) score -= 95;
        else if (meleeCanReachHere) score -= 24;
        else if (minEnemyDist >= Math.max(3, maxSkillRange - 1) && minEnemyDist <= maxSkillRange) {
          score += 32;
        }
      }
    } else if (persona === 'bold_assaulter') {
      // Charge straight into closest enemy or densest cluster; ignore cover caution
      score -= Math.abs(effectivePathDist - 1) * 20;
      if (minEnemyDist <= 1) score += 48;
      else if (minEnemyDist === 2) score += 22;
      if (pCtx?.denseClusterCenter) {
        const dCluster = gridDistance({ x: tx, z: tz }, pCtx.denseClusterCenter);
        score -= dCluster * 5;
      }
    } else if (persona === 'protective_bulwark') {
      if (pCtx?.hasActiveThreatToFragile && pCtx.fragileAlly) {
        // MODE A — Active Threat: Escort fragile ally (1-2 tiles) & physically interpose
        const dFragile = gridDistance({ x: tx, z: tz }, pCtx.fragileAlly);
        if (dFragile >= 1 && dFragile <= 2) score += 56;
        else if (dFragile === 3) score += 14;
        else score -= dFragile * 16;

        const closestThreat = enemies
          .filter((e) => pCtx.threatsToFragile.has(e.id))
          .sort(
            (a, b) =>
              gridDistance(a, pCtx.fragileAlly!) - gridDistance(b, pCtx.fragileAlly!),
          )[0];
        if (closestThreat && dFragile <= 2) {
          const allyToThreat = gridDistance(pCtx.fragileAlly, closestThreat);
          const tileToThreat = gridDistance({ x: tx, z: tz }, closestThreat);
          if (tileToThreat < allyToThreat) {
            score += 40;
          }
          if (tileToThreat <= 1) score += 26;
        }
      } else {
        // MODE B — No Active Threat / Cleanup / Fleeing Enemy / Solo: Vanguard Pursuit!
        // Advance aggressively to intercept and eliminate remaining enemies so combat never stalls!
        if (isMelee) {
          score -= Math.abs(effectivePathDist - 1) * 18;
          if (minEnemyDist <= 1) score += 42;
        } else {
          score -= Math.abs(minEnemyDist - Math.max(3, maxSkillRange - 1)) * 10;
        }
        // When guarding a specifically chosen ward, maintain close formation while advancing
        if (pCtx?.explicitWardAlly) {
          const dWard = gridDistance({ x: tx, z: tz }, pCtx.explicitWardAlly);
          if (dWard >= 1 && dWard <= 2) score += 24;
          else if (dWard > 2) score -= (dWard - 2) * 8;
        }
      }
    } else if (persona === 'relentless_fighter') {
      // March to vanguard & lock down multiple enemies on the grid
      score -= Math.abs(effectivePathDist - 1) * 16;
      if (minEnemyDist <= 1) score += 34;
      if (adjEnemyCount >= 2) score += adjEnemyCount * 22;
    } else if (persona === 'flank_predator') {
      // Hug edges/obstacles, seek flank/backstab tiles, never get surrounded by 2+ enemies
      if (isMelee) {
        score -= Math.abs(effectivePathDist - 1) * 13;
      } else {
        score -= Math.abs(minEnemyDist - Math.max(3, maxSkillRange - 1)) * 7;
      }
      if (adjEnemyCount >= 2) score -= 50;
      const nearEdge = tx <= 1 || tx >= mapW - 2 || tz <= 1 || tz >= mapH - 2;
      if (nearEdge) score += 10;
      if (isAdjacentToCover(state.grid, state.mapSize, tx, tz)) score += 16;
    } else if (persona === 'tactical_controller') {
      // Strategic mid-range with wide sightlines across corridors
      if (isMelee) {
        score -= Math.abs(effectivePathDist - 1) * 13;
      } else {
        score -= Math.abs(minEnemyDist - idealDist) * 10;
        if (minEnemyDist <= 1) score -= 54;
        else if (minEnemyDist >= 3 && minEnemyDist <= 5) score += 26;
      }
    } else if (persona === 'area_bombardier') {
      // Safe rear with clean AoE firing lane onto densest enemy cluster (or safe attack range if dispersed)
      if (!isMelee) {
        if (minEnemyDist <= 1) score -= 85;
        else if (minEnemyDist === 2) score -= 42;
        else if (minEnemyDist >= 4 && minEnemyDist <= Math.max(5, maxSkillRange)) score += 28;
      } else {
        score -= Math.abs(effectivePathDist - 1) * 14;
      }
      if (pCtx?.denseClusterCenter) {
        const dCluster = gridDistance({ x: tx, z: tz }, pCtx.denseClusterCenter);
        if (dCluster <= maxSkillRange && dCluster >= 3) {
          const losC = evaluateLineOfSightAndCover(
            state.grid,
            state.mapSize,
            state.units,
            tx,
            tz,
            pCtx.denseClusterCenter.x,
            pCtx.denseClusterCenter.z,
          );
          if (losC.hasLoS) score += 48;
        } else {
          score -= Math.max(0, dCluster - maxSkillRange) * 10;
        }
      } else if (minEnemyDist > maxSkillRange) {
        // No cluster & enemies out of range: advance smoothly into safe firing lane
        score -= effectivePathDist * 7;
      }
    } else if (persona === 'elite_hunter' && pCtx?.eliteTarget) {
      // Ideal distance to eliteTarget while minimizing exposure to secondary enemies
      const dElite = gridDistance({ x: tx, z: tz }, pCtx.eliteTarget);
      const desiredEliteDist = isMelee ? 1 : Math.min(5, Math.max(3, maxSkillRange));
      score -= Math.abs(dElite - desiredEliteDist) * 14;
      if (dElite <= maxSkillRange) {
        const losE = evaluateLineOfSightAndCover(
          state.grid,
          state.mapSize,
          state.units,
          tx,
          tz,
          pCtx.eliteTarget.x,
          pCtx.eliteTarget.z,
        );
        if (losE.hasLoS) score += 38;
      }
      const nearMinions = enemies.filter(
        (e) => e.id !== pCtx.eliteTarget!.id && gridDistance({ x: tx, z: tz }, e) <= 2,
      ).length;
      score -= nearMinions * 20;
    } else if (persona === 'pure_medic') {
      if (pCtx?.urgentHealTarget && pCtx.urgentHealTarget.id !== aiUnit.id) {
        // Walk into heal range of the wounded ally using real BFS pathing around obstacles!
        const dPatient = gridDistance({ x: tx, z: tz }, pCtx.urgentHealTarget);
        const patientBfs = urgentPatientBfsMap?.[tz]?.[tx] ?? dPatient;
        const healRange = Math.max(
          2,
          ...skills.filter((s) => Boolean(s.healBase)).map((s) => getEffectiveSkillRange(aiUnit, s)),
        );
        if (dPatient <= healRange) score += 68;
        else score -= patientBfs * 22;
        if (minEnemyDist <= 1) score -= 55;
      } else if (pCtx?.isCleanupPhase || !pCtx?.hasOtherAllies) {
        // Anti-stalemate cleanup: team is healthy & enemies are nearly defeated, help finish safely!
        if (isMelee) {
          score -= Math.abs(effectivePathDist - 1) * 16;
          if (minEnemyDist <= 1) score += 32;
        } else {
          const safeAttackDist = Math.max(3, maxSkillRange);
          score -= Math.abs(minEnemyDist - safeAttackDist) * 10;
          if (minEnemyDist > safeAttackDist) score -= effectivePathDist * 6;
          if (minEnemyDist <= 1) score -= 48;
        }
      } else {
        // Normal & opening support phase: stay close to the majority of living allies at a safe distance!
        const groupBfs = supportGroupBfsMap?.[tz]?.[tx] ?? 0;
        if (Number.isFinite(groupBfs)) {
          if (groupBfs > 2) {
            score -= (groupBfs - 2) * 22;
          } else if (groupBfs >= 1 && groupBfs <= 2) {
            score += 24;
          }
        }
        if (pCtx?.allyCentroid) {
          const dCenter =
            Math.abs(tx - pCtx.allyCentroid.x) + Math.abs(tz - pCtx.allyCentroid.z);
          score -= dCenter * 6;
        }
        const alliesInReach = otherAlliesList.filter(
          (a) => gridDistance({ x: tx, z: tz }, a) <= supportReachRange,
        ).length;
        score += alliesInReach * 24;
        if (minEnemyDist <= 1) score -= 95;
        else if (minEnemyDist === 2) score -= 48;
        else if (minEnemyDist >= 3) score += 20;
      }
    } else if (persona === 'combat_supporter') {
      if (pCtx?.hasCriticalAlly && pCtx.urgentHealTarget && pCtx.urgentHealTarget.id !== aiUnit.id) {
        // Interrupt midline pressure to reach critically injured ally (< 35% HP) via BFS!
        const dPatient = gridDistance({ x: tx, z: tz }, pCtx.urgentHealTarget);
        const patientBfs = urgentPatientBfsMap?.[tz]?.[tx] ?? dPatient;
        const healRange = Math.max(
          2,
          ...skills.filter((s) => Boolean(s.healBase)).map((s) => getEffectiveSkillRange(aiUnit, s)),
        );
        if (dPatient <= healRange) score += 68;
        else score -= patientBfs * 20;
      } else {
        // Midline support: stay close to the majority/frontline allies so buffs & heals are always ready
        const groupBfs = supportGroupBfsMap?.[tz]?.[tx] ?? 0;
        if (Number.isFinite(groupBfs) && groupBfs > 3) {
          score -= (groupBfs - 3) * 18;
        }
        const alliesInReach = otherAlliesList.filter(
          (a) => gridDistance({ x: tx, z: tz }, a) <= supportReachRange,
        ).length;
        score += alliesInReach * 16;
        if (pCtx && pCtx.frontlineAllies.length > 0 && !pCtx.isCleanupPhase) {
          const dFront = pCtx.frontlineAllies.reduce(
            (m, a) => Math.min(m, gridDistance({ x: tx, z: tz }, a)),
            Infinity,
          );
          if (dFront >= 1 && dFront <= 2) score += 28;
          else if (dFront > 3) score -= dFront * 8;
        }
        if (isRanged && minEnemyDist <= 1) score -= 36;
        else score -= Math.abs(effectivePathDist - (isMelee ? 1 : Math.min(4, maxSkillRange))) * 8;
      }
    } else if (isMelee) {
      score -= Math.abs(effectivePathDist - 1) * 16;
      if (minEnemyDist <= 1) score += 30;
      if (
        (aiUnit.profession === 'swordsman' || aiUnit.profession === 'taekwon') &&
        distMoved >= 3 &&
        minEnemyDist <= 1
      ) {
        score += 14;
      }
    } else {
      // Default Cautious Ranged spatial scoring
      const minMeleeDist = enemies
        .filter((e) => !e.isRangedWeapon && e.weaponRange <= 2)
        .reduce((m, e) => Math.min(m, gridDistance({ x: tx, z: tz }, e)), Infinity);
      score -= Math.abs(minEnemyDist - idealDist) * 8;
      if (minEnemyDist <= 1) score -= 64;
      else if (minMeleeDist === 2) score -= 28;
      else if (meleeCanReachHere) score -= 12;
      else if (minEnemyDist >= 3 && minEnemyDist <= Math.max(4, maxSkillRange) + 2) {
        score += 18;
      }
      score -= Math.max(0, effectivePathDist - minEnemyDist) * 2;
    }

    // Seguidor proximity cohesion: strongly prefer staying close to the chosen Leader (1-3 tiles)
    // while aligning attack range on the Leader's focus target.
    if (pCtx?.leaderAlly) {
      const dLeader = gridDistance({ x: tx, z: tz }, pCtx.leaderAlly);
      if (dLeader >= 1 && dLeader <= 2) {
        score += 54;
      } else if (dLeader === 3) {
        score += 24;
      } else {
        score -= (dLeader - 3) * 18;
      }
      if (pCtx.leaderFocusTarget) {
        const dFocus = gridDistance({ x: tx, z: tz }, pCtx.leaderFocusTarget);
        const desiredFocusDist = isMelee ? 1 : Math.min(5, Math.max(2, maxSkillRange));
        if (dFocus <= maxSkillRange && (!isRanged || dFocus >= 2)) {
          score += 26;
        } else {
          score -= Math.abs(dFocus - desiredFocusDist) * 7;
        }
      }
    }

    const tileHere = state.grid[tz][tx];
    if (tileHere.elevation > 0) {
      const elevMult =
        persona === 'prudent_sentinel'
          ? 24
          : persona === 'tactical_controller' || persona === 'area_bombardier'
            ? 18
            : isRanged
              ? 14
              : 10;
      score += tileHere.elevation * elevMult * (supportNeedsToCatchUp ? 0.25 : 1);
    }
    if (tileHere.terrainEffect === 'profane_throne' && aiUnit.element === 'Sombrio') {
      score += aiUnit.isBoss ? 22 : 10;
    }

    if (tileHere.terrainEffect === 'ice' && !aiUnit.canFly && !aiUnit.canWalkOnWater) {
      score -= 8;
    }

    if (aiUnit.monsterSubclass === 'angeling') {
      const nearbyAllies = allies.filter(
        (a) => a.id !== aiUnit.id && gridDistance(candidateAt, a) <= 4,
      ).length;
      score += Math.min(28, nearbyAllies * 14);
    }

    let canHitSomeone = false;
    let bestPositionalCombatBonus = 0;
    let visibleEnemiesCount = 0;
    const checkRange = affordableAttackRange > 0 ? affordableAttackRange : maxSkillRange;

    for (const e of enemies) {
      const d = gridDistance({ x: tx, z: tz }, e);
      if (d <= checkRange) {
        const los = evaluateLineOfSightAndCover(
          state.grid,
          state.mapSize,
          state.units,
          tx,
          tz,
          e.x,
          e.z,
        );
        if (los.hasLoS) {
          canHitSomeone = true;
          visibleEnemiesCount += 1;
          let bonus =
            affordableAttackRange > 0
              ? isRanged
                ? 74
                : 34
              : isRanged
                ? 24
                : 16;
          if (los.cover === 'none') bonus += 8;
          if (persona === 'pure_medic' && !pCtx?.isCleanupPhase && pCtx?.hasOtherAllies) {
            bonus *= 0.25;
          }
          if (isRanged && !taunter && persona !== 'bold_assaulter' && d <= 1) {
            bonus = Math.max(0, bonus - 42);
          } else if (
            isRanged &&
            !taunter &&
            persona !== 'bold_assaulter' &&
            d === 2 &&
            !e.isRangedWeapon &&
            !allies.some((a) => a.id !== aiUnit.id && gridDistance(a, e) <= 1)
          ) {
            bonus = Math.max(12, bonus - 14);
          }
          if (d <= 1 && isMelee) {
            const simUnit = { ...aiUnit, x: tx, z: tz };
            if (isFlankingTarget(simUnit, e, state.units)) {
              const coFlankWithAlly = Boolean(pCtx?.team?.engagedByTeammateIds.has(e.id));
              bonus +=
                persona === 'flank_predator'
                  ? 44
                  : coFlankWithAlly
                    ? 24
                    : aiUnit.aiProfile === 'flanker'
                      ? 18
                      : 10;
            }
          }
          if (
            (aiUnit.aiProfile === 'flanker' || persona === 'prudent_sentinel') &&
            (e.profession === 'mage' || e.profession === 'acolyte' || e.profession === 'archer' || e.profession === 'gunslinger')
          ) {
            bonus += 12;
          }
          if (bonus > bestPositionalCombatBonus) bestPositionalCombatBonus = bonus;
        }
      }
    }
    score += bestPositionalCombatBonus;
    if (persona === 'tactical_controller') {
      score += visibleEnemiesCount * 10;
    }

    // Bestiary AI profile spatial preferences
    if (aiUnit.aiProfile === 'pack_cautious' && allies.length > 1) {
      const nearestAllyDist = allies
        .filter((a) => a.id !== aiUnit.id)
        .reduce((m, a) => Math.min(m, gridDistance({ x: tx, z: tz }, a)), Infinity);
      if (nearestAllyDist <= 2) {
        score += 14;
      } else if (nearestAllyDist > 3 && !canHitSomeone) {
        score -= 14;
      }
    }
    if (aiUnit.aiProfile === 'shock_provoker') {
      if (adjEnemyCount >= 2) {
        score += adjEnemyCount * 16;
      }
    }

    const holdingDefensively =
      (persona === 'protective_bulwark' && Boolean(pCtx?.hasActiveThreatToFragile)) ||
      (persona === 'pure_medic' && !pCtx?.isCleanupPhase && Boolean(pCtx?.hasOtherAllies));
    if (!canHitSomeone && bestTarget && !holdingDefensively) {
      if (isRanged && paAfterMove > 0) {
        // Actively move around obstacles and close into firing range whenever no enemy is currently shootable
        score -= 28 + effectivePathDist * 9 + minEnemyDist * 4;
      } else {
        score -= effectivePathDist * (isRanged ? 5 : 6);
      }
    }

    if (isAdjacentToCover(state.grid, state.mapSize, tx, tz)) {
      const coverBonus =
        persona === 'bold_assaulter'
          ? 0
          : persona === 'prudent_sentinel' || persona === 'pure_medic'
            ? 24
            : isMelee
              ? 4
              : 18;
      score += coverBonus * (supportNeedsToCatchUp ? 0.25 : 1);
    }

    const nearTank = allies.find(
      (a) =>
        a.id !== aiUnit.id &&
        (a.hasShield ||
          a.profession === 'swordsman' ||
          a.monsterSubclass === 'orc_guardiao') &&
        gridDistance({ x: tx, z: tz }, a) <= (isRanged ? 3 : 2),
    );
    if (nearTank && persona !== 'bold_assaulter') {
      score += isRanged ? 10 : 5;
    }

    // Balanced Squad Formation & Tactical Positioning (Blue allied heroes ONLY)
    const team = pCtx?.team;
    if (team && !taunter) {
      const selfHpRatio = aiUnit.hp / Math.max(1, aiUnit.maxHp);

      // 0. Sabotage In-Path Monster Engagement: step into range of urgent blockers before rushing past to Eggs/Pupas
      if (pCtx?.sabotageUrgentMonsterIds && pCtx.sabotageUrgentMonsterIds.size > 0) {
        const urgentMonsters = enemies.filter((e) => pCtx.sabotageUrgentMonsterIds!.has(e.id));
        if (urgentMonsters.length > 0) {
          const minUrgentDist = urgentMonsters.reduce(
            (m, e) => Math.min(m, gridDistance({ x: tx, z: tz }, e)),
            Infinity,
          );
          const desiredUrgentRange = isMelee ? 1 : Math.max(2, maxSkillRange);
          if (minUrgentDist <= desiredUrgentRange && (!isRanged || minUrgentDist >= 2)) {
            score += 36;
          } else {
            score -= Math.abs(minUrgentDist - desiredUrgentRange) * 9;
          }
        }
      }

      // 1. Interpose / Peel for critically endangered ally (frontliners / melee)
      if (
        isMelee &&
        selfHpRatio >= 0.42 &&
        persona !== 'protective_bulwark' &&
        team.endangeredAllies.length > 0
      ) {
        const topEndangered = team.endangeredAllies[0];
        if (topEndangered.urgency >= 34 && topEndangered.threatIds.length > 0) {
          const primaryThreat = enemies
            .filter((e) => topEndangered.threatIds.includes(e.id))
            .sort(
              (a, b) =>
                gridDistance(a, topEndangered.ally) - gridDistance(b, topEndangered.ally),
            )[0];
          if (primaryThreat) {
            const dAlly = gridDistance({ x: tx, z: tz }, topEndangered.ally);
            const dThreat = gridDistance({ x: tx, z: tz }, primaryThreat);
            const allyToThreat = gridDistance(topEndangered.ally, primaryThreat);
            if (dAlly <= 2 && dThreat < allyToThreat) {
              score += 24;
            }
            if (dThreat <= 1) {
              score += 14;
            }
          }
        }
      }

      // 2. Wounded hero drifts toward living allied healer reach when safe
      if (selfHpRatio <= 0.55 && team.healerAllies.length > 0) {
        const curHealerDist = team.healerAllies.reduce(
          (m, h) => Math.min(m, gridDistance(aiUnit, h)),
          Infinity,
        );
        const nextHealerDist = team.healerAllies.reduce(
          (m, h) => Math.min(m, gridDistance({ x: tx, z: tz }, h)),
          Infinity,
        );
        if (nextHealerDist <= 4 && minEnemyDist >= (isRanged ? 2 : 1)) {
          score += 16;
        }
        if (nextHealerDist < curHealerDist) {
          score += 8;
        }
      }

      // 3. Backline screening behind allied tanks
      if (isRanged && team.tankAllies.length > 0 && bestTarget) {
        const dSelfTarget = gridDistance({ x: tx, z: tz }, bestTarget);
        const tankScreens = team.tankAllies.some((tk) => {
          const dTankTarget = gridDistance(tk, bestTarget);
          const dSelfTank = gridDistance({ x: tx, z: tz }, tk);
          return dTankTarget < dSelfTarget && dSelfTank >= 1 && dSelfTank <= 4;
        });
        if (tankScreens && minEnemyDist >= 2) {
          score += 14;
        }
      }

      // 4. Anti-isolation guard: avoid reckless solo dives far ahead of the squad into multiple enemies
      if (team.squadCenter && otherAlliesList.length >= 1) {
        const dSquad =
          Math.abs(tx - team.squadCenter.x) + Math.abs(tz - team.squadCenter.z);
        if (dSquad >= 6 && adjEnemyCount >= 3 && selfHpRatio < 0.78) {
          score -= 42;
        } else if (dSquad >= 6 && adjEnemyCount >= 2 && persona !== 'relentless_fighter') {
          score -= 26;
        } else if (dSquad >= 8 && adjEnemyCount >= 1 && persona !== 'flank_predator') {
          score -= 16;
        }
      }

      // 5. Mild anti-AoE clumping nudge next to fragile allies when an AoE boss/caster is alive
      if (team.hasEnemyAoeThreat && !isSupportPersona && persona !== 'protective_bulwark') {
        const clumpedOnFragile = otherAlliesList.some(
          (a) =>
            isFragileAllyRole(a) &&
            !team.endangeredById.has(a.id) &&
            chebyshevDistance({ x: tx, z: tz }, a) <= 1,
        );
        if (clumpedOnFragile) {
          score -= 9;
        }
      }

      // 6. Avoid needlessly stepping inside an unalerted territorial/passive monster's 6-tile alert radius
      //    while marching to fight active enemies
      const wouldAggroPassive = state.units.some(
        (u) =>
          u.alive &&
          u.team !== aiUnit.team &&
          u.isMonster &&
          u.aiProfile === 'territorial' &&
          !u.territorialEngaged &&
          !enemies.some((en) => en.id === u.id) &&
          gridDistance({ x: tx, z: tz }, u) <= 6 &&
          gridDistance(aiUnit, u) > 6,
      );
      if (wouldAggroPassive) {
        score -= 14;
      }
    }

    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        const bt = state.grid[tz + dz]?.[tx + dx];
        if (!bt) continue;
        if (bt.obstacle === 'explosive_barrel' && !bt.destroyed) {
          score -= 14;
        } else if (bt.obstacle === 'pit' && !aiUnit.knockbackImmune) {
          score -= 5;
        }
      }
    }

    return score;
  };

  const currentTileScore = scoreTile(aiUnit.x, aiUnit.z, 0);
  const inertiaThreshold = currentTileScore + (immediateAct ? 2.5 : 1.2);

  let bestCoord: (GridCoord & { tacticalReason?: string }) | null = null;
  let bestScore = inertiaThreshold;

  for (const [key, info] of reachable.entries()) {
    const [xs, zs] = key.split(',').map(Number);
    const s = scoreTile(xs, zs, info.cost);
    if (s > bestScore) {
      bestScore = s;
      bestCoord = { x: xs, z: zs };
    }
  }

  // Attach concise squad tactical reason on notable team-coordinated maneuvers (Blue heroes only)
  if (bestCoord && pCtx?.team && !taunter) {
    const team = pCtx.team;
    const bx = bestCoord.x;
    const bz = bestCoord.z;
    const simAtBest = { ...aiUnit, x: bx, z: bz };

    const coFlankedEnemy = isMelee
      ? enemies.find(
          (e) =>
            gridDistance(simAtBest, e) <= 1 &&
            team.engagedByTeammateIds.has(e.id) &&
            isFlankingTarget(simAtBest, e, state.units) &&
            !(gridDistance(aiUnit, e) <= 1 && isFlankingTarget(aiUnit, e, state.units)),
        )
      : undefined;

    if (coFlankedEnemy) {
      bestCoord.tacticalReason = `Posicionando para flanqueio conjunto contra ${coFlankedEnemy.name}`;
    } else if (
      isMelee &&
      team.endangeredAllies.length > 0 &&
      team.endangeredAllies[0].urgency >= 34 &&
      gridDistance(simAtBest, team.endangeredAllies[0].ally) <= 2 &&
      gridDistance(aiUnit, team.endangeredAllies[0].ally) > 2
    ) {
      bestCoord.tacticalReason = `Interpondo-se para proteger ${team.endangeredAllies[0].ally.name} em risco`;
    } else if (
      aiUnit.hp / Math.max(1, aiUnit.maxHp) <= 0.55 &&
      team.healerAllies.length > 0
    ) {
      const curH = team.healerAllies.reduce((m, h) => Math.min(m, gridDistance(aiUnit, h)), Infinity);
      const nextH = team.healerAllies.reduce((m, h) => Math.min(m, gridDistance(simAtBest, h)), Infinity);
      if (nextH <= 4 && curH > 4) {
        bestCoord.tacticalReason = 'Reagrupando ao alcance do suporte aliado';
      }
    }
  }

  return bestCoord;
}
