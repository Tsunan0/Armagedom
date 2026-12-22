import {
  ArenaBiome,
  ArenaDensitySelection,
  ArenaDensityType,
  ArenaMissionCard,
  GridCoord,
  MapDimensions,
  MapSize,
  ObstacleType,
  TileData,
} from './types';
import {
  generateThematicArenaGrid,
  isThematicBiome,
  shapeThematicDimensions,
} from './thematicMapGenerator';

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const ARENA_DENSITY_ORDER: ArenaDensitySelection[] = [
  'random',
  'open',
  'tactical',
  'mixed',
  'closed',
];

export const ARENA_DENSITY_META: Record<
  ArenaDensitySelection,
  { name: string; shortDesc: string }
> = {
  random: {
    name: 'Aleatório',
    shortDesc: 'Sorteia o tipo de campo',
  },
  open: {
    name: 'Aberto',
    shortDesc: 'Pouquíssimos obstáculos',
  },
  tactical: {
    name: 'Tático',
    shortDesc: 'Coberturas esparsas',
  },
  mixed: {
    name: 'Misto',
    shortDesc: 'Ocupação equilibrada',
  },
  closed: {
    name: 'Fechado',
    shortDesc: 'Alta densidade e corredores',
  },
};

export function resolveArenaDensity(
  seed: number,
  selection: ArenaDensitySelection = 'mixed',
): ArenaDensityType {
  if (selection !== 'random') return selection;
  const rng = mulberry32(seed ^ 0x9e3779b9);
  const pool: ArenaDensityType[] = ['open', 'tactical', 'mixed', 'closed'];
  return pool[Math.floor(rng() * pool.length)];
}

export function isPassableObstacle(obstacle: ObstacleType, destroyed?: boolean): boolean {
  if (destroyed) return true;
  return obstacle === 'floor';
}

export function isFlyableOverObstacle(obstacle: ObstacleType, destroyed?: boolean): boolean {
  if (destroyed) return true;
  return (
    obstacle === 'floor' ||
    obstacle === 'barrel' ||
    obstacle === 'explosive_barrel' ||
    obstacle === 'car' ||
    obstacle === 'hay_bale' ||
    obstacle === 'crate' ||
    obstacle === 'pit' ||
    obstacle === 'water_canal'
  );
}

export function blocksLineOfSight(obstacle: ObstacleType, destroyed?: boolean): boolean {
  if (destroyed) return false;
  return obstacle === 'wall' || obstacle === 'corner' || obstacle === 'pillar';
}

export function providesHalfCover(obstacle: ObstacleType, destroyed?: boolean): boolean {
  if (destroyed) return false;
  return (
    obstacle === 'barrel' ||
    obstacle === 'explosive_barrel' ||
    obstacle === 'car' ||
    obstacle === 'hay_bale' ||
    obstacle === 'crate'
  );
}

export function resolveMapDimensions(sizeOrDims: MapSize | MapDimensions): MapDimensions {
  if (typeof sizeOrDims === 'number') {
    const s = Math.max(6, Math.round(sizeOrDims));
    return { width: s, height: s };
  }
  return {
    width: Math.max(6, Math.round(sizeOrDims.width)),
    height: Math.max(6, Math.round(sizeOrDims.height)),
  };
}

export function getGridDimensions(grid: TileData[][]): MapDimensions {
  const height = grid.length;
  const width = grid[0]?.length ?? height;
  return { width, height };
}

/**
 * Regra de dimensionamento baseada no número de entidades no início do combate (N):
 * - Lado menor: >= N (nunca menor que o número de entidades iniciais)
 * - Lado maior: >= 2 * N (pelo menos 2x o número de entidades iniciais)
 */
export function validateRoomDimensions(
  width: number,
  height: number,
  initialEntityCount: number,
): MapDimensions {
  const safeEntities = Math.max(4, Math.round(initialEntityCount));
  const minShort = safeEntities;
  const minLong = safeEntities * 2;
  const maxSide = Math.max(48, minLong + 8);

  let w = Math.max(minShort, Math.min(maxSide, Math.round(width)));
  let h = Math.max(minShort, Math.min(maxSide, Math.round(height)));

  if (Math.max(w, h) < minLong) {
    if (w >= h) {
      w = minLong;
    } else {
      h = minLong;
    }
  }
  return { width: w, height: h };
}

/**
 * Rola dimensões procedurais garantindo:
 * - menor lado >= N (número de entidades no começo do combate)
 * - maior lado >= 2 * N (pelo menos 2x o número de entidades)
 */
export function rollProceduralRoomDimensions(
  initialEntityCount: number,
  seed: number,
  options?: { minExtra?: number; maxSideCap?: number },
): MapDimensions {
  const rng = mulberry32((seed ^ 0x6b2f91a3) >>> 0);
  const safeEntities = Math.max(4, Math.round(initialEntityCount));
  const minShort = safeEntities;
  const minLong = safeEntities * 2;
  const extra = Math.min(4, Math.max(0, options?.minExtra ?? 0));
  const cap = Math.max(minLong, options?.maxSideCap ?? Math.max(40, minLong + 6));

  const shortSide = Math.min(
    cap,
    minShort + Math.floor(rng() * 3) + Math.floor(extra / 2),
  );
  const longSide = Math.min(
    cap,
    Math.max(minLong, shortSide * 2) + Math.floor(rng() * 3) + extra,
  );

  // Favorece ligeiramente arenas horizontais (combate esquerda-direita), permitindo verticais
  const horizontal = rng() < 0.78;
  const w = horizontal ? longSide : shortSide;
  const h = horizontal ? shortSide : longSide;
  return validateRoomDimensions(w, h, safeEntities);
}

export function getSpawnZones(
  sizeOrWidth: MapSize | MapDimensions,
  optHeight?: number,
): { blue: GridCoord[]; red: GridCoord[] } {
  const { width, height } =
    typeof sizeOrWidth === 'number'
      ? { width: sizeOrWidth, height: optHeight ?? sizeOrWidth }
      : resolveMapDimensions(sizeOrWidth);

  const blue: GridCoord[] = [];
  const red: GridCoord[] = [];
  const marginZ = height >= 12 ? 2 : height >= 8 ? 1 : 0;
  const zStart = marginZ;
  const zEnd = Math.max(zStart, height - 1 - marginZ);
  const rowsToUse: number[] = [];
  for (let z = zStart; z <= zEnd; z++) rowsToUse.push(z);

  for (const z of rowsToUse) blue.push({ x: 0, z });
  if (width >= 4) {
    for (const z of rowsToUse) blue.push({ x: 1, z });
  }
  for (const z of rowsToUse) red.push({ x: width - 1, z });
  if (width >= 4) {
    for (const z of rowsToUse) red.push({ x: width - 2, z });
  }

  return { blue, red };
}

function isNearSpawnZone(x: number, _z: number, width: number): boolean {
  return x <= 1 || x >= width - 2;
}

interface DensityBudget {
  cornerChance: number;
  cornerArmChance: number;
  wallClusters: number;
  wallMaxLen: number;
  carTargetCount: number;
  barrelTargetCount: number;
  maxExplosiveBarrels: number;
  crateTargetCount: number;
  hayTargetCount: number;
  pitTargetCount: number;
  elevPatches: number;
  icePatches: number;
  /** Orçamento unificado de obstáculos (inclui paredes, pilares, carroças, fossos e caixas/barris quebráveis) */
  maxTotalObstacles: number;
}

function getDensityBudget(density: ArenaDensityType, width: number, height: number): DensityBudget {
  const area = width * height;
  const isSmall = area <= 96;
  const rawScale = area / 81;
  const scale =
    rawScale <= 2.2
      ? Math.max(0.7, rawScale)
      : Math.min(4.6, 2.2 + (rawScale - 2.2) * 0.32);
  const scaled = (smallVal: number, largeVal: number) =>
    isSmall ? smallVal : Math.max(smallVal, Math.round(largeVal * (scale / 2.2)));

  let raw: Omit<DensityBudget, 'maxTotalObstacles'>;
  if (density === 'open') {
    raw = {
      cornerChance: isSmall ? 0.15 : 0.25,
      cornerArmChance: 0.2,
      wallClusters: scaled(0, 1),
      wallMaxLen: 1,
      carTargetCount: scaled(0, 1),
      barrelTargetCount: scaled(1, 2),
      maxExplosiveBarrels: 1,
      crateTargetCount: scaled(1, 2),
      hayTargetCount: scaled(0, 1),
      pitTargetCount: 0,
      elevPatches: 1,
      icePatches: scaled(1, 2),
    };
  } else if (density === 'tactical') {
    raw = {
      cornerChance: 0.35,
      cornerArmChance: 0.35,
      wallClusters: scaled(1, 2),
      wallMaxLen: 2,
      carTargetCount: scaled(1, 2),
      barrelTargetCount: scaled(2, 4),
      maxExplosiveBarrels: 1,
      crateTargetCount: scaled(1, 3),
      hayTargetCount: scaled(1, 2),
      pitTargetCount: scaled(0, 1),
      elevPatches: scaled(1, 2),
      icePatches: scaled(1, 2),
    };
  } else if (density === 'closed') {
    raw = {
      cornerChance: 0.78,
      cornerArmChance: 0.65,
      wallClusters: scaled(4, 7),
      wallMaxLen: isSmall ? 3 : 4,
      carTargetCount: scaled(2, 4),
      barrelTargetCount: scaled(4, 8),
      maxExplosiveBarrels: isSmall ? 2 : 3,
      crateTargetCount: scaled(2, 5),
      hayTargetCount: scaled(2, 4),
      pitTargetCount: scaled(1, 3),
      elevPatches: scaled(2, 4),
      icePatches: scaled(2, 4),
    };
  } else {
    // 'mixed' (balanced medium occupation)
    raw = {
      cornerChance: 0.64,
      cornerArmChance: 0.52,
      wallClusters: scaled(2, 5),
      wallMaxLen: isSmall ? 2 : 3,
      carTargetCount: scaled(2, 3),
      barrelTargetCount: scaled(3, 6),
      maxExplosiveBarrels: isSmall ? 1 : 2,
      crateTargetCount: scaled(2, 3),
      hayTargetCount: scaled(1, 3),
      pitTargetCount: scaled(1, 2),
      elevPatches: scaled(2, 4),
      icePatches: scaled(2, 4),
    };
  }

  // -20% global reduction + redução adicional de 2 itens comuns/obstáculos (incluindo caixas quebráveis)
  const REDUCE_20 = 0.8;
  const trimCount = (v: number) => (v <= 0 ? 0 : Math.round(v * REDUCE_20));

  let wallClusters = trimCount(raw.wallClusters);
  let carTargetCount = trimCount(raw.carTargetCount);
  let barrelTargetCount = trimCount(raw.barrelTargetCount);
  let crateTargetCount = trimCount(raw.crateTargetCount);
  let hayTargetCount = trimCount(raw.hayTargetCount);
  const pitTargetCount = trimCount(raw.pitTargetCount);

  // Redução explícita de 2 itens do orçamento procedural (caixas quebráveis contam como obstáculos comuns)
  let toSubtract = 2;
  const deductOne = (val: number): [number, boolean] => {
    if (toSubtract > 0 && val > 0) {
      toSubtract--;
      return [val - 1, true];
    }
    return [val, false];
  };
  [crateTargetCount] = deductOne(crateTargetCount);
  [barrelTargetCount] = deductOne(barrelTargetCount);
  [hayTargetCount] = deductOne(hayTargetCount);
  [carTargetCount] = deductOne(carTargetCount);
  [wallClusters] = deductOne(wallClusters);

  // Teto unificado de obstáculos (paredes, cantos, carroças, fossos + caixas/barris/fardos quebráveis), já com -2
  const densityRatio =
    density === 'open'
      ? 0.065
      : density === 'tactical'
        ? 0.095
        : density === 'closed'
          ? 0.155
          : 0.12;
  const maxTotalObstacles = Math.max(2, Math.round(area * densityRatio) - 2);

  return {
    cornerChance: Number((raw.cornerChance * REDUCE_20).toFixed(2)),
    cornerArmChance: Number((raw.cornerArmChance * REDUCE_20).toFixed(2)),
    wallClusters,
    wallMaxLen: raw.wallMaxLen,
    carTargetCount,
    barrelTargetCount,
    maxExplosiveBarrels: Math.min(barrelTargetCount, trimCount(raw.maxExplosiveBarrels)),
    crateTargetCount,
    hayTargetCount,
    pitTargetCount,
    elevPatches: trimCount(raw.elevPatches),
    icePatches: trimCount(raw.icePatches),
    maxTotalObstacles,
  };
}

export function generateProceduralMap(
  sizeOrDims: MapSize | MapDimensions,
  seed: number,
  densitySelection: ArenaDensitySelection = 'mixed',
  biome: ArenaBiome = 'default',
): TileData[][] {
  const baseDims = resolveMapDimensions(sizeOrDims);
  if (isThematicBiome(biome)) {
    const grid = generateThematicArenaGrid(biome, baseDims, seed, {
      denseVariant: densitySelection === 'closed',
    });
    ensureArenaConnectivity(grid);
    return grid;
  }
  const { width, height } = baseDims;
  const resolvedDensity = resolveArenaDensity(seed, densitySelection);
  const budget = getDensityBudget(resolvedDensity, width, height);
  const rng = mulberry32(seed);
  const grid: TileData[][] = [];

  for (let z = 0; z < height; z++) {
    const row: TileData[] = [];
    for (let x = 0; x < width; x++) {
      row.push({
        x,
        z,
        obstacle: 'floor',
        elevation: 0,
        terrainEffect: 'normal',
        rotation: 0,
      });
    }
    grid.push(row);
  }

  const inBounds = (x: number, z: number) => x >= 0 && x < width && z >= 0 && z < height;
  const isFree = (x: number, z: number) =>
    inBounds(x, z) && grid[z][x].obstacle === 'floor' && !isNearSpawnZone(x, z, width);

  // Contador unificado de obstáculos: caixas quebráveis, barris e fardos contam juntos com paredes/pilares/carroças/fossos
  let totalObstaclesPlaced = 0;
  const canAddObstacle = (count = 1) => totalObstaclesPlaced + count <= budget.maxTotalObstacles;

  const innerSpanX = Math.max(1, width - 4);
  const innerSpanZ = Math.max(1, height - 2);

  // 1. Place Corner Ruins ("cantos") scaled cleanly to width x height
  const leftCornerX = Math.min(width - 3, width >= 12 ? 3 : 2);
  const rightCornerX = Math.max(leftCornerX + 1, width - 1 - leftCornerX);
  const topCornerZ = height >= 12 ? 1 : 0;
  const botCornerZ = Math.max(topCornerZ + 1, height - 1 - topCornerZ);

  const cornerCandidates: Array<{
    cx: number;
    cz: number;
    dx: number;
    dz: number;
    rot: number;
  }> = [
    { cx: leftCornerX, cz: topCornerZ, dx: 1, dz: 1, rot: 0 },
    { cx: rightCornerX, cz: topCornerZ, dx: -1, dz: 1, rot: Math.PI / 2 },
    { cx: leftCornerX, cz: botCornerZ, dx: 1, dz: -1, rot: -Math.PI / 2 },
    { cx: rightCornerX, cz: botCornerZ, dx: -1, dz: -1, rot: Math.PI },
  ];
  if (width >= 11 && height >= 11) {
    cornerCandidates.push(
      { cx: Math.floor(width * 0.36), cz: Math.floor(height * 0.3), dx: 1, dz: 1, rot: 0 },
      { cx: Math.floor(width * 0.62), cz: Math.floor(height * 0.68), dx: -1, dz: -1, rot: Math.PI },
    );
  }

  for (const c of cornerCandidates) {
    if (!canAddObstacle(1)) break;
    if (rng() < budget.cornerChance && isFree(c.cx, c.cz)) {
      grid[c.cz][c.cx].obstacle = 'corner';
      grid[c.cz][c.cx].rotation = c.rot;
      totalObstaclesPlaced++;

      if (canAddObstacle(1) && rng() < budget.cornerArmChance && isFree(c.cx + c.dx, c.cz)) {
        grid[c.cz][c.cx + c.dx].obstacle = 'wall';
        grid[c.cz][c.cx + c.dx].rotation = 0;
        totalObstaclesPlaced++;
      }
      if (canAddObstacle(1) && rng() < budget.cornerArmChance * 0.85 && isFree(c.cx, c.cz + c.dz)) {
        grid[c.cz + c.dz][c.cx].obstacle = 'wall';
        grid[c.cz + c.dz][c.cx].rotation = Math.PI / 2;
        totalObstaclesPlaced++;
      }
    }
  }

  // 2. Interior Walls
  for (let i = 0; i < budget.wallClusters && canAddObstacle(1); i++) {
    const startX = 2 + Math.floor(rng() * innerSpanX);
    const startZ = 1 + Math.floor(rng() * innerSpanZ);
    const horizontal = rng() < 0.5;
    const len = 1 + Math.floor(rng() * budget.wallMaxLen);

    for (let step = 0; step < len && canAddObstacle(1); step++) {
      const wx = startX + (horizontal ? step : 0);
      const wz = startZ + (horizontal ? 0 : step);
      if (isFree(wx, wz)) {
        grid[wz][wx].obstacle = 'wall';
        grid[wz][wx].rotation = horizontal ? 0 : Math.PI / 2;
        totalObstaclesPlaced++;
      }
    }
  }

  // 3. Wooden Wagons ("carroças")
  let carsPlaced = 0;
  let attempts = 0;
  const maxCarAttempts = Math.max(45, budget.carTargetCount * 14);
  while (carsPlaced < budget.carTargetCount && attempts < maxCarAttempts && canAddObstacle(1)) {
    attempts++;
    const x = 2 + Math.floor(rng() * innerSpanX);
    const z = 1 + Math.floor(rng() * innerSpanZ);
    const horizontal = rng() < 0.5;
    const nx = x + (horizontal ? 1 : 0);
    const nz = z + (horizontal ? 0 : 1);

    if (canAddObstacle(2) && isFree(x, z) && isFree(nx, nz)) {
      const groupId = `car_${carsPlaced}_${seed}`;
      const rot = horizontal ? (rng() < 0.5 ? 0 : Math.PI) : rng() < 0.5 ? Math.PI / 2 : -Math.PI / 2;
      grid[z][x].obstacle = 'car';
      grid[z][x].rotation = rot;
      grid[z][x].carGroupId = groupId;
      grid[z][x].carPart = 'back';

      grid[nz][nx].obstacle = 'car';
      grid[nz][nx].rotation = rot;
      grid[nz][nx].carGroupId = groupId;
      grid[nz][nx].carPart = 'front';
      carsPlaced++;
      totalObstaclesPlaced += 2;
    } else if (isFree(x, z) && attempts > maxCarAttempts * 0.55) {
      grid[z][x].obstacle = 'car';
      grid[z][x].rotation = rng() * Math.PI * 2;
      grid[z][x].carGroupId = `car_${carsPlaced}_${seed}`;
      grid[z][x].carPart = 'single';
      carsPlaced++;
      totalObstaclesPlaced++;
    }
  }

  // 4. Barrels (wooden + rare explosive — contam como obstáculos comuns)
  let explosiveBarrelsPlaced = 0;
  let barrelsPlaced = 0;
  attempts = 0;
  const maxBarrelAttempts = Math.max(80, budget.barrelTargetCount * 10);
  while (barrelsPlaced < budget.barrelTargetCount && attempts < maxBarrelAttempts && canAddObstacle(1)) {
    attempts++;
    const x = 2 + Math.floor(rng() * innerSpanX);
    const z = Math.floor(rng() * height);
    if (isFree(x, z)) {
      const canPlaceExplosive = explosiveBarrelsPlaced < budget.maxExplosiveBarrels;
      const isExplosive = canPlaceExplosive && rng() < 0.22;
      grid[z][x].obstacle = isExplosive ? 'explosive_barrel' : 'barrel';
      grid[z][x].rotation = rng() * Math.PI * 2;
      if (isExplosive) {
        grid[z][x].obstacleHp = 8;
        grid[z][x].maxObstacleHp = 8;
        grid[z][x].destroyed = false;
        explosiveBarrelsPlaced++;
      }
      barrelsPlaced++;
      totalObstaclesPlaced++;
    }
  }

  // 5. Wooden Crates (caixas quebráveis contam como itens/obstáculos comuns)
  let cratesPlaced = 0;
  attempts = 0;
  const maxCrateAttempts = Math.max(60, budget.crateTargetCount * 10);
  while (cratesPlaced < budget.crateTargetCount && attempts < maxCrateAttempts && canAddObstacle(1)) {
    attempts++;
    const x = 2 + Math.floor(rng() * innerSpanX);
    const z = Math.floor(rng() * height);
    if (isFree(x, z)) {
      grid[z][x].obstacle = 'crate';
      grid[z][x].rotation = Math.floor(rng() * 4) * (Math.PI / 2) + (rng() - 0.5) * 0.25;
      cratesPlaced++;
      totalObstaclesPlaced++;
    }
  }

  // 6. Hay Bales (contam como obstáculos comuns)
  let hayPlaced = 0;
  attempts = 0;
  const maxHayAttempts = Math.max(60, budget.hayTargetCount * 10);
  while (hayPlaced < budget.hayTargetCount && attempts < maxHayAttempts && canAddObstacle(1)) {
    attempts++;
    const x = 2 + Math.floor(rng() * innerSpanX);
    const z = Math.floor(rng() * height);
    if (isFree(x, z)) {
      grid[z][x].obstacle = 'hay_bale';
      grid[z][x].rotation = rng() * Math.PI * 2;
      hayPlaced++;
      totalObstaclesPlaced++;
    }
  }

  // 7. Pits
  let pitsPlaced = 0;
  attempts = 0;
  const maxPitAttempts = Math.max(60, budget.pitTargetCount * 10);
  while (pitsPlaced < budget.pitTargetCount && attempts < maxPitAttempts && canAddObstacle(1)) {
    attempts++;
    const x = 2 + Math.floor(rng() * innerSpanX);
    const z = 1 + Math.floor(rng() * innerSpanZ);
    if (isFree(x, z)) {
      grid[z][x].obstacle = 'pit';
      grid[z][x].rotation = Math.floor(rng() * 4) * (Math.PI / 2);
      pitsPlaced++;
      totalObstaclesPlaced++;
    }
  }

  // 8. Elevated Tactical Platforms
  for (let i = 0; i < budget.elevPatches; i++) {
    const cx = 2 + Math.floor(rng() * innerSpanX);
    const cz = 1 + Math.floor(rng() * innerSpanZ);
    for (let dz = 0; dz <= 1; dz++) {
      for (let dx = 0; dx <= 1; dx++) {
        const tx = cx + dx;
        const tz = cz + dz;
        if (inBounds(tx, tz) && !isNearSpawnZone(tx, tz, width) && grid[tz][tx].obstacle === 'floor') {
          if (rng() < 0.72) {
            grid[tz][tx].elevation = 1;
          }
        }
      }
    }
  }

  // 9. Occasional Slick Ice Patches
  let icePlaced = 0;
  attempts = 0;
  while (icePlaced < budget.icePatches && attempts < 40) {
    attempts++;
    const x = 2 + Math.floor(rng() * innerSpanX);
    const z = 1 + Math.floor(rng() * innerSpanZ);
    if (inBounds(x, z) && grid[z][x].obstacle === 'floor' && grid[z][x].elevation === 0) {
      grid[z][x].terrainEffect = 'ice';
      icePlaced++;
    }
  }

  // 10. Connectivity Guarantee
  ensureArenaConnectivity(grid);

  return grid;
}

export function generateAct1ArenaGrid(
  card: ArenaMissionCard,
  threatLevel: number,
  seed: number,
  initialEntityCount?: number,
): TileData[][] {
  const effectiveEntityCount = Math.max(6, initialEntityCount ?? card.enemies.length + 2);
  let dims = rollProceduralRoomDimensions(effectiveEntityCount, seed ^ 0x517cc1b7, {
    maxSideCap: Math.max(card.mapSize * 3 + 4, Math.ceil(effectiveEntityCount * 4) + 5),
  });
  let maxForcedX = 0;
  let maxForcedZ = 0;
  for (const e of card.enemies) {
    if (e.forcedPos) {
      maxForcedX = Math.max(maxForcedX, e.forcedPos.x);
      maxForcedZ = Math.max(maxForcedZ, e.forcedPos.z);
    }
  }

  // Route Act 0 (Prontera) & Act 1 (Payon) thematic cards + Side Contracts through thematicMapGenerator
  if (isThematicBiome(card.biome)) {
    const reservedCoords = new Set<string>(
      card.enemies
        .filter((e) => Boolean(e.forcedPos))
        .map((e) => `${e.forcedPos!.x},${e.forcedPos!.z}`),
    );
    const shaped = shapeThematicDimensions(card.biome, dims, {
      contractTheme: card.contractArenaTheme,
      isBoss: card.isBossArena,
      denseVariant: card.layoutId === 'payon_fields_dense',
    });
    const finalDims: MapDimensions = validateRoomDimensions(
      Math.max(shaped.width, maxForcedX + 2),
      Math.max(shaped.height, maxForcedZ + 2),
      effectiveEntityCount,
    );
    const thematicGrid = generateThematicArenaGrid(card.biome, finalDims, seed ^ 0x517cc1b7, {
      contractTheme: card.contractArenaTheme,
      isBoss: card.isBossArena,
      denseVariant: card.layoutId === 'payon_fields_dense',
      reservedCoords,
    });
    ensureArenaConnectivity(thematicGrid);
    return thematicGrid;
  }

  if (card.layoutId === 'rescue_stronghold') {
    const strongholdW = Math.max(dims.width, dims.height, maxForcedX + 2);
    const strongholdH = Math.min(dims.width, dims.height);
    dims = validateRoomDimensions(
      strongholdW,
      Math.max(strongholdH, maxForcedZ + 2),
      effectiveEntityCount,
    );
  } else if (maxForcedX >= dims.width || maxForcedZ >= dims.height) {
    dims = validateRoomDimensions(
      Math.max(dims.width, maxForcedX + 1),
      Math.max(dims.height, maxForcedZ + 1),
      effectiveEntityCount,
    );
  }
  const { width, height } = dims;
  const isLarge = Math.min(width, height) >= 12;
  const rng = mulberry32(seed ^ 0x517cc1b7);
  const grid: TileData[][] = [];

  for (let z = 0; z < height; z++) {
    const row: TileData[] = [];
    for (let x = 0; x < width; x++) {
      row.push({
        x,
        z,
        obstacle: 'floor',
        elevation: 0,
        terrainEffect: 'normal',
        rotation: 0,
      });
    }
    grid.push(row);
  }

  const inBounds = (x: number, z: number) => x >= 0 && x < width && z >= 0 && z < height;
  const setObs = (x: number, z: number, obstacle: ObstacleType, rot = 0) => {
    if (!inBounds(x, z) || x <= 1) return;
    grid[z][x].obstacle = obstacle;
    grid[z][x].rotation = rot;
    if (obstacle === 'explosive_barrel') {
      grid[z][x].obstacleHp = 8;
      grid[z][x].maxObstacleHp = 8;
      grid[z][x].destroyed = false;
    }
  };
  const setElev = (x: number, z: number, elev: 0 | 1 | 2) => {
    if (!inBounds(x, z)) return;
    grid[z][x].elevation = elev;
  };
  const setIce = (x: number, z: number) => {
    if (!inBounds(x, z) || x <= 1) return;
    if (grid[z][x].obstacle === 'floor') {
      grid[z][x].terrainEffect = 'ice';
    }
  };

  const reservedCoords = new Set<string>(
    card.enemies
      .filter((e) => Boolean(e.forcedPos))
      .map((e) => `${e.forcedPos!.x},${e.forcedPos!.z}`),
  );

  switch (card.layoutId) {
    case 'cavern_entry': {
      setObs(4, 2, 'pillar', 0);
      setObs(4, 6, 'pillar', 0);
      setObs(5, 4, 'corner', 0);
      setObs(3, 3, 'crate', 0.2);
      setObs(6, 5, 'barrel', 0.4);
      setObs(6, 2, 'explosive_barrel', 0);
      break;
    }
    case 'cavern_mine': {
      setObs(4, 3, 'wall', Math.PI / 2);
      setObs(4, 5, 'wall', Math.PI / 2);
      setObs(5, 4, 'pillar', 0);
      setObs(3, 1, 'crate', 0.1);
      setObs(3, 7, 'crate', -0.2);
      setObs(6, 2, 'barrel', 0.5);
      setObs(6, 4, 'car', Math.PI / 2);
      setObs(6, 6, 'explosive_barrel', 0);
      break;
    }
    case 'cavern_deep': {
      setObs(4, 4, 'pillar', 0);
      setObs(4, 9, 'pillar', 0);
      setObs(9, 4, 'pillar', 0);
      setObs(9, 9, 'pillar', 0);
      setObs(6, 2, 'pit', 0);
      setObs(7, 2, 'pit', 0);
      setObs(6, 11, 'pit', 0);
      setObs(7, 11, 'pit', 0);
      setElev(6, 6, 1);
      setElev(7, 6, 1);
      setElev(6, 7, 1);
      setElev(7, 7, 1);
      setObs(5, 5, 'explosive_barrel', 0);
      setObs(8, 8, 'crate', 0.2);
      setObs(3, 6, 'car', 0);
      setObs(10, 7, 'crate', -0.2);
      break;
    }
    case 'cavern_boss': {
      setObs(4, 3, 'pillar', 0);
      setObs(4, 10, 'pillar', 0);
      setObs(10, 3, 'pillar', 0);
      setObs(10, 10, 'pillar', 0);
      for (let z = 5; z <= 8; z++) {
        setElev(8, z, 1);
        setElev(9, z, 1);
      }
      setElev(9, 7, 2);
      setObs(6, 2, 'pit', 0);
      setObs(6, 11, 'pit', 0);
      setObs(5, 6, 'explosive_barrel', 0);
      setObs(5, 7, 'explosive_barrel', 0);
      setObs(3, 5, 'crate', 0);
      setObs(3, 8, 'barrel', 0.5);
      break;
    }
    case 'snow_pass': {
      for (let z = 2; z <= 6; z++) {
        setElev(4, z, 1);
        setElev(5, z, 1);
      }
      setIce(3, 3);
      setIce(3, 5);
      setIce(6, 4);
      setObs(5, 4, 'pillar', 0);
      setObs(3, 2, 'crate', 0.1);
      setObs(6, 6, 'barrel', 0.4);
      break;
    }
    case 'snow_glacier': {
      const span = !isLarge ? Math.min(6, width - 2) : Math.min(10, width - 2);
      const zMin = !isLarge ? 2 : 3;
      const zMax = !isLarge ? Math.min(6, height - 2) : Math.min(10, height - 2);
      for (let x = 3; x <= span; x++) {
        for (let z = zMin; z <= zMax; z++) {
          if ((x + z) % 2 === 0 || x === Math.floor(width / 2)) setIce(x, z);
        }
      }
      if (isLarge) {
        for (let x = 6; x <= 8; x++) {
          for (let z = 5; z <= 8; z++) {
            if (inBounds(x, z)) {
              grid[z][x].terrainEffect = 'normal';
              setElev(x, z, 1);
            }
          }
        }
        setObs(5, 4, 'pillar', 0);
        setObs(9, 9, 'pillar', 0);
        setObs(4, 7, 'crate', 0.2);
      } else {
        setObs(4, 1, 'corner', 0);
        setObs(4, 7, 'corner', Math.PI);
        setObs(6, 4, 'pillar', 0);
        setObs(3, 4, 'crate', 0.2);
      }
      break;
    }
    case 'snow_camp': {
      if (!isLarge) {
        for (let x = 2; x <= 6; x++) {
          setIce(x, 3);
          setIce(x, 4);
          setIce(x, 5);
        }
        for (let x = 4; x <= 6; x++) {
          setElev(x, 1, 1);
          setElev(x, 7, 1);
        }
        setObs(5, 2, 'wall', 0);
        setObs(5, 6, 'wall', 0);
        setObs(3, 1, 'crate', 0);
        setObs(3, 7, 'barrel', 0.7);
      } else {
        for (let x = 3; x <= 10; x++) {
          setIce(x, 5);
          setIce(x, 8);
        }
        for (let z = 3; z <= 10; z++) {
          setElev(10, z, 1);
          setElev(11, z, 1);
        }
        setObs(5, 4, 'wall', Math.PI / 2);
        setObs(5, 9, 'wall', Math.PI / 2);
        setObs(7, 6, 'crate', 0.1);
        setObs(7, 7, 'barrel', 0.4);
        setObs(4, 6, 'hay_bale', 0.3);
      }
      break;
    }
    case 'snow_boss': {
      for (let x = 4; x <= 9; x++) {
        setIce(x, 3);
        setIce(x, 10);
      }
      for (let x = 8; x <= 10; x++) {
        for (let z = 5; z <= 8; z++) setElev(x, z, 1);
      }
      setElev(9, 6, 2);
      setObs(4, 4, 'pillar', 0);
      setObs(4, 9, 'pillar', 0);
      setObs(8, 3, 'pillar', 0);
      setObs(8, 10, 'pillar', 0);
      setObs(6, 5, 'explosive_barrel', 0);
      setObs(6, 8, 'crate', 0.2);
      setObs(3, 6, 'barrel', 0.5);
      break;
    }
    case 'volcanic_rim': {
      setObs(3, 2, 'crate', 0);
      setObs(4, 2, 'pit', 0);
      setObs(4, 4, 'explosive_barrel', 0);
      setObs(5, 2, 'barrel', 0.3);
      setObs(5, 6, 'explosive_barrel', 0);
      setObs(6, 4, 'pillar', 0);
      setObs(6, 6, 'pit', 0);
      setObs(3, 6, 'barrel', 0.9);
      break;
    }
    case 'volcanic_bridge': {
      if (!isLarge) {
        setObs(5, 2, 'pit', 0);
        setObs(5, 6, 'pit', 0);
        setObs(4, 3, 'crate', 0);
        setObs(4, 5, 'crate', 0.2);
        setObs(6, 4, 'explosive_barrel', 0);
        setObs(3, 4, 'barrel', 0.4);
      } else {
        for (let x = 4; x <= 9; x++) {
          setObs(x, 2, 'pit', 0);
          setObs(x, 3, 'pit', 0);
          setObs(x, 10, 'pit', 0);
          setObs(x, 11, 'pit', 0);
        }
        for (let z = 5; z <= 8; z++) {
          setElev(4, z, 1);
          setElev(9, z, 1);
        }
        setObs(6, 5, 'crate', 0);
        setObs(7, 8, 'crate', 0.3);
        setObs(6, 7, 'explosive_barrel', 0);
        setObs(8, 6, 'explosive_barrel', 0);
        setObs(3, 6, 'barrel', 0.4);
      }
      break;
    }
    case 'volcanic_caldera': {
      for (let x = 5; x <= 8; x++) {
        for (let z = 5; z <= 8; z++) setElev(x, z, 1);
      }
      setElev(6, 6, 2);
      setElev(7, 7, 2);
      setObs(4, 3, 'pit', 0);
      setObs(9, 3, 'pit', 0);
      setObs(4, 10, 'pit', 0);
      setObs(9, 10, 'pit', 0);
      setObs(5, 4, 'explosive_barrel', 0);
      setObs(8, 9, 'explosive_barrel', 0);
      setObs(3, 5, 'crate', 0.1);
      setObs(10, 8, 'barrel', 0.5);
      break;
    }
    case 'volcanic_boss': {
      setObs(4, 4, 'pillar', 0);
      setObs(4, 9, 'pillar', 0);
      setObs(10, 4, 'pillar', 0);
      setObs(10, 9, 'pillar', 0);
      setElev(8, 6, 1);
      setElev(8, 7, 1);
      setElev(8, 8, 1);
      setElev(9, 7, 1);
      if (inBounds(8, 7)) {
        grid[7][8].terrainEffect = 'profane_throne';
      }
      setObs(6, 1, 'pit', 0);
      setObs(6, 12, 'pit', 0);
      setObs(5, 2, 'explosive_barrel', 0);
      setObs(5, 11, 'explosive_barrel', 0);
      setObs(3, 6, 'crate', 0);
      setObs(3, 7, 'crate', 0.2);
      break;
    }
    case 'rescue_stronghold': {
      const midZ = Math.floor(height / 2);
      const isIceMap = card.districtId === 'snow_peaks';
      const midlineX = Math.floor(width / 2);

      // Light tactical cover on the player's approach half (x < midlineX)
      const approachX = Math.max(3, Math.floor(midlineX * 0.55));
      if (approachX < midlineX - 1) {
        setObs(approachX, Math.max(2, midZ - 2), 'crate', 0.15);
        setObs(approachX, Math.min(height - 3, midZ + 2), 'barrel', 0.35);
      }

      // Anchor the 3-layer fortified prison garrison tightly around the captive at (width - 2, midZ)
      const cellWallX = Math.max(midlineX + 2, width - 3);
      const towerX = Math.max(midlineX + 1, cellWallX - 3);
      const barricadeX = Math.max(midlineX, towerX - 2);

      // Layer 1: Outer garrison barricade right inside the enemy half
      setObs(barricadeX, midZ - 2, 'wall', Math.PI / 2);
      setObs(barricadeX, midZ + 2, 'wall', Math.PI / 2);
      setObs(barricadeX + 1, midZ - 3, 'pillar', 0);
      setObs(barricadeX + 1, midZ + 3, 'pillar', 0);
      setObs(barricadeX, midZ - 1, 'crate', 0.15);
      setObs(barricadeX, midZ + 1, 'barrel', 0.45);
      setObs(barricadeX + 1, midZ - 1, 'explosive_barrel', 0);
      if (isIceMap) {
        setIce(barricadeX + 1, Math.max(1, midZ - 4));
        setIce(barricadeX + 1, Math.min(height - 2, midZ + 4));
      } else {
        setObs(barricadeX + 1, Math.max(1, midZ - 4), 'pit', 0);
        setObs(barricadeX + 1, Math.min(height - 2, midZ + 4), 'pit', 0);
      }

      // Layer 2: Inner courtyard & dual elevated watchtowers (within <= 5 tiles of captive)
      const northTowerZ = Math.max(2, midZ - 3);
      const southTowerZ = Math.min(height - 3, midZ + 3);
      for (let x = towerX; x <= Math.min(cellWallX - 1, towerX + 2); x++) {
        setElev(x, northTowerZ, 1);
        setElev(x, southTowerZ, 1);
      }
      setElev(towerX + 1, northTowerZ, 2);
      setElev(towerX + 1, southTowerZ, 2);
      setObs(towerX, Math.max(2, midZ - 2), 'pillar', 0);
      setObs(towerX, Math.min(height - 3, midZ + 2), 'pillar', 0);
      setObs(towerX + 1, midZ + 1, 'explosive_barrel', 0);

      // Layer 3: Fortified holding cell around the captive at (width - 2, midZ)
      setObs(cellWallX, midZ - 2, 'pillar', 0);
      setObs(cellWallX, midZ + 2, 'pillar', 0);
      setObs(cellWallX + 1, midZ - 2, 'wall', 0);
      setObs(cellWallX + 1, midZ + 2, 'wall', 0);
      setObs(cellWallX - 1, midZ - 1, 'crate', 0.25);
      setObs(cellWallX - 1, midZ + 1, 'barrel', -0.35);
      break;
    }
    case 'forest_edge': {
      setObs(4, 3, 'wall', Math.PI / 2);
      setObs(4, 5, 'corner', 0);
      setObs(3, 2, 'hay_bale', 0.2);
      setObs(6, 2, 'hay_bale', 0.5);
      setObs(5, 6, 'crate', -0.2);
      setObs(6, 6, 'barrel', 0.4);
      break;
    }
    case 'forest_canopy': {
      if (!isLarge) {
        setObs(4, 2, 'pillar', 0);
        setObs(4, 6, 'pillar', 0);
        setObs(6, 4, 'pillar', 0);
        setObs(3, 4, 'hay_bale', 0.3);
        setObs(5, 3, 'crate', 0.1);
        setObs(5, 5, 'barrel', 0.6);
      } else {
        setObs(4, 3, 'pillar', 0);
        setObs(4, 10, 'pillar', 0);
        setObs(7, 6, 'pillar', 0);
        setObs(9, 3, 'pillar', 0);
        setObs(9, 10, 'pillar', 0);
        setElev(6, 4, 1);
        setElev(7, 4, 1);
        setElev(6, 9, 1);
        setElev(7, 9, 1);
        setObs(5, 6, 'hay_bale', 0.4);
        setObs(5, 7, 'crate', 0.1);
        setObs(8, 6, 'explosive_barrel', 0);
      }
      break;
    }
    case 'forest_glade': {
      if (!isLarge) {
        setObs(5, 2, 'pillar', 0);
        setObs(5, 6, 'pillar', 0);
        setObs(3, 4, 'hay_bale', 0.4);
        setObs(6, 4, 'explosive_barrel', 0);
        setObs(4, 4, 'crate', 0.2);
      } else {
        setObs(5, 4, 'pillar', 0);
        setObs(5, 9, 'pillar', 0);
        setObs(9, 5, 'pillar', 0);
        setObs(9, 8, 'pillar', 0);
        setObs(7, 2, 'pit', 0);
        setObs(7, 11, 'pit', 0);
        setObs(6, 6, 'hay_bale', 0.3);
        setObs(8, 7, 'explosive_barrel', 0);
        setObs(3, 6, 'crate', 0.1);
      }
      break;
    }
    case 'forest_boss': {
      setObs(4, 4, 'pillar', 0);
      setObs(4, 9, 'pillar', 0);
      setObs(9, 4, 'pillar', 0);
      setObs(9, 9, 'pillar', 0);
      for (let z = 5; z <= 8; z++) {
        setElev(10, z, 1);
        setElev(9, z, 1);
      }
      setElev(10, 7, 2);
      setObs(6, 2, 'pit', 0);
      setObs(6, 11, 'pit', 0);
      setObs(6, 5, 'hay_bale', 0.2);
      setObs(6, 8, 'hay_bale', 0.5);
      setObs(5, 7, 'explosive_barrel', 0);
      setObs(3, 4, 'crate', 0);
      break;
    }
  }

  // On tripled large Act 1 arenas, scatter extra tactical cover across the expanded perimeter
  if (Math.max(width, height) >= 18) {
    const extraFeatures = Math.min(28, Math.max(8, Math.round((width * height) / 36)));
    const pool: ObstacleType[] =
      card.districtId === 'wind_forest'
        ? ['pillar', 'hay_bale', 'crate', 'barrel', 'wall']
        : card.districtId === 'snow_peaks'
          ? ['pillar', 'wall', 'crate', 'barrel']
          : ['pillar', 'wall', 'crate', 'barrel', 'corner'];
    let placed = 0;
    let tries = 0;
    while (placed < extraFeatures && tries < extraFeatures * 8) {
      tries++;
      const ox = 3 + Math.floor(rng() * Math.max(1, width - 6));
      const oz = 1 + Math.floor(rng() * Math.max(1, height - 2));
      if (ox < 12 && oz < 12) continue;
      if (reservedCoords.has(`${ox},${oz}`)) continue;
      const t = grid[oz][ox];
      if (t.obstacle !== 'floor' || t.terrainEffect !== 'normal' || t.elevation !== 0) continue;
      const pick = pool[Math.floor(rng() * pool.length)];
      setObs(ox, oz, pick, Math.floor(rng() * 4) * (Math.PI / 2));
      placed++;
    }
  }

  // Threat >= 5: Add extra procedural hazards (pits & explosive barrels) safely
  if (threatLevel >= 5) {
    const hazardCount = threatLevel >= 6 ? 3 : 2;
    let added = 0;
    let guard = 0;
    while (added < hazardCount && guard < 40) {
      guard++;
      const hx = 3 + Math.floor(rng() * Math.max(1, width - 6));
      const hz = 1 + Math.floor(rng() * Math.max(1, height - 2));
      if (reservedCoords.has(`${hx},${hz}`)) continue;
      const t = grid[hz][hx];
      if (t.obstacle === 'floor' && t.terrainEffect === 'normal' && t.elevation === 0) {
        const kind: ObstacleType = rng() < 0.55 ? 'pit' : 'explosive_barrel';
        setObs(hx, hz, kind, 0);
        added++;
      }
    }
  }

  ensureArenaConnectivity(grid);
  return grid;
}

/**
 * Generates a procedural Endless Tower arena tailored to floor depth, density, and biome.
 * All Tower combats use randomized ('scattered') spawns, so we guarantee rich cover,
 * biome flavor (ice patches, lava pits, stalagmites, forest clearings), and full connectivity.
 */
export function generateProceduralTowerMap(
  sizeOrDims: MapSize | MapDimensions,
  seed: number,
  density: ArenaDensitySelection,
  biome: ArenaBiome,
  floor: number,
): TileData[][] {
  const { width, height } = resolveMapDimensions(sizeOrDims);
  const grid = generateProceduralMap({ width, height }, seed, density);
  const rng = mulberry32(seed ^ (floor * 9187) ^ 0x5f3759df);
  const tier = Math.min(8, Math.floor((floor - 1) / 2));
  const avgSide = Math.round((width + height) / 2);

  const floorTiles: GridCoord[] = [];
  for (let z = 1; z < height - 1; z++) {
    for (let x = 1; x < width - 1; x++) {
      const t = grid[z][x];
      if (t.obstacle === 'floor' && t.terrainEffect === 'normal') {
        floorTiles.push({ x, z });
      }
    }
  }

  // Shuffle walkable interior tiles deterministically
  for (let i = floorTiles.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [floorTiles[i], floorTiles[j]] = [floorTiles[j], floorTiles[i]];
  }

  let cursor = 0;
  const takeTile = (): GridCoord | null => {
    if (cursor >= floorTiles.length) return null;
    return floorTiles[cursor++];
  };

  // Biome-specific environmental accents (reduzidos para não sobrecarregar obstáculos)
  if (biome === 'snow') {
    const icePatches = Math.min(10, 2 + Math.floor(avgSide / 3) + Math.floor(tier / 2));
    for (let i = 0; i < icePatches; i++) {
      const c = takeTile();
      if (!c) break;
      grid[c.z][c.x].terrainEffect = 'ice';
    }
  } else if (biome === 'volcanic') {
    const pits = Math.max(0, Math.min(4, Math.floor(tier / 2) + (avgSide >= 14 ? 1 : 0)));
    for (let i = 0; i < pits; i++) {
      const c = takeTile();
      if (!c) break;
      grid[c.z][c.x].obstacle = 'pit';
    }
    const barrels = Math.max(0, Math.min(2, Math.floor(tier / 3)));
    for (let i = 0; i < barrels; i++) {
      const c = takeTile();
      if (!c) break;
      grid[c.z][c.x].obstacle = 'explosive_barrel';
      grid[c.z][c.x].obstacleHp = 18;
      grid[c.z][c.x].maxObstacleHp = 18;
    }
  } else if (biome === 'cavern') {
    const pits = Math.max(0, Math.min(2, Math.floor(tier / 3)));
    for (let i = 0; i < pits; i++) {
      const c = takeTile();
      if (!c) break;
      grid[c.z][c.x].obstacle = 'pit';
    }
  } else if (biome === 'forest') {
    const bushes = Math.max(0, Math.min(2, Math.floor(avgSide / 6)));
    for (let i = 0; i < bushes; i++) {
      const c = takeTile();
      if (!c) break;
      grid[c.z][c.x].obstacle = 'hay_bale';
      grid[c.z][c.x].obstacleHp = 24;
      grid[c.z][c.x].maxObstacleHp = 24;
      grid[c.z][c.x].rotation = rng() * Math.PI * 2;
    }
  }

  // Boss floors (every 5 floors) feature a central elevated platform for dramatic tactical positioning
  if (floor % 5 === 0) {
    const midX = Math.floor(width / 2);
    const midZ = Math.floor(height / 2);
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        const tx = midX + dx;
        const tz = midZ + dz;
        if (tx >= 1 && tx < width - 1 && tz >= 1 && tz < height - 1) {
          const tile = grid[tz][tx];
          if (tile.obstacle === 'floor') {
            tile.elevation = dx === 0 && dz === 0 ? 2 : 1;
          }
        }
      }
    }
  }

  ensureArenaConnectivity(grid);
  return grid;
}

export function getConnectedFloorTiles(grid: TileData[][], _size?: MapSize): GridCoord[] {
  const { width, height } = getGridDimensions(grid);
  const { blue } = getSpawnZones(width, height);
  const start =
    blue.find((c) => isPassableObstacle(grid[c.z][c.x].obstacle, grid[c.z][c.x].destroyed)) ??
    (() => {
      for (let z = 0; z < height; z++) {
        for (let x = 0; x < width; x++) {
          if (isPassableObstacle(grid[z][x].obstacle, grid[z][x].destroyed)) {
            return { x, z };
          }
        }
      }
      return { x: 0, z: 0 };
    })();

  const visited = computeReachableSet(grid, width, height, start);
  const coords: GridCoord[] = [];
  for (const key of visited) {
    const [x, z] = key.split(',').map(Number);
    if (isPassableObstacle(grid[z][x].obstacle, grid[z][x].destroyed)) {
      coords.push({ x, z });
    }
  }
  return coords;
}

const ORTH_DIRS: ReadonlyArray<[number, number]> = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

function obstacleCarvePriority(obstacle: ObstacleType): number {
  switch (obstacle) {
    case 'crate':
    case 'hay_bale':
    case 'barrel':
      return 1; // Prefer carving breakable/loose props first
    case 'explosive_barrel':
    case 'car':
      return 2;
    case 'pillar':
    case 'wall':
    case 'corner':
      return 3;
    case 'pit':
      return 4;
    case 'water_canal':
      return 5; // Converted into bridge
    default:
      return 99;
  }
}

function carveTileOpen(grid: TileData[][], x: number, z: number, width: number, height: number): void {
  const tile = grid[z][x];
  if (tile.obstacle === 'water_canal') {
    const northPass = z > 0 && isPassableObstacle(grid[z - 1][x].obstacle, grid[z - 1][x].destroyed);
    const southPass = z < height - 1 && isPassableObstacle(grid[z + 1][x].obstacle, grid[z + 1][x].destroyed);
    tile.obstacle = 'floor';
    tile.isBridge = true;
    tile.propVariant = undefined;
    tile.obstacleHp = undefined;
    tile.maxObstacleHp = undefined;
    tile.destroyed = undefined;
    tile.rotation = northPass && southPass ? Math.PI / 2 : 0;
    return;
  }
  tile.obstacle = 'floor';
  tile.propVariant = undefined;
  tile.carGroupId = undefined;
  tile.carPart = undefined;
  tile.obstacleHp = undefined;
  tile.maxObstacleHp = undefined;
  tile.destroyed = undefined;
  if (x < 0 || x >= width || z < 0 || z >= height) return;
}

function computeOrthogonalReachable(
  grid: TileData[][],
  width: number,
  height: number,
  starts: GridCoord[],
  blockedKeys?: Set<string>,
): Set<string> {
  const visited = new Set<string>();
  const queue: GridCoord[] = [];
  for (const s of starts) {
    if (s.x < 0 || s.x >= width || s.z < 0 || s.z >= height) continue;
    const key = `${s.x},${s.z}`;
    if (visited.has(key) || blockedKeys?.has(key)) continue;
    const t = grid[s.z][s.x];
    if (!isPassableObstacle(t.obstacle, t.destroyed)) continue;
    visited.add(key);
    queue.push(s);
  }
  let head = 0;
  while (head < queue.length) {
    const cur = queue[head++];
    for (const [dx, dz] of ORTH_DIRS) {
      const nx = cur.x + dx;
      const nz = cur.z + dz;
      if (nx < 0 || nx >= width || nz < 0 || nz >= height) continue;
      const key = `${nx},${nz}`;
      if (visited.has(key) || blockedKeys?.has(key)) continue;
      const t = grid[nz][nx];
      if (!isPassableObstacle(t.obstacle, t.destroyed)) continue;
      visited.add(key);
      queue.push({ x: nx, z: nz });
    }
  }
  return visited;
}

function findShortestOrthogonalPath(
  grid: TileData[][],
  width: number,
  height: number,
  starts: GridCoord[],
  goalKeys: Set<string>,
  blockedKeys?: Set<string>,
): GridCoord[] | null {
  const visited = new Set<string>();
  const parent = new Map<string, string>();
  const queue: GridCoord[] = [];
  for (const s of starts) {
    const key = `${s.x},${s.z}`;
    if (visited.has(key) || blockedKeys?.has(key)) continue;
    const t = grid[s.z]?.[s.x];
    if (!t || !isPassableObstacle(t.obstacle, t.destroyed)) continue;
    visited.add(key);
    queue.push(s);
  }
  let foundKey: string | null = null;
  let head = 0;
  while (head < queue.length) {
    const cur = queue[head++];
    const curKey = `${cur.x},${cur.z}`;
    if (goalKeys.has(curKey)) {
      foundKey = curKey;
      break;
    }
    for (const [dx, dz] of ORTH_DIRS) {
      const nx = cur.x + dx;
      const nz = cur.z + dz;
      if (nx < 0 || nx >= width || nz < 0 || nz >= height) continue;
      const key = `${nx},${nz}`;
      if (visited.has(key) || blockedKeys?.has(key)) continue;
      const t = grid[nz][nx];
      if (!isPassableObstacle(t.obstacle, t.destroyed)) continue;
      visited.add(key);
      parent.set(key, curKey);
      queue.push({ x: nx, z: nz });
    }
  }
  if (!foundKey) return null;
  const path: GridCoord[] = [];
  let cursor: string | undefined = foundKey;
  while (cursor) {
    const [x, z] = cursor.split(',').map(Number);
    path.push({ x, z });
    cursor = parent.get(cursor);
  }
  path.reverse();
  return path;
}

function findBestBridgingObstacle(
  grid: TileData[][],
  width: number,
  height: number,
  compA: Set<string>,
  compB: Set<string>,
  forbiddenKeys?: Set<string>,
): GridCoord | null {
  // 1. Direct single-tile separator bordering both compA and compB
  let bestDirect: { x: number; z: number; prio: number } | null = null;
  for (let z = 0; z < height; z++) {
    for (let x = 0; x < width; x++) {
      const key = `${x},${z}`;
      if (forbiddenKeys?.has(key)) continue;
      const tile = grid[z][x];
      if (isPassableObstacle(tile.obstacle, tile.destroyed)) continue;
      let touchesA = false;
      let touchesB = false;
      for (const [dx, dz] of ORTH_DIRS) {
        const nk = `${x + dx},${z + dz}`;
        if (compA.has(nk)) touchesA = true;
        if (compB.has(nk)) touchesB = true;
      }
      if (touchesA && touchesB) {
        const prio = obstacleCarvePriority(tile.obstacle);
        if (!bestDirect || prio < bestDirect.prio) {
          bestDirect = { x, z, prio };
        }
      }
    }
  }
  if (bestDirect) return { x: bestDirect.x, z: bestDirect.z };

  // 2. Otherwise carve the obstacle adjacent to compA closest to compB
  const bCoords: GridCoord[] = [];
  for (const k of compB) {
    const [bx, bz] = k.split(',').map(Number);
    bCoords.push({ x: bx, z: bz });
  }
  if (bCoords.length === 0) return null;

  let bestStep: { x: number; z: number; score: number } | null = null;
  for (let z = 0; z < height; z++) {
    for (let x = 0; x < width; x++) {
      const key = `${x},${z}`;
      if (forbiddenKeys?.has(key)) continue;
      const tile = grid[z][x];
      if (isPassableObstacle(tile.obstacle, tile.destroyed)) continue;
      let touchesA = false;
      for (const [dx, dz] of ORTH_DIRS) {
        if (compA.has(`${x + dx},${z + dz}`)) {
          touchesA = true;
          break;
        }
      }
      if (!touchesA) continue;
      let minDist = Infinity;
      for (const bc of bCoords) {
        const d = Math.abs(x - bc.x) + Math.abs(z - bc.z);
        if (d < minDist) minDist = d;
      }
      const score = minDist * 10 + obstacleCarvePriority(tile.obstacle);
      if (!bestStep || score < bestStep.score) {
        bestStep = { x, z, score };
      }
    }
  }
  return bestStep ? { x: bestStep.x, z: bestStep.z } : null;
}

/**
 * Garante conectividade ortogonal (4 direções) completa e PELO MENOS 2 SAÍDAS / ROTAS INDEPENDENTES:
 * 1) Todos os tiles de spawn (azul e vermelho) transitáveis com >= 2 vizinhos livres.
 * 2) Todos os tiles transitáveis do mapa conectados em um único componente ortogonal.
 * 3) Pelo menos 2 caminhos ortogonais disjuntos em vértices entre o lado azul e o lado vermelho.
 * 4) Sem gargalos de 1 única casela (pontos de articulação isolando bolsões/salas com 1 só saída).
 */
export function ensureArenaConnectivity(grid: TileData[][], _size?: MapSize): void {
  const { width, height } = getGridDimensions(grid);
  if (width <= 0 || height <= 0) return;
  const { blue, red } = getSpawnZones(width, height);

  // 0. Ensure every spawn tile is walkable and has >= 2 orthogonal walkable exits
  for (const sp of [...blue, ...red]) {
    if (sp.x < 0 || sp.x >= width || sp.z < 0 || sp.z >= height) continue;
    if (!isPassableObstacle(grid[sp.z][sp.x].obstacle, grid[sp.z][sp.x].destroyed)) {
      carveTileOpen(grid, sp.x, sp.z, width, height);
    }
  }
  for (const sp of [...blue, ...red]) {
    let openNeighbors = 0;
    const blockedNeighbors: Array<{ x: number; z: number; prio: number }> = [];
    for (const [dx, dz] of ORTH_DIRS) {
      const nx = sp.x + dx;
      const nz = sp.z + dz;
      if (nx < 0 || nx >= width || nz < 0 || nz >= height) continue;
      const t = grid[nz][nx];
      if (isPassableObstacle(t.obstacle, t.destroyed)) {
        openNeighbors++;
      } else {
        blockedNeighbors.push({ x: nx, z: nz, prio: obstacleCarvePriority(t.obstacle) });
      }
    }
    if (openNeighbors < 2 && blockedNeighbors.length > 0) {
      blockedNeighbors.sort((a, b) => a.prio - b.prio);
      const needed = 2 - openNeighbors;
      for (let i = 0; i < Math.min(needed, blockedNeighbors.length); i++) {
        carveTileOpen(grid, blockedNeighbors[i].x, blockedNeighbors[i].z, width, height);
      }
    }
  }

  const startAnchor = blue[Math.floor(blue.length / 2)] ?? { x: 0, z: 0 };

  // 1. Connect ALL walkable tiles into a single 4-connected component
  for (let guard = 0; guard < 48; guard++) {
    const mainComp = computeOrthogonalReachable(grid, width, height, [startAnchor]);
    let isolated: GridCoord | null = null;
    for (let z = 0; z < height && !isolated; z++) {
      for (let x = 0; x < width; x++) {
        const t = grid[z][x];
        if (isPassableObstacle(t.obstacle, t.destroyed) && !mainComp.has(`${x},${z}`)) {
          isolated = { x, z };
          break;
        }
      }
    }
    if (!isolated) break;

    const isoComp = computeOrthogonalReachable(grid, width, height, [isolated]);
    const target = findBestBridgingObstacle(grid, width, height, mainComp, isoComp);
    if (!target) break;
    carveTileOpen(grid, target.x, target.z, width, height);
  }

  // 2. Guarantee at least 2 vertex-disjoint orthogonal routes between Blue Spawn and Red Spawn
  const redKeys = new Set(red.map((c) => `${c.x},${c.z}`));
  const spawnBorderKeys = new Set([...blue, ...red].map((c) => `${c.x},${c.z}`));
  for (let guard = 0; guard < 40; guard++) {
    const path1 = findShortestOrthogonalPath(grid, width, height, blue, redKeys);
    if (!path1) break;

    // Block all interior vertices of path1 (excluding spawn tiles) and test for a 2nd independent route
    const blockedPath1 = new Set<string>();
    for (const p of path1) {
      const k = `${p.x},${p.z}`;
      if (!spawnBorderKeys.has(k)) {
        blockedPath1.add(k);
      }
    }
    if (blockedPath1.size === 0) break;

    const path2 = findShortestOrthogonalPath(grid, width, height, blue, redKeys, blockedPath1);
    if (path2) break; // >= 2 vertex-disjoint routes confirmed!

    // Carve an obstacle bridging the Blue-side and Red-side components while path1 is blocked
    const compBlue = computeOrthogonalReachable(grid, width, height, blue, blockedPath1);
    const compRed = computeOrthogonalReachable(grid, width, height, red, blockedPath1);
    const bridge = findBestBridgingObstacle(grid, width, height, compBlue, compRed, blockedPath1);
    if (!bridge) break;
    carveTileOpen(grid, bridge.x, bridge.z, width, height);
  }

  // 3. Eliminate 1-tile chokepoints (articulation points) that trap multi-tile rooms/pockets with only 1 exit
  for (let guard = 0; guard < 24; guard++) {
    const walkable: GridCoord[] = [];
    const indexMap = new Map<string, number>();
    for (let z = 0; z < height; z++) {
      for (let x = 0; x < width; x++) {
        if (isPassableObstacle(grid[z][x].obstacle, grid[z][x].destroyed)) {
          indexMap.set(`${x},${z}`, walkable.length);
          walkable.push({ x, z });
        }
      }
    }
    const n = walkable.length;
    if (n < 6) break;

    // Iterative Tarjan articulation point finder on 4-way walkable graph
    const disc = new Int32Array(n).fill(-1);
    const low = new Int32Array(n).fill(0);
    const parentIdx = new Int32Array(n).fill(-1);
    const isArticulation = new Uint8Array(n);
    let timer = 0;

    const adj: number[][] = Array.from({ length: n }, (_, i) => {
      const { x, z } = walkable[i];
      const list: number[] = [];
      for (const [dx, dz] of ORTH_DIRS) {
        const ni = indexMap.get(`${x + dx},${z + dz}`);
        if (ni !== undefined) list.push(ni);
      }
      return list;
    });

    const dfs = (root: number) => {
      const stack: Array<{ u: number; edgeIdx: number; childCount: number }> = [
        { u: root, edgeIdx: 0, childCount: 0 },
      ];
      disc[root] = low[root] = timer++;
      while (stack.length > 0) {
        const frame = stack[stack.length - 1];
        const u = frame.u;
        if (frame.edgeIdx < adj[u].length) {
          const v = adj[u][frame.edgeIdx++];
          if (disc[v] === -1) {
            parentIdx[v] = u;
            frame.childCount++;
            disc[v] = low[v] = timer++;
            stack.push({ u: v, edgeIdx: 0, childCount: 0 });
          } else if (v !== parentIdx[u]) {
            low[u] = Math.min(low[u], disc[v]);
          }
        } else {
          stack.pop();
          const p = parentIdx[u];
          if (p !== -1) {
            low[p] = Math.min(low[p], low[u]);
            if (parentIdx[p] !== -1 && low[u] >= disc[p]) {
              isArticulation[p] = 1;
            }
          } else if (frame.childCount > 1) {
            isArticulation[u] = 1;
          }
        }
      }
    };

    dfs(0);

    // Check articulation points; if removing one detaches a pocket of >= 2 tiles, carve a 2nd exit!
    let carvedThisPass = false;
    for (let i = 0; i < n; i++) {
      if (!isArticulation[i]) continue;
      const art = walkable[i];
      const artKey = `${art.x},${art.z}`;
      const blocked = new Set<string>([artKey]);

      // Find all resulting components adjacent to `art`
      const comps: Set<string>[] = [];
      const seen = new Set<string>([artKey]);
      for (const ni of adj[i]) {
        const nb = walkable[ni];
        const nbKey = `${nb.x},${nb.z}`;
        if (seen.has(nbKey)) continue;
        const comp = computeOrthogonalReachable(grid, width, height, [nb], blocked);
        for (const ck of comp) seen.add(ck);
        comps.push(comp);
      }
      if (comps.length < 2) continue;

      // Sort largest first; check if any secondary pocket has >= 2 tiles (a trapped corridor/room with 1 exit)
      comps.sort((a, b) => b.size - a.size);
      const secondary = comps.find((c, idx) => idx > 0 && c.size >= 2);
      if (!secondary) continue;

      const bridge = findBestBridgingObstacle(grid, width, height, comps[0], secondary, blocked);
      if (bridge) {
        carveTileOpen(grid, bridge.x, bridge.z, width, height);
        carvedThisPass = true;
        break;
      }
    }

    if (!carvedThisPass) break;
  }
}

function computeReachableSet(
  grid: TileData[][],
  width: number,
  height: number,
  start: GridCoord,
): Set<string> {
  return computeOrthogonalReachable(grid, width, height, [start]);
}
