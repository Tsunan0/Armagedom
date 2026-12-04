import React, { useEffect, useState } from 'react';
import { Pin, X } from 'lucide-react';
import { getAuraPhysicalRdBonus } from '../game/combatEngine';
import { MAIN_HAND_WEAPONS, OFF_HAND_ITEMS } from '../game/equipment';
import { MONSTER_FAMILIES, MONSTER_SUBCLASSES } from '../game/monsters';
import { APTITUDE_DEFINITIONS } from '../game/proficiencies';
import { RACE_DEFINITIONS } from '../game/races';
import {
  CombatUnit,
  SkillDefinition,
  SkillPreview,
  TileData,
} from '../game/types';

interface TacticalTooltipProps {
  hoveredTile?: TileData;
  hoveredUnit?: CombatUnit;
  pinnedUnit?: CombatUnit;
  onUnpinUnit?: () => void;
  allUnits: CombatUnit[];
  selectedSkill?: SkillDefinition;
  skillPreview?: SkillPreview;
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
};

function getUnitStatusBadges(unit: CombatUnit): StatusBadgeItem[] {
  const s = unit.status;
  const items: StatusBadgeItem[] = [];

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
  if (s.tauntedByUnitId) {
    items.push({
      id: 'taunt',
      label: 'Provocado',
      badgeClass: 'bg-orange-500/20 text-orange-300 border-orange-500/35',
      description:
        'Provocado pelo Baluarte: é forçado a priorizar quem o provocou nos ataques até o próximo turno.',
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
        'Movimento reduzido pela metade e -3 ESQ. Alvos Lentos podem ser Congelados por ataques glaciais combinados! Teste de VIG (DC 13) tenta remover.',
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
    items.push({
      id: 'blind',
      label: 'Cego (-4 DC)',
      badgeClass: 'bg-purple-500/20 text-purple-300 border-purple-500/35',
      description:
        'Visão comprometida: -4 na DC de ataque e -6 na Esquiva (ESQ). Teste de VIG (DC 13) ao fim do turno tenta curar.',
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
        'Derrubado no chão: sofre -5 ESQ e -4 RD contra ataques corpo a corpo, mas ganha +4 ESQ contra ataques à distância. Levanta ao iniciar o próximo turno.',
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
}) => {
  const activePinned = pinnedUnit && pinnedUnit.alive ? pinnedUnit : undefined;
  const displayUnit = hoveredUnit ?? activePinned;
  const isShowingPinned = Boolean(displayUnit && activePinned && displayUnit.id === activePinned.id);

  const [hoveredStatusId, setHoveredStatusId] = useState<string | null>(null);

  useEffect(() => {
    setHoveredStatusId(null);
  }, [displayUnit?.id]);

  if (!hoveredTile && !displayUnit && !skillPreview) return null;

  const statusBadges = displayUnit ? getUnitStatusBadges(displayUnit) : [];
  const inspectedStatus = statusBadges.find((b) => b.id === hoveredStatusId) ?? null;
  const statPenalty =
    displayUnit && displayUnit.status.statDebuffTurns > 0
      ? displayUnit.status.statDebuffAmount || 2
      : 0;
  const effFor = displayUnit ? Math.max(0, displayUnit.attributes.FOR - statPenalty) : 0;
  const effDex = displayUnit ? Math.max(0, displayUnit.attributes.DEX - statPenalty) : 0;

  return (
    <div
      className={`${
        activePinned ? 'pointer-events-auto' : 'pointer-events-none'
      } fixed top-16 left-3 z-20 w-80 max-w-[calc(100vw-1.5rem)] rounded-xl border border-[#4a3723] bg-[#14100d]/95 p-3 shadow-2xl space-y-2 text-xs`}
    >
      {/* Display Unit Info (Hovered or Pinned) */}
      {displayUnit && (
        <div>
          {isShowingPinned && (
            <div className="flex items-center justify-between gap-2 pb-1.5 mb-1.5 border-b border-[#342619]">
              <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-amber-300">
                <Pin className="w-3 h-3" />
                Painel Fixado
              </span>
              {onUnpinUnit && (
                <button
                  type="button"
                  onClick={onUnpinUnit}
                  title="Fechar painel de status"
                  className="inline-flex items-center gap-1 rounded border border-[#4a3723] bg-[#1f1812] px-1.5 py-0.5 text-[10px] font-semibold text-[#d6cbb8] hover:border-amber-500/60 hover:text-white transition cursor-pointer whitespace-nowrap shrink-0"
                >
                  <X className="w-3 h-3" />
                  Desafixar
                </button>
              )}
            </div>
          )}

          <div className="flex items-center justify-between gap-2">
            <span
              className={`font-display font-bold truncate ${
                displayUnit.team === 'blue' ? 'text-sky-300' : 'text-rose-300'
              }`}
            >
              {displayUnit.name}
            </span>
            <span className="font-mono text-[11px] text-[#e7ded0] tabular-nums shrink-0">
              PV {displayUnit.hp}/{displayUnit.maxHp}
            </span>
          </div>
          <div className="text-[11px] text-[#b7ab98] mt-0.5">
            {displayUnit.isMonster && displayUnit.monsterSubclass
              ? `${MONSTER_FAMILIES[MONSTER_SUBCLASSES[displayUnit.monsterSubclass].familyId].name} · ${MONSTER_SUBCLASSES[displayUnit.monsterSubclass].name}${
                  displayUnit.equippedArmorName ? ` (${displayUnit.equippedArmorName})` : ''
                } · ${displayUnit.element}`
              : `${RACE_DEFINITIONS[displayUnit.race].name} · ${APTITUDE_DEFINITIONS[displayUnit.aptitude ?? 'balanced'].name} · ${MAIN_HAND_WEAPONS[displayUnit.loadout.mainHand].name}${
                  displayUnit.loadout.offHand !== 'none'
                    ? ` + ${OFF_HAND_ITEMS[displayUnit.loadout.offHand].name}`
                    : ''
                } · ${displayUnit.element}`}
          </div>
          <div className="font-mono text-[11px] text-[#e7ded0] tabular-nums mt-0.5">
            RD Fís {Math.max(0, displayUnit.physicalRd + getAuraPhysicalRdBonus(displayUnit, allUnits).total)} · RD Mág {displayUnit.magicRd} · ESQ {displayUnit.baseFlee} · PM {displayUnit.pm}/{displayUnit.maxPm} · PA {displayUnit.pa}
          </div>
          <div className="font-mono text-[10px] text-[#cbbfa9] tabular-nums mt-0.5">
            <span className={statPenalty > 0 ? 'text-fuchsia-300 font-semibold' : ''}>
              FOR {effFor} · DEX {effDex}
            </span>
            {' · '}
            AGI {displayUnit.attributes.AGI} · INT {displayUnit.attributes.INT} · VIG {displayUnit.attributes.VIG}
          </div>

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
                      className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold transition cursor-help ${
                        badge.badgeClass
                      } ${isActiveHover ? 'ring-1 ring-amber-300/80 brightness-110' : ''}`}
                    >
                      {badge.label}
                    </button>
                  );
                })}
              </div>

              {inspectedStatus ? (
                <div className="rounded-lg border border-[#4a3723] bg-[#0e0b09] px-2.5 py-1.5 text-[11px] leading-snug text-[#e7ded0]">
                  <div className="font-bold text-amber-300 mb-0.5">
                    {inspectedStatus.label}
                  </div>
                  <p className="text-[#cbbfa9]">{inspectedStatus.description}</p>
                </div>
              ) : (
                isShowingPinned && (
                  <div className="text-[10px] text-[#8b7d69]">
                    Passe o mouse sobre qualquer status acima para ver o efeito.
                  </div>
                )
              )}
            </div>
          )}
        </div>
      )}

      {/* Hovered Tile Info */}
      {hoveredTile && !hoveredUnit && (
        <div className={displayUnit ? 'border-t border-[#342619] pt-2' : ''}>
          <div className="flex items-center justify-between">
            <span className="font-bold text-[#f7f1e3]">
              {(hoveredTile.tempPillarTurns ?? 0) > 0
                ? 'Pilar de Pedra (Prisão Terrestre)'
                : hoveredTile.destroyed
                  ? 'Destroços Queimados'
                  : OBSTACLE_LABELS[hoveredTile.obstacle].name}
            </span>
            <span className="font-mono text-[10px] text-[#8b7d69] tabular-nums">
              ({hoveredTile.x}, {hoveredTile.z})
            </span>
          </div>
          <p className="text-[11px] text-[#b7ab98] mt-0.5">
            {(hoveredTile.tempPillarTurns ?? 0) > 0
              ? `Obstáculo sólido invocável (${hoveredTile.tempPillarTurns}r) · Bloqueia passagem e Linha de Visão`
              : hoveredTile.destroyed
                ? 'Terreno liberado após explosão.'
                : OBSTACLE_LABELS[hoveredTile.obstacle].info}
          </p>
        </div>
      )}

      {/* Elevation, Ice, Throne & Fire Terrain Tags */}
      {hoveredTile &&
        (hoveredTile.elevation > 0 ||
          hoveredTile.terrainEffect === 'ice' ||
          hoveredTile.terrainEffect === 'profane_throne' ||
          (hoveredTile.fireTurns ?? 0) > 0) && (
          <div className="flex flex-wrap gap-1 pt-0.5">
            {hoveredTile.elevation > 0 && (
              <span className="rounded border border-amber-500/35 bg-amber-950/30 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300">
                Elevação +{hoveredTile.elevation} (+3 ESQ def / +4 Dano atk)
              </span>
            )}
            {hoveredTile.terrainEffect === 'ice' && (
              <span className="rounded border border-cyan-500/35 bg-cyan-950/30 px-1.5 py-0.5 text-[10px] font-semibold text-cyan-300">
                Gelo (Teste AGI 12 ou Caído)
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
