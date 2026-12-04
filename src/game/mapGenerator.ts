import {
  ArenaDensitySelection,
  ArenaDensityType,
  ArenaMissionCard,
  GridCoord,
  MapSize,
  ObstacleType,
  TileData,
} from './types';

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
    obstacle === 'pit'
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

export function getSpawnZones(size: MapSize): { blue: GridCoord[]; red: GridCoord[] } {
  const blue: GridCoord[] = [];
  const red: GridCoord[] = [];
  const rowsToUse = size === 9 ? [1, 2, 3, 4, 5, 6, 7] : [2, 3, 4, 5, 6, 7, 8, 9, 10, 11];

  for (const z of rowsToUse) blue.push({ x: 0, z });
  for (const z of rowsToUse) blue.push({ x: 1, z });
  for (const z of rowsToUse) red.push({ x: size - 1, z });
  for (const z of rowsToUse) red.push({ x: size - 2, z });

  return { blue, red };
}

function isNearSpawnZone(x: number, z: number, size: MapSize): boolean {
  return x <= 1 || x >= size - 2;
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
}

function getDensityBudget(density: ArenaDensityType, size: MapSize): DensityBudget {
  const isSmall = size === 9;
  if (density === 'open') {
    return {
      cornerChance: isSmall ? 0.15 : 0.25,
      cornerArmChance: 0.2,
      wallClusters: isSmall ? 0 : 1,
      wallMaxLen: 1,
      carTargetCount: isSmall ? 0 : 1,
      barrelTargetCount: isSmall ? 1 : 2,
      maxExplosiveBarrels: 1,
      crateTargetCount: isSmall ? 1 : 1,
      hayTargetCount: isSmall ? 0 : 1,
      pitTargetCount: 0,
      elevPatches: isSmall ? 1 : 1,
      icePatches: isSmall ? 1 : 2,
    };
  }
  if (density === 'tactical') {
    return {
      cornerChance: 0.35,
      cornerArmChance: 0.35,
      wallClusters: isSmall ? 1 : 2,
      wallMaxLen: 2,
      carTargetCount: isSmall ? 1 : 2,
      barrelTargetCount: isSmall ? 2 : 4,
      maxExplosiveBarrels: 1,
      crateTargetCount: isSmall ? 1 : 2,
      hayTargetCount: isSmall ? 1 : 2,
      pitTargetCount: isSmall ? 0 : 1,
      elevPatches: isSmall ? 1 : 2,
      icePatches: isSmall ? 1 : 2,
    };
  }
  if (density === 'closed') {
    return {
      cornerChance: 0.9,
      cornerArmChance: 0.8,
      wallClusters: isSmall ? 5 : 9,
      wallMaxLen: isSmall ? 3 : 4,
      carTargetCount: isSmall ? 3 : 5,
      barrelTargetCount: isSmall ? 5 : 10,
      maxExplosiveBarrels: isSmall ? 2 : 3,
      crateTargetCount: isSmall ? 3 : 6,
      hayTargetCount: isSmall ? 3 : 5,
      pitTargetCount: isSmall ? 2 : 4,
      elevPatches: isSmall ? 2 : 4,
      icePatches: isSmall ? 2 : 4,
    };
  }
  // 'mixed' (balanced medium occupation)
  return {
    cornerChance: 0.72,
    cornerArmChance: 0.6,
    wallClusters: isSmall ? 3 : 6,
    wallMaxLen: isSmall ? 2 : 3,
    carTargetCount: isSmall ? 2 : 4,
    barrelTargetCount: isSmall ? 4 : 8,
    maxExplosiveBarrels: isSmall ? 1 : 2,
    crateTargetCount: isSmall ? 2 : 4,
    hayTargetCount: isSmall ? 2 : 4,
    pitTargetCount: isSmall ? 1 : 3,
    elevPatches: isSmall ? 2 : 4,
    icePatches: isSmall ? 2 : 4,
  };
}

export function generateProceduralMap(
  size: MapSize,
  seed: number,
  densitySelection: ArenaDensitySelection = 'mixed',
): TileData[][] {
  const resolvedDensity = resolveArenaDensity(seed, densitySelection);
  const budget = getDensityBudget(resolvedDensity, size);
  const rng = mulberry32(seed);
  const grid: TileData[][] = [];

  for (let z = 0; z < size; z++) {
    const row: TileData[] = [];
    for (let x = 0; x < size; x++) {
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

  const inBounds = (x: number, z: number) => x >= 0 && x < size && z >= 0 && z < size;
  const isFree = (x: number, z: number) =>
    inBounds(x, z) && grid[z][x].obstacle === 'floor' && !isNearSpawnZone(x, z, size);

  // 1. Place Corner Ruins ("cantos")
  const cornerCandidates: Array<{
    cx: number;
    cz: number;
    dx: number;
    dz: number;
    rot: number;
  }> =
    size === 9
      ? [
          { cx: 2, cz: 0, dx: 1, dz: 1, rot: 0 },
          { cx: 6, cz: 0, dx: -1, dz: 1, rot: Math.PI / 2 },
          { cx: 2, cz: 8, dx: 1, dz: -1, rot: -Math.PI / 2 },
          { cx: 6, cz: 8, dx: -1, dz: -1, rot: Math.PI },
        ]
      : [
          { cx: 3, cz: 1, dx: 1, dz: 1, rot: 0 },
          { cx: 10, cz: 1, dx: -1, dz: 1, rot: Math.PI / 2 },
          { cx: 3, cz: 12, dx: 1, dz: -1, rot: -Math.PI / 2 },
          { cx: 10, cz: 12, dx: -1, dz: -1, rot: Math.PI },
          { cx: 5, cz: 4, dx: 1, dz: 1, rot: 0 },
          { cx: 8, cz: 9, dx: -1, dz: -1, rot: Math.PI },
        ];

  for (const c of cornerCandidates) {
    if (rng() < budget.cornerChance && isFree(c.cx, c.cz)) {
      grid[c.cz][c.cx].obstacle = 'corner';
      grid[c.cz][c.cx].rotation = c.rot;

      if (rng() < budget.cornerArmChance && isFree(c.cx + c.dx, c.cz)) {
        grid[c.cz][c.cx + c.dx].obstacle = 'wall';
        grid[c.cz][c.cx + c.dx].rotation = 0;
      }
      if (rng() < budget.cornerArmChance * 0.85 && isFree(c.cx, c.cz + c.dz)) {
        grid[c.cz + c.dz][c.cx].obstacle = 'wall';
        grid[c.cz + c.dz][c.cx].rotation = Math.PI / 2;
      }
    }
  }

  // 2. Interior Walls
  for (let i = 0; i < budget.wallClusters; i++) {
    const startX = 2 + Math.floor(rng() * (size - 4));
    const startZ = 1 + Math.floor(rng() * (size - 2));
    const horizontal = rng() < 0.5;
    const len = 1 + Math.floor(rng() * budget.wallMaxLen);

    for (let step = 0; step < len; step++) {
      const wx = startX + (horizontal ? step : 0);
      const wz = startZ + (horizontal ? 0 : step);
      if (isFree(wx, wz)) {
        grid[wz][wx].obstacle = 'wall';
        grid[wz][wx].rotation = horizontal ? 0 : Math.PI / 2;
      }
    }
  }

  // 3. Wooden Wagons ("carroças")
  let carsPlaced = 0;
  let attempts = 0;
  while (carsPlaced < budget.carTargetCount && attempts < 45) {
    attempts++;
    const x = 2 + Math.floor(rng() * (size - 4));
    const z = 1 + Math.floor(rng() * (size - 2));
    const horizontal = rng() < 0.5;
    const nx = x + (horizontal ? 1 : 0);
    const nz = z + (horizontal ? 0 : 1);

    if (isFree(x, z) && isFree(nx, nz)) {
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
    } else if (isFree(x, z) && attempts > 25) {
      grid[z][x].obstacle = 'car';
      grid[z][x].rotation = rng() * Math.PI * 2;
      grid[z][x].carGroupId = `car_${carsPlaced}_${seed}`;
      grid[z][x].carPart = 'single';
      carsPlaced++;
    }
  }

  // 4. Barrels (wooden + rare explosive)
  let explosiveBarrelsPlaced = 0;
  let barrelsPlaced = 0;
  attempts = 0;
  while (barrelsPlaced < budget.barrelTargetCount && attempts < 80) {
    attempts++;
    const x = 2 + Math.floor(rng() * (size - 4));
    const z = Math.floor(rng() * size);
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
    }
  }

  // 5. Wooden Crates
  let cratesPlaced = 0;
  attempts = 0;
  while (cratesPlaced < budget.crateTargetCount && attempts < 60) {
    attempts++;
    const x = 2 + Math.floor(rng() * (size - 4));
    const z = Math.floor(rng() * size);
    if (isFree(x, z)) {
      grid[z][x].obstacle = 'crate';
      grid[z][x].rotation = Math.floor(rng() * 4) * (Math.PI / 2) + (rng() - 0.5) * 0.25;
      cratesPlaced++;
    }
  }

  // 6. Hay Bales
  let hayPlaced = 0;
  attempts = 0;
  while (hayPlaced < budget.hayTargetCount && attempts < 60) {
    attempts++;
    const x = 2 + Math.floor(rng() * (size - 4));
    const z = Math.floor(rng() * size);
    if (isFree(x, z)) {
      grid[z][x].obstacle = 'hay_bale';
      grid[z][x].rotation = rng() * Math.PI * 2;
      hayPlaced++;
    }
  }

  // 7. Pits
  let pitsPlaced = 0;
  attempts = 0;
  while (pitsPlaced < budget.pitTargetCount && attempts < 60) {
    attempts++;
    const x = 2 + Math.floor(rng() * (size - 4));
    const z = 1 + Math.floor(rng() * (size - 2));
    if (isFree(x, z)) {
      grid[z][x].obstacle = 'pit';
      grid[z][x].rotation = Math.floor(rng() * 4) * (Math.PI / 2);
      pitsPlaced++;
    }
  }

  // 8. Elevated Tactical Platforms
  for (let i = 0; i < budget.elevPatches; i++) {
    const cx = 2 + Math.floor(rng() * (size - 4));
    const cz = 1 + Math.floor(rng() * (size - 2));
    for (let dz = 0; dz <= 1; dz++) {
      for (let dx = 0; dx <= 1; dx++) {
        const tx = cx + dx;
        const tz = cz + dz;
        if (inBounds(tx, tz) && !isNearSpawnZone(tx, tz, size) && grid[tz][tx].obstacle === 'floor') {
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
    const x = 2 + Math.floor(rng() * (size - 4));
    const z = 1 + Math.floor(rng() * (size - 2));
    if (inBounds(x, z) && grid[z][x].obstacle === 'floor' && grid[z][x].elevation === 0) {
      grid[z][x].terrainEffect = 'ice';
      icePlaced++;
    }
  }

  // 10. Connectivity Guarantee
  ensureArenaConnectivity(grid, size);

  return grid;
}

export function generateAct1ArenaGrid(
  card: ArenaMissionCard,
  threatLevel: number,
  seed: number,
): TileData[][] {
  const size = card.mapSize;
  const rng = mulberry32(seed ^ 0x517cc1b7);
  const grid: TileData[][] = [];

  for (let z = 0; z < size; z++) {
    const row: TileData[] = [];
    for (let x = 0; x < size; x++) {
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

  const inBounds = (x: number, z: number) => x >= 0 && x < size && z >= 0 && z < size;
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
      const span = size === 9 ? 6 : 10;
      const zMin = size === 9 ? 2 : 3;
      const zMax = size === 9 ? 6 : 10;
      for (let x = 3; x <= span; x++) {
        for (let z = zMin; z <= zMax; z++) {
          if ((x + z) % 2 === 0 || x === Math.floor(size / 2)) setIce(x, z);
        }
      }
      if (size === 14) {
        for (let x = 6; x <= 8; x++) {
          for (let z = 5; z <= 8; z++) {
            grid[z][x].terrainEffect = 'normal';
            setElev(x, z, 1);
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
      if (size === 9) {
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
      if (size === 9) {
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
      grid[7][8].terrainEffect = 'profane_throne';
      setObs(6, 1, 'pit', 0);
      setObs(6, 12, 'pit', 0);
      setObs(5, 2, 'explosive_barrel', 0);
      setObs(5, 11, 'explosive_barrel', 0);
      setObs(3, 6, 'crate', 0);
      setObs(3, 7, 'crate', 0.2);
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
      if (size === 9) {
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
      if (size === 9) {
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

  // Threat >= 5: Add extra procedural hazards (pits & explosive barrels) safely
  if (threatLevel >= 5) {
    const hazardCount = threatLevel >= 6 ? 3 : 2;
    let added = 0;
    let guard = 0;
    while (added < hazardCount && guard < 40) {
      guard++;
      const hx = 3 + Math.floor(rng() * (size - 6));
      const hz = 1 + Math.floor(rng() * (size - 2));
      if (reservedCoords.has(`${hx},${hz}`)) continue;
      const t = grid[hz][hx];
      if (t.obstacle === 'floor' && t.terrainEffect === 'normal' && t.elevation === 0) {
        const kind: ObstacleType = rng() < 0.55 ? 'pit' : 'explosive_barrel';
        setObs(hx, hz, kind, 0);
        added++;
      }
    }
  }

  ensureArenaConnectivity(grid, size);
  return grid;
}

export function getConnectedFloorTiles(grid: TileData[][], size: MapSize): GridCoord[] {
  const { blue } = getSpawnZones(size);
  const start =
    blue.find((c) => isPassableObstacle(grid[c.z][c.x].obstacle, grid[c.z][c.x].destroyed)) ??
    (() => {
      for (let z = 0; z < size; z++) {
        for (let x = 0; x < size; x++) {
          if (isPassableObstacle(grid[z][x].obstacle, grid[z][x].destroyed)) {
            return { x, z };
          }
        }
      }
      return { x: 0, z: 0 };
    })();

  const visited = computeReachableSet(grid, size, start);
  const coords: GridCoord[] = [];
  for (const key of visited) {
    const [x, z] = key.split(',').map(Number);
    if (isPassableObstacle(grid[z][x].obstacle, grid[z][x].destroyed)) {
      coords.push({ x, z });
    }
  }
  return coords;
}

function ensureArenaConnectivity(grid: TileData[][], size: MapSize): void {
  const { blue, red } = getSpawnZones(size);
  const start = blue[Math.floor(blue.length / 2)];
  const targets = [...blue, ...red];

  for (let guard = 0; guard < 30; guard++) {
    const visited = computeReachableSet(grid, size, start);
    const unreachable = targets.find((t) => !visited.has(`${t.x},${t.z}`));
    if (!unreachable) return;

    let carved = false;
    const midZ = Math.floor(size / 2);
    for (let x = 2; x < size - 2 && !carved; x++) {
      for (const z of [unreachable.z, midZ, Math.max(0, midZ - 1), Math.min(size - 1, midZ + 1)]) {
        if (grid[z][x].obstacle !== 'floor') {
          grid[z][x].obstacle = 'floor';
          grid[z][x].carGroupId = undefined;
          grid[z][x].carPart = undefined;
          carved = true;
          break;
        }
      }
    }
    if (!carved) break;
  }
}

function computeReachableSet(
  grid: TileData[][],
  size: MapSize,
  start: GridCoord,
): Set<string> {
  const visited = new Set<string>();
  const queue: GridCoord[] = [start];
  visited.add(`${start.x},${start.z}`);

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
    const cur = queue.shift()!;
    for (const [dx, dz] of dirs) {
      const nx = cur.x + dx;
      const nz = cur.z + dz;
      if (nx < 0 || nx >= size || nz < 0 || nz >= size) continue;
      const key = `${nx},${nz}`;
      if (visited.has(key)) continue;
      const tile = grid[nz][nx];
      if (!isPassableObstacle(tile.obstacle, tile.destroyed)) continue;
      if (dx !== 0 && dz !== 0) {
        const adj1 = grid[cur.z][nx];
        const adj2 = grid[nz][cur.x];
        if (
          !isPassableObstacle(adj1.obstacle, adj1.destroyed) ||
          !isPassableObstacle(adj2.obstacle, adj2.destroyed)
        ) {
          continue;
        }
      }
      visited.add(key);
      queue.push({ x: nx, z: nz });
    }
  }
  return visited;
}
