import React, { useMemo, useState } from 'react';
import {
  Archive,
  ArrowRight,
  Briefcase,
  CheckCircle2,
  Compass,
  Crown,
  Flame,
  GitBranch,
  Hammer,
  Lock,
  MapPin,
  Package,
  RotateCcw,
  ScrollText,
  Shield,
  Sparkles,
  Swords,
  Trash2,
  Unlock,
  UserPlus,
  Users,
} from 'lucide-react';
import { CAMPAIGN_ACTS } from '../game/campaignData';
import { RARITY_LABELS, RARITY_TEXT_CLASSES } from '../game/equipment';
import {
  formatItemInstanceLabel,
  getActRefineCap,
  getHeroUidForSlot,
} from '../game/itemInstances';
import { PROFESSION_DEFINITIONS, resolveProfessionId } from '../game/professions';
import { rollOutpostRecruitCandidates } from '../game/runManager';
import {
  MetaProgressState,
  OwnedItemInstance,
  RunState,
  SideContractState,
  UnitCustomizationDraft,
} from '../game/types';

interface CampaignRoutePanelProps {
  run: RunState;
  meta: MetaProgressState;
  healthyDeployedCount: number;
  onStartAct1March: () => void;
  onStartCampaignNode: (nodeId: string) => void;
  onResolveBifurcation: () => void;
  onRecruitOutpostHero: (candidate: UnitCustomizationDraft, cost: number) => void;
  onCompleteOutpost: () => void;
  onStartSideContract: (contractId: string) => void;
  onDispatchWorkContract: (draftId: string) => void;
  onStartMiniActStage?: (stage: 1 | 2) => void;
  onAbortMiniAct?: () => void;
  onOpenSpiritualChestTab: () => void;
  onOpenMarketTab: () => void;
}

const CONTRACT_KIND_LABEL: Record<SideContractState['kind'], string> = {
  extraction: 'Extração · Carga Pesada',
  sabotage: 'Sabotagem · Enfraquece Chefe',
  escort: 'Escolta · 2 NPCs IA',
  rescue: 'Resgate · Guarnição + Cativo',
  defense: 'Resistência · 4 Rodadas',
  arena: 'Arena · 1–2 Heróis',
  work: 'Trabalho · Envio de Reserva',
  mini_act: 'Mini-Ato · 2 Etapas',
};

const NODE_KIND_LABEL: Record<string, string> = {
  combat: 'Combate',
  bifurcation: 'Bifurcação Aleatória',
  outpost: 'Posto Avançado',
  elite: 'Elite & Resgate',
  boss: 'Chefe do Ato',
};

export const CampaignRoutePanel: React.FC<CampaignRoutePanelProps> = ({
  run,
  meta,
  healthyDeployedCount,
  onStartAct1March,
  onStartCampaignNode,
  onResolveBifurcation,
  onRecruitOutpostHero,
  onCompleteOutpost,
  onStartSideContract,
  onDispatchWorkContract,
  onStartMiniActStage,
  onAbortMiniAct,
  onOpenSpiritualChestTab,
  onOpenMarketTab,
}) => {
  const [outpostCandidates, setOutpostCandidates] = useState<UnitCustomizationDraft[]>([]);
  const [selectedWorkerId, setSelectedWorkerId] = useState<string>('');

  const nodes = run.campaignNodes ?? [];
  const contracts = run.sideContracts ?? [];
  const currentAct = run.currentAct ?? 1;
  const currentNodeIndex = run.currentNodeIndex ?? 1;
  const isAtBasePonto0 = !run.inActActive && !run.act2CheckpointUnlocked;
  const pendingLegacyCount = meta.pendingLegacyItems?.length ?? 0;
  const chestCount = meta.spiritualChest?.length ?? 0;

  const activeNode = useMemo(
    () => nodes.find((n) => !n.completed) ?? nodes[nodes.length - 1],
    [nodes],
  );

  // Reserve heroes eligible for Work Contract (permanent heroes only; must leave at least 1 other active hero)
  const eligibleWorkers = useMemo(() => {
    const activeOthers = (id: string) =>
      run.reserveSquad.filter((h) => h.draftId !== id && !h.exhausted).length;
    return run.reserveSquad.filter(
      (h) =>
        !h.isTemporaryMercenary &&
        h.draftId !== run.workContract?.draftId &&
        activeOthers(h.draftId) >= 1,
    );
  }, [run.reserveSquad, run.workContract]);

  const effectiveWorkerId =
    selectedWorkerId && eligibleWorkers.some((h) => h.draftId === selectedWorkerId)
      ? selectedWorkerId
      : (eligibleWorkers.find((h) => !run.deployedIds.includes(h.draftId))?.draftId ??
        eligibleWorkers[0]?.draftId ??
        '');

  const handleRollOutpost = () => {
    setOutpostCandidates(rollOutpostRecruitCandidates(run, meta));
  };

  return (
    <div className="space-y-4">
      {/* 4-Act Campaign Roadmap Strip */}
      <div className="rounded-xl border border-[#3f3122] bg-[#17120e] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-widest text-amber-300 flex items-center gap-1.5">
              <Compass className="w-3.5 h-3.5" />
              Linha do Tempo Condensada · Campanha em 4 Atos
            </div>
            <p className="text-xs text-[#b7ab98] mt-0.5">
              Checkpoints automáticos no início de cada Ato. Ferreiro Geométrico sobe de teto conforme o progresso continental.
            </p>
          </div>
          {run.actCheckpoint && (
            <div className="text-[11px] font-mono text-emerald-300 border border-emerald-500/35 bg-emerald-950/30 rounded-md px-2.5 py-1">
              Checkpoint: {run.actCheckpoint.savedAtLabel}
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {CAMPAIGN_ACTS.map((act) => {
            const isCurrent = currentAct === act.id && !run.act2CheckpointUnlocked;
            const isCompleted = act.id === 1 && Boolean(run.act2CheckpointUnlocked);
            const isNextCheckpoint = act.id === 2 && Boolean(run.act2CheckpointUnlocked);
            return (
              <div
                key={act.id}
                className={`rounded-lg border p-3 space-y-1.5 transition ${
                  isCompleted
                    ? 'border-emerald-500/45 bg-emerald-950/20'
                    : isCurrent || isNextCheckpoint
                      ? 'border-amber-400/60 bg-amber-950/20'
                      : 'border-[#2f251b] bg-[#120e0b] opacity-75'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-amber-200">
                    Ato {act.id} · Nv {act.levelRange}
                  </span>
                  <span className="text-[10px] font-mono text-[#c9b99a]">
                    Ferreiro +{act.blacksmithCap}
                  </span>
                </div>
                <div className="text-xs font-bold text-[#f7f1e3] leading-snug">{act.title}</div>
                <div className="text-[10px] text-[#9f9381]">{act.biomeSummary}</div>
                <div className="text-[10px] text-[#b7ab98] line-clamp-2">{act.loreHook}</div>
                <div className="pt-1 text-[10px] font-semibold">
                  {isCompleted ? (
                    <span className="text-emerald-300 flex items-center gap-1">
                      <CheckCircle2 className="w-3 h-3" /> Concluído · Checkpoint Ato 2
                    </span>
                  ) : isCurrent ? (
                    <span className="text-amber-300">Em Andamento · Nó {Math.min(7, currentNodeIndex)}/7</span>
                  ) : isNextCheckpoint ? (
                    <span className="text-sky-300">Checkpoint Gravado · Próxima Expansão</span>
                  ) : (
                    <span className="text-[#7e7262]">Previsto na Campanha</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Last Contract / Campaign Event Summary Banner */}
      {run.lastContractSummary && (
        <div className="rounded-xl border border-amber-500/45 bg-amber-950/25 px-4 py-3 text-xs text-amber-100 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-amber-300 shrink-0" />
            <span>{run.lastContractSummary}</span>
          </div>
        </div>
      )}

      {/* Ponto 0 — Base de Prontera Preparation Banner */}
      {isAtBasePonto0 && (
        <div className="rounded-xl border border-amber-400/50 bg-[#1c150f] p-4 space-y-3">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="text-xs font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                <MapPin className="w-4 h-4" />
                Ponto 0 · Base de Prontera (Preparação antes da Marcha)
              </div>
              <p className="text-xs text-[#d6cbb8]">
                O <span className="text-amber-200 font-semibold">Baú Espiritual</span> ({chestCount} itens) e a{' '}
                <span className="text-amber-200 font-semibold">Herança da Geração Anterior</span> ({pendingLegacyCount} itens) estão abertos agora.
                Ao partir para o Ato 1, o Checkpoint Inicial será salvo e o Baú Espiritual permanecerá selado até derrotar o Chefe do Ato 1.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onOpenSpiritualChestTab}
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/45 bg-amber-950/35 px-3 py-2 text-xs font-semibold text-amber-100 hover:bg-amber-900/45 transition whitespace-nowrap"
              >
                <Archive className="w-3.5 h-3.5" />
                Abrir Baú & Herança ({chestCount + pendingLegacyCount})
              </button>
              <button
                type="button"
                onClick={onOpenMarketTab}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#4a3723] bg-[#241b13] px-3 py-2 text-xs font-semibold text-[#e6dac6] hover:bg-[#312519] transition whitespace-nowrap"
              >
                <Hammer className="w-3.5 h-3.5 text-amber-300" />
                Ferreiro (+{getActRefineCap(1)}) & Mercado
              </button>
              <button
                type="button"
                disabled={healthyDeployedCount === 0}
                onClick={onStartAct1March}
                className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-4 py-2 text-xs font-bold text-[#15100a] hover:bg-amber-400 disabled:opacity-50 transition whitespace-nowrap"
              >
                <Swords className="w-4 h-4" />
                Partir para o Ato 1
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Act 1 Completed / Act 2 Checkpoint Banner */}
      {run.act2CheckpointUnlocked && (
        <div className="rounded-xl border border-emerald-500/55 bg-emerald-950/25 p-4 space-y-2.5">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div>
              <div className="text-xs font-bold uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
                <Crown className="w-4 h-4" />
                Ato 1 Concluído · Checkpoint do Ato 2 (Geffen / Glastheim) Gravado!
              </div>
              <p className="text-xs text-emerald-100/85 mt-1">
                O esquadrão limpou as fronteiras de Prontera e garantiu passagem segura para o oeste de Geffen.
                O Baú Espiritual foi reaberto na Base para você guardar suas peças de conjunto para as próximas jornadas ou continuar concluindo Contratos Secundários.
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenSpiritualChestTab}
              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3.5 py-2 text-xs font-bold text-[#0b1611] hover:bg-emerald-400 transition whitespace-nowrap shrink-0"
            >
              <Unlock className="w-3.5 h-3.5" />
              Guardar Espólios no Baú Espiritual
            </button>
          </div>
        </div>
      )}

      {/* 7-Node Act 1 Route Progression */}
      <div className="rounded-xl border border-[#3f3122] bg-[#17120e] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-sm font-bold text-[#f7f1e3] flex items-center gap-2">
              <Swords className="w-4 h-4 text-amber-400" />
              Trilha do Ato 1: A Expansão de Prontera (7 Nós)
            </h3>
            <p className="text-[11px] text-[#a79b89] mt-0.5">
              Rota sorteada:{' '}
              <span className="text-amber-200 font-semibold">
                {run.act1Route === 'prontera_sewers'
                  ? 'Esgotos de Prontera (Chefe: Matriarca dos Esgotos)'
                  : run.act1Route === 'prontera_woods'
                    ? 'Campos & Bosque de Prontera (Chefe: Salgueiro Ancião)'
                    : 'A definir na Bifurcação do Nó 2'}
              </span>
              {' · '}Escala proporcional ativa para <span className="font-mono text-[#f7f1e3]">{healthyDeployedCount}</span> herói(s) escalado(s).
              {(run.sabotageBossHpPenaltyPct ?? 0) > 0 && (
                <span className="text-emerald-300 font-semibold">
                  {' · '}Sabotagem ativa: Chefe -{run.sabotageBossHpPenaltyPct}% PV e -{run.sabotageEscortReduction ?? 0} escolta!
                </span>
              )}
            </p>
          </div>
          {run.inActActive && (
            <div className="text-[11px] font-mono text-amber-200/90 flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5 text-amber-400" />
              Em Marcha · Baú selado até Nó 7
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-2.5">
          {nodes.map((node) => {
            const isCurrent = !isAtBasePonto0 && activeNode?.id === node.id && !node.completed;
            const isLocked = isAtBasePonto0 || (!node.completed && !isCurrent);

            return (
              <div
                key={node.id}
                className={`rounded-lg border p-3 flex flex-col justify-between gap-2.5 transition ${
                  node.completed
                    ? 'border-emerald-500/40 bg-emerald-950/15'
                    : isCurrent
                      ? 'border-amber-400/70 bg-[#221a12] shadow-lg shadow-amber-950/30'
                      : 'border-[#2f251b] bg-[#120e0b] opacity-65'
                }`}
              >
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-1 text-[10px] font-mono">
                    <span className="uppercase tracking-wider text-amber-300 font-bold">
                      Nó {node.index} · {NODE_KIND_LABEL[node.kind] ?? node.kind}
                    </span>
                    {node.completed ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                    ) : isLocked ? (
                      <Lock className="w-3 h-3 text-[#7a6f60]" />
                    ) : (
                      <Flame className="w-3.5 h-3.5 text-amber-400" />
                    )}
                  </div>
                  <div className="text-xs font-bold text-[#f7f1e3]">{node.title}</div>
                  <p className="text-[11px] text-[#b7ab98] leading-relaxed">{node.subtitle}</p>
                  {node.arenaCard && (
                    <div className="text-[10px] font-mono text-[#9d907d] pt-1">
                      Ouro base +{node.arenaCard.guaranteedGold} · Bônus +{node.arenaCard.secondaryGoldBonus} ·{' '}
                      {node.arenaCard.enemies.length} inimigos base
                    </div>
                  )}
                </div>

                {/* Action Area for Active Node */}
                {isCurrent && (
                  <div className="pt-1 border-t border-[#3b2e20] space-y-2">
                    {node.kind === 'bifurcation' ? (
                      <button
                        type="button"
                        onClick={onResolveBifurcation}
                        className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-amber-500 px-3 py-2 text-xs font-bold text-[#15100a] hover:bg-amber-400 transition"
                      >
                        <GitBranch className="w-3.5 h-3.5" />
                        Sortear Bifurcação de Rota
                      </button>
                    ) : node.kind === 'outpost' ? (
                      <div className="space-y-2">
                        <div className="flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            onClick={onOpenMarketTab}
                            className="flex-1 inline-flex items-center justify-center gap-1 rounded-md border border-amber-400/45 bg-amber-950/30 px-2 py-1.5 text-[11px] font-semibold text-amber-100 hover:bg-amber-900/40"
                          >
                            <Hammer className="w-3 h-3" /> Ferreiro & Mercado
                          </button>
                          {!node.recruited && run.reserveSquad.length < 6 ? (
                            <button
                              type="button"
                              onClick={handleRollOutpost}
                              className="flex-1 inline-flex items-center justify-center gap-1 rounded-md border border-sky-400/45 bg-sky-950/30 px-2 py-1.5 text-[11px] font-semibold text-sky-100 hover:bg-sky-900/40"
                            >
                              <UserPlus className="w-3 h-3" /> Ver Recrutas (1/1 · 55g)
                            </button>
                          ) : node.recruited ? (
                            <div className="flex-1 inline-flex items-center justify-center gap-1 rounded-md border border-emerald-500/35 bg-emerald-950/25 px-2 py-1.5 text-[10px] font-semibold text-emerald-300">
                              <CheckCircle2 className="w-3 h-3" /> Recruta contratado (1/1)
                            </div>
                          ) : null}
                        </div>
                        <button
                          type="button"
                          onClick={onCompleteOutpost}
                          className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-2 text-xs font-bold text-[#0c1611] hover:bg-emerald-400 transition"
                        >
                          Descansar (+40% PV / +60% PM) & Avançar
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-1">
                        {node.id === 'node_2_bifurcation' && !run.act1Route && (
                          <div className="text-[10px] font-mono text-amber-200/90 text-center">
                            Rota aleatória revelada apenas ao iniciar o combate
                          </div>
                        )}
                        <button
                          type="button"
                          disabled={healthyDeployedCount === 0}
                          onClick={() => onStartCampaignNode(node.id)}
                          className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-amber-500 px-3 py-2 text-xs font-bold text-[#15100a] hover:bg-amber-400 disabled:opacity-50 transition"
                        >
                          <Swords className="w-3.5 h-3.5" />
                          {node.id === 'node_2_bifurcation' && !run.act1Route
                            ? 'Iniciar Combate · Nó 2 (Rota Secreta)'
                            : `Iniciar Combate · Nó ${node.index}`}
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Inline Outpost Recruit Panel when at Node 4, not yet recruited (limit 1), and candidates rolled */}
        {activeNode?.kind === 'outpost' &&
          !activeNode.recruited &&
          !isAtBasePonto0 &&
          outpostCandidates.length > 0 &&
          run.reserveSquad.length < 6 && (
          <div className="rounded-lg border border-sky-500/40 bg-sky-950/15 p-3 space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="text-xs font-bold text-sky-200 flex items-center gap-1.5">
                <UserPlus className="w-4 h-4" />
                Recrutamento do Posto Avançado — Limite: 1 Herói (55 Ouro · Roster {run.reserveSquad.length}/6)
              </div>
              <button
                type="button"
                onClick={handleRollOutpost}
                className="text-[11px] text-sky-300 hover:underline"
              >
                Re-sortear candidatos
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {outpostCandidates.map((cand) => {
                const prof = PROFESSION_DEFINITIONS[resolveProfessionId(cand.profession)];
                return (
                  <div
                    key={cand.draftId}
                    className="rounded-lg border border-[#3a2f24] bg-[#16110d] p-3 flex items-center justify-between gap-3"
                  >
                    <div>
                      <div className="text-xs font-bold text-[#f7f1e3]">{cand.label}</div>
                      <div className="text-[11px] text-[#b7ab98]">
                        {prof.name} · Nv {cand.level ?? 1} · {cand.skillPoints ?? 0} PH livres
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={run.gold < 55 || run.reserveSquad.length >= 6 || Boolean(activeNode.recruited)}
                      onClick={() => {
                        onRecruitOutpostHero(cand, 55);
                        setOutpostCandidates([]);
                      }}
                      className="rounded-md bg-sky-500 px-3 py-1.5 text-xs font-bold text-[#0b151c] hover:bg-sky-400 disabled:opacity-40 whitespace-nowrap"
                    >
                      Contratar · 55g
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* 7 Side Contracts Board */}
      <div className="rounded-xl border border-[#3f3122] bg-[#17120e] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-sm font-bold text-[#f7f1e3] flex items-center gap-2">
              <ScrollText className="w-4 h-4 text-amber-400" />
              Quadro de Contratos Secundários (7 Modalidades)
            </h3>
            <p className="text-[11px] text-[#a79b89] mt-0.5">
              Contratos opcionais liberam conforme você avança pelos Nós do Ato 1 — rendendo Fragmentos de Forja, peças de conjunto, enfraquecimento do Chefe e trabalho para reservas.
            </p>
          </div>
          {run.workContract && (
            <div className="text-[11px] font-mono text-sky-200 border border-sky-400/35 bg-sky-950/30 rounded-md px-2.5 py-1 flex items-center gap-1.5">
              <Briefcase className="w-3.5 h-3.5 text-sky-300" />
              Em Trabalho: {run.workContract.heroLabel.split(',')[0]} (+{run.workContract.expectedGold}g / +{run.workContract.expectedForgeFragments} Frag. no Ato 2)
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {contracts.map((contract) => {
            const unlocked = !isAtBasePonto0 && currentNodeIndex >= contract.unlockedAtNode;
            const isWork = contract.kind === 'work';
            const minDep = contract.minDeployed ?? 1;
            const maxDep = contract.maxDeployed ?? 6;
            const deployValid = healthyDeployedCount >= minDep && healthyDeployedCount <= maxDep;

            return (
              <div
                key={contract.id}
                className={`rounded-lg border p-3 flex flex-col justify-between gap-2.5 ${
                  contract.completed
                    ? 'border-emerald-500/40 bg-emerald-950/15'
                    : unlocked
                      ? 'border-[#4a3723] bg-[#1b1510]'
                      : 'border-[#2c231a] bg-[#120e0b] opacity-60'
                }`}
              >
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-1 text-[10px] font-mono">
                    <span className="text-amber-300 font-bold uppercase">
                      {CONTRACT_KIND_LABEL[contract.kind]}
                    </span>
                    {contract.completed ? (
                      <span className="text-emerald-300 font-bold">Concluído</span>
                    ) : !unlocked ? (
                      <span className="text-[#857867]">Libera Nó {contract.unlockedAtNode}</span>
                    ) : (
                      <span className="text-sky-300">Disponível</span>
                    )}
                  </div>
                  <div className="text-xs font-bold text-[#f7f1e3]">{contract.title}</div>
                  <p className="text-[11px] text-[#b7ab98] leading-snug">{contract.description}</p>
                  <div className="text-[10px] text-amber-200/90 pt-1">
                    Recompensa: {contract.rewardSummary}
                  </div>
                </div>

                {!contract.completed && unlocked && (
                  <div className="pt-1.5 border-t border-[#34281c]">
                    {isWork ? (
                      run.workContract ? (
                        <div className="text-[11px] text-sky-300 font-semibold">
                          Reserva já despachado para este Ato.
                        </div>
                      ) : eligibleWorkers.length === 0 ? (
                        <div className="text-[11px] text-[#9b8d7a]">
                          Recrute ao menos 2 heróis saudáveis para despachar 1 reserva.
                        </div>
                      ) : (
                        <div className="flex items-center gap-1.5">
                          <select
                            value={effectiveWorkerId}
                            onChange={(e) => setSelectedWorkerId(e.target.value)}
                            className="flex-1 min-w-0 rounded-md border border-[#4a3723] bg-[#120e0b] px-2 py-1.5 text-[11px] text-[#f7f1e3]"
                          >
                            {eligibleWorkers.map((h) => (
                              <option key={h.draftId} value={h.draftId}>
                                {h.label.split(',')[0]} (Nv {h.level ?? 1})
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            disabled={!effectiveWorkerId}
                            onClick={() => effectiveWorkerId && onDispatchWorkContract(effectiveWorkerId)}
                            className="rounded-md bg-sky-500 px-2.5 py-1.5 text-[11px] font-bold text-[#0b151c] hover:bg-sky-400 whitespace-nowrap"
                          >
                            Despachar
                          </button>
                        </div>
                      )
                    ) : (
                      <div className="space-y-1">
                        {!deployValid && (
                          <div className="text-[10px] text-rose-300">
                            Exige {minDep === maxDep ? minDep : `${minDep}–${maxDep}`} herói(s) escalado(s) (atual: {healthyDeployedCount}).
                          </div>
                        )}
                        <button
                          type="button"
                          disabled={!deployValid}
                          onClick={() => onStartSideContract(contract.id)}
                          className="w-full inline-flex items-center justify-center gap-1.5 rounded-md border border-amber-400/50 bg-amber-500/15 px-3 py-1.5 text-xs font-bold text-amber-200 hover:bg-amber-500/25 disabled:opacity-40 transition"
                        >
                          <Swords className="w-3.5 h-3.5" />
                          Aceitar Contrato
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}

          {/* 8th Modalidade: Mini-Ato Relâmpago (2 Etapas) */}
          {(() => {
            const mini = run.miniActProgress;
            const miniUnlocked = Boolean(mini && mini.status !== 'locked');
            const isBetween = mini?.status === 'between_stages';
            const isDone = mini?.status === 'completed';
            const isSewers = (mini?.routeBranch ?? run.act1Route) === 'prontera_sewers';
            const bossName = isSewers ? 'Executor Esqueleto' : 'Líder Besouro-Chifre';

            return (
              <div
                className={`rounded-lg border p-3 flex flex-col justify-between gap-2.5 ${
                  isDone
                    ? 'border-emerald-500/40 bg-emerald-950/15'
                    : isBetween
                      ? 'border-amber-400/75 bg-[#23190f] shadow-lg shadow-amber-950/30'
                      : miniUnlocked
                        ? 'border-amber-500/50 bg-[#1b1510]'
                        : 'border-[#2c231a] bg-[#120e0b] opacity-60'
                }`}
              >
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-1 text-[10px] font-mono">
                    <span className="text-amber-300 font-bold uppercase">
                      Mini-Ato · 2 Etapas Rápidas
                    </span>
                    {isDone ? (
                      <span className="text-emerald-300 font-bold">Concluído</span>
                    ) : isBetween ? (
                      <span className="text-amber-300 font-bold">Etapa 1/2 Concluída</span>
                    ) : miniUnlocked ? (
                      <span className="text-sky-300">Disponível</span>
                    ) : (
                      <span className="text-[#857867]">Libera Nó 6</span>
                    )}
                  </div>
                  <div className="text-xs font-bold text-[#f7f1e3]">
                    Expedição Relâmpago: {bossName}
                  </div>
                  <p className="text-[11px] text-[#b7ab98] leading-snug">
                    {isBetween
                      ? `Vanguarda vencida (+${mini?.stage1GoldEarned ?? 0}g / +${mini?.stage1FragmentsEarned ?? 0} Frag.). Recupere fôlego e decida: enfrentar ${bossName} agora ou encerrar guardando o espólio.`
                      : 'Etapa 1: combate curto de vanguarda (3–4 min) → recuperação 30% PV / 60% PM → escolha enfrentar o Mini-Chefe rápido (Etapa 2) ou encerrar.'}
                  </p>
                  <div className="text-[10px] text-amber-200/90 pt-1">
                    Recompensa Etapa 2: Peça Rara de Conjunto garantida + 3 Fragmentos + XP bônus
                  </div>
                </div>

                {miniUnlocked && !isDone && (
                  <div className="pt-1.5 border-t border-[#34281c] space-y-1.5">
                    {isBetween ? (
                      <div className="flex flex-col gap-1.5">
                        <button
                          type="button"
                          disabled={healthyDeployedCount === 0 || !onStartMiniActStage}
                          onClick={() => onStartMiniActStage?.(2)}
                          className="w-full inline-flex items-center justify-center gap-1.5 rounded-md bg-amber-500 px-3 py-1.5 text-xs font-bold text-[#15100a] hover:bg-amber-400 disabled:opacity-40 transition cursor-pointer whitespace-nowrap"
                        >
                          <Crown className="w-3.5 h-3.5" />
                          Enfrentar Mini-Chefe · Etapa 2
                        </button>
                        <button
                          type="button"
                          disabled={!onAbortMiniAct}
                          onClick={() => onAbortMiniAct?.()}
                          className="w-full inline-flex items-center justify-center gap-1.5 rounded-md border border-emerald-400/50 bg-emerald-950/35 px-3 py-1.5 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-900/45 transition cursor-pointer whitespace-nowrap"
                        >
                          Encerrar e Guardar Espólio
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={healthyDeployedCount === 0 || !onStartMiniActStage}
                        onClick={() => onStartMiniActStage?.(1)}
                        className="w-full inline-flex items-center justify-center gap-1.5 rounded-md border border-amber-400/50 bg-amber-500/15 px-3 py-1.5 text-xs font-bold text-amber-200 hover:bg-amber-500/25 disabled:opacity-40 transition cursor-pointer whitespace-nowrap"
                      >
                        <Swords className="w-3.5 h-3.5" />
                        Iniciar Mini-Ato · Etapa 1
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })()}
        </div>
      </div>

      {/* Diário de Rumores (Lore Clues bridging Act 1 → Acts 2, 3 & 4) */}
      <div className="rounded-xl border border-[#3f3122] bg-[#17120e] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-sm font-bold text-[#f7f1e3] flex items-center gap-2">
              <Compass className="w-4 h-4 text-amber-400" />
              Diário de Rumores · Pistas para os Próximos Atos
            </h3>
            <p className="text-[11px] text-[#a79b89] mt-0.5">
              Eventos de caminho após os Nós 1, 3 e 5 conectam a expansão de Prontera a Glastheim (Ato 2), Rekenber (Ato 3) e Morroc (Ato 4).
            </p>
          </div>
          <span className="font-mono text-xs font-bold text-amber-300 tabular-nums">
            {(run.loreClues ?? []).length}/3 pistas coletadas
          </span>
        </div>

        {(run.loreClues ?? []).length === 0 ? (
          <div className="rounded-lg border border-[#2d231a] bg-[#120e0b] px-3.5 py-3 text-xs text-[#8f8373]">
            Nenhuma pista registrada ainda. Conclua o Nó 1 (Arredores dos Portões) para encontrar o primeiro batedor sobrevivente da estrada de Geffen.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
            {(run.loreClues ?? []).map((clue) => {
              const regionColor =
                clue.regionTag === 'Glastheim'
                  ? 'text-violet-300'
                  : clue.regionTag === 'Rekenber'
                    ? 'text-sky-300'
                    : 'text-amber-300';
              return (
                <div
                  key={clue.id}
                  className="rounded-lg border border-[#3a2d20] bg-[#130f0b] p-3 space-y-1"
                >
                  <div className="text-[10px] font-mono font-bold uppercase tracking-wider">
                    <span className={regionColor}>{clue.regionTag}</span>
                    <span className="text-[#7c6f5e]"> · Nó {clue.unlockedAtNode}</span>
                  </div>
                  <div className="text-xs font-bold text-[#f7f1e3]">{clue.title}</div>
                  <p className="text-[11px] text-[#b7ab98] leading-snug">{clue.summary}</p>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

interface SpiritualChestPanelProps {
  run: RunState;
  meta: MetaProgressState;
  onWithdrawChestItem: (chestUid: number) => void;
  onDepositRunItem: (runItemUid: number) => void;
  onClaimLegacyItem: (legacyUid: number) => void;
  onStoreLegacyToChest: (legacyUid: number) => void;
  onDiscardLegacyItem: (legacyUid: number) => void;
  onRewindCheckpoint?: () => void;
  onAbandonWithLegacy?: () => void;
}

export const SpiritualChestPanel: React.FC<SpiritualChestPanelProps> = ({
  run,
  meta,
  onWithdrawChestItem,
  onDepositRunItem,
  onClaimLegacyItem,
  onStoreLegacyToChest,
  onDiscardLegacyItem,
  onRewindCheckpoint,
  onAbandonWithLegacy,
}) => {
  const locked = Boolean(run.inActActive);
  const legacyItems = meta.pendingLegacyItems ?? [];
  const chestItems = meta.spiritualChest ?? [];

  const unequippedRunItems: OwnedItemInstance[] = useMemo(
    () =>
      run.itemInstances.filter(
        (inst) => !run.reserveSquad.some((h) => getHeroUidForSlot(h, inst.slot) === inst.uid),
      ),
    [run.itemInstances, run.reserveSquad],
  );

  return (
    <div className="space-y-4">
      {/* Access Status Banner */}
      <div
        className={`rounded-xl border p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 ${
          locked
            ? 'border-rose-500/45 bg-rose-950/20'
            : 'border-emerald-500/45 bg-emerald-950/15'
        }`}
      >
        <div className="space-y-1">
          <div className="text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 text-[#f7f1e3]">
            {locked ? (
              <>
                <Lock className="w-4 h-4 text-rose-400" />
                Baú Espiritual Selado Durante o Ato Ativo
              </>
            ) : (
              <>
                <Unlock className="w-4 h-4 text-emerald-400" />
                Baú Espiritual & Herança Abertos (Fora de Ato)
              </>
            )}
          </div>
          <p className="text-xs text-[#c7bca9]">
            {locked
              ? 'Você já partiu em marcha pelo Ato 1. O Baú Espiritual reabrirá automaticamente ao derrotar o Chefe do Nó 7 (Checkpoint do Ato 2) ou ao rebobinar para o Ponto 0.'
              : 'Transfira peças de conjunto entre gerações de aventureiros! Itens guardados no Baú Espiritual permanecem seguros entre todas as runs.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {run.actCheckpoint && onRewindCheckpoint && (
            <button
              type="button"
              onClick={onRewindCheckpoint}
              className="inline-flex items-center gap-1.5 rounded-lg border border-sky-400/45 bg-sky-950/35 px-3 py-1.5 text-xs font-semibold text-sky-200 hover:bg-sky-900/45 whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Coração de Ymir · Rebobinar Checkpoint
            </button>
          )}
          {onAbandonWithLegacy && (
            <button
              type="button"
              onClick={onAbandonWithLegacy}
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/45 bg-amber-950/35 px-3 py-1.5 text-xs font-semibold text-amber-200 hover:bg-amber-900/45 whitespace-nowrap"
            >
              <Archive className="w-3.5 h-3.5" />
              Encerrar Run & Deixar Herança
            </button>
          )}
        </div>
      </div>

      {/* Legacy Inheritance Section */}
      <div className="rounded-xl border border-[#4a3723] bg-[#17120e] p-4 space-y-3">
        <div>
          <h3 className="font-display text-sm font-bold text-amber-200 flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-amber-400" />
            Herança da Geração Anterior (Geração #{Math.max(1, (meta.legacyGeneration ?? 1) - 1)}) · {legacyItems.length} itens
          </h3>
          <p className="text-[11px] text-[#a79b89] mt-0.5">
            Equipamentos deixados pelos aventureiros anteriores ao encerrar ou cair na expedição. Resgate para o esquadrão atual, arquive no Baú Espiritual ou descarte.
          </p>
        </div>

        {legacyItems.length === 0 ? (
          <div className="rounded-lg border border-[#2d231a] bg-[#120e0b] p-4 text-xs text-[#8f8373]">
            Nenhum espólio pendente da geração anterior. Ao encerrar uma run com “Deixar Herança”, todos os itens equipados e nas mochilas aparecerão aqui para o próximo esquadrão.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {legacyItems.map((item) => (
              <div
                key={item.uid}
                className="rounded-lg border border-amber-500/30 bg-[#1d1610] p-3 flex flex-col justify-between gap-2"
              >
                <div>
                  <div className={`text-xs font-bold ${RARITY_TEXT_CLASSES[item.rarity ?? 'normal']}`}>
                    {formatItemInstanceLabel(item)}
                  </div>
                  <div className="text-[10px] font-mono text-[#a79b89]">
                    {RARITY_LABELS[item.rarity ?? 'normal']} · Refino +{item.refineLevel}
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  <button
                    type="button"
                    disabled={locked}
                    onClick={() => onClaimLegacyItem(item.uid)}
                    className="flex-1 rounded-md bg-amber-500 px-2 py-1 text-[11px] font-bold text-[#15100a] hover:bg-amber-400 disabled:opacity-40"
                  >
                    Pegar
                  </button>
                  <button
                    type="button"
                    disabled={locked}
                    onClick={() => onStoreLegacyToChest(item.uid)}
                    className="flex-1 rounded-md border border-sky-400/45 bg-sky-950/35 px-2 py-1 text-[11px] font-semibold text-sky-200 hover:bg-sky-900/45 disabled:opacity-40"
                  >
                    Guardar no Baú
                  </button>
                  <button
                    type="button"
                    disabled={locked}
                    onClick={() => onDiscardLegacyItem(item.uid)}
                    className="rounded-md border border-rose-500/40 bg-rose-950/25 px-2 py-1 text-[11px] text-rose-300 hover:bg-rose-900/40 disabled:opacity-40"
                    title="Descartar item da herança"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Spiritual Chest Two-Column Transfer */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Chest Contents */}
        <div className="rounded-xl border border-[#3f3122] bg-[#17120e] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-sm font-bold text-sky-200 flex items-center gap-2">
              <Archive className="w-4 h-4 text-sky-400" />
              Baú Espiritual Permanente ({chestItems.length})
            </h3>
          </div>
          {chestItems.length === 0 ? (
            <div className="rounded-lg border border-[#2d231a] bg-[#120e0b] p-4 text-xs text-[#8f8373]">
              Seu Baú Espiritual está vazio. Deposite itens sobressalentes ou guarde peças de conjunto da Herança para montar combos entre runs.
            </div>
          ) : (
            <div className="space-y-2 max-h-96 overflow-y-auto tactical-scroll pr-1">
              {chestItems.map((item) => (
                <div
                  key={item.uid}
                  className="rounded-lg border border-[#382d22] bg-[#14100c] px-3 py-2 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className={`text-xs font-bold truncate ${RARITY_TEXT_CLASSES[item.rarity ?? 'normal']}`}>
                      {formatItemInstanceLabel(item)}
                    </div>
                    <div className="text-[10px] font-mono text-[#9d907d]">
                      {RARITY_LABELS[item.rarity ?? 'normal']} · Refino +{item.refineLevel}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={locked}
                    onClick={() => onWithdrawChestItem(item.uid)}
                    className="rounded-md border border-emerald-400/45 bg-emerald-950/35 px-2.5 py-1 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-900/45 disabled:opacity-40 whitespace-nowrap"
                  >
                    Retirar para Run
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Deposit From Current Run */}
        <div className="rounded-xl border border-[#3f3122] bg-[#17120e] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-sm font-bold text-[#f7f1e3] flex items-center gap-2">
              <Package className="w-4 h-4 text-amber-400" />
              Depositar da Run Atual ({unequippedRunItems.length} livres)
            </h3>
          </div>
          <p className="text-[11px] text-[#9d907d]">
            Apenas itens desequipados podem ser depositados no Baú Espiritual. Desequipe uma peça na aba Inventário se quiser arquivá-la.
          </p>
          {unequippedRunItems.length === 0 ? (
            <div className="rounded-lg border border-[#2d231a] bg-[#120e0b] p-4 text-xs text-[#8f8373]">
              Nenhum equipamento livre fora dos heróis para depositar no momento.
            </div>
          ) : (
            <div className="space-y-2 max-h-96 overflow-y-auto tactical-scroll pr-1">
              {unequippedRunItems.map((item) => (
                <div
                  key={item.uid}
                  className="rounded-lg border border-[#382d22] bg-[#14100c] px-3 py-2 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className={`text-xs font-bold truncate ${RARITY_TEXT_CLASSES[item.rarity ?? 'normal']}`}>
                      {formatItemInstanceLabel(item)}
                    </div>
                    <div className="text-[10px] font-mono text-[#9d907d]">
                      {RARITY_LABELS[item.rarity ?? 'normal']} · Refino +{item.refineLevel}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={locked}
                    onClick={() => onDepositRunItem(item.uid)}
                    className="rounded-md border border-sky-400/45 bg-sky-950/35 px-2.5 py-1 text-[11px] font-semibold text-sky-200 hover:bg-sky-900/45 disabled:opacity-40 whitespace-nowrap"
                  >
                    Depositar no Baú
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Small Legend Footer */}
      <div className="rounded-lg border border-[#2f251b] bg-[#130f0c] px-3.5 py-2.5 text-[11px] text-[#9c8f7d] flex flex-wrap items-center gap-3">
        <span className="inline-flex items-center gap-1">
          <Shield className="w-3.5 h-3.5 text-amber-400" />
          Baú Espiritual persiste para sempre entre gerações
        </span>
        <span className="inline-flex items-center gap-1">
          <Users className="w-3.5 h-3.5 text-sky-400" />
          Herança captura equipamentos equipados + mochilas ao encerrar a run
        </span>
      </div>
    </div>
  );
};
