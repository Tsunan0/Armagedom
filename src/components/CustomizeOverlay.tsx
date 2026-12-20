import React, { useState } from 'react';
import {
  ArrowLeft,
  Bot,
  Brain,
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
import { BOSS_RD_MULTIPLIER } from '../game/combatEngine';
import { computeDoctrineDiff, resolveDoctrineForDraft } from '../game/doctrine';
import { ELEMENT_META, ELEMENT_ORDER } from '../game/elements';
import {
  getArchetypeFleeTrait,
  getEnemyArchetypeIdForSpecies,
  getEnemyArchetypeMeta,
} from '../game/enemyArchetypes';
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
  HELMETS,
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
  getHeroBodySpriteKey,
  getHeroHeadSpriteKey,
  getHeroHeadStylesForGender,
  pickDeterministicHeroHeadId,
  pickRandomHeroHeadId,
} from '../game/spriteCatalog';
import { useSpriteStore } from '../game/spriteStore';
import {
  AmuletId,
  ArmorId,
  AttributeKey,
  HelmetId,
  HeroGender,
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
import { DoctrineEditorModal } from './DoctrineEditorModal';
import { AptitudeIcon } from './SetupOverlay';
import { SkillTreePanel } from './SkillTreePanel';
import {
  CroppedSpriteCanvas,
  EquipmentSlotTile,
  HeroPaperdoll,
  SkillIconTile,
  UnitAvatarFrame,
} from './SpriteVisuals';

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
  const { hasSprite, resolve: resolveSprite, spriteSmoothing } = useSpriteStore();
  const [selectedId, setSelectedId] = useState<string>(drafts[0]?.draftId ?? '');
  const [middleTab, setMiddleTab] = useState<'gear' | 'skills'>('gear');
  const [editingDoctrineDraftId, setEditingDoctrineDraftId] = useState<string | null>(null);

  const selected = drafts.find((d) => d.draftId === selectedId) ?? drafts[0];
  if (!selected) return null;
  const editingDoctrineHero = editingDoctrineDraftId
    ? drafts.find((d) => d.draftId === editingDoctrineDraftId) ?? null
    : null;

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
        selected.level ?? 1,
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
        headSpriteId: pickRandomHeroHeadId(d.gender ?? 'male'),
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
    <div className="pointer-events-auto fixed inset-0 z-20 flex items-center justify-center bg-[#070d19]/84 backdrop-blur-[2px] p-3 sm:p-5">
      <div className="ro-window flex h-[92vh] max-h-[850px] w-full max-w-6xl flex-col rounded-xl overflow-hidden">
        {/* Top Header */}
        <div className="ro-header flex flex-wrap items-center justify-between gap-3 px-5 py-3">
          <div className="flex items-center gap-3">
            <div
              className={`flex h-9 w-9 items-center justify-center rounded-lg border ${
                towerSetupMode
                  ? 'border-indigo-400/60 bg-indigo-500/20 text-indigo-200'
                  : 'border-[#f4cc6c]/60 bg-[#f4cc6c]/15 text-[#fde6a8]'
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
              <h2 className="font-display text-base sm:text-lg font-bold tracking-wide text-[#f8f0dc]">
                {towerSetupMode
                  ? 'Torre Infinita — Formação do Grupo Inicial (1 a 6 Heróis)'
                  : isRunMode && runState
                    ? `Preparação da Companhia — Ato 1 (${runState.act1Stats.arenasCompleted}/24)`
                    : 'Forja de Heróis, Árvore de Habilidades & Equipamentos'}
              </h2>
              <p className="text-xs text-[#b7cde9]">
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
                className="ro-btn-royal flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition cursor-pointer whitespace-nowrap shrink-0"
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
                className="flex items-center gap-1.5 rounded-lg border border-[#f4cc6c]/55 bg-[#2a3b5c] px-3 py-1.5 text-xs font-semibold text-[#fde6a8] hover:bg-[#354c75] transition cursor-pointer whitespace-nowrap shrink-0"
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
          <div className="lg:col-span-3 border-b lg:border-b-0 lg:border-r border-[#2b446e] bg-[#0e192d] overflow-y-auto tactical-scroll p-3 space-y-4">
            {towerSetupMode && onChangeTowerPartySize && (
              <div className="rounded-lg border border-indigo-400/50 bg-[#17213d] p-2.5 flex items-center justify-between gap-2">
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-indigo-200">
                    Tamanho do Grupo
                  </div>
                  <div className="text-[10px] text-[#9eb4d6]">
                    Até 6 combatentes na Torre
                  </div>
                </div>
                <div className="flex items-center gap-1 rounded-lg border border-indigo-400/40 bg-[#0d1529] p-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => onChangeTowerPartySize(-1)}
                    disabled={blueDrafts.length <= 1}
                    className="h-6 w-6 rounded bg-[#213359] text-xs font-bold text-white hover:bg-[#2c4373] disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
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
                    className="h-6 w-6 rounded bg-[#213359] text-xs font-bold text-white hover:bg-[#2c4373] disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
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
                  const subId =
                    unitIsMonster
                      ? (unit.monsterSubclass ??
                        getDefaultSubclassForFamily(unit.unitClass as MonsterFamilyId))
                      : undefined;
                  const subDef = subId ? MONSTER_SUBCLASSES[subId] : null;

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
                      className={`w-full rounded-lg border p-2 text-left transition cursor-pointer flex items-center gap-2.5 ${
                        isSel
                          ? unit.team === 'blue'
                            ? 'border-[#f4cc6c] bg-[#1a325c] text-white shadow-[0_0_12px_rgba(79,142,247,0.22)]'
                            : 'border-rose-400 bg-[#3a1929] text-white shadow-[0_0_12px_rgba(244,63,94,0.2)]'
                          : 'border-[#253b60] bg-[#13223b] text-[#d3e2f7] hover:border-[#4b72ad]'
                      }`}
                    >
                      <UnitAvatarFrame
                        isMonster={unitIsMonster}
                        profession={unitProf}
                        gender={unit.gender ?? 'male'}
                        headSpriteId={unit.headSpriteId}
                        monsterSubclass={subId}
                        team={unit.team}
                        size="sm"
                        active={isSel}
                        isBoss={Boolean(subDef?.isBoss)}
                        name={unit.label}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="text-xs font-bold truncate text-[#f2f6ff]">
                            {unit.label}
                          </span>
                          <span className="text-[10px] font-semibold text-[#9eb9de] shrink-0 font-mono tabular-nums">
                            {unitIsMonster
                              ? `Nv${subDef?.bestiaryLevel ?? 1}`
                              : `Nv${unit.level ?? 1}`}
                          </span>
                        </div>
                        <div className="mt-0.5 text-[10px] text-[#90abd1] truncate">
                          {unitIsMonster && subDef
                            ? `${subDef.roleBadge} · ${subDef.element}`
                            : `${PROFESSION_DEFINITIONS[unitProf].name} · ${MAIN_HAND_WEAPONS[unit.loadout.mainHand].name}${
                                (unit.skillPoints ?? 0) > 0 ? ` · ${unit.skillPoints}pt` : ''
                              }`}
                        </div>
                        {rosterSkills.length > 0 && (
                          <div className="mt-0.5 text-[10px] text-[#f4cc6c] truncate">
                            {rosterSkills.map((sk) => sk.name).join(' · ')}
                          </div>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            ))}
          </div>

          {/* Middle Column: Combatant Customization OR Monster Subclass */}
          <div className="lg:col-span-6 overflow-y-auto tactical-scroll p-4 space-y-4 bg-[#101c31]">
            {/* Banner */}
            <div className="ro-subpanel flex flex-wrap items-center justify-between gap-2 rounded-xl px-4 py-3">
              <div className="flex items-center gap-3">
                <UnitAvatarFrame
                  isMonster={isMonster}
                  profession={profKey}
                  gender={selected.gender ?? 'male'}
                  headSpriteId={selected.headSpriteId}
                  monsterSubclass={monsterSubclassId}
                  team={selected.team}
                  size="md"
                  active
                  isBoss={Boolean(monsterSub?.isBoss)}
                  name={selected.label}
                />
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-display text-base font-bold text-[#f8f0dc]">
                      {selected.label}
                    </h3>
                    <span
                      className="text-[11px] font-bold"
                      style={{ color: selectedColorHex }}
                    >
                      {isMonster && monsterSub ? monsterSub.roleBadge : profDef.roleBadge}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#9eb6db]">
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
                      className="ro-btn-royal flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-[11px] font-semibold cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Shuffle className="w-3.5 h-3.5 text-sky-300" />
                      Aleatorizar Herói
                    </button>
                  )}
                  <button
                    onClick={handleApplyRecommendedForUnit}
                    className="flex items-center gap-1.5 rounded-md border border-[#f4cc6c]/55 bg-[#263858] px-2.5 py-1.5 text-[11px] font-semibold text-[#fde6a8] hover:bg-[#324a73] cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Wand2 className="w-3.5 h-3.5" />
                    Kit Sugerido
                  </button>
                </div>
              )}
            </div>

            {!isMonster && (
              <div className="flex items-center gap-2 border-b border-[#253b60] pb-2">
                <button
                  type="button"
                  onClick={() => setMiddleTab('gear')}
                  className={`flex items-center gap-1.5 rounded-lg border px-3.5 py-1.5 text-xs font-bold transition cursor-pointer whitespace-nowrap shrink-0 ${
                    middleTab === 'gear'
                      ? 'ro-btn-gold'
                      : 'border-[#334f7d] bg-[#162745] text-[#cfe0f8] hover:border-[#f4cc6c]/60'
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
                      ? 'ro-btn-gold'
                      : (selected.skillPoints ?? 0) > 0
                        ? 'border-[#f4cc6c]/80 bg-[#2a3b5e] text-[#fde6a8] hover:border-[#f4cc6c]'
                        : 'border-[#334f7d] bg-[#162745] text-[#cfe0f8] hover:border-[#f4cc6c]/60'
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
                  <div className="text-xs font-bold uppercase tracking-wider text-[#e8f0ff] flex items-center gap-1.5">
                    <Skull className="w-3.5 h-3.5 text-emerald-400" />
                    {isLockedRunEnemy
                      ? `Adversário da Sala (${monsterFamily.name})`
                      : `Subclasse de ${monsterFamily.name}`}
                  </div>
                  <span className="text-[11px] text-[#9eb6db]">
                    {isLockedRunEnemy ? 'Definido pelo encontro da sala' : 'Ficha nativa do Bestiário'}
                  </span>
                </div>

                <p className="ro-subpanel rounded-lg px-3 py-2 text-xs text-[#cfe0f8]">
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
                            ? 'border-emerald-400 bg-[#133230] text-white shadow-md'
                            : 'border-[#2b446e] bg-[#13223b] text-[#d3e2f7] hover:border-[#4b72ad] disabled:opacity-45'
                        } ${isLockedRunEnemy ? 'cursor-default' : 'cursor-pointer'}`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5">
                            <UnitAvatarFrame
                              isMonster
                              monsterSubclass={subId}
                              team={selected.team}
                              size="sm"
                              active={active}
                              isBoss={Boolean(sub.isBoss)}
                              name={sub.name}
                            />
                            <div className="flex flex-wrap items-center gap-1.5">
                              {active && <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />}
                              <span className="text-sm font-bold text-[#f5f8ff]">{sub.name}</span>
                              <span className="text-[11px] text-[#9eb6db]">· {sub.roleBadge}</span>
                              {typeof sub.budget === 'number' && (
                                <span className="text-[10px] font-mono font-semibold text-sky-300">
                                  · Budget {sub.budget}
                                </span>
                              )}
                            </div>
                          </div>
                          <span
                            className="text-[11px] font-bold"
                            style={{ color: elMeta.colorHex }}
                          >
                            {sub.element}
                          </span>
                        </div>

                        <div className="grid grid-cols-6 gap-1.5 rounded-lg bg-[#0d182b] border border-[#223759] p-2 text-center text-[10px] font-mono tabular-nums">
                          <div>
                            <div className="text-[#87a2ca]">PV</div>
                            <div className="font-bold text-emerald-400">{sub.maxHp}</div>
                          </div>
                          <div>
                            <div className="text-[#87a2ca]">PM</div>
                            <div className="font-bold text-sky-400">{sub.maxPm}</div>
                          </div>
                          <div>
                            <div className="text-[#87a2ca]">RD F/M</div>
                            <div className="font-bold text-[#f4cc6c]">
                              {sub.isBoss
                                ? Math.round(sub.physicalRd * BOSS_RD_MULTIPLIER)
                                : sub.physicalRd}
                              /
                              {sub.isBoss
                                ? Math.round(sub.magicRd * BOSS_RD_MULTIPLIER)
                                : sub.magicRd}
                            </div>
                          </div>
                          <div>
                            <div className="text-[#87a2ca]">DC ATK</div>
                            <div className="font-bold text-rose-300">{sub.attackDc}</div>
                          </div>
                          <div>
                            <div className="text-[#87a2ca]">ESQ</div>
                            <div className="font-bold text-cyan-300">
                              +{sub.baseFlee}
                              {(() => {
                                const archId = getEnemyArchetypeIdForSpecies(sub.id, sub);
                                const trait = getArchetypeFleeTrait(archId, Boolean(sub.isBoss));
                                const archRaw = getEnemyArchetypeMeta(archId).fleeTrait ?? 0;
                                if (trait === 0 && !(sub.isBoss && archRaw < 0)) return null;
                                return (
                                  <span className="ml-0.5 text-[9px] text-amber-300">
                                    ({trait > 0 ? `+${trait}` : trait === 0 ? '0*' : trait})
                                  </span>
                                );
                              })()}
                            </div>
                          </div>
                          <div>
                            <div className="text-[#87a2ca]">DESLOC</div>
                            <div className="font-bold text-[#f4f7ff]">{sub.speed}</div>
                          </div>
                        </div>

                        <div className="space-y-1 border-t border-[#253b60] pt-1.5">
                          {sub.skills
                            .filter((sk) => sk.id !== 'dodge')
                            .map((sk) => (
                              <div key={sk.id} className="text-[11px] text-[#cfe0f8]">
                                <span className="font-bold text-[#f4cc6c]">{sk.name}</span>{' '}
                                <span className="text-[10px] font-mono text-[#9eb6db]">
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
                    <div className="text-xs font-bold uppercase tracking-wider text-[#f4cc6c]">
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
                                ? 'border-[#f4cc6c] bg-[#1e3866] text-white shadow-[0_0_10px_rgba(244,204,108,0.2)]'
                                : 'border-[#2b446e] bg-[#13223b] text-[#cfe0f8] hover:border-[#4b72ad]'
                            }`}
                          >
                            <div className="flex items-center gap-1.5 text-xs font-bold">
                              <span style={{ color: p.colorHex }}>
                                <AptitudeIcon aptitude={pid} className="w-3.5 h-3.5" />
                              </span>
                              {p.name}
                            </div>
                            <div className="text-[10px] text-[#90abd1] mt-0.5 leading-tight">
                              {p.subtitle}
                            </div>
                          </button>
                        );
                      })}
                    </div>

                    {/* 2.5D Sprite Appearance: Body Gender + Visual Head/Hair Gallery (Class-Independent) */}
                    {(() => {
                      const activeGender: HeroGender = selected.gender ?? 'male';
                      const genderHeads = getHeroHeadStylesForGender(activeGender);
                      const activeHeadId =
                        selected.headSpriteId === 'none'
                          ? 'none'
                          : selected.headSpriteId ??
                            pickDeterministicHeroHeadId(activeGender, selected.draftId);
                      const anyHeadLoaded = genderHeads.some(
                        (h) => resolveSprite(getHeroHeadSpriteKey(h.id)).url !== null,
                      );

                      return (
                        <div className="ro-subpanel rounded-lg p-3 space-y-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span className="text-[11px] font-bold uppercase tracking-wider text-sky-300 whitespace-nowrap">
                                Aparência 2.5D
                              </span>
                              <div className="inline-flex rounded-md border border-[#355382] bg-[#0b1526] p-0.5">
                                {(['male', 'female'] as HeroGender[]).map((g) => {
                                  const isSelectedGender = activeGender === g;
                                  const bodyReady = hasSprite(getHeroBodySpriteKey(profKey, g));
                                  return (
                                    <button
                                      key={g}
                                      type="button"
                                      onClick={() =>
                                        onUpdateDraft(selected.draftId, (d) => ({
                                          ...d,
                                          gender: g,
                                          headSpriteId:
                                            d.headSpriteId === 'none'
                                              ? 'none'
                                              : pickRandomHeroHeadId(g),
                                        }))
                                      }
                                      className={`rounded px-2.5 py-1 text-[11px] font-bold transition cursor-pointer whitespace-nowrap ${
                                        isSelectedGender
                                          ? 'bg-[#2a4a7f] text-[#fde6a8]'
                                          : 'text-[#9eb6db] hover:text-white'
                                      }`}
                                    >
                                      {g === 'male' ? 'Masculino' : 'Feminino'}
                                      {bodyReady ? ' · 2.5D' : ''}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>

                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateDraft(selected.draftId, (d) => ({
                                    ...d,
                                    headSpriteId: pickRandomHeroHeadId(d.gender ?? 'male'),
                                  }))
                                }
                                className="flex items-center gap-1 rounded-md border border-[#3a598c] bg-[#132442] px-2 py-1 text-[11px] font-semibold text-[#dce9fc] hover:border-[#f4cc6c] transition cursor-pointer whitespace-nowrap"
                                title="Sortear um estilo de cabeça/cabelo"
                              >
                                <Dices className="w-3.5 h-3.5 text-[#f4cc6c]" />
                                Sortear Cabelo
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateDraft(selected.draftId, (d) => ({
                                    ...d,
                                    headSpriteId:
                                      d.headSpriteId === 'none'
                                        ? pickRandomHeroHeadId(d.gender ?? 'male')
                                        : 'none',
                                  }))
                                }
                                className={`rounded-md border px-2 py-1 text-[11px] font-semibold transition cursor-pointer whitespace-nowrap ${
                                  activeHeadId === 'none'
                                    ? 'border-[#f4cc6c] bg-[#2a4a7f] text-[#fde6a8]'
                                    : 'border-[#334f7d] bg-[#0e1b33] text-[#9eb6db] hover:text-white'
                                }`}
                              >
                                Apenas corpo
                              </button>
                            </div>
                          </div>

                          {anyHeadLoaded ? (
                            <div className="grid grid-cols-5 sm:grid-cols-10 gap-1.5">
                              {genderHeads.map((h) => {
                                const hRes = resolveSprite(getHeroHeadSpriteKey(h.id));
                                if (!hRes.url) return null;
                                const isSelHead = activeHeadId === h.id;
                                return (
                                  <button
                                    key={h.id}
                                    type="button"
                                    title={h.name}
                                    onClick={() =>
                                      onUpdateDraft(selected.draftId, (d) => ({
                                        ...d,
                                        headSpriteId: h.id,
                                      }))
                                    }
                                    className={`group relative flex flex-col items-center justify-center rounded-md border p-1 transition cursor-pointer ${
                                      isSelHead
                                        ? 'border-[#f4cc6c] bg-[#1f3b6e] shadow-[0_0_8px_rgba(244,204,108,0.35)]'
                                        : 'border-[#273f66] bg-[#0d192e] hover:border-[#5680c2]'
                                    }`}
                                  >
                                    <div className="w-9 h-9 flex items-center justify-center">
                                      <CroppedSpriteCanvas
                                        bodyUrl={hRes.url}
                                        bodyMode="head"
                                        bodyRowIndex={hRes.atlasRow}
                                        pixelated={spriteSmoothing === 'pixelated'}
                                        canvasSize={56}
                                        className="w-9 h-9"
                                      />
                                    </div>
                                    <span
                                      className={`font-mono text-[9px] leading-none tabular-nums ${
                                        isSelHead ? 'text-[#fde6a8] font-bold' : 'text-[#8aa6d0]'
                                      }`}
                                    >
                                      #{String(h.number).padStart(2, '0')}
                                    </span>
                                  </button>
                                );
                              })}
                            </div>
                          ) : (
                            <div className="text-[11px] text-[#9ab4da] leading-snug">
                              Nenhum atlas de cabeças {activeGender === 'female' ? 'femininas' : 'masculinas'} carregado ainda. Envie a folha na aba{' '}
                              <strong className="text-[#f4cc6c]">Sprites em falta</strong> (Atlas de Cabeças) para liberar a galeria visual aqui.
                            </div>
                          )}
                        </div>
                      );
                    })()}
                  </div>

                  {/* 2. Race (Human Only for 1st Class Pivot) */}
                  <div className="space-y-2">
                    <div className="text-xs font-bold uppercase tracking-wider text-[#f4cc6c]">
                      2. Linhagem Humana (Atributos Bônus)
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {(['human'] as RaceId[]).map((rid) => {
                        const r = RACE_DEFINITIONS[rid];
                        return (
                          <button
                            key={rid}
                            onClick={() => handleRaceChange(rid)}
                            className="rounded-lg border border-[#f4cc6c]/70 bg-[#1a3159] px-2.5 py-2 text-left text-white transition cursor-default"
                          >
                            <div className="text-xs font-bold">{r.name} (Padrão)</div>
                            <div className="text-[10px] font-mono text-[#f4cc6c] mt-0.5 leading-tight">
                              {r.attrSummary}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                    <div className="ro-subpanel rounded-lg px-3 py-2 text-xs">
                      <span className="font-bold text-[#f4cc6c]">{raceDef.passiveName}:</span>{' '}
                      <span className="text-[#d3e2f7]">{raceDef.passiveDesc}</span>
                    </div>

                    {selected.race === 'human' && (
                      <div className="flex flex-wrap items-center gap-3 rounded-lg border border-sky-400/40 bg-[#122646] px-3 py-2 text-xs">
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
                            className="rounded border border-[#3a598c] bg-[#0c1629] px-2 py-1 text-xs font-bold text-white"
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
                      <div className="text-xs font-bold uppercase tracking-wider text-[#f4cc6c]">
                        3. Elemento Defensivo da Armadura
                      </div>
                      <span className="text-[10px] text-[#90abd1]">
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
                                ? 'bg-[#1c335c] text-white'
                                : 'border-[#2b446e] bg-[#122038] text-[#90abd1] hover:text-[#eef4ff]'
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
                      <div className="text-xs font-bold uppercase tracking-wider text-[#f4cc6c]">
                        4. Equipamentos ({profDef.name})
                      </div>
                      <span className="text-[10px] text-sky-300">
                        {profDef.weaponRuleSummary}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {/* Armor */}
                      <div className="ro-subpanel rounded-xl p-3 space-y-2">
                        <div className="flex items-start gap-2.5">
                          <EquipmentSlotTile
                            slot="armor"
                            itemId={selected.loadout.armor}
                            rarity={selected.loadout.armorRarity}
                            refineLevel={selected.loadout.armorRefine}
                            imbuedElement={selected.loadout.armorElement}
                            isSetItem={Boolean(getItemSetDef('armor', selected.loadout.armor))}
                            size="md"
                            title={ARMORS[selected.loadout.armor].name}
                          />
                          <div className="min-w-0 flex-1 space-y-1">
                            <label className="text-[11px] font-bold uppercase tracking-wider text-sky-300 block">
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
                              className="w-full rounded border border-[#3a598c] bg-[#0b1526] px-2 py-1.5 text-xs font-semibold text-white"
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
                          </div>
                        </div>
                        <div className="flex flex-wrap gap-1.5 text-[10px] font-mono tabular-nums text-[#cfe0f8]">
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
                      <div className="ro-subpanel rounded-xl p-3 space-y-2">
                        <div className="flex items-start gap-2.5">
                          <EquipmentSlotTile
                            slot="mainHand"
                            itemId={selected.loadout.mainHand}
                            rarity={selected.loadout.mainHandRarity}
                            refineLevel={selected.loadout.mainHandRefine}
                            imbuedElement={selected.loadout.imbuedElement}
                            isSetItem={Boolean(getItemSetDef('mainHand', selected.loadout.mainHand))}
                            size="md"
                            title={mainHandItem.name}
                          />
                          <div className="min-w-0 flex-1 space-y-1">
                            <label className="text-[11px] font-bold uppercase tracking-wider text-[#f4cc6c] block">
                              Mão Principal ({mainHandItem.hands}M)
                            </label>
                            <select
                              value={selected.loadout.mainHand}
                              disabled={availableMainHands.length <= 1}
                              onChange={(e) => handleMainHandChange(e.target.value as MainHandId)}
                              className="w-full rounded border border-[#3a598c] bg-[#0b1526] px-2 py-1.5 text-xs font-semibold text-white disabled:opacity-70"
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
                          </div>
                        </div>
                        <div className="flex flex-wrap gap-1.5 text-[10px] font-mono tabular-nums text-[#fde6a8]">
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
                      <div className="ro-subpanel rounded-xl p-3 space-y-2">
                        <div className="flex items-start gap-2.5">
                          <EquipmentSlotTile
                            slot="offHand"
                            itemId={isTwoHanded ? 'none' : selected.loadout.offHand}
                            rarity={selected.loadout.offHandRarity}
                            refineLevel={selected.loadout.offHandRefine}
                            isSetItem={
                              !isTwoHanded &&
                              Boolean(getItemSetDef('offHand', selected.loadout.offHand))
                            }
                            size="md"
                            emptyLabel={isTwoHanded ? '2M' : 'Sec'}
                            title={OFF_HAND_ITEMS[selected.loadout.offHand].name}
                          />
                          <div className="min-w-0 flex-1 space-y-1">
                            <label className="text-[11px] font-bold uppercase tracking-wider text-[#f4cc6c] block">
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
                              className="w-full rounded border border-[#3a598c] bg-[#0b1526] px-2 py-1.5 text-xs font-semibold text-white disabled:opacity-45"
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
                          </div>
                        </div>
                        <p className="text-[11px] text-[#a7c0e3]">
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

                      {/* Helmet */}
                      {!isRunMode && (
                        <div className="ro-subpanel rounded-xl p-3 space-y-2">
                          <div className="flex items-start gap-2.5">
                            <EquipmentSlotTile
                              slot="helmet"
                              itemId={selected.loadout.helmet ?? 'none'}
                              rarity={selected.loadout.helmetRarity}
                              refineLevel={selected.loadout.helmetRefine}
                              size="md"
                              emptyLabel="Cab"
                              title={HELMETS[(selected.loadout.helmet ?? 'none') as HelmetId]?.name}
                            />
                            <div className="min-w-0 flex-1 space-y-1">
                              <label className="text-[11px] font-bold uppercase tracking-wider text-amber-200 block">
                                Capacete / Cabeça
                              </label>
                              <select
                                value={selected.loadout.helmet ?? 'none'}
                                onChange={(e) =>
                                  onUpdateDraft(selected.draftId, (d) => ({
                                    ...d,
                                    loadout: {
                                      ...d.loadout,
                                      helmet: e.target.value as HelmetId,
                                    },
                                  }))
                                }
                                className="w-full rounded border border-[#3a598c] bg-[#0b1526] px-2 py-1.5 text-xs font-semibold text-white"
                              >
                                {(Object.keys(HELMETS) as HelmetId[]).map((hid) => (
                                  <option key={hid} value={hid}>
                                    {HELMETS[hid].name}
                                  </option>
                                ))}
                              </select>
                            </div>
                          </div>
                          <p className="text-[11px] text-[#a7c0e3]">
                            {HELMETS[(selected.loadout.helmet ?? 'none') as HelmetId]?.effectText}
                          </p>
                        </div>
                      )}

                      {/* Ring */}
                      <div className="ro-subpanel rounded-xl p-3 space-y-2">
                        <div className="flex items-start gap-2.5">
                          <EquipmentSlotTile
                            slot="ring"
                            itemId={selected.loadout.ring}
                            rarity={selected.loadout.ringRarity}
                            refineLevel={selected.loadout.ringRefine}
                            isSetItem={Boolean(getItemSetDef('ring', selected.loadout.ring))}
                            size="md"
                            emptyLabel="Anel"
                            title={RINGS[selected.loadout.ring].name}
                          />
                          <div className="min-w-0 flex-1 space-y-1">
                            <label className="text-[11px] font-bold uppercase tracking-wider text-emerald-300 block">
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
                              className="w-full rounded border border-[#3a598c] bg-[#0b1526] px-2 py-1.5 text-xs font-semibold text-white disabled:opacity-45"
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
                          </div>
                        </div>
                        <p className="text-[11px] text-[#a7c0e3]">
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
                      <div
                        className={`${
                          isRunMode ? 'sm:col-span-2' : ''
                        } ro-subpanel rounded-xl p-3 space-y-2`}
                      >
                        <div className="flex items-start gap-2.5">
                          <EquipmentSlotTile
                            slot="amulet"
                            itemId={selected.loadout.amulet}
                            rarity={selected.loadout.amuletRarity}
                            refineLevel={selected.loadout.amuletRefine}
                            isSetItem={Boolean(getItemSetDef('amulet', selected.loadout.amulet))}
                            size="md"
                            emptyLabel="Amul"
                            title={AMULETS[selected.loadout.amulet].name}
                          />
                          <div className="min-w-0 flex-1 space-y-1">
                            <label className="text-[11px] font-bold uppercase tracking-wider text-purple-300 block">
                              Amuleto / Colar
                            </label>
                            <select
                              value={selected.loadout.amulet}
                              disabled={isRunMode && availableAmulets.length <= 1}
                              onChange={(e) => handleAmuletChange(e.target.value as AmuletId)}
                              className="w-full rounded border border-[#3a598c] bg-[#0b1526] px-2 py-1.5 text-xs font-semibold text-white disabled:opacity-45"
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
                          </div>
                        </div>
                        <p className="text-[11px] text-[#a7c0e3]">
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

          {/* Right Column: Live Calculated Combat Sheet + Paperdoll */}
          <div className="lg:col-span-3 border-t lg:border-t-0 lg:border-l border-[#2b446e] bg-[#0e192d] overflow-y-auto tactical-scroll p-3.5 space-y-3.5">
            <div className="font-display text-xs font-bold uppercase tracking-wider text-[#f4cc6c]">
              {isMonster ? 'Ficha do Monstro' : 'Pergaminho do Combatente'}
            </div>

            {isMonster && monsterSub ? (
              <>
                <div className="ro-subpanel rounded-xl p-3 flex flex-col items-center gap-2 text-center">
                  <UnitAvatarFrame
                    isMonster
                    monsterSubclass={monsterSub.id}
                    team={selected.team}
                    size="xl"
                    active
                    isBoss={Boolean(monsterSub.isBoss)}
                    name={monsterSub.name}
                  />
                  <div>
                    <div className="font-display text-xs font-bold text-[#f8f0dc]">
                      {monsterSub.name}
                    </div>
                    <div className="text-[10px] text-[#9eb6db]">
                      {monsterSub.roleBadge} · {monsterSub.element}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-6 gap-1.5 text-center font-mono tabular-nums">
                  {ATTRIBUTE_KEYS.map((k) => (
                    <div
                      key={k}
                      className="rounded-lg border border-[#2b446e] bg-[#13223b] py-2"
                    >
                      <div className="text-[10px] font-bold text-[#8ca6cf]">{k}</div>
                      <div className="text-sm font-black text-white">
                        {monsterSub.attributes[k] ?? 1}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs font-mono tabular-nums">
                  <div className="rounded-lg border border-[#2b446e] bg-[#13223b] p-2.5">
                    <div className="text-[10px] text-[#8ca6cf]">PV Máx</div>
                    <div className="text-base font-black text-emerald-400">{monsterSub.maxHp}</div>
                  </div>
                  <div className="rounded-lg border border-[#2b446e] bg-[#13223b] p-2.5">
                    <div className="text-[10px] text-[#8ca6cf]">PM Máx</div>
                    <div className="text-base font-black text-sky-400">{monsterSub.maxPm}</div>
                  </div>
                  <div className="rounded-lg border border-[#2b446e] bg-[#13223b] p-2.5">
                    <div className="text-[10px] text-[#8ca6cf]">RD Física</div>
                    <div className="text-base font-black text-[#f4cc6c]">{monsterSub.physicalRd}</div>
                  </div>
                  <div className="rounded-lg border border-[#2b446e] bg-[#13223b] p-2.5">
                    <div className="text-[10px] text-[#8ca6cf]">RD Mágica</div>
                    <div className="text-base font-black text-purple-300">{monsterSub.magicRd}</div>
                  </div>
                  <div className="rounded-lg border border-[#2b446e] bg-[#13223b] p-2.5">
                    <div className="text-[10px] text-[#8ca6cf]">Esquiva</div>
                    <div className="text-base font-black text-cyan-300">+{monsterSub.baseFlee}</div>
                  </div>
                  <div className="rounded-lg border border-[#2b446e] bg-[#13223b] p-2.5">
                    <div className="text-[10px] text-[#8ca6cf]">Desloc</div>
                    <div className="text-base font-black text-[#f4f7ff]">{monsterSub.speed}</div>
                  </div>
                </div>
              </>
            ) : (
              derived && (
                <>
                  {/* Classic Ragnarok Alt+Q 6-Slot Visual Paperdoll */}
                  <HeroPaperdoll
                    heroName={selected.label}
                    profession={profKey}
                    gender={selected.gender ?? 'male'}
                    headSpriteId={selected.headSpriteId}
                    loadout={selected.loadout}
                    level={selected.level ?? 1}
                    compact
                  />

                  {/* 6 Primary Attributes (incl. SOR) */}
                  <div className="grid grid-cols-6 gap-1.5 text-center font-mono tabular-nums">
                    {ATTRIBUTE_KEYS.map((k) => (
                      <div
                        key={k}
                        className="rounded-lg border border-[#2b446e] bg-[#13223b] py-2"
                      >
                        <div className="text-[10px] font-bold text-[#8ca6cf]">{k}</div>
                        <div className="text-sm font-black text-white">
                          {derived.attributes[k]}
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Derived Combat Stats */}
                  <div className="grid grid-cols-2 gap-2 text-xs font-mono tabular-nums">
                    <div className="rounded-lg border border-[#2b446e] bg-[#13223b] p-2">
                      <div className="text-[10px] text-[#8ca6cf]">PV {selected.startingHp ? 'Atual/Máx' : 'Máx'}</div>
                      <div className="text-sm font-black text-emerald-400">
                        {selected.startingHp !== undefined
                          ? `${Math.min(selected.startingHp, derived.maxHp)}/${derived.maxHp}`
                          : derived.maxHp}
                      </div>
                    </div>
                    <div className="rounded-lg border border-[#2b446e] bg-[#13223b] p-2">
                      <div className="text-[10px] text-[#8ca6cf]">PM Máx</div>
                      <div className="text-sm font-black text-sky-400">{derived.maxPm}</div>
                    </div>
                    <div className="rounded-lg border border-[#2b446e] bg-[#13223b] p-2">
                      <div className="text-[10px] text-[#8ca6cf]">ATQ / MATQ</div>
                      <div className="text-sm font-black text-[#f4cc6c]">
                        {derived.atk} / {derived.matk}
                      </div>
                    </div>
                    <div className="rounded-lg border border-[#2b446e] bg-[#13223b] p-2">
                      <div className="text-[10px] text-[#8ca6cf]">DEF / DEFM</div>
                      <div className="text-sm font-black text-[#e2e8f0]">
                        {derived.def} / {derived.defm}
                      </div>
                    </div>
                    <div className="rounded-lg border border-[#2b446e] bg-[#13223b] p-2">
                      <div className="text-[10px] text-[#8ca6cf]">RD Fís / Mág</div>
                      <div className="text-sm font-black text-purple-300">
                        {derived.physicalRd} / {derived.magicRd}
                      </div>
                    </div>
                    <div className="rounded-lg border border-[#2b446e] bg-[#13223b] p-2">
                      <div className="text-[10px] text-[#8ca6cf]">Intervalo (ASPD)</div>
                      <div className="text-sm font-black text-emerald-300">
                        {derived.attackIntervalSec.toFixed(2)}s
                      </div>
                    </div>
                    <div className="rounded-lg border border-[#2b446e] bg-[#13223b] p-2">
                      <div className="text-[10px] text-[#8ca6cf]">Precisão / Esquiva</div>
                      <div className="text-sm font-black text-cyan-300">
                        {derived.accuracy} / {derived.baseFlee}
                      </div>
                    </div>
                    <div className="rounded-lg border border-[#2b446e] bg-[#13223b] p-2">
                      <div className="text-[10px] text-[#8ca6cf]">Crít. / Esq. Perf.</div>
                      <div className="text-sm font-black text-amber-300">
                        {derived.baseCritChancePct ?? 0}% / {derived.perfectDodge}%
                      </div>
                    </div>
                    <div className="rounded-lg border border-[#2b446e] bg-[#13223b] p-2">
                      <div className="text-[10px] text-[#8ca6cf]">Conjuração (DEX)</div>
                      <div className="text-sm font-black text-sky-300">
                        −{derived.castReductionPct ?? 0}%
                      </div>
                    </div>
                    <div className="rounded-lg border border-[#2b446e] bg-[#13223b] p-2">
                      <div className="text-[10px] text-[#8ca6cf]">Resist. / Proc</div>
                      <div className="text-sm font-black text-violet-300">
                        {derived.statusResistFromVig ?? 0}% / {derived.procChancePct ?? 5}%
                      </div>
                    </div>
                    <div className="rounded-lg border border-[#2b446e] bg-[#13223b] p-2">
                      <div className="text-[10px] text-[#8ca6cf]">Cura Hab. / Poção</div>
                      <div className="text-sm font-black text-emerald-300">
                        ×{(derived.healSkillMult ?? 1).toFixed(2)} / ×{(derived.potionHealMult ?? 1).toFixed(2)}
                      </div>
                    </div>
                    <div className="rounded-lg border border-[#2b446e] bg-[#13223b] p-2">
                      <div className="text-[10px] text-[#8ca6cf]">Mochila / Desloc</div>
                      <div className="text-sm font-black text-[#f4f7ff]">
                        {derived.backpackCapacity ?? 4 + derived.attributes.FOR} · {derived.speed}c
                      </div>
                    </div>
                  </div>

                  <div className="ro-subpanel rounded-lg p-3 text-xs space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="text-[#8ca6cf]">Dano Base Est.</span>
                      <span className="font-mono font-bold text-[#f4cc6c] tabular-nums">
                        ~{estDamage} ({selected.element})
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-[#8ca6cf]">Empunhadura</span>
                      <span className="font-semibold text-[#e8f0ff]">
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
                    <div className="rounded-lg border border-emerald-400/40 bg-[#10292b] p-3 space-y-1 text-[11px]">
                      <div className="font-bold text-emerald-300">Passivas Aprendidas</div>
                      {activePassives.map((p) => (
                        <div key={p.id} className="text-[#cfe8e0]">
                          <strong className="text-emerald-200">
                            {p.name} Nv{p.level}:
                          </strong>{' '}
                          {p.effectText}
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="ro-subpanel rounded-lg p-3 space-y-1.5 text-[11px]">
                    <div className="flex items-center justify-between gap-2">
                      <div className="font-bold text-[#f4f7ff] flex items-center gap-1.5">
                        <Brain className="w-3.5 h-3.5 text-amber-300" />
                        Doutrina Tática (IA)
                      </div>
                      {!isLockedRunEnemy && (
                        <button
                          type="button"
                          onClick={() => setEditingDoctrineDraftId(selected.draftId)}
                          className="rounded border border-amber-400/50 bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-200 hover:bg-amber-500/25 transition cursor-pointer"
                        >
                          Editar Regras
                        </button>
                      )}
                    </div>
                    {(() => {
                      const doc = resolveDoctrineForDraft(selected);
                      const diff = computeDoctrineDiff(doc, resolveProfessionId(selected.profession));
                      const initIdx = doc.initialStanceIndex ?? 0;
                      const stances = doc.stances!;
                      const activeCount = stances[initIdx].rules.filter((r) => r.enabled).length;
                      return (
                        <div className="space-y-1.5">
                          <div className="text-[#a7c0e3] flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span
                                className={`rounded border px-1 py-0.2 font-mono text-[10px] font-bold shrink-0 ${
                                  diff.overrideCount === 0
                                    ? 'border-emerald-400/40 bg-emerald-950/50 text-emerald-300'
                                    : 'border-[#f4cc6c]/60 bg-[#2c2414] text-[#f4cc6c]'
                                }`}
                              >
                                {diff.badge}
                              </span>
                              <span className="truncate font-semibold text-[#e6eefc]">
                                {stances[initIdx].name}
                              </span>
                            </div>
                            <span className="font-mono text-[10px] text-[#8ca6cf] shrink-0">
                              {activeCount}/8 · {(doc.transitions ?? []).length} tr.
                            </span>
                          </div>
                          {!isLockedRunEnemy && (
                            <select
                              value={String(initIdx)}
                              onChange={(e) => {
                                const nextIdx = Number(e.target.value) as 0 | 1 | 2 | 3;
                                const nextSt = stances[nextIdx];
                                onUpdateDraft(selected.draftId, (d) => ({
                                  ...d,
                                  doctrine: {
                                    ...doc,
                                    initialStanceIndex: nextIdx,
                                    name: nextSt.name,
                                    rules: nextSt.rules.map((r) => ({ ...r })),
                                  },
                                }));
                              }}
                              className="w-full rounded border border-[#2d4875] bg-[#0b1528] px-2 py-1 text-[11px] font-semibold text-[#e6effd] focus:border-[#f4cc6c] focus:outline-none cursor-pointer"
                            >
                              {stances.map((st) => (
                                <option key={st.index} value={String(st.index)}>
                                  Postura Inicial: {st.index + 1}. {st.name}
                                </option>
                              ))}
                            </select>
                          )}
                        </div>
                      );
                    })()}
                  </div>

                  <div className="ro-subpanel rounded-lg p-3 space-y-1.5 text-[11px]">
                    <div className="font-bold text-[#f4f7ff] flex items-center gap-1.5">
                      <Swords className="w-3.5 h-3.5 text-[#f4cc6c]" />
                      Habilidades Ativas ({unitSkills.filter((s) => s.category === 'class_skill').length})
                    </div>
                    {unitSkills
                      .filter((s) => s.category === 'class_skill')
                      .map((sk) => (
                        <div key={sk.id} className="flex items-center gap-2 text-[#a7c0e3]">
                          <SkillIconTile
                            skillId={sk.id}
                            name={sk.name}
                            accentHex={profDef.colorHex}
                            size="sm"
                          />
                          <div className="min-w-0">
                            <div className="text-[#f2f6ff] font-semibold truncate">
                              {sk.name} {sk.skillLevel ? `Nv${sk.skillLevel}` : ''}
                            </div>
                            <div className="font-mono text-[10px] text-[#8ca6cf]">
                              {sk.paCost} PA{sk.pmCost > 0 ? ` · ${sk.pmCost} PM` : ''}
                            </div>
                          </div>
                        </div>
                      ))}
                    {unitSkills.filter((s) => s.category === 'class_skill').length === 0 && (
                      <div className="text-[#7c97c0]">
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
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#2b446e] bg-[#11203a] px-5 py-3">
          <button
            onClick={onBack}
            className="ro-btn-royal flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition cursor-pointer whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            Voltar ao Menu
          </button>

          <div className="flex flex-wrap items-center gap-3 ml-auto">
            {!isRunMode && !towerSetupMode && spawnMode && onChangeSpawnMode && (
              <div className="flex items-center gap-2 rounded-lg border border-[#2b446e] bg-[#0c1629] px-2.5 py-1">
                <span className="text-[11px] font-semibold text-[#9eb6db]">Posições:</span>
                <div className="flex rounded bg-[#142542] p-0.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => onChangeSpawnMode('standard')}
                    className={`rounded px-2 py-0.5 font-semibold transition cursor-pointer whitespace-nowrap ${
                      spawnMode === 'standard'
                        ? 'bg-[#f4cc6c] text-[#140e09]'
                        : 'text-[#a7c0e3] hover:text-white'
                    }`}
                  >
                    Padrão
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeSpawnMode('scattered')}
                    className={`rounded px-2 py-0.5 font-semibold transition cursor-pointer whitespace-nowrap ${
                      spawnMode === 'scattered'
                        ? 'bg-[#f4cc6c] text-[#140e09]'
                        : 'text-[#a7c0e3] hover:text-white'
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
                  ? 'border border-indigo-300/70 bg-gradient-to-b from-indigo-400 to-indigo-600 text-[#0c0e1c] hover:brightness-110'
                  : 'ro-btn-gold'
              }`}
            >
              {towerSetupMode ? <Layers className="w-4 h-4" /> : <Dices className="w-4 h-4" />}
              {towerSetupMode
                ? `Posicionar Andar 1 (${blueDrafts.length} Herói${blueDrafts.length !== 1 ? 's' : ''})`
                : isRunMode && runState
                  ? 'Posicionar & Iniciar Ato 1'
                  : isAutoCombat
                    ? 'Posicionar & Iniciar Exibição'
                    : 'Posicionar & Iniciar Combate'}
            </button>
          </div>
        </div>
      </div>

      {editingDoctrineHero && (
        <DoctrineEditorModal
          hero={editingDoctrineHero}
          allies={drafts.filter((d) => d.team === editingDoctrineHero.team)}
          onSave={(doctrine) => {
            onUpdateDraft(editingDoctrineHero.draftId, (d) => ({
              ...d,
              doctrine,
            }));
            setEditingDoctrineDraftId(null);
          }}
          onSaveForHero={(draftId, doctrine) => {
            onUpdateDraft(draftId, (d) => ({
              ...d,
              doctrine,
            }));
          }}
          onClose={() => setEditingDoctrineDraftId(null)}
        />
      )}
    </div>
  );
};
