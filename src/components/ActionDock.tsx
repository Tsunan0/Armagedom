import React, { useEffect, useState } from 'react';
import {
  Bot,
  ChevronDown,
  ChevronUp,
  FlaskConical,
  Footprints,
  Pause,
  Play,
  Shield,
  SkipForward,
  Sparkles,
  Swords,
} from 'lucide-react';
import {
  getAuraPhysicalRdBonus,
  getAvailableMoveTiles,
  getEffectiveSkillCooldown,
  getEffectiveSkillPmCost,
  getUnitEffectivePaEconomy,
} from '../game/combatEngine';
import { MAIN_HAND_WEAPONS } from '../game/equipment';
import {
  getUnitSkillsForCombatUnit,
  MONSTER_SUBCLASSES,
} from '../game/monsters';
import { CONSUMABLE_CATALOG, CONSUMABLE_ORDER } from '../game/backpack';
import { PROFESSION_DEFINITIONS, resolveProfessionId } from '../game/professions';
import { RACE_DEFINITIONS } from '../game/races';
import { getHeroPassiveSummaries } from '../game/skillTree';
import { AssistMode, CombatUnit, ConsumableId, SkillDefinition } from '../game/types';
import { ConsumableIconTile, SkillIconTile, UnitAvatarFrame } from './SpriteVisuals';

export type SelectedActionMode =
  | { type: 'move' }
  | { type: 'skill'; skillId: string }
  | { type: 'consumable'; item: ConsumableId; chosenElement?: 'Fogo' | 'Água' | 'Vento' | 'Terra' }
  | null;

interface ActionDockProps {
  activeUnit?: CombatUnit;
  allUnits: CombatUnit[];
  selectedAction: SelectedActionMode;
  isAnimating: boolean;
  isAutoCombat?: boolean;
  autoPersonaName?: string;
  isCombatPaused?: boolean;
  onResumeCombat?: () => void;
  inRunMode?: boolean;
  runGold?: number;
  taunterName?: string;
  selectedElement: 'Fogo' | 'Água' | 'Vento' | 'Terra';
  onChangeSelectedElement: (el: 'Fogo' | 'Água' | 'Vento' | 'Terra') => void;
  selectedAssistMode: AssistMode;
  onChangeSelectedAssistMode: (mode: AssistMode) => void;
  potions?: number;
  antidotes?: number;
  consumableCounts?: Partial<Record<ConsumableId, number>>;
  onUseConsumableSelf?: (
    item: ConsumableId,
    chosenElement?: 'Fogo' | 'Água' | 'Vento' | 'Terra',
  ) => void;
  onSelectAction: (mode: SelectedActionMode) => void;
  canLiberateCaptive?: boolean;
  onLiberateCaptive?: () => void;
  onEndTurn: () => void;
}

const CHOICE_ELEMENTS: Array<'Fogo' | 'Água' | 'Vento' | 'Terra'> = [
  'Fogo',
  'Água',
  'Vento',
  'Terra',
];

export const ActionDock: React.FC<ActionDockProps> = ({
  activeUnit,
  allUnits,
  selectedAction,
  isAnimating,
  isAutoCombat = false,
  autoPersonaName,
  isCombatPaused = false,
  onResumeCombat,
  inRunMode = false,
  runGold = 0,
  taunterName,
  selectedElement,
  onChangeSelectedElement,
  selectedAssistMode,
  onChangeSelectedAssistMode,
  potions = 0,
  antidotes = 0,
  consumableCounts,
  onUseConsumableSelf,
  onSelectAction,
  canLiberateCaptive = false,
  onLiberateCaptive,
  onEndTurn,
}) => {
  const [collapsed, setCollapsed] = useState(false);
  const [openMenu, setOpenMenu] = useState<'maneuvers' | 'skills' | 'items' | null>(null);

  useEffect(() => {
    setOpenMenu(null);
  }, [activeUnit?.id]);

  if (!activeUnit) return null;

  const isPlayerTurn = activeUnit.team === 'blue' && !isAutoCombat;
  const allSkills = getUnitSkillsForCombatUnit(activeUnit, inRunMode);

  // Split maneuvers vs profession/monster skills
  const maneuverSkills = allSkills.filter((sk) => {
    if (sk.category !== 'maneuver') return false;
    if (sk.isStandUpAction && !activeUnit.status.prone) {
      return false;
    }
    return true;
  });

  const classSkills = allSkills.filter(
    (sk) => sk.category === 'class_skill' || sk.category === 'monster',
  );

  const availMove = getAvailableMoveTiles(activeUnit);
  const canMove =
    isPlayerTurn &&
    !isAnimating &&
    availMove > 0 &&
    !activeUnit.status.prone &&
    activeUnit.status.hiddenTurns <= 0;

  const profId = resolveProfessionId(activeUnit.profession);
  const subtitle =
    activeUnit.isMonster && activeUnit.monsterSubclass
      ? MONSTER_SUBCLASSES[activeUnit.monsterSubclass].name
      : `${PROFESSION_DEFINITIONS[profId].name} · ${RACE_DEFINITIONS[activeUnit.race]?.name ?? 'Humano'}`;

  const passives = !activeUnit.isMonster
    ? getHeroPassiveSummaries(profId, activeUnit.skills)
    : [];

  const auraRd = getAuraPhysicalRdBonus(activeUnit, allUnits).total;
  const effectivePhysRd = Math.max(0, activeUnit.physicalRd + auraRd);
  const resolvedConsumables: Record<ConsumableId, number> = {
    potion: consumableCounts?.potion ?? potions,
    greater_potion: consumableCounts?.greater_potion ?? 0,
    mana_herb: consumableCounts?.mana_herb ?? 0,
    antidote: consumableCounts?.antidote ?? antidotes,
    elemental_oil: consumableCounts?.elemental_oil ?? 0,
    ward_scroll: consumableCounts?.ward_scroll ?? 0,
  };
  const totalConsumablesCount = CONSUMABLE_ORDER.reduce(
    (sum, id) => sum + (resolvedConsumables[id] ?? 0),
    0,
  );
  const hasItems = inRunMode && totalConsumablesCount > 0;
  const needsElementChoice = classSkills.some((s) => Boolean(s.requiresElementChoice));

  const checkSkillUsable = (sk: SkillDefinition): { ok: boolean; reason?: string } => {
    if (!isPlayerTurn || isAnimating) return { ok: false, reason: 'Aguarde o turno.' };
    const cd = activeUnit.cooldowns[sk.id] ?? 0;
    if (cd > 0) return { ok: false, reason: `Recarga (${cd}t)` };

    // Posture checks
    if (activeUnit.status.prone && !sk.isStandUpAction) {
      return { ok: false, reason: 'Caído: use Levantar primeiro' };
    }

    // Stand up check: uses raw turn movement availability (freeMoveAvailable/moveTilesLeft)
    // so prone or rooted units are NEVER locked out of standing up!
    const hasMoveActionLeft = activeUnit.freeMoveAvailable || activeUnit.moveTilesLeft > 0;
    if (sk.isStandUpAction && !hasMoveActionLeft) {
      return { ok: false, reason: 'Sem movimento restante neste turno' };
    }

    // Reload checks
    if (sk.isReloadAction) {
      if (!activeUnit.needsReload) return { ok: false, reason: 'Arma já carregada' };
      if (sk.consumesAllMove && !hasMoveActionLeft) {
        return { ok: false, reason: 'Sem movimento restante' };
      }
      if (!sk.consumesAllMove && activeUnit.pa < sk.paCost) {
        return { ok: false, reason: 'PA insuficiente' };
      }
      return { ok: true };
    }

    // Prepare (Reaction) checks
    if (sk.isPrepareAction) {
      if (taunterName) {
        return { ok: false, reason: 'Provocado: avance e ataque o provocante' };
      }
      if (activeUnit.usedBasicAttackThisTurn || activeUnit.usedSkillThisTurn) {
        return { ok: false, reason: 'Indisponível após usar habilidade ou ataque básico no turno' };
      }
      if (activeUnit.status.preparedReaction) {
        return { ok: false, reason: 'Reação já preparada neste turno' };
      }
      if (activeUnit.needsReload) {
        return { ok: false, reason: 'Recarregue a arma antes de preparar' };
      }
      if (activeUnit.pa < sk.paCost) return { ok: false, reason: 'PA insuficiente' };
      return { ok: true };
    }

    if (
      activeUnit.status.preparedReaction &&
      (sk.isBasicAttack || sk.category === 'class_skill' || sk.category === 'monster')
    ) {
      return { ok: false, reason: 'Em postura Preparar: não pode atacar nem usar habilidades' };
    }

    // Strict Taunt enforcement: only offensive actions, Stand Up, Reload, or movement advances
    if (taunterName && !sk.isStandUpAction && !sk.isReloadAction) {
      const isAdvanceSkill = Boolean(sk.grantsMoveTiles);
      const isNonOffensive =
        Boolean(sk.appliesHiddenTurns) ||
        sk.isAssistManeuver ||
        sk.targetType === 'self_or_ally' ||
        sk.targetType === 'area_3x3_ally' ||
        sk.targetType === 'tile_barrier' ||
        sk.targetType === 'ground_pillars' ||
        (sk.targetType === 'self' && !isAdvanceSkill);
      if (isNonOffensive) {
        return { ok: false, reason: 'Provocado: apenas ataque ou avance' };
      }
    }

    // Weapon needs reload blocks ranged weapon skills
    if (
      activeUnit.needsReload &&
      (sk.isBasicAttack || sk.useWeaponRange || sk.requiresWeaponCategories)
    ) {
      return { ok: false, reason: 'Necessita Recarregar a arma' };
    }

    // Strict 1 damaging action per turn cap (Basic Attack OR 1 damaging class skill)
    if (sk.isBasicAttack && activeUnit.usedBasicAttackThisTurn) {
      return { ok: false, reason: 'Limite: apenas 1 ataque básico ou habilidade de dano por turno' };
    }
    if (sk.exclusiveWithBasicAttack && activeUnit.usedBasicAttackThisTurn) {
      return { ok: false, reason: 'Limite: apenas 1 ataque básico ou habilidade de dano por turno' };
    }

    // Weapon category requirement
    if (sk.requiresWeaponCategories && !activeUnit.isMonster) {
      const cat = MAIN_HAND_WEAPONS[activeUnit.loadout.mainHand]?.weaponCategory;
      if (!cat || !sk.requiresWeaponCategories.includes(cat)) {
        return { ok: false, reason: 'Requer arma compatível' };
      }
    }

    // Fear blocks 2+ PA skills
    if (activeUnit.status.fearedTurns > 0 && sk.paCost >= 2) {
      return { ok: false, reason: 'Amedrontado bloqueia habilidades de 2+ PA' };
    }

    if (activeUnit.pa < sk.paCost) return { ok: false, reason: 'PA insuficiente' };

    // Mammonite gold vs PM
    if (sk.goldCostInRun && inRunMode) {
      if (runGold < sk.goldCostInRun) {
        return { ok: false, reason: `Requer ${sk.goldCostInRun} Ouro` };
      }
    } else {
      const pmCost = getEffectiveSkillPmCost(activeUnit, sk, inRunMode);
      if (activeUnit.pm < pmCost) return { ok: false, reason: 'PM insuficiente' };
    }

    return { ok: true };
  };

  const activeSkillSelected =
    selectedAction?.type === 'skill'
      ? allSkills.find((s) => s.id === selectedAction.skillId)
      : undefined;

  const isManeuverSelected = activeSkillSelected?.category === 'maneuver';
  const isClassSkillSelected =
    activeSkillSelected?.category === 'class_skill' ||
    activeSkillSelected?.category === 'monster';
  const isConsumableSelected = selectedAction?.type === 'consumable';

  const cleanTaunterName = taunterName
    ? taunterName.replace(' (Azul)', '').replace(' (Vermelho)', '')
    : null;

  const postureAlert = activeUnit.status.prone
    ? 'Caído'
    : cleanTaunterName
      ? `Provocado: ${cleanTaunterName}`
      : activeUnit.status.hiddenTurns > 0
        ? 'Oculto'
        : activeUnit.needsReload
          ? 'Recarregar!'
          : null;

  const toggleMenu = (menu: 'maneuvers' | 'skills' | 'items') => {
    setOpenMenu((prev) => (prev === menu ? null : menu));
  };

  return (
    <div className="pointer-events-none fixed bottom-3 left-1/2 z-20 w-fit max-w-[98vw] -translate-x-1/2 flex flex-col items-center">
      {/* Upward Popover Menu */}
      {!collapsed && isPlayerTurn && openMenu && (
        <div className="pointer-events-auto ro-window mb-2 w-full max-w-3xl rounded-xl p-3">
          {openMenu === 'maneuvers' && (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#2b446e] pb-2">
                <div className="flex items-center gap-2">
                  <Shield className="w-4 h-4 text-[#f4cc6c]" />
                  <span className="font-display text-xs font-bold uppercase tracking-wider text-[#f4cc6c]">
                    Manobras &amp; Ações Básicas
                  </span>
                </div>
                <div className="flex items-center gap-1.5 text-[11px]">
                  <span className="text-[#9eb6db]">Ajudar concede:</span>
                  <button
                    type="button"
                    onClick={() => onChangeSelectedAssistMode('flee')}
                    className={`rounded border px-2 py-0.5 font-bold transition cursor-pointer whitespace-nowrap shrink-0 ${
                      selectedAssistMode === 'flee'
                        ? 'border-sky-400 bg-sky-900/55 text-sky-200'
                        : 'border-[#2b446e] bg-[#13223b] text-[#a7c0e3] hover:text-white'
                    }`}
                  >
                    +2 ESQ
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeSelectedAssistMode('dc')}
                    className={`rounded border px-2 py-0.5 font-bold transition cursor-pointer whitespace-nowrap shrink-0 ${
                      selectedAssistMode === 'dc'
                        ? 'border-[#f4cc6c] bg-[#2a3f66] text-[#fde6a8]'
                        : 'border-[#2b446e] bg-[#13223b] text-[#a7c0e3] hover:text-white'
                    }`}
                  >
                    +2 DC
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {maneuverSkills.map((sk) => {
                  const usable = checkSkillUsable(sk);
                  const isSel =
                    selectedAction?.type === 'skill' && selectedAction.skillId === sk.id;
                  const isUrgent =
                    (sk.isStandUpAction && activeUnit.status.prone) ||
                    (sk.isReloadAction && activeUnit.needsReload);

                  return (
                    <button
                      key={sk.id}
                      type="button"
                      disabled={!usable.ok}
                      title={usable.reason ?? sk.description}
                      onClick={() => {
                        onSelectAction({ type: 'skill', skillId: sk.id });
                        setOpenMenu(null);
                      }}
                      className={`rounded-lg border p-2.5 text-left transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed flex items-start gap-2.5 ${
                        isSel
                          ? 'border-[#f4cc6c] bg-[#1e3766] text-white'
                          : isUrgent
                            ? 'border-rose-400/80 bg-[#3a1626] text-rose-100 hover:bg-[#4c1c31]'
                            : 'border-[#2b446e] bg-[#13223b] text-[#e8f0ff] hover:border-[#f4cc6c]/65'
                      }`}
                    >
                      <SkillIconTile
                        skillId={sk.id}
                        name={sk.name}
                        accentHex={isUrgent ? '#fb7185' : '#f4cc6c'}
                        size="sm"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold truncate">{sk.name}</span>
                          <span className="font-mono text-[10px] font-bold text-[#f4cc6c] tabular-nums shrink-0">
                            {sk.isStandUpAction || sk.consumesAllMove
                              ? 'Todo Mov'
                              : `${sk.paCost} PA`}
                          </span>
                        </div>
                        <p className="mt-1 text-[10px] text-[#9eb6db] leading-snug line-clamp-2">
                          {sk.description}
                        </p>
                        {!usable.ok && usable.reason && (
                          <div className="mt-1 text-[10px] font-semibold text-rose-300">
                            {usable.reason}
                          </div>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {openMenu === 'skills' && (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#2b446e] pb-2">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#f4cc6c]" />
                  <span className="font-display text-xs font-bold uppercase tracking-wider text-[#f4cc6c]">
                    Habilidades Aprendidas ({classSkills.length})
                  </span>
                </div>
                {needsElementChoice && (
                  <div className="flex items-center gap-1 text-[11px]">
                    <span className="text-[#9eb6db] mr-1">Elemento:</span>
                    {CHOICE_ELEMENTS.map((el) => (
                      <button
                        key={el}
                        type="button"
                        onClick={() => onChangeSelectedElement(el)}
                        className={`rounded border px-2 py-0.5 font-bold transition cursor-pointer whitespace-nowrap shrink-0 ${
                          selectedElement === el
                            ? 'border-[#f4cc6c] bg-[#2a3f66] text-[#fde6a8]'
                            : 'border-[#2b446e] bg-[#13223b] text-[#a7c0e3] hover:text-white'
                        }`}
                      >
                        {el}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {classSkills.length === 0 ? (
                <div className="ro-subpanel rounded-lg p-3 text-center text-xs text-[#9eb6db]">
                  Nenhuma habilidade ativa aprendida na árvore ainda. Distribua pontos na aba Habilidades!
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-60 overflow-y-auto tactical-scroll pr-1">
                  {classSkills.map((sk) => {
                    const usable = checkSkillUsable(sk);
                    const cd = activeUnit.cooldowns[sk.id] ?? 0;
                    const effPm = getEffectiveSkillPmCost(activeUnit, sk, inRunMode);
                    const effCd = getEffectiveSkillCooldown(activeUnit, sk);
                    const dexCdSaved = Math.max(0, sk.cooldown - effCd);
                    const isSel =
                      selectedAction?.type === 'skill' && selectedAction.skillId === sk.id;

                    const costText = [
                      `${sk.paCost} PA`,
                      sk.goldCostInRun && inRunMode
                        ? `${sk.goldCostInRun} Ouro`
                        : effPm > 0
                          ? `${effPm} PM`
                          : null,
                      cd > 0 ? `Rec ${cd}t` : effCd > 0 ? `Rec ${effCd}t` : null,
                    ]
                      .filter(Boolean)
                      .join(' · ');

                    const tooltipText =
                      usable.reason ??
                      (dexCdSaved > 0
                        ? `${sk.description} [Recarga efetiva: ${effCd}t · Base ${sk.cooldown}t · -${dexCdSaved}t por DEX]`
                        : sk.description);

                    return (
                      <button
                        key={sk.id}
                        type="button"
                        disabled={!usable.ok}
                        title={tooltipText}
                        onClick={() => {
                          onSelectAction({ type: 'skill', skillId: sk.id });
                          setOpenMenu(null);
                        }}
                        className={`rounded-lg border p-2.5 text-left transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed flex items-start gap-2.5 ${
                          isSel
                            ? 'border-[#f4cc6c] bg-[#1e3766] text-white'
                            : 'border-[#2b446e] bg-[#13223b] text-[#e8f0ff] hover:border-[#f4cc6c]/65'
                        }`}
                      >
                        <SkillIconTile
                          skillId={sk.id}
                          name={sk.name}
                          accentHex={PROFESSION_DEFINITIONS[profId].colorHex}
                          cooldown={cd}
                          size="sm"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold truncate">
                              {sk.name}
                              {sk.skillLevel ? (
                                <span className="ml-1 font-mono text-[10px] text-[#f4cc6c]">
                                  Nv{sk.skillLevel}
                                </span>
                              ) : null}
                            </span>
                            <span className="font-mono text-[10px] font-bold text-sky-300 tabular-nums shrink-0">
                              {costText}
                              {cd === 0 && dexCdSaved > 0 ? (
                                <span className="ml-1 text-emerald-300">(-{dexCdSaved} DEX)</span>
                              ) : null}
                            </span>
                          </div>
                          <p className="mt-1 text-[10px] text-[#9eb6db] leading-snug line-clamp-2">
                            {sk.description}
                          </p>
                          {!usable.ok && usable.reason && (
                            <div className="mt-1 text-[10px] font-semibold text-rose-300">
                              {usable.reason}
                            </div>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              {passives.length > 0 && (
                <div className="border-t border-[#2b446e] pt-2 text-[11px] text-[#a7c0e3]">
                  <span className="font-bold text-emerald-300 mr-1.5">Passivas Ativas:</span>
                  {passives.map((p) => `${p.name} Nv${p.level}`).join(' · ')}
                </div>
              )}
            </div>
          )}

          {openMenu === 'items' && hasItems && (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#2b446e] pb-2">
                <div className="flex items-center gap-2">
                  <FlaskConical className="w-4 h-4 text-emerald-300" />
                  <span className="font-display text-xs font-bold uppercase tracking-wider text-emerald-300">
                    Consumíveis da Mochila (1 PA · Alc 0–1)
                  </span>
                </div>
                <span className="text-[11px] text-[#9eb6db]">
                  {cleanTaunterName
                    ? `Provocado por ${cleanTaunterName}: consumíveis bloqueados!`
                    : 'Use em si mesmo ou clique em um aliado adjacente na grade.'}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-64 overflow-y-auto tactical-scroll pr-1">
                {CONSUMABLE_ORDER.map((cId) => {
                  const qty = resolvedConsumables[cId];
                  if (qty <= 0) return null;
                  const meta = CONSUMABLE_CATALOG[cId];
                  const blocked =
                    Boolean(cleanTaunterName) ||
                    activeUnit.pa < 1 ||
                    activeUnit.status.prone;

                  const accentBorder =
                    cId === 'potion' || cId === 'greater_potion'
                      ? 'border-emerald-400/50 bg-[#11282c]'
                      : cId === 'mana_herb'
                        ? 'border-sky-400/50 bg-[#122544]'
                        : cId === 'elemental_oil'
                          ? 'border-[#f4cc6c]/50 bg-[#252436]'
                          : cId === 'ward_scroll'
                            ? 'border-violet-400/50 bg-[#1c1e42]'
                            : 'border-cyan-400/50 bg-[#11273d]';

                  return (
                    <div
                      key={cId}
                      className={`rounded-lg border p-2.5 flex flex-col justify-between gap-2 ${accentBorder}`}
                    >
                      <div className="flex items-start gap-2.5">
                        <ConsumableIconTile consumableId={cId} count={qty} size="sm" />
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-bold text-[#f4f7ff]">
                            {meta.name}{' '}
                            <span className="font-mono text-[#f4cc6c] tabular-nums">×{qty}</span>
                          </div>
                          <div className="text-[10px] text-[#a7c0e3] leading-snug">
                            1 PA · {meta.effectText}
                          </div>
                        </div>
                      </div>

                      {cId === 'elemental_oil' ? (
                        <div className="flex flex-wrap items-center gap-1 pt-0.5">
                          {CHOICE_ELEMENTS.map((el) => (
                            <button
                              key={el}
                              type="button"
                              disabled={blocked}
                              onClick={() => {
                                onChangeSelectedElement(el);
                                if (onUseConsumableSelf) {
                                  onUseConsumableSelf('elemental_oil', el);
                                }
                                setOpenMenu(null);
                              }}
                              className="rounded border border-[#f4cc6c]/55 bg-[#2a3b5c] px-2 py-1 text-[10px] font-bold text-[#fde6a8] hover:bg-[#354b75] disabled:opacity-40 cursor-pointer whitespace-nowrap"
                            >
                              Imbuir {el}
                            </button>
                          ))}
                          <button
                            type="button"
                            disabled={blocked}
                            onClick={() => {
                              onSelectAction({
                                type: 'consumable',
                                item: 'elemental_oil',
                                chosenElement: selectedElement,
                              });
                              setOpenMenu(null);
                            }}
                            className="ro-btn-royal rounded px-2 py-1 text-[10px] font-bold disabled:opacity-40 cursor-pointer whitespace-nowrap"
                          >
                            Aliado ({selectedElement})
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center justify-end gap-1.5">
                          {onUseConsumableSelf && (
                            <button
                              type="button"
                              disabled={blocked}
                              onClick={() => {
                                onUseConsumableSelf(cId);
                                setOpenMenu(null);
                              }}
                              className="rounded border border-emerald-400/70 bg-emerald-600/35 px-2.5 py-1 text-[11px] font-bold text-emerald-100 hover:bg-emerald-500/45 disabled:opacity-40 cursor-pointer whitespace-nowrap"
                            >
                              Em Si
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={blocked}
                            onClick={() => {
                              onSelectAction({ type: 'consumable', item: cId });
                              setOpenMenu(null);
                            }}
                            className="ro-btn-royal rounded px-2.5 py-1 text-[11px] font-bold disabled:opacity-40 cursor-pointer whitespace-nowrap"
                          >
                            Aliado
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Full-Width Stretched Action Bar (Zero Horizontal Scrollbar) */}
      <div className="pointer-events-auto ro-hud-bar w-fit max-w-full rounded-xl px-3.5 py-2">
        <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5">
          {/* Left: Compact Active Unit Readout with Sprite Portrait */}
          <div className="flex items-center gap-2.5 shrink-0 min-w-0">
            <UnitAvatarFrame
              isMonster={activeUnit.isMonster}
              profession={profId}
              gender={activeUnit.gender}
              headSpriteId={activeUnit.headSpriteId}
              monsterSubclass={activeUnit.monsterSubclass}
              team={activeUnit.team}
              size="sm"
              active
              isBoss={Boolean(
                activeUnit.isMonster &&
                  activeUnit.monsterSubclass &&
                  MONSTER_SUBCLASSES[activeUnit.monsterSubclass]?.isBoss,
              )}
              name={activeUnit.name}
            />
            <div className="min-w-0 max-w-[190px]">
              <div className="flex items-center gap-1.5">
                <span
                  className={`font-display text-xs font-bold truncate ${
                    activeUnit.team === 'blue' ? 'text-sky-200' : 'text-rose-300'
                  }`}
                >
                  {activeUnit.name.replace(' (Azul)', '').replace(' (Vermelho)', '')}
                </span>
                {postureAlert && (
                  <span className="font-mono text-[10px] font-bold text-rose-300 whitespace-nowrap shrink-0">
                    [{postureAlert}]
                  </span>
                )}
                {!postureAlert && activeUnit.status.preparedReaction && (
                  <span className="font-mono text-[10px] font-bold text-[#f4cc6c] whitespace-nowrap shrink-0">
                    [Preparado]
                  </span>
                )}
              </div>
              <div className="text-[10px] text-[#9eb6db] truncate">{subtitle}</div>
            </div>

            {!collapsed && (
              <div className="hidden md:flex items-center gap-2 border-l border-[#2b446e] pl-2.5 font-mono text-[11px] tabular-nums whitespace-nowrap shrink-0">
                <span className="text-emerald-400 font-bold">
                  PV {activeUnit.hp}/{activeUnit.maxHp}
                </span>
                <span className="text-[#4a6a9b]">·</span>
                <span className="text-sky-300 font-bold">
                  PM {activeUnit.pm}/{activeUnit.maxPm}
                </span>
                <span className="text-[#4a6a9b]">·</span>
                <span
                  className="text-[#f4cc6c] font-bold"
                  title={
                    activeUnit.isMonster
                      ? 'Monstros mantêm 2 PA fixos por turno'
                      : `PA Máx por FOR (${getUnitEffectivePaEconomy(activeUnit).maxPa}) · Recuperação por AGI (+${getUnitEffectivePaEconomy(activeUnit).paRegen}/turno)`
                  }
                >
                  PA {activeUnit.pa}/{getUnitEffectivePaEconomy(activeUnit).maxPa}
                  {!activeUnit.isMonster && (
                    <span className="text-[#fde6a8]/75 font-normal">
                      {' '}
                      (+{getUnitEffectivePaEconomy(activeUnit).paRegen}/t)
                    </span>
                  )}
                </span>
                <span className="text-[#4a6a9b]">·</span>
                <span className="text-[#eef4ff]">Mov {availMove}</span>
                <span className="text-[#4a6a9b]">·</span>
                <span className="text-[#a7c0e3]">
                  RD {effectivePhysRd}/{activeUnit.magicRd} · ESQ {activeUnit.baseFlee}
                </span>
              </div>
            )}
          </div>

          {/* Center: Single-Row Action Categories */}
          {!collapsed && (
            <div className="flex flex-nowrap items-center gap-1.5 shrink-0">
              {isPlayerTurn ? (
                <>
                  {/* Mover */}
                  <button
                    type="button"
                    disabled={!canMove}
                    onClick={() => {
                      setOpenMenu(null);
                      onSelectAction(
                        selectedAction?.type === 'move' ? null : { type: 'move' },
                      );
                    }}
                    className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap shrink-0 ${
                      selectedAction?.type === 'move'
                        ? 'border-sky-300 bg-sky-600/35 text-sky-100'
                        : 'border-[#33507f] bg-[#162745] text-[#e8f0ff] hover:border-sky-400'
                    }`}
                  >
                    <Footprints className="w-3.5 h-3.5 text-sky-300" />
                    Mover ({availMove})
                  </button>

                  {/* Manobras */}
                  <button
                    type="button"
                    disabled={isAnimating}
                    onClick={() => toggleMenu('maneuvers')}
                    className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold transition cursor-pointer disabled:opacity-40 whitespace-nowrap shrink-0 ${
                      openMenu === 'maneuvers' || isManeuverSelected
                        ? 'border-[#f4cc6c] bg-[#243d6b] text-[#fde6a8]'
                        : postureAlert
                          ? 'border-rose-400/80 bg-[#3a1626] text-rose-200 hover:bg-[#4c1c31]'
                          : 'border-[#33507f] bg-[#162745] text-[#e8f0ff] hover:border-[#f4cc6c]/70'
                    }`}
                  >
                    <Swords className="w-3.5 h-3.5 text-[#f4cc6c]" />
                    {isManeuverSelected && activeSkillSelected
                      ? activeSkillSelected.name
                      : 'Manobras'}
                    {openMenu === 'maneuvers' ? (
                      <ChevronDown className="w-3 h-3" />
                    ) : (
                      <ChevronUp className="w-3 h-3" />
                    )}
                  </button>

                  {/* Habilidades */}
                  <button
                    type="button"
                    disabled={isAnimating}
                    onClick={() => toggleMenu('skills')}
                    className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold transition cursor-pointer disabled:opacity-40 whitespace-nowrap shrink-0 ${
                      openMenu === 'skills' || isClassSkillSelected
                        ? 'border-[#f4cc6c] bg-[#243d6b] text-[#fde6a8]'
                        : 'border-[#33507f] bg-[#162745] text-[#e8f0ff] hover:border-[#f4cc6c]/70'
                    }`}
                  >
                    <Sparkles className="w-3.5 h-3.5 text-[#f4cc6c]" />
                    {isClassSkillSelected && activeSkillSelected
                      ? activeSkillSelected.name
                      : `Habilidades (${classSkills.length})`}
                    {openMenu === 'skills' ? (
                      <ChevronDown className="w-3 h-3" />
                    ) : (
                      <ChevronUp className="w-3 h-3" />
                    )}
                  </button>

                  {/* Itens (Run only when available) */}
                  {hasItems && (
                    <button
                      type="button"
                      disabled={isAnimating}
                      onClick={() => toggleMenu('items')}
                      className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold transition cursor-pointer disabled:opacity-40 whitespace-nowrap shrink-0 ${
                        openMenu === 'items' || isConsumableSelected
                          ? 'border-emerald-400 bg-emerald-600/30 text-emerald-100'
                          : 'border-[#33507f] bg-[#162745] text-[#e8f0ff] hover:border-emerald-400/70'
                      }`}
                    >
                      <FlaskConical className="w-3.5 h-3.5 text-emerald-300" />
                      Itens ({totalConsumablesCount})
                    </button>
                  )}

                  {/* Libertar Batedor (1 PA — Resgate 1.2) */}
                  {canLiberateCaptive && onLiberateCaptive && (
                    <button
                      type="button"
                      disabled={isAnimating}
                      onClick={() => {
                        setOpenMenu(null);
                        onLiberateCaptive();
                      }}
                      className="flex items-center gap-1.5 rounded-lg border border-emerald-400 bg-emerald-600/35 px-3 py-1.5 text-xs font-bold text-emerald-100 hover:bg-emerald-500/45 disabled:opacity-40 transition cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Shield className="w-3.5 h-3.5 text-emerald-300" />
                      Libertar Batedor (1 PA)
                    </button>
                  )}

                  {/* Encerrar Turno */}
                  <button
                    type="button"
                    disabled={isAnimating}
                    onClick={() => {
                      setOpenMenu(null);
                      onEndTurn();
                    }}
                    className="ro-btn-gold flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold disabled:opacity-40 transition cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <SkipForward className="w-3.5 h-3.5" />
                    Encerrar Turno
                  </button>
                </>
              ) : isCombatPaused ? (
                <div className="flex items-center gap-2.5 text-xs font-semibold text-[#fde6a8] whitespace-nowrap shrink-0 px-2">
                  <Pause className="w-4 h-4 shrink-0 text-[#f4cc6c]" />
                  <span>
                    Combate pausado ·{' '}
                    {activeUnit.name.replace(' (Azul)', '').replace(' (Vermelho)', '')}
                  </span>
                  {onResumeCombat && (
                    <button
                      type="button"
                      onClick={onResumeCombat}
                      className="ro-btn-gold flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-bold transition cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Play className="w-3 h-3" />
                      Retomar
                    </button>
                  )}
                </div>
              ) : (
                <div className="flex items-center gap-2 text-xs font-semibold text-[#f4cc6c] whitespace-nowrap shrink-0 px-2">
                  <Bot className="w-4 h-4 shrink-0" />
                  {isAutoCombat
                    ? autoPersonaName
                      ? `IA (${autoPersonaName}) comandando ${activeUnit.name}...`
                      : `IA comandando ${activeUnit.name}...`
                    : 'Turno do Adversário...'}
                </div>
              )}
            </div>
          )}

          {/* Right: Compact Collapse Control (Camera controls moved to dedicated bottom-right box) */}
          <div className="flex items-center gap-1 border-l border-[#2b446e] pl-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setOpenMenu(null);
                setCollapsed((c) => !c);
              }}
              title={collapsed ? 'Expandir Barra' : 'Recolher Barra'}
              aria-label={collapsed ? 'Expandir Barra de Ações' : 'Recolher Barra de Ações'}
              className="rounded border border-[#33507f] bg-[#162745] p-1.5 text-[#cfe0f8] hover:text-[#f4cc6c] transition cursor-pointer"
            >
              {collapsed ? (
                <ChevronUp className="w-3.5 h-3.5" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
