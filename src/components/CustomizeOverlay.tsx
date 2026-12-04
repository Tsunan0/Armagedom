import React, { useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Bot,
  CheckCircle2,
  Dices,
  Lock,
  Shuffle,
  Skull,
  Swords,
  UserCheck,
  Wand2,
} from 'lucide-react';
import { APTITUDE_COMBAT_PROFILES, computeDerivedUnitStats } from '../game/classes';
import { ELEMENT_META, ELEMENT_ORDER } from '../game/elements';
import {
  AMULET_ORDER,
  AMULETS,
  ARMOR_ORDER,
  ARMORS,
  generateCoherentLoadout,
  getActiveProficiencyCategoriesForLoadout,
  getCoherentArmorIds,
  getCoherentMainHandPoolForAptitude,
  getCoherentOffHandPoolForAptitude,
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
  APTITUDE_DEFINITIONS,
  APTITUDE_ORDER,
  getActiveLevel4Passives,
  getProficiencyProgress,
  getXpForNextLevel,
  PROFICIENCY_CATEGORIES,
  PROFICIENCY_XP_THRESHOLDS,
} from '../game/proficiencies';
import { ATTRIBUTE_KEYS, RACE_DEFINITIONS, RACE_ORDER } from '../game/races';
import {
  AmuletId,
  AptitudeId,
  ArmorId,
  AttributeKey,
  MainHandId,
  MonsterFamilyId,
  MonsterSubclassId,
  OffHandId,
  ProficiencyBranch,
  ProficiencyCategoryId,
  RaceId,
  RingId,
  RunState,
  UnitCustomizationDraft,
} from '../game/types';
import { AptitudeIcon, ArchetypeIcon } from './SetupOverlay';

interface CustomizeOverlayProps {
  drafts: UnitCustomizationDraft[];
  isAutoCombat: boolean;
  runState?: RunState | null;
  onUpdateDraft: (
    draftId: string,
    updater: (d: UnitCustomizationDraft) => UnitCustomizationDraft,
  ) => void;
  onRandomizeAllCoherent: () => void;
  onResetRecommendedAll: () => void;
  onUseTomeInRun?: (draftId: string, category: ProficiencyCategoryId) => void;
  onChooseBranchInRun?: (
    draftId: string,
    category: ProficiencyCategoryId,
    branch: ProficiencyBranch,
  ) => void;
  onBack: () => void;
  onConfirmStart: () => void;
}

export const CustomizeOverlay: React.FC<CustomizeOverlayProps> = ({
  drafts,
  isAutoCombat,
  runState,
  onUpdateDraft,
  onRandomizeAllCoherent,
  onResetRecommendedAll,
  onUseTomeInRun,
  onChooseBranchInRun,
  onBack,
  onConfirmStart,
}) => {
  const isRunMode = Boolean(runState?.active);
  const [selectedId, setSelectedId] = useState<string>(drafts[0]?.draftId ?? '');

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

  const aptitudeDef = APTITUDE_DEFINITIONS[selected.aptitude];
  const aptitudeProfile = APTITUDE_COMBAT_PROFILES[selected.aptitude];
  const raceDef = !isMonster ? RACE_DEFINITIONS[selected.race] : null;

  const derived = !isMonster
    ? computeDerivedUnitStats(
        selected.aptitude,
        selected.race,
        selected.loadout,
        selected.humanBonusAttrs,
      )
    : null;

  const mainHandItem = MAIN_HAND_WEAPONS[selected.loadout.mainHand];
  const isTwoHanded = mainHandItem.hands === 2;
  const activeProfCategories = !isMonster
    ? getActiveProficiencyCategoriesForLoadout(selected.loadout)
    : [];

  const availableMainHands: MainHandId[] =
    isRunMode && runState ? Array.from(new Set(runState.unlockedMainHands)) : MAIN_HAND_ORDER;
  const availableOffHands: OffHandId[] =
    isRunMode && runState
      ? Array.from(new Set<OffHandId>(['none', ...runState.unlockedOffHands]))
      : OFF_HAND_ORDER;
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

  const recMainSet = new Set(
    getCoherentMainHandPoolForAptitude(selected.aptitude, selected.race),
  );
  const recOffSet = new Set(
    getCoherentOffHandPoolForAptitude(selected.aptitude, selected.loadout.mainHand),
  );
  const recArmorSet = new Set(getCoherentArmorIds(selected.aptitude, selected.race));

  const unitSkills = getUnitSkills(
    selected.unitClass,
    selected.monsterSubclass,
    selected,
  );
  const activeLv4Passives = !isMonster
    ? getActiveLevel4Passives(activeProfCategories, selected.proficiencies)
    : [];

  const estDamage =
    !isMonster && derived
      ? mainHandItem.isMagic
        ? Math.floor(derived.attributes.INT * 4) + derived.magicGearDamage + 6
        : derived.isRangedWeapon
          ? Math.floor(derived.attributes.DEX * 3) + derived.weaponDamage
          : Math.floor(derived.attributes.FOR * 3) + derived.weaponDamage
      : 0;

  const handleAptitudeChange = (aptitude: AptitudeId) => {
    onUpdateDraft(selected.draftId, (d) => ({
      ...d,
      aptitude,
    }));
  };

  const handleRaceChange = (race: RaceId) => {
    onUpdateDraft(selected.draftId, (d) => ({
      ...d,
      race,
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
      const nextLoadout = sanitizeLoadoutForCombatant({
        ...d.loadout,
        mainHand,
      });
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
      const loadout = generateCoherentLoadout(
        d.aptitude,
        d.race,
        false,
        isRunMode && runState ? runState.unlockedMainHands : undefined,
        isRunMode && runState ? runState.unlockedOffHands : undefined,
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

  const handleFreeSetProfLevel = (
    cat: ProficiencyCategoryId,
    level: 1 | 2 | 3 | 4 | 5,
  ) => {
    if (isRunMode) return;
    onUpdateDraft(selected.draftId, (d) => {
      const cur = getProficiencyProgress(d.proficiencies, cat);
      return {
        ...d,
        proficiencies: {
          ...d.proficiencies,
          [cat]: {
            level,
            xp: PROFICIENCY_XP_THRESHOLDS[level],
            branch: level >= 3 ? cur.branch ?? 'A' : undefined,
          },
        },
      };
    });
  };

  const handleFreeSetProfBranch = (
    cat: ProficiencyCategoryId,
    branch: ProficiencyBranch,
  ) => {
    if (isRunMode) return;
    onUpdateDraft(selected.draftId, (d) => {
      const cur = getProficiencyProgress(d.proficiencies, cat);
      return {
        ...d,
        proficiencies: {
          ...d.proficiencies,
          [cat]: {
            ...cur,
            level: cur.level < 3 ? 3 : cur.level,
            xp: Math.max(cur.xp, PROFICIENCY_XP_THRESHOLDS[3]),
            branch,
          },
        },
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
  const selectedColorHex = getArchetypeColorHex(selected.unitClass, selected.aptitude);

  return (
    <div className="pointer-events-auto fixed inset-0 z-20 flex items-center justify-center bg-[#090706]/82 p-3 sm:p-5">
      <div className="flex h-[92vh] max-h-[840px] w-full max-w-6xl flex-col rounded-xl border border-[#4a3723] bg-[#120f0d]/96 shadow-2xl overflow-hidden">
        {/* Top Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#36281b] bg-[#191410]/95 px-5 py-3">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-amber-600/45 bg-amber-600/15 text-amber-300">
              {isAutoCombat ? <Bot className="w-5 h-5" /> : <UserCheck className="w-5 h-5" />}
            </div>
            <div>
              <h2 className="font-display text-base sm:text-lg font-bold tracking-wide text-[#f7f1e3]">
                {isRunMode && runState
                  ? `Preparação da Companhia — Ato 1 (${runState.act1Stats.arenasCompleted}/24)`
                  : 'Forja de Heróis, Proficiências & Equipamentos'}
              </h2>
              <p className="text-xs text-[#b7ab98]">
                {isRunMode
                  ? 'Personalize seus combatentes com armas liberadas, Tomos e especializações da Run'
                  : isAutoCombat
                    ? 'Modo Automático (IA vs. IA) · Ajuste as fichas dos dois lados antes da exibição'
                    : 'Combatentes livres por Raça, Aptidão, Armas 1M/2M e Árvores de Nível 1 a 5'}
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
                className="flex items-center gap-1.5 rounded-lg border border-amber-600/50 bg-[#241b13] px-3 py-1.5 text-xs font-semibold text-amber-300 hover:bg-[#312418] transition cursor-pointer whitespace-nowrap shrink-0"
              >
                <Shuffle className="w-3.5 h-3.5" />
                Aleatorizar Coerente
              </button>
            </div>
          )}
        </div>

        {/* Main 3-Column Body */}
        <div className="grid flex-1 grid-cols-1 lg:grid-cols-12 overflow-hidden">
          {/* Left Column: Roster Selector */}
          <div className="lg:col-span-3 border-b lg:border-b-0 lg:border-r border-[#36281b] bg-[#16120f] overflow-y-auto tactical-scroll p-3 space-y-4">
            {[
              { title: 'Companhia Azul', list: blueDrafts, accent: 'text-sky-300' },
              {
                title: isRunMode ? 'Guardiões da Sala' : 'Hoste Vermelha',
                list: redDrafts,
                accent: 'text-rose-300',
              },
            ].map((group) => (
              <div key={group.title} className="space-y-1.5">
                <div className={`text-[11px] font-bold uppercase tracking-wider px-1 ${group.accent}`}>
                  {group.title} ({group.list.length})
                </div>
                {group.list.map((unit) => {
                  const isSel = unit.draftId === selected.draftId;
                  const unitIsMonster = unit.isMonster || isMonsterArchetype(unit.unitClass);
                  const colorHex = getArchetypeColorHex(unit.unitClass, unit.aptitude);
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
                  ).filter((s) => s.id !== 'dodge');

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
                              aptitude={unit.aptitude}
                              className="w-3.5 h-3.5"
                            />
                          </span>
                          {unit.label}
                        </span>
                        <span className="text-[10px] font-semibold text-[#b7ab98] shrink-0">
                          {unitIsMonster
                            ? 'Bestiário'
                            : `${APTITUDE_DEFINITIONS[unit.aptitude].name} · ${RACE_DEFINITIONS[unit.race].name}`}
                        </span>
                      </div>
                      <div className="mt-1 text-[10px] text-[#9f917c] truncate">
                        {unitIsMonster && subDef
                          ? `${subDef.roleBadge} · ${subDef.element}`
                          : `${MAIN_HAND_WEAPONS[unit.loadout.mainHand].name}${
                              unit.startingHp !== undefined ? ` · PV ${unit.startingHp}` : ''
                            }`}
                      </div>
                      {rosterSkills.length > 0 && (
                        <div className="mt-1 text-[10px] text-amber-300/85 truncate">
                          Ações: {rosterSkills.map((sk) => sk.name).join(' · ')}
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>

          {/* Middle Column: Combatant Customization OR Monster Subclass */}
          <div className="lg:col-span-6 overflow-y-auto tactical-scroll p-4 space-y-5">
            {/* Banner */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#3a2b1d] bg-[#191410] px-4 py-3">
              <div className="flex items-center gap-3">
                <div
                  className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#4a3723]"
                  style={{ backgroundColor: `${selectedColorHex}25`, color: selectedColorHex }}
                >
                  <ArchetypeIcon
                    classId={selected.unitClass}
                    aptitude={selected.aptitude}
                    className="w-5 h-5"
                  />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-display text-base font-bold text-[#f7f1e3]">
                      {selected.label}
                    </h3>
                    <span className="text-[11px] font-semibold text-amber-300">
                      {isMonster && monsterSub ? monsterSub.roleBadge : aptitudeDef.roleBadge}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#9f917c]">
                    {isMonster && monsterFamily
                      ? monsterFamily.subtitle
                      : aptitudeDef.description}
                  </p>
                </div>
              </div>

              {!isMonster && (
                <button
                  onClick={handleApplyRecommendedForUnit}
                  className="flex items-center gap-1.5 rounded-md border border-amber-600/45 bg-[#241b13] px-2.5 py-1.5 text-[11px] font-semibold text-amber-300 hover:bg-[#312418] cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Wand2 className="w-3.5 h-3.5" />
                  Kit Sugerido
                </button>
              )}
            </div>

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
            ) : (
              raceDef && (
                <>
                  {/* 1. Aptitude Selector */}
                  <div className="space-y-2">
                    <div className="text-xs font-bold uppercase tracking-wider text-amber-300">
                      1. Aptidão Inata (Perfil de Atributos &amp; Bônus de XP)
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                      {APTITUDE_ORDER.map((aid) => {
                        const a = APTITUDE_DEFINITIONS[aid];
                        const active = selected.aptitude === aid;
                        return (
                          <button
                            key={aid}
                            onClick={() => handleAptitudeChange(aid)}
                            className={`rounded-lg border px-2.5 py-2 text-left transition cursor-pointer ${
                              active
                                ? 'border-amber-400 bg-amber-600/18 text-white'
                                : 'border-[#3a2b1d] bg-[#18130f] text-[#d6cbb8] hover:border-[#5e4730]'
                            }`}
                          >
                            <div className="flex items-center gap-1.5 text-xs font-bold">
                              <span style={{ color: a.colorHex }}>
                                <AptitudeIcon aptitude={aid} className="w-3.5 h-3.5" />
                              </span>
                              {a.name}
                            </div>
                            <div className="text-[10px] text-[#9f917c] mt-0.5 leading-tight">
                              +{Math.round((a.xpMultiplier - 1) * 100)}% XP · {a.subtitle}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* 2. Race Selector */}
                  <div className="space-y-2">
                    <div className="text-xs font-bold uppercase tracking-wider text-amber-300">
                      2. Raça &amp; Passiva Ancestral
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                      {RACE_ORDER.map((rid) => {
                        const r = RACE_DEFINITIONS[rid];
                        const active = selected.race === rid;
                        return (
                          <button
                            key={rid}
                            onClick={() => handleRaceChange(rid)}
                            className={`rounded-lg border px-2.5 py-2 text-left transition cursor-pointer ${
                              active
                                ? 'border-amber-400 bg-amber-600/18 text-white'
                                : 'border-[#3a2b1d] bg-[#18130f] text-[#d6cbb8] hover:border-[#5e4730]'
                            }`}
                          >
                            <div className="text-xs font-bold">{r.name}</div>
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

                  {/* 4. Equipment (Any weapon unlocked without class locks!) */}
                  <div className="space-y-3">
                    <div className="text-xs font-bold uppercase tracking-wider text-amber-300">
                      4. Equipamentos (1M, 2M &amp; Duas Armas)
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
                                  ? runState.imbuedArmors?.[nextArmor]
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
                            return (
                              <option key={aid} value={aid}>
                                {a.name} ({a.category}){rec}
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
                      </div>

                      {/* Main Hand */}
                      <div className="rounded-lg border border-[#3a2b1d] bg-[#18130f] p-3 space-y-1.5">
                        <label className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
                          Mão Principal ({mainHandItem.hands}M)
                        </label>
                        <select
                          value={selected.loadout.mainHand}
                          onChange={(e) => handleMainHandChange(e.target.value as MainHandId)}
                          className="w-full rounded border border-[#4a3723] bg-[#0e0b09] px-2.5 py-1.5 text-xs font-semibold text-white"
                        >
                          {availableMainHands.map((wid) => {
                            const w = MAIN_HAND_WEAPONS[wid];
                            const rec = recMainSet.has(wid) ? ' ★' : '';
                            return (
                              <option key={wid} value={wid}>
                                {w.name} ({w.hands}M · {PROFICIENCY_CATEGORIES[w.proficiencyCategory].shortName}){rec}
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
                      </div>

                      {/* Off Hand */}
                      <div className="rounded-lg border border-[#3a2b1d] bg-[#18130f] p-3 space-y-1.5">
                        <label className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
                          Mão Secundária
                        </label>
                        <select
                          value={selected.loadout.offHand}
                          disabled={isTwoHanded}
                          onChange={(e) =>
                            onUpdateDraft(selected.draftId, (d) => ({
                              ...d,
                              loadout: { ...d.loadout, offHand: e.target.value as OffHandId },
                            }))
                          }
                          className="w-full rounded border border-[#4a3723] bg-[#0e0b09] px-2.5 py-1.5 text-xs font-semibold text-white disabled:opacity-45"
                        >
                          {availableOffHands.map((oid) => {
                            const o = OFF_HAND_ITEMS[oid];
                            const rec = recOffSet.has(oid) && oid !== 'none' ? ' ★' : '';
                            return (
                              <option key={oid} value={oid}>
                                {o.name}{rec}
                              </option>
                            );
                          })}
                        </select>
                        <p className="text-[11px] text-[#b7ab98]">
                          {isTwoHanded
                            ? 'Bloqueado pela empunhadura de 2 Mãos (-1 Esquiva)'
                            : OFF_HAND_ITEMS[selected.loadout.offHand].effectText}
                        </p>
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
                              r.recommendedAptitudes.includes(selected.aptitude) && rid !== 'none'
                                ? ' ★'
                                : '';
                            return (
                              <option key={rid} value={rid}>
                                {r.name}{rec}
                              </option>
                            );
                          })}
                        </select>
                        <p className="text-[11px] text-[#b7ab98]">
                          {isRunMode && availableRings.length <= 1
                            ? 'Sem anéis disponíveis na Run'
                            : RINGS[selected.loadout.ring].effectText}
                        </p>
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
                              am.recommendedAptitudes.includes(selected.aptitude) && aid !== 'none'
                                ? ' ★'
                                : '';
                            return (
                              <option key={aid} value={aid}>
                                {am.name}{rec}
                              </option>
                            );
                          })}
                        </select>
                        <p className="text-[11px] text-[#b7ab98]">
                          {isRunMode && availableAmulets.length <= 1
                            ? 'Sem amuletos/colares disponíveis na Run'
                            : AMULETS[selected.loadout.amulet].effectText}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* 5. Active Proficiency Trees (Levels 1-5 & Branch A/B) */}
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold uppercase tracking-wider text-amber-300">
                        5. Proficiências Ativas pelas Armas Equipadas
                      </span>
                      <span className="text-[11px] text-[#9f917c]">
                        {isRunMode
                          ? 'Evolução da Run (XP & Tomos)'
                          : 'Modo Livre: ajuste Nível 1–5 e Ramo A/B'}
                      </span>
                    </div>

                    <div className="space-y-3">
                      {activeProfCategories.map((cat) => {
                        const catDef = PROFICIENCY_CATEGORIES[cat];
                        const prog = getProficiencyProgress(selected.proficiencies, cat);
                        const nextThresh = getXpForNextLevel(prog.level);
                        const tomesForCat = isRunMode && runState ? runState.tomes[cat] ?? 0 : 0;
                        const activeBranch = prog.branch === 'B' ? catDef.branchB : catDef.branchA;

                        return (
                          <div
                            key={cat}
                            className="rounded-xl border border-[#4a3723] bg-[#191410] p-3.5 space-y-2.5 text-xs"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div>
                                <div className="font-display text-sm font-bold text-[#f7f1e3]">
                                  {catDef.name}
                                </div>
                                <div className="text-[11px] text-[#9f917c]">
                                  {catDef.keyStats} · {catDef.tacticalFocus}
                                </div>
                              </div>

                              {isRunMode ? (
                                <div className="flex items-center gap-2">
                                  <span className="font-mono text-xs font-bold text-amber-300 tabular-nums">
                                    Nv {prog.level}/5 · {prog.xp}
                                    {nextThresh ? `/${nextThresh} XP` : ' XP (Máx)'}
                                  </span>
                                  {tomesForCat > 0 && prog.level < 5 && onUseTomeInRun && (
                                    <button
                                      onClick={() => onUseTomeInRun(selected.draftId, cat)}
                                      className="flex items-center gap-1 rounded border border-sky-500/50 bg-sky-950/40 px-2 py-1 text-[11px] font-bold text-sky-300 hover:bg-sky-900/50 transition cursor-pointer whitespace-nowrap"
                                    >
                                      <BookOpen className="w-3 h-3" />
                                      Usar Tomo ({tomesForCat})
                                    </button>
                                  )}
                                </div>
                              ) : (
                                <div className="flex items-center gap-1">
                                  {([1, 2, 3, 4, 5] as const).map((lvl) => (
                                    <button
                                      key={lvl}
                                      onClick={() => handleFreeSetProfLevel(cat, lvl)}
                                      className={`rounded border px-2 py-0.5 text-[11px] font-mono font-bold transition cursor-pointer ${
                                        prog.level === lvl
                                          ? 'border-amber-400 bg-amber-600 text-[#140e09]'
                                          : 'border-[#4a3723] bg-[#120e0b] text-[#b7ab98] hover:text-white'
                                      }`}
                                    >
                                      Nv{lvl}
                                    </button>
                                  ))}
                                </div>
                              )}
                            </div>

                            {/* Branch A vs Branch B */}
                            {prog.level >= 3 ? (
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                {([catDef.branchA, catDef.branchB] as const).map((br) => {
                                  const isPicked = prog.branch === br.id;
                                  const canPickInRun = isRunMode && !prog.branch && onChooseBranchInRun;
                                  const lockedInRun = isRunMode && Boolean(prog.branch);

                                  return (
                                    <button
                                      key={br.id}
                                      disabled={lockedInRun && !isPicked}
                                      onClick={() => {
                                        if (canPickInRun) {
                                          onChooseBranchInRun(selected.draftId, cat, br.id);
                                        } else if (!isRunMode) {
                                          handleFreeSetProfBranch(cat, br.id);
                                        }
                                      }}
                                      className={`rounded-lg border p-2.5 text-left transition space-y-1 ${
                                        isPicked
                                          ? 'border-amber-400 bg-amber-950/30 text-white'
                                          : 'border-[#36281b] bg-[#120e0b] text-[#b7ab98] hover:border-[#5e4730]'
                                      } ${lockedInRun ? 'cursor-default opacity-60' : 'cursor-pointer'}`}
                                    >
                                      <div className="flex items-center justify-between gap-1 text-[11px] font-bold">
                                        <span className={isPicked ? 'text-amber-300' : 'text-[#e7ded0]'}>
                                          Ramo {br.id}: {br.name}
                                        </span>
                                        {lockedInRun && isPicked && (
                                          <Lock className="w-3 h-3 text-amber-400 shrink-0" />
                                        )}
                                      </div>
                                      <div className="text-[10px] text-[#9f917c]">
                                        Nv 3: {br.level3Skill.name} · Nv 5: {br.level5Skill.name}
                                      </div>
                                      <div className="text-[10px] text-emerald-300/90">
                                        Nv 4 Passiva: {br.level4PassiveName}
                                      </div>
                                    </button>
                                  );
                                })}
                              </div>
                            ) : (
                              <div className="text-[11px] text-[#9f917c]">
                                Bifurcação permanente no Nível 3: Ramo A ({catDef.branchA.name}) ou Ramo B ({catDef.branchB.name}).
                              </div>
                            )}

                            {prog.level >= 4 && prog.branch && (
                              <div className="rounded border border-emerald-600/35 bg-emerald-950/20 px-2.5 py-1.5 text-[11px] text-emerald-200">
                                <strong>{activeBranch.level4PassiveName}:</strong> {activeBranch.level4PassiveDesc}
                              </div>
                            )}
                          </div>
                        );
                      })}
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

                  {activeLv4Passives.length > 0 && (
                    <div className="rounded-lg border border-emerald-600/35 bg-emerald-950/20 p-3 space-y-1 text-[11px]">
                      <div className="font-bold text-emerald-300">Passivas de Nível 4</div>
                      {activeLv4Passives.map((p) => (
                        <div key={p.id} className="text-[#d6cbb8]">
                          <strong className="text-emerald-200">{p.name}:</strong> {p.desc}
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="rounded-lg border border-[#3a2b1d] bg-[#18130f] p-3 space-y-1 text-[11px]">
                    <div className="font-bold text-[#f4efe6] flex items-center gap-1.5">
                      <Swords className="w-3.5 h-3.5 text-amber-400" />
                      Habilidades Liberadas ({unitSkills.length})
                    </div>
                    {unitSkills
                      .filter((s) => s.id !== 'dodge')
                      .map((sk) => (
                        <div key={sk.id} className="text-[#b7ab98]">
                          <span className="text-[#f4efe6] font-semibold">{sk.name}</span>{' '}
                          <span className="font-mono text-[10px]">
                            ({sk.paCost} PA{sk.pmCost > 0 ? ` · ${sk.pmCost} PM` : ''})
                          </span>
                        </div>
                      ))}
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

          <button
            onClick={onConfirmStart}
            className="flex items-center gap-2 rounded-lg bg-amber-600 px-6 py-2.5 text-sm font-bold text-[#140e09] shadow-lg hover:bg-amber-500 transition cursor-pointer whitespace-nowrap shrink-0"
          >
            <Dices className="w-4 h-4" />
            {isRunMode && runState
              ? `Iniciar Combate do Ato 1`
              : isAutoCombat
                ? 'Iniciar Exibição na Arena'
                : 'Entrar na Arena e Combater'}
          </button>
        </div>
      </div>
    </div>
  );
};
