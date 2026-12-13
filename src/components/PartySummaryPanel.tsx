import React, { useState } from 'react';
import { BarChart3, Shield, Skull, Swords } from 'lucide-react';
import { PROFESSION_DEFINITIONS } from '../game/professions';
import { RACE_DEFINITIONS } from '../game/races';
import { MatchStats, UnitCombatSummary } from '../game/types';

interface PartySummaryPanelProps {
  stats?: MatchStats | null;
}

export const PartySummaryPanel: React.FC<PartySummaryPanelProps> = ({ stats }) => {
  const [showEnemies, setShowEnemies] = useState(false);

  const allSummaries = Object.values(stats?.unitSummaries ?? {});
  if (allSummaries.length === 0) return null;

  const blueSummaries = allSummaries.filter((u) => u.team === 'blue');
  const redSummaries = allSummaries.filter((u) => u.team === 'red');
  const visibleRows: UnitCombatSummary[] = showEnemies ? redSummaries : blueSummaries;

  if (blueSummaries.length === 0 && redSummaries.length === 0) return null;

  const totals = visibleRows.reduce(
    (acc, row) => ({
      damageDealt: acc.damageDealt + row.damageDealt,
      hpLost: acc.hpLost + row.hpLost,
      healingDone: acc.healingDone + row.healingDone,
      healingReceived: acc.healingReceived + row.healingReceived,
      physicalMitigated: acc.physicalMitigated + row.physicalMitigated,
      magicMitigated: acc.magicMitigated + row.magicMitigated,
      pmSpent: acc.pmSpent + row.pmSpent,
      kills: acc.kills + row.kills,
      dodges: acc.dodges + row.dodges,
      buffsApplied: acc.buffsApplied + (row.buffsApplied ?? 0),
      debuffsApplied: acc.debuffsApplied + (row.debuffsApplied ?? 0),
    }),
    {
      damageDealt: 0,
      hpLost: 0,
      healingDone: 0,
      healingReceived: 0,
      physicalMitigated: 0,
      magicMitigated: 0,
      pmSpent: 0,
      kills: 0,
      dodges: 0,
      buffsApplied: 0,
      debuffsApplied: 0,
    },
  );

  return (
    <div className="rounded-xl border border-[#3a2b1d] bg-[#16110d] p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <BarChart3 className="w-4 h-4 text-amber-300 shrink-0" />
          <h3 className="text-xs font-bold uppercase tracking-wider text-amber-300/95">
            {showEnemies ? 'Resumo dos Adversários' : 'Resumo de Combate da Party'}
          </h3>
        </div>

        {redSummaries.length > 0 && blueSummaries.length > 0 && (
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowEnemies(false)}
              className={`rounded border px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer whitespace-nowrap shrink-0 ${
                !showEnemies
                  ? 'border-sky-400/70 bg-sky-950/50 text-sky-200'
                  : 'border-[#3a2b1d] bg-[#120e0b] text-[#9f917c] hover:text-[#e7ded0]'
              }`}
            >
              Party ({blueSummaries.length})
            </button>
            <button
              type="button"
              onClick={() => setShowEnemies(true)}
              className={`rounded border px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer whitespace-nowrap shrink-0 ${
                showEnemies
                  ? 'border-rose-400/70 bg-rose-950/50 text-rose-200'
                  : 'border-[#3a2b1d] bg-[#120e0b] text-[#9f917c] hover:text-[#e7ded0]'
              }`}
            >
              Inimigos ({redSummaries.length})
            </button>
          </div>
        )}
      </div>

      <div className="overflow-x-auto tactical-scroll">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-[#34261a] text-[10px] uppercase tracking-wider text-[#9f917c]">
              <th className="py-2 pr-3 font-semibold">Unidade</th>
              <th className="py-2 px-2 text-right font-semibold whitespace-nowrap">
                <span className="inline-flex items-center gap-1">
                  <Swords className="w-3 h-3 text-amber-300" />
                  Dano
                </span>
              </th>
              <th className="py-2 px-2 text-right font-semibold whitespace-nowrap">PV Perdido</th>
              <th className="py-2 px-2 text-right font-semibold whitespace-nowrap">Cura (D/R)</th>
              <th className="py-2 px-2 text-right font-semibold whitespace-nowrap">
                <span className="inline-flex items-center gap-1">
                  <Shield className="w-3 h-3 text-sky-300" />
                  Mitigado (F/M)
                </span>
              </th>
              <th className="py-2 px-2 text-right font-semibold whitespace-nowrap">Buff / Deb</th>
              <th className="py-2 px-2 text-right font-semibold whitespace-nowrap">PM Gasto</th>
              <th className="py-2 pl-2 text-right font-semibold whitespace-nowrap">Abates / Esq</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#291e14]">
            {visibleRows.map((row) => {
              const prof = row.profession;
              const roleText = prof && PROFESSION_DEFINITIONS[prof]
                ? PROFESSION_DEFINITIONS[prof].name
                : RACE_DEFINITIONS[row.race]?.name ?? row.unitClass;
              return (
                <tr
                  key={row.unitId}
                  className={row.alive ? 'hover:bg-[#1e1712]' : 'bg-rose-950/15 text-[#b7ab98]'}
                >
                  <td className="py-2 pr-3">
                    <div className="flex items-center gap-2 min-w-[140px]">
                      {!row.alive && (
                        <Skull className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                      )}
                      <div className="min-w-0">
                        <div className="font-bold text-[#f4efe6] truncate">
                          {row.name}
                        </div>
                        <div className="text-[10px] text-[#9f917c] truncate">
                          {roleText} · {row.alive ? 'Em pé' : 'Abatido'}
                        </div>
                      </div>
                    </div>
                  </td>
                  <td className="py-2 px-2 text-right font-mono font-bold text-amber-300 tabular-nums whitespace-nowrap">
                    {row.damageDealt}
                  </td>
                  <td className="py-2 px-2 text-right font-mono font-semibold text-rose-300 tabular-nums whitespace-nowrap">
                    {row.hpLost}
                  </td>
                  <td className="py-2 px-2 text-right font-mono tabular-nums whitespace-nowrap">
                    <span className="text-emerald-400 font-semibold">{row.healingDone}</span>
                    <span className="text-[#6f614e]"> / </span>
                    <span className="text-emerald-200">{row.healingReceived}</span>
                  </td>
                  <td className="py-2 px-2 text-right font-mono tabular-nums whitespace-nowrap">
                    <span className="text-sky-300 font-semibold">{row.physicalMitigated}</span>
                    <span className="text-[#6f614e]"> / </span>
                    <span className="text-violet-300 font-semibold">{row.magicMitigated}</span>
                  </td>
                  <td className="py-2 px-2 text-right font-mono tabular-nums whitespace-nowrap">
                    <span className="text-amber-300 font-semibold">{row.buffsApplied ?? 0}</span>
                    <span className="text-[#6f614e]"> / </span>
                    <span className="text-fuchsia-300 font-semibold">{row.debuffsApplied ?? 0}</span>
                  </td>
                  <td className="py-2 px-2 text-right font-mono text-indigo-300 tabular-nums whitespace-nowrap">
                    {row.pmSpent}
                  </td>
                  <td className="py-2 pl-2 text-right font-mono tabular-nums whitespace-nowrap">
                    <span className="text-amber-200 font-semibold">{row.kills}</span>
                    <span className="text-[#6f614e]"> / </span>
                    <span className="text-teal-300">{row.dodges}</span>
                  </td>
                </tr>
              );
            })}
          </tbody>
          {visibleRows.length > 1 && (
            <tfoot>
              <tr className="border-t border-[#3f2f20] bg-[#1b1510] font-mono text-[11px] font-bold tabular-nums">
                <td className="py-2 pr-3 font-sans text-[#d6cbb8]">Total</td>
                <td className="py-2 px-2 text-right text-amber-300">{totals.damageDealt}</td>
                <td className="py-2 px-2 text-right text-rose-300">{totals.hpLost}</td>
                <td className="py-2 px-2 text-right">
                  <span className="text-emerald-400">{totals.healingDone}</span>
                  <span className="text-[#6f614e]"> / </span>
                  <span className="text-emerald-200">{totals.healingReceived}</span>
                </td>
                <td className="py-2 px-2 text-right">
                  <span className="text-sky-300">{totals.physicalMitigated}</span>
                  <span className="text-[#6f614e]"> / </span>
                  <span className="text-violet-300">{totals.magicMitigated}</span>
                </td>
                <td className="py-2 px-2 text-right">
                  <span className="text-amber-300">{totals.buffsApplied}</span>
                  <span className="text-[#6f614e]"> / </span>
                  <span className="text-fuchsia-300">{totals.debuffsApplied}</span>
                </td>
                <td className="py-2 px-2 text-right text-indigo-300">{totals.pmSpent}</td>
                <td className="py-2 pl-2 text-right">
                  <span className="text-amber-200">{totals.kills}</span>
                  <span className="text-[#6f614e]"> / </span>
                  <span className="text-teal-300">{totals.dodges}</span>
                </td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </div>
  );
};
