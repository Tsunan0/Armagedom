import { ElementType, WeatherType } from './types';

export const ELEMENT_ORDER: ElementType[] = [
  'Neutro',
  'Fogo',
  'Água',
  'Vento',
  'Terra',
  'Sagrado',
  'Sombrio',
];

export const ELEMENT_META: Record<
  ElementType,
  { label: string; colorHex: string; shortTag: string }
> = {
  Neutro: { label: 'Neutro', colorHex: '#94a3b8', shortTag: 'NEU' },
  Fogo: { label: 'Fogo', colorHex: '#f97316', shortTag: 'FOG' },
  Água: { label: 'Água', colorHex: '#38bdf8', shortTag: 'ÁGU' },
  Vento: { label: 'Vento', colorHex: '#34d399', shortTag: 'VEN' },
  Terra: { label: 'Terra', colorHex: '#d97706', shortTag: 'TER' },
  Sagrado: { label: 'Sagrado', colorHex: '#fde047', shortTag: 'SAG' },
  Sombrio: { label: 'Sombrio', colorHex: '#c084fc', shortTag: 'SOM' },
};

/**
 * Exact 7-Element Multiplier Matrix from Spec v2 Section 7.3:
 * Cycle: Fogo -> Terra -> Vento -> Água -> Fogo (150% forward, 75% reverse, 50% same).
 * Sagrado <-> Sombrio (150% mutual, 50% same).
 * Neutro: 100% against all, and all deal 100% against Neutro.
 */
const ELEMENT_MATRIX: Record<ElementType, Record<ElementType, number>> = {
  Fogo: {
    Fogo: 0.5,
    Água: 0.75,
    Vento: 1.0,
    Terra: 1.5,
    Sagrado: 1.0,
    Sombrio: 1.0,
    Neutro: 1.0,
  },
  Água: {
    Fogo: 1.5,
    Água: 0.5,
    Vento: 0.75,
    Terra: 1.0,
    Sagrado: 1.0,
    Sombrio: 1.0,
    Neutro: 1.0,
  },
  Vento: {
    Fogo: 1.0,
    Água: 1.5,
    Vento: 0.5,
    Terra: 0.75,
    Sagrado: 1.0,
    Sombrio: 1.0,
    Neutro: 1.0,
  },
  Terra: {
    Fogo: 0.75,
    Água: 1.0,
    Vento: 1.5,
    Terra: 0.5,
    Sagrado: 1.0,
    Sombrio: 1.0,
    Neutro: 1.0,
  },
  Sagrado: {
    Fogo: 1.0,
    Água: 1.0,
    Vento: 1.0,
    Terra: 1.0,
    Sagrado: 0.5,
    Sombrio: 1.5,
    Neutro: 1.0,
  },
  Sombrio: {
    Fogo: 1.0,
    Água: 1.0,
    Vento: 1.0,
    Terra: 1.0,
    Sagrado: 1.5,
    Sombrio: 0.5,
    Neutro: 1.0,
  },
  Neutro: {
    Fogo: 1.0,
    Água: 1.0,
    Vento: 1.0,
    Terra: 1.0,
    Sagrado: 1.0,
    Sombrio: 1.0,
    Neutro: 1.0,
  },
};

export function getElementMultiplier(
  attackElement: ElementType,
  defenderElement: ElementType,
): number {
  return ELEMENT_MATRIX[attackElement]?.[defenderElement] ?? 1.0;
}

export const WEATHER_META: Record<
  WeatherType,
  { name: string; desc: string }
> = {
  clear: {
    name: 'Céu Limpo',
    desc: 'Condições padrão sem penalidades de visibilidade ou terreno.',
  },
  fog: {
    name: 'Neblina Densa',
    desc: '+5 Esquiva contra ataques à distância e +2 Esquiva contra melee (Elfos ignoram parte da névoa).',
  },
  darkness: {
    name: 'Escuridão Total',
    desc: 'Atacantes sem visão noturna sofrem -5 na DC (Elfos ignoram penalidade).',
  },
  blizzard: {
    name: 'Nevasca',
    desc: 'Terreno difícil (custo 2x de movimento para não-voadores), -3 Esquiva geral, -8 Dano Fogo, +6 Dano Água.',
  },
  cave: {
    name: 'Caverna Apertada',
    desc: 'Espaço subterrâneo confinado: -3 Esquiva geral para todos os combatentes e menor visibilidade.',
  },
  storm: {
    name: 'Tempestade',
    desc: 'Ventos e chuva intensa: -3 DC em ataques à distância e +4 Dano de Vento.',
  },
  sunny: {
    name: 'Ensolarado (Calor Extremo)',
    desc: 'Radiação térmica intensa: +6 Dano de Fogo e -4 Dano de Água.',
  },
};
