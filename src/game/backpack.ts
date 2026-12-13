import { ARMORS, MAIN_HAND_WEAPONS, OFF_HAND_ITEMS } from './equipment';
import {
  ArmorId,
  ConsumableId,
  EquipmentSlotKey,
  HeroBackpackEntry,
  MainHandId,
  OffHandId,
  OwnedItemInstance,
  UnitCustomizationDraft,
} from './types';

export const CONSUMABLE_MAX_STACK = 3;
export const EXTRACTION_CARGO_SLOTS = 2;

export interface ConsumableMeta {
  id: ConsumableId;
  name: string;
  shortName: string;
  effectText: string;
  marketPrice: number;
  usableOutOfCombat: boolean;
  needsElement?: boolean;
}

export const CONSUMABLE_ORDER: ConsumableId[] = [
  'potion',
  'greater_potion',
  'mana_herb',
  'antidote',
  'elemental_oil',
  'ward_scroll',
];

export const CONSUMABLE_CATALOG: Record<ConsumableId, ConsumableMeta> = {
  potion: {
    id: 'potion',
    name: 'Poção de Cura',
    shortName: 'Poção',
    effectText: 'Restaura +36 PV (1 PA) ou remove Exaustão fora de combate.',
    marketPrice: 18,
    usableOutOfCombat: true,
  },
  greater_potion: {
    id: 'greater_potion',
    name: 'Poção Superior',
    shortName: 'Poção Sup.',
    effectText: 'Restaura +72 PV (1 PA) ou recupera ferimentos graves fora de combate.',
    marketPrice: 34,
    usableOutOfCombat: true,
  },
  mana_herb: {
    id: 'mana_herb',
    name: 'Erva Azul',
    shortName: 'Erva Azul',
    effectText: 'Restaura +8 PM (1 PA) em si mesmo ou aliado adjacente.',
    marketPrice: 20,
    usableOutOfCombat: true,
  },
  antidote: {
    id: 'antidote',
    name: 'Antídoto',
    shortName: 'Antídoto',
    effectText: 'Purifica Veneno, Sangramento, Queimadura e Podre (1 PA).',
    marketPrice: 14,
    usableOutOfCombat: false,
  },
  elemental_oil: {
    id: 'elemental_oil',
    name: 'Óleo Elemental',
    shortName: 'Óleo Elem.',
    effectText: 'Imbui a arma com Fogo/Água/Vento/Terra (+4 dano elemental por 4 turnos, 1 PA).',
    marketPrice: 26,
    usableOutOfCombat: false,
    needsElement: true,
  },
  ward_scroll: {
    id: 'ward_scroll',
    name: 'Pergaminho de Barreira',
    shortName: 'Perg. Barreira',
    effectText: 'Concede +3 RD Física/Mágica e +2 Esquiva por 3 turnos (1 PA).',
    marketPrice: 28,
    usableOutOfCombat: false,
  },
};

export function getHeroBackpackCapacity(forAttr: number): number {
  return 4 + Math.max(0, Math.floor(forAttr));
}

/**
 * Exact slot weights from design spec:
 * - Accessories (Rings/Amulets), Daggers, Pistols: 1 slot
 * - Helmets, Bows, Crossbows, 1H Swords/Axes/Maces/Wands/Holy Symbols, Light Shields, Light/Mystic Armors, Tomes: 2 slots
 * - Medium/Heavy Armors, 2H Weapons, Tower/Mirror Shields: 3 slots
 */
export function getItemSlotWeight(slot: EquipmentSlotKey, itemId: string): number {
  if (slot === 'ring' || slot === 'amulet') return 1;
  if (slot === 'helmet') return 2;

  if (slot === 'mainHand') {
    const def = MAIN_HAND_WEAPONS[itemId as MainHandId];
    if (!def) return 2;
    if (def.weaponCategory === 'dagger_1h' || def.weaponCategory === 'pistol_1h') return 1;
    if (def.weaponCategory === 'longbow_2h') return 2;
    if (def.hands === 2) return 3;
    return 2;
  }

  if (slot === 'offHand') {
    const def = OFF_HAND_ITEMS[itemId as OffHandId];
    if (!def || def.id === 'none') return 0;
    if (
      def.offHandCategory === 'dagger' ||
      def.offHandCategory === 'pistol' ||
      def.id === 'apprentice_offhand_dagger' ||
      def.id === 'apprentice_offhand_pistol'
    ) {
      return 1;
    }
    if (
      def.id === 'tower_shield' ||
      def.id === 'reinforced_tower_shield' ||
      def.id === 'silver_mirror_shield'
    ) {
      return 3;
    }
    return 2;
  }

  if (slot === 'armor') {
    const def = ARMORS[itemId as ArmorId];
    if (!def) return 2;
    if (def.armorTier === 'heavy' || def.armorTier === 'medium') return 3;
    return 2;
  }

  return 2;
}

export function getBackpackEntrySlots(
  entry: HeroBackpackEntry,
  itemInstances: OwnedItemInstance[],
): number {
  if (entry.kind === 'cargo') return EXTRACTION_CARGO_SLOTS;
  if (entry.kind === 'consumable') {
    const qty = Math.max(0, entry.quantity ?? 0);
    if (qty <= 0) return 0;
    return Math.ceil(qty / CONSUMABLE_MAX_STACK);
  }
  if (entry.kind === 'item' && entry.itemUid !== undefined) {
    const inst = itemInstances.find((i) => i.uid === entry.itemUid);
    if (!inst) return 0;
    return getItemSlotWeight(inst.slot, inst.itemId);
  }
  return 0;
}

export interface BackpackUsageSummary {
  usedSlots: number;
  maxSlots: number;
  freeSlots: number;
  overloaded: boolean;
  overloadMovePenalty: number;
  potionCount: number;
  greaterPotionCount: number;
  manaHerbCount: number;
  antidoteCount: number;
  elementalOilCount: number;
  wardScrollCount: number;
  totalConsumables: number;
  cargoCount: number;
}

export function getHeroBackpackUsage(
  backpack: HeroBackpackEntry[] | undefined,
  itemInstances: OwnedItemInstance[],
  forAttr: number,
): BackpackUsageSummary {
  const entries = backpack ?? [];
  const maxSlots = getHeroBackpackCapacity(forAttr);
  let usedSlots = 0;
  let potionCount = 0;
  let greaterPotionCount = 0;
  let manaHerbCount = 0;
  let antidoteCount = 0;
  let elementalOilCount = 0;
  let wardScrollCount = 0;
  let cargoCount = 0;

  for (const e of entries) {
    usedSlots += getBackpackEntrySlots(e, itemInstances);
    if (e.kind === 'consumable') {
      const q = e.quantity ?? 0;
      if (e.consumableId === 'potion') potionCount += q;
      if (e.consumableId === 'greater_potion') greaterPotionCount += q;
      if (e.consumableId === 'mana_herb') manaHerbCount += q;
      if (e.consumableId === 'antidote') antidoteCount += q;
      if (e.consumableId === 'elemental_oil') elementalOilCount += q;
      if (e.consumableId === 'ward_scroll') wardScrollCount += q;
    } else if (e.kind === 'cargo') {
      cargoCount += 1;
    }
  }

  const overloaded = usedSlots > maxSlots;
  const excess = Math.max(0, usedSlots - maxSlots);
  const overloadMovePenalty = overloaded ? Math.min(3, Math.max(1, Math.ceil(excess / 2))) : 0;
  const totalConsumables =
    potionCount + greaterPotionCount + manaHerbCount + antidoteCount + elementalOilCount + wardScrollCount;

  return {
    usedSlots,
    maxSlots,
    freeSlots: Math.max(0, maxSlots - usedSlots),
    overloaded,
    overloadMovePenalty,
    potionCount,
    greaterPotionCount,
    manaHerbCount,
    antidoteCount,
    elementalOilCount,
    wardScrollCount,
    totalConsumables,
    cargoCount,
  };
}

export function countConsumablesInBackpack(
  backpack: HeroBackpackEntry[] | undefined,
  consumableId: ConsumableId,
): number {
  let total = 0;
  for (const e of backpack ?? []) {
    if (e.kind === 'consumable' && e.consumableId === consumableId) {
      total += Math.max(0, e.quantity ?? 0);
    }
  }
  return total;
}

function makeBpId(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 8)}`;
}

export function addConsumableToBackpack(
  backpack: HeroBackpackEntry[] | undefined,
  consumableId: ConsumableId,
  amount: number,
  forAttr: number,
  itemInstances: OwnedItemInstance[],
  allowOverload = false,
): HeroBackpackEntry[] | null {
  if (amount <= 0) return backpack ?? [];
  const next = (backpack ?? []).map((e) => ({ ...e }));
  let remaining = amount;

  // Fill existing stacks first (up to 3 per slot)
  for (const entry of next) {
    if (entry.kind === 'consumable' && entry.consumableId === consumableId) {
      const cur = entry.quantity ?? 0;
      if (cur < CONSUMABLE_MAX_STACK) {
        const canAdd = Math.min(remaining, CONSUMABLE_MAX_STACK - cur);
        entry.quantity = cur + canAdd;
        remaining -= canAdd;
        if (remaining <= 0) break;
      }
    }
  }

  while (remaining > 0) {
    const chunk = Math.min(CONSUMABLE_MAX_STACK, remaining);
    next.push({
      id: makeBpId(`bp_${consumableId}`),
      kind: 'consumable',
      consumableId,
      quantity: chunk,
    });
    remaining -= chunk;
  }

  if (!allowOverload) {
    const usage = getHeroBackpackUsage(next, itemInstances, forAttr);
    if (usage.overloaded) return null;
  }
  return next;
}

export function consumeFromHeroBackpack(
  backpack: HeroBackpackEntry[] | undefined,
  consumableId: ConsumableId,
): { backpack: HeroBackpackEntry[]; consumed: boolean } {
  const entries = (backpack ?? []).map((e) => ({ ...e }));
  const idx = entries.findIndex(
    (e) => e.kind === 'consumable' && e.consumableId === consumableId && (e.quantity ?? 0) > 0,
  );
  if (idx === -1) return { backpack: entries, consumed: false };
  const target = entries[idx];
  const nextQty = (target.quantity ?? 1) - 1;
  if (nextQty <= 0) {
    entries.splice(idx, 1);
  } else {
    target.quantity = nextQty;
  }
  return { backpack: entries, consumed: true };
}

export function addItemInstanceToBackpack(
  backpack: HeroBackpackEntry[] | undefined,
  itemUid: number,
  forAttr: number,
  itemInstances: OwnedItemInstance[],
  allowOverload = false,
): HeroBackpackEntry[] | null {
  const entries = backpack ?? [];
  if (entries.some((e) => e.kind === 'item' && e.itemUid === itemUid)) {
    return entries;
  }
  const next: HeroBackpackEntry[] = [
    ...entries,
    { id: makeBpId('bp_item'), kind: 'item', itemUid },
  ];
  if (!allowOverload) {
    const usage = getHeroBackpackUsage(next, itemInstances, forAttr);
    if (usage.overloaded) return null;
  }
  return next;
}

export function removeItemInstanceFromBackpack(
  backpack: HeroBackpackEntry[] | undefined,
  itemUid: number,
): HeroBackpackEntry[] {
  return (backpack ?? []).filter((e) => !(e.kind === 'item' && e.itemUid === itemUid));
}

export function addCargoToBackpack(
  backpack: HeroBackpackEntry[] | undefined,
  cargoId: string,
  cargoLabel: string,
): HeroBackpackEntry[] {
  const entries = backpack ?? [];
  if (entries.some((e) => e.kind === 'cargo' && e.cargoId === cargoId)) return entries;
  return [
    ...entries,
    {
      id: makeBpId('bp_cargo'),
      kind: 'cargo',
      cargoId,
      cargoLabel,
    },
  ];
}

export function stripCargoFromBackpack(
  backpack: HeroBackpackEntry[] | undefined,
): HeroBackpackEntry[] {
  return (backpack ?? []).filter((e) => e.kind !== 'cargo');
}

export function findBackpackOwnerForItem(
  roster: UnitCustomizationDraft[],
  itemUid: number,
): UnitCustomizationDraft | undefined {
  return roster.find((h) =>
    (h.backpack ?? []).some((e) => e.kind === 'item' && e.itemUid === itemUid),
  );
}

/**
 * Ensures unequipped item instances live cleanly in hero backpacks when possible,
 * and removes stale item UIDs or empty consumable stacks from backpacks.
 */
export function sanitizeRosterBackpacks(
  roster: UnitCustomizationDraft[],
  itemInstances: OwnedItemInstance[],
): UnitCustomizationDraft[] {
  const validUids = new Set(itemInstances.map((i) => i.uid));
  const equippedUids = new Set<number>();
  for (const h of roster) {
    const l = h.loadout;
    for (const u of [
      l.mainHandUid,
      l.offHandUid,
      l.armorUid,
      l.helmetUid,
      l.ringUid,
      l.amuletUid,
    ]) {
      if (u !== undefined) equippedUids.add(u);
    }
  }

  const seenBackpackItemUids = new Set<number>();
  return roster.map((h) => {
    const cleaned: HeroBackpackEntry[] = [];
    for (const e of h.backpack ?? []) {
      if (e.kind === 'consumable') {
        if ((e.quantity ?? 0) > 0) cleaned.push(e);
      } else if (e.kind === 'item' && e.itemUid !== undefined) {
        if (
          validUids.has(e.itemUid) &&
          !equippedUids.has(e.itemUid) &&
          !seenBackpackItemUids.has(e.itemUid)
        ) {
          seenBackpackItemUids.add(e.itemUid);
          cleaned.push(e);
        }
      }
      // Cargo never persists outside combat
    }
    return {
      ...h,
      backpack: cleaned,
    };
  });
}
