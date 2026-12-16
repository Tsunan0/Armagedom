import { HeroGender } from './types';

export interface HeroHeadStyleDef {
  id: string;
  number: number;
  name: string;
  shortName: string;
  gender: HeroGender;
  atlasKey: string;
  atlasRow: number;
  accentHex: string;
  hint: string;
}

export const BUILTIN_SWORDSMAN_MALE_URL =
  '/assets/aistudio/Swordsman_-_Male_f8fc79d3.png';

export const BUILTIN_SWORDSMAN_FEMALE_URL =
  '/assets/aistudio/Swordsman_-_Female_42ccc88e.png';

export const BUILTIN_ACOLYTE_MALE_URL =
  '/assets/aistudio/IMG_5312_0d0057cb.png';

export const BUILTIN_MAGE_MALE_URL =
  '/assets/aistudio/IMG_5313_82f1150a.png';

export const BUILTIN_ARCHER_MALE_URL =
  '/assets/aistudio/PC___Computer_-_Ragnarok_Online_-_Classes__Male__-_Archer_badb8921.png';

export const BUILTIN_GUNSLINGER_MALE_URL =
  '/assets/aistudio/PC___Computer_-_Ragnarok_Online_-_Classes__Male__-_Gunslinger_7f4f1256.png';

export const BUILTIN_MERCHANT_MALE_URL =
  '/assets/aistudio/IMG_5319_01164550.png';

export const BUILTIN_TAEKWON_MALE_URL =
  '/assets/aistudio/IMG_5320_05b6bb91.png';

export const BUILTIN_THIEF_MALE_URL =
  '/assets/aistudio/IMG_5321_a376e644.png';

export const BUILTIN_HEADS_MALE_ATLAS_URL =
  '/assets/aistudio/Heads__Male__2_ae4f0290.png';

export function getHeroHeadAtlasKey(gender: HeroGender): string {
  return `hero_head_atlas:${gender}`;
}

const MALE_HEAD_DESCRIPTORS: Array<{ label: string; accent: string }> = [
  { label: 'Loiro Clássico', accent: '#f59e0b' },
  { label: 'Castanho Espetado', accent: '#fb923c' },
  { label: 'Rabo de Cavalo Longo', accent: '#60a5fa' },
  { label: 'Franja Clássica', accent: '#38bdf8' },
  { label: 'Ondulado Repartido', accent: '#a78bfa' },
  { label: 'Arrepiado Rebelde', accent: '#f472b6' },
  { label: 'Castanho Médio', accent: '#34d399' },
  { label: 'Repicado Dinâmico', accent: '#fbbf24' },
  { label: 'Loiro Repartido', accent: '#fde047' },
  { label: 'Médio Liso', accent: '#c084fc' },
  { label: 'Ruivo Desfiado', accent: '#fb7185' },
  { label: 'Escuro Clássico', accent: '#94a3b8' },
  { label: 'Barba & Corte Curto', accent: '#f97316' },
  { label: 'Rabo de Cavalo Médio', accent: '#2dd4bf' },
  { label: 'Loiro Arrepiado', accent: '#facc15' },
  { label: 'Loiro Curto Leve', accent: '#eab308' },
  { label: 'Franja Lateral', accent: '#818cf8' },
  { label: 'Curto Limpo', accent: '#60a5fa' },
  { label: 'Espetado Para Trás', accent: '#f43f5e' },
];

const FEMALE_HEAD_DESCRIPTORS: Array<{ label: string; accent: string }> = [
  { label: 'Longo Clássico', accent: '#f472b6' },
  { label: 'Rabo de Cavalo Alto', accent: '#34d399' },
  { label: 'Tranças Elegantes', accent: '#fde047' },
  { label: 'Ondulado Longo', accent: '#c084fc' },
  { label: 'Curto Assimétrico', accent: '#fb7185' },
  { label: 'Chanel & Coques', accent: '#fb923c' },
  { label: 'Franja Suave', accent: '#60a5fa' },
  { label: 'Marias-Chiquinhas', accent: '#f472b6' },
  { label: 'Longo Repicado', accent: '#a78bfa' },
  { label: 'Coque Real', accent: '#facc15' },
  { label: 'Meio Preso', accent: '#38bdf8' },
  { label: 'Curto Esportivo', accent: '#2dd4bf' },
  { label: 'Cachos Volumosos', accent: '#fb923c' },
  { label: 'Trança Lateral', accent: '#34d399' },
  { label: 'Longo Liso', accent: '#818cf8' },
  { label: 'Corte Bob', accent: '#fb7185' },
  { label: 'Franja Longa', accent: '#c084fc' },
  { label: 'Coque Duplo', accent: '#f59e0b' },
  { label: 'Ondulado Curto', accent: '#38bdf8' },
];

export const MALE_HEAD_STYLES: HeroHeadStyleDef[] = MALE_HEAD_DESCRIPTORS.map(
  (desc, idx) => {
    const num = idx + 1;
    const padded = String(num).padStart(2, '0');
    return {
      id: `male_${padded}`,
      number: num,
      name: `Cabeça M${num} · ${desc.label}`,
      shortName: `M${padded} · ${desc.label}`,
      gender: 'male',
      atlasKey: getHeroHeadAtlasKey('male'),
      atlasRow: idx,
      accentHex: desc.accent,
      hint: `Linha ${num} do Atlas Masculino (15 poses: 8 direções, combate, dano e caído). Livre para qualquer profissão masculina.`,
    };
  },
);

export const FEMALE_HEAD_STYLES: HeroHeadStyleDef[] = FEMALE_HEAD_DESCRIPTORS.map(
  (desc, idx) => {
    const num = idx + 1;
    const padded = String(num).padStart(2, '0');
    return {
      id: `female_${padded}`,
      number: num,
      name: `Cabeça F${num} · ${desc.label}`,
      shortName: `F${padded} · ${desc.label}`,
      gender: 'female',
      atlasKey: getHeroHeadAtlasKey('female'),
      atlasRow: idx,
      accentHex: desc.accent,
      hint: `Linha ${num} do Atlas Feminino (15 poses ou PNG individual). Livre para qualquer profissão feminina.`,
    };
  },
);

export const HERO_HEAD_STYLES: HeroHeadStyleDef[] = [
  ...MALE_HEAD_STYLES,
  ...FEMALE_HEAD_STYLES,
];

const HEAD_STYLE_BY_ID = new Map<string, HeroHeadStyleDef>(
  HERO_HEAD_STYLES.map((h) => [h.id, h]),
);

export function getHeroHeadStyleById(headId?: string): HeroHeadStyleDef | undefined {
  if (!headId || headId === 'none') return undefined;
  return HEAD_STYLE_BY_ID.get(headId);
}

export function getHeroHeadStylesForGender(gender: HeroGender): HeroHeadStyleDef[] {
  return gender === 'female' ? FEMALE_HEAD_STYLES : MALE_HEAD_STYLES;
}

export function pickRandomHeroHeadId(
  gender: HeroGender = 'male',
  rng: () => number = Math.random,
): string {
  const pool = getHeroHeadStylesForGender(gender);
  const idx = Math.floor(Math.max(0, Math.min(0.999999, rng())) * pool.length);
  return pool[idx]?.id ?? pool[0].id;
}

export function pickDeterministicHeroHeadId(
  gender: HeroGender = 'male',
  seed = '',
): string {
  const pool = getHeroHeadStylesForGender(gender);
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const idx = Math.abs(hash) % pool.length;
  return pool[idx]?.id ?? pool[0].id;
}
