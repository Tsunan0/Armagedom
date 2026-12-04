import {
  AptitudeDefinition,
  AptitudeId,
  ProficiencyBranch,
  ProficiencyCategoryId,
  ProficiencyMap,
  ProficiencyProgress,
  SkillDefinition,
} from './types';

export const PROFICIENCY_XP_THRESHOLDS: Record<1 | 2 | 3 | 4 | 5, number> = {
  1: 1,
  2: 4,
  3: 8,
  4: 13,
  5: 20,
};

export type Level4PassiveId =
  | 'passos_silenciosos'
  | 'ponto_cego'
  | 'equilibrio_perfeito'
  | 'foco_afiado'
  | 'sangue_fervente'
  | 'forca_inexoravel'
  | 'impacto_pesado'
  | 'massa_esmagadora'
  | 'olho_de_aguia'
  | 'recuo_agil'
  | 'ressonancia_voltaica'
  | 'armadura_de_rocha'
  | 'aura_de_graca'
  | 'afligir_a_mente'
  | 'muralha_humana'
  | 'retaliacao_blindada';

export interface ProficiencyBranchSpec {
  id: ProficiencyBranch;
  name: string;
  subtitle: string;
  level3Skill: SkillDefinition;
  level4PassiveId: Level4PassiveId;
  level4PassiveName: string;
  level4PassiveDesc: string;
  level5Skill: SkillDefinition;
}

export interface ProficiencyCategoryDefinition {
  id: ProficiencyCategoryId;
  name: string;
  shortName: string;
  keyStats: string;
  wieldingSummary: string;
  tacticalFocus: string;
  colorHex: string;
  level1Skills: SkillDefinition[];
  level2Skill: SkillDefinition;
  branchA: ProficiencyBranchSpec;
  branchB: ProficiencyBranchSpec;
}

export const APTITUDE_DEFINITIONS: Record<AptitudeId, AptitudeDefinition> = {
  vanguard: {
    id: 'vanguard',
    name: 'Vanguarda',
    subtitle: 'Baluarte de Aço',
    roleBadge: 'Linha de Frente / Tanque',
    colorHex: '#d97706',
    accentHex: '#f59e0b',
    favoredCategories: ['medium_blades', 'heavy_blades', 'polearms_blunt', 'shield_protection'],
    xpMultiplier: 1.3,
    defaultElement: 'Neutro',
    description: '+30% XP em Espadas, Montantes, Contusão e Escudos. Pode equipar qualquer arma ou magia.',
  },
  scout: {
    id: 'scout',
    name: 'Batedor',
    subtitle: 'Sombra & Precisão',
    roleBadge: 'Atirador / Assassino',
    colorHex: '#10b981',
    accentHex: '#a3e635',
    favoredCategories: ['light_blades', 'ranged_weapons'],
    xpMultiplier: 1.3,
    defaultElement: 'Neutro',
    description: '+30% XP em Adagas e Disparáveis à Distância. Alta mobilidade e flanqueamento.',
  },
  sorcerer: {
    id: 'sorcerer',
    name: 'Feiticeiro',
    subtitle: 'Conjurador Elemental',
    roleBadge: 'Arcanismo (4 Elementos)',
    colorHex: '#ea580c',
    accentHex: '#38bdf8',
    favoredCategories: ['elemental_arcana'],
    xpMultiplier: 1.3,
    defaultElement: 'Neutro',
    description: '+30% XP em Arcanismo Elemental (Fogo, Vento, Água, Terra) com Cajados e Varinhas.',
  },
  priest: {
    id: 'priest',
    name: 'Sacerdote',
    subtitle: 'Canalizador Esotérico',
    roleBadge: 'Sagrado & Profano',
    colorHex: '#a855f7',
    accentHex: '#fde047',
    favoredCategories: ['esoteric_channeling'],
    xpMultiplier: 1.3,
    defaultElement: 'Neutro',
    description: '+30% XP em Esoterismo & Canalização (Cura Sagrada e Dreno Sombrio) com Relíquias 1H.',
  },
  balanced: {
    id: 'balanced',
    name: 'Versátil',
    subtitle: 'Mercenário Errante',
    roleBadge: 'Adaptável / Híbrido',
    colorHex: '#64748b',
    accentHex: '#cbd5e1',
    favoredCategories: [
      'light_blades',
      'medium_blades',
      'heavy_blades',
      'polearms_blunt',
      'ranged_weapons',
      'elemental_arcana',
      'esoteric_channeling',
      'shield_protection',
    ],
    xpMultiplier: 1.15,
    defaultElement: 'Neutro',
    description: '+15% XP em todas as 8 proficiências. Ideal para pivotar armas raras durante a Run.',
  },
};

export const APTITUDE_ORDER: AptitudeId[] = ['vanguard', 'scout', 'sorcerer', 'priest', 'balanced'];

export const PROFICIENCY_CATEGORIES: Record<ProficiencyCategoryId, ProficiencyCategoryDefinition> = {
  light_blades: {
    id: 'light_blades',
    name: 'Lâminas Leves & Adagas',
    shortName: 'Adagas',
    keyStats: 'AGI / DEX',
    wieldingSummary: '1M (1H)',
    tacticalFocus: 'Flanqueio, Debuffs, Veneno e Parry',
    colorHex: '#10b981',
    level1Skills: [
      {
        id: 'lb_quick_thrust',
        name: 'Estocada Rápida',
        paCost: 1,
        pmCost: 0,
        targetType: 'enemy_or_barrel',
        damageKind: 'physical',
        element: 'Neutro',
        proficiencyCategory: 'light_blades',
        powerStatOverride: 'AGI',
        powerStatMultiplier: 3.0,
        range: 1,
        cooldown: 0,
        skillPrecisionBonus: 2,
        description: '1 PA: Ataque melee ágil (3,0×AGI + Arma) com +2 na DC de ataque.',
        synergyHint: 'Ótima precisão para buscar flanqueio com aliados.',
      },
    ],
    level2Skill: {
      id: 'lb_flank_cut',
      name: 'Corte Flanqueador',
      paCost: 1,
      pmCost: 2,
      targetType: 'enemy_or_barrel',
      damageKind: 'physical',
      element: 'Neutro',
      proficiencyCategory: 'light_blades',
      powerStatOverride: 'AGI',
      powerStatMultiplier: 3.0,
      skillPowerBonus: 4,
      ignoreRdPct: 0.5,
      range: 1,
      cooldown: 1,
      description: '1 PA · 2 PM: +4 Dano. Se atacar um alvo flanqueado, ignora +50% da RD do alvo.',
      synergyHint: 'Perfura tanques pesados quando posicionado em flanqueio com um aliado.',
    },
    branchA: {
      id: 'A',
      name: 'Ladrão de Sombras',
      subtitle: 'Venenos & Furtividade',
      level3Skill: {
        id: 'lb_venom_blade',
        name: 'Lâmina Peçonhenta',
        paCost: 1,
        pmCost: 3,
        targetType: 'enemy_or_barrel',
        damageKind: 'physical',
        element: 'Terra',
        proficiencyCategory: 'light_blades',
        powerStatOverride: 'AGI',
        powerStatMultiplier: 3.0,
        skillPowerBonus: 4,
        range: 1,
        cooldown: 1,
        appliesStatus: 'poisoned',
        statusTurns: 3,
        statusDamage: 8,
        description: '1 PA · 3 PM: Causa dano de Terra (+4) e aplica Envenenado (8 dano/t por 3 rodadas).',
        synergyHint: 'Reduz a Esquiva do alvo em -3 e pressiona PV continuamente.',
      },
      level4PassiveId: 'passos_silenciosos',
      level4PassiveName: 'Passos Silenciosos',
      level4PassiveDesc: '+1 casela de deslocamento por PA e impõe -2 ESQ extra em alvos flanqueados.',
      level5Skill: {
        id: 'lb_assassinate',
        name: 'Assassinar',
        paCost: 2,
        pmCost: 6,
        targetType: 'enemy_or_barrel',
        damageKind: 'physical',
        element: 'Sombrio',
        proficiencyCategory: 'light_blades',
        powerStatOverride: 'AGI',
        powerStatMultiplier: 3.0,
        flankOrStatusDoubleDamage: true,
        killRestorePa: 2,
        range: 1,
        cooldown: 2,
        skillPrecisionBonus: 2,
        description: '2 PA · 6 PM: +100% de dano bruto contra alvos flanqueados ou debilitados. Se abater o alvo, restaura 2 PA!',
        synergyHint: 'Aplique veneno/status ou flanqueie o alvo para dobrar o dano e encadear outra ação.',
      },
    },
    branchB: {
      id: 'B',
      name: 'Esgrimista de Precisão',
      subtitle: 'Sangramento & Parry',
      level3Skill: {
        id: 'lb_parry_riposte',
        name: 'Aparar & Ripostar',
        paCost: 1,
        pmCost: 3,
        targetType: 'self',
        proficiencyCategory: 'light_blades',
        range: 0,
        cooldown: 1,
        selfFleeBonus: 3,
        riposteStance: true,
        appliesStatus: 'dodge',
        statusTurns: 1,
        description: '1 PA · 3 PM: +3 FLEE. Se esquivar de um ataque melee, contra-ataca automaticamente (100% dano)!',
        synergyHint: 'Excelente contra guerreiros e monstros corpo a corpo.',
      },
      level4PassiveId: 'ponto_cego',
      level4PassiveName: 'Ponto Cego',
      level4PassiveDesc: '+15% de chance de Acerto Crítico contra alvos flanqueados ou Caídos.',
      level5Skill: {
        id: 'lb_blade_dance',
        name: 'Dança das Lâminas',
        paCost: 2,
        pmCost: 5,
        targetType: 'enemy_or_barrel',
        damageKind: 'physical',
        element: 'Neutro',
        proficiencyCategory: 'light_blades',
        powerStatOverride: 'DEX',
        powerStatMultiplier: 2.4,
        multiHitCount: 3,
        range: 1,
        cooldown: 2,
        appliesStatus: 'bleeding',
        statusTurns: 2,
        statusDamage: 6,
        description: '2 PA · 5 PM: 3 golpes rápidos consecutivos que aplicam Sangramento (6 dano/t).',
        synergyHint: 'Multiplica efeitos de Anéis, Críticos e Ponto Cego em alvos cercados.',
      },
    },
  },

  medium_blades: {
    id: 'medium_blades',
    name: 'Lâminas Médias / Espadas',
    shortName: 'Espadas',
    keyStats: 'FOR / DEX',
    wieldingSummary: '1M / Bastarda',
    tacticalFocus: 'Versatilidade, Desarme e Controle de DC',
    colorHex: '#3b82f6',
    level1Skills: [
      {
        id: 'mb_sword_strike',
        name: 'Golpe de Espada',
        paCost: 1,
        pmCost: 0,
        targetType: 'enemy_or_barrel',
        damageKind: 'physical',
        element: 'Neutro',
        proficiencyCategory: 'medium_blades',
        powerStatOverride: 'FOR',
        powerStatMultiplier: 3.0,
        range: 1,
        cooldown: 0,
        description: '1 PA: Ataque físico melee padrão em 1 casela [(FOR×3,0) + Espada].',
        synergyHint: 'Consome apenas 1 PA; permite mover e golpear ou usar mão secundária.',
      },
    ],
    level2Skill: {
      id: 'mb_guardian_stance',
      name: 'Postura Guardiã',
      paCost: 1,
      pmCost: 1,
      targetType: 'self',
      proficiencyCategory: 'medium_blades',
      range: 0,
      cooldown: 1,
      selfFleeBonus: 2,
      selfRdBonus: 4,
      description: '1 PA · 1 PM: Guarda alta concedendo +2 FLEE e +4 RD Física até o próximo turno.',
      synergyHint: 'Combina defesa sólida com baixo custo de PM.',
    },
    branchA: {
      id: 'A',
      name: 'Duelista Versátil',
      subtitle: 'Mão Livre ou Escudo',
      level3Skill: {
        id: 'mb_disarm_thrust',
        name: 'Estocada Desarmante',
        paCost: 1,
        pmCost: 3,
        targetType: 'enemy_or_barrel',
        damageKind: 'physical',
        element: 'Neutro',
        proficiencyCategory: 'medium_blades',
        powerStatOverride: 'DEX',
        powerStatMultiplier: 3.0,
        disarmDcPenalty: 3,
        range: 1,
        cooldown: 1,
        description: '1 PA · 3 PM: Causa dano físico e reduz a DC de ataque do alvo em -3 por 2 turnos.',
        synergyHint: 'Neutraliza chefes e monstros de alta precisão.',
      },
      level4PassiveId: 'equilibrio_perfeito',
      level4PassiveName: 'Equilíbrio Perfeito',
      level4PassiveDesc: '+4 RD Física se portar Escudo, ou +2 na Esquiva (FLEE) se a mão secundária estiver livre.',
      level5Skill: {
        id: 'mb_tactical_cut',
        name: 'Corte Tático',
        paCost: 2,
        pmCost: 5,
        targetType: 'enemy_or_barrel',
        damageKind: 'physical',
        element: 'Neutro',
        proficiencyCategory: 'medium_blades',
        powerStatOverride: 'FOR',
        powerStatMultiplier: 3.6,
        skillPowerBonus: 10,
        pushDistance: 1,
        pushAndFollow: true,
        range: 1,
        cooldown: 2,
        description: '2 PA · 5 PM: Golpe pesado (+10 Dano) que empurra 1 casela e avança ocupando o espaço.',
        synergyHint: 'Quebra formações e colide inimigos contra muros (+8 dano).',
      },
    },
    branchB: {
      id: 'B',
      name: 'Mestre de Lâmina',
      subtitle: 'Precisão & Perfuração',
      level3Skill: {
        id: 'mb_piercing_blow',
        name: 'Golpe Perfurante',
        paCost: 1,
        pmCost: 3,
        targetType: 'enemy_or_barrel',
        damageKind: 'physical',
        element: 'Neutro',
        proficiencyCategory: 'medium_blades',
        powerStatOverride: 'DEX',
        powerStatMultiplier: 3.2,
        skillPowerBonus: 4,
        rdSubtraction: 8,
        range: 1,
        cooldown: 1,
        description: '1 PA · 3 PM: Focado nas juntas da armadura, subtrai 8 da RD do alvo neste golpe.',
        synergyHint: 'Ideal contra Golems, Orcs Guardiões e placas pesadas.',
      },
      level4PassiveId: 'foco_afiado',
      level4PassiveName: 'Foco Afiado',
      level4PassiveDesc: 'Adiciona +4 de dano fixo a todos os ataques realizados com espadas.',
      level5Skill: {
        id: 'mb_decisive_cut',
        name: 'Corte Decisivo',
        paCost: 2,
        pmCost: 6,
        targetType: 'enemy_or_barrel',
        damageKind: 'physical',
        element: 'Neutro',
        proficiencyCategory: 'medium_blades',
        powerStatOverride: 'FOR',
        powerStatMultiplier: 3.5,
        skillPrecisionBonus: 4,
        doubleBelowHalfHp: true,
        range: 1,
        cooldown: 2,
        description: '2 PA · 6 PM: +4 DC. Causa dano dobrado em alvos abaixo de 50% de PV.',
        synergyHint: 'Finalizador cirúrgico de alvos feridos.',
      },
    },
  },

  heavy_blades: {
    id: 'heavy_blades',
    name: 'Lâminas Pesadas & Montantes',
    shortName: 'Montantes',
    keyStats: 'FOR',
    wieldingSummary: '2M (2H · -1 ESQ)',
    tacticalFocus: 'Cleave em área, Fúria e Quebra de RD',
    colorHex: '#dc2626',
    level1Skills: [
      {
        id: 'hb_heavy_strike',
        name: 'Golpe Pesado',
        paCost: 1,
        pmCost: 0,
        targetType: 'enemy_or_barrel',
        damageKind: 'physical',
        element: 'Neutro',
        proficiencyCategory: 'heavy_blades',
        powerStatOverride: 'FOR',
        powerStatMultiplier: 3.0,
        range: 1,
        cooldown: 0,
        description: '1 PA: Golpe brutal de 2 mãos baseado em 3,0×FOR + Montante.',
        synergyHint: 'Alto dano bruto por apenas 1 PA.',
      },
    ],
    level2Skill: {
      id: 'hb_wide_sweep',
      name: 'Varredura Ampla',
      paCost: 1,
      pmCost: 2,
      targetType: 'cleave_2',
      damageKind: 'physical',
      element: 'Neutro',
      proficiencyCategory: 'heavy_blades',
      powerStatOverride: 'FOR',
      powerStatMultiplier: 3.0,
      range: 1,
      cooldown: 1,
      description: '1 PA · 2 PM: Atinge o alvo e até 1 inimigo adjacente simultaneamente (2 caselas).',
      synergyHint: 'Excelente quando dois inimigos avançam juntos.',
    },
    branchA: {
      id: 'A',
      name: 'Berserker Colossal',
      subtitle: 'Fúria & Sacrifício',
      level3Skill: {
        id: 'hb_uncontrolled_fury',
        name: 'Fúria Descontrolada',
        paCost: 1,
        pmCost: 2,
        targetType: 'self',
        proficiencyCategory: 'heavy_blades',
        range: 0,
        cooldown: 1,
        sacrificeHpCost: 12,
        nextAttackBonusDamage: 12,
        description: '1 PA · 2 PM: Sacrifica 12 PV para adicionar +12 de dano ao próximo ataque neste turno.',
        synergyHint: 'Dispara junto com Sangue Fervente e Golpe Pesado ou Impacto Sísmico.',
      },
      level4PassiveId: 'sangue_fervente',
      level4PassiveName: 'Sangue Fervente',
      level4PassiveDesc: '+2 de Dano Físico para cada 20% de PV perdidos pelo combatente.',
      level5Skill: {
        id: 'hb_seismic_impact',
        name: 'Impacto Sísmico',
        paCost: 2,
        pmCost: 6,
        targetType: 'area_2x2',
        damageKind: 'physical',
        element: 'Terra',
        proficiencyCategory: 'heavy_blades',
        powerStatOverride: 'FOR',
        powerStatMultiplier: 3.5,
        skillPowerBonus: 8,
        appliesStatus: 'prone',
        range: 1,
        cooldown: 2,
        description: '2 PA · 6 PM: Golpeia o solo em área 2×2 (Terra +8) aplicando Caído em todos os atingidos.',
        synergyHint: 'Alvos Caídos recebem -5 FLEE e -4 RD contra melee.',
      },
    },
    branchB: {
      id: 'B',
      name: 'Executor Implacável',
      subtitle: 'Quebra de Armadura',
      level3Skill: {
        id: 'hb_armor_rend',
        name: 'Partir Armadura',
        paCost: 1,
        pmCost: 4,
        targetType: 'enemy_or_barrel',
        damageKind: 'physical',
        element: 'Neutro',
        proficiencyCategory: 'heavy_blades',
        powerStatOverride: 'FOR',
        powerStatMultiplier: 3.0,
        shredPhysicalRd: 6,
        range: 1,
        cooldown: 1,
        description: '1 PA · 4 PM: Causa dano e reduz permanentemente a RD Física do alvo em -6 no combate.',
        synergyHint: 'Derrete a blindagem de chefes e tanques.',
      },
      level4PassiveId: 'forca_inexoravel',
      level4PassiveName: 'Força Inexorável',
      level4PassiveDesc: 'Ataques com armas de 2 mãos ignoram 50% dos bônus de cobertura do alvo.',
      level5Skill: {
        id: 'hb_execute',
        name: 'Execução',
        paCost: 2,
        pmCost: 6,
        targetType: 'enemy_or_barrel',
        damageKind: 'physical',
        element: 'Neutro',
        proficiencyCategory: 'heavy_blades',
        powerStatOverride: 'FOR',
        powerStatMultiplier: 6.0,
        skillPrecisionBonus: 2,
        range: 1,
        cooldown: 2,
        description: '2 PA · 6 PM: Golpe devastador que dobra o escalonamento de Força (6,0×FOR + Montante).',
        synergyHint: 'Maior dano bruto único do jogo para abater alvos prioritários.',
      },
    },
  },

  polearms_blunt: {
    id: 'polearms_blunt',
    name: 'Hastes & Contusão',
    shortName: 'Contusão',
    keyStats: 'FOR / VIG',
    wieldingSummary: '1M / 2M',
    tacticalFocus: 'Stun, Empurrão e Anulação de Escudos',
    colorHex: '#f59e0b',
    level1Skills: [
      {
        id: 'pb_blunt_smash',
        name: 'Pancada Contundente',
        paCost: 1,
        pmCost: 0,
        targetType: 'enemy_or_barrel',
        damageKind: 'physical',
        element: 'Terra',
        proficiencyCategory: 'polearms_blunt',
        powerStatOverride: 'FOR',
        powerStatMultiplier: 3.0,
        range: 1,
        cooldown: 0,
        description: '1 PA: Ataque contundente focado em impacto [(FOR×3,0) + Arma].',
        synergyHint: 'Forte contra Vento (150% se Terra) ou para quebrar formação.',
      },
    ],
    level2Skill: {
      id: 'pb_impact_push',
      name: 'Empurrão de Impacto',
      paCost: 1,
      pmCost: 2,
      targetType: 'enemy_or_barrel',
      damageKind: 'physical',
      element: 'Terra',
      proficiencyCategory: 'polearms_blunt',
      powerStatOverride: 'FOR',
      powerStatMultiplier: 2.4,
      pushDistance: 2,
      range: 1,
      cooldown: 1,
      description: '1 PA · 2 PM: Causa dano físico e empurra o alvo 2 caselas para trás no grid.',
      synergyHint: 'Arremessa inimigos contra muros (+8 dano) ou barris explosivos.',
    },
    branchA: {
      id: 'A',
      name: 'Concussor de Batalha',
      subtitle: 'Atordoamento & Controle',
      level3Skill: {
        id: 'pb_head_strike',
        name: 'Golpe na Cabeça',
        paCost: 1,
        pmCost: 4,
        targetType: 'enemy_or_barrel',
        damageKind: 'physical',
        element: 'Neutro',
        proficiencyCategory: 'polearms_blunt',
        powerStatOverride: 'FOR',
        powerStatMultiplier: 2.8,
        vigSaveOrStun: true,
        range: 1,
        cooldown: 2,
        description: '1 PA · 4 PM: Defensor realiza teste de VIG (1d20+VIG vs 13) ou fica Atordoado (1t).',
        synergyHint: 'Atordoados perdem o turno seguinte e sofrem metade da RD.',
      },
      level4PassiveId: 'impacto_pesado',
      level4PassiveName: 'Impacto Pesado',
      level4PassiveDesc: '+1 casela na distância de repulsão provocada por qualquer habilidade de empurrão.',
      level5Skill: {
        id: 'pb_shockwave',
        name: 'Onda de Choque Terrestre',
        paCost: 2,
        pmCost: 6,
        targetType: 'line',
        damageKind: 'physical',
        element: 'Terra',
        proficiencyCategory: 'polearms_blunt',
        powerStatOverride: 'FOR',
        powerStatMultiplier: 3.2,
        skillPowerBonus: 8,
        lineLength: 4,
        pushDistance: 1,
        appliesStatus: 'slowed',
        statusTurns: 1,
        range: 4,
        cooldown: 2,
        description: '2 PA · 6 PM: Onda em linha reta de 4 caselas (Terra +8), empurra e aplica Lento.',
        synergyHint: 'Atravessa vários inimigos alinhados em corredores.',
      },
    },
    branchB: {
      id: 'B',
      name: 'Destruidor de Defesas',
      subtitle: 'Fragilização',
      level3Skill: {
        id: 'pb_shield_breaker',
        name: 'Quebra-Escudo',
        paCost: 1,
        pmCost: 3,
        targetType: 'enemy_or_barrel',
        damageKind: 'physical',
        element: 'Neutro',
        proficiencyCategory: 'polearms_blunt',
        powerStatOverride: 'FOR',
        powerStatMultiplier: 3.0,
        stripShieldsAndStances: true,
        range: 1,
        cooldown: 1,
        description: '1 PA · 3 PM: Cancela todos os bônus de escudo e posturas defensivas do alvo por 1 turno.',
        synergyHint: 'Anula Baluarte, Postura Guardiã, Bloqueio e Escudos equipados.',
      },
      level4PassiveId: 'massa_esmagadora',
      level4PassiveName: 'Massa Esmagadora',
      level4PassiveDesc: '+6 de dano adicional contra inimigos portando armaduras pesadas ou escudos.',
      level5Skill: {
        id: 'pb_crush_resistance',
        name: 'Esmagar a Resistência',
        paCost: 2,
        pmCost: 5,
        targetType: 'enemy_or_barrel',
        damageKind: 'physical',
        element: 'Terra',
        proficiencyCategory: 'polearms_blunt',
        powerStatOverride: 'FOR',
        powerStatMultiplier: 4.0,
        skillPowerBonus: 8,
        ignoresPhysicalRd: true,
        range: 1,
        cooldown: 2,
        description: '2 PA · 5 PM: Golpe esmagador (4,0×FOR + 8) que zera completamente a RD do alvo.',
        synergyHint: 'Devastador contra Golems e tanques blindados.',
      },
    },
  },

  ranged_weapons: {
    id: 'ranged_weapons',
    name: 'Disparáveis à Distância',
    shortName: 'Disparáveis',
    keyStats: 'DEX / AGI',
    wieldingSummary: 'Arco 2M · Besta/Pistola 1M',
    tacticalFocus: 'Alcance Extremo, Parabólico e Queima-Roupa',
    colorHex: '#0ea5e9',
    level1Skills: [
      {
        id: 'rw_ranged_shot',
        name: 'Disparo Preciso',
        paCost: 1,
        pmCost: 0,
        targetType: 'enemy_or_barrel',
        damageKind: 'physical',
        element: 'Neutro',
        proficiencyCategory: 'ranged_weapons',
        powerStatOverride: 'DEX',
        powerStatMultiplier: 3.0,
        useWeaponRange: true,
        range: 6,
        cooldown: 0,
        description: '1 PA: Disparo padrão no alcance da arma (13 + DEX na DC).',
        synergyHint: 'Alcance 6 com Arco/Besta Pesada, 4 com Pistola 1H.',
      },
    ],
    level2Skill: {
      id: 'rw_quick_shot',
      name: 'Tiro Rápido',
      paCost: 1,
      pmCost: 2,
      targetType: 'enemy_or_barrel',
      damageKind: 'physical',
      element: 'Vento',
      proficiencyCategory: 'ranged_weapons',
      powerStatOverride: 'DEX',
      powerStatMultiplier: 2.7,
      skillPrecisionBonus: 2,
      grantsMoveTiles: 2,
      useWeaponRange: true,
      range: 4,
      cooldown: 1,
      description: '1 PA · 2 PM: Disparo de alcance reduzido (-2 caselas, +2 DC) que concede +2 passos livres.',
      synergyHint: 'Excelente para atirar e reposicionar em cobertura.',
    },
    branchA: {
      id: 'A',
      name: 'Francotirador',
      subtitle: 'Alcance Extremo',
      level3Skill: {
        id: 'rw_parabolic_shot',
        name: 'Disparo Parabólico',
        paCost: 1,
        pmCost: 3,
        targetType: 'enemy_or_barrel',
        damageKind: 'physical',
        element: 'Neutro',
        proficiencyCategory: 'ranged_weapons',
        powerStatOverride: 'DEX',
        powerStatMultiplier: 3.0,
        skillPowerBonus: 4,
        parabolicIgnoreObstacles: true,
        ignoresHalfCover: true,
        useWeaponRange: true,
        range: 6,
        cooldown: 1,
        description: '1 PA · 3 PM: Arco elevado que ignora obstáculos, muros e unidades no caminho.',
        synergyHint: 'Atinge alvos protegidos atrás de muros ou linha de frente.',
      },
      level4PassiveId: 'olho_de_aguia',
      level4PassiveName: 'Olho de Águia',
      level4PassiveDesc: '+2 caselas de alcance máximo e +2 na DC contra alvos a mais de 6 caselas.',
      level5Skill: {
        id: 'rw_elite_pierce',
        name: 'Tiro Perfurante de Elite',
        paCost: 2,
        pmCost: 6,
        targetType: 'line',
        damageKind: 'physical',
        element: 'Vento',
        proficiencyCategory: 'ranged_weapons',
        powerStatOverride: 'DEX',
        powerStatMultiplier: 3.7,
        skillPowerBonus: 10,
        skillPrecisionBonus: 2,
        ignoresHalfCover: true,
        pierceMaxTargets: 3,
        lineLength: 7,
        useWeaponRange: true,
        range: 7,
        cooldown: 2,
        description: '2 PA · 6 PM: Disparo de Vento (+10 Dano, +2 DC) que atravessa até 3 alvos em linha reta.',
        synergyHint: 'Alinhe inimigos para multiplicar o impacto.',
      },
    },
    branchB: {
      id: 'B',
      name: 'Duelista de Perto',
      subtitle: 'Pistolas 1H & Mobilidade',
      level3Skill: {
        id: 'rw_point_blank',
        name: 'Disparo à Queima-Roupa',
        paCost: 1,
        pmCost: 3,
        targetType: 'enemy_or_barrel',
        damageKind: 'physical',
        element: 'Neutro',
        proficiencyCategory: 'ranged_weapons',
        powerStatOverride: 'DEX',
        powerStatMultiplier: 3.2,
        skillPowerBonus: 6,
        noMeleeRangedPenalty: true,
        useWeaponRange: true,
        range: 4,
        cooldown: 1,
        description: '1 PA · 3 PM: +6 Dano. Pode disparar colado sem dar +4 de Esquiva ao alvo.',
        synergyHint: 'Resolve o ponto fraco de atiradores quando flanqueados.',
      },
      level4PassiveId: 'recuo_agil',
      level4PassiveName: 'Recuo Ágil',
      level4PassiveDesc: '+2 no teste de Esquiva durante a rodada ao disparar a 3 ou menos caselas do alvo.',
      level5Skill: {
        id: 'rw_crossfire',
        name: 'Fogo Cruzado',
        paCost: 2,
        pmCost: 5,
        targetType: 'enemy_or_barrel',
        damageKind: 'physical',
        element: 'Neutro',
        proficiencyCategory: 'ranged_weapons',
        powerStatOverride: 'DEX',
        powerStatMultiplier: 2.5,
        multiHitCount: 2,
        noMeleeRangedPenalty: true,
        useWeaponRange: true,
        range: 5,
        cooldown: 2,
        description: '2 PA · 5 PM: Desfere 2 disparos rápidos em sequência com arma curta 1H ou dupla.',
        synergyHint: 'Forte com duas armas curtas ou Anel da Precisão.',
      },
    },
  },

  elemental_arcana: {
    id: 'elemental_arcana',
    name: 'Arcanismo Elemental',
    shortName: 'Arcanismo',
    keyStats: 'INT / DEX',
    wieldingSummary: 'Cajado 2M · Varinha 1M',
    tacticalFocus: 'AoE Elemental, Combustão e Controle',
    colorHex: '#f97316',
    level1Skills: [
      {
        id: 'ea_arcane_bolt',
        name: 'Dardo Arcano',
        paCost: 1,
        pmCost: 1,
        targetType: 'enemy_or_barrel',
        damageKind: 'magic',
        element: 'Neutro',
        proficiencyCategory: 'elemental_arcana',
        powerStatOverride: 'INT',
        powerStatMultiplier: 4.0,
        skillPowerBonus: 4,
        ignoresHalfCover: true,
        range: 5,
        cooldown: 0,
        description: '1 PA · 1 PM: Disparo mágico neutro [(INT×4)+4+Equip] que ignora RD Física e Meia Cobertura.',
        synergyHint: 'Adapta ao elemento do seu Amuleto se equipado.',
      },
    ],
    level2Skill: {
      id: 'ea_elemental_burst',
      name: 'Explosão Elemental',
      paCost: 1,
      pmCost: 3,
      targetType: 'area_2x2',
      damageKind: 'magic',
      element: 'Vento',
      proficiencyCategory: 'elemental_arcana',
      powerStatOverride: 'INT',
      powerStatMultiplier: 3.5,
      skillPowerBonus: 8,
      ignoresHalfCover: true,
      range: 5,
      cooldown: 1,
      description: '1 PA · 3 PM: Explosão de Vento/Fogo em área 2×2 [(INT×3,5)+8].',
      synergyHint: 'Baixo custo para punir agrupamentos inimigos.',
    },
    branchA: {
      id: 'A',
      name: 'Evocador da Tempestade',
      subtitle: 'Fogo & Vento Explosivos',
      level3Skill: {
        id: 'ea_fireball',
        name: 'Bola de Fogo',
        paCost: 2,
        pmCost: 5,
        targetType: 'area_2x2',
        damageKind: 'magic',
        element: 'Fogo',
        proficiencyCategory: 'elemental_arcana',
        powerStatOverride: 'INT',
        powerStatMultiplier: 4.0,
        skillPowerBonus: 16,
        skillPrecisionBonus: 1,
        ignoresHalfCover: true,
        appliesStatus: 'burning',
        statusTurns: 2,
        statusDamage: 6,
        range: 6,
        cooldown: 2,
        description: '2 PA · 5 PM: Área 2×2 de Fogo (150% vs Terra), aplica Combustão (6/t) e detona barris.',
        synergyHint: 'Destrói formações agrupadas e ativa Ressonância Voltaica.',
      },
      level4PassiveId: 'ressonancia_voltaica',
      level4PassiveName: 'Ressonância Voltaica',
      level4PassiveDesc: 'Magias de Fogo e Vento causam +15% de dano e ignoram 4 de RD Mágica.',
      level5Skill: {
        id: 'ea_incendiary_gale',
        name: 'Vendaval Incendiário',
        paCost: 2,
        pmCost: 8,
        targetType: 'area_3x3',
        damageKind: 'magic',
        element: 'Fogo',
        proficiencyCategory: 'elemental_arcana',
        powerStatOverride: 'INT',
        powerStatMultiplier: 4.4,
        skillPowerBonus: 18,
        skillPrecisionBonus: 2,
        pushDistance: 1,
        leavesFireHazard: true,
        ignoresHalfCover: true,
        range: 6,
        cooldown: 3,
        description: '2 PA · 8 PM: Tempestade 3×3 que empurra alvos, aplica Fogo (150% vs Terra) e incendeia o solo.',
        synergyHint: 'Magia suprema para controle massivo de área.',
      },
    },
    branchB: {
      id: 'B',
      name: 'Manipulador de Marés',
      subtitle: 'Água/Gelo & Terra',
      level3Skill: {
        id: 'ea_paralyzing_frost',
        name: 'Geada Paralisante',
        paCost: 1,
        pmCost: 4,
        targetType: 'enemy_or_barrel',
        damageKind: 'magic',
        element: 'Água',
        proficiencyCategory: 'elemental_arcana',
        powerStatOverride: 'INT',
        powerStatMultiplier: 4.0,
        skillPowerBonus: 8,
        skillPrecisionBonus: 1,
        ignoresHalfCover: true,
        appliesStatus: 'slowed',
        statusTurns: 2,
        range: 6,
        cooldown: 1,
        description: '1 PA · 4 PM: Magia de Água (150% vs Fogo) que aplica Lento (Congela se já Lento!).',
        synergyHint: 'Reduz o deslocamento pela metade e -3 FLEE.',
      },
      level4PassiveId: 'armadura_de_rocha',
      level4PassiveName: 'Armadura de Rocha',
      level4PassiveDesc: 'Concede +4 de RD Física natural enquanto o PM estiver acima de 50%.',
      level5Skill: {
        id: 'ea_earth_prison',
        name: 'Prisão Terrestre',
        paCost: 2,
        pmCost: 7,
        targetType: 'ground_pillars',
        damageKind: 'magic',
        element: 'Terra',
        proficiencyCategory: 'elemental_arcana',
        createsPillarsCount: 3,
        range: 6,
        cooldown: 3,
        description: '2 PA · 7 PM: Ergue até 3 pilares de pedra no grid bloqueando passagem e Linha de Visão por 2 rodadas.',
        synergyHint: 'Isola arqueiros/magos inimigos ou protege um flanco exposto.',
      },
    },
  },

  esoteric_channeling: {
    id: 'esoteric_channeling',
    name: 'Esoterismo & Canalização',
    shortName: 'Esoterismo',
    keyStats: 'INT / VIG',
    wieldingSummary: 'Relíquia / Símbolo 1M',
    tacticalFocus: 'Sagrado (Cura/Buff) & Sombrio (Dreno/Debuff)',
    colorHex: '#a855f7',
    level1Skills: [
      {
        id: 'ec_spark_sacred',
        name: 'Faísca Sagrada',
        paCost: 1,
        pmCost: 1,
        targetType: 'enemy_or_barrel',
        damageKind: 'magic',
        element: 'Sagrado',
        proficiencyCategory: 'esoteric_channeling',
        powerStatOverride: 'INT',
        powerStatMultiplier: 4.0,
        skillPowerBonus: 4,
        ignoresHalfCover: true,
        range: 4,
        cooldown: 0,
        description: '1 PA · 1 PM: Disparo Sagrado (150% contra Sombrio/Esqueletos) em até 4 caselas.',
        synergyHint: 'Especialize-se no Nível 3 entre Teurgo Sagrado ou Taumaturgo Sombrio.',
      },
      {
        id: 'ec_minor_heal',
        name: 'Cura Menor',
        paCost: 1,
        pmCost: 2,
        targetType: 'ally',
        damageKind: 'magic',
        element: 'Sagrado',
        proficiencyCategory: 'esoteric_channeling',
        healBase: 12,
        healIntScale: 2.7,
        range: 4,
        cooldown: 1,
        description: '1 PA · 2 PM: Oração leve que restaura PV de um aliado (12 + INT×2,7).',
        synergyHint: 'Sustento inicial do Sacerdote antes de desbloquear Luz Curativa no Nível 3.',
      },
    ],
    level2Skill: {
      id: 'ec_blessing_protection',
      name: 'Bênção de Proteção',
      paCost: 1,
      pmCost: 2,
      targetType: 'ally',
      proficiencyCategory: 'esoteric_channeling',
      range: 5,
      cooldown: 1,
      appliesStatus: 'blessed',
      statusTurns: 2,
      selfMagicRdBonus: 4,
      description: '1 PA · 2 PM: Concede +4 RD Mágica e +2 Esquiva a um aliado por 2 turnos.',
      synergyHint: 'Protege tanques de Bolas de Fogo e magias inimigas.',
    },
    branchA: {
      id: 'A',
      name: 'Teurgo Sagrado',
      subtitle: 'Cura & Suporte Divino',
      level3Skill: {
        id: 'ec_healing_light',
        name: 'Luz Curativa',
        paCost: 1,
        pmCost: 4,
        targetType: 'ally',
        damageKind: 'magic',
        element: 'Sagrado',
        proficiencyCategory: 'esoteric_channeling',
        healBase: 24,
        healIntScale: 4.5,
        healCanDamageUndeadOrShadow: true,
        range: 4,
        cooldown: 1,
        description: '1 PA · 4 PM: Restaura PV de um aliado (24 + INT×4,5) ou fere alvos Sombrios (150%).',
        synergyHint: 'Ativa Canalização Focada (+8 dano e +2 DC na próxima magia).',
      },
      level4PassiveId: 'aura_de_graca',
      level4PassiveName: 'Aura de Graça',
      level4PassiveDesc: 'Aliados em caselas adjacentes ao Teurgo recebem +2 no teste de Esquiva (FLEE).',
      level5Skill: {
        id: 'ec_divine_sanctuary',
        name: 'Santuário Divino',
        paCost: 2,
        pmCost: 7,
        targetType: 'area_3x3_ally',
        damageKind: 'magic',
        element: 'Sagrado',
        proficiencyCategory: 'esoteric_channeling',
        healBase: 30,
        healIntScale: 4.8,
        cleanseNegativeCount: 1,
        range: 5,
        cooldown: 3,
        description: '2 PA · 7 PM: Cura todos os aliados em área 3×3 (30 + INT×4,8) e remove 1 status negativo.',
        synergyHint: 'Reverte lutas perdidas contra venenos, chamas e lentidão.',
      },
    },
    branchB: {
      id: 'B',
      name: 'Taumaturgo Sombrio',
      subtitle: 'Debuffs & Dreno de Vida',
      level3Skill: {
        id: 'ec_vampiric_touch',
        name: 'Toque Vampírico',
        paCost: 1,
        pmCost: 4,
        targetType: 'enemy_or_barrel',
        damageKind: 'magic',
        element: 'Sombrio',
        proficiencyCategory: 'esoteric_channeling',
        powerStatOverride: 'INT',
        powerStatMultiplier: 4.0,
        skillPowerBonus: 8,
        lifestealPct: 0.5,
        ignoresHalfCover: true,
        range: 4,
        cooldown: 1,
        description: '1 PA · 4 PM: Causa dano Sombrio [(INT×4)+8] e recupera 50% do dano em PV.',
        synergyHint: 'Sustento agressivo para o Taumaturgo na linha média.',
      },
      level4PassiveId: 'afligir_a_mente',
      level4PassiveName: 'Afligir a Mente',
      level4PassiveDesc: 'Inimigos sob qualquer status negativo sofrem -2 adicional em todos os testes de Esquiva.',
      level5Skill: {
        id: 'ec_profane_plague',
        name: 'Praga Profana',
        paCost: 2,
        pmCost: 8,
        targetType: 'area_2x2',
        damageKind: 'magic',
        element: 'Sombrio',
        proficiencyCategory: 'esoteric_channeling',
        powerStatOverride: 'INT',
        powerStatMultiplier: 3.6,
        skillPowerBonus: 10,
        statDebuffAmount: 2,
        statusTurns: 3,
        ignoresHalfCover: true,
        range: 5,
        cooldown: 3,
        description: '2 PA · 8 PM: Nuvem Sombria 2×2 que reduz FOR e DEX dos alvos em -2 por 3 turnos.',
        synergyHint: 'Derruba drasticamente a DC e o dano de todo um grupo inimigo.',
      },
    },
  },

  shield_protection: {
    id: 'shield_protection',
    name: 'Proteção & Escudos',
    shortName: 'Escudos',
    keyStats: 'VIG / FOR',
    wieldingSummary: 'Escudo 1M + Armadura',
    tacticalFocus: 'Provocação, Bloqueio e Retaliação',
    colorHex: '#eab308',
    level1Skills: [
      {
        id: 'sp_shield_block',
        name: 'Bloquear com Escudo',
        paCost: 1,
        pmCost: 0,
        targetType: 'self',
        proficiencyCategory: 'shield_protection',
        range: 0,
        cooldown: 1,
        selfRdBonus: 6,
        appliesStatus: 'bulwark',
        statusTurns: 1,
        description: '1 PA: Postura de bloqueio aumentando a RD em +6 contra o próximo ataque (+4 RD adjacente).',
        synergyHint: 'Ativa Golpe Coordenado (+6 dano) para aliados atacarem inimigos engajados.',
      },
    ],
    level2Skill: {
      id: 'sp_shield_bash',
      name: 'Golpe de Escudo',
      paCost: 1,
      pmCost: 2,
      targetType: 'enemy_or_barrel',
      damageKind: 'physical',
      element: 'Terra',
      proficiencyCategory: 'shield_protection',
      powerStatOverride: 'VIG',
      powerStatMultiplier: 3.0,
      skillPowerBonus: 4,
      pushDistance: 1,
      range: 1,
      cooldown: 1,
      description: '1 PA · 2 PM: Pancada que escala com VIG×3 + RD do Escudo e empurra 1 casela.',
      synergyHint: 'Escudos maiores causam mais dano de impacto!',
    },
    branchA: {
      id: 'A',
      name: 'Baluarte Inabalável',
      subtitle: 'Tanque Puro & Provocação',
      level3Skill: {
        id: 'sp_taunt_cry',
        name: 'Grito de Provocação',
        paCost: 1,
        pmCost: 3,
        targetType: 'self',
        proficiencyCategory: 'shield_protection',
        tauntRadius: 3,
        selfRdBonus: 4,
        range: 0,
        cooldown: 2,
        description: '1 PA · 3 PM: Força inimigos a até 3 caselas a focarem o Baluarte (+4 RD) na próxima rodada.',
        synergyHint: 'Impede assassinos e monstros de avançarem em Feiticeiros/Sacerdotes.',
      },
      level4PassiveId: 'muralha_humana',
      level4PassiveName: 'Muralha Humana',
      level4PassiveDesc: 'Aliados em caselas adjacentes recebem +50% de cobertura contra ataques à distância (+2 FLEE).',
      level5Skill: {
        id: 'sp_impregnable_fortress',
        name: 'Fortaleza Inexpugnável',
        paCost: 2,
        pmCost: 6,
        targetType: 'self',
        proficiencyCategory: 'shield_protection',
        selfRdBonus: 16,
        knockbackStunImmune: true,
        range: 0,
        cooldown: 3,
        description: '2 PA · 6 PM: +16 de RD Física e imunidade a empurrões e atordoamentos por 1 rodada.',
        synergyHint: 'Absorve ondas inteiras de ataque sem recuar.',
      },
    },
    branchB: {
      id: 'B',
      name: 'Vanguarda Ofensiva',
      subtitle: 'Contra-Ataque com Escudo',
      level3Skill: {
        id: 'sp_buckler_charge',
        name: 'Investida com Broquel',
        paCost: 1,
        pmCost: 3,
        targetType: 'enemy_or_barrel',
        damageKind: 'physical',
        element: 'Terra',
        proficiencyCategory: 'shield_protection',
        powerStatOverride: 'VIG',
        powerStatMultiplier: 3.0,
        chargeAndPush: true,
        pushDistance: 1,
        range: 3,
        cooldown: 1,
        description: '1 PA · 3 PM: Avança até 2 caselas em direção ao alvo e golpeia com o escudo empurrando 1 casela.',
        synergyHint: 'Fecha distância e abre espaço na linha de frente.',
      },
      level4PassiveId: 'retaliacao_blindada',
      level4PassiveName: 'Retaliação Blindada',
      level4PassiveDesc: 'Ao esquivar ou bloquear um ataque melee, causa 4 de dano físico automático ao atacante.',
      level5Skill: {
        id: 'sp_vanguard_crush',
        name: 'Esmagamento de Vanguarda',
        paCost: 2,
        pmCost: 5,
        targetType: 'enemy_or_barrel',
        damageKind: 'physical',
        element: 'Terra',
        proficiencyCategory: 'shield_protection',
        powerStatOverride: 'VIG',
        powerStatMultiplier: 4.0,
        skillPowerBonus: 10,
        slamWallBonusStun: true,
        range: 1,
        cooldown: 2,
        description: '2 PA · 5 PM: Golpe pesado de escudo; aplica Atordoado se o alvo estiver colado em parede ou pilar.',
        synergyHint: 'Comba perfeitamente com Prisão Terrestre ou cantos da arena.',
      },
    },
  },
};

export const PROFICIENCY_ORDER: ProficiencyCategoryId[] = [
  'light_blades',
  'medium_blades',
  'heavy_blades',
  'polearms_blunt',
  'ranged_weapons',
  'elemental_arcana',
  'esoteric_channeling',
  'shield_protection',
];

export const SPRINT_SKILL: SkillDefinition = {
  id: 'sprint',
  name: 'Correr',
  paCost: 1,
  pmCost: 0,
  targetType: 'self',
  range: 0,
  cooldown: 0,
  grantsFullMove: true,
  description:
    '1 PA: Concede uma nova ação completa de movimento neste turno (uso após gastar a caminhada livre).',
  synergyHint:
    'Exclusivo para Vanguarda, Batedores, Lobos e unidades ágeis para avançar ou reposicionar.',
};

export const EC_PROFANE_SPARK_SKILL: SkillDefinition = {
  id: 'ec_spark_profane',
  name: 'Faísca Sombria',
  paCost: 1,
  pmCost: 1,
  targetType: 'enemy_or_barrel',
  damageKind: 'magic',
  element: 'Sombrio',
  proficiencyCategory: 'esoteric_channeling',
  powerStatOverride: 'INT',
  powerStatMultiplier: 4.0,
  skillPowerBonus: 4,
  ignoresHalfCover: true,
  range: 4,
  cooldown: 0,
  description: '1 PA · 1 PM: Disparo Sombrio (150% contra Sagrado) em até 4 caselas.',
  synergyHint: 'Especialidade ofensiva do Ramo B (Taumaturgo Sombrio).',
};

export const DODGE_SKILL: SkillDefinition = {
  id: 'dodge',
  name: 'Esquivar',
  paCost: 1,
  pmCost: 0,
  targetType: 'self',
  range: 0,
  cooldown: 2,
  selfFleeBonus: 4,
  appliesStatus: 'dodge',
  statusTurns: 1,
  description: '1 PA · Recarga 2t: Foca na defesa até seu próximo turno (+4 no teste de Esquiva FLEE).',
  synergyHint: 'Usável a cada 2 turnos. Excelente após se posicionar em cobertura ou elevação.',
};

export function getLevelFromXp(xp: number): 1 | 2 | 3 | 4 | 5 {
  if (xp >= PROFICIENCY_XP_THRESHOLDS[5]) return 5;
  if (xp >= PROFICIENCY_XP_THRESHOLDS[4]) return 4;
  if (xp >= PROFICIENCY_XP_THRESHOLDS[3]) return 3;
  if (xp >= PROFICIENCY_XP_THRESHOLDS[2]) return 2;
  return 1;
}

export function getXpForNextLevel(level: 1 | 2 | 3 | 4 | 5): number | null {
  if (level >= 5) return null;
  return PROFICIENCY_XP_THRESHOLDS[(level + 1) as 2 | 3 | 4 | 5];
}

export function createStarterProficiencies(
  activeCategories: ProficiencyCategoryId[],
  presetLevel: 1 | 2 | 3 | 4 | 5 = 1,
  defaultBranch: ProficiencyBranch = 'A',
): ProficiencyMap {
  const map: ProficiencyMap = {};
  for (const cat of activeCategories) {
    map[cat] = {
      level: presetLevel,
      xp: PROFICIENCY_XP_THRESHOLDS[presetLevel],
      branch: presetLevel >= 3 ? defaultBranch : undefined,
    };
  }
  return map;
}

export function getProficiencyProgress(
  map: ProficiencyMap | undefined,
  category: ProficiencyCategoryId,
): ProficiencyProgress {
  const existing = map?.[category];
  if (existing) return existing;
  return { level: 1, xp: 1 };
}

export function addCombatXpToProficiency(
  progress: ProficiencyProgress | undefined,
  category: ProficiencyCategoryId,
  aptitudeId: AptitudeId,
  xpBonusMultOverride?: number,
): { next: ProficiencyProgress; xpAdded: number; leveledUp: boolean } {
  const cur: ProficiencyProgress = progress ? { ...progress } : { level: 1, xp: 1 };
  const apt = APTITUDE_DEFINITIONS[aptitudeId];
  const effectiveMult = xpBonusMultOverride ?? apt.xpMultiplier;
  const bonus = apt.favoredCategories.includes(category) ? effectiveMult : 1.0;
  const xpAdded = Number(bonus.toFixed(2));
  const nextXp = Number((cur.xp + xpAdded).toFixed(2));
  const nextLevel = Math.max(cur.level, getLevelFromXp(nextXp)) as 1 | 2 | 3 | 4 | 5;
  const leveledUp = nextLevel > cur.level;
  return {
    next: {
      level: nextLevel,
      xp: nextXp,
      branch: cur.branch ?? (nextLevel >= 3 ? undefined : undefined),
    },
    xpAdded,
    leveledUp,
  };
}

export function applyTrainingTomeToProficiency(
  progress: ProficiencyProgress | undefined,
): { next: ProficiencyProgress; applied: boolean } {
  const cur: ProficiencyProgress = progress ? { ...progress } : { level: 1, xp: 1 };
  if (cur.level >= 5) {
    return { next: cur, applied: false };
  }
  const nextLevel = (cur.level + 1) as 1 | 2 | 3 | 4 | 5;
  const minXp = PROFICIENCY_XP_THRESHOLDS[nextLevel];
  return {
    next: {
      level: nextLevel,
      xp: Math.max(cur.xp, minXp),
      branch: cur.branch,
    },
    applied: true,
  };
}

export function getSkillsForCategory(
  category: ProficiencyCategoryId,
  progress: ProficiencyProgress,
): SkillDefinition[] {
  const def = PROFICIENCY_CATEGORIES[category];
  const list: SkillDefinition[] = [];

  if (category === 'esoteric_channeling') {
    if (progress.level >= 3 && progress.branch === 'B') {
      list.push(EC_PROFANE_SPARK_SKILL);
      list.push(def.level1Skills[1]); // Cura Menor
    } else {
      // Levels 1-2 & Branch A: Faísca Sagrada + Cura Menor
      list.push(...def.level1Skills);
    }
  } else {
    list.push(...def.level1Skills);
  }

  if (progress.level >= 2) {
    list.push(def.level2Skill);
  }

  if (progress.level >= 3) {
    const branchSpec = progress.branch === 'B' ? def.branchB : def.branchA;
    list.push(branchSpec.level3Skill);
    if (progress.level >= 5) {
      list.push(branchSpec.level5Skill);
    }
  }

  return list;
}

export function getActiveLevel4Passives(
  activeCategories: ProficiencyCategoryId[],
  proficiencies: ProficiencyMap | undefined,
): Array<{ category: ProficiencyCategoryId; id: Level4PassiveId; name: string; desc: string }> {
  const out: Array<{
    category: ProficiencyCategoryId;
    id: Level4PassiveId;
    name: string;
    desc: string;
  }> = [];

  const uniqueCats = Array.from(new Set(activeCategories));
  for (const cat of uniqueCats) {
    const prog = getProficiencyProgress(proficiencies, cat);
    if (prog.level >= 4) {
      const def = PROFICIENCY_CATEGORIES[cat];
      const spec = prog.branch === 'B' ? def.branchB : def.branchA;
      out.push({
        category: cat,
        id: spec.level4PassiveId,
        name: spec.level4PassiveName,
        desc: spec.level4PassiveDesc,
      });
    }
  }
  return out;
}

export function buildSkillsForUnitProficiencies(
  activeCategories: ProficiencyCategoryId[],
  proficiencies: ProficiencyMap | undefined,
  includeSprint: boolean = false,
): SkillDefinition[] {
  const uniqueCats = Array.from(new Set(activeCategories));
  const seenIds = new Set<string>();
  const skills: SkillDefinition[] = [];

  for (const cat of uniqueCats) {
    const prog = getProficiencyProgress(proficiencies, cat);
    for (const sk of getSkillsForCategory(cat, prog)) {
      if (!seenIds.has(sk.id)) {
        seenIds.add(sk.id);
        skills.push(sk);
      }
    }
  }

  if (includeSprint) {
    skills.push(SPRINT_SKILL);
  }
  skills.push(DODGE_SKILL);
  return skills;
}
