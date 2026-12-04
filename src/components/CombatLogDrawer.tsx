import React, { useEffect, useRef, useState } from 'react';
import { ChevronRight, Filter, ScrollText, X } from 'lucide-react';
import { CombatLogEntry } from '../game/types';

interface CombatLogDrawerProps {
  logs: CombatLogEntry[];
  open: boolean;
  onClose: () => void;
}

type LogFilter = 'all' | 'damage' | 'synergy' | 'system';

export const CombatLogDrawer: React.FC<CombatLogDrawerProps> = ({
  logs,
  open,
  onClose,
}) => {
  const [filter, setFilter] = useState<LogFilter>('all');
  const scrollRef = useRef<HTMLDivElement>(null);

  const filtered = logs.filter((entry) => {
    if (filter === 'all') return true;
    if (filter === 'damage') return entry.category === 'damage' || entry.category === 'heal';
    if (filter === 'synergy') {
      return (
        entry.category === 'synergy' ||
        (entry.synergiesTriggered && entry.synergiesTriggered.length > 0)
      );
    }
    return entry.category === 'system' || entry.category === 'move';
  });

  useEffect(() => {
    if (open && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [filtered.length, open]);

  if (!open) return null;

  return (
    <div className="pointer-events-auto fixed top-16 right-3 bottom-28 z-20 w-[340px] max-w-[92vw] flex flex-col rounded-xl border border-[#4a3723] bg-[#14100d]/95 shadow-2xl overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-[#36281b] bg-[#1a1410] px-3.5 py-2.5">
        <div className="flex items-center gap-2">
          <ScrollText className="w-4 h-4 text-amber-400" />
          <span className="font-display text-xs font-bold uppercase tracking-wider text-[#f7f1e3]">
            Crônica de Combate
          </span>
        </div>
        <button
          onClick={onClose}
          title="Recolher Crônica"
          className="rounded p-1 text-[#9f917c] hover:bg-[#241c15] hover:text-white cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Filters */}
      <div className="flex items-center gap-1 border-b border-[#36281b] bg-[#17120e] px-2.5 py-1.5 text-[11px]">
        <Filter className="w-3 h-3 text-[#8b7d69] mr-1 shrink-0" />
        {(
          [
            { id: 'all', label: 'Todos' },
            { id: 'damage', label: 'Dano/Cura' },
            { id: 'synergy', label: 'Sinergias' },
            { id: 'system', label: 'Turnos' },
          ] as Array<{ id: LogFilter; label: string }>
        ).map((f) => (
          <button
            key={f.id}
            onClick={() => setFilter(f.id)}
            className={`rounded px-2 py-0.5 font-semibold transition cursor-pointer whitespace-nowrap shrink-0 ${
              filter === f.id
                ? 'bg-amber-600/25 text-amber-300 border border-amber-500/45'
                : 'text-[#9f917c] hover:text-[#f4efe6]'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {/* Log Entries */}
      <div
        ref={scrollRef}
        className="flex-1 overflow-y-auto tactical-scroll p-2.5 space-y-2 text-xs"
      >
        {filtered.length === 0 ? (
          <div className="py-8 text-center text-[#8b7d69] text-xs">
            Nenhum registro para este filtro ainda.
          </div>
        ) : (
          filtered.map((entry) => {
            const teamBorder =
              entry.actorTeam === 'blue'
                ? 'border-sky-600/45'
                : entry.actorTeam === 'red'
                  ? 'border-rose-600/45'
                  : 'border-[#3a2b1d]';
            const dodge = entry.dodgeRoll;

            return (
              <div
                key={entry.id}
                className={`rounded-lg border ${teamBorder} bg-[#1a1410]/90 p-2.5 space-y-1.5`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="font-semibold text-[#f4efe6] leading-snug">
                    {entry.title}
                  </div>
                  <span className="shrink-0 text-[10px] font-mono text-[#8b7d69] tabular-nums">
                    R{entry.round}
                  </span>
                </div>

                <p className="text-[11px] text-[#d6cbb8] leading-relaxed">
                  {entry.summary}
                </p>

                {/* Detailed Inverted Dodge Breakdown */}
                {dodge && (
                  <div className="rounded bg-[#100d0a] border border-[#322519] p-2 text-[11px] font-mono space-y-1 tabular-nums">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#d6cbb8]">
                        {dodge.autoFailReason
                          ? dodge.autoFailReason
                          : `Esquiva: 1d20[${dodge.d20Roll}] ${
                              dodge.defenderFleeBase >= 0
                                ? `+ ${dodge.defenderFleeBase}`
                                : dodge.defenderFleeBase
                            }${
                              dodge.situationalFleeMod !== 0
                                ? dodge.situationalFleeMod > 0
                                  ? ` + ${dodge.situationalFleeMod}`
                                  : ` - ${Math.abs(dodge.situationalFleeMod)}`
                                : ''
                            } = `}
                        {!dodge.autoFailReason && (
                          <strong className="text-white">{dodge.totalDodge}</strong>
                        )}
                      </span>
                      <span
                        className={`font-bold shrink-0 text-right ${
                          dodge.isCrit
                            ? 'text-amber-400'
                            : dodge.isHit
                              ? 'text-emerald-400'
                              : 'text-rose-400'
                        }`}
                      >
                        {dodge.isCrit
                          ? `CRÍTICO${dodge.dodgeTierLabel ? ` · ${dodge.dodgeTierLabel}` : ''}`
                          : dodge.isHit
                            ? `ACERTOU${dodge.dodgeTierLabel ? ` · ${dodge.dodgeTierLabel}` : ''}`
                            : 'ESQUIVOU'}
                      </span>
                    </div>
                    <div className="text-[10px] text-[#9f917c]">
                      DC Atacante: <span className="text-[#e7ded0]">{dodge.attackerDc}</span>
                      {dodge.isHit && dodge.dodgeMargin !== undefined
                        ? ` · Margem ${dodge.dodgeMargin}`
                        : ''}
                      {dodge.dcParts.length > 0 ? ` (${dodge.dcParts.join(' · ')})` : ''}
                    </div>
                  </div>
                )}

                {/* Detailed Damage Parts */}
                {entry.damageParts && entry.damageParts.length > 0 && (
                  <div className="rounded bg-[#100d0a] border border-[#322519] p-2 space-y-1 text-[11px] tabular-nums">
                    {entry.damageParts.map((part, idx) => (
                      <div
                        key={idx}
                        className="flex items-center justify-between gap-2"
                      >
                        <span
                          className={
                            part.isSynergy ? 'text-amber-300' : 'text-[#d6cbb8]'
                          }
                        >
                          <ChevronRight className="inline w-3 h-3 mr-0.5" />
                          {part.label}{' '}
                          <span className="font-mono text-[10px] text-[#9f917c]">
                            ({part.formulaText})
                          </span>
                        </span>
                        <span className="font-mono font-bold text-rose-300 shrink-0">
                          {part.amount} {part.element}
                        </span>
                      </div>
                    ))}
                    {entry.elementMultiplier !== undefined &&
                      entry.elementMultiplier !== 1 && (
                        <div className="flex items-center justify-between text-[10px] text-[#9f917c]">
                          <span>Multiplicador Elemental</span>
                          <span
                            className={`font-mono font-bold ${
                              entry.elementMultiplier > 1
                                ? 'text-emerald-400'
                                : 'text-amber-400'
                            }`}
                          >
                            ×{entry.elementMultiplier.toFixed(2)}
                          </span>
                        </div>
                      )}
                    {entry.rdAbsorbed !== undefined && entry.rdAbsorbed > 0 && (
                      <div className="flex items-center justify-between text-[10px] text-[#9f917c]">
                        <span>Absorvido por RD</span>
                        <span className="text-sky-300 font-mono">-{entry.rdAbsorbed} PV</span>
                      </div>
                    )}
                    <div className="flex items-center justify-between border-t border-[#2e2217] pt-1 mt-1 font-bold">
                      <span className="text-[#d6cbb8]">Total Causado</span>
                      <span className="font-mono text-rose-400">
                        -{entry.totalDamage} PV
                        {entry.hpBefore !== undefined && entry.hpAfter !== undefined
                          ? ` (${entry.hpBefore} → ${entry.hpAfter})`
                          : ''}
                      </span>
                    </div>
                  </div>
                )}

                {entry.synergiesTriggered && entry.synergiesTriggered.length > 0 && (
                  <div className="text-[11px] font-semibold text-amber-300 pt-0.5">
                    ★ {entry.synergiesTriggered.join(' · ')}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
