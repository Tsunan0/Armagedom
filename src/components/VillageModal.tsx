import React from 'react';
import {
  ArrowLeft,
  Award,
  BookOpen,
  Building2,
  CheckCircle2,
  Flame,
  Shield,
  Sparkles,
  Swords,
  Users,
} from 'lucide-react';
import {
  getNextBuildingUpgradeCost,
  VILLAGE_BUILDING_ORDER,
  VILLAGE_BUILDINGS,
} from '../game/metaProgression';
import { MetaProgressState, VillageBuildingId } from '../game/types';

interface VillageModalProps {
  metaProgress: MetaProgressState;
  onUpgradeBuilding: (buildingId: VillageBuildingId) => void;
  onBack: () => void;
}

const BUILDING_ICONS: Record<VillageBuildingId, React.ReactNode> = {
  ancestralArsenal: <Swords className="w-5 h-5 text-amber-300" />,
  mercenaryTavern: <Users className="w-5 h-5 text-sky-300" />,
  scholarGarden: <BookOpen className="w-5 h-5 text-emerald-300" />,
  relicSanctuary: <Shield className="w-5 h-5 text-violet-300" />,
};

export const VillageModal: React.FC<VillageModalProps> = ({
  metaProgress,
  onUpgradeBuilding,
  onBack,
}) => {
  return (
    <div className="pointer-events-auto fixed inset-0 z-20 flex items-center justify-center bg-[#090706]/86 backdrop-blur-sm p-3 sm:p-5">
      <div className="flex h-[92vh] max-h-[820px] w-full max-w-5xl flex-col rounded-xl border border-[#4a3723] bg-[#120f0d]/96 shadow-2xl overflow-hidden">
        {/* Top Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#36281b] bg-[#191410]/95 px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-amber-500/45 bg-amber-500/15 text-amber-300">
              <Building2 className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold tracking-wide text-[#f7f1e3]">
                Vila dos Fragmentos de Glória
              </h2>
              <p className="text-xs text-[#b7ab98]">
                Construções permanentes preservadas entre todas as suas expedições no Ato 1
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2 rounded-lg border border-amber-500/45 bg-amber-950/35 px-3.5 py-2">
              <Sparkles className="w-4 h-4 text-amber-300" />
              <span className="font-mono text-sm font-bold text-amber-200 tabular-nums">
                {metaProgress.gloryShards} Fragmentos de Glória
              </span>
            </div>

            <button
              onClick={onBack}
              className="flex items-center gap-1.5 rounded-lg border border-[#4a3723] bg-[#211a14] px-3.5 py-2 text-xs font-semibold text-[#e7ded0] hover:bg-[#2d231a] transition cursor-pointer whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-amber-400" />
              Voltar ao Menu
            </button>
          </div>
        </div>

        {/* Career Summary Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 border-b border-[#2e2217] bg-[#15110e] px-5 py-3">
          <div className="rounded-lg border border-[#3a2b1d] bg-[#100d0a] px-3 py-2">
            <div className="text-[10px] font-bold uppercase tracking-wider text-[#9f917c]">
              Expedições Iniciadas
            </div>
            <div className="font-mono text-base font-bold text-[#f7f1e3] tabular-nums">
              {metaProgress.totalRunsAttempted}
            </div>
          </div>
          <div className="rounded-lg border border-[#3a2b1d] bg-[#100d0a] px-3 py-2">
            <div className="text-[10px] font-bold uppercase tracking-wider text-[#9f917c]">
              Vitórias no Ato 1
            </div>
            <div className="font-mono text-base font-bold text-emerald-300 tabular-nums">
              {metaProgress.totalRunsCompleted}
            </div>
          </div>
          <div className="rounded-lg border border-[#3a2b1d] bg-[#100d0a] px-3 py-2">
            <div className="text-[10px] font-bold uppercase tracking-wider text-[#9f917c]">
              Arenas Conquistadas
            </div>
            <div className="font-mono text-base font-bold text-sky-300 tabular-nums">
              {metaProgress.totalArenasCleared}
            </div>
          </div>
          <div className="rounded-lg border border-[#3a2b1d] bg-[#100d0a] px-3 py-2">
            <div className="text-[10px] font-bold uppercase tracking-wider text-[#9f917c]">
              Chefes Abatidos
            </div>
            <div className="font-mono text-base font-bold text-amber-300 tabular-nums">
              {metaProgress.totalBossesDefeated}
            </div>
          </div>
        </div>

        {/* Buildings Grid */}
        <div className="flex-1 overflow-y-auto tactical-scroll p-5 grid grid-cols-1 md:grid-cols-2 gap-4">
          {VILLAGE_BUILDING_ORDER.map((bId) => {
            const def = VILLAGE_BUILDINGS[bId];
            const curLevel = metaProgress.buildings[bId] ?? 0;
            const nextCost = getNextBuildingUpgradeCost(metaProgress, bId);
            const canAfford = nextCost !== null && metaProgress.gloryShards >= nextCost;

            return (
              <div
                key={bId}
                className="flex flex-col justify-between rounded-xl border border-[#4a3723] bg-[#18130f] p-4 space-y-4"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[#4a3723] bg-[#110d0a]">
                        {BUILDING_ICONS[bId]}
                      </div>
                      <div>
                        <h3 className="font-display text-sm font-bold text-[#f7f1e3]">
                          {def.name}
                        </h3>
                        <p className="text-[11px] text-[#b7ab98]">{def.subtitle}</p>
                      </div>
                    </div>
                    <span className="rounded-md border border-amber-500/40 bg-amber-950/35 px-2 py-0.5 font-mono text-xs font-bold text-amber-300 tabular-nums shrink-0">
                      Nv {curLevel}/{def.maxLevel}
                    </span>
                  </div>

                  {/* Level 1-3 Perks */}
                  <div className="space-y-1.5">
                    {def.levelDescriptions.map((desc, idx) => {
                      const tier = idx + 1;
                      const unlocked = curLevel >= tier;
                      const isNext = curLevel + 1 === tier;
                      return (
                        <div
                          key={tier}
                          className={`flex items-start gap-2 rounded-lg border px-2.5 py-2 text-xs ${
                            unlocked
                              ? 'border-emerald-600/45 bg-emerald-950/25 text-emerald-200'
                              : isNext
                                ? 'border-amber-500/40 bg-[#1f1812] text-[#e7ded0]'
                                : 'border-[#2e2217] bg-[#120e0b] text-[#8b7d69]'
                          }`}
                        >
                          {unlocked ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                          ) : (
                            <Award className="w-3.5 h-3.5 text-amber-400/70 shrink-0 mt-0.5" />
                          )}
                          <span>{desc}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="pt-2 border-t border-[#2e2217]">
                  {nextCost !== null ? (
                    <button
                      onClick={() => onUpgradeBuilding(bId)}
                      disabled={!canAfford}
                      className={`w-full flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-xs font-bold transition cursor-pointer disabled:cursor-not-allowed ${
                        canAfford
                          ? 'bg-amber-600 text-[#140e09] hover:bg-amber-500'
                          : 'border border-[#3a2b1d] bg-[#120e0b] text-[#8b7d69] opacity-70'
                      }`}
                    >
                      <Flame className="w-3.5 h-3.5" />
                      Melhorar para Nv {curLevel + 1} · {nextCost} Fragmentos
                    </button>
                  ) : (
                    <div className="w-full rounded-lg border border-emerald-600/40 bg-emerald-950/25 px-4 py-2 text-center text-xs font-bold text-emerald-300">
                      Edifício no Nível Máximo
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Footer Rule Reminder */}
        <div className="border-t border-[#36281b] bg-[#17120e] px-5 py-2.5 text-[11px] text-[#9f917c] flex flex-wrap items-center justify-between gap-2">
          <span>
            Fórmula de Recompensa ao fim de cada Run: (Arenas × 15) + (Chefes × 100) + (Desafios Secundários × 10)
          </span>
        </div>
      </div>
    </div>
  );
};
