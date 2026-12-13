import {
  AMULETS,
  ARMORS,
  canProfessionUseMainHand,
  canProfessionUseOffHand,
  checkHeroMeetsItemRequirements,
  getEpicTriggerLabel,
  getRarePassiveLabel,
  HELMETS,
  inferElementForDraft,
  MAIN_HAND_WEAPONS,
  migrateAmuletId,
  migrateArmorId,
  migrateHelmetId,
  migrateMainHandId,
  migrateOffHandId,
  migrateRingId,
  OFF_HAND_ITEMS,
  RARITY_LABELS,
  RINGS,
  sanitizeLoadoutForCombatant,
} from './equipment';
import { resolveProfessionId } from './professions';
import {
  AmuletId,
  ArmorId,
  CampaignActId,
  ElementType,
  EpicTriggerBonus,
  EquipmentSlotKey,
  HelmetId,
  ItemRarity,
  MainHandId,
  OffHandId,
  OwnedItemInstance,
  RarePassiveBonus,
  RefineAttemptResult,
  RefineMaterialId,
  RingId,
  UnitCustomizationDraft,
} from './types';

export const MAX_REFINE_LEVEL = 5;
export const REFINE_MATERIAL_COSTS: readonly number[] = [1, 2, 4, 8, 16];
export const REFINE_SUCCESS_RATES: readonly number[] = [100, 90, 80, 70, 60];
export const GEOMETRIC_WEAPON_REFINE_DMG: readonly number[] = [0, 2, 4, 8, 16, 32];
export const GEOMETRIC_DEFENSE_REFINE_RD: readonly number[] = [0, 1, 2, 4, 8, 14];
export const GEOMETRIC_UTILITY_REFINE_STAT: readonly number[] = [0, 1, 2, 4, 6, 8];
export const GEOMETRIC_UTILITY_REFINE_RESIST: readonly number[] = [0, 10, 20, 40, 60, 100];

export function getActRefineCap(actId: CampaignActId = 0): number {
  if (actId === 0 || actId === 1) return 2;
  if (actId === 2) return 4;
  return 5;
}

export function getTowerRefineCap(floor = 1): number {
  if (floor <= 5) return 2;
  if (floor <= 12) return 4;
  return 5;
}

export function getGeometricWeaponRefineBonus(refineLevel = 0): number {
  const lvl = Math.max(0, Math.min(MAX_REFINE_LEVEL, refineLevel));
  return GEOMETRIC_WEAPON_REFINE_DMG[lvl] ?? 0;
}

export function getGeometricDefenseRefineBonus(refineLevel = 0): number {
  const lvl = Math.max(0, Math.min(MAX_REFINE_LEVEL, refineLevel));
  return GEOMETRIC_DEFENSE_REFINE_RD[lvl] ?? 0;
}

export function getGeometricUtilityRefineStatBonus(refineLevel = 0): number {
  const lvl = Math.max(0, Math.min(MAX_REFINE_LEVEL, refineLevel));
  return GEOMETRIC_UTILITY_REFINE_STAT[lvl] ?? 0;
}

export function getGeometricUtilityRefineResistBonus(refineLevel = 0): number {
  const lvl = Math.max(0, Math.min(MAX_REFINE_LEVEL, refineLevel));
  return GEOMETRIC_UTILITY_REFINE_RESIST[lvl] ?? 0;
}

export function getRefineCost(currentLevel: number): number {
  if (currentLevel < 0 || currentLevel >= MAX_REFINE_LEVEL) return 0;
  return REFINE_MATERIAL_COSTS[currentLevel] ?? 0;
}

export function getRefineSuccessChance(currentLevel: number): number {
  if (currentLevel < 0 || currentLevel >= MAX_REFINE_LEVEL) return 0;
  return REFINE_SUCCESS_RATES[currentLevel] ?? 0;
}

export function migrateSlotItemId(slot: EquipmentSlotKey, itemId: string): string {
  if (slot === 'mainHand') return migrateMainHandId(itemId);
  if (slot === 'offHand') return migrateOffHandId(itemId);
  if (slot === 'armor') return migrateArmorId(itemId);
  if (slot === 'helmet') return migrateHelmetId(itemId);
  if (slot === 'ring') return migrateRingId(itemId);
  return migrateAmuletId(itemId);
}

/**
 * Roll Normal / Rare / Epic rarity scaled by floor/tier and boss encounters.
 */
export function rollItemRarity(
  tierOrFloor = 1,
  isBoss = false,
  rng: () => number = Math.random,
): ItemRarity {
  const tier = Math.max(1, tierOrFloor);
  const roll = rng();
  if (isBoss) {
    const epicChance = Math.min(0.65, 0.25 + (tier - 1) * 0.05);
    return roll < epicChance ? 'epic' : 'rare';
  }
  const epicChance = Math.min(0.28, 0.04 + (tier - 1) * 0.03);
  const rareChance = Math.min(0.5, 0.2 + (tier - 1) * 0.04);
  if (roll < epicChance) return 'epic';
  if (roll < epicChance + rareChance) return 'rare';
  return 'normal';
}

/**
 * Roll the corresponding Rare passive or Epic trigger for an item slot & base item.
 */
export function rollRarityBonuses(
  rarity: ItemRarity,
  slot: EquipmentSlotKey,
  itemId: string,
  rng: () => number = Math.random,
): { rarePassive?: RarePassiveBonus; epicTrigger?: EpicTriggerBonus } {
  if (rarity === 'normal') return {};
  if (rarity === 'rare') {
    const pool: RarePassiveBonus[] = ['flee_1', 'dc_1', 'hp_6'];
    const picked = pool[Math.floor(rng() * pool.length)] ?? 'hp_6';
    return { rarePassive: picked };
  }

  let pool: EpicTriggerBonus[] = ['bleed_20', 'burn_20', 'pm_discount_1', 'range_1', 'move_1'];
  if (slot === 'mainHand') {
    const def = MAIN_HAND_WEAPONS[itemId as MainHandId];
    const isRangedOrMagic =
      def &&
      (def.isMagic ||
        def.weaponCategory === 'longbow_2h' ||
        def.weaponCategory === 'crossbow_1h' ||
        def.weaponCategory === 'pistol_1h' ||
        def.weaponCategory === 'rifle_2h');
    pool = isRangedOrMagic
      ? ['bleed_20', 'burn_20', 'pm_discount_1', 'range_1']
      : ['bleed_20', 'burn_20', 'move_1'];
  } else if (slot === 'armor' || slot === 'offHand') {
    pool = ['move_1', 'pm_discount_1', 'bleed_20', 'burn_20'];
  }
  const picked = pool[Math.floor(rng() * pool.length)] ?? 'move_1';
  return { epicTrigger: picked };
}

export function getRarityBonusSummary(
  slot: EquipmentSlotKey,
  itemId: string,
  rarity?: ItemRarity,
  rarePassive?: RarePassiveBonus,
  epicTrigger?: EpicTriggerBonus,
): string {
  const r: ItemRarity = rarity ?? 'normal';
  if (r === 'normal') return '';
  const flat = r === 'epic' ? 4 : 2;
  const attrFlat = r === 'epic' ? 2 : 1;
  let primary = '';
  if (slot === 'mainHand') {
    const def = MAIN_HAND_WEAPONS[itemId as MainHandId];
    primary = def?.isMagic ? `+${flat} Dano Mág` : `+${flat} Dano`;
  } else if (slot === 'armor') {
    const def = ARMORS[itemId as ArmorId];
    primary = def?.armorTier === 'mystic' ? `+${flat} RD Mág` : `+${flat} RD Fís`;
  } else if (slot === 'offHand') {
    const def = OFF_HAND_ITEMS[itemId as OffHandId];
    if (def?.isShield) {
      primary = (def.magicRd ?? 0) > def.physicalRd ? `+${flat} RD Mág` : `+${flat} RD Fís`;
    } else if (def?.id === 'offhand_wand' || def?.offHandCategory === 'tome') {
      primary = `+${flat} Dano Mág`;
    } else {
      primary = `+${flat} Dano`;
    }
  } else if (slot === 'helmet') {
    const def = HELMETS[itemId as HelmetId];
    if (def?.category === 'Elmo') primary = `+${attrFlat} RD Fís`;
    else if (def?.category === 'Capuz') primary = `+${attrFlat} ESQ`;
    else primary = `+${attrFlat * 2} PM`;
  } else if (slot === 'ring') {
    const def = RINGS[itemId as RingId];
    const key = def?.attrBonus ? Object.keys(def.attrBonus)[0] : undefined;
    if (key) {
      primary = `+${attrFlat} ${key}`;
    } else if (def?.maxHpBonus && def.maxHpBonus > 0) {
      primary = `+${attrFlat * 3} PV`;
    } else if (def?.maxPmBonus && def.maxPmBonus > 0) {
      primary = `+${attrFlat * 2} PM`;
    } else if (def?.fleeBonus && def.fleeBonus > 0) {
      primary = `+${attrFlat} ESQ`;
    } else if ((def?.dcBonus ?? 0) > 0 || (def?.rangedDcBonus ?? 0) > 0) {
      primary = `+${attrFlat} DC`;
    } else {
      primary = `+${attrFlat * 3} PV`;
    }
  } else {
    const def = AMULETS[itemId as AmuletId];
    const key = def?.attrBonus ? Object.keys(def.attrBonus)[0] : undefined;
    if (key) {
      primary = `+${attrFlat} ${key}`;
    } else if ((def?.physicalRdBonus ?? 0) > 0) {
      primary = `+${attrFlat} RD Fís`;
    } else if ((def?.magicRdBonus ?? 0) > 0) {
      primary = `+${attrFlat} RD Mág`;
    } else if ((def?.maxPmBonus ?? 0) > 0) {
      primary = `+${attrFlat * 2} PM`;
    } else if ((def?.dcBonus ?? 0) > 0) {
      primary = `+${attrFlat} DC`;
    } else {
      primary = `+${attrFlat} RD Mág`;
    }
  }
  const extra =
    r === 'rare' && rarePassive
      ? ` · ${getRarePassiveLabel(rarePassive)}`
      : r === 'epic' && epicTrigger
        ? ` · ${getEpicTriggerLabel(epicTrigger)}`
        : '';
  return `${RARITY_LABELS[r]}: ${primary}${extra}`;
}

/**
 * Oridecon refines ALL weapons (main-hand weapons except unarmed fists, plus off-hand weapons).
 * Elunium refines Armors and Shields.
 */
export function getRefineMaterialForItem(
  slot: EquipmentSlotKey,
  itemId: string,
): RefineMaterialId | null {
  if (slot === 'mainHand') {
    if (itemId === 'unarmed_fists' || !MAIN_HAND_WEAPONS[itemId as MainHandId]) return null;
    return 'oridecon';
  }
  if (slot === 'offHand') {
    if (itemId === 'none') return null;
    const def = OFF_HAND_ITEMS[itemId as OffHandId];
    if (!def) return null;
    if (def.isWeapon) return 'oridecon';
    if (def.isShield) return 'elunium';
    return null;
  }
  if (slot === 'armor') {
    return ARMORS[itemId as ArmorId] ? 'elunium' : null;
  }
  if (slot === 'helmet') {
    return itemId !== 'none' && HELMETS[itemId as HelmetId] ? 'elunium' : null;
  }
  if (slot === 'ring') {
    return itemId !== 'none' && RINGS[itemId as RingId] ? 'elunium' : null;
  }
  if (slot === 'amulet') {
    return itemId !== 'none' && AMULETS[itemId as AmuletId] ? 'elunium' : null;
  }
  return null;
}

/**
 * Elemental imbuing in the Blacksmith is strictly limited to non-elemental MELEE weapons and ARMORS.
 * Bows, crossbows, firearms, staves, wands, tomes, relics, symbols, and innate elemental weapons cannot be imbued.
 */
export function canImbueElementOnItem(slot: EquipmentSlotKey, itemId: string): boolean {
  if (slot === 'armor') {
    return Boolean(ARMORS[itemId as ArmorId]);
  }
  if (slot === 'mainHand') {
    if (itemId === 'unarmed_fists') return false;
    const def = MAIN_HAND_WEAPONS[itemId as MainHandId];
    if (!def) return false;
    if (def.isMagic || def.isSupportItem || def.cannotImbue || def.innateElement) return false;
    const cat = def.weaponCategory;
    if (
      cat === 'longbow_2h' ||
      cat === 'crossbow_1h' ||
      cat === 'pistol_1h' ||
      cat === 'rifle_2h'
    ) {
      return false;
    }
    return true;
  }
  return false;
}

export function getItemBaseName(slot: EquipmentSlotKey, itemId: string): string {
  if (slot === 'mainHand') return MAIN_HAND_WEAPONS[itemId as MainHandId]?.name ?? itemId;
  if (slot === 'offHand') return OFF_HAND_ITEMS[itemId as OffHandId]?.name ?? itemId;
  if (slot === 'armor') return ARMORS[itemId as ArmorId]?.name ?? itemId;
  if (slot === 'helmet') return HELMETS[itemId as HelmetId]?.name ?? itemId;
  if (slot === 'ring') return RINGS[itemId as RingId]?.name ?? itemId;
  return AMULETS[itemId as AmuletId]?.name ?? itemId;
}

export function formatRefinedName(
  baseName: string,
  refineLevel?: number,
  uid?: number,
): string {
  const lvl = Math.max(0, Math.min(MAX_REFINE_LEVEL, refineLevel ?? 0));
  const plus = lvl > 0 ? ` +${lvl}` : '';
  const tag = uid !== undefined ? ` [${uid}]` : '';
  return `${baseName}${plus}${tag}`;
}

export function formatItemInstanceLabel(
  inst: Pick<
    OwnedItemInstance,
    'uid' | 'slot' | 'itemId' | 'refineLevel' | 'imbuedElement' | 'rarity'
  >,
  includeElement = false,
): string {
  const baseName = getItemBaseName(inst.slot, inst.itemId);
  const core = formatRefinedName(baseName, inst.refineLevel, inst.uid);
  const parts = [core];
  if (inst.rarity && inst.rarity !== 'normal') {
    parts.push(RARITY_LABELS[inst.rarity]);
  }
  if (includeElement) {
    const innate =
      inst.slot === 'mainHand'
        ? MAIN_HAND_WEAPONS[inst.itemId as MainHandId]?.innateElement
        : undefined;
    const elem = innate ?? inst.imbuedElement;
    if (elem && elem !== 'Neutro') {
      parts.push(elem);
    }
  }
  return parts.join(' · ');
}

export function getRefineBonusSummary(
  slot: EquipmentSlotKey,
  itemId: string,
  refineLevel: number,
): string {
  const lvl = Math.max(0, Math.min(MAX_REFINE_LEVEL, refineLevel));
  if (lvl <= 0) return 'Sem aprimoramento';
  if (slot === 'mainHand' || (slot === 'offHand' && OFF_HAND_ITEMS[itemId as OffHandId]?.isWeapon)) {
    const dmg = getGeometricWeaponRefineBonus(lvl);
    const isMagic =
      (slot === 'mainHand' && Boolean(MAIN_HAND_WEAPONS[itemId as MainHandId]?.isMagic)) ||
      (slot === 'offHand' && itemId === 'offhand_wand');
    return isMagic ? `+${dmg} Dano Mágico` : `+${dmg} Dano Físico`;
  }
  if (slot === 'armor' || (slot === 'offHand' && OFF_HAND_ITEMS[itemId as OffHandId]?.isShield)) {
    const rd = getGeometricDefenseRefineBonus(lvl);
    if (slot === 'armor') return `+${rd} RD Física e +${rd} RD Mágica`;
    return `+${rd} RD Física (Escudo)`;
  }
  if (slot === 'helmet' || slot === 'ring' || slot === 'amulet') {
    const stat = getGeometricUtilityRefineStatBonus(lvl);
    const resist = getGeometricUtilityRefineResistBonus(lvl);
    const resistText = resist >= 100 ? 'Imune à condição' : `+${resist}% Resist.`;
    return `+${stat} Status · ${resistText}`;
  }
  return '';
}

export function getHeroUidForSlot(
  hero: UnitCustomizationDraft,
  slot: EquipmentSlotKey,
): number | undefined {
  if (slot === 'mainHand') return hero.loadout.mainHandUid;
  if (slot === 'offHand') return hero.loadout.offHandUid;
  if (slot === 'armor') return hero.loadout.armorUid;
  if (slot === 'helmet') return hero.loadout.helmetUid;
  if (slot === 'ring') return hero.loadout.ringUid;
  return hero.loadout.amuletUid;
}

export function findEquippedHeroForInstance(
  roster: UnitCustomizationDraft[],
  inst: OwnedItemInstance,
): UnitCustomizationDraft | undefined {
  return roster.find((h) => getHeroUidForSlot(h, inst.slot) === inst.uid);
}

export function addItemInstance(
  instances: OwnedItemInstance[],
  nextItemUid: number,
  slot: EquipmentSlotKey,
  itemId: string,
  options?: {
    refineLevel?: number;
    imbuedElement?: ElementType;
    rarity?: ItemRarity;
    rarePassive?: RarePassiveBonus;
    epicTrigger?: EpicTriggerBonus;
  },
): {
  instances: OwnedItemInstance[];
  nextItemUid: number;
  created: OwnedItemInstance | null;
} {
  const migratedId = migrateSlotItemId(slot, itemId);
  if (
    (slot === 'mainHand' && migratedId === 'unarmed_fists') ||
    (slot !== 'mainHand' && slot !== 'armor' && migratedId === 'none')
  ) {
    return { instances, nextItemUid, created: null };
  }
  const uid = Math.max(1, nextItemUid);
  const validImbue =
    options?.imbuedElement &&
    options.imbuedElement !== 'Neutro' &&
    canImbueElementOnItem(slot, migratedId)
      ? options.imbuedElement
      : undefined;
  const rarity: ItemRarity = options?.rarity ?? 'normal';
  const bonuses =
    rarity === 'normal'
      ? {}
      : rarity === 'rare'
        ? {
            rarePassive:
              options?.rarePassive ??
              rollRarityBonuses('rare', slot, migratedId).rarePassive,
          }
        : {
            epicTrigger:
              options?.epicTrigger ??
              rollRarityBonuses('epic', slot, migratedId).epicTrigger,
          };

  const created: OwnedItemInstance = {
    uid,
    slot,
    itemId: migratedId,
    rarity,
    ...bonuses,
    refineLevel: Math.max(0, Math.min(MAX_REFINE_LEVEL, options?.refineLevel ?? 0)),
    ...(validImbue ? { imbuedElement: validImbue } : {}),
  };
  return {
    instances: [...instances, created],
    nextItemUid: uid + 1,
    created,
  };
}

export function deriveLegacyUnlockedPools(instances: OwnedItemInstance[]): {
  unlockedMainHands: MainHandId[];
  unlockedOffHands: OffHandId[];
  unlockedArmors: ArmorId[];
  unlockedHelmets: HelmetId[];
  unlockedRings: RingId[];
  unlockedAmulets: AmuletId[];
} {
  const unlockedMainHands: MainHandId[] = [];
  const unlockedOffHands: OffHandId[] = ['none'];
  const unlockedArmors: ArmorId[] = [];
  const unlockedHelmets: HelmetId[] = [];
  const unlockedRings: RingId[] = [];
  const unlockedAmulets: AmuletId[] = [];

  for (const inst of instances) {
    if (inst.slot === 'mainHand' && inst.itemId !== 'unarmed_fists') {
      unlockedMainHands.push(inst.itemId as MainHandId);
    } else if (inst.slot === 'offHand' && inst.itemId !== 'none') {
      unlockedOffHands.push(inst.itemId as OffHandId);
    } else if (inst.slot === 'armor') {
      unlockedArmors.push(inst.itemId as ArmorId);
    } else if (inst.slot === 'helmet' && inst.itemId !== 'none') {
      unlockedHelmets.push(inst.itemId as HelmetId);
    } else if (inst.slot === 'ring' && inst.itemId !== 'none') {
      unlockedRings.push(inst.itemId as RingId);
    } else if (inst.slot === 'amulet' && inst.itemId !== 'none') {
      unlockedAmulets.push(inst.itemId as AmuletId);
    }
  }
  return {
    unlockedMainHands,
    unlockedOffHands,
    unlockedArmors,
    unlockedHelmets,
    unlockedRings,
    unlockedAmulets,
  };
}

/**
 * Hydrates missing OwnedItemInstance[] from legacy RunState/TowerState saves and
 * guarantees every hero's equipped slots reference distinct, valid OwnedItemInstance UIDs
 * with synchronized refineLevel, rarity, passives/triggers & imbuedElement.
 */
export function hydrateAndSyncItemInstances(params: {
  roster: UnitCustomizationDraft[];
  existingInstances?: OwnedItemInstance[];
  existingNextUid?: number;
  legacyMainHands?: MainHandId[];
  legacyOffHands?: OffHandId[];
  legacyArmors?: ArmorId[];
  legacyHelmets?: HelmetId[];
  legacyRings?: RingId[];
  legacyAmulets?: AmuletId[];
  legacyImbuedMainHands?: Partial<Record<MainHandId, ElementType>>;
  legacyImbuedArmors?: Partial<Record<ArmorId, ElementType>>;
}): {
  roster: UnitCustomizationDraft[];
  itemInstances: OwnedItemInstance[];
  nextItemUid: number;
  unlockedMainHands: MainHandId[];
  unlockedOffHands: OffHandId[];
  unlockedArmors: ArmorId[];
  unlockedHelmets: HelmetId[];
  unlockedRings: RingId[];
  unlockedAmulets: AmuletId[];
} {
  let instances: OwnedItemInstance[] = Array.isArray(params.existingInstances)
    ? params.existingInstances.map((inst) => {
        const migratedId = migrateSlotItemId(inst.slot, inst.itemId);
        return {
          ...inst,
          itemId: migratedId,
          rarity: inst.rarity ?? 'normal',
          refineLevel: Math.max(0, Math.min(MAX_REFINE_LEVEL, inst.refineLevel ?? 0)),
          imbuedElement:
            inst.imbuedElement &&
            inst.imbuedElement !== 'Neutro' &&
            canImbueElementOnItem(inst.slot, migratedId)
              ? inst.imbuedElement
              : undefined,
        };
      })
    : [];

  let nextUid = Math.max(
    1,
    params.existingNextUid ?? 1,
    ...instances.map((i) => i.uid + 1),
  );

  // Migrate legacy saves that didn't have itemInstances yet
  if (instances.length === 0) {
    const pushLegacy = (
      slot: EquipmentSlotKey,
      itemId: string,
      imbue?: ElementType,
    ) => {
      const added = addItemInstance(instances, nextUid, slot, itemId, {
        imbuedElement: imbue,
      });
      instances = added.instances;
      nextUid = added.nextItemUid;
    };

    for (const mh of params.legacyMainHands ?? []) {
      pushLegacy('mainHand', mh, params.legacyImbuedMainHands?.[mh]);
    }
    for (const oh of params.legacyOffHands ?? []) {
      if (oh !== 'none') pushLegacy('offHand', oh);
    }
    for (const ar of params.legacyArmors ?? []) {
      pushLegacy('armor', ar, params.legacyImbuedArmors?.[ar]);
    }
    for (const rg of params.legacyRings ?? []) {
      if (rg !== 'none') pushLegacy('ring', rg);
    }
    for (const am of params.legacyAmulets ?? []) {
      if (am !== 'none') pushLegacy('amulet', am);
    }
  }

  const byUid = new Map<number, OwnedItemInstance>();
  for (const inst of instances) byUid.set(inst.uid, inst);

  const claimedUids = new Set<number>();

  const claimInstance = (
    slot: EquipmentSlotKey,
    itemId: string,
    preferredUid?: number,
    fallbackImbue?: ElementType,
    fallbackRefine?: number,
    fallbackRarity?: ItemRarity,
    fallbackRarePassive?: RarePassiveBonus,
    fallbackEpicTrigger?: EpicTriggerBonus,
  ): OwnedItemInstance | null => {
    const safeId = migrateSlotItemId(slot, itemId);
    if (
      (slot === 'mainHand' && safeId === 'unarmed_fists') ||
      (slot !== 'mainHand' && slot !== 'armor' && safeId === 'none')
    ) {
      return null;
    }

    if (preferredUid !== undefined) {
      const exact = byUid.get(preferredUid);
      if (exact && exact.slot === slot && !claimedUids.has(exact.uid)) {
        claimedUids.add(exact.uid);
        return exact;
      }
    }

    const match = instances.find(
      (i) => i.slot === slot && i.itemId === safeId && !claimedUids.has(i.uid),
    );
    if (match) {
      claimedUids.add(match.uid);
      return match;
    }

    // Ensure every equipped item has a backing physical instance
    const added = addItemInstance(instances, nextUid, slot, safeId, {
      imbuedElement: fallbackImbue,
      refineLevel: fallbackRefine,
      rarity: fallbackRarity,
      rarePassive: fallbackRarePassive,
      epicTrigger: fallbackEpicTrigger,
    });
    instances = added.instances;
    nextUid = added.nextItemUid;
    if (added.created) {
      byUid.set(added.created.uid, added.created);
      claimedUids.add(added.created.uid);
    }
    return added.created;
  };

  const syncedRoster = params.roster.map((h) => {
    const prof = resolveProfessionId(h.profession);
    const clean = sanitizeLoadoutForCombatant(h.loadout, prof);

    const mhInst = claimInstance(
      'mainHand',
      clean.mainHand,
      clean.mainHandUid,
      clean.imbuedElement,
      clean.mainHandRefine,
      clean.mainHandRarity,
      clean.mainHandRarePassive,
      clean.mainHandEpicTrigger,
    );
    const ohInst = claimInstance(
      'offHand',
      clean.offHand,
      clean.offHandUid,
      undefined,
      clean.offHandRefine,
      clean.offHandRarity,
      clean.offHandRarePassive,
      clean.offHandEpicTrigger,
    );
    const arInst = claimInstance(
      'armor',
      clean.armor,
      clean.armorUid,
      clean.armorElement,
      clean.armorRefine,
      clean.armorRarity,
      clean.armorRarePassive,
      clean.armorEpicTrigger,
    );
    const hmInst = claimInstance(
      'helmet',
      clean.helmet ?? 'none',
      clean.helmetUid,
      undefined,
      clean.helmetRefine,
      clean.helmetRarity,
      clean.helmetRarePassive,
      clean.helmetEpicTrigger,
    );
    const rgInst = claimInstance(
      'ring',
      clean.ring,
      clean.ringUid,
      undefined,
      clean.ringRefine ?? 0,
      clean.ringRarity,
      clean.ringRarePassive,
      clean.ringEpicTrigger,
    );
    const amInst = claimInstance(
      'amulet',
      clean.amulet,
      clean.amuletUid,
      undefined,
      clean.amuletRefine ?? 0,
      clean.amuletRarity,
      clean.amuletRarePassive,
      clean.amuletEpicTrigger,
    );

    const resolvedMain = (mhInst?.itemId as MainHandId | undefined) ?? clean.mainHand;
    const resolvedOff = (ohInst?.itemId as OffHandId | undefined) ?? clean.offHand;
    const resolvedArmor = (arInst?.itemId as ArmorId | undefined) ?? clean.armor;
    const resolvedHelmet = (hmInst?.itemId as HelmetId | undefined) ?? (clean.helmet ?? 'none');
    const resolvedRing = (rgInst?.itemId as RingId | undefined) ?? clean.ring;
    const resolvedAmulet = (amInst?.itemId as AmuletId | undefined) ?? clean.amulet;

    const finalLoadout = sanitizeLoadoutForCombatant(
      {
        ...clean,
        mainHand: resolvedMain,
        mainHandUid: mhInst?.uid,
        mainHandRefine: mhInst?.refineLevel ?? 0,
        mainHandRarity: mhInst?.rarity ?? 'normal',
        mainHandRarePassive: mhInst?.rarePassive,
        mainHandEpicTrigger: mhInst?.epicTrigger,
        imbuedElement:
          mhInst?.imbuedElement && canImbueElementOnItem('mainHand', resolvedMain)
            ? mhInst.imbuedElement
            : undefined,
        offHand: resolvedOff,
        offHandUid: ohInst?.uid,
        offHandRefine: ohInst?.refineLevel ?? 0,
        offHandRarity: ohInst?.rarity ?? 'normal',
        offHandRarePassive: ohInst?.rarePassive,
        offHandEpicTrigger: ohInst?.epicTrigger,
        armor: resolvedArmor,
        armorUid: arInst?.uid,
        armorRefine: arInst?.refineLevel ?? 0,
        armorRarity: arInst?.rarity ?? 'normal',
        armorRarePassive: arInst?.rarePassive,
        armorEpicTrigger: arInst?.epicTrigger,
        armorElement: arInst?.imbuedElement,
        helmet: resolvedHelmet,
        helmetUid: hmInst?.uid,
        helmetRefine: hmInst?.refineLevel ?? 0,
        helmetRarity: hmInst?.rarity ?? 'normal',
        helmetRarePassive: hmInst?.rarePassive,
        helmetEpicTrigger: hmInst?.epicTrigger,
        ring: resolvedRing,
        ringUid: rgInst?.uid,
        ringRefine: rgInst?.refineLevel ?? 0,
        ringRarity: rgInst?.rarity ?? 'normal',
        ringRarePassive: rgInst?.rarePassive,
        ringEpicTrigger: rgInst?.epicTrigger,
        amulet: resolvedAmulet,
        amuletUid: amInst?.uid,
        amuletRefine: amInst?.refineLevel ?? 0,
        amuletRarity: amInst?.rarity ?? 'normal',
        amuletRarePassive: amInst?.rarePassive,
        amuletEpicTrigger: amInst?.epicTrigger,
      },
      prof,
    );

    return {
      ...h,
      profession: prof,
      element: inferElementForDraft(finalLoadout.armorElement),
      loadout: finalLoadout,
    };
  });

  const legacyPools = deriveLegacyUnlockedPools(instances);
  return {
    roster: syncedRoster,
    itemInstances: instances,
    nextItemUid: nextUid,
    ...legacyPools,
  };
}

/**
 * Equip a specific item instance (by uid) or unequip ('none' / 'unarmed_fists') for a hero.
 * If another hero currently holds that exact instance UID, performs a clean 1-to-1 swap.
 */
export function equipItemInstanceForRoster(
  roster: UnitCustomizationDraft[],
  instances: OwnedItemInstance[],
  draftId: string,
  slot: EquipmentSlotKey,
  targetUidOrNone: number | 'none' | 'unarmed_fists',
): UnitCustomizationDraft[] | null {
  const nextRoster = roster.map((h) => ({
    ...h,
    loadout: { ...h.loadout },
  }));
  const targetIdx = nextRoster.findIndex((h) => h.draftId === draftId);
  if (targetIdx === -1) return null;
  const currentHero = nextRoster[targetIdx];
  const heroProf = resolveProfessionId(currentHero.profession);

  // Handle explicit unequip
  if (targetUidOrNone === 'none' || targetUidOrNone === 'unarmed_fists') {
    if (slot === 'mainHand') {
      if (!canProfessionUseMainHand(heroProf, 'unarmed_fists')) return null;
      currentHero.loadout = sanitizeLoadoutForCombatant(
        {
          ...currentHero.loadout,
          mainHand: 'unarmed_fists',
          mainHandUid: undefined,
          mainHandRefine: 0,
          mainHandRarity: 'normal',
          mainHandRarePassive: undefined,
          mainHandEpicTrigger: undefined,
          imbuedElement: undefined,
        },
        heroProf,
      );
      return nextRoster;
    }
    if (slot === 'offHand') {
      currentHero.loadout.offHand = 'none';
      currentHero.loadout.offHandUid = undefined;
      currentHero.loadout.offHandRefine = 0;
      currentHero.loadout.offHandRarity = 'normal';
      currentHero.loadout.offHandRarePassive = undefined;
      currentHero.loadout.offHandEpicTrigger = undefined;
      return nextRoster;
    }
    if (slot === 'helmet') {
      currentHero.loadout.helmet = 'none';
      currentHero.loadout.helmetUid = undefined;
      currentHero.loadout.helmetRefine = 0;
      currentHero.loadout.helmetRarity = 'normal';
      currentHero.loadout.helmetRarePassive = undefined;
      currentHero.loadout.helmetEpicTrigger = undefined;
      return nextRoster;
    }
    if (slot === 'ring') {
      currentHero.loadout.ring = 'none';
      currentHero.loadout.ringUid = undefined;
      currentHero.loadout.ringRefine = 0;
      currentHero.loadout.ringRarity = 'normal';
      currentHero.loadout.ringRarePassive = undefined;
      currentHero.loadout.ringEpicTrigger = undefined;
      return nextRoster;
    }
    if (slot === 'amulet') {
      currentHero.loadout.amulet = 'none';
      currentHero.loadout.amuletUid = undefined;
      currentHero.loadout.amuletRefine = 0;
      currentHero.loadout.amuletRarity = 'normal';
      currentHero.loadout.amuletRarePassive = undefined;
      currentHero.loadout.amuletEpicTrigger = undefined;
      return nextRoster;
    }
    return null;
  }

  const inst = instances.find((i) => i.uid === targetUidOrNone && i.slot === slot);
  if (!inst) return null;

  // Enforce Level + Attribute equipment requirements
  const reqCheck = checkHeroMeetsItemRequirements(currentHero, slot, inst.itemId);
  if (!reqCheck.ok) return null;

  const otherIdx = nextRoster.findIndex(
    (h, idx) => idx !== targetIdx && getHeroUidForSlot(h, slot) === inst.uid,
  );
  const prevUid = getHeroUidForSlot(currentHero, slot);
  const prevInst =
    prevUid !== undefined ? instances.find((i) => i.uid === prevUid && i.slot === slot) : undefined;

  if (slot === 'mainHand') {
    const mh = inst.itemId as MainHandId;
    if (!canProfessionUseMainHand(heroProf, mh)) return null;
    if (otherIdx !== -1) {
      const otherHero = nextRoster[otherIdx];
      const otherProf = resolveProfessionId(otherHero.profession);
      const swapMh: MainHandId = prevInst ? (prevInst.itemId as MainHandId) : 'unarmed_fists';
      if (!canProfessionUseMainHand(otherProf, swapMh)) {
        const claimed = new Set(
          nextRoster.map((h) => h.loadout.mainHandUid).filter((u): u is number => u !== undefined),
        );
        const freeCompat = instances.find(
          (i) =>
            i.slot === 'mainHand' &&
            i.uid !== inst.uid &&
            !claimed.has(i.uid) &&
            canProfessionUseMainHand(otherProf, i.itemId as MainHandId),
        );
        if (!freeCompat) return null;
        otherHero.loadout = sanitizeLoadoutForCombatant(
          {
            ...otherHero.loadout,
            mainHand: freeCompat.itemId as MainHandId,
            mainHandUid: freeCompat.uid,
            mainHandRefine: freeCompat.refineLevel,
            mainHandRarity: freeCompat.rarity ?? 'normal',
            mainHandRarePassive: freeCompat.rarePassive,
            mainHandEpicTrigger: freeCompat.epicTrigger,
            imbuedElement: freeCompat.imbuedElement,
          },
          otherProf,
        );
      } else {
        otherHero.loadout = sanitizeLoadoutForCombatant(
          {
            ...otherHero.loadout,
            mainHand: swapMh,
            mainHandUid: prevInst?.uid,
            mainHandRefine: prevInst?.refineLevel ?? 0,
            mainHandRarity: prevInst?.rarity ?? 'normal',
            mainHandRarePassive: prevInst?.rarePassive,
            mainHandEpicTrigger: prevInst?.epicTrigger,
            imbuedElement: prevInst?.imbuedElement,
          },
          otherProf,
        );
      }
    }
    currentHero.loadout = sanitizeLoadoutForCombatant(
      {
        ...currentHero.loadout,
        mainHand: mh,
        mainHandUid: inst.uid,
        mainHandRefine: inst.refineLevel,
        mainHandRarity: inst.rarity ?? 'normal',
        mainHandRarePassive: inst.rarePassive,
        mainHandEpicTrigger: inst.epicTrigger,
        imbuedElement: inst.imbuedElement,
      },
      heroProf,
    );
    return nextRoster;
  }

  if (slot === 'offHand') {
    const oh = inst.itemId as OffHandId;
    if (!canProfessionUseOffHand(heroProf, currentHero.loadout.mainHand, oh)) return null;
    if (otherIdx !== -1) {
      const otherHero = nextRoster[otherIdx];
      const otherProf = resolveProfessionId(otherHero.profession);
      const canSwapPrev =
        prevInst &&
        canProfessionUseOffHand(otherProf, otherHero.loadout.mainHand, prevInst.itemId as OffHandId);
      otherHero.loadout = sanitizeLoadoutForCombatant(
        {
          ...otherHero.loadout,
          offHand: canSwapPrev ? (prevInst!.itemId as OffHandId) : 'none',
          offHandUid: canSwapPrev ? prevInst!.uid : undefined,
          offHandRefine: canSwapPrev ? prevInst!.refineLevel : 0,
          offHandRarity: canSwapPrev ? (prevInst!.rarity ?? 'normal') : 'normal',
          offHandRarePassive: canSwapPrev ? prevInst!.rarePassive : undefined,
          offHandEpicTrigger: canSwapPrev ? prevInst!.epicTrigger : undefined,
        },
        otherProf,
      );
    }
    currentHero.loadout = sanitizeLoadoutForCombatant(
      {
        ...currentHero.loadout,
        offHand: oh,
        offHandUid: inst.uid,
        offHandRefine: inst.refineLevel,
        offHandRarity: inst.rarity ?? 'normal',
        offHandRarePassive: inst.rarePassive,
        offHandEpicTrigger: inst.epicTrigger,
      },
      heroProf,
    );
    return nextRoster;
  }

  if (slot === 'armor') {
    const ar = inst.itemId as ArmorId;
    if (otherIdx !== -1) {
      const otherHero = nextRoster[otherIdx];
      if (!prevInst) return null;
      otherHero.loadout.armor = prevInst.itemId as ArmorId;
      otherHero.loadout.armorUid = prevInst.uid;
      otherHero.loadout.armorRefine = prevInst.refineLevel;
      otherHero.loadout.armorRarity = prevInst.rarity ?? 'normal';
      otherHero.loadout.armorRarePassive = prevInst.rarePassive;
      otherHero.loadout.armorEpicTrigger = prevInst.epicTrigger;
      otherHero.loadout.armorElement = prevInst.imbuedElement;
      otherHero.element = inferElementForDraft(prevInst.imbuedElement);
    }
    currentHero.loadout.armor = ar;
    currentHero.loadout.armorUid = inst.uid;
    currentHero.loadout.armorRefine = inst.refineLevel;
    currentHero.loadout.armorRarity = inst.rarity ?? 'normal';
    currentHero.loadout.armorRarePassive = inst.rarePassive;
    currentHero.loadout.armorEpicTrigger = inst.epicTrigger;
    currentHero.loadout.armorElement = inst.imbuedElement;
    currentHero.element = inferElementForDraft(inst.imbuedElement);
    return nextRoster;
  }

  if (slot === 'helmet') {
    const hm = inst.itemId as HelmetId;
    if (otherIdx !== -1) {
      const canSwap =
        prevInst && checkHeroMeetsItemRequirements(nextRoster[otherIdx], 'helmet', prevInst.itemId).ok;
      nextRoster[otherIdx].loadout.helmet = canSwap ? (prevInst!.itemId as HelmetId) : 'none';
      nextRoster[otherIdx].loadout.helmetUid = canSwap ? prevInst!.uid : undefined;
      nextRoster[otherIdx].loadout.helmetRefine = canSwap ? prevInst!.refineLevel : 0;
      nextRoster[otherIdx].loadout.helmetRarity = canSwap ? (prevInst!.rarity ?? 'normal') : 'normal';
      nextRoster[otherIdx].loadout.helmetRarePassive = canSwap ? prevInst!.rarePassive : undefined;
      nextRoster[otherIdx].loadout.helmetEpicTrigger = canSwap ? prevInst!.epicTrigger : undefined;
    }
    currentHero.loadout.helmet = hm;
    currentHero.loadout.helmetUid = inst.uid;
    currentHero.loadout.helmetRefine = inst.refineLevel;
    currentHero.loadout.helmetRarity = inst.rarity ?? 'normal';
    currentHero.loadout.helmetRarePassive = inst.rarePassive;
    currentHero.loadout.helmetEpicTrigger = inst.epicTrigger;
    return nextRoster;
  }

  if (slot === 'ring') {
    const rg = inst.itemId as RingId;
    if (otherIdx !== -1) {
      nextRoster[otherIdx].loadout.ring = prevInst ? (prevInst.itemId as RingId) : 'none';
      nextRoster[otherIdx].loadout.ringUid = prevInst?.uid;
      nextRoster[otherIdx].loadout.ringRefine = prevInst?.refineLevel ?? 0;
      nextRoster[otherIdx].loadout.ringRarity = prevInst?.rarity ?? 'normal';
      nextRoster[otherIdx].loadout.ringRarePassive = prevInst?.rarePassive;
      nextRoster[otherIdx].loadout.ringEpicTrigger = prevInst?.epicTrigger;
    }
    currentHero.loadout.ring = rg;
    currentHero.loadout.ringUid = inst.uid;
    currentHero.loadout.ringRefine = inst.refineLevel;
    currentHero.loadout.ringRarity = inst.rarity ?? 'normal';
    currentHero.loadout.ringRarePassive = inst.rarePassive;
    currentHero.loadout.ringEpicTrigger = inst.epicTrigger;
    return nextRoster;
  }

  // amulet
  const am = inst.itemId as AmuletId;
  if (otherIdx !== -1) {
    nextRoster[otherIdx].loadout.amulet = prevInst ? (prevInst.itemId as AmuletId) : 'none';
    nextRoster[otherIdx].loadout.amuletUid = prevInst?.uid;
    nextRoster[otherIdx].loadout.amuletRefine = prevInst?.refineLevel ?? 0;
    nextRoster[otherIdx].loadout.amuletRarity = prevInst?.rarity ?? 'normal';
    nextRoster[otherIdx].loadout.amuletRarePassive = prevInst?.rarePassive;
    nextRoster[otherIdx].loadout.amuletEpicTrigger = prevInst?.epicTrigger;
  }
  currentHero.loadout.amulet = am;
  currentHero.loadout.amuletUid = inst.uid;
  currentHero.loadout.amuletRefine = inst.refineLevel;
  currentHero.loadout.amuletRarity = inst.rarity ?? 'normal';
  currentHero.loadout.amuletRarePassive = inst.rarePassive;
  currentHero.loadout.amuletEpicTrigger = inst.epicTrigger;
  return nextRoster;
}

export function performRefineItemInstance(
  instances: OwnedItemInstance[],
  uid: number,
  oridecon: number,
  elunium: number,
  maxAllowedLevel = MAX_REFINE_LEVEL,
  unifiedForgeFragments?: number,
): {
  nextInstances: OwnedItemInstance[];
  nextOridecon: number;
  nextElunium: number;
  nextForgeFragments: number;
  result: RefineAttemptResult;
} | null {
  const target = instances.find((i) => i.uid === uid);
  if (!target) return null;
  const material = getRefineMaterialForItem(target.slot, target.itemId);
  if (!material) return null;
  const cap = Math.max(1, Math.min(MAX_REFINE_LEVEL, maxAllowedLevel));
  const prevLevel = Math.max(0, Math.min(MAX_REFINE_LEVEL, target.refineLevel ?? 0));
  if (prevLevel >= cap) return null;

  const cost = getRefineCost(prevLevel);
  const chancePct = getRefineSuccessChance(prevLevel);

  const useFragments = unifiedForgeFragments !== undefined;
  const available = useFragments
    ? unifiedForgeFragments
    : material === 'oridecon'
      ? oridecon
      : elunium;
  if (available < cost) return null;

  const roll = Math.floor(Math.random() * 100) + 1;
  const success = roll <= chancePct;
  // Safe refine: item is NEVER destroyed on failure; only materials are spent
  const nextLevel = success ? prevLevel + 1 : prevLevel;

  const nextInstances = success
    ? instances.map((i) => (i.uid === uid ? { ...i, refineLevel: nextLevel } : i))
    : instances;

  const nextOridecon = !useFragments && material === 'oridecon' ? oridecon - cost : oridecon;
  const nextElunium = !useFragments && material === 'elunium' ? elunium - cost : elunium;
  const nextForgeFragments = useFragments ? unifiedForgeFragments - cost : 0;
  const updatedInst = success ? { ...target, refineLevel: nextLevel } : target;

  return {
    nextInstances,
    nextOridecon,
    nextElunium,
    nextForgeFragments,
    result: {
      success,
      uid,
      itemLabel: formatItemInstanceLabel(updatedInst),
      prevLevel,
      nextLevel,
      chancePct,
      roll,
      material,
      cost,
    },
  };
}
