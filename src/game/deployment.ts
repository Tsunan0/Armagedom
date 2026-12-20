import { getConnectedFloorTiles, getGridDimensions } from './mapGenerator';
import { GridCoord, TileData, UnitCustomizationDraft } from './types';

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function deterministicShuffle<T>(items: T[], seed: number): T[] {
  const copy = [...items];
  const rng = mulberry32(seed);
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  return copy;
}

export interface PlayerDeploymentZoneInfo {
  /** Axis orientation: true means player side is top 3 rows (z = 0..2); false means left 3 columns (x = 0..2). */
  splitVertical: boolean;
  /** The randomly unlocked starting tiles (2x player unit count, drawn from the first 3 lines of the player's side). */
  unlockedTiles: GridCoord[];
  /** Lookup set of "x,z" keys for unlocked tiles. */
  unlockedKeySet: Set<string>;
}

/**
 * Generates the randomly unlocked player starting tiles when no explicit predefined rule exists:
 * Within the first 3 lines on the Player's side of the combat grid, unlocks 2 × playerUnitCount
 * randomly chosen passable floor tiles.
 */
export function generateRandomPlayerDeploymentTiles(
  grid: TileData[][],
  playerUnitCount: number,
  seed: number,
  predefinedTiles?: GridCoord[],
): PlayerDeploymentZoneInfo {
  const { width, height } = getGridDimensions(grid);
  const splitVertical = height > width;
  const targetCount = Math.max(2, Math.max(1, playerUnitCount) * 2);

  if (predefinedTiles && predefinedTiles.length >= Math.max(1, playerUnitCount)) {
    const valid = predefinedTiles.filter((c) => {
      const t = grid[c.z]?.[c.x];
      return Boolean(t && t.obstacle === 'floor');
    });
    if (valid.length >= Math.max(1, playerUnitCount)) {
      return {
        splitVertical,
        unlockedTiles: valid,
        unlockedKeySet: new Set(valid.map((c) => `${c.x},${c.z}`)),
      };
    }
  }

  const allConnectedFloor = getConnectedFloorTiles(grid);
  const axisCoord = (c: GridCoord) => (splitVertical ? c.z : c.x);

  // Strict primary pool: first 3 lines on the Player's side (0, 1, 2)
  const firstThreeLines = allConnectedFloor.filter((c) => axisCoord(c) < 3);
  const shuffledPrimary = deterministicShuffle(firstThreeLines, seed ^ 0x9e3779b9);

  const chosen: GridCoord[] = shuffledPrimary.slice(0, targetCount);

  // Graceful fallback only if dense walls leave fewer than targetCount floor tiles in lines 0..2
  if (chosen.length < targetCount) {
    const chosenKeys = new Set(chosen.map((c) => `${c.x},${c.z}`));
    const expanded = deterministicShuffle(
      allConnectedFloor.filter((c) => !chosenKeys.has(`${c.x},${c.z}`) && axisCoord(c) < 5),
      seed ^ 0x517cc1b7,
    );
    for (const c of expanded) {
      if (chosen.length >= targetCount) break;
      chosen.push(c);
    }
  }

  return {
    splitVertical,
    unlockedTiles: chosen,
    unlockedKeySet: new Set(chosen.map((c) => `${c.x},${c.z}`)),
  };
}

/**
 * Helper for the optional "Distribuir Aleatoriamente" button inside deployment:
 * assigns each blue hero to a distinct tile from the randomly unlocked pool.
 */
export function buildRandomPlacementInUnlockedTiles(
  blueDrafts: UnitCustomizationDraft[],
  unlockedTiles: GridCoord[],
  seed: number,
): Record<string, GridCoord> {
  const shuffled = deterministicShuffle(unlockedTiles, seed ^ 0x2c1b3c6d);
  const result: Record<string, GridCoord> = {};
  for (let i = 0; i < blueDrafts.length; i++) {
    const draft = blueDrafts[i];
    if (draft.forcedPos) {
      result[draft.draftId] = { ...draft.forcedPos };
      continue;
    }
    const tile = shuffled[i];
    if (tile) {
      result[draft.draftId] = { x: tile.x, z: tile.z };
    }
  }
  return result;
}
