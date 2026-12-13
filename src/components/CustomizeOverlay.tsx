import React, { useState } from 'react';
import {
  ArrowLeft,
  Bot,
  CheckCircle2,
  Dices,
  Layers,
  Shuffle,
  Skull,
  Sparkles,
  Swords,
  UserCheck,
  Wand2,
} from 'lucide-react';
import { computeDerivedUnitStats } from '../game/classes';
import { ELEMENT_META, ELEMENT_ORDER } from '../game/elements';
import {
  AMULET_ORDER,
  AMULETS,
  ARMOR_ORDER,
  ARMORS,
  generateCoherentLoadout,
  getAllowedMainHandsForProfession,
  getAllowedOffHandsForProfession,
  getCoherentArmorIds,
  getCoherentMainHandPoolForProfession,
  getCoherentOffHandPoolForProfession,
  inferElementForDraft,
  MAIN_HAND_ORDER,
  MAIN_HAND_WEAPONS,
  OFF_HAND_ITEMS,
  OFF_HAND_ORDER,
  RING_ORDER,
  RINGS,
  sanitizeLoadoutForCombatant,
} from '../game/equipment';
import {
  getArchetypeColorHex,
  getDefaultSubclassForFamily,
  getUnitSkills,
  isMonsterArchetype,
  MONSTER_FAMILIES,
  MONSTER_SUBCLASSES,
} from '../game/monsters';
import {
  PROFESSION_DEFINITIONS,
  PROFESSION_ORDER,
  resolveProfessionId,
} from '../game/professions';
import { ATTRIBUTE_KEYS, getDefaultHumanAttrsForProfession, RACE_DEFINITIONS } from '../game/races';
import {
  getHeroPassiveSummaries,
  getSpentAttributePoints,
  getSpentSkillPoints,
  investAttributePointInDraft,
  investSkillPointInDraft,
  randomizeDraftLevelAndSkills,
  RESPEC_GOLD_COST,
  respecHeroDraftSkills,
} from '../game/skillTree';
import { EquipmentSetSynergyList, getItemSetDef } from './EquipmentSetPanel';
import {
  AmuletId,
  ArmorId,
  AttributeKey,
  MainHandId,
  MonsterFamilyId,
  MonsterSubclassId,
  OffHandId,
  ProfessionId,
  RaceId,
  RingId,
  RunState,
  UnitCustomizationDraft,
} from '../game/types';
import { AptitudeIcon, ArchetypeIcon } from './SetupOverlay';
import { SkillTreePanel } from './SkillTreePanel';

interface CustomizeOverlayProps {
  drafts: UnitCustomizationDraft[];
  isAutoCombat: boolean;
  runState?: RunState | null;
  towerSetupMode?: boolean;
  spawnMode?: 'standard' | 'scattered';
  onChangeSpawnMode?: (mode: 'standard' | 'scattered') => void;
  onChangeTowerPartySize?: (delta: number) => void;
  onUpdateDraft: (
    draftId: string,
    updater: (d: UnitCustomizationDraft) => UnitCustomizationDraft,
  ) => void;
  onRandomizeAllCoherent: () => void;
  onResetRecommendedAll: () => void;
  onInvestSkillInRun?: (draftId: string, skillId: string) => void;
  onInvestAttributeInRun?: (draftId: string, attr: AttributeKey) => void;
  onRespecHeroInRun?: (draftId: string) => void;
  onUseSkillManualInRun?: (draftId: string) => void;
  onBack: () => void;
  onConfirmStart: () => void;
}

export const CustomizeOverlay: React.FC<CustomizeOverlayProps> = ({
  drafts,
  isAutoCombat,
  runState,
  towerSetupMode = false,
  spawnMode,
  onChangeSpawnMode,
  onChangeTowerPartySize,
  onUpdateDraft,
  onRandomizeAllCoherent,
  onResetRecommendedAll,
  onInvestSkillInRun,
  onInvestAttributeInRun,
  onRespecHeroInRun,
  onUseSkillManualInRun,
  onBack,
  onConfirmStart,
}) => {
  const isRunMode = Boolean(runState?.active);
  const lockLevelTo1 = isRunMode || towerSetupMode;
  const [selectedId, setSelectedId] = useState<string>(drafts[0]?.draftId ?? '');
  const [middleTab, setMiddleTab] = useState<'gear' | 'skills'>('gear');

  const selected = drafts.find((d) => d.draftId === selectedId) ?? drafts[0];
  if (!selected) return null;

  const isMonster = selected.isMonster || isMonsterArchetype(selected.unitClass);
  const monsterFamilyId = isMonster
    ? (selected.unitClass as MonsterFamilyId)
    : null;
  const monsterFamily = monsterFamilyId ? MONSTER_FAMILIES[monsterFamilyId] : null;
  const monsterSubclassId: MonsterSubclassId | undefined = isMonster
    ? (selected.monsterSubclass ??
      (monsterFamilyId ? getDefaultSubclassForFamily(monsterFamilyId) : undefined))
    : undefined;
  const monsterSub = monsterSubclassId ? MONSTER_SUBCLASSES[monsterSubclassId] : null;
  const isLockedRunEnemy = isRunMode && selected.team === 'red';

  const profKey = resolveProfessionId(selected.profession);
  const profDef = PROFESSION_DEFINITIONS[profKey] ?? PROFESSION_DEFINITIONS.swordsman;
  const raceDef = !isMonster ? (RACE_DEFINITIONS[selected.race] ?? RACE_DEFINITIONS.human) : null;

  const derived = !isMonster
    ? computeDerivedUnitStats(
        profKey,
        selected.race ?? 'human',
        selected.loadout,
        selected.humanBonusAttrs,
        selected.baseAttributesOverride,
        undefined,
        selected.skills,
        selected.allocatedAttributes,
      )
    : null;

  const mainHandItem = MAIN_HAND_WEAPONS[selected.loadout.mainHand];
  const isTwoHanded = mainHandItem.hands === 2;

  const rawAvailableMainHands: MainHandId[] =
    isRunMode && runState ? Array.from(new Set(runState.unlockedMainHands)) : MAIN_HAND_ORDER;
  const rawAvailableOffHands: OffHandId[] =
    isRunMode && runState
      ? Array.from(new Set<OffHandId>(['none', ...runState.unlockedOffHands]))
      : OFF_HAND_ORDER;

  const availableMainHands: MainHandId[] = !isMonster
    ? getAllowedMainHandsForProfession(profKey, rawAvailableMainHands)
    : rawAvailableMainHands;
  const availableOffHands: OffHandId[] = !isMonster
    ? getAllowedOffHandsForProfession(profKey, selected.loadout.mainHand, rawAvailableOffHands)
    : rawAvailableOffHands;

  const availableArmors: ArmorId[] =
    isRunMode && runState?.unlockedArmors && runState.unlockedArmors.length > 0
      ? Array.from(new Set(runState.unlockedArmors))
      : ARMOR_ORDER;
  const availableRings: RingId[] =
    isRunMode && runState
      ? Array.from(new Set<RingId>(['none', ...(runState.unlockedRings ?? [])]))
      : RING_ORDER;
  const availableAmulets: AmuletId[] =
    isRunMode && runState
      ? Array.from(new Set<AmuletId>(['none', ...(runState.unlockedAmulets ?? [])]))
      : AMULET_ORDER;

  const recMainSet = new Set(getCoherentMainHandPoolForProfession(profKey));
  const recOffSet = new Set(
    getCoherentOffHandPoolForProfession(profKey, selected.loadout.mainHand),
  );
  const recArmorSet = new Set(getCoherentArmorIds(profKey));

  const unitSkills = getUnitSkills(
    selected.unitClass,
    selected.monsterSubclass,
    selected,
    isRunMode,
  );
  const activePassives = !isMonster
    ? getHeroPassiveSummaries(profKey, selected.skills)
    : [];

  const estDamage =
    !isMonster && derived
      ? mainHandItem.isMagic
        ? Math.floor(derived.attributes.INT * 2.5) + derived.magicGearDamage + 8
        : derived.isRangedWeapon
          ? Math.floor(derived.attributes.DEX * 2.1) + derived.weaponDamage
          : Math.floor(derived.attributes.FOR * 3) + derived.weaponDamage
      : 0;

  const handleProfessionChange = (nextProf: ProfessionId) => {
    onUpdateDraft(selected.draftId, (d) => {
      if (d.profession === nextProf) return d;
      const coherent = sanitizeLoadoutForCombatant(
        generateCoherentLoadout(
          nextProf,
          false,
          isRunMode && runState ? runState.unlockedMainHands : undefined,
          isRunMode && runState ? runState.unlockedOffHands : undefined,
        ),
        nextProf,
      );
      const lvl = Math.max(1, d.level ?? 1);
      return {
        ...d,
        profession: nextProf,
        race: 'human',
        humanBonusAttrs: getDefaultHumanAttrsForProfession(nextProf),
        loadout: { ...coherent, armorElement: d.loadout.armorElement },
        skills: {},
        skillPoints: lvl,
      };
    });
  };

  const handleRaceChange = (_race: RaceId) => {
    onUpdateDraft(selected.draftId, (d) => ({
      ...d,
      race: 'human',
    }));
  };

  const handleHumanAttrChange = (slotIdx: 0 | 1, attr: AttributeKey) => {
    onUpdateDraft(selected.draftId, (d) => {
      const otherIdx = slotIdx === 0 ? 1 : 0;
      const next: [AttributeKey, AttributeKey] = [...d.humanBonusAttrs] as [
        AttributeKey,
        AttributeKey,
      ];
      if (next[otherIdx] === attr) {
        next[otherIdx] = next[slotIdx];
      }
      next[slotIdx] = attr;
      return { ...d, humanBonusAttrs: next };
    });
  };

  const handleMainHandChange = (mainHand: MainHandId) => {
    onUpdateDraft(selected.draftId, (d) => {
      if (d.isMonster) return d;
      const nextLoadout = sanitizeLoadoutForCombatant(
        {
          ...d.loadout,
          mainHand,
        },
        d.profession,
      );
      return { ...d, loadout: nextLoadout };
    });
  };

  const handleAmuletChange = (amulet: AmuletId) => {
    onUpdateDraft(selected.draftId, (d) => ({
      ...d,
      loadout: { ...d.loadout, amulet },
    }));
  };

  const handleApplyRecommendedForUnit = () => {
    onUpdateDraft(selected.draftId, (d) => {
      if (d.isMonster) return d;
      const loadout = sanitizeLoadoutForCombatant(
        generateCoherentLoadout(
          d.profession,
          false,
          isRunMode && runState ? runState.unlockedMainHands : undefined,
          isRunMode && runState ? runState.unlockedOffHands : undefined,
        ),
        d.profession,
      );
      const armorElement = d.loadout.armorElement;
      const nextLoadout = { ...loadout, armorElement };
      return {
        ...d,
        loadout: nextLoadout,
        element: inferElementForDraft(armorElement),
      };
    });
  };

  const handleRandomizeUnitFull = () => {
    if (lockLevelTo1) return;
    onUpdateDraft(selected.draftId, (d) => {
      if (d.isMonster) return d;
      const nextProf = PROFESSION_ORDER[Math.floor(Math.random() * PROFESSION_ORDER.length)];
      const loadout = sanitizeLoadoutForCombatant(
        generateCoherentLoadout(nextProf, true),
        nextProf,
      );
      const targetLvl = 2 + Math.floor(Math.random() * 6);
      const weaponCat = MAIN_HAND_WEAPONS[loadout.mainHand]?.weaponCategory;
      const teamLabel = d.team === 'blue' ? 'Azul' : 'Vermelho';
      const updated: UnitCustomizationDraft = {
        ...d,
        profession: nextProf,
        label: `${PROFESSION_DEFINITIONS[nextProf].name} (${teamLabel})`,
        humanBonusAttrs: getDefaultHumanAttrsForProfession(nextProf),
        loadout,
        element: inferElementForDraft(loadout.armorElement),
      };
      return randomizeDraftLevelAndSkills(updated, targetLvl, weaponCat);
    });
  };

  const handleInvestSkill = (skillId: string) => {
    if (isRunMode && onInvestSkillInRun) {
      onInvestSkillInRun(selected.draftId, skillId);
      return;
    }
    onUpdateDraft(selected.draftId, (d) => investSkillPointInDraft(d, skillId));
  };

  const handleInvestAttribute = (attr: AttributeKey) => {
    if (isRunMode && onInvestAttributeInRun) {
      onInvestAttributeInRun(selected.draftId, attr);
      return;
    }
    onUpdateDraft(selected.draftId, (d) => investAttributePointInDraft(d, attr));
  };

  const handleRespecSkills = () => {
    if (isRunMode && onRespecHeroInRun) {
      onRespecHeroInRun(selected.draftId);
      return;
    }
    onUpdateDraft(selected.draftId, (d) => respecHeroDraftSkills(d));
  };

  const handleFreeLevelChange = (nextLevel: number) => {
    if (lockLevelTo1) return;
    const clamped = Math.max(1, Math.min(10, nextLevel));
    const totalAttrPts = Math.max(0, clamped - 1);
    onUpdateDraft(selected.draftId, (d) => {
      const spent = getSpentSkillPoints(d.skills);
      const spentAttrs = getSpentAttributePoints(d.allocatedAttributes);
      const nextSkills = clamped < spent ? {} : d.skills;
      const nextSkillPts = clamped < spent ? clamped : Math.max(0, clamped - spent);
      const nextAllocated = totalAttrPts < spentAttrs ? {} : d.allocatedAttributes;
      const nextAttrPts =
        totalAttrPts < spentAttrs
          ? totalAttrPts
          : Math.max(0, totalAttrPts - spentAttrs);
      return {
        ...d,
        level: clamped,
        skills: nextSkills,
        skillPoints: nextSkillPts,
        allocatedAttributes: nextAllocated,
        attributePoints: nextAttrPts,
      };
    });
  };

  const handleMonsterSubclassChange = (subId: MonsterSubclassId) => {
    if (isLockedRunEnemy) return;
    const subDef = MONSTER_SUBCLASSES[subId];
    onUpdateDraft(selected.draftId, (d) => {
      const teamSuffix = d.team === 'blue' ? 'Azul' : 'Vermelho';
      const numMatch = d.label.match(/\s(\d+)\s\((Azul|Vermelho)\)$/);
      const numPart = numMatch ? ` ${numMatch[1]}` : '';
      return {
        ...d,
        monsterSubclass: subId,
        element: subDef.element,
        label: `${subDef.name}${numPart} (${teamSuffix})`,
      };
    });
  };

  const blueDrafts = drafts.filter((d) => d.team === 'blue');
  const redDrafts = drafts.filter((d) => d.team === 'red');
  const selectedColorHex = getArchetypeColorHex(selected.unitClass, profKey);

  return (
    <div className="pointer-events-auto fixed inset-0 z-20 flex items-center justify-center bg-[#090706]/82 p-3 sm:p-5">
      <div className="flex h-[92vh] max-h-[840px] w-full max-w-6xl flex-col rounded-xl border border-[#4a3723] bg-[#120f0d]/96 shadow-2xl overflow-hidden">
        {/* Top Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#36281b] bg-[#191410]/95 px-5 py-3">
          <div className="flex items-center gap-3">
            <div
              className={`flex h-9 w-9 items-center justify-center rounded-lg border ${
                towerSetupMode
                  ? 'border-indigo-500/45 bg-indigo-500/15 text-indigo-300'
                  : 'border-amber-600/45 bg-amber-600/15 text-amber-300'
              }`}
            >
              {towerSetupMode ? (
                <Layers className="w-5 h-5" />
              ) : isAutoCombat ? (
                <Bot className="w-5 h-5" />
              ) : (
                <UserCheck className="w-5 h-5" />
              )}
            </div>
            <div>
              <h2 className="font-display text-base sm:text-lg font-bold tracking-wide text-[#f7f1e3]">
                {towerSetupMode
                  ? 'Torre Infinita — Formação do Grupo Inicial (1 a 6 Heróis)'
                  : isRunMode && runState
                    ? `Preparação da Companhia — Ato 1 (${runState.act1Stats.arenasCompleted}/24)`
                    : 'Forja de Heróis, Árvore de Habilidades & Equipamentos'}
              </h2>
              <p className="text-xs text-[#b7ab98]">
                {towerSetupMode
                  ? 'Defina de 1 a 6 combatentes, escolha profissões, equipamentos iniciais e distribua 1 Ponto de Habilidade de Nv 1 antes do Andar 1'
                  : isRunMode
                    ? 'Personalize seus combatentes com armas compatíveis, pontos de habilidade e Manuais da Run'
                    : isAutoCombat
                      ? 'Modo Automático (IA vs. IA) · Ajuste profissões, habilidades e equipamentos antes da exibição'
                      : 'Profissões da 1ª Classe, Armas Restritas por Classe e Distribuição Livre de Pontos de Habilidade'}
              </p>
            </div>
          </div>

          {!isRunMode && (
            <div className="flex items-center gap-2">
              <button
                onClick={onResetRecommendedAll}
                className="flex items-center gap-1.5 rounded-lg border border-[#4a3723] bg-[#211a14] px-3 py-1.5 text-xs font-semibold text-[#e7ded0] hover:bg-[#2d231a] transition cursor-pointer whitespace-nowrap shrink-0"
              >
                <Wand2 className="w-3.5 h-3.5 text-sky-300" />
                Kits Ideais
              </button>
              <button
                onClick={onRandomizeAllCoherent}
                title={
                  towerSetupMode
                    ? 'Sorteia profissões e kits iniciais para o grupo da Torre (Nv 1)'
                    : 'Sorteia profissões, níveis equilibrados, pontos de habilidade e equipamentos coerentes'
                }
                className="flex items-center gap-1.5 rounded-lg border border-amber-600/50 bg-[#241b13] px-3 py-1.5 text-xs font-semibold text-amber-300 hover:bg-[#312418] transition cursor-pointer whitespace-nowrap shrink-0"
              >
                <Shuffle className="w-3.5 h-3.5" />
                {towerSetupMode ? 'Sortear Grupo' : 'Aleatorizar Coerente'}
              </button>
            </div>
          )}
        </div>

        {/* Main 3-Column Body */}
        <div className="grid flex-1 grid-cols-1 lg:grid-cols-12 overflow-hidden">
          {/* Left Column: Roster Selector */}
          <div className="lg:col-span-3 border-b lg:border-b-0 lg:border-r border-[#36281b] bg-[#16120f] overflow-y-auto tactical-scroll p-3 space-y-4">
            {towerSetupMode && onChangeTowerPartySize && (
              <div className="rounded-lg border border-indigo-500/40 bg-[#181622] p-2.5 flex items-center justify-between gap-2">
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-indigo-300">
                    Tamanho do Grupo
                  </div>
                  <div className="text-[10px] text-[#a7a0b8]">
                    Até 6 combatentes na Torre
                  </div>
                </div>
                <div className="flex items-center gap-1 rounded-lg border border-indigo-500/35 bg-[#100e18] p-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => onChangeTowerPartySize(-1)}
                    disabled={blueDrafts.length <= 1}
                    className="h-6 w-6 rounded bg-[#211d30] text-xs font-bold text-white hover:bg-[#2c2740] disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
                  >
                    -
                  </button>
                  <span className="px-1.5 text-xs font-mono font-bold tabular-nums text-indigo-200">
                    {blueDrafts.length}/6
                  </span>
                  <button
                    type="button"
                    onClick={() => onChangeTowerPartySize(1)}
                    disabled={blueDrafts.length >= 6}
                    className="h-6 w-6 rounded bg-[#211d30] text-xs font-bold text-white hover:bg-[#2c2740] disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
                  >
                    +
                  </button>
                </div>
              </div>
            )}

            {(towerSetupMode
              ? [{ title: 'Grupo da Torre (Nv 1)', list: blueDrafts, accent: 'text-indigo-300' }]
              : [
                  { title: 'Companhia Azul', list: blueDrafts, accent: 'text-sky-300' },
                  {
                    title: isRunMode ? 'Guardiões da Sala' : 'Hoste Vermelha',
                    list: redDrafts,
                    accent: 'text-rose-300',
                  },
                ]
            ).map((group) => (
              <div key={group.title} className="space-y-1.5">
                <div className={`text-[11px] font-bold uppercase tracking-wider px-1 ${group.accent}`}>
                  {group.title} ({group.list.length})
                </div>
                {group.list.map((unit) => {
                  const isSel = unit.draftId === selected.draftId;
                  const unitIsMonster = unit.isMonster || isMonsterArchetype(unit.unitClass);
                  const unitProf = resolveProfessionId(unit.profession);
                  const colorHex = getArchetypeColorHex(unit.unitClass, unitProf);
                  const subDef =
                    unitIsMonster && unit.monsterSubclass
                      ? MONSTER_SUBCLASSES[unit.monsterSubclass]
                      : unitIsMonster
                        ? MONSTER_SUBCLASSES[
                            getDefaultSubclassForFamily(unit.unitClass as MonsterFamilyId)
                          ]
                        : null;

                  const rosterSkills = getUnitSkills(
                    unit.unitClass,
                    unit.monsterSubclass,
                    unit,
                    isRunMode,
                  ).filter((s) => s.category === 'class_skill' || s.category === 'monster');

                  return (
                    <button
                      key={unit.draftId}
                      onClick={() => setSelectedId(unit.draftId)}
                      className={`w-full rounded-lg border p-2.5 text-left transition cursor-pointer ${
                        isSel
                          ? unit.team === 'blue'
                            ? 'border-sky-400 bg-sky-950/35 text-white'
                            : 'border-rose-400 bg-rose-950/35 text-white'
                          : 'border-[#322519] bg-[#1b1511] text-[#d6cbb8] hover:border-[#5e4730]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5 text-xs font-bold truncate">
                          <span style={{ color: colorHex }}>
                            <ArchetypeIcon
                              classId={unit.unitClass}
                              aptitude={unitProf}
                              className="w-3.5 h-3.5"
                            />
                          </span>
                          {unit.label}
                        </span>
                        <span className="text-[10px] font-semibold text-[#b7ab98] shrink-0">
                          {unitIsMonster
                            ? 'Bestiário'
                            : `${PROFESSION_DEFINITIONS[unitProf].name} · Nv${unit.level ?? 1}`}
                        </span>
                      </div>
                      <div className="mt-1 text-[10px] text-[#9f917c] truncate">
                        {unitIsMonster && subDef
                          ? `${subDef.roleBadge} · ${subDef.element}`
                          : `${MAIN_HAND_WEAPONS[unit.loadout.mainHand].name}${
                              (unit.skillPoints ?? 0) > 0 ? ` · ${unit.skillPoints} pt hab` : ''
                            }`}
                      </div>
                      {rosterSkills.length > 0 && (
                        <div className="mt-1 text-[10px] text-amber-300/85 truncate">
                          Hab: {rosterSkills.map((sk) => sk.name).join(' · ')}
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>

          {/* Middle Column: Combatant Customization OR Monster Subclass */}
          <div className="lg:col-span-6 overflow-y-auto tactical-scroll p-4 space-y-4">
            {/* Banner */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#3a2b1d] bg-[#191410] px-4 py-3">
              <div className="flex items-center gap-3">
                <div
                  className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#4a3723]"
                  style={{ backgroundColor: `${selectedColorHex}25`, color: selectedColorHex }}
                >
                  <ArchetypeIcon
                    classId={selected.unitClass}
                    aptitude={profKey}
                    className="w-5 h-5"
                  />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-display text-base font-bold text-[#f7f1e3]">
                      {selected.label}
                    </h3>
                    <span className="text-[11px] font-semibold text-amber-300">
                      {isMonster && monsterSub ? monsterSub.roleBadge : profDef.roleBadge}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#9f917c]">
                    {isMonster && monsterFamily
                      ? monsterFamily.subtitle
                      : profDef.description}
                  </p>
                </div>
              </div>

              {!isMonster && (
                <div className="flex items-center gap-1.5">
                  {!lockLevelTo1 && (
                    <button
                      onClick={handleRandomizeUnitFull}
                      title="Sorteia profissão, nível, pontos de habilidade e kit coerente para este combatente"
                      className="flex items-center gap-1.5 rounded-md border border-sky-500/40 bg-sky-950/30 px-2.5 py-1.5 text-[11px] font-semibold text-sky-300 hover:bg-sky-900/40 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Shuffle className="w-3.5 h-3.5" />
                      Aleatorizar Herói
                    </button>
                  )}
                  <button
                    onClick={handleApplyRecommendedForUnit}
                    className="flex items-center gap-1.5 rounded-md border border-amber-600/45 bg-[#241b13] px-2.5 py-1.5 text-[11px] font-semibold text-amber-300 hover:bg-[#312418] cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Wand2 className="w-3.5 h-3.5" />
                    Kit Sugerido
                  </button>
                </div>
              )}
            </div>

            {!isMonster && (
              <div className="flex items-center gap-2 border-b border-[#2e2217] pb-2">
                <button
                  type="button"
                  onClick={() => setMiddleTab('gear')}
                  className={`flex items-center gap-1.5 rounded-lg border px-3.5 py-1.5 text-xs font-bold transition cursor-pointer whitespace-nowrap shrink-0 ${
                    middleTab === 'gear'
                      ? 'border-amber-500 bg-amber-600 text-[#140e09]'
                      : 'border-[#3a2b1d] bg-[#18130f] text-[#d6cbb8] hover:border-amber-500/60'
                  }`}
                >
                  <Swords className="w-3.5 h-3.5" />
                  Ficha &amp; Equipamentos
                </button>
                <button
                  type="button"
                  onClick={() => setMiddleTab('skills')}
                  className={`flex items-center gap-1.5 rounded-lg border px-3.5 py-1.5 text-xs font-bold transition cursor-pointer whitespace-nowrap shrink-0 ${
                    middleTab === 'skills'
                      ? 'border-amber-500 bg-amber-600 text-[#140e09]'
                      : (selected.skillPoints ?? 0) > 0
                        ? 'border-amber-400/70 bg-amber-950/30 text-amber-200 hover:border-amber-400'
                        : 'border-[#3a2b1d] bg-[#18130f] text-[#d6cbb8] hover:border-amber-500/60'
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Habilidades
                  {(selected.skillPoints ?? 0) > 0 && (
                    <span className="font-mono text-[11px] tabular-nums">
                      ({selected.skillPoints} pt{(selected.skillPoints ?? 0) > 1 ? 's' : ''})
                    </span>
                  )}
                </button>
              </div>
            )}

            {isMonster && monsterFamily && monsterSub ? (
              /* Monster Subclass Picker */
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="text-xs font-bold uppercase tracking-wider text-[#e7ded0] flex items-center gap-1.5">
                    <Skull className="w-3.5 h-3.5 text-emerald-400" />
                    {isLockedRunEnemy
                      ? `Adversário da Sala (${monsterFamily.name})`
                      : `Subclasse de ${monsterFamily.name}`}
                  </div>
                  <span className="text-[11px] text-[#9f917c]">
                    {isLockedRunEnemy ? 'Definido pelo encontro da sala' : 'Ficha nativa do Bestiário'}
                  </span>
                </div>

                <p className="rounded-lg border border-[#322519] bg-[#16110e] px-3 py-2 text-xs text-[#d6cbb8]">
                  {monsterFamily.description}
                </p>

                <div className="space-y-2.5">
                  {monsterFamily.subclasses.map((subId) => {
                    const sub = MONSTER_SUBCLASSES[subId];
                    const active = monsterSub.id === subId;
                    const elMeta = ELEMENT_META[sub.element];

                    return (
                      <button
                        key={subId}
                        disabled={isLockedRunEnemy && !active}
                        onClick={() => handleMonsterSubclassChange(subId)}
                        className={`w-full rounded-xl border p-3.5 text-left transition space-y-2 ${
                          active
                            ? 'border-emerald-400 bg-emerald-950/25 text-white shadow-md'
                            : 'border-[#36281b] bg-[#18130f] text-[#d6cbb8] hover:border-[#5e4730] disabled:opacity-45'
                        } ${isLockedRunEnemy ? 'cursor-default' : 'cursor-pointer'}`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            {active && <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />}
                            <span className="text-sm font-bold text-[#f7f1e3]">{sub.name}</span>
                            <span className="text-[11px] text-[#b7ab98]">· {sub.roleBadge}</span>
                            {typeof sub.budget === 'number' && (
                              <span className="text-[10px] font-mono font-semibold text-sky-300">
                                · Budget {sub.budget}
                              </span>
                            )}
                          </div>
                          <span
                            className="text-[11px] font-bold"
                            style={{ color: elMeta.colorHex }}
                          >
                            {sub.element}
                          </span>
                        </div>

                        <div className="grid grid-cols-6 gap-1.5 rounded-lg bg-[#100d0a] p-2 text-center text-[10px] font-mono tabular-nums">
                          <div>
                            <div className="text-[#8b7d69]">PV</div>
                            <div className="font-bold text-emerald-400">{sub.maxHp}</div>
                          </div>
                          <div>
                            <div className="text-[#8b7d69]">PM</div>
                            <div className="font-bold text-sky-400">{sub.maxPm}</div>
                          </div>
                          <div>
                            <div className="text-[#8b7d69]">RD F/M</div>
                            <div className="font-bold text-amber-300">
                              {sub.physicalRd}/{sub.magicRd}
                            </div>
                          </div>
                          <div>
                            <div className="text-[#8b7d69]">DC ATK</div>
                            <div className="font-bold text-rose-300">{sub.attackDc}</div>
                          </div>
                          <div>
                            <div className="text-[#8b7d69]">ESQ</div>
                            <div className="font-bold text-cyan-300">+{sub.baseFlee}</div>
                          </div>
                          <div>
                            <div className="text-[#8b7d69]">DESLOC</div>
                            <div className="font-bold text-[#f4efe6]">{sub.speed}</div>
                          </div>
                        </div>

                        <div className="space-y-1 border-t border-[#2e2217] pt-1.5">
                          {sub.skills
                            .filter((sk) => sk.id !== 'dodge')
                            .map((sk) => (
                              <div key={sk.id} className="text-[11px] text-[#d6cbb8]">
                                <span className="font-bold text-amber-300">{sk.name}</span>{' '}
                                <span className="text-[10px] font-mono text-[#9f917c]">
                                  ({sk.paCost} PA{sk.pmCost > 0 ? ` · ${sk.pmCost} PM` : ''})
                                </span>
                                : {sk.description}
                              </div>
                            ))}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : middleTab === 'skills' ? (
              <SkillTreePanel
                draft={selected}
                isRunMode={isRunMode}
                respecCostGold={RESPEC_GOLD_COST}
                canAffordRespec={!isRunMode || (runState?.gold ?? 0) >= RESPEC_GOLD_COST}
                availableManuals={isRunMode ? runState?.skillManuals ?? 0 : 0}
                onInvestSkill={handleInvestSkill}
                onInvestAttribute={handleInvestAttribute}
                onRespec={handleRespecSkills}
                onUseManual={
                  isRunMode && onUseSkillManualInRun
                    ? () => onUseSkillManualInRun(selected.draftId)
                    : undefined
                }
                onChangeLevel={!lockLevelTo1 ? handleFreeLevelChange : undefined}
              />
            ) : (
              raceDef && (
                <>
                  {/* 1. Profession Selector */}
                  <div className="space-y-2">
                    <div className="text-xs font-bold uppercase tracking-wider text-amber-300">
                      1. Profissão (1ª Classe — Estilo Ragnarok)
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {PROFESSION_ORDER.map((pid) => {
                        const p = PROFESSION_DEFINITIONS[pid];
                        const active = profKey === pid;
                        return (
                          <button
                            key={pid}
                            onClick={() => handleProfessionChange(pid)}
                            className={`rounded-lg border px-2.5 py-2 text-left transition cursor-pointer ${
                              active
                                ? 'border-amber-400 bg-amber-600/18 text-white'
                                : 'border-[#3a2b1d] bg-[#18130f] text-[#d6cbb8] hover:border-[#5e4730]'
                            }`}
                          >
                            <div className="flex items-center gap-1.5 text-xs font-bold">
                              <span style={{ color: p.colorHex }}>
                                <AptitudeIcon aptitude={pid} className="w-3.5 h-3.5" />
                              </span>
                              {p.name}
                            </div>
                            <div className="text-[10px] text-[#9f917c] mt-0.5 leading-tight">
                              {p.subtitle}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* 2. Race (Human Only for 1st Class Pivot) */}
                  <div className="space-y-2">
                    <div className="text-xs font-bold uppercase tracking-wider text-amber-300">
                      2. Linhagem Humana (Atributos Bônus)
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {(['human'] as RaceId[]).map((rid) => {
                        const r = RACE_DEFINITIONS[rid];
                        return (
                          <button
                            key={rid}
                            onClick={() => handleRaceChange(rid)}
                            className="rounded-lg border border-amber-400 bg-amber-600/18 px-2.5 py-2 text-left text-white transition cursor-default"
                          >
                            <div className="text-xs font-bold">{r.name} (Padrão)</div>
                            <div className="text-[10px] font-mono text-amber-300/90 mt-0.5 leading-tight">
                              {r.attrSummary}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                    <div className="rounded-lg border border-amber-700/40 bg-[#1a140f] px-3 py-2 text-xs">
                      <span className="font-bold text-amber-300">{raceDef.passiveName}:</span>{' '}
                      <span className="text-[#d6cbb8]">{raceDef.passiveDesc}</span>
                    </div>

                    {selected.race === 'human' && (
                      <div className="flex flex-wrap items-center gap-3 rounded-lg border border-sky-600/35 bg-sky-950/20 px-3 py-2 text-xs">
                        <span className="font-semibold text-sky-300">
                          Versatilidade Humana (+1 em 2 Atributos):
                        </span>
                        {([0, 1] as const).map((slotIdx) => (
                          <select
                            key={slotIdx}
                            value={selected.humanBonusAttrs[slotIdx]}
                            onChange={(e) =>
                              handleHumanAttrChange(slotIdx, e.target.value as AttributeKey)
                            }
                            className="rounded border border-[#4a3723] bg-[#0f0c0a] px-2 py-1 text-xs font-bold text-white"
                          >
                            {ATTRIBUTE_KEYS.map((k) => (
                              <option key={k} value={k}>
                                +1 {k}
                              </option>
                            ))}
                          </select>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* 3. Defensive Element via Armor Enchantment */}
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-xs font-bold uppercase tracking-wider text-amber-300">
                        3. Elemento Defensivo da Armadura
                      </div>
                      <span className="text-[10px] text-[#9f917c]">
                        Heróis são Neutros por padrão; apenas o encantamento da armadura altera o elemento defensivo.
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {ELEMENT_ORDER.map((el) => {
                        const meta = ELEMENT_META[el];
                        const active = selected.element === el;
                        return (
                          <button
                            key={el}
                            disabled={isRunMode}
                            onClick={() =>
                              onUpdateDraft(selected.draftId, (d) => {
                                const armorElement = el === 'Neutro' ? undefined : el;
                                return {
                                  ...d,
                                  element: inferElementForDraft(armorElement),
                                  loadout: { ...d.loadout, armorElement },
                                };
                              })
                            }
                            className={`rounded-md border px-2.5 py-1 text-xs font-semibold transition ${
                              isRunMode ? 'cursor-default opacity-80' : 'cursor-pointer'
                            } ${
                              active
                                ? 'bg-[#251d16] text-white'
                                : 'border-[#3a2b1d] bg-[#16110e] text-[#9f917c] hover:text-[#e7ded0]'
                            }`}
                            style={
                              active
                                ? { borderColor: meta.colorHex, color: meta.colorHex }
                                : undefined
                            }
                          >
                            {meta.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* 4. Equipment (Strictly filtered by profession!) */}
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-xs font-bold uppercase tracking-wider text-amber-300">
                        4. Equipamentos ({profDef.name})
                      </div>
                      <span className="text-[10px] text-sky-300/90">
                        {profDef.weaponRuleSummary}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {/* Armor */}
                      <div className="rounded-lg border border-[#3a2b1d] bg-[#18130f] p-3 space-y-1.5">
                        <label className="text-[11px] font-bold uppercase tracking-wider text-sky-300">
                          Armadura
                        </label>
                        <select
                          value={selected.loadout.armor}
                          onChange={(e) => {
                            const nextArmor = e.target.value as ArmorId;
                            onUpdateDraft(selected.draftId, (d) => {
                              const armorElement =
                                isRunMode && runState
                                  ? runState.itemInstances?.find(
                                      (i) => i.slot === 'armor' && i.itemId === nextArmor,
                                    )?.imbuedElement
                                  : d.loadout.armorElement;
                              return {
                                ...d,
                                element: inferElementForDraft(armorElement),
                                loadout: { ...d.loadout, armor: nextArmor, armorElement },
                              };
                            });
                          }}
                          className="w-full rounded border border-[#4a3723] bg-[#0e0b09] px-2.5 py-1.5 text-xs font-semibold text-white"
                        >
                          {availableArmors.map((aid) => {
                            const a = ARMORS[aid];
                            const rec = recArmorSet.has(aid) ? ' ★' : '';
                            const setTag = getItemSetDef('armor', aid) ? ' · Conj.' : '';
                            return (
                              <option key={aid} value={aid}>
                                {a.name} ({a.category}){setTag}{rec}
                              </option>
                            );
                          })}
                        </select>
                        <div className="flex flex-wrap gap-1.5 text-[10px] font-mono tabular-nums text-[#d6cbb8]">
                          <span>RD Fís +{ARMORS[selected.loadout.armor].physicalRd}</span>
                          <span>· RD Mág +{ARMORS[selected.loadout.armor].magicRd}</span>
                          {ARMORS[selected.loadout.armor].fleeMod !== 0 && (
                            <span>
                              · ESQ {ARMORS[selected.loadout.armor].fleeMod > 0 ? '+' : ''}
                              {ARMORS[selected.loadout.armor].fleeMod}
                            </span>
                          )}
                          {ARMORS[selected.loadout.armor].maxPmBonus > 0 && (
                            <span>· +{ARMORS[selected.loadout.armor].maxPmBonus} PM</span>
                          )}
                        </div>
                        {(() => {
                          const s = getItemSetDef('armor', selected.loadout.armor);
                          return s ? (
                            <div className="text-[10px] font-semibold text-emerald-300">
                              Conjunto: {s.name}
                            </div>
                          ) : null;
                        })()}
                      </div>

                      {/* Main Hand */}
                      <div className="rounded-lg border border-[#3a2b1d] bg-[#18130f] p-3 space-y-1.5">
                        <label className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
                          Mão Principal ({mainHandItem.hands}M)
                        </label>
                        <select
                          value={selected.loadout.mainHand}
                          disabled={availableMainHands.length <= 1}
                          onChange={(e) => handleMainHandChange(e.target.value as MainHandId)}
                          className="w-full rounded border border-[#4a3723] bg-[#0e0b09] px-2.5 py-1.5 text-xs font-semibold text-white disabled:opacity-70"
                        >
                          {availableMainHands.map((wid) => {
                            const w = MAIN_HAND_WEAPONS[wid];
                            const rec = recMainSet.has(wid) ? ' ★' : '';
                            const setTag = getItemSetDef('mainHand', wid) ? ' · Conj.' : '';
                            return (
                              <option key={wid} value={wid}>
                                {w.name} ({w.hands}M · {w.damageTypeLabel}){setTag}{rec}
                              </option>
                            );
                          })}
                        </select>
                        <div className="flex flex-wrap gap-1.5 text-[10px] font-mono tabular-nums text-amber-200">
                          <span>Dano {mainHandItem.damage}</span>
                          {mainHandItem.magicDamageBonus > 0 && (
                            <span>· +{mainHandItem.magicDamageBonus} Mág</span>
                          )}
                          <span>· DC {mainHandItem.dcBonus >= 0 ? `+${mainHandItem.dcBonus}` : mainHandItem.dcBonus}</span>
                          <span>· Alc {mainHandItem.range}</span>
                          {mainHandItem.fleeMod !== 0 && (
                            <span>· ESQ {mainHandItem.fleeMod > 0 ? `+${mainHandItem.fleeMod}` : mainHandItem.fleeMod}</span>
                          )}
                          {mainHandItem.maxPmBonus > 0 && (
                            <span>· +{mainHandItem.maxPmBonus} PM</span>
                          )}
                        </div>
                        {(() => {
                          const s = getItemSetDef('mainHand', selected.loadout.mainHand);
                          return s ? (
                            <div className="text-[10px] font-semibold text-emerald-300">
                              Conjunto: {s.name}
                            </div>
                          ) : null;
                        })()}
                      </div>

                      {/* Off Hand */}
                      <div className="rounded-lg border border-[#3a2b1d] bg-[#18130f] p-3 space-y-1.5">
                        <label className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
                          Mão Secundária
                        </label>
                        <select
                          value={selected.loadout.offHand}
                          disabled={isTwoHanded || availableOffHands.length <= 1}
                          onChange={(e) =>
                            onUpdateDraft(selected.draftId, (d) => ({
                              ...d,
                              loadout: sanitizeLoadoutForCombatant(
                                { ...d.loadout, offHand: e.target.value as OffHandId },
                                d.profession,
                              ),
                            }))
                          }
                          className="w-full rounded border border-[#4a3723] bg-[#0e0b09] px-2.5 py-1.5 text-xs font-semibold text-white disabled:opacity-45"
                        >
                          {availableOffHands.map((oid) => {
                            const o = OFF_HAND_ITEMS[oid];
                            const rec = recOffSet.has(oid) && oid !== 'none' ? ' ★' : '';
                            const setTag = getItemSetDef('offHand', oid) ? ' · Conj.' : '';
                            return (
                              <option key={oid} value={oid}>
                                {o.name}{setTag}{rec}
                              </option>
                            );
                          })}
                        </select>
                        <p className="text-[11px] text-[#b7ab98]">
                          {isTwoHanded
                            ? 'Bloqueado pela empunhadura de 2 Mãos (-1 Esquiva)'
                            : OFF_HAND_ITEMS[selected.loadout.offHand].effectText}
                        </p>
                        {!isTwoHanded &&
                          (() => {
                            const s = getItemSetDef('offHand', selected.loadout.offHand);
                            return s ? (
                              <div className="text-[10px] font-semibold text-emerald-300">
                                Conjunto: {s.name}
                              </div>
                            ) : null;
                          })()}
                      </div>

                      {/* Ring */}
                      <div className="rounded-lg border border-[#3a2b1d] bg-[#18130f] p-3 space-y-1.5">
                        <label className="text-[11px] font-bold uppercase tracking-wider text-emerald-300">
                          Anel
                        </label>
                        <select
                          value={selected.loadout.ring}
                          disabled={isRunMode && availableRings.length <= 1}
                          onChange={(e) =>
                            onUpdateDraft(selected.draftId, (d) => ({
                              ...d,
                              loadout: { ...d.loadout, ring: e.target.value as RingId },
                            }))
                          }
                          className="w-full rounded border border-[#4a3723] bg-[#0e0b09] px-2.5 py-1.5 text-xs font-semibold text-white disabled:opacity-45"
                        >
                          {availableRings.map((rid) => {
                            const r = RINGS[rid];
                            const rec =
                              r.recommendedProfessions.includes(profKey) && rid !== 'none'
                                ? ' ★'
                                : '';
                            const setTag = getItemSetDef('ring', rid) ? ' · Conj.' : '';
                            return (
                              <option key={rid} value={rid}>
                                {r.name}{setTag}{rec}
                              </option>
                            );
                          })}
                        </select>
                        <p className="text-[11px] text-[#b7ab98]">
                          {isRunMode && availableRings.length <= 1
                            ? 'Sem anéis disponíveis na Run'
                            : RINGS[selected.loadout.ring].effectText}
                        </p>
                        {(() => {
                          const s = getItemSetDef('ring', selected.loadout.ring);
                          return s ? (
                            <div className="text-[10px] font-semibold text-emerald-300">
                              Conjunto: {s.name}
                            </div>
                          ) : null;
                        })()}
                      </div>

                      {/* Amulet */}
                      <div className="sm:col-span-2 rounded-lg border border-[#3a2b1d] bg-[#18130f] p-3 space-y-1.5">
                        <label className="text-[11px] font-bold uppercase tracking-wider text-purple-300">
                          Amuleto / Colar
                        </label>
                        <select
                          value={selected.loadout.amulet}
                          disabled={isRunMode && availableAmulets.length <= 1}
                          onChange={(e) => handleAmuletChange(e.target.value as AmuletId)}
                          className="w-full rounded border border-[#4a3723] bg-[#0e0b09] px-2.5 py-1.5 text-xs font-semibold text-white disabled:opacity-45"
                        >
                          {availableAmulets.map((aid) => {
                            const am = AMULETS[aid];
                            const rec =
                              am.recommendedProfessions.includes(profKey) && aid !== 'none'
                                ? ' ★'
                                : '';
                            const setTag = getItemSetDef('amulet', aid) ? ' · Conj.' : '';
                            return (
                              <option key={aid} value={aid}>
                                {am.name}{setTag}{rec}
                              </option>
                            );
                          })}
                        </select>
                        <p className="text-[11px] text-[#b7ab98]">
                          {isRunMode && availableAmulets.length <= 1
                            ? 'Sem amuletos/colares disponíveis na Run'
                            : AMULETS[selected.loadout.amulet].effectText}
                        </p>
                        {(() => {
                          const s = getItemSetDef('amulet', selected.loadout.amulet);
                          return s ? (
                            <div className="text-[10px] font-semibold text-emerald-300">
                              Conjunto: {s.name}
                            </div>
                          ) : null;
                        })()}
                      </div>
                    </div>
                  </div>
                </>
              )
            )}
          </div>

          {/* Right Column: Live Calculated Combat Sheet */}
          <div className="lg:col-span-3 border-t lg:border-t-0 lg:border-l border-[#36281b] bg-[#16120f] overflow-y-auto tactical-scroll p-4 space-y-4">
            <div className="font-display text-xs font-bold uppercase tracking-wider text-amber-300">
              {isMonster ? 'Ficha do Monstro' : 'Pergaminho do Combatente'}
            </div>

            {isMonster && monsterSub ? (
              <>
                <div className="grid grid-cols-5 gap-1.5 text-center font-mono tabular-nums">
                  {ATTRIBUTE_KEYS.map((k) => (
                    <div
                      key={k}
                      className="rounded-lg border border-[#3a2b1d] bg-[#100d0a] py-2"
                    >
                      <div className="text-[10px] font-bold text-[#9f917c]">{k}</div>
                      <div className="text-sm font-black text-white">
                        {monsterSub.attributes[k]}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs font-mono tabular-nums">
                  <div className="rounded-lg border border-[#3a2b1d] bg-[#100d0a] p-2.5">
                    <div className="text-[10px] text-[#9f917c]">PV Máx</div>
                    <div className="text-base font-black text-emerald-400">{monsterSub.maxHp}</div>
                  </div>
                  <div className="rounded-lg border border-[#3a2b1d] bg-[#100d0a] p-2.5">
                    <div className="text-[10px] text-[#9f917c]">PM Máx</div>
                    <div className="text-base font-black text-sky-400">{monsterSub.maxPm}</div>
                  </div>
                  <div className="rounded-lg border border-[#3a2b1d] bg-[#100d0a] p-2.5">
                    <div className="text-[10px] text-[#9f917c]">RD Física</div>
                    <div className="text-base font-black text-amber-300">{monsterSub.physicalRd}</div>
                  </div>
                  <div className="rounded-lg border border-[#3a2b1d] bg-[#100d0a] p-2.5">
                    <div className="text-[10px] text-[#9f917c]">RD Mágica</div>
                    <div className="text-base font-black text-purple-300">{monsterSub.magicRd}</div>
                  </div>
                  <div className="rounded-lg border border-[#3a2b1d] bg-[#100d0a] p-2.5">
                    <div className="text-[10px] text-[#9f917c]">Esquiva</div>
                    <div className="text-base font-black text-cyan-300">+{monsterSub.baseFlee}</div>
                  </div>
                  <div className="rounded-lg border border-[#3a2b1d] bg-[#100d0a] p-2.5">
                    <div className="text-[10px] text-[#9f917c]">Desloc</div>
                    <div className="text-base font-black text-[#f4efe6]">{monsterSub.speed}</div>
                  </div>
                </div>
              </>
            ) : (
              derived && (
                <>
                  {/* 5 Primary Attributes */}
                  <div className="grid grid-cols-5 gap-1.5 text-center font-mono tabular-nums">
                    {ATTRIBUTE_KEYS.map((k) => (
                      <div
                        key={k}
                        className="rounded-lg border border-[#3a2b1d] bg-[#100d0a] py-2"
                      >
                        <div className="text-[10px] font-bold text-[#9f917c]">{k}</div>
                        <div className="text-sm font-black text-white">
                          {derived.attributes[k]}
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Derived Combat Stats */}
                  <div className="grid grid-cols-2 gap-2 text-xs font-mono tabular-nums">
                    <div className="rounded-lg border border-[#3a2b1d] bg-[#100d0a] p-2.5">
                      <div className="text-[10px] text-[#9f917c]">PV {selected.startingHp ? 'Atual/Máx' : 'Máx'}</div>
                      <div className="text-base font-black text-emerald-400">
                        {selected.startingHp !== undefined
                          ? `${Math.min(selected.startingHp, derived.maxHp)}/${derived.maxHp}`
                          : derived.maxHp}
                      </div>
                    </div>
                    <div className="rounded-lg border border-[#3a2b1d] bg-[#100d0a] p-2.5">
                      <div className="text-[10px] text-[#9f917c]">PM Máx</div>
                      <div className="text-base font-black text-sky-400">{derived.maxPm}</div>
                    </div>
                    <div className="rounded-lg border border-[#3a2b1d] bg-[#100d0a] p-2.5">
                      <div className="text-[10px] text-[#9f917c]">RD Física</div>
                      <div className="text-base font-black text-amber-300">
                        {derived.physicalRd}
                      </div>
                    </div>
                    <div className="rounded-lg border border-[#3a2b1d] bg-[#100d0a] p-2.5">
                      <div className="text-[10px] text-[#9f917c]">RD Mágica</div>
                      <div className="text-base font-black text-purple-300">
                        {derived.magicRd}
                      </div>
                    </div>
                    <div className="rounded-lg border border-[#3a2b1d] bg-[#100d0a] p-2.5">
                      <div className="text-[10px] text-[#9f917c]">Esquiva (FLEE)</div>
                      <div className="text-base font-black text-cyan-300">
                        {derived.baseFlee >= 0 ? `+${derived.baseFlee}` : derived.baseFlee}
                      </div>
                    </div>
                    <div className="rounded-lg border border-[#3a2b1d] bg-[#100d0a] p-2.5">
                      <div className="text-[10px] text-[#9f917c]">Desloc / 1 PA</div>
                      <div className="text-base font-black text-[#f4efe6]">
                        {derived.speed} caselas
                      </div>
                    </div>
                    <div className="rounded-lg border border-[#3a2b1d] bg-[#100d0a] p-2.5">
                      <div className="text-[10px] text-[#9f917c]">DC Ataque</div>
                      <div className="text-base font-black text-rose-300">
                        {13 + derived.attackDcBonus}
                      </div>
                    </div>
                    <div className="rounded-lg border border-[#3a2b1d] bg-[#100d0a] p-2.5">
                      <div className="text-[10px] text-[#9f917c]">Iniciativa</div>
                      <div className="text-base font-black text-yellow-300">
                        1d6+{derived.initMod}
                      </div>
                    </div>
                    <div className="rounded-lg border border-[#3a2b1d] bg-[#100d0a] p-2.5">
                      <div className="text-[10px] text-[#9f917c]">PA Máx (FOR)</div>
                      <div className="text-base font-black text-amber-300">
                        {derived.maxPa} PA
                      </div>
                    </div>
                    <div className="rounded-lg border border-[#3a2b1d] bg-[#100d0a] p-2.5">
                      <div className="text-[10px] text-[#9f917c]">Regen PA (AGI)</div>
                      <div className="text-base font-black text-amber-200">
                        +{derived.paRegen}/turno
                      </div>
                    </div>
                  </div>

                  <div className="rounded-lg border border-[#3a2b1d] bg-[#100d0a] p-3 text-xs space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="text-[#9f917c]">Dano Base Est.</span>
                      <span className="font-mono font-bold text-amber-300 tabular-nums">
                        ~{estDamage} ({selected.element})
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-[#9f917c]">Empunhadura</span>
                      <span className="font-semibold text-[#e7ded0]">
                        {derived.isTwoHanded
                          ? '2 Mãos (-1 ESQ)'
                          : derived.hasDualWield
                            ? 'Duas Armas'
                            : derived.hasShield
                              ? 'Arma + Escudo'
                              : 'Mão Livre'}
                      </span>
                    </div>
                  </div>

                  <EquipmentSetSynergyList loadout={selected.loadout} compact />

                  {activePassives.length > 0 && (
                    <div className="rounded-lg border border-emerald-600/35 bg-emerald-950/20 p-3 space-y-1 text-[11px]">
                      <div className="font-bold text-emerald-300">Passivas Aprendidas</div>
                      {activePassives.map((p) => (
                        <div key={p.id} className="text-[#d6cbb8]">
                          <strong className="text-emerald-200">
                            {p.name} Nv{p.level}:
                          </strong>{' '}
                          {p.effectText}
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="rounded-lg border border-[#3a2b1d] bg-[#18130f] p-3 space-y-1 text-[11px]">
                    <div className="font-bold text-[#f4efe6] flex items-center gap-1.5">
                      <Swords className="w-3.5 h-3.5 text-amber-400" />
                      Habilidades Ativas ({unitSkills.filter((s) => s.category === 'class_skill').length})
                    </div>
                    {unitSkills
                      .filter((s) => s.category === 'class_skill')
                      .map((sk) => (
                        <div key={sk.id} className="text-[#b7ab98]">
                          <span className="text-[#f4efe6] font-semibold">
                            {sk.name} {sk.skillLevel ? `Nv${sk.skillLevel}` : ''}
                          </span>{' '}
                          <span className="font-mono text-[10px]">
                            ({sk.paCost} PA{sk.pmCost > 0 ? ` · ${sk.pmCost} PM` : ''})
                          </span>
                        </div>
                      ))}
                    {unitSkills.filter((s) => s.category === 'class_skill').length === 0 && (
                      <div className="text-[#8b7d69]">
                        Distribua pontos na aba Habilidades acima!
                      </div>
                    )}
                  </div>
                </>
              )
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#36281b] bg-[#191410]/95 px-5 py-3">
          <button
            onClick={onBack}
            className="flex items-center gap-2 rounded-lg border border-[#4a3723] bg-[#211a14] px-4 py-2 text-xs font-semibold text-[#e7ded0] hover:bg-[#2d231a] transition cursor-pointer whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            Voltar ao Menu
          </button>

          <div className="flex flex-wrap items-center gap-3 ml-auto">
            {!isRunMode && !towerSetupMode && spawnMode && onChangeSpawnMode && (
              <div className="flex items-center gap-2 rounded-lg border border-[#3a2b1d] bg-[#100d0b] px-2.5 py-1">
                <span className="text-[11px] font-semibold text-[#b7ab98]">Posições:</span>
                <div className="flex rounded bg-[#1a1511] p-0.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => onChangeSpawnMode('standard')}
                    className={`rounded px-2 py-0.5 font-semibold transition cursor-pointer whitespace-nowrap ${
                      spawnMode === 'standard'
                        ? 'bg-amber-600 text-[#140e09]'
                        : 'text-[#b7ab98] hover:text-white'
                    }`}
                  >
                    Padrão
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeSpawnMode('scattered')}
                    className={`rounded px-2 py-0.5 font-semibold transition cursor-pointer whitespace-nowrap ${
                      spawnMode === 'scattered'
                        ? 'bg-amber-600 text-[#140e09]'
                        : 'text-[#b7ab98] hover:text-white'
                    }`}
                  >
                    Aleatórias
                  </button>
                </div>
              </div>
            )}

            <button
              onClick={onConfirmStart}
              className={`flex items-center gap-2 rounded-lg px-6 py-2.5 text-sm font-bold shadow-lg transition cursor-pointer whitespace-nowrap shrink-0 ${
                towerSetupMode
                  ? 'bg-indigo-500 text-[#0e0c18] hover:bg-indigo-400'
                  : 'bg-amber-600 text-[#140e09] hover:bg-amber-500'
              }`}
            >
              {towerSetupMode ? <Layers className="w-4 h-4" /> : <Dices className="w-4 h-4" />}
              {towerSetupMode
                ? `Iniciar Andar 1 da Torre (${blueDrafts.length} Herói${blueDrafts.length !== 1 ? 's' : ''})`
                : isRunMode && runState
                  ? 'Iniciar Combate do Ato 1'
                  : isAutoCombat
                    ? 'Iniciar Exibição na Arena'
                    : 'Entrar na Arena e Combater'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
