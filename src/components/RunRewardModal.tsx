import React, { useState } from 'react';
import {
  Archive,
  BookOpen,
  CheckCircle2,
  CircleDot,
  Coins,
  Gem,
  Shield,
  Sparkles,
  Swords,
  Trophy,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { computeDerivedUnitStats } from '../game/classes';
import { ELEMENT_META } from '../game/elements';
import {
  AMULETS,
  ARMORS,
  MAIN_HAND_WEAPONS,
  OFF_HAND_ITEMS,
  RINGS,
} from '../game/equipment';
import { getRelicSanctuaryBonuses } from '../game/metaProgression';
import { getUnitSkills } from '../game/monsters';
import {
  APTITUDE_DEFINITIONS,
  PROFICIENCY_CATEGORIES,
  PROFICIENCY_ORDER,
  PROFICIENCY_XP_THRESHOLDS,
  getActiveLevel4Passives,
  getXpForNextLevel,
} from '../game/proficiencies';
import { RACE_DEFINITIONS } from '../game/races';
import {
  MatchStats,
  MetaProgressState,
  ProficiencyBranch,
  ProficiencyCategoryId,
  RunState,
} from '../game/types';
import { PartySummaryPanel } from './PartySummaryPanel';
import { AptitudeIcon } from './SetupOverlay';

interface RunRewardModalProps {
  run: RunState;
  stats?: MatchStats;
  metaProgress?: MetaProgressState;
  onUseTome: (draftId: string, category: ProficiencyCategoryId) => void;
  onChooseBranch: (
    draftId: string,
    category: ProficiencyCategoryId,
    branch: ProficiencyBranch,
  ) => void;
  onSelectReward: (optionId: string) => void;
}

export const RunRewardModal: React.FC<RunRewardModalProps> = ({
  run,
  stats,
  metaProgress,
  onUseTome,
  onChooseBranch,
  onSelectReward,
}) => {
  const [showConsultModal, setShowConsultModal] = useState(false);
  const [selectedHeroId, setSelectedHeroId] = useState<string>(
    () => run.deployedIds[0] ?? run.reserveSquad[0]?.draftId ?? '',
  );

  const availableTomes = (Object.entries(run.tomes) as Array<
    [ProficiencyCategoryId, number | undefined]
  >).filter(([, count]) => (count ?? 0) > 0);

  const pendingBranches: Array<{
    draftId: string;
    heroName: string;
    category: ProficiencyCategoryId;
    level: number;
  }> = [];

  for (const hero of run.reserveSquad) {
    for (const [catKey, prog] of Object.entries(hero.proficiencies)) {
      if (prog && prog.level >= 3 && !prog.branch) {
        pendingBranches.push({
          draftId: hero.draftId,
          heroName: hero.label,
          category: catKey as ProficiencyCategoryId,
          level: prog.level,
        });
      }
    }
  }

  const sanctuary = metaProgress ? getRelicSanctuaryBonuses(metaProgress) : undefined;
  const activeHero =
    run.reserveSquad.find((h) => h.draftId === selectedHeroId) ??
    run.reserveSquad[0];

  const activeHeroDerived = activeHero
    ? computeDerivedUnitStats(
        activeHero.aptitude,
        activeHero.race,
        activeHero.loadout,
        activeHero.humanBonusAttrs,
        activeHero.baseAttributesOverride,
        sanctuary,
      )
    : null;

  const activeHeroArmorElem = activeHero
    ? activeHero.loadout.armorElement ??
      run.imbuedArmors?.[activeHero.loadout.armor] ??
      activeHero.element
    : 'Neutro';
  const activeHeroWeaponElem = activeHero
    ? run.imbuedMainHands?.[activeHero.loadout.mainHand] ??
      activeHero.loadout.imbuedElement
    : undefined;

  return (
    <div className="pointer-events-auto fixed inset-0 z-30 flex items-center justify-center bg-[#090706]/85 backdrop-blur-sm p-4">
      <div className="w-full max-w-4xl max-h-[90vh] flex flex-col rounded-xl border border-amber-700/55 bg-[#14100d] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#3a2b1d] bg-[#1c1612] px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-amber-500/45 bg-amber-500/15 text-amber-300">
              <Trophy className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold tracking-wide text-[#f7f1e3]">
                Arena Conquistada — {run.lastMissionName ?? 'Vitória Tática'}
              </h2>
              <p className="text-xs text-[#b7ab98]">
                {typeof run.lastGoldEarned === 'number' && run.lastGoldEarned > 0
                  ? `+${run.lastGoldEarned} Moedas de Ouro saqueadas`
                  : 'Vitória registrada'}
                {run.lastSecondaryCompleted
                  ? ` (inclui +${run.lastSecondaryBonusGold ?? 0}G de Desafio Secundário +10 Fragmentos de Glória!)`
                  : ''}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => setShowConsultModal(true)}
              className="flex items-center gap-1.5 rounded-lg border border-amber-500/55 bg-[#261d14] px-3 py-1.5 text-xs font-bold text-amber-200 hover:bg-[#33261a] transition cursor-pointer whitespace-nowrap shrink-0"
            >
              <Users className="w-3.5 h-3.5 text-amber-300" />
              Consultar Personagens
            </button>
            <span className="flex items-center gap-1.5 font-mono text-xs font-bold text-amber-300 tabular-nums">
              <Coins className="w-3.5 h-3.5 text-amber-400" />
              {run.gold} Ouro
            </span>
            <span className="text-[#4a3723]">|</span>
            <span className="font-mono text-xs font-semibold text-[#e7ded0] tabular-nums">
              Arenas: {run.act1Stats.arenasCompleted}/24
            </span>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto tactical-scroll p-5 space-y-5">
          {/* Rescued Hero Banner */}
          {run.lastRescuedHero && (
            <div className="rounded-xl border border-emerald-500/55 bg-emerald-950/30 p-3.5 flex items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-emerald-500/50 bg-emerald-500/20 text-emerald-300">
                <UserPlus className="w-5 h-5" />
              </div>
              <div className="text-xs">
                <div className="font-bold text-emerald-200">
                  Novo Herói Resgatado para a Reserva: {run.lastRescuedHero.label}!
                </div>
                <div className="text-[#d6cbb8]">
                  Raça: {RACE_DEFINITIONS[run.lastRescuedHero.race].name}
                  {run.lastRescuedHero.isRareAptitude ? ' · Aptidão Rara (+40% XP)' : ''} · Equipamento adicionado ao Baú da Companhia.
                </div>
              </div>
            </div>
          )}

          {/* Combat Party Summary */}
          <PartySummaryPanel stats={stats} />

          {/* Combat XP Summary */}
          {run.lastXpGains.length > 0 && (
            <div className="space-y-2">
              <div className="text-xs font-bold uppercase tracking-wider text-amber-300/90">
                Experiência Adquirida em Combate
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {run.lastXpGains.map((gain, idx) => {
                  const catDef = PROFICIENCY_CATEGORIES[gain.category];
                  const hero = run.reserveSquad.find((d) => d.draftId === gain.draftId);
                  const prog = hero?.proficiencies[gain.category];
                  const nextThresh = prog ? getXpForNextLevel(prog.level) : null;
                  const leveled = gain.newLevel > gain.prevLevel;

                  return (
                    <div
                      key={`${gain.draftId}_${gain.category}_${idx}`}
                      className={`rounded-lg border p-3 text-xs ${
                        leveled
                          ? 'border-amber-500/60 bg-amber-950/25'
                          : 'border-[#3a2b1d] bg-[#1a1511]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-[#f4efe6] truncate">
                          {gain.unitName}
                        </span>
                        <span className="font-mono text-[11px] font-bold text-emerald-400 shrink-0 tabular-nums">
                          +{gain.xpAdded} XP
                        </span>
                      </div>
                      <div className="mt-1 flex items-center justify-between text-[11px] text-[#b7ab98]">
                        <span>{catDef.shortName}</span>
                        <span className="font-mono tabular-nums text-amber-300">
                          Nv {gain.newLevel}
                          {leveled ? ' (Subiu!)' : ''}
                        </span>
                      </div>
                      {prog && (
                        <div className="mt-1.5 text-[10px] font-mono text-[#9f917c] tabular-nums">
                          XP: {prog.xp}
                          {nextThresh ? ` / ${nextThresh}` : ' (Máximo)'}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Mandatory Level 3 Specialization Choices */}
          {pendingBranches.length > 0 && (
            <div className="rounded-xl border border-amber-500/55 bg-[#201811] p-4 space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-300">
                <Sparkles className="w-4 h-4 shrink-0" />
                Especialização de Nível 3 Desbloqueada (Escolha Permanente na Run)
              </div>
              <div className="space-y-3">
                {pendingBranches.map((pb) => {
                  const catDef = PROFICIENCY_CATEGORIES[pb.category];
                  return (
                    <div
                      key={`${pb.draftId}_${pb.category}`}
                      className="rounded-lg border border-[#4a3723] bg-[#14100d] p-3 space-y-2.5"
                    >
                      <div className="text-xs font-bold text-[#f4efe6]">
                        {pb.heroName} — {catDef.name} (Nv {pb.level})
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                        {([catDef.branchA, catDef.branchB] as const).map((br) => (
                          <button
                            key={br.id}
                            onClick={() => onChooseBranch(pb.draftId, pb.category, br.id)}
                            className="rounded-lg border border-[#4d3b27] bg-[#1b1511] p-3 text-left hover:border-amber-400 hover:bg-[#241b14] transition cursor-pointer space-y-1"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-bold text-amber-300">
                                Ramo {br.id}: {br.name}
                              </span>
                              <span className="text-[10px] text-[#b7ab98]">{br.subtitle}</span>
                            </div>
                            <p className="text-[11px] text-[#e7ded0]">
                              Nv 3: {br.level3Skill.name} — {br.level3Skill.description}
                            </p>
                            <p className="text-[10px] text-emerald-300">
                              Nv 4 Passiva: {br.level4PassiveName} ({br.level4PassiveDesc})
                            </p>
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Training Tomes Inventory */}
          {availableTomes.length > 0 && (
            <div className="rounded-xl border border-[#4a3723] bg-[#191410] p-4 space-y-3">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-sky-300">
                <BookOpen className="w-4 h-4 shrink-0" />
                Tomos de Treinamento Disponíveis (+1 Nível Imediato)
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {availableTomes.map(([cat, count]) => {
                  const catDef = PROFICIENCY_CATEGORIES[cat];
                  return (
                    <div
                      key={cat}
                      className="rounded-lg border border-[#3a2b1d] bg-[#120e0b] p-3 space-y-2"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-bold text-[#f4efe6]">
                          Tomo de {catDef.shortName}
                        </span>
                        <span className="font-mono font-bold text-amber-300 tabular-nums">
                          {count}x disponível
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {run.reserveSquad.map((hero) => {
                          const prog = hero.proficiencies[cat] ?? { level: 1, xp: 1 };
                          const isMax = prog.level >= 5;
                          return (
                            <button
                              key={hero.draftId}
                              disabled={isMax}
                              onClick={() => onUseTome(hero.draftId, cat)}
                              className="rounded border border-sky-600/45 bg-sky-950/35 px-2.5 py-1 text-[11px] font-semibold text-sky-200 hover:bg-sky-800/45 disabled:opacity-35 transition cursor-pointer disabled:cursor-not-allowed whitespace-nowrap shrink-0"
                            >
                              {hero.label.split(',')[0]} (Nv {prog.level})
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Reward Options (Pick 1 of 3) */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-amber-300">
                Escolha 1 Espólio para Guardar no Baú e Voltar ao Acampamento
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {run.rewardChoices.map((opt) => {
                const icon =
                  opt.kind === 'gold' ? (
                    <Coins className="w-5 h-5 text-amber-300" />
                  ) : opt.kind === 'weapon' ? (
                    <Swords className="w-5 h-5 text-amber-300" />
                  ) : opt.kind === 'offhand' ? (
                    <Shield className="w-5 h-5 text-sky-300" />
                  ) : opt.kind === 'armor' ? (
                    <Shield className="w-5 h-5 text-slate-200" />
                  ) : opt.kind === 'ring' ? (
                    <CircleDot className="w-5 h-5 text-yellow-300" />
                  ) : opt.kind === 'amulet' ? (
                    <Gem className="w-5 h-5 text-violet-300" />
                  ) : (
                    <BookOpen className="w-5 h-5 text-emerald-300" />
                  );

                const kindLabel =
                  opt.kind === 'gold'
                    ? 'Tesouro'
                    : opt.kind === 'weapon'
                      ? 'Arma'
                      : opt.kind === 'offhand'
                        ? 'Secundária'
                        : opt.kind === 'armor'
                          ? 'Armadura'
                          : opt.kind === 'ring'
                            ? 'Anel'
                            : opt.kind === 'amulet'
                              ? 'Amuleto'
                              : 'Tomo +1 Nv';

                return (
                  <button
                    key={opt.id}
                    onClick={() => onSelectReward(opt.id)}
                    className="group flex flex-col justify-between rounded-xl border border-[#4a3723] bg-[#1a1511] p-4 text-left hover:border-amber-400 hover:bg-[#231b15] transition cursor-pointer space-y-3"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#4a3723] bg-[#120e0b]">
                          {icon}
                        </div>
                        <span className="text-[10px] font-bold uppercase tracking-wider text-amber-300/90">
                          {kindLabel}
                        </span>
                      </div>
                      <h3 className="font-display text-sm font-bold text-[#f7f1e3]">
                        {opt.title}
                      </h3>
                      <p className="text-xs text-[#b7ab98] leading-relaxed">
                        {opt.subtitle}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 text-xs font-bold text-amber-300 group-hover:text-amber-200 pt-1 border-t border-[#322519]">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Recolher Espólio
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Footer Info */}
        <div className="border-t border-[#3a2b1d] bg-[#1a1410] px-5 py-2.5 text-[11px] text-[#9f917c] flex flex-wrap items-center justify-between gap-2">
          <span>
            Distrito em curso (10 Atos até o Mini-Chefe) · Descanso &amp; Mercado surgem nos Atos 5–9 ou entre distritos · Ao concluir o distrito, os demais evoluem · XP: Nv 2 ({PROFICIENCY_XP_THRESHOLDS[2]}) · Nv 3 ({PROFICIENCY_XP_THRESHOLDS[3]}) · Nv 4 ({PROFICIENCY_XP_THRESHOLDS[4]}) · Nv 5 ({PROFICIENCY_XP_THRESHOLDS[5]})
          </span>
        </div>
      </div>

      {/* Hero Consultation Nested Modal */}
      {showConsultModal && activeHero && activeHeroDerived && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#060504]/85 backdrop-blur-sm p-4">
          <div className="w-full max-w-4xl max-h-[88vh] flex flex-col rounded-xl border border-amber-600/55 bg-[#120e0b] shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between gap-3 border-b border-[#3a2b1d] bg-[#1b1510] px-5 py-3.5">
              <div className="flex items-center gap-2.5">
                <Users className="w-4 h-4 text-amber-300" />
                <h3 className="font-display text-base font-bold text-[#f7f1e3]">
                  Consultar Personagens &amp; Baú da Companhia
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowConsultModal(false)}
                className="flex items-center gap-1 rounded-md border border-[#4a3723] bg-[#211a14] px-2.5 py-1 text-xs font-semibold text-[#e7ded0] hover:border-amber-500/60 transition cursor-pointer whitespace-nowrap shrink-0"
              >
                <X className="w-3.5 h-3.5" />
                Fechar
              </button>
            </div>

            {/* Hero Tabs */}
            <div className="flex flex-wrap gap-1.5 border-b border-[#2e2217] bg-[#16110d] px-5 py-2.5">
              {run.reserveSquad.map((hero) => {
                const isSelected = hero.draftId === activeHero.draftId;
                const isDeployed = run.deployedIds.includes(hero.draftId);
                const d = computeDerivedUnitStats(
                  hero.aptitude,
                  hero.race,
                  hero.loadout,
                  hero.humanBonusAttrs,
                  hero.baseAttributesOverride,
                  sanctuary,
                );
                const hpNow = hero.exhausted ? 0 : hero.startingHp ?? d.maxHp;
                return (
                  <button
                    key={hero.draftId}
                    type="button"
                    onClick={() => setSelectedHeroId(hero.draftId)}
                    className={`flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs transition cursor-pointer whitespace-nowrap shrink-0 ${
                      isSelected
                        ? 'border-amber-400 bg-amber-950/40 text-amber-200 font-bold'
                        : 'border-[#3a2b1d] bg-[#1a1410] text-[#d6cbb8] hover:border-amber-600/50'
                    }`}
                  >
                    <AptitudeIcon aptitude={hero.aptitude} className="w-3.5 h-3.5 text-amber-300" />
                    <span>{hero.label.split(',')[0]}</span>
                    <span className="font-mono text-[10px] text-[#9f917c] tabular-nums">
                      PV {hpNow}/{d.maxHp}
                    </span>
                    <span
                      className={`text-[10px] ${
                        hero.exhausted
                          ? 'text-rose-400'
                          : isDeployed
                            ? 'text-sky-300'
                            : 'text-[#8b7d69]'
                      }`}
                    >
                      {hero.exhausted ? 'Exausto' : isDeployed ? 'Ativo' : 'Reserva'}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Selected Hero Full Inspection */}
            <div className="flex-1 overflow-y-auto tactical-scroll p-5 space-y-4">
              {/* Identity + Core Vitals */}
              <div className="rounded-xl border border-[#3a2b1d] bg-[#18130f] p-4 flex flex-wrap items-start justify-between gap-4">
                <div className="flex items-center gap-3">
                  <div className="flex h-11 w-11 items-center justify-center rounded-lg border border-amber-500/45 bg-[#100d0a] text-amber-300">
                    <AptitudeIcon aptitude={activeHero.aptitude} className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-display text-base font-bold text-[#f7f1e3]">
                        {activeHero.label}
                      </span>
                      <span
                        className="rounded px-1.5 py-0.5 text-[10px] font-bold"
                        style={{
                          color: ELEMENT_META[activeHeroArmorElem].colorHex,
                          border: `1px solid ${ELEMENT_META[activeHeroArmorElem].colorHex}55`,
                          backgroundColor: `${ELEMENT_META[activeHeroArmorElem].colorHex}14`,
                        }}
                      >
                        Defesa: {activeHeroArmorElem}
                      </span>
                    </div>
                    <div className="text-xs text-[#b7ab98]">
                      {RACE_DEFINITIONS[activeHero.race].name} ·{' '}
                      {APTITUDE_DEFINITIONS[activeHero.aptitude].name}
                      {activeHero.isRareAptitude ? ' · Aptidão Rara (+40% XP)' : ''}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5 text-xs font-mono tabular-nums">
                  <div className="rounded border border-[#2f2318] bg-[#110d0a] px-2.5 py-1.5">
                    <div className="text-[10px] font-sans text-[#9f917c]">PV</div>
                    <div className="font-bold text-emerald-300">
                      {activeHero.exhausted
                        ? 0
                        : activeHero.startingHp ?? activeHeroDerived.maxHp}
                      /{activeHeroDerived.maxHp}
                    </div>
                  </div>
                  <div className="rounded border border-[#2f2318] bg-[#110d0a] px-2.5 py-1.5">
                    <div className="text-[10px] font-sans text-[#9f917c]">PM</div>
                    <div className="font-bold text-sky-300">
                      {activeHero.startingPm ?? activeHeroDerived.maxPm}/{activeHeroDerived.maxPm}
                    </div>
                  </div>
                  <div className="rounded border border-[#2f2318] bg-[#110d0a] px-2.5 py-1.5">
                    <div className="text-[10px] font-sans text-[#9f917c]">RD Fís/Mág</div>
                    <div className="font-bold text-[#f4efe6]">
                      {activeHeroDerived.physicalRd}/{activeHeroDerived.magicRd}
                    </div>
                  </div>
                  <div className="rounded border border-[#2f2318] bg-[#110d0a] px-2.5 py-1.5">
                    <div className="text-[10px] font-sans text-[#9f917c]">ESQ</div>
                    <div className="font-bold text-teal-300">{activeHeroDerived.baseFlee}</div>
                  </div>
                  <div className="rounded border border-[#2f2318] bg-[#110d0a] px-2.5 py-1.5">
                    <div className="text-[10px] font-sans text-[#9f917c]">Desl</div>
                    <div className="font-bold text-amber-200">{activeHeroDerived.speed}</div>
                  </div>
                  <div className="rounded border border-[#2f2318] bg-[#110d0a] px-2.5 py-1.5">
                    <div className="text-[10px] font-sans text-[#9f917c]">Inic</div>
                    <div className="font-bold text-amber-300">
                      {activeHeroDerived.initMod >= 0 ? '+' : ''}
                      {activeHeroDerived.initMod}
                    </div>
                  </div>
                </div>
              </div>

              {/* Attributes & Equipped Gear */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="rounded-xl border border-[#3a2b1d] bg-[#16110d] p-3.5 space-y-2">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
                    Atributos Derivados
                  </div>
                  <div className="grid grid-cols-5 gap-2 text-center font-mono tabular-nums">
                    {(['FOR', 'DEX', 'AGI', 'INT', 'VIG'] as const).map((attr) => (
                      <div
                        key={attr}
                        className="rounded border border-[#2f2318] bg-[#100d0a] py-2"
                      >
                        <div className="text-[10px] text-[#9f917c]">{attr}</div>
                        <div className="text-sm font-bold text-[#f4efe6]">
                          {activeHeroDerived.attributes[attr]}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-xl border border-[#3a2b1d] bg-[#16110d] p-3.5 space-y-1.5 text-xs">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
                    Equipamento Atual
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px] text-[#d6cbb8]">
                    <div>
                      <span className="text-[#8b7d69]">Principal:</span>{' '}
                      <span className="font-semibold text-[#f4efe6]">
                        {MAIN_HAND_WEAPONS[activeHero.loadout.mainHand].name}
                      </span>
                      {activeHeroWeaponElem ? ` [${activeHeroWeaponElem}]` : ''}
                    </div>
                    <div>
                      <span className="text-[#8b7d69]">Secundária:</span>{' '}
                      <span className="font-semibold text-[#f4efe6]">
                        {OFF_HAND_ITEMS[activeHero.loadout.offHand].name}
                      </span>
                    </div>
                    <div>
                      <span className="text-[#8b7d69]">Armadura:</span>{' '}
                      <span className="font-semibold text-[#f4efe6]">
                        {ARMORS[activeHero.loadout.armor].name}
                      </span>
                      {` [${activeHeroArmorElem}]`}
                    </div>
                    <div>
                      <span className="text-[#8b7d69]">Anel:</span>{' '}
                      <span className="font-semibold text-[#f4efe6]">
                        {RINGS[activeHero.loadout.ring].name}
                      </span>
                    </div>
                    <div className="sm:col-span-2">
                      <span className="text-[#8b7d69]">Amuleto:</span>{' '}
                      <span className="font-semibold text-[#f4efe6]">
                        {AMULETS[activeHero.loadout.amulet].name}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Proficiencies */}
              <div className="rounded-xl border border-[#3a2b1d] bg-[#16110d] p-3.5 space-y-2.5">
                <div className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
                  Proficiências &amp; Progresso
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                  {PROFICIENCY_ORDER.map((catId) => {
                    const prog = activeHero.proficiencies[catId] ?? { level: 1, xp: 1 };
                    const next = getXpForNextLevel(prog.level);
                    return (
                      <div
                        key={catId}
                        className="rounded-lg border border-[#2f2318] bg-[#100d0a] p-2.5 text-[11px]"
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-semibold text-[#e7ded0] truncate">
                            {PROFICIENCY_CATEGORIES[catId].shortName}
                          </span>
                          <span className="font-mono font-bold text-amber-300 shrink-0 tabular-nums">
                            Nv {prog.level}
                            {prog.branch ? ` (${prog.branch})` : ''}
                          </span>
                        </div>
                        <div className="mt-1 font-mono text-[10px] text-[#9f917c] tabular-nums">
                          XP: {prog.xp}
                          {next ? ` / ${next}` : ' (Máx)'}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Skills & Lv4 Passives */}
              <div className="rounded-xl border border-[#3a2b1d] bg-[#16110d] p-3.5 space-y-2">
                <div className="text-[11px] font-bold uppercase tracking-wider text-sky-300">
                  Habilidades &amp; Passivas Ativas
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {getUnitSkills('combatant', undefined, activeHero)
                    .filter((sk) => sk.id !== 'dodge')
                    .map((sk) => (
                      <span
                        key={sk.id}
                        title={sk.description}
                        className="rounded border border-[#3a2b1d] bg-[#100d0a] px-2 py-1 text-[11px] text-[#e7ded0]"
                      >
                        <span className="font-semibold text-amber-200">{sk.name}</span>{' '}
                        <span className="font-mono text-[10px] text-[#9f917c] tabular-nums">
                          ({sk.paCost}PA{sk.pmCost > 0 ? `·${sk.pmCost}PM` : ''})
                        </span>
                      </span>
                    ))}
                  {getActiveLevel4Passives(PROFICIENCY_ORDER, activeHero.proficiencies).map(
                    (p) => (
                      <span
                        key={p.id}
                        title={p.desc}
                        className="rounded border border-emerald-500/40 bg-emerald-950/30 px-2 py-1 text-[11px] text-emerald-300"
                      >
                        ★ {p.name}
                      </span>
                    ),
                  )}
                </div>
              </div>

              {/* Company Chest Quick Overview */}
              <div className="rounded-xl border border-[#3a2b1d] bg-[#16110d] p-3.5 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-300">
                    <Archive className="w-3.5 h-3.5" />
                    Baú da Companhia (Itens Desbloqueados)
                  </div>
                  <span className="font-mono text-[11px] text-[#d6cbb8] tabular-nums">
                    Ouro: {run.gold} · Poções: {run.potions} · Antídotos: {run.antidotes}
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px] text-[#b7ab98]">
                  <div>
                    <span className="text-[#8b7d69]">Armas ({run.unlockedMainHands.length}):</span>{' '}
                    {run.unlockedMainHands.map((id) => MAIN_HAND_WEAPONS[id].name).join(', ')}
                  </div>
                  <div>
                    <span className="text-[#8b7d69]">Secundárias ({run.unlockedOffHands.length}):</span>{' '}
                    {run.unlockedOffHands
                      .filter((id) => id !== 'none')
                      .map((id) => OFF_HAND_ITEMS[id].name)
                      .join(', ') || 'Nenhuma'}
                  </div>
                  <div>
                    <span className="text-[#8b7d69]">Armaduras ({run.unlockedArmors.length}):</span>{' '}
                    {run.unlockedArmors.map((id) => ARMORS[id].name).join(', ')}
                  </div>
                  <div>
                    <span className="text-[#8b7d69]">Acessórios:</span>{' '}
                    {[
                      ...run.unlockedRings
                        .filter((id) => id !== 'none')
                        .map((id) => RINGS[id].name),
                      ...run.unlockedAmulets
                        .filter((id) => id !== 'none')
                        .map((id) => AMULETS[id].name),
                    ].join(', ') || 'Nenhum'}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
