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
  Gem,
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
  EquipmentSlotTile,
  HeroPaperdoll,
  UnitAvatarFrame,
} from './SpriteVisuals';
import {
  BIOME_EVENTS,
  DISTRICT_ORDER,
  MAX_DISTRICT_THREAT,
  TOTAL_ACT1_COMBATS,
} from '../game/act1Data';
import { AiPersonaId, getDefaultPersonaForUnit } from '../game/aiPersonas';
import { computeDerivedUnitStats } from '../game/classes';
import { ELEMENT_META, ELEMENT_ORDER, WEATHER_META } from '../game/elements';
import {
  AMULETS,
  ARMORS,
  canProfessionUseMainHand,
  canProfessionUseOffHand,
  checkHeroMeetsItemRequirements,
  formatEquipmentRequirements,
  getHeroBaseAttributesForRequirements,
  HELMETS,
  MAIN_HAND_WEAPONS,
  OFF_HAND_ITEMS,
  RARITY_BORDER_CLASSES,
  RARITY_LABELS,
  RARITY_TEXT_CLASSES,
  RINGS,
} from '../game/equipment';
import {
  CONSUMABLE_CATALOG,
  getHeroBackpackCapacity,
  getHeroBackpackUsage,
} from '../game/backpack';
import {
  canImbueElementOnItem,
  findEquippedHeroForInstance,
  formatItemInstanceLabel,
  formatRefinedName,
  getActRefineCap,
  getGeometricWeaponRefineBonus,
  getHeroUidForSlot,
  getRarityBonusSummary,
  getRefineBonusSummary,
  getRefineCost,
  getRefineMaterialForItem,
  getRefineSuccessChance,
  MAX_REFINE_LEVEL,
} from '../game/itemInstances';
import { getRelicSanctuaryBonuses } from '../game/metaProgression';
import { getUnitSkills } from '../game/monsters';
import { PROFESSION_DEFINITIONS, resolveProfessionId } from '../game/professions';
import { RACE_DEFINITIONS } from '../game/races';
import {
  calculateMercenaryContractPrice,
  getEffectiveMarketPrice,
  getEffectiveSellValueForItem,
  MARKET_RESTOCK_GOLD_COST,
} from '../game/runManager';
import {
  EquipmentSetSynergyList,
  getItemSetDef,
  getOfferOrRewardSetDef,
} from './EquipmentSetPanel';
import {
  applyDexCooldownReduction,
  getHeroPassiveSummaries,
  getMerchantEconomyPctFromSquad,
  getXpForNextHeroLevel,
  RESPEC_GOLD_COST,
} from '../game/skillTree';
import {
  AmuletId,
  ArmorId,
  AttributeKey,
  DistrictId,
  DistrictStageKind,
  ElementType,
  EpicTriggerBonus,
  EquipmentSlotKey,
  HelmetId,
  ItemRarity,
  MainHandId,
  MetaProgressState,
  OffHandId,
  OwnedItemInstance,
  RarePassiveBonus,
  RingId,
  RunState,
  UnitCustomizationDraft,
} from '../game/types';
import { AutoPersonaDropdown } from './AutoPersonaDropdown';
import { CampaignRoutePanel, SpiritualChestPanel } from './CampaignRoutePanel';
import { RetireAdventurersModal } from './RetireAdventurersModal';
import { AptitudeIcon } from './SetupOverlay';
import { SkillTreePanel } from './SkillTreePanel';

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
  onSetHeroAutoPersona?: (
    draftId: string,
    personaId: AiPersonaId | null,
    targetDraftId?: string | null,
  ) => void;
  onEquipItem: (
    draftId: string,
    slot: EquipmentSlotKey,
    targetUidOrNone: number | 'none' | 'unarmed_fists',
  ) => void;
  onCampRest: () => void;
  onCampTrain: (draftId: string) => void;
  onUsePotionOutside: (draftId: string) => void;
  onInvestSkill: (draftId: string, skillId: string) => void;
  onInvestAttribute: (draftId: string, attr: AttributeKey) => void;
  onRespecHero: (draftId: string) => void;
  onUseSkillManual: (draftId: string) => void;
  onBuyMarketOffer: (offerId: string, mercenaryCombats?: number) => void;
  onResetMarketOffers: () => void;
  onSellItem: (uid: number) => void;
  onImbueItem: (uid: number, element: ElementType) => void;
  onRefineItem: (uid: number) => void;
  onToggleMute: () => void;
  onReturnToMenu: () => void;
  onAbandonRun: () => void;
  onRetireAdventurers?: (selectedItemUids: number[]) => void;
  // 5-Act Campaign & Spiritual Chest Callbacks
  onStartAct1March?: () => void;
  onAdvanceToAct1Payon?: () => void;
  onStartCampaignNode?: (nodeId: string) => void;
  onResolveBifurcation?: () => void;
  onRecruitOutpostHero?: (candidate: UnitCustomizationDraft, cost: number) => void;
  onCompleteOutpost?: () => void;
  onStartSideContract?: (contractId: string) => void;
  onDispatchWorkContract?: (draftId: string) => void;
  onTransferBackpackEntry?: (fromDraftId: string, toDraftId: string, entryId: string) => void;
  onUseConsumableOutside?: (
    draftId: string,
    consumableId: 'potion' | 'greater_potion' | 'mana_herb',
  ) => void;
  onStartMiniActStage?: (stage: 1 | 2) => void;
  onAbortMiniAct?: () => void;
  onWithdrawSpiritualItem?: (chestUid: number) => void;
  onDepositSpiritualItem?: (runItemUid: number) => void;
  onClaimLegacyItem?: (legacyUid: number) => void;
  onStoreLegacyToChest?: (legacyUid: number) => void;
  onDiscardLegacyItem?: (legacyUid: number) => void;
  onRewindCheckpoint?: () => void;
  onAbandonWithLegacy?: () => void;
}

type GearSlot = EquipmentSlotKey;

const SLOT_LABELS: Record<GearSlot, string> = {
  mainHand: 'Mão Principal',
  offHand: 'Mão Secundária',
  armor: 'Armadura',
  helmet: 'Capacete',
  ring: 'Anel',
  amulet: 'Amuleto',
};

function getGearStatMetrics(
  slot: GearSlot,
  itemId: string,
  imbuedElem?: ElementType,
  refineLevel = 0,
  uid?: number,
  rarity: ItemRarity = 'normal',
  rarePassive?: RarePassiveBonus,
  epicTrigger?: EpicTriggerBonus,
): {
  name: string;
  sublabel: string;
  rarity: ItemRarity;
  raritySummary: string;
  stats: string[];
  note: string;
} {
  const ref = Math.max(0, Math.min(MAX_REFINE_LEVEL, refineLevel));
  const raritySummary = getRarityBonusSummary(slot, itemId, rarity, rarePassive, epicTrigger);
  const rarityNumBonus = rarity === 'epic' ? 4 : rarity === 'rare' ? 2 : 0;

  if (slot === 'mainHand') {
    const w = MAIN_HAND_WEAPONS[itemId as MainHandId];
    const refineDmg = getGeometricWeaponRefineBonus(ref);
    const dmgBonus = (w.isMagic ? 0 : refineDmg + rarityNumBonus);
    const magBonus = w.isMagic ? refineDmg + rarityNumBonus : 0;
    const elemLabel = w.innateElement ?? imbuedElem;
    const stats = [
      w.isMagic
        ? `Dano ${w.damage}`
        : `Dano ${w.damage + dmgBonus}${dmgBonus > 0 ? ` (+${dmgBonus})` : ''}`,
      w.isMagic && w.magicDamageBonus + magBonus > 0
        ? `+${w.magicDamageBonus + magBonus} Mág${magBonus > 0 ? ` (+${magBonus})` : ''}`
        : w.magicDamageBonus > 0
          ? `+${w.magicDamageBonus} Mág`
          : '',
      `Alcance ${w.range}`,
      `DC ${w.dcBonus >= 0 ? `+${w.dcBonus}` : w.dcBonus}`,
      w.fleeMod !== 0 ? `ESQ ${w.fleeMod > 0 ? `+${w.fleeMod}` : w.fleeMod}` : '',
      w.maxPmBonus > 0 ? `+${w.maxPmBonus} PM` : '',
      elemLabel ? `Elem: ${elemLabel}` : '',
    ].filter(Boolean);
    return {
      name: formatRefinedName(w.name, ref, uid),
      sublabel: `${w.hands}M · ${w.damageTypeLabel}`,
      rarity,
      raritySummary,
      stats,
      note: w.effectText,
    };
  }
  if (slot === 'offHand') {
    const o = OFF_HAND_ITEMS[itemId as OffHandId];
    const shieldRdBonus = o.isShield ? ref + rarityNumBonus : 0;
    const offRefineDmg = getGeometricWeaponRefineBonus(ref);
    const offDmgBonus = o.isWeapon && itemId !== 'offhand_wand' ? offRefineDmg + rarityNumBonus : 0;
    const offMagBonus = o.isWeapon && itemId === 'offhand_wand' ? offRefineDmg + rarityNumBonus : 0;
    const stats = [
      o.physicalRd + shieldRdBonus > 0
        ? `RD Fís +${o.physicalRd + shieldRdBonus}${shieldRdBonus > 0 ? ` (+${shieldRdBonus})` : ''}`
        : '',
      (o.magicRd ?? 0) + shieldRdBonus > 0
        ? `RD Mág +${(o.magicRd ?? 0) + shieldRdBonus}`
        : '',
      o.meleeDamageBonus + offDmgBonus > 0
        ? `+${o.meleeDamageBonus + offDmgBonus} Dano${offDmgBonus > 0 ? ` (+${offDmgBonus})` : ''}`
        : '',
      o.magicDamageBonus + offMagBonus > 0
        ? `+${o.magicDamageBonus + offMagBonus} Mág${offMagBonus > 0 ? ` (+${offMagBonus})` : ''}`
        : '',
      o.dcBonus !== 0 ? `DC +${o.dcBonus}` : '',
      o.fleeMod !== 0 ? `ESQ ${o.fleeMod > 0 ? `+${o.fleeMod}` : o.fleeMod}` : '',
      o.fleeVsMeleeBonus > 0 ? `+${o.fleeVsMeleeBonus} ESQ Melee` : '',
      o.maxPmBonus > 0 ? `+${o.maxPmBonus} PM` : '',
    ].filter(Boolean);
    return {
      name: itemId === 'none' ? o.name : formatRefinedName(o.name, ref, uid),
      sublabel: o.category,
      rarity: itemId === 'none' ? 'normal' : rarity,
      raritySummary,
      stats,
      note: o.effectText,
    };
  }
  if (slot === 'armor') {
    const a = ARMORS[itemId as ArmorId];
    const totalPhysRd = a.physicalRd + ref + rarityNumBonus;
    const totalMagRd = a.magicRd + ref + rarityNumBonus;
    const extraRd = ref + rarityNumBonus;
    const stats = [
      totalPhysRd > 0 ? `RD Fís +${totalPhysRd}${extraRd > 0 ? ` (+${extraRd})` : ''}` : 'RD Fís 0',
      totalMagRd > 0 ? `RD Mág +${totalMagRd}${extraRd > 0 ? ` (+${extraRd})` : ''}` : '',
      a.fleeMod !== 0 ? `ESQ ${a.fleeMod > 0 ? `+${a.fleeMod}` : a.fleeMod}` : '',
      a.maxPmBonus > 0 ? `+${a.maxPmBonus} PM` : '',
      a.speedMod !== 0 ? `Desloc ${a.speedMod}` : '',
      `Defesa: ${imbuedElem ?? 'Neutro'}`,
    ].filter(Boolean);
    return {
      name: formatRefinedName(a.name, ref, uid),
      sublabel: a.category,
      rarity,
      raritySummary,
      stats,
      note: a.effectText,
    };
  }
  if (slot === 'helmet') {
    const h = HELMETS[(itemId as HelmetId) || 'none'] ?? HELMETS.none;
    const totalPhysRd = h.physicalRd + (itemId === 'none' ? 0 : ref + rarityNumBonus);
    const totalMagRd = h.magicRd + (itemId === 'none' ? 0 : ref + rarityNumBonus);
    const attrParts = h.attrBonus
      ? Object.entries(h.attrBonus).map(([k, v]) => `+${v} ${k}`)
      : [];
    const resParts = h.statusResistances
      ? Object.entries(h.statusResistances).map(([k, v]) => `Res ${k} +${v}%`)
      : [];
    const stats = [
      totalPhysRd > 0 ? `RD Fís +${totalPhysRd}` : '',
      totalMagRd > 0 ? `RD Mág +${totalMagRd}` : '',
      h.fleeMod !== 0 ? `ESQ ${h.fleeMod > 0 ? '+' : ''}${h.fleeMod}` : '',
      h.maxPmBonus > 0 ? `+${h.maxPmBonus} PM` : '',
      (h.rangedRangeBonus ?? 0) > 0 ? `+${h.rangedRangeBonus} Alc` : '',
      (h.supportPmDiscount ?? 0) > 0 ? `-${h.supportPmDiscount} PM Suporte` : '',
      ...attrParts,
      ...resParts,
    ].filter(Boolean);
    return {
      name: itemId === 'none' ? h.name : formatRefinedName(h.name, ref, uid),
      sublabel: h.category,
      rarity: itemId === 'none' ? 'normal' : rarity,
      raritySummary,
      stats,
      note: h.effectText,
    };
  }
  if (slot === 'ring') {
    const r = RINGS[itemId as RingId];
    const attrBonusParts = r.attrBonus
      ? Object.entries(r.attrBonus).map(([k, v]) => `+${v} ${k}`)
      : [];
    const stats = [
      ...attrBonusParts,
      r.maxHpBonus > 0 ? `+${r.maxHpBonus} PV` : '',
      r.maxPmBonus > 0 ? `+${r.maxPmBonus} PM` : '',
      r.fleeBonus > 0 ? `+${r.fleeBonus} ESQ` : '',
      r.dcBonus > 0 ? `+${r.dcBonus} DC` : '',
      r.meleeDamageBonus > 0 ? `+${r.meleeDamageBonus} Dano` : '',
      r.bluntDamageBonus ? `+${r.bluntDamageBonus} Contusão` : '',
      r.rangedDcBonus ? `+${r.rangedDcBonus} DC Dist` : '',
    ].filter(Boolean);
    return {
      name: itemId === 'none' ? r.name : formatRefinedName(r.name, 0, uid),
      sublabel: 'Anel',
      rarity: itemId === 'none' ? 'normal' : rarity,
      raritySummary,
      stats,
      note: r.effectText,
    };
  }
  const am = AMULETS[itemId as AmuletId];
  const attrBonusParts = am.attrBonus
    ? Object.entries(am.attrBonus).map(([k, v]) => `+${v} ${k}`)
    : [];
  const stats = [
    ...attrBonusParts,
    am.maxPmBonus ? `+${am.maxPmBonus} PM` : '',
    am.rangedRangeBonus ? `+${am.rangedRangeBonus} Alc Dist` : '',
    am.magicRdBonus > 0 ? `RD Mág +${am.magicRdBonus}` : '',
    am.initBonus > 0 ? `+${am.initBonus} Inic` : '',
    am.statusPenaltyReduction > 0 ? `-${am.statusPenaltyReduction} Pen. Status` : '',
    am.elementalAffinity ? `${am.elementalAffinity} (+${am.elementalDamageBonus} Dano)` : '',
  ].filter(Boolean);
  return {
    name: itemId === 'none' ? am.name : formatRefinedName(am.name, 0, uid),
    sublabel: 'Amuleto',
    rarity: itemId === 'none' ? 'normal' : rarity,
    raritySummary,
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
  onSetHeroAutoPersona,
  onEquipItem,
  onCampRest,
  onCampTrain,
  onUsePotionOutside,
  onInvestSkill,
  onInvestAttribute,
  onRespecHero,
  onUseSkillManual,
  onBuyMarketOffer,
  onResetMarketOffers,
  onSellItem,
  onImbueItem,
  onRefineItem,
  onToggleMute,
  onReturnToMenu,
  onAbandonRun,
  onRetireAdventurers,
  onStartAct1March,
  onAdvanceToAct1Payon,
  onStartCampaignNode,
  onResolveBifurcation,
  onRecruitOutpostHero,
  onCompleteOutpost,
  onStartSideContract,
  onDispatchWorkContract,
  onTransferBackpackEntry,
  onUseConsumableOutside,
  onStartMiniActStage,
  onAbortMiniAct,
  onWithdrawSpiritualItem,
  onDepositSpiritualItem,
  onClaimLegacyItem,
  onStoreLegacyToChest,
  onDiscardLegacyItem,
  onRewindCheckpoint,
  onAbandonWithLegacy,
}) => {
  const [tab, setTab] = useState<'districts' | 'camp' | 'inventory' | 'skills' | 'market' | 'chest'>('districts');
  const [selectedHeroId, setSelectedHeroId] = useState<string>(
    run.reserveSquad[0]?.draftId ?? '',
  );
  const [transferTargetId, setTransferTargetId] = useState<string>('');
  const [chestFilter, setChestFilter] = useState<'all' | GearSlot>('all');
  const [selectedImbueElem, setSelectedImbueElem] = useState<ElementType>('Fogo');
  const [selectedArmorElem, setSelectedArmorElem] = useState<ElementType>('Terra');
  const [mercenaryDurations, setMercenaryDurations] = useState<Record<string, number>>({});
  const [showRetireModal, setShowRetireModal] = useState(false);

  const isCampaignMode = Boolean(run.campaignMode);
  const currentAct = run.currentAct ?? 0;
  const campaignNodes = run.campaignNodes ?? [];
  const totalCampaignNodes = Math.max(1, campaignNodes.length);
  const activeCampaignNode =
    campaignNodes.find((n) => !n.completed) ?? campaignNodes[campaignNodes.length - 1];
  const isAtOutpostNode = Boolean(
    activeCampaignNode && !activeCampaignNode.completed && activeCampaignNode.kind === 'outpost',
  );
  const actRefineCap = getActRefineCap(currentAct);
  const deployCap = isCampaignMode ? 6 : 4;
  const sanctuary = getRelicSanctuaryBonuses(metaProgress);
  const canUseRest = isCampaignMode
    ? !run.inActActive ||
      isAtOutpostNode ||
      Boolean(currentAct === 0 && run.act1CheckpointUnlocked) ||
      Boolean(run.act2CheckpointUnlocked)
    : !run.lockedDistrictId || Boolean(run.stageRestUnlocked);
  const canUseMarket = isCampaignMode
    ? !run.inActActive ||
      isAtOutpostNode ||
      Boolean(currentAct === 0 && run.act1CheckpointUnlocked) ||
      Boolean(run.act2CheckpointUnlocked)
    : !run.lockedDistrictId || Boolean(run.stageMarketUnlocked);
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

  const totalUnspentSkillPoints = run.reserveSquad.reduce(
    (sum, h) => sum + Math.max(0, h.skillPoints ?? 0),
    0,
  );
  const merchantEconomyPct = getMerchantEconomyPctFromSquad(run.reserveSquad);

  const allInstances = run.itemInstances ?? [];
  const unequippedInstances = allInstances.filter(
    (inst) => !findEquippedHeroForInstance(run.reserveSquad, inst),
  );
  const refinableInstances = allInstances.filter(
    (inst) => getRefineMaterialForItem(inst.slot, inst.itemId) !== null,
  );
  const imbueableWeaponInstances = allInstances.filter(
    (inst) => inst.slot === 'mainHand' && canImbueElementOnItem('mainHand', inst.itemId),
  );
  const imbueableArmorInstances = allInstances.filter(
    (inst) => inst.slot === 'armor' && canImbueElementOnItem('armor', inst.itemId),
  );

  const activeInventoryHero =
    run.reserveSquad.find((h) => h.draftId === selectedHeroId) ?? run.reserveSquad[0];

  const filteredChestEntries =
    chestFilter === 'all'
      ? unequippedInstances
      : unequippedInstances.filter((inst) => inst.slot === chestFilter);

  const allyEquippedEntries: Array<{
    inst: OwnedItemInstance;
    ownerId: string;
    ownerName: string;
  }> = [];
  if (activeInventoryHero) {
    for (const inst of allInstances) {
      const owner = findEquippedHeroForInstance(run.reserveSquad, inst);
      if (!owner || owner.draftId === activeInventoryHero.draftId) continue;
      allyEquippedEntries.push({
        inst,
        ownerId: owner.draftId,
        ownerName: owner.label.split(',')[0],
      });
    }
  }
  const filteredAllyEntries =
    chestFilter === 'all'
      ? allyEquippedEntries
      : allyEquippedEntries.filter((e) => e.inst.slot === chestFilter);

  return (
    <div className="pointer-events-auto fixed inset-0 z-20 flex flex-col bg-[#0b1220]">
      {/* Top Strategic Bar */}
      <header className="ro-header flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-3 shadow-lg">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg border-2 border-[#f4cc6c]/70 bg-[#152d5c] text-[#f4cc6c] shadow">
            <Compass className="w-5 h-5" />
          </div>
          <div>
            <h1 className="font-display text-base sm:text-lg font-bold tracking-wider text-[#f8f4e8] drop-shadow-sm">
              {isCampaignMode
                ? currentAct === 0
                  ? 'ATO 0 · PRONTERA — CAMPOS & ESGOTOS'
                  : currentAct === 1
                    ? 'ATO 1 · PAYON — CAVERNA & CAMPOS'
                    : `ATO ${currentAct} · CAMPANHA DE MIDGARD`
                : 'ATO 1 · CAMPANHA DOS 4 BIOMAS'}
            </h1>
            <p className="text-xs text-[#b7ab98]">
              {isCampaignMode
                ? `Nó ${Math.min(totalCampaignNodes, run.currentNodeIndex ?? 1)}/${totalCampaignNodes} · ${
                    run.inActActive
                      ? 'Em Marcha'
                      : currentAct === 0 && run.act1CheckpointUnlocked
                        ? 'Ato 0 Concluído (Ato 1 Liberado)'
                        : run.act2CheckpointUnlocked
                          ? 'Checkpoint Ato 2'
                          : currentAct === 1
                            ? 'Posto de Payon (Ponto 0)'
                            : 'Base de Prontera (Ponto 0)'
                  } · Reserva: ${run.reserveSquad.length}/6 · Escalados: ${healthyDeployedCount}/6 · Ferreiro até +${actRefineCap}`
                : `Distritos: ${run.clearedDistrictsCount}/4 · Nível Global ${run.globalTier}/4 · Arenas: ${run.act1Stats.arenasCompleted}/${TOTAL_ACT1_COMBATS} · Reserva: ${run.reserveSquad.length} heróis · Deslocados: ${healthyDeployedCount}/4 · Glória: ${run.act1Stats.gloryAwarded} Frag.`}
            </p>
          </div>
        </div>

        {/* Economy Badges + Actions */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 rounded-md border border-amber-500/40 bg-amber-950/35 px-2.5 py-1.5 font-mono text-xs font-bold text-amber-200 tabular-nums">
            <Coins className="w-3.5 h-3.5 text-amber-400" />
            {run.gold} Ouro
          </div>
          {isCampaignMode ? (
            <div className="flex items-center gap-1.5 rounded-md border border-orange-500/40 bg-orange-950/30 px-2.5 py-1.5 font-mono text-xs font-bold text-orange-200 tabular-nums" title={`Fragmentos de Forja (Ferreiro Geométrico até +${actRefineCap})`}>
              <Gem className="w-3.5 h-3.5 text-orange-400" />
              {run.forgeFragments ?? 0} Frag. Forja
            </div>
          ) : (
            <>
              <div className="flex items-center gap-1.5 rounded-md border border-orange-500/40 bg-orange-950/30 px-2.5 py-1.5 font-mono text-xs font-bold text-orange-200 tabular-nums" title="Oridecon (Aprimora Armas)">
                <Gem className="w-3.5 h-3.5 text-orange-400" />
                {run.oridecon ?? 0} Oridecon
              </div>
              <div className="flex items-center gap-1.5 rounded-md border border-cyan-500/40 bg-cyan-950/30 px-2.5 py-1.5 font-mono text-xs font-bold text-cyan-200 tabular-nums" title="Elunium (Aprimora Armaduras e Escudos)">
                <Gem className="w-3.5 h-3.5 text-cyan-400" />
                {run.elunium ?? 0} Elunium
              </div>
            </>
          )}
          <div className="flex items-center gap-1.5 rounded-md border border-emerald-500/40 bg-emerald-950/30 px-2.5 py-1.5 font-mono text-xs font-bold text-emerald-200 tabular-nums">
            <FlaskConical className="w-3.5 h-3.5 text-emerald-400" />
            {run.potions + (run.greaterPotions ?? 0)} Poção · {run.manaHerbs ?? 0} Mana · {run.antidotes} Antíd.
            {(run.elementalOils ?? 0) + (run.wardScrolls ?? 0) > 0
              ? ` · ${(run.elementalOils ?? 0) + (run.wardScrolls ?? 0)} Tát.`
              : ''}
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
            onClick={() => (onRetireAdventurers ? setShowRetireModal(true) : onAbandonRun())}
            title="Aposentar Aventureiros: guardar itens no Baú Espiritual e iniciar nova Run"
            className="flex items-center gap-1 rounded-lg border border-amber-500/45 bg-amber-950/35 px-2.5 py-1.5 text-xs font-semibold text-amber-200 hover:bg-amber-900/45 transition cursor-pointer whitespace-nowrap shrink-0"
          >
            <Archive className="w-3.5 h-3.5" />
            Aposentar Aventureiros
          </button>
        </div>
      </header>

      {/* Navigation Tabs */}
      <nav className="flex flex-wrap items-center gap-2 border-b border-[#2b426a] bg-[#0f1a2f] px-4 sm:px-6 py-2.5">
        <button
          onClick={() => setTab('districts')}
          className={`flex items-center gap-2 rounded-lg border px-4 py-2 text-xs font-bold transition cursor-pointer whitespace-nowrap shrink-0 ${
            tab === 'districts'
              ? 'ro-btn-gold'
              : 'border-[#2f4975] bg-[#13223d] text-[#d9e5f7] hover:border-[#f4cc6c]/60'
          }`}
        >
          <MapPin className="w-4 h-4" />
          {isCampaignMode ? 'Rota da Campanha & Contratos' : 'Mapa dos 4 Distritos'}
        </button>

        <button
          onClick={() => setTab('camp')}
          className={`flex items-center gap-2 rounded-lg border px-4 py-2 text-xs font-bold transition cursor-pointer whitespace-nowrap shrink-0 ${
            tab === 'camp'
              ? 'ro-btn-gold'
              : 'border-[#2f4975] bg-[#13223d] text-[#d9e5f7] hover:border-[#f4cc6c]/60'
          }`}
        >
          <Users className="w-4 h-4" />
          Acampamento &amp; Reserva ({run.reserveSquad.length}/{deployCap})
        </button>

        <button
          onClick={() => setTab('inventory')}
          className={`flex items-center gap-2 rounded-lg border px-4 py-2 text-xs font-bold transition cursor-pointer whitespace-nowrap shrink-0 ${
            tab === 'inventory'
              ? 'ro-btn-gold'
              : 'border-[#2f4975] bg-[#13223d] text-[#d9e5f7] hover:border-[#f4cc6c]/60'
          }`}
        >
          <Archive className="w-4 h-4" />
          Inventário &amp; Mochilas ({unequippedInstances.length})
        </button>

        <button
          onClick={() => setTab('skills')}
          className={`flex items-center gap-2 rounded-lg border px-4 py-2 text-xs font-bold transition cursor-pointer whitespace-nowrap shrink-0 ${
            tab === 'skills'
              ? 'ro-btn-gold'
              : totalUnspentSkillPoints > 0
                ? 'border-amber-400/75 bg-amber-950/40 text-amber-200 hover:border-amber-400'
                : 'border-[#2f4975] bg-[#13223d] text-[#d9e5f7] hover:border-[#f4cc6c]/60'
          }`}
        >
          <Sparkles className="w-4 h-4" />
          Habilidades
          {totalUnspentSkillPoints > 0 && (
            <span className="font-mono text-[11px] tabular-nums">
              ({totalUnspentSkillPoints} pt{totalUnspentSkillPoints > 1 ? 's' : ''})
            </span>
          )}
        </button>

        <button
          onClick={() => setTab('market')}
          className={`flex items-center gap-2 rounded-lg border px-4 py-2 text-xs font-bold transition cursor-pointer whitespace-nowrap shrink-0 ${
            tab === 'market'
              ? 'ro-btn-gold'
              : 'border-[#2f4975] bg-[#13223d] text-[#d9e5f7] hover:border-[#f4cc6c]/60'
          }`}
        >
          <Store className="w-4 h-4" />
          Ferreiro (+{actRefineCap}) &amp; Mercado
        </button>

        {isCampaignMode && (
          <button
            onClick={() => setTab('chest')}
            className={`flex items-center gap-2 rounded-lg border px-4 py-2 text-xs font-bold transition cursor-pointer whitespace-nowrap shrink-0 ${
              tab === 'chest'
                ? 'ro-btn-gold'
                : (metaProgress.pendingLegacyItems?.length ?? 0) > 0 && !run.inActActive
                  ? 'border-amber-400/75 bg-amber-950/40 text-amber-200 hover:border-amber-400'
                  : 'border-[#2f4975] bg-[#13223d] text-[#d9e5f7] hover:border-[#f4cc6c]/60'
            }`}
          >
            {run.inActActive ? <Lock className="w-3.5 h-3.5 text-rose-400" /> : <Archive className="w-4 h-4 text-sky-300" />}
            Baú Espiritual ({(metaProgress.spiritualChest?.length ?? 0) + (metaProgress.pendingLegacyItems?.length ?? 0)})
          </button>
        )}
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

          {/* TAB 1: 4-ACT CAMPAIGN ROUTE OR LEGACY 4 BIOME DISTRICTS */}
          {tab === 'districts' &&
            (isCampaignMode &&
            onStartAct1March &&
            onStartCampaignNode &&
            onResolveBifurcation &&
            onRecruitOutpostHero &&
            onCompleteOutpost &&
            onStartSideContract &&
            onDispatchWorkContract ? (
              <CampaignRoutePanel
                run={run}
                meta={metaProgress}
                healthyDeployedCount={healthyDeployedCount}
                onStartAct1March={onStartAct1March}
                onAdvanceToAct1Payon={onAdvanceToAct1Payon}
                onStartCampaignNode={onStartCampaignNode}
                onResolveBifurcation={onResolveBifurcation}
                onRecruitOutpostHero={onRecruitOutpostHero}
                onCompleteOutpost={onCompleteOutpost}
                onStartSideContract={onStartSideContract}
                onDispatchWorkContract={onDispatchWorkContract}
                onStartMiniActStage={onStartMiniActStage}
                onAbortMiniAct={onAbortMiniAct}
                onOpenSpiritualChestTab={() => setTab('chest')}
                onOpenMarketTab={() => setTab('market')}
              />
            ) : (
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
            ))}

          {/* TAB 6: SPIRITUAL CHEST & LEGACY (CAMPAIGN MODE) */}
          {tab === 'chest' &&
            isCampaignMode &&
            onWithdrawSpiritualItem &&
            onDepositSpiritualItem &&
            onClaimLegacyItem &&
            onStoreLegacyToChest &&
            onDiscardLegacyItem && (
              <SpiritualChestPanel
                run={run}
                meta={metaProgress}
                onWithdrawChestItem={onWithdrawSpiritualItem}
                onDepositRunItem={onDepositSpiritualItem}
                onClaimLegacyItem={onClaimLegacyItem}
                onStoreLegacyToChest={onStoreLegacyToChest}
                onDiscardLegacyItem={onDiscardLegacyItem}
                onRewindCheckpoint={onRewindCheckpoint}
                onAbandonWithLegacy={onAbandonWithLegacy}
              />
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

              {/* Skill Manuals Inventory */}
              {run.skillManuals > 0 && (
                <div className="rounded-xl border border-[#4a3723] bg-[#17120e] p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2 text-xs font-bold uppercase tracking-wider text-sky-300">
                    <span className="flex items-center gap-2">
                      <BookOpen className="w-4 h-4 shrink-0" />
                      Manuais de Técnica no Baú (+1 Ponto de Habilidade)
                    </span>
                    <span className="font-mono text-amber-300 tabular-nums">
                      {run.skillManuals}x disponível
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {run.reserveSquad.map((hero) => (
                      <button
                        key={hero.draftId}
                        onClick={() => onUseSkillManual(hero.draftId)}
                        className="rounded border border-sky-500/45 bg-sky-950/35 px-2.5 py-1 text-[11px] font-semibold text-sky-200 hover:bg-sky-900/50 transition cursor-pointer whitespace-nowrap shrink-0"
                      >
                        +1 Pt para {hero.label.split(',')[0]} (Pts: {hero.skillPoints ?? 0})
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Reserve Squad Roster & Chest Loadout Management */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {run.reserveSquad.map((hero) => {
                  const isDeployed = run.deployedIds.includes(hero.draftId);
                  const profId = resolveProfessionId(hero.profession);
                  const derived = computeDerivedUnitStats(
                    profId,
                    hero.race,
                    hero.loadout,
                    hero.humanBonusAttrs,
                    hero.baseAttributesOverride,
                    sanctuary,
                    hero.skills,
                    hero.allocatedAttributes,
                    hero.level ?? 1,
                  );
                  const curHp = hero.exhausted ? 1 : hero.startingHp ?? derived.maxHp;
                  const curPm = hero.startingPm ?? derived.maxPm;
                  const raceDef = RACE_DEFINITIONS[hero.race];
                  const imbuedElem = hero.loadout.imbuedElement;
                  const armorElem = hero.loadout.armorElement;
                  const heroPassives = getHeroPassiveSummaries(profId, hero.skills);
                  const nextXp = getXpForNextHeroLevel(hero.level ?? 1);
                  const heroActiveSkills = getUnitSkills('combatant', undefined, hero, true).filter(
                    (sk) => sk.category === 'class_skill',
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
                            <AptitudeIcon aptitude={profId} className="w-4 h-4" />
                          </div>
                          <div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-display text-sm font-bold text-[#f7f1e3]">
                                {hero.label}
                              </span>
                              <span className="font-mono text-xs font-bold text-amber-300 tabular-nums">
                                Nv {hero.level ?? 1}
                              </span>
                              {(hero.skillPoints ?? 0) > 0 && (
                                <span className="font-mono text-[11px] font-bold text-sky-300 tabular-nums">
                                  · {hero.skillPoints} pt{(hero.skillPoints ?? 0) > 1 ? 's' : ''}
                                </span>
                              )}
                              {hero.isTemporaryMercenary && (
                                <span className="rounded border border-sky-400/50 bg-sky-950/50 px-1.5 py-0.5 text-[10px] font-bold text-sky-200">
                                  MERCENÁRIO · {hero.mercenaryCombatsLeft ?? 1} comb.
                                </span>
                              )}
                              {hero.exhausted && (
                                <span className="rounded border border-rose-500/50 bg-rose-950/50 px-1.5 py-0.5 text-[10px] font-bold text-rose-300">
                                  EXAUSTO
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-[#b7ab98] tabular-nums">
                              {PROFESSION_DEFINITIONS[profId].name} · {raceDef.name} · XP {hero.xp ?? 0}{nextXp ? `/${nextXp}` : ' (Máx)'} · PV {curHp}/{derived.maxHp} · PM {curPm}/{derived.maxPm} · RD {derived.physicalRd}/{derived.magicRd} · ESQ {derived.baseFlee}
                            </div>
                            <div className="font-mono text-[10px] text-[#cbbfa9] tabular-nums mt-0.5">
                              FOR {derived.attributes.FOR} · DEX {derived.attributes.DEX} · AGI {derived.attributes.AGI} · INT {derived.attributes.INT} · VIG {derived.attributes.VIG}
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-col items-end gap-1.5 shrink-0">
                          <div className="flex items-center gap-1.5">
                            {(hero.exhausted || curHp < derived.maxHp) &&
                              (run.potions > 0 ||
                                run.reserveSquad.some(
                                  (h) =>
                                    getHeroBackpackUsage(h.backpack, run.itemInstances, 0).potionCount > 0,
                                )) && (
                              <button
                                onClick={() => onUsePotionOutside(hero.draftId)}
                                className="rounded border border-emerald-500/45 bg-emerald-950/35 px-2.5 py-1 text-[11px] font-bold text-emerald-300 hover:bg-emerald-900/45 transition cursor-pointer whitespace-nowrap shrink-0"
                              >
                                Poção (+36 PV)
                              </button>
                            )}
                            {run.workContract?.draftId === hero.draftId ? (
                              <span className="rounded-md border border-sky-400/50 bg-sky-950/40 px-2.5 py-1 text-[11px] font-bold text-sky-200 whitespace-nowrap shrink-0">
                                Em Trabalho (Ato {run.workContract.actId})
                              </span>
                            ) : (
                              <button
                                onClick={() => onToggleDeployHero(hero.draftId)}
                                disabled={
                                  hero.exhausted || (!isDeployed && healthyDeployedCount >= deployCap)
                                }
                                className={`rounded-md border px-2.5 py-1 text-[11px] font-bold transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap shrink-0 ${
                                  isDeployed
                                    ? 'border-sky-400 bg-sky-600/25 text-sky-200 hover:bg-sky-600/35'
                                    : 'border-[#4a3723] bg-[#211a14] text-[#d6cbb8] hover:border-amber-500/60'
                                }`}
                              >
                                {isDeployed ? 'Escalado (Ativo)' : 'Na Reserva'}
                              </button>
                            )}
                          </div>

                          {isDeployed &&
                            run.workContract?.draftId !== hero.draftId &&
                            onSetHeroAutoPersona && (
                              <AutoPersonaDropdown
                                heroName={hero.label}
                                professionName={PROFESSION_DEFINITIONS[profId].name}
                                selectedPersonaId={hero.defaultAutoPersona ?? null}
                                selectedTargetAllyId={
                                  hero.defaultAutoPersonaTargetDraftId ?? null
                                }
                                allyCandidates={run.reserveSquad
                                  .filter(
                                    (ally) =>
                                      ally.draftId !== hero.draftId &&
                                      run.deployedIds.includes(ally.draftId) &&
                                      run.workContract?.draftId !== ally.draftId,
                                  )
                                  .map((ally) => ({
                                    id: ally.draftId,
                                    name: ally.label,
                                    professionName:
                                      PROFESSION_DEFINITIONS[
                                        resolveProfessionId(ally.profession)
                                      ].name,
                                  }))}
                                recommendedPersonaId={getDefaultPersonaForUnit({
                                  profession: profId,
                                  hasShield: derived.hasShield,
                                })}
                                subtitle="Predefinição inicial de controle ao entrar em combate."
                                onSelectPersona={(personaId, targetAllyId) =>
                                  onSetHeroAutoPersona(hero.draftId, personaId, targetAllyId)
                                }
                                onDisableAuto={() =>
                                  onSetHeroAutoPersona(hero.draftId, null, null)
                                }
                              />
                            )}
                        </div>
                      </div>

                      {/* Compact Equipped Summary + Quick Jump Buttons */}
                      <div className="rounded-lg border border-[#2f2318] bg-[#110d0a] p-3 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                            Equipamento &amp; Árvore
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              onClick={() => {
                                setSelectedHeroId(hero.draftId);
                                setTab('skills');
                              }}
                              className="flex items-center gap-1 rounded border border-sky-500/45 bg-sky-950/35 px-2.5 py-1 text-[11px] font-bold text-sky-200 hover:bg-sky-900/50 transition cursor-pointer whitespace-nowrap shrink-0"
                            >
                              <Sparkles className="w-3 h-3" />
                              Árvore de Habilidades
                            </button>
                            <button
                              onClick={() => {
                                setSelectedHeroId(hero.draftId);
                                setTab('inventory');
                              }}
                              className="flex items-center gap-1 rounded border border-amber-500/45 bg-[#221a12] px-2.5 py-1 text-[11px] font-bold text-amber-200 hover:bg-[#2f2419] transition cursor-pointer whitespace-nowrap shrink-0"
                            >
                              <Archive className="w-3 h-3" />
                              Inventário
                            </button>
                          </div>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px] text-[#d6cbb8]">
                          <div>
                            <span className="text-[#8b7d69]">Principal:</span>{' '}
                            <span className="font-semibold text-[#f4efe6]">
                              {formatRefinedName(
                                MAIN_HAND_WEAPONS[hero.loadout.mainHand].name,
                                hero.loadout.mainHandRefine,
                                hero.loadout.mainHandUid,
                              )}
                            </span>
                            {imbuedElem ? ` · ${imbuedElem}` : ''}
                          </div>
                          <div>
                            <span className="text-[#8b7d69]">Secundária:</span>{' '}
                            <span className="font-semibold text-[#f4efe6]">
                              {hero.loadout.offHand === 'none'
                                ? OFF_HAND_ITEMS.none.name
                                : formatRefinedName(
                                    OFF_HAND_ITEMS[hero.loadout.offHand].name,
                                    hero.loadout.offHandRefine,
                                    hero.loadout.offHandUid,
                                  )}
                            </span>
                          </div>
                          <div>
                            <span className="text-[#8b7d69]">Armadura:</span>{' '}
                            <span className="font-semibold text-[#f4efe6]">
                              {formatRefinedName(
                                ARMORS[hero.loadout.armor].name,
                                hero.loadout.armorRefine,
                                hero.loadout.armorUid,
                              )}
                            </span>
                            {armorElem ? ` · ${armorElem}` : ' · Neutro'}
                          </div>
                          <div>
                            <span className="text-[#8b7d69]">Acessórios:</span>{' '}
                            <span className="font-semibold text-[#f4efe6]">
                              {[
                                hero.loadout.ring !== 'none'
                                  ? formatRefinedName(RINGS[hero.loadout.ring].name, 0, hero.loadout.ringUid)
                                  : null,
                                hero.loadout.amulet !== 'none'
                                  ? formatRefinedName(AMULETS[hero.loadout.amulet].name, 0, hero.loadout.amuletUid)
                                  : null,
                              ]
                                .filter(Boolean)
                                .join(' · ') || 'Nenhum'}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Learned Skills & Passives */}
                      <div className="space-y-1.5">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-sky-300">
                          Habilidades &amp; Passivas Aprendidas
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {heroActiveSkills.length === 0 && heroPassives.length === 0 ? (
                            <span className="text-[11px] text-[#8b7d69]">
                              Nenhuma habilidade distribuída ainda — abra a aba Habilidades!
                            </span>
                          ) : (
                            <>
                              {heroActiveSkills.map((sk) => (
                                <span
                                  key={sk.id}
                                  title={sk.description}
                                  className="rounded border border-[#3a2b1d] bg-[#100d0a] px-2 py-0.5 text-[11px] text-[#e7ded0]"
                                >
                                  <span className="font-semibold text-amber-200">
                                    {sk.name} {sk.skillLevel ? `Nv${sk.skillLevel}` : ''}
                                  </span>{' '}
                                  <span className="font-mono text-[10px] text-[#9f917c]">
                                    ({sk.paCost}PA{sk.goldCostInRun ? `·${sk.goldCostInRun}G` : sk.pmCost > 0 ? `·${sk.pmCost}PM` : ''})
                                  </span>
                                </span>
                              ))}
                              {heroPassives.map((p) => (
                                <span
                                  key={p.id}
                                  title={p.effectText}
                                  className="rounded border border-emerald-500/40 bg-emerald-950/30 px-2 py-0.5 text-[11px] text-emerald-300"
                                >
                                  ★ {p.name} Nv{p.level}
                                </span>
                              ))}
                            </>
                          )}
                        </div>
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
              <div className="ro-subpanel flex flex-wrap items-center justify-between gap-3 rounded-xl p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#9db4d9] mr-1">
                    Personagem:
                  </span>
                  {run.reserveSquad.map((hero) => {
                    const active = hero.draftId === activeInventoryHero.draftId;
                    const hProf = resolveProfessionId(hero.profession);
                    return (
                      <button
                        key={hero.draftId}
                        onClick={() => setSelectedHeroId(hero.draftId)}
                        className={`flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs font-bold transition cursor-pointer whitespace-nowrap shrink-0 ${
                          active
                            ? 'ro-btn-gold'
                            : 'border-[#2f4975] bg-[#101c33] text-[#d9e5f7] hover:border-[#f4cc6c]/60'
                        }`}
                      >
                        <UnitAvatarFrame
                          profession={hProf}
                          gender={hero.gender ?? 'male'}
                          headSpriteId={hero.headSpriteId}
                          team="blue"
                          active={active}
                          name={hero.label}
                          size="xs"
                        />
                        {hero.label.split(',')[0]}
                      </button>
                    );
                  })}
                </div>
                <span className="text-[11px] text-[#9cb2d6]">
                  Esquerda: Boneco Alt+Q &amp; Slots · Direita: Baú da Companhia (clique num slot para filtrar)
                </span>
              </div>

              {(() => {
                const hero = activeInventoryHero;
                const profId = resolveProfessionId(hero.profession);
                const derived = computeDerivedUnitStats(
                  profId,
                  hero.race,
                  hero.loadout,
                  hero.humanBonusAttrs,
                  hero.baseAttributesOverride,
                  sanctuary,
                  hero.skills,
                  hero.allocatedAttributes,
                  hero.level ?? 1,
                );
                const curHp = hero.exhausted ? 1 : hero.startingHp ?? derived.maxHp;
                const curPm = hero.startingPm ?? derived.maxPm;
                const isTwoHanded = MAIN_HAND_WEAPONS[hero.loadout.mainHand].hands === 2;
                const heroSkills = getUnitSkills('combatant', undefined, hero, true).filter(
                  (s) => s.category === 'class_skill',
                );

                const equippedSlots: Array<{
                  slot: GearSlot;
                  itemId: string;
                  uid?: number;
                  refineLevel: number;
                  imbuedElement?: ElementType;
                  rarity: ItemRarity;
                  rarePassive?: RarePassiveBonus;
                  epicTrigger?: EpicTriggerBonus;
                  canUnequip: boolean;
                  blockedByTwoHand?: boolean;
                }> = [
                  {
                    slot: 'mainHand',
                    itemId: hero.loadout.mainHand,
                    uid: hero.loadout.mainHandUid,
                    refineLevel: hero.loadout.mainHandRefine ?? 0,
                    imbuedElement: hero.loadout.imbuedElement,
                    rarity: hero.loadout.mainHandRarity ?? 'normal',
                    rarePassive: hero.loadout.mainHandRarePassive,
                    epicTrigger: hero.loadout.mainHandEpicTrigger,
                    canUnequip: false,
                  },
                  {
                    slot: 'offHand',
                    itemId: hero.loadout.offHand,
                    uid: hero.loadout.offHandUid,
                    refineLevel: hero.loadout.offHandRefine ?? 0,
                    rarity: hero.loadout.offHandRarity ?? 'normal',
                    rarePassive: hero.loadout.offHandRarePassive,
                    epicTrigger: hero.loadout.offHandEpicTrigger,
                    canUnequip: hero.loadout.offHand !== 'none',
                    blockedByTwoHand: isTwoHanded,
                  },
                  {
                    slot: 'armor',
                    itemId: hero.loadout.armor,
                    uid: hero.loadout.armorUid,
                    refineLevel: hero.loadout.armorRefine ?? 0,
                    imbuedElement: hero.loadout.armorElement,
                    rarity: hero.loadout.armorRarity ?? 'normal',
                    rarePassive: hero.loadout.armorRarePassive,
                    epicTrigger: hero.loadout.armorEpicTrigger,
                    canUnequip: false,
                  },
                  {
                    slot: 'helmet',
                    itemId: hero.loadout.helmet ?? 'none',
                    uid: hero.loadout.helmetUid,
                    refineLevel: hero.loadout.helmetRefine ?? 0,
                    rarity: hero.loadout.helmetRarity ?? 'normal',
                    rarePassive: hero.loadout.helmetRarePassive,
                    epicTrigger: hero.loadout.helmetEpicTrigger,
                    canUnequip: (hero.loadout.helmet ?? 'none') !== 'none',
                  },
                  {
                    slot: 'ring',
                    itemId: hero.loadout.ring,
                    uid: hero.loadout.ringUid,
                    refineLevel: 0,
                    rarity: hero.loadout.ringRarity ?? 'normal',
                    rarePassive: hero.loadout.ringRarePassive,
                    epicTrigger: hero.loadout.ringEpicTrigger,
                    canUnequip: hero.loadout.ring !== 'none',
                  },
                  {
                    slot: 'amulet',
                    itemId: hero.loadout.amulet,
                    uid: hero.loadout.amuletUid,
                    refineLevel: 0,
                    rarity: hero.loadout.amuletRarity ?? 'normal',
                    rarePassive: hero.loadout.amuletRarePassive,
                    epicTrigger: hero.loadout.amuletEpicTrigger,
                    canUnequip: hero.loadout.amulet !== 'none',
                  },
                ];

                const mainDef =
                  MAIN_HAND_WEAPONS[hero.loadout.mainHand] ?? MAIN_HAND_WEAPONS.gladius_militar;
                const isSupportBlunt = Boolean(mainDef.isSupportItem);
                const basicDmgStatKey = isSupportBlunt
                  ? 'FOR'
                  : mainDef.powerStatOverride ??
                    (derived.isRangedWeapon
                      ? 'DEX'
                      : profId === 'thief' && mainDef.weaponCategory === 'dagger_1h'
                        ? 'AGI'
                        : 'FOR');
                const basicDmgStatVal =
                  !isSupportBlunt && mainDef.useBestOfForAgi
                    ? Math.max(derived.attributes.FOR, derived.attributes.AGI)
                    : derived.attributes[basicDmgStatKey];
                const basicDmgMult = isSupportBlunt ? 2.0 : derived.isRangedWeapon ? 2.1 : 3.0;
                const heroBasicAttackDmg =
                  Math.floor(basicDmgStatVal * basicDmgMult) +
                  (isSupportBlunt ? 6 : derived.weaponDamage);
                const heroMagicPowerEst =
                  Math.floor(derived.attributes.INT * 2.5) + derived.magicGearDamage + 8;
                const rangeBonusFromEffects = derived.weaponRange - mainDef.range;

                return (
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                    {/* LEFT COLUMN: HERO'S 6 EQUIPPED SLOTS & DERIVED STATS */}
                    <div className="lg:col-span-6 ro-window rounded-xl p-4 space-y-4">
                      {/* Classic Ragnarok Alt+Q Equipment Paperdoll */}
                      <HeroPaperdoll
                        heroName={hero.label}
                        profession={profId}
                        gender={hero.gender ?? 'male'}
                        headSpriteId={hero.headSpriteId}
                        loadout={hero.loadout}
                        level={hero.level ?? 1}
                        selectedSlot={chestFilter === 'all' ? null : chestFilter}
                        onSelectSlot={(slot) =>
                          setChestFilter((prev) => (prev === slot ? 'all' : slot))
                        }
                      />

                      <div className="space-y-3 border-b border-[#29406a] pb-3">
                        <div>
                          <p className="text-xs text-[#b5c7e3]">
                            {RACE_DEFINITIONS[hero.race]?.name ?? 'Humano'} · {PROFESSION_DEFINITIONS[profId].name} · {hero.element}
                          </p>
                          <p className="text-[10px] text-sky-300/90 mt-0.5">
                            {PROFESSION_DEFINITIONS[profId].weaponRuleSummary}
                          </p>
                          <p className="font-mono text-[10px] text-[#c7d7f0] tabular-nums mt-0.5">
                            FOR {derived.attributes.FOR} · DEX {derived.attributes.DEX} · AGI {derived.attributes.AGI} · INT {derived.attributes.INT} · VIG {derived.attributes.VIG}
                          </p>
                        </div>
                        <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 text-center font-mono text-[11px] tabular-nums">
                          <div className="rounded border border-[#2c4570] bg-[#0e192d] px-2 py-1">
                            <div className="text-[9px] text-[#8ba5cf]">PV</div>
                            <div className="font-bold text-emerald-400">
                              {curHp}/{derived.maxHp}
                            </div>
                          </div>
                          <div className="rounded border border-[#2c4570] bg-[#0e192d] px-2 py-1">
                            <div className="text-[9px] text-[#8ba5cf]">PM</div>
                            <div className="font-bold text-sky-400">
                              {curPm}/{derived.maxPm}
                            </div>
                          </div>
                          <div
                            className="rounded border border-[#2c4570] bg-[#0e192d] px-2 py-1"
                            title={
                              mainDef.isMagic
                                ? `Ataque Básico Físico: ${heroBasicAttackDmg} · Poder Mágico Estimado: ~${heroMagicPowerEst} (INT + Equip +${derived.magicGearDamage})`
                                : `Ataque Básico: ${heroBasicAttackDmg} (${basicDmgStatKey}×${basicDmgMult} + Arma/Bônus ${isSupportBlunt ? 6 : derived.weaponDamage})`
                            }
                          >
                            <div className="text-[9px] text-[#8ba5cf]">
                              {mainDef.isMagic ? 'DANO F/M' : 'DANO'}
                            </div>
                            <div className="font-bold text-rose-300">
                              {mainDef.isMagic
                                ? `${heroBasicAttackDmg}/${heroMagicPowerEst}M`
                                : heroBasicAttackDmg}
                            </div>
                          </div>
                          <div
                            className="rounded border border-[#2c4570] bg-[#0e192d] px-2 py-1"
                            title={
                              rangeBonusFromEffects > 0
                                ? `Alcance Efetivo: ${derived.weaponRange} caselas (Arma ${mainDef.range} + ${rangeBonusFromEffects} de passivas/equipamentos)`
                                : `Alcance do Ataque Básico: ${derived.weaponRange} casela${derived.weaponRange > 1 ? 's' : ''}`
                            }
                          >
                            <div className="text-[9px] text-[#8ba5cf]">ALCANCE</div>
                            <div className="font-bold text-orange-300">
                              {derived.weaponRange} cas.
                            </div>
                          </div>
                          <div className="rounded border border-[#2c4570] bg-[#0e192d] px-2 py-1">
                            <div className="text-[9px] text-[#8ba5cf]">RD F/M</div>
                            <div className="font-bold text-amber-300">
                              {derived.physicalRd}/{derived.magicRd}
                            </div>
                          </div>
                          <div className="rounded border border-[#2c4570] bg-[#0e192d] px-2 py-1">
                            <div className="text-[9px] text-[#8ba5cf]">ESQ/DC</div>
                            <div className="font-bold text-cyan-300">
                              +{derived.baseFlee}/{17 + derived.attackDcBonus}
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* 6 Classic Equipment Slots (incl. Capacete) */}
                      <div className="space-y-2.5">
                        <div className="text-[11px] font-bold uppercase tracking-wider text-[#f4cc6c]">
                          Slots Equipados (6)
                        </div>
                        {equippedSlots.map(({ slot, itemId, uid, refineLevel, imbuedElement, rarity, rarePassive, epicTrigger, canUnequip, blockedByTwoHand }) => {
                          const info = getGearStatMetrics(
                            slot,
                            itemId,
                            imbuedElement,
                            refineLevel,
                            uid,
                            rarity,
                            rarePassive,
                            epicTrigger,
                          );
                          const isEmpty = itemId === 'none';
                          const slotSetDef =
                            !isEmpty && !blockedByTwoHand
                              ? getItemSetDef(slot, itemId)
                              : null;

                          return (
                            <div
                              key={slot}
                              className={`rounded-lg border p-3 space-y-1.5 ${
                                isEmpty
                                  ? 'border-[#263c63] bg-[#0e182b]/75'
                                  : info.rarity !== 'normal'
                                    ? `${RARITY_BORDER_CLASSES[info.rarity]} bg-[#101c33]`
                                    : slotSetDef
                                      ? 'border-emerald-500/60 bg-[#101f33]'
                                      : 'border-[#334f7d] bg-[#101c33]'
                              }`}
                            >
                              <div className="flex items-start justify-between gap-2.5">
                                <div className="flex items-start gap-2.5 min-w-0">
                                  <EquipmentSlotTile
                                    slot={slot}
                                    itemId={blockedByTwoHand ? 'none' : itemId}
                                    rarity={info.rarity}
                                    refineLevel={refineLevel}
                                    imbuedElement={imbuedElement}
                                    isSetItem={Boolean(slotSetDef)}
                                    size="md"
                                    emptyLabel={blockedByTwoHand ? '2M' : '—'}
                                    onClick={() =>
                                      setChestFilter((prev) => (prev === slot ? 'all' : slot))
                                    }
                                    title={info.name}
                                  />
                                  <div className="min-w-0">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <span className="text-[10px] font-bold uppercase tracking-wider text-[#8fa9d4]">
                                        {SLOT_LABELS[slot]}
                                      </span>
                                      <span className="text-[10px] text-[#7892bf]">
                                        · {info.sublabel}
                                      </span>
                                      {slotSetDef && (
                                        <span className="text-[10px] font-bold uppercase text-emerald-300">
                                          · Conjunto
                                        </span>
                                      )}
                                      {!isEmpty && info.rarity !== 'normal' && (
                                        <span className={`text-[10px] font-bold uppercase ${RARITY_TEXT_CLASSES[info.rarity]}`}>
                                          · {RARITY_LABELS[info.rarity]}
                                        </span>
                                      )}
                                    </div>
                                    <div
                                      className={`text-sm font-bold mt-0.5 truncate ${
                                        isEmpty ? 'text-[#738ab3]' : RARITY_TEXT_CLASSES[info.rarity]
                                      }`}
                                    >
                                      {blockedByTwoHand
                                        ? 'Bloqueado (Arma de 2 Mãos)'
                                        : isEmpty
                                          ? 'Espaço Vazio'
                                          : info.name}
                                    </div>
                                  </div>
                                </div>

                                {canUnequip && !blockedByTwoHand && (
                                  <button
                                    onClick={() => onEquipItem(hero.draftId, slot, 'none')}
                                    className="flex items-center gap-1 rounded border border-[#355282] bg-[#162745] px-2 py-1 text-[11px] font-semibold text-[#d9e5f7] hover:border-rose-400/70 hover:text-rose-200 transition cursor-pointer whitespace-nowrap shrink-0"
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
                                  {slot === 'mainHand' && rangeBonusFromEffects > 0 && (
                                    <span className="text-orange-300">
                                      (Efetivo: Alcance {derived.weaponRange})
                                    </span>
                                  )}
                                </div>
                              )}
                              {!blockedByTwoHand && !isEmpty && info.raritySummary && (
                                <div className={`text-[11px] font-semibold ${RARITY_TEXT_CLASSES[info.rarity]}`}>
                                  {info.raritySummary}
                                </div>
                              )}
                              {slotSetDef && (
                                <div className="text-[11px] font-semibold text-emerald-300">
                                  Conjunto: {slotSetDef.name}
                                </div>
                              )}
                              {!blockedByTwoHand && (
                                <div className="text-[11px] text-[#8b7d69]">{info.note}</div>
                              )}
                            </div>
                          );
                        })}
                      </div>

                      <EquipmentSetSynergyList loadout={hero.loadout} />

                      {/* Individual Hero Backpack (4 + FOR slots, inter-hero transfer outside combat) */}
                      {(() => {
                        const heroFor = getHeroBaseAttributesForRequirements(hero).FOR;
                        const bpCap = getHeroBackpackCapacity(heroFor);
                        const bpUsage = getHeroBackpackUsage(hero.backpack, run.itemInstances, heroFor);
                        const otherHeroes = run.reserveSquad.filter(
                          (h) => h.draftId !== hero.draftId && h.draftId !== run.workContract?.draftId,
                        );
                        const activeRecipientId =
                          transferTargetId && otherHeroes.some((h) => h.draftId === transferTargetId)
                            ? transferTargetId
                            : (otherHeroes[0]?.draftId ?? '');
                        return (
                          <div className="border-t border-[#2e2217] pt-3 space-y-2">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-300">
                                Mochila Individual (FOR {heroFor} → {bpUsage.usedSlots}/{bpCap} espaços)
                              </div>
                              {otherHeroes.length > 0 && onTransferBackpackEntry && (
                                <div className="flex items-center gap-1.5 text-[11px]">
                                  <span className="text-[#9f917c]">Transferir p/:</span>
                                  <select
                                    value={activeRecipientId}
                                    onChange={(e) => setTransferTargetId(e.target.value)}
                                    className="rounded border border-[#4a3723] bg-[#100d0a] px-2 py-0.5 text-[11px] text-[#f4efe6]"
                                  >
                                    {otherHeroes.map((oh) => {
                                      const ohFor = getHeroBaseAttributesForRequirements(oh).FOR;
                                      const ohCap = getHeroBackpackCapacity(ohFor);
                                      const ohUsed = getHeroBackpackUsage(oh.backpack, run.itemInstances, ohFor).usedSlots;
                                      return (
                                        <option key={oh.draftId} value={oh.draftId}>
                                          {oh.label.split(',')[0]} ({ohUsed}/{ohCap})
                                        </option>
                                      );
                                    })}
                                  </select>
                                </div>
                              )}
                            </div>
                            <p className="text-[10px] text-[#9f917c]">
                              Consumíveis empilham até 3 por espaço · Troca entre mochilas disponível somente fora de combate.
                            </p>
                            {(hero.backpack ?? []).length === 0 ? (
                              <div className="rounded-lg border border-[#2f2318] bg-[#110d0a] px-3 py-2 text-[11px] text-[#8b7d69]">
                                Mochila vazia ({bpCap} espaços livres para poções, antídotos e cargas de extração).
                              </div>
                            ) : (
                              <div className="space-y-1.5">
                                {(hero.backpack ?? []).map((entry) => {
                                  const metaItem =
                                    entry.kind === 'consumable' && entry.consumableId
                                      ? CONSUMABLE_CATALOG[entry.consumableId]
                                      : null;
                                  const backpackInst =
                                    entry.kind === 'item'
                                      ? run.itemInstances.find((i) => i.uid === entry.itemUid)
                                      : undefined;
                                  const backpackInstInfo = backpackInst
                                    ? getGearStatMetrics(
                                        backpackInst.slot,
                                        backpackInst.itemId,
                                        backpackInst.imbuedElement,
                                        backpackInst.refineLevel,
                                        backpackInst.uid,
                                        backpackInst.rarity ?? 'normal',
                                        backpackInst.rarePassive,
                                        backpackInst.epicTrigger,
                                      )
                                    : null;
                                  const label =
                                    entry.kind === 'consumable'
                                      ? `${metaItem?.name ?? 'Consumível'} ×${entry.quantity}`
                                      : entry.kind === 'cargo'
                                        ? `${entry.cargoLabel ?? 'Carga Pesada'} (2 espaços)`
                                        : backpackInst
                                          ? formatItemInstanceLabel(backpackInst)
                                          : 'Item';
                                  const outsideConsumableId =
                                    entry.kind === 'consumable' &&
                                    (entry.consumableId === 'potion' ||
                                      entry.consumableId === 'greater_potion' ||
                                      entry.consumableId === 'mana_herb')
                                      ? entry.consumableId
                                      : null;
                                  const canUseOutside =
                                    outsideConsumableId !== null &&
                                    Boolean(onUseConsumableOutside) &&
                                    (outsideConsumableId === 'mana_herb'
                                      ? curPm < derived.maxPm
                                      : curHp < derived.maxHp || Boolean(hero.exhausted));
                                  return (
                                    <div
                                      key={entry.id}
                                      className="flex items-center justify-between gap-2 rounded-lg border border-[#32261b] bg-[#110d0a] px-3 py-1.5 text-xs"
                                    >
                                      <div className="min-w-0">
                                        <span className="font-semibold text-[#f4efe6] truncate block">
                                          {label}
                                        </span>
                                        {metaItem && (
                                          <span className="text-[10px] text-[#9f917c] block truncate">
                                            {metaItem.effectText}
                                          </span>
                                        )}
                                        {backpackInstInfo && backpackInstInfo.stats.length > 0 && (
                                          <span className="font-mono text-[10px] text-amber-200/90 block truncate tabular-nums">
                                            {backpackInstInfo.stats.join(' · ')}
                                          </span>
                                        )}
                                      </div>
                                      <div className="flex items-center gap-1.5 shrink-0">
                                        {outsideConsumableId && onUseConsumableOutside && (
                                          <button
                                            type="button"
                                            disabled={!canUseOutside}
                                            onClick={() =>
                                              onUseConsumableOutside(hero.draftId, outsideConsumableId)
                                            }
                                            className="rounded border border-sky-500/45 bg-sky-950/35 px-2 py-0.5 text-[10px] font-bold text-sky-200 hover:bg-sky-900/45 disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap"
                                          >
                                            Usar
                                          </button>
                                        )}
                                        {entry.kind !== 'cargo' && activeRecipientId && onTransferBackpackEntry && (
                                          <button
                                            type="button"
                                            onClick={() =>
                                              onTransferBackpackEntry(hero.draftId, activeRecipientId, entry.id)
                                            }
                                            className="rounded border border-emerald-500/45 bg-emerald-950/35 px-2 py-0.5 text-[10px] font-bold text-emerald-200 hover:bg-emerald-900/45 whitespace-nowrap"
                                          >
                                            Transferir 1
                                          </button>
                                        )}
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        );
                      })()}

                      {/* Available Skills, Spells & Actions */}
                      <div className="border-t border-[#2e2217] pt-3 space-y-2">
                        <div className="text-[11px] font-bold uppercase tracking-wider text-sky-300">
                          Habilidades, Magias &amp; Ações Disponíveis ({heroSkills.length})
                        </div>
                        <div className="space-y-1.5 max-h-64 overflow-y-auto tactical-scroll pr-1">
                          {heroSkills.map((sk) => {
                            const effCd =
                              sk.category === 'class_skill' && sk.cooldown > 0
                                ? applyDexCooldownReduction(sk.cooldown, derived.attributes.DEX)
                                : sk.cooldown;
                            const dexSaved = Math.max(0, sk.cooldown - effCd);
                            return (
                              <div
                                key={sk.id}
                                className="rounded-lg border border-[#2f2318] bg-[#110d0a] px-3 py-2 text-xs space-y-0.5"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-bold text-[#f4efe6]">{sk.name}</span>
                                  <span className="font-mono text-[10px] font-bold text-amber-300 tabular-nums">
                                    {sk.paCost} PA{sk.pmCost > 0 ? ` · ${sk.pmCost} PM` : ''}
                                    {effCd > 0 ? (
                                      <>
                                        {' · '}Rec {effCd}t
                                        {dexSaved > 0 ? (
                                          <span className="text-emerald-300">
                                            {' '}
                                            (-{dexSaved} DEX)
                                          </span>
                                        ) : null}
                                      </>
                                    ) : null}{' '}
                                    · Alc {sk.useWeaponRange ? derived.weaponRange : sk.range}
                                  </span>
                                </div>
                                <p className="text-[11px] text-[#b7ab98] leading-snug">
                                  {sk.description}
                                </p>
                              </div>
                            );
                          })}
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
                          {unequippedInstances.length} item(ns) guardados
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
                            ['helmet', 'Capacete'],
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
                            {filteredChestEntries.map((inst) => {
                              const info = getGearStatMetrics(
                                inst.slot,
                                inst.itemId,
                                inst.imbuedElement,
                                inst.refineLevel,
                                inst.uid,
                                inst.rarity ?? 'normal',
                                inst.rarePassive,
                                inst.epicTrigger,
                              );
                              const blockedOffHand = inst.slot === 'offHand' && isTwoHanded;
                              const incompatibleMain =
                                inst.slot === 'mainHand' &&
                                !canProfessionUseMainHand(profId, inst.itemId as MainHandId);
                              const incompatibleOff =
                                inst.slot === 'offHand' &&
                                !canProfessionUseOffHand(
                                  profId,
                                  hero.loadout.mainHand,
                                  inst.itemId as OffHandId,
                                );
                              const reqCheck = checkHeroMeetsItemRequirements(hero, inst.slot, inst.itemId);
                              const reqLabel = formatEquipmentRequirements(reqCheck.requirements);
                              const isBlocked =
                                blockedOffHand || incompatibleMain || incompatibleOff || !reqCheck.ok;
                              const instSetDef = getItemSetDef(inst.slot, inst.itemId);

                              return (
                                <div
                                  key={inst.uid}
                                  className={`flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-[#110d0a] p-3 ${
                                    info.rarity !== 'normal'
                                      ? RARITY_BORDER_CLASSES[info.rarity]
                                      : instSetDef
                                        ? 'border-emerald-600/50'
                                        : 'border-[#3a2b1d]'
                                  } ${isBlocked ? 'opacity-60' : ''}`}
                                >
                                  <div className="space-y-1 min-w-0 flex-1">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <span className={`text-xs font-bold ${RARITY_TEXT_CLASSES[info.rarity]}`}>
                                        {info.name}
                                      </span>
                                      <span className="text-[10px] text-[#9f917c]">
                                        · {SLOT_LABELS[inst.slot]} · {info.sublabel}
                                      </span>
                                      {instSetDef && (
                                        <span className="text-[10px] font-bold uppercase text-emerald-300">
                                          · Conjunto
                                        </span>
                                      )}
                                      {info.rarity !== 'normal' && (
                                        <span className={`text-[10px] font-bold uppercase ${RARITY_TEXT_CLASSES[info.rarity]}`}>
                                          · {RARITY_LABELS[info.rarity]}
                                        </span>
                                      )}
                                    </div>
                                    <div className="flex flex-wrap gap-x-2.5 gap-y-0.5 font-mono text-[11px] text-[#d6cbb8] tabular-nums">
                                      {info.stats.map((st, idx) => (
                                        <span key={idx}>{st}</span>
                                      ))}
                                    </div>
                                    {reqLabel && (
                                      <div className={`text-[10px] font-mono ${reqCheck.ok ? 'text-[#9f917c]' : 'text-rose-300 font-semibold'}`}>
                                        Req: {reqLabel} {!reqCheck.ok && reqCheck.reason ? `(${reqCheck.reason})` : ''}
                                      </div>
                                    )}
                                    {info.raritySummary && (
                                      <div className={`text-[10px] font-semibold ${RARITY_TEXT_CLASSES[info.rarity]}`}>
                                        {info.raritySummary}
                                      </div>
                                    )}
                                    {instSetDef && (
                                      <div className="text-[10px] font-semibold text-emerald-300">
                                        Conjunto: {instSetDef.name} · 2p: {instSetDef.tier2Label}
                                      </div>
                                    )}
                                  </div>

                                  <button
                                    disabled={isBlocked}
                                    title={
                                      incompatibleMain || incompatibleOff
                                        ? `Restrito pela profissão ${PROFESSION_DEFINITIONS[profId].name}`
                                        : !reqCheck.ok
                                          ? `Requisitos não atendidos: ${reqCheck.reason ?? ''}`
                                          : blockedOffHand
                                            ? 'Desequipe a arma de 2 Mãos antes de equipar item secundário'
                                            : `Equipar em ${hero.label.split(',')[0]}`
                                    }
                                    onClick={() =>
                                      onEquipItem(hero.draftId, inst.slot, inst.uid)
                                    }
                                    className="rounded-md bg-amber-600 px-3 py-1.5 text-xs font-bold text-[#140e09] hover:bg-amber-500 disabled:opacity-35 transition cursor-pointer disabled:cursor-not-allowed whitespace-nowrap shrink-0"
                                  >
                                    {incompatibleMain || incompatibleOff
                                      ? 'Restrito'
                                      : !reqCheck.ok
                                        ? 'Req. Nv/Attr'
                                        : blockedOffHand
                                          ? 'Requer 1M'
                                          : 'Equipar'}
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
                            {filteredAllyEntries.map(({ inst, ownerName }) => {
                              const info = getGearStatMetrics(
                                inst.slot,
                                inst.itemId,
                                inst.imbuedElement,
                                inst.refineLevel,
                                inst.uid,
                                inst.rarity ?? 'normal',
                                inst.rarePassive,
                                inst.epicTrigger,
                              );
                              const blockedOffHand = inst.slot === 'offHand' && isTwoHanded;
                              const incompatibleMain =
                                inst.slot === 'mainHand' &&
                                !canProfessionUseMainHand(profId, inst.itemId as MainHandId);
                              const incompatibleOff =
                                inst.slot === 'offHand' &&
                                !canProfessionUseOffHand(
                                  profId,
                                  hero.loadout.mainHand,
                                  inst.itemId as OffHandId,
                                );
                              const reqCheck = checkHeroMeetsItemRequirements(hero, inst.slot, inst.itemId);
                              const isBlocked =
                                blockedOffHand || incompatibleMain || incompatibleOff || !reqCheck.ok;
                              const alreadyWearing =
                                getHeroUidForSlot(hero, inst.slot) === inst.uid;
                              const instSetDef = getItemSetDef(inst.slot, inst.itemId);

                              return (
                                <div
                                  key={inst.uid}
                                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#2f2318] bg-[#100d0a] px-3 py-2"
                                >
                                  <div className="space-y-0.5 min-w-0 flex-1">
                                    <div className="flex flex-wrap items-center gap-2 text-xs">
                                      <span className={`font-semibold ${RARITY_TEXT_CLASSES[info.rarity]}`}>
                                        {info.name}
                                      </span>
                                      <span className="text-[10px] text-sky-300">
                                        Em uso por {ownerName}
                                      </span>
                                    </div>
                                    <div className="flex flex-wrap gap-x-2 font-mono text-[10px] text-[#9f917c] tabular-nums">
                                      {info.stats.map((st, sIdx) => (
                                        <span key={sIdx}>{st}</span>
                                      ))}
                                    </div>
                                    {!reqCheck.ok && (
                                      <div className="text-[10px] font-mono text-rose-300">
                                        Req: {reqCheck.reason ?? ''}
                                      </div>
                                    )}
                                    {instSetDef && (
                                      <div className="text-[10px] font-semibold text-emerald-300">
                                        Conjunto: {instSetDef.name}
                                      </div>
                                    )}
                                  </div>

                                  {!alreadyWearing && (
                                    <button
                                      disabled={isBlocked}
                                      onClick={() =>
                                        onEquipItem(hero.draftId, inst.slot, inst.uid)
                                      }
                                      className="flex items-center gap-1 rounded border border-sky-500/45 bg-sky-950/35 px-2.5 py-1 text-[11px] font-bold text-sky-200 hover:bg-sky-900/45 disabled:opacity-35 transition cursor-pointer disabled:cursor-not-allowed whitespace-nowrap shrink-0"
                                    >
                                      <ArrowRightLeft className="w-3 h-3" />
                                      {incompatibleMain || incompatibleOff
                                        ? 'Restrito'
                                        : !reqCheck.ok
                                          ? 'Req.'
                                          : 'Trocar'}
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

          {/* TAB 4: SKILL TREE (HABILIDADES) */}
          {tab === 'skills' && activeInventoryHero && (
            <div className="space-y-4">
              {/* Hero Selector Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#3a2b1d] bg-[#15110d] p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#9f917c] mr-1">
                    Personagem:
                  </span>
                  {run.reserveSquad.map((hero) => {
                    const active = hero.draftId === activeInventoryHero.draftId;
                    const pts = hero.skillPoints ?? 0;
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
                          aptitude={resolveProfessionId(hero.profession)}
                          className="w-3.5 h-3.5"
                        />
                        {hero.label.split(',')[0]}
                        <span className="font-mono text-[10px] tabular-nums opacity-85">
                          Nv{hero.level ?? 1}
                          {pts > 0 ? ` · ${pts}pt` : ''}
                        </span>
                      </button>
                    );
                  })}
                </div>
                <span className="text-[11px] text-[#b7ab98]">
                  Distribua pontos de habilidade livremente conforme os pré-requisitos · Redistribuição: {RESPEC_GOLD_COST} Ouro
                </span>
              </div>

              <SkillTreePanel
                draft={activeInventoryHero}
                metaBonus={sanctuary}
                isRunMode={true}
                respecCostGold={RESPEC_GOLD_COST}
                canAffordRespec={run.gold >= RESPEC_GOLD_COST}
                availableManuals={run.skillManuals}
                onInvestSkill={(skillId) =>
                  onInvestSkill(activeInventoryHero.draftId, skillId)
                }
                onInvestAttribute={(attr) =>
                  onInvestAttribute(activeInventoryHero.draftId, attr)
                }
                onRespec={() => onRespecHero(activeInventoryHero.draftId)}
                onUseManual={() => onUseSkillManual(activeInventoryHero.draftId)}
              />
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

                  {/* Ferreiro: Aprimoramento (+1 até +5 · Oridecon & Elunium) */}
                  <div className="rounded-xl border border-[#4a3723] bg-[#17130f] p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#2e2217] pb-2.5">
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                          <Hammer className="w-4 h-4 text-orange-300" />
                          <h2 className="font-display text-sm font-bold text-[#f7f1e3]">
                            Ferreiro Geométrico (Teto Ato {run.currentAct ?? 1}: +{actRefineCap} · Máx +{MAX_REFINE_LEVEL})
                          </h2>
                        </div>
                        <p className="text-xs text-[#b7ab98]">
                          Custo geométrico em Fragmentos de Forja (1 → 2 → 4 → 8 → 16) · Chances seguras: 100% / 90% / 80% / 70% / 60% · Falha nunca quebra ou regride o item.
                        </p>
                      </div>
                      <div className="flex items-center gap-3 font-mono text-xs font-bold tabular-nums shrink-0">
                        <span className="flex items-center gap-1 text-orange-300">
                          <Gem className="w-3.5 h-3.5 text-orange-400" />
                          Frag. Forja: {run.forgeFragments ?? (run.oridecon ?? 0) + (run.elunium ?? 0)}
                        </span>
                      </div>
                    </div>

                    {run.lastRefineResult && (
                      <div
                        className={`rounded-lg border px-3.5 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2 ${
                          run.lastRefineResult.success
                            ? 'border-emerald-500/50 bg-emerald-950/35 text-emerald-100'
                            : 'border-rose-500/50 bg-rose-950/35 text-rose-100'
                        }`}
                      >
                        <span>
                          <strong
                            className={
                              run.lastRefineResult.success ? 'text-emerald-300' : 'text-rose-300'
                            }
                          >
                            {run.lastRefineResult.success ? 'SUCESSO NA FORJA:' : 'FALHA NA FORJA:'}
                          </strong>{' '}
                          {run.lastRefineResult.itemLabel}{' '}
                          {run.lastRefineResult.success
                            ? `subiu de +${run.lastRefineResult.prevLevel} para +${run.lastRefineResult.nextLevel}!`
                            : `permaneceu em +${run.lastRefineResult.prevLevel} (fragmentos consumidos, item intacto).`}
                        </span>
                        <span className="font-mono text-[11px] tabular-nums opacity-90">
                          Chance {run.lastRefineResult.chancePct}% · Rolagem {run.lastRefineResult.roll}/100 · -{run.lastRefineResult.cost} Frag.
                        </span>
                      </div>
                    )}

                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-72 overflow-y-auto tactical-scroll pr-1">
                      {refinableInstances.map((inst) => {
                        const mat = getRefineMaterialForItem(inst.slot, inst.itemId);
                        if (!mat) return null;
                        const owner = findEquippedHeroForInstance(run.reserveSquad, inst);
                        const isMaxGlobal = inst.refineLevel >= MAX_REFINE_LEVEL;
                        const isAtActCap = inst.refineLevel >= actRefineCap;
                        const cost = getRefineCost(inst.refineLevel);
                        const chance = getRefineSuccessChance(inst.refineLevel);
                        const stock = run.forgeFragments ?? (mat === 'oridecon' ? run.oridecon ?? 0 : run.elunium ?? 0);
                        const canRefine = !isMaxGlobal && !isAtActCap && stock >= cost;
                        const bonusText = getRefineBonusSummary(
                          inst.slot,
                          inst.itemId,
                          inst.refineLevel,
                        );
                        return (
                          <div
                            key={inst.uid}
                            className="flex flex-col justify-between gap-2 rounded-lg border border-[#36281b] bg-[#110d0a] px-3 py-2.5 text-xs"
                          >
                            <div className="space-y-0.5">
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-bold text-[#f4efe6] truncate">
                                  {formatItemInstanceLabel(inst, true)}
                                </span>
                                <span className="text-[10px] text-[#9f917c] shrink-0">
                                  {owner ? owner.label.split(',')[0] : 'No Baú'}
                                </span>
                              </div>
                              <div className="text-[11px] text-[#b7ab98]">
                                {bonusText}
                              </div>
                              {!isMaxGlobal && !isAtActCap && (
                                <div className="font-mono text-[10px] tabular-nums text-[#d6cbb8]">
                                  Próx: +{inst.refineLevel + 1} · Custo {cost} Frag. · Acerto {chance}%
                                </div>
                              )}
                            </div>

                            {isMaxGlobal ? (
                              <span className="text-center font-mono text-[11px] font-bold text-emerald-300 py-1">
                                MÁXIMO (+{MAX_REFINE_LEVEL})
                              </span>
                            ) : isAtActCap ? (
                              <span className="text-center font-mono text-[11px] font-bold text-amber-300/90 py-1">
                                TETO ATO {run.currentAct ?? 1} (+{actRefineCap})
                              </span>
                            ) : (
                              <button
                                onClick={() => onRefineItem(inst.uid)}
                                disabled={!canRefine}
                                className="w-full rounded border border-orange-500/50 bg-orange-950/35 px-2.5 py-1.5 text-[11px] font-bold text-orange-200 hover:bg-orange-900/45 transition cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed whitespace-nowrap font-mono tabular-nums"
                              >
                                Aprimorar (+{inst.refineLevel + 1}) · {cost} Frag. · {chance}%
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Ferreiro: Imbuir Arma Melee, Imbuir Armadura & Vender Excedentes */}
                  <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                    <div className="rounded-xl border border-[#4a3723] bg-[#17130f] p-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Hammer className="w-4 h-4 text-amber-300" />
                          <h2 className="font-display text-sm font-bold text-[#f7f1e3]">
                            Encantar Arma Melee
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
                        Apenas armas corpo a corpo podem ser encantadas (arcos, bestas, armas de fogo, cajados, varinhas e tomos não recebem elemento).
                      </p>
                      <div className="space-y-2 max-h-60 overflow-y-auto tactical-scroll">
                        {imbueableWeaponInstances.length === 0 ? (
                          <div className="rounded-lg border border-[#2e2217] bg-[#110d0a] p-4 text-center text-xs text-[#8b7d69]">
                            Nenhuma arma corpo a corpo elegível no inventário.
                          </div>
                        ) : (
                          imbueableWeaponInstances.map((inst) => {
                            const def = MAIN_HAND_WEAPONS[inst.itemId as MainHandId];
                            const baseCost = def.rarity === 'rare' ? 40 : 28;
                            const cost = getEffectiveMarketPrice(run, baseCost);
                            const curImbue = inst.imbuedElement ?? 'Neutro';
                            const owner = findEquippedHeroForInstance(run.reserveSquad, inst);
                            const canPay = run.gold >= cost && curImbue !== selectedImbueElem;
                            return (
                              <div
                                key={inst.uid}
                                className="flex items-center justify-between gap-2 rounded-lg border border-[#36281b] bg-[#110d0a] px-3 py-2 text-xs"
                              >
                                <div className="min-w-0">
                                  <div className="font-bold text-[#f4efe6] truncate">
                                    {formatItemInstanceLabel(inst)}
                                  </div>
                                  <div className="text-[11px] text-[#9f917c]">
                                    {owner ? owner.label.split(',')[0] : 'No Baú'} · Atual:{' '}
                                    <span className="text-amber-300 font-semibold">{curImbue}</span>
                                  </div>
                                </div>
                                <button
                                  onClick={() => onImbueItem(inst.uid, selectedImbueElem)}
                                  disabled={!canPay}
                                  className="rounded border border-amber-500/45 bg-amber-950/35 px-2.5 py-1.5 text-[11px] font-bold text-amber-200 hover:bg-amber-900/45 disabled:opacity-35 transition cursor-pointer disabled:cursor-not-allowed whitespace-nowrap shrink-0 font-mono tabular-nums"
                                >
                                  Imbuir ({cost}G)
                                </button>
                              </div>
                            );
                          })
                        )}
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
                        Altera o elemento defensivo apenas da peça selecionada (cada armadura tem seu número único [N]).
                      </p>
                      <div className="space-y-2 max-h-60 overflow-y-auto tactical-scroll">
                        {imbueableArmorInstances.map((inst) => {
                          const def = ARMORS[inst.itemId as ArmorId];
                          const baseCost = def.physicalRd >= 10 ? 35 : 24;
                          const cost = getEffectiveMarketPrice(run, baseCost);
                          const curElem = inst.imbuedElement ?? 'Neutro';
                          const owner = findEquippedHeroForInstance(run.reserveSquad, inst);
                          const canPay = run.gold >= cost && curElem !== selectedArmorElem;
                          return (
                            <div
                              key={inst.uid}
                              className="flex items-center justify-between gap-2 rounded-lg border border-[#36281b] bg-[#110d0a] px-3 py-2 text-xs"
                            >
                              <div className="min-w-0">
                                <div className="font-bold text-[#f4efe6] truncate">
                                  {formatItemInstanceLabel(inst)}
                                </div>
                                <div className="text-[11px] text-[#9f917c]">
                                  {owner ? owner.label.split(',')[0] : 'No Baú'} · Defesa:{' '}
                                  <span className="text-sky-300 font-semibold">{curElem}</span>
                                </div>
                              </div>
                              <button
                                onClick={() => onImbueItem(inst.uid, selectedArmorElem)}
                                disabled={!canPay}
                                className="rounded border border-sky-500/45 bg-sky-950/35 px-2.5 py-1.5 text-[11px] font-bold text-sky-200 hover:bg-sky-900/45 disabled:opacity-35 transition cursor-pointer disabled:cursor-not-allowed whitespace-nowrap shrink-0 font-mono tabular-nums"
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
                          Vender Excedentes ({merchantEconomyPct > 0 ? `+${merchantEconomyPct}% Superfaturar` : '50% Ouro'})
                        </h2>
                      </div>
                      <p className="text-xs text-[#b7ab98]">
                        Cada peça livre no baú pode ser vendida individualmente por Ouro imediato.
                      </p>
                      {unequippedInstances.length === 0 ? (
                        <div className="rounded-lg border border-[#2e2217] bg-[#110d0a] p-4 text-center text-xs text-[#8b7d69]">
                          Nenhum equipamento excedente no baú no momento.
                        </div>
                      ) : (
                        <div className="space-y-2 max-h-60 overflow-y-auto tactical-scroll">
                          {unequippedInstances.map((inst) => {
                            const val = getEffectiveSellValueForItem(
                              run,
                              inst.slot,
                              inst.itemId,
                              inst.refineLevel,
                            );
                            return (
                              <div
                                key={inst.uid}
                                className="flex items-center justify-between gap-2 rounded-lg border border-[#36281b] bg-[#110d0a] px-3 py-2 text-xs"
                              >
                                <div className="min-w-0">
                                  <div className="font-bold text-[#f4efe6] truncate">
                                    {formatItemInstanceLabel(inst, true)}
                                  </div>
                                  <div className="text-[11px] text-[#9f917c]">
                                    {SLOT_LABELS[inst.slot]} · No Baú
                                  </div>
                                </div>
                                <button
                                  onClick={() => onSellItem(inst.uid)}
                                  className="rounded border border-emerald-500/45 bg-emerald-950/35 px-2.5 py-1.5 text-[11px] font-bold text-emerald-300 hover:bg-emerald-900/45 transition cursor-pointer whitespace-nowrap shrink-0 font-mono tabular-nums"
                                >
                                  Vender (+{val}G)
                                </button>
                              </div>
                            );
                          })}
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
                        {merchantEconomyPct > 0 && (
                          <span className="font-mono text-[11px] font-bold text-emerald-300">
                            · Desconto Mercador -{merchantEconomyPct}%
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-3">
                        <button
                          type="button"
                          disabled={run.gold < MARKET_RESTOCK_GOLD_COST}
                          onClick={onResetMarketOffers}
                          title={`Gasta ${MARKET_RESTOCK_GOLD_COST} Ouro para sortear novos itens à venda no Mercador`}
                          className="flex items-center gap-1.5 rounded-lg border border-amber-500/55 bg-amber-950/35 px-2.5 py-1 text-[11px] font-bold text-amber-200 hover:bg-amber-900/45 disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer whitespace-nowrap"
                        >
                          <RotateCcw className="w-3.5 h-3.5 text-amber-300" />
                          Resetar Itens ({MARKET_RESTOCK_GOLD_COST} Ouro)
                        </button>
                        <span className="font-mono text-xs font-bold text-amber-300 tabular-nums">
                          Seu Ouro: {run.gold}
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                      {run.marketOffers.map((offer) => {
                        const bought = Boolean(offer.purchased);
                        const isMercenary = offer.kind === 'mercenary';
                        const mercLvl = offer.mercenaryLevel ?? offer.mercenaryDraft?.level ?? 1;
                        const defaultDur = offer.mercenaryDefaultCombats ?? 3;
                        const selectedDur = mercenaryDurations[offer.id] ?? defaultDur;
                        const rawPrice = isMercenary
                          ? (() => {
                              const defaultCalc = calculateMercenaryContractPrice(mercLvl, defaultDur, 1.0);
                              const discountRatio = defaultCalc > 0 ? offer.price / defaultCalc : 1.0;
                              return calculateMercenaryContractPrice(mercLvl, selectedDur, discountRatio);
                            })()
                          : offer.price;
                        const effectivePrice = getEffectiveMarketPrice(run, rawPrice);
                        const rosterFull = isMercenary && run.reserveSquad.length >= 6;
                        const canAfford = !bought && !rosterFull && run.gold >= effectivePrice;
                        const offerRarity = offer.rarity ?? 'normal';
                        const offerSet = getOfferOrRewardSetDef(offer);
                        return (
                          <div
                            key={offer.id}
                            className={`flex flex-col justify-between rounded-lg border p-3.5 space-y-3 ${
                              bought
                                ? 'border-emerald-600/35 bg-[#111713] opacity-65'
                                : offerRarity !== 'normal'
                                  ? `${RARITY_BORDER_CLASSES[offerRarity]} bg-[#110d0a]`
                                  : offerSet
                                    ? 'border-emerald-600/50 bg-[#110d0a]'
                                    : isMercenary
                                      ? 'border-sky-500/45 bg-[#10151b]'
                                      : 'border-[#3a2b1d] bg-[#110d0a]'
                            }`}
                          >
                            <div className="space-y-1.5">
                              <div className="flex items-center justify-between gap-2">
                                <span
                                  className={`text-xs font-bold flex items-center gap-1.5 ${
                                    offerRarity !== 'normal'
                                      ? RARITY_TEXT_CLASSES[offerRarity]
                                      : 'text-[#f7f1e3]'
                                  }`}
                                >
                                  {isMercenary ? (
                                    <UserPlus className="w-3.5 h-3.5 text-sky-300 shrink-0" />
                                  ) : offer.kind === 'potion' ||
                                    offer.kind === 'greater_potion' ||
                                    offer.kind === 'mana_herb' ||
                                    offer.kind === 'antidote' ||
                                    offer.kind === 'elemental_oil' ||
                                    offer.kind === 'ward_scroll' ? (
                                    <FlaskConical className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                                  ) : offer.kind === 'oridecon' || offer.kind === 'forge_fragment' ? (
                                    <Gem className="w-3.5 h-3.5 text-orange-300 shrink-0" />
                                  ) : offer.kind === 'elunium' ? (
                                    <Gem className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
                                  ) : offer.kind === 'skill_manual' ? (
                                    <BookOpen className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                                  ) : (
                                    <Shield className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                                  )}
                                  {offer.title}
                                </span>
                                <span className="font-mono text-xs font-bold text-amber-300 tabular-nums shrink-0">
                                  {effectivePrice}G
                                </span>
                              </div>
                              <p className="text-[11px] text-[#b7ab98] leading-snug">
                                {offer.subtitle}
                              </p>
                              {isMercenary && !bought && (
                                <div className="space-y-1 pt-1">
                                  <div className="text-[10px] font-semibold text-sky-200">
                                    Duração do Contrato (Nv {mercLvl}):
                                  </div>
                                  <div className="grid grid-cols-3 gap-1">
                                    {[2, 3, 5].map((dur) => (
                                      <button
                                        key={dur}
                                        type="button"
                                        onClick={() =>
                                          setMercenaryDurations((prev) => ({
                                            ...prev,
                                            [offer.id]: dur,
                                          }))
                                        }
                                        className={`rounded border px-2 py-1 text-[10px] font-mono font-bold transition cursor-pointer ${
                                          selectedDur === dur
                                            ? 'border-sky-400 bg-sky-500/25 text-sky-100'
                                            : 'border-[#3a2f24] bg-[#16120e] text-[#b7ab98] hover:border-sky-500/45'
                                        }`}
                                      >
                                        {dur} comb.
                                      </button>
                                    ))}
                                  </div>
                                  {rosterFull && (
                                    <div className="text-[10px] text-rose-300">
                                      Companhia cheia (6/6 heróis).
                                    </div>
                                  )}
                                </div>
                              )}
                              {offerSet && (
                                <div className="border-l-2 border-emerald-500/60 pl-2 space-y-0.5 text-[10px]">
                                  <div className="font-bold text-emerald-300">
                                    Conjunto: {offerSet.name} ({offerSet.pieces.length} peças)
                                  </div>
                                  <div className="text-[#c9beab] leading-snug">
                                    <span className="font-mono text-emerald-300">2p:</span>{' '}
                                    {offerSet.tier2Label}
                                  </div>
                                  {offerSet.tier3Label && (
                                    <div className="text-[#a89c88] leading-snug">
                                      <span className="font-mono text-emerald-300">3p:</span>{' '}
                                      {offerSet.tier3Label}
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>

                            {bought ? (
                              <div className="flex items-center gap-1 text-[11px] font-bold text-emerald-400">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                {isMercenary ? 'Contratado' : 'Adquirido'}
                              </div>
                            ) : (
                              <button
                                onClick={() =>
                                  onBuyMarketOffer(offer.id, isMercenary ? selectedDur : undefined)
                                }
                                disabled={!canAfford}
                                className={`w-full rounded-md px-3 py-1.5 text-xs font-bold transition cursor-pointer disabled:cursor-not-allowed ${
                                  canAfford
                                    ? isMercenary
                                      ? 'bg-sky-500 text-[#0b151c] hover:bg-sky-400'
                                      : 'bg-amber-600 text-[#140e09] hover:bg-amber-500'
                                    : 'border border-[#36281b] bg-[#19130e] text-[#8b7d69] opacity-70'
                                }`}
                              >
                                <Flame className="w-3 h-3 inline mr-1" />
                                {isMercenary
                                  ? `Contratar ${selectedDur} comb. (${effectivePrice} Ouro)`
                                  : `Comprar (${effectivePrice} Ouro)`}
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
      {/* Retire Adventurers & Spiritual Chest Modal (available anytime) */}
      {showRetireModal && onRetireAdventurers && (
        <RetireAdventurersModal
          run={run}
          currentChestCount={metaProgress.spiritualChest?.length ?? 0}
          onCancel={() => setShowRetireModal(false)}
          onConfirmRetire={(selectedUids) => {
            setShowRetireModal(false);
            onRetireAdventurers(selectedUids);
          }}
        />
      )}
    </div>
  );
};
