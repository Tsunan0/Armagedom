import { pickRandomHeroHeadId } from './heroHeads';
import {
  AmuletId,
  ArmorId,
  AttributeKey,
  DistrictId,
  ElementType,
  EquipmentRequirements,
  EquipmentSetId,
  EquipmentSlotKey,
  HelmetId,
  ItemRarity,
  MainHandId,
  MonsterFamilyId,
  OffHandCategory,
  OffHandId,
  PrimaryAttributes,
  ProfessionId,
  RaceId,
  RingId,
  TacticalStatusId,
  UnitClassId,
  UnitCustomizationDraft,
  UnitLoadout,
  WeaponCategory,
} from './types';
import {
  PROFESSION_DEFINITIONS,
  PROFESSION_ORDER,
  resolveProfessionId,
} from './professions';
import { getDefaultHumanAttrsForProfession } from './races';

export interface ArmorItem {
  id: ArmorId;
  name: string;
  isApprentice?: boolean;
  setId?: EquipmentSetId;
  category: string;
  armorTier: 'heavy' | 'medium' | 'light' | 'mystic';
  physicalRd: number;
  magicRd: number;
  rangedRdBonus?: number;
  fireIceRdBonus?: number;
  fireRdBonus?: number;
  fleeMod: number;
  rangedFleeBonus?: number;
  immuneToWeatherPenalties?: boolean;
  thornsMeleeDamage?: number;
  hpRegenPerRound?: number;
  evadePoisonReflect?: boolean;
  supportPmDiscount?: number;
  maxPmBonus: number;
  speedMod: number;
  isHeavy: boolean;
  effectText: string;
  recommendedProfessions: ProfessionId[];
}

export interface MainHandItem {
  id: MainHandId;
  name: string;
  isApprentice?: boolean;
  setId?: EquipmentSetId;
  damageTypeLabel: string;
  weaponCategory: WeaponCategory;
  rarity: 'starter' | 'rare';
  hands: 1 | 2;
  isMagic: boolean;
  isSupportItem?: boolean;
  requiresReloadWithOffhand?: boolean;
  doubleBasicShotWithReload?: boolean;
  spellPmDiscount?: number;
  healBonusPct?: number;
  miracleRangeBonus?: number;
  passiveIgnoreRdPct?: number;
  ignoreFlatRd?: number;
  powerStatOverride?: AttributeKey;
  useBestOfForAgi?: boolean;
  allowThiefUnarmed?: boolean;
  critMarginBonus?: number;
  cleaveFront3?: boolean;
  onHitBleed?: { damage: number; turns: number };
  onHitPoison?: { damage: number; turns: number };
  onHitSlowChancePct?: number;
  innateElement?: ElementType;
  cannotImbue?: boolean;
  pushOnHit?: number;
  pushOnCrit?: number;
  wallSlamStun?: boolean;
  critMultiplier?: number;
  backstabZeroFleeChancePct?: number;
  shredRdOnHit?: { amount: number; maxTotal: number };
  doubleForOnHighOrProne?: boolean;
  ignoreRdVsUndeadShadow?: boolean;
  longRangeDcBonus?: { minDist: number; dcBonus: number };
  igniteFlammable2x2?: boolean;
  damage: number;
  dcBonus: number;
  range: number;
  fleeMod: number;
  magicDamageBonus: number;
  maxPmBonus: number;
  effectText: string;
  recommendedProfessions: ProfessionId[];
}

export interface OffHandItem {
  id: OffHandId;
  name: string;
  isApprentice?: boolean;
  setId?: EquipmentSetId;
  category: string;
  offHandCategory: OffHandCategory;
  rarity: 'starter' | 'rare';
  isShield?: boolean;
  isWeapon?: boolean;
  physicalRd: number;
  magicRd?: number;
  rangedRdBonus?: number;
  speedMod?: number;
  reflectSingleTargetMagicPct?: number;
  noReloadPenalty?: boolean;
  fleeMod: number;
  fleeVsMeleeBonus: number;
  meleeDamageBonus: number;
  dcBonus: number;
  magicDamageBonus: number;
  maxPmBonus: number;
  effectText: string;
  recommendedProfessions: ProfessionId[];
}

export interface RingItem {
  id: RingId;
  name: string;
  setId?: EquipmentSetId;
  attrBonus?: Partial<Record<AttributeKey, number>>;
  maxHpBonus: number;
  maxPmBonus: number;
  fleeBonus: number;
  dcBonus: number;
  rangedDcBonus?: number;
  meleeDamageBonus: number;
  bluntDamageBonus?: number;
  effectText: string;
  recommendedProfessions: ProfessionId[];
}

export interface AmuletItem {
  id: AmuletId;
  name: string;
  setId?: EquipmentSetId;
  attrBonus?: Partial<Record<AttributeKey, number>>;
  physicalRdBonus?: number;
  magicRdBonus: number;
  maxPmBonus?: number;
  dcBonus?: number;
  speedBonus?: number;
  hpRegenPerRound?: number;
  rangedRangeBonus?: number;
  stunKnockdownResistBonus?: number;
  initBonus: number;
  statusPenaltyReduction: number;
  elementalAffinity?: ElementType;
  elementalDamageBonus: number;
  elementalResistPct: number;
  effectText: string;
  recommendedProfessions: ProfessionId[];
}

export type HelmetCategory = 'Elmo' | 'Capuz' | 'Coroa/Tiara';

export interface HelmetItem {
  id: HelmetId;
  name: string;
  category: HelmetCategory;
  physicalRd: number;
  magicRd: number;
  fleeMod: number;
  maxPmBonus: number;
  attrBonus?: Partial<Record<AttributeKey, number>>;
  rangedRangeBonus?: number;
  supportPmDiscount?: number;
  statusResistances?: Partial<Record<TacticalStatusId, number>>;
  requirements: EquipmentRequirements;
  effectText: string;
  recommendedProfessions: ProfessionId[];
}

export const HELMETS: Record<HelmetId, HelmetItem> = {
  none: {
    id: 'none',
    name: 'Sem Capacete',
    category: 'Elmo',
    physicalRd: 0,
    magicRd: 0,
    fleeMod: 0,
    maxPmBonus: 0,
    requirements: { minLevel: 1 },
    effectText: 'Nenhum equipamento de cabeça vestido.',
    recommendedProfessions: [],
  },
  simple_iron_helm: {
    id: 'simple_iron_helm',
    name: 'Elmo de Ferro Simples',
    category: 'Elmo',
    physicalRd: 1,
    magicRd: 0,
    fleeMod: 0,
    maxPmBonus: 0,
    statusResistances: { stunned: 20 },
    requirements: { minLevel: 1, attrs: { FOR: 2 } },
    effectText: '+1 RD Física · +20% Resistência a Atordoado · Req: Nv 1 / FOR 2',
    recommendedProfessions: ['swordsman', 'merchant'],
  },
  closed_guard_helm: {
    id: 'closed_guard_helm',
    name: 'Elmo Fechado da Guarda',
    category: 'Elmo',
    physicalRd: 2,
    magicRd: 0,
    fleeMod: -1,
    maxPmBonus: 0,
    statusResistances: { stunned: 40, bleeding: 40 },
    requirements: { minLevel: 3, attrs: { FOR: 4 } },
    effectText: '+2 RD Física · -1 Esquiva · +40% Resist. Atordoado e Sangramento · Req: Nv 3 / FOR 4',
    recommendedProfessions: ['swordsman', 'merchant'],
  },
  hunter_hood: {
    id: 'hunter_hood',
    name: 'Capuz de Caçador',
    category: 'Capuz',
    physicalRd: 0,
    magicRd: 0,
    fleeMod: 1,
    maxPmBonus: 0,
    rangedRangeBonus: 1,
    requirements: { minLevel: 1, anyAttr: { AGI: 2, DEX: 2 } },
    effectText: '+1 Esquiva · +1 Alcance em ataques Ranged · Req: Nv 1 / AGI 2 ou DEX 2',
    recommendedProfessions: ['archer', 'gunslinger', 'thief'],
  },
  scout_mask: {
    id: 'scout_mask',
    name: 'Máscara do Batedor',
    category: 'Capuz',
    physicalRd: 0,
    magicRd: 0,
    fleeMod: 2,
    maxPmBonus: 0,
    statusResistances: { blind: 40, poisoned: 40 },
    requirements: { minLevel: 3, attrs: { AGI: 4 } },
    effectText: '+2 Esquiva · +40% Resist. Cegueira e Veneno · Req: Nv 3 / AGI 4',
    recommendedProfessions: ['thief', 'taekwon', 'archer', 'gunslinger'],
  },
  apprentice_tiara: {
    id: 'apprentice_tiara',
    name: 'Tiara de Aprendiz',
    category: 'Coroa/Tiara',
    physicalRd: 0,
    magicRd: 1,
    fleeMod: 0,
    maxPmBonus: 2,
    requirements: { minLevel: 1, attrs: { INT: 2 } },
    effectText: '+2 PM Máximos · +1 RD Mágica · Req: Nv 1 / INT 2',
    recommendedProfessions: ['mage', 'acolyte'],
  },
  ritual_crown: {
    id: 'ritual_crown',
    name: 'Coroa Ritualística',
    category: 'Coroa/Tiara',
    physicalRd: 0,
    magicRd: 1,
    fleeMod: 0,
    maxPmBonus: 4,
    attrBonus: { INT: 1 },
    supportPmDiscount: 1,
    requirements: { minLevel: 4, attrs: { INT: 4 } },
    effectText: '+4 PM Máx · +1 INT · -1 custo PM em curas/buffs (mín. 1) · Req: Nv 4 / INT 4',
    recommendedProfessions: ['acolyte', 'mage'],
  },
};

export const STARTER_HELMETS: HelmetId[] = [
  'simple_iron_helm',
  'hunter_hood',
  'apprentice_tiara',
];

export const ADVANCED_HELMETS: HelmetId[] = [
  'closed_guard_helm',
  'scout_mask',
  'ritual_crown',
];

export const ALL_HELMETS: HelmetId[] = [...STARTER_HELMETS, ...ADVANCED_HELMETS];

export function migrateHelmetId(raw?: string): HelmetId {
  if (raw && raw in HELMETS) return raw as HelmetId;
  return 'none';
}

export function getEquipmentRequirements(
  slot: EquipmentSlotKey,
  itemId: string,
): EquipmentRequirements {
  if (slot === 'helmet') {
    return HELMETS[migrateHelmetId(itemId)]?.requirements ?? { minLevel: 1 };
  }

  if (slot === 'mainHand') {
    if (itemId === 'unarmed_fists') return { minLevel: 1 };
    const def = MAIN_HAND_WEAPONS[itemId as MainHandId];
    if (!def || def.isApprentice) return { minLevel: 1 };

    // Synergy Set pieces (Act 1 tier)
    if (def.setId) {
      const cat = def.weaponCategory;
      if (def.isMagic || cat === 'staff_2h' || cat === 'wand_1h' || cat === 'holy_symbol_1h') {
        return { minLevel: 2, attrs: { INT: 3 } };
      }
      if (
        cat === 'longbow_2h' ||
        cat === 'crossbow_1h' ||
        cat === 'pistol_1h' ||
        cat === 'rifle_2h'
      ) {
        return { minLevel: 2, attrs: { DEX: 3 } };
      }
      if (cat === 'dagger_1h' || cat === 'unarmed') {
        return { minLevel: 2, anyAttr: { AGI: 3, DEX: 3 } };
      }
      return { minLevel: 2, attrs: { FOR: 3 } };
    }

    // Innate elemental or heavy tier weapons (Lv 4, Primary Attr 4)
    if (
      def.innateElement ||
      def.id === 'seismic_greatsword' ||
      def.id === 'heavy_steel_greatsword' ||
      def.id === 'armor_piercing_rifle' ||
      def.id === 'heavy_war_hammer'
    ) {
      if (def.isMagic) return { minLevel: 4, attrs: { INT: 4 } };
      if (def.weaponCategory === 'longbow_2h' || def.weaponCategory === 'rifle_2h') {
        return { minLevel: 4, attrs: { DEX: 4 } };
      }
      if (def.weaponCategory === 'dagger_1h') {
        return { minLevel: 4, anyAttr: { AGI: 4, DEX: 4 } };
      }
      return { minLevel: 4, attrs: { FOR: 4 } };
    }

    // Starter light weapons (Lv 1)
    if (
      def.rarity === 'starter' &&
      (def.id === 'gladius_militar' ||
        def.id === 'pungent_stiletto' ||
        def.id === 'sylvan_longbow' ||
        def.id === 'elemental_wand' ||
        def.id === 'lead_mace')
    ) {
      return { minLevel: 1 };
    }

    // Specialized / tactical weapons (Lv 2, Primary Attr 3)
    const cat = def.weaponCategory;
    if (def.isMagic || cat === 'staff_2h' || cat === 'wand_1h' || cat === 'holy_symbol_1h') {
      return { minLevel: 2, attrs: { INT: 3 } };
    }
    if (
      cat === 'longbow_2h' ||
      cat === 'crossbow_1h' ||
      cat === 'pistol_1h' ||
      cat === 'rifle_2h'
    ) {
      return { minLevel: 2, attrs: { DEX: 3 } };
    }
    if (cat === 'dagger_1h') {
      return { minLevel: 2, anyAttr: { AGI: 3, DEX: 3 } };
    }
    return { minLevel: 2, attrs: { FOR: 3 } };
  }

  if (slot === 'offHand') {
    if (itemId === 'none') return { minLevel: 1 };
    const def = OFF_HAND_ITEMS[itemId as OffHandId];
    if (!def || def.isApprentice || def.id === 'buckler') return { minLevel: 1 };
    if (def.id === 'tower_shield' || def.id === 'reinforced_tower_shield') {
      return { minLevel: 3, attrs: { FOR: 3 } };
    }
    if (def.id === 'silver_mirror_shield') {
      return { minLevel: 3, anyAttr: { FOR: 3, INT: 3 } };
    }
    if (def.offHandCategory === 'tome' || def.id === 'offhand_wand') {
      return { minLevel: 2, attrs: { INT: 3 } };
    }
    if (def.offHandCategory === 'pistol') {
      return { minLevel: 2, attrs: { DEX: 3 } };
    }
    if (def.offHandCategory === 'dagger') {
      return { minLevel: 2, anyAttr: { AGI: 3, DEX: 3 } };
    }
    return { minLevel: 2, attrs: { FOR: 3 } };
  }

  if (slot === 'armor') {
    const def = ARMORS[itemId as ArmorId];
    if (!def || def.isApprentice) return { minLevel: 1 };
    if (def.armorTier === 'heavy') {
      return { minLevel: 4, attrs: { FOR: 4, VIG: 3 } };
    }
    if (def.armorTier === 'medium') {
      return { minLevel: 2, anyAttr: { VIG: 2, FOR: 2 } };
    }
    if (def.armorTier === 'mystic') {
      return { minLevel: 1, attrs: { INT: 1 } };
    }
    return { minLevel: 1, anyAttr: { AGI: 1, DEX: 1 } };
  }

  if (slot === 'ring') {
    if (itemId === 'none') return { minLevel: 1 };
    const def = RINGS[itemId as RingId];
    if (def?.setId) return { minLevel: 2 };
    return { minLevel: 1 };
  }

  if (slot === 'amulet') {
    if (itemId === 'none') return { minLevel: 1 };
    const def = AMULETS[itemId as AmuletId];
    if (def?.setId) return { minLevel: 2 };
    return { minLevel: 1 };
  }

  return { minLevel: 1 };
}

export function formatEquipmentRequirements(req: EquipmentRequirements): string {
  const parts: string[] = [];
  if (req.minLevel > 1) parts.push(`Nv ${req.minLevel}`);
  if (req.attrs) {
    for (const [k, v] of Object.entries(req.attrs)) {
      if (v && v > 0) parts.push(`${k} ${v}`);
    }
  }
  if (req.anyAttr) {
    const orParts = Object.entries(req.anyAttr)
      .filter(([, v]) => v && v > 0)
      .map(([k, v]) => `${k} ${v}`);
    if (orParts.length > 0) parts.push(orParts.join(' ou '));
  }
  return parts.length > 0 ? `Req: ${parts.join(' · ')}` : 'Sem req.';
}

export function getHeroBaseAttributesForRequirements(
  hero: UnitCustomizationDraft,
): PrimaryAttributes {
  const safeProf = resolveProfessionId(hero.profession);
  const prof = PROFESSION_DEFINITIONS[safeProf];
  const attrs: PrimaryAttributes = hero.baseAttributesOverride
    ? { ...hero.baseAttributesOverride }
    : { ...prof.baseAttributes };
  if (hero.allocatedAttributes) {
    for (const key of Object.keys(hero.allocatedAttributes) as AttributeKey[]) {
      attrs[key] += Math.max(0, Math.floor(hero.allocatedAttributes[key] ?? 0));
    }
  }
  if (hero.race === 'human' && hero.humanBonusAttrs) {
    const [a, b] = hero.humanBonusAttrs;
    attrs[a] += 1;
    if (b !== a) attrs[b] += 1;
  }
  return attrs;
}

export function checkHeroMeetsItemRequirements(
  hero: UnitCustomizationDraft,
  slot: EquipmentSlotKey,
  itemId: string,
  effectiveAttrs?: PrimaryAttributes,
): { ok: boolean; reason?: string; requirements: EquipmentRequirements } {
  const requirements = getEquipmentRequirements(slot, itemId);
  const attrs = effectiveAttrs ?? getHeroBaseAttributesForRequirements(hero);
  const heroLevel = Math.max(1, hero.level ?? 1);
  const missing: string[] = [];

  if (heroLevel < requirements.minLevel) {
    missing.push(`Nv ${requirements.minLevel} (atual ${heroLevel})`);
  }
  if (requirements.attrs) {
    for (const [k, v] of Object.entries(requirements.attrs) as Array<[AttributeKey, number]>) {
      if (v && attrs[k] < v) {
        missing.push(`${k} ${v} (atual ${attrs[k]})`);
      }
    }
  }
  if (requirements.anyAttr) {
    const entries = Object.entries(requirements.anyAttr) as Array<[AttributeKey, number]>;
    const anyMet = entries.some(([k, v]) => v && attrs[k] >= v);
    if (!anyMet && entries.length > 0) {
      missing.push(entries.map(([k, v]) => `${k} ${v}`).join(' ou '));
    }
  }

  if (missing.length > 0) {
    return {
      ok: false,
      reason: `Requer ${missing.join(' · ')}`,
      requirements,
    };
  }
  return { ok: true, requirements };
}

// =====================================================================
// 4. O GUARDA-ROUPA TÁTICO V2: ARMADURAS E VESTES (11 PEÇAS)
// =====================================================================

export const ARMORS: Record<ArmorId, ArmorItem> = {
  // 4.0 Armaduras Iniciais de Aprendiz (Básicas)
  apprentice_heavy_armor: {
    id: 'apprentice_heavy_armor',
    name: 'Armadura Pesada de Aprendiz',
    isApprentice: true,
    category: 'Pesada · Aprendiz',
    armorTier: 'heavy',
    physicalRd: 7,
    magicRd: 0,
    fleeMod: -1,
    maxPmBonus: 0,
    speedMod: -1,
    isHeavy: true,
    effectText: 'Inicial · +7 RD Fís · -1 ESQ · -1 Mov',
    recommendedProfessions: ['swordsman', 'merchant'],
  },
  apprentice_medium_armor: {
    id: 'apprentice_medium_armor',
    name: 'Cota Média de Aprendiz',
    isApprentice: true,
    category: 'Média · Aprendiz',
    armorTier: 'medium',
    physicalRd: 4,
    magicRd: 1,
    fleeMod: 0,
    maxPmBonus: 0,
    speedMod: 0,
    isHeavy: false,
    effectText: 'Inicial · +4 RD Fís · +1 RD Mág · Sem penalidades',
    recommendedProfessions: ['swordsman', 'merchant', 'acolyte'],
  },
  apprentice_jerkin: {
    id: 'apprentice_jerkin',
    name: 'Gibão de Aprendiz',
    isApprentice: true,
    category: 'Leve · Aprendiz',
    armorTier: 'light',
    physicalRd: 2,
    magicRd: 1,
    fleeMod: 1,
    maxPmBonus: 0,
    speedMod: 0,
    isHeavy: false,
    effectText: 'Inicial · +2 RD Fís · +1 RD Mág · +1 ESQ',
    recommendedProfessions: ['thief', 'archer', 'gunslinger', 'taekwon'],
  },
  apprentice_tunic: {
    id: 'apprentice_tunic',
    name: 'Túnica de Aprendiz',
    isApprentice: true,
    category: 'Mística · Aprendiz',
    armorTier: 'mystic',
    physicalRd: 1,
    magicRd: 3,
    fleeMod: 0,
    maxPmBonus: 2,
    speedMod: 0,
    isHeavy: false,
    effectText: 'Inicial · +1 RD Fís · +3 RD Mág · +2 PM Máx',
    recommendedProfessions: ['mage', 'acolyte'],
  },

  // 4.1 Armaduras Pesadas
  iron_plate_armor: {
    id: 'iron_plate_armor',
    name: 'Armadura de Placas de Ferro Maciço',
    category: 'Pesada',
    armorTier: 'heavy',
    physicalRd: 14,
    magicRd: 0,
    fleeMod: -2,
    maxPmBonus: 0,
    speedMod: -1,
    isHeavy: true,
    effectText: '+14 RD Fís · 0 RD Mág · -2 ESQ · -1 Mov (Fortaleza física)',
    recommendedProfessions: ['swordsman', 'merchant'],
  },
  iron_thorns_armor: {
    id: 'iron_thorns_armor',
    name: 'Armadura dos Espinhos de Ferro',
    category: 'Pesada · Retaliação',
    armorTier: 'heavy',
    physicalRd: 9,
    magicRd: 0,
    fleeMod: 0,
    maxPmBonus: 0,
    speedMod: -1,
    isHeavy: true,
    thornsMeleeDamage: 6,
    effectText: '+9 RD Fís · -1 Mov · Devolve 6 dano físico a atacantes melee',
    recommendedProfessions: ['swordsman', 'merchant'],
  },
  bastion_anti_projectile: {
    id: 'bastion_anti_projectile',
    name: 'Couraça do Bastião Anti-Projétil',
    category: 'Pesada · Balística',
    armorTier: 'heavy',
    physicalRd: 6,
    magicRd: 0,
    rangedRdBonus: 10,
    fleeMod: 0,
    maxPmBonus: 0,
    speedMod: 0,
    isHeavy: true,
    effectText: '+6 RD Fís · +10 RD extra contra Ataques à Distância',
    recommendedProfessions: ['swordsman', 'merchant', 'acolyte'],
  },

  // 4.2 Armaduras Médias
  riveted_chainmail: {
    id: 'riveted_chainmail',
    name: 'Cota de Malha Rebitada',
    category: 'Média · Equilibrada',
    armorTier: 'medium',
    physicalRd: 7,
    magicRd: 3,
    fleeMod: 0,
    maxPmBonus: 0,
    speedMod: 0,
    isHeavy: false,
    effectText: '+7 RD Fís · +3 RD Mág · Sem penalidades de Mov ou ESQ',
    recommendedProfessions: ['swordsman', 'merchant', 'acolyte', 'taekwon'],
  },
  thermal_brigandine: {
    id: 'thermal_brigandine',
    name: 'Brigantina de Camada Térmica',
    category: 'Média · Elemental',
    armorTier: 'medium',
    physicalRd: 6,
    magicRd: 0,
    fireIceRdBonus: 9,
    fleeMod: 0,
    maxPmBonus: 0,
    speedMod: 0,
    isHeavy: false,
    effectText: '+6 RD Fís · +9 RD contra dano de Fogo e Água/Gelo',
    recommendedProfessions: ['swordsman', 'merchant', 'archer', 'gunslinger'],
  },
  runic_vitality_jerkin: {
    id: 'runic_vitality_jerkin',
    name: 'Gibão da Vitalidade Rúnica',
    category: 'Média · Regeneração',
    armorTier: 'medium',
    physicalRd: 6,
    magicRd: 0,
    hpRegenPerRound: 4,
    fleeMod: 0,
    maxPmBonus: 0,
    speedMod: 0,
    isHeavy: false,
    effectText: '+6 RD Fís · Regenera +4 PV no início de cada rodada',
    recommendedProfessions: ['swordsman', 'merchant', 'taekwon', 'acolyte'],
  },

  // 4.3 Armaduras Leves e Trajes de Caça
  reptile_leather_garb: {
    id: 'reptile_leather_garb',
    name: 'Traje de Couro de Réptil',
    category: 'Leve · Evasão',
    armorTier: 'light',
    physicalRd: 3,
    magicRd: 0,
    fleeMod: 3,
    maxPmBonus: 0,
    speedMod: 0,
    isHeavy: false,
    effectText: '+3 RD Fís · +3 ESQ permanente',
    recommendedProfessions: ['thief', 'archer', 'gunslinger', 'taekwon'],
  },
  howling_wind_cloak: {
    id: 'howling_wind_cloak',
    name: 'Manto do Vento Uivante',
    category: 'Leve · Anti-Atirador',
    armorTier: 'light',
    physicalRd: 0,
    magicRd: 0,
    fleeMod: 0,
    rangedFleeBonus: 4,
    immuneToWeatherPenalties: true,
    maxPmBonus: 0,
    speedMod: 0,
    isHeavy: false,
    effectText: '+4 ESQ contra disparos à distância · Imune a penalidades de clima',
    recommendedProfessions: ['archer', 'gunslinger', 'thief', 'taekwon'],
  },
  barbed_thief_jacket: {
    id: 'barbed_thief_jacket',
    name: 'Jaqueta de Ladrão Farpada',
    category: 'Leve · Reativa',
    armorTier: 'light',
    physicalRd: 3,
    magicRd: 0,
    fleeMod: 1,
    evadePoisonReflect: true,
    maxPmBonus: 0,
    speedMod: 0,
    isHeavy: false,
    effectText: '+3 RD Fís · +1 ESQ · Inimigo que errar melee sofre Veneno Leve (2t)',
    recommendedProfessions: ['thief', 'taekwon', 'archer'],
  },

  // 4.4 Vestes e Túnicas Místicas / Litúrgicas
  ethereal_weaver_tunic: {
    id: 'ethereal_weaver_tunic',
    name: 'Túnica do Tecelão Etéreo',
    category: 'Veste · Anti-Mágica',
    armorTier: 'mystic',
    physicalRd: 0,
    magicRd: 12,
    fleeMod: 0,
    maxPmBonus: 2,
    speedMod: 0,
    isHeavy: false,
    effectText: '0 RD Fís · +12 RD Mágica · +2 PM Máx sem peso',
    recommendedProfessions: ['mage', 'acolyte'],
  },
  sacred_channeler_habit: {
    id: 'sacred_channeler_habit',
    name: 'Hábito do Canalizador Sagrado',
    category: 'Veste · Litúrgica',
    armorTier: 'mystic',
    physicalRd: 0,
    magicRd: 6,
    hpRegenPerRound: 2,
    supportPmDiscount: 1,
    fleeMod: 0,
    maxPmBonus: 2,
    speedMod: 0,
    isHeavy: false,
    effectText: '+6 RD Mág · +2 PV/rodada · -1 PM em curas e suportes (mín 1 PM)',
    recommendedProfessions: ['acolyte', 'mage'],
  },

  // --- Armaduras de Conjuntos de Sinergia (9 Peças) ---
  forged_steel_cuirass: {
    id: 'forged_steel_cuirass',
    name: 'Couraça de Aço Forjado',
    setId: 'iron_guard',
    category: 'Pesada · Conjunto',
    armorTier: 'heavy',
    physicalRd: 12,
    magicRd: 0,
    fleeMod: 0,
    maxPmBonus: 0,
    speedMod: -1,
    isHeavy: true,
    effectText: '+12 RD Fís · -1 Mov (Anulado com 3 peças de A Guarda de Ferro)',
    recommendedProfessions: ['swordsman', 'merchant'],
  },
  deerskin_jerkin: {
    id: 'deerskin_jerkin',
    name: 'Gibão de Couro de Cervo',
    setId: 'sylvan_tracker',
    category: 'Leve · Conjunto',
    armorTier: 'light',
    physicalRd: 3,
    magicRd: 0,
    fleeMod: 2,
    maxPmBonus: 0,
    speedMod: 0,
    isHeavy: false,
    effectText: '+3 RD Fís · +2 ESQ permanente',
    recommendedProfessions: ['archer', 'thief', 'gunslinger', 'taekwon'],
  },
  steppe_camouflage_cloak: {
    id: 'steppe_camouflage_cloak',
    name: 'Manto de Camuflagem das Estepes',
    setId: 'steppe_sharpshooter',
    category: 'Leve · Conjunto',
    armorTier: 'light',
    physicalRd: 3,
    magicRd: 0,
    fleeMod: 0,
    rangedFleeBonus: 3,
    maxPmBonus: 0,
    speedMod: 0,
    isHeavy: false,
    effectText: '+3 RD Fís · +3 ESQ contra ataques à distância',
    recommendedProfessions: ['archer', 'gunslinger', 'thief'],
  },
  black_canvas_vest: {
    id: 'black_canvas_vest',
    name: 'Colete de Lona Negra',
    setId: 'spectral_thief',
    category: 'Leve · Conjunto',
    armorTier: 'light',
    physicalRd: 3,
    magicRd: 0,
    fleeMod: 2,
    maxPmBonus: 0,
    speedMod: 0,
    isHeavy: false,
    effectText: '+3 RD Fís · +2 ESQ permanente',
    recommendedProfessions: ['thief', 'taekwon', 'archer'],
  },
  zephyr_acrobat_garb: {
    id: 'zephyr_acrobat_garb',
    name: 'Traje do Acrobata Zéfiro',
    setId: 'wind_dancer',
    category: 'Leve · Conjunto',
    armorTier: 'light',
    physicalRd: 3,
    magicRd: 0,
    fleeMod: 2,
    maxPmBonus: 0,
    speedMod: 0,
    isHeavy: false,
    effectText: '+3 RD Fís · +2 ESQ permanente',
    recommendedProfessions: ['taekwon', 'thief', 'archer'],
  },
  silver_thread_tunic: {
    id: 'silver_thread_tunic',
    name: 'Túnica de Fios de Prata',
    setId: 'elemental_scholar',
    category: 'Veste · Conjunto',
    armorTier: 'mystic',
    physicalRd: 0,
    magicRd: 8,
    fleeMod: 0,
    maxPmBonus: 2,
    speedMod: 0,
    isHeavy: false,
    effectText: '+8 RD Mágica · +2 PM Máximos',
    recommendedProfessions: ['mage', 'acolyte'],
  },
  lesser_pyromancer_habit: {
    id: 'lesser_pyromancer_habit',
    name: 'Hábito do Piromante Menor',
    setId: 'primordial_spark',
    category: 'Veste · Conjunto',
    armorTier: 'mystic',
    physicalRd: 3,
    magicRd: 6,
    fireRdBonus: 6,
    fleeMod: 0,
    maxPmBonus: 0,
    speedMod: 0,
    isHeavy: false,
    effectText: '+3 RD Fís · +6 RD Mág · +6 RD contra Fogo',
    recommendedProfessions: ['mage', 'acolyte'],
  },
  pure_linen_vestment: {
    id: 'pure_linen_vestment',
    name: 'Veste Cerimonial de Linho Puro',
    setId: 'blessed_shepherd',
    category: 'Veste · Conjunto',
    armorTier: 'mystic',
    physicalRd: 0,
    magicRd: 8,
    fleeMod: 0,
    maxPmBonus: 3,
    speedMod: 0,
    isHeavy: false,
    effectText: '+8 RD Mágica · +3 PM Máximos',
    recommendedProfessions: ['acolyte', 'mage'],
  },
  riveted_reinforced_jacket: {
    id: 'riveted_reinforced_jacket',
    name: 'Jaqueta Reforçada com Rebites',
    setId: 'trench_regiment',
    category: 'Média · Conjunto',
    armorTier: 'medium',
    physicalRd: 7,
    magicRd: 0,
    rangedRdBonus: 3,
    fleeMod: 0,
    maxPmBonus: 0,
    speedMod: 0,
    isHeavy: false,
    effectText: '+7 RD Fís · +3 RD contra ataques à distância',
    recommendedProfessions: ['gunslinger', 'archer', 'swordsman', 'merchant'],
  },
};

// =====================================================================
// 3. ARSENAL COMPLETO DE ARMAS V2 (23 ARMAS V2 + FOCOS + DESARMADO)
// =====================================================================

export const MAIN_HAND_WEAPONS: Record<MainHandId, MainHandItem> = {
  unarmed_fists: {
    id: 'unarmed_fists',
    name: 'Combate Desarmado (Punhos e Chutes)',
    damageTypeLabel: 'Marcial Desarmado',
    weaponCategory: 'unarmed',
    rarity: 'starter',
    hands: 2,
    isMagic: false,
    damage: 14,
    dcBonus: 2,
    range: 1,
    fleeMod: 2,
    magicDamageBonus: 0,
    maxPmBonus: 0,
    effectText: 'Desarmado (Taekwon) · Dano 14 · +2 DC · +2 ESQ',
    recommendedProfessions: ['taekwon'],
  },

  // --- 3.0 Armas Iniciais de Aprendiz (Básicas) ---
  apprentice_sword_1h: {
    id: 'apprentice_sword_1h',
    name: 'Espada de Aprendiz',
    isApprentice: true,
    damageTypeLabel: 'Espada 1M · Aprendiz',
    weaponCategory: 'sword_1h',
    rarity: 'starter',
    hands: 1,
    isMagic: false,
    damage: 8,
    dcBonus: 0,
    range: 1,
    fleeMod: 0,
    magicDamageBonus: 0,
    maxPmBonus: 0,
    effectText: 'Inicial 1M · Dano 8 + FOR · Alc 1',
    recommendedProfessions: ['swordsman', 'merchant'],
  },
  apprentice_greatsword_2h: {
    id: 'apprentice_greatsword_2h',
    name: 'Montante de Aprendiz',
    isApprentice: true,
    damageTypeLabel: 'Espada 2M · Aprendiz',
    weaponCategory: 'sword_2h',
    rarity: 'starter',
    hands: 2,
    isMagic: false,
    damage: 12,
    dcBonus: 0,
    range: 1,
    fleeMod: 0,
    magicDamageBonus: 0,
    maxPmBonus: 0,
    effectText: 'Inicial 2M · Dano 12 + FOR · Alc 1',
    recommendedProfessions: ['swordsman'],
  },
  apprentice_dagger: {
    id: 'apprentice_dagger',
    name: 'Adaga de Aprendiz',
    isApprentice: true,
    damageTypeLabel: 'Adaga 1M · Aprendiz',
    weaponCategory: 'dagger_1h',
    rarity: 'starter',
    hands: 1,
    isMagic: false,
    powerStatOverride: 'DEX',
    damage: 6,
    dcBonus: 1,
    range: 1,
    fleeMod: 0,
    magicDamageBonus: 0,
    maxPmBonus: 0,
    effectText: 'Inicial 1M · Dano 6 + DEX · Alc 1 · +1 DC',
    recommendedProfessions: ['thief', 'swordsman', 'mage'],
  },
  apprentice_axe_1h: {
    id: 'apprentice_axe_1h',
    name: 'Machado de Aprendiz',
    isApprentice: true,
    damageTypeLabel: 'Machado 1M · Aprendiz',
    weaponCategory: 'axe_1h',
    rarity: 'starter',
    hands: 1,
    isMagic: false,
    damage: 9,
    dcBonus: 0,
    range: 1,
    fleeMod: 0,
    magicDamageBonus: 0,
    maxPmBonus: 0,
    effectText: 'Inicial 1M · Dano 9 + FOR · Alc 1',
    recommendedProfessions: ['swordsman', 'merchant'],
  },
  apprentice_axe_2h: {
    id: 'apprentice_axe_2h',
    name: 'Machado Pesado de Aprendiz',
    isApprentice: true,
    damageTypeLabel: 'Machado 2M · Aprendiz',
    weaponCategory: 'axe_2h',
    rarity: 'starter',
    hands: 2,
    isMagic: false,
    damage: 13,
    dcBonus: -1,
    range: 1,
    fleeMod: 0,
    magicDamageBonus: 0,
    maxPmBonus: 0,
    effectText: 'Inicial 2M · Dano 13 + FOR · Alc 1 · -1 DC',
    recommendedProfessions: ['swordsman', 'merchant'],
  },
  apprentice_mace_1h: {
    id: 'apprentice_mace_1h',
    name: 'Maça de Aprendiz',
    isApprentice: true,
    damageTypeLabel: 'Maça 1M · Aprendiz',
    weaponCategory: 'mace_1h',
    rarity: 'starter',
    hands: 1,
    isMagic: false,
    damage: 8,
    dcBonus: 0,
    range: 1,
    fleeMod: 0,
    magicDamageBonus: 0,
    maxPmBonus: 0,
    effectText: 'Inicial 1M · Dano 8 + FOR · Alc 1',
    recommendedProfessions: ['swordsman', 'merchant', 'acolyte'],
  },
  apprentice_bow: {
    id: 'apprentice_bow',
    name: 'Arco de Aprendiz',
    isApprentice: true,
    damageTypeLabel: 'Arco 2M · Aprendiz',
    weaponCategory: 'longbow_2h',
    rarity: 'starter',
    hands: 2,
    isMagic: false,
    damage: 6,
    dcBonus: 1,
    range: 5,
    fleeMod: 0,
    magicDamageBonus: 0,
    maxPmBonus: 0,
    effectText: 'Inicial 2M · Dano 6 + DEX · Alc 5 · +1 DC',
    recommendedProfessions: ['archer', 'thief'],
  },
  apprentice_crossbow: {
    id: 'apprentice_crossbow',
    name: 'Besta de Aprendiz',
    isApprentice: true,
    damageTypeLabel: 'Besta 1M · Aprendiz',
    weaponCategory: 'crossbow_1h',
    rarity: 'starter',
    hands: 1,
    isMagic: false,
    requiresReloadWithOffhand: true,
    damage: 6,
    dcBonus: 1,
    range: 4,
    fleeMod: 0,
    magicDamageBonus: 0,
    maxPmBonus: 0,
    effectText: 'Inicial 1M · Dano 6 + DEX · Alc 4 · +1 DC · Recarga c/ secundária',
    recommendedProfessions: ['archer', 'thief'],
  },
  apprentice_pistol: {
    id: 'apprentice_pistol',
    name: 'Pistola de Aprendiz',
    isApprentice: true,
    damageTypeLabel: 'Pistola 1M · Aprendiz',
    weaponCategory: 'pistol_1h',
    rarity: 'starter',
    hands: 1,
    isMagic: false,
    damage: 6,
    dcBonus: 1,
    range: 3,
    fleeMod: 0,
    magicDamageBonus: 0,
    maxPmBonus: 0,
    effectText: 'Inicial 1M · Dano 6 + DEX · Alc 3 · +1 DC',
    recommendedProfessions: ['gunslinger'],
  },
  apprentice_rifle: {
    id: 'apprentice_rifle',
    name: 'Rifle de Aprendiz',
    isApprentice: true,
    damageTypeLabel: 'Rifle 2M · Aprendiz',
    weaponCategory: 'rifle_2h',
    rarity: 'starter',
    hands: 2,
    isMagic: false,
    damage: 9,
    dcBonus: 1,
    range: 5,
    fleeMod: -1,
    magicDamageBonus: 0,
    maxPmBonus: 0,
    effectText: 'Inicial 2M · Dano 9 + DEX · Alc 5 · +1 DC · -1 ESQ',
    recommendedProfessions: ['gunslinger'],
  },
  apprentice_staff: {
    id: 'apprentice_staff',
    name: 'Cajado de Aprendiz',
    isApprentice: true,
    damageTypeLabel: 'Cajado 2M · Aprendiz',
    weaponCategory: 'staff_2h',
    rarity: 'starter',
    hands: 2,
    isMagic: true,
    isSupportItem: true,
    damage: 5,
    dcBonus: 0,
    range: 1,
    fleeMod: 0,
    magicDamageBonus: 3,
    maxPmBonus: 2,
    effectText: 'Inicial 2M · +3 Dano Mág · +2 PM',
    recommendedProfessions: ['mage', 'acolyte'],
  },
  apprentice_wand: {
    id: 'apprentice_wand',
    name: 'Varinha de Aprendiz',
    isApprentice: true,
    damageTypeLabel: 'Varinha 1M · Aprendiz',
    weaponCategory: 'wand_1h',
    rarity: 'starter',
    hands: 1,
    isMagic: true,
    isSupportItem: true,
    damage: 4,
    dcBonus: 0,
    range: 1,
    fleeMod: 0,
    magicDamageBonus: 2,
    maxPmBonus: 1,
    effectText: 'Inicial 1M · +2 Dano Mág · +1 PM',
    recommendedProfessions: ['mage'],
  },
  apprentice_holy_symbol: {
    id: 'apprentice_holy_symbol',
    name: 'Símbolo de Aprendiz',
    isApprentice: true,
    damageTypeLabel: 'Símbolo 1M · Aprendiz',
    weaponCategory: 'holy_symbol_1h',
    rarity: 'starter',
    hands: 1,
    isMagic: true,
    isSupportItem: true,
    damage: 4,
    dcBonus: 0,
    range: 1,
    fleeMod: 0,
    magicDamageBonus: 2,
    maxPmBonus: 2,
    effectText: 'Inicial 1M · +2 Dano Mág · +2 PM · Permite Escudo',
    recommendedProfessions: ['acolyte'],
  },

  // --- 3.1 Lâminas de Uma Mão (1H) — Espadas ---
  gladius_militar: {
    id: 'gladius_militar',
    name: 'Gládio Militar',
    damageTypeLabel: 'Espada 1M · Equilibrada',
    weaponCategory: 'sword_1h',
    rarity: 'starter',
    hands: 1,
    isMagic: false,
    damage: 12,
    dcBonus: 1,
    range: 1,
    fleeMod: 0,
    magicDamageBonus: 0,
    maxPmBonus: 0,
    effectText: '1M · Dano 12 + FOR · Alc 1 · +1 Precisão (DC)',
    recommendedProfessions: ['swordsman', 'thief', 'merchant'],
  },
  trench_broadsword: {
    id: 'trench_broadsword',
    name: 'Espada Larga de Trincheira',
    damageTypeLabel: 'Espada 1M · Varredura',
    weaponCategory: 'sword_1h',
    rarity: 'starter',
    hands: 1,
    isMagic: false,
    cleaveFront3: true,
    damage: 10,
    dcBonus: 0,
    range: 1,
    fleeMod: 0,
    magicDamageBonus: 0,
    maxPmBonus: 0,
    effectText: '1M · Dano 10 + FOR · Varredura Frontal (atinge 3 caselas frontais)',
    recommendedProfessions: ['swordsman', 'merchant'],
  },
  piercing_rapier: {
    id: 'piercing_rapier',
    name: 'Espada de Perfuração',
    damageTypeLabel: 'Espada 1M · Alcance 2',
    weaponCategory: 'sword_1h',
    rarity: 'starter',
    hands: 1,
    isMagic: false,
    powerStatOverride: 'DEX',
    damage: 12,
    dcBonus: 1,
    range: 2,
    fleeMod: 0,
    magicDamageBonus: 0,
    maxPmBonus: 0,
    effectText: '1M · Dano 12 + DEX · Alcance Estendido 2 (golpeia sobre aliados)',
    recommendedProfessions: ['swordsman', 'thief'],
  },
  executioner_sabre: {
    id: 'executioner_sabre',
    name: 'Sabre Serrilhado do Carrasco',
    damageTypeLabel: 'Espada 1M · Sangramento',
    weaponCategory: 'sword_1h',
    rarity: 'rare',
    hands: 1,
    isMagic: false,
    onHitBleed: { damage: 4, turns: 2 },
    damage: 11,
    dcBonus: 1,
    range: 1,
    fleeMod: 0,
    magicDamageBonus: 0,
    maxPmBonus: 0,
    effectText: '1M · Dano 11 + FOR · Todo acerto aplica Sangramento (4 PV/t por 2t)',
    recommendedProfessions: ['swordsman', 'thief', 'merchant'],
  },
  volcanic_blade: {
    id: 'volcanic_blade',
    name: 'Lâmina Vulcânica Inata',
    damageTypeLabel: 'Espada 1M · Fogo Inato',
    weaponCategory: 'sword_1h',
    rarity: 'rare',
    hands: 1,
    isMagic: false,
    innateElement: 'Fogo',
    cannotImbue: true,
    damage: 14,
    dcBonus: 1,
    range: 1,
    fleeMod: 0,
    magicDamageBonus: 0,
    maxPmBonus: 0,
    effectText: '1M · Fogo Puro Inato · Dano 14 + FOR · Não pode ser reencantada',
    recommendedProfessions: ['swordsman', 'merchant'],
  },
  eternal_frost_sword: {
    id: 'eternal_frost_sword',
    name: 'Espada de Gelo Eterno Inata',
    damageTypeLabel: 'Espada 1M · Gelo Inato',
    weaponCategory: 'sword_1h',
    rarity: 'rare',
    hands: 1,
    isMagic: false,
    innateElement: 'Água',
    cannotImbue: true,
    onHitSlowChancePct: 20,
    damage: 12,
    dcBonus: 1,
    range: 1,
    fleeMod: 0,
    magicDamageBonus: 0,
    maxPmBonus: 0,
    effectText: '1M · Gelo Puro Inato · Dano 12 + FOR · 20% Lento (-1 Mov, 1t)',
    recommendedProfessions: ['swordsman', 'thief'],
  },

  // --- 3.2 Lâminas de Duas Mãos (2H) — Montantes e Grandes Espadas ---
  heavy_steel_greatsword: {
    id: 'heavy_steel_greatsword',
    name: 'Montante de Aço Pesado',
    damageTypeLabel: 'Espada 2M · Ruptura',
    weaponCategory: 'sword_2h',
    rarity: 'starter',
    hands: 2,
    isMagic: false,
    ignoreFlatRd: 4,
    damage: 24,
    dcBonus: 0,
    range: 1,
    fleeMod: -1,
    magicDamageBonus: 0,
    maxPmBonus: 0,
    effectText: '2M · Dano 24 + FOR · Ignora 4 RD Física · -1 ESQ',
    recommendedProfessions: ['swordsman'],
  },
  wide_claymore: {
    id: 'wide_claymore',
    name: 'Claymore de Guarda Ampla',
    damageTypeLabel: 'Espada 2M · Varredura',
    weaponCategory: 'sword_2h',
    rarity: 'starter',
    hands: 2,
    isMagic: false,
    cleaveFront3: true,
    pushOnCrit: 1,
    damage: 22,
    dcBonus: 0,
    range: 1,
    fleeMod: -1,
    magicDamageBonus: 0,
    maxPmBonus: 0,
    effectText: '2M · Dano 22 + FOR · Varre 3 caselas frontais · Crítico empurra 1 casela',
    recommendedProfessions: ['swordsman'],
  },
  barbed_zweihander: {
    id: 'barbed_zweihander',
    name: 'Zweihänder Farpada',
    damageTypeLabel: 'Espada 2M · Alc 1-2',
    weaponCategory: 'sword_2h',
    rarity: 'rare',
    hands: 2,
    isMagic: false,
    onHitBleed: { damage: 6, turns: 2 },
    damage: 22,
    dcBonus: 1,
    range: 2,
    fleeMod: -1,
    magicDamageBonus: 0,
    maxPmBonus: 0,
    effectText: '2M · Dano 22 + FOR · Alc 1-2 · Sangramento Severo (6 PV/t por 2t)',
    recommendedProfessions: ['swordsman'],
  },
  seismic_greatsword: {
    id: 'seismic_greatsword',
    name: 'Espada da Ruptura Sísmica',
    damageTypeLabel: 'Espada 2M · Terra Inata',
    weaponCategory: 'sword_2h',
    rarity: 'rare',
    hands: 2,
    isMagic: false,
    innateElement: 'Terra',
    cannotImbue: true,
    pushOnHit: 1,
    damage: 23,
    dcBonus: 0,
    range: 1,
    fleeMod: -1,
    magicDamageBonus: 0,
    maxPmBonus: 0,
    effectText: '2M · Terra Pura Inata · Dano 23 + FOR · Empurra 1 casela por golpe',
    recommendedProfessions: ['swordsman'],
  },

  // --- 3.3 Lâminas Curtas — Adagas (1H) ---
  pungent_stiletto: {
    id: 'pungent_stiletto',
    name: 'Estilete Pungente',
    damageTypeLabel: 'Adaga 1M · Crítico ×3',
    weaponCategory: 'dagger_1h',
    rarity: 'starter',
    hands: 1,
    isMagic: false,
    powerStatOverride: 'DEX',
    critMultiplier: 3,
    damage: 10,
    dcBonus: 2,
    range: 1,
    fleeMod: 1,
    magicDamageBonus: 0,
    maxPmBonus: 0,
    effectText: '1M · Dano 10 + DEX · +2 DC · +1 ESQ · Crítico / Costas ×3 dano',
    recommendedProfessions: ['thief', 'swordsman', 'mage'],
  },
  crypt_poison_dagger: {
    id: 'crypt_poison_dagger',
    name: 'Adaga Envenenada da Cripta',
    damageTypeLabel: 'Adaga 1M · Veneno',
    weaponCategory: 'dagger_1h',
    rarity: 'starter',
    hands: 1,
    isMagic: false,
    onHitPoison: { damage: 5, turns: 3 },
    damage: 9,
    dcBonus: 2,
    range: 1,
    fleeMod: 1,
    magicDamageBonus: 0,
    maxPmBonus: 0,
    effectText: '1M · Dano 9 · +2 DC · Inocula Veneno (5 dano puro/t por 3t, ignora RD)',
    recommendedProfessions: ['thief', 'swordsman', 'mage'],
  },
  wind_paralyzing_dagger: {
    id: 'wind_paralyzing_dagger',
    name: 'Adaga Paralisante de Vento',
    damageTypeLabel: 'Adaga 1M · Vento Inato',
    weaponCategory: 'dagger_1h',
    rarity: 'rare',
    hands: 1,
    isMagic: false,
    innateElement: 'Vento',
    cannotImbue: true,
    backstabZeroFleeChancePct: 30,
    damage: 11,
    dcBonus: 2,
    range: 1,
    fleeMod: 1,
    magicDamageBonus: 0,
    maxPmBonus: 0,
    effectText: '1M · Vento Inato · Dano 11 · Costas: 30% zera ESQ do alvo por 1t',
    recommendedProfessions: ['thief', 'swordsman'],
  },
  dueling_main_gauche: {
    id: 'dueling_main_gauche',
    name: 'Main-Gauche de Duelo',
    damageTypeLabel: 'Adaga 1M · Aparadora',
    weaponCategory: 'dagger_1h',
    rarity: 'starter',
    hands: 1,
    isMagic: false,
    damage: 9,
    dcBonus: 2,
    range: 1,
    fleeMod: 2,
    magicDamageBonus: 0,
    maxPmBonus: 0,
    effectText: '1M · Dano 9 · +2 DC · +2 ESQ (lâmina ágil aparadora)',
    recommendedProfessions: ['thief', 'swordsman', 'mage'],
  },

  // --- 3.4 Armas de Impacto e Contusão — Machados e Maças (1H / 2H) ---
  lead_mace: {
    id: 'lead_mace',
    name: 'Maça de Chumbo',
    damageTypeLabel: 'Maça 1M · Quebra RD',
    weaponCategory: 'mace_1h',
    rarity: 'starter',
    hands: 1,
    isMagic: false,
    shredRdOnHit: { amount: 2, maxTotal: 6 },
    damage: 14,
    dcBonus: 1,
    range: 1,
    fleeMod: 0,
    magicDamageBonus: 0,
    maxPmBonus: 0,
    effectText: '1M · Dano 14 + FOR · Cada acerto reduz -2 RD Fís do alvo (máx -6)',
    recommendedProfessions: ['merchant', 'acolyte', 'swordsman'],
  },
  heavy_war_hammer: {
    id: 'heavy_war_hammer',
    name: 'Martelo de Guerra Pesado',
    damageTypeLabel: 'Martelo 2M · Atordoante',
    weaponCategory: 'hammer_2h',
    rarity: 'rare',
    hands: 2,
    isMagic: false,
    pushOnHit: 1,
    wallSlamStun: true,
    damage: 24,
    dcBonus: 0,
    range: 1,
    fleeMod: -1,
    magicDamageBonus: 0,
    maxPmBonus: 0,
    effectText: '2M · Dano 24 + FOR · Empurra 1 casela; colisão em muro pode Atordoar 1t',
    recommendedProfessions: ['swordsman'],
  },
  crescent_battle_axe_1h: {
    id: 'crescent_battle_axe_1h',
    name: 'Machado em Meia-Lua (1M)',
    damageTypeLabel: 'Machado 1M · Alavanca',
    weaponCategory: 'axe_1h',
    rarity: 'starter',
    hands: 1,
    isMagic: false,
    doubleForOnHighOrProne: true,
    damage: 15,
    dcBonus: 0,
    range: 1,
    fleeMod: 0,
    magicDamageBonus: 0,
    maxPmBonus: 0,
    effectText: '1M · Dano 15 + FOR · Dobra bônus de FOR em terreno alto ou alvo Caído',
    recommendedProfessions: ['merchant', 'swordsman'],
  },
  crescent_battle_axe_2h: {
    id: 'crescent_battle_axe_2h',
    name: 'Machado em Meia-Lua (2M)',
    damageTypeLabel: 'Machado 2M · Alavanca',
    weaponCategory: 'axe_2h',
    rarity: 'rare',
    hands: 2,
    isMagic: false,
    doubleForOnHighOrProne: true,
    damage: 25,
    dcBonus: 0,
    range: 1,
    fleeMod: -1,
    magicDamageBonus: 0,
    maxPmBonus: 0,
    effectText: '2M · Dano 25 + FOR · Dobra bônus de FOR em terreno alto ou alvo Caído',
    recommendedProfessions: ['merchant', 'swordsman'],
  },
  radiant_liturgical_mace: {
    id: 'radiant_liturgical_mace',
    name: 'Maça Litúrgica Radiante',
    damageTypeLabel: 'Maça 1M · Sagrado Inato',
    weaponCategory: 'mace_1h',
    rarity: 'rare',
    hands: 1,
    isMagic: false,
    innateElement: 'Sagrado',
    cannotImbue: true,
    ignoreRdVsUndeadShadow: true,
    damage: 14,
    dcBonus: 1,
    range: 1,
    fleeMod: 0,
    magicDamageBonus: 0,
    maxPmBonus: 0,
    effectText: '1M · Sagrado Inato · Dano 14 · 150% e ignora RD vs Mortos-Vivos/Sombrios',
    recommendedProfessions: ['acolyte', 'merchant', 'swordsman'],
  },

  // --- 3.5 Armas de Disparo e Pólvora (Calibradas a ~70% do Melee) ---
  sylvan_longbow: {
    id: 'sylvan_longbow',
    name: 'Arco Longo Silvestre',
    damageTypeLabel: 'Arco 2M · Alcance 7',
    weaponCategory: 'longbow_2h',
    rarity: 'starter',
    hands: 2,
    isMagic: false,
    longRangeDcBonus: { minDist: 5, dcBonus: 2 },
    damage: 12,
    dcBonus: 2,
    range: 7,
    fleeMod: -1,
    magicDamageBonus: 0,
    maxPmBonus: 0,
    effectText: '2M · Dano 12 + DEX · Alc 7 · +2 DC em alvos a 5+ caselas',
    recommendedProfessions: ['archer'],
  },
  ashen_fire_bow: {
    id: 'ashen_fire_bow',
    name: 'Arco de Fogo das Cinzas',
    damageTypeLabel: 'Arco 2M · Fogo Inato',
    weaponCategory: 'longbow_2h',
    rarity: 'rare',
    hands: 2,
    isMagic: false,
    innateElement: 'Fogo',
    cannotImbue: true,
    igniteFlammable2x2: true,
    damage: 11,
    dcBonus: 2,
    range: 6,
    fleeMod: -1,
    magicDamageBonus: 0,
    maxPmBonus: 0,
    effectText: '2M · Fogo Inato · Dano 11 + DEX · Alc 6 · Incendeia solo inflamável (2×2)',
    recommendedProfessions: ['archer'],
  },
  heavy_hook_crossbow: {
    id: 'heavy_hook_crossbow',
    name: 'Besta de Gancho Pesado',
    damageTypeLabel: 'Besta 1M · Repulsão',
    weaponCategory: 'crossbow_1h',
    rarity: 'starter',
    hands: 1,
    isMagic: false,
    requiresReloadWithOffhand: true,
    pushOnHit: 1,
    damage: 8,
    dcBonus: 2,
    range: 4,
    fleeMod: 0,
    magicDamageBonus: 0,
    maxPmBonus: 0,
    effectText: '1M · Dano 8 + DEX · Alc 4 · Empurra 1 casela · Recarga c/ escudo pesado',
    recommendedProfessions: ['archer', 'thief'],
  },
  double_flintlock_pistol: {
    id: 'double_flintlock_pistol',
    name: 'Pistola de Pederneira Dupla',
    damageTypeLabel: 'Pistola 1M · 2 Tiros',
    weaponCategory: 'pistol_1h',
    rarity: 'starter',
    hands: 1,
    isMagic: false,
    doubleBasicShotWithReload: true,
    damage: 6,
    dcBonus: 2,
    range: 3,
    fleeMod: 0,
    magicDamageBonus: 0,
    maxPmBonus: 0,
    effectText: '1M · 2 Tiros (6 + DEX cada) no Ataque Básico · Alc 3 · Impõe Recarga',
    recommendedProfessions: ['gunslinger'],
  },
  armor_piercing_rifle: {
    id: 'armor_piercing_rifle',
    name: 'Rifle Quebra-Blindagem',
    damageTypeLabel: 'Rifle 2M · 50% Pen RD',
    weaponCategory: 'rifle_2h',
    rarity: 'rare',
    hands: 2,
    isMagic: false,
    passiveIgnoreRdPct: 0.5,
    damage: 13,
    dcBonus: 3,
    range: 6,
    fleeMod: -1,
    magicDamageBonus: 0,
    maxPmBonus: 0,
    effectText: '2M · Dano 13 + DEX · Alc 6 · +3 DC · Ignora 50% da RD Física',
    recommendedProfessions: ['gunslinger'],
  },

  // --- Focos Mágicos e Litúrgicos (Mago / Noviço — calibrados a ~75% do Melee) ---
  elemental_wand: {
    id: 'elemental_wand',
    name: 'Varinha Elemental',
    damageTypeLabel: 'Varinha 1M',
    weaponCategory: 'wand_1h',
    rarity: 'starter',
    hands: 1,
    isMagic: true,
    isSupportItem: true,
    damage: 6,
    dcBonus: 1,
    range: 1,
    fleeMod: 0,
    magicDamageBonus: 5,
    maxPmBonus: 2,
    effectText: '1M · Varinha · +5 Dano Mág · +2 PM · +1 DC',
    recommendedProfessions: ['mage'],
  },
  arcane_staff: {
    id: 'arcane_staff',
    name: 'Cajado Arcano',
    damageTypeLabel: 'Cajado 2M',
    weaponCategory: 'staff_2h',
    rarity: 'starter',
    hands: 2,
    isMagic: true,
    isSupportItem: true,
    spellPmDiscount: 1,
    healBonusPct: 15,
    miracleRangeBonus: 1,
    damage: 8,
    dcBonus: 1,
    range: 1,
    fleeMod: -1,
    magicDamageBonus: 6,
    maxPmBonus: 4,
    effectText: '2M · Cajado · +6 Mág · -1 PM em magias · +15% Cura/+1 Alc (Noviço)',
    recommendedProfessions: ['mage', 'acolyte'],
  },
  storm_staff: {
    id: 'storm_staff',
    name: 'Cajado da Tempestade',
    damageTypeLabel: 'Cajado Raro 2M',
    weaponCategory: 'staff_2h',
    rarity: 'rare',
    hands: 2,
    isMagic: true,
    isSupportItem: true,
    spellPmDiscount: 1,
    healBonusPct: 15,
    miracleRangeBonus: 1,
    damage: 10,
    dcBonus: 2,
    range: 1,
    fleeMod: -1,
    magicDamageBonus: 9,
    maxPmBonus: 5,
    effectText: '2M · Cajado · +9 Mág · -1 PM em magias · +5 PM · +2 DC',
    recommendedProfessions: ['mage', 'acolyte'],
  },
  sacred_staff: {
    id: 'sacred_staff',
    name: 'Bastão Sagrado',
    damageTypeLabel: 'Bastão 2M',
    weaponCategory: 'staff_2h',
    rarity: 'starter',
    hands: 2,
    isMagic: true,
    isSupportItem: true,
    spellPmDiscount: 1,
    healBonusPct: 15,
    miracleRangeBonus: 1,
    damage: 8,
    dcBonus: 1,
    range: 1,
    fleeMod: -1,
    magicDamageBonus: 5,
    maxPmBonus: 4,
    effectText: '2M · Bastão · +5 Mág · +15% Cura · +1 Alcance de Milagres · +4 PM',
    recommendedProfessions: ['acolyte'],
  },
  sacred_relic: {
    id: 'sacred_relic',
    name: 'Símbolo Sagrado',
    damageTypeLabel: 'Símbolo 1M',
    weaponCategory: 'holy_symbol_1h',
    rarity: 'starter',
    hands: 1,
    isMagic: true,
    isSupportItem: true,
    damage: 6,
    dcBonus: 1,
    range: 1,
    fleeMod: 0,
    magicDamageBonus: 5,
    maxPmBonus: 3,
    effectText: '1M · Símbolo Sagrado · +5 Mág · +3 PM · Permite Escudo',
    recommendedProfessions: ['acolyte'],
  },
  profane_symbol: {
    id: 'profane_symbol',
    name: 'Relíquia Consagrada',
    damageTypeLabel: 'Símbolo Raro 1M',
    weaponCategory: 'holy_symbol_1h',
    rarity: 'rare',
    hands: 1,
    isMagic: true,
    isSupportItem: true,
    damage: 8,
    dcBonus: 2,
    range: 1,
    fleeMod: 0,
    magicDamageBonus: 7,
    maxPmBonus: 3,
    effectText: '1M · Símbolo · +7 Mág · +3 PM · +2 DC',
    recommendedProfessions: ['acolyte'],
  },

  // --- Armas de Conjuntos de Sinergia (12 Peças) ---
  garrison_longsword: {
    id: 'garrison_longsword',
    name: 'Espada Longa de Guarnição',
    setId: 'iron_guard',
    damageTypeLabel: 'Espada 1M · Conjunto',
    weaponCategory: 'sword_1h',
    rarity: 'starter',
    hands: 1,
    isMagic: false,
    damage: 12,
    dcBonus: 1,
    range: 1,
    fleeMod: 0,
    magicDamageBonus: 0,
    maxPmBonus: 0,
    effectText: '1M · Dano 12 + FOR · +1 na DC de Precisão',
    recommendedProfessions: ['swordsman', 'merchant', 'thief'],
  },
  fortified_vanguard_mace: {
    id: 'fortified_vanguard_mace',
    name: 'Maça da Vanguarda Fortificada',
    setId: 'unyielding_bastion',
    damageTypeLabel: 'Maça 1M · Conjunto',
    weaponCategory: 'mace_1h',
    rarity: 'starter',
    hands: 1,
    isMagic: false,
    shredRdOnHit: { amount: 1, maxTotal: 3 },
    damage: 12,
    dcBonus: 1,
    range: 1,
    fleeMod: 0,
    magicDamageBonus: 0,
    maxPmBonus: 0,
    effectText: '1M · Dano 12 + FOR · Reduz RD Física do alvo em -1 ao acertar (até -3)',
    recommendedProfessions: ['swordsman', 'merchant', 'acolyte'],
  },
  yew_composite_bow: {
    id: 'yew_composite_bow',
    name: 'Arco Composto de Teixo',
    setId: 'sylvan_tracker',
    damageTypeLabel: 'Arco 2M · Conjunto',
    weaponCategory: 'longbow_2h',
    rarity: 'starter',
    hands: 2,
    isMagic: false,
    damage: 11,
    dcBonus: 2,
    range: 6,
    fleeMod: 0,
    magicDamageBonus: 0,
    maxPmBonus: 0,
    effectText: '2M · Alcance 6 · Dano 11 + DEX · Sem penalidade de movimento',
    recommendedProfessions: ['archer'],
  },
  notched_heavy_crossbow: {
    id: 'notched_heavy_crossbow',
    name: 'Besta Pesada de Entalhe',
    setId: 'steppe_sharpshooter',
    damageTypeLabel: 'Besta 1M · Conjunto',
    weaponCategory: 'crossbow_1h',
    rarity: 'starter',
    hands: 1,
    isMagic: false,
    requiresReloadWithOffhand: true,
    damage: 10,
    dcBonus: 2,
    range: 5,
    fleeMod: 0,
    magicDamageBonus: 0,
    maxPmBonus: 0,
    effectText: '1M · Alcance 5 · Dano 10 + DEX · Exige recarga com mão secundária ocupada',
    recommendedProfessions: ['archer', 'thief'],
  },
  double_edged_dagger: {
    id: 'double_edged_dagger',
    name: 'Adaga de Dois Gumes',
    setId: 'spectral_thief',
    damageTypeLabel: 'Adaga 1M · Conjunto',
    weaponCategory: 'dagger_1h',
    rarity: 'starter',
    hands: 1,
    isMagic: false,
    powerStatOverride: 'DEX',
    critMarginBonus: 2,
    damage: 10,
    dcBonus: 2,
    range: 1,
    fleeMod: 1,
    magicDamageBonus: 0,
    maxPmBonus: 0,
    effectText: '1M · Dano 10 + DEX · Alta margem de acerto crítico (+2 margem crítica)',
    recommendedProfessions: ['thief', 'swordsman', 'mage'],
  },
  silk_wrapped_gauntlets: {
    id: 'silk_wrapped_gauntlets',
    name: 'Manoplas Enfaixadas de Seda',
    setId: 'wind_dancer',
    damageTypeLabel: 'Desarmado · Conjunto',
    weaponCategory: 'unarmed',
    rarity: 'starter',
    hands: 2,
    isMagic: false,
    useBestOfForAgi: true,
    damage: 15,
    dcBonus: 2,
    range: 1,
    fleeMod: 2,
    magicDamageBonus: 0,
    maxPmBonus: 0,
    effectText: 'Desarmado · Dano 15 + FOR/AGI (maior) · +2 DC · +2 ESQ (Taekwon)',
    recommendedProfessions: ['taekwon'],
  },
  ash_runic_staff: {
    id: 'ash_runic_staff',
    name: 'Cajado Rúnico de Freixo',
    setId: 'elemental_scholar',
    damageTypeLabel: 'Cajado 2M · Conjunto',
    weaponCategory: 'staff_2h',
    rarity: 'starter',
    hands: 2,
    isMagic: true,
    isSupportItem: true,
    spellPmDiscount: 1,
    damage: 8,
    dcBonus: 1,
    range: 1,
    fleeMod: 0,
    magicDamageBonus: 6,
    maxPmBonus: 3,
    effectText: '2M · +6 Dano Mág · +3 PM · Reduz custo de magias em -1 PM (mín 1 PM)',
    recommendedProfessions: ['mage', 'acolyte'],
  },
  vulcanized_crystal_wand: {
    id: 'vulcanized_crystal_wand',
    name: 'Varinha de Cristal Vulcanizado',
    setId: 'primordial_spark',
    damageTypeLabel: 'Varinha 1M · Fogo Inato',
    weaponCategory: 'wand_1h',
    rarity: 'starter',
    hands: 1,
    isMagic: true,
    isSupportItem: true,
    innateElement: 'Fogo',
    cannotImbue: true,
    damage: 6,
    dcBonus: 1,
    range: 1,
    fleeMod: 0,
    magicDamageBonus: 6,
    maxPmBonus: 2,
    effectText: '1M · Fogo Inato · +6 Dano Mág · +2 PM · Permite foco ou escudo leve na off-hand',
    recommendedProfessions: ['mage'],
  },
  sacred_battle_mace: {
    id: 'sacred_battle_mace',
    name: 'Maça Sagrada de Batalha',
    setId: 'radiant_devotion',
    damageTypeLabel: 'Maça 1M · Sagrado Inato',
    weaponCategory: 'mace_1h',
    rarity: 'starter',
    hands: 1,
    isMagic: false,
    innateElement: 'Sagrado',
    cannotImbue: true,
    ignoreRdVsUndeadShadow: true,
    damage: 13,
    dcBonus: 1,
    range: 1,
    fleeMod: 0,
    magicDamageBonus: 0,
    maxPmBonus: 0,
    effectText: '1M · Sagrado Inato · Dano 13 + FOR · Eficaz e ignora RD vs Mortos-Vivos/Sombrios',
    recommendedProfessions: ['acolyte', 'swordsman', 'merchant'],
  },
  providence_crozier: {
    id: 'providence_crozier',
    name: 'Báculo da Providência',
    setId: 'blessed_shepherd',
    damageTypeLabel: 'Bastão 2M · Sagrado Inato',
    weaponCategory: 'staff_2h',
    rarity: 'starter',
    hands: 2,
    isMagic: true,
    isSupportItem: true,
    innateElement: 'Sagrado',
    cannotImbue: true,
    healBonusPct: 15,
    miracleRangeBonus: 1,
    damage: 8,
    dcBonus: 1,
    range: 1,
    fleeMod: 0,
    magicDamageBonus: 5,
    maxPmBonus: 3,
    effectText: '2M · Sagrado Inato · +5 Mág · +15% Cura · +1 alcance em habilidades benéficas',
    recommendedProfessions: ['acolyte'],
  },
  reinforced_revolver_pistol: {
    id: 'reinforced_revolver_pistol',
    name: 'Pistola de Tambor Reforçado',
    setId: 'frontier_duel',
    damageTypeLabel: 'Pistola 1M · Conjunto',
    weaponCategory: 'pistol_1h',
    rarity: 'starter',
    hands: 1,
    isMagic: false,
    damage: 9,
    dcBonus: 2,
    range: 4,
    fleeMod: 0,
    magicDamageBonus: 0,
    maxPmBonus: 0,
    effectText: '1M · Alcance 4 · Dano 9 + DEX · +2 DC · Disparo contínuo sem recarga',
    recommendedProfessions: ['gunslinger'],
  },
  rifled_infantry_carbine: {
    id: 'rifled_infantry_carbine',
    name: 'Rifle Estriado de Infantaria',
    setId: 'trench_regiment',
    damageTypeLabel: 'Rifle 2M · Conjunto',
    weaponCategory: 'rifle_2h',
    rarity: 'starter',
    hands: 2,
    isMagic: false,
    ignoreFlatRd: 2,
    damage: 12,
    dcBonus: 3,
    range: 6,
    fleeMod: 0,
    magicDamageBonus: 0,
    maxPmBonus: 0,
    effectText: '2M · Alcance 6 · Dano 12 + DEX · +3 DC · Ignora 2 pontos de RD Física',
    recommendedProfessions: ['gunslinger'],
  },
};

// =====================================================================
// 4.5 ESCUDOS V2 E MÃO SECUNDÁRIA
// =====================================================================

export const OFF_HAND_ITEMS: Record<OffHandId, OffHandItem> = {
  none: {
    id: 'none',
    name: 'Mão Livre',
    category: 'Vazio / Equilíbrio',
    offHandCategory: 'none',
    rarity: 'starter',
    physicalRd: 0,
    fleeMod: 0,
    fleeVsMeleeBonus: 0,
    meleeDamageBonus: 0,
    dcBonus: 0,
    magicDamageBonus: 0,
    maxPmBonus: 0,
    effectText: 'Mão secundária livre (recarga automática de Besta 1M)',
    recommendedProfessions: [...PROFESSION_ORDER],
  },
  // Secundárias Iniciais de Aprendiz
  apprentice_shield: {
    id: 'apprentice_shield',
    name: 'Escudo de Aprendiz',
    isApprentice: true,
    category: 'Escudo · Aprendiz',
    offHandCategory: 'shield',
    rarity: 'starter',
    isShield: true,
    physicalRd: 3,
    fleeMod: 0,
    fleeVsMeleeBonus: 0,
    meleeDamageBonus: 0,
    dcBonus: 0,
    magicDamageBonus: 0,
    maxPmBonus: 0,
    effectText: 'Inicial · +3 RD Fís',
    recommendedProfessions: ['swordsman', 'merchant', 'acolyte', 'archer', 'gunslinger', 'mage'],
  },
  apprentice_offhand_dagger: {
    id: 'apprentice_offhand_dagger',
    name: 'Adaga Secundária de Aprendiz',
    isApprentice: true,
    category: 'Adaga 1M · Aprendiz',
    offHandCategory: 'dagger',
    rarity: 'starter',
    isWeapon: true,
    physicalRd: 0,
    fleeMod: 0,
    fleeVsMeleeBonus: 1,
    meleeDamageBonus: 2,
    dcBonus: 0,
    magicDamageBonus: 0,
    maxPmBonus: 0,
    effectText: 'Inicial Dual · +1 ESQ vs melee · +2 Dano',
    recommendedProfessions: ['thief', 'swordsman', 'archer', 'gunslinger'],
  },
  apprentice_offhand_pistol: {
    id: 'apprentice_offhand_pistol',
    name: 'Pistola Secundária de Aprendiz',
    isApprentice: true,
    category: 'Pistola 1M · Aprendiz',
    offHandCategory: 'pistol',
    rarity: 'starter',
    isWeapon: true,
    physicalRd: 0,
    fleeMod: 0,
    fleeVsMeleeBonus: 0,
    meleeDamageBonus: 1,
    dcBonus: 1,
    magicDamageBonus: 0,
    maxPmBonus: 0,
    effectText: 'Inicial Dual · +1 Dano · +1 DC',
    recommendedProfessions: ['gunslinger'],
  },
  apprentice_tome: {
    id: 'apprentice_tome',
    name: 'Tomo de Aprendiz',
    isApprentice: true,
    category: 'Foco · Aprendiz',
    offHandCategory: 'tome',
    rarity: 'starter',
    physicalRd: 0,
    fleeMod: 0,
    fleeVsMeleeBonus: 0,
    meleeDamageBonus: 0,
    dcBonus: 0,
    magicDamageBonus: 2,
    maxPmBonus: 1,
    effectText: 'Inicial · +2 Dano Mág · +1 PM',
    recommendedProfessions: ['mage', 'acolyte'],
  },
  buckler: {
    id: 'buckler',
    name: 'Broquel Leve',
    category: 'Escudo Leve 1M',
    offHandCategory: 'shield',
    rarity: 'starter',
    isShield: true,
    noReloadPenalty: true,
    physicalRd: 2,
    fleeMod: 2,
    fleeVsMeleeBonus: 0,
    meleeDamageBonus: 0,
    dcBonus: 0,
    magicDamageBonus: 0,
    maxPmBonus: 0,
    effectText: 'Escudo Leve · +2 ESQ · +2 RD Fís · Não penaliza recarga de Besta 1M',
    recommendedProfessions: ['swordsman', 'thief', 'archer', 'gunslinger', 'acolyte', 'mage'],
  },
  tower_shield: {
    id: 'tower_shield',
    name: 'Escudo Torre Pesado',
    category: 'Escudo Pesado 1M',
    offHandCategory: 'shield',
    rarity: 'rare',
    isShield: true,
    physicalRd: 7,
    rangedRdBonus: 8,
    speedMod: -1,
    fleeMod: -1,
    fleeVsMeleeBonus: 0,
    meleeDamageBonus: 0,
    dcBonus: 0,
    magicDamageBonus: 0,
    maxPmBonus: 0,
    effectText: '+7 RD Fís · +8 RD Ranged · -1 Mov',
    recommendedProfessions: ['swordsman', 'merchant'],
  },
  silver_mirror_shield: {
    id: 'silver_mirror_shield',
    name: 'Escudo Espelhado de Prata',
    category: 'Escudo Arcano 1M',
    offHandCategory: 'shield',
    rarity: 'rare',
    isShield: true,
    physicalRd: 2,
    magicRd: 8,
    reflectSingleTargetMagicPct: 0.5,
    fleeMod: 0,
    fleeVsMeleeBonus: 0,
    meleeDamageBonus: 0,
    dcBonus: 0,
    magicDamageBonus: 0,
    maxPmBonus: 0,
    effectText: '+8 RD Mág · +2 RD Fís · Ao resistir magia de alvo único, reflete 50% do dano',
    recommendedProfessions: ['swordsman', 'acolyte', 'merchant', 'mage'],
  },
  mystic_tome: {
    id: 'mystic_tome',
    name: 'Tomo de Foco Místico',
    category: 'Tomo 1M',
    offHandCategory: 'tome',
    rarity: 'starter',
    physicalRd: 0,
    fleeMod: 0,
    fleeVsMeleeBonus: 0,
    meleeDamageBonus: 0,
    dcBonus: 0,
    magicDamageBonus: 3,
    maxPmBonus: 2,
    effectText: 'Tomo · +3 Dano Mágico · +2 PM Máx',
    recommendedProfessions: ['mage', 'acolyte'],
  },
  profane_censer: {
    id: 'profane_censer',
    name: 'Turíbulo Ritualístico',
    category: 'Tomo / Foco 1M',
    offHandCategory: 'tome',
    rarity: 'rare',
    physicalRd: 0,
    fleeMod: 0,
    fleeVsMeleeBonus: 0,
    meleeDamageBonus: 0,
    dcBonus: 1,
    magicDamageBonus: 4,
    maxPmBonus: 2,
    effectText: 'Foco · +4 Dano Mágico · +2 PM · +1 DC',
    recommendedProfessions: ['acolyte', 'mage'],
  },
  parrying_dagger: {
    id: 'parrying_dagger',
    name: 'Main-Gauche de Duelo',
    category: 'Adaga Aparadora 1M',
    offHandCategory: 'dagger',
    rarity: 'starter',
    isWeapon: true,
    physicalRd: 0,
    fleeMod: 0,
    fleeVsMeleeBonus: 2,
    meleeDamageBonus: 4,
    dcBonus: 1,
    magicDamageBonus: 0,
    maxPmBonus: 0,
    effectText: 'Dual Wield · +2 ESQ permanente contra melee · +4 Dano · +1 DC',
    recommendedProfessions: ['thief', 'swordsman', 'archer', 'gunslinger'],
  },
  offhand_sword: {
    id: 'offhand_sword',
    name: 'Espada Secundária',
    category: 'Espada 1M Secundária',
    offHandCategory: 'sword',
    rarity: 'starter',
    isWeapon: true,
    physicalRd: 0,
    fleeMod: 0,
    fleeVsMeleeBonus: 1,
    meleeDamageBonus: 6,
    dcBonus: 1,
    magicDamageBonus: 0,
    maxPmBonus: 0,
    effectText: 'Dual Wield · +6 Dano Melee · +1 DC',
    recommendedProfessions: ['swordsman', 'thief'],
  },
  offhand_axe: {
    id: 'offhand_axe',
    name: 'Machadinha de Combate',
    category: 'Machado 1M Secundário',
    offHandCategory: 'axe',
    rarity: 'rare',
    isWeapon: true,
    physicalRd: 0,
    fleeMod: 0,
    fleeVsMeleeBonus: 0,
    meleeDamageBonus: 8,
    dcBonus: 0,
    magicDamageBonus: 0,
    maxPmBonus: 0,
    effectText: 'Dual Wield · +8 Dano Melee',
    recommendedProfessions: ['swordsman', 'merchant'],
  },
  offhand_pistol: {
    id: 'offhand_pistol',
    name: 'Pistola Secundária',
    category: 'Pistola 1M Secundária',
    offHandCategory: 'pistol',
    rarity: 'starter',
    isWeapon: true,
    physicalRd: 0,
    fleeMod: 0,
    fleeVsMeleeBonus: 0,
    meleeDamageBonus: 3,
    dcBonus: 2,
    magicDamageBonus: 0,
    maxPmBonus: 0,
    effectText: 'Dual Pistolas · +2 DC · +3 Dano',
    recommendedProfessions: ['gunslinger'],
  },
  offhand_wand: {
    id: 'offhand_wand',
    name: 'Varinha Auxiliar',
    category: 'Varinha 1M Secundária',
    offHandCategory: 'wand',
    rarity: 'starter',
    isWeapon: true,
    physicalRd: 0,
    fleeMod: 0,
    fleeVsMeleeBonus: 0,
    meleeDamageBonus: 0,
    dcBonus: 1,
    magicDamageBonus: 3,
    maxPmBonus: 2,
    effectText: 'Foco Duplo · +3 Dano Mág · +2 PM',
    recommendedProfessions: ['mage'],
  },
  reinforced_tower_shield: {
    id: 'reinforced_tower_shield',
    name: 'Escudo de Torre Reforçado',
    setId: 'unyielding_bastion',
    category: 'Escudo Pesado 1M · Conjunto',
    offHandCategory: 'shield',
    rarity: 'starter',
    isShield: true,
    physicalRd: 7,
    rangedRdBonus: 5,
    speedMod: -1,
    fleeMod: 0,
    fleeVsMeleeBonus: 0,
    meleeDamageBonus: 0,
    dcBonus: 0,
    magicDamageBonus: 0,
    maxPmBonus: 0,
    effectText: '+7 RD Fís · +5 RD vs Distância · -1 Mov',
    recommendedProfessions: ['swordsman', 'merchant', 'acolyte'],
  },
};

// =====================================================================
// 5. ACESSÓRIOS BÁSICOS V2 (ANÉIS E AMULETOS)
// =====================================================================

export const RINGS: Record<RingId, RingItem> = {
  none: {
    id: 'none',
    name: 'Sem Anel',
    maxHpBonus: 0,
    maxPmBonus: 0,
    fleeBonus: 0,
    dcBonus: 0,
    meleeDamageBonus: 0,
    effectText: 'Slot de anel vazio',
    recommendedProfessions: [],
  },
  ring_centurion_iron: {
    id: 'ring_centurion_iron',
    name: 'Anel de Ferro do Centurião',
    attrBonus: { VIG: 1 },
    maxHpBonus: 6,
    maxPmBonus: 0,
    fleeBonus: 0,
    dcBonus: 0,
    meleeDamageBonus: 0,
    effectText: '+1 VIG · +6 PV Máximos',
    recommendedProfessions: ['swordsman', 'merchant', 'acolyte', 'taekwon'],
  },
  ring_night_stealth: {
    id: 'ring_night_stealth',
    name: 'Anel da Furtividade Noturna',
    attrBonus: { AGI: 1 },
    maxHpBonus: 0,
    maxPmBonus: 0,
    fleeBonus: 1,
    dcBonus: 0,
    meleeDamageBonus: 0,
    effectText: '+1 AGI · +1 no teste de Esquiva (ESQ)',
    recommendedProfessions: ['thief', 'archer', 'gunslinger', 'taekwon'],
  },
  ring_sharpshooter: {
    id: 'ring_sharpshooter',
    name: 'Anel do Franco-Atirador',
    attrBonus: { DEX: 1 },
    maxHpBonus: 0,
    maxPmBonus: 0,
    fleeBonus: 0,
    dcBonus: 0,
    rangedDcBonus: 1,
    meleeDamageBonus: 0,
    effectText: '+1 DEX · +1 Precisão (DC) em ataques à distância',
    recommendedProfessions: ['archer', 'gunslinger', 'thief'],
  },
  ring_merchant_seal: {
    id: 'ring_merchant_seal',
    name: 'Anel de Selo do Mercador',
    attrBonus: { FOR: 1 },
    maxHpBonus: 0,
    maxPmBonus: 0,
    fleeBonus: 0,
    dcBonus: 0,
    meleeDamageBonus: 0,
    bluntDamageBonus: 3,
    effectText: '+1 FOR · +3 Dano Físico com armas contundentes (maças/martelos/machados)',
    recommendedProfessions: ['merchant', 'swordsman', 'acolyte'],
  },
  // --- Anéis de Conjuntos de Sinergia (6 Peças) ---
  ring_centurion_set: {
    id: 'ring_centurion_set',
    name: 'Anel do Centurião',
    setId: 'iron_guard',
    attrBonus: { VIG: 1 },
    maxHpBonus: 6,
    maxPmBonus: 0,
    fleeBonus: 0,
    dcBonus: 0,
    meleeDamageBonus: 0,
    effectText: '+1 VIG · +6 PV Máximos',
    recommendedProfessions: ['swordsman', 'merchant', 'acolyte'],
  },
  ring_perfect_aim: {
    id: 'ring_perfect_aim',
    name: 'Anel da Visada Perfeita',
    setId: 'steppe_sharpshooter',
    attrBonus: { DEX: 1 },
    maxHpBonus: 0,
    maxPmBonus: 0,
    fleeBonus: 0,
    dcBonus: 1,
    meleeDamageBonus: 0,
    effectText: '+1 DEX · +1 na Precisão (DC)',
    recommendedProfessions: ['archer', 'gunslinger', 'thief'],
  },
  ring_stealth_set: {
    id: 'ring_stealth_set',
    name: 'Anel da Furtividade',
    setId: 'spectral_thief',
    attrBonus: { AGI: 1 },
    maxHpBonus: 0,
    maxPmBonus: 0,
    fleeBonus: 1,
    dcBonus: 0,
    meleeDamageBonus: 0,
    effectText: '+1 AGI · +1 ESQ',
    recommendedProfessions: ['thief', 'taekwon', 'archer'],
  },
  ring_igneous_seal: {
    id: 'ring_igneous_seal',
    name: 'Anel do Selo Ígneo',
    setId: 'primordial_spark',
    attrBonus: { INT: 1 },
    maxHpBonus: 0,
    maxPmBonus: 2,
    fleeBonus: 0,
    dcBonus: 0,
    meleeDamageBonus: 0,
    effectText: '+1 INT · +2 PM Máximos',
    recommendedProfessions: ['mage', 'acolyte'],
  },
  ring_restorative_grace: {
    id: 'ring_restorative_grace',
    name: 'Anel da Graça Restauradora',
    setId: 'blessed_shepherd',
    attrBonus: { INT: 1, VIG: 1 },
    maxHpBonus: 0,
    maxPmBonus: 0,
    fleeBonus: 0,
    dcBonus: 0,
    meleeDamageBonus: 0,
    effectText: '+1 INT · +1 VIG',
    recommendedProfessions: ['acolyte', 'mage', 'swordsman'],
  },
  ring_calibrated_trigger: {
    id: 'ring_calibrated_trigger',
    name: 'Anel do Gatilho Calibrado',
    setId: 'trench_regiment',
    attrBonus: { DEX: 1 },
    maxHpBonus: 0,
    maxPmBonus: 0,
    fleeBonus: 0,
    dcBonus: 1,
    meleeDamageBonus: 0,
    effectText: '+1 DEX · +1 na Precisão (DC)',
    recommendedProfessions: ['gunslinger', 'archer', 'thief'],
  },
};

export const AMULETS: Record<AmuletId, AmuletItem> = {
  none: {
    id: 'none',
    name: 'Sem Amuleto',
    magicRdBonus: 0,
    initBonus: 0,
    statusPenaltyReduction: 0,
    elementalDamageBonus: 0,
    elementalResistPct: 0,
    effectText: 'Slot de colar vazio',
    recommendedProfessions: [],
  },
  amulet_clear_mind: {
    id: 'amulet_clear_mind',
    name: 'Amuleto da Mente Clara',
    attrBonus: { INT: 1 },
    magicRdBonus: 0,
    maxPmBonus: 3,
    initBonus: 0,
    statusPenaltyReduction: 0,
    elementalDamageBonus: 0,
    elementalResistPct: 0,
    effectText: '+1 INT · +3 PM Máximos',
    recommendedProfessions: ['mage', 'acolyte'],
  },
  amulet_blessed_rosary: {
    id: 'amulet_blessed_rosary',
    name: 'Rosário de Madeira Abençoada',
    attrBonus: { INT: 1 },
    magicRdBonus: 0,
    hpRegenPerRound: 2,
    initBonus: 0,
    statusPenaltyReduction: 0,
    elementalDamageBonus: 0,
    elementalResistPct: 0,
    effectText: '+1 INT · Regenera +2 PV por rodada',
    recommendedProfessions: ['acolyte', 'mage', 'swordsman'],
  },
  amulet_hawk_eye: {
    id: 'amulet_hawk_eye',
    name: 'Pingente do Olho de Rapina',
    attrBonus: { DEX: 1 },
    magicRdBonus: 0,
    rangedRangeBonus: 1,
    initBonus: 0,
    statusPenaltyReduction: 0,
    elementalDamageBonus: 0,
    elementalResistPct: 0,
    effectText: '+1 DEX · +1 casela no alcance de disparos',
    recommendedProfessions: ['archer', 'gunslinger', 'thief'],
  },
  amulet_rustic_vigor: {
    id: 'amulet_rustic_vigor',
    name: 'Medalhão do Vigor Rústico',
    attrBonus: { VIG: 1 },
    magicRdBonus: 0,
    stunKnockdownResistBonus: 3,
    initBonus: 0,
    statusPenaltyReduction: 0,
    elementalDamageBonus: 0,
    elementalResistPct: 0,
    effectText: '+1 VIG · +3 resistência contra Atordoamento e Queda',
    recommendedProfessions: ['swordsman', 'merchant', 'taekwon'],
  },
  // --- Amuletos de Conjuntos de Sinergia (6 Peças) ---
  amulet_living_rock: {
    id: 'amulet_living_rock',
    name: 'Amuleto da Rocha Viva',
    setId: 'unyielding_bastion',
    attrBonus: { VIG: 1 },
    physicalRdBonus: 2,
    magicRdBonus: 0,
    initBonus: 0,
    statusPenaltyReduction: 0,
    elementalDamageBonus: 0,
    elementalResistPct: 0,
    effectText: '+1 VIG · +2 RD Física',
    recommendedProfessions: ['swordsman', 'merchant', 'acolyte'],
  },
  amulet_raptor_eye: {
    id: 'amulet_raptor_eye',
    name: 'Amuleto Olho de Rapina',
    setId: 'sylvan_tracker',
    attrBonus: { DEX: 1 },
    magicRdBonus: 0,
    initBonus: 1,
    statusPenaltyReduction: 0,
    elementalDamageBonus: 0,
    elementalResistPct: 0,
    effectText: '+1 DEX · +1 Iniciativa',
    recommendedProfessions: ['archer', 'gunslinger', 'thief'],
  },
  amulet_whirlwind: {
    id: 'amulet_whirlwind',
    name: 'Amuleto do Redemoinho',
    setId: 'wind_dancer',
    attrBonus: { AGI: 1 },
    speedBonus: 1,
    magicRdBonus: 0,
    initBonus: 0,
    statusPenaltyReduction: 0,
    elementalDamageBonus: 0,
    elementalResistPct: 0,
    effectText: '+1 AGI · +1 Ponto de Movimento no grid',
    recommendedProfessions: ['taekwon', 'thief', 'archer'],
  },
  amulet_clear_mind_set: {
    id: 'amulet_clear_mind_set',
    name: 'Talismã da Mente Clara',
    setId: 'elemental_scholar',
    attrBonus: { INT: 1 },
    maxPmBonus: 2,
    magicRdBonus: 0,
    initBonus: 0,
    statusPenaltyReduction: 0,
    elementalDamageBonus: 0,
    elementalResistPct: 0,
    effectText: '+1 INT · +2 PM Máximos',
    recommendedProfessions: ['mage', 'acolyte'],
  },
  gilded_oak_rosary: {
    id: 'gilded_oak_rosary',
    name: 'Rosário de Carvalho Banhado',
    setId: 'radiant_devotion',
    attrBonus: { INT: 1 },
    hpRegenPerRound: 2,
    magicRdBonus: 0,
    initBonus: 0,
    statusPenaltyReduction: 0,
    elementalDamageBonus: 0,
    elementalResistPct: 0,
    effectText: '+1 INT · Regeneração passiva de +2 PV por rodada',
    recommendedProfessions: ['acolyte', 'mage', 'swordsman'],
  },
  treated_leather_bandolier: {
    id: 'treated_leather_bandolier',
    name: 'Bandoleira de Couro Tratado',
    setId: 'frontier_duel',
    attrBonus: { DEX: 1 },
    dcBonus: 1,
    magicRdBonus: 0,
    initBonus: 0,
    statusPenaltyReduction: 0,
    elementalDamageBonus: 0,
    elementalResistPct: 0,
    effectText: '+1 DEX · +1 na Precisão (DC)',
    recommendedProfessions: ['gunslinger', 'archer', 'thief'],
  },
};

// =====================================================================
// Legacy Save Migration Maps (Zero-Breakage Upgrade to V2 Catalog)
// =====================================================================

const LEGACY_ARMOR_MAP: Record<string, ArmorId> = {
  tunic_apprentice: 'ethereal_weaver_tunic',
  scout_garb: 'reptile_leather_garb',
  studded_leather: 'runic_vitality_jerkin',
  chainmail: 'riveted_chainmail',
  bronze_plate: 'iron_plate_armor',
};

const LEGACY_MAIN_HAND_MAP: Record<string, MainHandId> = {
  short_sword: 'gladius_militar',
  bastard_sword: 'executioner_sabre',
  steel_dagger: 'pungent_stiletto',
  venom_stiletto: 'crypt_poison_dagger',
  steel_greatsword: 'heavy_steel_greatsword',
  executioner_blade: 'barbed_zweihander',
  combat_spear: 'piercing_rapier',
  heavy_halberd: 'wide_claymore',
  war_axe: 'crescent_battle_axe_1h',
  battle_axe_2h: 'crescent_battle_axe_2h',
  morningstar: 'lead_mace',
  war_hammer: 'heavy_war_hammer',
  recurve_bow: 'sylvan_longbow',
  light_crossbow: 'heavy_hook_crossbow',
  heavy_crossbow: 'heavy_hook_crossbow',
  flintlock_pistol: 'double_flintlock_pistol',
  precision_rifle: 'armor_piercing_rifle',
};

const LEGACY_OFF_HAND_MAP: Record<string, OffHandId> = {
  wooden_shield: 'buckler',
};

const LEGACY_RING_MAP: Record<string, RingId> = {
  ring_vitality: 'ring_centurion_iron',
  ring_focus: 'ring_centurion_iron',
  ring_reflexes: 'ring_night_stealth',
  ring_precision: 'ring_sharpshooter',
  ring_bruteforce: 'ring_merchant_seal',
};

const LEGACY_AMULET_MAP: Record<string, AmuletId> = {
  amulet_arcane_ward: 'amulet_clear_mind',
  pendant_readiness: 'amulet_hawk_eye',
  collar_firmness: 'amulet_rustic_vigor',
  amulet_fire: 'amulet_clear_mind',
  amulet_water: 'amulet_blessed_rosary',
  amulet_wind: 'amulet_hawk_eye',
  amulet_earth: 'amulet_rustic_vigor',
};

export function migrateArmorId(id?: string): ArmorId {
  if (!id) return 'riveted_chainmail';
  if (id in ARMORS) return id as ArmorId;
  return LEGACY_ARMOR_MAP[id] ?? 'riveted_chainmail';
}

export function migrateMainHandId(id?: string): MainHandId {
  if (!id) return 'gladius_militar';
  if (id in MAIN_HAND_WEAPONS) return id as MainHandId;
  return LEGACY_MAIN_HAND_MAP[id] ?? 'gladius_militar';
}

export function migrateOffHandId(id?: string): OffHandId {
  if (!id) return 'none';
  if (id in OFF_HAND_ITEMS) return id as OffHandId;
  return LEGACY_OFF_HAND_MAP[id] ?? 'none';
}

export function migrateRingId(id?: string): RingId {
  if (!id) return 'none';
  if (id in RINGS) return id as RingId;
  return LEGACY_RING_MAP[id] ?? 'none';
}

export function migrateAmuletId(id?: string): AmuletId {
  if (!id) return 'none';
  if (id in AMULETS) return id as AmuletId;
  return LEGACY_AMULET_MAP[id] ?? 'none';
}

// =====================================================================
// Catalog Ordering & Starter / Rare Pools
// =====================================================================

export const ARMOR_ORDER: ArmorId[] = [
  // Aprendiz (Básicas)
  'apprentice_heavy_armor',
  'apprentice_medium_armor',
  'apprentice_jerkin',
  'apprentice_tunic',
  // Catálogo V2
  'iron_plate_armor',
  'iron_thorns_armor',
  'bastion_anti_projectile',
  'riveted_chainmail',
  'thermal_brigandine',
  'runic_vitality_jerkin',
  'reptile_leather_garb',
  'howling_wind_cloak',
  'barbed_thief_jacket',
  'ethereal_weaver_tunic',
  'sacred_channeler_habit',
  // Set Armors
  'forged_steel_cuirass',
  'deerskin_jerkin',
  'steppe_camouflage_cloak',
  'black_canvas_vest',
  'zephyr_acrobat_garb',
  'silver_thread_tunic',
  'lesser_pyromancer_habit',
  'pure_linen_vestment',
  'riveted_reinforced_jacket',
];

export const MAIN_HAND_ORDER: MainHandId[] = [
  'unarmed_fists',
  // Aprendiz (Básicas)
  'apprentice_sword_1h',
  'apprentice_greatsword_2h',
  'apprentice_dagger',
  'apprentice_axe_1h',
  'apprentice_axe_2h',
  'apprentice_mace_1h',
  'apprentice_bow',
  'apprentice_crossbow',
  'apprentice_pistol',
  'apprentice_rifle',
  'apprentice_staff',
  'apprentice_wand',
  'apprentice_holy_symbol',
  // 1H Swords
  'gladius_militar',
  'trench_broadsword',
  'piercing_rapier',
  'executioner_sabre',
  'volcanic_blade',
  'eternal_frost_sword',
  // 2H Swords
  'heavy_steel_greatsword',
  'wide_claymore',
  'barbed_zweihander',
  'seismic_greatsword',
  // Daggers
  'pungent_stiletto',
  'crypt_poison_dagger',
  'wind_paralyzing_dagger',
  'dueling_main_gauche',
  // Impact / Axes / Maces
  'lead_mace',
  'heavy_war_hammer',
  'crescent_battle_axe_1h',
  'crescent_battle_axe_2h',
  'radiant_liturgical_mace',
  // Ranged & Firearms
  'sylvan_longbow',
  'ashen_fire_bow',
  'heavy_hook_crossbow',
  'double_flintlock_pistol',
  'armor_piercing_rifle',
  // Magic & Liturgical Foci
  'elemental_wand',
  'arcane_staff',
  'storm_staff',
  'sacred_staff',
  'sacred_relic',
  'profane_symbol',
  // Set Weapons
  'garrison_longsword',
  'fortified_vanguard_mace',
  'yew_composite_bow',
  'notched_heavy_crossbow',
  'double_edged_dagger',
  'silk_wrapped_gauntlets',
  'ash_runic_staff',
  'vulcanized_crystal_wand',
  'sacred_battle_mace',
  'providence_crozier',
  'reinforced_revolver_pistol',
  'rifled_infantry_carbine',
];

export const OFF_HAND_ORDER: OffHandId[] = [
  'none',
  // Aprendiz (Básicas)
  'apprentice_shield',
  'apprentice_offhand_dagger',
  'apprentice_offhand_pistol',
  'apprentice_tome',
  // Catálogo V2
  'buckler',
  'tower_shield',
  'silver_mirror_shield',
  'mystic_tome',
  'profane_censer',
  'parrying_dagger',
  'offhand_sword',
  'offhand_axe',
  'offhand_pistol',
  'offhand_wand',
  'reinforced_tower_shield',
];

export const RING_ORDER: RingId[] = [
  'ring_centurion_iron',
  'ring_night_stealth',
  'ring_sharpshooter',
  'ring_merchant_seal',
  'ring_centurion_set',
  'ring_perfect_aim',
  'ring_stealth_set',
  'ring_igneous_seal',
  'ring_restorative_grace',
  'ring_calibrated_trigger',
  'none',
];

export const AMULET_ORDER: AmuletId[] = [
  'amulet_clear_mind',
  'amulet_blessed_rosary',
  'amulet_hawk_eye',
  'amulet_rustic_vigor',
  'amulet_living_rock',
  'amulet_raptor_eye',
  'amulet_whirlwind',
  'amulet_clear_mind_set',
  'gilded_oak_rosary',
  'treated_leather_bandolier',
  'none',
];

export const APPRENTICE_ARMORS: ArmorId[] = ARMOR_ORDER.filter(
  (id) => Boolean(ARMORS[id].isApprentice),
);

export const APPRENTICE_MAIN_HANDS: MainHandId[] = MAIN_HAND_ORDER.filter(
  (id) => Boolean(MAIN_HAND_WEAPONS[id].isApprentice),
);

export const APPRENTICE_OFF_HANDS: OffHandId[] = OFF_HAND_ORDER.filter(
  (id) => Boolean(OFF_HAND_ITEMS[id].isApprentice),
);

export const STARTER_MAIN_HANDS: MainHandId[] = MAIN_HAND_ORDER.filter(
  (id) =>
    id !== 'unarmed_fists' &&
    !MAIN_HAND_WEAPONS[id].isApprentice &&
    !MAIN_HAND_WEAPONS[id].setId &&
    MAIN_HAND_WEAPONS[id].rarity === 'starter',
);

export const STARTER_OFF_HANDS: OffHandId[] = OFF_HAND_ORDER.filter(
  (id) =>
    !OFF_HAND_ITEMS[id].isApprentice &&
    !OFF_HAND_ITEMS[id].setId &&
    OFF_HAND_ITEMS[id].rarity === 'starter',
);

export const RARE_MAIN_HANDS: MainHandId[] = MAIN_HAND_ORDER.filter(
  (id) =>
    id !== 'unarmed_fists' &&
    !MAIN_HAND_WEAPONS[id].isApprentice &&
    !MAIN_HAND_WEAPONS[id].setId &&
    MAIN_HAND_WEAPONS[id].rarity === 'rare',
);

export const RARE_OFF_HANDS: OffHandId[] = OFF_HAND_ORDER.filter(
  (id) =>
    !OFF_HAND_ITEMS[id].isApprentice &&
    !OFF_HAND_ITEMS[id].setId &&
    OFF_HAND_ITEMS[id].rarity === 'rare',
);

export const COMMON_ARMORS: ArmorId[] = ARMOR_ORDER.filter(
  (id) => !ARMORS[id].isApprentice && !ARMORS[id].setId,
);
export const COMMON_RINGS: RingId[] = RING_ORDER.filter(
  (id) => id !== 'none' && !RINGS[id].setId,
);
export const COMMON_AMULETS: AmuletId[] = AMULET_ORDER.filter(
  (id) => id !== 'none' && !AMULETS[id].setId,
);

// =====================================================================
// 6. REGISTRO OFICIAL DOS 12 CONJUNTOS DE SINERGIA (STATUS EXCEDENTES)
// =====================================================================

export interface EquipmentSetBonusSpec {
  attrBonus?: Partial<Record<AttributeKey, number>>;
  maxHp?: number;
  maxPm?: number;
  physicalRd?: number;
  magicRd?: number;
  rangedRd?: number;
  flee?: number;
  dc?: number;
  magicDc?: number;
  move?: number;
  range?: number;
  physicalDamage?: number;
  rangedDamage?: number;
  unarmedOrDaggerDamage?: number;
  firearmDamage?: number;
  magicDamage?: number;
  fireMagicDamage?: number;
  ignorePhysicalRd?: number;
  negateArmorMovePenalty?: boolean;
  flatHealBonus?: number;
  blessingStatBonus?: number;
}

export interface EquipmentSetPieceRef {
  slot: EquipmentSlotKey;
  itemId: string;
}

export interface EquipmentSetDefinition {
  id: EquipmentSetId;
  name: string;
  family: string;
  totalPieces: 2 | 3;
  biomes: DistrictId[];
  pieces: EquipmentSetPieceRef[];
  tier2Label: string;
  tier3Label?: string;
  bonus2: EquipmentSetBonusSpec;
  bonus3?: EquipmentSetBonusSpec;
}

export const EQUIPMENT_SET_ORDER: EquipmentSetId[] = [
  'iron_guard',
  'unyielding_bastion',
  'sylvan_tracker',
  'steppe_sharpshooter',
  'spectral_thief',
  'wind_dancer',
  'elemental_scholar',
  'primordial_spark',
  'radiant_devotion',
  'blessed_shepherd',
  'frontier_duel',
  'trench_regiment',
];

export const EQUIPMENT_SETS: Record<EquipmentSetId, EquipmentSetDefinition> = {
  // Família I: Tanque & Sustentação
  iron_guard: {
    id: 'iron_guard',
    name: 'A Guarda de Ferro',
    family: 'Tanque & Sustentação',
    totalPieces: 3,
    biomes: ['snow_peaks', 'cavern_depths'],
    pieces: [
      { slot: 'mainHand', itemId: 'garrison_longsword' },
      { slot: 'armor', itemId: 'forged_steel_cuirass' },
      { slot: 'ring', itemId: 'ring_centurion_set' },
    ],
    tier2Label: '+1 VIG · +2 RD Física',
    tier3Label: '+2 VIG (+3 total) · +8 PV Máx · +2 Dano Físico · Anula -1 Mov da armadura',
    bonus2: { attrBonus: { VIG: 1 }, physicalRd: 2 },
    bonus3: {
      attrBonus: { VIG: 2 },
      maxHp: 8,
      physicalDamage: 2,
      negateArmorMovePenalty: true,
    },
  },
  unyielding_bastion: {
    id: 'unyielding_bastion',
    name: 'O Bastião Inabalável',
    family: 'Tanque & Sustentação',
    totalPieces: 3,
    biomes: ['cavern_depths'],
    pieces: [
      { slot: 'mainHand', itemId: 'fortified_vanguard_mace' },
      { slot: 'offHand', itemId: 'reinforced_tower_shield' },
      { slot: 'amulet', itemId: 'amulet_living_rock' },
    ],
    tier2Label: '+1 FOR · +2 RD Física vs Distância',
    tier3Label: '+2 FOR (+3 total) · +2 VIG · +10 PV Máx · +2 RD Física geral',
    bonus2: { attrBonus: { FOR: 1 }, rangedRd: 2 },
    bonus3: { attrBonus: { FOR: 2, VIG: 2 }, maxHp: 10, physicalRd: 2 },
  },

  // Família II: Precisão & Longo Alcance
  sylvan_tracker: {
    id: 'sylvan_tracker',
    name: 'O Rastreador Silvestre',
    family: 'Precisão & Longo Alcance',
    totalPieces: 3,
    biomes: ['wind_forest'],
    pieces: [
      { slot: 'mainHand', itemId: 'yew_composite_bow' },
      { slot: 'armor', itemId: 'deerskin_jerkin' },
      { slot: 'amulet', itemId: 'amulet_raptor_eye' },
    ],
    tier2Label: '+1 DEX · +1 Alcance máximo',
    tier3Label: '+2 DEX (+3 total) · +2 Precisão (DC) · +3 Dano Físico à distância',
    bonus2: { attrBonus: { DEX: 1 }, range: 1 },
    bonus3: { attrBonus: { DEX: 2 }, dc: 2, rangedDamage: 3 },
  },
  steppe_sharpshooter: {
    id: 'steppe_sharpshooter',
    name: 'O Franco-Atirador das Estepes',
    family: 'Precisão & Longo Alcance',
    totalPieces: 3,
    biomes: ['snow_peaks'],
    pieces: [
      { slot: 'mainHand', itemId: 'notched_heavy_crossbow' },
      { slot: 'armor', itemId: 'steppe_camouflage_cloak' },
      { slot: 'ring', itemId: 'ring_perfect_aim' },
    ],
    tier2Label: '+1 DEX · +2 Dano Físico à distância',
    tier3Label: '+2 DEX (+3 total) · +2 DC · +2 ESQ · +3 Dano Físico · Ignora 2 RD Física',
    bonus2: { attrBonus: { DEX: 1 }, rangedDamage: 2 },
    bonus3: {
      attrBonus: { DEX: 2 },
      dc: 2,
      flee: 2,
      physicalDamage: 3,
      ignorePhysicalRd: 2,
    },
  },

  // Família III: Agilidade & Evasão
  spectral_thief: {
    id: 'spectral_thief',
    name: 'O Ladrão Espectral',
    family: 'Agilidade & Evasão',
    totalPieces: 3,
    biomes: ['cavern_depths'],
    pieces: [
      { slot: 'mainHand', itemId: 'double_edged_dagger' },
      { slot: 'armor', itemId: 'black_canvas_vest' },
      { slot: 'ring', itemId: 'ring_stealth_set' },
    ],
    tier2Label: '+1 AGI · +2 Esquiva permanente',
    tier3Label: '+2 AGI (+3 total) · +3 ESQ (+5 total) · +1 Ponto de Movimento permanente',
    bonus2: { attrBonus: { AGI: 1 }, flee: 2 },
    bonus3: { attrBonus: { AGI: 2 }, flee: 3, move: 1 },
  },
  wind_dancer: {
    id: 'wind_dancer',
    name: 'O Dançarino dos Ventos',
    family: 'Agilidade & Evasão',
    totalPieces: 3,
    biomes: ['wind_forest'],
    pieces: [
      { slot: 'mainHand', itemId: 'silk_wrapped_gauntlets' },
      { slot: 'armor', itemId: 'zephyr_acrobat_garb' },
      { slot: 'amulet', itemId: 'amulet_whirlwind' },
    ],
    tier2Label: '+1 AGI · +2 Dano Físico (desarmado ou adagas)',
    tier3Label: '+2 AGI (+3 total) · +1 FOR · +3 Esquiva · +1 Movimento adicional',
    bonus2: { attrBonus: { AGI: 1 }, unarmedOrDaggerDamage: 2 },
    bonus3: { attrBonus: { AGI: 2, FOR: 1 }, flee: 3, move: 1 },
  },

  // Família IV: Poder Arcano & Manipulação Elemental
  elemental_scholar: {
    id: 'elemental_scholar',
    name: 'O Erudito Elemental',
    family: 'Poder Arcano & Elemental',
    totalPieces: 3,
    biomes: ['snow_peaks'],
    pieces: [
      { slot: 'mainHand', itemId: 'ash_runic_staff' },
      { slot: 'armor', itemId: 'silver_thread_tunic' },
      { slot: 'amulet', itemId: 'amulet_clear_mind_set' },
    ],
    tier2Label: '+1 INT · +4 PM Máximos',
    tier3Label: '+2 INT (+3 total) · +3 Dano Mágico puro · +4 RD Mágica adicional',
    bonus2: { attrBonus: { INT: 1 }, maxPm: 4 },
    bonus3: { attrBonus: { INT: 2 }, magicDamage: 3, magicRd: 4 },
  },
  primordial_spark: {
    id: 'primordial_spark',
    name: 'A Centelha Primordial',
    family: 'Poder Arcano & Elemental',
    totalPieces: 3,
    biomes: ['volcanic_ridge'],
    pieces: [
      { slot: 'mainHand', itemId: 'vulcanized_crystal_wand' },
      { slot: 'armor', itemId: 'lesser_pyromancer_habit' },
      { slot: 'ring', itemId: 'ring_igneous_seal' },
    ],
    tier2Label: '+1 INT · +2 Dano Mágico de Fogo',
    tier3Label: '+2 INT (+3 total) · +6 PM Máx · +3 Dano Mágico geral · +1 DC Mágica',
    bonus2: { attrBonus: { INT: 1 }, fireMagicDamage: 2 },
    bonus3: { attrBonus: { INT: 2 }, maxPm: 6, magicDamage: 3, magicDc: 1 },
  },

  // Família V: Suporte & Preservação da Vida
  radiant_devotion: {
    id: 'radiant_devotion',
    name: 'A Devoção Radiante',
    family: 'Suporte & Preservação',
    totalPieces: 2,
    biomes: ['wind_forest'],
    pieces: [
      { slot: 'mainHand', itemId: 'sacred_battle_mace' },
      { slot: 'amulet', itemId: 'gilded_oak_rosary' },
    ],
    tier2Label: '+1 INT · +1 VIG · +4 PV Máx · +3 PV fixos em Curar',
    bonus2: { attrBonus: { INT: 1, VIG: 1 }, maxHp: 4, flatHealBonus: 3 },
  },
  blessed_shepherd: {
    id: 'blessed_shepherd',
    name: 'O Pastor Abençoado',
    family: 'Suporte & Preservação',
    totalPieces: 3,
    biomes: ['snow_peaks', 'wind_forest'],
    pieces: [
      { slot: 'mainHand', itemId: 'providence_crozier' },
      { slot: 'armor', itemId: 'pure_linen_vestment' },
      { slot: 'ring', itemId: 'ring_restorative_grace' },
    ],
    tier2Label: '+1 INT · +4 PM Máximos',
    tier3Label: '+2 INT (+3 total) · +2 VIG · +6 PV · +4 PM (+8 total) · +1 nos atributos da Bênção',
    bonus2: { attrBonus: { INT: 1 }, maxPm: 4 },
    bonus3: {
      attrBonus: { INT: 2, VIG: 2 },
      maxHp: 6,
      maxPm: 4,
      blessingStatBonus: 1,
    },
  },

  // Família VI: Cadência de Tiro & Pólvora
  frontier_duel: {
    id: 'frontier_duel',
    name: 'O Duelo de Fronteira',
    family: 'Cadência de Tiro & Pólvora',
    totalPieces: 2,
    biomes: ['volcanic_ridge'],
    pieces: [
      { slot: 'mainHand', itemId: 'reinforced_revolver_pistol' },
      { slot: 'amulet', itemId: 'treated_leather_bandolier' },
    ],
    tier2Label: '+1 DEX · +2 Dano Físico com armas de fogo · +1 Esquiva',
    bonus2: { attrBonus: { DEX: 1 }, firearmDamage: 2, flee: 1 },
  },
  trench_regiment: {
    id: 'trench_regiment',
    name: 'O Regimento de Trincheira',
    family: 'Cadência de Tiro & Pólvora',
    totalPieces: 3,
    biomes: ['volcanic_ridge', 'cavern_depths'],
    pieces: [
      { slot: 'mainHand', itemId: 'rifled_infantry_carbine' },
      { slot: 'armor', itemId: 'riveted_reinforced_jacket' },
      { slot: 'ring', itemId: 'ring_calibrated_trigger' },
    ],
    tier2Label: '+1 DEX · +1 RD Física',
    tier3Label: '+2 DEX (+3 total) · +3 Dano Físico · +2 Precisão (DC) · +4 PV Máx',
    bonus2: { attrBonus: { DEX: 1 }, physicalRd: 1 },
    bonus3: { attrBonus: { DEX: 2 }, physicalDamage: 3, dc: 2, maxHp: 4 },
  },
};

export const ALL_SET_ITEMS: Array<EquipmentSetPieceRef & { setId: EquipmentSetId }> =
  EQUIPMENT_SET_ORDER.flatMap((setId) =>
    EQUIPMENT_SETS[setId].pieces.map((p) => ({ ...p, setId })),
  );

export function getItemSetId(
  slot: EquipmentSlotKey,
  itemId: string,
): EquipmentSetId | undefined {
  if (slot === 'mainHand') return MAIN_HAND_WEAPONS[itemId as MainHandId]?.setId;
  if (slot === 'offHand') return OFF_HAND_ITEMS[itemId as OffHandId]?.setId;
  if (slot === 'armor') return ARMORS[itemId as ArmorId]?.setId;
  if (slot === 'ring') return RINGS[itemId as RingId]?.setId;
  if (slot === 'amulet') return AMULETS[itemId as AmuletId]?.setId;
  return undefined;
}

export function isSetItem(slot: EquipmentSlotKey, itemId: string): boolean {
  return Boolean(getItemSetId(slot, itemId));
}

export function getSetPieceDisplayName(slot: EquipmentSlotKey, itemId: string): string {
  if (slot === 'mainHand') return MAIN_HAND_WEAPONS[itemId as MainHandId]?.name ?? itemId;
  if (slot === 'offHand') return OFF_HAND_ITEMS[itemId as OffHandId]?.name ?? itemId;
  if (slot === 'armor') return ARMORS[itemId as ArmorId]?.name ?? itemId;
  if (slot === 'ring') return RINGS[itemId as RingId]?.name ?? itemId;
  if (slot === 'amulet') return AMULETS[itemId as AmuletId]?.name ?? itemId;
  return itemId;
}

export function getSetPiecesForBiome(
  biomeOrDistrict?: string,
): Array<EquipmentSetPieceRef & { setId: EquipmentSetId }> {
  if (!biomeOrDistrict) return ALL_SET_ITEMS;
  const districtMap: Record<string, DistrictId> = {
    cavern_depths: 'cavern_depths',
    cavern: 'cavern_depths',
    snow_peaks: 'snow_peaks',
    snow: 'snow_peaks',
    volcanic_ridge: 'volcanic_ridge',
    volcanic: 'volcanic_ridge',
    wind_forest: 'wind_forest',
    forest: 'wind_forest',
  };
  const dId = districtMap[biomeOrDistrict];
  if (!dId) return ALL_SET_ITEMS;
  const matching = ALL_SET_ITEMS.filter((p) =>
    EQUIPMENT_SETS[p.setId].biomes.includes(dId),
  );
  return matching.length > 0 ? matching : ALL_SET_ITEMS;
}

export interface ActiveEquipmentSetStatus {
  setId: EquipmentSetId;
  def: EquipmentSetDefinition;
  equippedCount: number;
  totalPieces: 2 | 3;
  active2pc: boolean;
  active3pc: boolean;
  equippedItemIds: string[];
}

export function computeActiveEquipmentSets(
  loadout: UnitLoadout,
): ActiveEquipmentSetStatus[] {
  const equippedPairs: Array<{ slot: EquipmentSlotKey; itemId: string }> = [
    { slot: 'mainHand', itemId: loadout.mainHand },
    { slot: 'offHand', itemId: loadout.offHand },
    { slot: 'armor', itemId: loadout.armor },
    { slot: 'ring', itemId: loadout.ring },
    { slot: 'amulet', itemId: loadout.amulet },
  ];

  // If 2-handed weapon is equipped, off-hand is inactive
  const mainDef = MAIN_HAND_WEAPONS[loadout.mainHand];
  const activePairs =
    mainDef?.hands === 2
      ? equippedPairs.filter((p) => p.slot !== 'offHand')
      : equippedPairs;

  const counts = new Map<EquipmentSetId, string[]>();
  for (const { slot, itemId } of activePairs) {
    if (!itemId || itemId === 'none' || itemId === 'unarmed_fists') continue;
    const setId = getItemSetId(slot, itemId);
    if (!setId) continue;
    const arr = counts.get(setId) ?? [];
    if (!arr.includes(itemId)) arr.push(itemId);
    counts.set(setId, arr);
  }

  const result: ActiveEquipmentSetStatus[] = [];
  for (const [setId, ids] of counts.entries()) {
    const def = EQUIPMENT_SETS[setId];
    const equippedCount = ids.length;
    result.push({
      setId,
      def,
      equippedCount,
      totalPieces: def.totalPieces,
      active2pc: equippedCount >= 2,
      active3pc: def.totalPieces === 3 && equippedCount >= 3,
      equippedItemIds: ids,
    });
  }
  return result.sort((a, b) => b.equippedCount - a.equippedCount);
}

export interface AggregatedSetBonuses {
  attrBonus: Record<AttributeKey, number>;
  maxHp: number;
  maxPm: number;
  physicalRd: number;
  magicRd: number;
  rangedRd: number;
  flee: number;
  dc: number;
  magicDc: number;
  move: number;
  range: number;
  physicalDamage: number;
  rangedDamage: number;
  unarmedOrDaggerDamage: number;
  firearmDamage: number;
  magicDamage: number;
  fireMagicDamage: number;
  ignorePhysicalRd: number;
  negateArmorMovePenalty: boolean;
  flatHealBonus: number;
  blessingStatBonus: number;
}

export function aggregateActiveSetBonuses(
  loadout: UnitLoadout,
): AggregatedSetBonuses {
  const agg: AggregatedSetBonuses = {
    attrBonus: { FOR: 0, DEX: 0, AGI: 0, INT: 0, VIG: 0, SOR: 0 },
    maxHp: 0,
    maxPm: 0,
    physicalRd: 0,
    magicRd: 0,
    rangedRd: 0,
    flee: 0,
    dc: 0,
    magicDc: 0,
    move: 0,
    range: 0,
    physicalDamage: 0,
    rangedDamage: 0,
    unarmedOrDaggerDamage: 0,
    firearmDamage: 0,
    magicDamage: 0,
    fireMagicDamage: 0,
    ignorePhysicalRd: 0,
    negateArmorMovePenalty: false,
    flatHealBonus: 0,
    blessingStatBonus: 0,
  };

  const applySpec = (spec?: EquipmentSetBonusSpec) => {
    if (!spec) return;
    if (spec.attrBonus) {
      for (const k of Object.keys(spec.attrBonus) as AttributeKey[]) {
        agg.attrBonus[k] += spec.attrBonus[k] ?? 0;
      }
    }
    agg.maxHp += spec.maxHp ?? 0;
    agg.maxPm += spec.maxPm ?? 0;
    agg.physicalRd += spec.physicalRd ?? 0;
    agg.magicRd += spec.magicRd ?? 0;
    agg.rangedRd += spec.rangedRd ?? 0;
    agg.flee += spec.flee ?? 0;
    agg.dc += spec.dc ?? 0;
    agg.magicDc += spec.magicDc ?? 0;
    agg.move += spec.move ?? 0;
    agg.range += spec.range ?? 0;
    agg.physicalDamage += spec.physicalDamage ?? 0;
    agg.rangedDamage += spec.rangedDamage ?? 0;
    agg.unarmedOrDaggerDamage += spec.unarmedOrDaggerDamage ?? 0;
    agg.firearmDamage += spec.firearmDamage ?? 0;
    agg.magicDamage += spec.magicDamage ?? 0;
    agg.fireMagicDamage += spec.fireMagicDamage ?? 0;
    agg.ignorePhysicalRd += spec.ignorePhysicalRd ?? 0;
    if (spec.negateArmorMovePenalty) agg.negateArmorMovePenalty = true;
    agg.flatHealBonus += spec.flatHealBonus ?? 0;
    agg.blessingStatBonus += spec.blessingStatBonus ?? 0;
  };

  const activeSets = computeActiveEquipmentSets(loadout);
  for (const s of activeSets) {
    if (s.active2pc) applySpec(s.def.bonus2);
    if (s.active3pc) applySpec(s.def.bonus3);
  }
  return agg;
}

// =====================================================================
// Rarity Metadata & Visual Helpers (Normal = Branco, Raro = Azul, Épico = Roxo)
// =====================================================================

export const RARITY_LABELS: Record<ItemRarity, string> = {
  normal: 'Normal',
  rare: 'Raro',
  epic: 'Épico',
};

export const RARITY_TEXT_CLASSES: Record<ItemRarity, string> = {
  normal: 'text-[#f4efe6]',
  rare: 'text-sky-400',
  epic: 'text-purple-400',
};

export const RARITY_BORDER_CLASSES: Record<ItemRarity, string> = {
  normal: 'border-[#4a3723]',
  rare: 'border-sky-500/60',
  epic: 'border-purple-500/70',
};

export function getRarePassiveLabel(passive?: string): string {
  if (passive === 'flee_1') return '+1 Esquiva';
  if (passive === 'dc_1') return '+1 Precisão (DC)';
  if (passive === 'hp_6') return '+6 PV Máx';
  return '';
}

export function getEpicTriggerLabel(trigger?: string): string {
  if (trigger === 'bleed_20') return '20% Sangramento ao acertar';
  if (trigger === 'burn_20') return '20% Combustão ao acertar';
  if (trigger === 'pm_discount_1') return '-1 PM em habilidades (mín 1)';
  if (trigger === 'range_1') return '+1 casela de alcance';
  if (trigger === 'move_1') return '+1 casela de movimento';
  return '';
}

// =====================================================================
// Strict Profession Weapon Restrictions
// =====================================================================

export function canProfessionUseMainHand(
  profession: ProfessionId,
  mainHandId: MainHandId,
): boolean {
  const safeProf = resolveProfessionId(profession);
  const prof = PROFESSION_DEFINITIONS[safeProf];
  const item = MAIN_HAND_WEAPONS[mainHandId];
  if (!item) return false;
  return prof.allowedMainWeaponCategories.includes(item.weaponCategory);
}

export function canProfessionUseOffHand(
  profession: ProfessionId,
  mainHandId: MainHandId,
  offHandId: OffHandId,
): boolean {
  if (offHandId === 'none') return true;
  const prof = PROFESSION_DEFINITIONS[resolveProfessionId(profession)];
  const main = MAIN_HAND_WEAPONS[mainHandId];
  const off = OFF_HAND_ITEMS[offHandId];
  if (!main || !off) return false;
  if (main.hands === 2 || prof.id === 'taekwon') return false;
  return prof.allowedOffHandCategories.includes(off.offHandCategory);
}

export function getAllowedMainHandsForProfession(
  profession: ProfessionId,
  pool: MainHandId[] = MAIN_HAND_ORDER,
): MainHandId[] {
  const safeProf = resolveProfessionId(profession);
  const allowed = pool.filter((id) => canProfessionUseMainHand(safeProf, id));
  if (allowed.length > 0) return allowed;
  return MAIN_HAND_ORDER.filter((id) => canProfessionUseMainHand(safeProf, id));
}

export function getAllowedOffHandsForProfession(
  profession: ProfessionId,
  mainHandId: MainHandId,
  pool: OffHandId[] = OFF_HAND_ORDER,
): OffHandId[] {
  const safeProf = resolveProfessionId(profession);
  const main = MAIN_HAND_WEAPONS[mainHandId];
  if (!main || main.hands === 2 || safeProf === 'taekwon') return ['none'];
  const allowed = pool.filter((id) => canProfessionUseOffHand(safeProf, mainHandId, id));
  return allowed.includes('none') ? allowed : ['none', ...allowed];
}

export function getCoherentArmorIds(profession: ProfessionId): ArmorId[] {
  const safeProf = resolveProfessionId(profession);
  if (safeProf === 'swordsman' || safeProf === 'merchant') {
    return [
      'iron_plate_armor',
      'iron_thorns_armor',
      'bastion_anti_projectile',
      'riveted_chainmail',
      'thermal_brigandine',
      'runic_vitality_jerkin',
    ];
  }
  if (
    safeProf === 'archer' ||
    safeProf === 'gunslinger' ||
    safeProf === 'thief' ||
    safeProf === 'taekwon'
  ) {
    return [
      'reptile_leather_garb',
      'howling_wind_cloak',
      'barbed_thief_jacket',
      'runic_vitality_jerkin',
      'thermal_brigandine',
    ];
  }
  if (safeProf === 'mage' || safeProf === 'acolyte') {
    return [
      'ethereal_weaver_tunic',
      'sacred_channeler_habit',
      'riveted_chainmail',
      'runic_vitality_jerkin',
    ];
  }
  return ['riveted_chainmail', 'reptile_leather_garb', 'runic_vitality_jerkin'];
}

export function getCoherentMainHandPoolForProfession(
  profession: ProfessionId,
  allowedPool?: MainHandId[],
): MainHandId[] {
  const safeProf = resolveProfessionId(profession);
  if (safeProf === 'taekwon') return ['unarmed_fists'];

  const preferredByClass: Record<ProfessionId, MainHandId[]> = {
    archer: ['sylvan_longbow', 'heavy_hook_crossbow', 'ashen_fire_bow'],
    swordsman: [
      'gladius_militar',
      'trench_broadsword',
      'piercing_rapier',
      'heavy_steel_greatsword',
      'wide_claymore',
      'executioner_sabre',
      'volcanic_blade',
      'eternal_frost_sword',
      'barbed_zweihander',
      'seismic_greatsword',
      'heavy_war_hammer',
      'crescent_battle_axe_1h',
    ],
    thief: [
      'pungent_stiletto',
      'crypt_poison_dagger',
      'dueling_main_gauche',
      'wind_paralyzing_dagger',
      'sylvan_longbow',
      'heavy_hook_crossbow',
    ],
    gunslinger: ['double_flintlock_pistol', 'armor_piercing_rifle'],
    mage: ['arcane_staff', 'elemental_wand', 'storm_staff', 'pungent_stiletto'],
    merchant: [
      'crescent_battle_axe_1h',
      'lead_mace',
      'crescent_battle_axe_2h',
      'gladius_militar',
      'trench_broadsword',
      'radiant_liturgical_mace',
    ],
    acolyte: [
      'sacred_staff',
      'sacred_relic',
      'lead_mace',
      'radiant_liturgical_mace',
      'profane_symbol',
      'arcane_staff',
    ],
    taekwon: ['unarmed_fists'],
  };

  const baseList = preferredByClass[safeProf].filter((id) =>
    canProfessionUseMainHand(safeProf, id),
  );
  if (!allowedPool) return baseList;
  const filtered = baseList.filter((id) => allowedPool.includes(id));
  return filtered.length > 0 ? filtered : baseList;
}

export function getCoherentOffHandPoolForProfession(
  profession: ProfessionId,
  mainHandId: MainHandId,
  allowedOffPool?: OffHandId[],
): OffHandId[] {
  const safeProf = resolveProfessionId(profession);
  const main = MAIN_HAND_WEAPONS[mainHandId];
  if (!main || main.hands === 2 || safeProf === 'taekwon') {
    return ['none'];
  }
  const preferredByClass: Record<ProfessionId, OffHandId[]> = {
    archer: ['none', 'buckler', 'parrying_dagger'],
    swordsman: [
      'buckler',
      'tower_shield',
      'silver_mirror_shield',
      'offhand_sword',
      'offhand_axe',
      'none',
    ],
    thief: ['parrying_dagger', 'none'],
    gunslinger: ['offhand_pistol', 'none', 'buckler', 'parrying_dagger'],
    mage: ['mystic_tome', 'offhand_wand', 'buckler', 'silver_mirror_shield', 'none'],
    merchant: ['buckler', 'tower_shield', 'silver_mirror_shield', 'none'],
    acolyte: ['buckler', 'silver_mirror_shield', 'mystic_tome', 'profane_censer', 'none'],
    taekwon: ['none'],
  };
  const baseList = preferredByClass[safeProf].filter((id) =>
    canProfessionUseOffHand(safeProf, mainHandId, id),
  );
  if (!allowedOffPool) return baseList;
  const filtered = baseList.filter((id) => allowedOffPool.includes(id));
  return filtered.length > 0 ? filtered : ['none'];
}

export function getCoherentRingIds(profession: ProfessionId): RingId[] {
  const safeProf = resolveProfessionId(profession);
  if (safeProf === 'swordsman' || safeProf === 'merchant') {
    return ['ring_merchant_seal', 'ring_centurion_iron', 'ring_night_stealth'];
  }
  if (safeProf === 'archer' || safeProf === 'gunslinger') {
    return ['ring_sharpshooter', 'ring_night_stealth', 'ring_centurion_iron'];
  }
  if (safeProf === 'thief' || safeProf === 'taekwon') {
    return ['ring_night_stealth', 'ring_sharpshooter', 'ring_centurion_iron'];
  }
  return ['ring_centurion_iron', 'ring_night_stealth', 'ring_merchant_seal'];
}

export function getCoherentAmuletIds(profession: ProfessionId): AmuletId[] {
  const safeProf = resolveProfessionId(profession);
  if (safeProf === 'swordsman' || safeProf === 'merchant' || safeProf === 'taekwon') {
    return ['amulet_rustic_vigor', 'amulet_blessed_rosary', 'amulet_hawk_eye'];
  }
  if (safeProf === 'archer' || safeProf === 'gunslinger' || safeProf === 'thief') {
    return ['amulet_hawk_eye', 'amulet_rustic_vigor', 'amulet_blessed_rosary'];
  }
  return ['amulet_clear_mind', 'amulet_blessed_rosary', 'amulet_rustic_vigor'];
}

export function getApprenticeMainHandPoolForProfession(
  profession: ProfessionId,
): MainHandId[] {
  const safeProf = resolveProfessionId(profession);
  if (safeProf === 'taekwon') return ['unarmed_fists'];

  const byProfession: Record<ProfessionId, MainHandId[]> = {
    swordsman: [
      'apprentice_sword_1h',
      'apprentice_greatsword_2h',
      'apprentice_axe_1h',
      'apprentice_axe_2h',
      'apprentice_mace_1h',
      'apprentice_dagger',
    ],
    archer: ['apprentice_bow', 'apprentice_crossbow'],
    thief: ['apprentice_dagger'],
    gunslinger: ['apprentice_pistol', 'apprentice_rifle'],
    mage: ['apprentice_staff', 'apprentice_wand', 'apprentice_dagger'],
    merchant: [
      'apprentice_axe_1h',
      'apprentice_axe_2h',
      'apprentice_mace_1h',
      'apprentice_sword_1h',
    ],
    acolyte: ['apprentice_staff', 'apprentice_mace_1h', 'apprentice_holy_symbol'],
    taekwon: ['unarmed_fists'],
  };

  const allowed = byProfession[safeProf].filter((id) =>
    canProfessionUseMainHand(safeProf, id),
  );
  return allowed.length > 0 ? allowed : ['apprentice_sword_1h'];
}

export function getApprenticeArmorPoolForProfession(
  profession: ProfessionId,
): ArmorId[] {
  const safeProf = resolveProfessionId(profession);
  if (safeProf === 'swordsman' || safeProf === 'merchant') {
    return ['apprentice_heavy_armor', 'apprentice_medium_armor'];
  }
  if (safeProf === 'mage') {
    return ['apprentice_tunic'];
  }
  if (safeProf === 'acolyte') {
    return ['apprentice_tunic', 'apprentice_medium_armor'];
  }
  return ['apprentice_jerkin'];
}

export function getApprenticeOffHandPoolForProfession(
  profession: ProfessionId,
  mainHandId: MainHandId,
): OffHandId[] {
  const safeProf = resolveProfessionId(profession);
  const main = MAIN_HAND_WEAPONS[mainHandId];
  if (!main || main.hands === 2 || safeProf === 'taekwon') return ['none'];
  // Crossbow stays free-handed by default so it doesn't force reload on turn 1
  if (main.weaponCategory === 'crossbow_1h') return ['none'];

  const byProfession: Record<ProfessionId, OffHandId[]> = {
    swordsman: ['apprentice_shield', 'none'],
    archer: ['none'],
    thief: ['apprentice_offhand_dagger'],
    gunslinger: ['apprentice_offhand_pistol', 'none'],
    mage: ['apprentice_tome', 'none'],
    merchant: ['apprentice_shield', 'none'],
    acolyte: ['apprentice_shield', 'apprentice_tome', 'none'],
    taekwon: ['none'],
  };

  const allowed = byProfession[safeProf].filter((id) =>
    canProfessionUseOffHand(safeProf, mainHandId, id),
  );
  return allowed.length > 0 ? allowed : ['none'];
}

/**
 * Rolls a super-basic "de Aprendiz" starter loadout coherent with the profession:
 * - Weapon randomly rolled from the class's allowed Apprentice weapon pool
 * - Matching basic Apprentice armor & optional Apprentice off-hand for 1H weapons
 * - Always starts with NO ring and NO amulet
 */
export function generateApprenticeLoadout(
  profession: ProfessionId,
  rng: () => number = Math.random,
  randomized = true,
): UnitLoadout {
  const safeProf = resolveProfessionId(profession);
  const pick = <T,>(arr: T[]): T =>
    randomized ? arr[Math.floor(rng() * arr.length)] : arr[0];

  const mainPool = getApprenticeMainHandPoolForProfession(safeProf);
  const mainHand = pick(mainPool);

  let offHand: OffHandId = 'none';
  if (MAIN_HAND_WEAPONS[mainHand].hands === 1 && safeProf !== 'taekwon') {
    const offPool = getApprenticeOffHandPoolForProfession(safeProf, mainHand);
    const nonEmpty = offPool.filter((id) => id !== 'none');
    if (safeProf === 'thief' && nonEmpty.length > 0) {
      offHand = 'apprentice_offhand_dagger';
    } else if (nonEmpty.length > 0 && (!randomized || rng() < 0.6)) {
      offHand = pick(nonEmpty);
    }
  }

  const armorPool = getApprenticeArmorPoolForProfession(safeProf);
  const armor = pick(armorPool);

  return sanitizeLoadoutForCombatant(
    {
      armor,
      mainHand,
      offHand,
      ring: 'none',
      amulet: 'none',
    },
    safeProf,
  );
}

export function generateCoherentLoadout(
  profession: ProfessionId,
  randomized = false,
  allowedMainHands?: MainHandId[],
  allowedOffHands?: OffHandId[],
  noAccessories = true,
): UnitLoadout {
  const safeProf = resolveProfessionId(profession);
  if (!allowedMainHands && !allowedOffHands) {
    const base = generateApprenticeLoadout(safeProf, Math.random, randomized);
    return noAccessories ? { ...base, ring: 'none', amulet: 'none' } : base;
  }

  const pick = <T,>(arr: T[]): T =>
    randomized ? arr[Math.floor(Math.random() * arr.length)] : arr[0];

  const armors = getApprenticeArmorPoolForProfession(safeProf);
  const armor = pick(armors);
  const mainPool = getCoherentMainHandPoolForProfession(safeProf, allowedMainHands);
  const mainHand = pick(mainPool);

  let offHand: OffHandId = 'none';
  if (MAIN_HAND_WEAPONS[mainHand].hands === 1 && safeProf !== 'taekwon') {
    const offPool = getCoherentOffHandPoolForProfession(safeProf, mainHand, allowedOffHands);
    offHand = randomized ? pick(offPool) : offPool[0] ?? 'none';
  }

  return { armor, mainHand, offHand, ring: 'none', amulet: 'none' };
}

export function sanitizeLoadoutForCombatant(
  loadout: UnitLoadout,
  profession?: ProfessionId,
): UnitLoadout {
  const safeArmor: ArmorId = migrateArmorId(loadout.armor);
  let safeMain: MainHandId = migrateMainHandId(loadout.mainHand);

  if (profession) {
    const safeProf = resolveProfessionId(profession);
    if (!canProfessionUseMainHand(safeProf, safeMain)) {
      const fallback = getCoherentMainHandPoolForProfession(safeProf);
      safeMain = fallback[0] ?? 'gladius_militar';
    }
  }

  const main = MAIN_HAND_WEAPONS[safeMain];
  const migratedOff = migrateOffHandId(loadout.offHand);
  let safeOff: OffHandId =
    main.hands === 2 || !OFF_HAND_ITEMS[migratedOff] ? 'none' : migratedOff;

  if (profession && !canProfessionUseOffHand(resolveProfessionId(profession), safeMain, safeOff)) {
    safeOff = 'none';
  }

  const safeHelmet: HelmetId = migrateHelmetId(loadout.helmet);
  const safeRing: RingId = migrateRingId(loadout.ring);
  const safeAmulet: AmuletId = migrateAmuletId(loadout.amulet);
  const resolvedImbue = main.cannotImbue ? undefined : loadout.imbuedElement;

  return {
    ...loadout,
    armor: safeArmor,
    helmet: safeHelmet,
    helmetUid: safeHelmet === 'none' ? undefined : loadout.helmetUid,
    helmetRefine: safeHelmet === 'none' ? 0 : loadout.helmetRefine,
    mainHand: safeMain,
    mainHandUid: safeMain === 'unarmed_fists' ? undefined : loadout.mainHandUid,
    mainHandRefine: safeMain === 'unarmed_fists' ? 0 : loadout.mainHandRefine,
    imbuedElement: resolvedImbue,
    offHand: safeOff,
    offHandUid: safeOff === 'none' ? undefined : loadout.offHandUid,
    offHandRefine: safeOff === 'none' ? 0 : loadout.offHandRefine,
    ring: safeRing,
    ringUid: safeRing === 'none' ? undefined : loadout.ringUid,
    ringRefine: safeRing === 'none' ? 0 : loadout.ringRefine,
    amulet: safeAmulet,
    amuletUid: safeAmulet === 'none' ? undefined : loadout.amuletUid,
    amuletRefine: safeAmulet === 'none' ? 0 : loadout.amuletRefine,
  };
}

export function inferElementForDraft(armorElement?: ElementType): ElementType {
  return armorElement ?? 'Neutro';
}

export { PROFESSION_ORDER };

export function pickRandomProfession(): ProfessionId {
  return PROFESSION_ORDER[Math.floor(Math.random() * PROFESSION_ORDER.length)] ?? 'swordsman';
}

export function pickCoherentRandomRace(): RaceId {
  return 'human';
}

export function createDefaultUnitDraft(
  team: 'blue' | 'red',
  classId: UnitClassId,
  label: string,
  randomized = false,
  options?: {
    profession?: ProfessionId;
    race?: RaceId;
    noAccessories?: boolean;
    level?: number;
    allowedMainHands?: MainHandId[];
    allowedOffHands?: OffHandId[];
  },
): UnitCustomizationDraft {
  if (classId !== 'combatant') {
    const defaultSubs: Record<
      MonsterFamilyId,
      NonNullable<UnitCustomizationDraft['monsterSubclass']>[]
    > = {
      campos_prontera: ['poring', 'fabre', 'pupa', 'lunatico', 'chonchon', 'rocker'],
      esgotos_catacumbas: [
        'ovo_besouro_ladrao',
        'besouro_ladrao',
        'besouro_ladrao_femea',
        'familiar',
        'esqueleto_bestiario',
      ],
      floresta_pantano: ['salgueiro', 'sapo_rodda', 'zangao'],
      deserto_savana: ['drops', 'picky', 'condor', 'filhote_lobo_deserto'],
      adicionados: [
        'filhote_orc',
        'anaconda',
        'zerom',
        'drainliar',
        'eggyra',
        'goblin_maca',
        'goblin_machado',
        'goblin_adaga',
        'argos',
        'giro_goblin',
        'golem_bestiario',
        'lobo_bestiario',
        'pe_grande',
        'metaling',
        'orc_esqueleto',
        'esqueleto_soldado',
        'poeira',
        'metaller',
        'sapo_thara',
        'caramelo',
        'goblin_martelo',
        'stapo',
        'escorpiao',
        'orc_guerreiro',
        'orc_zumbi',
        'hode',
        'louva_a_deus',
        'magnolia',
        'selvagem',
        'lobo_deserto',
        'goblin_arqueiro',
        'frilldora',
        'munak',
        'arenoso',
        'bongun',
        'carnical',
        'dokebi',
        'encouracado',
        'esqueleto_arqueiro',
        'goblin_vapor',
        'horong',
        'marduk',
        'matyr',
        'mumia',
        'requiem',
        'senhora_orc',
        'sohee',
        'talo_de_verme',
        'verit',
        'zenorc',
        'nove_caldas',
        'gato_nove_caudas',
        'flor_do_luar',
        'eddga',
        'angeling',
        'deviling',
        'sasquatch',
        'besouro_ladrao_dourado',
      ],
      goblin: [
        'goblin_salteador',
        'goblin_furtivo',
        'goblin_piromaniaco',
        'goblin_mineiro',
        'goblin_emboscador',
      ],
      orc_monster: ['orc_devastador', 'orc_berserker', 'orc_guardiao', 'orc_magma'],
      skeleton: [
        'skeleton_combatente',
        'skeleton_guardiao',
        'skeleton_arqueiro',
        'skeleton_necromante',
      ],
      golem: [
        'golem_basalto',
        'golem_granito',
        'golem_magma',
        'golem_vulcanico',
        'golem_gelo',
        'golem_madeira',
      ],
      harpy_specter: [
        'harpia_cacadora',
        'harpia_voraz',
        'harpia_vento_gelido',
        'espectro_sombrio',
      ],
      slime: ['slime_cauterizante', 'slime_caustico', 'slime_criogenico'],
      serpent: ['vibora_rochas'],
      wolf: ['lobo_nevasca', 'lobo_cacador'],
      salamander: ['salamandra_fogo'],
      nomad: ['nomade_geada'],
    };
    const pool = defaultSubs[classId] ?? ['goblin_salteador'];
    const sub = randomized
      ? pool[Math.floor(Math.random() * pool.length)]
      : pool[0];
    return {
      draftId: `${team}_${classId}_${Math.random().toString(36).slice(2, 7)}`,
      team,
      unitClass: classId,
      isMonster: true,
      monsterSubclass: sub,
      profession: 'swordsman',
      label,
      race: 'human',
      humanBonusAttrs: ['FOR', 'VIG'],
      level: 1,
      xp: 0,
      skillPoints: 0,
      skills: {},
      element: 'Neutro',
      loadout: {
        armor: 'ethereal_weaver_tunic',
        mainHand: 'gladius_militar',
        offHand: 'none',
        ring: 'none',
        amulet: 'none',
      },
    };
  }

  const profession: ProfessionId = options?.profession
    ? resolveProfessionId(options.profession)
    : randomized
      ? pickRandomProfession()
      : 'swordsman';
  const race: RaceId = 'human';
  const loadout = sanitizeLoadoutForCombatant(
    generateCoherentLoadout(
      profession,
      randomized,
      options?.allowedMainHands,
      options?.allowedOffHands,
      options?.noAccessories ?? true,
    ),
    profession,
  );
  const element = inferElementForDraft(loadout.armorElement);
  const startLevel = Math.max(1, options?.level ?? 1);

  return {
    draftId: `${team}_${profession}_${Math.random().toString(36).slice(2, 7)}`,
    team,
    unitClass: 'combatant',
    isMonster: false,
    profession,
    gender: 'male',
    headSpriteId: pickRandomHeroHeadId('male'),
    label,
    race,
    humanBonusAttrs: getDefaultHumanAttrsForProfession(profession),
    level: startLevel,
    xp: 0,
    skillPoints: startLevel,
    skills: {},
    element,
    loadout,
  };
}
