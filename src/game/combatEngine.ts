import { pickDeterministicHeroHeadId } from './heroHeads';
import { generateContractWaveEntries } from './budgetRoomGenerator';
import {
  BASE_ATTACK_DC,
  clampDraftAttributesToCap,
  computeDerivedUnitStats,
  computeHeroMaxPa,
  computeHeroPaRegen,
} from './classes';
import {
  cloneDeterministicRngState,
  computeCanonicalHealSkillAmount,
  computeCanonicalPerfectDodgePct,
  computeCanonicalPotionHealAmount,
  computeCanonicalRdFromDef,
  computeCanonicalStatusResistFromVig,
  createDeterministicRngState,
  deriveBestiaryCanonicalStats,
  DeterministicRngState,
  drawFromShuffleBag,
  hashStringToSeed,
  resolveCanonicalDamagePipeline,
} from './canonicalCombat';
import { getArchetypeFleeTrait, getEnemyArchetypeIdForSpecies } from './enemyArchetypes';
import { getElementMultiplier } from './elements';
import { cloneDoctrineProfile, resolveDoctrineForDraft } from './doctrine';
import {
  AMULETS,
  ARMORS,
  createDefaultUnitDraft,
  MAIN_HAND_WEAPONS,
  OFF_HAND_ITEMS,
  sanitizeLoadoutForCombatant,
} from './equipment';
import {
  getConnectedFloorTiles,
  getGridDimensions,
  getSpawnZones,
  isPassableObstacle,
  providesHalfCover,
} from './mapGenerator';
import {
  getArchetypeDisplayName,
  getDefaultSubclassForFamily,
  getUnitSkillById,
  getUnitSkillsForCombatUnit,
  isMonsterArchetype,
  MONSTER_SUBCLASSES,
  pickRandomSubclassForFamily,
} from './monsters';
import { getElementalMagicSoundEvent } from './soundCatalog';
import {
  canFootprintFitAt,
  chebyshevDistance,
  computeReachableTiles,
  evaluateLineOfSightAndCover,
  getClosestFootprintTile,
  getClosestFootprintTilePair,
  getLineCoords,
  getSurroundingRingCoordsForUnit,
  getUnitCenterCoord,
  getUnitFootprintSize,
  getUnitOccupiedTiles,
  gridDistance,
  isAdjacentToCover,
  isCoordWithinAttackRange,
  isFlankingTarget,
  isTargetWithinAttackRange,
  isTileFlyableOver,
  isTileOccupiedByUnit,
  isTilePassable,
  isTilePassableForUnit,
  ReachableTileNode,
  reconstructPath,
  unitGridDistance,
  unitOccupiesTile,
  unitToTileDistance,
} from './pathfinding';
import { resolveProfessionId } from './professions';
import { RACE_DEFINITIONS } from './races';
import {
  applyDexCooldownReduction,
  getSkillLevel,
  randomizeDraftLevelAndSkills,
} from './skillTree';
import {
  addCargoToBackpack,
  consumeFromHeroBackpack,
  getHeroBackpackUsage,
  stripCargoFromBackpack,
} from './backpack';
import {
  buildInitialObjectiveRuntime,
  evaluateAllRestrictionsSummary,
  resolveObjectiveConfigFromCardOrContract,
} from './objectives';
import {
  ArenaBiome,
  AttributeKey,
  CombatContractRuntime,
  CombatLogEntry,
  CombatObjectiveConfig,
  CombatObjectiveRuntime,
  CombatUnit,
  ConsumableId,
  DamagePart,
  DiceBonusItem,
  DicePopupEvent,
  ElementType,
  EpicTriggerBonus,
  GameState,
  GridCoord,
  InvertedDodgeBreakdown,
  MapSize,
  MatchStats,
  MonsterFamilyId,
  MonsterSubclassId,
  ProfessionId,
  SkillDefinition,
  SkillExecutionOptions,
  SkillPreview,
  SoundEventType,
  SpawnMode,
  StatusResistances,
  TacticalStatusId,
  Team,
  TileData,
  UnitClassId,
  UnitCombatSummary,
  UnitCustomizationDraft,
  UnitStatus,
  VisualEvent,
  WeatherType,
} from './types';

let uidCounter = 1;
function nextId(prefix: string): string {
  uidCounter += 1;
  return `${prefix}_${uidCounter}_${Math.random().toString(36).slice(2, 6)}`;
}

function formatTimeNow(): string {
  return new Date().toTimeString().slice(0, 8);
}

export function rollDie(sides: number): number {
  return 1 + Math.floor(Math.random() * sides);
}

export function rollDice(count: number, sides: number): number[] {
  const res: number[] = [];
  for (let i = 0; i < count; i++) res.push(rollDie(sides));
  return res;
}

export const PASSIVE_VISION_RADIUS = 6;

function cloneContractRuntime(
  runtime?: CombatContractRuntime | null,
): CombatContractRuntime | null {
  if (!runtime) return null;
  return {
    ...runtime,
    safeZoneTiles: runtime.safeZoneTiles.map((c) => ({ ...c })),
    cargoNodes: runtime.cargoNodes?.map((n) => ({ ...n })),
    sabotageTargets: runtime.sabotageTargets?.map((t) => ({ ...t })),
    defenseCrates: runtime.defenseCrates?.map((c) => ({ ...c })),
    reinforcementPool: runtime.reinforcementPool?.map((p) => ({ ...p })),
    reinforcementScheduledRounds: runtime.reinforcementScheduledRounds
      ? [...runtime.reinforcementScheduledRounds]
      : undefined,
  };
}

function checkStatusResistedByGear(
  target: CombatUnit,
  key: TacticalStatusId | 'bleed' | 'poison' | 'burn' | 'stun' | 'freeze' | 'root' | 'slow',
  triggeredSynergies: string[],
): boolean {
  const aliasMap: Record<string, TacticalStatusId | undefined> = {
    bleed: 'bleeding',
    poison: 'poisoned',
    stun: 'stunned',
    freeze: 'paralyzed',
    root: 'rooted',
    slow: 'slowed',
  };
  const resolvedKey: TacticalStatusId | undefined =
    key === 'burn' ? undefined : (aliasMap[key] ?? (key as TacticalStatusId));
  const resistPct = resolvedKey ? (target.statusResistances?.[resolvedKey] ?? 0) : 0;
  if (resistPct <= 0) return false;
  if (resistPct >= 100 || Math.random() * 100 < resistPct) {
    triggeredSynergies.push(
      resistPct >= 100 ? `Imune (${resolvedKey})` : `Resistiu (${resistPct}%)`,
    );
    return true;
  }
  return false;
}

function recomputeUnitOverload(unit: CombatUnit): void {
  if (unit.isMonster || !unit.backpack) {
    unit.overloadMovePenalty = 0;
    return;
  }
  const usage = getHeroBackpackUsage(unit.backpack, [], unit.attributes.FOR);
  unit.overloadMovePenalty = usage.overloadMovePenalty;
}

export function getRescueAlertMidline(grid: TileData[][]): {
  splitVertical: boolean;
  midline: number;
} {
  const mapHeight = grid.length;
  const mapWidth = grid[0]?.length ?? 0;
  const splitVertical = mapHeight > mapWidth;
  const axisLen = splitVertical ? mapHeight : mapWidth;
  return {
    splitVertical,
    midline: Math.floor(axisLen / 2),
  };
}

function triggerRescueGarrisonAlert(
  units: CombatUnit[],
  contractRuntime: CombatContractRuntime,
  round: number,
  logs: CombatLogEntry[],
  visuals: VisualEvent[],
  sounds: SoundEventType[],
  title: string,
  summary: string,
  focusCoord?: GridCoord,
): void {
  if (contractRuntime.rescueAlarmTriggered) return;
  contractRuntime.rescueAlarmTriggered = true;
  const reinfInterval = contractRuntime.reinforcementInterval ?? 2;
  contractRuntime.nextReinforcementRound = Math.max(
    round + reinfInterval,
    contractRuntime.nextReinforcementRound ?? round + reinfInterval,
  );
  for (const u of units) {
    if (u.alive && u.team === 'red') {
      u.territorialEngaged = true;
    }
  }
  const anchor =
    focusCoord ??
    units.find((u) => u.alive && u.team === 'red') ??
    units.find((u) => u.alive && u.team === 'blue');
  sounds.push('shield_bash');
  if (anchor) {
    visuals.push({
      id: nextId('vfx'),
      type: 'floating_text',
      to: { x: anchor.x, z: anchor.z },
      color: '#ef4444',
      text: 'ALARME ACIONADO!',
      subtext: 'Guarnição em estado hostil',
    });
  }
  logs.push({
    id: nextId('log'),
    timestamp: formatTimeNow(),
    round,
    actorName: 'Guarnição da Fortaleza',
    actorTeam: 'red',
    category: 'system',
    title,
    summary,
  });
}

function checkRescueTerritoryAlert(
  prevState: GameState,
  grid: TileData[][],
  units: CombatUnit[],
  contractRuntime: CombatContractRuntime | null,
  round: number,
  logs: CombatLogEntry[],
  visuals: VisualEvent[],
  sounds: SoundEventType[],
): void {
  if (!contractRuntime || contractRuntime.kind !== 'rescue') return;
  if (contractRuntime.rescueAlarmTriggered) return;

  const { splitVertical, midline } = getRescueAlertMidline(grid);

  // 1. Any living non-escort blue hero crossing into the enemy half triggers the garrison alert
  const invader = units.find(
    (u) =>
      u.alive &&
      u.team === 'blue' &&
      !u.isEscortNpc &&
      (splitVertical ? u.z : u.x) >= midline,
  );
  if (invader) {
    triggerRescueGarrisonAlert(
      units,
      contractRuntime,
      round,
      logs,
      visuals,
      sounds,
      `ALARME! ${invader.name} cruzou para a metade inimiga!`,
      'A guarnição avistou a invasão no setor fortificado e iniciou contra-ataque total.',
      { x: invader.x, z: invader.z },
    );
    return;
  }

  // 2. Hostile action from afar (damage, kill, taunt, mark, or debuff on any garrison enemy)
  const prevById = new Map(prevState.units.map((u) => [u.id, u]));
  const provokedEnemy = units.find((u) => {
    if (u.team !== 'red') return false;
    const prev = prevById.get(u.id);
    if (!prev) return false;
    if (u.hp < prev.hp || (!u.alive && prev.alive) || u.x !== prev.x || u.z !== prev.z) {
      return true;
    }
    return (
      u.status.tauntTurns > prev.status.tauntTurns ||
      u.status.markedTurns > prev.status.markedTurns ||
      u.status.stunnedTurns > prev.status.stunnedTurns ||
      (u.status.asleepTurns ?? 0) > (prev.status.asleepTurns ?? 0) ||
      (u.status.silencedTurns ?? 0) > (prev.status.silencedTurns ?? 0) ||
      u.status.paralyzedTurns > prev.status.paralyzedTurns ||
      u.status.petrifiedTurns > prev.status.petrifiedTurns ||
      u.status.blindTurns > prev.status.blindTurns ||
      u.status.rootedTurns > prev.status.rootedTurns ||
      u.status.slowedTurns > prev.status.slowedTurns ||
      u.status.fearedTurns > prev.status.fearedTurns ||
      u.status.bleedTurns > prev.status.bleedTurns ||
      u.status.poisonTurns > prev.status.poisonTurns ||
      u.status.burnTurns > prev.status.burnTurns ||
      u.status.disarmedTurns > prev.status.disarmedTurns ||
      u.status.statDebuffTurns > prev.status.statDebuffTurns ||
      u.status.shieldStrippedTurns > prev.status.shieldStrippedTurns
    );
  });
  if (provokedEnemy) {
    triggerRescueGarrisonAlert(
      units,
      contractRuntime,
      round,
      logs,
      visuals,
      sounds,
      `ALARME! ${provokedEnemy.name} foi atacado pela vanguarda!`,
      'A guarnição inteira foi alertada pelo ataque à distância e entrou em combate.',
      { x: provokedEnemy.x, z: provokedEnemy.z },
    );
    return;
  }

  // 3. Captive already rescued (safety net)
  const rescuedCaptive = units.find((u) => u.isEscortNpc && u.npcRescued);
  if (rescuedCaptive) {
    triggerRescueGarrisonAlert(
      units,
      contractRuntime,
      round,
      logs,
      visuals,
      sounds,
      'ALARME! O Batedor Cativo foi libertado!',
      'A guarnição inteira soou o alarme para interceptar a fuga.',
      { x: rescuedCaptive.x, z: rescuedCaptive.z },
    );
  }
}

function checkPassiveVisionAlerts(
  units: CombatUnit[],
  contractRuntime: CombatContractRuntime | null,
  round: number,
  logs: CombatLogEntry[],
  visuals: VisualEvent[],
): void {
  // In Rescue missions, garrison hostility is strictly controlled by the enemy-half alert system
  if (contractRuntime?.kind === 'rescue' && !contractRuntime.rescueAlarmTriggered) {
    return;
  }
  const visibleBlue = units.filter(
    (u) => u.alive && u.team === 'blue' && !u.isEscortNpc && u.status.hiddenTurns === 0,
  );
  if (visibleBlue.length === 0) return;

  for (const enemy of units) {
    if (!enemy.alive || enemy.team !== 'red' || !enemy.isMonster) continue;
    if (enemy.territorialEngaged) continue;
    if (enemy.aiProfile !== 'territorial') continue;
    const spotted = visibleBlue.some(
      (hero) => gridDistance(hero, enemy) <= PASSIVE_VISION_RADIUS,
    );
    if (spotted) {
      enemy.territorialEngaged = true;
      visuals.push({
        id: nextId('vfx'),
        type: 'floating_text',
        to: { x: enemy.x, z: enemy.z },
        color: '#f59e0b',
        text: 'ALERTA!',
        subtext: 'Raio de Visão (6 casas)',
      });
      logs.push({
        id: nextId('log'),
        timestamp: formatTimeNow(),
        round,
        actorId: enemy.id,
        actorName: enemy.name,
        actorTeam: enemy.team,
        actorClass: enemy.unitClass,
        category: 'system',
        title: `${enemy.name} avistou o esquadrão!`,
        summary: `Monstro territorial/passivo entrou em estado de alerta (distância ≤ ${PASSIVE_VISION_RADIUS} casas).`,
      });
    }
  }
}

function findNearestFreeFloorTile(
  grid: TileData[][],
  preferred: GridCoord,
  occupiedKeys: Set<string>,
  floorTiles: GridCoord[],
): GridCoord {
  const mapH = grid.length;
  const mapW = grid[0]?.length ?? 0;
  if (
    preferred.x >= 0 &&
    preferred.x < mapW &&
    preferred.z >= 0 &&
    preferred.z < mapH &&
    isPassableObstacle(grid[preferred.z][preferred.x].obstacle, false) &&
    !occupiedKeys.has(`${preferred.x},${preferred.z}`)
  ) {
    return { x: preferred.x, z: preferred.z };
  }
  const sorted = [...floorTiles]
    .filter((c) => !occupiedKeys.has(`${c.x},${c.z}`))
    .sort((a, b) => gridDistance(a, preferred) - gridDistance(b, preferred));
  return sorted[0] ?? { x: Math.max(0, Math.min(mapW - 1, preferred.x)), z: Math.max(0, Math.min(mapH - 1, preferred.z)) };
}

export function isUnitUntargetable(unit: CombatUnit): boolean {
  return Boolean(unit.untargetable);
}

export function canLiberateAdjacentRescueCaptive(
  state: GameState,
  actorId?: string,
): CombatUnit | null {
  if (state.phase !== 'combat' || state.contractRuntime?.kind !== 'rescue') return null;
  const actor = actorId
    ? state.units.find((u) => u.id === actorId && u.alive)
    : getActiveUnit(state);
  if (!actor || !actor.alive || actor.team !== 'blue' || actor.isEscortNpc || actor.pa < 1) {
    return null;
  }
  return (
    state.units.find(
      (u) => u.alive && u.isEscortNpc && !u.npcRescued && !u.npcEscaped && gridDistance(actor, u) <= 1,
    ) ?? null
  );
}

export function executeLiberateRescueCaptive(prevState: GameState): ActionResolution {
  const activeUnit = getActiveUnit(prevState);
  const captiveCheck = canLiberateAdjacentRescueCaptive(prevState, activeUnit?.id);
  if (!activeUnit || !captiveCheck) {
    return { state: prevState, visuals: [], sounds: [], dicePopups: [] };
  }

  const units = cloneUnits(prevState.units);
  const grid = cloneGrid(prevState.grid);
  const stats = cloneStats(prevState.stats);
  const logs = [...prevState.logs];
  const visuals: VisualEvent[] = [];
  const sounds: SoundEventType[] = [];
  const dicePopups: DicePopupEvent[] = [];
  const contractRuntime = cloneContractRuntime(prevState.contractRuntime);

  const actor = units.find((u) => u.id === activeUnit.id);
  const captive = units.find((u) => u.id === captiveCheck.id);
  if (!actor || !captive || !contractRuntime) {
    return { state: prevState, visuals: [], sounds: [], dicePopups: [] };
  }

  actor.pa = Math.max(0, actor.pa - 1);
  captive.npcRescued = true;
  captive.untargetable = false;
  captive.name = 'Batedor Resgatado';
  captive.speed = 3;
  captive.maxPa = 0;
  captive.paRegen = 0;
  captive.pa = 0;
  captive.hasTakenFirstTurn = false;
  captive.freeMoveAvailable = true;
  captive.hasMovedThisTurn = false;
  captive.movedTilesThisTurn = 0;
  captive.moveTilesLeft = 0;
  captive.usedSprintThisTurn = false;

  contractRuntime.rescueAlarmTriggered = true;
  const reinfInterval = contractRuntime.reinforcementInterval ?? 2;
  if (contractRuntime.nextReinforcementRound === undefined) {
    contractRuntime.nextReinforcementRound = prevState.round + reinfInterval;
  } else {
    contractRuntime.nextReinforcementRound = Math.min(
      contractRuntime.nextReinforcementRound,
      prevState.round + reinfInterval,
    );
  }
  for (const u of units) {
    if (u.alive && u.team === 'red') {
      u.territorialEngaged = true;
    }
  }

  sounds.push('buff');
  visuals.push({
    id: nextId('vfx'),
    type: 'buff_ring',
    to: { x: captive.x, z: captive.z },
    color: '#34d399',
    style: 'buff',
  });
  visuals.push({
    id: nextId('vfx'),
    type: 'floating_text',
    to: { x: captive.x, z: captive.z },
    color: '#34d399',
    text: 'BATEDOR LIBERTADO! (1 PA)',
    subtext: '3 caselas/turno · Fim da fila',
  });
  logs.push({
    id: nextId('log'),
    timestamp: formatTimeNow(),
    round: prevState.round,
    actorId: actor.id,
    actorName: actor.name,
    actorTeam: actor.team,
    actorClass: actor.unitClass,
    category: 'system',
    title: `${actor.name} libertou o Batedor (1 PA)!`,
    summary: `O Batedor Resgatado entrou no fim da fila de iniciativa (3 caselas/turno; pode receber Aumentar Agilidade) e está alvejável! Escolte-o até a Zona Segura.`,
  });

  return finalizeState(prevState, grid, units, logs, stats, visuals, sounds, dicePopups, contractRuntime);
}

function buildEscortNpcUnit(
  idx: number,
  name: string,
  pos: GridCoord,
  rescued: boolean,
  options?: { untargetable?: boolean; speed?: number; maxPa?: number },
): CombatUnit {
  const maxPa = options?.maxPa ?? 0;
  return {
    id: nextId(`npc_escort_${idx}`),
    draftId: `npc_escort_${idx}`,
    name,
    team: 'blue',
    unitClass: 'combatant',
    profession: 'merchant',
    isMonster: false,
    isEscortNpc: true,
    npcRescued: rescued,
    npcEscaped: false,
    untargetable: Boolean(options?.untargetable),
    race: 'human',
    element: 'Neutro',
    loadout: {
      mainHand: 'apprentice_sword_1h',
      offHand: 'none',
      armor: 'apprentice_tunic',
      helmet: 'none',
      ring: 'none',
      amulet: 'none',
      armorElement: 'Neutro',
    },
    level: 1,
    skills: {},
    attributes: { FOR: 2, DEX: 2, AGI: 2, INT: 2, VIG: 4, SOR: 2 },
    x: pos.x,
    z: pos.z,
    facing: Math.PI / 2,
    hp: 46,
    maxHp: 46,
    pm: 0,
    maxPm: 0,
    def: 4,
    defm: 3,
    physicalRd: 3,
    physicalRdShred: 0,
    magicRd: 2,
    baseFlee: 9,
    accuracy: 4,
    atk: 8,
    matk: 4,
    speed: options?.speed ?? 2,
    initMod: 1,
    initiative: 1,
    initiativeRoll: 1,
    attackDcBonus: 0,
    weaponDamage: 0,
    magicGearDamage: 0,
    weaponRange: 1,
    isRangedWeapon: false,
    shieldRd: 0,
    hasDualWield: false,
    hasShield: false,
    hasFreeOffHand: true,
    isTwoHanded: false,
    spellPmDiscount: 0,
    healBonusPct: 0,
    miracleRangeBonus: 0,
    requiresReloadAfterShot: false,
    needsReload: false,
    alive: true,
    pa: maxPa,
    maxPa,
    paRegen: maxPa,
    hasTakenFirstTurn: maxPa === 0,
    moveTilesLeft: 0,
    freeMoveAvailable: maxPa > 0,
    hasMovedThisTurn: maxPa === 0,
    movedTilesThisTurn: 0,
    usedBasicAttackThisTurn: false,
    usedSkillThisTurn: false,
    usedMonsterSpecialSkillThisTurn: false,
    usedMonsterActionThisTurn: false,
    usedSprintThisTurn: false,
    usedConsumableThisTurn: false,
    potionsLeft: 0,
    cooldowns: {},
    status: createEmptyUnitStatus(),
  };
}

function buildReinforcementCombatUnit(
  pos: GridCoord,
  family: MonsterFamilyId,
  subclassId: MonsterSubclassId,
  label: string,
  spawnIndex: number,
  round: number,
): CombatUnit {
  const sub = MONSTER_SUBCLASSES[subclassId];
  const derivedBestiary = deriveBestiaryCanonicalStats(sub);
  const initRoll = rollDie(6);
  const hp = Math.max(20, Math.round(sub.maxHp));
  const resolvedDef = derivedBestiary.def;
  const resolvedDefm = derivedBestiary.defm;
  return {
    id: nextId('unit_red_reinf'),
    draftId: `reinf_${spawnIndex}_${round}`,
    name: label,
    team: 'red',
    unitClass: family,
    isMonster: true,
    monsterSubclass: subclassId,
    visualScale: 1,
    race: 'human',
    element: sub.element,
    creatureTags: sub.creatureTags ?? derivedBestiary.creatureTags,
    immuneElements: sub.immuneElements,
    absorbElements: sub.absorbElements,
    equippedArmorName: sub.equippedArmorName,
    loadout: { mainHand: 'apprentice_sword_1h', offHand: 'none', armor: 'apprentice_tunic', helmet: 'none', ring: 'none', amulet: 'none' },
    level: 1,
    skills: {},
    attributes: { ...sub.attributes, SOR: sub.attributes.SOR ?? derivedBestiary.sor },
    x: pos.x,
    z: pos.z,
    facing: -Math.PI / 2,
    hp,
    maxHp: hp,
    pm: sub.maxPm,
    maxPm: sub.maxPm,
    def: resolvedDef,
    defm: resolvedDefm,
    physicalRd: sub.isBoss ? Math.round(sub.physicalRd * BOSS_RD_MULTIPLIER) : derivedBestiary.rd,
    physicalRdShred: 0,
    magicRd: sub.isBoss ? Math.round(sub.magicRd * BOSS_RD_MULTIPLIER) : computeCanonicalRdFromDef(resolvedDefm),
    baseFlee: Math.max(
      0,
      (sub.isBoss ? sub.baseFlee : derivedBestiary.flee) +
        getArchetypeFleeTrait(getEnemyArchetypeIdForSpecies(subclassId, sub), Boolean(sub.isBoss)),
    ),
    accuracy: derivedBestiary.accuracy,
    atk: derivedBestiary.atk,
    matk: derivedBestiary.matk,
    speed: sub.isBoss ? sub.speed : derivedBestiary.speed,
    initMod: sub.initMod,
    initiative: sub.initMod + initRoll,
    initiativeRoll: initRoll,
    attackDcBonus: sub.attackDc - BASE_ATTACK_DC,
    weaponDamage: 0,
    damageScale: 1,
    magicGearDamage: 0,
    weaponRange: sub.isBoss ? sub.range : derivedBestiary.range,
    isRangedWeapon: sub.isRanged || derivedBestiary.range > 1,
    shieldRd: 0,
    hasDualWield: false,
    hasShield: false,
    hasFreeOffHand: false,
    isTwoHanded: false,
    spellPmDiscount: 0,
    healBonusPct: 0,
    miracleRangeBonus: 0,
    requiresReloadAfterShot: false,
    needsReload: false,
    canFly: sub.canFly,
    incorporeal: sub.incorporeal,
    ignoresDimLight: sub.ignoresDimLight,
    knockbackImmune: sub.knockbackImmune,
    metabolicImmune: sub.metabolicImmune,
    bleedImmune: sub.bleedImmune,
    viscousSlimeDebuff: sub.viscousSlimeDebuff,
    retaliationFireDamage: sub.retaliationFireDamage,
    deathFirePool: sub.deathFirePool,
    deathExplosionDamage: sub.deathExplosionDamage,
    deathExplosionElement: sub.deathExplosionElement,
    berserkerPassive: sub.berserkerPassive,
    bestiaryLevel: sub.bestiaryLevel,
    monsterRace: sub.monsterRace,
    aiProfile: 'aggressive',
    territorialEngaged: true,
    alive: true,
    pa: 2,
    maxPa: 2,
    paRegen: 2,
    hasTakenFirstTurn: false,
    moveTilesLeft: 0,
    freeMoveAvailable: sub.speed > 0,
    hasMovedThisTurn: false,
    movedTilesThisTurn: 0,
    usedBasicAttackThisTurn: false,
    usedSkillThisTurn: false,
    usedMonsterSpecialSkillThisTurn: false,
    usedMonsterActionThisTurn: false,
    usedSprintThisTurn: false,
    usedConsumableThisTurn: false,
    potionsLeft: 0,
    cooldowns: {},
    status: createEmptyUnitStatus(),
  };
}

export function spawnContractReinforcementWave(
  grid: TileData[][],
  units: CombatUnit[],
  round: number,
  spawnCountStart: number,
  contractRuntime: CombatContractRuntime,
  maxNewUnits: number,
): CombatUnit[] {
  if (maxNewUnits <= 0) return [];
  const { width: mapW, height: mapH } = getGridDimensions(grid);
  const occupied = new Set(units.filter((u) => u.alive).map((u) => `${u.x},${u.z}`));
  const splitVertical = mapH > mapW;
  const edgeCandidates: GridCoord[] = [];
  for (let z = 0; z < mapH; z++) {
    for (let x = 0; x < mapW; x++) {
      const onRedEdge = splitVertical
        ? z >= mapH - 2 || x === 0 || x === mapW - 1
        : x >= mapW - 2 || z === 0 || z === mapH - 1;
      if (onRedEdge) {
        if (isPassableObstacle(grid[z][x].obstacle, false) && !occupied.has(`${x},${z}`)) {
          edgeCandidates.push({ x, z });
        }
      }
    }
  }
  if (edgeCandidates.length === 0) return [];
  edgeCandidates.sort((a, b) => (splitVertical ? b.z - a.z : b.x - a.x));

  const customPool = contractRuntime.reinforcementPool;
  let waveSpecs: Array<{ family: MonsterFamilyId; subclass: MonsterSubclassId; label: string }> = [];

  if (
    customPool &&
    customPool.length > 0 &&
    contractRuntime.reinforcementBudgetMin !== undefined
  ) {
    const minB = contractRuntime.reinforcementBudgetMin;
    const maxB = contractRuntime.reinforcementBudgetMax ?? minB;
    const seed =
      (round * 7919 + spawnCountStart * 104729 + Math.floor(Math.random() * 9973)) >>> 0;
    const waveUnitCap = Math.max(1, contractRuntime.reinforcementMaxPerWave ?? 3);
    const generated = generateContractWaveEntries(
      customPool,
      minB,
      maxB,
      seed,
      Math.min(maxNewUnits, waveUnitCap),
    );
    waveSpecs = generated.map((g) => ({
      family: g.family,
      subclass: g.subclass,
      label: g.label,
    }));
  } else {
    const fallbackPool: Array<{ family: MonsterFamilyId; subclass: MonsterSubclassId; label: string }> =
      customPool && customPool.length > 0
        ? customPool.map((p) => ({
            family: p.family,
            subclass: p.subclass,
            label: p.label,
          }))
        : [
            { family: 'esgotos_catacumbas', subclass: 'besouro_ladrao', label: 'Besouro Reforço' },
            { family: 'campos_prontera', subclass: 'zangao', label: 'Zangão Reforço' },
            { family: 'esgotos_catacumbas', subclass: 'esqueleto_bestiario', label: 'Esqueleto Patrulheiro' },
          ];
    const pick = fallbackPool[(spawnCountStart + round) % fallbackPool.length];
    waveSpecs = [pick];
  }

  const spawned: CombatUnit[] = [];
  for (let i = 0; i < waveSpecs.length && edgeCandidates.length > 0; i++) {
    const pickIdx = Math.floor(Math.random() * Math.min(6, edgeCandidates.length));
    const [pos] = edgeCandidates.splice(pickIdx, 1);
    const spec = waveSpecs[i];
    const unitNum = spawnCountStart + i;
    const spawnedUnit = buildReinforcementCombatUnit(
      pos,
      spec.family,
      spec.subclass,
      `${spec.label} #${unitNum}`,
      unitNum,
      round,
    );
    if (contractRuntime.kind === 'extraction') {
      spawnedUnit.aiProfile = 'aggressive';
      spawnedUnit.territorialEngaged = true;
    }
    spawned.push(spawnedUnit);
  }
  return spawned;
}

/**
 * Gera uma onda de reforços para salas de objetivo Resistência (Seção 5.2 / 5.3)
 * usando o bioma da sala para escolher monstros coerentes sem estourar o limite de campo.
 */
export function spawnObjectiveReinforcementWave(
  grid: TileData[][],
  units: CombatUnit[],
  round: number,
  spawnCountStart: number,
  biome: ArenaBiome,
  maxNewUnits: number,
): CombatUnit[] {
  const poolByBiome: Array<{ family: MonsterFamilyId; subclass: MonsterSubclassId; label: string; budget: number; maxPerWave: number }> =
    biome === 'prontera_sewers' || biome === 'cavern' || biome === 'payon_temple'
      ? [
          { family: 'esgotos_catacumbas', subclass: 'zumbi', label: 'Zumbi da Onda', budget: 2, maxPerWave: 2 },
          { family: 'esgotos_catacumbas', subclass: 'esqueleto_bestiario', label: 'Esqueleto da Onda', budget: 2, maxPerWave: 2 },
          { family: 'esgotos_catacumbas', subclass: 'familiar', label: 'Familiar da Onda', budget: 2, maxPerWave: 2 },
          { family: 'esgotos_catacumbas', subclass: 'munak', label: 'Munak da Onda', budget: 4, maxPerWave: 1 },
        ]
      : biome === 'prontera_woods' || biome === 'payon_clearing' || biome === 'forest'
        ? [
            { family: 'floresta_pantano', subclass: 'esporo', label: 'Esporo da Onda', budget: 1, maxPerWave: 2 },
            { family: 'floresta_pantano', subclass: 'zangao', label: 'Zangão da Onda', budget: 1, maxPerWave: 2 },
            { family: 'floresta_pantano', subclass: 'salgueiro', label: 'Salgueiro da Onda', budget: 2, maxPerWave: 1 },
            { family: 'floresta_pantano', subclass: 'lobo_bestiario', label: 'Lobo da Onda', budget: 2, maxPerWave: 1 },
          ]
        : [
            { family: 'campos_prontera', subclass: 'poring', label: 'Poring da Onda', budget: 1, maxPerWave: 2 },
            { family: 'campos_prontera', subclass: 'lunatico', label: 'Lunático da Onda', budget: 1, maxPerWave: 2 },
            { family: 'campos_prontera', subclass: 'chonchon', label: 'Chonchon da Onda', budget: 2, maxPerWave: 1 },
          ];
  const syntheticContract: CombatContractRuntime = {
    contractId: 'objective_endurance_wave',
    kind: 'defense',
    title: 'Onda de Resistência',
    objectiveText: '',
    safeZoneTiles: [],
    canRetreat: false,
    reinforcementBudgetMin: 3,
    reinforcementBudgetMax: 5,
    reinforcementMaxPerWave: Math.min(2, maxNewUnits),
    reinforcementPool: poolByBiome,
  };
  return spawnContractReinforcementWave(
    grid,
    units,
    round,
    spawnCountStart,
    syntheticContract,
    Math.min(2, maxNewUnits),
  );
}

export function sumDice(rolls: number[]): number {
  return rolls.reduce((a, b) => a + b, 0);
}

export interface ActionResolution {
  state: GameState;
  visuals: VisualEvent[];
  sounds: SoundEventType[];
  dicePopups: DicePopupEvent[];
  movePath?: GridCoord[];
  movedUnitId?: string;
}

export function createInitialStats(units: CombatUnit[] = []): MatchStats {
  const unitSummaries: Record<string, UnitCombatSummary> = {};
  for (const u of units) {
    unitSummaries[u.id] = {
      unitId: u.id,
      draftId: u.draftId,
      name: u.name,
      team: u.team,
      profession: u.profession,
      race: u.race,
      unitClass: u.unitClass,
      monsterSubclass: u.monsterSubclass,
      damageDealt: 0,
      hpLost: 0,
      healingDone: 0,
      healingReceived: 0,
      physicalMitigated: 0,
      magicMitigated: 0,
      pmSpent: 0,
      kills: 0,
      dodges: 0,
      buffsApplied: 0,
      debuffsApplied: 0,
      alive: u.alive,
    };
  }
  return {
    rounds: 1,
    blueDamageDealt: 0,
    redDamageDealt: 0,
    blueHealingDone: 0,
    redHealingDone: 0,
    synergiesTriggered: 0,
    barrelsDetonated: 0,
    critsLanded: 0,
    pitHazardsTriggered: 0,
    blueDeaths: 0,
    bossTurnsOnThrone: 0,
    goldSpentInCombat: 0,
    unitSummaries,
  };
}

function cloneStats(stats: MatchStats): MatchStats {
  const unitSummaries = stats.unitSummaries
    ? Object.fromEntries(
        Object.entries(stats.unitSummaries).map(([k, v]) => [k, { ...v }]),
      )
    : {};
  return { ...stats, unitSummaries };
}

function ensureUnitSummary(stats: MatchStats, unit: CombatUnit): UnitCombatSummary {
  if (!stats.unitSummaries) stats.unitSummaries = {};
  let entry = stats.unitSummaries[unit.id];
  if (!entry) {
    entry = {
      unitId: unit.id,
      draftId: unit.draftId,
      name: unit.name,
      team: unit.team,
      profession: unit.profession,
      race: unit.race,
      unitClass: unit.unitClass,
      monsterSubclass: unit.monsterSubclass,
      damageDealt: 0,
      hpLost: 0,
      healingDone: 0,
      healingReceived: 0,
      physicalMitigated: 0,
      magicMitigated: 0,
      pmSpent: 0,
      kills: 0,
      dodges: 0,
      buffsApplied: 0,
      debuffsApplied: 0,
      alive: unit.alive,
    };
    stats.unitSummaries[unit.id] = entry;
  }
  entry.alive = unit.alive;
  return entry;
}

function recordDamageSummary(
  stats: MatchStats,
  attacker: CombatUnit | null,
  victim: CombatUnit,
  damageDealtAmount: number,
  hpLostAmount: number,
  mitigatedAmount: number,
  kind: 'physical' | 'magic',
  wasAliveBefore: boolean,
): void {
  const victimSum = ensureUnitSummary(stats, victim);
  victimSum.hpLost += Math.max(0, hpLostAmount);
  if (kind === 'physical') {
    victimSum.physicalMitigated += Math.max(0, mitigatedAmount);
  } else {
    victimSum.magicMitigated += Math.max(0, mitigatedAmount);
  }
  victimSum.alive = victim.alive;

  if (attacker) {
    const atkSum = ensureUnitSummary(stats, attacker);
    atkSum.damageDealt += Math.max(0, damageDealtAmount);
    if (wasAliveBefore && !victim.alive && victim.id !== attacker.id) {
      atkSum.kills += 1;
    }
    atkSum.alive = attacker.alive;
  }
}

function recordHealSummary(
  stats: MatchStats,
  healer: CombatUnit | null,
  target: CombatUnit,
  actualHealed: number,
): void {
  if (actualHealed <= 0) return;
  const targetSum = ensureUnitSummary(stats, target);
  targetSum.healingReceived += actualHealed;
  if (healer) {
    const healerSum = ensureUnitSummary(stats, healer);
    healerSum.healingDone += actualHealed;
  }
}

function recordBuffSummary(
  stats: MatchStats,
  caster: CombatUnit | null,
  count = 1,
): void {
  if (!caster || count <= 0) return;
  const casterSum = ensureUnitSummary(stats, caster);
  casterSum.buffsApplied = (casterSum.buffsApplied ?? 0) + count;
}

function recordDebuffSummary(
  stats: MatchStats,
  caster: CombatUnit | null,
  count = 1,
): void {
  if (!caster || count <= 0) return;
  const casterSum = ensureUnitSummary(stats, caster);
  casterSum.debuffsApplied = (casterSum.debuffsApplied ?? 0) + count;
}

function createEmptyUnitStatus(): UnitStatus {
  return {
    markedByUnitId: null,
    markedTurns: 0,
    blessedTurns: 0,
    blessedMagicRd: 0,
    bulwarkTurns: 0,
    unyieldingTurns: 0,
    dodgingTurns: 0,
    dodgeFleeAmount: 0,
    camouflagedTurns: 0,
    empowered: false,
    guardStanceTurns: 0,
    shieldBlockActive: false,
    fortressTurns: 0,
    riposteTurns: 0,
    furiousBonusDamage: 0,
    agileRetreatTurns: 0,
    disarmedTurns: 0,
    disarmDcAmount: 0,
    tauntedByUnitId: null,
    tauntTurns: 0,
    shieldStrippedTurns: 0,
    statDebuffTurns: 0,
    statDebuffAmount: 0,
    viscousTurns: 0,
    bleedTurns: 0,
    bleedDamage: 0,
    poisonTurns: 0,
    poisonDamage: 0,
    burnTurns: 0,
    burnDamage: 0,
    stunnedTurns: 0,
    paralyzedTurns: 0,
    petrifiedTurns: 0,
    blindTurns: 0,
    rootedTurns: 0,
    slowedTurns: 0,
    fearedTurns: 0,
    prone: false,
    hiddenTurns: 0,
    vigorTurns: 0,
    vigorRdBonus: 0,
    magicShieldTurns: 0,
    magicShieldRdBonus: 0,
    wardBarrierTurns: 0,
    meleeReflectTurns: 0,
    meleeReflectPct: 0,
    blockRdTurns: 0,
    blockRdBonus: 0,
    blockPhysicalOnly: false,
    assumptioTurns: 0,
    assumptioReductionPct: 0,
    concentrateTurns: 0,
    concentrateBonus: 0,
    blessingTurns: 0,
    blessingBonus: 0,
    blessingDebuffTurns: 0,
    blessingDebuffDc: 0,
    blessingDebuffRd: 0,
    agiUpTurns: 0,
    agiUpBonus: 0,
    agiDownTurns: 0,
    agiDownMove: 0,
    agiDownFlee: 0,
    warcryTurns: 0,
    warcryForBonus: 0,
    warcryDmgBonus: 0,
    coinFlipTurns: 0,
    coinFlipFlee: 0,
    coinFlipDmg: 0,
    gunslingerPanicTurns: 0,
    gunslingerPanicFlee: 0,
    gunslingerPanicMove: 0,
    provokedRdPenalty: 0,
    sandBlindTurns: 0,
    sandDcPenalty: 0,
    assistedFleeTurns: 0,
    assistedFleeBonus: 0,
    assistedDcBonus: 0,
    tempImbueElement: undefined,
    tempImbueTurns: 0,
    tempImbueBonusDmg: 0,
    preparedReaction: false,
    zeroFleeTurns: 0,
    cocoonTurns: 0,
    cocoonRdBonus: 0,
    blindDcPenalty: 0,
    magicSenseBonusMove: 0,
    rotTurns: 0,
    corrodedRdTurns: 0,
    corrodedRdAmount: 0,
    evasionDebuffTurns: 0,
    evasionDebuffAmount: 0,
    silencedTurns: 0,
    asleepTurns: 0,
    stealthAmbushTurns: 0,
    stealthAmbushDcBonus: 0,
    stealthAmbushDmgPct: 0,
  };
}

function applyRotHealingModifier(target: CombatUnit, rawHeal: number): number {
  if (rawHeal <= 0) return 0;
  return (target.status.rotTurns ?? 0) > 0 ? Math.max(1, Math.floor(rawHeal * 0.5)) : rawHeal;
}

function countUnitEpicTrigger(unit: CombatUnit, trigger: EpicTriggerBonus): number {
  if (unit.isMonster) return 0;
  let count = 0;
  const l = unit.loadout;
  if (l.armorRarity === 'epic' && l.armorEpicTrigger === trigger) count += 1;
  if (l.mainHand !== 'unarmed_fists' && l.mainHandRarity === 'epic' && l.mainHandEpicTrigger === trigger) count += 1;
  if (!unit.isTwoHanded && l.offHand !== 'none' && l.offHandRarity === 'epic' && l.offHandEpicTrigger === trigger) count += 1;
  if (l.ring !== 'none' && l.ringRarity === 'epic' && l.ringEpicTrigger === trigger) count += 1;
  if (l.amulet !== 'none' && l.amuletRarity === 'epic' && l.amuletEpicTrigger === trigger) count += 1;
  return count;
}

export function getActiveTaunter(
  state: Pick<GameState, 'units'>,
  unit: CombatUnit,
): CombatUnit | null {
  if (unit.status.tauntTurns <= 0 || !unit.status.tauntedByUnitId) return null;
  const taunter = state.units.find(
    (u) =>
      u.id === unit.status.tauntedByUnitId &&
      u.alive &&
      u.team !== unit.team &&
      u.status.hiddenTurns === 0,
  );
  return taunter ?? null;
}

export function getUnitBasicAttackSkill(unit: CombatUnit): SkillDefinition | undefined {
  if (!unit.isMonster) {
    return getUnitSkillById(unit, 'basic_attack');
  }
  const skills = getUnitSkillsForCombatUnit(unit);
  return (
    skills.find(
      (s) =>
        s.paCost === 1 &&
        Boolean(s.damageKind) &&
        (s.targetType === 'enemy' || s.targetType === 'enemy_or_barrel'),
    ) ?? skills.find((s) => Boolean(s.damageKind))
  );
}

export function filterReachableTilesForTaunt(
  state: Pick<GameState, 'units' | 'grid' | 'mapSize'>,
  unit: CombatUnit,
  reachable: Map<string, ReachableTileNode>,
): Map<string, ReachableTileNode> {
  const taunter = getActiveTaunter(state, unit);
  if (!taunter || reachable.size === 0) return reachable;

  const curDist = unitGridDistance(unit, taunter);
  const atkRange = Math.max(1, unit.weaponRange);
  const curPair = getClosestFootprintTilePair(unit, taunter);
  const curHasLoS =
    atkRange <= 1 ||
    evaluateLineOfSightAndCover(
      state.grid,
      state.mapSize,
      state.units,
      curPair.from.x,
      curPair.from.z,
      curPair.to.x,
      curPair.to.z,
    ).hasLoS;

  let minReachDist = Infinity;
  const entries: Array<{ key: string; node: ReachableTileNode; x: number; z: number; dist: number }> = [];
  for (const [key, node] of reachable.entries()) {
    const [x, z] = key.split(',').map(Number);
    const dist = unitGridDistance({ x, z, footprintSize: unit.footprintSize }, taunter);
    if (dist < minReachDist) minReachDist = dist;
    entries.push({ key, node, x, z, dist });
  }

  const filtered = new Map<string, ReachableTileNode>();

  if (curDist > atkRange) {
    // Must strictly advance closer to the taunter (if blocked by obstacle, pick closest reachable tiles)
    for (const e of entries) {
      if (minReachDist < curDist ? e.dist < curDist : e.dist <= minReachDist) {
        filtered.set(e.key, e.node);
      }
    }
    return filtered;
  }

  // Already within attack range: cannot retreat away from taunter.
  // If ranged without LoS, allow tiles within attack range that gain LoS or move closer.
  for (const e of entries) {
    if (e.dist <= atkRange && e.dist <= curDist) {
      filtered.set(e.key, e.node);
    } else if (!curHasLoS && e.dist <= atkRange) {
      const tileLos = evaluateLineOfSightAndCover(
        state.grid,
        state.mapSize,
        state.units,
        e.x,
        e.z,
        taunter.x,
        taunter.z,
      ).hasLoS;
      if (tileLos) {
        filtered.set(e.key, e.node);
      }
    }
  }
  return filtered;
}

function unitHasAnyNegativeStatus(unit: CombatUnit): boolean {
  const s = unit.status;
  return (
    s.bleedTurns > 0 ||
    s.poisonTurns > 0 ||
    s.burnTurns > 0 ||
    s.stunnedTurns > 0 ||
    s.paralyzedTurns > 0 ||
    s.petrifiedTurns > 0 ||
    s.blindTurns > 0 ||
    s.sandBlindTurns > 0 ||
    s.rootedTurns > 0 ||
    s.slowedTurns > 0 ||
    s.fearedTurns > 0 ||
    s.prone ||
    s.disarmedTurns > 0 ||
    s.statDebuffTurns > 0 ||
    s.viscousTurns > 0 ||
    s.agiDownTurns > 0 ||
    s.blessingDebuffTurns > 0 ||
    (s.rotTurns ?? 0) > 0 ||
    (s.corrodedRdTurns ?? 0) > 0 ||
    (s.evasionDebuffTurns ?? 0) > 0 ||
    (s.silencedTurns ?? 0) > 0 ||
    (s.asleepTurns ?? 0) > 0
  );
}

function getEffectiveAttr(unit: CombatUnit, key: AttributeKey): number {
  let val = unit.attributes[key];
  if ((key === 'FOR' || key === 'DEX') && unit.status.statDebuffTurns > 0) {
    val -= unit.status.statDebuffAmount || 2;
  }
  if ((key === 'AGI' || key === 'DEX') && unit.status.concentrateTurns > 0) {
    val += unit.status.concentrateBonus;
  }
  if ((key === 'FOR' || key === 'DEX' || key === 'INT') && unit.status.blessingTurns > 0) {
    val += unit.status.blessingBonus;
  }
  if (key === 'FOR' && unit.status.warcryTurns > 0) {
    val += unit.status.warcryForBonus;
  }
  if (key === 'AGI' && (unit.cargoCarriedCount ?? 0) > 0) {
    val -= 1;
  }
  return Math.max(0, val);
}

export function getUnitEffectivePaEconomy(unit: CombatUnit): { maxPa: number; paRegen: number } {
  if (unit.isMonster) {
    return { maxPa: 2, paRegen: 2 };
  }
  const effFor = getEffectiveAttr(unit, 'FOR');
  const effAgi =
    getEffectiveAttr(unit, 'AGI') +
    (unit.status.agiUpTurns > 0 ? unit.status.agiUpBonus : 0);
  return {
    maxPa: computeHeroMaxPa(effFor),
    paRegen: computeHeroPaRegen(effAgi),
  };
}

export function getEffectiveSkillCooldown(unit: CombatUnit, skill: SkillDefinition): number {
  if (skill.cooldown <= 0) return 0;
  if (unit.isMonster || skill.category !== 'class_skill') {
    return skill.cooldown;
  }
  const effDex = getEffectiveAttr(unit, 'DEX');
  return applyDexCooldownReduction(skill.cooldown, effDex);
}

export function getActiveUnit(state: GameState): CombatUnit | undefined {
  if (state.phase !== 'combat' || state.initiativeOrder.length === 0) return undefined;
  const activeId = state.initiativeOrder[state.activeTurnIndex];
  return state.units.find((u) => u.id === activeId && u.alive);
}

export function getEffectiveSpeed(unit: CombatUnit): number {
  if (
    unit.speed <= 0 ||
    unit.status.hiddenTurns > 0 ||
    unit.status.rootedTurns > 0 ||
    unit.status.paralyzedTurns > 0 ||
    unit.status.petrifiedTurns > 0 ||
    (unit.status.cocoonTurns ?? 0) > 0
  ) {
    return 0;
  }
  let rawSpeed = unit.speed;
  if (unit.status.agiUpTurns > 0) rawSpeed += unit.status.agiUpBonus;
  if (unit.status.gunslingerPanicTurns > 0) rawSpeed += unit.status.gunslingerPanicMove;
  if (unit.status.agiDownTurns > 0) rawSpeed -= unit.status.agiDownMove;
  if (unit.status.slowedTurns > 0) rawSpeed -= 1;
  if ((unit.overloadMovePenalty ?? 0) > 0) rawSpeed -= unit.overloadMovePenalty ?? 0;
  return Math.max(1, rawSpeed);
}

export function getAvailableMoveTiles(unit: CombatUnit): number {
  if (
    unit.speed <= 0 ||
    unit.status.hiddenTurns > 0 ||
    unit.status.rootedTurns > 0 ||
    unit.status.paralyzedTurns > 0 ||
    unit.status.petrifiedTurns > 0 ||
    (unit.status.cocoonTurns ?? 0) > 0
  ) {
    return 0;
  }
  const freeTiles = unit.freeMoveAvailable ? getEffectiveSpeed(unit) : 0;
  return freeTiles + unit.moveTilesLeft;
}

export function getEffectiveSkillPmCost(
  attacker: CombatUnit,
  skill: SkillDefinition,
  inRunMode = false,
): number {
  if (skill.id === 'merchant_mammonite') {
    return inRunMode ? 0 : (skill.arenaPmCostOverride ?? 2);
  }
  const basePm = skill.pmCost;
  if (basePm <= 0) return 0;
  if (!attacker.isMonster && skill.category === 'class_skill') {
    const isSupportSkill =
      Boolean(skill.healBase) ||
      skill.targetType === 'ally' ||
      skill.targetType === 'self_or_ally' ||
      skill.targetType === 'self' ||
      skill.targetType === 'area_3x3_ally' ||
      skill.targetType === 'tile_barrier';
    const supportDiscount = isSupportSkill ? (attacker.supportPmDiscount ?? 0) : 0;
    const magicDiscount =
      attacker.profession === 'mage' || skill.damageKind === 'magic'
        ? (attacker.spellPmDiscount ?? 0)
        : 0;
    const epicDiscount = countUnitEpicTrigger(attacker, 'pm_discount_1');
    const totalDiscount = Math.max(supportDiscount, magicDiscount, epicDiscount);
    if (totalDiscount > 0) {
      return Math.max(1, basePm - totalDiscount);
    }
  }
  return basePm;
}

export function isRangedBlockedBySacredBarrier(
  grid: TileData[][],
  mapSize: MapSize,
  fromX: number,
  fromZ: number,
  toX: number,
  toZ: number,
): boolean {
  const { width: mapWidth, height: mapHeight } = getGridDimensions(grid);
  const dist = gridDistance({ x: fromX, z: fromZ }, { x: toX, z: toZ });
  if (dist <= 1) return false;
  // Check target tile first
  if ((grid[toZ]?.[toX]?.sacredBarrierTurns ?? 0) > 0) return true;
  // Check sampled line between attacker and target
  const steps = Math.max(Math.abs(toX - fromX), Math.abs(toZ - fromZ)) * 4;
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const gx = Math.round(fromX + (toX - fromX) * t);
    const gz = Math.round(fromZ + (toZ - fromZ) * t);
    if (gx < 0 || gx >= mapWidth || gz < 0 || gz >= mapHeight) continue;
    if (gx === fromX && gz === fromZ) continue;
    if ((grid[gz]?.[gx]?.sacredBarrierTurns ?? 0) > 0) return true;
  }
  return false;
}

export function isUnitProtectedByMagicNullifyZone(
  grid: TileData[][],
  unit: Pick<CombatUnit, 'x' | 'z' | 'footprintSize'>,
): boolean {
  return getUnitOccupiedTiles(unit).some(
    (t) => (grid[t.z]?.[t.x]?.magicNullifyZoneTurns ?? 0) > 0,
  );
}

const ACOLYTE_MIRACLE_IDS = new Set([
  'acolyte_heal',
  'acolyte_blessing',
  'acolyte_increase_agi',
  'acolyte_decrease_agi',
  'acolyte_pneuma',
  'acolyte_holy_light',
]);

export function getEffectiveSkillRange(
  attacker: CombatUnit,
  skill: SkillDefinition,
): number {
  let range = skill.useWeaponRange ? attacker.weaponRange : skill.range;
  const miracleBonus = attacker.miracleRangeBonus ?? 0;
  if (!attacker.isMonster && miracleBonus > 0 && ACOLYTE_MIRACLE_IDS.has(skill.id)) {
    range += miracleBonus;
  }
  return range;
}

export function getEffectiveSkillElement(
  attacker: CombatUnit,
  skill: SkillDefinition,
  chosenElement?: ElementType,
): ElementType {
  if (skill.requiresElementChoice && chosenElement) {
    return chosenElement;
  }
  if (skill.requiresElementChoice && !chosenElement) {
    return skill.requiresElementChoice[0];
  }
  if (
    !attacker.isMonster &&
    skill.damageKind === 'physical' &&
    (!skill.element || skill.element === 'Neutro')
  ) {
    const mainDef = MAIN_HAND_WEAPONS[attacker.loadout.mainHand];
    if (mainDef?.innateElement && mainDef.cannotImbue) {
      return mainDef.innateElement;
    }
    if (attacker.status.tempImbueTurns > 0 && attacker.status.tempImbueElement) {
      return attacker.status.tempImbueElement;
    }
    if (mainDef?.innateElement) {
      return mainDef.innateElement;
    }
    if (attacker.loadout.imbuedElement) {
      return attacker.loadout.imbuedElement;
    }
  }
  return skill.element ?? 'Neutro';
}

export function computeDodgeDamageMultiplier(
  dodgeMargin: number,
  autoFailReason?: string,
  isCrit?: boolean,
): { mult: number; tierLabel: string } {
  if (autoFailReason) {
    return { mult: 1.3, tierLabel: 'Em Cheio (130%)' };
  }
  const clampedMargin = Math.max(1, dodgeMargin);
  const rawMult = 0.6 + Math.min(7, clampedMargin - 1) * 0.1;
  const finalMult = isCrit && rawMult < 1.0 ? 1.0 : Number(rawMult.toFixed(2));
  const pct = Math.round(finalMult * 100);
  const tierLabel =
    finalMult <= 0.7
      ? `Raspão (${pct}%)`
      : finalMult >= 1.1
        ? `Em Cheio (${pct}%)`
        : `Acerto (${pct}%)`;
  return { mult: finalMult, tierLabel };
}

export const GLOBAL_DAMAGE_MULTIPLIER = 0.64;
export const ENEMY_DAMAGE_MULTIPLIER = 1.2;
export const BOSS_RD_MULTIPLIER = 1.2;

export function applyRdWithMinimumFloor(
  afterElem: number,
  effectiveRd: number,
): { finalDamage: number; mitigated: number; minFloorApplied: boolean } {
  if (afterElem <= 0) {
    return { finalDamage: 0, mitigated: 0, minFloorApplied: false };
  }
  const scaledIncoming = Math.max(1, Math.round(afterElem * GLOBAL_DAMAGE_MULTIPLIER));
  const floorDmg = Math.max(1, Math.ceil(afterElem * 0.2));
  const net = afterElem - effectiveRd;
  const baseFinal = Math.max(floorDmg, net);
  const finalDamage = Math.max(1, Math.round(baseFinal * GLOBAL_DAMAGE_MULTIPLIER));
  const mitigated = Math.max(0, scaledIncoming - finalDamage);
  return {
    finalDamage,
    mitigated,
    minFloorApplied: net < floorDmg,
  };
}

export function getAuraPhysicalRdBonus(
  unit: CombatUnit,
  units: CombatUnit[],
): { total: number; reasons: string[] } {
  let bonus = 0;
  const reasons: string[] = [];
  const stripped = unit.status.shieldStrippedTurns > 0;

  if (!stripped) {
    if (unit.status.fortressTurns > 0) {
      bonus += 16;
      reasons.push('Fortaleza (+16 RD Fís)');
    }
    if (unit.status.vigorTurns > 0 && unit.status.vigorRdBonus > 0) {
      bonus += unit.status.vigorRdBonus;
      reasons.push(`Vigor (+${unit.status.vigorRdBonus} RD Fís)`);
    }
    if (unit.status.magicShieldTurns > 0 && unit.status.magicShieldRdBonus > 0) {
      bonus += unit.status.magicShieldRdBonus;
      reasons.push(`Escudo Mágico (+${unit.status.magicShieldRdBonus} RD)`);
    }
    if ((unit.status.wardBarrierTurns ?? 0) > 0) {
      bonus += 3;
      reasons.push('Barreira (+3 RD Fís)');
    }
    if ((unit.status.blockRdTurns ?? 0) > 0 && (unit.status.blockRdBonus ?? 0) > 0) {
      bonus += unit.status.blockRdBonus!;
      reasons.push(
        unit.status.blockPhysicalOnly
          ? `Bloqueio (+${unit.status.blockRdBonus} RD Fís)`
          : `Bloqueio (+${unit.status.blockRdBonus} RD)`,
      );
    }
    if (unit.status.guardStanceTurns > 0) {
      bonus += 4;
      reasons.push('Postura Guardiã (+4 RD Fís)');
    }
    if (unit.status.shieldBlockActive) {
      bonus += 6;
      reasons.push('Bloqueio (+6 RD Fís)');
    }
    if (unit.status.bulwarkTurns > 0) {
      bonus += 4;
      reasons.push('Guarda de Escudo (+4 RD Fís)');
    } else {
      const ally = units.find(
        (u) =>
          u.alive &&
          u.id !== unit.id &&
          u.team === unit.team &&
          u.status.bulwarkTurns > 0 &&
          u.status.shieldStrippedTurns === 0 &&
          gridDistance(unit, u) <= 1,
      );
      if (ally) {
        bonus += 4;
        reasons.push(`Falange de ${ally.name} (+4 RD Fís)`);
      }
    }

    if (unit.status.unyieldingTurns > 0) {
      bonus += 8;
      reasons.push('Postura Inabalável (+8 RD Fís)');
    } else {
      const guardAlly = units.find(
        (u) =>
          u.alive &&
          u.id !== unit.id &&
          u.team === unit.team &&
          u.status.unyieldingTurns > 0 &&
          gridDistance(unit, u) <= 1,
      );
      if (guardAlly) {
        bonus += 8;
        reasons.push(`Postura de ${guardAlly.name} (+8 RD Fís)`);
      }
    }
  } else if (unit.hasShield) {
    reasons.push('Quebra-Escudo ativo (sem bônus de escudo/postura)');
  }

  if ((unit.status.cocoonTurns ?? 0) > 0 && (unit.status.cocoonRdBonus ?? 0) > 0) {
    bonus += unit.status.cocoonRdBonus!;
    reasons.push(`Casulo Protetor (+${unit.status.cocoonRdBonus} RD Fís)`);
  }
  if (unit.status.provokedRdPenalty > 0 && unit.status.tauntTurns > 0) {
    bonus -= unit.status.provokedRdPenalty;
    reasons.push(`Provocado (-${unit.status.provokedRdPenalty} RD Fís)`);
  }
  if (unit.status.blessingDebuffTurns > 0 && unit.status.blessingDebuffRd > 0) {
    bonus -= unit.status.blessingDebuffRd;
    reasons.push(`Bênção Sagrada (-${unit.status.blessingDebuffRd} RD)`);
  }
  if (unit.physicalRdShred > 0) {
    bonus -= unit.physicalRdShred;
    reasons.push(`Armadura Rompida (-${unit.physicalRdShred} RD Fís)`);
  }
  if ((unit.status.corrodedRdTurns ?? 0) > 0 && (unit.status.corrodedRdAmount ?? 0) > 0) {
    bonus -= unit.status.corrodedRdAmount!;
    reasons.push(`Geleia Corrosiva (-${unit.status.corrodedRdAmount} RD Fís)`);
  }

  return { total: bonus, reasons };
}

export function getEngagingTank(
  target: CombatUnit,
  attackerTeam: Team,
  units: CombatUnit[],
  excludeAttackerId?: string,
): CombatUnit | undefined {
  return units.find(
    (u) =>
      u.alive &&
      u.team === attackerTeam &&
      u.id !== excludeAttackerId &&
      (u.hasShield || u.profession === 'swordsman' || u.monsterSubclass === 'orc_guardiao') &&
      gridDistance(u, target) <= 1,
  );
}

export function hasNearbyBulwarkAlly(
  unit: CombatUnit,
  units: CombatUnit[],
  maxDist = 3,
): CombatUnit | undefined {
  return units.find(
    (u) =>
      u.alive &&
      u.team === unit.team &&
      (u.hasShield || u.profession === 'swordsman') &&
      (u.status.bulwarkTurns > 0 || u.status.fortressTurns > 0 || u.status.vigorTurns > 0) &&
      gridDistance(u, unit) <= maxDist,
  );
}

interface RandomArchetypeSpec {
  classId: UnitClassId;
  profession?: ProfessionId;
  subclass?: MonsterSubclassId;
}

const FRONTLINE_MONSTER_POOL: RandomArchetypeSpec[] = [
  { classId: 'campos_prontera', subclass: 'poring' },
  { classId: 'campos_prontera', subclass: 'fabre' },
  { classId: 'campos_prontera', subclass: 'rocker' },
  { classId: 'campos_prontera', subclass: 'poporing' },
  { classId: 'esgotos_catacumbas', subclass: 'besouro_ladrao' },
  { classId: 'esgotos_catacumbas', subclass: 'besouro_ladrao_femea' },
  { classId: 'esgotos_catacumbas', subclass: 'esqueleto_bestiario' },
  { classId: 'esgotos_catacumbas', subclass: 'zumbi' },
  { classId: 'floresta_pantano', subclass: 'esporo' },
  { classId: 'floresta_pantano', subclass: 'besouro_chifre' },
  { classId: 'floresta_pantano', subclass: 'esporo_venenoso' },
  { classId: 'deserto_savana', subclass: 'picky' },
  { classId: 'deserto_savana', subclass: 'filhote_lobo_deserto' },
  { classId: 'deserto_savana', subclass: 'andre' },
  { classId: 'deserto_savana', subclass: 'muka' },
  { classId: 'deserto_savana', subclass: 'pecopeco' },
];

const SKIRMISHER_RANGED_MONSTER_POOL: RandomArchetypeSpec[] = [
  { classId: 'campos_prontera', subclass: 'lunatico' },
  { classId: 'campos_prontera', subclass: 'chonchon' },
  { classId: 'campos_prontera', subclass: 'creamy' },
  { classId: 'campos_prontera', subclass: 'yoyo' },
  { classId: 'esgotos_catacumbas', subclass: 'familiar' },
  { classId: 'floresta_pantano', subclass: 'sapo_rodda' },
  { classId: 'floresta_pantano', subclass: 'zangao' },
  { classId: 'floresta_pantano', subclass: 'rabo_de_verme' },
  { classId: 'floresta_pantano', subclass: 'jiboia' },
  { classId: 'deserto_savana', subclass: 'condor' },
  { classId: 'deserto_savana', subclass: 'drops' },
  { classId: 'deserto_savana', subclass: 'pecopeco' },
];

const CASTER_CTRL_MONSTER_POOL: RandomArchetypeSpec[] = [
  { classId: 'campos_prontera', subclass: 'mandragora' },
  { classId: 'campos_prontera', subclass: 'creamy' },
  { classId: 'campos_prontera', subclass: 'rocker' },
  { classId: 'floresta_pantano', subclass: 'salgueiro' },
  { classId: 'floresta_pantano', subclass: 'sapo_rodda' },
  { classId: 'floresta_pantano', subclass: 'esporo' },
  { classId: 'floresta_pantano', subclass: 'esporo_venenoso' },
  { classId: 'deserto_savana', subclass: 'drops' },
  { classId: 'deserto_savana', subclass: 'muka' },
  { classId: 'esgotos_catacumbas', subclass: 'besouro_ladrao_femea' },
];

function pickOne<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

export function generateBalancedRandomMatchDrafts(mapSize: MapSize): {
  blueSlots: UnitClassId[];
  redSlots: UnitClassId[];
  drafts: UnitCustomizationDraft[];
} {
  const minSize = mapSize === 9 ? 2 : 3;
  const maxSize = mapSize === 9 ? 4 : 5;
  const total = minSize + Math.floor(Math.random() * (maxSize - minSize + 1));

  const rolePattern: Array<'front' | 'ranged' | 'caster'> = [];
  if (total === 2) {
    rolePattern.push('front', Math.random() < 0.5 ? 'ranged' : 'caster');
  } else {
    rolePattern.push('front', 'ranged', 'caster');
    for (let i = 3; i < total; i++) {
      rolePattern.push(i % 2 === 1 ? 'front' : 'ranged');
    }
  }

  const pickTeamSpecs = (): RandomArchetypeSpec[] => {
    const modeRoll = Math.random();
    const useMonsters = modeRoll < 0.42;
    const useMixed = modeRoll >= 0.42 && modeRoll < 0.78;

    return rolePattern.map((role) => {
      const pickMonsterForRole =
        useMonsters || (useMixed && Math.random() < 0.55);
      if (pickMonsterForRole) {
        if (role === 'front') return pickOne(FRONTLINE_MONSTER_POOL);
        if (role === 'ranged') return pickOne(SKIRMISHER_RANGED_MONSTER_POOL);
        return pickOne(CASTER_CTRL_MONSTER_POOL);
      }
      if (role === 'front') {
        const pool: ProfessionId[] = ['swordsman', 'taekwon', 'merchant'];
        return { classId: 'combatant', profession: pool[Math.floor(Math.random() * pool.length)] };
      }
      if (role === 'ranged') {
        const pool: ProfessionId[] = ['archer', 'gunslinger', 'thief'];
        return { classId: 'combatant', profession: pool[Math.floor(Math.random() * pool.length)] };
      }
      const pool: ProfessionId[] = ['mage', 'acolyte'];
      return {
        classId: 'combatant',
        profession: pool[Math.floor(Math.random() * pool.length)],
      };
    });
  };

  const blueSpecs = pickTeamSpecs();
  const redSpecs = pickTeamSpecs();

  // Balanced match level band shared across both teams (levels 2..7, ±1 per unit)
  const matchBaseLevel = 2 + Math.floor(Math.random() * 6);

  const drafts: UnitCustomizationDraft[] = [];
  const materialize = (team: Team, specs: RandomArchetypeSpec[]) => {
    const teamLabel = team === 'blue' ? 'Azul' : 'Vermelho';
    const counts = new Map<string, number>();
    for (const s of specs) {
      const key = s.subclass ?? `${s.classId}_${s.profession ?? 'swordsman'}`;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    const seen = new Map<string, number>();
    for (const s of specs) {
      const key = s.subclass ?? `${s.classId}_${s.profession ?? 'swordsman'}`;
      const idx = (seen.get(key) ?? 0) + 1;
      seen.set(key, idx);
      const totalOfKind = counts.get(key) ?? 1;
      const suffix = totalOfKind > 1 ? ` ${idx}` : '';
      const baseName = s.subclass
        ? MONSTER_SUBCLASSES[s.subclass].name
        : getArchetypeDisplayName(s.classId, s.profession);
      let draft = createDefaultUnitDraft(
        team,
        s.classId,
        `${baseName}${suffix} (${teamLabel})`,
        true,
        {
          profession: s.profession,
        },
      );
      if (draft.isMonster && s.subclass) {
        draft.monsterSubclass = s.subclass;
      } else if (!draft.isMonster) {
        const variance = Math.floor(Math.random() * 3) - 1; // -1, 0, +1
        const targetLvl = Math.max(1, Math.min(10, matchBaseLevel + variance));
        const weaponCat = MAIN_HAND_WEAPONS[draft.loadout.mainHand]?.weaponCategory;
        draft = randomizeDraftLevelAndSkills(draft, targetLvl, weaponCat);
      }
      drafts.push(draft);
    }
  };

  materialize('blue', blueSpecs);
  materialize('red', redSpecs);

  return {
    blueSlots: blueSpecs.map((s) => s.classId),
    redSlots: redSpecs.map((s) => s.classId),
    drafts,
  };
}

export function buildUnitDraftsFromSlotLists(
  blueSlots: UnitClassId[],
  redSlots: UnitClassId[],
  randomized = false,
  options?: { fixedLevel?: number },
): UnitCustomizationDraft[] {
  const drafts: UnitCustomizationDraft[] = [];
  const profCycle: ProfessionId[] = ['swordsman', 'archer', 'mage', 'acolyte', 'thief', 'merchant', 'gunslinger', 'taekwon'];
  const matchBaseLevel = randomized
    ? (options?.fixedLevel ?? (2 + Math.floor(Math.random() * 6)))
    : 1;

  const buildTeam = (team: Team, slots: UnitClassId[]) => {
    const teamLabel = team === 'blue' ? 'Azul' : 'Vermelho';
    const counts = new Map<string, number>();
    let combatantIdx = 0;

    const planned = slots.map((cid) => {
      if (isMonsterArchetype(cid)) {
        const subId = randomized
          ? pickRandomSubclassForFamily(cid)
          : getDefaultSubclassForFamily(cid);
        return { cid, subId, prof: undefined as ProfessionId | undefined };
      }
      const prof = randomized ? undefined : profCycle[combatantIdx % profCycle.length];
      combatantIdx += 1;
      return { cid, subId: undefined as MonsterSubclassId | undefined, prof };
    });

    for (const item of planned) {
      const k = item.subId ?? `${item.cid}_${item.prof ?? 'rand'}`;
      counts.set(k, (counts.get(k) ?? 0) + 1);
    }
    const seen = new Map<string, number>();

    for (const item of planned) {
      const k = item.subId ?? `${item.cid}_${item.prof ?? 'rand'}`;
      const idx = (seen.get(k) ?? 0) + 1;
      seen.set(k, idx);
      const totalOfKind = counts.get(k) ?? 1;
      const suffix = totalOfKind > 1 ? ` ${idx}` : '';

      if (item.subId) {
        const subName = MONSTER_SUBCLASSES[item.subId].name;
        const draft = createDefaultUnitDraft(
          team,
          item.cid,
          `${subName}${suffix} (${teamLabel})`,
          randomized,
        );
        draft.monsterSubclass = item.subId;
        drafts.push(draft);
      } else {
        let draft = createDefaultUnitDraft(
          team,
          item.cid,
          '',
          randomized,
          { profession: item.prof },
        );
        const disp = getArchetypeDisplayName(item.cid, draft.profession);
        draft.label = `${disp}${suffix} (${teamLabel})`;
        if (randomized) {
          const variance = options?.fixedLevel !== undefined ? 0 : Math.floor(Math.random() * 3) - 1;
          const targetLvl = Math.max(1, Math.min(10, matchBaseLevel + variance));
          const weaponCat = MAIN_HAND_WEAPONS[draft.loadout.mainHand]?.weaponCategory;
          draft = randomizeDraftLevelAndSkills(draft, targetLvl, weaponCat);
        }
        drafts.push(draft);
      }
    }
  };

  buildTeam('blue', blueSlots);
  buildTeam('red', redSlots);
  return drafts;
}

function shuffleArray<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function createCombatMatch(
  mapSize: MapSize,
  mapSeed: number,
  weather: WeatherType,
  baseGrid: TileData[][],
  drafts: UnitCustomizationDraft[],
  spawnMode: SpawnMode = 'standard',
  options?: {
    manualPositions?: Record<string, GridCoord>;
    metaBonus?: { hpBonus?: number; magicRdBonus?: number };
    biome?: ArenaBiome;
    inRunMode?: boolean;
    contractRuntime?: CombatContractRuntime | null;
    objectiveConfig?: CombatObjectiveConfig | null;
  },
): ActionResolution {
  const grid: TileData[][] = baseGrid.map((row) =>
    row.map((tile) => ({
      ...tile,
      destroyed: false,
      scorchMark: false,
      fireTurns: 0,
      tempPillarTurns: 0,
      sacredBarrierTurns: 0,
      sacredBarrierTeam: undefined,
      magicNullifyZoneTurns: 0,
      magicNullifyZoneTeam: undefined,
      obstacleHp: tile.maxObstacleHp,
    })),
  );

  const { width: mapWidth, height: mapHeight } = getGridDimensions(grid);
  const resolvedMapSize = Math.max(mapWidth, mapHeight);
  const zones = getSpawnZones(mapWidth, mapHeight);
  const units: CombatUnit[] = [];
  const logs: CombatLogEntry[] = [];

  const createUnitFromDraft = (
    draft: UnitCustomizationDraft,
    pos: GridCoord,
  ): CombatUnit => {
    const initRoll = rollDie(6);

    if (draft.isMonster || isMonsterArchetype(draft.unitClass)) {
      const familyId = draft.unitClass as MonsterFamilyId;
      const subId = draft.monsterSubclass ?? getDefaultSubclassForFamily(familyId);
      const sub = MONSTER_SUBCLASSES[subId];
      const derivedBestiary = deriveBestiaryCanonicalStats(sub);
      const initiative = sub.initMod + initRoll;

      // Direct calibrated monster HP (bosses preserve current authorial HP until Etapa 5 calibragem)
      const baseMonsterHp = Math.max(20, Math.round(sub.maxHp));
      const scaledMaxHp = draft.hpScale
        ? Math.max(20, Math.round(baseMonsterHp * draft.hpScale))
        : baseMonsterHp;
      const tierRdBonus = draft.rdBonus ?? 0;

      const resolvedIsBoss = Boolean(sub.isBoss || draft.isBoss);
      const resolvedFootprint: 1 | 2 | 3 =
        draft.footprintSize ??
        sub.footprintSize ??
        (resolvedIsBoss
          ? 2
          : draft.monsterVariant === 'colossal' ||
              draft.monsterVariant === 'armored' ||
              /elite|alfa|minichefe|guardi|capit|colossal|blindado/i.test(draft.label)
            ? 2
            : 1);

      const resolvedDef = derivedBestiary.def;
      const resolvedDefm = derivedBestiary.defm;

      return {
        id: nextId(`unit_${draft.team}`),
        draftId: draft.draftId,
        name: draft.label,
        team: draft.team,
        unitClass: familyId,
        isMonster: true,
        monsterSubclass: subId,
        monsterVariant: draft.monsterVariant,
        visualScale: draft.visualScale ?? 1,
        footprintSize: resolvedFootprint,
        race: 'human',
        element: sub.element,
        creatureTags: sub.creatureTags ?? derivedBestiary.creatureTags,
        immuneElements: sub.immuneElements,
        absorbElements: sub.absorbElements,
        equippedArmorName: sub.equippedArmorName,
        loadout: { ...draft.loadout },
        level: 1,
        skills: {},
        attributes: { ...sub.attributes, SOR: sub.attributes.SOR ?? derivedBestiary.sor },
        x: pos.x,
        z: pos.z,
        facing: draft.team === 'blue' ? Math.PI / 2 : -Math.PI / 2,
        hp: scaledMaxHp,
        maxHp: scaledMaxHp,
        pm: sub.maxPm,
        maxPm: sub.maxPm,
        def: resolvedDef,
        defm: resolvedDefm,
        physicalRd: resolvedIsBoss
          ? Math.round((sub.physicalRd + tierRdBonus) * BOSS_RD_MULTIPLIER)
          : derivedBestiary.rd + tierRdBonus,
        physicalRdShred: 0,
        magicRd: resolvedIsBoss
          ? Math.round((sub.magicRd + tierRdBonus) * BOSS_RD_MULTIPLIER)
          : computeCanonicalRdFromDef(resolvedDefm) + tierRdBonus,
        baseFlee: Math.max(
          0,
          (resolvedIsBoss ? sub.baseFlee : derivedBestiary.flee) +
            getArchetypeFleeTrait(getEnemyArchetypeIdForSpecies(subId, sub), resolvedIsBoss),
        ),
        accuracy: derivedBestiary.accuracy,
        atk: derivedBestiary.atk,
        matk: derivedBestiary.matk,
        speed: resolvedIsBoss ? sub.speed : derivedBestiary.speed,
        initMod: sub.initMod,
        initiative,
        initiativeRoll: initRoll,
        attackDcBonus: sub.attackDc - BASE_ATTACK_DC + (draft.dcBonus ?? 0),
        weaponDamage: 0,
        damageScale: draft.damageScale ?? 1,
        magicGearDamage: 0,
        weaponRange: resolvedIsBoss ? sub.range : derivedBestiary.range,
        isRangedWeapon: sub.isRanged || (!resolvedIsBoss && derivedBestiary.range > 1),
        shieldRd: 0,
        hasDualWield: false,
        hasShield: false,
        hasFreeOffHand: false,
        isTwoHanded: false,
        spellPmDiscount: 0,
        healBonusPct: 0,
        miracleRangeBonus: 0,
        requiresReloadAfterShot: false,
        setRangedRdBonus: 0,
        setIgnorePhysicalRd: 0,
        setFireMagicDamageBonus: 0,
        setMagicDcBonus: 0,
        setFlatHealBonus: 0,
        setBlessingStatBonus: 0,
        needsReload: false,
        canFly: sub.canFly,
        incorporeal: sub.incorporeal,
        ignoresDimLight: sub.ignoresDimLight,
        knockbackImmune: sub.knockbackImmune || resolvedFootprint >= 3,
        metabolicImmune: sub.metabolicImmune,
        bleedImmune: sub.bleedImmune,
        viscousSlimeDebuff: sub.viscousSlimeDebuff,
        retaliationFireDamage: sub.retaliationFireDamage,
        deathFirePool: sub.deathFirePool,
        deathExplosionDamage: sub.deathExplosionDamage,
        deathExplosionElement: sub.deathExplosionElement,
        berserkerPassive: sub.berserkerPassive,
        isBoss: resolvedIsBoss,
        isSabotageTarget: draft.isSabotageTarget ? true : undefined,
        bossCounterOnCrit: sub.bossCounterOnCrit,
        bestiaryLevel: sub.bestiaryLevel,
        monsterRace: sub.monsterRace,
        aiProfile: sub.aiProfile,
        metamorphosisTarget: sub.metamorphosisTarget,
        metamorphosisAfterRounds: sub.metamorphosisAfterRounds,
        metamorphosisRoundsAlive: 0,
        deathHatchSubclass: sub.deathHatchSubclass,
        acrobaticLeapReaction: sub.acrobaticLeapReaction,
        acrobaticLeapCooldownLeft: 0,
        hallucinationTeleportReaction: sub.hallucinationTeleportReaction,
        hallucinationTeleportCooldownLeft: 0,
        magicSenseRadius: sub.magicSenseRadius,
        magicSenseMoveBonus: sub.magicSenseMoveBonus,
        magicSenseAgiUpTurns: sub.magicSenseAgiUpTurns,
        canWalkOnWater: sub.canWalkOnWater,
        holyVulnerabilityMult: sub.holyVulnerabilityMult,
        territorialEngaged: false,
        assistWakeOnAllyAttacked: sub.assistWakeOnAllyAttacked,
        switchTargetOnProximityOrAssist: sub.switchTargetOnProximityOrAssist,
        lastAllyAttackerId: null,
        alive: true,
        pa: 2,
        maxPa: 2,
        paRegen: 2,
        hasTakenFirstTurn: false,
        moveTilesLeft: 0,
        freeMoveAvailable: sub.speed > 0,
        hasMovedThisTurn: false,
        movedTilesThisTurn: 0,
        usedBasicAttackThisTurn: false,
        usedSkillThisTurn: false,
        usedMonsterSpecialSkillThisTurn: false,
        usedMonsterActionThisTurn: false,
        usedSprintThisTurn: false,
        usedConsumableThisTurn: false,
        potionsLeft: 0,
        cooldowns: {},
        status: createEmptyUnitStatus(),
      };
    }

    const prof = resolveProfessionId(draft.profession);
    const clampedDraft = clampDraftAttributesToCap(draft).draft;
    const cleanLoadout = sanitizeLoadoutForCombatant(clampedDraft.loadout, prof);
    const heroSkills = { ...(clampedDraft.skills ?? {}) };
    const derived = computeDerivedUnitStats(
      prof,
      'human',
      cleanLoadout,
      clampedDraft.humanBonusAttrs,
      clampedDraft.baseAttributesOverride,
      options?.metaBonus,
      heroSkills,
      clampedDraft.allocatedAttributes,
      clampedDraft.level ?? 1,
    );
    const initiative = derived.initMod + initRoll;
    const firstRoundPa = Math.min(
      derived.maxPa,
      derived.paRegen + RACE_DEFINITIONS.human.firstRoundPaBonus,
    );
    const initialHp =
      draft.startingHp !== undefined
        ? Math.max(1, Math.min(derived.maxHp, draft.startingHp))
        : derived.maxHp;
    const initialPm =
      draft.startingPm !== undefined
        ? Math.max(0, Math.min(derived.maxPm, draft.startingPm))
        : derived.maxPm;

    return {
      id: nextId(`unit_${draft.team}`),
      draftId: draft.draftId,
      name: draft.label,
      team: draft.team,
      unitClass: 'combatant',
      profession: prof,
      gender: draft.gender ?? 'male',
      headSpriteId:
        draft.headSpriteId ??
        pickDeterministicHeroHeadId(draft.gender ?? 'male', draft.draftId),
      isMonster: false,
      race: 'human',
      humanBonusAttrs: draft.humanBonusAttrs,
      element: cleanLoadout.armorElement ?? 'Neutro',
      loadout: { ...cleanLoadout },
      level: draft.level ?? 1,
      skills: heroSkills,
      attributes: derived.attributes,
      x: pos.x,
      z: pos.z,
      facing: draft.team === 'blue' ? Math.PI / 2 : -Math.PI / 2,
      hp: initialHp,
      maxHp: derived.maxHp,
      pm: initialPm,
      maxPm: derived.maxPm,
      def: derived.def,
      defm: derived.defm,
      physicalRd: derived.physicalRd,
      physicalRdShred: 0,
      magicRd: derived.magicRd,
      baseFlee: derived.baseFlee,
      accuracy: derived.accuracy,
      perfectDodge: derived.perfectDodge,
      perfectDodgeGearBonus: derived.perfectDodgeGearBonus ?? 0,
      critChanceBonus: derived.critChanceBonus,
      critDamageBonus: derived.critDamageBonus,
      statusResistFromVig: derived.statusResistFromVig,
      procChancePct: derived.procChancePct,
      atk: derived.atk,
      matk: derived.matk,
      speed: derived.speed,
      initMod: derived.initMod,
      initiative,
      initiativeRoll: initRoll,
      attackDcBonus: derived.attackDcBonus,
      weaponDamage: derived.weaponDamage,
      magicGearDamage: derived.magicGearDamage,
      weaponRange: derived.weaponRange,
      isRangedWeapon: derived.isRangedWeapon,
      shieldRd: derived.shieldRd,
      hasDualWield: derived.hasDualWield,
      hasShield: derived.hasShield,
      hasFreeOffHand: derived.hasFreeOffHand,
      isTwoHanded: derived.isTwoHanded,
      spellPmDiscount: derived.spellPmDiscount,
      supportPmDiscount: derived.supportPmDiscount,
      healBonusPct: derived.healBonusPct,
      miracleRangeBonus: derived.miracleRangeBonus,
      requiresReloadAfterShot: derived.requiresReloadAfterShot,
      passiveHpRegenPerRound: derived.passiveHpRegenPerRound,
      setRangedRdBonus: derived.setRangedRdBonus,
      setIgnorePhysicalRd: derived.setIgnorePhysicalRd,
      setFireMagicDamageBonus: derived.setFireMagicDamageBonus,
      setMagicDcBonus: derived.setMagicDcBonus,
      setFlatHealBonus: derived.setFlatHealBonus,
      setBlessingStatBonus: derived.setBlessingStatBonus,
      needsReload: false,
      alive: true,
      pa: firstRoundPa,
      maxPa: derived.maxPa,
      paRegen: derived.paRegen,
      hasTakenFirstTurn: false,
      moveTilesLeft: 0,
      freeMoveAvailable: true,
      hasMovedThisTurn: false,
      movedTilesThisTurn: 0,
      usedBasicAttackThisTurn: false,
      usedSkillThisTurn: false,
      usedMonsterSpecialSkillThisTurn: false,
      usedMonsterActionThisTurn: false,
      usedSprintThisTurn: false,
      usedConsumableThisTurn: false,
      potionsLeft: draft.team === 'blue' && options?.inRunMode ? 0 : 1,
      statusResistances: { ...derived.statusResistances },
      backpack: draft.backpack ? draft.backpack.map((entry) => ({ ...entry })) : [],
      backpackCapacity: derived.backpackCapacity,
      cargoCarriedCount: 0,
      overloadMovePenalty: 0,
      cooldowns: {},
      status: createEmptyUnitStatus(),
      doctrine: cloneDoctrineProfile(resolveDoctrineForDraft(draft)),
    };
  };

  const getDraftFootprintSize = (draft: UnitCustomizationDraft): 1 | 2 | 3 => {
    if (draft.footprintSize) return draft.footprintSize;
    if (!draft.isMonster) return 1;
    const sub = draft.monsterSubclass ? MONSTER_SUBCLASSES[draft.monsterSubclass] : undefined;
    if (sub?.footprintSize) return sub.footprintSize;
    if (draft.isBoss || sub?.isBoss) return 3;
    if (
      draft.monsterVariant === 'colossal' ||
      draft.monsterVariant === 'armored' ||
      /elite|alfa|minichefe|guardi|capit|colossal|blindado/i.test(draft.label)
    ) {
      return 2;
    }
    return 1;
  };

  const canSpawnDraftAt = (draft: UnitCustomizationDraft, ax: number, az: number): boolean => {
    const s = getDraftFootprintSize(draft);
    if (ax < 0 || az < 0 || ax + s > mapWidth || az + s > mapHeight) return false;
    for (let dz = 0; dz < s; dz++) {
      for (let dx = 0; dx < s; dx++) {
        const gx = ax + dx;
        const gz = az + dz;
        if (!isPassableObstacle(grid[gz]?.[gx]?.obstacle ?? 'wall', false)) return false;
        if (isTileOccupiedByUnit(gx, gz, units)) return false;
      }
    }
    return true;
  };

  // Fallback for 2x2 / 3x3 bosses & elites on dense maps: carve non-wall clutter if needed so they always spawn cleanly
  const findOrCarveFootprintSpawn = (
    draft: UnitCustomizationDraft,
    pools: GridCoord[][],
  ): GridCoord | null => {
    const s = getDraftFootprintSize(draft);
    for (const pool of pools) {
      const clean = pool.find((c) => canSpawnDraftAt(draft, c.x, c.z));
      if (clean) return clean;
    }
    if (s <= 1) return null;
    for (const pool of pools) {
      for (const c of pool) {
        const ax = Math.max(1, Math.min(mapWidth - s - 1, c.x));
        const az = Math.max(1, Math.min(mapHeight - s - 1, c.z));
        let unitConflict = false;
        for (let dz = 0; dz < s && !unitConflict; dz++) {
          for (let dx = 0; dx < s; dx++) {
            if (isTileOccupiedByUnit(ax + dx, az + dz, units)) {
              unitConflict = true;
              break;
            }
          }
        }
        if (unitConflict) continue;
        for (let dz = 0; dz < s; dz++) {
          for (let dx = 0; dx < s; dx++) {
            const tile = grid[az + dz]?.[ax + dx];
            if (tile && !isPassableObstacle(tile.obstacle, false)) {
              tile.obstacle = 'floor';
              tile.obstacleHp = 0;
              tile.destroyed = false;
            }
          }
        }
        return { x: ax, z: az };
      }
    }
    return null;
  };

  const blueDrafts = drafts.filter((d) => d.team === 'blue');
  // Spawn larger multi-tile monsters (3x3 bosses, 2x2 elites) first so they claim clean footprints
  const redDrafts = drafts
    .filter((d) => d.team === 'red')
    .sort((a, b) => getDraftFootprintSize(b) - getDraftFootprintSize(a));

  const isRescueContract = options?.contractRuntime?.kind === 'rescue';
  const { splitVertical: rescueSplitVertical, midline: rescueMidline } = getRescueAlertMidline(grid);
  const rescueAxisVal = (c: GridCoord) => (rescueSplitVertical ? c.z : c.x);
  const rescueCaptiveAnchor: GridCoord = rescueSplitVertical
    ? { x: Math.floor(mapWidth / 2), z: Math.max(2, mapHeight - 2) }
    : { x: Math.max(2, mapWidth - 2), z: Math.floor(mapHeight / 2) };
  const rescueGarrisonCenter: GridCoord = rescueSplitVertical
    ? { x: rescueCaptiveAnchor.x, z: Math.max(rescueMidline + 1, rescueCaptiveAnchor.z - 2) }
    : { x: Math.max(rescueMidline + 1, rescueCaptiveAnchor.x - 2), z: rescueCaptiveAnchor.z };
  const RESCUE_MAX_ENEMY_CLUSTER_DIST = 6;

  // Tight <= 6-tile garrison cluster on the enemy half around the captive stronghold
  const pickRescueGarrisonCoord = (
    draft: UnitCustomizationDraft,
    floorPool: GridCoord[],
  ): GridCoord | null => {
    const s = getDraftFootprintSize(draft);
    const existingRed = units.filter((u) => u.team === 'red');
    const overlapsCaptive = (ax: number, az: number): boolean =>
      rescueCaptiveAnchor.x >= ax &&
      rescueCaptiveAnchor.x < ax + s &&
      rescueCaptiveAnchor.z >= az &&
      rescueCaptiveAnchor.z < az + s;
    const isWithinCluster = (ax: number, az: number): boolean => {
      if (ax < 0 || az < 0 || ax + s > mapWidth || az + s > mapHeight) return false;
      if (rescueAxisVal({ x: ax, z: az }) < rescueMidline) return false;
      if (overlapsCaptive(ax, az)) return false;
      const candFp = { x: ax, z: az, footprintSize: s };
      if (
        unitGridDistance(candFp, {
          x: rescueCaptiveAnchor.x,
          z: rescueCaptiveAnchor.z,
          footprintSize: 1,
        }) > RESCUE_MAX_ENEMY_CLUSTER_DIST
      ) {
        return false;
      }
      return existingRed.every(
        (r) => unitGridDistance(candFp, r) <= RESCUE_MAX_ENEMY_CLUSTER_DIST,
      );
    };

    const clusterFloor = floorPool
      .filter((c) => isWithinCluster(c.x, c.z))
      .sort((a, b) => gridDistance(a, rescueGarrisonCenter) - gridDistance(b, rescueGarrisonCenter));

    // Tier 1: clean spacing >= 2 tiles from other garrison enemies inside <= 6 cluster
    const spaced = clusterFloor.find(
      (c) =>
        canSpawnDraftAt(draft, c.x, c.z) &&
        existingRed.every((r) => unitGridDistance(r, { x: c.x, z: c.z, footprintSize: s }) >= 2),
    );
    if (spaced) return spaced;

    // Tier 2: adjacent passable tile inside <= 6 cluster
    const compact = clusterFloor.find((c) => canSpawnDraftAt(draft, c.x, c.z));
    if (compact) return compact;

    // Tier 3: carve non-wall clutter inside the <= 6 cluster so large elites or dense hordes stay clustered
    const carveCandidates: GridCoord[] = [];
    for (let z = 0; z <= mapHeight - s; z++) {
      for (let x = 0; x <= mapWidth - s; x++) {
        if (!isWithinCluster(x, z)) continue;
        carveCandidates.push({ x, z });
      }
    }
    carveCandidates.sort(
      (a, b) => gridDistance(a, rescueGarrisonCenter) - gridDistance(b, rescueGarrisonCenter),
    );
    for (const c of carveCandidates) {
      let conflict = false;
      for (let dz = 0; dz < s && !conflict; dz++) {
        for (let dx = 0; dx < s; dx++) {
          if (isTileOccupiedByUnit(c.x + dx, c.z + dz, units)) {
            conflict = true;
            break;
          }
        }
      }
      if (conflict) continue;
      for (let dz = 0; dz < s; dz++) {
        for (let dx = 0; dx < s; dx++) {
          const tile = grid[c.z + dz]?.[c.x + dx];
          if (tile && !isPassableObstacle(tile.obstacle, false)) {
            tile.obstacle = 'floor';
            tile.obstacleHp = 0;
            tile.destroyed = false;
          }
        }
      }
      return c;
    }

    // Tier 4: absolute fallback — closest valid enemy-half tile to garrison center
    const enemyHalfSorted = floorPool
      .filter((c) => rescueAxisVal(c) >= rescueMidline && !overlapsCaptive(c.x, c.z))
      .sort((a, b) => gridDistance(a, rescueGarrisonCenter) - gridDistance(b, rescueGarrisonCenter));
    return (
      enemyHalfSorted.find((c) => canSpawnDraftAt(draft, c.x, c.z)) ??
      findOrCarveFootprintSpawn(draft, [enemyHalfSorted, floorPool])
    );
  };

  const isFlankEligibleDraft = (draft: UnitCustomizationDraft): boolean => {
    if (draft.forcedPos || draft.isSabotageTarget) return false;
    if (getDraftFootprintSize(draft) > 1) return false;
    if (draft.isBoss) return false;
    if (draft.monsterSubclass && MONSTER_SUBCLASSES[draft.monsterSubclass]?.isBoss) return false;
    return true;
  };

  const buildFlankSpawnAllocator = (floorPool: GridCoord[]) => {
    const flankTiles = shuffleArray(
      floorPool.filter((c) => Boolean(grid[c.z]?.[c.x]?.isFlankSpawn)),
    );
    if (flankTiles.length === 0 || isRescueContract) {
      return { tryPickFlank: (_draft: UnitCustomizationDraft): GridCoord | null => null };
    }
    const eligibleCount = redDrafts.filter(isFlankEligibleDraft).length;
    if (eligibleCount === 0) {
      return { tryPickFlank: (_draft: UnitCustomizationDraft): GridCoord | null => null };
    }

    const desiredFlankers = Math.max(1, Math.round(eligibleCount * 0.4));
    const maxAllowedFlankers = redDrafts.length >= 3 ? redDrafts.length - 1 : eligibleCount;
    let remainingFlankers = Math.min(
      flankTiles.length,
      eligibleCount,
      desiredFlankers,
      maxAllowedFlankers,
    );

    const tryPickFlank = (draft: UnitCustomizationDraft): GridCoord | null => {
      if (remainingFlankers <= 0 || !isFlankEligibleDraft(draft)) return null;
      const blueUnits = units.filter((u) => u.team === 'blue');
      const redUnits = units.filter((u) => u.team === 'red');
      // Prefer side-wing tiles well separated from player spawns and spread across distinct rooms
      const pick =
        flankTiles.find(
          (c) =>
            canSpawnDraftAt(draft, c.x, c.z) &&
            blueUnits.every((b) => unitGridDistance(b, { x: c.x, z: c.z, footprintSize: 1 }) >= 5) &&
            redUnits.every((r) => unitGridDistance(r, { x: c.x, z: c.z, footprintSize: 1 }) >= 3),
        ) ??
        flankTiles.find(
          (c) =>
            canSpawnDraftAt(draft, c.x, c.z) &&
            blueUnits.every((b) => unitGridDistance(b, { x: c.x, z: c.z, footprintSize: 1 }) >= 4) &&
            redUnits.every((r) => unitGridDistance(r, { x: c.x, z: c.z, footprintSize: 1 }) >= 2),
        ) ??
        flankTiles.find(
          (c) =>
            canSpawnDraftAt(draft, c.x, c.z) &&
            blueUnits.every((b) => unitGridDistance(b, { x: c.x, z: c.z, footprintSize: 1 }) >= 4),
        );
      if (pick) {
        remainingFlankers--;
        return pick;
      }
      return null;
    };

    return { tryPickFlank };
  };

  if (spawnMode === 'scattered') {
    const interleaved: UnitCustomizationDraft[] = [];
    const maxLen = Math.max(blueDrafts.length, redDrafts.length);
    for (let i = 0; i < maxLen; i++) {
      if (blueDrafts[i]) interleaved.push(blueDrafts[i]);
      if (redDrafts[i]) interleaved.push(redDrafts[i]);
    }
    const candidates = shuffleArray(getConnectedFloorTiles(grid, mapSize));

    for (const draft of interleaved) {
      const s = getDraftFootprintSize(draft);
      const manualPos =
        draft.team === 'blue' ? options?.manualPositions?.[draft.draftId] : undefined;
      let chosen: GridCoord | undefined =
        manualPos && canSpawnDraftAt(draft, manualPos.x, manualPos.z)
          ? manualPos
          : undefined;
      if (!chosen) {
        chosen = candidates.find(
          (c) =>
            canSpawnDraftAt(draft, c.x, c.z) &&
            units.every((u) => unitGridDistance(u, { x: c.x, z: c.z, footprintSize: s }) >= 2),
        );
      }
      if (!chosen) {
        chosen = findOrCarveFootprintSpawn(draft, [candidates]) ?? undefined;
      }
      if (!chosen) break;
      units.push(createUnitFromDraft(draft, chosen));
    }

    for (const u of units) {
      const enemies = units.filter((e) => e.team !== u.team);
      if (enemies.length > 0) {
        enemies.sort((a, b) => unitGridDistance(u, a) - unitGridDistance(u, b));
        const uc = getUnitCenterCoord(u);
        const ec = getUnitCenterCoord(enemies[0]);
        u.facing = Math.atan2(ec.x - uc.x, ec.z - uc.z);
      }
    }
  } else if (spawnMode === 'split_random') {
    const allFloor = getConnectedFloorTiles(grid);
    const { tryPickFlank } = buildFlankSpawnAllocator(allFloor);
    // Split teams along the map's longest axis with a central buffer band for natural opposite-side starts
    const splitVertical = mapHeight > mapWidth;
    const axisLen = splitVertical ? mapHeight : mapWidth;
    const blueBandMax = isRescueContract ? Math.min(3, rescueMidline) : Math.max(2, Math.floor(axisLen * 0.42));
    const redBandMin = isRescueContract
      ? rescueMidline
      : Math.min(axisLen - 2, Math.ceil(axisLen * 0.58));
    const strictBlueMax = isRescueContract ? Math.min(3, rescueMidline) : Math.floor(axisLen / 2);
    const strictRedMin = isRescueContract ? rescueMidline : Math.ceil(axisLen / 2);

    const getAxisCoord = (c: GridCoord) => (splitVertical ? c.z : c.x);

    const bluePrimaryPool = shuffleArray(allFloor.filter((c) => getAxisCoord(c) < blueBandMax));
    const blueSecondaryPool = shuffleArray(allFloor.filter((c) => getAxisCoord(c) < strictBlueMax));
    const redPrimaryPool = shuffleArray(allFloor.filter((c) => getAxisCoord(c) >= redBandMin));
    const redSecondaryPool = shuffleArray(allFloor.filter((c) => getAxisCoord(c) >= strictRedMin));
    const fallbackPool = shuffleArray(allFloor);

    const pickSplitCoord = (
      draft: UnitCustomizationDraft,
      primary: GridCoord[],
      secondary: GridCoord[],
    ): GridCoord | null => {
      const s = getDraftFootprintSize(draft);
      // Prefer spreading teammates naturally (>= 3 tiles, then >= 2 tiles) within their side band
      for (const pool of [primary, secondary]) {
        let coord = pool.find(
          (c) =>
            canSpawnDraftAt(draft, c.x, c.z) &&
            units.every((u) => unitGridDistance(u, { x: c.x, z: c.z, footprintSize: s }) >= 3),
        );
        if (!coord) {
          coord = pool.find(
            (c) =>
              canSpawnDraftAt(draft, c.x, c.z) &&
              units.every((u) => unitGridDistance(u, { x: c.x, z: c.z, footprintSize: s }) >= 2),
          );
        }
        if (!coord) {
          coord = pool.find((c) => canSpawnDraftAt(draft, c.x, c.z));
        }
        if (coord) return coord;
      }
      return findOrCarveFootprintSpawn(draft, [primary, secondary, fallbackPool]);
    };

    const resolveForcedPos = (draft: UnitCustomizationDraft, isRed: boolean): GridCoord | null => {
      if (!draft.forcedPos) return null;
      const s = getDraftFootprintSize(draft);
      const cand = splitVertical
        ? {
            x: Math.max(0, Math.min(mapWidth - s, draft.forcedPos.z)),
            z: Math.max(0, Math.min(mapHeight - s, draft.forcedPos.x)),
          }
        : {
            x: Math.max(0, Math.min(mapWidth - s, draft.forcedPos.x)),
            z: Math.max(0, Math.min(mapHeight - s, draft.forcedPos.z)),
          };
      const axisVal = getAxisCoord(cand);
      if (isRed && axisVal < strictRedMin) return null;
      if (!isRed && axisVal >= strictBlueMax) return null;
      if (canSpawnDraftAt(draft, cand.x, cand.z)) {
        return cand;
      }
      return null;
    };

    for (const draft of blueDrafts) {
      const manualPos = options?.manualPositions?.[draft.draftId];
      const coord =
        (manualPos && canSpawnDraftAt(draft, manualPos.x, manualPos.z) ? manualPos : null) ??
        resolveForcedPos(draft, false) ??
        pickSplitCoord(draft, bluePrimaryPool, blueSecondaryPool);
      if (!coord) break;
      units.push(createUnitFromDraft(draft, coord));
    }
    for (const draft of redDrafts) {
      const coord = isRescueContract
        ? pickRescueGarrisonCoord(draft, allFloor)
        : resolveForcedPos(draft, true) ??
          tryPickFlank(draft) ??
          pickSplitCoord(draft, redPrimaryPool, redSecondaryPool);
      if (!coord) break;
      units.push(createUnitFromDraft(draft, coord));
    }

    for (const u of units) {
      const enemies = units.filter((e) => e.team !== u.team);
      if (enemies.length > 0) {
        enemies.sort((a, b) => unitGridDistance(u, a) - unitGridDistance(u, b));
        const uc = getUnitCenterCoord(u);
        const ec = getUnitCenterCoord(enemies[0]);
        u.facing = Math.atan2(ec.x - uc.x, ec.z - uc.z);
      }
    }
  } else if (spawnMode === 'manual_deployment') {
    const allFloor = getConnectedFloorTiles(grid);
    const { tryPickFlank } = buildFlankSpawnAllocator(allFloor);
    for (const draft of blueDrafts) {
      const preferred = options?.manualPositions?.[draft.draftId];
      const chosen =
        preferred && canSpawnDraftAt(draft, preferred.x, preferred.z)
          ? preferred
          : zones.blue.find((c) => canSpawnDraftAt(draft, c.x, c.z)) ?? zones.blue[0];
      if (chosen) {
        units.push(createUnitFromDraft(draft, chosen));
      }
    }

    const redRightCandidates = shuffleArray(
      allFloor.filter((c) => c.x >= Math.max(4, mapWidth - 8)),
    );
    for (const draft of redDrafts) {
      if (isRescueContract) {
        const chosen = pickRescueGarrisonCoord(draft, allFloor);
        if (chosen) {
          units.push(createUnitFromDraft(draft, chosen));
        }
        continue;
      }
      const forced = draft.forcedPos;
      const chosen =
        forced && canSpawnDraftAt(draft, forced.x, forced.z)
          ? forced
          : tryPickFlank(draft) ??
            zones.red.find((c) => canSpawnDraftAt(draft, c.x, c.z)) ??
            findOrCarveFootprintSpawn(draft, [redRightCandidates, zones.red]);
      if (chosen) {
        units.push(createUnitFromDraft(draft, chosen));
      }
    }

    for (const u of units) {
      const enemies = units.filter((e) => e.team !== u.team);
      if (enemies.length > 0) {
        enemies.sort((a, b) => unitGridDistance(u, a) - unitGridDistance(u, b));
        const uc = getUnitCenterCoord(u);
        const ec = getUnitCenterCoord(enemies[0]);
        u.facing = Math.atan2(ec.x - uc.x, ec.z - uc.z);
      }
    }
  } else {
    const allFloor = shuffleArray(getConnectedFloorTiles(grid));
    const { tryPickFlank } = buildFlankSpawnAllocator(allFloor);
    const spawnTeam = (teamDrafts: UnitCustomizationDraft[], spawnList: GridCoord[], isRedTeam: boolean) => {
      for (const draft of teamDrafts) {
        if (isRescueContract && isRedTeam) {
          const chosen = pickRescueGarrisonCoord(draft, allFloor);
          if (!chosen) break;
          units.push(createUnitFromDraft(draft, chosen));
          continue;
        }
        if (!isRedTeam) {
          const manualPos = options?.manualPositions?.[draft.draftId];
          if (manualPos && canSpawnDraftAt(draft, manualPos.x, manualPos.z)) {
            units.push(createUnitFromDraft(draft, manualPos));
            continue;
          }
        }
        if (draft.forcedPos && canSpawnDraftAt(draft, draft.forcedPos.x, draft.forcedPos.z)) {
          units.push(createUnitFromDraft(draft, draft.forcedPos));
          continue;
        }
        const flankChosen = isRedTeam ? tryPickFlank(draft) : null;
        if (flankChosen) {
          units.push(createUnitFromDraft(draft, flankChosen));
          continue;
        }
        const chosen = findOrCarveFootprintSpawn(draft, [spawnList, allFloor]);
        if (!chosen) break;
        units.push(createUnitFromDraft(draft, chosen));
      }
    };

    spawnTeam(blueDrafts, zones.blue, false);
    spawnTeam(redDrafts, zones.red, true);
  }

  // Initialize Contract Runtime objects & allied NPCs if this combat is a Side Contract
  const contractRuntime = cloneContractRuntime(options?.contractRuntime ?? null);
  if (contractRuntime) {
    // In Extraction contracts, all monsters turn aggressive and pursue player heroes (never looting packages)
    if (contractRuntime.kind === 'extraction') {
      for (const u of units) {
        if (u.team === 'red' && u.isMonster) {
          u.aiProfile = 'aggressive';
          u.territorialEngaged = true;
        }
      }
    }
    const floorTiles = getConnectedFloorTiles(grid);
    const occupiedKeys = new Set<string>();
    for (const u of units) {
      for (const occTile of getUnitOccupiedTiles(u)) {
        occupiedKeys.add(`${occTile.x},${occTile.z}`);
      }
    }
    const splitVertical = mapHeight > mapWidth;

    const orientCoordForAxis = (c: GridCoord): GridCoord => {
      if (!splitVertical) {
        return {
          x: Math.max(0, Math.min(mapWidth - 1, c.x)),
          z: Math.max(0, Math.min(mapHeight - 1, c.z)),
        };
      }
      return {
        x: Math.max(0, Math.min(mapWidth - 1, c.z)),
        z: Math.max(0, Math.min(mapHeight - 1, c.x)),
      };
    };

    // Align & sanitize safeZoneTiles onto the longest-axis team edge
    if (contractRuntime.safeZoneTiles.length > 0) {
      if (splitVertical) {
        if (contractRuntime.kind === 'escort') {
          const midX = Math.floor(mapWidth / 2);
          contractRuntime.safeZoneTiles = [
            { x: Math.max(0, midX - 1), z: mapHeight - 1 },
            { x: midX, z: mapHeight - 1 },
            { x: Math.min(mapWidth - 1, midX + 1), z: mapHeight - 1 },
          ];
        } else {
          const midX = Math.floor(mapWidth / 2);
          contractRuntime.safeZoneTiles = [
            { x: Math.max(0, midX - 1), z: 0 },
            { x: midX, z: 0 },
            { x: Math.min(mapWidth - 1, midX + 1), z: 0 },
            { x: midX, z: 1 },
          ];
        }
      } else if (contractRuntime.kind === 'rescue') {
        const midZ = Math.floor(mapHeight / 2);
        contractRuntime.safeZoneTiles = [
          { x: 0, z: Math.max(0, midZ - 1) },
          { x: 0, z: midZ },
          { x: 0, z: Math.min(mapHeight - 1, midZ + 1) },
          { x: 1, z: midZ },
        ];
      }
    }
    contractRuntime.safeZoneTiles = contractRuntime.safeZoneTiles.map((c) =>
      findNearestFreeFloorTile(grid, c, new Set(), floorTiles),
    );

    if (contractRuntime.cargoNodes) {
      contractRuntime.cargoNodes = contractRuntime.cargoNodes.map((node) => {
        const oriented = orientCoordForAxis(node);
        const valid = findNearestFreeFloorTile(grid, oriented, occupiedKeys, floorTiles);
        occupiedKeys.add(`${valid.x},${valid.z}`);
        return { ...node, x: valid.x, z: valid.z, pos: { x: valid.x, z: valid.z } };
      });
    }

    if (contractRuntime.sabotageTargets) {
      contractRuntime.sabotageTargets = contractRuntime.sabotageTargets.map((t) => {
        const oriented = orientCoordForAxis(t);
        const valid = findNearestFreeFloorTile(grid, oriented, occupiedKeys, floorTiles);
        occupiedKeys.add(`${valid.x},${valid.z}`);
        return { ...t, x: valid.x, z: valid.z, pos: { x: valid.x, z: valid.z } };
      });
    }

    if (contractRuntime.defenseCrates) {
      contractRuntime.defenseCrates = contractRuntime.defenseCrates.map((c) => {
        const oriented = orientCoordForAxis(c);
        const valid = findNearestFreeFloorTile(grid, oriented, occupiedKeys, floorTiles);
        occupiedKeys.add(`${valid.x},${valid.z}`);
        return { ...c, x: valid.x, z: valid.z, pos: { x: valid.x, z: valid.z } };
      });
    }

    if (contractRuntime.kind === 'escort') {
      const npcAnchors: GridCoord[] = splitVertical
        ? [
            { x: Math.max(1, Math.floor(mapWidth / 2) - 1), z: 1 },
            { x: Math.min(mapWidth - 2, Math.floor(mapWidth / 2) + 1), z: 1 },
          ]
        : [
            { x: 1, z: Math.max(1, Math.floor(mapHeight / 2) - 1) },
            { x: 1, z: Math.min(mapHeight - 2, Math.floor(mapHeight / 2) + 1) },
          ];
      const npcCoords = npcAnchors.map((anchor) =>
        findNearestFreeFloorTile(grid, anchor, occupiedKeys, floorTiles),
      );
      npcCoords.forEach((pos, idx) => {
        occupiedKeys.add(`${pos.x},${pos.z}`);
        units.push(buildEscortNpcUnit(idx + 1, `Emissário de Prontera #${idx + 1}`, pos, true));
      });
    } else if (contractRuntime.kind === 'rescue') {
      const captiveAnchor: GridCoord = splitVertical
        ? { x: Math.floor(mapWidth / 2), z: Math.max(2, mapHeight - 2) }
        : { x: Math.max(2, mapWidth - 2), z: Math.floor(mapHeight / 2) };
      const captivePos = findNearestFreeFloorTile(
        grid,
        captiveAnchor,
        occupiedKeys,
        floorTiles,
      );
      occupiedKeys.add(`${captivePos.x},${captivePos.z}`);
      units.push(
        buildEscortNpcUnit(1, 'Batedor Cativo', captivePos, false, {
          untargetable: true,
          speed: 5,
          maxPa: 2,
        }),
      );
    }
  }

  for (const u of units) {
    recomputeUnitOverload(u);
  }

  const combatantUnits = units.filter((u) => !u.isEscortNpc);
  const sorted = [...combatantUnits].sort((a, b) => {
    if (b.initiative !== a.initiative) return b.initiative - a.initiative;
    if (b.initMod !== a.initMod) return b.initMod - a.initMod;
    return a.team === 'blue' ? -1 : 1;
  });

  const initiativeOrder = sorted.map((u) => u.id);

  const spawnModeTag =
    spawnMode === 'scattered'
      ? ' · Posições Aleatórias'
      : spawnMode === 'split_random'
        ? ' · Emboscada Dividida'
        : spawnMode === 'manual_deployment'
          ? ' · Posicionamento Tático'
          : '';

  logs.push({
    id: nextId('log'),
    timestamp: formatTimeNow(),
    round: 1,
    actorName: 'Arauto da Arena',
    category: 'system',
    title: `Combate Iniciado (${mapWidth}×${mapHeight}${spawnModeTag})`,
    summary: `Ordem de Iniciativa (AGI×2 + DEX + 1d6): ${sorted
      .map((u) => `${u.name} [${u.initiative}]`)
      .join(' → ')}`,
  });

  if (contractRuntime) {
    logs.push({
      id: nextId('log'),
      timestamp: formatTimeNow(),
      round: 1,
      actorName: 'Ordem de Contrato',
      category: 'system',
      title: contractRuntime.title,
      summary: contractRuntime.objectiveLabel ?? contractRuntime.objectiveText,
    });
  }

  const firstUnit = sorted[0];
  if (firstUnit) {
    firstUnit.hasTakenFirstTurn = true;
    logs.push({
      id: nextId('log'),
      timestamp: formatTimeNow(),
      round: 1,
      actorId: firstUnit.id,
      actorName: firstUnit.name,
      actorTeam: firstUnit.team,
      actorClass: firstUnit.unitClass,
      category: 'system',
      title: `Rodada 1 — Turno de ${firstUnit.name}`,
      summary: `${firstUnit.pa} PA e ${firstUnit.pm}/${firstUnit.maxPm} PM disponíveis.`,
    });
  }

  const initVisuals: VisualEvent[] = [];
  checkPassiveVisionAlerts(units, contractRuntime, 1, logs, initVisuals);

  const initiativePopup: DicePopupEvent = {
    id: nextId('dicepop'),
    kind: 'initiative',
    title: 'Iniciativa (AGI×2 + DEX + 1d6)',
    subtitle: `Ordem de Turnos — Arena ${mapWidth}×${mapHeight}`,
    team: 'system',
    diceLabel: '1d6 + Inic',
    rolledValues: sorted.map((u) => u.initiativeRoll),
    chosenValue: sorted[0]?.initiative ?? 10,
    bonuses: [],
    totalValue: sorted[0]?.initiative ?? 10,
    outcome: 'initiative',
    outcomeText: sorted[0] ? `1º a agir: ${sorted[0].name}` : 'Combate Pronto',
    initiativeEntries: sorted.map((u) => ({
      name: u.name,
      team: u.team,
      roll: u.initiativeRoll,
      mod: u.initMod,
      total: u.initiative,
    })),
  };

  const seedSignature = [
    mapSeed,
    mapWidth,
    mapHeight,
    ...units.map(
      (u) =>
        `${u.draftId}:${u.team}:${u.x},${u.z}:${u.loadout.mainHand}:${u.loadout.armor}:${u.doctrine?.archetypeId ?? ''}`,
    ),
  ].join('|');
  const battleSeed = hashStringToSeed(seedSignature);
  const rngState = createDeterministicRngState(battleSeed);

  const resolvedObjectiveConfig =
    options?.objectiveConfig ??
    (contractRuntime ? resolveObjectiveConfigFromCardOrContract(null, contractRuntime) : null);
  const objectiveRuntime: CombatObjectiveRuntime | null = resolvedObjectiveConfig
    ? buildInitialObjectiveRuntime(resolvedObjectiveConfig, grid, units, contractRuntime)
    : null;

  return {
    state: {
      phase: 'combat',
      mapSize: resolvedMapSize,
      mapWidth,
      mapHeight,
      mapSeed,
      battleSeed,
      rngState,
      biome: options?.biome ?? 'default',
      weather,
      grid,
      units,
      initiativeOrder,
      activeTurnIndex: 0,
      round: 1,
      winner: null,
      logs,
      stats: createInitialStats(units),
      contractRuntime,
      objectiveRuntime,
    },
    visuals: initVisuals,
    sounds: ['dice', 'turn_start'],
    dicePopups: [initiativePopup],
  };
}

function getAoe2x2Coords(
  tx: number,
  tz: number,
  mapWidth: MapSize,
  mapHeight: MapSize = mapWidth,
): GridCoord[] {
  const coords: GridCoord[] = [];
  for (let dz = 0; dz <= 1; dz++) {
    for (let dx = 0; dx <= 1; dx++) {
      const x = tx + dx;
      const z = tz + dz;
      if (x >= 0 && x < mapWidth && z >= 0 && z < mapHeight) {
        coords.push({ x, z });
      }
    }
  }
  return coords;
}

function getAoe3x3CoordsAt(
  cx: number,
  cz: number,
  mapWidth: MapSize,
  includeCenter = true,
  mapHeight: MapSize = mapWidth,
): GridCoord[] {
  const coords: GridCoord[] = [];
  for (let dz = -1; dz <= 1; dz++) {
    for (let dx = -1; dx <= 1; dx++) {
      if (!includeCenter && dx === 0 && dz === 0) continue;
      const x = cx + dx;
      const z = cz + dz;
      if (x >= 0 && x < mapWidth && z >= 0 && z < mapHeight) {
        coords.push({ x, z });
      }
    }
  }
  return coords;
}

function getCardinalAdjacentCoords(
  cx: number,
  cz: number,
  mapWidth: MapSize,
  mapHeight: MapSize = mapWidth,
): GridCoord[] {
  const coords: GridCoord[] = [];
  for (const [dx, dz] of [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ]) {
    const x = cx + dx;
    const z = cz + dz;
    if (x >= 0 && x < mapWidth && z >= 0 && z < mapHeight) {
      coords.push({ x, z });
    }
  }
  return coords;
}

function getGroundPillarCoords(
  ax: number,
  az: number,
  tx: number,
  tz: number,
  count: number,
  grid: TileData[][],
  units: CombatUnit[],
  _mapSize: MapSize,
): GridCoord[] {
  const { width: mapWidth, height: mapHeight } = getGridDimensions(grid);
  const dx = Math.sign(tx - ax);
  const dz = Math.sign(tz - az);
  // Perpendicular orientation for barrier wall
  let perpX = -dz;
  let perpZ = dx;
  if (perpX === 0 && perpZ === 0) {
    perpX = 1;
    perpZ = 0;
  }
  const candidates: GridCoord[] = [{ x: tx, z: tz }];
  for (let step = 1; step <= 2; step++) {
    candidates.push({ x: tx + perpX * step, z: tz + perpZ * step });
    candidates.push({ x: tx - perpX * step, z: tz - perpZ * step });
  }
  const chosen: GridCoord[] = [];
  for (const c of candidates) {
    if (chosen.length >= count) break;
    if (c.x < 0 || c.x >= mapWidth || c.z < 0 || c.z >= mapHeight) continue;
    const tile = grid[c.z][c.x];
    const occupied = units.some((u) => u.alive && u.x === c.x && u.z === c.z);
    if (isTilePassable(tile) && !occupied && !chosen.some((p) => p.x === c.x && p.z === c.z)) {
      chosen.push(c);
    }
  }
  return chosen;
}

function getKihopAllyDamageBonus(attacker: CombatUnit, units: CombatUnit[]): number {
  let maxBonus = 0;
  for (const ally of units) {
    if (!ally.alive || ally.team !== attacker.team || ally.isMonster) continue;
    const lvl = getSkillLevel(ally.skills, 'taekwon_kihop');
    if (lvl > 0) {
      maxBonus = Math.max(maxBonus, lvl * 2);
    }
  }
  return maxBonus;
}

function computeAttackVsUnitNumbers(
  state: GameState,
  attacker: CombatUnit,
  target: CombatUnit,
  skill: SkillDefinition,
  coverLevel: 'none' | 'half' | 'full',
  chosenElement?: ElementType,
) {
  const dist = unitGridDistance(attacker, target);
  const effectiveRange = getEffectiveSkillRange(attacker, skill);
  const attackElement = getEffectiveSkillElement(attacker, skill, chosenElement);
  const isMagicalClass = attacker.profession === 'mage' || attacker.profession === 'acolyte';
  const damageKind = skill.damageKind ?? (isMagicalClass ? 'magic' : 'physical');
  const mainDef = !attacker.isMonster ? MAIN_HAND_WEAPONS[attacker.loadout.mainHand] : null;
  const isReachMeleeWeapon =
    !attacker.isMonster &&
    !attacker.isRangedWeapon &&
    damageKind === 'physical' &&
    Boolean(skill.useWeaponRange || skill.isBasicAttack);
  const isRangedAttack = effectiveRange > 1 && !isReachMeleeWeapon;

  const atkArmor = !attacker.isMonster ? ARMORS[attacker.loadout.armor] : null;
  const defArmor = !target.isMonster ? ARMORS[target.loadout.armor] : null;
  const defOffHand = !target.isMonster ? OFF_HAND_ITEMS[target.loadout.offHand] : null;
  const atkWeatherImmune = Boolean(atkArmor?.immuneToWeatherPenalties);
  const defWeatherImmune = Boolean(defArmor?.immuneToWeatherPenalties);

  const attackerTile = state.grid[attacker.z][attacker.x];
  const targetTile = state.grid[target.z][target.x];
  const attackerHigh = attackerTile.elevation > targetTile.elevation;
  const targetHigh = targetTile.elevation > attackerTile.elevation;

  const isFlank = isFlankingTarget(attacker, target, state.units);
  const engagingTank = getEngagingTank(target, attacker.team, state.units, attacker.id);

  // 1. Attacker Static DC = BASE_ATTACK_DC (17) + effective DEX + Equip DC + Skill Precision + Synergies - Debuffs
  const atkDex = getEffectiveAttr(attacker, 'DEX');
  const atkFor = getEffectiveAttr(attacker, 'FOR');
  const atkInt = getEffectiveAttr(attacker, 'INT');
  const gearDc = attacker.attackDcBonus - attacker.attributes.DEX;
  let attackerDc = BASE_ATTACK_DC + atkDex + gearDc + (skill.skillPrecisionBonus ?? 0);
  const dcParts: string[] = [`${BASE_ATTACK_DC} Base + ${atkDex} DEX`];
  if (gearDc !== 0) dcParts.push(`${gearDc >= 0 ? '+' : ''}${gearDc} Equip/Hab`);
  if (skill.skillPrecisionBonus) dcParts.push(`+${skill.skillPrecisionBonus} Téc`);

  const synergies: string[] = [];

  if (mainDef?.longRangeDcBonus && isRangedAttack && dist >= mainDef.longRangeDcBonus.minDist) {
    attackerDc += mainDef.longRangeDcBonus.dcBonus;
    dcParts.push(`+${mainDef.longRangeDcBonus.dcBonus} Dist≥${mainDef.longRangeDcBonus.minDist}`);
    synergies.push(`Arco Silvestre (+${mainDef.longRangeDcBonus.dcBonus} DC)`);
  }
  if (attacker.status.assistedDcBonus > 0) {
    attackerDc += attacker.status.assistedDcBonus;
    dcParts.push(`+${attacker.status.assistedDcBonus} Cobertura`);
    synergies.push(`Ajudar (+${attacker.status.assistedDcBonus} DC)`);
  }
  if (
    attacker.profession === 'swordsman' &&
    attacker.movedTilesThisTurn >= 3 &&
    !isRangedAttack
  ) {
    attackerDc += 2;
    dcParts.push('+2 Ímpeto');
    synergies.push('Ímpeto de Combate (+2 DC, +6 Dano)');
  }
  if (attacker.profession === 'archer' || attacker.profession === 'gunslinger') {
    const inCover = isAdjacentToCover(state.grid, state.mapSize, attacker.x, attacker.z);
    if (!attacker.hasMovedThisTurn || inCover) {
      attackerDc += 2;
      dcParts.push('+2 Pos. Firme');
      synergies.push('Posição Firme (+2 DC, +4 Dano)');
    }
  }
  if (damageKind === 'magic') {
    if ((attacker.setMagicDcBonus ?? 0) > 0) {
      attackerDc += attacker.setMagicDcBonus!;
      dcParts.push(`+${attacker.setMagicDcBonus} Conjunto`);
      synergies.push(`Sinergia Arcana (+${attacker.setMagicDcBonus} DC Mág)`);
    }
    if (attacker.status.empowered) {
      attackerDc += 2;
      dcParts.push('+2 Canalização');
      synergies.push('Canalização Focada (+2 DC, +8 Dano)');
    }
    if (hasNearbyBulwarkAlly(attacker, state.units, 3)) {
      attackerDc += 2;
      dcParts.push('+2 Falange');
      synergies.push('Falange Abençoada (+2 DC)');
    }
  }
  if (
    (attacker.status.stealthAmbushTurns ?? 0) > 0 &&
    (attacker.status.stealthAmbushDcBonus ?? 0) > 0
  ) {
    const ambushDc = attacker.status.stealthAmbushDcBonus!;
    attackerDc += ambushDc;
    dcParts.push(`+${ambushDc} Emboscada`);
    synergies.push(
      `Emboscada Furtiva (+${ambushDc} DC, +${Math.round((attacker.status.stealthAmbushDmgPct ?? 0) * 100)}% Dano)`,
    );
  }
  if (attacker.status.disarmedTurns > 0) {
    const pen = attacker.status.disarmDcAmount || 3;
    attackerDc -= pen;
    dcParts.push(`-${pen} Desarmado`);
  }
  if (attacker.status.sandBlindTurns > 0 && attacker.status.sandDcPenalty > 0) {
    attackerDc -= attacker.status.sandDcPenalty;
    dcParts.push(`-${attacker.status.sandDcPenalty} Areia`);
  }
  if (attacker.status.blessingDebuffTurns > 0 && attacker.status.blessingDebuffDc > 0) {
    attackerDc -= attacker.status.blessingDebuffDc;
    dcParts.push(`-${attacker.status.blessingDebuffDc} Bênção`);
  }
  if (attacker.status.blindTurns > 0) {
    const blindPen =
      attacker.status.blindDcPenalty && attacker.status.blindDcPenalty > 0
        ? attacker.status.blindDcPenalty
        : 6;
    attackerDc -= blindPen;
    dcParts.push(`-${blindPen} Cego`);
  }
  const atkIgnoresDimLight =
    (!attacker.isMonster && RACE_DEFINITIONS[attacker.race].ignoresDimLight) ||
    Boolean(attacker.ignoresDimLight);
  if (state.weather === 'darkness' && !atkIgnoresDimLight) {
    attackerDc -= 5;
    dcParts.push('-5 Escuridão');
  }
  if (state.weather === 'storm' && isRangedAttack && !atkWeatherImmune) {
    attackerDc -= 3;
    dcParts.push('-3 Tempestade (Ranged)');
  }

  // 2. Defender FLEE & Situational Modifiers
  let fleeMod = 0;
  const situationalNotes: string[] = [];
  const targetStripped = target.status.shieldStrippedTurns > 0;

  // RO Online: sem bônus de cobertura (obstáculos permanecem apenas como bloqueio físico/LoS)
  const coverFleeBonus = 0;

  if (targetHigh) {
    fleeMod += 3;
    situationalNotes.push('Defensor em Elevação (+3 ESQ)');
  }
  if (attackerHigh) {
    fleeMod -= 2;
    situationalNotes.push('Atacante em Elevação (-2 ESQ, +4 Dano)');
  }
  if (isRangedAttack && dist <= 1 && !skill.noMeleeRangedPenalty) {
    fleeMod += 4;
    situationalNotes.push('Disparo Colado em Melee (+4 ESQ alvo)');
  }
  if (!target.isMonster && !isRangedAttack && OFF_HAND_ITEMS[target.loadout.offHand].fleeVsMeleeBonus > 0) {
    const b = OFF_HAND_ITEMS[target.loadout.offHand].fleeVsMeleeBonus;
    fleeMod += b;
    situationalNotes.push(`Mão Sec. Ágil (+${b} ESQ vs Melee)`);
  }
  if (!target.isMonster && isRangedAttack && (defArmor?.rangedFleeBonus ?? 0) > 0) {
    const rb = defArmor!.rangedFleeBonus!;
    fleeMod += rb;
    situationalNotes.push(`Manto do Vento (+${rb} ESQ vs Ranged)`);
  }
  if (target.status.assistedFleeTurns > 0 && target.status.assistedFleeBonus > 0) {
    fleeMod += target.status.assistedFleeBonus;
    situationalNotes.push(`Cobertura Aliada (+${target.status.assistedFleeBonus} ESQ)`);
  }
  if (target.status.concentrateTurns > 0 && target.status.concentrateBonus > 0) {
    fleeMod += target.status.concentrateBonus;
    situationalNotes.push(`Concentrar (+${target.status.concentrateBonus} ESQ)`);
  }
  if (target.status.agiUpTurns > 0 && target.status.agiUpBonus > 0) {
    fleeMod += target.status.agiUpBonus;
    situationalNotes.push(`Aumentar Agilidade (+${target.status.agiUpBonus} ESQ)`);
  }
  if (target.status.agiDownTurns > 0 && target.status.agiDownFlee > 0) {
    fleeMod -= target.status.agiDownFlee;
    situationalNotes.push(`Diminuir Agilidade (-${target.status.agiDownFlee} ESQ)`);
  }
  if ((target.cargoCarriedCount ?? 0) > 0) {
    fleeMod -= 1;
    situationalNotes.push('Carga Pesada: Diminuir Agilidade (-1 AGI / -1 ESQ)');
  }
  if (target.status.coinFlipTurns > 0 && target.status.coinFlipFlee > 0) {
    fleeMod += target.status.coinFlipFlee;
    situationalNotes.push(`Cara ou Coroa (+${target.status.coinFlipFlee} ESQ)`);
  }
  if (target.status.gunslingerPanicTurns > 0 && target.status.gunslingerPanicFlee > 0) {
    fleeMod += target.status.gunslingerPanicFlee;
    situationalNotes.push(`Pânico do Justiceiro (+${target.status.gunslingerPanicFlee} ESQ)`);
  }
  if (!targetStripped && target.status.bulwarkTurns > 0) {
    fleeMod += 2;
    situationalNotes.push('Guarda de Escudo (+2 ESQ)');
  }
  if (!targetStripped && target.status.guardStanceTurns > 0) {
    fleeMod += 2;
    situationalNotes.push('Postura Guardiã (+2 ESQ)');
  }
  if (target.status.dodgingTurns > 0) {
    const dodgeVal = target.status.dodgeFleeAmount || 4;
    fleeMod += dodgeVal;
    situationalNotes.push(`Esquiva/Aparar (+${dodgeVal} ESQ)`);
  }
  if (target.status.camouflagedTurns > 0 && dist > 1) {
    fleeMod += 2;
    situationalNotes.push('Camuflado (+2 ESQ à distância)');
  }
  if (target.status.blessedTurns > 0) {
    fleeMod += 2;
    situationalNotes.push('Abençoado (+2 ESQ)');
  }
  if ((target.status.wardBarrierTurns ?? 0) > 0) {
    fleeMod += 2;
    situationalNotes.push('Barreira (+2 ESQ)');
  }
  if (target.berserkerPassive && target.hp < target.maxHp * 0.5) {
    fleeMod -= 2;
    situationalNotes.push('Fúria Berserker (-2 ESQ)');
  }

  if (isFlank) {
    fleeMod -= 3;
    situationalNotes.push('Flanqueamento (-3 ESQ, -4 RD)');
    synergies.push('Flanqueamento');
  }
  if (target.status.prone) {
    if (!isRangedAttack) {
      fleeMod -= 5;
      situationalNotes.push('Alvo Caído vs Melee (-5 ESQ, -4 RD)');
    } else {
      fleeMod += 4;
      situationalNotes.push('Alvo Caído vs Ranged (+4 ESQ)');
    }
  }
  if (target.status.markedByUnitId) {
    fleeMod -= 3;
    situationalNotes.push('Marcado (-3 ESQ)');
    synergies.push(`Alvo Marcado (+${damageKind === 'magic' ? 8 : 6} Dano)`);
  }
  if (
    engagingTank &&
    (engagingTank.status.bulwarkTurns > 0 ||
      engagingTank.status.unyieldingTurns > 0 ||
      engagingTank.status.fortressTurns > 0 ||
      engagingTank.status.vigorTurns > 0)
  ) {
    synergies.push('Golpe Coordenado (+6 Dano)');
  }

  if (state.weather === 'fog' && !atkWeatherImmune) {
    const rawFog = isRangedAttack ? 5 : 2;
    const adjFog = atkIgnoresDimLight ? Math.max(0, rawFog - 2) : rawFog;
    if (adjFog > 0) {
      fleeMod += adjFog;
      situationalNotes.push(`Neblina Densa (+${adjFog} ESQ)`);
    }
  } else if (state.weather === 'blizzard' && !defWeatherImmune) {
    fleeMod -= 3;
    situationalNotes.push('Nevasca (-3 ESQ)');
  } else if (state.weather === 'cave') {
    fleeMod -= 3;
    situationalNotes.push('Caverna Apertada (-3 ESQ)');
  }

  let statusPenalty = 0;
  if (target.status.stunnedTurns > 0 || (target.status.asleepTurns ?? 0) > 0) statusPenalty += 8;
  if (target.status.blindTurns > 0) statusPenalty += 6;
  if (target.status.rootedTurns > 0) statusPenalty += 5;
  if (target.status.slowedTurns > 0) statusPenalty += 3;
  if (target.status.viscousTurns > 0) statusPenalty += 2;
  if (target.status.bleedTurns > 0 || target.status.poisonTurns > 0 || target.status.burnTurns > 0) {
    statusPenalty += 3;
  }
  if (target.status.fearedTurns > 0) statusPenalty += 3;

  if (statusPenalty > 0) {
    const reduction = target.isMonster ? 0 : AMULETS[target.loadout.amulet].statusPenaltyReduction;
    const netStatusPen = Math.max(0, statusPenalty - reduction);
    fleeMod -= netStatusPen;
    situationalNotes.push(
      `Penalidade de Status (-${netStatusPen} ESQ${reduction > 0 ? `, Colar -${reduction}` : ''})`,
    );
  }
  if ((target.status.evasionDebuffTurns ?? 0) > 0 && (target.status.evasionDebuffAmount ?? 0) > 0) {
    fleeMod -= target.status.evasionDebuffAmount!;
    situationalNotes.push(`Gesto Zombeteiro (-${target.status.evasionDebuffAmount} ESQ)`);
  }

  const autoFailReason =
    target.status.paralyzedTurns > 0
      ? 'Paralisado/Congelado'
      : target.status.petrifiedTurns > 0
        ? 'Petrificado'
        : undefined;

  const zeroedFlee = (target.status.zeroFleeTurns ?? 0) > 0;
  if (zeroedFlee) {
    situationalNotes.push('Esquiva Zerada (Vento)');
  }
  const defenderFleeTotal = zeroedFlee ? 0 : target.baseFlee + fleeMod;

  let hitChancePct = 100;
  if (!autoFailReason) {
    const neededToDodge = attackerDc - defenderFleeTotal;
    const clampedMissThreshold = Math.min(21, Math.max(2, neededToDodge));
    const hitFaces = Math.min(19, Math.max(1, clampedMissThreshold - 1));
    hitChancePct = Math.round((hitFaces / 20) * 100);
  }

  // 3. Raw Damage Preview
  let rawDamage = 0;
  if (skill.flatMonsterDamage !== undefined) {
    const enemyDmgMult = attacker.isMonster ? ENEMY_DAMAGE_MULTIPLIER : 1;
    rawDamage = Math.round(skill.flatMonsterDamage * (attacker.damageScale ?? 1) * enemyDmgMult);
    if (attacker.berserkerPassive && attacker.hp < attacker.maxHp * 0.5 && !isRangedAttack) {
      rawDamage += Math.round(6 * enemyDmgMult);
      synergies.push(`Fúria Berserker (+${Math.round(6 * enemyDmgMult)} Dano)`);
    }
    if (attackerHigh) rawDamage += 4;
  } else if (damageKind === 'magic') {
    const mult = skill.powerStatMultiplier ?? 2.5;
    rawDamage =
      Math.floor(atkInt * mult) +
      attacker.magicGearDamage +
      (skill.bonusFlatDamage ?? 0) +
      (skill.skillPowerBonus ?? 0);
    if (attackElement === 'Fogo' && (attacker.setFireMagicDamageBonus ?? 0) > 0) {
      rawDamage += attacker.setFireMagicDamageBonus!;
      synergies.push(`Sinergia Ígnea (+${attacker.setFireMagicDamageBonus} Dano Fogo)`);
    }
    if (attacker.status.empowered) rawDamage += 8;
  } else {
    const isSupportBlunt = Boolean(skill.isBasicAttack && mainDef?.isSupportItem);
    const statKey =
      skill.powerStatOverride ??
      (isSupportBlunt
        ? 'FOR'
        : mainDef?.powerStatOverride ??
          (attacker.isRangedWeapon && isRangedAttack
            ? 'DEX'
            : attacker.profession === 'thief' && mainDef?.weaponCategory === 'dagger_1h'
              ? 'AGI'
              : 'FOR'));
    const statVal =
      !skill.powerStatOverride && !isSupportBlunt && mainDef?.useBestOfForAgi
        ? Math.max(atkFor, getEffectiveAttr(attacker, 'AGI'))
        : statKey === 'FOR'
          ? atkFor
          : statKey === 'DEX'
            ? atkDex
            : statKey === 'INT'
              ? atkInt
              : getEffectiveAttr(attacker, statKey);
    const mult =
      skill.powerStatMultiplier ??
      (isSupportBlunt ? 2.0 : attacker.isRangedWeapon && isRangedAttack ? 2.1 : 3.0);
    const baseWeapon = isSupportBlunt ? 6 : attacker.weaponDamage;
    rawDamage =
      Math.floor(statVal * mult) +
      baseWeapon +
      (skill.skillPowerBonus ?? 0);

    if (mainDef?.doubleForOnHighOrProne && (attackerHigh || target.status.prone)) {
      const bonusForDmg = Math.floor(atkFor * mult);
      rawDamage += bonusForDmg;
      synergies.push(`Machado Meia-Lua (2× FOR +${bonusForDmg})`);
    }

    if (
      (attacker.profession === 'archer' || attacker.profession === 'gunslinger') &&
      isRangedAttack &&
      (!attacker.hasMovedThisTurn ||
        isAdjacentToCover(state.grid, state.mapSize, attacker.x, attacker.z))
    ) {
      rawDamage += 2;
    }
    if (attacker.profession === 'swordsman' && !isRangedAttack && attacker.movedTilesThisTurn >= 3) {
      rawDamage += 6;
    }
    if (!isRangedAttack && attacker.status.furiousBonusDamage > 0) {
      rawDamage += attacker.status.furiousBonusDamage;
      synergies.push(`Fúria (+${attacker.status.furiousBonusDamage} Dano)`);
    }
    if (attacker.status.warcryTurns > 0 && attacker.status.warcryDmgBonus > 0) {
      rawDamage += attacker.status.warcryDmgBonus;
      synergies.push(`Grito de Guerra (+${attacker.status.warcryDmgBonus} Dano)`);
    }
    if (attacker.status.coinFlipTurns > 0 && attacker.status.coinFlipDmg > 0) {
      rawDamage += attacker.status.coinFlipDmg;
      synergies.push(`Cara ou Coroa (+${attacker.status.coinFlipDmg} Dano)`);
    }
    if (attacker.status.tempImbueTurns > 0 && attacker.status.tempImbueBonusDmg > 0) {
      rawDamage += attacker.status.tempImbueBonusDmg;
      synergies.push(`Encanto ${attacker.status.tempImbueElement ?? ''} (+${attacker.status.tempImbueBonusDmg} Dano)`);
    }
    const kihopBonus = getKihopAllyDamageBonus(attacker, state.units);
    if (kihopBonus > 0) {
      rawDamage += kihopBonus;
      synergies.push(`Kihop (+${kihopBonus} Dano)`);
    }
    if (attackerHigh) rawDamage += 4;

    if (skill.damageMultiplier && skill.damageMultiplier !== 1) {
      rawDamage = Math.round(rawDamage * skill.damageMultiplier);
    }
    if (skill.bonusFlatDamage) {
      rawDamage += skill.bonusFlatDamage;
    }
  }

  if (attacker.isMonster && skill.flatMonsterDamage === undefined && rawDamage > 0) {
    rawDamage = Math.round(rawDamage * ENEMY_DAMAGE_MULTIPLIER);
  }

  if (
    (attacker.status.stealthAmbushTurns ?? 0) > 0 &&
    (attacker.status.stealthAmbushDmgPct ?? 0) > 0
  ) {
    rawDamage = Math.round(rawDamage * (1 + attacker.status.stealthAmbushDmgPct!));
  }
  if (skill.flankOrStatusDoubleDamage && (isFlank || unitHasAnyNegativeStatus(target))) {
    rawDamage *= 2;
    synergies.push('Emboscada Letal (×2 Dano)');
  }
  if (skill.flankOrStatusFlatBonus && (isFlank || unitHasAnyNegativeStatus(target))) {
    rawDamage += skill.flankOrStatusFlatBonus;
    synergies.push(`Emboscada (+${skill.flankOrStatusFlatBonus} Dano)`);
  }
  if (skill.doubleBelowHalfHp && target.hp < target.maxHp * 0.5) {
    rawDamage *= 2;
    synergies.push('Execução <50% PV (×2 Dano)');
  }
  if (skill.freezeIfTargetSlowed && target.status.slowedTurns > 0) {
    synergies.push('Combo Glacial: Alvo Lento será Congelado!');
  }

  if (target.status.markedByUnitId) {
    rawDamage += damageKind === 'magic' ? 8 : 6;
  }
  if (
    engagingTank &&
    (engagingTank.status.bulwarkTurns > 0 ||
      engagingTank.status.unyieldingTurns > 0 ||
      engagingTank.status.fortressTurns > 0 ||
      engagingTank.status.vigorTurns > 0)
  ) {
    rawDamage += 6;
  }

  if (!attacker.isMonster) {
    const atkAmulet = AMULETS[attacker.loadout.amulet];
    if (atkAmulet.elementalAffinity === attackElement) {
      rawDamage += atkAmulet.elementalDamageBonus;
    }
  }
  if (state.weather === 'blizzard') {
    if (attackElement === 'Fogo') rawDamage = Math.max(1, rawDamage - 8);
    if (attackElement === 'Água') rawDamage += 6;
  } else if (state.weather === 'sunny') {
    if (attackElement === 'Fogo') rawDamage += 6;
    if (attackElement === 'Água') rawDamage = Math.max(1, rawDamage - 4);
  } else if (state.weather === 'storm') {
    if (attackElement === 'Vento') rawDamage += 4;
  }

  // 4. RD & Elemental Multiplier
  const baseElemMult = getElementMultiplier(attackElement, target.element);
  const elemMult =
    attackElement === 'Sagrado' && target.holyVulnerabilityMult
      ? Math.max(baseElemMult, target.holyVulnerabilityMult)
      : baseElemMult;
  const amuletResistMult =
    !target.isMonster && AMULETS[target.loadout.amulet].elementalAffinity === attackElement
      ? 0.75
      : 1.0;

  let effectiveRd = 0;
  if (damageKind === 'magic') {
    const blessedBonus = target.status.blessedTurns > 0 ? target.status.blessedMagicRd : 0;
    const magicShieldBonus =
      target.status.magicShieldTurns > 0 ? target.status.magicShieldRdBonus : 0;
    const wardBarrierBonus = (target.status.wardBarrierTurns ?? 0) > 0 ? 3 : 0;
    if (wardBarrierBonus > 0) {
      situationalNotes.push('Barreira (+3 RD Mág)');
    }
    const blockRdBonus =
      (target.status.blockRdTurns ?? 0) > 0 && !target.status.blockPhysicalOnly
        ? (target.status.blockRdBonus ?? 0)
        : 0;
    if (blockRdBonus > 0) {
      situationalNotes.push(`Bloqueio (+${blockRdBonus} RD Mág)`);
    }
    const debuffRd =
      target.status.blessingDebuffTurns > 0 ? target.status.blessingDebuffRd : 0;
    const thermalBonus =
      (attackElement === 'Fogo' || attackElement === 'Água')
        ? (defArmor?.fireIceRdBonus ?? 0)
        : 0;
    const fireOnlyRd = attackElement === 'Fogo' ? (defArmor?.fireRdBonus ?? 0) : 0;
    if (thermalBonus > 0) {
      situationalNotes.push(`Brigantina Térmica (+${thermalBonus} RD Fogo/Água)`);
    }
    if (fireOnlyRd > 0) {
      situationalNotes.push(`${defArmor?.name ?? 'Veste'} (+${fireOnlyRd} RD Fogo)`);
    }
    effectiveRd = Math.max(
      0,
      target.magicRd +
        blessedBonus +
        magicShieldBonus +
        wardBarrierBonus +
        blockRdBonus +
        thermalBonus +
        fireOnlyRd -
        debuffRd,
    );
  } else if (skill.ignoresPhysicalRd) {
    effectiveRd = 0;
    situationalNotes.push('Zera RD Física');
  } else {
    const auraRd = getAuraPhysicalRdBonus(target, state.units);
    const shieldLoss =
      !target.isMonster && (target.status.paralyzedTurns > 0 || targetStripped)
        ? target.shieldRd
        : 0;
    const armorRangedRd = isRangedAttack ? (defArmor?.rangedRdBonus ?? 0) : 0;
    const shieldRangedRd =
      isRangedAttack && !targetStripped && target.status.paralyzedTurns === 0
        ? (defOffHand?.rangedRdBonus ?? 0)
        : 0;
    const setRangedRd = isRangedAttack ? (target.setRangedRdBonus ?? 0) : 0;
    const thermalBonus =
      attackElement === 'Fogo' || attackElement === 'Água'
        ? (defArmor?.fireIceRdBonus ?? 0)
        : 0;
    const fireOnlyRd = attackElement === 'Fogo' ? (defArmor?.fireRdBonus ?? 0) : 0;
    if (armorRangedRd > 0) situationalNotes.push(`Couraça Anti-Projétil (+${armorRangedRd} RD)`);
    if (shieldRangedRd > 0) situationalNotes.push(`${defOffHand?.name ?? 'Escudo'} (+${shieldRangedRd} RD Ranged)`);
    if (setRangedRd > 0) situationalNotes.push(`Sinergia de Conjunto (+${setRangedRd} RD Ranged)`);
    if (thermalBonus > 0) situationalNotes.push(`Brigantina Térmica (+${thermalBonus} RD)`);
    if (fireOnlyRd > 0) situationalNotes.push(`${defArmor?.name ?? 'Veste'} (+${fireOnlyRd} RD Fogo)`);

    effectiveRd = Math.max(
      0,
      target.physicalRd -
        shieldLoss +
        auraRd.total +
        armorRangedRd +
        shieldRangedRd +
        setRangedRd +
        thermalBonus +
        fireOnlyRd,
    );
    if (target.status.petrifiedTurns > 0) effectiveRd += 30;
    if (target.status.stunnedTurns > 0 || (target.status.asleepTurns ?? 0) > 0) {
      effectiveRd = Math.floor(effectiveRd * 0.5);
    }
    if (isFlank) effectiveRd = Math.max(0, effectiveRd - 4);
    if (target.status.prone && !isRangedAttack) effectiveRd = Math.max(0, effectiveRd - 4);
    if (skill.rdSubtraction) {
      effectiveRd = Math.max(0, effectiveRd - skill.rdSubtraction);
      situationalNotes.push(`Golpe Perfurante (-${skill.rdSubtraction} RD)`);
    }
    if (mainDef?.ignoreFlatRd && mainDef.ignoreFlatRd > 0) {
      effectiveRd = Math.max(0, effectiveRd - mainDef.ignoreFlatRd);
      situationalNotes.push(`${mainDef.name} (-${mainDef.ignoreFlatRd} RD)`);
    }
    if ((attacker.setIgnorePhysicalRd ?? 0) > 0) {
      effectiveRd = Math.max(0, effectiveRd - attacker.setIgnorePhysicalRd!);
      situationalNotes.push(`Sinergia de Conjunto (-${attacker.setIgnorePhysicalRd} RD)`);
    }
    const isUndeadOrShadow =
      target.unitClass === 'skeleton' ||
      target.monsterSubclass === 'espectro_sombrio' ||
      target.element === 'Sombrio';
    if (mainDef?.ignoreRdVsUndeadShadow && isUndeadOrShadow) {
      effectiveRd = 0;
      situationalNotes.push('Maça Radiante (Ignora RD vs Morto-Vivo/Sombrio)');
    }
    const weaponIgnorePct = mainDef?.passiveIgnoreRdPct ?? 0;
    const combinedIgnorePct = Math.max(skill.ignoreRdPct ?? 0, weaponIgnorePct);
    if (combinedIgnorePct > 0) {
      effectiveRd = Math.floor(effectiveRd * (1 - combinedIgnorePct));
      situationalNotes.push(`Penetração (-${Math.round(combinedIgnorePct * 100)}% RD)`);
    }
  }

  const critMultiplier =
    mainDef?.critMultiplier && damageKind === 'physical'
      ? isFlank
        ? mainDef.critMultiplier
        : Math.max(1.5, mainDef.critMultiplier - 1.0)
      : 1.5;
  const critRollThreshold =
    1 + (damageKind === 'physical' ? (mainDef?.critMarginBonus ?? 0) : 0);

  const weaponMultiHit =
    skill.isBasicAttack && mainDef?.doubleBasicShotWithReload ? 2 : 1;
  const hitCount = Math.max(skill.multiHitCount ?? 1, weaponMultiHit);

  const assumptioMult =
    (target.status.assumptioTurns ?? 0) > 0 && (target.status.assumptioReductionPct ?? 0) > 0
      ? Math.max(0.1, 1 - target.status.assumptioReductionPct!)
      : 1;
  if (assumptioMult < 1) {
    situationalNotes.push(
      `Assumptio (-${Math.round((target.status.assumptioReductionPct ?? 0) * 100)}% dano)`,
    );
  }

  let expectedSingleMin = 0;
  let expectedSingleMax = 0;
  let expectedSingleAvg = 0;
  let minFloorApplied = false;

  if (autoFailReason) {
    const isParalyzedMelee = target.status.paralyzedTurns > 0 && !isRangedAttack;
    const dodgeImpact = computeDodgeDamageMultiplier(10, autoFailReason, isParalyzedMelee);
    const afterElem = Math.max(
      0,
      Math.round(
        rawDamage * (isParalyzedMelee ? critMultiplier : 1.0) * dodgeImpact.mult * elemMult * amuletResistMult,
      ),
    );
    const res = applyRdWithMinimumFloor(afterElem, effectiveRd);
    const afterAssumptio =
      assumptioMult < 1 && res.finalDamage > 0
        ? Math.max(1, Math.round(res.finalDamage * assumptioMult))
        : res.finalDamage;
    expectedSingleMin = afterAssumptio;
    expectedSingleMax = afterAssumptio;
    expectedSingleAvg = afterAssumptio;
    minFloorApplied = res.minFloorApplied;
  } else {
    let sumHitDmg = 0;
    let hitRollCount = 0;
    expectedSingleMin = Infinity;
    expectedSingleMax = 0;
    for (let r = 1; r <= 19; r++) {
      const rollDodge = r + defenderFleeTotal;
      const rollHits = r === 1 || rollDodge < attackerDc;
      if (!rollHits) continue;
      const rollCrit = r === 1 || r <= critRollThreshold;
      const margin = attackerDc - rollDodge;
      const dodgeImpact = computeDodgeDamageMultiplier(margin, undefined, rollCrit);
      const afterElem = Math.max(
        0,
        Math.round(
          rawDamage * (rollCrit ? critMultiplier : 1.0) * dodgeImpact.mult * elemMult * amuletResistMult,
        ),
      );
      const res = applyRdWithMinimumFloor(afterElem, effectiveRd);
      const afterAssumptio =
        assumptioMult < 1 && res.finalDamage > 0
          ? Math.max(1, Math.round(res.finalDamage * assumptioMult))
          : res.finalDamage;
      if (afterAssumptio < expectedSingleMin) expectedSingleMin = afterAssumptio;
      if (afterAssumptio > expectedSingleMax) expectedSingleMax = afterAssumptio;
      sumHitDmg += afterAssumptio;
      hitRollCount += 1;
      if (res.minFloorApplied) minFloorApplied = true;
    }
    if (hitRollCount === 0) {
      expectedSingleMin = 0;
      expectedSingleMax = 0;
      expectedSingleAvg = 0;
    } else {
      expectedSingleAvg = Math.round(sumHitDmg / hitRollCount);
    }
  }

  let expectedDamage = expectedSingleAvg * hitCount;
  let expectedDamageMin = expectedSingleMin * hitCount;
  let expectedDamageMax = expectedSingleMax * hitCount;
  if (
    skill.flatMonsterDamage !== undefined &&
    skill.flatMonsterDamage > 0 &&
    skill.flatMonsterDamageMin !== undefined &&
    skill.flatMonsterDamageMax !== undefined &&
    expectedDamage > 0
  ) {
    const minRatio = skill.flatMonsterDamageMin / skill.flatMonsterDamage;
    const maxRatio = skill.flatMonsterDamageMax / skill.flatMonsterDamage;
    expectedDamageMin = Math.max(1, Math.round(expectedDamageMin * minRatio));
    expectedDamageMax = Math.max(expectedDamageMin, Math.round(expectedDamageMax * maxRatio));
  }

  return {
    dist,
    effectiveRange,
    attackElement,
    damageKind,
    isRangedAttack,
    attackerHigh,
    isFlank,
    engagingTank,
    attackerDc,
    dcParts,
    defenderFleeTotal,
    fleeMod,
    coverFleeBonus,
    autoFailReason,
    hitChancePct,
    rawDamage,
    elemMult,
    amuletResistMult,
    assumptioMult,
    effectiveRd,
    expectedDamage,
    expectedDamageMin,
    expectedDamageMax,
    minFloorApplied,
    hitCount,
    critMultiplier,
    critRollThreshold,
    situationalNotes,
    synergies,
  };
}

export function getSkillPreview(
  state: GameState,
  attacker: CombatUnit,
  skill: SkillDefinition,
  tx: number,
  tz: number,
  options?: SkillExecutionOptions,
): SkillPreview {
  const effectiveRange = getEffectiveSkillRange(attacker, skill);
  const effectivePmCost = getEffectiveSkillPmCost(attacker, skill, Boolean(options?.inRunMode));
  const invalid = (reason: string): SkillPreview => ({
    valid: false,
    reasonIfInvalid: reason,
    distance: unitToTileDistance(attacker, { x: tx, z: tz }),
    coverLevel: 'none',
    coverFleeBonus: 0,
    attackerDc: BASE_ATTACK_DC + attacker.attackDcBonus,
    defenderFleeTotal: 0,
    hitChancePct: 0,
    effectiveRd: 0,
    elementMultiplier: 1,
    isFlanking: false,
    situationalNotes: [],
    synergies: [],
    expectedDamageText: '-',
  });

  if (
    attacker.status.stunnedTurns > 0 ||
    (attacker.status.asleepTurns ?? 0) > 0 ||
    attacker.status.paralyzedTurns > 0 ||
    attacker.status.petrifiedTurns > 0
  ) {
    return invalid(
      (attacker.status.asleepTurns ?? 0) > 0
        ? 'Dormindo: unidade incapacitada neste turno'
        : 'Unidade incapacitada neste turno',
    );
  }
  const isAllowedWhileSilenced =
    Boolean(skill.isBasicAttack) ||
    Boolean(skill.isStandUpAction) ||
    Boolean(skill.isReloadAction) ||
    skill.id === 'dodge' ||
    skill.id === 'maneuver_dodge' ||
    skill.id === 'maneuver_sprint';
  if ((attacker.status.silencedTurns ?? 0) > 0 && !isAllowedWhileSilenced) {
    return invalid('Silenciado: habilidades ativas bloqueadas neste turno');
  }
  if (attacker.status.hiddenTurns > 0) {
    return invalid('Oculto: não pode atacar ou usar habilidades enquanto escondido');
  }
  if (skill.isStandUpAction && !attacker.status.prone) {
    return invalid('A unidade já está de pé');
  }
  if (skill.isReloadAction && !attacker.needsReload) {
    return invalid('Arma já está carregada');
  }
  if (skill.consumesAllMove && !attacker.freeMoveAvailable && attacker.moveTilesLeft <= 0) {
    return invalid('Requer pontos de movimento disponíveis neste turno');
  }
  // Strict rule: Regular monsters can perform at most 1 action (Attack, Skill, or Maneuver) per turn.
  // MVPs (isBoss) can perform up to 1 Basic Attack + 1 Skill per turn (in either order).
  if (attacker.isMonster && !attacker.isBoss && attacker.usedMonsterActionThisTurn) {
    return invalid('Monstros podem realizar apenas 1 ação (ataque, habilidade ou manobra) por turno');
  }
  if (skill.isBasicAttack && attacker.usedBasicAttackThisTurn) {
    return invalid('Limite: apenas 1 ataque básico ou habilidade de dano por turno');
  }
  if (skill.exclusiveWithBasicAttack && attacker.usedBasicAttackThisTurn) {
    return invalid('Limite: apenas 1 ataque básico ou habilidade de dano por turno');
  }
  if (
    attacker.status.preparedReaction &&
    (skill.isBasicAttack || skill.category === 'class_skill' || skill.category === 'monster')
  ) {
    return invalid('Em postura Preparar: não pode atacar nem usar habilidades neste turno');
  }
  if (
    attacker.isMonster &&
    attacker.isBoss &&
    !skill.isBasicAttack &&
    !skill.isStandUpAction &&
    !skill.isReloadAction &&
    attacker.usedMonsterSpecialSkillThisTurn
  ) {
    return invalid('Limite de MVP: 1 Habilidade + 1 Ataque Básico por turno');
  }
  if (attacker.pa < skill.paCost) {
    return invalid(`Requer ${skill.paCost} PA (restam ${attacker.pa} PA)`);
  }
  if (attacker.pm < effectivePmCost) {
    return invalid(`PM insuficiente (${attacker.pm}/${effectivePmCost} PM)`);
  }
  if (options?.inRunMode && skill.goldCostInRun && (options.runGold ?? 0) < skill.goldCostInRun) {
    return invalid(`Requer ${skill.goldCostInRun} Ouro (possui ${options.runGold ?? 0})`);
  }
  if (skill.paCost >= 2 && attacker.status.fearedTurns > 0) {
    return invalid('Amedrontado: não pode usar habilidades de 2+ PA');
  }
  if (skill.sacrificeHpCost && attacker.hp <= skill.sacrificeHpCost) {
    return invalid(`PV insuficiente para sacrificar ${skill.sacrificeHpCost} PV`);
  }
  if (skill.requiresHpBelowPct && attacker.hp >= attacker.maxHp * skill.requiresHpBelowPct) {
    return invalid(`Disponível apenas abaixo de ${Math.round(skill.requiresHpBelowPct * 100)}% PV`);
  }
  if (skill.minRoundToUse && state.round < skill.minRoundToUse) {
    return invalid(`Disponível a partir da Rodada ${skill.minRoundToUse} (atual: ${state.round})`);
  }
  if (
    skill.selfDestructHpPct !== undefined &&
    attacker.hp > Math.ceil((attacker.maxHp * skill.selfDestructHpPct) / 100)
  ) {
    return invalid(`Disponível apenas com PV ≤ ${skill.selfDestructHpPct}%`);
  }
  if (!attacker.isMonster && skill.requiresWeaponCategories && skill.requiresWeaponCategories.length > 0) {
    const curCat = MAIN_HAND_WEAPONS[attacker.loadout.mainHand]?.weaponCategory;
    if (!curCat || !skill.requiresWeaponCategories.includes(curCat)) {
      return invalid('Requer outra categoria de arma equipada');
    }
  }
  if (
    attacker.needsReload &&
    !skill.isReloadAction &&
    attacker.isRangedWeapon &&
    (skill.isBasicAttack || (skill.damageKind === 'physical' && effectiveRange > 1))
  ) {
    return invalid('Sem munição! Use Recarregar (1 PA)');
  }
  const cd = attacker.cooldowns[skill.id] ?? 0;
  if (cd > 0) {
    return invalid(`Em recarga (${cd} turno${cd > 1 ? 's' : ''})`);
  }

  const activeTaunter = getActiveTaunter(state, attacker);
  if (activeTaunter) {
    const allowedWhileTauntedSelf =
      Boolean(skill.isStandUpAction) ||
      Boolean(skill.isReloadAction) ||
      (Boolean(skill.grantsFullMove) &&
        gridDistance(attacker, activeTaunter) > Math.max(1, attacker.weaponRange));
    if (
      (skill.targetType === 'self' && !allowedWhileTauntedSelf) ||
      skill.targetType === 'tile_barrier' ||
      skill.targetType === 'ground_pillars' ||
      skill.targetType === 'area_3x3_ally' ||
      skill.targetType === 'ally' ||
      skill.targetType === 'self_or_ally'
    ) {
      return invalid(`Provocado: foque apenas em ${activeTaunter.name}`);
    }
  }

  const { width: mapW, height: mapH } = getGridDimensions(state.grid);
  const dist = unitToTileDistance(attacker, { x: tx, z: tz });
  const losOrigin = getClosestFootprintTile(attacker, { x: tx, z: tz });

  // 1. Tile Barrier (Escudo Sagrado / Angelus)
  if (skill.targetType === 'tile_barrier') {
    if (!options?.ignoreRangeCheck && !isCoordWithinAttackRange(attacker, tx, tz, effectiveRange)) {
      return invalid(`Fora do alcance (${dist}/${effectiveRange})`);
    }
    const tile = state.grid[tz]?.[tx];
    if (!tile || !isTilePassable(tile)) return invalid('Casela bloqueada');
    const barrierTiles: GridCoord[] = [{ x: tx, z: tz }];
    if ((skill.skillLevel ?? 1) >= 3) {
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = tx + dx;
        const nz = tz + dz;
        if (nx >= 0 && nx < mapW && nz >= 0 && nz < mapH) {
          barrierTiles.push({ x: nx, z: nz });
        }
      }
    }
    return {
      valid: true,
      aoeTiles: barrierTiles,
      distance: dist,
      coverLevel: 'none',
      coverFleeBonus: 0,
      attackerDc: 0,
      defenderFleeTotal: 0,
      hitChancePct: 100,
      effectiveRd: 0,
      elementMultiplier: 1,
      isFlanking: false,
      situationalNotes: [`Bloqueia 100% dos ataques à distância por ${skill.placesSacredBarrierTurns ?? 1}t`],
      synergies: ['Escudo Sagrado'],
      expectedDamageText: `Barreira (${barrierTiles.length} casela${barrierTiles.length > 1 ? 's' : ''})`,
    };
  }

  // 2. Dash Tile (Recuar & Corrida & Salto & Teleporte)
  if (skill.targetType === 'dash_tile') {
    if (skill.isTeleportTile) {
      const tpRange = skill.dashRange ?? effectiveRange;
      const anchorDist = Math.abs(tx - attacker.x) + Math.abs(tz - attacker.z);
      if (anchorDist === 0 || anchorDist > tpRange) {
        return invalid(`Selecione casela livre em até ${tpRange} caselas`);
      }
      if (
        !canFootprintFitAt(state.grid, mapW, mapH, state.units, attacker, tx, tz, {
          forStop: true,
        })
      ) {
        return invalid('Destino bloqueado ou sem espaço livre');
      }
      if (activeTaunter) {
        const curTauntDist = gridDistance(attacker, activeTaunter);
        const nextTauntDist = gridDistance({ ...attacker, x: tx, z: tz }, activeTaunter);
        if (nextTauntDist > curTauntDist) {
          return invalid(`Provocado: deve aproximar-se de ${activeTaunter.name}`);
        }
      }
      return {
        valid: true,
        aoeTiles: [{ x: tx, z: tz }],
        distance: anchorDist,
        coverLevel: 'none',
        coverFleeBonus: 0,
        attackerDc: 0,
        defenderFleeTotal: 0,
        hitChancePct: 100,
        effectiveRd: 0,
        elementMultiplier: 1,
        isFlanking: false,
        situationalNotes: [`Teleporte instantâneo até ${tpRange} caselas (ignora obstáculos e reações)`],
        synergies: [skill.name],
        expectedDamageText: `Teleportar (${anchorDist}q)`,
      };
    }
    if (dist === 0 || dist > (skill.dashRange ?? effectiveRange)) {
      return invalid(`Selecione casela em linha reta até ${skill.dashRange ?? effectiveRange} caselas`);
    }
    const dx = tx - attacker.x;
    const dz = tz - attacker.z;
    if (dx !== 0 && dz !== 0) {
      return invalid('O deslocamento deve ser em linha reta ortogonal');
    }
    const line = getLineCoords(attacker.x, attacker.z, tx, tz, dist, mapW, mapH);
    if (line.length === 0) return invalid('Trajeto inválido');
    const destTile = state.grid[tz]?.[tx];
    if (!destTile || !isTilePassableForUnit(destTile, attacker)) return invalid('Destino bloqueado');

    const destOccupant = isTileOccupiedByUnit(tx, tz, state.units, attacker.id);
    if (skill.isBackwardLeap && destOccupant) {
      return invalid('Casela ocupada');
    }
    if (skill.isDashCollision && destOccupant && destOccupant.team === attacker.team) {
      return invalid('Não pode colidir em aliado');
    }
    // Intermediate tiles: Corrida & Salto leaps over low obstacles/pits; Recuar requires passable ground
    for (let i = 0; i < line.length - 1; i++) {
      const c = line[i];
      const intermediateTile = state.grid[c.z][c.x];
      const canPassIntermediate = skill.isDashCollision
        ? isTileFlyableOver(intermediateTile)
        : isTilePassableForUnit(intermediateTile, attacker);
      if (!canPassIntermediate) return invalid('Trajeto bloqueado por obstáculo alto');
      if (isTileOccupiedByUnit(c.x, c.z, state.units, attacker.id)) {
        return invalid('Trajeto bloqueado por outra unidade');
      }
    }

    if (activeTaunter) {
      if (skill.isBackwardLeap) {
        return invalid(`Provocado: não pode recuar de ${activeTaunter.name}`);
      }
      if (skill.isDashCollision && destOccupant && destOccupant.team !== attacker.team) {
        if (destOccupant.id !== activeTaunter.id) {
          return invalid(`Provocado: deve colidir apenas em ${activeTaunter.name}`);
        }
      } else {
        const curTauntDist = gridDistance(attacker, activeTaunter);
        const nextTauntDist = gridDistance({ x: tx, z: tz }, activeTaunter);
        if (nextTauntDist >= curTauntDist) {
          return invalid(`Provocado: deve avançar na direção de ${activeTaunter.name}`);
        }
      }
    }

    if (skill.isDashCollision && destOccupant && destOccupant.team !== attacker.team) {
      if (isUnitUntargetable(destOccupant)) return invalid('Alvo inalvejável');
      if (destOccupant.status.hiddenTurns > 0) return invalid('Alvo oculto');
      if (line.length >= 2) {
        const stopCoord = line[line.length - 2];
        if (
          !isTilePassable(state.grid[stopCoord.z][stopCoord.x]) ||
          isTileOccupiedByUnit(stopCoord.x, stopCoord.z, state.units, attacker.id)
        ) {
          return invalid('Sem espaço livre antes do alvo para colisão');
        }
      }
      const calc = computeAttackVsUnitNumbers(state, attacker, destOccupant, skill, 'none');
      return {
        valid: true,
        targetUnit: destOccupant,
        aoeTiles: line,
        distance: dist,
        coverLevel: 'none',
        coverFleeBonus: 0,
        attackerDc: calc.attackerDc,
        defenderFleeTotal: calc.defenderFleeTotal,
        hitChancePct: calc.hitChancePct,
        effectiveRd: calc.effectiveRd,
        elementMultiplier: calc.elemMult,
        isFlanking: false,
        situationalNotes: ['Investida com colisão + Empurrão 1 casela'],
        synergies: calc.synergies,
        expectedDamageText: `Colisão ${calc.rawDamage} · Empurra 1`,
        expectedDamageAvg: calc.expectedDamage,
        expectedDamageMin: calc.expectedDamageMin,
        expectedDamageMax: calc.expectedDamageMax,
      };
    }

    return {
      valid: true,
      aoeTiles: line,
      distance: dist,
      coverLevel: 'none',
      coverFleeBonus: 0,
      attackerDc: 0,
      defenderFleeTotal: 0,
      hitChancePct: 100,
      effectiveRd: 0,
      elementMultiplier: 1,
      isFlanking: false,
      situationalNotes: [skill.isBackwardLeap ? 'Salto ágil sem provocar penalidades' : 'Avanço em linha reta'],
      synergies: [skill.name],
      expectedDamageText: `Mover ${dist} casela${dist > 1 ? 's' : ''}`,
    };
  }

  // 3. Self AoE 3x3 (expands around full footprint for 2x2/3x3 units)
  if (skill.targetType === 'area_3x3_self') {
    const aoeTiles = getSurroundingRingCoordsForUnit(attacker, mapW, mapH, false);
    const inSelfOrRing =
      unitOccupiesTile(attacker, tx, tz) || aoeTiles.some((c) => c.x === tx && c.z === tz);
    if (!inSelfOrRing) {
      return invalid('Área ao redor da unidade');
    }
    if (activeTaunter && !aoeTiles.some((c) => unitOccupiesTile(activeTaunter, c.x, c.z))) {
      return invalid(`Provocado: a área deve atingir ${activeTaunter.name}`);
    }
    const enemyTargets = state.units.filter(
      (u) =>
        u.alive &&
        u.team !== attacker.team &&
        !isUnitUntargetable(u) &&
        (u.status.hiddenTurns === 0 || Boolean(skill.revealsHiddenRadius)) &&
        aoeTiles.some((c) => unitOccupiesTile(u, c.x, c.z)),
    );
    const hoveredEnemy = enemyTargets.find((u) => unitOccupiesTile(u, tx, tz)) ?? enemyTargets[0];
    if (!skill.damageKind && skill.stunChancePct) {
      return {
        valid: true,
        targetUnit: hoveredEnemy,
        aoeTiles,
        distance: dist,
        coverLevel: 'none',
        coverFleeBonus: 0,
        attackerDc: 0,
        defenderFleeTotal: hoveredEnemy?.baseFlee ?? 0,
        hitChancePct: skill.stunChancePct,
        effectiveRd: 0,
        elementMultiplier: 1,
        isFlanking: false,
        situationalNotes: [
          `Nuvem 3×3 (${enemyTargets.length} inimigo${enemyTargets.length !== 1 ? 's' : ''}) · ${skill.stunChancePct}% Atordoado (1t)`,
        ],
        synergies: [skill.name],
        expectedDamageText: `Controle 3×3 (${skill.stunChancePct}% Atordoado)`,
        expectedDamageAvg: 0,
      };
    }
    if (hoveredEnemy) {
      const calc = computeAttackVsUnitNumbers(state, attacker, hoveredEnemy, skill, 'none', options?.chosenElement);
      return {
        valid: true,
        targetUnit: hoveredEnemy,
        aoeTiles,
        distance: dist,
        coverLevel: 'none',
        coverFleeBonus: 0,
        attackerDc: calc.attackerDc,
        defenderFleeTotal: calc.defenderFleeTotal,
        hitChancePct: calc.hitChancePct,
        effectiveRd: calc.effectiveRd,
        elementMultiplier: calc.elemMult,
        isFlanking: false,
        situationalNotes: [
          `Área 3×3 adjacente (${enemyTargets.length} inimigo${enemyTargets.length !== 1 ? 's' : ''})`,
          ...calc.situationalNotes,
        ],
        synergies: calc.synergies,
        expectedDamageText: `Bruto ${calc.rawDamage} ${calc.attackElement} · RD ${calc.effectiveRd}`,
        expectedDamageAvg: calc.expectedDamage,
        expectedDamageMin: calc.expectedDamageMin,
        expectedDamageMax: calc.expectedDamageMax,
        minFloorApplied: calc.minFloorApplied,
      };
    }

    const baseFlat = Math.round(
      (skill.flatMonsterDamage ?? 24) *
        (attacker.damageScale ?? 1) *
        (attacker.isMonster ? ENEMY_DAMAGE_MULTIPLIER : 1),
    );
    return {
      valid: true,
      aoeTiles,
      distance: dist,
      coverLevel: 'none',
      coverFleeBonus: 0,
      attackerDc: BASE_ATTACK_DC + attacker.attackDcBonus,
      defenderFleeTotal: 0,
      hitChancePct: 100,
      effectiveRd: 0,
      elementMultiplier: 1,
      isFlanking: false,
      situationalNotes: ['Área 3×3 em torno da unidade (sem inimigos visíveis adjacentes)'],
      synergies: [],
      expectedDamageText: `Área 3×3 (${getEffectiveSkillElement(attacker, skill)})`,
      expectedDamageAvg: baseFlat,
    };
  }

  if (!options?.ignoreRangeCheck && !isCoordWithinAttackRange(attacker, tx, tz, effectiveRange)) {
    return invalid(`Fora do alcance (${dist}/${effectiveRange} caselas)`);
  }

  // 4. Self skills & maneuvers
  if (skill.targetType === 'self') {
    if (!unitOccupiesTile(attacker, tx, tz)) {
      return invalid('Selecione o próprio token');
    }
    if ((skill.id === 'dodge' || skill.appliesStatus === 'dodge') && attacker.status.dodgingTurns > 0) {
      return invalid('Postura de Esquiva já ativa neste turno');
    }
    if (skill.id === 'orc_unyielding_stance' && attacker.status.unyieldingTurns > 0) {
      return invalid('Postura Inabalável já ativa neste turno');
    }
    if (skill.grantsFullMove) {
      if (attacker.isMonster) {
        return invalid('Monstros não podem usar Correr');
      }
      if (attacker.usedSprintThisTurn) {
        return invalid('Limite: Correr só pode ser usado 1 vez por turno');
      }
      if (
        attacker.status.rootedTurns > 0 ||
        attacker.status.paralyzedTurns > 0 ||
        attacker.status.petrifiedTurns > 0
      ) {
        return invalid('Imobilizado: não pode correr');
      }
      if (getAvailableMoveTiles(attacker) > 0) {
        return invalid('Você ainda possui movimento disponível neste turno');
      }
    }

    if (skill.isPrepareAction) {
      if (attacker.usedBasicAttackThisTurn || attacker.usedSkillThisTurn) {
        return invalid('Preparar só pode ser usado se não usou habilidade nem ataque básico no turno');
      }
      if (attacker.status.preparedReaction) {
        return invalid('Já está em postura Preparar neste turno');
      }
      if (attacker.needsReload && attacker.isRangedWeapon) {
        return invalid('Recarregue a arma antes de Preparar');
      }
      const basicAtk = getUnitBasicAttackSkill(attacker);
      const reactRange = basicAtk ? getEffectiveSkillRange(attacker, basicAtk) : Math.max(1, attacker.weaponRange);
      return {
        valid: true,
        targetUnit: attacker,
        distance: 0,
        coverLevel: 'none',
        coverFleeBonus: 0,
        attackerDc: 0,
        defenderFleeTotal: attacker.baseFlee,
        hitChancePct: 100,
        effectiveRd: attacker.physicalRd,
        elementMultiplier: 1,
        isFlanking: false,
        situationalNotes: [
          `Ativa Reação (Alc ${reactRange}): dispara 1 Ataque Básico quando um inimigo entrar ou se mover dentro do alcance`,
          'Consome o Preparar após a 1ª Reação ou no início do seu próximo turno',
        ],
        synergies: ['Preparar (Reação)'],
        expectedDamageText: `Reação (Alc ${reactRange} · 1 Ataque)`,
      };
    }

    const synList: string[] = [];
    let summary = skill.name;
    if (skill.isStandUpAction) {
      synList.push('Sai da postura Caído', 'Consome todo o movimento do turno');
      summary = 'Levantar (Consome Mov)';
    } else if (skill.isReloadAction) {
      synList.push('Recarrega Besta 1M / Pistola (1 PA)');
      summary = 'Recarregar (1 PA)';
    } else if (skill.vigorRdBonus) {
      synList.push(`+${skill.vigorRdBonus} RD Física`, `Imune a empurrão/interrupção (${skill.statusTurns ?? 3}t)`);
      summary = `Vigor (+${skill.vigorRdBonus} RD)`;
    } else if (skill.magicShieldRdBonus) {
      synList.push(`+${skill.magicShieldRdBonus} RD Física e Mágica por ${skill.statusTurns ?? 3}t`);
      summary = `Escudo Mágico (+${skill.magicShieldRdBonus} RD)`;
    } else if (skill.blockRdBonus) {
      synList.push(
        skill.blockPhysicalOnly
          ? `+${skill.blockRdBonus} RD Física por ${skill.blockRdTurns ?? 2}t`
          : `+${skill.blockRdBonus} RD Física e Mágica por ${skill.blockRdTurns ?? 2}t`,
      );
      summary = skill.blockPhysicalOnly
        ? `Bloqueio (+${skill.blockRdBonus} RD Fís)`
        : `Bloqueio (+${skill.blockRdBonus} RD)`;
    } else if (skill.reflectMeleePct) {
      synList.push(
        `Devolve ${Math.round(skill.reflectMeleePct * 100)}% do dano físico corpo a corpo por ${skill.reflectMeleeTurns ?? 2}t`,
      );
      summary = `Escudo Refletor (${Math.round(skill.reflectMeleePct * 100)}%)`;
    } else if (skill.assumptioReductionPct) {
      synList.push(
        `Reduz em ${Math.round(skill.assumptioReductionPct * 100)}% todo dano recebido por ${skill.assumptioTurns ?? 2}t`,
      );
      summary = `Assumptio (-${Math.round(skill.assumptioReductionPct * 100)}% dano)`;
    } else if (
      (skill.summonSubclasses && skill.summonSubclasses.length > 0) ||
      (skill.summonSoloSubclasses && skill.summonSoloSubclasses.length > 0) ||
      (skill.summonRandomPool && skill.summonRandomPool.length > 0)
    ) {
      const activeSummons = state.units.filter(
        (u) => u.alive && u.summonedByUnitId === attacker.id,
      ).length;
      if (skill.maxActiveSummons !== undefined && activeSummons >= skill.maxActiveSummons) {
        return invalid(
          `Limite de invocações ativas atingido (${activeSummons}/${skill.maxActiveSummons})`,
        );
      }
      const hasLivingAllies = state.units.some(
        (u) => u.alive && u.team === attacker.team && u.id !== attacker.id,
      );
      if (!hasLivingAllies && skill.summonSoloSubclasses && skill.summonSoloSubclasses.length > 0) {
        const soloNames = skill.summonSoloSubclasses
          .map((id) => MONSTER_SUBCLASSES[id]?.name ?? id)
          .join(' e ');
        const durText = skill.summonDurationTurns
          ? `${skill.summonDurationTurns} rodadas cada`
          : `até serem derrotados${skill.maxActiveSummons ? ` · máx. ${skill.maxActiveSummons} ativo${skill.maxActiveSummons > 1 ? 's' : ''}` : ''}`;
        synList.push(`Único mob vivo: invoca ${soloNames} (${durText})`);
        summary = skill.name || 'Invocar Lacaios';
      } else if (skill.summonRandomPool && skill.summonRandomPool.length > 0) {
        const optionLabels = skill.summonRandomPool
          .map((grp) => grp.map((id) => MONSTER_SUBCLASSES[id]?.name ?? id).join(' + '))
          .join(' ou ');
        synList.push(
          `Sorteio 50/50: ${optionLabels}${skill.maxActiveSummons ? ` (máx. ${skill.maxActiveSummons} ativo${skill.maxActiveSummons > 1 ? 's' : ''})` : ''}`,
        );
        summary = skill.name;
      } else if (skill.summonSubclasses && skill.summonSubclasses.length > 0) {
        const names = skill.summonSubclasses.map((id) => MONSTER_SUBCLASSES[id]?.name ?? id).join(' e ');
        const durText = skill.summonDurationTurns
          ? `${skill.summonDurationTurns} rodadas cada`
          : `até serem derrotados${skill.maxActiveSummons ? ` · máx. ${skill.maxActiveSummons} ativo${skill.maxActiveSummons > 1 ? 's' : ''}` : ''}`;
        synList.push(`Invoca ${names} (${durText})`);
        summary = skill.name || 'Invocar Lacaios';
      } else {
        return invalid('Só utilizável quando for o único monstro vivo do time');
      }
    } else if (skill.placesMagicNullifyZoneRadius !== undefined) {
      const turns = skill.placesMagicNullifyZoneTurns ?? 2;
      synList.push(`Zona fixa 3×3 no chão por ${turns}t: anula 100% das magias contra alvos dentro da área`);
      summary = `Escudo Sagrado Mágico (${turns}t)`;
    } else if (skill.concentrateBonus) {
      synList.push(`+${skill.concentrateBonus} AGI/DEX (${skill.statusTurns ?? 3}t)`, `Revela ocultos em raio ${skill.revealsHiddenRadius ?? 4}`);
      summary = `Concentrar (+${skill.concentrateBonus} AGI/DEX)`;
    } else if (skill.appliesHiddenTurns) {
      synList.push(`Invisível e inalvejável por ${skill.appliesHiddenTurns}t`);
      summary = `Esconderijo (${skill.appliesHiddenTurns}t)`;
    } else if (skill.coinFlipBuff) {
      synList.push(`Cara: +${skill.coinFlipBuff.flee} ESQ · Coroa: +${skill.coinFlipBuff.dmg} Dano (${skill.coinFlipBuff.turns}t)`);
      summary = 'Cara ou Coroa (50/50)';
    } else if (skill.gunslingerPanicFlee) {
      synList.push(`+${skill.gunslingerPanicFlee} ESQ e +${skill.gunslingerPanicMove ?? 2} Mov (${skill.statusTurns ?? 3}t)`);
      summary = `Pânico (+${skill.gunslingerPanicFlee} ESQ)`;
    } else if (skill.warcryForBonus) {
      const warcryRadius = skill.range > 0 ? skill.range : 3;
      const affectedAllies = state.units.filter(
        (u) =>
          u.alive &&
          u.id !== attacker.id &&
          u.team === attacker.team &&
          gridDistance(attacker, u) <= warcryRadius,
      ).length;
      synList.push(
        `+${skill.warcryForBonus} FOR e +${skill.warcryDmgBonus ?? 0} Dano em raio ${warcryRadius} (${skill.statusTurns ?? 3}t · ${affectedAllies + 1} alvo${affectedAllies + 1 === 1 ? '' : 's'})`,
      );
      summary = `Grito de Guerra (Raio ${warcryRadius} · +${skill.warcryForBonus} FOR)`;
    } else if (skill.imbueElementTurns) {
      const el = getEffectiveSkillElement(attacker, skill, options?.chosenElement);
      synList.push(`Imbui ataques em ${el} por ${skill.imbueElementTurns}t (+${skill.imbueBonusDamage ?? 0} Dano)`);
      summary = `Encantar: ${el}`;
    } else if (skill.revealsHiddenRadius) {
      synList.push(`Revela ocultos em raio ${skill.revealsHiddenRadius}${skill.revealDamage ? ` (+${skill.revealDamage} dano)` : ''}`);
      summary = `Revelar (Raio ${skill.revealsHiddenRadius})`;
    } else if (skill.cocoonLockMoveTurns) {
      synList.push(`+${skill.selfRdBonus ?? 12} RD Física por ${skill.cocoonLockMoveTurns} rodada`, 'Imóvel até o próximo turno');
      summary = `Casulo (+${skill.selfRdBonus ?? 12} RD Fís)`;
    } else if (skill.blessingRadius !== undefined) {
      const blessVal = skill.blessingStatBonus ?? 2;
      const blessTurns = skill.statusTurns ?? 2;
      const affectedAllies = state.units.filter(
        (u) =>
          u.alive &&
          u.id !== attacker.id &&
          u.team === attacker.team &&
          unitGridDistance(attacker, u) <= skill.blessingRadius!,
      ).length;
      synList.push(
        `Aplica Bênção (+${blessVal} FOR/DEX/INT por ${blessTurns}t) em si e em ${affectedAllies} aliado(s) a até ${skill.blessingRadius} caselas`,
      );
      summary = `Bênção em Área (+${blessVal} · ${affectedAllies + 1} alvo${affectedAllies + 1 === 1 ? '' : 's'})`;
    } else if (skill.allySubclassBlessingFilter) {
      const affected = state.units.filter(
        (u) =>
          u.alive &&
          u.id !== attacker.id &&
          u.team === attacker.team &&
          u.monsterSubclass &&
          skill.allySubclassBlessingFilter!.includes(u.monsterSubclass),
      ).length;
      synList.push(`Aplica Bênção (+2 FOR/DEX/INT) em ${affected} aliado(s) Besouro`);
      summary = `Frenesi (${affected} aliado${affected === 1 ? '' : 's'})`;
    } else if (skill.agiUpBonus) {
      synList.push(`+${skill.agiUpBonus} Mov e +${skill.agiUpBonus} ESQ por ${skill.statusTurns ?? 2}t`);
      summary = `+${skill.agiUpBonus} Mov / +${skill.agiUpBonus} ESQ`;
    } else if (skill.grantsFullMove) {
      const spd = getEffectiveSpeed(attacker);
      synList.push(`Nova caminhada completa (${spd} caselas)`);
      summary = `Correr (+${spd} caselas)`;
    } else if (skill.selfAndAdjRdBonus) {
      synList.push(`+${skill.selfAndAdjRdBonus} RD Fís si e adjacentes`);
      summary = `+${skill.selfAndAdjRdBonus} RD Fís`;
    } else if (skill.grantsMoveTiles) {
      synList.push(`+${skill.grantsMoveTiles} passos livres`);
      summary = `+${skill.grantsMoveTiles} Mov / +${skill.selfFleeBonus ?? 3} ESQ`;
    } else {
      synList.push(`+${skill.selfFleeBonus ?? 4} ESQ até o próximo turno`);
      summary = `+${skill.selfFleeBonus ?? 4} ESQ`;
    }

    let selfAoeTiles: GridCoord[] | undefined;
    if (skill.placesMagicNullifyZoneRadius !== undefined) {
      const { width: zW, height: zH } = getGridDimensions(state.grid);
      const r = skill.placesMagicNullifyZoneRadius;
      selfAoeTiles = [];
      for (let dz = -r; dz <= r; dz++) {
        for (let dx = -r; dx <= r; dx++) {
          const nx = attacker.x + dx;
          const nz = attacker.z + dz;
          if (nx >= 0 && nx < zW && nz >= 0 && nz < zH) {
            selfAoeTiles.push({ x: nx, z: nz });
          }
        }
      }
    } else if (skill.warcryForBonus) {
      const { width: zW, height: zH } = getGridDimensions(state.grid);
      const r = skill.range > 0 ? skill.range : 3;
      selfAoeTiles = [];
      for (let dz = -r; dz <= r; dz++) {
        for (let dx = -r; dx <= r; dx++) {
          const nx = attacker.x + dx;
          const nz = attacker.z + dz;
          if (
            nx >= 0 &&
            nx < zW &&
            nz >= 0 &&
            nz < zH &&
            gridDistance(attacker, { x: nx, z: nz }) <= r
          ) {
            selfAoeTiles.push({ x: nx, z: nz });
          }
        }
      }
    }

    return {
      valid: true,
      targetUnit: attacker,
      aoeTiles: selfAoeTiles,
      distance: 0,
      coverLevel: 'none',
      coverFleeBonus: 0,
      attackerDc: 0,
      defenderFleeTotal: attacker.baseFlee,
      hitChancePct: 100,
      effectiveRd: attacker.physicalRd,
      elementMultiplier: 1,
      isFlanking: false,
      situationalNotes: [],
      synergies: synList,
      expectedDamageText: summary,
    };
  }

  // 5. Ground Stone Pillars
  if (skill.targetType === 'ground_pillars') {
    const coords = getGroundPillarCoords(
      attacker.x,
      attacker.z,
      tx,
      tz,
      skill.createsPillarsCount ?? 3,
      state.grid,
      state.units,
      state.mapSize,
    );
    if (coords.length === 0) return invalid('Sem espaço livre para erguer pilares de pedra');
    return {
      valid: true,
      aoeTiles: coords,
      distance: dist,
      coverLevel: 'none',
      coverFleeBonus: 0,
      attackerDc: 0,
      defenderFleeTotal: 0,
      hitChancePct: 100,
      effectiveRd: 0,
      elementMultiplier: 1,
      isFlanking: false,
      situationalNotes: [`Ergue ${coords.length} pilar(es) bloqueando LoS por 2 rodadas`],
      synergies: ['Prisão Terrestre'],
      expectedDamageText: `${coords.length} Pilares (2 rod.)`,
      expectedDamageAvg: 12,
    };
  }

  // 6. Area 3x3 Ally Heal
  if (skill.targetType === 'area_3x3_ally') {
    const aoeTiles = getAoe3x3CoordsAt(tx, tz, mapW, true, mapH);
    const healAllies = state.units.filter(
      (u) =>
        u.alive &&
        u.team === attacker.team &&
        aoeTiles.some((c) => unitOccupiesTile(u, c.x, c.z)),
    );
    if (healAllies.length === 0) return invalid('Nenhum aliado na área 3×3');
    const healAmt = Math.round(
      (skill.healBase ?? 30) + getEffectiveAttr(attacker, 'INT') * (skill.healIntScale ?? 4.8),
    );
    return {
      valid: true,
      targetUnit: healAllies[0],
      aoeTiles,
      distance: dist,
      coverLevel: 'none',
      coverFleeBonus: 0,
      attackerDc: 0,
      defenderFleeTotal: 0,
      hitChancePct: 100,
      effectiveRd: 0,
      elementMultiplier: 1,
      isFlanking: false,
      situationalNotes: [`Cura ${healAllies.length} aliado(s) + remove 1 status negativo`],
      synergies: ['Canalização Focada'],
      expectedDamageText: `+${healAmt} PV em ${healAllies.length} aliado(s)`,
      expectedDamageAvg: healAmt * healAllies.length,
    };
  }

  // 7. Area 2x2 / Area 3x3 offensive AoE
  if (skill.targetType === 'area_2x2' || skill.targetType === 'area_3x3') {
    const los = evaluateLineOfSightAndCover(
      state.grid,
      state.mapSize,
      state.units,
      losOrigin.x,
      losOrigin.z,
      tx,
      tz,
    );
    if (!options?.ignoreRangeCheck && !los.hasLoS) return invalid('Linha de Visão bloqueada');

    const aoeTiles =
      skill.targetType === 'area_3x3'
        ? getAoe3x3CoordsAt(tx, tz, mapW, true, mapH)
        : getAoe2x2Coords(tx, tz, mapW, mapH);
    if (activeTaunter && !aoeTiles.some((c) => unitOccupiesTile(activeTaunter, c.x, c.z))) {
      return invalid(`Provocado: a área deve incluir ${activeTaunter.name}`);
    }
    const enemyTargets = state.units.filter(
      (u) =>
        u.alive &&
        u.team !== attacker.team &&
        !isUnitUntargetable(u) &&
        u.status.hiddenTurns === 0 &&
        aoeTiles.some((c) => unitOccupiesTile(u, c.x, c.z)),
    );
    const sampleEnemy = enemyTargets[0];
    if (sampleEnemy) {
      const calc = computeAttackVsUnitNumbers(state, attacker, sampleEnemy, skill, los.cover, options?.chosenElement);
      return {
        valid: true,
        targetUnit: sampleEnemy,
        aoeTiles,
        distance: dist,
        coverLevel: los.cover,
        coverFleeBonus: calc.coverFleeBonus,
        attackerDc: calc.attackerDc,
        defenderFleeTotal: calc.defenderFleeTotal,
        hitChancePct: calc.hitChancePct,
        effectiveRd: calc.effectiveRd,
        elementMultiplier: calc.elemMult,
        isFlanking: false,
        situationalNotes: [
          `Área (${enemyTargets.length} inimigo${enemyTargets.length !== 1 ? 's' : ''})`,
          ...calc.situationalNotes,
        ],
        synergies: calc.synergies,
        expectedDamageText: `Bruto ${calc.rawDamage} ${calc.attackElement} · RD ${calc.effectiveRd}`,
        expectedDamageAvg: calc.expectedDamage,
        expectedDamageMin: calc.expectedDamageMin,
        expectedDamageMax: calc.expectedDamageMax,
        minFloorApplied: calc.minFloorApplied,
      };
    }

    const elemName = getEffectiveSkillElement(attacker, skill, options?.chosenElement);
    return {
      valid: true,
      aoeTiles,
      distance: dist,
      coverLevel: los.cover,
      coverFleeBonus: 0,
      attackerDc: BASE_ATTACK_DC + attacker.attackDcBonus + (skill.skillPrecisionBonus ?? 0),
      defenderFleeTotal: 0,
      hitChancePct: 100,
      effectiveRd: 0,
      elementMultiplier: 1,
      isFlanking: false,
      situationalNotes: [`Área (${elemName}) — Selecione ponto de impacto`],
      synergies: [],
      expectedDamageText: `Área ${elemName}`,
      expectedDamageAvg: 18,
    };
  }

  // 8. Line skill (Disparo Violento / Rajada de Balas / Onda de Choque)
  if (skill.targetType === 'line') {
    if (unitOccupiesTile(attacker, tx, tz)) {
      return invalid('Selecione direção em linha reta');
    }
    const lineCoords = getLineCoords(
      losOrigin.x,
      losOrigin.z,
      tx,
      tz,
      skill.lineLength ?? effectiveRange,
      mapW,
      mapH,
    );
    if (lineCoords.length === 0) return invalid('Direção inválida');
    if (activeTaunter && !lineCoords.some((c) => unitOccupiesTile(activeTaunter, c.x, c.z))) {
      return invalid(`Provocado: a linha deve atingir ${activeTaunter.name}`);
    }

    const enemyTargets = state.units
      .filter(
        (u) =>
          u.alive &&
          u.team !== attacker.team &&
          !isUnitUntargetable(u) &&
          u.status.hiddenTurns === 0 &&
          lineCoords.some((c) => unitOccupiesTile(u, c.x, c.z)),
      )
      .slice(0, skill.pierceMaxTargets ?? 9);

    const sampleEnemy = enemyTargets[0];
    if (sampleEnemy) {
      const calc = computeAttackVsUnitNumbers(state, attacker, sampleEnemy, skill, 'none', options?.chosenElement);
      return {
        valid: true,
        targetUnit: sampleEnemy,
        aoeTiles: lineCoords,
        distance: dist,
        coverLevel: 'none',
        coverFleeBonus: 0,
        attackerDc: calc.attackerDc,
        defenderFleeTotal: calc.defenderFleeTotal,
        hitChancePct: calc.hitChancePct,
        effectiveRd: calc.effectiveRd,
        elementMultiplier: calc.elemMult,
        isFlanking: false,
        situationalNotes: [
          `Linha reta (${enemyTargets.length} alvo${enemyTargets.length !== 1 ? 's' : ''})`,
          ...calc.situationalNotes,
        ],
        synergies: calc.synergies,
        expectedDamageText: `Linha ${calc.rawDamage} ${calc.attackElement}`,
        expectedDamageAvg: calc.expectedDamage * Math.max(1, enemyTargets.length),
        expectedDamageMin: calc.expectedDamageMin * Math.max(1, enemyTargets.length),
        expectedDamageMax: calc.expectedDamageMax * Math.max(1, enemyTargets.length),
        minFloorApplied: calc.minFloorApplied,
      };
    }

    return {
      valid: true,
      aoeTiles: lineCoords,
      distance: dist,
      coverLevel: 'none',
      coverFleeBonus: 0,
      attackerDc: BASE_ATTACK_DC + attacker.attackDcBonus + (skill.skillPrecisionBonus ?? 0),
      defenderFleeTotal: 0,
      hitChancePct: 100,
      effectiveRd: 0,
      elementMultiplier: 1,
      isFlanking: false,
      situationalNotes: [`Linha de ${lineCoords.length} caselas`],
      synergies: [],
      expectedDamageText: `Linha (${lineCoords.length} caselas)`,
      expectedDamageAvg: 20,
    };
  }

  const targetUnit = isTileOccupiedByUnit(tx, tz, state.units);
  const targetTile = state.grid[tz]?.[tx];

  // 9. Self or Ally / Ally / Enemy or Ally (Curar, Bênção, Aumentar Agilidade, Medicar, Desintoxicar, Ajudar)
  if (
    skill.targetType === 'ally' ||
    skill.targetType === 'self_or_ally' ||
    skill.targetType === 'enemy_or_ally'
  ) {
    if (!targetUnit) return invalid(skill.targetType === 'enemy_or_ally' ? 'Selecione um aliado ou inimigo' : 'Selecione um aliado');
    if (activeTaunter && targetUnit.id !== activeTaunter.id) {
      return invalid(`Provocado: foque apenas em ${activeTaunter.name}`);
    }
    if (skill.targetType === 'ally' && targetUnit.id === attacker.id && skill.isAssistManeuver) {
      return invalid('Selecione um aliado adjacente');
    }
    if (targetUnit.team !== attacker.team) {
      if (isUnitUntargetable(targetUnit)) return invalid('Alvo inalvejável');
      if (targetUnit.status.hiddenTurns > 0) return invalid('Alvo oculto');
      const isUndeadOrShadow =
        targetUnit.element === 'Sombrio' || targetUnit.unitClass === 'skeleton';

      if (skill.blessingUndeadDcPenalty) {
        if (!isUndeadOrShadow) return invalid('Bênção ofensiva funciona apenas em Mortos-Vivos/Sombrios');
        const los = evaluateLineOfSightAndCover(state.grid, state.mapSize, state.units, attacker.x, attacker.z, tx, tz);
        if (!options?.ignoreRangeCheck && !los.hasLoS) return invalid('Sem Linha de Visão');
        return {
          valid: true,
          targetUnit,
          distance: dist,
          coverLevel: 'none',
          coverFleeBonus: 0,
          attackerDc: 0,
          defenderFleeTotal: targetUnit.baseFlee,
          hitChancePct: 100,
          effectiveRd: targetUnit.magicRd,
          elementMultiplier: 1,
          isFlanking: false,
          situationalNotes: [`Maldição Sagrada: -${skill.blessingUndeadDcPenalty} DC e -${skill.blessingUndeadRdPenalty} RD (${skill.statusTurns ?? 3}t)`],
          synergies: ['Bênção vs Sombrio'],
          expectedDamageText: `-${skill.blessingUndeadDcPenalty} DC / -${skill.blessingUndeadRdPenalty} RD`,
          expectedDamageAvg: 12,
        };
      }

      if (!skill.healCanDamageUndeadOrShadow || !isUndeadOrShadow) {
        return invalid('Selecione um aliado');
      }
      if (attacker.usedBasicAttackThisTurn) {
        return invalid('Limite: apenas 1 ataque básico ou habilidade de dano por turno');
      }
      const los = evaluateLineOfSightAndCover(state.grid, state.mapSize, state.units, attacker.x, attacker.z, tx, tz);
      if (!options?.ignoreRangeCheck && !los.hasLoS) return invalid('Sem Linha de Visão');
      const calc = computeAttackVsUnitNumbers(
        state,
        attacker,
        targetUnit,
        {
          ...skill,
          damageKind: 'magic',
          element: 'Sagrado',
          powerStatOverride: 'INT',
          powerStatMultiplier: skill.healIntScale ?? 2,
          bonusFlatDamage: skill.healBase ?? 15,
          ignoresHalfCover: true,
        },
        los.cover,
      );
      return {
        valid: true,
        targetUnit,
        distance: dist,
        coverLevel: los.cover,
        coverFleeBonus: 0,
        attackerDc: calc.attackerDc,
        defenderFleeTotal: calc.defenderFleeTotal,
        hitChancePct: calc.hitChancePct,
        effectiveRd: calc.effectiveRd,
        elementMultiplier: calc.elemMult,
        isFlanking: false,
        situationalNotes: ['Curar vs Morto-Vivo/Sombrio (Dano Sagrado)'],
        synergies: ['Luz Purificadora'],
        expectedDamageText: `Sagrado ${calc.rawDamage} vs RD ${calc.effectiveRd}`,
        expectedDamageAvg: calc.expectedDamage,
        expectedDamageMin: calc.expectedDamageMin,
        expectedDamageMax: calc.expectedDamageMax,
        minFloorApplied: calc.minFloorApplied,
      };
    }

    if (targetUnit.id !== attacker.id) {
      if (isUnitUntargetable(targetUnit)) return invalid('Alvo inalvejável');
      if (targetUnit.status.hiddenTurns > 0) return invalid('Alvo invisível');
      const los = evaluateLineOfSightAndCover(state.grid, state.mapSize, state.units, attacker.x, attacker.z, tx, tz);
      if (!options?.ignoreRangeCheck && !los.hasLoS) return invalid('Sem Linha de Visão');
    }

    if (skill.isAssistManeuver) {
      const mode = options?.assistMode ?? 'flee';
      return {
        valid: true,
        targetUnit,
        distance: dist,
        coverLevel: 'none',
        coverFleeBonus: 0,
        attackerDc: 0,
        defenderFleeTotal: targetUnit.baseFlee,
        hitChancePct: 100,
        effectiveRd: targetUnit.physicalRd,
        elementMultiplier: 1,
        isFlanking: false,
        situationalNotes: [
          mode === 'flee'
            ? 'Concede +2 ESQ até o próximo turno do aliado'
            : 'Concede +2 DC no próximo ataque do aliado',
        ],
        synergies: ['Ajudar / Dar Cobertura'],
        expectedDamageText: mode === 'flee' ? '+2 ESQ (Aliado)' : '+2 DC Próx. Ataque',
      };
    }

    if (skill.cleanseNegativeCount) {
      return {
        valid: true,
        targetUnit,
        distance: dist,
        coverLevel: 'none',
        coverFleeBonus: 0,
        attackerDc: 0,
        defenderFleeTotal: targetUnit.baseFlee,
        hitChancePct: 100,
        effectiveRd: targetUnit.magicRd,
        elementMultiplier: 1,
        isFlanking: false,
        situationalNotes: [
          `Purifica até ${skill.cleanseNegativeCount} status negativo(s)${skill.healBase ? ` + ${skill.healBase} PV` : ''}`,
        ],
        synergies: [skill.name],
        expectedDamageText: `Purificar (${skill.cleanseNegativeCount})${skill.healBase ? ` +${skill.healBase} PV` : ''}`,
      };
    }

    if (skill.blessingStatBonus) {
      return {
        valid: true,
        targetUnit,
        distance: dist,
        coverLevel: 'none',
        coverFleeBonus: 0,
        attackerDc: 0,
        defenderFleeTotal: targetUnit.baseFlee,
        hitChancePct: 100,
        effectiveRd: targetUnit.magicRd,
        elementMultiplier: 1,
        isFlanking: false,
        situationalNotes: [
          `+${skill.blessingStatBonus + (attacker.setBlessingStatBonus ?? 0)} FOR, DEX e INT por ${skill.statusTurns ?? 3}t`,
        ],
        synergies: ['Bênção'],
        expectedDamageText: `+${skill.blessingStatBonus + (attacker.setBlessingStatBonus ?? 0)} FOR/DEX/INT (${skill.statusTurns ?? 3}t)`,
      };
    }

    if (skill.agiUpBonus) {
      return {
        valid: true,
        targetUnit,
        distance: dist,
        coverLevel: 'none',
        coverFleeBonus: 0,
        attackerDc: 0,
        defenderFleeTotal: targetUnit.baseFlee,
        hitChancePct: 100,
        effectiveRd: targetUnit.magicRd,
        elementMultiplier: 1,
        isFlanking: false,
        situationalNotes: [`+${skill.agiUpBonus} Mov e +${skill.agiUpBonus} ESQ por ${skill.statusTurns ?? 3}t (cura Lento)`],
        synergies: ['Aumentar Agilidade'],
        expectedDamageText: `+${skill.agiUpBonus} Mov / +${skill.agiUpBonus} ESQ (${skill.statusTurns ?? 3}t)`,
      };
    }

    if (skill.healBase) {
      const hasFixedRange = skill.healMin !== undefined && skill.healMax !== undefined;
      const rawHeal = hasFixedRange
        ? Math.round((skill.healMin! + skill.healMax!) / 2)
        : skill.healBase + getEffectiveAttr(attacker, 'INT') * (skill.healIntScale ?? 2);
      const baseHealAmt =
        Math.round(rawHeal * (1 + (attacker.healBonusPct ?? 0))) +
        (attacker.setFlatHealBonus ?? 0);
      const healAmt = applyRotHealingModifier(targetUnit, baseHealAmt);
      const healNotes: string[] = [];
      if (hasFixedRange) {
        healNotes.push(`Restaura ${skill.healMin}–${skill.healMax} PV`);
      }
      if ((attacker.healBonusPct ?? 0) > 0) {
        healNotes.push(`Cura ampliada (+${Math.round((attacker.healBonusPct ?? 0) * 100)}% Cajado 2M)`);
      }
      if ((attacker.setFlatHealBonus ?? 0) > 0) {
        healNotes.push(`Sinergia de Conjunto (+${attacker.setFlatHealBonus} PV Curado)`);
      }
      if ((targetUnit.status.rotTurns ?? 0) > 0) {
        healNotes.push('Podre ativo (-50% Cura recebida)');
      }
      if (healNotes.length === 0) healNotes.push('Restaura PV do aliado');
      return {
        valid: true,
        targetUnit,
        distance: dist,
        coverLevel: 'none',
        coverFleeBonus: 0,
        attackerDc: 0,
        defenderFleeTotal: targetUnit.baseFlee,
        hitChancePct: 100,
        effectiveRd: targetUnit.magicRd,
        elementMultiplier: 1,
        isFlanking: false,
        situationalNotes: healNotes,
        synergies: ['Curar'],
        expectedDamageText: `+${healAmt} PV Restaurados${(targetUnit.status.rotTurns ?? 0) > 0 ? ' (Podre -50%)' : ''}`,
        expectedDamageAvg: healAmt,
      };
    }

    const blessedRd = skill.selfMagicRdBonus ?? 4;
    return {
      valid: true,
      targetUnit,
      distance: dist,
      coverLevel: 'none',
      coverFleeBonus: 0,
      attackerDc: 0,
      defenderFleeTotal: targetUnit.baseFlee,
      hitChancePct: 100,
      effectiveRd: targetUnit.magicRd,
      elementMultiplier: 1,
      isFlanking: false,
      situationalNotes: [`+${blessedRd} RD Mág e +2 ESQ por ${skill.statusTurns ?? 3}t`],
      synergies: ['Bênção'],
      expectedDamageText: `+${blessedRd} RD Mág / +2 ESQ (${skill.statusTurns ?? 3}t)`,
      expectedDamageAvg: 12,
    };
  }

  // 10. enemy, enemy_or_barrel, cleave_2 (+ Sabotage Targets / Defense Crates / Destructible Cover)
  const isExplosiveBarrel =
    skill.targetType === 'enemy_or_barrel' &&
    targetTile &&
    targetTile.obstacle === 'explosive_barrel' &&
    !targetTile.destroyed;

  const isDestructibleCover =
    Boolean(skill.damageKind) &&
    Boolean(targetTile) &&
    targetTile.obstacle !== 'explosive_barrel' &&
    !targetTile.destroyed &&
    (targetTile.obstacleHp ?? 0) > 0 &&
    providesHalfCover(targetTile.obstacle, targetTile.destroyed);

  const sabotageTarget =
    attacker.team === 'blue' &&
    Boolean(skill.damageKind) &&
    state.contractRuntime?.sabotageTargets?.find(
      (t) => !t.destroyed && t.x === tx && t.z === tz,
    );

  const defenseCrate =
    attacker.team === 'red' &&
    Boolean(skill.damageKind) &&
    state.contractRuntime?.defenseCrates?.find(
      (c) => !c.destroyed && c.x === tx && c.z === tz,
    );

  if (
    !targetUnit &&
    !isExplosiveBarrel &&
    !isDestructibleCover &&
    !sabotageTarget &&
    !defenseCrate
  ) {
    return invalid(
      skill.targetType === 'enemy_or_barrel'
        ? 'Selecione um inimigo ou obstáculo destrutível'
        : 'Selecione um inimigo',
    );
  }
  if (targetUnit && targetUnit.team === attacker.team) {
    return invalid('Não pode atacar aliados');
  }
  if (targetUnit && isUnitUntargetable(targetUnit)) {
    return invalid('Alvo inalvejável');
  }
  if (targetUnit && targetUnit.status.hiddenTurns > 0) {
    return invalid('Inimigo oculto: revele antes de atacar');
  }
  if (activeTaunter) {
    if (isExplosiveBarrel && !targetUnit) {
      if (gridDistance({ x: tx, z: tz }, activeTaunter) > 1) {
        return invalid(`Provocado: explosão precisa atingir ${activeTaunter.name}`);
      }
    } else if (targetUnit && targetUnit.id !== activeTaunter.id) {
      const cleaveIncludesTaunter =
        skill.targetType === 'cleave_2' && gridDistance(attacker, activeTaunter) <= 1;
      if (!cleaveIncludesTaunter) {
        return invalid(`Provocado: deve atacar apenas ${activeTaunter.name}`);
      }
    }
  }

  // Shove / Trip maneuvers (contested stat checks)
  if (targetUnit && (skill.isShoveManeuver || skill.isTripManeuver)) {
    const atkStat = skill.isShoveManeuver
      ? getEffectiveAttr(attacker, 'FOR')
      : Math.floor((getEffectiveAttr(attacker, 'AGI') + getEffectiveAttr(attacker, 'DEX')) / 2);
    const defStat = skill.isShoveManeuver
      ? getEffectiveAttr(targetUnit, 'FOR')
      : getEffectiveAttr(targetUnit, 'AGI');
    const diff = atkStat - defStat;
    const estPct = Math.max(15, Math.min(90, Math.round(50 + diff * 5)));
    return {
      valid: true,
      targetUnit,
      distance: dist,
      coverLevel: 'none',
      coverFleeBonus: 0,
      attackerDc: atkStat,
      defenderFleeTotal: defStat,
      hitChancePct: estPct,
      effectiveRd: 0,
      elementMultiplier: 1,
      isFlanking: false,
      situationalNotes: [
        skill.isShoveManeuver
          ? `Teste FOR: d20+${atkStat} vs d20+${defStat} (Empurra 1 casela)`
          : `Teste Agil/Des: d20+${atkStat} vs d20+${defStat} (Aplica Caído)`,
      ],
      synergies: [skill.name],
      expectedDamageText: skill.isShoveManeuver ? 'Empurrar 1 casela' : 'Derrubar (Caído)',
    };
  }

  // Pure enemy debuffs (Provocar, Diminuir Agilidade -> Lento, Chutar Areia, Gesto Zombeteiro)
  if (
    targetUnit &&
    (skill.provokeRdPenalty ||
      skill.agiDownMovePenalty ||
      skill.fleeDebuffAmount ||
      (!skill.damageKind && skill.sandDcPenalty) ||
      (!skill.damageKind && skill.appliesStatus === 'slowed'))
  ) {
    const los = evaluateLineOfSightAndCover(state.grid, state.mapSize, state.units, attacker.x, attacker.z, tx, tz);
    if (!options?.ignoreRangeCheck && !los.hasLoS) return invalid('Sem Linha de Visão');
    const txt = skill.provokeRdPenalty
      ? `Provocar (-${skill.provokeRdPenalty} RD Fís · ${skill.statusTurns ?? 2}t)`
      : skill.fleeDebuffAmount
        ? `Zombeteiro (-${skill.fleeDebuffAmount} ESQ · ${skill.statusTurns ?? 2}t)`
        : !skill.damageKind && skill.sandDcPenalty
          ? `Areia nos Olhos (-${skill.sandDcPenalty} DC · ${skill.statusTurns ?? 3}t)`
          : !skill.damageKind && skill.appliesStatus === 'slowed'
            ? `Lento (-1 Mov / -3 ESQ · ${skill.statusTurns ?? 3}t)`
            : `-${skill.agiDownMovePenalty} Mov / -${skill.agiDownFleePenalty} ESQ (${skill.statusTurns ?? 3}t)`;
    return {
      valid: true,
      targetUnit,
      distance: dist,
      coverLevel: 'none',
      coverFleeBonus: 0,
      attackerDc: 0,
      defenderFleeTotal: targetUnit.baseFlee,
      hitChancePct: 100,
      effectiveRd: targetUnit.physicalRd,
      elementMultiplier: 1,
      isFlanking: false,
      situationalNotes: [txt],
      synergies: [skill.name],
      expectedDamageText: txt,
    };
  }

  if (skill.chargeAndPush && targetUnit) {
    if (dist === 0) return invalid('Alvo inválido');
    if (dist > 1) {
      const adjOpen = getCardinalAdjacentCoords(targetUnit.x, targetUnit.z, mapW, mapH).some(
        (c) =>
          gridDistance(attacker, c) <= 2 &&
          isTilePassable(state.grid[c.z][c.x]) &&
          !isTileOccupiedByUnit(c.x, c.z, state.units, attacker.id),
      );
      if (!adjOpen) return invalid('Sem espaço livre para investir até o alvo');
    }
  }

  if (skill.passThroughBehindTiles && targetUnit) {
    const dx = targetUnit.x - attacker.x;
    const dz = targetUnit.z - attacker.z;
    if (dx !== 0 && dz !== 0) {
      return invalid('Voo Rasante requer linha reta ortogonal até o alvo');
    }
    const dirX = Math.sign(dx);
    const dirZ = Math.sign(dz);
    let hasLanding = false;
    for (let step = skill.passThroughBehindTiles; step >= 1; step--) {
      const lx = targetUnit.x + dirX * step;
      const lz = targetUnit.z + dirZ * step;
      if (
        lx >= 0 &&
        lx < mapW &&
        lz >= 0 &&
        lz < mapH &&
        isTilePassable(state.grid[lz][lx]) &&
        !isTileOccupiedByUnit(lx, lz, state.units, attacker.id)
      ) {
        hasLanding = true;
        break;
      }
    }
    if (!hasLanding) {
      return invalid('Sem casela livre atrás do alvo para pousar');
    }
  }

  if (skill.diveLineMaxRange && targetUnit) {
    const dx = targetUnit.x - attacker.x;
    const dz = targetUnit.z - attacker.z;
    if (dx !== 0 && dz !== 0) {
      return invalid('Mergulho Predatório requer linha reta ortogonal');
    }
    if (dist > skill.diveLineMaxRange) {
      return invalid(`Fora do alcance de mergulho (${dist}/${skill.diveLineMaxRange})`);
    }
    if (dist > 1) {
      const stopX = targetUnit.x - Math.sign(dx);
      const stopZ = targetUnit.z - Math.sign(dz);
      if (
        stopX < 0 ||
        stopX >= mapW ||
        stopZ < 0 ||
        stopZ >= mapH ||
        !isTilePassable(state.grid[stopZ][stopX]) ||
        isTileOccupiedByUnit(stopX, stopZ, state.units, attacker.id)
      ) {
        return invalid('Sem espaço livre adjacente ao alvo para pousar');
      }
    }
  }

  if (skill.chargeLineMaxRange && targetUnit) {
    const dx = targetUnit.x - attacker.x;
    const dz = targetUnit.z - attacker.z;
    if (dx !== 0 && dz !== 0) {
      return invalid('Investida exige linha reta ortogonal até o alvo');
    }
    if (dist > skill.chargeLineMaxRange) {
      return invalid(`Fora do alcance de investida (${dist}/${skill.chargeLineMaxRange})`);
    }
    if (dist > 1) {
      const stepX = Math.sign(dx);
      const stepZ = Math.sign(dz);
      for (let s = 1; s < dist; s++) {
        const cx = attacker.x + stepX * s;
        const cz = attacker.z + stepZ * s;
        if (
          cx < 0 ||
          cx >= mapW ||
          cz < 0 ||
          cz >= mapH ||
          !isTilePassable(state.grid[cz][cx]) ||
          isTileOccupiedByUnit(cx, cz, state.units, attacker.id)
        ) {
          return invalid('Trajeto de investida bloqueado por obstáculo ou unidade');
        }
      }
    }
  }

  const los = evaluateLineOfSightAndCover(
    state.grid,
    state.mapSize,
    state.units,
    losOrigin.x,
    losOrigin.z,
    tx,
    tz,
    Boolean(skill.parabolicIgnoreObstacles),
  );
  if (!options?.ignoreRangeCheck && !los.hasLoS) {
    return invalid('Cobertura Total: Linha de Visão bloqueada');
  }

  if (isExplosiveBarrel && !targetUnit) {
    return {
      valid: true,
      targetTile,
      distance: dist,
      coverLevel: 'none',
      coverFleeBonus: 0,
      attackerDc: BASE_ATTACK_DC + attacker.attackDcBonus,
      defenderFleeTotal: 0,
      hitChancePct: 100,
      effectiveRd: 0,
      elementMultiplier: 1,
      isFlanking: false,
      situationalNotes: ['Barril Explosivo (acerto automático)'],
      synergies: ['Explosão 3×3 (32 Dano Fogo)'],
      expectedDamageText: 'Explode 32 Fogo (3×3)',
      expectedDamageAvg: 32,
      expectedDamageMin: 6,
      expectedDamageMax: 48,
      willExplodeBarrel: true,
    };
  }

  if (isDestructibleCover && !targetUnit && !sabotageTarget && !defenseCrate) {
    const estDmg = Math.max(10, Math.round(attacker.weaponDamage + attacker.magicGearDamage + 12));
    const curHp = targetTile.obstacleHp ?? 18;
    const maxHp = targetTile.maxObstacleHp ?? curHp;
    return {
      valid: true,
      targetTile,
      distance: dist,
      coverLevel: 'none',
      coverFleeBonus: 0,
      attackerDc: BASE_ATTACK_DC + attacker.attackDcBonus,
      defenderFleeTotal: 0,
      hitChancePct: 100,
      effectiveRd: 0,
      elementMultiplier: 1,
      isFlanking: false,
      situationalNotes: [`Cobertura Parcial Destrutível (${curHp}/${maxHp} PV · acerto automático)`],
      synergies: ['Quebra de Cobertura'],
      expectedDamageText: `~${estDmg} dano na cobertura`,
      expectedDamageAvg: estDmg,
      expectedDamageMin: Math.max(8, estDmg - 4),
      expectedDamageMax: estDmg + 5,
    };
  }

  const structTarget = sabotageTarget ? sabotageTarget : defenseCrate ? defenseCrate : null;
  if (structTarget && !targetUnit) {
    const struct = structTarget;
    const estDmg = Math.max(12, Math.round(attacker.weaponDamage + attacker.magicGearDamage + 14));
    return {
      valid: true,
      targetTile,
      distance: dist,
      coverLevel: 'none',
      coverFleeBonus: 0,
      attackerDc: BASE_ATTACK_DC + attacker.attackDcBonus,
      defenderFleeTotal: 0,
      hitChancePct: 100,
      effectiveRd: 0,
      elementMultiplier: 1,
      isFlanking: false,
      situationalNotes: [`${struct.name ?? struct.label} (${struct.hp}/${struct.maxHp} PV · acerto automático)`],
      synergies: [sabotageTarget ? 'Sabotagem Cirúrgica' : 'Ataque à Barricada'],
      expectedDamageText: `~${estDmg} dano na estrutura`,
      expectedDamageAvg: estDmg,
      expectedDamageMin: Math.max(8, estDmg - 4),
      expectedDamageMax: estDmg + 6,
    };
  }

  const enemy = targetUnit!;
  const blockedByBarrier =
    effectiveRange > 1 &&
    isRangedBlockedBySacredBarrier(state.grid, state.mapSize, attacker.x, attacker.z, enemy.x, enemy.z);
  const blockedByMagicZone =
    skill.damageKind === 'magic' && isUnitProtectedByMagicNullifyZone(state.grid, enemy);
  const blockedByAnyShield = blockedByBarrier || blockedByMagicZone;

  const calc = computeAttackVsUnitNumbers(state, attacker, enemy, skill, los.cover, options?.chosenElement);

  let aoeTiles: GridCoord[] | undefined;
  if (skill.targetType === 'cleave_2') {
    const secondEnemy = state.units.find(
      (u) =>
        u.alive &&
        u.team !== attacker.team &&
        u.status.hiddenTurns === 0 &&
        u.id !== enemy.id &&
        gridDistance(attacker, u) <= 1,
    );
    aoeTiles = secondEnemy
      ? [{ x: enemy.x, z: enemy.z }, { x: secondEnemy.x, z: secondEnemy.z }]
      : [{ x: enemy.x, z: enemy.z }];
  }

  return {
    valid: true,
    targetUnit: enemy,
    targetTile,
    aoeTiles,
    distance: dist,
    coverLevel: los.cover,
    coverFleeBonus: calc.coverFleeBonus,
    attackerDc: calc.attackerDc,
    defenderFleeTotal: calc.defenderFleeTotal,
    hitChancePct: blockedByAnyShield ? 0 : calc.hitChancePct,
    effectiveRd: calc.effectiveRd,
    elementMultiplier: calc.elemMult,
    isFlanking: calc.isFlank,
    blockedBySacredBarrier: blockedByAnyShield,
    situationalNotes: blockedByMagicZone
      ? ['ANULADA pelo Escudo Sagrado Mágico (0 Dano mágico na zona 3×3)', ...calc.situationalNotes]
      : blockedByBarrier
        ? ['BLOQUEADO por Escudo Sagrado (0 Dano à distância)', ...calc.situationalNotes]
        : calc.situationalNotes,
    synergies: Array.from(new Set(calc.synergies)),
    expectedDamageText: blockedByMagicZone
      ? 'MAGIA ANULADA (Escudo Sagrado)'
      : blockedByBarrier
        ? 'BLOQUEADO (Escudo Sagrado)'
        : `${calc.hitCount > 1 ? `${calc.hitCount}× · ` : ''}DC ${calc.attackerDc} vs ESQ ${calc.defenderFleeTotal} · RD ${calc.effectiveRd}`,
    expectedDamageAvg: blockedByAnyShield ? 0 : calc.expectedDamage,
    expectedDamageMin: blockedByAnyShield ? 0 : calc.expectedDamageMin,
    expectedDamageMax: blockedByAnyShield ? 0 : calc.expectedDamageMax,
    minFloorApplied: calc.minFloorApplied,
  };
}

function triggerPreparedReactionsAlongPath(
  stateContext: {
    grid: TileData[][];
    units: CombatUnit[];
    mapSize: MapSize;
    weather: WeatherType;
    round: number;
    logs: CombatLogEntry[];
    visuals: VisualEvent[];
    sounds: SoundEventType[];
    dicePopups: DicePopupEvent[];
    stats: MatchStats;
  },
  movingUnit: CombatUnit,
  startCoord: GridCoord,
  path: GridCoord[],
): { executedPath: GridCoord[]; stoppedByKill: boolean } {
  if (path.length === 0 || !movingUnit.alive || movingUnit.status.hiddenTurns > 0) {
    return { executedPath: path, stoppedByKill: false };
  }

  const { grid, units, mapSize, logs, visuals, sounds } = stateContext;
  const isThreateningCoord = (
    reactor: CombatUnit,
    basicAttack: SkillDefinition,
    coord: GridCoord,
  ): { inThreat: boolean; cover: 'none' | 'half' | 'full' } => {
    const effRange = getEffectiveSkillRange(reactor, basicAttack);
    const movingAtCoord = { x: coord.x, z: coord.z, footprintSize: movingUnit.footprintSize };
    const d = unitGridDistance(reactor, movingAtCoord);
    if (d === 0 || !isTargetWithinAttackRange(reactor, movingAtCoord, effRange)) {
      return { inThreat: false, cover: 'none' };
    }

    const reactPair = getClosestFootprintTilePair(reactor, movingAtCoord);
    // Always verify strict Line of Sight (blocks walls, pillars, temp pillars, and diagonal wall corners)
    const los = evaluateLineOfSightAndCover(
      grid,
      mapSize,
      units,
      reactPair.from.x,
      reactPair.from.z,
      reactPair.to.x,
      reactPair.to.z,
    );
    if (!los.hasLoS) return { inThreat: false, cover: 'full' };

    // Do not trigger physical ranged Reaction into an active Sacred Barrier tile
    const targetTile = grid[coord.z]?.[coord.x];
    if (
      effRange > 1 &&
      basicAttack.damageKind === 'physical' &&
      (targetTile?.sacredBarrierTurns ?? 0) > 0
    ) {
      return { inThreat: false, cover: 'full' };
    }

    return { inThreat: true, cover: effRange > 1 ? los.cover : 'none' };
  };

  if (isUnitUntargetable(movingUnit)) {
    return { executedPath: path, stoppedByKill: false };
  }

  let prevCoord = startCoord;
  for (let idx = 0; idx < path.length; idx++) {
    const stepCoord = path[idx];

    const preparedEnemies = units.filter(
      (u) =>
        u.alive &&
        u.team !== movingUnit.team &&
        u.status.preparedReaction &&
        u.status.stunnedTurns === 0 &&
        (u.status.asleepTurns ?? 0) === 0 &&
        u.status.paralyzedTurns === 0 &&
        u.status.petrifiedTurns === 0 &&
        !u.status.prone &&
        u.status.hiddenTurns === 0 &&
        !(u.needsReload && u.isRangedWeapon),
    );

    // Evaluate whether each prepared enemy already threatened prevCoord BEFORE moving the unit
    const prevThreatByReactor = new Map<
      string,
      { inThreat: boolean; cover: 'none' | 'half' | 'full' }
    >();
    for (const reactor of preparedEnemies) {
      const basicAttack = getUnitBasicAttackSkill(reactor);
      if (!basicAttack) continue;
      prevThreatByReactor.set(
        reactor.id,
        isThreateningCoord(reactor, basicAttack, prevCoord),
      );
    }

    movingUnit.x = stepCoord.x;
    movingUnit.z = stepCoord.z;

    for (const reactor of preparedEnemies) {
      if (!movingUnit.alive) break;
      const basicAttack = getUnitBasicAttackSkill(reactor);
      if (!basicAttack) continue;

      const prevThreat = prevThreatByReactor.get(reactor.id) ?? {
        inThreat: false,
        cover: 'none' as const,
      };
      const nowThreat = isThreateningCoord(reactor, basicAttack, stepCoord);

      // Trigger Overwatch reaction whenever an enemy enters, moves inside, or tries to exit the threatened range with LoS
      if (nowThreat.inThreat || prevThreat.inThreat) {
        const reactionCover = nowThreat.inThreat ? nowThreat.cover : prevThreat.cover;
        // Trigger 1 free Reaction basic attack and end Prepare posture
        reactor.status.preparedReaction = false;
        reactor.facing = Math.atan2(stepCoord.x - reactor.x, stepCoord.z - reactor.z);

        visuals.push({
          id: nextId('vfx'),
          type: 'floating_text',
          to: { x: reactor.x, z: reactor.z },
          color: '#f59e0b',
          text: 'REAÇÃO!',
          subtext: 'Preparar ativado',
        });

        const effRange = getEffectiveSkillRange(reactor, basicAttack);
        sounds.push('reaction_trigger');
        if (effRange > 1) {
          const proj = getPhysicalRangedProjectileInfo(reactor, basicAttack);
          sounds.push(proj.launchSound);
          visuals.push({
            id: nextId('vfx'),
            type: 'projectile',
            from: { x: reactor.x, z: reactor.z },
            to: { x: stepCoord.x, z: stepCoord.z },
            attackerUnitId: reactor.id,
            targetUnitId: movingUnit.id,
            color: proj.color,
            style: proj.style,
          });
        } else {
          sounds.push('sword');
          visuals.push({
            id: nextId('vfx'),
            type: 'slash',
            from: { x: reactor.x, z: reactor.z },
            to: { x: stepCoord.x, z: stepCoord.z },
            attackerUnitId: reactor.id,
            targetUnitId: movingUnit.id,
            color: '#f59e0b',
            style: 'melee',
          });
        }

        logs.push({
          id: nextId('log'),
          timestamp: formatTimeNow(),
          round: stateContext.round,
          actorId: reactor.id,
          actorName: reactor.name,
          actorTeam: reactor.team,
          actorClass: reactor.unitClass,
          category: 'status',
          title: `REAÇÃO! ${reactor.name} interceptou ${movingUnit.name}`,
          summary: `${movingUnit.name} se moveu dentro do alcance (${effRange}) — 1 Ataque Básico gratuito disparado (Preparar encerrado).`,
        });

        resolveSingleTargetAttack(
          stateContext,
          reactor,
          movingUnit,
          basicAttack,
          reactionCover,
          ' [REAÇÃO]',
        );

        if (!reactor.isMonster && reactor.requiresReloadAfterShot && reactor.isRangedWeapon) {
          reactor.needsReload = true;
        }
      }
    }

    if (!movingUnit.alive) {
      return { executedPath: path.slice(0, idx + 1), stoppedByKill: true };
    }
    prevCoord = stepCoord;
  }

  return { executedPath: path, stoppedByKill: false };
}

export function executeMove(
  prevState: GameState,
  unitId: string,
  destX: number,
  destZ: number,
): ActionResolution {
  const origUnit = prevState.units.find((u) => u.id === unitId && u.alive);
  const availTiles = origUnit ? getAvailableMoveTiles(origUnit) : 0;
  if (!origUnit || availTiles <= 0) {
    return { state: prevState, visuals: [], sounds: [], dicePopups: [] };
  }

  const rawReachable = computeReachableTiles(
    prevState.grid,
    prevState.mapSize,
    prevState.units,
    origUnit,
    availTiles,
    prevState.weather,
  );
  const reachable = filterReachableTilesForTaunt(prevState, origUnit, rawReachable);
  const path = reconstructPath(reachable, { x: origUnit.x, z: origUnit.z }, { x: destX, z: destZ });
  if (path.length === 0) {
    return { state: prevState, visuals: [], sounds: [], dicePopups: [] };
  }

  const units = cloneUnits(prevState.units);
  const grid = cloneGrid(prevState.grid);
  const stats = cloneStats(prevState.stats);
  const logs = [...prevState.logs];
  const visuals: VisualEvent[] = [];
  const sounds: SoundEventType[] = ['footstep'];
  const dicePopups: DicePopupEvent[] = [];

  const unit = units.find((u) => u.id === unitId && u.alive)!;
  const startCoord: GridCoord = { x: unit.x, z: unit.z };

  unit.freeMoveAvailable = false;
  unit.moveTilesLeft = 0;
  unit.hasMovedThisTurn = true;

  // Walk path and trigger enemy Preparar -> Reação when entering their attack range
  const { executedPath, stoppedByKill } = triggerPreparedReactionsAlongPath(
    {
      grid,
      units,
      mapSize: prevState.mapSize,
      weather: prevState.weather,
      round: prevState.round,
      logs,
      visuals,
      sounds,
      dicePopups,
      stats,
    },
    unit,
    startCoord,
    path,
  );

  const finalCoord = executedPath[executedPath.length - 1] ?? { x: destX, z: destZ };
  const prevFacingCoord =
    executedPath.length > 1 ? executedPath[executedPath.length - 2] : startCoord;
  unit.x = finalCoord.x;
  unit.z = finalCoord.z;
  unit.facing = Math.atan2(finalCoord.x - prevFacingCoord.x, finalCoord.z - prevFacingCoord.z);
  unit.movedTilesThisTurn += executedPath.length;

  let slippedOnHazard = false;
  const isForestBiome = prevState.biome === 'forest';
  const touchedHazard =
    unit.alive &&
    !isUnitUntargetable(unit) &&
    !unit.canFly &&
    !unit.canWalkOnWater &&
    executedPath.some((p) => grid[p.z][p.x].terrainEffect === 'ice');
  if (touchedHazard) {
    const isKbImmune =
      Boolean(unit.knockbackImmune) ||
      unit.status.fortressTurns > 0 ||
      (!unit.isMonster && RACE_DEFINITIONS[unit.race].knockbackImmune);
    const roll = isKbImmune ? Math.max(rollDie(20), rollDie(20)) : rollDie(20);
    if (roll + unit.attributes.AGI < 12) {
      slippedOnHazard = true;
      unit.status.prone = true;
    }
  }

  const extraNote =
    unit.alive && unit.profession === 'swordsman' && unit.movedTilesThisTurn >= 3
      ? ' → Ímpeto de Combate pronto (+2 DC, +6 Dano)!'
      : '';

  if (slippedOnHazard) {
    sounds.push('hazard_trigger');
    visuals.push({
      id: nextId('vfx'),
      type: 'floating_text',
      to: { x: finalCoord.x, z: finalCoord.z },
      color: isForestBiome ? '#4ade80' : '#38bdf8',
      text: isForestBiome ? 'ENROSCOU! (Caído)' : 'ESCORREGOU! (Caído)',
    });
  }

  logs.push({
    id: nextId('log'),
    timestamp: formatTimeNow(),
    round: prevState.round,
    actorId: unit.id,
    actorName: unit.name,
    actorTeam: unit.team,
    actorClass: unit.unitClass,
    category: 'move',
    title: `${unit.name} moveu ${executedPath.length} casela${executedPath.length > 1 ? 's' : ''}`,
    summary: `(${startCoord.x},${startCoord.z}) → (${finalCoord.x},${finalCoord.z}) · 0 PA${
      stoppedByKill
        ? ' · Abatido por Reação no caminho!'
        : slippedOnHazard
          ? isForestBiome
            ? ' · Enroscou nos cipós (Caído)!'
            : ' · Escorregou no gelo (Caído)!'
          : ' (caminhada concluída)'
    }${extraNote}`,
  });

  const contractRuntime = cloneContractRuntime(prevState.contractRuntime);

  if (unit.alive) {
    checkPassiveVisionAlerts(units, contractRuntime, prevState.round, logs, visuals);

    if (unit.team === 'blue' && !unit.isEscortNpc && contractRuntime) {
      // Extraction: pick up cargo packages along stepped tiles & bank on safeZoneTiles
      if (contractRuntime.kind === 'extraction' && contractRuntime.cargoNodes) {
        for (const step of executedPath) {
          const node = contractRuntime.cargoNodes.find(
            (n) => !n.collected && n.x === step.x && n.z === step.z,
          );
          if (node) {
            node.collected = true;
            node.carriedByUnitId = unit.id;
            unit.backpack = addCargoToBackpack(unit.backpack ?? [], node.id, node.label);
            unit.cargoCarriedCount = (unit.cargoCarriedCount ?? 0) + 1;
            recomputeUnitOverload(unit);
            if (contractRuntime.firstCargoCollectedRound === undefined) {
              contractRuntime.firstCargoCollectedRound = prevState.round;
              if (
                contractRuntime.reinforcementTriggerMode === 'after_first_cargo' &&
                contractRuntime.nextReinforcementRound === undefined
              ) {
                contractRuntime.nextReinforcementRound =
                  prevState.round + (contractRuntime.reinforcementInterval ?? 2);
              }
            }
            sounds.push('buff');
            visuals.push({
              id: nextId('vfx'),
              type: 'floating_text',
              to: { x: step.x, z: step.z },
              color: '#fbbf24',
              text: 'MINÉRIO COLETADO!',
              subtext:
                (unit.overloadMovePenalty ?? 0) > 0
                  ? `-1 AGI/-1 ESQ · Sobrecarga (-${unit.overloadMovePenalty} Mov)`
                  : '2 slots · Diminuir Agilidade (-1 AGI/-1 ESQ)',
            });
            logs.push({
              id: nextId('log'),
              timestamp: formatTimeNow(),
              round: prevState.round,
              actorId: unit.id,
              actorName: unit.name,
              actorTeam: unit.team,
              actorClass: unit.unitClass,
              category: 'system',
              title: `${unit.name} recolheu ${node.label}!`,
              summary: `Pacote pesado (2 espaços na mochila) impõe Diminuir Agilidade (-1 AGI e -1 Esquiva enquanto carrega)${
                (unit.overloadMovePenalty ?? 0) > 0
                  ? ` e Sobrecarga (-${unit.overloadMovePenalty} Mov).`
                  : '.'
              } Leve até a Zona Segura ou acione o Recuo.`,
            });
          }
        }

        const onSafeZone = contractRuntime.safeZoneTiles.some(
          (t) => t.x === finalCoord.x && t.z === finalCoord.z,
        );
        if (onSafeZone && (unit.cargoCarriedCount ?? 0) > 0) {
          const delivered = unit.cargoCarriedCount ?? 0;
          contractRuntime.cargoExtracted = (contractRuntime.cargoExtracted ?? 0) + delivered;
          unit.cargoCarriedCount = 0;
          unit.backpack = stripCargoFromBackpack(unit.backpack ?? []);
          recomputeUnitOverload(unit);
          sounds.push('victory');
          visuals.push({
            id: nextId('vfx'),
            type: 'floating_text',
            to: { x: finalCoord.x, z: finalCoord.z },
            color: '#34d399',
            text: `+${delivered} CARGA EXTRAÍDA!`,
            subtext: `${contractRuntime.cargoExtracted}/${contractRuntime.cargoTotal ?? 4} seguras`,
          });
          logs.push({
            id: nextId('log'),
            timestamp: formatTimeNow(),
            round: prevState.round,
            actorId: unit.id,
            actorName: unit.name,
            actorTeam: unit.team,
            actorClass: unit.unitClass,
            category: 'system',
            title: `${unit.name} entregou ${delivered} carga(s) na Zona Segura!`,
            summary: `Total extraído: ${contractRuntime.cargoExtracted}/${contractRuntime.cargoTotal ?? 4}.`,
          });
        }
      }
    } else if (
      unit.team === 'blue' &&
      unit.isEscortNpc &&
      unit.npcRescued &&
      contractRuntime?.kind === 'rescue'
    ) {
      const reachedSafeZone = contractRuntime.safeZoneTiles.some(
        (t) => t.x === finalCoord.x && t.z === finalCoord.z,
      );
      if (reachedSafeZone) {
        const hpRatio = Number((unit.hp / Math.max(1, unit.maxHp)).toFixed(3));
        contractRuntime.rescuedNpcHpRatio = hpRatio;
        unit.alive = false;
        unit.npcEscaped = true;
        contractRuntime.escortEscapedCount = (contractRuntime.escortEscapedCount ?? 0) + 1;
        contractRuntime.escortEscaped = contractRuntime.escortEscapedCount;
        const rewardTierLabel =
          hpRatio >= 0.999
            ? '100% PV → Equipamento ÉPICO garantido!'
            : hpRatio > 0.5
              ? `${Math.round(hpRatio * 100)}% PV → Equipamento RARO garantido!`
              : `${Math.round(hpRatio * 100)}% PV → Resgate concluído!`;
        sounds.push('victory');
        visuals.push({
          id: nextId('vfx'),
          type: 'floating_text',
          to: { x: finalCoord.x, z: finalCoord.z },
          color: '#34d399',
          text: 'RESGATE CONCLUÍDO!',
          subtext: rewardTierLabel,
        });
        logs.push({
          id: nextId('log'),
          timestamp: formatTimeNow(),
          round: prevState.round,
          actorId: unit.id,
          actorName: unit.name,
          actorTeam: 'blue',
          actorClass: 'combatant',
          category: 'system',
          title: `${unit.name} alcançou a Zona Segura!`,
          summary: `Extração do batedor concluída (${rewardTierLabel})`,
        });
      }
    }
  }

  const finalized = finalizeState(
    prevState,
    grid,
    units,
    logs,
    stats,
    visuals,
    sounds,
    dicePopups,
    contractRuntime,
  );
  return {
    ...finalized,
    movePath: executedPath,
    movedUnitId: unit.id,
  };
}

function cloneUnits(units: CombatUnit[]): CombatUnit[] {
  return units.map((u) => ({
    ...u,
    attributes: { ...u.attributes },
    loadout: { ...u.loadout },
    skills: { ...(u.skills ?? {}) },
    cooldowns: { ...u.cooldowns },
    status: { ...u.status },
    statusResistances: u.statusResistances ? { ...u.statusResistances } : undefined,
    backpack: u.backpack ? u.backpack.map((e) => ({ ...e })) : undefined,
    creatureTags: u.creatureTags ? [...u.creatureTags] : undefined,
    immuneElements: u.immuneElements ? [...u.immuneElements] : undefined,
    absorbElements: u.absorbElements ? [...u.absorbElements] : undefined,
    rt: u.rt
      ? {
          ...u.rt,
          casting: u.rt.casting ? { ...u.rt.casting } : null,
          consuming: u.rt.consuming ? { ...u.rt.consuming } : null,
        }
      : undefined,
  }));
}

function cloneGrid(grid: TileData[][]): TileData[][] {
  return grid.map((row) => row.map((t) => ({ ...t })));
}

function handleSlainUnitPassive(
  slain: CombatUnit,
  grid: TileData[][],
  units: CombatUnit[],
  mapSize: MapSize,
  round: number,
  logs: CombatLogEntry[],
  visuals: VisualEvent[],
  sounds: SoundEventType[],
  stats: MatchStats,
  depth = 0,
): void {
  // Apenas heróis do jogador ficam invisíveis para permitir Ressuscitar; inimigos desaparecem totalmente.
  slain.hasCorpse =
    !slain.isMonster && slain.team === 'blue' && !slain.summonedByUnitId && !slain.isEscortNpc;
  if (slain.rt) {
    slain.rt.casting = null;
    slain.rt.consuming = null;
  }
  sounds.push(slain.team === 'blue' ? 'ally_death' : 'unit_death');
  const { width: mapW, height: mapH } = getGridDimensions(grid);
  if (slain.deathFirePool) {
    const startX = Math.max(0, Math.min(mapW - 2, slain.x));
    const startZ = Math.max(0, Math.min(mapH - 2, slain.z));
    const poolCoords = getAoe2x2Coords(startX, startZ, mapW, mapH);
    for (const c of poolCoords) {
      const t = grid[c.z]?.[c.x];
      if (t) {
        t.scorchMark = true;
        t.fireTurns = Math.max(t.fireTurns ?? 0, 2);
      }
    }
    visuals.push({
      id: nextId('vfx'),
      type: 'explosion',
      to: { x: slain.x, z: slain.z },
      color: '#f97316',
      style: 'fire',
    });
    visuals.push({
      id: nextId('vfx'),
      type: 'floating_text',
      to: { x: slain.x, z: slain.z },
      color: '#fb923c',
      text: 'POÇA INCENDIÁRIA 2×2!',
    });
    logs.push({
      id: nextId('log'),
      timestamp: formatTimeNow(),
      round,
      actorId: slain.id,
      actorName: slain.name,
      actorTeam: slain.team,
      actorClass: slain.unitClass,
      category: 'synergy',
      title: `Poça Incendiária — ${slain.name}`,
      summary: `Ao morrer em (${slain.x},${slain.z}), espalhou chamas em área 2×2 por 2 rodadas.`,
      synergiesTriggered: ['Poça Incendiária'],
    });
  }

  if (slain.deathExplosionDamage && slain.deathExplosionDamage > 0 && depth < 3) {
    const elem = slain.deathExplosionElement ?? 'Fogo';
    const startX = Math.max(0, Math.min(mapW - 2, slain.x));
    const startZ = Math.max(0, Math.min(mapH - 2, slain.z));
    const blastCoords = getAoe2x2Coords(startX, startZ, mapW, mapH);
    sounds.push('explosion');
    visuals.push({
      id: nextId('vfx'),
      type: 'explosion',
      to: { x: slain.x, z: slain.z },
      color: '#f97316',
      style: 'fire',
    });
    visuals.push({
      id: nextId('vfx'),
      type: 'floating_text',
      to: { x: slain.x, z: slain.z },
      color: '#fb923c',
      text: 'DETONAÇÃO FINAL 2×2!',
    });
    for (const c of blastCoords) {
      const t = grid[c.z]?.[c.x];
      if (t) t.scorchMark = true;
      const victim = units.find(
        (u) => u.alive && !isUnitUntargetable(u) && u.x === c.x && u.z === c.z,
      );
      if (victim) {
        const mult = getElementMultiplier(elem, victim.element);
        const preRdExp = Math.round(slain.deathExplosionDamage * mult);
        const expRes = applyRdWithMinimumFloor(preRdExp, victim.magicRd);
        const mitigatedExp = expRes.mitigated;
        const dmg = expRes.finalDamage;
        const hpBefore = victim.hp;
        const wasAliveBefore = victim.alive;
        victim.hp = Math.max(0, victim.hp - dmg);
        if (victim.hp === 0) {
          victim.alive = false;
          if (victim.team === 'blue') stats.blueDeaths = (stats.blueDeaths ?? 0) + 1;
        }
        if (slain.team === 'blue') stats.blueDamageDealt += dmg;
        else stats.redDamageDealt += dmg;
        recordDamageSummary(
          stats,
          slain,
          victim,
          dmg,
          hpBefore - victim.hp,
          mitigatedExp,
          'magic',
          wasAliveBefore,
        );
        visuals.push({
          id: nextId('vfx'),
          type: 'floating_text',
          to: { x: victim.x, z: victim.z },
          color: '#fb923c',
          text: `-${dmg} ${elem}`,
          subtext: 'Detonação Final',
        });
        logs.push({
          id: nextId('log'),
          timestamp: formatTimeNow(),
          round,
          actorId: slain.id,
          actorName: slain.name,
          actorTeam: slain.team,
          actorClass: slain.unitClass,
          category: 'damage',
          title: `Detonação Final — ${slain.name} atingiu ${victim.name}`,
          summary: `Explosão 2×2 (${slain.deathExplosionDamage} ${elem}): ${dmg} PV (${hpBefore} → ${victim.hp}).`,
          totalDamage: dmg,
          hpBefore,
          hpAfter: victim.hp,
          maxHp: victim.maxHp,
          synergiesTriggered: ['Detonação Final'],
        });
        if (!victim.alive) {
          handleSlainUnitPassive(victim, grid, units, mapSize, round, logs, visuals, sounds, stats, depth + 1);
        }
      }
    }
  }

  // Eclosão de Emergência (Ovo de Besouro-Ladrão -> Besouro-Ladrão)
  if (slain.deathHatchSubclass) {
    const hatchSub = MONSTER_SUBCLASSES[slain.deathHatchSubclass];
    if (hatchSub) {
      const candidateCoords: GridCoord[] = [{ x: slain.x, z: slain.z }];
      for (let dz = -1; dz <= 1; dz++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dz === 0) continue;
          const nx = slain.x + dx;
          const nz = slain.z + dz;
          if (nx >= 0 && nx < mapW && nz >= 0 && nz < mapH) {
            candidateCoords.push({ x: nx, z: nz });
          }
        }
      }
      const spawnCoord = candidateCoords.find(
        (c) =>
          isTilePassable(grid[c.z][c.x]) &&
          !units.some((u) => u.alive && u.x === c.x && u.z === c.z),
      );
      if (spawnCoord) {
        const hatchDerived = deriveBestiaryCanonicalStats(hatchSub);
        const hatchMaxHp = Math.max(20, Math.round(hatchSub.maxHp));
        const hatchHp = Math.max(12, Math.round(hatchMaxHp * 0.5));
        const initRoll = rollDie(6);
        const hatchedUnit: CombatUnit = {
          id: nextId(`unit_${slain.team}_hatch`),
          draftId: `hatch_${slain.id}`,
          name: `${hatchSub.name} (Eclodido)`,
          team: slain.team,
          unitClass: hatchSub.familyId,
          isMonster: true,
          monsterSubclass: hatchSub.id,
          visualScale: 1,
          race: 'human',
          element: hatchSub.element,
          creatureTags: hatchSub.creatureTags ?? hatchDerived.creatureTags,
          immuneElements: hatchSub.immuneElements,
          absorbElements: hatchSub.absorbElements,
          equippedArmorName: hatchSub.equippedArmorName,
          loadout: { ...slain.loadout },
          level: 1,
          skills: {},
          attributes: { ...hatchSub.attributes, SOR: hatchSub.attributes.SOR ?? hatchDerived.sor },
          x: spawnCoord.x,
          z: spawnCoord.z,
          facing: slain.facing,
          hp: hatchHp,
          maxHp: hatchMaxHp,
          pm: hatchSub.maxPm,
          maxPm: hatchSub.maxPm,
          def: hatchDerived.def,
          defm: hatchDerived.defm,
          physicalRd: hatchDerived.rd,
          physicalRdShred: 0,
          magicRd: computeCanonicalRdFromDef(hatchDerived.defm),
          baseFlee: hatchDerived.flee,
          accuracy: hatchDerived.accuracy,
          atk: hatchDerived.atk,
          matk: hatchDerived.matk,
          speed: hatchDerived.speed,
          initMod: hatchSub.initMod,
          initiative: hatchSub.initMod + initRoll,
          initiativeRoll: initRoll,
          attackDcBonus: hatchSub.attackDc - BASE_ATTACK_DC,
          weaponDamage: 0,
          damageScale: slain.damageScale ?? 1,
          magicGearDamage: 0,
          weaponRange: hatchDerived.range,
          isRangedWeapon: hatchSub.isRanged || hatchDerived.range > 1,
          shieldRd: 0,
          hasDualWield: false,
          hasShield: false,
          hasFreeOffHand: false,
          isTwoHanded: false,
          spellPmDiscount: 0,
          healBonusPct: 0,
          miracleRangeBonus: 0,
          requiresReloadAfterShot: false,
          setRangedRdBonus: 0,
          setIgnorePhysicalRd: 0,
          setFireMagicDamageBonus: 0,
          setMagicDcBonus: 0,
          setFlatHealBonus: 0,
          setBlessingStatBonus: 0,
          needsReload: false,
          canFly: hatchSub.canFly,
          incorporeal: hatchSub.incorporeal,
          ignoresDimLight: hatchSub.ignoresDimLight,
          knockbackImmune: hatchSub.knockbackImmune,
          metabolicImmune: hatchSub.metabolicImmune,
          bleedImmune: hatchSub.bleedImmune,
          viscousSlimeDebuff: hatchSub.viscousSlimeDebuff,
          retaliationFireDamage: hatchSub.retaliationFireDamage,
          deathFirePool: hatchSub.deathFirePool,
          deathExplosionDamage: hatchSub.deathExplosionDamage,
          deathExplosionElement: hatchSub.deathExplosionElement,
          berserkerPassive: hatchSub.berserkerPassive,
          isBoss: false,
          bossCounterOnCrit: false,
          bestiaryLevel: hatchSub.bestiaryLevel,
          monsterRace: hatchSub.monsterRace,
          aiProfile: hatchSub.aiProfile,
          acrobaticLeapReaction: hatchSub.acrobaticLeapReaction,
          acrobaticLeapCooldownLeft: 0,
          hallucinationTeleportReaction: hatchSub.hallucinationTeleportReaction,
          hallucinationTeleportCooldownLeft: 0,
          magicSenseRadius: hatchSub.magicSenseRadius,
          magicSenseMoveBonus: hatchSub.magicSenseMoveBonus,
          magicSenseAgiUpTurns: hatchSub.magicSenseAgiUpTurns,
          canWalkOnWater: hatchSub.canWalkOnWater,
          holyVulnerabilityMult: hatchSub.holyVulnerabilityMult,
          spawnAtQueueFrontNextRound: slain.monsterSubclass === 'ovo_besouro_ladrao',
          territorialEngaged: true,
          alive: true,
          pa: 2,
          maxPa: 2,
          paRegen: 2,
          hasTakenFirstTurn: false,
          moveTilesLeft: 0,
          freeMoveAvailable: true,
          hasMovedThisTurn: false,
          movedTilesThisTurn: 0,
          usedBasicAttackThisTurn: false,
          usedSkillThisTurn: false,
          usedMonsterSpecialSkillThisTurn: false,
          usedMonsterActionThisTurn: false,
          usedSprintThisTurn: false,
          usedConsumableThisTurn: false,
          potionsLeft: 0,
          cooldowns: {},
          status: createEmptyUnitStatus(),
        };
        units.push(hatchedUnit);
        ensureUnitSummary(stats, hatchedUnit);
        sounds.push('buff');
        visuals.push({
          id: nextId('vfx'),
          type: 'buff_ring',
          to: spawnCoord,
          color: '#f59e0b',
          style: 'buff',
        });
        visuals.push({
          id: nextId('vfx'),
          type: 'floating_text',
          to: spawnCoord,
          color: '#fbbf24',
          text: 'ECLODIU!',
          subtext:
            slain.monsterSubclass === 'ovo_besouro_ladrao'
              ? `${hatchSub.name} (1º na próx. rodada)`
              : `${hatchSub.name} entrou no combate!`,
        });
        logs.push({
          id: nextId('log'),
          timestamp: formatTimeNow(),
          round,
          actorId: hatchedUnit.id,
          actorName: slain.name,
          actorTeam: slain.team,
          actorClass: slain.unitClass,
          category: 'synergy',
          title: `Eclosão de Emergência — ${slain.name}`,
          summary:
            slain.monsterSubclass === 'ovo_besouro_ladrao'
              ? `A casca se rompeu e um ${hatchSub.name} (${hatchHp} PV) surgiu em (${spawnCoord.x},${spawnCoord.z}), entrando em 1º na fila para agir na próxima rodada!`
              : `A casca se rompeu e um ${hatchSub.name} (${hatchHp} PV) saltou imediatamente para o combate em (${spawnCoord.x},${spawnCoord.z})!`,
          synergiesTriggered: ['Eclosão de Emergência'],
        });
      }
    }
  }
}

function triggerBarrelExplosion(
  bx: number,
  bz: number,
  sourceUnit: CombatUnit,
  grid: TileData[][],
  units: CombatUnit[],
  mapSize: MapSize,
  round: number,
  logs: CombatLogEntry[],
  visuals: VisualEvent[],
  sounds: SoundEventType[],
  dicePopups: DicePopupEvent[],
  stats: MatchStats,
  depth = 0,
): void {
  const tile = grid[bz]?.[bx];
  if (!tile || tile.obstacle !== 'explosive_barrel' || tile.destroyed || depth > 5) return;

  tile.destroyed = true;
  tile.obstacleHp = 0;
  tile.scorchMark = true;
  stats.barrelsDetonated += 1;
  sounds.push('explosion');

  visuals.push({
    id: nextId('vfx'),
    type: 'explosion',
    to: { x: bx, z: bz },
    color: '#f97316',
    style: 'fire',
  });

  const { width: bMapW, height: bMapH } = getGridDimensions(grid);
  const barrelHitUnitIds = new Set<string>();
  for (let dz = -1; dz <= 1; dz++) {
    for (let dx = -1; dx <= 1; dx++) {
      const nx = bx + dx;
      const nz = bz + dz;
      if (nx < 0 || nx >= bMapW || nz < 0 || nz >= bMapH) continue;
      grid[nz][nx].scorchMark = true;

      const victim = units.find(
        (u) =>
          u.alive &&
          !isUnitUntargetable(u) &&
          !barrelHitUnitIds.has(u.id) &&
          unitOccupiesTile(u, nx, nz),
      );
      if (victim) {
        barrelHitUnitIds.add(victim.id);
        const rawFire = 32;
        const agiRoll = rollDie(20);
        const totalEscape = agiRoll + victim.baseFlee;
        const dc = 14;
        const dodgedHalf = totalEscape >= dc;
        const elemMult = getElementMultiplier('Fogo', victim.element);
        const amuletMult =
          !victim.isMonster && AMULETS[victim.loadout.amulet].elementalAffinity === 'Fogo'
            ? 0.75
            : 1.0;
        const preRd = Math.round((dodgedHalf ? rawFire * 0.5 : rawFire) * elemMult * amuletMult);
        const barrelRes = applyRdWithMinimumFloor(preRd, victim.magicRd);
        const mitigatedBarrel = barrelRes.mitigated;
        const finalDmg = barrelRes.finalDamage;

        const hpBefore = victim.hp;
        const wasAliveBefore = victim.alive;
        victim.hp = Math.max(0, victim.hp - finalDmg);
        if (victim.hp === 0) {
          victim.alive = false;
          if (victim.team === 'blue') stats.blueDeaths = (stats.blueDeaths ?? 0) + 1;
        }

        if (sourceUnit.team === 'blue') stats.blueDamageDealt += finalDmg;
        else stats.redDamageDealt += finalDmg;
        recordDamageSummary(
          stats,
          sourceUnit,
          victim,
          finalDmg,
          hpBefore - victim.hp,
          mitigatedBarrel,
          'magic',
          wasAliveBefore,
        );

        // Esquiva de Explosão rolada em segredo (registrada apenas no log e texto flutuante)

        visuals.push({
          id: nextId('vfx'),
          type: 'hit_reaction',
          from: { x: bx, z: bz },
          to: { x: victim.x, z: victim.z },
          targetUnitId: victim.id,
          isHit: true,
          color: '#f97316',
        });
        visuals.push({
          id: nextId('vfx'),
          type: 'floating_text',
          to: { x: victim.x, z: victim.z },
          color: '#fb923c',
          text: `-${finalDmg}`,
          subtext: dodgedHalf ? '½ Dano Fogo' : 'Explosão!',
        });

        logs.push({
          id: nextId('log'),
          timestamp: formatTimeNow(),
          round,
          actorId: sourceUnit.id,
          actorName: sourceUnit.name,
          actorTeam: sourceUnit.team,
          actorClass: sourceUnit.unitClass,
          category: 'damage',
          title: `Barril Explosivo atingiu ${victim.name}`,
          summary: `Esquiva DC ${dc}: 1d20(${agiRoll})+${victim.baseFlee}=${totalEscape} → ${finalDmg} Dano Fogo (RD Mág ${victim.magicRd})`,
          rawDamage: preRd,
          rdAbsorbed: victim.magicRd,
          totalDamage: finalDmg,
          hpBefore,
          hpAfter: victim.hp,
          maxHp: victim.maxHp,
        });

        if (!victim.alive) {
          handleSlainUnitPassive(victim, grid, units, mapSize, round, logs, visuals, sounds, stats);
        }
      }

      if (!(dx === 0 && dz === 0)) {
        const chainTile = grid[nz][nx];
        if (chainTile.obstacle === 'explosive_barrel' && !chainTile.destroyed) {
          triggerBarrelExplosion(
            nx,
            nz,
            sourceUnit,
            grid,
            units,
            mapSize,
            round,
            logs,
            visuals,
            sounds,
            dicePopups,
            stats,
            depth + 1,
          );
        }
      }
    }
  }
}

function getPhysicalRangedProjectileInfo(
  attacker: CombatUnit,
  _skill: SkillDefinition,
): {
  style: 'arrow' | 'bullet' | 'dart';
  launchSound: SoundEventType;
  hitSound: SoundEventType;
  color: string;
} {
  const mhCat = !attacker.isMonster ? MAIN_HAND_WEAPONS[attacker.loadout.mainHand]?.weaponCategory : null;
  const isFirearm =
    !attacker.isMonster &&
    (mhCat === 'pistol_1h' ||
      mhCat === 'rifle_2h' ||
      attacker.loadout.offHand === 'offhand_pistol');
  if (isFirearm) {
    return {
      style: 'bullet',
      launchSound: 'gunshot',
      hitSound: 'bullet_hit',
      color: '#fbbf24',
    };
  }
  if (
    attacker.isMonster &&
    (attacker.monsterSubclass === 'goblin_furtivo' ||
      attacker.monsterSubclass === 'harpia_cacadora')
  ) {
    return {
      style: 'dart',
      launchSound: 'bow',
      hitSound: 'arrow_hit',
      color: attacker.monsterSubclass === 'goblin_furtivo' ? '#4ade80' : '#bae6fd',
    };
  }
  return {
    style: 'arrow',
    launchSound: 'bow',
    hitSound: 'arrow_hit',
    color: '#a3e635',
  };
}

function getUnitStatusAttackLevel(unit: CombatUnit): number {
  if (unit.isMonster && unit.bestiaryLevel !== undefined && unit.bestiaryLevel > 0) {
    return unit.bestiaryLevel;
  }
  return Math.max(1, unit.level);
}

function getStatusAttackSaveDc(
  attacker: CombatUnit,
  chanceHintPct?: number,
): { dc: number; levelLabel: string } {
  const lv = getUnitStatusAttackLevel(attacker);
  // Bestiary monsters scale on RO levels (1..70+); heroes scale on tactical levels (1..12+)
  // +4 DC (+20% application chance on 1d20 + VIG vs DC) across ALL status effects
  let dc = attacker.isMonster
    ? 15 + Math.min(9, Math.floor(lv / 5))
    : 15 + Math.min(9, lv);
  if (chanceHintPct !== undefined && chanceHintPct < 100) {
    if (chanceHintPct <= 25) dc -= 2;
    else if (chanceHintPct <= 35) dc -= 1;
    else if (chanceHintPct >= 75) dc += 2;
    else if (chanceHintPct >= 60) dc += 1;
  }
  dc = Math.max(13, Math.min(26, dc));
  return { dc, levelLabel: `Nv ${lv}` };
}

/**
 * Universal resistance test for EVERY status-inflicting attack or debuff.
 * Defender rolls 1d20 + VIG vs attacker's Level DC.
 * Resistance test details are recorded in the Combat Log only (no on-screen dice popup or RESISTIU floating text).
 * Returns true if the defender FAILED the save (status applies), false if RESISTED.
 */
function rollStatusApplicationSave(
  attacker: CombatUnit,
  defender: CombatUnit,
  statusLabel: string,
  sourceName: string,
  stateContext: {
    round: number;
    logs: CombatLogEntry[];
    visuals: VisualEvent[];
    dicePopups: DicePopupEvent[];
    rng?: DeterministicRngState;
  },
  options?: {
    chanceHintPct?: number;
    extraResistBonus?: number;
    triggeredSynergies?: string[];
  },
): boolean {
  const { dc, levelLabel } = getStatusAttackSaveDc(attacker, options?.chanceHintPct);
  const vigBonus = defender.attributes.VIG;
  // Seção 6.5.3 — Resistência a status = min(50, floor(VIG * 1.5)) + equipamento
  const vigResistPct = computeCanonicalStatusResistFromVig(vigBonus);
  const sorBonus = Math.floor((attacker.attributes.SOR ?? 2) / 4);
  const extraBonus = options?.extraResistBonus ?? 0;
  // Passo 13: sorteio determinístico por Shuffle Bag (< 5% independente, >= 5% saco)
  const resistChancePct = Math.max(
    0,
    Math.min(
      95,
      Math.round(vigResistPct + extraBonus * 4 - Math.max(0, dc - 12) * 2 - sorBonus * 2),
    ),
  );
  const resisted = stateContext.rng
    ? drawFromShuffleBag(stateContext.rng, defender.id, 'status_resist', resistChancePct)
    : (() => {
        const roll = rollDie(20);
        const total = roll + vigBonus + extraBonus;
        return roll === 20 ? true : roll === 1 ? false : total >= dc;
      })();

  if (!resisted) {
    options?.triggeredSynergies?.push(statusLabel);
    stateContext.visuals.push({
      id: nextId('vfx'),
      type: 'floating_text',
      to: { x: defender.x, z: defender.z },
      color: '#c084fc',
      text: statusLabel,
      delayMs: 140,
    });
  }

  stateContext.logs.push({
    id: nextId('log'),
    timestamp: formatTimeNow(),
    round: stateContext.round,
    actorId: defender.id,
    actorName: defender.name,
    actorTeam: defender.team,
    actorClass: defender.unitClass,
    category: 'status',
    title: `Teste de Vigor (${statusLabel}) — ${defender.name} vs ${attacker.name} (${levelLabel})`,
    summary: `Resistência ${resistChancePct}% (VIG ${vigBonus}${extraBonus > 0 ? ` +${extraBonus}` : ''} vs DC ${dc}, ${sourceName}) → ${
      resisted ? `RESISTIU a ${statusLabel}!` : `Falhou e sofreu ${statusLabel}!`
    }`,
  });

  return !resisted;
}

function resolveSingleTargetAttack(
  stateContext: {
    grid: TileData[][];
    units: CombatUnit[];
    mapSize: MapSize;
    weather: WeatherType;
    round: number;
    logs: CombatLogEntry[];
    visuals: VisualEvent[];
    sounds: SoundEventType[];
    dicePopups: DicePopupEvent[];
    stats: MatchStats;
    rng?: DeterministicRngState;
  },
  attacker: CombatUnit,
  targetEnemy: CombatUnit,
  skill: SkillDefinition,
  coverLevel: 'none' | 'half' | 'full',
  hitLabelSuffix = '',
  chosenElement?: ElementType,
  guaranteedAutoHit = false,
  vfxDelayMs = 0,
): boolean {
  const { grid, units, mapSize, weather, round, logs, visuals, sounds, dicePopups, stats } =
    stateContext;

  if (isUnitUntargetable(targetEnemy)) {
    return false;
  }

  // Monstros passivos/territoriais (e guardas) ficam imediatamente agressivos ao serem atacados de QUALQUER distância
  if (targetEnemy.isMonster && targetEnemy.team !== attacker.team) {
    if (!targetEnemy.territorialEngaged) {
      targetEnemy.territorialEngaged = true;
      if (targetEnemy.rt) {
        targetEnemy.rt.decisionTimerSec = 0;
        targetEnemy.rt.ambushRevealed = true;
      }
      visuals.push({
        id: nextId('vfx'),
        type: 'floating_text',
        to: { x: targetEnemy.x, z: targetEnemy.z },
        color: '#ef4444',
        text: 'HOSTIL!',
        subtext: 'Provocado por ataque',
      });
      logs.push({
        id: nextId('log'),
        timestamp: formatTimeNow(),
        round,
        actorId: targetEnemy.id,
        actorName: targetEnemy.name,
        actorTeam: targetEnemy.team,
        actorClass: targetEnemy.unitClass,
        category: 'system',
        title: `${targetEnemy.name} ficou agressivo após ser atacado por ${attacker.name}!`,
        summary: 'Monstro passivo/territorial despertou imediatamente ao sofrer ataque (sem limite de distância).',
      });
    }
    // Assistente & Troca de Alvo (ex.: Besouro-Ladrão Dourado): desperta se qualquer aliado for atacado
    for (const allyUnit of units) {
      if (!allyUnit.alive || allyUnit.team !== targetEnemy.team || !allyUnit.isMonster) {
        continue;
      }
      if (allyUnit.switchTargetOnProximityOrAssist && allyUnit.id !== targetEnemy.id) {
        allyUnit.lastAllyAttackerId = attacker.id;
      }
      if (allyUnit.assistWakeOnAllyAttacked && !allyUnit.territorialEngaged) {
        allyUnit.territorialEngaged = true;
        if (allyUnit.rt) {
          allyUnit.rt.decisionTimerSec = 0;
        }
        visuals.push({
          id: nextId('vfx'),
          type: 'floating_text',
          to: { x: allyUnit.x, z: allyUnit.z },
          color: '#fbbf24',
          text: 'ASSISTENTE!',
          subtext: `${targetEnemy.name} atacado`,
        });
        logs.push({
          id: nextId('log'),
          timestamp: formatTimeNow(),
          round,
          actorId: allyUnit.id,
          actorName: allyUnit.name,
          actorTeam: allyUnit.team,
          actorClass: allyUnit.unitClass,
          category: 'system',
          title: `${allyUnit.name} despertou para defender ${targetEnemy.name}!`,
          summary: `Comportamento Assistente ativado após ${attacker.name} atacar um aliado.`,
        });
      }
    }
  }

  // Escudo Sagrado / Angelus: blocks 100% of ranged attacks crossing or targeting barrier tile
  const effRange = getEffectiveSkillRange(attacker, skill);
  if (
    effRange > 1 &&
    isRangedBlockedBySacredBarrier(grid, mapSize, attacker.x, attacker.z, targetEnemy.x, targetEnemy.z)
  ) {
    sounds.push('buff');
    visuals.push({
      id: nextId('vfx'),
      type: 'buff_ring',
      to: { x: targetEnemy.x, z: targetEnemy.z },
      color: '#fde047',
      style: 'buff',
    });
    visuals.push({
      id: nextId('vfx'),
      type: 'floating_text',
      to: { x: targetEnemy.x, z: targetEnemy.z },
      color: '#fde047',
      text: 'ESCUDO SAGRADO!',
      subtext: 'Ataque à distância anulado',
    });
    logs.push({
      id: nextId('log'),
      timestamp: formatTimeNow(),
      round,
      actorId: attacker.id,
      actorName: attacker.name,
      actorTeam: attacker.team,
      actorClass: attacker.unitClass,
      category: 'status',
      title: `Escudo Sagrado bloqueou ${attacker.name} (${skill.name})`,
      summary: `A barreira luminosa absorveu 100% do ataque à distância contra ${targetEnemy.name}.`,
    });
    return false;
  }

  // Escudo Sagrado Mágico (Flor do Luar): anula 100% das magias direcionadas a alvos dentro da zona 3x3 fixa
  if (skill.damageKind === 'magic' && isUnitProtectedByMagicNullifyZone(grid, targetEnemy)) {
    sounds.push('buff');
    visuals.push({
      id: nextId('vfx'),
      type: 'buff_ring',
      to: { x: targetEnemy.x, z: targetEnemy.z },
      color: '#f59e0b',
      style: 'buff',
    });
    visuals.push({
      id: nextId('vfx'),
      type: 'floating_text',
      to: { x: targetEnemy.x, z: targetEnemy.z },
      color: '#fde047',
      text: 'MAGIA ANULADA!',
      subtext: 'Escudo Sagrado (3×3)',
    });
    logs.push({
      id: nextId('log'),
      timestamp: formatTimeNow(),
      round,
      actorId: attacker.id,
      actorName: attacker.name,
      actorTeam: attacker.team,
      actorClass: attacker.unitClass,
      category: 'status',
      title: `Escudo Sagrado anulou ${skill.name} de ${attacker.name}`,
      summary: `A zona fixa anti-magia protegeu ${targetEnemy.name}, anulando 100% do ataque mágico.`,
    });
    return false;
  }

  const { width: gridW, height: gridH } = getGridDimensions(grid);
  const tempState: GameState = {
    phase: 'combat',
    mapSize,
    mapWidth: gridW,
    mapHeight: gridH,
    mapSeed: 0,
    weather,
    grid,
    units,
    initiativeOrder: [],
    activeTurnIndex: 0,
    round,
    winner: null,
    logs,
    stats,
  };

  const calc = computeAttackVsUnitNumbers(tempState, attacker, targetEnemy, skill, coverLevel, chosenElement);
  // Consume Ajudar (+2 DC) & Furtividade Emboscada (+4 DC / +25% dano) on attack attempt
  if (attacker.status.assistedDcBonus > 0) {
    attacker.status.assistedDcBonus = 0;
  }
  if ((attacker.status.stealthAmbushTurns ?? 0) > 0) {
    attacker.status.stealthAmbushTurns = 0;
    attacker.status.stealthAmbushDcBonus = 0;
    attacker.status.stealthAmbushDmgPct = 0;
  }

  // Lunático: Salto Acrobático (reação 0 PA ao ser alvo corpo a corpo -> salta até 2 caselas e ganha +4 ESQ)
  if (
    !calc.isRangedAttack &&
    targetEnemy.acrobaticLeapReaction &&
    (targetEnemy.acrobaticLeapCooldownLeft ?? 0) === 0 &&
    !targetEnemy.status.prone &&
    targetEnemy.status.rootedTurns === 0 &&
    targetEnemy.status.stunnedTurns === 0 &&
    (targetEnemy.status.asleepTurns ?? 0) === 0 &&
    targetEnemy.status.paralyzedTurns === 0 &&
    targetEnemy.status.petrifiedTurns === 0 &&
    (targetEnemy.status.cocoonTurns ?? 0) === 0
  ) {
    const leapDist = targetEnemy.acrobaticLeapReaction.distance;
    const leapFlee = targetEnemy.acrobaticLeapReaction.fleeBonus;
    const curDistToAtk = gridDistance(attacker, targetEnemy);
    const candidates: Array<{ x: number; z: number; score: number }> = [];
    for (let dz = -leapDist; dz <= leapDist; dz++) {
      for (let dx = -leapDist; dx <= leapDist; dx++) {
        if (dx === 0 && dz === 0) continue;
        const stepDist = Math.abs(dx) + Math.abs(dz);
        if (stepDist > leapDist) continue;
        const nx = targetEnemy.x + dx;
        const nz = targetEnemy.z + dz;
        if (nx < 0 || nx >= gridW || nz < 0 || nz >= gridH) continue;
        if (!isTilePassable(grid[nz][nx])) continue;
        if (units.some((u) => u.alive && u.x === nx && u.z === nz)) continue;
        const nextDistToAtk = gridDistance(attacker, { x: nx, z: nz });
        if (nextDistToAtk <= curDistToAtk) continue;
        candidates.push({
          x: nx,
          z: nz,
          score: nextDistToAtk * 10 + stepDist,
        });
      }
    }
    candidates.sort((a, b) => b.score - a.score);
    if (candidates.length > 0) {
      const dest = candidates[0];
      const prevX = targetEnemy.x;
      const prevZ = targetEnemy.z;
      targetEnemy.x = dest.x;
      targetEnemy.z = dest.z;
      targetEnemy.acrobaticLeapCooldownLeft = targetEnemy.acrobaticLeapReaction.cooldown + 1;
      calc.defenderFleeTotal += leapFlee;
      calc.fleeMod += leapFlee;
      calc.situationalNotes.push(`Salto Acrobático (+${leapFlee} ESQ)`);
      sounds.push('footstep');
      visuals.push({
        id: nextId('vfx'),
        type: 'floating_text',
        to: { x: dest.x, z: dest.z },
        color: '#38bdf8',
        text: `SALTO ACROBÁTICO! +${leapFlee} ESQ`,
        subtext: 'Reação 0 PA',
      });
      logs.push({
        id: nextId('log'),
        timestamp: formatTimeNow(),
        round,
        actorId: targetEnemy.id,
        actorName: targetEnemy.name,
        actorTeam: targetEnemy.team,
        actorClass: targetEnemy.unitClass,
        category: 'status',
        title: `Salto Acrobático — ${targetEnemy.name}`,
        summary: `Saltou de (${prevX},${prevZ}) para (${dest.x},${dest.z}) ao ser atacado corpo a corpo por ${attacker.name} (+${leapFlee} ESQ neste ataque)!`,
        synergiesTriggered: ['Salto Acrobático'],
      });
    }
  }

  // Pipeline Canônico de 13 Etapas (Bíblia de Modificação — Seção 3.2)
  const rng =
    stateContext.rng ??
    createDeterministicRngState(
      hashStringToSeed(`${round}:${attacker.id}:${targetEnemy.id}:${skill.id}`),
    );
  const attackerElev = grid[attacker.z]?.[attacker.x]?.elevation ?? 0;
  const defenderElev = grid[targetEnemy.z]?.[targetEnemy.x]?.elevation ?? 0;
  let terrainMult = 1.0;
  if (attackerElev > defenderElev) terrainMult *= 1.1;
  else if (attackerElev < defenderElev) terrainMult *= 0.9;
  // RO Online: obstáculos não aplicam penalidade de cobertura ao dano.

  const autoFail = guaranteedAutoHit ? 'Golpe Garantido' : calc.autoFailReason;
  const isParalyzedMelee = targetEnemy.status.paralyzedTurns > 0 && !calc.isRangedAttack;

  const canonical = resolveCanonicalDamagePipeline({
    attacker,
    defender: targetEnemy,
    skill,
    damageKind: calc.damageKind,
    attackElement: calc.attackElement,
    isBasicAttack: Boolean(skill.isBasicAttack),
    sizeMult: 1.0,
    terrainMult,
    accuracyBonus: autoFail ? 200 : calc.attackerDc - BASE_ATTACK_DC,
    fleeBonus: calc.fleeMod,
    critChanceBonus: isParalyzedMelee ? 100 : 0,
    rdBonus: calc.effectiveRd - (calc.damageKind === 'magic' ? targetEnemy.magicRd : targetEnemy.physicalRd),
    rng,
  });

  const isHit =
    canonical.outcome === 'hit' ||
    canonical.outcome === 'crit' ||
    canonical.outcome === 'absorb';
  const isCrit = canonical.outcome === 'crit';
  const isPerfectDodge = canonical.outcome === 'perfect_dodge';
  const isElementImmune = canonical.outcome === 'immune';
  const isElementAbsorb = canonical.outcome === 'absorb';

  const d20Roll = isHit ? (isCrit ? 1 : 10) : 20;
  const totalDodge = targetEnemy.baseFlee + calc.fleeMod;

  const dodgeBreakdown: InvertedDodgeBreakdown = {
    attackerDc: calc.attackerDc,
    dcParts: calc.dcParts,
    d20Roll,
    defenderFleeBase: targetEnemy.baseFlee,
    situationalFleeMod: calc.fleeMod,
    totalDodge,
    autoFailReason: autoFail,
    isHit,
    isCrit,
    reasons: calc.situationalNotes,
  };

  const dodgeBonuses: DiceBonusItem[] = [
    { label: 'ESQ Base', value: `${targetEnemy.baseFlee >= 0 ? '+' : ''}${targetEnemy.baseFlee}` },
  ];
  if (calc.fleeMod !== 0) {
    dodgeBonuses.push({
      label: 'Mod. Tático',
      value: `${calc.fleeMod >= 0 ? '+' : ''}${calc.fleeMod}`,
    });
  }

  const applyDefenderMeleeRetaliations = (wasDodged: boolean, landedDamage = 0) => {
    if (calc.isRangedAttack || !attacker.alive) return;

    // 1. Magma Golem Aura
    if (targetEnemy.retaliationFireDamage && targetEnemy.retaliationFireDamage > 0) {
      const retElemMult = getElementMultiplier('Fogo', attacker.element);
      const retRaw = Math.round(targetEnemy.retaliationFireDamage * retElemMult);
      const retRes = applyRdWithMinimumFloor(retRaw, attacker.magicRd);
      const retMit = retRes.mitigated;
      const retDmg = retRes.finalDamage;
      const atkHpBefore = attacker.hp;
      const atkWasAlive = attacker.alive;
      attacker.hp = Math.max(0, attacker.hp - retDmg);
      if (attacker.hp === 0) {
        attacker.alive = false;
        if (attacker.team === 'blue') stats.blueDeaths = (stats.blueDeaths ?? 0) + 1;
      }
      if (targetEnemy.team === 'blue') stats.blueDamageDealt += retDmg;
      else stats.redDamageDealt += retDmg;
      recordDamageSummary(
        stats,
        targetEnemy,
        attacker,
        retDmg,
        atkHpBefore - attacker.hp,
        retMit,
        'magic',
        atkWasAlive,
      );

      visuals.push({
        id: nextId('vfx'),
        type: 'floating_text',
        to: { x: attacker.x, z: attacker.z },
        color: '#fb923c',
        text: `-${retDmg} Fogo`,
        subtext: 'Aura Cauterizante',
      });
      logs.push({
        id: nextId('log'),
        timestamp: formatTimeNow(),
        round,
        actorId: targetEnemy.id,
        actorName: targetEnemy.name,
        actorTeam: targetEnemy.team,
        actorClass: targetEnemy.unitClass,
        category: 'damage',
        title: `Aura Cauterizante — ${targetEnemy.name} queimou ${attacker.name}`,
        summary: `Retaliação de contato: ${retDmg} PV (${atkHpBefore} → ${attacker.hp}).`,
        totalDamage: retDmg,
        hpBefore: atkHpBefore,
        hpAfter: attacker.hp,
        maxHp: attacker.maxHp,
        synergiesTriggered: ['Aura Cauterizante'],
      });
      if (!attacker.alive) {
        handleSlainUnitPassive(attacker, grid, units, mapSize, round, logs, visuals, sounds, stats);
      }
    }

    // 1b. Viscous Slime Core (-2 FLEE until end of turn/round)
    if (targetEnemy.viscousSlimeDebuff && attacker.alive) {
      attacker.status.viscousTurns = Math.max(attacker.status.viscousTurns, 1);
      visuals.push({
        id: nextId('vfx'),
        type: 'floating_text',
        to: { x: attacker.x, z: attacker.z },
        color: '#38bdf8',
        text: '-2 ESQ (Viscoso)',
      });
      logs.push({
        id: nextId('log'),
        timestamp: formatTimeNow(),
        round,
        actorId: targetEnemy.id,
        actorName: targetEnemy.name,
        actorTeam: targetEnemy.team,
        actorClass: targetEnemy.unitClass,
        category: 'status',
        title: `Núcleo Viscoso — ${attacker.name} sofreu -2 ESQ`,
        summary: `Contato corpo a corpo com ${targetEnemy.name} reduziu a Esquiva de ${attacker.name} em -2 até o fim da rodada.`,
      });
    }

    // 1c. V2 Armadura dos Espinhos de Ferro (devolve 6 dano físico direto ao atacante melee)
    const defArmor = !targetEnemy.isMonster ? ARMORS[targetEnemy.loadout.armor] : null;
    if (!wasDodged && defArmor?.thornsMeleeDamage && defArmor.thornsMeleeDamage > 0 && attacker.alive) {
      const thornsDmg = defArmor.thornsMeleeDamage;
      const atkBefore = attacker.hp;
      const atkWasAlive = attacker.alive;
      attacker.hp = Math.max(0, attacker.hp - thornsDmg);
      if (attacker.hp === 0) {
        attacker.alive = false;
        if (attacker.team === 'blue') stats.blueDeaths = (stats.blueDeaths ?? 0) + 1;
      }
      if (targetEnemy.team === 'blue') stats.blueDamageDealt += thornsDmg;
      else stats.redDamageDealt += thornsDmg;
      recordDamageSummary(
        stats,
        targetEnemy,
        attacker,
        thornsDmg,
        atkBefore - attacker.hp,
        0,
        'physical',
        atkWasAlive,
      );
      visuals.push({
        id: nextId('vfx'),
        type: 'floating_text',
        to: { x: attacker.x, z: attacker.z },
        color: '#f87171',
        text: `-${thornsDmg} Espinhos!`,
        subtext: 'Armadura de Espinhos',
      });
      logs.push({
        id: nextId('log'),
        timestamp: formatTimeNow(),
        round,
        actorId: targetEnemy.id,
        actorName: targetEnemy.name,
        actorTeam: targetEnemy.team,
        actorClass: targetEnemy.unitClass,
        category: 'damage',
        title: `Espinhos de Ferro — ${attacker.name} sofreu -${thornsDmg} PV`,
        summary: `A Armadura dos Espinhos de Ferro de ${targetEnemy.name} devolveu ${thornsDmg} de dano físico direto (${atkBefore} → ${attacker.hp}).`,
        totalDamage: thornsDmg,
        hpBefore: atkBefore,
        hpAfter: attacker.hp,
        maxHp: attacker.maxHp,
        synergiesTriggered: ['Espinhos de Ferro'],
      });
      if (!attacker.alive) {
        handleSlainUnitPassive(attacker, grid, units, mapSize, round, logs, visuals, sounds, stats);
      }
    }

    // 1d. V2 Jaqueta Farpada de Ladrão (ao esquivar de ataque melee adjacente, testa Veneno Leve contra VIG do atacante)
    if (
      wasDodged &&
      defArmor?.evadePoisonReflect &&
      attacker.alive &&
      !attacker.metabolicImmune &&
      gridDistance(targetEnemy, attacker) <= 1 &&
      rollStatusApplicationSave(
        targetEnemy,
        attacker,
        'Envenenado',
        'Jaqueta Farpada',
        stateContext,
      )
    ) {
      attacker.status.poisonTurns = Math.max(attacker.status.poisonTurns, 2);
      attacker.status.poisonDamage = Math.max(attacker.status.poisonDamage, 5);
      visuals.push({
        id: nextId('vfx'),
        type: 'floating_text',
        to: { x: attacker.x, z: attacker.z },
        color: '#a3e635',
        text: 'ENVENENADO!',
        subtext: 'Jaqueta Farpada (2t)',
      });
      logs.push({
        id: nextId('log'),
        timestamp: formatTimeNow(),
        round,
        actorId: targetEnemy.id,
        actorName: targetEnemy.name,
        actorTeam: targetEnemy.team,
        actorClass: targetEnemy.unitClass,
        category: 'status',
        title: `Jaqueta Farpada — ${attacker.name} envenenado ao errar`,
        summary: `${targetEnemy.name} esquivou e as farpas venenosas aplicaram Veneno Leve (2t) em ${attacker.name}.`,
      });
    }

    // 1e. Escudo Refletor (Metaling — reflete % do dano físico corpo a corpo ao atacante)
    if (
      !wasDodged &&
      calc.damageKind === 'physical' &&
      landedDamage > 0 &&
      (targetEnemy.status.meleeReflectTurns ?? 0) > 0 &&
      (targetEnemy.status.meleeReflectPct ?? 0) > 0 &&
      attacker.alive
    ) {
      const reflectPct = targetEnemy.status.meleeReflectPct!;
      const reflectDmg = Math.max(1, Math.round(landedDamage * reflectPct));
      const atkBefore = attacker.hp;
      const atkWasAlive = attacker.alive;
      attacker.hp = Math.max(0, attacker.hp - reflectDmg);
      if (attacker.hp === 0) {
        attacker.alive = false;
        if (attacker.team === 'blue') stats.blueDeaths = (stats.blueDeaths ?? 0) + 1;
      }
      if (targetEnemy.team === 'blue') stats.blueDamageDealt += reflectDmg;
      else stats.redDamageDealt += reflectDmg;
      recordDamageSummary(
        stats,
        targetEnemy,
        attacker,
        reflectDmg,
        atkBefore - attacker.hp,
        0,
        'physical',
        atkWasAlive,
      );
      visuals.push({
        id: nextId('vfx'),
        type: 'floating_text',
        to: { x: attacker.x, z: attacker.z },
        color: '#22d3ee',
        text: `-${reflectDmg} Refletido!`,
        subtext: 'Escudo Refletor',
      });
      logs.push({
        id: nextId('log'),
        timestamp: formatTimeNow(),
        round,
        actorId: targetEnemy.id,
        actorName: targetEnemy.name,
        actorTeam: targetEnemy.team,
        actorClass: targetEnemy.unitClass,
        category: 'damage',
        title: `Escudo Refletor — ${targetEnemy.name} devolveu -${reflectDmg} PV a ${attacker.name}`,
        summary: `Reflexão de ${Math.round(reflectPct * 100)}% do golpe físico corpo a corpo (${atkBefore} → ${attacker.hp}).`,
        totalDamage: reflectDmg,
        hpBefore: atkBefore,
        hpAfter: attacker.hp,
        maxHp: attacker.maxHp,
        synergiesTriggered: ['Escudo Refletor'],
      });
      if (!attacker.alive) {
        handleSlainUnitPassive(attacker, grid, units, mapSize, round, logs, visuals, sounds, stats);
      }
    }

    // 2. Aparar & Ripostar (legacy counter-strike if stance active)
    if (
      wasDodged &&
      attacker.alive &&
      targetEnemy.alive &&
      targetEnemy.status.riposteTurns > 0 &&
      gridDistance(targetEnemy, attacker) <= 1
    ) {
      targetEnemy.status.riposteTurns = 0;
      const counterRaw =
        Math.floor(targetEnemy.attributes.AGI * 3) + targetEnemy.weaponDamage;
      const counterRes = applyRdWithMinimumFloor(counterRaw, attacker.physicalRd);
      const counterMit = counterRes.mitigated;
      const counterDmg = counterRes.finalDamage;
      const atkBefore = attacker.hp;
      const atkWasAlive = attacker.alive;
      attacker.hp = Math.max(0, attacker.hp - counterDmg);
      if (attacker.hp === 0) {
        attacker.alive = false;
        if (attacker.team === 'blue') stats.blueDeaths = (stats.blueDeaths ?? 0) + 1;
      }
      if (targetEnemy.team === 'blue') stats.blueDamageDealt += counterDmg;
      else stats.redDamageDealt += counterDmg;
      recordDamageSummary(
        stats,
        targetEnemy,
        attacker,
        counterDmg,
        atkBefore - attacker.hp,
        counterMit,
        'physical',
        atkWasAlive,
      );
      sounds.push('sword');
      visuals.push({
        id: nextId('vfx'),
        type: 'slash',
        from: { x: targetEnemy.x, z: targetEnemy.z },
        to: { x: attacker.x, z: attacker.z },
        attackerUnitId: targetEnemy.id,
        targetUnitId: attacker.id,
        color: '#34d399',
        style: 'melee',
      });
      visuals.push({
        id: nextId('vfx'),
        type: 'floating_text',
        to: { x: attacker.x, z: attacker.z },
        color: '#34d399',
        text: `-${counterDmg} Riposte!`,
      });
      logs.push({
        id: nextId('log'),
        timestamp: formatTimeNow(),
        round,
        actorId: targetEnemy.id,
        actorName: targetEnemy.name,
        actorTeam: targetEnemy.team,
        actorClass: targetEnemy.unitClass,
        category: 'damage',
        title: `Ripostar! ${targetEnemy.name} contra-atacou ${attacker.name}`,
        summary: `Aparar & Ripostar causou ${counterDmg} PV após esquiva (${atkBefore} → ${attacker.hp}).`,
        totalDamage: counterDmg,
        hpBefore: atkBefore,
        hpAfter: attacker.hp,
        maxHp: attacker.maxHp,
        synergiesTriggered: ['Aparar & Ripostar'],
      });
      if (!attacker.alive) {
        handleSlainUnitPassive(attacker, grid, units, mapSize, round, logs, visuals, sounds, stats);
      }
    }
  };

  if (!isHit) {
    sounds.push('miss');
    ensureUnitSummary(stats, targetEnemy).dodges += 1;

    let slippedAfterDodge = false;
    if (!targetEnemy.canFly && grid[targetEnemy.z][targetEnemy.x].terrainEffect === 'ice') {
      const isKbImmune =
        Boolean(targetEnemy.knockbackImmune) ||
        targetEnemy.status.fortressTurns > 0 ||
        (!targetEnemy.isMonster && RACE_DEFINITIONS[targetEnemy.race].knockbackImmune);
      const agiSave = isKbImmune ? Math.max(rollDie(20), rollDie(20)) : rollDie(20);
      if (agiSave + targetEnemy.attributes.AGI < 11) {
        targetEnemy.status.prone = true;
        slippedAfterDodge = true;
      }
    }

    // Esquiva rolada em segredo (registrada apenas no log e texto flutuante)

    if (isElementImmune) {
      visuals.push({
        id: nextId('vfx'),
        type: 'floating_text',
        to: { x: targetEnemy.x, z: targetEnemy.z },
        color: '#c084fc',
        text: 'Imune',
        delayMs: vfxDelayMs > 0 ? vfxDelayMs : undefined,
      });
      logs.push({
        id: nextId('log'),
        timestamp: formatTimeNow(),
        round,
        actorId: attacker.id,
        actorName: attacker.name,
        actorTeam: attacker.team,
        actorClass: attacker.unitClass,
        category: 'damage',
        title: `${targetEnemy.name} é imune a ${calc.attackElement} (${skill.name})`,
        summary: `Imunidade elemental anulou 100% do dano (ignora o piso mínimo de 1).`,
        totalDamage: 0,
      });
      return false;
    }

    visuals.push({
      id: nextId('vfx'),
      type: 'hit_reaction',
      from: { x: attacker.x, z: attacker.z },
      to: { x: targetEnemy.x, z: targetEnemy.z },
      targetUnitId: targetEnemy.id,
      attackerUnitId: attacker.id,
      isHit: false,
      color: isPerfectDodge ? '#67e8f9' : '#94a3b8',
      delayMs: vfxDelayMs > 0 ? vfxDelayMs : undefined,
    });

    visuals.push({
      id: nextId('vfx'),
      type: 'floating_text',
      to: { x: targetEnemy.x, z: targetEnemy.z },
      color: isPerfectDodge ? '#67e8f9' : '#38bdf8',
      text: isPerfectDodge ? 'Esquiva Perfeita' : 'ESQUIVOU',
      subtext: isPerfectDodge
        ? `Sorte (${canonical.perfectDodgePct}%)`
        : [
            hitLabelSuffix.trim() || null,
            slippedAfterDodge
              ? `Caído no gelo · Acerto ${canonical.hitChancePct}%`
              : `Acerto ${canonical.hitChancePct}%`,
          ]
            .filter(Boolean)
            .join(' · '),
      delayMs: vfxDelayMs > 0 ? vfxDelayMs : undefined,
    });

    logs.push({
      id: nextId('log'),
      timestamp: formatTimeNow(),
      round,
      actorId: attacker.id,
      actorName: attacker.name,
      actorTeam: attacker.team,
      actorClass: attacker.unitClass,
      category: 'damage',
      title: isPerfectDodge
        ? `${targetEnemy.name} ativou Esquiva Perfeita contra ${attacker.name} (${skill.name}${hitLabelSuffix})`
        : `${targetEnemy.name} esquivou de ${attacker.name} (${skill.name}${hitLabelSuffix})`,
      summary: isPerfectDodge
        ? `Passo 2 (Esquiva Perfeita ${canonical.perfectDodgePct}%) anulou o ataque básico físico ignorando Precisão.`
        : `Passo 4 (Chance de Acerto ${canonical.hitChancePct}%, Shuffle Bag) resultou em esquiva${
            slippedAfterDodge ? ' · Escorregou no gelo após esquivar!' : ''
          }`,
      dodgeRoll: dodgeBreakdown,
      totalDamage: 0,
    });

    // V2 Escudo Espelhado de Prata: reflete 50% do dano mágico de alvo único ao esquivar/resistir
    const mirrorReflectPct =
      !targetEnemy.isMonster && targetEnemy.status.shieldStrippedTurns === 0
        ? (OFF_HAND_ITEMS[targetEnemy.loadout.offHand]?.reflectSingleTargetMagicPct ?? 0)
        : 0;
    const isSingleTargetMagic =
      calc.damageKind === 'magic' &&
      (skill.targetType === 'enemy' ||
        skill.targetType === 'enemy_or_barrel' ||
        skill.targetType === 'enemy_or_ally');
    if (mirrorReflectPct > 0 && isSingleTargetMagic && attacker.alive) {
      const reflectedRaw = Math.max(1, Math.round(calc.rawDamage * (mirrorReflectPct / 100)));
      const refRes = applyRdWithMinimumFloor(reflectedRaw, attacker.magicRd);
      const refDmg = refRes.finalDamage;
      const atkBefore = attacker.hp;
      const atkWasAlive = attacker.alive;
      attacker.hp = Math.max(0, attacker.hp - refDmg);
      if (attacker.hp === 0) {
        attacker.alive = false;
        if (attacker.team === 'blue') stats.blueDeaths = (stats.blueDeaths ?? 0) + 1;
      }
      if (targetEnemy.team === 'blue') stats.blueDamageDealt += refDmg;
      else stats.redDamageDealt += refDmg;
      recordDamageSummary(
        stats,
        targetEnemy,
        attacker,
        refDmg,
        atkBefore - attacker.hp,
        refRes.mitigated,
        'magic',
        atkWasAlive,
      );
      sounds.push('magic_hit');
      visuals.push({
        id: nextId('vfx'),
        type: 'projectile',
        from: { x: targetEnemy.x, z: targetEnemy.z },
        to: { x: attacker.x, z: attacker.z },
        attackerUnitId: targetEnemy.id,
        targetUnitId: attacker.id,
        color: '#e0f2fe',
        style: 'radiant',
      });
      visuals.push({
        id: nextId('vfx'),
        type: 'floating_text',
        to: { x: attacker.x, z: attacker.z },
        color: '#7dd3fc',
        text: `-${refDmg} Espelho!`,
        subtext: 'Escudo Espelhado',
      });
      logs.push({
        id: nextId('log'),
        timestamp: formatTimeNow(),
        round,
        actorId: targetEnemy.id,
        actorName: targetEnemy.name,
        actorTeam: targetEnemy.team,
        actorClass: targetEnemy.unitClass,
        category: 'damage',
        title: `Escudo Espelhado — ${targetEnemy.name} refletiu ${skill.name} em ${attacker.name}`,
        summary: `Refletiu ${mirrorReflectPct}% da magia de alvo único causando ${refDmg} PV (${atkBefore} → ${attacker.hp}).`,
        totalDamage: refDmg,
        hpBefore: atkBefore,
        hpAfter: attacker.hp,
        maxHp: attacker.maxHp,
        synergiesTriggered: ['Escudo Espelhado de Prata'],
      });
      if (!attacker.alive) {
        handleSlainUnitPassive(attacker, grid, units, mapSize, round, logs, visuals, sounds, stats);
      }
    }

    applyDefenderMeleeRetaliations(true);
    return false;
  }

  // Passo 6 — Absorção elemental converte o golpe em cura
  if (isElementAbsorb && canonical.absorbedHeal > 0) {
    const beforeAbs = targetEnemy.hp;
    targetEnemy.hp = Math.min(targetEnemy.maxHp, targetEnemy.hp + canonical.absorbedHeal);
    const healed = targetEnemy.hp - beforeAbs;
    sounds.push('heal');
    visuals.push({
      id: nextId('vfx'),
      type: 'floating_text',
      to: { x: targetEnemy.x, z: targetEnemy.z },
      color: '#34d399',
      text: `+${healed}`,
      delayMs: vfxDelayMs > 0 ? vfxDelayMs : undefined,
    });
    logs.push({
      id: nextId('log'),
      timestamp: formatTimeNow(),
      round,
      actorId: attacker.id,
      actorName: attacker.name,
      actorTeam: attacker.team,
      actorClass: attacker.unitClass,
      category: 'heal',
      title: `${targetEnemy.name} absorveu ${calc.attackElement} de ${attacker.name} (+${healed} PV)`,
      summary: `Absorção elemental converteu o dano em cura (${beforeAbs} → ${targetEnemy.hp} PV).`,
      healAmount: healed,
      hpBefore: beforeAbs,
      hpAfter: targetEnemy.hp,
      maxHp: targetEnemy.maxHp,
    });
    return true;
  }

  // HIT!
  if (calc.isRangedAttack) {
    if (calc.damageKind === 'magic') {
      sounds.push('magic_hit');
    } else {
      sounds.push(getPhysicalRangedProjectileInfo(attacker, skill).hitSound);
    }
  }
  if (isCrit) {
    sounds.push('crit');
    stats.critsLanded += 1;
  }

  const triggeredSynergies = [...calc.synergies];
  if (triggeredSynergies.length > 0) {
    stats.synergiesTriggered += triggeredSynergies.length;
  }

  const dodgeImpact = {
    mult: 1.0,
    tierLabel: isCrit ? 'Crítico Canônico' : `Acerto ${canonical.hitChancePct}%`,
  };
  const critMult = canonical.critMult;
  const afterElem = Math.round(canonical.baseDamage * canonical.elementMult * canonical.sizeMult * canonical.terrainMult);
  const rdResult = {
    mitigated: Math.round(canonical.effectiveRd),
    finalDamage: canonical.finalDamage,
    minFloorApplied: canonical.finalDamage <= 1,
  };
  const assumptioMult = calc.assumptioMult ?? 1;
  const damageScaleMult = attacker.damageScale ?? 1;
  const finalDamage = Math.max(
    1,
    Math.round(canonical.finalDamage * damageScaleMult * assumptioMult),
  );

  const damageParts: DamagePart[] = [
    {
      label: `${skill.name} (${calc.attackElement})`,
      formulaText: `Base ${canonical.baseDamage.toFixed(1)} (×${canonical.skillMult.toFixed(2)})${
        canonical.elementMult !== 1 ? ` ×${canonical.elementMult} Elem` : ''
      }${canonical.terrainMult !== 1 ? ` ×${canonical.terrainMult.toFixed(2)} Terreno` : ''}${
        isCrit
          ? ` ×${critMult.toFixed(2)} Crít (ignora DEF)`
          : ` ×${canonical.defenseFactor.toFixed(2)} DEF(${canonical.defenseValue})`
      } − RD ${canonical.effectiveRd.toFixed(1)}`,
      amount: finalDamage,
      element: calc.attackElement,
      damageKind: calc.damageKind,
    },
  ];

  // V2 Amulet Stun/Knockdown resistance (Medalhão do Vigor Rústico +3)
  const targetStunKnockdownResist = !targetEnemy.isMonster
    ? (AMULETS[targetEnemy.loadout.amulet]?.stunKnockdownResistBonus ?? 0)
    : 0;

  // Apply statuses on hit: NO attack applies any status automatically — ALWAYS roll Attacker Level vs Defender VIG
  let debuffsAppliedThisHit = 0;
  const tryApplyStatus = (
    statusLabel: string,
    sourceName: string,
    opts?: { chanceHintPct?: number; extraResistBonus?: number },
  ): boolean =>
    rollStatusApplicationSave(attacker, targetEnemy, statusLabel, sourceName, stateContext, {
      chanceHintPct: opts?.chanceHintPct,
      extraResistBonus: opts?.extraResistBonus,
      triggeredSynergies,
    });

  if (skill.appliesStatus) {
    if (skill.appliesStatus === 'bleeding') {
      if (
        targetEnemy.metabolicImmune ||
        targetEnemy.bleedImmune ||
        checkStatusResistedByGear(targetEnemy, 'bleed', triggeredSynergies)
      ) {
        if (targetEnemy.metabolicImmune || targetEnemy.bleedImmune) {
          triggeredSynergies.push('Imune a Sangramento');
        }
      } else if (tryApplyStatus('Sangramento', skill.name, { chanceHintPct: skill.statusChancePct })) {
        targetEnemy.status.bleedTurns = Math.max(targetEnemy.status.bleedTurns, skill.statusTurns ?? 2);
        targetEnemy.status.bleedDamage = Math.max(targetEnemy.status.bleedDamage, skill.statusDamage ?? 6);
        debuffsAppliedThisHit += 1;
      }
    } else if (skill.appliesStatus === 'poisoned') {
      if (
        targetEnemy.metabolicImmune ||
        checkStatusResistedByGear(targetEnemy, 'poison', triggeredSynergies)
      ) {
        if (targetEnemy.metabolicImmune) triggeredSynergies.push('Imune a Veneno');
      } else if (tryApplyStatus('Envenenado', skill.name, { chanceHintPct: skill.statusChancePct })) {
        targetEnemy.status.poisonTurns = Math.max(targetEnemy.status.poisonTurns, skill.statusTurns ?? 3);
        targetEnemy.status.poisonDamage = Math.max(targetEnemy.status.poisonDamage, skill.statusDamage ?? 8);
        debuffsAppliedThisHit += 1;
      }
    } else if (skill.appliesStatus === 'burning') {
      if (
        !checkStatusResistedByGear(targetEnemy, 'burn', triggeredSynergies) &&
        tryApplyStatus('Queimadura', skill.name, { chanceHintPct: skill.statusChancePct })
      ) {
        targetEnemy.status.burnTurns = Math.max(targetEnemy.status.burnTurns, skill.statusTurns ?? 2);
        targetEnemy.status.burnDamage = Math.max(targetEnemy.status.burnDamage, skill.statusDamage ?? 6);
        debuffsAppliedThisHit += 1;
      }
    } else if (skill.appliesStatus === 'blind') {
      if (
        !checkStatusResistedByGear(targetEnemy, 'blind', triggeredSynergies) &&
        tryApplyStatus('Cegueira', skill.name, { chanceHintPct: skill.statusChancePct })
      ) {
        targetEnemy.status.blindTurns = Math.max(targetEnemy.status.blindTurns, skill.statusTurns ?? 1);
        const bPen = skill.blindDcPenalty ?? 4;
        targetEnemy.status.blindDcPenalty = Math.max(targetEnemy.status.blindDcPenalty ?? 0, bPen);
        debuffsAppliedThisHit += 1;
      }
    } else if (skill.appliesStatus === 'stunned') {
      if (targetEnemy.status.fortressTurns > 0) {
        triggeredSynergies.push('Fortaleza (Imune a Stun)');
      } else if (
        !checkStatusResistedByGear(targetEnemy, 'stun', triggeredSynergies) &&
        tryApplyStatus('Atordoado', skill.name, {
          chanceHintPct: skill.statusChancePct,
          extraResistBonus: targetStunKnockdownResist,
        })
      ) {
        targetEnemy.status.stunnedTurns = Math.max(targetEnemy.status.stunnedTurns, skill.statusTurns ?? 1);
        debuffsAppliedThisHit += 1;
      }
    } else if (skill.appliesStatus === 'silenced') {
      if (tryApplyStatus('Silêncio', skill.name, { chanceHintPct: skill.statusChancePct })) {
        const silTurns = skill.statusTurns ?? 1;
        targetEnemy.status.silencedTurns = Math.max(targetEnemy.status.silencedTurns ?? 0, silTurns);
        debuffsAppliedThisHit += 1;
      }
    } else if (skill.appliesStatus === 'asleep') {
      if (targetEnemy.status.fortressTurns > 0) {
        triggeredSynergies.push('Fortaleza (Imune a Sono)');
      } else if (tryApplyStatus('Sono', skill.name, { chanceHintPct: skill.statusChancePct })) {
        const sleepTurns = skill.statusTurns ?? 1;
        targetEnemy.status.asleepTurns = Math.max(targetEnemy.status.asleepTurns ?? 0, sleepTurns);
        debuffsAppliedThisHit += 1;
      }
    } else if (skill.appliesStatus === 'paralyzed') {
      if (
        !checkStatusResistedByGear(targetEnemy, 'freeze', triggeredSynergies) &&
        tryApplyStatus('Congelado', skill.name, { chanceHintPct: skill.statusChancePct })
      ) {
        targetEnemy.status.paralyzedTurns = Math.max(targetEnemy.status.paralyzedTurns, skill.statusTurns ?? 1);
        debuffsAppliedThisHit += 1;
      }
    } else if (skill.appliesStatus === 'rooted') {
      if (
        !checkStatusResistedByGear(targetEnemy, 'root', triggeredSynergies) &&
        tryApplyStatus('Enraizado', skill.name, { chanceHintPct: skill.statusChancePct })
      ) {
        targetEnemy.status.rootedTurns = Math.max(targetEnemy.status.rootedTurns, skill.statusTurns ?? 1);
        debuffsAppliedThisHit += 1;
      }
    } else if (skill.appliesStatus === 'feared') {
      if (tryApplyStatus('Medo', skill.name, { chanceHintPct: skill.statusChancePct })) {
        targetEnemy.status.fearedTurns = Math.max(targetEnemy.status.fearedTurns, skill.statusTurns ?? 1);
        debuffsAppliedThisHit += 1;
      }
    } else if (skill.appliesStatus === 'prone') {
      if (
        !checkStatusResistedByGear(targetEnemy, 'prone', triggeredSynergies) &&
        tryApplyStatus('Caído', skill.name, {
          chanceHintPct: skill.statusChancePct,
          extraResistBonus: targetStunKnockdownResist,
        })
      ) {
        targetEnemy.status.prone = true;
        debuffsAppliedThisHit += 1;
      }
    } else if (skill.appliesStatus === 'slowed') {
      if (!checkStatusResistedByGear(targetEnemy, 'slow', triggeredSynergies)) {
        if (skill.preventSlowFreezeChain) {
          if (tryApplyStatus('Lentidão', skill.name, { chanceHintPct: skill.statusChancePct })) {
            targetEnemy.status.slowedTurns = Math.max(
              targetEnemy.status.slowedTurns,
              skill.statusTurns ?? 2,
            );
            debuffsAppliedThisHit += 1;
          }
        } else if (targetEnemy.status.slowedTurns > 0) {
          if (
            !checkStatusResistedByGear(targetEnemy, 'freeze', triggeredSynergies) &&
            tryApplyStatus('Congelado', skill.name, { chanceHintPct: skill.statusChancePct })
          ) {
            targetEnemy.status.paralyzedTurns = 1;
            targetEnemy.status.slowedTurns = 0;
            debuffsAppliedThisHit += 1;
          }
        } else if (tryApplyStatus('Lentidão', skill.name, { chanceHintPct: skill.statusChancePct })) {
          targetEnemy.status.slowedTurns = Math.max(targetEnemy.status.slowedTurns, skill.statusTurns ?? 2);
          debuffsAppliedThisHit += 1;
        }
      }
    }
  }
  if (skill.freezeIfTargetSlowed && targetEnemy.status.slowedTurns > 0) {
    if (
      !checkStatusResistedByGear(targetEnemy, 'freeze', triggeredSynergies) &&
      tryApplyStatus('Congelado', skill.name)
    ) {
      targetEnemy.status.paralyzedTurns = 1;
      targetEnemy.status.slowedTurns = 0;
      debuffsAppliedThisHit += 1;
    }
  }

  // New 1st-Class Skill status procs — all governed by Level vs VIG saving throw
  if (skill.stunChancePct && targetEnemy.status.fortressTurns === 0 && targetEnemy.status.vigorTurns === 0) {
    if (
      !checkStatusResistedByGear(targetEnemy, 'stun', triggeredSynergies) &&
      tryApplyStatus('Atordoado', skill.name, {
        chanceHintPct: skill.stunChancePct,
        extraResistBonus: targetStunKnockdownResist,
      })
    ) {
      const stunTurns = skill.statusTurns ?? 2;
      targetEnemy.status.stunnedTurns = Math.max(targetEnemy.status.stunnedTurns, stunTurns);
      debuffsAppliedThisHit += 1;
    }
  }
  if (skill.freezeOrSlowSplit) {
    const ccTurns = skill.statusTurns ?? 2;
    if (Math.random() < 0.5) {
      if (
        !checkStatusResistedByGear(targetEnemy, 'freeze', triggeredSynergies) &&
        tryApplyStatus('Congelado', skill.name)
      ) {
        targetEnemy.status.paralyzedTurns = Math.max(targetEnemy.status.paralyzedTurns, ccTurns);
        debuffsAppliedThisHit += 1;
      }
    } else {
      if (
        !checkStatusResistedByGear(targetEnemy, 'slow', triggeredSynergies) &&
        tryApplyStatus('Lentidão', skill.name)
      ) {
        targetEnemy.status.slowedTurns = Math.max(targetEnemy.status.slowedTurns, ccTurns);
        debuffsAppliedThisHit += 1;
      }
    }
  }
  if (skill.petrifyBaseChancePct) {
    const hint = Math.min(95, skill.petrifyBaseChancePct + getEffectiveAttr(attacker, 'INT') * 3);
    if (tryApplyStatus('Petrificado', skill.name, { chanceHintPct: hint })) {
      const petTurns = skill.statusTurns ?? 2;
      targetEnemy.status.petrifiedTurns = Math.max(targetEnemy.status.petrifiedTurns, petTurns);
      debuffsAppliedThisHit += 1;
    }
  }
  if (skill.proneBaseChancePct) {
    const hint = Math.max(5, Math.min(95, skill.proneBaseChancePct + getEffectiveAttr(attacker, 'DEX') * 3));
    if (
      !checkStatusResistedByGear(targetEnemy, 'prone', triggeredSynergies) &&
      tryApplyStatus('Caído', skill.name, {
        chanceHintPct: hint,
        extraResistBonus: targetStunKnockdownResist,
      })
    ) {
      targetEnemy.status.prone = true;
      debuffsAppliedThisHit += 1;
    }
  }
  if (skill.sandDcPenalty && tryApplyStatus('Cego por Areia', skill.name)) {
    targetEnemy.status.sandBlindTurns = Math.max(targetEnemy.status.sandBlindTurns, skill.statusTurns ?? 1);
    targetEnemy.status.sandDcPenalty = Math.max(targetEnemy.status.sandDcPenalty, skill.sandDcPenalty);
    debuffsAppliedThisHit += 1;
  }
  if (skill.appliesRotTurns && skill.appliesRotTurns > 0 && tryApplyStatus('Podre', skill.name)) {
    targetEnemy.status.rotTurns = Math.max(targetEnemy.status.rotTurns ?? 0, skill.appliesRotTurns);
    debuffsAppliedThisHit += 1;
  }
  if (skill.tempPhysicalRdDebuff && skill.tempPhysicalRdDebuff > 0 && tryApplyStatus('Armadura Corroída', skill.name)) {
    targetEnemy.status.corrodedRdTurns = Math.max(
      targetEnemy.status.corrodedRdTurns ?? 0,
      skill.statusTurns ?? 2,
    );
    targetEnemy.status.corrodedRdAmount = Math.max(
      targetEnemy.status.corrodedRdAmount ?? 0,
      skill.tempPhysicalRdDebuff,
    );
    debuffsAppliedThisHit += 1;
  }
  if (skill.drainPmOnHit && skill.drainPmOnHit > 0 && targetEnemy.pm > 0) {
    const drained = Math.min(targetEnemy.pm, skill.drainPmOnHit);
    targetEnemy.pm -= drained;
    triggeredSynergies.push(`Dreno de Mana (-${drained} PM)`);
    debuffsAppliedThisHit += 1;
    visuals.push({
      id: nextId('vfx'),
      type: 'floating_text',
      to: { x: targetEnemy.x, z: targetEnemy.z },
      color: '#38bdf8',
      text: `-${drained} PM`,
      subtext: 'Dreno',
    });
  }

  // Disarm (-3 DC)
  if (skill.disarmDcPenalty && tryApplyStatus('Desarmado', skill.name)) {
    targetEnemy.status.disarmedTurns = 2;
    targetEnemy.status.disarmDcAmount = skill.disarmDcPenalty;
    debuffsAppliedThisHit += 1;
  }

  // Stat Debuff (-2 FOR & DEX, Praga Profana)
  if (skill.statDebuffAmount && tryApplyStatus('Praga', skill.name)) {
    targetEnemy.status.statDebuffTurns = skill.statusTurns ?? 3;
    targetEnemy.status.statDebuffAmount = skill.statDebuffAmount;
    debuffsAppliedThisHit += 1;
  }

  // Strip Shields & Stances (Quebra-Escudo)
  if (skill.stripShieldsAndStances && tryApplyStatus('Quebra-Escudo', skill.name)) {
    targetEnemy.status.shieldStrippedTurns = 1;
    targetEnemy.status.bulwarkTurns = 0;
    targetEnemy.status.unyieldingTurns = 0;
    targetEnemy.status.guardStanceTurns = 0;
    targetEnemy.status.shieldBlockActive = false;
    targetEnemy.status.fortressTurns = 0;
    debuffsAppliedThisHit += 1;
  }

  // VIG Save vs Stun (Golpe na Cabeça)
  if (skill.vigSaveOrStun && targetEnemy.status.fortressTurns === 0) {
    if (
      !checkStatusResistedByGear(targetEnemy, 'stun', triggeredSynergies) &&
      tryApplyStatus('Atordoado', skill.name, { extraResistBonus: targetStunKnockdownResist })
    ) {
      targetEnemy.status.stunnedTurns = Math.max(
        targetEnemy.status.stunnedTurns,
        skill.statusTurns ?? 1,
      );
      debuffsAppliedThisHit += 1;
    }
  }

  // V2 Intrinsic Weapon On-Hit Effects & Epic Triggers — all roll Level vs VIG save
  const atkMainWeapon = !attacker.isMonster ? MAIN_HAND_WEAPONS[attacker.loadout.mainHand] : null;
  if (atkMainWeapon && calc.damageKind === 'physical') {
    if (
      atkMainWeapon.onHitBleed &&
      !targetEnemy.metabolicImmune &&
      !targetEnemy.bleedImmune &&
      !checkStatusResistedByGear(targetEnemy, 'bleed', triggeredSynergies) &&
      tryApplyStatus('Sangramento', atkMainWeapon.name)
    ) {
      targetEnemy.status.bleedTurns = Math.max(targetEnemy.status.bleedTurns, atkMainWeapon.onHitBleed.turns);
      targetEnemy.status.bleedDamage = Math.max(targetEnemy.status.bleedDamage, atkMainWeapon.onHitBleed.damage);
      debuffsAppliedThisHit += 1;
    }
    if (
      atkMainWeapon.onHitPoison &&
      !targetEnemy.metabolicImmune &&
      !checkStatusResistedByGear(targetEnemy, 'poison', triggeredSynergies) &&
      tryApplyStatus('Envenenado', atkMainWeapon.name)
    ) {
      targetEnemy.status.poisonTurns = Math.max(targetEnemy.status.poisonTurns, atkMainWeapon.onHitPoison.turns);
      targetEnemy.status.poisonDamage = Math.max(targetEnemy.status.poisonDamage, atkMainWeapon.onHitPoison.damage);
      debuffsAppliedThisHit += 1;
    }
    if (
      atkMainWeapon.onHitSlowChancePct &&
      !checkStatusResistedByGear(targetEnemy, 'slow', triggeredSynergies) &&
      tryApplyStatus('Lentidão', atkMainWeapon.name, { chanceHintPct: atkMainWeapon.onHitSlowChancePct })
    ) {
      targetEnemy.status.slowedTurns = Math.max(targetEnemy.status.slowedTurns, 1);
      debuffsAppliedThisHit += 1;
    }
    if (atkMainWeapon.shredRdOnHit) {
      const { amount, maxTotal } = atkMainWeapon.shredRdOnHit;
      if (targetEnemy.physicalRdShred < maxTotal) {
        const nextShred = Math.min(maxTotal, targetEnemy.physicalRdShred + amount);
        targetEnemy.physicalRdShred = nextShred;
        triggeredSynergies.push(`Maça de Chumbo (-${amount} RD, Total -${nextShred})`);
        debuffsAppliedThisHit += 1;
      }
    }
    if (
      atkMainWeapon.backstabZeroFleeChancePct &&
      calc.isFlank &&
      Math.random() * 100 < Math.min(100, atkMainWeapon.backstabZeroFleeChancePct + 20)
    ) {
      targetEnemy.status.zeroFleeTurns = 1;
      triggeredSynergies.push('Vento Paralisante (ESQ = 0!)');
      debuffsAppliedThisHit += 1;
    }
    if (atkMainWeapon.igniteFlammable2x2) {
      const { width: ignW, height: ignH } = getGridDimensions(grid);
      const tgtTile = grid[targetEnemy.z]?.[targetEnemy.x];
      const isFlammableContext =
        tgtTile &&
        (tgtTile.obstacle === 'barrel' ||
          tgtTile.obstacle === 'explosive_barrel' ||
          tgtTile.obstacle === 'hay_bale' ||
          tgtTile.obstacle === 'crate' ||
          tgtTile.terrainEffect === 'ice' ||
          (tgtTile.fireTurns ?? 0) > 0);
      if (isFlammableContext) {
        for (let dz = 0; dz <= 1; dz++) {
          for (let dx = 0; dx <= 1; dx++) {
            const fx = targetEnemy.x + dx;
            const fz = targetEnemy.z + dz;
            if (fx >= 0 && fx < ignW && fz >= 0 && fz < ignH) {
              grid[fz][fx].fireTurns = Math.max(grid[fz][fx].fireTurns ?? 0, 2);
            }
          }
        }
        triggeredSynergies.push('Arco das Cinzas (2×2 Fogo!)');
      }
    }
  }

  // Epic Equipment Triggers (Sangramento / Combustão — testam Level vs VIG)
  if (!attacker.isMonster) {
    if (
      countUnitEpicTrigger(attacker, 'bleed_20') > 0 &&
      !targetEnemy.metabolicImmune &&
      !targetEnemy.bleedImmune &&
      !checkStatusResistedByGear(targetEnemy, 'bleed', triggeredSynergies) &&
      tryApplyStatus('Sangramento', 'Efeito Épico', { chanceHintPct: 20 })
    ) {
      targetEnemy.status.bleedTurns = Math.max(targetEnemy.status.bleedTurns, 2);
      targetEnemy.status.bleedDamage = Math.max(targetEnemy.status.bleedDamage, 6);
      debuffsAppliedThisHit += 1;
    }
    if (
      countUnitEpicTrigger(attacker, 'burn_20') > 0 &&
      !checkStatusResistedByGear(targetEnemy, 'burn', triggeredSynergies) &&
      tryApplyStatus('Combustão', 'Efeito Épico', { chanceHintPct: 20 })
    ) {
      targetEnemy.status.burnTurns = Math.max(targetEnemy.status.burnTurns, 2);
      targetEnemy.status.burnDamage = Math.max(targetEnemy.status.burnDamage, 6);
      debuffsAppliedThisHit += 1;
    }
  }

  // Orc Devastador Prone check — rolls Level vs VIG
  if (
    skill.proneOnDodgeMargin !== undefined &&
    !autoFail &&
    calc.attackerDc - totalDodge > skill.proneOnDodgeMargin &&
    !checkStatusResistedByGear(targetEnemy, 'prone', triggeredSynergies) &&
    tryApplyStatus('Caído', skill.name, { extraResistBonus: targetStunKnockdownResist })
  ) {
    targetEnemy.status.prone = true;
    debuffsAppliedThisHit += 1;
  }

  // Permanent Physical RD Shred (Partir Armadura / Slime Cáustico / Carniçal Toque Corrosivo)
  if (skill.shredPhysicalRd && skill.shredPhysicalRd > 0) {
    const nextShred = Math.min(30, targetEnemy.physicalRdShred + skill.shredPhysicalRd);
    if (nextShred > targetEnemy.physicalRdShred) {
      targetEnemy.physicalRdShred = nextShred;
      triggeredSynergies.push(`RD Fís -${skill.shredPhysicalRd} (Total -${nextShred})`);
      debuffsAppliedThisHit += 1;
    }
  }

  // Esmagamento de Vanguarda: Stun if target is adjacent to wall, pillar, or border (rolls Level vs VIG)
  const { width: atkMapW, height: atkMapH } = getGridDimensions(grid);
  if (skill.slamWallBonusStun && targetEnemy.status.fortressTurns === 0) {
    const dirs = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ];
    const againstWall = dirs.some(([dx, dz]) => {
      const nx = targetEnemy.x + dx;
      const nz = targetEnemy.z + dz;
      if (nx < 0 || nx >= atkMapW || nz < 0 || nz >= atkMapH) return true;
      const nt = grid[nz][nx];
      return (nt.tempPillarTurns ?? 0) > 0 || nt.obstacle === 'wall' || nt.obstacle === 'corner';
    });
    if (
      againstWall &&
      !checkStatusResistedByGear(targetEnemy, 'stun', triggeredSynergies) &&
      tryApplyStatus('Atordoado', `${skill.name} (Parede)`, {
        extraResistBonus: targetStunKnockdownResist,
      })
    ) {
      const wallStunTurns = skill.statusTurns ?? 2;
      targetEnemy.status.stunnedTurns = Math.max(targetEnemy.status.stunnedTurns, wallStunTurns);
      debuffsAppliedThisHit += 1;
    }
  }

  if (debuffsAppliedThisHit > 0) {
    recordDebuffSummary(stats, attacker, 1);
  }

  // Knockback mechanic
  const prevTargetPos = { x: targetEnemy.x, z: targetEnemy.z };
  let pushedTo: GridCoord | null = null;
  let collisionBonusDmg = 0;
  let collisionLabel = 'Impacto de Colisão';
  let collisionFormula = '+8 Físico';
  let barrelTriggeredAt: GridCoord | null = null;

  const isTargetKbImmune =
    Boolean(targetEnemy.knockbackImmune) ||
    targetEnemy.status.fortressTurns > 0 ||
    targetEnemy.status.vigorTurns > 0 ||
    (!targetEnemy.isMonster && RACE_DEFINITIONS[targetEnemy.race].knockbackImmune);

  const weaponPush =
    atkMainWeapon && calc.damageKind === 'physical'
      ? Math.max(atkMainWeapon.pushOnHit ?? 0, isCrit ? (atkMainWeapon.pushOnCrit ?? 0) : 0)
      : 0;
  const effectivePush = Math.max(skill.pushDistance ?? 0, weaponPush);
  let slammedIntoSolid = false;

  if (effectivePush > 0 && !isTargetKbImmune) {
    const atkC = getUnitCenterCoord(attacker);
    const tgtC = getUnitCenterCoord(targetEnemy);
    const rawDx = tgtC.x - atkC.x;
    const rawDz = tgtC.z - atkC.z;
    const dx = Math.abs(rawDx) >= Math.abs(rawDz) ? Math.sign(rawDx) : 0;
    const dz = Math.abs(rawDx) >= Math.abs(rawDz) ? 0 : Math.sign(rawDz);
    const tgtSize = getUnitFootprintSize(targetEnemy);
    for (let step = 0; step < effectivePush; step++) {
      const pushX = targetEnemy.x + dx;
      const pushZ = targetEnemy.z + dz;
      const inBounds =
        pushX >= 0 && pushX + tgtSize <= atkMapW && pushZ >= 0 && pushZ + tgtSize <= atkMapH;
      if (!inBounds) {
        collisionBonusDmg = 8;
        slammedIntoSolid = true;
        triggeredSynergies.push('Colisão na Borda (+8)');
        break;
      }
      const destTile = grid[pushZ][pushX];
      const occ = isTileOccupiedByUnit(pushX, pushZ, units, targetEnemy.id);
      if (tgtSize === 1 && destTile.obstacle === 'pit' && !destTile.destroyed && !occ) {
        targetEnemy.x = pushX;
        targetEnemy.z = pushZ;
        pushedTo = { x: pushX, z: pushZ };
        collisionBonusDmg = 28;
        collisionLabel = 'Fosso de Espinhos';
        collisionFormula = '+28 Perfurante';
        if (!targetEnemy.metabolicImmune) {
          targetEnemy.status.bleedTurns = Math.max(targetEnemy.status.bleedTurns, 2);
          targetEnemy.status.bleedDamage = 6;
        }
        stats.pitHazardsTriggered = (stats.pitHazardsTriggered ?? 0) + 1;
        triggeredSynergies.push('Fosso de Espinhos (+28 + Sangramento)');
        visuals.push({
          id: nextId('vfx'),
          type: 'floating_text',
          to: { x: pushX, z: pushZ },
          color: '#f43f5e',
          text: 'FOSSO DE ESPINHOS! -28',
          subtext: targetEnemy.metabolicImmune ? 'Empalado!' : 'Sangramento 2t',
        });
        break;
      } else if (
        canFootprintFitAt(grid, atkMapW, atkMapH, units, targetEnemy, pushX, pushZ, {
          forStop: true,
        })
      ) {
        targetEnemy.x = pushX;
        targetEnemy.z = pushZ;
        pushedTo = { x: pushX, z: pushZ };
      } else {
        collisionBonusDmg = 8;
        slammedIntoSolid = true;
        triggeredSynergies.push('Colisão em Obstáculo (+8)');
        if (destTile.obstacle === 'explosive_barrel' && !destTile.destroyed) {
          barrelTriggeredAt = { x: pushX, z: pushZ };
        }
        break;
      }
    }
  } else if (effectivePush > 0 && isTargetKbImmune) {
    triggeredSynergies.push('Inamovível (Imune a Empurrão)');
  }

  // Disparo Violento / habilidades com slamWallBonusStun testam Level vs VIG ao empurrar contra parede/obstáculo
  if (
    slammedIntoSolid &&
    skill.slamWallBonusStun &&
    targetEnemy.status.fortressTurns === 0 &&
    targetEnemy.status.vigorTurns === 0 &&
    !checkStatusResistedByGear(targetEnemy, 'stun', triggeredSynergies) &&
    tryApplyStatus('Atordoado', `${skill.name} (Impacto)`, {
      extraResistBonus: targetStunKnockdownResist,
    })
  ) {
    const wallStunTurns = skill.statusTurns ?? 2;
    targetEnemy.status.stunnedTurns = Math.max(targetEnemy.status.stunnedTurns, wallStunTurns);
  }

  // V2 Martelo de Guerra Pesado: colisão contra parede/obstáculo testa Level vs VIG para Atordoar 1t
  if (
    slammedIntoSolid &&
    atkMainWeapon?.wallSlamStun &&
    targetEnemy.status.fortressTurns === 0 &&
    targetEnemy.status.vigorTurns === 0 &&
    !checkStatusResistedByGear(targetEnemy, 'stun', triggeredSynergies) &&
    tryApplyStatus('Atordoado', `${atkMainWeapon.name} (Parede)`, {
      extraResistBonus: targetStunKnockdownResist,
    })
  ) {
    targetEnemy.status.stunnedTurns = Math.max(targetEnemy.status.stunnedTurns, 1);
  }

  // Corte Tático follow-up into vacated tile
  if (skill.pushAndFollow && pushedTo && isTilePassable(grid[prevTargetPos.z][prevTargetPos.x])) {
    attacker.x = prevTargetPos.x;
    attacker.z = prevTargetPos.z;
    triggeredSynergies.push('Corte Tático (Avanço)');
  }

  if (collisionBonusDmg > 0) {
    damageParts.push({
      label: collisionLabel,
      formulaText: collisionFormula,
      amount: collisionBonusDmg,
      element: 'Terra',
      damageKind: 'physical',
      isSynergy: true,
    });
  }

  const totalDamage = finalDamage + collisionBonusDmg;
  const mitigatedPrimary = rdResult.mitigated;
  const hpBefore = targetEnemy.hp;
  const targetWasAlive = targetEnemy.alive;
  targetEnemy.hp = Math.max(0, targetEnemy.hp - totalDamage);
  if (totalDamage > 0) {
    attacker.totalDamageDealt = (attacker.totalDamageDealt ?? 0) + totalDamage;
    targetEnemy.lastDamagedByUnitId = attacker.id;
    if (targetEnemy.rt) {
      targetEnemy.rt.tookFirstDamage = true;
    }
  }
  if (totalDamage > 0 && targetEnemy.rt?.consuming) {
    // Seção 2.5 — Uso de consumível (0,8s) é interrompido por dano
    const interruptedLabel = targetEnemy.rt.consuming.label;
    targetEnemy.rt.consuming = null;
    targetEnemy.rt.decisionTimerSec = 0;
    visuals.push({
      id: nextId('vfx'),
      type: 'floating_text',
      to: { x: targetEnemy.x, z: targetEnemy.z },
      color: '#c084fc',
      text: 'Interrompido',
    });
    logs.push({
      id: nextId('log'),
      timestamp: formatTimeNow(),
      round,
      actorId: targetEnemy.id,
      actorName: targetEnemy.name,
      actorTeam: targetEnemy.team,
      actorClass: targetEnemy.unitClass,
      category: 'status',
      title: `Consumível interrompido — ${targetEnemy.name}`,
      summary: `O dano de ${attacker.name} interrompeu o uso de ${interruptedLabel}.`,
    });
  }
  if (
    totalDamage > 0 &&
    targetEnemy.rt?.casting &&
    targetEnemy.rt.casting.interruptible &&
    (targetEnemy.hp === 0 ||
      targetEnemy.status.stunnedTurns > 0 ||
      (targetEnemy.status.silencedTurns ?? 0) > 0 ||
      targetEnemy.status.paralyzedTurns > 0 ||
      targetEnemy.status.petrifiedTurns > 0 ||
      (targetEnemy.status.asleepTurns ?? 0) > 0)
  ) {
    const castName = targetEnemy.rt.casting.skillName;
    targetEnemy.rt.casting = null;
    targetEnemy.rt.lastCastInterruptedAtSec = -1; // Marcado e carimbado no tick 20 Hz
    targetEnemy.rt.decisionTimerSec = 0;
    visuals.push({
      id: nextId('vfx'),
      type: 'floating_text',
      to: { x: targetEnemy.x, z: targetEnemy.z },
      color: '#c084fc',
      text: 'Conjuração Interrompida',
    });
    logs.push({
      id: nextId('log'),
      timestamp: formatTimeNow(),
      round,
      actorId: targetEnemy.id,
      actorName: targetEnemy.name,
      actorTeam: targetEnemy.team,
      actorClass: targetEnemy.unitClass,
      category: 'status',
      title: `Conjuração interrompida — ${targetEnemy.name}`,
      summary: `${castName} foi cancelada por incapacitação ou abate.`,
    });
  }
  if (targetEnemy.hp === 0) {
    targetEnemy.alive = false;
    targetEnemy.hasCorpse =
      !targetEnemy.isMonster &&
      targetEnemy.team === 'blue' &&
      !targetEnemy.summonedByUnitId &&
      !targetEnemy.isEscortNpc;
    if (targetEnemy.team === 'blue') stats.blueDeaths = (stats.blueDeaths ?? 0) + 1;
  }

  if (attacker.team === 'blue') stats.blueDamageDealt += totalDamage;
  else stats.redDamageDealt += totalDamage;
  recordDamageSummary(
    stats,
    attacker,
    targetEnemy,
    totalDamage,
    hpBefore - targetEnemy.hp,
    mitigatedPrimary,
    calc.damageKind,
    targetWasAlive,
  );

  // Assassinar +2 PA on kill
  if (!targetEnemy.alive && skill.killRestorePa && attacker.alive) {
    attacker.pa += skill.killRestorePa;
    triggeredSynergies.push(`Execução Letal (+${skill.killRestorePa} PA)`);
  }

  // Lifesteal (Toque Vampírico / Toque Necrótico)
  if (skill.lifestealPct && skill.lifestealPct > 0 && totalDamage > 0 && attacker.alive) {
    const healAmt = applyRotHealingModifier(attacker, Math.floor(totalDamage * skill.lifestealPct));
    if (healAmt > 0) {
      const atkBefore = attacker.hp;
      attacker.hp = Math.min(attacker.maxHp, attacker.hp + healAmt);
      const actual = attacker.hp - atkBefore;
      if (actual > 0) {
        if (attacker.team === 'blue') stats.blueHealingDone += actual;
        else stats.redHealingDone += actual;
        recordHealSummary(stats, attacker, attacker, actual);
        visuals.push({
          id: nextId('vfx'),
          type: 'floating_text',
          to: { x: attacker.x, z: attacker.z },
          color: '#34d399',
          text: `+${actual} Dreno`,
        });
        triggeredSynergies.push(`Dreno Vital (+${actual} PV)`);
      }
    }
  }

  // Esquiva rolada em segredo (registrada apenas no log e texto flutuante)

  visuals.push({
    id: nextId('vfx'),
    type: 'hit_reaction',
    from: { x: attacker.x, z: attacker.z },
    to: { x: targetEnemy.x, z: targetEnemy.z },
    targetUnitId: targetEnemy.id,
    attackerUnitId: attacker.id,
    isHit: true,
    isCrit,
    color: isCrit ? '#fbbf24' : '#ef4444',
    delayMs: vfxDelayMs > 0 ? vfxDelayMs : undefined,
  });
  visuals.push({
    id: nextId('vfx'),
    type: 'floating_text',
    to: { x: targetEnemy.x, z: targetEnemy.z },
    color: isCrit ? '#fbbf24' : totalDamage === 0 ? '#cbd5e1' : '#f87171',
    text: totalDamage === 0 ? '-0' : `-${totalDamage}`,
    subtext: [
      hitLabelSuffix.trim() || null,
      isCrit ? 'CRÍTICO!' : null,
      totalDamage === 0 ? 'Absorvido RD' : null,
      triggeredSynergies.length > 0
        ? triggeredSynergies[0]
        : pushedTo
          ? 'Empurrado!'
          : dodgeImpact.mult <= 0.7 || dodgeImpact.mult >= 1.1
            ? dodgeImpact.tierLabel
            : calc.elemMult !== 1
              ? `${Math.round(calc.elemMult * 100)}% ${calc.attackElement}`
              : null,
    ]
      .filter(Boolean)
      .join(' · ') || undefined,
    isCrit,
    delayMs: vfxDelayMs > 0 ? vfxDelayMs : undefined,
  });

  logs.push({
    id: nextId('log'),
    timestamp: formatTimeNow(),
    round,
    actorId: attacker.id,
    actorName: attacker.name,
    actorTeam: attacker.team,
    actorClass: attacker.unitClass,
    category: 'damage',
    title: `${attacker.name} atingiu ${targetEnemy.name} (${skill.name}${hitLabelSuffix})${
      isCrit ? ' — CRÍTICO!' : ''
    }`,
    summary: `Pipeline 13 Etapas: ${isCrit ? `CRÍTICO ×${critMult.toFixed(2)} (ignora DEF)` : `Acerto ${canonical.hitChancePct}% · DEF ${canonical.defenseValue} (×${canonical.defenseFactor.toFixed(2)})`} • Base ${canonical.baseDamage.toFixed(1)} × Elem ${canonical.elementMult} − RD ${canonical.effectiveRd.toFixed(1)} = ${totalDamage} PV (${hpBefore} → ${targetEnemy.hp}${
      !targetEnemy.alive ? ' [ABATIDO]' : ''
    })`,
    dodgeRoll: dodgeBreakdown,
    damageParts,
    rawDamage: afterElem,
    elementMultiplier: canonical.elementMult,
    rdAbsorbed: Math.round(canonical.effectiveRd),
    totalDamage,
    hpBefore,
    hpAfter: targetEnemy.hp,
    maxHp: targetEnemy.maxHp,
    synergiesTriggered: triggeredSynergies,
  });

  applyDefenderMeleeRetaliations(false, totalDamage);

  // Creamy: Teleporte de Emergência / Pó Alucinógeno (reação 0 PA ao sofrer dano físico)
  if (
    calc.damageKind === 'physical' &&
    totalDamage > 0 &&
    targetEnemy.alive &&
    targetEnemy.hallucinationTeleportReaction &&
    (targetEnemy.hallucinationTeleportCooldownLeft ?? 0) === 0 &&
    targetEnemy.status.stunnedTurns === 0 &&
    (targetEnemy.status.asleepTurns ?? 0) === 0 &&
    targetEnemy.status.paralyzedTurns === 0 &&
    targetEnemy.status.petrifiedTurns === 0 &&
    targetEnemy.status.rootedTurns === 0
  ) {
    const reaction = targetEnemy.hallucinationTeleportReaction;
    if (attacker.alive) {
      attacker.status.sandBlindTurns = Math.max(attacker.status.sandBlindTurns, 2);
      attacker.status.sandDcPenalty = Math.max(attacker.status.sandDcPenalty, reaction.attackerDcPenalty);
      visuals.push({
        id: nextId('vfx'),
        type: 'floating_text',
        to: { x: attacker.x, z: attacker.z },
        color: '#e879f9',
        text: `PÓ ALUCINÓGENO (-${reaction.attackerDcPenalty} DC)`,
        subtext: 'Reação 0 PA',
      });
    }
    const maxDist = reaction.maxDist;
    const candidates: Array<{ x: number; z: number; score: number }> = [];
    for (let dz = -maxDist; dz <= maxDist; dz++) {
      for (let dx = -maxDist; dx <= maxDist; dx++) {
        if (dx === 0 && dz === 0) continue;
        const stepDist = Math.abs(dx) + Math.abs(dz);
        if (stepDist > maxDist) continue;
        const nx = targetEnemy.x + dx;
        const nz = targetEnemy.z + dz;
        if (nx < 0 || nx >= gridW || nz < 0 || nz >= gridH) continue;
        const tile = grid[nz][nx];
        const canStand = targetEnemy.canFly
          ? tile.obstacle === 'floor' || tile.obstacle === 'pit' || tile.destroyed
          : isTilePassable(tile);
        if (!canStand) continue;
        if (units.some((u) => u.alive && u.x === nx && u.z === nz)) continue;
        const distFromAtk = gridDistance(attacker, { x: nx, z: nz });
        const minDistAllEnemies = units
          .filter((u) => u.alive && u.team !== targetEnemy.team)
          .reduce((m, e) => Math.min(m, gridDistance(e, { x: nx, z: nz })), 99);
        candidates.push({
          x: nx,
          z: nz,
          score: distFromAtk * 12 + minDistAllEnemies * 6 + stepDist,
        });
      }
    }
    candidates.sort((a, b) => b.score - a.score);
    targetEnemy.hallucinationTeleportCooldownLeft = reaction.cooldown + 1;
    const prevX = targetEnemy.x;
    const prevZ = targetEnemy.z;
    if (candidates.length > 0) {
      const dest = candidates[0];
      targetEnemy.x = dest.x;
      targetEnemy.z = dest.z;
      sounds.push('magic');
      visuals.push({
        id: nextId('vfx'),
        type: 'buff_ring',
        to: { x: prevX, z: prevZ },
        color: '#e879f9',
        style: 'buff',
      });
      visuals.push({
        id: nextId('vfx'),
        type: 'buff_ring',
        to: { x: dest.x, z: dest.z },
        color: '#c084fc',
        style: 'buff',
      });
      visuals.push({
        id: nextId('vfx'),
        type: 'floating_text',
        to: { x: dest.x, z: dest.z },
        color: '#e879f9',
        text: 'TELEPORTE!',
        subtext: 'Pó Alucinógeno',
      });
      logs.push({
        id: nextId('log'),
        timestamp: formatTimeNow(),
        round,
        actorId: targetEnemy.id,
        actorName: targetEnemy.name,
        actorTeam: targetEnemy.team,
        actorClass: targetEnemy.unitClass,
        category: 'status',
        title: `Teleporte de Emergência — ${targetEnemy.name}`,
        summary: `Liberou Pó Alucinógeno (-${reaction.attackerDcPenalty} DC em ${attacker.name}) e teleportou de (${prevX},${prevZ}) para (${dest.x},${dest.z})!`,
        synergiesTriggered: ['Teleporte de Emergência'],
      });
    }
  }

  // Boss Crit Counter-Attack (Ira do Trono)
  if (
    isCrit &&
    !calc.isRangedAttack &&
    targetEnemy.alive &&
    targetEnemy.bossCounterOnCrit &&
    attacker.alive &&
    gridDistance(targetEnemy, attacker) <= 1
  ) {
    const bossCounterRaw = Math.round(24 * ENEMY_DAMAGE_MULTIPLIER);
    const bossCounterRes = applyRdWithMinimumFloor(bossCounterRaw, attacker.physicalRd);
    const bossCounterMit = bossCounterRes.mitigated;
    const bossCounterDmg = bossCounterRes.finalDamage;
    const atkBefore = attacker.hp;
    const atkWasAlive = attacker.alive;
    attacker.hp = Math.max(0, attacker.hp - bossCounterDmg);
    if (attacker.hp === 0) {
      attacker.alive = false;
      if (attacker.team === 'blue') stats.blueDeaths = (stats.blueDeaths ?? 0) + 1;
    }
    if (targetEnemy.team === 'blue') stats.blueDamageDealt += bossCounterDmg;
    else stats.redDamageDealt += bossCounterDmg;
    recordDamageSummary(
      stats,
      targetEnemy,
      attacker,
      bossCounterDmg,
      atkBefore - attacker.hp,
      bossCounterMit,
      'physical',
      atkWasAlive,
    );

    sounds.push('sword');
    visuals.push({
      id: nextId('vfx'),
      type: 'slash',
      from: { x: targetEnemy.x, z: targetEnemy.z },
      to: { x: attacker.x, z: attacker.z },
      attackerUnitId: targetEnemy.id,
      targetUnitId: attacker.id,
      color: '#ef4444',
      style: 'melee',
    });
    visuals.push({
      id: nextId('vfx'),
      type: 'floating_text',
      to: { x: attacker.x, z: attacker.z },
      color: '#ef4444',
      text: `-${bossCounterDmg} IRA DO CHEFE!`,
      subtext: 'Contra-ataque Crítico',
    });
    logs.push({
      id: nextId('log'),
      timestamp: formatTimeNow(),
      round,
      actorId: targetEnemy.id,
      actorName: targetEnemy.name,
      actorTeam: targetEnemy.team,
      actorClass: targetEnemy.unitClass,
      category: 'damage',
      title: `Ira do Trono — ${targetEnemy.name} contra-atacou ${attacker.name}!`,
      summary: `Sofreu crítico corpo a corpo e desferiu contra-ataque imediato de ${bossCounterDmg} PV (${atkBefore} → ${attacker.hp}).`,
      totalDamage: bossCounterDmg,
      hpBefore: atkBefore,
      hpAfter: attacker.hp,
      maxHp: attacker.maxHp,
      synergiesTriggered: ['Contra-ataque do Chefe'],
    });
    if (!attacker.alive) {
      handleSlainUnitPassive(attacker, grid, units, mapSize, round, logs, visuals, sounds, stats);
    }
  }

  targetEnemy.status.shieldBlockActive = false;

  if (!targetEnemy.alive) {
    handleSlainUnitPassive(targetEnemy, grid, units, mapSize, round, logs, visuals, sounds, stats);
  }

  if (barrelTriggeredAt) {
    triggerBarrelExplosion(
      barrelTriggeredAt.x,
      barrelTriggeredAt.z,
      attacker,
      grid,
      units,
      mapSize,
      round,
      logs,
      visuals,
      sounds,
      dicePopups,
      stats,
    );
  }
  return true;
}

function cleanseNegativeStatuses(target: CombatUnit, count: number): string[] {
  const removed: string[] = [];
  const checks: Array<{ cond: () => boolean; clear: () => void; label: string }> = [
    { cond: () => target.status.poisonTurns > 0, clear: () => { target.status.poisonTurns = 0; }, label: 'Veneno' },
    { cond: () => target.status.bleedTurns > 0, clear: () => { target.status.bleedTurns = 0; }, label: 'Sangramento' },
    { cond: () => target.status.burnTurns > 0, clear: () => { target.status.burnTurns = 0; }, label: 'Queimadura' },
    { cond: () => target.status.blindTurns > 0, clear: () => { target.status.blindTurns = 0; }, label: 'Cegueira' },
    { cond: () => target.status.sandBlindTurns > 0, clear: () => { target.status.sandBlindTurns = 0; target.status.sandDcPenalty = 0; }, label: 'Areia nos Olhos' },
    { cond: () => target.status.slowedTurns > 0, clear: () => { target.status.slowedTurns = 0; }, label: 'Lentidão' },
    { cond: () => target.status.agiDownTurns > 0, clear: () => { target.status.agiDownTurns = 0; target.status.agiDownMove = 0; target.status.agiDownFlee = 0; }, label: 'Agilidade Reduzida' },
    { cond: () => target.status.fearedTurns > 0, clear: () => { target.status.fearedTurns = 0; }, label: 'Medo' },
    { cond: () => target.status.rootedTurns > 0, clear: () => { target.status.rootedTurns = 0; }, label: 'Enraizamento' },
    { cond: () => target.status.disarmedTurns > 0, clear: () => { target.status.disarmedTurns = 0; target.status.disarmDcAmount = 0; }, label: 'Desarmamento' },
    { cond: () => target.status.statDebuffTurns > 0, clear: () => { target.status.statDebuffTurns = 0; target.status.statDebuffAmount = 0; }, label: 'Praga' },
    { cond: () => (target.status.rotTurns ?? 0) > 0, clear: () => { target.status.rotTurns = 0; }, label: 'Podre' },
    { cond: () => (target.status.corrodedRdTurns ?? 0) > 0, clear: () => { target.status.corrodedRdTurns = 0; target.status.corrodedRdAmount = 0; }, label: 'Armadura Corroída' },
    { cond: () => (target.status.evasionDebuffTurns ?? 0) > 0, clear: () => { target.status.evasionDebuffTurns = 0; target.status.evasionDebuffAmount = 0; }, label: 'Zombeteiro' },
    { cond: () => (target.status.silencedTurns ?? 0) > 0, clear: () => { target.status.silencedTurns = 0; }, label: 'Silêncio' },
    { cond: () => (target.status.asleepTurns ?? 0) > 0, clear: () => { target.status.asleepTurns = 0; }, label: 'Sono' },
  ];
  for (const item of checks) {
    if (removed.length >= count) break;
    if (item.cond()) {
      item.clear();
      removed.push(item.label);
    }
  }
  return removed;
}

export function executeSkill(
  prevState: GameState,
  attackerId: string,
  skillId: string,
  tx: number,
  tz: number,
  options?: SkillExecutionOptions,
): ActionResolution {
  const units = cloneUnits(prevState.units);
  const grid = cloneGrid(prevState.grid);
  const stats = cloneStats(prevState.stats);
  const logs = [...prevState.logs];
  const visuals: VisualEvent[] = [];
  const sounds: SoundEventType[] = [];
  const dicePopups: DicePopupEvent[] = [];
  const rng = cloneDeterministicRngState(
    prevState.rngState,
    prevState.battleSeed ?? prevState.mapSeed,
  );

  const attacker = units.find((u) => u.id === attackerId && u.alive);
  if (!attacker) return { state: prevState, visuals, sounds, dicePopups };

  const skill = getUnitSkillById(attacker, skillId, Boolean(options?.inRunMode));
  if (!skill) return { state: prevState, visuals, sounds, dicePopups };

  const preview = getSkillPreview(prevState, attacker, skill, tx, tz, options);
  if (!preview.valid) {
    return { state: prevState, visuals, sounds, dicePopups };
  }

  if (tx !== attacker.x || tz !== attacker.z) {
    attacker.facing = Math.atan2(tx - attacker.x, tz - attacker.z);
  }

  // Consume PA, effective PM, Run Gold & Cooldown
  const effPmCost = getEffectiveSkillPmCost(attacker, skill, Boolean(options?.inRunMode));
  attacker.pa = Math.max(0, attacker.pa - skill.paCost);
  attacker.pm = Math.max(0, attacker.pm - effPmCost);
  if (effPmCost > 0) {
    ensureUnitSummary(stats, attacker).pmSpent += effPmCost;
  }
  if (options?.inRunMode && skill.goldCostInRun) {
    stats.goldSpentInCombat = (stats.goldSpentInCombat ?? 0) + skill.goldCostInRun;
  }
  const effCooldown = getEffectiveSkillCooldown(attacker, skill);
  if (effCooldown > 0) attacker.cooldowns[skill.id] = effCooldown;
  if (attacker.isMonster) {
    attacker.usedMonsterActionThisTurn = true;
  }
  if (skill.isBasicAttack) {
    attacker.usedBasicAttackThisTurn = true;
  } else {
    if (skill.exclusiveWithBasicAttack) {
      attacker.usedBasicAttackThisTurn = true;
    }
    if (skill.category === 'class_skill' || skill.category === 'monster') {
      attacker.usedSkillThisTurn = true;
    }
    if (
      attacker.isMonster &&
      !skill.isStandUpAction &&
      !skill.isReloadAction &&
      (attacker.isBoss || (!skill.grantsFullMove && skill.id !== 'dodge'))
    ) {
      attacker.usedMonsterSpecialSkillThisTurn = true;
    }
  }

  // Record primary enemy target for Seguidor AI coordination (works for manual and AI leaders alike)
  const directEnemyAtTile = units.find(
    (u) => u.alive && u.team !== attacker.team && !u.untargetable && unitOccupiesTile(u, tx, tz),
  );
  if (directEnemyAtTile) {
    attacker.lastAttackedEnemyId = directEnemyAtTile.id;
  } else if (preview.aoeTiles && preview.aoeTiles.length > 0) {
    const firstAffectedEnemy = units.find(
      (u) =>
        u.alive &&
        u.team !== attacker.team &&
        !u.untargetable &&
        preview.aoeTiles!.some((c) => unitOccupiesTile(u, c.x, c.z)),
    );
    if (firstAffectedEnemy) {
      attacker.lastAttackedEnemyId = firstAffectedEnemy.id;
    }
  }

  const markReloadIfNeeded = () => {
    if (!attacker.isMonster && attacker.requiresReloadAfterShot && attacker.isRangedWeapon) {
      const effR = getEffectiveSkillRange(attacker, skill);
      if (skill.isBasicAttack || (skill.damageKind === 'physical' && effR > 1)) {
        attacker.needsReload = true;
      }
    }
  };

  // Sensor de Magia (Esqueleto / Besouro-Chifre: +1 Mov; Rabo de Verme: Aumentar Agilidade instantâneo!)
  const isMagicCastByHero =
    !attacker.isMonster &&
    (skill.damageKind === 'magic' ||
      Boolean(skill.healBase) ||
      (effPmCost > 0 && (attacker.profession === 'mage' || attacker.profession === 'acolyte')));
  if (isMagicCastByHero) {
    for (const watcher of units) {
      if (
        watcher.alive &&
        watcher.team !== attacker.team &&
        watcher.magicSenseRadius &&
        gridDistance(attacker, watcher) <= watcher.magicSenseRadius
      ) {
        if (watcher.magicSenseAgiUpTurns && watcher.magicSenseAgiUpTurns > 0) {
          watcher.status.agiUpTurns = Math.max(watcher.status.agiUpTurns, watcher.magicSenseAgiUpTurns);
          watcher.status.agiUpBonus = Math.max(watcher.status.agiUpBonus, 2);
          watcher.status.slowedTurns = 0;
          visuals.push({
            id: nextId('vfx'),
            type: 'buff_ring',
            to: { x: watcher.x, z: watcher.z },
            color: '#38bdf8',
            style: 'buff',
          });
          visuals.push({
            id: nextId('vfx'),
            type: 'floating_text',
            to: { x: watcher.x, z: watcher.z },
            color: '#38bdf8',
            text: 'FLAGELO REATIVO (+AGI!)',
            subtext: '+2 Mov / +2 ESQ',
          });
          logs.push({
            id: nextId('log'),
            timestamp: formatTimeNow(),
            round: prevState.round,
            actorId: watcher.id,
            actorName: watcher.name,
            actorTeam: watcher.team,
            actorClass: watcher.unitClass,
            category: 'status',
            title: `Flagelo Reativo — ${watcher.name}`,
            summary: `Sentiu ${skill.name} de ${attacker.name} a até ${watcher.magicSenseRadius} caselas e ganhou imediatamente Aumentar Agilidade (+2 Mov / +2 ESQ por ${watcher.magicSenseAgiUpTurns}t)!`,
            synergiesTriggered: ['Flagelo Reativo'],
          });
        } else if (watcher.magicSenseMoveBonus && watcher.magicSenseMoveBonus > 0) {
          watcher.status.magicSenseBonusMove = Math.max(
            watcher.status.magicSenseBonusMove ?? 0,
            watcher.magicSenseMoveBonus,
          );
          visuals.push({
            id: nextId('vfx'),
            type: 'floating_text',
            to: { x: watcher.x, z: watcher.z },
            color: '#c084fc',
            text: `SENSOR DE MAGIA (+${watcher.magicSenseMoveBonus} MOV)`,
            subtext: 'Próximo turno',
          });
          logs.push({
            id: nextId('log'),
            timestamp: formatTimeNow(),
            round: prevState.round,
            actorId: watcher.id,
            actorName: watcher.name,
            actorTeam: watcher.team,
            actorClass: watcher.unitClass,
            category: 'status',
            title: `Sensor de Magia — ${watcher.name}`,
            summary: `Detectou ${skill.name} de ${attacker.name} a até ${watcher.magicSenseRadius} caselas e ganhou +${watcher.magicSenseMoveBonus} casela de movimento para o próximo turno!`,
            synergiesTriggered: ['Sensor de Magia'],
          });
        }
      }
    }
  }

  // 1. Self skills & self maneuvers
  if (skill.targetType === 'self') {
    const isSummonSelfSkill = Boolean(
      (skill.summonSubclasses && skill.summonSubclasses.length > 0) ||
        (skill.summonSoloSubclasses && skill.summonSoloSubclasses.length > 0) ||
        (skill.summonRandomPool && skill.summonRandomPool.length > 0),
    );
    if (skill.isReloadAction) {
      sounds.push('reload_weapon');
    } else if (skill.isPrepareAction) {
      sounds.push('reaction_trigger');
    } else if (isSummonSelfSkill) {
      sounds.push('summon');
    } else {
      sounds.push('buff');
    }
    let badgeText = skill.name.toUpperCase();
    let badgeColor = '#38bdf8';
    const logTitle = `${attacker.name} usou ${skill.name}`;
    let logSummary = 'Ação tática executada.';

    if (skill.isStandUpAction) {
      attacker.status.prone = false;
      attacker.freeMoveAvailable = false;
      attacker.moveTilesLeft = 0;
      badgeText = 'LEVANTOU-SE';
      badgeColor = '#34d399';
      logSummary = '0 PA · Consumiu todo o movimento do turno para retornar de pé.';
    } else if (skill.isReloadAction) {
      attacker.needsReload = false;
      badgeText = 'RECARREGADO!';
      badgeColor = '#f59e0b';
      logSummary = '1 PA: Arma recarregada e pronta para disparo.';
    } else if (skill.isPrepareAction) {
      attacker.status.preparedReaction = true;
      const basicAtk = getUnitBasicAttackSkill(attacker);
      const reactRange = basicAtk ? getEffectiveSkillRange(attacker, basicAtk) : Math.max(1, attacker.weaponRange);
      badgeText = 'PREPARADO!';
      badgeColor = '#f59e0b';
      logSummary = `1 PA: Em prontidão (Alc ${reactRange}). Desferirá 1 Ataque Básico de Reação se um inimigo entrar no alcance.`;
    } else if (skill.vigorRdBonus) {
      attacker.status.vigorTurns = skill.statusTurns ?? 2;
      attacker.status.vigorRdBonus = skill.vigorRdBonus;
      recordBuffSummary(stats, attacker, 1);
      badgeText = `VIGOR +${skill.vigorRdBonus} RD`;
      badgeColor = '#f59e0b';
      logSummary = `+${skill.vigorRdBonus} RD Física e imune a empurrão/interrupção por ${attacker.status.vigorTurns} turnos.`;
    } else if (skill.magicShieldRdBonus) {
      attacker.status.magicShieldTurns = skill.statusTurns ?? 1;
      attacker.status.magicShieldRdBonus = skill.magicShieldRdBonus;
      recordBuffSummary(stats, attacker, 1);
      badgeText = `ESCUDO MÁGICO +${skill.magicShieldRdBonus} RD`;
      badgeColor = '#818cf8';
      logSummary = `+${skill.magicShieldRdBonus} RD Física e Mágica por ${attacker.status.magicShieldTurns} turno(s).`;
    } else if (skill.blockRdBonus) {
      attacker.status.blockRdTurns = skill.blockRdTurns ?? 2;
      attacker.status.blockRdBonus = skill.blockRdBonus;
      attacker.status.blockPhysicalOnly = Boolean(skill.blockPhysicalOnly);
      recordBuffSummary(stats, attacker, 1);
      badgeText = skill.blockPhysicalOnly
        ? `BLOQUEIO +${skill.blockRdBonus} RD FÍS`
        : `BLOQUEIO +${skill.blockRdBonus} RD`;
      badgeColor = '#94a3b8';
      logSummary = skill.blockPhysicalOnly
        ? `+${skill.blockRdBonus} RD Física por ${attacker.status.blockRdTurns} rodadas.`
        : `+${skill.blockRdBonus} RD Física e Mágica por ${attacker.status.blockRdTurns} rodadas.`;
    } else if (skill.reflectMeleePct) {
      attacker.status.meleeReflectTurns = skill.reflectMeleeTurns ?? 2;
      attacker.status.meleeReflectPct = skill.reflectMeleePct;
      recordBuffSummary(stats, attacker, 1);
      badgeText = `REFLETOR ${Math.round(skill.reflectMeleePct * 100)}%`;
      badgeColor = '#22d3ee';
      logSummary = `Escudo Refletor ativo por ${attacker.status.meleeReflectTurns} rodadas: devolve ${Math.round(skill.reflectMeleePct * 100)}% do dano físico corpo a corpo.`;
    } else if (skill.assumptioReductionPct) {
      attacker.status.assumptioTurns = skill.assumptioTurns ?? 2;
      attacker.status.assumptioReductionPct = skill.assumptioReductionPct;
      recordBuffSummary(stats, attacker, 1);
      badgeText = `ASSUMPTIO -${Math.round(skill.assumptioReductionPct * 100)}%`;
      badgeColor = '#fbbf24';
      logSummary = `Aura protetora Assumptio ativa por ${attacker.status.assumptioTurns} rodadas: reduz em ${Math.round(skill.assumptioReductionPct * 100)}% todo dano recebido (físico e mágico).`;
    } else if (skill.placesMagicNullifyZoneRadius !== undefined) {
      const { width: zW, height: zH } = getGridDimensions(grid);
      const radius = skill.placesMagicNullifyZoneRadius;
      const turns = skill.placesMagicNullifyZoneTurns ?? 2;
      let painted = 0;
      for (let dz = -radius; dz <= radius; dz++) {
        for (let dx = -radius; dx <= radius; dx++) {
          const nx = attacker.x + dx;
          const nz = attacker.z + dz;
          if (nx >= 0 && nx < zW && nz >= 0 && nz < zH) {
            grid[nz][nx].magicNullifyZoneTurns = Math.max(
              grid[nz][nx].magicNullifyZoneTurns ?? 0,
              turns,
            );
            grid[nz][nx].magicNullifyZoneTeam = attacker.team;
            painted += 1;
          }
        }
      }
      recordBuffSummary(stats, attacker, 1);
      badgeText = `ESCUDO SAGRADO (${turns}t)`;
      badgeColor = '#f59e0b';
      logSummary = `Criou uma zona fixa 3×3 (${painted} caselas) por ${turns} rodadas que anula 100% das magias direcionadas a alvos dentro dela!`;
    } else if (
      (skill.summonSubclasses && skill.summonSubclasses.length > 0) ||
      (skill.summonSoloSubclasses && skill.summonSoloSubclasses.length > 0) ||
      (skill.summonRandomPool && skill.summonRandomPool.length > 0)
    ) {
      const { width: sumW, height: sumH } = getGridDimensions(grid);
      const activeSummons = units.filter(
        (u) => u.alive && u.summonedByUnitId === attacker.id,
      ).length;
      const hasLivingAllies = units.some(
        (u) => u.alive && u.team === attacker.team && u.id !== attacker.id,
      );
      const rawPick =
        !hasLivingAllies && skill.summonSoloSubclasses && skill.summonSoloSubclasses.length > 0
          ? skill.summonSoloSubclasses
          : skill.summonRandomPool && skill.summonRandomPool.length > 0
            ? skill.summonRandomPool[Math.floor(Math.random() * skill.summonRandomPool.length)]
            : skill.summonSubclasses ?? [];
      const remainingSlots =
        skill.maxActiveSummons !== undefined
          ? Math.max(0, skill.maxActiveSummons - activeSummons)
          : rawPick.length;
      const toSpawn = rawPick.slice(0, remainingSlots);
      const duration = skill.summonDurationTurns;
      const statScale = skill.summonStatScale ?? 1;
      const spawnedNames: string[] = [];
      const casterTiles = getUnitOccupiedTiles(attacker);

      for (const subId of toSpawn) {
        const sub = MONSTER_SUBCLASSES[subId];
        if (!sub) continue;
        const candidates: GridCoord[] = [];
        const seen = new Set<string>();
        for (let r = 1; r <= 3; r++) {
          for (const ct of casterTiles) {
            for (let dz = -r; dz <= r; dz++) {
              for (let dx = -r; dx <= r; dx++) {
                if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
                const nx = ct.x + dx;
                const nz = ct.z + dz;
                const key = `${nx},${nz}`;
                if (nx >= 0 && nx < sumW && nz >= 0 && nz < sumH && !seen.has(key)) {
                  seen.add(key);
                  candidates.push({ x: nx, z: nz });
                }
              }
            }
          }
        }
        const spawnCoord = candidates.find(
          (c) =>
            isTilePassable(grid[c.z][c.x]) &&
            !units.some((u) => u.alive && unitOccupiesTile(u, c.x, c.z)),
        );
        if (!spawnCoord) continue;
        const initRoll = rollDie(6);
        const sumDerived = deriveBestiaryCanonicalStats(sub);
        const displayName = skill.summonWeakenedLabel ? `${sub.name} (Enfraquecida)` : sub.name;
        const scaledMaxHp = Math.max(20, Math.round(sub.maxHp * statScale));
        const summonUnit: CombatUnit = {
          id: nextId(`unit_${attacker.team}_summon`),
          draftId: `summon_${attacker.id}_${sub.id}`,
          name: displayName,
          team: attacker.team,
          unitClass: sub.familyId,
          isMonster: true,
          monsterSubclass: sub.id,
          visualScale: skill.summonWeakenedLabel ? 0.9 : 1,
          footprintSize: sub.footprintSize ?? 1,
          race: 'human',
          element: sub.element,
          creatureTags: sub.creatureTags ?? sumDerived.creatureTags,
          immuneElements: sub.immuneElements,
          absorbElements: sub.absorbElements,
          equippedArmorName: sub.equippedArmorName,
          loadout: { ...attacker.loadout },
          level: 1,
          skills: {},
          attributes: { ...sub.attributes, SOR: sub.attributes.SOR ?? sumDerived.sor },
          x: spawnCoord.x,
          z: spawnCoord.z,
          facing: attacker.facing,
          hp: scaledMaxHp,
          maxHp: scaledMaxHp,
          pm: sub.maxPm,
          maxPm: sub.maxPm,
          def: Math.max(1, Math.round(sumDerived.def * statScale)),
          defm: Math.max(1, Math.round(sumDerived.defm * statScale)),
          physicalRd: Math.max(0, Math.round(sumDerived.rd * statScale)),
          physicalRdShred: 0,
          magicRd: Math.max(0, Math.round(computeCanonicalRdFromDef(sumDerived.defm) * statScale)),
          baseFlee: Math.max(
            0,
            sumDerived.flee +
              getArchetypeFleeTrait(getEnemyArchetypeIdForSpecies(sub.id, sub), false),
          ),
          accuracy: sumDerived.accuracy,
          atk: Math.max(4, Math.round(sumDerived.atk * statScale)),
          matk: Math.max(4, Math.round(sumDerived.matk * statScale)),
          speed: sumDerived.speed,
          initMod: sub.initMod,
          initiative: sub.initMod + initRoll,
          initiativeRoll: initRoll,
          attackDcBonus: sub.attackDc - BASE_ATTACK_DC,
          weaponDamage: 0,
          damageScale: (attacker.damageScale ?? 1) * statScale,
          magicGearDamage: 0,
          weaponRange: sumDerived.range,
          isRangedWeapon: sub.isRanged || sumDerived.range > 1,
          shieldRd: 0,
          hasDualWield: false,
          hasShield: false,
          hasFreeOffHand: false,
          isTwoHanded: false,
          spellPmDiscount: 0,
          healBonusPct: 0,
          miracleRangeBonus: 0,
          requiresReloadAfterShot: false,
          setRangedRdBonus: 0,
          setIgnorePhysicalRd: 0,
          setFireMagicDamageBonus: 0,
          setMagicDcBonus: 0,
          setFlatHealBonus: 0,
          setBlessingStatBonus: 0,
          needsReload: false,
          canFly: sub.canFly,
          incorporeal: sub.incorporeal,
          ignoresDimLight: sub.ignoresDimLight,
          knockbackImmune: sub.knockbackImmune,
          metabolicImmune: sub.metabolicImmune,
          bleedImmune: sub.bleedImmune,
          viscousSlimeDebuff: sub.viscousSlimeDebuff,
          retaliationFireDamage: sub.retaliationFireDamage,
          deathFirePool: sub.deathFirePool,
          deathExplosionDamage: sub.deathExplosionDamage,
          deathExplosionElement: sub.deathExplosionElement,
          berserkerPassive: sub.berserkerPassive,
          isBoss: false,
          bossCounterOnCrit: false,
          bestiaryLevel: sub.bestiaryLevel,
          monsterRace: sub.monsterRace,
          aiProfile: sub.aiProfile,
          canWalkOnWater: sub.canWalkOnWater,
          holyVulnerabilityMult: sub.holyVulnerabilityMult,
          territorialEngaged: true,
          visionAlerted: true,
          summonTurnsRemaining: duration,
          summonedByUnitId: attacker.id,
          alive: true,
          pa: 2,
          maxPa: 2,
          paRegen: 2,
          hasTakenFirstTurn: false,
          moveTilesLeft: 0,
          freeMoveAvailable: true,
          hasMovedThisTurn: false,
          movedTilesThisTurn: 0,
          usedBasicAttackThisTurn: false,
          usedSkillThisTurn: false,
          usedMonsterSpecialSkillThisTurn: false,
          usedMonsterActionThisTurn: false,
          usedSprintThisTurn: false,
          usedConsumableThisTurn: false,
          potionsLeft: 0,
          cooldowns: {},
          status: createEmptyUnitStatus(),
        };
        units.push(summonUnit);
        ensureUnitSummary(stats, summonUnit);
        spawnedNames.push(displayName);
        visuals.push({
          id: nextId('vfx'),
          type: 'buff_ring',
          to: spawnCoord,
          color: '#22c55e',
          style: 'buff',
        });
        visuals.push({
          id: nextId('vfx'),
          type: 'floating_text',
          to: spawnCoord,
          color: '#4ade80',
          text: 'INVOCADO!',
          subtext: duration !== undefined ? `${displayName} (${duration}t)` : displayName,
        });
      }
      recordBuffSummary(stats, attacker, Math.max(1, spawnedNames.length));
      badgeText =
        spawnedNames.length > 0
          ? skill.id === 'filhote_orc_call_parents'
            ? 'CHAMOU OS PAIS!'
            : 'REFORÇO INVOCADO!'
          : 'SEM ESPAÇO!';
      badgeColor = '#4ade80';
      logSummary =
        spawnedNames.length > 0
          ? duration !== undefined
            ? `Invocou ${spawnedNames.join(' e ')} para proteger por ${duration} rodadas cada!`
            : `Invocou ${spawnedNames.join(' e ')} para lutar ao seu lado!`
          : 'Não havia caselas livres ao redor para invocar aliados.';
    } else if (skill.concentrateBonus) {
      attacker.status.concentrateTurns = skill.statusTurns ?? 2;
      attacker.status.concentrateBonus = skill.concentrateBonus;
      recordBuffSummary(stats, attacker, 1);
      let revealed = 0;
      for (const e of units) {
        if (
          e.alive &&
          e.team !== attacker.team &&
          e.status.hiddenTurns > 0 &&
          gridDistance(attacker, e) <= (skill.revealsHiddenRadius ?? 4)
        ) {
          e.status.hiddenTurns = 0;
          revealed++;
          visuals.push({
            id: nextId('vfx'),
            type: 'floating_text',
            to: { x: e.x, z: e.z },
            color: '#fbbf24',
            text: 'REVELADO!',
          });
        }
      }
      if (revealed > 0) recordDebuffSummary(stats, attacker, revealed);
      badgeText = `CONCENTRAR +${skill.concentrateBonus} AGI/DEX`;
      badgeColor = '#34d399';
      logSummary = `+${skill.concentrateBonus} AGI e DEX por ${attacker.status.concentrateTurns}t${revealed > 0 ? ` · Revelou ${revealed} inimigo(s) oculto(s)!` : ''}.`;
    } else if (skill.appliesHiddenTurns) {
      attacker.status.hiddenTurns = skill.appliesHiddenTurns;
      if (skill.stealthAmbushDcBonus || skill.stealthAmbushDmgPct) {
        attacker.status.stealthAmbushTurns = skill.appliesHiddenTurns + 1;
        attacker.status.stealthAmbushDcBonus = skill.stealthAmbushDcBonus ?? 4;
        attacker.status.stealthAmbushDmgPct = skill.stealthAmbushDmgPct ?? 0.25;
      }
      recordBuffSummary(stats, attacker, 1);
      badgeText =
        skill.stealthAmbushDcBonus || skill.stealthAmbushDmgPct
          ? `FURTIVO (${skill.appliesHiddenTurns}t · +${skill.stealthAmbushDcBonus ?? 4} DC)`
          : `OCULTO (${skill.appliesHiddenTurns}t)`;
      badgeColor = '#94a3b8';
      logSummary =
        skill.stealthAmbushDcBonus || skill.stealthAmbushDmgPct
          ? `Ocultou-se por ${skill.appliesHiddenTurns} turno(s); próximo ataque ao emergir recebe +${skill.stealthAmbushDcBonus ?? 4} DC e +${Math.round((skill.stealthAmbushDmgPct ?? 0.25) * 100)}% de dano.`
          : `Escondeu-se nas sombras por ${skill.appliesHiddenTurns} turnos (inalvejável e imune a AoE).`;
    } else if (skill.coinFlipBuff) {
      const heads = Math.random() < 0.5;
      attacker.status.coinFlipTurns = skill.coinFlipBuff.turns;
      recordBuffSummary(stats, attacker, 1);
      if (heads) {
        attacker.status.coinFlipFlee = skill.coinFlipBuff.flee;
        attacker.status.coinFlipDmg = 0;
        badgeText = `CARA! +${skill.coinFlipBuff.flee} ESQ`;
        badgeColor = '#38bdf8';
        logSummary = `Moeda caiu CARA: +${skill.coinFlipBuff.flee} ESQ por ${skill.coinFlipBuff.turns} turnos!`;
      } else {
        attacker.status.coinFlipFlee = 0;
        attacker.status.coinFlipDmg = skill.coinFlipBuff.dmg;
        badgeText = `COROA! +${skill.coinFlipBuff.dmg} DANO`;
        badgeColor = '#f59e0b';
        logSummary = `Moeda caiu COROA: +${skill.coinFlipBuff.dmg} Dano físico por ${skill.coinFlipBuff.turns} turnos!`;
      }
    } else if (skill.gunslingerPanicFlee) {
      attacker.status.gunslingerPanicTurns = skill.statusTurns ?? 3;
      attacker.status.gunslingerPanicFlee = skill.gunslingerPanicFlee;
      attacker.status.gunslingerPanicMove = skill.gunslingerPanicMove ?? 2;
      recordBuffSummary(stats, attacker, 1);
      badgeText = `PÂNICO +${skill.gunslingerPanicFlee} ESQ / +${attacker.status.gunslingerPanicMove} MOV`;
      badgeColor = '#fb923c';
      logSummary = `Adrenalina extrema: +${skill.gunslingerPanicFlee} ESQ e +${attacker.status.gunslingerPanicMove} Movimento por ${attacker.status.gunslingerPanicTurns}t.`;
    } else if (skill.warcryForBonus) {
      const warcryTurns = skill.statusTurns ?? 3;
      const warcryRadius = skill.range > 0 ? skill.range : 3;
      attacker.status.warcryTurns = Math.max(attacker.status.warcryTurns, warcryTurns);
      attacker.status.warcryForBonus = Math.max(attacker.status.warcryForBonus, skill.warcryForBonus);
      attacker.status.warcryDmgBonus = Math.max(attacker.status.warcryDmgBonus, skill.warcryDmgBonus ?? 0);
      let alliesInspired = 0;
      for (const ally of units) {
        if (
          ally.alive &&
          ally.id !== attacker.id &&
          ally.team === attacker.team &&
          gridDistance(attacker, ally) <= warcryRadius
        ) {
          ally.status.warcryTurns = Math.max(ally.status.warcryTurns, warcryTurns);
          ally.status.warcryForBonus = Math.max(ally.status.warcryForBonus, skill.warcryForBonus);
          ally.status.warcryDmgBonus = Math.max(ally.status.warcryDmgBonus, skill.warcryDmgBonus ?? 0);
          alliesInspired++;
          visuals.push({
            id: nextId('vfx'),
            type: 'buff_ring',
            to: { x: ally.x, z: ally.z },
            color: '#f97316',
            style: 'buff',
          });
          visuals.push({
            id: nextId('vfx'),
            type: 'floating_text',
            to: { x: ally.x, z: ally.z },
            color: '#f97316',
            text: `+${skill.warcryForBonus} FOR / +${skill.warcryDmgBonus ?? 0} DANO`,
            subtext: `Grito (${warcryTurns}t)`,
          });
        }
      }
      recordBuffSummary(stats, attacker, 1 + alliesInspired);
      badgeText = `GRITO +${skill.warcryForBonus} FOR / +${attacker.status.warcryDmgBonus} DANO`;
      badgeColor = '#f97316';
      logSummary = `+${skill.warcryForBonus} FOR e +${attacker.status.warcryDmgBonus} dano físico por ${warcryTurns} turnos${alliesInspired > 0 ? ` (+${alliesInspired} aliado(s) em raio ${warcryRadius})` : ''}.`;
    } else if (skill.imbueElementTurns) {
      const elem = getEffectiveSkillElement(attacker, skill, options?.chosenElement);
      attacker.status.tempImbueElement = elem;
      attacker.status.tempImbueTurns = skill.imbueElementTurns;
      attacker.status.tempImbueBonusDmg = skill.imbueBonusDamage ?? 0;
      recordBuffSummary(stats, attacker, 1);
      badgeText = `${elem.toUpperCase()} (+${attacker.status.tempImbueBonusDmg} DANO)`;
      badgeColor = elem === 'Fogo' ? '#f97316' : elem === 'Água' ? '#38bdf8' : elem === 'Vento' ? '#34d399' : '#a3e635';
      logSummary = `Ataques físicos imbuídos em ${elem} por ${skill.imbueElementTurns}t (+${attacker.status.tempImbueBonusDmg} dano).`;
    } else if (skill.revealsHiddenRadius) {
      let revealed = 0;
      const revElem = skill.element ?? 'Fogo';
      for (const e of units) {
        if (
          e.alive &&
          e.team !== attacker.team &&
          e.status.hiddenTurns > 0 &&
          gridDistance(attacker, e) <= skill.revealsHiddenRadius
        ) {
          e.status.hiddenTurns = 0;
          revealed++;
          let extraTxt = 'REVELADO!';
          if (skill.revealDamage && skill.revealDamage > 0) {
            const mult = getElementMultiplier(revElem, e.element);
            const res = applyRdWithMinimumFloor(Math.round(skill.revealDamage * mult), e.magicRd);
            const hpB = e.hp;
            const aliveB = e.alive;
            e.hp = Math.max(0, e.hp - res.finalDamage);
            if (e.hp === 0) {
              e.alive = false;
              if (e.team === 'blue') stats.blueDeaths = (stats.blueDeaths ?? 0) + 1;
            }
            if (attacker.team === 'blue') stats.blueDamageDealt += res.finalDamage;
            else stats.redDamageDealt += res.finalDamage;
            recordDamageSummary(stats, attacker, e, res.finalDamage, hpB - e.hp, res.mitigated, 'magic', aliveB);
            extraTxt = `REVELADO! -${res.finalDamage}`;
            if (!e.alive) {
              handleSlainUnitPassive(e, grid, units, prevState.mapSize, prevState.round, logs, visuals, sounds, stats);
            }
          }
          visuals.push({
            id: nextId('vfx'),
            type: 'floating_text',
            to: { x: e.x, z: e.z },
            color: '#fbbf24',
            text: extraTxt,
          });
        }
      }
      if (revealed > 0) recordDebuffSummary(stats, attacker, revealed);
      badgeText = revealed > 0 ? `REVELOU ${revealed}!` : 'BUSCA ATIVA';
      badgeColor = '#fbbf24';
      logSummary =
        revealed > 0
          ? `Revelou ${revealed} inimigo(s) oculto(s) em raio ${skill.revealsHiddenRadius}!`
          : `Nenhum inimigo oculto encontrado em raio ${skill.revealsHiddenRadius}.`;
    } else if (skill.cocoonLockMoveTurns) {
      attacker.status.cocoonTurns = skill.cocoonLockMoveTurns;
      attacker.status.cocoonRdBonus = skill.selfRdBonus ?? 12;
      attacker.moveTilesLeft = 0;
      attacker.freeMoveAvailable = false;
      recordBuffSummary(stats, attacker, 1);
      badgeText = `CASULO +${attacker.status.cocoonRdBonus} RD`;
      badgeColor = '#a3e635';
      logSummary = `Encolheu-se no casulo: +${attacker.status.cocoonRdBonus} RD Física e imóvel até o início do próximo turno.`;
    } else if (skill.blessingRadius !== undefined) {
      const blessVal = skill.blessingStatBonus ?? 2;
      const blessTurns = skill.statusTurns ?? 2;
      const recipients = units.filter(
        (u) =>
          u.alive &&
          u.team === attacker.team &&
          unitGridDistance(attacker, u) <= skill.blessingRadius!,
      );
      for (const ally of recipients) {
        ally.status.blessingTurns = Math.max(ally.status.blessingTurns, blessTurns);
        ally.status.blessingBonus = Math.max(ally.status.blessingBonus, blessVal);
        visuals.push({
          id: nextId('vfx'),
          type: 'buff_ring',
          to: { x: ally.x, z: ally.z },
          color: '#fde047',
          style: 'buff',
        });
        visuals.push({
          id: nextId('vfx'),
          type: 'floating_text',
          to: { x: ally.x, z: ally.z },
          color: '#fde047',
          text: `BÊNÇÃO +${blessVal}`,
          subtext: `+${blessVal} FOR/DEX/INT (${blessTurns}t)`,
        });
      }
      if (recipients.length > 0) recordBuffSummary(stats, attacker, recipients.length);
      const otherAlliesCount = Math.max(0, recipients.length - 1);
      badgeText = `BÊNÇÃO (${recipients.length} ALVOS)`;
      badgeColor = '#fde047';
      logSummary = `Irradiou Bênção (+${blessVal} FOR/DEX/INT por ${blessTurns}t) em si mesmo${otherAlliesCount > 0 ? ` e em ${otherAlliesCount} lacaio(s) a até ${skill.blessingRadius} caselas` : ''}.`;
    } else if (skill.allySubclassBlessingFilter) {
      const blessVal = skill.blessingStatBonus ?? 2;
      const blessTurns = skill.statusTurns ?? 2;
      const alliesBuffed = units.filter(
        (u) =>
          u.alive &&
          u.id !== attacker.id &&
          u.team === attacker.team &&
          u.monsterSubclass &&
          skill.allySubclassBlessingFilter!.includes(u.monsterSubclass),
      );
      for (const ally of alliesBuffed) {
        ally.status.blessingTurns = Math.max(ally.status.blessingTurns, blessTurns);
        ally.status.blessingBonus = Math.max(ally.status.blessingBonus, blessVal);
        ally.status.blessedTurns = Math.max(ally.status.blessedTurns, blessTurns);
        ally.status.blessedMagicRd = Math.max(ally.status.blessedMagicRd, 2);
        visuals.push({
          id: nextId('vfx'),
          type: 'buff_ring',
          to: { x: ally.x, z: ally.z },
          color: '#fde047',
          style: 'buff',
        });
        visuals.push({
          id: nextId('vfx'),
          type: 'floating_text',
          to: { x: ally.x, z: ally.z },
          color: '#fde047',
          text: `BÊNÇÃO +${blessVal}`,
          subtext: 'Frenesi da Ninhada',
        });
      }
      if (alliesBuffed.length > 0) recordBuffSummary(stats, attacker, alliesBuffed.length);
      badgeText = `FRENESI (${alliesBuffed.length} ALIADOS)`;
      badgeColor = '#f59e0b';
      logSummary = `Grito estridente aplicou Bênção (+${blessVal} FOR/DEX/INT por ${blessTurns}t) em ${alliesBuffed.length} Besouro(s) aliado(s).`;
    } else if (skill.agiUpBonus) {
      attacker.status.agiUpTurns = skill.statusTurns ?? 2;
      attacker.status.agiUpBonus = skill.agiUpBonus;
      attacker.status.slowedTurns = 0;
      if (!attacker.freeMoveAvailable) {
        attacker.moveTilesLeft += skill.agiUpBonus;
      }
      recordBuffSummary(stats, attacker, 1);
      badgeText = `+${skill.agiUpBonus} MOV / +${skill.agiUpBonus} ESQ`;
      badgeColor = '#38bdf8';
      logSummary = `${skill.paCost} PA: +${skill.agiUpBonus} Movimento e +${skill.agiUpBonus} ESQ por ${attacker.status.agiUpTurns} rodadas.`;
    } else if (skill.grantsFullMove) {
      const sprintDist = getEffectiveSpeed(attacker);
      attacker.moveTilesLeft = sprintDist;
      attacker.usedSprintThisTurn = true;
      badgeText = `CORRER (+${sprintDist} MOV)`;
      badgeColor = '#38bdf8';
      logSummary = attacker.isMonster
        ? `1 PA: Recuperou 1 caminhada completa de até ${sprintDist} caselas (bloqueia Ataque Básico neste turno).`
        : `1 PA: Recuperou 1 caminhada completa de até ${sprintDist} caselas neste turno.`;
    } else if (skill.selfAndAdjRdBonus) {
      attacker.status.unyieldingTurns = 1;
      recordBuffSummary(stats, attacker, 1);
      badgeText = `POSTURA +${skill.selfAndAdjRdBonus} RD`;
      badgeColor = '#f59e0b';
      logSummary = `+${skill.selfAndAdjRdBonus} RD Física para si e aliados adjacentes.`;
    } else if (skill.grantsMoveTiles) {
      attacker.moveTilesLeft += skill.grantsMoveTiles;
      attacker.status.dodgingTurns = 1;
      attacker.status.dodgeFleeAmount = skill.selfFleeBonus ?? 3;
      recordBuffSummary(stats, attacker, 1);
      badgeText = `RECUO +${skill.grantsMoveTiles} MOV`;
      logSummary = `+${skill.grantsMoveTiles} caselas livres e +${attacker.status.dodgeFleeAmount} ESQ.`;
    } else if (skill.requiresEnemyDistGt3ForCamo) {
      const minEnemyDist = units
        .filter((u) => u.alive && u.team !== attacker.team)
        .reduce((min, e) => Math.min(min, gridDistance(attacker, e)), Infinity);
      const hasCamo = minEnemyDist > 3;
      attacker.status.dodgingTurns = 1;
      attacker.status.dodgeFleeAmount = hasCamo ? (skill.selfFleeBonus ?? 4) : 2;
      if (hasCamo) attacker.status.camouflagedTurns = 1;
      recordBuffSummary(stats, attacker, 1);
      badgeText = hasCamo ? 'CAMUFLAGEM +4 ESQ' : 'ESQUIVA +2 ESQ';
      badgeColor = hasCamo ? '#a855f7' : '#38bdf8';
      logSummary = hasCamo ? '+4 ESQ + Camuflagem.' : '+2 ESQ sem Camuflagem.';
    } else {
      attacker.status.dodgingTurns = 1;
      attacker.status.dodgeFleeAmount = skill.selfFleeBonus ?? 4;
      badgeText = `ESQUIVA +${attacker.status.dodgeFleeAmount} ESQ`;
      logSummary = `+${attacker.status.dodgeFleeAmount} ESQ até o próximo turno.`;
    }

    visuals.push({
      id: nextId('vfx'),
      type: 'buff_ring',
      to: { x: attacker.x, z: attacker.z },
      color: badgeColor,
      style: 'buff',
    });
    visuals.push({
      id: nextId('vfx'),
      type: 'floating_text',
      to: { x: attacker.x, z: attacker.z },
      color: badgeColor,
      text: badgeText,
    });
    logs.push({
      id: nextId('log'),
      timestamp: formatTimeNow(),
      round: prevState.round,
      actorId: attacker.id,
      actorName: attacker.name,
      actorTeam: attacker.team,
      actorClass: attacker.unitClass,
      category: 'status',
      title: logTitle,
      summary: logSummary,
    });
    return finalizeState(prevState, grid, units, logs, stats, visuals, sounds, dicePopups);
  }

  // 1b. Sacred Barrier Tile (Escudo Sagrado / Angelus)
  if (skill.targetType === 'tile_barrier') {
    sounds.push('magic');
    const barrierTiles = preview.aoeTiles ?? [{ x: tx, z: tz }];
    const turns = skill.placesSacredBarrierTurns ?? 1;
    for (const c of barrierTiles) {
      grid[c.z][c.x].sacredBarrierTurns = Math.max(grid[c.z][c.x].sacredBarrierTurns ?? 0, turns);
      grid[c.z][c.x].sacredBarrierTeam = attacker.team;
      visuals.push({
        id: nextId('vfx'),
        type: 'buff_ring',
        to: c,
        color: '#fde047',
        style: 'buff',
      });
    }
    const protectedAllies = units.filter(
      (u) =>
        u.alive &&
        u.team === attacker.team &&
        barrierTiles.some((c) => c.x === u.x && c.z === u.z),
    ).length;
    recordBuffSummary(stats, attacker, Math.max(1, protectedAllies));
    visuals.push({
      id: nextId('vfx'),
      type: 'floating_text',
      to: { x: tx, z: tz },
      color: '#fde047',
      text: `ESCUDO SAGRADO (${turns}t)`,
    });
    logs.push({
      id: nextId('log'),
      timestamp: formatTimeNow(),
      round: prevState.round,
      actorId: attacker.id,
      actorName: attacker.name,
      actorTeam: attacker.team,
      actorClass: attacker.unitClass,
      category: 'status',
      title: `${attacker.name} ergueu Escudo Sagrado`,
      summary: `Barreira luminosa em ${barrierTiles.length} casela(s) por ${turns}t bloqueando 100% dos ataques à distância.`,
    });
    return finalizeState(prevState, grid, units, logs, stats, visuals, sounds, dicePopups);
  }

  // 1c. Dash Tile (Recuar & Corrida & Salto & Teleporte)
  if (skill.targetType === 'dash_tile') {
    if (skill.isTeleportTile) {
      const prevX = attacker.x;
      const prevZ = attacker.z;
      attacker.x = tx;
      attacker.z = tz;
      attacker.hasMovedThisTurn = true;
      sounds.push('dash_teleport');
      visuals.push({
        id: nextId('vfx'),
        type: 'buff_ring',
        to: { x: prevX, z: prevZ },
        color: '#d946ef',
        style: 'buff',
      });
      visuals.push({
        id: nextId('vfx'),
        type: 'buff_ring',
        to: { x: tx, z: tz },
        color: '#f472b6',
        style: 'buff',
      });
      visuals.push({
        id: nextId('vfx'),
        type: 'floating_text',
        to: { x: tx, z: tz },
        color: '#f0abfc',
        text: 'TELEPORTE!',
        subtext: skill.name,
      });
      logs.push({
        id: nextId('log'),
        timestamp: formatTimeNow(),
        round: prevState.round,
        actorId: attacker.id,
        actorName: attacker.name,
        actorTeam: attacker.team,
        actorClass: attacker.unitClass,
        category: 'move',
        title: `${attacker.name} usou ${skill.name}`,
        summary: `Teleportou-se instantaneamente de (${prevX},${prevZ}) para (${tx},${tz}).`,
        synergiesTriggered: ['Teleporte Espectral'],
      });
      return finalizeState(prevState, grid, units, logs, stats, visuals, sounds, dicePopups);
    }
    const line = preview.aoeTiles ?? [{ x: tx, z: tz }];
    const startDashCoord: GridCoord = { x: attacker.x, z: attacker.z };
    const destOccupant = isTileOccupiedByUnit(tx, tz, units, attacker.id);
    if (skill.isDashCollision && destOccupant && destOccupant.team !== attacker.team) {
      const travelPath = line.length >= 2 ? line.slice(0, line.length - 1) : [];
      if (travelPath.length > 0) {
        const reactRes = triggerPreparedReactionsAlongPath(
          { grid, units, mapSize: prevState.mapSize, weather: prevState.weather, round: prevState.round, logs, visuals, sounds, dicePopups, stats },
          attacker,
          startDashCoord,
          travelPath,
        );
        if (reactRes.stoppedByKill || !attacker.alive) {
          const fin = finalizeState(prevState, grid, units, logs, stats, visuals, sounds, dicePopups);
          return {
            ...fin,
            movePath: reactRes.executedPath,
            movedUnitId: attacker.id,
          };
        }
      }
      const stopCoord = line.length >= 2 ? line[line.length - 2] : startDashCoord;
      attacker.x = stopCoord.x;
      attacker.z = stopCoord.z;
      attacker.facing = Math.atan2(destOccupant.x - attacker.x, destOccupant.z - attacker.z);
      sounds.push('shield_bash');
      visuals.push({
        id: nextId('vfx'),
        type: 'slash',
        from: { x: attacker.x, z: attacker.z },
        to: { x: destOccupant.x, z: destOccupant.z },
        attackerUnitId: attacker.id,
        targetUnitId: destOccupant.id,
        color: '#38bdf8',
        style: 'melee',
      });
      resolveSingleTargetAttack(
        { grid, units, mapSize: prevState.mapSize, weather: prevState.weather, round: prevState.round, logs, visuals, sounds, dicePopups, stats, rng },
        attacker,
        destOccupant,
        skill,
        'none',
      );
      const dashContract = cloneContractRuntime(prevState.contractRuntime);
      return finalizeState(prevState, grid, units, logs, stats, visuals, sounds, dicePopups, dashContract, rng);
    }

    const reactRes = triggerPreparedReactionsAlongPath(
      { grid, units, mapSize: prevState.mapSize, weather: prevState.weather, round: prevState.round, logs, visuals, sounds, dicePopups, stats },
      attacker,
      startDashCoord,
      line,
    );
    const landedCoord = reactRes.executedPath[reactRes.executedPath.length - 1] ?? { x: tx, z: tz };
    attacker.x = landedCoord.x;
    attacker.z = landedCoord.z;
    sounds.push('dash_teleport');
    let fleeSuffix = '';
    if (attacker.alive && skill.selfFleeBonus && skill.selfFleeBonus > 0) {
      const fleeTurns = skill.statusTurns ?? 2;
      attacker.status.dodgingTurns = Math.max(attacker.status.dodgingTurns, fleeTurns);
      attacker.status.dodgeFleeAmount = Math.max(attacker.status.dodgeFleeAmount, skill.selfFleeBonus);
      recordBuffSummary(stats, attacker, 1);
      fleeSuffix = ` (+${skill.selfFleeBonus} ESQ por ${fleeTurns}t)`;
    }
    if (attacker.alive) {
      visuals.push({
        id: nextId('vfx'),
        type: 'floating_text',
        to: { x: landedCoord.x, z: landedCoord.z },
        color: '#38bdf8',
        text: skill.isBackwardLeap
          ? `RECUAR!${skill.selfFleeBonus ? ` +${skill.selfFleeBonus} ESQ` : ''}`
          : 'CORRIDA!',
        subtext: skill.selfFleeBonus ? `${skill.statusTurns ?? 2}t` : undefined,
      });
    }
    logs.push({
      id: nextId('log'),
      timestamp: formatTimeNow(),
      round: prevState.round,
      actorId: attacker.id,
      actorName: attacker.name,
      actorTeam: attacker.team,
      actorClass: attacker.unitClass,
      category: 'move',
      title: `${attacker.name} usou ${skill.name}`,
      summary: reactRes.stoppedByKill
        ? `Deslocou-se até (${landedCoord.x},${landedCoord.z}) e foi abatido por uma Reação!`
        : `Deslocou-se em linha reta até (${landedCoord.x},${landedCoord.z})${fleeSuffix}.`,
    });
    const dashContract = cloneContractRuntime(prevState.contractRuntime);
    const fin = finalizeState(prevState, grid, units, logs, stats, visuals, sounds, dicePopups, dashContract);
    return {
      ...fin,
      movePath: reactRes.executedPath,
      movedUnitId: attacker.id,
    };
  }

  // 2. Ground Stone Pillars
  if (skill.targetType === 'ground_pillars') {
    const coords = getGroundPillarCoords(
      attacker.x,
      attacker.z,
      tx,
      tz,
      skill.createsPillarsCount ?? 3,
      grid,
      units,
      prevState.mapSize,
    );
    sounds.push('magic');
    for (const c of coords) {
      grid[c.z][c.x].tempPillarTurns = 2;
      visuals.push({ id: nextId('vfx'), type: 'buff_ring', to: c, color: '#a3e635', style: 'buff' });
    }
    if (coords.length > 0) recordDebuffSummary(stats, attacker, 1);
    visuals.push({ id: nextId('vfx'), type: 'floating_text', to: { x: tx, z: tz }, color: '#a3e635', text: `PRISÃO TERRESTRE (${coords.length})` });
    logs.push({
      id: nextId('log'),
      timestamp: formatTimeNow(),
      round: prevState.round,
      actorId: attacker.id,
      actorName: attacker.name,
      actorTeam: attacker.team,
      actorClass: attacker.unitClass,
      category: 'synergy',
      title: `${attacker.name} ergueu Prisão Terrestre`,
      summary: `Ergueu ${coords.length} pilar(es) de pedra bloqueando passagem e LoS por 2 rodadas.`,
      synergiesTriggered: ['Prisão Terrestre'],
    });
    return finalizeState(prevState, grid, units, logs, stats, visuals, sounds, dicePopups);
  }

  // 3. Area 3x3 Ally Sanctuary
  if (skill.targetType === 'area_3x3_ally') {
    const { width: exW, height: exH } = getGridDimensions(grid);
    const aoeTiles = getAoe3x3CoordsAt(tx, tz, exW, true, exH);
    const alliesHit = units.filter(
      (u) =>
        u.alive &&
        u.team === attacker.team &&
        aoeTiles.some((c) => unitOccupiesTile(u, c.x, c.z)),
    );
    const effInt = getEffectiveAttr(attacker, 'INT');
    const healBase =
      Math.round(
        computeCanonicalHealSkillAmount(
          (skill.healBase ?? 30) * (1 + (attacker.healBonusPct ?? 0)),
          effInt,
        ),
      ) + (attacker.setFlatHealBonus ?? 0);
    let totalHealed = 0;
    sounds.push('heal');
    for (const ally of alliesHit) {
      const before = ally.hp;
      const effAllyHeal = applyRotHealingModifier(ally, healBase);
      const hadRot = (ally.status.rotTurns ?? 0) > 0;
      ally.hp = Math.min(ally.maxHp, ally.hp + effAllyHeal);
      const actual = ally.hp - before;
      totalHealed += actual;
      recordHealSummary(stats, attacker, ally, actual);
      const cleaned = cleanseNegativeStatuses(ally, 1);
      if (cleaned.length > 0) recordBuffSummary(stats, attacker, 1);
      visuals.push({ id: nextId('vfx'), type: 'heal_ring', to: { x: ally.x, z: ally.z }, color: '#fde047', style: 'heal' });
      visuals.push({
        id: nextId('vfx'),
        type: 'floating_text',
        to: { x: ally.x, z: ally.z },
        color: '#fde047',
        text: `+${actual} PV`,
        subtext: hadRot ? 'Santuário (Podre -50%)' : 'Santuário',
      });
    }
    if (totalHealed > 0) attacker.hasHealedInCombat = true;
    if (attacker.team === 'blue') stats.blueHealingDone += totalHealed;
    else stats.redHealingDone += totalHealed;
    logs.push({
      id: nextId('log'),
      timestamp: formatTimeNow(),
      round: prevState.round,
      actorId: attacker.id,
      actorName: attacker.name,
      actorTeam: attacker.team,
      actorClass: attacker.unitClass,
      category: 'heal',
      title: `${attacker.name} conjurou ${skill.name}`,
      summary: `Restaurou ${totalHealed} PV em ${alliesHit.length} aliado(s) e purificou status.`,
      healAmount: totalHealed,
    });
    return finalizeState(prevState, grid, units, logs, stats, visuals, sounds, dicePopups);
  }

  // 4. Ally / Self-or-Ally / Enemy-or-Ally (Ajudar, Curar, Bênção, Aumentar Agilidade, Medicar, Desintoxicar)
  if (
    skill.targetType === 'ally' ||
    skill.targetType === 'self_or_ally' ||
    skill.targetType === 'enemy_or_ally'
  ) {
    const targetUnit = isTileOccupiedByUnit(tx, tz, units);
    if (!targetUnit) return { state: prevState, visuals, sounds, dicePopups };

    if (targetUnit.team !== attacker.team) {
      if (skill.blessingUndeadDcPenalty) {
        targetUnit.status.blessingDebuffTurns = skill.statusTurns ?? 2;
        targetUnit.status.blessingDebuffDc = skill.blessingUndeadDcPenalty;
        targetUnit.status.blessingDebuffRd = skill.blessingUndeadRdPenalty ?? 2;
        recordDebuffSummary(stats, attacker, 1);
        sounds.push('magic');
        visuals.push({ id: nextId('vfx'), type: 'buff_ring', to: { x: targetUnit.x, z: targetUnit.z }, color: '#fde047', style: 'buff' });
        visuals.push({
          id: nextId('vfx'),
          type: 'floating_text',
          to: { x: targetUnit.x, z: targetUnit.z },
          color: '#fde047',
          text: `-${skill.blessingUndeadDcPenalty} DC / -${targetUnit.status.blessingDebuffRd} RD`,
          subtext: 'Bênção vs Sombrio',
        });
        logs.push({
          id: nextId('log'),
          timestamp: formatTimeNow(),
          round: prevState.round,
          actorId: attacker.id,
          actorName: attacker.name,
          actorTeam: attacker.team,
          actorClass: attacker.unitClass,
          category: 'status',
          title: `${attacker.name} enfraqueceu ${targetUnit.name} com Bênção`,
          summary: `-${skill.blessingUndeadDcPenalty} DC e -${targetUnit.status.blessingDebuffRd} RD por ${targetUnit.status.blessingDebuffTurns} turnos.`,
        });
        return finalizeState(prevState, grid, units, logs, stats, visuals, sounds, dicePopups);
      }

      // Curar vs Undead / Shadow -> Holy magic damage! (counts as the turn's damaging action)
      attacker.usedBasicAttackThisTurn = true;
      const offenseSkill: SkillDefinition = {
        ...skill,
        damageKind: 'magic',
        element: 'Sagrado',
        powerStatOverride: 'INT',
        powerStatMultiplier: skill.healIntScale ?? 2,
        bonusFlatDamage: skill.healBase ?? 15,
        ignoresHalfCover: true,
      };
      sounds.push('magic');
      visuals.push({
        id: nextId('vfx'),
        type: 'projectile',
        from: { x: attacker.x, z: attacker.z },
        to: { x: targetUnit.x, z: targetUnit.z },
        attackerUnitId: attacker.id,
        targetUnitId: targetUnit.id,
        color: '#fde047',
        style: 'radiant',
      });
      resolveSingleTargetAttack(
        { grid, units, mapSize: prevState.mapSize, weather: prevState.weather, round: prevState.round, logs, visuals, sounds, dicePopups, stats, rng },
        attacker,
        targetUnit,
        offenseSkill,
        'none',
      );
      return finalizeState(prevState, grid, units, logs, stats, visuals, sounds, dicePopups, undefined, rng);
    }

    if (skill.isAssistManeuver) {
      const mode = options?.assistMode ?? 'flee';
      sounds.push('buff');
      if (mode === 'flee') {
        targetUnit.status.assistedFleeTurns = 1;
        targetUnit.status.assistedFleeBonus = 2;
      } else {
        targetUnit.status.assistedDcBonus = 2;
      }
      recordBuffSummary(stats, attacker, 1);
      const txt = mode === 'flee' ? '+2 ESQ (COBERTURA)' : '+2 DC PRÓX. ATAQUE';
      visuals.push({ id: nextId('vfx'), type: 'buff_ring', to: { x: targetUnit.x, z: targetUnit.z }, color: '#38bdf8', style: 'buff' });
      visuals.push({ id: nextId('vfx'), type: 'floating_text', to: { x: targetUnit.x, z: targetUnit.z }, color: '#38bdf8', text: txt, subtext: 'Ajudar' });
      logs.push({
        id: nextId('log'),
        timestamp: formatTimeNow(),
        round: prevState.round,
        actorId: attacker.id,
        actorName: attacker.name,
        actorTeam: attacker.team,
        actorClass: attacker.unitClass,
        category: 'status',
        title: `${attacker.name} deu cobertura a ${targetUnit.name}`,
        summary: mode === 'flee' ? 'Concedeu +2 ESQ até o próximo turno do aliado.' : 'Concedeu +2 DC no próximo ataque do aliado.',
      });
      return finalizeState(prevState, grid, units, logs, stats, visuals, sounds, dicePopups);
    }

    if (skill.cleanseNegativeCount) {
      const removed = cleanseNegativeStatuses(targetUnit, skill.cleanseNegativeCount);
      if (removed.length > 0) {
        recordBuffSummary(stats, attacker, removed.length);
      }
      let healed = 0;
      if (skill.healBase && skill.healBase > 0) {
        const before = targetUnit.hp;
        const scaledCleanseHeal = Math.round(
          computeCanonicalHealSkillAmount(skill.healBase, getEffectiveAttr(attacker, 'INT')),
        );
        const effCleanseHeal = applyRotHealingModifier(targetUnit, scaledCleanseHeal);
        targetUnit.hp = Math.min(targetUnit.maxHp, targetUnit.hp + effCleanseHeal);
        healed = targetUnit.hp - before;
        if (healed > 0) {
          if (attacker.team === 'blue') stats.blueHealingDone += healed;
          else stats.redHealingDone += healed;
          recordHealSummary(stats, attacker, targetUnit, healed);
        }
      }
      sounds.push(healed > 0 ? 'heal' : 'buff');
      visuals.push({ id: nextId('vfx'), type: 'heal_ring', to: { x: targetUnit.x, z: targetUnit.z }, color: '#34d399', style: 'heal' });
      visuals.push({
        id: nextId('vfx'),
        type: 'floating_text',
        to: { x: targetUnit.x, z: targetUnit.z },
        color: '#34d399',
        text: healed > 0 ? `PURIFICADO +${healed} PV` : 'PURIFICADO!',
        subtext: removed.length > 0 ? removed.join(', ') : skill.name,
      });
      logs.push({
        id: nextId('log'),
        timestamp: formatTimeNow(),
        round: prevState.round,
        actorId: attacker.id,
        actorName: attacker.name,
        actorTeam: attacker.team,
        actorClass: attacker.unitClass,
        category: 'status',
        title: `${attacker.name} usou ${skill.name} em ${targetUnit.name}`,
        summary: `${removed.length > 0 ? `Removeu: ${removed.join(', ')}.` : 'Nenhum status negativo ativo.'}${healed > 0 ? ` +${healed} PV.` : ''}`,
      });
      return finalizeState(prevState, grid, units, logs, stats, visuals, sounds, dicePopups);
    }

    if (skill.blessingStatBonus) {
      const totalBlessBonus = skill.blessingStatBonus + (attacker.setBlessingStatBonus ?? 0);
      targetUnit.status.blessingTurns = skill.statusTurns ?? 2;
      targetUnit.status.blessingBonus = totalBlessBonus;
      recordBuffSummary(stats, attacker, 1);
      sounds.push('buff');
      visuals.push({ id: nextId('vfx'), type: 'buff_ring', to: { x: targetUnit.x, z: targetUnit.z }, color: '#fde047', style: 'buff' });
      visuals.push({ id: nextId('vfx'), type: 'floating_text', to: { x: targetUnit.x, z: targetUnit.z }, color: '#fde047', text: `BÊNÇÃO +${totalBlessBonus} FOR/DEX/INT` });
      logs.push({
        id: nextId('log'),
        timestamp: formatTimeNow(),
        round: prevState.round,
        actorId: attacker.id,
        actorName: attacker.name,
        actorTeam: attacker.team,
        actorClass: attacker.unitClass,
        category: 'status',
        title: `${attacker.name} lançou Bênção em ${targetUnit.name}`,
        summary: `+${totalBlessBonus} FOR, DEX e INT por ${targetUnit.status.blessingTurns} turnos.`,
      });
      return finalizeState(prevState, grid, units, logs, stats, visuals, sounds, dicePopups);
    }

    if (skill.agiUpBonus) {
      targetUnit.status.agiUpTurns = skill.statusTurns ?? 2;
      targetUnit.status.agiUpBonus = skill.agiUpBonus;
      targetUnit.status.slowedTurns = 0;
      recordBuffSummary(stats, attacker, 1);
      sounds.push('buff');
      visuals.push({ id: nextId('vfx'), type: 'buff_ring', to: { x: targetUnit.x, z: targetUnit.z }, color: '#38bdf8', style: 'buff' });
      visuals.push({ id: nextId('vfx'), type: 'floating_text', to: { x: targetUnit.x, z: targetUnit.z }, color: '#38bdf8', text: `+${skill.agiUpBonus} MOV / +${skill.agiUpBonus} ESQ` });
      logs.push({
        id: nextId('log'),
        timestamp: formatTimeNow(),
        round: prevState.round,
        actorId: attacker.id,
        actorName: attacker.name,
        actorTeam: attacker.team,
        actorClass: attacker.unitClass,
        category: 'status',
        title: `${attacker.name} acelerou ${targetUnit.name}`,
        summary: `Aumentar Agilidade: +${skill.agiUpBonus} Movimento, +${skill.agiUpBonus} ESQ por ${targetUnit.status.agiUpTurns}t e curou Lentidão.`,
      });
      return finalizeState(prevState, grid, units, logs, stats, visuals, sounds, dicePopups);
    }

    if (skill.healBase) {
      const hasFixedRange = skill.healMin !== undefined && skill.healMax !== undefined;
      const baseRawHeal = hasFixedRange
        ? skill.healMin! + Math.floor(Math.random() * (skill.healMax! - skill.healMin! + 1))
        : skill.healBase;
      const effInt = getEffectiveAttr(attacker, 'INT');
      const baseTotalHeal =
        Math.round(
          computeCanonicalHealSkillAmount(baseRawHeal * (1 + (attacker.healBonusPct ?? 0)), effInt),
        ) + (attacker.setFlatHealBonus ?? 0);
      const hadRot = (targetUnit.status.rotTurns ?? 0) > 0;
      const totalHeal = applyRotHealingModifier(targetUnit, baseTotalHeal);
      const hpBefore = targetUnit.hp;
      targetUnit.hp = Math.min(targetUnit.maxHp, targetUnit.hp + totalHeal);
      const actualHealed = targetUnit.hp - hpBefore;
      if (attacker.team === 'blue') stats.blueHealingDone += actualHealed;
      else stats.redHealingDone += actualHealed;
      recordHealSummary(stats, attacker, targetUnit, actualHealed);

      if (actualHealed > 0) attacker.hasHealedInCombat = true;
      sounds.push('heal');
      visuals.push({ id: nextId('vfx'), type: 'heal_ring', to: { x: targetUnit.x, z: targetUnit.z }, color: '#10b981', style: 'heal' });
      visuals.push({
        id: nextId('vfx'),
        type: 'floating_text',
        to: { x: targetUnit.x, z: targetUnit.z },
        color: '#34d399',
        text: `+${actualHealed} PV`,
        subtext: hadRot ? `${skill.name} (Podre -50%)` : skill.name,
      });
      logs.push({
        id: nextId('log'),
        timestamp: formatTimeNow(),
        round: prevState.round,
        actorId: attacker.id,
        actorName: attacker.name,
        actorTeam: attacker.team,
        actorClass: attacker.unitClass,
        category: 'heal',
        title: `${attacker.name} curou ${targetUnit.name}`,
        summary: `${skill.name}: +${actualHealed} PV (${hpBefore} → ${targetUnit.hp})${hadRot ? ' [Reduzido em 50% por Podre]' : ''}.`,
        healAmount: actualHealed,
        hpBefore,
        hpAfter: targetUnit.hp,
        maxHp: targetUnit.maxHp,
      });
      return finalizeState(prevState, grid, units, logs, stats, visuals, sounds, dicePopups);
    }

    // Legacy monster blessing
    const blessedRdVal = skill.selfMagicRdBonus ?? 4;
    targetUnit.status.blessedTurns = skill.statusTurns ?? 2;
    targetUnit.status.blessedMagicRd = blessedRdVal;
    recordBuffSummary(stats, attacker, 1);
    sounds.push('buff');
    visuals.push({ id: nextId('vfx'), type: 'buff_ring', to: { x: targetUnit.x, z: targetUnit.z }, color: '#fde047', style: 'buff' });
    visuals.push({ id: nextId('vfx'), type: 'floating_text', to: { x: targetUnit.x, z: targetUnit.z }, color: '#fde047', text: `BÊNÇÃO +${blessedRdVal} RD MÁG` });
    logs.push({
      id: nextId('log'),
      timestamp: formatTimeNow(),
      round: prevState.round,
      actorId: attacker.id,
      actorName: attacker.name,
      actorTeam: attacker.team,
      actorClass: attacker.unitClass,
      category: 'status',
      title: `${attacker.name} abençoou ${targetUnit.name}`,
      summary: `+${blessedRdVal} RD Mágica e +2 ESQ por ${targetUnit.status.blessedTurns} turnos.`,
    });
    return finalizeState(prevState, grid, units, logs, stats, visuals, sounds, dicePopups);
  }

  // 5. Area 3x3 centered on caster (Impacto Explosivo, Cavalo-de-Pau, Chute do Tornado, Desperado, Golems)
  if (skill.targetType === 'area_3x3_self') {
    const elem = getEffectiveSkillElement(attacker, skill, options?.chosenElement);
    const ringColor = elem === 'Fogo' ? '#f97316' : elem === 'Água' ? '#38bdf8' : '#d97706';
    sounds.push(
      elem === 'Água'
        ? 'skill_water_ice'
        : skill.damageKind === 'magic'
          ? getElementalMagicSoundEvent(elem)
          : 'explosion',
    );
    visuals.push({ id: nextId('vfx'), type: 'buff_ring', to: { x: attacker.x, z: attacker.z }, color: ringColor, style: 'buff' });

    const { width: exW, height: exH } = getGridDimensions(grid);
    const aoeTiles = getSurroundingRingCoordsForUnit(attacker, exW, exH, false);
    if (skill.revealsHiddenRadius && skill.revealsHiddenRadius > 0) {
      let revealedCount = 0;
      for (const u of units) {
        if (
          u.alive &&
          u.team !== attacker.team &&
          u.status.hiddenTurns > 0 &&
          gridDistance(attacker, u) <= skill.revealsHiddenRadius
        ) {
          u.status.hiddenTurns = 0;
          u.status.stealthAmbushTurns = 0;
          u.status.stealthAmbushDcBonus = 0;
          u.status.stealthAmbushDmgPct = 0;
          revealedCount += 1;
          visuals.push({
            id: nextId('vfx'),
            type: 'floating_text',
            to: { x: u.x, z: u.z },
            color: '#fbbf24',
            text: 'REVELADO!',
            subtext: skill.name,
          });
        }
      }
      if (revealedCount > 0) {
        recordDebuffSummary(stats, attacker, revealedCount);
      }
    }
    const hitUnits = units.filter(
      (u) =>
        u.alive &&
        u.team !== attacker.team &&
        !isUnitUntargetable(u) &&
        u.status.hiddenTurns === 0 &&
        aoeTiles.some((c) => unitOccupiesTile(u, c.x, c.z)),
    );
    // Non-damaging control 3x3 aura (e.g. Esporo: Esporos Soníferos — rolls Level vs VIG)
    if (!skill.damageKind && skill.stunChancePct) {
      const stunnedNames: string[] = [];
      for (const u of hitUnits) {
        const resistBonus = !u.isMonster
          ? (AMULETS[u.loadout.amulet]?.stunKnockdownResistBonus ?? 0)
          : 0;
        const immune = u.status.fortressTurns > 0 || u.status.vigorTurns > 0;
        if (immune) {
          visuals.push({
            id: nextId('vfx'),
            type: 'floating_text',
            to: { x: u.x, z: u.z },
            color: '#94a3b8',
            text: 'IMUNE!',
            subtext: skill.name,
          });
        } else if (
          rollStatusApplicationSave(
            attacker,
            u,
            'Atordoado',
            skill.name,
            { round: prevState.round, logs, visuals, dicePopups },
            { chanceHintPct: skill.stunChancePct, extraResistBonus: resistBonus },
          )
        ) {
          u.status.stunnedTurns = Math.max(u.status.stunnedTurns, skill.statusTurns ?? 1);
          stunnedNames.push(u.name);
          visuals.push({
            id: nextId('vfx'),
            type: 'floating_text',
            to: { x: u.x, z: u.z },
            color: '#a855f7',
            text: 'ATORDOADO!',
            subtext: skill.name,
          });
        }
      }
      if (stunnedNames.length > 0) {
        recordDebuffSummary(stats, attacker, stunnedNames.length);
      }
      logs.push({
        id: nextId('log'),
        timestamp: formatTimeNow(),
        round: prevState.round,
        actorId: attacker.id,
        actorName: attacker.name,
        actorTeam: attacker.team,
        actorClass: attacker.unitClass,
        category: 'status',
        title: `${attacker.name} liberou ${skill.name}`,
        summary:
          stunnedNames.length > 0
            ? `Nuvem 3×3 (${skill.stunChancePct}%) atordoou: ${stunnedNames.join(', ')}.`
            : `Nuvem 3×3 (${skill.stunChancePct}%) atingiu ${hitUnits.length} alvo(s), mas todos resistiram.`,
        synergiesTriggered: stunnedNames.length > 0 ? ['Esporos Soníferos'] : [],
      });
      return finalizeState(prevState, grid, units, logs, stats, visuals, sounds, dicePopups);
    }

    const hits = skill.multiHitCount ?? 1;
    for (const u of hitUnits) {
      for (let h = 0; h < hits; h++) {
        if (!u.alive || !attacker.alive) break;
        resolveSingleTargetAttack(
          { grid, units, mapSize: prevState.mapSize, weather: prevState.weather, round: prevState.round, logs, visuals, sounds, dicePopups, stats, rng },
          attacker,
          u,
          skill,
          'none',
          hits > 1 ? ` (${h + 1}/${hits})` : '',
          options?.chosenElement,
          false,
          h * 260,
        );
      }
    }
    for (const c of aoeTiles) {
      const t = grid[c.z][c.x];
      if (t.obstacle === 'explosive_barrel' && !t.destroyed) {
        triggerBarrelExplosion(c.x, c.z, attacker, grid, units, prevState.mapSize, prevState.round, logs, visuals, sounds, dicePopups, stats);
      }
    }
    if (skill.imbueElementTurns && attacker.alive) {
      attacker.status.tempImbueElement = skill.element ?? 'Fogo';
      attacker.status.tempImbueTurns = skill.imbueElementTurns;
      attacker.status.tempImbueBonusDmg = skill.imbueBonusDamage ?? 0;
    }
    if (skill.selfDestructHpPct !== undefined && attacker.alive) {
      const hpBeforeSd = attacker.hp;
      attacker.hp = 0;
      attacker.alive = false;
      if (attacker.team === 'blue') stats.blueDeaths = (stats.blueDeaths ?? 0) + 1;
      sounds.push('explosion');
      visuals.push({
        id: nextId('vfx'),
        type: 'explosion',
        to: { x: attacker.x, z: attacker.z },
        color: '#f97316',
        style: 'fire',
      });
      visuals.push({
        id: nextId('vfx'),
        type: 'floating_text',
        to: { x: attacker.x, z: attacker.z },
        color: '#fb923c',
        text: 'AUTODESTRUIÇÃO!',
        subtext: 'Derrotado na explosão',
      });
      logs.push({
        id: nextId('log'),
        timestamp: formatTimeNow(),
        round: prevState.round,
        actorId: attacker.id,
        actorName: attacker.name,
        actorTeam: attacker.team,
        actorClass: attacker.unitClass,
        category: 'damage',
        title: `${attacker.name} detonou em ${skill.name}!`,
        summary: `Explodiu em área 3×3 atingindo ${hitUnits.length} alvo(s) e foi derrotado (${hpBeforeSd} → 0 PV).`,
        hpBefore: hpBeforeSd,
        hpAfter: 0,
        maxHp: attacker.maxHp,
        synergiesTriggered: ['Autodestruição'],
      });
    }
    markReloadIfNeeded();
    return finalizeState(prevState, grid, units, logs, stats, visuals, sounds, dicePopups, undefined, rng);
  }

  // 6. Area 2x2 or Area 3x3 AoE Spells / Chuva de Flechas / Bola de Fogo / Tempestade de Raios
  if (skill.targetType === 'area_2x2' || skill.targetType === 'area_3x3') {
    const elem = getEffectiveSkillElement(attacker, skill, options?.chosenElement);
    const vfxColor = elem === 'Sombrio' ? '#a855f7' : elem === 'Vento' ? '#34d399' : '#f97316';
    if (skill.damageKind === 'magic') {
      sounds.push(getElementalMagicSoundEvent(elem));
      visuals.push({ id: nextId('vfx'), type: 'projectile', from: { x: attacker.x, z: attacker.z }, to: { x: tx, z: tz }, attackerUnitId: attacker.id, color: vfxColor, style: 'radiant' });
    } else if (skill.range > 1) {
      const proj = getPhysicalRangedProjectileInfo(attacker, skill);
      sounds.push(proj.launchSound);
      visuals.push({ id: nextId('vfx'), type: 'projectile', from: { x: attacker.x, z: attacker.z }, to: { x: tx, z: tz }, attackerUnitId: attacker.id, color: proj.color, style: proj.style });
    } else {
      sounds.push('explosion');
    }

    const { width: exW, height: exH } = getGridDimensions(grid);
    const aoeTiles =
      skill.targetType === 'area_3x3'
        ? getAoe3x3CoordsAt(tx, tz, exW, true, exH)
        : getAoe2x2Coords(tx, tz, exW, exH);
    const aoeOrigin = getClosestFootprintTile(attacker, { x: tx, z: tz });
    const los = evaluateLineOfSightAndCover(grid, prevState.mapSize, units, aoeOrigin.x, aoeOrigin.z, tx, tz);

    if (elem === 'Fogo') {
      sounds.push('explosion');
      visuals.push({ id: nextId('vfx'), type: 'explosion', to: { x: tx, z: tz }, color: '#f97316', style: 'fire' });
    } else {
      visuals.push({ id: nextId('vfx'), type: 'buff_ring', to: { x: tx, z: tz }, color: vfxColor, style: 'buff' });
    }

    const hitUnits = units.filter(
      (u) =>
        u.alive &&
        u.team !== attacker.team &&
        !isUnitUntargetable(u) &&
        u.status.hiddenTurns === 0 &&
        aoeTiles.some((c) => unitOccupiesTile(u, c.x, c.z)),
    );
    for (const u of hitUnits) {
      resolveSingleTargetAttack(
        { grid, units, mapSize: prevState.mapSize, weather: prevState.weather, round: prevState.round, logs, visuals, sounds, dicePopups, stats, rng },
        attacker,
        u,
        skill,
        los.cover,
        '',
        options?.chosenElement,
      );
    }

    for (const c of aoeTiles) {
      const t = grid[c.z][c.x];
      if (elem === 'Fogo') t.scorchMark = true;
      if (skill.leavesFireHazard) {
        t.fireTurns = Math.max(t.fireTurns ?? 0, skill.leavesFireHazardTurns ?? 1);
      }
      if (t.obstacle === 'explosive_barrel' && !t.destroyed) {
        triggerBarrelExplosion(c.x, c.z, attacker, grid, units, prevState.mapSize, prevState.round, logs, visuals, sounds, dicePopups, stats);
      }
    }

    if (skill.damageKind === 'magic' && attacker.status.empowered) {
      attacker.status.empowered = false;
    }
    markReloadIfNeeded();
    return finalizeState(prevState, grid, units, logs, stats, visuals, sounds, dicePopups, undefined, rng);
  }

  // 7. Line Attacks (Disparo Violento, Rajada de Balas, Onda de Choque)
  if (skill.targetType === 'line') {
    const { width: lineW, height: lineH } = getGridDimensions(grid);
    const lineOrigin = getClosestFootprintTile(attacker, { x: tx, z: tz });
    const lineCoords = getLineCoords(
      lineOrigin.x,
      lineOrigin.z,
      tx,
      tz,
      skill.lineLength ?? getEffectiveSkillRange(attacker, skill),
      lineW,
      lineH,
    );
    const elem = getEffectiveSkillElement(attacker, skill, options?.chosenElement);
    const isPhysRanged = skill.damageKind === 'physical' && getEffectiveSkillRange(attacker, skill) > 1;
    const projInfo = isPhysRanged ? getPhysicalRangedProjectileInfo(attacker, skill) : null;
    sounds.push(projInfo ? projInfo.launchSound : 'explosion');
    const lastCoord = lineCoords[lineCoords.length - 1] ?? { x: tx, z: tz };
    visuals.push({
      id: nextId('vfx'),
      type: 'projectile',
      from: { x: lineOrigin.x, z: lineOrigin.z },
      to: lastCoord,
      attackerUnitId: attacker.id,
      color: projInfo ? projInfo.color : elem === 'Vento' ? '#38bdf8' : '#d97706',
      style: projInfo ? projInfo.style : 'radiant',
    });

    const targets = units
      .filter(
        (u) =>
          u.alive &&
          u.team !== attacker.team &&
          !isUnitUntargetable(u) &&
          u.status.hiddenTurns === 0 &&
          lineCoords.some((c) => unitOccupiesTile(u, c.x, c.z)),
      )
      .sort((a, b) => unitGridDistance(attacker, a) - unitGridDistance(attacker, b))
      .slice(0, skill.pierceMaxTargets ?? 9);

    for (const u of targets) {
      resolveSingleTargetAttack(
        { grid, units, mapSize: prevState.mapSize, weather: prevState.weather, round: prevState.round, logs, visuals, sounds, dicePopups, stats, rng },
        attacker,
        u,
        skill,
        'none',
        '',
        options?.chosenElement,
      );
    }
    for (const c of lineCoords) {
      const t = grid[c.z][c.x];
      if (t.obstacle === 'explosive_barrel' && !t.destroyed) {
        triggerBarrelExplosion(c.x, c.z, attacker, grid, units, prevState.mapSize, prevState.round, logs, visuals, sounds, dicePopups, stats);
      }
    }
    markReloadIfNeeded();
    return finalizeState(prevState, grid, units, logs, stats, visuals, sounds, dicePopups, undefined, rng);
  }

  // 8. Explosive Barrel direct target
  const targetTile = grid[tz][tx];
  const targetEnemy = isTileOccupiedByUnit(tx, tz, units);

  if (!targetEnemy && targetTile.obstacle === 'explosive_barrel' && !targetTile.destroyed) {
    if (getEffectiveSkillRange(attacker, skill) > 1 && skill.damageKind === 'physical') {
      const projInfo = getPhysicalRangedProjectileInfo(attacker, skill);
      sounds.push(projInfo.launchSound);
      visuals.push({ id: nextId('vfx'), type: 'projectile', from: { x: attacker.x, z: attacker.z }, to: { x: tx, z: tz }, attackerUnitId: attacker.id, color: projInfo.color, style: projInfo.style });
    } else if (skill.damageKind === 'magic') {
      sounds.push(getElementalMagicSoundEvent(getEffectiveSkillElement(attacker, skill, options?.chosenElement)));
      visuals.push({ id: nextId('vfx'), type: 'projectile', from: { x: attacker.x, z: attacker.z }, to: { x: tx, z: tz }, color: '#c084fc', style: 'radiant' });
    } else {
      sounds.push('sword');
      visuals.push({ id: nextId('vfx'), type: 'slash', from: { x: attacker.x, z: attacker.z }, to: { x: tx, z: tz }, attackerUnitId: attacker.id, color: '#fbbf24', style: 'melee' });
    }
    logs.push({
      id: nextId('log'),
      timestamp: formatTimeNow(),
      round: prevState.round,
      actorId: attacker.id,
      actorName: attacker.name,
      actorTeam: attacker.team,
      actorClass: attacker.unitClass,
      category: 'synergy',
      title: `${attacker.name} detonou Barril Explosivo em (${tx},${tz})!`,
      summary: `${skill.name} acertou o barril provocando explosão 3×3!`,
      synergiesTriggered: ['Detonação Tática'],
    });
    stats.synergiesTriggered += 1;
    triggerBarrelExplosion(tx, tz, attacker, grid, units, prevState.mapSize, prevState.round, logs, visuals, sounds, dicePopups, stats);
    markReloadIfNeeded();
    return finalizeState(prevState, grid, units, logs, stats, visuals, sounds, dicePopups);
  }

  // 8-cover. Destructible Partial Cover direct target
  if (
    !targetEnemy &&
    skill.damageKind &&
    targetTile.obstacle !== 'explosive_barrel' &&
    !targetTile.destroyed &&
    (targetTile.obstacleHp ?? 0) > 0 &&
    providesHalfCover(targetTile.obstacle, targetTile.destroyed)
  ) {
    const coverDmg = Math.max(
      10,
      Math.round(attacker.weaponDamage + attacker.magicGearDamage + 10 + rollDie(6)),
    );
    const nextHp = Math.max(0, (targetTile.obstacleHp ?? 18) - coverDmg);
    targetTile.obstacleHp = nextHp;
    if (nextHp <= 0) {
      targetTile.destroyed = true;
    }
    if (getEffectiveSkillRange(attacker, skill) > 1) {
      sounds.push(skill.damageKind === 'magic' ? 'magic' : 'bow');
      visuals.push({
        id: nextId('vfx'),
        type: 'projectile',
        from: { x: attacker.x, z: attacker.z },
        to: { x: tx, z: tz },
        attackerUnitId: attacker.id,
        color: skill.damageKind === 'magic' ? '#c084fc' : '#f59e0b',
        style: skill.damageKind === 'magic' ? 'radiant' : 'arrow',
      });
    } else {
      sounds.push('sword');
      visuals.push({
        id: nextId('vfx'),
        type: 'slash',
        from: { x: attacker.x, z: attacker.z },
        to: { x: tx, z: tz },
        attackerUnitId: attacker.id,
        color: '#f59e0b',
        style: 'melee',
      });
    }
    visuals.push({
      id: nextId('vfx'),
      type: 'floating_text',
      to: { x: tx, z: tz },
      color: targetTile.destroyed ? '#f97316' : '#fbbf24',
      text: targetTile.destroyed ? 'COBERTURA QUEBRADA!' : `-${coverDmg} PV`,
      subtext: targetTile.destroyed
        ? 'Passagem liberada'
        : `Cobertura (${nextHp}/${targetTile.maxObstacleHp ?? 18})`,
    });
    logs.push({
      id: nextId('log'),
      timestamp: formatTimeNow(),
      round: prevState.round,
      actorId: attacker.id,
      actorName: attacker.name,
      actorTeam: attacker.team,
      actorClass: attacker.unitClass,
      category: 'damage',
      title: `${attacker.name} atingiu cobertura em (${tx},${tz}) (-${coverDmg} PV)`,
      summary: targetTile.destroyed
        ? 'A cobertura parcial foi destruída, abrindo a passagem e a linha de tiro!'
        : `Integridade restante da cobertura: ${nextHp}/${targetTile.maxObstacleHp ?? 18} PV.`,
    });
    markReloadIfNeeded();
    return finalizeState(prevState, grid, units, logs, stats, visuals, sounds, dicePopups);
  }

  // 8a. Direct hit on Sabotage Structure or Defense Supply Crate
  if (!targetEnemy && prevState.contractRuntime && skill.damageKind) {
    const nextContract = cloneContractRuntime(prevState.contractRuntime)!;

    const sabTarget =
      attacker.team === 'blue'
        ? nextContract.sabotageTargets?.find((t) => !t.destroyed && t.x === tx && t.z === tz)
        : undefined;
    const defCrate =
      attacker.team === 'red'
        ? nextContract.defenseCrates?.find((c) => !c.destroyed && c.x === tx && c.z === tz)
        : undefined;
    const struct = sabTarget ?? defCrate;
    if (struct) {
      const dmg = Math.max(12, Math.round(attacker.weaponDamage + attacker.magicGearDamage + 12 + rollDie(6)));
      struct.hp = Math.max(0, struct.hp - dmg);
      if (struct.hp <= 0) struct.destroyed = true;
      if (getEffectiveSkillRange(attacker, skill) > 1) {
        sounds.push(skill.damageKind === 'magic' ? 'magic' : 'bow');
        visuals.push({
          id: nextId('vfx'),
          type: 'projectile',
          from: { x: attacker.x, z: attacker.z },
          to: { x: tx, z: tz },
          attackerUnitId: attacker.id,
          color: sabTarget ? '#f43f5e' : '#f59e0b',
          style: skill.damageKind === 'magic' ? 'radiant' : 'arrow',
        });
      } else {
        sounds.push('sword');
        visuals.push({
          id: nextId('vfx'),
          type: 'slash',
          from: { x: attacker.x, z: attacker.z },
          to: { x: tx, z: tz },
          attackerUnitId: attacker.id,
          color: sabTarget ? '#f43f5e' : '#f59e0b',
          style: 'melee',
        });
      }
      visuals.push({
        id: nextId('vfx'),
        type: 'floating_text',
        to: { x: tx, z: tz },
        color: struct.destroyed ? '#ef4444' : '#fbbf24',
        text: struct.destroyed ? 'DESTRUÍDO!' : `-${dmg} PV`,
        subtext: `${struct.name ?? struct.label} (${struct.hp}/${struct.maxHp})`,
      });
      logs.push({
        id: nextId('log'),
        timestamp: formatTimeNow(),
        round: prevState.round,
        actorId: attacker.id,
        actorName: attacker.name,
        actorTeam: attacker.team,
        actorClass: attacker.unitClass,
        category: 'damage',
        title: `${attacker.name} atingiu ${struct.name ?? struct.label} (-${dmg} PV)`,
        summary: struct.destroyed
          ? `${struct.name ?? struct.label} foi completamente destruído!`
          : `Integridade restante: ${struct.hp}/${struct.maxHp} PV.`,
      });
      if (
        sabTarget &&
        struct.destroyed &&
        nextContract.sabotageTargets?.every((t) => t.destroyed)
      ) {
        sounds.push('victory');
        visuals.push({
          id: nextId('vfx'),
          type: 'floating_text',
          to: { x: attacker.x, z: attacker.z },
          color: '#34d399',
          text: 'ALVOS SABOTADOS!',
          subtext: 'Evacue pela Zona Segura!',
        });
        logs.push({
          id: nextId('log'),
          timestamp: formatTimeNow(),
          round: prevState.round,
          actorName: 'Ordem de Contrato',
          category: 'system',
          title: 'Todos os alvos de sabotagem foram destruídos!',
          summary: 'Clique em Recuar / Evacuar ou elimine o restante para encerrar o contrato com o Chefe do Ato 1 enfraquecido.',
        });
      }
      markReloadIfNeeded();
      return finalizeState(
        prevState,
        grid,
        units,
        logs,
        stats,
        visuals,
        sounds,
        dicePopups,
        nextContract,
      );
    }
  }

  if (!targetEnemy) return { state: prevState, visuals, sounds, dicePopups };

  // 8b. Universal Shove & Trip Maneuvers (Contested Stat Tests)
  if (skill.isShoveManeuver || skill.isTripManeuver) {
    const atkStat = skill.isShoveManeuver
      ? getEffectiveAttr(attacker, 'FOR')
      : Math.floor((getEffectiveAttr(attacker, 'AGI') + getEffectiveAttr(attacker, 'DEX')) / 2);
    const tripResistBonus =
      skill.isTripManeuver && !targetEnemy.isMonster
        ? (AMULETS[targetEnemy.loadout.amulet]?.stunKnockdownResistBonus ?? 0)
        : 0;
    const defStat =
      (skill.isShoveManeuver
        ? getEffectiveAttr(targetEnemy, 'FOR')
        : getEffectiveAttr(targetEnemy, 'AGI')) + tripResistBonus;
    const atkRoll = rollDie(20);
    const defRoll = rollDie(20);
    const atkTotal = atkRoll + atkStat;
    const defTotal = defRoll + defStat;
    const success = atkTotal >= defTotal;

    sounds.push(success ? 'shield_bash' : 'miss');

    if (success && skill.isShoveManeuver) {
      const kbImmune = Boolean(targetEnemy.knockbackImmune) || targetEnemy.status.vigorTurns > 0;
      if (!kbImmune) {
        const atkC = getUnitCenterCoord(attacker);
        const tgtC = getUnitCenterCoord(targetEnemy);
        const dx = Math.sign(tgtC.x - atkC.x);
        const dz = Math.sign(tgtC.z - atkC.z);
        const px = targetEnemy.x + dx;
        const pz = targetEnemy.z + dz;
        const { width: shW, height: shH } = getGridDimensions(grid);
        const tgtSize = getUnitFootprintSize(targetEnemy);
        const inBounds = px >= 0 && px + tgtSize <= shW && pz >= 0 && pz + tgtSize <= shH;
        if (inBounds) {
          const destTile = grid[pz][px];
          const occ = isTileOccupiedByUnit(px, pz, units, targetEnemy.id);
          if (tgtSize === 1 && destTile.obstacle === 'pit' && !destTile.destroyed && !occ) {
            targetEnemy.x = px;
            targetEnemy.z = pz;
            const hpB = targetEnemy.hp;
            const aliveB = targetEnemy.alive;
            targetEnemy.hp = Math.max(0, targetEnemy.hp - 28);
            if (targetEnemy.hp === 0) {
              targetEnemy.alive = false;
              if (targetEnemy.team === 'blue') stats.blueDeaths = (stats.blueDeaths ?? 0) + 1;
            }
            stats.pitHazardsTriggered = (stats.pitHazardsTriggered ?? 0) + 1;
            sounds.push('hazard_trigger');
            recordDamageSummary(stats, attacker, targetEnemy, 28, hpB - targetEnemy.hp, 0, 'physical', aliveB);
            visuals.push({ id: nextId('vfx'), type: 'floating_text', to: { x: px, z: pz }, color: '#f43f5e', text: 'FOSSO! -28' });
          } else if (
            canFootprintFitAt(grid, shW, shH, units, targetEnemy, px, pz, { forStop: true })
          ) {
            targetEnemy.x = px;
            targetEnemy.z = pz;
          }
        }
      }
      visuals.push({ id: nextId('vfx'), type: 'floating_text', to: { x: targetEnemy.x, z: targetEnemy.z }, color: '#fbbf24', text: kbImmune ? 'IMUNE A EMPURRÃO' : 'EMPURRADO!' });
    } else if (success && skill.isTripManeuver) {
      targetEnemy.status.prone = true;
      recordDebuffSummary(stats, attacker, 1);
      visuals.push({ id: nextId('vfx'), type: 'floating_text', to: { x: targetEnemy.x, z: targetEnemy.z }, color: '#f59e0b', text: 'CAÍDO!' });
    }

    logs.push({
      id: nextId('log'),
      timestamp: formatTimeNow(),
      round: prevState.round,
      actorId: attacker.id,
      actorName: attacker.name,
      actorTeam: attacker.team,
      actorClass: attacker.unitClass,
      category: 'status',
      title: `${attacker.name} tentou ${skill.name} em ${targetEnemy.name}`,
      summary: `Teste ${atkTotal} vs ${defTotal} → ${success ? (skill.isShoveManeuver ? 'Empurrou 1 casela!' : 'Aplicou Caído!') : 'Defensor resistiu.'}`,
    });
    return finalizeState(prevState, grid, units, logs, stats, visuals, sounds, dicePopups);
  }

  // 8c. Pure Enemy Debuffs (Provocar, Lento, Diminuir Agilidade, Areia, Zombeteiro) — all test Attacker Level vs Target VIG
  const debuffSaveCtx = { round: prevState.round, logs, visuals, dicePopups };
  if (skill.provokeRdPenalty) {
    sounds.push('debuff_apply');
    if (rollStatusApplicationSave(attacker, targetEnemy, 'Provocado', skill.name, debuffSaveCtx)) {
      targetEnemy.status.tauntedByUnitId = attacker.id;
      targetEnemy.status.tauntTurns = skill.statusTurns ?? 1;
      targetEnemy.status.provokedRdPenalty = skill.provokeRdPenalty;
      recordDebuffSummary(stats, attacker, 1);
      visuals.push({ id: nextId('vfx'), type: 'buff_ring', to: { x: targetEnemy.x, z: targetEnemy.z }, color: '#ef4444', style: 'buff' });
      visuals.push({ id: nextId('vfx'), type: 'floating_text', to: { x: targetEnemy.x, z: targetEnemy.z }, color: '#ef4444', text: `PROVOCADO (-${skill.provokeRdPenalty} RD)` });
    }
    return finalizeState(prevState, grid, units, logs, stats, visuals, sounds, dicePopups);
  }

  if (!skill.damageKind && skill.appliesStatus === 'slowed') {
    const turns = skill.statusTurns ?? 2;
    sounds.push('debuff_apply');
    if (rollStatusApplicationSave(attacker, targetEnemy, 'Lentidão', skill.name, debuffSaveCtx)) {
      targetEnemy.status.slowedTurns = Math.max(targetEnemy.status.slowedTurns, turns);
      recordDebuffSummary(stats, attacker, 1);
      visuals.push({ id: nextId('vfx'), type: 'buff_ring', to: { x: targetEnemy.x, z: targetEnemy.z }, color: '#38bdf8', style: 'buff' });
      visuals.push({ id: nextId('vfx'), type: 'floating_text', to: { x: targetEnemy.x, z: targetEnemy.z }, color: '#38bdf8', text: `LENTO (${turns}t)` });
    }
    return finalizeState(prevState, grid, units, logs, stats, visuals, sounds, dicePopups);
  }

  if (skill.agiDownMovePenalty) {
    sounds.push('debuff_apply');
    if (rollStatusApplicationSave(attacker, targetEnemy, 'Diminuir Agilidade', skill.name, debuffSaveCtx)) {
      targetEnemy.status.agiDownTurns = skill.statusTurns ?? 2;
      targetEnemy.status.agiDownMove = skill.agiDownMovePenalty;
      targetEnemy.status.agiDownFlee = skill.agiDownFleePenalty ?? 2;
      recordDebuffSummary(stats, attacker, 1);
      visuals.push({ id: nextId('vfx'), type: 'buff_ring', to: { x: targetEnemy.x, z: targetEnemy.z }, color: '#a855f7', style: 'buff' });
      visuals.push({ id: nextId('vfx'), type: 'floating_text', to: { x: targetEnemy.x, z: targetEnemy.z }, color: '#a855f7', text: `-${skill.agiDownMovePenalty} MOV / -${targetEnemy.status.agiDownFlee} ESQ` });
    }
    return finalizeState(prevState, grid, units, logs, stats, visuals, sounds, dicePopups);
  }

  if (!skill.damageKind && skill.sandDcPenalty) {
    const turns = skill.statusTurns ?? 3;
    sounds.push('debuff_apply');
    if (rollStatusApplicationSave(attacker, targetEnemy, 'Areia nos Olhos', skill.name, debuffSaveCtx)) {
      targetEnemy.status.sandBlindTurns = Math.max(targetEnemy.status.sandBlindTurns, turns);
      targetEnemy.status.sandDcPenalty = Math.max(targetEnemy.status.sandDcPenalty, skill.sandDcPenalty);
      recordDebuffSummary(stats, attacker, 1);
      let blindedExtra = false;
      if (
        (skill.skillLevel ?? 1) >= 3 &&
        rollStatusApplicationSave(attacker, targetEnemy, 'Cegueira', skill.name, debuffSaveCtx, {
          chanceHintPct: 40,
        })
      ) {
        targetEnemy.status.blindTurns = Math.max(targetEnemy.status.blindTurns, 2);
        targetEnemy.status.blindDcPenalty = Math.max(targetEnemy.status.blindDcPenalty ?? 0, 4);
        blindedExtra = true;
      }
      visuals.push({ id: nextId('vfx'), type: 'buff_ring', to: { x: targetEnemy.x, z: targetEnemy.z }, color: '#eab308', style: 'buff' });
      visuals.push({
        id: nextId('vfx'),
        type: 'floating_text',
        to: { x: targetEnemy.x, z: targetEnemy.z },
        color: '#eab308',
        text: blindedExtra ? `CEGO! (-${skill.sandDcPenalty} DC)` : `AREIA (-${skill.sandDcPenalty} DC)`,
        subtext: blindedExtra ? `${turns}t + Cegar 2t` : `${turns} rodadas`,
      });
    }
    return finalizeState(prevState, grid, units, logs, stats, visuals, sounds, dicePopups);
  }

  if (skill.fleeDebuffAmount) {
    const turns = skill.statusTurns ?? 1;
    sounds.push('debuff_apply');
    if (rollStatusApplicationSave(attacker, targetEnemy, 'Gesto Zombeteiro', skill.name, debuffSaveCtx)) {
      targetEnemy.status.evasionDebuffTurns = Math.max(targetEnemy.status.evasionDebuffTurns ?? 0, turns);
      targetEnemy.status.evasionDebuffAmount = Math.max(
        targetEnemy.status.evasionDebuffAmount ?? 0,
        skill.fleeDebuffAmount,
      );
      recordDebuffSummary(stats, attacker, 1);
      visuals.push({ id: nextId('vfx'), type: 'buff_ring', to: { x: targetEnemy.x, z: targetEnemy.z }, color: '#f59e0b', style: 'buff' });
      visuals.push({
        id: nextId('vfx'),
        type: 'floating_text',
        to: { x: targetEnemy.x, z: targetEnemy.z },
        color: '#f59e0b',
        text: `ZOMBETEIRO (-${skill.fleeDebuffAmount} ESQ)`,
        subtext: `${turns}t`,
      });
    }
    return finalizeState(prevState, grid, units, logs, stats, visuals, sounds, dicePopups);
  }

  // 9. Investida (advance adjacent before attacking)
  if (skill.chargeAndPush && gridDistance(attacker, targetEnemy) > 1) {
    const { width: chW, height: chH } = getGridDimensions(grid);
    const adjCandidates = getCardinalAdjacentCoords(targetEnemy.x, targetEnemy.z, chW, chH)
      .filter(
        (c) =>
          gridDistance(attacker, c) <= 2 &&
          isTilePassable(grid[c.z][c.x]) &&
          !units.some((u) => u.alive && u.x === c.x && u.z === c.z),
      )
      .sort((a, b) => gridDistance(attacker, a) - gridDistance(attacker, b));
    if (adjCandidates.length > 0) {
      attacker.x = adjCandidates[0].x;
      attacker.z = adjCandidates[0].z;
      attacker.facing = Math.atan2(targetEnemy.x - attacker.x, targetEnemy.z - attacker.z);
    }
  }

  // 9b. Chonchon — Voo Rasante (pre-computa pouso até 2 caselas atrás do alvo para pousar após o golpe sem provocar reação)
  let swoopLandingCoord: GridCoord | null = null;
  let swoopDirX = 0;
  let swoopDirZ = 0;
  if (skill.passThroughBehindTiles) {
    const { width: pW, height: pH } = getGridDimensions(grid);
    swoopDirX = Math.sign(targetEnemy.x - attacker.x);
    swoopDirZ = Math.sign(targetEnemy.z - attacker.z);
    for (let step = skill.passThroughBehindTiles; step >= 1; step--) {
      const lx = targetEnemy.x + swoopDirX * step;
      const lz = targetEnemy.z + swoopDirZ * step;
      if (
        lx >= 0 &&
        lx < pW &&
        lz >= 0 &&
        lz < pH &&
        isTilePassable(grid[lz][lx]) &&
        !units.some((u) => u.alive && u.id !== attacker.id && u.x === lx && u.z === lz)
      ) {
        swoopLandingCoord = { x: lx, z: lz };
        break;
      }
    }
  }

  // 9c. Condor — Mergulho Predatório (mergulha em linha reta até ficar adjacente ao alvo)
  if (skill.diveLineMaxRange && gridDistance(attacker, targetEnemy) > 1) {
    const { width: dW, height: dH } = getGridDimensions(grid);
    const dirX = Math.sign(targetEnemy.x - attacker.x);
    const dirZ = Math.sign(targetEnemy.z - attacker.z);
    const stopX = targetEnemy.x - dirX;
    const stopZ = targetEnemy.z - dirZ;
    if (
      stopX >= 0 &&
      stopX < dW &&
      stopZ >= 0 &&
      stopZ < dH &&
      isTilePassable(grid[stopZ][stopX]) &&
      !units.some((u) => u.alive && u.id !== attacker.id && u.x === stopX && u.z === stopZ)
    ) {
      attacker.x = stopX;
      attacker.z = stopZ;
      attacker.facing = Math.atan2(targetEnemy.x - attacker.x, targetEnemy.z - attacker.z);
      visuals.push({
        id: nextId('vfx'),
        type: 'floating_text',
        to: { x: stopX, z: stopZ },
        color: '#f59e0b',
        text: 'MERGULHO!',
      });
    }
  }

  // 9d. Besouro-Chifre / PecoPeco — Investida Linear Terrestre (avança em linha reta até ficar adjacente)
  if (skill.chargeLineMaxRange && gridDistance(attacker, targetEnemy) > 1) {
    const { width: cW, height: cH } = getGridDimensions(grid);
    const dirX = Math.sign(targetEnemy.x - attacker.x);
    const dirZ = Math.sign(targetEnemy.z - attacker.z);
    const stopX = targetEnemy.x - dirX;
    const stopZ = targetEnemy.z - dirZ;
    if (
      stopX >= 0 &&
      stopX < cW &&
      stopZ >= 0 &&
      stopZ < cH &&
      isTilePassable(grid[stopZ][stopX]) &&
      !units.some((u) => u.alive && u.id !== attacker.id && u.x === stopX && u.z === stopZ)
    ) {
      attacker.x = stopX;
      attacker.z = stopZ;
      attacker.facing = Math.atan2(targetEnemy.x - attacker.x, targetEnemy.z - attacker.z);
      sounds.push('footstep');
      visuals.push({
        id: nextId('vfx'),
        type: 'floating_text',
        to: { x: stopX, z: stopZ },
        color: '#f97316',
        text: 'INVESTIDA!',
      });
    }
  }

  // 10. Standard / Multi-Hit / Cleave-2 / V2 Cleave-3 Attack
  const effRange = getEffectiveSkillRange(attacker, skill);
  const isAerialSwoopOrDive = Boolean(
    skill.passThroughBehindTiles || skill.diveLineMaxRange || skill.chargeLineMaxRange,
  );
  const isPhysicalProjectileVfx =
    !isAerialSwoopOrDive &&
    effRange > 1 &&
    skill.damageKind === 'physical' &&
    (attacker.isRangedWeapon || attacker.isMonster || !skill.useWeaponRange);
  const isMagicProjectileVfx =
    !isPhysicalProjectileVfx &&
    !isAerialSwoopOrDive &&
    (skill.damageKind === 'magic' ||
      (effRange > 1 &&
        !(!attacker.isMonster && !attacker.isRangedWeapon && skill.damageKind === 'physical')));

  const los = evaluateLineOfSightAndCover(
    grid,
    prevState.mapSize,
    units,
    attacker.x,
    attacker.z,
    targetEnemy.x,
    targetEnemy.z,
    Boolean(skill.parabolicIgnoreObstacles),
  );

  let hits = skill.multiHitCount ?? 1;
  const attackerMainDef = !attacker.isMonster ? MAIN_HAND_WEAPONS[attacker.loadout.mainHand] : null;
  if (skill.isBasicAttack && attackerMainDef?.doubleBasicShotWithReload) {
    hits = Math.max(hits, 2);
  }
  // Thief Passive: Ataque Duplo (30%/50%/70% chance on basic_attack with dagger_1h)
  let triggeredDoubleAttack = false;
  if (
    !attacker.isMonster &&
    skill.isBasicAttack &&
    attackerMainDef?.weaponCategory === 'dagger_1h'
  ) {
    const dblLvl = getSkillLevel(attacker.skills, 'thief_double_attack');
    const dblChance = dblLvl === 1 ? 30 : dblLvl === 2 ? 50 : dblLvl >= 3 ? 70 : 0;
    if (dblChance > 0 && Math.random() * 100 < dblChance) {
      hits += 1;
      triggeredDoubleAttack = true;
    }
  }

  let firstHitConnected = false;
  const multiHitStaggerMs = 260;
  for (let h = 0; h < hits; h++) {
    if (!targetEnemy.alive || !attacker.alive) break;
    const hitDelay = h * multiHitStaggerMs;

    if (isPhysicalProjectileVfx) {
      const projInfo = getPhysicalRangedProjectileInfo(attacker, skill);
      if (h === 0) {
        const isBowBarrage =
          projInfo.launchSound === 'bow' &&
          (skill.id === 'archer_double_strafe' ||
            skill.id === 'archer_charge_arrow' ||
            hits > 1);
        sounds.push(isBowBarrage ? 'skill_bow_barrage' : projInfo.launchSound);
      }
      visuals.push({
        id: nextId('vfx'),
        type: 'projectile',
        from: { x: attacker.x, z: attacker.z },
        to: { x: targetEnemy.x, z: targetEnemy.z },
        attackerUnitId: attacker.id,
        targetUnitId: targetEnemy.id,
        color: projInfo.color,
        style: projInfo.style,
        delayMs: hitDelay > 0 ? hitDelay : undefined,
      });
    } else if (isMagicProjectileVfx) {
      const elem = getEffectiveSkillElement(attacker, skill, options?.chosenElement);
      if (h === 0) sounds.push(getElementalMagicSoundEvent(elem));
      const color =
        elem === 'Fogo'
          ? '#f97316'
          : elem === 'Água'
            ? '#38bdf8'
            : elem === 'Vento'
              ? '#34d399'
              : elem === 'Terra'
                ? '#a3e635'
                : elem === 'Sagrado'
                  ? '#fde047'
                  : '#c084fc';
      visuals.push({
        id: nextId('vfx'),
        type: 'projectile',
        from: { x: attacker.x, z: attacker.z },
        to: { x: targetEnemy.x, z: targetEnemy.z },
        attackerUnitId: attacker.id,
        targetUnitId: targetEnemy.id,
        color,
        style: 'radiant',
        delayMs: hitDelay > 0 ? hitDelay : undefined,
      });
    } else {
      const isBash = skill.id === 'orc_shield_slam';
      const isHeavyMelee =
        !isBash &&
        !skill.isBasicAttack &&
        ((skill.damageMultiplier ?? 1) >= 1.2 || Boolean(skill.chargeAndPush));
      if (h === 0) {
        sounds.push(isBash ? 'shield_bash' : isHeavyMelee ? 'skill_heavy_melee' : 'sword');
      }
      visuals.push({
        id: nextId('vfx'),
        type: 'slash',
        from: { x: attacker.x, z: attacker.z },
        to: { x: targetEnemy.x, z: targetEnemy.z },
        attackerUnitId: attacker.id,
        targetUnitId: targetEnemy.id,
        color: isAerialSwoopOrDive ? '#34d399' : isBash ? '#fbbf24' : '#f8fafc',
        style: isBash ? 'shield' : 'melee',
        delayMs: hitDelay > 0 ? hitDelay : undefined,
      });
    }

    const hitRes = resolveSingleTargetAttack(
      { grid, units, mapSize: prevState.mapSize, weather: prevState.weather, round: prevState.round, logs, visuals, sounds, dicePopups, stats, rng },
      attacker,
      targetEnemy,
      skill,
      los.cover,
      triggeredDoubleAttack && h === 1
        ? ' (Ataque Duplo!)'
        : hits > 1
          ? ` (${h + 1}/${hits})`
          : '',
      options?.chosenElement,
      false,
      hitDelay,
    );
    if (h === 0 && hitRes) firstHitConnected = true;
  }

  // Complete Chonchon Voo Rasante landing behind target without triggering opportunity/prepared reactions
  if (
    swoopLandingCoord &&
    attacker.alive &&
    !units.some((u) => u.alive && u.id !== attacker.id && u.x === swoopLandingCoord!.x && u.z === swoopLandingCoord!.z)
  ) {
    attacker.x = swoopLandingCoord.x;
    attacker.z = swoopLandingCoord.z;
    attacker.facing = Math.atan2(swoopDirX, swoopDirZ);
    visuals.push({
      id: nextId('vfx'),
      type: 'floating_text',
      to: swoopLandingCoord,
      color: '#34d399',
      text: 'VOO RASANTE!',
      subtext: 'Sem Reação',
    });
  }

  // Merchant: A outra face -> if 1st hit lands, auto-triggers guaranteed 2nd basic hit!
  if (skill.guaranteedFollowupHit && firstHitConnected && targetEnemy.alive && attacker.alive) {
    visuals.push({
      id: nextId('vfx'),
      type: 'slash',
      from: { x: attacker.x, z: attacker.z },
      to: { x: targetEnemy.x, z: targetEnemy.z },
      attackerUnitId: attacker.id,
      targetUnitId: targetEnemy.id,
      color: '#fbbf24',
      style: 'melee',
    });
    resolveSingleTargetAttack(
      { grid, units, mapSize: prevState.mapSize, weather: prevState.weather, round: prevState.round, logs, visuals, sounds, dicePopups, stats, rng },
      attacker,
      targetEnemy,
      { ...skill, guaranteedFollowupHit: false },
      'none',
      ' (A outra face!)',
      options?.chosenElement,
      true,
    );
  }

  // Cleave-2 hits 1 additional adjacent enemy
  if (skill.targetType === 'cleave_2' && attacker.alive) {
    const secondEnemy = units
      .filter(
        (u) =>
          u.alive &&
          u.team !== attacker.team &&
          !isUnitUntargetable(u) &&
          u.status.hiddenTurns === 0 &&
          u.id !== targetEnemy.id &&
          gridDistance(attacker, u) <= 1,
      )
      .sort((a, b) => gridDistance(targetEnemy, a) - gridDistance(targetEnemy, b))[0];

    if (secondEnemy) {
      visuals.push({
        id: nextId('vfx'),
        type: 'slash',
        from: { x: attacker.x, z: attacker.z },
        to: { x: secondEnemy.x, z: secondEnemy.z },
        attackerUnitId: attacker.id,
        targetUnitId: secondEnemy.id,
        color: '#f87171',
        style: 'melee',
      });
      resolveSingleTargetAttack(
        { grid, units, mapSize: prevState.mapSize, weather: prevState.weather, round: prevState.round, logs, visuals, sounds, dicePopups, stats, rng },
        attacker,
        secondEnemy,
        skill,
        'none',
        ' (Varredura)',
        options?.chosenElement,
      );
    }
  }

  // V2 Cleave Frontal 3 Caselas (Espada Larga de Trincheira, Claymore de Guarda Ampla & Muka: Varredura de Espinhos)
  if (((skill.isBasicAttack && attackerMainDef?.cleaveFront3) || Boolean(skill.cleaveFront3)) && attacker.alive) {
    const dx = Math.sign(tx - attacker.x);
    const dz = Math.sign(tz - attacker.z);
    const flankCoords: GridCoord[] =
      dx === 0 || dz === 0
        ? [
            { x: tx + dz, z: tz + dx },
            { x: tx - dz, z: tz - dx },
          ]
        : [
            { x: attacker.x + dx, z: attacker.z },
            { x: attacker.x, z: attacker.z + dz },
          ];
    for (const fc of flankCoords) {
      if (!attacker.alive) break;
      const flankEnemy = units.find(
        (u) =>
          u.alive &&
          u.team !== attacker.team &&
          !isUnitUntargetable(u) &&
          u.status.hiddenTurns === 0 &&
          u.id !== targetEnemy.id &&
          u.x === fc.x &&
          u.z === fc.z,
      );
      if (!flankEnemy) continue;
      visuals.push({
        id: nextId('vfx'),
        type: 'slash',
        from: { x: attacker.x, z: attacker.z },
        to: { x: flankEnemy.x, z: flankEnemy.z },
        attackerUnitId: attacker.id,
        targetUnitId: flankEnemy.id,
        color: '#f59e0b',
        style: 'melee',
      });
      resolveSingleTargetAttack(
        { grid, units, mapSize: prevState.mapSize, weather: prevState.weather, round: prevState.round, logs, visuals, sounds, dicePopups, stats, rng },
        attacker,
        flankEnemy,
        skill,
        'none',
        ' (Varredura Frontal)',
        options?.chosenElement,
      );
    }
  }

  if (skill.damageKind === 'physical' && effRange <= 1 && attacker.status.furiousBonusDamage > 0) {
    attacker.status.furiousBonusDamage = 0;
  }
  if (skill.damageKind === 'magic' && attacker.status.empowered) {
    attacker.status.empowered = false;
  }
  if (skill.grantsMoveTiles && attacker.alive) {
    attacker.moveTilesLeft += skill.grantsMoveTiles;
  }
  markReloadIfNeeded();

  return finalizeState(prevState, grid, units, logs, stats, visuals, sounds, dicePopups, undefined, rng);
}

export function endUnitTurn(prevState: GameState): ActionResolution {
  if (prevState.phase !== 'combat') {
    return { state: prevState, visuals: [], sounds: [], dicePopups: [] };
  }

  const units = cloneUnits(prevState.units);
  const grid = cloneGrid(prevState.grid);
  const stats = cloneStats(prevState.stats);
  const logs = [...prevState.logs];
  const visuals: VisualEvent[] = [];
  const sounds: SoundEventType[] = ['turn_start'];
  const dicePopups: DicePopupEvent[] = [];

  // Handle temporary summon duration expiry at the end of the outgoing unit's turn
  const outgoingSummonId = prevState.initiativeOrder[prevState.activeTurnIndex];
  const outgoingSummon = units.find((u) => u.id === outgoingSummonId && u.alive);
  if (outgoingSummon && outgoingSummon.summonTurnsRemaining !== undefined) {
    outgoingSummon.summonTurnsRemaining -= 1;
    if (outgoingSummon.summonTurnsRemaining <= 0) {
      const hpBeforeExpire = outgoingSummon.hp;
      outgoingSummon.hp = 0;
      outgoingSummon.alive = false;
      visuals.push({
        id: nextId('vfx'),
        type: 'buff_ring',
        to: { x: outgoingSummon.x, z: outgoingSummon.z },
        color: '#94a3b8',
        style: 'buff',
      });
      visuals.push({
        id: nextId('vfx'),
        type: 'floating_text',
        to: { x: outgoingSummon.x, z: outgoingSummon.z },
        color: '#cbd5e1',
        text: 'EXPIROU!',
        subtext: 'Fim da invocação',
      });
      logs.push({
        id: nextId('log'),
        timestamp: formatTimeNow(),
        round: prevState.round,
        actorId: outgoingSummon.id,
        actorName: outgoingSummon.name,
        actorTeam: outgoingSummon.team,
        actorClass: outgoingSummon.unitClass,
        category: 'status',
        title: `${outgoingSummon.name} desapareceu`,
        summary: `A invocação concluiu suas rodadas de proteção e se desfez (${hpBeforeExpire} → 0 PV).`,
      });
      if (!units.some((u) => u.alive && u.team === outgoingSummon.team)) {
        return finalizeState(prevState, grid, units, logs, stats, visuals, sounds, dicePopups);
      }
    }
  }

  const totalSlots = prevState.initiativeOrder.length;
  let nextIdx = prevState.activeTurnIndex;
  let nextRound = prevState.round;
  let foundUnit: CombatUnit | undefined;

  for (let step = 1; step <= totalSlots; step++) {
    const candidateIdx = (prevState.activeTurnIndex + step) % totalSlots;
    if (candidateIdx <= prevState.activeTurnIndex && step > 0) {
      if (candidateIdx === 0 || prevState.activeTurnIndex + step >= totalSlots) {
        nextRound = prevState.round + 1;
      }
    }
    const candidateId = prevState.initiativeOrder[candidateIdx];
    const candidate = units.find((u) => u.id === candidateId && u.alive);
    if (candidate) {
      nextIdx = candidateIdx;
      foundUnit = candidate;
      break;
    }
  }

  if (!foundUnit) {
    return finalizeState(prevState, grid, units, logs, stats, visuals, sounds, dicePopups);
  }

  let contractRuntime = cloneContractRuntime(prevState.contractRuntime);

  if (nextRound > prevState.round) {
    stats.rounds = nextRound;
    const { width: rW, height: rH } = getGridDimensions(grid);
    for (let z = 0; z < rH; z++) {
      for (let x = 0; x < rW; x++) {
        const ft = grid[z][x].fireTurns ?? 0;
        if (ft > 0) grid[z][x].fireTurns = ft - 1;
        const pt = grid[z][x].tempPillarTurns ?? 0;
        if (pt > 0) grid[z][x].tempPillarTurns = pt - 1;
        const sbt = grid[z][x].sacredBarrierTurns ?? 0;
        if (sbt > 0) {
          grid[z][x].sacredBarrierTurns = sbt - 1;
          if (grid[z][x].sacredBarrierTurns === 0) grid[z][x].sacredBarrierTeam = undefined;
        }
        const mzt = grid[z][x].magicNullifyZoneTurns ?? 0;
        if (mzt > 0) {
          grid[z][x].magicNullifyZoneTurns = mzt - 1;
          if (grid[z][x].magicNullifyZoneTurns === 0) grid[z][x].magicNullifyZoneTeam = undefined;
        }
      }
    }

    // Check 6-tile passive/territorial vision alerts at start of each new round
    checkPassiveVisionAlerts(units, contractRuntime, nextRound, logs, visuals);

    // Contract round progression: Escort NPC AI movement (2 tiles/round toward Safe Zone) & Edge Reinforcements
    // Note: In Rescue contracts, the rescued scout joins initiativeOrder directly and takes real turns!
    if (contractRuntime) {
      if (
        contractRuntime.kind === 'escort' &&
        contractRuntime.safeZoneTiles.length > 0
      ) {
        const escortNpcs = units.filter((u) => u.alive && u.isEscortNpc && u.npcRescued);
        for (const npc of escortNpcs) {
          for (let step = 0; step < 2; step++) {
            const onSafe = contractRuntime.safeZoneTiles.some(
              (t) => t.x === npc.x && t.z === npc.z,
            );
            if (onSafe) break;
            const goal = [...contractRuntime.safeZoneTiles].sort(
              (a, b) => gridDistance(npc, a) - gridDistance(npc, b),
            )[0];
            const dirs: GridCoord[] = [
              { x: npc.x + 1, z: npc.z },
              { x: npc.x - 1, z: npc.z },
              { x: npc.x, z: npc.z + 1 },
              { x: npc.x, z: npc.z - 1 },
            ];
            const validDirs = dirs
              .filter(
                (c) =>
                  c.x >= 0 &&
                  c.x < rW &&
                  c.z >= 0 &&
                  c.z < rH &&
                  isTilePassable(grid[c.z][c.x]) &&
                  !isTileOccupiedByUnit(c.x, c.z, units, npc.id),
              )
              .sort((a, b) => gridDistance(a, goal) - gridDistance(b, goal));
            const bestStep = validDirs[0];
            if (!bestStep || gridDistance(bestStep, goal) >= gridDistance(npc, goal) + 1) break;
            npc.facing = Math.atan2(bestStep.x - npc.x, bestStep.z - npc.z);
            npc.x = bestStep.x;
            npc.z = bestStep.z;
          }

          const escaped = contractRuntime.safeZoneTiles.some(
            (t) => t.x === npc.x && t.z === npc.z,
          );
          if (escaped) {
            npc.alive = false;
            npc.npcEscaped = true;
            contractRuntime.escortEscapedCount = (contractRuntime.escortEscapedCount ?? 0) + 1;
            contractRuntime.escortEscaped = contractRuntime.escortEscapedCount;
            sounds.push('victory');
            visuals.push({
              id: nextId('vfx'),
              type: 'floating_text',
              to: { x: npc.x, z: npc.z },
              color: '#34d399',
              text: 'A SALVO!',
              subtext: npc.name,
            });
            logs.push({
              id: nextId('log'),
              timestamp: formatTimeNow(),
              round: nextRound,
              actorId: npc.id,
              actorName: npc.name,
              actorTeam: 'blue',
              actorClass: 'combatant',
              category: 'system',
              title: `${npc.name} alcançou a Zona Segura!`,
              summary: `Escolta segura registrada (${contractRuntime.escortEscapedCount}/${contractRuntime.escortTotal ?? 1}).`,
            });
          }
        }
      }

      // Edge reinforcement waves for Extraction, Sabotage, Defense, and alarmed Rescue
      const triggerMode = contractRuntime.reinforcementTriggerMode;
      let shouldSpawnWave = false;
      if (triggerMode === 'scheduled_rounds') {
        shouldSpawnWave = Boolean(
          contractRuntime.reinforcementScheduledRounds?.includes(nextRound),
        );
      } else if (triggerMode === 'after_first_cargo') {
        shouldSpawnWave = Boolean(
          contractRuntime.firstCargoCollectedRound !== undefined &&
            contractRuntime.nextReinforcementRound !== undefined &&
            nextRound >= contractRuntime.nextReinforcementRound,
        );
      } else if (triggerMode === 'after_alarm') {
        shouldSpawnWave = Boolean(
          contractRuntime.rescueAlarmTriggered &&
            contractRuntime.nextReinforcementRound !== undefined &&
            nextRound >= contractRuntime.nextReinforcementRound,
        );
      } else {
        shouldSpawnWave = Boolean(
          contractRuntime.nextReinforcementRound !== undefined &&
            nextRound >= contractRuntime.nextReinforcementRound &&
            (contractRuntime.kind !== 'rescue' || Boolean(contractRuntime.rescueAlarmTriggered)),
        );
      }

      const aliveRedCount = units.filter((u) => u.alive && u.team === 'red').length;
      const redCap = 9;
      if (shouldSpawnWave && aliveRedCount < redCap) {
        const nextNum = (contractRuntime.reinforcementsSpawned ?? 0) + 1;
        const spawnedWave = spawnContractReinforcementWave(
          grid,
          units,
          nextRound,
          nextNum,
          contractRuntime,
          redCap - aliveRedCount,
        );
        if (spawnedWave.length > 0) {
          units.push(...spawnedWave);
          contractRuntime.reinforcementsSpawned =
            (contractRuntime.reinforcementsSpawned ?? 0) + spawnedWave.length;
          if (triggerMode !== 'scheduled_rounds') {
            contractRuntime.nextReinforcementRound =
              nextRound + (contractRuntime.reinforcementInterval ?? 2);
          }
          for (const reinf of spawnedWave) {
            visuals.push({
              id: nextId('vfx'),
              type: 'floating_text',
              to: { x: reinf.x, z: reinf.z },
              color: '#ef4444',
              text: 'REFORÇO!',
              subtext: reinf.name,
            });
          }
          logs.push({
            id: nextId('log'),
            timestamp: formatTimeNow(),
            round: nextRound,
            actorId: spawnedWave[0].id,
            actorName: spawnedWave.map((w) => w.name).join(', '),
            actorTeam: 'red',
            actorClass: spawnedWave[0].unitClass,
            category: 'system',
            title:
              spawnedWave.length > 1
                ? `Onda de reforços entrou pelas bordas (${spawnedWave.length} inimigos)!`
                : `Reforço inimigo entrou pela borda: ${spawnedWave[0].name}!`,
            summary: `Rodada ${nextRound}: ${spawnedWave.map((w) => w.name).join(' · ')}.`,
          });
        }
      }

      // Check round-based contract victory/loss (Defense survived / Sabotage timeout / Escort complete)
      const roundCheck = finalizeState(
        { ...prevState, round: nextRound },
        grid,
        units,
        logs,
        stats,
        visuals,
        sounds,
        dicePopups,
        contractRuntime,
      );
      if (roundCheck.state.phase === 'gameover') {
        return roundCheck;
      }
    }

    // Metamorfose Latente (Pupa -> Chonchon no início da 5ª rodada após 4 rodadas completas!)
    for (const u of units) {
      if (u.alive && u.metamorphosisTarget) {
        u.metamorphosisRoundsAlive = (u.metamorphosisRoundsAlive ?? 0) + 1;
        const targetRound = (u.metamorphosisAfterRounds ?? 4) + 1;
        if (nextRound >= targetRound) {
          const evoSub = MONSTER_SUBCLASSES[u.metamorphosisTarget];
          if (evoSub) {
            const oldName = u.name;
            const evoHp = Math.max(20, Math.round(evoSub.maxHp));
            u.monsterSubclass = evoSub.id;
            u.unitClass = evoSub.familyId;
            u.name = `${evoSub.name} (Eclodido)`;
            u.maxHp = evoHp;
            u.hp = evoHp;
            u.pm = evoSub.maxPm;
            u.maxPm = evoSub.maxPm;
            u.physicalRd = evoSub.physicalRd;
            u.magicRd = evoSub.magicRd;
            u.baseFlee = evoSub.baseFlee;
            u.speed = evoSub.speed;
            u.initMod = evoSub.initMod;
            u.attackDcBonus = evoSub.attackDc - BASE_ATTACK_DC;
            u.weaponRange = evoSub.range;
            u.isRangedWeapon = evoSub.isRanged;
            u.element = evoSub.element;
            const evoDerived = deriveBestiaryCanonicalStats(evoSub);
            u.attributes = { ...evoSub.attributes, SOR: evoSub.attributes.SOR ?? evoDerived.sor };
            u.def = evoDerived.def;
            u.defm = evoDerived.defm;
            u.physicalRd = evoDerived.rd;
            u.magicRd = evoDerived.rd;
            u.baseFlee = Math.max(
              0,
              evoDerived.flee +
                getArchetypeFleeTrait(getEnemyArchetypeIdForSpecies(evoSub.id, evoSub), Boolean(u.isBoss)),
            );
            u.accuracy = evoDerived.accuracy;
            u.atk = evoDerived.atk;
            u.matk = evoDerived.matk;
            u.perfectDodge = computeCanonicalPerfectDodgePct(u.attributes.SOR, 0, 0);
            u.canFly = evoSub.canFly;
            u.bestiaryLevel = evoSub.bestiaryLevel;
            u.monsterRace = evoSub.monsterRace;
            u.aiProfile = evoSub.aiProfile;
            u.acrobaticLeapReaction = evoSub.acrobaticLeapReaction;
            u.acrobaticLeapCooldownLeft = 0;
            u.hallucinationTeleportReaction = evoSub.hallucinationTeleportReaction;
            u.hallucinationTeleportCooldownLeft = 0;
            u.magicSenseRadius = evoSub.magicSenseRadius;
            u.magicSenseMoveBonus = evoSub.magicSenseMoveBonus;
            u.magicSenseAgiUpTurns = evoSub.magicSenseAgiUpTurns;
            u.metabolicImmune = evoSub.metabolicImmune;
            u.bleedImmune = evoSub.bleedImmune;
            u.canWalkOnWater = evoSub.canWalkOnWater;
            u.metamorphosisTarget = undefined;
            u.metamorphosisAfterRounds = undefined;
            u.freeMoveAvailable = true;
            u.cooldowns = {};
            sounds.push('buff');
            visuals.push({
              id: nextId('vfx'),
              type: 'buff_ring',
              to: { x: u.x, z: u.z },
              color: '#34d399',
              style: 'buff',
            });
            visuals.push({
              id: nextId('vfx'),
              type: 'floating_text',
              to: { x: u.x, z: u.z },
              color: '#34d399',
              text: 'METAMORFOSE!',
              subtext: `${evoSub.name} (${evoHp} PV)!`,
            });
            logs.push({
              id: nextId('log'),
              timestamp: formatTimeNow(),
              round: nextRound,
              actorId: u.id,
              actorName: oldName,
              actorTeam: u.team,
              actorClass: u.unitClass,
              category: 'synergy',
              title: `Metamorfose Latente — ${oldName} eclodiu!`,
              summary: `Sobreviveu por 4 rodadas e transformou-se instantaneamente em ${evoSub.name} com vida cheia (${evoHp} PV)!`,
              synergiesTriggered: ['Metamorfose Latente'],
            });
          }
        }
      }
    }
  }

  const isIncapacitated =
    foundUnit.status.stunnedTurns > 0 ||
    (foundUnit.status.asleepTurns ?? 0) > 0 ||
    foundUnit.status.paralyzedTurns > 0 ||
    foundUnit.status.petrifiedTurns > 0;

  const firstRoundBonus =
    !foundUnit.isMonster && nextRound === 1
      ? RACE_DEFINITIONS[foundUnit.race].firstRoundPaBonus
      : 0;

  if (foundUnit.isMonster || foundUnit.isEscortNpc) {
    foundUnit.maxPa = 2;
    foundUnit.paRegen = 2;
    foundUnit.pa = isIncapacitated ? 0 : 2;
    foundUnit.hasTakenFirstTurn = true;
  } else {
    const { maxPa: effMaxPa, paRegen: effPaRegen } = getUnitEffectivePaEconomy(foundUnit);
    foundUnit.maxPa = effMaxPa;
    foundUnit.paRegen = effPaRegen;
    if (isIncapacitated) {
      foundUnit.pa = 0;
    } else if (!foundUnit.hasTakenFirstTurn) {
      foundUnit.pa = Math.min(effMaxPa, effPaRegen + firstRoundBonus);
    } else {
      foundUnit.pa = Math.min(effMaxPa, foundUnit.pa + effPaRegen);
    }
    foundUnit.hasTakenFirstTurn = true;
  }

  // Clear Casulo Protetor & decrement Lunático Salto Acrobático cooldown at start of unit's turn
  if ((foundUnit.status.cocoonTurns ?? 0) > 0) {
    foundUnit.status.cocoonTurns = (foundUnit.status.cocoonTurns ?? 1) - 1;
    if (foundUnit.status.cocoonTurns === 0) foundUnit.status.cocoonRdBonus = 0;
  }
  if ((foundUnit.acrobaticLeapCooldownLeft ?? 0) > 0) {
    foundUnit.acrobaticLeapCooldownLeft = (foundUnit.acrobaticLeapCooldownLeft ?? 1) - 1;
  }
  if ((foundUnit.hallucinationTeleportCooldownLeft ?? 0) > 0) {
    foundUnit.hallucinationTeleportCooldownLeft =
      (foundUnit.hallucinationTeleportCooldownLeft ?? 1) - 1;
  }
  const magicSenseExtraMove = foundUnit.status.magicSenseBonusMove ?? 0;
  foundUnit.status.magicSenseBonusMove = 0;

  foundUnit.moveTilesLeft = isIncapacitated ? 0 : magicSenseExtraMove;
  foundUnit.freeMoveAvailable =
    !isIncapacitated && foundUnit.speed > 0 && (foundUnit.status.cocoonTurns ?? 0) === 0;
  foundUnit.movedTilesThisTurn = 0;
  foundUnit.hasMovedThisTurn = false;
  foundUnit.usedBasicAttackThisTurn = false;
  foundUnit.usedSkillThisTurn = false;
  foundUnit.usedMonsterSpecialSkillThisTurn = false;
  foundUnit.usedMonsterActionThisTurn = false;
  foundUnit.usedSprintThisTurn = false;
  foundUnit.usedConsumableThisTurn = false;
  if (foundUnit.status.dodgingTurns > 0) {
    foundUnit.status.dodgingTurns -= 1;
    if (foundUnit.status.dodgingTurns === 0) foundUnit.status.dodgeFleeAmount = 0;
  }
  foundUnit.status.camouflagedTurns = 0;
  foundUnit.status.bulwarkTurns = 0;
  foundUnit.status.unyieldingTurns = 0;
  foundUnit.status.guardStanceTurns = 0;
  foundUnit.status.shieldBlockActive = false;
  foundUnit.status.fortressTurns = 0;
  foundUnit.status.riposteTurns = 0;
  foundUnit.status.furiousBonusDamage = 0;
  foundUnit.status.agileRetreatTurns = 0;
  foundUnit.status.preparedReaction = false;
  // Monsters auto-recover prone at start of turn; heroes must use Manobra: Levantar!
  if (foundUnit.isMonster) {
    foundUnit.status.prone = false;
  }

  // Clear Ally Assist FLEE bonus when ally's next turn starts
  if (foundUnit.status.assistedFleeTurns > 0) {
    foundUnit.status.assistedFleeTurns = 0;
    foundUnit.status.assistedFleeBonus = 0;
  }

  const VIGOR_SAVE_DC = 13;
  const rollVigorResistance = (
    target: CombatUnit,
    statusLabel: string,
    clearFn: () => void,
    roundNum: number,
  ) => {
    const vigBonus = target.attributes.VIG;
    const roll = rollDie(20);
    const total = roll + vigBonus;
    const saved = total >= VIGOR_SAVE_DC;
    if (saved) {
      clearFn();
    }
    logs.push({
      id: nextId('log'),
      timestamp: formatTimeNow(),
      round: roundNum,
      actorId: target.id,
      actorName: target.name,
      actorTeam: target.team,
      actorClass: target.unitClass,
      category: 'status',
      title: `Teste de Resistência (VIG) — ${target.name}: ${statusLabel}`,
      summary: `1d20(${roll}) + VIG(${vigBonus}) = ${total} vs DC ${VIGOR_SAVE_DC} → ${
        saved ? `${statusLabel} removido!` : 'Efeito permanece.'
      }`,
    });
  };

  // End-of-turn decrement & Vigor Resistance saves for debuffs on the outgoing unit
  const prevActiveId = prevState.initiativeOrder[prevState.activeTurnIndex];
  const outgoingUnit = units.find((u) => u.id === prevActiveId && u.alive);
  if (outgoingUnit) {
    if (outgoingUnit.status.slowedTurns > 0) outgoingUnit.status.slowedTurns -= 1;
    if (outgoingUnit.status.blindTurns > 0) {
      outgoingUnit.status.blindTurns -= 1;
      if (outgoingUnit.status.blindTurns === 0) outgoingUnit.status.blindDcPenalty = 0;
    }
    if (outgoingUnit.status.sandBlindTurns > 0) {
      outgoingUnit.status.sandBlindTurns -= 1;
      if (outgoingUnit.status.sandBlindTurns === 0) outgoingUnit.status.sandDcPenalty = 0;
    }
    if (outgoingUnit.status.rootedTurns > 0) outgoingUnit.status.rootedTurns -= 1;
    if (outgoingUnit.status.fearedTurns > 0) outgoingUnit.status.fearedTurns -= 1;
    if (outgoingUnit.status.stunnedTurns > 0) outgoingUnit.status.stunnedTurns -= 1;
    if ((outgoingUnit.status.asleepTurns ?? 0) > 0) {
      outgoingUnit.status.asleepTurns = (outgoingUnit.status.asleepTurns ?? 1) - 1;
    }
    if ((outgoingUnit.status.silencedTurns ?? 0) > 0) {
      outgoingUnit.status.silencedTurns = (outgoingUnit.status.silencedTurns ?? 1) - 1;
    }
    if (outgoingUnit.status.paralyzedTurns > 0) outgoingUnit.status.paralyzedTurns -= 1;
    if (outgoingUnit.status.petrifiedTurns > 0) outgoingUnit.status.petrifiedTurns -= 1;
    if (outgoingUnit.status.disarmedTurns > 0) {
      outgoingUnit.status.disarmedTurns -= 1;
      if (outgoingUnit.status.disarmedTurns === 0) outgoingUnit.status.disarmDcAmount = 0;
    }
    if (outgoingUnit.status.shieldStrippedTurns > 0) outgoingUnit.status.shieldStrippedTurns -= 1;
    if (outgoingUnit.status.statDebuffTurns > 0) {
      outgoingUnit.status.statDebuffTurns -= 1;
      if (outgoingUnit.status.statDebuffTurns === 0) outgoingUnit.status.statDebuffAmount = 0;
    }
    if (outgoingUnit.status.agiDownTurns > 0) {
      outgoingUnit.status.agiDownTurns -= 1;
      if (outgoingUnit.status.agiDownTurns === 0) {
        outgoingUnit.status.agiDownMove = 0;
        outgoingUnit.status.agiDownFlee = 0;
      }
    }
    if (outgoingUnit.status.blessingDebuffTurns > 0) {
      outgoingUnit.status.blessingDebuffTurns -= 1;
      if (outgoingUnit.status.blessingDebuffTurns === 0) {
        outgoingUnit.status.blessingDebuffDc = 0;
        outgoingUnit.status.blessingDebuffRd = 0;
      }
    }
    if (outgoingUnit.status.viscousTurns > 0) outgoingUnit.status.viscousTurns -= 1;
    if ((outgoingUnit.status.rotTurns ?? 0) > 0) {
      outgoingUnit.status.rotTurns = (outgoingUnit.status.rotTurns ?? 1) - 1;
    }
    if ((outgoingUnit.status.corrodedRdTurns ?? 0) > 0) {
      outgoingUnit.status.corrodedRdTurns = (outgoingUnit.status.corrodedRdTurns ?? 1) - 1;
      if (outgoingUnit.status.corrodedRdTurns === 0) outgoingUnit.status.corrodedRdAmount = 0;
    }
    if ((outgoingUnit.status.evasionDebuffTurns ?? 0) > 0) {
      outgoingUnit.status.evasionDebuffTurns = (outgoingUnit.status.evasionDebuffTurns ?? 1) - 1;
      if (outgoingUnit.status.evasionDebuffTurns === 0) outgoingUnit.status.evasionDebuffAmount = 0;
    }
    if (outgoingUnit.status.tauntTurns > 0) {
      outgoingUnit.status.tauntTurns -= 1;
      if (outgoingUnit.status.tauntTurns === 0) {
        outgoingUnit.status.tauntedByUnitId = null;
        outgoingUnit.status.provokedRdPenalty = 0;
      }
    }

    if (outgoingUnit.status.slowedTurns > 0) {
      rollVigorResistance(outgoingUnit, 'Lentidão', () => { outgoingUnit.status.slowedTurns = 0; }, prevState.round);
    }
    if (outgoingUnit.status.blindTurns > 0) {
      rollVigorResistance(
        outgoingUnit,
        'Cegueira',
        () => {
          outgoingUnit.status.blindTurns = 0;
          outgoingUnit.status.blindDcPenalty = 0;
        },
        prevState.round,
      );
    }
    if (outgoingUnit.status.rootedTurns > 0) {
      rollVigorResistance(outgoingUnit, 'Enraizamento', () => { outgoingUnit.status.rootedTurns = 0; }, prevState.round);
    }
    if (outgoingUnit.status.fearedTurns > 0) {
      rollVigorResistance(outgoingUnit, 'Medo', () => { outgoingUnit.status.fearedTurns = 0; }, prevState.round);
    }
    if (outgoingUnit.status.stunnedTurns > 0) {
      rollVigorResistance(outgoingUnit, 'Atordoamento', () => { outgoingUnit.status.stunnedTurns = 0; }, prevState.round);
    }
    if ((outgoingUnit.status.asleepTurns ?? 0) > 0) {
      rollVigorResistance(outgoingUnit, 'Sono', () => { outgoingUnit.status.asleepTurns = 0; }, prevState.round);
    }
    if ((outgoingUnit.status.silencedTurns ?? 0) > 0) {
      rollVigorResistance(outgoingUnit, 'Silêncio', () => { outgoingUnit.status.silencedTurns = 0; }, prevState.round);
    }
    if (outgoingUnit.status.paralyzedTurns > 0) {
      rollVigorResistance(outgoingUnit, 'Paralisia', () => { outgoingUnit.status.paralyzedTurns = 0; }, prevState.round);
    }
    if (outgoingUnit.status.petrifiedTurns > 0) {
      rollVigorResistance(outgoingUnit, 'Petrificação', () => { outgoingUnit.status.petrifiedTurns = 0; }, prevState.round);
    }
    if (outgoingUnit.status.disarmedTurns > 0) {
      rollVigorResistance(outgoingUnit, 'Desarmamento', () => { outgoingUnit.status.disarmedTurns = 0; outgoingUnit.status.disarmDcAmount = 0; }, prevState.round);
    }
    if (outgoingUnit.status.statDebuffTurns > 0) {
      rollVigorResistance(outgoingUnit, 'Praga Profana', () => { outgoingUnit.status.statDebuffTurns = 0; outgoingUnit.status.statDebuffAmount = 0; }, prevState.round);
    }
    if (outgoingUnit.status.shieldStrippedTurns > 0) {
      rollVigorResistance(outgoingUnit, 'Quebra-Escudo', () => { outgoingUnit.status.shieldStrippedTurns = 0; }, prevState.round);
    }
  }

  for (const key of Object.keys(foundUnit.cooldowns)) {
    if (foundUnit.cooldowns[key] > 0) foundUnit.cooldowns[key] -= 1;
  }
  if (foundUnit.status.blessedTurns > 0) foundUnit.status.blessedTurns -= 1;
  if (foundUnit.status.markedTurns > 0) {
    foundUnit.status.markedTurns -= 1;
    if (foundUnit.status.markedTurns === 0) foundUnit.status.markedByUnitId = null;
  }
  if (foundUnit.status.hiddenTurns > 0) foundUnit.status.hiddenTurns -= 1;
  if ((foundUnit.status.stealthAmbushTurns ?? 0) > 0) {
    foundUnit.status.stealthAmbushTurns = (foundUnit.status.stealthAmbushTurns ?? 1) - 1;
    if (foundUnit.status.stealthAmbushTurns === 0) {
      foundUnit.status.stealthAmbushDcBonus = 0;
      foundUnit.status.stealthAmbushDmgPct = 0;
    }
  }
  if (foundUnit.status.vigorTurns > 0) {
    foundUnit.status.vigorTurns -= 1;
    if (foundUnit.status.vigorTurns === 0) foundUnit.status.vigorRdBonus = 0;
  }
  if (foundUnit.status.magicShieldTurns > 0) {
    foundUnit.status.magicShieldTurns -= 1;
    if (foundUnit.status.magicShieldTurns === 0) foundUnit.status.magicShieldRdBonus = 0;
  }
  if (foundUnit.status.concentrateTurns > 0) {
    foundUnit.status.concentrateTurns -= 1;
    if (foundUnit.status.concentrateTurns === 0) foundUnit.status.concentrateBonus = 0;
  }
  if (foundUnit.status.blessingTurns > 0) {
    foundUnit.status.blessingTurns -= 1;
    if (foundUnit.status.blessingTurns === 0) foundUnit.status.blessingBonus = 0;
  }
  if (foundUnit.status.agiUpTurns > 0) {
    foundUnit.status.agiUpTurns -= 1;
    if (foundUnit.status.agiUpTurns === 0) foundUnit.status.agiUpBonus = 0;
  }
  if (foundUnit.status.warcryTurns > 0) {
    foundUnit.status.warcryTurns -= 1;
    if (foundUnit.status.warcryTurns === 0) {
      foundUnit.status.warcryForBonus = 0;
      foundUnit.status.warcryDmgBonus = 0;
    }
  }
  if (foundUnit.status.coinFlipTurns > 0) {
    foundUnit.status.coinFlipTurns -= 1;
    if (foundUnit.status.coinFlipTurns === 0) {
      foundUnit.status.coinFlipFlee = 0;
      foundUnit.status.coinFlipDmg = 0;
    }
  }
  if (foundUnit.status.gunslingerPanicTurns > 0) {
    foundUnit.status.gunslingerPanicTurns -= 1;
    if (foundUnit.status.gunslingerPanicTurns === 0) {
      foundUnit.status.gunslingerPanicFlee = 0;
      foundUnit.status.gunslingerPanicMove = 0;
    }
  }
  if (foundUnit.status.tempImbueTurns > 0) {
    foundUnit.status.tempImbueTurns -= 1;
    if (foundUnit.status.tempImbueTurns === 0) {
      foundUnit.status.tempImbueElement = undefined;
      foundUnit.status.tempImbueBonusDmg = 0;
    }
  }
  if ((foundUnit.status.wardBarrierTurns ?? 0) > 0) {
    foundUnit.status.wardBarrierTurns = Math.max(0, (foundUnit.status.wardBarrierTurns ?? 1) - 1);
  }
  if ((foundUnit.status.blockRdTurns ?? 0) > 0) {
    foundUnit.status.blockRdTurns = Math.max(0, (foundUnit.status.blockRdTurns ?? 1) - 1);
    if (foundUnit.status.blockRdTurns === 0) {
      foundUnit.status.blockRdBonus = 0;
      foundUnit.status.blockPhysicalOnly = false;
    }
  }
  if ((foundUnit.status.meleeReflectTurns ?? 0) > 0) {
    foundUnit.status.meleeReflectTurns = Math.max(0, (foundUnit.status.meleeReflectTurns ?? 1) - 1);
    if (foundUnit.status.meleeReflectTurns === 0) foundUnit.status.meleeReflectPct = 0;
  }
  if ((foundUnit.status.assumptioTurns ?? 0) > 0) {
    foundUnit.status.assumptioTurns = Math.max(0, (foundUnit.status.assumptioTurns ?? 1) - 1);
    if (foundUnit.status.assumptioTurns === 0) foundUnit.status.assumptioReductionPct = 0;
  }

  if ((foundUnit.status.zeroFleeTurns ?? 0) > 0) {
    foundUnit.status.zeroFleeTurns = (foundUnit.status.zeroFleeTurns ?? 1) - 1;
  }

  // Start-of-turn Hero Passives: Swordsman HP Recovery, V2 Gear Passive Regen & Mage SP Recovery
  if (!foundUnit.isMonster && foundUnit.alive) {
    const hpRecLvl = getSkillLevel(foundUnit.skills, 'swordsman_hp_recovery');
    const skillRegenPct = hpRecLvl > 0 ? ([0.02, 0.04, 0.06][hpRecLvl - 1] ?? 0.02) : 0;
    const skillRegen =
      skillRegenPct > 0 ? Math.max(1, Math.round(foundUnit.maxHp * skillRegenPct)) : 0;
    const gearRegen = foundUnit.passiveHpRegenPerRound ?? 0;
    const totalRegen = applyRotHealingModifier(foundUnit, skillRegen + gearRegen);
    if (totalRegen > 0 && foundUnit.hp < foundUnit.maxHp) {
      const before = foundUnit.hp;
      foundUnit.hp = Math.min(foundUnit.maxHp, foundUnit.hp + totalRegen);
      const gained = foundUnit.hp - before;
      if (gained > 0) {
        if (foundUnit.team === 'blue') stats.blueHealingDone += gained;
        else stats.redHealingDone += gained;
        recordHealSummary(stats, foundUnit, foundUnit, gained);
        visuals.push({
          id: nextId('vfx'),
          type: 'floating_text',
          to: { x: foundUnit.x, z: foundUnit.z },
          color: '#34d399',
          text: `+${gained} PV`,
          subtext:
            gearRegen > 0 && skillRegen > 0
              ? 'Regeneração (Equip + Hab)'
              : gearRegen > 0
                ? 'Regeneração de Equip.'
                : 'Recuperação de HP',
        });
      }
    }
    const spRecLvl = getSkillLevel(foundUnit.skills, 'mage_sp_recovery');
    if (spRecLvl > 0 && foundUnit.pm < foundUnit.maxPm) {
      const beforePm = foundUnit.pm;
      foundUnit.pm = Math.min(foundUnit.maxPm, foundUnit.pm + spRecLvl);
      const pmGained = foundUnit.pm - beforePm;
      if (pmGained > 0) {
        visuals.push({
          id: nextId('vfx'),
          type: 'floating_text',
          to: { x: foundUnit.x, z: foundUnit.z },
          color: '#38bdf8',
          text: `+${pmGained} PM`,
          subtext: 'Recuperação de SP',
        });
      }
    }
  }

  // Profane Throne dark regeneration (+24 PV for Dark element / Boss)
  const tileUnderUnit = grid[foundUnit.z]?.[foundUnit.x];
  if (
    tileUnderUnit?.terrainEffect === 'profane_throne' &&
    (foundUnit.element === 'Sombrio' || foundUnit.isBoss)
  ) {
    if (foundUnit.isBoss) {
      stats.bossTurnsOnThrone = (stats.bossTurnsOnThrone ?? 0) + 1;
    }
    const beforeThrone = foundUnit.hp;
    const effThroneHeal = applyRotHealingModifier(foundUnit, 24);
    foundUnit.hp = Math.min(foundUnit.maxHp, foundUnit.hp + effThroneHeal);
    const throneGain = foundUnit.hp - beforeThrone;
    if (throneGain > 0) {
      if (foundUnit.team === 'blue') stats.blueHealingDone += throneGain;
      else stats.redHealingDone += throneGain;
      recordHealSummary(stats, null, foundUnit, throneGain);
      visuals.push({ id: nextId('vfx'), type: 'heal_ring', to: { x: foundUnit.x, z: foundUnit.z }, color: '#a855f7', style: 'heal' });
      visuals.push({ id: nextId('vfx'), type: 'floating_text', to: { x: foundUnit.x, z: foundUnit.z }, color: '#c084fc', text: `+${throneGain} PV Trono` });
      logs.push({
        id: nextId('log'),
        timestamp: formatTimeNow(),
        round: nextRound,
        actorId: foundUnit.id,
        actorName: foundUnit.name,
        actorTeam: foundUnit.team,
        actorClass: foundUnit.unitClass,
        category: 'heal',
        title: `Trono Profano regenerou ${foundUnit.name}`,
        summary: `Energia sombria do trono restaurou +${throneGain} PV (${beforeThrone} → ${foundUnit.hp}).`,
        healAmount: throneGain,
        synergiesTriggered: ['Trono Profano'],
      });
    }
  }

  const standingOnFire =
    !isUnitUntargetable(foundUnit) &&
    (grid[foundUnit.z]?.[foundUnit.x]?.fireTurns ?? 0) > 0 &&
    !foundUnit.canFly;
  const firePreRd = standingOnFire
    ? Math.round(6 * getElementMultiplier('Fogo', foundUnit.element))
    : 0;
  const fireRes = standingOnFire
    ? applyRdWithMinimumFloor(firePreRd, foundUnit.magicRd)
    : { finalDamage: 0, mitigated: 0, minFloorApplied: false };
  const fireFloorDmg = fireRes.finalDamage;
  const bleedTick =
    !isUnitUntargetable(foundUnit) && foundUnit.status.bleedTurns > 0
      ? Math.max(1, Math.round((foundUnit.status.bleedDamage || 6) * GLOBAL_DAMAGE_MULTIPLIER))
      : 0;
  const poisonTick =
    !isUnitUntargetable(foundUnit) && foundUnit.status.poisonTurns > 0
      ? Math.max(1, Math.round((foundUnit.status.poisonDamage || 8) * GLOBAL_DAMAGE_MULTIPLIER))
      : 0;
  const burnTick =
    !isUnitUntargetable(foundUnit) && foundUnit.status.burnTurns > 0
      ? Math.max(1, Math.round((foundUnit.status.burnDamage || 6) * GLOBAL_DAMAGE_MULTIPLIER))
      : 0;
  const dotTotal = isUnitUntargetable(foundUnit) ? 0 : bleedTick + poisonTick + burnTick + fireFloorDmg;

  if (foundUnit.status.bleedTurns > 0) foundUnit.status.bleedTurns -= 1;
  if (foundUnit.status.poisonTurns > 0) foundUnit.status.poisonTurns -= 1;
  if (foundUnit.status.burnTurns > 0) foundUnit.status.burnTurns -= 1;

  if (dotTotal > 0) {
    if (fireFloorDmg > 0) sounds.push('hazard_trigger');
    const hpBefore = foundUnit.hp;
    const wasAliveBefore = foundUnit.alive;
    foundUnit.hp = Math.max(0, foundUnit.hp - dotTotal);
    if (foundUnit.hp === 0) {
      foundUnit.alive = false;
      if (foundUnit.team === 'blue') stats.blueDeaths = (stats.blueDeaths ?? 0) + 1;
    }
    const fireFloorMit = fireRes.mitigated;
    recordDamageSummary(
      stats,
      null,
      foundUnit,
      dotTotal,
      hpBefore - foundUnit.hp,
      fireFloorMit,
      fireFloorMit > 0 ? 'magic' : 'physical',
      wasAliveBefore,
    );

    visuals.push({
      id: nextId('vfx'),
      type: 'floating_text',
      to: { x: foundUnit.x, z: foundUnit.z },
      color: standingOnFire || foundUnit.status.burnTurns > 0 ? '#fb923c' : '#f43f5e',
      text: `-${dotTotal} Dano Contínuo`,
    });

    logs.push({
      id: nextId('log'),
      timestamp: formatTimeNow(),
      round: nextRound,
      actorId: foundUnit.id,
      actorName: foundUnit.name,
      actorTeam: foundUnit.team,
      actorClass: foundUnit.unitClass,
      category: 'damage',
      title: `Dano Contínuo em ${foundUnit.name}`,
      summary: `Sofreu ${dotTotal} de dano (PV ${hpBefore} → ${foundUnit.hp}).`,
      totalDamage: dotTotal,
      hpBefore,
      hpAfter: foundUnit.hp,
      maxHp: foundUnit.maxHp,
    });

    if (!foundUnit.alive) {
      handleSlainUnitPassive(foundUnit, grid, units, prevState.mapSize, nextRound, logs, visuals, sounds, stats);
    }
  }

  // Vigor Resistance saves for ongoing DoTs
  if (foundUnit.alive) {
    if (foundUnit.status.poisonTurns > 0) {
      rollVigorResistance(foundUnit, 'Veneno', () => { foundUnit.status.poisonTurns = 0; }, nextRound);
    }
    if (foundUnit.status.bleedTurns > 0) {
      rollVigorResistance(foundUnit, 'Sangramento', () => { foundUnit.status.bleedTurns = 0; }, nextRound);
    }
    if (foundUnit.status.burnTurns > 0) {
      rollVigorResistance(foundUnit, 'Combustão', () => { foundUnit.status.burnTurns = 0; }, nextRound);
    }
  }

  if (!foundUnit.alive) {
    const intermediateState: GameState = {
      ...prevState,
      grid,
      units,
      activeTurnIndex: nextIdx,
      round: nextRound,
      logs,
      stats,
    };
    const checked = finalizeState(intermediateState, grid, units, logs, stats, visuals, sounds, dicePopups);
    if (checked.state.phase === 'gameover') return checked;
    return endUnitTurn(checked.state);
  }

  if (isIncapacitated) {
    visuals.push({
      id: nextId('vfx'),
      type: 'floating_text',
      to: { x: foundUnit.x, z: foundUnit.z },
      color: '#fbbf24',
      text: 'ATORDOADO! (0 PA)',
    });
  }

  logs.push({
    id: nextId('log'),
    timestamp: formatTimeNow(),
    round: nextRound,
    actorId: foundUnit.id,
    actorName: foundUnit.name,
    actorTeam: foundUnit.team,
    actorClass: foundUnit.unitClass,
    category: 'system',
    title: `Rodada ${nextRound} — Turno de ${foundUnit.name}`,
    summary: isIncapacitated
      ? 'Unidade incapacitada neste turno (0 PA).'
      : `${foundUnit.pa} PA e ${foundUnit.pm}/${foundUnit.maxPm} PM disponíveis.`,
  });

  const syncedQueue = syncInitiativeOrderWithSpawnedUnits(
    prevState.initiativeOrder,
    nextIdx,
    units,
    contractRuntime,
  );

  return {
    state: {
      ...prevState,
      initiativeOrder: syncedQueue.initiativeOrder,
      grid,
      units,
      activeTurnIndex: syncedQueue.activeTurnIndex,
      round: nextRound,
      logs,
      stats,
      contractRuntime,
    },
    visuals,
    sounds,
    dicePopups,
  };
}

export function executeConsumableInCombat(
  prevState: GameState,
  unitId: string,
  item: ConsumableId,
  targetUnitId?: string,
  chosenElement?: ElementType,
): ActionResolution {
  if (prevState.phase !== 'combat') {
    return { state: prevState, visuals: [], sounds: [], dicePopups: [] };
  }
  const units = cloneUnits(prevState.units);
  const stats = cloneStats(prevState.stats);
  const logs = [...prevState.logs];
  const visuals: VisualEvent[] = [];
  const sounds: SoundEventType[] = [];
  const dicePopups: DicePopupEvent[] = [];

  const actor = units.find((u) => u.id === unitId && u.alive);
  if (
    !actor ||
    actor.pa < 1 ||
    actor.status.hiddenTurns > 0 ||
    getActiveTaunter(prevState, actor) !== null
  ) {
    return { state: prevState, visuals, sounds, dicePopups };
  }

  const target = targetUnitId
    ? units.find((u) => u.id === targetUnitId && u.alive && u.team === actor.team)
    : actor;
  if (!target || gridDistance(actor, target) > 1) {
    return { state: prevState, visuals, sounds, dicePopups };
  }

  const consumeFromActorBackpack = (cId: ConsumableId) => {
    if (
      actor.team === 'blue' &&
      actor.backpack &&
      actor.backpack.some((e) => e.kind === 'consumable' && e.consumableId === cId && (e.quantity ?? 0) > 0)
    ) {
      const consumed = consumeFromHeroBackpack(actor.backpack, cId);
      actor.backpack = consumed.backpack;
      recomputeUnitOverload(actor);
    } else if (cId === 'potion' && (actor.potionsLeft ?? 0) > 0) {
      actor.potionsLeft = Math.max(0, (actor.potionsLeft ?? 0) - 1);
    }
  };

  if (item === 'potion' || item === 'greater_potion') {
    if (target.hp >= target.maxHp) {
      return { state: prevState, visuals, sounds, dicePopups };
    }
    const rawPotionHeal = item === 'greater_potion' ? 72 : 36;
    const baseHeal = Math.round(
      computeCanonicalPotionHealAmount(rawPotionHeal, getEffectiveAttr(target, 'VIG')),
    );
    const itemName = item === 'greater_potion' ? 'Poção Superior' : 'Poção de Cura';
    const before = target.hp;
    const hadRot = (target.status.rotTurns ?? 0) > 0;
    const effPotionHeal = applyRotHealingModifier(target, baseHeal);
    target.hp = Math.min(target.maxHp, target.hp + effPotionHeal);
    const healed = target.hp - before;
    actor.pa = Math.max(0, actor.pa - 1);
    actor.usedConsumableThisTurn = true;
    consumeFromActorBackpack(item);
    if (actor.team === 'blue') stats.blueHealingDone += healed;
    else stats.redHealingDone += healed;
    recordHealSummary(stats, actor, target, healed);
    sounds.push('use_potion');
    visuals.push({
      id: nextId('vfx'),
      type: 'heal_ring',
      to: { x: target.x, z: target.z },
      color: item === 'greater_potion' ? '#059669' : '#10b981',
      style: 'heal',
    });
    visuals.push({
      id: nextId('vfx'),
      type: 'floating_text',
      to: { x: target.x, z: target.z },
      color: '#34d399',
      text: `+${healed} PV`,
      subtext: hadRot ? `${itemName} (Podre -50%)` : itemName,
    });
    logs.push({
      id: nextId('log'),
      timestamp: formatTimeNow(),
      round: prevState.round,
      actorId: actor.id,
      actorName: actor.name,
      actorTeam: actor.team,
      actorClass: actor.unitClass,
      category: 'heal',
      title: `${actor.name} usou ${itemName} em ${target.id === actor.id ? 'si mesmo' : target.name} (1 PA)`,
      summary: `Restaurou +${healed} PV (${before} → ${target.hp})${hadRot ? ' [Reduzido em 50% por Podre]' : ''}.`,
      healAmount: healed,
      hpBefore: before,
      hpAfter: target.hp,
      maxHp: target.maxHp,
    });
    return { state: { ...prevState, units, logs, stats }, visuals, sounds, dicePopups };
  }

  if (item === 'mana_herb') {
    if (target.pm >= target.maxPm) {
      return { state: prevState, visuals, sounds, dicePopups };
    }
    const before = target.pm;
    target.pm = Math.min(target.maxPm, target.pm + 8);
    const gained = target.pm - before;
    actor.pa = Math.max(0, actor.pa - 1);
    actor.usedConsumableThisTurn = true;
    consumeFromActorBackpack('mana_herb');
    sounds.push('use_potion');
    visuals.push({ id: nextId('vfx'), type: 'buff_ring', to: { x: target.x, z: target.z }, color: '#38bdf8', style: 'buff' });
    visuals.push({ id: nextId('vfx'), type: 'floating_text', to: { x: target.x, z: target.z }, color: '#38bdf8', text: `+${gained} PM`, subtext: 'Erva Azul' });
    logs.push({
      id: nextId('log'),
      timestamp: formatTimeNow(),
      round: prevState.round,
      actorId: actor.id,
      actorName: actor.name,
      actorTeam: actor.team,
      actorClass: actor.unitClass,
      category: 'heal',
      title: `${actor.name} usou Erva Azul em ${target.id === actor.id ? 'si mesmo' : target.name} (1 PA)`,
      summary: `Restaurou +${gained} PM (${before} → ${target.pm}/${target.maxPm}).`,
    });
    return { state: { ...prevState, units, logs, stats }, visuals, sounds, dicePopups };
  }

  if (item === 'elemental_oil') {
    const elem: ElementType =
      chosenElement && chosenElement !== 'Neutro' ? chosenElement : 'Fogo';
    target.status.tempImbueElement = elem;
    target.status.tempImbueTurns = 4;
    target.status.tempImbueBonusDmg = Math.max(target.status.tempImbueBonusDmg, 4);
    actor.pa = Math.max(0, actor.pa - 1);
    actor.usedConsumableThisTurn = true;
    consumeFromActorBackpack('elemental_oil');
    recordBuffSummary(stats, actor, 1);
    sounds.push('use_potion');
    visuals.push({ id: nextId('vfx'), type: 'buff_ring', to: { x: target.x, z: target.z }, color: '#f59e0b', style: 'buff' });
    visuals.push({
      id: nextId('vfx'),
      type: 'floating_text',
      to: { x: target.x, z: target.z },
      color: '#fbbf24',
      text: `ARMA: ${elem.toUpperCase()}!`,
      subtext: 'Óleo Elemental (+4 Dano · 4t)',
    });
    logs.push({
      id: nextId('log'),
      timestamp: formatTimeNow(),
      round: prevState.round,
      actorId: actor.id,
      actorName: actor.name,
      actorTeam: actor.team,
      actorClass: actor.unitClass,
      category: 'status',
      title: `${actor.name} aplicou Óleo Elemental (${elem}) em ${target.id === actor.id ? 'sua arma' : target.name} (1 PA)`,
      summary: `Ataques básicos imbuidos com ${elem} e +4 de dano elemental por 4 turnos.`,
    });
    return { state: { ...prevState, units, logs, stats }, visuals, sounds, dicePopups };
  }

  if (item === 'ward_scroll') {
    target.status.wardBarrierTurns = Math.max(target.status.wardBarrierTurns ?? 0, 3);
    actor.pa = Math.max(0, actor.pa - 1);
    actor.usedConsumableThisTurn = true;
    consumeFromActorBackpack('ward_scroll');
    recordBuffSummary(stats, actor, 1);
    sounds.push('use_potion');
    visuals.push({ id: nextId('vfx'), type: 'buff_ring', to: { x: target.x, z: target.z }, color: '#a78bfa', style: 'buff' });
    visuals.push({
      id: nextId('vfx'),
      type: 'floating_text',
      to: { x: target.x, z: target.z },
      color: '#c4b5fd',
      text: 'BARREIRA ATIVA!',
      subtext: '+3 RD Fís/Mág · +2 ESQ (3t)',
    });
    logs.push({
      id: nextId('log'),
      timestamp: formatTimeNow(),
      round: prevState.round,
      actorId: actor.id,
      actorName: actor.name,
      actorTeam: actor.team,
      actorClass: actor.unitClass,
      category: 'status',
      title: `${actor.name} ativou Pergaminho de Barreira em ${target.id === actor.id ? 'si mesmo' : target.name} (1 PA)`,
      summary: 'Concedeu +3 RD Física, +3 RD Mágica e +2 Esquiva por 3 turnos.',
    });
    return { state: { ...prevState, units, logs, stats }, visuals, sounds, dicePopups };
  }

  // Antídoto: remove Veneno, Sangramento, Queimadura e Podre (1 PA)
  const hasToxin =
    target.status.poisonTurns > 0 ||
    target.status.bleedTurns > 0 ||
    target.status.burnTurns > 0 ||
    (target.status.rotTurns ?? 0) > 0;
  if (!hasToxin) {
    return { state: prevState, visuals, sounds, dicePopups };
  }
  target.status.poisonTurns = 0;
  target.status.bleedTurns = 0;
  target.status.burnTurns = 0;
  target.status.rotTurns = 0;
  consumeFromActorBackpack('antidote');
  actor.pa = Math.max(0, actor.pa - 1);
  actor.usedConsumableThisTurn = true;
  recordBuffSummary(stats, actor, 1);
  sounds.push('use_potion');
  visuals.push({ id: nextId('vfx'), type: 'buff_ring', to: { x: target.x, z: target.z }, color: '#34d399', style: 'buff' });
  visuals.push({ id: nextId('vfx'), type: 'floating_text', to: { x: target.x, z: target.z }, color: '#34d399', text: 'PURIFICADO!', subtext: 'Antídoto' });
  logs.push({
    id: nextId('log'),
    timestamp: formatTimeNow(),
    round: prevState.round,
    actorId: actor.id,
    actorName: actor.name,
    actorTeam: actor.team,
    actorClass: actor.unitClass,
    category: 'status',
    title: `${actor.name} usou Antídoto em ${target.id === actor.id ? 'si mesmo' : target.name} (1 PA)`,
    summary: 'Removeu Veneno, Sangramento, Queimadura e Podre.',
  });

  return {
    state: { ...prevState, units, logs, stats },
    visuals,
    sounds,
    dicePopups,
  };
}

function syncInitiativeOrderWithSpawnedUnits(
  prevOrder: string[],
  activeTurnIndex: number,
  units: CombatUnit[],
  contractRuntime?: CombatContractRuntime | null,
): { initiativeOrder: string[]; activeTurnIndex: number } {
  const existing = new Set(prevOrder);
  const newUnits = units.filter(
    (u) =>
      u.alive &&
      !existing.has(u.id) &&
      (!u.isEscortNpc || (contractRuntime?.kind === 'rescue' && Boolean(u.npcRescued))),
  );
  if (newUnits.length === 0) {
    return { initiativeOrder: prevOrder, activeTurnIndex };
  }
  const frontQueueIds = newUnits
    .filter((u) => !u.isEscortNpc && Boolean(u.spawnAtQueueFrontNextRound))
    .map((u) => u.id);
  const rescuedNpcIds = newUnits.filter((u) => u.isEscortNpc).map((u) => u.id);
  const otherSpawnedIds = newUnits
    .filter((u) => !u.isEscortNpc && !u.spawnAtQueueFrontNextRound)
    .map((u) => u.id);

  const nextOrder = [...prevOrder];
  let nextActiveTurnIndex = activeTurnIndex;

  if (frontQueueIds.length > 0) {
    nextOrder.unshift(...frontQueueIds);
    nextActiveTurnIndex += frontQueueIds.length;
  }
  if (otherSpawnedIds.length > 0) {
    const insertAt = Math.min(nextOrder.length, Math.max(0, nextActiveTurnIndex + 1));
    nextOrder.splice(insertAt, 0, ...otherSpawnedIds);
  }
  if (rescuedNpcIds.length > 0) {
    nextOrder.push(...rescuedNpcIds);
  }
  return { initiativeOrder: nextOrder, activeTurnIndex: nextActiveTurnIndex };
}

function finalizeState(
  prevState: GameState,
  grid: TileData[][],
  units: CombatUnit[],
  logs: CombatLogEntry[],
  stats: MatchStats,
  visuals: VisualEvent[],
  sounds: SoundEventType[],
  dicePopups: DicePopupEvent[] = [],
  contractRuntimeOverride?: CombatContractRuntime | null,
  rngStateOverride?: DeterministicRngState,
): ActionResolution {
  // Sincroniza estado de Corpo no Grid (Seção 2.4) para qualquer unidade abatida ou ressuscitada
  // e garante que monstros passivos/territoriais fiquem agressivos ao sofrerem qualquer dano ou debuff (de qualquer distância)
  for (const u of units) {
    if (u.alive) {
      u.hasCorpse = false;
      if (u.isMonster && !u.territorialEngaged) {
        const prevU = prevState.units.find((p) => p.id === u.id);
        if (prevU) {
          const tookHpLoss = u.hp < prevU.hp;
          const gotDebuffed =
            u.status.poisonTurns > prevU.status.poisonTurns ||
            u.status.bleedTurns > prevU.status.bleedTurns ||
            u.status.burnTurns > prevU.status.burnTurns ||
            u.status.stunnedTurns > prevU.status.stunnedTurns ||
            u.status.paralyzedTurns > prevU.status.paralyzedTurns ||
            u.status.petrifiedTurns > prevU.status.petrifiedTurns ||
            u.status.blindTurns > prevU.status.blindTurns ||
            (u.status.sandBlindTurns ?? 0) > (prevU.status.sandBlindTurns ?? 0) ||
            u.status.rootedTurns > prevU.status.rootedTurns ||
            u.status.slowedTurns > prevU.status.slowedTurns ||
            u.status.fearedTurns > prevU.status.fearedTurns ||
            (u.status.silencedTurns ?? 0) > (prevU.status.silencedTurns ?? 0) ||
            (u.status.asleepTurns ?? 0) > (prevU.status.asleepTurns ?? 0) ||
            u.status.tauntTurns > prevU.status.tauntTurns ||
            u.status.markedTurns > prevU.status.markedTurns ||
            u.status.disarmedTurns > prevU.status.disarmedTurns ||
            u.status.statDebuffTurns > prevU.status.statDebuffTurns ||
            u.status.blessingDebuffTurns > prevU.status.blessingDebuffTurns ||
            u.status.agiDownTurns > prevU.status.agiDownTurns ||
            u.status.viscousTurns > prevU.status.viscousTurns ||
            u.status.shieldStrippedTurns > prevU.status.shieldStrippedTurns;
          if (tookHpLoss || gotDebuffed) {
            u.territorialEngaged = true;
            if (u.rt) {
              u.rt.decisionTimerSec = 0;
              u.rt.ambushRevealed = true;
              if (tookHpLoss) u.rt.tookFirstDamage = true;
            }
            visuals.push({
              id: nextId('vfx'),
              type: 'floating_text',
              to: { x: u.x, z: u.z },
              color: '#ef4444',
              text: 'HOSTIL!',
              subtext: 'Provocado por ataque',
            });
            for (const allyUnit of units) {
              if (
                allyUnit.alive &&
                allyUnit.isMonster &&
                allyUnit.team === u.team &&
                allyUnit.assistWakeOnAllyAttacked &&
                !allyUnit.territorialEngaged
              ) {
                allyUnit.territorialEngaged = true;
                if (allyUnit.rt) allyUnit.rt.decisionTimerSec = 0;
              }
            }
          }
        }
      }
    } else if (u.isMonster || u.team !== 'blue' || u.summonedByUnitId || u.isEscortNpc) {
      u.hasCorpse = false;
    } else if (u.hasCorpse === undefined) {
      u.hasCorpse = true;
    }
  }
  const contractRuntime =
    contractRuntimeOverride !== undefined
      ? contractRuntimeOverride
      : cloneContractRuntime(prevState.contractRuntime ?? null);
  if (contractRuntime?.kind === 'rescue' && !contractRuntime.rescueAlarmTriggered) {
    checkRescueTerritoryAlert(
      prevState,
      grid,
      units,
      contractRuntime,
      prevState.round,
      logs,
      visuals,
      sounds,
    );
  }
  const syncedQueue = syncInitiativeOrderWithSpawnedUnits(
    prevState.initiativeOrder,
    prevState.activeTurnIndex,
    units,
    contractRuntime,
  );
  const initiativeOrder = syncedQueue.initiativeOrder;
  const activeTurnIndex = syncedQueue.activeTurnIndex;
  if (contractRuntime && (contractRuntime.kind === 'escort' || contractRuntime.kind === 'rescue')) {
    const deadNpcs = units.filter((u) => u.isEscortNpc && !u.alive && !u.npcEscaped).length;
    contractRuntime.escortDeadCount = deadNpcs;
    contractRuntime.escortDied = deadNpcs;
  }

  const objectiveRuntime: CombatObjectiveRuntime | null = prevState.objectiveRuntime
    ? {
        ...prevState.objectiveRuntime,
        zoneTiles: prevState.objectiveRuntime.zoneTiles.map((c) => ({ x: c.x, z: c.z })),
        escapedHeroIds: [...prevState.objectiveRuntime.escapedHeroIds],
        restrictions: [...prevState.objectiveRuntime.restrictions],
        reinforcementTimesSec: prevState.objectiveRuntime.reinforcementTimesSec
          ? [...prevState.objectiveRuntime.reinforcementTimesSec]
          : undefined,
        restrictionResults: prevState.objectiveRuntime.restrictionResults
          ? prevState.objectiveRuntime.restrictionResults.map((r) => ({ ...r }))
          : undefined,
      }
    : null;

  if (objectiveRuntime) {
    let newlyDestroyedCount = 0;
    for (let z = 0; z < grid.length; z++) {
      for (let x = 0; x < (grid[z]?.length ?? 0); x++) {
        const curT = grid[z]?.[x];
        const prevT = prevState.grid[z]?.[x];
        if (curT?.destroyed && !prevT?.destroyed) {
          newlyDestroyedCount += 1;
        }
      }
    }
    if (newlyDestroyedCount > 0) {
      objectiveRuntime.destructiblesBrokenCount =
        (objectiveRuntime.destructiblesBrokenCount ?? 0) + newlyDestroyedCount;
    }
  }

  const blueHeroesAlive = units.some((u) => u.team === 'blue' && !u.isEscortNpc && u.alive);
  const redAlive = units.some((u) => u.team === 'red' && u.alive);
  const isRetreatOrEvacObj =
    objectiveRuntime?.id === 'ordered_retreat' || objectiveRuntime?.id === 'evacuation';
  const totalBlueHeroes = units.filter((u) => u.team === 'blue' && !u.isEscortNpc).length;
  const escapedCount = objectiveRuntime?.escapedHeroIds.length ?? 0;

  let phase = prevState.phase;
  let winner: Team | null = prevState.winner;
  let contractEndMsg: string | null = null;

  if (!blueHeroesAlive) {
    if (
      objectiveRuntime?.id === 'ordered_retreat' &&
      escapedCount >= Math.max(1, totalBlueHeroes)
    ) {
      phase = 'gameover';
      winner = 'blue';
      contractEndMsg = 'Retirada em ordem concluída! Todos os heróis escaparam acima de 50% PV.';
    } else if (
      objectiveRuntime?.id === 'evacuation' &&
      escapedCount >= (objectiveRuntime.requiredHeroEscapes ?? Math.max(1, Math.ceil(totalBlueHeroes * (4 / 6))))
    ) {
      phase = 'gameover';
      winner = 'blue';
      contractEndMsg = `Evacuação concluída! ${escapedCount}/${totalBlueHeroes} heróis chegaram à zona de fuga.`;
    } else {
      phase = 'gameover';
      winner = 'red';
    }
  } else if (objectiveRuntime?.id === 'selective_elimination') {
    const anyBossAlive = units.some((u) => u.team === 'red' && u.isBoss && u.alive);
    if (!anyBossAlive) {
      phase = 'gameover';
      winner = 'blue';
      contractEndMsg = 'MVP derrotado! Eliminação seletiva concluída (lacaios ignorados).';
    }
  } else if (objectiveRuntime?.id === 'hunt') {
    const fugitive = objectiveRuntime.huntTargetUnitId
      ? units.find((u) => u.id === objectiveRuntime.huntTargetUnitId)
      : undefined;
    if (fugitive && !fugitive.alive && !objectiveRuntime.huntFled) {
      phase = 'gameover';
      winner = 'blue';
      contractEndMsg = `Alvo fugitivo (${fugitive.name}) abatido! Caçada concluída.`;
    } else if (!redAlive) {
      phase = 'gameover';
      winner = 'blue';
      contractEndMsg = 'Caçada concluída!';
    }
  } else if (contractRuntime) {
    if (contractRuntime.kind === 'extraction') {
      const total = contractRuntime.cargoTotal ?? 4;
      const extracted = contractRuntime.cargoExtracted ?? 0;
      const intactOnGround = (contractRuntime.cargoNodes ?? []).filter(
        (n) => !n.collected && !n.destroyed,
      ).length;
      const carriedByHeroes = units
        .filter((u) => u.alive && u.team === 'blue' && !u.isEscortNpc)
        .reduce((sum, u) => sum + (u.cargoCarriedCount ?? 0), 0);

      if (extracted >= total || (!redAlive && extracted > 0)) {
        phase = 'gameover';
        winner = 'blue';
        contractEndMsg = `Extração concluída! ${extracted}/${total} cargas recuperadas.`;
      } else if (intactOnGround === 0 && carriedByHeroes === 0 && extracted > 0) {
        phase = 'gameover';
        winner = 'blue';
        contractEndMsg = `Extração concluída com ${extracted}/${total} carga(s) salva(s).`;
      }
    } else if (contractRuntime.kind === 'sabotage') {
      if (contractRuntime.sabotageUnitMode) {
        const remainingTargets = units.filter((u) => u.alive && u.isSabotageTarget).length;
        const aliveBlueHeroes = units.filter((u) => u.alive && u.team === 'blue' && !u.isEscortNpc);
        const allInSafeZone =
          contractRuntime.safeZoneTiles.length === 0 ||
          (aliveBlueHeroes.length > 0 &&
            aliveBlueHeroes.every((h) =>
              contractRuntime.safeZoneTiles.some((t) => t.x === h.x && t.z === h.z),
            ));
        const isRealtimeActive = prevState.rtTick !== undefined || prevState.rtElapsedSec !== undefined;
        if (remainingTargets === 0 && (!isRealtimeActive || allInSafeZone)) {
          phase = 'gameover';
          winner = 'blue';
          contractEndMsg =
            'Todos os 3 alvos de sabotagem foram destruídos e o esquadrão recuou! MVP do Ato 0 enfraquecido.';
        } else if (
          !isRealtimeActive &&
          contractRuntime.maxRounds &&
          prevState.round > contractRuntime.maxRounds
        ) {
          phase = 'gameover';
          winner = 'red';
          contractEndMsg = `Tempo esgotado (${contractRuntime.maxRounds} rodadas) com ${remainingTargets} alvo(s) intacto(s)!`;
        }
      } else {
        const isRealtimeActive = prevState.rtTick !== undefined || prevState.rtElapsedSec !== undefined;
        const allDestroyed = Boolean(
          contractRuntime.sabotageTargets &&
            contractRuntime.sabotageTargets.length > 0 &&
            contractRuntime.sabotageTargets.every((t) => t.destroyed),
        );
        if (allDestroyed && !redAlive) {
          phase = 'gameover';
          winner = 'blue';
          contractEndMsg = 'Alvos sabotados e área limpa! O Chefe do Ato foi enfraquecido.';
        } else if (!isRealtimeActive && !allDestroyed && contractRuntime.maxRounds && prevState.round > contractRuntime.maxRounds) {
          phase = 'gameover';
          winner = 'red';
          contractEndMsg = 'Tempo esgotado antes de sabotar os alvos!';
        }
      }
    } else if (contractRuntime.kind === 'escort') {
      const total = contractRuntime.escortTotal ?? 2;
      const escaped = contractRuntime.escortEscapedCount ?? 0;
      const npcsAlive = units.filter((u) => u.isEscortNpc && u.alive).length;
      if (npcsAlive === 0) {
        if (escaped >= 1) {
          phase = 'gameover';
          winner = 'blue';
          contractEndMsg =
            escaped >= total
              ? `Escolta perfeita! Todos os ${escaped} emissários chegaram a salvo.`
              : `Escolta parcial: ${escaped}/${total} emissário sobreviveu.`;
        } else {
          phase = 'gameover';
          winner = 'red';
          contractEndMsg = 'Todos os emissários caíram na emboscada.';
        }
      }
    } else if (contractRuntime.kind === 'rescue') {
      const escaped = contractRuntime.escortEscapedCount ?? 0;
      const npcsAlive = units.filter((u) => u.isEscortNpc && u.alive).length;
      if (escaped >= 1) {
        phase = 'gameover';
        winner = 'blue';
        contractEndMsg = 'Resgate concluído! O batedor chegou à Zona Segura.';
      } else if (npcsAlive === 0) {
        phase = 'gameover';
        winner = 'red';
        contractEndMsg = 'O refém não sobreviveu ao resgate.';
      }
    } else if (contractRuntime.kind === 'defense') {
      const isRealtimeActive = prevState.rtTick !== undefined || prevState.rtElapsedSec !== undefined;
      const cratesAlive = (contractRuntime.defenseCrates ?? []).filter((c) => !c.destroyed).length;
      const targetSec = contractRuntime.surviveTargetSec ?? objectiveRuntime?.surviveTargetSec ?? 20;
      const elapsedSec = objectiveRuntime?.holdProgressSec ?? prevState.rtElapsedSec ?? 0;
      if (cratesAlive === 0) {
        phase = 'gameover';
        winner = 'red';
        contractEndMsg = 'Todas as caixas de suprimentos foram destruídas!';
      } else if (
        isRealtimeActive
          ? elapsedSec >= targetSec
          : (contractRuntime.surviveRounds && prevState.round > contractRuntime.surviveRounds) || !redAlive
      ) {
        phase = 'gameover';
        winner = 'blue';
        contractEndMsg = `Guarnição resistiu por ${Math.round(targetSec)} s! ${cratesAlive} caixa(s) intacta(s).`;
      }
    } else if (!redAlive) {
      phase = 'gameover';
      winner = 'blue';
    }
  } else if (objectiveRuntime?.id === 'endurance') {
    const targetSec = objectiveRuntime.surviveTargetSec ?? 60;
    if ((objectiveRuntime.holdProgressSec ?? 0) >= targetSec) {
      phase = 'gameover';
      winner = 'blue';
      contractEndMsg = `Resistência concluída! Esquadrão sobreviveu por ${Math.round(targetSec)} s.`;
    }
  } else if (!redAlive && !isRetreatOrEvacObj) {
    phase = 'gameover';
    winner = 'blue';
  }

  if (phase === 'gameover' && prevState.phase !== 'gameover') {
    sounds.push(winner === 'blue' ? 'victory' : 'defeat');
    logs.push({
      id: nextId('log'),
      timestamp: formatTimeNow(),
      round: prevState.round,
      actorName: 'Arauto da Arena',
      category: 'system',
      title: winner === 'blue' ? 'VITÓRIA DO ESQUADRÃO!' : 'DERROTA DO ESQUADRÃO!',
      summary: contractEndMsg ?? `Combate encerrado em ${(prevState.rtElapsedSec ?? 0).toFixed(1)} s.`,
    });
  }

  const nextState: GameState = {
    ...prevState,
    phase,
    winner,
    initiativeOrder,
    activeTurnIndex,
    grid,
    units,
    logs,
    stats,
    contractRuntime,
    objectiveRuntime,
    battleSeed: prevState.battleSeed,
    rngState: rngStateOverride ?? prevState.rngState,
  };

  if (phase === 'gameover' && nextState.objectiveRuntime && !nextState.objectiveRuntime.restrictionResults) {
    nextState.objectiveRuntime = {
      ...nextState.objectiveRuntime,
      restrictionResults: evaluateAllRestrictionsSummary(nextState),
    };
  }

  return {
    state: nextState,
    visuals,
    sounds,
    dicePopups,
  };
}

export function retreatFromContractCombat(prevState: GameState): ActionResolution {
  if (prevState.phase !== 'combat' || !prevState.contractRuntime?.canRetreat) {
    return { state: prevState, visuals: [], sounds: [], dicePopups: [] };
  }
  const units = cloneUnits(prevState.units);
  const grid = cloneGrid(prevState.grid);
  const stats = cloneStats(prevState.stats);
  const logs = [...prevState.logs];
  const contractRuntime = cloneContractRuntime(prevState.contractRuntime)!;

  // Count cargo currently carried by living blue heroes as extracted upon tactical retreat
  if (contractRuntime.kind === 'extraction') {
    let carried = 0;
    for (const u of units) {
      if (u.alive && u.team === 'blue' && !u.isEscortNpc && (u.cargoCarriedCount ?? 0) > 0) {
        carried += u.cargoCarriedCount ?? 0;
        u.cargoCarriedCount = 0;
        u.backpack = stripCargoFromBackpack(u.backpack ?? []);
        recomputeUnitOverload(u);
      }
    }
    contractRuntime.cargoExtracted = (contractRuntime.cargoExtracted ?? 0) + carried;
  }

  contractRuntime.retreated = true;

  let won = false;
  let summary = 'Esquadrão recuou taticamente da zona do contrato.';
  if (contractRuntime.kind === 'extraction') {
    won = (contractRuntime.cargoExtracted ?? 0) > 0;
    summary = won
      ? `Extração tática concluída com ${contractRuntime.cargoExtracted}/${contractRuntime.cargoTotal ?? 4} carga(s)!`
      : 'Esquadrão recuou sem nenhuma carga.';
  } else if (contractRuntime.kind === 'sabotage') {
    const allDestroyed = contractRuntime.sabotageUnitMode
      ? units.filter((u) => u.alive && u.isSabotageTarget).length === 0
      : Boolean(
          contractRuntime.sabotageTargets &&
            contractRuntime.sabotageTargets.length > 0 &&
            contractRuntime.sabotageTargets.every((t) => t.destroyed),
        );
    won = allDestroyed;
    summary = won
      ? 'Alvos sabotados e esquadrão recuou em segurança! MVP do Ato 0 enfraquecido.'
      : 'Recuo antes de concluir a sabotagem dos alvos.';
  } else if (contractRuntime.kind === 'escort' || contractRuntime.kind === 'rescue') {
    won = (contractRuntime.escortEscapedCount ?? 0) >= 1;
    summary = won
      ? `Recuo após garantir ${contractRuntime.escortEscapedCount} protegido(s) na Zona Segura.`
      : 'Recuo antes de salvar os protegidos.';
  }

  const winner: Team = won ? 'blue' : 'red';
  logs.push({
    id: nextId('log'),
    timestamp: formatTimeNow(),
    round: prevState.round,
    actorName: 'Ordem de Contrato',
    category: 'system',
    title: won ? 'EXTRAÇÃO / RECUO BEM-SUCEDIDO!' : 'RECUO TÁTICO',
    summary,
  });

  return {
    state: {
      ...prevState,
      phase: 'gameover',
      winner,
      grid,
      units,
      logs,
      stats,
      contractRuntime,
    },
    visuals: [],
    sounds: [won ? 'victory' : 'defeat'],
    dicePopups: [],
  };
}

// =====================================================================
// Real-Time 20 Hz Auto-Battler Engine Bridge Helpers
// =====================================================================

export function retreatFromCombat(prevState: GameState): ActionResolution {
  if (prevState.phase !== 'combat') {
    return { state: prevState, visuals: [], sounds: [], dicePopups: [] };
  }
  if (prevState.contractRuntime?.canRetreat) {
    return retreatFromContractCombat(prevState);
  }
  const units = cloneUnits(prevState.units);
  const grid = cloneGrid(prevState.grid);
  const stats = cloneStats(prevState.stats);
  const logs = [...prevState.logs];
  const contractRuntime = cloneContractRuntime(prevState.contractRuntime);
  if (contractRuntime) {
    contractRuntime.retreated = true;
  }
  logs.push({
    id: nextId('log'),
    timestamp: formatTimeNow(),
    round: prevState.round,
    actorName: 'Comando Tático',
    actorTeam: 'blue',
    category: 'system',
    title: 'FUGA TÁTICA DO ESQUADRÃO',
    summary: `O esquadrão recuou do campo de batalha no Ciclo ${prevState.round}.`,
  });
  return {
    state: {
      ...prevState,
      phase: 'gameover',
      winner: 'red',
      grid,
      units,
      logs,
      stats,
      contractRuntime,
    },
    visuals: [],
    sounds: ['defeat'],
    dicePopups: [],
  };
}

export function executeLiberateRescueCaptiveForUnit(
  prevState: GameState,
  actorId: string,
): ActionResolution {
  const captiveCheck = canLiberateAdjacentRescueCaptive(prevState, actorId);
  if (!captiveCheck) {
    return { state: prevState, visuals: [], sounds: [], dicePopups: [] };
  }
  const idx = prevState.initiativeOrder.indexOf(actorId);
  const patched: GameState =
    idx >= 0 ? { ...prevState, activeTurnIndex: idx } : prevState;
  return executeLiberateRescueCaptive(patched);
}

export function evaluateRealtimeTerritoriality(
  prevState: GameState,
  currentState: GameState,
): ActionResolution {
  if (currentState.phase !== 'combat') {
    return { state: currentState, visuals: [], sounds: [], dicePopups: [] };
  }
  const units = cloneUnits(currentState.units);
  const grid = currentState.grid;
  const logs = [...currentState.logs];
  const visuals: VisualEvent[] = [];
  const sounds: SoundEventType[] = [];
  const contractRuntime = cloneContractRuntime(currentState.contractRuntime);

  let changed = false;
  const beforeEngaged = units.map((u) => Boolean(u.territorialEngaged));
  const beforeAlarm = Boolean(contractRuntime?.rescueAlarmTriggered);

  if (contractRuntime?.kind === 'rescue' && !contractRuntime.rescueAlarmTriggered) {
    checkRescueTerritoryAlert(
      prevState,
      grid,
      units,
      contractRuntime,
      currentState.round,
      logs,
      visuals,
      sounds,
    );
  }
  checkPassiveVisionAlerts(units, contractRuntime, currentState.round, logs, visuals);

  if (Boolean(contractRuntime?.rescueAlarmTriggered) !== beforeAlarm) {
    changed = true;
  } else {
    for (let i = 0; i < units.length; i++) {
      if (Boolean(units[i].territorialEngaged) !== beforeEngaged[i]) {
        changed = true;
        break;
      }
    }
  }

  if (!changed) {
    return { state: currentState, visuals: [], sounds: [], dicePopups: [] };
  }

  return {
    state: {
      ...currentState,
      units,
      logs,
      contractRuntime,
    },
    visuals,
    sounds,
    dicePopups: [],
  };
}

export function executeRealtimeStepMove(
  prevState: GameState,
  unitId: string,
  toX: number,
  toZ: number,
): ActionResolution {
  if (prevState.phase !== 'combat') {
    return { state: prevState, visuals: [], sounds: [], dicePopups: [] };
  }
  const existing = prevState.units.find((u) => u.id === unitId && u.alive);
  if (!existing) {
    return { state: prevState, visuals: [], sounds: [], dicePopups: [] };
  }
  const units = cloneUnits(prevState.units);
  const grid = cloneGrid(prevState.grid);
  const stats = cloneStats(prevState.stats);
  const logs = [...prevState.logs];
  const visuals: VisualEvent[] = [];
  const sounds: SoundEventType[] = [];
  const contractRuntime = cloneContractRuntime(prevState.contractRuntime);

  const unit = units.find((u) => u.id === unitId && u.alive);
  if (!unit) {
    return { state: prevState, visuals: [], sounds: [], dicePopups: [] };
  }

  const dx = toX - unit.x;
  const dz = toZ - unit.z;
  if (dx !== 0 || dz !== 0) {
    unit.facing = Math.atan2(dx, dz);
  }
  unit.x = toX;
  unit.z = toZ;
  if (unit.rt) {
    unit.rt.worldX = toX;
    unit.rt.worldZ = toZ;
    unit.rt.isMoving = false;
    unit.rt.moveProgress = 0;
    unit.rt.reservedTile = null;
    unit.rt.passThroughWaypoints = undefined;
  }

  const steppedTile = grid[toZ]?.[toX];
  // Fire hazard entry damage
  if (
    steppedTile &&
    (steppedTile.fireTurns ?? 0) > 0 &&
    !unit.canFly &&
    !isUnitUntargetable(unit)
  ) {
    const firePreRd = Math.round(5 * getElementMultiplier('Fogo', unit.element));
    const fireRes = applyRdWithMinimumFloor(firePreRd, unit.magicRd);
    if (fireRes.finalDamage > 0) {
      const hpBefore = unit.hp;
      const wasAlive = unit.alive;
      unit.hp = Math.max(0, unit.hp - fireRes.finalDamage);
      if (unit.hp === 0) {
        unit.alive = false;
        if (unit.team === 'blue') stats.blueDeaths = (stats.blueDeaths ?? 0) + 1;
      }
      recordDamageSummary(
        stats,
        null,
        unit,
        fireRes.finalDamage,
        hpBefore - unit.hp,
        fireRes.mitigated,
        'magic',
        wasAlive,
      );
      sounds.push('hazard_trigger');
      visuals.push({
        id: nextId('vfx'),
        type: 'floating_text',
        to: { x: toX, z: toZ },
        color: '#fb923c',
        text: `-${fireRes.finalDamage} Fogo`,
      });
      if (!unit.alive) {
        handleSlainUnitPassive(unit, grid, units, prevState.mapSize, prevState.round, logs, visuals, sounds, stats);
      }
    }
  }

  // Passive vision check on arrival
  if (unit.alive) {
    checkPassiveVisionAlerts(units, contractRuntime, prevState.round, logs, visuals);

    if (unit.team === 'blue' && !unit.isEscortNpc && contractRuntime) {
      // Extraction cargo pickup & safe zone banking
      if (contractRuntime.kind === 'extraction' && contractRuntime.cargoNodes) {
        const node = contractRuntime.cargoNodes.find(
          (n) => !n.collected && !n.destroyed && n.x === toX && n.z === toZ,
        );
        if (node) {
          node.collected = true;
          node.carriedByUnitId = unit.id;
          unit.backpack = addCargoToBackpack(unit.backpack ?? [], node.id, node.label);
          unit.cargoCarriedCount = (unit.cargoCarriedCount ?? 0) + 1;
          recomputeUnitOverload(unit);
          if (contractRuntime.firstCargoCollectedRound === undefined) {
            contractRuntime.firstCargoCollectedRound = prevState.round;
            if (
              contractRuntime.reinforcementTriggerMode === 'after_first_cargo' &&
              contractRuntime.nextReinforcementRound === undefined
            ) {
              contractRuntime.nextReinforcementRound =
                prevState.round + (contractRuntime.reinforcementInterval ?? 2);
            }
          }
          sounds.push('buff');
          visuals.push({
            id: nextId('vfx'),
            type: 'floating_text',
            to: { x: toX, z: toZ },
            color: '#fbbf24',
            text: 'MINÉRIO COLETADO!',
          });
          logs.push({
            id: nextId('log'),
            timestamp: formatTimeNow(),
            round: prevState.round,
            actorId: unit.id,
            actorName: unit.name,
            actorTeam: unit.team,
            actorClass: unit.unitClass,
            category: 'system',
            title: `${unit.name} recolheu ${node.label}!`,
            summary: 'Leve a carga até a Zona Segura para extrair.',
          });
        }

        const onSafeZone = contractRuntime.safeZoneTiles.some(
          (t) => t.x === toX && t.z === toZ,
        );
        if (onSafeZone && (unit.cargoCarriedCount ?? 0) > 0) {
          const delivered = unit.cargoCarriedCount ?? 0;
          contractRuntime.cargoExtracted = (contractRuntime.cargoExtracted ?? 0) + delivered;
          unit.cargoCarriedCount = 0;
          unit.backpack = stripCargoFromBackpack(unit.backpack ?? []);
          recomputeUnitOverload(unit);
          sounds.push('victory');
          visuals.push({
            id: nextId('vfx'),
            type: 'floating_text',
            to: { x: toX, z: toZ },
            color: '#34d399',
            text: `+${delivered} CARGA EXTRAÍDA!`,
            subtext: `${contractRuntime.cargoExtracted}/${contractRuntime.cargoTotal ?? 4}`,
          });
          logs.push({
            id: nextId('log'),
            timestamp: formatTimeNow(),
            round: prevState.round,
            actorId: unit.id,
            actorName: unit.name,
            actorTeam: unit.team,
            actorClass: unit.unitClass,
            category: 'system',
            title: `${unit.name} entregou ${delivered} carga(s) na Zona Segura!`,
            summary: `Total extraído: ${contractRuntime.cargoExtracted}/${contractRuntime.cargoTotal ?? 4}.`,
          });
        }
      }
    } else if (
      unit.team === 'blue' &&
      unit.isEscortNpc &&
      contractRuntime &&
      (contractRuntime.kind === 'escort' || (contractRuntime.kind === 'rescue' && unit.npcRescued))
    ) {
      const reachedSafeZone = contractRuntime.safeZoneTiles.some(
        (t) => t.x === toX && t.z === toZ,
      );
      if (reachedSafeZone) {
        if (contractRuntime.kind === 'rescue') {
          contractRuntime.rescuedNpcHpRatio = Number((unit.hp / Math.max(1, unit.maxHp)).toFixed(3));
        }
        unit.alive = false;
        unit.npcEscaped = true;
        contractRuntime.escortEscapedCount = (contractRuntime.escortEscapedCount ?? 0) + 1;
        contractRuntime.escortEscaped = contractRuntime.escortEscapedCount;
        sounds.push('victory');
        visuals.push({
          id: nextId('vfx'),
          type: 'floating_text',
          to: { x: toX, z: toZ },
          color: '#34d399',
          text: 'A SALVO!',
          subtext: unit.name,
        });
        logs.push({
          id: nextId('log'),
          timestamp: formatTimeNow(),
          round: prevState.round,
          actorId: unit.id,
          actorName: unit.name,
          actorTeam: 'blue',
          actorClass: 'combatant',
          category: 'system',
          title: `${unit.name} alcançou a Zona Segura!`,
          summary: `Protegido salvo (${contractRuntime.escortEscapedCount}/${contractRuntime.escortTotal ?? 1}).`,
        });
      }
    }
  }

  return finalizeState(prevState, grid, units, logs, stats, visuals, sounds, [], contractRuntime);
}

/**
 * Advances one logical 4.0-second round cycle (80 ticks at 20 Hz):
 * decrements tile hazards & unit status turns, applies DoTs & passive HP/PM regen,
 * triggers reinforcement waves & metamorphosis, and checks round-based contract timers.
 */
export function advanceRealtimeRoundCycle(prevState: GameState): ActionResolution {
  if (prevState.phase !== 'combat') {
    return { state: prevState, visuals: [], sounds: [], dicePopups: [] };
  }

  const nextRound = prevState.round + 1;
  const units = cloneUnits(prevState.units);
  const grid = cloneGrid(prevState.grid);
  const stats = cloneStats(prevState.stats);
  stats.rounds = nextRound;
  const logs = [...prevState.logs];
  const visuals: VisualEvent[] = [];
  const sounds: SoundEventType[] = [];
  const contractRuntime = cloneContractRuntime(prevState.contractRuntime);

  // 1. Decrement tile hazards & barriers
  for (let z = 0; z < grid.length; z++) {
    for (let x = 0; x < grid[z].length; x++) {
      const t = grid[z][x];
      if ((t.fireTurns ?? 0) > 0) t.fireTurns = Math.max(0, (t.fireTurns ?? 1) - 1);
      if ((t.tempPillarTurns ?? 0) > 0) t.tempPillarTurns = Math.max(0, (t.tempPillarTurns ?? 1) - 1);
      if ((t.sacredBarrierTurns ?? 0) > 0) {
        t.sacredBarrierTurns = Math.max(0, (t.sacredBarrierTurns ?? 1) - 1);
        if (t.sacredBarrierTurns === 0) t.sacredBarrierTeam = undefined;
      }
      if ((t.magicNullifyZoneTurns ?? 0) > 0) {
        t.magicNullifyZoneTurns = Math.max(0, (t.magicNullifyZoneTurns ?? 1) - 1);
        if (t.magicNullifyZoneTurns === 0) t.magicNullifyZoneTeam = undefined;
      }
    }
  }

  // 2. Legacy contract reinforcement waves (skipped when exact real-time second timers are active)
  if (
    contractRuntime &&
    !contractRuntime.reinforcementTimesSec &&
    !contractRuntime.reinforcementIntervalSec
  ) {
    const triggerMode = contractRuntime.reinforcementTriggerMode;
    let shouldSpawnWave = false;
    if (triggerMode === 'scheduled_rounds') {
      shouldSpawnWave = Boolean(
        contractRuntime.reinforcementScheduledRounds?.includes(nextRound),
      );
    } else if (triggerMode === 'after_first_cargo') {
      shouldSpawnWave = Boolean(
        contractRuntime.firstCargoCollectedRound !== undefined &&
          contractRuntime.nextReinforcementRound !== undefined &&
          nextRound >= contractRuntime.nextReinforcementRound,
      );
    } else if (triggerMode === 'after_alarm') {
      shouldSpawnWave = Boolean(
        contractRuntime.rescueAlarmTriggered &&
          contractRuntime.nextReinforcementRound !== undefined &&
          nextRound >= contractRuntime.nextReinforcementRound,
      );
    } else {
      shouldSpawnWave = Boolean(
        contractRuntime.nextReinforcementRound !== undefined &&
          nextRound >= contractRuntime.nextReinforcementRound &&
          (contractRuntime.kind !== 'rescue' || Boolean(contractRuntime.rescueAlarmTriggered)),
      );
    }

    const aliveRedCount = units.filter((u) => u.alive && u.team === 'red').length;
    const redCap = 9;
    if (shouldSpawnWave && aliveRedCount < redCap) {
      const nextNum = (contractRuntime.reinforcementsSpawned ?? 0) + 1;
      const spawnedWave = spawnContractReinforcementWave(
        grid,
        units,
        nextRound,
        nextNum,
        contractRuntime,
        redCap - aliveRedCount,
      );
      if (spawnedWave.length > 0) {
        units.push(...spawnedWave);
        contractRuntime.reinforcementsSpawned =
          (contractRuntime.reinforcementsSpawned ?? 0) + spawnedWave.length;
        if (triggerMode !== 'scheduled_rounds') {
          contractRuntime.nextReinforcementRound =
            nextRound + (contractRuntime.reinforcementInterval ?? 2);
        }
        sounds.push('summon');
        for (const reinf of spawnedWave) {
          visuals.push({
            id: nextId('vfx'),
            type: 'floating_text',
            to: { x: reinf.x, z: reinf.z },
            color: '#ef4444',
            text: 'REFORÇO!',
            subtext: reinf.name,
          });
        }
        logs.push({
          id: nextId('log'),
          timestamp: formatTimeNow(),
          round: nextRound,
          actorId: spawnedWave[0].id,
          actorName: spawnedWave.map((w) => w.name).join(', '),
          actorTeam: 'red',
          actorClass: spawnedWave[0].unitClass,
          category: 'system',
          title:
            spawnedWave.length > 1
              ? `Onda de reforços entrou (${spawnedWave.length} inimigos)!`
              : `Reforço inimigo entrou: ${spawnedWave[0].name}!`,
          summary: `Ciclo ${nextRound}: ${spawnedWave.map((w) => w.name).join(' · ')}.`,
        });
      }
    }
  }

  // 3. Metamorphosis & timed summon expiry + per-unit 4s cycle upkeep (status decay, regen, DoTs)
  for (const u of units) {
    if (!u.alive) continue;

    // Timed summon expiry
    if (u.summonTurnsRemaining !== undefined) {
      u.summonTurnsRemaining -= 1;
      if (u.summonTurnsRemaining <= 0) {
        u.alive = false;
        u.hp = 0;
        visuals.push({
          id: nextId('vfx'),
          type: 'floating_text',
          to: { x: u.x, z: u.z },
          color: '#94a3b8',
          text: 'DISSIPADO',
        });
        continue;
      }
    }

    // Metamorphosis (e.g. Pupa -> Chonchon after 4 cycles)
    if (u.metamorphosisTarget) {
      u.metamorphosisRoundsAlive = (u.metamorphosisRoundsAlive ?? 0) + 1;
      const targetRound = (u.metamorphosisAfterRounds ?? 4) + 1;
      if (nextRound >= targetRound) {
        const evoSub = MONSTER_SUBCLASSES[u.metamorphosisTarget];
        if (evoSub) {
          const oldName = u.name;
          const evoHp = Math.max(20, Math.round(evoSub.maxHp));
          u.monsterSubclass = evoSub.id;
          u.unitClass = evoSub.familyId;
          u.name = `${evoSub.name} (Eclodido)`;
          u.maxHp = evoHp;
          u.hp = evoHp;
          u.pm = evoSub.maxPm;
          u.maxPm = evoSub.maxPm;
          u.physicalRd = evoSub.physicalRd;
          u.magicRd = evoSub.magicRd;
          u.baseFlee = evoSub.baseFlee;
          u.speed = evoSub.speed;
          u.attackDcBonus = evoSub.attackDc - BASE_ATTACK_DC;
          u.weaponRange = evoSub.range;
          u.isRangedWeapon = evoSub.isRanged;
          u.element = evoSub.element;
          const evoDerived = deriveBestiaryCanonicalStats(evoSub);
          u.attributes = { ...evoSub.attributes, SOR: evoSub.attributes.SOR ?? evoDerived.sor };
          u.def = evoDerived.def;
          u.defm = evoDerived.defm;
          u.physicalRd = evoDerived.rd;
          u.magicRd = evoDerived.rd;
          u.baseFlee = Math.max(
            0,
            evoDerived.flee +
              getArchetypeFleeTrait(getEnemyArchetypeIdForSpecies(evoSub.id, evoSub), Boolean(u.isBoss)),
          );
          u.accuracy = evoDerived.accuracy;
          u.atk = evoDerived.atk;
          u.matk = evoDerived.matk;
          u.perfectDodge = computeCanonicalPerfectDodgePct(u.attributes.SOR, 0, 0);
          u.canFly = evoSub.canFly;
          u.aiProfile = evoSub.aiProfile;
          u.territorialEngaged = true;
          u.metamorphosisTarget = undefined;
          u.metamorphosisAfterRounds = undefined;
          u.cooldowns = {};
          if (u.rt) u.rt.skillCooldownsSec = {};
          sounds.push('buff');
          visuals.push({
            id: nextId('vfx'),
            type: 'floating_text',
            to: { x: u.x, z: u.z },
            color: '#34d399',
            text: 'METAMORFOSE!',
            subtext: `${evoSub.name} (${evoHp} PV)`,
          });
          logs.push({
            id: nextId('log'),
            timestamp: formatTimeNow(),
            round: nextRound,
            actorId: u.id,
            actorName: oldName,
            actorTeam: u.team,
            actorClass: u.unitClass,
            category: 'synergy',
            title: `Metamorfose Latente — ${oldName} eclodiu!`,
            summary: `Transformou-se em ${evoSub.name} com ${evoHp} PV!`,
          });
        }
      }
    }

    // Reset per-cycle flags & tick down turn-based statuses (1 cycle = 4.0s)
    u.usedBasicAttackThisTurn = false;
    u.usedSkillThisTurn = false;
    u.usedMonsterSpecialSkillThisTurn = false;
    u.usedMonsterActionThisTurn = false;
    u.usedConsumableThisTurn = false;
    u.status.prone = false;
    u.status.preparedReaction = false;

    const dec = (val?: number) => (val && val > 0 ? val - 1 : 0);
    if ((u.acrobaticLeapCooldownLeft ?? 0) > 0) u.acrobaticLeapCooldownLeft = dec(u.acrobaticLeapCooldownLeft);
    if ((u.hallucinationTeleportCooldownLeft ?? 0) > 0) u.hallucinationTeleportCooldownLeft = dec(u.hallucinationTeleportCooldownLeft);
    if ((u.status.cocoonTurns ?? 0) > 0) {
      u.status.cocoonTurns = dec(u.status.cocoonTurns);
      if (u.status.cocoonTurns === 0) u.status.cocoonRdBonus = 0;
    }
    if (u.status.dodgingTurns > 0) {
      u.status.dodgingTurns = dec(u.status.dodgingTurns);
      if (u.status.dodgingTurns === 0) u.status.dodgeFleeAmount = 0;
    }
    u.status.bulwarkTurns = dec(u.status.bulwarkTurns);
    u.status.unyieldingTurns = dec(u.status.unyieldingTurns);
    u.status.guardStanceTurns = dec(u.status.guardStanceTurns);
    u.status.shieldBlockActive = false;
    u.status.fortressTurns = dec(u.status.fortressTurns);
    u.status.riposteTurns = dec(u.status.riposteTurns);
    u.status.agileRetreatTurns = dec(u.status.agileRetreatTurns);
    u.status.camouflagedTurns = dec(u.status.camouflagedTurns);
    u.status.blessedTurns = dec(u.status.blessedTurns);
    if (u.status.markedTurns > 0) {
      u.status.markedTurns = dec(u.status.markedTurns);
      if (u.status.markedTurns === 0) u.status.markedByUnitId = null;
    }
    u.status.hiddenTurns = dec(u.status.hiddenTurns);
    if (u.status.vigorTurns > 0) {
      u.status.vigorTurns = dec(u.status.vigorTurns);
      if (u.status.vigorTurns === 0) u.status.vigorRdBonus = 0;
    }
    if (u.status.magicShieldTurns > 0) {
      u.status.magicShieldTurns = dec(u.status.magicShieldTurns);
      if (u.status.magicShieldTurns === 0) u.status.magicShieldRdBonus = 0;
    }
    if (u.status.concentrateTurns > 0) {
      u.status.concentrateTurns = dec(u.status.concentrateTurns);
      if (u.status.concentrateTurns === 0) u.status.concentrateBonus = 0;
    }
    if (u.status.blessingTurns > 0) {
      u.status.blessingTurns = dec(u.status.blessingTurns);
      if (u.status.blessingTurns === 0) u.status.blessingBonus = 0;
    }
    if (u.status.agiUpTurns > 0) {
      u.status.agiUpTurns = dec(u.status.agiUpTurns);
      if (u.status.agiUpTurns === 0) u.status.agiUpBonus = 0;
    }
    if (u.status.warcryTurns > 0) {
      u.status.warcryTurns = dec(u.status.warcryTurns);
      if (u.status.warcryTurns === 0) {
        u.status.warcryForBonus = 0;
        u.status.warcryDmgBonus = 0;
      }
    }
    if (u.status.coinFlipTurns > 0) {
      u.status.coinFlipTurns = dec(u.status.coinFlipTurns);
      if (u.status.coinFlipTurns === 0) {
        u.status.coinFlipFlee = 0;
        u.status.coinFlipDmg = 0;
      }
    }
    if (u.status.tempImbueTurns > 0) {
      u.status.tempImbueTurns = dec(u.status.tempImbueTurns);
      if (u.status.tempImbueTurns === 0) {
        u.status.tempImbueElement = undefined;
        u.status.tempImbueBonusDmg = 0;
      }
    }
    u.status.wardBarrierTurns = dec(u.status.wardBarrierTurns);
    if ((u.status.blockRdTurns ?? 0) > 0) {
      u.status.blockRdTurns = dec(u.status.blockRdTurns);
      if (u.status.blockRdTurns === 0) {
        u.status.blockRdBonus = 0;
        u.status.blockPhysicalOnly = false;
      }
    }
    if ((u.status.meleeReflectTurns ?? 0) > 0) {
      u.status.meleeReflectTurns = dec(u.status.meleeReflectTurns);
      if (u.status.meleeReflectTurns === 0) u.status.meleeReflectPct = 0;
    }
    if ((u.status.assumptioTurns ?? 0) > 0) {
      u.status.assumptioTurns = dec(u.status.assumptioTurns);
      if (u.status.assumptioTurns === 0) u.status.assumptioReductionPct = 0;
    }

    // Debuffs
    u.status.slowedTurns = dec(u.status.slowedTurns);
    if (u.status.blindTurns > 0) {
      u.status.blindTurns = dec(u.status.blindTurns);
      if (u.status.blindTurns === 0) u.status.blindDcPenalty = 0;
    }
    if (u.status.sandBlindTurns > 0) {
      u.status.sandBlindTurns = dec(u.status.sandBlindTurns);
      if (u.status.sandBlindTurns === 0) u.status.sandDcPenalty = 0;
    }
    u.status.rootedTurns = dec(u.status.rootedTurns);
    u.status.fearedTurns = dec(u.status.fearedTurns);
    u.status.stunnedTurns = dec(u.status.stunnedTurns);
    u.status.asleepTurns = dec(u.status.asleepTurns);
    u.status.silencedTurns = dec(u.status.silencedTurns);
    u.status.paralyzedTurns = dec(u.status.paralyzedTurns);
    u.status.petrifiedTurns = dec(u.status.petrifiedTurns);
    if (u.status.disarmedTurns > 0) {
      u.status.disarmedTurns = dec(u.status.disarmedTurns);
      if (u.status.disarmedTurns === 0) u.status.disarmDcAmount = 0;
    }
    u.status.shieldStrippedTurns = dec(u.status.shieldStrippedTurns);
    if (u.status.statDebuffTurns > 0) {
      u.status.statDebuffTurns = dec(u.status.statDebuffTurns);
      if (u.status.statDebuffTurns === 0) u.status.statDebuffAmount = 0;
    }
    if (u.status.agiDownTurns > 0) {
      u.status.agiDownTurns = dec(u.status.agiDownTurns);
      if (u.status.agiDownTurns === 0) {
        u.status.agiDownMove = 0;
        u.status.agiDownFlee = 0;
      }
    }
    if (u.status.tauntTurns > 0) {
      u.status.tauntTurns = dec(u.status.tauntTurns);
      if (u.status.tauntTurns === 0) {
        u.status.tauntedByUnitId = null;
        u.status.provokedRdPenalty = 0;
      }
    }
    u.status.viscousTurns = dec(u.status.viscousTurns);
    u.status.rotTurns = dec(u.status.rotTurns);
    if ((u.status.corrodedRdTurns ?? 0) > 0) {
      u.status.corrodedRdTurns = dec(u.status.corrodedRdTurns);
      if (u.status.corrodedRdTurns === 0) u.status.corrodedRdAmount = 0;
    }
    if ((u.status.evasionDebuffTurns ?? 0) > 0) {
      u.status.evasionDebuffTurns = dec(u.status.evasionDebuffTurns);
      if (u.status.evasionDebuffTurns === 0) u.status.evasionDebuffAmount = 0;
    }

    // Passive HP & PM regeneration per 4s cycle
    if (!u.isMonster && u.alive) {
      const hpRecLvl = getSkillLevel(u.skills, 'swordsman_hp_recovery');
      const skillRegenPct = hpRecLvl > 0 ? ([0.02, 0.04, 0.06][hpRecLvl - 1] ?? 0.02) : 0;
      const skillRegen =
        skillRegenPct > 0 ? Math.max(1, Math.round(u.maxHp * skillRegenPct)) : 0;
      const gearRegen = u.passiveHpRegenPerRound ?? 0;
      const totalRegen = applyRotHealingModifier(u, skillRegen + gearRegen);
      if (totalRegen > 0 && u.hp < u.maxHp) {
        const before = u.hp;
        u.hp = Math.min(u.maxHp, u.hp + totalRegen);
        const gained = u.hp - before;
        if (gained > 0) {
          if (u.team === 'blue') stats.blueHealingDone += gained;
          else stats.redHealingDone += gained;
          recordHealSummary(stats, u, u, gained);
          visuals.push({
            id: nextId('vfx'),
            type: 'floating_text',
            to: { x: u.x, z: u.z },
            color: '#34d399',
            text: `+${gained} PV`,
          });
        }
      }
      const spRecLvl = getSkillLevel(u.skills, 'mage_sp_recovery');
      const basePmCycle = 1 + spRecLvl;
      if (u.pm < u.maxPm) {
        u.pm = Math.min(u.maxPm, u.pm + basePmCycle);
      }
    } else if (u.isMonster && u.alive && u.pm < u.maxPm) {
      u.pm = Math.min(u.maxPm, u.pm + 1);
    }

    // Profane Throne dark regen
    const tileUnder = grid[u.z]?.[u.x];
    if (tileUnder?.terrainEffect === 'profane_throne' && (u.element === 'Sombrio' || u.isBoss)) {
      if (u.isBoss) stats.bossTurnsOnThrone = (stats.bossTurnsOnThrone ?? 0) + 1;
      const effHeal = applyRotHealingModifier(u, 24);
      const before = u.hp;
      u.hp = Math.min(u.maxHp, u.hp + effHeal);
      const gained = u.hp - before;
      if (gained > 0) {
        if (u.team === 'blue') stats.blueHealingDone += gained;
        else stats.redHealingDone += gained;
        recordHealSummary(stats, null, u, gained);
        visuals.push({
          id: nextId('vfx'),
          type: 'floating_text',
          to: { x: u.x, z: u.z },
          color: '#c084fc',
          text: `+${gained} PV Trono`,
        });
      }
    }

    // Ongoing DoT damage (Bleed, Poison, Burn, Fire tile)
    const standingOnFire =
      !isUnitUntargetable(u) && (tileUnder?.fireTurns ?? 0) > 0 && !u.canFly;
    const firePreRd = standingOnFire
      ? Math.round(6 * getElementMultiplier('Fogo', u.element))
      : 0;
    const fireRes = standingOnFire
      ? applyRdWithMinimumFloor(firePreRd, u.magicRd)
      : { finalDamage: 0, mitigated: 0 };
    const bleedTick =
      !isUnitUntargetable(u) && u.status.bleedTurns > 0
        ? Math.max(1, Math.round((u.status.bleedDamage || 6) * GLOBAL_DAMAGE_MULTIPLIER))
        : 0;
    const poisonTick =
      !isUnitUntargetable(u) && u.status.poisonTurns > 0
        ? Math.max(1, Math.round((u.status.poisonDamage || 8) * GLOBAL_DAMAGE_MULTIPLIER))
        : 0;
    const burnTick =
      !isUnitUntargetable(u) && u.status.burnTurns > 0
        ? Math.max(1, Math.round((u.status.burnDamage || 6) * GLOBAL_DAMAGE_MULTIPLIER))
        : 0;
    const dotTotal = bleedTick + poisonTick + burnTick + fireRes.finalDamage;
    u.status.bleedTurns = dec(u.status.bleedTurns);
    u.status.poisonTurns = dec(u.status.poisonTurns);
    u.status.burnTurns = dec(u.status.burnTurns);

    if (dotTotal > 0) {
      const hpBefore = u.hp;
      const wasAlive = u.alive;
      u.hp = Math.max(0, u.hp - dotTotal);
      if (u.hp === 0) {
        u.alive = false;
        if (u.team === 'blue') stats.blueDeaths = (stats.blueDeaths ?? 0) + 1;
      }
      recordDamageSummary(
        stats,
        null,
        u,
        dotTotal,
        hpBefore - u.hp,
        fireRes.mitigated,
        fireRes.mitigated > 0 ? 'magic' : 'physical',
        wasAlive,
      );
      const statusDotTotal = bleedTick + poisonTick + burnTick;
      if (statusDotTotal > 0) {
        visuals.push({
          id: nextId('vfx'),
          type: 'floating_text',
          to: { x: u.x, z: u.z },
          color: '#c084fc',
          text: `-${statusDotTotal}`,
          subtext: 'Status',
        });
      }
      if (fireRes.finalDamage > 0) {
        visuals.push({
          id: nextId('vfx'),
          type: 'floating_text',
          to: { x: u.x, z: u.z },
          color: '#ff4554',
          text: `-${fireRes.finalDamage}`,
        });
      }
      if (!u.alive) {
        handleSlainUnitPassive(u, grid, units, prevState.mapSize, nextRound, logs, visuals, sounds, stats);
      }
    }
  }

  return finalizeState(
    { ...prevState, round: nextRound },
    grid,
    units,
    logs,
    stats,
    visuals,
    sounds,
    [],
    contractRuntime,
  );
}

