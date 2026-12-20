import { ElementType, OffHandCategory, PrimaryAttributes, ProfessionId, WeaponCategory } from './types';

export type { ProfessionId };

export interface ProfessionDefinition {
  id: ProfessionId;
  name: string;
  subtitle: string;
  roleBadge: string;
  colorHex: string;
  accentHex: string;
  defaultElement: ElementType;
  baseHp: number;
  basePm: number;
  baseAttributes: PrimaryAttributes;
  allowedMainWeaponCategories: WeaponCategory[];
  allowedOffHandCategories: OffHandCategory[];
  weaponRuleSummary: string;
  description: string;
}

export const PROFESSION_ORDER: ProfessionId[] = [
  'swordsman',
  'archer',
  'thief',
  'gunslinger',
  'mage',
  'merchant',
  'acolyte',
  'taekwon',
];

export const PROFESSION_DEFINITIONS: Record<ProfessionId, ProfessionDefinition> = {
  archer: {
    id: 'archer',
    name: 'Arqueiro',
    subtitle: 'Atirador de Longo Alcance & Precisão',
    roleBadge: 'Ranged · DEX 5 · AGI 3',
    colorHex: '#10b981',
    accentHex: '#6ee7b7',
    defaultElement: 'Vento',
    baseHp: 56,
    basePm: 12,
    baseAttributes: { FOR: 2, AGI: 3, VIG: 2, INT: 3, DEX: 5, SOR: 2 },
    allowedMainWeaponCategories: ['longbow_2h', 'crossbow_1h'],
    allowedOffHandCategories: ['none', 'shield', 'dagger'],
    weaponRuleSummary:
      'Arco Longo (2M, Alc 6) ou Besta (1M, Alc 4; exige Recarga se segurar escudo/adaga na mão secundária).',
    description:
      'Mestre de arcos e bestas, capaz de disparar rajadas rápidas, empurrar inimigos, fabricar flechas elementais e revelar ameaças ocultas.',
  },
  swordsman: {
    id: 'swordsman',
    name: 'Espadachim',
    subtitle: 'Linha de Frente & Combate Pesado',
    roleBadge: 'Tanque · FOR 5 · VIG 5',
    colorHex: '#3b82f6',
    accentHex: '#93c5fd',
    defaultElement: 'Neutro',
    baseHp: 64,
    basePm: 8,
    baseAttributes: { FOR: 5, AGI: 2, VIG: 5, INT: 1, DEX: 2, SOR: 2 },
    allowedMainWeaponCategories: [
      'sword_1h',
      'sword_2h',
      'dagger_1h',
      'spear_1h',
      'spear_2h',
      'axe_1h',
      'axe_2h',
      'mace_1h',
      'hammer_2h',
    ],
    allowedOffHandCategories: ['none', 'shield', 'sword', 'dagger', 'axe'],
    weaponRuleSummary:
      'Espadas 1M/2M, Adagas, Duas Espadas, Lanças 1M/2M, Machados, Martelos, Maças e Escudos.',
    description:
      'Vanguarda indomável capaz de provocar inimigos, suportar controle de grupo com Vigor e explodir fileiras inteiras com Impacto Explosivo.',
  },
  thief: {
    id: 'thief',
    name: 'Gatuno',
    subtitle: 'Furtividade, Veneno & Alta Esquiva',
    roleBadge: 'Ladino · AGI 5 · DEX 4',
    colorHex: '#8b5cf6',
    accentHex: '#c4b5fd',
    defaultElement: 'Neutro',
    baseHp: 58,
    basePm: 10,
    baseAttributes: { FOR: 2, AGI: 5, VIG: 2, INT: 2, DEX: 4, SOR: 4 },
    allowedMainWeaponCategories: ['dagger_1h', 'longbow_2h', 'crossbow_1h'],
    allowedOffHandCategories: ['none', 'dagger'],
    weaponRuleSummary:
      'Adagas 1M (em ambas as mãos), Arco Longo (2M) ou Besta 1M (vetadas espadas e escudos).',
    description:
      'Especialista em esquiva extrema, ataques duplos com adagas (30%/50%/70%), venenos debilitantes, ocultação tática e ataques à distância com arco ou besta.',
  },
  gunslinger: {
    id: 'gunslinger',
    name: 'Justiceiro',
    subtitle: 'Armas de Fogo, Pistolas & Rifles',
    roleBadge: 'Pistoleiro · DEX 5 · AGI 4',
    colorHex: '#f59e0b',
    accentHex: '#fde68a',
    defaultElement: 'Fogo',
    baseHp: 56,
    basePm: 10,
    baseAttributes: { FOR: 2, AGI: 4, VIG: 2, INT: 2, DEX: 5, SOR: 3 },
    allowedMainWeaponCategories: ['pistol_1h', 'rifle_2h'],
    allowedOffHandCategories: ['none', 'pistol', 'shield', 'dagger'],
    weaponRuleSummary:
      'Pistola 1M (Dual Pistolas ou Escudo/Adaga) e Rifle 2M (maior alcance e perfuração de RD).',
    description:
      'Atirador versátil que domina combates a queima-roupa com Desperado ou abates cirúrgicos de longa distância com Rifle.',
  },
  mage: {
    id: 'mage',
    name: 'Mago',
    subtitle: 'Conjurador Elemental & Controle Arcano',
    roleBadge: 'Conjurador · INT 6 · PM 18',
    colorHex: '#06b6d4',
    accentHex: '#67e8f9',
    defaultElement: 'Fogo',
    baseHp: 48,
    basePm: 18,
    baseAttributes: { FOR: 1, AGI: 2, VIG: 2, INT: 6, DEX: 4, SOR: 2 },
    allowedMainWeaponCategories: ['staff_2h', 'wand_1h', 'dagger_1h'],
    allowedOffHandCategories: ['none', 'shield', 'tome', 'wand'],
    weaponRuleSummary:
      'Cajado 2M (amplifica magia e reduz -1 PM nas magias) ou Varinha / Tomo / Adaga 1M com Escudo.',
    description:
      'Manipula Fogo, Gelo e Raios à vontade, controla inimigos com Petrificação e Congelamento e protege-se com Escudo Mágico.',
  },
  merchant: {
    id: 'merchant',
    name: 'Mercador',
    subtitle: 'Força Bruta, Carrinho & Poder Econômico',
    roleBadge: 'Bruiser · FOR 4 · VIG 4',
    colorHex: '#eab308',
    accentHex: '#fef08a',
    defaultElement: 'Neutro',
    baseHp: 60,
    basePm: 10,
    baseAttributes: { FOR: 4, AGI: 2, VIG: 4, INT: 2, DEX: 3, SOR: 2 },
    allowedMainWeaponCategories: ['axe_2h', 'axe_1h', 'mace_1h', 'sword_1h'],
    allowedOffHandCategories: ['none', 'shield', 'axe'],
    weaponRuleSummary: 'Machado 2M ou Machado 1M / Maça / Espada 1M com Escudo.',
    description:
      'Combina golpes esmagadores como Mammonita e Cavalo-de-Pau com descontos no Mercado e gritos que fortalecem toda a companhia.',
  },
  acolyte: {
    id: 'acolyte',
    name: 'Noviço',
    subtitle: 'Sacerdote de Cura, Milagres & Proteção',
    roleBadge: 'Suporte · INT 5 · PM 16',
    colorHex: '#f43f5e',
    accentHex: '#fecdd3',
    defaultElement: 'Sagrado',
    baseHp: 54,
    basePm: 16,
    baseAttributes: { FOR: 2, AGI: 2, VIG: 3, INT: 5, DEX: 3, SOR: 3 },
    allowedMainWeaponCategories: ['staff_2h', 'mace_1h', 'holy_symbol_1h'],
    allowedOffHandCategories: ['none', 'shield', 'tome'],
    weaponRuleSummary:
      'Cajado/Bastão 2M (+15% cura e +1 alcance de milagres) ou Maça / Símbolo Sagrado 1M com Escudo.',
    description:
      'Sustenta a companhia com Curar, Bênção, Aumentar Agilidade e ergue o Escudo Sagrado capaz de anular ataques à distância.',
  },
  taekwon: {
    id: 'taekwon',
    name: 'Taekwon',
    subtitle: 'Pugilista Marcial de Chutes & Combos',
    roleBadge: 'Pugilista · FOR 4 · AGI 4',
    colorHex: '#ec4899',
    accentHex: '#fbcfe8',
    defaultElement: 'Vento',
    baseHp: 60,
    basePm: 8,
    baseAttributes: { FOR: 4, AGI: 4, VIG: 3, INT: 1, DEX: 3, SOR: 3 },
    allowedMainWeaponCategories: ['unarmed'],
    allowedOffHandCategories: ['none'],
    weaponRuleSummary:
      'Combate Desarmado exclusivo (mãos e pés livres para combos marciais e Brisa Leve).',
    description:
      'Luta exclusivamente de mãos vazias, combinando Kihop em grupo, chutes giratórios, derrubadas, sequências triplas e encantamento elemental.',
  },
};

export function getDefaultProfessionForHero(): ProfessionId {
  return 'swordsman';
}

export function resolveProfessionId(id?: string | null): ProfessionId {
  if (id && id in PROFESSION_DEFINITIONS) {
    return id as ProfessionId;
  }
  if (id === 'vanguard' || id === 'balanced') return 'swordsman';
  if (id === 'scout') return 'archer';
  if (id === 'sorcerer') return 'mage';
  if (id === 'priest') return 'acolyte';
  return 'swordsman';
}
