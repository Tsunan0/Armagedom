import {
  BIOME_EVENTS,
  createAct1Districts,
  DISTRICT_ORDER,
  MAX_DISTRICT_THREAT,
} from './act1Data';
import { APTITUDE_COMBAT_PROFILES, computeDerivedUnitStats } from './classes';
import {
  AMULETS,
  AMULET_ORDER,
  ARMORS,
  ARMOR_ORDER,
  createDefaultUnitDraft,
  getActiveProficiencyCategoriesForLoadout,
  getCoherentArmorIds,
  getCoherentMainHandPoolForAptitude,
  getCoherentOffHandPoolForAptitude,
  inferElementForDraft,
  MAIN_HAND_ORDER,
  MAIN_HAND_WEAPONS,
  OFF_HAND_ITEMS,
  OFF_HAND_ORDER,
  RARE_MAIN_HANDS,
  RARE_OFF_HANDS,
  RINGS,
  RING_ORDER,
  sanitizeLoadoutForCombatant,
  STARTER_MAIN_HANDS,
  STARTER_OFF_HANDS,
} from './equipment';
import {
  calculateGloryShardsFromStats,
  getRelicSanctuaryBonuses,
  getUnlockedTavernRaces,
} from './metaProgression';
import {
  APTITUDE_DEFINITIONS,
  APTITUDE_ORDER,
  addCombatXpToProficiency,
  applyTrainingTomeToProficiency,
  createStarterProficiencies,
  getActiveLevel4Passives,
  PROFICIENCY_CATEGORIES,
  PROFICIENCY_ORDER,
} from './proficiencies';
import {
  getDefaultHumanAttrsForAptitude,
  RACE_DEFINITIONS,
} from './races';
import {
  Act1MarketOffer,
  AmuletId,
  AptitudeId,
  ArenaMissionCard,
  ArmorId,
  AttributeKey,
  CombatUnit,
  DistrictId,
  ElementType,
  GridCoord,
  MainHandId,
  MatchStats,
  MetaProgressState,
  MonsterSubclassId,
  OffHandId,
  PrimaryAttributes,
  ProficiencyBranch,
  ProficiencyCategoryId,
  RaceId,
  RingId,
  RunRewardOption,
  RunState,
  RunXpGainSummary,
  UnitCustomizationDraft,
} from './types';

const RUN_STORAGE_KEY = 'bastion_act1_run_v3';
const LEGACY_RUN_KEYS = ['bastion_grid_run_v1', 'bastion_act1_run_v2'];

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
    if (!parsed || parsed.version !== 3 || !Array.isArray(parsed.reserveSquad)) {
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

function rollVariedAttributesForAptitude(aptitude: AptitudeId): PrimaryAttributes {
  const base = { ...APTITUDE_COMBAT_PROFILES[aptitude].baseAttributes };
  const keys: AttributeKey[] = ['FOR', 'DEX', 'AGI', 'INT', 'VIG'];
  // 2 subtle random shifts (+1 one stat, -1 another if > 0) for roguelike character uniqueness
  for (let i = 0; i < 2; i++) {
    const inc = pickRandom(keys);
    const dec = pickRandom(keys.filter((k) => k !== inc && base[k] > 0));
    if (dec && base[inc] < 5) {
      base[inc] += 1;
      base[dec] -= 1;
    }
  }
  return base;
}

export function rollRandomAct1Hero(
  meta: MetaProgressState,
  usedNames: string[] = [],
  allowRareGear = false,
): UnitCustomizationDraft {
  const unlockedRaces = getUnlockedTavernRaces(meta);
  const aptitude = pickRandom(APTITUDE_ORDER);
  const race: RaceId = pickRandom(unlockedRaces);
  const baseAttributesOverride = rollVariedAttributesForAptitude(aptitude);

  const tavernLvl = meta.buildings.mercenaryTavern ?? 0;
  const isRareAptitude = tavernLvl >= 2 && Math.random() < 0.35;
  const xpBonusMult = isRareAptitude ? 1.4 : 1.3;

  const mainPool = getCoherentMainHandPoolForAptitude(
    aptitude,
    race,
    allowRareGear ? MAIN_HAND_ORDER : STARTER_MAIN_HANDS,
  );
  const mainHand = pickRandom(mainPool);
  const offPool = getCoherentOffHandPoolForAptitude(
    aptitude,
    mainHand,
    allowRareGear ? OFF_HAND_ORDER : STARTER_OFF_HANDS,
  );
  const offHand = MAIN_HAND_WEAPONS[mainHand].hands === 2 ? 'none' : pickRandom(offPool);
  const armor = pickRandom(getCoherentArmorIds(aptitude, race));

  const loadout = sanitizeLoadoutForCombatant({
    armor,
    mainHand,
    offHand,
    ring: 'none',
    amulet: 'none',
  });

  const activeCats = getActiveProficiencyCategoriesForLoadout(loadout);
  const proficiencies = createStarterProficiencies(activeCats, 1, 'A');

  const availableNames = HERO_FIRST_NAMES.filter(
    (n) => !usedNames.some((u) => u.startsWith(n)),
  );
  const firstName = pickRandom(
    availableNames.length > 0 ? availableNames : HERO_FIRST_NAMES,
  );
  const aptShort = APTITUDE_DEFINITIONS[aptitude].name;

  return {
    draftId: `hero_${Math.random().toString(36).slice(2, 8)}`,
    team: 'blue',
    unitClass: 'combatant',
    isMonster: false,
    aptitude,
    label: `${firstName}, ${aptShort}`,
    race,
    humanBonusAttrs: getDefaultHumanAttrsForAptitude(aptitude),
    baseAttributesOverride,
    xpBonusMult,
    isRareAptitude,
    exhausted: false,
    element: inferElementForDraft(loadout.armorElement),
    loadout,
    proficiencies,
  };
}

function syncSquadWithReserve(run: RunState): RunState {
  const validDeployed = run.deployedIds
    .filter((id) => run.reserveSquad.some((h) => h.draftId === id))
    .slice(0, 4);

  const syncedReserve = run.reserveSquad.map((h) => {
    const armorElem = run.imbuedArmors?.[h.loadout.armor];
    return {
      ...h,
      element: inferElementForDraft(armorElem),
      loadout: {
        ...h.loadout,
        imbuedElement: run.imbuedMainHands[h.loadout.mainHand],
        armorElement: armorElem,
      },
    };
  });

  const squad = syncedReserve.filter((h) => validDeployed.includes(h.draftId));

  return {
    ...run,
    reserveSquad: syncedReserve,
    deployedIds: validDeployed,
    squad,
  };
}

export function generateAct1MarketOffers(
  meta: MetaProgressState,
  seedHint = 1,
): Act1MarketOffer[] {
  const offers: Act1MarketOffer[] = [];
  const scholarLvl = meta.buildings.scholarGarden ?? 0;
  const tavernLvl = meta.buildings.mercenaryTavern ?? 0;
  const tomeDiscount = scholarLvl >= 2 ? 0.85 : 1.0;
  const mercDiscount = tavernLvl >= 3 ? 0.8 : 1.0;

  // 1. MainHand weapon (45% rare chance)
  const weaponPool = Math.random() < 0.45 ? RARE_MAIN_HANDS : STARTER_MAIN_HANDS;
  const mhId = pickRandom(weaponPool);
  const mhDef = MAIN_HAND_WEAPONS[mhId];
  offers.push({
    id: `mkt_wp_${seedHint}_${mhId}`,
    kind: 'weapon',
    title: mhDef.name,
    subtitle: mhDef.effectText,
    price: mhDef.rarity === 'rare' ? 58 : 34,
    mainHandId: mhId,
  });

  // 2. Armor or Offhand
  if (Math.random() < 0.5) {
    const arId = pickRandom(ARMOR_ORDER);
    const arDef = ARMORS[arId];
    offers.push({
      id: `mkt_ar_${seedHint}_${arId}`,
      kind: 'armor',
      title: arDef.name,
      subtitle: arDef.effectText,
      price: arDef.physicalRd >= 10 ? 52 : 36,
      armorId: arId,
    });
  } else {
    const ohPool = OFF_HAND_ORDER.filter((id) => id !== 'none');
    const ohId = pickRandom(ohPool);
    const ohDef = OFF_HAND_ITEMS[ohId];
    offers.push({
      id: `mkt_oh_${seedHint}_${ohId}`,
      kind: 'offhand',
      title: ohDef.name,
      subtitle: ohDef.effectText,
      price: ohDef.rarity === 'rare' ? 46 : 28,
      offHandId: ohId,
    });
  }

  // 3. Accessory (Ring or Amulet)
  if (Math.random() < 0.5) {
    const rgPool = RING_ORDER.filter((id) => id !== 'none');
    const rgId = pickRandom(rgPool);
    const rgDef = RINGS[rgId];
    offers.push({
      id: `mkt_rg_${seedHint}_${rgId}`,
      kind: 'ring',
      title: rgDef.name,
      subtitle: rgDef.effectText,
      price: 44,
      ringId: rgId,
    });
  } else {
    const amPool = AMULET_ORDER.filter((id) => id !== 'none');
    const amId = pickRandom(amPool);
    const amDef = AMULETS[amId];
    offers.push({
      id: `mkt_am_${seedHint}_${amId}`,
      kind: 'amulet',
      title: amDef.name,
      subtitle: amDef.effectText,
      price: 48,
      amuletId: amId,
    });
  }

  // 4. Tome(s)
  const tomeCount = scholarLvl >= 2 ? 2 : 1;
  const chosenCats: ProficiencyCategoryId[] = [];
  for (let i = 0; i < tomeCount; i++) {
    const pool = PROFICIENCY_ORDER.filter((c) => !chosenCats.includes(c));
    const cat = pickRandom(pool);
    chosenCats.push(cat);
    const catDef = PROFICIENCY_CATEGORIES[cat];
    offers.push({
      id: `mkt_tm_${seedHint}_${cat}_${i}`,
      kind: 'tome',
      title: `Tomo: ${catDef.shortName}`,
      subtitle: '+1 Nível imediato nesta proficiência.',
      price: Math.round(40 * tomeDiscount),
      tomeCategory: cat,
    });
  }

  // 5. Consumables (Potion & Antidote)
  offers.push({
    id: `mkt_pot_${seedHint}`,
    kind: 'potion',
    title: 'Poção de Cura',
    subtitle: 'Restaura +36 PV em combate (0 PA) ou no Acampamento (remove Exaustão).',
    price: 18,
  });
  offers.push({
    id: `mkt_ant_${seedHint}`,
    kind: 'antidote',
    title: 'Antídoto Purificador',
    subtitle: 'Remove Veneno, Sangramento e Queimadura em combate (0 PA).',
    price: 15,
  });

  // 6. Mercenary Recruit
  const mercDraft = rollRandomAct1Hero(meta, [], false);
  const raceName = RACE_DEFINITIONS[mercDraft.race].name;
  offers.push({
    id: `mkt_merc_${seedHint}_${mercDraft.draftId}`,
    kind: 'mercenary',
    title: `Contratar: ${mercDraft.label}`,
    subtitle: `${raceName}${mercDraft.isRareAptitude ? ' · Aptidão Rara (+40% XP)' : ''} · Equipado`,
    price: Math.round(65 * mercDiscount),
    mercenaryDraft: mercDraft,
  });

  return offers;
}

export function createNewAct1RunState(meta: MetaProgressState): RunState {
  const seed = Math.floor(10000 + Math.random() * 89999);
  const hero1 = rollRandomAct1Hero(meta, [], false);
  const hero2 = rollRandomAct1Hero(meta, [hero1.label], false);
  const reserveSquad = [hero1, hero2];

  const unlockedMainHands: MainHandId[] = [hero1.loadout.mainHand, hero2.loadout.mainHand];
  const unlockedOffHands: OffHandId[] = ['none'];
  for (const h of reserveSquad) {
    if (h.loadout.offHand !== 'none') unlockedOffHands.push(h.loadout.offHand);
  }
  const unlockedArmors: ArmorId[] = [hero1.loadout.armor, hero2.loadout.armor];
  const unlockedRings: RingId[] = [];
  const unlockedAmulets: AmuletId[] = [];
  const tomes: Partial<Record<ProficiencyCategoryId, number>> = {
    [pickRandom(PROFICIENCY_ORDER)]: 1,
  };

  let gold = 35;
  let potions = 1;
  let antidotes = 0;

  // Apply Meta-Progression Village Buildings to Starting Chest
  const arsenalLvl = meta.buildings.ancestralArsenal ?? 0;
  if (arsenalLvl >= 1) {
    const bonusPool = arsenalLvl >= 2 ? MAIN_HAND_ORDER : STARTER_MAIN_HANDS;
    unlockedMainHands.push(pickRandom(bonusPool));
  }
  if (arsenalLvl >= 2) {
    if (Math.random() < 0.5) {
      unlockedArmors.push(pickRandom(ARMOR_ORDER));
    } else {
      unlockedOffHands.push(
        pickRandom(OFF_HAND_ORDER.filter((id) => id !== 'none')),
      );
    }
    potions += 1;
  }
  if (arsenalLvl >= 3) {
    if (Math.random() < 0.5) {
      unlockedRings.push(pickRandom(RING_ORDER.filter((id) => id !== 'none')));
    } else {
      unlockedAmulets.push(pickRandom(AMULET_ORDER.filter((id) => id !== 'none')));
    }
    antidotes += 1;
  }

  if ((meta.buildings.mercenaryTavern ?? 0) >= 3) {
    gold += 10;
  }

  const scholarLvl = meta.buildings.scholarGarden ?? 0;
  if (scholarLvl >= 1) {
    const c1 = pickRandom(PROFICIENCY_ORDER);
    tomes[c1] = (tomes[c1] ?? 0) + 1;
  }
  if (scholarLvl >= 3) {
    const c2 = pickRandom(PROFICIENCY_ORDER);
    tomes[c2] = (tomes[c2] ?? 0) + 1;
  }

  const sanctuary = getRelicSanctuaryBonuses(meta);
  gold += sanctuary.extraGold;
  potions += sanctuary.extraPotions;

  const shuffledOrder = [...DISTRICT_ORDER];
  for (let i = shuffledOrder.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffledOrder[i], shuffledOrder[j]] = [shuffledOrder[j], shuffledOrder[i]];
  }

  const initialRun: RunState = {
    version: 3,
    active: true,
    seed,
    gold,
    potions,
    antidotes,
    campActionAvailable: true,
    reserveSquad,
    deployedIds: [hero1.draftId, hero2.draftId],
    manualPositions: {
      [hero1.draftId]: { x: 1, z: 3 },
      [hero2.draftId]: { x: 1, z: 5 },
    },
    squad: [...reserveSquad],
    tomes,
    unlockedMainHands,
    unlockedOffHands,
    unlockedArmors,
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
  };

  saveRunState(initialRun);
  return initialRun;
}

export function toggleDeployHeroInRun(run: RunState, draftId: string): RunState {
  const hero = run.reserveSquad.find((h) => h.draftId === draftId);
  if (!hero) return run;

  const isDeployed = run.deployedIds.includes(draftId);
  let nextIds: string[];
  if (isDeployed) {
    nextIds = run.deployedIds.filter((id) => id !== draftId);
  } else {
    if (hero.exhausted) return run;
    if (run.deployedIds.length >= 4) return run;
    nextIds = [...run.deployedIds, draftId];
  }

  const next = syncSquadWithReserve({
    ...run,
    deployedIds: nextIds,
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
  slot: 'mainHand' | 'offHand' | 'armor' | 'ring' | 'amulet',
  itemId: string,
): RunState {
  const nextReserve = run.reserveSquad.map((h) => ({
    ...h,
    loadout: { ...h.loadout },
  }));

  const targetIdx = nextReserve.findIndex((h) => h.draftId === draftId);
  if (targetIdx === -1) return run;
  const currentHero = nextReserve[targetIdx];

  if (slot === 'mainHand') {
    const mh = itemId as MainHandId;
    const ownedCount = run.unlockedMainHands.filter((x) => x === mh).length;
    if (ownedCount === 0) return run;
    const otherIdx = nextReserve.findIndex(
      (h, i) => i !== targetIdx && h.loadout.mainHand === mh,
    );
    const otherUsingCount = nextReserve.filter(
      (h, i) => i !== targetIdx && h.loadout.mainHand === mh,
    ).length;

    const prevMh = currentHero.loadout.mainHand;
    currentHero.loadout = sanitizeLoadoutForCombatant({
      ...currentHero.loadout,
      mainHand: mh,
      imbuedElement: run.imbuedMainHands[mh],
    });
    if (otherUsingCount >= ownedCount && otherIdx !== -1) {
      nextReserve[otherIdx].loadout = sanitizeLoadoutForCombatant({
        ...nextReserve[otherIdx].loadout,
        mainHand: prevMh,
        imbuedElement: run.imbuedMainHands[prevMh],
      });
    }
  } else if (slot === 'offHand') {
    const oh = itemId as OffHandId;
    if (oh === 'none') {
      currentHero.loadout.offHand = 'none';
    } else {
      const ownedCount = run.unlockedOffHands.filter((x) => x === oh).length;
      if (ownedCount === 0) return run;
      const otherIdx = nextReserve.findIndex(
        (h, i) => i !== targetIdx && h.loadout.offHand === oh,
      );
      const otherUsingCount = nextReserve.filter(
        (h, i) => i !== targetIdx && h.loadout.offHand === oh,
      ).length;

      const prevOh = currentHero.loadout.offHand;
      currentHero.loadout = sanitizeLoadoutForCombatant({
        ...currentHero.loadout,
        offHand: oh,
      });
      if (otherUsingCount >= ownedCount && otherIdx !== -1) {
        nextReserve[otherIdx].loadout = sanitizeLoadoutForCombatant({
          ...nextReserve[otherIdx].loadout,
          offHand: prevOh,
        });
      }
    }
  } else if (slot === 'armor') {
    const ar = itemId as ArmorId;
    const ownedCount = run.unlockedArmors.filter((x) => x === ar).length;
    if (ownedCount === 0) return run;
    const otherIdx = nextReserve.findIndex(
      (h, i) => i !== targetIdx && h.loadout.armor === ar,
    );
    const otherUsingCount = nextReserve.filter(
      (h, i) => i !== targetIdx && h.loadout.armor === ar,
    ).length;

    const prevArmor = currentHero.loadout.armor;
    currentHero.loadout.armor = ar;
    currentHero.loadout.armorElement = run.imbuedArmors?.[ar];
    currentHero.element = inferElementForDraft(currentHero.loadout.armorElement);
    if (otherUsingCount >= ownedCount && otherIdx !== -1) {
      nextReserve[otherIdx].loadout.armor = prevArmor;
      nextReserve[otherIdx].loadout.armorElement = run.imbuedArmors?.[prevArmor];
      nextReserve[otherIdx].element = inferElementForDraft(
        nextReserve[otherIdx].loadout.armorElement,
      );
    }
  } else if (slot === 'ring') {
    const rg = itemId as RingId;
    if (rg === 'none') {
      currentHero.loadout.ring = 'none';
    } else {
      const ownedCount = run.unlockedRings.filter((x) => x === rg).length;
      if (ownedCount === 0) return run;
      const otherIdx = nextReserve.findIndex(
        (h, i) => i !== targetIdx && h.loadout.ring === rg,
      );
      const otherUsingCount = nextReserve.filter(
        (h, i) => i !== targetIdx && h.loadout.ring === rg,
      ).length;

      const prevRing = currentHero.loadout.ring;
      currentHero.loadout.ring = rg;
      if (otherUsingCount >= ownedCount && otherIdx !== -1) {
        nextReserve[otherIdx].loadout.ring = prevRing;
      }
    }
  } else if (slot === 'amulet') {
    const am = itemId as AmuletId;
    if (am === 'none') {
      currentHero.loadout.amulet = 'none';
    } else {
      const ownedCount = run.unlockedAmulets.filter((x) => x === am).length;
      if (ownedCount === 0) return run;
      const otherIdx = nextReserve.findIndex(
        (h, i) => i !== targetIdx && h.loadout.amulet === am,
      );
      const otherUsingCount = nextReserve.filter(
        (h, i) => i !== targetIdx && h.loadout.amulet === am,
      ).length;

      const prevAmulet = currentHero.loadout.amulet;
      currentHero.loadout.amulet = am;
      if (otherUsingCount >= ownedCount && otherIdx !== -1) {
        nextReserve[otherIdx].loadout.amulet = prevAmulet;
      }
    }
  }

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
      hero.aptitude,
      hero.race,
      hero.loadout,
      hero.humanBonusAttrs,
      hero.baseAttributesOverride,
      sanctuary,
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

  const activeCats = getActiveProficiencyCategoriesForLoadout(hero.loadout);
  const nextProfs = { ...hero.proficiencies };
  const mult = hero.xpBonusMult ?? 1.3;

  for (const cat of activeCats) {
    const prev = nextProfs[cat] ?? { level: 1 as const, xp: 1 };
    const res = addCombatXpToProficiency(prev, cat, hero.aptitude, mult);
    nextProfs[cat] = res.next;
  }

  const nextReserve = run.reserveSquad.map((h) =>
    h.draftId === draftId ? { ...h, proficiencies: nextProfs } : h,
  );

  const next = syncSquadWithReserve({
    ...run,
    campActionAvailable: false,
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
      marketOffers: generateAct1MarketOffers(meta, (run.seed + stage.stageNumber * 37) % 10000),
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
        h.aptitude,
        h.race,
        h.loadout,
        h.humanBonusAttrs,
        h.baseAttributesOverride,
        sanctuary,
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
  const tomes = { ...run.tomes };
  const imbuedArmors = { ...run.imbuedArmors };
  let reserveSquad = [...run.reserveSquad];
  let outcomeText = '';

  const applyHpDamageToAll = (dmg: number) => {
    reserveSquad = reserveSquad.map((hero) => {
      const derived = computeDerivedUnitStats(
        hero.aptitude,
        hero.race,
        hero.loadout,
        hero.humanBonusAttrs,
        hero.baseAttributesOverride,
        sanctuary,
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
    const amt = choice.goldAmount ?? 25;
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
          hero.aptitude,
          hero.race,
          hero.loadout,
          hero.humanBonusAttrs,
          hero.baseAttributesOverride,
          sanctuary,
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
      gold += 15;
      outcomeText = `${rollSummary}O vento impediu o repouso completo, mas rendeu +15 Ouro.`;
    }
  } else if (choice.rewardKind === 'tome') {
    if (passed) {
      const cat = pickRandom(PROFICIENCY_ORDER);
      tomes[cat] = (tomes[cat] ?? 0) + 1;
      const bonusGold = choice.goldAmount ?? 0;
      gold += bonusGold;
      outcomeText = `${rollSummary}+1 Tomo de ${PROFICIENCY_CATEGORIES[cat].shortName}${bonusGold > 0 ? ` e +${bonusGold} Ouro` : ''}!`;
    } else {
      gold += 15;
      outcomeText = `${rollSummary}Não foi possível decifrar o tomo, mas encontrou +15 Ouro.`;
    }
  } else if (choice.rewardKind === 'imbue_armor') {
    if (passed) {
      const leader = activePool[0];
      const biomeElem = district.biomeElement;
      if (leader && imbuedArmors[leader.loadout.armor] !== biomeElem) {
        imbuedArmors[leader.loadout.armor] = biomeElem;
        outcomeText = `${rollSummary}${ARMORS[leader.loadout.armor].name} encantada com o elemento ${biomeElem}!`;
      } else {
        const cat = pickRandom(PROFICIENCY_ORDER);
        tomes[cat] = (tomes[cat] ?? 0) + 1;
        outcomeText = `${rollSummary}Armadura já sintonizada: recebeu +1 Tomo de ${PROFICIENCY_CATEGORIES[cat].shortName}!`;
      }
    } else {
      const dmg = choice.hpCost ?? 0;
      if (dmg > 0) applyHpDamageToAll(dmg);
      const fallbackGold = choice.goldAmount ?? 15;
      gold += fallbackGold;
      outcomeText = `${rollSummary}${dmg > 0 ? `Sofreu ${dmg} de dano e coletou ` : 'Recebeu '}+${fallbackGold} Ouro.`;
    }
  } else if (choice.rewardKind === 'gold_and_risk') {
    if (passed) {
      const amt = choice.goldAmount ?? 45;
      gold += amt;
      potions += 1;
      outcomeText = `${rollSummary}+${amt} Ouro e +1 Poção de Cura!`;
    } else {
      const dmg = choice.hpCost ?? 12;
      applyHpDamageToAll(dmg);
      gold += 15;
      outcomeText = `${rollSummary}Armadilha ativada: -${dmg} PV na reserva, mas recuperou +15 Ouro.`;
    }
  } else {
    gold += 20;
    outcomeText = `${rollSummary}+20 Ouro.`;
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
    tomes,
    imbuedArmors,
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
    hero.aptitude,
    hero.race,
    hero.loadout,
    hero.humanBonusAttrs,
    hero.baseAttributesOverride,
    sanctuary,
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

export function applyTrainingTomeInRun(
  run: RunState,
  draftId: string,
  category: ProficiencyCategoryId,
): RunState {
  const count = run.tomes[category] ?? 0;
  if (count <= 0) return run;

  let consumed = false;
  const nextReserve = run.reserveSquad.map((draft) => {
    if (draft.draftId !== draftId) return draft;
    const prev = draft.proficiencies[category] ?? { level: 1 as const, xp: 1 };
    const res = applyTrainingTomeToProficiency(prev);
    if (!res.applied) return draft;
    consumed = true;
    return {
      ...draft,
      proficiencies: {
        ...draft.proficiencies,
        [category]: res.next,
      },
    };
  });

  if (!consumed) return run;

  const next = syncSquadWithReserve({
    ...run,
    reserveSquad: nextReserve,
    tomes: { ...run.tomes, [category]: count - 1 },
  });
  saveRunState(next);
  return next;
}

export function setBranchChoiceInRun(
  run: RunState,
  draftId: string,
  category: ProficiencyCategoryId,
  branch: ProficiencyBranch,
): RunState {
  const nextReserve = run.reserveSquad.map((draft) => {
    if (draft.draftId !== draftId) return draft;
    const cur = draft.proficiencies[category];
    if (!cur || cur.level < 3 || cur.branch) return draft;
    return {
      ...draft,
      proficiencies: {
        ...draft.proficiencies,
        [category]: {
          ...cur,
          branch,
        },
      },
    };
  });
  const next = syncSquadWithReserve({ ...run, reserveSquad: nextReserve });
  saveRunState(next);
  return next;
}

export function buyMarketOfferInRun(run: RunState, offerId: string): RunState {
  const offer = run.marketOffers.find((o) => o.id === offerId);
  if (!offer || offer.purchased) return run;
  if (run.gold < offer.price) return run;

  const unlockedMainHands = [...run.unlockedMainHands];
  const unlockedOffHands = [...run.unlockedOffHands];
  const unlockedArmors = [...run.unlockedArmors];
  const unlockedRings = [...run.unlockedRings];
  const unlockedAmulets = [...run.unlockedAmulets];
  const tomes = { ...run.tomes };
  let potions = run.potions;
  let antidotes = run.antidotes;
  const reserveSquad = [...run.reserveSquad];
  const deployedIds = [...run.deployedIds];

  if (offer.kind === 'weapon' && offer.mainHandId) {
    unlockedMainHands.push(offer.mainHandId);
  } else if (offer.kind === 'offhand' && offer.offHandId) {
    unlockedOffHands.push(offer.offHandId);
  } else if (offer.kind === 'armor' && offer.armorId) {
    unlockedArmors.push(offer.armorId);
  } else if (offer.kind === 'ring' && offer.ringId) {
    unlockedRings.push(offer.ringId);
  } else if (offer.kind === 'amulet' && offer.amuletId) {
    unlockedAmulets.push(offer.amuletId);
  } else if (offer.kind === 'tome' && offer.tomeCategory) {
    tomes[offer.tomeCategory] = (tomes[offer.tomeCategory] ?? 0) + 1;
  } else if (offer.kind === 'potion') {
    potions += 1;
  } else if (offer.kind === 'antidote') {
    antidotes += 1;
  } else if (offer.kind === 'mercenary' && offer.mercenaryDraft) {
    const m = offer.mercenaryDraft;
    reserveSquad.push(m);
    unlockedMainHands.push(m.loadout.mainHand);
    if (m.loadout.offHand !== 'none') unlockedOffHands.push(m.loadout.offHand);
    unlockedArmors.push(m.loadout.armor);
    if (deployedIds.length < 4) deployedIds.push(m.draftId);
  }

  const nextOffers = run.marketOffers.map((o) =>
    o.id === offerId && o.kind !== 'potion' && o.kind !== 'antidote'
      ? { ...o, purchased: true }
      : o,
  );

  const next = syncSquadWithReserve({
    ...run,
    gold: run.gold - offer.price,
    potions,
    antidotes,
    tomes,
    reserveSquad,
    deployedIds,
    unlockedMainHands,
    unlockedOffHands,
    unlockedArmors,
    unlockedRings,
    unlockedAmulets,
    marketOffers: nextOffers,
  });
  saveRunState(next);
  return next;
}

export function getSellValueForItem(
  slot: 'mainHand' | 'offHand' | 'armor' | 'ring' | 'amulet',
  itemId: string,
): number {
  if (slot === 'mainHand') {
    return MAIN_HAND_WEAPONS[itemId as MainHandId]?.rarity === 'rare' ? 28 : 16;
  }
  if (slot === 'offHand') {
    return OFF_HAND_ITEMS[itemId as OffHandId]?.rarity === 'rare' ? 22 : 14;
  }
  if (slot === 'armor') {
    return ARMORS[itemId as ArmorId]?.physicalRd >= 10 ? 25 : 16;
  }
  return 22;
}

export function sellItemInBlacksmith(
  run: RunState,
  slot: 'mainHand' | 'offHand' | 'armor' | 'ring' | 'amulet',
  itemId: string,
): RunState {
  if (itemId === 'none') return run;
  const sellValue = getSellValueForItem(slot, itemId);

  const removeOne = <T extends string>(pool: T[], equippedCount: number): T[] | null => {
    const owned = pool.filter((x) => x === itemId).length;
    if (owned <= equippedCount) return null;
    const idx = pool.indexOf(itemId as T);
    if (idx === -1) return null;
    const copy = [...pool];
    copy.splice(idx, 1);
    return copy;
  };

  if (slot === 'mainHand') {
    const eq = run.reserveSquad.filter((h) => h.loadout.mainHand === itemId).length;
    const updated = removeOne(run.unlockedMainHands, eq);
    if (!updated) return run;
    const next = { ...run, gold: run.gold + sellValue, unlockedMainHands: updated };
    saveRunState(next);
    return next;
  }
  if (slot === 'offHand') {
    const eq = run.reserveSquad.filter((h) => h.loadout.offHand === itemId).length;
    const updated = removeOne(run.unlockedOffHands, eq);
    if (!updated) return run;
    const next = { ...run, gold: run.gold + sellValue, unlockedOffHands: updated };
    saveRunState(next);
    return next;
  }
  if (slot === 'armor') {
    const eq = run.reserveSquad.filter((h) => h.loadout.armor === itemId).length;
    const updated = removeOne(run.unlockedArmors, eq);
    if (!updated) return run;
    const next = { ...run, gold: run.gold + sellValue, unlockedArmors: updated };
    saveRunState(next);
    return next;
  }
  if (slot === 'ring') {
    const eq = run.reserveSquad.filter((h) => h.loadout.ring === itemId).length;
    const updated = removeOne(run.unlockedRings, eq);
    if (!updated) return run;
    const next = { ...run, gold: run.gold + sellValue, unlockedRings: updated };
    saveRunState(next);
    return next;
  }
  const eq = run.reserveSquad.filter((h) => h.loadout.amulet === itemId).length;
  const updated = removeOne(run.unlockedAmulets, eq);
  if (!updated) return run;
  const next = { ...run, gold: run.gold + sellValue, unlockedAmulets: updated };
  saveRunState(next);
  return next;
}

export function imbueWeaponInBlacksmith(
  run: RunState,
  mainHandId: MainHandId,
  element: ElementType,
): RunState {
  if (run.lockedDistrictId && !run.stageMarketUnlocked) return run;
  const cost = MAIN_HAND_WEAPONS[mainHandId].rarity === 'rare' ? 40 : 28;
  if (run.gold < cost) return run;
  if (!run.unlockedMainHands.includes(mainHandId)) return run;

  const nextImbued = {
    ...run.imbuedMainHands,
    [mainHandId]: element === 'Neutro' ? undefined : element,
  };
  if (element === 'Neutro') delete nextImbued[mainHandId];

  const next = syncSquadWithReserve({
    ...run,
    gold: run.gold - cost,
    imbuedMainHands: nextImbued,
  });
  saveRunState(next);
  return next;
}

export function imbueArmorInBlacksmith(
  run: RunState,
  armorId: ArmorId,
  element: ElementType,
): RunState {
  if (run.lockedDistrictId && !run.stageMarketUnlocked) return run;
  const cost = ARMORS[armorId].physicalRd >= 10 ? 35 : 24;
  if (run.gold < cost) return run;
  if (!run.unlockedArmors.includes(armorId)) return run;

  const nextImbuedArmors = {
    ...run.imbuedArmors,
    [armorId]: element === 'Neutro' ? undefined : element,
  };
  if (element === 'Neutro') delete nextImbuedArmors[armorId];

  const next = syncSquadWithReserve({
    ...run,
    gold: run.gold - cost,
    imbuedArmors: nextImbuedArmors,
  });
  saveRunState(next);
  return next;
}

function maybeUpgradeEnemySubclassForThreat(
  sub: MonsterSubclassId,
): MonsterSubclassId {
  if (sub === 'goblin_salteador') return 'goblin_emboscador';
  if (sub === 'goblin_mineiro') return 'goblin_emboscador';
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

  const redDrafts: UnitCustomizationDraft[] = card.enemies.map((spec) => {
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
    const d = createDefaultUnitDraft('red', spec.family, `${spec.label}${eliteSuffix}`, false);
    d.monsterSubclass = sub;
    d.hpScale = hpScale;
    d.rdBonus = tierRdBonus;
    d.forcedPos = spec.forcedPos;
    return d;
  });

  return { card, threatLevel: Math.min(MAX_DISTRICT_THREAT, threat + (tier - 1)), stageIndex, blueDrafts, redDrafts };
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
    case 'pit_push_trigger':
      return (stats.pitHazardsTriggered ?? 0) >= 1;
    case 'denial_profane_throne':
      return (stats.bossTurnsOnThrone ?? 0) <= 2;
  }
}

function pickRandomLootReward(
  run: RunState,
  excludeKinds: Array<RunRewardOption['kind']> = [],
): RunRewardOption {
  const slots: Array<'weapon' | 'offhand' | 'armor' | 'ring' | 'amulet' | 'tome'> = [
    'weapon',
    'offhand',
    'armor',
    'ring',
    'amulet',
    'tome',
  ];
  const filtered = slots.filter((s) => !excludeKinds.includes(s));
  const chosen = pickRandom(filtered.length > 0 ? filtered : slots);

  if (chosen === 'ring') {
    const pool = RING_ORDER.filter((id) => id !== 'none' && !run.unlockedRings.includes(id));
    const ringId = pickRandom(pool.length > 0 ? pool : RING_ORDER.filter((id) => id !== 'none'));
    const def = RINGS[ringId];
    return {
      id: `rw_rg_${ringId}_${Math.random().toString(36).slice(2, 5)}`,
      kind: 'ring',
      title: def.name,
      subtitle: `Anel · ${def.effectText}`,
      ringId,
    };
  }
  if (chosen === 'amulet') {
    const pool = AMULET_ORDER.filter((id) => id !== 'none' && !run.unlockedAmulets.includes(id));
    const amuletId = pickRandom(
      pool.length > 0 ? pool : AMULET_ORDER.filter((id) => id !== 'none'),
    );
    const def = AMULETS[amuletId];
    return {
      id: `rw_am_${amuletId}_${Math.random().toString(36).slice(2, 5)}`,
      kind: 'amulet',
      title: def.name,
      subtitle: `Amuleto · ${def.effectText}`,
      amuletId,
    };
  }
  if (chosen === 'armor') {
    const pool = ARMOR_ORDER.filter((id) => !run.unlockedArmors.includes(id));
    const armorId = pickRandom(pool.length > 0 ? pool : ARMOR_ORDER);
    const def = ARMORS[armorId];
    return {
      id: `rw_ar_${armorId}_${Math.random().toString(36).slice(2, 5)}`,
      kind: 'armor',
      title: def.name,
      subtitle: `Armadura · ${def.effectText}`,
      armorId,
    };
  }
  if (chosen === 'offhand') {
    const pool = OFF_HAND_ORDER.filter((id) => id !== 'none' && !run.unlockedOffHands.includes(id));
    const offHandId = pickRandom(pool.length > 0 ? pool : RARE_OFF_HANDS);
    const def = OFF_HAND_ITEMS[offHandId];
    return {
      id: `rw_oh_${offHandId}_${Math.random().toString(36).slice(2, 5)}`,
      kind: 'offhand',
      title: def.name,
      subtitle: `Mão Secundária · ${def.effectText}`,
      offHandId,
    };
  }
  if (chosen === 'tome') {
    const tomeCategory = pickRandom(PROFICIENCY_ORDER);
    const catDef = PROFICIENCY_CATEGORIES[tomeCategory];
    return {
      id: `rw_tm_${tomeCategory}_${Math.random().toString(36).slice(2, 5)}`,
      kind: 'tome',
      title: `Tomo: ${catDef.shortName}`,
      subtitle: '+1 Nível imediato em qualquer herói da Reserva.',
      tomeCategory,
    };
  }

  const unownedRare = RARE_MAIN_HANDS.filter((id) => !run.unlockedMainHands.includes(id));
  const mainHandId = pickRandom(
    unownedRare.length > 0 ? unownedRare : MAIN_HAND_ORDER,
  );
  const def = MAIN_HAND_WEAPONS[mainHandId];
  return {
    id: `rw_wp_${mainHandId}_${Math.random().toString(36).slice(2, 5)}`,
    kind: 'weapon',
    title: def.name,
    subtitle: `Arma · ${def.effectText}`,
    mainHandId,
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

  const updatedReserve = run.reserveSquad.map((draft) => {
    const unit = blueUnits.find(
      (u) => u.draftId === draft.draftId || u.name === draft.label,
    );
    if (!unit) return draft;

    const nextProfs = { ...draft.proficiencies };
    const mult = draft.xpBonusMult ?? 1.3;
    const usedCats =
      unit.usedProficiencies.length > 0
        ? unit.usedProficiencies
        : getActiveProficiencyCategoriesForLoadout(draft.loadout);

    for (const cat of usedCats) {
      const prev = nextProfs[cat] ?? { level: 1 as const, xp: 1 };
      const res = addCombatXpToProficiency(prev, cat, draft.aptitude, mult);
      nextProfs[cat] = res.next;
      xpSummaries.push({
        draftId: draft.draftId,
        unitName: draft.label,
        category: cat,
        xpAdded: res.xpAdded,
        prevLevel: prev.level,
        newLevel: res.next.level,
        needsBranchChoice: res.next.level >= 3 && !res.next.branch,
      });
    }

    const sanctuary = getRelicSanctuaryBonuses(meta);
    const derived = computeDerivedUnitStats(
      draft.aptitude,
      draft.race,
      draft.loadout,
      draft.humanBonusAttrs,
      draft.baseAttributesOverride,
      sanctuary,
    );

    if (!unit.alive) {
      return {
        ...draft,
        proficiencies: nextProfs,
        exhausted: true,
        startingHp: 1,
        startingPm: Math.max(0, unit.pm),
      };
    }

    return {
      ...draft,
      proficiencies: nextProfs,
      exhausted: false,
      startingHp: unit.hp >= derived.maxHp ? undefined : unit.hp,
      startingPm: unit.pm >= derived.maxPm ? undefined : unit.pm,
    };
  });

  // Evaluate Secondary Challenge & Gold
  const secondaryDone = evaluateSecondaryChallenge(card, stats);
  const secondaryGold = secondaryDone ? card.secondaryGoldBonus : 0;
  const totalGoldEarned = card.guaranteedGold + secondaryGold;

  // Rescue Mission Reward
  let rescuedHero: UnitCustomizationDraft | null = null;
  const nextUnlockedMain = [...run.unlockedMainHands];
  const nextUnlockedOff = [...run.unlockedOffHands];
  const nextUnlockedArmor = [...run.unlockedArmors];
  const nextDeployedIds = [...run.deployedIds];

  if (card.rescueHeroReward) {
    rescuedHero = rollRandomAct1Hero(
      meta,
      updatedReserve.map((h) => h.label),
      true,
    );
    updatedReserve.push(rescuedHero);
    nextUnlockedMain.push(rescuedHero.loadout.mainHand);
    if (rescuedHero.loadout.offHand !== 'none') {
      nextUnlockedOff.push(rescuedHero.loadout.offHand);
    }
    nextUnlockedArmor.push(rescuedHero.loadout.armor);
    if (nextDeployedIds.length < 4) {
      nextDeployedIds.push(rescuedHero.draftId);
    }
  }

  // Advance current District stage & check Mini-Boss completion
  const districtBossCleared = Boolean(card.isBossArena);
  const nextClearedCount = run.clearedDistrictsCount + (districtBossCleared ? 1 : 0);
  const nextGlobalTier = Math.min(4, 1 + nextClearedCount) as 1 | 2 | 3 | 4;
  const nextLockedDistrictId = districtBossCleared ? null : activeMission.districtId;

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
      // Escalate remaining districts when a Mini-Boss is defeated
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
    const opt1 = pickRandomLootReward(run);
    const opt2 = pickRandomLootReward(run, [opt1.kind]);
    const opt3: RunRewardOption = {
      id: `rw_gold_cache_${Date.now().toString(36)}`,
      kind: 'gold',
      title: districtBossCleared ? 'Tesouro do Chefe: 75 Ouro' : 'Baú de 45 Moedas de Ouro',
      subtitle: 'Ouro extra para o Ferreiro & Mercado do Acampamento.',
      goldAmount: districtBossCleared ? 75 : 45,
    };
    rewardChoices.push(opt1, opt2, opt3);
  }

  const nextRun = syncSquadWithReserve({
    ...run,
    active: !completedRun,
    gold: run.gold + totalGoldEarned,
    lastGoldEarned: totalGoldEarned,
    campActionAvailable: districtBossCleared ? true : run.campActionAvailable,
    lockedDistrictId: nextLockedDistrictId,
    clearedDistrictsCount: nextClearedCount,
    globalTier: nextGlobalTier,
    stageRestUnlocked: false,
    stageMarketUnlocked: false,
    activeEventId: null,
    activeEventResultText: null,
    reserveSquad: updatedReserve,
    deployedIds: nextDeployedIds,
    unlockedMainHands: nextUnlockedMain,
    unlockedOffHands: nextUnlockedOff,
    unlockedArmors: nextUnlockedArmor,
    districts: nextDistricts,
    marketOffers: districtBossCleared
      ? generateAct1MarketOffers(meta, Date.now() % 10000)
      : run.marketOffers,
    lastXpGains: xpSummaries,
    rewardChoices,
    lastRescuedHero: rescuedHero,
    lastSecondaryCompleted: secondaryDone,
    lastSecondaryBonusGold: secondaryGold,
    lastMissionName: card.name,
    awaitingReward: !completedRun,
    completedRun,
    failedRun: false,
    activeMission: undefined,
    act1Stats: nextAct1Stats,
  });

  saveRunState(nextRun);
  return nextRun;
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

  const unlockedMainHands = [...run.unlockedMainHands];
  const unlockedOffHands = [...run.unlockedOffHands];
  const unlockedArmors = [...run.unlockedArmors];
  const unlockedRings = [...run.unlockedRings];
  const unlockedAmulets = [...run.unlockedAmulets];
  const tomes = { ...run.tomes };
  let gold = run.gold;

  if (opt.kind === 'gold') {
    gold += opt.goldAmount ?? 45;
  } else if (opt.kind === 'weapon' && opt.mainHandId) {
    unlockedMainHands.push(opt.mainHandId);
  } else if (opt.kind === 'offhand' && opt.offHandId) {
    unlockedOffHands.push(opt.offHandId);
  } else if (opt.kind === 'armor' && opt.armorId) {
    unlockedArmors.push(opt.armorId);
  } else if (opt.kind === 'ring' && opt.ringId) {
    unlockedRings.push(opt.ringId);
  } else if (opt.kind === 'amulet' && opt.amuletId) {
    unlockedAmulets.push(opt.amuletId);
  } else if (opt.kind === 'tome' && opt.tomeCategory) {
    tomes[opt.tomeCategory] = (tomes[opt.tomeCategory] ?? 0) + 1;
  }

  const next = syncSquadWithReserve({
    ...run,
    gold,
    lastGoldEarned: undefined,
    unlockedMainHands,
    unlockedOffHands,
    unlockedArmors,
    unlockedRings,
    unlockedAmulets,
    tomes,
    rewardChoices: [],
    lastRescuedHero: null,
    lastSecondaryCompleted: undefined,
    lastSecondaryBonusGold: undefined,
    awaitingReward: false,
  });
  saveRunState(next);
  return next;
}

export function getDraftLevel4PassiveSummary(draft: UnitCustomizationDraft): string[] {
  const cats = getActiveProficiencyCategoriesForLoadout(draft.loadout);
  return getActiveLevel4Passives(cats, draft.proficiencies).map((p) => p.name);
}
