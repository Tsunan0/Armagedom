import React, { useState } from 'react';
import {
  Archive,
  Building2,
  Compass,
  Layers,
  RefreshCw,
  RotateCcw,
  Settings2,
  Skull,
  Sparkles,
  Trophy,
} from 'lucide-react';
import { calculateGloryShardsFromStats } from '../game/metaProgression';
import { PROFESSION_DEFINITIONS } from '../game/professions';
import { MatchStats, RunState, Team, TowerRecord, TowerState } from '../game/types';
import { PartySummaryPanel } from './PartySummaryPanel';
import { RetireAdventurersModal } from './RetireAdventurersModal';

interface GameOverModalProps {
  winner: Team;
  stats: MatchStats;
  runState?: RunState | null;
  towerState?: TowerState | null;
  towerRecord?: TowerRecord | null;
  onRematchSameMap: () => void;
  onRematchNewMap: () => void;
  onBackToSetup: () => void;
  onOpenVillage?: () => void;
  onStartFreshRun?: () => void;
  onRewindToCheckpoint?: () => void;
  onAbandonWithLegacy?: () => void;
  onStartFreshTower?: () => void;
  onContinueTowerReserve?: () => void;
  contractFailed?: boolean;
  contractFailureReason?: string | null;
  onReturnToCampaignHub?: () => void;
  onRetryRunRoom?: () => void;
  metaSpiritualChestCount?: number;
  onRetireAdventurers?: (selectedItemUids: number[]) => void;
}

export const GameOverModal: React.FC<GameOverModalProps> = ({
  winner,
  stats,
  runState,
  towerState,
  towerRecord,
  onRematchSameMap,
  onRematchNewMap,
  onBackToSetup,
  onOpenVillage,
  onStartFreshRun,
  onRewindToCheckpoint,
  onAbandonWithLegacy,
  onStartFreshTower,
  onContinueTowerReserve,
  contractFailed = false,
  contractFailureReason,
  onReturnToCampaignHub,
  onRetryRunRoom,
  metaSpiritualChestCount = 0,
  onRetireAdventurers,
}) => {
  const [showRetireModal, setShowRetireModal] = useState(false);
  const blueWon = winner === 'blue';
  const isTowerEnd = Boolean(towerState?.failed);
  const isTowerReserveSurvive = Boolean(towerState && !towerState.failed && !blueWon);
  const isRunRollbackDefeat = Boolean(
    (contractFailed || runState) && !blueWon && !isTowerEnd && !isTowerReserveSurvive,
  );
  const isAct1Run = Boolean(runState && !isTowerEnd && !isTowerReserveSurvive && !isRunRollbackDefeat);
  const isRunCompleted = Boolean(runState?.completedRun && blueWon && !isTowerEnd && !isTowerReserveSurvive);
  const isRunDefeat = false;

  const act1Stats = isAct1Run ? runState?.act1Stats : undefined;
  const gloryEarned = act1Stats ? calculateGloryShardsFromStats(act1Stats) : 0;

  return (
    <div className="pointer-events-auto fixed inset-0 z-30 flex items-center justify-center bg-[#090706]/84 p-4">
      <div className="w-full max-w-3xl max-h-[90vh] overflow-y-auto tactical-scroll rounded-xl border border-[#4a3723] bg-[#14100d] p-6 shadow-2xl space-y-5">
        <div className="flex flex-col items-center text-center space-y-2">
          <div
            className={`flex h-14 w-14 items-center justify-center rounded-full border ${
              isTowerEnd
                ? 'border-indigo-400/50 bg-indigo-500/15 text-indigo-300'
                : isRunRollbackDefeat
                  ? 'border-amber-500/50 bg-amber-500/15 text-amber-300'
                  : blueWon
                    ? 'border-amber-500/50 bg-amber-500/15 text-amber-300'
                    : 'border-rose-500/50 bg-rose-500/15 text-rose-400'
            }`}
          >
            {isTowerEnd ? (
              <Layers className="w-7 h-7" />
            ) : isRunRollbackDefeat ? (
              <RotateCcw className="w-7 h-7" />
            ) : blueWon ? (
              <Trophy className="w-7 h-7" />
            ) : (
              <Skull className="w-7 h-7" />
            )}
          </div>
          <h2 className="font-display text-xl font-bold tracking-wide text-[#f7f1e3]">
            {isTowerEnd
              ? `Fim da Escalada — Torre Infinita (Andar ${towerState?.floor ?? 1})`
              : isTowerReserveSurvive
                ? `Esquadrão Abatido no Andar ${towerState?.floor ?? 1} — Reserva Sobreviveu`
                : isRunRollbackDefeat
                  ? 'Derrota — Estado Restaurado'
                  : isRunCompleted
                    ? 'Ato 1 Conquistado!'
                    : isRunDefeat
                      ? 'TPK — Companhia Dizimada (Fim da Run)'
                      : blueWon
                        ? 'Vitória da Companhia Azul!'
                        : 'Derrota — Vitória da Hoste Vermelha'}
          </h2>
          <p className="text-xs text-[#b7ab98]">
            {isTowerEnd && towerState
              ? `Todos os heróis vivos tombaram no Andar ${towerState.floor}. Andares conquistados nesta escalada: ${towerState.highestFloorCleared} · Chefes derrotados: ${towerState.bossesDefeated}${towerRecord ? ` · Recorde histórico: Andar ${towerRecord.highestFloorCleared}` : ''}.`
              : isTowerReserveSurvive && towerState
                ? `Os heróis que lutaram neste andar morreram permanentemente, mas ${towerState.roster.length} sobrevivente(s) na reserva podem tentar o Andar ${towerState.floor} novamente.`
                : isRunRollbackDefeat
                  ? `${contractFailureReason ? `${contractFailureReason} ` : ''}Todos os personagens, status, itens, consumíveis e ouro voltaram ao estado exato de antes de entrar na sala. Você pode ajustar a tática e tentar novamente quantas vezes quiser.`
                  : isRunCompleted
                    ? `Você conquistou todos os 4 Distritos (${act1Stats?.arenasCompleted ?? 24}/24 Arenas) e superou os Mini-Chefes do Ato 1 em ${stats.rounds} rodadas finais!`
                    : isRunDefeat
                      ? 'Todos os heróis da companhia morreram (TPK). Você pode aposentar a equipe para guardar itens escolhidos no Baú Espiritual e iniciar uma nova Run.'
                      : `Combate concluído em ${stats.rounds} rodada${stats.rounds > 1 ? 's' : ''}.`}
          </p>
        </div>

        {/* Endless Tower Fallen Memorial */}
        {isTowerEnd && towerState && towerState.fallenHeroes.length > 0 && (
          <div className="rounded-lg border border-rose-500/35 bg-rose-950/20 p-3.5 space-y-2 text-xs">
            <div className="font-bold text-rose-200 flex items-center gap-1.5">
              <Skull className="w-4 h-4 text-rose-400" />
              Memorial da Escalada ({towerState.fallenHeroes.length} Heróis Caídos)
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {towerState.fallenHeroes.map((f) => (
                <div
                  key={f.draftId}
                  className="flex items-center justify-between rounded bg-[#181012] px-2.5 py-1.5 text-[11px]"
                >
                  <span className="font-semibold text-rose-100 truncate">
                    {f.label} ({PROFESSION_DEFINITIONS[f.profession]?.name ?? f.profession} Nv {f.level})
                  </span>
                  <span className="font-mono text-rose-400 shrink-0 tabular-nums">
                    Andar {f.floorDied}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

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
          {isTowerEnd ? (
            onStartFreshTower && (
              <button
                onClick={onStartFreshTower}
                className="flex items-center justify-center gap-2 rounded-lg bg-indigo-500 px-4 py-2.5 text-sm font-bold text-[#0e0c18] hover:bg-indigo-400 transition cursor-pointer"
              >
                <Layers className="w-4 h-4" />
                Iniciar Nova Escalada na Torre
              </button>
            )
          ) : isTowerReserveSurvive ? (
            onContinueTowerReserve && (
              <button
                onClick={onContinueTowerReserve}
                className="flex items-center justify-center gap-2 rounded-lg bg-indigo-500 px-4 py-2.5 text-sm font-bold text-[#0e0c18] hover:bg-indigo-400 transition cursor-pointer"
              >
                <Layers className="w-4 h-4" />
                Voltar à Torre com a Reserva ({towerState?.roster.length ?? 0} vivos)
              </button>
            )
          ) : isRunRollbackDefeat ? (
            <>
              {onRetryRunRoom && (
                <button
                  onClick={onRetryRunRoom}
                  className="flex items-center justify-center gap-2 rounded-lg bg-amber-600 px-4 py-2.5 text-sm font-bold text-[#140e09] hover:bg-amber-500 transition cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  Tentar a Sala Novamente
                </button>
              )}
              {onReturnToCampaignHub && (
                <button
                  onClick={onReturnToCampaignHub}
                  className="flex items-center justify-center gap-2 rounded-lg border border-amber-600/45 bg-[#241b13] px-4 py-2 text-xs font-bold text-amber-300 hover:bg-[#312418] transition cursor-pointer"
                >
                  <Compass className="w-4 h-4" />
                  Voltar ao Acampamento da Campanha
                </button>
              )}
            </>
          ) : (isRunCompleted || isRunDefeat) ? (
            <>
              {isRunDefeat && runState?.campaignMode && (
                <div className="rounded-xl border border-amber-500/45 bg-[#1b1410] p-4 space-y-2.5 text-left">
                  <div className="text-xs font-bold uppercase tracking-wider text-amber-300">
                    Escolha o Destino da Companhia
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {runState.actCheckpoint && onRewindToCheckpoint && (
                      <button
                        onClick={onRewindToCheckpoint}
                        className="flex flex-col items-start gap-1 rounded-lg border border-sky-400/60 bg-sky-950/40 p-3 text-left hover:bg-sky-900/50 transition cursor-pointer"
                      >
                        <span className="flex items-center gap-1.5 text-xs font-bold text-sky-200">
                          <Sparkles className="w-4 h-4 text-sky-300 shrink-0" />
                          Coração de Ymir — Rebobinar Destino
                        </span>
                        <span className="text-[11px] text-[#c5d7e6] leading-snug">
                          Restaura o Checkpoint do Ato {runState.actCheckpoint.actId} ({runState.actCheckpoint.savedAtLabel}) mantendo o time e os itens salvos no ponto de partida.
                        </span>
                      </button>
                    )}
                    {onRetireAdventurers && runState && (
                      <button
                        onClick={() => setShowRetireModal(true)}
                        className="flex flex-col items-start gap-1 rounded-lg border border-amber-400/70 bg-amber-950/45 p-3 text-left hover:bg-amber-900/55 transition cursor-pointer"
                      >
                        <span className="flex items-center gap-1.5 text-xs font-bold text-amber-200">
                          <Archive className="w-4 h-4 text-amber-300 shrink-0" />
                          Aposentar Aventureiros &amp; Nova Run
                        </span>
                        <span className="text-[11px] text-[#dfd1bc] leading-snug">
                          Escolha quais itens da expedição guardar no Baú Espiritual permanente e comece imediatamente uma nova Run.
                        </span>
                      </button>
                    )}
                    {onAbandonWithLegacy && !onRetireAdventurers && (
                      <button
                        onClick={onAbandonWithLegacy}
                        className="flex flex-col items-start gap-1 rounded-lg border border-amber-500/60 bg-amber-950/35 p-3 text-left hover:bg-amber-900/45 transition cursor-pointer"
                      >
                        <span className="flex items-center gap-1.5 text-xs font-bold text-amber-200">
                          <RefreshCw className="w-4 h-4 text-amber-300 shrink-0" />
                          Guilda de Prontera — Deixar Herança
                        </span>
                        <span className="text-[11px] text-[#dfd1bc] leading-snug">
                          Encerra esta run e envia todos os equipamentos e itens das mochilas como Herança da Geração Anterior para a próxima equipe no Ponto 0.
                        </span>
                      </button>
                    )}
                  </div>
                </div>
              )}
              {onOpenVillage && (
                <button
                  onClick={onOpenVillage}
                  className="flex items-center justify-center gap-2 rounded-lg bg-amber-600 px-4 py-2.5 text-sm font-bold text-[#140e09] hover:bg-amber-500 transition cursor-pointer"
                >
                  <Building2 className="w-4 h-4" />
                  Ir para a Vila dos Fragmentos de Glória
                </button>
              )}
              {onStartFreshRun && !runState?.campaignMode && (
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

      {showRetireModal && runState && onRetireAdventurers && (
        <RetireAdventurersModal
          run={runState}
          currentChestCount={metaSpiritualChestCount}
          isTpk={isRunDefeat}
          onCancel={() => setShowRetireModal(false)}
          onConfirmRetire={(selectedUids) => {
            setShowRetireModal(false);
            onRetireAdventurers(selectedUids);
          }}
        />
      )}
    </div>
  );
};
