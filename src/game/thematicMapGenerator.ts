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
    shortDesc: 'Corredor úmido com valas d’água e pontes',
    densityLabel: '~20%',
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
    shortDesc: 'Salão esculpido, sarcófagos, urnas e altar',
    densityLabel: '20–25%',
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
  const area = Math.max(64, baseDims.width * baseDims.height);
  const clampDim = (v: number, minV: number, maxV: number) =>
    Math.max(minV, Math.min(maxV, Math.round(v)));

  // Arena Contract (Prova de Campeão) and open boss/meadow squares tend to a clean square
  if (
    options?.contractTheme === 'arena' ||
    biome === 'prontera_meadow' ||
    biome === 'climax_sanctuary' ||
    biome === 'climax_profane' ||
    biome === 'payon_clearing'
  ) {
    const side = clampDim(Math.sqrt(area), 9, 20);
    return { width: side, height: side };
  }

  // Sewers: tight elongated corridor rectangle (strong horizontal tunnel & chokepoint feel)
  if (biome === 'prontera_sewers') {
    const h = clampDim(Math.sqrt(area / 1.6), 7, 14);
    const w = clampDim(Math.max(h + 4, area / h), 11, 22);
    return { width: w, height: h };
  }

  // Rescue contract benefits from an elongated extraction lane
  if (options?.contractTheme === 'rescue') {
    const h = clampDim(Math.sqrt(area / 1.4), 8, 16);
    const w = clampDim(Math.max(h + 3, area / h), 12, 22);
    return { width: w, height: h };
  }

  // Dense forests, Payon fields, caves, and temple chambers: medium / asymmetric rectangle
  const ratio = biome === 'payon_temple' ? 1.25 : 1.22;
  const h = clampDim(Math.sqrt(area / ratio), 8, 18);
  const w = clampDim(area / h, 10, 22);
  return { width: w, height: h };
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

    const targetObs = Math.max(8, Math.round(totalTiles * (0.105 + rng() * 0.04)));

    // 2 to 3 rustic wooden fence segments (2–3 tiles near trails)
    const fenceSegments = Math.min(3, Math.max(2, Math.floor(targetObs / 5)));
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
    // Rocky outcrop elevated platforms (corners or off-center)
    placeElevPatch(Math.max(2, Math.floor(width * 0.25)), 1, 3, 2, 1);
    placeElevPatch(Math.min(width - 5, Math.floor(width * 0.62)), Math.max(2, height - 3), 3, 2, 1);

    const targetObs = Math.max(14, Math.round(totalTiles * (0.205 + rng() * 0.045)));

    // 1 to 2 massive 2x2 thick ancient trees (blocks LoS completely)
    const bigTrees = totalTiles >= 110 ? 2 : 1;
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

    // Fallen logs & exposed roots in lines of 2–3 tiles
    const logLines = Math.max(2, Math.floor(targetObs / 7));
    for (let l = 0; l < logLines && obstacleCount < targetObs; l++) {
      const lx = 2 + Math.floor(rng() * Math.max(1, width - 5));
      const lz = 1 + Math.floor(rng() * Math.max(1, height - 2));
      const horiz = rng() < 0.55;
      const len = rng() < 0.5 ? 2 : 3;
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
  // 3. ESGOTOS DE PRONTERA (~20% density, elongated corridor, water canals + 2-3 tile bridges)
  // ───────────────────────────────────────────────────────────────────────────
  else if (biome === 'prontera_sewers') {
    // Carve a continuous sewer water canal across the central band (vertical cut splitting left/right)
    // linked by 2 narrow stone/wood bridges (2–3 tiles wide) so ground units funnel across bridges
    // while flying & amphibious units (Sapo de Rodda / Sapo de Thara) cross freely!
    const canalX1 = midX;
    const canalCols = width >= 14 ? [canalX1 - 1, canalX1] : [canalX1];

    // Choose 2 bridge spans (each 2 tiles wide; 1 bridge of 3 tiles if height is very tight)
    const bridgeRows = new Set<number>();
    if (height <= 8) {
      const bStart = Math.max(1, midZ - 1);
      bridgeRows.add(bStart);
      bridgeRows.add(bStart + 1);
      bridgeRows.add(Math.min(height - 2, bStart + 2));
    } else {
      const topB = Math.max(1, Math.floor(height * 0.25));
      const botB = Math.min(height - 3, Math.floor(height * 0.68));
      bridgeRows.add(topB);
      bridgeRows.add(topB + 1);
      bridgeRows.add(botB);
      bridgeRows.add(botB + 1);
    }

    for (let z = 0; z < height; z++) {
      for (const cx of canalCols) {
        if (!inBounds(cx, z) || reserved.has(`${cx},${z}`)) continue;
        if (bridgeRows.has(z)) {
          grid[z][cx].obstacle = 'floor';
          grid[z][cx].isBridge = true;
        } else {
          grid[z][cx].obstacle = 'water_canal';
          grid[z][cx].rotation = 0;
        }
      }
    }

    const targetObs = Math.max(10, Math.round(totalTiles * 0.19));

    // Damp masonry pillars lined up symmetrically along the gallery banks
    const leftBankX = Math.max(2, canalCols[0] - 2);
    const rightBankX = Math.min(width - 3, canalCols[canalCols.length - 1] + 2);
    const pillarZSpots = [1, height - 2];
    if (height >= 10) pillarZSpots.push(midZ);

    for (const pz of pillarZSpots) {
      if (obstacleCount < targetObs && rng() < 0.78) {
        placeFullCover(leftBankX, pz, 'sewer_pillar', 0);
      }
      if (obstacleCount < targetObs && rng() < 0.78) {
        placeFullCover(rightBankX, pz, 'sewer_pillar', 0);
      }
    }

    // Iron grates / rubble along top and bottom tunnel walls
    for (let x = 2; x < width - 2 && obstacleCount < targetObs; x += 3) {
      if (canalCols.includes(x)) continue;
      if (rng() < 0.55) placeHalfCover(x, 0, 'hay_bale', 'iron_grate', 22, 0);
      if (rng() < 0.55) placeHalfCover(x, height - 1, 'hay_bale', 'iron_grate', 22, Math.PI);
    }

    // Rotten crates & rusted non-explosive barrels in lanes
    let tries = 0;
    while (obstacleCount < targetObs && tries < targetObs * 12) {
      tries++;
      const x = 2 + Math.floor(rng() * Math.max(1, width - 4));
      const z = 1 + Math.floor(rng() * Math.max(1, height - 2));
      if (!isFree(x, z)) continue;
      // Avoid blocking bridge entrances directly
      if (
        (x === canalCols[0] - 1 || x === canalCols[canalCols.length - 1] + 1) &&
        bridgeRows.has(z)
      ) {
        continue;
      }
      const roll = rng();
      if (roll < 0.45) {
        placeHalfCover(x, z, 'crate', 'rotten_crate', 16, Math.floor(rng() * 4) * (Math.PI / 2));
      } else if (roll < 0.8) {
        placeHalfCover(x, z, 'barrel', 'rusted_barrel', 18, rng() * Math.PI * 2);
      } else {
        placeHalfCover(x, z, 'hay_bale', 'iron_grate', 22, Math.floor(rng() * 2) * (Math.PI / 2));
      }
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

    const targetObs = Math.max(8, Math.round(totalTiles * 0.115));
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

    const densityRatio = isClearing ? 0.14 : isDense ? 0.26 : 0.21;
    const targetObs = Math.max(10, Math.round(totalTiles * densityRatio));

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

    const targetObs = Math.max(12, Math.round(totalTiles * (isBossChamber ? 0.19 : 0.22)));

    if (isTemple) {
      // Carved temple pillars symmetrically lining the grand crypt hall
      const colLeft = Math.max(3, Math.floor(width * 0.3));
      const colRight = Math.min(width - 4, Math.floor(width * 0.68));
      const rowTop = Math.max(1, Math.floor(height * 0.22));
      const rowBot = Math.min(height - 2, Math.floor(height * 0.78));

      placeFullCover(colLeft, rowTop, 'temple_pillar', 0);
      placeFullCover(colLeft, rowBot, 'temple_pillar', 0);
      placeFullCover(colRight, rowTop, 'temple_pillar', 0);
      placeFullCover(colRight, rowBot, 'temple_pillar', 0);

      // Spectral blue & crimson braziers flanking the sanctuary approach
      placeHalfCover(colLeft - 1, Math.max(1, midZ - 2), 'barrel', 'brazier_blue', 22, 0);
      placeHalfCover(colLeft - 1, Math.min(height - 2, midZ + 2), 'barrel', 'brazier_red', 22, 0);
      placeHalfCover(colRight + 1, Math.max(1, midZ - 2), 'barrel', 'brazier_red', 22, 0);
      placeHalfCover(colRight + 1, Math.min(height - 2, midZ + 2), 'barrel', 'brazier_blue', 22, 0);

      // Broken sarcophagi, large ceramic urns & carved low walls
      let tries = 0;
      while (obstacleCount < targetObs && tries < targetObs * 14) {
        tries++;
        const x = 2 + Math.floor(rng() * Math.max(1, width - 4));
        const z = 1 + Math.floor(rng() * Math.max(1, height - 2));
        if (isBossChamber && Math.hypot(x - midX, z - midZ) < 2.2) continue;
        if (!isFree(x, z)) continue;
        const roll = rng();
        if (roll < 0.32) {
          placeHalfCover(x, z, 'crate', 'sarcophagus', 26, Math.floor(rng() * 2) * (Math.PI / 2));
        } else if (roll < 0.62) {
          placeHalfCover(x, z, 'barrel', 'ceramic_urn', 16, rng() * Math.PI * 2);
        } else if (roll < 0.82) {
          placeHalfCover(x, z, 'crate', 'moss_wall', 24, Math.floor(rng() * 2) * (Math.PI / 2));
        } else {
          placeFullCover(x, z, 'temple_pillar', 0);
        }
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
    // Place cobweb/low-fence partial cover rings around opposite sabotage objective points
    const anchors: GridCoord[] = [
      { x: Math.min(width - 3, Math.max(4, Math.floor(width * 0.72))), z: Math.max(1, Math.floor(height * 0.22)) },
      { x: Math.min(width - 3, Math.max(4, Math.floor(width * 0.8))), z: midZ },
      { x: Math.min(width - 3, Math.max(4, Math.floor(width * 0.72))), z: Math.min(height - 2, Math.floor(height * 0.78)) },
    ];
    for (const a of anchors) {
      const ringOffsets = [
        [-1, 0],
        [0, -1],
        [0, 1],
      ];
      for (const [dx, dz] of ringOffsets) {
        const tx = a.x + dx;
        const tz = a.z + dz;
        if (isFree(tx, tz) && rng() < 0.72) {
          placeHalfCover(tx, tz, 'hay_bale', 'cobweb_fence', 16, rng() * Math.PI * 2);
        }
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

  return grid;
}
