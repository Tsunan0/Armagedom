import React from 'react';
import {
  Building2,
  RefreshCw,
  RotateCcw,
  Settings2,
  Skull,
  Sparkles,
  Trophy,
} from 'lucide-react';
import { calculateGloryShardsFromStats } from '../game/metaProgression';
import { MatchStats, RunState, Team } from '../game/types';
import { PartySummaryPanel } from './PartySummaryPanel';

interface GameOverModalProps {
  winner: Team;
  stats: MatchStats;
  runState?: RunState | null;
  onRematchSameMap: () => void;
  onRematchNewMap: () => void;
  onBackToSetup: () => void;
  onOpenVillage?: () => void;
  onStartFreshRun?: () => void;
}

export const GameOverModal: React.FC<GameOverModalProps> = ({
  winner,
  stats,
  runState,
  onRematchSameMap,
  onRematchNewMap,
  onBackToSetup,
  onOpenVillage,
  onStartFreshRun,
}) => {
  const blueWon = winner === 'blue';
  const isAct1Run = Boolean(runState);
  const isRunCompleted = Boolean(runState?.completedRun && blueWon);
  const isRunDefeat = Boolean(isAct1Run && !blueWon);

  const act1Stats = runState?.act1Stats;
  const gloryEarned = act1Stats ? calculateGloryShardsFromStats(act1Stats) : 0;

  return (
    <div className="pointer-events-auto fixed inset-0 z-30 flex items-center justify-center bg-[#090706]/84 p-4">
      <div className="w-full max-w-3xl max-h-[90vh] overflow-y-auto tactical-scroll rounded-xl border border-[#4a3723] bg-[#14100d] p-6 shadow-2xl space-y-5">
        <div className="flex flex-col items-center text-center space-y-2">
          <div
            className={`flex h-14 w-14 items-center justify-center rounded-full border ${
              blueWon
                ? 'border-amber-500/50 bg-amber-500/15 text-amber-300'
                : 'border-rose-500/50 bg-rose-500/15 text-rose-400'
            }`}
          >
            {blueWon ? <Trophy className="w-7 h-7" /> : <Skull className="w-7 h-7" />}
          </div>
          <h2 className="font-display text-xl font-bold tracking-wide text-[#f7f1e3]">
            {isRunCompleted
              ? 'Ato 1 Conquistado!'
              : isRunDefeat
                ? 'Companhia Dizimada — Fim da Expedição'
                : blueWon
                  ? 'Vitória da Companhia Azul!'
                  : 'Derrota — Vitória da Hoste Vermelha'}
          </h2>
          <p className="text-xs text-[#b7ab98]">
            {isRunCompleted
              ? `Você conquistou todos os 4 Distritos (${act1Stats?.arenasCompleted ?? 24}/24 Arenas) e superou os Mini-Chefes do Ato 1 em ${stats.rounds} rodadas finais!`
              : isRunDefeat
                ? 'Todos os heróis escalados tombaram em combate. Os Fragmentos de Glória conquistados foram salvos na Vila.'
                : `Combate concluído em ${stats.rounds} rodada${stats.rounds > 1 ? 's' : ''}.`}
          </p>
        </div>

        {/* Glory Shards Breakdown for Act 1 Run End */}
        {act1Stats && (isRunCompleted || isRunDefeat) && (
          <div className="rounded-lg border border-amber-500/45 bg-amber-950/25 p-3.5 space-y-2 text-xs">
            <div className="flex items-center justify-between font-bold text-amber-200">
              <span className="flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-amber-300" />
                Fragmentos de Glória Obtidos
              </span>
              <span className="font-mono text-base text-amber-300 tabular-nums">
                +{gloryEarned}
              </span>
            </div>
            <div className="space-y-1 text-[11px] font-mono text-[#d6cbb8] tabular-nums">
              <div className="flex justify-between">
                <span>Arenas vencidas ({act1Stats.arenasCompleted} × 15)</span>
                <span>+{act1Stats.arenasCompleted * 15}</span>
              </div>
              <div className="flex justify-between">
                <span>Chefes derrotados ({act1Stats.bossesDefeated} × 100)</span>
                <span>+{act1Stats.bossesDefeated * 100}</span>
              </div>
              <div className="flex justify-between">
                <span>Desafios secundários ({act1Stats.secondaryChallengesCompleted} × 10)</span>
                <span>+{act1Stats.secondaryChallengesCompleted * 10}</span>
              </div>
            </div>
          </div>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 rounded-lg border border-[#3a2b1d] bg-[#1a1410] p-3.5 text-xs font-mono tabular-nums">
          <div>
            <div className="text-[#9f917c] font-sans">Dano Heróis</div>
            <div className="text-base font-bold text-sky-300">{stats.blueDamageDealt}</div>
          </div>
          <div>
            <div className="text-[#9f917c] font-sans">Dano Adversários</div>
            <div className="text-base font-bold text-rose-400">{stats.redDamageDealt}</div>
          </div>
          <div>
            <div className="text-[#9f917c] font-sans">Cura Realizada</div>
            <div className="text-base font-bold text-emerald-400">
              {stats.blueHealingDone + stats.redHealingDone}
            </div>
          </div>
          <div>
            <div className="text-[#9f917c] font-sans">Sinergias</div>
            <div className="text-base font-bold text-amber-300">
              {stats.synergiesTriggered}
            </div>
          </div>
          <div>
            <div className="text-[#9f917c] font-sans">Barris / Fossos</div>
            <div className="text-base font-bold text-orange-400">
              {stats.barrelsDetonated} / {stats.pitHazardsTriggered ?? 0}
            </div>
          </div>
          <div>
            <div className="text-[#9f917c] font-sans">Acertos Críticos</div>
            <div className="text-base font-bold text-yellow-300">
              {stats.critsLanded}
            </div>
          </div>
        </div>

        <PartySummaryPanel stats={stats} />

        <div className="flex flex-col gap-2">
          {(isRunCompleted || isRunDefeat) ? (
            <>
              {onOpenVillage && (
                <button
                  onClick={onOpenVillage}
                  className="flex items-center justify-center gap-2 rounded-lg bg-amber-600 px-4 py-2.5 text-sm font-bold text-[#140e09] hover:bg-amber-500 transition cursor-pointer"
                >
                  <Building2 className="w-4 h-4" />
                  Ir para a Vila dos Fragmentos de Glória
                </button>
              )}
              {onStartFreshRun && (
                <button
                  onClick={onStartFreshRun}
                  className="flex items-center justify-center gap-2 rounded-lg border border-amber-600/45 bg-[#241b13] px-4 py-2 text-xs font-bold text-amber-300 hover:bg-[#312418] transition cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4" />
                  Iniciar Nova Expedição (Ato 1)
                </button>
              )}
            </>
          ) : (
            <>
              <button
                onClick={onRematchSameMap}
                className="flex items-center justify-center gap-2 rounded-lg bg-amber-600 px-4 py-2.5 text-sm font-bold text-[#140e09] hover:bg-amber-500 transition cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                Revanche no Mesmo Mapa
              </button>
              <button
                onClick={onRematchNewMap}
                className="flex items-center justify-center gap-2 rounded-lg border border-amber-600/45 bg-[#241b13] px-4 py-2 text-xs font-bold text-amber-300 hover:bg-[#312418] transition cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" />
                Novo Mapa Procedural (Mesmos Times)
              </button>
            </>
          )}
          <button
            onClick={onBackToSetup}
            className="flex items-center justify-center gap-2 rounded-lg border border-[#4a3723] bg-[#1e1813] px-4 py-2 text-xs font-semibold text-[#e7ded0] hover:bg-[#29211a] transition cursor-pointer"
          >
            <Settings2 className="w-4 h-4" />
            Voltar ao Menu Principal
          </button>
        </div>
      </div>
    </div>
  );
};
