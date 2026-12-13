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
import { computeDerivedUnitStats } from '../game/classes';
import { sanitizeLoadoutForCombatant } from '../game/equipment';
import { PROFESSION_DEFINITIONS, resolveProfessionId } from '../game/professions';
import {
  canInvestSkillPoint,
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
}> = [
  { key: 'FOR', label: 'FOR', hint: 'Dano Corpo a Corpo · PA Máx (3 FOR)', accent: 'text-rose-300' },
  { key: 'AGI', label: 'AGI', hint: 'Esquiva · Iniciativa · Rec PA (5 AGI)', accent: 'text-emerald-300' },
  { key: 'VIG', label: 'VIG', hint: 'PV Máx (+8) · Resistência Física', accent: 'text-amber-300' },
  { key: 'DEX', label: 'DEX', hint: 'Acerto · Dano à Distância', accent: 'text-sky-300' },
  { key: 'INT', label: 'INT', hint: 'PM Máx (+4) · Poder Arcano', accent: 'text-violet-300' },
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
  );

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
            Regra: +1 pt de Habilidade e +1 pt de Atributo a cada nível alcançado (Redistribuir reseta ambos).
          </span>
        </div>
      </div>

      {/* Primary Attributes Allocation Section */}
      {onInvestAttribute && (
        <div className="rounded-xl border border-[#3a2b1d] bg-[#15110d] p-3.5 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#2a2016] pb-2">
            <div className="flex items-center gap-2">
              <h4 className="font-display text-xs font-bold uppercase tracking-wider text-emerald-300">
                Atributos Primários
              </h4>
              <span className="font-mono text-[11px] text-[#9f917c] tabular-nums">
                · PV {derived.maxHp} · PM {derived.maxPm} · Esq {derived.baseFlee} · Ini {derived.initMod >= 0 ? `+${derived.initMod}` : derived.initMod}
              </span>
            </div>
            <span
              className={`font-mono text-[11px] font-bold tabular-nums ${
                availableAttrPoints > 0 ? 'text-emerald-300' : 'text-[#8b7d69]'
              }`}
            >
              {availableAttrPoints > 0
                ? `${availableAttrPoints} ponto${availableAttrPoints > 1 ? 's' : ''} para distribuir`
                : 'Ganhe nível para +1 pt de atributo'}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            {ATTRIBUTE_META.map((item) => {
              const totalVal = derived.attributes[item.key];
              const allocatedVal = Math.max(0, draft.allocatedAttributes?.[item.key] ?? 0);
              const canBump = availableAttrPoints > 0;
              return (
                <div
                  key={item.key}
                  className={`flex flex-col justify-between rounded-lg border px-2.5 py-2 transition ${
                    canBump
                      ? 'border-emerald-500/45 bg-[#131914]'
                      : 'border-[#2f2318] bg-[#100d0a]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className={`font-mono text-xs font-bold ${item.accent}`}>
                      {item.label}
                    </span>
                    <div className="flex items-baseline gap-1 font-mono tabular-nums">
                      <span className="text-sm font-bold text-[#f7f1e3]">{totalVal}</span>
                      {allocatedVal > 0 && (
                        <span className="text-[10px] font-semibold text-emerald-400">
                          (+{allocatedVal})
                        </span>
                      )}
                    </div>
                  </div>
                  <p className="mt-1 text-[10px] leading-tight text-[#9f917c]">
                    {item.hint}
                  </p>
                  <button
                    type="button"
                    disabled={!canBump}
                    onClick={() => onInvestAttribute(item.key)}
                    title={
                      canBump
                        ? `Investir +1 ponto em ${item.label}`
                        : 'Sem pontos de atributo disponíveis'
                    }
                    className={`mt-2 flex w-full items-center justify-center gap-1 rounded border py-1 font-mono text-[11px] font-bold transition ${
                      canBump
                        ? 'border-emerald-400/70 bg-emerald-600 text-[#0d140f] hover:bg-emerald-500 cursor-pointer'
                        : 'border-[#2d2217] bg-[#18130e] text-[#6d6253] opacity-55 cursor-not-allowed'
                    }`}
                  >
                    <Plus className="w-3 h-3" />
                    +1 {item.label}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Tiered Skill Cards */}
      <div className="space-y-4">
        {tiers.map(({ tier, list }) => (
          <div key={tier} className="space-y-2.5">
            <div className="flex items-center justify-between border-b border-[#2e2217] pb-1.5">
              <h4 className="font-display text-xs font-bold uppercase tracking-wider text-amber-300">
                {TIER_TITLES[tier]}
              </h4>
              <span className="text-[10px] font-mono text-[#8b7d69]">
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

                const costParts: string[] = [];
                if (node.kind === 'active') {
                  if (node.paCost !== undefined) costParts.push(`${node.paCost} PA`);
                  if (node.goldCostInRun && isRunMode) {
                    costParts.push(`${node.goldCostInRun} Ouro`);
                  } else if (node.arenaPmCostOverride && !isRunMode) {
                    costParts.push(`${node.arenaPmCostOverride} PM (Arena)`);
                  } else if (node.pmCost !== undefined) {
                    costParts.push(`${node.pmCost} PM`);
                  }
                  if (node.cooldownByLevel && node.cooldownByLevel.length > 0) {
                    if (curLvl > 0) {
                      const lvlCd = node.cooldownByLevel[Math.min(curLvl - 1, node.cooldownByLevel.length - 1)];
                      costParts.push(`Rec ${lvlCd}t`);
                    } else {
                      costParts.push(
                        `Rec ${node.cooldownByLevel[0]}–${node.cooldownByLevel[node.cooldownByLevel.length - 1]}t`,
                      );
                    }
                  } else if (node.cooldown && node.cooldown > 0) {
                    costParts.push(`Rec ${node.cooldown}t`);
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
                        ? 'border-amber-500/55 bg-[#1b1510]'
                        : prereqMet
                          ? 'border-[#3a2b1d] bg-[#15110d]'
                          : 'border-[#292017] bg-[#110e0b] opacity-80'
                    }`}
                  >
                    <div className="space-y-2">
                      {/* Title & Level */}
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-start gap-2 min-w-0">
                          <div
                            className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md border ${
                              node.kind === 'passive'
                                ? 'border-emerald-500/40 bg-emerald-950/30 text-emerald-300'
                                : 'border-amber-500/40 bg-amber-950/30 text-amber-300'
                            }`}
                          >
                            {node.kind === 'passive' ? (
                              <Shield className="w-3.5 h-3.5" />
                            ) : (
                              <Swords className="w-3.5 h-3.5" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs sm:text-sm font-bold text-[#f7f1e3] leading-snug">
                              {node.name}
                            </div>
                            <div className="text-[10px] font-mono text-[#b7ab98] tabular-nums">
                              {node.kind === 'passive' ? 'Passiva' : 'Ativa'} ·{' '}
                              {costParts.join(' · ')}
                            </div>
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <span
                            className={`font-mono text-xs font-bold tabular-nums ${
                              isMax
                                ? 'text-emerald-400'
                                : curLvl > 0
                                  ? 'text-amber-300'
                                  : 'text-[#8b7d69]'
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
                            prereqMet ? 'text-emerald-400' : 'text-rose-300'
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
                      <p className="text-xs text-[#d6cbb8] leading-snug">{node.summary}</p>

                      {/* Level Breakdown */}
                      <div className="space-y-1 rounded-lg border border-[#2a2016] bg-[#100d0a] p-2 text-[11px]">
                        {node.levelEffects.map((line, idx) => {
                          const lvlNum = idx + 1;
                          const isActiveLvl = curLvl === lvlNum;
                          const isUnlocked = curLvl >= lvlNum;
                          const isNext = curLvl + 1 === lvlNum;
                          return (
                            <div
                              key={lvlNum}
                              className={`leading-snug ${
                                isActiveLvl
                                  ? 'font-bold text-amber-200'
                                  : isUnlocked
                                    ? 'text-[#b7ab98]'
                                    : isNext && prereqMet
                                      ? 'text-sky-200'
                                      : 'text-[#7e7160]'
                              }`}
                            >
                              {isActiveLvl ? '▸ ' : isNext && prereqMet ? '◦ ' : '· '}
                              {line}
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* Action Button */}
                    <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#2a2016]">
                      <span className="text-[10px] text-[#9f917c]">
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
                            ? 'border-amber-400 bg-amber-600 text-[#140e09] hover:bg-amber-500 cursor-pointer'
                            : isMax
                              ? 'border-emerald-600/40 bg-emerald-950/30 text-emerald-300 cursor-default'
                              : 'border-[#3a2b1d] bg-[#1a1410] text-[#7e7160] opacity-55 cursor-not-allowed'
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
