import { AptitudeId, AttributeKey, PrimaryAttributes, RaceId } from './types';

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
  preferredAptitudes: AptitudeId[];
}

export const RACE_DEFINITIONS: Record<RaceId, RaceDefinition> = {
  human: {
    id: 'human',
    name: 'Humano',
    shortTag: 'HUM',
    attrMods: {},
    attrSummary: '+1 em 2 Atributos à escolha',
    passiveName: 'Adaptação Tática',
    passiveDesc:
      'Inicia a 1ª rodada de todo combate com +1 PA adicional (3 PA no 1º turno).',
    speedBonus: 0,
    physicalRdBonus: 0,
    fleeBonus: 0,
    firstRoundPaBonus: 1,
    knockbackImmune: false,
    canPassThroughEnemies: false,
    ignoresDimLight: false,
    preferredAptitudes: ['vanguard', 'scout', 'sorcerer', 'priest', 'balanced'],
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
    preferredAptitudes: ['scout', 'sorcerer', 'priest'],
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
    preferredAptitudes: ['vanguard', 'priest'],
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
    preferredAptitudes: ['vanguard', 'scout'],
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
    preferredAptitudes: ['sorcerer', 'priest', 'scout'],
  },
};

export const RACE_ORDER: RaceId[] = ['human', 'elf', 'dwarf', 'orc', 'gnome'];

export const ATTRIBUTE_KEYS: AttributeKey[] = ['FOR', 'DEX', 'AGI', 'INT', 'VIG'];

export function getDefaultHumanAttrsForAptitude(
  aptitude: AptitudeId,
): [AttributeKey, AttributeKey] {
  if (aptitude === 'vanguard') return ['FOR', 'VIG'];
  if (aptitude === 'scout') return ['DEX', 'AGI'];
  if (aptitude === 'sorcerer') return ['INT', 'DEX'];
  if (aptitude === 'priest') return ['INT', 'VIG'];
  return ['FOR', 'DEX'];
}

export function getDefaultRaceForAptitude(aptitude: AptitudeId): RaceId {
  if (aptitude === 'vanguard') return 'dwarf';
  if (aptitude === 'scout') return 'elf';
  if (aptitude === 'sorcerer') return 'gnome';
  if (aptitude === 'priest') return 'human';
  return 'human';
}
