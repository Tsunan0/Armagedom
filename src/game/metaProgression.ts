import {
  Act1RunStats,
  MetaProgressState,
  RaceId,
  VillageBuildingId,
} from './types';

const META_STORAGE_KEY = 'bastion_meta_progress_v1';

export interface VillageBuildingDef {
  id: VillageBuildingId;
  name: string;
  subtitle: string;
  maxLevel: 3;
  costs: [number, number, number];
  levelDescriptions: [string, string, string];
}

export const VILLAGE_BUILDINGS: Record<VillageBuildingId, VillageBuildingDef> = {
  ancestralArsenal: {
    id: 'ancestralArsenal',
    name: 'Arsenal dos Ancestrais',
    subtitle: 'Melhora o Baú de Suprimentos Iniciais da Companhia',
    maxLevel: 3,
    costs: [35, 70, 120],
    levelDescriptions: [
      'Nv 1: +1 Arma extra no Baú Inicial (inclui chance de arma Rara).',
      'Nv 2: +1 Armadura ou Escudo extra no Baú Inicial + 1 Poção de Cura.',
      'Nv 3: Garante 1 Anel ou Amuleto inicial + 1 Antídoto no Baú.',
    ],
  },
  mercenaryTavern: {
    id: 'mercenaryTavern',
    name: 'Taverna dos Mercenários',
    subtitle: 'Atrai Veteranos e Descontos de Recrutamento na Reserva',
    maxLevel: 3,
    costs: [40, 80, 130],
    levelDescriptions: [
      'Nv 1: Novos recrutas iniciam com +10% de bônus de XP em combates.',
      'Nv 2: Chance de heróis recrutados começarem no Nível 2 (+1 Ponto de Habilidade extra).',
      'Nv 3: Reduz custo de contratação no Mercado em 20% e inicia com +10 Ouro.',
    ],
  },
  scholarGarden: {
    id: 'scholarGarden',
    name: 'Academia dos Mestres',
    subtitle: 'Amplia Experiência de Classe e Manuais de Técnica',
    maxLevel: 3,
    costs: [35, 75, 125],
    levelDescriptions: [
      'Nv 1: Inicia cada Run com +1 Manual de Técnica (+1 Ponto de Habilidade).',
      'Nv 2: +20% de XP de Combate para toda a companhia e desconto de 15% em Manuais.',
      'Nv 3: Inicia cada Run com +2 Manuais de Técnica no total.',
    ],
  },
  relicSanctuary: {
    id: 'relicSanctuary',
    name: 'Santuário das Relíquias',
    subtitle: 'Bênçãos Permanentes de Vigor, Defesa Mágica e Tesouro',
    maxLevel: 3,
    costs: [45, 90, 145],
    levelDescriptions: [
      'Nv 1: +6 PV Máximo permanente para todos os heróis em Run.',
      'Nv 2: +2 RD Mágica permanente para todos os heróis e +15 Ouro inicial.',
      'Nv 3: +12 PV Máximo total e +1 Poção de Cura inicial extra.',
    ],
  },
};

export const VILLAGE_BUILDING_ORDER: VillageBuildingId[] = [
  'ancestralArsenal',
  'mercenaryTavern',
  'scholarGarden',
  'relicSanctuary',
];

export function createDefaultMetaProgress(): MetaProgressState {
  return {
    version: 1,
    gloryShards: 0,
    buildings: {
      ancestralArsenal: 0,
      mercenaryTavern: 0,
      scholarGarden: 0,
      relicSanctuary: 0,
    },
    totalRunsAttempted: 0,
    totalRunsCompleted: 0,
    totalBossesDefeated: 0,
    totalArenasCleared: 0,
    spiritualChest: [],
    pendingLegacyItems: [],
    legacyGeneration: 1,
    nextMetaItemUid: 1000,
  };
}

export function loadMetaProgress(): MetaProgressState {
  try {
    const raw = localStorage.getItem(META_STORAGE_KEY);
    if (!raw) return createDefaultMetaProgress();
    const parsed = JSON.parse(raw) as Partial<MetaProgressState>;
    if (!parsed || parsed.version !== 1 || !parsed.buildings) {
      return createDefaultMetaProgress();
    }
    const spiritualChest = Array.isArray(parsed.spiritualChest) ? parsed.spiritualChest : [];
    const pendingLegacyItems = Array.isArray(parsed.pendingLegacyItems)
      ? parsed.pendingLegacyItems
      : [];
    const maxUid = Math.max(
      1000,
      parsed.nextMetaItemUid ?? 1000,
      ...spiritualChest.map((i) => i.uid + 1),
      ...pendingLegacyItems.map((i) => i.uid + 1),
    );
    return {
      version: 1,
      gloryShards: typeof parsed.gloryShards === 'number' ? Math.max(0, parsed.gloryShards) : 0,
      buildings: {
        ancestralArsenal: Math.min(3, Math.max(0, parsed.buildings.ancestralArsenal ?? 0)),
        mercenaryTavern: Math.min(3, Math.max(0, parsed.buildings.mercenaryTavern ?? 0)),
        scholarGarden: Math.min(3, Math.max(0, parsed.buildings.scholarGarden ?? 0)),
        relicSanctuary: Math.min(3, Math.max(0, parsed.buildings.relicSanctuary ?? 0)),
      },
      totalRunsAttempted: parsed.totalRunsAttempted ?? 0,
      totalRunsCompleted: parsed.totalRunsCompleted ?? 0,
      totalBossesDefeated: parsed.totalBossesDefeated ?? 0,
      totalArenasCleared: parsed.totalArenasCleared ?? 0,
      spiritualChest,
      pendingLegacyItems,
      legacyGeneration: Math.max(1, parsed.legacyGeneration ?? 1),
      nextMetaItemUid: maxUid,
    };
  } catch {
    return createDefaultMetaProgress();
  }
}

export function saveMetaProgress(meta: MetaProgressState): void {
  try {
    localStorage.setItem(META_STORAGE_KEY, JSON.stringify(meta));
  } catch {
    // ignore storage errors
  }
}

/**
 * Archives equipped & backpack items from an abandoned or fallen party as
 * "Herança da Geração Anterior" (leaving Spiritual Chest items untouched).
 */
export function archivePartyLootAsLegacy(
  meta: MetaProgressState,
  partyItems: import('./types').OwnedItemInstance[],
): MetaProgressState {
  let nextUid = Math.max(1000, meta.nextMetaItemUid ?? 1000);
  const cloned = partyItems.map((inst) => ({
    ...inst,
    uid: nextUid++,
  }));
  const next: MetaProgressState = {
    ...meta,
    pendingLegacyItems: cloned,
    legacyGeneration: (meta.legacyGeneration ?? 1) + 1,
    nextMetaItemUid: nextUid,
  };
  saveMetaProgress(next);
  return next;
}

export function storeItemInSpiritualChest(
  meta: MetaProgressState,
  item: import('./types').OwnedItemInstance,
): MetaProgressState {
  const nextUid = Math.max(1000, meta.nextMetaItemUid ?? 1000);
  const stored: import('./types').OwnedItemInstance = {
    ...item,
    uid: nextUid,
  };
  const next: MetaProgressState = {
    ...meta,
    spiritualChest: [...(meta.spiritualChest ?? []), stored],
    nextMetaItemUid: nextUid + 1,
  };
  saveMetaProgress(next);
  return next;
}

export function removeItemFromSpiritualChest(
  meta: MetaProgressState,
  uid: number,
): MetaProgressState {
  const next: MetaProgressState = {
    ...meta,
    spiritualChest: (meta.spiritualChest ?? []).filter((i) => i.uid !== uid),
  };
  saveMetaProgress(next);
  return next;
}

export function removePendingLegacyItem(
  meta: MetaProgressState,
  uid: number,
): MetaProgressState {
  const next: MetaProgressState = {
    ...meta,
    pendingLegacyItems: (meta.pendingLegacyItems ?? []).filter((i) => i.uid !== uid),
  };
  saveMetaProgress(next);
  return next;
}

export function moveLegacyItemToSpiritualChest(
  meta: MetaProgressState,
  uid: number,
): MetaProgressState {
  const found = (meta.pendingLegacyItems ?? []).find((i) => i.uid === uid);
  if (!found) return meta;
  const next: MetaProgressState = {
    ...meta,
    pendingLegacyItems: (meta.pendingLegacyItems ?? []).filter((i) => i.uid !== uid),
    spiritualChest: [...(meta.spiritualChest ?? []), found],
  };
  saveMetaProgress(next);
  return next;
}

export function clearPendingLegacyItems(meta: MetaProgressState): MetaProgressState {
  const next: MetaProgressState = {
    ...meta,
    pendingLegacyItems: [],
  };
  saveMetaProgress(next);
  return next;
}

export function getNextBuildingUpgradeCost(
  meta: MetaProgressState,
  buildingId: VillageBuildingId,
): number | null {
  const curLevel = meta.buildings[buildingId] ?? 0;
  if (curLevel >= 3) return null;
  return VILLAGE_BUILDINGS[buildingId].costs[curLevel];
}

export function upgradeVillageBuilding(
  meta: MetaProgressState,
  buildingId: VillageBuildingId,
): MetaProgressState {
  const cost = getNextBuildingUpgradeCost(meta, buildingId);
  if (cost === null || meta.gloryShards < cost) return meta;
  const next: MetaProgressState = {
    ...meta,
    gloryShards: meta.gloryShards - cost,
    buildings: {
      ...meta.buildings,
      [buildingId]: (meta.buildings[buildingId] ?? 0) + 1,
    },
  };
  saveMetaProgress(next);
  return next;
}

export function calculateGloryShardsFromStats(stats: Act1RunStats): number {
  return (
    stats.arenasCompleted * 15 +
    stats.bossesDefeated * 100 +
    stats.secondaryChallengesCompleted * 10
  );
}

export function awardGloryShardsToMeta(
  meta: MetaProgressState,
  stats: Act1RunStats,
  completedRun: boolean,
): MetaProgressState {
  const earned = calculateGloryShardsFromStats(stats);
  const next: MetaProgressState = {
    ...meta,
    gloryShards: meta.gloryShards + earned,
    totalRunsAttempted: meta.totalRunsAttempted + 1,
    totalRunsCompleted: meta.totalRunsCompleted + (completedRun ? 1 : 0),
    totalBossesDefeated: meta.totalBossesDefeated + stats.bossesDefeated,
    totalArenasCleared: meta.totalArenasCleared + stats.arenasCompleted,
  };
  saveMetaProgress(next);
  return next;
}

export function getUnlockedTavernRaces(meta: MetaProgressState): RaceId[] {
  const base: RaceId[] = ['human', 'dwarf', 'orc'];
  if ((meta.buildings.mercenaryTavern ?? 0) >= 1) {
    base.push('elf', 'gnome');
  }
  return base;
}

export function getRelicSanctuaryBonuses(meta: MetaProgressState): {
  hpBonus: number;
  magicRdBonus: number;
  extraGold: number;
  extraPotions: number;
} {
  const lvl = meta.buildings.relicSanctuary ?? 0;
  return {
    hpBonus: lvl >= 3 ? 12 : lvl >= 1 ? 6 : 0,
    magicRdBonus: lvl >= 2 ? 2 : 0,
    extraGold: lvl >= 2 ? 15 : 0,
    extraPotions: lvl >= 3 ? 1 : 0,
  };
}
