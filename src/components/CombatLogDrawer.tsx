import React, { useEffect, useRef, useState } from 'react';
import { ChevronRight, Filter, ScrollText, X } from 'lucide-react';
import { CombatLogEntry } from '../game/types';

interface CombatLogDrawerProps {
  logs: CombatLogEntry[];
  open: boolean;
  onClose: () => void;
}

type LogFilter = 'all' | 'doctrine' | 'damage' | 'synergy' | 'system';

export const CombatLogDrawer: React.FC<CombatLogDrawerProps> = ({
  logs,
  open,
  onClose,
}) => {
  const [filter, setFilter] = useState<LogFilter>('all');
  const scrollRef = useRef<HTMLDivElement>(null);

  const filtered = logs.filter((entry) => {
    if (filter === 'all') return true;
    if (filter === 'doctrine') {
      return entry.category === 'doctrine' || Boolean(entry.doctrineDecision);
    }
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
    <div className="pointer-events-auto ro-window fixed top-16 right-3 bottom-28 z-20 w-[356px] max-w-[92vw] flex flex-col rounded-xl overflow-hidden">
      {/* Header */}
      <div className="ro-header flex items-center justify-between px-3.5 py-2.5">
        <div className="flex items-center gap-2">
          <ScrollText className="w-4 h-4 text-[#f4cc6c]" />
          <span className="font-display text-xs font-bold uppercase tracking-wider text-[#f8f0dc]">
            Crônica & Decisões
          </span>
        </div>
        <button
          onClick={onClose}
          title="Recolher Crônica"
          className="rounded p-1 text-[#b7cde9] hover:bg-white/10 hover:text-white cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-1 border-b border-[#2b446e] bg-[#101d34] px-2.5 py-1.5 text-[11px]">
        <Filter className="w-3 h-3 text-[#7f9bc7] mr-0.5 shrink-0" />
        {(
          [
            { id: 'all', label: 'Todos' },
            { id: 'doctrine', label: 'Doutrina' },
            { id: 'damage', label: 'Dano/Cura' },
            { id: 'synergy', label: 'Sinergias' },
            { id: 'system', label: 'Sistema' },
          ] as Array<{ id: LogFilter; label: string }>
        ).map((f) => (
          <button
            key={f.id}
            onClick={() => setFilter(f.id)}
            className={`rounded px-2 py-0.5 font-semibold transition cursor-pointer whitespace-nowrap shrink-0 ${
              filter === f.id
                ? 'bg-[#264273] text-[#f4cc6c] border border-[#f4cc6c]/55'
                : 'text-[#90abd1] hover:text-[#f4f7ff]'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {/* Log Entries */}
      <div
        ref={scrollRef}
        className="flex-1 overflow-y-auto tactical-scroll p-2.5 space-y-2 text-xs bg-[#0d182b]"
      >
        {filtered.length === 0 ? (
          <div className="py-8 text-center text-[#7f9bc7] text-xs">
            Nenhum registro para este filtro ainda.
          </div>
        ) : (
          filtered.map((entry) => {
            const teamBorder =
              entry.actorTeam === 'blue'
                ? 'border-sky-400/50'
                : entry.actorTeam === 'red'
                  ? 'border-rose-400/50'
                  : 'border-[#2b446e]';
            const dodge = entry.dodgeRoll;
            const dec = entry.doctrineDecision;

            if (dec) {
              const secLabel = `${dec.elapsedSec.toFixed(1).replace('.', ',')}s`;
              const isTransition = dec.kind === 'transition';
              return (
                <div
                  key={entry.id}
                  className={`rounded-lg border ${
                    isTransition
                      ? 'border-amber-400/60 bg-[#1a1f31]'
                      : 'border-sky-400/40 bg-[#111e36]'
                  } p-2.5 space-y-1 font-mono text-[11px]`}
                >
                  {/* Nível 1: Tempo · Herói · Postura ativa ou TRANSIÇÃO */}
                  <div className="flex flex-wrap items-center gap-1.5 leading-snug">
                    <span className="text-[#8ca6cf] tabular-nums">{secLabel}</span>
                    <span className="text-[#4a6a9b]">·</span>
                    <span className="font-sans font-bold text-[#f4f7ff]">
                      {entry.actorName.replace(' (Azul)', '').replace(' (Vermelho)', '')}
                    </span>
                    <span className="text-[#4a6a9b]">·</span>
                    {isTransition ? (
                      <span className="rounded border border-amber-400/50 bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                        TRANSIÇÃO → {dec.transitionToStance}
                      </span>
                    ) : (
                      <span className="rounded border border-sky-400/40 bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-sky-200">
                        postura {dec.stanceName}
                      </span>
                    )}
                  </div>

                  {/* Nível 2: Regra que disparou ou motivo da transição */}
                  <div className="pl-2 font-sans text-[11px] text-[#e6effd] leading-snug">
                    {isTransition ? (
                      <span>
                        <span className="text-[#9fb8de]">motivo:</span> {dec.ruleText}
                        {dec.transitionIndex ? (
                          <span className="text-[#8ca6cf]">
                            {' '}
                            (gatilho da transição {dec.transitionIndex})
                          </span>
                        ) : null}
                      </span>
                    ) : dec.kind === 'rule' ? (
                      <span>
                        <span className="font-mono font-bold text-[#f4cc6c]">
                          regra {dec.ruleIndex}
                        </span>{' '}
                        <span className="text-[#a9c0e2]">({dec.ruleText})</span>{' '}
                        <span className="text-[#f4cc6c]">→</span>{' '}
                        <span className="font-semibold text-white">{dec.actionSummary}</span>
                      </span>
                    ) : (
                      <span>
                        <span className="font-mono text-[#94a3b8]">padrão</span>{' '}
                        <span className="text-[#a9c0e2]">({dec.ruleText})</span>{' '}
                        <span className="text-[#f4cc6c]">→</span>{' '}
                        <span className="font-semibold text-white">{dec.actionSummary}</span>
                      </span>
                    )}
                  </div>

                  {/* Nível 3: Regras superiores que não dispararam e trava de compromisso */}
                  {((dec.skippedNotes && dec.skippedNotes.length > 0) || dec.commitmentNote) && (
                    <div className="pl-2 pt-0.5 space-y-0.5 text-[10px] leading-snug">
                      {dec.skippedNotes?.map((note, idx) => (
                        <div key={idx} className="text-[#88a1c6]">
                          [{note}]
                        </div>
                      ))}
                      {dec.commitmentNote && (
                        <div className="text-amber-300/90">[{dec.commitmentNote}]</div>
                      )}
                    </div>
                  )}
                </div>
              );
            }

            return (
              <div
                key={entry.id}
                className={`rounded-lg border ${teamBorder} bg-[#13223b] p-2.5 space-y-1.5`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="font-semibold text-[#f4f7ff] leading-snug">
                    {entry.title}
                  </div>
                  <span className="shrink-0 text-[10px] font-mono text-[#8ca6cf] tabular-nums">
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
