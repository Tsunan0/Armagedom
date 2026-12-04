import {
  AmuletId,
  AptitudeId,
  ArmorId,
  ElementType,
  MainHandId,
  MonsterFamilyId,
  OffHandId,
  ProficiencyCategoryId,
  RaceId,
  RingId,
  UnitClassId,
  UnitCustomizationDraft,
  UnitLoadout,
} from './types';
import {
  APTITUDE_ORDER,
  createStarterProficiencies,
} from './proficiencies';
import {
  getDefaultHumanAttrsForAptitude,
  getDefaultRaceForAptitude,
  RACE_ORDER,
} from './races';

export interface ArmorItem {
  id: ArmorId;
  name: string;
  category: string;
  physicalRd: number;
  magicRd: number;
  fleeMod: number;
  maxPmBonus: number;
  speedMod: number;
  isHeavy: boolean;
  effectText: string;
  recommendedAptitudes: AptitudeId[];
}

export interface MainHandItem {
  id: MainHandId;
  name: string;
  damageTypeLabel: string;
  proficiencyCategory: ProficiencyCategoryId;
  rarity: 'starter' | 'rare';
  hands: 1 | 2;
  isMagic: boolean;
  damage: number;
  dcBonus: number;
  range: number;
  fleeMod: number; // 2H weapons carry -1 FLEE per spec
  magicDamageBonus: number;
  maxPmBonus: number;
  effectText: string;
  recommendedAptitudes: AptitudeId[];
}

export interface OffHandItem {
  id: OffHandId;
  name: string;
  category: string;
  rarity: 'starter' | 'rare';
  isShield?: boolean;
  isWeapon?: boolean;
  grantsProficiency?: ProficiencyCategoryId;
  physicalRd: number;
  fleeMod: number;
  fleeVsMeleeBonus: number;
  meleeDamageBonus: number;
  dcBonus: number;
  magicDamageBonus: number;
  maxPmBonus: number;
  effectText: string;
  recommendedAptitudes: AptitudeId[];
}

export interface RingItem {
  id: RingId;
  name: string;
  maxHpBonus: number;
  maxPmBonus: number;
  fleeBonus: number;
  dcBonus: number;
  meleeDamageBonus: number;
  effectText: string;
  recommendedAptitudes: AptitudeId[];
}

export interface AmuletItem {
  id: AmuletId;
  name: string;
  magicRdBonus: number;
  initBonus: number;
  statusPenaltyReduction: number;
  elementalAffinity?: ElementType;
  elementalDamageBonus: number;
  elementalResistPct: number;
  effectText: string;
  recommendedAptitudes: AptitudeId[];
}

export const ARMORS: Record<ArmorId, ArmorItem> = {
  tunic_apprentice: {
    id: 'tunic_apprentice',
    name: 'Túnica do Aprendiz',
    category: 'Tecido',
    physicalRd: 0,
    magicRd: 4,
    fleeMod: 0,
    maxPmBonus: 2,
    speedMod: 0,
    isHeavy: false,
    effectText: 'RD Mág +4 · +2 PM Máx',
    recommendedAptitudes: ['sorcerer', 'priest'],
  },
  scout_garb: {
    id: 'scout_garb',
    name: 'Traje do Batedor',
    category: 'Couro Leve',
    physicalRd: 2,
    magicRd: 2,
    fleeMod: 2,
    maxPmBonus: 0,
    speedMod: 0,
    isHeavy: false,
    effectText: 'RD Fís +2 · RD Mág +2 · +2 ESQ',
    recommendedAptitudes: ['scout', 'priest', 'sorcerer', 'balanced'],
  },
  studded_leather: {
    id: 'studded_leather',
    name: 'Gibão de Couro Batido',
    category: 'Couro Médio',
    physicalRd: 6,
    magicRd: 0,
    fleeMod: 0,
    maxPmBonus: 0,
    speedMod: 0,
    isHeavy: false,
    effectText: 'RD Fís +6 sem penalidades',
    recommendedAptitudes: ['vanguard', 'scout', 'balanced'],
  },
  chainmail: {
    id: 'chainmail',
    name: 'Cota de Malha',
    category: 'Média / Pesada',
    physicalRd: 10,
    magicRd: 0,
    fleeMod: -2,
    maxPmBonus: 0,
    speedMod: 0,
    isHeavy: true,
    effectText: 'RD Fís +10 · -2 ESQ',
    recommendedAptitudes: ['vanguard', 'balanced'],
  },
  bronze_plate: {
    id: 'bronze_plate',
    name: 'Placas de Bronze',
    category: 'Pesada',
    physicalRd: 14,
    magicRd: 0,
    fleeMod: -4,
    maxPmBonus: 0,
    speedMod: -1,
    isHeavy: true,
    effectText: 'RD Fís +14 · -4 ESQ · -1 Casela/PA',
    recommendedAptitudes: ['vanguard'],
  },
};

export const MAIN_HAND_WEAPONS: Record<MainHandId, MainHandItem> = {
  // 1. Lâminas Leves & Adagas (1H)
  steel_dagger: {
    id: 'steel_dagger',
    name: 'Adaga de Aço',
    damageTypeLabel: 'Cortante 1M',
    proficiencyCategory: 'light_blades',
    rarity: 'starter',
    hands: 1,
    isMagic: false,
    damage: 10,
    dcBonus: 2,
    range: 1,
    fleeMod: 1,
    magicDamageBonus: 0,
    maxPmBonus: 0,
    effectText: '1M · Adagas · Dano 10 · +2 DC · +1 ESQ',
    recommendedAptitudes: ['scout', 'balanced'],
  },
  venom_stiletto: {
    id: 'venom_stiletto',
    name: 'Estilete Peçonhento',
    damageTypeLabel: 'Perfurante Raro 1M',
    proficiencyCategory: 'light_blades',
    rarity: 'rare',
    hands: 1,
    isMagic: false,
    damage: 14,
    dcBonus: 3,
    range: 1,
    fleeMod: 1,
    magicDamageBonus: 0,
    maxPmBonus: 0,
    effectText: '1M Raro · Adagas · Dano 14 · +3 DC · +1 ESQ',
    recommendedAptitudes: ['scout', 'balanced'],
  },

  // 2. Lâminas Médias / Espadas (1H / Bastarda)
  short_sword: {
    id: 'short_sword',
    name: 'Espada Curta',
    damageTypeLabel: 'Cortante 1M',
    proficiencyCategory: 'medium_blades',
    rarity: 'starter',
    hands: 1,
    isMagic: false,
    damage: 12,
    dcBonus: 1,
    range: 1,
    fleeMod: 0,
    magicDamageBonus: 0,
    maxPmBonus: 0,
    effectText: '1M · Espadas · Dano 12 · +1 DC',
    recommendedAptitudes: ['vanguard', 'scout', 'balanced'],
  },
  bastard_sword: {
    id: 'bastard_sword',
    name: 'Espada Bastarda',
    damageTypeLabel: 'Versátil Rara 1M',
    proficiencyCategory: 'medium_blades',
    rarity: 'rare',
    hands: 1,
    isMagic: false,
    damage: 18,
    dcBonus: 1,
    range: 1,
    fleeMod: 0,
    magicDamageBonus: 0,
    maxPmBonus: 0,
    effectText: '1M Raro · Espadas · Dano 18 · +1 DC',
    recommendedAptitudes: ['vanguard', 'balanced'],
  },

  // 3. Lâminas Pesadas & Montantes (2H -> -1 FLEE)
  steel_greatsword: {
    id: 'steel_greatsword',
    name: 'Montante de Aço',
    damageTypeLabel: 'Pesado 2M',
    proficiencyCategory: 'heavy_blades',
    rarity: 'starter',
    hands: 2,
    isMagic: false,
    damage: 24,
    dcBonus: 0,
    range: 1,
    fleeMod: -1,
    magicDamageBonus: 0,
    maxPmBonus: 0,
    effectText: '2M · Montantes · Dano 24 · -1 ESQ',
    recommendedAptitudes: ['vanguard', 'balanced'],
  },
  executioner_blade: {
    id: 'executioner_blade',
    name: 'Lâmina do Carrasco',
    damageTypeLabel: 'Colossal Rara 2M',
    proficiencyCategory: 'heavy_blades',
    rarity: 'rare',
    hands: 2,
    isMagic: false,
    damage: 30,
    dcBonus: 1,
    range: 1,
    fleeMod: -1,
    magicDamageBonus: 0,
    maxPmBonus: 0,
    effectText: '2M Raro · Montantes · Dano 30 · +1 DC · -1 ESQ',
    recommendedAptitudes: ['vanguard', 'balanced'],
  },

  // 4. Hastes & Contusão (1H / 2H)
  war_axe: {
    id: 'war_axe',
    name: 'Machado de Guerra',
    damageTypeLabel: 'Contundente 1M',
    proficiencyCategory: 'polearms_blunt',
    rarity: 'starter',
    hands: 1,
    isMagic: false,
    damage: 14,
    dcBonus: 0,
    range: 1,
    fleeMod: 0,
    magicDamageBonus: 0,
    maxPmBonus: 0,
    effectText: '1M · Contusão · Dano 14 · +0 DC',
    recommendedAptitudes: ['vanguard', 'balanced'],
  },
  morningstar: {
    id: 'morningstar',
    name: 'Maça Estrela',
    damageTypeLabel: 'Impacto Raro 1M',
    proficiencyCategory: 'polearms_blunt',
    rarity: 'rare',
    hands: 1,
    isMagic: false,
    damage: 18,
    dcBonus: 1,
    range: 1,
    fleeMod: 0,
    magicDamageBonus: 0,
    maxPmBonus: 0,
    effectText: '1M Raro · Contusão · Dano 18 · +1 DC',
    recommendedAptitudes: ['vanguard', 'priest', 'balanced'],
  },
  war_hammer: {
    id: 'war_hammer',
    name: 'Martelo de Guerra 2M',
    damageTypeLabel: 'Esmagador Raro 2M',
    proficiencyCategory: 'polearms_blunt',
    rarity: 'rare',
    hands: 2,
    isMagic: false,
    damage: 28,
    dcBonus: 0,
    range: 1,
    fleeMod: -1,
    magicDamageBonus: 0,
    maxPmBonus: 0,
    effectText: '2M Raro · Contusão · Dano 28 · -1 ESQ',
    recommendedAptitudes: ['vanguard'],
  },

  // 5. Disparáveis à Distância (2H / 1H)
  recurve_bow: {
    id: 'recurve_bow',
    name: 'Arco Recurvo',
    damageTypeLabel: 'Perfurante 2M',
    proficiencyCategory: 'ranged_weapons',
    rarity: 'starter',
    hands: 2,
    isMagic: false,
    damage: 16,
    dcBonus: 2,
    range: 6,
    fleeMod: -1,
    magicDamageBonus: 0,
    maxPmBonus: 0,
    effectText: '2M · Disparáveis · Dano 16 · +2 DC · Alc 6 · -1 ESQ',
    recommendedAptitudes: ['scout', 'balanced'],
  },
  heavy_crossbow: {
    id: 'heavy_crossbow',
    name: 'Besta Pesada',
    damageTypeLabel: 'Virote Raro 2M',
    proficiencyCategory: 'ranged_weapons',
    rarity: 'rare',
    hands: 2,
    isMagic: false,
    damage: 22,
    dcBonus: 3,
    range: 6,
    fleeMod: -1,
    magicDamageBonus: 0,
    maxPmBonus: 0,
    effectText: '2M Raro · Disparáveis · Dano 22 · +3 DC · Alc 6 · -1 ESQ',
    recommendedAptitudes: ['scout', 'vanguard', 'balanced'],
  },
  flintlock_pistol: {
    id: 'flintlock_pistol',
    name: 'Pistola de Pederneira',
    damageTypeLabel: 'Disparo Curto 1M',
    proficiencyCategory: 'ranged_weapons',
    rarity: 'starter',
    hands: 1,
    isMagic: false,
    damage: 12,
    dcBonus: 2,
    range: 4,
    fleeMod: 0,
    magicDamageBonus: 0,
    maxPmBonus: 0,
    effectText: '1M · Disparáveis · Dano 12 · +2 DC · Alc 4',
    recommendedAptitudes: ['scout', 'balanced'],
  },

  // 6. Arcanismo Elemental (Feiticeiro: Varinha 1H / Cajado 2H)
  elemental_wand: {
    id: 'elemental_wand',
    name: 'Varinha Elemental',
    damageTypeLabel: 'Catalisador 1M',
    proficiencyCategory: 'elemental_arcana',
    rarity: 'starter',
    hands: 1,
    isMagic: true,
    damage: 6,
    dcBonus: 1,
    range: 1,
    fleeMod: 0,
    magicDamageBonus: 6,
    maxPmBonus: 2,
    effectText: '1M · Arcanismo · +6 Dano Mág · +2 PM · +1 DC',
    recommendedAptitudes: ['sorcerer', 'balanced'],
  },
  arcane_staff: {
    id: 'arcane_staff',
    name: 'Cajado Arcano',
    damageTypeLabel: 'Catalisador 2M',
    proficiencyCategory: 'elemental_arcana',
    rarity: 'starter',
    hands: 2,
    isMagic: true,
    damage: 8,
    dcBonus: 1,
    range: 1,
    fleeMod: -1,
    magicDamageBonus: 8,
    maxPmBonus: 4,
    effectText: '2M · Arcanismo · +8 Dano Mág · +4 PM · +1 DC · -1 ESQ',
    recommendedAptitudes: ['sorcerer', 'balanced'],
  },
  storm_staff: {
    id: 'storm_staff',
    name: 'Cajado da Tempestade',
    damageTypeLabel: 'Arcano Raro 2M',
    proficiencyCategory: 'elemental_arcana',
    rarity: 'rare',
    hands: 2,
    isMagic: true,
    damage: 10,
    dcBonus: 2,
    range: 1,
    fleeMod: -1,
    magicDamageBonus: 12,
    maxPmBonus: 5,
    effectText: '2M Raro · Arcanismo · +12 Dano Mág · +5 PM · +2 DC · -1 ESQ',
    recommendedAptitudes: ['sorcerer'],
  },

  // 7. Esoterismo & Canalização (Sacerdote: Relíquias 1H / Símbolos 1H)
  sacred_relic: {
    id: 'sacred_relic',
    name: 'Relíquia Sagrada',
    damageTypeLabel: 'Canalizador 1M',
    proficiencyCategory: 'esoteric_channeling',
    rarity: 'starter',
    hands: 1,
    isMagic: true,
    damage: 6,
    dcBonus: 1,
    range: 1,
    fleeMod: 0,
    magicDamageBonus: 6,
    maxPmBonus: 3,
    effectText: '1M · Esoterismo · +6 Dano · +3 PM · +1 DC',
    recommendedAptitudes: ['priest', 'balanced'],
  },
  profane_symbol: {
    id: 'profane_symbol',
    name: 'Símbolo Profano',
    damageTypeLabel: 'Canalizador Raro 1M',
    proficiencyCategory: 'esoteric_channeling',
    rarity: 'rare',
    hands: 1,
    isMagic: true,
    damage: 8,
    dcBonus: 2,
    range: 1,
    fleeMod: 0,
    magicDamageBonus: 10,
    maxPmBonus: 3,
    effectText: '1M Raro · Esoterismo · +10 Dano Mág · +3 PM · +2 DC',
    recommendedAptitudes: ['priest'],
  },
};

export const OFF_HAND_ITEMS: Record<OffHandId, OffHandItem> = {
  none: {
    id: 'none',
    name: 'Mão Livre',
    category: 'Vazio / Equilíbrio',
    rarity: 'starter',
    physicalRd: 0,
    fleeMod: 0,
    fleeVsMeleeBonus: 0,
    meleeDamageBonus: 0,
    dcBonus: 0,
    magicDamageBonus: 0,
    maxPmBonus: 0,
    effectText: 'Mão secundária livre (libera Equilíbrio Perfeito +2 ESQ)',
    recommendedAptitudes: ['vanguard', 'scout', 'sorcerer', 'priest', 'balanced'],
  },
  wooden_shield: {
    id: 'wooden_shield',
    name: 'Escudo de Madeira',
    category: 'Escudo 1M',
    rarity: 'starter',
    isShield: true,
    grantsProficiency: 'shield_protection',
    physicalRd: 4,
    fleeMod: -1,
    fleeVsMeleeBonus: 0,
    meleeDamageBonus: 0,
    dcBonus: 0,
    magicDamageBonus: 0,
    maxPmBonus: 0,
    effectText: 'Libera Escudos · +4 RD Fís · -1 ESQ',
    recommendedAptitudes: ['vanguard', 'priest', 'balanced'],
  },
  tower_shield: {
    id: 'tower_shield',
    name: 'Escudo Torre',
    category: 'Escudo Pesado 1M',
    rarity: 'rare',
    isShield: true,
    grantsProficiency: 'shield_protection',
    physicalRd: 8,
    fleeMod: -2,
    fleeVsMeleeBonus: 0,
    meleeDamageBonus: 0,
    dcBonus: 0,
    magicDamageBonus: 0,
    maxPmBonus: 0,
    effectText: 'Raro · Libera Escudos · +8 RD Fís · -2 ESQ',
    recommendedAptitudes: ['vanguard'],
  },
  buckler: {
    id: 'buckler',
    name: 'Broquel de Duelo',
    category: 'Escudo Leve 1M',
    rarity: 'starter',
    isShield: true,
    grantsProficiency: 'shield_protection',
    physicalRd: 2,
    fleeMod: 1,
    fleeVsMeleeBonus: 1,
    meleeDamageBonus: 0,
    dcBonus: 0,
    magicDamageBonus: 0,
    maxPmBonus: 0,
    effectText: 'Libera Escudos · +2 RD Fís · +1 ESQ',
    recommendedAptitudes: ['vanguard', 'scout', 'priest', 'balanced'],
  },
  mystic_tome: {
    id: 'mystic_tome',
    name: 'Tomo de Foco Místico',
    category: 'Foco Mágico 1M',
    rarity: 'starter',
    physicalRd: 0,
    fleeMod: 0,
    fleeVsMeleeBonus: 0,
    meleeDamageBonus: 0,
    dcBonus: 0,
    magicDamageBonus: 4,
    maxPmBonus: 2,
    effectText: '+4 Dano Mágico · +2 PM Máx',
    recommendedAptitudes: ['sorcerer', 'priest'],
  },
  profane_censer: {
    id: 'profane_censer',
    name: 'Turíbulo Ritualístico',
    category: 'Foco Esotérico 1M',
    rarity: 'rare',
    physicalRd: 0,
    fleeMod: 0,
    fleeVsMeleeBonus: 0,
    meleeDamageBonus: 0,
    dcBonus: 1,
    magicDamageBonus: 6,
    maxPmBonus: 2,
    effectText: 'Raro · +6 Dano Mágico · +2 PM · +1 DC',
    recommendedAptitudes: ['priest', 'sorcerer'],
  },
  parrying_dagger: {
    id: 'parrying_dagger',
    name: 'Adaga de Parar (Main Gauche)',
    category: 'Arma 1M Secundária',
    rarity: 'starter',
    isWeapon: true,
    grantsProficiency: 'light_blades',
    physicalRd: 0,
    fleeMod: 2,
    fleeVsMeleeBonus: 2,
    meleeDamageBonus: 4,
    dcBonus: 1,
    magicDamageBonus: 0,
    maxPmBonus: 0,
    effectText: 'Dual Wield · Libera Adagas · +2 ESQ · +4 Dano · +1 DC',
    recommendedAptitudes: ['scout', 'vanguard', 'balanced'],
  },
  offhand_sword: {
    id: 'offhand_sword',
    name: 'Espada Secundária',
    category: 'Arma 1M Secundária',
    rarity: 'starter',
    isWeapon: true,
    grantsProficiency: 'medium_blades',
    physicalRd: 0,
    fleeMod: 0,
    fleeVsMeleeBonus: 1,
    meleeDamageBonus: 6,
    dcBonus: 1,
    magicDamageBonus: 0,
    maxPmBonus: 0,
    effectText: 'Dual Wield · Libera Espadas · +6 Dano Melee · +1 DC',
    recommendedAptitudes: ['vanguard', 'scout', 'balanced'],
  },
  offhand_axe: {
    id: 'offhand_axe',
    name: 'Machadinha de Combate',
    category: 'Arma 1M Secundária',
    rarity: 'rare',
    isWeapon: true,
    grantsProficiency: 'polearms_blunt',
    physicalRd: 0,
    fleeMod: 0,
    fleeVsMeleeBonus: 0,
    meleeDamageBonus: 8,
    dcBonus: 0,
    magicDamageBonus: 0,
    maxPmBonus: 0,
    effectText: 'Raro · Dual Wield · Libera Contusão · +8 Dano Melee',
    recommendedAptitudes: ['vanguard', 'balanced'],
  },
  offhand_pistol: {
    id: 'offhand_pistol',
    name: 'Pistola Secundária',
    category: 'Arma 1M Secundária',
    rarity: 'rare',
    isWeapon: true,
    grantsProficiency: 'ranged_weapons',
    physicalRd: 0,
    fleeMod: 0,
    fleeVsMeleeBonus: 0,
    meleeDamageBonus: 4,
    dcBonus: 2,
    magicDamageBonus: 0,
    maxPmBonus: 0,
    effectText: 'Raro · Dual Wield · Libera Disparáveis · +2 DC · +4 Dano',
    recommendedAptitudes: ['scout', 'balanced'],
  },
  offhand_wand: {
    id: 'offhand_wand',
    name: 'Varinha Auxiliar',
    category: 'Arma Mágica 1M',
    rarity: 'starter',
    isWeapon: true,
    grantsProficiency: 'elemental_arcana',
    physicalRd: 0,
    fleeMod: 0,
    fleeVsMeleeBonus: 0,
    meleeDamageBonus: 0,
    dcBonus: 1,
    magicDamageBonus: 4,
    maxPmBonus: 2,
    effectText: 'Dual Wield · Libera Arcanismo · +4 Dano Mág · +2 PM',
    recommendedAptitudes: ['sorcerer', 'priest', 'balanced'],
  },
};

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
    recommendedAptitudes: ['vanguard', 'scout', 'sorcerer', 'priest', 'balanced'],
  },
  ring_vitality: {
    id: 'ring_vitality',
    name: 'Anel da Vitalidade',
    maxHpBonus: 15,
    maxPmBonus: 0,
    fleeBonus: 0,
    dcBonus: 0,
    meleeDamageBonus: 0,
    effectText: '+15 PV Máximos',
    recommendedAptitudes: ['vanguard', 'priest', 'balanced'],
  },
  ring_focus: {
    id: 'ring_focus',
    name: 'Anel do Foco',
    maxHpBonus: 0,
    maxPmBonus: 4,
    fleeBonus: 0,
    dcBonus: 0,
    meleeDamageBonus: 0,
    effectText: '+4 PM Máximos',
    recommendedAptitudes: ['sorcerer', 'priest'],
  },
  ring_reflexes: {
    id: 'ring_reflexes',
    name: 'Anel dos Reflexos',
    maxHpBonus: 0,
    maxPmBonus: 0,
    fleeBonus: 3,
    dcBonus: 0,
    meleeDamageBonus: 0,
    effectText: '+3 no teste de Esquiva (ESQ)',
    recommendedAptitudes: ['scout', 'sorcerer', 'priest'],
  },
  ring_precision: {
    id: 'ring_precision',
    name: 'Anel da Precisão',
    maxHpBonus: 0,
    maxPmBonus: 0,
    fleeBonus: 0,
    dcBonus: 2,
    meleeDamageBonus: 0,
    effectText: '+2 na DC dos Ataques',
    recommendedAptitudes: ['scout', 'vanguard', 'sorcerer', 'priest', 'balanced'],
  },
  ring_bruteforce: {
    id: 'ring_bruteforce',
    name: 'Anel da Força Bruta',
    maxHpBonus: 0,
    maxPmBonus: 0,
    fleeBonus: 0,
    dcBonus: 0,
    meleeDamageBonus: 4,
    effectText: '+4 Dano Físico Melee',
    recommendedAptitudes: ['vanguard', 'balanced'],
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
    recommendedAptitudes: ['vanguard', 'scout', 'sorcerer', 'priest', 'balanced'],
  },
  amulet_arcane_ward: {
    id: 'amulet_arcane_ward',
    name: 'Amuleto de Proteção Arcana',
    magicRdBonus: 6,
    initBonus: 0,
    statusPenaltyReduction: 0,
    elementalDamageBonus: 0,
    elementalResistPct: 0,
    effectText: '+6 RD Mágica',
    recommendedAptitudes: ['vanguard', 'priest', 'sorcerer'],
  },
  pendant_readiness: {
    id: 'pendant_readiness',
    name: 'Pingente da Prontidão',
    magicRdBonus: 0,
    initBonus: 4,
    statusPenaltyReduction: 0,
    elementalDamageBonus: 0,
    elementalResistPct: 0,
    effectText: '+4 na Iniciativa',
    recommendedAptitudes: ['scout', 'sorcerer', 'priest', 'balanced'],
  },
  collar_firmness: {
    id: 'collar_firmness',
    name: 'Colar da Firmeza',
    magicRdBonus: 0,
    initBonus: 0,
    statusPenaltyReduction: 2,
    elementalDamageBonus: 0,
    elementalResistPct: 0,
    effectText: '-2 nas penalidades de Esquiva por status',
    recommendedAptitudes: ['vanguard', 'scout'],
  },
  amulet_fire: {
    id: 'amulet_fire',
    name: 'Amuleto Elemental (Fogo)',
    magicRdBonus: 0,
    initBonus: 0,
    statusPenaltyReduction: 0,
    elementalAffinity: 'Fogo',
    elementalDamageBonus: 4,
    elementalResistPct: 25,
    effectText: '+4 Dano Fogo · -25% Dano Fogo sofrido',
    recommendedAptitudes: ['sorcerer'],
  },
  amulet_water: {
    id: 'amulet_water',
    name: 'Amuleto Elemental (Água)',
    magicRdBonus: 0,
    initBonus: 0,
    statusPenaltyReduction: 0,
    elementalAffinity: 'Água',
    elementalDamageBonus: 4,
    elementalResistPct: 25,
    effectText: '+4 Dano Água · -25% Dano Água sofrido',
    recommendedAptitudes: ['sorcerer'],
  },
  amulet_wind: {
    id: 'amulet_wind',
    name: 'Amuleto Elemental (Vento)',
    magicRdBonus: 0,
    initBonus: 0,
    statusPenaltyReduction: 0,
    elementalAffinity: 'Vento',
    elementalDamageBonus: 4,
    elementalResistPct: 25,
    effectText: '+4 Dano Vento · -25% Dano Vento sofrido',
    recommendedAptitudes: ['sorcerer', 'scout'],
  },
  amulet_earth: {
    id: 'amulet_earth',
    name: 'Amuleto Elemental (Terra)',
    magicRdBonus: 0,
    initBonus: 0,
    statusPenaltyReduction: 0,
    elementalAffinity: 'Terra',
    elementalDamageBonus: 4,
    elementalResistPct: 25,
    effectText: '+4 Dano Terra · -25% Dano Terra sofrido',
    recommendedAptitudes: ['vanguard', 'sorcerer'],
  },
};

export const ARMOR_ORDER: ArmorId[] = [
  'tunic_apprentice',
  'scout_garb',
  'studded_leather',
  'chainmail',
  'bronze_plate',
];

export const MAIN_HAND_ORDER: MainHandId[] = [
  'short_sword',
  'bastard_sword',
  'steel_dagger',
  'venom_stiletto',
  'steel_greatsword',
  'executioner_blade',
  'war_axe',
  'morningstar',
  'war_hammer',
  'recurve_bow',
  'heavy_crossbow',
  'flintlock_pistol',
  'elemental_wand',
  'arcane_staff',
  'storm_staff',
  'sacred_relic',
  'profane_symbol',
];

export const OFF_HAND_ORDER: OffHandId[] = [
  'none',
  'wooden_shield',
  'buckler',
  'tower_shield',
  'mystic_tome',
  'profane_censer',
  'parrying_dagger',
  'offhand_sword',
  'offhand_axe',
  'offhand_pistol',
  'offhand_wand',
];

export const RING_ORDER: RingId[] = [
  'ring_vitality',
  'ring_focus',
  'ring_reflexes',
  'ring_precision',
  'ring_bruteforce',
  'none',
];

export const AMULET_ORDER: AmuletId[] = [
  'amulet_arcane_ward',
  'pendant_readiness',
  'collar_firmness',
  'amulet_fire',
  'amulet_water',
  'amulet_wind',
  'amulet_earth',
  'none',
];

export const STARTER_MAIN_HANDS: MainHandId[] = MAIN_HAND_ORDER.filter(
  (id) => MAIN_HAND_WEAPONS[id].rarity === 'starter',
);

export const STARTER_OFF_HANDS: OffHandId[] = OFF_HAND_ORDER.filter(
  (id) => OFF_HAND_ITEMS[id].rarity === 'starter',
);

export const RARE_MAIN_HANDS: MainHandId[] = MAIN_HAND_ORDER.filter(
  (id) => MAIN_HAND_WEAPONS[id].rarity === 'rare',
);

export const RARE_OFF_HANDS: OffHandId[] = OFF_HAND_ORDER.filter(
  (id) => OFF_HAND_ITEMS[id].rarity === 'rare',
);

/**
 * Returns the proficiency categories actively granted by a Combatant's equipped 1H/2H gear.
 */
export function getActiveProficiencyCategoriesForLoadout(
  loadout: UnitLoadout,
): ProficiencyCategoryId[] {
  const main = MAIN_HAND_WEAPONS[loadout.mainHand];
  const cats: ProficiencyCategoryId[] = [main.proficiencyCategory];
  if (main.hands === 1 && loadout.offHand !== 'none') {
    const off = OFF_HAND_ITEMS[loadout.offHand];
    if (off.grantsProficiency && !cats.includes(off.grantsProficiency)) {
      cats.push(off.grantsProficiency);
    }
  }
  return cats;
}

export function getCoherentArmorIds(aptitude: AptitudeId, raceId: RaceId): ArmorId[] {
  if (aptitude === 'vanguard') {
    return raceId === 'dwarf' || raceId === 'orc'
      ? ['bronze_plate', 'chainmail', 'studded_leather']
      : ['chainmail', 'studded_leather', 'bronze_plate'];
  }
  if (aptitude === 'scout') {
    return ['scout_garb', 'studded_leather'];
  }
  if (aptitude === 'sorcerer') {
    return ['tunic_apprentice', 'scout_garb'];
  }
  if (aptitude === 'priest') {
    return raceId === 'dwarf' || raceId === 'human'
      ? ['tunic_apprentice', 'scout_garb', 'chainmail']
      : ['tunic_apprentice', 'scout_garb'];
  }
  return ['studded_leather', 'scout_garb', 'chainmail'];
}

export function getCoherentMainHandPoolForAptitude(
  aptitude: AptitudeId,
  raceId: RaceId,
  allowedPool?: MainHandId[],
): MainHandId[] {
  const filterAllowed = (ids: MainHandId[]) => {
    if (!allowedPool) return ids;
    const filtered = ids.filter((id) => allowedPool.includes(id));
    return filtered.length > 0 ? filtered : ids;
  };

  if (aptitude === 'vanguard') {
    if (raceId === 'orc') {
      return filterAllowed([
        'steel_greatsword',
        'war_axe',
        'short_sword',
        'executioner_blade',
        'war_hammer',
      ]);
    }
    if (raceId === 'dwarf') {
      return filterAllowed([
        'war_axe',
        'short_sword',
        'morningstar',
        'bastard_sword',
        'war_hammer',
      ]);
    }
    return filterAllowed([
      'short_sword',
      'steel_greatsword',
      'war_axe',
      'bastard_sword',
      'executioner_blade',
    ]);
  }
  if (aptitude === 'scout') {
    if (raceId === 'elf' || raceId === 'human') {
      return filterAllowed([
        'recurve_bow',
        'steel_dagger',
        'flintlock_pistol',
        'heavy_crossbow',
        'venom_stiletto',
      ]);
    }
    return filterAllowed([
      'steel_dagger',
      'flintlock_pistol',
      'recurve_bow',
      'venom_stiletto',
    ]);
  }
  if (aptitude === 'sorcerer') {
    return filterAllowed(['arcane_staff', 'elemental_wand', 'storm_staff']);
  }
  if (aptitude === 'priest') {
    return filterAllowed(['sacred_relic', 'profane_symbol']);
  }
  return filterAllowed([
    'short_sword',
    'recurve_bow',
    'war_axe',
    'elemental_wand',
    'sacred_relic',
    'flintlock_pistol',
  ]);
}

export function getCoherentOffHandPoolForAptitude(
  aptitude: AptitudeId,
  mainHandId: MainHandId,
  allowedOffPool?: OffHandId[],
): OffHandId[] {
  if (MAIN_HAND_WEAPONS[mainHandId].hands === 2) {
    return ['none'];
  }
  const filterAllowed = (ids: OffHandId[]): OffHandId[] => {
    if (!allowedOffPool) return ids;
    const filtered = ids.filter((id) => allowedOffPool.includes(id));
    return filtered.length > 0 ? filtered : (['none'] as OffHandId[]);
  };

  if (aptitude === 'vanguard') {
    return filterAllowed([
      'wooden_shield',
      'buckler',
      'tower_shield',
      'offhand_sword',
      'offhand_axe',
      'none',
    ]);
  }
  if (aptitude === 'scout') {
    return filterAllowed([
      'parrying_dagger',
      'offhand_pistol',
      'offhand_sword',
      'none',
    ]);
  }
  if (aptitude === 'sorcerer') {
    return filterAllowed(['mystic_tome', 'offhand_wand', 'none']);
  }
  if (aptitude === 'priest') {
    return filterAllowed([
      'mystic_tome',
      'profane_censer',
      'wooden_shield',
      'buckler',
      'none',
    ]);
  }
  return filterAllowed([
    'buckler',
    'parrying_dagger',
    'mystic_tome',
    'offhand_sword',
    'none',
  ]);
}

export function getCoherentRingIds(aptitude: AptitudeId, raceId: RaceId): RingId[] {
  if (aptitude === 'vanguard') {
    return raceId === 'dwarf'
      ? ['ring_vitality', 'ring_bruteforce', 'ring_precision']
      : ['ring_bruteforce', 'ring_vitality', 'ring_precision', 'ring_reflexes'];
  }
  if (aptitude === 'scout') {
    return ['ring_precision', 'ring_reflexes', 'ring_vitality'];
  }
  if (aptitude === 'sorcerer' || aptitude === 'priest') {
    return raceId === 'gnome'
      ? ['ring_focus', 'ring_reflexes', 'ring_precision']
      : ['ring_focus', 'ring_precision', 'ring_vitality'];
  }
  return ['ring_precision', 'ring_vitality', 'ring_reflexes'];
}

export function getCoherentAmuletIds(aptitude: AptitudeId, raceId: RaceId): AmuletId[] {
  if (aptitude === 'vanguard') {
    return raceId === 'dwarf'
      ? ['collar_firmness', 'amulet_arcane_ward', 'amulet_earth']
      : ['collar_firmness', 'pendant_readiness', 'amulet_arcane_ward'];
  }
  if (aptitude === 'scout') {
    return ['pendant_readiness', 'collar_firmness', 'amulet_wind'];
  }
  if (aptitude === 'sorcerer') {
    return ['amulet_fire', 'amulet_water', 'amulet_wind', 'amulet_arcane_ward'];
  }
  if (aptitude === 'priest') {
    return ['amulet_arcane_ward', 'pendant_readiness', 'collar_firmness'];
  }
  return ['pendant_readiness', 'amulet_arcane_ward', 'collar_firmness'];
}

export function generateCoherentLoadout(
  aptitude: AptitudeId,
  raceId: RaceId,
  randomized = false,
  allowedMainHands?: MainHandId[],
  allowedOffHands?: OffHandId[],
  noAccessories = false,
): UnitLoadout {
  const pick = <T,>(arr: T[]): T =>
    randomized ? arr[Math.floor(Math.random() * arr.length)] : arr[0];

  const armors = getCoherentArmorIds(aptitude, raceId);
  const armor = pick(armors);
  const mainPool = getCoherentMainHandPoolForAptitude(aptitude, raceId, allowedMainHands);
  const mainHand = pick(mainPool);

  let offHand: OffHandId = 'none';
  if (MAIN_HAND_WEAPONS[mainHand].hands === 1) {
    const offPool = getCoherentOffHandPoolForAptitude(aptitude, mainHand, allowedOffHands);
    offHand = randomized
      ? pick(offPool)
      : offPool[0] ?? 'none';
  }

  const ring: RingId = noAccessories ? 'none' : pick(getCoherentRingIds(aptitude, raceId));
  const amulet: AmuletId = noAccessories ? 'none' : pick(getCoherentAmuletIds(aptitude, raceId));

  return { armor, mainHand, offHand, ring, amulet };
}

export function sanitizeLoadoutForCombatant(loadout: UnitLoadout): UnitLoadout {
  const main = MAIN_HAND_WEAPONS[loadout.mainHand];
  if (!main) {
    return { ...loadout, mainHand: 'short_sword' };
  }
  if (main.hands === 2 && loadout.offHand !== 'none') {
    return { ...loadout, offHand: 'none' };
  }
  return loadout;
}

export function inferElementForDraft(armorElement?: ElementType): ElementType {
  return armorElement ?? 'Neutro';
}

export function pickCoherentRandomRace(aptitude: AptitudeId): RaceId {
  const weighted: RaceId[] =
    aptitude === 'vanguard'
      ? ['dwarf', 'orc', 'human', 'dwarf', 'orc']
      : aptitude === 'scout'
        ? ['elf', 'human', 'gnome', 'elf', 'orc']
        : aptitude === 'sorcerer'
          ? ['gnome', 'elf', 'human', 'gnome']
          : aptitude === 'priest'
            ? ['human', 'dwarf', 'elf', 'gnome']
            : [...RACE_ORDER];
  return weighted[Math.floor(Math.random() * weighted.length)] ?? RACE_ORDER[0];
}

export function pickRandomAptitude(): AptitudeId {
  const weighted: AptitudeId[] = ['vanguard', 'scout', 'sorcerer', 'priest', 'balanced'];
  return weighted[Math.floor(Math.random() * weighted.length)] ?? APTITUDE_ORDER[0];
}

export function createDefaultUnitDraft(
  team: 'blue' | 'red',
  classId: UnitClassId,
  label: string,
  randomized = false,
  options?: {
    aptitude?: AptitudeId;
    race?: RaceId;
    noAccessories?: boolean;
    presetProficiencyLevel?: 1 | 2 | 3 | 4 | 5;
    allowedMainHands?: MainHandId[];
    allowedOffHands?: OffHandId[];
  },
): UnitCustomizationDraft {
  if (classId !== 'combatant') {
    const defaultSubs: Record<
      MonsterFamilyId,
      NonNullable<UnitCustomizationDraft['monsterSubclass']>[]
    > = {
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
      golem: ['golem_basalto', 'golem_granito', 'golem_magma', 'golem_vulcanico', 'golem_gelo', 'golem_madeira'],
      harpy_specter: ['harpia_cacadora', 'harpia_voraz', 'harpia_vento_gelido', 'espectro_sombrio'],
      slime: ['slime_cauterizante', 'slime_caustico', 'slime_criogenico'],
      serpent: ['vibora_rochas'],
      wolf: ['lobo_nevasca', 'lobo_cacador'],
      salamander: ['salamandra_fogo'],
      nomad: ['nomade_geada'],
    };
    const pool = defaultSubs[classId];
    const sub = randomized
      ? pool[Math.floor(Math.random() * pool.length)]
      : pool[0];
    return {
      draftId: `${team}_${classId}_${Math.random().toString(36).slice(2, 7)}`,
      team,
      unitClass: classId,
      isMonster: true,
      monsterSubclass: sub,
      aptitude: 'balanced',
      label,
      race: 'human',
      humanBonusAttrs: ['FOR', 'VIG'],
      element: 'Neutro',
      loadout: {
        armor: 'tunic_apprentice',
        mainHand: 'short_sword',
        offHand: 'none',
        ring: 'none',
        amulet: 'none',
      },
      proficiencies: {},
    };
  }

  const aptitude: AptitudeId =
    options?.aptitude ?? (randomized ? pickRandomAptitude() : 'vanguard');
  const race: RaceId =
    options?.race ??
    (randomized
      ? pickCoherentRandomRace(aptitude)
      : getDefaultRaceForAptitude(aptitude));
  const loadout = generateCoherentLoadout(
    aptitude,
    race,
    randomized,
    options?.allowedMainHands,
    options?.allowedOffHands,
    options?.noAccessories ?? false,
  );
  const element = inferElementForDraft(loadout.armorElement);
  const activeCats = getActiveProficiencyCategoriesForLoadout(loadout);
  const level = options?.presetProficiencyLevel ?? 3;
  const proficiencies = createStarterProficiencies(activeCats, level, 'A');

  return {
    draftId: `${team}_${aptitude}_${Math.random().toString(36).slice(2, 7)}`,
    team,
    unitClass: 'combatant',
    isMonster: false,
    aptitude,
    label,
    race,
    humanBonusAttrs: getDefaultHumanAttrsForAptitude(aptitude),
    element,
    loadout,
    proficiencies,
  };
}
