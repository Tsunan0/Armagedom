import {
  ArenaBiome,
  GridCoord,
  MapDimensions,
  ObstacleType,
  ThematicArenaBiome,
  TileData,
  TilePropVariant,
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

export interface QuickBattleBiomeOption {
  id: ArenaBiome;
  name: string;
  group: 'Clássico' | 'Ato 0 — Prontera' | 'Ato 1 — Payon';
  shortDesc: string;
  densityLabel: string;
  accentHex: string;
}

export const QUICK_BATTLE_BIOME_OPTIONS: QuickBattleBiomeOption[] = [
  {
    id: 'default',
    name: 'Arena Clássica',
    group: 'Clássico',
    shortDesc: 'Padrão clássico com densidade selecionável',
    densityLabel: 'Variável',
    accentHex: '#d97706',
  },
  {
    id: 'prontera_meadow',
    name: 'Prado de Prontera',
    group: 'Ato 0 — Prontera',
    shortDesc: 'Campo ensolarado, trilhas, cercas e moitas',
    densityLabel: '10–15%',
    accentHex: '#65a30d',
  },
  {
    id: 'prontera_woods',
    name: 'Mata Fechada',
    group: 'Ato 0 — Prontera',
    shortDesc: 'Árvores 1×1/2×2, troncos caídos e encostas',
    densityLabel: '20–25%',
    accentHex: '#15803d',
  },
  {
    id: 'prontera_sewers',
    name: 'Esgotos de Prontera',
    group: 'Ato 0 — Prontera',
    shortDesc: 'Galerias ramificadas, saletas, canais d’água e pontes',
    densityLabel: 'Salas & Canais',
    accentHex: '#0d9488',
  },
  {
    id: 'climax_sanctuary',
    name: 'Clímax: Santuário',
    group: 'Ato 0 — Prontera',
    shortDesc: 'Santuário do Angeling com 4 pilares e altar',
    densityLabel: '10–15%',
    accentHex: '#eab308',
  },
  {
    id: 'climax_profane',
    name: 'Clímax: Profanado',
    group: 'Ato 0 — Prontera',
    shortDesc: 'Pátio do Deviling sob névoa roxa',
    densityLabel: '10–15%',
    accentHex: '#9333ea',
  },
  {
    id: 'payon_fields',
    name: 'Campos de Payon',
    group: 'Ato 1 — Payon',
    shortDesc: 'Bambuzais, pinheiros, lanternas Toro e muretas',
    densityLabel: '20–30%',
    accentHex: '#b45309',
  },
  {
    id: 'payon_clearing',
    name: 'Clareira Ancestral',
    group: 'Ato 1 — Payon',
    shortDesc: 'Clareira aberta de Eddga com centro livre',
    densityLabel: '~15%',
    accentHex: '#ca8a04',
  },
  {
    id: 'payon_cave',
    name: 'Caverna de Payon',
    group: 'Ato 1 — Payon',
    shortDesc: 'Gruta fria com estalagmites e rochas',
    densityLabel: '20–25%',
    accentHex: '#475569',
  },
  {
    id: 'payon_temple',
    name: 'Templo de Payon',
    group: 'Ato 1 — Payon',
    shortDesc: 'Nave, capelas laterais, claustros entalhados e altar',
    densityLabel: 'Salas & Alas',
    accentHex: '#dc2626',
  },
];

export const THEMATIC_BIOME_SET = new Set<ArenaBiome>([
  'prontera_meadow',
  'prontera_woods',
  'prontera_sewers',
  'climax_sanctuary',
  'climax_profane',
  'payon_fields',
  'payon_clearing',
  'payon_cave',
  'payon_temple',
]);

export function isThematicBiome(biome?: ArenaBiome | null): biome is ThematicArenaBiome {
  return Boolean(biome && THEMATIC_BIOME_SET.has(biome));
}

export function getThematicBiomeDisplayName(biome: ArenaBiome): string {
  const found = QUICK_BATTLE_BIOME_OPTIONS.find((o) => o.id === biome);
  if (found) return found.name;
  if (biome === 'forest') return 'Floresta';
  if (biome === 'snow') return 'Picos Nevados';
  if (biome === 'cavern') return 'Caverna';
  if (biome === 'volcanic') return 'Vulcânico';
  return 'Arena Clássica';
}

export type ContractArenaTheme = 'extraction' | 'sabotage' | 'defense' | 'rescue' | 'arena';

export interface ThematicArenaOptions {
  denseVariant?: boolean;
  isBoss?: boolean;
  contractTheme?: ContractArenaTheme;
  reservedCoords?: Set<string>;
}

/**
 * Shapes grid dimensions to match each environment's spatial silhouette while keeping
 * playable area comparable to the requested base dimensions.
 */
export function shapeThematicDimensions(
  biome: ThematicArenaBiome,
  baseDims: MapDimensions,
  options?: ThematicArenaOptions,
): MapDimensions {
  const minShort = Math.max(6, Math.min(baseDims.width, baseDims.height));
  const minLong = Math.max(minShort * 2, Math.max(baseDims.width, baseDims.height));
  const area = Math.max(minShort * minLong, baseDims.width * baseDims.height);
  const maxSide = Math.max(48, minLong + 8);
  const clampDim = (v: number, minV: number, maxV: number) =>
    Math.max(minV, Math.min(maxV, Math.round(v)));
  const finalizeDims = (w: number, h: number): MapDimensions => {
    let fw = clampDim(w, minShort, maxSide);
    let fh = clampDim(h, minShort, maxSide);
    if (Math.max(fw, fh) < minLong) {
      if (fw >= fh) fw = minLong;
      else fh = minLong;
    }
    return { width: fw, height: fh };
  };

  // Arena Contract (Prova de Campeão) and open boss/meadow rooms: amplas respeitando minLong x minShort
  if (
    options?.contractTheme === 'arena' ||
    biome === 'prontera_meadow' ||
    biome === 'climax_sanctuary' ||
    biome === 'climax_profane' ||
    biome === 'payon_clearing'
  ) {
    const w = clampDim(Math.max(minLong, Math.sqrt(area * 1.35)), minLong, maxSide);
    const h = clampDim(Math.max(minShort, area / w), minShort, maxSide);
    return finalizeDims(w, h);
  }

  // Sewers: elongated horizontal corridor respecting minShort x minLong
  if (biome === 'prontera_sewers') {
    const h = clampDim(minShort, minShort, maxSide);
    const w = clampDim(Math.max(minLong, h + 4, area / h), minLong, maxSide);
    return finalizeDims(w, h);
  }

  // Rescue contract benefits from an elongated extraction lane
  if (options?.contractTheme === 'rescue') {
    const h = clampDim(minShort, minShort, maxSide);
    const w = clampDim(Math.max(minLong, h + 3, area / h), minLong, maxSide);
    return finalizeDims(w, h);
  }

  // Dense forests, Payon fields, caves, and temple chambers: medium / asymmetric rectangle
  const ratio = biome === 'payon_temple' ? 1.6 : 1.5;
  const h = clampDim(Math.max(minShort, Math.sqrt(area / ratio)), minShort, maxSide);
  const w = clampDim(Math.max(minLong, area / h), minLong, maxSide);
  return finalizeDims(w, h);
}

function makeEmptyGrid(width: number, height: number): TileData[][] {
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
  return grid;
}

export function generateThematicArenaGrid(
  biome: ThematicArenaBiome,
  baseDims: MapDimensions,
  seed: number,
  options?: ThematicArenaOptions,
): TileData[][] {
  const dims = shapeThematicDimensions(biome, baseDims, options);
  const { width, height } = dims;
  const rng = mulberry32(seed ^ 0x45d9f3b);
  const grid = makeEmptyGrid(width, height);
  const reserved = options?.reservedCoords ?? new Set<string>();
  const totalTiles = width * height;

  const inBounds = (x: number, z: number) => x >= 0 && x < width && z >= 0 && z < height;
  const isSpawnMargin = (x: number) => x <= 1 || x >= width - 2;
  const isFree = (x: number, z: number, allowMargins = false): boolean => {
    if (!inBounds(x, z)) return false;
    if (!allowMargins && isSpawnMargin(x)) return false;
    if (reserved.has(`${x},${z}`)) return false;
    const t = grid[z][x];
    return t.obstacle === 'floor' && !t.isBridge && t.elevation === 0;
  };

  let obstacleCount = 0;

  const placeFullCover = (
    x: number,
    z: number,
    variant: TilePropVariant,
    rot = 0,
    allowMargins = false,
  ): boolean => {
    if (!isFree(x, z, allowMargins)) return false;
    const tile = grid[z][x];
    tile.obstacle = 'pillar';
    tile.propVariant = variant;
    tile.rotation = rot;
    obstacleCount++;
    return true;
  };

  const placeHalfCover = (
    x: number,
    z: number,
    obstacle: 'crate' | 'barrel' | 'hay_bale' | 'car',
    variant: TilePropVariant,
    hp: number,
    rot = 0,
    allowMargins = false,
  ): boolean => {
    if (!isFree(x, z, allowMargins)) return false;
    const tile = grid[z][x];
    tile.obstacle = obstacle;
    tile.propVariant = variant;
    tile.rotation = rot;
    tile.obstacleHp = hp;
    tile.maxObstacleHp = hp;
    tile.destroyed = false;
    obstacleCount++;
    return true;
  };

  const placeElevPatch = (
    sx: number,
    sz: number,
    pw: number,
    ph: number,
    elev: 1 | 2 = 1,
  ): void => {
    for (let dz = 0; dz < ph; dz++) {
      for (let dx = 0; dx < pw; dx++) {
        const tx = sx + dx;
        const tz = sz + dz;
        if (!inBounds(tx, tz) || isSpawnMargin(tx) || reserved.has(`${tx},${tz}`)) continue;
        const t = grid[tz][tx];
        if (t.obstacle === 'floor' && !t.isBridge) {
          t.elevation = elev;
        }
      }
    }
  };

  const placeLineHalfCover = (
    sx: number,
    sz: number,
    len: number,
    horizontal: boolean,
    obstacle: 'crate' | 'barrel' | 'hay_bale',
    variant: TilePropVariant,
    hp: number,
  ): number => {
    let placed = 0;
    const rot = horizontal ? 0 : Math.PI / 2;
    for (let i = 0; i < len; i++) {
      const tx = sx + (horizontal ? i : 0);
      const tz = sz + (horizontal ? 0 : i);
      if (placeHalfCover(tx, tz, obstacle, variant, hp, rot)) {
        placed++;
      }
    }
    return placed;
  };

  const placeStructuralWall = (
    x: number,
    z: number,
    variant: 'sewer_wall' | 'temple_wall',
    allowMargins = false,
  ): boolean => {
    if (!isFree(x, z, allowMargins)) return false;
    const tile = grid[z][x];
    tile.obstacle = 'wall';
    tile.propVariant = variant;
    tile.rotation = 0;
    return true;
  };

  const placeWallLine = (
    x0: number,
    z0: number,
    x1: number,
    z1: number,
    variant: 'sewer_wall' | 'temple_wall',
    openings?: Set<string>,
  ): void => {
    const dx = Math.sign(x1 - x0);
    const dz = Math.sign(z1 - z0);
    const steps = Math.max(Math.abs(x1 - x0), Math.abs(z1 - z0));
    for (let i = 0; i <= steps; i++) {
      const tx = x0 + dx * i;
      const tz = z0 + dz * i;
      if (openings?.has(`${tx},${tz}`)) continue;
      placeStructuralWall(tx, tz, variant, false);
    }
  };

  const markFlankRegion = (
    xMin: number,
    xMax: number,
    zMin: number,
    zMax: number,
  ): void => {
    const safeMinX = Math.max(3, Math.floor(width * 0.34), xMin);
    const safeMaxX = Math.min(width - 2, xMax);
    const safeMinZ = Math.max(0, zMin);
    const safeMaxZ = Math.min(height - 1, zMax);
    for (let z = safeMinZ; z <= safeMaxZ; z++) {
      for (let x = safeMinX; x <= safeMaxX; x++) {
        const t = grid[z]?.[x];
        if (t && t.obstacle === 'floor' && !t.isBridge && !reserved.has(`${x},${z}`)) {
          t.isFlankSpawn = true;
        }
      }
    }
  };

  const isAdjacentToArchitectureOrEdge = (x: number, z: number): boolean => {
    if (z === 0 || z === height - 1) return true;
    const dirs = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ];
    for (const [dx, dz] of dirs) {
      const nx = x + dx;
      const nz = z + dz;
      if (!inBounds(nx, nz)) return true;
      const obs = grid[nz][nx].obstacle;
      if (obs === 'wall' || obs === 'pillar' || obs === 'water_canal') return true;
    }
    return false;
  };

  const ensureAllWalkableRoomsConnected = (): void => {
    // Find a walkable anchor on the player spawn edge
    let start: GridCoord | null = null;
    for (let x = 0; x <= 2 && !start; x++) {
      for (let z = 0; z < height; z++) {
        if (grid[z][x].obstacle === 'floor') {
          start = { x, z };
          break;
        }
      }
    }
    if (!start) return;

    const orthDirs = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ];

    for (let pass = 0; pass < 24; pass++) {
      const visited = new Set<string>();
      const queue: GridCoord[] = [start];
      visited.add(`${start.x},${start.z}`);
      while (queue.length > 0) {
        const cur = queue.shift()!;
        for (const [dx, dz] of orthDirs) {
          const nx = cur.x + dx;
          const nz = cur.z + dz;
          if (!inBounds(nx, nz)) continue;
          const key = `${nx},${nz}`;
          if (visited.has(key)) continue;
          if (grid[nz][nx].obstacle !== 'floor') continue;
          visited.add(key);
          queue.push({ x: nx, z: nz });
        }
      }

      // Check if any walkable floor tile is disconnected from the main reachable component
      let isolated: GridCoord | null = null;
      for (let z = 0; z < height && !isolated; z++) {
        for (let x = 0; x < width; x++) {
          if (grid[z][x].obstacle === 'floor' && !visited.has(`${x},${z}`)) {
            isolated = { x, z };
            break;
          }
        }
      }
      if (!isolated) break;

      // Carve a breach in a wall tile bordering both the reachable set and the isolated component
      const isoVisited = new Set<string>();
      const isoQ: GridCoord[] = [isolated];
      isoVisited.add(`${isolated.x},${isolated.z}`);
      while (isoQ.length > 0) {
        const cur = isoQ.shift()!;
        for (const [dx, dz] of orthDirs) {
          const nx = cur.x + dx;
          const nz = cur.z + dz;
          if (!inBounds(nx, nz)) continue;
          const key = `${nx},${nz}`;
          if (isoVisited.has(key) || grid[nz][nx].obstacle !== 'floor') continue;
          isoVisited.add(key);
          isoQ.push({ x: nx, z: nz });
        }
      }

      let carved = false;
      for (let z = 0; z < height && !carved; z++) {
        for (let x = 1; x < width - 1 && !carved; x++) {
          const t = grid[z][x];
          if (t.obstacle !== 'wall' && t.obstacle !== 'pillar') continue;
          let touchesMain = false;
          let touchesIso = false;
          for (const [dx, dz] of orthDirs) {
            const k = `${x + dx},${z + dz}`;
            if (visited.has(k)) touchesMain = true;
            if (isoVisited.has(k)) touchesIso = true;
          }
          if (touchesMain && touchesIso) {
            t.obstacle = 'floor';
            t.propVariant = undefined;
            t.obstacleHp = undefined;
            t.maxObstacleHp = undefined;
            carved = true;
          }
        }
      }

      // Fallback: if separated by a water canal without bridge, convert one canal tile into a bridge
      if (!carved) {
        for (let z = 0; z < height && !carved; z++) {
          for (let x = 1; x < width - 1 && !carved; x++) {
            const t = grid[z][x];
            if (t.obstacle !== 'water_canal') continue;
            let touchesMain = false;
            let touchesIso = false;
            for (const [dx, dz] of orthDirs) {
              const k = `${x + dx},${z + dz}`;
              if (visited.has(k)) touchesMain = true;
              if (isoVisited.has(k)) touchesIso = true;
            }
            if (touchesMain && touchesIso) {
              const horizontalBridge =
                inBounds(x, z - 1) &&
                inBounds(x, z + 1) &&
                (visited.has(`${x},${z - 1}`) || isoVisited.has(`${x},${z - 1}`)) &&
                (visited.has(`${x},${z + 1}`) || isoVisited.has(`${x},${z + 1}`));
              t.obstacle = 'floor';
              t.isBridge = true;
              t.propVariant = undefined;
              t.rotation = horizontalBridge ? Math.PI / 2 : 0;
              carved = true;
            }
          }
        }
      }

      if (!carved) break;
    }
  };

  const midX = Math.floor(width / 2);
  const midZ = Math.floor(height / 2);

  // Special Contract Override: Arena (Prova de Campeão) -> Clean square, 5-10% density, 2 or 4 outer pillars only
  if (options?.contractTheme === 'arena') {
    const offX = Math.max(2, Math.floor(width * 0.25));
    const offZ = Math.max(2, Math.floor(height * 0.25));
    const pillarVariant: TilePropVariant =
      biome === 'payon_temple'
        ? 'temple_pillar'
        : biome === 'payon_cave'
          ? 'stalagmite'
          : biome === 'climax_sanctuary' || biome === 'climax_profane'
            ? 'broken_marble_pillar'
            : biome === 'payon_fields' || biome === 'payon_clearing'
              ? 'stone_lantern'
              : 'sewer_pillar';

    const ringCoords: GridCoord[] = [
      { x: offX, z: offZ },
      { x: width - 1 - offX, z: height - 1 - offZ },
      { x: width - 1 - offX, z: offZ },
      { x: offX, z: height - 1 - offZ },
    ];
    const count = totalTiles >= 110 ? 4 : 2;
    for (let i = 0; i < count; i++) {
      const c = ringCoords[i];
      if (pillarVariant === 'stone_lantern') {
        placeHalfCover(c.x, c.z, 'barrel', 'stone_lantern', 22, 0);
      } else {
        placeFullCover(c.x, c.z, pillarVariant, 0);
      }
    }
    return grid;
  }

  // ───────────────────────────────────────────────────────────────────────────
  // 1. PRADO INICIAL E PLANÍCIES DE PRONTERA (10%–15% density, open square)
  // ───────────────────────────────────────────────────────────────────────────
  if (biome === 'prontera_meadow') {
    // Winding dirt trail across the field
    let trailZ = midZ;
    for (let x = 0; x < width; x++) {
      if (inBounds(x, trailZ)) grid[trailZ][x].isTrail = true;
      if (inBounds(x, trailZ + 1) && rng() < 0.35) grid[trailZ + 1][x].isTrail = true;
      if (x > 1 && x < width - 2 && rng() < 0.32) {
        trailZ = Math.max(2, Math.min(height - 3, trailZ + (rng() < 0.5 ? -1 : 1)));
      }
    }

    // Small grassy level-1 elevations (2x2 or 3x2) along the sides
    const elevW = rng() < 0.5 ? 3 : 2;
    placeElevPatch(Math.max(2, midX - 1), 1, elevW, 2, 1);
    if (height >= 10) {
      placeElevPatch(Math.max(2, midX - 1), height - 3, 2, 2, 1);
    }

    const targetObs = Math.max(4, Math.round(totalTiles * (0.085 + rng() * 0.03)) - 2);

    // 2 rustic wooden fence segments (caixas/cercas quebráveis contam no orçamento unificado de obstáculos)
    const fenceSegments = Math.min(2, Math.max(1, Math.floor(targetObs / 5)));
    for (let s = 0; s < fenceSegments && obstacleCount < targetObs; s++) {
      const fx = 2 + Math.floor(rng() * Math.max(1, width - 5));
      const fz = 1 + Math.floor(rng() * Math.max(1, height - 3));
      const horiz = rng() < 0.65;
      const len = rng() < 0.5 ? 2 : 3;
      placeLineHalfCover(fx, fz, len, horiz, 'crate', 'fence', 20);
    }

    // Dense bushes/shrubs in small clusters & isolated low rocks / tree stumps
    let tries = 0;
    while (obstacleCount < targetObs && tries < targetObs * 12) {
      tries++;
      const x = 2 + Math.floor(rng() * Math.max(1, width - 4));
      const z = Math.floor(rng() * height);
      if (!isFree(x, z) || grid[z][x].isTrail) continue;
      const roll = rng();
      if (roll < 0.52) {
        placeHalfCover(x, z, 'hay_bale', 'bush', 16, rng() * Math.PI * 2);
        // Occasionally cluster a neighbor bush
        if (obstacleCount < targetObs && rng() < 0.45) {
          const nx = x + (rng() < 0.5 ? 1 : 0);
          const nz = z + (nx === x ? 1 : 0);
          if (isFree(nx, nz) && !grid[nz][nx].isTrail) {
            placeHalfCover(nx, nz, 'hay_bale', 'bush', 16, rng() * Math.PI * 2);
          }
        }
      } else if (roll < 0.78) {
        placeHalfCover(x, z, 'barrel', 'stump', 22, rng() * Math.PI * 2);
      } else {
        placeHalfCover(x, z, 'barrel', 'rock_low', 24, rng() * Math.PI * 2);
      }
    }
  }

  // ───────────────────────────────────────────────────────────────────────────
  // 2. MATA FECHADA E ENCOSTAS (20%–25% density, thick 1x1 & 2x2 trees, logs, rocky outcrops)
  // ───────────────────────────────────────────────────────────────────────────
  else if (biome === 'prontera_woods') {
    const isSabotageMap = options?.contractTheme === 'sabotage';
    // Rocky outcrop elevated platforms (corners or off-center)
    placeElevPatch(Math.max(2, Math.floor(width * 0.25)), 1, 3, 2, 1);
    placeElevPatch(Math.min(width - 5, Math.floor(width * 0.62)), Math.max(2, height - 3), 3, 2, 1);

    const targetObs = isSabotageMap
      ? Math.max(4, Math.round(totalTiles * (0.085 + rng() * 0.02)) - 2)
      : Math.max(8, Math.round(totalTiles * (0.145 + rng() * 0.03)) - 2);

    // 1 to 2 massive 2x2 thick ancient trees (capped at 1 on Sabotage for fluid movement)
    const bigTrees = isSabotageMap ? 1 : totalTiles >= 110 ? 2 : 1;
    let bigPlaced = 0;
    for (let attempt = 0; attempt < 30 && bigPlaced < bigTrees; attempt++) {
      const tx = 3 + Math.floor(rng() * Math.max(1, width - 7));
      const tz = 1 + Math.floor(rng() * Math.max(1, height - 3));
      if (
        isFree(tx, tz) &&
        isFree(tx + 1, tz) &&
        isFree(tx, tz + 1) &&
        isFree(tx + 1, tz + 1)
      ) {
        placeFullCover(tx, tz, 'tree_2x2_origin', rng() * Math.PI * 2);
        placeFullCover(tx + 1, tz, 'tree_2x2_part', 0);
        placeFullCover(tx, tz + 1, 'tree_2x2_part', 0);
        placeFullCover(tx + 1, tz + 1, 'tree_2x2_part', 0);
        bigPlaced++;
      }
    }

    // Fallen logs & exposed roots in lines of 2–3 tiles (sparser on Sabotage)
    const logLines = isSabotageMap
      ? Math.max(1, Math.floor(targetObs / 9))
      : Math.max(2, Math.floor(targetObs / 7));
    for (let l = 0; l < logLines && obstacleCount < targetObs; l++) {
      const lx = 2 + Math.floor(rng() * Math.max(1, width - 5));
      const lz = 1 + Math.floor(rng() * Math.max(1, height - 2));
      const horiz = rng() < 0.55;
      const len = isSabotageMap ? 2 : rng() < 0.5 ? 2 : 3;
      placeLineHalfCover(lx, lz, len, horiz, 'crate', 'fallen_log', 24);
    }

    // 1x1 Thick trees & dense forest undergrowth creating natural corridors
    let tries = 0;
    while (obstacleCount < targetObs && tries < targetObs * 14) {
      tries++;
      const x = 2 + Math.floor(rng() * Math.max(1, width - 4));
      const z = Math.floor(rng() * height);
      if (!isFree(x, z)) continue;
      const roll = rng();
      if (roll < 0.55) {
        placeFullCover(x, z, 'tree_thick', rng() * Math.PI * 2);
      } else if (roll < 0.78) {
        placeHalfCover(x, z, 'hay_bale', 'bush', 16, rng() * Math.PI * 2);
      } else {
        placeHalfCover(x, z, 'barrel', 'rock_low', 24, rng() * Math.PI * 2);
      }
    }
  }

  // ───────────────────────────────────────────────────────────────────────────
  // 3. ESGOTOS DE PRONTERA — 3 Architectural Blueprints (Alas Laterais, Galeria em T,
  //    Câmara Dupla) + Water Canals & Bridges + Cut-Away Masonry Walls + -30% Clutter Props
  // ───────────────────────────────────────────────────────────────────────────
  else if (biome === 'prontera_sewers') {
    // Pick one of the 3 distinct sewer layouts deterministically from the room seed
    const layoutRoll = Math.floor(rng() * 3) as 0 | 1 | 2;
    const bridgeAccessCoords = new Set<string>();

    const placeCanal = (x: number, z: number, rot = 0): void => {
      if (!inBounds(x, z) || isSpawnMargin(x) || reserved.has(`${x},${z}`)) return;
      grid[z][x].obstacle = 'water_canal';
      grid[z][x].propVariant = undefined;
      grid[z][x].isBridge = false;
      grid[z][x].rotation = rot;
    };

    const placeBridge = (x: number, z: number, rot = 0): void => {
      if (!inBounds(x, z) || reserved.has(`${x},${z}`)) return;
      grid[z][x].obstacle = 'floor';
      grid[z][x].propVariant = undefined;
      grid[z][x].isBridge = true;
      grid[z][x].rotation = rot;
      // Protect immediate bridge entrances from being blocked by walls or crates
      if (rot === 0) {
        bridgeAccessCoords.add(`${x - 1},${z}`);
        bridgeAccessCoords.add(`${x + 1},${z}`);
      } else {
        bridgeAccessCoords.add(`${x},${z - 1}`);
        bridgeAccessCoords.add(`${x},${z + 1}`);
      }
    };

    if (layoutRoll === 0) {
      // ── PLANTA 1: ALAS LATERAIS (Central Corridor + North/South Flanking Chambers) ──
      const canalCols = width >= 15 ? [midX - 1, midX] : [midX];
      const mainBridgeRows = new Set<number>([Math.max(1, midZ - 1), midZ]);
      const flankBridgeNorth = rng() < 0.5;
      const flankBridgeRow = flankBridgeNorth ? 0 : height - 1;
      const flankBridgeRows = new Set<number>([
        flankBridgeRow,
        flankBridgeNorth ? 1 : height - 2,
      ]);

      for (let z = 0; z < height; z++) {
        for (const cx of canalCols) {
          if (mainBridgeRows.has(z) || (height >= 9 && flankBridgeRows.has(z))) {
            placeBridge(cx, z, 0);
          } else {
            placeCanal(cx, z, 0);
          }
        }
      }

      // Build horizontal cut-away walls defining North & South side rooms (saletas)
      const northWallZ = height >= 11 ? 3 : 2;
      const southWallZ = height >= 11 ? height - 4 : height - 3;
      const leftEnd = canalCols[0] - 1;
      const rightStart = canalCols[canalCols.length - 1] + 1;

      if (southWallZ - northWallZ >= 3) {
        const openings = new Set<string>(bridgeAccessCoords);
        // 2-tile doorway into West-North & West-South wings
        const westDoorX = Math.max(2, Math.floor((2 + leftEnd) / 2));
        openings.add(`${westDoorX},${northWallZ}`);
        openings.add(`${Math.min(leftEnd, westDoorX + 1)},${northWallZ}`);
        openings.add(`${westDoorX},${southWallZ}`);
        openings.add(`${Math.min(leftEnd, westDoorX + 1)},${southWallZ}`);

        // 2-tile doorway into East-North & East-South wings
        const eastDoorX = Math.min(width - 3, Math.max(rightStart, Math.floor((rightStart + width - 3) / 2)));
        openings.add(`${eastDoorX},${northWallZ}`);
        openings.add(`${Math.min(width - 3, eastDoorX + 1)},${northWallZ}`);
        openings.add(`${eastDoorX},${southWallZ}`);
        openings.add(`${Math.min(width - 3, eastDoorX + 1)},${southWallZ}`);

        placeWallLine(2, northWallZ, leftEnd, northWallZ, 'sewer_wall', openings);
        placeWallLine(rightStart, northWallZ, width - 3, northWallZ, 'sewer_wall', openings);
        placeWallLine(2, southWallZ, leftEnd, southWallZ, 'sewer_wall', openings);
        placeWallLine(rightStart, southWallZ, width - 3, southWallZ, 'sewer_wall', openings);

        // Short side corner pilasters anchoring the chamber entries
        if (leftEnd - 2 >= 4) {
          placeStructuralWall(2, northWallZ - 1, 'sewer_wall');
          placeStructuralWall(2, southWallZ + 1, 'sewer_wall');
        }

        // Tag East-side North & South side chambers for enemy flankers
        markFlankRegion(rightStart, width - 2, 0, northWallZ - 1);
        markFlankRegion(rightStart, width - 2, southWallZ + 1, height - 1);
      } else {
        // Compact sewer height (7–8): staggered L-alcoves on North & South
        const alcW = Math.max(2, Math.floor((leftEnd - 2) * 0.6));
        placeWallLine(3, 1, Math.min(leftEnd - 1, 3 + alcW), 1, 'sewer_wall', bridgeAccessCoords);
        placeWallLine(rightStart + 1, height - 2, Math.min(width - 3, rightStart + 1 + alcW), height - 2, 'sewer_wall', bridgeAccessCoords);
        markFlankRegion(rightStart, width - 2, 0, 1);
        markFlankRegion(rightStart, width - 2, height - 2, height - 1);
      }

      // Framing masonry pillars near the main bridge banks
      const leftBankX = Math.max(2, canalCols[0] - 2);
      const rightBankX = Math.min(width - 3, canalCols[canalCols.length - 1] + 2);
      if (height >= 9) {
        placeFullCover(leftBankX, Math.max(1, midZ - 2), 'sewer_pillar', 0);
        placeFullCover(rightBankX, Math.min(height - 2, midZ + 1), 'sewer_pillar', 0);
      }
    } else if (layoutRoll === 1) {
      // ── PLANTA 2: GALERIA EM T (Branching T-Canal + Side Wing & Sluice Passage) ──
      const canalX = midX;
      const branchEast = rng() < 0.55;
      const branchZ = midZ;
      const topMainBridge = Math.max(1, Math.floor(height * 0.22));
      const botMainBridge = Math.min(height - 3, Math.floor(height * 0.72));

      // Vertical canal trunk with 2 bridges (2 tiles wide each)
      for (let z = 0; z < height; z++) {
        const isTopB = z === topMainBridge || z === topMainBridge + 1;
        const isBotB = z === botMainBridge || z === botMainBridge + 1;
        if (isTopB || isBotB) {
          placeBridge(canalX, z, 0);
        } else {
          placeCanal(canalX, z, 0);
        }
      }

      // Horizontal T-branch water channel with a 2-tile N-S bridge crossing it
      const branchStartX = branchEast ? canalX + 1 : 3;
      const branchEndX = branchEast ? width - 4 : canalX - 1;
      const branchBridgeX = Math.floor((branchStartX + branchEndX) / 2);
      for (let x = branchStartX; x <= branchEndX; x++) {
        if (x === branchBridgeX || x === branchBridgeX + 1) {
          placeBridge(x, branchZ, Math.PI / 2);
        } else {
          placeCanal(x, branchZ, Math.PI / 2);
        }
      }

      // Structural cut-away masonry walls guiding the T-gallery corridors & side chamber
      const openings = new Set<string>(bridgeAccessCoords);
      // Create a walled flanking room on the side opposite the branch or flanking the T-arms
      if (height >= 8) {
        const guideWallZ = topMainBridge + 2;
        if (guideWallZ < branchZ - 1) {
          const wStart = branchEast ? 2 : canalX + 1;
          const wEnd = branchEast ? canalX - 1 : width - 3;
          const doorX = Math.floor((wStart + wEnd) / 2);
          openings.add(`${doorX},${guideWallZ}`);
          openings.add(`${Math.min(wEnd, doorX + 1)},${guideWallZ}`);
          placeWallLine(wStart, guideWallZ, wEnd, guideWallZ, 'sewer_wall', openings);
        }

        // Partition wall creating a flanking sluice chamber on the East side
        const chamberWallX = Math.min(width - 4, canalX + 3);
        if (chamberWallX > canalX + 1 && chamberWallX < width - 2) {
          const doorTopZ = Math.max(1, topMainBridge);
          const doorBotZ = Math.min(height - 2, botMainBridge);
          openings.add(`${chamberWallX},${doorTopZ}`);
          openings.add(`${chamberWallX},${Math.min(height - 1, doorTopZ + 1)}`);
          openings.add(`${chamberWallX},${doorBotZ}`);
          openings.add(`${chamberWallX},${Math.min(height - 1, doorBotZ + 1)}`);
          openings.add(`${chamberWallX},${branchZ}`);
          placeWallLine(chamberWallX, 1, chamberWallX, height - 2, 'sewer_wall', openings);
          markFlankRegion(chamberWallX + 1, width - 2, 0, branchZ - 1);
          markFlankRegion(chamberWallX + 1, width - 2, branchZ + 1, height - 1);
        } else {
          markFlankRegion(canalX + 1, width - 2, 0, Math.max(1, branchZ - 1));
          markFlankRegion(canalX + 1, width - 2, Math.min(height - 2, branchZ + 1), height - 1);
        }
      }

      // Single guiding pillar near the T-junction elbow
      placeFullCover(
        branchEast ? Math.max(2, canalX - 2) : Math.min(width - 3, canalX + 2),
        branchZ,
        'sewer_pillar',
        0,
      );
    } else {
      // ── PLANTA 3: CÂMARA DUPLA (Two Interconnected Chambers Divided by Partition Walls & Canal) ──
      const canalCols = width >= 15 ? [midX - 1, midX] : [midX];
      const topB = Math.max(1, Math.floor(height * 0.24));
      const botB = Math.min(height - 3, Math.floor(height * 0.68));
      const bridgeRows = new Set<number>(
        height <= 8
          ? [Math.max(1, midZ - 1), midZ, Math.min(height - 2, midZ + 1)]
          : [topB, topB + 1, botB, botB + 1],
      );

      for (let z = 0; z < height; z++) {
        for (const cx of canalCols) {
          if (bridgeRows.has(z)) {
            placeBridge(cx, z, 0);
          } else {
            placeCanal(cx, z, 0);
          }
        }
      }

      // Twin vertical masonry chamber walls flanking the central canal gallery
      const westWallX = Math.max(3, canalCols[0] - 2);
      const eastWallX = Math.min(width - 4, canalCols[canalCols.length - 1] + 2);
      const openings = new Set<string>(bridgeAccessCoords);

      // Carve wide 2-tile vaulted breaches aligned with the bridges & central hall
      for (const bz of bridgeRows) {
        openings.add(`${westWallX},${bz}`);
        openings.add(`${eastWallX},${bz}`);
      }
      if (height >= 10) {
        // Also open the very center so heroes can duel across the central gallery
        openings.add(`${westWallX},${midZ}`);
        openings.add(`${eastWallX},${midZ}`);
      }

      if (westWallX < canalCols[0] - 1) {
        placeWallLine(westWallX, 0, westWallX, height - 1, 'sewer_wall', openings);
      }
      if (eastWallX > canalCols[canalCols.length - 1] + 1) {
        placeWallLine(eastWallX, 0, eastWallX, height - 1, 'sewer_wall', openings);
      }

      // Corner alcove stubs inside the East chamber for ambush flankers
      if (height >= 9 && width - 2 - eastWallX >= 3) {
        const alcX = Math.min(width - 3, eastWallX + 2);
        placeStructuralWall(alcX, 2, 'sewer_wall');
        placeStructuralWall(alcX, height - 3, 'sewer_wall');
      }

      // Mark the East chamber's North & South wings + central bank alcoves for flankers
      markFlankRegion(eastWallX + 1, width - 2, 0, Math.max(1, topB + 1));
      markFlankRegion(eastWallX + 1, width - 2, Math.min(height - 2, botB), height - 1);
      if (eastWallX - 1 > canalCols[canalCols.length - 1]) {
        markFlankRegion(eastWallX - 1, eastWallX - 1, 0, height - 1);
      }
    }

    // Ensure every single chamber and flanking branch is 100% reachable
    ensureAllWalkableRoomsConnected();

    // Non-structural clutter props (caixas quebráveis e barris contam como obstáculos comuns, com -2 itens)
    const isSabotageMap = options?.contractTheme === 'sabotage';
    const clutterBudget = isSabotageMap
      ? Math.max(1, Math.round(totalTiles * 0.04) - 2)
      : Math.max(2, Math.round(totalTiles * 0.075) - 2);
    let clutterPlaced = 0;

    // Sparse iron grates tucked along top/bottom perimeter walls (max 2–3, or 1 on Sabotage)
    const maxGrates = isSabotageMap ? 1 : Math.max(2, Math.floor(clutterBudget * 0.25));
    let gratesPlaced = 0;
    for (let x = 2; x < width - 2 && gratesPlaced < maxGrates && clutterPlaced < clutterBudget; x += 4) {
      if (rng() < 0.45 && !bridgeAccessCoords.has(`${x},0`) && placeHalfCover(x, 0, 'hay_bale', 'iron_grate', 22, 0)) {
        gratesPlaced++;
        clutterPlaced++;
      }
      if (
        gratesPlaced < maxGrates &&
        clutterPlaced < clutterBudget &&
        rng() < 0.45 &&
        !bridgeAccessCoords.has(`${x},${height - 1}`) &&
        placeHalfCover(x, height - 1, 'hay_bale', 'iron_grate', 22, Math.PI)
      ) {
        gratesPlaced++;
        clutterPlaced++;
      }
    }

    // Curated rotten crates & rusted barrels placed along wall corners/sides (never blocking doorways/bridges)
    let tries = 0;
    while (clutterPlaced < clutterBudget && tries < clutterBudget * 18) {
      tries++;
      const x = 2 + Math.floor(rng() * Math.max(1, width - 4));
      const z = 1 + Math.floor(rng() * Math.max(1, height - 2));
      if (!isFree(x, z)) continue;
      if (bridgeAccessCoords.has(`${x},${z}`)) continue;
      // Strongly prefer wall-hugging placement so walkways remain clear and architectural
      if (tries < clutterBudget * 12 && !isAdjacentToArchitectureOrEdge(x, z)) continue;
      // Avoid clogging 2-tile doorways between walls
      const wallHoriz =
        inBounds(x - 1, z) &&
        inBounds(x + 1, z) &&
        (grid[z][x - 1].obstacle === 'wall' || grid[z][x + 1].obstacle === 'wall') &&
        inBounds(x, z - 1) &&
        inBounds(x, z + 1) &&
        grid[z - 1][x].obstacle === 'floor' &&
        grid[z + 1][x].obstacle === 'floor';
      const wallVert =
        inBounds(x, z - 1) &&
        inBounds(x, z + 1) &&
        (grid[z - 1][x].obstacle === 'wall' || grid[z + 1][x].obstacle === 'wall') &&
        inBounds(x - 1, z) &&
        inBounds(x + 1, z) &&
        grid[z][x - 1].obstacle === 'floor' &&
        grid[z][x + 1].obstacle === 'floor';
      if (wallHoriz || wallVert) continue;

      const roll = rng();
      let placed = false;
      if (roll < 0.48) {
        placed = placeHalfCover(x, z, 'crate', 'rotten_crate', 16, Math.floor(rng() * 4) * (Math.PI / 2));
      } else if (roll < 0.85) {
        placed = placeHalfCover(x, z, 'barrel', 'rusted_barrel', 18, rng() * Math.PI * 2);
      } else {
        placed = placeHalfCover(x, z, 'hay_bale', 'iron_grate', 22, Math.floor(rng() * 2) * (Math.PI / 2));
      }
      if (placed) clutterPlaced++;
    }
  }

  // ───────────────────────────────────────────────────────────────────────────
  // 4. ARENA DO CLÍMAX DO ATO 0 (Angeling Santuário / Deviling Profanado)
  //    10%–15% density arranged in outer ring; clean center for 2x2 MVP + summons
  // ───────────────────────────────────────────────────────────────────────────
  else if (biome === 'climax_sanctuary' || biome === 'climax_profane') {
    const isSanctuary = biome === 'climax_sanctuary';
    const brazierVariant: TilePropVariant = isSanctuary ? 'brazier_holy' : 'brazier_dark';

    // Elevated altar / step (level 1) on the far right side (where boss approaches/presides)
    const altarX = Math.max(midX + 2, width - 4);
    for (let z = Math.max(2, midZ - 2); z <= Math.min(height - 3, midZ + 2); z++) {
      placeElevPatch(altarX, z, 2, 1, 1);
    }

    // 4 symmetric broken marble/stone pillars in the outer ring (cuts Deviling's Blind LoS!)
    const ringX1 = Math.max(2, Math.floor(width * 0.25));
    const ringX2 = Math.min(width - 3, Math.floor(width * 0.75));
    const ringZ1 = Math.max(1, Math.floor(height * 0.22));
    const ringZ2 = Math.min(height - 2, Math.floor(height * 0.78));

    placeFullCover(ringX1, ringZ1, 'broken_marble_pillar', 0);
    placeFullCover(ringX1, ringZ2, 'broken_marble_pillar', Math.PI / 2);
    placeFullCover(ringX2, ringZ1, 'broken_marble_pillar', Math.PI);
    placeFullCover(ringX2, ringZ2, 'broken_marble_pillar', -Math.PI / 2);

    // Braziers & low statues framing the outer ring (center radius >= 2.6 stays completely clean!)
    const brazierSpots: GridCoord[] = [
      { x: midX, z: Math.max(1, ringZ1 - 1) },
      { x: midX, z: Math.min(height - 2, ringZ2 + 1) },
      { x: Math.max(2, ringX1 - 1), z: midZ - 2 },
      { x: Math.max(2, ringX1 - 1), z: midZ + 2 },
    ];
    for (let i = 0; i < brazierSpots.length; i++) {
      const s = brazierSpots[i];
      const v: TilePropVariant = i < 2 ? brazierVariant : 'low_statue';
      placeHalfCover(s.x, s.z, 'barrel', v, 24, 0);
    }

    const targetObs = Math.max(5, Math.round(totalTiles * 0.09) - 2);
    let tries = 0;
    while (obstacleCount < targetObs && tries < 60) {
      tries++;
      const x = 2 + Math.floor(rng() * Math.max(1, width - 4));
      const z = 1 + Math.floor(rng() * Math.max(1, height - 2));
      const distCenter = Math.hypot(x - midX, z - midZ);
      if (distCenter < 2.8) continue; // Keep center pristine for 2x2 boss + summons
      if (!isFree(x, z)) continue;
      placeHalfCover(
        x,
        z,
        'barrel',
        rng() < 0.55 ? brazierVariant : 'low_statue',
        24,
        rng() * Math.PI * 2,
      );
    }
  }

  // ───────────────────────────────────────────────────────────────────────────
  // 5. ARREDORES E CAMPOS DE PAYON + CLAREIRA ANCESTRAL (Eddga)
  //    Fields: 20–30% (denser in B2), Clearing: ~15% open square with clean center
  // ───────────────────────────────────────────────────────────────────────────
  else if (biome === 'payon_fields' || biome === 'payon_clearing') {
    const isClearing = biome === 'payon_clearing';
    const isDense = Boolean(options?.denseVariant) && !isClearing;

    // Gentle mountain slope steps (elevation 1)
    if (isClearing) {
      placeElevPatch(Math.max(2, midX - 1), 1, 3, 2, 1);
      placeElevPatch(Math.max(2, midX - 1), height - 3, 3, 2, 1);
    } else {
      placeElevPatch(Math.max(2, Math.floor(width * 0.3)), 1, 3, 2, 1);
      placeElevPatch(Math.min(width - 5, Math.floor(width * 0.6)), height - 3, 3, 2, 1);
    }

    const densityRatio = isClearing ? 0.11 : isDense ? 0.18 : 0.15;
    const targetObs = Math.max(6, Math.round(totalTiles * densityRatio) - 2);

    // Mossy stone low walls (2-3 tiles)
    const wallCount = isClearing ? 2 : 3;
    for (let w = 0; w < wallCount && obstacleCount < targetObs; w++) {
      const wx = 2 + Math.floor(rng() * Math.max(1, width - 5));
      const wz = 1 + Math.floor(rng() * Math.max(1, height - 2));
      if (isClearing && Math.hypot(wx - midX, wz - midZ) < 2.6) continue;
      placeLineHalfCover(wx, wz, rng() < 0.5 ? 2 : 3, rng() < 0.55, 'crate', 'moss_wall', 26);
    }

    // Oriental Stone Lanterns (Toro) & wooden trail markers
    const lanternCount = isClearing ? 4 : 3;
    let lanternsPlaced = 0;
    for (let tries = 0; tries < 40 && lanternsPlaced < lanternCount && obstacleCount < targetObs; tries++) {
      const lx = 2 + Math.floor(rng() * Math.max(1, width - 4));
      const lz = 1 + Math.floor(rng() * Math.max(1, height - 2));
      if (isClearing && Math.hypot(lx - midX, lz - midZ) < 2.8) continue;
      if (
        placeHalfCover(
          lx,
          lz,
          'barrel',
          lanternsPlaced % 2 === 0 ? 'stone_lantern' : 'wood_marker',
          20,
          0,
        )
      ) {
        lanternsPlaced++;
      }
    }

    // Bamboo clumps, twisted pines (full cover), fern bushes & fallen logs (half cover)
    let tries = 0;
    while (obstacleCount < targetObs && tries < targetObs * 14) {
      tries++;
      const x = 2 + Math.floor(rng() * Math.max(1, width - 4));
      const z = Math.floor(rng() * height);
      if (isClearing && Math.hypot(x - midX, z - midZ) < 2.7) continue;
      if (!isFree(x, z)) continue;
      const roll = rng();
      if (roll < 0.34) {
        placeFullCover(x, z, 'bamboo', rng() * Math.PI * 2);
      } else if (roll < 0.56) {
        placeFullCover(x, z, 'pine_tree', rng() * Math.PI * 2);
      } else if (roll < 0.78) {
        placeHalfCover(x, z, 'hay_bale', 'fern_bush', 16, rng() * Math.PI * 2);
      } else {
        placeHalfCover(x, z, 'crate', 'fallen_log', 22, Math.floor(rng() * 2) * (Math.PI / 2));
      }
    }
  }

  // ───────────────────────────────────────────────────────────────────────────
  // 6. CAVERNA DE PAYON (A1 Natural Cave) & TEMPLO / CRIPTA DE PAYON (A2–A3 / Flor do Luar)
  //    20%–25% density
  // ───────────────────────────────────────────────────────────────────────────
  else if (biome === 'payon_cave' || biome === 'payon_temple') {
    const isTemple = biome === 'payon_temple';
    const isBossChamber = Boolean(options?.isBoss);

    // Elevated staircase / altar platform at the rear of the chamber
    const altarStartX = Math.max(midX + 2, width - 4);
    for (let z = Math.max(2, midZ - 2); z <= Math.min(height - 3, midZ + 2); z++) {
      placeElevPatch(altarStartX, z, 2, 1, 1);
    }
    if (isTemple && isBossChamber && inBounds(altarStartX + 1, midZ)) {
      grid[midZ][altarStartX + 1].elevation = 2;
    }

    const targetObs = Math.max(7, Math.round(totalTiles * (isBossChamber ? 0.13 : 0.155)) - 2);

    if (isTemple) {
      // ── TEMPLO / CRIPTA DE PAYON — Architectural Nave, Side Chapels & Cloisters + -30% Clutter ──
      const colLeft = Math.max(3, Math.floor(width * 0.3));
      const colRight = Math.min(width - 4, Math.floor(width * 0.68));
      const rowTop = Math.max(1, Math.floor(height * 0.22));
      const rowBot = Math.min(height - 2, Math.floor(height * 0.78));

      // Signature carved temple pillars anchoring the grand hall
      placeFullCover(colLeft, rowTop, 'temple_pillar', 0);
      placeFullCover(colLeft, rowBot, 'temple_pillar', 0);
      placeFullCover(colRight, rowTop, 'temple_pillar', 0);
      placeFullCover(colRight, rowBot, 'temple_pillar', 0);

      // Spectral blue & crimson braziers flanking the sanctuary approach
      placeHalfCover(colLeft - 1, Math.max(1, midZ - 2), 'barrel', 'brazier_blue', 22, 0);
      placeHalfCover(colLeft - 1, Math.min(height - 2, midZ + 2), 'barrel', 'brazier_red', 22, 0);
      if (isBossChamber) {
        placeHalfCover(colRight + 1, Math.max(1, midZ - 2), 'barrel', 'brazier_red', 22, 0);
        placeHalfCover(colRight + 1, Math.min(height - 2, midZ + 2), 'barrel', 'brazier_blue', 22, 0);
      }

      if (isBossChamber) {
        // Boss Sanctuary (Flor do Luar): wide central nave & altar kept clear, framed by North/South cloister chapels
        if (height >= 9) {
          const chapelNorthZ = 2;
          const chapelSouthZ = height - 3;
          const openings = new Set<string>();
          const doorWest = Math.max(3, Math.floor(width * 0.32));
          const doorEast = Math.min(width - 4, Math.floor(width * 0.68));
          for (const dx of [doorWest, doorWest + 1, doorEast, doorEast + 1]) {
            openings.add(`${dx},${chapelNorthZ}`);
            openings.add(`${dx},${chapelSouthZ}`);
          }
          placeWallLine(3, chapelNorthZ, width - 4, chapelNorthZ, 'temple_wall', openings);
          placeWallLine(3, chapelSouthZ, width - 4, chapelSouthZ, 'temple_wall', openings);
          markFlankRegion(midX, width - 2, 0, chapelNorthZ - 1);
          markFlankRegion(midX, width - 2, chapelSouthZ + 1, height - 1);
        }
      } else {
        const templeLayout = Math.floor(rng() * 3) as 0 | 1 | 2;
        if (templeLayout === 0) {
          // Layout 0: Nave Central & Capelas Laterais
          const northZ = height >= 11 ? 3 : 2;
          const southZ = height >= 11 ? height - 4 : height - 3;
          if (southZ - northZ >= 3) {
            const openings = new Set<string>();
            const door1 = Math.max(3, Math.floor(width * 0.34));
            const door2 = Math.min(width - 4, Math.floor(width * 0.68));
            for (const dx of [door1, door1 + 1, door2, door2 + 1]) {
              openings.add(`${dx},${northZ}`);
              openings.add(`${dx},${southZ}`);
            }
            placeWallLine(3, northZ, width - 4, northZ, 'temple_wall', openings);
            placeWallLine(3, southZ, width - 4, southZ, 'temple_wall', openings);
            // Inner chapel cross-dividers creating distinct funerary rooms
            if (width >= 13) {
              placeStructuralWall(midX, 0, 'temple_wall');
              placeStructuralWall(midX, height - 1, 'temple_wall');
            }
            markFlankRegion(midX, width - 2, 0, northZ - 1);
            markFlankRegion(midX, width - 2, southZ + 1, height - 1);
          }
        } else if (templeLayout === 1) {
          // Layout 1: Claustro em Galerias (Central Sanctum Box + Perimeter Flanking Corridors)
          const boxL = Math.max(3, midX - 2);
          const boxR = Math.min(width - 4, midX + 2);
          const boxT = Math.max(2, midZ - 2);
          const boxB = Math.min(height - 3, midZ + 2);
          if (boxR - boxL >= 3 && boxB - boxT >= 3) {
            const openings = new Set<string>();
            // 2-tile portals on all 4 sides of the inner sanctum
            for (const dz of [midZ - 1, midZ]) {
              openings.add(`${boxL},${dz}`);
              openings.add(`${boxR},${dz}`);
            }
            for (const dx of [midX - 1, midX]) {
              openings.add(`${dx},${boxT}`);
              openings.add(`${dx},${boxB}`);
            }
            placeWallLine(boxL, boxT, boxR, boxT, 'temple_wall', openings);
            placeWallLine(boxL, boxB, boxR, boxB, 'temple_wall', openings);
            placeWallLine(boxL, boxT, boxL, boxB, 'temple_wall', openings);
            placeWallLine(boxR, boxT, boxR, boxB, 'temple_wall', openings);
            markFlankRegion(boxL, width - 2, 0, boxT - 1);
            markFlankRegion(boxL, width - 2, boxB + 1, height - 1);
          }
        } else {
          // Layout 2: Cripta Compartimentada (Staggered Transverse Funerary Partitions)
          const partWestX = Math.max(3, Math.floor(width * 0.36));
          const partEastX = Math.min(width - 4, Math.floor(width * 0.64));
          const openings = new Set<string>();
          // West partition open at center + bottom; East partition open at center + top
          for (const dz of [midZ - 1, midZ, height - 2, height - 1]) {
            openings.add(`${partWestX},${dz}`);
          }
          for (const dz of [0, 1, midZ, Math.min(height - 1, midZ + 1)]) {
            openings.add(`${partEastX},${dz}`);
          }
          placeWallLine(partWestX, 0, partWestX, height - 1, 'temple_wall', openings);
          if (partEastX - partWestX >= 3) {
            placeWallLine(partEastX, 0, partEastX, height - 1, 'temple_wall', openings);
          }
          markFlankRegion(partWestX + 1, partEastX - 1, 0, Math.max(1, midZ - 2));
          markFlankRegion(partEastX + 1, width - 2, Math.min(height - 2, midZ + 2), height - 1);
        }
      }

      ensureAllWalkableRoomsConnected();

      // Caixas/urnas/sarcófagos quebráveis contam como obstáculos comuns, com redução de -2 itens
      const templeClutterBudget = Math.max(
        2,
        Math.round(totalTiles * (isBossChamber ? 0.065 : 0.08)) - 2,
      );
      let templeClutter = 0;
      let tries = 0;
      while (templeClutter < templeClutterBudget && tries < templeClutterBudget * 18) {
        tries++;
        const x = 2 + Math.floor(rng() * Math.max(1, width - 4));
        const z = 1 + Math.floor(rng() * Math.max(1, height - 2));
        if (isBossChamber && Math.hypot(x - midX, z - midZ) < 2.6) continue;
        if (!isFree(x, z)) continue;
        if (tries < templeClutterBudget * 12 && !isAdjacentToArchitectureOrEdge(x, z)) continue;
        // Never block a doorway gap between walls
        const inDoorway =
          (inBounds(x - 1, z) && grid[z][x - 1].obstacle === 'wall' && inBounds(x + 1, z) && grid[z][x + 1].obstacle === 'wall') ||
          (inBounds(x, z - 1) && grid[z - 1][x].obstacle === 'wall' && inBounds(x, z + 1) && grid[z + 1][x].obstacle === 'wall');
        if (inDoorway) continue;

        const roll = rng();
        let placed = false;
        if (roll < 0.36) {
          placed = placeHalfCover(x, z, 'crate', 'sarcophagus', 26, Math.floor(rng() * 2) * (Math.PI / 2));
        } else if (roll < 0.72) {
          placed = placeHalfCover(x, z, 'barrel', 'ceramic_urn', 16, rng() * Math.PI * 2);
        } else {
          placed = placeHalfCover(x, z, 'crate', 'moss_wall', 24, Math.floor(rng() * 2) * (Math.PI / 2));
        }
        if (placed) templeClutter++;
      }
    } else {
      // Natural cold rock cave (A1): stalagmites (full cover), rocky low cover & blue braziers
      placeElevPatch(Math.max(2, Math.floor(width * 0.28)), 1, 2, 2, 1);

      let tries = 0;
      while (obstacleCount < targetObs && tries < targetObs * 14) {
        tries++;
        const x = 2 + Math.floor(rng() * Math.max(1, width - 4));
        const z = Math.floor(rng() * height);
        if (!isFree(x, z)) continue;
        const roll = rng();
        if (roll < 0.48) {
          placeFullCover(x, z, 'stalagmite', rng() * Math.PI * 2);
        } else if (roll < 0.74) {
          placeHalfCover(x, z, 'crate', 'rock_low', 24, rng() * Math.PI * 2);
        } else if (roll < 0.9) {
          placeHalfCover(x, z, 'barrel', 'brazier_blue', 22, 0);
        } else {
          placeHalfCover(x, z, 'barrel', 'ceramic_urn', 16, rng() * Math.PI * 2);
        }
      }
    }
  }

  // ───────────────────────────────────────────────────────────────────────────
  // 7. SIDE CONTRACT FUNCTIONAL OVERLAYS (reusing host biome visuals!)
  // ───────────────────────────────────────────────────────────────────────────
  if (options?.contractTheme === 'extraction') {
    // Add 2–3 broken ore minecarts along the central extraction corridor
    const cartPositions: GridCoord[] = [
      { x: Math.max(3, midX - 2), z: Math.max(1, midZ - 1) },
      { x: Math.min(width - 4, midX + 2), z: Math.min(height - 2, midZ + 1) },
      { x: midX, z: Math.max(1, midZ - 2) },
    ];
    for (const c of cartPositions) {
      if (inBounds(c.x, c.z) && !reserved.has(`${c.x},${c.z}`) && grid[c.z][c.x].obstacle !== 'water_canal') {
        grid[c.z][c.x].obstacle = 'car';
        grid[c.z][c.x].propVariant = 'broken_minecart';
        grid[c.z][c.x].carPart = 'single';
        grid[c.z][c.x].rotation = rng() < 0.5 ? 0 : Math.PI / 2;
        grid[c.z][c.x].obstacleHp = 24;
        grid[c.z][c.x].maxObstacleHp = 24;
        grid[c.z][c.x].destroyed = false;
      }
    }
  } else if (options?.contractTheme === 'sabotage') {
    // Keep movement lanes fluid on Sabotage: thin out nearly half of loose clutter on non-adjusted biomes,
    // clear immediate approach around the 3 objective zones, and add at most 1 light cobweb cover piece per zone.
    if (biome !== 'prontera_woods' && biome !== 'prontera_sewers') {
      const looseObstacles: GridCoord[] = [];
      for (let z = 0; z < height; z++) {
        for (let x = 0; x < width; x++) {
          const t = grid[z][x];
          if (
            t.obstacle !== 'floor' &&
            t.obstacle !== 'water_canal' &&
            t.obstacle !== 'pit' &&
            t.propVariant !== 'sewer_wall' &&
            t.propVariant !== 'temple_wall' &&
            t.propVariant !== 'sewer_pillar' &&
            t.propVariant !== 'temple_pillar' &&
            t.propVariant !== 'tree_2x2_origin' &&
            t.propVariant !== 'tree_2x2_part'
          ) {
            looseObstacles.push({ x, z });
          }
        }
      }
      for (const pos of looseObstacles) {
        if (rng() < 0.48) {
          grid[pos.z][pos.x].obstacle = 'floor';
          grid[pos.z][pos.x].propVariant = undefined;
          grid[pos.z][pos.x].obstacleHp = undefined;
          grid[pos.z][pos.x].maxObstacleHp = undefined;
        }
      }
    }

    const anchors: GridCoord[] = [
      { x: Math.min(width - 3, Math.max(4, Math.floor(width * 0.72))), z: Math.max(1, Math.floor(height * 0.22)) },
      { x: Math.min(width - 3, Math.max(4, Math.floor(width * 0.8))), z: midZ },
      { x: Math.min(width - 3, Math.max(4, Math.floor(width * 0.72))), z: Math.min(height - 2, Math.floor(height * 0.78)) },
    ];
    for (const a of anchors) {
      // Clear frontal approach & adjacent flanking tiles so melee heroes aren't bottlenecked around Eggs/Pupas
      for (const [dx, dz] of [
        [0, 0],
        [-1, 0],
        [0, -1],
        [0, 1],
      ]) {
        const cx = a.x + dx;
        const cz = a.z + dz;
        if (
          inBounds(cx, cz) &&
          grid[cz][cx].obstacle !== 'water_canal' &&
          grid[cz][cx].propVariant !== 'sewer_wall' &&
          grid[cz][cx].propVariant !== 'temple_wall' &&
          grid[cz][cx].propVariant !== 'tree_2x2_origin' &&
          grid[cz][cx].propVariant !== 'tree_2x2_part'
        ) {
          grid[cz][cx].obstacle = 'floor';
          grid[cz][cx].propVariant = undefined;
          grid[cz][cx].obstacleHp = undefined;
          grid[cz][cx].maxObstacleHp = undefined;
        }
      }
      // At most 1 light thematic cobweb fence offset diagonally/behind the anchor (never choking the approach)
      const sideOffset: [number, number] = a.z <= midZ ? [1, -1] : [1, 1];
      const tx = a.x + sideOffset[0];
      const tz = a.z + sideOffset[1];
      if (isFree(tx, tz) && rng() < 0.65) {
        placeHalfCover(tx, tz, 'hay_bale', 'cobweb_fence', 16, rng() * Math.PI * 2);
      }
    }
  } else if (options?.contractTheme === 'defense') {
    // Act 1 Resistance ("Última Barricada"):
    // Clear a clean defensive pocket on the player side (x = 1..3) for the 3 supply crates,
    // and erect a frontal wooden barricade line (half cover, destructible) right in front of them!
    const crateZoneX = 2;
    const barricadeX = Math.min(width - 4, 4);
    for (let z = Math.max(1, midZ - 2); z <= Math.min(height - 2, midZ + 2); z++) {
      for (let x = 1; x <= barricadeX - 1; x++) {
        if (inBounds(x, z)) {
          grid[z][x].obstacle = 'floor';
          grid[z][x].propVariant = undefined;
          grid[z][x].obstacleHp = undefined;
          grid[z][x].maxObstacleHp = undefined;
          grid[z][x].elevation = 0;
        }
      }
      // Build wooden barricade line with flank openings (midZ-2 to midZ+2, leaving outer rows open)
      if (inBounds(barricadeX, z) && !reserved.has(`${barricadeX},${z}`)) {
        grid[z][barricadeX].obstacle = 'crate';
        grid[z][barricadeX].propVariant = 'wood_barricade';
        grid[z][barricadeX].rotation = Math.PI / 2;
        grid[z][barricadeX].obstacleHp = 24;
        grid[z][barricadeX].maxObstacleHp = 24;
        grid[z][barricadeX].destroyed = false;
      }
    }
    // Keep crate pocket trails subtle
    if (inBounds(crateZoneX, midZ)) grid[midZ][crateZoneX].isTrail = true;
  } else if (options?.contractTheme === 'rescue') {
    // Act 1 Rescue: Wooden cage framing the captive at (width - 2, midZ) + marked escape path to x = 0
    const cageCenterX = width - 2;
    const cageCenterZ = midZ;
    // Clear captive tile and immediate approach
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        const tx = cageCenterX + dx;
        const tz = cageCenterZ + dz;
        if (inBounds(tx, tz)) {
          grid[tz][tx].obstacle = 'floor';
          grid[tz][tx].propVariant = undefined;
        }
      }
    }
    // Place wooden cage frame tiles above & below the captive (destructible half-cover cell bars)
    const cageFrameSpots: Array<{ x: number; z: number; rot: number }> = [
      { x: cageCenterX, z: Math.max(0, cageCenterZ - 1), rot: 0 },
      { x: cageCenterX, z: Math.min(height - 1, cageCenterZ + 1), rot: 0 },
      { x: Math.max(2, cageCenterX - 1), z: Math.max(0, cageCenterZ - 1), rot: Math.PI / 2 },
      { x: Math.max(2, cageCenterX - 1), z: Math.min(height - 1, cageCenterZ + 1), rot: Math.PI / 2 },
    ];
    for (const s of cageFrameSpots) {
      if (inBounds(s.x, s.z) && !reserved.has(`${s.x},${s.z}`)) {
        grid[s.z][s.x].obstacle = 'crate';
        grid[s.z][s.x].propVariant = 'rescue_cage';
        grid[s.z][s.x].rotation = s.rot;
        grid[s.z][s.x].obstacleHp = 20;
        grid[s.z][s.x].maxObstacleHp = 20;
        grid[s.z][s.x].destroyed = false;
      }
    }
    // Mark a clear escape trail running from the cage back to the opposite extraction edge (x = 0)
    for (let x = 0; x <= cageCenterX - 1; x++) {
      if (inBounds(x, cageCenterZ)) {
        grid[cageCenterZ][x].isTrail = true;
      }
    }
  }

  ensureAllWalkableRoomsConnected();
  return grid;
}
