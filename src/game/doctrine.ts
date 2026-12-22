import { AI_PERSONA_LIST, AI_PERSONAS, getDefaultPersonaForUnit } from './aiPersonas';
import { resolveProfessionId } from './professions';
import {
  AiPersonaId,
  CombatUnit,
  DoctrineActionFamily,
  DoctrineActionId,
  DoctrineActionStateFilter,
  DoctrineAutoTagId,
  DoctrineComparator,
  DoctrineCompareMetric,
  DoctrineConditionClause,
  DoctrineConditionId,
  DoctrineManualTagId,
  DoctrineMatchPhase,
  DoctrinePreset,
  DoctrineProfile,
  DoctrineQuantifier,
  DoctrineRule,
  DoctrineStance,
  DoctrineStanceIndex,
  DoctrineStatusFilter,
  DoctrineTagId,
  DoctrineTagScope,
  DoctrineTargetPriority,
  DoctrineTransition,
  DoctrineTriggerFamily,
  ProfessionId,
  SkillDefinition,
  UnitCustomizationDraft,
} from './types';

export const DOCTRINE_PRESETS_STORAGE_KEY = 'bastion_grid_doctrine_presets_v2';
export const MAX_RULES_PER_STANCE = 8;
export const MAX_TRANSITIONS = 6;
export const DOCTRINE_HYSTERESIS_PCT = 5;
export const DOCTRINE_COMMITMENT_SEC = 1.0;
export const DOCTRINE_PULSE_SEC = 0.5;

export interface DoctrineOptionMeta<T extends string> {
  id: T;
  label: string;
  shortLabel: string;
  description: string;
  family?: DoctrineTriggerFamily | DoctrineActionFamily;
  hasThreshold?: boolean;
  thresholdLabel?: string;
  thresholdUnit?: string;
  thresholdMin?: number;
  thresholdMax?: number;
  defaultThreshold?: number;
  isHysteresisPct?: boolean;
  hasStatusFilter?: boolean;
  needsSkillId?: boolean;
  hasComparator?: boolean;
  hasQuantifier?: boolean;
  hasTagPicker?: boolean;
  hasCompareMetric?: boolean;
  hasMatchPhase?: boolean;
  hasActionStateFilter?: boolean;
  hasPointCoord?: boolean;
  hasActionTagConfig?: boolean;
  hasActionDistance?: boolean;
  defaultActionDistance?: number;
  targetsAlly?: boolean;
  noTargetNeeded?: boolean;
  canonical?: boolean;
}

// ============================================================================
// Seção 1.2 — 4 Posturas Fixas por Classe (8 classes × 4 posturas)
// ============================================================================

export interface ClassStanceHeader {
  index: DoctrineStanceIndex;
  name: string;
  description: string;
  defaultPmFloorPct: number;
  defaultAction: 'attack_nearest' | 'hold_position' | 'kite_nearest';
}

export const CLASS_STANCE_HEADERS: Record<
  ProfessionId,
  [ClassStanceHeader, ClassStanceHeader, ClassStanceHeader, ClassStanceHeader]
> = {
  swordsman: [
    {
      index: 0,
      name: 'Investida',
      description: 'Avança sobre a linha inimiga aplicando golpes de alto impacto.',
      defaultPmFloorPct: 15,
      defaultAction: 'attack_nearest',
    },
    {
      index: 1,
      name: 'Linha de Frente',
      description: 'Ancora o combate, provoca ameaças e protege aliados frágeis.',
      defaultPmFloorPct: 20,
      defaultAction: 'attack_nearest',
    },
    {
      index: 2,
      name: 'Vigor',
      description: 'Prioriza mitigação, postura defensiva e sustentação prolongada.',
      defaultPmFloorPct: 25,
      defaultAction: 'hold_position',
    },
    {
      index: 3,
      name: 'Recuo',
      description: 'Recua para cobertura e usa consumíveis quando o PV está crítico.',
      defaultPmFloorPct: 0,
      defaultAction: 'kite_nearest',
    },
  ],
  archer: [
    {
      index: 0,
      name: 'Cerco',
      description: 'Mantém posição de tiro elevado ou em cobertura punindo alvos distantes.',
      defaultPmFloorPct: 20,
      defaultAction: 'hold_position',
    },
    {
      index: 1,
      name: 'Reposicionamento',
      description: 'Kita inimigos que se aproximam preservando distância de disparo.',
      defaultPmFloorPct: 15,
      defaultAction: 'kite_nearest',
    },
    {
      index: 2,
      name: 'Foco',
      description: 'Concentra disparos em conjuradores, alvos marcados e elementos vulneráveis.',
      defaultPmFloorPct: 15,
      defaultAction: 'attack_nearest',
    },
    {
      index: 3,
      name: 'Retirada',
      description: 'Desengaja sob pressão severa priorizando sobrevivência e borda segura.',
      defaultPmFloorPct: 0,
      defaultAction: 'kite_nearest',
    },
  ],
  thief: [
    {
      index: 0,
      name: 'Infiltração',
      description: 'Flanqueia a retaguarda caçando inimigos isolados ou conjuradores.',
      defaultPmFloorPct: 20,
      defaultAction: 'attack_nearest',
    },
    {
      index: 1,
      name: 'Execução',
      description: 'Finaliza alvos feridos com ataques rápidos e golpes críticos.',
      defaultPmFloorPct: 10,
      defaultAction: 'attack_nearest',
    },
    {
      index: 2,
      name: 'Veneno',
      description: 'Espalha condições e pune tanques de alta RD com desgaste contínuo.',
      defaultPmFloorPct: 20,
      defaultAction: 'attack_nearest',
    },
    {
      index: 3,
      name: 'Fuga',
      description: 'Rompe contato quando flanqueado ou com vida crítica.',
      defaultPmFloorPct: 0,
      defaultAction: 'kite_nearest',
    },
  ],
  gunslinger: [
    {
      index: 0,
      name: 'Rajada',
      description: 'Dispara sequências rápidas maximizando pressão contínua de fogo.',
      defaultPmFloorPct: 15,
      defaultAction: 'attack_nearest',
    },
    {
      index: 1,
      name: 'Cerco',
      description: 'Usa cobertura e área para controlar aproximações em corredores.',
      defaultPmFloorPct: 20,
      defaultAction: 'hold_position',
    },
    {
      index: 2,
      name: 'Recarga',
      description: 'Recua com segurança para gerenciar posicionamento, PM e buffs de precisão.',
      defaultPmFloorPct: 30,
      defaultAction: 'kite_nearest',
    },
    {
      index: 3,
      name: 'Pânico',
      description: 'Cria espaço imediato contra inimigos colados usando kiting e recuo.',
      defaultPmFloorPct: 0,
      defaultAction: 'kite_nearest',
    },
  ],
  mage: [
    {
      index: 0,
      name: 'Preparação',
      description: 'Busca cobertura, ativa escudo mágico e escolhe fraquezas elementais.',
      defaultPmFloorPct: 30,
      defaultAction: 'hold_position',
    },
    {
      index: 1,
      name: 'Barragem',
      description: 'Descarrega magias em área 3x3 e contra o elemento vulnerável.',
      defaultPmFloorPct: 15,
      defaultAction: 'attack_nearest',
    },
    {
      index: 2,
      name: 'Controle',
      description: 'Interrompe conjurações inimigas e congela/imobiliza ameaças.',
      defaultPmFloorPct: 20,
      defaultAction: 'hold_position',
    },
    {
      index: 3,
      name: 'Fuga',
      description: 'Interrompe a linha de frente inimiga recuando para proteção aliada.',
      defaultPmFloorPct: 0,
      defaultAction: 'kite_nearest',
    },
  ],
  merchant: [
    {
      index: 0,
      name: 'Carga',
      description: 'Empurra a linha de frente e prioriza objetivos e cargas da sala.',
      defaultPmFloorPct: 20,
      defaultAction: 'attack_nearest',
    },
    {
      index: 1,
      name: 'Mammonita',
      description: 'Concentra dano explosivo em elites e inimigos de maior PV.',
      defaultPmFloorPct: 10,
      defaultAction: 'attack_nearest',
    },
    {
      index: 2,
      name: 'Suporte',
      description: 'Distribui buffs, fortalece aliados e administra consumíveis.',
      defaultPmFloorPct: 25,
      defaultAction: 'attack_nearest',
    },
    {
      index: 3,
      name: 'Recuo',
      description: 'Protege o espólio e a própria vida recuando quando ferido.',
      defaultPmFloorPct: 0,
      defaultAction: 'kite_nearest',
    },
  ],
  acolyte: [
    {
      index: 0,
      name: 'Sustentação',
      description: 'Purifica condições, cura aliados feridos e pune Mortos-Vivos.',
      defaultPmFloorPct: 10,
      defaultAction: 'attack_nearest',
    },
    {
      index: 1,
      name: 'Proteção',
      description: 'Mantém Bênção/Agilidade e acompanha aliados sob fogo pesado.',
      defaultPmFloorPct: 25,
      defaultAction: 'hold_position',
    },
    {
      index: 2,
      name: 'Sagrado',
      description: 'Ofensiva sagrada contra alvos Sombrios e elementos vulneráveis.',
      defaultPmFloorPct: 20,
      defaultAction: 'attack_nearest',
    },
    {
      index: 3,
      name: 'Retirada',
      description: 'Preserva o curandeiro fora do alcance corpo a corpo.',
      defaultPmFloorPct: 0,
      defaultAction: 'kite_nearest',
    },
  ],
  taekwon: [
    {
      index: 0,
      name: 'Combo',
      description: 'Encadeia chutes rápidos sobre alvos de menor RD ou feridos.',
      defaultPmFloorPct: 15,
      defaultAction: 'attack_nearest',
    },
    {
      index: 1,
      name: 'Tornado',
      description: 'Pula no meio de agrupamentos 3x3 para aplicar golpes giratórios.',
      defaultPmFloorPct: 20,
      defaultAction: 'attack_nearest',
    },
    {
      index: 2,
      name: 'Esquiva',
      description: 'Reposiciona-se com alta mobilidade evitando cercos e focando isolados.',
      defaultPmFloorPct: 20,
      defaultAction: 'kite_nearest',
    },
    {
      index: 3,
      name: 'Retirada',
      description: 'Usa velocidade para escapar quando o PV cai abaixo do limite seguro.',
      defaultPmFloorPct: 0,
      defaultAction: 'kite_nearest',
    },
  ],
};

// ============================================================================
// Seção 1.3 + Seção 6.6 — Catálogo de 61+ Gatilhos em 15 Famílias
// ============================================================================

export const DOCTRINE_TRIGGER_FAMILY_LABELS: Record<DoctrineTriggerFamily, string> = {
  self: 'Próprio',
  ally: 'Aliado',
  enemy: 'Inimigo',
  engagement: 'Engajamento',
  movement: 'Movimento',
  perception: 'Percepção',
  space: 'Espaço',
  time: 'Tempo',
  state: 'Estado',
  comparison: 'Comparação',
  tag: 'Tag',
  position: 'Posição',
  objective: 'Objetivo',
  economic: 'Econômico',
  fallback: 'Padrão',
};

export const DOCTRINE_COMPARATOR_OPTIONS: Array<{
  id: DoctrineComparator;
  label: string;
  symbol: string;
}> = [
  { id: 'gte', label: 'maior ou igual (≥)', symbol: '≥' },
  { id: 'gt', label: 'maior que (>)', symbol: '>' },
  { id: 'lte', label: 'menor ou igual (≤)', symbol: '≤' },
  { id: 'lt', label: 'menor que (<)', symbol: '<' },
  { id: 'eq', label: 'igual (=)', symbol: '=' },
  { id: 'neq', label: 'diferente (≠)', symbol: '≠' },
  { id: 'between', label: 'entre X e Y', symbol: 'entre' },
];

export const DOCTRINE_QUANTIFIER_OPTIONS: Array<{
  id: DoctrineQuantifier;
  label: string;
  shortLabel: string;
}> = [
  { id: 'at_least_n', label: 'Pelo menos N', shortLabel: '≥' },
  { id: 'all', label: 'Todos', shortLabel: 'Todos' },
  { id: 'any', label: 'Qualquer', shortLabel: 'Qualquer' },
  { id: 'none', label: 'Nenhum', shortLabel: 'Nenhum' },
];

export const DOCTRINE_MANUAL_TAGS: Array<{
  id: DoctrineManualTagId;
  label: string;
  colorClass: string;
}> = [
  { id: 'focus', label: 'Foco', colorClass: 'border-rose-400/60 bg-rose-950/60 text-rose-200' },
  { id: 'threat', label: 'Ameaça', colorClass: 'border-orange-400/60 bg-orange-950/60 text-orange-200' },
  { id: 'protect', label: 'Proteger', colorClass: 'border-sky-400/60 bg-sky-950/60 text-sky-200' },
  { id: 'heal', label: 'Curar', colorClass: 'border-emerald-400/60 bg-emerald-950/60 text-emerald-200' },
  { id: 'isolate', label: 'Isolar', colorClass: 'border-purple-400/60 bg-purple-950/60 text-purple-200' },
  { id: 'priority', label: 'Prioridade', colorClass: 'border-amber-400/60 bg-amber-950/60 text-amber-200' },
  { id: 'danger', label: 'Perigo', colorClass: 'border-red-500/60 bg-red-950/60 text-red-200' },
  { id: 'support', label: 'Apoio', colorClass: 'border-cyan-400/60 bg-cyan-950/60 text-cyan-200' },
];

export const DOCTRINE_AUTO_TAGS: Array<{
  id: DoctrineAutoTagId;
  label: string;
  group: 'Raça' | 'Classe' | 'Elemento' | 'Ação';
}> = [
  { id: 'auto_race_undead', label: 'Morto-Vivo', group: 'Raça' },
  { id: 'auto_race_brute', label: 'Bruto', group: 'Raça' },
  { id: 'auto_race_demon', label: 'Demônio', group: 'Raça' },
  { id: 'auto_race_insect', label: 'Inseto', group: 'Raça' },
  { id: 'auto_race_plant', label: 'Planta', group: 'Raça' },
  { id: 'auto_race_demihuman', label: 'Humanóide', group: 'Raça' },
  { id: 'auto_class_tank', label: 'Tanque', group: 'Classe' },
  { id: 'auto_class_healer', label: 'Curandeiro', group: 'Classe' },
  { id: 'auto_class_mage', label: 'Conjurador', group: 'Classe' },
  { id: 'auto_class_ranged', label: 'À distância', group: 'Classe' },
  { id: 'auto_class_melee', label: 'Corpo a corpo', group: 'Classe' },
  { id: 'auto_elem_fire', label: 'Elemento Fogo', group: 'Elemento' },
  { id: 'auto_elem_water', label: 'Elemento Água', group: 'Elemento' },
  { id: 'auto_elem_wind', label: 'Elemento Vento', group: 'Elemento' },
  { id: 'auto_elem_earth', label: 'Elemento Terra', group: 'Elemento' },
  { id: 'auto_elem_shadow', label: 'Elemento Sombrio', group: 'Elemento' },
  { id: 'auto_elem_holy', label: 'Elemento Sagrado', group: 'Elemento' },
  { id: 'auto_action_casting', label: 'Conjurando', group: 'Ação' },
  { id: 'auto_action_attacking', label: 'Atacando', group: 'Ação' },
  { id: 'auto_action_moving', label: 'Movendo-se', group: 'Ação' },
  { id: 'auto_action_idle', label: 'Parado', group: 'Ação' },
];

export const DOCTRINE_TAG_LABELS: Record<DoctrineTagId, string> = {
  ...Object.fromEntries(DOCTRINE_MANUAL_TAGS.map((t) => [t.id, t.label])),
  ...Object.fromEntries(DOCTRINE_AUTO_TAGS.map((t) => [t.id, t.label])),
} as Record<DoctrineTagId, string>;

export const DOCTRINE_COMPARE_METRIC_OPTIONS: Array<{
  id: DoctrineCompareMetric;
  label: string;
}> = [
  { id: 'hp_pct', label: 'PV (%)' },
  { id: 'pm_pct', label: 'PM (%)' },
  { id: 'distance', label: 'Distância' },
  { id: 'for_stat', label: 'FOR' },
  { id: 'rd', label: 'RD Física' },
  { id: 'flee', label: 'Esquiva' },
  { id: 'atk', label: 'ATQ' },
];

export const DOCTRINE_MATCH_PHASE_OPTIONS: Array<{
  id: DoctrineMatchPhase;
  label: string;
}> = [
  { id: 'early', label: 'Início (0–15s)' },
  { id: 'mid', label: 'Meio (15–35s)' },
  { id: 'late', label: 'Fim (> 35s)' },
];

export const DOCTRINE_ACTION_STATE_OPTIONS: Array<{
  id: DoctrineActionStateFilter;
  label: string;
}> = [
  { id: 'any', label: 'Qualquer ação' },
  { id: 'idle', label: 'Parado' },
  { id: 'moving', label: 'Movendo-se' },
  { id: 'attacking', label: 'Atacando' },
  { id: 'casting', label: 'Conjurando' },
  { id: 'consuming', label: 'Usando item' },
];

export function evaluateNumericComparator(
  actual: number,
  comparator: DoctrineComparator | undefined,
  threshold: number,
  thresholdMax?: number,
): boolean {
  const cmp = comparator ?? 'gte';
  switch (cmp) {
    case 'eq':
      return actual === threshold;
    case 'neq':
      return actual !== threshold;
    case 'gt':
      return actual > threshold;
    case 'lt':
      return actual < threshold;
    case 'gte':
      return actual >= threshold;
    case 'lte':
      return actual <= threshold;
    case 'between': {
      const lo = Math.min(threshold, thresholdMax ?? threshold);
      const hi = Math.max(threshold, thresholdMax ?? threshold);
      return actual >= lo && actual <= hi;
    }
    default:
      return actual >= threshold;
  }
}

export function getUnitAutoTags(unit: CombatUnit): DoctrineAutoTagId[] {
  const tags: DoctrineAutoTagId[] = [];
  const race = String(unit.monsterRace ?? '').toLowerCase();
  if (race.includes('morto') || race.includes('undead')) tags.push('auto_race_undead');
  else if (race.includes('brut') || race.includes('fera') || race.includes('beast')) tags.push('auto_race_brute');
  else if (race.includes('dem')) tags.push('auto_race_demon');
  else if (race.includes('inset') || race.includes('insect')) tags.push('auto_race_insect');
  else if (race.includes('plant')) tags.push('auto_race_plant');
  else tags.push('auto_race_demihuman');

  if (unit.profession === 'swordsman' || unit.profession === 'merchant') tags.push('auto_class_tank');
  if (unit.profession === 'acolyte' || unit.hasHealedInCombat) tags.push('auto_class_healer');
  if (unit.profession === 'mage' || unit.profession === 'acolyte') tags.push('auto_class_mage');
  if (unit.isRangedWeapon || unit.weaponRange > 1) tags.push('auto_class_ranged');
  else tags.push('auto_class_melee');

  if (unit.element === 'Fogo') tags.push('auto_elem_fire');
  else if (unit.element === 'Água') tags.push('auto_elem_water');
  else if (unit.element === 'Vento') tags.push('auto_elem_wind');
  else if (unit.element === 'Terra') tags.push('auto_elem_earth');
  else if (unit.element === 'Sombrio') tags.push('auto_elem_shadow');
  else if (unit.element === 'Sagrado') tags.push('auto_elem_holy');

  if (unit.rt?.casting) tags.push('auto_action_casting');
  else if (unit.rt?.isMoving) tags.push('auto_action_moving');
  else if (unit.rt?.intentKind === 'attack') tags.push('auto_action_attacking');
  else tags.push('auto_action_idle');

  return tags;
}

export function unitHasVisibleTag(
  target: CombatUnit,
  viewer: CombatUnit,
  tagId: DoctrineTagId,
): boolean {
  if (tagId.startsWith('auto_')) {
    return getUnitAutoTags(target).includes(tagId as DoctrineAutoTagId);
  }
  const entries = target.rt?.combatTags ?? [];
  return entries.some(
    (entry) =>
      entry.tagId === tagId &&
      (entry.scope === 'team'
        ? !entry.ownerTeam || entry.ownerTeam === viewer.team
        : entry.ownerUnitId === viewer.id),
  );
}

export const DOCTRINE_STATUS_FILTER_OPTIONS: Array<{
  id: DoctrineStatusFilter;
  label: string;
  group: 'Geral' | 'Debuff' | 'Buff';
}> = [
  { id: 'any', label: 'Qualquer debuff', group: 'Geral' },
  { id: 'any_buff', label: 'Qualquer buff', group: 'Geral' },
  // Debuffs
  { id: 'stunned', label: 'Atordoado', group: 'Debuff' },
  { id: 'blind', label: 'Cegueira', group: 'Debuff' },
  { id: 'bleed', label: 'Sangramento', group: 'Debuff' },
  { id: 'poison', label: 'Veneno', group: 'Debuff' },
  { id: 'frozen', label: 'Congelado', group: 'Debuff' },
  { id: 'petrified', label: 'Petrificado', group: 'Debuff' },
  { id: 'silenced', label: 'Silenciado', group: 'Debuff' },
  { id: 'asleep', label: 'Sono', group: 'Debuff' },
  // Buffs
  { id: 'vigor', label: 'Buff: Vigor', group: 'Buff' },
  { id: 'blessing', label: 'Buff: Bênção', group: 'Buff' },
  { id: 'agi_up', label: 'Buff: Aumentar Agilidade', group: 'Buff' },
  { id: 'magic_shield', label: 'Buff: Escudo Mágico', group: 'Buff' },
  { id: 'concentrate', label: 'Buff: Concentração', group: 'Buff' },
  { id: 'warcry', label: 'Buff: Grito de Guerra', group: 'Buff' },
  { id: 'hidden', label: 'Buff: Esconderijo', group: 'Buff' },
  { id: 'assumptio', label: 'Buff: Assumptio', group: 'Buff' },
  { id: 'temp_imbue', label: 'Buff: Encanto Elemental', group: 'Buff' },
  { id: 'block', label: 'Buff: Bloqueio / Barreira', group: 'Buff' },
  { id: 'reflect', label: 'Buff: Reflexão', group: 'Buff' },
  { id: 'dodge', label: 'Buff: Postura de Esquiva', group: 'Buff' },
  { id: 'assisted', label: 'Buff: Assistência / Cobertura', group: 'Buff' },
];

export const DOCTRINE_CONDITIONS: DoctrineOptionMeta<DoctrineConditionId>[] = [
  // Família Próprio (8)
  {
    id: 'self_hp_below',
    family: 'self',
    canonical: true,
    label: 'Meu PV abaixo de X%',
    shortLabel: 'Meu PV <',
    description: 'Proporção de PV atual (com histerese de +5% para sair).',
    hasThreshold: true,
    isHysteresisPct: true,
    thresholdLabel: 'PV',
    thresholdUnit: '%',
    thresholdMin: 5,
    thresholdMax: 95,
    defaultThreshold: 35,
  },
  {
    id: 'self_pm_below',
    family: 'self',
    canonical: true,
    label: 'Meu PM abaixo de X%',
    shortLabel: 'Meu PM <',
    description: 'Proporção de PM atual (com histerese de +5% para sair).',
    hasThreshold: true,
    isHysteresisPct: true,
    thresholdLabel: 'PM',
    thresholdUnit: '%',
    thresholdMin: 5,
    thresholdMax: 95,
    defaultThreshold: 25,
  },
  {
    id: 'self_has_condition',
    family: 'self',
    canonical: true,
    label: 'Estou sob condição ou buff',
    shortLabel: 'Sob condição/buff',
    description: 'Verifica debuffs (Atordoado, Veneno, etc.) ou buffs ativos (Bênção, Vigor, Aumentar Agilidade, etc.).',
    hasStatusFilter: true,
  },
  {
    id: 'self_cast_interrupted',
    family: 'self',
    canonical: true,
    label: 'Minha conjuração foi interrompida',
    shortLabel: 'Conj. interrompida',
    description: 'Evento recente de interrupção de conjuração (últimos 3 s).',
  },
  {
    id: 'skill_ready',
    family: 'self',
    canonical: true,
    label: 'Meu cooldown está pronto',
    shortLabel: 'Cooldown pronto',
    description: 'Habilidade nomeada (ou qualquer skill ativa) fora de recarga e com PM suficiente.',
    needsSkillId: true,
  },
  {
    id: 'self_flanked',
    family: 'self',
    canonical: true,
    label: 'Estou flanqueado (≥2 adj.)',
    shortLabel: 'Flanqueado',
    description: '2 ou mais inimigos adjacentes ao personagem.',
  },
  {
    id: 'self_in_cover',
    family: 'self',
    canonical: true,
    label: 'Estou em cobertura',
    shortLabel: 'Em cobertura',
    description: 'Adjacente a cobertura parcial ou total.',
  },
  {
    id: 'self_on_high_ground',
    family: 'self',
    canonical: true,
    label: 'Estou no terreno elevado',
    shortLabel: 'Terreno elevado',
    description: 'Posicionado em casela de elevação.',
  },

  // Família Aliado (6)
  {
    id: 'ally_hp_below',
    family: 'ally',
    canonical: true,
    label: 'Aliado abaixo de X% de PV',
    shortLabel: 'Aliado PV <',
    description: 'O aliado mais ferido está abaixo do percentual (histerese +5%).',
    hasThreshold: true,
    isHysteresisPct: true,
    thresholdLabel: 'PV',
    thresholdUnit: '%',
    thresholdMin: 10,
    thresholdMax: 95,
    defaultThreshold: 40,
  },
  {
    id: 'ally_has_condition',
    family: 'ally',
    canonical: true,
    label: 'Aliado sob condição/buff X',
    shortLabel: 'Aliado condição/buff',
    description: 'Aliado(s) vivo(s) afetado(s) pelo debuff ou buff escolhido.',
    hasStatusFilter: true,
    hasQuantifier: true,
  },
  {
    id: 'ally_missing_buff',
    family: 'ally',
    canonical: true,
    label: 'Aliado SEM o buff X (Buffar geral)',
    shortLabel: 'Aliado sem buff',
    description: 'Verdadeiro enquanto houver aliado(s) vivo(s) sem o buff escolhido (ideal para buffar o grupo inteiro).',
    hasStatusFilter: true,
    hasQuantifier: true,
  },
  {
    id: 'ally_died',
    family: 'ally',
    canonical: true,
    label: 'Aliado morreu',
    shortLabel: 'Aliado morreu',
    description: 'Evento de morte de aliado ou corpo aliado presente no grid.',
  },
  {
    id: 'allies_alive_below',
    family: 'ally',
    canonical: true,
    label: 'Aliados vivos abaixo de N',
    shortLabel: 'Aliados <',
    description: 'Contagem atual de aliados vivos no campo de batalha.',
    hasThreshold: true,
    thresholdLabel: 'Qtd.',
    thresholdUnit: 'aliados',
    thresholdMin: 1,
    thresholdMax: 6,
    defaultThreshold: 2,
  },
  {
    id: 'ally_without_cover',
    family: 'ally',
    canonical: true,
    label: 'Aliado sem cobertura',
    shortLabel: 'Aliado exposto',
    description: 'Algum aliado está sem adjacência a cobertura parcial ou total.',
  },
  {
    id: 'ally_casting',
    family: 'ally',
    canonical: true,
    label: 'Aliado conjurando',
    shortLabel: 'Aliado conjurando',
    description: 'Algum aliado está com barra de conjuração ativa.',
  },

  // Família Inimigo (9)
  {
    id: 'enemy_hp_below',
    family: 'enemy',
    canonical: true,
    label: 'Inimigo abaixo de X% de PV',
    shortLabel: 'Inimigo PV <',
    description: 'Alvo atual ou qualquer inimigo engajado abaixo de X% de PV.',
    hasThreshold: true,
    isHysteresisPct: true,
    thresholdLabel: 'PV',
    thresholdUnit: '%',
    thresholdMin: 10,
    thresholdMax: 95,
    defaultThreshold: 35,
  },
  {
    id: 'enemy_flee_above',
    family: 'enemy',
    canonical: true,
    label: 'Inimigo com esquiva acima de X',
    shortLabel: 'Inimigo Esq >',
    description: 'Existe inimigo engajado com Esquiva exibida acima de X.',
    hasThreshold: true,
    thresholdLabel: 'Esquiva',
    thresholdUnit: 'esq',
    thresholdMin: 3,
    thresholdMax: 40,
    defaultThreshold: 12,
  },
  {
    id: 'enemy_rd_above',
    family: 'enemy',
    canonical: true,
    label: 'Inimigo com RD acima de X',
    shortLabel: 'Inimigo RD >',
    description: 'Existe inimigo engajado com RD exibida acima de X.',
    hasThreshold: true,
    thresholdLabel: 'RD',
    thresholdUnit: 'RD',
    thresholdMin: 2,
    thresholdMax: 30,
    defaultThreshold: 8,
  },
  {
    id: 'enemy_immune_my_element',
    family: 'enemy',
    canonical: true,
    label: 'Inimigo imune ao meu elemento',
    shortLabel: 'Imune ao elemento',
    description: 'Lê matriz elemental e tags de imunidade do alvo contra o elemento do herói.',
  },
  {
    id: 'enemy_casting',
    family: 'enemy',
    canonical: true,
    label: 'Inimigo conjurando',
    shortLabel: 'Inimigo conjurando',
    description: 'Algum inimigo está com barra de conjuração em andamento.',
  },
  {
    id: 'enemies_in_area_3x3',
    family: 'enemy',
    canonical: true,
    label: 'N inimigos em área 3x3',
    shortLabel: 'Inimigos 3x3 ≥',
    description: 'Contagem de inimigos agrupados em um raio 3x3.',
    hasThreshold: true,
    thresholdLabel: 'Qtd.',
    thresholdUnit: 'inim.',
    thresholdMin: 2,
    thresholdMax: 6,
    defaultThreshold: 2,
  },
  {
    id: 'enemy_isolated',
    family: 'enemy',
    canonical: true,
    label: 'Inimigo isolado',
    shortLabel: 'Inimigo isolado',
    description: 'Inimigo sem outro aliado inimigo a até 2 caselas.',
  },
  {
    id: 'target_died_or_out_of_range',
    family: 'enemy',
    canonical: true,
    label: 'Alvo atual morreu ou saiu de alcance',
    shortLabel: 'Alvo perdido',
    description: 'O alvo travado anteriormente foi abatido ou deixou o alcance.',
  },
  {
    id: 'enemy_is_top_damage',
    family: 'enemy',
    canonical: true,
    label: 'Inimigo é o maior dano causado',
    shortLabel: 'Maior dano inim.',
    description: 'Existe inimigo líder de dano acumulado no combate.',
  },
  {
    id: 'enemy_in_weapon_range',
    family: 'enemy',
    canonical: true,
    label: 'Inimigo no alcance',
    shortLabel: 'No alcance',
    description: 'Existe ao menos um inimigo dentro do alcance da arma (inclui diagonais no corpo a corpo).',
  },
  {
    id: 'no_enemies_remaining',
    family: 'enemy',
    canonical: true,
    label: 'Não houver mais inimigos',
    shortLabel: 'Sem inimigos',
    description: 'Nenhum inimigo vivo restante no campo de batalha.',
  },

  // Família Posição (3)
  {
    id: 'distance_to_target_gt',
    family: 'position',
    canonical: true,
    label: 'Distância ao alvo maior que X caselas',
    shortLabel: 'Dist. alvo >',
    description: 'Distância em caselas ao alvo atual/mais próximo excede X.',
    hasThreshold: true,
    thresholdLabel: 'Caselas',
    thresholdUnit: 'cas.',
    thresholdMin: 1,
    thresholdMax: 12,
    defaultThreshold: 3,
  },
  {
    id: 'path_blocked',
    family: 'position',
    canonical: true,
    label: 'Caminho bloqueado',
    shortLabel: 'Caminho bloqueado',
    description: 'Pathfinding não encontra rota livre direta até o alvo atual.',
  },
  {
    id: 'destructible_within',
    family: 'position',
    canonical: true,
    label: 'Objeto destrutível a X caselas',
    shortLabel: 'Barril/Obj ≤',
    description: 'Barril explosivo ou alvo destrutível a até X caselas.',
    hasThreshold: true,
    thresholdLabel: 'Caselas',
    thresholdUnit: 'cas.',
    thresholdMin: 1,
    thresholdMax: 8,
    defaultThreshold: 3,
  },

  // Família Objetivo (5)
  {
    id: 'objective_active',
    family: 'objective',
    canonical: true,
    label: 'Objetivo ativo (escolta/extração/defesa/sabotagem)',
    shortLabel: 'Objetivo ativo',
    description: 'Ativa quando a sala possui objetivo operacional ativo.',
  },
  {
    id: 'mode_npc',
    family: 'objective',
    canonical: true,
    label: 'NPC ativo (Resgate ou Escolta)',
    shortLabel: 'NPC (Resgate/Escolta)',
    description: 'Ativa em salas de Resgate ou Escolta enquanto houver NPC aliado para libertar ou escoltar.',
  },
  {
    id: 'mode_package',
    family: 'objective',
    canonical: true,
    label: 'PACOTE ativo (Carga ou Caixa de Proteção)',
    shortLabel: 'PACOTE (Carga/Caixa)',
    description: 'Ativa em salas de Extração (cargas a coletar/entregar) ou Defesa (caixas de proteção intactas).',
  },
  {
    id: 'package_on_ground',
    family: 'objective',
    canonical: true,
    label: 'Há PACOTE no chão (para buscar)',
    shortLabel: 'Pacote no chão',
    description: 'Verdadeiro enquanto houver pacote/carga ainda não coletado no chão da sala.',
  },
  {
    id: 'self_carrying_package',
    family: 'objective',
    canonical: true,
    label: 'Estou carregando PACOTE',
    shortLabel: 'Carregando pacote',
    description: 'Verdadeiro quando este personagem está carregando um pacote/carga de extração.',
  },
  {
    id: 'ally_carrying_package',
    family: 'objective',
    canonical: true,
    label: 'Aliado carregando PACOTE',
    shortLabel: 'Aliado c/ pacote',
    description: 'Verdadeiro quando algum outro aliado vivo está carregando um pacote/carga.',
  },
  {
    id: 'defense_crate_active',
    family: 'objective',
    canonical: true,
    label: 'Há Caixa de Proteção ativa',
    shortLabel: 'Caixa de proteção',
    description: 'Verdadeiro em contratos de Defesa enquanto houver ao menos uma caixa intacta.',
  },
  {
    id: 'mode_target',
    family: 'objective',
    canonical: true,
    label: 'Alvo ativo (Pupas, Ovos ou Sabotagem)',
    shortLabel: 'Alvo (Pupas/Ovos)',
    description: 'Ativa quando há Pupas, Ovos de Besouro ou alvos de sabotagem ativos na sala.',
  },
  {
    id: 'protected_hp_below',
    family: 'objective',
    canonical: true,
    label: 'NPC ou objeto protegido abaixo de X%',
    shortLabel: 'Protegido PV <',
    description: 'PV do NPC escoltado ou caixas/objeto defendido abaixo de X%.',
    hasThreshold: true,
    isHysteresisPct: true,
    thresholdLabel: 'PV',
    thresholdUnit: '%',
    thresholdMin: 10,
    thresholdMax: 95,
    defaultThreshold: 60,
  },

  // Família Econômico (2)
  {
    id: 'pm_below_next_cost',
    family: 'economic',
    canonical: true,
    label: 'PM menor que custo da próxima ação / piso',
    shortLabel: 'PM abaixo piso',
    description: 'PM restante não permite gastar habilidades acima do orçamento da postura.',
  },
  {
    id: 'has_consumable',
    family: 'economic',
    canonical: true,
    label: 'Tenho consumível disponível',
    shortLabel: 'Tem consumível',
    description: 'Há poção ou consumível disponível na mochila e fora de delay.',
  },

  // Fallback Padrão
  {
    id: 'always',
    family: 'fallback',
    canonical: true,
    label: 'Nenhuma condição acima (Sempre)',
    shortLabel: 'Sempre',
    description: 'Regra de fallback: executa quando nenhuma regra superior disparou.',
  },

  // --- Seção 6.6.5 — Família Engajamento (4) ---
  {
    id: 'target_being_attacked',
    family: 'engagement',
    canonical: true,
    label: 'Alvo está sendo atacado',
    shortLabel: 'Alvo atacado',
    description: 'Verdadeiro quando o alvo sofreu dano recente de qualquer fonte.',
  },
  {
    id: 'target_being_attacked_by_me',
    family: 'engagement',
    canonical: true,
    label: 'Alvo está sendo atacado por mim',
    shortLabel: 'Alvo atacado por mim',
    description: 'Verdadeiro quando o alvo sofreu dano recente meu (manter foco).',
  },
  {
    id: 'target_is_attacking',
    family: 'engagement',
    canonical: true,
    label: 'Alvo está atacando',
    shortLabel: 'Alvo atacando',
    description: 'Verdadeiro quando o alvo executa ação ofensiva ou conjuração hostil.',
  },
  {
    id: 'target_attacking_me',
    family: 'engagement',
    canonical: true,
    label: 'Alvo está atacando a mim',
    shortLabel: 'Alvo me atacando',
    description: 'Permite reação defensiva sem depender de provocação.',
  },

  // --- Seção 6.6.5 — Família Movimento (4) ---
  {
    id: 'enemy_moving_toward_me',
    family: 'movement',
    canonical: true,
    label: 'Inimigo se move em direção a mim',
    shortLabel: 'Inimigo vindo p/ mim',
    description: 'Detecta vetor de aproximação inimigo em minha direção (Evacuação).',
  },
  {
    id: 'enemy_moving_toward_ally',
    family: 'movement',
    canonical: true,
    label: 'Inimigo se move em direção a um aliado',
    shortLabel: 'Inimigo vindo p/ aliado',
    description: 'Detecta vetor de aproximação a um aliado (Defesa de ponto).',
  },
  {
    id: 'enemy_moving_toward_protected',
    family: 'movement',
    canonical: true,
    label: 'Inimigo se move em direção ao protegido',
    shortLabel: 'Inimigo vindo p/ protegido',
    description: 'Detecta vetor de aproximação ao NPC ou objeto protegido (Escolta).',
  },
  {
    id: 'enemy_moving_toward_carrier',
    family: 'movement',
    canonical: true,
    label: 'Inimigo se move em direção ao portador',
    shortLabel: 'Inimigo vindo p/ portador',
    description: 'Detecta vetor de aproximação a quem carrega o objeto (Extração).',
  },

  // --- Seção 6.6.5 — Família Percepção (4) ---
  {
    id: 'angle_to_target',
    family: 'perception',
    canonical: true,
    label: 'Ângulo ao alvo (graus)',
    shortLabel: 'Ângulo alvo',
    description: 'Posição relativa em graus (0° = frente, 180° = costas do alvo).',
    hasComparator: true,
    hasThreshold: true,
    thresholdLabel: 'Graus',
    thresholdUnit: '°',
    thresholdMin: 0,
    thresholdMax: 180,
    defaultThreshold: 90,
  },
  {
    id: 'target_in_range',
    family: 'perception',
    canonical: true,
    label: 'Alvo em alcance (arma/habilidade)',
    shortLabel: 'Alvo em alcance',
    description: 'Verdadeiro se o alvo estiver dentro do alcance da arma ou habilidade.',
  },
  {
    id: 'line_of_sight_clear',
    family: 'perception',
    canonical: true,
    label: 'Linha de visão livre',
    shortLabel: 'LoS livre',
    description: 'Verifica se não há obstáculo sólido bloqueando a linha de visão.',
  },
  {
    id: 'target_visible',
    family: 'perception',
    canonical: true,
    label: 'Alvo visível',
    shortLabel: 'Alvo visível',
    description: 'Alvo vivo, não furtivo e com linha de visão direta.',
  },

  // --- Seção 6.6.5 — Família Espaço (5) ---
  {
    id: 'distance_to_point',
    family: 'space',
    canonical: true,
    label: 'Distância a um ponto (X,Z)',
    shortLabel: 'Dist. ponto',
    description: 'Distância em caselas até uma coordenada fixa da arena.',
    hasComparator: true,
    hasThreshold: true,
    hasPointCoord: true,
    thresholdLabel: 'Caselas',
    thresholdUnit: 'cas.',
    thresholdMin: 0,
    thresholdMax: 24,
    defaultThreshold: 3,
  },
  {
    id: 'distance_to_arena_edge',
    family: 'space',
    canonical: true,
    label: 'Distância à borda da arena',
    shortLabel: 'Dist. borda',
    description: 'Distância em caselas até a margem mais próxima do mapa.',
    hasComparator: true,
    hasThreshold: true,
    thresholdLabel: 'Caselas',
    thresholdUnit: 'cas.',
    thresholdMin: 0,
    thresholdMax: 12,
    defaultThreshold: 2,
  },
  {
    id: 'distance_between_allies',
    family: 'space',
    canonical: true,
    label: 'Distância entre dois aliados',
    shortLabel: 'Dispersão aliados',
    description: 'Mede o afastamento entre aliados próximos/distantes do grupo.',
    hasComparator: true,
    hasThreshold: true,
    thresholdLabel: 'Caselas',
    thresholdUnit: 'cas.',
    thresholdMin: 0,
    thresholdMax: 16,
    defaultThreshold: 3,
  },
  {
    id: 'allies_nearby_count',
    family: 'space',
    canonical: true,
    label: 'Aliados ao redor (raio 2)',
    shortLabel: 'Aliados próximos',
    description: 'Quantidade de aliados vivos a até 2 caselas de mim.',
    hasQuantifier: true,
    hasComparator: true,
    hasThreshold: true,
    thresholdLabel: 'Aliados',
    thresholdUnit: 'ali.',
    thresholdMin: 0,
    thresholdMax: 8,
    defaultThreshold: 1,
  },
  {
    id: 'flank_angle',
    family: 'space',
    canonical: true,
    label: 'Ângulo de flanco ao alvo',
    shortLabel: 'Ângulo flanco',
    description: 'Posição lateral/costas em relação à orientação do alvo (≥ 90° = flanco).',
    hasComparator: true,
    hasThreshold: true,
    thresholdLabel: 'Graus',
    thresholdUnit: '°',
    thresholdMin: 0,
    thresholdMax: 180,
    defaultThreshold: 90,
  },

  // --- Seção 6.6.5 — Família Tempo (4) ---
  {
    id: 'elapsed_time',
    family: 'time',
    canonical: true,
    label: 'Tempo decorrido (segundos)',
    shortLabel: 'Tempo',
    description: 'Segundos passados desde o início do combate.',
    hasComparator: true,
    hasThreshold: true,
    thresholdLabel: 'Seg.',
    thresholdUnit: 's',
    thresholdMin: 0,
    thresholdMax: 180,
    defaultThreshold: 10,
  },
  {
    id: 'remaining_time',
    family: 'time',
    canonical: true,
    label: 'Tempo restante do prazo',
    shortLabel: 'Prazo restante',
    description: 'Segundos restantes até o fim do prazo da sala/objetivo.',
    hasComparator: true,
    hasThreshold: true,
    thresholdLabel: 'Seg.',
    thresholdUnit: 's',
    thresholdMin: 0,
    thresholdMax: 180,
    defaultThreshold: 15,
  },
  {
    id: 'match_phase',
    family: 'time',
    canonical: true,
    label: 'Fase da partida',
    shortLabel: 'Fase',
    description: 'Início (0–15s), Meio (15–35s) ou Fim (> 35s).',
    hasMatchPhase: true,
  },
  {
    id: 'active_buff_duration',
    family: 'time',
    canonical: true,
    label: 'Duração de buff ativo (s)',
    shortLabel: 'Buff restante',
    description: 'Segundos estimados restantes do menor buff ativo em mim.',
    hasComparator: true,
    hasThreshold: true,
    thresholdLabel: 'Seg.',
    thresholdUnit: 's',
    thresholdMin: 0,
    thresholdMax: 60,
    defaultThreshold: 4,
  },

  // --- Seção 6.6.5 — Família Estado (6) ---
  {
    id: 'death_count',
    family: 'state',
    canonical: true,
    label: 'Número de mortes na luta',
    shortLabel: 'Mortes',
    description: 'Total de unidades abatidas até o momento neste combate.',
    hasComparator: true,
    hasThreshold: true,
    thresholdLabel: 'Baixas',
    thresholdUnit: '',
    thresholdMin: 0,
    thresholdMax: 20,
    defaultThreshold: 1,
  },
  {
    id: 'current_wave',
    family: 'state',
    canonical: true,
    label: 'Onda atual',
    shortLabel: 'Onda',
    description: 'Número da onda de inimigos em andamento.',
    hasComparator: true,
    hasThreshold: true,
    thresholdLabel: 'Onda',
    thresholdUnit: '',
    thresholdMin: 1,
    thresholdMax: 10,
    defaultThreshold: 2,
  },
  {
    id: 'living_summons_count',
    family: 'state',
    canonical: true,
    label: 'Invocações vivas',
    shortLabel: 'Invocações',
    description: 'Contagem de lacaios/invocações aliadas ativas.',
    hasComparator: true,
    hasThreshold: true,
    thresholdLabel: 'Qtd.',
    thresholdUnit: '',
    thresholdMin: 0,
    thresholdMax: 10,
    defaultThreshold: 1,
  },
  {
    id: 'objective_progress',
    family: 'state',
    canonical: true,
    label: 'Progresso do objetivo (%)',
    shortLabel: 'Progresso obj.',
    description: 'Percentual concluído do objetivo atual da sala.',
    hasComparator: true,
    hasThreshold: true,
    thresholdLabel: 'Prog.',
    thresholdUnit: '%',
    thresholdMin: 0,
    thresholdMax: 100,
    defaultThreshold: 50,
  },
  {
    id: 'my_current_action',
    family: 'state',
    canonical: true,
    label: 'Minha ação atual',
    shortLabel: 'Minha ação',
    description: 'Estado atual do próprio personagem (parado, movendo, conjurando...).',
    hasActionStateFilter: true,
  },
  {
    id: 'self_being_attacked',
    family: 'state',
    canonical: true,
    label: 'Estou sendo atacado',
    shortLabel: 'Sob ataque',
    description: 'Verdadeiro se sofri dano recente (últimos 2,5 s).',
  },

  // --- Seção 6.6.5 — Família Comparação (2) ---
  {
    id: 'relative_comparison',
    family: 'comparison',
    canonical: true,
    label: 'Comparação relativa (meu vs alvo)',
    shortLabel: 'Meu vs Alvo',
    description: 'Compara meu atributo/proporção com o do alvo atual.',
    hasCompareMetric: true,
    hasComparator: true,
  },
  {
    id: 'entity_distance_comparison',
    family: 'comparison',
    canonical: true,
    label: 'Inimigo mais perto do protegido/aliado que de mim',
    shortLabel: 'Inim. mais perto ali.',
    description: 'Verdadeiro quando algum inimigo está mais perto do protegido/aliado do que de mim.',
  },

  // --- Seção 6.6.5 — Família Tag (2) ---
  {
    id: 'target_has_tag',
    family: 'tag',
    canonical: true,
    label: 'Alvo com tag X',
    shortLabel: 'Alvo tag',
    description: 'Verifica se há unidade com a tag selecionada (manual ou automática).',
    hasTagPicker: true,
  },
  {
    id: 'tag_count',
    family: 'tag',
    canonical: true,
    label: 'Contagem por tag',
    shortLabel: 'Qtd. tag',
    description: 'Quantas entidades visíveis carregam a tag selecionada.',
    hasTagPicker: true,
    hasQuantifier: true,
    hasComparator: true,
    hasThreshold: true,
    thresholdLabel: 'Qtd.',
    thresholdUnit: '',
    thresholdMin: 0,
    thresholdMax: 12,
    defaultThreshold: 1,
  },

  // Compatibilidade legada (mantida para leitura de saves antigos, oculta nos seletores canônicos)
  {
    id: 'pm_above',
    family: 'economic',
    canonical: false,
    label: 'Meu PM acima de X%',
    shortLabel: 'PM ≥',
    description: 'Compatibilidade: PM acima do percentual.',
    hasThreshold: true,
    thresholdLabel: 'PM',
    thresholdUnit: '%',
    thresholdMin: 10,
    thresholdMax: 90,
    defaultThreshold: 25,
  },
  {
    id: 'enemy_within_tiles',
    family: 'position',
    canonical: false,
    label: 'Inimigo próximo até X caselas',
    shortLabel: 'Inimigo ≤',
    description: 'Compatibilidade: inimigo a até X caselas.',
    hasThreshold: true,
    thresholdLabel: 'Caselas',
    thresholdUnit: 'cas.',
    thresholdMin: 1,
    thresholdMax: 8,
    defaultThreshold: 2,
  },
  {
    id: 'enemies_clustered',
    family: 'enemy',
    canonical: false,
    label: 'Inimigos agrupados',
    shortLabel: 'Grupo ≥',
    description: 'Compatibilidade: inimigos agrupados.',
    hasThreshold: true,
    thresholdLabel: 'Qtd.',
    thresholdUnit: 'inim.',
    thresholdMin: 2,
    thresholdMax: 5,
    defaultThreshold: 2,
  },
  {
    id: 'ally_debuffed',
    family: 'ally',
    canonical: false,
    label: 'Aliado debuffado',
    shortLabel: 'Aliado debuffado',
    description: 'Compatibilidade: aliado com status negativo.',
  },
  {
    id: 'self_surrounded',
    family: 'self',
    canonical: false,
    label: 'Cercado por inimigos',
    shortLabel: 'Cercado ≥',
    description: 'Compatibilidade: múltiplos inimigos próximos.',
    hasThreshold: true,
    thresholdLabel: 'Qtd.',
    thresholdUnit: 'inim.',
    thresholdMin: 2,
    thresholdMax: 5,
    defaultThreshold: 2,
  },
];

// ============================================================================
// Seção 1.4 — Catálogo de 21 Ações (Combate: 8, Movimento: 13)
// ============================================================================

export const DOCTRINE_ACTION_FAMILY_LABELS: Record<DoctrineActionFamily, string> = {
  combat: 'Combate',
  ally: 'Aliado',
  movement: 'Movimento',
  objective: 'Objetivos & Pacotes',
  tag: 'Tags (Grátis)',
};

export const DOCTRINE_ACTIONS: DoctrineOptionMeta<DoctrineActionId>[] = [
  // Combate (8)
  {
    id: 'basic_attack',
    family: 'combat',
    canonical: true,
    label: 'Atacar',
    shortLabel: 'Atacar',
    description: 'Consome o intervalo de ASPD da arma no alvo escolhido.',
  },
  {
    id: 'use_specific_skill',
    family: 'combat',
    canonical: true,
    label: 'Usar habilidade',
    shortLabel: 'Habilidade',
    description: 'Conjuração = 0,5 s por PA (2 PA = 1,0 s). Escolha uma skill ou melhor automática.',
    needsSkillId: true,
  },
  {
    id: 'use_potion',
    family: 'combat',
    canonical: true,
    label: 'Usar consumível',
    shortLabel: 'Consumível',
    description: '0,8 s de uso interrompível por dano + delay de recarga.',
    targetsAlly: true,
  },
  {
    id: 'use_heal_skill',
    family: 'combat',
    canonical: true,
    label: 'Curar / Medicar',
    shortLabel: 'Curar',
    description: 'Mira o aliado escolhido pelo seletor para curar ou remover condição.',
    targetsAlly: true,
  },
  {
    id: 'use_buff_or_control_skill',
    family: 'combat',
    canonical: true,
    label: 'Buffar grupo / aliado',
    shortLabel: 'Buffar',
    description: 'Aplica buffs disponíveis (ex.: Bênção, Aumentar Agilidade) rotacionando automaticamente entre todos os aliados sem o buff.',
    targetsAlly: true,
  },
  {
    id: 'provoke',
    family: 'combat',
    canonical: true,
    label: 'Provocar',
    shortLabel: 'Provocar',
    description: 'Força o alvo escolhido a mirar em quem provocou por 3 s.',
  },
  {
    id: 'interrupt',
    family: 'combat',
    canonical: true,
    label: 'Interromper',
    shortLabel: 'Interromper',
    description: 'Só dispara contra conjuração inimiga em andamento para cancelá-la.',
  },
  {
    id: 'prepare_reaction',
    family: 'combat',
    canonical: true,
    label: 'Preparar reação',
    shortLabel: 'Preparar reação',
    description: 'Arma reação automática para disparar ataque quando o gatilho ocorrer.',
    noTargetNeeded: true,
  },
  {
    id: 'push_target',
    family: 'combat',
    canonical: true,
    label: 'Empurrar (1 casa + dano em parede)',
    shortLabel: 'Empurrar',
    description: 'Corpo a corpo: desloca o alvo 1 casa para longe (testa FOR). Causa dano extra ao bater em parede.',
  },

  // Movimento (13)
  {
    id: 'advance',
    family: 'movement',
    canonical: true,
    label: 'Avançar até o alcance',
    shortLabel: 'Avançar',
    description: 'Caminha e para na casela máxima de alcance da ação seguinte.',
  },
  {
    id: 'hold_position',
    family: 'movement',
    canonical: true,
    label: 'Manter posição',
    shortLabel: 'Manter posição',
    description: 'Não se move; ataca apenas quem entrar no alcance.',
    noTargetNeeded: true,
  },
  {
    id: 'retreat_n_tiles',
    family: 'movement',
    canonical: true,
    label: 'Recuar N caselas',
    shortLabel: 'Recuar',
    description: 'Afasta-se do alvo atual mantendo o maior valor de terreno/cobertura.',
  },
  {
    id: 'kite_retreat',
    family: 'movement',
    canonical: true,
    label: 'Kitar',
    shortLabel: 'Kitar',
    description: 'Mantém distância mínima segura do alvo mais próximo enquanto ataca.',
  },
  {
    id: 'escort_ally',
    family: 'ally',
    canonical: true,
    label: 'Escoltar (ficar a X casas de distância)',
    shortLabel: 'Escoltar',
    description: 'Acompanha o aliado (ou NPC) escolhido mantendo distância segura de X casas (aproxima se longe, recua se perto).',
    targetsAlly: true,
    hasActionDistance: true,
    defaultActionDistance: 3,
  },
  {
    id: 'keep_distance_from_ally',
    family: 'ally',
    canonical: false,
    label: 'Manter distância X do aliado',
    shortLabel: 'Manter distância',
    description: 'Compatibilidade: ajusta a posição para permanecer a X casas do aliado escolhido.',
    targetsAlly: true,
    hasActionDistance: true,
    defaultActionDistance: 3,
  },
  {
    id: 'pursue_objective',
    family: 'movement',
    canonical: true,
    label: 'Ir para marcador',
    shortLabel: 'Ir p/ marcador',
    description: 'Desloca-se para a zona/objeto de objetivo declarado pela sala.',
    noTargetNeeded: true,
  },
  {
    id: 'protect_target',
    family: 'ally',
    canonical: true,
    label: 'Proteger alvo (interceptar ameaça)',
    shortLabel: 'Proteger alvo',
    description: 'Posiciona-se entre o aliado/NPC protegido e a ameaça mais próxima para interceptar.',
    targetsAlly: true,
  },
  {
    id: 'seek_cover',
    family: 'movement',
    canonical: true,
    label: 'Buscar cobertura',
    shortLabel: 'Buscar cobertura',
    description: 'Caminha para a casela de cobertura parcial ou total mais próxima.',
    noTargetNeeded: true,
  },
  {
    id: 'flank',
    family: 'movement',
    canonical: true,
    label: 'Flanquear',
    shortLabel: 'Flanquear',
    description: 'Contorna o inimigo para atacar pelas costas/lado oposto.',
  },
  {
    id: 'exit_edge',
    family: 'movement',
    canonical: true,
    label: 'Sair pela borda',
    shortLabel: 'Sair pela borda',
    description: 'Desloca-se para a zona de fuga/evacuação da sala.',
    noTargetNeeded: true,
  },
  {
    id: 'group_up',
    family: 'ally',
    canonical: true,
    label: 'Agrupar com aliados',
    shortLabel: 'Agrupar',
    description: 'Caminha para perto do aliado mais próximo.',
    noTargetNeeded: true,
  },
  {
    id: 'disperse',
    family: 'ally',
    canonical: true,
    label: 'Dispersar dos aliados',
    shortLabel: 'Dispersar',
    description: 'Afasta-se de aliados para reduzir densidade em área 3x3.',
    noTargetNeeded: true,
  },
  {
    id: 'wait',
    family: 'movement',
    canonical: true,
    label: 'Esperar (0,5 s)',
    shortLabel: 'Esperar',
    description: 'Fica imóvel mantendo a postura por 0,5 s.',
    noTargetNeeded: true,
  },

  // Objetivos & Pacotes (3)
  {
    id: 'fetch_package',
    family: 'objective',
    canonical: true,
    label: 'Buscar pacote (coletar carga)',
    shortLabel: 'Buscar pacote',
    description: 'Desloca-se até o pacote/carga no chão mais próximo para coletá-lo.',
    noTargetNeeded: true,
  },
  {
    id: 'deliver_package',
    family: 'objective',
    canonical: true,
    label: 'Levar pacote até a base (Zona Segura)',
    shortLabel: 'Levar pacote p/ base',
    description: 'Se estiver carregando um pacote, desloca-se diretamente até a Zona Segura/base para entregá-lo.',
    noTargetNeeded: true,
  },
  {
    id: 'protect_package',
    family: 'objective',
    canonical: true,
    label: 'Proteger pacote (caixa ou portador)',
    shortLabel: 'Proteger pacote',
    description: 'Protege o aliado que carrega pacote ou a Caixa de Proteção intacta, interceptando inimigos próximos.',
    noTargetNeeded: true,
  },

  // Tags (3) — Seção 6.6.6 (ação livre sem custo nem recarga)
  {
    id: 'apply_tag_enemy',
    family: 'tag',
    canonical: true,
    label: 'Marcar inimigo com tag',
    shortLabel: 'Tag inimigo',
    description: 'Grátis e instantâneo: aplica uma etiqueta ao inimigo escolhido e segue para a próxima regra.',
    hasActionTagConfig: true,
  },
  {
    id: 'apply_tag_ally',
    family: 'tag',
    canonical: true,
    label: 'Marcar aliado com tag',
    shortLabel: 'Tag aliado',
    description: 'Grátis e instantâneo: aplica uma etiqueta ao aliado escolhido e segue para a próxima regra.',
    hasActionTagConfig: true,
    targetsAlly: true,
  },
  {
    id: 'apply_tag_self',
    family: 'tag',
    canonical: true,
    label: 'Marcar a si mesmo com tag',
    shortLabel: 'Tag própria',
    description: 'Grátis e instantâneo: aplica uma etiqueta em si mesmo e segue para a próxima regra.',
    hasActionTagConfig: true,
    noTargetNeeded: true,
  },

  // Compatibilidade legada
  {
    id: 'use_best_damage_skill',
    family: 'combat',
    canonical: false,
    label: 'Usar melhor skill de dano',
    shortLabel: 'Melhor skill',
    description: 'Dispara a habilidade ofensiva mais forte disponível.',
  },
  {
    id: 'use_aoe_skill',
    family: 'combat',
    canonical: false,
    label: 'Usar habilidade em área 3x3',
    shortLabel: 'Skill 3x3',
    description: 'Dispara habilidade em área no ponto de maior densidade inimiga.',
  },
];

// ============================================================================
// Seção 1.5 — Catálogo de 13 Seletores de Alvo (+ Seletores de Aliado)
// ============================================================================

export const DOCTRINE_TARGETS: DoctrineOptionMeta<DoctrineTargetPriority>[] = [
  // 13 Seletores Canônicos (p. 7)
  {
    id: 'nearest',
    canonical: true,
    label: 'Mais próximo',
    shortLabel: 'Mais próximo',
    description: 'Menor distância em caselas — combate genérico e linha de frente.',
  },
  {
    id: 'lowest_hp',
    canonical: true,
    label: 'Mais ferido',
    shortLabel: 'Mais ferido',
    description: 'Menor PV em proporção — finalização e limpeza.',
  },
  {
    id: 'highest_max_hp',
    canonical: true,
    label: 'Maior PV absoluto',
    shortLabel: 'Maior PV',
    description: 'Maior PV bruto — foco anti-tanque e chefes.',
  },
  {
    id: 'highest_threat',
    canonical: true,
    label: 'Maior ameaça',
    shortLabel: 'Maior ameaça',
    description: 'Maior dano acumulado no combate — proteção de aliados frágeis.',
  },
  {
    id: 'highest_flee',
    canonical: true,
    label: 'Maior esquiva',
    shortLabel: 'Maior esquiva',
    description: 'Maior valor de esquiva exibida — resposta anti-evasivo / crítico.',
  },
  {
    id: 'lowest_rd',
    canonical: true,
    label: 'Menor RD',
    shortLabel: 'Menor RD',
    description: 'Menor resistência física — resposta anti-blindado.',
  },
  {
    id: 'vulnerable_element',
    canonical: true,
    label: 'Elemento vulnerável',
    shortLabel: 'Elem. vulnerável',
    description: 'Maior multiplicador na matriz de 7 elementos contra meu ataque.',
  },
  {
    id: 'attacking_ally',
    canonical: true,
    label: 'Quem ataca o aliado X',
    shortLabel: 'Atacante do aliado',
    description: 'Último atacante do aliado declarado — guarda-costas e provocação.',
  },
  {
    id: 'most_isolated',
    canonical: true,
    label: 'Mais isolado',
    shortLabel: 'Mais isolado',
    description: 'Maior distância do grupo inimigo — caçada e punição de flanco.',
  },
  {
    id: 'currently_casting',
    canonical: true,
    label: 'Quem está conjurando',
    shortLabel: 'Conjurando',
    description: 'Maior tempo de conjuração restante — interrupção e controle.',
  },
  {
    id: 'object_carrier',
    canonical: true,
    label: 'Portador / Alvo de objetivo (Pupas, Ovos, Sabotagem)',
    shortLabel: 'Alvo objetivo',
    description: 'Prioriza Pupas, Ovos de Besouro, alvos de sabotagem, fugitivos ou portadores de carga.',
  },
  {
    id: 'marked_target',
    canonical: true,
    label: 'Alvo marcado',
    shortLabel: 'Alvo marcado',
    description: 'Marcador manual fixado antes da sala ou alvo marcado em luta.',
  },
  {
    id: 'lowest_mobility',
    canonical: true,
    label: 'Menor mobilidade',
    shortLabel: 'Menor mobilidade',
    description: 'Menor deslocamento exibido — controle de alvos lentos.',
  },
  // Aliados / Suporte
  {
    id: 'ally_missing_buff',
    canonical: true,
    targetsAlly: true,
    label: 'Aliado sem o buff (Buffar geral)',
    shortLabel: 'Grupo sem buff',
    description: 'Rotaciona o buff automaticamente entre todos os aliados vivos (e si mesmo) que ainda não possuem o efeito.',
  },
  {
    id: 'lowest_hp_ally',
    canonical: true,
    targetsAlly: true,
    label: 'Aliado mais ferido',
    shortLabel: 'Aliado ferido',
    description: 'Aliado vivo com menor proporção de PV.',
  },
  {
    id: 'ally_under_condition',
    canonical: true,
    targetsAlly: true,
    label: 'Aliado sob condição',
    shortLabel: 'Aliado condição',
    description: 'Aliado afetado por status negativo (para Medicar/Curar).',
  },
  {
    id: 'escort_target',
    canonical: true,
    targetsAlly: true,
    label: 'Aliado declarado / NPC / Portador de Pacote',
    shortLabel: 'Aliado/NPC/Portador',
    description: 'O aliado escolhido na Doutrina, NPC escoltado ou aliado carregando pacote.',
  },
  {
    id: 'self',
    canonical: true,
    targetsAlly: true,
    label: 'Si mesmo',
    shortLabel: 'Si mesmo',
    description: 'Aplica a ação no próprio herói.',
  },
  // Compatibilidade legada
  {
    id: 'boss_or_elite',
    canonical: false,
    label: 'Chefe / Elite',
    shortLabel: 'Chefe/Elite',
    description: 'Compatibilidade: prioriza chefes e elites.',
  },
  {
    id: 'fragile_ranged',
    canonical: false,
    label: 'Frágil / À distância',
    shortLabel: 'Frágil/Dist.',
    description: 'Compatibilidade: prioriza alvos frágeis à distância.',
  },
  {
    id: 'clustered',
    canonical: false,
    label: 'Grupo mais denso',
    shortLabel: 'Agrupados',
    description: 'Compatibilidade: centro de maior agrupamento inimigo.',
  },
];

export const DOCTRINE_CONDITION_MAP = Object.fromEntries(
  DOCTRINE_CONDITIONS.map((c) => [c.id, c]),
) as Record<DoctrineConditionId, DoctrineOptionMeta<DoctrineConditionId>>;

export const DOCTRINE_ACTION_MAP = Object.fromEntries(
  DOCTRINE_ACTIONS.map((a) => [a.id, a]),
) as Record<DoctrineActionId, DoctrineOptionMeta<DoctrineActionId>>;

export const DOCTRINE_TARGET_MAP = Object.fromEntries(
  DOCTRINE_TARGETS.map((t) => [t.id, t]),
) as Record<DoctrineTargetPriority, DoctrineOptionMeta<DoctrineTargetPriority>>;

export const CANONICAL_CONDITIONS = DOCTRINE_CONDITIONS.filter((c) => c.canonical);
export const CANONICAL_ACTIONS = DOCTRINE_ACTIONS.filter((a) => a.canonical);
export const CANONICAL_ENEMY_TARGETS = DOCTRINE_TARGETS.filter(
  (t) => t.canonical && !t.targetsAlly,
);
export const CANONICAL_ALLY_TARGETS = DOCTRINE_TARGETS.filter(
  (t) => t.canonical && t.targetsAlly,
);

let ruleCounter = 1;
export function createDoctrineRuleId(prefix = 'rule'): string {
  ruleCounter += 1;
  return `${prefix}_${ruleCounter}_${Math.random().toString(36).slice(2, 6)}`;
}

function makeBaseRule(
  id: string,
  condition: DoctrineConditionId,
  action: DoctrineActionId,
  targetPriority: DoctrineTargetPriority,
  opts?: {
    threshold?: number;
    conditionFilter?: DoctrineStatusFilter;
    skillId?: string;
    actionDistance?: number;
    breaksCommitment?: boolean;
  },
): DoctrineRule {
  return {
    id,
    enabled: true,
    condition,
    threshold: opts?.threshold,
    conditionFilter: opts?.conditionFilter,
    skillId: opts?.skillId,
    action,
    targetPriority,
    actionDistance: opts?.actionDistance,
    breaksCommitment: opts?.breaksCommitment,
    isOverridden: false,
  };
}

function makeBaseTransition(
  id: string,
  fromStance: DoctrineStanceIndex | 'any',
  toStance: DoctrineStanceIndex,
  condition: DoctrineConditionId,
  opts?: { threshold?: number; conditionFilter?: DoctrineStatusFilter; skillId?: string },
): DoctrineTransition {
  return {
    id,
    enabled: true,
    fromStance,
    toStance,
    condition,
    threshold: opts?.threshold,
    conditionFilter: opts?.conditionFilter,
    skillId: opts?.skillId,
    isOverridden: false,
  };
}

// ============================================================================
// Doutrina Base por Classe (4 Posturas + Tabela de Transições Base)
// ============================================================================

export function buildClassBaseStances(
  profession: ProfessionId,
): [DoctrineStance, DoctrineStance, DoctrineStance, DoctrineStance] {
  const safeProf = resolveProfessionId(profession);
  const headers = CLASS_STANCE_HEADERS[safeProf];

  const makeStance = (idx: DoctrineStanceIndex, rules: DoctrineRule[]): DoctrineStance => ({
    index: idx,
    name: headers[idx].name,
    description: headers[idx].description,
    pmFloorPct: headers[idx].defaultPmFloorPct,
    defaultAction: headers[idx].defaultAction,
    rules: rules.slice(0, MAX_RULES_PER_STANCE),
  });

  switch (safeProf) {
    case 'swordsman':
      return [
        makeStance(0, [
          makeBaseRule('sw_0_1', 'self_hp_below', 'use_potion', 'self', { threshold: 30, breaksCommitment: true }),
          makeBaseRule('sw_0_2', 'objective_active', 'pursue_objective', 'nearest'),
          makeBaseRule('sw_0_3', 'enemy_casting', 'interrupt', 'currently_casting'),
          makeBaseRule('sw_0_4', 'skill_ready', 'use_specific_skill', 'lowest_hp'),
          makeBaseRule('sw_0_5', 'always', 'basic_attack', 'nearest'),
        ]),
        makeStance(1, [
          makeBaseRule('sw_1_1', 'self_hp_below', 'use_potion', 'self', { threshold: 35, breaksCommitment: true }),
          makeBaseRule('sw_1_2', 'ally_hp_below', 'protect_target', 'lowest_hp_ally', { threshold: 50 }),
          makeBaseRule('sw_1_3', 'enemy_is_top_damage', 'provoke', 'highest_threat'),
          makeBaseRule('sw_1_4', 'self_flanked', 'use_buff_or_control_skill', 'self'),
          makeBaseRule('sw_1_5', 'always', 'basic_attack', 'attacking_ally'),
        ]),
        makeStance(2, [
          makeBaseRule('sw_2_1', 'self_hp_below', 'use_potion', 'self', { threshold: 45, breaksCommitment: true }),
          makeBaseRule('sw_2_2', 'skill_ready', 'use_buff_or_control_skill', 'self'),
          makeBaseRule('sw_2_3', 'always', 'basic_attack', 'nearest'),
        ]),
        makeStance(3, [
          makeBaseRule('sw_3_1', 'has_consumable', 'use_potion', 'self', { breaksCommitment: true }),
          makeBaseRule('sw_3_2', 'self_hp_below', 'retreat_n_tiles', 'nearest', { threshold: 45 }),
          makeBaseRule('sw_3_3', 'always', 'kite_retreat', 'nearest'),
        ]),
      ];

    case 'archer':
      return [
        makeStance(0, [
          makeBaseRule('ar_0_1', 'self_hp_below', 'use_potion', 'self', { threshold: 35, breaksCommitment: true }),
          makeBaseRule('ar_0_2', 'enemy_casting', 'interrupt', 'currently_casting'),
          makeBaseRule('ar_0_3', 'skill_ready', 'use_specific_skill', 'lowest_rd'),
          makeBaseRule('ar_0_4', 'always', 'basic_attack', 'nearest'),
        ]),
        makeStance(1, [
          makeBaseRule('ar_1_1', 'self_flanked', 'kite_retreat', 'nearest', { breaksCommitment: true }),
          makeBaseRule('ar_1_2', 'distance_to_target_gt', 'basic_attack', 'nearest', { threshold: 2 }),
          makeBaseRule('ar_1_3', 'always', 'kite_retreat', 'nearest'),
        ]),
        makeStance(2, [
          makeBaseRule('ar_2_1', 'self_hp_below', 'use_potion', 'self', { threshold: 30, breaksCommitment: true }),
          makeBaseRule('ar_2_2', 'skill_ready', 'use_specific_skill', 'vulnerable_element'),
          makeBaseRule('ar_2_3', 'enemy_hp_below', 'basic_attack', 'lowest_hp', { threshold: 35 }),
          makeBaseRule('ar_2_4', 'always', 'basic_attack', 'marked_target'),
        ]),
        makeStance(3, [
          makeBaseRule('ar_3_1', 'has_consumable', 'use_potion', 'self', { breaksCommitment: true }),
          makeBaseRule('ar_3_2', 'self_hp_below', 'retreat_n_tiles', 'nearest', { threshold: 45 }),
          makeBaseRule('ar_3_3', 'always', 'kite_retreat', 'nearest'),
        ]),
      ];

    case 'thief':
      return [
        makeStance(0, [
          makeBaseRule('th_0_1', 'self_hp_below', 'use_potion', 'self', { threshold: 35, breaksCommitment: true }),
          makeBaseRule('th_0_2', 'enemy_isolated', 'flank', 'most_isolated'),
          makeBaseRule('th_0_3', 'enemy_casting', 'interrupt', 'currently_casting'),
          makeBaseRule('th_0_4', 'skill_ready', 'use_specific_skill', 'most_isolated'),
          makeBaseRule('th_0_5', 'always', 'basic_attack', 'lowest_rd'),
        ]),
        makeStance(1, [
          makeBaseRule('th_1_1', 'enemy_hp_below', 'use_specific_skill', 'lowest_hp', { threshold: 40, breaksCommitment: true }),
          makeBaseRule('th_1_2', 'enemy_hp_below', 'basic_attack', 'lowest_hp', { threshold: 40 }),
          makeBaseRule('th_1_3', 'skill_ready', 'use_specific_skill', 'highest_flee'),
          makeBaseRule('th_1_4', 'always', 'basic_attack', 'lowest_hp'),
        ]),
        makeStance(2, [
          makeBaseRule('th_2_1', 'enemy_rd_above', 'use_specific_skill', 'highest_max_hp', { threshold: 8 }),
          makeBaseRule('th_2_2', 'skill_ready', 'use_specific_skill', 'highest_threat'),
          makeBaseRule('th_2_3', 'always', 'basic_attack', 'nearest'),
        ]),
        makeStance(3, [
          makeBaseRule('th_3_1', 'has_consumable', 'use_potion', 'self', { breaksCommitment: true }),
          makeBaseRule('th_3_2', 'self_flanked', 'retreat_n_tiles', 'nearest'),
          makeBaseRule('th_3_3', 'always', 'kite_retreat', 'nearest'),
        ]),
      ];

    case 'gunslinger':
      return [
        makeStance(0, [
          makeBaseRule('gs_0_1', 'self_hp_below', 'use_potion', 'self', { threshold: 30, breaksCommitment: true }),
          makeBaseRule('gs_0_2', 'skill_ready', 'use_specific_skill', 'lowest_rd'),
          makeBaseRule('gs_0_3', 'always', 'basic_attack', 'nearest'),
        ]),
        makeStance(1, [
          makeBaseRule('gs_1_1', 'self_hp_below', 'use_potion', 'self', { threshold: 30, breaksCommitment: true }),
          makeBaseRule('gs_1_2', 'enemies_in_area_3x3', 'use_specific_skill', 'nearest', { threshold: 2 }),
          makeBaseRule('gs_1_3', 'skill_ready', 'use_specific_skill', 'highest_threat'),
          makeBaseRule('gs_1_4', 'always', 'basic_attack', 'nearest'),
        ]),
        makeStance(2, [
          makeBaseRule('gs_2_1', 'skill_ready', 'use_buff_or_control_skill', 'self'),
          makeBaseRule('gs_2_2', 'self_pm_below', 'basic_attack', 'nearest', { threshold: 30 }),
          makeBaseRule('gs_2_3', 'always', 'kite_retreat', 'nearest'),
        ]),
        makeStance(3, [
          makeBaseRule('gs_3_1', 'self_flanked', 'retreat_n_tiles', 'nearest', { breaksCommitment: true }),
          makeBaseRule('gs_3_2', 'has_consumable', 'use_potion', 'self'),
          makeBaseRule('gs_3_3', 'always', 'kite_retreat', 'nearest'),
        ]),
      ];

    case 'mage':
      return [
        makeStance(0, [
          makeBaseRule('mg_0_1', 'self_hp_below', 'use_potion', 'self', { threshold: 35, breaksCommitment: true }),
          makeBaseRule('mg_0_2', 'self_cast_interrupted', 'retreat_n_tiles', 'nearest'),
          makeBaseRule('mg_0_3', 'skill_ready', 'use_buff_or_control_skill', 'self'),
          makeBaseRule('mg_0_4', 'enemies_in_area_3x3', 'use_specific_skill', 'vulnerable_element', { threshold: 2 }),
          makeBaseRule('mg_0_5', 'always', 'basic_attack', 'vulnerable_element'),
        ]),
        makeStance(1, [
          makeBaseRule('mg_1_1', 'enemies_in_area_3x3', 'use_aoe_skill', 'vulnerable_element', { threshold: 2, breaksCommitment: true }),
          makeBaseRule('mg_1_2', 'skill_ready', 'use_specific_skill', 'vulnerable_element'),
          makeBaseRule('mg_1_3', 'always', 'basic_attack', 'vulnerable_element'),
        ]),
        makeStance(2, [
          makeBaseRule('mg_2_1', 'enemy_casting', 'interrupt', 'currently_casting', { breaksCommitment: true }),
          makeBaseRule('mg_2_2', 'enemy_is_top_damage', 'use_buff_or_control_skill', 'highest_threat'),
          makeBaseRule('mg_2_3', 'skill_ready', 'use_specific_skill', 'lowest_mobility'),
          makeBaseRule('mg_2_4', 'always', 'basic_attack', 'nearest'),
        ]),
        makeStance(3, [
          makeBaseRule('mg_3_1', 'has_consumable', 'use_potion', 'self', { breaksCommitment: true }),
          makeBaseRule('mg_3_2', 'self_flanked', 'retreat_n_tiles', 'nearest'),
          makeBaseRule('mg_3_3', 'always', 'kite_retreat', 'nearest'),
        ]),
      ];

    case 'merchant':
      return [
        makeStance(0, [
          makeBaseRule('mc_0_1', 'self_hp_below', 'use_potion', 'self', { threshold: 35, breaksCommitment: true }),
          makeBaseRule('mc_0_2', 'objective_active', 'pursue_objective', 'nearest'),
          makeBaseRule('mc_0_3', 'skill_ready', 'use_specific_skill', 'nearest'),
          makeBaseRule('mc_0_4', 'always', 'basic_attack', 'nearest'),
        ]),
        makeStance(1, [
          makeBaseRule('mc_1_1', 'self_hp_below', 'use_potion', 'self', { threshold: 30, breaksCommitment: true }),
          makeBaseRule('mc_1_2', 'skill_ready', 'use_specific_skill', 'highest_max_hp'),
          makeBaseRule('mc_1_3', 'always', 'basic_attack', 'highest_max_hp'),
        ]),
        makeStance(2, [
          makeBaseRule('mc_2_1', 'ally_hp_below', 'use_potion', 'lowest_hp_ally', { threshold: 45, breaksCommitment: true }),
          makeBaseRule('mc_2_2', 'skill_ready', 'use_buff_or_control_skill', 'self'),
          makeBaseRule('mc_2_3', 'always', 'escort_ally', 'escort_target'),
        ]),
        makeStance(3, [
          makeBaseRule('mc_3_1', 'has_consumable', 'use_potion', 'self', { breaksCommitment: true }),
          makeBaseRule('mc_3_2', 'self_hp_below', 'retreat_n_tiles', 'nearest', { threshold: 45 }),
          makeBaseRule('mc_3_3', 'always', 'group_up', 'nearest'),
        ]),
      ];

    case 'acolyte':
      // Postura 1 "Sustentação": purifica, cura, buffa o grupo inteiro e escolta a distância segura!
      return [
        makeStance(0, [
          makeBaseRule('ac_0_1', 'ally_has_condition', 'use_heal_skill', 'ally_under_condition', {
            conditionFilter: 'any',
            breaksCommitment: true,
          }),
          makeBaseRule('ac_0_2', 'ally_hp_below', 'use_heal_skill', 'lowest_hp_ally', { threshold: 50 }),
          makeBaseRule('ac_0_3', 'skill_ready', 'use_buff_or_control_skill', 'ally_missing_buff'),
          makeBaseRule('ac_0_4', 'always', 'escort_ally', 'escort_target', { actionDistance: 3 }),
          makeBaseRule('ac_0_5', 'always', 'basic_attack', 'nearest'),
        ]),
        makeStance(1, [
          makeBaseRule('ac_1_1', 'ally_hp_below', 'use_heal_skill', 'lowest_hp_ally', { threshold: 65, breaksCommitment: true }),
          makeBaseRule('ac_1_2', 'skill_ready', 'use_buff_or_control_skill', 'ally_missing_buff'),
          makeBaseRule('ac_1_3', 'always', 'escort_ally', 'escort_target', { actionDistance: 3 }),
        ]),
        makeStance(2, [
          makeBaseRule('ac_2_1', 'ally_hp_below', 'use_heal_skill', 'lowest_hp_ally', { threshold: 35, breaksCommitment: true }),
          makeBaseRule('ac_2_2', 'skill_ready', 'use_specific_skill', 'vulnerable_element'),
          makeBaseRule('ac_2_3', 'always', 'basic_attack', 'vulnerable_element'),
        ]),
        makeStance(3, [
          makeBaseRule('ac_3_1', 'self_hp_below', 'use_heal_skill', 'self', { threshold: 55, breaksCommitment: true }),
          makeBaseRule('ac_3_2', 'has_consumable', 'use_potion', 'self'),
          makeBaseRule('ac_3_3', 'always', 'kite_retreat', 'nearest'),
        ]),
      ];

    case 'taekwon':
    default:
      return [
        makeStance(0, [
          makeBaseRule('tk_0_1', 'self_hp_below', 'use_potion', 'self', { threshold: 30, breaksCommitment: true }),
          makeBaseRule('tk_0_2', 'skill_ready', 'use_specific_skill', 'lowest_rd'),
          makeBaseRule('tk_0_3', 'always', 'basic_attack', 'lowest_hp'),
        ]),
        makeStance(1, [
          makeBaseRule('tk_1_1', 'enemies_in_area_3x3', 'use_aoe_skill', 'nearest', { threshold: 2, breaksCommitment: true }),
          makeBaseRule('tk_1_2', 'skill_ready', 'use_specific_skill', 'nearest'),
          makeBaseRule('tk_1_3', 'always', 'basic_attack', 'nearest'),
        ]),
        makeStance(2, [
          makeBaseRule('tk_2_1', 'self_flanked', 'disperse', 'nearest', { breaksCommitment: true }),
          makeBaseRule('tk_2_2', 'enemy_isolated', 'flank', 'most_isolated'),
          makeBaseRule('tk_2_3', 'always', 'basic_attack', 'most_isolated'),
        ]),
        makeStance(3, [
          makeBaseRule('tk_3_1', 'has_consumable', 'use_potion', 'self', { breaksCommitment: true }),
          makeBaseRule('tk_3_2', 'self_hp_below', 'retreat_n_tiles', 'nearest', { threshold: 45 }),
          makeBaseRule('tk_3_3', 'always', 'kite_retreat', 'nearest'),
        ]),
      ];
  }
}

export function buildClassBaseTransitions(profession: ProfessionId): DoctrineTransition[] {
  const safeProf = resolveProfessionId(profession);
  switch (safeProf) {
    case 'swordsman':
      return [
        makeBaseTransition('sw_tr_1', 'any', 3, 'self_hp_below', { threshold: 25 }),
        makeBaseTransition('sw_tr_2', 0, 1, 'ally_hp_below', { threshold: 40 }),
        makeBaseTransition('sw_tr_3', 0, 2, 'self_flanked'),
      ];
    case 'archer':
      return [
        makeBaseTransition('ar_tr_1', 'any', 3, 'self_hp_below', { threshold: 25 }),
        makeBaseTransition('ar_tr_2', 0, 1, 'self_flanked'),
        makeBaseTransition('ar_tr_3', 0, 2, 'enemy_casting'),
      ];
    case 'thief':
      return [
        makeBaseTransition('th_tr_1', 'any', 3, 'self_hp_below', { threshold: 25 }),
        makeBaseTransition('th_tr_2', 0, 1, 'enemy_hp_below', { threshold: 35 }),
        makeBaseTransition('th_tr_3', 0, 2, 'enemy_rd_above', { threshold: 8 }),
      ];
    case 'gunslinger':
      return [
        makeBaseTransition('gs_tr_1', 'any', 3, 'self_flanked'),
        makeBaseTransition('gs_tr_2', 'any', 2, 'self_pm_below', { threshold: 20 }),
        makeBaseTransition('gs_tr_3', 0, 1, 'enemies_in_area_3x3', { threshold: 2 }),
      ];
    case 'mage':
      return [
        makeBaseTransition('mg_tr_1', 'any', 3, 'self_hp_below', { threshold: 30 }),
        makeBaseTransition('mg_tr_2', 0, 1, 'enemies_in_area_3x3', { threshold: 2 }),
        makeBaseTransition('mg_tr_3', 1, 2, 'enemy_casting'),
      ];
    case 'merchant':
      return [
        makeBaseTransition('mc_tr_1', 'any', 3, 'self_hp_below', { threshold: 25 }),
        makeBaseTransition('mc_tr_2', 0, 2, 'ally_hp_below', { threshold: 40 }),
        makeBaseTransition('mc_tr_3', 0, 1, 'enemy_rd_above', { threshold: 8 }),
      ];
    case 'acolyte':
      return [
        makeBaseTransition('ac_tr_1', 'any', 3, 'self_hp_below', { threshold: 30 }),
        makeBaseTransition('ac_tr_2', 2, 0, 'ally_hp_below', { threshold: 45 }),
        makeBaseTransition('ac_tr_3', 0, 1, 'ally_without_cover'),
      ];
    case 'taekwon':
    default:
      return [
        makeBaseTransition('tk_tr_1', 'any', 3, 'self_hp_below', { threshold: 25 }),
        makeBaseTransition('tk_tr_2', 0, 1, 'enemies_in_area_3x3', { threshold: 2 }),
        makeBaseTransition('tk_tr_3', 0, 2, 'self_flanked'),
      ];
  }
}

export function createDefaultDoctrineForProfession(
  profession: ProfessionId,
  targetAllyDraftId?: string | null,
  initialStanceIndex: DoctrineStanceIndex = 0,
): DoctrineProfile {
  const safeProf = resolveProfessionId(profession);
  const stances = buildClassBaseStances(safeProf);
  const transitions = buildClassBaseTransitions(safeProf);
  const archetypeId = getDefaultPersonaForUnit({ profession: safeProf, hasShield: false });
  return {
    version: 2,
    profession: safeProf,
    archetypeId,
    name: stances[initialStanceIndex].name,
    targetAllyDraftId: targetAllyDraftId ?? null,
    initialStanceIndex,
    stances,
    transitions,
    rules: stances[initialStanceIndex].rules.map((r) => ({ ...r })),
    customModified: false,
  };
}

/**
 * Garante que qualquer DoctrineProfile (v1 legado ou v2) esteja normalizado para v2
 * com exatamente 4 posturas fixas da classe e teto de 8 regras / 6 transições.
 */
export function ensureDoctrineV2(
  profile: DoctrineProfile | undefined,
  profession: ProfessionId,
  targetAllyDraftId?: string | null,
): DoctrineProfile {
  const safeProf = resolveProfessionId(profession);
  if (!profile) {
    return createDefaultDoctrineForProfession(safeProf, targetAllyDraftId);
  }
  const base = createDefaultDoctrineForProfession(
    safeProf,
    profile.targetAllyDraftId ?? targetAllyDraftId,
    profile.initialStanceIndex ?? 0,
  );

  if (profile.version === 2 && profile.stances && profile.stances.length === 4) {
    const headers = CLASS_STANCE_HEADERS[safeProf];
    const normalizedStances = profile.stances.map((st, idx) => {
      const sIdx = idx as DoctrineStanceIndex;
      // Enforce max 1 breaksCommitment per stance
      let seenBreaker = false;
      const cleanRules = st.rules.slice(0, MAX_RULES_PER_STANCE).map((r) => {
        const nextBreak = Boolean(r.breaksCommitment && !seenBreaker);
        if (nextBreak) seenBreaker = true;
        return { ...r, breaksCommitment: nextBreak };
      });
      return {
        index: sIdx,
        name: headers[sIdx].name, // Nomes das 4 posturas são fixos pela classe (Seção 1.2)
        description: headers[sIdx].description,
        pmFloorPct: Math.max(0, Math.min(80, Math.round(st.pmFloorPct ?? headers[sIdx].defaultPmFloorPct))),
        defaultAction: st.defaultAction ?? headers[sIdx].defaultAction,
        rules: cleanRules,
      };
    }) as [DoctrineStance, DoctrineStance, DoctrineStance, DoctrineStance];

    const initIdx: DoctrineStanceIndex =
      profile.initialStanceIndex !== undefined &&
      profile.initialStanceIndex >= 0 &&
      profile.initialStanceIndex <= 3
        ? profile.initialStanceIndex
        : 0;

    return {
      version: 2,
      profession: safeProf,
      archetypeId: profile.archetypeId ?? base.archetypeId,
      name: normalizedStances[initIdx].name,
      targetAllyDraftId: profile.targetAllyDraftId ?? targetAllyDraftId ?? null,
      initialStanceIndex: initIdx,
      stances: normalizedStances,
      transitions: (profile.transitions ?? base.transitions ?? []).slice(0, MAX_TRANSITIONS).map((t) => ({
        ...t,
      })),
      rules: normalizedStances[initIdx].rules.map((r) => ({ ...r })),
      customModified: profile.customModified,
    };
  }

  // Upgrade v1 profile: preserve custom rules inside Stance 0 if modified
  if (profile.customModified && profile.rules && profile.rules.length > 0 && base.stances) {
    base.stances[0] = {
      ...base.stances[0],
      rules: profile.rules.slice(0, MAX_RULES_PER_STANCE).map((r) => ({ ...r, isOverridden: true })),
    };
    base.rules = base.stances[0].rules.map((r) => ({ ...r }));
    base.customModified = true;
  }
  return base;
}

export function createDoctrineFromArchetype(
  archetypeId: AiPersonaId,
  targetAllyDraftId?: string | null,
  profession: ProfessionId = 'swordsman',
): DoctrineProfile {
  const base = createDefaultDoctrineForProfession(profession, targetAllyDraftId);
  base.archetypeId = archetypeId;
  return base;
}

function cloneConditionClause(c?: DoctrineConditionClause): DoctrineConditionClause | undefined {
  if (!c) return undefined;
  return {
    ...c,
    pointCoord: c.pointCoord ? { ...c.pointCoord } : undefined,
  };
}

function cloneRule(r: DoctrineRule): DoctrineRule {
  return {
    ...r,
    pointCoord: r.pointCoord ? { ...r.pointCoord } : undefined,
    secondaryCondition: cloneConditionClause(r.secondaryCondition),
  };
}

function cloneTransition(t: DoctrineTransition): DoctrineTransition {
  return {
    ...t,
    pointCoord: t.pointCoord ? { ...t.pointCoord } : undefined,
    secondaryCondition: cloneConditionClause(t.secondaryCondition),
  };
}

export function cloneDoctrineProfile(profile: DoctrineProfile): DoctrineProfile {
  return {
    version: profile.version,
    profession: profile.profession,
    archetypeId: profile.archetypeId,
    name: profile.name,
    targetAllyDraftId: profile.targetAllyDraftId ?? null,
    initialStanceIndex: profile.initialStanceIndex ?? 0,
    customModified: profile.customModified,
    rules: profile.rules.map(cloneRule),
    stances: profile.stances
      ? (profile.stances.map((s) => ({
          ...s,
          rules: s.rules.map(cloneRule),
        })) as [DoctrineStance, DoctrineStance, DoctrineStance, DoctrineStance])
      : undefined,
    transitions: profile.transitions ? profile.transitions.map(cloneTransition) : undefined,
  };
}

export function resolveDoctrineForDraft(draft: UnitCustomizationDraft): DoctrineProfile {
  const prof = resolveProfessionId(draft.profession);
  return ensureDoctrineV2(draft.doctrine, prof, draft.defaultAutoPersonaTargetDraftId);
}

export function resolveDoctrineForUnit(unit: CombatUnit): DoctrineProfile {
  const prof = resolveProfessionId(unit.profession);
  return ensureDoctrineV2(unit.doctrine, prof);
}

// ============================================================================
// Herança Híbrida & Diff Visual ([C] vs [C+n]) — Seções 1.1 e 1.8
// ============================================================================

function clauseSignature(c: Partial<DoctrineConditionClause> & { condition: DoctrineConditionId }): string {
  return [
    c.negate ? '!' : '',
    c.condition,
    c.comparator ?? '',
    c.threshold ?? '',
    c.thresholdMax ?? '',
    c.quantifier ?? '',
    c.conditionFilter ?? '',
    c.skillId ?? '',
    c.tagId ?? '',
    c.compareMetric ?? '',
    c.matchPhase ?? '',
    c.actionStateFilter ?? '',
    c.pointCoord ? `${c.pointCoord.x},${c.pointCoord.z}` : '',
  ].join(':');
}

function ruleSignature(r: DoctrineRule): string {
  return [
    r.enabled ? '1' : '0',
    clauseSignature(r),
    r.secondaryCondition ? `AND(${clauseSignature(r.secondaryCondition)})` : '',
    r.action,
    r.targetPriority,
    r.targetAllyDraftId ?? '',
    r.targetSide ?? '',
    r.actionDistance ?? '',
    r.actionTagId ?? '',
    r.actionTagScope ?? '',
    r.actionTagExclusive ? 'X' : '',
    r.breaksCommitment ? 'B' : '',
  ].join('|');
}

function transitionSignature(t: DoctrineTransition): string {
  return [
    t.enabled ? '1' : '0',
    t.fromStance,
    t.toStance,
    clauseSignature(t),
    t.secondaryCondition ? `AND(${clauseSignature(t.secondaryCondition)})` : '',
  ].join('|');
}

export interface DoctrineDiffReport {
  overrideCount: number;
  badge: string; // '[C]' or '[C+n]'
  overriddenRuleIdsByStance: Record<DoctrineStanceIndex, Set<string>>;
  overriddenTransitionIds: Set<string>;
  pmFloorOverriddenByStance: Record<DoctrineStanceIndex, boolean>;
}

export function computeDoctrineDiff(
  profile: DoctrineProfile,
  profession: ProfessionId,
): DoctrineDiffReport {
  const normalized = ensureDoctrineV2(profile, profession);
  const base = createDefaultDoctrineForProfession(profession);
  const overriddenRuleIdsByStance: Record<DoctrineStanceIndex, Set<string>> = {
    0: new Set(),
    1: new Set(),
    2: new Set(),
    3: new Set(),
  };
  const pmFloorOverriddenByStance: Record<DoctrineStanceIndex, boolean> = {
    0: false,
    1: false,
    2: false,
    3: false,
  };
  let overrideCount = 0;

  for (const idx of [0, 1, 2, 3] as DoctrineStanceIndex[]) {
    const curSt = normalized.stances![idx];
    const baseSt = base.stances![idx];
    if (curSt.pmFloorPct !== baseSt.pmFloorPct) {
      pmFloorOverriddenByStance[idx] = true;
      overrideCount += 1;
    }
    for (let rIdx = 0; rIdx < curSt.rules.length; rIdx++) {
      const curRule = curSt.rules[rIdx];
      const baseRule = baseSt.rules[rIdx];
      if (!baseRule || ruleSignature(curRule) !== ruleSignature(baseRule)) {
        overriddenRuleIdsByStance[idx].add(curRule.id);
        overrideCount += 1;
      }
    }
    if (curSt.rules.length < baseSt.rules.length) {
      overrideCount += baseSt.rules.length - curSt.rules.length;
    }
  }

  const overriddenTransitionIds = new Set<string>();
  const curTrs = normalized.transitions ?? [];
  const baseTrs = base.transitions ?? [];
  for (let i = 0; i < curTrs.length; i++) {
    const curT = curTrs[i];
    const baseT = baseTrs[i];
    if (!baseT || transitionSignature(curT) !== transitionSignature(baseT)) {
      overriddenTransitionIds.add(curT.id);
      overrideCount += 1;
    }
  }
  if (curTrs.length < baseTrs.length) {
    overrideCount += baseTrs.length - curTrs.length;
  }

  return {
    overrideCount,
    badge: overrideCount === 0 ? '[C]' : `[C+${overrideCount}]`,
    overriddenRuleIdsByStance,
    overriddenTransitionIds,
    pmFloorOverriddenByStance,
  };
}

// ============================================================================
// Formatação de Regras e Transições (Seção 1.1 & 1.7)
// ============================================================================

export function formatDoctrineClauseLabel(
  clause: Partial<DoctrineConditionClause> & { condition: DoctrineConditionId },
  skillNameLookup?: (skillId: string) => string | undefined,
): string {
  const cond = DOCTRINE_CONDITION_MAP[clause.condition];
  if (!cond) return clause.condition;
  const parts: string[] = [];
  if (clause.negate) parts.push('NÃO');

  if (cond.hasQuantifier && clause.quantifier && clause.quantifier !== 'at_least_n') {
    const q = DOCTRINE_QUANTIFIER_OPTIONS.find((o) => o.id === clause.quantifier);
    if (q) parts.push(q.shortLabel);
  }

  let body = cond.shortLabel;
  if (clause.condition === 'skill_ready' && clause.skillId) {
    body = `${skillNameLookup?.(clause.skillId) ?? clause.skillId} pronta`;
  } else if (cond.hasTagPicker && clause.tagId) {
    body = `${cond.shortLabel} [${DOCTRINE_TAG_LABELS[clause.tagId] ?? clause.tagId}]`;
  } else if (cond.hasCompareMetric && clause.compareMetric) {
    const m = DOCTRINE_COMPARE_METRIC_OPTIONS.find((o) => o.id === clause.compareMetric);
    const cmp = DOCTRINE_COMPARATOR_OPTIONS.find((o) => o.id === (clause.comparator ?? 'gt'));
    body = `Meu ${m?.label ?? clause.compareMetric} ${cmp?.symbol ?? '>'} Alvo`;
  } else if (cond.hasMatchPhase && clause.matchPhase) {
    const ph = DOCTRINE_MATCH_PHASE_OPTIONS.find((o) => o.id === clause.matchPhase);
    body = `Fase: ${ph?.label ?? clause.matchPhase}`;
  } else if (cond.hasActionStateFilter && clause.actionStateFilter) {
    const st = DOCTRINE_ACTION_STATE_OPTIONS.find((o) => o.id === clause.actionStateFilter);
    body = `Ação: ${st?.label ?? clause.actionStateFilter}`;
  } else if (cond.hasStatusFilter) {
    const flt = DOCTRINE_STATUS_FILTER_OPTIONS.find(
      (o) => o.id === (clause.conditionFilter ?? 'any'),
    );
    body =
      clause.conditionFilter && clause.conditionFilter !== 'any'
        ? `${cond.shortLabel} (${flt?.label ?? clause.conditionFilter})`
        : cond.shortLabel;
  }

  if (cond.hasPointCoord && clause.pointCoord) {
    body += ` (${clause.pointCoord.x},${clause.pointCoord.z})`;
  }

  if (cond.hasThreshold && clause.threshold !== undefined) {
    const unit = cond.thresholdUnit === '%' ? '%' : cond.thresholdUnit ? ` ${cond.thresholdUnit}` : '';
    const skipThreshold =
      cond.hasQuantifier &&
      clause.quantifier &&
      clause.quantifier !== 'at_least_n';
    if (!skipThreshold) {
      if (cond.hasComparator && clause.comparator === 'between') {
        const hi = clause.thresholdMax ?? clause.threshold;
        body = `${body} entre ${clause.threshold}${unit} e ${hi}${unit}`;
      } else if (cond.hasComparator && clause.comparator) {
        const cmp = DOCTRINE_COMPARATOR_OPTIONS.find((o) => o.id === clause.comparator);
        body = `${body} ${cmp?.symbol ?? '≥'} ${clause.threshold}${unit}`;
      } else {
        body = `${body} ${clause.threshold}${unit}`;
      }
    }
  }

  parts.push(body.trim());
  return parts.join(' ').trim();
}

export function formatDoctrineConditionLabel(
  condition: DoctrineConditionId,
  threshold?: number,
  conditionFilter?: DoctrineStatusFilter,
  skillId?: string,
  skillNameLookup?: (skillId: string) => string | undefined,
): string {
  return formatDoctrineClauseLabel(
    { condition, threshold, conditionFilter, skillId },
    skillNameLookup,
  );
}

export function formatDoctrineRuleSummary(
  rule: DoctrineRule,
  skillNameLookup?: (skillId: string) => string | undefined,
  allyNameLookup?: (draftId: string) => string | undefined,
): string {
  const act = DOCTRINE_ACTION_MAP[rule.action];
  const tgt = DOCTRINE_TARGET_MAP[rule.targetPriority];
  const condA = formatDoctrineClauseLabel(rule, skillNameLookup);
  const condText = rule.secondaryCondition
    ? `${condA} E ${formatDoctrineClauseLabel(rule.secondaryCondition, skillNameLookup)}`
    : condA;

  let actText = act?.shortLabel ?? rule.action;
  if (rule.action === 'use_specific_skill' && rule.skillId) {
    actText = skillNameLookup?.(rule.skillId) ?? rule.skillId;
  } else if (rule.action === 'use_specific_skill') {
    actText = 'Melhor habilidade';
  } else if (rule.action === 'keep_distance_from_ally') {
    actText = `Escoltar (${rule.actionDistance ?? 3} cas.)`;
  } else if (rule.action === 'escort_ally') {
    const d = rule.actionDistance ?? 3;
    actText = `Escoltar (${d} cas. de dist.)`;
  } else if (
    rule.action === 'apply_tag_enemy' ||
    rule.action === 'apply_tag_ally' ||
    rule.action === 'apply_tag_self'
  ) {
    const tagLbl = DOCTRINE_TAG_LABELS[rule.actionTagId ?? 'focus'] ?? 'Foco';
    const scopeLbl = rule.actionTagScope === 'private' ? 'priv.' : 'time';
    const exclLbl = rule.actionTagExclusive ? ', excl.' : '';
    actText = `${actText} [${tagLbl} · ${scopeLbl}${exclLbl}]`;
  }

  let tgtText = '';
  if (!act?.noTargetNeeded) {
    const resolvedAlly = rule.targetAllyDraftId
      ? rule.targetAllyDraftId === 'self'
        ? 'Si mesmo'
        : (allyNameLookup?.(rule.targetAllyDraftId) ?? 'Aliado escolhido')
      : null;
    const baseTgtLabel = resolvedAlly ?? tgt?.shortLabel ?? rule.targetPriority;
    const sideSuffix =
      rule.action === 'use_specific_skill' && rule.targetSide
        ? rule.targetSide === 'enemy'
          ? ' (Inimigo)'
          : resolvedAlly
            ? ''
            : ' (Aliado)'
        : '';
    const prep =
      rule.action === 'keep_distance_from_ally' || rule.action === 'escort_ally' ? ' ' : ' em ';
    tgtText = `${prep}${baseTgtLabel}${sideSuffix}`;
  }
  return `SE ${condText}, ENTÃO ${actText}${tgtText}`;
}

export function formatDoctrineTransitionSummary(
  tr: DoctrineTransition,
  stances: [DoctrineStance, DoctrineStance, DoctrineStance, DoctrineStance],
  skillNameLookup?: (skillId: string) => string | undefined,
): string {
  const fromLabel = tr.fromStance === 'any' ? 'Qualquer postura' : stances[tr.fromStance]?.name ?? `#${tr.fromStance + 1}`;
  const toLabel = stances[tr.toStance]?.name ?? `#${tr.toStance + 1}`;
  const condA = formatDoctrineClauseLabel(tr, skillNameLookup);
  const condText = tr.secondaryCondition
    ? `${condA} E ${formatDoctrineClauseLabel(tr.secondaryCondition, skillNameLookup)}`
    : condA;
  return `${fromLabel} → ${toLabel} SE ${condText}`;
}

// ============================================================================
// Seção 1.8 — Painel de Diagnóstico (Detector de Regras Mortas + Custo de PM)
// ============================================================================

export interface DoctrineDiagnosticIssue {
  severity: 'error' | 'warning';
  stanceIndex: DoctrineStanceIndex | 'transitions';
  ruleIndex?: number;
  ruleId?: string;
  message: string;
}

export interface StancePmEstimate {
  stanceIndex: DoctrineStanceIndex;
  stanceName: string;
  pmFloorPct: number;
  pmFloorValue: number;
  estimatedRoomPmCost: number;
  status: 'comfortable' | 'tight' | 'deficit';
}

export interface DoctrineDiagnosticReport {
  issues: DoctrineDiagnosticIssue[];
  pmEstimates: StancePmEstimate[];
  maxPm: number;
  betweenRoomRecoveryPm: number;
  worstEstimatedPmCost: number;
}

export function analyzeDoctrineDiagnostics(
  profile: DoctrineProfile,
  profession: ProfessionId,
  learnedSkills: SkillDefinition[],
  maxPm: number,
): DoctrineDiagnosticReport {
  const normalized = ensureDoctrineV2(profile, profession);
  const stances = normalized.stances!;
  const skillById = new Map(learnedSkills.map((s) => [s.id, s]));
  const issues: DoctrineDiagnosticIssue[] = [];
  const pmEstimates: StancePmEstimate[] = [];

  const avgSkillPm =
    learnedSkills.length > 0
      ? learnedSkills.reduce((acc, s) => acc + Math.max(0, s.pmCost), 0) / learnedSkills.length
      : 4;

  for (const stance of stances) {
    let seenUnconditional = false;
    let unconditionalIdx = -1;
    let estimatedPm = 0;
    const floorPm = Math.round((maxPm * stance.pmFloorPct) / 100);
    const usablePm = Math.max(0, maxPm - floorPm);

    for (let i = 0; i < stance.rules.length; i++) {
      const r = stance.rules[i];
      if (!r.enabled) continue;

      // 1. Regra após 'always' incondicional nunca dispara
      if (seenUnconditional) {
        issues.push({
          severity: 'error',
          stanceIndex: stance.index,
          ruleIndex: i + 1,
          ruleId: r.id,
          message: `Regra #${i + 1} (${stance.name}) é morta: a Regra #${unconditionalIdx + 1} acima ("Sempre") captura todos os casos.`,
        });
      }

      const isPassThroughAction =
        r.action.startsWith('apply_tag_') ||
        r.action === 'use_buff_or_control_skill' ||
        r.action === 'use_heal_skill' ||
        r.action === 'escort_ally' ||
        r.action === 'keep_distance_from_ally';

      const isUnconditionalAlways =
        r.condition === 'always' &&
        !r.negate &&
        !r.secondaryCondition &&
        !isPassThroughAction;

      if (isUnconditionalAlways && !seenUnconditional) {
        seenUnconditional = true;
        unconditionalIdx = i;
      }

      // 2. Sombra por regra superior idêntica ou mais ampla (apenas para regras simples sem AND/NOT/comparador)
      if (!r.negate && !r.secondaryCondition && !r.comparator && !r.quantifier) {
        for (let prevIdx = 0; prevIdx < i; prevIdx++) {
          const prev = stance.rules[prevIdx];
          if (!prev.enabled) continue;
          if (prev.negate || prev.secondaryCondition || prev.comparator || prev.quantifier) continue;
          if (prev.condition !== r.condition) continue;
          const meta = DOCTRINE_CONDITION_MAP[r.condition];
          const prevIsAlwaysTrueOverCur =
            (!meta?.hasThreshold && !meta?.hasStatusFilter && !meta?.needsSkillId && !meta?.hasTagPicker && !meta?.hasMatchPhase && !meta?.hasActionStateFilter) ||
            (meta?.hasStatusFilter &&
              ((prev.conditionFilter ?? 'any') === 'any' ||
                prev.conditionFilter === r.conditionFilter)) ||
            (meta?.hasThreshold &&
              prev.threshold !== undefined &&
              r.threshold !== undefined &&
              ((r.condition.endsWith('_below') && prev.threshold >= r.threshold) ||
                ((r.condition.endsWith('_above') ||
                  r.condition === 'enemies_in_area_3x3' ||
                  r.condition === 'distance_to_target_gt') &&
                  prev.threshold <= r.threshold))) ||
            (meta?.needsSkillId && (!prev.skillId || prev.skillId === r.skillId));

          if (prevIsAlwaysTrueOverCur && prev.action === r.action && !r.action.startsWith('apply_tag_')) {
            issues.push({
              severity: 'warning',
              stanceIndex: stance.index,
              ruleIndex: i + 1,
              ruleId: r.id,
              message: `Regra #${i + 1} (${stance.name}) está sombreada pela Regra #${prevIdx + 1} com o mesmo gatilho mais amplo.`,
            });
            break;
          }
        }
      }

      // 3. Skill não aprendida
      if (r.skillId && !skillById.has(r.skillId)) {
        issues.push({
          severity: 'error',
          stanceIndex: stance.index,
          ruleIndex: i + 1,
          ruleId: r.id,
          message: `Regra #${i + 1} (${stance.name}) referencia uma habilidade ainda não aprendida pelo herói.`,
        });
      }

      // 4. Conflito de piso de PM e estimativa de custo de PM em sala de 32s (8 rodadas)
      let rulePmCost = 0;
      let expectedCastsInRoom = 0;
      if (r.action === 'use_specific_skill' || r.action === 'use_best_damage_skill' || r.action === 'use_aoe_skill') {
        const sk = r.skillId ? skillById.get(r.skillId) : learnedSkills[0];
        rulePmCost = sk ? sk.pmCost : Math.round(avgSkillPm);
        const cdSec = Math.max(4, (sk?.cooldown ?? 1) * 4);
        expectedCastsInRoom = r.condition === 'always' || r.condition === 'skill_ready' ? Math.min(5, Math.floor(32 / cdSec)) : Math.min(3, Math.max(1, Math.floor(20 / cdSec)));
      } else if (r.action === 'use_heal_skill') {
        const healSk = learnedSkills.find(
          (s) => (s.healBase ?? 0) > 0 || (s.cleanseNegativeCount ?? 0) > 0,
        );
        rulePmCost = healSk ? healSk.pmCost : 4;
        expectedCastsInRoom = 2.5;
      } else if (r.action === 'use_buff_or_control_skill') {
        const buffSk = learnedSkills.find((s) => s.pmCost > 0);
        rulePmCost = buffSk ? buffSk.pmCost : 3;
        expectedCastsInRoom = 1.5;
      }

      if (rulePmCost > 0 && rulePmCost > usablePm && maxPm > 0) {
        issues.push({
          severity: 'warning',
          stanceIndex: stance.index,
          ruleIndex: i + 1,
          ruleId: r.id,
          message: `Regra #${i + 1} (${stance.name}) custa ${rulePmCost} PM, mas o piso de ${stance.pmFloorPct}% deixa só ${usablePm} PM gastáveis.`,
        });
      }
      estimatedPm += rulePmCost * expectedCastsInRoom;
    }

    const roundedEst = Math.round(estimatedPm);
    const status: 'comfortable' | 'tight' | 'deficit' =
      maxPm <= 0
        ? 'comfortable'
        : roundedEst > usablePm * 1.15
          ? 'deficit'
          : roundedEst > usablePm * 0.8
            ? 'tight'
            : 'comfortable';

    pmEstimates.push({
      stanceIndex: stance.index,
      stanceName: stance.name,
      pmFloorPct: stance.pmFloorPct,
      pmFloorValue: floorPm,
      estimatedRoomPmCost: roundedEst,
      status,
    });
  }

  // 5. Checar transições inválidas (origem === destino)
  for (let i = 0; i < (normalized.transitions ?? []).length; i++) {
    const tr = normalized.transitions![i];
    if (!tr.enabled) continue;
    if (tr.fromStance !== 'any' && tr.fromStance === tr.toStance) {
      issues.push({
        severity: 'warning',
        stanceIndex: 'transitions',
        ruleIndex: i + 1,
        ruleId: tr.id,
        message: `Transição #${i + 1} aponta da postura ${stances[tr.toStance].name} para ela mesma.`,
      });
    }
  }

  const betweenRoomRecoveryPm = Math.round(maxPm * 0.6);
  const worstEstimatedPmCost = pmEstimates.reduce(
    (mx, e) => Math.max(mx, e.estimatedRoomPmCost),
    0,
  );

  return {
    issues,
    pmEstimates,
    maxPm,
    betweenRoomRecoveryPm,
    worstEstimatedPmCost,
  };
}

// ============================================================================
// Presets Salvos
// ============================================================================

export function loadDoctrinePresets(): DoctrinePreset[] {
  try {
    const raw = window.localStorage.getItem(DOCTRINE_PRESETS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (p): p is DoctrinePreset =>
        Boolean(p && typeof p.id === 'string' && typeof p.name === 'string' && p.profile),
    );
  } catch {
    return [];
  }
}

export function saveDoctrinePreset(
  name: string,
  profile: DoctrineProfile,
  professionHint: ProfessionId | 'any' = 'any',
): DoctrinePreset[] {
  const cleanName = name.trim().slice(0, 36) || profile.name;
  const existing = loadDoctrinePresets();
  const nextPreset: DoctrinePreset = {
    id: createDoctrineRuleId('preset'),
    name: cleanName,
    professionHint,
    profile: {
      ...cloneDoctrineProfile(profile),
      name: cleanName,
      customModified: true,
    },
    createdAt: Date.now(),
  };
  const next = [nextPreset, ...existing.filter((p) => p.name !== cleanName)].slice(0, 24);
  try {
    window.localStorage.setItem(DOCTRINE_PRESETS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
  return next;
}

export function deleteDoctrinePreset(presetId: string): DoctrinePreset[] {
  const next = loadDoctrinePresets().filter((p) => p.id !== presetId);
  try {
    window.localStorage.setItem(DOCTRINE_PRESETS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors
  }
  return next;
}

export { AI_PERSONA_LIST, AI_PERSONAS };
