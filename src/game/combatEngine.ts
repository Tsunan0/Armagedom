import { computeDerivedUnitStats } from './classes';
import { getElementMultiplier } from './elements';
import {
  AMULETS,
  ARMORS,
  createDefaultUnitDraft,
  getActiveProficiencyCategoriesForLoadout,
  OFF_HAND_ITEMS,
  sanitizeLoadoutForCombatant,
} from './equipment';
import { getConnectedFloorTiles, getSpawnZones, isPassableObstacle } from './mapGenerator';
import {
  getArchetypeDisplayName,
  getDefaultSubclassForFamily,
  getUnitSkillById,
  isMonsterArchetype,
  MONSTER_SUBCLASSES,
  pickRandomSubclassForFamily,
} from './monsters';
import {
  computeReachableTiles,
  evaluateLineOfSightAndCover,
  getLineCoords,
  gridDistance,
  isAdjacentToCover,
  isFlankingTarget,
  isTileOccupiedByUnit,
  isTilePassable,
  reconstructPath,
} from './pathfinding';
import {
  getActiveLevel4Passives,
  Level4PassiveId,
} from './proficiencies';
import { RACE_DEFINITIONS } from './races';
import {
  AptitudeId,
  AttributeKey,
  CombatLogEntry,
  CombatUnit,
  ConsumableId,
  DamagePart,
  DiceBonusItem,
  DicePopupEvent,
  ElementType,
  GameState,
  GridCoord,
  InvertedDodgeBreakdown,
  MapSize,
  MatchStats,
  MonsterFamilyId,
  MonsterSubclassId,
  ProficiencyCategoryId,
  SkillDefinition,
  SkillPreview,
  SoundEventType,
  SpawnMode,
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

export function sumDice(rolls: number[]): number {
  return rolls.reduce((a, b) => a + b, 0);
}

export interface ActionResolution {
  state: GameState;
  visuals: VisualEvent[];
  sounds: SoundEventType[];
  dicePopups: DicePopupEvent[];
  movePath?: GridCoord[];
}

export function createInitialStats(units: CombatUnit[] = []): MatchStats {
  const unitSummaries: Record<string, UnitCombatSummary> = {};
  for (const u of units) {
    unitSummaries[u.id] = {
      unitId: u.id,
      draftId: u.draftId,
      name: u.name,
      team: u.team,
      aptitude: u.aptitude,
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
      aptitude: unit.aptitude,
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
  };
}

export function hasLevel4Passive(
  unit: CombatUnit,
  passiveId: Level4PassiveId,
): boolean {
  if (unit.isMonster) return false;
  const activeCats = getActiveProficiencyCategoriesForLoadout(unit.loadout);
  return getActiveLevel4Passives(activeCats, unit.proficiencies).some(
    (p) => p.id === passiveId,
  );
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
    s.rootedTurns > 0 ||
    s.slowedTurns > 0 ||
    s.fearedTurns > 0 ||
    s.prone ||
    s.disarmedTurns > 0 ||
    s.statDebuffTurns > 0 ||
    s.viscousTurns > 0
  );
}

function getEffectiveAttr(unit: CombatUnit, key: AttributeKey): number {
  const base = unit.attributes[key];
  if ((key === 'FOR' || key === 'DEX') && unit.status.statDebuffTurns > 0) {
    return Math.max(0, base - (unit.status.statDebuffAmount || 2));
  }
  return base;
}

export function getActiveUnit(state: GameState): CombatUnit | undefined {
  if (state.phase !== 'combat' || state.initiativeOrder.length === 0) return undefined;
  const activeId = state.initiativeOrder[state.activeTurnIndex];
  return state.units.find((u) => u.id === activeId && u.alive);
}

export function getEffectiveSpeed(unit: CombatUnit): number {
  if (
    unit.status.rootedTurns > 0 ||
    unit.status.paralyzedTurns > 0 ||
    unit.status.petrifiedTurns > 0
  ) {
    return 0;
  }
  const passiveBonus = hasLevel4Passive(unit, 'passos_silenciosos') ? 1 : 0;
  const rawSpeed = unit.speed + passiveBonus;
  return unit.status.slowedTurns > 0
    ? Math.max(1, Math.floor(rawSpeed / 2))
    : rawSpeed;
}

export function getAvailableMoveTiles(unit: CombatUnit): number {
  if (
    unit.status.rootedTurns > 0 ||
    unit.status.paralyzedTurns > 0 ||
    unit.status.petrifiedTurns > 0
  ) {
    return 0;
  }
  const freeTiles = unit.freeMoveAvailable ? getEffectiveSpeed(unit) : 0;
  return freeTiles + unit.moveTilesLeft;
}

export function getEffectiveSkillRange(
  attacker: CombatUnit,
  skill: SkillDefinition,
): number {
  let range = skill.useWeaponRange ? attacker.weaponRange : skill.range;
  if (skill.id === 'rw_quick_shot') {
    range = Math.max(2, range - 2);
  }
  if (
    skill.proficiencyCategory === 'ranged_weapons' &&
    hasLevel4Passive(attacker, 'olho_de_aguia')
  ) {
    range += 2;
  }
  return range;
}

export function getEffectiveSkillElement(
  attacker: CombatUnit,
  skill: SkillDefinition,
): ElementType {
  if (skill.id === 'ea_arcane_bolt' && !attacker.isMonster) {
    return AMULETS[attacker.loadout.amulet].elementalAffinity ?? 'Neutro';
  }
  if (skill.id === 'ea_elemental_burst' && !attacker.isMonster) {
    const amul = AMULETS[attacker.loadout.amulet].elementalAffinity;
    if (amul === 'Fogo' || attacker.element === 'Fogo') return 'Fogo';
    if (amul === 'Terra' || attacker.element === 'Terra') return 'Terra';
    if (amul === 'Água' || attacker.element === 'Água') return 'Água';
    return 'Vento';
  }
  if (
    !attacker.isMonster &&
    skill.damageKind === 'physical' &&
    (!skill.element || skill.element === 'Neutro') &&
    attacker.loadout.imbuedElement
  ) {
    return attacker.loadout.imbuedElement;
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

export function applyRdWithMinimumFloor(
  afterElem: number,
  effectiveRd: number,
): { finalDamage: number; mitigated: number; minFloorApplied: boolean } {
  if (afterElem <= 0) {
    return { finalDamage: 0, mitigated: 0, minFloorApplied: false };
  }
  const floorDmg = Math.max(1, Math.ceil(afterElem * 0.2));
  const net = afterElem - effectiveRd;
  const finalDamage = Math.max(floorDmg, net);
  const mitigated = Math.max(0, afterElem - finalDamage);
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
      reasons.push('Fortaleza Inexpugnável (+16 RD Fís)');
    }
    if (unit.status.guardStanceTurns > 0) {
      bonus += 4;
      reasons.push('Postura Guardiã (+4 RD Fís)');
    }
    if (unit.status.shieldBlockActive) {
      bonus += 6;
      reasons.push('Bloquear com Escudo (+6 RD Fís)');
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

    if (hasLevel4Passive(unit, 'equilibrio_perfeito') && unit.hasShield) {
      bonus += 4;
      reasons.push('Equilíbrio Perfeito (+4 RD Escudo)');
    }
  } else if (unit.hasShield) {
    reasons.push('Quebra-Escudo ativo (sem bônus de escudo/postura)');
  }

  if (hasLevel4Passive(unit, 'armadura_de_rocha') && unit.pm > unit.maxPm * 0.5) {
    bonus += 4;
    reasons.push('Armadura de Rocha (+4 RD Fís)');
  }

  if (!unit.isMonster && unit.race === 'orc' && unit.hp < unit.maxHp * 0.5) {
    bonus += 2;
    reasons.push('Fúria Orc (+2 RD Fís)');
  }

  if (unit.physicalRdShred > 0) {
    bonus -= unit.physicalRdShred;
    reasons.push(`Armadura Rompida (-${unit.physicalRdShred} RD Fís)`);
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
      (u.hasShield || u.aptitude === 'vanguard' || u.monsterSubclass === 'orc_guardiao') &&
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
      (u.hasShield || u.aptitude === 'vanguard') &&
      (u.status.bulwarkTurns > 0 || u.status.fortressTurns > 0) &&
      gridDistance(u, unit) <= maxDist,
  );
}

interface RandomArchetypeSpec {
  classId: UnitClassId;
  aptitude?: AptitudeId;
  subclass?: MonsterSubclassId;
}

const FRONTLINE_MONSTER_POOL: RandomArchetypeSpec[] = [
  { classId: 'orc_monster', subclass: 'orc_devastador' },
  { classId: 'orc_monster', subclass: 'orc_berserker' },
  { classId: 'orc_monster', subclass: 'orc_guardiao' },
  { classId: 'orc_monster', subclass: 'orc_magma' },
  { classId: 'golem', subclass: 'golem_basalto' },
  { classId: 'golem', subclass: 'golem_granito' },
  { classId: 'golem', subclass: 'golem_magma' },
  { classId: 'golem', subclass: 'golem_vulcanico' },
  { classId: 'golem', subclass: 'golem_madeira' },
  { classId: 'skeleton', subclass: 'skeleton_combatente' },
  { classId: 'skeleton', subclass: 'skeleton_guardiao' },
  { classId: 'slime', subclass: 'slime_cauterizante' },
  { classId: 'slime', subclass: 'slime_caustico' },
  { classId: 'slime', subclass: 'slime_criogenico' },
];

const SKIRMISHER_RANGED_MONSTER_POOL: RandomArchetypeSpec[] = [
  { classId: 'goblin', subclass: 'goblin_salteador' },
  { classId: 'goblin', subclass: 'goblin_mineiro' },
  { classId: 'goblin', subclass: 'goblin_emboscador' },
  { classId: 'goblin', subclass: 'goblin_furtivo' },
  { classId: 'skeleton', subclass: 'skeleton_arqueiro' },
  { classId: 'harpy_specter', subclass: 'harpia_cacadora' },
  { classId: 'harpy_specter', subclass: 'harpia_voraz' },
  { classId: 'harpy_specter', subclass: 'harpia_vento_gelido' },
  { classId: 'harpy_specter', subclass: 'espectro_sombrio' },
  { classId: 'serpent', subclass: 'vibora_rochas' },
  { classId: 'wolf', subclass: 'lobo_nevasca' },
  { classId: 'wolf', subclass: 'lobo_cacador' },
  { classId: 'nomad', subclass: 'nomade_geada' },
];

const CASTER_CTRL_MONSTER_POOL: RandomArchetypeSpec[] = [
  { classId: 'goblin', subclass: 'goblin_piromaniaco' },
  { classId: 'skeleton', subclass: 'skeleton_necromante' },
  { classId: 'golem', subclass: 'golem_gelo' },
  { classId: 'salamander', subclass: 'salamandra_fogo' },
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
        return { classId: 'combatant', aptitude: Math.random() < 0.2 ? 'balanced' : 'vanguard' };
      }
      if (role === 'ranged') {
        return { classId: 'combatant', aptitude: 'scout' };
      }
      return {
        classId: 'combatant',
        aptitude: Math.random() < 0.5 ? 'sorcerer' : 'priest',
      };
    });
  };

  const blueSpecs = pickTeamSpecs();
  const redSpecs = pickTeamSpecs();

  const drafts: UnitCustomizationDraft[] = [];
  const materialize = (team: Team, specs: RandomArchetypeSpec[]) => {
    const teamLabel = team === 'blue' ? 'Azul' : 'Vermelho';
    const counts = new Map<string, number>();
    for (const s of specs) {
      const key = s.subclass ?? `${s.classId}_${s.aptitude ?? 'balanced'}`;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    const seen = new Map<string, number>();
    for (const s of specs) {
      const key = s.subclass ?? `${s.classId}_${s.aptitude ?? 'balanced'}`;
      const idx = (seen.get(key) ?? 0) + 1;
      seen.set(key, idx);
      const totalOfKind = counts.get(key) ?? 1;
      const suffix = totalOfKind > 1 ? ` ${idx}` : '';
      const baseName = s.subclass
        ? MONSTER_SUBCLASSES[s.subclass].name
        : getArchetypeDisplayName(s.classId, s.aptitude);
      const draft = createDefaultUnitDraft(
        team,
        s.classId,
        `${baseName}${suffix} (${teamLabel})`,
        true,
        {
          aptitude: s.aptitude,
          presetProficiencyLevel: 3,
        },
      );
      if (draft.isMonster && s.subclass) {
        draft.monsterSubclass = s.subclass;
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
): UnitCustomizationDraft[] {
  const drafts: UnitCustomizationDraft[] = [];
  const aptitudeCycle: AptitudeId[] = ['vanguard', 'scout', 'sorcerer', 'priest', 'balanced'];

  const buildTeam = (team: Team, slots: UnitClassId[]) => {
    const teamLabel = team === 'blue' ? 'Azul' : 'Vermelho';
    const counts = new Map<string, number>();
    let combatantIdx = 0;

    const planned = slots.map((cid) => {
      if (isMonsterArchetype(cid)) {
        const subId = randomized
          ? pickRandomSubclassForFamily(cid)
          : getDefaultSubclassForFamily(cid);
        return { cid, subId, apt: undefined as AptitudeId | undefined };
      }
      const apt = randomized ? undefined : aptitudeCycle[combatantIdx % aptitudeCycle.length];
      combatantIdx += 1;
      return { cid, subId: undefined as MonsterSubclassId | undefined, apt };
    });

    for (const item of planned) {
      const k = item.subId ?? `${item.cid}_${item.apt ?? 'rand'}`;
      counts.set(k, (counts.get(k) ?? 0) + 1);
    }
    const seen = new Map<string, number>();

    for (const item of planned) {
      const k = item.subId ?? `${item.cid}_${item.apt ?? 'rand'}`;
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
        const draft = createDefaultUnitDraft(
          team,
          item.cid,
          '',
          randomized,
          { aptitude: item.apt, presetProficiencyLevel: 3 },
        );
        const disp = getArchetypeDisplayName(item.cid, draft.aptitude);
        draft.label = `${disp}${suffix} (${teamLabel})`;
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
  },
): ActionResolution {
  const grid: TileData[][] = baseGrid.map((row) =>
    row.map((tile) => ({
      ...tile,
      destroyed: false,
      scorchMark: false,
      fireTurns: 0,
      tempPillarTurns: 0,
      obstacleHp: tile.maxObstacleHp,
    })),
  );

  const zones = getSpawnZones(mapSize);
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
      const initiative = sub.initMod + initRoll;

      const scaledMaxHp = draft.hpScale
        ? Math.max(24, Math.round(sub.maxHp * draft.hpScale))
        : sub.maxHp;
      const tierRdBonus = draft.rdBonus ?? 0;

      return {
        id: nextId(`unit_${draft.team}`),
        draftId: draft.draftId,
        name: draft.label,
        team: draft.team,
        unitClass: familyId,
        isMonster: true,
        monsterSubclass: subId,
        race: 'human',
        element: sub.element,
        equippedArmorName: sub.equippedArmorName,
        loadout: { ...draft.loadout },
        proficiencies: {},
        usedProficiencies: [],
        attributes: { ...sub.attributes },
        x: pos.x,
        z: pos.z,
        facing: draft.team === 'blue' ? Math.PI / 2 : -Math.PI / 2,
        hp: scaledMaxHp,
        maxHp: scaledMaxHp,
        pm: sub.maxPm,
        maxPm: sub.maxPm,
        physicalRd: sub.physicalRd + tierRdBonus,
        physicalRdShred: 0,
        magicRd: sub.magicRd + tierRdBonus,
        baseFlee: sub.baseFlee,
        speed: sub.speed,
        initMod: sub.initMod,
        initiative,
        initiativeRoll: initRoll,
        attackDcBonus: sub.attackDc - 13,
        weaponDamage: 0,
        magicGearDamage: 0,
        weaponRange: sub.range,
        isRangedWeapon: sub.isRanged,
        shieldRd: 0,
        hasDualWield: false,
        hasShield: false,
        hasFreeOffHand: false,
        isTwoHanded: false,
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
        isBoss: sub.isBoss,
        bossCounterOnCrit: sub.bossCounterOnCrit,
        alive: true,
        pa: 2,
        maxPa: 2,
        moveTilesLeft: 0,
        freeMoveAvailable: true,
        hasMovedThisTurn: false,
        movedTilesThisTurn: 0,
        usedConsumableThisTurn: false,
        cooldowns: {},
        status: createEmptyUnitStatus(),
      };
    }

    const cleanLoadout = sanitizeLoadoutForCombatant(draft.loadout);
    const derived = computeDerivedUnitStats(
      draft.aptitude,
      draft.race,
      cleanLoadout,
      draft.humanBonusAttrs,
      draft.baseAttributesOverride,
      options?.metaBonus,
    );
    const initiative = derived.initMod + initRoll;
    const firstRoundPa = 2 + RACE_DEFINITIONS[draft.race].firstRoundPaBonus;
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
      aptitude: draft.aptitude,
      isMonster: false,
      race: draft.race,
      humanBonusAttrs: draft.race === 'human' ? draft.humanBonusAttrs : undefined,
      element: cleanLoadout.armorElement ?? 'Neutro',
      loadout: { ...cleanLoadout },
      proficiencies: { ...draft.proficiencies },
      usedProficiencies: [],
      attributes: derived.attributes,
      x: pos.x,
      z: pos.z,
      facing: draft.team === 'blue' ? Math.PI / 2 : -Math.PI / 2,
      hp: initialHp,
      maxHp: derived.maxHp,
      pm: initialPm,
      maxPm: derived.maxPm,
      physicalRd: derived.physicalRd,
      physicalRdShred: 0,
      magicRd: derived.magicRd,
      baseFlee: derived.baseFlee,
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
      alive: true,
      pa: firstRoundPa,
      maxPa: 2,
      moveTilesLeft: 0,
      freeMoveAvailable: true,
      hasMovedThisTurn: false,
      movedTilesThisTurn: 0,
      usedConsumableThisTurn: false,
      cooldowns: {},
      status: createEmptyUnitStatus(),
    };
  };

  const blueDrafts = drafts.filter((d) => d.team === 'blue');
  const redDrafts = drafts.filter((d) => d.team === 'red');

  if (spawnMode === 'scattered') {
    const interleaved: UnitCustomizationDraft[] = [];
    const maxLen = Math.max(blueDrafts.length, redDrafts.length);
    for (let i = 0; i < maxLen; i++) {
      if (blueDrafts[i]) interleaved.push(blueDrafts[i]);
      if (redDrafts[i]) interleaved.push(redDrafts[i]);
    }
    const candidates = shuffleArray(getConnectedFloorTiles(grid, mapSize));

    for (const draft of interleaved) {
      let chosenIdx = candidates.findIndex(
        (c) =>
          !units.some((u) => u.x === c.x && u.z === c.z) &&
          units.every((u) => gridDistance(u, c) >= 2),
      );
      if (chosenIdx === -1) {
        chosenIdx = candidates.findIndex((c) => !units.some((u) => u.x === c.x && u.z === c.z));
      }
      if (chosenIdx === -1) break;
      units.push(createUnitFromDraft(draft, candidates[chosenIdx]));
    }

    for (const u of units) {
      const enemies = units.filter((e) => e.team !== u.team);
      if (enemies.length > 0) {
        enemies.sort((a, b) => gridDistance(u, a) - gridDistance(u, b));
        u.facing = Math.atan2(enemies[0].x - u.x, enemies[0].z - u.z);
      }
    }
  } else if (spawnMode === 'split_random') {
    const allFloor = getConnectedFloorTiles(grid, mapSize);
    const blueHalfMaxX = Math.floor(mapSize / 2); // < 4 on 9x9 (0..3), < 7 on 14x14 (0..6)
    const redHalfMinX = Math.ceil(mapSize / 2);  // >= 5 on 9x9 (5..8), >= 7 on 14x14 (7..13)

    const bluePool = shuffleArray(allFloor.filter((c) => c.x < blueHalfMaxX));
    const redPool = shuffleArray(allFloor.filter((c) => c.x >= redHalfMinX));
    const fallbackPool = shuffleArray(allFloor);

    const pickSplitCoord = (pool: GridCoord[]): GridCoord | null => {
      const isOccupied = (c: GridCoord) => units.some((u) => u.x === c.x && u.z === c.z);
      // Prefer spreading teammates apart (>= 3 tiles), then >= 2 tiles, then any free tile on half
      let coord = pool.find(
        (c) => !isOccupied(c) && units.every((u) => gridDistance(u, c) >= 3),
      );
      if (!coord) {
        coord = pool.find(
          (c) => !isOccupied(c) && units.every((u) => gridDistance(u, c) >= 2),
        );
      }
      if (!coord) {
        coord = pool.find((c) => !isOccupied(c));
      }
      if (!coord) {
        coord = fallbackPool.find((c) => !isOccupied(c));
      }
      return coord ?? null;
    };

    for (const draft of blueDrafts) {
      const coord = pickSplitCoord(bluePool);
      if (!coord) break;
      units.push(createUnitFromDraft(draft, coord));
    }
    for (const draft of redDrafts) {
      const coord = pickSplitCoord(redPool);
      if (!coord) break;
      units.push(createUnitFromDraft(draft, coord));
    }

    for (const u of units) {
      const enemies = units.filter((e) => e.team !== u.team);
      if (enemies.length > 0) {
        enemies.sort((a, b) => gridDistance(u, a) - gridDistance(u, b));
        u.facing = Math.atan2(enemies[0].x - u.x, enemies[0].z - u.z);
      }
    }
  } else if (spawnMode === 'manual_deployment') {
    const isValidFree = (c: GridCoord) =>
      c.x >= 0 &&
      c.x < mapSize &&
      c.z >= 0 &&
      c.z < mapSize &&
      isPassableObstacle(grid[c.z][c.x].obstacle, false) &&
      !units.some((u) => u.x === c.x && u.z === c.z);

    for (const draft of blueDrafts) {
      const preferred = options?.manualPositions?.[draft.draftId];
      const chosen =
        preferred && isValidFree(preferred)
          ? preferred
          : zones.blue.find((c) => isValidFree(c)) ?? zones.blue[0];
      if (chosen) {
        units.push(createUnitFromDraft(draft, chosen));
      }
    }

    const redRightCandidates = shuffleArray(
      getConnectedFloorTiles(grid, mapSize).filter((c) => c.x >= Math.max(4, mapSize - 5)),
    );
    for (const draft of redDrafts) {
      const forced = draft.forcedPos;
      const chosen =
        forced && isValidFree(forced)
          ? forced
          : zones.red.find((c) => isValidFree(c)) ??
            redRightCandidates.find((c) => isValidFree(c));
      if (chosen) {
        units.push(createUnitFromDraft(draft, chosen));
      }
    }

    for (const u of units) {
      const enemies = units.filter((e) => e.team !== u.team);
      if (enemies.length > 0) {
        enemies.sort((a, b) => gridDistance(u, a) - gridDistance(u, b));
        u.facing = Math.atan2(enemies[0].x - u.x, enemies[0].z - u.z);
      }
    }
  } else {
    const spawnTeam = (teamDrafts: UnitCustomizationDraft[], spawnList: GridCoord[]) => {
      let slotIdx = 0;
      for (const draft of teamDrafts) {
        if (
          draft.forcedPos &&
          isPassableObstacle(grid[draft.forcedPos.z]?.[draft.forcedPos.x]?.obstacle ?? 'wall', false) &&
          !units.some((u) => u.x === draft.forcedPos!.x && u.z === draft.forcedPos!.z)
        ) {
          units.push(createUnitFromDraft(draft, draft.forcedPos));
          continue;
        }
        while (
          slotIdx < spawnList.length &&
          (!isPassableObstacle(
            grid[spawnList[slotIdx].z][spawnList[slotIdx].x].obstacle,
            false,
          ) ||
            units.some(
              (u) => u.x === spawnList[slotIdx].x && u.z === spawnList[slotIdx].z,
            ))
        ) {
          slotIdx++;
        }
        if (slotIdx >= spawnList.length) break;
        units.push(createUnitFromDraft(draft, spawnList[slotIdx]));
        slotIdx++;
      }
    };

    spawnTeam(blueDrafts, zones.blue);
    spawnTeam(redDrafts, zones.red);
  }

  const sorted = [...units].sort((a, b) => {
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
    title: `Combate Iniciado (${mapSize}x${mapSize}${spawnModeTag})`,
    summary: `Ordem de Iniciativa (AGI×2 + DEX + 1d6): ${sorted
      .map((u) => `${u.name} [${u.initiative}]`)
      .join(' → ')}`,
  });

  const firstUnit = sorted[0];
  if (firstUnit) {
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

  const initiativePopup: DicePopupEvent = {
    id: nextId('dicepop'),
    kind: 'initiative',
    title: 'Iniciativa (AGI×2 + DEX + 1d6)',
    subtitle: `Ordem de Turnos — Arena ${mapSize}x${mapSize}`,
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

  return {
    state: {
      phase: 'combat',
      mapSize,
      mapSeed,
      weather,
      grid,
      units,
      initiativeOrder,
      activeTurnIndex: 0,
      round: 1,
      winner: null,
      logs,
      stats: createInitialStats(units),
    },
    visuals: [],
    sounds: ['dice', 'turn_start'],
    dicePopups: [initiativePopup],
  };
}

function getAoe2x2Coords(tx: number, tz: number, mapSize: MapSize): GridCoord[] {
  const coords: GridCoord[] = [];
  for (let dz = 0; dz <= 1; dz++) {
    for (let dx = 0; dx <= 1; dx++) {
      const x = tx + dx;
      const z = tz + dz;
      if (x >= 0 && x < mapSize && z >= 0 && z < mapSize) {
        coords.push({ x, z });
      }
    }
  }
  return coords;
}

function getAoe3x3CoordsAt(cx: number, cz: number, mapSize: MapSize, includeCenter = true): GridCoord[] {
  const coords: GridCoord[] = [];
  for (let dz = -1; dz <= 1; dz++) {
    for (let dx = -1; dx <= 1; dx++) {
      if (!includeCenter && dx === 0 && dz === 0) continue;
      const x = cx + dx;
      const z = cz + dz;
      if (x >= 0 && x < mapSize && z >= 0 && z < mapSize) {
        coords.push({ x, z });
      }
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
  mapSize: MapSize,
): GridCoord[] {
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
    if (c.x < 0 || c.x >= mapSize || c.z < 0 || c.z >= mapSize) continue;
    const tile = grid[c.z][c.x];
    const occupied = units.some((u) => u.alive && u.x === c.x && u.z === c.z);
    if (isTilePassable(tile) && !occupied && !chosen.some((p) => p.x === c.x && p.z === c.z)) {
      chosen.push(c);
    }
  }
  return chosen;
}

function computeAttackVsUnitNumbers(
  state: GameState,
  attacker: CombatUnit,
  target: CombatUnit,
  skill: SkillDefinition,
  coverLevel: 'none' | 'half' | 'full',
) {
  const dist = gridDistance(attacker, target);
  const effectiveRange = getEffectiveSkillRange(attacker, skill);
  const attackElement = getEffectiveSkillElement(attacker, skill);
  const damageKind = skill.damageKind ?? (attacker.aptitude === 'sorcerer' || attacker.aptitude === 'priest' ? 'magic' : 'physical');
  const isRangedAttack = effectiveRange > 1;

  const attackerTile = state.grid[attacker.z][attacker.x];
  const targetTile = state.grid[target.z][target.x];
  const attackerHigh = attackerTile.elevation > targetTile.elevation;
  const targetHigh = targetTile.elevation > attackerTile.elevation;

  const isFlank = isFlankingTarget(attacker, target, state.units);
  const engagingTank = getEngagingTank(target, attacker.team, state.units, attacker.id);

  // 1. Attacker Static DC = 13 + effective DEX + Equip DC + Skill Precision + Synergies - Blind/Darkness/Disarm
  const atkDex = getEffectiveAttr(attacker, 'DEX');
  const atkFor = getEffectiveAttr(attacker, 'FOR');
  const gearDc = attacker.attackDcBonus - attacker.attributes.DEX;
  let attackerDc = 13 + atkDex + gearDc + (skill.skillPrecisionBonus ?? 0);
  const dcParts: string[] = [`13 Base + ${atkDex} DEX`];
  if (gearDc !== 0) dcParts.push(`+${gearDc} Equip`);
  if (skill.skillPrecisionBonus) dcParts.push(`+${skill.skillPrecisionBonus} Hab`);

  const synergies: string[] = [];

  if (attacker.aptitude === 'vanguard' && attacker.movedTilesThisTurn >= 3 && !isRangedAttack) {
    attackerDc += 2;
    dcParts.push('+2 Ímpeto');
    synergies.push('Ímpeto de Combate (+2 DC, +6 Dano)');
  }
  if (attacker.aptitude === 'scout') {
    const inCover = isAdjacentToCover(state.grid, state.mapSize, attacker.x, attacker.z);
    if (!attacker.hasMovedThisTurn || inCover) {
      attackerDc += 2;
      dcParts.push('+2 Pos. Firme');
      synergies.push('Posição Firme (+2 DC, +4 Dano)');
    }
  }
  if (damageKind === 'magic') {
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
    isRangedAttack &&
    dist > 6 &&
    skill.proficiencyCategory === 'ranged_weapons' &&
    hasLevel4Passive(attacker, 'olho_de_aguia')
  ) {
    attackerDc += 2;
    dcParts.push('+2 Olho de Águia');
    synergies.push('Olho de Águia (+2 DC > 6 caselas)');
  }
  if (attacker.status.disarmedTurns > 0) {
    const pen = attacker.status.disarmDcAmount || 3;
    attackerDc -= pen;
    dcParts.push(`-${pen} Desarmado`);
  }
  if (attacker.status.blindTurns > 0) {
    attackerDc -= 6;
    dcParts.push('-6 Cego');
  }
  const atkIgnoresDimLight =
    (!attacker.isMonster && RACE_DEFINITIONS[attacker.race].ignoresDimLight) ||
    Boolean(attacker.ignoresDimLight);
  if (state.weather === 'darkness' && !atkIgnoresDimLight) {
    attackerDc -= 5;
    dcParts.push('-5 Escuridão');
  }
  if (state.weather === 'storm' && isRangedAttack) {
    attackerDc -= 3;
    dcParts.push('-3 Tempestade (Ranged)');
  }

  // 2. Defender FLEE & Situational Modifiers
  let fleeMod = 0;
  const situationalNotes: string[] = [];
  const targetStripped = target.status.shieldStrippedTurns > 0;

  let coverFleeBonus =
    coverLevel === 'half' && !skill.ignoresHalfCover && isRangedAttack ? 4 : 0;
  if (coverFleeBonus > 0 && attacker.isTwoHanded && hasLevel4Passive(attacker, 'forca_inexoravel')) {
    coverFleeBonus = Math.floor(coverFleeBonus * 0.5);
    situationalNotes.push('Força Inexorável (½ Cobertura)');
  }
  if (coverFleeBonus > 0) {
    fleeMod += coverFleeBonus;
    situationalNotes.push(`Meia Cobertura (+${coverFleeBonus} ESQ)`);
  } else if (coverLevel === 'half' && skill.ignoresHalfCover) {
    situationalNotes.push('Ignora Meia Cobertura');
  }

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
  if (target.status.agileRetreatTurns > 0) {
    fleeMod += 2;
    situationalNotes.push('Recuo Ágil (+2 ESQ)');
  }
  if (target.status.camouflagedTurns > 0 && dist > 1) {
    fleeMod += 2;
    situationalNotes.push('Camuflado (+2 ESQ à distância)');
  }
  if (target.status.blessedTurns > 0) {
    fleeMod += 2;
    situationalNotes.push('Abençoado (+2 ESQ)');
  }
  if (hasLevel4Passive(target, 'equilibrio_perfeito') && target.hasFreeOffHand) {
    fleeMod += 2;
    situationalNotes.push('Equilíbrio Perfeito (+2 ESQ Mão Livre)');
  }

  // Aura de Graça (+2 FLEE to adjacent allies)
  const graceAlly = state.units.find(
    (u) =>
      u.alive &&
      u.team === target.team &&
      u.id !== target.id &&
      hasLevel4Passive(u, 'aura_de_graca') &&
      gridDistance(u, target) <= 1,
  );
  if (graceAlly) {
    fleeMod += 2;
    situationalNotes.push(`Aura de Graça de ${graceAlly.name} (+2 ESQ)`);
  }

  // Muralha Humana (+2 FLEE vs ranged to adjacent allies)
  if (isRangedAttack) {
    const wallAlly = state.units.find(
      (u) =>
        u.alive &&
        u.team === target.team &&
        u.id !== target.id &&
        hasLevel4Passive(u, 'muralha_humana') &&
        gridDistance(u, target) <= 1,
    );
    if (wallAlly) {
      fleeMod += 2;
      situationalNotes.push(`Muralha Humana de ${wallAlly.name} (+2 Cobertura)`);
    }
  }

  // Remove shield flee penalty if target is shield-stripped? No, shield FLEE was from baseFlee.
  if (target.berserkerPassive && target.hp < target.maxHp * 0.5) {
    fleeMod -= 2;
    situationalNotes.push('Fúria Berserker (-2 ESQ)');
  }

  if (isFlank) {
    fleeMod -= 3;
    situationalNotes.push('Flanqueamento (-3 ESQ, -4 RD)');
    synergies.push('Flanqueamento');
    if (hasLevel4Passive(attacker, 'passos_silenciosos')) {
      fleeMod -= 2;
      situationalNotes.push('Passos Silenciosos (-2 ESQ Flanqueio)');
    }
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
      engagingTank.status.fortressTurns > 0)
  ) {
    synergies.push('Golpe Coordenado (+6 Dano)');
  }

  if (state.weather === 'fog') {
    const rawFog = isRangedAttack ? 5 : 2;
    const adjFog = atkIgnoresDimLight ? Math.max(0, rawFog - 2) : rawFog;
    if (adjFog > 0) {
      fleeMod += adjFog;
      situationalNotes.push(`Neblina Densa (+${adjFog} ESQ)`);
    }
  } else if (state.weather === 'blizzard') {
    fleeMod -= 3;
    situationalNotes.push('Nevasca (-3 ESQ)');
  } else if (state.weather === 'cave') {
    fleeMod -= 3;
    situationalNotes.push('Caverna Apertada (-3 ESQ)');
  }

  let statusPenalty = 0;
  if (target.status.stunnedTurns > 0) statusPenalty += 8;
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

  if (hasLevel4Passive(attacker, 'afligir_a_mente') && unitHasAnyNegativeStatus(target)) {
    fleeMod -= 2;
    situationalNotes.push('Afligir a Mente (-2 ESQ)');
  }

  const autoFailReason =
    target.status.paralyzedTurns > 0
      ? 'Paralisado/Congelado'
      : target.status.petrifiedTurns > 0
        ? 'Petrificado'
        : undefined;

  const defenderFleeTotal = target.baseFlee + fleeMod;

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
    rawDamage = skill.flatMonsterDamage;
    if (attacker.berserkerPassive && attacker.hp < attacker.maxHp * 0.5 && !isRangedAttack) {
      rawDamage += 6;
      synergies.push('Fúria Berserker (+6 Dano)');
    }
    if (attackerHigh) rawDamage += 4;
  } else if (damageKind === 'magic') {
    const mult = skill.powerStatMultiplier ?? 4.0;
    rawDamage =
      Math.floor(attacker.attributes.INT * mult) +
      attacker.magicGearDamage +
      (skill.skillPowerBonus ?? 0);
    if (attacker.status.empowered) rawDamage += 8;
  } else {
    const statKey = skill.powerStatOverride ?? (attacker.isRangedWeapon && isRangedAttack ? 'DEX' : 'FOR');
    const statVal = statKey === 'FOR' ? atkFor : statKey === 'DEX' ? atkDex : attacker.attributes[statKey];
    const mult = skill.powerStatMultiplier ?? 3.0;
    const shieldScale =
      skill.proficiencyCategory === 'shield_protection' && attacker.status.shieldStrippedTurns === 0
        ? attacker.shieldRd
        : 0;
    rawDamage =
      Math.floor(statVal * mult) +
      attacker.weaponDamage +
      shieldScale +
      (skill.skillPowerBonus ?? 0);

    if (
      skill.proficiencyCategory === 'medium_blades' &&
      hasLevel4Passive(attacker, 'foco_afiado')
    ) {
      rawDamage += 4;
      synergies.push('Foco Afiado (+4 Dano)');
    }
    if (
      attacker.aptitude === 'scout' &&
      isRangedAttack &&
      (!attacker.hasMovedThisTurn ||
        isAdjacentToCover(state.grid, state.mapSize, attacker.x, attacker.z))
    ) {
      rawDamage += 4;
    }
    if (
      attacker.aptitude === 'vanguard' &&
      !isRangedAttack &&
      attacker.movedTilesThisTurn >= 3
    ) {
      rawDamage += 6;
    }
    if (!attacker.isMonster && attacker.race === 'orc' && attacker.hp < attacker.maxHp * 0.5 && !isRangedAttack) {
      rawDamage += 6;
      synergies.push('Fúria Orc (+6 Dano)');
    }
    if (hasLevel4Passive(attacker, 'sangue_fervente') && !isRangedAttack) {
      const missingPct = (attacker.maxHp - attacker.hp) / Math.max(1, attacker.maxHp);
      const stacks = Math.floor(missingPct / 0.2);
      if (stacks > 0) {
        rawDamage += stacks * 2;
        synergies.push(`Sangue Fervente (+${stacks * 2} Dano)`);
      }
    }
    if (!isRangedAttack && attacker.status.furiousBonusDamage > 0) {
      rawDamage += attacker.status.furiousBonusDamage;
      synergies.push(`Fúria Descontrolada (+${attacker.status.furiousBonusDamage} Dano)`);
    }
    if (attackerHigh) rawDamage += 4;
  }

  if (
    damageKind === 'physical' &&
    hasLevel4Passive(attacker, 'massa_esmagadora') &&
    (target.hasShield ||
      target.physicalRd >= 10 ||
      (!target.isMonster && ARMORS[target.loadout.armor].isHeavy))
  ) {
    rawDamage += 6;
    synergies.push('Massa Esmagadora (+6 Dano)');
  }

  if (skill.flankOrStatusDoubleDamage && (isFlank || unitHasAnyNegativeStatus(target))) {
    rawDamage *= 2;
    synergies.push('Assassinar: Flanqueio/Debilitado (×2 Dano)');
  }
  if (skill.flankOrStatusFlatBonus && (isFlank || unitHasAnyNegativeStatus(target))) {
    rawDamage += skill.flankOrStatusFlatBonus;
    synergies.push(`Emboscada (+${skill.flankOrStatusFlatBonus} Dano)`);
  }
  if (skill.doubleBelowHalfHp && target.hp < target.maxHp * 0.5) {
    rawDamage *= 2;
    synergies.push('Corte Decisivo <50% PV (×2 Dano)');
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
      engagingTank.status.fortressTurns > 0)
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

  // Ressonância Voltaica (+15% Fire/Wind magic dmg + ignores 4 Magic RD)
  const voltaicActive =
    damageKind === 'magic' &&
    (attackElement === 'Fogo' || attackElement === 'Vento') &&
    hasLevel4Passive(attacker, 'ressonancia_voltaica');
  if (voltaicActive) {
    rawDamage = Math.round(rawDamage * 1.15);
    synergies.push('Ressonância Voltaica (+15% Dano, -4 RD Mág)');
  }

  // 4. RD & Elemental Multiplier
  const elemMult = getElementMultiplier(attackElement, target.element);
  const amuletResistMult =
    !target.isMonster && AMULETS[target.loadout.amulet].elementalAffinity === attackElement
      ? 0.75
      : 1.0;

  let effectiveRd = 0;
  if (damageKind === 'magic') {
    const blessedBonus = target.status.blessedTurns > 0 ? target.status.blessedMagicRd : 0;
    effectiveRd = Math.max(0, target.magicRd + blessedBonus - (voltaicActive ? 4 : 0));
  } else if (skill.ignoresPhysicalRd) {
    effectiveRd = 0;
    situationalNotes.push('Zera RD Física');
  } else {
    const auraRd = getAuraPhysicalRdBonus(target, state.units);
    const shieldLoss =
      !target.isMonster && (target.status.paralyzedTurns > 0 || targetStripped)
        ? target.shieldRd
        : 0;
    effectiveRd = Math.max(0, target.physicalRd - shieldLoss + auraRd.total);
    if (target.status.petrifiedTurns > 0) effectiveRd += 30;
    if (target.status.stunnedTurns > 0) effectiveRd = Math.floor(effectiveRd * 0.5);
    if (isFlank) effectiveRd = Math.max(0, effectiveRd - 4);
    if (target.status.prone && !isRangedAttack) effectiveRd = Math.max(0, effectiveRd - 4);
    if (skill.rdSubtraction) {
      effectiveRd = Math.max(0, effectiveRd - skill.rdSubtraction);
      situationalNotes.push(`Golpe Perfurante (-${skill.rdSubtraction} RD)`);
    }
    if (skill.ignoreRdPct && isFlank) {
      effectiveRd = Math.floor(effectiveRd * (1 - skill.ignoreRdPct));
      situationalNotes.push('Corte Flanqueador (-50% RD)');
    }
  }

  const hitCount = skill.multiHitCount ?? 1;
  const pontoCegoBonus =
    hasLevel4Passive(attacker, 'ponto_cego') && (isFlank || target.status.prone);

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
        rawDamage * (isParalyzedMelee ? 1.5 : 1.0) * dodgeImpact.mult * elemMult * amuletResistMult,
      ),
    );
    const res = applyRdWithMinimumFloor(afterElem, effectiveRd);
    expectedSingleMin = res.finalDamage;
    expectedSingleMax = res.finalDamage;
    expectedSingleAvg = res.finalDamage;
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
      const rollCrit = r === 1 || (pontoCegoBonus && r <= 3);
      const margin = attackerDc - rollDodge;
      const dodgeImpact = computeDodgeDamageMultiplier(margin, undefined, rollCrit);
      const afterElem = Math.max(
        0,
        Math.round(
          rawDamage * (rollCrit ? 1.5 : 1.0) * dodgeImpact.mult * elemMult * amuletResistMult,
        ),
      );
      const res = applyRdWithMinimumFloor(afterElem, effectiveRd);
      if (res.finalDamage < expectedSingleMin) expectedSingleMin = res.finalDamage;
      if (res.finalDamage > expectedSingleMax) expectedSingleMax = res.finalDamage;
      sumHitDmg += res.finalDamage;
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

  const expectedDamage = expectedSingleAvg * hitCount;
  const expectedDamageMin = expectedSingleMin * hitCount;
  const expectedDamageMax = expectedSingleMax * hitCount;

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
    effectiveRd,
    expectedDamage,
    expectedDamageMin,
    expectedDamageMax,
    minFloorApplied,
    hitCount,
    pontoCegoBonus,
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
): SkillPreview {
  const effectiveRange = getEffectiveSkillRange(attacker, skill);
  const invalid = (reason: string): SkillPreview => ({
    valid: false,
    reasonIfInvalid: reason,
    distance: gridDistance(attacker, { x: tx, z: tz }),
    coverLevel: 'none',
    coverFleeBonus: 0,
    attackerDc: 13 + attacker.attackDcBonus,
    defenderFleeTotal: 0,
    hitChancePct: 0,
    effectiveRd: 0,
    elementMultiplier: 1,
    isFlanking: false,
    situationalNotes: [],
    synergies: [],
    expectedDamageText: '-',
  });

  if (attacker.pa < skill.paCost) {
    return invalid(`Requer ${skill.paCost} PA (restam ${attacker.pa} PA)`);
  }
  if (attacker.pm < skill.pmCost) {
    return invalid(`PM insuficiente (${attacker.pm}/${skill.pmCost} PM)`);
  }
  if (
    attacker.status.stunnedTurns > 0 ||
    attacker.status.paralyzedTurns > 0 ||
    attacker.status.petrifiedTurns > 0
  ) {
    return invalid('Unidade incapacitada neste turno');
  }
  if (skill.paCost === 2 && attacker.status.fearedTurns > 0) {
    return invalid('Amedrontado: não pode usar habilidades de 2 PA');
  }
  if (skill.sacrificeHpCost && attacker.hp <= skill.sacrificeHpCost) {
    return invalid(`PV insuficiente para sacrificar ${skill.sacrificeHpCost} PV`);
  }
  const cd = attacker.cooldowns[skill.id] ?? 0;
  if (cd > 0) {
    return invalid(`Em recarga (${cd} turno${cd > 1 ? 's' : ''})`);
  }

  const dist = gridDistance(attacker, { x: tx, z: tz });

  // Self AoE 3x3
  if (skill.targetType === 'area_3x3_self') {
    if (dist > 1) return invalid('Área 3×3 centrada na unidade');
    const aoeTiles = getAoe3x3CoordsAt(attacker.x, attacker.z, state.mapSize, false);
    const enemyTargets = state.units.filter(
      (u) =>
        u.alive &&
        u.team !== attacker.team &&
        aoeTiles.some((c) => c.x === u.x && c.z === u.z),
    );
    const hoveredEnemy = enemyTargets.find((u) => u.x === tx && u.z === tz) ?? enemyTargets[0];
    if (hoveredEnemy) {
      const calc = computeAttackVsUnitNumbers(state, attacker, hoveredEnemy, skill, 'none');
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

    const baseFlat = skill.flatMonsterDamage ?? 24;
    return {
      valid: true,
      aoeTiles,
      distance: dist,
      coverLevel: 'none',
      coverFleeBonus: 0,
      attackerDc: 13 + attacker.attackDcBonus,
      defenderFleeTotal: 0,
      hitChancePct: 100,
      effectiveRd: 0,
      elementMultiplier: 1,
      isFlanking: false,
      situationalNotes: ['Área 3×3 em torno da unidade (sem inimigos adjacentes)'],
      synergies: [],
      expectedDamageText: `Bruto ${baseFlat} ${skill.element ?? 'Terra'} (3×3)`,
      expectedDamageAvg: baseFlat,
    };
  }

  if (dist > effectiveRange) {
    return invalid(`Fora do alcance (${dist}/${effectiveRange} caselas)`);
  }

  if (skill.targetType === 'self') {
    if (tx !== attacker.x || tz !== attacker.z) {
      return invalid('Selecione o próprio token');
    }
    if ((skill.id === 'dodge' || skill.appliesStatus === 'dodge') && attacker.status.dodgingTurns > 0) {
      return invalid('Postura de Esquiva já ativa neste turno');
    }
    if (skill.id === 'sp_shield_block' && attacker.status.shieldBlockActive) {
      return invalid('Bloqueio com Escudo já ativo neste turno');
    }
    if (skill.id === 'mb_guardian_stance' && attacker.status.guardStanceTurns > 0) {
      return invalid('Postura Guardiã já ativa neste turno');
    }
    if (skill.id === 'orc_unyielding_stance' && attacker.status.unyieldingTurns > 0) {
      return invalid('Postura Inabalável já ativa neste turno');
    }
    if (skill.id === 'sp_impregnable_fortress' && attacker.status.fortressTurns > 0) {
      return invalid('Fortaleza Inexpugnável já ativa neste turno');
    }
    if (skill.grantsFullMove) {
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
    const synList: string[] = [];
    let summary = `+${skill.selfFleeBonus ?? 4} ESQ`;
    if (skill.grantsFullMove) {
      const spd = getEffectiveSpeed(attacker);
      synList.push(`Nova caminhada completa (${spd} caselas)`);
      summary = `Correr (+${spd} caselas)`;
    } else if (skill.tauntRadius) {
      synList.push(`Provoca inimigos em raio ${skill.tauntRadius}`, `+${skill.selfRdBonus ?? 4} RD Fís`);
      summary = `Provocar raio ${skill.tauntRadius}`;
    } else if (skill.knockbackStunImmune) {
      synList.push(`+${skill.selfRdBonus ?? 16} RD Física`, 'Imune a Empurrão & Stun');
      summary = '+16 RD · Fortaleza';
    } else if (skill.riposteStance) {
      synList.push(`+${skill.selfFleeBonus ?? 3} ESQ`, 'Contra-ataca ao esquivar melee');
      summary = 'Aparar & Ripostar';
    } else if (skill.sacrificeHpCost) {
      synList.push(`-${skill.sacrificeHpCost} PV próprio`, `+${skill.nextAttackBonusDamage ?? 12} Dano próximo ataque`);
      summary = `+${skill.nextAttackBonusDamage ?? 12} Dano (-${skill.sacrificeHpCost} PV)`;
    } else if (skill.selfRdBonus && skill.selfFleeBonus) {
      synList.push(`+${skill.selfFleeBonus} ESQ · +${skill.selfRdBonus} RD Fís`);
      summary = `+${skill.selfFleeBonus} ESQ / +${skill.selfRdBonus} RD`;
    } else if (skill.selfRdBonus) {
      synList.push(`+${skill.selfRdBonus} RD Física (+4 RD Baluarte)`);
      summary = `+${skill.selfRdBonus} RD Bloqueio`;
    } else if (skill.selfAndAdjRdBonus) {
      synList.push(`+${skill.selfAndAdjRdBonus} RD Fís si e adjacentes`);
      summary = `+${skill.selfAndAdjRdBonus} RD Fís`;
    } else if (skill.grantsMoveTiles) {
      synList.push(`+${skill.grantsMoveTiles} passos livres`);
      summary = `+${skill.grantsMoveTiles} Mov / +${skill.selfFleeBonus ?? 3} ESQ`;
    } else {
      synList.push('+4 ESQ até o próximo turno');
    }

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
      situationalNotes: [],
      synergies: synList,
      expectedDamageText: summary,
    };
  }

  // Ground Stone Pillars (Prisão Terrestre)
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
    if (coords.length === 0) {
      return invalid('Sem espaço livre para erguer pilares de pedra');
    }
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

  // Area 3x3 Ally Heal (Santuário Divino)
  if (skill.targetType === 'area_3x3_ally') {
    const aoeTiles = getAoe3x3CoordsAt(tx, tz, state.mapSize, true);
    const healAllies = state.units.filter(
      (u) =>
        u.alive &&
        u.team === attacker.team &&
        aoeTiles.some((c) => c.x === u.x && c.z === u.z),
    );
    if (healAllies.length === 0) {
      return invalid('Nenhum aliado na área 3×3');
    }
    const healAmt = Math.round(
      (skill.healBase ?? 30) + attacker.attributes.INT * (skill.healIntScale ?? 4.8),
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
      synergies: ['Canalização Focada (+2 DC / +8 Dano)'],
      expectedDamageText: `+${healAmt} PV em ${healAllies.length} aliado(s)`,
      expectedDamageAvg: healAmt * healAllies.length,
    };
  }

  // Area 2x2 / Area 3x3 offensive AoE
  if (skill.targetType === 'area_2x2' || skill.targetType === 'area_3x3') {
    const los = evaluateLineOfSightAndCover(
      state.grid,
      state.mapSize,
      state.units,
      attacker.x,
      attacker.z,
      tx,
      tz,
    );
    if (!los.hasLoS) return invalid('Linha de Visão bloqueada');

    const aoeTiles =
      skill.targetType === 'area_3x3'
        ? getAoe3x3CoordsAt(tx, tz, state.mapSize, true)
        : getAoe2x2Coords(tx, tz, state.mapSize);
    const enemyTargets = state.units.filter(
      (u) =>
        u.alive &&
        u.team !== attacker.team &&
        aoeTiles.some((c) => c.x === u.x && c.z === u.z),
    );
    const sampleEnemy = enemyTargets[0];
    if (sampleEnemy) {
      const calc = computeAttackVsUnitNumbers(state, attacker, sampleEnemy, skill, los.cover);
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

    const rawEst =
      skill.flatMonsterDamage ??
      Math.floor(attacker.attributes.INT * (skill.powerStatMultiplier ?? 4)) +
        attacker.magicGearDamage +
        (skill.skillPowerBonus ?? 10);
    const elemName = getEffectiveSkillElement(attacker, skill);
    return {
      valid: true,
      aoeTiles,
      distance: dist,
      coverLevel: los.cover,
      coverFleeBonus: 0,
      attackerDc: 13 + attacker.attackDcBonus + (skill.skillPrecisionBonus ?? 0),
      defenderFleeTotal: 0,
      hitChancePct: 100,
      effectiveRd: 0,
      elementMultiplier: 1,
      isFlanking: false,
      situationalNotes: [`Área (${elemName}) — Selecione ponto de impacto`],
      synergies: [],
      expectedDamageText: `Bruto ${rawEst} ${elemName}`,
      expectedDamageAvg: rawEst,
    };
  }

  // Line skill (Onda de Choque Terrestre / Tiro Perfurante de Elite)
  if (skill.targetType === 'line') {
    if (tx === attacker.x && tz === attacker.z) {
      return invalid('Selecione direção em linha reta');
    }
    const lineCoords = getLineCoords(
      attacker.x,
      attacker.z,
      tx,
      tz,
      skill.lineLength ?? effectiveRange,
      state.mapSize,
    );
    if (lineCoords.length === 0) return invalid('Direção inválida');

    const enemyTargets = state.units
      .filter(
        (u) =>
          u.alive &&
          u.team !== attacker.team &&
          lineCoords.some((c) => c.x === u.x && c.z === u.z),
      )
      .slice(0, skill.pierceMaxTargets ?? 9);

    const sampleEnemy = enemyTargets[0];
    if (sampleEnemy) {
      const calc = computeAttackVsUnitNumbers(state, attacker, sampleEnemy, skill, 'none');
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
      attackerDc: 13 + attacker.attackDcBonus + (skill.skillPrecisionBonus ?? 0),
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

  // Ally heal / Blessing (and Luz Curativa vs Sombrio!)
  if (skill.targetType === 'ally') {
    if (!targetUnit) return invalid('Selecione um aliado');

    if (targetUnit.team !== attacker.team) {
      const canHurtShadow =
        Boolean(skill.healCanDamageUndeadOrShadow) &&
        (targetUnit.element === 'Sombrio' || targetUnit.unitClass === 'skeleton');
      if (!canHurtShadow) {
        return invalid('Selecione um aliado');
      }
      const los = evaluateLineOfSightAndCover(
        state.grid,
        state.mapSize,
        state.units,
        attacker.x,
        attacker.z,
        tx,
        tz,
      );
      if (!los.hasLoS) return invalid('Sem Linha de Visão');
      const calc = computeAttackVsUnitNumbers(
        state,
        attacker,
        targetUnit,
        {
          ...skill,
          damageKind: 'magic',
          element: 'Sagrado',
          powerStatOverride: 'INT',
          powerStatMultiplier: 3.6,
          skillPowerBonus: 12,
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
        situationalNotes: ['Luz Purificadora contra Sombrio (150% Sagrado)'],
        synergies: ['Canalização Sagrada'],
        expectedDamageText: `Sagrado ${calc.rawDamage} vs RD ${calc.effectiveRd}`,
        expectedDamageAvg: calc.expectedDamage,
        expectedDamageMin: calc.expectedDamageMin,
        expectedDamageMax: calc.expectedDamageMax,
        minFloorApplied: calc.minFloorApplied,
      };
    }

    const los = evaluateLineOfSightAndCover(
      state.grid,
      state.mapSize,
      state.units,
      attacker.x,
      attacker.z,
      tx,
      tz,
    );
    if (!los.hasLoS) return invalid('Sem Linha de Visão');

    if (skill.healBase) {
      const healAmt = Math.round(
        skill.healBase + attacker.attributes.INT * (skill.healIntScale ?? 4.5),
      );
      const isMinorHeal = skill.id === 'ec_minor_heal';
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
        situationalNotes: isMinorHeal
          ? ['Cura leve + ativa Canalização Focada']
          : ['Cura + purifica debuffs + Bênção + Empoderado'],
        synergies: ['Canalização Focada (+2 DC e +8 Dano)'],
        expectedDamageText: `+${healAmt} PV Restaurados`,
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
      situationalNotes: [`+${blessedRd} RD Mág e +2 ESQ por 2t`],
      synergies: ['Canalização Focada'],
      expectedDamageText: `+${blessedRd} RD Mág / +2 ESQ (2t)`,
      expectedDamageAvg: 12,
    };
  }

  // enemy, enemy_or_barrel, cleave_2
  const isExplosiveBarrel =
    skill.targetType === 'enemy_or_barrel' &&
    targetTile &&
    targetTile.obstacle === 'explosive_barrel' &&
    !targetTile.destroyed;

  if (!targetUnit && !isExplosiveBarrel) {
    return invalid(
      skill.targetType === 'enemy_or_barrel'
        ? 'Selecione um inimigo ou barril explosivo'
        : 'Selecione um inimigo',
    );
  }
  if (targetUnit && targetUnit.team === attacker.team) {
    return invalid('Não pode atacar aliados');
  }

  if (skill.chargeAndPush && targetUnit) {
    if (dist === 0) return invalid('Alvo inválido');
    if (dist > 1) {
      const adjOpen = getAoe3x3CoordsAt(targetUnit.x, targetUnit.z, state.mapSize, false).some(
        (c) =>
          gridDistance(attacker, c) <= 2 &&
          isTilePassable(state.grid[c.z][c.x]) &&
          !isTileOccupiedByUnit(c.x, c.z, state.units, attacker.id),
      );
      if (!adjOpen) return invalid('Sem espaço livre para investir até o alvo');
    }
  }

  const los = evaluateLineOfSightAndCover(
    state.grid,
    state.mapSize,
    state.units,
    attacker.x,
    attacker.z,
    tx,
    tz,
    Boolean(skill.parabolicIgnoreObstacles),
  );
  if (!los.hasLoS) {
    return invalid('Cobertura Total: Linha de Visão bloqueada');
  }

  if (isExplosiveBarrel && !targetUnit) {
    return {
      valid: true,
      targetTile,
      distance: dist,
      coverLevel: 'none',
      coverFleeBonus: 0,
      attackerDc: 13 + attacker.attackDcBonus,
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

  const enemy = targetUnit!;
  const calc = computeAttackVsUnitNumbers(state, attacker, enemy, skill, los.cover);

  let aoeTiles: GridCoord[] | undefined;
  if (skill.targetType === 'cleave_2') {
    const secondEnemy = state.units.find(
      (u) =>
        u.alive &&
        u.team !== attacker.team &&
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
    hitChancePct: calc.hitChancePct,
    effectiveRd: calc.effectiveRd,
    elementMultiplier: calc.elemMult,
    isFlanking: calc.isFlank,
    situationalNotes: calc.situationalNotes,
    synergies: Array.from(new Set(calc.synergies)),
    expectedDamageText: `${
      calc.hitCount > 1 ? `${calc.hitCount}× · ` : ''
    }DC ${calc.attackerDc} vs ESQ ${calc.defenderFleeTotal} · RD ${calc.effectiveRd}`,
    expectedDamageAvg: calc.expectedDamage,
    expectedDamageMin: calc.expectedDamageMin,
    expectedDamageMax: calc.expectedDamageMax,
    minFloorApplied: calc.minFloorApplied,
  };
}

export function executeMove(
  prevState: GameState,
  unitId: string,
  destX: number,
  destZ: number,
): ActionResolution {
  const unit = prevState.units.find((u) => u.id === unitId && u.alive);
  const availTiles = unit ? getAvailableMoveTiles(unit) : 0;
  if (!unit || availTiles <= 0) {
    return { state: prevState, visuals: [], sounds: [], dicePopups: [] };
  }

  const reachable = computeReachableTiles(
    prevState.grid,
    prevState.mapSize,
    prevState.units,
    unit,
    availTiles,
    prevState.weather,
  );
  const path = reconstructPath(reachable, { x: unit.x, z: unit.z }, { x: destX, z: destZ });
  if (path.length === 0) {
    return { state: prevState, visuals: [], sounds: [], dicePopups: [] };
  }

  const nextPa = unit.pa;
  const nextMovedTiles = unit.movedTilesThisTurn + path.length;

  let slippedOnIce = false;
  const touchedIce =
    !unit.canFly &&
    path.some((p) => prevState.grid[p.z][p.x].terrainEffect === 'ice');
  if (touchedIce) {
    const isKbImmune =
      Boolean(unit.knockbackImmune) ||
      unit.status.fortressTurns > 0 ||
      (!unit.isMonster && RACE_DEFINITIONS[unit.race].knockbackImmune);
    const roll = isKbImmune ? Math.max(rollDie(20), rollDie(20)) : rollDie(20);
    if (roll + unit.attributes.AGI < 12) {
      slippedOnIce = true;
    }
  }

  const nextUnits = prevState.units.map((u) => {
    if (u.id !== unitId) return u;
    const last = path[path.length - 1];
    const prevPos = path.length > 1 ? path[path.length - 2] : { x: u.x, z: u.z };
    const facing = Math.atan2(last.x - prevPos.x, last.z - prevPos.z);
    return {
      ...u,
      x: destX,
      z: destZ,
      facing,
      pa: nextPa,
      freeMoveAvailable: false,
      moveTilesLeft: 0,
      hasMovedThisTurn: true,
      movedTilesThisTurn: nextMovedTiles,
      status: slippedOnIce ? { ...u.status, prone: true } : u.status,
    };
  });

  const extraNote =
    unit.aptitude === 'vanguard' && nextMovedTiles >= 3
      ? ' → Ímpeto de Combate pronto (+2 DC, +6 Dano)!'
      : '';

  const visuals: VisualEvent[] = [];
  if (slippedOnIce) {
    visuals.push({
      id: nextId('vfx'),
      type: 'floating_text',
      to: { x: destX, z: destZ },
      color: '#38bdf8',
      text: 'ESCORREGOU! (Caído)',
    });
  }

  const logEntry: CombatLogEntry = {
    id: nextId('log'),
    timestamp: formatTimeNow(),
    round: prevState.round,
    actorId: unit.id,
    actorName: unit.name,
    actorTeam: unit.team,
    actorClass: unit.unitClass,
    category: 'move',
    title: `${unit.name} moveu ${path.length} casela${path.length > 1 ? 's' : ''}`,
    summary: `(${unit.x},${unit.z}) → (${destX},${destZ}) · 0 PA (caminhada concluída)${
      slippedOnIce ? ' · Escorregou no gelo (Caído)!' : ''
    }${extraNote}`,
  };

  return {
    state: {
      ...prevState,
      units: nextUnits,
      logs: [...prevState.logs, logEntry],
    },
    visuals,
    sounds: ['footstep'],
    dicePopups: [],
    movePath: path,
  };
}

function cloneUnits(units: CombatUnit[]): CombatUnit[] {
  return units.map((u) => ({
    ...u,
    attributes: { ...u.attributes },
    loadout: { ...u.loadout },
    proficiencies: { ...u.proficiencies },
    usedProficiencies: [...u.usedProficiencies],
    cooldowns: { ...u.cooldowns },
    status: { ...u.status },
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
  if (slain.deathFirePool) {
    const startX = Math.max(0, Math.min(mapSize - 2, slain.x));
    const startZ = Math.max(0, Math.min(mapSize - 2, slain.z));
    const poolCoords = getAoe2x2Coords(startX, startZ, mapSize);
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
    const startX = Math.max(0, Math.min(mapSize - 2, slain.x));
    const startZ = Math.max(0, Math.min(mapSize - 2, slain.z));
    const blastCoords = getAoe2x2Coords(startX, startZ, mapSize);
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
      const victim = units.find((u) => u.alive && u.x === c.x && u.z === c.z);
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

  for (let dz = -1; dz <= 1; dz++) {
    for (let dx = -1; dx <= 1; dx++) {
      const nx = bx + dx;
      const nz = bz + dz;
      if (nx < 0 || nx >= mapSize || nz < 0 || nz >= mapSize) continue;
      grid[nz][nx].scorchMark = true;

      const victim = units.find((u) => u.alive && u.x === nx && u.z === nz);
      if (victim) {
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

        dicePopups.push({
          id: nextId('dicepop'),
          kind: 'save',
          title: 'Esquiva de Explosão (ESQ)',
          subtitle: `Barril Explosivo → ${victim.name}`,
          team: victim.team,
          diceLabel: '1d20 + ESQ',
          rolledValues: [agiRoll],
          chosenValue: agiRoll,
          bonuses: [{ label: 'ESQ', value: `+${victim.baseFlee}` }],
          totalValue: totalEscape,
          defenseLabel: 'DC Explosão',
          defenseValue: dc,
          defenseDetail: 'Esquiva para ½ dano',
          outcome: dodgedHalf ? 'save_pass' : 'save_fail',
          outcomeText: dodgedHalf ? 'ESQUIVOU (½ Dano)' : 'ATINGIDO (Dano Total)',
          damageSummary: `${preRd} Fogo − ${victim.magicRd} RD Mág = ${finalDmg} PV${
            barrelRes.minFloorApplied ? ' (Mín. 20%)' : ''
          }`,
        });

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
  skill: SkillDefinition,
): {
  style: 'arrow' | 'bullet' | 'dart';
  launchSound: SoundEventType;
  hitSound: SoundEventType;
  color: string;
} {
  const isPistol =
    !attacker.isMonster &&
    skill.proficiencyCategory === 'ranged_weapons' &&
    (attacker.loadout.mainHand === 'flintlock_pistol' ||
      (attacker.loadout.mainHand !== 'recurve_bow' &&
        attacker.loadout.mainHand !== 'heavy_crossbow' &&
        attacker.loadout.offHand === 'offhand_pistol'));
  if (isPistol) {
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
  },
  attacker: CombatUnit,
  targetEnemy: CombatUnit,
  skill: SkillDefinition,
  coverLevel: 'none' | 'half' | 'full',
  hitLabelSuffix = '',
): void {
  const { grid, units, mapSize, weather, round, logs, visuals, sounds, dicePopups, stats } =
    stateContext;

  const tempState: GameState = {
    phase: 'combat',
    mapSize,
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

  const calc = computeAttackVsUnitNumbers(tempState, attacker, targetEnemy, skill, coverLevel);

  const d20Roll = calc.autoFailReason ? 1 : rollDie(20);
  const totalDodge = calc.autoFailReason ? 0 : d20Roll + calc.defenderFleeTotal;
  const isParalyzedMelee = targetEnemy.status.paralyzedTurns > 0 && !calc.isRangedAttack;

  let isHit = false;
  let isCrit = false;

  if (calc.autoFailReason) {
    isHit = true;
    isCrit = isParalyzedMelee;
  } else if (d20Roll === 1) {
    isHit = true;
    isCrit = true;
  } else if (d20Roll === 20) {
    isHit = false;
  } else {
    isHit = totalDodge < calc.attackerDc;
    if (isHit && calc.pontoCegoBonus && d20Roll <= 3) {
      isCrit = true;
    }
  }

  const dodgeBreakdown: InvertedDodgeBreakdown = {
    attackerDc: calc.attackerDc,
    dcParts: calc.dcParts,
    d20Roll,
    defenderFleeBase: targetEnemy.baseFlee,
    situationalFleeMod: calc.fleeMod,
    totalDodge,
    autoFailReason: calc.autoFailReason,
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

  const applyDefenderMeleeRetaliations = (wasDodged: boolean) => {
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

    // 2. Retaliação Blindada (Shield Protection Lv4 B passive: 4 auto physical dmg on melee dodge/block)
    const blockedWithShield =
      !wasDodged &&
      targetEnemy.alive &&
      targetEnemy.status.shieldStrippedTurns === 0 &&
      (targetEnemy.status.shieldBlockActive ||
        targetEnemy.status.bulwarkTurns > 0 ||
        targetEnemy.hasShield);
    if (
      attacker.alive &&
      targetEnemy.alive &&
      hasLevel4Passive(targetEnemy, 'retaliacao_blindada') &&
      (wasDodged || blockedWithShield)
    ) {
      const atkHpBefore = attacker.hp;
      const atkWasAlive = attacker.alive;
      attacker.hp = Math.max(0, attacker.hp - 4);
      if (attacker.hp === 0) {
        attacker.alive = false;
        if (attacker.team === 'blue') stats.blueDeaths = (stats.blueDeaths ?? 0) + 1;
      }
      if (targetEnemy.team === 'blue') stats.blueDamageDealt += 4;
      else stats.redDamageDealt += 4;
      recordDamageSummary(
        stats,
        targetEnemy,
        attacker,
        4,
        atkHpBefore - attacker.hp,
        0,
        'physical',
        atkWasAlive,
      );

      visuals.push({
        id: nextId('vfx'),
        type: 'floating_text',
        to: { x: attacker.x, z: attacker.z },
        color: '#eab308',
        text: '-4 Retaliação',
        subtext: 'Retaliação Blindada',
      });
      logs.push({
        id: nextId('log'),
        timestamp: formatTimeNow(),
        round,
        actorId: targetEnemy.id,
        actorName: targetEnemy.name,
        actorTeam: targetEnemy.team,
        actorClass: targetEnemy.unitClass,
        category: 'synergy',
        title: `Retaliação Blindada — ${targetEnemy.name} rebateu ${attacker.name}`,
        summary: `Causou 4 de dano físico automático (${atkHpBefore} → ${attacker.hp}).`,
        totalDamage: 4,
        synergiesTriggered: ['Retaliação Blindada'],
      });
      if (!attacker.alive) {
        handleSlainUnitPassive(attacker, grid, units, mapSize, round, logs, visuals, sounds, stats);
      }
    }

    // 3. Aparar & Ripostar (Light Blades Lv3 B: counter-strike on melee dodge!)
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

    dicePopups.push({
      id: nextId('dicepop'),
      kind: 'dodge',
      title: `Esquiva Invertida — ${skill.name}${hitLabelSuffix}`,
      subtitle: `${targetEnemy.name} esquiva de ${attacker.name}`,
      team: targetEnemy.team,
      diceLabel: '1d20 + ESQ',
      rolledValues: [d20Roll],
      chosenValue: d20Roll,
      bonuses: dodgeBonuses,
      totalValue: totalDodge,
      defenseLabel: 'DC do Ataque',
      defenseValue: calc.attackerDc,
      defenseDetail: calc.dcParts.join(' '),
      outcome: 'miss',
      outcomeText: d20Roll === 20 ? 'ESQUIVA PERFEITA (20)!' : 'ESQUIVOU!',
    });

    visuals.push({
      id: nextId('vfx'),
      type: 'hit_reaction',
      from: { x: attacker.x, z: attacker.z },
      to: { x: targetEnemy.x, z: targetEnemy.z },
      targetUnitId: targetEnemy.id,
      attackerUnitId: attacker.id,
      isHit: false,
      color: '#94a3b8',
    });

    visuals.push({
      id: nextId('vfx'),
      type: 'floating_text',
      to: { x: targetEnemy.x, z: targetEnemy.z },
      color: '#94a3b8',
      text: slippedAfterDodge ? 'ESQUIVOU (Caído!)' : 'ESQUIVOU!',
      subtext: `${totalDodge} ≥ DC ${calc.attackerDc}`,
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
      title: `${targetEnemy.name} esquivou de ${attacker.name} (${skill.name}${hitLabelSuffix})`,
      summary: `Esquiva ${totalDodge} (1d20[${d20Roll}] + ${calc.defenderFleeTotal} ESQ) ≥ DC ${calc.attackerDc}${
        slippedAfterDodge ? ' · Escorregou no gelo após esquivar!' : ''
      }`,
      dodgeRoll: dodgeBreakdown,
      totalDamage: 0,
    });

    applyDefenderMeleeRetaliations(true);
    return;
  }

  // HIT!
  if (calc.isRangedAttack || skill.proficiencyCategory === 'ranged_weapons') {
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

  const dodgeMargin = calc.autoFailReason ? 10 : calc.attackerDc - totalDodge;
  const dodgeImpact = computeDodgeDamageMultiplier(dodgeMargin, calc.autoFailReason, isCrit);
  dodgeBreakdown.dodgeMargin = dodgeMargin;
  dodgeBreakdown.dodgeDamageMult = dodgeImpact.mult;
  dodgeBreakdown.dodgeTierLabel = dodgeImpact.tierLabel;

  const critMult = isCrit ? 1.5 : 1.0;
  const scaledBeforeElem = Math.round(calc.rawDamage * critMult * dodgeImpact.mult);
  const afterElem = Math.round(scaledBeforeElem * calc.elemMult * calc.amuletResistMult);
  const rdResult = applyRdWithMinimumFloor(afterElem, calc.effectiveRd);
  const finalDamage = rdResult.finalDamage;

  const damageParts: DamagePart[] = [
    {
      label: `${skill.name} (${calc.attackElement})`,
      formulaText: `Bruto ${calc.rawDamage}${isCrit ? ' ×1,5 Crít' : ''} ×${Math.round(
        dodgeImpact.mult * 100,
      )}% ${dodgeImpact.tierLabel.split(' ')[0]}${
        calc.elemMult !== 1 ? ` ×${Math.round(calc.elemMult * 100)}% Elem` : ''
      }${calc.amuletResistMult < 1 ? ' ×75% Amul' : ''}`,
      amount: afterElem,
      element: calc.attackElement,
      damageKind: calc.damageKind,
    },
  ];

  // Apply statuses on hit
  if (skill.appliesStatus === 'bleeding') {
    if (targetEnemy.metabolicImmune || targetEnemy.bleedImmune) {
      triggeredSynergies.push('Imune a Sangramento');
    } else {
      targetEnemy.status.bleedTurns = skill.statusTurns ?? 2;
      targetEnemy.status.bleedDamage = skill.statusDamage ?? 6;
    }
  } else if (skill.appliesStatus === 'poisoned') {
    if (targetEnemy.metabolicImmune) {
      triggeredSynergies.push('Imune a Veneno');
    } else {
      targetEnemy.status.poisonTurns = skill.statusTurns ?? 3;
      targetEnemy.status.poisonDamage = skill.statusDamage ?? 8;
    }
  } else if (skill.appliesStatus === 'burning') {
    targetEnemy.status.burnTurns = skill.statusTurns ?? 2;
    targetEnemy.status.burnDamage = skill.statusDamage ?? 6;
  } else if (skill.appliesStatus === 'stunned') {
    if (targetEnemy.status.fortressTurns > 0) {
      triggeredSynergies.push('Fortaleza (Imune a Stun)');
    } else {
      targetEnemy.status.stunnedTurns = skill.statusTurns ?? 1;
    }
  } else if (skill.appliesStatus === 'paralyzed') {
    targetEnemy.status.paralyzedTurns = skill.statusTurns ?? 1;
    triggeredSynergies.push('Congelado!');
  } else if (skill.appliesStatus === 'rooted') {
    targetEnemy.status.rootedTurns = skill.statusTurns ?? 1;
    triggeredSynergies.push('Enraizado!');
  } else if (skill.appliesStatus === 'feared') {
    targetEnemy.status.fearedTurns = skill.statusTurns ?? 1;
    triggeredSynergies.push('Amedrontado!');
  } else if (skill.appliesStatus === 'prone') {
    targetEnemy.status.prone = true;
    triggeredSynergies.push('Caído!');
  } else if (skill.appliesStatus === 'slowed') {
    if (skill.preventSlowFreezeChain) {
      targetEnemy.status.slowedTurns = Math.max(
        targetEnemy.status.slowedTurns,
        skill.statusTurns ?? 2,
      );
    } else if (targetEnemy.status.slowedTurns > 0) {
      targetEnemy.status.paralyzedTurns = 1;
      targetEnemy.status.slowedTurns = 0;
      triggeredSynergies.push('Combo Glacial: Congelado!');
    } else {
      targetEnemy.status.slowedTurns = skill.statusTurns ?? 2;
    }
  }
  if (skill.freezeIfTargetSlowed && targetEnemy.status.slowedTurns > 0) {
    targetEnemy.status.paralyzedTurns = 1;
    targetEnemy.status.slowedTurns = 0;
    triggeredSynergies.push('Combo Glacial: Congelado!');
  }

  // Disarm (-3 DC)
  if (skill.disarmDcPenalty) {
    targetEnemy.status.disarmedTurns = 2;
    targetEnemy.status.disarmDcAmount = skill.disarmDcPenalty;
    triggeredSynergies.push(`Desarmado (-${skill.disarmDcPenalty} DC)`);
  }

  // Stat Debuff (-2 FOR & DEX, Praga Profana)
  if (skill.statDebuffAmount) {
    targetEnemy.status.statDebuffTurns = skill.statusTurns ?? 3;
    targetEnemy.status.statDebuffAmount = skill.statDebuffAmount;
    triggeredSynergies.push(`Praga (-${skill.statDebuffAmount} FOR/DEX)`);
  }

  // Strip Shields & Stances (Quebra-Escudo)
  if (skill.stripShieldsAndStances) {
    targetEnemy.status.shieldStrippedTurns = 1;
    targetEnemy.status.bulwarkTurns = 0;
    targetEnemy.status.unyieldingTurns = 0;
    targetEnemy.status.guardStanceTurns = 0;
    targetEnemy.status.shieldBlockActive = false;
    targetEnemy.status.fortressTurns = 0;
    triggeredSynergies.push('Escudos & Posturas Anulados!');
  }

  // VIG Save vs Stun (Golpe na Cabeça)
  if (skill.vigSaveOrStun && targetEnemy.status.fortressTurns === 0) {
    const vigRoll = rollDie(20);
    const vigTotal = vigRoll + targetEnemy.attributes.VIG;
    const dcVig = 13;
    const saved = vigTotal >= dcVig;
    dicePopups.push({
      id: nextId('dicepop'),
      kind: 'save',
      title: 'Teste de Vigor — Golpe na Cabeça',
      subtitle: `${targetEnemy.name} tenta resistir ao Stun`,
      team: targetEnemy.team,
      diceLabel: '1d20 + VIG',
      rolledValues: [vigRoll],
      chosenValue: vigRoll,
      bonuses: [{ label: 'VIG', value: `+${targetEnemy.attributes.VIG}` }],
      totalValue: vigTotal,
      defenseLabel: 'DC Atordoar',
      defenseValue: dcVig,
      outcome: saved ? 'save_pass' : 'save_fail',
      outcomeText: saved ? 'RESISTIU AO STUN!' : 'ATORDOADO (1t)!',
    });
    if (!saved) {
      targetEnemy.status.stunnedTurns = 1;
      triggeredSynergies.push('Atordoado (Falhou VIG)!');
    }
  }

  // Orc Devastador Prone check
  if (
    skill.proneOnDodgeMargin !== undefined &&
    !calc.autoFailReason &&
    calc.attackerDc - totalDodge > skill.proneOnDodgeMargin
  ) {
    targetEnemy.status.prone = true;
    triggeredSynergies.push('Derrubado! (Caído)');
  }

  // Permanent Physical RD Shred (Partir Armadura / Slime Cáustico)
  if (skill.shredPhysicalRd && skill.shredPhysicalRd > 0) {
    const nextShred = Math.min(16, targetEnemy.physicalRdShred + skill.shredPhysicalRd);
    if (nextShred > targetEnemy.physicalRdShred) {
      targetEnemy.physicalRdShred = nextShred;
      triggeredSynergies.push(`RD Fís -${skill.shredPhysicalRd} (Total -${nextShred})`);
    }
  }

  // Esmagamento de Vanguarda: Stun if target is adjacent to wall, pillar, or border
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
      if (nx < 0 || nx >= mapSize || nz < 0 || nz >= mapSize) return true;
      const nt = grid[nz][nx];
      return (nt.tempPillarTurns ?? 0) > 0 || nt.obstacle === 'wall' || nt.obstacle === 'corner';
    });
    if (againstWall) {
      targetEnemy.status.stunnedTurns = 1;
      triggeredSynergies.push('Esmagado contra Parede (Atordoado!)');
    }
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
    (!targetEnemy.isMonster && RACE_DEFINITIONS[targetEnemy.race].knockbackImmune);

  const extraPush =
    skill.pushDistance && hasLevel4Passive(attacker, 'impacto_pesado') ? 1 : 0;
  const effectivePush = (skill.pushDistance ?? 0) + extraPush;

  if (effectivePush > 0 && !isTargetKbImmune) {
    const dx = Math.sign(targetEnemy.x - attacker.x);
    const dz = Math.sign(targetEnemy.z - attacker.z);
    for (let step = 0; step < effectivePush; step++) {
      const pushX = targetEnemy.x + dx;
      const pushZ = targetEnemy.z + dz;
      const inBounds = pushX >= 0 && pushX < mapSize && pushZ >= 0 && pushZ < mapSize;
      if (!inBounds) {
        collisionBonusDmg = 8;
        triggeredSynergies.push('Colisão na Borda (+8)');
        break;
      }
      const destTile = grid[pushZ][pushX];
      const occ = units.some((u) => u.alive && u.x === pushX && u.z === pushZ);
      if (destTile.obstacle === 'pit' && !destTile.destroyed && !occ) {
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
      } else if (isTilePassable(destTile) && !occ) {
        targetEnemy.x = pushX;
        targetEnemy.z = pushZ;
        pushedTo = { x: pushX, z: pushZ };
      } else {
        collisionBonusDmg = 8;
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
  if (targetEnemy.hp === 0) {
    targetEnemy.alive = false;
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
    const healAmt = Math.floor(totalDamage * skill.lifestealPct);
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

  dicePopups.push({
    id: nextId('dicepop'),
    kind: 'dodge',
    title: `Esquiva Invertida — ${skill.name}${hitLabelSuffix}`,
    subtitle: `${targetEnemy.name} vs ${attacker.name}`,
    team: targetEnemy.team,
    diceLabel: calc.autoFailReason ? 'Falha Auto' : '1d20 + ESQ',
    rolledValues: [d20Roll],
    chosenValue: d20Roll,
    bonuses: calc.autoFailReason
      ? [{ label: calc.autoFailReason, value: '0' }]
      : dodgeBonuses,
    totalValue: totalDodge,
    defenseLabel: 'DC do Ataque',
    defenseValue: calc.attackerDc,
    defenseDetail: calc.dcParts.join(' '),
    outcome: isCrit ? 'crit' : 'hit',
    outcomeText: `${isCrit ? 'ATINGIDO (CRÍTICO!)' : 'ATINGIDO!'} · ${dodgeImpact.tierLabel}`,
    damageSummary: `${afterElem} ${calc.attackElement} − ${calc.effectiveRd} RD${
      rdResult.minFloorApplied ? ' (Mín. 20%)' : ''
    }${
      collisionBonusDmg ? ` + ${collisionBonusDmg} Colisão` : ''
    } = ${totalDamage} PV`,
  });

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
  });
  visuals.push({
    id: nextId('vfx'),
    type: 'floating_text',
    to: { x: targetEnemy.x, z: targetEnemy.z },
    color: isCrit ? '#fbbf24' : totalDamage === 0 ? '#94a3b8' : '#f87171',
    text:
      totalDamage === 0
        ? '0 (Absorvido RD)'
        : `-${totalDamage}${isCrit ? ' CRÍTICO!' : ''}`,
    subtext:
      triggeredSynergies.length > 0
        ? triggeredSynergies[0]
        : pushedTo
          ? 'Empurrado!'
          : dodgeImpact.mult <= 0.7 || dodgeImpact.mult >= 1.1
            ? dodgeImpact.tierLabel
            : calc.elemMult !== 1
              ? `${Math.round(calc.elemMult * 100)}% ${calc.attackElement}`
              : undefined,
    isCrit,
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
    summary: `Esquiva ${totalDodge} < DC ${calc.attackerDc} (${dodgeImpact.tierLabel}) • Bruto ${afterElem} − RD ${calc.effectiveRd}${
      rdResult.minFloorApplied ? ' [Mín. 20%]' : ''
    } = ${totalDamage} PV (${hpBefore} → ${targetEnemy.hp}${
      !targetEnemy.alive ? ' [ABATIDO]' : ''
    })`,
    dodgeRoll: dodgeBreakdown,
    damageParts,
    rawDamage: afterElem,
    elementMultiplier: calc.elemMult,
    rdAbsorbed: calc.effectiveRd,
    totalDamage,
    hpBefore,
    hpAfter: targetEnemy.hp,
    maxHp: targetEnemy.maxHp,
    synergiesTriggered: triggeredSynergies,
  });

  applyDefenderMeleeRetaliations(false);

  // Boss Crit Counter-Attack (Ira do Trono)
  if (
    isCrit &&
    !calc.isRangedAttack &&
    targetEnemy.alive &&
    targetEnemy.bossCounterOnCrit &&
    attacker.alive &&
    gridDistance(targetEnemy, attacker) <= 1
  ) {
    const bossCounterRes = applyRdWithMinimumFloor(24, attacker.physicalRd);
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
}

export function executeSkill(
  prevState: GameState,
  attackerId: string,
  skillId: string,
  tx: number,
  tz: number,
): ActionResolution {
  const units = cloneUnits(prevState.units);
  const grid = cloneGrid(prevState.grid);
  const stats = cloneStats(prevState.stats);
  const logs = [...prevState.logs];
  const visuals: VisualEvent[] = [];
  const sounds: SoundEventType[] = [];
  const dicePopups: DicePopupEvent[] = [];

  const attacker = units.find((u) => u.id === attackerId && u.alive);
  if (!attacker) return { state: prevState, visuals, sounds, dicePopups };

  const skill = getUnitSkillById(attacker, skillId);
  if (!skill) return { state: prevState, visuals, sounds, dicePopups };

  const preview = getSkillPreview(prevState, attacker, skill, tx, tz);
  if (!preview.valid) {
    return { state: prevState, visuals, sounds, dicePopups };
  }

  if (tx !== attacker.x || tz !== attacker.z) {
    attacker.facing = Math.atan2(tx - attacker.x, tz - attacker.z);
  }

  // Record active proficiency use for Run XP!
  if (!attacker.isMonster && skill.proficiencyCategory) {
    if (!attacker.usedProficiencies.includes(skill.proficiencyCategory)) {
      attacker.usedProficiencies.push(skill.proficiencyCategory);
    }
  }

  // Consume PA, PM & Cooldown
  attacker.pa = Math.max(0, attacker.pa - skill.paCost);
  attacker.pm = Math.max(0, attacker.pm - skill.pmCost);
  if (skill.pmCost > 0) {
    ensureUnitSummary(stats, attacker).pmSpent += skill.pmCost;
  }
  if (skill.cooldown > 0) attacker.cooldowns[skill.id] = skill.cooldown;

  // Recuo Ágil Lv4 passive (+2 FLEE when firing ranged at dist <= 3)
  if (
    skill.proficiencyCategory === 'ranged_weapons' &&
    hasLevel4Passive(attacker, 'recuo_agil') &&
    gridDistance(attacker, { x: tx, z: tz }) <= 3
  ) {
    attacker.status.agileRetreatTurns = 1;
  }

  // 1. Self skills (Postura Guardiã / Bloquear / Provocação / Fortaleza / Riposte / Fúria / Esquivar)
  if (skill.targetType === 'self') {
    sounds.push('buff');
    let badgeText = 'ESQUIVA +4';
    let badgeColor = '#38bdf8';
    let logTitle = `${attacker.name} usou ${skill.name}`;
    let logSummary = 'Postura tática ativada.';

    if (skill.grantsFullMove) {
      const sprintDist = getEffectiveSpeed(attacker);
      attacker.moveTilesLeft = sprintDist;
      badgeText = `CORRER (+${sprintDist} MOV)`;
      badgeColor = '#38bdf8';
      logSummary = `1 PA: Recuperou 1 caminhada completa de até ${sprintDist} caselas neste turno.`;
    } else if (skill.knockbackStunImmune) {
      attacker.status.fortressTurns = 1;
      badgeText = 'FORTALEZA +16 RD';
      badgeColor = '#eab308';
      logSummary = '2 PA: +16 RD Física e imunidade a empurrões e atordoamentos por 1 rodada.';
    } else if (skill.tauntRadius) {
      attacker.status.bulwarkTurns = 1;
      let count = 0;
      for (const e of units) {
        if (e.alive && e.team !== attacker.team && gridDistance(attacker, e) <= skill.tauntRadius) {
          e.status.tauntedByUnitId = attacker.id;
          e.status.tauntTurns = 1;
          count++;
        }
      }
      badgeText = `PROVOCAÇÃO (${count})`;
      badgeColor = '#eab308';
      logSummary = `Provocou ${count} inimigo(s) em raio ${skill.tauntRadius} (+4 RD Fís).`;
    } else if (skill.riposteStance) {
      attacker.status.riposteTurns = 1;
      attacker.status.dodgingTurns = 1;
      attacker.status.dodgeFleeAmount = skill.selfFleeBonus ?? 3;
      badgeText = 'APARAR & RIPOSTAR';
      badgeColor = '#34d399';
      logSummary = '1 PA: +3 ESQ e contra-ataque automático ao esquivar melee.';
    } else if (skill.sacrificeHpCost) {
      const sacBefore = attacker.hp;
      attacker.hp = Math.max(1, attacker.hp - skill.sacrificeHpCost);
      ensureUnitSummary(stats, attacker).hpLost += Math.max(0, sacBefore - attacker.hp);
      attacker.status.furiousBonusDamage += skill.nextAttackBonusDamage ?? 12;
      badgeText = `FÚRIA +${attacker.status.furiousBonusDamage} DANO`;
      badgeColor = '#ef4444';
      logSummary = `Sacrificou ${skill.sacrificeHpCost} PV para +${skill.nextAttackBonusDamage ?? 12} Dano no próximo golpe.`;
    } else if (skill.id === 'mb_guardian_stance') {
      attacker.status.guardStanceTurns = 1;
      badgeText = 'GUARDA +2 ESQ / +4 RD';
      badgeColor = '#3b82f6';
      logSummary = '+2 ESQ e +4 RD Física até o próximo turno.';
    } else if (skill.id === 'sp_shield_block') {
      attacker.status.shieldBlockActive = true;
      attacker.status.bulwarkTurns = 1;
      badgeText = 'BLOQUEIO +6 RD';
      badgeColor = '#eab308';
      logSummary = '+6 RD contra próximo golpe e +4 RD de falange adjacente.';
    } else if (skill.selfAndAdjRdBonus) {
      attacker.status.unyieldingTurns = 1;
      badgeText = `POSTURA +${skill.selfAndAdjRdBonus} RD`;
      badgeColor = '#f59e0b';
      logSummary = `+${skill.selfAndAdjRdBonus} RD Física para si e aliados adjacentes.`;
    } else if (skill.grantsMoveTiles) {
      attacker.moveTilesLeft += skill.grantsMoveTiles;
      attacker.status.dodgingTurns = 1;
      attacker.status.dodgeFleeAmount = skill.selfFleeBonus ?? 3;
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

  // 2. Ground Stone Pillars (Prisão Terrestre)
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
      visuals.push({
        id: nextId('vfx'),
        type: 'buff_ring',
        to: c,
        color: '#a3e635',
        style: 'buff',
      });
    }
    visuals.push({
      id: nextId('vfx'),
      type: 'floating_text',
      to: { x: tx, z: tz },
      color: '#a3e635',
      text: `PRISÃO TERRESTRE (${coords.length})`,
    });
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

  // 3. Area 3x3 Ally Sanctuary (Santuário Divino)
  if (skill.targetType === 'area_3x3_ally') {
    const aoeTiles = getAoe3x3CoordsAt(tx, tz, prevState.mapSize, true);
    const alliesHit = units.filter(
      (u) =>
        u.alive &&
        u.team === attacker.team &&
        aoeTiles.some((c) => c.x === u.x && c.z === u.z),
    );
    const healBase = Math.round(
      (skill.healBase ?? 30) + attacker.attributes.INT * (skill.healIntScale ?? 4.8),
    );
    let totalHealed = 0;
    sounds.push('heal');
    for (const ally of alliesHit) {
      const before = ally.hp;
      ally.hp = Math.min(ally.maxHp, ally.hp + healBase);
      const actual = ally.hp - before;
      totalHealed += actual;
      recordHealSummary(stats, attacker, ally, actual);
      // Cleanse 1 negative status
      if (ally.status.poisonTurns > 0) ally.status.poisonTurns = 0;
      else if (ally.status.bleedTurns > 0) ally.status.bleedTurns = 0;
      else if (ally.status.burnTurns > 0) ally.status.burnTurns = 0;
      else if (ally.status.slowedTurns > 0) ally.status.slowedTurns = 0;
      else if (ally.status.fearedTurns > 0) ally.status.fearedTurns = 0;
      else if (ally.status.rootedTurns > 0) ally.status.rootedTurns = 0;
      visuals.push({
        id: nextId('vfx'),
        type: 'heal_ring',
        to: { x: ally.x, z: ally.z },
        color: '#fde047',
        style: 'heal',
      });
      visuals.push({
        id: nextId('vfx'),
        type: 'floating_text',
        to: { x: ally.x, z: ally.z },
        color: '#fde047',
        text: `+${actual} PV`,
        subtext: 'Santuário',
      });
    }
    attacker.status.empowered = true;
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
      title: `${attacker.name} conjurou Santuário Divino`,
      summary: `Restaurou ${totalHealed} PV em ${alliesHit.length} aliado(s) e purificou status.`,
      healAmount: totalHealed,
      synergiesTriggered: ['Santuário Divino'],
    });
    return finalizeState(prevState, grid, units, logs, stats, visuals, sounds, dicePopups);
  }

  // 4. Ally Heal / Buff (or Luz Curativa vs Sombrio!)
  if (skill.targetType === 'ally') {
    const targetUnit = units.find((u) => u.alive && u.x === tx && u.z === tz);
    if (!targetUnit) return { state: prevState, visuals, sounds, dicePopups };

    if (targetUnit.team !== attacker.team) {
      // Luz Curativa hitting a Sombrio enemy!
      const offenseSkill: SkillDefinition = {
        ...skill,
        damageKind: 'magic',
        element: 'Sagrado',
        powerStatOverride: 'INT',
        powerStatMultiplier: 3.6,
        skillPowerBonus: 12,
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
        attacker,
        targetUnit,
        offenseSkill,
        'none',
      );
      attacker.status.empowered = false;
      return finalizeState(prevState, grid, units, logs, stats, visuals, sounds, dicePopups);
    }

    if (skill.healBase) {
      const totalHeal = Math.round(
        skill.healBase + attacker.attributes.INT * (skill.healIntScale ?? 4.5),
      );
      const isMinorHeal = skill.id === 'ec_minor_heal';
      const hpBefore = targetUnit.hp;
      targetUnit.hp = Math.min(targetUnit.maxHp, targetUnit.hp + totalHeal);
      if (!isMinorHeal) {
        targetUnit.status.bleedTurns = 0;
        targetUnit.status.poisonTurns = 0;
        targetUnit.status.slowedTurns = 0;
        targetUnit.status.blessedTurns = Math.max(targetUnit.status.blessedTurns, 1);
      }
      attacker.status.empowered = true;
      const actualHealed = targetUnit.hp - hpBefore;
      if (attacker.team === 'blue') stats.blueHealingDone += actualHealed;
      else stats.redHealingDone += actualHealed;
      recordHealSummary(stats, attacker, targetUnit, actualHealed);
      stats.synergiesTriggered += 1;

      sounds.push('heal');
      visuals.push({
        id: nextId('vfx'),
        type: 'heal_ring',
        to: { x: targetUnit.x, z: targetUnit.z },
        color: '#10b981',
        style: 'heal',
      });
      visuals.push({
        id: nextId('vfx'),
        type: 'floating_text',
        to: { x: targetUnit.x, z: targetUnit.z },
        color: '#34d399',
        text: `+${actualHealed} PV`,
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
        category: 'heal',
        title: `${attacker.name} curou ${targetUnit.name}`,
        summary: `${skill.name}: +${actualHealed} PV e ativou Canalização Focada.`,
        healAmount: actualHealed,
        hpBefore,
        hpAfter: targetUnit.hp,
        maxHp: targetUnit.maxHp,
        synergiesTriggered: ['Canalização Focada'],
      });
      return finalizeState(prevState, grid, units, logs, stats, visuals, sounds, dicePopups);
    }

    // Bênção de Proteção (+4 Magic RD +2 FLEE)
    const blessedRdVal = skill.selfMagicRdBonus ?? 4;
    targetUnit.status.blessedTurns = skill.statusTurns ?? 2;
    targetUnit.status.blessedMagicRd = blessedRdVal;
    attacker.status.empowered = true;
    sounds.push('buff');
    visuals.push({
      id: nextId('vfx'),
      type: 'buff_ring',
      to: { x: targetUnit.x, z: targetUnit.z },
      color: '#fde047',
      style: 'buff',
    });
    visuals.push({
      id: nextId('vfx'),
      type: 'floating_text',
      to: { x: targetUnit.x, z: targetUnit.z },
      color: '#fde047',
      text: `BÊNÇÃO +${blessedRdVal} RD MÁG / +2 ESQ`,
    });
    logs.push({
      id: nextId('log'),
      timestamp: formatTimeNow(),
      round: prevState.round,
      actorId: attacker.id,
      actorName: attacker.name,
      actorTeam: attacker.team,
      actorClass: attacker.unitClass,
      category: 'synergy',
      title: `${attacker.name} abençoou ${targetUnit.name}`,
      summary: `Bênção de Proteção: +${blessedRdVal} RD Mágica e +2 ESQ por 2 turnos.`,
      synergiesTriggered: ['Canalização Focada'],
    });
    return finalizeState(prevState, grid, units, logs, stats, visuals, sounds, dicePopups);
  }

  // 5. Area 3x3 centered on caster
  if (skill.targetType === 'area_3x3_self') {
    const elem = getEffectiveSkillElement(attacker, skill);
    const ringColor = elem === 'Água' ? '#38bdf8' : '#d97706';
    sounds.push(elem === 'Água' ? 'magic' : 'explosion');
    visuals.push({
      id: nextId('vfx'),
      type: 'buff_ring',
      to: { x: attacker.x, z: attacker.z },
      color: ringColor,
      style: 'buff',
    });

    const aoeTiles = getAoe3x3CoordsAt(attacker.x, attacker.z, prevState.mapSize, false);
    const hitUnits = units.filter(
      (u) => u.alive && u.team !== attacker.team && aoeTiles.some((c) => c.x === u.x && c.z === u.z),
    );
    for (const u of hitUnits) {
      resolveSingleTargetAttack(
        { grid, units, mapSize: prevState.mapSize, weather: prevState.weather, round: prevState.round, logs, visuals, sounds, dicePopups, stats },
        attacker,
        u,
        skill,
        'none',
      );
    }
    for (const c of aoeTiles) {
      const t = grid[c.z][c.x];
      if (t.obstacle === 'explosive_barrel' && !t.destroyed) {
        triggerBarrelExplosion(c.x, c.z, attacker, grid, units, prevState.mapSize, prevState.round, logs, visuals, sounds, dicePopups, stats);
      }
    }
    return finalizeState(prevState, grid, units, logs, stats, visuals, sounds, dicePopups);
  }

  // 6. Area 2x2 or Area 3x3 AoE Spells / Seismic Impact
  if (skill.targetType === 'area_2x2' || skill.targetType === 'area_3x3') {
    const elem = getEffectiveSkillElement(attacker, skill);
    const vfxColor = elem === 'Sombrio' ? '#a855f7' : elem === 'Vento' ? '#34d399' : '#f97316';
    if (skill.damageKind === 'magic') {
      sounds.push('magic');
      visuals.push({
        id: nextId('vfx'),
        type: 'projectile',
        from: { x: attacker.x, z: attacker.z },
        to: { x: tx, z: tz },
        attackerUnitId: attacker.id,
        color: vfxColor,
        style: 'radiant',
      });
    } else if (skill.range > 1) {
      sounds.push('bow');
      visuals.push({
        id: nextId('vfx'),
        type: 'projectile',
        from: { x: attacker.x, z: attacker.z },
        to: { x: tx, z: tz },
        attackerUnitId: attacker.id,
        color: '#bae6fd',
        style: 'dart',
      });
    } else {
      sounds.push('explosion');
    }

    const aoeTiles =
      skill.targetType === 'area_3x3'
        ? getAoe3x3CoordsAt(tx, tz, prevState.mapSize, true)
        : getAoe2x2Coords(tx, tz, prevState.mapSize);
    const los = evaluateLineOfSightAndCover(grid, prevState.mapSize, units, attacker.x, attacker.z, tx, tz);

    if (elem === 'Fogo') {
      sounds.push('explosion');
      visuals.push({ id: nextId('vfx'), type: 'explosion', to: { x: tx, z: tz }, color: '#f97316', style: 'fire' });
    } else {
      visuals.push({ id: nextId('vfx'), type: 'buff_ring', to: { x: tx, z: tz }, color: vfxColor, style: 'buff' });
    }

    const hitUnits = units.filter(
      (u) => u.alive && u.team !== attacker.team && aoeTiles.some((c) => c.x === u.x && c.z === u.z),
    );
    for (const u of hitUnits) {
      resolveSingleTargetAttack(
        { grid, units, mapSize: prevState.mapSize, weather: prevState.weather, round: prevState.round, logs, visuals, sounds, dicePopups, stats },
        attacker,
        u,
        skill,
        los.cover,
      );
    }

    for (const c of aoeTiles) {
      const t = grid[c.z][c.x];
      if (elem === 'Fogo') t.scorchMark = true;
      if (skill.leavesFireHazard) {
        t.fireTurns = Math.max(t.fireTurns ?? 0, 1);
      }
      if (t.obstacle === 'explosive_barrel' && !t.destroyed) {
        triggerBarrelExplosion(c.x, c.z, attacker, grid, units, prevState.mapSize, prevState.round, logs, visuals, sounds, dicePopups, stats);
      }
    }

    if (skill.damageKind === 'magic' && attacker.status.empowered) {
      attacker.status.empowered = false;
    }

    return finalizeState(prevState, grid, units, logs, stats, visuals, sounds, dicePopups);
  }

  // 7. Line Attacks (Onda de Choque Terrestre / Tiro Perfurante de Elite)
  if (skill.targetType === 'line') {
    const lineCoords = getLineCoords(
      attacker.x,
      attacker.z,
      tx,
      tz,
      skill.lineLength ?? getEffectiveSkillRange(attacker, skill),
      prevState.mapSize,
    );
    const elem = getEffectiveSkillElement(attacker, skill);
    const isRangedSkill = skill.proficiencyCategory === 'ranged_weapons';
    const projInfo = isRangedSkill
      ? getPhysicalRangedProjectileInfo(attacker, skill)
      : null;
    sounds.push(projInfo ? projInfo.launchSound : 'explosion');
    const lastCoord = lineCoords[lineCoords.length - 1] ?? { x: tx, z: tz };
    visuals.push({
      id: nextId('vfx'),
      type: 'projectile',
      from: { x: attacker.x, z: attacker.z },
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
          lineCoords.some((c) => c.x === u.x && c.z === u.z),
      )
      .sort((a, b) => gridDistance(attacker, a) - gridDistance(attacker, b))
      .slice(0, skill.pierceMaxTargets ?? 9);

    for (const u of targets) {
      resolveSingleTargetAttack(
        { grid, units, mapSize: prevState.mapSize, weather: prevState.weather, round: prevState.round, logs, visuals, sounds, dicePopups, stats },
        attacker,
        u,
        skill,
        'none',
      );
    }
    for (const c of lineCoords) {
      const t = grid[c.z][c.x];
      if (t.obstacle === 'explosive_barrel' && !t.destroyed) {
        triggerBarrelExplosion(c.x, c.z, attacker, grid, units, prevState.mapSize, prevState.round, logs, visuals, sounds, dicePopups, stats);
      }
    }
    return finalizeState(prevState, grid, units, logs, stats, visuals, sounds, dicePopups);
  }

  // 8. Explosive Barrel direct target
  const targetTile = grid[tz][tx];
  const targetEnemy = units.find((u) => u.alive && u.x === tx && u.z === tz);

  if (!targetEnemy && targetTile.obstacle === 'explosive_barrel' && !targetTile.destroyed) {
    if (
      (getEffectiveSkillRange(attacker, skill) > 1 || skill.proficiencyCategory === 'ranged_weapons') &&
      skill.damageKind === 'physical'
    ) {
      const projInfo = getPhysicalRangedProjectileInfo(attacker, skill);
      sounds.push(projInfo.launchSound);
      visuals.push({
        id: nextId('vfx'),
        type: 'projectile',
        from: { x: attacker.x, z: attacker.z },
        to: { x: tx, z: tz },
        attackerUnitId: attacker.id,
        color: projInfo.color,
        style: projInfo.style,
      });
    } else if (skill.damageKind === 'magic') {
      sounds.push('magic');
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
    return finalizeState(prevState, grid, units, logs, stats, visuals, sounds, dicePopups);
  }

  if (!targetEnemy) return { state: prevState, visuals, sounds, dicePopups };

  // 9. Investida com Broquel (advance adjacent to target before attacking)
  if (skill.chargeAndPush && gridDistance(attacker, targetEnemy) > 1) {
    const adjCandidates = getAoe3x3CoordsAt(targetEnemy.x, targetEnemy.z, prevState.mapSize, false)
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

  // 10. Standard / Multi-Hit / Cleave-2 Attack
  const effRange = getEffectiveSkillRange(attacker, skill);
  if (
    (effRange > 1 || skill.proficiencyCategory === 'ranged_weapons') &&
    skill.damageKind === 'physical'
  ) {
    const projInfo = getPhysicalRangedProjectileInfo(attacker, skill);
    sounds.push(projInfo.launchSound);
    visuals.push({
      id: nextId('vfx'),
      type: 'projectile',
      from: { x: attacker.x, z: attacker.z },
      to: { x: targetEnemy.x, z: targetEnemy.z },
      attackerUnitId: attacker.id,
      targetUnitId: targetEnemy.id,
      color: projInfo.color,
      style: projInfo.style,
    });
  } else if (skill.damageKind === 'magic' || effRange > 1) {
    sounds.push('magic');
    const elem = getEffectiveSkillElement(attacker, skill);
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
    });
  } else {
    const isBash = skill.proficiencyCategory === 'shield_protection' || skill.id === 'orc_shield_slam';
    sounds.push(isBash ? 'shield_bash' : 'sword');
    visuals.push({
      id: nextId('vfx'),
      type: 'slash',
      from: { x: attacker.x, z: attacker.z },
      to: { x: targetEnemy.x, z: targetEnemy.z },
      attackerUnitId: attacker.id,
      targetUnitId: targetEnemy.id,
      color: isBash ? '#fbbf24' : '#f8fafc',
      style: isBash ? 'shield' : 'melee',
    });
  }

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

  const hits = skill.multiHitCount ?? 1;
  for (let h = 0; h < hits; h++) {
    if (!targetEnemy.alive || !attacker.alive) break;
    resolveSingleTargetAttack(
      { grid, units, mapSize: prevState.mapSize, weather: prevState.weather, round: prevState.round, logs, visuals, sounds, dicePopups, stats },
      attacker,
      targetEnemy,
      skill,
      los.cover,
      hits > 1 ? ` (${h + 1}/${hits})` : '',
    );
  }

  // Varredura Ampla (cleave_2): hits 1 additional adjacent enemy!
  if (skill.targetType === 'cleave_2' && attacker.alive) {
    const secondEnemy = units
      .filter(
        (u) =>
          u.alive &&
          u.team !== attacker.team &&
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
        { grid, units, mapSize: prevState.mapSize, weather: prevState.weather, round: prevState.round, logs, visuals, sounds, dicePopups, stats },
        attacker,
        secondEnemy,
        skill,
        'none',
        ' (Varredura)',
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

  return finalizeState(prevState, grid, units, logs, stats, visuals, sounds, dicePopups);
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

  if (nextRound > prevState.round) {
    stats.rounds = nextRound;
    for (let z = 0; z < prevState.mapSize; z++) {
      for (let x = 0; x < prevState.mapSize; x++) {
        const ft = grid[z][x].fireTurns ?? 0;
        if (ft > 0) grid[z][x].fireTurns = ft - 1;
        const pt = grid[z][x].tempPillarTurns ?? 0;
        if (pt > 0) grid[z][x].tempPillarTurns = pt - 1;
      }
    }
  }

  const isIncapacitated =
    foundUnit.status.stunnedTurns > 0 ||
    foundUnit.status.paralyzedTurns > 0 ||
    foundUnit.status.petrifiedTurns > 0;

  const firstRoundBonus =
    !foundUnit.isMonster && nextRound === 1
      ? RACE_DEFINITIONS[foundUnit.race].firstRoundPaBonus
      : 0;

  foundUnit.pa = isIncapacitated ? 0 : 2 + firstRoundBonus;
  foundUnit.moveTilesLeft = 0;
  foundUnit.freeMoveAvailable = !isIncapacitated;
  foundUnit.movedTilesThisTurn = 0;
  foundUnit.hasMovedThisTurn = false;
  foundUnit.usedConsumableThisTurn = false;
  foundUnit.status.dodgingTurns = 0;
  foundUnit.status.dodgeFleeAmount = 0;
  foundUnit.status.camouflagedTurns = 0;
  foundUnit.status.bulwarkTurns = 0;
  foundUnit.status.unyieldingTurns = 0;
  foundUnit.status.guardStanceTurns = 0;
  foundUnit.status.shieldBlockActive = false;
  foundUnit.status.fortressTurns = 0;
  foundUnit.status.riposteTurns = 0;
  foundUnit.status.furiousBonusDamage = 0;
  foundUnit.status.agileRetreatTurns = 0;
  foundUnit.status.prone = false;

  const VIGOR_SAVE_DC = 13;
  let savePopupEmitted = false;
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
    visuals.push({
      id: nextId('vfx'),
      type: 'floating_text',
      to: { x: target.x, z: target.z },
      color: saved ? '#34d399' : '#f59e0b',
      text: saved ? `RESISTIU: ${statusLabel}!` : `${statusLabel} mantido`,
      subtext: `1d20(${roll}) + VIG ${vigBonus} = ${total} vs DC ${VIGOR_SAVE_DC}`,
    });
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
    if (!savePopupEmitted) {
      savePopupEmitted = true;
      dicePopups.push({
        id: nextId('dicepop'),
        kind: 'save',
        title: `Teste de Resistência — ${statusLabel}`,
        subtitle: `${target.name} rola Vigor para dissipar efeito`,
        team: target.team,
        diceLabel: '1d20 + VIG',
        rolledValues: [roll],
        chosenValue: roll,
        bonuses: [{ label: 'VIG', value: `+${vigBonus}` }],
        totalValue: total,
        defenseLabel: 'DC Resistência',
        defenseValue: VIGOR_SAVE_DC,
        outcome: saved ? 'save_pass' : 'save_fail',
        outcomeText: saved ? `RESISTIU (${statusLabel.toUpperCase()} REMOVIDO)!` : 'EFEITO MANTIDO',
      });
    }
  };

  // End-of-turn decrement & Vigor Resistance saves for non-DoT debuffs on the outgoing unit
  const prevActiveId = prevState.initiativeOrder[prevState.activeTurnIndex];
  const outgoingUnit = units.find((u) => u.id === prevActiveId && u.alive);
  if (outgoingUnit) {
    if (outgoingUnit.status.slowedTurns > 0) outgoingUnit.status.slowedTurns -= 1;
    if (outgoingUnit.status.blindTurns > 0) outgoingUnit.status.blindTurns -= 1;
    if (outgoingUnit.status.rootedTurns > 0) outgoingUnit.status.rootedTurns -= 1;
    if (outgoingUnit.status.fearedTurns > 0) outgoingUnit.status.fearedTurns -= 1;
    if (outgoingUnit.status.stunnedTurns > 0) outgoingUnit.status.stunnedTurns -= 1;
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
    if (outgoingUnit.status.viscousTurns > 0) outgoingUnit.status.viscousTurns -= 1;

    if (outgoingUnit.status.slowedTurns > 0) {
      rollVigorResistance(outgoingUnit, 'Lentidão', () => { outgoingUnit.status.slowedTurns = 0; }, prevState.round);
    }
    if (outgoingUnit.status.blindTurns > 0) {
      rollVigorResistance(outgoingUnit, 'Cegueira', () => { outgoingUnit.status.blindTurns = 0; }, prevState.round);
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
    if (outgoingUnit.status.paralyzedTurns > 0) {
      rollVigorResistance(outgoingUnit, 'Paralisia', () => { outgoingUnit.status.paralyzedTurns = 0; }, prevState.round);
    }
    if (outgoingUnit.status.petrifiedTurns > 0) {
      rollVigorResistance(outgoingUnit, 'Petrificação', () => { outgoingUnit.status.petrifiedTurns = 0; }, prevState.round);
    }
    if (outgoingUnit.status.disarmedTurns > 0) {
      rollVigorResistance(
        outgoingUnit,
        'Desarmamento',
        () => {
          outgoingUnit.status.disarmedTurns = 0;
          outgoingUnit.status.disarmDcAmount = 0;
        },
        prevState.round,
      );
    }
    if (outgoingUnit.status.statDebuffTurns > 0) {
      rollVigorResistance(
        outgoingUnit,
        'Praga Profana',
        () => {
          outgoingUnit.status.statDebuffTurns = 0;
          outgoingUnit.status.statDebuffAmount = 0;
        },
        prevState.round,
      );
    }
    if (outgoingUnit.status.shieldStrippedTurns > 0) {
      rollVigorResistance(
        outgoingUnit,
        'Quebra-Escudo',
        () => { outgoingUnit.status.shieldStrippedTurns = 0; },
        prevState.round,
      );
    }
  }

  for (const key of Object.keys(foundUnit.cooldowns)) {
    if (foundUnit.cooldowns[key] > 0) foundUnit.cooldowns[key] -= 1;
  }
  if (foundUnit.status.blessedTurns > 0) foundUnit.status.blessedTurns -= 1;
  if (foundUnit.status.tauntTurns > 0) {
    foundUnit.status.tauntTurns -= 1;
    if (foundUnit.status.tauntTurns === 0) foundUnit.status.tauntedByUnitId = null;
  }
  if (foundUnit.status.markedTurns > 0) {
    foundUnit.status.markedTurns -= 1;
    if (foundUnit.status.markedTurns === 0) foundUnit.status.markedByUnitId = null;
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
    foundUnit.hp = Math.min(foundUnit.maxHp, foundUnit.hp + 24);
    const throneGain = foundUnit.hp - beforeThrone;
    if (throneGain > 0) {
      if (foundUnit.team === 'blue') stats.blueHealingDone += throneGain;
      else stats.redHealingDone += throneGain;
      recordHealSummary(stats, null, foundUnit, throneGain);
      visuals.push({
        id: nextId('vfx'),
        type: 'heal_ring',
        to: { x: foundUnit.x, z: foundUnit.z },
        color: '#a855f7',
        style: 'heal',
      });
      visuals.push({
        id: nextId('vfx'),
        type: 'floating_text',
        to: { x: foundUnit.x, z: foundUnit.z },
        color: '#c084fc',
        text: `+${throneGain} PV Trono`,
      });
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

  const standingOnFire = (grid[foundUnit.z]?.[foundUnit.x]?.fireTurns ?? 0) > 0 && !foundUnit.canFly;
  const firePreRd = standingOnFire
    ? Math.round(6 * getElementMultiplier('Fogo', foundUnit.element))
    : 0;
  const fireRes = standingOnFire
    ? applyRdWithMinimumFloor(firePreRd, foundUnit.magicRd)
    : { finalDamage: 0, mitigated: 0, minFloorApplied: false };
  const fireFloorDmg = fireRes.finalDamage;
  const dotTotal =
    (foundUnit.status.bleedTurns > 0 ? foundUnit.status.bleedDamage || 6 : 0) +
    (foundUnit.status.poisonTurns > 0 ? foundUnit.status.poisonDamage || 8 : 0) +
    (foundUnit.status.burnTurns > 0 ? foundUnit.status.burnDamage || 6 : 0) +
    fireFloorDmg;

  if (foundUnit.status.bleedTurns > 0) foundUnit.status.bleedTurns -= 1;
  if (foundUnit.status.poisonTurns > 0) foundUnit.status.poisonTurns -= 1;
  if (foundUnit.status.burnTurns > 0) foundUnit.status.burnTurns -= 1;

  if (dotTotal > 0) {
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

  // Vigor Resistance saves for ongoing DoTs (Veneno, Sangramento, Combustão)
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
    const checked = finalizeState(
      intermediateState,
      grid,
      units,
      logs,
      stats,
      visuals,
      sounds,
      dicePopups,
    );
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

  return {
    state: {
      ...prevState,
      grid,
      units,
      activeTurnIndex: nextIdx,
      round: nextRound,
      logs,
      stats,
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

  const unit = units.find((u) => u.id === unitId && u.alive);
  if (!unit || unit.usedConsumableThisTurn) {
    return { state: prevState, visuals, sounds, dicePopups };
  }

  if (item === 'potion') {
    if (unit.hp >= unit.maxHp) {
      return { state: prevState, visuals, sounds, dicePopups };
    }
    const before = unit.hp;
    unit.hp = Math.min(unit.maxHp, unit.hp + 36);
    const healed = unit.hp - before;
    unit.usedConsumableThisTurn = true;
    if (unit.team === 'blue') stats.blueHealingDone += healed;
    recordHealSummary(stats, unit, unit, healed);
    sounds.push('heal');
    visuals.push({
      id: nextId('vfx'),
      type: 'heal_ring',
      to: { x: unit.x, z: unit.z },
      color: '#10b981',
      style: 'heal',
    });
    visuals.push({
      id: nextId('vfx'),
      type: 'floating_text',
      to: { x: unit.x, z: unit.z },
      color: '#34d399',
      text: `+${healed} PV`,
      subtext: 'Poção de Cura',
    });
    logs.push({
      id: nextId('log'),
      timestamp: formatTimeNow(),
      round: prevState.round,
      actorId: unit.id,
      actorName: unit.name,
      actorTeam: unit.team,
      actorClass: unit.unitClass,
      category: 'heal',
      title: `${unit.name} usou Poção de Cura (0 PA)`,
      summary: `Restaurou +${healed} PV (${before} → ${unit.hp}).`,
      healAmount: healed,
      hpBefore: before,
      hpAfter: unit.hp,
      maxHp: unit.maxHp,
    });
    return {
      state: { ...prevState, units, logs, stats },
      visuals,
      sounds,
      dicePopups,
    };
  }

  // Antídoto: remove Veneno, Sangramento e Queimadura
  const hasToxin =
    unit.status.poisonTurns > 0 || unit.status.bleedTurns > 0 || unit.status.burnTurns > 0;
  if (!hasToxin) {
    return { state: prevState, visuals, sounds, dicePopups };
  }
  unit.status.poisonTurns = 0;
  unit.status.bleedTurns = 0;
  unit.status.burnTurns = 0;
  unit.usedConsumableThisTurn = true;
  sounds.push('buff');
  visuals.push({
    id: nextId('vfx'),
    type: 'buff_ring',
    to: { x: unit.x, z: unit.z },
    color: '#34d399',
    style: 'buff',
  });
  visuals.push({
    id: nextId('vfx'),
    type: 'floating_text',
    to: { x: unit.x, z: unit.z },
    color: '#34d399',
    text: 'PURIFICADO!',
    subtext: 'Antídoto',
  });
  logs.push({
    id: nextId('log'),
    timestamp: formatTimeNow(),
    round: prevState.round,
    actorId: unit.id,
    actorName: unit.name,
    actorTeam: unit.team,
    actorClass: unit.unitClass,
    category: 'status',
    title: `${unit.name} usou Antídoto (0 PA)`,
    summary: 'Removeu Veneno, Sangramento e Queimadura.',
  });

  return {
    state: { ...prevState, units, logs, stats },
    visuals,
    sounds,
    dicePopups,
  };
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
): ActionResolution {
  const blueAlive = units.some((u) => u.team === 'blue' && u.alive);
  const redAlive = units.some((u) => u.team === 'red' && u.alive);

  let phase = prevState.phase;
  let winner: Team | null = prevState.winner;

  if (!blueAlive || !redAlive) {
    phase = 'gameover';
    winner = blueAlive ? 'blue' : 'red';
    sounds.push(winner === 'blue' ? 'victory' : 'defeat');
    logs.push({
      id: nextId('log'),
      timestamp: formatTimeNow(),
      round: prevState.round,
      actorName: 'Arauto da Arena',
      category: 'system',
      title: winner === 'blue' ? 'VITÓRIA DO TIME AZUL!' : 'VITÓRIA DO TIME VERMELHO!',
      summary: `Combate encerrado na Rodada ${prevState.round}.`,
    });
  }

  return {
    state: {
      ...prevState,
      phase,
      winner,
      grid,
      units,
      logs,
      stats,
    },
    visuals,
    sounds,
    dicePopups,
  };
}
