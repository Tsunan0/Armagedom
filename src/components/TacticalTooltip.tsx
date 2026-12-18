import React, { useEffect, useState } from 'react';
import { Bot, Pin, X } from 'lucide-react';
import {
  AI_PERSONAS,
  AiPersonaId,
  getDefaultPersonaForUnit,
} from '../game/aiPersonas';
import {
  getAuraPhysicalRdBonus,
  getUnitEffectivePaEconomy,
} from '../game/combatEngine';
import { MAIN_HAND_WEAPONS, OFF_HAND_ITEMS } from '../game/equipment';
import { formatRefinedName } from '../game/itemInstances';
import { MONSTER_FAMILIES, MONSTER_SUBCLASSES } from '../game/monsters';
import { PROFESSION_DEFINITIONS, resolveProfessionId } from '../game/professions';
import { RACE_DEFINITIONS } from '../game/races';
import {
  ArenaBiome,
  CombatUnit,
  SkillDefinition,
  SkillPreview,
  TileData,
} from '../game/types';
import { AutoPersonaDropdown } from './AutoPersonaDropdown';
import {
  EquipmentSlotTile,
  SpriteImage,
  UnitAvatarFrame,
} from './SpriteVisuals';
import { getStatusSpriteKey } from '../game/spriteCatalog';

interface TacticalTooltipProps {
  hoveredTile?: TileData;
  hoveredUnit?: CombatUnit;
  pinnedUnit?: CombatUnit;
  onUnpinUnit?: () => void;
  allUnits: CombatUnit[];
  selectedSkill?: SkillDefinition;
  skillPreview?: SkillPreview;
  biome?: ArenaBiome;
  unitAutoPersonas?: Record<string, AiPersonaId>;
  unitAutoPersonaTargets?: Record<string, string>;
  onSelectUnitAutoPersona?: (
    unitId: string,
    personaId: AiPersonaId,
    targetAllyId?: string | null,
  ) => void;
  onDisableUnitAuto?: (unitId: string) => void;
  onAiMenuOpenChange?: (open: boolean) => void;
}

interface StatusBadgeItem {
  id: string;
  label: string;
  badgeClass: string;
  description: string;
}

const OBSTACLE_LABELS: Record<TileData['obstacle'], { name: string; info: string }> = {
  floor: { name: 'Piso Tático', info: 'Terreno livre' },
  wall: { name: 'Muro / Parede', info: 'Bloqueia passagem e Linha de Visão (Cobertura Total)' },
  corner: { name: 'Canto Reforçado', info: 'Bloqueia passagem e Linha de Visão (Cobertura Total)' },
  pillar: { name: 'Pilar de Pedra', info: 'Bloqueia passagem e Linha de Visão (Cobertura Total)' },
  barrel: { name: 'Barril', info: 'Meia Cobertura (+4 Esquiva) · Intransponível no solo' },
  explosive_barrel: {
    name: 'Barril Explosivo',
    info: 'Meia Cobertura (+4 Esquiva) · Ao ser atingido explode em 3×3 (32 Dano Fogo)!',
  },
  car: { name: 'Carroça de Madeira', info: 'Meia Cobertura (+4 Esquiva) · Intransponível no solo' },
  hay_bale: { name: 'Sacos de Feno', info: 'Meia Cobertura (+4 Esquiva) · Intransponível no solo' },
  crate: { name: 'Caixa de Madeira', info: 'Meia Cobertura (+4 Esquiva) · Intransponível no solo' },
  pit: {
    name: 'Fosso de Espinhos',
    info: 'Terreno intransponível no solo · Empurrões causam +28 Dano e Sangramento',
  },
  water_canal: {
    name: 'Canal de Água Suja',
    info: 'Intransponível a pé (use as pontes) · Voadores e anfíbios atravessam · Não bloqueia Linha de Visão',
  },
};

const PROP_VARIANT_LABELS: Record<NonNullable<TileData['propVariant']>, string> = {
  bush: 'Arbusto / Moita Densa',
  fence: 'Cerca de Madeira Rústica',
  stump: 'Toco de Árvore',
  rock_low: 'Pedra Baixa',
  tree_thick: 'Árvore Grossa',
  tree_2x2_origin: 'Árvore Antiga (2×2)',
  tree_2x2_part: 'Árvore Antiga (2×2)',
  fallen_log: 'Tronco Caído',
  sewer_pillar: 'Pilar de Tijolo Úmido',
  sewer_wall: 'Parede de Alvenaria do Esgoto',
  rotten_crate: 'Caixote de Suprimentos',
  rusted_barrel: 'Barril Enferrujado',
  iron_grate: 'Grade / Ralo de Ferro',
  broken_marble_pillar: 'Pilar de Mármore Quebrado',
  brazier_holy: 'Braseiro Sagrado',
  brazier_dark: 'Braseiro Profano',
  brazier_blue: 'Braseiro Espiritual Azul',
  brazier_red: 'Braseiro Carmesim',
  low_statue: 'Estátua / Mureta Baixa',
  bamboo: 'Agrupamento de Bambus',
  pine_tree: 'Pinheiro Oriental',
  stone_lantern: 'Lanterna de Pedra (Toro)',
  wood_marker: 'Marco de Madeira',
  moss_wall: 'Mureta de Pedra com Musgo',
  fern_bush: 'Samambaia Densa',
  stalagmite: 'Estalagmite',
  temple_pillar: 'Pilar do Templo',
  temple_wall: 'Parede de Pedra do Templo',
  sarcophagus: 'Sarcófago Antigo',
  ceramic_urn: 'Urna de Cerâmica',
  broken_minecart: 'Vagonete Quebrado',
  cobweb_fence: 'Cerca com Teias',
  wood_barricade: 'Barricada de Madeira',
  rescue_cage: 'Jaula de Cativeiro',
};

function getUnitStatusBadges(unit: CombatUnit): StatusBadgeItem[] {
  const s = unit.status;
  const items: StatusBadgeItem[] = [];

  if (unit.untargetable) {
    items.push({
      id: 'untargetable',
      label: unit.isEscortNpc && !unit.npcRescued ? 'Cativo (Inalvejável)' : 'Inalvejável',
      badgeClass:
        unit.isEscortNpc && !unit.npcRescued
          ? 'bg-amber-500/20 text-amber-300 border-amber-500/35'
          : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/35',
      description:
        unit.isEscortNpc && !unit.npcRescued
          ? 'Prisioneiro guardado pela guarnição. Aproxime um herói a 1 casela para libertá-lo.'
          : 'Inalvejável: não pode ser alvo de ataques, habilidades de área, reações ou perigos ambientais.',
    });
  }

  if (s.markedByUnitId) {
    items.push({
      id: 'marked',
      label: 'Marcado (-3 ESQ)',
      badgeClass: 'bg-amber-500/20 text-amber-300 border-amber-500/35',
      description:
        'Alvo marcado: sofre -3 na Esquiva (ESQ) e recebe +6 de dano físico (+8 mágico) nos ataques recebidos.',
    });
  }
  if (s.fortressTurns > 0) {
    items.push({
      id: 'fortress',
      label: 'Fortaleza (+16 RD Fís)',
      badgeClass: 'bg-amber-500/20 text-amber-300 border-amber-500/35',
      description:
        'Fortaleza Inexpugnável: concede +16 de RD Física e imunidade a empurrões e atordoamentos por 1 rodada.',
    });
  }
  if (s.bulwarkTurns > 0) {
    items.push({
      id: 'bulwark',
      label: 'Baluarte (+4 RD / +2 ESQ)',
      badgeClass: 'bg-amber-500/20 text-amber-300 border-amber-500/35',
      description:
        'Postura de Baluarte: concede +4 RD Física (incluindo cobertura adjacente) e ativa Golpe Coordenado (+6 dano) para aliados.',
    });
  }
  if (s.guardStanceTurns > 0) {
    items.push({
      id: 'guard_stance',
      label: 'Guardião (+4 RD / +2 ESQ)',
      badgeClass: 'bg-amber-500/20 text-amber-300 border-amber-500/35',
      description:
        'Postura Guardiã: concede +2 de Esquiva (ESQ) e +4 de RD Física até o próximo turno.',
    });
  }
  if (s.shieldBlockActive) {
    items.push({
      id: 'shield_block',
      label: 'Bloqueio (+6 RD Fís)',
      badgeClass: 'bg-amber-500/20 text-amber-300 border-amber-500/35',
      description:
        'Bloquear com Escudo: adiciona +6 de RD Física contra o próximo ataque recebido neste turno.',
    });
  }
  if (s.riposteTurns > 0) {
    items.push({
      id: 'riposte',
      label: 'Riposta Ativa',
      badgeClass: 'bg-sky-500/20 text-sky-300 border-sky-500/35',
      description:
        'Aparar & Ripostar: ao esquivar de um ataque corpo a corpo adjacente, contra-ataca automaticamente com 100% do dano da adaga.',
    });
  }
  if (s.unyieldingTurns > 0) {
    items.push({
      id: 'unyielding',
      label: 'Inabalável (+8 RD)',
      badgeClass: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/35',
      description:
        'Postura Inabalável: concede +8 de RD Física para si e para todos os aliados adjacentes até o próximo turno.',
    });
  }
  if (s.furiousBonusDamage > 0) {
    items.push({
      id: 'furious',
      label: `Fúria (+${s.furiousBonusDamage} Dano)`,
      badgeClass: 'bg-rose-500/20 text-rose-300 border-rose-500/35',
      description: `Fúria Descontrolada: o próximo ataque corpo a corpo neste turno causa +${s.furiousBonusDamage} de dano bruto adicional.`,
    });
  }
  if (s.empowered) {
    items.push({
      id: 'empowered',
      label: 'Canalização Focada',
      badgeClass: 'bg-violet-500/20 text-violet-300 border-violet-500/35',
      description:
        'Canalização Focada: a próxima magia ofensiva lançada recebe +2 na DC de acerto e +8 de dano bruto.',
    });
  }
  if (s.blessedTurns > 0) {
    items.push({
      id: 'blessed',
      label: 'Abençoado (+2 ESQ)',
      badgeClass: 'bg-sky-500/20 text-sky-300 border-sky-500/35',
      description: `Bênção Sagrada (${s.blessedTurns}t): concede +2 de Esquiva (ESQ) e +${s.blessedMagicRd || 4} de RD Mágica.`,
    });
  }
  if (s.dodgingTurns > 0) {
    items.push({
      id: 'dodge',
      label: `Esquiva (+${s.dodgeFleeAmount || 4} ESQ)`,
      badgeClass: 'bg-[#2b221a] text-[#e7ded0] border-[#5b442d]',
      description: `Focado em defesa até o próximo turno: adiciona +${s.dodgeFleeAmount || 4} em todos os testes de Esquiva (1d20 + ESQ).`,
    });
  }
  if (s.camouflagedTurns > 0) {
    items.push({
      id: 'camo',
      label: 'Camuflado (+2 ESQ dist.)',
      badgeClass: 'bg-lime-500/20 text-lime-300 border-lime-500/35',
      description:
        'Camuflagem nas sombras: concede +2 ESQ adicional contra ataques à distância.',
    });
  }
  if (s.preparedReaction) {
    items.push({
      id: 'prepared_reaction',
      label: 'Preparado (Reação)',
      badgeClass: 'bg-amber-500/20 text-amber-300 border-amber-500/45',
      description:
        'Em prontidão até o próximo turno: dispara 1 Ataque Básico gratuito de Reação quando um inimigo entrar no seu alcance (e encerra o Preparar).',
    });
  }
  if (s.tauntedByUnitId && s.tauntTurns > 0) {
    items.push({
      id: 'taunt',
      label: `Provocado (${s.tauntTurns}t)`,
      badgeClass: 'bg-orange-500/20 text-orange-300 border-orange-500/40',
      description:
        'Provocado: obrigado a atacar ou avançar apenas sobre o provocante. Não pode atacar outros alvos, fugir ou usar consumíveis.',
    });
  }
  if (s.disarmedTurns > 0) {
    items.push({
      id: 'disarmed',
      label: `Desarmado (-${s.disarmDcAmount} DC)`,
      badgeClass: 'bg-rose-500/20 text-rose-300 border-rose-500/35',
      description: `Ataques enfraquecidos (${s.disarmedTurns}t): reduz a DC de ataque em -${s.disarmDcAmount}. Pode ser dissipado ao fim do turno (1d20+VIG vs DC 13).`,
    });
  }
  if (s.shieldStrippedTurns > 0) {
    items.push({
      id: 'shield_stripped',
      label: 'Escudo Quebrado',
      badgeClass: 'bg-rose-500/20 text-rose-300 border-rose-500/35',
      description:
        'Defesas anuladas: perde temporariamente os bônus de Escudo e posturas defensivas (1d20+VIG vs DC 13 ao fim do turno).',
    });
  }
  if (s.statDebuffTurns > 0) {
    items.push({
      id: 'stat_debuff',
      label: `Praga (-${s.statDebuffAmount || 2} FOR/DEX)`,
      badgeClass: 'bg-fuchsia-500/20 text-fuchsia-300 border-fuchsia-500/35',
      description: `Praga Profana (${s.statDebuffTurns}t): reduz FOR e DEX em -${s.statDebuffAmount || 2}, diminuindo dano físico e DC (1d20+VIG vs DC 13).`,
    });
  }
  if (s.bleedTurns > 0) {
    items.push({
      id: 'bleed',
      label: `Sangrando (-${s.bleedDamage || 6}/t)`,
      badgeClass: 'bg-rose-500/20 text-rose-300 border-rose-500/35',
      description: `Perde ${s.bleedDamage || 6} PV no início de cada turno (${s.bleedTurns}t) e sofre -3 ESQ. Teste de VIG (DC 13) ao fim do turno tenta estancar.`,
    });
  }
  if (s.poisonTurns > 0) {
    items.push({
      id: 'poison',
      label: `Veneno (-${s.poisonDamage || 8}/t)`,
      badgeClass: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/35',
      description: `Perde ${s.poisonDamage || 8} PV no início do turno (${s.poisonTurns}t) e sofre -3 ESQ. Teste de VIG (DC 13) tenta purificar.`,
    });
  }
  if (s.burnTurns > 0) {
    items.push({
      id: 'burn',
      label: `Combustão (-${s.burnDamage || 6}/t)`,
      badgeClass: 'bg-orange-500/20 text-orange-300 border-orange-500/35',
      description: `Sofre ${s.burnDamage || 6} de dano no início do turno (${s.burnTurns}t) e -3 ESQ. Teste de VIG (DC 13) tenta apagar as chamas.`,
    });
  }
  if (unit.physicalRdShred > 0) {
    items.push({
      id: 'rd_shred',
      label: `RD Corroída (-${unit.physicalRdShred})`,
      badgeClass: 'bg-lime-600/25 text-lime-200 border-lime-500/35',
      description: `Armadura avariada permanentemente neste combate: RD Física reduzida em -${unit.physicalRdShred}.`,
    });
  }
  if (s.viscousTurns > 0) {
    items.push({
      id: 'viscous',
      label: 'Núcleo Viscoso (-2 ESQ)',
      badgeClass: 'bg-lime-700/30 text-lime-200 border-lime-500/35',
      description:
        'Resíduo pegajoso de Slime: reduz a Esquiva (ESQ) em -2 até o fim da rodada.',
    });
  }
  if ((s.rotTurns ?? 0) > 0) {
    items.push({
      id: 'rot',
      label: `Podre (-50% Cura · ${s.rotTurns}t)`,
      badgeClass: 'bg-lime-900/45 text-lime-200 border-lime-500/45',
      description: `Infecção necrótica (${s.rotTurns}t): reduz toda cura recebida (magias, poções e regeneração) em 50%. Pode ser removida por Antídoto ou Purificar.`,
    });
  }
  if ((s.corrodedRdTurns ?? 0) > 0 && (s.corrodedRdAmount ?? 0) > 0) {
    items.push({
      id: 'corroded_rd',
      label: `Geleia Corrosiva (-${s.corrodedRdAmount} RD Fís · ${s.corrodedRdTurns}t)`,
      badgeClass: 'bg-emerald-700/35 text-emerald-200 border-emerald-400/45',
      description: `Gosma ácida temporária (${s.corrodedRdTurns}t): reduz a RD Física da armadura em -${s.corrodedRdAmount}.`,
    });
  }
  if ((s.evasionDebuffTurns ?? 0) > 0 && (s.evasionDebuffAmount ?? 0) > 0) {
    items.push({
      id: 'evasion_debuff',
      label: `Zombeteiro (-${s.evasionDebuffAmount} ESQ · ${s.evasionDebuffTurns}t)`,
      badgeClass: 'bg-amber-600/30 text-amber-200 border-amber-400/45',
      description: `Provocado e desconcentrado (${s.evasionDebuffTurns}t): sofre -${s.evasionDebuffAmount} na Esquiva (ESQ).`,
    });
  }
  if (s.stunnedTurns > 0) {
    items.push({
      id: 'stunned',
      label: 'Atordoado',
      badgeClass: 'bg-rose-600/25 text-rose-200 border-rose-500/40',
      description:
        'Incapacitado: inicia o turno com 0 PA, sofre -8 ESQ e tem a RD Física reduzida pela metade (½ RD). Teste de VIG vs DC 13 ao fim do turno.',
    });
  }
  if (s.paralyzedTurns > 0) {
    items.push({
      id: 'paralyzed',
      label: 'Paralisado / Congelado',
      badgeClass: 'bg-sky-600/25 text-sky-200 border-sky-500/40',
      description:
        'Imóvel e vulnerável: 0 PA e 0 movimento no turno, perde bônus de Escudo, falha automaticamente na Esquiva e sofre Crítico garantido no corpo a corpo.',
    });
  }
  if (s.petrifiedTurns > 0) {
    items.push({
      id: 'petrified',
      label: 'Petrificado',
      badgeClass: 'bg-stone-500/30 text-stone-200 border-stone-400/40',
      description:
        'Transformado em pedra: incapacitado (0 PA / 0 mov) e falha na Esquiva, porém recebe +30 de RD Física.',
    });
  }
  if (s.slowedTurns > 0) {
    items.push({
      id: 'slowed',
      label: 'Lento',
      badgeClass: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/35',
      description:
        'Movimento reduzido em -1 casela e -3 ESQ. Alvos Lentos podem ser Congelados por ataques glaciais combinados! Teste de VIG (DC 13) tenta remover.',
    });
  }
  if (s.rootedTurns > 0) {
    items.push({
      id: 'rooted',
      label: 'Enraizado',
      badgeClass: 'bg-cyan-600/25 text-cyan-200 border-cyan-500/35',
      description:
        'Deslocamento zerado (0 caselas) e -5 ESQ, mas ainda pode agir com habilidades se tiver alvos no alcance. Teste de VIG (DC 13) tenta libertar.',
    });
  }
  if (s.blindTurns > 0) {
    const dcPen = s.blindDcPenalty && s.blindDcPenalty > 0 ? s.blindDcPenalty : 4;
    items.push({
      id: 'blind',
      label: `Cego (-${dcPen} DC)`,
      badgeClass: 'bg-purple-500/20 text-purple-300 border-purple-500/35',
      description: `Visão comprometida: -${dcPen} na DC de ataque e -6 na Esquiva (ESQ). Teste de VIG (DC 13) ao fim do turno tenta curar.`,
    });
  }
  if ((s.cocoonTurns ?? 0) > 0) {
    const rdBonus = s.cocoonRdBonus ?? 12;
    items.push({
      id: 'cocoon',
      label: `Casulo (+${rdBonus} RD · Imóvel)`,
      badgeClass: 'bg-emerald-500/20 text-emerald-200 border-emerald-500/40',
      description: `Casulo Protetor: +${rdBonus} de RD Física temporária, mas incapaz de se mover até o início do próximo turno.`,
    });
  }
  if (unit.metamorphosisTarget) {
    const curRound = (unit.metamorphosisRoundsAlive ?? 0) + 1;
    const totalRounds = (unit.metamorphosisAfterRounds ?? 4) + 1;
    const targetLabel =
      unit.metamorphosisTarget === 'creamy' ? 'Creamy' : 'Chonchon';
    items.push({
      id: 'metamorphosis',
      label: `Metamorfose (${curRound}/${totalRounds})`,
      badgeClass: 'bg-lime-500/20 text-lime-200 border-lime-500/40',
      description: `Metamorfose Latente: se permanecer viva até o início da ${totalRounds}ª rodada, eclode em um ${targetLabel} com vida cheia!`,
    });
  }
  if (unit.deathHatchSubclass) {
    items.push({
      id: 'death_hatch',
      label: 'Eclosão ao Morrer',
      badgeClass: 'bg-amber-500/20 text-amber-200 border-amber-500/40',
      description:
        'Eclosão de Emergência: ao ser destruído, eclode instantaneamente em um Besouro-Ladrão com 50% de PV.',
    });
  }
  if (unit.hallucinationTeleportReaction) {
    const cd = unit.hallucinationTeleportCooldownLeft ?? 0;
    items.push({
      id: 'hallucination_tp',
      label: cd > 0 ? `Teleporte Reativo (CD ${cd}t)` : 'Teleporte Reativo (Pronto)',
      badgeClass:
        cd > 0
          ? 'bg-fuchsia-900/30 text-fuchsia-300/80 border-fuchsia-500/30'
          : 'bg-fuchsia-500/25 text-fuchsia-200 border-fuchsia-400/45',
      description:
        'Pó Alucinógeno & Teleporte (0 PA, CD 2): ao sofrer dano físico, aplica -3 DC no atacante e teleporta-se até 3 caselas de distância.',
    });
  }
  if (unit.magicSenseAgiUpTurns) {
    items.push({
      id: 'magic_sense_agi',
      label: 'Sensor Mágico (+AGI)',
      badgeClass: 'bg-lime-500/20 text-lime-200 border-lime-400/40',
      description:
        'Altamente sensível a magia: se qualquer magia for conjurada a até 4 caselas, ativa Aumentar Agilidade instantaneamente.',
    });
  }
  if ((s.magicSenseBonusMove ?? 0) > 0) {
    items.push({
      id: 'magic_sense',
      label: `Sensor de Magia (+${s.magicSenseBonusMove} Mov)`,
      badgeClass: 'bg-indigo-500/20 text-indigo-200 border-indigo-500/40',
      description: `Magia detectada nas proximidades: +${s.magicSenseBonusMove} casela(s) de movimento neste turno.`,
    });
  }
  if (s.fearedTurns > 0) {
    items.push({
      id: 'feared',
      label: 'Amedrontado',
      badgeClass: 'bg-fuchsia-500/20 text-fuchsia-300 border-fuchsia-500/35',
      description:
        'Abalado: sofre -3 ESQ e não pode utilizar habilidades que custem 2 PA. Teste de VIG (DC 13) ao fim do turno.',
    });
  }
  if (s.prone) {
    items.push({
      id: 'prone',
      label: 'Caído (-5 ESQ melee)',
      badgeClass: 'bg-orange-500/20 text-orange-300 border-orange-500/35',
      description:
        'Derrubado no chão: sofre -5 ESQ e -4 RD contra ataques corpo a corpo, mas ganha +4 ESQ contra ataques à distância. Exige usar Levantar (consome todo o movimento do turno).',
    });
  }
  if (s.hiddenTurns > 0) {
    items.push({
      id: 'hidden',
      label: `Oculto (${s.hiddenTurns}t)`,
      badgeClass: 'bg-slate-600/35 text-slate-200 border-slate-400/45',
      description:
        'Esconderijo: invisível a ataques diretos e incapaz de se mover. Atacar revela a unidade com bônus de furtividade.',
    });
  }
  if (unit.needsReload) {
    items.push({
      id: 'needs_reload',
      label: 'Recarregar Arma!',
      badgeClass: 'bg-rose-600/25 text-rose-200 border-rose-500/45',
      description:
        'Arma de mecanismo único descarregada (mão secundária ocupada): use Recarregar (1 PA) antes de disparar novamente.',
    });
  }
  if (s.vigorTurns > 0) {
    items.push({
      id: 'vigor',
      label: `Vigor (+${s.vigorRdBonus} RD · ${s.vigorTurns}t)`,
      badgeClass: 'bg-amber-500/20 text-amber-200 border-amber-500/40',
      description: `Vigor: concede +${s.vigorRdBonus} RD Física e imunidade a empurrão/recuo por ${s.vigorTurns}t.`,
    });
  }
  if (s.magicShieldTurns > 0) {
    items.push({
      id: 'magic_shield',
      label: `Escudo Mágico (+${s.magicShieldRdBonus} RD · ${s.magicShieldTurns}t)`,
      badgeClass: 'bg-violet-500/20 text-violet-200 border-violet-500/40',
      description: `Proteção Arcana: concede +${s.magicShieldRdBonus} RD Física e Mágica por ${s.magicShieldTurns}t.`,
    });
  }
  if ((s.blockRdTurns ?? 0) > 0 && (s.blockRdBonus ?? 0) > 0) {
    const physOnly = Boolean(s.blockPhysicalOnly);
    items.push({
      id: 'block_rd',
      label: physOnly
        ? `Bloqueio (+${s.blockRdBonus} RD Fís · ${s.blockRdTurns}t)`
        : `Bloqueio (+${s.blockRdBonus} RD · ${s.blockRdTurns}t)`,
      badgeClass: 'bg-slate-400/20 text-slate-200 border-slate-400/40',
      description: physOnly
        ? `Postura de Bloqueio: concede +${s.blockRdBonus} RD Física por ${s.blockRdTurns}t (não afeta RD Mágica).`
        : `Postura de Bloqueio: concede +${s.blockRdBonus} RD Física e Mágica por ${s.blockRdTurns}t.`,
    });
  }
  if ((s.meleeReflectTurns ?? 0) > 0 && (s.meleeReflectPct ?? 0) > 0) {
    items.push({
      id: 'melee_reflect',
      label: `Escudo Refletor (${Math.round((s.meleeReflectPct ?? 0) * 100)}% · ${s.meleeReflectTurns}t)`,
      badgeClass: 'bg-cyan-500/20 text-cyan-200 border-cyan-500/40',
      description: `Escudo Refletor: devolve ${Math.round((s.meleeReflectPct ?? 0) * 100)}% do dano físico corpo a corpo ao atacante por ${s.meleeReflectTurns}t.`,
    });
  }
  if ((s.assumptioTurns ?? 0) > 0 && (s.assumptioReductionPct ?? 0) > 0) {
    items.push({
      id: 'assumptio',
      label: `Assumptio (-${Math.round((s.assumptioReductionPct ?? 0) * 100)}% dano · ${s.assumptioTurns}t)`,
      badgeClass: 'bg-amber-500/20 text-amber-200 border-amber-500/40',
      description: `Assumptio: aura protetora reduzindo em ${Math.round((s.assumptioReductionPct ?? 0) * 100)}% todo dano recebido (físico e mágico) por ${s.assumptioTurns}t.`,
    });
  }
  if (unit.summonTurnsRemaining !== undefined && unit.summonTurnsRemaining > 0) {
    items.push({
      id: 'summon_duration',
      label: `Invocado (${unit.summonTurnsRemaining}t)`,
      badgeClass: 'bg-emerald-500/20 text-emerald-200 border-emerald-500/40',
      description: `Protetor temporário invocado: desaparece automaticamente após ${unit.summonTurnsRemaining} rodada(s).`,
    });
  }
  if (s.concentrateTurns > 0) {
    items.push({
      id: 'concentrate',
      label: `Concentrar (+${s.concentrateBonus} AGI/DEX)`,
      badgeClass: 'bg-emerald-500/20 text-emerald-200 border-emerald-500/40',
      description: `Concentração (${s.concentrateTurns}t): +${s.concentrateBonus} AGI e +${s.concentrateBonus} DEX.`,
    });
  }
  if (s.blessingTurns > 0) {
    items.push({
      id: 'blessing',
      label: `Bênção (+${s.blessingBonus} FOR/DEX/INT)`,
      badgeClass: 'bg-sky-500/20 text-sky-200 border-sky-500/40',
      description: `Bênção (${s.blessingTurns}t): +${s.blessingBonus} FOR, DEX e INT.`,
    });
  }
  if (s.blessingDebuffTurns > 0) {
    items.push({
      id: 'blessing_debuff',
      label: `Bênção Sacra (-${s.blessingDebuffDc} DC/-${s.blessingDebuffRd} RD)`,
      badgeClass: 'bg-rose-500/20 text-rose-200 border-rose-500/40',
      description: `Enfraquecido pela luz (${s.blessingDebuffTurns}t): -${s.blessingDebuffDc} DC e -${s.blessingDebuffRd} RD.`,
    });
  }
  if (s.agiUpTurns > 0) {
    items.push({
      id: 'agi_up',
      label: `Agilidade +${s.agiUpBonus} Mov/ESQ`,
      badgeClass: 'bg-cyan-500/20 text-cyan-200 border-cyan-500/40',
      description: `Aumentar Agilidade (${s.agiUpTurns}t): +${s.agiUpBonus} Movimento e +${s.agiUpBonus} ESQ.`,
    });
  }
  if (s.agiDownTurns > 0) {
    items.push({
      id: 'agi_down',
      label: `Agilidade -${s.agiDownMove} Mov/-${s.agiDownFlee} ESQ`,
      badgeClass: 'bg-fuchsia-500/20 text-fuchsia-200 border-fuchsia-500/40',
      description: `Diminuir Agilidade (${s.agiDownTurns}t): -${s.agiDownMove} Movimento e -${s.agiDownFlee} ESQ.`,
    });
  }
  if (s.warcryTurns > 0) {
    items.push({
      id: 'warcry',
      label: `Grito de Guerra (+${s.warcryForBonus} FOR/+${s.warcryDmgBonus} Dano)`,
      badgeClass: 'bg-amber-500/20 text-amber-200 border-amber-500/40',
      description: `Inspiração de combate (${s.warcryTurns}t): +${s.warcryForBonus} FOR e +${s.warcryDmgBonus} Dano Físico.`,
    });
  }
  if (s.coinFlipTurns > 0) {
    items.push({
      id: 'coin_flip',
      label: `Cara ou Coroa (+${s.coinFlipFlee} ESQ/+${s.coinFlipDmg} Dano)`,
      badgeClass: 'bg-yellow-500/20 text-yellow-200 border-yellow-500/40',
      description: `Sorte do Justiceiro (${s.coinFlipTurns}t): +${s.coinFlipFlee} ESQ e +${s.coinFlipDmg} Dano.`,
    });
  }
  if (s.gunslingerPanicTurns > 0) {
    items.push({
      id: 'gunslinger_panic',
      label: `Pânico (+${s.gunslingerPanicFlee} ESQ/+${s.gunslingerPanicMove} Mov)`,
      badgeClass: 'bg-sky-500/20 text-sky-200 border-sky-500/40',
      description: `Pânico do Justiceiro (${s.gunslingerPanicTurns}t): +${s.gunslingerPanicFlee} ESQ e +${s.gunslingerPanicMove} Movimento.`,
    });
  }
  if (s.provokedRdPenalty > 0 && s.tauntTurns > 0) {
    items.push({
      id: 'provoked_rd',
      label: `Provocado (-${s.provokedRdPenalty} RD Fís)`,
      badgeClass: 'bg-orange-500/20 text-orange-200 border-orange-500/40',
      description: `Fúria cega (${s.tauntTurns}t): sofre -${s.provokedRdPenalty} RD Física e fica obrigado a atacar ou avançar apenas sobre o provocante.`,
    });
  }
  if (s.sandBlindTurns > 0) {
    items.push({
      id: 'sand_blind',
      label: `Cegueira Areia (-${s.sandDcPenalty} DC)`,
      badgeClass: 'bg-amber-600/25 text-amber-200 border-amber-500/40',
      description: `Chutar Areia (${s.sandBlindTurns}t): -${s.sandDcPenalty} DC nos ataques.`,
    });
  }
  if (s.assistedFleeTurns > 0) {
    items.push({
      id: 'assisted_flee',
      label: 'Cobertura Aliada (+2 ESQ)',
      badgeClass: 'bg-sky-500/20 text-sky-200 border-sky-500/40',
      description: 'Ajudado por aliado adjacente: +2 ESQ até o início do próximo turno.',
    });
  }
  if (s.assistedDcBonus > 0) {
    items.push({
      id: 'assisted_dc',
      label: `Auxílio Aliado (+${s.assistedDcBonus} DC)`,
      badgeClass: 'bg-amber-500/20 text-amber-200 border-amber-500/40',
      description: `Auxílio tático: +${s.assistedDcBonus} DC no próximo ataque.`,
    });
  }
  if (s.tempImbueTurns > 0 && s.tempImbueElement) {
    items.push({
      id: 'temp_imbue',
      label: `Imbuído: ${s.tempImbueElement} (+${s.tempImbueBonusDmg})`,
      badgeClass: 'bg-amber-500/20 text-amber-200 border-amber-500/40',
      description: `Elemento temporário (${s.tempImbueTurns}t): ataques físicos usam ${s.tempImbueElement} e ganham +${s.tempImbueBonusDmg} dano.`,
    });
  }
  if ((s.silencedTurns ?? 0) > 0) {
    items.push({
      id: 'silenced',
      label: `Silenciado (${s.silencedTurns}t)`,
      badgeClass: 'bg-fuchsia-500/20 text-fuchsia-200 border-fuchsia-500/40',
      description: `Silêncio (${s.silencedTurns}t): todas as habilidades ativas ficam bloqueadas; apenas Ataque Básico e manobras básicas disponíveis.`,
    });
  }
  if ((s.asleepTurns ?? 0) > 0) {
    items.push({
      id: 'asleep',
      label: `Dormindo (${s.asleepTurns}t)`,
      badgeClass: 'bg-indigo-500/25 text-indigo-200 border-indigo-400/40',
      description: `Sono (${s.asleepTurns}t): incapacitado durante o turno inteiro (0 PA, sem movimento e penalidade severa na esquiva).`,
    });
  }
  if ((s.stealthAmbushTurns ?? 0) > 0) {
    items.push({
      id: 'stealth_ambush',
      label: `Emboscada (+${s.stealthAmbushDcBonus ?? 4} DC / +${Math.round((s.stealthAmbushDmgPct ?? 0.25) * 100)}% Dano)`,
      badgeClass: 'bg-slate-600/30 text-slate-200 border-slate-400/50',
      description: `Furtividade (${s.stealthAmbushTurns}t): o próximo ataque ganha +${s.stealthAmbushDcBonus ?? 4} Precisão (DC) e +${Math.round((s.stealthAmbushDmgPct ?? 0.25) * 100)}% de dano.`,
    });
  }

  return items;
}

export const TacticalTooltip: React.FC<TacticalTooltipProps> = ({
  hoveredTile,
  hoveredUnit,
  pinnedUnit,
  onUnpinUnit,
  allUnits,
  selectedSkill,
  skillPreview,
  biome,
  unitAutoPersonas = {},
  unitAutoPersonaTargets = {},
  onSelectUnitAutoPersona,
  onDisableUnitAuto,
  onAiMenuOpenChange,
}) => {
  const activePinned = pinnedUnit && pinnedUnit.alive ? pinnedUnit : undefined;
  const [hoveredStatusId, setHoveredStatusId] = useState<string | null>(null);
  const [isPanelHovered, setIsPanelHovered] = useState(false);
  const [isAiMenuOpen, setIsAiMenuOpen] = useState(false);

  const lockToPinned = Boolean(activePinned && (isPanelHovered || isAiMenuOpen));
  const displayUnit = lockToPinned ? activePinned : (hoveredUnit ?? activePinned);
  const isShowingPinned = Boolean(
    displayUnit && activePinned && displayUnit.id === activePinned.id,
  );

  useEffect(() => {
    setHoveredStatusId(null);
  }, [displayUnit?.id]);

  useEffect(() => {
    if (!activePinned) {
      setIsPanelHovered(false);
      setIsAiMenuOpen(false);
      onAiMenuOpenChange?.(false);
    }
  }, [activePinned, onAiMenuOpenChange]);

  if (!hoveredTile && !displayUnit && !skillPreview) return null;

  const statusBadges = displayUnit ? getUnitStatusBadges(displayUnit) : [];
  const inspectedStatus = statusBadges.find((b) => b.id === hoveredStatusId) ?? null;
  const statPenalty =
    displayUnit && displayUnit.status.statDebuffTurns > 0
      ? displayUnit.status.statDebuffAmount || 2
      : 0;
  const effFor = displayUnit ? Math.max(0, displayUnit.attributes.FOR - statPenalty) : 0;
  const effDex = displayUnit ? Math.max(0, displayUnit.attributes.DEX - statPenalty) : 0;

  const canConfigureDisplayAi = Boolean(
    displayUnit &&
      displayUnit.team === 'blue' &&
      !displayUnit.isEscortNpc &&
      onSelectUnitAutoPersona,
  );
  const displayPersonaId =
    displayUnit && canConfigureDisplayAi ? unitAutoPersonas[displayUnit.id] : undefined;
  const displayPersona = displayPersonaId ? AI_PERSONAS[displayPersonaId] : undefined;
  const displayTargetAllyId =
    displayUnit && canConfigureDisplayAi
      ? (unitAutoPersonaTargets[displayUnit.id] ?? null)
      : null;
  const displayAllyCandidates = displayUnit
    ? allUnits
        .filter((u) => u.team === 'blue' && !u.isEscortNpc && u.id !== displayUnit.id)
        .map((u) => ({
          id: u.id,
          name: u.name.replace(' (Azul)', '').replace(' (Vermelho)', ''),
          professionName: PROFESSION_DEFINITIONS[resolveProfessionId(u.profession)].name,
          isDefeated: !u.alive,
        }))
    : [];
  const displayTargetAlly = displayTargetAllyId
    ? displayAllyCandidates.find((a) => a.id === displayTargetAllyId)
    : undefined;
  const displayCleanName = displayUnit
    ? displayUnit.name.replace(' (Azul)', '').replace(' (Vermelho)', '')
    : '';
  const displayProfName = displayUnit
    ? PROFESSION_DEFINITIONS[resolveProfessionId(displayUnit.profession)].name
    : '';

  return (
    <div
      onMouseEnter={() => {
        if (activePinned) setIsPanelHovered(true);
      }}
      onMouseLeave={() => setIsPanelHovered(false)}
      className={`${
        activePinned ? 'pointer-events-auto' : 'pointer-events-none'
      } ro-window fixed top-16 left-3 z-20 w-80 max-w-[calc(100vw-1.5rem)] rounded-xl p-3 space-y-2 text-xs`}
    >
      {/* Display Unit Info (Hovered or Pinned) */}
      {displayUnit && (
        <div>
          {isShowingPinned && (
            <div className="flex items-center justify-between gap-2 pb-1.5 mb-1.5 border-b border-[#2b446e]">
              <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-[#f4cc6c]">
                <Pin className="w-3 h-3" />
                Painel Fixado
              </span>
              {onUnpinUnit && (
                <button
                  type="button"
                  onClick={onUnpinUnit}
                  title="Fechar painel de status"
                  className="ro-btn-royal inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold transition cursor-pointer whitespace-nowrap shrink-0"
                >
                  <X className="w-3 h-3" />
                  Desafixar
                </button>
              )}
            </div>
          )}

          <div className="flex items-start gap-2.5">
            <UnitAvatarFrame
              isMonster={displayUnit.isMonster}
              profession={displayUnit.profession}
              gender={displayUnit.gender}
              headSpriteId={displayUnit.headSpriteId}
              monsterSubclass={displayUnit.monsterSubclass}
              team={displayUnit.team}
              size="md"
              active={isShowingPinned}
              isBoss={Boolean(
                displayUnit.isMonster &&
                  displayUnit.monsterSubclass &&
                  MONSTER_SUBCLASSES[displayUnit.monsterSubclass]?.isBoss,
              )}
              name={displayUnit.name}
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-1.5">
                <div className="flex items-center gap-1 min-w-0">
                  <span
                    className={`font-display font-bold truncate ${
                      displayUnit.team === 'blue' ? 'text-sky-200' : 'text-rose-300'
                    }`}
                  >
                    {displayUnit.name}
                  </span>
                  {(displayUnit.footprintSize ?? 1) >= 2 && (
                    <span
                      className={`rounded border px-1 py-0.5 text-[9px] font-bold uppercase tracking-wide shrink-0 ${
                        displayUnit.footprintSize === 3
                          ? 'border-amber-400/55 bg-amber-500/20 text-amber-200'
                          : 'border-rose-400/50 bg-rose-500/20 text-rose-200'
                      }`}
                    >
                      {displayUnit.footprintSize === 3 ? '3×3' : '2×2'}
                    </span>
                  )}
                </div>
                <span className="font-mono text-[11px] font-bold text-emerald-300 tabular-nums shrink-0">
                  PV {displayUnit.hp}/{displayUnit.maxHp}
                </span>
              </div>
              <div className="text-[11px] text-[#9eb6db] mt-0.5 leading-snug">
                {displayUnit.isMonster && displayUnit.monsterSubclass
                  ? `${MONSTER_SUBCLASSES[displayUnit.monsterSubclass].bestiaryLevel ? `Nv ${MONSTER_SUBCLASSES[displayUnit.monsterSubclass].bestiaryLevel} · ` : ''}${typeof MONSTER_SUBCLASSES[displayUnit.monsterSubclass].budget === 'number' ? `Budget ${MONSTER_SUBCLASSES[displayUnit.monsterSubclass].budget} · ` : ''}${MONSTER_SUBCLASSES[displayUnit.monsterSubclass].monsterRace ? `${MONSTER_SUBCLASSES[displayUnit.monsterSubclass].monsterRace} · ` : ''}${MONSTER_FAMILIES[MONSTER_SUBCLASSES[displayUnit.monsterSubclass].familyId].name} · ${MONSTER_SUBCLASSES[displayUnit.monsterSubclass].name}${
                      displayUnit.equippedArmorName ? ` (${displayUnit.equippedArmorName})` : ''
                    } · ${displayUnit.element}`
                  : `${RACE_DEFINITIONS[displayUnit.race]?.name ?? 'Humano'} · ${PROFESSION_DEFINITIONS[resolveProfessionId(displayUnit.profession)].name} · ${formatRefinedName(
                      MAIN_HAND_WEAPONS[displayUnit.loadout.mainHand]?.name ?? 'Arma',
                      displayUnit.loadout.mainHandRefine,
                    )}${
                      displayUnit.loadout.offHand !== 'none' && OFF_HAND_ITEMS[displayUnit.loadout.offHand]
                        ? ` + ${formatRefinedName(
                            OFF_HAND_ITEMS[displayUnit.loadout.offHand].name,
                            displayUnit.loadout.offHandRefine,
                          )}`
                        : ''
                    }${
                      (displayUnit.loadout.armorRefine ?? 0) > 0
                        ? ` · Armadura +${displayUnit.loadout.armorRefine}`
                        : ''
                    } · ${displayUnit.element}`}
              </div>
            </div>
          </div>

          {!displayUnit.isMonster && (
            <div className="mt-2 flex items-center gap-1.5">
              <EquipmentSlotTile
                slot="mainHand"
                itemId={displayUnit.loadout.mainHand}
                rarity={displayUnit.loadout.mainHandRarity}
                refineLevel={displayUnit.loadout.mainHandRefine}
                imbuedElement={displayUnit.loadout.imbuedElement}
                size="xs"
                title={MAIN_HAND_WEAPONS[displayUnit.loadout.mainHand]?.name}
              />
              {displayUnit.loadout.offHand !== 'none' && (
                <EquipmentSlotTile
                  slot="offHand"
                  itemId={displayUnit.loadout.offHand}
                  rarity={displayUnit.loadout.offHandRarity}
                  refineLevel={displayUnit.loadout.offHandRefine}
                  size="xs"
                  title={OFF_HAND_ITEMS[displayUnit.loadout.offHand]?.name}
                />
              )}
              <EquipmentSlotTile
                slot="armor"
                itemId={displayUnit.loadout.armor}
                rarity={displayUnit.loadout.armorRarity}
                refineLevel={displayUnit.loadout.armorRefine}
                imbuedElement={displayUnit.loadout.armorElement}
                size="xs"
              />
              {displayUnit.loadout.helmet && displayUnit.loadout.helmet !== 'none' && (
                <EquipmentSlotTile
                  slot="helmet"
                  itemId={displayUnit.loadout.helmet}
                  rarity={displayUnit.loadout.helmetRarity}
                  refineLevel={displayUnit.loadout.helmetRefine}
                  size="xs"
                />
              )}
              {displayUnit.loadout.ring !== 'none' && (
                <EquipmentSlotTile
                  slot="ring"
                  itemId={displayUnit.loadout.ring}
                  rarity={displayUnit.loadout.ringRarity}
                  refineLevel={displayUnit.loadout.ringRefine}
                  size="xs"
                />
              )}
              {displayUnit.loadout.amulet !== 'none' && (
                <EquipmentSlotTile
                  slot="amulet"
                  itemId={displayUnit.loadout.amulet}
                  rarity={displayUnit.loadout.amuletRarity}
                  refineLevel={displayUnit.loadout.amuletRefine}
                  size="xs"
                />
              )}
            </div>
          )}

          <div className="font-mono text-[11px] text-[#e8f0ff] tabular-nums mt-1.5">
            {(() => {
              const paEcon = getUnitEffectivePaEconomy(displayUnit);
              return (
                <>
                  RD Fís {Math.max(0, displayUnit.physicalRd + getAuraPhysicalRdBonus(displayUnit, allUnits).total)} · RD Mág {displayUnit.magicRd} · ESQ {displayUnit.baseFlee} · PM {displayUnit.pm}/{displayUnit.maxPm} · PA {displayUnit.pa}/{paEcon.maxPa}
                  {!displayUnit.isMonster ? ` (+${paEcon.paRegen}/t)` : ''}
                </>
              );
            })()}
          </div>
          <div className="font-mono text-[10px] text-[#a7c0e3] tabular-nums mt-0.5">
            <span className={statPenalty > 0 ? 'text-fuchsia-300 font-semibold' : ''}>
              FOR {effFor} · DEX {effDex}
            </span>
            {' · '}
            AGI {displayUnit.attributes.AGI} · INT {displayUnit.attributes.INT} · VIG {displayUnit.attributes.VIG}
          </div>

          {/* Anytime Per-Character AI Selector when Pinned, or Quick Mode Hint on Hover */}
          {canConfigureDisplayAi && isShowingPinned && onSelectUnitAutoPersona && (
            <div className="mt-2 pt-2 border-t border-[#342619] space-y-1">
              <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-[#a8967c]">
                <span className="inline-flex items-center gap-1">
                  <Bot className="w-3 h-3 text-amber-300" />
                  IA do Personagem
                </span>
                <span className={displayPersona ? 'text-amber-300' : 'text-sky-300'}>
                  {displayPersona ? 'Automático' : 'Manual'}
                </span>
              </div>
              <AutoPersonaDropdown
                heroName={displayCleanName}
                professionName={displayProfName}
                selectedPersonaId={displayPersonaId}
                selectedTargetAllyId={displayTargetAllyId}
                allyCandidates={displayAllyCandidates}
                recommendedPersonaId={getDefaultPersonaForUnit(displayUnit)}
                resetKey={displayUnit.id}
                menuAlign="left"
                fullWidth={true}
                onOpenChange={(open) => {
                  setIsAiMenuOpen(open);
                  onAiMenuOpenChange?.(open);
                }}
                onSelectPersona={(personaId, targetAllyId) => {
                  onSelectUnitAutoPersona(displayUnit.id, personaId, targetAllyId);
                }}
                onDisableAuto={
                  onDisableUnitAuto
                    ? () => onDisableUnitAuto(displayUnit.id)
                    : undefined
                }
              />
            </div>
          )}

          {canConfigureDisplayAi && !isShowingPinned && (
            <div className="mt-1.5 flex items-center justify-between gap-2 rounded-md border border-[#2b446e] bg-[#13223b] px-2 py-1 text-[10px]">
              <span className="inline-flex items-center gap-1 font-semibold text-[#e8f0ff] truncate">
                <Bot
                  className={`w-3 h-3 shrink-0 ${
                    displayPersona ? 'text-[#f4cc6c]' : 'text-sky-300'
                  }`}
                />
                <span className="truncate">
                  {displayPersona
                    ? displayTargetAlly
                      ? `IA: ${displayPersona.shortName} · ${displayTargetAlly.name}`
                      : `IA: ${displayPersona.shortName}`
                    : 'Controle Manual'}
                </span>
              </span>
              <span className="text-[#8ca6cf] shrink-0">Clique p/ alterar IA</span>
            </div>
          )}

          {statusBadges.length > 0 && (
            <div className="mt-2 space-y-1.5">
              <div className="flex flex-wrap gap-1">
                {statusBadges.map((badge) => {
                  const isActiveHover = hoveredStatusId === badge.id;
                  return (
                    <button
                      key={badge.id}
                      type="button"
                      onMouseEnter={() => setHoveredStatusId(badge.id)}
                      onMouseLeave={() =>
                        setHoveredStatusId((cur) => (cur === badge.id ? null : cur))
                      }
                      onFocus={() => setHoveredStatusId(badge.id)}
                      onBlur={() =>
                        setHoveredStatusId((cur) => (cur === badge.id ? null : cur))
                      }
                      onClick={() =>
                        setHoveredStatusId((cur) => (cur === badge.id ? null : badge.id))
                      }
                      className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-semibold transition cursor-help ${
                        badge.badgeClass
                      } ${isActiveHover ? 'ring-1 ring-[#f4cc6c] brightness-110' : ''}`}
                    >
                      <SpriteImage
                        spriteKey={getStatusSpriteKey(badge.id)}
                        alt={badge.label}
                        className="w-3.5 h-3.5 object-contain"
                        fallback={null}
                      />
                      {badge.label}
                    </button>
                  );
                })}
              </div>

              {inspectedStatus ? (
                <div className="ro-subpanel rounded-lg px-2.5 py-1.5 text-[11px] leading-snug text-[#e8f0ff]">
                  <div className="font-bold text-[#f4cc6c] mb-0.5">
                    {inspectedStatus.label}
                  </div>
                  <p className="text-[#a7c0e3]">{inspectedStatus.description}</p>
                </div>
              ) : (
                isShowingPinned && (
                  <div className="text-[10px] text-[#7f9bc7]">
                    Passe o mouse sobre qualquer status acima para ver o efeito.
                  </div>
                )
              )}
            </div>
          )}
        </div>
      )}

      {/* Hovered Tile Info */}
      {hoveredTile && !hoveredUnit && (() => {
        const obsMeta = OBSTACLE_LABELS[hoveredTile.obstacle] ?? OBSTACLE_LABELS.floor;
        const propName = hoveredTile.propVariant ? PROP_VARIANT_LABELS[hoveredTile.propVariant] : undefined;
        const tileTitle =
          (hoveredTile.tempPillarTurns ?? 0) > 0
            ? 'Pilar de Pedra (Prisão Terrestre)'
            : hoveredTile.destroyed
              ? 'Destroços'
              : hoveredTile.isBridge
                ? 'Ponte de Travessia'
                : propName ?? obsMeta.name;
        const tileInfo =
          (hoveredTile.tempPillarTurns ?? 0) > 0
            ? `Obstáculo sólido invocável (${hoveredTile.tempPillarTurns}r) · Bloqueia passagem e Linha de Visão`
            : hoveredTile.destroyed
              ? 'Terreno liberado após destruição da cobertura.'
              : hoveredTile.isBridge
                ? 'Ponte sobre o canal de água suja · Permite travessia a pé'
                : hoveredTile.obstacleHp && hoveredTile.maxObstacleHp && hoveredTile.obstacleHp > 0
                  ? `Meia Cobertura (+4 Esquiva) · Destrutível (${hoveredTile.obstacleHp}/${hoveredTile.maxObstacleHp} PV)`
                  : obsMeta.info;
        return (
          <div className={displayUnit ? 'border-t border-[#342619] pt-2' : ''}>
            <div className="flex items-center justify-between">
              <span className="font-bold text-[#f7f1e3]">{tileTitle}</span>
              <span className="font-mono text-[10px] text-[#8b7d69] tabular-nums">
                ({hoveredTile.x}, {hoveredTile.z})
              </span>
            </div>
            <p className="text-[11px] text-[#b7ab98] mt-0.5">{tileInfo}</p>
          </div>
        );
      })()}

      {/* Elevation, Ice, Throne, Sacred Barrier & Fire Terrain Tags */}
      {hoveredTile &&
        (hoveredTile.elevation > 0 ||
          hoveredTile.terrainEffect === 'ice' ||
          hoveredTile.terrainEffect === 'profane_throne' ||
          (hoveredTile.fireTurns ?? 0) > 0 ||
          (hoveredTile.sacredBarrierTurns ?? 0) > 0 ||
          (hoveredTile.magicNullifyZoneTurns ?? 0) > 0) && (
          <div className="flex flex-wrap gap-1 pt-0.5">
            {hoveredTile.elevation > 0 && (
              <span className="rounded border border-amber-500/35 bg-amber-950/30 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300">
                Elevação +{hoveredTile.elevation} (+3 ESQ def / +4 Dano atk)
              </span>
            )}
            {hoveredTile.terrainEffect === 'ice' && (
              <span
                className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${
                  biome === 'forest'
                    ? 'border-emerald-500/40 bg-emerald-950/35 text-emerald-300'
                    : 'border-cyan-500/35 bg-cyan-950/30 text-cyan-300'
                }`}
              >
                {biome === 'forest'
                  ? 'Mato / Cipós (-2 ESQ · Teste AGI 12 ou Caído)'
                  : 'Gelo (-2 ESQ · Teste AGI 12 ou Caído)'}
              </span>
            )}
            {hoveredTile.terrainEffect === 'profane_throne' && (
              <span className="rounded border border-purple-500/45 bg-purple-950/35 px-1.5 py-0.5 text-[10px] font-semibold text-purple-300">
                Trono Profano (+24 PV/turno para Sombrios)
              </span>
            )}
            {(hoveredTile.fireTurns ?? 0) > 0 && (
              <span className="rounded border border-orange-500/45 bg-orange-950/30 px-1.5 py-0.5 text-[10px] font-semibold text-orange-300">
                Chamas — 6 Fogo/t ({hoveredTile.fireTurns}r)
              </span>
            )}
            {(hoveredTile.sacredBarrierTurns ?? 0) > 0 && (
              <span className="rounded border border-yellow-400/60 bg-yellow-950/40 px-1.5 py-0.5 text-[10px] font-semibold text-yellow-200">
                Escudo Sagrado — Bloqueia 100% Ranged ({hoveredTile.sacredBarrierTurns}t)
              </span>
            )}
            {(hoveredTile.magicNullifyZoneTurns ?? 0) > 0 && (
              <span className="rounded border border-amber-400/70 bg-amber-950/45 px-1.5 py-0.5 text-[10px] font-semibold text-amber-200">
                Escudo Sagrado Mágico — Anula 100% Magias ({hoveredTile.magicNullifyZoneTurns}t)
              </span>
            )}
          </div>
        )}

      {/* Skill Target Forecast */}
      {selectedSkill && skillPreview && (
        <div className="border-t border-[#36281b] pt-2 space-y-1.5">
          <div className="flex items-center justify-between font-bold">
            <span className="text-amber-300">{selectedSkill.name}</span>
            {skillPreview.valid ? (
              <span className="font-mono text-emerald-400 tabular-nums">
                {skillPreview.hitChancePct}% Acerto
              </span>
            ) : (
              <span className="text-rose-400 text-[11px]">Alvo Inválido</span>
            )}
          </div>

          {!skillPreview.valid ? (
            <div className="text-[11px] text-rose-300">
              {skillPreview.reasonIfInvalid}
            </div>
          ) : (
            <>
              {skillPreview.expectedDamageAvg !== undefined && (
                <div className="rounded border border-[#36281b] bg-[#100d0a] px-2 py-1 space-y-0.5 tabular-nums">
                  <div className="flex items-center justify-between gap-2 text-[11px] font-bold">
                    <span className="text-[#d6cbb8]">
                      {selectedSkill.healBase ? 'Cura estimada' : 'Dano líquido esperado'}
                    </span>
                    <span
                      className={`font-mono text-right ${
                        selectedSkill.healBase ? 'text-emerald-300' : 'text-amber-300'
                      }`}
                    >
                      ~{skillPreview.expectedDamageAvg} PV
                      {!selectedSkill.healBase &&
                        skillPreview.expectedDamageMin !== undefined &&
                        skillPreview.expectedDamageMax !== undefined && (
                          <span className="ml-1 text-[10px] text-[#cbbfa9] font-normal">
                            ({skillPreview.expectedDamageMin}–{skillPreview.expectedDamageMax})
                          </span>
                        )}
                    </span>
                  </div>
                  {!selectedSkill.healBase && skillPreview.minFloorApplied && (
                    <div className="text-[10px] font-semibold text-amber-300/90">
                      Mín. 20% garantido (RD limitada)
                    </div>
                  )}
                </div>
              )}

              <div className="flex items-center justify-between text-[11px] text-[#d6cbb8] tabular-nums">
                <span>{skillPreview.expectedDamageText}</span>
                {skillPreview.elementMultiplier !== 1 && (
                  <span
                    className={`font-bold font-mono ${
                      skillPreview.elementMultiplier > 1
                        ? 'text-emerald-400'
                        : 'text-rose-400'
                    }`}
                  >
                    Elem {Math.round(skillPreview.elementMultiplier * 100)}%
                  </span>
                )}
              </div>

              {skillPreview.isFlanking && (
                <div className="flex flex-wrap gap-1">
                  <span className="rounded bg-sky-500/20 px-1.5 py-0.5 text-[10px] font-bold text-sky-300">
                    Flanqueio (-3 ESQ, -4 RD)
                  </span>
                </div>
              )}

              {skillPreview.situationalNotes.length > 0 && (
                <div className="text-[10px] text-[#9f917c] space-y-0.5">
                  {skillPreview.situationalNotes.map((r, i) => (
                    <div key={i}>• {r}</div>
                  ))}
                </div>
              )}

              {skillPreview.synergies.length > 0 && (
                <div className="rounded border border-amber-600/35 bg-amber-950/25 p-1.5 space-y-0.5">
                  <div className="text-[10px] font-bold uppercase text-amber-300">
                    Sinergias &amp; Efeitos
                  </div>
                  {skillPreview.synergies.map((s, i) => (
                    <div key={i} className="text-[11px] text-amber-200">
                      ★ {s}
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
};
