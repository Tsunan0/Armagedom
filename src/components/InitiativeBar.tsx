import React, { useLayoutEffect, useRef, useState } from 'react';
import {
  Bot,
  Gamepad2,
  RotateCcw,
  ScrollText,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { MONSTER_SUBCLASSES } from '../game/monsters';
import { PROFESSION_DEFINITIONS, resolveProfessionId } from '../game/professions';
import { RACE_DEFINITIONS } from '../game/races';
import { CombatUnit } from '../game/types';
import { ArchetypeIcon } from './SetupOverlay';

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
  autoAiMode?: boolean;
  onFocusUnit: (unit: CombatUnit) => void;
  onToggleMute: () => void;
  onToggleLog: () => void;
  onToggleAutoAi?: () => void;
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
  autoAiMode = false,
  onFocusUnit,
  onToggleMute,
  onToggleLog,
  onToggleAutoAi,
  onReturnToSetup,
}) => {
  const orderedUnits = initiativeOrder
    .map((id) => units.find((u) => u.id === id))
    .filter((u): u is CombatUnit => Boolean(u && u.alive));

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
    const activeUnit = orderedUnits.find((u) => u.id === activeUnitId);
    if (!iconEl || !activeUnit) {
      setArrowPos(null);
      return;
    }
    const outerRect = outerRef.current.getBoundingClientRect();
    const iconRect = iconEl.getBoundingClientRect();
    const centerLeft = iconRect.left - outerRect.left + iconRect.width / 2;
    setArrowPos({ left: centerLeft, team: activeUnit.team });
  };

  useLayoutEffect(() => {
    updateArrowPos();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeUnitId, orderedUnits.length]);

  return (
    <div className="pointer-events-none fixed top-3 left-3 right-3 z-20 flex items-start justify-between gap-3">
      {/* Top-Left Round & Run Label + Return */}
      <div className="pointer-events-auto flex items-center gap-2 rounded-lg border border-[#4a3723] bg-[#14100d]/94 px-3 py-1.5 shadow-lg">
        {runLabel && (
          <>
            <span className="font-mono text-xs font-bold text-amber-300 tabular-nums whitespace-nowrap">
              {runLabel}
            </span>
            <span className="h-3.5 w-px bg-[#3a2b1d]" />
          </>
        )}
        <span className="font-display text-xs font-bold tracking-wider text-[#f4efe6] tabular-nums whitespace-nowrap">
          RODADA {round}
        </span>
        <span className="h-3.5 w-px bg-[#3a2b1d]" />
        <button
          onClick={onReturnToSetup}
          title="Voltar à Taverna / Configuração"
          className="flex items-center gap-1 text-xs font-semibold text-[#d6cbb8] hover:text-amber-300 transition cursor-pointer whitespace-nowrap shrink-0"
        >
          <RotateCcw className="w-3.5 h-3.5 text-amber-400" />
          Menu
        </button>
      </div>

      {/* Top-Center Initiative Queue */}
      <div
        ref={outerRef}
        className="pointer-events-auto relative rounded-lg border border-[#4a3723] bg-[#14100d]/94 px-2.5 pt-1.5 pb-3.5 shadow-lg"
      >
        <div
          ref={stripRef}
          onScroll={updateArrowPos}
          className="flex items-center gap-1.5 overflow-x-auto max-w-[60vw] tactical-scroll"
        >
          <span className="text-[10px] font-bold uppercase tracking-wider text-[#9f917c] px-1 shrink-0">
            Iniciativa
          </span>
          {orderedUnits.map((u) => {
            const isActive = u.id === activeUnitId;
            const isPinned = u.id === pinnedUnitId;
            const isBlue = u.team === 'blue';
            const hpPct = Math.max(0, Math.round((u.hp / u.maxHp) * 100));
            const profId = resolveProfessionId(u.profession);
            const subtitle =
              u.isMonster && u.monsterSubclass
                ? MONSTER_SUBCLASSES[u.monsterSubclass].name
                : `${PROFESSION_DEFINITIONS[profId].name} · ${RACE_DEFINITIONS[u.race]?.name ?? 'Humano'}`;
            return (
              <button
                key={u.id}
                onClick={() => onFocusUnit(u)}
                title={`${u.name} (${subtitle}) · Ini ${u.initiative} · PV ${u.hp}/${u.maxHp} · PM ${u.pm}/${u.maxPm} (Clique para fixar status)`}
                className={`flex items-center gap-1.5 rounded-md border px-2 py-1 text-left transition shrink-0 cursor-pointer ${
                  isActive
                    ? isBlue
                      ? 'border-sky-400 bg-sky-950/45 text-white'
                      : 'border-amber-400 bg-amber-950/45 text-white'
                    : isPinned
                      ? 'border-amber-400/80 bg-[#231b13] text-amber-100'
                      : 'border-[#36281b] bg-[#1a1410] text-[#d6cbb8] hover:border-[#5e4730]'
                } ${isPinned && isActive ? 'ring-1 ring-amber-300/80' : ''}`}
              >
                <span
                  ref={(el) => {
                    iconRefs.current[u.id] = el;
                  }}
                  className={isBlue ? 'text-sky-300' : 'text-rose-400'}
                >
                  <ArchetypeIcon
                    classId={u.unitClass}
                    aptitude={profId}
                    className="w-3 h-3"
                  />
                </span>
                <div className="min-w-[54px]">
                  <div className="flex items-center justify-between gap-1 text-[10px] font-semibold leading-none">
                    <span className="truncate max-w-[70px]">
                      {u.name.replace(' (Azul)', '').replace(' (Vermelho)', '')}
                    </span>
                    <span className="font-mono text-[#9f917c] tabular-nums">
                      {u.initiative}
                    </span>
                  </div>
                  <div className="mt-1 h-1 w-full rounded-full bg-[#2a2017] overflow-hidden">
                    <div
                      className={`h-full ${isBlue ? 'bg-sky-400' : 'bg-rose-500'}`}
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
              className={
                arrowPos.team === 'blue' ? 'text-sky-400' : 'text-amber-400'
              }
            >
              <polygon points="6,0 12,8 0,8" fill="currentColor" />
            </svg>
          </div>
        )}
      </div>

      {/* Top-Right Manual/Auto Toggle, Audio & Log Controls */}
      <div className="pointer-events-auto flex items-center gap-2 rounded-lg border border-[#4a3723] bg-[#14100d]/94 px-2.5 py-1.5 shadow-lg">
        {showAutoToggle && onToggleAutoAi && (
          <>
            <button
              onClick={onToggleAutoAi}
              title={
                autoAiMode
                  ? 'Modo Automático: a IA está comandando seu time — clique para voltar a Manual'
                  : 'Modo Manual: você comanda seu time — clique para ativar IA Automática no time azul'
              }
              className={`flex items-center gap-1.5 rounded px-2.5 py-0.5 text-xs font-bold border transition cursor-pointer whitespace-nowrap shrink-0 ${
                autoAiMode
                  ? 'border-amber-500/60 bg-amber-600/25 text-amber-200 hover:bg-amber-600/35'
                  : 'border-sky-500/45 bg-sky-950/40 text-sky-200 hover:bg-sky-900/50'
              }`}
            >
              {autoAiMode ? (
                <>
                  <Bot className="w-3.5 h-3.5 text-amber-300" />
                  AUTOMÁTICO
                </>
              ) : (
                <>
                  <Gamepad2 className="w-3.5 h-3.5 text-sky-300" />
                  MANUAL
                </>
              )}
            </button>
            <span className="h-3.5 w-px bg-[#3a2b1d]" />
          </>
        )}
        <button
          onClick={onToggleLog}
          className={`flex items-center gap-1.5 rounded px-2 py-0.5 text-xs font-semibold transition cursor-pointer whitespace-nowrap shrink-0 ${
            showLog
              ? 'bg-amber-600/25 text-amber-300'
              : 'text-[#d6cbb8] hover:text-white'
          }`}
        >
          <ScrollText className="w-3.5 h-3.5" />
          Crônica
        </button>
        <span className="h-3.5 w-px bg-[#3a2b1d]" />
        <button
          onClick={onToggleMute}
          title={muted ? 'Ativar Efeitos Sonoros' : 'Silenciar Efeitos Sonoros'}
          className="text-[#d6cbb8] hover:text-white transition cursor-pointer shrink-0"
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
