import { CONSUMABLE_CATALOG, CONSUMABLE_ORDER } from './backpack';
import { ELEMENT_META, ELEMENT_ORDER, WEATHER_META } from './elements';
import {
  AMULET_ORDER,
  AMULETS,
  ARMOR_ORDER,
  ARMORS,
  EQUIPMENT_SET_ORDER,
  EQUIPMENT_SETS,
  HELMETS,
  MAIN_HAND_ORDER,
  MAIN_HAND_WEAPONS,
  OFF_HAND_ITEMS,
  OFF_HAND_ORDER,
  RING_ORDER,
  RINGS,
} from './equipment';
import {
  ACTIVE_BESTIARY_FAMILIES,
  MONSTER_FAMILIES,
  MONSTER_SUBCLASSES,
} from './monsters';
import { PROFESSION_DEFINITIONS, PROFESSION_ORDER } from './professions';
import { RACE_DEFINITIONS, RACE_ORDER } from './races';
import {
  RELOAD_PA_SKILL,
  SKILL_TREES,
  UNIVERSAL_MANEUVERS,
} from './skillTree';
import {
  ArenaBiome,
  ConsumableId,
  ElementType,
  EquipmentSlotKey,
  HelmetId,
  HeroGender,
  MonsterSubclassId,
  ProfessionId,
  WeatherType,
} from './types';
import { getSpriteMetaUrl, SpriteSheetMode } from './spriteSheetAnalyzer';
import {
  BUILTIN_ACOLYTE_MALE_URL,
  BUILTIN_ARCHER_MALE_URL,
  BUILTIN_GUNSLINGER_MALE_URL,
  BUILTIN_HEADS_MALE_ATLAS_URL,
  BUILTIN_MAGE_MALE_URL,
  BUILTIN_MERCHANT_MALE_URL,
  BUILTIN_SWORDSMAN_FEMALE_URL,
  BUILTIN_SWORDSMAN_MALE_URL,
  BUILTIN_TAEKWON_MALE_URL,
  BUILTIN_THIEF_MALE_URL,
  FEMALE_HEAD_STYLES,
  getHeroHeadAtlasKey,
  getHeroHeadStyleById,
  getHeroHeadStylesForGender,
  HERO_HEAD_STYLES,
  HeroHeadStyleDef,
  MALE_HEAD_STYLES,
  pickDeterministicHeroHeadId,
  pickRandomHeroHeadId,
} from './heroHeads';

export {
  BUILTIN_ACOLYTE_MALE_URL,
  BUILTIN_ARCHER_MALE_URL,
  BUILTIN_GUNSLINGER_MALE_URL,
  BUILTIN_HEADS_MALE_ATLAS_URL,
  BUILTIN_MAGE_MALE_URL,
  BUILTIN_MERCHANT_MALE_URL,
  BUILTIN_SWORDSMAN_FEMALE_URL,
  BUILTIN_SWORDSMAN_MALE_URL,
  BUILTIN_TAEKWON_MALE_URL,
  BUILTIN_THIEF_MALE_URL,
  FEMALE_HEAD_STYLES,
  getHeroHeadAtlasKey,
  getHeroHeadStyleById,
  getHeroHeadStylesForGender,
  HERO_HEAD_STYLES,
  MALE_HEAD_STYLES,
  pickDeterministicHeroHeadId,
  pickRandomHeroHeadId,
};
export type { HeroHeadStyleDef };

export const BUILTIN_MONSTER_URLS: Partial<Record<MonsterSubclassId, string>> = {
  fabre: '/assets/aistudio/PC___Computer_-_Ragnarok_Online_-_Enemies_-_Fabre_38810525.png',
  poring:
    '/assets/aistudio/PC___Computer_-_Ragnarok_Online_-_Enemies_-_Poring__Santa_Poring____Angeling_548c9cc0.png',
  angeling:
    '/assets/aistudio/PC___Computer_-_Ragnarok_Online_-_Enemies_-_Poring__Santa_Poring____Angeling_548c9cc0.png#angeling',
  lunatico: '/assets/aistudio/PC___Computer_-_Ragnarok_Online_-_Enemies_-_Lunatic_513a681a.png',
  pupa: '/assets/aistudio/PC___Computer_-_Ragnarok_Online_-_Enemies_-_Pupa_e2ce3c04.png',
  chonchon:
    '/assets/aistudio/PC___Computer_-_Ragnarok_Online_-_Enemies_-_Chonchon_1a3bfc1e.png#winged',
  rocker: '/assets/aistudio/PC___Computer_-_Ragnarok_Online_-_Enemies_-_Rocker_b35f59cb.png',
  mandragora:
    '/assets/aistudio/PC___Computer_-_Ragnarok_Online_-_Enemies_-_Mandragora_978af73b.png',
  besouro_ladrao_dourado: '/assets/aistudio/GOLDEN_THIEFBUG_f4d76509.png',
  sapo_rodda: '/assets/aistudio/RODA_FROG_82c7de38.png',
  sapo_thara:
    '/assets/aistudio/PC___Computer_-_Ragnarok_Online_-_Enemies_-_Roda_Frog_5727c28b.png#thara',
  besouro_ladrao: '/assets/aistudio/THIEFBUG_5ffdaaca.png',
};

export type SpriteCategoryId =
  | 'heroes_npcs'
  | 'monsters'
  | 'equipment'
  | 'skills_world';

export interface SpriteCatalogEntry {
  key: string;
  id: string;
  name: string;
  category: SpriteCategoryId;
  subcategory: string;
  publicPath: string; // relative to /public, e.g. 'sprites/monsters/poring.png'
  /** Optional metadata JSON sidecar path relative to /public, e.g. 'sprites/heroes/swordsman_male.meta.json' */
  metaPath?: string;
  builtinUrl?: string; // optional pre-bundled asset URL already available in the project
  recommendedSize: string; // e.g. '128×128' or 'Grade Fixa 8 Linhas + *.meta.json'
  aspect: 'square' | 'wide';
  usageHint: string;
  accentHex?: string;
  tags?: string[];
  /** True for entities rendered as 2.5D billboards on the 3D arena */
  isBillboard?: boolean;
  /** How the auto-slicer should interpret this sprite sheet */
  sheetMode?: SpriteSheetMode;
  /** Optional parent multi-row atlas key (e.g. hero_head_atlas:male) */
  atlasKey?: string;
  /** Row index inside parent multi-row head atlas (0-based) */
  atlasRow?: number;
  /** True for parent multi-row atlas entries */
  isAtlas?: boolean;
  /** Footprint scale hint for 2.5D preview */
  footprintSize?: 1 | 2 | 3;
}

export { getSpriteMetaUrl };

export const SPRITE_CATEGORY_META: Record<
  SpriteCategoryId,
  { label: string; shortLabel: string; description: string; accentHex: string }
> = {
  heroes_npcs: {
    label: 'Heróis, Retratos & NPCs',
    shortLabel: 'Heróis & NPCs',
    description:
      'Sprites 2.5D das 8 profissões, retratos de menu/iniciativa, emblemas raciais e NPCs de vila e contratos.',
    accentHex: '#38bdf8',
  },
  monsters: {
    label: 'Monstros, Chefes MVPs & Invocações',
    shortLabel: 'Monstros & MVPs',
    description:
      'Todas as criaturas do Bestiário (Prontera, Esgotos, Payon, Sograt, Lotes 1–4), invocações exclusivas e MVPs.',
    accentHex: '#f43f5e',
  },
  equipment: {
    label: 'Equipamentos, Conjuntos & Consumíveis',
    shortLabel: 'Equipamentos',
    description:
      'Ícones 64×64 de armas, escudos, armaduras, capacetes, anéis, amuletos, conjuntos, consumíveis e materiais de refino.',
    accentHex: '#f59e0b',
  },
  skills_world: {
    label: 'Habilidades, Status, Biomas & Objetos',
    shortLabel: 'Skills & Mundo',
    description:
      'Ícones das 57 habilidades de profissão, manobras universais, status, elementos, climas, biomas e objetos de arena.',
    accentHex: '#a855f7',
  },
};

export const SPRITE_CATEGORY_ORDER: SpriteCategoryId[] = [
  'heroes_npcs',
  'monsters',
  'equipment',
  'skills_world',
];

const ELEMENT_SLUGS: Record<ElementType, string> = {
  Neutro: 'neutro',
  Fogo: 'fogo',
  Água: 'agua',
  Vento: 'vento',
  Terra: 'terra',
  Sagrado: 'sagrado',
  Sombrio: 'sombrio',
};

export function getHeroBodySpriteKey(
  profession: ProfessionId | string,
  gender: HeroGender = 'male',
): string {
  return `hero_body:${profession}:${gender}`;
}

export function getHeroHeadSpriteKey(headId: string): string {
  return `hero_head:${headId}`;
}

export function getHeroSpriteKey(
  profession: ProfessionId | string,
  gender: HeroGender = 'male',
): string {
  return getHeroBodySpriteKey(profession, gender);
}

export function getHeroPortraitKey(profession: ProfessionId | string): string {
  return `hero_portrait:${profession}`;
}

export function getRaceSpriteKey(raceId: string): string {
  return `race:${raceId}`;
}

export function getNpcSpriteKey(npcId: string): string {
  return `npc:${npcId}`;
}

export function getMonsterSpriteKey(subclassId: MonsterSubclassId | string): string {
  return `monster:${subclassId}`;
}

export function getEquipmentSpriteKey(
  slot: EquipmentSlotKey,
  itemId: string,
): string {
  if (slot === 'mainHand') return `equip_weapon:${itemId}`;
  if (slot === 'offHand') return `equip_offhand:${itemId}`;
  if (slot === 'armor') return `equip_armor:${itemId}`;
  if (slot === 'helmet') return `equip_helmet:${itemId}`;
  if (slot === 'ring') return `equip_ring:${itemId}`;
  return `equip_amulet:${itemId}`;
}

export function getEquipmentSetSpriteKey(setId: string): string {
  return `equip_set:${setId}`;
}

export function getConsumableSpriteKey(consumableId: ConsumableId | string): string {
  return `consumable:${consumableId}`;
}

export function getSkillSpriteKey(skillId: string): string {
  return `skill:${skillId}`;
}

export function getStatusSpriteKey(statusId: string): string {
  return `status:${statusId}`;
}

export function getElementSpriteKey(element: ElementType): string {
  return `element:${ELEMENT_SLUGS[element] ?? 'neutro'}`;
}

export function getBiomeSpriteKey(biome: ArenaBiome): string {
  return `biome:${biome}`;
}

const NPC_ENTRIES: Array<{
  id: string;
  name: string;
  hint: string;
  accentHex: string;
}> = [
  {
    id: 'blacksmith',
    name: 'Ferreiro & Mestre de Refino',
    hint: 'Retrato/NPC da Forja, Refino (+1 a +10) e Imbuição Elemental.',
    accentHex: '#f97316',
  },
  {
    id: 'merchant_npc',
    name: 'Mercador da Guilda',
    hint: 'Retrato/NPC do Mercado de Suprimentos, Armas e Consumíveis.',
    accentHex: '#eab308',
  },
  {
    id: 'healer_npc',
    name: 'Curandeira / Sacerdotisa',
    hint: 'Retrato/NPC do Santuário de Cura e Purificação nos Hubs.',
    accentHex: '#f43f5e',
  },
  {
    id: 'guild_master',
    name: 'Mestre da Guilda / Recrutador',
    hint: 'Retrato/NPC de Recrutamento, Contratos e Taverna.',
    accentHex: '#38bdf8',
  },
  {
    id: 'storage_keeper',
    name: 'Guardiã Kafra / Baú Espiritual',
    hint: 'Retrato/NPC do Armazém de Legado e Baú Espiritual.',
    accentHex: '#a855f7',
  },
  {
    id: 'captive_escort',
    name: 'Refém / Prisioneiro (Resgate)',
    hint: 'Sprite 2.5D e retrato para contratos de Resgate na arena.',
    accentHex: '#34d399',
  },
  {
    id: 'escort_vip',
    name: 'Mensageiro / Aliado de Escolta',
    hint: 'Sprite 2.5D e retrato para missões de Escolta.',
    accentHex: '#60a5fa',
  },
];

const MISC_PROGRESSION_ITEMS: Array<{
  id: string;
  name: string;
  hint: string;
  accentHex: string;
}> = [
  {
    id: 'oridecon',
    name: 'Oridecon (Minério de Armas)',
    hint: 'Material de refino para armas principais.',
    accentHex: '#fb923c',
  },
  {
    id: 'elunium',
    name: 'Elunium (Minério de Armaduras)',
    hint: 'Material de refino para armaduras, escudos e elmos.',
    accentHex: '#38bdf8',
  },
  {
    id: 'glory_shard',
    name: 'Fragmento de Glória',
    hint: 'Moeda permanente de evolução da Vila.',
    accentHex: '#fbbf24',
  },
  {
    id: 'skill_manual',
    name: 'Manual de Técnica',
    hint: 'Concede +1 Ponto de Habilidade para um herói.',
    accentHex: '#c084fc',
  },
  {
    id: 'extraction_cargo',
    name: 'Carga de Extração',
    hint: 'Volume especial coletado em contratos de Extração.',
    accentHex: '#34d399',
  },
];

const STATUS_ENTRIES: Array<{
  id: string;
  name: string;
  group: 'Debuff' | 'Buff';
  accentHex: string;
}> = [
  { id: 'paralyzed', name: 'Paralisado', group: 'Debuff', accentHex: '#facc15' },
  { id: 'petrified', name: 'Petrificado', group: 'Debuff', accentHex: '#94a3b8' },
  { id: 'stunned', name: 'Atordoado', group: 'Debuff', accentHex: '#fbbf24' },
  { id: 'blind', name: 'Cego', group: 'Debuff', accentHex: '#64748b' },
  { id: 'rooted', name: 'Enraizado', group: 'Debuff', accentHex: '#65a30d' },
  { id: 'slowed', name: 'Lento', group: 'Debuff', accentHex: '#38bdf8' },
  { id: 'poisoned', name: 'Envenenado', group: 'Debuff', accentHex: '#a855f7' },
  { id: 'bleeding', name: 'Sangramento', group: 'Debuff', accentHex: '#ef4444' },
  { id: 'feared', name: 'Amedrontado', group: 'Debuff', accentHex: '#c084fc' },
  { id: 'prone', name: 'Caído', group: 'Debuff', accentHex: '#f97316' },
  { id: 'silenced', name: 'Silenciado', group: 'Debuff', accentHex: '#818cf8' },
  { id: 'asleep', name: 'Adormecido', group: 'Debuff', accentHex: '#60a5fa' },
  { id: 'burning', name: 'Queimadura', group: 'Debuff', accentHex: '#fb923c' },
  { id: 'rot', name: 'Podre (-50% Cura)', group: 'Debuff', accentHex: '#84cc16' },
  { id: 'taunted', name: 'Provocado', group: 'Debuff', accentHex: '#f43f5e' },
  { id: 'endure', name: 'Vigor (Imune CC)', group: 'Buff', accentHex: '#3b82f6' },
  { id: 'hidden', name: 'Esconderijo / Oculto', group: 'Buff', accentHex: '#a78bfa' },
  { id: 'blessing', name: 'Bênção', group: 'Buff', accentHex: '#fde047' },
  { id: 'agi_up', name: 'Aumentar Agilidade', group: 'Buff', accentHex: '#34d399' },
  { id: 'energy_coat', name: 'Escudo Mágico', group: 'Buff', accentHex: '#06b6d4' },
  { id: 'pneuma', name: 'Escudo Sagrado (Pneuma)', group: 'Buff', accentHex: '#fef08a' },
];

const BIOME_ENTRIES: Array<{
  id: ArenaBiome;
  name: string;
  accentHex: string;
}> = [
  { id: 'prontera_meadow', name: 'Prado de Prontera', accentHex: '#84cc16' },
  { id: 'prontera_woods', name: 'Mata Fechada de Prontera', accentHex: '#10b981' },
  { id: 'prontera_sewers', name: 'Esgotos de Prontera', accentHex: '#14b8a6' },
  { id: 'climax_sanctuary', name: 'Santuário Celestial (Angeling)', accentHex: '#fde047' },
  { id: 'climax_profane', name: 'Altar Profano (Deviling)', accentHex: '#c084fc' },
  { id: 'payon_fields', name: 'Arredores de Payon', accentHex: '#22c55e' },
  { id: 'payon_clearing', name: 'Clareira Ancestral de Payon', accentHex: '#4ade80' },
  { id: 'payon_cave', name: 'Caverna de Payon', accentHex: '#8b5cf6' },
  { id: 'payon_temple', name: 'Templo Antigo de Payon', accentHex: '#f59e0b' },
  { id: 'default', name: 'Salão de Pedra Clássico', accentHex: '#d97706' },
  { id: 'forest', name: 'Floresta Suspensa', accentHex: '#10b981' },
  { id: 'cavern', name: 'Cripta Subterrânea', accentHex: '#7c3aed' },
  { id: 'snow', name: 'Pináculo Gelado', accentHex: '#38bdf8' },
  { id: 'volcanic', name: 'Forja Vulcânica / Sograt', accentHex: '#f97316' },
];

const MAP_PROP_ENTRIES: Array<{
  id: string;
  name: string;
  hint: string;
  accentHex: string;
}> = [
  { id: 'explosive_barrel', name: 'Barril Explosivo', hint: 'Obstáculo detonável em área 3×3.', accentHex: '#ef4444' },
  { id: 'barrel', name: 'Barril de Madeira', hint: 'Meia cobertura destrutível.', accentHex: '#d97706' },
  { id: 'crate', name: 'Caixote de Suprimentos', hint: 'Meia cobertura de madeira.', accentHex: '#b45309' },
  { id: 'hay_bale', name: 'Fardo de Feno', hint: 'Meia cobertura inflamável.', accentHex: '#eab308' },
  { id: 'cart', name: 'Carroça de Madeira', hint: 'Cobertura tática em estrada.', accentHex: '#a16207' },
  { id: 'pillar', name: 'Pilar / Coluna', hint: 'Cobertura total e bloqueio de visão.', accentHex: '#94a3b8' },
  { id: 'pit', name: 'Fosso de Espinhos', hint: 'Armadilha de terreno para empurrões.', accentHex: '#dc2626' },
  { id: 'water_canal', name: 'Canal de Água / Esgoto', hint: 'Terreno aquático atravessável por voadores/anfíbios.', accentHex: '#0ea5e9' },
  { id: 'rescue_cage', name: 'Jaula de Resgate', hint: 'Objetivo de contratos de Resgate.', accentHex: '#34d399' },
  { id: 'extraction_chest', name: 'Baú de Extração', hint: 'Objetivo de coleta em contratos de Extração.', accentHex: '#fbbf24' },
  { id: 'sabotage_core', name: 'Núcleo / Objetivo de Sabotagem', hint: 'Alvo estrutural de contratos de Sabotagem.', accentHex: '#f97316' },
  { id: 'brazier_holy', name: 'Braseiro Sagrado / Espiritual', hint: 'Ornamento luminoso de santuários e templos.', accentHex: '#fde047' },
  { id: 'brazier_dark', name: 'Braseiro Profano', hint: 'Ornamento sombrio de criptas e altares.', accentHex: '#a855f7' },
  { id: 'sacred_barrier', name: 'Barreira de Luz (Pneuma)', hint: 'Efeito de terreno que bloqueia ataques à distância.', accentHex: '#fef08a' },
];

let _cachedCatalog: SpriteCatalogEntry[] | null = null;
let _cachedByKey: Map<string, SpriteCatalogEntry> | null = null;

export function getFullSpriteCatalog(): SpriteCatalogEntry[] {
  if (_cachedCatalog) return _cachedCatalog;

  const entries: SpriteCatalogEntry[] = [];

  // 1. HEROES (MALE/FEMALE BODIES, HEAD/HAIR GALLERY, PORTRAITS, RACES & NPCS)
  for (const profId of PROFESSION_ORDER) {
    const prof = PROFESSION_DEFINITIONS[profId];
    const isSwordsman = profId === 'swordsman';
    const isAcolyte = profId === 'acolyte';
    const isMage = profId === 'mage';
    const isArcher = profId === 'archer';
    const isGunslinger = profId === 'gunslinger';
    const isMerchant = profId === 'merchant';
    const isTaekwon = profId === 'taekwon';
    const isThief = profId === 'thief';
    entries.push({
      key: getHeroBodySpriteKey(profId, 'male'),
      id: `${profId}_male`,
      name: `${prof.name} · Corpo Masculino`,
      category: 'heroes_npcs',
      subcategory: 'Heróis · Corpo Masculino',
      publicPath: `sprites/heroes/${profId}_male.png`,
      metaPath: `sprites/heroes/${profId}_male.meta.json`,
      builtinUrl: isSwordsman
        ? BUILTIN_SWORDSMAN_MALE_URL
        : isAcolyte
          ? BUILTIN_ACOLYTE_MALE_URL
          : isMage
            ? BUILTIN_MAGE_MALE_URL
            : isArcher
              ? BUILTIN_ARCHER_MALE_URL
              : isGunslinger
                ? BUILTIN_GUNSLINGER_MALE_URL
                : isMerchant
                  ? BUILTIN_MERCHANT_MALE_URL
                  : isTaekwon
                    ? BUILTIN_TAEKWON_MALE_URL
                    : isThief
                      ? BUILTIN_THIEF_MALE_URL
                      : undefined,
      recommendedSize: 'Grade Fixa 8 Linhas + *.meta.json (PNG RGBA)',
      aspect: 'square',
      usageHint: `Contrato oficial hero_body: 8 linhas em grade fixa na ordem estrita [S, SW, W, NW, N] (SE/E/NE via flipX), Hurt/Dead com último frame deitado (w/h >= 1.12) e *.meta.json opcional. ${prof.subtitle}.`,
      accentHex: prof.colorHex,
      tags: ['2.5D', 'Corpo M', 'Sheet Animada', prof.defaultElement],
      isBillboard: true,
      sheetMode: 'body',
      footprintSize: 1,
    });
    entries.push({
      key: getHeroBodySpriteKey(profId, 'female'),
      id: `${profId}_female`,
      name: `${prof.name} · Corpo Feminino`,
      category: 'heroes_npcs',
      subcategory: 'Heróis · Corpo Feminino',
      publicPath: `sprites/heroes/${profId}_female.png`,
      metaPath: `sprites/heroes/${profId}_female.meta.json`,
      builtinUrl: isSwordsman ? BUILTIN_SWORDSMAN_FEMALE_URL : undefined,
      recommendedSize: 'Grade Fixa 8 Linhas + *.meta.json (PNG RGBA)',
      aspect: 'square',
      usageHint: `Contrato oficial hero_body feminino: 8 linhas em grade fixa [S, SW, W, NW, N] (SE/E/NE via flipX), Hurt/Dead deitado (w/h >= 1.12) e *.meta.json opcional. ${prof.subtitle}.`,
      accentHex: prof.colorHex,
      tags: ['2.5D', 'Corpo F', 'Sheet Animada', prof.defaultElement],
      isBillboard: true,
      sheetMode: 'body',
      footprintSize: 1,
    });
    entries.push({
      key: getHeroPortraitKey(profId),
      id: `portrait_${profId}`,
      name: `${prof.name} (Retrato Opcional)`,
      category: 'heroes_npcs',
      subcategory: 'Heróis · Retratos',
      publicPath: `sprites/portraits/${profId}.png`,
      recommendedSize: '128×128',
      aspect: 'square',
      usageHint: `Opcional: substitui o recorte automático Corpo+Cabeça na Barra de Iniciativa, ActionDock e Paperdoll.`,
      accentHex: prof.colorHex,
      tags: ['Retrato', 'HUD'],
    });
  }

  // Multi-row Head Atlases (Male builtin + Female uploadable)
  entries.push({
    key: getHeroHeadAtlasKey('male'),
    id: 'heads_male_atlas',
    name: 'Atlas de Cabeças Masculinas (19 Estilos)',
    category: 'heroes_npcs',
    subcategory: 'Heróis · Atlas de Cabeças',
    publicPath: 'sprites/heads/heads_male_atlas.png',
    metaPath: 'sprites/heads/heads_male_atlas.meta.json',
    builtinUrl: BUILTIN_HEADS_MALE_ATLAS_URL,
    recommendedSize: 'Atlas Multi-linha 15 cols/linha + *.meta.json',
    aspect: 'square',
    usageHint:
      'Atlas multi-linha com *.meta.json (15 quadros/linha: 0..4=[S,SW,W,NW,N], 5..8=sit/hit, 9..12=combat/atk, 13..14=dead; SE/E/NE via flipX) ou faixas avulsas head_strip_15 em public/sprites/heads/male_{id}.png.',
    accentHex: '#38bdf8',
    tags: ['Atlas', '19 Estilos', 'Masculino', '2.5D'],
    isBillboard: true,
    isAtlas: true,
    sheetMode: 'head',
    atlasRow: 0,
    footprintSize: 1,
  });

  entries.push({
    key: getHeroHeadAtlasKey('female'),
    id: 'heads_female_atlas',
    name: 'Atlas de Cabeças Femininas (Multi-linha)',
    category: 'heroes_npcs',
    subcategory: 'Heróis · Atlas de Cabeças',
    publicPath: 'sprites/heads/heads_female_atlas.png',
    metaPath: 'sprites/heads/heads_female_atlas.meta.json',
    recommendedSize: 'Atlas Multi-linha 15 cols/linha + *.meta.json',
    aspect: 'square',
    usageHint:
      'Atlas feminino com *.meta.json (15 quadros/linha ou grade regular [S,SW,W,NW,N], SE/E/NE via flipX) ou faixas avulsas head_strip_15 em public/sprites/heads/female_{id}.png.',
    accentHex: '#f472b6',
    tags: ['Atlas', 'Multi-linha', 'Feminino', '2.5D'],
    isBillboard: true,
    isAtlas: true,
    sheetMode: 'head',
    atlasRow: 0,
    footprintSize: 1,
  });

  for (const head of HERO_HEAD_STYLES) {
    entries.push({
      key: getHeroHeadSpriteKey(head.id),
      id: `head_${head.id}`,
      name: head.name,
      category: 'heroes_npcs',
      subcategory:
        head.gender === 'male'
          ? 'Heróis · Cabeças Masculinas'
          : 'Heróis · Cabeças Femininas',
      publicPath: `sprites/heads/${head.id}.png`,
      metaPath: `sprites/heads/${head.id}.meta.json`,
      recommendedSize: 'Faixa 1×15 (head_strip_15) + *.meta.json',
      aspect: 'square',
      usageHint: `${head.hint} Contrato determinístico head_strip_15 (1×15, slots 0..14) via public/sprites/heads/${head.id}.meta.json com âncoras explícitas (skullTopRatio/headScale/headOffsetX/Y) ou herança do atlas multi-linha.`,
      accentHex: head.accentHex,
      tags: ['Cabeça', '1×15', head.gender === 'male' ? 'Masculino' : 'Feminino', '2.5D'],
      isBillboard: true,
      sheetMode: 'head',
      atlasKey: head.atlasKey,
      atlasRow: head.atlasRow,
      footprintSize: 1,
    });
  }

  for (const raceId of RACE_ORDER) {
    const race = RACE_DEFINITIONS[raceId];
    entries.push({
      key: getRaceSpriteKey(raceId),
      id: `race_${raceId}`,
      name: `Emblema Racial: ${race.name}`,
      category: 'heroes_npcs',
      subcategory: 'Raças',
      publicPath: `sprites/races/${raceId}.png`,
      recommendedSize: '64×64',
      aspect: 'square',
      usageHint: `Ícone racial (${race.attrSummary}) exibido na ficha do herói e recrutamento.`,
      accentHex: '#60a5fa',
      tags: ['Raça', race.shortTag],
    });
  }

  for (const npc of NPC_ENTRIES) {
    entries.push({
      key: getNpcSpriteKey(npc.id),
      id: npc.id,
      name: npc.name,
      category: 'heroes_npcs',
      subcategory: 'NPCs & Vila',
      publicPath: `sprites/npcs/${npc.id}.png`,
      recommendedSize: '128×128',
      aspect: 'square',
      usageHint: npc.hint,
      accentHex: npc.accentHex,
      tags: ['NPC'],
      isBillboard: npc.id === 'captive_escort' || npc.id === 'escort_vip',
      footprintSize: 1,
    });
  }

  // 2. MONSTERS, MVPS & SUMMONS (Deduplicated across active bestiary families + exclusive summons)
  const seenMonsters = new Set<string>();
  const orderedMonsterPairs: Array<{
    subId: MonsterSubclassId;
    familyName: string;
    familyColor: string;
  }> = [];

  for (const famId of ACTIVE_BESTIARY_FAMILIES) {
    const fam = MONSTER_FAMILIES[famId];
    if (!fam) continue;
    for (const subId of fam.subclasses) {
      if (seenMonsters.has(subId)) continue;
      if (!MONSTER_SUBCLASSES[subId]) continue;
      seenMonsters.add(subId);
      orderedMonsterPairs.push({
        subId,
        familyName: fam.name,
        familyColor: fam.colorHex,
      });
    }
  }

  // Include exclusive summon subclasses from Bestiary if not listed directly in family arrays
  const extraSummonIds: MonsterSubclassId[] = [
    'senhor_orc_guardiao',
    'senhora_orc_guardia',
  ];
  for (const subId of extraSummonIds) {
    if (!seenMonsters.has(subId) && MONSTER_SUBCLASSES[subId]) {
      seenMonsters.add(subId);
      orderedMonsterPairs.push({
        subId,
        familyName: 'Invocações Exclusivas',
        familyColor: '#f59e0b',
      });
    }
  }

  for (const { subId, familyName, familyColor } of orderedMonsterPairs) {
    const sub = MONSTER_SUBCLASSES[subId];
    const fp: 1 | 2 | 3 =
      sub.footprintSize === 3 ? 3 : sub.footprintSize === 2 ? 2 : 1;
    const isMvp =
      Boolean(sub.isBoss) ||
      sub.name.toLowerCase().includes('mvp') ||
      sub.name.toLowerCase().includes('angeling') ||
      sub.name.toLowerCase().includes('deviling') ||
      sub.name.toLowerCase().includes('eddga') ||
      sub.name.toLowerCase().includes('flor do luar');
    const sizeLabel = fp === 3 || isMvp ? '256×256' : fp === 2 ? '192×192' : '128×128';
    const tags: string[] = [sub.element, `Nv ${sub.bestiaryLevel ?? 1}`];
    if (isMvp) tags.unshift('MVP / Chefe');
    if (fp === 2) tags.push('Grande 2×2');
    if (fp === 3) tags.push('Enorme 3×3');

    entries.push({
      key: getMonsterSpriteKey(subId),
      id: subId,
      name: sub.name,
      category: 'monsters',
      subcategory: isMvp ? 'Chefes & MVPs' : familyName,
      publicPath: `sprites/monsters/${subId}.png`,
      metaPath: `sprites/monsters/${subId}.meta.json`,
      builtinUrl: BUILTIN_MONSTER_URLS[subId],
      recommendedSize: `${sizeLabel} ou 8 Linhas Rotuladas + *.meta.json`,
      aspect: 'square',
      usageHint: `Folha completa em 8 linhas rotuladas (monster_8row_labeled com títulos filtrados e flip horizontal automático), grade fixa com *.meta.json ou PNG único em 2.5D na arena e Bestiário (${sub.roleBadge}).`,
      accentHex: ELEMENT_META[sub.element]?.colorHex ?? familyColor,
      tags,
      isBillboard: true,
      sheetMode: 'monster',
      footprintSize: fp,
    });
  }

  // 3. EQUIPMENT, SETS & CONSUMABLES
  for (const id of MAIN_HAND_ORDER) {
    const item = MAIN_HAND_WEAPONS[id];
    if (!item) continue;
    entries.push({
      key: getEquipmentSpriteKey('mainHand', id),
      id,
      name: item.name,
      category: 'equipment',
      subcategory: 'Armas Principais',
      publicPath: `sprites/equipment/weapons/${id}.png`,
      recommendedSize: '64×64',
      aspect: 'square',
      usageHint: `${item.damageTypeLabel} · ${item.hands}M · Alc ${item.range}. Ícone de inventário e Paperdoll.`,
      accentHex: item.rarity === 'rare' ? '#38bdf8' : '#f59e0b',
      tags: [item.hands === 2 ? '2 Mãos' : '1 Mão', item.isMagic ? 'Mágica' : 'Física'],
    });
  }

  for (const id of OFF_HAND_ORDER) {
    if (id === 'none') continue;
    const item = OFF_HAND_ITEMS[id];
    if (!item) continue;
    entries.push({
      key: getEquipmentSpriteKey('offHand', id),
      id,
      name: item.name,
      category: 'equipment',
      subcategory: 'Mão Secundária & Escudos',
      publicPath: `sprites/equipment/offhands/${id}.png`,
      recommendedSize: '64×64',
      aspect: 'square',
      usageHint: `${item.category}. Ícone de inventário e Paperdoll.`,
      accentHex: item.isShield ? '#60a5fa' : '#f59e0b',
      tags: [item.category],
    });
  }

  for (const id of ARMOR_ORDER) {
    const item = ARMORS[id];
    if (!item) continue;
    entries.push({
      key: getEquipmentSpriteKey('armor', id),
      id,
      name: item.name,
      category: 'equipment',
      subcategory: 'Armaduras',
      publicPath: `sprites/equipment/armors/${id}.png`,
      recommendedSize: '64×64',
      aspect: 'square',
      usageHint: `${item.category} · RD ${item.physicalRd}/${item.magicRd}. Ícone de inventário e Paperdoll.`,
      accentHex:
        item.armorTier === 'heavy'
          ? '#60a5fa'
          : item.armorTier === 'mystic'
            ? '#a855f7'
            : '#34d399',
      tags: [item.category],
    });
  }

  for (const id of Object.keys(HELMETS) as HelmetId[]) {
    if (id === 'none') continue;
    const item = HELMETS[id];
    if (!item) continue;
    entries.push({
      key: getEquipmentSpriteKey('helmet', id),
      id,
      name: item.name,
      category: 'equipment',
      subcategory: 'Capacetes & Cabeça',
      publicPath: `sprites/equipment/helmets/${id}.png`,
      recommendedSize: '64×64',
      aspect: 'square',
      usageHint: `${item.category}. Ícone de inventário e Paperdoll.`,
      accentHex: '#fbbf24',
      tags: [item.category],
    });
  }

  for (const id of RING_ORDER) {
    if (id === 'none') continue;
    const item = RINGS[id];
    if (!item) continue;
    entries.push({
      key: getEquipmentSpriteKey('ring', id),
      id,
      name: item.name,
      category: 'equipment',
      subcategory: 'Anéis',
      publicPath: `sprites/equipment/rings/${id}.png`,
      recommendedSize: '64×64',
      aspect: 'square',
      usageHint: `Acessório (Anel). Ícone de inventário e Paperdoll.`,
      accentHex: '#34d399',
      tags: ['Anel'],
    });
  }

  for (const id of AMULET_ORDER) {
    if (id === 'none') continue;
    const item = AMULETS[id];
    if (!item) continue;
    entries.push({
      key: getEquipmentSpriteKey('amulet', id),
      id,
      name: item.name,
      category: 'equipment',
      subcategory: 'Amuletos',
      publicPath: `sprites/equipment/amulets/${id}.png`,
      recommendedSize: '64×64',
      aspect: 'square',
      usageHint: `Acessório (Amuleto). Ícone de inventário e Paperdoll.`,
      accentHex: '#c084fc',
      tags: ['Amuleto'],
    });
  }

  for (const setId of EQUIPMENT_SET_ORDER) {
    const setDef = EQUIPMENT_SETS[setId];
    if (!setDef) continue;
    entries.push({
      key: getEquipmentSetSpriteKey(setId),
      id: `set_${setId}`,
      name: `Brasão de Conjunto: ${setDef.name}`,
      category: 'equipment',
      subcategory: 'Conjuntos (Sets)',
      publicPath: `sprites/equipment/sets/${setId}.png`,
      recommendedSize: '64×64',
      aspect: 'square',
      usageHint: `Emblema do conjunto (${setDef.tier2Label}).`,
      accentHex: '#10b981',
      tags: ['Conjunto'],
    });
  }

  for (const cId of CONSUMABLE_ORDER) {
    const cons = CONSUMABLE_CATALOG[cId];
    if (!cons) continue;
    entries.push({
      key: getConsumableSpriteKey(cId),
      id: cId,
      name: cons.name,
      category: 'equipment',
      subcategory: 'Consumíveis',
      publicPath: `sprites/consumables/${cId}.png`,
      recommendedSize: '64×64',
      aspect: 'square',
      usageHint: `${cons.effectText} Exibido na mochila, mercado e ActionDock.`,
      accentHex: '#f43f5e',
      tags: ['Consumível'],
    });
  }

  for (const misc of MISC_PROGRESSION_ITEMS) {
    entries.push({
      key: `misc_item:${misc.id}`,
      id: misc.id,
      name: misc.name,
      category: 'equipment',
      subcategory: 'Materiais & Relíquias',
      publicPath: `sprites/items/${misc.id}.png`,
      recommendedSize: '64×64',
      aspect: 'square',
      usageHint: misc.hint,
      accentHex: misc.accentHex,
      tags: ['Item Especial'],
    });
  }

  // 4. SKILLS, STATUS, ELEMENTS, WEATHER, BIOMES & MAP PROPS
  for (const man of [...UNIVERSAL_MANEUVERS, RELOAD_PA_SKILL]) {
    entries.push({
      key: getSkillSpriteKey(man.id),
      id: man.id,
      name: man.name,
      category: 'skills_world',
      subcategory: 'Manobras Universais',
      publicPath: `sprites/skills/${man.id}.png`,
      recommendedSize: '64×64',
      aspect: 'square',
      usageHint: `Ícone da barra de ações (ActionDock) para manobra universal.`,
      accentHex: '#94a3b8',
      tags: ['Manobra'],
    });
  }

  for (const profId of PROFESSION_ORDER) {
    const prof = PROFESSION_DEFINITIONS[profId];
    const nodes = SKILL_TREES[profId] ?? [];
    for (const node of nodes) {
      entries.push({
        key: getSkillSpriteKey(node.id),
        id: node.id,
        name: `${node.name} (${prof.name})`,
        category: 'skills_world',
        subcategory: `Skills · ${prof.name}`,
        publicPath: `sprites/skills/${node.id}.png`,
        recommendedSize: '64×64',
        aspect: 'square',
        usageHint: `${node.kind === 'passive' ? 'Passiva' : 'Ativa'} · ${node.summary}`,
        accentHex: prof.colorHex,
        tags: [prof.name, node.kind === 'passive' ? 'Passiva' : 'Ativa'],
      });
    }
  }

  for (const st of STATUS_ENTRIES) {
    entries.push({
      key: getStatusSpriteKey(st.id),
      id: `status_${st.id}`,
      name: `Status: ${st.name}`,
      category: 'skills_world',
      subcategory: 'Status & Buffs',
      publicPath: `sprites/status/${st.id}.png`,
      recommendedSize: '48×48',
      aspect: 'square',
      usageHint: `Ícone compacto exibido na ficha tática, iniciativa e barra do herói.`,
      accentHex: st.accentHex,
      tags: [st.group],
    });
  }

  for (const el of ELEMENT_ORDER) {
    const slug = ELEMENT_SLUGS[el];
    const meta = ELEMENT_META[el];
    entries.push({
      key: getElementSpriteKey(el),
      id: `element_${slug}`,
      name: `Elemento: ${meta.label}`,
      category: 'skills_world',
      subcategory: 'Elementos & Climas',
      publicPath: `sprites/elements/${slug}.png`,
      recommendedSize: '48×48',
      aspect: 'square',
      usageHint: `Emblema elemental usado em fraquezas, imbuições e habilidades.`,
      accentHex: meta.colorHex,
      tags: ['Elemento', meta.shortTag],
    });
  }

  for (const wId of Object.keys(WEATHER_META) as WeatherType[]) {
    const meta = WEATHER_META[wId];
    entries.push({
      key: `weather:${wId}`,
      id: `weather_${wId}`,
      name: `Clima: ${meta.name}`,
      category: 'skills_world',
      subcategory: 'Elementos & Climas',
      publicPath: `sprites/weather/${wId}.png`,
      recommendedSize: '48×48',
      aspect: 'square',
      usageHint: meta.desc,
      accentHex: '#38bdf8',
      tags: ['Clima'],
    });
  }

  for (const b of BIOME_ENTRIES) {
    entries.push({
      key: getBiomeSpriteKey(b.id),
      id: `biome_${b.id}`,
      name: `Cenário: ${b.name}`,
      category: 'skills_world',
      subcategory: 'Biomas & Cenários',
      publicPath: `sprites/biomes/${b.id}.png`,
      recommendedSize: '512×256',
      aspect: 'wide',
      usageHint: `Ilustração de banner exibida nos seletores de arena, distritos e andares da Torre.`,
      accentHex: b.accentHex,
      tags: ['Bioma', 'Banner'],
    });
  }

  for (const prop of MAP_PROP_ENTRIES) {
    entries.push({
      key: `prop:${prop.id}`,
      id: `prop_${prop.id}`,
      name: prop.name,
      category: 'skills_world',
      subcategory: 'Objetos de Mapa & Contratos',
      publicPath: `sprites/props/${prop.id}.png`,
      recommendedSize: '96×96',
      aspect: 'square',
      usageHint: prop.hint,
      accentHex: prop.accentHex,
      tags: ['Objeto de Arena'],
    });
  }

  _cachedCatalog = entries;
  _cachedByKey = new Map(entries.map((e) => [e.key, e]));
  return entries;
}

export function getSpriteCatalogEntry(key: string): SpriteCatalogEntry | undefined {
  if (!_cachedByKey) {
    getFullSpriteCatalog();
  }
  return _cachedByKey?.get(key);
}

/**
 * Matches a dropped filename (e.g. "poring.png", "portrait_mage.webp", "mage_fireball.png")
 * to the best matching catalog entry for effortless batch upload.
 */
export function matchFilenameToSpriteEntry(
  filename: string,
): SpriteCatalogEntry | undefined {
  const catalog = getFullSpriteCatalog();
  const normalizedPath = filename.replace(/\\/g, '/').toLowerCase().trim();
  const baseWithExt = normalizedPath.split('/').pop() ?? normalizedPath;
  const stem = baseWithExt
    .replace(/\.meta\.json$/i, '')
    .replace(/\.(png|webp|gif|jpe?g|svg)$/i, '');
  const normalizedNoExt = normalizedPath
    .replace(/\.meta\.json$/i, '')
    .replace(/\.\w+$/, '');

  // 1. Exact relative path match (e.g. "sprites/monsters/poring.png" or "heroes/swordsman_male.meta.json")
  for (const entry of catalog) {
    const p = entry.publicPath.toLowerCase();
    const pWithoutRoot = p.replace(/^sprites\//, '');
    const pNoExt = p.replace(/\.png$/, '');
    const pWithoutRootNoExt = pWithoutRoot.replace(/\.png$/, '');
    if (
      normalizedPath === p ||
      normalizedPath === pWithoutRoot ||
      normalizedPath.endsWith(`/${p}`) ||
      normalizedPath.endsWith(`/${pWithoutRoot}`) ||
      normalizedNoExt === pNoExt ||
      normalizedNoExt === pWithoutRootNoExt
    ) {
      return entry;
    }
  }

  // 2. Normalize classic Ragnarok sheet names like "Swordsman_-_Male.png" -> "swordsman_male"
  const cleanedStem = stem
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');

  // Smart matching for multi-row RO Head Atlas filenames (e.g. "Heads__Male__2.png", "Heads - Female.png")
  if (cleanedStem.includes('head')) {
    if (cleanedStem.includes('female') && !/0?\d{2}$/.test(cleanedStem)) {
      const femaleAtlas = catalog.find((e) => e.key === getHeroHeadAtlasKey('female'));
      if (femaleAtlas) return femaleAtlas;
    }
    if (cleanedStem.includes('male') && !cleanedStem.includes('female') && !/0?\d{2}$/.test(cleanedStem)) {
      const maleAtlas = catalog.find((e) => e.key === getHeroHeadAtlasKey('male'));
      if (maleAtlas) return maleAtlas;
    }
  }

  // Exact entry.id match (e.g. "swordsman_male", "head_male_01", "portrait_swordsman", "poring")
  const byId = catalog.find(
    (e) => e.id.toLowerCase() === stem || e.id.toLowerCase() === cleanedStem,
  );
  if (byId) return byId;

  // 3. Key-style match with underscores (e.g. "monster_poring", "hero_body_swordsman_male", "skill_mage_fireball")
  const byKeyNorm = catalog.find((e) => {
    const kNorm = e.key.toLowerCase().replace(/:/g, '_');
    return kNorm === stem || kNorm === cleanedStem;
  });
  if (byKeyNorm) return byKeyNorm;

  // 4. Filename stem matches the final file basename of publicPath
  const byFileStem = catalog.find((e) => {
    const fileStem = e.publicPath
      .split('/')
      .pop()
      ?.replace(/\.png$/i, '')
      .toLowerCase();
    return fileStem === stem || fileStem === cleanedStem;
  });
  return byFileStem;
}
