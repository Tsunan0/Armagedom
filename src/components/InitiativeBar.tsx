import React, { useLayoutEffect, useRef, useState } from 'react';
import {
  Bot,
  RotateCcw,
  ScrollText,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  AI_PERSONAS,
  AiPersonaId,
  getDefaultPersonaForUnit,
} from '../game/aiPersonas';
import { MONSTER_SUBCLASSES } from '../game/monsters';
import { PROFESSION_DEFINITIONS, resolveProfessionId } from '../game/professions';
import { RACE_DEFINITIONS } from '../game/races';
import { CombatUnit } from '../game/types';
import { AutoPersonaDropdown } from './AutoPersonaDropdown';
import { UnitAvatarFrame } from './SpriteVisuals';

interface InitiativeBarProps {
  round: number;
  runLabel?: string | null;
  units: CombatUnit[];
  initiativeOrder: string[];
  activeUnitId?: string;
  pinnedUnitId?: string | null;
  muted: boolean;
  showLog: boolean;
  showAutoToggle?: boolean;
  unitAutoPersonas?: Record<string, AiPersonaId>;
  unitAutoPersonaTargets?: Record<string, string>;
  onFocusUnit: (unit: CombatUnit) => void;
  onToggleMute: () => void;
  onToggleLog: () => void;
  onAutoMenuOpenChange?: (open: boolean) => void;
  onSelectUnitAutoPersona?: (
    unitId: string,
    personaId: AiPersonaId,
    targetAllyId?: string | null,
  ) => void;
  onDisableUnitAuto?: (unitId: string) => void;
  onReturnToSetup: () => void;
}

export const InitiativeBar: React.FC<InitiativeBarProps> = ({
  round,
  runLabel,
  units,
  initiativeOrder,
  activeUnitId,
  pinnedUnitId,
  muted,
  showLog,
  showAutoToggle = false,
  unitAutoPersonas = {},
  unitAutoPersonaTargets = {},
  onFocusUnit,
  onToggleMute,
  onToggleLog,
  onAutoMenuOpenChange,
  onSelectUnitAutoPersona,
  onDisableUnitAuto,
  onReturnToSetup,
}) => {
  const orderedUnits = initiativeOrder
    .map((id) => units.find((u) => u.id === id))
    .filter((u): u is CombatUnit => Boolean(u && u.alive));

  const activeUnit = orderedUnits.find((u) => u.id === activeUnitId);
  const pinnedUnit = pinnedUnitId
    ? orderedUnits.find((u) => u.id === pinnedUnitId)
    : undefined;
  const aiTargetUnit =
    pinnedUnit && pinnedUnit.team === 'blue' && !pinnedUnit.isEscortNpc
      ? pinnedUnit
      : activeUnit && activeUnit.team === 'blue' && !activeUnit.isEscortNpc
        ? activeUnit
        : undefined;
  const canConfigureActiveAuto = Boolean(
    showAutoToggle &&
      aiTargetUnit &&
      onSelectUnitAutoPersona,
  );
  const activeUnitPersonaId =
    aiTargetUnit && canConfigureActiveAuto ? unitAutoPersonas[aiTargetUnit.id] : undefined;
  const activeUnitTargetAllyId =
    aiTargetUnit && canConfigureActiveAuto
      ? (unitAutoPersonaTargets[aiTargetUnit.id] ?? null)
      : null;
  const allyCandidates = aiTargetUnit
    ? units
        .filter((u) => u.team === 'blue' && !u.isEscortNpc && u.id !== aiTargetUnit.id)
        .map((u) => ({
          id: u.id,
          name: u.name.replace(' (Azul)', '').replace(' (Vermelho)', ''),
          professionName: PROFESSION_DEFINITIONS[resolveProfessionId(u.profession)].name,
          isDefeated: !u.alive,
        }))
    : [];
  const recommendedPersonaId = aiTargetUnit
    ? getDefaultPersonaForUnit(aiTargetUnit)
    : undefined;

  const outerRef = useRef<HTMLDivElement>(null);
  const stripRef = useRef<HTMLDivElement>(null);
  const iconRefs = useRef<Record<string, HTMLSpanElement | null>>({});
  const [arrowPos, setArrowPos] = useState<{ left: number; team: 'blue' | 'red' } | null>(
    null,
  );

  const updateArrowPos = () => {
    if (!activeUnitId || !outerRef.current) {
      setArrowPos(null);
      return;
    }
    const iconEl = iconRefs.current[activeUnitId];
    const current = orderedUnits.find((u) => u.id === activeUnitId);
    if (!iconEl || !current) {
      setArrowPos(null);
      return;
    }
    const outerRect = outerRef.current.getBoundingClientRect();
    const iconRect = iconEl.getBoundingClientRect();
    const centerLeft = iconRect.left - outerRect.left + iconRect.width / 2;
    setArrowPos({ left: centerLeft, team: current.team });
  };

  useLayoutEffect(() => {
    updateArrowPos();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeUnitId, orderedUnits.length]);

  const activeUnitCleanName = aiTargetUnit
    ? aiTargetUnit.name.replace(' (Azul)', '').replace(' (Vermelho)', '')
    : '';
  const activeProfName = aiTargetUnit
    ? PROFESSION_DEFINITIONS[resolveProfessionId(aiTargetUnit.profession)].name
    : '';

  return (
    <div className="pointer-events-none fixed top-3 left-3 right-3 z-20 flex items-start justify-between gap-3">
      {/* Top-Left Round & Run Label + Return */}
      <div className="pointer-events-auto ro-hud-bar flex items-center gap-2 rounded-xl px-3 py-1.5">
        {runLabel && (
          <>
            <span className="font-mono text-xs font-bold text-[#f4cc6c] tabular-nums whitespace-nowrap">
              {runLabel}
            </span>
            <span className="h-3.5 w-px bg-[#2b446e]" />
          </>
        )}
        <span className="font-display text-xs font-bold tracking-wider text-[#f4f7ff] tabular-nums whitespace-nowrap">
          RODADA {round}
        </span>
        <span className="h-3.5 w-px bg-[#2b446e]" />
        <button
          onClick={onReturnToSetup}
          title="Voltar à Taverna / Configuração"
          className="flex items-center gap-1 text-xs font-semibold text-[#cfe0f8] hover:text-[#f4cc6c] transition cursor-pointer whitespace-nowrap shrink-0"
        >
          <RotateCcw className="w-3.5 h-3.5 text-[#f4cc6c]" />
          Menu
        </button>
      </div>

      {/* Top-Center Initiative Queue */}
      <div
        ref={outerRef}
        className="pointer-events-auto ro-hud-bar relative rounded-xl px-2.5 pt-1.5 pb-3.5"
      >
        <div
          ref={stripRef}
          onScroll={updateArrowPos}
          className="flex items-center gap-1.5 overflow-x-auto max-w-[56vw] tactical-scroll"
        >
          <span className="text-[10px] font-bold uppercase tracking-wider text-[#8ca6cf] px-1 shrink-0">
            Iniciativa
          </span>
          {orderedUnits.map((u) => {
            const isActive = u.id === activeUnitId;
            const isPinned = u.id === pinnedUnitId;
            const isBlue = u.team === 'blue';
            const hpPct = Math.max(0, Math.round((u.hp / u.maxHp) * 100));
            const profId = resolveProfessionId(u.profession);
            const assignedPersonaId = isBlue ? unitAutoPersonas[u.id] : undefined;
            const assignedPersona = assignedPersonaId
              ? AI_PERSONAS[assignedPersonaId]
              : undefined;
            const monsterSub =
              u.isMonster && u.monsterSubclass
                ? MONSTER_SUBCLASSES[u.monsterSubclass]
                : undefined;
            const subtitle = monsterSub
              ? monsterSub.name
              : `${PROFESSION_DEFINITIONS[profId].name} · ${RACE_DEFINITIONS[u.race]?.name ?? 'Humano'}`;
            const personaNote = assignedPersona
              ? ` · Automático: ${assignedPersona.name}`
              : '';
            return (
              <button
                key={u.id}
                onClick={() => onFocusUnit(u)}
                title={`${u.name} (${subtitle}) · Ini ${u.initiative} · PV ${u.hp}/${u.maxHp} · PM ${u.pm}/${u.maxPm}${personaNote} (Clique para fixar status)`}
                className={`flex items-center gap-1.5 rounded-lg border px-1.5 py-1 text-left transition shrink-0 cursor-pointer ${
                  isActive
                    ? isBlue
                      ? 'border-[#f4cc6c] bg-[#1a3461] text-white shadow-[0_0_10px_rgba(244,204,108,0.28)]'
                      : 'border-[#f4cc6c] bg-[#421c2c] text-white shadow-[0_0_10px_rgba(244,204,108,0.28)]'
                    : isPinned
                      ? 'border-amber-300/80 bg-[#1c2e50] text-amber-100'
                      : 'border-[#29416a] bg-[#111f37] text-[#cfe0f8] hover:border-[#4b72ad]'
                } ${isPinned && isActive ? 'ring-1 ring-[#f4cc6c]' : ''}`}
              >
                <span
                  ref={(el) => {
                    iconRefs.current[u.id] = el;
                  }}
                  className="shrink-0"
                >
                  <UnitAvatarFrame
                    isMonster={u.isMonster}
                    profession={profId}
                    gender={u.gender}
                    headSpriteId={u.headSpriteId}
                    monsterSubclass={u.monsterSubclass}
                    team={u.team}
                    size="xs"
                    active={isActive}
                    isBoss={Boolean(monsterSub?.isBoss)}
                    name={u.name}
                  />
                </span>
                <div className="min-w-[54px]">
                  <div className="flex items-center justify-between gap-1 text-[10px] font-semibold leading-none">
                    <span className="truncate max-w-[70px]">
                      {u.name.replace(' (Azul)', '').replace(' (Vermelho)', '')}
                    </span>
                    <span className="flex items-center gap-0.5 font-mono text-[#9eb6db] tabular-nums">
                      {assignedPersona && (
                        <Bot className="w-2.5 h-2.5 text-[#f4cc6c] shrink-0" />
                      )}
                      {u.initiative}
                    </span>
                  </div>
                  <div className="mt-1 h-1.5 w-full rounded-full bg-[#0a1324] overflow-hidden border border-[#24395e]">
                    <div
                      className={`h-full transition-all ${
                        isBlue
                          ? 'bg-gradient-to-r from-emerald-500 to-sky-400'
                          : 'bg-gradient-to-r from-rose-600 to-rose-400'
                      }`}
                      style={{ width: `${hpPct}%` }}
                    />
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Sliding Turn Arrow */}
        {arrowPos && (
          <div
            aria-hidden="true"
            style={{ transform: `translateX(${arrowPos.left}px) translateX(-50%)` }}
            className="pointer-events-none absolute bottom-1 left-0 transition-transform duration-300 ease-out"
          >
            <svg
              width="12"
              height="8"
              viewBox="0 0 12 8"
              className="text-[#f4cc6c]"
            >
              <polygon points="6,0 12,8 0,8" fill="currentColor" />
            </svg>
          </div>
        )}
      </div>

      {/* Top-Right Per-Character Auto Persona Dropdown, Audio & Log Controls */}
      <div className="pointer-events-auto ro-hud-bar flex items-center gap-2 rounded-xl px-2.5 py-1.5">
        {showAutoToggle && (
          <>
            <AutoPersonaDropdown
              heroName={activeUnitCleanName}
              professionName={activeProfName}
              selectedPersonaId={activeUnitPersonaId}
              selectedTargetAllyId={activeUnitTargetAllyId}
              allyCandidates={allyCandidates}
              recommendedPersonaId={recommendedPersonaId}
              disabled={!canConfigureActiveAuto}
              disabledTitle="Clique em um personagem aliado para configurar sua IA a qualquer momento"
              resetKey={aiTargetUnit?.id}
              onOpenChange={onAutoMenuOpenChange}
              onSelectPersona={(personaId, targetAllyId) => {
                if (aiTargetUnit) {
                  onSelectUnitAutoPersona?.(aiTargetUnit.id, personaId, targetAllyId);
                }
              }}
              onDisableAuto={
                aiTargetUnit && onDisableUnitAuto
                  ? () => onDisableUnitAuto(aiTargetUnit.id)
                  : undefined
              }
            />
            <span className="h-3.5 w-px bg-[#2b446e]" />
          </>
        )}
        <button
          onClick={onToggleLog}
          className={`flex items-center gap-1.5 rounded px-2 py-0.5 text-xs font-semibold transition cursor-pointer whitespace-nowrap shrink-0 ${
            showLog
              ? 'bg-[#2a4576] text-[#f4cc6c]'
              : 'text-[#cfe0f8] hover:text-white'
          }`}
        >
          <ScrollText className="w-3.5 h-3.5" />
          Crônica
        </button>
        <span className="h-3.5 w-px bg-[#2b446e]" />
        <button
          onClick={onToggleMute}
          title={muted ? 'Ativar Efeitos Sonoros' : 'Silenciar Efeitos Sonoros'}
          className="text-[#cfe0f8] hover:text-white transition cursor-pointer shrink-0"
        >
          {muted ? (
            <VolumeX className="w-4 h-4 text-rose-400" />
          ) : (
            <Volume2 className="w-4 h-4 text-emerald-400" />
          )}
        </button>
      </div>
    </div>
  );
};
