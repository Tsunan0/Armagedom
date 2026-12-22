import { computeCanonicalAttributeCap } from './canonicalCombat';
import { PROFESSION_DEFINITIONS, resolveProfessionId } from './professions';
import {
  AttributeKey,
  HeroSkillMap,
  ProfessionId,
  SkillDefinition,
  SkillTreeNode,
  UnitCombatSummary,
  UnitCustomizationDraft,
  WeaponCategory,
} from './types';

export const RESPEC_GOLD_COST = 30;
export const MAX_HERO_LEVEL = 15;

// Cumulative XP needed to reach each hero level (1..15)
export const HERO_XP_THRESHOLDS: Record<number, number> = {
  1: 0,
  2: 40,
  3: 95,
  4: 165,
  5: 250,
  6: 350,
  7: 470,
  8: 610,
  9: 770,
  10: 950,
  11: 1150,
  12: 1380,
  13: 1640,
  14: 1930,
  15: 2250,
};

export function getXpForNextHeroLevel(level: number): number | null {
  if (level >= MAX_HERO_LEVEL) return null;
  return HERO_XP_THRESHOLDS[level + 1] ?? null;
}

export function getTotalSkillPointsForLevel(level: number): number {
  return Math.max(1, level);
}

export function getTotalAttributePointsForLevel(level: number): number {
  return Math.max(0, (Math.floor(level) - 1) *2);
}

export function getSpentSkillPoints(skills?: HeroSkillMap): number {
  if (!skills) return 0;
  return Object.values(skills).reduce((sum, lvl) => sum + Math.max(0, lvl || 0), 0);
}

export function getSpentAttributePoints(
  allocated?: Partial<Record<AttributeKey, number>>,
): number {
  if (!allocated) return 0;
  return Object.values(allocated).reduce((sum, v) => sum + Math.max(0, v || 0), 0);
}

export function getSkillLevel(skills: HeroSkillMap | undefined, skillId: string): number {
  return Math.max(0, skills?.[skillId] ?? 0);
}

export function addHeroXpToDraft(
  draft: UnitCustomizationDraft,
  xpGained: number,
): {
  draft: UnitCustomizationDraft;
  prevLevel: number;
  newLevel: number;
  skillPointsGained: number;
  attributePointsGained: number;
} {
  const prevLevel = Math.max(1, draft.level ?? 1);
  const nextXp = (draft.xp ?? 0) + Math.max(0, xpGained);
  let newLevel = prevLevel;
  while (newLevel < MAX_HERO_LEVEL) {
    const req = HERO_XP_THRESHOLDS[newLevel + 1];
    if (req !== undefined && nextXp >= req) {
      newLevel += 1;
    } else {
      break;
    }
  }
  const levelsGained = newLevel - prevLevel;
  return {
    draft: {
      ...draft,
      level: newLevel,
      xp: nextXp,
      skillPoints: (draft.skillPoints ?? 1) + levelsGained,
      attributePoints: (draft.attributePoints ?? 0) + levelsGained*2,
    },
    prevLevel,
    newLevel,
    skillPointsGained: levelsGained,
    attributePointsGained: levelsGained*2,
  };
}

export interface CombatImpactXpAllocation {
  draftId: string;
  impactScore: number;
  impactPct: number;
  floorXp: number;
  impactBonusXp: number;
  totalXp: number;
}

/**
 * Computes a combatant's combat relevance ("impact") from combat metrics:
 * Dano, PV perdido, Cura, Dano mitigado (físico + mágico), Abates, Esquivas, Buffs e Debuffs.
 */
export function computeUnitCombatImpact(summary?: UnitCombatSummary | null): number {
  if (!summary) return 0;
  const mitigated =
    Math.max(0, summary.physicalMitigated ?? 0) +
    Math.max(0, summary.magicMitigated ?? 0);
  const raw =
    Math.max(0, summary.damageDealt ?? 0) * 1.0 +
    Math.max(0, summary.hpLost ?? 0) * 0.55 +
    Math.max(0, summary.healingDone ?? 0) * 1.25 +
    mitigated * 1.15 +
    Math.max(0, summary.kills ?? 0) * 25 +
    Math.max(0, summary.dodges ?? 0) * 12 +
    Math.max(0, summary.buffsApplied ?? 0) * 20 +
    Math.max(0, summary.debuffsApplied ?? 0) * 20;
  return Math.round(raw * 10) / 10;
}

/**
 * Distributes a room's total XP budget exclusively among participating heroes:
 * - 45% of the room budget is split equally as a guaranteed minimum floor per participant
 *   (e.g. 100 XP budget with 3 heroes -> 15 XP guaranteed each = 45 XP total floor).
 * - The remaining 55% is divided proportionally by each hero's combat impact score.
 */
export function distributeCombatXpPool(
  roomXpBudget: number,
  participants: Array<{ draftId: string; summary?: UnitCombatSummary | null }>,
  floorRatio = 0.45,
): Record<string, CombatImpactXpAllocation> {
  const result: Record<string, CombatImpactXpAllocation> = {};
  const count = participants.length;
  if (count === 0) return result;

  const totalBudget = Math.max(count, Math.round(roomXpBudget));
  const perHeroFloor = Math.max(1, Math.floor((totalBudget * floorRatio) / count));
  const totalFloor = Math.min(totalBudget, perHeroFloor * count);
  const variablePool = Math.max(0, totalBudget - totalFloor);

  const scores = participants.map((p) => ({
    draftId: p.draftId,
    impactScore: computeUnitCombatImpact(p.summary),
  }));
  const totalImpact = scores.reduce((sum, s) => sum + s.impactScore, 0);

  // Proportional allocation with largest-remainder rounding so exact pool is preserved
  const rawShares = scores.map((s) => {
    const ratio = totalImpact > 0 ? s.impactScore / totalImpact : 1 / count;
    const exactBonus = variablePool * ratio;
    const baseBonus = Math.floor(exactBonus);
    return {
      draftId: s.draftId,
      impactScore: s.impactScore,
      ratio,
      baseBonus,
      remainder: exactBonus - baseBonus,
    };
  });

  let leftover = variablePool - rawShares.reduce((sum, r) => sum + r.baseBonus, 0);
  const byRemainder = [...rawShares].sort((a, b) => b.remainder - a.remainder);
  for (let i = 0; i < byRemainder.length && leftover > 0; i += 1) {
    byRemainder[i].baseBonus += 1;
    leftover -= 1;
  }

  for (const item of rawShares) {
    result[item.draftId] = {
      draftId: item.draftId,
      impactScore: item.impactScore,
      impactPct: Math.round(item.ratio * 100),
      floorXp: perHeroFloor,
      impactBonusXp: item.baseBonus,
      totalXp: perHeroFloor + item.baseBonus,
    };
  }

  return result;
}

// =====================================================================
// Universal Basic Maneuvers (Available to ALL Combatants)
// =====================================================================

export const UNIVERSAL_MANEUVERS: SkillDefinition[] = [
  {
    id: 'basic_attack',
    name: 'Ataque Básico',
    category: 'maneuver',
    paCost: 1,
    pmCost: 0,
    targetType: 'enemy_or_barrel',
    damageKind: 'physical',
    element: 'Neutro',
    useWeaponRange: true,
    range: 1,
    cooldown: 0,
    isBasicAttack: true,
    description:
      'Ataque contínuo regido pelo intervalo de ASPD (AGI/arma). Golpeia com a arma equipada (ou desarmado com mãos vazias).',
    synergyHint: 'Aplica passivas de perícia, elementos imbuídos, Crítico e Esquiva Perfeita.',
  },
  {
    id: 'maneuver_prepare',
    name: 'Preparar (Reação)',
    category: 'maneuver',
    paCost: 1,
    pmCost: 0,
    targetType: 'self',
    range: 0,
    cooldown: 0,
    isPrepareAction: true,
    description:
      'Ação de Doutrina (0,5s): Arma uma reação automática para disparar um ataque quando o gatilho declarado ocorrer no alcance.',
    synergyHint: 'Ideal para emboscar inimigos que avançam ou vigiar corredores e gargalos.',
  },
];

export const RELOAD_PA_SKILL: SkillDefinition = {
  id: 'maneuver_reload_pa',
  name: 'Recarregar',
  category: 'maneuver',
  paCost: 1,
  pmCost: 0,
  targetType: 'self',
  range: 0,
  cooldown: 0,
  isReloadAction: 'pa',
  description:
    '1 PA: Recarrega sua Besta 1M ou Pistola enquanto segura escudo/adaga na mão secundária.',
  synergyHint: 'Consome 1 PA quando a mão secundária está ocupada.',
};

// Monster generic dodge & sprint kept for monsters only
export const MONSTER_DODGE_SKILL: SkillDefinition = {
  id: 'dodge',
  name: 'Esquiva / Refúgio',
  category: 'monster',
  paCost: 1,
  pmCost: 0,
  targetType: 'self',
  range: 0,
  cooldown: 2,
  selfFleeBonus: 4,
  appliesStatus: 'dodge',
  statusTurns: 1,
  description: '1 PA (Recarga 2t): Postura defensiva concedendo +4 de Esquiva até o próximo turno.',
  synergyHint: 'Habilidade defensiva de criaturas.',
};

export const MONSTER_SPRINT_SKILL: SkillDefinition = {
  id: 'sprint',
  name: 'Correr',
  category: 'monster',
  paCost: 1,
  pmCost: 0,
  targetType: 'self',
  range: 0,
  cooldown: 0,
  grantsFullMove: true,
  description: '1 PA (1×/turno): Concede mais uma ação completa de movimento neste turno (impede usar Ataque Básico no mesmo turno).',
  synergyHint: 'Permite criaturas ágeis fecharem distância rapidamente, sem combinar com Ataque Básico.',
};

// =====================================================================
// Complete 57-Skill Trees for All 8 Professions (1st Class)
// =====================================================================

export const SKILL_TREES: Record<ProfessionId, SkillTreeNode[]> = {
  // 1. ARQUEIRO (7 skills)
  archer: [
    {
      id: 'archer_owl_eye',
      profession: 'archer',
      name: 'Olhos de Coruja',
      kind: 'passive',
      maxLevel: 3,
      tier: 1,
      summary: 'Aprimora permanentemente sua Destreza e precisão com armas à distância.',
      levelEffects: [
        'Nv 1: +1 DEX permanente e +1 DC com armas à distância.',
        'Nv 2: +2 DEX permanente e +2 DC com armas à distância.',
        'Nv 3: +3 DEX permanente e +3 DC com armas à distância.',
      ],
    },
    {
      id: 'archer_vulture_eye',
      profession: 'archer',
      name: 'Olhos de Águia',
      kind: 'passive',
      maxLevel: 3,
      tier: 2,
      prerequisite: { skillId: 'archer_owl_eye', level: 1 },
      summary: 'Aumenta o alcance máximo de todos os disparos com Arcos e Bestas.',
      levelEffects: [
        'Nv 1: +1 de Alcance máximo com arcos e bestas.',
        'Nv 2: +2 de Alcance máximo com arcos e bestas.',
        'Nv 3: +3 de Alcance máximo com arcos e bestas.',
      ],
    },
    {
      id: 'archer_concentrate',
      profession: 'archer',
      name: 'Concentrar',
      kind: 'active',
      maxLevel: 3,
      tier: 2,
      prerequisite: { skillId: 'archer_owl_eye', level: 1 },
      paCost: 1,
      pmCost: 2,
      cooldown: 4,
      cooldownByLevel: [4, 5, 6],
      summary: 'Eleva AGI e DEX por 3–5 turnos (Rec 4–6t) e revela inimigos ocultos em raio 4.',
      levelEffects: [
        'Nv 1: +1 AGI e +1 DEX por 3t (Rec 4t) · Revela ocultos em raio 4.',
        'Nv 2: +2 AGI e +2 DEX por 4t (Rec 5t) · Revela ocultos em raio 4.',
        'Nv 3: +3 AGI e +3 DEX por 5t (Rec 6t) · Revela ocultos em raio 4.',
      ],
    },
    {
      id: 'archer_double_strafe',
      profession: 'archer',
      name: 'Rajada de Flechas',
      kind: 'active',
      maxLevel: 3,
      tier: 2,
      prerequisite: { skillId: 'archer_vulture_eye', level: 1 },
      paCost: 2,
      pmCost: 2,
      cooldown: 3,
      cooldownByLevel: [3, 4, 5],
      requiresWeaponCategories: ['longbow_2h', 'crossbow_1h'],
      summary: 'Dispara 2 flechas rápidas no mesmo alvo (não combina com Ataque Básico no mesmo turno · Rec 3–5t).',
      levelEffects: [
        'Nv 1: 2 tiros causando 60% do dano básico cada (Rec 3t).',
        'Nv 2: 2 tiros causando 75% do dano básico cada (Rec 4t).',
        'Nv 3: 2 tiros causando 90% do dano básico cada (Rec 5t).',
      ],
    },
    {
      id: 'archer_craft_arrows',
      profession: 'archer',
      name: 'Fabricar Flechas',
      kind: 'active',
      maxLevel: 3,
      tier: 3,
      prerequisite: { skillId: 'archer_double_strafe', level: 1 },
      paCost: 2,
      pmCost: 1,
      cooldown: 4,
      cooldownByLevel: [4, 6, 8],
      requiresElementChoice: ['Fogo', 'Água', 'Vento', 'Terra'],
      summary: 'Prepara flechas elementais (Fogo, Água, Vento ou Terra) por 3–7 turnos (Rec 4–8t).',
      levelEffects: [
        'Nv 1: Encanta disparos no elemento escolhido por 3t (+2 Dano · Rec 4t).',
        'Nv 2: Encanta disparos no elemento escolhido por 5t (+4 Dano · Rec 6t).',
        'Nv 3: Encanta disparos no elemento escolhido por 7t (+6 Dano · Rec 8t).',
      ],
    },
    {
      id: 'archer_charge_arrow',
      profession: 'archer',
      name: 'Disparo Violento',
      kind: 'active',
      maxLevel: 3,
      tier: 3,
      prerequisite: { skillId: 'archer_double_strafe', level: 2 },
      paCost: 2,
      pmCost: 0,
      cooldown: 3,
      cooldownByLevel: [3, 4, 5],
      requiresWeaponCategories: ['longbow_2h', 'crossbow_1h'],
      summary: 'Disparo de alto impacto que empurra 2 caselas; colisão contra obstáculo atordoa 2–4t (Rec 3–5t).',
      levelEffects: [
        'Nv 1: 100% dano + empurra 2 caselas (colisão: Atordoa 2t · Rec 3t).',
        'Nv 2: 115% dano + empurra 2 caselas (colisão: Atordoa 3t · Rec 4t).',
        'Nv 3: 130% dano + empurra 2 caselas (colisão: Atordoa 4t · Rec 5t).',
      ],
    },
    {
      id: 'archer_arrow_shower',
      profession: 'archer',
      name: 'Chuva de Flechas',
      kind: 'active',
      maxLevel: 3,
      tier: 3,
      prerequisite: { skillId: 'archer_charge_arrow', level: 1 },
      paCost: 2,
      pmCost: 3,
      cooldown: 3,
      cooldownByLevel: [3, 4, 5],
      requiresWeaponCategories: ['longbow_2h', 'crossbow_1h'],
      summary: 'Chuva parabólica em área 3×3 que atinge múltiplos alvos e os empurra 1 casela (Rec 3–5t).',
      levelEffects: [
        'Nv 1: Área 3×3 com 80% do dano básico + empurra 1 casela (Rec 3t).',
        'Nv 2: Área 3×3 com 100% do dano básico + empurra 1 casela (Rec 4t).',
        'Nv 3: Área 3×3 com 120% do dano básico + empurra 1 casela (Rec 5t).',
      ],
    },
  ],

  // 2. ESPADACHIM (7 skills)
  swordsman: [
    {
      id: 'swordsman_sword_1h_mastery',
      profession: 'swordsman',
      name: 'Perícia com Espada 1M',
      kind: 'passive',
      maxLevel: 3,
      tier: 1,
      summary: 'Aumenta precisão e dano físico ao empunhar Espadas 1M ou Adagas.',
      levelEffects: [
        'Nv 1: +1 DC e +2 Dano Físico com Espada 1M ou Adaga.',
        'Nv 2: +2 DC e +4 Dano Físico com Espada 1M ou Adaga.',
        'Nv 3: +3 DC e +6 Dano Físico com Espada 1M ou Adaga.',
      ],
    },
    {
      id: 'swordsman_sword_2h_mastery',
      profession: 'swordsman',
      name: 'Perícia com Espada 2M',
      kind: 'passive',
      maxLevel: 3,
      tier: 1,
      summary: 'Aumenta precisão e dano físico ao empunhar Espadas de 2 Mãos.',
      levelEffects: [
        'Nv 1: +1 DC e +2 Dano Físico com Espada 2M.',
        'Nv 2: +2 DC e +4 Dano Físico com Espada 2M.',
        'Nv 3: +3 DC e +6 Dano Físico com Espada 2M.',
      ],
    },
    {
      id: 'swordsman_hp_recovery',
      profession: 'swordsman',
      name: 'Aumentar Recuperação de HP',
      kind: 'passive',
      maxLevel: 3,
      tier: 1,
      summary: 'Regenera uma porcentagem do PV máximo automaticamente no início de cada turno.',
      levelEffects: [
        'Nv 1: Regenera 2% do PV máximo no início de cada turno.',
        'Nv 2: Regenera 4% do PV máximo no início de cada turno.',
        'Nv 3: Regenera 6% do PV máximo no início de cada turno.',
      ],
    },
    {
      id: 'swordsman_bash',
      profession: 'swordsman',
      name: 'Golpe Fulminante',
      kind: 'active',
      maxLevel: 3,
      tier: 1,
      paCost: 2,
      pmCost: 1,
      cooldown: 2,
      cooldownByLevel: [2, 3, 4],
      summary: 'Ataque corpo a corpo brutal com chance crescente (30%–70%) de Atordoar o alvo por 2 turnos (Rec 2–4t).',
      levelEffects: [
        'Nv 1: 130% do dano físico + 30% chance de Atordoar 2t (teste de VIG · Rec 2t).',
        'Nv 2: 155% do dano físico + 50% chance de Atordoar 2t (teste de VIG · Rec 3t).',
        'Nv 3: 180% do dano físico + 70% chance de Atordoar 2t (teste de VIG · Rec 4t).',
      ],
    },
    {
      id: 'swordsman_provoke',
      profession: 'swordsman',
      name: 'Provocar',
      kind: 'active',
      maxLevel: 3,
      tier: 1,
      paCost: 1,
      pmCost: 1,
      cooldown: 3,
      cooldownByLevel: [3, 4, 5],
      summary: 'Alcance 3: obriga o alvo a focar o Espadachim e reduz sua RD Física por 2–4 turnos (Rec 3–5t).',
      levelEffects: [
        'Nv 1: Provoca por 2t e reduz -2 RD Física do alvo (Rec 3t).',
        'Nv 2: Provoca por 3t e reduz -4 RD Física do alvo (Rec 4t).',
        'Nv 3: Provoca por 4t e reduz -6 RD Física do alvo (Rec 5t).',
      ],
    },
    {
      id: 'swordsman_magnum_break',
      profession: 'swordsman',
      name: 'Impacto Explosivo',
      kind: 'active',
      maxLevel: 3,
      tier: 2,
      prerequisite: { skillId: 'swordsman_bash', level: 2 },
      paCost: 2,
      pmCost: 3,
      cooldown: 2,
      cooldownByLevel: [2, 3, 4],
      summary: 'Explosão flamejante 3×3 ao redor do Espadachim que empurra 1 casela e imbui Fogo por 3–5t (Rec 2–4t).',
      levelEffects: [
        'Nv 1: 100% dano de Fogo (3×3), empurra 1 casela + arma de Fogo 3t (Rec 2t).',
        'Nv 2: 120% dano de Fogo (3×3), empurra 1 casela + arma de Fogo 4t (Rec 3t).',
        'Nv 3: 140% dano de Fogo (3×3), empurra 1 casela + arma de Fogo 5t (Rec 4t).',
      ],
    },
    {
      id: 'swordsman_endure',
      profession: 'swordsman',
      name: 'Vigor',
      kind: 'active',
      maxLevel: 3,
      tier: 2,
      prerequisite: { skillId: 'swordsman_provoke', level: 1 },
      paCost: 1,
      pmCost: 2,
      cooldown: 4,
      cooldownByLevel: [4, 5, 6],
      summary: 'Concede RD Física extra e imunidade a Atordoamento, Congelamento e Empurrão por 3–5t (Rec 4–6t).',
      levelEffects: [
        'Nv 1: +3 RD Física + imune a Atordoar, Congelar e Empurrar por 3t (Rec 4t).',
        'Nv 2: +5 RD Física + imune a Atordoar, Congelar e Empurrar por 4t (Rec 5t).',
        'Nv 3: +8 RD Física + imune a Atordoar, Congelar e Empurrar por 5t (Rec 6t).',
      ],
    },
  ],

  // 3. GATUNO (7 skills)
  thief: [
    {
      id: 'thief_improve_dodge',
      profession: 'thief',
      name: 'Perícia em Esquiva',
      kind: 'passive',
      maxLevel: 3,
      tier: 1,
      summary: 'Aumenta permanentemente a Esquiva (FLEE) do Gatuno.',
      levelEffects: [
        'Nv 1: +1 ESQ permanente.',
        'Nv 2: +2 ESQ permanente.',
        'Nv 3: +3 ESQ permanente.',
      ],
    },
    {
      id: 'thief_double_attack',
      profession: 'thief',
      name: 'Ataque Duplo',
      kind: 'passive',
      maxLevel: 3,
      tier: 1,
      summary: 'Chance automática de desferir um 2º ataque básico gratuito ao atacar com Adaga.',
      levelEffects: [
        'Nv 1: 30% de chance de 2º golpe automático com Adaga.',
        'Nv 2: 50% de chance de 2º golpe automático com Adaga.',
        'Nv 3: 70% de chance de 2º golpe automático com Adaga.',
      ],
    },
    {
      id: 'thief_envenom',
      profession: 'thief',
      name: 'Envenenar',
      kind: 'active',
      maxLevel: 3,
      tier: 1,
      paCost: 2,
      pmCost: 1,
      cooldown: 2,
      cooldownByLevel: [2, 3, 4],
      summary: 'Ataque físico que injeta veneno contínuo por 4–6 turnos no alvo (Rec 2–4t).',
      levelEffects: [
        'Nv 1: 100% dano + Veneno (6 dano/turno por 4t · Rec 2t).',
        'Nv 2: 115% dano + Veneno (10 dano/turno por 5t · Rec 3t).',
        'Nv 3: 130% dano + Veneno (14 dano/turno por 6t · Rec 4t).',
      ],
    },
    {
      id: 'thief_back_slide',
      profession: 'thief',
      name: 'Recuar',
      kind: 'active',
      maxLevel: 3,
      tier: 1,
      paCost: 1,
      pmCost: 1,
      cooldown: 2,
      cooldownByLevel: [2, 3, 4],
      summary: 'Salta até 3 caselas em linha reta para trás sem sofrer reações (Rec 2–4t).',
      levelEffects: [
        'Nv 1: Salto tático de até 3 caselas sem ataques de oportunidade (Rec 2t).',
        'Nv 2: Salto de até 3 caselas +1 ESQ por 2t (Rec 3t).',
        'Nv 3: Salto de até 3 caselas +2 ESQ por 3t (Rec 4t).',
      ],
    },
    {
      id: 'thief_detoxify',
      profession: 'thief',
      name: 'Desintoxicar',
      kind: 'active',
      maxLevel: 3,
      tier: 2,
      prerequisite: { skillId: 'thief_envenom', level: 1 },
      paCost: 1,
      pmCost: 1,
      cooldown: 2,
      cooldownByLevel: [2, 3, 4],
      summary: 'Cura Veneno imediatamente em si mesmo ou aliado adjacente (Rec 2–4t).',
      levelEffects: [
        'Nv 1: Remove Veneno em si ou aliado adjacente (Rec 2t).',
        'Nv 2: Remove Veneno e Sangramento + restaura 10 PV (Rec 3t).',
        'Nv 3: Remove Veneno, Sangramento e Queimadura + restaura 20 PV (Rec 4t).',
      ],
    },
    {
      id: 'thief_sand_attack',
      profession: 'thief',
      name: 'Chutar Areia',
      kind: 'active',
      maxLevel: 3,
      tier: 2,
      prerequisite: { skillId: 'thief_envenom', level: 1 },
      paCost: 1,
      pmCost: 1,
      cooldown: 4,
      cooldownByLevel: [4, 5, 6],
      summary: 'Lança areia no rosto de inimigo adjacente, reduzindo sua precisão (DC) por 3–5t (Rec 4–6t).',
      levelEffects: [
        'Nv 1: Impõe -2 DC ao alvo por 3 turnos (Rec 4t).',
        'Nv 2: Impõe -3 DC ao alvo por 4 turnos (Rec 5t).',
        'Nv 3: Impõe -4 DC por 5 turnos + 40% chance de Cegar 2t (Rec 6t).',
      ],
    },
    {
      id: 'thief_hiding',
      profession: 'thief',
      name: 'Esconderijo',
      kind: 'active',
      maxLevel: 3,
      tier: 2,
      prerequisite: { skillId: 'thief_improve_dodge', level: 1 },
      paCost: 1,
      pmCost: 2,
      cooldown: 4,
      cooldownByLevel: [4, 5, 6],
      summary: 'Oculta-se por 3–5t (Rec 4–6t): imune a ataques diretos e em área, mas não pode mover nem atacar enquanto oculto.',
      levelEffects: [
        'Nv 1: Invisível/Oculto por 3t (imune a alvos diretos e áreas · Rec 4t).',
        'Nv 2: Invisível/Oculto por 4t (+1 ESQ ao reaparecer · Rec 5t).',
        'Nv 3: Invisível/Oculto por 5t (+2 ESQ e +2 DC ao reaparecer · Rec 6t).',
      ],
    },
  ],

  // 4. JUSTICEIRO (8 skills)
  gunslinger: [
    {
      id: 'gunslinger_snake_eye',
      profession: 'gunslinger',
      name: 'Olhos de Serpente',
      kind: 'passive',
      maxLevel: 3,
      tier: 1,
      summary: 'Aumenta o alcance máximo de todas as armas de fogo (Pistolas e Rifles).',
      levelEffects: [
        'Nv 1: +1 de Alcance com armas de fogo.',
        'Nv 2: +2 de Alcance com armas de fogo.',
        'Nv 3: +3 de Alcance com armas de fogo.',
      ],
    },
    {
      id: 'gunslinger_single_action',
      profession: 'gunslinger',
      name: 'Aumentar Precisão',
      kind: 'passive',
      maxLevel: 3,
      tier: 1,
      summary: 'Aumenta DC e Dano Físico com Pistolas e Rifles.',
      levelEffects: [
        'Nv 1: +1 DC e +2 Dano Físico com armas de fogo.',
        'Nv 2: +2 DC e +4 Dano Físico com armas de fogo.',
        'Nv 3: +3 DC e +6 Dano Físico com armas de fogo.',
      ],
    },
    {
      id: 'gunslinger_flip_coin',
      profession: 'gunslinger',
      name: 'Cara ou Coroa',
      kind: 'active',
      maxLevel: 3,
      tier: 1,
      paCost: 1,
      pmCost: 1,
      cooldown: 4,
      cooldownByLevel: [4, 5, 6],
      summary: 'Lança moeda da sorte por 3–5t (Rec 4–6t): Cara dá Esquiva extra; Coroa dá Dano Físico extra.',
      levelEffects: [
        'Nv 1: 3t de +2 ESQ (Cara) ou +4 Dano (Coroa · Rec 4t).',
        'Nv 2: 4t de +3 ESQ (Cara) ou +6 Dano (Coroa · Rec 5t).',
        'Nv 3: 5t de +4 ESQ (Cara) ou +8 Dano (Coroa · Rec 6t).',
      ],
    },
    {
      id: 'gunslinger_rapid_shower',
      profession: 'gunslinger',
      name: 'Rajada Certeira / Queima-Roupa',
      kind: 'active',
      maxLevel: 3,
      tier: 2,
      prerequisite: { skillId: 'gunslinger_snake_eye', level: 1 },
      paCost: 2,
      pmCost: 1,
      cooldown: 3,
      cooldownByLevel: [3, 4, 5],
      requiresWeaponCategories: ['pistol_1h'],
      summary: 'Requer Pistola (Rec 3–5t): disparo sem penalidade a curta distância + empurra 1 casela.',
      levelEffects: [
        'Nv 1: 100% dano sem penalidade adjacente + empurra 1 casela (Rec 3t).',
        'Nv 2: 115% dano sem penalidade adjacente + empurra 1 casela (Rec 4t).',
        'Nv 3: 130% dano sem penalidade adjacente + empurra 1 casela (Rec 5t).',
      ],
    },
    {
      id: 'gunslinger_gatling_bomb',
      profession: 'gunslinger',
      name: 'Ataque Gatling / Tiro Bombinha',
      kind: 'active',
      maxLevel: 3,
      tier: 2,
      prerequisite: { skillId: 'gunslinger_single_action', level: 1 },
      paCost: 2,
      pmCost: 3,
      cooldown: 3,
      cooldownByLevel: [3, 4, 5],
      requiresWeaponCategories: ['pistol_1h', 'rifle_2h'],
      summary: 'Alcance 5 (Rec 3–5t): dispara projétil explosivo em área 3×3 com dano de Fogo/Impacto.',
      levelEffects: [
        'Nv 1: Área 3×3 (Alc 5) causando 95% dano explosivo de Fogo (Rec 3t).',
        'Nv 2: Área 3×3 (Alc 5) causando 115% dano explosivo de Fogo (Rec 4t).',
        'Nv 3: Área 3×3 (Alc 5) causando 135% dano explosivo de Fogo (Rec 5t).',
      ],
    },
    {
      id: 'gunslinger_panic',
      profession: 'gunslinger',
      name: 'Pânico do Justiceiro / Resistência Final',
      kind: 'active',
      maxLevel: 3,
      tier: 2,
      prerequisite: { skillId: 'gunslinger_flip_coin', level: 1 },
      paCost: 1,
      pmCost: 2,
      cooldown: 4,
      cooldownByLevel: [4, 5, 6],
      summary: 'Ativável apenas abaixo de 40% PV: concede grande surto de Esquiva e Movimento por 3–5t (Rec 4–6t).',
      levelEffects: [
        'Nv 1: (<40% PV) +4 ESQ e +2 Movimento por 3t (Rec 4t).',
        'Nv 2: (<40% PV) +5 ESQ e +2 Movimento por 4t (Rec 5t).',
        'Nv 3: (<40% PV) +6 ESQ e +3 Movimento por 5t (Rec 6t).',
      ],
    },
    {
      id: 'gunslinger_desperado',
      profession: 'gunslinger',
      name: 'Desperado',
      kind: 'active',
      maxLevel: 3,
      tier: 3,
      prerequisite: { skillId: 'gunslinger_rapid_shower', level: 2 },
      paCost: 2,
      pmCost: 3,
      cooldown: 3,
      cooldownByLevel: [3, 4, 5],
      requiresWeaponCategories: ['pistol_1h'],
      summary: 'Rajada frenética 3×3 centrada no Justiceiro, atingindo todos os inimigos ao redor (Rec 3–5t).',
      levelEffects: [
        'Nv 1: Área 3×3 ao redor com 100% dano físico de Fogo (Rec 3t).',
        'Nv 2: Área 3×3 ao redor com 120% dano físico de Fogo (Rec 4t).',
        'Nv 3: Área 3×3 ao redor com 140% dano físico de Fogo (Rec 5t).',
      ],
    },
    {
      id: 'gunslinger_tracking',
      profession: 'gunslinger',
      name: 'Rastrear o Alvo / Ataque Certeiro',
      kind: 'active',
      maxLevel: 3,
      tier: 3,
      prerequisite: { skillId: 'gunslinger_snake_eye', level: 2 },
      paCost: 2,
      pmCost: 2,
      cooldown: 3,
      cooldownByLevel: [3, 4, 5],
      requiresWeaponCategories: ['rifle_2h'],
      summary: 'Requer Rifle 2M (Rec 3–5t): disparo cirúrgico com bônus de DC que ignora 50% da RD Física.',
      levelEffects: [
        'Nv 1: 120% dano, +2 DC e ignora 50% da RD Física (Rec 3t).',
        'Nv 2: 140% dano, +3 DC e ignora 50% da RD Física (Rec 4t).',
        'Nv 3: 160% dano, +4 DC e ignora 50% da RD Física (Rec 5t).',
      ],
    },
  ],

  // 5. MAGO (7 skills)
  mage: [
    {
      id: 'mage_sp_recovery',
      profession: 'mage',
      name: 'Aumentar Recuperação de SP',
      kind: 'passive',
      maxLevel: 3,
      tier: 1,
      summary: 'Regenera PM automaticamente no início de cada rodada.',
      levelEffects: [
        'Nv 1: Regenera +1 PM por turno.',
        'Nv 2: Regenera +2 PM por turno.',
        'Nv 3: Regenera +3 PM por turno.',
      ],
    },
    {
      id: 'mage_elemental_bolt',
      profession: 'mage',
      name: 'Lança Elemental',
      kind: 'active',
      maxLevel: 3,
      tier: 1,
      paCost: 2,
      pmCost: 2,
      cooldown: 2,
      cooldownByLevel: [2, 3, 4],
      requiresElementChoice: ['Fogo', 'Água', 'Vento'],
      summary: 'Alcance 7 (Rec 2–4t): conjura lanças de Fogo, Gelo (Água) ou Raios (Vento) à sua escolha.',
      levelEffects: [
        'Nv 1: Dano mágico base 8 + INT×2,5 no elemento escolhido (Rec 2t).',
        'Nv 2: Dano mágico base 12 + INT×2,5 no elemento escolhido (Rec 3t).',
        'Nv 3: Dano mágico base 16 + INT×3 no elemento escolhido (Rec 4t).',
      ],
    },
    {
      id: 'mage_stone_curse',
      profession: 'mage',
      name: 'Petrificar',
      kind: 'active',
      maxLevel: 3,
      tier: 1,
      paCost: 1,
      pmCost: 3,
      cooldown: 3,
      cooldownByLevel: [3, 4, 5],
      summary: 'Alcance 5: tenta petrificar o inimigo por 2–4 turnos (Rec 3–5t · chance +20% reforçada).',
      levelEffects: [
        'Nv 1: Chance 60% + INT×3% de Petrificar por 2t (Rec 3t).',
        'Nv 2: Chance 70% + INT×3% de Petrificar por 3t (Rec 4t).',
        'Nv 3: Chance 80% + INT×3% de Petrificar por 4t (Rec 5t).',
      ],
    },
    {
      id: 'mage_sight',
      profession: 'mage',
      name: 'Chama Reveladora',
      kind: 'active',
      maxLevel: 3,
      tier: 1,
      paCost: 1,
      pmCost: 1,
      cooldown: 2,
      cooldownByLevel: [2, 3, 4],
      summary: 'Revela unidades ocultas em área 3×3 centrada no Mago (Rec 2–4t).',
      levelEffects: [
        'Nv 1: Revela todos os inimigos ocultos em área 3×3 (Rec 2t).',
        'Nv 2: Revela ocultos (3×3) e causa 8 dano mágico de Fogo aos revelados (Rec 3t).',
        'Nv 3: Revela ocultos (3×3) e causa 14 dano mágico de Fogo aos revelados (Rec 4t).',
      ],
    },
    {
      id: 'mage_fireball',
      profession: 'mage',
      name: 'Bola de Fogo',
      kind: 'active',
      maxLevel: 3,
      tier: 2,
      prerequisite: { skillId: 'mage_elemental_bolt', level: 1 },
      paCost: 2,
      pmCost: 3,
      cooldown: 2,
      cooldownByLevel: [2, 3, 4],
      summary: 'Alcance 7 (Rec 2–4t): explosão arcana 3×3 de Fogo que incendeia múltiplos alvos (Combustão 3–4t em Nv 2–3).',
      levelEffects: [
        'Nv 1: Área 3×3 com dano mágico de Fogo (9 + INT×2,25 · Rec 2t).',
        'Nv 2: Área 3×3 com dano mágico de Fogo (14 + INT×2,5) + Combustão 3t (Rec 3t).',
        'Nv 3: Área 3×3 com dano mágico de Fogo (18 + INT×3) + Combustão 4t (Rec 4t).',
      ],
    },
    {
      id: 'mage_frost_diver',
      profession: 'mage',
      name: 'Rajada Congelante',
      kind: 'active',
      maxLevel: 3,
      tier: 2,
      prerequisite: { skillId: 'mage_elemental_bolt', level: 1 },
      paCost: 2,
      pmCost: 3,
      cooldown: 2,
      cooldownByLevel: [2, 3, 4],
      summary: 'Alcance 6 (Rec 2–4t): magia de Água/Gelo com chance ampliada de Congelar ou deixar Lento (2–4t).',
      levelEffects: [
        'Nv 1: Dano mágico de Água (8 + INT×2,25) · Congelar / Lento 2t (Rec 2t).',
        'Nv 2: Dano mágico de Água (12 + INT×2,5) · Congelar / Lento 3t (Rec 3t).',
        'Nv 3: Dano mágico de Água (16 + INT×3) · Congelar / Lento 4t (Rec 4t).',
      ],
    },
    {
      id: 'mage_energy_coat',
      profession: 'mage',
      name: 'Escudo Mágico / Proteção Arcana',
      kind: 'active',
      maxLevel: 3,
      tier: 2,
      prerequisite: { skillId: 'mage_sp_recovery', level: 1 },
      paCost: 1,
      pmCost: 3,
      cooldown: 4,
      cooldownByLevel: [4, 5, 6],
      summary: 'Envolve o Mago em proteção arcana concedendo RD Física e Mágica por 3–5 turnos (Rec 4–6t).',
      levelEffects: [
        'Nv 1: +5 RD Física e Mágica por 3 turnos (Rec 4t).',
        'Nv 2: +7 RD Física e Mágica por 4 turnos (Rec 5t).',
        'Nv 3: +9 RD Física e Mágica por 5 turnos (Rec 6t).',
      ],
    },
  ],

  // 6. MERCADOR (7 skills)
  merchant: [
    {
      id: 'merchant_axe_mace_mastery',
      profession: 'merchant',
      name: 'Perícia com Machados & Maças',
      kind: 'passive',
      maxLevel: 3,
      tier: 1,
      summary: 'Aumenta precisão (DC) e dano físico ao empunhar Machados ou Maças.',
      levelEffects: [
        'Nv 1: +1 DC e +2 Dano Físico com Machados e Maças.',
        'Nv 2: +2 DC e +4 Dano Físico com Machados e Maças.',
        'Nv 3: +3 DC e +6 Dano Físico com Machados e Maças.',
      ],
    },
    {
      id: 'merchant_loud_exclamation',
      profession: 'merchant',
      name: 'Grito de Guerra',
      kind: 'active',
      maxLevel: 3,
      tier: 1,
      paCost: 1,
      pmCost: 2,
      cooldown: 4,
      cooldownByLevel: [4, 5, 6],
      summary: 'Inspira a si e aliados em raio 3–5 com bônus de FOR e Dano Físico por 3–5 turnos (Rec 4–6t).',
      levelEffects: [
        'Nv 1: +1 FOR e +2 Dano Físico em raio 3 por 3t (Rec 4t).',
        'Nv 2: +2 FOR e +4 Dano Físico em raio 4 por 4t (Rec 5t).',
        'Nv 3: +3 FOR e +6 Dano Físico em raio 5 por 5t (Rec 6t).',
      ],
    },
    {
      id: 'merchant_mammonite',
      profession: 'merchant',
      name: 'Mammonita',
      kind: 'active',
      maxLevel: 3,
      tier: 1,
      paCost: 2,
      pmCost: 0,
      goldCostInRun: 6,
      arenaPmCostOverride: 2,
      cooldown: 2,
      cooldownByLevel: [2, 3, 4],
      summary:
        'Golpe esmagador perfurante movido a riqueza (6 Ouro na Run/Torre ou 2–4 PM na Arena, Rec 2–4t): +2 DC e ignora 35% da RD Física.',
      levelEffects: [
        'Nv 1: Ataque adjacente com +75% de dano, +2 DC e penetração de 35% RD Física (Rec 2t).',
        'Nv 2: Ataque adjacente com +125% de dano, +2 DC e penetração de 35% RD Física (Rec 3t).',
        'Nv 3: Ataque adjacente com +185% de dano, +2 DC e penetração de 35% RD Física (Rec 4t).',
      ],
    },
    {
      id: 'merchant_pushcart',
      profession: 'merchant',
      name: 'Usar Carrinho / Carga Pesada',
      kind: 'passive',
      maxLevel: 3,
      tier: 1,
      summary: 'Amplia suporte logístico, reduz penalidade de terreno difícil/armadura pesada e libera Cavalo-de-Pau.',
      levelEffects: [
        'Nv 1: Ignora penalidade de movimento de terreno difícil e libera Cavalo-de-Pau.',
        'Nv 2: Ignora terreno difícil e penalidade de armadura pesada (+1 Mov).',
        'Nv 3: +1 Movimento constante e +2 RD Física carregando o carrinho.',
      ],
    },
    {
      id: 'merchant_discount_overcharge',
      profession: 'merchant',
      name: 'Desconto / Superfaturar',
      kind: 'passive',
      maxLevel: 3,
      tier: 1,
      summary: 'Reduz preços de compra e eleva o valor de venda no Mercado do Ato 1.',
      levelEffects: [
        'Nv 1: 10% de desconto na compra e +10% no valor de venda.',
        'Nv 2: 20% de desconto na compra e +20% no valor de venda.',
        'Nv 3: 30% de desconto na compra e +30% no valor de venda.',
      ],
    },
    {
      id: 'merchant_other_cheek',
      profession: 'merchant',
      name: 'A outra face',
      kind: 'active',
      maxLevel: 1,
      tier: 1,
      paCost: 2,
      pmCost: 0,
      cooldown: 2,
      summary: 'Máx Nv 1 (Rec 2t): Ataque básico adjacente; se acertar, aplica um 2º golpe imediato garantido sem teste de esquiva. Não combina com Ataque Básico no mesmo turno.',
      levelEffects: [
        'Nv 1 (Máx): Acertar o golpe ativa 2º ataque básico automático garantido (Rec 2t; não combina com Ataque Básico no mesmo turno).',
      ],
    },
    {
      id: 'merchant_cart_revolution',
      profession: 'merchant',
      name: 'Cavalo-de-Pau',
      kind: 'active',
      maxLevel: 3,
      tier: 2,
      prerequisite: { skillId: 'merchant_pushcart', level: 1 },
      paCost: 2,
      pmCost: 1,
      cooldown: 2,
      cooldownByLevel: [2, 3, 4],
      summary: 'Gira o carrinho em área 3×3 ao redor do Mercador, causando dano físico e empurrando 1 casela (Rec 2–4t).',
      levelEffects: [
        'Nv 1: Área 3×3 com 90% do dano físico + empurra 1 casela (Rec 2t).',
        'Nv 2: Área 3×3 com 110% do dano físico + empurra 1 casela (Rec 3t).',
        'Nv 3: Área 3×3 com 130% do dano físico + empurra 1 casela (Rec 4t).',
      ],
    },
  ],

  // 7. NOVIÇO (8 skills)
  acolyte: [
    {
      id: 'acolyte_heal',
      profession: 'acolyte',
      name: 'Curar',
      kind: 'active',
      maxLevel: 3,
      tier: 1,
      paCost: 2,
      pmCost: 3,
      cooldown: 1,
      cooldownByLevel: [1, 1, 1],
      summary: 'Alcance 6 (Rec 1t): restaura PV de aliado (ou causa dano mágico Sagrado em Mortos-Vivos/Sombrios).',
      levelEffects: [
        'Nv 1: Cura 15 + INT×2 PV ou dano Sagrado em Mortos-Vivos (Rec 1t).',
        'Nv 2: Cura 30 + INT×2 PV ou dano Sagrado em Mortos-Vivos (Rec 1t).',
        'Nv 3: Cura 45 + INT×3 PV ou dano Sagrado em Mortos-Vivos (Rec 1t).',
      ],
    },
    {
      id: 'acolyte_holy_light',
      profession: 'acolyte',
      name: 'Luz Divina',
      kind: 'active',
      maxLevel: 3,
      tier: 1,
      paCost: 2,
      pmCost: 2,
      cooldown: 2,
      cooldownByLevel: [2, 3, 4],
      summary: 'Alcance 6 (Rec 2–4t): dispara um raio concentrado de dano mágico Sagrado.',
      levelEffects: [
        'Nv 1: Dano mágico Sagrado (8 + INT×2,25 · Rec 2t).',
        'Nv 2: Dano mágico Sagrado (12 + INT×2,5 · Rec 3t).',
        'Nv 3: Dano mágico Sagrado (16 + INT×3 · Rec 4t).',
      ],
    },
    {
      id: 'acolyte_cure',
      profession: 'acolyte',
      name: 'Medicar',
      kind: 'active',
      maxLevel: 3,
      tier: 1,
      paCost: 1,
      pmCost: 2,
      cooldown: 1,
      cooldownByLevel: [1, 1, 1],
      summary: 'Alcance 3 (Rec 1t): purifica efeitos negativos (Cegueira, Veneno, Lento, Sangramento, Queimadura) em aliado ou em si.',
      levelEffects: [
        'Nv 1: Purifica 1 status negativo em si ou aliado até 3 caselas (Rec 1t).',
        'Nv 2: Purifica até 2 status negativos em si ou aliado até 3 caselas (Rec 1t).',
        'Nv 3: Purifica até 3 status negativos e restaura 12 PV (Rec 1t).',
      ],
    },
    {
      id: 'acolyte_ruwach',
      profession: 'acolyte',
      name: 'Revelação',
      kind: 'active',
      maxLevel: 3,
      tier: 1,
      paCost: 1,
      pmCost: 1,
      cooldown: 1,
      cooldownByLevel: [1, 1, 1],
      summary: 'Revela inimigos ocultos em área 3×3 centrada no Noviço (Rec 1t).',
      levelEffects: [
        'Nv 1: Revela inimigos ocultos em área 3×3 ao redor (Rec 1t).',
        'Nv 2: Revela ocultos (3×3) e causa 8 dano Sagrado aos revelados (Rec 1t).',
        'Nv 3: Revela ocultos (3×3) e causa 14 dano Sagrado aos revelados (Rec 1t).',
      ],
    },
    {
      id: 'acolyte_blessing',
      profession: 'acolyte',
      name: 'Bênção',
      kind: 'active',
      maxLevel: 3,
      tier: 2,
      prerequisite: { skillId: 'acolyte_heal', level: 1 },
      paCost: 1,
      pmCost: 2,
      cooldown: 1,
      cooldownByLevel: [1, 1, 1],
      summary: 'Alcance 6 (Rec 1t): concede FOR/DEX/INT a um aliado por 3–5t ou enfraquece Mortos-Vivos/Sombrios (-DC/-RD).',
      levelEffects: [
        'Nv 1: Aliado +1 FOR/DEX/INT (3t) · Morto-Vivo/Sombrio -2 DC e -2 RD (3t · Rec 1t).',
        'Nv 2: Aliado +2 FOR/DEX/INT (4t) · Morto-Vivo/Sombrio -3 DC e -4 RD (4t · Rec 1t).',
        'Nv 3: Aliado +3 FOR/DEX/INT (5t) · Morto-Vivo/Sombrio -4 DC e -6 RD (5t · Rec 1t).',
      ],
    },
    {
      id: 'acolyte_increase_agi',
      profession: 'acolyte',
      name: 'Aumentar Agilidade',
      kind: 'active',
      maxLevel: 3,
      tier: 2,
      prerequisite: { skillId: 'acolyte_heal', level: 1 },
      paCost: 1,
      pmCost: 2,
      cooldown: 1,
      cooldownByLevel: [1, 1, 1],
      summary: 'Alcance 6 (Rec 1t): concede Movimento e Esquiva extras por 3–5t e cura o status Lento.',
      levelEffects: [
        'Nv 1: +1 Movimento e +1 ESQ por 3t (Rec 1t · cura Lento).',
        'Nv 2: +2 Movimento e +2 ESQ por 4t (Rec 1t · cura Lento).',
        'Nv 3: +3 Movimento e +3 ESQ por 5t (Rec 1t · cura Lento).',
      ],
    },
    {
      id: 'acolyte_decrease_agi',
      profession: 'acolyte',
      name: 'Diminuir Agilidade',
      kind: 'active',
      maxLevel: 3,
      tier: 3,
      prerequisite: { skillId: 'acolyte_increase_agi', level: 1 },
      paCost: 1,
      pmCost: 2,
      cooldown: 4,
      cooldownByLevel: [4, 5, 6],
      summary: 'Alcance 6–8: aplica Lento (-1 Movimento e -3 ESQ) em um inimigo por 3–5 turnos (Rec 4–6t).',
      levelEffects: [
        'Nv 1: Aplica Lento (-1 Movimento e -3 ESQ) por 3t (Rec 4t · Alcance 6 · 2 PM).',
        'Nv 2: Aplica Lento (-1 Movimento e -3 ESQ) por 4t (Rec 5t · Alcance 7 · 2 PM).',
        'Nv 3: Aplica Lento (-1 Movimento e -3 ESQ) por 5t (Rec 6t · Alcance 8 · 2 PM).',
      ],
    },
    {
      id: 'acolyte_pneuma',
      profession: 'acolyte',
      name: 'Escudo Sagrado / Angelus',
      kind: 'active',
      maxLevel: 3,
      tier: 3,
      prerequisite: { skillId: 'acolyte_blessing', level: 1 },
      paCost: 2,
      pmCost: 3,
      cooldown: 1,
      cooldownByLevel: [1, 1, 1],
      summary: 'Alcance 6 (Rec 1t): posiciona barreira de luz por 2–4t que bloqueia 100% dos ataques à distância.',
      levelEffects: [
        'Nv 1: Barreira luminosa na casela escolhida por 2 turnos (Rec 1t · bloqueia 100% Ranged).',
        'Nv 2: Barreira luminosa na casela escolhida por 3 turnos (Rec 1t · bloqueia 100% Ranged).',
        'Nv 3: Barreira luminosa em cruz (alvo + adjacentes livres) por 4 turnos (Rec 1t).',
      ],
    },
  ],

  // 8. TAEKWON (6 skills)
  taekwon: [
    {
      id: 'taekwon_kihop',
      profession: 'taekwon',
      name: 'Kihop & Trégua Rápida',
      kind: 'passive',
      maxLevel: 3,
      tier: 1,
      summary: 'Inspira toda a companhia concedendo Dano Físico extra aos aliados enquanto o Taekwon estiver em combate.',
      levelEffects: [
        'Nv 1: +2 Dano Físico para todos os aliados vivos em combate.',
        'Nv 2: +4 Dano Físico para todos os aliados vivos em combate.',
        'Nv 3: +6 Dano Físico para todos os aliados vivos em combate.',
      ],
    },
    {
      id: 'taekwon_running_jump',
      profession: 'taekwon',
      name: 'Corrida & Salto',
      kind: 'active',
      maxLevel: 3,
      tier: 1,
      paCost: 1,
      pmCost: 0,
      cooldown: 2,
      cooldownByLevel: [2, 3, 4],
      summary: 'Avança até 3 caselas em linha reta ignorando terreno difícil; colidir causa dano contundente e empurra 1 casela (Rec 2–4t).',
      levelEffects: [
        'Nv 1: Avanço de 3 caselas; colisão causa 80% dano + empurra 1 casela (Rec 2t).',
        'Nv 2: Avanço de 3 caselas; colisão causa 105% dano + empurra 1 casela (Rec 3t).',
        'Nv 3: Avanço de 3 caselas; colisão causa 130% dano + empurra 1 casela (Rec 4t).',
      ],
    },
    {
      id: 'taekwon_tornado_kick',
      profession: 'taekwon',
      name: 'Chute do Tornado',
      kind: 'active',
      maxLevel: 3,
      tier: 1,
      paCost: 2,
      pmCost: 2,
      cooldown: 2,
      cooldownByLevel: [2, 3, 4],
      summary: 'Chute giratório em área 3×3 centrada no Taekwon atingindo todos os inimigos adjacentes (Rec 2–4t).',
      levelEffects: [
        'Nv 1: Área 3×3 ao redor causando 90% do dano físico (Rec 2t).',
        'Nv 2: Área 3×3 ao redor causando 110% do dano físico (Rec 3t).',
        'Nv 3: Área 3×3 ao redor causando 130% do dano físico (Rec 4t).',
      ],
    },
    {
      id: 'taekwon_mild_wind',
      profession: 'taekwon',
      name: 'Brisa Leve',
      kind: 'active',
      maxLevel: 3,
      tier: 1,
      paCost: 1,
      pmCost: 3,
      cooldown: 4,
      cooldownByLevel: [4, 6, 8],
      requiresElementChoice: ['Fogo', 'Água', 'Vento', 'Terra'],
      summary: 'Encanta os chutes do Taekwon com o elemento escolhido (Fogo, Água, Vento ou Terra) por 3–7 turnos (Rec 4–8t).',
      levelEffects: [
        'Nv 1: Chutes no elemento escolhido por 3t (+2 Dano · Rec 4t).',
        'Nv 2: Chutes no elemento escolhido por 5t (+4 Dano · Rec 6t).',
        'Nv 3: Chutes no elemento escolhido por 7t (+6 Dano · Rec 8t).',
      ],
    },
    {
      id: 'taekwon_sweep_kick',
      profession: 'taekwon',
      name: 'Rasteira',
      kind: 'active',
      maxLevel: 3,
      tier: 2,
      prerequisite: { skillId: 'taekwon_tornado_kick', level: 1 },
      paCost: 2,
      pmCost: 2,
      cooldown: 2,
      cooldownByLevel: [2, 3, 4],
      summary: 'Golpe físico adjacente com 50% + DEX×3% de chance de derrubar o alvo (Caído · Rec 2–4t).',
      levelEffects: [
        'Nv 1: 100% dano físico + (50% + DEX×3%) chance de Caído (Rec 2t).',
        'Nv 2: 115% dano físico + (60% + DEX×3%) chance de Caído (Rec 3t).',
        'Nv 3: 130% dano físico + (70% + DEX×3%) chance de Caído (Rec 4t).',
      ],
    },
    {
      id: 'taekwon_combo_sequence',
      profession: 'taekwon',
      name: 'Sequência',
      kind: 'active',
      maxLevel: 3,
      tier: 3,
      prerequisite: { skillId: 'taekwon_sweep_kick', level: 1 },
      paCost: 3,
      pmCost: 0,
      cooldown: 2,
      cooldownByLevel: [2, 3, 4],
      summary: 'Desfere 3 ataques básicos consecutivos no alvo adjacente (rolando esquiva 3 vezes · Rec 2–4t).',
      levelEffects: [
        'Nv 1: 3 golpes consecutivos causando 85% do dano básico cada (Rec 2t).',
        'Nv 2: 3 golpes consecutivos causando 100% do dano básico cada (Rec 3t).',
        'Nv 3: 3 golpes consecutivos causando 115% do dano básico cada (Rec 4t).',
      ],
    },
  ],
};

export function computeDexCooldownReduction(effectiveDex: number): number {
  return Math.max(0, Math.floor(Math.max(0, effectiveDex) / 5));
}

export function applyDexCooldownReduction(baseCooldown: number, effectiveDex: number): number {
  if (baseCooldown <= 0) return 0;
  if (baseCooldown === 1) return 1;
  return Math.max(2, baseCooldown - computeDexCooldownReduction(effectiveDex));
}

export function getSkillTreeForProfession(profession: ProfessionId): SkillTreeNode[] {
  return SKILL_TREES[profession] ?? SKILL_TREES.swordsman;
}

export function getSkillTreeNode(profession: ProfessionId, skillId: string): SkillTreeNode | undefined {
  return getSkillTreeForProfession(profession).find((n) => n.id === skillId);
}

export function isSkillPrerequisiteMet(
  profession: ProfessionId,
  skills: HeroSkillMap | undefined,
  skillId: string,
): boolean {
  const node = getSkillTreeNode(profession, skillId);
  if (!node) return false;
  if (!node.prerequisite) return true;
  return getSkillLevel(skills, node.prerequisite.skillId) >= node.prerequisite.level;
}

export function canInvestSkillPoint(
  profession: ProfessionId,
  skills: HeroSkillMap | undefined,
  skillPoints: number,
  skillId: string,
): { ok: boolean; reason?: string } {
  const node = getSkillTreeNode(profession, skillId);
  if (!node) return { ok: false, reason: 'Habilidade não encontrada.' };
  const cur = getSkillLevel(skills, skillId);
  if (cur >= node.maxLevel) return { ok: false, reason: 'Nível máximo atingido.' };
  if (skillPoints <= 0) return { ok: false, reason: 'Sem pontos de habilidade disponíveis.' };
  if (node.prerequisite) {
    const reqLvl = getSkillLevel(skills, node.prerequisite.skillId);
    if (reqLvl < node.prerequisite.level) {
      const reqNode = getSkillTreeNode(profession, node.prerequisite.skillId);
      return {
        ok: false,
        reason: `Requer ${reqNode?.name ?? node.prerequisite.skillId} Nv ${node.prerequisite.level}.`,
      };
    }
  }
  return { ok: true };
}

export function investSkillPointInDraft(
  draft: UnitCustomizationDraft,
  skillId: string,
): UnitCustomizationDraft {
  const check = canInvestSkillPoint(
    draft.profession,
    draft.skills,
    draft.skillPoints ?? 0,
    skillId,
  );
  if (!check.ok) return draft;
  const cur = getSkillLevel(draft.skills, skillId);
  return {
    ...draft,
    skillPoints: (draft.skillPoints ?? 0) - 1,
    skills: {
      ...(draft.skills ?? {}),
      [skillId]: cur + 1,
    },
  };
}

export function investAttributePointInDraft(
  draft: UnitCustomizationDraft,
  attr: AttributeKey,
): UnitCustomizationDraft {
  const available = Math.max(0, draft.attributePoints ?? 0);
  if (available <= 0) return draft;
  const safeLevel = Math.max(1, Math.floor(draft.level ?? 1));
  const cap = computeCanonicalAttributeCap(safeLevel);
  const prof = PROFESSION_DEFINITIONS[resolveProfessionId(draft.profession)];
  const baseVal =
    draft.baseAttributesOverride?.[attr] ??
    prof.baseAttributes[attr] ??
    0;
  const cur = Math.max(0, draft.allocatedAttributes?.[attr] ?? 0);
  if (baseVal + cur >= cap) return draft;
  return {
    ...draft,
    attributePoints: available - 1,
    allocatedAttributes: {
      ...(draft.allocatedAttributes ?? {}),
      [attr]: cur + 1,
    },
  };
}

export function autoDistributeAttributePoints(
  profession: ProfessionId,
  level: number,
  rng: () => number = Math.random,
): Partial<Record<AttributeKey, number>> {
  const points = getTotalAttributePointsForLevel(level);
  const allocated: Partial<Record<AttributeKey, number>> = {};
  if (points <= 0) return allocated;

  const cap = computeCanonicalAttributeCap(level);
  const baseAttrs = PROFESSION_DEFINITIONS[resolveProfessionId(profession)].baseAttributes;

  const priorityByProf: Record<ProfessionId, AttributeKey[]> = {
    swordsman: ['FOR', 'VIG', 'FOR', 'VIG', 'AGI', 'DEX', 'SOR'],
    archer: ['DEX', 'AGI', 'DEX', 'VIG', 'AGI', 'INT', 'SOR'],
    thief: ['AGI', 'DEX', 'AGI', 'DEX', 'VIG', 'FOR', 'SOR'],
    gunslinger: ['DEX', 'SOR', 'AGI', 'DEX', 'VIG', 'AGI', 'SOR'],
    mage: ['INT', 'DEX', 'INT', 'VIG', 'INT', 'AGI', 'SOR'],
    merchant: ['FOR', 'VIG', 'FOR', 'DEX', 'VIG', 'AGI', 'SOR'],
    acolyte: ['INT', 'VIG', 'INT', 'DEX', 'VIG', 'AGI', 'SOR'],
    taekwon: ['FOR', 'AGI', 'FOR', 'AGI', 'VIG', 'DEX', 'SOR'],
  };

  const pool = priorityByProf[profession] ?? ['FOR', 'VIG', 'AGI', 'DEX', 'INT', 'SOR'];
  for (let i = 0; i < points; i++) {
    const eligible = pool.filter((k) => (baseAttrs[k] ?? 0) + (allocated[k] ?? 0) < cap);
    if (eligible.length === 0) break;
    const picked = eligible[Math.floor(rng() * eligible.length)];
    allocated[picked] = (allocated[picked] ?? 0) + 1;
  }
  return allocated;
}

export function respecHeroDraftSkills(draft: UnitCustomizationDraft): UnitCustomizationDraft {
  const spentSkills = getSpentSkillPoints(draft.skills);
  const spentAttrs = getSpentAttributePoints(draft.allocatedAttributes);
  if (spentSkills <= 0 && spentAttrs <= 0) return draft;
  return {
    ...draft,
    skillPoints: (draft.skillPoints ?? 0) + spentSkills,
    skills: {},
    attributePoints: (draft.attributePoints ?? 0) + spentAttrs,
    allocatedAttributes: {},
  };
}

/**
 * Automatically distributes all available skill points for a hero level along
 * their profession's Skill Tree, strictly respecting prerequisites and
 * prioritizing weapon-compatible & active combat skills.
 */
export function autoDistributeSkillPoints(
  profession: ProfessionId,
  level: number,
  weaponCategory?: WeaponCategory,
  rng: () => number = Math.random,
): { skills: HeroSkillMap; skillPoints: number } {
  const safeLevel = Math.max(1, Math.min(MAX_HERO_LEVEL, Math.floor(level)));
  let remaining = getTotalSkillPointsForLevel(safeLevel);
  const skills: HeroSkillMap = {};
  const tree = getSkillTreeForProfession(profession);

  const isWeaponCompatible = (node: SkillTreeNode): boolean => {
    if (!weaponCategory || !node.requiresWeaponCategories || node.requiresWeaponCategories.length === 0) {
      return true;
    }
    return node.requiresWeaponCategories.includes(weaponCategory);
  };

  while (remaining > 0) {
    const candidates = tree.filter((node) => {
      const cur = getSkillLevel(skills, node.id);
      if (cur >= node.maxLevel) return false;
      if (node.prerequisite) {
        if (getSkillLevel(skills, node.prerequisite.skillId) < node.prerequisite.level) {
          return false;
        }
      }
      return true;
    });

    if (candidates.length === 0) break;

    // Prefer weapon-compatible nodes when any exist
    const compat = candidates.filter(isWeaponCompatible);
    const pool = compat.length > 0 ? compat : candidates;

    // Count how many active skills have been unlocked so every randomized hero has combat skills
    const unlockedActives = tree.filter(
      (n) => n.kind === 'active' && getSkillLevel(skills, n.id) > 0,
    ).length;

    const weighted = pool.map((node) => {
      const cur = getSkillLevel(skills, node.id);
      let weight = 10;

      // Ensure at least 1-2 active skills early on
      if (node.kind === 'active' && cur === 0) {
        weight += unlockedActives === 0 ? 35 : unlockedActives === 1 ? 18 : 8;
      }

      // Strongly reward weapon-matching skills
      if (weaponCategory && node.requiresWeaponCategories?.includes(weaponCategory)) {
        weight += 18;
      }

      // Slightly boost prerequisites of higher-tier skills that aren't unlocked yet
      const unlocksTier = tree.some(
        (other) =>
          other.prerequisite?.skillId === node.id &&
          cur < other.prerequisite.level &&
          isWeaponCompatible(other),
      );
      if (unlocksTier) {
        weight += 14;
      }

      // Reward newly unlocked tier 2/3 signature skills
      if (node.tier >= 2 && cur === 0) {
        weight += 16;
      }

      // Avoid over-stacking merchant economy passive in pure Arena combat when other skills exist
      if (node.id === 'merchant_discount_overcharge' && pool.length > 1) {
        weight = 2;
      }

      // Slight diversity preference so builds don't dump everything into 1 node unnecessarily
      if (cur >= 2) {
        weight = Math.max(4, Math.floor(weight * 0.65));
      }

      return { node, weight };
    });

    const totalWeight = weighted.reduce((acc, item) => acc + item.weight, 0);
    let roll = rng() * totalWeight;
    let picked = weighted[0].node;
    for (const item of weighted) {
      roll -= item.weight;
      if (roll <= 0) {
        picked = item.node;
        break;
      }
    }

    skills[picked.id] = getSkillLevel(skills, picked.id) + 1;
    remaining -= 1;
  }

  return { skills, skillPoints: remaining };
}

export function randomizeDraftLevelAndSkills(
  draft: UnitCustomizationDraft,
  targetLevel: number,
  weaponCategory?: WeaponCategory,
  rng: () => number = Math.random,
): UnitCustomizationDraft {
  if (draft.isMonster) return draft;
  const clamped = Math.max(1, Math.min(MAX_HERO_LEVEL, Math.floor(targetLevel)));
  const distributed = autoDistributeSkillPoints(
    draft.profession,
    clamped,
    weaponCategory,
    rng,
  );
  const allocatedAttributes = autoDistributeAttributePoints(draft.profession, clamped, rng);
  return {
    ...draft,
    level: clamped,
    xp: HERO_XP_THRESHOLDS[clamped] ?? 0,
    skills: distributed.skills,
    skillPoints: distributed.skillPoints,
    allocatedAttributes,
    attributePoints: 0,
  };
}

export function getHeroPassiveSummaries(
  profession: ProfessionId,
  skills: HeroSkillMap | undefined,
): Array<{ id: string; name: string; level: number; effectText: string }> {
  const nodes = getSkillTreeForProfession(profession);
  const result: Array<{ id: string; name: string; level: number; effectText: string }> = [];
  for (const n of nodes) {
    if (n.kind !== 'passive') continue;
    const lvl = getSkillLevel(skills, n.id);
    if (lvl > 0) {
      result.push({
        id: n.id,
        name: n.name,
        level: lvl,
        effectText: n.levelEffects[lvl - 1] ?? n.summary,
      });
    }
  }
  return result;
}

export function getMerchantEconomyPctFromSquad(squad: UnitCustomizationDraft[]): number {
  let maxLvl = 0;
  for (const hero of squad) {
    if (hero.profession === 'merchant') {
      const lvl = getSkillLevel(hero.skills, 'merchant_discount_overcharge');
      if (lvl > maxLvl) maxLvl = lvl;
    }
  }
  return maxLvl * 10; // 0%, 10%, 20%, 30%
}

// Active skills that cost PM scale +1 PM per level above Nv 1 (0 PM skills stay 0 PM).
export function getScaledSkillPmCost(basePm: number, skillLevel: number): number {
  if (basePm <= 0) return 0;
  return basePm + Math.max(0, skillLevel - 1);
}

// Build runtime SkillDefinitions for a hero's learned active skills (level >= 1)
export function buildActiveSkillDefinitionsForHero(
  profession: ProfessionId,
  skills: HeroSkillMap | undefined,
  inRunMode = false,
): SkillDefinition[] {
  const out: SkillDefinition[] = [];
  const lvlOf = (id: string) => getSkillLevel(skills, id);

  if (profession === 'archer') {
    const doubleStrafe = lvlOf('archer_double_strafe');
    if (doubleStrafe > 0) {
      const mult = [0.6, 0.75, 0.9][doubleStrafe - 1];
      const cd = 2 + doubleStrafe;
      out.push({
        id: 'archer_double_strafe',
        name: 'Rajada de Flechas',
        category: 'class_skill',
        skillLevel: doubleStrafe,
        paCost: 2,
        pmCost: 2,
        targetType: 'enemy_or_barrel',
        damageKind: 'physical',
        useWeaponRange: true,
        range: 6,
        cooldown: cd,
        multiHitCount: 2,
        exclusiveWithBasicAttack: true,
        damageMultiplier: mult,
        requiresWeaponCategories: ['longbow_2h', 'crossbow_1h'],
        description: `2 PA · 2 PM (Rec ${cd}t): Dispara 2 flechas (${Math.round(mult * 100)}% do dano básico cada). Não pode combinar com Ataque Básico no mesmo turno.`,
        synergyHint: 'Aplica flechas elementais e dispara 2 flechas distintas testando esquiva duas vezes.',
      });
    }
    const chargeArrow = lvlOf('archer_charge_arrow');
    if (chargeArrow > 0) {
      const mult = [1.0, 1.15, 1.3][chargeArrow - 1];
      const stunTurns = [2, 3, 4][chargeArrow - 1];
      const cd = 2 + chargeArrow;
      out.push({
        id: 'archer_charge_arrow',
        name: 'Disparo Violento',
        category: 'class_skill',
        skillLevel: chargeArrow,
        paCost: 2,
        pmCost: 0,
        targetType: 'enemy_or_barrel',
        damageKind: 'physical',
        useWeaponRange: true,
        range: 6,
        cooldown: cd,
        damageMultiplier: mult,
        pushDistance: 2,
        slamWallBonusStun: true,
        statusTurns: stunTurns,
        requiresWeaponCategories: ['longbow_2h', 'crossbow_1h'],
        description: `2 PA · 0 PM (Rec ${cd}t): ${Math.round(mult * 100)}% dano + empurra 2 caselas (colisão: Atordoa ${stunTurns}t).`,
        synergyHint: 'Empurre inimigos contra paredes ou buracos para controle.',
      });
    }
    const arrowShower = lvlOf('archer_arrow_shower');
    if (arrowShower > 0) {
      const mult = [0.8, 1.0, 1.2][arrowShower - 1];
      const cd = 2 + arrowShower;
      out.push({
        id: 'archer_arrow_shower',
        name: 'Chuva de Flechas',
        category: 'class_skill',
        skillLevel: arrowShower,
        paCost: 2,
        pmCost: 3,
        targetType: 'area_3x3',
        damageKind: 'physical',
        useWeaponRange: true,
        range: 6,
        cooldown: cd,
        damageMultiplier: mult,
        pushDistance: 1,
        ignoresHalfCover: true,
        requiresWeaponCategories: ['longbow_2h', 'crossbow_1h'],
        description: `2 PA · 3 PM (Rec ${cd}t): Área 3×3 com ${Math.round(mult * 100)}% dano + empurra 1 casela.`,
        synergyHint: 'Ignora meia cobertura e dispersa formações inimigas.',
      });
    }
    const concentrate = lvlOf('archer_concentrate');
    if (concentrate > 0) {
      const turns = [3, 4, 5][concentrate - 1];
      const cd = turns + 1;
      out.push({
        id: 'archer_concentrate',
        name: 'Concentrar',
        category: 'class_skill',
        skillLevel: concentrate,
        paCost: 1,
        pmCost: 2,
        targetType: 'self',
        range: 0,
        cooldown: cd,
        concentrateBonus: concentrate,
        revealsHiddenRadius: 4,
        statusTurns: turns,
        description: `1 PA · 2 PM (Rec ${cd}t): +${concentrate} AGI e +${concentrate} DEX por ${turns}t; revela ocultos em raio 4.`,
        synergyHint: 'Buff duradouro de precisão e esquiva que também revela alvos ocultos.',
      });
    }
    const craftArrows = lvlOf('archer_craft_arrows');
    if (craftArrows > 0) {
      const turns = [3, 5, 7][craftArrows - 1];
      const cd = turns + 1;
      const bonusDmg = [2, 4, 6][craftArrows - 1];
      out.push({
        id: 'archer_craft_arrows',
        name: 'Fabricar Flechas',
        category: 'class_skill',
        skillLevel: craftArrows,
        paCost: 2,
        pmCost: 1,
        targetType: 'self',
        range: 0,
        cooldown: cd,
        requiresElementChoice: ['Fogo', 'Água', 'Vento', 'Terra'],
        imbueElementTurns: turns,
        imbueBonusDamage: bonusDmg,
        description: `2 PA · 1 PM (Rec ${cd}t): Escolhe Fogo/Água/Vento/Terra por ${turns}t (+${bonusDmg} dano elemental).`,
        synergyHint: 'Explore a fraqueza elemental do bioma para multiplicar dano por vários turnos.',
      });
    }
  }

  if (profession === 'swordsman') {
    const bash = lvlOf('swordsman_bash');
    if (bash > 0) {
      const mult = [1.3, 1.55, 1.8][bash - 1];
      const stunChance = [30, 50, 70][bash - 1];
      const cd = 1 + bash;
      out.push({
        id: 'swordsman_bash',
        name: 'Golpe Fulminante',
        category: 'class_skill',
        skillLevel: bash,
        paCost: 2,
        pmCost: 1,
        targetType: 'enemy_or_barrel',
        damageKind: 'physical',
        range: 1,
        cooldown: cd,
        damageMultiplier: mult,
        stunChancePct: stunChance,
        statusTurns: 2,
        description: `2 PA · 1 PM (Rec ${cd}t): ${Math.round(mult * 100)}% dano físico + ${stunChance}% de chance de Atordoar 2t (teste de VIG).`,
        synergyHint: 'Golpe principal de alto impacto com chance crescente de atordoamento por nível.',
      });
    }
    const provoke = lvlOf('swordsman_provoke');
    if (provoke > 0) {
      const rdPen = [2, 4, 6][provoke - 1];
      const turns = [2, 3, 4][provoke - 1];
      const cd = turns + 1;
      out.push({
        id: 'swordsman_provoke',
        name: 'Provocar',
        category: 'class_skill',
        skillLevel: provoke,
        paCost: 1,
        pmCost: 1,
        targetType: 'enemy',
        range: 3,
        cooldown: cd,
        provokeRdPenalty: rdPen,
        statusTurns: turns,
        description: `1 PA · 1 PM (Rec ${cd}t · Alc 3): Obriga alvo a atacar o Espadachim por ${turns}t e impõe -${rdPen} RD Física.`,
        synergyHint: 'Reduz a armadura do alvo por múltiplos turnos e protege aliados frágeis.',
      });
    }
    const magnum = lvlOf('swordsman_magnum_break');
    if (magnum > 0) {
      const mult = [1.0, 1.2, 1.4][magnum - 1];
      const imbueTurns = [3, 4, 5][magnum - 1];
      const cd = 1 + magnum;
      out.push({
        id: 'swordsman_magnum_break',
        name: 'Impacto Explosivo',
        category: 'class_skill',
        skillLevel: magnum,
        paCost: 2,
        pmCost: 3,
        targetType: 'area_3x3_self',
        damageKind: 'physical',
        element: 'Fogo',
        range: 1,
        cooldown: cd,
        damageMultiplier: mult,
        pushDistance: 1,
        imbueElementTurns: imbueTurns,
        imbueBonusDamage: 4,
        description: `2 PA · 3 PM (Rec ${cd}t): Área 3×3 Fogo (${Math.round(mult * 100)}% dano), empurra 1 casela e imbui Fogo ${imbueTurns}t.`,
        synergyHint: 'Limpa inimigos ao redor e deixa sua espada flamejante por vários turnos.',
      });
    }
    const endure = lvlOf('swordsman_endure');
    if (endure > 0) {
      const rdBonus = [3, 5, 8][endure - 1];
      const turns = [3, 4, 5][endure - 1];
      const cd = turns + 1;
      out.push({
        id: 'swordsman_endure',
        name: 'Vigor',
        category: 'class_skill',
        skillLevel: endure,
        paCost: 1,
        pmCost: 2,
        targetType: 'self',
        range: 0,
        cooldown: cd,
        vigorRdBonus: rdBonus,
        knockbackStunImmune: true,
        statusTurns: turns,
        description: `1 PA · 2 PM (Rec ${cd}t): +${rdBonus} RD Física + imune a Atordoar, Congelar e Empurrar por ${turns}t.`,
        synergyHint: 'Combine com Provocar para segurar chefes na linha de frente.',
      });
    }
  }

  if (profession === 'thief') {
    const envenom = lvlOf('thief_envenom');
    if (envenom > 0) {
      const mult = [1.0, 1.15, 1.3][envenom - 1];
      const dot = [6, 10, 14][envenom - 1];
      const turns = [4, 5, 6][envenom - 1];
      const cd = 1 + envenom;
      out.push({
        id: 'thief_envenom',
        name: 'Envenenar',
        category: 'class_skill',
        skillLevel: envenom,
        paCost: 2,
        pmCost: 1,
        targetType: 'enemy_or_barrel',
        damageKind: 'physical',
        range: 1,
        cooldown: cd,
        damageMultiplier: mult,
        appliesStatus: 'poisoned',
        statusTurns: turns,
        statusDamage: dot,
        description: `2 PA · 1 PM (Rec ${cd}t): ${Math.round(mult * 100)}% dano + aplica Veneno (${dot} dano/turno por ${turns}t).`,
        synergyHint: 'Desgasta inimigos de alta RD com dano contínuo prolongado.',
      });
    }
    const detox = lvlOf('thief_detoxify');
    if (detox > 0) {
      const cd = 1 + detox;
      out.push({
        id: 'thief_detoxify',
        name: 'Desintoxicar',
        category: 'class_skill',
        skillLevel: detox,
        paCost: 1,
        pmCost: 1,
        targetType: 'self_or_ally',
        range: 1,
        cooldown: cd,
        cleanseNegativeCount: detox,
        healBase: detox === 1 ? 0 : detox === 2 ? 10 : 20,
        description: `1 PA · 1 PM (Rec ${cd}t · Alc 1): Cura Veneno${detox >= 2 ? ' e outros status + cura leve' : ''} em si ou aliado adjacente.`,
        synergyHint: 'Remove venenos mortais e protege aliados adjacentes.',
      });
    }
    const sand = lvlOf('thief_sand_attack');
    if (sand > 0) {
      const pen = [2, 3, 4][sand - 1];
      const turns = [3, 4, 5][sand - 1];
      const cd = turns + 1;
      out.push({
        id: 'thief_sand_attack',
        name: 'Chutar Areia',
        category: 'class_skill',
        skillLevel: sand,
        paCost: 1,
        pmCost: 1,
        targetType: 'enemy',
        range: 1,
        cooldown: cd,
        sandDcPenalty: pen,
        statusTurns: turns,
        description: `1 PA · 1 PM (Rec ${cd}t · Alc 1): Impõe -${pen} DC ao inimigo por ${turns}t${sand === 3 ? ' + 40% Cegueira 2t' : ''}.`,
        synergyHint: 'Sinergiza com a Esquiva alta do Gatuno para evitar acertos.',
      });
    }
    const hiding = lvlOf('thief_hiding');
    if (hiding > 0) {
      const turns = [3, 4, 5][hiding - 1];
      const cd = turns + 1;
      out.push({
        id: 'thief_hiding',
        name: 'Esconderijo',
        category: 'class_skill',
        skillLevel: hiding,
        paCost: 1,
        pmCost: 2,
        targetType: 'self',
        range: 0,
        cooldown: cd,
        appliesHiddenTurns: turns,
        description: `1 PA · 2 PM (Rec ${cd}t): Fica Oculto por ${turns}t (imune a alvos diretos e áreas; não pode mover/atacar enquanto oculto).`,
        synergyHint: 'Salva o Gatuno quando cercado; pode ser revelado por Concentrar/Chama/Revelação.',
      });
    }
    const backSlide = lvlOf('thief_back_slide');
    if (backSlide > 0) {
      const fleeTurns = backSlide === 2 ? 2 : backSlide >= 3 ? 3 : 0;
      const cd = 1 + backSlide;
      out.push({
        id: 'thief_back_slide',
        name: 'Recuar',
        category: 'class_skill',
        skillLevel: backSlide,
        paCost: 1,
        pmCost: 1,
        targetType: 'dash_tile',
        range: 3,
        cooldown: cd,
        dashRange: 3,
        isBackwardLeap: true,
        selfFleeBonus: backSlide > 1 ? backSlide - 1 : 0,
        statusTurns: fleeTurns > 0 ? fleeTurns : undefined,
        description: `1 PA · 1 PM (Rec ${cd}t): Salta até 3 caselas em linha reta sem sofrer reações${backSlide > 1 ? ` (+${backSlide - 1} ESQ por ${fleeTurns}t)` : ''}.`,
        synergyHint: 'Reposicionamento tático rápido para fugir ou ganhar vantagem defensiva.',
      });
    }
  }

  if (profession === 'gunslinger') {
    const flipCoin = lvlOf('gunslinger_flip_coin');
    if (flipCoin > 0) {
      const flee = [2, 3, 4][flipCoin - 1];
      const dmg = [4, 6, 8][flipCoin - 1];
      const turns = [3, 4, 5][flipCoin - 1];
      const cd = turns + 1;
      out.push({
        id: 'gunslinger_flip_coin',
        name: 'Cara ou Coroa',
        category: 'class_skill',
        skillLevel: flipCoin,
        paCost: 1,
        pmCost: 1,
        targetType: 'self',
        range: 0,
        cooldown: cd,
        coinFlipBuff: { flee, dmg, turns },
        description: `1 PA · 1 PM (Rec ${cd}t): Moeda da sorte por ${turns}t: Cara (+${flee} ESQ) ou Coroa (+${dmg} Dano).`,
        synergyHint: 'Buff duradouro que potencializa Esquiva ou Dano por vários turnos.',
      });
    }
    const rapid = lvlOf('gunslinger_rapid_shower');
    if (rapid > 0) {
      const mult = [1.0, 1.15, 1.3][rapid - 1];
      const cd = 2 + rapid;
      out.push({
        id: 'gunslinger_rapid_shower',
        name: 'Rajada Certeira',
        category: 'class_skill',
        skillLevel: rapid,
        paCost: 2,
        pmCost: 1,
        targetType: 'enemy_or_barrel',
        damageKind: 'physical',
        useWeaponRange: true,
        range: 4,
        cooldown: cd,
        damageMultiplier: mult,
        noMeleeRangedPenalty: true,
        pushDistance: 1,
        requiresWeaponCategories: ['pistol_1h'],
        description: `2 PA · 1 PM (Rec ${cd}t · Pistola): ${Math.round(mult * 100)}% dano sem penalidade a curta distância + empurra 1 casela.`,
        synergyHint: 'Afasta inimigos que colaram no Justiceiro.',
      });
    }
    const desperado = lvlOf('gunslinger_desperado');
    if (desperado > 0) {
      const mult = [1.0, 1.2, 1.4][desperado - 1];
      const cd = 2 + desperado;
      out.push({
        id: 'gunslinger_desperado',
        name: 'Desperado',
        category: 'class_skill',
        skillLevel: desperado,
        paCost: 2,
        pmCost: 3,
        targetType: 'area_3x3_self',
        damageKind: 'physical',
        element: 'Fogo',
        range: 1,
        cooldown: cd,
        damageMultiplier: mult,
        noMeleeRangedPenalty: true,
        requiresWeaponCategories: ['pistol_1h'],
        description: `2 PA · 3 PM (Rec ${cd}t · Pistola): Área 3×3 centrada em si com ${Math.round(mult * 100)}% dano de Fogo.`,
        synergyHint: 'Devastador quando cercado por múltiplos inimigos.',
      });
    }
    const gatling = lvlOf('gunslinger_gatling_bomb');
    if (gatling > 0) {
      const mult = [0.95, 1.15, 1.35][gatling - 1];
      const cd = 2 + gatling;
      out.push({
        id: 'gunslinger_gatling_bomb',
        name: 'Tiro Bombinha',
        category: 'class_skill',
        skillLevel: gatling,
        paCost: 2,
        pmCost: 3,
        targetType: 'area_3x3',
        damageKind: 'physical',
        element: 'Fogo',
        range: 5,
        cooldown: cd,
        damageMultiplier: mult,
        ignoresHalfCover: true,
        requiresWeaponCategories: ['pistol_1h', 'rifle_2h'],
        description: `2 PA · 3 PM (Rec ${cd}t · Alc 5): Explosão 3×3 causando ${Math.round(mult * 100)}% dano de Fogo.`,
        synergyHint: 'Explode grupos à distância e detona barris.',
      });
    }
    const tracking = lvlOf('gunslinger_tracking');
    if (tracking > 0) {
      const mult = [1.2, 1.4, 1.6][tracking - 1];
      const dc = [2, 3, 4][tracking - 1];
      const cd = 2 + tracking;
      out.push({
        id: 'gunslinger_tracking',
        name: 'Rastrear o Alvo',
        category: 'class_skill',
        skillLevel: tracking,
        paCost: 2,
        pmCost: 2,
        targetType: 'enemy_or_barrel',
        damageKind: 'physical',
        useWeaponRange: true,
        range: 6,
        cooldown: cd,
        damageMultiplier: mult,
        skillPrecisionBonus: dc,
        ignoreRdPct: 0.5,
        requiresWeaponCategories: ['rifle_2h'],
        description: `2 PA · 2 PM (Rec ${cd}t · Rifle 2M): ${Math.round(mult * 100)}% dano, +${dc} DC e ignora 50% da RD Física.`,
        synergyHint: 'Abate golens e tanques blindados à longa distância.',
      });
    }
    const panic = lvlOf('gunslinger_panic');
    if (panic > 0) {
      const flee = [4, 5, 6][panic - 1];
      const mov = [2, 2, 3][panic - 1];
      const turns = [3, 4, 5][panic - 1];
      const cd = turns + 1;
      out.push({
        id: 'gunslinger_panic',
        name: 'Pânico do Justiceiro',
        category: 'class_skill',
        skillLevel: panic,
        paCost: 1,
        pmCost: 2,
        targetType: 'self',
        range: 0,
        cooldown: cd,
        requiresHpBelowPct: 0.4,
        gunslingerPanicFlee: flee,
        gunslingerPanicMove: mov,
        statusTurns: turns,
        description: `1 PA · 2 PM (Rec ${cd}t · <40% PV): +${flee} ESQ e +${mov} Movimento por ${turns}t.`,
        synergyHint: 'Sobrevivência extrema quando está perto de cair.',
      });
    }
  }

  if (profession === 'mage') {
    const bolt = lvlOf('mage_elemental_bolt');
    if (bolt > 0) {
      const base = [8, 12, 16][bolt - 1];
      const intMult = [2.5, 2.5, 3][bolt - 1];
      const cd = 1 + bolt;
      out.push({
        id: 'mage_elemental_bolt',
        name: 'Lança Elemental',
        category: 'class_skill',
        skillLevel: bolt,
        paCost: 2,
        pmCost: 2,
        targetType: 'enemy_or_barrel',
        damageKind: 'magic',
        element: 'Fogo',
        range: 7,
        cooldown: cd,
        bonusFlatDamage: base,
        powerStatOverride: 'INT',
        powerStatMultiplier: intMult,
        ignoresHalfCover: true,
        requiresElementChoice: ['Fogo', 'Água', 'Vento'],
        description: `2 PA · 2 PM (Rec ${cd}t · Alc 7): Escolhe Fogo, Gelo (Água) ou Raios (Vento) · Dano ${base} + INT×${intMult}.`,
        synergyHint: 'Cajado 2M reduz o custo em -1 PM; explore fraquezas elementais.',
      });
    }
    const fireball = lvlOf('mage_fireball');
    if (fireball > 0) {
      const base = [9, 14, 18][fireball - 1];
      const intMult = [2.25, 2.5, 3][fireball - 1];
      const burnTurns = fireball === 2 ? 3 : fireball >= 3 ? 4 : undefined;
      const cd = 1 + fireball;
      out.push({
        id: 'mage_fireball',
        name: 'Bola de Fogo',
        category: 'class_skill',
        skillLevel: fireball,
        paCost: 2,
        pmCost: 3,
        targetType: 'area_3x3',
        damageKind: 'magic',
        element: 'Fogo',
        range: 7,
        cooldown: cd,
        bonusFlatDamage: base,
        powerStatOverride: 'INT',
        powerStatMultiplier: intMult,
        ignoresHalfCover: true,
        appliesStatus: fireball >= 2 ? 'burning' : undefined,
        statusTurns: burnTurns,
        statusDamage: fireball >= 2 ? 6 : undefined,
        description: `2 PA · 3 PM (Rec ${cd}t · Alc 7): Explosão 3×3 de Fogo (${base} + INT×${intMult})${burnTurns ? ` + Combustão ${burnTurns}t` : ''}.`,
        synergyHint: 'Devasta agrupamentos inimigos e detona barris.',
      });
    }
    const frost = lvlOf('mage_frost_diver');
    if (frost > 0) {
      const base = [8, 12, 16][frost - 1];
      const intMult = [2.25, 2.5, 3][frost - 1];
      const ccTurns = [2, 3, 4][frost - 1];
      const cd = 1 + frost;
      out.push({
        id: 'mage_frost_diver',
        name: 'Rajada Congelante',
        category: 'class_skill',
        skillLevel: frost,
        paCost: 2,
        pmCost: 3,
        targetType: 'enemy_or_barrel',
        damageKind: 'magic',
        element: 'Água',
        range: 6,
        cooldown: cd,
        bonusFlatDamage: base,
        powerStatOverride: 'INT',
        powerStatMultiplier: intMult,
        freezeOrSlowSplit: true,
        statusTurns: ccTurns,
        ignoresHalfCover: true,
        description: `2 PA · 3 PM (Rec ${cd}t · Alc 6): Dano de Água (${base} + INT×${intMult}) · Congelar / Lento ${ccTurns}t.`,
        synergyHint: 'Ótimo controle tático contra monstros de Fogo.',
      });
    }
    const shield = lvlOf('mage_energy_coat');
    if (shield > 0) {
      const rd = [5, 7, 9][shield - 1];
      const turns = [3, 4, 5][shield - 1];
      const cd = turns + 1;
      out.push({
        id: 'mage_energy_coat',
        name: 'Escudo Mágico',
        category: 'class_skill',
        skillLevel: shield,
        paCost: 1,
        pmCost: 3,
        targetType: 'self',
        range: 0,
        cooldown: cd,
        magicShieldRdBonus: rd,
        statusTurns: turns,
        description: `1 PA · 3 PM (Rec ${cd}t): +${rd} RD Física e Mágica por ${turns} turnos.`,
        synergyHint: 'Barreira arcana prolongada que sustenta o Mago por vários turnos.',
      });
    }
    const petrify = lvlOf('mage_stone_curse');
    if (petrify > 0) {
      const basePct = [60, 70, 80][petrify - 1];
      const turns = [2, 3, 4][petrify - 1];
      const cd = turns + 1;
      out.push({
        id: 'mage_stone_curse',
        name: 'Petrificar',
        category: 'class_skill',
        skillLevel: petrify,
        paCost: 1,
        pmCost: 3,
        targetType: 'enemy',
        range: 5,
        cooldown: cd,
        petrifyBaseChancePct: basePct,
        statusTurns: turns,
        description: `1 PA · 3 PM (Rec ${cd}t · Alc 5): ${basePct}% + INT×3% de chance de Petrificar por ${turns}t.`,
        synergyHint: 'Imobiliza ameaças perigosas por vários turnos.',
      });
    }
    const sight = lvlOf('mage_sight');
    if (sight > 0) {
      const dmg = [0, 8, 14][sight - 1];
      const cd = 1 + sight;
      out.push({
        id: 'mage_sight',
        name: 'Chama Reveladora',
        category: 'class_skill',
        skillLevel: sight,
        paCost: 1,
        pmCost: 1,
        targetType: 'self',
        range: 0,
        cooldown: cd,
        revealsHiddenRadius: 1,
        revealDamage: dmg,
        element: 'Fogo',
        description: `1 PA · 1 PM (Rec ${cd}t): Revela inimigos ocultos em área 3×3 ao redor${dmg > 0 ? ` (+${dmg} dano de Fogo)` : ''}.`,
        synergyHint: 'Cancela Esconderijo de inimigos furtivos.',
      });
    }
  }

  if (profession === 'merchant') {
    const warcry = lvlOf('merchant_loud_exclamation');
    if (warcry > 0) {
      const dmg = [2, 4, 6][warcry - 1];
      const turns = [3, 4, 5][warcry - 1];
      const radius = [3, 4, 5][warcry - 1];
      const cd = turns + 1;
      out.push({
        id: 'merchant_loud_exclamation',
        name: 'Grito de Guerra',
        category: 'class_skill',
        skillLevel: warcry,
        paCost: 1,
        pmCost: 2,
        targetType: 'self',
        range: radius,
        cooldown: cd,
        warcryForBonus: warcry,
        warcryDmgBonus: dmg,
        statusTurns: turns,
        description: `1 PA · 2 PM (Rec ${cd}t): +${warcry} FOR e +${dmg} Dano Físico para si e aliados em raio ${radius} por ${turns}t.`,
        synergyHint: 'Fortalece toda a linha de frente com alcance crescente por nível.',
      });
    }
    const mammonite = lvlOf('merchant_mammonite');
    if (mammonite > 0) {
      const mult = [1.75, 2.25, 2.85][mammonite - 1];
      const cd = 1 + mammonite;
      out.push({
        id: 'merchant_mammonite',
        name: 'Mammonita',
        category: 'class_skill',
        skillLevel: mammonite,
        paCost: 2,
        pmCost: inRunMode ? 0 : 2,
        goldCostInRun: 6,
        arenaPmCostOverride: 2,
        targetType: 'enemy_or_barrel',
        damageKind: 'physical',
        range: 1,
        cooldown: cd,
        damageMultiplier: mult,
        ignoreRdPct: 0.35,
        skillPrecisionBonus: 2,
        description: `2 PA · ${inRunMode ? '6 Ouro' : '2 PM (Arena)'} (Rec ${cd}t): Ataque adjacente com +${Math.round((mult - 1) * 100)}% dano, +2 DC e ignora 35% da RD Física!`,
        synergyHint: 'Golpe anti-chefe devastador — a IA reserva esta técnica exclusivamente para Chefes.',
      });
    }
    const cartRev = lvlOf('merchant_cart_revolution');
    if (cartRev > 0) {
      const mult = [0.9, 1.1, 1.3][cartRev - 1];
      const cd = 1 + cartRev;
      out.push({
        id: 'merchant_cart_revolution',
        name: 'Cavalo-de-Pau',
        category: 'class_skill',
        skillLevel: cartRev,
        paCost: 2,
        pmCost: 1,
        targetType: 'area_3x3_self',
        damageKind: 'physical',
        range: 1,
        cooldown: cd,
        damageMultiplier: mult,
        pushDistance: 1,
        description: `2 PA · 1 PM (Rec ${cd}t): Área 3×3 ao redor com ${Math.round(mult * 100)}% dano + empurra 1 casela.`,
        synergyHint: 'Abre espaço contra cercos inimigos com baixo custo de PM.',
      });
    }
    const otherCheek = lvlOf('merchant_other_cheek');
    if (otherCheek > 0) {
      out.push({
        id: 'merchant_other_cheek',
        name: 'A outra face',
        category: 'class_skill',
        skillLevel: 1,
        paCost: 2,
        pmCost: 0,
        targetType: 'enemy_or_barrel',
        damageKind: 'physical',
        range: 1,
        cooldown: 2,
        exclusiveWithBasicAttack: true,
        guaranteedFollowupHit: true,
        description: `2 PA · 0 PM (Rec 2t): Ataque básico adjacente; se acertar, desfere 2º golpe garantido sem esquiva! Não pode combinar com Ataque Básico no mesmo turno.`,
        synergyHint: 'Excelente contra alvos ágeis se o primeiro golpe conectar (substitui o Ataque Básico do turno).',
      });
    }
  }

  if (profession === 'acolyte') {
    const heal = lvlOf('acolyte_heal');
    if (heal > 0) {
      const base = [15, 30, 45][heal - 1];
      const intScale = [2, 2, 3][heal - 1];
      const cd = 1;
      out.push({
        id: 'acolyte_heal',
        name: 'Curar',
        category: 'class_skill',
        skillLevel: heal,
        paCost: 2,
        pmCost: 3,
        targetType: 'enemy_or_ally',
        damageKind: 'magic',
        element: 'Sagrado',
        range: 6,
        cooldown: cd,
        healBase: base,
        healIntScale: intScale,
        healCanDamageUndeadOrShadow: true,
        description: `2 PA · 3 PM (Rec 1t · Alc 6): Restaura ${base} + INT×${intScale} PV em aliado ou causa dano Sagrado em Mortos-Vivos/Sombrios.`,
        synergyHint: 'Cajado/Bastão 2M amplia a cura em +15% e +1 de alcance.',
      });
    }
    const blessing = lvlOf('acolyte_blessing');
    if (blessing > 0) {
      const dcPen = [2, 3, 4][blessing - 1];
      const rdPen = [2, 4, 6][blessing - 1];
      const turns = [3, 4, 5][blessing - 1];
      const cd = 1;
      out.push({
        id: 'acolyte_blessing',
        name: 'Bênção',
        category: 'class_skill',
        skillLevel: blessing,
        paCost: 1,
        pmCost: 2,
        targetType: 'enemy_or_ally',
        range: 6,
        cooldown: cd,
        blessingStatBonus: blessing,
        blessingUndeadDcPenalty: dcPen,
        blessingUndeadRdPenalty: rdPen,
        statusTurns: turns,
        description: `1 PA · 2 PM (Rec 1t · Alc 6): Aliado +${blessing} FOR/DEX/INT (${turns}t); Morto-Vivo/Sombrio -${dcPen} DC e -${rdPen} RD (${turns}t).`,
        synergyHint: 'Buff versátil prolongado ou debuff potente contra esqueletos e espectros.',
      });
    }
    const incAgi = lvlOf('acolyte_increase_agi');
    if (incAgi > 0) {
      const turns = [3, 4, 5][incAgi - 1];
      const cd = 1;
      out.push({
        id: 'acolyte_increase_agi',
        name: 'Aumentar Agilidade',
        category: 'class_skill',
        skillLevel: incAgi,
        paCost: 1,
        pmCost: 2,
        targetType: 'self_or_ally',
        range: 6,
        cooldown: cd,
        agiUpBonus: incAgi,
        statusTurns: turns,
        description: `1 PA · 2 PM (Rec 1t · Alc 6): +${incAgi} Movimento e +${incAgi} ESQ por ${turns}t; cura Lento.`,
        synergyHint: 'Acelera tanques ou melhora ainda mais a esquiva de Gatunos/Taekwons.',
      });
    }
    const decAgi = lvlOf('acolyte_decrease_agi');
    if (decAgi > 0) {
      const range = [6, 7, 8][decAgi - 1];
      const pmCost = 2;
      const turns = [3, 4, 5][decAgi - 1];
      const cd = turns + 1;
      out.push({
        id: 'acolyte_decrease_agi',
        name: 'Diminuir Agilidade',
        category: 'class_skill',
        skillLevel: decAgi,
        paCost: 1,
        pmCost,
        targetType: 'enemy',
        range,
        cooldown: cd,
        appliesStatus: 'slowed',
        statusTurns: turns,
        description: `1 PA · ${pmCost} PM (Rec ${cd}t · Alc ${range}): Aplica Lento (-1 Movimento e -3 ESQ) no inimigo por ${turns}t.`,
        synergyHint: 'Reduz mobilidade e esquiva do inimigo e prepara combos glaciais.',
      });
    }
    const pneuma = lvlOf('acolyte_pneuma');
    if (pneuma > 0) {
      const turns = [2, 3, 4][pneuma - 1];
      const cd = 1;
      out.push({
        id: 'acolyte_pneuma',
        name: 'Escudo Sagrado',
        category: 'class_skill',
        skillLevel: pneuma,
        paCost: 2,
        pmCost: 3,
        targetType: 'tile_barrier',
        range: 6,
        cooldown: cd,
        placesSacredBarrierTurns: turns,
        description: `2 PA · 3 PM (Rec 1t · Alc 6): Barreira luminosa por ${turns}t bloqueando 100% dos ataques à distância${pneuma === 3 ? ' (em cruz)' : ''}.`,
        synergyHint: 'Anula arqueiros e atiradores inimigos por múltiplos turnos.',
      });
    }
    const holyLight = lvlOf('acolyte_holy_light');
    if (holyLight > 0) {
      const base = [8, 12, 16][holyLight - 1];
      const intMult = [2.25, 2.5, 3][holyLight - 1];
      const cd = 1 + holyLight;
      out.push({
        id: 'acolyte_holy_light',
        name: 'Luz Divina',
        category: 'class_skill',
        skillLevel: holyLight,
        paCost: 2,
        pmCost: 2,
        targetType: 'enemy_or_barrel',
        damageKind: 'magic',
        element: 'Sagrado',
        range: 6,
        cooldown: cd,
        bonusFlatDamage: base,
        powerStatOverride: 'INT',
        powerStatMultiplier: intMult,
        ignoresHalfCover: true,
        description: `2 PA · 2 PM (Rec ${cd}t · Alc 6): Dano mágico Sagrado (${base} + INT×${intMult}).`,
        synergyHint: 'Eficaz contra qualquer alvo e devastador em Sombrios.',
      });
    }
    const cure = lvlOf('acolyte_cure');
    if (cure > 0) {
      const cd = 1;
      out.push({
        id: 'acolyte_cure',
        name: 'Medicar',
        category: 'class_skill',
        skillLevel: cure,
        paCost: 1,
        pmCost: 2,
        targetType: 'self_or_ally',
        range: 3,
        cooldown: cd,
        cleanseNegativeCount: cure,
        healBase: cure === 3 ? 12 : 0,
        description: `1 PA · 2 PM (Rec 1t · Alc 3): Purifica ${cure} status negativo(s) em si ou aliado até 3 caselas${cure === 3 ? ' (+12 PV)' : ''}.`,
        synergyHint: 'Limpa cegueira, veneno e lentidão de aliados próximos.',
      });
    }
    const ruwach = lvlOf('acolyte_ruwach');
    if (ruwach > 0) {
      const dmg = [0, 8, 14][ruwach - 1];
      const cd = 1;
      out.push({
        id: 'acolyte_ruwach',
        name: 'Revelação',
        category: 'class_skill',
        skillLevel: ruwach,
        paCost: 1,
        pmCost: 1,
        targetType: 'self',
        range: 0,
        cooldown: cd,
        revealsHiddenRadius: 1,
        revealDamage: dmg,
        element: 'Sagrado',
        description: `1 PA · 1 PM (Rec 1t): Revela inimigos ocultos em área 3×3 ao redor${dmg > 0 ? ` (+${dmg} dano Sagrado)` : ''}.`,
        synergyHint: 'Expõe inimigos escondidos ao redor do Noviço.',
      });
    }
  }

  if (profession === 'taekwon') {
    const running = lvlOf('taekwon_running_jump');
    if (running > 0) {
      const mult = [0.8, 1.05, 1.3][running - 1];
      const cd = 1 + running;
      out.push({
        id: 'taekwon_running_jump',
        name: 'Corrida & Salto',
        category: 'class_skill',
        skillLevel: running,
        paCost: 1,
        pmCost: 0,
        targetType: 'dash_tile',
        damageKind: 'physical',
        range: 3,
        cooldown: cd,
        dashRange: 3,
        isDashCollision: true,
        damageMultiplier: mult,
        pushDistance: 1,
        description: `1 PA · 0 PM (Rec ${cd}t): Avança até 3 caselas em linha reta; colidir em inimigo causa ${Math.round(mult * 100)}% dano + empurra 1 casela.`,
        synergyHint: 'Fecha distância rapidamente e já abre combo corpo a corpo.',
      });
    }
    const tornado = lvlOf('taekwon_tornado_kick');
    if (tornado > 0) {
      const mult = [0.9, 1.1, 1.3][tornado - 1];
      const cd = 1 + tornado;
      out.push({
        id: 'taekwon_tornado_kick',
        name: 'Chute do Tornado',
        category: 'class_skill',
        skillLevel: tornado,
        paCost: 2,
        pmCost: 2,
        targetType: 'area_3x3_self',
        damageKind: 'physical',
        range: 1,
        cooldown: cd,
        damageMultiplier: mult,
        description: `2 PA · 2 PM (Rec ${cd}t): Chute giratório 3×3 ao redor causando ${Math.round(mult * 100)}% dano físico.`,
        synergyHint: 'Aplica o elemento ativo da Brisa Leve em todos os alvos.',
      });
    }
    const sweep = lvlOf('taekwon_sweep_kick');
    if (sweep > 0) {
      const mult = [1.0, 1.15, 1.3][sweep - 1];
      const basePct = [50, 60, 70][sweep - 1];
      const cd = 1 + sweep;
      out.push({
        id: 'taekwon_sweep_kick',
        name: 'Rasteira',
        category: 'class_skill',
        skillLevel: sweep,
        paCost: 2,
        pmCost: 2,
        targetType: 'enemy_or_barrel',
        damageKind: 'physical',
        range: 1,
        cooldown: cd,
        damageMultiplier: mult,
        proneBaseChancePct: basePct,
        description: `2 PA · 2 PM (Rec ${cd}t): ${Math.round(mult * 100)}% dano + ${basePct}%+DEX×3% de chance de Derrubar (Caído).`,
        synergyHint: 'Derrube antes de usar Sequência para golpes devastadores.',
      });
    }
    const combo = lvlOf('taekwon_combo_sequence');
    if (combo > 0) {
      const mult = [0.85, 1.0, 1.15][combo - 1];
      const cd = 1 + combo;
      out.push({
        id: 'taekwon_combo_sequence',
        name: 'Sequência',
        category: 'class_skill',
        skillLevel: combo,
        paCost: 3,
        pmCost: 0,
        targetType: 'enemy_or_barrel',
        damageKind: 'physical',
        range: 1,
        cooldown: cd,
        multiHitCount: 3,
        damageMultiplier: mult,
        description: `3 PA · 0 PM (Rec ${cd}t): Desfere 3 ataques básicos seguidos (${Math.round(mult * 100)}% dano cada, rolando esquiva 3×).`,
        synergyHint: 'Combo de 3 golpes que aproveita Brisa Leve e Kihop.',
      });
    }
    const mildWind = lvlOf('taekwon_mild_wind');
    if (mildWind > 0) {
      const turns = [3, 5, 7][mildWind - 1];
      const cd = turns + 1;
      const bonusDmg = [2, 4, 6][mildWind - 1];
      out.push({
        id: 'taekwon_mild_wind',
        name: 'Brisa Leve',
        category: 'class_skill',
        skillLevel: mildWind,
        paCost: 1,
        pmCost: 3,
        targetType: 'self',
        range: 0,
        cooldown: cd,
        requiresElementChoice: ['Fogo', 'Água', 'Vento', 'Terra'],
        imbueElementTurns: turns,
        imbueBonusDamage: bonusDmg,
        description: `1 PA · 3 PM (Rec ${cd}t): Encanta chutes em Fogo/Água/Vento/Terra por ${turns}t (+${bonusDmg} dano).`,
        synergyHint: 'Adapta o Taekwon contra qualquer bioma ou chefe por vários turnos.',
      });
    }
  }

  for (const sk of out) {
    if (sk.category !== 'class_skill') continue;
    const lvl = sk.skillLevel ?? 1;
    if (lvl <= 1) continue;
    const oldPm = sk.pmCost;
    if (oldPm > 0) {
      const scaledPm = getScaledSkillPmCost(oldPm, lvl);
      sk.pmCost = scaledPm;
      sk.description = sk.description.replace(
        new RegExp(`·\\s*${oldPm}\\s*PM`),
        `· ${scaledPm} PM`,
      );
    }
    if (sk.arenaPmCostOverride && sk.arenaPmCostOverride > 0) {
      const oldArenaPm = sk.arenaPmCostOverride;
      const scaledArenaPm = getScaledSkillPmCost(oldArenaPm, lvl);
      sk.arenaPmCostOverride = scaledArenaPm;
      if (oldPm <= 0) {
        sk.description = sk.description.replace(
          new RegExp(`${oldArenaPm}\\s*PM\\s*\\(Arena\\)`),
          `${scaledArenaPm} PM (Arena)`,
        );
      }
    }
  }

  // Regra global das 8 classes jogáveis: no máximo 1 ataque básico OU 1 habilidade de dano por turno
  for (const sk of out) {
    if (sk.category === 'class_skill' && sk.damageKind && !sk.healBase) {
      sk.exclusiveWithBasicAttack = true;
    }
  }

  return out;
}
