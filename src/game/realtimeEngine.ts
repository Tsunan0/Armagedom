import { countConsumablesInBackpack } from './backpack';
import {
  advanceRealtimeRoundCycle,
  canLiberateAdjacentRescueCaptive,
  evaluateRealtimeTerritoriality,
  executeConsumableInCombat,
  executeLiberateRescueCaptiveForUnit,
  executeRealtimeStepMove,
  executeSkill,
  getActiveTaunter,
  getEffectiveSkillCooldown,
  getEffectiveSkillPmCost,
  getEffectiveSkillRange,
  getEffectiveSpeed,
  getSkillPreview,
  getUnitBasicAttackSkill,
  isUnitUntargetable,
  PASSIVE_VISION_RADIUS,
  spawnContractReinforcementWave,
  spawnObjectiveReinforcementWave,
} from './combatEngine';
import { evaluateAllRestrictionsSummary } from './objectives';
import {
  computeCanonicalAttackIntervalSec,
  computeCanonicalCastTimeSec,
} from './canonicalCombat';
import {
  DOCTRINE_COMMITMENT_SEC,
  DOCTRINE_HYSTERESIS_PCT,
  DOCTRINE_PULSE_SEC,
  DOCTRINE_TAG_LABELS,
  evaluateNumericComparator,
  formatDoctrineClauseLabel,
  formatDoctrineRuleSummary,
  resolveDoctrineForUnit,
  unitHasVisibleTag,
} from './doctrine';
import { getElementMultiplier } from './elements';
import { getEnemyArchetypeIdForSpecies, getEnemyArchetypeMeta } from './enemyArchetypes';
import { MAIN_HAND_WEAPONS } from './equipment';
import { getUnitSkillsForCombatUnit, MONSTER_SUBCLASSES } from './monsters';
import {
  getClosestFootprintTile,
  getSurroundingRingCoordsForUnit,
  getUnitFootprintSize,
  getUnitOccupiedTiles,
  gridDistance,
  isTargetWithinAttackRange,
  isTilePassableForUnit,
  unitGridDistance,
} from './pathfinding';
import {
  AutoPauseTriggerEvent,
  CombatLogEntry,
  CombatUnit,
  CombatUnitTagEntry,
  ConsumableId,
  DoctrineActionStateFilter,
  DoctrineCompareMetric,
  DoctrineConditionClause,
  DoctrineConditionId,
  DoctrineManualTagId,
  DoctrineRule,
  DoctrineStance,
  DoctrineStanceIndex,
  DoctrineStatusFilter,
  DoctrineTagId,
  DoctrineTargetPriority,
  ElementType,
  EnemyDoctrineArchetypeId,
  GameState,
  GridCoord,
  IntentOverlayKind,
  ManualDebugOrder,
  SkillDefinition,
  SkillExecutionOptions,
  SoundEventType,
  TileData,
  UnitRealtimeState,
  VisualEvent,
  WeaponCategory,
} from './types';

export const RT_TICK_HZ = 20;
export const RT_TICK_DT = 1 / RT_TICK_HZ; // 0.05s
export const RT_ROUND_DURATION_SEC = 4.0;
export const RT_TICKS_PER_ROUND = Math.round(RT_TICK_HZ * RT_ROUND_DURATION_SEC); // 80 ticks

export interface RealtimeStepResult {
  state: GameState;
  visuals: VisualEvent[];
  sounds: SoundEventType[];
  gridChanged: boolean;
  contractChanged: boolean;
  unitRosterChanged: boolean;
  autoPauseEvents?: AutoPauseTriggerEvent[];
}

const WEAPON_BASE_INTERVAL_SEC: Record<WeaponCategory, number> = {
  dagger_1h: 1.15,
  unarmed: 1.2,
  pistol_1h: 1.32,
  sword_1h: 1.45,
  wand_1h: 1.45,
  holy_symbol_1h: 1.5,
  axe_1h: 1.6,
  mace_1h: 1.58,
  spear_1h: 1.62,
  crossbow_1h: 1.62,
  longbow_2h: 1.68,
  sword_2h: 1.85,
  spear_2h: 1.88,
  staff_2h: 1.82,
  axe_2h: 2.02,
  hammer_2h: 2.08,
  rifle_2h: 2.05,
};

export function computeUnitAttackIntervalSec(unit: CombatUnit): number {
  const effAgi = Math.max(
    0,
    unit.attributes.AGI +
      (unit.status.agiUpTurns > 0 ? unit.status.agiUpBonus : 0) -
      (unit.status.agiDownTurns > 0 ? unit.status.agiDownFlee : 0),
  );
  // ASPD puro pela AGI (Seção 3.3): 1,0s / (1 + AGI / 100), com piso de 0,30s
  const canonicalBase = computeCanonicalAttackIntervalSec(effAgi);
  // Ajuste sutil por categoria de arma (±6%–8%) para manter identidade sem punir armas pesadas
  let weaponTempoFactor = 1.0;
  if (!unit.isMonster) {
    const mainDef = MAIN_HAND_WEAPONS[unit.loadout.mainHand];
    const cat = mainDef?.weaponCategory ?? 'sword_1h';
    const rawRatio = (WEAPON_BASE_INTERVAL_SEC[cat] ?? 1.45) / 1.45;
    weaponTempoFactor = Math.max(0.92, Math.min(1.08, 1 + (rawRatio - 1) * 0.2));
  } else if (unit.isBoss) {
    weaponTempoFactor = 0.96;
  }
  const dualWieldFactor = !unit.isMonster && unit.hasDualWield ? 0.94 : 1.0;
  const slowFactor =
    (unit.status.slowedTurns > 0 ? 1.35 : 1.0) *
    (unit.status.viscousTurns > 0 ? 1.15 : 1.0) *
    (unit.status.agiDownTurns > 0 ? 1.18 : 1.0);

  return Math.max(
    0.3,
    Math.min(3.0, Number((canonicalBase * weaponTempoFactor * dualWieldFactor * slowFactor).toFixed(2))),
  );
}

export function computeUnitTilesPerSec(unit: CombatUnit): number {
  const effSpeed = getEffectiveSpeed(unit);
  return Math.max(0.55, effSpeed / RT_ROUND_DURATION_SEC);
}

function createInitialUnitRt(unit: CombatUnit, staggerIndex = 0): UnitRealtimeState {
  const interval = computeUnitAttackIntervalSec(unit);
  const skillCooldownsSec: Record<string, number> = {};
  for (const [k, v] of Object.entries(unit.cooldowns)) {
    if (v > 0) skillCooldownsSec[k] = v * RT_ROUND_DURATION_SEC;
  }
  const passiveTerritorial =
    unit.isMonster && unit.aiProfile === 'territorial' && !unit.territorialEngaged;
  const resolvedDoc = !unit.isMonster ? resolveDoctrineForUnit(unit) : null;
  const initStanceIdx: DoctrineStanceIndex = resolvedDoc?.initialStanceIndex ?? 0;
  const initStanceName = resolvedDoc?.stances?.[initStanceIdx]?.name;
  return {
    worldX: unit.x,
    worldZ: unit.z,
    isMoving: false,
    moveFromX: unit.x,
    moveFromZ: unit.z,
    moveToX: unit.x,
    moveToZ: unit.z,
    moveProgress: 0,
    moveStepDurationSec: 1 / computeUnitTilesPerSec(unit),
    reservedTile: null,
    attackCooldownSec: Number((0.2 + (staggerIndex % 5) * 0.08).toFixed(2)),
    attackIntervalSec: interval,
    globalActionLockSec: 0,
    damagingSkillLockSec: 0,
    skillCooldownsSec,
    decisionTimerSec: Number((0.05 + (staggerIndex % 6) * 0.04).toFixed(2)),
    stuckTicks: 0,
    currentTargetId: null,
    activeRuleLabel: passiveTerritorial ? 'Passivo (Territorial · alcance 6)' : 'Aguardando',
    casting: null,
    consuming: null,
    consumableCooldownSec: 0,
    activeStanceIndex: initStanceIdx,
    activeStanceName: initStanceName,
    targetCommitRemainingSec: 0,
    targetCommitSinceSec: 0,
    hysteresisActiveKeys: {},
    waitLockSec: 0,
    preparedReactionActive: false,
    combatTags: [],
  };
}

export function initializeRealtimeMatchState(state: GameState): GameState {
  const units = state.units.map((u, idx) => {
    const resolvedDoc = u.isMonster ? u.doctrine : resolveDoctrineForUnit(u);
    const subDef = u.monsterSubclass ? MONSTER_SUBCLASSES[u.monsterSubclass] : undefined;
    const archetypeId: EnemyDoctrineArchetypeId | undefined = u.isMonster
      ? (u.enemyArchetypeId ?? getEnemyArchetypeIdForSpecies(u.monsterSubclass, subDef))
      : undefined;
    const isAmbusher = archetypeId === 'ambusher';
    const isHuntTarget = Boolean(
      state.objectiveRuntime?.id === 'hunt' && state.objectiveRuntime.huntTargetUnitId === u.id,
    );
    const nextUnit: CombatUnit = {
      ...u,
      doctrine: resolvedDoc,
      enemyArchetypeId: archetypeId,
      territorialEngaged: isHuntTarget ? true : u.territorialEngaged,
      status: isAmbusher
        ? { ...u.status, hiddenTurns: Math.max(u.status.hiddenTurns, 2) }
        : u.status,
    };
    const rt = createInitialUnitRt(nextUnit, idx);
    if (isHuntTarget) {
      rt.isHuntTarget = true;
      rt.activeRuleLabel = 'Fugitivo (Caçada)';
      rt.intentKind = 'move';
    } else if (isAmbusher) {
      rt.ambushRevealed = false;
      rt.activeRuleLabel = 'Emboscador (Oculto · raio 6)';
      rt.intentKind = 'idle';
    } else if (archetypeId === 'incubator') {
      rt.hatchElapsedSec = 0;
      rt.activeRuleLabel = 'Incubadora (Eclodindo...)';
      rt.intentKind = 'idle';
    }
    return {
      ...nextUnit,
      rt,
    };
  });
  return {
    ...state,
    units,
    rtTick: state.rtTick ?? 0,
    rtElapsedSec: state.rtElapsedSec ?? 0,
  };
}

/**
 * Decisão 1 — Permite emitir ordem manual direta para um herói quando o Modo Manual de Depuração está ativo.
 */
export function issueManualDebugOrder(
  state: GameState,
  unitId: string,
  order: ManualDebugOrder | null,
): GameState {
  return {
    ...state,
    units: state.units.map((u, idx) => {
      if (u.id !== unitId) return u;
      const rt = u.rt ? { ...u.rt } : createInitialUnitRt(u, idx);
      rt.manualOrder = order;
      rt.decisionTimerSec = 0;
      if (order?.kind === 'move') {
        rt.intentKind = 'move';
        rt.intentTargetId = null;
        rt.intentTargetCoord = { x: order.x, z: order.z };
        rt.activeRuleLabel = `Manual (Depuração): Mover (${order.x},${order.z})`;
      } else if (order?.kind === 'attack') {
        rt.intentKind = 'attack';
        rt.intentTargetId = order.targetId;
        rt.currentTargetId = order.targetId;
        rt.intentTargetCoord = null;
        rt.activeRuleLabel = 'Manual (Depuração): Atacar alvo';
      } else if (order?.kind === 'skill') {
        rt.intentKind = 'cast';
        rt.intentTargetCoord = { x: order.targetX, z: order.targetZ };
        rt.activeRuleLabel = 'Manual (Depuração): Habilidade';
      }
      return { ...u, rt };
    }),
  };
}

function ensureUnitRt(unit: CombatUnit, idx: number): UnitRealtimeState {
  if (!unit.rt) {
    unit.rt = createInitialUnitRt(unit, idx);
  }
  return unit.rt;
}

function isUnitIncapacitated(unit: CombatUnit): boolean {
  return (
    unit.status.stunnedTurns > 0 ||
    unit.status.paralyzedTurns > 0 ||
    unit.status.petrifiedTurns > 0 ||
    (unit.status.asleepTurns ?? 0) > 0
  );
}

function isUnitImmobile(unit: CombatUnit): boolean {
  return (
    unit.status.rootedTurns > 0 ||
    (unit.status.cocoonTurns ?? 0) > 0 ||
    unit.aiProfile === 'static_incubator' ||
    getEffectiveSpeed(unit) <= 0
  );
}

function hasNegativeStatus(unit: CombatUnit): boolean {
  return (
    unit.status.poisonTurns > 0 ||
    unit.status.bleedTurns > 0 ||
    unit.status.burnTurns > 0 ||
    unit.status.stunnedTurns > 0 ||
    unit.status.paralyzedTurns > 0 ||
    unit.status.petrifiedTurns > 0 ||
    unit.status.blindTurns > 0 ||
    unit.status.rootedTurns > 0 ||
    unit.status.slowedTurns > 0 ||
    unit.status.fearedTurns > 0 ||
    (unit.status.silencedTurns ?? 0) > 0 ||
    (unit.status.asleepTurns ?? 0) > 0 ||
    (unit.status.rotTurns ?? 0) > 0
  );
}

function isDamagingSkill(skill: SkillDefinition): boolean {
  if (skill.isBasicAttack) return false;
  if (skill.healBase && !skill.healCanDamageUndeadOrShadow) return false;
  if (
    skill.damageKind ||
    skill.damageMultiplier ||
    skill.bonusFlatDamage ||
    skill.skillPowerBonus ||
    skill.flatMonsterDamage !== undefined ||
    skill.flatMonsterDamageMin !== undefined ||
    skill.exclusiveWithBasicAttack
  ) {
    return true;
  }
  return false;
}

function isAoeSkill(skill: SkillDefinition): boolean {
  return (
    skill.targetType === 'area_2x2' ||
    skill.targetType === 'area_3x3' ||
    skill.targetType === 'area_3x3_self' ||
    skill.targetType === 'line' ||
    skill.targetType === 'cleave_2' ||
    Boolean(skill.cleaveFront3)
  );
}

function isHealOrCleanseSkill(skill: SkillDefinition): boolean {
  return Boolean(
    skill.healBase ||
      skill.healMin ||
      (skill.cleanseNegativeCount && skill.cleanseNegativeCount > 0),
  );
}

function isBuffOrControlSkill(skill: SkillDefinition): boolean {
  if (skill.isBasicAttack || skill.isStandUpAction || skill.isReloadAction || skill.isPrepareAction) {
    return false;
  }
  if (skill.id === 'dodge' || skill.id === 'sprint' || skill.id === 'assist' || skill.id === 'shove' || skill.id === 'trip') {
    return false;
  }
  if (isHealOrCleanseSkill(skill)) return false;
  return (
    skill.targetType === 'self' ||
    skill.targetType === 'ally' ||
    skill.targetType === 'self_or_ally' ||
    skill.targetType === 'area_3x3_ally' ||
    skill.targetType === 'tile_barrier' ||
    skill.targetType === 'ground_pillars' ||
    Boolean(
      skill.tauntRadius ||
        skill.vigorRdBonus ||
        skill.magicShieldRdBonus ||
        skill.concentrateBonus ||
        skill.blessingStatBonus ||
        skill.agiUpBonus ||
        skill.warcryForBonus ||
        skill.coinFlipBuff ||
        skill.appliesHiddenTurns ||
        skill.imbueElementTurns ||
        skill.placesSacredBarrierTurns ||
        skill.provokeRdPenalty ||
        skill.blockRdBonus ||
        skill.reflectMeleePct ||
        skill.assumptioReductionPct ||
        skill.appliesStatus === 'stunned' ||
        skill.appliesStatus === 'rooted' ||
        skill.appliesStatus === 'slowed' ||
        skill.appliesStatus === 'blind' ||
        skill.appliesStatus === 'silenced' ||
        skill.appliesStatus === 'asleep' ||
        skill.appliesStatus === 'feared' ||
        skill.appliesStatus === 'marked' ||
        skill.appliesStatus === 'bulwark' ||
        skill.appliesStatus === 'blessed',
    )
  );
}

function unitHasSkillBuff(unit: CombatUnit, skill: SkillDefinition): boolean {
  const s = unit.status;
  if (skill.blessingStatBonus) return s.blessingTurns > 0;
  if (skill.agiUpBonus) return s.agiUpTurns > 0;
  if (skill.vigorRdBonus) return s.vigorTurns > 0;
  if (skill.magicShieldRdBonus) return s.magicShieldTurns > 0;
  if (skill.concentrateBonus) return s.concentrateTurns > 0;
  if (skill.warcryForBonus) return s.warcryTurns > 0;
  if (skill.coinFlipBuff) return s.coinFlipTurns > 0;
  if (skill.appliesHiddenTurns) return s.hiddenTurns > 0;
  if (skill.imbueElementTurns) return s.tempImbueTurns > 0;
  if (skill.assumptioReductionPct) return (s.assumptioTurns ?? 0) > 0;
  if (skill.blockRdBonus) return (s.blockRdTurns ?? 0) > 0 || (s.wardBarrierTurns ?? 0) > 0;
  if (skill.reflectMeleePct) return (s.meleeReflectTurns ?? 0) > 0;
  if (skill.appliesStatus === 'blessed') return s.blessedTurns > 0;
  return false;
}

function isSkillPositiveAllyBuff(skill: SkillDefinition): boolean {
  return Boolean(
    skill.blessingStatBonus ||
      skill.agiUpBonus ||
      skill.assumptioReductionPct ||
      skill.blockRdBonus ||
      skill.reflectMeleePct ||
      skill.magicShieldRdBonus ||
      skill.vigorRdBonus ||
      skill.warcryForBonus ||
      skill.concentrateBonus ||
      skill.imbueElementTurns ||
      skill.appliesStatus === 'blessed',
  );
}

function buildReservedTileSet(units: CombatUnit[], ignoreUnitId?: string): Set<string> {
  const set = new Set<string>();
  for (const u of units) {
    if (!u.alive || u.id === ignoreUnitId) continue;
    const fp = getUnitFootprintSize(u);
    for (const tile of getUnitOccupiedTiles(u)) {
      set.add(`${tile.x},${tile.z}`);
    }
    if (u.rt?.isMoving && u.rt.reservedTile) {
      for (let dz = 0; dz < fp; dz++) {
        for (let dx = 0; dx < fp; dx++) {
          set.add(`${u.rt.reservedTile.x + dx},${u.rt.reservedTile.z + dz}`);
        }
      }
    }
  }
  return set;
}

function buildCorpseTileSet(_units: CombatUnit[], _ignoreUnitId?: string): Set<string> {
  // Heróis abatidos ficam invisíveis e totalmente atravessáveis/ocupáveis; inimigos somem completamente.
  return new Set<string>();
}

/**
 * Verifica se o terreno permite ATRAVESSAR (ignora entidades vivas — atravessar entidades é sempre permitido).
 */
function canTraverseFootprintAt(
  grid: TileData[][],
  unit: CombatUnit,
  ax: number,
  az: number,
): boolean {
  const height = grid.length;
  const width = grid[0]?.length ?? 0;
  const fp = getUnitFootprintSize(unit);
  if (ax < 0 || az < 0 || ax + fp > width || az + fp > height) return false;
  for (let dz = 0; dz < fp; dz++) {
    for (let dx = 0; dx < fp; dx++) {
      const tile = grid[az + dz]?.[ax + dx];
      if (!tile || !isTilePassableForUnit(tile, unit)) return false;
    }
  }
  return true;
}

/**
 * Verifica se a unidade pode PARAR na casela (terreno transitável E sem outra entidade viva/reservada).
 */
function canPlaceFootprintAt(
  grid: TileData[][],
  unit: CombatUnit,
  ax: number,
  az: number,
  reservedSet: Set<string>,
  corpseSet?: Set<string>,
): boolean {
  const height = grid.length;
  const width = grid[0]?.length ?? 0;
  const fp = getUnitFootprintSize(unit);
  if (ax < 0 || az < 0 || ax + fp > width || az + fp > height) return false;
  for (let dz = 0; dz < fp; dz++) {
    for (let dx = 0; dx < fp; dx++) {
      const tx = ax + dx;
      const tz = az + dz;
      const tile = grid[tz]?.[tx];
      if (!tile || !isTilePassableForUnit(tile, unit)) return false;
      const key = `${tx},${tz}`;
      if (reservedSet.has(key)) return false;
      if (corpseSet && corpseSet.has(key)) return false;
    }
  }
  return true;
}

const CARDINAL_DIRS: Array<[number, number]> = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

/**
 * Armazena a fila de waypoints ortogonais quando o próximo deslocamento atravessa uma ou mais
 * entidades vivas até a primeira casela livre de parada.
 */
const pendingPassThroughByUnit = new Map<string, { destKey: string; waypoints: GridCoord[] }>();

function findNextFluidStepToward(
  grid: TileData[][],
  units: CombatUnit[],
  unit: CombatUnit,
  goalCoords: GridCoord[],
  reservedSet: Set<string>,
): GridCoord | null {
  pendingPassThroughByUnit.delete(unit.id);
  if (goalCoords.length === 0) return null;
  const height = grid.length;
  const width = grid[0]?.length ?? 0;
  const corpseSet = buildCorpseTileSet(units, unit.id);
  const goalSet = new Set(goalCoords.map((g) => `${g.x},${g.z}`));
  if (goalSet.has(`${unit.x},${unit.z}`) && !corpseSet.has(`${unit.x},${unit.z}`)) return null;

  const primaryGoal = goalCoords[0];
  const currentDist = Math.min(...goalCoords.map((g) => gridDistance(unit, g)));

  // Dijkstra leve sobre o terreno transitável (atravessar entidades é SEMPRE permitido;
  // parar exige casela livre). Passar por casela livre custa 10; atravessar entidade custa 13
  // (assim a unidade desvia se houver rota livre igual, mas atravessa de imediato em gargalos).
  const startKey = `${unit.x},${unit.z}`;
  const bestCost = new Map<string, number>([[startKey, 0]]);
  const parent = new Map<string, string>();
  const open: Array<{ x: number; z: number; cost: number; steps: number }> = [
    { x: unit.x, z: unit.z, cost: 0, steps: 0 },
  ];

  let foundKey: string | null = null;
  let bestFallbackKey: string | null = null;
  let bestFallbackScore = currentDist * 100;

  let expanded = 0;
  while (open.length > 0 && expanded < 480) {
    // Pop lowest-cost node
    let bestIdx = 0;
    for (let i = 1; i < open.length; i++) {
      if (open[i].cost < open[bestIdx].cost) bestIdx = i;
    }
    const cur = open.splice(bestIdx, 1)[0];
    const curKey = `${cur.x},${cur.z}`;
    if (cur.cost > (bestCost.get(curKey) ?? Infinity)) continue;
    expanded++;

    if (cur.steps > 0) {
      const canStopHere = canPlaceFootprintAt(grid, unit, cur.x, cur.z, reservedSet, corpseSet);
      if (canStopHere) {
        if (goalSet.has(curKey)) {
          foundKey = curKey;
          break;
        }
        const d = Math.min(...goalCoords.map((g) => gridDistance({ x: cur.x, z: cur.z }, g)));
        const score = d * 100 + cur.cost * 0.35;
        if (score < bestFallbackScore) {
          bestFallbackScore = score;
          bestFallbackKey = curKey;
        }
      }
    }

    if (cur.steps >= 36) continue;

    for (let i = 0; i < 4; i++) {
      const [dx, dz] = CARDINAL_DIRS[i];
      const nx = cur.x + dx;
      const nz = cur.z + dz;
      if (nx < 0 || nz < 0 || nx >= width || nz >= height) continue;
      if (!canTraverseFootprintAt(grid, unit, nx, nz)) continue;

      const nKey = `${nx},${nz}`;
      const isFreeStop = canPlaceFootprintAt(grid, unit, nx, nz, reservedSet, corpseSet);
      const fireExtra =
        !unit.canFly && (grid[nz]?.[nx]?.fireTurns ?? 0) > 0 && (grid[unit.z]?.[unit.x]?.fireTurns ?? 0) === 0
          ? 25
          : 0;
      const stepCost = (isFreeStop ? 10 : 13) + fireExtra;
      const nextCost = cur.cost + stepCost;
      if (nextCost < (bestCost.get(nKey) ?? Infinity)) {
        bestCost.set(nKey, nextCost);
        parent.set(nKey, curKey);
        open.push({ x: nx, z: nz, cost: nextCost, steps: cur.steps + 1 });
      }
    }
  }

  const targetKey = foundKey ?? bestFallbackKey;
  if (!targetKey) {
    // Fallback greedy step minimizing distance to primaryGoal (must be a free stop tile)
    let bestAdj: GridCoord | null = null;
    let bestDist = Infinity;
    for (const [dx, dz] of CARDINAL_DIRS) {
      const nx = unit.x + dx;
      const nz = unit.z + dz;
      if (!canPlaceFootprintAt(grid, unit, nx, nz, reservedSet, corpseSet)) continue;
      const d = gridDistance({ x: nx, z: nz }, primaryGoal);
      if (d < bestDist) {
        bestDist = d;
        bestAdj = { x: nx, z: nz };
      }
    }
    if (bestAdj && bestDist < currentDist) return bestAdj;
    return null;
  }

  // Reconstruct full orthogonal path [p_1, p_2, ..., target]
  const path: GridCoord[] = [];
  let cursor: string | undefined = targetKey;
  while (cursor && cursor !== startKey) {
    const [px, pz] = cursor.split(',').map(Number);
    if (Number.isNaN(px) || Number.isNaN(pz)) return null;
    path.push({ x: px, z: pz });
    cursor = parent.get(cursor);
  }
  path.reverse();
  if (path.length === 0) return null;

  // Avança até a PRIMEIRA casela livre (não ocupada) ao longo do caminho:
  // - Se path[0] está livre -> passo normal de 1 casela.
  // - Se path[0] tem outra entidade -> atravessa-a fluidamente até a primeira casela livre path[m] (sem parar sobre a entidade!).
  let stopIdx = -1;
  for (let i = 0; i < path.length; i++) {
    if (canPlaceFootprintAt(grid, unit, path[i].x, path[i].z, reservedSet, corpseSet)) {
      stopIdx = i;
      break;
    }
  }
  if (stopIdx < 0) return null;

  const dest = path[stopIdx];
  if (stopIdx === 0) {
    // Evita pisar em fogo sem necessidade quando há passo livre adjacente equivalente
    if (
      !unit.canFly &&
      (grid[dest.z]?.[dest.x]?.fireTurns ?? 0) > 0 &&
      (grid[unit.z]?.[unit.x]?.fireTurns ?? 0) === 0
    ) {
      for (const [dx, dz] of CARDINAL_DIRS) {
        const ax = unit.x + dx;
        const az = unit.z + dz;
        if (
          canPlaceFootprintAt(grid, unit, ax, az, reservedSet, corpseSet) &&
          (grid[az]?.[ax]?.fireTurns ?? 0) === 0 &&
          gridDistance({ x: ax, z: az }, primaryGoal) <= currentDist
        ) {
          return { x: ax, z: az };
        }
      }
    }
    return dest;
  }

  // Travessia contínua através de entidade(s) ocupando path[0..stopIdx-1] até a casela livre `dest`
  const waypoints = path.slice(0, stopIdx + 1);
  pendingPassThroughByUnit.set(unit.id, {
    destKey: `${dest.x},${dest.z}`,
    waypoints,
  });
  return dest;
}

function findRetreatStepAwayFrom(
  grid: TileData[][],
  unit: CombatUnit,
  threats: CombatUnit[],
  reservedSet: Set<string>,
): GridCoord | null {
  pendingPassThroughByUnit.delete(unit.id);
  if (threats.length === 0) return null;
  const height = grid.length;
  const width = grid[0]?.length ?? 0;
  const fp = getUnitFootprintSize(unit);
  const curMinDist = Math.min(...threats.map((t) => unitGridDistance(unit, t)));

  // 1. Primeiro verifica caselas livres adjacentes (recuo de 1 passo)
  let bestAdj: GridCoord | null = null;
  let bestAdjScore = curMinDist * 10;
  for (const [dx, dz] of CARDINAL_DIRS) {
    const nx = unit.x + dx;
    const nz = unit.z + dz;
    if (!canPlaceFootprintAt(grid, unit, nx, nz, reservedSet)) continue;
    const minDist = Math.min(
      ...threats.map((t) => unitGridDistance({ x: nx, z: nz, footprintSize: fp }, t)),
    );
    const tile = grid[nz]?.[nx];
    const firePenalty = !unit.canFly && (tile?.fireTurns ?? 0) > 0 ? -40 : 0;
    const elevBonus = (tile?.elevation ?? 0) * 2;
    const score = minDist * 10 + elevBonus + firePenalty;
    if (score > bestAdjScore) {
      bestAdjScore = score;
      bestAdj = { x: nx, z: nz };
    }
  }
  if (bestAdj) return bestAdj;

  // 2. Se estiver encaixotado atrás de aliados/entidades, atravessa-os até a primeira casela livre de recuo (até 5 passos)
  const startKey = `${unit.x},${unit.z}`;
  const visited = new Set<string>([startKey]);
  const parent = new Map<string, string>();
  const queue: Array<{ x: number; z: number; depth: number }> = [{ x: unit.x, z: unit.z, depth: 0 }];
  let bestKey: string | null = null;
  let bestScore = curMinDist * 10;

  let head = 0;
  while (head < queue.length) {
    const cur = queue[head++];
    if (cur.depth >= 5) continue;
    for (const [dx, dz] of CARDINAL_DIRS) {
      const nx = cur.x + dx;
      const nz = cur.z + dz;
      if (nx < 0 || nz < 0 || nx >= width || nz >= height) continue;
      const nKey = `${nx},${nz}`;
      if (visited.has(nKey)) continue;
      if (!canTraverseFootprintAt(grid, unit, nx, nz)) continue;
      visited.add(nKey);
      parent.set(nKey, `${cur.x},${cur.z}`);

      if (canPlaceFootprintAt(grid, unit, nx, nz, reservedSet)) {
        const minDist = Math.min(
          ...threats.map((t) => unitGridDistance({ x: nx, z: nz, footprintSize: fp }, t)),
        );
        const tile = grid[nz]?.[nx];
        const firePenalty = !unit.canFly && (tile?.fireTurns ?? 0) > 0 ? -40 : 0;
        const elevBonus = (tile?.elevation ?? 0) * 2;
        const score = minDist * 10 + elevBonus + firePenalty - cur.depth * 2;
        if (score > bestScore) {
          bestScore = score;
          bestKey = nKey;
        }
        continue; // Não precisa aprofundar após encontrar casela livre nessa direção
      }
      queue.push({ x: nx, z: nz, depth: cur.depth + 1 });
    }
  }

  if (!bestKey) return null;
  const path: GridCoord[] = [];
  let cursor: string | undefined = bestKey;
  while (cursor && cursor !== startKey) {
    const [px, pz] = cursor.split(',').map(Number);
    path.push({ x: px, z: pz });
    cursor = parent.get(cursor);
  }
  path.reverse();
  if (path.length === 0) return null;
  const dest = path[path.length - 1];
  if (path.length > 1) {
    pendingPassThroughByUnit.set(unit.id, {
      destKey: `${dest.x},${dest.z}`,
      waypoints: path,
    });
  }
  return dest;
}

function isUnitBusyActing(unit: CombatUnit): boolean {
  const rt = unit.rt;
  if (!rt) return false;
  return Boolean(
    rt.casting ||
    rt.consuming ||
    rt.globalActionLockSec > 0.01 ||
    (rt.waitLockSec ?? 0) > 0.01 ||
    (rt.rescueChannelSec ?? 0) > 0.01,
  );
}

function startUnitFluidStep(
  unit: CombatUnit,
  nx: number,
  nz: number,
  reservedSet: Set<string>,
): boolean {
  const rt = unit.rt;
  if (!rt || !unit.alive) return false;
  // Andar só é possível quando a unidade está livre (não conjurando, agindo, consumindo ou já em movimento)
  if (
    rt.isMoving ||
    isUnitBusyActing(unit) ||
    isUnitImmobile(unit) ||
    isUnitIncapacitated(unit)
  ) {
    pendingPassThroughByUnit.delete(unit.id);
    return false;
  }

  const destKey = `${nx},${nz}`;
  const pending = pendingPassThroughByUnit.get(unit.id);
  pendingPassThroughByUnit.delete(unit.id);

  const waypoints: GridCoord[] =
    pending && pending.destKey === destKey && pending.waypoints.length > 0
      ? pending.waypoints
      : [{ x: nx, z: nz }];
  const firstHop = waypoints[0];
  const remainingWaypoints = waypoints.slice(1);

  const speedTilesPerSec = computeUnitTilesPerSec(unit);
  rt.isMoving = true;
  rt.moveFromX = unit.x;
  rt.moveFromZ = unit.z;
  rt.moveToX = firstHop.x;
  rt.moveToZ = firstHop.z;
  rt.moveProgress = 0;
  rt.moveStepDurationSec = Math.max(0.18, 1 / speedTilesPerSec);
  rt.reservedTile = { x: nx, z: nz };
  rt.passThroughWaypoints = remainingWaypoints.length > 0 ? remainingWaypoints : undefined;
  rt.stuckTicks = 0;
  unit.facing = Math.atan2(firstHop.x - unit.x, firstHop.z - unit.z);

  const fp = getUnitFootprintSize(unit);
  for (let dz = 0; dz < fp; dz++) {
    for (let dx = 0; dx < fp; dx++) {
      reservedSet.add(`${nx + dx},${nz + dz}`);
    }
  }
  return true;
}

function isEnemyEngagedForHeroes(enemy: CombatUnit, state: GameState): boolean {
  if (!enemy.isMonster) return true;
  if (enemy.aiProfile === 'territorial' && !enemy.territorialEngaged) return false;
  if (
    state.contractRuntime?.kind === 'rescue' &&
    !state.contractRuntime.rescueAlarmTriggered &&
    !enemy.territorialEngaged
  ) {
    return false;
  }
  return true;
}

function getHeroVisibleEnemies(state: GameState, hero: CombatUnit): {
  engaged: CombatUnit[];
  all: CombatUnit[];
  preferred: CombatUnit[];
} {
  const all = state.units.filter(
    (u) =>
      u.alive &&
      u.team !== hero.team &&
      !isUnitUntargetable(u) &&
      u.status.hiddenTurns === 0,
  );
  const engaged = all.filter((e) => isEnemyEngagedForHeroes(e, state));
  const preferred = engaged.length > 0 ? engaged : all;
  return { engaged, all, preferred };
}

function unitHasConditionFilter(unit: CombatUnit, filter?: DoctrineStatusFilter): boolean {
  const s = unit.status;
  switch (filter ?? 'any') {
    case 'stunned':
      return s.stunnedTurns > 0;
    case 'blind':
      return s.blindTurns > 0 || s.sandBlindTurns > 0;
    case 'bleed':
      return s.bleedTurns > 0;
    case 'poison':
      return s.poisonTurns > 0;
    case 'frozen':
      return s.paralyzedTurns > 0;
    case 'petrified':
      return s.petrifiedTurns > 0;
    case 'silenced':
      return (s.silencedTurns ?? 0) > 0;
    case 'asleep':
      return (s.asleepTurns ?? 0) > 0;
    case 'vigor':
      return s.vigorTurns > 0;
    case 'blessing':
      return s.blessingTurns > 0;
    case 'agi_up':
      return s.agiUpTurns > 0;
    case 'magic_shield':
      return s.magicShieldTurns > 0;
    case 'concentrate':
      return s.concentrateTurns > 0;
    case 'warcry':
      return s.warcryTurns > 0;
    case 'hidden':
      return s.hiddenTurns > 0;
    case 'assumptio':
      return (s.assumptioTurns ?? 0) > 0;
    case 'temp_imbue':
      return s.tempImbueTurns > 0;
    case 'block':
      return (s.blockRdTurns ?? 0) > 0 || (s.wardBarrierTurns ?? 0) > 0;
    case 'reflect':
      return (s.meleeReflectTurns ?? 0) > 0;
    case 'dodge':
      return s.dodgingTurns > 0;
    case 'assisted':
      return s.assistedFleeTurns > 0 || s.assistedDcBonus > 0;
    case 'any_buff':
      return (
        s.vigorTurns > 0 ||
        s.blessingTurns > 0 ||
        s.agiUpTurns > 0 ||
        s.magicShieldTurns > 0 ||
        s.concentrateTurns > 0 ||
        s.warcryTurns > 0 ||
        s.hiddenTurns > 0 ||
        (s.assumptioTurns ?? 0) > 0 ||
        s.tempImbueTurns > 0 ||
        (s.blockRdTurns ?? 0) > 0 ||
        (s.wardBarrierTurns ?? 0) > 0 ||
        (s.meleeReflectTurns ?? 0) > 0 ||
        s.dodgingTurns > 0 ||
        s.assistedFleeTurns > 0 ||
        s.assistedDcBonus > 0 ||
        s.coinFlipTurns > 0 ||
        s.unyieldingTurns > 0
      );
    case 'any':
    default:
      return (
        s.stunnedTurns > 0 ||
        s.blindTurns > 0 ||
        s.sandBlindTurns > 0 ||
        s.bleedTurns > 0 ||
        s.poisonTurns > 0 ||
        s.paralyzedTurns > 0 ||
        s.petrifiedTurns > 0 ||
        (s.silencedTurns ?? 0) > 0 ||
        (s.asleepTurns ?? 0) > 0 ||
        s.burnTurns > 0
      );
  }
}

function getHeroAttackElement(hero: CombatUnit): ElementType {
  if ((hero.status.tempImbueTurns ?? 0) > 0 && hero.status.tempImbueElement) {
    return hero.status.tempImbueElement;
  }
  if (hero.loadout.imbuedElement && hero.loadout.imbuedElement !== 'Neutro') {
    return hero.loadout.imbuedElement;
  }
  const mainDef = MAIN_HAND_WEAPONS[hero.loadout.mainHand];
  if (mainDef?.innateElement && mainDef.innateElement !== 'Neutro') {
    return mainDef.innateElement;
  }
  return hero.element ?? 'Neutro';
}

function isTileInCover(grid: TileData[][], x: number, z: number): boolean {
  const tile = grid[z]?.[x];
  if (!tile) return false;
  for (const [dx, dz] of CARDINAL_DIRS) {
    const adj = grid[z + dz]?.[x + dx];
    if (!adj || adj.destroyed) continue;
    if (
      adj.obstacle === 'pillar' ||
      adj.obstacle === 'wall' ||
      adj.obstacle === 'corner' ||
      adj.obstacle === 'crate' ||
      adj.obstacle === 'car' ||
      adj.obstacle === 'hay_bale'
    ) {
      return true;
    }
  }
  return false;
}

function pickEnemyByPriority(
  actor: CombatUnit,
  candidates: CombatUnit[],
  priority: DoctrineTargetPriority,
  allAllies: CombatUnit[],
  targetAllyDraftId?: string | null,
): CombatUnit | null {
  if (candidates.length === 0) return null;

  // Respect active Taunt strictly
  const taunter = candidates.find(
    (c) => c.id === actor.status.tauntedByUnitId && actor.status.tauntTurns > 0,
  );
  if (taunter) return taunter;

  const actorElement = getHeroAttackElement(actor);
  const designatedAlly =
    (targetAllyDraftId
      ? allAllies.find((a) => a.draftId === targetAllyDraftId || a.id === targetAllyDraftId)
      : undefined) ??
    allAllies.find((a) => a.isEscortNpc && a.npcRescued !== false) ??
    [...allAllies].filter((a) => a.id !== actor.id).sort((a, b) => a.hp / Math.max(1, a.maxHp) - b.hp / Math.max(1, b.maxHp))[0];

  const sorted = [...candidates].sort((a, b) => {
    const da = unitGridDistance(actor, a);
    const db = unitGridDistance(actor, b);
    switch (priority) {
      case 'lowest_hp': {
        const pa = a.hp / Math.max(1, a.maxHp);
        const pb = b.hp / Math.max(1, b.maxHp);
        if (Math.abs(pa - pb) > 0.001) return pa - pb;
        return da - db;
      }
      case 'highest_max_hp':
        if (a.maxHp !== b.maxHp) return b.maxHp - a.maxHp;
        return da - db;
      case 'highest_flee':
        if (a.baseFlee !== b.baseFlee) return b.baseFlee - a.baseFlee;
        return da - db;
      case 'lowest_rd':
        if (a.physicalRd !== b.physicalRd) return a.physicalRd - b.physicalRd;
        return da - db;
      case 'vulnerable_element': {
        const ma = a.immuneElements?.includes(actorElement)
          ? 0
          : getElementMultiplier(actorElement, a.element);
        const mb = b.immuneElements?.includes(actorElement)
          ? 0
          : getElementMultiplier(actorElement, b.element);
        if (Math.abs(ma - mb) > 0.01) return mb - ma;
        return da - db;
      }
      case 'attacking_ally': {
        const aHit = designatedAlly?.lastDamagedByUnitId === a.id ? 1 : 0;
        const bHit = designatedAlly?.lastDamagedByUnitId === b.id ? 1 : 0;
        if (aHit !== bHit) return bHit - aHit;
        const distAllyA = designatedAlly ? unitGridDistance(designatedAlly, a) : da;
        const distAllyB = designatedAlly ? unitGridDistance(designatedAlly, b) : db;
        return distAllyA - distAllyB;
      }
      case 'most_isolated': {
        const minOtherDist = (u: CombatUnit) => {
          const others = candidates.filter((o) => o.id !== u.id);
          if (others.length === 0) return 99;
          return Math.min(...others.map((o) => unitGridDistance(u, o)));
        };
        const isoA = minOtherDist(a);
        const isoB = minOtherDist(b);
        if (isoA !== isoB) return isoB - isoA;
        return da - db;
      }
      case 'currently_casting': {
        const remA = a.rt?.casting?.remainingSec ?? 0;
        const remB = b.rt?.casting?.remainingSec ?? 0;
        if (Math.abs(remA - remB) > 0.01) return remB - remA;
        return da - db;
      }
      case 'object_carrier': {
        const isObjTarget = (u: CombatUnit) =>
          Boolean(
            u.isSabotageTarget ||
              u.monsterSubclass === 'pupa' ||
              u.monsterSubclass === 'ovo_besouro_ladrao',
          );
        const scoreA =
          (a.rt?.isHuntTarget ? 120 : 0) +
          (a.isSabotageTarget ? 110 : 0) +
          (isObjTarget(a) ? 90 : 0) +
          (a.cargoCarriedCount ?? 0) * 50;
        const scoreB =
          (b.rt?.isHuntTarget ? 120 : 0) +
          (b.isSabotageTarget ? 110 : 0) +
          (isObjTarget(b) ? 90 : 0) +
          (b.cargoCarriedCount ?? 0) * 50;
        if (scoreA !== scoreB) return scoreB - scoreA;
        return da - db;
      }
      case 'marked_target': {
        const mA = a.status.markedTurns > 0 ? 2 : a.rt?.isHuntTarget ? 1 : 0;
        const mB = b.status.markedTurns > 0 ? 2 : b.rt?.isHuntTarget ? 1 : 0;
        if (mA !== mB) return mB - mA;
        if (a.isBoss !== b.isBoss) return a.isBoss ? -1 : 1;
        return da - db;
      }
      case 'lowest_mobility': {
        const spA = getEffectiveSpeed(a);
        const spB = getEffectiveSpeed(b);
        if (spA !== spB) return spA - spB;
        return da - db;
      }
      case 'boss_or_elite': {
        const scoreA =
          (a.isBoss ? 1000 : 0) +
          (a.isSabotageTarget ? 800 : 0) +
          ((a.footprintSize ?? 1) > 1 ? 400 : 0) +
          a.maxHp -
          da * 12;
        const scoreB =
          (b.isBoss ? 1000 : 0) +
          (b.isSabotageTarget ? 800 : 0) +
          ((b.footprintSize ?? 1) > 1 ? 400 : 0) +
          b.maxHp -
          db * 12;
        return scoreB - scoreA;
      }
      case 'fragile_ranged': {
        const scoreA =
          (a.isRangedWeapon ? 120 : 0) - (a.physicalRd + a.magicRd) * 4 - a.maxHp * 0.25 - da * 8;
        const scoreB =
          (b.isRangedWeapon ? 120 : 0) - (b.physicalRd + b.magicRd) * 4 - b.maxHp * 0.25 - db * 8;
        return scoreB - scoreA;
      }
      case 'highest_threat': {
        const dealtA = a.totalDamageDealt ?? 0;
        const dealtB = b.totalDamageDealt ?? 0;
        if (dealtA !== dealtB) return dealtB - dealtA;
        const nearFragileA = allAllies.some(
          (al) => al.id !== actor.id && (al.isRangedWeapon || al.isEscortNpc) && unitGridDistance(al, a) <= 2,
        )
          ? 120
          : 0;
        const nearFragileB = allAllies.some(
          (al) => al.id !== actor.id && (al.isRangedWeapon || al.isEscortNpc) && unitGridDistance(al, b) <= 2,
        )
          ? 120
          : 0;
        const threatA = (a.isBoss ? 220 : 0) + (a.atk ?? a.weaponDamage) * 4 + nearFragileA - da * 8;
        const threatB = (b.isBoss ? 220 : 0) + (b.atk ?? b.weaponDamage) * 4 + nearFragileB - db * 8;
        return threatB - threatA;
      }
      case 'clustered': {
        const countA = candidates.filter((o) => unitGridDistance(a, o) <= 2).length;
        const countB = candidates.filter((o) => unitGridDistance(b, o) <= 2).length;
        if (countA !== countB) return countB - countA;
        return da - db;
      }
      case 'nearest':
      default:
        if (da !== db) return da - db;
        return a.hp - b.hp;
    }
  });
  return sorted[0] ?? null;
}

function pickAllyByPriority(
  actor: CombatUnit,
  allies: CombatUnit[],
  priority: DoctrineTargetPriority,
  targetAllyDraftId?: string | null,
  conditionFilter?: DoctrineStatusFilter,
  explicitRuleAllyId?: string | null,
): CombatUnit {
  const living = allies.filter((a) => a.alive && !a.npcEscaped);
  if (explicitRuleAllyId === 'self') return actor;
  if (explicitRuleAllyId) {
    const explicitMatch = living.find(
      (a) => a.draftId === explicitRuleAllyId || a.id === explicitRuleAllyId,
    );
    if (explicitMatch) return explicitMatch;
  }
  if (priority === 'self') return actor;
  if (living.length === 0) return actor;

  if (priority === 'ally_under_condition') {
    const afflicted = living.find((a) => unitHasConditionFilter(a, conditionFilter));
    if (afflicted) return afflicted;
  }

  if (priority === 'escort_target') {
    const designated = targetAllyDraftId
      ? living.find((a) => a.draftId === targetAllyDraftId || a.id === targetAllyDraftId)
      : undefined;
    if (designated) return designated;
    const escortNpc = living.find((a) => a.isEscortNpc && a.npcRescued !== false);
    if (escortNpc) return escortNpc;
    const packageCarrier = living.find((a) => (a.cargoCarriedCount ?? 0) > 0);
    if (packageCarrier) return packageCarrier;
    const fragile = [...living]
      .filter((a) => a.id !== actor.id)
      .sort((a, b) => a.maxHp - b.maxHp)[0];
    return fragile ?? actor;
  }

  if (priority === 'ally_missing_buff') {
    const sorted = [...living].sort((a, b) => {
      const aSelf = a.id === actor.id ? 1 : 0;
      const bSelf = b.id === actor.id ? 1 : 0;
      if (aSelf !== bSelf) return aSelf - bSelf;
      const da = unitGridDistance(actor, a);
      const db = unitGridDistance(actor, b);
      if (da !== db) return da - db;
      return a.hp / Math.max(1, a.maxHp) - b.hp / Math.max(1, b.maxHp);
    });
    return sorted[0];
  }

  // lowest_hp_ally or default
  return [...living].sort((a, b) => a.hp / Math.max(1, a.maxHp) - b.hp / Math.max(1, b.maxHp))[0];
}

/**
 * Seleciona candidatos aliados elegíveis que AINDA NÃO possuem o buff desta habilidade,
 * ordenados para rotacionar de forma justa por todo o grupo (priorizando quem está no alcance
 * e quem está há mais tempo sem o buff, sem travar no mesmo aliado).
 */
function pickUnbuffedAlliesInOrder(
  actor: CombatUnit,
  allies: CombatUnit[],
  skill: SkillDefinition,
  priority: DoctrineTargetPriority,
  profileTargetAllyDraftId?: string | null,
  conditionFilter?: DoctrineStatusFilter,
  explicitRuleAllyId?: string | null,
): CombatUnit[] {
  const living = allies.filter((a) => {
    if (!a.alive || a.npcEscaped) return false;
    if (skill.targetType === 'ally' && a.id === actor.id) return false;
    return true;
  });
  if (living.length === 0) return [];

  // Regra travada explicitamente em 1 aliado específico (ou 'self')
  if (explicitRuleAllyId === 'self') {
    if (skill.targetType === 'ally') return [];
    return unitHasSkillBuff(actor, skill) ? [] : [actor];
  }
  if (explicitRuleAllyId) {
    const match = living.find(
      (a) => a.draftId === explicitRuleAllyId || a.id === explicitRuleAllyId,
    );
    if (!match) return [];
    return unitHasSkillBuff(match, skill) ? [] : [match];
  }
  if (priority === 'self') {
    if (skill.targetType === 'ally') return [];
    return unitHasSkillBuff(actor, skill) ? [] : [actor];
  }

  const unbuffed = living.filter((a) => !unitHasSkillBuff(a, skill));
  if (unbuffed.length === 0) return [];

  const effRange = getEffectiveSkillRange(actor, skill);
  const lastBuffTime = (u: CombatUnit) => u.rt?.lastBuffedBySkillSec?.[skill.id] ?? -999;

  return [...unbuffed].sort((a, b) => {
    const inRangeA = unitGridDistance(actor, a) <= effRange ? 0 : 1;
    const inRangeB = unitGridDistance(actor, b) <= effRange ? 0 : 1;
    if (inRangeA !== inRangeB) return inRangeA - inRangeB;

    if (priority === 'escort_target') {
      const isEscort = (u: CombatUnit) =>
        Boolean(
          (profileTargetAllyDraftId &&
            (u.draftId === profileTargetAllyDraftId || u.id === profileTargetAllyDraftId)) ||
            (u.isEscortNpc && u.npcRescued !== false) ||
            (u.cargoCarriedCount ?? 0) > 0,
        );
      const ea = isEscort(a) ? 0 : 1;
      const eb = isEscort(b) ? 0 : 1;
      if (ea !== eb) return ea - eb;
    } else if (priority === 'ally_under_condition') {
      const ca = unitHasConditionFilter(a, conditionFilter) ? 0 : 1;
      const cb = unitHasConditionFilter(b, conditionFilter) ? 0 : 1;
      if (ca !== cb) return ca - cb;
    } else if (priority === 'lowest_hp_ally') {
      const pa = a.hp / Math.max(1, a.maxHp);
      const pb = b.hp / Math.max(1, b.maxHp);
      if (Math.abs(pa - pb) > 0.05) return pa - pb;
    } else {
      // 'ally_missing_buff' (padrão de buffar geral): outros aliados antes de si, depois rotação justa
      const selfA = a.id === actor.id ? 1 : 0;
      const selfB = b.id === actor.id ? 1 : 0;
      if (selfA !== selfB) return selfA - selfB;
    }

    // Rotação justa (round-robin): quem está há mais tempo sem receber este buff vem primeiro
    const ta = lastBuffTime(a);
    const tb = lastBuffTime(b);
    if (Math.abs(ta - tb) > 0.05) return ta - tb;

    const da = unitGridDistance(actor, a);
    const db = unitGridDistance(actor, b);
    if (da !== db) return da - db;
    return a.hp / Math.max(1, a.maxHp) - b.hp / Math.max(1, b.maxHp);
  });
}

function pickBestElementForSkill(
  skill: SkillDefinition,
  target: CombatUnit | null,
): ElementType | undefined {
  if (!skill.requiresElementChoice || skill.requiresElementChoice.length === 0) return undefined;
  const choices = skill.requiresElementChoice;
  if (!target) return choices[0];
  // Simple elemental counter preference
  if (target.element === 'Terra' && choices.includes('Fogo')) return 'Fogo';
  if (target.element === 'Fogo' && choices.includes('Água')) return 'Água';
  if (target.element === 'Água' && choices.includes('Vento')) return 'Vento';
  if (target.element === 'Vento' && choices.includes('Terra')) return 'Terra';
  return choices[0];
}

function isSkillOffRealtimeCooldown(unit: CombatUnit, skill: SkillDefinition): boolean {
  const sec = unit.rt?.skillCooldownsSec[skill.id] ?? 0;
  return sec <= 0.01;
}

function canUnitPaySkillCost(
  unit: CombatUnit,
  skill: SkillDefinition,
  options?: SkillExecutionOptions,
): boolean {
  if (unit.status.silencedTurns && unit.status.silencedTurns > 0 && skill.pmCost > 0) {
    return false;
  }
  const pmCost = getEffectiveSkillPmCost(unit, skill, Boolean(options?.inRunMode));
  if (unit.pm < pmCost) return false;
  if (options?.inRunMode && skill.goldCostInRun && (options.runGold ?? 0) < skill.goldCostInRun) {
    return false;
  }
  if (skill.requiresHpBelowPct !== undefined && unit.hp / Math.max(1, unit.maxHp) > skill.requiresHpBelowPct) {
    return false;
  }
  return true;
}

function prepareStateForRealtimeAction(state: GameState, actorId: string, skillId?: string): GameState {
  return {
    ...state,
    units: state.units.map((u) => {
      if (u.id !== actorId) return u;
      const nextCooldowns = { ...u.cooldowns };
      if (skillId) nextCooldowns[skillId] = 0;
      return {
        ...u,
        pa: Math.max(u.pa, u.maxPa, 3),
        usedBasicAttackThisTurn: false,
        usedSkillThisTurn: false,
        usedMonsterSpecialSkillThisTurn: false,
        usedMonsterActionThisTurn: false,
        usedConsumableThisTurn: false,
        cooldowns: nextCooldowns,
      };
    }),
  };
}

function tryExecuteRealtimeSkill(
  state: GameState,
  actorId: string,
  skill: SkillDefinition,
  tx: number,
  tz: number,
  options: SkillExecutionOptions | undefined,
  chosenElement?: ElementType,
  skipCastCheck = false,
): {
  executed: boolean;
  state: GameState;
  visuals: VisualEvent[];
  sounds: SoundEventType[];
} {
  const actor = state.units.find((u) => u.id === actorId && u.alive);
  if (!actor || !actor.rt) {
    return { executed: false, state, visuals: [], sounds: [] };
  }
  // Não permite agir nem iniciar conjuração enquanto estiver se movendo, conjurando ou consumindo
  if (!skipCastCheck && (actor.rt.isMoving || actor.rt.casting || actor.rt.consuming)) {
    return { executed: false, state, visuals: [], sounds: [] };
  }
  if (!skipCastCheck && actor.rt.globalActionLockSec > 0.01) {
    return { executed: false, state, visuals: [], sounds: [] };
  }
  if (!skipCastCheck && skill.isBasicAttack && actor.rt.attackCooldownSec > 0.01) {
    return { executed: false, state, visuals: [], sounds: [] };
  }
  if (!skipCastCheck && !skill.isBasicAttack && !isSkillOffRealtimeCooldown(actor, skill)) {
    return { executed: false, state, visuals: [], sounds: [] };
  }
  const targetAtCoord = state.units.find(
    (u) => u.alive && getUnitOccupiedTiles(u).some((c) => c.x === tx && c.z === tz),
  );
  const isFriendlySupportTarget = Boolean(
    targetAtCoord &&
      targetAtCoord.team === actor.team &&
      (skill.healBase || skill.blessingStatBonus || skill.cleanseNegativeCount || skill.agiUpBonus),
  );
  const damaging = !isFriendlySupportTarget && isDamagingSkill(skill);
  if (!skipCastCheck && damaging && actor.rt.damagingSkillLockSec > 0.01) {
    return { executed: false, state, visuals: [], sounds: [] };
  }
  if (!canUnitPaySkillCost(actor, skill, options)) {
    return { executed: false, state, visuals: [], sounds: [] };
  }

  const execOpts: SkillExecutionOptions = {
    ...options,
    chosenElement: chosenElement ?? options?.chosenElement,
  };

  const prepared = prepareStateForRealtimeAction(state, actorId, skill.id);
  const preActor = prepared.units.find((u) => u.id === actorId);
  if (!preActor) return { executed: false, state, visuals: [], sounds: [] };

  const preview = getSkillPreview(prepared, preActor, skill, tx, tz, execOpts);
  if (!preview.valid) {
    return { executed: false, state, visuals: [], sounds: [] };
  }

  // Seção 2.3 & 3.3 — PA como peso de tempo de conjuração: 0,5s * PA * max(0.25, 1 - DEX/150)
  if (
    !skipCastCheck &&
    !skill.isBasicAttack &&
    !skill.isReloadAction &&
    !skill.isPrepareAction &&
    skill.paCost > 0
  ) {
    const castSec = computeCanonicalCastTimeSec(skill.paCost, actor.attributes.DEX);
    if (castSec > 0.05) {
      const isUnitTargetedSkill =
        skill.targetType === 'ally' ||
        skill.targetType === 'self_or_ally' ||
        skill.targetType === 'enemy_or_ally' ||
        skill.targetType === 'enemy' ||
        skill.targetType === 'enemy_or_barrel' ||
        skill.targetType === 'cleave_2';
      const lockedTargetUnitId = isUnitTargetedSkill
        ? (preview.targetUnit?.id ?? targetAtCoord?.id ?? null)
        : null;
      const nextUnits = state.units.map((u) => {
        if (u.id !== actorId || !u.rt) return u;
        return {
          ...u,
          facing: tx !== u.x || tz !== u.z ? Math.atan2(tx - u.x, tz - u.z) : u.facing,
          rt: {
            ...u.rt,
            isMoving: false,
            reservedTile: null,
            passThroughWaypoints: undefined,
            moveFromX: u.x,
            moveFromZ: u.z,
            moveToX: u.x,
            moveToZ: u.z,
            moveProgress: 0,
            worldX: u.x,
            worldZ: u.z,
            casting: {
              skillId: skill.id,
              skillName: skill.name,
              targetX: tx,
              targetZ: tz,
              targetUnitId: lockedTargetUnitId,
              chosenElement: execOpts.chosenElement,
              remainingSec: castSec,
              totalSec: castSec,
              interruptible: true,
            },
            lastActionLabel: `Conjurando ${skill.name}`,
          },
        };
      });
      return {
        executed: true,
        state: {
          ...state,
          units: nextUnits,
        },
        visuals: [],
        sounds: [],
      };
    }
  }

  const res = executeSkill(prepared, actorId, skill.id, tx, tz, execOpts);
  if (res.state === prepared) {
    return { executed: false, state, visuals: [], sounds: [] };
  }

  const actorTeam = state.units.find((p) => p.id === actorId)?.team;
  const elapsedNow = state.rtElapsedSec ?? 0;
  const damagedTargetIds = new Set<string>();
  const provokedEnemyIds = new Set<string>();
  let closestEnemyTargetId: string | undefined;
  let closestEnemyDist = Infinity;

  // Qualquer ataque ou habilidade hostil contra um monstro passivo/territorial o torna agressivo de qualquer distância
  if (targetAtCoord && actorTeam && targetAtCoord.team !== actorTeam && targetAtCoord.isMonster) {
    provokedEnemyIds.add(targetAtCoord.id);
  }
  for (const u of res.state.units) {
    if (u.id === actorId) continue;
    const prevUnit = state.units.find((p) => p.id === u.id);
    if (prevUnit && u.hp < prevUnit.hp) {
      damagedTargetIds.add(u.id);
      if (actorTeam && u.team !== actorTeam && u.isMonster) {
        provokedEnemyIds.add(u.id);
      }
    }
    if (damaging && actorTeam && u.team !== actorTeam) {
      const d = gridDistance(u, { x: tx, z: tz });
      if (d < closestEnemyDist) {
        closestEnemyDist = d;
        closestEnemyTargetId = u.id;
      }
    }
  }
  const primaryAttackedId = damagedTargetIds.values().next().value ?? closestEnemyTargetId;

  // Sync continuous RT timers & re-sync world coords if knockback/dash/teleport moved anyone
  const nextUnits = res.state.units.map((u, idx) => {
    const prevUnit = state.units.find((p) => p.id === u.id);
    const rt: UnitRealtimeState = u.rt
      ? {
          ...u.rt,
          skillCooldownsSec: { ...u.rt.skillCooldownsSec },
          combatTags: u.rt.combatTags ? [...u.rt.combatTags] : [],
          passThroughWaypoints: u.rt.passThroughWaypoints
            ? u.rt.passThroughWaypoints.map((c) => ({ ...c }))
            : undefined,
        }
      : createInitialUnitRt(u, idx);

    let territorialEngaged = u.territorialEngaged;
    if (damagedTargetIds.has(u.id)) {
      rt.lastDamagedAtSec = elapsedNow;
      rt.lastDamagedByUnitId = actorId;
      rt.tookFirstDamage = true;
    }
    if (provokedEnemyIds.has(u.id) && u.alive && u.isMonster) {
      if (!territorialEngaged) {
        territorialEngaged = true;
        rt.decisionTimerSec = 0;
      }
      rt.ambushRevealed = true;
    }

    if (prevUnit && (prevUnit.x !== u.x || prevUnit.z !== u.z)) {
      // Unit was displaced by dash, teleport, or knockback — clear step & snap smoothly
      rt.isMoving = false;
      rt.reservedTile = null;
      rt.passThroughWaypoints = undefined;
      rt.moveFromX = u.x;
      rt.moveFromZ = u.z;
      rt.moveToX = u.x;
      rt.moveToZ = u.z;
      rt.moveProgress = 0;
      rt.worldX = u.x;
      rt.worldZ = u.z;
    }

    if (
      isFriendlySupportTarget &&
      targetAtCoord &&
      u.id === targetAtCoord.id &&
      isSkillPositiveAllyBuff(skill)
    ) {
      rt.lastBuffedBySkillSec = {
        ...(rt.lastBuffedBySkillSec ?? {}),
        [skill.id]: elapsedNow,
      };
    }

    if (u.id === actorId) {
      // Garantir que agir interrompe/bloqueia movimento simultâneo
      rt.isMoving = false;
      rt.reservedTile = null;
      rt.passThroughWaypoints = undefined;
      rt.moveFromX = u.x;
      rt.moveFromZ = u.z;
      rt.moveToX = u.x;
      rt.moveToZ = u.z;
      rt.moveProgress = 0;
      rt.worldX = u.x;
      rt.worldZ = u.z;

      const interval = computeUnitAttackIntervalSec(u);
      rt.attackIntervalSec = interval;
      const effCdRounds = getEffectiveSkillCooldown(u, skill);
      if (!skill.isBasicAttack && effCdRounds > 0) {
        const rawCdSec = effCdRounds * RT_ROUND_DURATION_SEC;
        // Buffs de suporte de alvo único em aliado (Bênção, Aumentar Agilidade) têm recarga ágil (1,0s)
        // para permitir buffar o grupo inteiro antes que o primeiro buff expire.
        rt.skillCooldownsSec[skill.id] =
          isFriendlySupportTarget && (skill.blessingStatBonus || skill.agiUpBonus)
            ? Math.min(rawCdSec, 1.0)
            : rawCdSec;
      }
      if (skill.isBasicAttack) {
        rt.attackCooldownSec = interval;
        rt.globalActionLockSec = Math.min(0.28, interval * 0.48);
      } else if (damaging) {
        // Damaging skills cannot overlap with basic attack in the same beat
        rt.damagingSkillLockSec = Math.max(1.1, interval * 0.85);
        rt.attackCooldownSec = Math.max(rt.attackCooldownSec, Math.min(interval, 0.95));
        rt.globalActionLockSec = 0.34;
      } else {
        rt.globalActionLockSec = 0.3;
      }
      if (damaging) {
        rt.lastAttackAtSec = elapsedNow;
        if (primaryAttackedId) rt.lastAttackedTargetId = primaryAttackedId;
      }
      rt.lastActionLabel = skill.name;
    }

    return { ...u, territorialEngaged, rt };
  });

  return {
    executed: true,
    state: {
      ...res.state,
      units: nextUnits,
      rtTick: state.rtTick,
      rtElapsedSec: state.rtElapsedSec,
    },
    visuals: res.visuals,
    sounds: res.sounds,
  };
}

function getBestAoeCenter(
  state: GameState,
  actor: CombatUnit,
  skill: SkillDefinition,
  enemies: CombatUnit[],
  options?: SkillExecutionOptions,
): { tx: number; tz: number; hitCount: number } | null {
  const prepared = prepareStateForRealtimeAction(state, actor.id, skill.id);
  const preActor = prepared.units.find((u) => u.id === actor.id);
  if (!preActor) return null;

  const chosenEl = pickBestElementForSkill(skill, enemies[0] ?? null);
  const execOpts = { ...options, chosenElement: chosenEl };

  if (skill.targetType === 'area_3x3_self') {
    const preview = getSkillPreview(prepared, preActor, skill, actor.x, actor.z, execOpts);
    if (!preview.valid) return null;
    const hitCount = enemies.filter((e) => unitGridDistance(actor, e) <= 2).length;
    return hitCount > 0 ? { tx: actor.x, tz: actor.z, hitCount } : null;
  }

  let best: { tx: number; tz: number; hitCount: number } | null = null;
  for (const enemy of enemies) {
    const closest = getClosestFootprintTile(enemy, actor);
    const preview = getSkillPreview(prepared, preActor, skill, closest.x, closest.z, execOpts);
    if (!preview.valid) continue;
    const aoeTiles = preview.aoeTiles ?? [closest];
    const hitCount = enemies.filter((e) =>
      aoeTiles.some((t) =>
        getUnitOccupiedTiles(e).some((ot) => ot.x === t.x && ot.z === t.z),
      ),
    ).length;
    if (!best || hitCount > best.hitCount) {
      best = { tx: closest.x, tz: closest.z, hitCount };
    }
  }
  return best;
}

/** Seção 1.6 regra 5 — Histerese de 5 pontos percentuais (entra em X, sai em X+5) */
function evalHysteresisBelowPct(
  rt: UnitRealtimeState,
  key: string,
  currentPct: number,
  thresholdPct: number,
): boolean {
  if (!rt.hysteresisActiveKeys) rt.hysteresisActiveKeys = {};
  const wasActive = Boolean(rt.hysteresisActiveKeys[key]);
  const nextActive = wasActive
    ? currentPct < thresholdPct + DOCTRINE_HYSTERESIS_PCT
    : currentPct < thresholdPct;
  rt.hysteresisActiveKeys[key] = nextActive;
  return nextActive;
}

function canSpendPmWithStanceFloor(
  hero: CombatUnit,
  skill: SkillDefinition,
  stance: DoctrineStance,
  options?: SkillExecutionOptions,
  bypassFloor = false,
): boolean {
  const pmCost = getEffectiveSkillPmCost(hero, skill, Boolean(options?.inRunMode));
  if (pmCost <= 0 || bypassFloor || stance.pmFloorPct <= 0 || hero.maxPm <= 0) return true;
  const floorPm = Math.floor((hero.maxPm * stance.pmFloorPct) / 100);
  return hero.pm - pmCost >= floorPm;
}

/**
 * Linha de visão limpa baseada exclusivamente em obstáculos sólidos (sem bônus de cobertura).
 */
function hasSolidLineOfSight(
  grid: TileData[][],
  ax: number,
  az: number,
  bx: number,
  bz: number,
): boolean {
  let x0 = Math.round(ax);
  let z0 = Math.round(az);
  const x1 = Math.round(bx);
  const z1 = Math.round(bz);
  const dx = Math.abs(x1 - x0);
  const dz = Math.abs(z1 - z0);
  const sx = x0 < x1 ? 1 : -1;
  const sz = z0 < z1 ? 1 : -1;
  let err = dx - dz;

  while (!(x0 === x1 && z0 === z1)) {
    const e2 = 2 * err;
    if (e2 > -dz) {
      err -= dz;
      x0 += sx;
    }
    if (e2 < dx) {
      err += dx;
      z0 += sz;
    }
    if (x0 === x1 && z0 === z1) break;
    const tile = grid[z0]?.[x0];
    if (!tile) return false;
    if (
      !tile.destroyed &&
      (tile.obstacle === 'wall' ||
        tile.obstacle === 'corner' ||
        tile.obstacle === 'pillar' ||
        tile.obstacle === 'barrel' ||
        tile.obstacle === 'explosive_barrel' ||
        tile.obstacle === 'car' ||
        tile.obstacle === 'crate' ||
        tile.obstacle === 'hay_bale')
    ) {
      return false;
    }
  }
  return true;
}

/**
 * Ângulo (0° = frente, 180° = costas) entre a orientação do alvo e a posição do observador.
 */
function computeAngleDegFromFacing(target: CombatUnit, observer: CombatUnit): number {
  const fx = Math.sin(target.facing ?? 0);
  const fz = Math.cos(target.facing ?? 0);
  const vx = observer.x - target.x;
  const vz = observer.z - target.z;
  const mag = Math.hypot(vx, vz);
  if (mag < 1e-4) return 0;
  const dot = Math.max(-1, Math.min(1, (fx * vx + fz * vz) / mag));
  return Math.round((Math.acos(dot) * 180) / Math.PI);
}

function isUnitMovingToward(
  mover: CombatUnit,
  target: GridCoord,
  elapsedSec: number,
): boolean {
  const rt = mover.rt;
  if (!rt) return false;
  const activeMove =
    rt.isMoving || (rt.lastMoveAtSec !== undefined && elapsedSec - rt.lastMoveAtSec <= 1.5);
  if (!activeMove) return false;
  const fromX = rt.isMoving ? rt.moveFromX : (rt.lastMovePrevX ?? rt.moveFromX);
  const fromZ = rt.isMoving ? rt.moveFromZ : (rt.lastMovePrevZ ?? rt.moveFromZ);
  const toX = rt.isMoving ? rt.moveToX : mover.x;
  const toZ = rt.isMoving ? rt.moveToZ : mover.z;
  const prevDist = Math.hypot(fromX - target.x, fromZ - target.z);
  const nextDist = Math.hypot(toX - target.x, toZ - target.z);
  return nextDist < prevDist - 0.1;
}

function getUnitActionStateFilter(
  unit: CombatUnit,
  elapsedSec: number,
): DoctrineActionStateFilter {
  const rt = unit.rt;
  if (!rt) return 'idle';
  if (rt.casting) return 'casting';
  if (rt.consuming) return 'consuming';
  if (rt.isMoving) return 'moving';
  if (rt.lastAttackAtSec !== undefined && elapsedSec - rt.lastAttackAtSec <= 1.2) {
    return 'attacking';
  }
  return 'idle';
}

function getUnitCompareMetricValue(
  unit: CombatUnit,
  metric: DoctrineCompareMetric,
  actor: CombatUnit,
): number {
  switch (metric) {
    case 'hp_pct':
      return Math.round((unit.hp / Math.max(1, unit.maxHp)) * 100);
    case 'pm_pct':
      return unit.maxPm > 0 ? Math.round((unit.pm / unit.maxPm) * 100) : 0;
    case 'distance':
      return unitGridDistance(actor, unit);
    case 'for_stat':
      return unit.attributes.FOR ?? 0;
    case 'rd':
      return unit.physicalRd ?? 0;
    case 'flee':
      return unit.baseFlee ?? 0;
    case 'atk':
      return unit.atk ?? unit.weaponDamage ?? 0;
    default:
      return 0;
  }
}

function estimateMinActiveBuffDurationSec(unit: CombatUnit): number {
  const s = unit.status;
  const activeTurns = [
    s.vigorTurns,
    s.blessingTurns,
    s.agiUpTurns,
    s.magicShieldTurns,
    s.concentrateTurns,
    s.warcryTurns,
    s.hiddenTurns,
    s.assumptioTurns ?? 0,
    s.tempImbueTurns ?? 0,
  ].filter((t) => t > 0);
  if (activeTurns.length === 0) return 0;
  return Number((Math.min(...activeTurns) * RT_ROUND_DURATION_SEC).toFixed(1));
}

function computeObjectiveProgressPct(state: GameState): number {
  const cr = state.contractRuntime;
  if (cr) {
    if (cr.kind === 'extraction') {
      const target = Math.max(1, cr.cargoTarget ?? cr.cargoTotal ?? 1);
      return Math.min(100, Math.round(((cr.cargoExtracted ?? 0) / target) * 100));
    }
    if (cr.kind === 'sabotage') {
      if (cr.sabotageUnitMode) {
        const total = Math.max(1, cr.sabotageTotalUnits ?? 1);
        const alive = state.units.filter((u) => u.alive && u.isSabotageTarget).length;
        return Math.min(100, Math.round(((total - alive) / total) * 100));
      }
      const list = cr.sabotageTargets ?? [];
      if (list.length === 0) return 100;
      const done = list.filter((t) => t.destroyed).length;
      return Math.min(100, Math.round((done / list.length) * 100));
    }
    if (cr.kind === 'rescue') {
      const total = Math.max(1, cr.escortTotal ?? cr.escortTotalNpcs ?? 1);
      const rescued = cr.escortEscaped ?? cr.escortEscapedCount ?? 0;
      return Math.min(100, Math.round((rescued / total) * 100));
    }
    if (cr.kind === 'defense') {
      const targetSec = cr.surviveTargetSec ?? 45;
      return Math.min(100, Math.round(((state.rtElapsedSec ?? 0) / Math.max(1, targetSec)) * 100));
    }
  }
  const obj = state.objectiveRuntime;
  if (obj) {
    if (obj.id === 'point_defense') {
      const target = Math.max(1, obj.surviveTargetSec ?? 20);
      return Math.min(100, Math.round(((obj.holdProgressSec ?? 0) / target) * 100));
    }
    if (obj.id === 'endurance') {
      const target = Math.max(1, obj.surviveTargetSec ?? 40);
      return Math.min(100, Math.round(((state.rtElapsedSec ?? 0) / target) * 100));
    }
    if (obj.id === 'evacuation' || obj.id === 'ordered_retreat') {
      const req = Math.max(1, obj.requiredHeroEscapes ?? 1);
      return Math.min(100, Math.round(((obj.escapedHeroIds?.length ?? 0) / req) * 100));
    }
  }
  const enemies = state.units.filter((u) => u.isMonster);
  if (enemies.length === 0) return 100;
  const dead = enemies.filter((u) => !u.alive).length;
  return Math.round((dead / enemies.length) * 100);
}

function computeRemainingTimeSec(state: GameState): number {
  const elapsed = state.rtElapsedSec ?? 0;
  const limit =
    state.objectiveRuntime?.timeLimitSec ??
    state.objectiveRuntime?.surviveTargetSec ??
    state.contractRuntime?.timeLimitSec ??
    state.contractRuntime?.surviveTargetSec;
  if (!limit || limit <= 0) return 999;
  return Math.max(0, Number((limit - elapsed).toFixed(1)));
}

function computeCurrentWaveNumber(state: GameState): number {
  if (state.contractRuntime?.reinforcementWave !== undefined) {
    return 1 + Math.max(0, state.contractRuntime.reinforcementWave);
  }
  if (state.objectiveRuntime?.reinforcementsTriggeredCount !== undefined) {
    return 1 + Math.max(0, state.objectiveRuntime.reinforcementsTriggeredCount);
  }
  return 1;
}

function computeArenaEdgeDistance(grid: TileData[][], unit: CombatUnit): number {
  const h = grid.length;
  const w = grid[0]?.length ?? 0;
  if (h === 0 || w === 0) return 0;
  return Math.min(unit.x, unit.z, Math.max(0, w - 1 - unit.x), Math.max(0, h - 1 - unit.z));
}

function evalQuantified<T>(
  items: T[],
  predicate: (item: T) => boolean,
  clause: Partial<DoctrineConditionClause>,
  defaultMin = 1,
): { matched: boolean; count: number; total: number } {
  const total = items.length;
  const count = items.filter(predicate).length;
  const q = clause.quantifier ?? 'any';
  if (q === 'all') {
    return { matched: total > 0 && count === total, count, total };
  }
  if (q === 'none') {
    return { matched: count === 0, count, total };
  }
  if (q === 'at_least_n') {
    const req = clause.threshold ?? defaultMin;
    return { matched: count >= req, count, total };
  }
  return { matched: count >= 1, count, total };
}

function evalNumericWithClause(
  value: number,
  clause: Partial<DoctrineConditionClause>,
  defaultThreshold: number,
  defaultOp: 'lt' | 'lte' | 'gt' | 'gte' | 'eq',
): boolean {
  const thr = clause.threshold ?? defaultThreshold;
  const op = clause.comparator ?? defaultOp;
  return evaluateNumericComparator(value, op, thr, clause.thresholdMax);
}

function evaluateSingleDoctrineClause(
  clause: DoctrineConditionClause & { id: string },
  actor: CombatUnit,
  stance: DoctrineStance,
  state: GameState,
  allies: CombatUnit[],
  preferredEnemies: CombatUnit[],
  reservedSet: Set<string>,
  options?: SkillExecutionOptions,
  clauseTagSuffix = 'a',
): { matched: boolean; failReason: string } {
  const rt = actor.rt!;
  const elapsedSec = state.rtElapsedSec ?? 0;
  const target =
    preferredEnemies.find((e) => e.id === rt.currentTargetId) ??
    [...preferredEnemies].sort((a, b) => unitGridDistance(actor, a) - unitGridDistance(actor, b))[0] ??
    null;

  const evalRaw = (): { matched: boolean; failReason: string } => {
    switch (clause.condition) {
      case 'always':
        return { matched: true, failReason: '' };

      // --- Família Próprio ---
      case 'self_hp_below': {
        const thr = clause.threshold ?? 35;
        const pct = (actor.hp / Math.max(1, actor.maxHp)) * 100;
        const ok = clause.comparator
          ? evalNumericWithClause(pct, clause, thr, 'lt')
          : evalHysteresisBelowPct(rt, `${clause.id}_${clauseTagSuffix}_self_hp`, pct, thr);
        return { matched: ok, failReason: `meu PV em ${Math.round(pct)}%` };
      }
      case 'self_pm_below': {
        const thr = clause.threshold ?? 25;
        if (actor.maxPm <= 0) return { matched: false, failReason: 'sem barra de PM' };
        const pct = (actor.pm / actor.maxPm) * 100;
        const ok = clause.comparator
          ? evalNumericWithClause(pct, clause, thr, 'lt')
          : evalHysteresisBelowPct(rt, `${clause.id}_${clauseTagSuffix}_self_pm`, pct, thr);
        return { matched: ok, failReason: `meu PM em ${Math.round(pct)}%` };
      }
      case 'self_has_condition': {
        const ok = unitHasConditionFilter(actor, clause.conditionFilter);
        return { matched: ok, failReason: 'sem condição ativa em mim' };
      }
      case 'self_cast_interrupted': {
        const ok =
          rt.lastCastInterruptedAtSec !== undefined &&
          rt.lastCastInterruptedAtSec >= 0 &&
          elapsedSec - rt.lastCastInterruptedAtSec <= 3.0;
        return { matched: ok, failReason: 'nenhuma conjuração interrompida recente' };
      }
      case 'skill_ready': {
        const skills = getUnitSkillsForCombatUnit(actor, Boolean(options?.inRunMode)).filter(
          (s) => s.category === 'class_skill',
        );
        if (clause.skillId) {
          const targetSkill = skills.find((s) => s.id === clause.skillId);
          const ok = Boolean(
            targetSkill &&
              isSkillOffRealtimeCooldown(actor, targetSkill) &&
              canUnitPaySkillCost(actor, targetSkill, options) &&
              canSpendPmWithStanceFloor(actor, targetSkill, stance, options),
          );
          return {
            matched: ok,
            failReason: `habilidade ${targetSkill?.name ?? clause.skillId} em recarga/PM`,
          };
        }
        const ok = skills.some(
          (s) =>
            isSkillOffRealtimeCooldown(actor, s) &&
            canUnitPaySkillCost(actor, s, options) &&
            canSpendPmWithStanceFloor(actor, s, stance, options),
        );
        return { matched: ok, failReason: 'nenhuma habilidade pronta acima do piso de PM' };
      }
      case 'self_flanked': {
        const adjCount = preferredEnemies.filter((e) => unitGridDistance(actor, e) <= 1).length;
        return { matched: adjCount >= 2, failReason: `apenas ${adjCount} inimigo(s) adjacente(s)` };
      }
      case 'self_in_cover': {
        // RO Online: efeitos de cobertura removidos; obstáculos são apenas bloqueio físico/LoS
        return { matched: false, failReason: 'efeitos de cobertura desativados (estilo RO)' };
      }
      case 'self_on_high_ground': {
        const tile = state.grid[actor.z]?.[actor.x];
        const ok = Boolean(tile && tile.elevation > 0);
        return { matched: ok, failReason: 'não estou em terreno elevado' };
      }

      // --- Família Aliado ---
      case 'ally_hp_below': {
        const thr = clause.threshold ?? 40;
        const livingAllies = allies.filter((a) => a.alive && !a.npcEscaped);
        if (clause.quantifier && clause.quantifier !== 'any') {
          const res = evalQuantified(
            livingAllies,
            (a) =>
              evalNumericWithClause((a.hp / Math.max(1, a.maxHp)) * 100, clause, thr, 'lt'),
            clause,
            1,
          );
          return { matched: res.matched, failReason: `${res.count}/${res.total} aliados satisfazem` };
        }
        if (clause.comparator) {
          const ok = livingAllies.some((a) =>
            evalNumericWithClause((a.hp / Math.max(1, a.maxHp)) * 100, clause, thr, 'lt'),
          );
          return { matched: ok, failReason: `nenhum aliado com PV ${clause.comparator} ${thr}%` };
        }
        const minPct = livingAllies.reduce(
          (mn, a) => Math.min(mn, (a.hp / Math.max(1, a.maxHp)) * 100),
          100,
        );
        const ok = evalHysteresisBelowPct(rt, `${clause.id}_${clauseTagSuffix}_ally_hp`, minPct, thr);
        return { matched: ok, failReason: `aliado mais ferido em ${Math.round(minPct)}%` };
      }
      case 'ally_has_condition':
      case 'ally_debuffed': {
        const livingAllies = allies.filter((a) => a.alive && !a.npcEscaped);
        const res = evalQuantified(
          livingAllies,
          (a) => unitHasConditionFilter(a, clause.conditionFilter),
          clause,
          1,
        );
        return {
          matched: res.matched,
          failReason: `${res.count}/${res.total} aliados com condição ativa`,
        };
      }
      case 'ally_missing_buff': {
        const livingAllies = allies.filter((a) => a.alive && !a.npcEscaped);
        const buffFilter: DoctrineStatusFilter =
          clause.conditionFilter && clause.conditionFilter !== 'any'
            ? clause.conditionFilter
            : 'any_buff';
        const res = evalQuantified(
          livingAllies,
          (a) => !unitHasConditionFilter(a, buffFilter),
          clause,
          1,
        );
        return {
          matched: res.matched,
          failReason:
            res.count === 0
              ? 'todos os aliados já possuem o buff'
              : `${res.count}/${res.total} aliados sem o buff`,
        };
      }
      case 'ally_died': {
        const recentDeath =
          rt.lastAllyDiedAtSec !== undefined && elapsedSec - rt.lastAllyDiedAtSec <= 4.0;
        const hasAllyCorpse = state.units.some(
          (u) => !u.alive && Boolean(u.hasCorpse) && u.team === actor.team,
        );
        return { matched: recentDeath || hasAllyCorpse, failReason: 'nenhum aliado caído' };
      }
      case 'allies_alive_below': {
        const thr = clause.threshold ?? 2;
        const count = allies.filter((a) => a.alive && !a.npcEscaped).length;
        const ok = evalNumericWithClause(count, clause, thr, 'lt');
        return { matched: ok, failReason: `${count} aliados vivos` };
      }
      case 'ally_without_cover': {
        const ok = allies.some(
          (a) => a.alive && !a.npcEscaped && a.id !== actor.id && !isTileInCover(state.grid, a.x, a.z),
        );
        return { matched: ok, failReason: 'todos aliados em cobertura' };
      }
      case 'ally_casting': {
        const livingAllies = allies.filter((a) => a.alive && !a.npcEscaped && a.id !== actor.id);
        const res = evalQuantified(livingAllies, (a) => Boolean(a.rt?.casting), clause, 1);
        return { matched: res.matched, failReason: `${res.count} aliado(s) conjurando` };
      }

      // --- Família Inimigo ---
      case 'enemy_hp_below': {
        const thr = clause.threshold ?? 35;
        if (preferredEnemies.length === 0) return { matched: false, failReason: 'sem inimigos visíveis' };
        if (clause.quantifier && clause.quantifier !== 'any') {
          const res = evalQuantified(
            preferredEnemies,
            (e) => evalNumericWithClause((e.hp / Math.max(1, e.maxHp)) * 100, clause, thr, 'lt'),
            clause,
            1,
          );
          return { matched: res.matched, failReason: `${res.count}/${res.total} inimigos satisfazem` };
        }
        if (clause.comparator) {
          const ok = preferredEnemies.some((e) =>
            evalNumericWithClause((e.hp / Math.max(1, e.maxHp)) * 100, clause, thr, 'lt'),
          );
          return { matched: ok, failReason: `nenhum inimigo satisfaz PV ${clause.comparator} ${thr}%` };
        }
        const minPct = preferredEnemies.reduce(
          (mn, e) => Math.min(mn, (e.hp / Math.max(1, e.maxHp)) * 100),
          100,
        );
        const ok = evalHysteresisBelowPct(rt, `${clause.id}_${clauseTagSuffix}_enemy_hp`, minPct, thr);
        return { matched: ok, failReason: `menor PV inimigo em ${Math.round(minPct)}%` };
      }
      case 'enemy_flee_above': {
        const thr = clause.threshold ?? 12;
        const ok = preferredEnemies.some((e) => evalNumericWithClause(e.baseFlee, clause, thr, 'gt'));
        return { matched: ok, failReason: `nenhum inimigo com esquiva > ${thr}` };
      }
      case 'enemy_rd_above': {
        const thr = clause.threshold ?? 8;
        const ok = preferredEnemies.some((e) => evalNumericWithClause(e.physicalRd, clause, thr, 'gt'));
        return { matched: ok, failReason: `nenhum inimigo com RD > ${thr}` };
      }
      case 'enemy_immune_my_element': {
        const myEl = getHeroAttackElement(actor);
        const ok = preferredEnemies.some(
          (e) =>
            Boolean(e.immuneElements?.includes(myEl)) ||
            Boolean(e.absorbElements?.includes(myEl)) ||
            getElementMultiplier(myEl, e.element) < 1.0,
        );
        return { matched: ok, failReason: `nenhum inimigo resistente/imune a ${myEl}` };
      }
      case 'enemy_casting': {
        const res = evalQuantified(preferredEnemies, (e) => Boolean(e.rt?.casting), clause, 1);
        return { matched: res.matched, failReason: `${res.count} inimigo(s) conjurando` };
      }
      case 'enemies_in_area_3x3':
      case 'enemies_clustered': {
        const minCount = clause.threshold ?? 2;
        const ok = preferredEnemies.some(
          (e) => preferredEnemies.filter((o) => unitGridDistance(e, o) <= 2).length >= minCount,
        );
        return { matched: ok, failReason: `menos de ${minCount} inimigos em 3x3` };
      }
      case 'enemy_isolated': {
        const ok = preferredEnemies.some((e) => {
          const others = preferredEnemies.filter((o) => o.id !== e.id);
          return others.length === 0 || others.every((o) => unitGridDistance(e, o) > 2);
        });
        return { matched: ok, failReason: 'nenhum inimigo isolado' };
      }
      case 'target_died_or_out_of_range': {
        if (!rt.currentTargetId) return { matched: false, failReason: 'sem alvo travado anterior' };
        const prevTarget = state.units.find((u) => u.id === rt.currentTargetId);
        const ok =
          !prevTarget ||
          !prevTarget.alive ||
          !isTargetWithinAttackRange(actor, prevTarget, Math.max(1, actor.weaponRange));
        return { matched: ok, failReason: 'alvo atual vivo e no alcance' };
      }
      case 'enemy_is_top_damage': {
        const ok = preferredEnemies.some((e) => (e.totalDamageDealt ?? 0) > 0);
        return { matched: ok, failReason: 'nenhum inimigo causou dano ainda' };
      }
      case 'enemy_in_weapon_range': {
        const res = evalQuantified(
          preferredEnemies,
          (e) => isTargetWithinAttackRange(actor, e, Math.max(1, actor.weaponRange)),
          clause,
          1,
        );
        return { matched: res.matched, failReason: `${res.count} inimigo(s) no alcance` };
      }
      case 'no_enemies_remaining': {
        const aliveEnemies = state.units.filter(
          (u) => u.alive && u.team !== actor.team && !u.npcEscaped,
        );
        const ok = aliveEnemies.length === 0;
        return { matched: ok, failReason: `ainda há ${aliveEnemies.length} inimigo(s) vivo(s)` };
      }

      // --- Família Posição ---
      case 'distance_to_target_gt': {
        const thr = clause.threshold ?? 3;
        if (!target) return { matched: false, failReason: 'sem inimigo' };
        const dist = unitGridDistance(actor, target);
        const ok = evalNumericWithClause(dist, clause, thr, 'gt');
        return { matched: ok, failReason: `distância ${dist}` };
      }
      case 'path_blocked': {
        if (!target) return { matched: false, failReason: 'sem alvo' };
        if (isTargetWithinAttackRange(actor, target, Math.max(1, actor.weaponRange))) {
          return { matched: false, failReason: 'alvo já no alcance' };
        }
        const goal = getClosestFootprintTile(target, actor);
        const step = findNextFluidStepToward(state.grid, state.units, actor, [goal], reservedSet);
        return { matched: step === null, failReason: 'caminho livre' };
      }
      case 'destructible_within': {
        const thr = clause.threshold ?? 3;
        const hasBarrel = state.grid.some((row) =>
          row.some(
            (t) =>
              !t.destroyed &&
              (t.obstacle === 'explosive_barrel' || t.obstacle === 'barrel') &&
              gridDistance(actor, { x: t.x, z: t.z }) <= thr,
          ),
        );
        const hasSabotage = (state.contractRuntime?.sabotageTargets ?? []).some(
          (s) => !s.destroyed && gridDistance(actor, { x: s.x, z: s.z }) <= thr,
        );
        return { matched: hasBarrel || hasSabotage, failReason: `sem objeto destrutível em ${thr} cas.` };
      }

      // --- Família Objetivo ---
      case 'objective_active': {
        const cr = state.contractRuntime;
        const obj = state.objectiveRuntime;
        if (cr) {
          if (cr.kind === 'extraction') {
            const carrying = (actor.cargoCarriedCount ?? 0) > 0;
            const hasNode = (cr.cargoNodes ?? []).some((n) => !n.collected);
            return { matched: carrying || hasNode, failReason: 'extração concluída' };
          }
          if (cr.kind === 'sabotage') {
            const ok =
              (cr.sabotageTargets ?? []).some((t) => !t.destroyed) ||
              state.units.some((u) => u.alive && u.isSabotageTarget) ||
              cr.safeZoneTiles.length > 0;
            return { matched: ok, failReason: 'sabotagem concluída' };
          }
          if (cr.kind === 'rescue') {
            const ok = state.units.some((u) => u.alive && u.isEscortNpc && !u.npcRescued);
            return { matched: ok, failReason: 'cativo já liberto' };
          }
          return { matched: cr.kind === 'defense', failReason: 'sem objetivo operacional' };
        }
        if (obj) {
          const isSpecial =
            obj.id === 'point_defense' ||
            obj.id === 'ordered_retreat' ||
            obj.id === 'evacuation' ||
            obj.id === 'hunt' ||
            obj.id === 'endurance';
          return { matched: isSpecial, failReason: 'objetivo é eliminação padrão' };
        }
        return { matched: false, failReason: 'sem objetivo especial ativo' };
      }
      case 'mode_npc': {
        const activeNpcs = state.units.filter((u) => u.alive && u.isEscortNpc && !u.npcEscaped);
        return {
          matched: activeNpcs.length > 0,
          failReason: 'sem NPC de resgate ou escolta ativo',
        };
      }
      case 'mode_package': {
        const cr = state.contractRuntime;
        const hasOpenCargo = (cr?.cargoNodes ?? []).some((n) => !n.collected && !n.destroyed);
        const hasCarriedCargo = state.units.some(
          (u) => u.alive && u.team === actor.team && (u.cargoCarriedCount ?? 0) > 0,
        );
        const hasIntactCrates = (cr?.defenseCrates ?? []).some((c) => !c.destroyed);
        return {
          matched: hasOpenCargo || hasCarriedCargo || hasIntactCrates,
          failReason: 'sem pacote (carga ou caixa de proteção) ativo',
        };
      }
      case 'package_on_ground': {
        const openCargo = (state.contractRuntime?.cargoNodes ?? []).filter(
          (n) => !n.collected && !n.destroyed,
        );
        return {
          matched: openCargo.length > 0,
          failReason: 'nenhum pacote disponível no chão',
        };
      }
      case 'self_carrying_package': {
        const count = actor.cargoCarriedCount ?? 0;
        return {
          matched: count > 0,
          failReason: 'não estou carregando pacote',
        };
      }
      case 'ally_carrying_package': {
        const carriers = allies.filter(
          (a) => a.alive && a.id !== actor.id && !a.npcEscaped && (a.cargoCarriedCount ?? 0) > 0,
        );
        return {
          matched: carriers.length > 0,
          failReason: 'nenhum aliado carregando pacote',
        };
      }
      case 'defense_crate_active': {
        const crates = (state.contractRuntime?.defenseCrates ?? []).filter((c) => !c.destroyed);
        return {
          matched: crates.length > 0,
          failReason: 'nenhuma caixa de proteção intacta na sala',
        };
      }
      case 'mode_target': {
        const cr = state.contractRuntime;
        const hasTargetUnit = state.units.some(
          (u) =>
            u.alive &&
            u.team !== actor.team &&
            !isUnitUntargetable(u) &&
            (Boolean(u.isSabotageTarget) ||
              u.monsterSubclass === 'pupa' ||
              u.monsterSubclass === 'ovo_besouro_ladrao'),
        );
        const hasSabotageTile = (cr?.sabotageTargets ?? []).some((t) => !t.destroyed);
        return {
          matched: hasTargetUnit || hasSabotageTile,
          failReason: 'sem alvo (pupas, ovos ou sabotagem) ativo',
        };
      }
      case 'protected_hp_below': {
        const thr = clause.threshold ?? 60;
        const npc = state.units.find((u) => u.alive && u.isEscortNpc && !u.npcEscaped);
        if (npc) {
          const pct = (npc.hp / Math.max(1, npc.maxHp)) * 100;
          const ok = clause.comparator
            ? evalNumericWithClause(pct, clause, thr, 'lt')
            : evalHysteresisBelowPct(rt, `${clause.id}_${clauseTagSuffix}_prot_hp`, pct, thr);
          return { matched: ok, failReason: `NPC protegido em ${Math.round(pct)}% PV` };
        }
        const crates = (state.contractRuntime?.defenseCrates ?? []).filter((c) => !c.destroyed);
        if (crates.length > 0) {
          const minPct = crates.reduce(
            (mn, c) => Math.min(mn, (c.hp / Math.max(1, c.maxHp)) * 100),
            100,
          );
          const ok = clause.comparator
            ? evalNumericWithClause(minPct, clause, thr, 'lt')
            : evalHysteresisBelowPct(rt, `${clause.id}_${clauseTagSuffix}_prot_hp`, minPct, thr);
          return { matched: ok, failReason: `caixa protegida em ${Math.round(minPct)}% PV` };
        }
        return { matched: false, failReason: 'sem NPC ou caixa protegida na sala' };
      }

      // --- Família Econômico ---
      case 'pm_below_next_cost': {
        if (actor.maxPm <= 0) return { matched: false, failReason: 'sem barra de PM' };
        const floorPm = Math.floor((actor.maxPm * stance.pmFloorPct) / 100);
        const skills = getUnitSkillsForCombatUnit(actor, Boolean(options?.inRunMode)).filter(
          (s) => s.category === 'class_skill' && s.pmCost > 0,
        );
        const minCost = skills.length > 0 ? Math.min(...skills.map((s) => s.pmCost)) : 3;
        const ok = actor.pm - minCost < floorPm || actor.pm < minCost;
        return { matched: ok, failReason: `PM suficiente (${actor.pm}/${actor.maxPm})` };
      }
      case 'has_consumable': {
        const potion = getHeroAvailablePotion(actor, options);
        const ready = Boolean(potion) && (rt.consumableCooldownSec ?? 0) <= 0.01 && !rt.consuming;
        return { matched: ready, failReason: 'sem consumível pronto' };
      }

      // --- Família Engajamento (Seção 6.6.3 — 4 gatilhos) ---
      case 'target_being_attacked': {
        const res = evalQuantified(
          preferredEnemies,
          (e) =>
            e.rt?.lastDamagedAtSec !== undefined && elapsedSec - e.rt.lastDamagedAtSec <= 2.5,
          clause,
          1,
        );
        return { matched: res.matched, failReason: 'nenhum inimigo recebendo dano recente' };
      }
      case 'target_being_attacked_by_me': {
        const res = evalQuantified(
          preferredEnemies,
          (e) =>
            e.rt?.lastDamagedByUnitId === actor.id &&
            e.rt?.lastDamagedAtSec !== undefined &&
            elapsedSec - e.rt.lastDamagedAtSec <= 2.5,
          clause,
          1,
        );
        return { matched: res.matched, failReason: 'nenhum alvo sofrendo dano meu recente' };
      }
      case 'target_is_attacking': {
        const res = evalQuantified(
          preferredEnemies,
          (e) =>
            Boolean(e.rt?.casting) ||
            (e.rt?.lastAttackAtSec !== undefined && elapsedSec - e.rt.lastAttackAtSec <= 1.8),
          clause,
          1,
        );
        return { matched: res.matched, failReason: 'nenhum inimigo em ação ofensiva' };
      }
      case 'target_attacking_me': {
        const res = evalQuantified(
          preferredEnemies,
          (e) =>
            e.rt?.currentTargetId === actor.id || e.rt?.lastAttackedTargetId === actor.id,
          clause,
          1,
        );
        return { matched: res.matched, failReason: 'nenhum inimigo me mirando' };
      }

      // --- Família Movimento (Seção 6.6.4 — 4 gatilhos) ---
      case 'enemy_moving_toward_me': {
        const res = evalQuantified(
          preferredEnemies,
          (e) => isUnitMovingToward(e, actor, elapsedSec),
          clause,
          1,
        );
        return { matched: res.matched, failReason: 'nenhum inimigo se aproximando de mim' };
      }
      case 'enemy_moving_toward_ally': {
        const otherAllies = allies.filter((a) => a.alive && !a.npcEscaped && a.id !== actor.id);
        const res = evalQuantified(
          preferredEnemies,
          (e) => otherAllies.some((a) => isUnitMovingToward(e, a, elapsedSec)),
          clause,
          1,
        );
        return { matched: res.matched, failReason: 'nenhum inimigo se aproximando de aliado' };
      }
      case 'enemy_moving_toward_protected': {
        const protectedUnit = state.units.find(
          (u) => u.alive && u.isEscortNpc && !u.npcEscaped,
        );
        if (!protectedUnit) return { matched: false, failReason: 'sem protegido na sala' };
        const res = evalQuantified(
          preferredEnemies,
          (e) => isUnitMovingToward(e, protectedUnit, elapsedSec),
          clause,
          1,
        );
        return { matched: res.matched, failReason: 'nenhum inimigo indo ao protegido' };
      }
      case 'enemy_moving_toward_carrier': {
        const carriers = allies.filter(
          (a) => a.alive && !a.npcEscaped && (a.cargoCarriedCount ?? 0) > 0,
        );
        if (carriers.length === 0) return { matched: false, failReason: 'sem portador de carga' };
        const res = evalQuantified(
          preferredEnemies,
          (e) => carriers.some((c) => isUnitMovingToward(e, c, elapsedSec)),
          clause,
          1,
        );
        return { matched: res.matched, failReason: 'nenhum inimigo indo ao portador' };
      }

      // --- Família Percepção (Seção 6.6.5 — 4 gatilhos) ---
      case 'angle_to_target': {
        if (!target) return { matched: false, failReason: 'sem alvo' };
        const ang = computeAngleDegFromFacing(actor, target);
        const ok = evalNumericWithClause(ang, clause, 60, 'lte');
        return { matched: ok, failReason: `ângulo para alvo ${ang}°` };
      }
      case 'target_in_range': {
        const thr = clause.threshold ?? Math.max(1, actor.weaponRange);
        const res = evalQuantified(
          preferredEnemies,
          (e) => isTargetWithinAttackRange(actor, e, thr),
          clause,
          1,
        );
        return { matched: res.matched, failReason: `${res.count} alvo(s) em alcance ${thr}` };
      }
      case 'line_of_sight_clear': {
        if (!target) return { matched: false, failReason: 'sem alvo' };
        const ok = hasSolidLineOfSight(state.grid, actor.x, actor.z, target.x, target.z);
        return { matched: ok, failReason: 'linha de visão bloqueada por obstáculo sólido' };
      }
      case 'target_visible': {
        const ok = preferredEnemies.some((e) => e.status.hiddenTurns === 0);
        return { matched: ok, failReason: 'nenhum alvo visível' };
      }

      // --- Família Espaço (Seção 6.6.5 — 5 gatilhos) ---
      case 'distance_to_point': {
        const pt = clause.pointCoord ?? {
          x: Math.floor((state.grid[0]?.length ?? 12) / 2),
          z: Math.floor(state.grid.length / 2),
        };
        const dist = gridDistance(actor, pt);
        const ok = evalNumericWithClause(dist, clause, 3, 'lte');
        return { matched: ok, failReason: `distância até (${pt.x},${pt.z}) = ${dist}` };
      }
      case 'distance_to_arena_edge': {
        const dist = computeArenaEdgeDistance(state.grid, actor);
        const ok = evalNumericWithClause(dist, clause, 2, 'lte');
        return { matched: ok, failReason: `distância até borda = ${dist}` };
      }
      case 'distance_between_allies': {
        const otherAllies = allies.filter((a) => a.alive && !a.npcEscaped && a.id !== actor.id);
        if (otherAllies.length === 0) return { matched: false, failReason: 'sem outros aliados' };
        const minDist = Math.min(...otherAllies.map((a) => unitGridDistance(actor, a)));
        const ok = evalNumericWithClause(minDist, clause, 3, 'lte');
        return { matched: ok, failReason: `aliado mais próximo a ${minDist} cas.` };
      }
      case 'allies_nearby_count': {
        const nearby = allies.filter(
          (a) => a.alive && !a.npcEscaped && a.id !== actor.id && unitGridDistance(actor, a) <= 3,
        ).length;
        const ok = evalNumericWithClause(nearby, clause, 2, 'gte');
        return { matched: ok, failReason: `${nearby} aliado(s) próximo(s)` };
      }
      case 'flank_angle': {
        if (!target) return { matched: false, failReason: 'sem alvo' };
        const ang = computeAngleDegFromFacing(target, actor);
        const ok = evalNumericWithClause(ang, clause, 90, 'gte');
        return { matched: ok, failReason: `ângulo de flanqueio ${ang}°` };
      }

      // --- Família Tempo (Seção 6.6.5 — 4 gatilhos) ---
      case 'elapsed_time': {
        const ok = evalNumericWithClause(elapsedSec, clause, 15, 'gte');
        return { matched: ok, failReason: `tempo decorrido ${elapsedSec.toFixed(1)}s` };
      }
      case 'remaining_time': {
        const rem = computeRemainingTimeSec(state);
        if (rem >= 999) return { matched: false, failReason: 'sala sem limite de tempo' };
        const ok = evalNumericWithClause(rem, clause, 20, 'lte');
        return { matched: ok, failReason: `tempo restante ${rem.toFixed(1)}s` };
      }
      case 'match_phase': {
        const phase =
          elapsedSec < 15 ? 'early' : elapsedSec < 35 ? 'mid' : 'late';
        const want = clause.matchPhase ?? 'early';
        return { matched: phase === want, failReason: `fase atual: ${phase}` };
      }
      case 'active_buff_duration': {
        const dur = estimateMinActiveBuffDurationSec(actor);
        const ok = evalNumericWithClause(dur, clause, 4, 'lte');
        return { matched: ok, failReason: `buff ativo dura ${dur.toFixed(1)}s` };
      }

      // --- Família Estado da Partida (Seção 6.6.5 — 6 gatilhos) ---
      case 'death_count': {
        const dead = state.units.filter((u) => !u.alive).length;
        const ok = evalNumericWithClause(dead, clause, 1, 'gte');
        return { matched: ok, failReason: `${dead} morte(s) na partida` };
      }
      case 'current_wave': {
        const wave = computeCurrentWaveNumber(state);
        const ok = evalNumericWithClause(wave, clause, 2, 'gte');
        return { matched: ok, failReason: `onda atual = ${wave}` };
      }
      case 'living_summons_count': {
        const summons = state.units.filter(
          (u) => u.alive && Boolean(u.summonedByUnitId),
        ).length;
        const ok = evalNumericWithClause(summons, clause, 1, 'gte');
        return { matched: ok, failReason: `${summons} invocação(ões) viva(s)` };
      }
      case 'objective_progress': {
        const pct = computeObjectiveProgressPct(state);
        const ok = evalNumericWithClause(pct, clause, 50, 'gte');
        return { matched: ok, failReason: `progresso do objetivo ${pct}%` };
      }
      case 'my_current_action': {
        const cur = getUnitActionStateFilter(actor, elapsedSec);
        const want = clause.actionStateFilter ?? 'any';
        return { matched: want === 'any' || cur === want, failReason: `minha ação atual: ${cur}` };
      }
      case 'self_being_attacked': {
        const hitRecent =
          rt.lastDamagedAtSec !== undefined && elapsedSec - rt.lastDamagedAtSec <= 2.5;
        const targeted = preferredEnemies.some((e) => e.rt?.currentTargetId === actor.id);
        return { matched: hitRecent || targeted, failReason: 'não estou sendo atacado' };
      }

      // --- Família Comparação (Seção 6.6.5 — 2 gatilhos) ---
      case 'relative_comparison': {
        if (!target) return { matched: false, failReason: 'sem alvo para comparar' };
        const metric = clause.compareMetric ?? 'hp_pct';
        const myVal = getUnitCompareMetricValue(actor, metric, actor);
        const targetVal = getUnitCompareMetricValue(target, metric, actor);
        const op = clause.comparator ?? 'gt';
        const ok = evaluateNumericComparator(myVal, op, targetVal);
        return { matched: ok, failReason: `meu ${metric}=${myVal} vs alvo=${targetVal}` };
      }
      case 'entity_distance_comparison': {
        if (!target) return { matched: false, failReason: 'sem inimigo' };
        const protectedOrAlly =
          state.units.find((u) => u.alive && u.isEscortNpc && !u.npcEscaped) ??
          allies
            .filter((a) => a.alive && !a.npcEscaped && a.id !== actor.id)
            .sort((a, b) => a.maxHp - b.maxHp)[0];
        if (!protectedOrAlly) return { matched: false, failReason: 'sem aliado/protegido' };
        const dAlly = unitGridDistance(target, protectedOrAlly);
        const dMe = unitGridDistance(target, actor);
        const op = clause.comparator ?? 'lt';
        const ok = evaluateNumericComparator(dAlly, op, dMe);
        return {
          matched: ok,
          failReason: `dist(inimigo, aliado)=${dAlly} vs dist(inimigo, mim)=${dMe}`,
        };
      }

      // --- Família Tags (Seção 6.6.5 & 6.6.7 — 2 gatilhos) ---
      case 'target_has_tag': {
        const tagId = clause.tagId ?? 'focus';
        const allCandidates = [...preferredEnemies, ...allies];
        const res = evalQuantified(
          allCandidates,
          (u) => unitHasVisibleTag(u, actor, tagId),
          clause,
          1,
        );
        const label = DOCTRINE_TAG_LABELS[tagId] ?? tagId;
        return { matched: res.matched, failReason: `nenhum alvo com tag ${label}` };
      }
      case 'tag_count': {
        const tagId = clause.tagId ?? 'focus';
        const allCandidates = [...preferredEnemies, ...allies];
        const count = allCandidates.filter((u) =>
          unitHasVisibleTag(u, actor, tagId),
        ).length;
        const ok = evalNumericWithClause(count, clause, 1, 'gte');
        const label = DOCTRINE_TAG_LABELS[tagId] ?? tagId;
        return { matched: ok, failReason: `${count} unidade(s) com tag ${label}` };
      }

      // --- Compatibilidade legada ---
      case 'enemy_within_tiles': {
        const dist = clause.threshold ?? 2;
        const ok = preferredEnemies.some((e) => unitGridDistance(actor, e) <= dist);
        return { matched: ok, failReason: `nenhum inimigo a ≤ ${dist} cas.` };
      }
      case 'self_surrounded': {
        const minCount = clause.threshold ?? 2;
        const nearby = preferredEnemies.filter((e) => unitGridDistance(actor, e) <= 2).length;
        return { matched: nearby >= minCount, failReason: `${nearby} inimigo(s) próximo(s)` };
      }
      case 'pm_above': {
        const pct = (clause.threshold ?? 25) / 100;
        const ok = actor.maxPm > 0 && actor.pm / actor.maxPm >= pct;
        return { matched: ok, failReason: `PM abaixo de ${clause.threshold ?? 25}%` };
      }
      default:
        return { matched: false, failReason: 'gatilho inativo' };
    }
  };

  const res = evalRaw();
  if (clause.negate) {
    return {
      matched: !res.matched,
      failReason: res.matched ? 'condição negada (NÃO) estava verdadeira' : '',
    };
  }
  return res;
}

function evaluateDoctrineTrigger(
  trigger: DoctrineConditionClause & { id: string; secondaryCondition?: DoctrineConditionClause },
  actor: CombatUnit,
  stance: DoctrineStance,
  state: GameState,
  allies: CombatUnit[],
  preferredEnemies: CombatUnit[],
  reservedSet: Set<string>,
  options?: SkillExecutionOptions,
): { matched: boolean; failReason: string } {
  const first = evaluateSingleDoctrineClause(
    trigger,
    actor,
    stance,
    state,
    allies,
    preferredEnemies,
    reservedSet,
    options,
    'a',
  );
  if (!first.matched) return first;
  if (trigger.secondaryCondition) {
    const second = evaluateSingleDoctrineClause(
      { ...trigger.secondaryCondition, id: trigger.id },
      actor,
      stance,
      state,
      allies,
      preferredEnemies,
      reservedSet,
      options,
      'b',
    );
    if (!second.matched) {
      return { matched: false, failReason: `condição B: ${second.failReason}` };
    }
  }
  return { matched: true, failReason: '' };
}

function getHeroAvailablePotion(unit: CombatUnit, options?: SkillExecutionOptions): ConsumableId | null {
  if (unit.backpack && unit.backpack.length > 0) {
    if (countConsumablesInBackpack(unit.backpack, 'greater_potion') > 0) return 'greater_potion';
    if (countConsumablesInBackpack(unit.backpack, 'potion') > 0) return 'potion';
  }
  if ((unit.potionsLeft ?? 0) > 0) return 'potion';
  if ((options?.availablePotions ?? 0) > 0 && !unit.backpack) return 'potion';
  return null;
}

function runHeroObjectiveAction(
  state: GameState,
  hero: CombatUnit,
  reservedSet: Set<string>,
  options?: SkillExecutionOptions,
): {
  acted: boolean;
  state: GameState;
  visuals: VisualEvent[];
  sounds: SoundEventType[];
  gridChanged?: boolean;
  contractChanged?: boolean;
} {
  const cr = state.contractRuntime;
  const obj = state.objectiveRuntime;

  // Non-contract canonical objectives with markers / zones (Seção 5.2 / 5.3)
  if (obj && (!cr || cr.kind === 'arena')) {
    if (obj.id === 'point_defense' && obj.zoneTiles.length > 0) {
      const inside = obj.zoneTiles.some((t) => t.x === hero.x && t.z === hero.z);
      if (!inside && !isUnitImmobile(hero)) {
        const step = findNextFluidStepToward(state.grid, state.units, hero, obj.zoneTiles, reservedSet);
        if (step) {
          startUnitFluidStep(hero, step.x, step.z, reservedSet);
          if (hero.rt) {
            hero.rt.lastActionLabel = 'Ocupando Ponto';
            hero.rt.intentKind = 'move';
            hero.rt.intentTargetCoord = step;
          }
          return { acted: true, state, visuals: [], sounds: [] };
        }
      }
    } else if (
      (obj.id === 'ordered_retreat' || obj.id === 'evacuation') &&
      obj.zoneTiles.length > 0 &&
      !isUnitImmobile(hero)
    ) {
      const minPct = obj.id === 'ordered_retreat' ? (obj.minHpPctForRetreat ?? 50) / 100 : 0;
      if (hero.hp / Math.max(1, hero.maxHp) >= minPct) {
        const step = findNextFluidStepToward(state.grid, state.units, hero, obj.zoneTiles, reservedSet);
        if (step) {
          startUnitFluidStep(hero, step.x, step.z, reservedSet);
          if (hero.rt) {
            hero.rt.lastActionLabel = obj.id === 'ordered_retreat' ? 'Retirada em Ordem' : 'Evacuando';
            hero.rt.intentKind = 'move';
            hero.rt.intentTargetCoord = step;
          }
          return { acted: true, state, visuals: [], sounds: [] };
        }
      }
    } else if (obj.id === 'hunt' && obj.huntTargetUnitId && !isUnitImmobile(hero)) {
      const fugitive = state.units.find((u) => u.id === obj.huntTargetUnitId && u.alive);
      if (fugitive && unitGridDistance(hero, fugitive) > Math.max(1, hero.weaponRange)) {
        const step = findNextFluidStepToward(
          state.grid,
          state.units,
          hero,
          [{ x: fugitive.x, z: fugitive.z }],
          reservedSet,
        );
        if (step) {
          startUnitFluidStep(hero, step.x, step.z, reservedSet);
          if (hero.rt) {
            hero.rt.lastActionLabel = `Perseguindo ${fugitive.name}`;
            hero.rt.intentKind = 'move';
            hero.rt.intentTargetId = fugitive.id;
          }
          return { acted: true, state, visuals: [], sounds: [] };
        }
      }
    }
  }

  // Extraction: deliver carried cargo or move toward nearest uncollected cargo
  if (cr?.kind === 'extraction') {
    if ((hero.cargoCarriedCount ?? 0) > 0 && cr.safeZoneTiles.length > 0) {
      if (!isUnitImmobile(hero)) {
        const step = findNextFluidStepToward(state.grid, state.units, hero, cr.safeZoneTiles, reservedSet);
        if (step) {
          startUnitFluidStep(hero, step.x, step.z, reservedSet);
          if (hero.rt) hero.rt.lastActionLabel = 'Entregando Carga';
          return { acted: true, state, visuals: [], sounds: [] };
        }
      }
    }
    const openNodes = (cr.cargoNodes ?? []).filter((n) => !n.collected);
    if (openNodes.length > 0 && !isUnitImmobile(hero)) {
      const sorted = [...openNodes].sort((a, b) => gridDistance(hero, a) - gridDistance(hero, b));
      const step = findNextFluidStepToward(
        state.grid,
        state.units,
        hero,
        [{ x: sorted[0].x, z: sorted[0].z }],
        reservedSet,
      );
      if (step) {
        startUnitFluidStep(hero, step.x, step.z, reservedSet);
        if (hero.rt) hero.rt.lastActionLabel = 'Coletando Carga';
        return { acted: true, state, visuals: [], sounds: [] };
      }
    }
  }

  // Rescue: move toward captive and hold adjacent for 0.5 s liberation (Seção 5.4)
  if (cr?.kind === 'rescue') {
    const captive = state.units.find((u) => u.alive && u.isEscortNpc && !u.npcRescued);
    if (captive) {
      if (canLiberateAdjacentRescueCaptive(state, hero.id)) {
        if (hero.rt) {
          hero.rt.lastActionLabel = 'Libertando Batedor (0,5s)';
          hero.rt.intentKind = 'heal_support';
          hero.rt.intentTargetId = captive.id;
        }
        return { acted: true, state, visuals: [], sounds: [] };
      }
      if (!isUnitImmobile(hero)) {
        const step = findNextFluidStepToward(
          state.grid,
          state.units,
          hero,
          [{ x: captive.x, z: captive.z }],
          reservedSet,
        );
        if (step) {
          startUnitFluidStep(hero, step.x, step.z, reservedSet);
          if (hero.rt) hero.rt.lastActionLabel = 'Resgatando Cativo';
          return { acted: true, state, visuals: [], sounds: [] };
        }
      }
    }
  }

  // Escort or post-rescue NPC: escort/follow and intercept nearby threats
  if (cr && (cr.kind === 'escort' || cr.kind === 'rescue')) {
    const escortNpc = state.units.find(
      (u) => u.alive && u.isEscortNpc && !u.npcEscaped && u.npcRescued !== false,
    );
    if (escortNpc) {
      const threats = state.units
        .filter((u) => u.alive && u.team !== hero.team && !isUnitUntargetable(u) && u.status.hiddenTurns === 0)
        .sort((a, b) => unitGridDistance(escortNpc, a) - unitGridDistance(escortNpc, b));
      const nearestThreat = threats[0];
      const basicSkill = getUnitBasicAttackSkill(hero);
      if (nearestThreat && basicSkill && isTargetWithinAttackRange(hero, nearestThreat, getEffectiveSkillRange(hero, basicSkill))) {
        const closest = getClosestFootprintTile(nearestThreat, hero);
        const res = tryExecuteRealtimeSkill(state, hero.id, basicSkill, closest.x, closest.z, options);
        if (res.executed) {
          if (hero.rt) hero.rt.lastActionLabel = `Escoltar: atacando ${nearestThreat.name}`;
          return { acted: true, state: res.state, visuals: res.visuals, sounds: res.sounds };
        }
      }
      if (unitGridDistance(hero, escortNpc) > 2 && !isUnitImmobile(hero)) {
        const step = findNextFluidStepToward(
          state.grid,
          state.units,
          hero,
          [{ x: escortNpc.x, z: escortNpc.z }],
          reservedSet,
        );
        if (step && startUnitFluidStep(hero, step.x, step.z, reservedSet)) {
          if (hero.rt) hero.rt.lastActionLabel = `Escoltando ${escortNpc.name}`;
          return { acted: true, state, visuals: [], sounds: [] };
        }
      }
    }
  }

  // Defense: protect intact crates & intercept enemies approaching them
  if (cr?.kind === 'defense' && cr.defenseCrates && cr.defenseCrates.length > 0) {
    const intactCrates = cr.defenseCrates.filter((c) => !c.destroyed);
    if (intactCrates.length > 0) {
      const priorityCrate = [...intactCrates].sort(
        (a, b) => a.hp / Math.max(1, a.maxHp) - b.hp / Math.max(1, b.maxHp),
      )[0];
      const threats = state.units
        .filter((u) => u.alive && u.team !== hero.team && !isUnitUntargetable(u) && u.status.hiddenTurns === 0)
        .sort((a, b) => gridDistance(priorityCrate, a) - gridDistance(priorityCrate, b));
      const nearestThreat = threats[0];
      const basicSkill = getUnitBasicAttackSkill(hero);
      if (nearestThreat && basicSkill) {
        const effR = getEffectiveSkillRange(hero, basicSkill);
        if (isTargetWithinAttackRange(hero, nearestThreat, effR)) {
          const closest = getClosestFootprintTile(nearestThreat, hero);
          const res = tryExecuteRealtimeSkill(state, hero.id, basicSkill, closest.x, closest.z, options);
          if (res.executed) {
            if (hero.rt) hero.rt.lastActionLabel = `Defendendo Caixa vs ${nearestThreat.name}`;
            return { acted: true, state: res.state, visuals: res.visuals, sounds: res.sounds };
          }
        } else if (gridDistance(priorityCrate, nearestThreat) <= 5 && !isUnitImmobile(hero)) {
          const goal = getClosestFootprintTile(nearestThreat, hero);
          const step = findNextFluidStepToward(state.grid, state.units, hero, [goal], reservedSet);
          if (step && startUnitFluidStep(hero, step.x, step.z, reservedSet)) {
            if (hero.rt) hero.rt.lastActionLabel = `Interceptando p/ Caixa`;
            return { acted: true, state, visuals: [], sounds: [] };
          }
        }
      }
      if (gridDistance(hero, priorityCrate) > 2 && !isUnitImmobile(hero)) {
        const step = findNextFluidStepToward(
          state.grid,
          state.units,
          hero,
          [{ x: priorityCrate.x, z: priorityCrate.z }],
          reservedSet,
        );
        if (step && startUnitFluidStep(hero, step.x, step.z, reservedSet)) {
          if (hero.rt) hero.rt.lastActionLabel = 'Protegendo Caixa';
          return { acted: true, state, visuals: [], sounds: [] };
        }
      }
    }
  }

  // Sabotage: once all targets are destroyed, retreat to the safe edge (Seção 5.4)
  if (cr?.kind === 'sabotage') {
    const aliveUnitTargets = state.units.filter((u) => u.alive && u.isSabotageTarget);
    const tileTargets = (cr.sabotageTargets ?? []).filter((t) => !t.destroyed);
    if (aliveUnitTargets.length === 0 && tileTargets.length === 0 && cr.safeZoneTiles.length > 0) {
      const insideSafe = cr.safeZoneTiles.some((t) => t.x === hero.x && t.z === hero.z);
      if (!insideSafe && !isUnitImmobile(hero)) {
        const step = findNextFluidStepToward(state.grid, state.units, hero, cr.safeZoneTiles, reservedSet);
        if (step && startUnitFluidStep(hero, step.x, step.z, reservedSet)) {
          if (hero.rt) {
            hero.rt.lastActionLabel = 'Recuando (Sabotagem)';
            hero.rt.intentKind = 'move';
            hero.rt.intentTargetCoord = step;
          }
          return { acted: true, state, visuals: [], sounds: [] };
        }
      }
    }
  }

  // Sabotage unit targets (Pupas/Ovos de sabotagem) ou Pupas/Ovos em qualquer sala
  const priorityUnitTargets = state.units
    .filter(
      (u) =>
        u.alive &&
        u.team !== hero.team &&
        !isUnitUntargetable(u) &&
        (Boolean(u.isSabotageTarget) ||
          u.monsterSubclass === 'pupa' ||
          u.monsterSubclass === 'ovo_besouro_ladrao'),
    )
    .sort((a, b) => {
      const sabDiff = (b.isSabotageTarget ? 1 : 0) - (a.isSabotageTarget ? 1 : 0);
      if (sabDiff !== 0) return sabDiff;
      return unitGridDistance(hero, a) - unitGridDistance(hero, b);
    });
  if (priorityUnitTargets.length > 0) {
    const tgt = priorityUnitTargets[0];
    const basicSkill = getUnitBasicAttackSkill(hero);
    const effR = basicSkill ? getEffectiveSkillRange(hero, basicSkill) : Math.max(1, hero.weaponRange);
    if (basicSkill && isTargetWithinAttackRange(hero, tgt, effR)) {
      const closest = getClosestFootprintTile(tgt, hero);
      const res = tryExecuteRealtimeSkill(state, hero.id, basicSkill, closest.x, closest.z, options);
      if (res.executed) {
        if (hero.rt) hero.rt.lastActionLabel = `Atacando Alvo: ${tgt.name}`;
        return {
          acted: true,
          state: res.state,
          visuals: res.visuals,
          sounds: res.sounds,
          contractChanged: Boolean(tgt.isSabotageTarget),
        };
      }
    } else if (!isUnitImmobile(hero)) {
      const goal = getClosestFootprintTile(tgt, hero);
      const step = findNextFluidStepToward(state.grid, state.units, hero, [goal], reservedSet);
      if (step && startUnitFluidStep(hero, step.x, step.z, reservedSet)) {
        if (hero.rt) hero.rt.lastActionLabel = `Avançando p/ ${tgt.name}`;
        return { acted: true, state, visuals: [], sounds: [] };
      }
    }
  }

  // Sabotage: attack or move toward active tile sabotage targets
  if (cr?.kind === 'sabotage') {
    const targets = (cr.sabotageTargets ?? []).filter((t) => !t.destroyed);
    if (targets.length > 0) {
      const nearest = [...targets].sort((a, b) => gridDistance(hero, a) - gridDistance(hero, b))[0];
      const basicSkill = getUnitBasicAttackSkill(hero);
      if (basicSkill && gridDistance(hero, nearest) <= getEffectiveSkillRange(hero, basicSkill)) {
        const res = tryExecuteRealtimeSkill(state, hero.id, basicSkill, nearest.x, nearest.z, options);
        if (res.executed) {
          return {
            acted: true,
            state: res.state,
            visuals: res.visuals,
            sounds: res.sounds,
            contractChanged: true,
          };
        }
      }
      if (!isUnitImmobile(hero)) {
        const step = findNextFluidStepToward(
          state.grid,
          state.units,
          hero,
          [{ x: nearest.x, z: nearest.z }],
          reservedSet,
        );
        if (step && startUnitFluidStep(hero, step.x, step.z, reservedSet)) {
          if (hero.rt) hero.rt.lastActionLabel = 'Sabotando Alvo';
          return { acted: true, state, visuals: [], sounds: [] };
        }
      }
    }
  }

  return { acted: false, state, visuals: [], sounds: [] };
}

function appendDoctrineDecisionLog(
  state: GameState,
  hero: CombatUnit,
  entry: NonNullable<CombatLogEntry['doctrineDecision']>,
  dedupeKey: string,
  forceEmit = false,
): GameState {
  const rt = hero.rt;
  const elapsedSec = state.rtElapsedSec ?? 0;
  if (
    !forceEmit &&
    rt &&
    rt.lastDecisionLogKey === dedupeKey &&
    elapsedSec - (rt.lastDecisionLogSec ?? -99) < 3.5
  ) {
    return state;
  }
  if (rt) {
    rt.lastDecisionLogKey = dedupeKey;
    rt.lastDecisionLogSec = elapsedSec;
    rt.lastSkippedRules = entry.skippedNotes ?? [];
  }
  const timeLabel = `${elapsedSec.toFixed(1).replace('.', ',')}s`;
  const cleanName = hero.name.replace(' (Azul)', '').replace(' (Vermelho)', '');
  const title =
    entry.kind === 'transition'
      ? `${timeLabel} · ${cleanName} · TRANSIÇÃO → ${entry.transitionToStance}`
      : `${timeLabel} · ${cleanName} · postura ${entry.stanceName}`;
  const summary =
    entry.kind === 'transition'
      ? `motivo: ${entry.ruleText} (gatilho da transição ${entry.transitionIndex ?? 1})`
      : `${entry.ruleIndex ? `regra ${entry.ruleIndex}` : 'padrão'} (${entry.ruleText}) → ${entry.actionSummary}`;

  const logItem: CombatLogEntry = {
    id: `doclog_${state.rtTick ?? 0}_${hero.id}_${state.logs.length}`,
    timestamp: timeLabel,
    round: state.round,
    actorId: hero.id,
    actorName: hero.name,
    actorTeam: hero.team,
    actorClass: hero.unitClass,
    category: 'doctrine',
    title,
    summary,
    doctrineDecision: entry,
  };
  return {
    ...state,
    logs: [...state.logs.slice(-160), logItem],
  };
}

function findNearestCoverTile(
  grid: TileData[][],
  hero: CombatUnit,
  reservedSet: Set<string>,
  units: CombatUnit[],
): GridCoord | null {
  const corpseSet = buildCorpseTileSet(units, hero.id);
  let best: GridCoord | null = null;
  let bestDist = Infinity;
  for (let z = 0; z < grid.length; z++) {
    for (let x = 0; x < (grid[z]?.length ?? 0); x++) {
      if (!isTileInCover(grid, x, z)) continue;
      if (!canPlaceFootprintAt(grid, hero, x, z, reservedSet, corpseSet)) continue;
      const d = gridDistance(hero, { x, z });
      if (d < bestDist) {
        bestDist = d;
        best = { x, z };
      }
    }
  }
  return best;
}

function findFlankTileAroundEnemy(
  grid: TileData[][],
  hero: CombatUnit,
  enemy: CombatUnit,
  allies: CombatUnit[],
  reservedSet: Set<string>,
  units: CombatUnit[],
): GridCoord | null {
  const corpseSet = buildCorpseTileSet(units, hero.id);
  const otherAllies = allies.filter((a) => a.id !== hero.id && a.alive);
  const avgAllyX =
    otherAllies.length > 0
      ? otherAllies.reduce((s, a) => s + a.x, 0) / otherAllies.length
      : hero.x;
  const avgAllyZ =
    otherAllies.length > 0
      ? otherAllies.reduce((s, a) => s + a.z, 0) / otherAllies.length
      : hero.z;
  let best: GridCoord | null = null;
  let bestScore = -Infinity;
  for (const [dx, dz] of CARDINAL_DIRS) {
    const nx = enemy.x + dx;
    const nz = enemy.z + dz;
    if (!canPlaceFootprintAt(grid, hero, nx, nz, reservedSet, corpseSet)) continue;
    // Prefer tile on opposite side from rest of squad (flanking rear)
    const distFromSquad = Math.hypot(nx - avgAllyX, nz - avgAllyZ);
    const distFromHero = gridDistance(hero, { x: nx, z: nz });
    const score = distFromSquad * 2 - distFromHero * 0.5;
    if (score > bestScore) {
      bestScore = score;
      best = { x: nx, z: nz };
    }
  }
  return best;
}

function evaluateHeroDoctrine(
  state: GameState,
  heroId: string,
  reservedSet: Set<string>,
  options?: SkillExecutionOptions,
): {
  state: GameState;
  visuals: VisualEvent[];
  sounds: SoundEventType[];
  gridChanged: boolean;
  contractChanged: boolean;
} {
  let curState = state;
  const hero = curState.units.find((u) => u.id === heroId && u.alive);
  if (!hero || !hero.rt) {
    return { state: curState, visuals: [], sounds: [], gridChanged: false, contractChanged: false };
  }
  const elapsedSec = curState.rtElapsedSec ?? 0;

  // Seção 5.4 — Resgate: permanece adjacente por 0,5 s para concluir a libertação
  if (canLiberateAdjacentRescueCaptive(curState, hero.id)) {
    if (hero.rt) {
      hero.rt.activeRuleLabel = 'Libertando Batedor (0,5s)';
      hero.rt.intentKind = 'heal_support';
    }
    return {
      state: curState,
      visuals: [],
      sounds: [],
      gridChanged: false,
      contractChanged: false,
    };
  }

  const allSkills = getUnitSkillsForCombatUnit(hero, Boolean(options?.inRunMode));
  const skillNameMap = new Map(allSkills.map((s) => [s.id, s.name]));

  // Decisão 1 — Modo Manual de Depuração: executa ordem manual antes da Doutrina
  if (hero.rt.manualOrder) {
    const order = hero.rt.manualOrder;
    if (order.kind === 'move') {
      if (hero.x === order.x && hero.z === order.z) {
        hero.rt.manualOrder = null;
      } else if (!isUnitImmobile(hero)) {
        const step = findNextFluidStepToward(
          curState.grid,
          curState.units,
          hero,
          [{ x: order.x, z: order.z }],
          reservedSet,
        );
        if (step) {
          startUnitFluidStep(hero, step.x, step.z, reservedSet);
          hero.rt.intentKind = 'move';
          hero.rt.intentTargetId = null;
          hero.rt.intentTargetCoord = { x: order.x, z: order.z };
          hero.rt.activeRuleLabel = `Manual (Depuração) → (${order.x},${order.z})`;
          return { state: curState, visuals: [], sounds: [], gridChanged: false, contractChanged: false };
        }
        hero.rt.manualOrder = null;
      }
    } else if (order.kind === 'attack') {
      const target = curState.units.find((u) => u.id === order.targetId && u.alive);
      if (!target) {
        hero.rt.manualOrder = null;
      } else {
        const basic = getUnitBasicAttackSkill(hero);
        const effR = basic ? getEffectiveSkillRange(hero, basic) : hero.weaponRange;
        hero.rt.currentTargetId = target.id;
        hero.rt.intentKind = 'attack';
        hero.rt.intentTargetId = target.id;
        hero.rt.intentTargetCoord = null;
        hero.rt.activeRuleLabel = `Manual (Depuração) · Atacar ${target.name}`;
        if (basic && unitGridDistance(hero, target) <= effR) {
          const closest = getClosestFootprintTile(target, hero);
          const r = tryExecuteRealtimeSkill(curState, hero.id, basic, closest.x, closest.z, options);
          if (r.executed) {
            return { state: r.state, visuals: r.visuals, sounds: r.sounds, gridChanged: false, contractChanged: false };
          }
          return { state: curState, visuals: [], sounds: [], gridChanged: false, contractChanged: false };
        }
        if (!isUnitImmobile(hero)) {
          const goal = getClosestFootprintTile(target, hero);
          const step = findNextFluidStepToward(curState.grid, curState.units, hero, [goal], reservedSet);
          if (step) {
            startUnitFluidStep(hero, step.x, step.z, reservedSet);
            return { state: curState, visuals: [], sounds: [], gridChanged: false, contractChanged: false };
          }
        }
      }
    } else if (order.kind === 'skill') {
      const sk = allSkills.find((s) => s.id === order.skillId);
      if (!sk || !isSkillOffRealtimeCooldown(hero, sk) || !canUnitPaySkillCost(hero, sk, options)) {
        hero.rt.manualOrder = null;
      } else {
        const effR = getEffectiveSkillRange(hero, sk);
        const dist = gridDistance(hero, { x: order.targetX, z: order.targetZ });
        if (dist <= effR) {
          const r = tryExecuteRealtimeSkill(curState, hero.id, sk, order.targetX, order.targetZ, options);
          if (r.executed) {
            const hAfter = r.state.units.find((u) => u.id === hero.id);
            if (hAfter?.rt) {
              hAfter.rt.manualOrder = null;
              hAfter.rt.intentKind = isHealOrCleanseSkill(sk) ? 'heal_support' : 'cast';
              hAfter.rt.activeRuleLabel = `Manual (Depuração) · ${sk.name}`;
            }
            return {
              state: r.state,
              visuals: r.visuals,
              sounds: r.sounds,
              gridChanged: Boolean(sk.leavesFireHazard || sk.createsPillarsCount),
              contractChanged: false,
            };
          }
        } else if (!isUnitImmobile(hero)) {
          const step = findNextFluidStepToward(
            curState.grid,
            curState.units,
            hero,
            [{ x: order.targetX, z: order.targetZ }],
            reservedSet,
          );
          if (step) {
            startUnitFluidStep(hero, step.x, step.z, reservedSet);
            hero.rt.intentKind = 'move';
            hero.rt.intentTargetCoord = { x: order.targetX, z: order.targetZ };
            hero.rt.activeRuleLabel = `Manual (Depuração) · Aproximar ${sk.name}`;
            return { state: curState, visuals: [], sounds: [], gridChanged: false, contractChanged: false };
          }
          hero.rt.manualOrder = null;
        }
      }
    }
  }

  // Auto-reload if weapon needs reload
  if (hero.needsReload) {
    const reloadSkill = allSkills.find((s) => s.isReloadAction);
    if (reloadSkill && hero.rt.globalActionLockSec <= 0.01) {
      const r = tryExecuteRealtimeSkill(curState, hero.id, reloadSkill, hero.x, hero.z, options);
      if (r.executed) {
        return { state: r.state, visuals: r.visuals, sounds: r.sounds, gridChanged: false, contractChanged: false };
      }
    }
  }

  const allies = curState.units.filter((u) => u.alive && u.team === hero.team && !u.npcEscaped);
  const { preferred: preferredEnemies } = getHeroVisibleEnemies(curState, hero);
  const doctrine = resolveDoctrineForUnit(hero);
  const stances = doctrine.stances!;
  let activeStanceIdx: DoctrineStanceIndex =
    hero.rt.activeStanceIndex !== undefined &&
    hero.rt.activeStanceIndex >= 0 &&
    hero.rt.activeStanceIndex <= 3
      ? hero.rt.activeStanceIndex
      : (doctrine.initialStanceIndex ?? 0);
  let activeStance = stances[activeStanceIdx];
  hero.rt.activeStanceIndex = activeStanceIdx;
  hero.rt.activeStanceName = activeStance.name;

  // Seção 1.6 regra 2: Transições primeiro, depois regras (reavalia do topo uma única vez)
  const transitions = doctrine.transitions ?? [];
  for (let tIdx = 0; tIdx < transitions.length; tIdx++) {
    const tr = transitions[tIdx];
    if (!tr.enabled) continue;
    if (tr.fromStance !== 'any' && tr.fromStance !== activeStanceIdx) continue;
    if (tr.toStance === activeStanceIdx) continue;
    const evalTr = evaluateDoctrineTrigger(
      tr,
      hero,
      activeStance,
      curState,
      allies,
      preferredEnemies,
      reservedSet,
      options,
    );
    if (evalTr.matched) {
      const nextStance = stances[tr.toStance];
      activeStanceIdx = tr.toStance;
      activeStance = nextStance;
      hero.rt.activeStanceIndex = activeStanceIdx;
      hero.rt.activeStanceName = nextStance.name;
      hero.rt.stanceTransitionsCount = (hero.rt.stanceTransitionsCount ?? 0) + 1;
      const condLabel = formatDoctrineClauseLabel(
        tr,
        (id) => skillNameMap.get(id),
      );
      curState = appendDoctrineDecisionLog(
        curState,
        hero,
        {
          elapsedSec,
          stanceName: nextStance.name,
          kind: 'transition',
          ruleText: condLabel,
          actionSummary: `postura ${nextStance.name}`,
          transitionToStance: nextStance.name,
          transitionIndex: tIdx + 1,
        },
        `tr_${tr.id}_${activeStanceIdx}`,
        true,
      );
      break;
    }
  }

  const activeClassSkills = allSkills.filter((s) => s.category === 'class_skill');
  const basicSkill = getUnitBasicAttackSkill(hero);

  // Seção 1.6 regra 4 — Janela de compromisso de 1,0 s no alvo
  const resolveEnemyTargetWithCommitment = (
    priority: DoctrineTargetPriority,
    breaksCommitment?: boolean,
  ): { enemy: CombatUnit | null; commitmentNote?: string } => {
    const committedId = hero.rt?.currentTargetId;
    const commitRem = hero.rt?.targetCommitRemainingSec ?? 0;
    if (!breaksCommitment && committedId && commitRem > 0.01) {
      const existing = preferredEnemies.find((e) => e.id === committedId && e.alive);
      if (existing) {
        const sinceSec = hero.rt?.targetCommitSinceSec ?? elapsedSec;
        return {
          enemy: existing,
          commitmentNote: `alvo travado por compromisso desde ${sinceSec.toFixed(1).replace('.', ',')}s`,
        };
      }
    }
    const picked = pickEnemyByPriority(
      hero,
      preferredEnemies,
      priority,
      allies,
      doctrine.targetAllyDraftId,
    );
    if (picked && hero.rt) {
      if (hero.rt.currentTargetId !== picked.id || commitRem <= 0.01) {
        hero.rt.currentTargetId = picked.id;
        hero.rt.targetCommitRemainingSec = DOCTRINE_COMMITMENT_SEC;
        hero.rt.targetCommitSinceSec = elapsedSec;
      }
    }
    return { enemy: picked };
  };

  const tryMoveTowardCoord = (goals: GridCoord[], label?: string): boolean => {
    if (isUnitBusyActing(hero) || isUnitImmobile(hero) || goals.length === 0) return false;
    const step = findNextFluidStepToward(curState.grid, curState.units, hero, goals, reservedSet);
    if (step && startUnitFluidStep(hero, step.x, step.z, reservedSet)) {
      if (label && hero.rt) hero.rt.lastActionLabel = label;
      return true;
    }
    hero.rt!.stuckTicks += 1;
    return false;
  };

  const tryMoveTowardUnit = (target: CombatUnit, desiredRange: number): boolean => {
    if (isUnitImmobile(hero)) return false;
    if (isTargetWithinAttackRange(hero, target, desiredRange)) return false;
    if (desiredRange <= 1) {
      const mapH = curState.grid.length;
      const mapW = curState.grid[0]?.length ?? 0;
      const ring = getSurroundingRingCoordsForUnit(target, mapW, mapH, false);
      if (ring.length > 0) return tryMoveTowardCoord(ring);
    }
    const goal = getClosestFootprintTile(target, hero);
    return tryMoveTowardCoord([goal]);
  };

  const skippedNotes: string[] = [];

  for (let i = 0; i < activeStance.rules.length; i++) {
    const rule = activeStance.rules[i];
    if (!rule.enabled) continue;
    const trig = evaluateDoctrineTrigger(
      rule,
      hero,
      activeStance,
      curState,
      allies,
      preferredEnemies,
      reservedSet,
      options,
    );
    if (!trig.matched) {
      if (skippedNotes.length < 3) {
        skippedNotes.push(`regra ${i + 1} não disparou: ${trig.failReason}`);
      }
      continue;
    }

    const ruleSummary = formatDoctrineRuleSummary(rule, (id) => skillNameMap.get(id));
    const condLabel = formatDoctrineClauseLabel(
      rule,
      (id) => skillNameMap.get(id),
    );
    const finalizeRuleExecution = (
      nextState: GameState,
      actionSummary: string,
      commitmentNote?: string,
      forceLog = false,
    ): GameState => {
      const u = nextState.units.find((x) => x.id === heroId);
      if (u?.rt) {
        u.rt.activeRuleId = rule.id;
        u.rt.activeRuleIndex = i + 1;
        u.rt.activeRuleLabel = ruleSummary;
        u.rt.activeStanceIndex = activeStanceIdx;
        u.rt.activeStanceName = activeStance.name;
        const trigKey = `${activeStance.name}|${i + 1}|${ruleSummary}`;
        const prevCounts = u.rt.ruleTriggerCounts ?? {};
        const prevEntry = prevCounts[trigKey];
        u.rt.ruleTriggerCounts = {
          ...prevCounts,
          [trigKey]: {
            label: ruleSummary,
            stanceName: activeStance.name,
            ruleIndex: i + 1,
            count: (prevEntry?.count ?? 0) + 1,
          },
        };
      }
      return appendDoctrineDecisionLog(
        nextState,
        u ?? hero,
        {
          elapsedSec,
          stanceName: activeStance.name,
          kind: 'rule',
          ruleIndex: i + 1,
          ruleText: condLabel,
          actionSummary,
          skippedNotes: skippedNotes.slice(0, 3),
          commitmentNote,
        },
        `st${activeStanceIdx}_r${rule.id}_${actionSummary}`,
        forceLog,
      );
    };

    switch (rule.action) {
      case 'use_potion': {
        const potionId = getHeroAvailablePotion(hero, options);
        if (
          !potionId ||
          hero.rt.globalActionLockSec > 0.01 ||
          hero.rt.consuming ||
          (hero.rt.consumableCooldownSec ?? 0) > 0.01
        ) {
          skippedNotes.push(`regra ${i + 1} bloqueada: consumível indisponível/delay`);
          break;
        }
        const targetAlly = pickAllyByPriority(
          hero,
          allies,
          rule.targetPriority,
          doctrine.targetAllyDraftId,
          rule.conditionFilter,
          rule.targetAllyDraftId,
        );
        if (targetAlly.hp >= targetAlly.maxHp) break;
        if (gridDistance(hero, targetAlly) <= 1) {
          const label = potionId === 'greater_potion' ? 'Poção Maior' : 'Poção';
          hero.rt.consuming = {
            consumableId: potionId,
            label,
            targetUnitId: targetAlly.id,
            remainingSec: 0.8,
            totalSec: 0.8,
          };
          hero.rt.lastActionLabel = `Usando ${label} (0,8s)`;
          curState = finalizeRuleExecution(curState, `${label} em ${targetAlly.name} (0,8s)`, undefined, true);
          return { state: curState, visuals: [], sounds: [], gridChanged: false, contractChanged: false };
        } else if (tryMoveTowardUnit(targetAlly, 1)) {
          curState = finalizeRuleExecution(curState, `Aproximando p/ poção em ${targetAlly.name}`);
          return { state: curState, visuals: [], sounds: [], gridChanged: false, contractChanged: false };
        }
        break;
      }

      case 'use_heal_skill': {
        const targetAlly = pickAllyByPriority(
          hero,
          allies,
          rule.targetPriority,
          doctrine.targetAllyDraftId,
          rule.conditionFilter,
          rule.targetAllyDraftId,
        );
        const emergencyHeal = targetAlly.hp / Math.max(1, targetAlly.maxHp) < 0.35;
        const healSkills = activeClassSkills.filter(
          (s) =>
            isHealOrCleanseSkill(s) &&
            isSkillOffRealtimeCooldown(hero, s) &&
            canUnitPaySkillCost(hero, s, options) &&
            canSpendPmWithStanceFloor(hero, s, activeStance, options, emergencyHeal),
        );
        if (healSkills.length === 0) {
          skippedNotes.push(`regra ${i + 1} bloqueada: sem cura pronta/PM`);
          break;
        }
        if (targetAlly.hp >= targetAlly.maxHp && !hasNegativeStatus(targetAlly)) break;
        const chosenSkill =
          hasNegativeStatus(targetAlly)
            ? (healSkills.find((s) => (s.cleanseNegativeCount ?? 0) > 0) ?? healSkills[0])
            : healSkills[0];
        const effRange = getEffectiveSkillRange(hero, chosenSkill);
        if (unitGridDistance(hero, targetAlly) <= effRange) {
          const r = tryExecuteRealtimeSkill(curState, hero.id, chosenSkill, targetAlly.x, targetAlly.z, options);
          if (r.executed) {
            const nextSt = finalizeRuleExecution(
              r.state,
              `${chosenSkill.name} em ${targetAlly.name} · ${chosenSkill.pmCost} PM`,
              undefined,
              true,
            );
            return { state: nextSt, visuals: r.visuals, sounds: r.sounds, gridChanged: false, contractChanged: false };
          }
          // Se falhou por linha de visão bloqueada, tenta aproximar-se do aliado
          if (targetAlly.id !== hero.id && tryMoveTowardUnit(targetAlly, 1)) {
            curState = finalizeRuleExecution(curState, `Reposicionando p/ curar ${targetAlly.name}`);
            return { state: curState, visuals: [], sounds: [], gridChanged: false, contractChanged: false };
          }
        } else if (tryMoveTowardUnit(targetAlly, Math.max(1, effRange))) {
          curState = finalizeRuleExecution(curState, `Aproximando p/ curar ${targetAlly.name}`);
          return { state: curState, visuals: [], sounds: [], gridChanged: false, contractChanged: false };
        }
        break;
      }

      case 'use_aoe_skill': {
        if (preferredEnemies.length === 0) break;
        const aoeSkills = activeClassSkills.filter(
          (s) =>
            isAoeSkill(s) &&
            isSkillOffRealtimeCooldown(hero, s) &&
            canUnitPaySkillCost(hero, s, options) &&
            canSpendPmWithStanceFloor(hero, s, activeStance, options),
        );
        if (aoeSkills.length === 0) break;
        for (const sk of aoeSkills) {
          const best = getBestAoeCenter(curState, hero, sk, preferredEnemies, options);
          if (best && best.hitCount >= 1) {
            const elem = pickBestElementForSkill(sk, preferredEnemies[0]);
            const r = tryExecuteRealtimeSkill(curState, hero.id, sk, best.tx, best.tz, options, elem);
            if (r.executed) {
              const nextSt = finalizeRuleExecution(
                r.state,
                `${sk.name} (área ${best.hitCount} alvos) · ${sk.pmCost} PM`,
                undefined,
                true,
              );
              return {
                state: nextSt,
                visuals: r.visuals,
                sounds: r.sounds,
                gridChanged: Boolean(sk.leavesFireHazard || sk.createsPillarsCount),
                contractChanged: false,
              };
            }
          }
        }
        break;
      }

      case 'use_specific_skill': {
        const candidateSkills = rule.skillId
          ? allSkills.filter((s) => s.id === rule.skillId)
          : activeClassSkills
              .filter(
                (s) =>
                  isDamagingSkill(s) &&
                  (rule.targetSide === 'enemy' ||
                    (!s.healBase && !s.blessingStatBonus && !s.agiUpBonus && !s.cleanseNegativeCount)),
              )
              .sort((a, b) => (b.pmCost + (b.skillPowerBonus ?? 0)) - (a.pmCost + (a.skillPowerBonus ?? 0)));
        const sk = candidateSkills.find(
          (s) =>
            isSkillOffRealtimeCooldown(hero, s) &&
            canUnitPaySkillCost(hero, s, options) &&
            canSpendPmWithStanceFloor(hero, s, activeStance, options),
        );
        if (!sk) {
          skippedNotes.push(`regra ${i + 1} bloqueada: habilidade em recarga ou abaixo do piso de PM`);
          break;
        }
        const isAllyPriority =
          rule.targetPriority === 'ally_missing_buff' ||
          rule.targetPriority === 'lowest_hp_ally' ||
          rule.targetPriority === 'ally_under_condition' ||
          rule.targetPriority === 'escort_target' ||
          rule.targetPriority === 'self';
        const isAllySupportSkill = Boolean(
          sk.healBase || isSkillPositiveAllyBuff(sk) || sk.cleanseNegativeCount,
        );
        const treatAsAllyTarget =
          sk.targetType === 'ally' ||
          sk.targetType === 'self_or_ally' ||
          sk.targetType === 'area_3x3_ally' ||
          (sk.targetType === 'enemy_or_ally' &&
            (rule.targetSide === 'ally' ||
              (rule.targetSide !== 'enemy' &&
                (isAllyPriority || Boolean(rule.targetAllyDraftId) || isAllySupportSkill))));

        if (sk.targetType === 'self' || sk.targetType === 'area_3x3_self') {
          if (isSkillPositiveAllyBuff(sk) && unitHasSkillBuff(hero, sk)) break;
          const r = tryExecuteRealtimeSkill(curState, hero.id, sk, hero.x, hero.z, options);
          if (r.executed) {
            const nextSt = finalizeRuleExecution(r.state, `${sk.name} · ${sk.pmCost} PM`, undefined, true);
            return { state: nextSt, visuals: r.visuals, sounds: r.sounds, gridChanged: false, contractChanged: false };
          }
        } else if (treatAsAllyTarget) {
          const effR = getEffectiveSkillRange(hero, sk);
          if (isSkillPositiveAllyBuff(sk)) {
            const unbuffedCandidates = pickUnbuffedAlliesInOrder(
              hero,
              allies,
              sk,
              rule.targetPriority,
              doctrine.targetAllyDraftId,
              rule.conditionFilter,
              rule.targetAllyDraftId,
            );
            if (unbuffedCandidates.length === 0) break;
            // Tenta conjurar no primeiro aliado elegível dentro do alcance e com LoS livre
            for (const cand of unbuffedCandidates) {
              if (unitGridDistance(hero, cand) <= effR) {
                const r = tryExecuteRealtimeSkill(curState, hero.id, sk, cand.x, cand.z, options);
                if (r.executed) {
                  const nextSt = finalizeRuleExecution(r.state, `${sk.name} em ${cand.name} · ${sk.pmCost} PM`, undefined, true);
                  return { state: nextSt, visuals: r.visuals, sounds: r.sounds, gridChanged: false, contractChanged: false };
                }
              }
            }
            // Nenhum sem buff pôde ser conjurado de onde estou: aproxima-se do candidato prioritário
            const moveTarget = unbuffedCandidates.find((c) => c.id !== hero.id);
            if (moveTarget && tryMoveTowardUnit(moveTarget, Math.max(1, effR))) {
              curState = finalizeRuleExecution(curState, `Aproximando p/ ${sk.name} em ${moveTarget.name}`);
              return { state: curState, visuals: [], sounds: [], gridChanged: false, contractChanged: false };
            }
            break;
          }
          const ally = pickAllyByPriority(
            hero,
            allies,
            rule.targetPriority,
            doctrine.targetAllyDraftId,
            rule.conditionFilter,
            rule.targetAllyDraftId,
          );
          if (unitGridDistance(hero, ally) <= effR) {
            const r = tryExecuteRealtimeSkill(curState, hero.id, sk, ally.x, ally.z, options);
            if (r.executed) {
              const nextSt = finalizeRuleExecution(r.state, `${sk.name} em ${ally.name} · ${sk.pmCost} PM`, undefined, true);
              return { state: nextSt, visuals: r.visuals, sounds: r.sounds, gridChanged: false, contractChanged: false };
            }
            if (ally.id !== hero.id && tryMoveTowardUnit(ally, 1)) {
              curState = finalizeRuleExecution(curState, `Reposicionando p/ ${sk.name} em ${ally.name}`);
              return { state: curState, visuals: [], sounds: [], gridChanged: false, contractChanged: false };
            }
          } else if (tryMoveTowardUnit(ally, Math.max(1, effR))) {
            curState = finalizeRuleExecution(curState, `Aproximando p/ ${sk.name} em ${ally.name}`);
            return { state: curState, visuals: [], sounds: [], gridChanged: false, contractChanged: false };
          }
        } else {
          const { enemy, commitmentNote } = resolveEnemyTargetWithCommitment(
            rule.targetPriority,
            rule.breaksCommitment,
          );
          if (!enemy) break;
          const effR = getEffectiveSkillRange(hero, sk);
          const closest = getClosestFootprintTile(enemy, hero);
          if (isTargetWithinAttackRange(hero, enemy, effR)) {
            const elem = pickBestElementForSkill(sk, enemy);
            const r = tryExecuteRealtimeSkill(curState, hero.id, sk, closest.x, closest.z, options, elem);
            if (r.executed) {
              const nextSt = finalizeRuleExecution(
                r.state,
                `${sk.name} em ${enemy.name} · ${sk.pmCost} PM`,
                commitmentNote,
                true,
              );
              return {
                state: nextSt,
                visuals: r.visuals,
                sounds: r.sounds,
                gridChanged: Boolean(sk.leavesFireHazard || sk.createsPillarsCount),
                contractChanged: false,
              };
            }
          } else if (tryMoveTowardUnit(enemy, Math.max(1, effR))) {
            curState = finalizeRuleExecution(curState, `Avançando p/ ${sk.name} em ${enemy.name}`, commitmentNote);
            return { state: curState, visuals: [], sounds: [], gridChanged: false, contractChanged: false };
          }
        }
        break;
      }

      case 'provoke': {
        const { enemy, commitmentNote } = resolveEnemyTargetWithCommitment(
          rule.targetPriority,
          rule.breaksCommitment,
        );
        if (!enemy) break;
        const tauntSkill = activeClassSkills.find(
          (s) =>
            ((s.tauntRadius ?? 0) > 0 || s.id.includes('provoke')) &&
            isSkillOffRealtimeCooldown(hero, s) &&
            canUnitPaySkillCost(hero, s, options) &&
            canSpendPmWithStanceFloor(hero, s, activeStance, options),
        );
        if (tauntSkill && unitGridDistance(hero, enemy) <= getEffectiveSkillRange(hero, tauntSkill)) {
          const closest = getClosestFootprintTile(enemy, hero);
          const r = tryExecuteRealtimeSkill(curState, hero.id, tauntSkill, closest.x, closest.z, options);
          if (r.executed) {
            const nextSt = finalizeRuleExecution(r.state, `${tauntSkill.name} em ${enemy.name}`, commitmentNote, true);
            return { state: nextSt, visuals: r.visuals, sounds: r.sounds, gridChanged: false, contractChanged: false };
          }
        }
        // Provocar genérico da Doutrina (força alvo a escolher quem provocou por 3s)
        if (unitGridDistance(hero, enemy) <= 3 && hero.rt.globalActionLockSec <= 0.01) {
          enemy.status.tauntTurns = Math.max(enemy.status.tauntTurns, 1);
          enemy.status.tauntedByUnitId = hero.id;
          hero.rt.globalActionLockSec = 0.5;
          hero.rt.lastActionLabel = `Provocou ${enemy.name} (3s)`;
          const nextSt = finalizeRuleExecution(curState, `Provocar em ${enemy.name} (3s)`, commitmentNote, true);
          return {
            state: nextSt,
            visuals: [
              {
                id: `vfx_taunt_${curState.rtTick ?? 0}_${hero.id}`,
                type: 'floating_text',
                to: { x: enemy.x, z: enemy.z },
                color: '#c084fc',
                text: 'Provocado',
              },
            ],
            sounds: ['buff'],
            gridChanged: false,
            contractChanged: false,
          };
        } else if (tryMoveTowardUnit(enemy, 3)) {
          curState = finalizeRuleExecution(curState, `Aproximando p/ provocar ${enemy.name}`, commitmentNote);
          return { state: curState, visuals: [], sounds: [], gridChanged: false, contractChanged: false };
        }
        break;
      }

      case 'interrupt': {
        const casters = preferredEnemies.filter((e) => Boolean(e.rt?.casting));
        if (casters.length === 0) break;
        const targetCaster = pickEnemyByPriority(hero, casters, 'currently_casting', allies);
        if (!targetCaster) break;
        const ccSkill = activeClassSkills.find(
          (s) =>
            (s.vigSaveOrStun ||
              (s.stunChancePct ?? 0) > 0 ||
              s.appliesStatus === 'stunned' ||
              s.appliesStatus === 'silenced') &&
            isSkillOffRealtimeCooldown(hero, s) &&
            canUnitPaySkillCost(hero, s, options) &&
            canSpendPmWithStanceFloor(hero, s, activeStance, options),
        );
        const effRange = ccSkill
          ? getEffectiveSkillRange(hero, ccSkill)
          : basicSkill
            ? getEffectiveSkillRange(hero, basicSkill)
            : hero.weaponRange;
        if (isTargetWithinAttackRange(hero, targetCaster, effRange)) {
          if (ccSkill) {
            const closest = getClosestFootprintTile(targetCaster, hero);
            const r = tryExecuteRealtimeSkill(curState, hero.id, ccSkill, closest.x, closest.z, options);
            if (r.executed) {
              const nextSt = finalizeRuleExecution(r.state, `Interromper (${ccSkill.name}) em ${targetCaster.name}`, undefined, true);
              return { state: nextSt, visuals: r.visuals, sounds: r.sounds, gridChanged: false, contractChanged: false };
            }
          } else if (targetCaster.rt?.casting?.interruptible && hero.rt.globalActionLockSec <= 0.01) {
            const cancelledName = targetCaster.rt.casting.skillName;
            targetCaster.rt.casting = null;
            targetCaster.rt.lastCastInterruptedAtSec = elapsedSec;
            hero.rt.globalActionLockSec = 0.5;
            hero.rt.lastActionLabel = `Interrompeu ${targetCaster.name}`;
            const nextSt = finalizeRuleExecution(curState, `Interromper ${cancelledName} de ${targetCaster.name}`, undefined, true);
            return {
              state: nextSt,
              visuals: [
                {
                  id: `vfx_int_${curState.rtTick ?? 0}_${hero.id}`,
                  type: 'floating_text',
                  to: { x: targetCaster.x, z: targetCaster.z },
                  color: '#c084fc',
                  text: 'Interrompido',
                },
              ],
              sounds: ['shield_bash'],
              gridChanged: false,
              contractChanged: false,
            };
          }
        } else if (tryMoveTowardUnit(targetCaster, Math.max(1, effRange))) {
          curState = finalizeRuleExecution(curState, `Avançando p/ interromper ${targetCaster.name}`);
          return { state: curState, visuals: [], sounds: [], gridChanged: false, contractChanged: false };
        }
        break;
      }

      case 'prepare_reaction': {
        if (!hero.rt.preparedReactionActive) {
          hero.rt.preparedReactionActive = true;
          hero.rt.preparedReactionTrigger = rule.condition;
          hero.status.preparedReaction = true;
          hero.rt.globalActionLockSec = 0.4;
          hero.rt.lastActionLabel = 'Reação Armada';
          curState = finalizeRuleExecution(curState, 'Preparar reação armada', undefined, true);
          return { state: curState, visuals: [], sounds: ['buff'], gridChanged: false, contractChanged: false };
        }
        break;
      }

      case 'use_buff_or_control_skill': {
        const buffSkills = activeClassSkills.filter(
          (s) =>
            isBuffOrControlSkill(s) &&
            isSkillOffRealtimeCooldown(hero, s) &&
            canUnitPaySkillCost(hero, s, options) &&
            canSpendPmWithStanceFloor(hero, s, activeStance, options),
        );
        if (buffSkills.length === 0) break;

        // Prioriza buffs de grupo/aliado com mais aliados ainda sem aquele efeito (rotacionando Bênção & Agi Up de forma equilibrada)
        const isAllyBuffSkillFn = (sk: SkillDefinition) =>
          sk.targetType === 'ally' ||
          sk.targetType === 'self_or_ally' ||
          sk.targetType === 'area_3x3_ally' ||
          (sk.targetType === 'enemy_or_ally' &&
            rule.targetSide !== 'enemy' &&
            Boolean(isSkillPositiveAllyBuff(sk) || sk.healBase || sk.cleanseNegativeCount));

        const sortedBuffSkills = [...buffSkills].sort((a, b) => {
          const allyA = isAllyBuffSkillFn(a) && isSkillPositiveAllyBuff(a) ? 0 : 1;
          const allyB = isAllyBuffSkillFn(b) && isSkillPositiveAllyBuff(b) ? 0 : 1;
          if (allyA !== allyB) return allyA - allyB;
          if (allyA === 0 && allyB === 0) {
            const unbA = pickUnbuffedAlliesInOrder(
              hero,
              allies,
              a,
              rule.targetPriority,
              doctrine.targetAllyDraftId,
              rule.conditionFilter,
              rule.targetAllyDraftId,
            ).length;
            const unbB = pickUnbuffedAlliesInOrder(
              hero,
              allies,
              b,
              rule.targetPriority,
              doctrine.targetAllyDraftId,
              rule.conditionFilter,
              rule.targetAllyDraftId,
            ).length;
            if (unbA !== unbB) return unbB - unbA;
          }
          return 0;
        });

        let deferredMoveForBuff: { skill: SkillDefinition; ally: CombatUnit; effR: number } | null = null;

        for (const sk of sortedBuffSkills) {
          const isAllyBuffTarget = isAllyBuffSkillFn(sk);

          if (sk.targetType === 'self' || sk.targetType === 'area_3x3_self') {
            if (isSkillPositiveAllyBuff(sk) && unitHasSkillBuff(hero, sk)) continue;
            const elem = pickBestElementForSkill(sk, preferredEnemies[0] ?? null);
            const r = tryExecuteRealtimeSkill(curState, hero.id, sk, hero.x, hero.z, options, elem);
            if (r.executed) {
              const nextSt = finalizeRuleExecution(r.state, `${sk.name} · ${sk.pmCost} PM`, undefined, true);
              return { state: nextSt, visuals: r.visuals, sounds: r.sounds, gridChanged: false, contractChanged: false };
            }
          } else if (isAllyBuffTarget) {
            const effR = getEffectiveSkillRange(hero, sk);
            const candidates = isSkillPositiveAllyBuff(sk)
              ? pickUnbuffedAlliesInOrder(
                  hero,
                  allies,
                  sk,
                  rule.targetPriority,
                  doctrine.targetAllyDraftId,
                  rule.conditionFilter,
                  rule.targetAllyDraftId,
                )
              : [
                  pickAllyByPriority(
                    hero,
                    allies,
                    rule.targetPriority,
                    doctrine.targetAllyDraftId,
                    rule.conditionFilter,
                    rule.targetAllyDraftId,
                  ),
                ];
            if (candidates.length === 0) continue;

            // Primeiro tenta conjurar imediatamente em qualquer aliado elegível no alcance e com LoS
            for (const cand of candidates) {
              if (unitGridDistance(hero, cand) <= effR) {
                const r = tryExecuteRealtimeSkill(curState, hero.id, sk, cand.x, cand.z, options);
                if (r.executed) {
                  const nextSt = finalizeRuleExecution(r.state, `${sk.name} em ${cand.name} · ${sk.pmCost} PM`, undefined, true);
                  return { state: nextSt, visuals: r.visuals, sounds: r.sounds, gridChanged: false, contractChanged: false };
                }
              }
            }
            // Guarda candidato fora de alcance caso nenhuma outra skill de buff possa ser lançada agora
            if (!deferredMoveForBuff) {
              const outOfRange = candidates.find((c) => c.id !== hero.id);
              if (outOfRange) {
                deferredMoveForBuff = { skill: sk, ally: outOfRange, effR };
              }
            }
          } else if (preferredEnemies.length > 0 && (sk.targetType !== 'enemy_or_ally' || rule.targetSide === 'enemy')) {
            const { enemy, commitmentNote } = resolveEnemyTargetWithCommitment(
              rule.targetPriority,
              rule.breaksCommitment,
            );
            if (!enemy) continue;
            if (isTargetWithinAttackRange(hero, enemy, getEffectiveSkillRange(hero, sk))) {
              const closest = getClosestFootprintTile(enemy, hero);
              const r = tryExecuteRealtimeSkill(curState, hero.id, sk, closest.x, closest.z, options);
              if (r.executed) {
                const nextSt = finalizeRuleExecution(r.state, `${sk.name} em ${enemy.name} · ${sk.pmCost} PM`, commitmentNote, true);
                return { state: nextSt, visuals: r.visuals, sounds: r.sounds, gridChanged: false, contractChanged: false };
              }
            }
          }
        }

        if (deferredMoveForBuff && tryMoveTowardUnit(deferredMoveForBuff.ally, Math.max(1, deferredMoveForBuff.effR))) {
          curState = finalizeRuleExecution(
            curState,
            `Aproximando p/ ${deferredMoveForBuff.skill.name} em ${deferredMoveForBuff.ally.name}`,
          );
          return { state: curState, visuals: [], sounds: [], gridChanged: false, contractChanged: false };
        }
        break;
      }

      case 'use_best_damage_skill': {
        if (preferredEnemies.length === 0 || hero.rt.damagingSkillLockSec > 0.01) break;
        const dmgSkills = activeClassSkills
          .filter(
            (s) =>
              isDamagingSkill(s) &&
              isSkillOffRealtimeCooldown(hero, s) &&
              canUnitPaySkillCost(hero, s, options) &&
              canSpendPmWithStanceFloor(hero, s, activeStance, options),
          )
          .sort((a, b) => (b.pmCost + (b.skillPowerBonus ?? 0)) - (a.pmCost + (a.skillPowerBonus ?? 0)));
        if (dmgSkills.length === 0) break;
        const { enemy, commitmentNote } = resolveEnemyTargetWithCommitment(
          rule.targetPriority,
          rule.breaksCommitment,
        );
        if (!enemy) break;
        const closest = getClosestFootprintTile(enemy, hero);
        for (const sk of dmgSkills) {
          const effR = getEffectiveSkillRange(hero, sk);
          if (isTargetWithinAttackRange(hero, enemy, effR)) {
            const elem = pickBestElementForSkill(sk, enemy);
            const r = tryExecuteRealtimeSkill(curState, hero.id, sk, closest.x, closest.z, options, elem);
            if (r.executed) {
              const nextSt = finalizeRuleExecution(
                r.state,
                `${sk.name} em ${enemy.name} · ${sk.pmCost} PM`,
                commitmentNote,
                true,
              );
              return {
                state: nextSt,
                visuals: r.visuals,
                sounds: r.sounds,
                gridChanged: Boolean(sk.leavesFireHazard),
                contractChanged: false,
              };
            }
          }
        }
        break;
      }

      case 'retreat_n_tiles':
      case 'kite_retreat': {
        if (isUnitImmobile(hero) || preferredEnemies.length === 0) break;
        const step = findRetreatStepAwayFrom(curState.grid, hero, preferredEnemies, reservedSet);
        if (step) {
          startUnitFluidStep(hero, step.x, step.z, reservedSet);
          hero.rt.lastActionLabel = rule.action === 'retreat_n_tiles' ? 'Recuando' : 'Kitando';
          curState = finalizeRuleExecution(curState, hero.rt.lastActionLabel);
          return { state: curState, visuals: [], sounds: [], gridChanged: false, contractChanged: false };
        }
        break;
      }

      case 'seek_cover': {
        // RO Online: sem bônus de cobertura; ignora buscar parede para não congelar a unidade
        break;
      }

      case 'flank': {
        const { enemy, commitmentNote } = resolveEnemyTargetWithCommitment(
          rule.targetPriority,
          rule.breaksCommitment,
        );
        if (!enemy) break;
        const flankTile = findFlankTileAroundEnemy(
          curState.grid,
          hero,
          enemy,
          allies,
          reservedSet,
          curState.units,
        );
        if (flankTile && (hero.x !== flankTile.x || hero.z !== flankTile.z)) {
          if (tryMoveTowardCoord([flankTile], `Flanqueando ${enemy.name}`)) {
            curState = finalizeRuleExecution(curState, `Flanqueando ${enemy.name}`, commitmentNote);
            return { state: curState, visuals: [], sounds: [], gridChanged: false, contractChanged: false };
          }
        }
        if (basicSkill && isTargetWithinAttackRange(hero, enemy, getEffectiveSkillRange(hero, basicSkill))) {
          const closest = getClosestFootprintTile(enemy, hero);
          const r = tryExecuteRealtimeSkill(curState, hero.id, basicSkill, closest.x, closest.z, options);
          if (r.executed) {
            const nextSt = finalizeRuleExecution(r.state, `Ataque de flanco em ${enemy.name}`, commitmentNote);
            return { state: nextSt, visuals: r.visuals, sounds: r.sounds, gridChanged: false, contractChanged: false };
          }
        }
        break;
      }

      case 'exit_edge': {
        const objZones =
          curState.objectiveRuntime?.zoneKind === 'escape_edge'
            ? curState.objectiveRuntime.zoneTiles
            : [];
        const safeTiles =
          objZones.length > 0 ? objZones : (curState.contractRuntime?.safeZoneTiles ?? []);
        const edgeTargets: GridCoord[] =
          safeTiles.length > 0
            ? safeTiles
            : [{ x: Math.max(0, (curState.grid[0]?.length ?? 1) - 1), z: hero.z }];
        if (tryMoveTowardCoord(edgeTargets, 'Saindo pela Borda')) {
          curState = finalizeRuleExecution(curState, 'Deslocando para zona de fuga');
          return { state: curState, visuals: [], sounds: [], gridChanged: false, contractChanged: false };
        }
        break;
      }

      case 'group_up': {
        const nearestAlly = allies
          .filter((a) => a.id !== hero.id && a.alive)
          .sort((a, b) => unitGridDistance(hero, a) - unitGridDistance(hero, b))[0];
        if (nearestAlly && unitGridDistance(hero, nearestAlly) > 1) {
          if (tryMoveTowardUnit(nearestAlly, 1)) {
            hero.rt.lastActionLabel = `Agrupando com ${nearestAlly.name}`;
            curState = finalizeRuleExecution(curState, `Agrupando com ${nearestAlly.name}`);
            return { state: curState, visuals: [], sounds: [], gridChanged: false, contractChanged: false };
          }
        }
        break;
      }

      case 'disperse': {
        const nearbyAllies = allies.filter(
          (a) => a.id !== hero.id && a.alive && unitGridDistance(hero, a) <= 2,
        );
        if (nearbyAllies.length > 0 && !isUnitImmobile(hero)) {
          const step = findRetreatStepAwayFrom(curState.grid, hero, nearbyAllies, reservedSet);
          if (step) {
            startUnitFluidStep(hero, step.x, step.z, reservedSet);
            hero.rt.lastActionLabel = 'Dispersando';
            curState = finalizeRuleExecution(curState, 'Dispersando de área 3x3');
            return { state: curState, visuals: [], sounds: [], gridChanged: false, contractChanged: false };
          }
        }
        break;
      }

      case 'wait': {
        hero.rt.waitLockSec = 0.5;
        hero.rt.lastActionLabel = 'Esperando (0,5s)';
        curState = finalizeRuleExecution(curState, 'Esperar 0,5s mantendo postura');
        return { state: curState, visuals: [], sounds: [], gridChanged: false, contractChanged: false };
      }

      case 'pursue_objective': {
        const objRes = runHeroObjectiveAction(curState, hero, reservedSet, options);
        if (objRes.acted) {
          const nextSt = finalizeRuleExecution(objRes.state, hero.rt.lastActionLabel ?? 'Objetivo');
          return {
            state: nextSt,
            visuals: objRes.visuals,
            sounds: objRes.sounds,
            gridChanged: Boolean(objRes.gridChanged),
            contractChanged: Boolean(objRes.contractChanged),
          };
        }
        break;
      }

      case 'fetch_package': {
        const openNodes = (curState.contractRuntime?.cargoNodes ?? []).filter(
          (n) => !n.collected && !n.destroyed,
        );
        if (openNodes.length === 0) {
          skippedNotes.push(`regra ${i + 1} bloqueada: nenhum pacote no chão`);
          break;
        }
        const sortedNodes = [...openNodes].sort(
          (a, b) => gridDistance(hero, a) - gridDistance(hero, b),
        );
        const nearestNode = sortedNodes[0];
        if (tryMoveTowardCoord([{ x: nearestNode.x, z: nearestNode.z }], `Buscando ${nearestNode.label}`)) {
          hero.rt.intentKind = 'move';
          hero.rt.intentTargetCoord = { x: nearestNode.x, z: nearestNode.z };
          curState = finalizeRuleExecution(curState, `Buscar pacote (${nearestNode.label})`);
          return { state: curState, visuals: [], sounds: [], gridChanged: false, contractChanged: false };
        }
        break;
      }

      case 'deliver_package': {
        if ((hero.cargoCarriedCount ?? 0) <= 0) {
          skippedNotes.push(`regra ${i + 1} bloqueada: não está carregando pacote`);
          break;
        }
        const safeTiles = curState.contractRuntime?.safeZoneTiles ?? [];
        if (safeTiles.length === 0) {
          skippedNotes.push(`regra ${i + 1} bloqueada: sem base/zona segura`);
          break;
        }
        if (tryMoveTowardCoord(safeTiles, 'Levando Pacote p/ Base')) {
          hero.rt.intentKind = 'move';
          hero.rt.intentTargetCoord = safeTiles[0];
          curState = finalizeRuleExecution(curState, 'Levar pacote até a base');
          return { state: curState, visuals: [], sounds: [], gridChanged: false, contractChanged: false };
        }
        break;
      }

      case 'protect_package': {
        // 1) Se algum aliado está carregando pacote, escolta e intercepta ameaças perto do portador
        const carrier = allies.find(
          (a) => a.alive && a.id !== hero.id && !a.npcEscaped && (a.cargoCarriedCount ?? 0) > 0,
        );
        if (carrier) {
          const threatNearCarrier = [...preferredEnemies].sort(
            (a, b) => unitGridDistance(carrier, a) - unitGridDistance(carrier, b),
          )[0];
          if (threatNearCarrier && basicSkill) {
            const effR = getEffectiveSkillRange(hero, basicSkill);
            if (isTargetWithinAttackRange(hero, threatNearCarrier, effR)) {
              const closest = getClosestFootprintTile(threatNearCarrier, hero);
              const r = tryExecuteRealtimeSkill(curState, hero.id, basicSkill, closest.x, closest.z, options);
              if (r.executed) {
                const nextSt = finalizeRuleExecution(r.state, `Protegendo portador ${carrier.name} vs ${threatNearCarrier.name}`);
                return { state: nextSt, visuals: r.visuals, sounds: r.sounds, gridChanged: false, contractChanged: false };
              }
            } else if (unitGridDistance(carrier, threatNearCarrier) <= 4 && tryMoveTowardUnit(threatNearCarrier, effR)) {
              hero.rt.lastActionLabel = `Interceptando p/ ${carrier.name}`;
              curState = finalizeRuleExecution(curState, `Interceptando ${threatNearCarrier.name} perto do portador`);
              return { state: curState, visuals: [], sounds: [], gridChanged: false, contractChanged: false };
            }
          }
          if (unitGridDistance(hero, carrier) > 2 && tryMoveTowardUnit(carrier, 2)) {
            hero.rt.lastActionLabel = `Protegendo Portador (${carrier.name})`;
            curState = finalizeRuleExecution(curState, `Escoltando portador ${carrier.name}`);
            return { state: curState, visuals: [], sounds: [], gridChanged: false, contractChanged: false };
          }
          break;
        }

        // 2) Se há Caixa de Proteção intacta (Defesa), posiciona-se perto e intercepta ameaças
        const crates = (curState.contractRuntime?.defenseCrates ?? []).filter((c) => !c.destroyed);
        if (crates.length > 0) {
          const priorityCrate = [...crates].sort(
            (a, b) => a.hp / Math.max(1, a.maxHp) - b.hp / Math.max(1, b.maxHp),
          )[0];
          const threatNearCrate = [...preferredEnemies].sort(
            (a, b) => gridDistance(priorityCrate, a) - gridDistance(priorityCrate, b),
          )[0];
          if (threatNearCrate && basicSkill) {
            const effR = getEffectiveSkillRange(hero, basicSkill);
            if (isTargetWithinAttackRange(hero, threatNearCrate, effR)) {
              const closest = getClosestFootprintTile(threatNearCrate, hero);
              const r = tryExecuteRealtimeSkill(curState, hero.id, basicSkill, closest.x, closest.z, options);
              if (r.executed) {
                const nextSt = finalizeRuleExecution(r.state, `Protegendo Caixa vs ${threatNearCrate.name}`);
                return { state: nextSt, visuals: r.visuals, sounds: r.sounds, gridChanged: false, contractChanged: false };
              }
            } else if (gridDistance(priorityCrate, threatNearCrate) <= 5 && tryMoveTowardUnit(threatNearCrate, effR)) {
              hero.rt.lastActionLabel = `Interceptando ${threatNearCrate.name}`;
              curState = finalizeRuleExecution(curState, `Interceptando ${threatNearCrate.name} perto da Caixa`);
              return { state: curState, visuals: [], sounds: [], gridChanged: false, contractChanged: false };
            }
          }
          if (gridDistance(hero, priorityCrate) > 2 && tryMoveTowardCoord([{ x: priorityCrate.x, z: priorityCrate.z }], 'Protegendo Caixa')) {
            curState = finalizeRuleExecution(curState, 'Posicionando junto à Caixa de Proteção');
            return { state: curState, visuals: [], sounds: [], gridChanged: false, contractChanged: false };
          }
          break;
        }

        // 3) Fallback: se há pacote no chão, guarda o pacote mais próximo
        const groundNodes = (curState.contractRuntime?.cargoNodes ?? []).filter(
          (n) => !n.collected && !n.destroyed,
        );
        if (groundNodes.length > 0) {
          const nearestNode = [...groundNodes].sort(
            (a, b) => gridDistance(hero, a) - gridDistance(hero, b),
          )[0];
          const threatNearNode = [...preferredEnemies].sort(
            (a, b) => gridDistance(nearestNode, a) - gridDistance(nearestNode, b),
          )[0];
          if (threatNearNode && basicSkill) {
            const effR = getEffectiveSkillRange(hero, basicSkill);
            if (isTargetWithinAttackRange(hero, threatNearNode, effR)) {
              const closest = getClosestFootprintTile(threatNearNode, hero);
              const r = tryExecuteRealtimeSkill(curState, hero.id, basicSkill, closest.x, closest.z, options);
              if (r.executed) {
                const nextSt = finalizeRuleExecution(r.state, `Guardando Pacote vs ${threatNearNode.name}`);
                return { state: nextSt, visuals: r.visuals, sounds: r.sounds, gridChanged: false, contractChanged: false };
              }
            } else if (gridDistance(nearestNode, threatNearNode) <= 4 && tryMoveTowardUnit(threatNearNode, effR)) {
              hero.rt.lastActionLabel = `Guardando Pacote`;
              curState = finalizeRuleExecution(curState, `Interceptando ${threatNearNode.name} perto do Pacote`);
              return { state: curState, visuals: [], sounds: [], gridChanged: false, contractChanged: false };
            }
          }
          if (gridDistance(hero, nearestNode) > 2 && tryMoveTowardCoord([{ x: nearestNode.x, z: nearestNode.z }], 'Guardando Pacote')) {
            curState = finalizeRuleExecution(curState, 'Guardando Pacote no chão');
            return { state: curState, visuals: [], sounds: [], gridChanged: false, contractChanged: false };
          }
        }
        break;
      }

      case 'escort_ally':
      case 'keep_distance_from_ally': {
        const otherLivingAllies = allies.filter((a) => a.id !== hero.id && a.alive && !a.npcEscaped);
        const ally = pickAllyByPriority(
          hero,
          otherLivingAllies.length > 0 ? otherLivingAllies : allies,
          rule.targetPriority,
          doctrine.targetAllyDraftId,
          rule.conditionFilter,
          rule.targetAllyDraftId,
        );
        if (!ally || ally.id === hero.id || isUnitImmobile(hero)) break;
        const desiredDist = Math.max(1, Math.min(8, rule.actionDistance ?? 3));
        const currentDist = unitGridDistance(hero, ally);
        const gridH = curState.grid.length;
        const gridW = curState.grid[0]?.length ?? 0;

        const minEnemyDistAt = (tx: number, tz: number): number => {
          if (preferredEnemies.length === 0) return 6;
          return Math.min(
            ...preferredEnemies.map((e) =>
              unitGridDistance({ x: tx, z: tz, footprintSize: getUnitFootprintSize(hero) }, e),
            ),
          );
        };

        // Coleta as melhores caselas seguras no anel de distância exata X do aliado
        const findSafeRingGoals = (): GridCoord[] => {
          const exactRing: Array<{ x: number; z: number; score: number }> = [];
          for (let z = Math.max(0, ally.z - desiredDist - 1); z <= Math.min(gridH - 1, ally.z + desiredDist + 1); z++) {
            for (let x = Math.max(0, ally.x - desiredDist - 1); x <= Math.min(gridW - 1, ally.x + desiredDist + 1); x++) {
              if (x === hero.x && z === hero.z) continue;
              const dAlly = unitGridDistance({ x, z, footprintSize: getUnitFootprintSize(hero) }, ally);
              if (dAlly !== desiredDist) continue;
              if (!canPlaceFootprintAt(curState.grid, hero, x, z, reservedSet)) continue;
              const tile = curState.grid[z]?.[x];
              const firePen = !hero.canFly && (tile?.fireTurns ?? 0) > 0 ? -60 : 0;
              const elevBonus = (tile?.elevation ?? 0) * 2;
              const enemySafety = Math.min(6, minEnemyDistAt(x, z)) * 7;
              const travelPen = gridDistance(hero, { x, z }) * 3;
              exactRing.push({ x, z, score: enemySafety + elevBonus + firePen - travelPen });
            }
          }
          exactRing.sort((a, b) => b.score - a.score);
          return exactRing.slice(0, 6).map(({ x, z }) => ({ x, z }));
        };

        if (currentDist > desiredDist) {
          // Longe demais do aliado: aproxima-se buscando a casela mais segura a X casas de distância
          const ringGoals = findSafeRingGoals();
          if (ringGoals.length > 0 && tryMoveTowardCoord(ringGoals, `Escoltando ${ally.name} (${desiredDist} cas.)`)) {
            curState = finalizeRuleExecution(curState, `Escoltando ${ally.name} (aproximando p/ ${desiredDist} cas.)`);
            return { state: curState, visuals: [], sounds: [], gridChanged: false, contractChanged: false };
          }
          if (tryMoveTowardUnit(ally, desiredDist)) {
            hero.rt.lastActionLabel = `Escoltando ${ally.name} (${desiredDist} cas.)`;
            curState = finalizeRuleExecution(curState, `Escoltando ${ally.name} (aproximando p/ ${desiredDist} cas.)`);
            return { state: curState, visuals: [], sounds: [], gridChanged: false, contractChanged: false };
          }
        } else if (currentDist < desiredDist) {
          // Perto demais do aliado: recua de forma segura para ficar a X casas de distância (longe dos inimigos)
          let bestAdj: GridCoord | null = null;
          let bestAdjScore = -Infinity;
          for (const [dx, dz] of CARDINAL_DIRS) {
            const nx = hero.x + dx;
            const nz = hero.z + dz;
            if (!canPlaceFootprintAt(curState.grid, hero, nx, nz, reservedSet)) continue;
            const dAlly = unitGridDistance({ x: nx, z: nz, footprintSize: getUnitFootprintSize(hero) }, ally);
            if (dAlly <= currentDist) continue;
            const tile = curState.grid[nz]?.[nx];
            const firePen = !hero.canFly && (tile?.fireTurns ?? 0) > 0 ? -60 : 0;
            const elevBonus = (tile?.elevation ?? 0) * 2;
            const enemySafety = Math.min(6, minEnemyDistAt(nx, nz)) * 8;
            const distFit = -Math.abs(dAlly - desiredDist) * 14;
            const score = distFit + enemySafety + elevBonus + firePen;
            if (score > bestAdjScore) {
              bestAdjScore = score;
              bestAdj = { x: nx, z: nz };
            }
          }
          if (bestAdj && startUnitFluidStep(hero, bestAdj.x, bestAdj.z, reservedSet)) {
            hero.rt.lastActionLabel = `Escoltando ${ally.name} (${desiredDist} cas.)`;
            curState = finalizeRuleExecution(curState, `Escoltando ${ally.name} (recuando p/ ${desiredDist} cas.)`);
            return { state: curState, visuals: [], sounds: [], gridChanged: false, contractChanged: false };
          }
          // Se estiver encaixotado por aliados, usa o anel seguro com atravessamento de entidades
          const ringGoals = findSafeRingGoals();
          if (ringGoals.length > 0 && tryMoveTowardCoord(ringGoals, `Escoltando ${ally.name} (${desiredDist} cas.)`)) {
            curState = finalizeRuleExecution(curState, `Escoltando ${ally.name} (reposicionando p/ ${desiredDist} cas.)`);
            return { state: curState, visuals: [], sounds: [], gridChanged: false, contractChanged: false };
          }
          const retreatStep = findRetreatStepAwayFrom(curState.grid, hero, [ally], reservedSet);
          if (retreatStep && gridDistance(retreatStep, ally) > currentDist) {
            startUnitFluidStep(hero, retreatStep.x, retreatStep.z, reservedSet);
            hero.rt.lastActionLabel = `Escoltando ${ally.name} (${desiredDist} cas.)`;
            curState = finalizeRuleExecution(curState, `Escoltando ${ally.name} (recuando p/ ${desiredDist} cas.)`);
            return { state: curState, visuals: [], sounds: [], gridChanged: false, contractChanged: false };
          }
        } else {
          // Já está exatamente a X casas de distância: se um inimigo colou em mim, desliza pelo anel de distância X para longe dele
          const curEnemyDist = minEnemyDistAt(hero.x, hero.z);
          if (curEnemyDist <= 1 && preferredEnemies.length > 0) {
            let bestSlide: GridCoord | null = null;
            let bestSlideScore = curEnemyDist * 10;
            for (const [dx, dz] of CARDINAL_DIRS) {
              const nx = hero.x + dx;
              const nz = hero.z + dz;
              if (!canPlaceFootprintAt(curState.grid, hero, nx, nz, reservedSet)) continue;
              const dAlly = unitGridDistance({ x: nx, z: nz, footprintSize: getUnitFootprintSize(hero) }, ally);
              if (dAlly !== desiredDist) continue;
              const dEnemy = minEnemyDistAt(nx, nz);
              if (dEnemy <= curEnemyDist) continue;
              const tile = curState.grid[nz]?.[nx];
              const firePen = !hero.canFly && (tile?.fireTurns ?? 0) > 0 ? -60 : 0;
              const score = dEnemy * 10 + firePen;
              if (score > bestSlideScore) {
                bestSlideScore = score;
                bestSlide = { x: nx, z: nz };
              }
            }
            if (bestSlide && startUnitFluidStep(hero, bestSlide.x, bestSlide.z, reservedSet)) {
              hero.rt.lastActionLabel = `Escoltando ${ally.name} (${desiredDist} cas.)`;
              curState = finalizeRuleExecution(curState, `Escoltando ${ally.name} (evitando corpo a corpo a ${desiredDist} cas.)`);
              return { state: curState, visuals: [], sounds: [], gridChanged: false, contractChanged: false };
            }
          }
        }
        // Já está a X casas seguras do aliado — permite que regras seguintes executem (curar, buffar, atacar à distância)
        break;
      }

      case 'protect_target': {
        // Se for sala de Defesa com caixas intactas e não houver NPC escoltado nem aliado fixo escolhido, protege a caixa prioritária
        const defenseCrates = (curState.contractRuntime?.defenseCrates ?? []).filter((c) => !c.destroyed);
        const hasActiveEscortNpc = allies.some((a) => a.alive && a.isEscortNpc && !a.npcEscaped);
        if (!rule.targetAllyDraftId && !hasActiveEscortNpc && defenseCrates.length > 0) {
          const priorityCrate = [...defenseCrates].sort(
            (a, b) => a.hp / Math.max(1, a.maxHp) - b.hp / Math.max(1, b.maxHp),
          )[0];
          const threatNearCrate = [...preferredEnemies].sort(
            (a, b) => gridDistance(priorityCrate, a) - gridDistance(priorityCrate, b),
          )[0];
          if (threatNearCrate && basicSkill) {
            const effR = getEffectiveSkillRange(hero, basicSkill);
            if (isTargetWithinAttackRange(hero, threatNearCrate, effR)) {
              const closest = getClosestFootprintTile(threatNearCrate, hero);
              const r = tryExecuteRealtimeSkill(curState, hero.id, basicSkill, closest.x, closest.z, options);
              if (r.executed) {
                const nextSt = finalizeRuleExecution(r.state, `Protegendo Caixa vs ${threatNearCrate.name}`);
                return { state: nextSt, visuals: r.visuals, sounds: r.sounds, gridChanged: false, contractChanged: false };
              }
            } else if (gridDistance(priorityCrate, threatNearCrate) <= 4 && tryMoveTowardUnit(threatNearCrate, effR)) {
              hero.rt.lastActionLabel = `Interceptando ${threatNearCrate.name}`;
              curState = finalizeRuleExecution(curState, `Interceptando ${threatNearCrate.name} perto da Caixa`);
              return { state: curState, visuals: [], sounds: [], gridChanged: false, contractChanged: false };
            }
          }
          if (gridDistance(hero, priorityCrate) > 2 && tryMoveTowardCoord([{ x: priorityCrate.x, z: priorityCrate.z }], 'Protegendo Caixa')) {
            curState = finalizeRuleExecution(curState, 'Posicionando junto à Caixa de Proteção');
            return { state: curState, visuals: [], sounds: [], gridChanged: false, contractChanged: false };
          }
          break;
        }

        const ally = pickAllyByPriority(
          hero,
          allies,
          rule.targetPriority,
          doctrine.targetAllyDraftId,
          rule.conditionFilter,
          rule.targetAllyDraftId,
        );
        const threatNearAlly = [...preferredEnemies].sort(
          (a, b) => unitGridDistance(ally, a) - unitGridDistance(ally, b),
        )[0];
        if (threatNearAlly && !isUnitImmobile(hero)) {
          // Posiciona-se entre o aliado protegido e a ameaça
          const midX = Math.round((ally.x + threatNearAlly.x) / 2);
          const midZ = Math.round((ally.z + threatNearAlly.z) / 2);
          if (gridDistance(hero, { x: midX, z: midZ }) > 0) {
            if (tryMoveTowardCoord([{ x: midX, z: midZ }], `Protegendo ${ally.name}`)) {
              curState = finalizeRuleExecution(curState, `Protegendo ${ally.name} contra ${threatNearAlly.name}`);
              return { state: curState, visuals: [], sounds: [], gridChanged: false, contractChanged: false };
            }
          }
        }
        if (ally.id !== hero.id && unitGridDistance(hero, ally) > 2) {
          if (tryMoveTowardUnit(ally, 2)) {
            hero.rt.lastActionLabel = `Protegendo ${ally.name}`;
            curState = finalizeRuleExecution(curState, `Aproximando p/ proteger ${ally.name}`);
            return { state: curState, visuals: [], sounds: [], gridChanged: false, contractChanged: false };
          }
        }
        if (threatNearAlly && basicSkill) {
          const effR = getEffectiveSkillRange(hero, basicSkill);
          if (isTargetWithinAttackRange(hero, threatNearAlly, effR)) {
            const closest = getClosestFootprintTile(threatNearAlly, hero);
            const r = tryExecuteRealtimeSkill(curState, hero.id, basicSkill, closest.x, closest.z, options);
            if (r.executed) {
              const nextSt = finalizeRuleExecution(r.state, `Interceptando ${threatNearAlly.name}`);
              return { state: nextSt, visuals: r.visuals, sounds: r.sounds, gridChanged: false, contractChanged: false };
            }
          } else if (unitGridDistance(ally, threatNearAlly) <= 4 && tryMoveTowardUnit(threatNearAlly, effR)) {
            hero.rt.lastActionLabel = `Interceptando ${threatNearAlly.name}`;
            curState = finalizeRuleExecution(curState, `Interceptando ${threatNearAlly.name}`);
            return { state: curState, visuals: [], sounds: [], gridChanged: false, contractChanged: false };
          }
        }
        break;
      }

      case 'hold_position': {
        if (basicSkill && preferredEnemies.length > 0) {
          const { enemy, commitmentNote } = resolveEnemyTargetWithCommitment(
            rule.targetPriority,
            rule.breaksCommitment,
          );
          if (enemy && isTargetWithinAttackRange(hero, enemy, getEffectiveSkillRange(hero, basicSkill))) {
            const closest = getClosestFootprintTile(enemy, hero);
            const r = tryExecuteRealtimeSkill(curState, hero.id, basicSkill, closest.x, closest.z, options);
            if (r.executed) {
              const nextSt = finalizeRuleExecution(r.state, `Manter posição + Atacar ${enemy.name}`, commitmentNote);
              return { state: nextSt, visuals: r.visuals, sounds: r.sounds, gridChanged: false, contractChanged: false };
            }
          }
        }
        curState = finalizeRuleExecution(curState, 'Manter posição');
        return { state: curState, visuals: [], sounds: [], gridChanged: false, contractChanged: false };
      }

      case 'advance': {
        const { enemy, commitmentNote } = resolveEnemyTargetWithCommitment(
          rule.targetPriority,
          rule.breaksCommitment,
        );
        if (!enemy) break;
        if (tryMoveTowardUnit(enemy, Math.max(1, hero.weaponRange))) {
          hero.rt.lastActionLabel = `Avançando → ${enemy.name}`;
          curState = finalizeRuleExecution(curState, `Avançar até alcance de ${enemy.name}`, commitmentNote);
          return { state: curState, visuals: [], sounds: [], gridChanged: false, contractChanged: false };
        }
        break;
      }

      case 'basic_attack': {
        const { enemy, commitmentNote } = resolveEnemyTargetWithCommitment(
          rule.targetPriority,
          rule.breaksCommitment,
        );
        if (!enemy) break;
        const effR = basicSkill ? getEffectiveSkillRange(hero, basicSkill) : hero.weaponRange;
        if (basicSkill && isTargetWithinAttackRange(hero, enemy, effR)) {
          const closest = getClosestFootprintTile(enemy, hero);
          const r = tryExecuteRealtimeSkill(curState, hero.id, basicSkill, closest.x, closest.z, options);
          if (r.executed) {
            const nextSt = finalizeRuleExecution(r.state, `Atacar ${enemy.name}`, commitmentNote);
            return { state: nextSt, visuals: r.visuals, sounds: r.sounds, gridChanged: false, contractChanged: false };
          }
          curState = finalizeRuleExecution(curState, `Aguardando cadência em ${enemy.name}`, commitmentNote);
          return { state: curState, visuals: [], sounds: [], gridChanged: false, contractChanged: false };
        } else if (tryMoveTowardUnit(enemy, Math.max(1, effR))) {
          hero.rt.lastActionLabel = `Aproximando → ${enemy.name}`;
          curState = finalizeRuleExecution(curState, `Aproximando de ${enemy.name}`, commitmentNote);
          return { state: curState, visuals: [], sounds: [], gridChanged: false, contractChanged: false };
        }
        break;
      }

      // --- Seção 6.6.7 — Ações de Tag (livres, instantâneas, sem recarga, não bloqueiam a próxima regra) ---
      case 'apply_tag_enemy':
      case 'apply_tag_ally':
      case 'apply_tag_self': {
        const tagId: DoctrineManualTagId = rule.actionTagId ?? 'focus';
        const scope = rule.actionTagScope ?? 'team';
        const targetUnit: CombatUnit | null =
          rule.action === 'apply_tag_self'
            ? hero
            : rule.action === 'apply_tag_ally'
              ? pickAllyByPriority(
                  hero,
                  allies,
                  rule.targetPriority,
                  doctrine.targetAllyDraftId,
                  rule.conditionFilter,
                  rule.targetAllyDraftId,
                )
              : resolveEnemyTargetWithCommitment(rule.targetPriority, rule.breaksCommitment).enemy;
        if (!targetUnit) break;

        const matchesSameTag = (entry: CombatUnitTagEntry) =>
          entry.tagId === tagId &&
          entry.scope === scope &&
          (scope === 'team' ? entry.ownerTeam === hero.team : entry.ownerUnitId === hero.id);

        let changed = false;
        if (rule.actionTagExclusive) {
          for (const u of curState.units) {
            if (!u.rt?.combatTags || u.id === targetUnit.id) continue;
            const filtered = u.rt.combatTags.filter((entry) => !matchesSameTag(entry));
            if (filtered.length !== u.rt.combatTags.length) {
              u.rt.combatTags = filtered;
              changed = true;
            }
          }
        }
        const tRt = targetUnit.rt;
        if (tRt) {
          const curTags = tRt.combatTags ?? [];
          if (!curTags.some(matchesSameTag)) {
            tRt.combatTags = [
              ...curTags,
              {
                tagId,
                scope,
                ownerUnitId: hero.id,
                ownerTeam: hero.team,
                appliedAtSec: elapsedSec,
              },
            ];
            changed = true;
          }
        }
        if (changed) {
          const tagLabel = DOCTRINE_TAG_LABELS[tagId] ?? tagId;
          curState = finalizeRuleExecution(
            curState,
            `Marcar ${targetUnit.name} [${tagLabel}] (${scope === 'private' ? 'privada' : 'time'})`,
            undefined,
            true,
          );
        }
        // Continua avaliando as próximas regras neste mesmo pulso (sem travar ação!)
        break;
      }

      // --- Seção 6.6.8 item 12 — Empurrar (1 casa, resistência por FOR, dano extra na parede) ---
      case 'push_target': {
        const { enemy, commitmentNote } = resolveEnemyTargetWithCommitment(
          rule.targetPriority,
          rule.breaksCommitment,
        );
        if (!enemy) break;
        if (!isTargetWithinAttackRange(hero, enemy, 1)) {
          if (tryMoveTowardUnit(enemy, 1)) {
            hero.rt.lastActionLabel = `Aproximando p/ empurrar ${enemy.name}`;
            curState = finalizeRuleExecution(
              curState,
              `Aproximando para empurrar ${enemy.name}`,
              commitmentNote,
            );
            return { state: curState, visuals: [], sounds: [], gridChanged: false, contractChanged: false };
          }
          break;
        }
        if (hero.rt.globalActionLockSec > 0.01 || hero.rt.attackCooldownSec > 0.01) {
          break;
        }
        const dx = Math.sign(enemy.x - hero.x);
        const dz = Math.sign(enemy.z - hero.z);
        const resisted =
          Boolean(enemy.isBoss) ||
          Boolean(enemy.isSabotageTarget) ||
          (enemy.footprintSize ?? 1) > 1 ||
          enemy.attributes.FOR >= hero.attributes.FOR + 6;
        const visuals: VisualEvent[] = [];
        const sounds: SoundEventType[] = ['shield_bash'];

        hero.rt.attackCooldownSec = Math.max(0.65, computeUnitAttackIntervalSec(hero));
        hero.rt.globalActionLockSec = 0.35;
        hero.rt.lastAttackAtSec = elapsedSec;
        hero.rt.lastAttackedTargetId = enemy.id;
        hero.rt.lastActionLabel = `Empurrar ${enemy.name}`;

        if (resisted) {
          visuals.push({
            id: `vfx_push_res_${curState.rtTick ?? 0}_${enemy.id}`,
            type: 'floating_text',
            to: { x: enemy.x, z: enemy.z },
            color: '#cbd5e1',
            text: 'Resistiu ao empurrão!',
          });
          curState = finalizeRuleExecution(
            curState,
            `Empurrar ${enemy.name} (resistiu)`,
            commitmentNote,
            true,
          );
          return { state: curState, visuals, sounds, gridChanged: false, contractChanged: false };
        }

        const nx = enemy.x + dx;
        const nz = enemy.z + dz;
        const corpseSet = buildCorpseTileSet(curState.units, enemy.id);
        const canMoveToDest =
          (dx !== 0 || dz !== 0) &&
          canPlaceFootprintAt(curState.grid, enemy, nx, nz, reservedSet, corpseSet);

        if (canMoveToDest) {
          enemy.x = nx;
          enemy.z = nz;
          if (enemy.rt) {
            enemy.rt.isMoving = false;
            enemy.rt.reservedTile = null;
            enemy.rt.moveFromX = nx;
            enemy.rt.moveFromZ = nz;
            enemy.rt.moveToX = nx;
            enemy.rt.moveToZ = nz;
            enemy.rt.moveProgress = 0;
            enemy.rt.worldX = nx;
            enemy.rt.worldZ = nz;
            enemy.rt.lastDamagedAtSec = elapsedSec;
            enemy.rt.lastDamagedByUnitId = hero.id;
          }
          visuals.push({
            id: `vfx_push_ok_${curState.rtTick ?? 0}_${enemy.id}`,
            type: 'floating_text',
            to: { x: nx, z: nz },
            color: '#38bdf8',
            text: 'Empurrado!',
          });
          curState = finalizeRuleExecution(
            curState,
            `Empurrar ${enemy.name} (1 casa)`,
            commitmentNote,
            true,
          );
        } else {
          const rawSlam = Math.max(4, Math.round(6 + hero.attributes.FOR * 1.2));
          const rdRatio = Math.min(0.5, Math.max(0, (enemy.physicalRd ?? 0) / 100));
          const slamDmg = Math.max(2, Math.round(rawSlam * (1 - rdRatio)));
          enemy.hp = Math.max(0, enemy.hp - slamDmg);
          hero.totalDamageDealt = (hero.totalDamageDealt ?? 0) + slamDmg;
          if (enemy.rt) {
            enemy.rt.lastDamagedAtSec = elapsedSec;
            enemy.rt.lastDamagedByUnitId = hero.id;
          }
          if (enemy.hp <= 0) {
            enemy.alive = false;
            enemy.hasCorpse = true;
          }
          visuals.push({
            id: `vfx_push_slam_${curState.rtTick ?? 0}_${enemy.id}`,
            type: 'floating_text',
            to: { x: enemy.x, z: enemy.z },
            color: '#f97316',
            text: `Impacto! -${slamDmg}`,
          });
          curState = finalizeRuleExecution(
            curState,
            `Empurrar ${enemy.name} → impacto na parede (-${slamDmg})`,
            commitmentNote,
            true,
          );
        }
        return { state: curState, visuals, sounds, gridChanged: false, contractChanged: false };
      }
    }
  }

  // Seção 1.6 regra 3 — Ação padrão obrigatória: se nenhuma regra disparou, nunca congela!
  if (preferredEnemies.length > 0) {
    const nearest = pickEnemyByPriority(hero, preferredEnemies, 'nearest', allies);
    if (nearest) {
      if (activeStance.defaultAction === 'kite_nearest' && unitGridDistance(hero, nearest) <= 2 && !isUnitImmobile(hero)) {
        const step = findRetreatStepAwayFrom(curState.grid, hero, preferredEnemies, reservedSet);
        if (step) {
          startUnitFluidStep(hero, step.x, step.z, reservedSet);
          hero.rt.activeRuleLabel = `Padrão (${activeStance.name}): Kitar`;
          return { state: curState, visuals: [], sounds: [], gridChanged: false, contractChanged: false };
        }
      }
      const effR = basicSkill ? getEffectiveSkillRange(hero, basicSkill) : hero.weaponRange;
      if (basicSkill && isTargetWithinAttackRange(hero, nearest, effR)) {
        const closest = getClosestFootprintTile(nearest, hero);
        const r = tryExecuteRealtimeSkill(curState, hero.id, basicSkill, closest.x, closest.z, options);
        if (r.executed) {
          const u = r.state.units.find((x) => x.id === heroId);
          if (u?.rt) u.rt.activeRuleLabel = `Padrão (${activeStance.name}): Atacar mais próximo`;
          return { state: r.state, visuals: r.visuals, sounds: r.sounds, gridChanged: false, contractChanged: false };
        }
      } else if (activeStance.defaultAction !== 'hold_position' && tryMoveTowardUnit(nearest, Math.max(1, effR))) {
        hero.rt.activeRuleLabel = `Padrão (${activeStance.name}): Aproximar`;
        return { state: curState, visuals: [], sounds: [], gridChanged: false, contractChanged: false };
      }
    }
  }

  return { state: curState, visuals: [], sounds: [], gridChanged: false, contractChanged: false };
}

function isHeroCaster(u: CombatUnit): boolean {
  if (u.rt?.casting) return true;
  if (u.profession === 'mage' || u.profession === 'acolyte') return true;
  return u.attributes.INT >= 4 && u.maxPm >= 12;
}

function findTeleportTileAwayFrom(
  grid: TileData[][],
  units: CombatUnit[],
  actor: CombatUnit,
  threats: CombatUnit[],
  reservedSet: Set<string>,
): GridCoord | null {
  const corpseSet = buildCorpseTileSet(units, actor.id);
  let best: GridCoord | null = null;
  let bestScore = -Infinity;
  const h = grid.length;
  const w = grid[0]?.length ?? 0;
  for (let z = 0; z < h; z++) {
    for (let x = 0; x < w; x++) {
      const dSelf = gridDistance(actor, { x, z });
      if (dSelf < 2 || dSelf > 5) continue;
      if (!canPlaceFootprintAt(grid, actor, x, z, reservedSet, corpseSet)) continue;
      const minThreatDist =
        threats.length > 0 ? Math.min(...threats.map((t) => gridDistance({ x, z }, t))) : 4;
      const score = minThreatDist * 3 + (isTileInCover(grid, x, z) ? 1.5 : 0);
      if (score > bestScore) {
        bestScore = score;
        best = { x, z };
      }
    }
  }
  return best;
}

function evaluateMonsterRealtimeAi(
  state: GameState,
  monsterId: string,
  reservedSet: Set<string>,
  options?: SkillExecutionOptions,
): {
  state: GameState;
  visuals: VisualEvent[];
  sounds: SoundEventType[];
  gridChanged: boolean;
  contractChanged: boolean;
  bossSkillEvent?: AutoPauseTriggerEvent;
} {
  const monster = state.units.find((u) => u.id === monsterId && u.alive);
  if (!monster || !monster.rt) {
    return { state, visuals: [], sounds: [], gridChanged: false, contractChanged: false };
  }

  const subDef = monster.monsterSubclass ? MONSTER_SUBCLASSES[monster.monsterSubclass] : undefined;
  const archetypeId: EnemyDoctrineArchetypeId =
    monster.enemyArchetypeId ?? getEnemyArchetypeIdForSpecies(monster.monsterSubclass, subDef);
  monster.enemyArchetypeId = archetypeId;
  const archMeta = getEnemyArchetypeMeta(archetypeId);

  // Strictly enforce territoriality & Rescue guard state
  if (monster.aiProfile === 'territorial' && !monster.territorialEngaged) {
    monster.rt.activeRuleLabel = `Passivo (${archMeta.name} · raio ${PASSIVE_VISION_RADIUS})`;
    monster.rt.intentKind = 'idle';
    monster.rt.intentTargetId = null;
    return { state, visuals: [], sounds: [], gridChanged: false, contractChanged: false };
  }
  if (
    state.contractRuntime?.kind === 'rescue' &&
    !state.contractRuntime.rescueAlarmTriggered &&
    !monster.territorialEngaged
  ) {
    monster.rt.activeRuleLabel = 'Vigia de Guarnição (Alarme Inativo)';
    monster.rt.intentKind = 'idle';
    monster.rt.intentTargetId = null;
    return { state, visuals: [], sounds: [], gridChanged: false, contractChanged: false };
  }

  const visibleHeroes = state.units.filter(
    (u) =>
      u.alive &&
      u.team !== monster.team &&
      !isUnitUntargetable(u) &&
      u.status.hiddenTurns === 0,
  );
  const monsterAllies = state.units.filter((u) => u.alive && u.team === monster.team);

  // --- Objetivo Caçada (Seção 5.2 / 5.3): IA do Alvo Fugitivo ---
  if (
    state.objectiveRuntime?.id === 'hunt' &&
    state.objectiveRuntime.huntTargetUnitId === monster.id &&
    state.objectiveRuntime.zoneTiles.length > 0
  ) {
    const exitTiles = state.objectiveRuntime.zoneTiles;
    const cornered = visibleHeroes.some((h) => unitGridDistance(monster, h) <= 1);
    const canTeleport =
      monster.monsterSubclass === 'creamy' ||
      monster.monsterSubclass === 'nove_caldas' ||
      monster.monsterSubclass === 'gato_nove_caudas' ||
      archetypeId === 'agile_flier';
    if (cornered && canTeleport && (monster.rt.skillCooldownsSec['hunt_teleport'] ?? 0) <= 0.01) {
      const corpseSet = buildCorpseTileSet(state.units, monster.id);
      const candidates: GridCoord[] = [];
      const h = state.grid.length;
      const w = state.grid[0]?.length ?? 0;
      for (let z = 0; z < h; z++) {
        for (let x = 0; x < w; x++) {
          const distFromSelf = Math.abs(x - monster.x) + Math.abs(z - monster.z);
          if (distFromSelf < 2 || distFromSelf > 4) continue;
          if (!canPlaceFootprintAt(state.grid, monster, x, z, reservedSet, corpseSet)) continue;
          candidates.push({ x, z });
        }
      }
      if (candidates.length > 0) {
        candidates.sort((a, b) => {
          const da = Math.min(...exitTiles.map((e) => gridDistance(a, e)));
          const db = Math.min(...exitTiles.map((e) => gridDistance(b, e)));
          return da - db;
        });
        const dest = candidates[0];
        monster.x = dest.x;
        monster.z = dest.z;
        monster.rt.worldX = dest.x;
        monster.rt.worldZ = dest.z;
        monster.rt.moveFromX = dest.x;
        monster.rt.moveFromZ = dest.z;
        monster.rt.moveToX = dest.x;
        monster.rt.moveToZ = dest.z;
        monster.rt.skillCooldownsSec['hunt_teleport'] = 10;
        monster.rt.activeRuleLabel = 'Fugitivo · Teleporte de Fuga';
        monster.rt.intentKind = 'move';
        monster.rt.intentTargetCoord = exitTiles[0];
        return {
          state,
          visuals: [
            {
              id: `vfx_hunt_tp_${state.rtTick ?? 0}_${monster.id}`,
              type: 'floating_text',
              to: { x: dest.x, z: dest.z },
              color: '#c084fc',
              text: 'TELEPORTE!',
            },
          ],
          sounds: ['buff'],
          gridChanged: false,
          contractChanged: false,
        };
      }
    }
    if (!isUnitImmobile(monster)) {
      const step = findNextFluidStepToward(state.grid, state.units, monster, exitTiles, reservedSet);
      if (step) {
        startUnitFluidStep(monster, step.x, step.z, reservedSet);
        monster.rt.activeRuleLabel = 'Fugitivo · Correndo p/ Saída';
        monster.rt.intentKind = 'move';
        monster.rt.intentTargetCoord = exitTiles[0];
        return { state, visuals: [], sounds: [], gridChanged: false, contractChanged: false };
      }
    }
  }

  // --- Arquétipo 8: Incubadora (Ovo de Besouro-Ladrão) ---
  // Não ataca; eclode depois de N segundos (12s) e vira unidade móvel!
  if (archetypeId === 'incubator') {
    const hatchDelaySec = Math.max(8, (subDef?.metamorphosisAfterRounds ?? 3) * RT_ROUND_DURATION_SEC);
    const elapsed = (monster.rt.hatchElapsedSec ?? 0) + 0.15;
    monster.rt.hatchElapsedSec = elapsed;
    monster.rt.intentKind = 'idle';
    monster.rt.intentTargetId = null;
    if (elapsed >= hatchDelaySec) {
      const targetSubId = subDef?.metamorphosisTarget ?? 'besouro_ladrao';
      const hatchedDef = MONSTER_SUBCLASSES[targetSubId];
      if (hatchedDef) {
        monster.monsterSubclass = targetSubId;
        monster.name = hatchedDef.name;
        monster.enemyArchetypeId = getEnemyArchetypeIdForSpecies(targetSubId, hatchedDef);
        monster.aiProfile = hatchedDef.aiProfile ?? 'flanker';
        monster.speed = hatchedDef.speed;
        monster.maxHp = hatchedDef.maxHp;
        monster.hp = hatchedDef.maxHp;
        monster.rt.activeRuleLabel = `Eclodiu em ${hatchedDef.name}!`;
        return {
          state,
          visuals: [
            {
              id: `vfx_hatch_${state.rtTick ?? 0}_${monster.id}`,
              type: 'floating_text',
              to: { x: monster.x, z: monster.z },
              color: '#fbbf24',
              text: `Eclodiu: ${hatchedDef.name}`,
            },
          ],
          sounds: ['buff'],
          gridChanged: false,
          contractChanged: false,
        };
      }
    }
    monster.rt.activeRuleLabel = `Incubadora · Eclode em ${Math.max(0, hatchDelaySec - elapsed).toFixed(1)}s`;
    return { state, visuals: [], sounds: [], gridChanged: false, contractChanged: false };
  }

  // --- Arquétipo 17: Emboscador (Hode, Frilldora) ---
  // Fica oculto até um alvo entrar no raio de visão de 6 caselas OU até ser atacado de qualquer distância
  if (archetypeId === 'ambusher' && !monster.rt.ambushRevealed) {
    const attackedFromAfar =
      Boolean(monster.territorialEngaged) ||
      Boolean(monster.rt.tookFirstDamage) ||
      monster.rt.lastDamagedAtSec !== undefined ||
      monster.hp < monster.maxHp;
    const nearestDist =
      visibleHeroes.length > 0
        ? Math.min(...visibleHeroes.map((h) => unitGridDistance(monster, h)))
        : 999;
    if (!attackedFromAfar && nearestDist > PASSIVE_VISION_RADIUS) {
      monster.status.hiddenTurns = Math.max(monster.status.hiddenTurns, 1);
      monster.rt.activeRuleLabel = `Emboscador · Oculto (aguarda ≤${PASSIVE_VISION_RADIUS} cas.)`;
      monster.rt.intentKind = 'idle';
      monster.rt.intentTargetId = null;
      return { state, visuals: [], sounds: [], gridChanged: false, contractChanged: false };
    }
    monster.rt.ambushRevealed = true;
    monster.status.hiddenTurns = 0;
    monster.status.empowered = true;
    monster.rt.activeRuleLabel = 'Emboscador · Emboscada revelada!';
  }

  // --- Arquétipo 1: Cauteloso em Bando (Poring, Drops, Poporing) ---
  // Só recua se tiver < 2 aliados vivos E NÃO tiver sido atacado diretamente (ao ser atacado, revida!)
  if (archetypeId === 'cautious_pack') {
    const provokedByAttack =
      Boolean(monster.territorialEngaged) ||
      Boolean(monster.rt.tookFirstDamage) ||
      monster.rt.lastDamagedAtSec !== undefined ||
      monster.hp < monster.maxHp;
    const otherAlliesAlive = monsterAllies.filter((a) => a.id !== monster.id).length;
    if (!provokedByAttack && otherAlliesAlive < 2) {
      monster.rt.activeRuleLabel = `Cauteloso · Recua (${otherAlliesAlive}/2 aliados)`;
      monster.rt.intentKind = 'move';
      monster.rt.intentTargetId = null;
      if (!isUnitImmobile(monster) && visibleHeroes.length > 0) {
        const nearestDist = Math.min(...visibleHeroes.map((h) => unitGridDistance(monster, h)));
        if (nearestDist <= 3) {
          const retreat = findRetreatStepAwayFrom(state.grid, monster, visibleHeroes, reservedSet);
          if (retreat) {
            startUnitFluidStep(monster, retreat.x, retreat.z, reservedSet);
            monster.rt.intentTargetCoord = retreat;
          }
        }
      }
      return { state, visuals: [], sounds: [], gridChanged: false, contractChanged: false };
    }
  }

  // --- Arquétipo 2: Casulo Defensivo (Fabre, Pupa) ---
  // Não persegue; entra em proteção após o primeiro dano recebido
  if (archetypeId === 'defensive_cocoon' && monster.rt.tookFirstDamage) {
    monster.status.guardStanceTurns = Math.max(monster.status.guardStanceTurns, 1);
    monster.status.bulwarkTurns = Math.max(monster.status.bulwarkTurns, 1);
  }

  const allSkills = getUnitSkillsForCombatUnit(monster, Boolean(options?.inRunMode));
  const basicSkill = getUnitBasicAttackSkill(monster);
  const specialSkills = allSkills.filter(
    (s) =>
      !s.isBasicAttack &&
      !s.isStandUpAction &&
      !s.isReloadAction &&
      !s.isPrepareAction &&
      s.id !== 'dodge' &&
      s.id !== 'sprint' &&
      s.id !== 'assist' &&
      s.id !== 'shove' &&
      s.id !== 'trip',
  );

  // Defense contract: check if an intact crate is closer than heroes
  const cr = state.contractRuntime;
  if (cr?.kind === 'defense' && cr.defenseCrates && cr.defenseCrates.length > 0) {
    const aliveCrates = cr.defenseCrates.filter((c) => !c.destroyed);
    if (aliveCrates.length > 0) {
      const nearestCrate = [...aliveCrates].sort(
        (a, b) => gridDistance(monster, a) - gridDistance(monster, b),
      )[0];
      const nearestHeroDist =
        visibleHeroes.length > 0
          ? Math.min(...visibleHeroes.map((h) => unitGridDistance(monster, h)))
          : 999;
      if (gridDistance(monster, nearestCrate) <= Math.min(3, nearestHeroDist)) {
        monster.rt.activeRuleLabel = 'Atacando Suprimentos';
        monster.rt.intentKind = 'attack';
        monster.rt.intentTargetId = null;
        monster.rt.intentTargetCoord = { x: nearestCrate.x, z: nearestCrate.z };
        if (basicSkill && gridDistance(monster, nearestCrate) <= getEffectiveSkillRange(monster, basicSkill)) {
          const r = tryExecuteRealtimeSkill(state, monster.id, basicSkill, nearestCrate.x, nearestCrate.z, options);
          if (r.executed) {
            return { state: r.state, visuals: r.visuals, sounds: r.sounds, gridChanged: false, contractChanged: true };
          }
          return { state, visuals: [], sounds: [], gridChanged: false, contractChanged: false };
        }
        if (!isUnitImmobile(monster) && archetypeId !== 'immobile_sentinel') {
          const step = findNextFluidStepToward(
            state.grid,
            state.units,
            monster,
            [{ x: nearestCrate.x, z: nearestCrate.z }],
            reservedSet,
          );
          if (step) {
            startUnitFluidStep(monster, step.x, step.z, reservedSet);
            return { state, visuals: [], sounds: [], gridChanged: false, contractChanged: false };
          }
        }
      }
    }
  }

  if (visibleHeroes.length === 0) {
    monster.rt.activeRuleLabel = `${archMeta.name} · Sem alvos visíveis`;
    monster.rt.intentKind = 'idle';
    monster.rt.intentTargetId = null;
    return { state, visuals: [], sounds: [], gridChanged: false, contractChanged: false };
  }

  // --- Arquétipo 3 (Reação Acrobática) & 7 (Provocador Ágil): evita zigue-zague quando já está engajado ---
  if (monster.rt.mustRetreatAfterAttack) {
    monster.rt.mustRetreatAfterAttack = false;
  }

  // --- Arquétipo 4: Voador Ágil (Chonchon, Creamy) — Teleporta se encurralado ---
  if (archetypeId === 'agile_flier' && !isUnitImmobile(monster)) {
    const adjHeroes = visibleHeroes.filter((h) => unitGridDistance(monster, h) <= 1);
    const tpCooldown = monster.rt.skillCooldownsSec.__flier_tp ?? 0;
    const isCornered =
      adjHeroes.length >= 2 || (adjHeroes.length >= 1 && monster.hp / Math.max(1, monster.maxHp) < 0.55);
    if (isCornered && tpCooldown <= 0.01) {
      const tpTile = findTeleportTileAwayFrom(state.grid, state.units, monster, visibleHeroes, reservedSet);
      if (tpTile) {
        const fromCoord = { x: monster.x, z: monster.z };
        monster.x = tpTile.x;
        monster.z = tpTile.z;
        monster.rt.worldX = tpTile.x;
        monster.rt.worldZ = tpTile.z;
        monster.rt.skillCooldownsSec.__flier_tp = 10;
        monster.rt.activeRuleLabel = 'Voador Ágil · Teleporte de fuga';
        monster.rt.intentKind = 'move';
        monster.rt.intentTargetCoord = tpTile;
        return {
          state,
          visuals: [
            {
              id: `vfx_tp_${state.rtTick ?? 0}_${monster.id}`,
              type: 'floating_text',
              to: fromCoord,
              color: '#38bdf8',
              text: 'Teleporte!',
            },
          ],
          sounds: ['buff'],
          gridChanged: false,
          contractChanged: false,
        };
      }
    }
  }

  // --- Arquétipo 18: Kamikaze (Giro-Goblin, Goblin a Vapor) — Corre para agrupamento e autodestrói 1x ---
  if (archetypeId === 'kamikaze' && !monster.rt.kamikazeDetonated) {
    const heroesIn3x3 = visibleHeroes.filter((h) => unitGridDistance(monster, h) <= 1);
    const lowHpAdj = heroesIn3x3.length >= 1 && monster.hp / Math.max(1, monster.maxHp) <= 0.35;
    if (heroesIn3x3.length >= 2 || lowHpAdj) {
      monster.rt.kamikazeDetonated = true;
      const blastDmg = Math.max(14, Math.round((monster.atk ?? monster.weaponDamage ?? 16) * 1.35));
      const visuals: VisualEvent[] = [
        {
          id: `vfx_kami_exp_${state.rtTick ?? 0}_${monster.id}`,
          type: 'explosion',
          to: { x: monster.x, z: monster.z },
          color: '#f97316',
        },
        {
          id: `vfx_kami_txt_${state.rtTick ?? 0}_${monster.id}`,
          type: 'floating_text',
          to: { x: monster.x, z: monster.z },
          color: '#fb923c',
          text: 'Autodestruição!',
        },
      ];
      for (const h of heroesIn3x3) {
        const applied = Math.max(1, blastDmg - Math.min(h.physicalRd, Math.floor(blastDmg * 0.5)));
        h.hp = Math.max(0, h.hp - applied);
        if (h.hp === 0) {
          h.alive = false;
          h.hasCorpse = true;
        }
        visuals.push({
          id: `vfx_kami_dmg_${state.rtTick ?? 0}_${h.id}`,
          type: 'floating_text',
          to: { x: h.x, z: h.z },
          color: '#f87171',
          text: `-${applied}`,
        });
      }
      monster.hp = 0;
      monster.alive = false;
      monster.hasCorpse = false;
      monster.rt.activeRuleLabel = 'Kamikaze · Autodestruído';
      return {
        state,
        visuals,
        sounds: ['explosion'],
        gridChanged: false,
        contractChanged: false,
      };
    }
  }

  // --- Seleção de Alvo por Arquétipo com Compromisso de Alvo e Prioridade de Ataque ---
  const basicRangeForTargeting = basicSkill
    ? getEffectiveSkillRange(monster, basicSkill)
    : Math.max(1, monster.weaponRange);
  const inRangeHeroes = visibleHeroes.filter((h) =>
    isTargetWithinAttackRange(monster, h, basicRangeForTargeting),
  );
  const taunter = getActiveTaunter(state, monster);
  let target: CombatUnit | null = null;

  if (taunter && visibleHeroes.some((h) => h.id === taunter.id)) {
    target = taunter;
  } else {
    const committedId = monster.rt.currentTargetId;
    const committedTarget = committedId
      ? visibleHeroes.find((h) => h.id === committedId) ?? null
      : null;
    const commitRemaining = monster.rt.targetCommitRemainingSec ?? 0;

    // Mantém alvo atual se estiver no alcance de ataque ou dentro da janela de compromisso
    if (
      committedTarget &&
      archetypeId !== 'kamikaze' &&
      (isTargetWithinAttackRange(monster, committedTarget, basicRangeForTargeting) ||
        (commitRemaining > 0 && inRangeHeroes.length === 0))
    ) {
      target = committedTarget;
    } else {
      // Se já houver herói ao alcance de ataque, prioriza atacar (não anda procurando outro alvo longe)
      const candidatePool =
        archetypeId !== 'kamikaze' && archetypeId !== 'immobile_sentinel' && inRangeHeroes.length > 0
          ? inRangeHeroes
          : visibleHeroes;

      switch (archetypeId) {
        case 'immobile_sentinel': {
          const maxR = Math.max(
            monster.weaponRange,
            ...allSkills.map((s) => getEffectiveSkillRange(monster, s)),
          );
          const inRange = visibleHeroes.filter((h) => isTargetWithinAttackRange(monster, h, maxR));
          if (inRange.length > 0) {
            target = inRange.sort((a, b) => unitGridDistance(monster, b) - unitGridDistance(monster, a))[0];
          } else if (!isUnitImmobile(monster)) {
            // Sentinelas com mobilidade (ex.: Salgueiro, Muka, Magnólia) avançam em direção ao inimigo mais próximo
            target = [...visibleHeroes].sort(
              (a, b) => unitGridDistance(monster, a) - unitGridDistance(monster, b),
            )[0] ?? null;
          } else {
            target = null;
          }
          break;
        }
        case 'agile_flier':
        case 'swift_pack': {
          target = [...candidatePool].sort(
            (a, b) =>
              a.hp / Math.max(1, a.maxHp) - b.hp / Math.max(1, b.maxHp) ||
              unitGridDistance(monster, a) - unitGridDistance(monster, b),
          )[0];
          break;
        }
        case 'agile_taunter': {
          target = [...candidatePool].sort(
            (a, b) =>
              (b.totalDamageDealt ?? 0) - (a.totalDamageDealt ?? 0) ||
              unitGridDistance(monster, a) - unitGridDistance(monster, b),
          )[0];
          break;
        }
        case 'flanker': {
          target = [...candidatePool].sort((a, b) => {
            const aRanged = a.isRangedWeapon || isHeroCaster(a) ? 0 : 1;
            const bRanged = b.isRangedWeapon || isHeroCaster(b) ? 0 : 1;
            if (aRanged !== bRanged) return aRanged - bRanged;
            return a.physicalRd - b.physicalRd || unitGridDistance(monster, a) - unitGridDistance(monster, b);
          })[0];
          break;
        }
        case 'magic_sensor':
        case 'elite_sniper': {
          target = [...candidatePool].sort((a, b) => {
            const aCast = a.rt?.casting ? 0 : isHeroCaster(a) ? 1 : 2;
            const bCast = b.rt?.casting ? 0 : isHeroCaster(b) ? 1 : 2;
            if (aCast !== bCast) return aCast - bCast;
            return b.attributes.INT - a.attributes.INT || unitGridDistance(monster, a) - unitGridDistance(monster, b);
          })[0];
          break;
        }
        case 'anti_heal': {
          target = [...candidatePool].sort((a, b) => {
            const aHeal = a.hasHealedInCombat ? 0 : a.profession === 'acolyte' ? 1 : 2;
            const bHeal = b.hasHealedInCombat ? 0 : b.profession === 'acolyte' ? 1 : 2;
            if (aHeal !== bHeal) return aHeal - bHeal;
            return unitGridDistance(monster, a) - unitGridDistance(monster, b);
          })[0];
          break;
        }
        case 'duelist': {
          const locked = monster.rt.duelistLockedTargetId
            ? visibleHeroes.find((h) => h.id === monster.rt!.duelistLockedTargetId)
            : undefined;
          target =
            locked ??
            [...candidatePool].sort(
              (a, b) => unitGridDistance(monster, a) - unitGridDistance(monster, b),
            )[0];
          if (target) {
            monster.rt.duelistLockedTargetId = target.id;
          }
          break;
        }
        case 'kamikaze': {
          // Escolhe o herói com maior concentração de outros heróis ao redor
          target = [...visibleHeroes].sort((a, b) => {
            const countA = visibleHeroes.filter((h) => unitGridDistance(a, h) <= 2).length;
            const countB = visibleHeroes.filter((h) => unitGridDistance(b, h) <= 2).length;
            return countB - countA || unitGridDistance(monster, a) - unitGridDistance(monster, b);
          })[0];
          break;
        }
        default: {
          target = [...candidatePool].sort(
            (a, b) => unitGridDistance(monster, a) - unitGridDistance(monster, b),
          )[0];
        }
      }
    }
  }

  if (!target) {
    monster.rt.activeRuleLabel = `${archMeta.name} · Aguardando no alcance`;
    monster.rt.intentKind = 'idle';
    monster.rt.intentTargetId = null;
    return { state, visuals: [], sounds: [], gridChanged: false, contractChanged: false };
  }

  if (monster.rt.currentTargetId !== target.id || (monster.rt.targetCommitRemainingSec ?? 0) <= 0.01) {
    monster.rt.targetCommitRemainingSec = 1.5;
  }
  monster.rt.currentTargetId = target.id;
  monster.rt.intentTargetId = target.id;
  monster.rt.intentTargetCoord = null;

  // --- Arquétipo 7: Provocador Ágil (Yoyo) — Provoca maior dano e recua ---
  if (archetypeId === 'agile_taunter') {
    const tauntCd = monster.rt.skillCooldownsSec.__agile_taunt ?? 0;
    if (tauntCd <= 0.01 && unitGridDistance(monster, target) <= 3 && monster.rt.globalActionLockSec <= 0.01) {
      target.status.tauntTurns = Math.max(target.status.tauntTurns, 1);
      target.status.tauntedByUnitId = monster.id;
      monster.rt.skillCooldownsSec.__agile_taunt = 8;
      monster.rt.globalActionLockSec = 0.5;
      monster.rt.mustRetreatAfterAttack = true;
      monster.rt.activeRuleLabel = `Provocador Ágil · Provocou ${target.name}`;
      monster.rt.intentKind = 'cast';
      return {
        state,
        visuals: [
          {
            id: `vfx_mtaunt_${state.rtTick ?? 0}_${monster.id}`,
            type: 'floating_text',
            to: { x: target.x, z: target.z },
            color: '#c084fc',
            text: 'Provocado!',
          },
        ],
        sounds: ['buff'],
        gridChanged: false,
        contractChanged: false,
      };
    }
  }

  // --- Arquétipo 19: Atirador de Elite (Esqueleto Arqueiro) — Só reposiciona se não tiver alvo no alcance ---
  if (archetypeId === 'elite_sniper' && !isUnitImmobile(monster) && inRangeHeroes.length === 0) {
    const nearestDist = Math.min(...visibleHeroes.map((h) => unitGridDistance(monster, h)));
    if (nearestDist < 4) {
      const retreat = findRetreatStepAwayFrom(state.grid, monster, visibleHeroes, reservedSet);
      if (retreat) {
        startUnitFluidStep(monster, retreat.x, retreat.z, reservedSet);
        monster.rt.activeRuleLabel = 'Atirador de Elite · Mantendo ≥4 cas.';
        monster.rt.intentKind = 'move';
        monster.rt.intentTargetCoord = retreat;
        return { state, visuals: [], sounds: [], gridChanged: false, contractChanged: false };
      }
    }
  }

  // --- Arquétipo 10: Líder da Ninhada (Besouro-Ladrão Fêmea, Angeling, Deviling) — Só recua se não tiver alvo no alcance ---
  if (
    archetypeId === 'brood_leader' &&
    !isUnitImmobile(monster) &&
    monsterAllies.length > 1 &&
    inRangeHeroes.length === 0
  ) {
    const nearestDist = Math.min(...visibleHeroes.map((h) => unitGridDistance(monster, h)));
    if (nearestDist <= 1) {
      const retreat = findRetreatStepAwayFrom(state.grid, monster, visibleHeroes, reservedSet);
      if (retreat) {
        startUnitFluidStep(monster, retreat.x, retreat.z, reservedSet);
        monster.rt.activeRuleLabel = 'Líder da Ninhada · Retaguarda';
        monster.rt.intentKind = 'move';
        monster.rt.intentTargetCoord = retreat;
        return { state, visuals: [], sounds: [], gridChanged: false, contractChanged: false };
      }
    }
  }

  const makeBossSkillNotice = (sk: SkillDefinition): AutoPauseTriggerEvent | undefined =>
    monster.isBoss
      ? {
          kind: 'boss_skill',
          title: `Skill de Chefe — ${monster.name}`,
          detail: `${monster.name} acionou ${sk.name}!`,
          unitId: monster.id,
        }
      : undefined;

  // --- 1. Habilidades Especiais (respeitando restrições canônicas de arquétipo) ---
  // Para Líder da Ninhada e Curador de Chefe, ordena curas/buffs primeiro!
  const orderedSkills = [...specialSkills].sort((a, b) => {
    if (archetypeId === 'brood_leader' || archetypeId === 'boss_healer') {
      const aSupp = isHealOrCleanseSkill(a) || a.targetType === 'ally' || a.targetType === 'area_3x3_ally' || a.targetType === 'self_or_ally' ? 0 : 1;
      const bSupp = isHealOrCleanseSkill(b) || b.targetType === 'ally' || b.targetType === 'area_3x3_ally' || b.targetType === 'self_or_ally' ? 0 : 1;
      return aSupp - bSupp;
    }
    return 0;
  });

  for (const sk of orderedSkills) {
    if (sk.minRoundToUse && state.round < sk.minRoundToUse) continue;
    if (!isSkillOffRealtimeCooldown(monster, sk) || !canUnitPaySkillCost(monster, sk, options)) continue;

    // Arquétipos 5 (Choque em Área) & 14 (Piromante Ancestral): só usam área 3x3 com >= 2 alvos agrupados!
    if (
      (archetypeId === 'area_shock' || archetypeId === 'ancestral_pyromancer') &&
      isAoeSkill(sk)
    ) {
      const bestAoe = getBestAoeCenter(state, monster, sk, visibleHeroes, options);
      if (!bestAoe || bestAoe.hitCount < 2) continue;
      const r = tryExecuteRealtimeSkill(state, monster.id, sk, bestAoe.tx, bestAoe.tz, options);
      if (r.executed) {
        const m = r.state.units.find((u) => u.id === monster.id);
        if (m?.rt) {
          m.rt.activeRuleLabel = `${archMeta.name} · ${sk.name} (${bestAoe.hitCount} alvos)`;
          m.rt.intentKind = 'cast';
        }
        return {
          state: r.state,
          visuals: r.visuals,
          sounds: r.sounds,
          gridChanged: Boolean(sk.leavesFireHazard),
          contractChanged: false,
          bossSkillEvent: makeBossSkillNotice(sk),
        };
      }
      continue;
    }

    const healThreshold = archetypeId === 'boss_healer' ? 0.55 : sk.aiHealSelfBelowPct;
    if (sk.aiHealSelfBelowPct && monster.hp / Math.max(1, monster.maxHp) > (healThreshold ?? 0.5)) {
      continue;
    }
    if (sk.aiHealAllyBelowPct || (archetypeId === 'boss_healer' && isHealOrCleanseSkill(sk))) {
      const pctLimit = sk.aiHealAllyBelowPct ?? 0.55;
      const hurtAlly = monsterAllies
        .filter((a) => a.hp / Math.max(1, a.maxHp) <= pctLimit)
        .sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
      if (!hurtAlly) continue;
      if (unitGridDistance(monster, hurtAlly) <= getEffectiveSkillRange(monster, sk)) {
        const r = tryExecuteRealtimeSkill(state, monster.id, sk, hurtAlly.x, hurtAlly.z, options);
        if (r.executed) {
          const m = r.state.units.find((u) => u.id === monster.id);
          if (m?.rt) {
            m.rt.activeRuleLabel = `${archMeta.name} · ${sk.name} em ${hurtAlly.name}`;
            m.rt.intentKind = 'heal_support';
            m.rt.intentTargetId = hurtAlly.id;
          }
          return {
            state: r.state,
            visuals: r.visuals,
            sounds: r.sounds,
            gridChanged: false,
            contractChanged: false,
            bossSkillEvent: makeBossSkillNotice(sk),
          };
        }
      }
      continue;
    }

    if (sk.targetType === 'self' || sk.targetType === 'area_3x3_self') {
      if (sk.targetType === 'area_3x3_self' && unitGridDistance(monster, target) > 2) continue;
      const r = tryExecuteRealtimeSkill(state, monster.id, sk, monster.x, monster.z, options);
      if (r.executed) {
        const m = r.state.units.find((u) => u.id === monster.id);
        if (m?.rt) {
          m.rt.activeRuleLabel = `${archMeta.name} · ${sk.name}`;
          m.rt.intentKind = isHealOrCleanseSkill(sk) ? 'heal_support' : 'cast';
        }
        return {
          state: r.state,
          visuals: r.visuals,
          sounds: r.sounds,
          gridChanged: false,
          contractChanged: false,
          bossSkillEvent: makeBossSkillNotice(sk),
        };
      }
    } else if (sk.targetType === 'ally' || sk.targetType === 'self_or_ally' || sk.targetType === 'area_3x3_ally') {
      const allyTarget = isHealOrCleanseSkill(sk)
        ? monsterAllies.sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0]
        : monsterAllies.find((a) => a.id !== monster.id) ?? monster;
      if (allyTarget && (!isHealOrCleanseSkill(sk) || allyTarget.hp < allyTarget.maxHp * 0.75)) {
        if (unitGridDistance(monster, allyTarget) <= getEffectiveSkillRange(monster, sk)) {
          const r = tryExecuteRealtimeSkill(state, monster.id, sk, allyTarget.x, allyTarget.z, options);
          if (r.executed) {
            const m = r.state.units.find((u) => u.id === monster.id);
            if (m?.rt) {
              m.rt.activeRuleLabel = `${archMeta.name} · ${sk.name}`;
              m.rt.intentKind = 'heal_support';
              m.rt.intentTargetId = allyTarget.id;
            }
            return {
              state: r.state,
              visuals: r.visuals,
              sounds: r.sounds,
              gridChanged: false,
              contractChanged: false,
              bossSkillEvent: makeBossSkillNotice(sk),
            };
          }
        }
      }
    } else if (sk.targetType === 'dash_tile') {
      // Habilidades de teleporte / avanço em casela vazia (ex.: Teleporte do Besouro-Ladrão Dourado)
      // Usadas para fechar distância quando o alvo está fora do alcance de ataque básico!
      const basicR = basicSkill ? getEffectiveSkillRange(monster, basicSkill) : Math.max(1, monster.weaponRange);
      const curDistToTarget = unitGridDistance(monster, target);
      if (curDistToTarget > basicR && !isUnitImmobile(monster)) {
        const maxDash = Math.max(1, sk.dashRange ?? sk.range ?? 4);
        const fp = getUnitFootprintSize(monster);
        const mapH = state.grid.length;
        const mapW = state.grid[0]?.length ?? 0;
        let bestTile: GridCoord | null = null;
        let bestDist = curDistToTarget;
        const minX = Math.max(0, monster.x - maxDash);
        const maxX = Math.min(mapW - fp, monster.x + maxDash);
        const minZ = Math.max(0, monster.z - maxDash);
        const maxZ = Math.min(mapH - fp, monster.z + maxDash);
        for (let tz = minZ; tz <= maxZ; tz++) {
          for (let tx = minX; tx <= maxX; tx++) {
            if (tx === monster.x && tz === monster.z) continue;
            if (gridDistance(monster, { x: tx, z: tz }) > maxDash) continue;
            if (!canPlaceFootprintAt(state.grid, monster, tx, tz, reservedSet)) continue;
            const dAfter = unitGridDistance({ x: tx, z: tz, footprintSize: fp }, target);
            if (dAfter < bestDist) {
              bestDist = dAfter;
              bestTile = { x: tx, z: tz };
            }
          }
        }
        // Teleporta/avança se alcançar o alvo ou cortar pelo menos 2 caselas de distância
        if (bestTile && (bestDist <= basicR || curDistToTarget - bestDist >= 2)) {
          const r = tryExecuteRealtimeSkill(state, monster.id, sk, bestTile.x, bestTile.z, options);
          if (r.executed) {
            const m = r.state.units.find((u) => u.id === monster.id);
            if (m?.rt) {
              m.rt.activeRuleLabel = `${archMeta.name} · ${sk.name}`;
              m.rt.intentKind = 'move';
              m.rt.intentTargetId = target.id;
              m.rt.intentTargetCoord = bestTile;
            }
            return {
              state: r.state,
              visuals: r.visuals,
              sounds: r.sounds,
              gridChanged: false,
              contractChanged: false,
              bossSkillEvent: makeBossSkillNotice(sk),
            };
          }
        }
      }
    } else {
      const effR = getEffectiveSkillRange(monster, sk);
      if (isTargetWithinAttackRange(monster, target, effR)) {
        const closest = getClosestFootprintTile(target, monster);
        const r = tryExecuteRealtimeSkill(state, monster.id, sk, closest.x, closest.z, options);
        if (r.executed) {
          const m = r.state.units.find((u) => u.id === monster.id);
          if (m?.rt) {
            m.rt.activeRuleLabel = `${archMeta.name} · ${sk.name}`;
            m.rt.intentKind = 'cast';
            m.rt.intentTargetId = target.id;
            if (archetypeId === 'acrobatic_reaction') {
              m.rt.mustRetreatAfterAttack = true;
            }
          }
          return {
            state: r.state,
            visuals: r.visuals,
            sounds: r.sounds,
            gridChanged: Boolean(sk.leavesFireHazard),
            contractChanged: false,
            bossSkillEvent: makeBossSkillNotice(sk),
          };
        }
      }
    }
  }

  // --- 2. Ataque básico quando dentro do alcance ---
  const effRange = basicSkill ? getEffectiveSkillRange(monster, basicSkill) : monster.weaponRange;
  const distToTarget = unitGridDistance(monster, target);
  if (basicSkill && isTargetWithinAttackRange(monster, target, effRange)) {
    monster.rt.activeRuleLabel = `${archMeta.name} · ${target.name}`;
    monster.rt.intentKind = 'attack';
    monster.rt.intentTargetId = target.id;
    const closest = getClosestFootprintTile(target, monster);
    const r = tryExecuteRealtimeSkill(state, monster.id, basicSkill, closest.x, closest.z, options);
    if (r.executed) {
      const m = r.state.units.find((u) => u.id === monster.id);
      if (m?.rt && (archetypeId === 'acrobatic_reaction' || archetypeId === 'agile_taunter')) {
        m.rt.mustRetreatAfterAttack = true;
      }
      return { state: r.state, visuals: r.visuals, sounds: r.sounds, gridChanged: false, contractChanged: false };
    }
    // Mantém engajamento firme aguardando recarga de ASPD (evita zigue-zague entre golpes)
    return { state, visuals: [], sounds: [], gridChanged: false, contractChanged: false };
  }

  // --- 3. Movimentação fluida — NENHUM inimigo com mobilidade fica parado tomando ataque à distância ---
  // Nunca anda se já estiver no alcance de ataque do alvo
  if (isTargetWithinAttackRange(monster, target, effRange)) {
    return { state, visuals: [], sounds: [], gridChanged: false, contractChanged: false };
  }
  // Apenas unidades fisicamente imóveis (speed <= 0, enraizadas, casulo travado ou incubadora estática) não se movem
  if (isUnitImmobile(monster)) {
    monster.rt.activeRuleLabel = `${archMeta.name} · Imóvel`;
    monster.rt.intentKind = 'idle';
    monster.rt.intentTargetId = target.id;
    return { state, visuals: [], sounds: [], gridChanged: false, contractChanged: false };
  }

  const mapH = state.grid.length;
  const mapW = state.grid[0]?.length ?? 0;
  const fp = getUnitFootprintSize(monster);
  let moveGoals: GridCoord[] = [];
  if (effRange <= 1 && fp > 1) {
    // Para monstros 2×2 / 3×3 (ex.: Besouro-Ladrão Dourado, Golem, Sasquatch, Eddga),
    // calcula todas as âncoras válidas adjacentes ao alvo sem sobrepor a casela dele!
    const tFp = getUnitFootprintSize(target);
    const minAx = Math.max(0, target.x - fp);
    const maxAx = Math.min(mapW - fp, target.x + tFp);
    const minAz = Math.max(0, target.z - fp);
    const maxAz = Math.min(mapH - fp, target.z + tFp);
    for (let az = minAz; az <= maxAz; az++) {
      for (let ax = minAx; ax <= maxAx; ax++) {
        if (unitGridDistance({ x: ax, z: az, footprintSize: fp }, target) === 1) {
          moveGoals.push({ x: ax, z: az });
        }
      }
    }
  } else if (effRange <= 1) {
    moveGoals = getSurroundingRingCoordsForUnit(target, mapW, mapH, false);
  } else {
    moveGoals = [getClosestFootprintTile(target, monster)];
  }
  const fallbackAnchor: GridCoord = {
    x: Math.max(0, Math.min(mapW - fp, target.x)),
    z: Math.max(0, Math.min(mapH - fp, target.z)),
  };
  const step = findNextFluidStepToward(
    state.grid,
    state.units,
    monster,
    moveGoals.length > 0 ? moveGoals : [fallbackAnchor],
    reservedSet,
  );
  if (step) {
    startUnitFluidStep(monster, step.x, step.z, reservedSet);
    monster.rt.activeRuleLabel = `${archMeta.name} → ${target.name}`;
    monster.rt.intentKind = archetypeId === 'flanker' || archetypeId === 'kamikaze' ? 'move' : 'attack';
    monster.rt.intentTargetId = target.id;
    return { state, visuals: [], sounds: [], gridChanged: false, contractChanged: false };
  }
  monster.rt.stuckTicks += 1;

  return { state, visuals: [], sounds: [], gridChanged: false, contractChanged: false };
}

/**
 * Advances the entire arena by 1 fixed simulation tick (20 Hz / 50 ms).
 */
export function stepRealtimeSimulation(
  prevState: GameState,
  options?: SkillExecutionOptions,
): RealtimeStepResult {
  if (prevState.phase !== 'combat') {
    return {
      state: prevState,
      visuals: [],
      sounds: [],
      gridChanged: false,
      contractChanged: false,
      unitRosterChanged: false,
    };
  }

  const allVisuals: VisualEvent[] = [];
  const allSounds: SoundEventType[] = [];
  const autoPauseEvents: AutoPauseTriggerEvent[] = [];
  let gridChanged = false;
  let contractChanged = false;
  const initialUnitIds = prevState.units.map((u) => `${u.id}:${u.monsterSubclass ?? ''}`).join('|');
  const prevDeadCount = prevState.units.filter((u) => !u.alive).length;

  const nextTick = (prevState.rtTick ?? 0) + 1;
  const nextElapsedSec = Number(((prevState.rtElapsedSec ?? 0) + RT_TICK_DT).toFixed(3));

  // Shallow-clone units & rt for continuous tick updates
  let state: GameState = {
    ...prevState,
    rtTick: nextTick,
    rtElapsedSec: nextElapsedSec,
    units: prevState.units.map((u, idx) => {
      const baseRt = u.rt
        ? {
            ...u.rt,
            skillCooldownsSec: { ...u.rt.skillCooldownsSec },
            casting: u.rt.casting ? { ...u.rt.casting } : null,
            consuming: u.rt.consuming ? { ...u.rt.consuming } : null,
            passThroughWaypoints: u.rt.passThroughWaypoints
              ? u.rt.passThroughWaypoints.map((c) => ({ ...c }))
              : undefined,
            ruleTriggerCounts: u.rt.ruleTriggerCounts ? { ...u.rt.ruleTriggerCounts } : undefined,
          }
        : createInitialUnitRt(u, idx);
      return { ...u, rt: baseRt };
    }),
  };

  // 1. Decrement continuous unit timers, casting/consumable bars, & advance fluid movement
  const completedSteps: Array<{ unitId: string; toX: number; toZ: number }> = [];
  const completedCasts: Array<{
    unitId: string;
    skillId: string;
    targetX: number;
    targetZ: number;
    targetUnitId?: string | null;
    chosenElement?: ElementType;
  }> = [];
  const completedConsumables: Array<{
    unitId: string;
    consumableId: ConsumableId;
    label: string;
    targetUnitId: string;
  }> = [];

  for (let i = 0; i < state.units.length; i++) {
    const u = state.units[i];
    if (!u.alive) continue;
    const rt = ensureUnitRt(u, i);

    rt.attackIntervalSec = computeUnitAttackIntervalSec(u);
    if (rt.attackCooldownSec > 0) rt.attackCooldownSec = Math.max(0, rt.attackCooldownSec - RT_TICK_DT);
    if (rt.globalActionLockSec > 0) rt.globalActionLockSec = Math.max(0, rt.globalActionLockSec - RT_TICK_DT);
    if (rt.damagingSkillLockSec > 0) rt.damagingSkillLockSec = Math.max(0, rt.damagingSkillLockSec - RT_TICK_DT);
    if (rt.decisionTimerSec > 0) rt.decisionTimerSec = Math.max(0, rt.decisionTimerSec - RT_TICK_DT);
    if ((rt.consumableCooldownSec ?? 0) > 0) {
      rt.consumableCooldownSec = Math.max(0, (rt.consumableCooldownSec ?? 0) - RT_TICK_DT);
    }
    if ((rt.targetCommitRemainingSec ?? 0) > 0) {
      rt.targetCommitRemainingSec = Math.max(0, (rt.targetCommitRemainingSec ?? 0) - RT_TICK_DT);
    }
    if ((rt.waitLockSec ?? 0) > 0) {
      rt.waitLockSec = Math.max(0, (rt.waitLockSec ?? 0) - RT_TICK_DT);
    }
    if (rt.lastCastInterruptedAtSec === -1) {
      rt.lastCastInterruptedAtSec = nextElapsedSec;
      rt.decisionTimerSec = 0;
    }
    // Event-driven wake-up (Seção 1.6 #1): se alvo travado morreu, libera reavaliação imediata
    if (rt.currentTargetId) {
      const tgt = state.units.find((x) => x.id === rt.currentTargetId);
      if (!tgt || !tgt.alive) {
        rt.targetCommitRemainingSec = 0;
        rt.decisionTimerSec = 0;
      }
    }

    // Continuous skill cooldowns + sync integer rounds for inspector compatibility
    const nextIntCooldowns: Record<string, number> = {};
    for (const [skId, sec] of Object.entries(rt.skillCooldownsSec)) {
      const rem = Math.max(0, sec - RT_TICK_DT);
      if (rem > 0.001) {
        rt.skillCooldownsSec[skId] = rem;
        nextIntCooldowns[skId] = Math.ceil(rem / RT_ROUND_DURATION_SEC);
      } else {
        delete rt.skillCooldownsSec[skId];
      }
    }
    u.cooldowns = nextIntCooldowns;

    // Avança conjuração ativa (0,5s * PA * fator DEX)
    if (rt.casting) {
      if (isUnitIncapacitated(u) || (u.status.silencedTurns ?? 0) > 0) {
        rt.casting = null;
      } else {
        // Uma vez iniciada a conjuração em um alvo, acompanha a posição ao vivo e não perde alcance;
        // o único modo de perder o alvo é se morrer (exceto ressurreição) ou ficar invisível / inalvejável.
        let lostTarget = false;
        if (rt.casting.targetUnitId) {
          const tgt = state.units.find((x) => x.id === rt.casting!.targetUnitId);
          if (
            !tgt ||
            !tgt.alive ||
            isUnitUntargetable(tgt) ||
            (tgt.id !== u.id && tgt.status.hiddenTurns > 0)
          ) {
            lostTarget = true;
          } else {
            const liveCoord = getClosestFootprintTile(tgt, u);
            rt.casting.targetX = liveCoord.x;
            rt.casting.targetZ = liveCoord.z;
            if (liveCoord.x !== u.x || liveCoord.z !== u.z) {
              u.facing = Math.atan2(liveCoord.x - u.x, liveCoord.z - u.z);
            }
          }
        }
        if (lostTarget) {
          rt.casting = null;
          rt.lastCastInterruptedAtSec = nextElapsedSec;
          rt.decisionTimerSec = 0;
        } else {
          rt.casting.remainingSec = Math.max(0, rt.casting.remainingSec - RT_TICK_DT);
          if (rt.casting.remainingSec <= 0.001) {
            completedCasts.push({
              unitId: u.id,
              skillId: rt.casting.skillId,
              targetX: rt.casting.targetX,
              targetZ: rt.casting.targetZ,
              targetUnitId: rt.casting.targetUnitId ?? null,
              chosenElement: rt.casting.chosenElement,
            });
            rt.casting = null;
          }
        }
      }
    }

    // Avança uso de consumível (0,8s, interrompível por dano)
    if (rt.consuming) {
      if (isUnitIncapacitated(u)) {
        rt.consuming = null;
      } else {
        rt.consuming.remainingSec = Math.max(0, rt.consuming.remainingSec - RT_TICK_DT);
        if (rt.consuming.remainingSec <= 0.001) {
          completedConsumables.push({
            unitId: u.id,
            consumableId: rt.consuming.consumableId,
            label: rt.consuming.label,
            targetUnitId: rt.consuming.targetUnitId,
          });
          rt.consuming = null;
        }
      }
    }

    if (rt.isMoving) {
      if (isUnitIncapacitated(u) || isUnitImmobile(u) || isUnitBusyActing(u)) {
        rt.isMoving = false;
        rt.reservedTile = null;
        rt.passThroughWaypoints = undefined;
        rt.worldX = u.x;
        rt.worldZ = u.z;
        continue;
      }
      rt.lastMovePrevX = rt.moveFromX;
      rt.lastMovePrevZ = rt.moveFromZ;
      rt.lastMoveAtSec = state.rtElapsedSec ?? 0;
      rt.moveProgress += RT_TICK_DT / Math.max(0.16, rt.moveStepDurationSec);
      const t = Math.min(1, rt.moveProgress);
      rt.worldX = rt.moveFromX + (rt.moveToX - rt.moveFromX) * t;
      rt.worldZ = rt.moveFromZ + (rt.moveToZ - rt.moveFromZ) * t;

      if (rt.moveProgress >= 1) {
        if (rt.passThroughWaypoints && rt.passThroughWaypoints.length > 0) {
          // Atravessando entidade ocupando a casela intermediária — continua sem parar até a casela livre final
          const nextWp = rt.passThroughWaypoints.shift()!;
          rt.moveFromX = rt.moveToX;
          rt.moveFromZ = rt.moveToZ;
          rt.moveToX = nextWp.x;
          rt.moveToZ = nextWp.z;
          rt.moveProgress = Math.max(0, rt.moveProgress - 1);
          rt.worldX = rt.moveFromX + (rt.moveToX - rt.moveFromX) * Math.min(1, rt.moveProgress);
          rt.worldZ = rt.moveFromZ + (rt.moveToZ - rt.moveFromZ) * Math.min(1, rt.moveProgress);
          if (rt.moveToX !== rt.moveFromX || rt.moveToZ !== rt.moveFromZ) {
            u.facing = Math.atan2(rt.moveToX - rt.moveFromX, rt.moveToZ - rt.moveFromZ);
          }
        } else {
          completedSteps.push({ unitId: u.id, toX: rt.moveToX, toZ: rt.moveToZ });
        }
      }
    } else {
      rt.worldX = u.x;
      rt.worldZ = u.z;
    }
  }

  // Dispara habilidades cuja conjuração terminou neste tick
  for (const cast of completedCasts) {
    if (state.phase !== 'combat') break;
    const caster = state.units.find((u) => u.id === cast.unitId && u.alive);
    if (!caster) continue;
    const sk = getUnitSkillsForCombatUnit(caster, Boolean(options?.inRunMode)).find(
      (s) => s.id === cast.skillId,
    );
    if (!sk) continue;
    let execTx = cast.targetX;
    let execTz = cast.targetZ;
    if (cast.targetUnitId) {
      const tgt = state.units.find((u) => u.id === cast.targetUnitId);
      if (
        !tgt ||
        !tgt.alive ||
        isUnitUntargetable(tgt) ||
        (tgt.id !== caster.id && tgt.status.hiddenTurns > 0)
      ) {
        continue;
      }
      const liveCoord = getClosestFootprintTile(tgt, caster);
      execTx = liveCoord.x;
      execTz = liveCoord.z;
    }
    const exec = tryExecuteRealtimeSkill(
      state,
      cast.unitId,
      sk,
      execTx,
      execTz,
      { ...options, ignoreRangeCheck: true },
      cast.chosenElement,
      true,
    );
    if (exec.executed) {
      state = exec.state;
      allVisuals.push(...exec.visuals);
      allSounds.push(...exec.sounds);
      if (sk.leavesFireHazard || sk.createsPillarsCount) gridChanged = true;
    }
  }

  // Conclui consumíveis (0,8s) + aplica delay de recarga (6,0s)
  for (const cons of completedConsumables) {
    if (state.phase !== 'combat') break;
    const actor = state.units.find((u) => u.id === cons.unitId && u.alive);
    if (!actor) continue;
    const prepared = prepareStateForRealtimeAction(state, actor.id);
    const res = executeConsumableInCombat(prepared, actor.id, cons.consumableId, cons.targetUnitId);
    if (res.state !== prepared) {
      allVisuals.push(...res.visuals);
      allSounds.push(...res.sounds);
      state = {
        ...res.state,
        rtTick: nextTick,
        rtElapsedSec: nextElapsedSec,
        objectiveRuntime:
          res.state.objectiveRuntime && actor.team === 'blue'
            ? {
                ...res.state.objectiveRuntime,
                consumablesUsedCount: (res.state.objectiveRuntime.consumablesUsedCount ?? 0) + 1,
              }
            : res.state.objectiveRuntime,
        units: res.state.units.map((u, idx) => {
          const rt = u.rt
            ? {
                ...u.rt,
                skillCooldownsSec: { ...u.rt.skillCooldownsSec },
                casting: u.rt.casting ? { ...u.rt.casting } : null,
                consuming: u.rt.consuming ? { ...u.rt.consuming } : null,
              }
            : createInitialUnitRt(u, idx);
          if (u.id === actor.id) {
            rt.globalActionLockSec = 0.25;
            rt.consumableCooldownSec = 6.0;
            rt.lastActionLabel = cons.label;
          }
          return { ...u, rt };
        }),
      };
    }
  }

  // Seção 5.4 — Contrato 1.2 (Escolta / Resgate): libertar NPC consome 0,5 s adjacente
  if (state.phase === 'combat' && state.contractRuntime?.kind === 'rescue') {
    const libDur = state.contractRuntime.liberationDurationSec ?? 0.5;
    for (const u of state.units) {
      if (!u.alive || u.team !== 'blue' || u.isEscortNpc || !u.rt) continue;
      if (
        !u.rt.isMoving &&
        !isUnitIncapacitated(u) &&
        canLiberateAdjacentRescueCaptive(state, u.id)
      ) {
        u.rt.rescueChannelSec = Number(((u.rt.rescueChannelSec ?? 0) + RT_TICK_DT).toFixed(3));
        u.rt.activeRuleLabel = `Libertando (${u.rt.rescueChannelSec.toFixed(1)}s / ${libDur.toFixed(1)}s)`;
        if (u.rt.rescueChannelSec >= libDur - 0.001) {
          u.rt.rescueChannelSec = 0;
          const lib = executeLiberateRescueCaptiveForUnit(state, u.id);
          allVisuals.push(...lib.visuals);
          allSounds.push(...lib.sounds);
          const nextCr = lib.state.contractRuntime
            ? {
                ...lib.state.contractRuntime,
                nextReinforcementAtSec:
                  lib.state.contractRuntime.nextReinforcementAtSec ??
                  nextElapsedSec + (lib.state.contractRuntime.reinforcementIntervalSec ?? 8),
              }
            : lib.state.contractRuntime;
          state = {
            ...lib.state,
            contractRuntime: nextCr,
            rtTick: nextTick,
            rtElapsedSec: nextElapsedSec,
          };
          contractChanged = true;
          break;
        }
      } else if (u.rt.rescueChannelSec) {
        u.rt.rescueChannelSec = 0;
      }
    }
  }

  // Commit completed grid tile arrivals (garantindo que NUNCA pare em casela ocupada por outra entidade viva)
  for (const step of completedSteps) {
    if (state.phase !== 'combat') break;
    const movingUnit = state.units.find((u) => u.id === step.unitId && u.alive);
    if (!movingUnit) continue;

    // Verifica se outra entidade viva acabou ocupando a casela de destino durante o trajeto (ex.: empurrão/teleporte)
    const liveOccupied = new Set<string>();
    for (const other of state.units) {
      if (!other.alive || other.id === movingUnit.id) continue;
      for (const occTile of getUnitOccupiedTiles(other)) {
        liveOccupied.add(`${occTile.x},${occTile.z}`);
      }
    }
    let landX = step.toX;
    let landZ = step.toZ;
    if (!canPlaceFootprintAt(state.grid, movingUnit, landX, landZ, liveOccupied)) {
      let fallback: GridCoord | null = null;
      for (const [dx, dz] of CARDINAL_DIRS) {
        const ax = step.toX + dx;
        const az = step.toZ + dz;
        if (canPlaceFootprintAt(state.grid, movingUnit, ax, az, liveOccupied)) {
          fallback = { x: ax, z: az };
          break;
        }
      }
      if (fallback) {
        landX = fallback.x;
        landZ = fallback.z;
      } else {
        // Sem casa livre adjacente: cancela parada mantendo a unidade em sua casa anterior livre
        if (movingUnit.rt) {
          movingUnit.rt.isMoving = false;
          movingUnit.rt.reservedTile = null;
          movingUnit.rt.passThroughWaypoints = undefined;
          movingUnit.rt.moveProgress = 0;
          movingUnit.rt.worldX = movingUnit.x;
          movingUnit.rt.worldZ = movingUnit.z;
        }
        continue;
      }
    }

    const prevContractJson = state.contractRuntime ? JSON.stringify(state.contractRuntime) : '';
    const moveRes = executeRealtimeStepMove(state, step.unitId, landX, landZ);
    allVisuals.push(...moveRes.visuals);
    allSounds.push(...moveRes.sounds);
    state = {
      ...moveRes.state,
      rtTick: nextTick,
      rtElapsedSec: nextElapsedSec,
      units: moveRes.state.units.map((u, idx) => {
        const rt = u.rt
          ? {
              ...u.rt,
              skillCooldownsSec: { ...u.rt.skillCooldownsSec },
              passThroughWaypoints: u.rt.passThroughWaypoints
                ? u.rt.passThroughWaypoints.map((c) => ({ ...c }))
                : undefined,
            }
          : createInitialUnitRt(u, idx);
        if (u.id === step.unitId) {
          rt.isMoving = false;
          rt.reservedTile = null;
          rt.passThroughWaypoints = undefined;
          rt.moveFromX = u.x;
          rt.moveFromZ = u.z;
          rt.moveToX = u.x;
          rt.moveToZ = u.z;
          rt.moveProgress = 0;
          rt.worldX = u.x;
          rt.worldZ = u.z;
        }
        return { ...u, rt };
      }),
    };
    const nextContractJson = state.contractRuntime ? JSON.stringify(state.contractRuntime) : '';
    if (nextContractJson !== prevContractJson) contractChanged = true;
  }

  if (state.phase !== 'combat') {
    const finalUnitIds = state.units.map((u) => `${u.id}:${u.monsterSubclass ?? ''}`).join('|');
    return {
      state,
      visuals: allVisuals,
      sounds: allSounds,
      gridChanged,
      contractChanged,
      unitRosterChanged: finalUnitIds !== initialUnitIds,
    };
  }

  // 2. Periodic territoriality & passive vision evaluation (every 3 ticks = 150 ms)
  if (nextTick % 3 === 0) {
    const terrRes = evaluateRealtimeTerritoriality(prevState, state);
    if (terrRes.visuals.length > 0 || terrRes.sounds.length > 0 || terrRes.state !== state) {
      allVisuals.push(...terrRes.visuals);
      allSounds.push(...terrRes.sounds);
      state = {
        ...terrRes.state,
        rtTick: nextTick,
        rtElapsedSec: nextElapsedSec,
      };
    }
  }

  // 3. Every 80 ticks (4.0 seconds) -> logical Round Cycle upkeep
  if (nextTick % RT_TICKS_PER_ROUND === 0) {
    const roundRes = advanceRealtimeRoundCycle(state);
    allVisuals.push(...roundRes.visuals);
    allSounds.push(...roundRes.sounds);
    state = {
      ...roundRes.state,
      rtTick: nextTick,
      rtElapsedSec: nextElapsedSec,
      units: roundRes.state.units.map((u, idx) => ({
        ...u,
        rt: u.rt
          ? { ...u.rt, skillCooldownsSec: { ...u.rt.skillCooldownsSec } }
          : createInitialUnitRt(u, idx),
      })),
    };
    gridChanged = true;
    contractChanged = true;
    if (state.phase !== 'combat') {
      const finalUnitIds = state.units.map((u) => `${u.id}:${u.monsterSubclass ?? ''}`).join('|');
      return {
        state,
        visuals: allVisuals,
        sounds: allSounds,
        gridChanged,
        contractChanged,
        unitRosterChanged: finalUnitIds !== initialUnitIds,
      };
    }
  }

  // 4. Simultaneous AI & Doctrine decision pass for idle, non-moving units
  // Detect newly dead allies to trigger immediate event-driven re-evaluation (Seção 1.6 #1)
  for (const prevU of prevState.units) {
    if (!prevU.alive) continue;
    const nowU = state.units.find((x) => x.id === prevU.id);
    if (nowU && !nowU.alive) {
      for (const teammate of state.units) {
        if (teammate.alive && teammate.team === prevU.team && teammate.rt) {
          teammate.rt.lastAllyDiedAtSec = nextElapsedSec;
          teammate.rt.decisionTimerSec = 0;
        }
      }
    }
  }

  const actorIds = state.units.filter((u) => u.alive).map((u) => u.id);
  for (const unitId of actorIds) {
    if (state.phase !== 'combat') break;
    const unit = state.units.find((u) => u.id === unitId && u.alive);
    if (!unit || !unit.rt) continue;
    // Seção 1.6 regra 7 + exclusão mútua andar/agir:
    // durante movimento, conjuração, uso de consumível, trava de ação ou espera, não age nem anda
    if (
      unit.rt.isMoving ||
      isUnitBusyActing(unit) ||
      unit.rt.decisionTimerSec > 0.001
    ) {
      continue;
    }

    // Seção 1.6 regra 1: Pulso de reavaliação a cada 0,5 s para Doutrina (0,15 s para monstros)
    unit.rt.decisionTimerSec = unit.isMonster ? 0.15 : DOCTRINE_PULSE_SEC;

    if (isUnitIncapacitated(unit)) {
      unit.rt.activeRuleLabel = 'Incapacitado';
      continue;
    }

    const reservedSet = buildReservedTileSet(state.units, unit.id);

    // Heróis abatidos são invisíveis e totalmente ocupáveis; não expulsamos unidades da casa.

    // Escort / Rescued Allied NPC movement toward Safe Zone
    if (unit.isEscortNpc) {
      if (unit.npcRescued === false || unit.npcEscaped) {
        unit.rt.activeRuleLabel = 'Aguardando Resgate';
        continue;
      }
      const safeTiles = state.contractRuntime?.safeZoneTiles ?? [];
      if (safeTiles.length > 0 && !isUnitImmobile(unit)) {
        const step = findNextFluidStepToward(state.grid, state.units, unit, safeTiles, reservedSet);
        if (step) {
          startUnitFluidStep(unit, step.x, step.z, reservedSet);
          unit.rt.activeRuleLabel = 'Avançando para Zona Segura';
        }
      }
      continue;
    }

    if (!unit.isMonster) {
      const heroRes = evaluateHeroDoctrine(state, unit.id, reservedSet, options);
      state = heroRes.state;
      allVisuals.push(...heroRes.visuals);
      allSounds.push(...heroRes.sounds);
      if (heroRes.gridChanged) gridChanged = true;
      if (heroRes.contractChanged) contractChanged = true;
    } else {
      const monsterRes = evaluateMonsterRealtimeAi(state, unit.id, reservedSet, options);
      state = monsterRes.state;
      allVisuals.push(...monsterRes.visuals);
      allSounds.push(...monsterRes.sounds);
      if (monsterRes.gridChanged) gridChanged = true;
      if (monsterRes.contractChanged) contractChanged = true;
      if (monsterRes.bossSkillEvent) autoPauseEvents.push(monsterRes.bossSkillEvent);
    }
  }

  // Seção 1.9 & 2.6 — Checar mudança de fase de MVP (≤ 50% PV) e sincronizar Overlay de Intenção
  for (const u of state.units) {
    if (!u.alive || !u.rt) continue;
    if (u.isBoss && !u.bossPhase2Triggered && u.hp / Math.max(1, u.maxHp) <= 0.5) {
      u.bossPhase2Triggered = true;
      u.status.bulwarkTurns = Math.max(u.status.bulwarkTurns, 2);
      const tile = state.grid[u.z]?.[u.x];
      if (tile && u.enemyArchetypeId === 'boss_healer') {
        tile.sacredBarrierTurns = Math.max(tile.sacredBarrierTurns ?? 0, 3);
        tile.sacredBarrierTeam = u.team;
        gridChanged = true;
      }
      allVisuals.push({
        id: `vfx_phase2_${nextTick}_${u.id}`,
        type: 'floating_text',
        to: { x: u.x, z: u.z },
        color: '#fbbf24',
        text: 'FASE 2!',
      });
      allSounds.push('buff');
      autoPauseEvents.push({
        kind: 'boss_phase',
        title: `Mudança de Fase — ${u.name}`,
        detail:
          u.enemyArchetypeId === 'boss_healer'
            ? `${u.name} ergueu a Zona de Proteção e entrou na Fase 2!`
            : `${u.name} atingiu 50% de PV e entrou na Fase 2!`,
        unitId: u.id,
      });
    }

    // Atualiza tipo de intenção para o Overlay 3D (Seção 2.6)
    if (u.rt.casting) {
      u.rt.intentKind = 'cast';
      u.rt.intentTargetCoord = { x: u.rt.casting.targetX, z: u.rt.casting.targetZ };
    } else if (u.rt.consuming) {
      u.rt.intentKind = 'heal_support';
      u.rt.intentTargetId = u.rt.consuming.targetUnitId;
      u.rt.intentTargetCoord = null;
    } else if (!u.rt.intentKind) {
      const lbl = (u.rt.activeRuleLabel ?? '').toLowerCase();
      let inferred: IntentOverlayKind = 'idle';
      if (lbl.includes('cur') || lbl.includes('buff') || lbl.includes('suporte') || lbl.includes('medic') || lbl.includes('proteg')) {
        inferred = 'heal_support';
      } else if (lbl.includes('recu') || lbl.includes('kit') || lbl.includes('cobert') || lbl.includes('flanqu') || lbl.includes('borda') || lbl.includes('agrup') || lbl.includes('dispers')) {
        inferred = 'move';
      } else if (u.rt.currentTargetId) {
        inferred = 'attack';
      }
      u.rt.intentKind = inferred;
      if (inferred === 'attack' && !u.rt.intentTargetId) {
        u.rt.intentTargetId = u.rt.currentTargetId;
      }
    }
  }

  // 5. Motor Canônico dos 12 Objetivos & Ondas em Tempo Real (Seção 5.1 – 5.5)
  if (state.phase === 'combat') {
    const finishObjectiveBattle = (winnerTeam: 'blue' | 'red', summaryText: string) => {
      state = {
        ...state,
        phase: 'gameover',
        winner: winnerTeam,
        logs: [
          ...state.logs,
          {
            id: `log_obj_${nextTick}`,
            timestamp: `${nextElapsedSec.toFixed(1)}s`,
            round: state.round,
            actorName: 'Objetivo da Sala',
            category: 'system',
            title: winnerTeam === 'blue' ? 'VITÓRIA DO ESQUADRÃO!' : 'DERROTA DO ESQUADRÃO!',
            summary: summaryText,
          },
        ],
      };
      if (state.objectiveRuntime) {
        state = {
          ...state,
          objectiveRuntime: {
            ...state.objectiveRuntime,
            restrictionResults: evaluateAllRestrictionsSummary(state),
          },
        };
      }
      allSounds.push(winnerTeam === 'blue' ? 'victory' : 'defeat');
      contractChanged = true;
    };

    // 5a. Reforços em segundos exatos para Contratos Secundários (Seção 5.4: 8 s / 16 s)
    if (state.contractRuntime) {
      const cr = { ...state.contractRuntime };
      let shouldSpawnContractWave = false;
      const aliveRedCount = state.units.filter((u) => u.alive && u.team === 'red').length;
      const redCap = 9;

      if (cr.reinforcementTimesSec && cr.reinforcementTimesSec.length > 0) {
        const waveIdx = cr.reinforcementWave ?? 0;
        const nextScheduled = cr.reinforcementTimesSec[waveIdx];
        if (nextScheduled !== undefined && nextElapsedSec >= nextScheduled) {
          shouldSpawnContractWave = true;
          cr.reinforcementWave = waveIdx + 1;
        }
      } else if (cr.reinforcementIntervalSec) {
        const activeTrigger =
          cr.reinforcementTriggerMode === 'after_first_cargo'
            ? cr.firstCargoCollectedRound !== undefined || (cr.cargoNodes ?? []).some((n) => n.collected)
            : cr.reinforcementTriggerMode === 'after_alarm'
              ? Boolean(cr.rescueAlarmTriggered)
              : true;
        if (activeTrigger) {
          if (cr.nextReinforcementAtSec === undefined) {
            cr.nextReinforcementAtSec = nextElapsedSec + cr.reinforcementIntervalSec;
          } else if (nextElapsedSec >= cr.nextReinforcementAtSec) {
            shouldSpawnContractWave = true;
            cr.nextReinforcementAtSec = nextElapsedSec + cr.reinforcementIntervalSec;
            cr.reinforcementWave = (cr.reinforcementWave ?? 0) + 1;
          }
        }
      }

      if (shouldSpawnContractWave && aliveRedCount < redCap) {
        const nextNum = (cr.reinforcementsSpawned ?? 0) + 1;
        const spawnedWave = spawnContractReinforcementWave(
          state.grid,
          state.units,
          state.round,
          nextNum,
          cr,
          redCap - aliveRedCount,
        );
        if (spawnedWave.length > 0) {
          const withRt = spawnedWave.map((su, idx) => ({
            ...su,
            rt: createInitialUnitRt(su, state.units.length + idx),
          }));
          cr.reinforcementsSpawned = (cr.reinforcementsSpawned ?? 0) + withRt.length;
          state = {
            ...state,
            units: [...state.units, ...withRt],
            contractRuntime: cr,
          };
          allSounds.push('summon');
          contractChanged = true;
          for (const reinf of withRt) {
            allVisuals.push({
              id: `vfx_reinf_${nextTick}_${reinf.id}`,
              type: 'floating_text',
              to: { x: reinf.x, z: reinf.z },
              color: '#ef4444',
              text: 'REFORÇO!',
              subtext: reinf.name,
            });
          }
        } else {
          state = { ...state, contractRuntime: cr };
        }
      } else {
        state = { ...state, contractRuntime: cr };
      }
    }

    // 5b. Avaliação dos 12 Objetivos Canônicos
    if (state.objectiveRuntime && state.phase === 'combat') {
      const obj = {
        ...state.objectiveRuntime,
        escapedHeroIds: [...state.objectiveRuntime.escapedHeroIds],
      };

      const blueHeroes = state.units.filter((u) => u.team === 'blue' && !u.isEscortNpc);
      const aliveBlueHeroes = blueHeroes.filter((u) => u.alive);
      const redAlive = state.units.some((u) => u.team === 'red' && u.alive);

      if (obj.id === 'selective_elimination') {
        const anyBossAlive = state.units.some((u) => u.team === 'red' && u.isBoss && u.alive);
        if (!anyBossAlive) {
          state = { ...state, objectiveRuntime: obj };
          finishObjectiveBattle('blue', 'MVP derrotado! Eliminação seletiva concluída.');
        }
      } else if (obj.id === 'timed_elimination' || obj.id === 'arena_duel') {
        if (!redAlive) {
          state = { ...state, objectiveRuntime: obj };
          finishObjectiveBattle(
            'blue',
            `${obj.title} concluído em ${nextElapsedSec.toFixed(1)} s!`,
          );
        } else if (obj.timeLimitSec && nextElapsedSec >= obj.timeLimitSec) {
          state = { ...state, objectiveRuntime: obj };
          finishObjectiveBattle(
            'red',
            `Prazo esgotado (${obj.timeLimitSec} s) com inimigos ainda em campo.`,
          );
        }
      } else if (obj.id === 'hunt') {
        const fugitive = obj.huntTargetUnitId
          ? state.units.find((u) => u.id === obj.huntTargetUnitId)
          : undefined;
        if (!fugitive || !fugitive.alive) {
          state = { ...state, objectiveRuntime: obj };
          finishObjectiveBattle(
            'blue',
            `Alvo fugitivo abatido em ${nextElapsedSec.toFixed(1)} s!`,
          );
        } else {
          const onExit = obj.zoneTiles.some((t) => t.x === fugitive.x && t.z === fugitive.z);
          if (onExit) {
            obj.huntFled = true;
            allVisuals.push({
              id: `vfx_hunt_fled_${nextTick}`,
              type: 'floating_text',
              to: { x: fugitive.x, z: fugitive.z },
              color: '#ef4444',
              text: 'ESCAPOU!',
            });
            state = { ...state, objectiveRuntime: obj };
            finishObjectiveBattle('red', `${fugitive.name} escapou pela borda do mapa!`);
          } else if (obj.timeLimitSec && nextElapsedSec >= obj.timeLimitSec) {
            obj.huntFled = true;
            state = { ...state, objectiveRuntime: obj };
            finishObjectiveBattle('red', `Tempo esgotado (${obj.timeLimitSec} s): o alvo escapou!`);
          } else {
            state = { ...state, objectiveRuntime: obj };
          }
        }
      } else if (obj.id === 'endurance') {
        obj.holdProgressSec = Number(((obj.holdProgressSec ?? 0) + RT_TICK_DT).toFixed(3));
        const targetSec = obj.surviveTargetSec ?? state.contractRuntime?.surviveTargetSec ?? 60;
        // Ondas contínuas em salas de Resistência sem contrato (Mata Fechada / Salões Profundos)
        if (!state.contractRuntime && obj.nextReinforcementAtSec !== undefined) {
          if (nextElapsedSec >= obj.nextReinforcementAtSec) {
            const aliveRedCount = state.units.filter((u) => u.alive && u.team === 'red').length;
            if (aliveRedCount < 8) {
              const spawned = spawnObjectiveReinforcementWave(
                state.grid,
                state.units,
                state.round,
                (obj.reinforcementsTriggeredCount ?? 0) + 1,
                state.biome ?? 'default',
                8 - aliveRedCount,
              );
              if (spawned.length > 0) {
                const withRt = spawned.map((su, idx) => ({
                  ...su,
                  rt: createInitialUnitRt(su, state.units.length + idx),
                }));
                state = { ...state, units: [...state.units, ...withRt] };
                obj.reinforcementsTriggeredCount = (obj.reinforcementsTriggeredCount ?? 0) + 1;
                allSounds.push('summon');
                for (const r of withRt) {
                  allVisuals.push({
                    id: `vfx_end_wave_${nextTick}_${r.id}`,
                    type: 'floating_text',
                    to: { x: r.x, z: r.z },
                    color: '#ef4444',
                    text: 'ONDA!',
                  });
                }
              }
            }
            obj.nextReinforcementAtSec = nextElapsedSec + (obj.reinforcementIntervalSec ?? 16);
          }
        }
        state = { ...state, objectiveRuntime: obj };
        const cratesDead =
          state.contractRuntime?.kind === 'defense' &&
          (state.contractRuntime.defenseCrates ?? []).every((c) => c.destroyed);
        if (cratesDead) {
          finishObjectiveBattle('red', 'Todas as caixas de suprimentos foram destruídas!');
        } else if (obj.holdProgressSec >= targetSec) {
          finishObjectiveBattle(
            'blue',
            `Resistência concluída! Esquadrão segurou por ${Math.round(targetSec)} s.`,
          );
        }
      } else if (obj.id === 'point_defense') {
        const blueInZone = aliveBlueHeroes.filter((u) =>
          obj.zoneTiles.some((t) => t.x === u.x && t.z === u.z),
        ).length;
        const redInZone = state.units.filter(
          (u) => u.alive && u.team === 'red' && obj.zoneTiles.some((t) => t.x === u.x && t.z === u.z),
        ).length;
        if (blueInZone > 0 && blueInZone >= redInZone) {
          obj.holdProgressSec = Number(((obj.holdProgressSec ?? 0) + RT_TICK_DT).toFixed(3));
        }
        state = { ...state, objectiveRuntime: obj };
        const targetSec = obj.surviveTargetSec ?? 40;
        if (obj.holdProgressSec >= targetSec) {
          finishObjectiveBattle(
            'blue',
            `Zona de controle mantida por ${Math.round(targetSec)} s!`,
          );
        } else if (!redAlive) {
          finishObjectiveBattle('blue', 'Zona assegurada e inimigos derrotados!');
        }
      } else if (obj.id === 'ordered_retreat') {
        const minHpRatio = (obj.minHpPctForRetreat ?? 50) / 100;
        for (const h of aliveBlueHeroes) {
          const onEdge = obj.zoneTiles.some((t) => t.x === h.x && t.z === h.z);
          if (onEdge && h.hp / Math.max(1, h.maxHp) >= minHpRatio) {
            h.alive = false;
            h.npcEscaped = true;
            h.hasCorpse = false;
            if (h.rt) {
              h.rt.escapedZone = true;
              h.rt.isMoving = false;
              h.rt.activeRuleLabel = 'Retirada Concluída';
            }
            if (!obj.escapedHeroIds.includes(h.id)) {
              obj.escapedHeroIds.push(h.id);
            }
            allVisuals.push({
              id: `vfx_retreat_${nextTick}_${h.id}`,
              type: 'floating_text',
              to: { x: h.x, z: h.z },
              color: '#34d399',
              text: 'RETIRADA!',
            });
            contractChanged = true;
          }
        }
        state = { ...state, objectiveRuntime: obj };
        const anyFallen = blueHeroes.some((h) => !h.alive && !h.rt?.escapedZone);
        if (anyFallen) {
          finishObjectiveBattle('red', 'Retirada falhou: um herói caiu antes de sair da sala.');
        } else if (obj.escapedHeroIds.length >= Math.max(1, blueHeroes.length)) {
          finishObjectiveBattle(
            'blue',
            `Retirada em ordem concluída em ${nextElapsedSec.toFixed(1)} s com todos acima de ${obj.minHpPctForRetreat ?? 50}% PV!`,
          );
        } else if (obj.timeLimitSec && nextElapsedSec >= obj.timeLimitSec) {
          finishObjectiveBattle('red', `Prazo esgotado (${obj.timeLimitSec} s) antes de todos saírem.`);
        }
      } else if (obj.id === 'evacuation') {
        for (const h of aliveBlueHeroes) {
          const onEdge = obj.zoneTiles.some((t) => t.x === h.x && t.z === h.z);
          if (onEdge) {
            h.alive = false;
            h.npcEscaped = true;
            h.hasCorpse = false;
            if (h.rt) {
              h.rt.escapedZone = true;
              h.rt.isMoving = false;
              h.rt.activeRuleLabel = 'Evacuado';
            }
            if (!obj.escapedHeroIds.includes(h.id)) {
              obj.escapedHeroIds.push(h.id);
            }
            allVisuals.push({
              id: `vfx_evac_${nextTick}_${h.id}`,
              type: 'floating_text',
              to: { x: h.x, z: h.z },
              color: '#34d399',
              text: 'EVACUADO!',
            });
            contractChanged = true;
          }
        }
        state = { ...state, objectiveRuntime: obj };
        const req = obj.requiredHeroEscapes ?? Math.max(1, Math.ceil(blueHeroes.length * (4 / 6)));
        const stillAlive = blueHeroes.filter((h) => h.alive).length;
        if (obj.escapedHeroIds.length >= req) {
          finishObjectiveBattle(
            'blue',
            `Evacuação concluída (${obj.escapedHeroIds.length}/${blueHeroes.length} heróis) em ${nextElapsedSec.toFixed(1)} s!`,
          );
        } else if (obj.escapedHeroIds.length + stillAlive < req) {
          finishObjectiveBattle(
            'red',
            `Evacuação impossível: menos de ${req} heróis restantes.`,
          );
        } else if (obj.timeLimitSec && nextElapsedSec >= obj.timeLimitSec) {
          finishObjectiveBattle(
            'red',
            `Prazo de evacuação (${obj.timeLimitSec} s) esgotado (${obj.escapedHeroIds.length}/${req} saíram).`,
          );
        }
      } else if (obj.id === 'sabotage') {
        const remainingUnitTargets = state.units.filter((u) => u.alive && u.isSabotageTarget).length;
        const remainingTileTargets = (state.contractRuntime?.sabotageTargets ?? []).filter(
          (t) => !t.destroyed,
        ).length;
        const remainingTotal = remainingUnitTargets + remainingTileTargets;
        const limit = obj.timeLimitSec ?? state.contractRuntime?.timeLimitSec ?? 20;
        if (remainingTotal > 0 && nextElapsedSec >= limit) {
          state = { ...state, objectiveRuntime: obj };
          finishObjectiveBattle(
            'red',
            `Prazo esgotado (${limit} s) com ${remainingTotal} alvo(s) de sabotagem intacto(s)!`,
          );
        } else if (remainingTotal === 0) {
          const safeTiles = state.contractRuntime?.safeZoneTiles ?? [];
          const allInSafe =
            safeTiles.length === 0 ||
            (aliveBlueHeroes.length > 0 &&
              aliveBlueHeroes.every((h) => safeTiles.some((t) => t.x === h.x && t.z === h.z)));
          if (allInSafe) {
            state = { ...state, objectiveRuntime: obj };
            finishObjectiveBattle(
              'blue',
              `Sabotagem concluída e esquadrão recuou pela borda segura em ${nextElapsedSec.toFixed(1)} s!`,
            );
          }
        }
      }
    }
  }

  // Seção 2.6 — Auto-pausa na primeira morte do combate (ignora heróis que evacuaram/retiraram)
  const nextDeadCount = state.units.filter((u) => !u.alive && !u.rt?.escapedZone).length;
  if (prevDeadCount === 0 && nextDeadCount > 0) {
    const firstFallen = state.units.find((u) => !u.alive && !u.rt?.escapedZone);
    autoPauseEvents.push({
      kind: 'first_death',
      title: 'Primeira Baixa em Combate',
      detail: firstFallen
        ? `${firstFallen.name} caiu em (${firstFallen.x}, ${firstFallen.z}).`
        : 'Uma unidade foi abatida.',
      unitId: firstFallen?.id,
    });
  }

  const finalUnitIds = state.units.map((u) => `${u.id}:${u.monsterSubclass ?? ''}`).join('|');

  return {
    state,
    visuals: allVisuals,
    sounds: allSounds,
    gridChanged,
    contractChanged,
    unitRosterChanged: finalUnitIds !== initialUnitIds,
    autoPauseEvents: autoPauseEvents.length > 0 ? autoPauseEvents : undefined,
  };
}
