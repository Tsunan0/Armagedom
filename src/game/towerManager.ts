import { pickRandomHeroHeadId } from './heroHeads';
import {
  addConsumableToBackpack,
  addItemInstanceToBackpack,
  CONSUMABLE_CATALOG,
  consumeFromHeroBackpack,
  getHeroBackpackUsage,
  removeItemInstanceFromBackpack,
  sanitizeRosterBackpacks,
  stripCargoFromBackpack,
} from './backpack';
import { clampDraftAttributesToCap, computeDerivedUnitStats } from './classes';
import {
  ADVANCED_HELMETS,
  ALL_HELMETS,
  AMULETS,
  ARMORS,
  COMMON_AMULETS,
  COMMON_ARMORS,
  COMMON_RINGS,
  createDefaultUnitDraft,
  EQUIPMENT_SETS,
  generateApprenticeLoadout,
  getHeroBaseAttributesForRequirements,
  getSetPiecesForBiome,
  HELMETS,
  inferElementForDraft,
  MAIN_HAND_WEAPONS,
  OFF_HAND_ITEMS,
  RARE_MAIN_HANDS,
  RARE_OFF_HANDS,
  RINGS,
  sanitizeLoadoutForCombatant,
  STARTER_HELMETS,
  STARTER_MAIN_HANDS,
  STARTER_OFF_HANDS,
} from './equipment';
import {
  addItemInstance,
  canImbueElementOnItem,
  equipItemInstanceForRoster,
  formatItemInstanceLabel,
  getHeroUidForSlot,
  getRarityBonusSummary,
  getTowerRefineCap,
  hydrateAndSyncItemInstances,
  performRefineItemInstance,
  rollItemRarity,
  rollRarityBonuses,
} from './itemInstances';
import {
  generateProceduralTowerMap,
  rollProceduralRoomDimensions,
  validateRoomDimensions,
} from './mapGenerator';
import { MONSTER_SUBCLASSES } from './monsters';
import {
  PROFESSION_DEFINITIONS,
  PROFESSION_ORDER,
  resolveProfessionId,
} from './professions';
import { getDefaultHumanAttrsForProfession } from './races';
import {
  addHeroXpToDraft,
  distributeCombatXpPool,
  getMerchantEconomyPctFromSquad,
  getTotalSkillPointsForLevel,
  getXpForNextHeroLevel,
  HERO_XP_THRESHOLDS,
  investAttributePointInDraft,
  investSkillPointInDraft,
  MAX_HERO_LEVEL,
  RESPEC_GOLD_COST,
  respecHeroDraftSkills,
  SKILL_TREES,
} from './skillTree';
import {
  Act1MarketOffer,
  AiPersonaId,
  AmuletId,
  ArenaBiome,
  LegacyArenaBiome,
  ArenaDensityType,
  ArmorId,
  AttributeKey,
  CombatUnit,
  ConsumableId,
  ElementType,
  EquipmentSlotKey,
  HelmetId,
  MainHandId,
  MapSize,
  MatchStats,
  MonsterFamilyId,
  MonsterSubclassId,
  OffHandId,
  OwnedItemInstance,
  PrimaryAttributes,
  ProfessionId,
  RaceId,
  RingId,
  TileData,
  TowerEnemySpec,
  TowerFallenHero,
  TowerFloorResult,
  TowerFloorSpec,
  TowerRecord,
  TowerState,
  TowerXpGainEntry,
  UnitCustomizationDraft,
  WeatherType,
} from './types';

const TOWER_STORAGE_KEY = 'bastion_endless_tower_v2_biblia';
const LEGACY_TOWER_KEYS = ['bastion_endless_tower_v1'];
const TOWER_RECORD_KEY = 'bastion_endless_tower_record_v1';

export const TOWER_MAX_COMBAT_PARTY = 6;
export const TOWER_STARTING_PARTY_SIZE = 3;
export const TOWER_MAX_ROSTER_SOFT_CAP = 12;

const TOWER_HERO_NAMES = [
  'Aldric',
  'Lyra',
  'Thorek',
  'Kaelen',
  'Sera',
  'Garrick',
  'Vesper',
  'Bram',
  'Isolde',
  'Orin',
  'Freya',
  'Dorian',
  'Mirella',
  'Tormund',
  'Caelum',
  'Nyx',
  'Rowan',
  'Sylva',
  'Cassian',
  'Elowen',
  'Ragnar',
  'Helena',
];

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pickRng<T>(arr: T[], rng: () => number): T {
  return arr[Math.floor(rng() * arr.length)];
}

export function createDefaultTowerRecord(): TowerRecord {
  return {
    version: 1,
    highestFloorReached: 0,
    highestFloorCleared: 0,
    totalFloorsCleared: 0,
    totalBossesDefeated: 0,
    totalRunsAttempted: 0,
  };
}

export function loadTowerRecord(): TowerRecord {
  try {
    const raw = localStorage.getItem(TOWER_RECORD_KEY);
    if (!raw) return createDefaultTowerRecord();
    const parsed = JSON.parse(raw) as TowerRecord;
    if (!parsed || parsed.version !== 1) return createDefaultTowerRecord();
    return {
      ...createDefaultTowerRecord(),
      ...parsed,
    };
  } catch {
    return createDefaultTowerRecord();
  }
}

export function saveTowerRecord(record: TowerRecord): void {
  try {
    localStorage.setItem(TOWER_RECORD_KEY, JSON.stringify(record));
  } catch {
    // ignore storage errors
  }
}

export function loadSavedTower(): TowerState | null {
  try {
    for (const oldKey of LEGACY_TOWER_KEYS) {
      localStorage.removeItem(oldKey);
    }
    const raw = localStorage.getItem(TOWER_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as TowerState;
    if (!parsed || parsed.version !== 1 || !Array.isArray(parsed.roster)) {
      return null;
    }
    if (!parsed.active && !parsed.failed) return null;
    return syncTowerRoster(parsed);
  } catch {
    return null;
  }
}

export function saveTowerState(tower: TowerState | null): void {
  try {
    if (!tower) {
      localStorage.removeItem(TOWER_STORAGE_KEY);
      return;
    }
    localStorage.setItem(TOWER_STORAGE_KEY, JSON.stringify(tower));
  } catch {
    // ignore storage errors
  }
}

function distributeConsumablesToTowerRoster(
  roster: UnitCustomizationDraft[],
  deployedIds: string[],
  itemInstances: OwnedItemInstance[],
  consumableId: ConsumableId,
  count: number,
  allowOverloadFallback = false,
): { roster: UnitCustomizationDraft[]; added: number } {
  if (count <= 0 || roster.length === 0) return { roster, added: 0 };
  const nextRoster = roster.map((h) => ({ ...h, backpack: [...(h.backpack ?? [])] }));
  const orderedIndices = [
    ...nextRoster
      .map((_, i) => i)
      .filter((i) => deployedIds.includes(nextRoster[i].draftId)),
    ...nextRoster
      .map((_, i) => i)
      .filter((i) => !deployedIds.includes(nextRoster[i].draftId)),
  ];

  let added = 0;
  for (let n = 0; n < count; n++) {
    let placed = false;
    for (const idx of orderedIndices) {
      const hero = nextRoster[idx];
      const forAttr = getHeroBaseAttributesForRequirements(hero).FOR;
      const nextBp = addConsumableToBackpack(
        hero.backpack,
        consumableId,
        1,
        forAttr,
        itemInstances,
        false,
      );
      if (nextBp) {
        hero.backpack = nextBp;
        added += 1;
        placed = true;
        break;
      }
    }
    if (!placed && allowOverloadFallback && orderedIndices.length > 0) {
      const hero = nextRoster[orderedIndices[0]];
      const forAttr = getHeroBaseAttributesForRequirements(hero).FOR;
      const nextBp = addConsumableToBackpack(
        hero.backpack,
        consumableId,
        1,
        forAttr,
        itemInstances,
        true,
      );
      if (nextBp) {
        hero.backpack = nextBp;
        added += 1;
      }
    }
  }

  return { roster: nextRoster, added };
}

export function canAnyTowerHeroCarryConsumable(
  tower: TowerState,
  consumableId: ConsumableId,
): boolean {
  for (const hero of tower.roster) {
    const forAttr = getHeroBaseAttributesForRequirements(hero).FOR;
    if (
      addConsumableToBackpack(hero.backpack, consumableId, 1, forAttr, tower.itemInstances, false)
    ) {
      return true;
    }
  }
  return false;
}

function syncTowerRoster(tower: TowerState): TowerState {
  const normalizedRoster = tower.roster.map((h) => {
    const prof = resolveProfessionId(h.profession);
    const cleanLoadout = sanitizeLoadoutForCombatant(h.loadout, prof);
    const normalizedBase = {
      ...h,
      profession: prof,
      race: 'human' as RaceId,
      humanBonusAttrs: h.humanBonusAttrs ?? getDefaultHumanAttrsForProfession(prof),
      level: Math.max(1, h.level ?? 1),
      xp: Math.max(0, h.xp ?? 0),
      skillPoints: Math.max(0, h.skillPoints ?? 0),
      attributePoints: Math.max(0, h.attributePoints ?? 0),
      skills: h.skills ?? {},
      loadout: cleanLoadout,
    };
    return clampDraftAttributesToCap(normalizedBase).draft;
  });

  const hydrated = hydrateAndSyncItemInstances({
    roster: normalizedRoster,
    existingInstances: tower.itemInstances,
    existingNextUid: tower.nextItemUid,
    legacyMainHands: tower.unlockedMainHands,
    legacyOffHands: tower.unlockedOffHands,
    legacyArmors: tower.unlockedArmors,
    legacyHelmets: tower.unlockedHelmets,
    legacyRings: tower.unlockedRings,
    legacyAmulets: tower.unlockedAmulets,
    legacyImbuedMainHands: tower.imbuedMainHands,
    legacyImbuedArmors: tower.imbuedArmors,
  });

  let validDeployed = tower.deployedIds
    .filter((id) => hydrated.roster.some((h) => h.draftId === id))
    .slice(0, TOWER_MAX_COMBAT_PARTY);

  if (validDeployed.length === 0 && hydrated.roster.length > 0) {
    validDeployed = hydrated.roster
      .slice(0, TOWER_MAX_COMBAT_PARTY)
      .map((h) => h.draftId);
  }

  let sanitizedRoster: UnitCustomizationDraft[] = sanitizeRosterBackpacks(
    hydrated.roster,
    hydrated.itemInstances,
  ).map((h) => {
    const validTarget =
      h.defaultAutoPersonaTargetDraftId &&
      h.defaultAutoPersonaTargetDraftId !== h.draftId &&
      validDeployed.includes(h.defaultAutoPersonaTargetDraftId)
        ? h.defaultAutoPersonaTargetDraftId
        : null;
    return {
      ...h,
      defaultAutoPersonaTargetDraftId: validTarget,
    };
  });

  // Migrate legacy Tower saves (or brand-new towers) from shared pouch into per-hero FOR backpacks
  const anyExistingConsumableInBp = sanitizedRoster.some(
    (h) => getHeroBackpackUsage(h.backpack, hydrated.itemInstances, 0).totalConsumables > 0,
  );
  if (!tower.backpacksInitialized && !anyExistingConsumableInBp && sanitizedRoster.length > 0) {
    const legacySeeds: Array<[ConsumableId, number]> = [
      ['potion', Math.max(0, tower.potions ?? 0)],
      ['greater_potion', Math.max(0, tower.greaterPotions ?? 0)],
      ['mana_herb', Math.max(0, tower.manaHerbs ?? 0)],
      ['antidote', Math.max(0, tower.antidotes ?? 0)],
      ['elemental_oil', Math.max(0, tower.elementalOils ?? 0)],
      ['ward_scroll', Math.max(0, tower.wardScrolls ?? 0)],
    ];
    for (const [cid, qty] of legacySeeds) {
      if (qty > 0) {
        sanitizedRoster = distributeConsumablesToTowerRoster(
          sanitizedRoster,
          validDeployed,
          hydrated.itemInstances,
          cid,
          qty,
          true,
        ).roster;
      }
    }
  }

  let potions = 0;
  let greaterPotions = 0;
  let manaHerbs = 0;
  let antidotes = 0;
  let elementalOils = 0;
  let wardScrolls = 0;
  for (const h of sanitizedRoster) {
    const usage = getHeroBackpackUsage(h.backpack, hydrated.itemInstances, 0);
    potions += usage.potionCount;
    greaterPotions += usage.greaterPotionCount;
    manaHerbs += usage.manaHerbCount;
    antidotes += usage.antidoteCount;
    elementalOils += usage.elementalOilCount;
    wardScrolls += usage.wardScrollCount;
  }

  return {
    ...tower,
    potions,
    greaterPotions,
    manaHerbs,
    antidotes,
    elementalOils,
    wardScrolls,
    backpacksInitialized: true,
    skillManuals: Math.max(0, tower.skillManuals ?? 0),
    oridecon: Math.max(0, tower.oridecon ?? 0),
    elunium: Math.max(0, tower.elunium ?? 0),
    nextItemUid: hydrated.nextItemUid,
    itemInstances: hydrated.itemInstances,
    unlockedMainHands: hydrated.unlockedMainHands,
    unlockedOffHands: hydrated.unlockedOffHands,
    unlockedArmors: hydrated.unlockedArmors,
    unlockedHelmets: hydrated.unlockedHelmets,
    unlockedRings: hydrated.unlockedRings,
    unlockedAmulets: hydrated.unlockedAmulets,
    roster: sanitizedRoster,
    deployedIds: validDeployed,
  };
}

export function createRandomizedTowerStartingParty(
  seed = Math.floor(Math.random() * 899999) + 100000,
): UnitCustomizationDraft[] {
  const rng = mulberry32((seed ^ 0x4b1d92f3) >>> 0);

  // Shuffle professions deterministically so all 3 starting heroes have distinct roles
  const profPool = [...PROFESSION_ORDER];
  for (let i = profPool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [profPool[i], profPool[j]] = [profPool[j], profPool[i]];
  }
  const chosenProfs = profPool.slice(0, TOWER_STARTING_PARTY_SIZE);

  // Shuffle names
  const namePool = [...TOWER_HERO_NAMES];
  for (let i = namePool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [namePool[i], namePool[j]] = [namePool[j], namePool[i]];
  }

  const drafts: UnitCustomizationDraft[] = [];

  for (let i = 0; i < TOWER_STARTING_PARTY_SIZE; i++) {
    const prof = chosenProfs[i];
    const name = namePool[i % namePool.length];
    const profLabel = PROFESSION_DEFINITIONS[prof].name;
    const baseAttrs = rollVariedAttributesForTowerRecruit(prof, rng);

    // Super-basic "de Aprendiz" starter gear: random valid Apprentice weapon, basic armor, NO ring/amulet
    const cleanLoadout = generateApprenticeLoadout(prof, rng, true);

    const d = createDefaultUnitDraft('blue', 'combatant', `${name}, ${profLabel}`, false, {
      profession: prof,
    });
    d.draftId = `tower_hero_${i + 1}_${Math.floor(rng() * 8999 + 1000)}`;
    d.baseAttributesOverride = baseAttrs;
    d.humanBonusAttrs = getDefaultHumanAttrsForProfession(prof);
    d.loadout = cleanLoadout;
    d.element = inferElementForDraft(cleanLoadout.armorElement);
    d.level = 1;
    d.xp = 0;
    d.skillPoints = 1;
    d.skills = {};

    // Randomly spend the Lv 1 skill point on a valid Tier 1 skill of this profession
    const tier1Nodes = (SKILL_TREES[prof] ?? []).filter(
      (n) => n.tier === 1 && !n.prerequisite,
    );
    let finalizedDraft = d;
    if (tier1Nodes.length > 0) {
      const pickedSkill = pickRng(tier1Nodes, rng);
      finalizedDraft = investSkillPointInDraft(d, pickedSkill.id);
    }

    drafts.push(finalizedDraft);
  }

  return drafts;
}

export function createInitialTowerDrafts(count: number): UnitCustomizationDraft[] {
  return createRandomizedTowerStartingParty().slice(
    0,
    Math.max(1, Math.min(TOWER_STARTING_PARTY_SIZE, Math.floor(count))),
  );
}

export interface TowerInitialDifficultyProfile {
  score: number;
  tier: 'mild' | 'balanced' | 'challenging';
  label: string;
  enemyCount: number;
  includeTier2Count: number;
  hpScale: number;
  damageScale: number;
  rdBonus: number;
  dcBonus: number;
  threatRating: number;
}

export function evaluateTowerStartingPartyDifficulty(
  drafts: UnitCustomizationDraft[],
): TowerInitialDifficultyProfile {
  let score = 0;
  let hasHealer = false;
  let hasTank = false;
  let hasRangedOrMagic = false;

  for (const h of drafts) {
    const prof = resolveProfessionId(h.profession);
    const cleanLoadout = sanitizeLoadoutForCombatant(h.loadout, prof);
    const derived = computeDerivedUnitStats(
      prof,
      'human',
      cleanLoadout,
      h.humanBonusAttrs ?? getDefaultHumanAttrsForProfession(prof),
      h.baseAttributesOverride,
      undefined,
      h.skills ?? {},
      h.allocatedAttributes,
    );

    const heroLevel = Math.max(1, h.level ?? 1);
    score +=
      derived.maxHp * 0.25 +
      (derived.physicalRd + derived.magicRd) * 1.5 +
      (derived.weaponDamage + derived.magicGearDamage) * 1.2 +
      derived.attackDcBonus * 1.5 +
      (heroLevel - 1) * 14;

    if (prof === 'acolyte' || (h.skills?.acolyte_heal ?? 0) > 0) hasHealer = true;
    if (prof === 'swordsman' || derived.hasShield || derived.physicalRd >= 6) hasTank = true;
    if (derived.isRangedWeapon || prof === 'mage' || prof === 'archer' || prof === 'gunslinger') {
      hasRangedOrMagic = true;
    }
    if (cleanLoadout.ring !== 'none') score += 5;
    if (cleanLoadout.amulet !== 'none') score += 5;
  }

  if (hasHealer) score += 14;
  if (hasTank) score += 10;
  if (hasRangedOrMagic) score += 8;

  const rounded = Math.round(score);

  if (rounded < 142) {
    return {
      score: rounded,
      tier: 'mild',
      label: 'Inicial Branda',
      enemyCount: 2,
      includeTier2Count: 0,
      hpScale: 0.74,
      damageScale: 0.84,
      rdBonus: 0,
      dcBonus: -1,
      threatRating: 1,
    };
  }
  if (rounded < 170) {
    return {
      score: rounded,
      tier: 'balanced',
      label: 'Inicial Equilibrada',
      enemyCount: 3,
      includeTier2Count: 0,
      hpScale: 0.85,
      damageScale: 0.94,
      rdBonus: 0,
      dcBonus: 0,
      threatRating: 2,
    };
  }
  return {
    score: rounded,
    tier: 'challenging',
    label: 'Inicial Desafiadora',
    enemyCount: 3,
    includeTier2Count: 1,
    hpScale: 0.96,
    damageScale: 1.02,
    rdBonus: 1,
    dcBonus: 0,
    threatRating: 3,
  };
}

function rollVariedAttributesForTowerRecruit(
  profession: ProfessionId,
  rng: () => number,
): PrimaryAttributes {
  const safeProf = resolveProfessionId(profession);
  const base = { ...PROFESSION_DEFINITIONS[safeProf].baseAttributes };
  const keys: AttributeKey[] = ['FOR', 'DEX', 'AGI', 'INT', 'VIG'];
  const inc = pickRng(keys, rng);
  const decPool = keys.filter((k) => k !== inc && base[k] > 1);
  if (decPool.length > 0 && base[inc] < 5) {
    const dec = pickRng(decPool, rng);
    base[inc] += 1;
    base[dec] -= 1;
  }
  return base;
}

export function rollTowerRecruitHero(
  targetLevel: number,
  usedLabels: string[],
  floor: number,
  rng: () => number = Math.random,
): UnitCustomizationDraft {
  const profession = pickRng(PROFESSION_ORDER, rng);
  const loadout = generateApprenticeLoadout(profession, rng, true);

  const availableNames = TOWER_HERO_NAMES.filter(
    (n) => !usedLabels.some((u) => u.startsWith(n)),
  );
  const firstName = pickRng(
    availableNames.length > 0 ? availableNames : TOWER_HERO_NAMES,
    rng,
  );
  const profShort = PROFESSION_DEFINITIONS[profession].name;
  const clampedLevel = Math.max(1, Math.min(MAX_HERO_LEVEL, Math.round(targetLevel)));

  return {
    draftId: `tower_rec_${floor}_${Math.random().toString(36).slice(2, 7)}`,
    team: 'blue',
    unitClass: 'combatant',
    isMonster: false,
    profession,
    gender: 'male',
    headSpriteId: pickRandomHeroHeadId('male', rng),
    label: `${firstName}, ${profShort}`,
    race: 'human',
    humanBonusAttrs: getDefaultHumanAttrsForProfession(profession),
    baseAttributesOverride: rollVariedAttributesForTowerRecruit(profession, rng),
    level: clampedLevel,
    xp: HERO_XP_THRESHOLDS[clampedLevel] ?? 0,
    skillPoints: getTotalSkillPointsForLevel(clampedLevel),
    skills: {},
    element: inferElementForDraft(loadout.armorElement),
    loadout,
  };
}

interface BiomeEnemyPool {
  biome: LegacyArenaBiome;
  label: string;
  weathers: WeatherType[];
  boss: { family: MonsterFamilyId; subclass: MonsterSubclassId; label: string };
  tier1: Array<{ family: MonsterFamilyId; subclass: MonsterSubclassId }>;
  tier2: Array<{ family: MonsterFamilyId; subclass: MonsterSubclassId }>;
  tier3: Array<{ family: MonsterFamilyId; subclass: MonsterSubclassId }>;
}

const BIOME_CONFIGS: Record<LegacyArenaBiome, BiomeEnemyPool> = {
  default: {
    biome: 'default',
    label: 'Arredores de Prontera (Torre)',
    weathers: ['clear', 'fog', 'darkness', 'storm'],
    boss: { family: 'campos_prontera', subclass: 'yoyo', label: 'Yoyo Rei de Prontera' },
    tier1: [
      { family: 'campos_prontera', subclass: 'poring' },
      { family: 'campos_prontera', subclass: 'fabre' },
      { family: 'campos_prontera', subclass: 'pupa' },
      { family: 'campos_prontera', subclass: 'lunatico' },
    ],
    tier2: [
      { family: 'campos_prontera', subclass: 'chonchon' },
      { family: 'campos_prontera', subclass: 'rocker' },
      { family: 'campos_prontera', subclass: 'mandragora' },
      { family: 'campos_prontera', subclass: 'poporing' },
    ],
    tier3: [
      { family: 'campos_prontera', subclass: 'mandragora' },
      { family: 'campos_prontera', subclass: 'poporing' },
      { family: 'campos_prontera', subclass: 'creamy' },
      { family: 'campos_prontera', subclass: 'yoyo' },
    ],
  },
  forest: {
    biome: 'forest',
    label: 'Arredores de Payon (Torre)',
    weathers: ['clear', 'sunny', 'fog', 'storm'],
    boss: { family: 'floresta_pantano', subclass: 'salgueiro_anciao', label: 'Salgueiro Ancião de Payon' },
    tier1: [
      { family: 'campos_prontera', subclass: 'poring' },
      { family: 'campos_prontera', subclass: 'fabre' },
      { family: 'campos_prontera', subclass: 'pupa' },
      { family: 'campos_prontera', subclass: 'lunatico' },
    ],
    tier2: [
      { family: 'floresta_pantano', subclass: 'sapo_rodda' },
      { family: 'floresta_pantano', subclass: 'salgueiro' },
      { family: 'floresta_pantano', subclass: 'esporo' },
      { family: 'floresta_pantano', subclass: 'esporo' },
      { family: 'floresta_pantano', subclass: 'rabo_de_verme' },
      { family: 'floresta_pantano', subclass: 'jiboia' },
    ],
    tier3: [
      { family: 'floresta_pantano', subclass: 'esporo' },
      { family: 'floresta_pantano', subclass: 'esporo' },
      { family: 'floresta_pantano', subclass: 'jiboia' },
      { family: 'floresta_pantano', subclass: 'rabo_de_verme' },
      { family: 'floresta_pantano', subclass: 'besouro_chifre' },
      { family: 'floresta_pantano', subclass: 'esporo_venenoso' },
    ],
  },
  cavern: {
    biome: 'cavern',
    label: 'Esgotos de Prontera (Torre)',
    weathers: ['cave', 'darkness'],
    boss: { family: 'esgotos_catacumbas', subclass: 'zumbi', label: 'Senhor Zumbi dos Esgotos' },
    tier1: [
      { family: 'esgotos_catacumbas', subclass: 'ovo_besouro_ladrao' },
      { family: 'esgotos_catacumbas', subclass: 'besouro_ladrao' },
      { family: 'campos_prontera', subclass: 'fabre' },
      { family: 'campos_prontera', subclass: 'pupa' },
    ],
    tier2: [
      { family: 'esgotos_catacumbas', subclass: 'besouro_ladrao_femea' },
      { family: 'esgotos_catacumbas', subclass: 'familiar' },
      { family: 'esgotos_catacumbas', subclass: 'poporing' },
      { family: 'esgotos_catacumbas', subclass: 'zumbi' },
    ],
    tier3: [
      { family: 'esgotos_catacumbas', subclass: 'zumbi' },
      { family: 'esgotos_catacumbas', subclass: 'esporo_venenoso' },
      { family: 'esgotos_catacumbas', subclass: 'poporing' },
      { family: 'esgotos_catacumbas', subclass: 'esqueleto_bestiario' },
    ],
  },
  snow: {
    biome: 'snow',
    label: 'Arredores de Prontera — Nevasca',
    weathers: ['blizzard', 'clear'],
    boss: { family: 'campos_prontera', subclass: 'creamy', label: 'Creamy Anciã da Nevasca' },
    tier1: [
      { family: 'campos_prontera', subclass: 'poring' },
      { family: 'campos_prontera', subclass: 'lunatico' },
      { family: 'deserto_savana', subclass: 'filhote_lobo_deserto' },
    ],
    tier2: [
      { family: 'floresta_pantano', subclass: 'sapo_rodda' },
      { family: 'deserto_savana', subclass: 'condor' },
      { family: 'campos_prontera', subclass: 'mandragora' },
      { family: 'campos_prontera', subclass: 'creamy' },
    ],
    tier3: [
      { family: 'campos_prontera', subclass: 'creamy' },
      { family: 'campos_prontera', subclass: 'yoyo' },
      { family: 'campos_prontera', subclass: 'mandragora' },
      { family: 'esgotos_catacumbas', subclass: 'zumbi' },
    ],
  },
  volcanic: {
    biome: 'volcanic',
    label: 'Deserto de Sograt (Torre)',
    weathers: ['sunny', 'storm', 'clear'],
    boss: { family: 'deserto_savana', subclass: 'pecopeco', label: 'PecoPeco Alfa de Sograt' },
    tier1: [
      { family: 'deserto_savana', subclass: 'drops' },
      { family: 'deserto_savana', subclass: 'picky' },
      { family: 'campos_prontera', subclass: 'chonchon' },
    ],
    tier2: [
      { family: 'deserto_savana', subclass: 'filhote_lobo_deserto' },
      { family: 'deserto_savana', subclass: 'condor' },
      { family: 'deserto_savana', subclass: 'andre' },
      { family: 'deserto_savana', subclass: 'muka' },
    ],
    tier3: [
      { family: 'deserto_savana', subclass: 'andre' },
      { family: 'deserto_savana', subclass: 'muka' },
      { family: 'deserto_savana', subclass: 'pecopeco' },
      { family: 'deserto_savana', subclass: 'condor' },
    ],
  },
};

const BIOME_ORDER: LegacyArenaBiome[] = ['default', 'forest', 'cavern', 'snow', 'volcanic'];
const DENSITY_OPTIONS: ArenaDensityType[] = ['open', 'tactical', 'mixed', 'closed'];

interface ThematicEncounterTemplate {
  themeName: string;
  leader: { family: MonsterFamilyId; subclass: MonsterSubclassId; label: string };
  minions: Array<{ family: MonsterFamilyId; subclass: MonsterSubclassId }>;
  support?: Array<{ family: MonsterFamilyId; subclass: MonsterSubclassId }>;
  minFloor?: number;
}

const THEMATIC_ENCOUNTERS_BY_BIOME: Record<LegacyArenaBiome, ThematicEncounterTemplate[]> = {
  default: [
    {
      themeName: 'Prado dos Porings',
      leader: { family: 'campos_prontera', subclass: 'lunatico', label: 'Lunático Líder' },
      minions: [
        { family: 'campos_prontera', subclass: 'poring' },
        { family: 'campos_prontera', subclass: 'fabre' },
      ],
      support: [{ family: 'campos_prontera', subclass: 'pupa' }],
    },
    {
      themeName: 'Enxame de Chonchons',
      leader: { family: 'campos_prontera', subclass: 'rocker', label: 'Rocker Regente' },
      minions: [
        { family: 'campos_prontera', subclass: 'chonchon' },
        { family: 'campos_prontera', subclass: 'fabre' },
      ],
      support: [{ family: 'campos_prontera', subclass: 'pupa' }],
    },
    {
      themeName: 'Bando dos Besouros-Ladrões',
      leader: { family: 'esgotos_catacumbas', subclass: 'besouro_ladrao_femea', label: 'Fêmea Alfa da Ninhada' },
      minions: [
        { family: 'esgotos_catacumbas', subclass: 'besouro_ladrao' },
        { family: 'esgotos_catacumbas', subclass: 'ovo_besouro_ladrao' },
      ],
    },
    {
      themeName: 'Ronda dos Esqueletos',
      leader: { family: 'esgotos_catacumbas', subclass: 'esqueleto_bestiario', label: 'Esqueleto Vigia' },
      minions: [
        { family: 'esgotos_catacumbas', subclass: 'esqueleto_bestiario' },
        { family: 'esgotos_catacumbas', subclass: 'familiar' },
      ],
      minFloor: 2,
    },
    {
      themeName: 'Clube das Mandrágoras & Yoyos',
      leader: { family: 'campos_prontera', subclass: 'yoyo', label: 'Yoyo Provocador' },
      minions: [
        { family: 'campos_prontera', subclass: 'mandragora' },
        { family: 'campos_prontera', subclass: 'poporing' },
      ],
      support: [{ family: 'campos_prontera', subclass: 'creamy' }],
      minFloor: 4,
    },
    {
      themeName: 'Bosque das Creamys & Poporings',
      leader: { family: 'campos_prontera', subclass: 'creamy', label: 'Creamy Encantada' },
      minions: [
        { family: 'campos_prontera', subclass: 'poporing' },
        { family: 'campos_prontera', subclass: 'pupa' },
      ],
      support: [{ family: 'campos_prontera', subclass: 'yoyo' }],
      minFloor: 4,
    },
  ],
  forest: [
    {
      themeName: 'Pântano dos Sapos de Rodda',
      leader: { family: 'floresta_pantano', subclass: 'sapo_rodda', label: 'Sapo de Rodda Alfa' },
      minions: [
        { family: 'floresta_pantano', subclass: 'sapo_rodda' },
        { family: 'campos_prontera', subclass: 'poring' },
      ],
    },
    {
      themeName: 'Bosque dos Salgueiros',
      leader: { family: 'floresta_pantano', subclass: 'salgueiro', label: 'Salgueiro Guardião' },
      minions: [
        { family: 'floresta_pantano', subclass: 'salgueiro' },
        { family: 'campos_prontera', subclass: 'fabre' },
      ],
      support: [{ family: 'campos_prontera', subclass: 'pupa' }],
    },
    {
      themeName: 'Colmeia dos Zangões',
      leader: { family: 'floresta_pantano', subclass: 'zangao', label: 'Zangão Rainha' },
      minions: [
        { family: 'floresta_pantano', subclass: 'zangao' },
        { family: 'campos_prontera', subclass: 'chonchon' },
      ],
      minFloor: 2,
    },
    {
      themeName: 'Maré de Esporos de Payon',
      leader: { family: 'floresta_pantano', subclass: 'esporo_venenoso', label: 'Esporo Venenoso Alfa' },
      minions: [
        { family: 'floresta_pantano', subclass: 'esporo' },
        { family: 'floresta_pantano', subclass: 'esporo' },
        { family: 'floresta_pantano', subclass: 'esporo' },
      ],
      support: [{ family: 'floresta_pantano', subclass: 'rabo_de_verme' }],
      minFloor: 4,
    },
    {
      themeName: 'Emboscada de Jiboias & Rabos de Verme',
      leader: { family: 'floresta_pantano', subclass: 'jiboia', label: 'Jiboia Predadora' },
      minions: [
        { family: 'floresta_pantano', subclass: 'rabo_de_verme' },
        { family: 'floresta_pantano', subclass: 'esporo' },
        { family: 'floresta_pantano', subclass: 'jiboia' },
      ],
      minFloor: 4,
    },
    {
      themeName: 'Vanguarda de Besouros-Chifre',
      leader: { family: 'floresta_pantano', subclass: 'besouro_chifre', label: 'Besouro-Chifre Blindado' },
      minions: [
        { family: 'floresta_pantano', subclass: 'esporo_venenoso' },
        { family: 'floresta_pantano', subclass: 'esporo' },
      ],
      support: [{ family: 'floresta_pantano', subclass: 'jiboia' }],
      minFloor: 5,
    },
  ],
  cavern: [
    {
      themeName: 'Ninhada dos Esgotos',
      leader: { family: 'esgotos_catacumbas', subclass: 'besouro_ladrao_femea', label: 'Matriarca Besouro-Ladrão' },
      minions: [
        { family: 'esgotos_catacumbas', subclass: 'besouro_ladrao' },
        { family: 'esgotos_catacumbas', subclass: 'ovo_besouro_ladrao' },
      ],
    },
    {
      themeName: 'Bando de Familiares',
      leader: { family: 'esgotos_catacumbas', subclass: 'familiar', label: 'Familiar Sombrio' },
      minions: [
        { family: 'esgotos_catacumbas', subclass: 'familiar' },
        { family: 'esgotos_catacumbas', subclass: 'besouro_ladrao' },
      ],
    },
    {
      themeName: 'Cripta dos Esqueletos',
      leader: { family: 'esgotos_catacumbas', subclass: 'esqueleto_bestiario', label: 'Esqueleto Capitão' },
      minions: [
        { family: 'esgotos_catacumbas', subclass: 'esqueleto_bestiario' },
        { family: 'esgotos_catacumbas', subclass: 'familiar' },
      ],
      minFloor: 2,
    },
    {
      themeName: 'Cripta dos Zumbis Pútridos',
      leader: { family: 'esgotos_catacumbas', subclass: 'zumbi', label: 'Zumbi Pútrido Alfa' },
      minions: [
        { family: 'esgotos_catacumbas', subclass: 'zumbi' },
        { family: 'esgotos_catacumbas', subclass: 'poporing' },
      ],
      support: [{ family: 'esgotos_catacumbas', subclass: 'esporo_venenoso' }],
      minFloor: 4,
    },
    {
      themeName: 'Esgoto Tóxico de Esporos & Poporings',
      leader: { family: 'esgotos_catacumbas', subclass: 'esporo_venenoso', label: 'Esporo Tóxico Alfa' },
      minions: [
        { family: 'esgotos_catacumbas', subclass: 'poporing' },
        { family: 'esgotos_catacumbas', subclass: 'esporo_venenoso' },
        { family: 'esgotos_catacumbas', subclass: 'zumbi' },
      ],
      minFloor: 4,
    },
  ],
  snow: [
    {
      themeName: 'Alcateia dos Lobos Gélidos',
      leader: { family: 'deserto_savana', subclass: 'filhote_lobo_deserto', label: 'Lobo Líder da Neve' },
      minions: [
        { family: 'deserto_savana', subclass: 'filhote_lobo_deserto' },
        { family: 'campos_prontera', subclass: 'lunatico' },
      ],
    },
    {
      themeName: 'Lagoa dos Sapos & Porings',
      leader: { family: 'floresta_pantano', subclass: 'sapo_rodda', label: 'Sapo de Rodda Glacial' },
      minions: [
        { family: 'floresta_pantano', subclass: 'sapo_rodda' },
        { family: 'campos_prontera', subclass: 'poring' },
      ],
    },
    {
      themeName: 'Revoada das Creamys & Mandrágoras',
      leader: { family: 'campos_prontera', subclass: 'creamy', label: 'Creamy da Nevasca' },
      minions: [
        { family: 'campos_prontera', subclass: 'mandragora' },
        { family: 'campos_prontera', subclass: 'yoyo' },
      ],
      support: [{ family: 'campos_prontera', subclass: 'poporing' }],
      minFloor: 4,
    },
    {
      themeName: 'Patrulha de Yoyos & Zumbis',
      leader: { family: 'campos_prontera', subclass: 'yoyo', label: 'Yoyo das Neves' },
      minions: [
        { family: 'esgotos_catacumbas', subclass: 'zumbi' },
        { family: 'campos_prontera', subclass: 'creamy' },
      ],
      minFloor: 4,
    },
  ],
  volcanic: [
    {
      themeName: 'Oásis dos Drops',
      leader: { family: 'deserto_savana', subclass: 'drops', label: 'Drops Incandescente' },
      minions: [
        { family: 'deserto_savana', subclass: 'drops' },
        { family: 'deserto_savana', subclass: 'picky' },
      ],
    },
    {
      themeName: 'Território dos Pickys',
      leader: { family: 'deserto_savana', subclass: 'condor', label: 'Condor das Dunas' },
      minions: [
        { family: 'deserto_savana', subclass: 'picky' },
        { family: 'deserto_savana', subclass: 'drops' },
      ],
    },
    {
      themeName: 'Formigueiro de Andre em Sograt',
      leader: { family: 'deserto_savana', subclass: 'andre', label: 'Andre Soldado Alfa' },
      minions: [
        { family: 'deserto_savana', subclass: 'andre' },
        { family: 'deserto_savana', subclass: 'andre' },
        { family: 'deserto_savana', subclass: 'muka' },
      ],
      minFloor: 4,
    },
    {
      themeName: 'Cactal dos Mukas',
      leader: { family: 'deserto_savana', subclass: 'muka', label: 'Muka Espinhoso Alfa' },
      minions: [
        { family: 'deserto_savana', subclass: 'muka' },
        { family: 'deserto_savana', subclass: 'andre' },
      ],
      support: [{ family: 'deserto_savana', subclass: 'pecopeco' }],
      minFloor: 4,
    },
    {
      themeName: 'Estouro dos PecoPecos',
      leader: { family: 'deserto_savana', subclass: 'pecopeco', label: 'PecoPeco Líder' },
      minions: [
        { family: 'deserto_savana', subclass: 'pecopeco' },
        { family: 'deserto_savana', subclass: 'muka' },
        { family: 'deserto_savana', subclass: 'andre' },
      ],
      minFloor: 5,
    },
  ],
};

export function generateTowerFloorSpec(
  floor: number,
  partySize: number,
  towerSeed: number,
  initialPartyDrafts?: UnitCustomizationDraft[],
): TowerFloorSpec {
  const floorSeed = (towerSeed + floor * 7919) >>> 0;
  const rng = mulberry32(floorSeed);
  const isBossFloor = floor % 5 === 0;
  const floor1Calibration =
    floor === 1 && initialPartyDrafts && initialPartyDrafts.length > 0
      ? evaluateTowerStartingPartyDifficulty(initialPartyDrafts)
      : null;

  // Choose procedural biome (rotate varied biomes so consecutive floors feel distinct)
  const biomePool = BIOME_ORDER.filter((_, idx) => idx !== (floor + towerSeed) % BIOME_ORDER.length);
  const biome = pickRng(biomePool.length > 0 ? biomePool : BIOME_ORDER, rng);
  const cfg = BIOME_CONFIGS[biome];
  const weather = pickRng(cfg.weathers, rng);
  const density: ArenaDensityType = isBossFloor
    ? pickRng(['tactical', 'mixed'], rng)
    : pickRng(DENSITY_OPTIONS, rng);

  const effectiveParty = Math.max(1, Math.min(TOWER_MAX_COMBAT_PARTY, partySize));

  // Gradual endless difficulty scaling (Floor 1 calibrated by randomized starting party strength)
  const baseHpScale = floor1Calibration
    ? floor1Calibration.hpScale
    : floor === 1
      ? 0.85
      : floor === 2
        ? 0.95
        : floor === 3
          ? 1.05
          : Number((1.05 + (floor - 3) * 0.11).toFixed(2));
  const bossHpScale = Number(Math.max(1.05, baseHpScale * 1.0).toFixed(2));
  const baseRdBonus = floor1Calibration
    ? floor1Calibration.rdBonus
    : floor <= 2
      ? 0
      : Math.min(12, Math.floor((floor - 1) / 2));
  const baseDcBonus = floor1Calibration
    ? floor1Calibration.dcBonus
    : floor <= 3
      ? 0
      : Math.min(8, Math.floor((floor - 2) / 3));
  const baseDamageScale = floor1Calibration
    ? floor1Calibration.damageScale
    : floor <= 2
      ? 0.95
      : Number((1.0 + (floor - 2) * 0.06).toFixed(2));

  const themeCandidates = THEMATIC_ENCOUNTERS_BY_BIOME[biome].filter(
    (t) => (t.minFloor ?? 1) <= floor,
  );
  const advancedThemes = themeCandidates.filter((t) => (t.minFloor ?? 1) >= 4);
  const chosenPool =
    floor >= 4 && advancedThemes.length > 0 && rng() < 0.8
      ? advancedThemes
      : themeCandidates.length > 0
        ? themeCandidates
        : THEMATIC_ENCOUNTERS_BY_BIOME[biome];
  const theme = pickRng(chosenPool, rng);

  const enemies: TowerEnemySpec[] = [];
  const labelCounts = new Map<string, number>();

  const pushEnemy = (
    family: MonsterFamilyId,
    subclass: MonsterSubclassId,
    opts?: {
      isBoss?: boolean;
      customLabel?: string;
      hpMult?: number;
      damageMult?: number;
      rdDelta?: number;
      dcDelta?: number;
      monsterVariant?: 'armored' | 'colossal';
      visualScale?: number;
      footprintSize?: 1 | 2 | 3;
    },
  ) => {
    const isBoss = Boolean(opts?.isBoss);
    const baseName = opts?.customLabel ?? MONSTER_SUBCLASSES[subclass].name;
    const count = (labelCounts.get(baseName) ?? 0) + 1;
    labelCounts.set(baseName, count);
    const label = isBoss
      ? `${baseName} [Chefe]`
      : count > 1
        ? `${baseName} ${count}`
        : baseName;
    const hpScale = Number(
      Math.max(0.28, (isBoss ? bossHpScale : baseHpScale) * (opts?.hpMult ?? 1)).toFixed(2),
    );
    const damageScale = Number(
      Math.max(0.54, baseDamageScale * (opts?.damageMult ?? (isBoss ? 1.05 : 1))).toFixed(2),
    );
    const rdBonus = Math.max(0, baseRdBonus + (opts?.rdDelta ?? (isBoss ? 1 : 0)));
    const dcBonus = Math.max(0, baseDcBonus + (opts?.dcDelta ?? (isBoss ? 1 : 0)));
    enemies.push({
      family,
      subclass,
      label,
      isBoss,
      hpScale,
      rdBonus,
      dcBonus,
      damageScale,
      monsterVariant: opts?.monsterVariant,
      visualScale: opts?.visualScale,
      footprintSize: opts?.footprintSize ?? (isBoss ? 3 : 1),
    });
  };

  let roomArchetype: 'horde' | 'pack_leader' | 'armored_vanguard' | 'elite' | 'boss' = 'horde';
  let themeDisplay = theme.themeName;

  if (isBossFloor) {
    roomArchetype = 'boss';
    themeDisplay = `${cfg.boss.label} & ${theme.themeName}`;
    pushEnemy(cfg.boss.family, cfg.boss.subclass, {
      isBoss: true,
      customLabel: cfg.boss.label,
      footprintSize: 3,
    });
    // Thematic escort swarm: more numerous, weaker minions to populate the 4x boss arena
    const escortCount = Math.max(4, Math.min(8, effectiveParty + 2 + Math.floor(floor / 8)));
    for (let i = 0; i < escortCount; i++) {
      const picked = pickRng(theme.minions, rng);
      pushEnemy(picked.family, picked.subclass, {
        hpMult: 0.36,
        damageMult: 0.72,
        rdDelta: -2,
      });
    }
  } else {
    // Strongly favor hordes & packs to populate 4x arenas: horde ~54%, pack_leader ~26%, elite ~12%, armored_vanguard ~8%
    const roll = rng();
    if (roll < 0.54) {
      roomArchetype = 'horde';
      const minHorde = floor1Calibration
        ? Math.max(6, floor1Calibration.enemyCount + 3)
        : Math.max(7, effectiveParty + 4);
      const maxHorde = floor1Calibration
        ? Math.min(10, minHorde + 3)
        : Math.min(15, Math.max(10, effectiveParty * 3 + Math.floor(floor / 2)));
      const hordeCount = minHorde + Math.floor(rng() * (Math.max(0, maxHorde - minHorde) + 1));
      // Numerous weaker swarm enemies so AoE and movement shine on larger maps
      const swarmHpMult = hordeCount >= 12 ? 0.3 : hordeCount >= 9 ? 0.35 : 0.4;
      const swarmDmgMult = hordeCount >= 12 ? 0.62 : hordeCount >= 9 ? 0.68 : 0.74;

      const hasRareSupport = Boolean(theme.support && theme.support.length > 0 && rng() < 0.35);
      const supportSlots = hasRareSupport ? 1 : 0;
      for (let i = 0; i < hordeCount - supportSlots; i++) {
        const picked = pickRng(theme.minions, rng);
        pushEnemy(picked.family, picked.subclass, {
          hpMult: swarmHpMult,
          damageMult: swarmDmgMult,
          rdDelta: -2,
        });
      }
      if (hasRareSupport && theme.support) {
        const sup = pickRng(theme.support, rng);
        pushEnemy(sup.family, sup.subclass, {
          hpMult: swarmHpMult + 0.08,
          damageMult: swarmDmgMult,
          rdDelta: -1,
        });
      }
    } else if (roll < 0.8) {
      roomArchetype = 'pack_leader';
      const minPack = 6;
      const maxPack = floor1Calibration ? 7 : Math.min(11, Math.max(7, effectiveParty * 2 + 2));
      const totalPack = minPack + Math.floor(rng() * (Math.max(0, maxPack - minPack) + 1));
      const minionCount = Math.max(5, totalPack - 1);

      // Thematic Alpha / Mini-Boss Leader (Grande 2x2)
      pushEnemy(theme.leader.family, theme.leader.subclass, {
        customLabel: `${theme.leader.label} [Alfa]`,
        hpMult: floor1Calibration ? 1.18 : 1.32,
        damageMult: 1.0,
        rdDelta: 1,
        dcDelta: 1,
        footprintSize: 2,
      });

      const minionHpMult = minionCount >= 7 ? 0.36 : 0.42;
      const minionDmgMult = minionCount >= 7 ? 0.68 : 0.74;
      const includeSupport = Boolean(theme.support && theme.support.length > 0 && rng() < 0.3);
      for (let i = 0; i < minionCount; i++) {
        const picked =
          includeSupport && i === minionCount - 1 && theme.support
            ? pickRng(theme.support, rng)
            : pickRng(theme.minions, rng);
        pushEnemy(picked.family, picked.subclass, {
          hpMult: minionHpMult,
          damageMult: minionDmgMult,
          rdDelta: -2,
        });
      }
    } else if (roll < 0.92) {
      roomArchetype = 'elite';
      const escortCount = floor1Calibration
        ? 3
        : Math.max(4, Math.min(7, effectiveParty + 2));
      // Elite centerpiece (Grande 2x2) + weaker flankers to fill the 4x room
      pushEnemy(theme.leader.family, theme.leader.subclass, {
        customLabel: `${theme.leader.label} [Elite]`,
        hpMult: 1.32,
        damageMult: 1.04,
        rdDelta: 1,
        dcDelta: 1,
        footprintSize: 2,
      });
      for (let i = 0; i < escortCount; i++) {
        const picked =
          theme.support && theme.support.length > 0 && i === escortCount - 1 && rng() < 0.45
            ? pickRng(theme.support, rng)
            : pickRng(theme.minions, rng);
        pushEnemy(picked.family, picked.subclass, {
          hpMult: 0.48,
          damageMult: 0.78,
          rdDelta: -1,
        });
      }
    } else {
      // Armored Vanguard: Grande 2x2 Colossal & Blindado leaders + weaker skirmishers
      roomArchetype = 'armored_vanguard';
      const vanguardCount = floor1Calibration
        ? 2
        : Math.max(2, Math.min(3, Math.ceil(effectiveParty * 0.75)));

      pushEnemy(theme.leader.family, theme.leader.subclass, {
        customLabel: `${theme.leader.label} [Colossal]`,
        hpMult: floor1Calibration ? 1.7 : 1.85,
        damageMult: 1.0,
        rdDelta: 2,
        monsterVariant: 'colossal',
        footprintSize: 2,
      });

      for (let i = 1; i < vanguardCount; i++) {
        const picked = pickRng(theme.minions, rng);
        const subName = MONSTER_SUBCLASSES[picked.subclass].name;
        pushEnemy(picked.family, picked.subclass, {
          customLabel: `${subName} [Blindado]`,
          hpMult: floor1Calibration ? 1.52 : 1.62,
          damageMult: 1.0,
          rdDelta: 2,
          monsterVariant: 'armored',
          footprintSize: 2,
        });
      }

      for (let i = 0; i < 2; i++) {
        const picked = pickRng(theme.minions, rng);
        pushEnemy(picked.family, picked.subclass, {
          hpMult: 0.38,
          damageMult: 0.7,
          rdDelta: -2,
        });
      }
    }
  }

  const initialEntities = effectiveParty + enemies.length;
  const dims = rollProceduralRoomDimensions(initialEntities, floorSeed, {
    minExtra: isBossFloor ? 3 : 0,
    maxSideCap: Math.min(64, Math.max(44, Math.ceil(initialEntities * 4) + 5)),
  });
  const mapSize: MapSize = Math.max(dims.width, dims.height);

  const threatRating = floor1Calibration
    ? floor1Calibration.threatRating
    : Math.min(10, Math.max(1, Math.ceil(floor / 2)));
  const rewardGold = Math.max(1, Math.round(((isBossFloor ? 65 : 28) + floor * 6) * 0.6));

  const archetypeLabel =
    roomArchetype === 'boss'
      ? `Chefe Enorme + Horda (${enemies.length} inimigos)`
      : roomArchetype === 'horde'
        ? `Horda Temática · ${enemies.length} inimigos menores`
        : roomArchetype === 'pack_leader'
          ? `Matilha / Bando com Alfa · ${enemies.length} inimigos`
          : roomArchetype === 'armored_vanguard'
            ? `Vanguarda Blindada · ${enemies.length} colossos resistentes`
            : `Esquadrão de Elite · ${enemies.length} inimigos desafiadores`;

  return {
    floor,
    seed: floorSeed,
    title: isBossFloor
      ? `Andar ${floor} · Guardião da Torre`
      : `Andar ${floor} · ${themeDisplay}`,
    subtitle: floor1Calibration
      ? `${floor1Calibration.label} · ${archetypeLabel}`
      : `${cfg.label} · ${archetypeLabel}`,
    biome,
    weather,
    mapSize,
    mapWidth: dims.width,
    mapHeight: dims.height,
    density,
    isBossFloor,
    roomArchetype,
    themeName: themeDisplay,
    threatRating,
    enemies,
    rewardGold,
  };
}

export function generateTowerMarketOffers(
  floor: number,
  seed: number,
  biome?: ArenaBiome,
): Act1MarketOffer[] {
  const rng = mulberry32((seed + floor * 4391) >>> 0);
  const offers: Act1MarketOffer[] = [];
  const allowRare = floor >= 3;
  const rarityTier = Math.max(1, Math.ceil(floor / 2));
  const priceMultForRarity = (r: 'normal' | 'rare' | 'epic') =>
    r === 'epic' ? 1.85 : r === 'rare' ? 1.35 : 1.0;

  // 2 Common Weapons (guaranteed non-set)
  const weaponPool = allowRare
    ? [...RARE_MAIN_HANDS, ...STARTER_MAIN_HANDS]
    : [...STARTER_MAIN_HANDS];
  const chosenWeapons = new Set<MainHandId>();
  for (let i = 0; i < 2; i++) {
    const avail = weaponPool.filter((w) => !chosenWeapons.has(w) && w !== 'unarmed_fists');
    if (avail.length === 0) break;
    const mh = pickRng(avail, rng);
    chosenWeapons.add(mh);
    const def = MAIN_HAND_WEAPONS[mh];
    const rarity = rollItemRarity(rarityTier, false, rng);
    const rBonus = rollRarityBonuses(rarity, 'mainHand', mh, rng);
    const rSummary = getRarityBonusSummary('mainHand', mh, rarity, rBonus.rarePassive, rBonus.epicTrigger);
    offers.push({
      id: `tw_wp_${mh}_${floor}_${i}`,
      kind: 'weapon',
      title: def.name,
      subtitle: `${rSummary ? `${rSummary} · ` : ''}${def.effectText}`,
      price: Math.round((def.rarity === 'rare' ? 58 : 34) * priceMultForRarity(rarity)),
      mainHandId: mh,
      rarity,
      ...rBonus,
    });
  }

  // 1 Common Offhand (guaranteed non-set)
  const ohPool = (allowRare ? [...STARTER_OFF_HANDS, ...RARE_OFF_HANDS] : STARTER_OFF_HANDS).filter(
    (x) => x !== 'none',
  );
  if (ohPool.length > 0) {
    const oh = pickRng(ohPool, rng);
    const def = OFF_HAND_ITEMS[oh];
    const rarity = rollItemRarity(rarityTier, false, rng);
    const rBonus = rollRarityBonuses(rarity, 'offHand', oh, rng);
    const rSummary = getRarityBonusSummary('offHand', oh, rarity, rBonus.rarePassive, rBonus.epicTrigger);
    offers.push({
      id: `tw_oh_${oh}_${floor}`,
      kind: 'offhand',
      title: def.name,
      subtitle: `${rSummary ? `${rSummary} · ` : ''}${def.effectText}`,
      price: Math.round((RARE_OFF_HANDS.includes(oh) ? 48 : 28) * priceMultForRarity(rarity)),
      offHandId: oh,
      rarity,
      ...rBonus,
    });
  }

  // 1 Common Armor (guaranteed non-set)
  const armorId = pickRng(COMMON_ARMORS, rng);
  const armorDef = ARMORS[armorId];
  {
    const rarity = rollItemRarity(rarityTier, false, rng);
    const rBonus = rollRarityBonuses(rarity, 'armor', armorId, rng);
    const rSummary = getRarityBonusSummary('armor', armorId, rarity, rBonus.rarePassive, rBonus.epicTrigger);
    offers.push({
      id: `tw_ar_${armorId}_${floor}`,
      kind: 'armor',
      title: armorDef.name,
      subtitle: `${rSummary ? `${rSummary} · ` : ''}${armorDef.effectText}`,
      price: Math.round((armorDef.physicalRd >= 9 ? 52 : 34) * priceMultForRarity(rarity)),
      armorId,
      rarity,
      ...rBonus,
    });
  }

  // 1 Helmet (Elmo, Capuz ou Coroa/Tiara)
  {
    const hmPool = floor >= 6 ? ALL_HELMETS : STARTER_HELMETS;
    const hmId = pickRng(hmPool, rng);
    const hmDef = HELMETS[hmId];
    const rarity = rollItemRarity(rarityTier, false, rng);
    const rBonus = rollRarityBonuses(rarity, 'helmet', hmId, rng);
    const rSummary = getRarityBonusSummary('helmet', hmId, rarity, rBonus.rarePassive, rBonus.epicTrigger);
    offers.push({
      id: `tw_hm_${hmId}_${floor}`,
      kind: 'helmet',
      title: hmDef.name,
      subtitle: `${rSummary ? `${rSummary} · ` : ''}${hmDef.effectText}`,
      price: Math.round((hmDef.requirements.minLevel >= 3 ? 50 : 34) * priceMultForRarity(rarity)),
      helmetId: hmId,
      rarity,
      ...rBonus,
    });
  }

  // 1 Common Ring or Amulet (guaranteed non-set)
  if (rng() < 0.5) {
    const rId = pickRng(COMMON_RINGS, rng);
    const rDef = RINGS[rId];
    const rarity = rollItemRarity(rarityTier, false, rng);
    const rBonus = rollRarityBonuses(rarity, 'ring', rId, rng);
    const rSummary = getRarityBonusSummary('ring', rId, rarity, rBonus.rarePassive, rBonus.epicTrigger);
    offers.push({
      id: `tw_rg_${rId}_${floor}`,
      kind: 'ring',
      title: rDef.name,
      subtitle: `${rSummary ? `${rSummary} · ` : ''}${rDef.effectText}`,
      price: Math.round(42 * priceMultForRarity(rarity)),
      ringId: rId,
      rarity,
      ...rBonus,
    });
  } else {
    const aId = pickRng(COMMON_AMULETS, rng);
    const aDef = AMULETS[aId];
    const rarity = rollItemRarity(rarityTier, false, rng);
    const rBonus = rollRarityBonuses(rarity, 'amulet', aId, rng);
    const rSummary = getRarityBonusSummary('amulet', aId, rarity, rBonus.rarePassive, rBonus.epicTrigger);
    offers.push({
      id: `tw_am_${aId}_${floor}`,
      kind: 'amulet',
      title: aDef.name,
      subtitle: `${rSummary ? `${rSummary} · ` : ''}${aDef.effectText}`,
      price: Math.round(42 * priceMultForRarity(rarity)),
      amuletId: aId,
      rarity,
      ...rBonus,
    });
  }

  // Exactly 1 Set Piece per pause visit, priced identically to common items of its category
  {
    const setPool = getSetPiecesForBiome(biome);
    const pickedSet = pickRng(setPool, rng);
    if (pickedSet) {
      const rarity = rollItemRarity(rarityTier, false, rng);
      const rBonus = rollRarityBonuses(rarity, pickedSet.slot, pickedSet.itemId, rng);
      const rSummary = getRarityBonusSummary(
        pickedSet.slot,
        pickedSet.itemId,
        rarity,
        rBonus.rarePassive,
        rBonus.epicTrigger,
      );
      if (pickedSet.slot === 'mainHand') {
        const def = MAIN_HAND_WEAPONS[pickedSet.itemId as MainHandId];
        offers.push({
          id: `tw_set_${pickedSet.itemId}_${floor}`,
          kind: 'weapon',
          title: def.name,
          subtitle: `${rSummary ? `${rSummary} · ` : ''}${def.effectText}`,
          price: Math.round(34 * priceMultForRarity(rarity)),
          mainHandId: pickedSet.itemId as MainHandId,
          rarity,
          ...rBonus,
        });
      } else if (pickedSet.slot === 'offHand') {
        const def = OFF_HAND_ITEMS[pickedSet.itemId as OffHandId];
        offers.push({
          id: `tw_set_${pickedSet.itemId}_${floor}`,
          kind: 'offhand',
          title: def.name,
          subtitle: `${rSummary ? `${rSummary} · ` : ''}${def.effectText}`,
          price: Math.round(28 * priceMultForRarity(rarity)),
          offHandId: pickedSet.itemId as OffHandId,
          rarity,
          ...rBonus,
        });
      } else if (pickedSet.slot === 'armor') {
        const def = ARMORS[pickedSet.itemId as ArmorId];
        offers.push({
          id: `tw_set_${pickedSet.itemId}_${floor}`,
          kind: 'armor',
          title: def.name,
          subtitle: `${rSummary ? `${rSummary} · ` : ''}${def.effectText}`,
          price: Math.round((def.physicalRd >= 9 ? 52 : 34) * priceMultForRarity(rarity)),
          armorId: pickedSet.itemId as ArmorId,
          rarity,
          ...rBonus,
        });
      } else if (pickedSet.slot === 'ring') {
        const def = RINGS[pickedSet.itemId as RingId];
        offers.push({
          id: `tw_set_${pickedSet.itemId}_${floor}`,
          kind: 'ring',
          title: def.name,
          subtitle: `${rSummary ? `${rSummary} · ` : ''}${def.effectText}`,
          price: Math.round(42 * priceMultForRarity(rarity)),
          ringId: pickedSet.itemId as RingId,
          rarity,
          ...rBonus,
        });
      } else {
        const def = AMULETS[pickedSet.itemId as AmuletId];
        offers.push({
          id: `tw_set_${pickedSet.itemId}_${floor}`,
          kind: 'amulet',
          title: def.name,
          subtitle: `${rSummary ? `${rSummary} · ` : ''}${def.effectText}`,
          price: Math.round(42 * priceMultForRarity(rarity)),
          amuletId: pickedSet.itemId as AmuletId,
          rarity,
          ...rBonus,
        });
      }
    }
  }

  // Skill Manual
  offers.push({
    id: `tw_manual_${floor}`,
    kind: 'skill_manual',
    title: 'Manual de Técnica',
    subtitle: '+1 Ponto de Habilidade livre para qualquer herói vivo.',
    price: 45,
  });

  // Infinite consumables (all 6 campaign consumables — stored in per-hero FOR backpacks)
  offers.push({
    id: `tw_potion_${floor}`,
    kind: 'potion',
    title: `${CONSUMABLE_CATALOG.potion.name} (+36 PV)`,
    subtitle: `${CONSUMABLE_CATALOG.potion.effectText} Vai para a mochila do herói.`,
    price: CONSUMABLE_CATALOG.potion.marketPrice,
  });

  offers.push({
    id: `tw_greater_potion_${floor}`,
    kind: 'greater_potion',
    title: `${CONSUMABLE_CATALOG.greater_potion.name} (+72 PV)`,
    subtitle: `${CONSUMABLE_CATALOG.greater_potion.effectText} Vai para a mochila do herói.`,
    price: CONSUMABLE_CATALOG.greater_potion.marketPrice,
  });

  offers.push({
    id: `tw_mana_herb_${floor}`,
    kind: 'mana_herb',
    title: `${CONSUMABLE_CATALOG.mana_herb.name} (+8 PM)`,
    subtitle: `${CONSUMABLE_CATALOG.mana_herb.effectText} Vai para a mochila do herói.`,
    price: CONSUMABLE_CATALOG.mana_herb.marketPrice,
  });

  offers.push({
    id: `tw_antidote_${floor}`,
    kind: 'antidote',
    title: CONSUMABLE_CATALOG.antidote.name,
    subtitle: `${CONSUMABLE_CATALOG.antidote.effectText} Vai para a mochila do herói.`,
    price: CONSUMABLE_CATALOG.antidote.marketPrice,
  });

  offers.push({
    id: `tw_elemental_oil_${floor}`,
    kind: 'elemental_oil',
    title: CONSUMABLE_CATALOG.elemental_oil.name,
    subtitle: `${CONSUMABLE_CATALOG.elemental_oil.effectText} Vai para a mochila do herói.`,
    price: CONSUMABLE_CATALOG.elemental_oil.marketPrice,
  });

  offers.push({
    id: `tw_ward_scroll_${floor}`,
    kind: 'ward_scroll',
    title: CONSUMABLE_CATALOG.ward_scroll.name,
    subtitle: `${CONSUMABLE_CATALOG.ward_scroll.effectText} Vai para a mochila do herói.`,
    price: CONSUMABLE_CATALOG.ward_scroll.marketPrice,
  });

  // Repeatable forge refinement minerals
  offers.push({
    id: `tw_oridecon_${floor}`,
    kind: 'oridecon',
    title: 'Oridecon (×1)',
    subtitle: 'Minério de forja para aprimorar qualquer arma (+1 até +5 · +2 Dano/nível).',
    price: 20,
    quantity: 1,
  });

  offers.push({
    id: `tw_elunium_${floor}`,
    kind: 'elunium',
    title: 'Elunium (×1)',
    subtitle: 'Minério de forja para aprimorar armaduras e escudos (+1 até +5 · +1 RD/nível).',
    price: 20,
    quantity: 1,
  });

  return offers;
}

export function createNewTowerState(
  startingDrafts?: UnitCustomizationDraft[],
  seed = Math.floor(Math.random() * 899999) + 100000,
  startingGoldOverride?: number,
): TowerState {
  const sourceDrafts =
    startingDrafts && startingDrafts.length > 0
      ? startingDrafts.slice(0, TOWER_MAX_COMBAT_PARTY)
      : createRandomizedTowerStartingParty(seed);

  let itemInstances: OwnedItemInstance[] = [];
  let nextItemUid = 1;

  const unlockedMainHands: MainHandId[] = [];
  const unlockedOffHands: OffHandId[] = [];
  const unlockedArmors: ArmorId[] = [];
  const unlockedRings: RingId[] = [];
  const unlockedAmulets: AmuletId[] = [];

  const cleanDrafts = sourceDrafts.map((d, idx) => {
    const prof = resolveProfessionId(d.profession);
    const baseLoadout = sanitizeLoadoutForCombatant(d.loadout, prof);
    const boundLoadout = { ...baseLoadout };

    if (boundLoadout.mainHand !== 'unarmed_fists') {
      unlockedMainHands.push(boundLoadout.mainHand);
      const res = addItemInstance(itemInstances, nextItemUid, 'mainHand', boundLoadout.mainHand, {
        refineLevel: boundLoadout.mainHandRefine ?? 0,
        imbuedElement: boundLoadout.imbuedElement,
        rarity: boundLoadout.mainHandRarity,
        rarePassive: boundLoadout.mainHandRarePassive,
        epicTrigger: boundLoadout.mainHandEpicTrigger,
      });
      itemInstances = res.instances;
      nextItemUid = res.nextItemUid;
      boundLoadout.mainHandUid = res.created?.uid;
    }

    if (boundLoadout.offHand !== 'none') {
      unlockedOffHands.push(boundLoadout.offHand);
      const res = addItemInstance(itemInstances, nextItemUid, 'offHand', boundLoadout.offHand, {
        refineLevel: boundLoadout.offHandRefine ?? 0,
        rarity: boundLoadout.offHandRarity,
        rarePassive: boundLoadout.offHandRarePassive,
        epicTrigger: boundLoadout.offHandEpicTrigger,
      });
      itemInstances = res.instances;
      nextItemUid = res.nextItemUid;
      boundLoadout.offHandUid = res.created?.uid;
    }

    unlockedArmors.push(boundLoadout.armor);
    {
      const res = addItemInstance(itemInstances, nextItemUid, 'armor', boundLoadout.armor, {
        refineLevel: boundLoadout.armorRefine ?? 0,
        imbuedElement: boundLoadout.armorElement,
        rarity: boundLoadout.armorRarity,
        rarePassive: boundLoadout.armorRarePassive,
        epicTrigger: boundLoadout.armorEpicTrigger,
      });
      itemInstances = res.instances;
      nextItemUid = res.nextItemUid;
      boundLoadout.armorUid = res.created?.uid;
    }

    if (boundLoadout.ring !== 'none') {
      unlockedRings.push(boundLoadout.ring);
      const res = addItemInstance(itemInstances, nextItemUid, 'ring', boundLoadout.ring, {
        rarity: boundLoadout.ringRarity,
        rarePassive: boundLoadout.ringRarePassive,
        epicTrigger: boundLoadout.ringEpicTrigger,
      });
      itemInstances = res.instances;
      nextItemUid = res.nextItemUid;
      boundLoadout.ringUid = res.created?.uid;
    }

    if (boundLoadout.amulet !== 'none') {
      unlockedAmulets.push(boundLoadout.amulet);
      const res = addItemInstance(itemInstances, nextItemUid, 'amulet', boundLoadout.amulet, {
        rarity: boundLoadout.amuletRarity,
        rarePassive: boundLoadout.amuletRarePassive,
        epicTrigger: boundLoadout.amuletEpicTrigger,
      });
      itemInstances = res.instances;
      nextItemUid = res.nextItemUid;
      boundLoadout.amuletUid = res.created?.uid;
    }

    const heroLevel = Math.max(1, Math.min(MAX_HERO_LEVEL, d.level ?? 1));
    const heroXp = d.xp ?? (HERO_XP_THRESHOLDS[heroLevel] ?? 0);

    return {
      ...d,
      draftId: d.draftId || `tower_hero_${idx + 1}`,
      team: 'blue' as const,
      unitClass: 'combatant' as const,
      isMonster: false,
      profession: prof,
      race: 'human' as RaceId,
      humanBonusAttrs: d.humanBonusAttrs ?? getDefaultHumanAttrsForProfession(prof),
      level: heroLevel,
      xp: heroXp,
      skillPoints: Math.max(0, d.skillPoints ?? 0),
      skills: { ...(d.skills ?? {}) },
      startingHp: undefined,
      startingPm: undefined,
      exhausted: false,
      element: inferElementForDraft(boundLoadout.armorElement),
      loadout: boundLoadout,
    };
  });

  const floor1Spec = generateTowerFloorSpec(1, cleanDrafts.length, seed, cleanDrafts);

  const record = loadTowerRecord();
  saveTowerRecord({
    ...record,
    highestFloorReached: Math.max(record.highestFloorReached, 1),
    totalRunsAttempted: record.totalRunsAttempted + 1,
  });

  const startingGold =
    startingGoldOverride !== undefined ? Math.max(0, Math.round(startingGoldOverride)) : 60;

  const state: TowerState = syncTowerRoster({
    version: 1,
    active: true,
    failed: false,
    seed,
    floor: 1,
    highestFloorCleared: 0,
    bossesDefeated: 0,
    gold: startingGold,
    potions: 3,
    greaterPotions: 0,
    manaHerbs: 1,
    antidotes: 2,
    elementalOils: 0,
    wardScrolls: 0,
    backpacksInitialized: false,
    skillManuals: 0,
    oridecon: 1,
    elunium: 1,
    nextItemUid,
    itemInstances,
    lastRefineResult: null,
    roster: cleanDrafts,
    deployedIds: cleanDrafts.map((h) => h.draftId),
    fallenHeroes: [],
    unlockedMainHands,
    unlockedOffHands,
    unlockedArmors,
    unlockedRings,
    unlockedAmulets,
    imbuedMainHands: {},
    imbuedArmors: {},
    pauseActive: true,
    healerUsedThisPause: false,
    marketOffers: generateTowerMarketOffers(1, seed, floor1Spec.biome),
    currentFloorSpec: floor1Spec,
    lastFloorResult: null,
    awaitingSummary: false,
  });

  saveTowerState(state);
  return state;
}

export function getTowerEffectiveMarketPrice(tower: TowerState, basePrice: number): number {
  const discountPct = getMerchantEconomyPctFromSquad(tower.roster);
  return Math.max(1, Math.round(basePrice * (1 - discountPct / 100)));
}

export function getTowerEffectiveSellValue(
  tower: TowerState,
  slot: EquipmentSlotKey,
  itemId: string,
  refineLevel = 0,
): number {
  let base = 14;
  if (slot === 'mainHand') {
    const def = MAIN_HAND_WEAPONS[itemId as MainHandId];
    base = def?.rarity === 'rare' ? 28 : 16;
  } else if (slot === 'offHand') {
    base = RARE_OFF_HANDS.includes(itemId as OffHandId) ? 24 : 14;
  } else if (slot === 'armor') {
    const def = ARMORS[itemId as ArmorId];
    base = (def?.physicalRd ?? 0) >= 10 ? 24 : 15;
  } else if (slot === 'helmet') {
    base = ADVANCED_HELMETS.includes(itemId as HelmetId) ? 24 : 15;
  } else {
    base = 20;
  }
  const scaled = Math.round(base * (1 + Math.max(0, refineLevel) * 0.15));
  const overchargePct = getMerchantEconomyPctFromSquad(tower.roster);
  return Math.max(1, Math.round(scaled * (1 + overchargePct / 100)));
}

export function toggleDeployHeroInTower(tower: TowerState, draftId: string): TowerState {
  if (!tower.roster.some((h) => h.draftId === draftId)) return tower;
  const isDeployed = tower.deployedIds.includes(draftId);
  let nextDeployed: string[];
  if (isDeployed) {
    if (tower.deployedIds.length <= 1) return tower; // Keep at least 1 hero deployed
    nextDeployed = tower.deployedIds.filter((id) => id !== draftId);
  } else {
    if (tower.deployedIds.length >= TOWER_MAX_COMBAT_PARTY) return tower;
    nextDeployed = [...tower.deployedIds, draftId];
  }
  const next = syncTowerRoster({
    ...tower,
    deployedIds: nextDeployed,
  });
  saveTowerState(next);
  return next;
}

export function setHeroAutoPersonaInTower(
  tower: TowerState,
  draftId: string,
  personaId: AiPersonaId | null,
  targetDraftId?: string | null,
): TowerState {
  if (!tower.roster.some((h) => h.draftId === draftId)) return tower;

  const supportsTarget =
    personaId === 'protective_bulwark' || personaId === 'ally_follower';
  const validTarget =
    supportsTarget &&
    targetDraftId &&
    targetDraftId !== draftId &&
    tower.deployedIds.includes(targetDraftId)
      ? targetDraftId
      : null;

  const nextRoster = tower.roster.map((h) =>
    h.draftId === draftId
      ? {
          ...h,
          defaultAutoPersona: personaId,
          defaultAutoPersonaTargetDraftId: validTarget,
        }
      : h,
  );

  const next = syncTowerRoster({
    ...tower,
    roster: nextRoster,
  });
  saveTowerState(next);
  return next;
}

export function transferBackpackEntryInTower(
  tower: TowerState,
  fromDraftId: string,
  toDraftId: string,
  entryId: string,
): TowerState {
  if (fromDraftId === toDraftId) return tower;
  const fromHero = tower.roster.find((h) => h.draftId === fromDraftId);
  const toHero = tower.roster.find((h) => h.draftId === toDraftId);
  if (!fromHero || !toHero) return tower;

  const entry = (fromHero.backpack ?? []).find((e) => e.id === entryId);
  if (!entry) return tower;

  const toFor = getHeroBaseAttributesForRequirements(toHero).FOR;
  let nextFromBp = [...(fromHero.backpack ?? [])];
  let nextToBp: typeof nextFromBp | null = null;

  if (entry.kind === 'consumable' && entry.consumableId) {
    nextToBp = addConsumableToBackpack(
      toHero.backpack,
      entry.consumableId,
      1,
      toFor,
      tower.itemInstances,
      false,
    );
    if (!nextToBp) return tower;
    nextFromBp = consumeFromHeroBackpack(fromHero.backpack, entry.consumableId).backpack;
  } else if (entry.kind === 'item' && entry.itemUid !== undefined) {
    nextToBp = addItemInstanceToBackpack(
      toHero.backpack,
      entry.itemUid,
      toFor,
      tower.itemInstances,
      false,
    );
    if (!nextToBp) return tower;
    nextFromBp = removeItemInstanceFromBackpack(fromHero.backpack, entry.itemUid);
  } else {
    return tower;
  }

  const nextRoster = tower.roster.map((h) => {
    if (h.draftId === fromDraftId) return { ...h, backpack: nextFromBp };
    if (h.draftId === toDraftId) return { ...h, backpack: nextToBp! };
    return h;
  });

  const next = syncTowerRoster({
    ...tower,
    roster: nextRoster,
  });
  saveTowerState(next);
  return next;
}

export function investSkillPointInTower(
  tower: TowerState,
  draftId: string,
  skillId: string,
): TowerState {
  const hero = tower.roster.find((h) => h.draftId === draftId);
  if (!hero) return tower;
  const updated = investSkillPointInDraft(hero, skillId);
  if (updated === hero) return tower;
  const next = syncTowerRoster({
    ...tower,
    roster: tower.roster.map((h) => (h.draftId === draftId ? updated : h)),
  });
  saveTowerState(next);
  return next;
}

export function investAttributePointInTower(
  tower: TowerState,
  draftId: string,
  attr: AttributeKey,
): TowerState {
  const hero = tower.roster.find((h) => h.draftId === draftId);
  if (!hero) return tower;
  const updated = investAttributePointInDraft(hero, attr);
  if (updated === hero) return tower;

  const before = computeDerivedUnitStats(
    resolveProfessionId(hero.profession),
    hero.race,
    hero.loadout,
    hero.humanBonusAttrs,
    hero.baseAttributesOverride,
    undefined,
    hero.skills,
    hero.allocatedAttributes,
    hero.level ?? 1,
  );
  const after = computeDerivedUnitStats(
    resolveProfessionId(updated.profession),
    updated.race,
    updated.loadout,
    updated.humanBonusAttrs,
    updated.baseAttributesOverride,
    undefined,
    updated.skills,
    updated.allocatedAttributes,
    updated.level ?? 1,
  );
  const hpGain = Math.max(0, after.maxHp - before.maxHp);
  const adjustedDraft: UnitCustomizationDraft = {
    ...updated,
    startingHp:
      updated.startingHp !== undefined
        ? Math.min(after.maxHp, updated.startingHp + hpGain) >= after.maxHp
          ? undefined
          : Math.min(after.maxHp, updated.startingHp + hpGain)
        : undefined,
  };

  const next = syncTowerRoster({
    ...tower,
    roster: tower.roster.map((h) => (h.draftId === draftId ? adjustedDraft : h)),
  });
  saveTowerState(next);
  return next;
}

export function respecHeroInTower(tower: TowerState, draftId: string): TowerState {
  const cost = getTowerEffectiveMarketPrice(tower, RESPEC_GOLD_COST);
  if (tower.gold < cost) return tower;
  const hero = tower.roster.find((h) => h.draftId === draftId);
  if (!hero) return tower;
  const updated = respecHeroDraftSkills(hero);
  if (updated === hero) return tower;

  const after = computeDerivedUnitStats(
    resolveProfessionId(updated.profession),
    updated.race,
    updated.loadout,
    updated.humanBonusAttrs,
    updated.baseAttributesOverride,
    undefined,
    updated.skills,
    updated.allocatedAttributes,
  );
  const clampedDraft: UnitCustomizationDraft = {
    ...updated,
    startingHp:
      updated.startingHp !== undefined
        ? Math.min(after.maxHp, updated.startingHp) >= after.maxHp
          ? undefined
          : Math.min(after.maxHp, updated.startingHp)
        : undefined,
  };

  const next = syncTowerRoster({
    ...tower,
    gold: tower.gold - cost,
    roster: tower.roster.map((h) => (h.draftId === draftId ? clampedDraft : h)),
  });
  saveTowerState(next);
  return next;
}

export function useSkillManualInTower(tower: TowerState, draftId: string): TowerState {
  if ((tower.skillManuals ?? 0) <= 0) return tower;
  if (!tower.roster.some((h) => h.draftId === draftId)) return tower;
  const next = syncTowerRoster({
    ...tower,
    skillManuals: tower.skillManuals - 1,
    roster: tower.roster.map((h) =>
      h.draftId === draftId ? { ...h, skillPoints: (h.skillPoints ?? 0) + 1 } : h,
    ),
  });
  saveTowerState(next);
  return next;
}

export function useConsumableOutsideCombatInTower(
  tower: TowerState,
  draftId: string,
  consumableId: 'potion' | 'greater_potion' | 'mana_herb',
): TowerState {
  const hero = tower.roster.find((h) => h.draftId === draftId);
  if (!hero) return tower;

  const derived = computeDerivedUnitStats(
    resolveProfessionId(hero.profession),
    hero.race,
    hero.loadout,
    hero.humanBonusAttrs,
    hero.baseAttributesOverride,
    undefined,
    hero.skills,
    hero.allocatedAttributes,
  );
  const curHp = hero.startingHp ?? derived.maxHp;
  const curPm = hero.startingPm ?? derived.maxPm;

  if (consumableId === 'mana_herb') {
    if (curPm >= derived.maxPm) return tower;
  } else {
    if (curHp >= derived.maxHp) return tower;
  }

  const getCountFor = (h: UnitCustomizationDraft) => {
    const usage = getHeroBackpackUsage(h.backpack, tower.itemInstances, 0);
    if (consumableId === 'greater_potion') return usage.greaterPotionCount;
    if (consumableId === 'mana_herb') return usage.manaHerbCount;
    return usage.potionCount;
  };

  let donorId: string | null = null;
  if (getCountFor(hero) > 0) {
    donorId = hero.draftId;
  } else {
    const other = tower.roster.find((h) => getCountFor(h) > 0);
    if (other) donorId = other.draftId;
  }
  if (!donorId) return tower;

  const healAmt = consumableId === 'greater_potion' ? 72 : 36;
  const nextHp =
    consumableId === 'mana_herb' ? curHp : Math.min(derived.maxHp, curHp + healAmt);
  const nextPm =
    consumableId === 'mana_herb' ? Math.min(derived.maxPm, curPm + 8) : curPm;

  const nextRoster = tower.roster.map((h) => {
    let updated = h;
    if (h.draftId === donorId) {
      updated = {
        ...updated,
        backpack: consumeFromHeroBackpack(updated.backpack, consumableId).backpack,
      };
    }
    if (h.draftId === draftId) {
      updated = {
        ...updated,
        startingHp: nextHp >= derived.maxHp ? undefined : nextHp,
        startingPm: nextPm >= derived.maxPm ? undefined : nextPm,
      };
    }
    return updated;
  });

  const next = syncTowerRoster({
    ...tower,
    roster: nextRoster,
  });
  saveTowerState(next);
  return next;
}

export function usePotionOutsideCombatInTower(
  tower: TowerState,
  draftId: string,
): TowerState {
  return useConsumableOutsideCombatInTower(tower, draftId, 'potion');
}

export function equipItemInTower(
  tower: TowerState,
  draftId: string,
  slot: EquipmentSlotKey,
  targetUidOrNone: number | 'none' | 'unarmed_fists',
): TowerState {
  const nextRoster = equipItemInstanceForRoster(
    tower.roster,
    tower.itemInstances,
    draftId,
    slot,
    targetUidOrNone,
  );
  if (!nextRoster) return tower;

  const next = syncTowerRoster({
    ...tower,
    roster: nextRoster,
  });
  saveTowerState(next);
  return next;
}

export function buyTowerMarketOffer(tower: TowerState, offerId: string): TowerState {
  if (!tower.pauseActive) return tower;
  const offer = tower.marketOffers.find((o) => o.id === offerId);
  if (!offer || offer.purchased) return tower;
  const finalPrice = getTowerEffectiveMarketPrice(tower, offer.price);
  if (tower.gold < finalPrice) return tower;

  let itemInstances = [...tower.itemInstances];
  let nextItemUid = tower.nextItemUid;
  let skillManuals = tower.skillManuals;
  let oridecon = tower.oridecon ?? 0;
  let elunium = tower.elunium ?? 0;
  let nextRoster: UnitCustomizationDraft[] = tower.roster.map((h) => ({
    ...h,
    backpack: [...(h.backpack ?? [])],
  }));

  const pushInst = (slot: EquipmentSlotKey, itemId: string) => {
    const added = addItemInstance(itemInstances, nextItemUid, slot, itemId, {
      rarity: offer.rarity,
      rarePassive: offer.rarePassive,
      epicTrigger: offer.epicTrigger,
    });
    itemInstances = added.instances;
    nextItemUid = added.nextItemUid;
  };

  const consumableKindMap: Partial<Record<Act1MarketOffer['kind'], ConsumableId>> = {
    potion: 'potion',
    greater_potion: 'greater_potion',
    mana_herb: 'mana_herb',
    antidote: 'antidote',
    elemental_oil: 'elemental_oil',
    ward_scroll: 'ward_scroll',
  };
  const boughtConsumable = consumableKindMap[offer.kind];

  if (boughtConsumable) {
    const dist = distributeConsumablesToTowerRoster(
      nextRoster,
      tower.deployedIds,
      itemInstances,
      boughtConsumable,
      1,
      false,
    );
    if (dist.added <= 0) {
      return tower; // All living heroes' backpacks are full
    }
    nextRoster = dist.roster;
  } else if (offer.kind === 'weapon' && offer.mainHandId) {
    pushInst('mainHand', offer.mainHandId);
  } else if (offer.kind === 'offhand' && offer.offHandId) {
    pushInst('offHand', offer.offHandId);
  } else if (offer.kind === 'armor' && offer.armorId) {
    pushInst('armor', offer.armorId);
  } else if (offer.kind === 'helmet' && offer.helmetId) {
    pushInst('helmet', offer.helmetId);
  } else if (offer.kind === 'ring' && offer.ringId) {
    pushInst('ring', offer.ringId);
  } else if (offer.kind === 'amulet' && offer.amuletId) {
    pushInst('amulet', offer.amuletId);
  } else if (offer.kind === 'skill_manual') {
    skillManuals += 1;
  } else if (offer.kind === 'oridecon') {
    oridecon += offer.quantity ?? 1;
  } else if (offer.kind === 'elunium') {
    elunium += offer.quantity ?? 1;
  }

  const repeatableKinds: Array<Act1MarketOffer['kind']> = [
    'potion',
    'greater_potion',
    'mana_herb',
    'antidote',
    'elemental_oil',
    'ward_scroll',
    'oridecon',
    'elunium',
  ];
  const nextOffers = tower.marketOffers.map((o) =>
    o.id === offerId && !repeatableKinds.includes(o.kind)
      ? { ...o, purchased: true }
      : o,
  );

  const next = syncTowerRoster({
    ...tower,
    gold: tower.gold - finalPrice,
    skillManuals,
    oridecon,
    elunium,
    nextItemUid,
    itemInstances,
    roster: nextRoster,
    marketOffers: nextOffers,
  });
  saveTowerState(next);
  return next;
}

export const TOWER_MARKET_RESTOCK_GOLD_COST = 50;

export function resetTowerMarketOffers(tower: TowerState): TowerState {
  if (!tower.pauseActive) return tower;
  if (tower.gold < TOWER_MARKET_RESTOCK_GOLD_COST) return tower;
  const freshSeed = Math.floor(Math.random() * 900000) + 100000;
  const nextOffers = generateTowerMarketOffers(
    tower.floor,
    freshSeed,
    tower.currentFloorSpec?.biome,
  );
  const next = syncTowerRoster({
    ...tower,
    gold: tower.gold - TOWER_MARKET_RESTOCK_GOLD_COST,
    marketOffers: nextOffers,
  });
  saveTowerState(next);
  return next;
}

export function sellItemInTowerBlacksmith(tower: TowerState, uid: number): TowerState {
  if (!tower.pauseActive) return tower;
  const inst = tower.itemInstances.find((i) => i.uid === uid);
  if (!inst) return tower;
  const isEquipped = tower.roster.some((h) => getHeroUidForSlot(h, inst.slot) === uid);
  if (isEquipped) return tower;

  const sellValue = getTowerEffectiveSellValue(tower, inst.slot, inst.itemId, inst.refineLevel);
  if (sellValue <= 0) return tower;

  const next = syncTowerRoster({
    ...tower,
    gold: tower.gold + sellValue,
    itemInstances: tower.itemInstances.filter((i) => i.uid !== uid),
    lastRefineResult: null,
  });
  saveTowerState(next);
  return next;
}

export function imbueItemInTower(
  tower: TowerState,
  uid: number,
  element: ElementType,
): TowerState {
  if (!tower.pauseActive) return tower;
  const inst = tower.itemInstances.find((i) => i.uid === uid);
  if (!inst || !canImbueElementOnItem(inst.slot, inst.itemId)) return tower;

  const currentElem: ElementType = inst.imbuedElement ?? 'Neutro';
  if (currentElem === element) return tower;

  const baseCost =
    inst.slot === 'mainHand'
      ? MAIN_HAND_WEAPONS[inst.itemId as MainHandId]?.rarity === 'rare'
        ? 40
        : 28
      : (ARMORS[inst.itemId as ArmorId]?.physicalRd ?? 0) >= 10
        ? 35
        : 24;
  const cost = getTowerEffectiveMarketPrice(tower, baseCost);
  if (tower.gold < cost) return tower;

  const nextInstances = tower.itemInstances.map((item) =>
    item.uid === uid
      ? {
          ...item,
          imbuedElement: element === 'Neutro' ? undefined : element,
        }
      : item,
  );

  const next = syncTowerRoster({
    ...tower,
    gold: tower.gold - cost,
    itemInstances: nextInstances,
    lastRefineResult: null,
  });
  saveTowerState(next);
  return next;
}

export function refineItemInTower(tower: TowerState, uid: number): TowerState {
  if (!tower.pauseActive) return tower;
  const maxCap = getTowerRefineCap(tower.floor);
  const res = performRefineItemInstance(
    tower.itemInstances,
    uid,
    tower.oridecon ?? 0,
    tower.elunium ?? 0,
    maxCap,
  );
  if (!res) return tower;

  const next = syncTowerRoster({
    ...tower,
    oridecon: res.nextOridecon,
    elunium: res.nextElunium,
    itemInstances: res.nextInstances,
    lastRefineResult: res.result,
  });
  saveTowerState(next);
  return next;
}

export function getTowerHealerPrices(tower: TowerState): {
  singleHeroPrice: number;
  fullPartyPrice: number;
} {
  return {
    singleHeroPrice: getTowerEffectiveMarketPrice(tower, 16),
    fullPartyPrice: getTowerEffectiveMarketPrice(tower, 42),
  };
}

export function healAtTowerPause(
  tower: TowerState,
  mode: 'single' | 'all',
  draftId?: string,
): TowerState {
  if (!tower.pauseActive) return tower;
  const prices = getTowerHealerPrices(tower);

  if (mode === 'single') {
    if (!draftId || tower.gold < prices.singleHeroPrice) return tower;
    const hero = tower.roster.find((h) => h.draftId === draftId);
    if (!hero || (hero.startingHp === undefined && hero.startingPm === undefined)) return tower;
    const next = syncTowerRoster({
      ...tower,
      gold: tower.gold - prices.singleHeroPrice,
      roster: tower.roster.map((h) =>
        h.draftId === draftId ? { ...h, startingHp: undefined, startingPm: undefined } : h,
      ),
    });
    saveTowerState(next);
    return next;
  }

  const anyWounded = tower.roster.some(
    (h) => h.startingHp !== undefined || h.startingPm !== undefined,
  );
  if (!anyWounded || tower.gold < prices.fullPartyPrice) return tower;

  const next = syncTowerRoster({
    ...tower,
    gold: tower.gold - prices.fullPartyPrice,
    healerUsedThisPause: true,
    roster: tower.roster.map((h) => ({ ...h, startingHp: undefined, startingPm: undefined })),
  });
  saveTowerState(next);
  return next;
}

export function finishTowerPause(tower: TowerState): TowerState {
  if (!tower.pauseActive) return tower;
  const next: TowerState = {
    ...tower,
    pauseActive: false,
    healerUsedThisPause: false,
    marketOffers: [],
    lastRefineResult: null,
  };
  saveTowerState(next);
  return next;
}

export function dismissTowerFloorSummary(tower: TowerState): TowerState {
  const next: TowerState = {
    ...tower,
    awaitingSummary: false,
  };
  saveTowerState(next);
  return next;
}

export function buildTowerCombatContext(tower: TowerState): {
  floorSpec: TowerFloorSpec;
  grid: TileData[][];
  blueDrafts: UnitCustomizationDraft[];
  redDrafts: UnitCustomizationDraft[];
} | null {
  const synced = syncTowerRoster(tower);
  const activeBlue = synced.roster.filter((h) => synced.deployedIds.includes(h.draftId));
  if (activeBlue.length === 0) return null;

  // Preserve persistent HP & PM (including post-combat recovery applied after the previous floor)
  const blueDrafts = activeBlue.map((h) => ({
    ...h,
  }));

  const baseSpec = synced.currentFloorSpec;
  const totalEntities = blueDrafts.length + baseSpec.enemies.length;
  const validatedDims = validateRoomDimensions(
    baseSpec.mapWidth ?? baseSpec.mapSize,
    baseSpec.mapHeight ?? baseSpec.mapSize,
    totalEntities,
  );
  const spec: TowerFloorSpec = {
    ...baseSpec,
    mapWidth: validatedDims.width,
    mapHeight: validatedDims.height,
    mapSize: Math.max(validatedDims.width, validatedDims.height),
  };
  const grid = generateProceduralTowerMap(
    validatedDims,
    spec.seed,
    spec.density,
    spec.biome,
    spec.floor,
  );

  const redDrafts: UnitCustomizationDraft[] = spec.enemies.map((enemy) => {
    const d = createDefaultUnitDraft('red', enemy.family, enemy.label, false);
    d.monsterSubclass = enemy.subclass;
    d.monsterVariant = enemy.monsterVariant;
    d.visualScale = enemy.visualScale;
    d.footprintSize = enemy.footprintSize;
    d.hpScale = enemy.hpScale;
    d.rdBonus = enemy.rdBonus;
    d.dcBonus = enemy.dcBonus;
    d.damageScale = enemy.damageScale;
    d.isBoss = Boolean(enemy.isBoss);
    return d;
  });

  return {
    floorSpec: spec,
    grid,
    blueDrafts,
    redDrafts,
  };
}

function shouldRecruitAfterFloor(floorCleared: number, livingCount: number): boolean {
  if (livingCount >= TOWER_MAX_ROSTER_SOFT_CAP) return false;
  if (livingCount <= 2) return true; // Reinforce badly depleted roster
  if (floorCleared === 2) return true;
  if (floorCleared % 5 === 0) return true;
  if (floorCleared > 2 && (floorCleared - 2) % 3 === 0) return true;
  return false;
}

export function finalizeTowerCombatVictory(
  tower: TowerState,
  blueUnits: CombatUnit[],
  stats: MatchStats,
): TowerState {
  const floorCleared = tower.floor;
  const spec = tower.currentFloorSpec;
  const rng = mulberry32((tower.seed ^ (floorCleared * 13007)) >>> 0);

  const casualties: TowerFallenHero[] = [];
  const survivingRoster: UnitCustomizationDraft[] = [];
  const xpGains: TowerXpGainEntry[] = [];

  const baseFloorXp = (spec.isBossFloor ? 65 : 34) + Math.min(36, Math.floor(floorCleared * 2.5));

  const findUnitForDraft = (draft: UnitCustomizationDraft) =>
    blueUnits.find(
      (u) => u.draftId === draft.draftId || u.name === draft.label,
    );

  const findSummaryForUnit = (unit: CombatUnit) => {
    if (!stats.unitSummaries) return undefined;
    return (
      stats.unitSummaries[unit.id] ??
      Object.values(stats.unitSummaries).find(
        (s) =>
          s.team === 'blue' &&
          ((unit.draftId && s.draftId === unit.draftId) || s.name === unit.name),
      )
    );
  };

  // Only surviving heroes who actually fought in this floor split the floor's XP pool
  const survivingParticipants = tower.roster
    .map((draft) => {
      const unit = findUnitForDraft(draft);
      if (!unit || !unit.alive) return null;
      return { draftId: draft.draftId, summary: findSummaryForUnit(unit) };
    })
    .filter((e): e is NonNullable<typeof e> => e !== null);

  const floorXpBudget = baseFloorXp * Math.max(1, survivingParticipants.length);
  const xpAllocations = distributeCombatXpPool(floorXpBudget, survivingParticipants);

  const POST_COMBAT_HP_RECOVERY_PCT = 0.3;
  const POST_COMBAT_PM_RECOVERY_PCT = 0.6;

  for (const draft of tower.roster) {
    const unit = findUnitForDraft(draft);

    if (unit && !unit.alive) {
      // Permadeath: fallen heroes are removed from living roster and logged in Memorial
      casualties.push({
        draftId: draft.draftId,
        label: draft.label,
        profession: resolveProfessionId(draft.profession),
        level: draft.level ?? 1,
        floorDied: floorCleared,
      });
      continue;
    }

    if (!unit) {
      // Reserve heroes receive 0 XP and recover +30% HP and +60% PM while resting between floors
      const reserveDerived = computeDerivedUnitStats(
        resolveProfessionId(draft.profession),
        draft.race,
        draft.loadout,
        draft.humanBonusAttrs,
        draft.baseAttributesOverride,
        undefined,
        draft.skills,
        draft.allocatedAttributes,
      );
      const curHp = draft.startingHp ?? reserveDerived.maxHp;
      const curPm = draft.startingPm ?? reserveDerived.maxPm;
      const recoveredHp = Math.min(
        reserveDerived.maxHp,
        curHp + Math.ceil(reserveDerived.maxHp * POST_COMBAT_HP_RECOVERY_PCT),
      );
      const recoveredPm = Math.min(
        reserveDerived.maxPm,
        curPm + Math.ceil(reserveDerived.maxPm * POST_COMBAT_PM_RECOVERY_PCT),
      );
      survivingRoster.push({
        ...draft,
        startingHp: recoveredHp >= reserveDerived.maxHp ? undefined : recoveredHp,
        startingPm: recoveredPm >= reserveDerived.maxPm ? undefined : recoveredPm,
      });
      continue;
    }

    // Combat participant receives guaranteed floor + impact-weighted remainder
    const alloc = xpAllocations[draft.draftId];
    const xpEarned = alloc ? alloc.totalXp : baseFloorXp;
    const xpRes = addHeroXpToDraft(draft, xpEarned);
    xpGains.push({
      draftId: draft.draftId,
      unitName: draft.label,
      xpAdded: xpEarned,
      prevLevel: xpRes.prevLevel,
      newLevel: xpRes.newLevel,
      skillPointsGained: xpRes.skillPointsGained,
      currentXp: xpRes.draft.xp,
      nextLevelXp: getXpForNextHeroLevel(xpRes.newLevel),
      participated: true,
      impactScore: alloc?.impactScore,
      impactPct: alloc?.impactPct,
      floorXp: alloc?.floorXp,
      impactBonusXp: alloc?.impactBonusXp,
    });

    // Post-combat recovery: +30% max HP and +60% max PM carried into the next floor
    const derived = computeDerivedUnitStats(
      resolveProfessionId(xpRes.draft.profession),
      xpRes.draft.race,
      xpRes.draft.loadout,
      xpRes.draft.humanBonusAttrs,
      xpRes.draft.baseAttributesOverride,
      undefined,
      xpRes.draft.skills,
      xpRes.draft.allocatedAttributes,
    );
    const recoveredHp = Math.min(
      derived.maxHp,
      Math.max(1, unit.hp) + Math.ceil(derived.maxHp * POST_COMBAT_HP_RECOVERY_PCT),
    );
    const recoveredPm = Math.min(
      derived.maxPm,
      Math.max(0, unit.pm) + Math.ceil(derived.maxPm * POST_COMBAT_PM_RECOVERY_PCT),
    );
    survivingRoster.push({
      ...xpRes.draft,
      backpack: stripCargoFromBackpack(unit.backpack ?? draft.backpack),
      startingHp: recoveredHp >= derived.maxHp ? undefined : recoveredHp,
      startingPm: recoveredPm >= derived.maxPm ? undefined : recoveredPm,
    });
  }

  const nextFallen = [...tower.fallenHeroes, ...casualties];
  const nextDeployedIds = tower.deployedIds.filter((id) =>
    survivingRoster.some((h) => h.draftId === id),
  );

  // Loot, Forge Minerals & Unique Item Instances
  let nextInstances = [...tower.itemInstances];
  let nextItemUid = tower.nextItemUid;

  const pushInst = (slot: EquipmentSlotKey, itemId: string, rollRarity = false) => {
    const r = rollRarity
      ? rollItemRarity(Math.max(1, Math.ceil(floorCleared / 2)), spec.isBossFloor, rng)
      : 'normal';
    const rBonuses = rollRarity ? rollRarityBonuses(r, slot, itemId, rng) : {};
    const added = addItemInstance(nextInstances, nextItemUid, slot, itemId, {
      rarity: r,
      ...rBonuses,
    });
    nextInstances = added.instances;
    nextItemUid = added.nextItemUid;
    return added.created;
  };

  let bonusPotions = 0;
  let bonusGreaterPotions = 0;
  let bonusManaHerbs = 0;
  let bonusAntidotes = 0;
  let bonusElementalOils = 0;
  let bonusWardScrolls = 0;
  let bonusSkillManuals = 0;
  let bonusOridecon = 0;
  let bonusElunium = 0;
  let lootLabel: string | undefined;

  const dropBiomeSetPiece = (): string | undefined => {
    const biomeSetPool = getSetPiecesForBiome(spec.biome);
    if (biomeSetPool.length === 0) return undefined;
    const ownedIds = new Set(nextInstances.map((i) => i.itemId));
    const unowned = biomeSetPool.filter((p) => !ownedIds.has(p.itemId));
    const picked = pickRng(unowned.length > 0 ? unowned : biomeSetPool, rng);
    const created = pushInst(picked.slot, picked.itemId, true);
    const setName = EQUIPMENT_SETS[picked.setId].name;
    return `Conjunto [${setName}]: ${created ? formatItemInstanceLabel(created) : picked.itemId}`;
  };

  if (spec.isBossFloor) {
    bonusPotions += 1;
    bonusGreaterPotions += 1;
    bonusManaHerbs += 1;
    bonusAntidotes += 1;
    if (rng() < 0.5) bonusElementalOils += 1;
    else bonusWardScrolls += 1;
    bonusSkillManuals += 1;
    const bossMat = 3 + Math.min(2, Math.floor(floorCleared / 10));
    bonusOridecon += bossMat;
    bonusElunium += bossMat;

    // Boss floors have elevated probability (65%) to drop a biome-matched Set Piece
    if (rng() < 0.65) {
      lootLabel = dropBiomeSetPiece();
    } else {
      const lootRoll = rng();
      if (lootRoll < 0.45) {
        const pool = RARE_MAIN_HANDS.filter((id) => !tower.unlockedMainHands.includes(id));
        const picked = pickRng(pool.length > 0 ? pool : RARE_MAIN_HANDS, rng);
        const created = pushInst('mainHand', picked, true);
        lootLabel = `Arma do Chefe: ${created ? formatItemInstanceLabel(created) : MAIN_HAND_WEAPONS[picked].name}`;
      } else if (lootRoll < 0.72) {
        const pool = RARE_OFF_HANDS.filter((id) => !tower.unlockedOffHands.includes(id));
        const picked = pickRng(pool.length > 0 ? pool : RARE_OFF_HANDS, rng);
        const created = pushInst('offHand', picked, true);
        lootLabel = `Mão Secundária: ${created ? formatItemInstanceLabel(created) : OFF_HAND_ITEMS[picked].name}`;
      } else if (lootRoll < 0.86) {
        const picked = pickRng(COMMON_RINGS, rng);
        const created = pushInst('ring', picked, true);
        lootLabel = `Anel: ${created ? formatItemInstanceLabel(created) : RINGS[picked].name}`;
      } else {
        const picked = pickRng(COMMON_AMULETS, rng);
        const created = pushInst('amulet', picked, true);
        lootLabel = `Amuleto: ${created ? formatItemInstanceLabel(created) : AMULETS[picked].name}`;
      }
    }
  } else {
    if (rng() < 0.45) bonusPotions += 1;
    if (floorCleared >= 3 && rng() < 0.25) bonusGreaterPotions += 1;
    if (rng() < 0.35) bonusManaHerbs += 1;
    if (rng() < 0.25) bonusAntidotes += 1;
    if (rng() < 0.2) bonusElementalOils += 1;
    if (rng() < 0.2) bonusWardScrolls += 1;
    // Guaranteed forge mineral drop on every floor
    const secondMatChance = Math.min(0.65, 0.35 + floorCleared * 0.02);
    if (rng() < 0.5) {
      bonusOridecon += 1;
      if (rng() < secondMatChance) bonusElunium += 1;
    } else {
      bonusElunium += 1;
      if (rng() < secondMatChance) bonusOridecon += 1;
    }

    const equipDropChance = spec.roomArchetype === 'elite' ? 0.6 : 0.38;
    if (rng() < equipDropChance) {
      const setChance = spec.roomArchetype === 'elite' ? 0.55 : 0.35;
      if (rng() < setChance) {
        lootLabel = dropBiomeSetPiece();
      } else {
        const catRoll = rng();
        if (catRoll < 0.3) {
          const pool =
            floorCleared >= 4
              ? [...STARTER_MAIN_HANDS, ...RARE_MAIN_HANDS]
              : STARTER_MAIN_HANDS;
          const picked = pickRng(pool, rng);
          const created = pushInst('mainHand', picked, true);
          lootLabel = `Arma: ${created ? formatItemInstanceLabel(created) : MAIN_HAND_WEAPONS[picked].name}`;
        } else if (catRoll < 0.5) {
          const picked = pickRng(COMMON_ARMORS, rng);
          const created = pushInst('armor', picked, true);
          lootLabel = `Armadura: ${created ? formatItemInstanceLabel(created) : ARMORS[picked].name}`;
        } else if (catRoll < 0.68) {
          const hmPool = floorCleared >= 5 ? ALL_HELMETS : STARTER_HELMETS;
          const picked = pickRng(hmPool, rng);
          const created = pushInst('helmet', picked, true);
          lootLabel = `Capacete: ${created ? formatItemInstanceLabel(created) : HELMETS[picked].name}`;
        } else if (catRoll < 0.84) {
          const picked = pickRng(COMMON_RINGS, rng);
          const created = pushInst('ring', picked, true);
          lootLabel = `Anel: ${created ? formatItemInstanceLabel(created) : RINGS[picked].name}`;
        } else {
          const picked = pickRng(COMMON_AMULETS, rng);
          const created = pushInst('amulet', picked, true);
          lootLabel = `Amuleto: ${created ? formatItemInstanceLabel(created) : AMULETS[picked].name}`;
        }
      }
    }
  }

  // Periodic Recruit
  let recruitedHero: UnitCustomizationDraft | null = null;
  if (survivingRoster.length > 0 && shouldRecruitAfterFloor(floorCleared, survivingRoster.length)) {
    const avgLevel =
      survivingRoster.reduce((sum, h) => sum + (h.level ?? 1), 0) / survivingRoster.length;
    const rolled = rollTowerRecruitHero(
      Math.max(1, Math.round(avgLevel)),
      [...survivingRoster.map((h) => h.label), ...nextFallen.map((f) => f.label)],
      floorCleared,
      rng,
    );
    const mhInst =
      rolled.loadout.mainHand !== 'unarmed_fists'
        ? pushInst('mainHand', rolled.loadout.mainHand)
        : null;
    const ohInst =
      rolled.loadout.offHand !== 'none' ? pushInst('offHand', rolled.loadout.offHand) : null;
    const arInst = pushInst('armor', rolled.loadout.armor);
    recruitedHero = {
      ...rolled,
      loadout: {
        ...rolled.loadout,
        mainHandUid: mhInst?.uid,
        offHandUid: ohInst?.uid,
        armorUid: arInst?.uid,
      },
    };
    survivingRoster.push(recruitedHero);
    if (nextDeployedIds.length < TOWER_MAX_COMBAT_PARTY) {
      nextDeployedIds.push(recruitedHero.draftId);
    }
  }

  // Pause every 3 floors (floors 3, 6, 9, 12...)
  const unlockedPause = floorCleared % 3 === 0;
  const nextFloor = floorCleared + 1;
  const goldSpentInCombat = stats.goldSpentInCombat ?? 0;
  const nextGold = Math.max(0, tower.gold - goldSpentInCombat + spec.rewardGold);

  const nextFloorSpec = generateTowerFloorSpec(
    nextFloor,
    Math.min(TOWER_MAX_COMBAT_PARTY, Math.max(1, nextDeployedIds.length || survivingRoster.length)),
    tower.seed,
  );

  // Update persistent Tower record
  const rec = loadTowerRecord();
  saveTowerRecord({
    ...rec,
    highestFloorReached: Math.max(rec.highestFloorReached, nextFloor),
    highestFloorCleared: Math.max(rec.highestFloorCleared, floorCleared),
    totalFloorsCleared: rec.totalFloorsCleared + 1,
    totalBossesDefeated: rec.totalBossesDefeated + (spec.isBossFloor ? 1 : 0),
  });

  // Distribute consumable floor rewards directly into surviving heroes' FOR backpacks
  let rosterWithDrops = survivingRoster;
  const dropQueue: Array<[ConsumableId, number]> = [
    ['potion', bonusPotions],
    ['greater_potion', bonusGreaterPotions],
    ['mana_herb', bonusManaHerbs],
    ['antidote', bonusAntidotes],
    ['elemental_oil', bonusElementalOils],
    ['ward_scroll', bonusWardScrolls],
  ];
  const actualDropped: Record<ConsumableId, number> = {
    potion: 0,
    greater_potion: 0,
    mana_herb: 0,
    antidote: 0,
    elemental_oil: 0,
    ward_scroll: 0,
  };
  for (const [cid, qty] of dropQueue) {
    if (qty > 0 && rosterWithDrops.length > 0) {
      const dist = distributeConsumablesToTowerRoster(
        rosterWithDrops,
        nextDeployedIds,
        nextInstances,
        cid,
        qty,
        false,
      );
      rosterWithDrops = dist.roster;
      actualDropped[cid] = dist.added;
    }
  }

  const floorResult: TowerFloorResult = {
    floorCleared,
    floorTitle: spec.title,
    wasBossFloor: spec.isBossFloor,
    goldEarned: spec.rewardGold,
    goldSpentInCombat,
    lootLabel,
    bonusPotions: actualDropped.potion,
    bonusGreaterPotions: actualDropped.greater_potion,
    bonusManaHerbs: actualDropped.mana_herb,
    bonusAntidotes: actualDropped.antidote,
    bonusElementalOils: actualDropped.elemental_oil,
    bonusWardScrolls: actualDropped.ward_scroll,
    bonusSkillManuals,
    bonusOridecon,
    bonusElunium,
    xpGains,
    casualties,
    recruitedHero,
    unlockedPause,
  };

  const nextState = syncTowerRoster({
    ...tower,
    active: rosterWithDrops.length > 0,
    failed: rosterWithDrops.length === 0,
    floor: nextFloor,
    highestFloorCleared: Math.max(tower.highestFloorCleared, floorCleared),
    bossesDefeated: tower.bossesDefeated + (spec.isBossFloor ? 1 : 0),
    gold: nextGold,
    skillManuals: tower.skillManuals + bonusSkillManuals,
    oridecon: (tower.oridecon ?? 0) + bonusOridecon,
    elunium: (tower.elunium ?? 0) + bonusElunium,
    nextItemUid,
    itemInstances: nextInstances,
    lastRefineResult: null,
    roster: rosterWithDrops,
    deployedIds: nextDeployedIds,
    fallenHeroes: nextFallen,
    pauseActive: unlockedPause,
    healerUsedThisPause: false,
    marketOffers: unlockedPause
      ? generateTowerMarketOffers(floorCleared, tower.seed, spec.biome)
      : [],
    currentFloorSpec: nextFloorSpec,
    lastFloorResult: floorResult,
    awaitingSummary: true,
  });

  saveTowerState(nextState);
  return nextState;
}

export function finalizeTowerCombatDefeat(
  tower: TowerState,
  blueUnits: CombatUnit[],
): TowerState {
  const floorDied = tower.floor;
  const casualties: TowerFallenHero[] = [];
  const remainingRoster: UnitCustomizationDraft[] = [];

  for (const draft of tower.roster) {
    const unit = blueUnits.find(
      (u) => u.draftId === draft.draftId || u.name === draft.label,
    );
    if (unit) {
      // Every unit deployed in a defeated battle perished
      casualties.push({
        draftId: draft.draftId,
        label: draft.label,
        profession: resolveProfessionId(draft.profession),
        level: draft.level ?? 1,
        floorDied,
      });
    } else {
      // Reserve heroes not in this battle survive back at camp
      remainingRoster.push(draft);
    }
  }

  const nextFallen = [...tower.fallenHeroes, ...casualties];
  const allDead = remainingRoster.length === 0;

  const rec = loadTowerRecord();
  saveTowerRecord({
    ...rec,
    highestFloorReached: Math.max(rec.highestFloorReached, tower.floor),
    highestFloorCleared: Math.max(rec.highestFloorCleared, tower.highestFloorCleared),
  });

  const nextFloorSpec = allDead
    ? tower.currentFloorSpec
    : generateTowerFloorSpec(
        tower.floor,
        Math.min(TOWER_MAX_COMBAT_PARTY, remainingRoster.length),
        tower.seed + 31,
      );

  const nextState = syncTowerRoster({
    ...tower,
    active: !allDead,
    failed: allDead,
    roster: remainingRoster,
    deployedIds: remainingRoster
      .slice(0, TOWER_MAX_COMBAT_PARTY)
      .map((h) => h.draftId),
    fallenHeroes: nextFallen,
    currentFloorSpec: nextFloorSpec,
    lastFloorResult: null,
    awaitingSummary: false,
  });

  saveTowerState(nextState);
  return nextState;
}
