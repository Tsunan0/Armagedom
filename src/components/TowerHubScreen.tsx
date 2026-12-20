import React, { useEffect, useState } from 'react';
import {
  Archive,
  ArrowRightLeft,
  Backpack,
  BookOpen,
  CheckCircle2,
  Coins,
  Crown,
  FlaskConical,
  Flame,
  Gem,
  Hammer,
  Heart,
  Layers,
  Lock,
  RotateCcw,
  Settings2,
  Shield,
  ShoppingBag,
  Skull,
  Sparkles,
  Swords,
  Trash2,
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
import { AiPersonaId, getDefaultPersonaForUnit } from '../game/aiPersonas';
import {
  CONSUMABLE_CATALOG,
  getHeroBackpackCapacity,
  getHeroBackpackUsage,
} from '../game/backpack';
import { computeDerivedUnitStats } from '../game/classes';
import { ELEMENT_META, WEATHER_META } from '../game/elements';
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
  canImbueElementOnItem,
  findEquippedHeroForInstance,
  formatItemInstanceLabel,
  formatRefinedName,
  getGeometricWeaponRefineBonus,
  getHeroUidForSlot,
  getRarityBonusSummary,
  getRefineBonusSummary,
  getRefineCost,
  getRefineMaterialForItem,
  getRefineSuccessChance,
  getTowerRefineCap,
  MAX_REFINE_LEVEL,
} from '../game/itemInstances';
import { ARENA_DENSITY_META } from '../game/mapGenerator';
import { getUnitSkills } from '../game/monsters';
import { PROFESSION_DEFINITIONS, resolveProfessionId } from '../game/professions';
import { RACE_DEFINITIONS } from '../game/races';
import {
  applyDexCooldownReduction,
  getMerchantEconomyPctFromSquad,
  RESPEC_GOLD_COST,
} from '../game/skillTree';
import {
  canAnyTowerHeroCarryConsumable,
  getTowerEffectiveMarketPrice,
  getTowerEffectiveSellValue,
  getTowerHealerPrices,
  TOWER_MAX_COMBAT_PARTY,
} from '../game/towerManager';
import {
  EquipmentSetSynergyList,
  getItemSetDef,
  getOfferOrRewardSetDef,
} from './EquipmentSetPanel';
import {
  AmuletId,
  ArenaBiome,
  ArmorId,
  AttributeKey,
  ConsumableId,
  ElementType,
  EpicTriggerBonus,
  EquipmentSlotKey,
  HelmetId,
  ItemRarity,
  MainHandId,
  OffHandId,
  RarePassiveBonus,
  RingId,
  TowerRecord,
  TowerState,
} from '../game/types';
import { AutoPersonaDropdown } from './AutoPersonaDropdown';
import { AptitudeIcon } from './SetupOverlay';
import { SkillTreePanel } from './SkillTreePanel';

const BIOME_LABELS: Record<ArenaBiome, { name: string; accent: string }> = {
  default: { name: 'Salão de Pedra', accent: 'text-amber-300' },
  forest: { name: 'Floresta Suspensa', accent: 'text-emerald-300' },
  cavern: { name: 'Cripta Subterrânea', accent: 'text-violet-300' },
  snow: { name: 'Pináculo Gelado', accent: 'text-cyan-300' },
  volcanic: { name: 'Forja Vulcânica', accent: 'text-orange-300' },
  prontera_meadow: { name: 'Prado de Prontera', accent: 'text-lime-300' },
  prontera_woods: { name: 'Mata Fechada', accent: 'text-emerald-300' },
  prontera_sewers: { name: 'Esgotos de Prontera', accent: 'text-teal-300' },
  climax_sanctuary: { name: 'Santuário em Ruínas', accent: 'text-amber-200' },
  climax_profane: { name: 'Ruínas Profanadas', accent: 'text-purple-300' },
  payon_fields: { name: 'Campos de Payon', accent: 'text-amber-300' },
  payon_clearing: { name: 'Clareira Ancestral', accent: 'text-orange-300' },
  payon_cave: { name: 'Caverna de Payon', accent: 'text-sky-300' },
  payon_temple: { name: 'Salão do Templo', accent: 'text-violet-300' },
};

const IMBUE_ELEMENTS: ElementType[] = ['Fogo', 'Água', 'Vento', 'Terra', 'Sagrado', 'Sombrio', 'Neutro'];

const TOWER_SLOT_LABELS: Record<EquipmentSlotKey, string> = {
  mainHand: 'Mão Principal',
  offHand: 'Mão Secundária',
  armor: 'Armadura',
  helmet: 'Capacete',
  ring: 'Anel',
  amulet: 'Amuleto',
};

function getTowerGearStatMetrics(
  slot: EquipmentSlotKey,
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
    const dmgBonus = w.isMagic ? 0 : refineDmg + rarityNumBonus;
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

interface TowerHubScreenProps {
  tower: TowerState;
  record: TowerRecord;
  muted: boolean;
  onToggleDeploy: (draftId: string) => void;
  onSetHeroAutoPersona?: (
    draftId: string,
    personaId: AiPersonaId | null,
    targetDraftId?: string | null,
  ) => void;
  onInvestSkill: (draftId: string, skillId: string) => void;
  onInvestAttribute: (draftId: string, attr: AttributeKey) => void;
  onRespecHero: (draftId: string) => void;
  onUseSkillManual: (draftId: string) => void;
  onEquipItem: (
    draftId: string,
    slot: EquipmentSlotKey,
    targetUidOrNone: number | 'none' | 'unarmed_fists',
  ) => void;
  onTransferBackpackEntry?: (
    fromDraftId: string,
    toDraftId: string,
    entryId: string,
  ) => void;
  onUsePotion: (draftId: string) => void;
  onUseConsumableOutside?: (
    draftId: string,
    consumableId: 'potion' | 'greater_potion' | 'mana_herb',
  ) => void;
  onBuyMarketOffer: (offerId: string) => void;
  onResetMarketOffers: () => void;
  onSellItem: (uid: number) => void;
  onImbueItem: (uid: number, element: ElementType) => void;
  onRefineItem: (uid: number) => void;
  onHealAtPause: (mode: 'single' | 'all', draftId?: string) => void;
  onFinishPause: () => void;
  onEnterNextFloor: () => void;
  onToggleMute: () => void;
  onBackToMenu: () => void;
  onAbandonTower: () => void;
}

export const TowerHubScreen: React.FC<TowerHubScreenProps> = ({
  tower,
  record,
  muted,
  onToggleDeploy,
  onSetHeroAutoPersona,
  onInvestSkill,
  onInvestAttribute,
  onRespecHero,
  onUseSkillManual,
  onEquipItem,
  onTransferBackpackEntry,
  onUsePotion,
  onUseConsumableOutside,
  onBuyMarketOffer,
  onResetMarketOffers,
  onSellItem,
  onImbueItem,
  onRefineItem,
  onHealAtPause,
  onFinishPause,
  onEnterNextFloor,
  onToggleMute,
  onBackToMenu,
  onAbandonTower,
}) => {
  const [tab, setTab] = useState<'floor' | 'skills' | 'gear' | 'pause' | 'memorial'>(
    tower.pauseActive && tower.floor > 1 ? 'pause' : 'floor',
  );
  const [selectedHeroId, setSelectedHeroId] = useState<string>(
    tower.roster[0]?.draftId ?? '',
  );
  const [chestFilter, setChestFilter] = useState<'all' | EquipmentSlotKey>('all');
  const [transferTargetId, setTransferTargetId] = useState<string>('');
  const [selectedImbueElem, setSelectedImbueElem] = useState<ElementType>('Fogo');

  useEffect(() => {
    if (!tower.roster.some((h) => h.draftId === selectedHeroId) && tower.roster[0]) {
      setSelectedHeroId(tower.roster[0].draftId);
    }
  }, [tower.roster, selectedHeroId]);

  const selectedHero =
    tower.roster.find((h) => h.draftId === selectedHeroId) ?? tower.roster[0];

  const totalUnspentSkillPoints = tower.roster.reduce(
    (sum, h) => sum + (h.skillPoints ?? 0),
    0,
  );
  const totalUnspentAttributePoints = tower.roster.reduce(
    (sum, h) => sum + (h.attributePoints ?? 0),
    0,
  );
  const totalUnspentProgressPoints =
    totalUnspentSkillPoints + totalUnspentAttributePoints;
  const economyPct = getMerchantEconomyPctFromSquad(tower.roster);
  const respecCost = getTowerEffectiveMarketPrice(tower, RESPEC_GOLD_COST);
  const healerPrices = getTowerHealerPrices(tower);

  const spec = tower.currentFloorSpec;
  const biomeMeta = BIOME_LABELS[spec.biome];
  const nextPauseAfterFloor = Math.ceil(tower.floor / 3) * 3;
  const nextBossFloor = Math.ceil(tower.floor / 5) * 5;

  const allInstances = tower.itemInstances ?? [];
  const unequippedInstances = allInstances.filter(
    (inst) => !findEquippedHeroForInstance(tower.roster, inst),
  );
  const refinableInstances = allInstances.filter(
    (inst) => getRefineMaterialForItem(inst.slot, inst.itemId) !== null,
  );
  const towerRefineCap = getTowerRefineCap(tower.floor);
  const imbueableInstances = allInstances.filter((inst) =>
    canImbueElementOnItem(inst.slot, inst.itemId),
  );

  const anyWounded = tower.roster.some(
    (h) => h.startingHp !== undefined || h.startingPm !== undefined,
  );

  return (
    <div className="pointer-events-auto fixed inset-0 z-20 flex flex-col bg-[#0b1220] text-[#f2f6fc] overflow-hidden">
      {/* Top Bar */}
      <header className="ro-header flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-3 shrink-0 shadow-lg">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg border-2 border-[#f4cc6c]/75 bg-[#152d5c] text-[#f4cc6c] shrink-0 shadow">
            <Layers className="w-5 h-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-display text-base sm:text-lg font-bold tracking-wide text-[#f8f4e8] drop-shadow-sm">
                TORRE INFINITA · ANDAR {tower.floor}
              </h1>
              {spec.isBossFloor && (
                <span className="text-[11px] font-bold text-amber-300 flex items-center gap-1">
                  <Crown className="w-3.5 h-3.5" />
                  Andar de Chefe
                </span>
              )}
              {record.highestFloorCleared > 0 && (
                <span className="text-[11px] font-mono text-indigo-300 tabular-nums">
                  · Recorde: Andar {record.highestFloorCleared}
                </span>
              )}
            </div>
            <p className="text-[11px] text-[#a79c8e]">
              Morte Permanente · PV Persistente · Posições Aleatórias · {tower.roster.length} vivo(s) / {tower.fallenHeroes.length} caído(s)
            </p>
          </div>
        </div>

        {/* Resources + Nav Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap items-center gap-3 rounded-lg border border-[#3a2b1d] bg-[#100d0b] px-3 py-1.5 text-xs font-mono tabular-nums">
            <span className="flex items-center gap-1 font-bold text-amber-300" title="Ouro da Torre">
              <Coins className="w-3.5 h-3.5" />
              {tower.gold}
            </span>
            <span className="flex items-center gap-1 font-bold text-orange-300" title="Oridecon (Aprimora Armas)">
              <Gem className="w-3.5 h-3.5 text-orange-400" />
              Ori: {tower.oridecon ?? 0}
            </span>
            <span className="flex items-center gap-1 font-bold text-cyan-300" title="Elunium (Aprimora Armaduras e Escudos)">
              <Gem className="w-3.5 h-3.5 text-cyan-400" />
              Elu: {tower.elunium ?? 0}
            </span>
            <span className="flex items-center gap-1 font-bold text-emerald-300" title="Poções de Cura nas Mochilas (+36 PV)">
              <FlaskConical className="w-3.5 h-3.5" />
              {tower.potions}
            </span>
            {(tower.greaterPotions ?? 0) > 0 && (
              <span className="text-emerald-200 font-semibold" title="Poções Superiores nas Mochilas (+72 PV)">
                Sup: {tower.greaterPotions}
              </span>
            )}
            {(tower.manaHerbs ?? 0) > 0 && (
              <span className="text-sky-300 font-semibold" title="Ervas Azuis nas Mochilas (+8 PM)">
                Erva: {tower.manaHerbs}
              </span>
            )}
            <span className="text-teal-300 font-semibold" title="Antídotos Purificadores nas Mochilas">
              Ant: {tower.antidotes}
            </span>
            {(tower.elementalOils ?? 0) > 0 && (
              <span className="text-orange-300 font-semibold" title="Óleos Elementais nas Mochilas">
                Óleo: {tower.elementalOils}
              </span>
            )}
            {(tower.wardScrolls ?? 0) > 0 && (
              <span className="text-violet-300 font-semibold" title="Pergaminhos de Barreira nas Mochilas">
                Perg: {tower.wardScrolls}
              </span>
            )}
            {tower.skillManuals > 0 && (
              <span className="text-indigo-300 font-bold flex items-center gap-1" title="Manuais de Técnica (+1 pt hab)">
                <BookOpen className="w-3.5 h-3.5" />
                {tower.skillManuals}
              </span>
            )}
          </div>

          <button
            onClick={onToggleMute}
            title={muted ? 'Ativar Som' : 'Silenciar Som'}
            className="rounded-lg border border-[#4a3723] bg-[#1e1813] p-2 text-[#e7ded0] hover:bg-[#2a211a] transition cursor-pointer shrink-0"
          >
            {muted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4 text-emerald-400" />}
          </button>

          <button
            onClick={onBackToMenu}
            className="flex items-center gap-1.5 rounded-lg border border-[#4a3723] bg-[#1e1813] px-3 py-1.5 text-xs font-semibold text-[#e7ded0] hover:bg-[#2a211a] transition cursor-pointer whitespace-nowrap shrink-0"
          >
            <Settings2 className="w-3.5 h-3.5" />
            Menu
          </button>

          <button
            onClick={onAbandonTower}
            title="Encerrar e descartar esta escalada"
            className="flex items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-950/30 px-2.5 py-1.5 text-xs font-semibold text-rose-300 hover:bg-rose-900/40 transition cursor-pointer whitespace-nowrap shrink-0"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Abandonar
          </button>
        </div>
      </header>

      {/* Tab Bar */}
      <nav className="flex flex-wrap items-center justify-between gap-2 border-b border-[#2b426a] bg-[#0f1a2f] px-4 sm:px-6 py-2 shrink-0">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            onClick={() => setTab('floor')}
            className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold transition cursor-pointer whitespace-nowrap shrink-0 ${
              tab === 'floor'
                ? 'ro-btn-gold'
                : 'border-[#2f4975] bg-[#13223d] text-[#d9e5f7] hover:border-[#f4cc6c]/60'
            }`}
          >
            <Swords className="w-3.5 h-3.5" />
            Próximo Andar ({tower.floor})
          </button>

          <button
            onClick={() => setTab('skills')}
            className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold transition cursor-pointer whitespace-nowrap shrink-0 ${
              tab === 'skills'
                ? 'ro-btn-gold'
                : totalUnspentProgressPoints > 0
                  ? 'border-amber-400/75 bg-amber-950/40 text-amber-200 hover:border-amber-400'
                  : 'border-[#2f4975] bg-[#13223d] text-[#d9e5f7] hover:border-[#f4cc6c]/60'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            Habilidades &amp; Atributos
            {totalUnspentProgressPoints > 0 && (
              <span className="font-mono tabular-nums">
                ({totalUnspentSkillPoints > 0 ? `${totalUnspentSkillPoints} hab` : ''}
                {totalUnspentSkillPoints > 0 && totalUnspentAttributePoints > 0 ? ' · ' : ''}
                {totalUnspentAttributePoints > 0 ? `${totalUnspentAttributePoints} atr` : ''})
              </span>
            )}
          </button>

          <button
            onClick={() => setTab('gear')}
            className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold transition cursor-pointer whitespace-nowrap shrink-0 ${
              tab === 'gear'
                ? 'ro-btn-gold'
                : 'border-[#2f4975] bg-[#13223d] text-[#d9e5f7] hover:border-[#f4cc6c]/60'
            }`}
          >
            <Backpack className="w-3.5 h-3.5" />
            Equipamentos &amp; Mochilas
          </button>

          <button
            onClick={() => setTab('pause')}
            className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold transition cursor-pointer whitespace-nowrap shrink-0 ${
              tab === 'pause'
                ? 'border-emerald-300 bg-emerald-500 text-[#09180f]'
                : tower.pauseActive
                  ? 'border-emerald-400/70 bg-emerald-950/45 text-emerald-200 hover:border-emerald-300'
                  : 'border-[#263b60] bg-[#101c33] text-[#7c94bd] hover:text-[#b7cbe8]'
            }`}
          >
            {tower.pauseActive ? (
              <ShoppingBag className="w-3.5 h-3.5" />
            ) : (
              <Lock className="w-3.5 h-3.5" />
            )}
            Pausa: Mercador &amp; Ferreiro
            {tower.pauseActive && <span className="text-[10px] font-bold">· ABERTA</span>}
          </button>

          <button
            onClick={() => setTab('memorial')}
            className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold transition cursor-pointer whitespace-nowrap shrink-0 ${
              tab === 'memorial'
                ? 'border-rose-300 bg-rose-500 text-[#1c070b]'
                : 'border-[#2f4975] bg-[#13223d] text-[#d9e5f7] hover:border-rose-400/60'
            }`}
          >
            <Skull className="w-3.5 h-3.5" />
            Memorial ({tower.fallenHeroes.length})
          </button>
        </div>

        <button
          onClick={onEnterNextFloor}
          disabled={tower.deployedIds.length === 0}
          className="flex items-center gap-2 rounded-lg bg-indigo-500 px-4 py-1.5 text-xs font-bold text-[#0e0c18] shadow hover:bg-indigo-400 disabled:opacity-40 transition cursor-pointer whitespace-nowrap shrink-0"
        >
          <Swords className="w-3.5 h-3.5" />
          Entrar no Andar {tower.floor} ({tower.deployedIds.length}/{TOWER_MAX_COMBAT_PARTY})
        </button>
      </nav>

      {/* Main Content */}
      <main className="flex-1 overflow-y-auto tactical-scroll p-4 sm:p-6">
        <div className="mx-auto max-w-6xl space-y-5">
          {/* TAB 1: NEXT FLOOR & SQUAD DEPLOYMENT */}
          {tab === 'floor' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* Floor Preview Card */}
              <div className="lg:col-span-5 space-y-4">
                <div
                  className={`rounded-xl border p-5 space-y-4 ${
                    spec.isBossFloor
                      ? 'border-amber-500/55 bg-[#1b150e]'
                      : 'border-indigo-500/40 bg-[#15131c]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-[11px] font-bold uppercase tracking-wider text-indigo-300">
                        {spec.roomArchetype === 'boss' || spec.isBossFloor
                          ? 'Desafio de Guardião (A cada 5 Andares)'
                          : spec.roomArchetype === 'horde'
                            ? 'Sala Temática · Horda Numerosa'
                            : spec.roomArchetype === 'pack_leader'
                              ? 'Sala Temática · Matilha com Alfa'
                              : spec.roomArchetype === 'armored_vanguard'
                                ? 'Sala Temática · Vanguarda Blindada'
                                : spec.roomArchetype === 'elite'
                                  ? 'Sala Temática · Esquadrão de Elite'
                                  : 'Sala Procedural da Torre'}
                      </div>
                      <h2 className="font-display text-lg font-bold text-[#f7f1e3] mt-0.5">
                        {spec.title}
                      </h2>
                      <p className="text-xs text-[#b7ab98] mt-0.5">{spec.subtitle}</p>
                      {tower.floor === 1 && tower.highestFloorCleared === 0 && (
                        <p className="text-[11px] text-emerald-300 mt-1.5">
                          Companhia inicial sorteada! Todas as abas do Hub estão liberadas para preparar habilidades, equipamentos e compras antes do Andar 1.
                        </p>
                      )}
                    </div>
                    <span className="font-mono text-xs font-bold text-amber-300 tabular-nums shrink-0">
                      +{spec.rewardGold} Ouro
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="rounded-lg border border-[#32283d] bg-[#100e16] p-2.5">
                      <div className="text-[10px] text-[#9b93ad]">Bioma 3D</div>
                      <div className={`font-bold ${biomeMeta.accent}`}>{biomeMeta.name}</div>
                    </div>
                    <div className="rounded-lg border border-[#32283d] bg-[#100e16] p-2.5">
                      <div className="text-[10px] text-[#9b93ad]">Clima</div>
                      <div className="font-bold text-[#f4efe6]">{WEATHER_META[spec.weather].name}</div>
                    </div>
                    <div className="rounded-lg border border-[#32283d] bg-[#100e16] p-2.5">
                      <div className="text-[10px] text-[#9b93ad]">Arena &amp; Terreno</div>
                      <div className="font-bold font-mono text-[#f4efe6] tabular-nums">
                        {spec.mapWidth ?? spec.mapSize}×{spec.mapHeight ?? spec.mapSize} · {ARENA_DENSITY_META[spec.density].name}
                      </div>
                    </div>
                    <div className="rounded-lg border border-[#32283d] bg-[#100e16] p-2.5">
                      <div className="text-[10px] text-[#9b93ad]">Posicionamento</div>
                      <div className="font-bold text-amber-300">Aleatório Obrigatório</div>
                    </div>
                  </div>

                  {/* Detected Enemies */}
                  <div className="space-y-1.5 border-t border-[#2d2538] pt-3">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-rose-300">
                      Inimigos Detectados ({spec.enemies.length})
                    </div>
                    <div className="space-y-1">
                      {spec.enemies.map((e, idx) => (
                        <div
                          key={`${e.subclass}_${idx}`}
                          className="flex items-center justify-between rounded-md border border-[#332722] bg-[#161110] px-2.5 py-1.5 text-xs"
                        >
                          <span className={`font-semibold ${e.isBoss ? 'text-amber-300' : 'text-[#e7ded0]'}`}>
                            {e.label}
                          </span>
                          <span className="font-mono text-[10px] text-[#9f917c] tabular-nums">
                            PV ×{e.hpScale.toFixed(2)}
                            {e.rdBonus > 0 ? ` · +${e.rdBonus} RD` : ''}
                            {e.dcBonus > 0 ? ` · +${e.dcBonus} DC` : ''}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Cadence Info */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#2d2538] pt-3 text-[11px] text-[#a79cb8] font-mono tabular-nums">
                    <span>Próxima Pausa: após Andar {nextPauseAfterFloor}</span>
                    <span>Próximo Chefe: Andar {nextBossFloor}</span>
                  </div>

                  <button
                    onClick={onEnterNextFloor}
                    disabled={tower.deployedIds.length === 0}
                    className="w-full flex items-center justify-center gap-2 rounded-lg bg-indigo-500 px-5 py-3 text-sm font-bold text-[#0e0c18] shadow-lg hover:bg-indigo-400 disabled:opacity-40 transition cursor-pointer"
                  >
                    <Swords className="w-4 h-4" />
                    Iniciar Combate — Andar {tower.floor}
                  </button>
                </div>

                {tower.pauseActive && (
                  <div className="rounded-xl border border-emerald-500/45 bg-emerald-950/25 p-4 flex items-center justify-between gap-3">
                    <div className="text-xs">
                      <div className="font-bold text-emerald-300">
                        {tower.floor === 1 && tower.highestFloorCleared === 0
                          ? 'Preparação Inicial — Mercador & Ferreiro Abertos!'
                          : 'Pausa de Mercador, Ferreiro & Curandeiro Disponível!'}
                      </div>
                      <div className="text-[#c5dcd0] mt-0.5">
                        {tower.floor === 1 && tower.highestFloorCleared === 0
                          ? 'Aproveite para comprar suprimentos ou aprimorar/imbuir o equipamento da equipe sorteada antes do Andar 1.'
                          : 'Aproveite para curar feridos, comprar poções e forjar elementos antes de subir.'}
                      </div>
                    </div>
                    <button
                      onClick={() => setTab('pause')}
                      className="rounded-lg bg-emerald-500 px-3 py-2 text-xs font-bold text-[#0c140e] hover:bg-emerald-400 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      Abrir Pausa
                    </button>
                  </div>
                )}
              </div>

              {/* Active Roster Selector (up to 6 deployed) */}
              <div className="lg:col-span-7 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-display text-sm font-bold uppercase tracking-wider text-amber-300 flex items-center gap-2">
                      <Users className="w-4 h-4" />
                      Companhia Viva ({tower.roster.length}) — Escalados: {tower.deployedIds.length}/{TOWER_MAX_COMBAT_PARTY}
                    </h2>
                    <p className="text-xs text-[#9f917c]">
                      Clique para escalar até 6 heróis no combate. Ajuste equipamentos, mochilas, habilidades, atributos e IA automática em todos os andares!
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {tower.roster.map((hero) => {
                    const deployed = tower.deployedIds.includes(hero.draftId);
                    const profKey = resolveProfessionId(hero.profession);
                    const prof = PROFESSION_DEFINITIONS[profKey];
                    const derived = computeDerivedUnitStats(
                      profKey,
                      hero.race,
                      hero.loadout,
                      hero.humanBonusAttrs,
                      hero.baseAttributesOverride,
                      undefined,
                      hero.skills,
                      hero.allocatedAttributes,
                      hero.level ?? 1,
                    );
                    const curHp = hero.startingHp ?? derived.maxHp;
                    const hpPct = Math.max(0, Math.min(100, Math.round((curHp / derived.maxHp) * 100)));
                    const curPm = hero.startingPm ?? derived.maxPm;
                    const pmPct = Math.max(
                      0,
                      Math.min(100, derived.maxPm > 0 ? Math.round((curPm / derived.maxPm) * 100) : 100),
                    );
                    const wounded = curHp < derived.maxHp;
                    const missingPm = curPm < derived.maxPm;
                    const heroFor = getHeroBaseAttributesForRequirements(hero).FOR;
                    const bpCap = getHeroBackpackCapacity(heroFor);
                    const bpUsage = getHeroBackpackUsage(hero.backpack, allInstances, heroFor);
                    const bpUsed = bpUsage.usedSlots;
                    const heroPotions = bpUsage.potionCount;
                    const heroGreaterPotions = bpUsage.greaterPotionCount;
                    const heroManaHerbs = bpUsage.manaHerbCount;

                    return (
                      <div
                        key={hero.draftId}
                        className={`rounded-xl border p-3.5 transition space-y-2.5 ${
                          deployed
                            ? 'border-indigo-400/70 bg-[#181622]'
                            : 'border-[#34261a] bg-[#16110e]'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span style={{ color: prof.colorHex }} className="shrink-0">
                              <AptitudeIcon aptitude={profKey} className="w-4 h-4" />
                            </span>
                            <div className="min-w-0">
                              <div className="text-sm font-bold text-[#f7f1e3] truncate">
                                {hero.label}
                              </div>
                              <div className="text-[11px] text-[#a79c8e]">
                                {prof.name} · Nv {hero.level} ·{' '}
                                {formatRefinedName(
                                  MAIN_HAND_WEAPONS[hero.loadout.mainHand].name,
                                  hero.loadout.mainHandRefine,
                                  hero.loadout.mainHandUid,
                                )}
                              </div>
                            </div>
                          </div>

                          <button
                            onClick={() => onToggleDeploy(hero.draftId)}
                            className={`rounded-md border px-2.5 py-1 text-[11px] font-bold transition cursor-pointer whitespace-nowrap shrink-0 ${
                              deployed
                                ? 'border-indigo-400 bg-indigo-500/20 text-indigo-200 hover:bg-indigo-500/30'
                                : 'border-[#4a3723] bg-[#211a14] text-[#d6cbb8] hover:border-indigo-400/60'
                            }`}
                          >
                            {deployed ? 'Escalado' : 'Reserva'}
                          </button>
                        </div>

                        {deployed && onSetHeroAutoPersona && (
                          <AutoPersonaDropdown
                            heroName={hero.label}
                            professionName={prof.name}
                            selectedPersonaId={hero.defaultAutoPersona ?? null}
                            selectedTargetAllyId={hero.defaultAutoPersonaTargetDraftId ?? null}
                            allyCandidates={tower.roster
                              .filter(
                                (ally) =>
                                  ally.draftId !== hero.draftId &&
                                  tower.deployedIds.includes(ally.draftId),
                              )
                              .map((ally) => ({
                                id: ally.draftId,
                                name: ally.label,
                                professionName:
                                  PROFESSION_DEFINITIONS[resolveProfessionId(ally.profession)].name,
                              }))}
                            recommendedPersonaId={getDefaultPersonaForUnit({
                              profession: profKey,
                              hasShield: derived.hasShield,
                            })}
                            subtitle="Predefinição inicial de controle ao entrar no andar."
                            onSelectPersona={(personaId, targetAllyId) =>
                              onSetHeroAutoPersona(hero.draftId, personaId, targetAllyId)
                            }
                            onDisableAuto={() =>
                              onSetHeroAutoPersona(hero.draftId, null, null)
                            }
                          />
                        )}

                        {/* Persistent HP Bar */}
                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-[11px] font-mono tabular-nums">
                            <span className={wounded ? 'text-amber-300 font-bold' : 'text-emerald-400 font-bold'}>
                              PV {curHp}/{derived.maxHp} ({hpPct}%)
                            </span>
                            <span className="text-sky-300 font-bold">
                              PM {curPm}/{derived.maxPm} ({pmPct}%)
                            </span>
                          </div>
                          <div className="h-2 w-full rounded-full bg-[#0e0b0a] overflow-hidden border border-[#2d2217]">
                            <div
                              className={`h-full transition-all ${
                                hpPct <= 35
                                  ? 'bg-rose-500'
                                  : hpPct <= 70
                                    ? 'bg-amber-500'
                                    : 'bg-emerald-500'
                              }`}
                              style={{ width: `${hpPct}%` }}
                            />
                          </div>
                        </div>

                        {/* Quick Actions & Backpack Summary */}
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-[11px]">
                          <div className="flex flex-wrap items-center gap-2">
                            {(hero.skillPoints ?? 0) > 0 && (
                              <button
                                onClick={() => {
                                  setSelectedHeroId(hero.draftId);
                                  setTab('skills');
                                }}
                                className="font-bold text-amber-300 hover:text-amber-200 underline cursor-pointer"
                              >
                                +{hero.skillPoints} hab
                              </button>
                            )}
                            {(hero.attributePoints ?? 0) > 0 && (
                              <button
                                onClick={() => {
                                  setSelectedHeroId(hero.draftId);
                                  setTab('skills');
                                }}
                                className="font-bold text-sky-300 hover:text-sky-200 underline cursor-pointer"
                              >
                                +{hero.attributePoints} atrib
                              </button>
                            )}
                            <span className="font-mono text-[#9f917c] tabular-nums">
                              RD {derived.physicalRd}/{derived.magicRd} · ESQ +{derived.baseFlee} · Mochila {bpUsed}/{bpCap}
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              onClick={() => {
                                setSelectedHeroId(hero.draftId);
                                setTab('gear');
                              }}
                              className="rounded border border-[#4a3723] bg-[#211a14] px-2 py-0.5 text-[10px] font-bold text-[#e7ded0] hover:border-amber-500/60 cursor-pointer whitespace-nowrap"
                            >
                              Equipar
                            </button>
                            {wounded && heroPotions > 0 && (
                              <button
                                onClick={() =>
                                  onUseConsumableOutside
                                    ? onUseConsumableOutside(hero.draftId, 'potion')
                                    : onUsePotion(hero.draftId)
                                }
                                className="flex items-center gap-1 rounded border border-emerald-600/50 bg-emerald-950/35 px-2 py-0.5 text-[10px] font-bold text-emerald-300 hover:bg-emerald-900/45 cursor-pointer whitespace-nowrap shrink-0"
                              >
                                <FlaskConical className="w-3 h-3" />
                                Poção ({heroPotions})
                              </button>
                            )}
                            {wounded && heroGreaterPotions > 0 && onUseConsumableOutside && (
                              <button
                                onClick={() => onUseConsumableOutside(hero.draftId, 'greater_potion')}
                                className="flex items-center gap-1 rounded border border-emerald-400/55 bg-emerald-950/45 px-2 py-0.5 text-[10px] font-bold text-emerald-200 hover:bg-emerald-900/55 cursor-pointer whitespace-nowrap shrink-0"
                              >
                                <FlaskConical className="w-3 h-3" />
                                Sup. ({heroGreaterPotions})
                              </button>
                            )}
                            {missingPm && heroManaHerbs > 0 && onUseConsumableOutside && (
                              <button
                                onClick={() => onUseConsumableOutside(hero.draftId, 'mana_herb')}
                                className="flex items-center gap-1 rounded border border-sky-500/50 bg-sky-950/35 px-2 py-0.5 text-[10px] font-bold text-sky-300 hover:bg-sky-900/45 cursor-pointer whitespace-nowrap shrink-0"
                              >
                                Erva ({heroManaHerbs})
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: SKILLS TREE & ATTRIBUTES */}
          {tab === 'skills' && selectedHero && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-3 space-y-2">
                <div className="text-xs font-bold uppercase tracking-wider text-amber-300">
                  Selecionar Herói ({tower.roster.length})
                </div>
                {tower.roster.map((h) => {
                  const active = h.draftId === selectedHero.draftId;
                  const prof = PROFESSION_DEFINITIONS[resolveProfessionId(h.profession)];
                  return (
                    <button
                      key={h.draftId}
                      onClick={() => setSelectedHeroId(h.draftId)}
                      className={`w-full rounded-lg border p-2.5 text-left transition cursor-pointer ${
                        active
                          ? 'border-amber-400 bg-amber-600/15 text-white'
                          : 'border-[#34261a] bg-[#16110e] text-[#d6cbb8] hover:border-[#5e4730]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs font-bold">
                        <span className="truncate">{h.label}</span>
                        <span className="font-mono text-[10px] text-amber-300 shrink-0 tabular-nums">
                          Nv {h.level}
                        </span>
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center justify-between gap-1 text-[10px] text-[#9f917c]">
                        <span>{prof.name}</span>
                        <span className="flex items-center gap-1.5">
                          {(h.skillPoints ?? 0) > 0 && (
                            <span className="font-bold text-amber-300">
                              +{h.skillPoints} hab
                            </span>
                          )}
                          {(h.attributePoints ?? 0) > 0 && (
                            <span className="font-bold text-sky-300">
                              +{h.attributePoints} atr
                            </span>
                          )}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="lg:col-span-9">
                <SkillTreePanel
                  draft={selectedHero}
                  isRunMode={true}
                  respecCostGold={respecCost}
                  canAffordRespec={tower.gold >= respecCost}
                  availableManuals={tower.skillManuals}
                  onInvestSkill={(skillId) => onInvestSkill(selectedHero.draftId, skillId)}
                  onInvestAttribute={(attr) => onInvestAttribute(selectedHero.draftId, attr)}
                  onRespec={() => onRespecHero(selectedHero.draftId)}
                  onUseManual={() => onUseSkillManual(selectedHero.draftId)}
                />
              </div>
            </div>
          )}

          {/* TAB 3: EQUIPMENT & BACKPACKS STUDIO */}
          {tab === 'gear' && selectedHero && (
            <div className="space-y-4">
              {/* Hero Selector Bar */}
              <div className="ro-subpanel flex flex-wrap items-center justify-between gap-3 rounded-xl p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#9db4d9] mr-1">
                    Selecionar Herói:
                  </span>
                  {tower.roster.map((h) => {
                    const active = h.draftId === selectedHero.draftId;
                    const hProf = resolveProfessionId(h.profession);
                    const hFor = getHeroBaseAttributesForRequirements(h).FOR;
                    const hCap = getHeroBackpackCapacity(hFor);
                    const hUsed = getHeroBackpackUsage(h.backpack, allInstances, hFor).usedSlots;
                    return (
                      <button
                        key={h.draftId}
                        onClick={() => setSelectedHeroId(h.draftId)}
                        className={`flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs font-bold transition cursor-pointer whitespace-nowrap shrink-0 ${
                          active
                            ? 'ro-btn-gold'
                            : 'border-[#2f4975] bg-[#101c33] text-[#d9e5f7] hover:border-[#f4cc6c]/60'
                        }`}
                      >
                        <UnitAvatarFrame
                          profession={hProf}
                          gender={h.gender ?? 'male'}
                          headSpriteId={h.headSpriteId}
                          team="blue"
                          active={active}
                          name={h.label}
                          size="xs"
                        />
                        {h.label.split(',')[0]}
                        <span className="font-mono text-[10px] opacity-80">
                          ({hUsed}/{hCap})
                        </span>
                      </button>
                    );
                  })}
                </div>
                <span className="text-[11px] text-[#9cb2d6]">
                  Esquerda: Boneco Alt+Q &amp; Mochila · Direita: Baú da Torre (clique num slot para filtrar)
                </span>
              </div>

              {(() => {
                const hero = selectedHero;
                const profId = resolveProfessionId(hero.profession);
                const derived = computeDerivedUnitStats(
                  profId,
                  hero.race,
                  hero.loadout,
                  hero.humanBonusAttrs,
                  hero.baseAttributesOverride,
                  undefined,
                  hero.skills,
                  hero.allocatedAttributes,
                  hero.level ?? 1,
                );
                const curHp = hero.startingHp ?? derived.maxHp;
                const curPm = hero.startingPm ?? derived.maxPm;
                const isTwoHanded = MAIN_HAND_WEAPONS[hero.loadout.mainHand].hands === 2;
                const allowUnarmed = canProfessionUseMainHand(profId, 'unarmed_fists');
                const heroSkills = getUnitSkills('combatant', undefined, hero, true).filter(
                  (s) => s.category === 'class_skill',
                );

                const equippedSlots: Array<{
                  slot: EquipmentSlotKey;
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

                const filteredChestEntries = unequippedInstances.filter(
                  (inst) => chestFilter === 'all' || inst.slot === chestFilter,
                );
                const filteredAllyEntries = allInstances
                  .map((inst) => ({
                    inst,
                    owner: findEquippedHeroForInstance(tower.roster, inst),
                  }))
                  .filter(
                    (entry) =>
                      entry.owner !== undefined &&
                      entry.owner.draftId !== hero.draftId &&
                      (chestFilter === 'all' || entry.inst.slot === chestFilter),
                  )
                  .map((entry) => ({
                    inst: entry.inst,
                    ownerName: entry.owner!.label.split(',')[0],
                  }));

                return (
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                    {/* LEFT COLUMN: HERO'S 6 EQUIPPED SLOTS, BACKPACK & SKILLS */}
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

                      {/* 6 Equipment Slots */}
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <div className="text-[11px] font-bold uppercase tracking-wider text-[#f4cc6c]">
                            Slots Equipados (6)
                          </div>
                          {allowUnarmed && hero.loadout.mainHand !== 'unarmed_fists' && (
                            <button
                              onClick={() => onEquipItem(hero.draftId, 'mainHand', 'unarmed_fists')}
                              className="rounded border border-[#355282] bg-[#162745] px-2 py-0.5 text-[10px] font-semibold text-[#d9e5f7] hover:border-[#f4cc6c]/60 cursor-pointer"
                            >
                              Usar Punhos
                            </button>
                          )}
                        </div>
                        {equippedSlots.map(
                          ({
                            slot,
                            itemId,
                            uid,
                            refineLevel,
                            imbuedElement,
                            rarity,
                            rarePassive,
                            epicTrigger,
                            canUnequip,
                            blockedByTwoHand,
                          }) => {
                            const info = getTowerGearStatMetrics(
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
                              !isEmpty && !blockedByTwoHand ? getItemSetDef(slot, itemId) : null;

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
                                          {TOWER_SLOT_LABELS[slot]}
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
                                          <span
                                            className={`text-[10px] font-bold uppercase ${RARITY_TEXT_CLASSES[info.rarity]}`}
                                          >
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
                                  <div
                                    className={`text-[11px] font-semibold ${RARITY_TEXT_CLASSES[info.rarity]}`}
                                  >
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
                          },
                        )}
                      </div>

                      <EquipmentSetSynergyList loadout={hero.loadout} />

                      {/* Individual Hero Backpack (4 + FOR slots, inter-hero transfer outside combat) */}
                      {(() => {
                        const heroFor = getHeroBaseAttributesForRequirements(hero).FOR;
                        const bpCap = getHeroBackpackCapacity(heroFor);
                        const bpUsage = getHeroBackpackUsage(hero.backpack, allInstances, heroFor);
                        const otherHeroes = tower.roster.filter((h) => h.draftId !== hero.draftId);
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
                                      const ohUsed = getHeroBackpackUsage(
                                        oh.backpack,
                                        allInstances,
                                        ohFor,
                                      ).usedSlots;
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
                              Consumíveis empilham até 3 por espaço · Troca entre mochilas disponível em todos os andares fora de combate.
                            </p>
                            {(hero.backpack ?? []).length === 0 ? (
                              <div className="rounded-lg border border-[#2f2318] bg-[#110d0a] px-3 py-2 text-[11px] text-[#8b7d69]">
                                Mochila vazia ({bpCap} espaços livres para poções, ervas, antídotos, óleos e pergaminhos).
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
                                      ? allInstances.find((i) => i.uid === entry.itemUid)
                                      : undefined;
                                  const backpackInstInfo = backpackInst
                                    ? getTowerGearStatMetrics(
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
                                      : curHp < derived.maxHp);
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
                                              onUseConsumableOutside(
                                                hero.draftId,
                                                outsideConsumableId,
                                              )
                                            }
                                            className="rounded border border-sky-500/45 bg-sky-950/35 px-2 py-0.5 text-[10px] font-bold text-sky-200 hover:bg-sky-900/45 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
                                          >
                                            Usar
                                          </button>
                                        )}
                                        {entry.kind !== 'cargo' &&
                                          activeRecipientId &&
                                          onTransferBackpackEntry && (
                                            <button
                                              type="button"
                                              onClick={() =>
                                                onTransferBackpackEntry(
                                                  hero.draftId,
                                                  activeRecipientId,
                                                  entry.id,
                                                )
                                              }
                                              className="rounded border border-emerald-500/45 bg-emerald-950/35 px-2 py-0.5 text-[10px] font-bold text-emerald-200 hover:bg-emerald-900/45 cursor-pointer whitespace-nowrap"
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

                    {/* RIGHT COLUMN: TOWER CHEST (UNEQUIPPED ITEMS + ALLY GEAR SWAP) */}
                    <div className="lg:col-span-6 rounded-xl border border-[#4a3723] bg-[#16120e] p-4 space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#2e2217] pb-3">
                        <div className="flex items-center gap-2">
                          <Archive className="w-4 h-4 text-amber-300" />
                          <h2 className="font-display text-base font-bold text-[#f7f1e3]">
                            Baú da Torre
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
                          ] as Array<['all' | EquipmentSlotKey, string]>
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
                            Nenhum item disponível nesta categoria no baú. Conquiste andares ou visite o Mercador na Pausa!
                          </div>
                        ) : (
                          <div className="space-y-2 max-h-80 overflow-y-auto tactical-scroll pr-1">
                            {filteredChestEntries.map((inst) => {
                              const info = getTowerGearStatMetrics(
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
                              const reqCheck = checkHeroMeetsItemRequirements(
                                hero,
                                inst.slot,
                                inst.itemId,
                              );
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
                                      <span
                                        className={`text-xs font-bold ${RARITY_TEXT_CLASSES[info.rarity]}`}
                                      >
                                        {info.name}
                                      </span>
                                      <span className="text-[10px] text-[#9f917c]">
                                        · {TOWER_SLOT_LABELS[inst.slot]} · {info.sublabel}
                                      </span>
                                      {instSetDef && (
                                        <span className="text-[10px] font-bold uppercase text-emerald-300">
                                          · Conjunto
                                        </span>
                                      )}
                                      {info.rarity !== 'normal' && (
                                        <span
                                          className={`text-[10px] font-bold uppercase ${RARITY_TEXT_CLASSES[info.rarity]}`}
                                        >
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
                                      <div
                                        className={`text-[10px] font-mono ${
                                          reqCheck.ok
                                            ? 'text-[#9f917c]'
                                            : 'text-rose-300 font-semibold'
                                        }`}
                                      >
                                        Req: {reqLabel}{' '}
                                        {!reqCheck.ok && reqCheck.reason
                                          ? `(${reqCheck.reason})`
                                          : ''}
                                      </div>
                                    )}
                                    {info.raritySummary && (
                                      <div
                                        className={`text-[10px] font-semibold ${RARITY_TEXT_CLASSES[info.rarity]}`}
                                      >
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
                                    onClick={() => onEquipItem(hero.draftId, inst.slot, inst.uid)}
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
                              const info = getTowerGearStatMetrics(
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
                              const reqCheck = checkHeroMeetsItemRequirements(
                                hero,
                                inst.slot,
                                inst.itemId,
                              );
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
                                      <span
                                        className={`font-semibold ${RARITY_TEXT_CLASSES[info.rarity]}`}
                                      >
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
                                      onClick={() => onEquipItem(hero.draftId, inst.slot, inst.uid)}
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

          {/* TAB 4: PAUSE — MERCHANT, BLACKSMITH & HEALER (Every 3 Floors) */}
          {tab === 'pause' && (
            !tower.pauseActive ? (
              <div className="rounded-xl border border-[#3a2b1d] bg-[#16110e] p-8 text-center space-y-2">
                <Lock className="w-8 h-8 text-[#8b7d69] mx-auto" />
                <h2 className="font-display text-base font-bold text-[#f7f1e3]">
                  Pausa de Mercador &amp; Ferreiro Indisponível neste Andar
                </h2>
                <p className="text-xs text-[#9f917c] max-w-md mx-auto">
                  As pausas de descanso da Torre abrem a cada 3 andares concluídos (após os andares 3, 6, 9, 12...). Conclua o <strong className="text-indigo-300">Andar {nextPauseAfterFloor}</strong> para acessar o Mercador, Ferreiro e Curandeiro!
                </p>
              </div>
            ) : (
              <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-500/45 bg-emerald-950/20 px-4 py-3">
                  <div>
                    <div className="text-sm font-bold text-emerald-200 flex items-center gap-2">
                      <ShoppingBag className="w-4 h-4" />
                      Patamar de Pausa — Mercador, Ferreiro &amp; Curandeiro
                    </div>
                    <p className="text-xs text-[#c5dcd0]">
                      {economyPct > 0
                        ? `Passiva de Mercador ativa: ${economyPct}% de desconto em compras/serviços e +${economyPct}% em vendas!`
                        : 'Abasteça poções, compre armas raras, encante equipamentos ou cure seus sobreviventes antes de prosseguir.'}
                    </p>
                  </div>
                  <button
                    onClick={() => {
                      onFinishPause();
                      setTab('floor');
                    }}
                    className="rounded-lg border border-emerald-500/50 bg-[#132018] px-3.5 py-2 text-xs font-bold text-emerald-200 hover:bg-[#1a2c21] cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Concluir Pausa &amp; Voltar ao Andar {tower.floor}
                  </button>
                </div>

                {/* Healer Service */}
                <div className="rounded-xl border border-emerald-600/35 bg-[#151210] p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Heart className="w-4 h-4 text-emerald-400" />
                      <h3 className="font-display text-sm font-bold text-emerald-200">
                        Curandeiro da Torre (Restaura PV e PM)
                      </h3>
                    </div>
                    <button
                      onClick={() => onHealAtPause('all')}
                      disabled={!anyWounded || tower.gold < healerPrices.fullPartyPrice}
                      className="rounded-lg bg-emerald-500 px-3.5 py-1.5 text-xs font-bold text-[#0c140e] hover:bg-emerald-400 disabled:opacity-35 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      Curar Toda a Companhia (100% PV/PM) · {healerPrices.fullPartyPrice} Ouro
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    {tower.roster.map((h) => {
                      const derived = computeDerivedUnitStats(
                        resolveProfessionId(h.profession),
                        h.race,
                        h.loadout,
                        h.humanBonusAttrs,
                        h.baseAttributesOverride,
                        undefined,
                        h.skills,
                        h.allocatedAttributes,
                        h.level ?? 1,
                      );
                      const curHp = h.startingHp ?? derived.maxHp;
                      const curPm = h.startingPm ?? derived.maxPm;
                      const needsRestore = curHp < derived.maxHp || curPm < derived.maxPm;
                      return (
                        <div
                          key={h.draftId}
                          className="rounded-lg border border-[#322519] bg-[#1a1410] px-3 py-2 flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="font-bold text-[#f4efe6] truncate">{h.label}</div>
                            <div className="font-mono text-[11px] tabular-nums text-[#b7ab98]">
                              PV {curHp}/{derived.maxHp} · PM {curPm}/{derived.maxPm}
                            </div>
                          </div>
                          {needsRestore ? (
                            <button
                              onClick={() => onHealAtPause('single', h.draftId)}
                              disabled={tower.gold < healerPrices.singleHeroPrice}
                              className="rounded border border-emerald-500/50 bg-emerald-950/35 px-2.5 py-1 text-[11px] font-bold text-emerald-300 hover:bg-emerald-900/45 disabled:opacity-35 cursor-pointer whitespace-nowrap shrink-0"
                            >
                              Curar ({healerPrices.singleHeroPrice}g)
                            </button>
                          ) : (
                            <span className="text-[11px] font-semibold text-emerald-400 flex items-center gap-1 shrink-0">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              100%
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Merchant Offers */}
                <div className="rounded-xl border border-[#3a2b1d] bg-[#151210] p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <ShoppingBag className="w-4 h-4 text-amber-300" />
                      <h3 className="font-display text-sm font-bold text-amber-200">
                        Mercador Itinerante da Torre
                      </h3>
                    </div>
                    <button
                      type="button"
                      disabled={tower.gold < 50}
                      onClick={onResetMarketOffers}
                      title="Gasta 50 Ouro para sortear novos itens à venda no Mercador"
                      className="flex items-center gap-1.5 rounded-lg border border-amber-500/55 bg-amber-950/35 px-2.5 py-1 text-[11px] font-bold text-amber-200 hover:bg-amber-900/45 disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer whitespace-nowrap"
                    >
                      <RotateCcw className="w-3.5 h-3.5 text-amber-300" />
                      Resetar Itens (50 Ouro)
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                    {tower.marketOffers.map((offer) => {
                      const price = getTowerEffectiveMarketPrice(tower, offer.price);
                      const consumableKind: ConsumableId | null =
                        offer.kind === 'potion' ||
                        offer.kind === 'greater_potion' ||
                        offer.kind === 'mana_herb' ||
                        offer.kind === 'antidote' ||
                        offer.kind === 'elemental_oil' ||
                        offer.kind === 'ward_scroll'
                          ? offer.kind
                          : null;
                      const hasBackpackRoom =
                        !consumableKind || canAnyTowerHeroCarryConsumable(tower, consumableKind);
                      const canBuy = !offer.purchased && tower.gold >= price && hasBackpackRoom;
                      const offerRarity = offer.rarity ?? 'normal';
                      const offerSet = getOfferOrRewardSetDef(offer);
                      return (
                        <div
                          key={offer.id}
                          className={`rounded-lg border bg-[#1a1410] p-3 flex flex-col justify-between gap-2 text-xs ${
                            offerRarity !== 'normal'
                              ? RARITY_BORDER_CLASSES[offerRarity]
                              : offerSet
                                ? 'border-emerald-600/50'
                                : 'border-[#34261a]'
                          }`}
                        >
                          <div className="space-y-1">
                            <div className={`font-bold ${RARITY_TEXT_CLASSES[offerRarity]}`}>
                              {offer.title}
                            </div>
                            <p className="text-[11px] text-[#9f917c]">{offer.subtitle}</p>
                            {offerSet && (
                              <div className="border-l-2 border-emerald-500/60 pl-2 space-y-0.5 text-[10px]">
                                <div className="font-bold text-emerald-300">
                                  Conjunto: {offerSet.name} ({offerSet.pieces.length}p)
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
                          <button
                            onClick={() => onBuyMarketOffer(offer.id)}
                            disabled={!canBuy}
                            className="w-full rounded-md bg-amber-600 px-3 py-1.5 text-xs font-bold text-[#140e09] hover:bg-amber-500 disabled:opacity-35 cursor-pointer font-mono tabular-nums"
                          >
                            {offer.purchased
                              ? 'Comprado'
                              : !hasBackpackRoom
                                ? 'Mochilas Cheias'
                                : `Comprar · ${price} Ouro`}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Blacksmith: Refinement Forge (+1 to +5 · Oridecon & Elunium) */}
                <div className="rounded-xl border border-[#3a2b1d] bg-[#151210] p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#2e2217] pb-2.5">
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <Hammer className="w-4 h-4 text-orange-300" />
                        <h3 className="font-display text-sm font-bold text-amber-200">
                          Ferreiro Geométrico · Teto da Torre: +{towerRefineCap} (Máx +{MAX_REFINE_LEVEL})
                        </h3>
                      </div>
                      <p className="text-xs text-[#9f917c]">
                        Custo geométrico (1/2/4/8/16) · Chances seguras: 100%/90%/80%/70%/60% · Teto: Andares 1–5 (+2), 6–12 (+4), 13+ (+5). Armas, armaduras, escudos, capacetes e acessórios podem ser refinados!
                      </p>
                    </div>
                    <div className="flex items-center gap-3 font-mono text-xs font-bold tabular-nums shrink-0">
                      <span className="flex items-center gap-1 text-orange-300">
                        <Gem className="w-3.5 h-3.5 text-orange-400" />
                        Oridecon: {tower.oridecon ?? 0}
                      </span>
                      <span className="flex items-center gap-1 text-cyan-300">
                        <Gem className="w-3.5 h-3.5 text-cyan-400" />
                        Elunium: {tower.elunium ?? 0}
                      </span>
                    </div>
                  </div>

                  {tower.lastRefineResult && (
                    <div
                      className={`rounded-lg border px-3 py-2 text-xs flex flex-wrap items-center justify-between gap-2 ${
                        tower.lastRefineResult.success
                          ? 'border-emerald-500/50 bg-emerald-950/35 text-emerald-100'
                          : 'border-rose-500/50 bg-rose-950/35 text-rose-100'
                      }`}
                    >
                      <span>
                        <strong
                          className={
                            tower.lastRefineResult.success ? 'text-emerald-300' : 'text-rose-300'
                          }
                        >
                          {tower.lastRefineResult.success ? 'SUCESSO NA FORJA:' : 'FALHA NA FORJA:'}
                        </strong>{' '}
                        {tower.lastRefineResult.itemLabel}{' '}
                        {tower.lastRefineResult.success
                          ? `subiu de +${tower.lastRefineResult.prevLevel} para +${tower.lastRefineResult.nextLevel}!`
                          : `permaneceu em +${tower.lastRefineResult.prevLevel} (minérios consumidos).`}
                      </span>
                      <span className="font-mono text-[11px] tabular-nums opacity-90">
                        Chance {tower.lastRefineResult.chancePct}% · Rolagem {tower.lastRefineResult.roll}/100 · -{tower.lastRefineResult.cost}{' '}
                        {tower.lastRefineResult.material === 'oridecon' ? 'Oridecon' : 'Elunium'}
                      </span>
                    </div>
                  )}

                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2 max-h-64 overflow-y-auto tactical-scroll pr-1">
                    {refinableInstances.map((inst) => {
                      const mat = getRefineMaterialForItem(inst.slot, inst.itemId);
                      if (!mat) return null;
                      const owner = findEquippedHeroForInstance(tower.roster, inst);
                      const isMax = inst.refineLevel >= MAX_REFINE_LEVEL;
                      const isAtCap = inst.refineLevel >= towerRefineCap;
                      const cost = getRefineCost(inst.refineLevel);
                      const chance = getRefineSuccessChance(inst.refineLevel);
                      const stock = mat === 'oridecon' ? tower.oridecon ?? 0 : tower.elunium ?? 0;
                      const canRefine = !isMax && !isAtCap && stock >= cost;
                      const bonusText = getRefineBonusSummary(
                        inst.slot,
                        inst.itemId,
                        inst.refineLevel,
                      );
                      return (
                        <div
                          key={inst.uid}
                          className="flex flex-col justify-between gap-2 rounded-lg border border-[#322519] bg-[#1a1410] px-3 py-2 text-xs"
                        >
                          <div className="space-y-0.5">
                            <div className="flex items-center justify-between gap-2">
                              <span
                                className={`font-bold truncate ${
                                  RARITY_TEXT_CLASSES[inst.rarity ?? 'normal']
                                }`}
                              >
                                {formatItemInstanceLabel(inst, true)}
                              </span>
                              <span className="text-[10px] text-[#9f917c] shrink-0">
                                {owner ? owner.label.split(',')[0] : 'No Baú'}
                              </span>
                            </div>
                            <div className="text-[11px] text-[#b7ab98]">{bonusText}</div>
                            {!isMax && !isAtCap && (
                              <div className="font-mono text-[10px] tabular-nums text-[#d6cbb8]">
                                Próx: +{inst.refineLevel + 1} · {cost}{' '}
                                <span className={mat === 'oridecon' ? 'text-orange-300' : 'text-cyan-300'}>
                                  {mat === 'oridecon' ? 'Oridecon' : 'Elunium'}
                                </span>{' '}
                                · {chance}%
                              </div>
                            )}
                          </div>
                          {isMax ? (
                            <span className="text-center font-mono text-[11px] font-bold text-emerald-300 py-1">
                              MÁXIMO (+{MAX_REFINE_LEVEL})
                            </span>
                          ) : isAtCap ? (
                            <span className="text-center font-mono text-[11px] font-bold text-amber-300 py-1">
                              TETO DO ANDAR (+{towerRefineCap})
                            </span>
                          ) : (
                            <button
                              onClick={() => onRefineItem(inst.uid)}
                              disabled={!canRefine}
                              className={`w-full rounded border px-2.5 py-1 text-[11px] font-bold transition cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed whitespace-nowrap font-mono tabular-nums ${
                                mat === 'oridecon'
                                  ? 'border-orange-500/50 bg-orange-950/35 text-orange-200 hover:bg-orange-900/45'
                                  : 'border-cyan-500/50 bg-cyan-950/35 text-cyan-200 hover:bg-cyan-900/45'
                              }`}
                            >
                              Aprimorar (+{inst.refineLevel + 1}) · {cost}{' '}
                              {mat === 'oridecon' ? 'Ori' : 'Elu'} · {chance}%
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Blacksmith: Elemental Imbue + Sell Unused */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  <div className="rounded-xl border border-[#3a2b1d] bg-[#151210] p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Flame className="w-4 h-4 text-orange-400" />
                        <h3 className="font-display text-sm font-bold text-amber-200">
                          Ferreiro · Imbuir Elemento (Melee &amp; Armaduras)
                        </h3>
                      </div>
                      <select
                        value={selectedImbueElem}
                        onChange={(e) => setSelectedImbueElem(e.target.value as ElementType)}
                        className="rounded border border-[#4a3723] bg-[#0e0b09] px-2 py-1 text-xs font-bold text-white"
                      >
                        {IMBUE_ELEMENTS.map((el) => (
                          <option key={el} value={el}>
                            Elemento: {ELEMENT_META[el].label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <p className="text-[11px] text-[#9f917c]">
                      Apenas armas corpo a corpo e armaduras podem ser encantadas (arcos, bestas, cajados, varinhas e tomos não recebem elemento). Cada peça [N] é encantada individualmente.
                    </p>

                    <div className="space-y-1.5 max-h-56 overflow-y-auto tactical-scroll">
                      {imbueableInstances.length === 0 ? (
                        <p className="text-[#8b7d69] text-xs py-2">
                          Nenhuma arma corpo a corpo ou armadura elegível no momento.
                        </p>
                      ) : (
                        imbueableInstances.map((inst) => {
                          const isArmor = inst.slot === 'armor';
                          const curEl = inst.imbuedElement ?? 'Neutro';
                          const owner = findEquippedHeroForInstance(tower.roster, inst);
                          const baseCost = isArmor
                            ? ARMORS[inst.itemId as ArmorId].physicalRd >= 10
                              ? 35
                              : 24
                            : MAIN_HAND_WEAPONS[inst.itemId as MainHandId].rarity === 'rare'
                              ? 40
                              : 28;
                          const cost = getTowerEffectiveMarketPrice(tower, baseCost);
                          return (
                            <div
                              key={inst.uid}
                              className="flex items-center justify-between gap-2 rounded border border-[#322519] bg-[#1a1410] px-2.5 py-1.5 text-xs"
                            >
                              <div className="min-w-0">
                                <span
                                  className={`font-semibold ${
                                    isArmor ? 'text-sky-200' : 'text-[#f4efe6]'
                                  }`}
                                >
                                  {formatItemInstanceLabel(inst)}
                                </span>
                                <span className="ml-2 text-[10px] text-[#9f917c]">
                                  {owner ? owner.label.split(',')[0] : 'No Baú'} · {curEl}
                                </span>
                              </div>
                              <button
                                onClick={() => onImbueItem(inst.uid, selectedImbueElem)}
                                disabled={tower.gold < cost || curEl === selectedImbueElem}
                                className={`rounded border px-2.5 py-1 text-[11px] font-bold disabled:opacity-35 cursor-pointer whitespace-nowrap shrink-0 font-mono tabular-nums ${
                                  isArmor
                                    ? 'border-sky-500/45 bg-sky-950/30 text-sky-300 hover:bg-sky-900/40'
                                    : 'border-amber-600/50 bg-[#261c14] text-amber-300 hover:bg-[#33251a]'
                                }`}
                              >
                                {selectedImbueElem} · {cost}g
                              </button>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>

                  {/* Sell Excess Gear */}
                  <div className="rounded-xl border border-[#3a2b1d] bg-[#151210] p-4 space-y-3">
                    <div className="flex items-center gap-2">
                      <Hammer className="w-4 h-4 text-amber-300" />
                      <h3 className="font-display text-sm font-bold text-amber-200">
                        Vender Sobressalentes Não Equipados
                      </h3>
                    </div>
                    <div className="space-y-1.5 max-h-56 overflow-y-auto tactical-scroll text-xs">
                      {unequippedInstances.length === 0 ? (
                        <p className="text-[#8b7d69] text-xs py-2">
                          Nenhum equipamento sobressalente livre para venda no momento.
                        </p>
                      ) : (
                        unequippedInstances.map((inst) => {
                          const val = getTowerEffectiveSellValue(
                            tower,
                            inst.slot,
                            inst.itemId,
                            inst.refineLevel,
                          );
                          return (
                            <div
                              key={inst.uid}
                              className="flex items-center justify-between gap-2 rounded border border-[#322519] bg-[#1a1410] px-2.5 py-1.5"
                            >
                              <div className="min-w-0 truncate">
                                <span
                                  className={`font-semibold ${
                                    RARITY_TEXT_CLASSES[inst.rarity ?? 'normal']
                                  }`}
                                >
                                  {formatItemInstanceLabel(inst, true)}
                                </span>
                                <span className="ml-2 text-[10px] text-[#9f917c]">
                                  {TOWER_SLOT_LABELS[inst.slot]}
                                </span>
                              </div>
                              <button
                                onClick={() => onSellItem(inst.uid)}
                                className="rounded border border-amber-500/45 bg-[#241b13] px-2.5 py-1 text-[11px] font-bold text-amber-300 hover:bg-[#312418] cursor-pointer font-mono tabular-nums whitespace-nowrap shrink-0"
                              >
                                Vender +{val}g
                              </button>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )
          )}

          {/* TAB 5: MEMORIAL OF THE FALLEN */}
          {tab === 'memorial' && (
            <div className="rounded-xl border border-rose-500/35 bg-[#151012] p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Skull className="w-5 h-5 text-rose-400" />
                  <div>
                    <h2 className="font-display text-base font-bold text-rose-200">
                      Memorial dos Caídos na Torre ({tower.fallenHeroes.length})
                    </h2>
                    <p className="text-xs text-[#b79ea3]">
                      Heróis perdidos em combate na Torre Infinita perecem permanentemente.
                    </p>
                  </div>
                </div>
                <Shield className="w-5 h-5 text-rose-500/40" />
              </div>

              {tower.fallenHeroes.length === 0 ? (
                <div className="rounded-lg border border-[#34261a] bg-[#1a1410] p-6 text-center text-xs text-[#b7ab98]">
                  Nenhum combatente caiu nesta escalada até o momento.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {tower.fallenHeroes.map((f) => {
                    const prof = PROFESSION_DEFINITIONS[f.profession]?.name ?? f.profession;
                    return (
                      <div
                        key={f.draftId}
                        className="rounded-lg border border-rose-500/30 bg-[#1c1316] p-3.5 space-y-1 text-xs"
                      >
                        <div className="font-bold text-rose-200">{f.label}</div>
                        <div className="text-[#b79ea3]">
                          {prof} · Nível {f.level}
                        </div>
                        <div className="font-mono text-[11px] text-rose-400 tabular-nums">
                          Caiu no Andar {f.floorDied}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </main>
    </div>
  );
};
