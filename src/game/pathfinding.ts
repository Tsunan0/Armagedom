import {
  blocksLineOfSight,
  isFlyableOverObstacle,
  isPassableObstacle,
  providesHalfCover,
} from './mapGenerator';
import { RACE_DEFINITIONS } from './races';
import { CombatUnit, CoverLevel, GridCoord, MapSize, TileData, WeatherType } from './types';

export function gridDistance(a: GridCoord, b: GridCoord): number {
  return Math.max(Math.abs(a.x - b.x), Math.abs(a.z - b.z));
}

export function manhattanDistance(a: GridCoord, b: GridCoord): number {
  return Math.abs(a.x - b.x) + Math.abs(a.z - b.z);
}

export function isTilePassable(tile: TileData): boolean {
  if ((tile.tempPillarTurns ?? 0) > 0) return false;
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

export function isTileOccupiedByUnit(
  x: number,
  z: number,
  units: CombatUnit[],
  ignoreUnitId?: string,
): CombatUnit | undefined {
  return units.find((u) => u.alive && u.id !== ignoreUnitId && u.x === x && u.z === z);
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
    unit.status.rootedTurns > 0 ||
    unit.status.paralyzedTurns > 0 ||
    unit.status.petrifiedTurns > 0
  ) {
    return new Map();
  }

  const canPassEnemies =
    unit.incorporeal || (!unit.isMonster && RACE_DEFINITIONS[unit.race].canPassThroughEnemies);
  const canStepTile = (tile: TileData): boolean => {
    if (unit.incorporeal) return true;
    if (unit.canFly) return isTileFlyableOver(tile);
    return isTilePassable(tile);
  };
  const stepCost = weather === 'blizzard' && !unit.canFly ? 2 : 1;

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
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ];

  while (queue.length > 0) {
    queue.sort((a, b) => a.cost - b.cost);
    const cur = queue.shift()!;
    if (cur.cost >= maxSteps) continue;

    for (const [dx, dz] of dirs) {
      const nx = cur.x + dx;
      const nz = cur.z + dz;
      if (nx < 0 || nx >= size || nz < 0 || nz >= size) continue;

      const tile = grid[nz][nx];
      if (!canStepTile(tile)) continue;

      const occupant = isTileOccupiedByUnit(nx, nz, units, unit.id);
      if (occupant) {
        if (!unit.incorporeal && (!canPassEnemies || occupant.team === unit.team)) {
          continue;
        }
      }

      if (dx !== 0 && dz !== 0 && !unit.incorporeal) {
        const adj1 = grid[cur.z][nx];
        const adj2 = grid[nz][cur.x];
        if (!canStepTile(adj1) || !canStepTile(adj2)) {
          continue;
        }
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

  const occupiedKeys = new Set<string>();
  for (const u of units) {
    if (u.alive && u.id !== unit.id) {
      occupiedKeys.add(`${u.x},${u.z}`);
    }
  }

  const distMap = new Map<string, ReachableTileNode>();
  for (const [key, node] of allNodes.entries()) {
    if (key === startKey || occupiedKeys.has(key)) continue;
    const [xs, zs] = key.split(',').map(Number);
    const t = grid[zs]?.[xs];
    if (!t || !isTilePassable(t)) continue;

    const fullPath: GridCoord[] = [];
    let curKey: string | null = key;
    let safety = 0;
    while (curKey && curKey !== startKey && safety < size * size) {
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
  const ax = attacker.x - target.x;
  const az = attacker.z - target.z;
  const aLen = Math.hypot(ax, az);
  if (aLen === 0) return false;

  const alliesAdj = units.filter(
    (u) =>
      u.alive &&
      u.id !== attacker.id &&
      u.team === attacker.team &&
      gridDistance(u, target) <= 1,
  );
  if (alliesAdj.length === 0) return false;

  for (const ally of alliesAdj) {
    const bx = ally.x - target.x;
    const bz = ally.z - target.z;
    const bLen = Math.hypot(bx, bz);
    if (bLen === 0) continue;
    const dot = (ax / aLen) * (bx / bLen) + (az / aLen) * (bz / bLen);
    if (dot <= -0.25) return true;
  }
  return alliesAdj.length >= 1 && gridDistance(attacker, target) <= 1;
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

  const dist = gridDistance({ x: ax, z: az }, { x: tx, z: tz });
  if (dist <= 1) {
    return { hasLoS: true, cover: 'none' };
  }

  const steps = Math.max(Math.abs(tx - ax), Math.abs(tz - az)) * 4;
  let sawHalfCover = false;

  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const sx = ax + (tx - ax) * t;
    const sz = az + (tz - az) * t;
    const gx = Math.round(sx);
    const gz = Math.round(sz);

    if (gx < 0 || gx >= size || gz < 0 || gz >= size) continue;
    if ((gx === ax && gz === az) || (gx === tx && gz === tz)) continue;

    const tile = grid[gz][gx];
    if (doesTileBlockLoS(tile)) {
      return { hasLoS: false, cover: 'full' };
    }
    if (providesHalfCover(tile.obstacle, tile.destroyed)) {
      sawHalfCover = true;
    }

    const blockingUnit = units.find((u) => u.alive && u.x === gx && u.z === gz);
    if (blockingUnit) {
      sawHalfCover = true;
    }
  }

  const dirX = Math.sign(ax - tx);
  const dirZ = Math.sign(az - tz);
  const checkCoords: GridCoord[] = [];
  if (dirX !== 0) checkCoords.push({ x: tx + dirX, z: tz });
  if (dirZ !== 0) checkCoords.push({ x: tx, z: tz + dirZ });

  for (const c of checkCoords) {
    if (c.x < 0 || c.x >= size || c.z < 0 || c.z >= size) continue;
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
  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];
  for (const [dx, dz] of dirs) {
    const nx = x + dx;
    const nz = z + dz;
    if (nx < 0 || nx >= size || nz < 0 || nz >= size) continue;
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
  mapSize: MapSize,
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
    if (gx < 0 || gx >= mapSize || gz < 0 || gz >= mapSize) break;
    const key = `${gx},${gz}`;
    if (!seen.has(key)) {
      seen.add(key);
      coords.push({ x: gx, z: gz });
    }
  }
  return coords;
}
