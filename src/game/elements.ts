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
 * Matriz Canônica dos 7 Elementos (Bíblia de Modificação — Seção 3.5):
 * Apenas 3 patamares: 1.5, 1.0 e 0.75.
 * Ciclo: Fogo -> Terra -> Vento -> Água -> Fogo (1.5 avanço, 0.75 reverso, 1.0 mesmo elemento).
 * Sagrado <-> Sombrio (1.5 mútuo, 1.0 mesmo elemento).
 * Neutro -> Sombrio = 0.75; demais pares com Neutro = 1.0.
 */
const ELEMENT_MATRIX: Record<ElementType, Record<ElementType, number>> = {
  Neutro: {
    Neutro: 1.0,
    Fogo: 1.0,
    Água: 1.0,
    Vento: 1.0,
    Terra: 1.0,
    Sagrado: 1.0,
    Sombrio: 0.75,
  },
  Fogo: {
    Neutro: 1.0,
    Fogo: 1.0,
    Água: 0.75,
    Vento: 1.0,
    Terra: 1.5,
    Sagrado: 1.0,
    Sombrio: 1.0,
  },
  Água: {
    Neutro: 1.0,
    Fogo: 1.5,
    Água: 1.0,
    Vento: 0.75,
    Terra: 1.0,
    Sagrado: 1.0,
    Sombrio: 1.0,
  },
  Vento: {
    Neutro: 1.0,
    Fogo: 1.0,
    Água: 1.5,
    Vento: 1.0,
    Terra: 0.75,
    Sagrado: 1.0,
    Sombrio: 1.0,
  },
  Terra: {
    Neutro: 1.0,
    Fogo: 0.75,
    Água: 1.0,
    Vento: 1.5,
    Terra: 1.0,
    Sagrado: 1.0,
    Sombrio: 1.0,
  },
  Sagrado: {
    Neutro: 1.0,
    Fogo: 1.0,
    Água: 1.0,
    Vento: 1.0,
    Terra: 1.0,
    Sagrado: 1.0,
    Sombrio: 1.5,
  },
  Sombrio: {
    Neutro: 1.0,
    Fogo: 1.0,
    Água: 1.0,
    Vento: 1.0,
    Terra: 1.0,
    Sagrado: 1.5,
    Sombrio: 1.0,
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
