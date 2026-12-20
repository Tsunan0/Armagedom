import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Coins,
  Layers,
  Shield,
  Sparkles,
  Swords,
  Users,
} from 'lucide-react';
import { computeDerivedUnitStats } from '../game/classes';
import { PROFESSION_DEFINITIONS, resolveProfessionId } from '../game/professions';
import {
  CAMPAIGN_MAX_INITIAL_HEROES,
  CAMPAIGN_RECRUIT_CONTRACT_POINTS,
  GOLD_PER_LEFTOVER_CONTRACT_POINT,
  RECRUIT_STARTING_GOLD,
  RecruitCandidate,
} from '../game/recruitDraft';
import { UnitCustomizationDraft } from '../game/types';
import { AptitudeIcon } from './SetupOverlay';

interface RecruitDraftScreenProps {
  mode: 'act1' | 'tower';
  candidates: RecruitCandidate[];
  budget?: number;
  metaBonusGold?: number;
  pendingLegacyCount?: number;
  onCancel: () => void;
  onConfirm: (selectedDrafts: UnitCustomizationDraft[], remainingGold: number) => void;
}

export const RecruitDraftScreen: React.FC<RecruitDraftScreenProps> = ({
  mode,
  candidates,
  budget,
  metaBonusGold = 0,
  pendingLegacyCount = 0,
  onCancel,
  onConfirm,
}) => {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const isTower = mode === 'tower';
  const effectiveBudget =
    budget ?? (isTower ? RECRUIT_STARTING_GOLD : CAMPAIGN_RECRUIT_CONTRACT_POINTS);
  const maxHeroes = isTower ? 6 : CAMPAIGN_MAX_INITIAL_HEROES;

  const selectedCandidates = useMemo(
    () => candidates.filter((c) => selectedIds.includes(c.id)),
    [candidates, selectedIds],
  );

  const spentBudget = useMemo(
    () => selectedCandidates.reduce((sum, c) => sum + c.cost, 0),
    [selectedCandidates],
  );

  const remainingBudget = Math.max(0, effectiveBudget - spentBudget);
  const convertedStartingGold = isTower
    ? remainingBudget
    : remainingBudget * GOLD_PER_LEFTOVER_CONTRACT_POINT;

  const toggleCandidate = (cand: RecruitCandidate) => {
    setSelectedIds((prev) => {
      if (prev.includes(cand.id)) {
        return prev.filter((id) => id !== cand.id);
      }
      if (prev.length >= maxHeroes) {
        return prev;
      }
      if (cand.cost > remainingBudget) {
        return prev;
      }
      return [...prev, cand.id];
    });
  };

  return (
    <div className="pointer-events-auto fixed inset-0 z-20 flex flex-col bg-[#0d0a09] text-[#f4efe6] overflow-hidden">
      {/* Top Bar */}
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[#34261a] bg-[#161210] px-4 sm:px-6 py-3.5 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div
            className={`flex h-9 w-9 items-center justify-center rounded-lg border shrink-0 ${
              isTower
                ? 'border-indigo-400/50 bg-indigo-500/15 text-indigo-300'
                : 'border-amber-400/50 bg-amber-500/15 text-amber-300'
            }`}
          >
            {isTower ? <Layers className="w-5 h-5" /> : <Users className="w-5 h-5" />}
          </div>
          <div className="min-w-0">
            <h1 className="font-display text-base sm:text-lg font-bold tracking-wide text-[#f7f1e3] truncate">
              {isTower
                ? 'Recrutamento Inicial — Torre Infinita'
                : 'Ponto 0 · Base de Prontera — Contrato Inicial (Ato 1)'}
            </h1>
            <p className="text-xs text-[#a79c8e]">
              {isTower
                ? `8 aventureiros sorteados com classe, nível e equipamentos · Monte sua companhia com ${effectiveBudget} Ouro.`
                : `4 Pontos de Contrato (Nv 1 = 1 pt · Nv 2 = 2 pts · Nv 3 = 3 pts) · Máximo de ${maxHeroes} heróis iniciais · Sobra vira +${GOLD_PER_LEFTOVER_CONTRACT_POINT} Ouro/pt.`}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <div className="flex items-center gap-3 rounded-lg border border-[#3a2b1d] bg-[#100d0b] px-3.5 py-2 text-xs font-mono tabular-nums">
            <span className="flex items-center gap-1.5 font-bold text-amber-300">
              <Coins className="w-4 h-4" />
              {isTower
                ? `${remainingBudget} / ${effectiveBudget} Ouro`
                : `${remainingBudget} / ${effectiveBudget} Pts`}
            </span>
            <span className="text-[#5e4730]" aria-hidden="true">
              ·
            </span>
            <span className="text-[#e7ded0] font-semibold">
              {selectedCandidates.length}/{maxHeroes} recrutado{selectedCandidates.length === 1 ? '' : 's'}
            </span>
          </div>

          <button
            type="button"
            onClick={onCancel}
            className="flex items-center gap-1.5 rounded-lg border border-[#4a3723] bg-[#1e1813] px-3.5 py-2 text-xs font-semibold text-[#e7ded0] hover:bg-[#2a211a] transition cursor-pointer whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Voltar
          </button>
        </div>
      </header>

      {/* Main 8-Hero Grid */}
      <main className="flex-1 overflow-y-auto tactical-scroll p-4 sm:p-6">
        <div className="mx-auto max-w-[1380px] space-y-4">
          {!isTower && pendingLegacyCount > 0 && (
            <div className="rounded-xl border border-amber-500/55 bg-amber-950/30 px-4 py-3 text-xs text-amber-100 flex flex-wrap items-center justify-between gap-2">
              <span>
                <strong className="text-amber-300">Herança da Geração Anterior:</strong>{' '}
                Aventureiros anteriores deixaram <strong className="font-mono tabular-nums">{pendingLegacyCount}</strong> item(ns) no Ponto 0. Após confirmar sua equipe inicial, você poderá coletar, guardar no Baú Espiritual ou descartar a herança na Base de Prontera!
              </span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#b7ab98]">
            <span>
              {isTower
                ? 'Sugestões de formação inicial: 3 Recrutas (Nv 1–2) · 2 Veteranos (Nv 2–3) · 1 Campeão (Nv 3–4) + 1 Recruta.'
                : 'Combinações possíveis: 3 Recrutas Nv 1 (3 pts + 45 Ouro) · 2 Veteranos Nv 2 (4 pts) · 1 Campeão Nv 3 + 1 Recruta Nv 1 (4 pts) · Até 6 heróis ao longo do Ato.'}
            </span>
            <span className="font-mono tabular-nums text-[#9f917c]">
              {isTower
                ? `Ouro não gasto permanece no baú inicial${metaBonusGold > 0 ? ` (+${metaBonusGold} bônus da Vila)` : ''}.`
                : `Sobra convertida: +${convertedStartingGold} Ouro${metaBonusGold > 0 ? ` (+${metaBonusGold} Vila)` : ''}.`}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            {candidates.map((cand) => {
              const isSelected = selectedIds.includes(cand.id);
              const atHeroCap = !isSelected && selectedIds.length >= maxHeroes;
              const canAfford = cand.cost <= remainingBudget;
              const disabled = !isSelected && (!canAfford || atHeroCap);

              const profKey = resolveProfessionId(cand.draft.profession);
              const prof = PROFESSION_DEFINITIONS[profKey];
              const derived = computeDerivedUnitStats(
                profKey,
                cand.draft.race,
                cand.draft.loadout,
                cand.draft.humanBonusAttrs,
                cand.draft.baseAttributesOverride,
                undefined,
                cand.draft.skills,
                cand.draft.allocatedAttributes,
                cand.draft.level ?? 1,
              );
              const attrs = derived.attributes;

              const tierAccent =
                cand.tier === 'high'
                  ? 'text-amber-300'
                  : cand.tier === 'mid'
                    ? 'text-sky-300'
                    : 'text-emerald-300';

              return (
                <article
                  key={cand.id}
                  className={`flex flex-col justify-between rounded-xl border p-4 transition ${
                    isSelected
                      ? isTower
                        ? 'border-indigo-400 bg-[#191727]'
                        : 'border-amber-400 bg-[#1d1710]'
                      : disabled
                        ? 'border-[#2a2017] bg-[#120e0c] opacity-60'
                        : 'border-[#3a2b1d] bg-[#16110e] hover:border-[#624a32]'
                  }`}
                >
                  <div className="space-y-3">
                    {/* Kicker + Price */}
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className={`font-semibold ${tierAccent}`}>
                        {cand.tierLabel} · Nv {cand.draft.level ?? 1}
                      </span>
                      <span className="font-mono font-bold text-amber-300 tabular-nums flex items-center gap-1 shrink-0">
                        <Coins className="w-3.5 h-3.5" />
                        {isTower ? `${cand.cost} Ouro` : `${cand.cost} pt${cand.cost > 1 ? 's' : ''}`}
                      </span>
                    </div>

                    {/* Hero Name & Profession */}
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span style={{ color: prof.colorHex }} className="shrink-0">
                        <AptitudeIcon aptitude={profKey} className="w-5 h-5" />
                      </span>
                      <div className="min-w-0">
                        <h2 className="font-display text-sm font-bold text-[#f7f1e3] truncate">
                          {cand.draft.label}
                        </h2>
                        <div className="text-[11px] text-[#9f917c] truncate">
                          {prof.name} · {prof.roleBadge}
                        </div>
                      </div>
                    </div>

                    {/* Derived Combat Stats */}
                    <div className="grid grid-cols-6 gap-1 border-y border-[#2c2117] py-2 text-center font-mono text-[11px] tabular-nums">
                      <div>
                        <div className="text-[10px] text-[#8f826f]">PV</div>
                        <div className="font-bold text-emerald-400">{derived.maxHp}</div>
                      </div>
                      <div>
                        <div className="text-[10px] text-[#8f826f]">PM</div>
                        <div className="font-bold text-indigo-300">{derived.maxPm}</div>
                      </div>
                      <div title="PA Máximo (FOR) / Recuperação por turno (AGI)">
                        <div className="text-[10px] text-[#8f826f]">PA</div>
                        <div className="font-bold text-amber-300">
                          {derived.maxPa}
                          <span className="text-[9px] text-amber-200/80 font-normal">
                            /{derived.paRegen}
                          </span>
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-[#8f826f]">RD</div>
                        <div className="font-bold text-[#f4efe6]">
                          {derived.physicalRd}/{derived.magicRd}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-[#8f826f]">ESQ</div>
                        <div className="font-bold text-sky-300">+{derived.baseFlee}</div>
                      </div>
                      <div>
                        <div className="text-[10px] text-[#8f826f]">MOV</div>
                        <div className="font-bold text-amber-200">{derived.speed}</div>
                      </div>
                    </div>

                    {/* Primary Attributes */}
                    <div className="flex items-center justify-between font-mono text-[11px] text-[#b7ab98] tabular-nums">
                      <span>FOR {attrs.FOR}</span>
                      <span>DEX {attrs.DEX}</span>
                      <span>AGI {attrs.AGI}</span>
                      <span>INT {attrs.INT}</span>
                      <span>VIG {attrs.VIG}</span>
                    </div>

                    {/* Equipment */}
                    <div className="space-y-1">
                      <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#c7b9a3]">
                        <Shield className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                        Equipamentos
                      </div>
                      <p className="text-xs text-[#e7ded0] leading-relaxed">
                        {cand.equipmentLines.join(' · ')}
                      </p>
                    </div>

                    {/* Learned Skills */}
                    <div className="space-y-1">
                      <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#c7b9a3]">
                        <Sparkles className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                        Habilidades ({cand.learnedSkillNames.length})
                      </div>
                      <p className="text-xs text-[#b7ab98] leading-relaxed">
                        {cand.learnedSkillNames.length > 0
                          ? cand.learnedSkillNames.join(' · ')
                          : 'Manobras Básicas'}
                      </p>
                    </div>
                  </div>

                  {/* Recruit / Remove Action */}
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => toggleCandidate(cand)}
                    className={`mt-4 flex w-full items-center justify-center gap-1.5 rounded-lg border px-4 py-2 text-xs font-bold transition cursor-pointer disabled:cursor-not-allowed whitespace-nowrap shrink-0 ${
                      isSelected
                        ? isTower
                          ? 'border-indigo-400 bg-indigo-500 text-[#0e0c18] hover:bg-indigo-400'
                          : 'border-amber-400 bg-amber-500 text-[#140e09] hover:bg-amber-400'
                        : disabled
                          ? 'border-[#2e2319] bg-[#18120e] text-[#7a6d5c]'
                          : 'border-[#4a3723] bg-[#211a14] text-[#f4efe6] hover:border-amber-400 hover:text-amber-200'
                    }`}
                  >
                    {isSelected ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        Recrutado (Remover)
                      </>
                    ) : atHeroCap ? (
                      `Limite de ${maxHeroes} heróis`
                    ) : disabled ? (
                      isTower ? `Ouro insuficiente (${cand.cost}g)` : `Pontos insuficientes (${cand.cost} pts)`
                    ) : isTower ? (
                      `Recrutar · ${cand.cost} Ouro`
                    ) : (
                      `Contratar · ${cand.cost} pt${cand.cost > 1 ? 's' : ''}`
                    )}
                  </button>
                </article>
              );
            })}
          </div>
        </div>
      </main>

      {/* Bottom Sticky Confirmation Footer */}
      <footer className="border-t border-[#34261a] bg-[#161210] px-4 sm:px-6 py-3 shrink-0">
        <div className="mx-auto max-w-[1380px] flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 text-xs">
            {selectedCandidates.length === 0 ? (
              <span className="text-[#9f917c]">
                Selecione pelo menos 1 personagem acima para formar sua equipe inicial.
              </span>
            ) : (
              <div className="flex flex-wrap items-center gap-2 text-[#e7ded0]">
                <span className="font-semibold text-amber-300">Companhia Selecionada:</span>
                <span>
                  {selectedCandidates
                    .map((c) => `${c.draft.label} (Nv ${c.draft.level ?? 1})`)
                    .join(' · ')}
                </span>
                <span className="text-[#5e4730]" aria-hidden="true">
                  |
                </span>
                <span className="font-mono tabular-nums text-emerald-300">
                  Baú inicial: {convertedStartingGold + metaBonusGold} Ouro
                </span>
              </div>
            )}
          </div>

          <button
            type="button"
            disabled={selectedCandidates.length === 0}
            onClick={() =>
              onConfirm(
                selectedCandidates.map((c) => c.draft),
                convertedStartingGold,
              )
            }
            className={`flex items-center gap-2 rounded-lg px-5 py-2.5 text-xs font-bold shadow-lg transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap shrink-0 ${
              isTower
                ? 'bg-indigo-500 text-[#0e0c18] hover:bg-indigo-400'
                : 'bg-amber-500 text-[#140e09] hover:bg-amber-400'
            }`}
          >
            <Swords className="w-4 h-4" />
            {isTower
              ? `Confirmar Equipe (${selectedCandidates.length}) & Abrir Torre`
              : `Confirmar Esquadrão (${selectedCandidates.length}) & Ir à Base de Prontera`}
          </button>
        </div>
      </footer>
    </div>
  );
};
