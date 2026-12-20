import {
  computeCanonicalAccuracy,
  computeCanonicalAttackIntervalSec,
  computeCanonicalAttributeCap,
  computeCanonicalCastTimeFactor,
  computeCanonicalCritChancePct,
  computeCanonicalFlee,
  computeCanonicalMagicAtk,
  computeCanonicalMaxHp,
  computeCanonicalMaxPm,
  computeCanonicalPerfectDodgePct,
  computeCanonicalPhysicalAtk,
  computeCanonicalProcChancePct,
  computeCanonicalRdFromDef,
  computeCanonicalStatusResistFromVig,
  computeDerivedWeaponPower,
} from './canonicalCombat';
import {
  aggregateActiveSetBonuses,
  AMULETS,
  ARMORS,
  HELMETS,
  MAIN_HAND_WEAPONS,
  OFF_HAND_ITEMS,
  RINGS,
  sanitizeLoadoutForCombatant,
} from './equipment';
import {
  getGeometricDefenseRefineBonus,
  getGeometricUtilityRefineResistBonus,
  getGeometricUtilityRefineStatBonus,
  getGeometricWeaponRefineBonus,
} from './itemInstances';
import { PROFESSION_DEFINITIONS, ProfessionId, resolveProfessionId } from './professions';
import { RACE_DEFINITIONS } from './races';
import { getSkillLevel } from './skillTree';
import {
  AttributeKey,
  DerivedUnitStats,
  EpicTriggerBonus,
  HeroSkillMap,
  ItemRarity,
  PrimaryAttributes,
  RaceId,
  RarePassiveBonus,
  TacticalStatusId,
  UnitCustomizationDraft,
  UnitLoadout,
} from './types';

export const BASE_ATTACK_DC = 17;

/** PA Máximo de Heróis: base 2 + 1 a cada 3 pontos de FOR. */
export function computeHeroMaxPa(forValue: number): number {
  return Math.max(2, 2 + Math.floor(Math.max(0, forValue) / 3));
}

/** Recuperação de PA por turno de Heróis: base 2 + 1 a cada 5 pontos de AGI. */
export function computeHeroPaRegen(agiValue: number): number {
  return Math.max(2, 2 + Math.floor(Math.max(0, agiValue) / 5));
}

function getRarityFlatBonus(rarity?: ItemRarity): number {
  if (rarity === 'epic') return 4;
  if (rarity === 'rare') return 2;
  return 0;
}

function getRarityAttrBonus(rarity?: ItemRarity): number {
  if (rarity === 'epic') return 2;
  if (rarity === 'rare') return 1;
  return 0;
}

const PRIMARY_ATTR_KEYS: AttributeKey[] = ['FOR', 'AGI', 'VIG', 'INT', 'DEX', 'SOR'];

/**
 * Seção 6.5.1 — Normaliza pontos alocados respeitando o teto individual 10 + Nível.
 * Qualquer ponto excedente é devolvido ao saldo attributePoints do herói.
 */
export function clampDraftAttributesToCap(draft: UnitCustomizationDraft): {
  draft: UnitCustomizationDraft;
  refundedPoints: number;
} {
  if (draft.isMonster) return { draft, refundedPoints: 0 };
  const safeLevel = Math.max(1, Math.floor(draft.level ?? 1));
  const cap = computeCanonicalAttributeCap(safeLevel);
  const prof = PROFESSION_DEFINITIONS[resolveProfessionId(draft.profession)];
  const baseAttrs: PrimaryAttributes = draft.baseAttributesOverride
    ? {
        ...draft.baseAttributesOverride,
        SOR: draft.baseAttributesOverride.SOR ?? prof.baseAttributes.SOR,
      }
    : { ...prof.baseAttributes };

  const currentAlloc = draft.allocatedAttributes ?? {};
  let refunded = 0;
  let changed = false;
  const nextAlloc: Partial<Record<AttributeKey, number>> = { ...currentAlloc };

  for (const key of PRIMARY_ATTR_KEYS) {
    const rawAlloc = Math.max(0, Math.floor(currentAlloc[key] ?? 0));
    if (rawAlloc === 0) continue;
    const baseVal = Math.max(0, Math.floor(baseAttrs[key] ?? 0));
    const maxAllowedAlloc = Math.max(0, cap - baseVal);
    if (rawAlloc > maxAllowedAlloc) {
      refunded += rawAlloc - maxAllowedAlloc;
      changed = true;
      if (maxAllowedAlloc > 0) nextAlloc[key] = maxAllowedAlloc;
      else delete nextAlloc[key];
    }
  }

  if (!changed) return { draft, refundedPoints: 0 };

  return {
    draft: {
      ...draft,
      allocatedAttributes: nextAlloc,
      attributePoints: Math.max(0, draft.attributePoints ?? 0) + refunded,
    },
    refundedPoints: refunded,
  };
}

export function computeDerivedUnitStats(
  profession: ProfessionId,
  raceId: RaceId,
  loadout: UnitLoadout,
  humanBonusAttrs?: [AttributeKey, AttributeKey],
  baseAttributesOverride?: PrimaryAttributes,
  metaBonus?: { hpBonus?: number; magicRdBonus?: number },
  skills?: HeroSkillMap,
  allocatedAttributes?: Partial<Record<AttributeKey, number>>,
  level = 1,
): DerivedUnitStats {
  const safeLevel = Math.max(1, Math.floor(level));
  const attributeCap = computeCanonicalAttributeCap(safeLevel);
  const safeProf = resolveProfessionId(profession);
  const prof = PROFESSION_DEFINITIONS[safeProf];
  const race = RACE_DEFINITIONS[raceId] ?? RACE_DEFINITIONS.human;
  const cleanLoadout = sanitizeLoadoutForCombatant(loadout, safeProf);
  const armor = ARMORS[cleanLoadout.armor] ?? ARMORS.riveted_chainmail;
  const mainHand = MAIN_HAND_WEAPONS[cleanLoadout.mainHand] ?? MAIN_HAND_WEAPONS.gladius_militar;
  const isTwoHanded = mainHand.hands === 2;
  const offHand = isTwoHanded
    ? OFF_HAND_ITEMS.none
    : (OFF_HAND_ITEMS[cleanLoadout.offHand] ?? OFF_HAND_ITEMS.none);
  const helmet = HELMETS[cleanLoadout.helmet ?? 'none'] ?? HELMETS.none;
  const ring = RINGS[cleanLoadout.ring] ?? RINGS.none;
  const amulet = AMULETS[cleanLoadout.amulet] ?? AMULETS.none;
  const setBonuses = aggregateActiveSetBonuses(cleanLoadout);

  const attrs: PrimaryAttributes = baseAttributesOverride
    ? { ...baseAttributesOverride, SOR: baseAttributesOverride.SOR ?? prof.baseAttributes.SOR }
    : { ...prof.baseAttributes };
  if (allocatedAttributes) {
    for (const key of Object.keys(allocatedAttributes) as AttributeKey[]) {
      attrs[key] = (attrs[key] ?? 0) + Math.max(0, Math.floor(allocatedAttributes[key] ?? 0));
    }
  }
  for (const key of Object.keys(race.attrMods) as AttributeKey[]) {
    attrs[key] += race.attrMods[key] ?? 0;
  }
  if (raceId === 'human' && humanBonusAttrs) {
    const [a, b] = humanBonusAttrs;
    attrs[a] += 1;
    if (b !== a) attrs[b] += 1;
  }

  // V2 Accessory Attribute Bonuses (+ Rarity +1/+2 on primary accessory attribute or fallback primary stat)
  let accessoryRarityHp = 0;
  let accessoryRarityPm = 0;
  let accessoryRarityFlee = 0;
  let accessoryRarityDc = 0;
  let accessoryRarityPhysRd = 0;
  let accessoryRarityMagRd = 0;

  if (ring.id !== 'none') {
    const ringAttrRarity = getRarityAttrBonus(cleanLoadout.ringRarity);
    if (ring.attrBonus && Object.keys(ring.attrBonus).length > 0) {
      const ringKeys = Object.keys(ring.attrBonus) as AttributeKey[];
      for (const key of ringKeys) {
        attrs[key] += ring.attrBonus[key] ?? 0;
      }
      const primaryRingAttr = ringKeys[0];
      if (primaryRingAttr) {
        attrs[primaryRingAttr] += ringAttrRarity;
      }
    } else if (ringAttrRarity > 0) {
      if (ring.maxHpBonus > 0) accessoryRarityHp += ringAttrRarity * 3;
      else if (ring.maxPmBonus > 0) accessoryRarityPm += ringAttrRarity * 2;
      else if (ring.fleeBonus > 0) accessoryRarityFlee += ringAttrRarity;
      else if (ring.dcBonus > 0 || (ring.rangedDcBonus ?? 0) > 0) accessoryRarityDc += ringAttrRarity;
      else accessoryRarityHp += ringAttrRarity * 3;
    }
  }
  if (amulet.id !== 'none') {
    const amuletAttrRarity = getRarityAttrBonus(cleanLoadout.amuletRarity);
    if (amulet.attrBonus && Object.keys(amulet.attrBonus).length > 0) {
      const amuletKeys = Object.keys(amulet.attrBonus) as AttributeKey[];
      for (const key of amuletKeys) {
        attrs[key] += amulet.attrBonus[key] ?? 0;
      }
      const primaryAmuletAttr = amuletKeys[0];
      if (primaryAmuletAttr) {
        attrs[primaryAmuletAttr] += amuletAttrRarity;
      }
    } else if (amuletAttrRarity > 0) {
      if ((amulet.physicalRdBonus ?? 0) > 0) accessoryRarityPhysRd += amuletAttrRarity;
      else if (amulet.magicRdBonus > 0) accessoryRarityMagRd += amuletAttrRarity;
      else if ((amulet.maxPmBonus ?? 0) > 0) accessoryRarityPm += amuletAttrRarity * 2;
      else if ((amulet.dcBonus ?? 0) > 0) accessoryRarityDc += amuletAttrRarity;
      else accessoryRarityMagRd += amuletAttrRarity;
    }
  }

  // Helmet attribute & refine bonuses
  const helmetRefine = Math.max(0, Math.min(5, cleanLoadout.helmetRefine ?? 0));
  const ringRefine = Math.max(0, Math.min(5, cleanLoadout.ringRefine ?? 0));
  const amuletRefine = Math.max(0, Math.min(5, cleanLoadout.amuletRefine ?? 0));
  const helmetRefineStat = helmet.id !== 'none' ? getGeometricUtilityRefineStatBonus(helmetRefine) : 0;
  const helmetRefineResist = helmet.id !== 'none' ? getGeometricUtilityRefineResistBonus(helmetRefine) : 0;
  const ringRefineStat = ring.id !== 'none' ? getGeometricUtilityRefineStatBonus(ringRefine) : 0;
  const amuletRefineStat = amulet.id !== 'none' ? getGeometricUtilityRefineStatBonus(amuletRefine) : 0;

  if (helmet.id !== 'none' && helmet.attrBonus) {
    for (const key of Object.keys(helmet.attrBonus) as AttributeKey[]) {
      attrs[key] += helmet.attrBonus[key] ?? 0;
    }
  }
  const helmetRarityAttr = helmet.id !== 'none' ? getRarityAttrBonus(cleanLoadout.helmetRarity) : 0;
  const helmetPhysRdExtra = helmet.category === 'Elmo' ? helmetRarityAttr + helmetRefineStat : 0;
  const helmetFleeExtra = helmet.category === 'Capuz' ? helmetRarityAttr + Math.ceil(helmetRefineStat / 2) : 0;
  const helmetPmExtra = helmet.category === 'Coroa/Tiara' ? helmetRarityAttr * 2 + helmetRefineStat : 0;
  const helmetMagRdExtra = helmet.category === 'Coroa/Tiara' ? Math.ceil(helmetRefineStat / 2) : 0;

  if (ringRefineStat > 0) {
    const ringKeys = ring.attrBonus ? (Object.keys(ring.attrBonus) as AttributeKey[]) : [];
    if (ringKeys[0]) attrs[ringKeys[0]] += Math.ceil(ringRefineStat / 2);
    else accessoryRarityHp += ringRefineStat * 2;
  }
  if (amuletRefineStat > 0) {
    const amKeys = amulet.attrBonus ? (Object.keys(amulet.attrBonus) as AttributeKey[]) : [];
    if (amKeys[0]) attrs[amKeys[0]] += Math.ceil(amuletRefineStat / 2);
    else accessoryRarityMagRd += Math.ceil(amuletRefineStat / 2);
  }

  // Equipment Set Primary Attribute Bonuses (cascade naturally into HP, PA, RD, ESQ, DC, Mov)
  for (const key of Object.keys(setBonuses.attrBonus) as AttributeKey[]) {
    attrs[key] += setBonuses.attrBonus[key] ?? 0;
  }

  // Collect Rare passives & Epic triggers from active equipped slots
  const activeRarePassives: RarePassiveBonus[] = [];
  const activeEpicTriggers: EpicTriggerBonus[] = [];
  if (cleanLoadout.armorRarity === 'rare' && cleanLoadout.armorRarePassive) {
    activeRarePassives.push(cleanLoadout.armorRarePassive);
  }
  if (cleanLoadout.armorRarity === 'epic' && cleanLoadout.armorEpicTrigger) {
    activeEpicTriggers.push(cleanLoadout.armorEpicTrigger);
  }
  if (helmet.id !== 'none') {
    if (cleanLoadout.helmetRarity === 'rare' && cleanLoadout.helmetRarePassive) {
      activeRarePassives.push(cleanLoadout.helmetRarePassive);
    }
    if (cleanLoadout.helmetRarity === 'epic' && cleanLoadout.helmetEpicTrigger) {
      activeEpicTriggers.push(cleanLoadout.helmetEpicTrigger);
    }
  }
  if (mainHand.id !== 'unarmed_fists') {
    if (cleanLoadout.mainHandRarity === 'rare' && cleanLoadout.mainHandRarePassive) {
      activeRarePassives.push(cleanLoadout.mainHandRarePassive);
    }
    if (cleanLoadout.mainHandRarity === 'epic' && cleanLoadout.mainHandEpicTrigger) {
      activeEpicTriggers.push(cleanLoadout.mainHandEpicTrigger);
    }
  }
  if (!isTwoHanded && offHand.id !== 'none') {
    if (cleanLoadout.offHandRarity === 'rare' && cleanLoadout.offHandRarePassive) {
      activeRarePassives.push(cleanLoadout.offHandRarePassive);
    }
    if (cleanLoadout.offHandRarity === 'epic' && cleanLoadout.offHandEpicTrigger) {
      activeEpicTriggers.push(cleanLoadout.offHandEpicTrigger);
    }
  }
  if (ring.id !== 'none') {
    if (cleanLoadout.ringRarity === 'rare' && cleanLoadout.ringRarePassive) {
      activeRarePassives.push(cleanLoadout.ringRarePassive);
    }
    if (cleanLoadout.ringRarity === 'epic' && cleanLoadout.ringEpicTrigger) {
      activeEpicTriggers.push(cleanLoadout.ringEpicTrigger);
    }
  }
  if (amulet.id !== 'none') {
    if (cleanLoadout.amuletRarity === 'rare' && cleanLoadout.amuletRarePassive) {
      activeRarePassives.push(cleanLoadout.amuletRarePassive);
    }
    if (cleanLoadout.amuletRarity === 'epic' && cleanLoadout.amuletEpicTrigger) {
      activeEpicTriggers.push(cleanLoadout.amuletEpicTrigger);
    }
  }

  const rareFleeBonus = activeRarePassives.filter((p) => p === 'flee_1').length;
  const rareDcBonus = activeRarePassives.filter((p) => p === 'dc_1').length;
  const rareHpBonus = activeRarePassives.filter((p) => p === 'hp_6').length * 6;
  const epicPmDiscount = activeEpicTriggers.filter((t) => t === 'pm_discount_1').length;
  const epicRangeBonus = activeEpicTriggers.filter((t) => t === 'range_1').length;
  const epicMoveBonus = activeEpicTriggers.filter((t) => t === 'move_1').length;

  // Passive skill attribute bonuses
  const owlEyeLvl = safeProf === 'archer' ? getSkillLevel(skills, 'archer_owl_eye') : 0;
  if (owlEyeLvl > 0) {
    attrs.DEX += owlEyeLvl;
  }

  const vultureEyeLvl = safeProf === 'archer' ? getSkillLevel(skills, 'archer_vulture_eye') : 0;
  const sword1hLvl =
    safeProf === 'swordsman' ? getSkillLevel(skills, 'swordsman_sword_1h_mastery') : 0;
  const sword2hLvl =
    safeProf === 'swordsman' ? getSkillLevel(skills, 'swordsman_sword_2h_mastery') : 0;
  const thiefDodgeLvl = safeProf === 'thief' ? getSkillLevel(skills, 'thief_improve_dodge') : 0;
  const snakeEyeLvl =
    safeProf === 'gunslinger' ? getSkillLevel(skills, 'gunslinger_snake_eye') : 0;
  const gunPrecLvl =
    safeProf === 'gunslinger' ? getSkillLevel(skills, 'gunslinger_single_action') : 0;
  const axeMaceLvl =
    safeProf === 'merchant' ? getSkillLevel(skills, 'merchant_axe_mace_mastery') : 0;
  const pushcartLvl = safeProf === 'merchant' ? getSkillLevel(skills, 'merchant_pushcart') : 0;

  // Seção 6.5.3 — PV = PV_base + 6*VIG + (Nível - 1)*(2 + VIG)
  const maxHp = Math.max(
    24,
    computeCanonicalMaxHp(prof.baseHp, attrs.VIG, safeLevel) +
      ring.maxHpBonus +
      accessoryRarityHp +
      rareHpBonus +
      setBonuses.maxHp +
      (metaBonus?.hpBonus ?? 0),
  );

  // Seção 6.5.3 — PM = 6 + 2*INT + (Nível - 1)*(1 + 0.5*INT)
  const maxPm = Math.max(
    4,
    computeCanonicalMaxPm(attrs.INT, safeLevel) +
      armor.maxPmBonus +
      helmet.maxPmBonus +
      helmetPmExtra +
      mainHand.maxPmBonus +
      offHand.maxPmBonus +
      ring.maxPmBonus +
      (amulet.maxPmBonus ?? 0) +
      accessoryRarityPm +
      setBonuses.maxPm,
  );

  const maxPa = computeHeroMaxPa(attrs.FOR);
  const paRegen = computeHeroPaRegen(attrs.AGI);

  const armorSpeedPenalty =
    (pushcartLvl >= 2 || setBonuses.negateArmorMovePenalty) && armor.speedMod < 0
      ? 0
      : armor.speedMod;
  const offHandSpeedPenalty =
    pushcartLvl >= 2 && (offHand.speedMod ?? 0) < 0 ? 0 : (offHand.speedMod ?? 0);
  const pushcartSpeedBonus = pushcartLvl >= 3 ? 1 : 0;
  const speed = Math.max(
    1,
    4 +
      Math.floor(attrs.AGI / 4) +
      race.speedBonus +
      armorSpeedPenalty +
      offHandSpeedPenalty +
      pushcartSpeedBonus +
      (amulet.speedBonus ?? 0) +
      setBonuses.move +
      epicMoveBonus,
  );
  const initMod = attrs.AGI * 2 + attrs.DEX + amulet.initBonus;

  const mainRefine = Math.max(0, Math.min(5, cleanLoadout.mainHandRefine ?? 0));
  const offRefine = isTwoHanded ? 0 : Math.max(0, Math.min(5, cleanLoadout.offHandRefine ?? 0));
  const armorRefine = Math.max(0, Math.min(5, cleanLoadout.armorRefine ?? 0));
  const armorRefineRd = getGeometricDefenseRefineBonus(armorRefine);

  const hasShield = !isTwoHanded && Boolean(offHand.isShield);
  const hasDualWield = !isTwoHanded && Boolean(offHand.isWeapon);
  const hasFreeOffHand = !isTwoHanded && offHand.id === 'none';

  const armorRarityRd = getRarityFlatBonus(cleanLoadout.armorRarity);
  const armorPhysRarityRd = armor.armorTier === 'mystic' ? 0 : armorRarityRd;
  const armorMagRarityRd = armor.armorTier === 'mystic' ? armorRarityRd : 0;

  const offRarityFlat =
    !isTwoHanded && offHand.id !== 'none' ? getRarityFlatBonus(cleanLoadout.offHandRarity) : 0;
  const isMagicShield = hasShield && (offHand.magicRd ?? 0) > offHand.physicalRd;
  const shieldPhysRarityRd = hasShield && !isMagicShield ? offRarityFlat : 0;
  const shieldMagRarityRd = hasShield && isMagicShield ? offRarityFlat : 0;

  const shieldRefineRd = hasShield ? getGeometricDefenseRefineBonus(offRefine) : 0;
  const shieldRd = hasShield
    ? offHand.physicalRd + shieldRefineRd + shieldPhysRarityRd
    : 0;

  const pushcartRdBonus = pushcartLvl >= 3 ? 2 : 0;
  // Seção 6.5.3 — DEF = equipamento + floor(VIG/2), DEFM = equipamento + floor(INT/3)
  const def = Math.max(
    0,
    armor.physicalRd +
      armorRefineRd +
      armorPhysRarityRd +
      helmet.physicalRd +
      helmetPhysRdExtra +
      offHand.physicalRd +
      shieldRefineRd +
      shieldPhysRarityRd +
      (amulet.physicalRdBonus ?? 0) +
      accessoryRarityPhysRd +
      setBonuses.physicalRd +
      Math.floor(Math.max(0, attrs.VIG) / 2) +
      race.physicalRdBonus +
      pushcartRdBonus,
  );
  const defm = Math.max(
    0,
    armor.magicRd +
      armorRefineRd +
      armorMagRarityRd +
      helmet.magicRd +
      helmetMagRdExtra +
      (offHand.magicRd ?? 0) +
      shieldMagRarityRd +
      amulet.magicRdBonus +
      accessoryRarityMagRd +
      setBonuses.magicRd +
      Math.floor(Math.max(0, attrs.INT) / 3) +
      (metaBonus?.magicRdBonus ?? 0),
  );
  const physicalRd = computeCanonicalRdFromDef(def);
  const magicRd = computeCanonicalRdFromDef(defm);
  // Seção 6.5.3 — Esquiva = floor(AGI * 0.8) + floor(Nível * 0.25) + equipamento/raça/passivas
  const baseFlee =
    computeCanonicalFlee(attrs.AGI, safeLevel) +
    race.fleeBonus +
    armor.fleeMod +
    helmet.fleeMod +
    helmetFleeExtra +
    mainHand.fleeMod +
    offHand.fleeMod +
    ring.fleeBonus +
    accessoryRarityFlee +
    rareFleeBonus +
    setBonuses.flee +
    thiefDodgeLvl;

  const cat = mainHand.weaponCategory;
  let passiveDcBonus = 0;
  let passiveDmgBonus = 0;
  let passiveRangeBonus = 0;

  if (owlEyeLvl > 0 && (cat === 'longbow_2h' || cat === 'crossbow_1h')) {
    passiveDcBonus += owlEyeLvl;
  }
  if (vultureEyeLvl > 0 && (cat === 'longbow_2h' || cat === 'crossbow_1h')) {
    passiveRangeBonus += vultureEyeLvl;
  }
  if (sword1hLvl > 0 && (cat === 'sword_1h' || cat === 'dagger_1h')) {
    passiveDcBonus += sword1hLvl;
    passiveDmgBonus += sword1hLvl * 2;
  }
  if (sword2hLvl > 0 && cat === 'sword_2h') {
    passiveDcBonus += sword2hLvl;
    passiveDmgBonus += sword2hLvl * 2;
  }
  if (snakeEyeLvl > 0 && (cat === 'pistol_1h' || cat === 'rifle_2h')) {
    passiveRangeBonus += snakeEyeLvl;
  }
  if (gunPrecLvl > 0 && (cat === 'pistol_1h' || cat === 'rifle_2h')) {
    passiveDcBonus += gunPrecLvl;
    passiveDmgBonus += gunPrecLvl * 2;
  }
  if (
    axeMaceLvl > 0 &&
    (cat === 'axe_1h' || cat === 'axe_2h' || cat === 'mace_1h' || cat === 'hammer_2h')
  ) {
    passiveDcBonus += axeMaceLvl;
    passiveDmgBonus += axeMaceLvl * 2;
  }

  // Strictly classify projectile weapons as ranged (keeps Reach-2 melee swords/greatswords melee!)
  const isRangedWeapon =
    cat === 'longbow_2h' ||
    cat === 'crossbow_1h' ||
    cat === 'pistol_1h' ||
    cat === 'rifle_2h';

  const attackDcBonus =
    attrs.DEX +
    mainHand.dcBonus +
    offHand.dcBonus +
    ring.dcBonus +
    (amulet.dcBonus ?? 0) +
    accessoryRarityDc +
    (isRangedWeapon ? (ring.rangedDcBonus ?? 0) : 0) +
    rareDcBonus +
    setBonuses.dc +
    passiveDcBonus;

  const weaponRange =
    mainHand.range +
    passiveRangeBonus +
    (isRangedWeapon ? (amulet.rangedRangeBonus ?? 0) + (helmet.rangedRangeBonus ?? 0) : 0) +
    setBonuses.range +
    (isRangedWeapon || mainHand.isMagic || mainHand.range >= 2 ? epicRangeBonus : 0);

  const mainRarityFlat =
    mainHand.id === 'unarmed_fists' ? 0 : getRarityFlatBonus(cleanLoadout.mainHandRarity);
  const mainPhysRarityBonus = !mainHand.isMagic ? mainRarityFlat : 0;
  const mainMagRarityBonus = mainHand.isMagic ? mainRarityFlat : 0;

  const offPhysRarityBonus =
    hasDualWield && offHand.id !== 'offhand_wand' ? offRarityFlat : 0;
  const offMagRarityBonus =
    (hasDualWield && offHand.id === 'offhand_wand') || offHand.offHandCategory === 'tome'
      ? offRarityFlat
      : 0;

  const mainRefineDmg = getGeometricWeaponRefineBonus(mainRefine);
  const offRefineDmg = getGeometricWeaponRefineBonus(offRefine);
  const mainPhysRefineBonus = !mainHand.isMagic ? mainRefineDmg : 0;
  const mainMagRefineBonus = mainHand.isMagic ? mainRefineDmg : 0;
  const offPhysRefineBonus =
    hasDualWield && offHand.id !== 'offhand_wand' ? offRefineDmg : 0;
  const offMagRefineBonus =
    hasDualWield && offHand.id === 'offhand_wand' ? offRefineDmg : 0;

  const isBluntOrAxe =
    cat === 'mace_1h' || cat === 'hammer_2h' || cat === 'axe_1h' || cat === 'axe_2h';
  const isUnarmedOrDagger = cat === 'unarmed' || cat === 'dagger_1h';
  const isFirearm = cat === 'pistol_1h' || cat === 'rifle_2h';

  const derivedMainWeapon = computeDerivedWeaponPower(mainHand);
  const weaponDamage =
    derivedMainWeapon.atk +
    mainPhysRefineBonus +
    mainPhysRarityBonus +
    passiveDmgBonus +
    (!mainHand.isMagic ? setBonuses.physicalDamage : 0) +
    (isRangedWeapon ? setBonuses.rangedDamage : 0) +
    (isUnarmedOrDagger ? setBonuses.unarmedOrDaggerDamage : 0) +
    (isFirearm ? setBonuses.firearmDamage : 0) +
    (isBluntOrAxe ? (ring.bluntDamageBonus ?? 0) : 0) +
    (!isRangedWeapon && !mainHand.isMagic
      ? ring.meleeDamageBonus +
        offHand.meleeDamageBonus +
        offPhysRefineBonus +
        offPhysRarityBonus
      : 0) +
    (isRangedWeapon && offHand.offHandCategory === 'pistol'
      ? offHand.meleeDamageBonus + offPhysRefineBonus + offPhysRarityBonus
      : 0);

  const magicGearDamage =
    derivedMainWeapon.matk +
    mainMagRefineBonus +
    mainMagRarityBonus +
    offHand.magicDamageBonus +
    offMagRefineBonus +
    offMagRarityBonus +
    setBonuses.magicDamage;

  const atk = computeCanonicalPhysicalAtk(weaponDamage, attrs);
  const matk = computeCanonicalMagicAtk(magicGearDamage, attrs);
  // Seção 6.5.3 — Precisão = 5 + floor(DEX * 1.2) + bônus de equipamento/passivas (sem dupla contagem de DEX)
  const gearAndPassiveDcBonus = attackDcBonus - attrs.DEX;
  const accuracy = Math.max(1, computeCanonicalAccuracy(attrs.DEX) + gearAndPassiveDcBonus);
  const perfectDodgeGearBonus = 0;
  const perfectDodge = computeCanonicalPerfectDodgePct(attrs.SOR, perfectDodgeGearBonus, 0);
  const critChanceBonus = 0;
  const critDamageBonus = 0;
  const baseCritChancePct = computeCanonicalCritChancePct(attrs.SOR, 2, critChanceBonus);
  const castTimeFactor = computeCanonicalCastTimeFactor(attrs.DEX);
  const castReductionPct = Math.round((1 - castTimeFactor) * 100);
  const attackIntervalSec = computeCanonicalAttackIntervalSec(attrs.AGI);
  const statusResistFromVig = computeCanonicalStatusResistFromVig(attrs.VIG);
  const procChancePct = computeCanonicalProcChancePct(attrs.SOR);
  const healSkillMult = 1 + Math.max(0, attrs.INT) / 40;
  const potionHealMult = 1 + Math.max(0, attrs.VIG) / 50;

  const spellPmDiscount =
    (safeProf === 'mage' && mainHand.weaponCategory === 'staff_2h'
      ? (mainHand.spellPmDiscount ?? 1)
      : 0) + epicPmDiscount;

  const supportPmDiscount =
    (armor.supportPmDiscount ?? 0) + (helmet.supportPmDiscount ?? 0) + epicPmDiscount;

  const healBonusPct =
    safeProf === 'acolyte' && mainHand.weaponCategory === 'staff_2h'
      ? (mainHand.healBonusPct ?? 15)
      : 0;

  const miracleRangeBonus =
    safeProf === 'acolyte' && mainHand.weaponCategory === 'staff_2h'
      ? (mainHand.miracleRangeBonus ?? 1)
      : 0;

  const requiresReloadAfterShot =
    Boolean(mainHand.doubleBasicShotWithReload) ||
    (Boolean(mainHand.requiresReloadWithOffhand) &&
      !isTwoHanded &&
      offHand.id !== 'none' &&
      !offHand.noReloadPenalty);

  const passiveHpRegenPerRound =
    (armor.hpRegenPerRound ?? 0) + (amulet.hpRegenPerRound ?? 0);

  const statusResistances: Partial<Record<TacticalStatusId, number>> = {};
  if (helmet.id !== 'none' && helmet.statusResistances) {
    for (const [k, v] of Object.entries(helmet.statusResistances) as Array<
      [TacticalStatusId, number]
    >) {
      if (v && v > 0) {
        statusResistances[k] = Math.min(100, v + helmetRefineResist);
      }
    }
  }
  const extraAccResist = Math.max(
    getGeometricUtilityRefineResistBonus(ringRefine),
    getGeometricUtilityRefineResistBonus(amuletRefine),
  );
  if (extraAccResist > 0) {
    for (const key of ['stunned', 'poisoned', 'bleeding', 'blind'] as TacticalStatusId[]) {
      statusResistances[key] = Math.min(100, (statusResistances[key] ?? 0) + Math.floor(extraAccResist / 2));
    }
  }

  return {
    attributes: attrs,
    maxHp,
    maxPm,
    maxPa,
    paRegen,
    speed,
    initMod,
    physicalRd,
    magicRd,
    baseFlee,
    attackDcBonus,
    weaponDamage,
    magicGearDamage,
    weaponRange,
    isRangedWeapon,
    shieldRd,
    hasDualWield,
    hasShield,
    hasFreeOffHand,
    isTwoHanded,
    spellPmDiscount,
    supportPmDiscount,
    healBonusPct,
    miracleRangeBonus,
    requiresReloadAfterShot,
    passiveHpRegenPerRound,
    setRangedRdBonus: setBonuses.rangedRd,
    setIgnorePhysicalRd: setBonuses.ignorePhysicalRd,
    setFireMagicDamageBonus: setBonuses.fireMagicDamage,
    setMagicDcBonus: setBonuses.magicDc,
    setFlatHealBonus: setBonuses.flatHealBonus,
    setBlessingStatBonus: setBonuses.blessingStatBonus,
    statusResistances,
    backpackCapacity: 4 + Math.max(0, attrs.FOR),
    atk,
    matk,
    def,
    defm,
    accuracy,
    perfectDodge,
    perfectDodgeGearBonus,
    critChanceBonus,
    critDamageBonus,
    castTimeFactor,
    attackIntervalSec,
    attributeCap,
    statusResistFromVig,
    procChancePct,
    healSkillMult,
    potionHealMult,
    castReductionPct,
    baseCritChancePct,
  };
}
