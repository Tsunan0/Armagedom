import React from 'react';
import {
  BookOpen,
  Check,
  Lock,
  Plus,
  RotateCcw,
  Shield,
  Sparkles,
  Swords,
} from 'lucide-react';
import {
  computeCanonicalAttributeCap,
  computeQuadraticTierBonus,
} from '../game/canonicalCombat';
import { computeDerivedUnitStats } from '../game/classes';
import { sanitizeLoadoutForCombatant } from '../game/equipment';
import { PROFESSION_DEFINITIONS, resolveProfessionId } from '../game/professions';
import {
  applyDexCooldownReduction,
  canInvestSkillPoint,
  computeDexCooldownReduction,
  getScaledSkillPmCost,
  getSkillLevel,
  getSkillTreeForProfession,
  getSkillTreeNode,
  getSpentAttributePoints,
  getSpentSkillPoints,
  getXpForNextHeroLevel,
  isSkillPrerequisiteMet,
  RESPEC_GOLD_COST,
} from '../game/skillTree';
import {
  AttributeKey,
  SkillTreeNode,
  UnitCustomizationDraft,
} from '../game/types';
import { SkillIconTile } from './SpriteVisuals';

interface SkillTreePanelProps {
  draft: UnitCustomizationDraft;
  onInvestSkill: (skillId: string) => void;
  onInvestAttribute?: (attr: AttributeKey) => void;
  onRespec: () => void;
  metaBonus?: { hpBonus?: number; magicRdBonus?: number };
  isRunMode?: boolean;
  respecCostGold?: number;
  canAffordRespec?: boolean;
  availableManuals?: number;
  onUseManual?: () => void;
  onChangeLevel?: (level: number) => void;
}

const TIER_TITLES: Record<1 | 2 | 3, string> = {
  1: 'Nível I — Fundamentos da Profissão',
  2: 'Nível II — Técnicas Avançadas',
  3: 'Nível III — Maestria da 1ª Classe',
};

const ATTRIBUTE_META: Array<{
  key: AttributeKey;
  label: string;
  hint: string;
  accent: string;
  hasQuadraticTier?: boolean;
}> = [
  { key: 'FOR', label: 'FOR', hint: 'ATQ + patamar 10 em 10 · Mochila (4+FOR)', accent: 'text-rose-300', hasQuadraticTier: true },
  { key: 'AGI', label: 'AGI', hint: 'ASPD (piso 0,30s) · Esquiva · Mov', accent: 'text-emerald-300' },
  { key: 'VIG', label: 'VIG', hint: 'PV · DEF (÷2) · Poção · Resist. Status', accent: 'text-amber-300' },
  { key: 'INT', label: 'INT', hint: 'MATQ + patamar 10 em 10 · PM · DEFM · Cura', accent: 'text-violet-300', hasQuadraticTier: true },
  { key: 'DEX', label: 'DEX', hint: 'Precisão · Conjuração (÷60) · ATQ/MATQ (÷5)', accent: 'text-sky-300' },
  { key: 'SOR', label: 'SOR', hint: 'Crítico · Esq. Perf. (÷10) · Proc · ATQ (÷3)', accent: 'text-yellow-300' },
];

export const SkillTreePanel: React.FC<SkillTreePanelProps> = ({
  draft,
  onInvestSkill,
  onInvestAttribute,
  onRespec,
  metaBonus,
  isRunMode = false,
  respecCostGold = RESPEC_GOLD_COST,
  canAffordRespec = true,
  availableManuals = 0,
  onUseManual,
  onChangeLevel,
}) => {
  const profession = resolveProfessionId(draft.profession);
  const profDef = PROFESSION_DEFINITIONS[profession];
  const nodes = getSkillTreeForProfession(profession);
  const heroLevel = Math.max(1, draft.level ?? 1);
  const heroXp = draft.xp ?? 0;
  const nextXp = getXpForNextHeroLevel(heroLevel);
  const availablePoints = Math.max(0, draft.skillPoints ?? 0);
  const spentPoints = getSpentSkillPoints(draft.skills);
  const availableAttrPoints = Math.max(0, draft.attributePoints ?? 0);
  const spentAttrPoints = getSpentAttributePoints(draft.allocatedAttributes);

  const cleanLoadout = sanitizeLoadoutForCombatant(draft.loadout, profession);
  const derived = computeDerivedUnitStats(
    profession,
    draft.race,
    cleanLoadout,
    draft.humanBonusAttrs,
    draft.baseAttributesOverride,
    metaBonus,
    draft.skills,
    draft.allocatedAttributes,
    heroLevel,
  );
  const attributeCap = derived.attributeCap ?? computeCanonicalAttributeCap(heroLevel);
  const dexCdReduction = computeDexCooldownReduction(derived.attributes.DEX);
  const baseAttrsForCap = draft.baseAttributesOverride ?? profDef.baseAttributes;

  const tiers: Array<{ tier: 1 | 2 | 3; list: SkillTreeNode[] }> = (
    [1, 2, 3] as const
  )
    .map((t) => ({
      tier: t,
      list: nodes.filter((n) => n.tier === t),
    }))
    .filter((group) => group.list.length > 0);

  const canRespecNow =
    (spentPoints > 0 || spentAttrPoints > 0) && (!isRunMode || canAffordRespec);

  return (
    <div className="space-y-4">
      {/* Header Strip */}
      <div className="rounded-xl border border-[#4a3723] bg-[#18130f] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-display text-sm sm:text-base font-bold text-[#f7f1e3]">
                Evolução & Árvore — {profDef.name}
              </h3>
              <span className="font-mono text-xs font-bold text-amber-300 tabular-nums">
                Nv {heroLevel}
              </span>
              {isRunMode && (
                <span className="font-mono text-[11px] text-[#9f917c] tabular-nums">
                  · XP {heroXp}
                  {nextXp ? `/${nextXp}` : ' (Máx)'}
                </span>
              )}
            </div>
            <p className="text-xs text-[#b7ab98]">{profDef.weaponRuleSummary}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Arena Free Level Selector */}
            {!isRunMode && onChangeLevel && (
              <div className="flex items-center gap-1 rounded-lg border border-[#3a2b1d] bg-[#110d0a] px-2 py-1 text-xs">
                <span className="text-[11px] text-[#9f917c] mr-1">Nível:</span>
                <button
                  type="button"
                  disabled={heroLevel <= 1}
                  onClick={() => onChangeLevel(Math.max(1, heroLevel - 1))}
                  className="h-6 w-6 rounded border border-[#4a3723] bg-[#211a14] font-mono font-bold text-[#f4efe6] hover:bg-[#2d231a] disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
                >
                  -
                </button>
                <span className="px-1.5 font-mono font-bold text-amber-300 tabular-nums">
                  Nv {heroLevel}
                </span>
                <button
                  type="button"
                  disabled={heroLevel >= 10}
                  onClick={() => onChangeLevel(Math.min(10, heroLevel + 1))}
                  className="h-6 w-6 rounded border border-[#4a3723] bg-[#211a14] font-mono font-bold text-[#f4efe6] hover:bg-[#2d231a] disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
                >
                  +
                </button>
              </div>
            )}

            {/* Available Skill Points Readout */}
            <div
              className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 font-mono text-xs font-bold tabular-nums ${
                availablePoints > 0
                  ? 'border-amber-400/75 bg-amber-950/45 text-amber-200'
                  : 'border-[#3a2b1d] bg-[#110d0a] text-[#9f917c]'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-300 shrink-0" />
              Hab: {availablePoints}
            </div>

            {/* Available Attribute Points Readout */}
            {onInvestAttribute && (
              <div
                className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 font-mono text-xs font-bold tabular-nums ${
                  availableAttrPoints > 0
                    ? 'border-emerald-400/75 bg-emerald-950/45 text-emerald-200'
                    : 'border-[#3a2b1d] bg-[#110d0a] text-[#9f917c]'
                }`}
              >
                <Plus className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                Atrib: {availableAttrPoints}
              </div>
            )}

            {/* Use Skill Manual (Run Mode) */}
            {isRunMode && availableManuals > 0 && onUseManual && (
              <button
                type="button"
                onClick={onUseManual}
                className="flex items-center gap-1.5 rounded-lg border border-sky-500/55 bg-sky-950/40 px-3 py-1.5 text-xs font-bold text-sky-200 hover:bg-sky-900/50 transition cursor-pointer whitespace-nowrap shrink-0"
              >
                <BookOpen className="w-3.5 h-3.5 text-sky-300" />
                Usar Manual +1 Pt ({availableManuals})
              </button>
            )}

            {/* Respec Button (Resets Skills + Attributes) */}
            <button
              type="button"
              onClick={onRespec}
              disabled={!canRespecNow}
              title={
                isRunMode
                  ? `Redistribui todas as habilidades e atributos investidos por ${respecCostGold} Ouro`
                  : 'Redistribui todas as habilidades e atributos investidos gratuitamente'
              }
              className="flex items-center gap-1.5 rounded-lg border border-[#4a3723] bg-[#211a14] px-3 py-1.5 text-xs font-semibold text-[#e7ded0] hover:border-amber-500/60 hover:text-amber-200 disabled:opacity-40 transition cursor-pointer disabled:cursor-not-allowed whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5 text-amber-400" />
              {isRunMode
                ? `Redistribuir (${respecCostGold}G)`
                : 'Redistribuir Tudo'}
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[#9f917c] border-t border-[#2d2217] pt-2 tabular-nums">
          <span>
            Habilidades: <strong className="text-[#e7ded0]">{spentPoints}/{spentPoints + availablePoints}</strong>
          </span>
          <span>
            Atributos: <strong className="text-[#e7ded0]">{spentAttrPoints}/{spentAttrPoints + availableAttrPoints}</strong>
          </span>
          <span>
            PA: <strong className="text-amber-200">Máx {derived.maxPa} · +{derived.paRegen}/t</strong>
          </span>
          <span>
            Recarga DEX:{' '}
            <strong className={dexCdReduction > 0 ? 'text-emerald-300' : 'text-[#e7ded0]'}>
              -{dexCdReduction}t
            </strong>{' '}
            (mín 2t · 5 DEX)
          </span>
          <span>
            Regra: +1 pt de Habilidade e +1 pt de Atributo a cada nível alcançado (Redistribuir reseta ambos).
          </span>
        </div>
      </div>

      {/* Primary Attributes Allocation Section */}
      {onInvestAttribute && (
        <div className="ro-subpanel rounded-xl p-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#294470] pb-2">
            <div className="flex flex-wrap items-center gap-2">
              <h4 className="font-display text-xs font-bold uppercase tracking-wider text-emerald-300">
                Atributos Primários (Teto {attributeCap} = 10 + Nv)
              </h4>
              <span className="font-mono text-[11px] text-[#9bb6de] tabular-nums">
                · PV {derived.maxHp} · PM {derived.maxPm} · Esq {derived.baseFlee} · Prec {derived.accuracy}
              </span>
            </div>
            <span
              className={`font-mono text-[11px] font-bold tabular-nums ${
                availableAttrPoints > 0 ? 'text-emerald-300' : 'text-[#89a5c7]'
              }`}
            >
              {availableAttrPoints > 0
                ? `${availableAttrPoints} ponto${availableAttrPoints > 1 ? 's' : ''} para distribuir`
                : 'Ganhe nível para +1 pt de atributo'}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
            {ATTRIBUTE_META.map((item) => {
              const totalVal = derived.attributes[item.key];
              const allocatedVal = Math.max(0, draft.allocatedAttributes?.[item.key] ?? 0);
              const investedTotal = (baseAttrsForCap[item.key] ?? 0) + allocatedVal;
              const atCap = investedTotal >= attributeCap;
              const canBump = availableAttrPoints > 0 && !atCap;
              const tierBonus = item.hasQuadraticTier ? computeQuadraticTierBonus(totalVal) : 0;
              const nextStepTarget = (Math.floor(totalVal / 10) + 1) * 10;
              const missingForNext = Math.max(0, nextStepTarget - totalVal);
              return (
                <div
                  key={item.key}
                  className={`flex flex-col justify-between rounded-lg border px-2.5 py-2 transition ${
                    canBump
                      ? 'border-emerald-400/55 bg-[#122b33]'
                      : atCap
                        ? 'border-amber-400/45 bg-[#201b12]'
                        : 'border-[#2c4673] bg-[#0e1a30]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className={`font-mono text-xs font-bold ${item.accent}`}>
                      {item.label}
                    </span>
                    <div className="flex items-baseline gap-1 font-mono tabular-nums">
                      <span className="text-sm font-bold text-[#fff5d6]">{totalVal}</span>
                      <span className="text-[9px] text-[#89a5c7]">/{attributeCap}</span>
                      {allocatedVal > 0 && (
                        <span className="text-[9px] font-semibold text-emerald-300">
                          (+{allocatedVal})
                        </span>
                      )}
                    </div>
                  </div>
                  <p className="mt-1 text-[10px] leading-tight text-[#8fadcf]">
                    {item.hint}
                  </p>
                  {item.hasQuadraticTier && (
                    <div className="mt-1 flex items-center justify-between rounded bg-[#0a1426] px-1.5 py-0.5 font-mono text-[9px] tabular-nums">
                      <span className="text-[#f4cc6c]">Patamar +{tierBonus}</span>
                      <span
                        className={missingForNext === 1 ? 'font-bold text-amber-300' : 'text-[#89a5c7]'}
                      >
                        {missingForNext === 1 ? 'falta 1 pt!' : `+${missingForNext}→${nextStepTarget}`}
                      </span>
                    </div>
                  )}
                  <button
                    type="button"
                    disabled={!canBump}
                    onClick={() => onInvestAttribute(item.key)}
                    title={
                      atCap
                        ? `Teto individual atingido (${attributeCap} = 10 + Nível ${heroLevel})`
                        : canBump
                          ? `Investir +1 ponto em ${item.label}`
                          : 'Sem pontos de atributo disponíveis'
                    }
                    className={`mt-2 flex w-full items-center justify-center gap-1 rounded border py-1 font-mono text-[11px] font-bold transition ${
                      canBump
                        ? 'border-emerald-300/80 bg-emerald-500 text-[#091712] hover:bg-emerald-400 cursor-pointer'
                        : 'border-[#2b446e] bg-[#13223d] text-[#6d89b3] opacity-55 cursor-not-allowed'
                    }`}
                  >
                    {atCap ? (
                      <>Teto {attributeCap}</>
                    ) : (
                      <>
                        <Plus className="w-3 h-3" />
                        +1 {item.label}
                      </>
                    )}
                  </button>
                </div>
              );
            })}
          </div>

          {/* Section 6.5 Derived Stats Summary */}
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-1.5 border-t border-[#26406d] pt-2.5 text-[10px] font-mono tabular-nums">
            <div className="rounded border border-[#253c66] bg-[#0b1526] px-2 py-1">
              <div className="text-[#7c97c0]">ATQ / MATQ</div>
              <div className="font-bold text-[#f4cc6c]">{derived.atk} / {derived.matk}</div>
            </div>
            <div className="rounded border border-[#253c66] bg-[#0b1526] px-2 py-1">
              <div className="text-[#7c97c0]">DEF / DEFM</div>
              <div className="font-bold text-[#e2e8f0]">{derived.def} / {derived.defm}</div>
            </div>
            <div className="rounded border border-[#253c66] bg-[#0b1526] px-2 py-1">
              <div className="text-[#7c97c0]">Intervalo (ASPD)</div>
              <div className="font-bold text-emerald-300">{derived.attackIntervalSec.toFixed(2)}s</div>
            </div>
            <div className="rounded border border-[#253c66] bg-[#0b1526] px-2 py-1">
              <div className="text-[#7c97c0]">Crítico base</div>
              <div className="font-bold text-amber-300">
                {derived.baseCritChancePct ?? 0}%{' '}
                <span className="text-[8px] font-normal text-[#8fadcf]">
                  {(derived.baseCritChancePct ?? 0) < 5 ? 'indep.' : 'saco'}
                </span>
              </div>
            </div>
            <div className="rounded border border-[#253c66] bg-[#0b1526] px-2 py-1">
              <div className="text-[#7c97c0]">Esq. Perfeita</div>
              <div className="font-bold text-cyan-300">
                {derived.perfectDodge}%{' '}
                <span className="text-[8px] font-normal text-[#8fadcf]">
                  {derived.perfectDodge < 5 ? 'indep.' : 'saco'}
                </span>
              </div>
            </div>
            <div className="rounded border border-[#253c66] bg-[#0b1526] px-2 py-1">
              <div className="text-[#7c97c0]">Red. Conjuração</div>
              <div className="font-bold text-sky-300">−{derived.castReductionPct ?? 0}%</div>
            </div>
            <div className="rounded border border-[#253c66] bg-[#0b1526] px-2 py-1">
              <div className="text-[#7c97c0]">Cura Hab. (INT)</div>
              <div className="font-bold text-emerald-300">×{(derived.healSkillMult ?? 1).toFixed(2)}</div>
            </div>
            <div className="rounded border border-[#253c66] bg-[#0b1526] px-2 py-1">
              <div className="text-[#7c97c0]">Cura Poção (VIG)</div>
              <div className="font-bold text-emerald-300">×{(derived.potionHealMult ?? 1).toFixed(2)}</div>
            </div>
            <div className="rounded border border-[#253c66] bg-[#0b1526] px-2 py-1">
              <div className="text-[#7c97c0]">Resist. Status</div>
              <div className="font-bold text-violet-300">
                {derived.statusResistFromVig ?? 0}%{' '}
                <span className="text-[8px] font-normal text-[#8fadcf]">
                  {(derived.statusResistFromVig ?? 0) < 5 ? 'indep.' : 'saco'}
                </span>
              </div>
            </div>
            <div className="rounded border border-[#253c66] bg-[#0b1526] px-2 py-1">
              <div className="text-[#7c97c0]">Chance de Proc</div>
              <div className="font-bold text-yellow-300">
                {derived.procChancePct ?? 5}%{' '}
                <span className="text-[8px] font-normal text-[#8fadcf]">
                  {(derived.procChancePct ?? 5) < 5 ? 'indep.' : 'saco'}
                </span>
              </div>
            </div>
            <div className="rounded border border-[#253c66] bg-[#0b1526] px-2 py-1">
              <div className="text-[#7c97c0]">Slots Mochila</div>
              <div className="font-bold text-[#e2e8f0]">{derived.backpackCapacity ?? 4 + derived.attributes.FOR}</div>
            </div>
            <div className="rounded border border-[#253c66] bg-[#0b1526] px-2 py-1">
              <div className="text-[#7c97c0]">RD Fís / Mág</div>
              <div className="font-bold text-[#f4cc6c]">{derived.physicalRd} / {derived.magicRd}</div>
            </div>
          </div>
        </div>
      )}

      {/* Tiered Skill Cards */}
      <div className="space-y-4">
        {tiers.map(({ tier, list }) => (
          <div key={tier} className="space-y-2.5">
            <div className="flex items-center justify-between border-b border-[#294470] pb-1.5">
              <h4 className="font-display text-xs font-bold uppercase tracking-wider text-[#f4cc6c]">
                {TIER_TITLES[tier]}
              </h4>
              <span className="text-[10px] font-mono text-[#8fadcf]">
                {list.length} habilidades
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {list.map((node) => {
                const curLvl = getSkillLevel(draft.skills, node.id);
                const isMax = curLvl >= node.maxLevel;
                const prereqMet = isSkillPrerequisiteMet(profession, draft.skills, node.id);
                const investCheck = canInvestSkillPoint(
                  profession,
                  draft.skills,
                  availablePoints,
                  node.id,
                );
                const prereqNode = node.prerequisite
                  ? getSkillTreeNode(profession, node.prerequisite.skillId)
                  : undefined;

                const scalableBasePm =
                  node.kind === 'active' && node.maxLevel > 1
                    ? node.goldCostInRun && isRunMode
                      ? 0
                      : node.arenaPmCostOverride && !isRunMode
                        ? node.arenaPmCostOverride
                        : (node.pmCost ?? 0)
                    : 0;

                const costParts: string[] = [];
                if (node.kind === 'active') {
                  if (node.paCost !== undefined) costParts.push(`${node.paCost} PA`);
                  if (node.goldCostInRun && isRunMode) {
                    costParts.push(`${node.goldCostInRun} Ouro`);
                  } else if (node.arenaPmCostOverride && !isRunMode) {
                    if (curLvl > 0) {
                      costParts.push(
                        `${getScaledSkillPmCost(node.arenaPmCostOverride, curLvl)} PM (Arena)`,
                      );
                    } else if (node.maxLevel > 1) {
                      costParts.push(
                        `${node.arenaPmCostOverride}–${getScaledSkillPmCost(node.arenaPmCostOverride, node.maxLevel)} PM (Arena)`,
                      );
                    } else {
                      costParts.push(`${node.arenaPmCostOverride} PM (Arena)`);
                    }
                  } else if (node.pmCost !== undefined) {
                    if (node.pmCost > 0 && node.maxLevel > 1) {
                      if (curLvl > 0) {
                        costParts.push(`${getScaledSkillPmCost(node.pmCost, curLvl)} PM`);
                      } else {
                        costParts.push(
                          `${node.pmCost}–${getScaledSkillPmCost(node.pmCost, node.maxLevel)} PM`,
                        );
                      }
                    } else {
                      costParts.push(`${node.pmCost} PM`);
                    }
                  }
                  if (node.cooldownByLevel && node.cooldownByLevel.length > 0) {
                    if (curLvl > 0) {
                      const lvlCd =
                        node.cooldownByLevel[Math.min(curLvl - 1, node.cooldownByLevel.length - 1)];
                      const effCd = applyDexCooldownReduction(lvlCd, derived.attributes.DEX);
                      const saved = Math.max(0, lvlCd - effCd);
                      costParts.push(
                        saved > 0
                          ? `Rec ${effCd}t (Base ${lvlCd}t · -${saved} DEX)`
                          : `Rec ${lvlCd}t`,
                      );
                    } else {
                      const minBase = node.cooldownByLevel[0];
                      const maxBase = node.cooldownByLevel[node.cooldownByLevel.length - 1];
                      const minEff = applyDexCooldownReduction(minBase, derived.attributes.DEX);
                      const maxEff = applyDexCooldownReduction(maxBase, derived.attributes.DEX);
                      const rangeText =
                        minEff === maxEff ? `${minEff}t` : `${minEff}–${maxEff}t`;
                      costParts.push(
                        minEff < minBase || maxEff < maxBase
                          ? `Rec ${rangeText} (Base ${minBase}–${maxBase}t)`
                          : `Rec ${minBase}–${maxBase}t`,
                      );
                    }
                  } else if (node.cooldown && node.cooldown > 0) {
                    const effCd = applyDexCooldownReduction(node.cooldown, derived.attributes.DEX);
                    const saved = Math.max(0, node.cooldown - effCd);
                    costParts.push(
                      saved > 0
                        ? `Rec ${effCd}t (Base ${node.cooldown}t · -${saved} DEX)`
                        : `Rec ${node.cooldown}t`,
                    );
                  }
                  if (node.requiresElementChoice) {
                    costParts.push('Elem: Fogo/Água/Vento/Terra');
                  }
                } else {
                  costParts.push('Passiva Permanente');
                }

                return (
                  <div
                    key={node.id}
                    className={`flex flex-col justify-between rounded-xl border p-3.5 space-y-2.5 transition ${
                      curLvl > 0
                        ? 'border-[#f4cc6c]/70 bg-gradient-to-b from-[#1c3259] to-[#132340]'
                        : prereqMet
                          ? 'border-[#335182] bg-[#111f38]'
                          : 'border-[#253b61] bg-[#0d172b] opacity-80'
                    }`}
                  >
                    <div className="space-y-2">
                      {/* Title & Level */}
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-start gap-2.5 min-w-0">
                          <SkillIconTile
                            skillId={node.id}
                            name={node.name}
                            accentHex={profDef.colorHex}
                            isPassive={node.kind === 'passive'}
                            size="md"
                            fallbackIcon={
                              node.kind === 'passive' ? (
                                <Shield className="w-4 h-4" />
                              ) : (
                                <Swords className="w-4 h-4" />
                              )
                            }
                          />
                          <div className="min-w-0">
                            <div className="text-xs sm:text-sm font-bold text-[#fff5d6] leading-snug">
                              {node.name}
                            </div>
                            <div className="text-[10px] font-mono text-[#9bb6de] tabular-nums">
                              {node.kind === 'passive' ? 'Passiva' : 'Ativa'} ·{' '}
                              {costParts.join(' · ')}
                            </div>
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <span
                            className={`font-mono text-xs font-bold tabular-nums ${
                              isMax
                                ? 'text-emerald-300'
                                : curLvl > 0
                                  ? 'text-[#f4cc6c]'
                                  : 'text-[#89a5c7]'
                            }`}
                          >
                            Nv {curLvl}/{node.maxLevel}
                          </span>
                        </div>
                      </div>

                      {/* Prerequisite Line */}
                      {node.prerequisite && (
                        <div
                          className={`flex items-center gap-1.5 text-[11px] font-medium ${
                            prereqMet ? 'text-emerald-300' : 'text-rose-300'
                          }`}
                        >
                          {prereqMet ? (
                            <Check className="w-3.5 h-3.5 shrink-0" />
                          ) : (
                            <Lock className="w-3.5 h-3.5 shrink-0" />
                          )}
                          <span>
                            Requer {prereqNode?.name ?? node.prerequisite.skillId} Nv{' '}
                            {node.prerequisite.level}
                          </span>
                        </div>
                      )}

                      {/* Summary */}
                      <p className="text-xs text-[#cde0fa] leading-snug">{node.summary}</p>

                      {/* Level Breakdown */}
                      <div className="space-y-1 rounded-lg border border-[#28426e] bg-[#0b1526] p-2 text-[11px]">
                        {node.levelEffects.map((line, idx) => {
                          const lvlNum = idx + 1;
                          const isActiveLvl = curLvl === lvlNum;
                          const isUnlocked = curLvl >= lvlNum;
                          const isNext = curLvl + 1 === lvlNum;
                          const showScaledPmTag =
                            scalableBasePm > 0 && !line.includes('PM');
                          const lvlPm = showScaledPmTag
                            ? getScaledSkillPmCost(scalableBasePm, lvlNum)
                            : 0;
                          return (
                            <div
                              key={lvlNum}
                              className={`leading-snug ${
                                isActiveLvl
                                  ? 'font-bold text-[#fae09e]'
                                  : isUnlocked
                                    ? 'text-[#b5cae8]'
                                    : isNext && prereqMet
                                      ? 'text-sky-200'
                                      : 'text-[#738fb8]'
                              }`}
                            >
                              {isActiveLvl ? '▸ ' : isNext && prereqMet ? '◦ ' : '· '}
                              {line}
                              {showScaledPmTag && (
                                <span className="ml-1 font-mono text-[10px] text-sky-300/90">
                                  ({lvlPm} PM)
                                </span>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* Action Button */}
                    <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#263f69]">
                      <span className="text-[10px] text-[#8fadcf]">
                        {isMax
                          ? 'Maestria máxima alcançada'
                          : !prereqMet
                            ? 'Pré-requisito pendente'
                            : availablePoints > 0
                              ? 'Pronto para investir 1 ponto'
                              : 'Ganhe nível ou use Manual para pontos'}
                      </span>

                      <button
                        type="button"
                        disabled={!investCheck.ok}
                        onClick={() => onInvestSkill(node.id)}
                        title={investCheck.reason ?? 'Investir 1 ponto de habilidade'}
                        className={`flex items-center gap-1 rounded-lg border px-3 py-1 text-xs font-bold transition whitespace-nowrap shrink-0 ${
                          investCheck.ok
                            ? 'ro-btn-gold cursor-pointer'
                            : isMax
                              ? 'border-emerald-400/50 bg-emerald-950/35 text-emerald-300 cursor-default'
                              : 'border-[#2f4b7a] bg-[#12223d] text-[#6d89b3] opacity-55 cursor-not-allowed'
                        }`}
                      >
                        {isMax ? (
                          <>
                            <Check className="w-3.5 h-3.5" />
                            Máximo
                          </>
                        ) : (
                          <>
                            <Plus className="w-3.5 h-3.5" />
                            {curLvl === 0 ? 'Aprender' : `Evoluir Nv ${curLvl + 1}`}
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
