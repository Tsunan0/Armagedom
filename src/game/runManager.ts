import {
  pickDeterministicHeroHeadId,
  pickRandomHeroHeadId,
} from './heroHeads';
import {
  BIOME_EVENTS,
  createAct1Districts,
  DISTRICT_ORDER,
  MAX_DISTRICT_THREAT,
} from './act1Data';
import {
  addConsumableToBackpack,
  addItemInstanceToBackpack,
  consumeFromHeroBackpack,
  getHeroBackpackUsage,
  removeItemInstanceFromBackpack,
  sanitizeRosterBackpacks,
  stripCargoFromBackpack,
} from './backpack';
import {
  buildAct1CampaignNodes,
  buildAct1MiniActArenas,
  buildAct1SideContracts,
  buildCampaignNodesForAct,
  buildSideContractsForAct,
  getRoadEventAfterNode,
  getRoadEventById,
  getRouteDisplayLabel,
  resolveMissionCardEnemies,
  scaleEnemiesProportionally,
} from './campaignData';
import { computeDerivedUnitStats } from './classes';
import {
  ADVANCED_HELMETS,
  ALL_HELMETS,
  ALL_SET_ITEMS,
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
  getActRefineCap,
  getHeroUidForSlot,
  getRarityBonusSummary,
  hydrateAndSyncItemInstances,
  performRefineItemInstance,
  rollItemRarity,
  rollRarityBonuses,
} from './itemInstances';
import {
  calculateGloryShardsFromStats,
  getRelicSanctuaryBonuses,
  removeItemFromSpiritualChest,
  removePendingLegacyItem,
  storeItemInSpiritualChest,
} from './metaProgression';
import {
  PROFESSION_DEFINITIONS,
  PROFESSION_ORDER,
  resolveProfessionId,
} from './professions';
import { getDefaultHumanAttrsForProfession, RACE_DEFINITIONS } from './races';
import {
  addHeroXpToDraft,
  distributeCombatXpPool,
  getHeroPassiveSummaries,
  getMerchantEconomyPctFromSquad,
  getTotalSkillPointsForLevel,
  getXpForNextHeroLevel,
  HERO_XP_THRESHOLDS,
  investAttributePointInDraft,
  investSkillPointInDraft,
  MAX_HERO_LEVEL,
  RESPEC_GOLD_COST,
  respecHeroDraftSkills,
} from './skillTree';
import {
  Act1MarketOffer,
  Act1RouteBranch,
  ActCheckpointSnapshot,
  AiPersonaId,
  AmuletId,
  ArenaMissionCard,
  ArmorId,
  AttributeKey,
  CampaignActId,
  CampaignNodeState,
  CombatContractRuntime,
  CombatUnit,
  ConsumableId,
  DistrictId,
  ElementType,
  EquipmentSlotKey,
  GridCoord,
  HelmetId,
  MainHandId,
  MatchStats,
  MetaProgressState,
  MonsterSubclassId,
  OffHandId,
  OwnedItemInstance,
  PrimaryAttributes,
  ProfessionId,
  RaceId,
  RingId,
  RunRewardOption,
  RunState,
  RunXpGainSummary,
  SideContractState,
  UnitCustomizationDraft,
} from './types';

const RUN_STORAGE_KEY = 'bastion_act1_run_v4';
const LEGACY_RUN_KEYS = ['bastion_grid_run_v1', 'bastion_act1_run_v2', 'bastion_act1_run_v3'];

const HERO_FIRST_NAMES = [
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
];

function pickRandom<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

export function loadSavedRun(): RunState | null {
  try {
    for (const oldKey of LEGACY_RUN_KEYS) {
      localStorage.removeItem(oldKey);
    }
    const raw = localStorage.getItem(RUN_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as RunState;
    if (!parsed || parsed.version !== 4 || !Array.isArray(parsed.reserveSquad)) {
      return null;
    }
    if (!parsed.active && !parsed.completedRun && !parsed.failedRun) return null;
    return syncSquadWithReserve(parsed);
  } catch {
    return null;
  }
}

export function saveRunState(run: RunState | null): void {
  try {
    if (!run) {
      localStorage.removeItem(RUN_STORAGE_KEY);
      return;
    }
    localStorage.setItem(RUN_STORAGE_KEY, JSON.stringify(run));
  } catch {
    // ignore storage quota errors
  }
}

function rollVariedAttributesForProfession(profession: ProfessionId): PrimaryAttributes {
  const safeProf = resolveProfessionId(profession);
  const base = { ...PROFESSION_DEFINITIONS[safeProf].baseAttributes };
  const keys: AttributeKey[] = ['FOR', 'DEX', 'AGI', 'INT', 'VIG'];
  // 1 subtle random shift (+1 / -1) for roguelike hero individuality while preserving class identity
  const inc = pickRandom(keys);
  const dec = pickRandom(keys.filter((k) => k !== inc && base[k] > 1));
  if (dec && base[inc] < 5) {
    base[inc] += 1;
    base[dec] -= 1;
  }
  return base;
}

export function rollRandomAct1Hero(
  meta: MetaProgressState,
  usedNames: string[] = [],
  _allowRareGear = false,
): UnitCustomizationDraft {
  const profession = pickRandom(PROFESSION_ORDER);
  const race: RaceId = 'human';
  const baseAttributesOverride = rollVariedAttributesForProfession(profession);

  const tavernLvl = meta.buildings.mercenaryTavern ?? 0;
  const xpBonusMult = tavernLvl >= 2 ? 1.15 : 1.0;

  const loadout = generateApprenticeLoadout(profession, Math.random, true);

  const availableNames = HERO_FIRST_NAMES.filter(
    (n) => !usedNames.some((u) => u.startsWith(n)),
  );
  const firstName = pickRandom(
    availableNames.length > 0 ? availableNames : HERO_FIRST_NAMES,
  );
  const profShort = PROFESSION_DEFINITIONS[profession].name;

  return {
    draftId: `hero_${Math.random().toString(36).slice(2, 8)}`,
    team: 'blue',
    unitClass: 'combatant',
    isMonster: false,
    profession,
    gender: 'male',
    headSpriteId: pickRandomHeroHeadId('male'),
    label: `${firstName}, ${profShort}`,
    race,
    humanBonusAttrs: getDefaultHumanAttrsForProfession(profession),
    baseAttributesOverride,
    level: 1,
    xp: 0,
    skillPoints: 1,
    skills: {},
    xpBonusMult,
    exhausted: false,
    element: inferElementForDraft(loadout.armorElement),
    loadout,
  };
}

function syncSquadWithReserve(run: RunState): RunState {
  const workDraftId = run.workContract?.draftId;
  const validDeployed = run.deployedIds
    .filter((id) => id !== workDraftId && run.reserveSquad.some((h) => h.draftId === id))
    .slice(0, 6);

  const normalizedReserve = run.reserveSquad.map((h) => {
    const prof = resolveProfessionId(h.profession);
    const cleanLoadout = sanitizeLoadoutForCombatant(h.loadout, prof);
    const gender = h.gender ?? 'male';
    return {
      ...h,
      profession: prof,
      gender,
      headSpriteId:
        h.headSpriteId ?? pickDeterministicHeroHeadId(gender, h.draftId),
      race: 'human' as RaceId,
      humanBonusAttrs: h.humanBonusAttrs ?? getDefaultHumanAttrsForProfession(prof),
      level: Math.max(1, h.level ?? 1),
      xp: Math.max(0, h.xp ?? 0),
      skillPoints: Math.max(0, h.skillPoints ?? 1),
      skills: h.skills ?? {},
      backpack: h.backpack ?? [],
      loadout: cleanLoadout,
    };
  });

  const hydrated = hydrateAndSyncItemInstances({
    roster: normalizedReserve,
    existingInstances: run.itemInstances,
    existingNextUid: run.nextItemUid,
    legacyMainHands: run.unlockedMainHands,
    legacyOffHands: run.unlockedOffHands,
    legacyArmors: run.unlockedArmors,
    legacyHelmets: run.unlockedHelmets,
    legacyRings: run.unlockedRings,
    legacyAmulets: run.unlockedAmulets,
    legacyImbuedMainHands: run.imbuedMainHands,
    legacyImbuedArmors: run.imbuedArmors,
  });

  const sanitizedRoster = sanitizeRosterBackpacks(hydrated.roster, hydrated.itemInstances);
  const squad = sanitizedRoster.filter((h) => validDeployed.includes(h.draftId));

  const forgeFragments =
    run.forgeFragments !== undefined
      ? Math.max(0, run.forgeFragments)
      : Math.max(0, (run.oridecon ?? 0) + (run.elunium ?? 0));

  const campaignMode = run.campaignMode ?? true;
  const isLegacyOldAct1 =
    run.campaignNodes?.some((n) => n.id === 'node_1_gates' || n.id === 'node_7_boss') ?? false;
  const resolvedAct: CampaignActId = isLegacyOldAct1
    ? 0
    : run.currentAct !== undefined
      ? run.currentAct
      : 0;
  const freshNodesForMigration = buildCampaignNodesForAct(
    resolvedAct,
    run.seed,
    isLegacyOldAct1 ? null : (run.act1Route ?? null),
  );
  const campaignNodes =
    run.campaignNodes && run.campaignNodes.length > 0 && !isLegacyOldAct1
      ? run.campaignNodes
      : freshNodesForMigration;
  const freshContracts = buildSideContractsForAct(
    resolvedAct,
    run.seed,
    isLegacyOldAct1 ? null : (run.act1Route ?? null),
  );
  const freshContractIds = new Set(freshContracts.map((c) => c.id));
  const hasLegacyContracts =
    !run.sideContracts ||
    run.sideContracts.length === 0 ||
    run.sideContracts.some((c) => !freshContractIds.has(c.id)) ||
    run.sideContracts.length !== freshContracts.length;
  const sideContracts =
    !hasLegacyContracts && !isLegacyOldAct1
      ? run.sideContracts!
      : freshContracts.map((fc) => {
          const prev = (run.sideContracts ?? []).find((p) => p.id === fc.id);
          return prev
            ? {
                ...fc,
                completed: prev.completed,
                failed: prev.failed,
                chosenDualOption: prev.chosenDualOption,
              }
            : fc;
        });

  return {
    ...run,
    campaignMode,
    currentAct: resolvedAct,
    inActActive: isLegacyOldAct1 ? false : (run.inActActive ?? false),
    currentNodeIndex: isLegacyOldAct1 ? 1 : (run.currentNodeIndex ?? 1),
    act1Route: isLegacyOldAct1 ? null : (run.act1Route ?? null),
    act0Completed: run.act0Completed ?? false,
    act1CheckpointUnlocked: run.act1CheckpointUnlocked ?? false,
    campaignNodes,
    sideContracts,
    forgeFragments,
    greaterPotions: Math.max(0, run.greaterPotions ?? 0),
    manaHerbs: Math.max(0, run.manaHerbs ?? 0),
    elementalOils: Math.max(0, run.elementalOils ?? 0),
    wardScrolls: Math.max(0, run.wardScrolls ?? 0),
    resolvedRoadEventIds: run.resolvedRoadEventIds ?? [],
    pendingRoadEventId: run.pendingRoadEventId ?? null,
    loreClues: run.loreClues ?? [],
    miniActProgress: run.miniActProgress ?? null,
    sabotageBossHpPenaltyPct: run.sabotageBossHpPenaltyPct ?? 0,
    sabotageEscortReduction: run.sabotageEscortReduction ?? 0,
    sabotageEscortBudgetHalved: run.sabotageEscortBudgetHalved ?? false,
    actXpEarnedTotal: run.actXpEarnedTotal ?? 0,
    skillManuals: Math.max(0, run.skillManuals ?? 0),
    oridecon: Math.max(0, run.oridecon ?? 0),
    elunium: Math.max(0, run.elunium ?? 0),
    nextItemUid: hydrated.nextItemUid,
    itemInstances: hydrated.itemInstances,
    unlockedMainHands: hydrated.unlockedMainHands,
    unlockedOffHands: hydrated.unlockedOffHands,
    unlockedArmors: hydrated.unlockedArmors,
    unlockedHelmets: hydrated.unlockedHelmets,
    unlockedRings: hydrated.unlockedRings,
    unlockedAmulets: hydrated.unlockedAmulets,
    reserveSquad: sanitizedRoster,
    deployedIds: validDeployed,
    squad,
  };
}

export function getEffectiveMarketPrice(run: RunState, basePrice: number): number {
  const discountPct = getMerchantEconomyPctFromSquad(run.reserveSquad);
  if (discountPct <= 0) return basePrice;
  return Math.max(5, Math.round(basePrice * (1 - discountPct / 100)));
}

export function getSellValueForItem(
  slot: EquipmentSlotKey,
  itemId: string,
  refineLevel = 0,
): number {
  let base = 22;
  if (slot === 'mainHand') {
    if (itemId === 'unarmed_fists') return 0;
    const mh = MAIN_HAND_WEAPONS[itemId as MainHandId];
    base = mh?.isApprentice ? 5 : mh?.rarity === 'rare' ? 28 : 16;
  } else if (slot === 'offHand') {
    const oh = OFF_HAND_ITEMS[itemId as OffHandId];
    base = oh?.isApprentice ? 5 : oh?.rarity === 'rare' ? 22 : 14;
  } else if (slot === 'armor') {
    const ar = ARMORS[itemId as ArmorId];
    base = ar?.isApprentice ? 5 : ar?.physicalRd >= 10 ? 25 : 16;
  } else if (slot === 'helmet') {
    base = ADVANCED_HELMETS.includes(itemId as HelmetId) ? 24 : 15;
  }
  const lvl = Math.max(0, refineLevel);
  return Math.round(base * (1 + lvl * 0.15));
}

export function getEffectiveSellValueForItem(
  run: RunState,
  slot: EquipmentSlotKey,
  itemId: string,
  refineLevel = 0,
): number {
  const base = getSellValueForItem(slot, itemId, refineLevel);
  if (base <= 0) return 0;
  const overchargePct = getMerchantEconomyPctFromSquad(run.reserveSquad);
  return Math.round(base * (1 + overchargePct / 100));
}

export function calculateMercenaryContractPrice(
  level: number,
  combats: number,
  tavernDiscountMult = 1.0,
): number {
  const safeLevel = Math.max(1, Math.round(level));
  const safeCombats = Math.max(1, Math.min(6, Math.round(combats)));
  const perCombat = 18 + (safeLevel - 1) * 7;
  const durationMult = safeCombats >= 5 ? 0.88 : safeCombats >= 3 ? 0.95 : 1.0;
  return Math.max(20, Math.round(perCombat * safeCombats * durationMult * tavernDiscountMult));
}

export function generateAct1MarketOffers(
  meta: MetaProgressState,
  seedHint = 1,
  districtId?: DistrictId,
  avgHeroLevel = 1,
): Act1MarketOffer[] {
  const offers: Act1MarketOffer[] = [];
  const scholarLvl = meta.buildings.scholarGarden ?? 0;
  const tavernLvl = meta.buildings.mercenaryTavern ?? 0;
  const manualDiscount = scholarLvl >= 2 ? 0.85 : 1.0;
  const mercDiscount = tavernLvl >= 3 ? 0.8 : 1.0;

  const priceMultForRarity = (r: 'normal' | 'rare' | 'epic') =>
    r === 'epic' ? 1.85 : r === 'rare' ? 1.35 : 1.0;

  // 1. Common MainHand weapon (guaranteed non-set; 45% rare catalog chance)
  const weaponPool = Math.random() < 0.45 ? RARE_MAIN_HANDS : STARTER_MAIN_HANDS;
  const mhId = pickRandom(weaponPool);
  const mhDef = MAIN_HAND_WEAPONS[mhId];
  {
    const rarity = rollItemRarity(1 + (meta.buildings.ancestralArsenal ?? 0), false);
    const rBonus = rollRarityBonuses(rarity, 'mainHand', mhId);
    const rSummary = getRarityBonusSummary('mainHand', mhId, rarity, rBonus.rarePassive, rBonus.epicTrigger);
    offers.push({
      id: `mkt_wp_${seedHint}_${mhId}`,
      kind: 'weapon',
      title: mhDef.name,
      subtitle: `${rSummary ? `${rSummary} · ` : ''}${mhDef.effectText}`,
      price: Math.round((mhDef.rarity === 'rare' ? 58 : 34) * priceMultForRarity(rarity)),
      mainHandId: mhId,
      rarity,
      ...rBonus,
    });
  }

  // 2. Common Armor or Offhand (guaranteed non-set)
  if (Math.random() < 0.5) {
    const arId = pickRandom(COMMON_ARMORS);
    const arDef = ARMORS[arId];
    const rarity = rollItemRarity(1 + (meta.buildings.ancestralArsenal ?? 0), false);
    const rBonus = rollRarityBonuses(rarity, 'armor', arId);
    const rSummary = getRarityBonusSummary('armor', arId, rarity, rBonus.rarePassive, rBonus.epicTrigger);
    offers.push({
      id: `mkt_ar_${seedHint}_${arId}`,
      kind: 'armor',
      title: arDef.name,
      subtitle: `${rSummary ? `${rSummary} · ` : ''}${arDef.effectText}`,
      price: Math.round((arDef.physicalRd >= 9 ? 52 : 36) * priceMultForRarity(rarity)),
      armorId: arId,
      rarity,
      ...rBonus,
    });
  } else {
    const ohPool = [...STARTER_OFF_HANDS, ...RARE_OFF_HANDS].filter((id) => id !== 'none');
    const ohId = pickRandom(ohPool);
    const ohDef = OFF_HAND_ITEMS[ohId];
    const rarity = rollItemRarity(1 + (meta.buildings.ancestralArsenal ?? 0), false);
    const rBonus = rollRarityBonuses(rarity, 'offHand', ohId);
    const rSummary = getRarityBonusSummary('offHand', ohId, rarity, rBonus.rarePassive, rBonus.epicTrigger);
    offers.push({
      id: `mkt_oh_${seedHint}_${ohId}`,
      kind: 'offhand',
      title: ohDef.name,
      subtitle: `${rSummary ? `${rSummary} · ` : ''}${ohDef.effectText}`,
      price: Math.round((ohDef.rarity === 'rare' ? 46 : 28) * priceMultForRarity(rarity)),
      offHandId: ohId,
      rarity,
      ...rBonus,
    });
  }

  // 3. Common Accessory (Ring or Amulet — guaranteed non-set)
  if (Math.random() < 0.5) {
    const rgId = pickRandom(COMMON_RINGS);
    const rgDef = RINGS[rgId];
    const rarity = rollItemRarity(1 + (meta.buildings.ancestralArsenal ?? 0), false);
    const rBonus = rollRarityBonuses(rarity, 'ring', rgId);
    const rSummary = getRarityBonusSummary('ring', rgId, rarity, rBonus.rarePassive, rBonus.epicTrigger);
    offers.push({
      id: `mkt_rg_${seedHint}_${rgId}`,
      kind: 'ring',
      title: rgDef.name,
      subtitle: `${rSummary ? `${rSummary} · ` : ''}${rgDef.effectText}`,
      price: Math.round(44 * priceMultForRarity(rarity)),
      ringId: rgId,
      rarity,
      ...rBonus,
    });
  } else {
    const amId = pickRandom(COMMON_AMULETS);
    const amDef = AMULETS[amId];
    const rarity = rollItemRarity(1 + (meta.buildings.ancestralArsenal ?? 0), false);
    const rBonus = rollRarityBonuses(rarity, 'amulet', amId);
    const rSummary = getRarityBonusSummary('amulet', amId, rarity, rBonus.rarePassive, rBonus.epicTrigger);
    offers.push({
      id: `mkt_am_${seedHint}_${amId}`,
      kind: 'amulet',
      title: amDef.name,
      subtitle: `${rSummary ? `${rSummary} · ` : ''}${amDef.effectText}`,
      price: Math.round(48 * priceMultForRarity(rarity)),
      amuletId: amId,
      rarity,
      ...rBonus,
    });
  }

  // 3b. At most 1 Set Piece per shop visit, priced equal to common items of the same category
  if (districtId || Math.random() < 0.85) {
    const setPool = districtId ? getSetPiecesForBiome(districtId) : ALL_SET_ITEMS;
    const pickedSet = pickRandom(setPool);
    if (pickedSet) {
      const rarity = rollItemRarity(1 + (meta.buildings.ancestralArsenal ?? 0), false);
      const rBonus = rollRarityBonuses(rarity, pickedSet.slot, pickedSet.itemId);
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
          id: `mkt_set_${seedHint}_${pickedSet.itemId}`,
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
          id: `mkt_set_${seedHint}_${pickedSet.itemId}`,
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
          id: `mkt_set_${seedHint}_${pickedSet.itemId}`,
          kind: 'armor',
          title: def.name,
          subtitle: `${rSummary ? `${rSummary} · ` : ''}${def.effectText}`,
          price: Math.round((def.physicalRd >= 9 ? 52 : 36) * priceMultForRarity(rarity)),
          armorId: pickedSet.itemId as ArmorId,
          rarity,
          ...rBonus,
        });
      } else if (pickedSet.slot === 'ring') {
        const def = RINGS[pickedSet.itemId as RingId];
        offers.push({
          id: `mkt_set_${seedHint}_${pickedSet.itemId}`,
          kind: 'ring',
          title: def.name,
          subtitle: `${rSummary ? `${rSummary} · ` : ''}${def.effectText}`,
          price: Math.round(44 * priceMultForRarity(rarity)),
          ringId: pickedSet.itemId as RingId,
          rarity,
          ...rBonus,
        });
      } else {
        const def = AMULETS[pickedSet.itemId as AmuletId];
        offers.push({
          id: `mkt_set_${seedHint}_${pickedSet.itemId}`,
          kind: 'amulet',
          title: def.name,
          subtitle: `${rSummary ? `${rSummary} · ` : ''}${def.effectText}`,
          price: Math.round(48 * priceMultForRarity(rarity)),
          amuletId: pickedSet.itemId as AmuletId,
          rarity,
          ...rBonus,
        });
      }
    }
  }

  // 4. Skill Manual (+1 Skill Point)
  const manualCount = scholarLvl >= 2 ? 2 : 1;
  for (let i = 0; i < manualCount; i++) {
    offers.push({
      id: `mkt_manual_${seedHint}_${i}`,
      kind: 'skill_manual',
      title: 'Manual de Técnica',
      subtitle: '+1 Ponto de Habilidade imediato em qualquer herói da Reserva.',
      price: Math.round(42 * manualDiscount),
    });
  }

  // 5. Consumables (All 6 stackable backpack consumables)
  offers.push({
    id: `mkt_pot_${seedHint}`,
    kind: 'potion',
    title: 'Poção de Cura',
    subtitle: 'Restaura +36 PV em combate (1 PA) ou fora de combate. Empilha até 3/slot.',
    price: 18,
  });
  offers.push({
    id: `mkt_gpot_${seedHint}`,
    kind: 'greater_potion',
    title: 'Poção Superior',
    subtitle: 'Restaura +72 PV em combate (1 PA) ou fora de combate. Empilha até 3/slot.',
    price: 34,
  });
  offers.push({
    id: `mkt_mana_${seedHint}`,
    kind: 'mana_herb',
    title: 'Erva Azul',
    subtitle: 'Restaura +8 PM em combate (1 PA) ou fora de combate. Ideal para conjuradores.',
    price: 20,
  });
  offers.push({
    id: `mkt_ant_${seedHint}`,
    kind: 'antidote',
    title: 'Antídoto Purificador',
    subtitle: 'Remove Veneno, Sangramento, Queimadura e Podridão (1 PA).',
    price: 15,
  });
  offers.push({
    id: `mkt_oil_${seedHint}`,
    kind: 'elemental_oil',
    title: 'Óleo Elemental',
    subtitle: 'Imbui arma em Fogo, Água, Vento ou Terra (+4 dano) por 3 turnos (1 PA).',
    price: 26,
  });
  offers.push({
    id: `mkt_ward_${seedHint}`,
    kind: 'ward_scroll',
    title: 'Pergaminho de Barreira',
    subtitle: 'Concede +3 RD Física/Mágica e +2 Esquiva por 2 turnos (1 PA).',
    price: 28,
  });

  // 5a. Helmet Offer (Elmo, Capuz ou Coroa/Tiara)
  {
    const hmPool = Math.random() < 0.4 ? ADVANCED_HELMETS : STARTER_HELMETS;
    const hmId = pickRandom(hmPool);
    const hmDef = HELMETS[hmId];
    const rarity = rollItemRarity(1 + (meta.buildings.ancestralArsenal ?? 0), false);
    const rBonus = rollRarityBonuses(rarity, 'helmet', hmId);
    const rSummary = getRarityBonusSummary('helmet', hmId, rarity, rBonus.rarePassive, rBonus.epicTrigger);
    offers.push({
      id: `mkt_hm_${seedHint}_${hmId}`,
      kind: 'helmet',
      title: hmDef.name,
      subtitle: `${rSummary ? `${rSummary} · ` : ''}${hmDef.effectText}`,
      price: Math.round((hmDef.requirements.minLevel >= 3 ? 52 : 34) * priceMultForRarity(rarity)),
      helmetId: hmId,
      rarity,
      ...rBonus,
    });
  }

  // 5b. Blacksmith Forge Fragments (unified geometric refining material)
  offers.push({
    id: `mkt_frag_${seedHint}`,
    kind: 'forge_fragment',
    title: 'Fragmento de Forja (×1)',
    subtitle: 'Material geométrico do Ferreiro (1/2/4/8/16) para armas, armaduras, escudos, capacetes e acessórios.',
    price: 18,
    quantity: 1,
  });

  // 6. Temporary Mercenary Contract (Merchant ONLY hires temporary mercenaries)
  const mercLvl = Math.max(1, Math.min(8, Math.round(avgHeroLevel) + (seedHint % 2)));
  const baseMerc = rollRandomAct1Hero(meta, [], false);
  const mercDraft: UnitCustomizationDraft = {
    ...baseMerc,
    level: mercLvl,
    xp: HERO_XP_THRESHOLDS[mercLvl] ?? 0,
    skillPoints: getTotalSkillPointsForLevel(mercLvl),
    isTemporaryMercenary: true,
    mercenaryCombatsLeft: 3,
  };
  const raceName = RACE_DEFINITIONS[mercDraft.race].name;
  const defaultCombats = 3;
  offers.push({
    id: `mkt_merc_${seedHint}_${mercDraft.draftId}`,
    kind: 'mercenary',
    title: `Mercenário Temporário: ${mercDraft.label}`,
    subtitle: `${raceName} · Nv ${mercLvl} (${mercDraft.skillPoints} PH) · Contrato temporário — itens não-originais retornam ao baú ao expirar`,
    price: calculateMercenaryContractPrice(mercLvl, defaultCombats, mercDiscount),
    mercenaryDraft: mercDraft,
    mercenaryLevel: mercLvl,
    mercenaryDefaultCombats: defaultCombats,
  });

  return offers;
}

export function createNewAct1RunState(
  meta: MetaProgressState,
  recruitedDrafts?: UnitCustomizationDraft[],
  startingGoldOverride?: number,
  seedOverride?: number,
): RunState {
  const seed = seedOverride ?? Math.floor(10000 + Math.random() * 89999);
  const rawSquad: UnitCustomizationDraft[] =
    recruitedDrafts && recruitedDrafts.length > 0
      ? recruitedDrafts
      : (() => {
          const hero1 = rollRandomAct1Hero(meta, [], false);
          const hero2 = rollRandomAct1Hero(meta, [hero1.label], false);
          return [hero1, hero2];
        })();

  let itemInstances: OwnedItemInstance[] = [];
  let nextItemUid = 1;

  const unlockedMainHands: MainHandId[] = [];
  const unlockedOffHands: OffHandId[] = ['none'];
  const unlockedArmors: ArmorId[] = [];
  const unlockedHelmets: HelmetId[] = [];
  const unlockedRings: RingId[] = [];
  const unlockedAmulets: AmuletId[] = [];

  const reserveSquad: UnitCustomizationDraft[] = rawSquad.map((d, idx) => {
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

    if (boundLoadout.helmet && boundLoadout.helmet !== 'none') {
      unlockedHelmets.push(boundLoadout.helmet);
      const res = addItemInstance(itemInstances, nextItemUid, 'helmet', boundLoadout.helmet, {
        refineLevel: boundLoadout.helmetRefine ?? 0,
        rarity: boundLoadout.helmetRarity,
        rarePassive: boundLoadout.helmetRarePassive,
        epicTrigger: boundLoadout.helmetEpicTrigger,
      });
      itemInstances = res.instances;
      nextItemUid = res.nextItemUid;
      boundLoadout.helmetUid = res.created?.uid;
    }

    if (boundLoadout.ring !== 'none') {
      unlockedRings.push(boundLoadout.ring);
      const res = addItemInstance(itemInstances, nextItemUid, 'ring', boundLoadout.ring, {
        refineLevel: boundLoadout.ringRefine ?? 0,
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
        refineLevel: boundLoadout.amuletRefine ?? 0,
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
      draftId: d.draftId || `run_hero_${idx + 1}`,
      team: 'blue' as const,
      unitClass: 'combatant' as const,
      isMonster: false,
      profession: prof,
      race: d.race ?? ('human' as RaceId),
      humanBonusAttrs: d.humanBonusAttrs ?? getDefaultHumanAttrsForProfession(prof),
      level: heroLevel,
      xp: heroXp,
      skillPoints: Math.max(0, d.skillPoints ?? 0),
      skills: { ...(d.skills ?? {}) },
      backpack: d.backpack ?? [],
      startingHp: undefined,
      startingPm: undefined,
      exhausted: false,
      element: inferElementForDraft(boundLoadout.armorElement),
      loadout: boundLoadout,
    };
  });

  let gold = startingGoldOverride !== undefined ? Math.max(0, Math.round(startingGoldOverride)) : 35;
  let potions = 2;
  let antidotes = 1;
  let skillManuals = 1;

  // Apply Meta-Progression Village Buildings to Starting Chest
  const arsenalLvl = meta.buildings.ancestralArsenal ?? 0;
  if (arsenalLvl >= 1) {
    const bonusPool =
      arsenalLvl >= 2
        ? [...STARTER_MAIN_HANDS, ...RARE_MAIN_HANDS]
        : STARTER_MAIN_HANDS;
    const bonusWeapon = pickRandom(bonusPool);
    unlockedMainHands.push(bonusWeapon);
    const res = addItemInstance(itemInstances, nextItemUid, 'mainHand', bonusWeapon);
    itemInstances = res.instances;
    nextItemUid = res.nextItemUid;
  }
  if (arsenalLvl >= 2) {
    if (Math.random() < 0.5) {
      const bonusArmor = pickRandom(COMMON_ARMORS);
      unlockedArmors.push(bonusArmor);
      const res = addItemInstance(itemInstances, nextItemUid, 'armor', bonusArmor);
      itemInstances = res.instances;
      nextItemUid = res.nextItemUid;
    } else {
      const bonusOff = pickRandom(
        [...STARTER_OFF_HANDS, ...RARE_OFF_HANDS].filter((id) => id !== 'none'),
      );
      unlockedOffHands.push(bonusOff);
      const res = addItemInstance(itemInstances, nextItemUid, 'offHand', bonusOff);
      itemInstances = res.instances;
      nextItemUid = res.nextItemUid;
    }
    potions += 1;
  }
  if (arsenalLvl >= 3) {
    if (Math.random() < 0.5) {
      const bonusRing = pickRandom(COMMON_RINGS);
      unlockedRings.push(bonusRing);
      const res = addItemInstance(itemInstances, nextItemUid, 'ring', bonusRing);
      itemInstances = res.instances;
      nextItemUid = res.nextItemUid;
    } else {
      const bonusAmulet = pickRandom(COMMON_AMULETS);
      unlockedAmulets.push(bonusAmulet);
      const res = addItemInstance(itemInstances, nextItemUid, 'amulet', bonusAmulet);
      itemInstances = res.instances;
      nextItemUid = res.nextItemUid;
    }
    antidotes += 1;
  }

  if ((meta.buildings.mercenaryTavern ?? 0) >= 3) {
    gold += 10;
  }

  const scholarLvl = meta.buildings.scholarGarden ?? 0;
  if (scholarLvl >= 1) skillManuals += 1;
  if (scholarLvl >= 3) skillManuals += 1;

  const sanctuary = getRelicSanctuaryBonuses(meta);
  gold += sanctuary.extraGold;
  potions += sanctuary.extraPotions;

  // Distribute starting consumables into individual hero backpacks
  const seededReserve = reserveSquad.map((h) => ({ ...h, backpack: [...(h.backpack ?? [])] }));
  let remPotions = potions;
  let remAntidotes = antidotes;
  for (let i = 0; i < seededReserve.length && remPotions > 0; i++) {
    const hero = seededReserve[i];
    const forAttr = getHeroBaseAttributesForRequirements(hero).FOR;
    const give = i === 0 ? Math.min(2, remPotions) : 1;
    const nextBp = addConsumableToBackpack(hero.backpack, 'potion', give, forAttr, itemInstances);
    if (nextBp) {
      hero.backpack = nextBp;
      remPotions -= give;
    }
  }
  if (seededReserve.length > 0 && remAntidotes > 0) {
    const target = seededReserve[seededReserve.length - 1];
    const forAttr = getHeroBaseAttributesForRequirements(target).FOR;
    const nextBp = addConsumableToBackpack(
      target.backpack,
      'antidote',
      remAntidotes,
      forAttr,
      itemInstances,
    );
    if (nextBp) {
      target.backpack = nextBp;
      remAntidotes = 0;
    }
  }

  const shuffledOrder = [...DISTRICT_ORDER];
  for (let i = shuffledOrder.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffledOrder[i], shuffledOrder[j]] = [shuffledOrder[j], shuffledOrder[i]];
  }

  const manualPositions: Record<string, GridCoord> = {};
  seededReserve.forEach((h, idx) => {
    manualPositions[h.draftId] = { x: 1, z: Math.min(7, 2 + idx * 2) };
  });

  const campaignNodes = buildCampaignNodesForAct(0, seed, null);
  const sideContracts = buildSideContractsForAct(0, seed, null);

  const baseRun: RunState = syncSquadWithReserve({
    version: 4,
    active: true,
    seed,
    gold,
    potions,
    antidotes,
    skillManuals,
    oridecon: 1,
    elunium: 1,
    forgeFragments: 2,
    nextItemUid,
    itemInstances,
    lastRefineResult: null,
    campActionAvailable: true,
    reserveSquad: seededReserve,
    deployedIds: seededReserve.map((h) => h.draftId),
    manualPositions,
    squad: [...seededReserve],
    unlockedMainHands,
    unlockedOffHands,
    unlockedArmors,
    unlockedHelmets,
    unlockedRings,
    unlockedAmulets,
    imbuedMainHands: {},
    imbuedArmors: {},
    districtOrder: shuffledOrder,
    lockedDistrictId: null,
    clearedDistrictsCount: 0,
    globalTier: 1,
    activeEventId: null,
    activeEventResultText: null,
    stageRestUnlocked: false,
    stageMarketUnlocked: false,
    districts: createAct1Districts(seed),
    marketOffers: generateAct1MarketOffers(meta, seed),
    lastXpGains: [],
    rewardChoices: [],
    awaitingReward: false,
    completedRun: false,
    failedRun: false,
    act1Stats: {
      arenasCompleted: 0,
      bossesDefeated: 0,
      secondaryChallengesCompleted: 0,
      gloryAwarded: 0,
      gloryClaimed: false,
    },
    campaignMode: true,
    currentAct: 0,
    inActActive: false, // Starts at Ponto 0 (Base de Prontera — Spiritual Chest open!)
    currentNodeIndex: 1,
    act1Route: null,
    campaignNodes,
    sideContracts,
    sabotageBossHpPenaltyPct: 0,
    sabotageEscortReduction: 0,
    sabotageEscortBudgetHalved: false,
    workContract: null,
    actXpEarnedTotal: 0,
    act0Completed: false,
    act1CheckpointUnlocked: false,
    act2CheckpointUnlocked: false,
  });

  const initialRun: RunState = {
    ...baseRun,
    actCheckpoint: buildActCheckpointSnapshot(baseRun, 0, 'Checkpoint Inicial · Base de Prontera (Ato 0)'),
  };

  saveRunState(initialRun);
  return initialRun;
}

export function toggleDeployHeroInRun(run: RunState, draftId: string): RunState {
  const hero = run.reserveSquad.find((h) => h.draftId === draftId);
  if (!hero) return run;
  if (run.workContract?.draftId === draftId) return run;

  const isDeployed = run.deployedIds.includes(draftId);
  let nextIds: string[];
  if (isDeployed) {
    nextIds = run.deployedIds.filter((id) => id !== draftId);
  } else {
    if (hero.exhausted) return run;
    if (run.deployedIds.length >= 6) return run;
    nextIds = [...run.deployedIds, draftId];
  }

  const nextReserve = isDeployed
    ? run.reserveSquad.map((h) => {
        if (h.defaultAutoPersonaTargetDraftId !== draftId) return h;
        return {
          ...h,
          defaultAutoPersona:
            h.defaultAutoPersona === 'ally_follower' ? null : h.defaultAutoPersona,
          defaultAutoPersonaTargetDraftId: null,
        };
      })
    : run.reserveSquad;

  const next = syncSquadWithReserve({
    ...run,
    deployedIds: nextIds,
    reserveSquad: nextReserve,
  });
  saveRunState(next);
  return next;
}

export function setHeroAutoPersonaInRun(
  run: RunState,
  draftId: string,
  personaId: AiPersonaId | null,
  targetDraftId?: string | null,
): RunState {
  const exists = run.reserveSquad.some((h) => h.draftId === draftId);
  if (!exists) return run;

  const supportsTarget =
    personaId === 'protective_bulwark' || personaId === 'ally_follower';
  const validTarget =
    supportsTarget &&
    targetDraftId &&
    targetDraftId !== draftId &&
    run.deployedIds.includes(targetDraftId) &&
    run.workContract?.draftId !== targetDraftId
      ? targetDraftId
      : null;

  const nextReserve = run.reserveSquad.map((h) =>
    h.draftId === draftId
      ? {
          ...h,
          defaultAutoPersona: personaId,
          defaultAutoPersonaTargetDraftId: validTarget,
        }
      : h,
  );

  const next = syncSquadWithReserve({
    ...run,
    reserveSquad: nextReserve,
  });
  saveRunState(next);
  return next;
}

export function setManualDeployPositionInRun(
  run: RunState,
  draftId: string,
  coord: GridCoord,
): RunState {
  const nextPos = { ...run.manualPositions };
  for (const [otherId, pos] of Object.entries(nextPos)) {
    if (otherId !== draftId && pos.x === coord.x && pos.z === coord.z) {
      delete nextPos[otherId];
    }
  }
  nextPos[draftId] = { ...coord };
  const next: RunState = {
    ...run,
    manualPositions: nextPos,
  };
  saveRunState(next);
  return next;
}

export function equipItemInRun(
  run: RunState,
  draftId: string,
  slot: EquipmentSlotKey,
  targetUidOrNone: number | 'none' | 'unarmed_fists',
): RunState {
  const nextReserve = equipItemInstanceForRoster(
    run.reserveSquad,
    run.itemInstances,
    draftId,
    slot,
    targetUidOrNone,
  );
  if (!nextReserve) return run;

  const next = syncSquadWithReserve({
    ...run,
    reserveSquad: nextReserve,
  });
  saveRunState(next);
  return next;
}

export function performCampShortRest(
  run: RunState,
  meta: MetaProgressState,
): RunState {
  if (!run.campActionAvailable) return run;
  if (run.lockedDistrictId && !run.stageRestUnlocked) return run;

  const sanctuary = getRelicSanctuaryBonuses(meta);
  const nextReserve = run.reserveSquad.map((hero) => {
    const derived = computeDerivedUnitStats(
      resolveProfessionId(hero.profession),
      hero.race,
      hero.loadout,
      hero.humanBonusAttrs,
      hero.baseAttributesOverride,
      sanctuary,
      hero.skills,
      hero.allocatedAttributes,
    );
    const curHp = hero.startingHp ?? derived.maxHp;
    const curPm = hero.startingPm ?? derived.maxPm;
    const nextHp = Math.min(derived.maxHp, curHp + Math.ceil(derived.maxHp * 0.5));
    const nextPm = Math.min(derived.maxPm, curPm + Math.ceil(derived.maxPm * 0.5));
    return {
      ...hero,
      exhausted: false,
      startingHp: nextHp >= derived.maxHp ? undefined : nextHp,
      startingPm: nextPm >= derived.maxPm ? undefined : nextPm,
    };
  });

  const next = syncSquadWithReserve({
    ...run,
    campActionAvailable: false,
    reserveSquad: nextReserve,
  });
  saveRunState(next);
  return next;
}

export function performCampTraining(run: RunState, draftId: string): RunState {
  if (!run.campActionAvailable) return run;
  if (run.lockedDistrictId && !run.stageRestUnlocked) return run;

  const hero = run.reserveSquad.find((h) => h.draftId === draftId);
  if (!hero) return run;

  const xpGain = Math.round(45 * (hero.xpBonusMult ?? 1.0));
  const res = addHeroXpToDraft(hero, xpGain);

  const nextReserve = run.reserveSquad.map((h) =>
    h.draftId === draftId ? res.draft : h,
  );

  const next = syncSquadWithReserve({
    ...run,
    campActionAvailable: false,
    reserveSquad: nextReserve,
  });
  saveRunState(next);
  return next;
}

export function useSkillManualInRun(run: RunState, draftId: string): RunState {
  if ((run.skillManuals ?? 0) <= 0) return run;
  const exists = run.reserveSquad.some((h) => h.draftId === draftId);
  if (!exists) return run;

  const nextReserve = run.reserveSquad.map((h) =>
    h.draftId === draftId ? { ...h, skillPoints: (h.skillPoints ?? 0) + 1 } : h,
  );

  const next = syncSquadWithReserve({
    ...run,
    skillManuals: run.skillManuals - 1,
    reserveSquad: nextReserve,
  });
  saveRunState(next);
  return next;
}

export function investSkillPointInRun(
  run: RunState,
  draftId: string,
  skillId: string,
): RunState {
  const hero = run.reserveSquad.find((h) => h.draftId === draftId);
  if (!hero) return run;
  const updated = investSkillPointInDraft(hero, skillId);
  if (updated === hero) return run;

  const nextReserve = run.reserveSquad.map((h) =>
    h.draftId === draftId ? updated : h,
  );
  const next = syncSquadWithReserve({
    ...run,
    reserveSquad: nextReserve,
  });
  saveRunState(next);
  return next;
}

export function investAttributePointInRun(
  run: RunState,
  draftId: string,
  attr: AttributeKey,
  meta: MetaProgressState,
): RunState {
  const hero = run.reserveSquad.find((h) => h.draftId === draftId);
  if (!hero) return run;
  const updated = investAttributePointInDraft(hero, attr);
  if (updated === hero) return run;

  const sanctuary = getRelicSanctuaryBonuses(meta);
  const before = computeDerivedUnitStats(
    resolveProfessionId(hero.profession),
    hero.race,
    hero.loadout,
    hero.humanBonusAttrs,
    hero.baseAttributesOverride,
    sanctuary,
    hero.skills,
    hero.allocatedAttributes,
  );
  const after = computeDerivedUnitStats(
    resolveProfessionId(updated.profession),
    updated.race,
    updated.loadout,
    updated.humanBonusAttrs,
    updated.baseAttributesOverride,
    sanctuary,
    updated.skills,
    updated.allocatedAttributes,
  );

  const hpGain = Math.max(0, after.maxHp - before.maxHp);
  const pmGain = Math.max(0, after.maxPm - before.maxPm);
  const adjustedDraft: UnitCustomizationDraft = {
    ...updated,
    startingHp:
      updated.startingHp !== undefined
        ? Math.min(after.maxHp, updated.startingHp + hpGain) >= after.maxHp
          ? undefined
          : Math.min(after.maxHp, updated.startingHp + hpGain)
        : undefined,
    startingPm:
      updated.startingPm !== undefined
        ? Math.min(after.maxPm, updated.startingPm + pmGain) >= after.maxPm
          ? undefined
          : Math.min(after.maxPm, updated.startingPm + pmGain)
        : undefined,
  };

  const nextReserve = run.reserveSquad.map((h) =>
    h.draftId === draftId ? adjustedDraft : h,
  );
  const next = syncSquadWithReserve({
    ...run,
    reserveSquad: nextReserve,
  });
  saveRunState(next);
  return next;
}

export function respecHeroInRun(
  run: RunState,
  draftId: string,
  meta?: MetaProgressState,
): RunState {
  if (run.gold < RESPEC_GOLD_COST) return run;
  const hero = run.reserveSquad.find((h) => h.draftId === draftId);
  if (!hero) return run;
  const updated = respecHeroDraftSkills(hero);
  if (updated === hero) return run;

  const sanctuary = meta ? getRelicSanctuaryBonuses(meta) : undefined;
  const after = computeDerivedUnitStats(
    resolveProfessionId(updated.profession),
    updated.race,
    updated.loadout,
    updated.humanBonusAttrs,
    updated.baseAttributesOverride,
    sanctuary,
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
    startingPm:
      updated.startingPm !== undefined
        ? Math.min(after.maxPm, updated.startingPm) >= after.maxPm
          ? undefined
          : Math.min(after.maxPm, updated.startingPm)
        : undefined,
  };

  const nextReserve = run.reserveSquad.map((h) =>
    h.draftId === draftId ? clampedDraft : h,
  );
  const next = syncSquadWithReserve({
    ...run,
    gold: run.gold - RESPEC_GOLD_COST,
    reserveSquad: nextReserve,
  });
  saveRunState(next);
  return next;
}

export function enterDistrictStage(
  run: RunState,
  districtId: DistrictId,
  meta: MetaProgressState,
): RunState {
  if (run.lockedDistrictId && run.lockedDistrictId !== districtId) return run;
  const district = run.districts[districtId];
  if (!district || district.completed) return run;
  const stage = district.stages[district.currentStageIndex];
  if (!stage || stage.resolved) return run;

  let nextRun: RunState = {
    ...run,
    lockedDistrictId: districtId,
  };

  if (stage.kind === 'event') {
    nextRun = {
      ...nextRun,
      activeEventId: stage.eventId ?? null,
      activeEventResultText: null,
    };
  } else if (stage.kind === 'rest') {
    nextRun = {
      ...nextRun,
      stageRestUnlocked: true,
      campActionAvailable: true,
    };
  } else if (stage.kind === 'market') {
    nextRun = {
      ...nextRun,
      stageMarketUnlocked: true,
      marketOffers: generateAct1MarketOffers(
        meta,
        (run.seed + stage.stageNumber * 37) % 10000,
        districtId,
      ),
    };
  }

  saveRunState(nextRun);
  return nextRun;
}

export function resolveDistrictEventChoice(
  run: RunState,
  choiceId: string,
  meta: MetaProgressState,
): RunState {
  const districtId = run.lockedDistrictId;
  if (!districtId || !run.activeEventId) return run;
  const district = run.districts[districtId];
  if (!district) return run;
  const stage = district.stages[district.currentStageIndex];
  if (!stage || stage.kind !== 'event') return run;

  const ev = BIOME_EVENTS[run.activeEventId];
  const choice = ev?.choices.find((c) => c.id === choiceId);
  if (!ev || !choice) return run;

  const sanctuary = getRelicSanctuaryBonuses(meta);
  const activePool = run.squad.length > 0 ? run.squad : run.reserveSquad;

  let passed = true;
  let rollSummary = '';
  if (choice.attrCheck && choice.dc !== undefined) {
    let bestHero = activePool[0];
    let bestAttrVal = -99;
    for (const h of activePool) {
      const val = computeDerivedUnitStats(
        resolveProfessionId(h.profession),
        h.race,
        h.loadout,
        h.humanBonusAttrs,
        h.baseAttributesOverride,
        sanctuary,
        h.skills,
        h.allocatedAttributes,
      ).attributes[choice.attrCheck];
      if (val > bestAttrVal) {
        bestAttrVal = val;
        bestHero = h;
      }
    }
    const d20 = 1 + Math.floor(Math.random() * 20);
    const total = d20 + Math.max(0, bestAttrVal);
    passed = total >= choice.dc;
    rollSummary = `${bestHero?.label.split(',')[0] ?? 'Herói'} rolou d20(${d20}) + ${choice.attrCheck}(${bestAttrVal}) = ${total} vs DC ${choice.dc} (${passed ? 'SUCESSO' : 'FALHA'}). `;
  }

  let gold = run.gold;
  let potions = run.potions;
  let antidotes = run.antidotes;
  let skillManuals = run.skillManuals ?? 0;
  let itemInstances: OwnedItemInstance[] = [...run.itemInstances];
  let reserveSquad = [...run.reserveSquad];
  let outcomeText = '';

  const applyHpDamageToAll = (dmg: number) => {
    reserveSquad = reserveSquad.map((hero) => {
      const derived = computeDerivedUnitStats(
        resolveProfessionId(hero.profession),
        hero.race,
        hero.loadout,
        hero.humanBonusAttrs,
        hero.baseAttributesOverride,
        sanctuary,
        hero.skills,
        hero.allocatedAttributes,
      );
      const curHp = hero.startingHp ?? derived.maxHp;
      const nextHp = Math.max(1, curHp - dmg);
      return {
        ...hero,
        startingHp: nextHp >= derived.maxHp ? undefined : nextHp,
      };
    });
  };

  if (choice.rewardKind === 'gold') {
    const amt = choice.goldAmount ?? 15;
    gold += amt;
    outcomeText = `${rollSummary}+${amt} Ouro coletado.`;
  } else if (choice.rewardKind === 'potion') {
    potions += 1;
    antidotes += 1;
    outcomeText = `${rollSummary}+1 Poção de Cura e +1 Antídoto adicionados ao inventário.`;
  } else if (choice.rewardKind === 'antidote') {
    antidotes += 2;
    outcomeText = `${rollSummary}+2 Antídotos Purificadores destilados.`;
  } else if (choice.rewardKind === 'heal_all') {
    if (passed) {
      let clearedExhaust = false;
      reserveSquad = reserveSquad.map((hero) => {
        const derived = computeDerivedUnitStats(
          resolveProfessionId(hero.profession),
          hero.race,
          hero.loadout,
          hero.humanBonusAttrs,
          hero.baseAttributesOverride,
          sanctuary,
          hero.skills,
          hero.allocatedAttributes,
        );
        const curHp = hero.startingHp ?? derived.maxHp;
        const curPm = hero.startingPm ?? derived.maxPm;
        const nextHp = Math.min(derived.maxHp, curHp + Math.ceil(derived.maxHp * 0.4));
        const nextPm = Math.min(derived.maxPm, curPm + Math.ceil(derived.maxPm * 0.4));
        const wasEx = hero.exhausted && !clearedExhaust;
        if (wasEx) clearedExhaust = true;
        return {
          ...hero,
          exhausted: wasEx ? false : hero.exhausted,
          startingHp: nextHp >= derived.maxHp ? undefined : nextHp,
          startingPm: nextPm >= derived.maxPm ? undefined : nextPm,
        };
      });
      outcomeText = `${rollSummary}Todo o esquadrão recuperou +40% PV/PM.`;
    } else {
      gold += 9;
      outcomeText = `${rollSummary}O vento impediu o repouso completo, mas rendeu +9 Ouro.`;
    }
  } else if (choice.rewardKind === 'skill_manual') {
    if (passed) {
      skillManuals += 1;
      const bonusGold = choice.goldAmount ?? 0;
      gold += bonusGold;
      outcomeText = `${rollSummary}+1 Manual de Técnica (+1 Ponto de Habilidade)${bonusGold > 0 ? ` e +${bonusGold} Ouro` : ''}!`;
    } else {
      gold += 9;
      outcomeText = `${rollSummary}Não foi possível decifrar o manual, mas encontrou +9 Ouro.`;
    }
  } else if (choice.rewardKind === 'xp_all') {
    if (passed) {
      reserveSquad = reserveSquad.map((hero) => addHeroXpToDraft(hero, 30).draft);
      outcomeText = `${rollSummary}Todo o esquadrão recebeu +30 XP!`;
    } else {
      gold += 9;
      outcomeText = `${rollSummary}Treinamento interrompido, mas rendeu +9 Ouro.`;
    }
  } else if (choice.rewardKind === 'imbue_armor') {
    if (passed) {
      const leader = activePool[0];
      const biomeElem = district.biomeElement;
      const leaderArmorUid = leader?.loadout.armorUid;
      const targetInst =
        leaderArmorUid !== undefined
          ? itemInstances.find((i) => i.uid === leaderArmorUid && i.slot === 'armor')
          : undefined;
      if (leader && targetInst && targetInst.imbuedElement !== biomeElem) {
        const updatedInst: OwnedItemInstance = { ...targetInst, imbuedElement: biomeElem };
        itemInstances = itemInstances.map((i) => (i.uid === targetInst.uid ? updatedInst : i));
        outcomeText = `${rollSummary}${formatItemInstanceLabel(updatedInst)} encantada com o elemento ${biomeElem}!`;
      } else {
        skillManuals += 1;
        outcomeText = `${rollSummary}Armadura já sintonizada: recebeu +1 Manual de Técnica!`;
      }
    } else {
      const dmg = choice.hpCost ?? 0;
      if (dmg > 0) applyHpDamageToAll(dmg);
      const fallbackGold = choice.goldAmount ?? 9;
      gold += fallbackGold;
      outcomeText = `${rollSummary}${dmg > 0 ? `Sofreu ${dmg} de dano e coletou ` : 'Recebeu '}+${fallbackGold} Ouro.`;
    }
  } else if (choice.rewardKind === 'gold_and_risk') {
    if (passed) {
      const amt = choice.goldAmount ?? 27;
      gold += amt;
      potions += 1;
      outcomeText = `${rollSummary}+${amt} Ouro e +1 Poção de Cura!`;
    } else {
      const dmg = choice.hpCost ?? 12;
      applyHpDamageToAll(dmg);
      gold += 9;
      outcomeText = `${rollSummary}Armadilha ativada: -${dmg} PV na reserva, mas recuperou +9 Ouro.`;
    }
  } else {
    gold += 12;
    outcomeText = `${rollSummary}+12 Ouro.`;
  }

  const nextStages = district.stages.map((st, idx) =>
    idx === district.currentStageIndex ? { ...st, resolved: true } : st,
  );
  const nextDistrict = {
    ...district,
    stages: nextStages,
    currentStageIndex: Math.min(district.stages.length, district.currentStageIndex + 1),
  };

  const next = syncSquadWithReserve({
    ...run,
    gold,
    potions,
    antidotes,
    skillManuals,
    itemInstances,
    reserveSquad,
    activeEventResultText: outcomeText,
    districts: {
      ...run.districts,
      [districtId]: nextDistrict,
    },
  });
  saveRunState(next);
  return next;
}

export function dismissDistrictEventResult(run: RunState): RunState {
  const next: RunState = {
    ...run,
    activeEventId: null,
    activeEventResultText: null,
  };
  saveRunState(next);
  return next;
}

export function finishStageRestNode(run: RunState): RunState {
  const districtId = run.lockedDistrictId;
  if (!districtId || !run.stageRestUnlocked) return run;
  const district = run.districts[districtId];
  if (!district) return run;

  const nextStages = district.stages.map((st, idx) =>
    idx === district.currentStageIndex ? { ...st, resolved: true } : st,
  );
  const next: RunState = {
    ...run,
    stageRestUnlocked: false,
    campActionAvailable: false,
    districts: {
      ...run.districts,
      [districtId]: {
        ...district,
        stages: nextStages,
        currentStageIndex: Math.min(district.stages.length, district.currentStageIndex + 1),
      },
    },
  };
  saveRunState(next);
  return next;
}

export function finishStageMarketNode(run: RunState): RunState {
  const districtId = run.lockedDistrictId;
  if (!districtId || !run.stageMarketUnlocked) return run;
  const district = run.districts[districtId];
  if (!district) return run;

  const nextStages = district.stages.map((st, idx) =>
    idx === district.currentStageIndex ? { ...st, resolved: true } : st,
  );
  const next: RunState = {
    ...run,
    stageMarketUnlocked: false,
    districts: {
      ...run.districts,
      [districtId]: {
        ...district,
        stages: nextStages,
        currentStageIndex: Math.min(district.stages.length, district.currentStageIndex + 1),
      },
    },
  };
  saveRunState(next);
  return next;
}

export function usePotionOutsideCombat(
  run: RunState,
  draftId: string,
  meta: MetaProgressState,
): RunState {
  if (run.potions <= 0) return run;
  const hero = run.reserveSquad.find((h) => h.draftId === draftId);
  if (!hero) return run;
  const sanctuary = getRelicSanctuaryBonuses(meta);
  const derived = computeDerivedUnitStats(
    resolveProfessionId(hero.profession),
    hero.race,
    hero.loadout,
    hero.humanBonusAttrs,
    hero.baseAttributesOverride,
    sanctuary,
    hero.skills,
    hero.allocatedAttributes,
  );
  const curHp = hero.startingHp ?? derived.maxHp;
  if (!hero.exhausted && curHp >= derived.maxHp) return run;

  const healedHp = Math.min(derived.maxHp, curHp + 36);
  const nextReserve = run.reserveSquad.map((h) =>
    h.draftId === draftId
      ? {
          ...h,
          exhausted: false,
          startingHp: healedHp >= derived.maxHp ? undefined : healedHp,
        }
      : h,
  );

  const next = syncSquadWithReserve({
    ...run,
    potions: run.potions - 1,
    reserveSquad: nextReserve,
  });
  saveRunState(next);
  return next;
}

export function buyMarketOfferInRun(
  run: RunState,
  offerId: string,
  targetDraftId?: string,
  mercenaryCombats?: number,
): RunState {
  const offer = run.marketOffers.find((o) => o.id === offerId);
  if (!offer || offer.purchased) return run;

  const mercDuration =
    offer.kind === 'mercenary'
      ? Math.max(1, Math.min(6, Math.round(mercenaryCombats ?? offer.mercenaryDefaultCombats ?? 3)))
      : 0;
  const rawBasePrice =
    offer.kind === 'mercenary'
      ? (() => {
          const defaultDur = offer.mercenaryDefaultCombats ?? 3;
          const mercLvl = offer.mercenaryLevel ?? offer.mercenaryDraft?.level ?? 1;
          const defaultCalc = calculateMercenaryContractPrice(mercLvl, defaultDur, 1.0);
          const discountRatio = defaultCalc > 0 ? offer.price / defaultCalc : 1.0;
          return calculateMercenaryContractPrice(mercLvl, mercDuration, discountRatio);
        })()
      : offer.price;
  const finalPrice = getEffectiveMarketPrice(run, rawBasePrice);
  if (run.gold < finalPrice) return run;
  if (offer.kind === 'mercenary' && run.reserveSquad.length >= 6) return run;

  let itemInstances = [...run.itemInstances];
  let nextItemUid = run.nextItemUid;
  let skillManuals = run.skillManuals ?? 0;
  let potions = run.potions;
  let antidotes = run.antidotes;
  let oridecon = run.oridecon ?? 0;
  let elunium = run.elunium ?? 0;
  let forgeFragments = run.forgeFragments ?? 0;
  const reserveSquad = run.reserveSquad.map((h) => ({ ...h, backpack: [...(h.backpack ?? [])] }));
  const deployedIds = [...run.deployedIds];

  const pushInst = (slot: EquipmentSlotKey, itemId: string, useOfferRarity = false) => {
    const added = addItemInstance(
      itemInstances,
      nextItemUid,
      slot,
      itemId,
      useOfferRarity
        ? {
            rarity: offer.rarity,
            rarePassive: offer.rarePassive,
            epicTrigger: offer.epicTrigger,
          }
        : undefined,
    );
    itemInstances = added.instances;
    nextItemUid = added.nextItemUid;
    return added.created;
  };

  const tryPlaceConsumableInBackpack = (consumableId: ConsumableId): boolean => {
    const ordered = targetDraftId
      ? [
          ...reserveSquad.filter((h) => h.draftId === targetDraftId),
          ...reserveSquad.filter((h) => h.draftId !== targetDraftId),
        ]
      : reserveSquad;
    for (const hero of ordered) {
      if (run.workContract?.draftId === hero.draftId) continue;
      const forAttr = getHeroBaseAttributesForRequirements(hero).FOR;
      const nextBp = addConsumableToBackpack(hero.backpack, consumableId, 1, forAttr, itemInstances);
      if (nextBp) {
        hero.backpack = nextBp;
        return true;
      }
    }
    return false;
  };

  let greaterPotions = run.greaterPotions ?? 0;
  let manaHerbs = run.manaHerbs ?? 0;
  let elementalOils = run.elementalOils ?? 0;
  let wardScrolls = run.wardScrolls ?? 0;

  if (offer.kind === 'weapon' && offer.mainHandId) {
    pushInst('mainHand', offer.mainHandId, true);
  } else if (offer.kind === 'offhand' && offer.offHandId) {
    pushInst('offHand', offer.offHandId, true);
  } else if (offer.kind === 'armor' && offer.armorId) {
    pushInst('armor', offer.armorId, true);
  } else if (offer.kind === 'helmet' && offer.helmetId) {
    pushInst('helmet', offer.helmetId, true);
  } else if (offer.kind === 'ring' && offer.ringId) {
    pushInst('ring', offer.ringId, true);
  } else if (offer.kind === 'amulet' && offer.amuletId) {
    pushInst('amulet', offer.amuletId, true);
  } else if (offer.kind === 'skill_manual') {
    skillManuals += 1;
  } else if (offer.kind === 'potion') {
    if (run.campaignMode && !tryPlaceConsumableInBackpack('potion')) {
      return run;
    }
    potions += 1;
  } else if (offer.kind === 'greater_potion') {
    if (run.campaignMode && !tryPlaceConsumableInBackpack('greater_potion')) {
      return run;
    }
    greaterPotions += 1;
  } else if (offer.kind === 'mana_herb') {
    if (run.campaignMode && !tryPlaceConsumableInBackpack('mana_herb')) {
      return run;
    }
    manaHerbs += 1;
  } else if (offer.kind === 'antidote') {
    if (run.campaignMode && !tryPlaceConsumableInBackpack('antidote')) {
      return run;
    }
    antidotes += 1;
  } else if (offer.kind === 'elemental_oil') {
    if (run.campaignMode && !tryPlaceConsumableInBackpack('elemental_oil')) {
      return run;
    }
    elementalOils += 1;
  } else if (offer.kind === 'ward_scroll') {
    if (run.campaignMode && !tryPlaceConsumableInBackpack('ward_scroll')) {
      return run;
    }
    wardScrolls += 1;
  } else if (offer.kind === 'oridecon') {
    oridecon += offer.quantity ?? 1;
    forgeFragments += offer.quantity ?? 1;
  } else if (offer.kind === 'elunium') {
    elunium += offer.quantity ?? 1;
    forgeFragments += offer.quantity ?? 1;
  } else if (offer.kind === 'forge_fragment') {
    forgeFragments += offer.quantity ?? 1;
  } else if (offer.kind === 'mercenary' && offer.mercenaryDraft) {
    const m = offer.mercenaryDraft;
    const mhInst =
      m.loadout.mainHand !== 'unarmed_fists' ? pushInst('mainHand', m.loadout.mainHand) : null;
    const ohInst =
      m.loadout.offHand !== 'none' ? pushInst('offHand', m.loadout.offHand) : null;
    const arInst = pushInst('armor', m.loadout.armor);
    const hmInst =
      m.loadout.helmet && m.loadout.helmet !== 'none' ? pushInst('helmet', m.loadout.helmet) : null;
    const rgInst = m.loadout.ring !== 'none' ? pushInst('ring', m.loadout.ring) : null;
    const amInst = m.loadout.amulet !== 'none' ? pushInst('amulet', m.loadout.amulet) : null;
    const originalUids = [
      mhInst?.uid,
      ohInst?.uid,
      arInst?.uid,
      hmInst?.uid,
      rgInst?.uid,
      amInst?.uid,
    ].filter((uid): uid is number => typeof uid === 'number');
    reserveSquad.push({
      ...m,
      isTemporaryMercenary: true,
      mercenaryCombatsLeft: mercDuration,
      mercenaryOriginalUids: originalUids,
      backpack: [],
      loadout: {
        ...m.loadout,
        mainHandUid: mhInst?.uid,
        offHandUid: ohInst?.uid,
        armorUid: arInst?.uid,
        helmetUid: hmInst?.uid,
        ringUid: rgInst?.uid,
        amuletUid: amInst?.uid,
      },
    });
    if (deployedIds.length < 6) deployedIds.push(m.draftId);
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
    'forge_fragment',
  ];
  const nextOffers = run.marketOffers.map((o) =>
    o.id === offerId && !repeatableKinds.includes(o.kind)
      ? { ...o, purchased: true }
      : o,
  );

  const hireNotice =
    offer.kind === 'mercenary' && offer.mercenaryDraft
      ? `${offer.mercenaryDraft.label} contratado(a) como Mercenário Temporário por ${mercDuration} combate(s)! Ao final, equipamentos não-originais retornam ao baú.`
      : run.lastContractSummary;

  const next = syncSquadWithReserve({
    ...run,
    gold: run.gold - finalPrice,
    potions,
    antidotes,
    greaterPotions,
    manaHerbs,
    elementalOils,
    wardScrolls,
    skillManuals,
    oridecon,
    elunium,
    forgeFragments,
    nextItemUid,
    itemInstances,
    reserveSquad,
    deployedIds,
    marketOffers: nextOffers,
    lastContractSummary: hireNotice,
  });
  saveRunState(next);
  return next;
}

export const MARKET_RESTOCK_GOLD_COST = 50;

export function resetMarketOffersInRun(
  run: RunState,
  meta: MetaProgressState,
): RunState {
  if (run.gold < MARKET_RESTOCK_GOLD_COST) return run;
  const avgLvl =
    run.reserveSquad.length > 0
      ? Math.max(
          1,
          Math.round(
            run.reserveSquad.reduce((sum, h) => sum + (h.level ?? 1), 0) /
              run.reserveSquad.length,
          ),
        )
      : 1;
  const marketBiome: DistrictId =
    run.act1Route === 'prontera_sewers' || run.act1Route === 'payon_cave'
      ? 'cavern_depths'
      : 'wind_forest';
  const freshSeed = Math.floor(Math.random() * 900000) + 100000;
  const nextOffers = generateAct1MarketOffers(meta, freshSeed, marketBiome, avgLvl);
  const next = syncSquadWithReserve({
    ...run,
    gold: run.gold - MARKET_RESTOCK_GOLD_COST,
    marketOffers: nextOffers,
  });
  saveRunState(next);
  return next;
}

export function sellItemInBlacksmith(run: RunState, uid: number): RunState {
  const inst = run.itemInstances.find((i) => i.uid === uid);
  if (!inst) return run;
  const isEquipped = run.reserveSquad.some((h) => getHeroUidForSlot(h, inst.slot) === uid);
  if (isEquipped) return run;

  const sellValue = getEffectiveSellValueForItem(run, inst.slot, inst.itemId, inst.refineLevel);
  if (sellValue <= 0) return run;

  const next = syncSquadWithReserve({
    ...run,
    gold: run.gold + sellValue,
    itemInstances: run.itemInstances.filter((i) => i.uid !== uid),
    lastRefineResult: null,
  });
  saveRunState(next);
  return next;
}

export function imbueItemInBlacksmith(
  run: RunState,
  uid: number,
  element: ElementType,
): RunState {
  if (run.lockedDistrictId && !run.stageMarketUnlocked) return run;
  const inst = run.itemInstances.find((i) => i.uid === uid);
  if (!inst || !canImbueElementOnItem(inst.slot, inst.itemId)) return run;

  const currentElem: ElementType = inst.imbuedElement ?? 'Neutro';
  if (currentElem === element) return run;

  const baseCost =
    inst.slot === 'mainHand'
      ? MAIN_HAND_WEAPONS[inst.itemId as MainHandId]?.rarity === 'rare'
        ? 40
        : 28
      : (ARMORS[inst.itemId as ArmorId]?.physicalRd ?? 0) >= 10
        ? 35
        : 24;
  const cost = getEffectiveMarketPrice(run, baseCost);
  if (run.gold < cost) return run;

  const nextInstances = run.itemInstances.map((item) =>
    item.uid === uid
      ? {
          ...item,
          imbuedElement: element === 'Neutro' ? undefined : element,
        }
      : item,
  );

  const next = syncSquadWithReserve({
    ...run,
    gold: run.gold - cost,
    itemInstances: nextInstances,
    lastRefineResult: null,
  });
  saveRunState(next);
  return next;
}

export function refineItemInBlacksmith(run: RunState, uid: number): RunState {
  if (!run.campaignMode && run.lockedDistrictId && !run.stageMarketUnlocked) return run;
  const actCap = getActRefineCap(run.currentAct ?? 1);
  const res = performRefineItemInstance(
    run.itemInstances,
    uid,
    run.oridecon ?? 0,
    run.elunium ?? 0,
    actCap,
    run.forgeFragments ?? 0,
  );
  if (!res) return run;

  const next = syncSquadWithReserve({
    ...run,
    oridecon: res.nextOridecon,
    elunium: res.nextElunium,
    forgeFragments: res.nextForgeFragments,
    itemInstances: res.nextInstances,
    lastRefineResult: res.result,
  });
  saveRunState(next);
  return next;
}

function maybeUpgradeEnemySubclassForThreat(
  sub: MonsterSubclassId,
): MonsterSubclassId {
  if (sub === 'poring') return 'drops';
  if (sub === 'fabre') return 'chonchon';
  if (sub === 'lunatico') return 'rocker';
  if (sub === 'besouro_ladrao') return 'besouro_ladrao_femea';
  if (sub === 'familiar') return 'esqueleto_bestiario';
  if (sub === 'picky') return 'condor';
  if (sub === 'sapo_rodda') return 'salgueiro';
  if (sub === 'filhote_lobo_deserto') return 'condor';
  if (sub === 'chonchon') return 'zangao';
  // Legacy fallback
  if (sub === 'goblin_salteador' || sub === 'goblin_mineiro') return 'goblin_emboscador';
  if (sub === 'skeleton_combatente') return 'skeleton_necromante';
  if (sub === 'orc_berserker') return 'orc_devastador';
  if (sub === 'slime_criogenico') return 'slime_caustico';
  if (sub === 'golem_basalto') return 'golem_granito';
  if (sub === 'golem_magma') return 'golem_vulcanico';
  return sub;
}

export function buildAct1MissionContext(
  run: RunState,
  districtId: DistrictId,
): {
  card: ArenaMissionCard;
  threatLevel: number;
  stageIndex: number;
  blueDrafts: UnitCustomizationDraft[];
  redDrafts: UnitCustomizationDraft[];
} | null {
  if (run.lockedDistrictId && run.lockedDistrictId !== districtId) return null;
  const district = run.districts[districtId];
  if (!district || district.completed) return null;

  const stageIndex = district.currentStageIndex;
  const stage = district.stages[stageIndex];
  if (!stage || (stage.kind !== 'combat' && stage.kind !== 'boss') || !stage.arena) {
    return null;
  }
  const card = stage.arena;

  const tier = run.globalTier ?? 1;
  const tierHpMult = tier === 1 ? 1.0 : tier === 2 ? 1.15 : tier === 3 ? 1.35 : 1.5;
  const tierRdBonus = tier === 1 ? 0 : tier === 2 ? 2 : tier === 3 ? 4 : 6;
  const threat = stage.combatThreat ?? 1;
  const hpScale = tierHpMult + Math.max(0, threat - 1) * 0.05;

  const synced = syncSquadWithReserve(run);
  const blueDrafts = synced.squad.filter((h) => !h.exhausted);
  if (blueDrafts.length === 0) return null;

  let upgradesRemaining = (threat >= 4 ? 1 : 0) + (tier >= 3 ? 1 : 0);
  // Counter-horde variety: rare (~12%) armored vanguard; most rooms strongly favor hordes to populate 4x arenas
  const isArmoredCounterHorde =
    !card.isBossArena &&
    card.enemies.length >= 4 &&
    ((run.seed + stageIndex * 31 + card.indexInDistrict * 17) % 8 === 0);

  const sourceEnemies = isArmoredCounterHorde
    ? card.enemies.slice(0, 3)
    : card.enemies;

  const redDrafts: UnitCustomizationDraft[] = sourceEnemies.map((spec, idx) => {
    let sub = spec.subclass;
    let eliteSuffix = '';
    if (!spec.isBoss && upgradesRemaining > 0) {
      const upgraded = maybeUpgradeEnemySubclassForThreat(sub);
      if (upgraded !== sub) {
        sub = upgraded;
        eliteSuffix = ' (Elite)';
        upgradesRemaining--;
      }
    }

    if (isArmoredCounterHorde && !spec.isBoss) {
      const isColossal = idx === 0;
      const variant: 'armored' | 'colossal' = isColossal ? 'colossal' : 'armored';
      const variantTag = isColossal ? ' [Colossal]' : ' [Blindado]';
      const cleanBaseLabel = spec.label.replace(/\s*\[Alfa\]/i, '');
      const d = createDefaultUnitDraft('red', spec.family, `${cleanBaseLabel}${variantTag}`, false);
      d.monsterSubclass = sub;
      d.monsterVariant = variant;
      d.footprintSize = 2;
      // Durable counter-horde: high HP (+65%/+80%) & +2 RD, standard 1.0x damage
      d.hpScale = Number(Math.max(1.42, hpScale * (isColossal ? 1.8 : 1.65)).toFixed(2));
      d.damageScale = 1.0;
      d.rdBonus = Math.max(2, tierRdBonus + (spec.rdBonus ?? 0) + 2);
      d.dcBonus = Math.max(0, spec.dcBonus ?? 0);
      d.isBoss = false;
      d.forcedPos = spec.forcedPos;
      return d;
    }

    const fullLabel = `${spec.label}${eliteSuffix}`;
    const isEliteLike =
      Boolean(eliteSuffix) ||
      /elite|alfa|minichefe|guardi|capit|colossal|blindado/i.test(fullLabel);
    const d = createDefaultUnitDraft('red', spec.family, fullLabel, false);
    d.monsterSubclass = sub;
    d.footprintSize = spec.footprintSize ?? (spec.isBoss ? 3 : isEliteLike ? 2 : 1);
    d.visualScale = spec.visualScale;
    const hordeBaseHpFactor = spec.isBoss || isEliteLike ? 1.0 : 0.78;
    const hordeBaseDmgFactor = spec.isBoss || isEliteLike ? 1.0 : 0.84;
    d.hpScale = Number(Math.max(0.32, hpScale * (spec.hpScale ?? 1) * hordeBaseHpFactor).toFixed(2));
    d.damageScale = Number(Math.max(0.64, (spec.damageScale ?? 1) * hordeBaseDmgFactor).toFixed(2));
    d.rdBonus = Math.max(0, tierRdBonus + (spec.rdBonus ?? 0));
    d.dcBonus = Math.max(0, spec.dcBonus ?? 0);
    d.isBoss = Boolean(spec.isBoss);
    d.forcedPos = spec.forcedPos;
    return d;
  });

  // Add fixed weaker horde swarm units to fill the 4x arena consistently (independent of party size)
  const swarmTemplates = card.enemies.filter((e) => !e.isBoss);
  const swarmAdds = isArmoredCounterHorde ? 2 : card.isBossArena ? 3 : 4;
  for (let i = 0; i < swarmAdds; i++) {
    const src = swarmTemplates[i % Math.max(1, swarmTemplates.length)];
    if (!src) break;
    const d = createDefaultUnitDraft(
      'red',
      src.family,
      `${src.label.replace(/\s*\d+$/, '')} [Horda ${i + 1}]`,
      false,
    );
    d.monsterSubclass = src.subclass;
    d.footprintSize = 1;
    d.hpScale = Number(Math.max(0.3, hpScale * (src.hpScale ?? 1) * 0.4).toFixed(2));
    d.damageScale = Number(Math.max(0.6, (src.damageScale ?? 1) * 0.7).toFixed(2));
    d.rdBonus = Math.max(0, tierRdBonus - 1);
    d.dcBonus = 0;
    d.isBoss = false;
    redDrafts.push(d);
  }

  return {
    card,
    threatLevel: Math.min(MAX_DISTRICT_THREAT, threat + (tier - 1)),
    stageIndex,
    blueDrafts,
    redDrafts,
  };
}

function evaluateSecondaryChallenge(
  card: ArenaMissionCard,
  stats: MatchStats,
): boolean {
  switch (card.secondaryChallengeId) {
    case 'no_deaths':
      return (stats.blueDeaths ?? 0) === 0;
    case 'speed_4_rounds':
      return stats.rounds <= 4;
    case 'speed_5_rounds':
      return stats.rounds <= 5;
    case 'speed_6_rounds':
      return stats.rounds <= 6;
    case 'speed_7_rounds':
      return stats.rounds <= 7;
    case 'pit_push_trigger':
      return (stats.pitHazardsTriggered ?? 0) >= 1;
    case 'denial_profane_throne':
      return (stats.bossTurnsOnThrone ?? 0) <= 2;
  }
}

function buildBiomeSetRewardOption(
  run: RunState,
  districtId: DistrictId | undefined,
  isBoss: boolean,
  excludeItemIds: string[] = [],
): RunRewardOption | null {
  const tier = run.globalTier ?? 1;
  const biomePool = getSetPiecesForBiome(districtId).filter(
    (p) => !excludeItemIds.includes(p.itemId),
  );
  if (biomePool.length === 0) return null;

  const ownedIds = new Set(run.itemInstances.map((i) => i.itemId));
  const unowned = biomePool.filter((p) => !ownedIds.has(p.itemId));
  const picked = pickRandom(unowned.length > 0 ? unowned : biomePool);
  const setName = EQUIPMENT_SETS[picked.setId].name;
  const rarity = rollItemRarity(tier, isBoss);
  const rBonus = rollRarityBonuses(rarity, picked.slot, picked.itemId);
  const rSummary = getRarityBonusSummary(
    picked.slot,
    picked.itemId,
    rarity,
    rBonus.rarePassive,
    rBonus.epicTrigger,
  );

  if (picked.slot === 'mainHand') {
    const def = MAIN_HAND_WEAPONS[picked.itemId as MainHandId];
    return {
      id: `rw_set_${picked.itemId}_${Math.random().toString(36).slice(2, 5)}`,
      kind: 'weapon',
      title: def.name,
      subtitle: `Conjunto: ${setName}${rSummary ? ` · ${rSummary}` : ''} · ${def.effectText}`,
      mainHandId: picked.itemId as MainHandId,
      rarity,
      ...rBonus,
    };
  }
  if (picked.slot === 'offHand') {
    const def = OFF_HAND_ITEMS[picked.itemId as OffHandId];
    return {
      id: `rw_set_${picked.itemId}_${Math.random().toString(36).slice(2, 5)}`,
      kind: 'offhand',
      title: def.name,
      subtitle: `Conjunto: ${setName}${rSummary ? ` · ${rSummary}` : ''} · ${def.effectText}`,
      offHandId: picked.itemId as OffHandId,
      rarity,
      ...rBonus,
    };
  }
  if (picked.slot === 'armor') {
    const def = ARMORS[picked.itemId as ArmorId];
    return {
      id: `rw_set_${picked.itemId}_${Math.random().toString(36).slice(2, 5)}`,
      kind: 'armor',
      title: def.name,
      subtitle: `Conjunto: ${setName}${rSummary ? ` · ${rSummary}` : ''} · ${def.effectText}`,
      armorId: picked.itemId as ArmorId,
      rarity,
      ...rBonus,
    };
  }
  if (picked.slot === 'ring') {
    const def = RINGS[picked.itemId as RingId];
    return {
      id: `rw_set_${picked.itemId}_${Math.random().toString(36).slice(2, 5)}`,
      kind: 'ring',
      title: def.name,
      subtitle: `Conjunto: ${setName}${rSummary ? ` · ${rSummary}` : ''} · ${def.effectText}`,
      ringId: picked.itemId as RingId,
      rarity,
      ...rBonus,
    };
  }
  const def = AMULETS[picked.itemId as AmuletId];
  return {
    id: `rw_set_${picked.itemId}_${Math.random().toString(36).slice(2, 5)}`,
    kind: 'amulet',
    title: def.name,
    subtitle: `Conjunto: ${setName}${rSummary ? ` · ${rSummary}` : ''} · ${def.effectText}`,
    amuletId: picked.itemId as AmuletId,
    rarity,
    ...rBonus,
  };
}

function pickRandomLootReward(
  run: RunState,
  excludeKinds: Array<RunRewardOption['kind']> = [],
  isBoss = false,
  districtId?: DistrictId,
  forceSetPiece = false,
): RunRewardOption {
  const tier = run.globalTier ?? 1;
  const setDropChance = forceSetPiece ? 1.0 : isBoss ? 0.65 : tier >= 2 ? 0.4 : 0.28;
  if (Math.random() < setDropChance) {
    const setOpt = buildBiomeSetRewardOption(run, districtId, isBoss);
    if (setOpt && !excludeKinds.includes(setOpt.kind)) {
      return setOpt;
    }
  }

  const slots: Array<
    'weapon' | 'offhand' | 'armor' | 'helmet' | 'ring' | 'amulet' | 'skill_manual' | 'forge_fragment'
  > = ['weapon', 'offhand', 'armor', 'helmet', 'ring', 'amulet', 'skill_manual', 'forge_fragment'];
  const filtered = slots.filter((s) => !excludeKinds.includes(s));
  const chosen = pickRandom(filtered.length > 0 ? filtered : slots);

  if (chosen === 'forge_fragment') {
    const qty = isBoss ? 4 : tier >= 2 ? 3 : 2;
    return {
      id: `rw_frag_${Math.random().toString(36).slice(2, 6)}`,
      kind: 'forge_fragment',
      title: `Fragmentos de Forja ×${qty}`,
      subtitle: 'Material geométrico do Ferreiro (custo 1/2/4/8/16 · sem risco de quebra).',
      quantity: qty,
    };
  }
  if (chosen === 'helmet') {
    const pool = isBoss || tier >= 2 ? ALL_HELMETS : STARTER_HELMETS;
    const helmetId = pickRandom(pool);
    const def = HELMETS[helmetId];
    const rarity = rollItemRarity(tier, isBoss);
    const rBonus = rollRarityBonuses(rarity, 'helmet', helmetId);
    const rSummary = getRarityBonusSummary('helmet', helmetId, rarity, rBonus.rarePassive, rBonus.epicTrigger);
    return {
      id: `rw_hm_${helmetId}_${Math.random().toString(36).slice(2, 5)}`,
      kind: 'helmet',
      title: def.name,
      subtitle: `${rSummary ? `${rSummary} · ` : ''}Capacete · ${def.effectText}`,
      helmetId,
      rarity,
      ...rBonus,
    };
  }
  if (chosen === 'ring') {
    const pool = COMMON_RINGS.filter((id) => !run.unlockedRings.includes(id));
    const ringId = pickRandom(pool.length > 0 ? pool : COMMON_RINGS);
    const def = RINGS[ringId];
    const rarity = rollItemRarity(tier, isBoss);
    const rBonus = rollRarityBonuses(rarity, 'ring', ringId);
    const rSummary = getRarityBonusSummary('ring', ringId, rarity, rBonus.rarePassive, rBonus.epicTrigger);
    return {
      id: `rw_rg_${ringId}_${Math.random().toString(36).slice(2, 5)}`,
      kind: 'ring',
      title: def.name,
      subtitle: `${rSummary ? `${rSummary} · ` : ''}Anel · ${def.effectText}`,
      ringId,
      rarity,
      ...rBonus,
    };
  }
  if (chosen === 'amulet') {
    const pool = COMMON_AMULETS.filter((id) => !run.unlockedAmulets.includes(id));
    const amuletId = pickRandom(pool.length > 0 ? pool : COMMON_AMULETS);
    const def = AMULETS[amuletId];
    const rarity = rollItemRarity(tier, isBoss);
    const rBonus = rollRarityBonuses(rarity, 'amulet', amuletId);
    const rSummary = getRarityBonusSummary('amulet', amuletId, rarity, rBonus.rarePassive, rBonus.epicTrigger);
    return {
      id: `rw_am_${amuletId}_${Math.random().toString(36).slice(2, 5)}`,
      kind: 'amulet',
      title: def.name,
      subtitle: `${rSummary ? `${rSummary} · ` : ''}Amuleto · ${def.effectText}`,
      amuletId,
      rarity,
      ...rBonus,
    };
  }
  if (chosen === 'armor') {
    const pool = COMMON_ARMORS.filter((id) => !run.unlockedArmors.includes(id));
    const armorId = pickRandom(pool.length > 0 ? pool : COMMON_ARMORS);
    const def = ARMORS[armorId];
    const rarity = rollItemRarity(tier, isBoss);
    const rBonus = rollRarityBonuses(rarity, 'armor', armorId);
    const rSummary = getRarityBonusSummary('armor', armorId, rarity, rBonus.rarePassive, rBonus.epicTrigger);
    return {
      id: `rw_ar_${armorId}_${Math.random().toString(36).slice(2, 5)}`,
      kind: 'armor',
      title: def.name,
      subtitle: `${rSummary ? `${rSummary} · ` : ''}Armadura · ${def.effectText}`,
      armorId,
      rarity,
      ...rBonus,
    };
  }
  if (chosen === 'offhand') {
    const commonOffs = [...STARTER_OFF_HANDS, ...RARE_OFF_HANDS].filter((id) => id !== 'none');
    const pool = commonOffs.filter((id) => !run.unlockedOffHands.includes(id));
    const offHandId = pickRandom(pool.length > 0 ? pool : RARE_OFF_HANDS);
    const def = OFF_HAND_ITEMS[offHandId];
    const rarity = rollItemRarity(tier, isBoss);
    const rBonus = rollRarityBonuses(rarity, 'offHand', offHandId);
    const rSummary = getRarityBonusSummary('offHand', offHandId, rarity, rBonus.rarePassive, rBonus.epicTrigger);
    return {
      id: `rw_oh_${offHandId}_${Math.random().toString(36).slice(2, 5)}`,
      kind: 'offhand',
      title: def.name,
      subtitle: `${rSummary ? `${rSummary} · ` : ''}Mão Secundária · ${def.effectText}`,
      offHandId,
      rarity,
      ...rBonus,
    };
  }
  if (chosen === 'skill_manual') {
    return {
      id: `rw_manual_${Math.random().toString(36).slice(2, 6)}`,
      kind: 'skill_manual',
      title: 'Manual de Técnica',
      subtitle: '+1 Ponto de Habilidade livre para investir na Árvore de qualquer herói.',
    };
  }

  const unownedRare = RARE_MAIN_HANDS.filter((id) => !run.unlockedMainHands.includes(id));
  const mainHandId = pickRandom(
    unownedRare.length > 0 ? unownedRare : STARTER_MAIN_HANDS,
  );
  const def = MAIN_HAND_WEAPONS[mainHandId];
  const rarity = rollItemRarity(tier, isBoss);
  const rBonus = rollRarityBonuses(rarity, 'mainHand', mainHandId);
  const rSummary = getRarityBonusSummary('mainHand', mainHandId, rarity, rBonus.rarePassive, rBonus.epicTrigger);
  return {
    id: `rw_wp_${mainHandId}_${Math.random().toString(36).slice(2, 5)}`,
    kind: 'weapon',
    title: def.name,
    subtitle: `${rSummary ? `${rSummary} · ` : ''}Arma · ${def.effectText}`,
    mainHandId,
    rarity,
    ...rBonus,
  };
}

export function finalizeAct1CombatVictory(
  run: RunState,
  meta: MetaProgressState,
  blueUnits: CombatUnit[],
  stats: MatchStats,
): RunState {
  const activeMission = run.activeMission;
  if (!activeMission) return run;

  const district = run.districts[activeMission.districtId];
  const stage = district?.stages[activeMission.stageIndex];
  const card =
    stage?.arena ?? district?.arenas.find((a) => a.id === activeMission.arenaId);
  if (!district || !card) return run;

  const xpSummaries: RunXpGainSummary[] = [];
  const scholarXpMult = (meta.buildings.scholarGarden ?? 0) >= 2 ? 1.2 : 1.0;
  const baseArenaXp = card.isBossArena ? 65 : 35;
  const sanctuary = getRelicSanctuaryBonuses(meta);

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

  // Only heroes who participated in this combat share the room's XP budget
  const participatingEntries = run.reserveSquad
    .map((draft) => {
      const unit = findUnitForDraft(draft);
      return unit ? { draftId: draft.draftId, summary: findSummaryForUnit(unit) } : null;
    })
    .filter((e): e is NonNullable<typeof e> => e !== null);

  const roomXpBudget = baseArenaXp * Math.max(1, participatingEntries.length);
  const xpAllocations = distributeCombatXpPool(roomXpBudget, participatingEntries);

  const POST_COMBAT_HP_RECOVERY_PCT = 0.3;
  const POST_COMBAT_PM_RECOVERY_PCT = 0.6;

  const updatedReserve: UnitCustomizationDraft[] = run.reserveSquad.map((draft) => {
    const unit = findUnitForDraft(draft);
    if (!unit) {
      const reserveDerived = computeDerivedUnitStats(
        resolveProfessionId(draft.profession),
        draft.race,
        draft.loadout,
        draft.humanBonusAttrs,
        draft.baseAttributesOverride,
        sanctuary,
        draft.skills,
        draft.allocatedAttributes,
      );
      const curHp = draft.startingHp ?? reserveDerived.maxHp;
      const curPm = draft.startingPm ?? reserveDerived.maxPm;
      const recoveredHp = draft.exhausted
        ? curHp
        : Math.min(
            reserveDerived.maxHp,
            curHp + Math.ceil(reserveDerived.maxHp * POST_COMBAT_HP_RECOVERY_PCT),
          );
      const recoveredPm = Math.min(
        reserveDerived.maxPm,
        curPm + Math.ceil(reserveDerived.maxPm * POST_COMBAT_PM_RECOVERY_PCT),
      );
      return {
        ...draft,
        startingHp: recoveredHp >= reserveDerived.maxHp ? undefined : recoveredHp,
        startingPm: recoveredPm >= reserveDerived.maxPm ? undefined : recoveredPm,
      };
    }

    const alloc = xpAllocations[draft.draftId];
    const mult = scholarXpMult * (draft.xpBonusMult ?? 1.0);
    const baseEarned = alloc ? alloc.totalXp : baseArenaXp;
    const xpEarned = Math.round(baseEarned * mult);
    const floorXp = alloc ? Math.round(alloc.floorXp * mult) : undefined;
    const impactBonusXp =
      floorXp !== undefined ? Math.max(0, xpEarned - floorXp) : undefined;
    const xpRes = addHeroXpToDraft(draft, xpEarned);

    xpSummaries.push({
      draftId: draft.draftId,
      unitName: draft.label,
      xpAdded: xpEarned,
      prevLevel: xpRes.prevLevel,
      newLevel: xpRes.newLevel,
      skillPointsGained: xpRes.skillPointsGained,
      currentXp: xpRes.draft.xp,
      nextLevelXp: getXpForNextHeroLevel(xpRes.newLevel),
      impactScore: alloc?.impactScore,
      impactPct: alloc?.impactPct,
      floorXp,
      impactBonusXp,
    });

    const derived = computeDerivedUnitStats(
      resolveProfessionId(xpRes.draft.profession),
      xpRes.draft.race,
      xpRes.draft.loadout,
      xpRes.draft.humanBonusAttrs,
      xpRes.draft.baseAttributesOverride,
      sanctuary,
      xpRes.draft.skills,
      xpRes.draft.allocatedAttributes,
    );

    const recoveredPm = Math.min(
      derived.maxPm,
      Math.max(0, unit.pm) + Math.ceil(derived.maxPm * POST_COMBAT_PM_RECOVERY_PCT),
    );

    if (!unit.alive) {
      return {
        ...xpRes.draft,
        exhausted: true,
        startingHp: 1,
        startingPm: recoveredPm >= derived.maxPm ? undefined : recoveredPm,
      };
    }

    const recoveredHp = Math.min(
      derived.maxHp,
      Math.max(1, unit.hp) + Math.ceil(derived.maxHp * POST_COMBAT_HP_RECOVERY_PCT),
    );

    return {
      ...xpRes.draft,
      exhausted: false,
      startingHp: recoveredHp >= derived.maxHp ? undefined : recoveredHp,
      startingPm: recoveredPm >= derived.maxPm ? undefined : recoveredPm,
    };
  });

  // Evaluate Secondary Challenge & Gold (deduct Mammonita gold spent during battle)
  const secondaryDone = evaluateSecondaryChallenge(card, stats);
  const secondaryGold = secondaryDone ? card.secondaryGoldBonus : 0;
  const totalGoldEarned = card.guaranteedGold + secondaryGold;
  const goldSpentInBattle = stats.goldSpentInCombat ?? 0;

  // Rescue Mission Reward & Item Instances
  let rescuedHero: UnitCustomizationDraft | null = null;
  let nextInstances = [...run.itemInstances];
  let nextItemUid = run.nextItemUid;
  const nextDeployedIds = [...run.deployedIds];

  const pushInst = (slot: EquipmentSlotKey, itemId: string) => {
    const added = addItemInstance(nextInstances, nextItemUid, slot, itemId);
    nextInstances = added.instances;
    nextItemUid = added.nextItemUid;
    return added.created;
  };

  if (card.rescueHeroReward) {
    const rolled = rollRandomAct1Hero(
      meta,
      updatedReserve.map((h) => h.label),
      true,
    );
    const mhInst =
      rolled.loadout.mainHand !== 'unarmed_fists'
        ? pushInst('mainHand', rolled.loadout.mainHand)
        : null;
    const ohInst =
      rolled.loadout.offHand !== 'none' ? pushInst('offHand', rolled.loadout.offHand) : null;
    const arInst = pushInst('armor', rolled.loadout.armor);
    rescuedHero = {
      ...rolled,
      loadout: {
        ...rolled.loadout,
        mainHandUid: mhInst?.uid,
        offHandUid: ohInst?.uid,
        armorUid: arInst?.uid,
      },
    };
    updatedReserve.push(rescuedHero);
    if (nextDeployedIds.length < 4) {
      nextDeployedIds.push(rescuedHero.draftId);
    }
  }

  // Advance current District stage & check Mini-Boss completion
  const districtBossCleared = Boolean(card.isBossArena);
  const nextClearedCount = run.clearedDistrictsCount + (districtBossCleared ? 1 : 0);
  const nextGlobalTier = Math.min(4, 1 + nextClearedCount) as 1 | 2 | 3 | 4;
  const nextLockedDistrictId = districtBossCleared ? null : activeMission.districtId;

  // Oridecon & Elunium combat drops (higher guaranteed yield on Boss arenas)
  let orideconEarned = 0;
  let eluniumEarned = 0;
  if (districtBossCleared) {
    const bossYield = 2 + Math.floor((run.globalTier ?? 1) / 2);
    orideconEarned = bossYield;
    eluniumEarned = bossYield;
  } else {
    if (Math.random() < 0.5) {
      orideconEarned = 1;
      if (Math.random() < 0.45) eluniumEarned = 1;
    } else {
      eluniumEarned = 1;
      if (Math.random() < 0.45) orideconEarned = 1;
    }
  }

  const nextDistricts = { ...run.districts };
  for (const dId of DISTRICT_ORDER) {
    const d = nextDistricts[dId];
    if (dId === activeMission.districtId) {
      const nextStages = d.stages.map((st, idx) =>
        idx === activeMission.stageIndex ? { ...st, resolved: true } : st,
      );
      const nextStageIdx = Math.min(d.stages.length, activeMission.stageIndex + 1);
      const nextArenaIdx = d.currentArenaIndex + 1;
      const nextThreat = Math.min(
        MAX_DISTRICT_THREAT,
        Math.max(d.threatLevel, (stage?.combatThreat ?? d.threatLevel) + 1),
      );
      nextDistricts[dId] = {
        ...d,
        stages: nextStages,
        currentStageIndex: nextStageIdx,
        currentArenaIndex: nextArenaIdx,
        threatLevel: nextThreat,
        completed: districtBossCleared || nextStageIdx >= d.stages.length,
      };
    } else if (districtBossCleared && !d.completed) {
      nextDistricts[dId] = {
        ...d,
        threatLevel: Math.min(MAX_DISTRICT_THREAT, d.threatLevel + 1),
      };
    }
  }

  const nextAct1Stats = {
    arenasCompleted: run.act1Stats.arenasCompleted + 1,
    bossesDefeated: run.act1Stats.bossesDefeated + (districtBossCleared ? 1 : 0),
    secondaryChallengesCompleted:
      run.act1Stats.secondaryChallengesCompleted + (secondaryDone ? 1 : 0),
    gloryAwarded: 0,
    gloryClaimed: run.act1Stats.gloryClaimed,
  };
  nextAct1Stats.gloryAwarded = calculateGloryShardsFromStats(nextAct1Stats);

  const completedRun = nextClearedCount >= DISTRICT_ORDER.length;
  const rewardChoices: RunRewardOption[] = [];
  if (!completedRun) {
    const opt1 = pickRandomLootReward(
      run,
      [],
      districtBossCleared,
      activeMission.districtId,
      districtBossCleared,
    );
    const opt2 = pickRandomLootReward(
      run,
      [opt1.kind],
      districtBossCleared,
      activeMission.districtId,
      false,
    );
    const opt3: RunRewardOption = {
      id: `rw_gold_cache_${Date.now().toString(36)}`,
      kind: 'gold',
      title: districtBossCleared ? 'Tesouro do Chefe: 45 Ouro' : 'Baú de 27 Moedas de Ouro',
      subtitle: 'Ouro extra para o Ferreiro & Mercado do Acampamento.',
      goldAmount: districtBossCleared ? 45 : 27,
    };
    rewardChoices.push(opt1, opt2, opt3);
  }

  const participatedDraftIds = new Set(
    run.reserveSquad
      .filter((d) => blueUnits.some((u) => !u.isEscortNpc && (u.draftId === d.draftId || u.name === d.label)))
      .map((d) => d.draftId),
  );
  const mercResult = processTemporaryMercenariesPostCombat(
    updatedReserve,
    nextDeployedIds,
    nextInstances,
    participatedDraftIds,
  );
  const avgLvlForMarket = Math.max(
    1,
    Math.round(
      mercResult.reserveSquad.reduce((sum, h) => sum + (h.level ?? 1), 0) /
        Math.max(1, mercResult.reserveSquad.length),
    ),
  );

  const nextRun = syncSquadWithReserve({
    ...run,
    active: !completedRun,
    gold: Math.max(0, run.gold - goldSpentInBattle + totalGoldEarned),
    lastGoldEarned: totalGoldEarned,
    oridecon: (run.oridecon ?? 0) + orideconEarned,
    elunium: (run.elunium ?? 0) + eluniumEarned,
    lastOrideconEarned: orideconEarned,
    lastEluniumEarned: eluniumEarned,
    lastRefineResult: null,
    nextItemUid,
    itemInstances: mercResult.itemInstances,
    campActionAvailable: districtBossCleared ? true : run.campActionAvailable,
    lockedDistrictId: nextLockedDistrictId,
    clearedDistrictsCount: nextClearedCount,
    globalTier: nextGlobalTier,
    stageRestUnlocked: false,
    stageMarketUnlocked: false,
    activeEventId: null,
    activeEventResultText: null,
    reserveSquad: mercResult.reserveSquad,
    deployedIds: mercResult.deployedIds,
    districts: nextDistricts,
    marketOffers: districtBossCleared
      ? generateAct1MarketOffers(meta, Date.now() % 10000, activeMission.districtId, avgLvlForMarket)
      : run.marketOffers,
    lastXpGains: xpSummaries,
    rewardChoices,
    lastRescuedHero: rescuedHero,
    lastSecondaryCompleted: secondaryDone,
    lastSecondaryBonusGold: secondaryGold,
    lastMissionName: card.name,
    lastContractSummary:
      mercResult.expiredNotices.length > 0 ? mercResult.expiredNotices.join(' ') : run.lastContractSummary,
    awaitingReward: !completedRun,
    completedRun,
    failedRun: false,
    activeMission: undefined,
    act1Stats: nextAct1Stats,
  });

  saveRunState(nextRun);
  return nextRun;
}

function isApprenticeOrOriginalItem(
  inst: OwnedItemInstance,
  originalUids?: number[],
): boolean {
  if (inst.itemId.startsWith('apprentice_')) return true;
  if (originalUids && originalUids.includes(inst.uid)) return true;
  return false;
}

function stripHeroGearOnDeparture(
  hero: UnitCustomizationDraft,
  itemInstances: OwnedItemInstance[],
): { itemInstances: OwnedItemInstance[]; returnedCount: number } {
  const equippedUids = new Set<number>();
  const slots: EquipmentSlotKey[] = ['mainHand', 'offHand', 'armor', 'helmet', 'ring', 'amulet'];
  for (const s of slots) {
    const uid = getHeroUidForSlot(hero, s);
    if (typeof uid === 'number') equippedUids.add(uid);
  }
  for (const entry of hero.backpack ?? []) {
    if (entry.kind === 'item' && typeof entry.itemUid === 'number') {
      equippedUids.add(entry.itemUid);
    }
  }

  let returnedCount = 0;
  const removeUids = new Set<number>();
  for (const uid of equippedUids) {
    const inst = itemInstances.find((i) => i.uid === uid);
    if (!inst) continue;
    if (isApprenticeOrOriginalItem(inst, hero.mercenaryOriginalUids)) {
      removeUids.add(uid);
    } else {
      // Non-apprentice / non-original items stay in itemInstances unequipped -> returned to run stash!
      returnedCount += 1;
    }
  }

  return {
    itemInstances: itemInstances.filter((i) => !removeUids.has(i.uid)),
    returnedCount,
  };
}

function processTemporaryMercenariesPostCombat(
  reserveSquad: UnitCustomizationDraft[],
  deployedIds: string[],
  itemInstances: OwnedItemInstance[],
  participatedDraftIds: Set<string>,
): {
  reserveSquad: UnitCustomizationDraft[];
  deployedIds: string[];
  itemInstances: OwnedItemInstance[];
  expiredNotices: string[];
} {
  let nextInstances = [...itemInstances];
  let nextDeployed = [...deployedIds];
  const nextReserve: UnitCustomizationDraft[] = [];
  const expiredNotices: string[] = [];

  for (const hero of reserveSquad) {
    if (!hero.isTemporaryMercenary || !participatedDraftIds.has(hero.draftId)) {
      nextReserve.push(hero);
      continue;
    }
    const remaining = Math.max(0, (hero.mercenaryCombatsLeft ?? 1) - 1);
    if (remaining <= 0) {
      const stripped = stripHeroGearOnDeparture(hero, nextInstances);
      nextInstances = stripped.itemInstances;
      nextDeployed = nextDeployed.filter((id) => id !== hero.draftId);
      const returnNote =
        stripped.returnedCount > 0
          ? ` ${stripped.returnedCount} item(ns) não-original(is) retornaram ao baú.`
          : '';
      expiredNotices.push(
        `Contrato temporário de ${hero.label} encerrado.${returnNote}`,
      );
    } else {
      nextReserve.push({
        ...hero,
        mercenaryCombatsLeft: remaining,
      });
    }
  }

  // Ensure deployedIds never ends up empty if living heroes exist in camp
  if (nextDeployed.length === 0 && nextReserve.length > 0) {
    const candidate = nextReserve.find((h) => !h.exhausted) ?? nextReserve[0];
    if (candidate) nextDeployed.push(candidate.draftId);
  }

  return {
    reserveSquad: nextReserve,
    deployedIds: nextDeployed,
    itemInstances: nextInstances,
    expiredNotices,
  };
}

export function finalizeAct1CombatDefeat(run: RunState): RunState {
  const nextAct1Stats = {
    ...run.act1Stats,
    gloryAwarded: calculateGloryShardsFromStats(run.act1Stats),
  };
  const next: RunState = {
    ...run,
    active: false,
    failedRun: true,
    completedRun: false,
    awaitingReward: false,
    activeMission: undefined,
    act1Stats: nextAct1Stats,
  };
  saveRunState(next);
  return next;
}

export function selectRunReward(run: RunState, optionId: string): RunState {
  const opt = run.rewardChoices.find((r) => r.id === optionId);
  if (!opt) return run;

  let itemInstances = [...run.itemInstances];
  let nextItemUid = run.nextItemUid;
  let skillManuals = run.skillManuals ?? 0;
  let gold = run.gold;
  let oridecon = run.oridecon ?? 0;
  let elunium = run.elunium ?? 0;
  let forgeFragments = run.forgeFragments ?? 0;

  const pushInst = (slot: EquipmentSlotKey, itemId: string) => {
    const added = addItemInstance(itemInstances, nextItemUid, slot, itemId, {
      rarity: opt.rarity,
      rarePassive: opt.rarePassive,
      epicTrigger: opt.epicTrigger,
    });
    itemInstances = added.instances;
    nextItemUid = added.nextItemUid;
  };

  if (opt.kind === 'gold') {
    gold += opt.goldAmount ?? 27;
  } else if (opt.kind === 'weapon' && opt.mainHandId) {
    pushInst('mainHand', opt.mainHandId);
  } else if (opt.kind === 'offhand' && opt.offHandId) {
    pushInst('offHand', opt.offHandId);
  } else if (opt.kind === 'armor' && opt.armorId) {
    pushInst('armor', opt.armorId);
  } else if (opt.kind === 'helmet' && opt.helmetId) {
    pushInst('helmet', opt.helmetId);
  } else if (opt.kind === 'ring' && opt.ringId) {
    pushInst('ring', opt.ringId);
  } else if (opt.kind === 'amulet' && opt.amuletId) {
    pushInst('amulet', opt.amuletId);
  } else if (opt.kind === 'skill_manual') {
    skillManuals += 1;
  } else if (opt.kind === 'oridecon') {
    oridecon += opt.quantity ?? 2;
    forgeFragments += opt.quantity ?? 2;
  } else if (opt.kind === 'elunium') {
    elunium += opt.quantity ?? 2;
    forgeFragments += opt.quantity ?? 2;
  } else if (opt.kind === 'forge_fragment') {
    forgeFragments += opt.quantity ?? 2;
  }

  const next = syncSquadWithReserve({
    ...run,
    gold,
    lastGoldEarned: undefined,
    oridecon,
    elunium,
    forgeFragments,
    lastOrideconEarned: undefined,
    lastEluniumEarned: undefined,
    skillManuals,
    nextItemUid,
    itemInstances,
    rewardChoices: [],
    lastRescuedHero: null,
    lastSecondaryCompleted: undefined,
    lastSecondaryBonusGold: undefined,
    awaitingReward: false,
  });
  saveRunState(next);
  return next;
}

export function getDraftPassiveSummaryNames(draft: UnitCustomizationDraft): string[] {
  return getHeroPassiveSummaries(draft.profession, draft.skills).map(
    (p) => `${p.name} Nv ${p.level}`,
  );
}

// ============================================================================
// 4-ACT CAMPAIGN, CHECKPOINTS, SPIRITUAL CHEST, LEGACY, BACKPACKS & 7 CONTRACTS
// ============================================================================

export function buildActCheckpointSnapshot(
  run: RunState,
  actId: CampaignActId,
  label: string,
): ActCheckpointSnapshot {
  return {
    actId,
    savedAtLabel: label,
    gold: run.gold,
    potions: run.potions,
    antidotes: run.antidotes,
    greaterPotions: run.greaterPotions ?? 0,
    manaHerbs: run.manaHerbs ?? 0,
    elementalOils: run.elementalOils ?? 0,
    wardScrolls: run.wardScrolls ?? 0,
    skillManuals: run.skillManuals,
    forgeFragments: run.forgeFragments ?? 0,
    nextItemUid: run.nextItemUid,
    itemInstances: JSON.parse(JSON.stringify(run.itemInstances)) as OwnedItemInstance[],
    reserveSquad: JSON.parse(JSON.stringify(run.reserveSquad)) as UnitCustomizationDraft[],
    deployedIds: [...run.deployedIds],
    act1Route: run.act1Route ?? null,
    currentNodeIndex: run.currentNodeIndex ?? 1,
    campaignNodes: JSON.parse(JSON.stringify(run.campaignNodes ?? [])),
    sideContracts: JSON.parse(JSON.stringify(run.sideContracts ?? [])),
    resolvedRoadEventIds: [...(run.resolvedRoadEventIds ?? [])],
    loreClues: JSON.parse(JSON.stringify(run.loreClues ?? [])),
    miniActProgress: run.miniActProgress ? { ...run.miniActProgress } : null,
  };
}

/**
 * Starts the active march into Act 1 from Ponto 0 (Base de Prontera):
 * locks the Spiritual Chest until the Act 2 Checkpoint is reached and saves the Act 1 Checkpoint.
 */
export function startAct1MarchFromBase(run: RunState): RunState {
  const checkpoint = buildActCheckpointSnapshot(
    run,
    run.currentAct ?? 1,
    `Checkpoint · Início do Ato ${run.currentAct ?? 1}`,
  );
  const next = syncSquadWithReserve({
    ...run,
    inActActive: true,
    actCheckpoint: checkpoint,
    lastContractSummary: null,
  });
  saveRunState(next);
  return next;
}

/**
 * Defeat Hook #1 — "Coração de Ymir (Rebobinar Destino)":
 * Restores the saved Act Checkpoint snapshot so the player can retry the Act without losing their run.
 */
export function rewindRunToActCheckpoint(run: RunState): RunState {
  const cp = run.actCheckpoint;
  if (!cp) return run;

  const restoredSquad = (JSON.parse(JSON.stringify(cp.reserveSquad)) as UnitCustomizationDraft[]).map(
    (h) => ({
      ...h,
      exhausted: false,
    }),
  );

  const next = syncSquadWithReserve({
    ...run,
    active: true,
    failedRun: false,
    completedRun: false,
    awaitingReward: false,
    activeMission: undefined,
    activeCampaignTarget: undefined,
    gold: cp.gold,
    potions: cp.potions,
    antidotes: cp.antidotes,
    greaterPotions: cp.greaterPotions ?? 0,
    manaHerbs: cp.manaHerbs ?? 0,
    elementalOils: cp.elementalOils ?? 0,
    wardScrolls: cp.wardScrolls ?? 0,
    skillManuals: cp.skillManuals,
    forgeFragments: cp.forgeFragments,
    nextItemUid: cp.nextItemUid,
    itemInstances: JSON.parse(JSON.stringify(cp.itemInstances)) as OwnedItemInstance[],
    reserveSquad: restoredSquad,
    deployedIds: [...cp.deployedIds],
    act1Route: cp.act1Route,
    currentNodeIndex: cp.currentNodeIndex,
    campaignNodes: JSON.parse(JSON.stringify(cp.campaignNodes)),
    sideContracts: JSON.parse(JSON.stringify(cp.sideContracts)),
    resolvedRoadEventIds: [...(cp.resolvedRoadEventIds ?? [])],
    pendingRoadEventId: null,
    loreClues: JSON.parse(JSON.stringify(cp.loreClues ?? [])),
    miniActProgress: cp.miniActProgress ? { ...cp.miniActProgress } : null,
    sabotageBossHpPenaltyPct: 0,
    sabotageEscortReduction: 0,
    sabotageEscortBudgetHalved: false,
    workContract: null,
    inActActive: false, // Re-opens Ponto 0 so player can adjust gear/chest before marching again
    lastContractSummary: 'Coração de Ymir ativado: o destino rebobinou para o último Checkpoint do Ato!',
  });
  saveRunState(next);
  return next;
}

/**
 * Collects all party items (equipped on heroes + stored in hero backpacks + loose run inventory)
 * for archiving as "Herança da Geração Anterior" upon run abandon or defeat.
 */
export function collectPartyItemsForLegacy(run: RunState): OwnedItemInstance[] {
  const seen = new Set<number>();
  const collected: OwnedItemInstance[] = [];

  for (const inst of run.itemInstances) {
    if (!seen.has(inst.uid)) {
      seen.add(inst.uid);
      collected.push({ ...inst });
    }
  }
  return collected;
}

/**
 * Spiritual Chest & Legacy transfers — STRICTLY forbidden while inside an active Act (`run.inActActive === true`).
 */
export function withdrawSpiritualChestItemIntoRun(
  run: RunState,
  meta: MetaProgressState,
  chestUid: number,
  targetDraftId?: string,
): { run: RunState; meta: MetaProgressState } | null {
  if (run.inActActive) return null;
  const found = (meta.spiritualChest ?? []).find((i) => i.uid === chestUid);
  if (!found) return null;

  const added = addItemInstance(run.itemInstances, run.nextItemUid, found.slot, found.itemId, {
    refineLevel: found.refineLevel,
    imbuedElement: found.imbuedElement,
    rarity: found.rarity,
    rarePassive: found.rarePassive,
    epicTrigger: found.epicTrigger,
  });
  if (!added.created) return null;

  const nextReserve = run.reserveSquad.map((h) => {
    if (!targetDraftId || h.draftId !== targetDraftId) return h;
    const forAttr = getHeroBaseAttributesForRequirements(h).FOR;
    const bp = addItemInstanceToBackpack(h.backpack, added.created!.uid, forAttr, added.instances);
    return bp ? { ...h, backpack: bp } : h;
  });

  const nextMeta = removeItemFromSpiritualChest(meta, chestUid);
  const nextRun = syncSquadWithReserve({
    ...run,
    itemInstances: added.instances,
    nextItemUid: added.nextItemUid,
    reserveSquad: nextReserve,
  });
  saveRunState(nextRun);
  return { run: nextRun, meta: nextMeta };
}

export function depositRunItemToSpiritualChest(
  run: RunState,
  meta: MetaProgressState,
  itemUid: number,
): { run: RunState; meta: MetaProgressState } | null {
  if (run.inActActive) return null;
  const inst = run.itemInstances.find((i) => i.uid === itemUid);
  if (!inst) return null;
  const isEquipped = run.reserveSquad.some((h) => getHeroUidForSlot(h, inst.slot) === itemUid);
  if (isEquipped) return null;

  const nextMeta = storeItemInSpiritualChest(meta, inst);
  const nextReserve = run.reserveSquad.map((h) => ({
    ...h,
    backpack: removeItemInstanceFromBackpack(h.backpack, itemUid),
  }));
  const nextRun = syncSquadWithReserve({
    ...run,
    itemInstances: run.itemInstances.filter((i) => i.uid !== itemUid),
    reserveSquad: nextReserve,
  });
  saveRunState(nextRun);
  return { run: nextRun, meta: nextMeta };
}

/**
 * Retire Adventurers at any time (including after TPK): stores all player-selected items
 * from the current run directly into the persistent Spiritual Chest and clears the active run
 * so a brand new Run can begin immediately.
 */
export function retireAdventurersWithSpiritualChest(
  run: RunState,
  meta: MetaProgressState,
  selectedItemUids: number[],
): MetaProgressState {
  const selectedSet = new Set(selectedItemUids);
  let nextMeta = meta;
  for (const inst of run.itemInstances) {
    if (selectedSet.has(inst.uid)) {
      nextMeta = storeItemInSpiritualChest(nextMeta, inst);
    }
  }
  saveRunState(null);
  return nextMeta;
}

export function claimLegacyItemIntoRun(
  run: RunState,
  meta: MetaProgressState,
  legacyUid: number,
  targetDraftId?: string,
): { run: RunState; meta: MetaProgressState } | null {
  if (run.inActActive) return null;
  const found = (meta.pendingLegacyItems ?? []).find((i) => i.uid === legacyUid);
  if (!found) return null;

  const added = addItemInstance(run.itemInstances, run.nextItemUid, found.slot, found.itemId, {
    refineLevel: found.refineLevel,
    imbuedElement: found.imbuedElement,
    rarity: found.rarity,
    rarePassive: found.rarePassive,
    epicTrigger: found.epicTrigger,
  });
  if (!added.created) return null;

  const nextReserve = run.reserveSquad.map((h) => {
    if (!targetDraftId || h.draftId !== targetDraftId) return h;
    const forAttr = getHeroBaseAttributesForRequirements(h).FOR;
    const bp = addItemInstanceToBackpack(h.backpack, added.created!.uid, forAttr, added.instances);
    return bp ? { ...h, backpack: bp } : h;
  });

  const nextMeta = removePendingLegacyItem(meta, legacyUid);
  const nextRun = syncSquadWithReserve({
    ...run,
    itemInstances: added.instances,
    nextItemUid: added.nextItemUid,
    reserveSquad: nextReserve,
  });
  saveRunState(nextRun);
  return { run: nextRun, meta: nextMeta };
}

/**
 * Individual Hero Backpack Management (transfers ONLY outside combat).
 */
export function transferBackpackEntryBetweenHeroes(
  run: RunState,
  fromDraftId: string,
  toDraftId: string,
  entryId: string,
): RunState {
  if (fromDraftId === toDraftId) return run;
  const fromHero = run.reserveSquad.find((h) => h.draftId === fromDraftId);
  const toHero = run.reserveSquad.find((h) => h.draftId === toDraftId);
  if (!fromHero || !toHero) return run;
  if (run.workContract?.draftId === fromDraftId || run.workContract?.draftId === toDraftId) {
    return run;
  }

  const entry = (fromHero.backpack ?? []).find((e) => e.id === entryId);
  if (!entry) return run;

  const toFor = getHeroBaseAttributesForRequirements(toHero).FOR;
  let nextFromBp = [...(fromHero.backpack ?? [])];
  let nextToBp: typeof nextFromBp | null = null;

  if (entry.kind === 'consumable' && entry.consumableId) {
    nextToBp = addConsumableToBackpack(
      toHero.backpack,
      entry.consumableId,
      1,
      toFor,
      run.itemInstances,
      false,
    );
    if (!nextToBp) return run;
    nextFromBp = consumeFromHeroBackpack(fromHero.backpack, entry.consumableId).backpack;
  } else if (entry.kind === 'item' && entry.itemUid !== undefined) {
    nextToBp = addItemInstanceToBackpack(
      toHero.backpack,
      entry.itemUid,
      toFor,
      run.itemInstances,
      false,
    );
    if (!nextToBp) return run;
    nextFromBp = removeItemInstanceFromBackpack(fromHero.backpack, entry.itemUid);
  } else {
    return run;
  }

  const nextReserve = run.reserveSquad.map((h) => {
    if (h.draftId === fromDraftId) return { ...h, backpack: nextFromBp };
    if (h.draftId === toDraftId) return { ...h, backpack: nextToBp! };
    return h;
  });

  const next = syncSquadWithReserve({
    ...run,
    reserveSquad: nextReserve,
  });
  saveRunState(next);
  return next;
}

export function storeItemInHeroBackpack(
  run: RunState,
  draftId: string,
  itemUid: number,
): RunState {
  const hero = run.reserveSquad.find((h) => h.draftId === draftId);
  if (!hero) return run;
  const inst = run.itemInstances.find((i) => i.uid === itemUid);
  if (!inst) return run;
  const isEquipped = run.reserveSquad.some((h) => getHeroUidForSlot(h, inst.slot) === itemUid);
  if (isEquipped) return run;

  const forAttr = getHeroBaseAttributesForRequirements(hero).FOR;
  const nextBp = addItemInstanceToBackpack(hero.backpack, itemUid, forAttr, run.itemInstances);
  if (!nextBp) return run;

  const nextReserve = run.reserveSquad.map((h) =>
    h.draftId === draftId
      ? { ...h, backpack: nextBp }
      : { ...h, backpack: removeItemInstanceFromBackpack(h.backpack, itemUid) },
  );
  const next = syncSquadWithReserve({
    ...run,
    reserveSquad: nextReserve,
  });
  saveRunState(next);
  return next;
}

export function useConsumableFromBackpackOutsideCombat(
  run: RunState,
  draftId: string,
  consumableId: 'potion' | 'greater_potion' | 'mana_herb',
  meta: MetaProgressState,
): RunState {
  const hero = run.reserveSquad.find((h) => h.draftId === draftId);
  if (!hero) return run;

  const sanctuary = getRelicSanctuaryBonuses(meta);
  const derived = computeDerivedUnitStats(
    resolveProfessionId(hero.profession),
    hero.race,
    hero.loadout,
    hero.humanBonusAttrs,
    hero.baseAttributesOverride,
    sanctuary,
    hero.skills,
    hero.allocatedAttributes,
  );
  const curHp = hero.startingHp ?? derived.maxHp;
  const curPm = hero.startingPm ?? derived.maxPm;

  if (consumableId === 'mana_herb') {
    if (curPm >= derived.maxPm) return run;
  } else {
    if (!hero.exhausted && curHp >= derived.maxHp) return run;
  }

  const getCountFor = (h: UnitCustomizationDraft) => {
    const usage = getHeroBackpackUsage(h.backpack, run.itemInstances, 0);
    if (consumableId === 'greater_potion') return usage.greaterPotionCount;
    if (consumableId === 'mana_herb') return usage.manaHerbCount;
    return usage.potionCount;
  };

  let donorId: string | null = null;
  if (getCountFor(hero) > 0) {
    donorId = hero.draftId;
  } else {
    const other = run.reserveSquad.find(
      (h) => h.draftId !== run.workContract?.draftId && getCountFor(h) > 0,
    );
    if (other) donorId = other.draftId;
  }

  const globalPool =
    consumableId === 'greater_potion'
      ? (run.greaterPotions ?? 0)
      : consumableId === 'mana_herb'
        ? (run.manaHerbs ?? 0)
        : run.potions;
  if (!donorId && globalPool <= 0) return run;

  const healedHp =
    consumableId === 'greater_potion'
      ? Math.min(derived.maxHp, curHp + 72)
      : consumableId === 'potion'
        ? Math.min(derived.maxHp, curHp + 36)
        : curHp;
  const restoredPm =
    consumableId === 'mana_herb' ? Math.min(derived.maxPm, curPm + 8) : curPm;

  const nextReserve = run.reserveSquad.map((h) => {
    let nextBp = h.backpack ?? [];
    if (donorId && h.draftId === donorId) {
      nextBp = consumeFromHeroBackpack(h.backpack, consumableId).backpack;
    }
    if (h.draftId === draftId) {
      return {
        ...h,
        backpack: nextBp,
        exhausted: consumableId === 'mana_herb' ? h.exhausted : false,
        startingHp: healedHp >= derived.maxHp ? undefined : healedHp,
        startingPm: restoredPm >= derived.maxPm ? undefined : restoredPm,
      };
    }
    return donorId && h.draftId === donorId ? { ...h, backpack: nextBp } : h;
  });

  const next = syncSquadWithReserve({
    ...run,
    potions: consumableId === 'potion' ? Math.max(0, run.potions - 1) : run.potions,
    greaterPotions:
      consumableId === 'greater_potion'
        ? Math.max(0, (run.greaterPotions ?? 0) - 1)
        : (run.greaterPotions ?? 0),
    manaHerbs:
      consumableId === 'mana_herb'
        ? Math.max(0, (run.manaHerbs ?? 0) - 1)
        : (run.manaHerbs ?? 0),
    reserveSquad: nextReserve,
  });
  saveRunState(next);
  return next;
}

export function usePotionFromBackpackOutsideCombat(
  run: RunState,
  draftId: string,
  meta: MetaProgressState,
): RunState {
  return useConsumableFromBackpackOutsideCombat(run, draftId, 'potion', meta);
}

/**
 * Random Route Bifurcation for Act 0 (Campos & Bosque vs Esgotos) or Act 1 (Caverna vs Campos de Payon).
 */
export function resolveAct1Node2Bifurcation(
  run: RunState,
  meta: MetaProgressState,
): RunState {
  const activeAct: CampaignActId = run.currentAct ?? 0;
  const nodes = run.campaignNodes ?? buildCampaignNodesForAct(activeAct, run.seed, run.act1Route ?? null);
  const bifNode = nodes.find((n) => n.kind === 'bifurcation' && !n.completed);
  if (!bifNode) return run;

  const chosenRoute: Act1RouteBranch =
    activeAct === 0
      ? Math.random() < 0.5
        ? 'prontera_woods'
        : 'prontera_sewers'
      : Math.random() < 0.5
        ? 'payon_cave'
        : 'payon_fields';

  const freshNodes = buildCampaignNodesForAct(activeAct, run.seed, chosenRoute).map((n) => {
    const prev = nodes.find((p) => p.id === n.id);
    if (n.index <= bifNode.index) {
      return { ...n, completed: true };
    }
    return prev ? { ...n, completed: prev.completed, recruited: prev.recruited } : n;
  });

  const freshContracts = buildSideContractsForAct(activeAct, run.seed, chosenRoute).map((c) => {
    const prev = (run.sideContracts ?? []).find((p) => p.id === c.id);
    return prev
      ? { ...c, completed: prev.completed, failed: prev.failed, chosenDualOption: prev.chosenDualOption }
      : c;
  });

  const routeLabel = getRouteDisplayLabel(activeAct, chosenRoute);
  const marketBiome =
    chosenRoute === 'prontera_sewers' || chosenRoute === 'payon_cave'
      ? 'cavern_depths'
      : 'wind_forest';

  const next = syncSquadWithReserve({
    ...run,
    inActActive: true,
    act1Route: chosenRoute,
    currentNodeIndex: Math.max(bifNode.index + 1, run.currentNodeIndex ?? bifNode.index + 1),
    campaignNodes: freshNodes,
    sideContracts: freshContracts,
    marketOffers: generateAct1MarketOffers(meta, (run.seed + 202) % 10000, marketBiome),
    lastContractSummary: `Bifurcação sorteada: ${routeLabel}!`,
  });
  saveRunState(next);
  return next;
}

/**
 * Transitions the campaign from completed Act 0 (Prontera) into Act 1 (Payon).
 */
export function advanceToAct1Payon(
  run: RunState,
  meta: MetaProgressState,
): RunState {
  if (!run.act1CheckpointUnlocked) return run;
  const act1Seed = (run.seed + 101) % 99999;
  const nodes = buildCampaignNodesForAct(1, act1Seed, null);
  const contracts = buildSideContractsForAct(1, act1Seed, null);
  const avgLvl = Math.max(
    1,
    Math.round(
      run.reserveSquad.reduce((s, h) => s + (h.level ?? 1), 0) /
        Math.max(1, run.reserveSquad.length),
    ),
  );

  const transitioned = syncSquadWithReserve({
    ...run,
    currentAct: 1,
    inActActive: false, // Re-opens Ponto 0 (Posto de Payon) before marching into Payon
    currentNodeIndex: 1,
    act1Route: null,
    campaignNodes: nodes,
    sideContracts: contracts,
    sabotageBossHpPenaltyPct: 0,
    sabotageEscortReduction: 0,
    sabotageEscortBudgetHalved: false,
    actXpEarnedTotal: 0,
    marketOffers: generateAct1MarketOffers(meta, (act1Seed + 33) % 10000, 'wind_forest', avgLvl),
    lastContractSummary:
      'Ato 1: Payon iniciado! Prepare sua equipe no Posto de Payon e parta para os Arredores de Payon.',
  });

  const withCheckpoint: RunState = {
    ...transitioned,
    actCheckpoint: buildActCheckpointSnapshot(
      transitioned,
      1,
      'Checkpoint Inicial · Posto de Payon (Ato 1)',
    ),
  };
  saveRunState(withCheckpoint);
  return withCheckpoint;
}

/**
 * Act 1 Node 4 — Posto Avançado (Recruit 4th/5th hero up to 6 max roster, Blacksmith +2, Market, Contracts 2)
 */
export function rollOutpostRecruitCandidates(
  run: RunState,
  meta: MetaProgressState,
): UnitCustomizationDraft[] {
  const usedNames = run.reserveSquad.map((h) => h.label);
  const avgLvl = Math.max(
    1,
    Math.min(
      5,
      Math.round(
        run.reserveSquad.reduce((s, h) => s + (h.level ?? 1), 0) /
          Math.max(1, run.reserveSquad.length),
      ),
    ),
  );
  const c1 = rollRandomAct1Hero(meta, usedNames, false);
  const c2 = rollRandomAct1Hero(meta, [...usedNames, c1.label], false);
  return [c1, c2].map((c) => ({
    ...c,
    level: avgLvl,
    xp: HERO_XP_THRESHOLDS[avgLvl] ?? 0,
    skillPoints: getTotalSkillPointsForLevel(avgLvl),
  }));
}

export function recruitOutpostHeroInRun(
  run: RunState,
  candidate: UnitCustomizationDraft,
  cost = 55,
): RunState {
  const node4 = (run.campaignNodes ?? []).find((n) => n.index === 4);
  if (node4?.recruited) return run;
  if (run.gold < cost) return run;
  if (run.reserveSquad.length >= 6) return run;

  let itemInstances = [...run.itemInstances];
  let nextItemUid = run.nextItemUid;
  const pushInst = (slot: EquipmentSlotKey, itemId: string) => {
    const added = addItemInstance(itemInstances, nextItemUid, slot, itemId);
    itemInstances = added.instances;
    nextItemUid = added.nextItemUid;
    return added.created;
  };

  const mhInst =
    candidate.loadout.mainHand !== 'unarmed_fists'
      ? pushInst('mainHand', candidate.loadout.mainHand)
      : null;
  const ohInst =
    candidate.loadout.offHand !== 'none' ? pushInst('offHand', candidate.loadout.offHand) : null;
  const arInst = pushInst('armor', candidate.loadout.armor);

  const recruited: UnitCustomizationDraft = {
    ...candidate,
    backpack: [],
    loadout: {
      ...candidate.loadout,
      mainHandUid: mhInst?.uid,
      offHandUid: ohInst?.uid,
      armorUid: arInst?.uid,
    },
  };

  const nextDeployed =
    run.deployedIds.length < 6 ? [...run.deployedIds, recruited.draftId] : [...run.deployedIds];
  const activeOutpost = (run.campaignNodes ?? []).find(
    (n) => n.kind === 'outpost' && !n.completed,
  );
  const nextNodes = (run.campaignNodes ?? []).map((n) =>
    activeOutpost && n.id === activeOutpost.id ? { ...n, recruited: true } : n,
  );

  const next = syncSquadWithReserve({
    ...run,
    gold: run.gold - cost,
    itemInstances,
    nextItemUid,
    reserveSquad: [...run.reserveSquad, recruited],
    deployedIds: nextDeployed,
    campaignNodes: nextNodes,
    lastContractSummary: `${recruited.label} juntou-se à companhia no Posto Avançado!`,
  });
  saveRunState(next);
  return next;
}

export function completeAct1Node4Outpost(run: RunState, meta: MetaProgressState): RunState {
  const activeAct: CampaignActId = run.currentAct ?? 0;
  const nodes = run.campaignNodes ?? [];
  const activeOutpost = nodes.find((n) => n.kind === 'outpost' && !n.completed);
  if (!activeOutpost) return run;

  // Short rest recovery (+40% HP / +60% PM) on leaving Outpost / Camp
  const sanctuary = getRelicSanctuaryBonuses(meta);
  const restedReserve = run.reserveSquad.map((hero) => {
    const derived = computeDerivedUnitStats(
      resolveProfessionId(hero.profession),
      hero.race,
      hero.loadout,
      hero.humanBonusAttrs,
      hero.baseAttributesOverride,
      sanctuary,
      hero.skills,
      hero.allocatedAttributes,
    );
    const curHp = hero.startingHp ?? derived.maxHp;
    const curPm = hero.startingPm ?? derived.maxPm;
    const nextHp = Math.min(derived.maxHp, curHp + Math.ceil(derived.maxHp * 0.4));
    const nextPm = Math.min(derived.maxPm, curPm + Math.ceil(derived.maxPm * 0.6));
    return {
      ...hero,
      exhausted: false,
      startingHp: nextHp >= derived.maxHp ? undefined : nextHp,
      startingPm: nextPm >= derived.maxPm ? undefined : nextPm,
    };
  });

  const avgLvlOutpost = Math.max(
    1,
    Math.round(
      restedReserve.reduce((s, h) => s + (h.level ?? 1), 0) / Math.max(1, restedReserve.length),
    ),
  );

  // In Act 1 (Payon), leaving the Acampamento de Aventureiros rolls the random 50/50 route bifurcation!
  let nextRoute: Act1RouteBranch | null = run.act1Route ?? null;
  let nextNodes: CampaignNodeState[];
  let nextContracts = run.sideContracts ?? [];
  let summaryMsg =
    'Posto Avançado concluído: grupo descansou (+40% PV / +60% PM) e liberou novos Contratos!';

  if (activeAct === 1 && activeOutpost.id === 'act1_payon_camp' && !nextRoute) {
    nextRoute = Math.random() < 0.5 ? 'payon_cave' : 'payon_fields';
    const act1Seed = (run.seed + 101) % 99999;
    nextNodes = buildCampaignNodesForAct(1, act1Seed, nextRoute).map((n) => {
      const prev = nodes.find((p) => p.id === n.id);
      if (n.index <= activeOutpost.index) {
        return { ...n, completed: true, recruited: prev?.recruited ?? n.recruited };
      }
      return prev ? { ...n, completed: prev.completed, recruited: prev.recruited } : n;
    });
    nextContracts = buildSideContractsForAct(1, act1Seed, nextRoute).map((c) => {
      const prev = (run.sideContracts ?? []).find((p) => p.id === c.id);
      return prev ? { ...c, completed: prev.completed, failed: prev.failed } : c;
    });
    summaryMsg = `Acampamento concluído (+40% PV / +60% PM)! Bifurcação sorteada: ${getRouteDisplayLabel(1, nextRoute)}!`;
  } else {
    nextNodes = nodes.map((n) =>
      n.id === activeOutpost.id ? { ...n, completed: true } : n,
    );
  }

  const next = syncSquadWithReserve({
    ...run,
    act1Route: nextRoute,
    currentNodeIndex: Math.max(activeOutpost.index + 1, run.currentNodeIndex ?? activeOutpost.index + 1),
    campaignNodes: nextNodes,
    sideContracts: nextContracts,
    reserveSquad: restedReserve,
    marketOffers: generateAct1MarketOffers(
      meta,
      (run.seed + 404) % 10000,
      nextRoute === 'prontera_sewers' || nextRoute === 'payon_cave'
        ? 'cavern_depths'
        : 'wind_forest',
      avgLvlOutpost,
    ),
    lastContractSummary: summaryMsg,
  });
  saveRunState(next);
  return next;
}

/**
 * Side Contract #5 — Contrato de Trabalho (dispatch 1 reserve hero for the rest of the Act).
 */
export function dispatchHeroOnWorkContract(run: RunState, draftId: string): RunState {
  if (run.workContract) return run;
  const dualOrWork = (run.sideContracts ?? []).find(
    (c) => (c.dualChoiceMode === 'work_or_defense' || c.kind === 'work') && !c.completed,
  );
  if (!dualOrWork) return run;

  const hero = run.reserveSquad.find((h) => h.draftId === draftId);
  if (!hero || hero.isTemporaryMercenary) return run;
  // Must keep at least 1 other active hero available for combat
  const remainingActive = run.reserveSquad.filter((h) => h.draftId !== draftId && !h.exhausted);
  if (remainingActive.length === 0) return run;

  const forAttr = getHeroBaseAttributesForRequirements(hero).FOR;
  const level = Math.max(1, hero.level ?? 1);
  const expectedGold = 65 + level * 16 + forAttr * 8;
  const expectedForgeFragments = Math.max(2, Math.floor((level + forAttr) / 2));

  const nextDeployed = run.deployedIds.filter((id) => id !== draftId);
  if (nextDeployed.length === 0 && remainingActive.length > 0) {
    nextDeployed.push(remainingActive[0].draftId);
  }

  const nextContracts = (run.sideContracts ?? []).map((c) =>
    c.id === dualOrWork.id
      ? { ...c, completed: true, chosenDualOption: 'work' as const }
      : c,
  );

  const next = syncSquadWithReserve({
    ...run,
    deployedIds: nextDeployed,
    sideContracts: nextContracts,
    workContract: {
      draftId: hero.draftId,
      heroLabel: hero.label,
      actId: run.currentAct ?? 1,
      expectedGold,
      expectedForgeFragments,
      combatsRemaining: 2,
      totalCombats: 2,
      accumulatedXp: 0,
    },
    lastContractSummary: `${hero.label} partiu na Opção A (Contrato de Trabalho)! Retornará após 2 combates com +${expectedGold} Ouro, +${expectedForgeFragments} Fragmentos e 80% do XP obtido pela equipe. (Opção B bloqueada neste Ato.)`,
  });
  saveRunState(next);
  return next;
}

function buildInitialContractRuntime(
  contract: SideContractState,
  mapSize: number,
  _isSewers: boolean,
): CombatContractRuntime {
  const safeZoneTiles: GridCoord[] = [
    { x: 0, z: Math.floor(mapSize / 2) - 1 },
    { x: 0, z: Math.floor(mapSize / 2) },
    { x: 0, z: Math.floor(mapSize / 2) + 1 },
    { x: 1, z: Math.floor(mapSize / 2) },
  ];

  // Contrato 0.1 — Extração (Ato 0 Prontera)
  if (contract.kind === 'extraction') {
    const enemyNearX = Math.max(4, Math.floor(mapSize * 0.66));
    const enemyMidX = Math.max(5, Math.floor(mapSize * 0.78));
    const enemyFarX = Math.max(5, mapSize - 2);
    const zTop = Math.min(mapSize - 2, 2);
    const zMidTop = Math.max(1, Math.floor(mapSize * 0.4));
    const zMidBot = Math.min(mapSize - 2, Math.floor(mapSize * 0.62));
    const zBot = Math.max(2, mapSize - 3);
    return {
      contractId: contract.id,
      kind: 'extraction',
      title: contract.title,
      objectiveText:
        'Colete até 4 pacotes de minério bruto no lado inimigo do mapa (2 slots na mochila; Diminuir Agilidade: -1 AGI e -1 ESQ enquanto carrega) e recue na Zona Segura. Os monstros são agressivos e perseguem o grupo; 1 reforço leve surge a cada 2 rodadas após o 1º pacote.',
      safeZoneTiles,
      cargoNodes: [
        { id: 'cargo_1', label: 'Minério Bruto I', x: enemyNearX, z: zTop, pos: { x: enemyNearX, z: zTop }, collected: false, extracted: false },
        { id: 'cargo_2', label: 'Minério Bruto II', x: enemyMidX, z: zMidTop, pos: { x: enemyMidX, z: zMidTop }, collected: false, extracted: false },
        { id: 'cargo_3', label: 'Minério Bruto III', x: enemyNearX, z: zBot, pos: { x: enemyNearX, z: zBot }, collected: false, extracted: false },
        { id: 'cargo_4', label: 'Minério Bruto IV', x: enemyFarX, z: zMidBot, pos: { x: enemyFarX, z: zMidBot }, collected: false, extracted: false },
      ],
      cargoExtracted: 0,
      cargoTotal: 4,
      cargoTarget: 4,
      canRetreat: true,
      reinforcementWave: 0,
      reinforcementTriggerMode: 'after_first_cargo',
      reinforcementInterval: 2,
      nextReinforcementRound: undefined,
      reinforcementBudgetMin: 1,
      reinforcementBudgetMax: 2,
      reinforcementMaxPerWave: 1,
      reinforcementsSpawned: 0,
      reinforcementPool: [
        { family: 'campos_prontera', subclass: 'poring', label: 'Poring Reforço', budget: 1, maxPerWave: 1 },
        { family: 'campos_prontera', subclass: 'lunatico', label: 'Lunático Reforço', budget: 1, maxPerWave: 1 },
        { family: 'campos_prontera', subclass: 'fabre', label: 'Fabre Reforço', budget: 1, maxPerWave: 1 },
        { family: 'floresta_pantano', subclass: 'zangao', label: 'Zangão Reforço', budget: 1, maxPerWave: 1 },
        { family: 'floresta_pantano', subclass: 'sapo_rodda', label: 'Sapo de Rodda', budget: 2, maxPerWave: 1 },
        { family: 'esgotos_catacumbas', subclass: 'poeira', label: 'Poeira Reforço', budget: 2, maxPerWave: 1 },
        { family: 'esgotos_catacumbas', subclass: 'besouro_ladrao', label: 'Besouro-Ladrão', budget: 2, maxPerWave: 1 },
      ],
    };
  }

  // Contrato 0.2 — Sabotagem (Ato 0 Prontera: 3 Ovos/Pupas reais em até 7 rodadas)
  if (contract.kind === 'sabotage') {
    return {
      contractId: contract.id,
      kind: 'sabotage',
      title: contract.title,
      objectiveText:
        'Destrua os 3 Alvos de Sabotagem (Ovos de Besouro-Ladrão ou Pupas) em até 7 rodadas! Sucesso reduz Escolta do MVP pela metade (4→2) e -15% de PV máximo.',
      safeZoneTiles,
      maxRounds: 7,
      sabotageUnitMode: true,
      sabotageTotalUnits: 3,
      sabotageTargets: [],
      canRetreat: true,
      reinforcementWave: 0,
      reinforcementTriggerMode: 'scheduled_rounds',
      reinforcementScheduledRounds: [2, 4],
      reinforcementBudgetMin: 3,
      reinforcementBudgetMax: 4,
      reinforcementsSpawned: 0,
      reinforcementPool: [
        { family: 'floresta_pantano', subclass: 'zangao', label: 'Zangão da Guarda', budget: 1, maxPerWave: 2 },
        { family: 'esgotos_catacumbas', subclass: 'poeira', label: 'Poeira da Guarda', budget: 2, maxPerWave: 2 },
        { family: 'floresta_pantano', subclass: 'yoyo', label: 'Yoyo da Guarda', budget: 3, maxPerWave: 1 },
        { family: 'campos_prontera', subclass: 'rocker', label: 'Rocker da Guarda', budget: 3, maxPerWave: 1 },
        { family: 'esgotos_catacumbas', subclass: 'sapo_thara', label: 'Sapo de Thara', budget: 3, maxPerWave: 1 },
        { family: 'floresta_pantano', subclass: 'louva_a_deus', label: 'Louva-a-Deus', budget: 4, maxPerWave: 1 },
        { family: 'floresta_pantano', subclass: 'selvagem', label: 'Selvagem', budget: 4, maxPerWave: 1 },
        { family: 'floresta_pantano', subclass: 'argos', label: 'Argos', budget: 4, maxPerWave: 1 },
      ],
    };
  }

  // Contrato 1.1 Opção B — Resistência "Última Barricada" (Ato 1 Payon: 5 rodadas, ondas R2 & R4 Budget 5–6)
  if (contract.kind === 'defense') {
    return {
      contractId: contract.id,
      kind: 'defense',
      title: contract.title,
      objectiveText:
        'Defenda ao menos 1 das 3 Caixas de Suprimentos atrás da barricada de madeira por 5 rodadas! Ondas de Budget 5–6 atacam nas Rodadas 2 e 4.',
      safeZoneTiles: [],
      surviveRounds: 5,
      defenseCrates: [
        {
          id: 'crate_1',
          label: 'Caixa de Suprimentos I',
          name: 'Caixa de Suprimentos I',
          x: 2,
          z: Math.max(1, Math.floor(mapSize / 2) - 1),
          pos: { x: 2, z: Math.max(1, Math.floor(mapSize / 2) - 1) },
          hp: 45,
          maxHp: 45,
          destroyed: false,
        },
        {
          id: 'crate_2',
          label: 'Caixa de Suprimentos II',
          name: 'Caixa de Suprimentos II',
          x: 2,
          z: Math.floor(mapSize / 2),
          pos: { x: 2, z: Math.floor(mapSize / 2) },
          hp: 45,
          maxHp: 45,
          destroyed: false,
        },
        {
          id: 'crate_3',
          label: 'Caixa de Suprimentos III',
          name: 'Caixa de Suprimentos III',
          x: 2,
          z: Math.min(mapSize - 2, Math.floor(mapSize / 2) + 1),
          pos: { x: 2, z: Math.min(mapSize - 2, Math.floor(mapSize / 2) + 1) },
          hp: 45,
          maxHp: 45,
          destroyed: false,
        },
      ],
      canRetreat: false,
      reinforcementWave: 0,
      reinforcementTriggerMode: 'scheduled_rounds',
      reinforcementScheduledRounds: [2, 4],
      reinforcementBudgetMin: 5,
      reinforcementBudgetMax: 6,
      reinforcementsSpawned: 0,
      reinforcementPool: [
        { family: 'floresta_pantano', subclass: 'esporo', label: 'Onda Esporo', budget: 1, maxPerWave: 2 },
        { family: 'floresta_pantano', subclass: 'salgueiro', label: 'Onda Salgueiro', budget: 2, maxPerWave: 2 },
        { family: 'floresta_pantano', subclass: 'rabo_de_verme', label: 'Onda Rabo de Verme', budget: 2, maxPerWave: 2 },
        { family: 'esgotos_catacumbas', subclass: 'familiar', label: 'Onda Familiar', budget: 2, maxPerWave: 2 },
        { family: 'esgotos_catacumbas', subclass: 'zumbi', label: 'Onda Zumbi', budget: 2, maxPerWave: 2 },
        { family: 'esgotos_catacumbas', subclass: 'esqueleto_bestiario', label: 'Onda Esqueleto', budget: 2, maxPerWave: 2 },
        { family: 'floresta_pantano', subclass: 'lobo_bestiario', label: 'Onda Lobo', budget: 2, maxPerWave: 2 },
        { family: 'floresta_pantano', subclass: 'jiboia', label: 'Onda Jiboia', budget: 3, maxPerWave: 1 },
        { family: 'floresta_pantano', subclass: 'poporing', label: 'Onda Poporing', budget: 3, maxPerWave: 1 },
        { family: 'esgotos_catacumbas', subclass: 'drainliar', label: 'Onda Drainliar', budget: 3, maxPerWave: 1 },
        { family: 'esgotos_catacumbas', subclass: 'eggyra', label: 'Onda Eggyra', budget: 3, maxPerWave: 1 },
        { family: 'campos_prontera', subclass: 'creamy', label: 'Onda Creamy', budget: 3, maxPerWave: 1 },
      ],
    };
  }

  // Contrato 1.2 — Resgate (Ato 1 Payon: 1 PA adjacente, 3 caselas/turno, fim da fila, ondas Budget 4–5 pós-alarme)
  if (contract.kind === 'rescue') {
    return {
      contractId: contract.id,
      kind: 'rescue',
      title: contract.title,
      objectiveText:
        'Aproxime-se do Batedor e gaste 1 PA adjacente para libertá-lo (3 caselas/turno, fim da fila; afetado por Aumentar Agilidade). 100% PV = Épico · >50% PV = Raro.',
      safeZoneTiles,
      escortTotal: 1,
      escortTotalNpcs: 1,
      escortEscaped: 0,
      escortEscapedCount: 0,
      escortDied: 0,
      escortDeadCount: 0,
      rescueAlarmTriggered: false,
      canRetreat: true,
      reinforcementWave: 0,
      reinforcementTriggerMode: 'after_alarm',
      reinforcementInterval: 2,
      nextReinforcementRound: undefined,
      reinforcementBudgetMin: 4,
      reinforcementBudgetMax: 5,
      reinforcementsSpawned: 0,
      reinforcementPool: [
        { family: 'esgotos_catacumbas', subclass: 'familiar', label: 'Patrulha Familiar', budget: 2, maxPerWave: 2 },
        { family: 'esgotos_catacumbas', subclass: 'zumbi', label: 'Patrulha Zumbi', budget: 2, maxPerWave: 2 },
        { family: 'esgotos_catacumbas', subclass: 'esqueleto_bestiario', label: 'Patrulha Esqueleto', budget: 2, maxPerWave: 2 },
        { family: 'floresta_pantano', subclass: 'lobo_bestiario', label: 'Patrulha Lobo', budget: 2, maxPerWave: 2 },
        { family: 'floresta_pantano', subclass: 'poporing', label: 'Patrulha Poporing', budget: 3, maxPerWave: 1 },
        { family: 'esgotos_catacumbas', subclass: 'drainliar', label: 'Patrulha Drainliar', budget: 3, maxPerWave: 1 },
        { family: 'esgotos_catacumbas', subclass: 'eggyra', label: 'Patrulha Eggyra', budget: 3, maxPerWave: 1 },
        { family: 'campos_prontera', subclass: 'creamy', label: 'Patrulha Creamy', budget: 3, maxPerWave: 1 },
        { family: 'floresta_pantano', subclass: 'esporo_venenoso', label: 'Esporo Venenoso', budget: 4, maxPerWave: 1 },
        { family: 'esgotos_catacumbas', subclass: 'esqueleto_soldado', label: 'Esqueleto Soldado', budget: 4, maxPerWave: 1 },
        { family: 'esgotos_catacumbas', subclass: 'munak', label: 'Munak de Alerta', budget: 4, maxPerWave: 1 },
        { family: 'esgotos_catacumbas', subclass: 'bongun', label: 'Bongun de Alerta', budget: 4, maxPerWave: 1 },
      ],
    };
  }

  // Contrato 1.3 — Extermínio "Prova de Campeão" (1–3 heróis, arena fechada)
  return {
    contractId: contract.id,
    kind: 'arena',
    title: contract.title,
    objectiveText:
      'Prova de Campeão (1–3 Heróis): Derrote o Elite de Payon e sua escolta na arena fechada para ganhar Peça de Conjunto de Sinergia garantida e salto de XP!',
    safeZoneTiles: [],
    canRetreat: false,
  };
}

function buildRedDraftsFromSpecs(
  specs: ArenaMissionCard['enemies'],
  hpScaleMult = 1.0,
): UnitCustomizationDraft[] {
  return specs.map((spec) => {
    const d = createDefaultUnitDraft('red', spec.family, spec.label, false);
    d.monsterSubclass = spec.subclass;
    d.hpScale = Number(Math.max(0.28, hpScaleMult * (spec.hpScale ?? 1)).toFixed(2));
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
}

/**
 * Prepares a campaign node combat, secretly rolling Act 1's route when starting Node 2
 * so the player only discovers the rolled route (Esgotos vs Campos/Bosque) once combat begins.
 */
export function prepareCampaignNodeCombatRun(
  run: RunState,
  meta: MetaProgressState,
  nodeId: string,
): {
  run: RunState;
  ctx: NonNullable<ReturnType<typeof buildCampaignNodeCombatContext>>;
} | null {
  let workingRun = syncSquadWithReserve(run);

  if (nodeId === 'node_2_bifurcation' && !workingRun.act1Route) {
    const chosenRoute: Act1RouteBranch =
      Math.random() < 0.5 ? 'prontera_woods' : 'prontera_sewers';
    const prevNodes =
      workingRun.campaignNodes ?? buildAct1CampaignNodes(workingRun.seed, null);
    const freshNodes = buildAct1CampaignNodes(workingRun.seed, chosenRoute).map((n) => {
      const prev = prevNodes.find((p) => p.index === n.index);
      if (n.index === 2) {
        return { ...n, completed: false };
      }
      return prev ? { ...n, completed: prev.completed, recruited: prev.recruited } : n;
    });
    const freshContracts = buildAct1SideContracts(chosenRoute).map((c) => {
      const prev = (workingRun.sideContracts ?? []).find((p) => p.id === c.id);
      return prev ? { ...c, completed: prev.completed, failed: prev.failed } : c;
    });
    const avgLvl = Math.max(
      1,
      Math.round(
        workingRun.reserveSquad.reduce((s, h) => s + (h.level ?? 1), 0) /
          Math.max(1, workingRun.reserveSquad.length),
      ),
    );
    workingRun = syncSquadWithReserve({
      ...workingRun,
      inActActive: true,
      act1Route: chosenRoute,
      campaignNodes: freshNodes,
      sideContracts: freshContracts,
      marketOffers: generateAct1MarketOffers(
        meta,
        (workingRun.seed + 202) % 10000,
        chosenRoute === 'prontera_sewers' ? 'cavern_depths' : 'wind_forest',
        avgLvl,
      ),
    });
  }

  const ctx = buildCampaignNodeCombatContext(workingRun, nodeId);
  if (!ctx) return null;
  return { run: workingRun, ctx };
}

export function buildCampaignNodeCombatContext(
  run: RunState,
  nodeId: string,
): {
  card: ArenaMissionCard;
  nodeIndex: number;
  blueDrafts: UnitCustomizationDraft[];
  redDrafts: UnitCustomizationDraft[];
} | null {
  const synced = syncSquadWithReserve(run);
  const node = (synced.campaignNodes ?? []).find((n) => n.id === nodeId);
  if (!node || !node.arenaCard) return null;

  const blueDrafts = synced.squad.filter((h) => !h.exhausted);
  if (blueDrafts.length === 0) return null;

  const resolved = resolveMissionCardEnemies(
    node.arenaCard,
    blueDrafts.length,
    synced.seed,
    {
      bossHpPenaltyPct: node.kind === 'boss' ? (synced.sabotageBossHpPenaltyPct ?? 0) : 0,
      bossEscortReduction: node.kind === 'boss' ? (synced.sabotageEscortReduction ?? 0) : 0,
      bossEscortBudgetScale:
        node.kind === 'boss' && synced.sabotageEscortBudgetHalved ? 0.5 : undefined,
    },
  );

  return {
    card: {
      ...node.arenaCard,
      enemies: resolved.enemies,
      budgetSummaryText: resolved.budgetSummaryText,
    },
    nodeIndex: node.index,
    blueDrafts,
    redDrafts: buildRedDraftsFromSpecs(resolved.enemies),
  };
}

export function buildSideContractCombatContext(
  run: RunState,
  contractId: string,
): {
  contract: SideContractState;
  card: ArenaMissionCard;
  blueDrafts: UnitCustomizationDraft[];
  redDrafts: UnitCustomizationDraft[];
  contractRuntime: CombatContractRuntime;
} | null {
  const synced = syncSquadWithReserve(run);
  const contract = (synced.sideContracts ?? []).find((c) => c.id === contractId);
  if (!contract || !contract.arenaCard || contract.completed) return null;

  const blueDrafts = synced.squad.filter((h) => !h.exhausted);
  if (blueDrafts.length < (contract.minDeployed ?? 1)) return null;
  if (contract.maxDeployed && blueDrafts.length > contract.maxDeployed) return null;

  const resolvedContract = contract.arenaCard.budgetRoom
    ? resolveMissionCardEnemies(contract.arenaCard, blueDrafts.length, synced.seed, {
        isArenaContract: contract.kind === 'arena',
        isRescueContract: contract.kind === 'rescue',
      })
    : {
        enemies: scaleEnemiesProportionally(contract.arenaCard.enemies, blueDrafts.length, {
          isArenaContract: contract.kind === 'arena',
          isRescueContract: contract.kind === 'rescue',
        }),
        budgetSummaryText: contract.arenaCard.budgetSummaryText,
      };

  const isUnderground =
    synced.act1Route === 'prontera_sewers' || synced.act1Route === 'payon_cave';
  const contractRuntime = buildInitialContractRuntime(
    contract,
    contract.arenaCard.mapSize,
    isUnderground,
  );

  return {
    contract,
    card: {
      ...contract.arenaCard,
      enemies: resolvedContract.enemies,
      budgetSummaryText: resolvedContract.budgetSummaryText,
    },
    blueDrafts,
    redDrafts: buildRedDraftsFromSpecs(resolvedContract.enemies),
    contractRuntime,
  };
}

export function buildMiniActCombatContext(
  run: RunState,
  stage: 1 | 2,
): {
  stage: 1 | 2;
  card: ArenaMissionCard;
  blueDrafts: UnitCustomizationDraft[];
  redDrafts: UnitCustomizationDraft[];
} | null {
  const synced = syncSquadWithReserve(run);
  const progress = synced.miniActProgress;
  if (!progress || progress.status === 'locked' || progress.status === 'completed') return null;
  if (stage === 1 && progress.status !== 'available') return null;
  if (stage === 2 && progress.status !== 'between_stages') return null;

  const blueDrafts = synced.squad.filter((h) => !h.exhausted);
  if (blueDrafts.length === 0) return null;

  const arenas = buildAct1MiniActArenas(progress.routeBranch ?? synced.act1Route ?? 'prontera_woods');
  const baseCard = stage === 1 ? arenas.stage1 : arenas.stage2;
  const scaledEnemies = scaleEnemiesProportionally(baseCard.enemies, blueDrafts.length);

  return {
    stage,
    card: { ...baseCard, enemies: scaledEnemies },
    blueDrafts,
    redDrafts: buildRedDraftsFromSpecs(scaledEnemies),
  };
}

export function abortMiniActBetweenStages(run: RunState): RunState {
  const progress = run.miniActProgress;
  if (!progress || progress.status !== 'between_stages') return run;

  const next = syncSquadWithReserve({
    ...run,
    miniActProgress: {
      ...progress,
      status: 'completed',
    },
    lastContractSummary: `Mini-Ato encerrado após a Etapa 1: espólio garantido (+${progress.stage1GoldEarned ?? 0} Ouro, +${progress.stage1FragmentsEarned ?? 0} Fragmentos) guardado em segurança.`,
  });
  saveRunState(next);
  return next;
}

export function resolveRoadEventChoice(
  run: RunState,
  eventId: string,
  choiceId: string,
  meta: MetaProgressState,
): RunState {
  const ev = getRoadEventById(eventId);
  if (!ev) return run;
  const choice = ev.choices.find((c) => c.id === choiceId);
  if (!choice) return run;

  const sanctuary = getRelicSanctuaryBonuses(meta);
  let gold = run.gold + (choice.goldGain ?? 0);
  let forgeFragments = (run.forgeFragments ?? 0) + (choice.fragmentsGain ?? 0);
  let potions = run.potions;
  let antidotes = run.antidotes;
  let greaterPotions = run.greaterPotions ?? 0;
  let manaHerbs = run.manaHerbs ?? 0;
  let elementalOils = run.elementalOils ?? 0;
  let wardScrolls = run.wardScrolls ?? 0;
  let itemInstances = [...run.itemInstances];
  let nextItemUid = run.nextItemUid;
  let reserveSquad: UnitCustomizationDraft[] = run.reserveSquad.map((h) => ({
    ...h,
    backpack: [...(h.backpack ?? [])],
  }));
  const deployedIds = [...run.deployedIds];
  let summary = `${ev.title}: pista registrada no Diário de Rumores (${ev.clue.regionTag}).`;

  const placeConsumable = (cId: ConsumableId, qty: number) => {
    for (let i = 0; i < qty; i++) {
      for (const h of reserveSquad) {
        if (run.workContract?.draftId === h.draftId) continue;
        const nextBp = addConsumableToBackpack(
          h.backpack,
          cId,
          1,
          getHeroBaseAttributesForRequirements(h).FOR,
          itemInstances,
        );
        if (nextBp) {
          h.backpack = nextBp;
          break;
        }
      }
      if (cId === 'potion') potions += 1;
      else if (cId === 'greater_potion') greaterPotions += 1;
      else if (cId === 'mana_herb') manaHerbs += 1;
      else if (cId === 'antidote') antidotes += 1;
      else if (cId === 'elemental_oil') elementalOils += 1;
      else if (cId === 'ward_scroll') wardScrolls += 1;
    }
  };

  if (choice.kind === 'recruit_hero') {
    if (reserveSquad.length < 6) {
      const rolled = rollRandomAct1Hero(
        meta,
        reserveSquad.map((h) => h.label),
        false,
      );
      const pushInst = (slot: EquipmentSlotKey, itemId: string) => {
        const added = addItemInstance(itemInstances, nextItemUid, slot, itemId);
        itemInstances = added.instances;
        nextItemUid = added.nextItemUid;
        return added.created;
      };
      const mhInst =
        rolled.loadout.mainHand !== 'unarmed_fists'
          ? pushInst('mainHand', rolled.loadout.mainHand)
          : null;
      const ohInst =
        rolled.loadout.offHand !== 'none' ? pushInst('offHand', rolled.loadout.offHand) : null;
      const arInst = pushInst('armor', rolled.loadout.armor);
      const derived = computeDerivedUnitStats(
        resolveProfessionId(rolled.profession),
        rolled.race,
        rolled.loadout,
        rolled.humanBonusAttrs,
        rolled.baseAttributesOverride,
        sanctuary,
        rolled.skills,
        rolled.allocatedAttributes,
      );
      const recruited: UnitCustomizationDraft = {
        ...rolled,
        level: 1,
        xp: 0,
        skillPoints: 1,
        backpack: [],
        startingHp: Math.max(1, Math.round(derived.maxHp * 0.6)),
        loadout: {
          ...rolled.loadout,
          mainHandUid: mhInst?.uid,
          offHandUid: ohInst?.uid,
          armorUid: arInst?.uid,
        },
      };
      reserveSquad.push(recruited);
      if (deployedIds.length < 6) deployedIds.push(recruited.draftId);
      summary = `${recruited.label} juntou-se à companhia (Evento de Recrutamento 1 · ferido com 60% PV)! Pista de ${ev.clue.regionTag} anotada.`;
    } else {
      forgeFragments += 2;
      gold += 25;
      summary = `Companhia já completa (6/6): batedor entregou +25 Ouro e +2 Fragmentos de Forja! Pista de ${ev.clue.regionTag} anotada.`;
    }
  } else if (choice.kind === 'supplies' && choice.consumables) {
    for (const [cKey, qty] of Object.entries(choice.consumables)) {
      if (qty && qty > 0) {
        placeConsumable(cKey as ConsumableId, qty);
      }
    }
    summary = `${ev.title}: ${choice.effectHint}. Pista de ${ev.clue.regionTag} anotada no Diário.`;
  } else if (choice.kind === 'fragments_gold') {
    summary = `${ev.title}: ${choice.effectHint}. Pista de ${ev.clue.regionTag} anotada no Diário.`;
  } else if (choice.kind === 'party_recovery') {
    const hpPct = choice.hpRecoverPct ?? 0.25;
    const pmPct = choice.pmRecoverPct ?? 0.25;
    reserveSquad = reserveSquad.map((hero) => {
      if (run.workContract?.draftId === hero.draftId) return hero;
      const derived = computeDerivedUnitStats(
        resolveProfessionId(hero.profession),
        hero.race,
        hero.loadout,
        hero.humanBonusAttrs,
        hero.baseAttributesOverride,
        sanctuary,
        hero.skills,
        hero.allocatedAttributes,
      );
      const curHp = hero.startingHp ?? derived.maxHp;
      const curPm = hero.startingPm ?? derived.maxPm;
      const nextHp = Math.min(derived.maxHp, curHp + Math.ceil(derived.maxHp * hpPct));
      const nextPm = Math.min(derived.maxPm, curPm + Math.ceil(derived.maxPm * pmPct));
      return {
        ...hero,
        exhausted: false,
        startingHp: nextHp >= derived.maxHp ? undefined : nextHp,
        startingPm: nextPm >= derived.maxPm ? undefined : nextPm,
      };
    });
    summary = `${ev.title}: grupo revigorado (+${Math.round(hpPct * 100)}% PV / +${Math.round(pmPct * 100)}% PM)! Pista de ${ev.clue.regionTag} anotada.`;
  } else if (choice.kind === 'tactical_xp') {
    const xpGain = choice.xpGain ?? 35;
    reserveSquad = reserveSquad.map((hero) =>
      run.workContract?.draftId === hero.draftId ? hero : addHeroXpToDraft(hero, xpGain).draft,
    );
    summary = `${ev.title}: todo o esquadrão recebeu +${xpGain} XP! Pista de ${ev.clue.regionTag} anotada.`;
  }

  const prevClues = run.loreClues ?? [];
  const nextClues = prevClues.some((c) => c.id === ev.clue.id)
    ? prevClues
    : [...prevClues, ev.clue];
  const prevResolved = run.resolvedRoadEventIds ?? [];
  const nextResolved = prevResolved.includes(eventId)
    ? prevResolved
    : [...prevResolved, eventId];

  const next = syncSquadWithReserve({
    ...run,
    gold,
    forgeFragments,
    potions,
    antidotes,
    greaterPotions,
    manaHerbs,
    elementalOils,
    wardScrolls,
    itemInstances,
    nextItemUid,
    reserveSquad,
    deployedIds,
    loreClues: nextClues,
    resolvedRoadEventIds: nextResolved,
    pendingRoadEventId: null,
    lastContractSummary: summary,
  });
  saveRunState(next);
  return next;
}

export function finalizeCampaignCombatOutcome(
  run: RunState,
  meta: MetaProgressState,
  blueUnits: CombatUnit[],
  stats: MatchStats,
  contractRuntime?: CombatContractRuntime | null,
): RunState {
  const target = run.activeCampaignTarget;
  if (!target) {
    return finalizeAct1CombatVictory(run, meta, blueUnits, stats);
  }

  const isNode = target.kind === 'node';
  const isMiniAct = target.kind === 'mini_act';
  const miniActStage = isMiniAct ? (run.activeMission?.miniActStage ?? (target.targetId === 'mini_act_stage_2' ? 2 : 1)) : undefined;
  const node = isNode
    ? (run.campaignNodes ?? []).find((n) => n.id === target.targetId)
    : undefined;
  const contract = !isNode && !isMiniAct
    ? (run.sideContracts ?? []).find((c) => c.id === target.targetId)
    : undefined;
  const miniActArenas = isMiniAct
    ? buildAct1MiniActArenas(run.miniActProgress?.routeBranch ?? run.act1Route ?? 'prontera_woods')
    : undefined;
  const card =
    node?.arenaCard ??
    contract?.arenaCard ??
    (miniActStage === 2 ? miniActArenas?.stage2 : miniActArenas?.stage1);
  if (!card) return run;

  const xpSummaries: RunXpGainSummary[] = [];
  const scholarXpMult = (meta.buildings.scholarGarden ?? 0) >= 2 ? 1.2 : 1.0;
  const baseArenaXp =
    node?.kind === 'boss'
      ? 75
      : miniActStage === 2
        ? 62
        : node?.kind === 'elite' || contract?.kind === 'arena' || contract?.kind === 'defense'
          ? 55
          : miniActStage === 1
            ? 38
            : 40;
  const sanctuary = getRelicSanctuaryBonuses(meta);

  const findUnitForDraft = (draft: UnitCustomizationDraft) =>
    blueUnits.find((u) => !u.isEscortNpc && (u.draftId === draft.draftId || u.name === draft.label));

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

  const participatingEntries = run.reserveSquad
    .map((draft) => {
      const unit = findUnitForDraft(draft);
      return unit ? { draftId: draft.draftId, summary: findSummaryForUnit(unit) } : null;
    })
    .filter((e): e is NonNullable<typeof e> => e !== null);

  const roomXpBudget = baseArenaXp * Math.max(1, participatingEntries.length);
  const xpAllocations = distributeCombatXpPool(roomXpBudget, participatingEntries);

  const POST_COMBAT_HP_RECOVERY_PCT = 0.3;
  const POST_COMBAT_PM_RECOVERY_PCT = 0.6;
  let roomXpEarnedSum = 0;

  let updatedReserve: UnitCustomizationDraft[] = run.reserveSquad.map((draft) => {
    const unit = findUnitForDraft(draft);
    if (!unit) {
      if (run.workContract?.draftId === draft.draftId) return draft;
      const reserveDerived = computeDerivedUnitStats(
        resolveProfessionId(draft.profession),
        draft.race,
        draft.loadout,
        draft.humanBonusAttrs,
        draft.baseAttributesOverride,
        sanctuary,
        draft.skills,
        draft.allocatedAttributes,
      );
      const curHp = draft.startingHp ?? reserveDerived.maxHp;
      const curPm = draft.startingPm ?? reserveDerived.maxPm;
      const recoveredHp = draft.exhausted
        ? curHp
        : Math.min(
            reserveDerived.maxHp,
            curHp + Math.ceil(reserveDerived.maxHp * POST_COMBAT_HP_RECOVERY_PCT),
          );
      const recoveredPm = Math.min(
        reserveDerived.maxPm,
        curPm + Math.ceil(reserveDerived.maxPm * POST_COMBAT_PM_RECOVERY_PCT),
      );
      return {
        ...draft,
        startingHp: recoveredHp >= reserveDerived.maxHp ? undefined : recoveredHp,
        startingPm: recoveredPm >= reserveDerived.maxPm ? undefined : recoveredPm,
      };
    }

    const alloc = xpAllocations[draft.draftId];
    const contractXpBonusMult =
      contract?.kind === 'arena'
        ? 1.6
        : contract?.kind === 'defense'
          ? 1.4
          : 1.0;
    const mult = scholarXpMult * (draft.xpBonusMult ?? 1.0) * contractXpBonusMult;
    const baseEarned = alloc ? alloc.totalXp : baseArenaXp;
    const xpEarned = Math.round(baseEarned * mult);
    roomXpEarnedSum += xpEarned;
    const xpRes = addHeroXpToDraft(draft, xpEarned);

    xpSummaries.push({
      draftId: draft.draftId,
      unitName: draft.label,
      xpAdded: xpEarned,
      prevLevel: xpRes.prevLevel,
      newLevel: xpRes.newLevel,
      skillPointsGained: xpRes.skillPointsGained,
      currentXp: xpRes.draft.xp,
      nextLevelXp: getXpForNextHeroLevel(xpRes.newLevel),
      impactScore: alloc?.impactScore,
      impactPct: alloc?.impactPct,
    });

    const derived = computeDerivedUnitStats(
      resolveProfessionId(xpRes.draft.profession),
      xpRes.draft.race,
      xpRes.draft.loadout,
      xpRes.draft.humanBonusAttrs,
      xpRes.draft.baseAttributesOverride,
      sanctuary,
      xpRes.draft.skills,
      xpRes.draft.allocatedAttributes,
    );
    const syncedBackpack = stripCargoFromBackpack(unit.backpack ?? draft.backpack);
    const recoveredPm = Math.min(
      derived.maxPm,
      Math.max(0, unit.pm) + Math.ceil(derived.maxPm * POST_COMBAT_PM_RECOVERY_PCT),
    );
    if (!unit.alive) {
      return {
        ...xpRes.draft,
        backpack: syncedBackpack,
        exhausted: true,
        startingHp: 1,
        startingPm: recoveredPm >= derived.maxPm ? undefined : recoveredPm,
      };
    }
    const recoveredHp = Math.min(
      derived.maxHp,
      Math.max(1, unit.hp) + Math.ceil(derived.maxHp * POST_COMBAT_HP_RECOVERY_PCT),
    );
    return {
      ...xpRes.draft,
      backpack: syncedBackpack,
      exhausted: false,
      startingHp: recoveredHp >= derived.maxHp ? undefined : recoveredHp,
      startingPm: recoveredPm >= derived.maxPm ? undefined : recoveredPm,
    };
  });

  const avgHeroXpEarned = Math.round(roomXpEarnedSum / Math.max(1, participatingEntries.length));
  const nextActXpTotal = (run.actXpEarnedTotal ?? 0) + avgHeroXpEarned;

  const secondaryDone = evaluateSecondaryChallenge(card, stats);
  const secondaryGold = secondaryDone ? card.secondaryGoldBonus : 0;
  let totalGoldEarned = card.guaranteedGold + secondaryGold;
  const goldSpentInBattle = stats.goldSpentInCombat ?? 0;

  let nextInstances = [...run.itemInstances];
  let nextItemUid = run.nextItemUid;
  let nextDeployedIds = [...run.deployedIds];
  let forgeFragmentsEarned =
    node?.kind === 'boss'
      ? 4
      : miniActStage === 2
        ? 3
        : node?.kind === 'elite' || miniActStage === 1
          ? 2
          : 1;
  let bonusPotions = 0;
  let bonusAntidotes = 0;
  let bonusGreaterPotions = 0;
  let bonusManaHerbs = 0;
  let bonusElementalOils = 0;
  let bonusWardScrolls = 0;
  let sabotageBossHpPenaltyPct = run.sabotageBossHpPenaltyPct ?? 0;
  let sabotageEscortReduction = run.sabotageEscortReduction ?? 0;
  let sabotageEscortBudgetHalved = run.sabotageEscortBudgetHalved ?? false;
  let lastContractSummary: string | null = null;
  let rescuedHero: UnitCustomizationDraft | null = null;
  let nextMiniActProgress = run.miniActProgress ? { ...run.miniActProgress } : null;

  const pushInst = (
    slot: EquipmentSlotKey,
    itemId: string,
    forcedRarity?: 'normal' | 'rare' | 'epic' | boolean,
  ) => {
    const rarity =
      typeof forcedRarity === 'string'
        ? forcedRarity
        : forcedRarity === true
          ? 'rare'
          : rollItemRarity(1, Boolean(node?.kind === 'boss' || miniActStage === 2));
    const rBonus = rollRarityBonuses(rarity, slot, itemId);
    const added = addItemInstance(nextInstances, nextItemUid, slot, itemId, {
      rarity,
      ...rBonus,
    });
    nextInstances = added.instances;
    nextItemUid = added.nextItemUid;
    return added.created;
  };

  const awardConsumableToBackpacks = (cId: ConsumableId, qty: number) => {
    for (let i = 0; i < qty; i++) {
      for (const h of updatedReserve) {
        if (run.workContract?.draftId === h.draftId) continue;
        const bp = addConsumableToBackpack(
          h.backpack,
          cId,
          1,
          getHeroBaseAttributesForRequirements(h).FOR,
          nextInstances,
        );
        if (bp) {
          h.backpack = bp;
          break;
        }
      }
    }
  };

  // Mini-Act Stages 1 & 2 (legacy compatibility)
  if (isMiniAct && miniActStage === 1) {
    nextMiniActProgress = {
      status: 'between_stages',
      stage1Cleared: true,
      stage2Cleared: false,
      routeBranch: run.miniActProgress?.routeBranch ?? run.act1Route ?? 'prontera_woods',
      stage1GoldEarned: totalGoldEarned,
      stage1FragmentsEarned: forgeFragmentsEarned,
    };
    lastContractSummary = `Mini-Ato Etapa 1 vencida (+${totalGoldEarned} Ouro, +${forgeFragmentsEarned} Fragmentos · +30% PV / +60% PM)!`;
  } else if (isMiniAct && miniActStage === 2) {
    const pickedSet = pickRandom(ALL_SET_ITEMS);
    const created = pushInst(pickedSet.slot, pickedSet.itemId, 'rare');
    nextMiniActProgress = {
      status: 'completed',
      stage1Cleared: true,
      stage2Cleared: true,
      routeBranch: run.miniActProgress?.routeBranch ?? run.act1Route ?? 'prontera_woods',
      stage1GoldEarned: run.miniActProgress?.stage1GoldEarned,
      stage1FragmentsEarned: run.miniActProgress?.stage1FragmentsEarned,
    };
    lastContractSummary = `Mini-Chefe derrotado! Peça Rara de Conjunto garantida (${created ? formatItemInstanceLabel(created) : pickedSet.itemId}), +${forgeFragmentsEarned} Fragmentos e +${totalGoldEarned} Ouro!`;
  }

  // Side Contract Specific Rewards (Act 0 Prontera & Act 1 Payon)
  if (contract) {
    if (contract.kind === 'extraction') {
      const extracted = Math.max(1, contractRuntime?.cargoExtracted ?? 1);
      forgeFragmentsEarned = Math.max(2, extracted * 2);
      totalGoldEarned = extracted * 22 + secondaryGold;
      lastContractSummary = `Contrato 0.1 Extração concluído (${extracted}/${contractRuntime?.cargoTarget ?? 4} pacotes): +${forgeFragmentsEarned} Fragmentos de Forja (refino +1) e +${totalGoldEarned} Ouro!`;
    } else if (contract.kind === 'sabotage') {
      sabotageBossHpPenaltyPct = Math.max(
        sabotageBossHpPenaltyPct,
        contract.sabotageBossHpPenaltyPct ?? 15,
      );
      if (contract.sabotageEscortBudgetHalved) {
        sabotageEscortBudgetHalved = true;
      } else {
        sabotageEscortReduction += contract.sabotageEscortReduction ?? 1;
      }
      totalGoldEarned = 80 + secondaryGold;
      forgeFragmentsEarned = 2;
      lastContractSummary = `Contrato 0.2 Sabotagem concluído! MVP do Ato 0 enfraquecido: Escolta pela metade (Budget 4→2) E -${sabotageBossHpPenaltyPct}% de PV máximo, além de +${totalGoldEarned} Ouro!`;
    } else if (contract.kind === 'rescue') {
      const hpRatio = contractRuntime?.rescuedNpcHpRatio ?? 1;
      const rescuePool: Array<{ slot: EquipmentSlotKey; itemId: string }> = [
        ...RARE_MAIN_HANDS.map((id) => ({ slot: 'mainHand' as EquipmentSlotKey, itemId: id })),
        ...RARE_OFF_HANDS.map((id) => ({ slot: 'offHand' as EquipmentSlotKey, itemId: id })),
        ...ADVANCED_HELMETS.map((id) => ({ slot: 'helmet' as EquipmentSlotKey, itemId: id })),
        ...ALL_SET_ITEMS.map((s) => ({ slot: s.slot, itemId: s.itemId })),
      ];
      const picked = pickRandom(rescuePool);
      if (hpRatio >= 0.999) {
        totalGoldEarned = 95 + secondaryGold;
        forgeFragmentsEarned = 2;
        const created = pushInst(picked.slot, picked.itemId, 'epic');
        lastContractSummary = `Contrato 1.2 Resgate perfeito (100% PV)! Equipamento ÉPICO garantido: ${created ? formatItemInstanceLabel(created) : picked.itemId}, +${totalGoldEarned} Ouro e +2 Fragmentos!`;
      } else if (hpRatio > 0.5) {
        totalGoldEarned = 75 + secondaryGold;
        forgeFragmentsEarned = 2;
        const created = pushInst(picked.slot, picked.itemId, 'rare');
        lastContractSummary = `Contrato 1.2 Resgate sólido (${Math.round(hpRatio * 100)}% PV)! Equipamento RARO garantido: ${created ? formatItemInstanceLabel(created) : picked.itemId}, +${totalGoldEarned} Ouro e +2 Fragmentos!`;
      } else {
        totalGoldEarned = 60 + secondaryGold;
        forgeFragmentsEarned = 1;
        const created = pushInst(picked.slot, picked.itemId, 'normal');
        lastContractSummary = `Contrato 1.2 Resgate concluído (${Math.round(hpRatio * 100)}% PV): ${created ? formatItemInstanceLabel(created) : picked.itemId}, +${totalGoldEarned} Ouro e +1 Fragmento.`;
      }
    } else if (contract.kind === 'defense') {
      bonusPotions = 1;
      bonusGreaterPotions = 2;
      bonusManaHerbs = 2;
      bonusAntidotes = 2;
      bonusElementalOils = 1;
      bonusWardScrolls = 1;
      forgeFragmentsEarned = 2;
      awardConsumableToBackpacks('greater_potion', 2);
      awardConsumableToBackpacks('mana_herb', 2);
      awardConsumableToBackpacks('antidote', 2);
      awardConsumableToBackpacks('elemental_oil', 1);
      awardConsumableToBackpacks('ward_scroll', 1);
      awardConsumableToBackpacks('potion', 1);
      lastContractSummary = `Contrato 1.1 Opção B (Última Barricada) venceu as 5 rodadas! +2 Poções Superiores, +2 Ervas Azuis, +2 Antídotos, +1 Óleo Elemental, +1 Perg. Barreira, +40% XP bônus e +2 Fragmentos!`;
    } else if (contract.kind === 'arena') {
      const pickedSet = pickRandom(ALL_SET_ITEMS);
      const created = pushInst(pickedSet.slot, pickedSet.itemId, 'rare');
      forgeFragmentsEarned = 2;
      lastContractSummary = `Contrato 1.3 Prova de Campeão vencida! Peça de Conjunto de Sinergia Rara garantida: ${created ? formatItemInstanceLabel(created) : pickedSet.itemId}, +60% XP bônus e +2 Fragmentos!`;
    }
  }

  // Rescue hero on Node 6 (if roster < 6)
  if (card.rescueHeroReward && updatedReserve.length < 6) {
    const rolled = rollRandomAct1Hero(
      meta,
      updatedReserve.map((h) => h.label),
      true,
    );
    const mhInst =
      rolled.loadout.mainHand !== 'unarmed_fists'
        ? pushInst('mainHand', rolled.loadout.mainHand)
        : null;
    const ohInst =
      rolled.loadout.offHand !== 'none' ? pushInst('offHand', rolled.loadout.offHand) : null;
    const arInst = pushInst('armor', rolled.loadout.armor);
    rescuedHero = {
      ...rolled,
      backpack: [],
      loadout: {
        ...rolled.loadout,
        mainHandUid: mhInst?.uid,
        offHandUid: ohInst?.uid,
        armorUid: arInst?.uid,
      },
    };
    updatedReserve.push(rescuedHero);
    if (nextDeployedIds.length < 6) {
      nextDeployedIds.push(rescuedHero.draftId);
    }
  }

  const nextNodes = (run.campaignNodes ?? []).map((n) =>
    node && n.id === node.id ? { ...n, completed: true } : n,
  );
  const nextContracts = (run.sideContracts ?? []).map((c) => {
    if (!contract || c.id !== contract.id) return c;
    return {
      ...c,
      completed: true,
      chosenDualOption: c.dualChoiceMode === 'work_or_defense' ? ('defense' as const) : c.chosenDualOption,
    };
  });

  // Trigger Road Lore Events after Nodes 1, 3, and 5
  let pendingRoadEventId = run.pendingRoadEventId ?? null;
  if (node) {
    const roadEv = getRoadEventAfterNode(node.index);
    if (roadEv && !(run.resolvedRoadEventIds ?? []).includes(roadEv.id)) {
      pendingRoadEventId = roadEv.id;
    }
  }

  const activeAct: CampaignActId = run.currentAct ?? 0;
  const actBossCleared = Boolean(node && node.kind === 'boss');
  const act0BossCleared = actBossCleared && activeAct === 0;
  const act1BossCleared = actBossCleared && activeAct === 1;
  let nextWorkContract = run.workContract ? { ...run.workContract } : null;
  let workReturnBonusGold = 0;
  let workReturnBonusFrags = 0;

  if (nextWorkContract) {
    const nextAccumXp = (nextWorkContract.accumulatedXp ?? 0) + avgHeroXpEarned;
    const nextRemaining = Math.max(0, (nextWorkContract.combatsRemaining ?? 2) - 1);
    if (nextRemaining <= 0 || actBossCleared) {
      const workerId = nextWorkContract.draftId;
      const workerXp = Math.max(45, Math.round(nextAccumXp * 0.8));
      workReturnBonusGold = nextWorkContract.expectedGold;
      workReturnBonusFrags = nextWorkContract.expectedForgeFragments;
      updatedReserve = updatedReserve.map((h) =>
        h.draftId === workerId ? addHeroXpToDraft(h, workerXp).draft : h,
      );
      const returnNotice = `${nextWorkContract.heroLabel} retornou do Contrato de Trabalho trazendo +${workReturnBonusGold} Ouro, +${workReturnBonusFrags} Fragmentos e +${workerXp} XP (80% da equipe)!`;
      lastContractSummary = lastContractSummary
        ? `${lastContractSummary} ${returnNotice}`
        : returnNotice;
      nextWorkContract = null;
    } else {
      nextWorkContract = {
        ...nextWorkContract,
        combatsRemaining: nextRemaining,
        accumulatedXp: nextAccumXp,
      };
    }
  }

  if (act0BossCleared) {
    const bossMsg =
      'MVP do Ato 0 derrotado! Baú Espiritual reaberto na Base e Ato 1 (Payon) desbloqueado para avançar.';
    lastContractSummary = lastContractSummary ? `${bossMsg} ${lastContractSummary}` : bossMsg;
  } else if (act1BossCleared) {
    const bossMsg =
      'MVP do Ato 1 (Payon) derrotado! Checkpoint do Ato 2 (Glastheim) gravado e Baú Espiritual reaberto.';
    lastContractSummary = lastContractSummary ? `${bossMsg} ${lastContractSummary}` : bossMsg;
  }

  const nextAct1Stats = {
    arenasCompleted: run.act1Stats.arenasCompleted + 1,
    bossesDefeated: run.act1Stats.bossesDefeated + (actBossCleared ? 1 : 0),
    secondaryChallengesCompleted:
      run.act1Stats.secondaryChallengesCompleted + (secondaryDone ? 1 : 0),
    gloryAwarded: 0,
    gloryClaimed: run.act1Stats.gloryClaimed,
  };
  nextAct1Stats.gloryAwarded = calculateGloryShardsFromStats(nextAct1Stats);

  const rewardChoices: RunRewardOption[] = [];
  if (!actBossCleared && !(isMiniAct && miniActStage === 1)) {
    const opt1 = pickRandomLootReward(
      run,
      [],
      Boolean(node?.kind === 'elite' || miniActStage === 2),
      card.districtId,
      false,
    );
    const opt2 = pickRandomLootReward(run, [opt1.kind], false, card.districtId, false);
    const opt3: RunRewardOption = {
      id: `rw_frag_cache_${Date.now().toString(36)}`,
      kind: 'forge_fragment',
      title: 'Reserva de 2 Fragmentos de Forja',
      subtitle: 'Acumule fragmentos para refinar equipamentos no Ferreiro (sem risco de quebra).',
      quantity: 2,
    };
    rewardChoices.push(opt1, opt2, opt3);
  }

  const nextNodeIdx = node
    ? Math.min(nextNodes.length, Math.max(run.currentNodeIndex ?? 1, node.index + 1))
    : run.currentNodeIndex ?? 1;

  const participatedDraftIds = new Set(participatingEntries.map((p) => p.draftId));
  const mercResult = processTemporaryMercenariesPostCombat(
    updatedReserve,
    nextDeployedIds,
    nextInstances,
    participatedDraftIds,
  );
  updatedReserve = mercResult.reserveSquad;
  nextDeployedIds = mercResult.deployedIds;
  nextInstances = mercResult.itemInstances;

  const summaryParts: string[] = [];
  if (lastContractSummary) summaryParts.push(lastContractSummary);
  if (mercResult.expiredNotices.length > 0) summaryParts.push(...mercResult.expiredNotices);
  const finalSummary = summaryParts.length > 0 ? summaryParts.join(' ') : null;

  let nextRun = syncSquadWithReserve({
    ...run,
    active: true,
    inActActive: actBossCleared ? false : run.inActActive ?? true,
    currentAct: act1BossCleared ? 2 : activeAct,
    currentNodeIndex: nextNodeIdx,
    act0Completed: run.act0Completed || act0BossCleared,
    act1CheckpointUnlocked: run.act1CheckpointUnlocked || act0BossCleared,
    act2CheckpointUnlocked: run.act2CheckpointUnlocked || act1BossCleared,
    campaignNodes: nextNodes,
    sideContracts: nextContracts,
    miniActProgress: nextMiniActProgress,
    pendingRoadEventId,
    workContract: nextWorkContract,
    sabotageBossHpPenaltyPct,
    sabotageEscortReduction,
    sabotageEscortBudgetHalved,
    actXpEarnedTotal: nextActXpTotal,
    gold: Math.max(0, run.gold - goldSpentInBattle + totalGoldEarned + workReturnBonusGold),
    lastGoldEarned: totalGoldEarned + workReturnBonusGold,
    potions: run.potions + bonusPotions,
    antidotes: run.antidotes + bonusAntidotes,
    greaterPotions: (run.greaterPotions ?? 0) + bonusGreaterPotions,
    manaHerbs: (run.manaHerbs ?? 0) + bonusManaHerbs,
    elementalOils: (run.elementalOils ?? 0) + bonusElementalOils,
    wardScrolls: (run.wardScrolls ?? 0) + bonusWardScrolls,
    forgeFragments: (run.forgeFragments ?? 0) + forgeFragmentsEarned + workReturnBonusFrags,
    lastForgeFragmentsEarned: forgeFragmentsEarned + workReturnBonusFrags,
    lastRefineResult: null,
    nextItemUid,
    itemInstances: nextInstances,
    reserveSquad: updatedReserve,
    deployedIds: nextDeployedIds,
    lastXpGains: xpSummaries,
    rewardChoices,
    lastRescuedHero: rescuedHero,
    lastSecondaryCompleted: secondaryDone,
    lastSecondaryBonusGold: secondaryGold,
    lastMissionName: card.name,
    lastContractSummary: finalSummary,
    awaitingReward: rewardChoices.length > 0,
    completedRun: false,
    failedRun: false,
    activeMission: undefined,
    activeCampaignTarget: undefined,
    act1Stats: nextAct1Stats,
  });

  if (act0BossCleared) {
    nextRun = {
      ...nextRun,
      actCheckpoint: buildActCheckpointSnapshot(
        nextRun,
        1,
        'Checkpoint do Ato 1 · Payon (Ato 0 Concluído)',
      ),
    };
  } else if (act1BossCleared) {
    nextRun = {
      ...nextRun,
      actCheckpoint: buildActCheckpointSnapshot(
        nextRun,
        2,
        'Checkpoint do Ato 2 · Geffen / Glastheim (Ato 1 Concluído)',
      ),
    };
  }

  saveRunState(nextRun);
  return nextRun;
}

/**
 * Unified combat defeat resolver:
 * - Heroes who died (0 PV) in a failed battle are lost (their non-apprentice/non-original items return to the stash).
 * - If ANY living hero remains (survived the combat, waited in camp reserve, or was on Work Contract),
 *   the Run DOES NOT END and continues from the Hub.
 * - The Run ONLY ends (TPK) if ALL heroes in the company are dead (0 living heroes remaining).
 */
export function finalizeCampaignCombatDefeat(
  run: RunState,
  meta: MetaProgressState,
  blueUnits: CombatUnit[],
  stats: MatchStats,
  contractRuntime?: CombatContractRuntime | null,
  failureReason?: string,
): { run: RunState; isTpk: boolean } {
  const target = run.activeCampaignTarget;
  const contract =
    target?.kind === 'contract'
      ? (run.sideContracts ?? []).find((c) => c.id === target.targetId) ?? null
      : null;

  const sanctuary = getRelicSanctuaryBonuses(meta);
  const findUnitForDraft = (draft: UnitCustomizationDraft) =>
    blueUnits.find((u) => !u.isEscortNpc && (u.draftId === draft.draftId || u.name === draft.label));

  const POST_COMBAT_HP_RECOVERY_PCT = 0.3;
  const POST_COMBAT_PM_RECOVERY_PCT = 0.6;

  let nextInstances = [...run.itemInstances];
  let nextDeployedIds = [...run.deployedIds];
  const fallenNames: string[] = [];
  const participatedSurvivingIds = new Set<string>();
  const survivingReserve: UnitCustomizationDraft[] = [];

  for (const draft of run.reserveSquad) {
    const unit = findUnitForDraft(draft);
    const derived = computeDerivedUnitStats(
      resolveProfessionId(draft.profession),
      draft.race,
      draft.loadout,
      draft.humanBonusAttrs,
      draft.baseAttributesOverride,
      sanctuary,
      draft.skills,
      draft.allocatedAttributes,
    );

    if (!unit) {
      // Hero stayed in camp reserve or on Work Contract -> survives!
      if (run.workContract?.draftId === draft.draftId) {
        survivingReserve.push(draft);
        continue;
      }
      const curHp = draft.startingHp ?? derived.maxHp;
      const curPm = draft.startingPm ?? derived.maxPm;
      const recoveredHp = draft.exhausted
        ? curHp
        : Math.min(derived.maxHp, curHp + Math.ceil(derived.maxHp * POST_COMBAT_HP_RECOVERY_PCT));
      const recoveredPm = Math.min(
        derived.maxPm,
        curPm + Math.ceil(derived.maxPm * POST_COMBAT_PM_RECOVERY_PCT),
      );
      survivingReserve.push({
        ...draft,
        startingHp: recoveredHp >= derived.maxHp ? undefined : recoveredHp,
        startingPm: recoveredPm >= derived.maxPm ? undefined : recoveredPm,
      });
      continue;
    }

    if (!unit.alive) {
      // Fallen in a defeated battle -> dies permanently; non-apprentice/non-original items return to stash
      fallenNames.push(draft.label);
      nextDeployedIds = nextDeployedIds.filter((id) => id !== draft.draftId);
      const stripped = stripHeroGearOnDeparture(draft, nextInstances);
      nextInstances = stripped.itemInstances;
      continue;
    }

    // Survived the failed combat -> returns alive to camp
    participatedSurvivingIds.add(draft.draftId);
    const syncedBackpack = stripCargoFromBackpack(unit.backpack ?? draft.backpack);
    const recoveredHp = Math.min(
      derived.maxHp,
      Math.max(1, unit.hp) + Math.ceil(derived.maxHp * POST_COMBAT_HP_RECOVERY_PCT),
    );
    const recoveredPm = Math.min(
      derived.maxPm,
      Math.max(0, unit.pm) + Math.ceil(derived.maxPm * POST_COMBAT_PM_RECOVERY_PCT),
    );
    survivingReserve.push({
      ...draft,
      backpack: syncedBackpack,
      exhausted: false,
      startingHp: recoveredHp >= derived.maxHp ? undefined : recoveredHp,
      startingPm: recoveredPm >= derived.maxPm ? undefined : recoveredPm,
    });
  }

  // Tick down temporary mercenaries among surviving participants
  const mercResult = processTemporaryMercenariesPostCombat(
    survivingReserve,
    nextDeployedIds,
    nextInstances,
    participatedSurvivingIds,
  );
  const finalReserve = mercResult.reserveSquad;
  nextDeployedIds = mercResult.deployedIds;
  nextInstances = mercResult.itemInstances;

  const goldSpentInBattle = stats.goldSpentInCombat ?? 0;

  // True TPK only when 0 living heroes remain across the entire company
  if (finalReserve.length === 0) {
    const nextAct1Stats = {
      ...run.act1Stats,
      gloryAwarded: calculateGloryShardsFromStats(run.act1Stats),
    };
    const tpkRun: RunState = {
      ...run,
      active: false,
      failedRun: true,
      completedRun: false,
      awaitingReward: false,
      activeMission: undefined,
      activeCampaignTarget: undefined,
      gold: Math.max(0, run.gold - goldSpentInBattle),
      itemInstances: nextInstances,
      reserveSquad: [],
      squad: [],
      deployedIds: [],
      workContract: null,
      act1Stats: nextAct1Stats,
      lastContractSummary:
        'TPK — Todos os heróis da companhia tombaram. Use "Aposentar Aventureiros" para guardar itens no Baú Espiritual e iniciar uma nova Run.',
    };
    saveRunState(tpkRun);
    return { run: tpkRun, isTpk: true };
  }

  // At least one hero is still alive -> run continues!
  let nextWorkContract = run.workContract ?? null;
  const availableInCamp = finalReserve.filter((h) => h.draftId !== nextWorkContract?.draftId);
  let recalledWorkNotice = '';
  if (availableInCamp.length === 0 && nextWorkContract) {
    recalledWorkNotice = `${nextWorkContract.heroLabel} foi reconvocado(a) do Contrato de Trabalho para manter a companhia ativa.`;
    nextWorkContract = null;
  }

  nextDeployedIds = nextDeployedIds.filter(
    (id) => id !== nextWorkContract?.draftId && finalReserve.some((h) => h.draftId === id),
  );
  if (nextDeployedIds.length === 0) {
    const fallback =
      finalReserve.find((h) => h.draftId !== nextWorkContract?.draftId && !h.exhausted) ??
      finalReserve.find((h) => h.draftId !== nextWorkContract?.draftId);
    if (fallback) nextDeployedIds.push(fallback.draftId);
  }

  const label = contract?.title ?? contractRuntime?.title ?? 'Combate';
  const reasonText =
    failureReason ??
    (fallenNames.length > 0
      ? `Heróis caídos em combate: ${fallenNames.join(', ')}.`
      : 'O esquadrão recuou do combate.');
  const summaryParts = [
    `Falha em ${label}: ${reasonText}`,
    `${finalReserve.length} herói(s) seguem vivos — a Run continua ativa!`,
  ];
  if (recalledWorkNotice) summaryParts.push(recalledWorkNotice);
  if (mercResult.expiredNotices.length > 0) summaryParts.push(...mercResult.expiredNotices);

  const nextRun = syncSquadWithReserve({
    ...run,
    active: true,
    failedRun: false,
    completedRun: false,
    awaitingReward: false,
    activeMission: undefined,
    activeCampaignTarget: undefined,
    workContract: nextWorkContract,
    gold: Math.max(0, run.gold - goldSpentInBattle),
    itemInstances: nextInstances,
    reserveSquad: finalReserve,
    deployedIds: nextDeployedIds,
    lastContractSummary: summaryParts.join(' '),
  });

  saveRunState(nextRun);
  return { run: nextRun, isTpk: false };
}

/**
 * Backwards-compatible wrapper for side-contract failure callers.
 */
export function finalizeCampaignContractFailure(
  run: RunState,
  meta: MetaProgressState,
  blueUnits: CombatUnit[],
  stats: MatchStats,
  contractRuntime?: CombatContractRuntime | null,
  failureReason?: string,
): RunState {
  return finalizeCampaignCombatDefeat(run, meta, blueUnits, stats, contractRuntime, failureReason).run;
}
