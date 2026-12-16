import * as THREE from 'three';
import { ArenaBiome, TilePropVariant } from '../game/types';
import { ProceduralTextures } from './textures';

function makeStd(
  color: number,
  roughness = 0.78,
  metalness = 0.08,
  extra?: Partial<THREE.MeshStandardMaterialParameters>,
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness,
    ...extra,
  });
}

function addShadowMesh(
  group: THREE.Group,
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  x: number,
  y: number,
  z: number,
  rx = 0,
  ry = 0,
  rz = 0,
): THREE.Mesh {
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(x, y, z);
  mesh.rotation.set(rx, ry, rz);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  return mesh;
}

/**
 * Narrow stone/wooden plank bridge deck spanning a sewer water canal tile (walkable by all units).
 */
export function buildSewerBridgeMesh(textures: ProceduralTextures): THREE.Group {
  const g = new THREE.Group();
  const woodMat = makeStd(0x8d6e4c, 0.84, 0.06, { map: textures.wagonWood });
  const stoneTrimMat = makeStd(0x52525b, 0.88, 0.08, { map: textures.mossyStone });
  const ironMat = makeStd(0x334155, 0.45, 0.72);

  // Main deck raised slightly above floor seam
  addShadowMesh(g, new THREE.BoxGeometry(0.98, 0.09, 0.94), woodMat, 0, 0.035, 0);

  // Transverse weathered planks
  for (let i = -2; i <= 2; i++) {
    addShadowMesh(g, new THREE.BoxGeometry(0.15, 0.035, 0.9), woodMat, i * 0.19, 0.085, 0);
  }

  // Low stone/iron curb rails on top & bottom edges of bridge
  addShadowMesh(g, new THREE.BoxGeometry(0.96, 0.12, 0.09), stoneTrimMat, 0, 0.11, -0.44);
  addShadowMesh(g, new THREE.BoxGeometry(0.96, 0.12, 0.09), stoneTrimMat, 0, 0.11, 0.44);
  addShadowMesh(g, new THREE.BoxGeometry(0.1, 0.16, 0.11), ironMat, -0.4, 0.14, -0.44);
  addShadowMesh(g, new THREE.BoxGeometry(0.1, 0.16, 0.11), ironMat, 0.4, 0.14, 0.44);

  return g;
}

export interface OrthogonalNeighbors {
  n: boolean;
  s: boolean;
  e: boolean;
  w: boolean;
}

/**
 * Recessed brick canal banks framing a sewer dirty-water channel tile.
 * Only renders stone ledges on edges adjacent to dry ground so T-junction canals flow seamlessly.
 */
export function buildSewerCanalRimMesh(
  textures: ProceduralTextures,
  bankSides: OrthogonalNeighbors = { n: false, s: false, e: true, w: true },
): THREE.Group {
  const g = new THREE.Group();
  const bankMat = makeStd(0x475569, 0.86, 0.1, { map: textures.mossyStone });
  const scumMat = makeStd(0x4d7c0f, 0.35, 0.08, {
    emissive: 0x1a2e05,
    emissiveIntensity: 0.22,
  });

  if (bankSides.w) {
    addShadowMesh(g, new THREE.BoxGeometry(0.08, 0.12, 0.98), bankMat, -0.46, 0.02, 0);
  }
  if (bankSides.e) {
    addShadowMesh(g, new THREE.BoxGeometry(0.08, 0.12, 0.98), bankMat, 0.46, 0.02, 0);
  }
  if (bankSides.n) {
    addShadowMesh(g, new THREE.BoxGeometry(0.98, 0.12, 0.08), bankMat, 0, 0.02, -0.46);
  }
  if (bankSides.s) {
    addShadowMesh(g, new THREE.BoxGeometry(0.98, 0.12, 0.08), bankMat, 0, 0.02, 0.46);
  }

  // Subtle floating algae / moss tuft on water surface
  addShadowMesh(g, new THREE.CylinderGeometry(0.12, 0.14, 0.015, 7), scumMat, -0.14, 0.01, 0.18);
  addShadowMesh(g, new THREE.CylinderGeometry(0.08, 0.1, 0.015, 6), scumMat, 0.16, 0.01, -0.14);

  return g;
}

export function buildThematicPropMesh(
  variant: TilePropVariant,
  textures: ProceduralTextures,
  biome: ArenaBiome,
  wallNeighbors?: OrthogonalNeighbors,
  accentTorch = false,
): THREE.Group {
  const g = new THREE.Group();

  switch (variant) {
    // ── 1. PRADO DE PRONTERA ────────────────────────────────────────────────
    case 'bush': {
      const darkLeaf = makeStd(0x2e6b27, 0.88, 0.02);
      const midLeaf = makeStd(0x4d8c31, 0.84, 0.02);
      const brightLeaf = makeStd(0x65a30d, 0.82, 0.02);
      const flower = makeStd(0xfef08a, 0.65, 0.02, { emissive: 0xca8a04, emissiveIntensity: 0.15 });
      addShadowMesh(g, new THREE.DodecahedronGeometry(0.32, 1), darkLeaf, 0, 0.24, 0);
      addShadowMesh(g, new THREE.DodecahedronGeometry(0.24, 1), midLeaf, -0.2, 0.22, 0.12);
      addShadowMesh(g, new THREE.DodecahedronGeometry(0.25, 1), midLeaf, 0.2, 0.24, -0.1);
      addShadowMesh(g, new THREE.DodecahedronGeometry(0.21, 1), brightLeaf, 0.04, 0.42, 0.05);
      addShadowMesh(g, new THREE.SphereGeometry(0.045, 6, 6), flower, -0.14, 0.39, 0.18);
      addShadowMesh(g, new THREE.SphereGeometry(0.04, 6, 6), flower, 0.18, 0.38, -0.02);
      return g;
    }

    case 'fence': {
      const wood = makeStd(0x9a6b3f, 0.85, 0.04, { map: textures.wagonWood });
      const darkWood = makeStd(0x6b4423, 0.88, 0.04, { map: textures.barkWood });
      // Two sturdy posts + two horizontal rustic fence rails + diagonal brace
      addShadowMesh(g, new THREE.BoxGeometry(0.13, 0.68, 0.13), darkWood, -0.36, 0.34, 0);
      addShadowMesh(g, new THREE.BoxGeometry(0.13, 0.68, 0.13), darkWood, 0.36, 0.34, 0);
      addShadowMesh(g, new THREE.BoxGeometry(0.96, 0.1, 0.07), wood, 0, 0.52, 0);
      addShadowMesh(g, new THREE.BoxGeometry(0.96, 0.1, 0.07), wood, 0, 0.26, 0);
      addShadowMesh(g, new THREE.BoxGeometry(0.54, 0.07, 0.06), wood, 0, 0.39, 0.04, 0, 0, 0.42);
      return g;
    }

    case 'stump': {
      const bark = makeStd(0x5c3d24, 0.9, 0.03, { map: textures.barkWood });
      const topWood = makeStd(0xd6b07c, 0.78, 0.02);
      const moss = makeStd(0x4d7c0f, 0.88, 0.02);
      const cap = makeStd(0xef4444, 0.6, 0.05);
      addShadowMesh(g, new THREE.CylinderGeometry(0.27, 0.36, 0.42, 9), bark, 0, 0.21, 0);
      addShadowMesh(g, new THREE.CylinderGeometry(0.25, 0.25, 0.03, 9), topWood, 0, 0.42, 0);
      // Root buttresses
      addShadowMesh(g, new THREE.BoxGeometry(0.18, 0.16, 0.12), bark, 0.28, 0.08, 0.1, 0, 0.4, -0.35);
      addShadowMesh(g, new THREE.BoxGeometry(0.18, 0.14, 0.12), bark, -0.26, 0.07, -0.14, 0, -0.6, 0.35);
      addShadowMesh(g, new THREE.DodecahedronGeometry(0.12, 0), moss, -0.22, 0.14, 0.18);
      addShadowMesh(g, new THREE.ConeGeometry(0.06, 0.06, 7), cap, 0.26, 0.14, -0.18);
      return g;
    }

    case 'rock_low': {
      const rock1 = makeStd(0x78716c, 0.88, 0.06, { map: textures.mossyStone });
      const rock2 = makeStd(0x57534e, 0.9, 0.05);
      addShadowMesh(g, new THREE.DodecahedronGeometry(0.34, 0), rock1, -0.06, 0.22, 0.04, 0.2, 0.5, 0.1);
      addShadowMesh(g, new THREE.DodecahedronGeometry(0.22, 0), rock2, 0.22, 0.15, -0.12, -0.3, 1.1, 0.2);
      addShadowMesh(g, new THREE.DodecahedronGeometry(0.16, 0), rock1, -0.22, 0.12, -0.18, 0.4, 0.2, 0.3);
      return g;
    }

    // ── 2. MATA FECHADA E ENCOSTAS ──────────────────────────────────────────
    case 'tree_thick': {
      const bark = makeStd(0x4a301c, 0.92, 0.02, { map: textures.barkWood });
      const leafDeep = makeStd(0x164a24, 0.86, 0.02);
      const leafMid = makeStd(0x216430, 0.84, 0.02);
      const leafTop = makeStd(0x36803d, 0.82, 0.02);
      addShadowMesh(g, new THREE.CylinderGeometry(0.24, 0.34, 1.35, 9), bark, 0, 0.675, 0);
      addShadowMesh(g, new THREE.DodecahedronGeometry(0.54, 1), leafDeep, 0, 1.48, 0);
      addShadowMesh(g, new THREE.DodecahedronGeometry(0.42, 1), leafMid, -0.24, 1.66, 0.16);
      addShadowMesh(g, new THREE.DodecahedronGeometry(0.4, 1), leafMid, 0.26, 1.62, -0.14);
      addShadowMesh(g, new THREE.DodecahedronGeometry(0.36, 1), leafTop, 0.02, 1.92, 0.02);
      return g;
    }

    case 'tree_2x2_origin': {
      // Colossal 2x2 broadleaf trunk centered across the 2x2 footprint (offset handled by TacticalSceneManager)
      const bark = makeStd(0x3e2615, 0.92, 0.02, { map: textures.barkWood });
      const leafDeep = makeStd(0x143d1f, 0.88, 0.02);
      const leafMid = makeStd(0x1f5c2d, 0.84, 0.02);
      const leafTop = makeStd(0x2f7a38, 0.82, 0.02);
      addShadowMesh(g, new THREE.CylinderGeometry(0.56, 0.78, 1.85, 11), bark, 0, 0.925, 0);
      // 4 spreading buttress roots
      for (let i = 0; i < 4; i++) {
        const ang = (i * Math.PI) / 2 + Math.PI / 4;
        addShadowMesh(
          g,
          new THREE.BoxGeometry(0.28, 0.42, 0.56),
          bark,
          Math.cos(ang) * 0.62,
          0.18,
          Math.sin(ang) * 0.62,
          0,
          -ang + Math.PI / 2,
          0,
        );
      }
      // Broad layered canopy
      addShadowMesh(g, new THREE.DodecahedronGeometry(0.95, 1), leafDeep, 0, 2.05, 0);
      addShadowMesh(g, new THREE.DodecahedronGeometry(0.72, 1), leafMid, -0.58, 2.15, 0.35);
      addShadowMesh(g, new THREE.DodecahedronGeometry(0.72, 1), leafMid, 0.56, 2.12, -0.35);
      addShadowMesh(g, new THREE.DodecahedronGeometry(0.68, 1), leafMid, 0.38, 2.2, 0.52);
      addShadowMesh(g, new THREE.DodecahedronGeometry(0.65, 1), leafTop, -0.15, 2.55, -0.15);
      return g;
    }

    case 'tree_2x2_part': {
      // Ground root & moss accent marking the secondary tiles of the 2x2 ancient tree
      const bark = makeStd(0x4a301c, 0.92, 0.02, { map: textures.barkWood });
      const moss = makeStd(0x2e5e26, 0.88, 0.02);
      addShadowMesh(g, new THREE.BoxGeometry(0.45, 0.14, 0.18), bark, 0, 0.07, 0, 0, 0.6, 0);
      addShadowMesh(g, new THREE.DodecahedronGeometry(0.18, 0), moss, 0.16, 0.09, -0.12);
      return g;
    }

    case 'fallen_log': {
      const bark = makeStd(0x52341e, 0.9, 0.03, { map: textures.barkWood });
      const cutEnd = makeStd(0xc9a372, 0.8, 0.02);
      const moss = makeStd(0x4d7c0f, 0.86, 0.02);
      addShadowMesh(g, new THREE.CylinderGeometry(0.21, 0.24, 0.94, 9), bark, 0, 0.22, 0, 0, 0, Math.PI / 2);
      addShadowMesh(g, new THREE.CylinderGeometry(0.19, 0.19, 0.02, 9), cutEnd, 0.47, 0.22, 0, 0, 0, Math.PI / 2);
      addShadowMesh(g, new THREE.CylinderGeometry(0.07, 0.09, 0.28, 6), bark, -0.18, 0.34, 0.14, 0.5, 0.3, 0.4);
      addShadowMesh(g, new THREE.DodecahedronGeometry(0.13, 0), moss, 0.12, 0.39, -0.04);
      return g;
    }

    // ── 3. ESGOTOS DE PRONTERA ──────────────────────────────────────────────
    case 'sewer_pillar': {
      const brick = makeStd(0x525a64, 0.88, 0.1, { map: textures.mossyStone });
      const cap = makeStd(0x3f4752, 0.82, 0.14);
      const iron = makeStd(0x1f2937, 0.45, 0.78);
      const flame = makeStd(0xf97316, 0.35, 0.0, { emissive: 0xf59e0b, emissiveIntensity: 1.5 });
      // Base + damp brick shaft + corbel cap
      addShadowMesh(g, new THREE.BoxGeometry(0.76, 0.22, 0.76), cap, 0, 0.11, 0);
      addShadowMesh(g, new THREE.BoxGeometry(0.62, 1.52, 0.62), brick, 0, 0.98, 0);
      addShadowMesh(g, new THREE.BoxGeometry(0.78, 0.18, 0.78), cap, 0, 1.82, 0);
      // Mounted wall torch on side
      addShadowMesh(g, new THREE.BoxGeometry(0.08, 0.08, 0.24), iron, 0, 1.18, 0.38);
      addShadowMesh(g, new THREE.CylinderGeometry(0.035, 0.025, 0.32, 6), iron, 0, 1.32, 0.48, 0.22, 0, 0);
      addShadowMesh(g, new THREE.ConeGeometry(0.09, 0.22, 7), flame, 0, 1.52, 0.52);
      return g;
    }

    case 'sewer_wall': {
      // Medium-high (~1.08u) cut-away damp brick masonry wall with seamless orthogonal joins
      const nb = wallNeighbors ?? { n: false, s: false, e: false, w: false };
      const brick = makeStd(0x525b66, 0.88, 0.08, { map: textures.mossyStone });
      const plinth = makeStd(0x3a424d, 0.9, 0.1, { map: textures.stoneWall });
      const coping = makeStd(0x2d3540, 0.76, 0.16);
      const cutFill = makeStd(0x1e252e, 0.92, 0.06);
      const moss = makeStd(0x3f6212, 0.92, 0.02);

      // Central wall core (matches sewer_pillar width so walls & pillars join cleanly)
      addShadowMesh(g, new THREE.BoxGeometry(0.72, 0.18, 0.72), plinth, 0, 0.09, 0);
      addShadowMesh(g, new THREE.BoxGeometry(0.62, 0.78, 0.62), brick, 0, 0.57, 0);
      addShadowMesh(g, new THREE.BoxGeometry(0.7, 0.11, 0.7), coping, 0, 1.015, 0);
      addShadowMesh(g, new THREE.BoxGeometry(0.54, 0.025, 0.54), cutFill, 0, 1.078, 0);

      // Seamless orthogonal arm connectors extending cleanly to tile edges (±0.50)
      if (nb.n) {
        addShadowMesh(g, new THREE.BoxGeometry(0.72, 0.18, 0.2), plinth, 0, 0.09, -0.4);
        addShadowMesh(g, new THREE.BoxGeometry(0.62, 0.78, 0.22), brick, 0, 0.57, -0.39);
        addShadowMesh(g, new THREE.BoxGeometry(0.7, 0.11, 0.22), coping, 0, 1.015, -0.39);
        addShadowMesh(g, new THREE.BoxGeometry(0.54, 0.025, 0.24), cutFill, 0, 1.078, -0.38);
      }
      if (nb.s) {
        addShadowMesh(g, new THREE.BoxGeometry(0.72, 0.18, 0.2), plinth, 0, 0.09, 0.4);
        addShadowMesh(g, new THREE.BoxGeometry(0.62, 0.78, 0.22), brick, 0, 0.57, 0.39);
        addShadowMesh(g, new THREE.BoxGeometry(0.7, 0.11, 0.22), coping, 0, 1.015, 0.39);
        addShadowMesh(g, new THREE.BoxGeometry(0.54, 0.025, 0.24), cutFill, 0, 1.078, 0.38);
      }
      if (nb.e) {
        addShadowMesh(g, new THREE.BoxGeometry(0.2, 0.18, 0.72), plinth, 0.4, 0.09, 0);
        addShadowMesh(g, new THREE.BoxGeometry(0.22, 0.78, 0.62), brick, 0.39, 0.57, 0);
        addShadowMesh(g, new THREE.BoxGeometry(0.22, 0.11, 0.7), coping, 0.39, 1.015, 0);
        addShadowMesh(g, new THREE.BoxGeometry(0.24, 0.025, 0.54), cutFill, 0.38, 1.078, 0);
      }
      if (nb.w) {
        addShadowMesh(g, new THREE.BoxGeometry(0.2, 0.18, 0.72), plinth, -0.4, 0.09, 0);
        addShadowMesh(g, new THREE.BoxGeometry(0.22, 0.78, 0.62), brick, -0.39, 0.57, 0);
        addShadowMesh(g, new THREE.BoxGeometry(0.22, 0.11, 0.7), coping, -0.39, 1.015, 0);
        addShadowMesh(g, new THREE.BoxGeometry(0.24, 0.025, 0.54), cutFill, -0.38, 1.078, 0);
      }

      // Subtle damp moss tufts tucked against exposed wall base
      if (!nb.s) {
        addShadowMesh(g, new THREE.DodecahedronGeometry(0.085, 0), moss, -0.22, 0.08, 0.36);
      } else if (!nb.e) {
        addShadowMesh(g, new THREE.DodecahedronGeometry(0.085, 0), moss, 0.36, 0.08, 0.2);
      }

      // Optional wrought-iron wall torch on an open camera-facing side
      if (accentTorch) {
        const iron = makeStd(0x1f2937, 0.42, 0.78);
        const flame = makeStd(0xf97316, 0.3, 0.0, { emissive: 0xf59e0b, emissiveIntensity: 1.45 });
        if (!nb.s) {
          addShadowMesh(g, new THREE.BoxGeometry(0.07, 0.07, 0.18), iron, 0, 0.72, 0.36);
          addShadowMesh(g, new THREE.CylinderGeometry(0.028, 0.02, 0.22, 6), iron, 0, 0.81, 0.43, 0.24, 0, 0);
          addShadowMesh(g, new THREE.ConeGeometry(0.065, 0.16, 7), flame, 0, 0.95, 0.46);
        } else if (!nb.e) {
          addShadowMesh(g, new THREE.BoxGeometry(0.18, 0.07, 0.07), iron, 0.36, 0.72, 0);
          addShadowMesh(g, new THREE.CylinderGeometry(0.028, 0.02, 0.22, 6), iron, 0.43, 0.81, 0, 0, 0, -0.24);
          addShadowMesh(g, new THREE.ConeGeometry(0.065, 0.16, 7), flame, 0.46, 0.95, 0);
        } else if (!nb.w) {
          addShadowMesh(g, new THREE.BoxGeometry(0.18, 0.07, 0.07), iron, -0.36, 0.72, 0);
          addShadowMesh(g, new THREE.CylinderGeometry(0.028, 0.02, 0.22, 6), iron, -0.43, 0.81, 0, 0, 0, 0.24);
          addShadowMesh(g, new THREE.ConeGeometry(0.065, 0.16, 7), flame, -0.46, 0.95, 0);
        }
      }

      return g;
    }

    case 'rotten_crate': {
      const wood = makeStd(0x5c4a38, 0.92, 0.04, { map: textures.wagonWood });
      const mold = makeStd(0x3f6212, 0.9, 0.02);
      addShadowMesh(g, new THREE.BoxGeometry(0.68, 0.54, 0.68), wood, 0, 0.27, 0, 0, 0.08, 0.04);
      addShadowMesh(g, new THREE.BoxGeometry(0.72, 0.08, 0.72), wood, 0.02, 0.54, -0.02, 0.06, -0.1, 0);
      addShadowMesh(g, new THREE.DodecahedronGeometry(0.12, 0), mold, -0.26, 0.14, 0.28);
      return g;
    }

    case 'rusted_barrel': {
      const rustWood = makeStd(0x614332, 0.85, 0.14, { map: textures.barrelWood });
      const rustBand = makeStd(0x7c2d12, 0.58, 0.62);
      addShadowMesh(g, new THREE.CylinderGeometry(0.28, 0.27, 0.66, 12), rustWood, 0, 0.33, 0);
      addShadowMesh(g, new THREE.TorusGeometry(0.285, 0.024, 6, 14), rustBand, 0, 0.16, 0, Math.PI / 2, 0, 0);
      addShadowMesh(g, new THREE.TorusGeometry(0.285, 0.024, 6, 14), rustBand, 0, 0.5, 0, Math.PI / 2, 0, 0);
      return g;
    }

    case 'iron_grate': {
      const iron = makeStd(0x374151, 0.52, 0.74);
      const rubble = makeStd(0x57534e, 0.9, 0.06, { map: textures.mossyStone });
      addShadowMesh(g, new THREE.BoxGeometry(0.86, 0.08, 0.08), iron, 0, 0.62, 0);
      addShadowMesh(g, new THREE.BoxGeometry(0.86, 0.08, 0.08), iron, 0, 0.12, 0);
      for (let i = -3; i <= 3; i++) {
        addShadowMesh(g, new THREE.CylinderGeometry(0.028, 0.028, 0.56, 6), iron, i * 0.12, 0.37, 0);
      }
      addShadowMesh(g, new THREE.DodecahedronGeometry(0.18, 0), rubble, -0.24, 0.14, 0.18);
      addShadowMesh(g, new THREE.DodecahedronGeometry(0.15, 0), rubble, 0.22, 0.12, -0.16);
      return g;
    }

    // ── 4. ARENA DO CLÍMAX (ANGELING SANTUÁRIO / DEVILING PROFANADO) ───────
    case 'broken_marble_pillar': {
      const isDark = biome === 'climax_profane';
      const marble = makeStd(isDark ? 0x3b3348 : 0xe7e2d5, isDark ? 0.64 : 0.46, isDark ? 0.22 : 0.12);
      const trim = makeStd(isDark ? 0x9333ea : 0xd4af37, 0.38, 0.68, {
        emissive: isDark ? 0x581c87 : 0x78350f,
        emissiveIntensity: isDark ? 0.35 : 0.12,
      });
      // Pedestal + fluted broken column + fallen fragment at base
      addShadowMesh(g, new THREE.BoxGeometry(0.8, 0.24, 0.8), marble, 0, 0.12, 0);
      addShadowMesh(g, new THREE.BoxGeometry(0.72, 0.08, 0.72), trim, 0, 0.28, 0);
      addShadowMesh(g, new THREE.CylinderGeometry(0.28, 0.32, 1.38, 12), marble, 0, 1.0, 0);
      // Angled broken crown shard
      addShadowMesh(g, new THREE.CylinderGeometry(0.18, 0.27, 0.34, 9), marble, -0.04, 1.78, 0.02, 0.18, 0.4, -0.22);
      // Fallen marble drum beside base
      addShadowMesh(g, new THREE.CylinderGeometry(0.18, 0.18, 0.34, 10), marble, 0.32, 0.18, 0.26, Math.PI / 2, 0.4, 0.5);
      return g;
    }

    case 'brazier_holy':
    case 'brazier_dark':
    case 'brazier_blue':
    case 'brazier_red': {
      const isHoly = variant === 'brazier_holy';
      const isDark = variant === 'brazier_dark';
      const isBlue = variant === 'brazier_blue';
      const standColor = isHoly ? 0xd6d3c9 : isDark ? 0x27272a : 0x44403c;
      const bowlColor = isHoly ? 0xc29b38 : isDark ? 0x3f2e4d : 0x52525b;
      const flameHex = isHoly ? 0xfef08a : isDark ? 0xc084fc : isBlue ? 0x38bdf8 : 0xf87171;
      const emissiveHex = isHoly ? 0xf59e0b : isDark ? 0x9333ea : isBlue ? 0x0284c7 : 0xdc2626;

      const stand = makeStd(standColor, 0.72, 0.28);
      const bowl = makeStd(bowlColor, 0.42, 0.65);
      const flame = makeStd(flameHex, 0.25, 0.0, {
        emissive: emissiveHex,
        emissiveIntensity: 1.7,
      });

      addShadowMesh(g, new THREE.CylinderGeometry(0.26, 0.34, 0.18, 8), stand, 0, 0.09, 0);
      addShadowMesh(g, new THREE.CylinderGeometry(0.12, 0.18, 0.44, 8), stand, 0, 0.38, 0);
      addShadowMesh(g, new THREE.CylinderGeometry(0.32, 0.18, 0.2, 10), bowl, 0, 0.66, 0);
      addShadowMesh(g, new THREE.ConeGeometry(0.18, 0.36, 7), flame, 0, 0.9, 0);
      addShadowMesh(g, new THREE.ConeGeometry(0.1, 0.22, 6), flame, 0.08, 0.84, 0.06, 0.15, 0, -0.15);
      return g;
    }

    case 'low_statue': {
      const isDark = biome === 'climax_profane';
      const stone = makeStd(isDark ? 0x4c445c : 0xd6d0c4, 0.68, 0.12);
      addShadowMesh(g, new THREE.BoxGeometry(0.68, 0.28, 0.68), stone, 0, 0.14, 0);
      addShadowMesh(g, new THREE.CylinderGeometry(0.18, 0.24, 0.42, 8), stone, 0, 0.49, 0);
      addShadowMesh(g, new THREE.SphereGeometry(0.14, 8, 8), stone, 0, 0.78, 0);
      // Small carved wings
      addShadowMesh(g, new THREE.BoxGeometry(0.08, 0.28, 0.22), stone, -0.22, 0.58, -0.06, 0.1, -0.3, 0.35);
      addShadowMesh(g, new THREE.BoxGeometry(0.08, 0.28, 0.22), stone, 0.22, 0.58, -0.06, 0.1, 0.3, -0.35);
      return g;
    }

    // ── 5. CAMPOS DE PAYON & CLAREIRA ANCESTRAL ─────────────────────────────
    case 'bamboo': {
      const stalk = makeStd(0x4d8b31, 0.58, 0.06);
      const node = makeStd(0xa3c962, 0.64, 0.04);
      const leaf = makeStd(0x2f6b23, 0.82, 0.02);
      const offsets: Array<[number, number, number, number]> = [
        [-0.18, -0.12, 1.95, 0.05],
        [0.16, -0.16, 1.78, -0.06],
        [0.02, 0.04, 2.15, 0.03],
        [-0.2, 0.18, 1.62, -0.08],
        [0.2, 0.14, 1.88, 0.07],
      ];
      for (const [bx, bz, h, tilt] of offsets) {
        addShadowMesh(g, new THREE.CylinderGeometry(0.052, 0.062, h, 7), stalk, bx, h / 2, bz, tilt, 0, -tilt);
        addShadowMesh(g, new THREE.TorusGeometry(0.06, 0.012, 5, 8), node, bx, h * 0.35, bz, Math.PI / 2, 0, 0);
        addShadowMesh(g, new THREE.TorusGeometry(0.056, 0.012, 5, 8), node, bx, h * 0.68, bz, Math.PI / 2, 0, 0);
        addShadowMesh(g, new THREE.ConeGeometry(0.24, 0.42, 6), leaf, bx, h - 0.1, bz);
      }
      return g;
    }

    case 'pine_tree': {
      const trunk = makeStd(0x6b3e26, 0.88, 0.03, { map: textures.barkWood });
      const needle1 = makeStd(0x1b4d30, 0.86, 0.02);
      const needle2 = makeStd(0x26633d, 0.84, 0.02);
      // Twisted mountain pine trunk + horizontal bonsai-like needle pads
      addShadowMesh(g, new THREE.CylinderGeometry(0.14, 0.24, 1.0, 8), trunk, -0.05, 0.5, 0, 0, 0, -0.14);
      addShadowMesh(g, new THREE.CylinderGeometry(0.11, 0.14, 0.72, 8), trunk, 0.06, 1.24, 0.04, 0.1, 0, 0.18);
      addShadowMesh(g, new THREE.CylinderGeometry(0.56, 0.62, 0.22, 8), needle1, -0.18, 1.18, 0.1);
      addShadowMesh(g, new THREE.CylinderGeometry(0.52, 0.58, 0.22, 8), needle2, 0.22, 1.48, -0.08);
      addShadowMesh(g, new THREE.CylinderGeometry(0.38, 0.46, 0.2, 8), needle2, 0.02, 1.76, 0.02);
      return g;
    }

    case 'stone_lantern': {
      // Oriental Toro stone lantern
      const stone = makeStd(0x9ca3af, 0.86, 0.06, { map: textures.mossyStone });
      const glow = makeStd(0xfef08a, 0.3, 0.0, { emissive: 0xf59e0b, emissiveIntensity: 1.35 });
      addShadowMesh(g, new THREE.CylinderGeometry(0.24, 0.32, 0.14, 6), stone, 0, 0.07, 0);
      addShadowMesh(g, new THREE.CylinderGeometry(0.1, 0.12, 0.34, 6), stone, 0, 0.31, 0);
      addShadowMesh(g, new THREE.BoxGeometry(0.28, 0.24, 0.28), glow, 0, 0.58, 0);
      // Lantern corner ribs
      addShadowMesh(g, new THREE.BoxGeometry(0.32, 0.06, 0.32), stone, 0, 0.47, 0);
      // Curved pagoda cap roof + lotus finial
      addShadowMesh(g, new THREE.ConeGeometry(0.38, 0.2, 6), stone, 0, 0.78, 0);
      addShadowMesh(g, new THREE.SphereGeometry(0.06, 7, 7), stone, 0, 0.91, 0);
      return g;
    }

    case 'wood_marker': {
      const wood = makeStd(0x7c4a26, 0.85, 0.04, { map: textures.wagonWood });
      const lacquer = makeStd(0x991b1b, 0.52, 0.12);
      const paper = makeStd(0xfef3c7, 0.78, 0.02);
      addShadowMesh(g, new THREE.BoxGeometry(0.15, 0.82, 0.15), wood, 0, 0.41, 0);
      addShadowMesh(g, new THREE.BoxGeometry(0.46, 0.08, 0.2), lacquer, 0, 0.82, 0);
      addShadowMesh(g, new THREE.BoxGeometry(0.32, 0.18, 0.04), paper, 0, 0.56, 0.09);
      return g;
    }

    case 'moss_wall': {
      const stone = makeStd(0x6b7280, 0.88, 0.06, { map: textures.mossyStone });
      const moss = makeStd(0x3f7d20, 0.88, 0.02);
      addShadowMesh(g, new THREE.BoxGeometry(0.92, 0.46, 0.38), stone, 0, 0.23, 0);
      addShadowMesh(g, new THREE.BoxGeometry(0.96, 0.08, 0.42), stone, 0, 0.49, 0);
      addShadowMesh(g, new THREE.DodecahedronGeometry(0.14, 0), moss, -0.26, 0.53, 0.04);
      addShadowMesh(g, new THREE.DodecahedronGeometry(0.12, 0), moss, 0.22, 0.52, -0.05);
      return g;
    }

    case 'fern_bush': {
      const fernDark = makeStd(0x1f6428, 0.84, 0.02);
      const fernBright = makeStd(0x4d9a34, 0.82, 0.02);
      for (let i = 0; i < 7; i++) {
        const ang = (i * Math.PI * 2) / 7;
        addShadowMesh(
          g,
          new THREE.BoxGeometry(0.14, 0.03, 0.46),
          i % 2 === 0 ? fernDark : fernBright,
          Math.cos(ang) * 0.22,
          0.22 + (i % 2) * 0.08,
          Math.sin(ang) * 0.22,
          0.45,
          -ang + Math.PI / 2,
          0,
        );
      }
      addShadowMesh(g, new THREE.DodecahedronGeometry(0.16, 0), fernDark, 0, 0.14, 0);
      return g;
    }

    // ── 6. CAVERNA & TEMPLO DE PAYON ────────────────────────────────────────
    case 'stalagmite': {
      const rock = makeStd(0x52606d, 0.84, 0.14, { map: textures.stoneWall });
      const rockLight = makeStd(0x708090, 0.78, 0.16);
      addShadowMesh(g, new THREE.ConeGeometry(0.32, 1.72, 7), rock, 0, 0.86, 0);
      addShadowMesh(g, new THREE.ConeGeometry(0.2, 1.05, 6), rockLight, -0.22, 0.52, 0.15, 0.08, 0.4, 0.12);
      addShadowMesh(g, new THREE.ConeGeometry(0.17, 0.84, 6), rock, 0.24, 0.42, -0.14, -0.08, 0.2, -0.12);
      return g;
    }

    case 'temple_pillar': {
      const stone = makeStd(0x4b5563, 0.78, 0.12, { map: textures.stoneWall });
      const vermilion = makeStd(0x7f1d1d, 0.64, 0.16);
      const gold = makeStd(0xb48a3e, 0.36, 0.72);
      const banner = makeStd(0x991b1b, 0.86, 0.04);
      addShadowMesh(g, new THREE.BoxGeometry(0.76, 0.24, 0.76), stone, 0, 0.12, 0);
      addShadowMesh(g, new THREE.CylinderGeometry(0.26, 0.29, 1.56, 10), vermilion, 0, 1.02, 0);
      addShadowMesh(g, new THREE.TorusGeometry(0.28, 0.032, 6, 12), gold, 0, 0.38, 0, Math.PI / 2, 0, 0);
      addShadowMesh(g, new THREE.TorusGeometry(0.27, 0.032, 6, 12), gold, 0, 1.66, 0, Math.PI / 2, 0, 0);
      addShadowMesh(g, new THREE.BoxGeometry(0.78, 0.18, 0.78), stone, 0, 1.88, 0);
      // Torn oriental tapestry strip hanging down one face
      addShadowMesh(g, new THREE.BoxGeometry(0.22, 0.78, 0.03), banner, 0, 1.15, 0.29);
      return g;
    }

    case 'temple_wall': {
      // Medium-high (~1.12u) cut-away carved Payon Temple & Crypt wall with vermilion/bronze frieze
      const nb = wallNeighbors ?? { n: false, s: false, e: false, w: false };
      const stone = makeStd(0x525866, 0.84, 0.1, { map: textures.stoneWall });
      const plinth = makeStd(0x363b47, 0.86, 0.14);
      const vermilion = makeStd(0x882424, 0.72, 0.08);
      const bronze = makeStd(0xc49a45, 0.36, 0.76);
      const coping = makeStd(0x282d38, 0.72, 0.18);
      const cutFill = makeStd(0x1b1f29, 0.92, 0.05);

      // Core carved stone wall + stepped granite plinth + vermilion/bronze frieze + beveled cut cap
      addShadowMesh(g, new THREE.BoxGeometry(0.74, 0.2, 0.74), plinth, 0, 0.1, 0);
      addShadowMesh(g, new THREE.BoxGeometry(0.62, 0.78, 0.62), stone, 0, 0.59, 0);
      addShadowMesh(g, new THREE.BoxGeometry(0.65, 0.14, 0.65), vermilion, 0, 0.74, 0);
      addShadowMesh(g, new THREE.BoxGeometry(0.67, 0.035, 0.67), bronze, 0, 0.82, 0);
      addShadowMesh(g, new THREE.BoxGeometry(0.74, 0.12, 0.74), coping, 0, 1.04, 0);
      addShadowMesh(g, new THREE.BoxGeometry(0.56, 0.025, 0.56), cutFill, 0, 1.108, 0);

      // Seamless orthogonal arm connectors extending cleanly to tile edges (±0.50)
      if (nb.n) {
        addShadowMesh(g, new THREE.BoxGeometry(0.74, 0.2, 0.2), plinth, 0, 0.1, -0.4);
        addShadowMesh(g, new THREE.BoxGeometry(0.62, 0.78, 0.22), stone, 0, 0.59, -0.39);
        addShadowMesh(g, new THREE.BoxGeometry(0.65, 0.14, 0.22), vermilion, 0, 0.74, -0.39);
        addShadowMesh(g, new THREE.BoxGeometry(0.67, 0.035, 0.22), bronze, 0, 0.82, -0.39);
        addShadowMesh(g, new THREE.BoxGeometry(0.74, 0.12, 0.22), coping, 0, 1.04, -0.39);
        addShadowMesh(g, new THREE.BoxGeometry(0.56, 0.025, 0.24), cutFill, 0, 1.108, -0.38);
      }
      if (nb.s) {
        addShadowMesh(g, new THREE.BoxGeometry(0.74, 0.2, 0.2), plinth, 0, 0.1, 0.4);
        addShadowMesh(g, new THREE.BoxGeometry(0.62, 0.78, 0.22), stone, 0, 0.59, 0.39);
        addShadowMesh(g, new THREE.BoxGeometry(0.65, 0.14, 0.22), vermilion, 0, 0.74, 0.39);
        addShadowMesh(g, new THREE.BoxGeometry(0.67, 0.035, 0.22), bronze, 0, 0.82, 0.39);
        addShadowMesh(g, new THREE.BoxGeometry(0.74, 0.12, 0.22), coping, 0, 1.04, 0.39);
        addShadowMesh(g, new THREE.BoxGeometry(0.56, 0.025, 0.24), cutFill, 0, 1.108, 0.38);
      }
      if (nb.e) {
        addShadowMesh(g, new THREE.BoxGeometry(0.2, 0.2, 0.74), plinth, 0.4, 0.1, 0);
        addShadowMesh(g, new THREE.BoxGeometry(0.22, 0.78, 0.62), stone, 0.39, 0.59, 0);
        addShadowMesh(g, new THREE.BoxGeometry(0.22, 0.14, 0.65), vermilion, 0.39, 0.74, 0);
        addShadowMesh(g, new THREE.BoxGeometry(0.22, 0.035, 0.67), bronze, 0.39, 0.82, 0);
        addShadowMesh(g, new THREE.BoxGeometry(0.22, 0.12, 0.74), coping, 0.39, 1.04, 0);
        addShadowMesh(g, new THREE.BoxGeometry(0.24, 0.025, 0.56), cutFill, 0.38, 1.108, 0);
      }
      if (nb.w) {
        addShadowMesh(g, new THREE.BoxGeometry(0.2, 0.2, 0.74), plinth, -0.4, 0.1, 0);
        addShadowMesh(g, new THREE.BoxGeometry(0.22, 0.78, 0.62), stone, -0.39, 0.59, 0);
        addShadowMesh(g, new THREE.BoxGeometry(0.22, 0.14, 0.65), vermilion, -0.39, 0.74, 0);
        addShadowMesh(g, new THREE.BoxGeometry(0.22, 0.035, 0.67), bronze, -0.39, 0.82, 0);
        addShadowMesh(g, new THREE.BoxGeometry(0.22, 0.12, 0.74), coping, -0.39, 1.04, 0);
        addShadowMesh(g, new THREE.BoxGeometry(0.24, 0.025, 0.56), cutFill, -0.38, 1.108, 0);
      }

      // Optional hanging bronze spirit lantern on an open camera-facing side
      if (accentTorch) {
        const glow = makeStd(0x38bdf8, 0.28, 0.0, { emissive: 0x0ea5e9, emissiveIntensity: 1.35 });
        if (!nb.s) {
          addShadowMesh(g, new THREE.BoxGeometry(0.05, 0.05, 0.18), bronze, 0, 0.86, 0.37);
          addShadowMesh(g, new THREE.OctahedronGeometry(0.085, 0), glow, 0, 0.73, 0.44);
          addShadowMesh(g, new THREE.ConeGeometry(0.095, 0.07, 6), bronze, 0, 0.83, 0.44);
        } else if (!nb.e) {
          addShadowMesh(g, new THREE.BoxGeometry(0.18, 0.05, 0.05), bronze, 0.37, 0.86, 0);
          addShadowMesh(g, new THREE.OctahedronGeometry(0.085, 0), glow, 0.44, 0.73, 0);
          addShadowMesh(g, new THREE.ConeGeometry(0.095, 0.07, 6), bronze, 0.44, 0.83, 0);
        } else if (!nb.w) {
          addShadowMesh(g, new THREE.BoxGeometry(0.18, 0.05, 0.05), bronze, -0.37, 0.86, 0);
          addShadowMesh(g, new THREE.OctahedronGeometry(0.085, 0), glow, -0.44, 0.73, 0);
          addShadowMesh(g, new THREE.ConeGeometry(0.095, 0.07, 6), bronze, -0.44, 0.83, 0);
        }
      }

      return g;
    }

    case 'sarcophagus': {
      const stone = makeStd(0x64748b, 0.82, 0.12, { map: textures.stoneWall });
      const lid = makeStd(0x475569, 0.76, 0.14);
      const trim = makeStd(0x94a3b8, 0.62, 0.24);
      addShadowMesh(g, new THREE.BoxGeometry(0.86, 0.42, 0.54), stone, 0, 0.21, 0);
      // Slightly ajar heavy lid
      addShadowMesh(g, new THREE.BoxGeometry(0.9, 0.12, 0.58), lid, 0.04, 0.48, 0.04, 0, 0.12, 0);
      addShadowMesh(g, new THREE.BoxGeometry(0.56, 0.06, 0.26), trim, 0.04, 0.55, 0.04, 0, 0.12, 0);
      return g;
    }

    case 'ceramic_urn': {
      const clay = makeStd(0x9a4e32, 0.44, 0.12);
      const glaze = makeStd(0x2a6f6b, 0.32, 0.18);
      addShadowMesh(g, new THREE.SphereGeometry(0.28, 12, 10), clay, 0, 0.3, 0);
      addShadowMesh(g, new THREE.CylinderGeometry(0.14, 0.18, 0.22, 10), glaze, 0, 0.56, 0);
      addShadowMesh(g, new THREE.TorusGeometry(0.16, 0.032, 6, 12), glaze, 0, 0.66, 0, Math.PI / 2, 0, 0);
      addShadowMesh(g, new THREE.TorusGeometry(0.275, 0.022, 6, 12), glaze, 0, 0.32, 0, Math.PI / 2, 0, 0);
      return g;
    }

    // ── 7. ADAPTAÇÕES DOS CONTRATOS SECUNDÁRIOS ─────────────────────────────
    case 'broken_minecart': {
      const wood = makeStd(0x6b4423, 0.84, 0.08, { map: textures.wagonWood });
      const iron = makeStd(0x334155, 0.46, 0.72);
      const ore = makeStd(0xf59e0b, 0.32, 0.52, { emissive: 0xd97706, emissiveIntensity: 0.4 });
      // Tilted cart body + broken wheels + spilled glowing ore chunks
      addShadowMesh(g, new THREE.BoxGeometry(0.76, 0.38, 0.54), wood, 0, 0.32, 0, 0.14, 0.1, -0.18);
      addShadowMesh(g, new THREE.BoxGeometry(0.8, 0.07, 0.58), iron, 0, 0.5, 0, 0.14, 0.1, -0.18);
      addShadowMesh(g, new THREE.CylinderGeometry(0.13, 0.13, 0.06, 10), iron, -0.24, 0.13, 0.28, Math.PI / 2, 0, 0);
      addShadowMesh(g, new THREE.CylinderGeometry(0.13, 0.13, 0.06, 10), iron, 0.24, 0.12, -0.26, Math.PI / 2, 0.3, 0.2);
      addShadowMesh(g, new THREE.OctahedronGeometry(0.11, 0), ore, 0.12, 0.52, 0.02);
      addShadowMesh(g, new THREE.OctahedronGeometry(0.09, 0), ore, -0.16, 0.48, -0.06);
      addShadowMesh(g, new THREE.OctahedronGeometry(0.08, 0), ore, 0.34, 0.08, 0.22);
      return g;
    }

    case 'cobweb_fence': {
      const wood = makeStd(0x5c3d24, 0.88, 0.04, { map: textures.barkWood });
      const web = makeStd(0xe2e8f0, 0.6, 0.05, {
        transparent: true,
        opacity: 0.72,
      });
      // Sharpened low stakes + translucent spiderweb sheet/strands
      addShadowMesh(g, new THREE.ConeGeometry(0.06, 0.62, 6), wood, -0.32, 0.31, 0);
      addShadowMesh(g, new THREE.ConeGeometry(0.06, 0.58, 6), wood, 0.32, 0.29, 0.06);
      addShadowMesh(g, new THREE.ConeGeometry(0.055, 0.52, 6), wood, 0, 0.26, -0.14);
      addShadowMesh(g, new THREE.BoxGeometry(0.68, 0.36, 0.03), web, 0, 0.34, 0.02);
      addShadowMesh(g, new THREE.DodecahedronGeometry(0.12, 0), web, -0.18, 0.22, 0.1);
      addShadowMesh(g, new THREE.DodecahedronGeometry(0.1, 0), web, 0.2, 0.38, -0.06);
      return g;
    }

    case 'wood_barricade': {
      const timber = makeStd(0x8a5a32, 0.84, 0.05, { map: textures.wagonWood });
      const stakes = makeStd(0x5c381c, 0.88, 0.04, { map: textures.barkWood });
      const iron = makeStd(0x3f3f46, 0.45, 0.7);
      // Heavy plank breastwork + crossed support beams + sharpened defensive stakes facing right (+X)
      addShadowMesh(g, new THREE.BoxGeometry(0.92, 0.52, 0.14), timber, 0, 0.28, 0, 0.18, 0, 0);
      addShadowMesh(g, new THREE.BoxGeometry(0.94, 0.09, 0.18), iron, 0, 0.44, 0.02, 0.18, 0, 0);
      addShadowMesh(g, new THREE.ConeGeometry(0.055, 0.54, 6), stakes, -0.28, 0.36, 0.2, 0.68, 0, 0);
      addShadowMesh(g, new THREE.ConeGeometry(0.055, 0.54, 6), stakes, 0, 0.36, 0.2, 0.68, 0, 0);
      addShadowMesh(g, new THREE.ConeGeometry(0.055, 0.54, 6), stakes, 0.28, 0.36, 0.2, 0.68, 0, 0);
      return g;
    }

    case 'rescue_cage': {
      const timber = makeStd(0x6e4726, 0.86, 0.05, { map: textures.barkWood });
      const iron = makeStd(0x334155, 0.42, 0.76);
      // Improvised wooden prison cell frame with vertical bars & crossbeam
      addShadowMesh(g, new THREE.BoxGeometry(0.92, 0.1, 0.12), timber, 0, 0.76, 0);
      addShadowMesh(g, new THREE.BoxGeometry(0.92, 0.1, 0.12), timber, 0, 0.1, 0);
      for (let i = -3; i <= 3; i++) {
        addShadowMesh(g, new THREE.CylinderGeometry(0.036, 0.036, 0.72, 6), i % 2 === 0 ? timber : iron, i * 0.13, 0.43, 0);
      }
      addShadowMesh(g, new THREE.BoxGeometry(0.18, 0.14, 0.16), iron, 0, 0.42, 0);
      return g;
    }
  }
}
