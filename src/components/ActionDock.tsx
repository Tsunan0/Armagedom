import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Compass,
  FlaskConical,
  Footprints,
  RotateCcw,
  RotateCw,
  ShieldPlus,
  SkipForward,
  Swords,
  Zap,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  getAuraPhysicalRdBonus,
  getAvailableMoveTiles,
  getEffectiveSpeed,
} from '../game/combatEngine';
import { getActiveProficiencyCategoriesForLoadout } from '../game/equipment';
import { getUnitSkillsForCombatUnit, MONSTER_SUBCLASSES } from '../game/monsters';
import { APTITUDE_DEFINITIONS, getActiveLevel4Passives } from '../game/proficiencies';
import { RACE_DEFINITIONS } from '../game/races';
import { CombatUnit, ConsumableId } from '../game/types';

export type SelectedActionMode =
  | { type: 'move' }
  | { type: 'skill'; skillId: string }
  | null;

interface ActionDockProps {
  activeUnit?: CombatUnit;
  allUnits: CombatUnit[];
  selectedAction: SelectedActionMode;
  isAnimating: boolean;
  isAutoCombat?: boolean;
  potions?: number;
  antidotes?: number;
  onUseConsumable?: (item: ConsumableId) => void;
  onSelectAction: (mode: SelectedActionMode) => void;
  onEndTurn: () => void;
  onRotateCamera: (dir: 1 | -1) => void;
  onZoomCamera: (delta: number) => void;
  onCenterCamera: () => void;
}

export const ActionDock: React.FC<ActionDockProps> = ({
  activeUnit,
  allUnits,
  selectedAction,
  isAnimating,
  isAutoCombat = false,
  potions = 0,
  antidotes = 0,
  onUseConsumable,
  onSelectAction,
  onEndTurn,
  onRotateCamera,
  onZoomCamera,
  onCenterCamera,
}) => {
  const [collapsed, setCollapsed] = useState(false);

  if (!activeUnit) return null;

  const isPlayerTurn = activeUnit.team === 'blue';
  const unitSkills = getUnitSkillsForCombatUnit(activeUnit);
  const subtitleSource =
    activeUnit.isMonster && activeUnit.monsterSubclass
      ? MONSTER_SUBCLASSES[activeUnit.monsterSubclass].name
      : `${APTITUDE_DEFINITIONS[activeUnit.aptitude ?? 'balanced'].name} · ${RACE_DEFINITIONS[activeUnit.race].name}`;

  const activePassives = activeUnit.isMonster
    ? []
    : getActiveLevel4Passives(
        getActiveProficiencyCategoriesForLoadout(activeUnit.loadout),
        activeUnit.proficiencies,
      );

  const auraRd = getAuraPhysicalRdBonus(activeUnit, allUnits);
  const totalPhysRd = Math.max(0, activeUnit.physicalRd + auraRd.total);
  const availableMove = getAvailableMoveTiles(activeUnit);
  const maxStep = getEffectiveSpeed(activeUnit);
  const isIncapacitated =
    activeUnit.status.stunnedTurns > 0 ||
    activeUnit.status.paralyzedTurns > 0 ||
    activeUnit.status.petrifiedTurns > 0;
  const statPenalty =
    activeUnit.status.statDebuffTurns > 0
      ? activeUnit.status.statDebuffAmount || 2
      : 0;
  const effFor = Math.max(0, activeUnit.attributes.FOR - statPenalty);
  const effDex = Math.max(0, activeUnit.attributes.DEX - statPenalty);

  return (
    <div className="pointer-events-none fixed bottom-4 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center max-w-[96vw]">
      {/* Collapse Toggle Tab */}
      <button
        onClick={() => setCollapsed((c) => !c)}
        className="pointer-events-auto flex items-center gap-1.5 rounded-t-lg border border-b-0 border-[#4a3723] bg-[#14100d]/94 px-3 py-1 text-[11px] font-semibold text-[#d6cbb8] hover:text-[#f7f1e3] transition cursor-pointer whitespace-nowrap"
      >
        {collapsed ? (
          <>
            <ChevronUp className="w-3.5 h-3.5 text-amber-400" />
            Mostrar Ações ({activeUnit.name})
          </>
        ) : (
          <>
            <ChevronDown className="w-3.5 h-3.5 text-[#9f917c]" />
            Ocultar Barra
          </>
        )}
      </button>

      {!collapsed && (
        <div className="pointer-events-auto rounded-xl border border-[#4a3723] bg-[#14100d]/96 px-4 py-3 shadow-2xl">
          <div className="flex flex-wrap items-center gap-4">
            {/* Unit Summary + PA / PM Economy */}
            <div className="min-w-[230px] border-r border-[#36281b] pr-4">
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`font-display text-sm font-bold ${
                    isPlayerTurn ? 'text-sky-300' : 'text-rose-300'
                  }`}
                >
                  {activeUnit.name}
                </span>
                <span className="font-mono text-[10px] font-bold tabular-nums text-[#e7ded0]">
                  RD {totalPhysRd}/{activeUnit.magicRd} · ESQ {activeUnit.baseFlee}
                </span>
              </div>
              <div className="text-[11px] text-[#b7ab98] tabular-nums mt-0.5">
                {subtitleSource} · {activeUnit.element} · PV {activeUnit.hp}/{activeUnit.maxHp}
              </div>
              <div className="font-mono text-[10px] text-[#cbbfa9] tabular-nums mt-0.5">
                <span className={statPenalty > 0 ? 'text-fuchsia-300 font-semibold' : ''}>
                  FOR {effFor} · DEX {effDex}
                </span>
                {' · '}
                AGI {activeUnit.attributes.AGI} · INT {activeUnit.attributes.INT} · VIG {activeUnit.attributes.VIG}
              </div>

              {activePassives.length > 0 && (
                <div className="mt-1 text-[10px] text-amber-300/90 truncate max-w-[230px]">
                  Passiva: {activePassives.map((p) => p.name).join(' · ')}
                </div>
              )}

              {/* PA & PM Indicators */}
              <div className="mt-2 flex items-center gap-1.5 text-[10px] font-mono font-semibold tabular-nums">
                <span
                  className={`rounded px-1.5 py-0.5 border ${
                    activeUnit.pa > 0
                      ? 'border-amber-500/50 bg-amber-950/40 text-amber-300'
                      : 'border-[#2e2217] bg-[#100d0a] text-[#6d5f4d]'
                  }`}
                >
                  PA: {activeUnit.pa}/{activeUnit.maxPa}
                </span>
                <span
                  className={`rounded px-1.5 py-0.5 border ${
                    activeUnit.pm > 0
                      ? 'border-sky-500/50 bg-sky-950/35 text-sky-300'
                      : 'border-[#2e2217] bg-[#100d0a] text-[#6d5f4d]'
                  }`}
                >
                  PM: {activeUnit.pm}/{activeUnit.maxPm}
                </span>
                {activeUnit.freeMoveAvailable ? (
                  <span className="rounded px-1.5 py-0.5 border border-emerald-500/45 bg-emerald-950/35 text-emerald-300">
                    Mov: Livre
                  </span>
                ) : activeUnit.moveTilesLeft > 0 ? (
                  <span className="rounded px-1.5 py-0.5 border border-cyan-500/45 bg-cyan-950/35 text-cyan-300">
                    +{activeUnit.moveTilesLeft} mov
                  </span>
                ) : (
                  <span className="rounded px-1.5 py-0.5 border border-[#2e2217] bg-[#100d0a] text-[#6d5f4d]">
                    Mov: Usado
                  </span>
                )}
              </div>
            </div>

            {/* Action Buttons */}
            {isPlayerTurn && !isAutoCombat ? (
              <div className="flex flex-wrap items-center gap-2">
                {/* Move Button */}
                <button
                  onClick={() =>
                    onSelectAction(
                      selectedAction?.type === 'move' ? null : { type: 'move' },
                    )
                  }
                  disabled={availableMove <= 0 || isAnimating || isIncapacitated}
                  title={
                    activeUnit.freeMoveAvailable
                      ? `Mover até ${availableMove} caselas (1 caminhada gratuita por turno, 0 PA)`
                      : activeUnit.moveTilesLeft > 0
                        ? `Mover até ${availableMove} caselas (ação de movimento liberada)`
                        : 'Caminhada do turno já utilizada (use Correr se disponível)'
                  }
                  className={`flex flex-col items-start rounded-lg border px-3 py-1.5 text-left transition cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed whitespace-nowrap shrink-0 ${
                    selectedAction?.type === 'move'
                      ? 'border-sky-400 bg-sky-500/20 text-white'
                      : 'border-[#4a3723] bg-[#1b1511] text-[#f4efe6] hover:border-amber-500/60'
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-xs font-bold">
                    <Footprints className="w-3.5 h-3.5 text-sky-300" />
                    Mover
                  </div>
                  <span className="text-[10px] font-mono text-[#b7ab98] tabular-nums">
                    {activeUnit.freeMoveAvailable
                      ? `${availableMove} cas · Grátis (1x) · [M]`
                      : activeUnit.moveTilesLeft > 0
                        ? `${availableMove} cas · Extra · [M]`
                        : `0/${maxStep} cas · Usado · [M]`}
                  </span>
                </button>

                {/* Dynamic Proficiency or Monster Skills */}
                {unitSkills.map((skill, idx) => {
                  const cd = activeUnit.cooldowns[skill.id] ?? 0;
                  const enoughPa = activeUnit.pa >= skill.paCost;
                  const enoughPm = activeUnit.pm >= skill.pmCost;
                  const fearBlocked =
                    skill.paCost === 2 && activeUnit.status.fearedTurns > 0;
                  const sprintBlocked =
                    Boolean(skill.grantsFullMove) &&
                    (availableMove > 0 || activeUnit.status.rootedTurns > 0);
                  const disabled =
                    !enoughPa ||
                    !enoughPm ||
                    fearBlocked ||
                    sprintBlocked ||
                    cd > 0 ||
                    isAnimating ||
                    isIncapacitated;
                  const isSelected =
                    selectedAction?.type === 'skill' &&
                    selectedAction.skillId === skill.id;
                  const isTwoPa = skill.paCost === 2;
                  const isSprint = Boolean(skill.grantsFullMove);

                  return (
                    <button
                      key={skill.id}
                      onClick={() =>
                        onSelectAction(
                          isSelected ? null : { type: 'skill', skillId: skill.id },
                        )
                      }
                      disabled={disabled}
                      title={
                        isSprint && availableMove > 0
                          ? `Você ainda possui movimento disponível neste turno — use Mover primeiro.\n${skill.description}`
                          : `${skill.description}\nSinergia: ${skill.synergyHint}`
                      }
                      className={`flex flex-col items-start rounded-lg border px-3 py-1.5 text-left transition cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed whitespace-nowrap shrink-0 ${
                        isSelected
                          ? isTwoPa
                            ? 'border-rose-400 bg-rose-500/22 text-white'
                            : 'border-amber-400 bg-amber-500/22 text-white'
                          : 'border-[#4a3723] bg-[#1b1511] text-[#f4efe6] hover:border-amber-500/60'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 text-xs font-bold">
                        {isSprint ? (
                          <Zap className="w-3.5 h-3.5 text-sky-400" />
                        ) : (
                          <Swords
                            className={`w-3.5 h-3.5 ${
                              isTwoPa ? 'text-rose-400' : 'text-amber-400'
                            }`}
                          />
                        )}
                        {skill.name}
                      </div>
                      <span className="text-[10px] font-mono text-[#b7ab98] tabular-nums">
                        {cd > 0
                          ? `Recarga: ${cd}t`
                          : fearBlocked
                            ? 'Medo (bloq. 2PA)'
                            : isSprint && availableMove > 0
                              ? 'Mov. já disp.'
                              : `${skill.paCost} PA${
                                  skill.pmCost > 0 ? ` · ${skill.pmCost} PM` : ''
                                }${idx < 9 ? ` · [${idx + 1}]` : ''}`}
                      </span>
                    </button>
                  );
                })}

                {/* Quick-Belt Consumables (0 PA, max 1 per turn in Run Mode) */}
                {onUseConsumable && (potions > 0 || antidotes > 0) && (
                  <div className="flex items-center gap-1.5 border-l border-[#36281b] pl-2">
                    {potions > 0 && (
                      <button
                        onClick={() => onUseConsumable('potion')}
                        disabled={
                          isAnimating ||
                          isIncapacitated ||
                          Boolean(activeUnit.usedConsumableThisTurn) ||
                          activeUnit.hp >= activeUnit.maxHp
                        }
                        title="Poção de Cura: +36 PV imediatos (0 PA, 1/turno)"
                        className="flex flex-col items-start rounded-lg border border-emerald-500/45 bg-emerald-950/30 px-2.5 py-1.5 text-left text-[#f4efe6] hover:bg-emerald-900/40 disabled:opacity-35 transition cursor-pointer disabled:cursor-not-allowed whitespace-nowrap shrink-0"
                      >
                        <div className="flex items-center gap-1 text-[11px] font-bold text-emerald-300">
                          <FlaskConical className="w-3.5 h-3.5" />
                          Poção ({potions})
                        </div>
                        <span className="text-[10px] font-mono text-[#b7ab98] tabular-nums">
                          +36 PV · 0 PA
                        </span>
                      </button>
                    )}
                    {antidotes > 0 && (
                      <button
                        onClick={() => onUseConsumable('antidote')}
                        disabled={
                          isAnimating ||
                          isIncapacitated ||
                          Boolean(activeUnit.usedConsumableThisTurn) ||
                          (activeUnit.status.poisonTurns === 0 &&
                            activeUnit.status.bleedTurns === 0 &&
                            activeUnit.status.burnTurns === 0)
                        }
                        title="Antídoto: remove Veneno, Sangramento e Queimadura (0 PA, 1/turno)"
                        className="flex flex-col items-start rounded-lg border border-teal-500/45 bg-teal-950/30 px-2.5 py-1.5 text-left text-[#f4efe6] hover:bg-teal-900/40 disabled:opacity-35 transition cursor-pointer disabled:cursor-not-allowed whitespace-nowrap shrink-0"
                      >
                        <div className="flex items-center gap-1 text-[11px] font-bold text-teal-300">
                          <ShieldPlus className="w-3.5 h-3.5" />
                          Antídoto ({antidotes})
                        </div>
                        <span className="text-[10px] font-mono text-[#b7ab98] tabular-nums">
                          Purificar · 0 PA
                        </span>
                      </button>
                    )}
                  </div>
                )}

                {/* End Turn Button */}
                <button
                  onClick={onEndTurn}
                  disabled={isAnimating}
                  className="ml-1 flex items-center gap-1.5 rounded-lg border border-emerald-600/50 bg-emerald-950/35 px-3.5 py-2.5 text-xs font-bold text-emerald-300 hover:bg-emerald-900/45 disabled:opacity-40 transition cursor-pointer whitespace-nowrap shrink-0"
                >
                  <SkipForward className="w-4 h-4" />
                  Encerrar Turno
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-3 px-2 py-1">
                <div
                  className={`text-xs font-semibold ${
                    isAutoCombat && isPlayerTurn ? 'text-sky-300' : 'text-amber-300'
                  }`}
                >
                  {isAutoCombat
                    ? `Combate Automático — IA ${isPlayerTurn ? 'Azul' : 'Vermelha'} em ação...`
                    : 'Turno da Hoste Vermelha — Executando manobra...'}
                </div>
              </div>
            )}

            {/* Compact Camera Controls */}
            <div className="flex items-center gap-1 border-l border-[#36281b] pl-3">
              <button
                onClick={() => onRotateCamera(-1)}
                title="Girar Câmera Esquerda (Q)"
                className="rounded border border-[#4a3723] bg-[#1b1511] p-1.5 text-[#d6cbb8] hover:text-white cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => onRotateCamera(1)}
                title="Girar Câmera Direita (E)"
                className="rounded border border-[#4a3723] bg-[#1b1511] p-1.5 text-[#d6cbb8] hover:text-white cursor-pointer"
              >
                <RotateCw className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => onZoomCamera(0.18)}
                title="Aproximar"
                className="rounded border border-[#4a3723] bg-[#1b1511] p-1.5 text-[#d6cbb8] hover:text-white cursor-pointer"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => onZoomCamera(-0.18)}
                title="Afastar"
                className="rounded border border-[#4a3723] bg-[#1b1511] p-1.5 text-[#d6cbb8] hover:text-white cursor-pointer"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={onCenterCamera}
                title="Centralizar Câmera (C)"
                className="rounded border border-[#4a3723] bg-[#1b1511] p-1.5 text-[#d6cbb8] hover:text-white cursor-pointer"
              >
                <Compass className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
