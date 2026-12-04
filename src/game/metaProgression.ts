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
    subtitle: 'Desbloqueia Raças e Aptidões Raras na Reserva',
    maxLevel: 3,
    costs: [40, 80, 130],
    levelDescriptions: [
      'Nv 1: Desbloqueia Elfo e Gnomo na rolagem inicial e contratações.',
      'Nv 2: Chance de heróis nascerem com Aptidão Rara (+40% XP em vez de +30%).',
      'Nv 3: Reduz custo de contratação no Acampamento em 20% e inicia com +10 Ouro.',
    ],
  },
  scholarGarden: {
    id: 'scholarGarden',
    name: 'Canteiro do Erudito',
    subtitle: 'Amplia Tomos Iniciais e Estoque Arcano do Mercado',
    maxLevel: 3,
    costs: [35, 75, 125],
    levelDescriptions: [
      'Nv 1: Inicia cada Run com +1 Tomo aleatório adicional no Baú.',
      'Nv 2: Mercado Local oferece +1 Tomo extra entre arenas e desconto de 15% em Tomos.',
      'Nv 3: Inicia cada Run com mais +1 Tomo adicional (total +2 extras).',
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
