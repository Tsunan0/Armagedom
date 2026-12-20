import {
  blocksLineOfSight,
  isFlyableOverObstacle,
  isPassableObstacle,
  providesHalfCover,
} from './mapGenerator';
import { RACE_DEFINITIONS } from './races';
import { CombatUnit, CoverLevel, GridCoord, MapSize, TileData, WeatherType } from './types';

export function gridDistance(a: GridCoord, b: GridCoord): number {
  return Math.abs(a.x - b.x) + Math.abs(a.z - b.z);
}

export function chebyshevDistance(a: GridCoord, b: GridCoord): number {
  return Math.max(Math.abs(a.x - b.x), Math.abs(a.z - b.z));
}

export function manhattanDistance(a: GridCoord, b: GridCoord): number {
  return Math.abs(a.x - b.x) + Math.abs(a.z - b.z);
}

export function isTilePassable(tile: TileData): boolean {
  if ((tile.tempPillarTurns ?? 0) > 0) return false;
  return isPassableObstacle(tile.obstacle, tile.destroyed);
}

export function isTilePassableForUnit(
  tile: TileData,
  unit?: { canFly?: boolean; canWalkOnWater?: boolean } | null,
): boolean {
  if ((tile.tempPillarTurns ?? 0) > 0) return false;
  if (tile.obstacle === 'water_canal' && !tile.destroyed) {
    return Boolean(unit?.canFly || unit?.canWalkOnWater);
  }
  return isPassableObstacle(tile.obstacle, tile.destroyed);
}

export function isTileFlyableOver(tile: TileData): boolean {
  if ((tile.tempPillarTurns ?? 0) > 0) return false;
  return isFlyableOverObstacle(tile.obstacle, tile.destroyed);
}

export function doesTileBlockLoS(tile: TileData): boolean {
  if ((tile.tempPillarTurns ?? 0) > 0) return true;
  return blocksLineOfSight(tile.obstacle, tile.destroyed);
}

export function getUnitFootprintSize(
  unit?: { footprintSize?: 1 | 2 | 3 } | null,
): 1 | 2 | 3 {
  if (!unit?.footprintSize) return 1;
  return unit.footprintSize === 3 ? 3 : unit.footprintSize === 2 ? 2 : 1;
}

export function getUnitOccupiedTiles(
  unit: { x: number; z: number; footprintSize?: 1 | 2 | 3 },
  overrideX?: number,
  overrideZ?: number,
): GridCoord[] {
  const s = getUnitFootprintSize(unit);
  const ax = overrideX ?? unit.x;
  const az = overrideZ ?? unit.z;
  const tiles: GridCoord[] = [];
  for (let dz = 0; dz < s; dz++) {
    for (let dx = 0; dx < s; dx++) {
      tiles.push({ x: ax + dx, z: az + dz });
    }
  }
  return tiles;
}

export function unitOccupiesTile(
  unit: { x: number; z: number; footprintSize?: 1 | 2 | 3 },
  tx: number,
  tz: number,
): boolean {
  const s = getUnitFootprintSize(unit);
  return tx >= unit.x && tx < unit.x + s && tz >= unit.z && tz < unit.z + s;
}

export function getUnitCenterCoord(
  unit: { x: number; z: number; footprintSize?: 1 | 2 | 3 },
): { x: number; z: number } {
  const offset = (getUnitFootprintSize(unit) - 1) * 0.5;
  return { x: unit.x + offset, z: unit.z + offset };
}

export function getClosestFootprintTile(
  unit: { x: number; z: number; footprintSize?: 1 | 2 | 3 },
  from: GridCoord,
): GridCoord {
  const s = getUnitFootprintSize(unit);
  return {
    x: Math.max(unit.x, Math.min(unit.x + s - 1, from.x)),
    z: Math.max(unit.z, Math.min(unit.z + s - 1, from.z)),
  };
}

export function getClosestFootprintTilePair(
  a: { x: number; z: number; footprintSize?: 1 | 2 | 3 },
  b: { x: number; z: number; footprintSize?: 1 | 2 | 3 },
): { from: GridCoord; to: GridCoord } {
  const bCenter = getUnitCenterCoord(b);
  const from = getClosestFootprintTile(a, {
    x: Math.round(bCenter.x),
    z: Math.round(bCenter.z),
  });
  const to = getClosestFootprintTile(b, from);
  const refinedFrom = getClosestFootprintTile(a, to);
  return { from: refinedFrom, to };
}

export function unitToTileDistance(
  unit: { x: number; z: number; footprintSize?: 1 | 2 | 3 },
  coord: GridCoord,
): number {
  const closest = getClosestFootprintTile(unit, coord);
  return Math.abs(closest.x - coord.x) + Math.abs(closest.z - coord.z);
}

export function unitGridDistance(
  a: { x: number; z: number; footprintSize?: 1 | 2 | 3 },
  b: { x: number; z: number; footprintSize?: 1 | 2 | 3 },
): number {
  const sa = getUnitFootprintSize(a);
  const sb = getUnitFootprintSize(b);
  const dx =
    a.x + sa - 1 < b.x
      ? b.x - (a.x + sa - 1)
      : b.x + sb - 1 < a.x
        ? a.x - (b.x + sb - 1)
        : 0;
  const dz =
    a.z + sa - 1 < b.z
      ? b.z - (a.z + sa - 1)
      : b.z + sb - 1 < a.z
        ? a.z - (b.z + sb - 1)
        : 0;
  return dx + dz;
}

export function unitChebyshevDistance(
  a: { x: number; z: number; footprintSize?: 1 | 2 | 3 },
  b: { x: number; z: number; footprintSize?: 1 | 2 | 3 },
): number {
  const sa = getUnitFootprintSize(a);
  const sb = getUnitFootprintSize(b);
  const dx =
    a.x + sa - 1 < b.x
      ? b.x - (a.x + sa - 1)
      : b.x + sb - 1 < a.x
        ? a.x - (b.x + sb - 1)
        : 0;
  const dz =
    a.z + sa - 1 < b.z
      ? b.z - (a.z + sa - 1)
      : b.z + sb - 1 < a.z
        ? a.z - (b.z + sb - 1)
        : 0;
  return Math.max(dx, dz);
}

/**
 * Distância híbrida canônica:
 * - Corpo a corpo (alcance <= 1): aceita todas as 8 direções ao redor, incluindo diagonais (Chebyshev).
 * - À distância (alcance > 1): mantém distância de Manhattan.
 */
export function isTargetWithinAttackRange(
  a: { x: number; z: number; footprintSize?: 1 | 2 | 3 },
  b: { x: number; z: number; footprintSize?: 1 | 2 | 3 },
  range: number,
): boolean {
  if (range <= 1) {
    return unitChebyshevDistance(a, b) <= Math.max(0, range);
  }
  return unitGridDistance(a, b) <= range;
}

export function isCoordWithinAttackRange(
  a: { x: number; z: number; footprintSize?: 1 | 2 | 3 },
  tx: number,
  tz: number,
  range: number,
): boolean {
  if (range <= 1) {
    return unitChebyshevDistance(a, { x: tx, z: tz, footprintSize: 1 }) <= Math.max(0, range);
  }
  return unitToTileDistance(a, { x: tx, z: tz }) <= range;
}

/**
 * Encontra a casa livre mais próxima para Ressuscitar um herói abatido
 * (tenta a casa original; se ocupada por outra unidade, busca nas adjacentes).
 */
export function findNearestFreeTileForRevive(
  grid: TileData[][],
  units: CombatUnit[],
  reviveTarget: CombatUnit,
): GridCoord {
  const height = grid.length;
  const width = grid[0]?.length ?? 0;
  const start: GridCoord = { x: reviveTarget.x, z: reviveTarget.z };
  const isFree = (x: number, z: number): boolean => {
    if (x < 0 || z < 0 || x >= width || z >= height) return false;
    const tile = grid[z]?.[x];
    if (!tile || !isTilePassableForUnit(tile, reviveTarget)) return false;
    return !isTileOccupiedByUnit(x, z, units, reviveTarget.id);
  };
  if (isFree(start.x, start.z)) return start;

  for (let radius = 1; radius <= Math.max(width, height); radius++) {
    const candidates: GridCoord[] = [];
    for (let dz = -radius; dz <= radius; dz++) {
      for (let dx = -radius; dx <= radius; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== radius) continue;
        const nx = start.x + dx;
        const nz = start.z + dz;
        if (isFree(nx, nz)) candidates.push({ x: nx, z: nz });
      }
    }
    if (candidates.length > 0) {
      candidates.sort(
        (a, b) =>
          Math.abs(a.x - start.x) + Math.abs(a.z - start.z) -
          (Math.abs(b.x - start.x) + Math.abs(b.z - start.z)),
      );
      return candidates[0];
    }
  }
  return start;
}

export function getSurroundingRingCoordsForUnit(
  unit: { x: number; z: number; footprintSize?: 1 | 2 | 3 },
  mapWidth: number,
  mapHeight: number,
  includeSelf = false,
): GridCoord[] {
  const s = getUnitFootprintSize(unit);
  const coords: GridCoord[] = [];
  for (let gz = unit.z - 1; gz <= unit.z + s; gz++) {
    for (let gx = unit.x - 1; gx <= unit.x + s; gx++) {
      if (gx < 0 || gx >= mapWidth || gz < 0 || gz >= mapHeight) continue;
      if (!includeSelf && unitOccupiesTile(unit, gx, gz)) continue;
      coords.push({ x: gx, z: gz });
    }
  }
  return coords;
}

export function isTileOccupiedByUnit(
  x: number,
  z: number,
  units: CombatUnit[],
  ignoreUnitId?: string,
): CombatUnit | undefined {
  return units.find(
    (u) => u.alive && u.id !== ignoreUnitId && unitOccupiesTile(u, x, z),
  );
}

/**
 * Seção 2.4 & 4.3 — Corpo no grid: bloqueia ocupação (parada), nunca passagem (trânsito).
 */
export function isTileOccupiedByCorpse(
  x: number,
  z: number,
  units: CombatUnit[],
  ignoreUnitId?: string,
): CombatUnit | undefined {
  return units.find(
    (u) => !u.alive && Boolean(u.hasCorpse) && u.id !== ignoreUnitId && unitOccupiesTile(u, x, z),
  );
}

export function canFootprintFitAt(
  grid: TileData[][],
  width: number,
  height: number,
  units: CombatUnit[],
  unit: {
    id?: string;
    team?: CombatUnit['team'];
    footprintSize?: 1 | 2 | 3;
    canFly?: boolean;
    canWalkOnWater?: boolean;
    incorporeal?: boolean;
  },
  ax: number,
  az: number,
  options?: {
    forStop?: boolean;
    canPassEnemies?: boolean;
  },
): boolean {
  const s = getUnitFootprintSize(unit);
  if (ax < 0 || az < 0 || ax + s > width || az + s > height) return false;
  const forStop = options?.forStop ?? true;
  const canPassEnemies = Boolean(options?.canPassEnemies);

  for (let dz = 0; dz < s; dz++) {
    for (let dx = 0; dx < s; dx++) {
      const gx = ax + dx;
      const gz = az + dz;
      const tile = grid[gz]?.[gx];
      if (!tile) return false;
      if (forStop) {
        if (!isTilePassableForUnit(tile, unit)) return false;
      } else if (!unit.incorporeal) {
        const ok = unit.canFly ? isTileFlyableOver(tile) : isTilePassableForUnit(tile, unit);
        if (!ok) return false;
      }

      const occ = isTileOccupiedByUnit(gx, gz, units, unit.id);
      if (occ) {
        if (forStop) return false;
        if (!unit.incorporeal && (!canPassEnemies || occ.team === unit.team)) {
          return false;
        }
      }
      // Heróis abatidos ficam invisíveis e totalmente atravessáveis/ocupáveis (inclusive para parada).
    }
  }
  return true;
}

export interface ReachableTileNode {
  cost: number;
  parent: string | null;
  path?: GridCoord[];
}

export function computeReachableTiles(
  grid: TileData[][],
  size: MapSize,
  units: CombatUnit[],
  unit: CombatUnit,
  maxSteps: number,
  weather: WeatherType = 'clear',
): Map<string, ReachableTileNode> {
  if (
    maxSteps <= 0 ||
    unit.status.hiddenTurns > 0 ||
    unit.status.rootedTurns > 0 ||
    unit.status.paralyzedTurns > 0 ||
    unit.status.petrifiedTurns > 0 ||
    (unit.status.cocoonTurns ?? 0) > 0
  ) {
    return new Map();
  }

  const height = grid.length;
  const width = grid[0]?.length ?? size;
  const footprintSize = getUnitFootprintSize(unit);

  const canPassEnemies =
    unit.incorporeal || (!unit.isMonster && RACE_DEFINITIONS[unit.race].canPassThroughEnemies);
  const hasPushcart = !unit.isMonster && (unit.skills?.merchant_pushcart ?? 0) >= 1;
  const stepCost =
    weather === 'blizzard' && !unit.canFly && !unit.canWalkOnWater && !hasPushcart ? 2 : 1;

  const startKey = `${unit.x},${unit.z}`;
  const allNodes = new Map<string, { cost: number; parent: string | null }>();
  allNodes.set(startKey, { cost: 0, parent: null });

  const queue: Array<{ x: number; z: number; cost: number }> = [
    { x: unit.x, z: unit.z, cost: 0 },
  ];

  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];

  while (queue.length > 0) {
    queue.sort((a, b) => a.cost - b.cost);
    const cur = queue.shift()!;
    if (cur.cost >= maxSteps) continue;

    for (const [dx, dz] of dirs) {
      const nx = cur.x + dx;
      const nz = cur.z + dz;
      if (nx < 0 || nx + footprintSize > width || nz < 0 || nz + footprintSize > height) continue;

      if (
        !canFootprintFitAt(grid, width, height, units, unit, nx, nz, {
          forStop: false,
          canPassEnemies,
        })
      ) {
        continue;
      }

      const nextCost = cur.cost + stepCost;
      if (nextCost > maxSteps) continue;

      const key = `${nx},${nz}`;
      const prev = allNodes.get(key);
      if (!prev || nextCost < prev.cost) {
        allNodes.set(key, { cost: nextCost, parent: `${cur.x},${cur.z}` });
        queue.push({ x: nx, z: nz, cost: nextCost });
      }
    }
  }

  const distMap = new Map<string, ReachableTileNode>();
  for (const [key, node] of allNodes.entries()) {
    if (key === startKey) continue;
    const [xs, zs] = key.split(',').map(Number);
    if (!canFootprintFitAt(grid, width, height, units, unit, xs, zs, { forStop: true })) {
      continue;
    }

    const fullPath: GridCoord[] = [];
    let curKey: string | null = key;
    let safety = 0;
    while (curKey && curKey !== startKey && safety < width * height) {
      safety++;
      const [px, pz] = curKey.split(',').map(Number);
      fullPath.unshift({ x: px, z: pz });
      curKey = allNodes.get(curKey)?.parent ?? null;
    }

    distMap.set(key, {
      cost: node.cost,
      parent: node.parent,
      path: fullPath,
    });
  }

  return distMap;
}

export function reconstructPath(
  reachable: Map<string, ReachableTileNode>,
  start: GridCoord,
  dest: GridCoord,
): GridCoord[] {
  const destKey = `${dest.x},${dest.z}`;
  const destNode = reachable.get(destKey);
  if (!destNode) return [];
  if (destNode.path) return destNode.path;

  const path: GridCoord[] = [];
  let curKey: string | null = destKey;
  const startKey = `${start.x},${start.z}`;

  while (curKey && curKey !== startKey) {
    const [xs, zs] = curKey.split(',').map(Number);
    path.unshift({ x: xs, z: zs });
    const node = reachable.get(curKey);
    curKey = node ? node.parent : null;
  }

  return path;
}

export function isFlankingTarget(
  attacker: CombatUnit,
  target: CombatUnit,
  units: CombatUnit[],
): boolean {
  const atkCenter = getUnitCenterCoord(attacker);
  const tgtCenter = getUnitCenterCoord(target);
  const ax = atkCenter.x - tgtCenter.x;
  const az = atkCenter.z - tgtCenter.z;
  const aLen = Math.hypot(ax, az);
  if (aLen === 0) return false;

  const alliesAdj = units.filter(
    (u) =>
      u.alive &&
      u.id !== attacker.id &&
      u.team === attacker.team &&
      unitGridDistance(u, target) <= 1,
  );
  if (alliesAdj.length === 0) return false;

  for (const ally of alliesAdj) {
    const allyCenter = getUnitCenterCoord(ally);
    const bx = allyCenter.x - tgtCenter.x;
    const bz = allyCenter.z - tgtCenter.z;
    const bLen = Math.hypot(bx, bz);
    if (bLen === 0) continue;
    const dot = (ax / aLen) * (bx / bLen) + (az / aLen) * (bz / bLen);
    if (dot <= -0.25) return true;
  }
  return alliesAdj.length >= 1 && unitGridDistance(attacker, target) <= 1;
}

function segmentIntersectsTileBox(
  ax: number,
  az: number,
  tx: number,
  tz: number,
  gx: number,
  gz: number,
  halfExtent = 0.48,
): boolean {
  const dx = tx - ax;
  const dz = tz - az;
  const minX = gx - halfExtent;
  const maxX = gx + halfExtent;
  const minZ = gz - halfExtent;
  const maxZ = gz + halfExtent;

  let tMin = 0;
  let tMax = 1;

  if (Math.abs(dx) < 1e-8) {
    if (ax < minX || ax > maxX) return false;
  } else {
    let tx1 = (minX - ax) / dx;
    let tx2 = (maxX - ax) / dx;
    if (tx1 > tx2) {
      const tmp = tx1;
      tx1 = tx2;
      tx2 = tmp;
    }
    tMin = Math.max(tMin, tx1);
    tMax = Math.min(tMax, tx2);
    if (tMin > tMax) return false;
  }

  if (Math.abs(dz) < 1e-8) {
    if (az < minZ || az > maxZ) return false;
  } else {
    let tz1 = (minZ - az) / dz;
    let tz2 = (maxZ - az) / dz;
    if (tz1 > tz2) {
      const tmp = tz1;
      tz1 = tz2;
      tz2 = tmp;
    }
    tMin = Math.max(tMin, tz1);
    tMax = Math.min(tMax, tz2);
    if (tMin > tMax) return false;
  }

  return tMax >= 0 && tMin <= 1 && tMin < tMax;
}

function pointToSegmentDistanceSq(
  px: number,
  pz: number,
  ax: number,
  az: number,
  tx: number,
  tz: number,
): number {
  const dx = tx - ax;
  const dz = tz - az;
  const lenSq = dx * dx + dz * dz;
  if (lenSq < 1e-8) {
    const ex = px - ax;
    const ez = pz - az;
    return ex * ex + ez * ez;
  }
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / lenSq));
  const cx = ax + dx * t;
  const cz = az + dz * t;
  const ex = px - cx;
  const ez = pz - cz;
  return ex * ex + ez * ez;
}

export function evaluateLineOfSightAndCover(
  grid: TileData[][],
  size: MapSize,
  units: CombatUnit[],
  ax: number,
  az: number,
  tx: number,
  tz: number,
  ignoreObstacles = false,
): { hasLoS: boolean; cover: CoverLevel } {
  if (ignoreObstacles) {
    return { hasLoS: true, cover: 'none' };
  }

  const height = grid.length;
  const width = grid[0]?.length ?? size;

  const dist = gridDistance({ x: ax, z: az }, { x: tx, z: tz });
  if (dist === 0 || dist === 1) {
    return { hasLoS: true, cover: 'none' };
  }
  if (chebyshevDistance({ x: ax, z: az }, { x: tx, z: tz }) === 1) {
    // Diagonal corner neighbor (Manhattan dist 2): blocked if both shared corner walls block LoS
    const t1 = grid[az]?.[tx];
    const t2 = grid[tz]?.[ax];
    if (t1 && t2 && doesTileBlockLoS(t1) && doesTileBlockLoS(t2)) {
      return { hasLoS: false, cover: 'full' };
    }
    const hasCornerHalf = Boolean(
      (t1 && (providesHalfCover(t1.obstacle, t1.destroyed) || doesTileBlockLoS(t1))) ||
        (t2 && (providesHalfCover(t2.obstacle, t2.destroyed) || doesTileBlockLoS(t2))),
    );
    return { hasLoS: true, cover: hasCornerHalf ? 'half' : 'none' };
  }

  const minX = Math.max(0, Math.min(ax, tx));
  const maxX = Math.min(width - 1, Math.max(ax, tx));
  const minZ = Math.max(0, Math.min(az, tz));
  const maxZ = Math.min(height - 1, Math.max(az, tz));

  const originUnit = isTileOccupiedByUnit(ax, az, units);
  const destUnit = isTileOccupiedByUnit(tx, tz, units);

  let sawHalfCover = false;

  // 1. Exact 2D segment-vs-tile-AABB check for every tile in the ray's bounding box
  for (let gz = minZ; gz <= maxZ; gz++) {
    for (let gx = minX; gx <= maxX; gx++) {
      if ((gx === ax && gz === az) || (gx === tx && gz === tz)) continue;
      if (!segmentIntersectsTileBox(ax, az, tx, tz, gx, gz, 0.48)) continue;

      const tile = grid[gz]?.[gx];
      if (!tile) continue;
      if (doesTileBlockLoS(tile)) {
        return { hasLoS: false, cover: 'full' };
      }
      if (providesHalfCover(tile.obstacle, tile.destroyed)) {
        sawHalfCover = true;
      }

      const blockingUnit = units.find(
        (u) =>
          u.alive &&
          u.id !== originUnit?.id &&
          u.id !== destUnit?.id &&
          unitOccupiesTile(u, gx, gz),
      );
      if (blockingUnit) {
        sawHalfCover = true;
      }
    }
  }

  // 2. Diagonal corner-pinch check: block rays squeezing between two diagonally adjacent walls
  const cornerTolSq = 0.04 * 0.04;
  for (let cz = minZ; cz < maxZ; cz++) {
    for (let cx = minX; cx < maxX; cx++) {
      const cornerX = cx + 0.5;
      const cornerZ = cz + 0.5;
      if (pointToSegmentDistanceSq(cornerX, cornerZ, ax, az, tx, tz) > cornerTolSq) {
        continue;
      }
      const tl = grid[cz]?.[cx];
      const tr = grid[cz]?.[cx + 1];
      const bl = grid[cz + 1]?.[cx];
      const br = grid[cz + 1]?.[cx + 1];
      const pair1Blocks =
        Boolean(tl && br && doesTileBlockLoS(tl) && doesTileBlockLoS(br)) &&
        !(cx === ax && cz === az) &&
        !(cx === tx && cz === tz) &&
        !(cx + 1 === ax && cz + 1 === az) &&
        !(cx + 1 === tx && cz + 1 === tz);
      const pair2Blocks =
        Boolean(tr && bl && doesTileBlockLoS(tr) && doesTileBlockLoS(bl)) &&
        !(cx + 1 === ax && cz === az) &&
        !(cx + 1 === tx && cz === tz) &&
        !(cx === ax && cz + 1 === az) &&
        !(cx === tx && cz + 1 === tz);
      if (pair1Blocks || pair2Blocks) {
        return { hasLoS: false, cover: 'full' };
      }
    }
  }

  const dirX = Math.sign(ax - tx);
  const dirZ = Math.sign(az - tz);
  const checkCoords: GridCoord[] = [];
  if (dirX !== 0) checkCoords.push({ x: tx + dirX, z: tz });
  if (dirZ !== 0) checkCoords.push({ x: tx, z: tz + dirZ });

  for (const c of checkCoords) {
    if (c.x < 0 || c.x >= width || c.z < 0 || c.z >= height) continue;
    if (c.x === ax && c.z === az) continue;
    const adjTile = grid[c.z][c.x];
    if (
      providesHalfCover(adjTile.obstacle, adjTile.destroyed) ||
      doesTileBlockLoS(adjTile)
    ) {
      sawHalfCover = true;
    }
  }

  return {
    hasLoS: true,
    cover: sawHalfCover ? 'half' : 'none',
  };
}

export function isAdjacentToCover(
  grid: TileData[][],
  size: MapSize,
  x: number,
  z: number,
): boolean {
  const height = grid.length;
  const width = grid[0]?.length ?? size;
  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];
  for (const [dx, dz] of dirs) {
    const nx = x + dx;
    const nz = z + dz;
    if (nx < 0 || nx >= width || nz < 0 || nz >= height) continue;
    const t = grid[nz][nx];
    if (providesHalfCover(t.obstacle, t.destroyed) || doesTileBlockLoS(t)) {
      return true;
    }
  }
  return false;
}

export function getLineCoords(
  ax: number,
  az: number,
  tx: number,
  tz: number,
  maxLength: number,
  mapWidth: MapSize,
  mapHeight: MapSize = mapWidth,
): GridCoord[] {
  const dx = tx - ax;
  const dz = tz - az;
  const len = Math.max(Math.abs(dx), Math.abs(dz));
  if (len === 0) return [];
  const stepX = dx / len;
  const stepZ = dz / len;
  const coords: GridCoord[] = [];
  const seen = new Set<string>();
  seen.add(`${ax},${az}`);
  for (let i = 1; i <= maxLength * 2 && coords.length < maxLength; i++) {
    const gx = Math.round(ax + stepX * i);
    const gz = Math.round(az + stepZ * i);
    if (gx < 0 || gx >= mapWidth || gz < 0 || gz >= mapHeight) break;
    const key = `${gx},${gz}`;
    if (!seen.has(key)) {
      seen.add(key);
      coords.push({ x: gx, z: gz });
    }
  }
  return coords;
}
