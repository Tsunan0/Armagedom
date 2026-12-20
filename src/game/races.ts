import { AttributeKey, PrimaryAttributes, RaceId } from './types';
import { ProfessionId } from './professions';

export interface RaceDefinition {
  id: RaceId;
  name: string;
  shortTag: string;
  attrMods: Partial<PrimaryAttributes>;
  attrSummary: string;
  passiveName: string;
  passiveDesc: string;
  speedBonus: number;
  physicalRdBonus: number;
  fleeBonus: number;
  firstRoundPaBonus: number;
  knockbackImmune: boolean;
  canPassThroughEnemies: boolean;
  ignoresDimLight: boolean;
}

export const RACE_DEFINITIONS: Record<RaceId, RaceDefinition> = {
  human: {
    id: 'human',
    name: 'Humano',
    shortTag: 'HUM',
    attrMods: {},
    attrSummary: '+1 em 2 Atributos à escolha',
    passiveName: 'Versatilidade Humana',
    passiveDesc:
      'Versatilidade nata de treinamento: escolhe +1 em dois atributos primários à sua escolha.',
    speedBonus: 0,
    physicalRdBonus: 0,
    fleeBonus: 0,
    firstRoundPaBonus: 0,
    knockbackImmune: false,
    canPassThroughEnemies: false,
    ignoresDimLight: false,
  },
  elf: {
    id: 'elf',
    name: 'Elfo',
    shortTag: 'ELF',
    attrMods: { AGI: 2, DEX: 1, VIG: -1 },
    attrSummary: '+2 AGI, +1 DEX, -1 VIG',
    passiveName: 'Passos Eflúvios',
    passiveDesc:
      '+1 casela de Deslocamento por PA; ignora penalidades de Escuridão/Neblina na mira.',
    speedBonus: 1,
    physicalRdBonus: 0,
    fleeBonus: 0,
    firstRoundPaBonus: 0,
    knockbackImmune: false,
    canPassThroughEnemies: false,
    ignoresDimLight: true,
  },
  dwarf: {
    id: 'dwarf',
    name: 'Anão',
    shortTag: 'ANÃ',
    attrMods: { VIG: 2, FOR: 1, AGI: -1 },
    attrSummary: '+2 VIG, +1 FOR, -1 AGI',
    passiveName: 'Firmeza de Rocha',
    passiveDesc:
      '+4 RD Física permanente e total imunidade a empurrões ou movimentação forçada.',
    speedBonus: 0,
    physicalRdBonus: 4,
    fleeBonus: 0,
    firstRoundPaBonus: 0,
    knockbackImmune: true,
    canPassThroughEnemies: false,
    ignoresDimLight: false,
  },
  orc: {
    id: 'orc',
    name: 'Orc',
    shortTag: 'ORC',
    attrMods: { FOR: 2, VIG: 1, INT: -1 },
    attrSummary: '+2 FOR, +1 VIG, -1 INT',
    passiveName: 'Fúria Berserker',
    passiveDesc:
      'Quando os PV ficam abaixo de 50%, ganha +6 Dano Melee Bruto e +2 RD Física.',
    speedBonus: 0,
    physicalRdBonus: 0,
    fleeBonus: 0,
    firstRoundPaBonus: 0,
    knockbackImmune: false,
    canPassThroughEnemies: false,
    ignoresDimLight: false,
  },
  gnome: {
    id: 'gnome',
    name: 'Gnomo',
    shortTag: 'GNO',
    attrMods: { INT: 2, DEX: 1, FOR: -1 },
    attrSummary: '+2 INT, +1 DEX, -1 FOR',
    passiveName: 'Perfil Esquivo',
    passiveDesc:
      '+3 no teste de Esquiva base; atravessa livremente caselas ocupadas por inimigos.',
    speedBonus: 0,
    physicalRdBonus: 0,
    fleeBonus: 3,
    firstRoundPaBonus: 0,
    knockbackImmune: false,
    canPassThroughEnemies: true,
    ignoresDimLight: false,
  },
};

export const RACE_ORDER: RaceId[] = ['human', 'elf', 'dwarf', 'orc', 'gnome'];

export const ATTRIBUTE_KEYS: AttributeKey[] = ['FOR', 'DEX', 'AGI', 'INT', 'VIG', 'SOR'];

export function getDefaultHumanAttrsForProfession(
  profession: any,
): [AttributeKey, AttributeKey] {
  if (profession === 'swordsman' || profession === 'merchant') return ['FOR', 'VIG'];
  if (profession === 'archer' || profession === 'gunslinger') return ['DEX', 'AGI'];
  if (profession === 'thief' || profession === 'taekwon') return ['AGI', 'DEX'];
  if (profession === 'mage') return ['INT', 'DEX'];
  if (profession === 'acolyte') return ['INT', 'VIG'];
  return ['FOR', 'DEX'];
}

export const getDefaultHumanAttrsForAptitude = getDefaultHumanAttrsForProfession;

export function getDefaultRaceForAptitude(_apt?: any): RaceId {
  return 'human';
}
