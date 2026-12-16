import React from 'react';
import {
  ArrowRight,
  Coins,
  Crown,
  FlaskConical,
  Gem,
  ShoppingBag,
  Skull,
  Sparkles,
  Swords,
  UserPlus,
} from 'lucide-react';
import { MAIN_HAND_WEAPONS } from '../game/equipment';
import { PROFESSION_DEFINITIONS, resolveProfessionId } from '../game/professions';
import { MatchStats, TowerState } from '../game/types';
import { PartySummaryPanel } from './PartySummaryPanel';

interface TowerFloorSummaryModalProps {
  tower: TowerState;
  lastCombatStats?: MatchStats | null;
  onContinue: () => void;
}

export const TowerFloorSummaryModal: React.FC<TowerFloorSummaryModalProps> = ({
  tower,
  lastCombatStats,
  onContinue,
}) => {
  const result = tower.lastFloorResult;
  if (!result) return null;

  return (
    <div className="pointer-events-auto fixed inset-0 z-30 flex items-center justify-center bg-[#090706]/85 p-4">
      <div className="w-full max-w-4xl max-h-[92vh] overflow-y-auto tactical-scroll rounded-xl border border-indigo-500/45 bg-[#120f0d] p-6 shadow-2xl space-y-5">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#34261a] pb-4">
          <div className="flex items-center gap-3">
            <div
              className={`flex h-12 w-12 items-center justify-center rounded-xl border ${
                result.wasBossFloor
                  ? 'border-amber-500/60 bg-amber-500/15 text-amber-300'
                  : 'border-indigo-400/50 bg-indigo-500/15 text-indigo-300'
              }`}
            >
              {result.wasBossFloor ? (
                <Crown className="w-6 h-6" />
              ) : (
                <Swords className="w-6 h-6" />
              )}
            </div>
            <div>
              <h2 className="font-display text-lg sm:text-xl font-bold tracking-wide text-[#f7f1e3]">
                {result.wasBossFloor
                  ? `Guardião do Andar ${result.floorCleared} Derrotado!`
                  : `Andar ${result.floorCleared} Conquistado!`}
              </h2>
              <p className="text-xs text-[#b7ab98]">
                {result.floorTitle} ·{' '}
                <span className="text-emerald-300 font-semibold">
                  Recuperação pós-combate: +30% PV e +60% PM nos sobreviventes
                </span>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 font-mono text-xs tabular-nums">
            <div className="rounded-lg border border-amber-600/40 bg-[#1a140f] px-3 py-1.5 text-amber-300 font-bold flex items-center gap-1.5">
              <Coins className="w-3.5 h-3.5" />
              +{result.goldEarned} Ouro
              {result.goldSpentInCombat > 0 && (
                <span className="text-rose-300 font-normal">
                  (-{result.goldSpentInCombat} Mammonita)
                </span>
              )}
            </div>
            {result.bonusPotions > 0 && (
              <div className="rounded-lg border border-emerald-600/40 bg-emerald-950/25 px-2.5 py-1.5 text-emerald-300 font-bold flex items-center gap-1">
                <FlaskConical className="w-3.5 h-3.5" />+{result.bonusPotions} Poção
              </div>
            )}
            {(result.bonusGreaterPotions ?? 0) > 0 && (
              <div className="rounded-lg border border-emerald-400/50 bg-emerald-950/35 px-2.5 py-1.5 text-emerald-200 font-bold flex items-center gap-1">
                <FlaskConical className="w-3.5 h-3.5" />+{result.bonusGreaterPotions} Poção Sup.
              </div>
            )}
            {(result.bonusManaHerbs ?? 0) > 0 && (
              <div className="rounded-lg border border-sky-500/45 bg-sky-950/30 px-2.5 py-1.5 text-sky-300 font-bold">
                +{result.bonusManaHerbs} Erva Azul
              </div>
            )}
            {result.bonusAntidotes > 0 && (
              <div className="rounded-lg border border-teal-600/40 bg-teal-950/25 px-2.5 py-1.5 text-teal-300 font-bold">
                +{result.bonusAntidotes} Antídoto
              </div>
            )}
            {(result.bonusElementalOils ?? 0) > 0 && (
              <div className="rounded-lg border border-orange-500/45 bg-orange-950/30 px-2.5 py-1.5 text-orange-300 font-bold">
                +{result.bonusElementalOils} Óleo Elem.
              </div>
            )}
            {(result.bonusWardScrolls ?? 0) > 0 && (
              <div className="rounded-lg border border-violet-500/45 bg-violet-950/30 px-2.5 py-1.5 text-violet-300 font-bold">
                +{result.bonusWardScrolls} Perg. Barreira
              </div>
            )}
            {result.bonusOridecon > 0 && (
              <div className="rounded-lg border border-orange-500/45 bg-orange-950/30 px-2.5 py-1.5 text-orange-300 font-bold flex items-center gap-1">
                <Gem className="w-3.5 h-3.5" />+{result.bonusOridecon} Oridecon
              </div>
            )}
            {result.bonusElunium > 0 && (
              <div className="rounded-lg border border-cyan-500/45 bg-cyan-950/30 px-2.5 py-1.5 text-cyan-300 font-bold flex items-center gap-1">
                <Gem className="w-3.5 h-3.5" />+{result.bonusElunium} Elunium
              </div>
            )}
            {result.bonusSkillManuals > 0 && (
              <div className="rounded-lg border border-indigo-500/40 bg-indigo-950/35 px-2.5 py-1.5 text-indigo-200 font-bold flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5" />+{result.bonusSkillManuals} Manual de Técnica
              </div>
            )}
          </div>
        </div>

        {/* Loot & Pause Unlock Banners */}
        {(result.lootLabel || result.unlockedPause) && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {result.lootLabel && (
              <div className="rounded-lg border border-amber-600/40 bg-[#1a140f] px-3.5 py-2.5 text-xs">
                <div className="font-bold text-amber-300 uppercase tracking-wider text-[10px]">
                  Espólio Adicionado ao Arsenal Compartilhado
                </div>
                <div className="mt-0.5 text-sm font-bold text-[#f7f1e3]">
                  {result.lootLabel}
                </div>
              </div>
            )}
            {result.unlockedPause && (
              <div className="rounded-lg border border-indigo-400/50 bg-indigo-950/30 px-3.5 py-2.5 text-xs flex items-center gap-2.5">
                <ShoppingBag className="w-5 h-5 text-indigo-300 shrink-0" />
                <div>
                  <div className="font-bold text-indigo-200">
                    Pausa da Torre Aberta (A cada 3 Andares)
                  </div>
                  <div className="text-[#c8c0d8]">
                    Mercador, Ferreiro e Curandeiro disponíveis antes do Andar {tower.floor}.
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Permadeath Casualties */}
        {result.casualties.length > 0 && (
          <div className="rounded-xl border border-rose-500/45 bg-rose-950/25 p-4 space-y-2">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-rose-300">
              <Skull className="w-4 h-4" />
              Morte Permanente — Caídos no Andar {result.floorCleared} ({result.casualties.length})
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {result.casualties.map((c) => {
                const prof = PROFESSION_DEFINITIONS[c.profession]?.name ?? c.profession;
                return (
                  <div
                    key={c.draftId}
                    className="rounded-lg border border-rose-500/30 bg-[#1a1012] px-3 py-2 flex items-center justify-between text-xs"
                  >
                    <div>
                      <div className="font-bold text-rose-200">{c.label}</div>
                      <div className="text-[11px] text-rose-300/75">
                        {prof} · Nível {c.level}
                      </div>
                    </div>
                    <span className="text-[11px] font-semibold text-rose-400">
                      Registrado no Memorial
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Periodic Recruit Spotlight */}
        {result.recruitedHero && (
          <div className="rounded-xl border border-emerald-500/45 bg-emerald-950/20 p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-emerald-500/40 bg-emerald-500/15 text-emerald-300 shrink-0">
                <UserPlus className="w-5 h-5" />
              </div>
              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                  Novo Aliado Juntou-se à Escalada!
                </div>
                <div className="text-sm font-bold text-[#f7f1e3]">
                  {result.recruitedHero.label} · Nível {result.recruitedHero.level}
                </div>
                <div className="text-xs text-[#b7ab98]">
                  {PROFESSION_DEFINITIONS[resolveProfessionId(result.recruitedHero.profession)].name} ·{' '}
                  {MAIN_HAND_WEAPONS[result.recruitedHero.loadout.mainHand].name} ·{' '}
                  <strong className="text-amber-300">
                    {result.recruitedHero.skillPoints} pt(s) de habilidade livre(s)
                  </strong>
                </div>
              </div>
            </div>
            <div className="text-xs text-emerald-200 font-semibold">
              {tower.deployedIds.includes(result.recruitedHero.draftId)
                ? 'Escalado no grupo ativo'
                : 'Disponível na reserva para o próximo andar'}
            </div>
          </div>
        )}

        {/* Combat Impact XP Gains (Participants Only) */}
        {result.xpGains.length > 0 && (
          <div className="rounded-xl border border-[#3a2b1d] bg-[#16110d] p-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-amber-300">
                Experiência por Impacto em Combate
              </h3>
              <span className="text-[11px] text-[#9f917c]">
                Apenas combatentes ganham XP · Mínimo garantido + fração proporcional ao impacto em batalha
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {result.xpGains.map((g) => (
                <div
                  key={g.draftId}
                  className="rounded-lg border border-[#322519] bg-[#1c1611] px-3 py-2 text-xs space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-[#f4efe6] truncate">{g.unitName}</span>
                    {typeof g.impactPct === 'number' ? (
                      <span className="font-mono text-[10px] font-semibold text-amber-300 shrink-0 tabular-nums">
                        Impacto {g.impactPct}%
                      </span>
                    ) : (
                      <span className="text-[10px] font-semibold text-[#9f917c] shrink-0">
                        Combate
                      </span>
                    )}
                  </div>
                  <div className="flex items-center justify-between font-mono text-[11px] tabular-nums">
                    <span className="text-sky-300 font-bold">+{g.xpAdded} XP</span>
                    {g.newLevel > g.prevLevel ? (
                      <span className="font-bold text-amber-300">
                        Nv {g.prevLevel} → Nv {g.newLevel} (+{g.skillPointsGained} pt hab!)
                      </span>
                    ) : (
                      <span className="text-[#b7ab98]">
                        Nv {g.newLevel} ({g.currentXp}/{g.nextLevelXp ?? 'MAX'})
                      </span>
                    )}
                  </div>
                  {typeof g.floorXp === 'number' && typeof g.impactBonusXp === 'number' && (
                    <div className="text-[10px] font-mono text-[#9f917c] tabular-nums">
                      Mínimo +{g.floorXp} · Bônus impacto +{g.impactBonusXp}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Detailed Combat Stats Table */}
        <PartySummaryPanel stats={lastCombatStats} />

        {/* Continue CTA */}
        <div className="flex justify-end pt-1">
          <button
            onClick={onContinue}
            className="flex items-center gap-2 rounded-lg bg-indigo-500 px-6 py-2.5 text-sm font-bold text-[#0e0c18] shadow-lg hover:bg-indigo-400 transition cursor-pointer whitespace-nowrap shrink-0"
          >
            {result.unlockedPause
              ? `Abrir Pausa da Torre (Antes do Andar ${tower.floor})`
              : `Preparar para o Andar ${tower.floor}`}
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
