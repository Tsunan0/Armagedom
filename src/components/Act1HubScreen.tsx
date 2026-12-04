import React, { useState } from 'react';
import {
  AlertTriangle,
  Archive,
  ArrowRightLeft,
  BookOpen,
  CheckCircle2,
  Coins,
  Compass,
  Flame,
  FlaskConical,
  Hammer,
  HeartPulse,
  Lock,
  MapPin,
  RotateCcw,
  Shield,
  Skull,
  Sparkles,
  Store,
  Swords,
  Trash2,
  UserPlus,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  BIOME_EVENTS,
  DISTRICT_ORDER,
  MAX_DISTRICT_THREAT,
  TOTAL_ACT1_COMBATS,
} from '../game/act1Data';
import { computeDerivedUnitStats } from '../game/classes';
import { ELEMENT_META, ELEMENT_ORDER, WEATHER_META } from '../game/elements';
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
  getActiveLevel4Passives,
  PROFICIENCY_CATEGORIES,
  PROFICIENCY_ORDER,
} from '../game/proficiencies';
import { RACE_DEFINITIONS } from '../game/races';
import { getSellValueForItem } from '../game/runManager';
import {
  AmuletId,
  ArmorId,
  DistrictId,
  DistrictStageKind,
  ElementType,
  MainHandId,
  MetaProgressState,
  OffHandId,
  ProficiencyBranch,
  ProficiencyCategoryId,
  RingId,
  RunState,
} from '../game/types';
import { AptitudeIcon } from './SetupOverlay';

interface Act1HubScreenProps {
  run: RunState;
  metaProgress: MetaProgressState;
  muted: boolean;
  onPrepareMission: (districtId: DistrictId) => void;
  onTriggerStage: (districtId: DistrictId) => void;
  onResolveEventChoice: (choiceId: string) => void;
  onDismissEventResult: () => void;
  onFinishStageRest: () => void;
  onFinishStageMarket: () => void;
  onToggleDeployHero: (draftId: string) => void;
  onEquipItem: (
    draftId: string,
    slot: 'mainHand' | 'offHand' | 'armor' | 'ring' | 'amulet',
    itemId: string,
  ) => void;
  onCampRest: () => void;
  onCampTrain: (draftId: string) => void;
  onUsePotionOutside: (draftId: string) => void;
  onUseTome: (draftId: string, category: ProficiencyCategoryId) => void;
  onChooseBranch: (
    draftId: string,
    category: ProficiencyCategoryId,
    branch: ProficiencyBranch,
  ) => void;
  onBuyMarketOffer: (offerId: string) => void;
  onSellItem: (
    slot: 'mainHand' | 'offHand' | 'armor' | 'ring' | 'amulet',
    itemId: string,
  ) => void;
  onImbueWeapon: (mainHandId: MainHandId, element: ElementType) => void;
  onImbueArmor: (armorId: ArmorId, element: ElementType) => void;
  onToggleMute: () => void;
  onReturnToMenu: () => void;
  onAbandonRun: () => void;
}

function uniqueCounts<T extends string>(items: T[]): Array<{ id: T; count: number }> {
  const counts = new Map<T, number>();
  for (const it of items) {
    counts.set(it, (counts.get(it) ?? 0) + 1);
  }
  return Array.from(counts.entries()).map(([id, count]) => ({ id, count }));
}

type GearSlot = 'mainHand' | 'offHand' | 'armor' | 'ring' | 'amulet';

const SLOT_LABELS: Record<GearSlot, string> = {
  mainHand: 'Mão Principal',
  offHand: 'Mão Secundária',
  armor: 'Armadura',
  ring: 'Anel',
  amulet: 'Amuleto',
};

function getGearStatMetrics(
  slot: GearSlot,
  itemId: string,
  imbuedElem?: ElementType,
): {
  name: string;
  sublabel: string;
  rarity?: 'starter' | 'rare';
  stats: string[];
  note: string;
} {
  if (slot === 'mainHand') {
    const w = MAIN_HAND_WEAPONS[itemId as MainHandId];
    const stats = [
      `Dano ${w.damage}`,
      w.magicDamageBonus > 0 ? `+${w.magicDamageBonus} Mág` : '',
      `DC ${w.dcBonus >= 0 ? `+${w.dcBonus}` : w.dcBonus}`,
      `Alc ${w.range}`,
      w.fleeMod !== 0 ? `ESQ ${w.fleeMod > 0 ? `+${w.fleeMod}` : w.fleeMod}` : '',
      w.maxPmBonus > 0 ? `+${w.maxPmBonus} PM` : '',
      imbuedElem ? `Elem: ${imbuedElem}` : '',
    ].filter(Boolean);
    return {
      name: w.name,
      sublabel: `${w.hands}M · ${PROFICIENCY_CATEGORIES[w.proficiencyCategory].shortName}`,
      rarity: w.rarity,
      stats,
      note: w.damageTypeLabel,
    };
  }
  if (slot === 'offHand') {
    const o = OFF_HAND_ITEMS[itemId as OffHandId];
    const stats = [
      o.physicalRd > 0 ? `RD Fís +${o.physicalRd}` : '',
      o.meleeDamageBonus > 0 ? `+${o.meleeDamageBonus} Dano` : '',
      o.magicDamageBonus > 0 ? `+${o.magicDamageBonus} Mág` : '',
      o.dcBonus !== 0 ? `DC +${o.dcBonus}` : '',
      o.fleeMod !== 0 ? `ESQ ${o.fleeMod > 0 ? `+${o.fleeMod}` : o.fleeMod}` : '',
      o.fleeVsMeleeBonus > 0 ? `+${o.fleeVsMeleeBonus} ESQ Melee` : '',
      o.maxPmBonus > 0 ? `+${o.maxPmBonus} PM` : '',
      o.grantsProficiency ? `Libera ${PROFICIENCY_CATEGORIES[o.grantsProficiency].shortName}` : '',
    ].filter(Boolean);
    return {
      name: o.name,
      sublabel: o.category,
      rarity: o.rarity,
      stats,
      note: o.effectText,
    };
  }
  if (slot === 'armor') {
    const a = ARMORS[itemId as ArmorId];
    const stats = [
      a.physicalRd > 0 ? `RD Fís +${a.physicalRd}` : 'RD Fís 0',
      a.magicRd > 0 ? `RD Mág +${a.magicRd}` : '',
      a.fleeMod !== 0 ? `ESQ ${a.fleeMod > 0 ? `+${a.fleeMod}` : a.fleeMod}` : '',
      a.maxPmBonus > 0 ? `+${a.maxPmBonus} PM` : '',
      a.speedMod !== 0 ? `Desloc ${a.speedMod}` : '',
      `Defesa: ${imbuedElem ?? 'Neutro'}`,
    ].filter(Boolean);
    return {
      name: a.name,
      sublabel: a.category,
      stats,
      note: a.effectText,
    };
  }
  if (slot === 'ring') {
    const r = RINGS[itemId as RingId];
    const stats = [
      r.maxHpBonus > 0 ? `+${r.maxHpBonus} PV` : '',
      r.maxPmBonus > 0 ? `+${r.maxPmBonus} PM` : '',
      r.fleeBonus > 0 ? `+${r.fleeBonus} ESQ` : '',
      r.dcBonus > 0 ? `+${r.dcBonus} DC` : '',
      r.meleeDamageBonus > 0 ? `+${r.meleeDamageBonus} Dano` : '',
    ].filter(Boolean);
    return {
      name: r.name,
      sublabel: 'Anel',
      stats,
      note: r.effectText,
    };
  }
  const am = AMULETS[itemId as AmuletId];
  const stats = [
    am.magicRdBonus > 0 ? `RD Mág +${am.magicRdBonus}` : '',
    am.initBonus > 0 ? `+${am.initBonus} Inic` : '',
    am.statusPenaltyReduction > 0 ? `-${am.statusPenaltyReduction} Pen. Status` : '',
    am.elementalAffinity ? `${am.elementalAffinity} (+${am.elementalDamageBonus} Dano)` : '',
  ].filter(Boolean);
  return {
    name: am.name,
    sublabel: 'Amuleto',
    stats,
    note: am.effectText,
  };
}

export const Act1HubScreen: React.FC<Act1HubScreenProps> = ({
  run,
  metaProgress,
  muted,
  onPrepareMission,
  onTriggerStage,
  onResolveEventChoice,
  onDismissEventResult,
  onFinishStageRest,
  onFinishStageMarket,
  onToggleDeployHero,
  onEquipItem,
  onCampRest,
  onCampTrain,
  onUsePotionOutside,
  onUseTome,
  onChooseBranch,
  onBuyMarketOffer,
  onSellItem,
  onImbueWeapon,
  onImbueArmor,
  onToggleMute,
  onReturnToMenu,
  onAbandonRun,
}) => {
  const [tab, setTab] = useState<'districts' | 'camp' | 'inventory' | 'market'>('districts');
  const [selectedHeroId, setSelectedHeroId] = useState<string>(
    run.reserveSquad[0]?.draftId ?? '',
  );
  const [chestFilter, setChestFilter] = useState<'all' | GearSlot>('all');
  const [selectedImbueElem, setSelectedImbueElem] = useState<ElementType>('Fogo');
  const [selectedArmorElem, setSelectedArmorElem] = useState<ElementType>('Terra');

  const sanctuary = getRelicSanctuaryBonuses(metaProgress);
  const canUseRest = !run.lockedDistrictId || Boolean(run.stageRestUnlocked);
  const canUseMarket = !run.lockedDistrictId || Boolean(run.stageMarketUnlocked);
  const districtOrderList =
    run.districtOrder && run.districtOrder.length > 0 ? run.districtOrder : DISTRICT_ORDER;

  const handleEnterNonCombatStage = (districtId: DistrictId, kind: DistrictStageKind) => {
    onTriggerStage(districtId);
    if (kind === 'rest') setTab('camp');
    else if (kind === 'market') setTab('market');
  };

  const healthyDeployedCount = run.reserveSquad.filter(
    (h) => run.deployedIds.includes(h.draftId) && !h.exhausted,
  ).length;
  const anyHealthyHero = run.reserveSquad.some((h) => !h.exhausted);

  const availableTomes = (Object.entries(run.tomes) as Array<
    [ProficiencyCategoryId, number | undefined]
  >).filter(([, count]) => (count ?? 0) > 0);

  // Pending Lv3 branch choices on any reserve hero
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

  const ownedMainCounts = uniqueCounts(run.unlockedMainHands);
  const ownedOffCounts = uniqueCounts(run.unlockedOffHands.filter((x) => x !== 'none'));
  const ownedArmorCounts = uniqueCounts(run.unlockedArmors);
  const ownedRingCounts = uniqueCounts(run.unlockedRings.filter((x) => x !== 'none'));
  const ownedAmuletCounts = uniqueCounts(run.unlockedAmulets.filter((x) => x !== 'none'));

  // Excess sellable gear items
  const sellableItems: Array<{
    slot: 'mainHand' | 'offHand' | 'armor' | 'ring' | 'amulet';
    itemId: string;
    name: string;
    excess: number;
    value: number;
  }> = [];

  for (const { id, count } of ownedMainCounts) {
    const eq = run.reserveSquad.filter((h) => h.loadout.mainHand === id).length;
    if (count > eq) {
      sellableItems.push({
        slot: 'mainHand',
        itemId: id,
        name: MAIN_HAND_WEAPONS[id].name,
        excess: count - eq,
        value: getSellValueForItem('mainHand', id),
      });
    }
  }
  for (const { id, count } of ownedOffCounts) {
    const eq = run.reserveSquad.filter((h) => h.loadout.offHand === id).length;
    if (count > eq) {
      sellableItems.push({
        slot: 'offHand',
        itemId: id,
        name: OFF_HAND_ITEMS[id].name,
        excess: count - eq,
        value: getSellValueForItem('offHand', id),
      });
    }
  }
  for (const { id, count } of ownedArmorCounts) {
    const eq = run.reserveSquad.filter((h) => h.loadout.armor === id).length;
    if (count > eq) {
      sellableItems.push({
        slot: 'armor',
        itemId: id,
        name: ARMORS[id].name,
        excess: count - eq,
        value: getSellValueForItem('armor', id),
      });
    }
  }
  for (const { id, count } of ownedRingCounts) {
    const eq = run.reserveSquad.filter((h) => h.loadout.ring === id).length;
    if (count > eq) {
      sellableItems.push({
        slot: 'ring',
        itemId: id,
        name: RINGS[id].name,
        excess: count - eq,
        value: getSellValueForItem('ring', id),
      });
    }
  }
  for (const { id, count } of ownedAmuletCounts) {
    const eq = run.reserveSquad.filter((h) => h.loadout.amulet === id).length;
    if (count > eq) {
      sellableItems.push({
        slot: 'amulet',
        itemId: id,
        name: AMULETS[id].name,
        excess: count - eq,
        value: getSellValueForItem('amulet', id),
      });
    }
  }

  const activeInventoryHero =
    run.reserveSquad.find((h) => h.draftId === selectedHeroId) ?? run.reserveSquad[0];

  const chestAvailableEntries: Array<{
    slot: GearSlot;
    itemId: string;
    availableCount: number;
    ownedCount: number;
  }> = [];

  for (const { id, count } of ownedMainCounts) {
    const eq = run.reserveSquad.filter((h) => h.loadout.mainHand === id).length;
    if (count > eq) {
      chestAvailableEntries.push({ slot: 'mainHand', itemId: id, availableCount: count - eq, ownedCount: count });
    }
  }
  for (const { id, count } of ownedOffCounts) {
    const eq = run.reserveSquad.filter((h) => h.loadout.offHand === id).length;
    if (count > eq) {
      chestAvailableEntries.push({ slot: 'offHand', itemId: id, availableCount: count - eq, ownedCount: count });
    }
  }
  for (const { id, count } of ownedArmorCounts) {
    const eq = run.reserveSquad.filter((h) => h.loadout.armor === id).length;
    if (count > eq) {
      chestAvailableEntries.push({ slot: 'armor', itemId: id, availableCount: count - eq, ownedCount: count });
    }
  }
  for (const { id, count } of ownedRingCounts) {
    const eq = run.reserveSquad.filter((h) => h.loadout.ring === id).length;
    if (count > eq) {
      chestAvailableEntries.push({ slot: 'ring', itemId: id, availableCount: count - eq, ownedCount: count });
    }
  }
  for (const { id, count } of ownedAmuletCounts) {
    const eq = run.reserveSquad.filter((h) => h.loadout.amulet === id).length;
    if (count > eq) {
      chestAvailableEntries.push({ slot: 'amulet', itemId: id, availableCount: count - eq, ownedCount: count });
    }
  }

  const filteredChestEntries =
    chestFilter === 'all'
      ? chestAvailableEntries
      : chestAvailableEntries.filter((e) => e.slot === chestFilter);

  const allyEquippedEntries: Array<{
    slot: GearSlot;
    itemId: string;
    ownerId: string;
    ownerName: string;
  }> = [];
  if (activeInventoryHero) {
    for (const ally of run.reserveSquad) {
      if (ally.draftId === activeInventoryHero.draftId) continue;
      const ownerShort = ally.label.split(',')[0];
      allyEquippedEntries.push({ slot: 'mainHand', itemId: ally.loadout.mainHand, ownerId: ally.draftId, ownerName: ownerShort });
      if (ally.loadout.offHand !== 'none') {
        allyEquippedEntries.push({ slot: 'offHand', itemId: ally.loadout.offHand, ownerId: ally.draftId, ownerName: ownerShort });
      }
      allyEquippedEntries.push({ slot: 'armor', itemId: ally.loadout.armor, ownerId: ally.draftId, ownerName: ownerShort });
      if (ally.loadout.ring !== 'none') {
        allyEquippedEntries.push({ slot: 'ring', itemId: ally.loadout.ring, ownerId: ally.draftId, ownerName: ownerShort });
      }
      if (ally.loadout.amulet !== 'none') {
        allyEquippedEntries.push({ slot: 'amulet', itemId: ally.loadout.amulet, ownerId: ally.draftId, ownerName: ownerShort });
      }
    }
  }
  const filteredAllyEntries =
    chestFilter === 'all'
      ? allyEquippedEntries
      : allyEquippedEntries.filter((e) => e.slot === chestFilter);

  return (
    <div className="pointer-events-auto fixed inset-0 z-20 flex flex-col bg-[#0c0b0e]">
      {/* Top Strategic Bar */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#4a3723] bg-[#16120e] px-4 sm:px-6 py-3 shadow-lg">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-amber-500/45 bg-amber-500/15 text-amber-300">
            <Compass className="w-5 h-5" />
          </div>
          <div>
            <h1 className="font-display text-base sm:text-lg font-bold tracking-wider text-[#f7f1e3]">
              ATO 1 · CAMPANHA DOS 4 BIOMAS
            </h1>
            <p className="text-xs text-[#b7ab98]">
              Distritos: {run.clearedDistrictsCount}/4 · Nível Global {run.globalTier}/4 · Arenas: {run.act1Stats.arenasCompleted}/{TOTAL_ACT1_COMBATS} · Reserva: {run.reserveSquad.length} heróis · Deslocados: {healthyDeployedCount}/4 · Glória: {run.act1Stats.gloryAwarded} Frag.
            </p>
          </div>
        </div>

        {/* Economy Badges + Actions */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 rounded-md border border-amber-500/40 bg-amber-950/35 px-2.5 py-1.5 font-mono text-xs font-bold text-amber-200 tabular-nums">
            <Coins className="w-3.5 h-3.5 text-amber-400" />
            {run.gold} Ouro
          </div>
          <div className="flex items-center gap-1.5 rounded-md border border-emerald-500/40 bg-emerald-950/30 px-2.5 py-1.5 font-mono text-xs font-bold text-emerald-200 tabular-nums">
            <FlaskConical className="w-3.5 h-3.5 text-emerald-400" />
            {run.potions} Poção · {run.antidotes} Antídoto
          </div>

          {run.stageRestUnlocked ? (
            <button
              onClick={() => setTab('camp')}
              className="rounded-md border border-emerald-500/50 bg-emerald-950/45 px-2.5 py-1.5 text-xs font-bold text-emerald-200 hover:bg-emerald-900/50 transition cursor-pointer whitespace-nowrap shrink-0"
            >
              Fogueira de Descanso Aberta
            </button>
          ) : run.stageMarketUnlocked ? (
            <button
              onClick={() => setTab('market')}
              className="rounded-md border border-amber-500/50 bg-amber-950/45 px-2.5 py-1.5 text-xs font-bold text-amber-200 hover:bg-amber-900/50 transition cursor-pointer whitespace-nowrap shrink-0"
            >
              Mercador de Campo Aberto
            </button>
          ) : !run.lockedDistrictId && run.campActionAvailable ? (
            <button
              onClick={() => setTab('camp')}
              className="rounded-md border border-sky-500/45 bg-sky-950/40 px-2.5 py-1.5 text-xs font-bold text-sky-200 hover:bg-sky-900/50 transition cursor-pointer whitespace-nowrap shrink-0"
            >
              Ação de Acampamento Disponível
            </button>
          ) : null}

          <button
            onClick={onToggleMute}
            title={muted ? 'Ativar Sons' : 'Silenciar'}
            className="rounded-lg border border-[#4a3723] bg-[#1e1813] p-1.5 text-[#e7ded0] hover:bg-[#29211a] transition cursor-pointer shrink-0"
          >
            {muted ? (
              <VolumeX className="w-4 h-4 text-rose-400" />
            ) : (
              <Volume2 className="w-4 h-4 text-emerald-400" />
            )}
          </button>

          <button
            onClick={onReturnToMenu}
            className="flex items-center gap-1.5 rounded-lg border border-[#4a3723] bg-[#1e1813] px-3 py-1.5 text-xs font-semibold text-[#e7ded0] hover:bg-[#29211a] transition cursor-pointer whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5 text-amber-400" />
            Menu
          </button>

          <button
            onClick={onAbandonRun}
            title="Abandonar Run atual"
            className="flex items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-950/30 px-2.5 py-1.5 text-xs font-semibold text-rose-300 hover:bg-rose-900/40 transition cursor-pointer whitespace-nowrap shrink-0"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Abandonar
          </button>
        </div>
      </header>

      {/* Navigation Tabs */}
      <nav className="flex flex-wrap items-center gap-2 border-b border-[#36281b] bg-[#120f0c] px-4 sm:px-6 py-2.5">
        <button
          onClick={() => setTab('districts')}
          className={`flex items-center gap-2 rounded-lg border px-4 py-2 text-xs font-bold transition cursor-pointer whitespace-nowrap shrink-0 ${
            tab === 'districts'
              ? 'border-amber-500 bg-amber-600 text-[#140e09]'
              : 'border-[#3a2b1d] bg-[#18130f] text-[#d6cbb8] hover:border-amber-600/50'
          }`}
        >
          <MapPin className="w-4 h-4" />
          Mapa dos 4 Distritos
        </button>

        <button
          onClick={() => setTab('camp')}
          className={`flex items-center gap-2 rounded-lg border px-4 py-2 text-xs font-bold transition cursor-pointer whitespace-nowrap shrink-0 ${
            tab === 'camp'
              ? 'border-amber-500 bg-amber-600 text-[#140e09]'
              : 'border-[#3a2b1d] bg-[#18130f] text-[#d6cbb8] hover:border-amber-600/50'
          }`}
        >
          <Users className="w-4 h-4" />
          Acampamento &amp; Reserva ({run.reserveSquad.length})
          {pendingBranches.length > 0 && (
            <span className="rounded bg-amber-400 px-1.5 py-0.5 font-mono text-[10px] text-[#140e09]">
              {pendingBranches.length} Esp.
            </span>
          )}
        </button>

        <button
          onClick={() => setTab('inventory')}
          className={`flex items-center gap-2 rounded-lg border px-4 py-2 text-xs font-bold transition cursor-pointer whitespace-nowrap shrink-0 ${
            tab === 'inventory'
              ? 'border-amber-500 bg-amber-600 text-[#140e09]'
              : 'border-[#3a2b1d] bg-[#18130f] text-[#d6cbb8] hover:border-amber-600/50'
          }`}
        >
          <Archive className="w-4 h-4" />
          Inventário &amp; Baú ({chestAvailableEntries.reduce((s, e) => s + e.availableCount, 0)})
        </button>

        <button
          onClick={() => setTab('market')}
          className={`flex items-center gap-2 rounded-lg border px-4 py-2 text-xs font-bold transition cursor-pointer whitespace-nowrap shrink-0 ${
            tab === 'market'
              ? 'border-amber-500 bg-amber-600 text-[#140e09]'
              : 'border-[#3a2b1d] bg-[#18130f] text-[#d6cbb8] hover:border-amber-600/50'
          }`}
        >
          <Store className="w-4 h-4" />
          Ferreiro &amp; Mercado Local
        </button>
      </nav>

      {/* Main Content */}
      <main className="flex-1 overflow-y-auto tactical-scroll p-4 sm:p-6">
        <div className="mx-auto max-w-7xl space-y-5">
          {!anyHealthyHero && (
            <div className="rounded-xl border border-rose-500/55 bg-rose-950/35 p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 text-xs text-rose-200">
                <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0" />
                <span>
                  Todos os heróis da sua Reserva estão <strong>Exaustos (1 PV)</strong>! Realize um <strong>Descanso Curto</strong> ou use uma Poção de Cura no Acampamento antes de iniciar uma missão.
                </span>
              </div>
              <button
                onClick={() => setTab('camp')}
                className="rounded-lg bg-rose-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-rose-500 transition cursor-pointer whitespace-nowrap shrink-0"
              >
                Ir ao Acampamento
              </button>
            </div>
          )}

          {/* TAB 1: 4 BIOME DISTRICTS (LOCKED 1-AT-A-TIME, 10 STAGES) */}
          {tab === 'districts' && (
            <div className="space-y-4">
              <div className="rounded-xl border border-[#3a2b1d] bg-[#15110d] p-3.5 text-xs text-[#b7ab98] flex flex-wrap items-center justify-between gap-2">
                <span>
                  {run.lockedDistrictId ? (
                    <>
                      Expedição ativa em{' '}
                      <strong className="text-amber-300">
                        {run.districts[run.lockedDistrictId].name}
                      </strong>
                      . Conclua os 10 Atos e derrote o Mini-Chefe para liberar e fortalecer os demais distritos.
                    </>
                  ) : (
                    <>
                      Escolha <strong className="text-amber-300">1 Distrito por vez</strong> para explorar (10 Atos até o Mini-Chefe). Ao concluir um distrito, os restantes sobem de dificuldade (<strong className="text-amber-300">Nível Global {run.globalTier}/4</strong>).
                    </>
                  )}
                </span>
                <span className="font-mono text-amber-300 font-bold tabular-nums">
                  {run.clearedDistrictsCount}/4 Distritos · {run.act1Stats.arenasCompleted}/{TOTAL_ACT1_COMBATS} Arenas
                </span>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {districtOrderList.map((dId) => {
                  const district = run.districts[dId];
                  const isLockedByOther = Boolean(
                    run.lockedDistrictId && run.lockedDistrictId !== dId && !district.completed,
                  );
                  const isActiveLocked = run.lockedDistrictId === dId && !district.completed;
                  const curStage = !district.completed
                    ? district.stages[district.currentStageIndex]
                    : null;
                  const curCard =
                    curStage && (curStage.kind === 'combat' || curStage.kind === 'boss')
                      ? curStage.arena ?? null
                      : null;
                  const curEvent =
                    curStage && curStage.kind === 'event' && curStage.eventId
                      ? BIOME_EVENTS[curStage.eventId]
                      : null;
                  const stageProgressCount = district.completed
                    ? 10
                    : Math.min(10, district.currentStageIndex + 1);
                  const progressPct = Math.round(
                    ((district.completed ? 10 : district.currentStageIndex) / 10) * 100,
                  );
                  const elemMeta = ELEMENT_META[district.biomeElement];

                  return (
                    <div
                      key={dId}
                      className={`flex flex-col justify-between rounded-xl border p-4 space-y-4 ${
                        district.completed
                          ? 'border-emerald-600/45 bg-[#121914]'
                          : isLockedByOther
                            ? 'border-[#2f2318] bg-[#120f0c] opacity-75'
                            : isActiveLocked
                              ? 'border-amber-500/70 bg-[#1a140e] shadow-lg'
                              : 'border-[#4a3723] bg-[#17130f]'
                      }`}
                    >
                      <div className="space-y-3">
                        {/* District Header */}
                        <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[#2e2217] pb-3">
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <h2 className="font-display text-base font-bold text-[#f7f1e3]">
                                {district.name}
                              </h2>
                              {district.completed && (
                                <span className="rounded border border-emerald-500/50 bg-emerald-950/50 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                                  CONQUISTADO
                                </span>
                              )}
                              {isActiveLocked && (
                                <span className="rounded border border-amber-500/55 bg-amber-950/50 px-2 py-0.5 text-[10px] font-bold text-amber-300">
                                  EM EXPEDIÇÃO
                                </span>
                              )}
                              {isLockedByOther && (
                                <span className="flex items-center gap-1 rounded border border-[#4a3723] bg-[#1c1611] px-2 py-0.5 text-[10px] font-bold text-[#9f917c]">
                                  <Lock className="w-3 h-3" />
                                  BLOQUEADO
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-[#b7ab98] mt-0.5">
                              {district.subtitle}
                            </p>
                          </div>

                          <div className="text-right shrink-0">
                            <div className="font-mono text-xs font-bold text-amber-300 tabular-nums">
                              Ato {stageProgressCount}/10 · Tier {run.globalTier}/4
                            </div>
                            <div className="mt-1 h-1.5 w-28 rounded-sm bg-[#271d14] overflow-hidden">
                              <div
                                className={`h-full transition-all ${
                                  district.completed ? 'bg-emerald-500' : 'bg-amber-400'
                                }`}
                                style={{ width: `${progressPct}%` }}
                              />
                            </div>
                          </div>
                        </div>

                        {/* Biome & Climate Tags */}
                        <div className="flex flex-wrap gap-1.5 text-[10px] font-mono font-bold">
                          <span
                            className="rounded border px-2 py-0.5 bg-[#110d0a]"
                            style={{ borderColor: `${elemMeta.colorHex}66`, color: elemMeta.colorHex }}
                          >
                            Bioma: {district.biomeElement}
                          </span>
                          <span className="rounded border border-sky-500/40 bg-sky-950/30 px-2 py-0.5 text-sky-200">
                            Clima: {WEATHER_META[district.weather].name}
                          </span>
                          <span className="rounded border border-[#4a3723] bg-[#14100d] px-2 py-0.5 text-[#d6cbb8]">
                            Fraqueza: {district.weakTo}
                          </span>
                          {!district.completed && run.globalTier > 1 && (
                            <span className="rounded border border-rose-500/45 bg-rose-950/30 px-2 py-0.5 text-rose-200">
                              Escala Tier {run.globalTier} (+{run.globalTier === 2 ? '15% PV / +2 RD' : run.globalTier === 3 ? '35% PV / +4 RD' : '50% PV / +6 RD'})
                            </span>
                          )}
                        </div>

                        <p className="text-xs text-[#d6cbb8] leading-relaxed">
                          {district.themeDesc}
                        </p>

                        {/* 10-Stage Sequential Track */}
                        <div className="space-y-1.5">
                          <div className="text-[10px] font-bold uppercase tracking-wider text-[#9f917c]">
                            Trilha dos 10 Atos (Descanso &amp; Mercador nos Atos 5–9)
                          </div>
                          <div className="grid grid-cols-5 sm:grid-cols-10 gap-1">
                            {district.stages.map((st, sIdx) => {
                              const isCur = !district.completed && sIdx === district.currentStageIndex;
                              const isDone = district.completed || st.resolved;
                              const shortLabel =
                                st.kind === 'boss'
                                  ? 'BOSS'
                                  : st.kind === 'event'
                                    ? 'EV'
                                    : st.kind === 'rest'
                                      ? 'DESC'
                                      : st.kind === 'market'
                                        ? 'MERC'
                                        : `A${st.combatThreat ?? 1}`;

                              return (
                                <div
                                  key={st.id}
                                  title={`${st.stageNumber}. ${st.title} (${st.subtitle})`}
                                  className={`rounded border px-1 py-1 text-center font-mono text-[9px] font-bold leading-tight ${
                                    isDone
                                      ? 'border-emerald-600/50 bg-emerald-950/40 text-emerald-300'
                                      : isCur
                                        ? st.kind === 'boss'
                                          ? 'border-rose-400 bg-rose-950/55 text-rose-200'
                                          : 'border-amber-400 bg-amber-950/55 text-amber-200'
                                        : 'border-[#2f2318] bg-[#100d0a] text-[#7b6e5c]'
                                  }`}
                                >
                                  <div>{st.stageNumber}</div>
                                  <div className="truncate">{isDone ? '✓' : shortLabel}</div>
                                </div>
                              );
                            })}
                          </div>
                        </div>

                        {/* Current Stage Card */}
                        {district.completed ? (
                          <div className="rounded-lg border border-emerald-600/35 bg-emerald-950/20 p-4 text-center text-xs text-emerald-200">
                            Mini-Chefe derrotado e todos os 10 Atos concluídos!
                          </div>
                        ) : isLockedByOther ? (
                          <div className="rounded-lg border border-[#3a2b1d] bg-[#110d0a] p-4 flex items-center gap-2.5 text-xs text-[#9f917c]">
                            <Lock className="w-4 h-4 text-[#8b7d69] shrink-0" />
                            <span>
                              Distrito trancado durante a expedição em{' '}
                              <strong className="text-[#e7ded0]">
                                {run.districts[run.lockedDistrictId!].name}
                              </strong>
                              . Conclua o distrito atual para liberar este bioma (com dificuldade elevada).
                            </span>
                          </div>
                        ) : curCard && curStage ? (
                          <div className="rounded-lg border border-[#3d2e1f] bg-[#110d0a] p-3.5 space-y-2.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div>
                                <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                                  {curStage.subtitle}
                                </div>
                                <h3 className="font-display text-sm font-bold text-[#f7f1e3]">
                                  {curCard.name}
                                </h3>
                              </div>
                              <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono">
                                <span className="rounded border border-[#4a3723] bg-[#1b1511] px-2 py-0.5 text-[#e7ded0]">
                                  {curCard.mapSize}×{curCard.mapSize}
                                </span>
                                <span className="rounded border border-[#4a3723] bg-[#1b1511] px-2 py-0.5 text-sky-300">
                                  {WEATHER_META[curCard.weather].name}
                                </span>
                                {curCard.rescueHeroReward && (
                                  <span className="rounded border border-emerald-500/45 bg-emerald-950/40 px-2 py-0.5 text-emerald-300 font-bold">
                                    +Resgate Herói
                                  </span>
                                )}
                                {curCard.isBossArena && (
                                  <span className="rounded border border-rose-500/50 bg-rose-950/45 px-2 py-0.5 text-rose-300 font-bold">
                                    MINI-CHEFE
                                  </span>
                                )}
                              </div>
                            </div>

                            <p className="text-xs text-[#b7ab98]">{curCard.description}</p>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px]">
                              <div className="rounded border border-[#2f2317] bg-[#17120e] px-2.5 py-1.5">
                                <div className="font-bold text-[#f4efe6]">Objetivo Principal</div>
                                <div className="text-[#b7ab98]">{curCard.primaryObjective}</div>
                              </div>
                              <div className="rounded border border-amber-600/35 bg-amber-950/20 px-2.5 py-1.5">
                                <div className="font-bold text-amber-300">
                                  Desafio (+{curCard.secondaryGoldBonus} Ouro · +10 Glória)
                                </div>
                                <div className="text-[#d6cbb8]">
                                  {curCard.secondaryChallengeLabel}
                                </div>
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-[#9f917c]">
                              <span>
                                Inimigos:{' '}
                                <strong className="text-[#e7ded0]">
                                  {curCard.enemies.map((e) => e.label).join(', ')}
                                </strong>
                              </span>
                              <span className="font-mono font-bold text-amber-300 tabular-nums">
                                +{curCard.guaranteedGold} Ouro · {curCard.guaranteedLootSlots} Espólio
                              </span>
                            </div>
                          </div>
                        ) : curStage && curStage.kind === 'event' ? (
                          <div className="rounded-lg border border-sky-600/40 bg-[#10151c] p-3.5 space-y-2">
                            <div className="text-[10px] font-bold uppercase tracking-wider text-sky-300">
                              {curStage.subtitle}
                            </div>
                            <h3 className="font-display text-sm font-bold text-[#f7f1e3]">
                              {curStage.title}
                            </h3>
                            <p className="text-xs text-[#b7ab98] leading-relaxed">
                              {curEvent?.narrative ??
                                'Encontro narrativo do bioma com testes de atributo e escolhas táticas.'}
                            </p>
                          </div>
                        ) : curStage && curStage.kind === 'rest' ? (
                          <div className="rounded-lg border border-emerald-600/40 bg-[#101813] p-3.5 space-y-2">
                            <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                              {curStage.subtitle}
                            </div>
                            <h3 className="font-display text-sm font-bold text-[#f7f1e3]">
                              {curStage.title}
                            </h3>
                            <p className="text-xs text-[#b7ab98]">
                              Área segura temporária para Descanso Curto (+50% PV/PM em toda a Reserva) ou Treinamento Focado de um herói antes do Mini-Chefe.
                            </p>
                          </div>
                        ) : curStage && curStage.kind === 'market' ? (
                          <div className="rounded-lg border border-amber-600/45 bg-[#18130d] p-3.5 space-y-2">
                            <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                              {curStage.subtitle}
                            </div>
                            <h3 className="font-display text-sm font-bold text-[#f7f1e3]">
                              {curStage.title}
                            </h3>
                            <p className="text-xs text-[#b7ab98]">
                              Mercador itinerante e forja de campanha: adquira armas, armaduras, tomos, recrute mercenários ou encante armaduras elementais.
                            </p>
                          </div>
                        ) : null}
                      </div>

                      {!district.completed && !isLockedByOther && curStage && (
                        curCard ? (
                          <button
                            onClick={() => onPrepareMission(dId)}
                            disabled={!anyHealthyHero}
                            className={`w-full flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-xs font-bold transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                              curCard.isBossArena
                                ? 'bg-rose-600 text-white hover:bg-rose-500'
                                : 'bg-amber-600 text-[#140e09] hover:bg-amber-500'
                            }`}
                          >
                            {curCard.isBossArena ? (
                              <Skull className="w-4 h-4" />
                            ) : (
                              <Swords className="w-4 h-4" />
                            )}
                            Preparar Implantação (Ato {curStage.stageNumber}/10) — {curCard.name}
                          </button>
                        ) : curStage.kind === 'event' ? (
                          <button
                            onClick={() => handleEnterNonCombatStage(dId, 'event')}
                            className="w-full flex items-center justify-center gap-2 rounded-lg bg-sky-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-sky-500 transition cursor-pointer"
                          >
                            <Sparkles className="w-4 h-4" />
                            Abrir Evento de Bioma (Ato {curStage.stageNumber}/10)
                          </button>
                        ) : curStage.kind === 'rest' ? (
                          <button
                            onClick={() => handleEnterNonCombatStage(dId, 'rest')}
                            className="w-full flex items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-emerald-500 transition cursor-pointer"
                          >
                            <HeartPulse className="w-4 h-4" />
                            Entrar na Fogueira de Descanso (Ato {curStage.stageNumber}/10)
                          </button>
                        ) : (
                          <button
                            onClick={() => handleEnterNonCombatStage(dId, 'market')}
                            className="w-full flex items-center justify-center gap-2 rounded-lg bg-amber-600 px-4 py-2.5 text-xs font-bold text-[#140e09] hover:bg-amber-500 transition cursor-pointer"
                          >
                            <Store className="w-4 h-4" />
                            Visitar Mercador &amp; Ferreiro (Ato {curStage.stageNumber}/10)
                          </button>
                        )
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 2: CAMP & RESERVE */}
          {tab === 'camp' && (
            <div className="space-y-5">
              {/* Camp Action Card */}
              <div className="rounded-xl border border-[#4a3723] bg-[#18130f] p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-display text-sm font-bold tracking-wide text-amber-300">
                      Ação de Acampamento
                    </h2>
                    <p className="text-xs text-[#b7ab98]">
                      {canUseRest
                        ? 'Escolha 1 ação tática: recuperar toda a Reserva (+50% PV/PM) ou treinar um combatente.'
                        : 'O Descanso de Campanha só fica disponível na etapa de Fogueira (Atos 5–9) ou entre distritos concluídos.'}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`rounded border px-2.5 py-1 text-[11px] font-bold ${
                        !canUseRest
                          ? 'border-rose-500/40 bg-rose-950/30 text-rose-300'
                          : run.campActionAvailable
                            ? 'border-emerald-500/45 bg-emerald-950/35 text-emerald-300'
                            : 'border-[#3a2b1d] bg-[#110d0a] text-[#8b7d69]'
                      }`}
                    >
                      {!canUseRest
                        ? 'Bloqueado no Distrito'
                        : run.campActionAvailable
                          ? '1 Ação Disponível'
                          : 'Já utilizada'}
                    </span>

                    {run.stageRestUnlocked && (
                      <button
                        onClick={() => {
                          onFinishStageRest();
                          setTab('districts');
                        }}
                        className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-500 transition cursor-pointer whitespace-nowrap shrink-0"
                      >
                        Concluir Descanso &amp; Avançar Ato
                      </button>
                    )}
                  </div>
                </div>

                {!canUseRest ? (
                  <div className="rounded-lg border border-[#3a2b1d] bg-[#110d0a] p-3 text-xs text-[#9f917c] flex items-center gap-2">
                    <Lock className="w-4 h-4 text-[#8b7d69] shrink-0" />
                    <span>
                      Marcha em andamento no distrito. Você ainda pode gerenciar escalação, usar poções/tomos e trocar equipamentos livremente, mas a fogueira de descanso aguarda a etapa própria nos Atos 5–9.
                    </span>
                  </div>
                ) : (
                  run.campActionAvailable && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <button
                        onClick={onCampRest}
                        className="flex flex-col items-start gap-1 rounded-lg border border-emerald-600/45 bg-emerald-950/25 p-3.5 text-left hover:bg-emerald-950/40 transition cursor-pointer"
                      >
                        <div className="flex items-center gap-2 text-xs font-bold text-emerald-300">
                          <HeartPulse className="w-4 h-4" />
                          Descanso Curto (Toda a Reserva)
                        </div>
                        <p className="text-xs text-[#d6cbb8]">
                          Restaura +50% de PV e PM de todos os heróis da Reserva e remove a condição Exausto.
                        </p>
                      </button>

                      <div className="rounded-lg border border-sky-600/45 bg-sky-950/20 p-3.5 space-y-2">
                        <div className="flex items-center gap-2 text-xs font-bold text-sky-300">
                          <Swords className="w-4 h-4" />
                          Treinamento Focado (+XP de Combate em 1 Herói)
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {run.reserveSquad.map((h) => (
                            <button
                              key={h.draftId}
                              onClick={() => onCampTrain(h.draftId)}
                              className="rounded border border-sky-500/45 bg-[#121922] px-2.5 py-1 text-[11px] font-semibold text-sky-200 hover:bg-sky-900/45 transition cursor-pointer whitespace-nowrap shrink-0"
                            >
                              Treinar {h.label.split(',')[0]}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>
                  )
                )}
              </div>

              {/* Pending Lv3 Branch Choices */}
              {pendingBranches.length > 0 && (
                <div className="rounded-xl border border-amber-500/55 bg-[#201811] p-4 space-y-3">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-300">
                    <Sparkles className="w-4 h-4 shrink-0" />
                    Especializações de Nível 3 Pendentes
                  </div>
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                    {pendingBranches.map((pb) => {
                      const catDef = PROFICIENCY_CATEGORIES[pb.category];
                      return (
                        <div
                          key={`${pb.draftId}_${pb.category}`}
                          className="rounded-lg border border-[#4a3723] bg-[#14100d] p-3 space-y-2"
                        >
                          <div className="text-xs font-bold text-[#f7f1e3]">
                            {pb.heroName} — {catDef.name} (Nv {pb.level})
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {([catDef.branchA, catDef.branchB] as const).map((br) => (
                              <button
                                key={br.id}
                                onClick={() => onChooseBranch(pb.draftId, pb.category, br.id)}
                                className="rounded border border-[#4d3b27] bg-[#1b1511] p-2.5 text-left hover:border-amber-400 transition cursor-pointer space-y-1"
                              >
                                <div className="text-xs font-bold text-amber-300">
                                  Ramo {br.id}: {br.name}
                                </div>
                                <div className="text-[11px] text-[#e7ded0]">
                                  {br.level3Skill.name}
                                </div>
                                <div className="text-[10px] text-emerald-300">
                                  Nv 4: {br.level4PassiveName}
                                </div>
                              </button>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Tomes Inventory */}
              {availableTomes.length > 0 && (
                <div className="rounded-xl border border-[#4a3723] bg-[#17120e] p-4 space-y-2.5">
                  <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-sky-300">
                    <BookOpen className="w-4 h-4 shrink-0" />
                    Tomos de Treinamento no Baú (+1 Nível Imediato)
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                    {availableTomes.map(([cat, count]) => (
                      <div
                        key={cat}
                        className="rounded-lg border border-[#3a2b1d] bg-[#110d0a] p-3 space-y-2"
                      >
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-bold text-[#f4efe6]">
                            Tomo de {PROFICIENCY_CATEGORIES[cat].shortName}
                          </span>
                          <span className="font-mono font-bold text-amber-300">
                            {count}x
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {run.reserveSquad.map((hero) => {
                            const prog = hero.proficiencies[cat] ?? { level: 1, xp: 1 };
                            return (
                              <button
                                key={hero.draftId}
                                disabled={prog.level >= 5}
                                onClick={() => onUseTome(hero.draftId, cat)}
                                className="rounded border border-sky-500/45 bg-sky-950/35 px-2.5 py-1 text-[11px] font-semibold text-sky-200 hover:bg-sky-900/50 disabled:opacity-35 transition cursor-pointer disabled:cursor-not-allowed whitespace-nowrap shrink-0"
                              >
                                {hero.label.split(',')[0]} (Nv {prog.level})
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Reserve Squad Roster & Chest Loadout Management */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {run.reserveSquad.map((hero) => {
                  const isDeployed = run.deployedIds.includes(hero.draftId);
                  const derived = computeDerivedUnitStats(
                    hero.aptitude,
                    hero.race,
                    hero.loadout,
                    hero.humanBonusAttrs,
                    hero.baseAttributesOverride,
                    sanctuary,
                  );
                  const curHp = hero.exhausted ? 1 : hero.startingHp ?? derived.maxHp;
                  const curPm = hero.startingPm ?? derived.maxPm;
                  const raceDef = RACE_DEFINITIONS[hero.race];
                  const imbuedElem = run.imbuedMainHands[hero.loadout.mainHand];
                  const lv4Passives = getActiveLevel4Passives(
                    PROFICIENCY_ORDER,
                    hero.proficiencies,
                  );

                  return (
                    <div
                      key={hero.draftId}
                      className={`rounded-xl border p-4 space-y-3 ${
                        hero.exhausted
                          ? 'border-rose-600/50 bg-[#1a1112]'
                          : isDeployed
                            ? 'border-sky-500/50 bg-[#13181f]'
                            : 'border-[#3a2b1d] bg-[#16120e]'
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[#2e2217] pb-2.5">
                        <div className="flex items-center gap-2.5">
                          <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#4a3723] bg-[#100d0a] text-amber-300">
                            <AptitudeIcon aptitude={hero.aptitude ?? 'balanced'} className="w-4 h-4" />
                          </div>
                          <div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-display text-sm font-bold text-[#f7f1e3]">
                                {hero.label}
                              </span>
                              {hero.isRareAptitude && (
                                <span className="rounded border border-amber-500/45 bg-amber-950/40 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                                  Aptidão Rara +40% XP
                                </span>
                              )}
                              {hero.exhausted && (
                                <span className="rounded border border-rose-500/50 bg-rose-950/50 px-1.5 py-0.5 text-[10px] font-bold text-rose-300">
                                  EXAUSTO
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-[#b7ab98]">
                              {raceDef.name} · {hero.element} · PV {curHp}/{derived.maxHp} · PM {curPm}/{derived.maxPm} · RD {derived.physicalRd}/{derived.magicRd} · ESQ {derived.baseFlee}
                            </div>
                            <div className="font-mono text-[10px] text-[#cbbfa9] tabular-nums mt-0.5">
                              FOR {derived.attributes.FOR} · DEX {derived.attributes.DEX} · AGI {derived.attributes.AGI} · INT {derived.attributes.INT} · VIG {derived.attributes.VIG}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5">
                          {(hero.exhausted || curHp < derived.maxHp) && run.potions > 0 && (
                            <button
                              onClick={() => onUsePotionOutside(hero.draftId)}
                              className="rounded border border-emerald-500/45 bg-emerald-950/35 px-2.5 py-1 text-[11px] font-bold text-emerald-300 hover:bg-emerald-900/45 transition cursor-pointer whitespace-nowrap shrink-0"
                            >
                              Poção (+36 PV)
                            </button>
                          )}
                          <button
                            onClick={() => onToggleDeployHero(hero.draftId)}
                            disabled={hero.exhausted || (!isDeployed && healthyDeployedCount >= 4)}
                            className={`rounded-md border px-2.5 py-1 text-[11px] font-bold transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap shrink-0 ${
                              isDeployed
                                ? 'border-sky-400 bg-sky-600/25 text-sky-200 hover:bg-sky-600/35'
                                : 'border-[#4a3723] bg-[#211a14] text-[#d6cbb8] hover:border-amber-500/60'
                            }`}
                          >
                            {isDeployed ? 'Escalado (Ativo)' : 'Na Reserva'}
                          </button>
                        </div>
                      </div>

                      {/* Compact Equipped Summary + Open Inventory Button */}
                      <div className="rounded-lg border border-[#2f2318] bg-[#110d0a] p-3 space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                            Equipamento Atual
                          </span>
                          <button
                            onClick={() => {
                              setSelectedHeroId(hero.draftId);
                              setTab('inventory');
                            }}
                            className="flex items-center gap-1 rounded border border-amber-500/45 bg-[#221a12] px-2.5 py-1 text-[11px] font-bold text-amber-200 hover:bg-[#2f2419] transition cursor-pointer whitespace-nowrap shrink-0"
                          >
                            <Archive className="w-3 h-3" />
                            Abrir no Inventário &amp; Baú
                          </button>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px] text-[#d6cbb8]">
                          <div>
                            <span className="text-[#8b7d69]">Principal:</span>{' '}
                            <span className="font-semibold text-[#f4efe6]">
                              {MAIN_HAND_WEAPONS[hero.loadout.mainHand].name}
                            </span>
                            {imbuedElem ? ` [${imbuedElem}]` : ''}
                          </div>
                          <div>
                            <span className="text-[#8b7d69]">Secundária:</span>{' '}
                            <span className="font-semibold text-[#f4efe6]">
                              {OFF_HAND_ITEMS[hero.loadout.offHand].name}
                            </span>
                          </div>
                          <div>
                            <span className="text-[#8b7d69]">Armadura:</span>{' '}
                            <span className="font-semibold text-[#f4efe6]">
                              {ARMORS[hero.loadout.armor].name}
                            </span>
                            {run.imbuedArmors?.[hero.loadout.armor]
                              ? ` [${run.imbuedArmors[hero.loadout.armor]}]`
                              : ' [Neutro]'}
                          </div>
                          <div>
                            <span className="text-[#8b7d69]">Acessórios:</span>{' '}
                            <span className="font-semibold text-[#f4efe6]">
                              {[
                                hero.loadout.ring !== 'none' ? RINGS[hero.loadout.ring].name : null,
                                hero.loadout.amulet !== 'none'
                                  ? AMULETS[hero.loadout.amulet].name
                                  : null,
                              ]
                                .filter(Boolean)
                                .join(' · ') || 'Nenhum'}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Available Skills / Spells / Actions */}
                      <div className="space-y-1.5">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-sky-300">
                          Habilidades, Magias &amp; Ações Disponíveis
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {getUnitSkills('combatant', undefined, hero)
                            .filter((sk) => sk.id !== 'dodge')
                            .map((sk) => (
                              <span
                                key={sk.id}
                                title={sk.description}
                                className="rounded border border-[#3a2b1d] bg-[#100d0a] px-2 py-0.5 text-[11px] text-[#e7ded0]"
                              >
                                <span className="font-semibold text-amber-200">{sk.name}</span>{' '}
                                <span className="font-mono text-[10px] text-[#9f917c]">
                                  ({sk.paCost}PA{sk.pmCost > 0 ? `·${sk.pmCost}PM` : ''})
                                </span>
                              </span>
                            ))}
                        </div>
                      </div>

                      {/* Proficiency Level Chips */}
                      <div className="flex flex-wrap gap-1.5 pt-1 text-[10px] font-mono">
                        {PROFICIENCY_ORDER.map((catId) => {
                          const p = hero.proficiencies[catId];
                          if (!p || p.level <= 1) return null;
                          return (
                            <span
                              key={catId}
                              className="rounded border border-amber-500/35 bg-[#110d0a] px-2 py-0.5 text-amber-300"
                            >
                              {PROFICIENCY_CATEGORIES[catId].shortName}: Nv {p.level}
                              {p.branch ? `(${p.branch})` : ''}
                            </span>
                          );
                        })}
                        {lv4Passives.map((p) => (
                          <span
                            key={p.id}
                            className="rounded border border-emerald-500/40 bg-emerald-950/30 px-2 py-0.5 text-emerald-300"
                          >
                            ★ {p.name}
                          </span>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 3: CLASSIC RPG INVENTORY (EQUIPPED SLOTS LEFT + CHEST RIGHT) */}
          {tab === 'inventory' && activeInventoryHero && (
            <div className="space-y-4">
              {/* Hero Selector Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#3a2b1d] bg-[#15110d] p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#9f917c] mr-1">
                    Personagem:
                  </span>
                  {run.reserveSquad.map((hero) => {
                    const active = hero.draftId === activeInventoryHero.draftId;
                    return (
                      <button
                        key={hero.draftId}
                        onClick={() => setSelectedHeroId(hero.draftId)}
                        className={`flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-bold transition cursor-pointer whitespace-nowrap shrink-0 ${
                          active
                            ? 'border-amber-500 bg-amber-600 text-[#140e09]'
                            : 'border-[#3a2b1d] bg-[#100d0a] text-[#d6cbb8] hover:border-amber-500/50'
                        }`}
                      >
                        <AptitudeIcon
                          aptitude={hero.aptitude ?? 'balanced'}
                          className="w-3.5 h-3.5"
                        />
                        {hero.label.split(',')[0]}
                      </button>
                    );
                  })}
                </div>
                <span className="text-[11px] text-[#b7ab98]">
                  Esquerda: Equipado no Herói · Direita: Baú da Companhia (clique para equipar ou trocar)
                </span>
              </div>

              {(() => {
                const hero = activeInventoryHero;
                const derived = computeDerivedUnitStats(
                  hero.aptitude,
                  hero.race,
                  hero.loadout,
                  hero.humanBonusAttrs,
                  hero.baseAttributesOverride,
                  sanctuary,
                );
                const curHp = hero.exhausted ? 1 : hero.startingHp ?? derived.maxHp;
                const curPm = hero.startingPm ?? derived.maxPm;
                const isTwoHanded = MAIN_HAND_WEAPONS[hero.loadout.mainHand].hands === 2;
                const heroSkills = getUnitSkills('combatant', undefined, hero).filter(
                  (s) => s.id !== 'dodge',
                );

                const equippedSlots: Array<{
                  slot: GearSlot;
                  itemId: string;
                  canUnequip: boolean;
                  blockedByTwoHand?: boolean;
                }> = [
                  { slot: 'mainHand', itemId: hero.loadout.mainHand, canUnequip: false },
                  {
                    slot: 'offHand',
                    itemId: hero.loadout.offHand,
                    canUnequip: hero.loadout.offHand !== 'none',
                    blockedByTwoHand: isTwoHanded,
                  },
                  { slot: 'armor', itemId: hero.loadout.armor, canUnequip: false },
                  {
                    slot: 'ring',
                    itemId: hero.loadout.ring,
                    canUnequip: hero.loadout.ring !== 'none',
                  },
                  {
                    slot: 'amulet',
                    itemId: hero.loadout.amulet,
                    canUnequip: hero.loadout.amulet !== 'none',
                  },
                ];

                return (
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                    {/* LEFT COLUMN: HERO'S 5 EQUIPPED SLOTS & DERIVED STATS */}
                    <div className="lg:col-span-6 rounded-xl border border-[#4a3723] bg-[#16120e] p-4 space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#2e2217] pb-3">
                        <div>
                          <h2 className="font-display text-base font-bold text-[#f7f1e3]">
                            {hero.label}
                          </h2>
                          <p className="text-xs text-[#b7ab98]">
                            {RACE_DEFINITIONS[hero.race].name} · {APTITUDE_DEFINITIONS[hero.aptitude ?? 'balanced'].name} · {hero.element}
                          </p>
                          <p className="font-mono text-[10px] text-[#cbbfa9] tabular-nums mt-0.5">
                            FOR {derived.attributes.FOR} · DEX {derived.attributes.DEX} · AGI {derived.attributes.AGI} · INT {derived.attributes.INT} · VIG {derived.attributes.VIG}
                          </p>
                        </div>
                        <div className="grid grid-cols-4 gap-2 text-center font-mono text-[11px] tabular-nums">
                          <div className="rounded border border-[#3a2b1d] bg-[#100d0a] px-2 py-1">
                            <div className="text-[9px] text-[#8b7d69]">PV</div>
                            <div className="font-bold text-emerald-400">
                              {curHp}/{derived.maxHp}
                            </div>
                          </div>
                          <div className="rounded border border-[#3a2b1d] bg-[#100d0a] px-2 py-1">
                            <div className="text-[9px] text-[#8b7d69]">PM</div>
                            <div className="font-bold text-sky-400">
                              {curPm}/{derived.maxPm}
                            </div>
                          </div>
                          <div className="rounded border border-[#3a2b1d] bg-[#100d0a] px-2 py-1">
                            <div className="text-[9px] text-[#8b7d69]">RD F/M</div>
                            <div className="font-bold text-amber-300">
                              {derived.physicalRd}/{derived.magicRd}
                            </div>
                          </div>
                          <div className="rounded border border-[#3a2b1d] bg-[#100d0a] px-2 py-1">
                            <div className="text-[9px] text-[#8b7d69]">ESQ/DC</div>
                            <div className="font-bold text-cyan-300">
                              +{derived.baseFlee}/{13 + derived.attackDcBonus}
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* 5 Classic Equipment Slots */}
                      <div className="space-y-2.5">
                        <div className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
                          Slots Equipados (5)
                        </div>
                        {equippedSlots.map(({ slot, itemId, canUnequip, blockedByTwoHand }) => {
                          const info = getGearStatMetrics(
                            slot,
                            itemId,
                            slot === 'mainHand'
                              ? run.imbuedMainHands[itemId as MainHandId]
                              : slot === 'armor'
                                ? run.imbuedArmors?.[itemId as ArmorId]
                                : undefined,
                          );
                          const isEmpty = itemId === 'none';

                          return (
                            <div
                              key={slot}
                              className={`rounded-lg border p-3 space-y-1.5 ${
                                isEmpty
                                  ? 'border-[#2f2318] bg-[#110d0a]/70'
                                  : 'border-[#4a3723] bg-[#110d0a]'
                              }`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div>
                                  <div className="flex items-center gap-2">
                                    <span className="text-[10px] font-bold uppercase tracking-wider text-[#9f917c]">
                                      {SLOT_LABELS[slot]}
                                    </span>
                                    <span className="text-[10px] text-[#8b7d69]">
                                      · {info.sublabel}
                                    </span>
                                    {info.rarity === 'rare' && (
                                      <span className="rounded border border-amber-500/45 bg-amber-950/40 px-1.5 py-0.2 text-[9px] font-bold uppercase text-amber-300">
                                        Raro
                                      </span>
                                    )}
                                  </div>
                                  <div
                                    className={`text-sm font-bold mt-0.5 ${
                                      isEmpty ? 'text-[#8b7d69]' : 'text-[#f7f1e3]'
                                    }`}
                                  >
                                    {blockedByTwoHand
                                      ? 'Bloqueado (Arma de 2 Mãos)'
                                      : isEmpty
                                        ? 'Espaço Vazio'
                                        : info.name}
                                  </div>
                                </div>

                                {canUnequip && !blockedByTwoHand && (
                                  <button
                                    onClick={() => onEquipItem(hero.draftId, slot, 'none')}
                                    className="flex items-center gap-1 rounded border border-[#4a3723] bg-[#1b1511] px-2 py-1 text-[11px] font-semibold text-[#d6cbb8] hover:border-rose-500/50 hover:text-rose-200 transition cursor-pointer whitespace-nowrap shrink-0"
                                  >
                                    <X className="w-3 h-3" />
                                    Remover
                                  </button>
                                )}
                              </div>

                              {!blockedByTwoHand && info.stats.length > 0 && (
                                <div className="flex flex-wrap gap-x-2.5 gap-y-1 font-mono text-[11px] text-amber-200 tabular-nums">
                                  {info.stats.map((st, idx) => (
                                    <span key={idx}>{st}</span>
                                  ))}
                                </div>
                              )}
                              {!blockedByTwoHand && isEmpty && (
                                <div className="text-[11px] text-[#8b7d69]">{info.note}</div>
                              )}
                            </div>
                          );
                        })}
                      </div>

                      {/* Available Skills, Spells & Actions */}
                      <div className="border-t border-[#2e2217] pt-3 space-y-2">
                        <div className="text-[11px] font-bold uppercase tracking-wider text-sky-300">
                          Habilidades, Magias &amp; Ações Disponíveis ({heroSkills.length})
                        </div>
                        <div className="space-y-1.5 max-h-64 overflow-y-auto tactical-scroll pr-1">
                          {heroSkills.map((sk) => (
                            <div
                              key={sk.id}
                              className="rounded-lg border border-[#2f2318] bg-[#110d0a] px-3 py-2 text-xs space-y-0.5"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-bold text-[#f4efe6]">{sk.name}</span>
                                <span className="font-mono text-[10px] font-bold text-amber-300 tabular-nums">
                                  {sk.paCost} PA{sk.pmCost > 0 ? ` · ${sk.pmCost} PM` : ''}
                                  {sk.cooldown > 0 ? ` · Rec ${sk.cooldown}t` : ''} · Alc{' '}
                                  {sk.useWeaponRange ? MAIN_HAND_WEAPONS[hero.loadout.mainHand].range : sk.range}
                                </span>
                              </div>
                              <p className="text-[11px] text-[#b7ab98] leading-snug">
                                {sk.description}
                              </p>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* RIGHT COLUMN: COMPANY CHEST (UNEQUIPPED ITEMS + ALLY GEAR SWAP) */}
                    <div className="lg:col-span-6 rounded-xl border border-[#4a3723] bg-[#16120e] p-4 space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#2e2217] pb-3">
                        <div className="flex items-center gap-2">
                          <Archive className="w-4 h-4 text-amber-300" />
                          <h2 className="font-display text-base font-bold text-[#f7f1e3]">
                            Baú da Companhia
                          </h2>
                        </div>
                        <span className="font-mono text-xs text-amber-300 tabular-nums">
                          {chestAvailableEntries.reduce((s, e) => s + e.availableCount, 0)} item(ns) guardados
                        </span>
                      </div>

                      {/* Category Filter */}
                      <div className="flex flex-wrap gap-1.5">
                        {(
                          [
                            ['all', 'Todos'],
                            ['mainHand', 'Mão Principal'],
                            ['offHand', 'Mão Sec.'],
                            ['armor', 'Armadura'],
                            ['ring', 'Anel'],
                            ['amulet', 'Amuleto'],
                          ] as Array<['all' | GearSlot, string]>
                        ).map(([fKey, fLabel]) => (
                          <button
                            key={fKey}
                            onClick={() => setChestFilter(fKey)}
                            className={`rounded-md border px-2.5 py-1 text-[11px] font-bold transition cursor-pointer whitespace-nowrap shrink-0 ${
                              chestFilter === fKey
                                ? 'border-amber-500 bg-amber-600 text-[#140e09]'
                                : 'border-[#3a2b1d] bg-[#110d0a] text-[#d6cbb8] hover:border-amber-500/50'
                            }`}
                          >
                            {fLabel}
                          </button>
                        ))}
                      </div>

                      {/* Unequipped Chest Items */}
                      <div className="space-y-2">
                        <div className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
                          Itens Guardados no Baú (Prontos para Equipar)
                        </div>
                        {filteredChestEntries.length === 0 ? (
                          <div className="rounded-lg border border-[#2f2318] bg-[#110d0a] p-4 text-center text-xs text-[#8b7d69]">
                            Nenhum item disponível nesta categoria no baú. Compre novos itens no Mercado ou saqueie arenas!
                          </div>
                        ) : (
                          <div className="space-y-2 max-h-80 overflow-y-auto tactical-scroll pr-1">
                            {filteredChestEntries.map((entry) => {
                              const info = getGearStatMetrics(
                                entry.slot,
                                entry.itemId,
                                entry.slot === 'mainHand'
                                  ? run.imbuedMainHands[entry.itemId as MainHandId]
                                  : entry.slot === 'armor'
                                    ? run.imbuedArmors?.[entry.itemId as ArmorId]
                                    : undefined,
                              );
                              const blockedOffHand = entry.slot === 'offHand' && isTwoHanded;

                              return (
                                <div
                                  key={`${entry.slot}_${entry.itemId}`}
                                  className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#3a2b1d] bg-[#110d0a] p-3"
                                >
                                  <div className="space-y-1 min-w-0 flex-1">
                                    <div className="flex flex-wrap items-center gap-2">
                                      <span className="text-xs font-bold text-[#f7f1e3]">
                                        {info.name}
                                      </span>
                                      <span className="font-mono text-[10px] font-bold text-amber-300 tabular-nums">
                                        ×{entry.availableCount}
                                      </span>
                                      <span className="text-[10px] text-[#9f917c]">
                                        {SLOT_LABELS[entry.slot]} · {info.sublabel}
                                      </span>
                                      {info.rarity === 'rare' && (
                                        <span className="rounded border border-amber-500/45 bg-amber-950/40 px-1.5 py-0.2 text-[9px] font-bold uppercase text-amber-300">
                                          Raro
                                        </span>
                                      )}
                                    </div>
                                    <div className="flex flex-wrap gap-x-2.5 gap-y-0.5 font-mono text-[11px] text-[#d6cbb8] tabular-nums">
                                      {info.stats.map((st, idx) => (
                                        <span key={idx}>{st}</span>
                                      ))}
                                    </div>
                                  </div>

                                  <button
                                    disabled={blockedOffHand}
                                    title={
                                      blockedOffHand
                                        ? 'Desequipe a arma de 2 Mãos antes de equipar item secundário'
                                        : `Equipar em ${hero.label.split(',')[0]}`
                                    }
                                    onClick={() =>
                                      onEquipItem(hero.draftId, entry.slot, entry.itemId)
                                    }
                                    className="rounded-md bg-amber-600 px-3 py-1.5 text-xs font-bold text-[#140e09] hover:bg-amber-500 disabled:opacity-35 transition cursor-pointer disabled:cursor-not-allowed whitespace-nowrap shrink-0"
                                  >
                                    {blockedOffHand ? 'Requer 1M' : 'Equipar'}
                                  </button>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      {/* Gear Equipped by Allies (Quick Swap) */}
                      {filteredAllyEntries.length > 0 && (
                        <div className="border-t border-[#2e2217] pt-3 space-y-2">
                          <div className="text-[11px] font-bold uppercase tracking-wider text-sky-300">
                            Equipado em Aliados (Troca Rápida)
                          </div>
                          <div className="space-y-2 max-h-60 overflow-y-auto tactical-scroll pr-1">
                            {filteredAllyEntries.map((entry, idx) => {
                              const info = getGearStatMetrics(
                                entry.slot,
                                entry.itemId,
                                entry.slot === 'mainHand'
                                  ? run.imbuedMainHands[entry.itemId as MainHandId]
                                  : undefined,
                              );
                              const blockedOffHand = entry.slot === 'offHand' && isTwoHanded;
                              const alreadyWearing =
                                (entry.slot === 'mainHand' && hero.loadout.mainHand === entry.itemId) ||
                                (entry.slot === 'offHand' && hero.loadout.offHand === entry.itemId) ||
                                (entry.slot === 'armor' && hero.loadout.armor === entry.itemId) ||
                                (entry.slot === 'ring' && hero.loadout.ring === entry.itemId) ||
                                (entry.slot === 'amulet' && hero.loadout.amulet === entry.itemId);

                              return (
                                <div
                                  key={`${entry.ownerId}_${entry.slot}_${idx}`}
                                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#2f2318] bg-[#100d0a] px-3 py-2"
                                >
                                  <div className="space-y-0.5 min-w-0 flex-1">
                                    <div className="flex flex-wrap items-center gap-2 text-xs">
                                      <span className="font-semibold text-[#e7ded0]">
                                        {info.name}
                                      </span>
                                      <span className="text-[10px] text-sky-300">
                                        Em uso por {entry.ownerName}
                                      </span>
                                    </div>
                                    <div className="flex flex-wrap gap-x-2 font-mono text-[10px] text-[#9f917c] tabular-nums">
                                      {info.stats.map((st, sIdx) => (
                                        <span key={sIdx}>{st}</span>
                                      ))}
                                    </div>
                                  </div>

                                  {!alreadyWearing && (
                                    <button
                                      disabled={blockedOffHand}
                                      onClick={() =>
                                        onEquipItem(hero.draftId, entry.slot, entry.itemId)
                                      }
                                      className="flex items-center gap-1 rounded border border-sky-500/45 bg-sky-950/35 px-2.5 py-1 text-[11px] font-bold text-sky-200 hover:bg-sky-900/45 disabled:opacity-35 transition cursor-pointer disabled:cursor-not-allowed whitespace-nowrap shrink-0"
                                    >
                                      <ArrowRightLeft className="w-3 h-3" />
                                      Trocar
                                    </button>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })()}
            </div>
          )}

          {/* TAB 4: BLACKSMITH & LOCAL MARKET */}
          {tab === 'market' && (
            <div className="space-y-5">
              {!canUseMarket ? (
                <div className="rounded-xl border border-[#4a3723] bg-[#17130f] p-6 text-center space-y-3">
                  <div className="flex justify-center">
                    <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-[#4a3723] bg-[#110d0a] text-amber-300">
                      <Lock className="w-6 h-6" />
                    </div>
                  </div>
                  <h2 className="font-display text-base font-bold text-[#f7f1e3]">
                    Mercador &amp; Ferreiro Indisponíveis Durante a Travessia
                  </h2>
                  <p className="mx-auto max-w-xl text-xs text-[#b7ab98] leading-relaxed">
                    Enquanto você estiver comprometido com um distrito, o Comboio de Mercadores só surge em sua etapa própria nos <strong className="text-amber-300">Atos 5–9</strong> (ou livremente após derrotar o Mini-Chefe regional).
                  </p>
                </div>
              ) : (
                <>
                  {run.stageMarketUnlocked && (
                    <div className="rounded-xl border border-amber-500/55 bg-[#201811] p-3.5 flex flex-wrap items-center justify-between gap-3">
                      <div className="text-xs text-[#e7ded0]">
                        <strong className="text-amber-300">Comboio de Mercadores &amp; Ferreiro de Campanha:</strong>{' '}
                        realize compras, encantamentos e vendas antes de seguir para o próximo Ato.
                      </div>
                      <button
                        onClick={() => {
                          onFinishStageMarket();
                          setTab('districts');
                        }}
                        className="rounded-lg bg-amber-600 px-4 py-2 text-xs font-bold text-[#140e09] hover:bg-amber-500 transition cursor-pointer whitespace-nowrap shrink-0"
                      >
                        Encerrar Compras &amp; Avançar Ato
                      </button>
                    </div>
                  )}

                  {/* Ferreiro: Imbuir Arma, Imbuir Armadura & Vender Excedentes */}
                  <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                    <div className="rounded-xl border border-[#4a3723] bg-[#17130f] p-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Hammer className="w-4 h-4 text-amber-300" />
                          <h2 className="font-display text-sm font-bold text-[#f7f1e3]">
                            Encantar Arma
                          </h2>
                        </div>
                        <select
                          value={selectedImbueElem}
                          onChange={(e) => setSelectedImbueElem(e.target.value as ElementType)}
                          className="rounded border border-[#4a3723] bg-[#0f0c0a] px-2.5 py-1 text-xs font-semibold text-amber-200"
                        >
                          {ELEMENT_ORDER.map((el) => (
                            <option key={el} value={el}>
                              {ELEMENT_META[el].label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <p className="text-xs text-[#b7ab98]">
                        Converte habilidades físicas neutras da arma para o elemento escolhido.
                      </p>
                      <div className="space-y-2 max-h-60 overflow-y-auto tactical-scroll">
                        {ownedMainCounts.map(({ id }) => {
                          const def = MAIN_HAND_WEAPONS[id];
                          const cost = def.rarity === 'rare' ? 40 : 28;
                          const curImbue = run.imbuedMainHands[id] ?? 'Neutro';
                          const canPay = run.gold >= cost && curImbue !== selectedImbueElem;
                          return (
                            <div
                              key={id}
                              className="flex items-center justify-between gap-2 rounded-lg border border-[#36281b] bg-[#110d0a] px-3 py-2 text-xs"
                            >
                              <div>
                                <div className="font-bold text-[#f4efe6]">{def.name}</div>
                                <div className="text-[11px] text-[#9f917c]">
                                  Atual:{' '}
                                  <span className="text-amber-300 font-semibold">{curImbue}</span>
                                </div>
                              </div>
                              <button
                                onClick={() => onImbueWeapon(id, selectedImbueElem)}
                                disabled={!canPay}
                                className="rounded border border-amber-500/45 bg-amber-950/35 px-2.5 py-1.5 text-[11px] font-bold text-amber-200 hover:bg-amber-900/45 disabled:opacity-35 transition cursor-pointer disabled:cursor-not-allowed whitespace-nowrap shrink-0"
                              >
                                Imbuir ({cost}G)
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    <div className="rounded-xl border border-[#4a3723] bg-[#17130f] p-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Shield className="w-4 h-4 text-sky-300" />
                          <h2 className="font-display text-sm font-bold text-[#f7f1e3]">
                            Encantar Armadura
                          </h2>
                        </div>
                        <select
                          value={selectedArmorElem}
                          onChange={(e) => setSelectedArmorElem(e.target.value as ElementType)}
                          className="rounded border border-[#4a3723] bg-[#0f0c0a] px-2.5 py-1 text-xs font-semibold text-sky-200"
                        >
                          {ELEMENT_ORDER.map((el) => (
                            <option key={el} value={el}>
                              {ELEMENT_META[el].label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <p className="text-xs text-[#b7ab98]">
                        Altera o elemento defensivo de quem vestir a armadura (única forma de sair de Neutro).
                      </p>
                      <div className="space-y-2 max-h-60 overflow-y-auto tactical-scroll">
                        {ownedArmorCounts.map(({ id }) => {
                          const def = ARMORS[id];
                          const cost = def.physicalRd >= 10 ? 35 : 24;
                          const curElem = run.imbuedArmors?.[id] ?? 'Neutro';
                          const canPay = run.gold >= cost && curElem !== selectedArmorElem;
                          return (
                            <div
                              key={id}
                              className="flex items-center justify-between gap-2 rounded-lg border border-[#36281b] bg-[#110d0a] px-3 py-2 text-xs"
                            >
                              <div>
                                <div className="font-bold text-[#f4efe6]">{def.name}</div>
                                <div className="text-[11px] text-[#9f917c]">
                                  Defesa atual:{' '}
                                  <span className="text-sky-300 font-semibold">{curElem}</span>
                                </div>
                              </div>
                              <button
                                onClick={() => onImbueArmor(id, selectedArmorElem)}
                                disabled={!canPay}
                                className="rounded border border-sky-500/45 bg-sky-950/35 px-2.5 py-1.5 text-[11px] font-bold text-sky-200 hover:bg-sky-900/45 disabled:opacity-35 transition cursor-pointer disabled:cursor-not-allowed whitespace-nowrap shrink-0"
                              >
                                Encantar ({cost}G)
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    <div className="rounded-xl border border-[#4a3723] bg-[#17130f] p-4 space-y-3">
                      <div className="flex items-center gap-2">
                        <Coins className="w-4 h-4 text-amber-300" />
                        <h2 className="font-display text-sm font-bold text-[#f7f1e3]">
                          Vender Excedentes (50% Ouro)
                        </h2>
                      </div>
                      <p className="text-xs text-[#b7ab98]">
                        Itens repetidos ou não equipados no baú podem ser vendidos por Ouro imediato.
                      </p>
                      {sellableItems.length === 0 ? (
                        <div className="rounded-lg border border-[#2e2217] bg-[#110d0a] p-4 text-center text-xs text-[#8b7d69]">
                          Nenhum equipamento excedente no baú no momento.
                        </div>
                      ) : (
                        <div className="space-y-2 max-h-60 overflow-y-auto tactical-scroll">
                          {sellableItems.map((it) => (
                            <div
                              key={`${it.slot}_${it.itemId}`}
                              className="flex items-center justify-between gap-2 rounded-lg border border-[#36281b] bg-[#110d0a] px-3 py-2 text-xs"
                            >
                              <div>
                                <div className="font-bold text-[#f4efe6]">{it.name}</div>
                                <div className="text-[11px] text-[#9f917c]">
                                  Sobressalente no baú: {it.excess}×
                                </div>
                              </div>
                              <button
                                onClick={() => onSellItem(it.slot, it.itemId)}
                                className="rounded border border-emerald-500/45 bg-emerald-950/35 px-2.5 py-1.5 text-[11px] font-bold text-emerald-300 hover:bg-emerald-900/45 transition cursor-pointer whitespace-nowrap shrink-0"
                              >
                                Vender (+{it.value}G)
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Mercado Local */}
                  <div className="rounded-xl border border-[#4a3723] bg-[#17130f] p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Store className="w-4 h-4 text-amber-300" />
                        <h2 className="font-display text-sm font-bold text-[#f7f1e3]">
                          Mercado Local da Expedição
                        </h2>
                      </div>
                      <span className="font-mono text-xs font-bold text-amber-300 tabular-nums">
                        Seu Ouro: {run.gold}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                      {run.marketOffers.map((offer) => {
                        const bought = Boolean(offer.purchased);
                        const canAfford = !bought && run.gold >= offer.price;
                        return (
                          <div
                            key={offer.id}
                            className={`flex flex-col justify-between rounded-lg border p-3.5 space-y-3 ${
                              bought
                                ? 'border-emerald-600/35 bg-[#111713] opacity-65'
                                : 'border-[#3a2b1d] bg-[#110d0a]'
                            }`}
                          >
                            <div className="space-y-1">
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-bold text-[#f7f1e3] flex items-center gap-1.5">
                                  {offer.kind === 'mercenary' ? (
                                    <UserPlus className="w-3.5 h-3.5 text-sky-300 shrink-0" />
                                  ) : offer.kind === 'potion' || offer.kind === 'antidote' ? (
                                    <FlaskConical className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                                  ) : offer.kind === 'tome' ? (
                                    <BookOpen className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                                  ) : (
                                    <Shield className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                                  )}
                                  {offer.title}
                                </span>
                                <span className="font-mono text-xs font-bold text-amber-300 tabular-nums shrink-0">
                                  {offer.price}G
                                </span>
                              </div>
                              <p className="text-[11px] text-[#b7ab98] leading-snug">
                                {offer.subtitle}
                              </p>
                            </div>

                            {bought ? (
                              <div className="flex items-center gap-1 text-[11px] font-bold text-emerald-400">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Adquirido
                              </div>
                            ) : (
                              <button
                                onClick={() => onBuyMarketOffer(offer.id)}
                                disabled={!canAfford}
                                className={`w-full rounded-md px-3 py-1.5 text-xs font-bold transition cursor-pointer disabled:cursor-not-allowed ${
                                  canAfford
                                    ? 'bg-amber-600 text-[#140e09] hover:bg-amber-500'
                                    : 'border border-[#36281b] bg-[#19130e] text-[#8b7d69] opacity-70'
                                }`}
                              >
                                <Flame className="w-3 h-3 inline mr-1" />
                                Comprar ({offer.price} Ouro)
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      </main>

      {/* District Biome Event Modal */}
      {run.activeEventId && BIOME_EVENTS[run.activeEventId] && (
        <div className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-[#090706]/85 p-4">
          <div className="w-full max-w-2xl rounded-xl border border-sky-500/50 bg-[#14110f] p-5 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3 border-b border-[#2e2217] pb-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-sky-500/45 bg-sky-500/15 text-sky-300">
                  <Sparkles className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-sky-300">
                    Evento de Bioma ·{' '}
                    {run.lockedDistrictId ? run.districts[run.lockedDistrictId].name : 'Ato 1'}
                  </div>
                  <h2 className="font-display text-base font-bold text-[#f7f1e3]">
                    {BIOME_EVENTS[run.activeEventId].title}
                  </h2>
                </div>
              </div>
            </div>

            <p className="text-xs sm:text-sm text-[#e7ded0] leading-relaxed">
              {BIOME_EVENTS[run.activeEventId].narrative}
            </p>

            {run.activeEventResultText ? (
              <div className="space-y-4">
                <div className="rounded-lg border border-emerald-500/45 bg-emerald-950/30 p-3.5 text-xs sm:text-sm text-emerald-100 leading-relaxed">
                  {run.activeEventResultText}
                </div>
                <button
                  onClick={onDismissEventResult}
                  className="w-full rounded-lg bg-amber-600 px-4 py-2.5 text-xs font-bold text-[#140e09] hover:bg-amber-500 transition cursor-pointer"
                >
                  Continuar Expedição
                </button>
              </div>
            ) : (
              <div className="space-y-2.5">
                {BIOME_EVENTS[run.activeEventId].choices.map((ch) => (
                  <button
                    key={ch.id}
                    onClick={() => onResolveEventChoice(ch.id)}
                    className="w-full rounded-lg border border-[#4a3723] bg-[#1a1511] p-3.5 text-left hover:border-sky-400 hover:bg-[#1f1c19] transition cursor-pointer space-y-1"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold text-amber-300">{ch.label}</span>
                      {ch.attrCheck && ch.dc !== undefined && (
                        <span className="rounded border border-sky-500/40 bg-sky-950/40 px-2 py-0.5 font-mono text-[10px] font-bold text-sky-200">
                          Teste {ch.attrCheck} · DC {ch.dc}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-[#b7ab98] leading-snug">{ch.description}</p>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
