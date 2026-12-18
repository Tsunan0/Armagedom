import * as THREE from 'three';
import {
  ElementType,
  MonsterSubclassId,
  ProfessionId,
  Team,
  UnitClassId,
  UnitLoadout,
} from '../game/types';
import { buildHeroTokenFigure } from './heroModels';
import { ProceduralTextures } from './textures';

/**
 * Builds composite 3-12 part procedural 3D models with bottom-center pivots (y = 0).
 * Varies roughness >= 0.25 and metalness between adjacent parts for crisp PBR reads.
 */

export function buildWallMesh(textures: ProceduralTextures): THREE.Group {
  const group = new THREE.Group();

  const stoneMat = new THREE.MeshStandardMaterial({
    map: textures.stoneWall,
    roughness: 0.88,
    metalness: 0.05,
  });
  const capMat = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    roughness: 0.72,
    metalness: 0.12,
  });
  const ironMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.35,
    metalness: 0.85,
  });

  // 1. Stone plinth base
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.94, 0.16, 0.56), capMat);
  plinth.position.y = 0.08;
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  group.add(plinth);

  // 2. Main stone wall body
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.05, 0.44), stoneMat);
  body.position.y = 0.68;
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  // 3. Top coping slab
  const coping = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.12, 0.5), capMat);
  coping.position.y = 1.26;
  coping.castShadow = true;
  coping.receiveShadow = true;
  group.add(coping);

  // 4 & 5. Iron reinforcement struts
  for (const sx of [-0.3, 0.3]) {
    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.12, 0.48), ironMat);
    strut.position.set(sx, 0.66, 0);
    strut.castShadow = true;
    group.add(strut);
  }

  return group;
}

export function buildCornerMesh(textures: ProceduralTextures): THREE.Group {
  const group = new THREE.Group();

  const stoneMat = new THREE.MeshStandardMaterial({
    map: textures.stoneWall,
    roughness: 0.86,
    metalness: 0.05,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x64748b,
    roughness: 0.65,
    metalness: 0.18,
  });
  const metalMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.3,
    metalness: 0.85,
  });

  // 1. Corner pillar core
  const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.54, 1.38, 0.54), trimMat);
  pillar.position.y = 0.69;
  pillar.castShadow = true;
  pillar.receiveShadow = true;
  group.add(pillar);

  // 2. Arm +X
  const armX = new THREE.Mesh(new THREE.BoxGeometry(0.46, 1.12, 0.38), stoneMat);
  armX.position.set(0.24, 0.56, 0);
  armX.castShadow = true;
  armX.receiveShadow = true;
  group.add(armX);

  // 3. Arm +Z
  const armZ = new THREE.Mesh(new THREE.BoxGeometry(0.38, 1.12, 0.46), stoneMat);
  armZ.position.set(0, 0.56, 0.24);
  armZ.castShadow = true;
  armZ.receiveShadow = true;
  group.add(armZ);

  // 4. Pillar cap
  const cap = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.12, 0.62), metalMat);
  cap.position.y = 1.44;
  cap.castShadow = true;
  group.add(cap);

  return group;
}

export function buildStonePillarMesh(textures: ProceduralTextures): THREE.Group {
  const group = new THREE.Group();

  const stoneMat = new THREE.MeshStandardMaterial({
    map: textures.stoneWall,
    color: 0x9c9286,
    roughness: 0.88,
    metalness: 0.06,
  });
  const runeMat = new THREE.MeshStandardMaterial({
    color: 0xd97706,
    emissive: 0xb45309,
    emissiveIntensity: 0.75,
    roughness: 0.35,
    metalness: 0.2,
  });

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.46, 0.14, 8), stoneMat);
  base.position.y = 0.07;
  base.castShadow = true;
  base.receiveShadow = true;
  group.add(base);

  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.36, 1.02, 8), stoneMat);
  shaft.position.y = 0.65;
  shaft.castShadow = true;
  shaft.receiveShadow = true;
  group.add(shaft);

  const runeBand = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.025, 6, 16), runeMat);
  runeBand.rotation.x = Math.PI / 2;
  runeBand.position.y = 0.72;
  group.add(runeBand);

  const cap = new THREE.Mesh(new THREE.DodecahedronGeometry(0.26, 0), stoneMat);
  cap.position.y = 1.24;
  cap.scale.set(1.1, 0.55, 1.1);
  cap.castShadow = true;
  group.add(cap);

  return group;
}

export function buildSacredBarrierMesh(): THREE.Group {
  const group = new THREE.Group();

  const domeMat = new THREE.MeshStandardMaterial({
    color: 0xfde047,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.72,
    transparent: true,
    opacity: 0.24,
    roughness: 0.18,
    metalness: 0.15,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0xfef08a,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
  });
  const pillarMat = new THREE.MeshBasicMaterial({
    color: 0xfacc15,
    transparent: true,
    opacity: 0.16,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  // 1. Golden ground sanctuary ring
  const baseRing = new THREE.Mesh(new THREE.RingGeometry(0.36, 0.46, 28), ringMat);
  baseRing.rotation.x = -Math.PI / 2;
  baseRing.position.y = 0.04;
  group.add(baseRing);

  // 2. Translucent protective dome
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(0.47, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.55),
    domeMat,
  );
  dome.scale.set(1.0, 1.55, 1.0);
  dome.position.y = 0.02;
  group.add(dome);

  // 3. Soft vertical light column
  const column = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.44, 0.92, 16, 1, true), pillarMat);
  column.position.y = 0.48;
  group.add(column);

  // 4. Floating crown halo
  const halo = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.018, 8, 24), ringMat);
  halo.rotation.x = Math.PI / 2;
  halo.position.y = 0.92;
  group.add(halo);

  return group;
}

export function buildMagicNullifyZoneMesh(): THREE.Group {
  const group = new THREE.Group();

  const floorGlowMat = new THREE.MeshBasicMaterial({
    color: 0xf59e0b,
    transparent: true,
    opacity: 0.24,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const runeRingMat = new THREE.MeshBasicMaterial({
    color: 0xfde047,
    transparent: true,
    opacity: 0.88,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const veilMat = new THREE.MeshStandardMaterial({
    color: 0xfbbf24,
    emissive: 0xd97706,
    emissiveIntensity: 0.85,
    transparent: true,
    opacity: 0.16,
    roughness: 0.2,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  // 1. Fixed golden-amber ground square plate
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 0.92), floorGlowMat);
  plate.rotation.x = -Math.PI / 2;
  plate.position.y = 0.032;
  group.add(plate);

  // 2. Inscribed sacred anti-magic circle
  const outerRing = new THREE.Mesh(new THREE.RingGeometry(0.34, 0.42, 24), runeRingMat);
  outerRing.rotation.x = -Math.PI / 2;
  outerRing.position.y = 0.042;
  group.add(outerRing);

  // 3. Low translucent golden veil curtain
  const veil = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.44, 0.42, 16, 1, true), veilMat);
  veil.position.y = 0.22;
  group.add(veil);

  // 4. Floating golden anti-magic sigil halo
  const halo = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.014, 6, 20), runeRingMat);
  halo.rotation.x = Math.PI / 2;
  halo.position.y = 0.44;
  group.add(halo);

  return group;
}

export function buildBarrelMesh(
  explosive: boolean,
  textures: ProceduralTextures,
): THREE.Group {
  const group = new THREE.Group();

  const bodyMat = new THREE.MeshStandardMaterial({
    map: explosive ? textures.barrelHazard : textures.barrelWood,
    roughness: explosive ? 0.45 : 0.78,
    metalness: explosive ? 0.35 : 0.05,
  });
  const hoopMat = new THREE.MeshStandardMaterial({
    color: explosive ? 0xfbbf24 : 0x334155,
    roughness: 0.28,
    metalness: 0.88,
  });
  const capMat = new THREE.MeshStandardMaterial({
    color: explosive ? 0xef4444 : 0x5c3a1e,
    roughness: 0.65,
    metalness: 0.15,
  });

  // 1. Bulged barrel profile via LatheGeometry
  const pts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.27, 0.0),
    new THREE.Vector2(0.33, 0.36),
    new THREE.Vector2(0.27, 0.72),
    new THREE.Vector2(0.0, 0.72),
  ];
  const latheGeo = new THREE.LatheGeometry(pts, 18);
  const body = new THREE.Mesh(latheGeo, bodyMat);
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  // 2 & 3. Metal hoops
  for (const hy of [0.16, 0.56]) {
    const hoop = new THREE.Mesh(new THREE.CylinderGeometry(0.315, 0.315, 0.055, 18), hoopMat);
    hoop.position.y = hy;
    hoop.castShadow = true;
    group.add(hoop);
  }

  // 4. Top lid rim
  const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.04, 16), capMat);
  lid.position.y = 0.73;
  group.add(lid);

  // 5. Explosive volatile core cap
  if (explosive) {
    const coreMat = new THREE.MeshStandardMaterial({
      color: 0xf97316,
      emissive: 0xea580c,
      emissiveIntensity: 0.9,
      roughness: 0.2,
      metalness: 0.1,
    });
    const fuse = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 0.1, 12), coreMat);
    fuse.position.set(0.08, 0.78, 0);
    fuse.name = 'explosive_fuse';
    group.add(fuse);
  }

  return group;
}

export function buildCarMesh(
  isTwoTile: boolean,
  textures: ProceduralTextures,
): THREE.Group {
  const group = new THREE.Group();
  const lenScale = isTwoTile ? 1.72 : 0.92;

  const plankMat = new THREE.MeshStandardMaterial({
    map: textures.wagonWood,
    roughness: 0.86,
    metalness: 0.04,
  });
  const oakTrimMat = new THREE.MeshStandardMaterial({
    color: 0x432818,
    roughness: 0.88,
    metalness: 0.05,
  });
  const ironMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.34,
    metalness: 0.85,
  });
  const sackMat = new THREE.MeshStandardMaterial({
    color: 0xa88f68,
    roughness: 0.94,
    metalness: 0.0,
  });

  // 1. Lower timber axles & underframe
  const wheelZ = lenScale * 0.28;
  for (const az of [-wheelZ, wheelZ]) {
    const axle = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.07, 0.07), oakTrimMat);
    axle.position.set(0, 0.19, az);
    axle.castShadow = true;
    group.add(axle);
  }

  // 2. Main wooden plank wagon bed
  const bed = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.08, lenScale * 0.88), plankMat);
  bed.position.y = 0.26;
  bed.castShadow = true;
  bed.receiveShadow = true;
  group.add(bed);

  // 3. Wooden side rails & front/back boards
  for (const sx of [-0.36, 0.36]) {
    const lowerRail = new THREE.Mesh(
      new THREE.BoxGeometry(0.05, 0.14, lenScale * 0.86),
      plankMat,
    );
    lowerRail.position.set(sx, 0.37, 0);
    lowerRail.castShadow = true;
    group.add(lowerRail);

    const upperRail = new THREE.Mesh(
      new THREE.BoxGeometry(0.05, 0.09, lenScale * 0.86),
      oakTrimMat,
    );
    upperRail.position.set(sx, 0.52, 0);
    upperRail.castShadow = true;
    group.add(upperRail);

    // Upright corner/side stakes
    const stakeCount = isTwoTile ? 3 : 2;
    for (let i = 0; i < stakeCount; i++) {
      const sz =
        stakeCount === 2
          ? (i === 0 ? -1 : 1) * lenScale * 0.36
          : (i - 1) * lenScale * 0.36;
      const stake = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.3, 0.06), oakTrimMat);
      stake.position.set(sx, 0.44, sz);
      stake.castShadow = true;
      group.add(stake);
    }
  }

  for (const bz of [-lenScale * 0.41, lenScale * 0.41]) {
    const endBoard = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.24, 0.05), plankMat);
    endBoard.position.set(0, 0.41, bz);
    endBoard.castShadow = true;
    group.add(endBoard);
  }

  // 4. Spoked Wooden Wheels with Iron Tires (4x)
  const tireGeo = new THREE.TorusGeometry(0.18, 0.024, 8, 18);
  tireGeo.rotateY(Math.PI / 2);
  const rimGeo = new THREE.TorusGeometry(0.155, 0.022, 8, 18);
  rimGeo.rotateY(Math.PI / 2);
  const hubGeo = new THREE.CylinderGeometry(0.055, 0.055, 0.08, 10);
  hubGeo.rotateZ(Math.PI / 2);
  const spokeGeo = new THREE.BoxGeometry(0.025, 0.31, 0.028);

  for (const wx of [-0.41, 0.41]) {
    for (const wz of [-wheelZ, wheelZ]) {
      const wheelGroup = new THREE.Group();
      wheelGroup.position.set(wx, 0.2, wz);

      const ironTire = new THREE.Mesh(tireGeo, ironMat);
      ironTire.castShadow = true;
      wheelGroup.add(ironTire);

      const woodRim = new THREE.Mesh(rimGeo, oakTrimMat);
      wheelGroup.add(woodRim);

      const hub = new THREE.Mesh(hubGeo, ironMat);
      wheelGroup.add(hub);

      for (let s = 0; s < 3; s++) {
        const spoke = new THREE.Mesh(spokeGeo, oakTrimMat);
        spoke.rotation.x = (s * Math.PI) / 3;
        wheelGroup.add(spoke);
      }

      group.add(wheelGroup);
    }
  }

  // 5. Front wooden hitch shafts
  for (const hx of [-0.22, 0.22]) {
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.045, 0.32), oakTrimMat);
    shaft.position.set(hx, 0.24, lenScale * 0.45 + 0.12);
    shaft.rotation.x = 0.08;
    group.add(shaft);
  }

  // 6. Cargo crates & grain sacks inside the wagon bed
  const crate1 = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.26, 0.32), plankMat);
  crate1.position.set(-0.14, 0.43, -lenScale * 0.14);
  crate1.rotation.y = 0.15;
  crate1.castShadow = true;
  group.add(crate1);

  const sack1 = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), sackMat);
  sack1.scale.set(1.1, 0.72, 1.3);
  sack1.position.set(0.15, 0.38, lenScale * 0.12);
  sack1.castShadow = true;
  group.add(sack1);

  if (isTwoTile) {
    const crate2 = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.22, 0.28), oakTrimMat);
    crate2.position.set(0.12, 0.41, -lenScale * 0.2);
    crate2.rotation.y = -0.2;
    crate2.castShadow = true;
    group.add(crate2);

    const sack2 = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), sackMat);
    sack2.scale.set(1.0, 0.78, 1.15);
    sack2.position.set(-0.14, 0.38, lenScale * 0.18);
    sack2.castShadow = true;
    group.add(sack2);
  }

  return group;
}

export function buildHayBaleMesh(textures: ProceduralTextures): THREE.Group {
  const group = new THREE.Group();

  const hayMat = new THREE.MeshStandardMaterial({
    map: textures.hayStraw,
    roughness: 0.94,
    metalness: 0.0,
  });
  const ropeMat = new THREE.MeshStandardMaterial({
    color: 0x5c3a1e,
    roughness: 0.9,
    metalness: 0.02,
  });
  const sackMat = new THREE.MeshStandardMaterial({
    color: 0xb0946a,
    roughness: 0.95,
    metalness: 0.0,
  });

  // 1 & 2. Two lower bundled cylindrical hay sacks / bales
  const baleGeo = new THREE.CylinderGeometry(0.21, 0.22, 0.56, 12);
  baleGeo.rotateZ(Math.PI / 2);

  for (const bz of [-0.17, 0.17]) {
    const bale = new THREE.Mesh(baleGeo, hayMat);
    bale.position.set(0, 0.21, bz);
    bale.castShadow = true;
    bale.receiveShadow = true;
    group.add(bale);

    // Rope ties around each bale
    for (const rx of [-0.15, 0.15]) {
      const tie = new THREE.Mesh(new THREE.TorusGeometry(0.218, 0.016, 6, 14), ropeMat);
      tie.rotation.y = Math.PI / 2;
      tie.position.set(rx, 0.21, bz);
      group.add(tie);
    }
  }

  // 3. Top angled hay sack / bale
  const topBale = new THREE.Mesh(baleGeo, hayMat);
  topBale.position.set(0.03, 0.5, 0);
  topBale.rotation.y = 0.28;
  topBale.castShadow = true;
  topBale.receiveShadow = true;
  group.add(topBale);

  for (const rx of [-0.14, 0.14]) {
    const tie = new THREE.Mesh(new THREE.TorusGeometry(0.218, 0.016, 6, 14), ropeMat);
    tie.rotation.y = Math.PI / 2 + 0.28;
    tie.position.set(0.03 + Math.cos(0.28) * rx, 0.5, -Math.sin(0.28) * rx);
    group.add(tie);
  }

  // 4. Bulging grain/straw sack leaning beside the stack
  const sack = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), sackMat);
  sack.scale.set(0.9, 1.18, 0.85);
  sack.position.set(-0.26, 0.2, -0.22);
  sack.castShadow = true;
  sack.receiveShadow = true;
  group.add(sack);

  return group;
}

export function buildCrateMesh(textures: ProceduralTextures): THREE.Group {
  const group = new THREE.Group();

  const woodMat = new THREE.MeshStandardMaterial({
    map: textures.wagonWood,
    roughness: 0.85,
    metalness: 0.04,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x3b2314,
    roughness: 0.88,
    metalness: 0.06,
  });
  const ironMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.34,
    metalness: 0.85,
  });

  // 1. Main square wooden crate
  const mainBox = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.58, 0.66), woodMat);
  mainBox.position.y = 0.29;
  mainBox.castShadow = true;
  mainBox.receiveShadow = true;
  group.add(mainBox);

  // 2. Corner vertical frame posts
  for (const sx of [-0.31, 0.31]) {
    for (const sz of [-0.31, 0.31]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.6, 0.08), trimMat);
      post.position.set(sx, 0.3, sz);
      post.castShadow = true;
      group.add(post);
    }
  }

  // 3. Top & bottom horizontal rim slats
  const topFrame = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.06, 0.7), trimMat);
  topFrame.position.y = 0.57;
  topFrame.castShadow = true;
  group.add(topFrame);

  // 4. Diagonal reinforcement slats on front/back faces
  for (const fz of [-0.335, 0.335]) {
    const brace = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.06, 0.025), trimMat);
    brace.position.set(0, 0.29, fz);
    brace.rotation.z = Math.PI / 4;
    group.add(brace);
  }

  // 5. Iron corner bracket straps
  for (const sx of [-0.32, 0.32]) {
    for (const sz of [-0.32, 0.32]) {
      const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.09, 0.095), ironMat);
      bracket.position.set(sx, 0.57, sz);
      group.add(bracket);
    }
  }

  // 6. Smaller square supply box resting slightly rotated on top
  const smallBox = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.26, 0.34), woodMat);
  smallBox.position.set(0.05, 0.73, -0.04);
  smallBox.rotation.y = 0.32;
  smallBox.castShadow = true;
  smallBox.receiveShadow = true;
  group.add(smallBox);

  const smallLid = new THREE.Mesh(new THREE.BoxGeometry(0.37, 0.04, 0.37), trimMat);
  smallLid.position.set(0.05, 0.86, -0.04);
  smallLid.rotation.y = 0.32;
  group.add(smallLid);

  return group;
}

export function buildPitMesh(): THREE.Group {
  const group = new THREE.Group();

  const voidMat = new THREE.MeshStandardMaterial({
    color: 0x030508,
    roughness: 1.0,
    metalness: 0.0,
  });
  const earthMat = new THREE.MeshStandardMaterial({
    color: 0x1c1917,
    roughness: 0.96,
    metalness: 0.02,
  });
  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0x44403c,
    roughness: 0.9,
    metalness: 0.06,
  });
  const stakeMat = new THREE.MeshStandardMaterial({
    color: 0x5c3a1e,
    roughness: 0.88,
    metalness: 0.04,
  });

  // 1. Pitch-black chasm bottom slightly above tile top (no Z-fighting)
  const abyss = new THREE.Mesh(new THREE.PlaneGeometry(0.76, 0.76), voidMat);
  abyss.rotation.x = -Math.PI / 2;
  abyss.position.y = 0.008;
  group.add(abyss);

  // 2. Outer rim walls around the 0.72 void opening
  const wallSpecs: Array<{ x: number; z: number; w: number; d: number; h: number }> = [
    { x: 0, z: -0.4, w: 0.9, d: 0.12, h: 0.09 },
    { x: 0, z: 0.4, w: 0.9, d: 0.12, h: 0.085 },
    { x: -0.4, z: 0, w: 0.12, d: 0.72, h: 0.095 },
    { x: 0.4, z: 0, w: 0.12, d: 0.72, h: 0.08 },
  ];
  wallSpecs.forEach((ws, idx) => {
    const rim = new THREE.Mesh(new THREE.BoxGeometry(ws.w, ws.h, ws.d), idx % 2 === 0 ? stoneMat : earthMat);
    rim.position.set(ws.x, ws.h / 2 + 0.004, ws.z);
    rim.castShadow = true;
    rim.receiveShadow = true;
    group.add(rim);
  });

  // 3. Crumbled edge rocks around the hole perimeter
  const rocks = [
    { x: -0.36, z: -0.35, s: 0.09 },
    { x: 0.34, z: -0.32, s: 0.07 },
    { x: 0.37, z: 0.35, s: 0.095 },
    { x: -0.33, z: 0.36, s: 0.075 },
    { x: 0.05, z: 0.41, s: 0.065 },
  ];
  rocks.forEach((r, i) => {
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(r.s, 0), stoneMat);
    rock.position.set(r.x, r.s * 0.6 + 0.05, r.z);
    rock.rotation.set(i * 0.5, i * 0.9, 0.3);
    rock.castShadow = true;
    group.add(rock);
  });

  // 4. Two weathered warning stakes at opposite corners
  for (const [sx, sz] of [
    [-0.38, -0.38],
    [0.38, 0.38],
  ] as const) {
    const stake = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.032, 0.28, 6), stakeMat);
    stake.position.set(sx, 0.16, sz);
    stake.rotation.z = sx < 0 ? 0.15 : -0.15;
    stake.castShadow = true;
    group.add(stake);
  }

  return group;
}

export function buildForestTreeMesh(
  variant: 'wall' | 'corner' | 'pillar',
  textures: ProceduralTextures,
): THREE.Group {
  const group = new THREE.Group();

  const barkMat = new THREE.MeshStandardMaterial({
    map: textures.barkWood,
    roughness: 0.9,
    metalness: 0.02,
  });
  const moundMat = new THREE.MeshStandardMaterial({
    color: 0x2f4b23,
    roughness: 0.95,
    metalness: 0.0,
  });
  const canopyDarkMat = new THREE.MeshStandardMaterial({
    color: 0x166534,
    roughness: 0.84,
    metalness: 0.02,
  });
  const canopyMidMat = new THREE.MeshStandardMaterial({
    color: 0x15803d,
    roughness: 0.8,
    metalness: 0.02,
  });
  const canopyBrightMat = new THREE.MeshStandardMaterial({
    color: 0x228b42,
    roughness: 0.78,
    metalness: 0.02,
  });

  // 1. Mossy root mound at base
  const mound = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, 0.1, 10), moundMat);
  mound.position.y = 0.05;
  mound.receiveShadow = true;
  group.add(mound);

  // 2. Main gnarled trunk
  const trunkRadiusTop = variant === 'wall' ? 0.15 : 0.13;
  const trunkRadiusBot = variant === 'wall' ? 0.24 : 0.21;
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(trunkRadiusTop, trunkRadiusBot, 0.92, 8),
    barkMat,
  );
  trunk.position.y = 0.5;
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  group.add(trunk);

  // 3. Flared roots
  for (let i = 0; i < 4; i++) {
    const angle = (i * Math.PI) / 2 + 0.35;
    const root = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.075, 0.28, 6), barkMat);
    root.position.set(Math.cos(angle) * 0.21, 0.1, Math.sin(angle) * 0.21);
    root.rotation.z = -Math.cos(angle) * 0.65;
    root.rotation.x = Math.sin(angle) * 0.65;
    root.castShadow = true;
    group.add(root);
  }

  // 4. Multi-tier foliage canopy clusters
  const crownMain = new THREE.Mesh(
    new THREE.DodecahedronGeometry(variant === 'wall' ? 0.48 : 0.44, 1),
    canopyDarkMat,
  );
  crownMain.scale.set(1.08, 0.86, 1.08);
  crownMain.position.set(0, 1.06, 0);
  crownMain.castShadow = true;
  crownMain.receiveShadow = true;
  group.add(crownMain);

  const crownUpper = new THREE.Mesh(
    new THREE.DodecahedronGeometry(0.35, 1),
    canopyMidMat,
  );
  crownUpper.scale.set(1.0, 0.92, 1.0);
  crownUpper.position.set(0.06, 1.38, -0.04);
  crownUpper.castShadow = true;
  group.add(crownUpper);

  const sideClusters: Array<{ x: number; y: number; z: number; r: number }> =
    variant === 'wall' || variant === 'corner'
      ? [
          { x: -0.26, y: 0.96, z: 0.12, r: 0.28 },
          { x: 0.26, y: 1.0, z: -0.1, r: 0.27 },
          { x: 0.0, y: 1.56, z: 0.05, r: 0.22 },
        ]
      : [
          { x: -0.2, y: 1.02, z: 0.14, r: 0.24 },
          { x: 0.2, y: 1.12, z: -0.14, r: 0.24 },
          { x: -0.04, y: 1.56, z: 0.02, r: 0.2 },
        ];

  sideClusters.forEach((c, idx) => {
    const puff = new THREE.Mesh(
      new THREE.DodecahedronGeometry(c.r, 1),
      idx % 2 === 0 ? canopyBrightMat : canopyMidMat,
    );
    puff.position.set(c.x, c.y, c.z);
    puff.castShadow = true;
    puff.receiveShadow = true;
    group.add(puff);
  });

  return group;
}

export function buildFallenLogMesh(textures: ProceduralTextures): THREE.Group {
  const group = new THREE.Group();

  const barkMat = new THREE.MeshStandardMaterial({
    map: textures.barkWood,
    roughness: 0.9,
    metalness: 0.02,
  });
  const heartwoodMat = new THREE.MeshStandardMaterial({
    color: 0xb68d5c,
    roughness: 0.8,
    metalness: 0.02,
  });
  const mossMat = new THREE.MeshStandardMaterial({
    color: 0x3b7a2e,
    roughness: 0.95,
    metalness: 0.0,
  });
  const stoneMat = new THREE.MeshStandardMaterial({
    map: textures.mossyStone,
    roughness: 0.92,
    metalness: 0.03,
  });

  // 1. Main fallen trunk cylinder
  const logGeo = new THREE.CylinderGeometry(0.21, 0.24, 0.82, 12);
  logGeo.rotateZ(Math.PI / 2);
  const log = new THREE.Mesh(logGeo, barkMat);
  log.position.set(0, 0.21, 0);
  log.castShadow = true;
  log.receiveShadow = true;
  group.add(log);

  // 2 & 3. Cut timber end caps
  const capGeo = new THREE.CylinderGeometry(0.185, 0.185, 0.02, 12);
  capGeo.rotateZ(Math.PI / 2);
  for (const [cx, r] of [
    [-0.41, 1.0],
    [0.41, 0.9],
  ] as const) {
    const cap = new THREE.Mesh(capGeo, heartwoodMat);
    cap.position.set(cx, 0.21, 0);
    cap.scale.setScalar(r);
    group.add(cap);
  }

  // 4. Moss blanket along top ridge
  const moss = new THREE.Mesh(new THREE.SphereGeometry(0.19, 10, 8), mossMat);
  moss.scale.set(1.55, 0.34, 0.72);
  moss.position.set(-0.04, 0.4, 0.02);
  moss.castShadow = true;
  group.add(moss);

  // 5. Broken branch stub
  const stub = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.075, 0.28, 7), barkMat);
  stub.position.set(0.18, 0.41, 0.12);
  stub.rotation.set(0.45, 0, -0.55);
  stub.castShadow = true;
  group.add(stub);

  // 6. Small resting mossy stone beside log
  const pebble = new THREE.Mesh(new THREE.DodecahedronGeometry(0.13, 0), stoneMat);
  pebble.position.set(-0.18, 0.1, 0.27);
  pebble.castShadow = true;
  group.add(pebble);

  return group;
}

export function buildMossyRockMesh(textures: ProceduralTextures): THREE.Group {
  const group = new THREE.Group();

  const rockMat = new THREE.MeshStandardMaterial({
    map: textures.mossyStone,
    roughness: 0.91,
    metalness: 0.04,
  });
  const slateMat = new THREE.MeshStandardMaterial({
    color: 0x57534e,
    roughness: 0.87,
    metalness: 0.06,
  });
  const mossMat = new THREE.MeshStandardMaterial({
    color: 0x3b7a2e,
    roughness: 0.96,
    metalness: 0.0,
  });

  // 1. Primary forest boulder
  const mainRock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.34, 1), rockMat);
  mainRock.scale.set(1.12, 0.82, 0.96);
  mainRock.position.set(-0.04, 0.24, 0);
  mainRock.rotation.set(0.2, 0.5, 0.1);
  mainRock.castShadow = true;
  mainRock.receiveShadow = true;
  group.add(mainRock);

  // 2. Secondary flanking stone
  const sideRock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.22, 0), slateMat);
  sideRock.scale.set(1.0, 0.9, 1.1);
  sideRock.position.set(0.24, 0.16, 0.15);
  sideRock.rotation.set(0.4, 1.1, 0.2);
  sideRock.castShadow = true;
  sideRock.receiveShadow = true;
  group.add(sideRock);

  // 3. Top moss cushion
  const mossCap = new THREE.Mesh(new THREE.DodecahedronGeometry(0.2, 1), mossMat);
  mossCap.scale.set(1.15, 0.42, 0.95);
  mossCap.position.set(-0.05, 0.49, -0.02);
  mossCap.castShadow = true;
  group.add(mossCap);

  // 4. Front anchor pebble
  const chip = new THREE.Mesh(new THREE.DodecahedronGeometry(0.12, 0), slateMat);
  chip.position.set(-0.26, 0.09, 0.22);
  chip.castShadow = true;
  group.add(chip);

  return group;
}

export function buildMineCartMesh(
  isTwoTile: boolean,
  textures: ProceduralTextures,
): THREE.Group {
  const group = new THREE.Group();
  const lenScale = isTwoTile ? 1.65 : 0.9;

  const ironMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.32,
    metalness: 0.86,
  });
  const darkIronMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.42,
    metalness: 0.78,
  });
  const timberMat = new THREE.MeshStandardMaterial({
    map: textures.wagonWood,
    roughness: 0.86,
    metalness: 0.04,
  });
  const coalMat = new THREE.MeshStandardMaterial({
    color: 0x1c1917,
    roughness: 0.92,
    metalness: 0.12,
  });
  const oreCrystalMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xd97706,
    emissiveIntensity: 0.45,
    roughness: 0.26,
    metalness: 0.35,
  });

  // 1. Timber railroad sleepers + parallel steel rails
  const sleeperCount = isTwoTile ? 5 : 3;
  for (let i = 0; i < sleeperCount; i++) {
    const sz = ((i / (sleeperCount - 1)) - 0.5) * lenScale * 0.82;
    const sleeper = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.035, 0.075), timberMat);
    sleeper.position.set(0, 0.018, sz);
    sleeper.receiveShadow = true;
    group.add(sleeper);
  }
  for (const rx of [-0.24, 0.24]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.045, lenScale * 0.95), ironMat);
    rail.position.set(rx, 0.048, 0);
    rail.castShadow = true;
    group.add(rail);
  }

  // 2. Four flanged iron minecart wheels
  const wheelGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.05, 14);
  wheelGeo.rotateZ(Math.PI / 2);
  const flangeGeo = new THREE.CylinderGeometry(0.13, 0.13, 0.02, 14);
  flangeGeo.rotateZ(Math.PI / 2);
  const wheelZ = lenScale * 0.26;

  for (const wz of [-wheelZ, wheelZ]) {
    const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.56, 8), darkIronMat);
    axle.rotation.z = Math.PI / 2;
    axle.position.set(0, 0.16, wz);
    group.add(axle);

    for (const wx of [-0.24, 0.24]) {
      const wheel = new THREE.Mesh(wheelGeo, ironMat);
      wheel.position.set(wx, 0.16, wz);
      wheel.castShadow = true;
      group.add(wheel);

      const flange = new THREE.Mesh(flangeGeo, darkIronMat);
      flange.position.set(wx > 0 ? wx - 0.02 : wx + 0.02, 0.16, wz);
      group.add(flange);
    }
  }

  // 3. Riveted ore tub chassis & body
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.06, lenScale * 0.78), darkIronMat);
  chassis.position.y = 0.22;
  chassis.castShadow = true;
  group.add(chassis);

  const tub = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.34, lenScale * 0.74), timberMat);
  tub.position.y = 0.42;
  tub.castShadow = true;
  tub.receiveShadow = true;
  group.add(tub);

  // Iron reinforcing rim & side bands
  const rimTop = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.05, lenScale * 0.8), ironMat);
  rimTop.position.y = 0.58;
  rimTop.castShadow = true;
  group.add(rimTop);

  for (const bz of [-lenScale * 0.2, lenScale * 0.2]) {
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.35, 0.05), ironMat);
    band.position.set(0, 0.42, bz);
    group.add(band);
  }

  // 4. Heaped coal & glowing mineral ore inside cart
  const heapCount = isTwoTile ? 4 : 2;
  for (let i = 0; i < heapCount; i++) {
    const hz = ((i + 0.5) / heapCount - 0.5) * lenScale * 0.52;
    const chunk = new THREE.Mesh(new THREE.DodecahedronGeometry(0.19, 0), coalMat);
    chunk.scale.set(1.15, 0.7, 1.0);
    chunk.position.set((i % 2 === 0 ? -0.08 : 0.08), 0.62, hz);
    chunk.castShadow = true;
    group.add(chunk);
  }

  const crystalPositions: Array<[number, number, number]> = isTwoTile
    ? [
        [-0.12, 0.69, -0.24],
        [0.14, 0.68, 0.05],
        [-0.06, 0.7, 0.28],
      ]
    : [
        [-0.1, 0.68, -0.06],
        [0.12, 0.67, 0.09],
      ];
  crystalPositions.forEach(([cx, cy, cz], idx) => {
    const ore = new THREE.Mesh(new THREE.DodecahedronGeometry(0.085, 0), oreCrystalMat);
    ore.position.set(cx, cy, cz);
    ore.rotation.set(idx * 0.6, idx * 1.1, 0.3);
    group.add(ore);
  });

  return group;
}

export function buildLavaPitMesh(textures: ProceduralTextures): THREE.Group {
  const group = new THREE.Group();

  const magmaMat = new THREE.MeshStandardMaterial({
    map: textures.moltenLava,
    emissiveMap: textures.moltenLava,
    emissive: 0xff5a1f,
    emissiveIntensity: 1.35,
    roughness: 0.32,
    metalness: 0.04,
  });
  const basaltMat = new THREE.MeshStandardMaterial({
    color: 0x1c1414,
    roughness: 0.94,
    metalness: 0.06,
  });
  const charredRimMat = new THREE.MeshStandardMaterial({
    color: 0x331b19,
    roughness: 0.9,
    metalness: 0.05,
  });

  // 1. Glowing molten lava pit surface
  const lavaPool = new THREE.Mesh(new THREE.PlaneGeometry(0.76, 0.76), magmaMat);
  lavaPool.rotation.x = -Math.PI / 2;
  lavaPool.position.y = 0.015;
  group.add(lavaPool);

  // 2. Jagged obsidian rim walls framing the lava chasm
  const wallSpecs: Array<{ x: number; z: number; w: number; d: number; h: number }> = [
    { x: 0, z: -0.4, w: 0.9, d: 0.13, h: 0.095 },
    { x: 0, z: 0.4, w: 0.9, d: 0.13, h: 0.09 },
    { x: -0.4, z: 0, w: 0.13, d: 0.72, h: 0.1 },
    { x: 0.4, z: 0, w: 0.13, d: 0.72, h: 0.085 },
  ];
  wallSpecs.forEach((ws, idx) => {
    const rim = new THREE.Mesh(
      new THREE.BoxGeometry(ws.w, ws.h, ws.d),
      idx % 2 === 0 ? basaltMat : charredRimMat,
    );
    rim.position.set(ws.x, ws.h / 2 + 0.005, ws.z);
    rim.castShadow = true;
    rim.receiveShadow = true;
    group.add(rim);
  });

  // 3. Volcanic obsidian boulders around perimeter
  const rimRocks = [
    { x: -0.35, z: -0.34, s: 0.095 },
    { x: 0.34, z: -0.31, s: 0.08 },
    { x: 0.36, z: 0.35, s: 0.095 },
    { x: -0.32, z: 0.35, s: 0.08 },
    { x: 0.06, z: -0.39, s: 0.07 },
  ];
  rimRocks.forEach((r, i) => {
    const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(r.s, 0), basaltMat);
    rock.position.set(r.x, r.s * 0.55 + 0.05, r.z);
    rock.rotation.set(i * 0.5, i * 0.9, 0.2);
    rock.castShadow = true;
    group.add(rock);
  });

  // 4. Two cooled slag crust plates floating above the molten surface
  for (const [cx, cz, sx, sz] of [
    [-0.12, -0.1, 0.17, 0.13],
    [0.14, 0.12, 0.15, 0.12],
  ] as const) {
    const crust = new THREE.Mesh(new THREE.DodecahedronGeometry(0.11, 0), basaltMat);
    crust.scale.set(sx / 0.11, 0.24, sz / 0.11);
    crust.position.set(cx, 0.032, cz);
    crust.castShadow = true;
    group.add(crust);
  }

  return group;
}

function buildStage1BestiaryModel(
  monsterSubclass: MonsterSubclassId,
  figureGroup: THREE.Group,
  steelMat: THREE.Material,
  woodMat: THREE.Material,
): boolean {
  const eyeBlackMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.15,
    metalness: 0.2,
  });

  // Helper to mark castShadow on added meshes
  const addShadowMesh = (mesh: THREE.Object3D) => {
    mesh.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        child.castShadow = true;
      }
    });
    figureGroup.add(mesh);
  };

  if (monsterSubclass === 'poring' || monsterSubclass === 'drops') {
    const isDrops = monsterSubclass === 'drops';
    const bodyColor = isDrops ? 0xfb923c : 0xf472b6;
    const coreColor = isDrops ? 0xfde047 : 0xfbcfe8;
    const slimeMat = new THREE.MeshStandardMaterial({
      color: bodyColor,
      emissive: isDrops ? 0xea580c : 0xdb2777,
      emissiveIntensity: isDrops ? 0.34 : 0.22,
      transparent: true,
      opacity: 0.86,
      roughness: 0.14,
      metalness: 0.04,
    });
    const coreMat = new THREE.MeshStandardMaterial({
      color: coreColor,
      emissive: isDrops ? 0xf59e0b : 0xf472b6,
      emissiveIntensity: 0.75,
      roughness: 0.2,
    });
    const highlightMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xffffff,
      emissiveIntensity: 0.4,
      roughness: 0.1,
      transparent: true,
      opacity: 0.75,
    });

    // Teardrop gelatinous blob via LatheGeometry grounded at y = 0
    const dropPts = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.24, 0.0),
      new THREE.Vector2(0.3, 0.09),
      new THREE.Vector2(0.28, 0.22),
      new THREE.Vector2(0.2, 0.34),
      new THREE.Vector2(0.09, 0.44),
      new THREE.Vector2(0.025, 0.51),
      new THREE.Vector2(0.0, 0.53),
    ];
    const blob = new THREE.Mesh(new THREE.LatheGeometry(dropPts, 20), slimeMat);
    addShadowMesh(blob);

    const core = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 10), coreMat);
    core.position.set(0, 0.17, 0);
    figureGroup.add(core);

    const gloss = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), highlightMat);
    gloss.scale.set(0.7, 1.3, 0.7);
    gloss.position.set(-0.11, 0.31, 0.13);
    figureGroup.add(gloss);

    for (const ex of [-0.085, 0.085]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 8), eyeBlackMat);
      eye.position.set(ex, 0.2, 0.245);
      figureGroup.add(eye);
    }

    if (isDrops) {
      for (const [bx, by, bz] of [
        [-0.22, 0.12, 0.14],
        [0.21, 0.26, -0.08],
      ] as const) {
        const spark = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 8), coreMat);
        spark.position.set(bx, by, bz);
        figureGroup.add(spark);
      }
    }
    return true;
  }

  if (monsterSubclass === 'fabre') {
    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0x86efac,
      roughness: 0.62,
      metalness: 0.04,
    });
    const stripeMat = new THREE.MeshStandardMaterial({
      color: 0x4ade80,
      roughness: 0.68,
      metalness: 0.04,
    });
    const antMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.6 });

    // Plump segmented caterpillar curving forward
    const segs: Array<[number, number, number, number]> = [
      [0.02, 0.11, -0.22, 0.12],
      [-0.02, 0.12, -0.09, 0.14],
      [0.01, 0.13, 0.05, 0.145],
      [0.0, 0.14, 0.19, 0.13],
    ];
    segs.forEach(([sx, sy, sz, sr], idx) => {
      const seg = new THREE.Mesh(
        new THREE.SphereGeometry(sr, 12, 10),
        idx % 2 === 0 ? bodyMat : stripeMat,
      );
      seg.scale.set(1.08, 0.88, 1.05);
      seg.position.set(sx, sy, sz);
      addShadowMesh(seg);
    });

    for (const ex of [-0.055, 0.055]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 8), eyeBlackMat);
      eye.position.set(ex, 0.18, 0.295);
      figureGroup.add(eye);

      const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.012, 0.13, 6), antMat);
      ant.position.set(ex * 1.1, 0.27, 0.24);
      ant.rotation.set(0.35, 0, ex < 0 ? 0.35 : -0.35);
      figureGroup.add(ant);
    }
    return true;
  }

  if (monsterSubclass === 'pupa') {
    const silkMat = new THREE.MeshStandardMaterial({
      color: 0xe7d7a7,
      roughness: 0.82,
      metalness: 0.04,
    });
    const bandMat = new THREE.MeshStandardMaterial({
      color: 0xc2aa6b,
      roughness: 0.86,
      metalness: 0.05,
    });
    const pulseMat = new THREE.MeshStandardMaterial({
      color: 0xa3e635,
      emissive: 0x65a30d,
      emissiveIntensity: 0.45,
      roughness: 0.4,
    });

    // Silk nest collar at base
    const nest = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.055, 8, 18), bandMat);
    nest.rotation.x = Math.PI / 2;
    nest.position.y = 0.045;
    addShadowMesh(nest);

    // Upright ribbed cocoon
    const cocoonPts = [
      new THREE.Vector2(0.0, 0.03),
      new THREE.Vector2(0.14, 0.06),
      new THREE.Vector2(0.22, 0.18),
      new THREE.Vector2(0.24, 0.33),
      new THREE.Vector2(0.2, 0.49),
      new THREE.Vector2(0.12, 0.61),
      new THREE.Vector2(0.0, 0.66),
    ];
    const cocoon = new THREE.Mesh(new THREE.LatheGeometry(cocoonPts, 18), silkMat);
    addShadowMesh(cocoon);

    // Horizontal silk ribs
    for (const ry of [0.18, 0.32, 0.46]) {
      const rRad = ry === 0.32 ? 0.238 : ry === 0.18 ? 0.218 : 0.195;
      const rib = new THREE.Mesh(new THREE.TorusGeometry(rRad, 0.016, 6, 18), bandMat);
      rib.rotation.x = Math.PI / 2;
      rib.position.y = ry;
      figureGroup.add(rib);
    }

    // Subtle glowing life-seam near top
    const seam = new THREE.Mesh(new THREE.OctahedronGeometry(0.055, 0), pulseMat);
    seam.position.set(0, 0.4, 0.2);
    figureGroup.add(seam);
    return true;
  }

  if (monsterSubclass === 'picky') {
    const featherMat = new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      roughness: 0.65,
      metalness: 0.05,
    });
    const wingMat = new THREE.MeshStandardMaterial({
      color: 0x991b1b,
      roughness: 0.72,
      metalness: 0.05,
    });
    const beakMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      roughness: 0.35,
      metalness: 0.1,
    });
    const legMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.5 });

    // Little legs
    for (const lx of [-0.075, 0.075]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.014, 0.14, 6), legMat);
      leg.position.set(lx, 0.07, 0);
      addShadowMesh(leg);
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.018, 0.08), legMat);
      foot.position.set(lx, 0.01, 0.02);
      figureGroup.add(foot);
    }

    // Plump chick body & head
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.19, 14, 12), featherMat);
    body.scale.set(1.0, 0.95, 1.15);
    body.position.set(0, 0.25, -0.02);
    addShadowMesh(body);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.135, 12, 10), featherMat);
    head.position.set(0, 0.42, 0.08);
    addShadowMesh(head);

    // Pointed yellow beak
    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.11, 6), beakMat);
    beak.rotation.x = Math.PI / 2;
    beak.position.set(0, 0.4, 0.23);
    figureGroup.add(beak);

    // Crest tuft
    const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.1, 5), featherMat);
    tuft.position.set(0, 0.56, 0.06);
    tuft.rotation.x = -0.25;
    figureGroup.add(tuft);

    // Stubby wings
    for (const side of [-1, 1]) {
      const wing = new THREE.Mesh(new THREE.SphereGeometry(0.095, 8, 8), wingMat);
      wing.scale.set(0.45, 0.8, 1.2);
      wing.position.set(side * 0.19, 0.27, -0.02);
      wing.rotation.z = side * -0.4;
      addShadowMesh(wing);

      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), eyeBlackMat);
      eye.position.set(side * 0.065, 0.45, 0.185);
      figureGroup.add(eye);
    }
    return true;
  }

  if (monsterSubclass === 'chonchon') {
    const chitinMat = new THREE.MeshStandardMaterial({
      color: 0x15803d,
      roughness: 0.28,
      metalness: 0.45,
    });
    const abdomenMat = new THREE.MeshStandardMaterial({
      color: 0x166534,
      roughness: 0.35,
      metalness: 0.38,
    });
    const eyeMat = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xb91c1c,
      emissiveIntensity: 0.55,
      roughness: 0.18,
    });
    const wingMat = new THREE.MeshStandardMaterial({
      color: 0xd9f99d,
      transparent: true,
      opacity: 0.58,
      roughness: 0.12,
      metalness: 0.15,
      side: THREE.DoubleSide,
    });

    const hoverY = 0.42;
    const thorax = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 10), chitinMat);
    thorax.position.set(0, hoverY, 0.04);
    addShadowMesh(thorax);

    const abdomen = new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 10), abdomenMat);
    abdomen.scale.set(0.9, 0.85, 1.35);
    abdomen.position.set(0, hoverY - 0.05, -0.14);
    addShadowMesh(abdomen);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 8), chitinMat);
    head.position.set(0, hoverY + 0.02, 0.17);
    addShadowMesh(head);

    const proboscis = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.11, 6), eyeBlackMat);
    proboscis.rotation.x = Math.PI * 0.68;
    proboscis.position.set(0, hoverY - 0.04, 0.26);
    figureGroup.add(proboscis);

    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.046, 8, 8), eyeMat);
      eye.position.set(side * 0.065, hoverY + 0.05, 0.21);
      figureGroup.add(eye);

      const wing = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.14), wingMat);
      wing.position.set(side * 0.21, hoverY + 0.12, -0.02);
      wing.rotation.set(-0.4, side * -0.25, side * 0.35);
      figureGroup.add(wing);
    }
    return true;
  }

  if (monsterSubclass === 'lunatico') {
    const furMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 0.84,
      metalness: 0.02,
    });
    const innerEarMat = new THREE.MeshStandardMaterial({
      color: 0xf9a8d4,
      roughness: 0.72,
    });
    const rubyEyeMat = new THREE.MeshStandardMaterial({
      color: 0xe11d48,
      emissive: 0xbe123c,
      emissiveIntensity: 0.45,
      roughness: 0.15,
    });

    // Fluffy crouched rabbit body
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.21, 14, 12), furMat);
    body.scale.set(0.95, 0.88, 1.2);
    body.position.set(0, 0.18, -0.03);
    addShadowMesh(body);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.145, 12, 10), furMat);
    head.position.set(0, 0.36, 0.12);
    addShadowMesh(head);

    // Cotton tail
    const tail = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), furMat);
    tail.position.set(0, 0.17, -0.26);
    addShadowMesh(tail);

    // Nose
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), innerEarMat);
    nose.position.set(0, 0.34, 0.265);
    figureGroup.add(nose);

    // Tall expressive ears & ruby eyes
    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.CapsuleGeometry(0.036, 0.24, 6, 8), furMat);
      ear.scale.set(0.75, 1.0, 0.55);
      ear.position.set(side * 0.075, 0.58, 0.08);
      ear.rotation.set(-0.15, 0, side * -0.18);
      addShadowMesh(ear);

      const inner = new THREE.Mesh(new THREE.CapsuleGeometry(0.022, 0.18, 4, 6), innerEarMat);
      inner.scale.set(0.7, 1.0, 0.35);
      inner.position.set(side * 0.075, 0.57, 0.1);
      inner.rotation.set(-0.15, 0, side * -0.18);
      figureGroup.add(inner);

      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 8), rubyEyeMat);
      eye.position.set(side * 0.07, 0.39, 0.235);
      figureGroup.add(eye);
    }
    return true;
  }

  if (monsterSubclass === 'ovo_besouro_ladrao') {
    const shellMat = new THREE.MeshStandardMaterial({
      color: 0xe9d5ff,
      roughness: 0.45,
      metalness: 0.08,
    });
    const spotMat = new THREE.MeshStandardMaterial({
      color: 0x581c87,
      roughness: 0.5,
      metalness: 0.15,
    });
    const nestMat = new THREE.MeshStandardMaterial({
      color: 0x44403c,
      roughness: 0.9,
      metalness: 0.05,
    });

    const nest = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.055, 8, 16), nestMat);
    nest.rotation.x = Math.PI / 2;
    nest.position.y = 0.04;
    addShadowMesh(nest);

    const eggPts = [
      new THREE.Vector2(0.0, 0.02),
      new THREE.Vector2(0.18, 0.08),
      new THREE.Vector2(0.22, 0.22),
      new THREE.Vector2(0.19, 0.38),
      new THREE.Vector2(0.11, 0.51),
      new THREE.Vector2(0.0, 0.56),
    ];
    const egg = new THREE.Mesh(new THREE.LatheGeometry(eggPts, 18), shellMat);
    egg.rotation.z = 0.08;
    addShadowMesh(egg);

    for (const [sx, sy, sz, sr] of [
      [-0.12, 0.28, 0.15, 0.048],
      [0.14, 0.2, 0.14, 0.055],
      [0.02, 0.42, 0.13, 0.04],
      [-0.14, 0.22, -0.14, 0.05],
    ] as const) {
      const spot = new THREE.Mesh(new THREE.SphereGeometry(sr, 8, 8), spotMat);
      spot.position.set(sx, sy, sz);
      figureGroup.add(spot);
    }
    return true;
  }

  if (monsterSubclass === 'besouro_ladrao' || monsterSubclass === 'besouro_ladrao_femea') {
    const isFemale = monsterSubclass === 'besouro_ladrao_femea';
    const scale = isFemale ? 1.18 : 0.96;
    const shellMat = new THREE.MeshStandardMaterial({
      color: isFemale ? 0x9d174d : 0x4c1d95,
      roughness: 0.24,
      metalness: 0.52,
    });
    const plateMat = new THREE.MeshStandardMaterial({
      color: isFemale ? 0xbe185d : 0x312e81,
      roughness: 0.34,
      metalness: 0.44,
    });
    const mandMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.35,
      metalness: 0.3,
    });
    const eyeMat = new THREE.MeshStandardMaterial({
      color: isFemale ? 0xfbbf24 : 0xef4444,
      emissive: isFemale ? 0xd97706 : 0xb91c1c,
      emissiveIntensity: 0.65,
      roughness: 0.2,
    });

    const group = new THREE.Group();
    group.scale.setScalar(scale);

    // Glossy domed carapace
    const carapace = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.65),
      shellMat,
    );
    carapace.scale.set(1.05, 0.85, 1.3);
    carapace.position.set(0, 0.1, -0.04);
    group.add(carapace);

    // Head shield
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), plateMat);
    head.scale.set(1.05, 0.78, 1.0);
    head.position.set(0, 0.14, 0.22);
    group.add(head);

    // Female royal horn crest
    if (isFemale) {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.22, 6), mandMat);
      horn.position.set(0, 0.28, 0.24);
      horn.rotation.x = 0.45;
      group.add(horn);
    }

    // Mandibles, eyes & 6 legs
    for (const side of [-1, 1]) {
      const pincer = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.14, 6), mandMat);
      pincer.position.set(side * 0.065, 0.12, 0.34);
      pincer.rotation.set(Math.PI / 2, 0, side * 0.3);
      group.add(pincer);

      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 8), eyeMat);
      eye.position.set(side * 0.075, 0.18, 0.29);
      group.add(eye);

      for (const lz of [-0.16, 0.0, 0.14]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.012, 0.19, 6), plateMat);
        leg.position.set(side * 0.24, 0.08, lz);
        leg.rotation.z = side * 0.7;
        group.add(leg);
      }
    }

    addShadowMesh(group);
    return true;
  }

  if (monsterSubclass === 'familiar') {
    const furMat = new THREE.MeshStandardMaterial({
      color: 0x3b2f4a,
      roughness: 0.78,
      metalness: 0.08,
    });
    const wingMat = new THREE.MeshStandardMaterial({
      color: 0x581c87,
      roughness: 0.62,
      metalness: 0.12,
      side: THREE.DoubleSide,
    });
    const eyeMat = new THREE.MeshStandardMaterial({
      color: 0xfde047,
      emissive: 0xeab308,
      emissiveIntensity: 0.85,
      roughness: 0.18,
    });

    const hoverY = 0.48;
    const torso = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), furMat);
    torso.scale.set(0.95, 1.15, 0.9);
    torso.position.set(0, hoverY, 0);
    addShadowMesh(torso);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 8), furMat);
    head.position.set(0, hoverY + 0.11, 0.05);
    addShadowMesh(head);

    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.12, 5), furMat);
      ear.position.set(side * 0.06, hoverY + 0.21, 0.04);
      ear.rotation.z = side * -0.28;
      addShadowMesh(ear);

      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), eyeMat);
      eye.position.set(side * 0.042, hoverY + 0.12, 0.13);
      figureGroup.add(eye);

      // Swept bat wing panels
      const innerWing = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.15, 0.016), wingMat);
      innerWing.position.set(side * 0.18, hoverY + 0.04, -0.02);
      innerWing.rotation.set(0.15, side * -0.25, side * 0.3);
      addShadowMesh(innerWing);

      const outerWing = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.24, 3), wingMat);
      outerWing.position.set(side * 0.34, hoverY + 0.07, -0.06);
      outerWing.rotation.set(0.1, 0, side * -1.15);
      addShadowMesh(outerWing);
    }
    return true;
  }

  if (monsterSubclass === 'salgueiro') {
    const barkMat = new THREE.MeshStandardMaterial({
      color: 0x78350f,
      roughness: 0.9,
      metalness: 0.04,
    });
    const leafMat = new THREE.MeshStandardMaterial({
      color: 0x16a34a,
      roughness: 0.74,
      metalness: 0.04,
    });
    const eyeMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xca8a04,
      emissiveIntensity: 0.9,
      roughness: 0.2,
    });

    // Flared animated tree trunk
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, 0.56, 9), barkMat);
    trunk.position.y = 0.28;
    addShadowMesh(trunk);

    // Root feet
    for (const angle of [0, 1.57, 3.14, 4.71]) {
      const root = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.055, 0.18, 6), barkMat);
      root.position.set(Math.cos(angle) * 0.22, 0.05, Math.sin(angle) * 0.22);
      root.rotation.set(Math.sin(angle) * 1.1, 0, -Math.cos(angle) * 1.1);
      addShadowMesh(root);
    }

    // Angry glowing eyes & branch arms
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 8), eyeMat);
      eye.position.set(side * 0.065, 0.39, 0.165);
      figureGroup.add(eye);

      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.048, 0.32, 6), barkMat);
      arm.position.set(side * 0.24, 0.4, 0.06);
      arm.rotation.set(0.35, 0, side * -0.9);
      addShadowMesh(arm);
    }

    // Lush foliage canopy clusters
    for (const [fx, fy, fz, fr] of [
      [0, 0.66, 0, 0.24],
      [-0.16, 0.58, 0.08, 0.15],
      [0.16, 0.6, -0.06, 0.16],
    ] as const) {
      const leaf = new THREE.Mesh(new THREE.DodecahedronGeometry(fr, 0), leafMat);
      leaf.position.set(fx, fy, fz);
      addShadowMesh(leaf);
    }
    return true;
  }

  if (monsterSubclass === 'sapo_rodda') {
    const skinMat = new THREE.MeshStandardMaterial({
      color: 0x0d9488,
      roughness: 0.34,
      metalness: 0.08,
    });
    const bellyMat = new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      roughness: 0.52,
      metalness: 0.04,
    });
    const eyeMat = new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xd97706,
      emissiveIntensity: 0.4,
      roughness: 0.16,
    });
    const tongueMat = new THREE.MeshStandardMaterial({ color: 0xf43f5e, roughness: 0.25 });

    // Plump crouching frog torso
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 10), skinMat);
    body.scale.set(1.12, 0.82, 1.18);
    body.position.set(0, 0.18, -0.02);
    body.rotation.x = -0.25;
    addShadowMesh(body);

    // Puffed cream throat sac
    const sac = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), bellyMat);
    sac.position.set(0, 0.15, 0.17);
    addShadowMesh(sac);

    // Pink tongue tip peeking out
    const tongue = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.025, 0.14, 6), tongueMat);
    tongue.rotation.x = Math.PI / 2;
    tongue.position.set(0, 0.22, 0.27);
    figureGroup.add(tongue);

    // Bulging frog eyes & folded hind legs
    for (const side of [-1, 1]) {
      const eyeOrb = new THREE.Mesh(new THREE.SphereGeometry(0.056, 10, 8), skinMat);
      eyeOrb.position.set(side * 0.1, 0.34, 0.13);
      addShadowMesh(eyeOrb);

      const iris = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 8), eyeMat);
      iris.position.set(side * 0.105, 0.35, 0.175);
      figureGroup.add(iris);

      const leg = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), skinMat);
      leg.scale.set(0.75, 0.72, 1.35);
      leg.position.set(side * 0.21, 0.09, -0.08);
      addShadowMesh(leg);
    }
    return true;
  }

  if (monsterSubclass === 'condor') {
    const plumMat = new THREE.MeshStandardMaterial({
      color: 0x451a03,
      roughness: 0.74,
      metalness: 0.06,
    });
    const ruffMat = new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      roughness: 0.82,
    });
    const headMat = new THREE.MeshStandardMaterial({
      color: 0x991b1b,
      roughness: 0.58,
    });
    const beakMat = new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      roughness: 0.32,
      metalness: 0.15,
    });

    const hoverY = 0.48;
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), plumMat);
    body.scale.set(0.95, 0.9, 1.45);
    body.position.set(0, hoverY, -0.02);
    addShadowMesh(body);

    const ruff = new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.042, 8, 14), ruffMat);
    ruff.position.set(0, hoverY + 0.07, 0.15);
    addShadowMesh(ruff);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.082, 10, 8), headMat);
    head.position.set(0, hoverY + 0.12, 0.21);
    addShadowMesh(head);

    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.11, 6), beakMat);
    beak.rotation.x = Math.PI * 0.62;
    beak.position.set(0, hoverY + 0.09, 0.3);
    figureGroup.add(beak);

    // Tail fan
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.025, 0.18), plumMat);
    tail.position.set(0, hoverY - 0.04, -0.26);
    tail.rotation.x = 0.25;
    addShadowMesh(tail);

    // Broad swept wings
    for (const side of [-1, 1]) {
      const wing = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.03, 0.2), plumMat);
      wing.position.set(side * 0.28, hoverY + 0.08, 0.0);
      wing.rotation.set(0.12, side * -0.22, side * 0.32);
      addShadowMesh(wing);

      const talon = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.1, 5), beakMat);
      talon.rotation.x = Math.PI;
      talon.position.set(side * 0.07, hoverY - 0.16, 0.04);
      figureGroup.add(talon);
    }
    return true;
  }

  if (monsterSubclass === 'filhote_lobo_deserto') {
    const coatMat = new THREE.MeshStandardMaterial({
      color: 0xd97706,
      roughness: 0.78,
      metalness: 0.04,
    });
    const creamMat = new THREE.MeshStandardMaterial({
      color: 0xfde68a,
      roughness: 0.82,
    });
    const eyeMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xca8a04,
      emissiveIntensity: 0.6,
      roughness: 0.2,
    });

    // Agile quadrupedal desert wolf pup
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.17, 0.36), coatMat);
    torso.position.set(0, 0.22, -0.02);
    addShadowMesh(torso);

    const chest = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), creamMat);
    chest.position.set(0, 0.22, 0.13);
    addShadowMesh(chest);

    const head = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.13, 0.16), coatMat);
    head.position.set(0, 0.34, 0.2);
    addShadowMesh(head);

    const snout = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.065, 0.11), creamMat);
    snout.position.set(0, 0.31, 0.31);
    addShadowMesh(snout);

    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.24, 7), creamMat);
    tail.position.set(0, 0.28, -0.25);
    tail.rotation.x = -0.75;
    addShadowMesh(tail);

    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.12, 5), coatMat);
      ear.position.set(side * 0.055, 0.45, 0.18);
      ear.rotation.z = side * -0.18;
      addShadowMesh(ear);

      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 8), eyeMat);
      eye.position.set(side * 0.05, 0.36, 0.28);
      figureGroup.add(eye);

      for (const lz of [-0.14, 0.11]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.02, 0.16, 6), coatMat);
        leg.position.set(side * 0.08, 0.08, lz);
        addShadowMesh(leg);
      }
    }
    return true;
  }

  if (monsterSubclass === 'rocker') {
    const hopperMat = new THREE.MeshStandardMaterial({
      color: 0x65a30d,
      roughness: 0.45,
      metalness: 0.14,
    });
    const bellyMat = new THREE.MeshStandardMaterial({
      color: 0xbef264,
      roughness: 0.52,
    });
    const violinMat = new THREE.MeshStandardMaterial({
      color: 0xb45309,
      roughness: 0.32,
      metalness: 0.12,
    });

    // Upright grasshopper bard body
    const abdomen = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.22, 6, 10), hopperMat);
    abdomen.position.set(0, 0.24, -0.05);
    abdomen.rotation.x = 0.2;
    addShadowMesh(abdomen);

    const chest = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), bellyMat);
    chest.position.set(0, 0.42, 0.02);
    addShadowMesh(chest);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), hopperMat);
    head.position.set(0, 0.58, 0.06);
    addShadowMesh(head);

    // Bent grasshopper hind legs & swept antennae
    for (const side of [-1, 1]) {
      const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.022, 0.26, 6), hopperMat);
      thigh.position.set(side * 0.15, 0.22, -0.06);
      thigh.rotation.set(-0.55, 0, side * -0.25);
      addShadowMesh(thigh);

      const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.015, 0.24, 6), hopperMat);
      shin.position.set(side * 0.17, 0.11, 0.02);
      shin.rotation.x = 0.25;
      addShadowMesh(shin);

      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 8), eyeBlackMat);
      eye.position.set(side * 0.06, 0.6, 0.135);
      figureGroup.add(eye);

      const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.008, 0.22, 5), hopperMat);
      ant.position.set(side * 0.055, 0.74, 0.05);
      ant.rotation.set(-0.35, 0, side * -0.35);
      figureGroup.add(ant);
    }

    // Iconic miniature violin & bow!
    const violinBody = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.18, 0.035), violinMat);
    violinBody.position.set(-0.14, 0.45, 0.14);
    violinBody.rotation.set(0.2, 0.35, 0.35);
    addShadowMesh(violinBody);

    const violinNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.16, 6), woodMat);
    violinNeck.position.set(-0.18, 0.56, 0.19);
    violinNeck.rotation.set(0.2, 0.35, 0.35);
    figureGroup.add(violinNeck);

    const bow = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.32, 5), woodMat);
    bow.position.set(0.02, 0.44, 0.19);
    bow.rotation.set(0.1, 0.1, Math.PI / 2 - 0.2);
    figureGroup.add(bow);
    return true;
  }

  if (monsterSubclass === 'zangao') {
    const yellowMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      roughness: 0.32,
      metalness: 0.18,
    });
    const blackMat = new THREE.MeshStandardMaterial({
      color: 0x18181b,
      roughness: 0.38,
      metalness: 0.25,
    });
    const wingMat = new THREE.MeshStandardMaterial({
      color: 0xfef9c3,
      transparent: true,
      opacity: 0.55,
      roughness: 0.12,
      side: THREE.DoubleSide,
    });

    const hoverY = 0.44;
    // Banded hornet abdomen
    const bands: Array<[number, number, boolean]> = [
      [-0.08, 0.125, true],
      [-0.16, 0.115, false],
      [-0.23, 0.095, true],
      [-0.29, 0.068, false],
    ];
    for (const [bz, br, isYellow] of bands) {
      const seg = new THREE.Mesh(
        new THREE.SphereGeometry(br, 10, 8),
        isYellow ? yellowMat : blackMat,
      );
      seg.position.set(0, hoverY - 0.04, bz);
      addShadowMesh(seg);
    }

    // Metallic venomous stinger
    const stinger = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.14, 6), steelMat);
    stinger.rotation.x = -Math.PI / 2;
    stinger.position.set(0, hoverY - 0.06, -0.37);
    figureGroup.add(stinger);

    // Thorax & head
    const thorax = new THREE.Mesh(new THREE.SphereGeometry(0.115, 10, 8), blackMat);
    thorax.position.set(0, hoverY + 0.02, 0.06);
    addShadowMesh(thorax);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), yellowMat);
    head.position.set(0, hoverY + 0.03, 0.19);
    addShadowMesh(head);

    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), blackMat);
      eye.position.set(side * 0.055, hoverY + 0.05, 0.24);
      figureGroup.add(eye);

      const wing = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.13), wingMat);
      wing.position.set(side * 0.21, hoverY + 0.14, 0.0);
      wing.rotation.set(-0.35, side * -0.2, side * 0.35);
      figureGroup.add(wing);
    }
    return true;
  }

  if (monsterSubclass === 'esqueleto_bestiario') {
    const boneMat = new THREE.MeshStandardMaterial({
      color: 0xe7e5e4,
      roughness: 0.65,
      metalness: 0.08,
    });
    const clothMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.85,
      metalness: 0.05,
    });
    const magicEyeMat = new THREE.MeshStandardMaterial({
      color: 0xa855f7,
      emissive: 0x9333ea,
      emissiveIntensity: 1.1,
      roughness: 0.15,
    });

    // Leg bones grounded at y = 0
    for (const lx of [-0.08, 0.08]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.02, 0.3, 6), boneMat);
      leg.position.set(lx, 0.15, 0);
      addShadowMesh(leg);
    }

    // Pelvis & spine
    const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.07, 0.11), boneMat);
    pelvis.position.set(0, 0.31, 0);
    addShadowMesh(pelvis);

    const spine = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.28, 6), boneMat);
    spine.position.set(0, 0.46, 0);
    addShadowMesh(spine);

    // Ribcage
    for (const ry of [0.42, 0.48, 0.54]) {
      const rib = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.014, 6, 12), boneMat);
      rib.rotation.x = Math.PI / 2;
      rib.scale.set(1.05, 0.72, 1.0);
      rib.position.set(0, ry, 0.01);
      addShadowMesh(rib);
    }

    // Tattered pauldrons
    for (const side of [-1, 1]) {
      const pauldron = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 8), clothMat);
      pauldron.scale.set(1.1, 0.7, 1.0);
      pauldron.position.set(side * 0.15, 0.56, 0);
      addShadowMesh(pauldron);
    }

    // Skull + violet Magic Sense eye glints
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.115, 12, 10), boneMat);
    skull.scale.set(0.95, 1.08, 1.0);
    skull.position.set(0, 0.69, 0.02);
    addShadowMesh(skull);

    for (const ex of [-0.04, 0.04]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), magicEyeMat);
      eye.position.set(ex, 0.7, 0.115);
      figureGroup.add(eye);
    }

    // Rusty sword held forward
    const swordGroup = new THREE.Group();
    swordGroup.position.set(0.2, 0.44, 0.12);
    swordGroup.rotation.x = 0.55;
    const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.12, 6), woodMat);
    swordGroup.add(hilt);
    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.02, 0.025), steelMat);
    guard.position.y = 0.06;
    swordGroup.add(guard);
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.36, 0.015), steelMat);
    blade.position.y = 0.25;
    swordGroup.add(blade);
    addShadowMesh(swordGroup);
    return true;
  }

  if (monsterSubclass === 'mandragora') {
    const soilMat = new THREE.MeshStandardMaterial({
      color: 0x573b26,
      roughness: 0.94,
      metalness: 0.02,
    });
    const rootMat = new THREE.MeshStandardMaterial({
      color: 0xb59b6d,
      roughness: 0.84,
      metalness: 0.04,
    });
    const leafMat = new THREE.MeshStandardMaterial({
      color: 0x15803d,
      roughness: 0.68,
      metalness: 0.05,
    });
    const petalMat = new THREE.MeshStandardMaterial({
      color: 0xbe123c,
      emissive: 0x881337,
      emissiveIntensity: 0.25,
      roughness: 0.34,
      metalness: 0.06,
      side: THREE.DoubleSide,
    });
    const pistilMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xd97706,
      emissiveIntensity: 0.75,
      roughness: 0.2,
    });
    const fangMat = new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      roughness: 0.32,
      metalness: 0.08,
    });

    // Earthy soil mound grounded at y = 0
    const mound = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.34, 0.12, 12), soilMat);
    mound.position.y = 0.06;
    addShadowMesh(mound);

    // Bulbous rooted stem
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), rootMat);
    bulb.scale.set(1.0, 1.25, 1.0);
    bulb.position.y = 0.22;
    addShadowMesh(bulb);

    const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.12, 0.24, 9), leafMat);
    stalk.position.y = 0.38;
    addShadowMesh(stalk);

    // Wide radial serrated leaves
    for (let i = 0; i < 5; i++) {
      const ang = (i / 5) * Math.PI * 2 + 0.3;
      const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.34, 4), leafMat);
      leaf.scale.set(1.15, 1.0, 0.24);
      leaf.position.set(Math.cos(ang) * 0.21, 0.24, Math.sin(ang) * 0.21);
      leaf.rotation.set(Math.sin(ang) * 1.05, -ang, -Math.cos(ang) * 1.05);
      addShadowMesh(leaf);
    }

    // Crimson carnivorous flower crown
    const mawPts = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.08, 0.02),
      new THREE.Vector2(0.18, 0.12),
      new THREE.Vector2(0.24, 0.22),
      new THREE.Vector2(0.19, 0.25),
    ];
    const maw = new THREE.Mesh(new THREE.LatheGeometry(mawPts, 14), petalMat);
    maw.position.set(0, 0.44, 0.02);
    maw.rotation.x = 0.28;
    addShadowMesh(maw);

    const pistil = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), pistilMat);
    pistil.position.set(0, 0.56, 0.05);
    figureGroup.add(pistil);

    // Ring of ivory fangs around the flower rim
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2;
      const fang = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.075, 5), fangMat);
      fang.position.set(Math.cos(ang) * 0.17, 0.64, 0.08 + Math.sin(ang) * 0.15);
      fang.rotation.x = 0.35;
      addShadowMesh(fang);
    }

    // Two arched whipping vine tendrils
    for (const side of [-1, 1]) {
      const vineArc = new THREE.Mesh(
        new THREE.TorusGeometry(0.18, 0.024, 6, 12, Math.PI * 1.15),
        leafMat,
      );
      vineArc.position.set(side * 0.24, 0.32, 0.1);
      vineArc.rotation.set(0.35, side * -0.5, side * 0.4);
      addShadowMesh(vineArc);

      const vineTip = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.12, 6), petalMat);
      vineTip.position.set(side * 0.36, 0.44, 0.2);
      vineTip.rotation.set(0.9, 0, side * -0.5);
      addShadowMesh(vineTip);
    }
    return true;
  }

  if (monsterSubclass === 'poporing') {
    const slimeMat = new THREE.MeshStandardMaterial({
      color: 0x22c55e,
      emissive: 0x15803d,
      emissiveIntensity: 0.32,
      transparent: true,
      opacity: 0.85,
      roughness: 0.12,
      metalness: 0.05,
    });
    const coreMat = new THREE.MeshStandardMaterial({
      color: 0xa3e635,
      emissive: 0x65a30d,
      emissiveIntensity: 0.9,
      roughness: 0.18,
    });
    const bubbleMat = new THREE.MeshStandardMaterial({
      color: 0x86efac,
      emissive: 0x22c55e,
      emissiveIntensity: 0.55,
      transparent: true,
      opacity: 0.78,
      roughness: 0.1,
    });
    const highlightMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xd9f99d,
      emissiveIntensity: 0.45,
      roughness: 0.1,
      transparent: true,
      opacity: 0.75,
    });

    const dropPts = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.26, 0.0),
      new THREE.Vector2(0.32, 0.1),
      new THREE.Vector2(0.3, 0.24),
      new THREE.Vector2(0.21, 0.37),
      new THREE.Vector2(0.1, 0.48),
      new THREE.Vector2(0.025, 0.55),
      new THREE.Vector2(0.0, 0.57),
    ];
    const blob = new THREE.Mesh(new THREE.LatheGeometry(dropPts, 20), slimeMat);
    addShadowMesh(blob);

    const core = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 10), coreMat);
    core.position.set(0, 0.19, 0);
    figureGroup.add(core);

    const gloss = new THREE.Mesh(new THREE.SphereGeometry(0.058, 8, 8), highlightMat);
    gloss.scale.set(0.7, 1.35, 0.7);
    gloss.position.set(-0.12, 0.34, 0.14);
    figureGroup.add(gloss);

    for (const ex of [-0.09, 0.09]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 8), eyeBlackMat);
      eye.position.set(ex, 0.22, 0.265);
      figureGroup.add(eye);
    }

    // Toxic acid bubbles & droplets orbiting flanks
    for (const [bx, by, bz, br] of [
      [-0.24, 0.14, 0.15, 0.048],
      [0.24, 0.28, -0.06, 0.052],
      [0.18, 0.09, 0.2, 0.036],
    ] as const) {
      const bubble = new THREE.Mesh(new THREE.SphereGeometry(br, 8, 8), bubbleMat);
      bubble.position.set(bx, by, bz);
      figureGroup.add(bubble);
    }
    return true;
  }

  if (monsterSubclass === 'rabo_de_verme') {
    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0xa3a36a,
      roughness: 0.78,
      metalness: 0.04,
    });
    const bellyMat = new THREE.MeshStandardMaterial({
      color: 0xe7e2b8,
      roughness: 0.82,
      metalness: 0.03,
    });
    const stalkMat = new THREE.MeshStandardMaterial({
      color: 0x22c55e,
      roughness: 0.56,
      metalness: 0.05,
    });
    const sensorMat = new THREE.MeshStandardMaterial({
      color: 0xbef264,
      emissive: 0x84cc16,
      emissiveIntensity: 0.85,
      roughness: 0.18,
    });

    // Small compact rodent-plant body low to the ground
    const torso = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 10), bodyMat);
    torso.scale.set(1.0, 0.82, 1.25);
    torso.position.set(0, 0.15, -0.02);
    addShadowMesh(torso);

    const belly = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), bellyMat);
    belly.position.set(0, 0.12, 0.06);
    addShadowMesh(belly);

    // 4 tiny paws grounded at y = 0
    for (const sx of [-0.11, 0.11]) {
      for (const sz of [-0.11, 0.1]) {
        const paw = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 6), bodyMat);
        paw.scale.set(1.0, 0.65, 1.2);
        paw.position.set(sx, 0.028, sz);
        addShadowMesh(paw);
      }
    }

    // Snouted rodent head + round ears
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.115, 10, 8), bodyMat);
    head.scale.set(0.95, 0.88, 1.22);
    head.position.set(0, 0.21, 0.18);
    addShadowMesh(head);

    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 8), eyeBlackMat);
    nose.position.set(0, 0.21, 0.31);
    figureGroup.add(nose);

    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.044, 8, 6), bodyMat);
      ear.scale.set(0.6, 1.0, 0.85);
      ear.position.set(side * 0.085, 0.3, 0.15);
      addShadowMesh(ear);

      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), eyeBlackMat);
      eye.position.set(side * 0.058, 0.24, 0.26);
      figureGroup.add(eye);
    }

    // Leafy collar ruff
    for (let i = 0; i < 4; i++) {
      const ang = (i / 4) * Math.PI * 2 + 0.4;
      const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.14, 4), stalkMat);
      leaf.scale.set(1.0, 1.0, 0.3);
      leaf.position.set(Math.cos(ang) * 0.13, 0.23, 0.06 + Math.sin(ang) * 0.08);
      leaf.rotation.set(0.5, 0, -Math.cos(ang) * 0.8);
      addShadowMesh(leaf);
    }

    // Signature super-long straight vertical stalk-tail pointing straight up!
    const tailBase = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.052, 0.28, 8), stalkMat);
    tailBase.position.set(0, 0.31, -0.17);
    addShadowMesh(tailBase);

    const tailUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.036, 0.46, 8), stalkMat);
    tailUpper.position.set(0, 0.67, -0.17);
    addShadowMesh(tailUpper);

    // Small lateral leaves along stalk + glowing magic-sensor tip tuft
    for (const [ly, side] of [
      [0.48, -1],
      [0.64, 1],
    ] as const) {
      const twigLeaf = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.13, 4), stalkMat);
      twigLeaf.scale.set(1.0, 1.0, 0.3);
      twigLeaf.position.set(side * 0.055, ly, -0.17);
      twigLeaf.rotation.z = side * -1.0;
      addShadowMesh(twigLeaf);
    }

    const tipOrb = new THREE.Mesh(new THREE.OctahedronGeometry(0.058, 0), sensorMat);
    tipOrb.position.set(0, 0.93, -0.17);
    addShadowMesh(tipOrb);
    return true;
  }

  if (monsterSubclass === 'zumbi') {
    const fleshMat = new THREE.MeshStandardMaterial({
      color: 0x6b7c59,
      roughness: 0.88,
      metalness: 0.04,
    });
    const ragMat = new THREE.MeshStandardMaterial({
      color: 0x3f3a36,
      roughness: 0.94,
      metalness: 0.03,
    });
    const shroudMat = new THREE.MeshStandardMaterial({
      color: 0x57534e,
      roughness: 0.9,
      metalness: 0.04,
    });
    const rotEyeMat = new THREE.MeshStandardMaterial({
      color: 0xd9f99d,
      emissive: 0x84cc16,
      emissiveIntensity: 1.05,
      roughness: 0.14,
    });

    // Staggered legs grounded at y = 0
    const leftLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.038, 0.34, 7), ragMat);
    leftLeg.position.set(-0.085, 0.17, 0.03);
    leftLeg.rotation.x = 0.12;
    addShadowMesh(leftLeg);

    const rightLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.038, 0.34, 7), ragMat);
    rightLeg.position.set(0.09, 0.17, -0.04);
    rightLeg.rotation.x = -0.14;
    addShadowMesh(rightLeg);

    // Hunched decaying torso + tattered burial shroud
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.3, 0.15), ragMat);
    torso.position.set(0, 0.44, 0.03);
    torso.rotation.x = 0.24;
    addShadowMesh(torso);

    const shroud = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.24, 6), shroudMat);
    shroud.position.set(0, 0.31, 0.0);
    addShadowMesh(shroud);

    // Tilted gaunt head with sunken hollow glowing eyes
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.115, 10, 9), fleshMat);
    head.scale.set(0.92, 1.08, 0.96);
    head.position.set(0.02, 0.66, 0.09);
    head.rotation.z = -0.18;
    addShadowMesh(head);

    for (const ex of [-0.038, 0.042]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), rotEyeMat);
      eye.position.set(0.02 + ex, 0.67, 0.185);
      figureGroup.add(eye);
    }

    // Outstretched grasping zombie arms reaching forward
    for (const side of [-1, 1]) {
      const upperArm = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.03, 0.28, 7), fleshMat);
      upperArm.position.set(side * 0.16, 0.52, 0.16);
      upperArm.rotation.set(1.38, 0, side * -0.08);
      addShadowMesh(upperArm);

      const ragStrip = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.14, 0.02), shroudMat);
      ragStrip.position.set(side * 0.17, 0.44, 0.17);
      addShadowMesh(ragStrip);

      const clawHand = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 6), fleshMat);
      clawHand.scale.set(0.9, 0.7, 1.35);
      clawHand.position.set(side * 0.15, 0.54, 0.31);
      addShadowMesh(clawHand);
    }
    return true;
  }

  if (monsterSubclass === 'jiboia') {
    const scaleMat = new THREE.MeshStandardMaterial({
      color: 0x15803d,
      roughness: 0.34,
      metalness: 0.14,
    });
    const bandMat = new THREE.MeshStandardMaterial({
      color: 0x14532d,
      roughness: 0.46,
      metalness: 0.12,
    });
    const bellyMat = new THREE.MeshStandardMaterial({
      color: 0xbef264,
      roughness: 0.52,
      metalness: 0.05,
    });
    const eyeMat = new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xd97706,
      emissiveIntensity: 0.9,
      roughness: 0.15,
    });
    const tongueMat = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xb91c1c,
      emissiveIntensity: 0.45,
      roughness: 0.25,
    });

    // Lower heavy coil resting flush on y = 0
    const lowerCoil = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.075, 10, 20), scaleMat);
    lowerCoil.rotation.x = Math.PI / 2;
    lowerCoil.position.y = 0.075;
    addShadowMesh(lowerCoil);

    // Upper tighter coil
    const upperCoil = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.064, 10, 18), bandMat);
    upperCoil.rotation.x = Math.PI / 2;
    upperCoil.position.y = 0.19;
    addShadowMesh(upperCoil);

    // Raised S-curved striking neck
    const neckLower = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.068, 0.24, 9), scaleMat);
    neckLower.position.set(0, 0.32, -0.02);
    neckLower.rotation.x = -0.25;
    addShadowMesh(neckLower);

    const neckUpper = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.058, 0.22, 9), scaleMat);
    neckUpper.position.set(0, 0.5, 0.02);
    neckUpper.rotation.x = 0.32;
    addShadowMesh(neckUpper);

    // Belly accent stripe on raised neck
    const neckBelly = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.044, 0.28, 7), bellyMat);
    neckBelly.position.set(0, 0.41, 0.035);
    neckBelly.rotation.x = 0.06;
    addShadowMesh(neckBelly);

    // Sculpted viper head + golden eyes + forked crimson tongue
    const head = new THREE.Mesh(new THREE.ConeGeometry(0.105, 0.22, 6), scaleMat);
    head.scale.set(1.15, 1.0, 0.72);
    head.rotation.x = Math.PI / 2 + 0.12;
    head.position.set(0, 0.59, 0.14);
    addShadowMesh(head);

    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 8), eyeMat);
      eye.position.set(side * 0.062, 0.62, 0.15);
      figureGroup.add(eye);

      const fork = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.09, 5), tongueMat);
      fork.position.set(side * 0.018, 0.56, 0.28);
      fork.rotation.set(Math.PI / 2, 0, side * -0.32);
      figureGroup.add(fork);
    }

    // Raised curled tail tip
    const tailTip = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.18, 7), bandMat);
    tailTip.position.set(-0.24, 0.16, -0.16);
    tailTip.rotation.set(-0.3, 0, 0.55);
    addShadowMesh(tailTip);
    return true;
  }

  if (monsterSubclass === 'creamy') {
    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0xc084fc,
      emissive: 0x7e22ce,
      emissiveIntensity: 0.22,
      roughness: 0.42,
      metalness: 0.12,
    });
    const wingMat = new THREE.MeshStandardMaterial({
      color: 0xf472b6,
      emissive: 0xdb2777,
      emissiveIntensity: 0.34,
      transparent: true,
      opacity: 0.84,
      roughness: 0.16,
      metalness: 0.18,
      side: THREE.DoubleSide,
    });
    const wingTrimMat = new THREE.MeshStandardMaterial({
      color: 0xfde047,
      emissive: 0xeab308,
      emissiveIntensity: 0.85,
      roughness: 0.14,
      metalness: 0.3,
    });

    const hoverY = 0.48;

    // Slender fairy-butterfly body
    const thorax = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), bodyMat);
    thorax.scale.set(0.88, 1.05, 1.15);
    thorax.position.set(0, hoverY, 0.02);
    addShadowMesh(thorax);

    const abdomen = new THREE.Mesh(new THREE.ConeGeometry(0.068, 0.22, 8), bodyMat);
    abdomen.rotation.x = -Math.PI / 2 - 0.35;
    abdomen.position.set(0, hoverY - 0.08, -0.12);
    addShadowMesh(abdomen);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 8), bodyMat);
    head.position.set(0, hoverY + 0.08, 0.12);
    addShadowMesh(head);

    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 8), eyeBlackMat);
      eye.position.set(side * 0.044, hoverY + 0.09, 0.185);
      figureGroup.add(eye);

      // Curved golden antennae
      const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.01, 0.14, 5), wingTrimMat);
      ant.position.set(side * 0.045, hoverY + 0.18, 0.15);
      ant.rotation.set(0.35, 0, side * -0.45);
      figureGroup.add(ant);

      const antTip = new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 6), wingTrimMat);
      antTip.position.set(side * 0.075, hoverY + 0.24, 0.17);
      figureGroup.add(antTip);

      // Upper iridescent butterfly wings
      const upperWing = new THREE.Mesh(new THREE.CircleGeometry(0.24, 14), wingMat);
      upperWing.scale.set(1.18, 0.82, 1.0);
      upperWing.position.set(side * 0.24, hoverY + 0.14, -0.02);
      upperWing.rotation.set(0.12, side * -0.35, side * 0.38);
      addShadowMesh(upperWing);

      // Golden wing eye-spot
      const spot = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 8), wingTrimMat);
      spot.scale.set(1.0, 1.0, 0.25);
      spot.position.set(side * 0.28, hoverY + 0.16, 0.01);
      spot.rotation.y = side * -0.35;
      figureGroup.add(spot);

      // Lower teardrop butterfly wings
      const lowerWing = new THREE.Mesh(new THREE.CircleGeometry(0.16, 12), wingMat);
      lowerWing.scale.set(0.95, 1.15, 1.0);
      lowerWing.position.set(side * 0.16, hoverY - 0.06, -0.06);
      lowerWing.rotation.set(-0.08, side * -0.32, side * -0.45);
      addShadowMesh(lowerWing);
    }
    return true;
  }

  if (monsterSubclass === 'esporo' || monsterSubclass === 'esporo_venenoso') {
    const isPoison = monsterSubclass === 'esporo_venenoso';
    const scale = isPoison ? 1.14 : 1.0;

    const stalkMat = new THREE.MeshStandardMaterial({
      color: isPoison ? 0xc4b5fd : 0xfef3c7,
      roughness: 0.84,
      metalness: 0.03,
    });
    const capMat = new THREE.MeshStandardMaterial({
      color: isPoison ? 0x581c87 : 0xdc2626,
      emissive: isPoison ? 0x3b0764 : 0x7f1d1d,
      emissiveIntensity: isPoison ? 0.35 : 0.16,
      roughness: 0.28,
      metalness: 0.08,
    });
    const gillMat = new THREE.MeshStandardMaterial({
      color: isPoison ? 0x86efac : 0xfde68a,
      roughness: 0.78,
      metalness: 0.02,
    });
    const spotMat = new THREE.MeshStandardMaterial({
      color: isPoison ? 0xa3e635 : 0xfffbeb,
      emissive: isPoison ? 0x65a30d : 0x000000,
      emissiveIntensity: isPoison ? 0.85 : 0.0,
      roughness: isPoison ? 0.2 : 0.65,
    });
    const eyeMat = isPoison
      ? new THREE.MeshStandardMaterial({
          color: 0xf0abfc,
          emissive: 0xd946ef,
          emissiveIntensity: 0.95,
          roughness: 0.15,
        })
      : eyeBlackMat;

    const group = new THREE.Group();
    group.scale.setScalar(scale);

    // Stubby mushroom feet grounded at y = 0
    for (const fx of [-0.085, 0.085]) {
      const foot = new THREE.Mesh(new THREE.SphereGeometry(0.058, 8, 6), stalkMat);
      foot.scale.set(1.0, 0.65, 1.3);
      foot.position.set(fx, 0.038, 0.03);
      group.add(foot);
    }

    // Chubby stalk
    const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.165, 0.34, 12), stalkMat);
    stalk.position.y = 0.2;
    group.add(stalk);

    // Mischievous eyes on stalk
    for (const ex of [-0.055, 0.055]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 8), eyeMat);
      eye.position.set(ex, 0.22, 0.145);
      group.add(eye);
    }

    // Underside gill disc
    const gills = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.26, 0.04, 16), gillMat);
    gills.position.y = 0.37;
    group.add(gills);

    // Giant domed mushroom cap
    const cap = new THREE.Mesh(
      new THREE.SphereGeometry(0.34, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.56),
      capMat,
    );
    cap.scale.set(1.0, 0.88, 1.0);
    cap.position.y = 0.36;
    group.add(cap);

    // Cap warts / toxic glowing spikes
    for (const [ang, elev, r] of [
      [0.3, 0.54, 0.24],
      [1.5, 0.58, 0.2],
      [2.8, 0.53, 0.24],
      [4.1, 0.59, 0.19],
      [5.3, 0.54, 0.23],
      [0.0, 0.66, 0.03],
    ] as const) {
      const wart = isPoison
        ? new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.095, 6), spotMat)
        : new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 6), spotMat);
      wart.position.set(Math.cos(ang) * r, elev, Math.sin(ang) * r);
      if (isPoison && r > 0.05) {
        wart.rotation.set(Math.sin(ang) * 0.5, 0, -Math.cos(ang) * 0.5);
      }
      group.add(wart);
    }

    addShadowMesh(group);
    return true;
  }

  if (monsterSubclass === 'andre') {
    const amberMat = new THREE.MeshStandardMaterial({
      color: 0xd97706,
      roughness: 0.28,
      metalness: 0.24,
    });
    const stripeMat = new THREE.MeshStandardMaterial({
      color: 0x78350f,
      roughness: 0.36,
      metalness: 0.2,
    });
    const mandMat = new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      roughness: 0.3,
      metalness: 0.15,
    });

    // 3-segment ant body: gaster (abdomen), thorax, head
    const gaster = new THREE.Mesh(new THREE.SphereGeometry(0.18, 12, 10), amberMat);
    gaster.scale.set(0.95, 0.88, 1.32);
    gaster.position.set(0, 0.23, -0.22);
    gaster.rotation.x = 0.24;
    addShadowMesh(gaster);

    // Chitin stripes on gaster
    for (const gz of [-0.18, -0.28]) {
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.022, 6, 14), stripeMat);
      band.position.set(0, 0.23, gz);
      addShadowMesh(band);
    }

    const thorax = new THREE.Mesh(new THREE.SphereGeometry(0.115, 10, 8), stripeMat);
    thorax.scale.set(0.85, 0.85, 1.25);
    thorax.position.set(0, 0.19, 0.04);
    addShadowMesh(thorax);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.125, 10, 8), amberMat);
    head.scale.set(1.12, 0.92, 1.05);
    head.position.set(0, 0.24, 0.23);
    addShadowMesh(head);

    // Compound eyes, bent antennae, large pincer mandibles & 6 legs grounded at y = 0
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 8), eyeBlackMat);
      eye.position.set(side * 0.09, 0.27, 0.29);
      figureGroup.add(eye);

      const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.01, 0.18, 5), stripeMat);
      ant.position.set(side * 0.065, 0.37, 0.3);
      ant.rotation.set(0.5, 0, side * -0.4);
      addShadowMesh(ant);

      const pincer = new THREE.Mesh(new THREE.ConeGeometry(0.034, 0.17, 6), mandMat);
      pincer.position.set(side * 0.075, 0.2, 0.38);
      pincer.rotation.set(Math.PI / 2, 0, side * 0.38);
      addShadowMesh(pincer);

      for (const lz of [-0.08, 0.04, 0.15]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.012, 0.24, 6), stripeMat);
        leg.position.set(side * 0.19, 0.1, lz);
        leg.rotation.z = side * 0.65;
        addShadowMesh(leg);
      }
    }
    return true;
  }

  if (monsterSubclass === 'muka') {
    const cactusMat = new THREE.MeshStandardMaterial({
      color: 0x4d7c0f,
      roughness: 0.8,
      metalness: 0.04,
    });
    const ribMat = new THREE.MeshStandardMaterial({
      color: 0x365314,
      roughness: 0.84,
      metalness: 0.04,
    });
    const spineMat = new THREE.MeshStandardMaterial({
      color: 0xfef9c3,
      roughness: 0.42,
      metalness: 0.05,
    });
    const flowerMat = new THREE.MeshStandardMaterial({
      color: 0xfb7185,
      emissive: 0xe11d48,
      emissiveIntensity: 0.35,
      roughness: 0.3,
    });

    // Two thick cactus feet grounded at y = 0
    for (const fx of [-0.09, 0.09]) {
      const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.075, 0.14, 8), cactusMat);
      foot.position.set(fx, 0.07, 0);
      addShadowMesh(foot);
    }

    // Tall bipedal ridged cactus trunk
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 0.56, 10), cactusMat);
    trunk.position.y = 0.4;
    addShadowMesh(trunk);

    const crown = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), cactusMat);
    crown.position.y = 0.68;
    addShadowMesh(crown);

    // 6 vertical cactus ridges + needle tufts
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2;
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.52, 0.055), ribMat);
      rib.position.set(Math.cos(ang) * 0.16, 0.41, Math.sin(ang) * 0.16);
      rib.rotation.y = -ang;
      addShadowMesh(rib);

      for (const sy of [0.28, 0.5]) {
        const needle = new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.09, 4), spineMat);
        needle.position.set(Math.cos(ang) * 0.21, sy, Math.sin(ang) * 0.21);
        needle.rotation.set(Math.sin(ang) * 1.4, 0, -Math.cos(ang) * 1.4);
        addShadowMesh(needle);
      }
    }

    // Classic raised bent cactus arms
    for (const side of [-1, 1]) {
      const armOut = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.06, 0.18, 8), cactusMat);
      armOut.position.set(side * 0.23, 0.42, 0);
      armOut.rotation.z = side * Math.PI / 2;
      addShadowMesh(armOut);

      const armUp = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.058, 0.22, 8), cactusMat);
      armUp.position.set(side * 0.3, 0.52, 0);
      addShadowMesh(armUp);

      const armCap = new THREE.Mesh(new THREE.SphereGeometry(0.052, 8, 6), cactusMat);
      armCap.position.set(side * 0.3, 0.63, 0);
      addShadowMesh(armCap);

      // Grumpy eyes
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 8), eyeBlackMat);
      eye.position.set(side * 0.06, 0.54, 0.175);
      figureGroup.add(eye);
    }

    // Desert pink flower blooming atop crown
    for (let i = 0; i < 5; i++) {
      const ang = (i / 5) * Math.PI * 2;
      const petal = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.11, 5), flowerMat);
      petal.position.set(Math.cos(ang) * 0.055, 0.85, Math.sin(ang) * 0.055);
      petal.rotation.set(Math.sin(ang) * 0.55, 0, -Math.cos(ang) * 0.55);
      addShadowMesh(petal);
    }
    return true;
  }

  if (monsterSubclass === 'besouro_chifre') {
    const onyxMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.2,
      metalness: 0.65,
    });
    const armorMat = new THREE.MeshStandardMaterial({
      color: 0x475569,
      roughness: 0.26,
      metalness: 0.58,
    });
    const hornMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      roughness: 0.22,
      metalness: 0.72,
    });
    const eyeMat = new THREE.MeshStandardMaterial({
      color: 0xf97316,
      emissive: 0xea580c,
      emissiveIntensity: 0.9,
      roughness: 0.16,
    });

    const group = new THREE.Group();
    group.scale.setScalar(1.18);

    // Heavy armored domed onyx carapace + layered steel ridge plates
    const carapace = new THREE.Mesh(
      new THREE.SphereGeometry(0.25, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.62),
      onyxMat,
    );
    carapace.scale.set(1.12, 0.9, 1.32);
    carapace.position.set(0, 0.11, -0.05);
    group.add(carapace);

    for (const pz of [-0.14, 0.02]) {
      const ridge = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.028, 6, 14, Math.PI), armorMat);
      ridge.position.set(0, 0.16, pz);
      group.add(ridge);
    }

    // Thick armored head shield
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.15, 0.18), armorMat);
    head.position.set(0, 0.17, 0.23);
    group.add(head);

    // Signature massive curved forked horn jutting far forward!
    const hornShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.055, 0.28, 8), hornMat);
    hornShaft.position.set(0, 0.25, 0.37);
    hornShaft.rotation.x = 1.05;
    group.add(hornShaft);

    for (const side of [-1, 1]) {
      const prong = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.2, 6), hornMat);
      prong.position.set(side * 0.065, 0.36, 0.48);
      prong.rotation.set(0.45, 0, side * -0.45);
      group.add(prong);

      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 8), eyeMat);
      eye.position.set(side * 0.095, 0.21, 0.31);
      group.add(eye);

      // 6 sturdy armored legs grounded at y = 0
      for (const lz of [-0.18, -0.01, 0.16]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.018, 0.22, 6), armorMat);
        leg.position.set(side * 0.26, 0.09, lz);
        leg.rotation.z = side * 0.62;
        group.add(leg);
      }
    }

    addShadowMesh(group);
    return true;
  }

  if (monsterSubclass === 'pecopeco') {
    const featherMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      roughness: 0.76,
      metalness: 0.05,
    });
    const plumeMat = new THREE.MeshStandardMaterial({
      color: 0xea580c,
      roughness: 0.72,
      metalness: 0.06,
    });
    const crestMat = new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      roughness: 0.5,
      metalness: 0.06,
    });
    const beakMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      roughness: 0.26,
      metalness: 0.12,
    });

    // Long muscular runner legs grounded at y = 0
    for (const side of [-1, 1]) {
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.025, 0.14), beakMat);
      foot.position.set(side * 0.1, 0.012, 0.03);
      addShadowMesh(foot);

      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.02, 0.32, 7), beakMat);
      leg.position.set(side * 0.1, 0.17, 0);
      addShadowMesh(leg);

      // Folded side wings
      const wing = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), plumeMat);
      wing.scale.set(0.42, 0.85, 1.38);
      wing.position.set(side * 0.18, 0.4, -0.02);
      addShadowMesh(wing);
    }

    // Plump golden-orange runner body
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), featherMat);
    body.scale.set(0.95, 0.9, 1.32);
    body.position.set(0, 0.39, -0.02);
    addShadowMesh(body);

    // Sweeping tail feather fan
    for (const ang of [-0.35, 0, 0.35]) {
      const tail = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.28, 5), plumeMat);
      tail.position.set(Math.sin(ang) * 0.08, 0.46, -0.32);
      tail.rotation.set(-1.05, ang, 0);
      addShadowMesh(tail);
    }

    // Long upright neck + head + crimson crest + curved beak
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.085, 0.3, 9), featherMat);
    neck.position.set(0, 0.61, 0.14);
    neck.rotation.x = 0.22;
    addShadowMesh(neck);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.105, 10, 8), featherMat);
    head.position.set(0, 0.77, 0.19);
    addShadowMesh(head);

    const crest = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.15, 5), crestMat);
    crest.scale.set(0.45, 1.0, 1.3);
    crest.position.set(0, 0.89, 0.16);
    crest.rotation.x = -0.35;
    addShadowMesh(crest);

    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.16, 6), beakMat);
    beak.position.set(0, 0.75, 0.32);
    beak.rotation.x = Math.PI / 2 + 0.18;
    addShadowMesh(beak);

    for (const ex of [-0.068, 0.068]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 8), eyeBlackMat);
      eye.position.set(ex, 0.79, 0.26);
      figureGroup.add(eye);
    }
    return true;
  }

  if (monsterSubclass === 'yoyo') {
    const furMat = new THREE.MeshStandardMaterial({
      color: 0x78350f,
      roughness: 0.82,
      metalness: 0.04,
    });
    const tanMat = new THREE.MeshStandardMaterial({
      color: 0xfde68a,
      roughness: 0.78,
      metalness: 0.03,
    });
    const bananaMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xca8a04,
      emissiveIntensity: 0.25,
      roughness: 0.28,
      metalness: 0.05,
    });

    // Agile monkey legs grounded at y = 0
    for (const side of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.032, 0.2, 7), furMat);
      leg.position.set(side * 0.085, 0.1, 0);
      addShadowMesh(leg);

      const foot = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 6), tanMat);
      foot.scale.set(1.0, 0.55, 1.35);
      foot.position.set(side * 0.085, 0.024, 0.03);
      addShadowMesh(foot);
    }

    // Torso + warm tan belly patch
    const torso = new THREE.Mesh(new THREE.SphereGeometry(0.145, 10, 8), furMat);
    torso.scale.set(0.95, 1.18, 0.88);
    torso.position.set(0, 0.3, 0);
    addShadowMesh(torso);

    const belly = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), tanMat);
    belly.scale.set(0.9, 1.05, 0.5);
    belly.position.set(0, 0.29, 0.085);
    addShadowMesh(belly);

    // Head + tan muzzle + round monkey ears
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 9), furMat);
    head.position.set(0, 0.51, 0.03);
    addShadowMesh(head);

    const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 8), tanMat);
    muzzle.scale.set(1.1, 0.85, 0.78);
    muzzle.position.set(0, 0.48, 0.12);
    addShadowMesh(muzzle);

    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 6), furMat);
      ear.scale.set(0.5, 1.0, 0.85);
      ear.position.set(side * 0.125, 0.53, 0.02);
      addShadowMesh(ear);

      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 8), eyeBlackMat);
      eye.position.set(side * 0.046, 0.54, 0.135);
      figureGroup.add(eye);
    }

    // Left arm down, right arm raised clutching a curved throwing banana!
    const leftArm = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.028, 0.22, 7), furMat);
    leftArm.position.set(-0.17, 0.32, 0.03);
    leftArm.rotation.z = 0.35;
    addShadowMesh(leftArm);

    const rightArm = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.028, 0.22, 7), furMat);
    rightArm.position.set(0.18, 0.42, 0.08);
    rightArm.rotation.set(-0.4, 0, -0.95);
    addShadowMesh(rightArm);

    const banana = new THREE.Mesh(
      new THREE.TorusGeometry(0.075, 0.022, 6, 10, Math.PI * 0.9),
      bananaMat,
    );
    banana.position.set(0.25, 0.52, 0.14);
    banana.rotation.set(0.3, 0.4, -0.5);
    addShadowMesh(banana);

    // Expressive curled monkey tail arching behind
    const tail = new THREE.Mesh(
      new THREE.TorusGeometry(0.15, 0.024, 6, 14, Math.PI * 1.3),
      furMat,
    );
    tail.position.set(0, 0.34, -0.18);
    tail.rotation.y = Math.PI / 2;
    addShadowMesh(tail);
    return true;
  }

  if (monsterSubclass === 'salgueiro_anciao') {
    const barkMat = new THREE.MeshStandardMaterial({
      color: 0x5c1916,
      roughness: 0.92,
      metalness: 0.06,
    });
    const emberMat = new THREE.MeshStandardMaterial({
      color: 0xf97316,
      emissive: 0xea580c,
      emissiveIntensity: 1.15,
      roughness: 0.16,
    });
    const canopyMat = new THREE.MeshStandardMaterial({
      color: 0xb91c1c,
      emissive: 0x7f1d1d,
      emissiveIntensity: 0.35,
      roughness: 0.68,
      metalness: 0.05,
    });
    const flameTipMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.05,
      roughness: 0.14,
    });

    const group = new THREE.Group();
    group.scale.setScalar(1.22);

    // Massive gnarled crimson trunk grounded via 5 heavy splayed root-legs
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.27, 0.62, 10), barkMat);
    trunk.position.y = 0.31;
    group.add(trunk);

    for (let i = 0; i < 5; i++) {
      const angle = (i / 5) * Math.PI * 2;
      const root = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.065, 0.22, 6), barkMat);
      root.position.set(Math.cos(angle) * 0.24, 0.055, Math.sin(angle) * 0.24);
      root.rotation.set(Math.sin(angle) * 1.12, 0, -Math.cos(angle) * 1.12);
      group.add(root);
    }

    // Glowing molten ember fissure down center trunk + fiery mouth slit
    const fissure = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.24, 0.04), emberMat);
    fissure.position.set(0, 0.26, 0.21);
    group.add(fissure);

    // Fierce blazing eyes & heavy gnarled flame-tipped branch arms
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 8), flameTipMat);
      eye.position.set(side * 0.075, 0.44, 0.195);
      group.add(eye);

      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.056, 0.38, 7), barkMat);
      arm.position.set(side * 0.28, 0.44, 0.08);
      arm.rotation.set(0.4, 0, side * -0.88);
      group.add(arm);

      const armFlame = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.16, 6), emberMat);
      armFlame.position.set(side * 0.42, 0.56, 0.16);
      group.add(armFlame);
    }

    // Towering burning crimson & amber canopy clusters + blazing crown flames
    for (const [fx, fy, fz, fr] of [
      [0, 0.74, 0, 0.28],
      [-0.2, 0.64, 0.09, 0.18],
      [0.2, 0.66, -0.07, 0.19],
      [0, 0.66, -0.18, 0.17],
    ] as const) {
      const leaf = new THREE.Mesh(new THREE.DodecahedronGeometry(fr, 0), canopyMat);
      leaf.position.set(fx, fy, fz);
      group.add(leaf);
    }

    for (const [cx, cy, cz] of [
      [0, 1.03, 0],
      [-0.16, 0.86, 0.08],
      [0.16, 0.88, -0.05],
    ] as const) {
      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.19, 6), flameTipMat);
      flame.position.set(cx, cy, cz);
      group.add(flame);
    }

    addShadowMesh(group);
    return true;
  }

  // =========================================================================
  // BESTIÁRIO LOTE 1 — ADICIONADOS (16 Monstros + 2 Invocáveis)
  // =========================================================================

  if (monsterSubclass === 'filhote_orc') {
    const group = new THREE.Group();
    const skinMat = new THREE.MeshStandardMaterial({ color: 0x65a30d, roughness: 0.72, metalness: 0.04 });
    const capMat = new THREE.MeshStandardMaterial({ color: 0xf472b6, roughness: 0.82, metalness: 0.03 });
    const bibMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.85, metalness: 0.02 });
    const paciMat = new THREE.MeshStandardMaterial({ color: 0xfb7185, roughness: 0.28, metalness: 0.08 });
    const loinMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.86, metalness: 0.04 });

    for (const lx of [-0.085, 0.085]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.058, 0.14, 8), skinMat);
      leg.position.set(lx, 0.07, 0);
      group.add(leg);
    }
    const belly = new THREE.Mesh(new THREE.SphereGeometry(0.155, 12, 10), skinMat);
    belly.scale.set(1.0, 1.05, 0.92);
    belly.position.set(0, 0.24, 0);
    group.add(belly);

    const diaper = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.12, 0.1, 10), loinMat);
    diaper.position.set(0, 0.15, 0);
    group.add(diaper);

    // Bib on chest
    const bib = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.085, 0.12, 8, 1, false, -0.9, 1.8), bibMat);
    bib.position.set(0, 0.27, 0.065);
    group.add(bib);

    // Head
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.145, 12, 10), skinMat);
    head.position.set(0, 0.44, 0.01);
    group.add(head);

    // Pointed ears
    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.09, 6), skinMat);
      ear.position.set(side * 0.15, 0.44, 0);
      ear.rotation.z = -side * 1.15;
      group.add(ear);
    }

    // Pink baby beanie cap + cuff + pom
    const cap = new THREE.Mesh(
      new THREE.SphereGeometry(0.152, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.56),
      capMat,
    );
    cap.position.set(0, 0.46, 0.005);
    group.add(cap);
    const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.142, 0.024, 8, 16), capMat);
    cuff.rotation.x = Math.PI / 2;
    cuff.position.set(0, 0.47, 0.005);
    group.add(cuff);
    const pom = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 8), bibMat);
    pom.position.set(0, 0.62, 0);
    group.add(pom);

    // Eyes & Pacifier
    for (const ex of [-0.055, 0.055]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), eyeBlackMat);
      eye.position.set(ex, 0.45, 0.132);
      group.add(eye);
    }
    const paciBase = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.018, 10), bibMat);
    paciBase.rotation.x = Math.PI / 2;
    paciBase.position.set(0, 0.39, 0.145);
    group.add(paciBase);
    const paciRing = new THREE.Mesh(new THREE.TorusGeometry(0.028, 0.008, 6, 12), paciMat);
    paciRing.position.set(0, 0.375, 0.165);
    group.add(paciRing);

    // Arms + small axe
    const leftArm = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.036, 0.16, 8), skinMat);
    leftArm.position.set(-0.17, 0.28, 0.03);
    leftArm.rotation.z = 0.45;
    group.add(leftArm);

    const rightArm = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.036, 0.16, 8), skinMat);
    rightArm.position.set(0.17, 0.3, 0.06);
    rightArm.rotation.set(-0.5, 0, -0.45);
    group.add(rightArm);

    const axeHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.017, 0.3, 6), woodMat);
    axeHandle.position.set(0.22, 0.36, 0.12);
    axeHandle.rotation.x = 0.35;
    group.add(axeHandle);
    const axeBlade = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.1, 0.09), steelMat);
    axeBlade.position.set(0.22, 0.46, 0.18);
    axeBlade.rotation.x = 0.35;
    group.add(axeBlade);

    addShadowMesh(group);
    return true;
  }

  if (monsterSubclass === 'senhor_orc_guardiao' || monsterSubclass === 'senhora_orc_guardia') {
    const isLord = monsterSubclass === 'senhor_orc_guardiao';
    const group = new THREE.Group();
    const skinMat = new THREE.MeshStandardMaterial({
      color: isLord ? 0x3f6212 : 0x4d7c0f,
      roughness: 0.72,
      metalness: 0.06,
    });
    const armorMat = new THREE.MeshStandardMaterial({
      color: isLord ? 0x475569 : 0x6b21a8,
      roughness: 0.45,
      metalness: isLord ? 0.65 : 0.22,
    });
    const auraMat = new THREE.MeshStandardMaterial({
      color: 0x4ade80,
      emissive: 0x22c55e,
      emissiveIntensity: 0.8,
      roughness: 0.3,
    });

    const summonRing = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.015, 6, 20), auraMat);
    summonRing.rotation.x = Math.PI / 2;
    summonRing.position.y = 0.018;
    group.add(summonRing);

    for (const lx of [-0.11, 0.11]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.072, 0.24, 8), armorMat);
      leg.position.set(lx, 0.12, 0);
      group.add(leg);
    }
    const torso = new THREE.Mesh(
      new THREE.CylinderGeometry(isLord ? 0.21 : 0.18, 0.17, 0.34, 10),
      armorMat,
    );
    torso.position.y = 0.39;
    group.add(torso);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.135, 10, 10), skinMat);
    head.position.set(0, 0.66, 0.02);
    group.add(head);

    for (const sx of [-0.22, 0.22]) {
      const pauldron = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 8), steelMat);
      pauldron.position.set(sx, 0.53, 0);
      group.add(pauldron);
    }

    // Shield on left
    const shield = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.03, 12), woodMat);
    shield.rotation.z = Math.PI / 2;
    shield.position.set(-0.26, 0.38, 0.1);
    group.add(shield);
    const boss = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 8), steelMat);
    boss.position.set(-0.28, 0.38, 0.1);
    group.add(boss);

    // Weapon on right
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.022, 0.44, 6), woodMat);
    shaft.position.set(0.26, 0.44, 0.12);
    shaft.rotation.x = 0.3;
    group.add(shaft);
    if (isLord) {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.16, 0.13), steelMat);
      blade.position.set(0.26, 0.59, 0.2);
      group.add(blade);
    } else {
      const clubHead = new THREE.Mesh(new THREE.DodecahedronGeometry(0.085, 0), steelMat);
      clubHead.position.set(0.26, 0.62, 0.18);
      group.add(clubHead);
    }

    addShadowMesh(group);
    return true;
  }

  if (monsterSubclass === 'anaconda') {
    const group = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0xa1805b, roughness: 0.62, metalness: 0.08 });
    const spotMat = new THREE.MeshStandardMaterial({ color: 0x5c3d24, roughness: 0.68, metalness: 0.06 });
    const bellyMat = new THREE.MeshStandardMaterial({ color: 0xe6d5b8, roughness: 0.72, metalness: 0.04 });
    const tongueMat = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xb91c1c,
      emissiveIntensity: 0.35,
      roughness: 0.3,
    });
    const eyeMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xeab308,
      emissiveIntensity: 0.7,
      roughness: 0.15,
    });

    // Coiled base resting on y = 0
    const baseCoil = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.068, 10, 22), bodyMat);
    baseCoil.rotation.x = Math.PI / 2;
    baseCoil.position.y = 0.068;
    group.add(baseCoil);

    // S-curved rising strike body
    const spine = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.14, 0.09, -0.06),
      new THREE.Vector3(-0.16, 0.24, -0.1),
      new THREE.Vector3(0.04, 0.42, -0.04),
      new THREE.Vector3(0.02, 0.58, 0.08),
      new THREE.Vector3(0.0, 0.66, 0.16),
    ]);
    const neckMesh = new THREE.Mesh(new THREE.TubeGeometry(spine, 18, 0.062, 10, false), bodyMat);
    group.add(neckMesh);

    // Dorsal spots along coil & neck
    for (const [sx, sy, sz] of [
      [-0.18, 0.12, 0.06],
      [0.18, 0.12, -0.04],
      [-0.12, 0.3, -0.12],
      [0.05, 0.48, -0.02],
    ] as const) {
      const spot = new THREE.Mesh(new THREE.SphereGeometry(0.036, 6, 6), spotMat);
      spot.scale.set(1.2, 0.6, 1.0);
      spot.position.set(sx, sy, sz);
      group.add(spot);
    }

    // Strike head
    const head = new THREE.Mesh(new THREE.ConeGeometry(0.095, 0.2, 6), bodyMat);
    head.rotation.x = Math.PI / 2;
    head.scale.set(1.15, 1.0, 0.62);
    head.position.set(0, 0.66, 0.22);
    group.add(head);

    const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.03, 0.12), bellyMat);
    jaw.position.set(0, 0.62, 0.2);
    group.add(jaw);

    for (const ex of [-0.05, 0.05]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 8), eyeMat);
      eye.position.set(ex, 0.69, 0.23);
      group.add(eye);
    }

    // Forked red tongue
    for (const side of [-1, 1]) {
      const fork = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.01, 0.09), tongueMat);
      fork.position.set(side * 0.022, 0.63, 0.33);
      fork.rotation.y = side * 0.35;
      group.add(fork);
    }

    addShadowMesh(group);
    return true;
  }

  if (monsterSubclass === 'zerom') {
    const group = new THREE.Group();
    const skinMat = new THREE.MeshStandardMaterial({ color: 0x43332e, roughness: 0.78, metalness: 0.05 });
    const clothMat = new THREE.MeshStandardMaterial({ color: 0x9a3412, roughness: 0.85, metalness: 0.04 });
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0xc2a878, roughness: 0.9, metalness: 0.06 });
    const strapMat = new THREE.MeshStandardMaterial({ color: 0x3b2314, roughness: 0.88, metalness: 0.04 });
    const eyeGlow = new THREE.MeshStandardMaterial({
      color: 0xf97316,
      emissive: 0xea580c,
      emissiveIntensity: 0.85,
      roughness: 0.2,
    });

    for (const lx of [-0.1, 0.1]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.055, 0.24, 8), skinMat);
      leg.position.set(lx, 0.12, 0.04);
      leg.rotation.x = -0.18;
      group.add(leg);
    }
    const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.16, 0.14, 8), clothMat);
    skirt.position.set(0, 0.23, 0.03);
    group.add(skirt);

    // Hunched torso leaning forward
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.12, 0.28, 8), skinMat);
    torso.position.set(0, 0.36, 0.08);
    torso.rotation.x = 0.55;
    group.add(torso);

    // Head low and forward
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 10), skinMat);
    head.position.set(0, 0.45, 0.22);
    group.add(head);
    for (const ex of [-0.04, 0.04]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 6), eyeGlow);
      eye.position.set(ex, 0.46, 0.315);
      group.add(eye);
    }

    // Arms reaching back to hold the stone crate
    for (const side of [-1, 1]) {
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.034, 0.28, 8), skinMat);
      arm.position.set(side * 0.18, 0.46, 0.06);
      arm.rotation.set(-0.7, 0, side * 0.35);
      group.add(arm);
    }

    // Large square stone/crate on its back
    const stone = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.34, 0.32), stoneMat);
    stone.position.set(0, 0.58, -0.07);
    stone.rotation.x = 0.22;
    group.add(stone);

    const strap1 = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.04, 0.34), strapMat);
    strap1.position.set(0, 0.58, -0.07);
    strap1.rotation.x = 0.22;
    group.add(strap1);
    const strap2 = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.36, 0.34), strapMat);
    strap2.position.set(0, 0.58, -0.07);
    strap2.rotation.x = 0.22;
    group.add(strap2);

    addShadowMesh(group);
    return true;
  }

  if (monsterSubclass === 'drainliar') {
    const group = new THREE.Group();
    const furMat = new THREE.MeshStandardMaterial({ color: 0x9d8ca8, roughness: 0.72, metalness: 0.08 });
    const wingMat = new THREE.MeshStandardMaterial({
      color: 0x6b5b7b,
      roughness: 0.52,
      metalness: 0.12,
      side: THREE.DoubleSide,
    });
    const ribMat = new THREE.MeshStandardMaterial({ color: 0x3b2c4a, roughness: 0.65, metalness: 0.15 });
    const eyeMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xeab308,
      emissiveIntensity: 0.9,
      roughness: 0.15,
    });
    const fangMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.25, metalness: 0.1 });

    // Hovering bat body
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.125, 10, 10), furMat);
    body.scale.set(0.95, 1.15, 0.9);
    body.position.set(0, 0.58, 0);
    group.add(body);

    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.12, 5), furMat);
      ear.position.set(side * 0.07, 0.72, 0.01);
      ear.rotation.z = -side * 0.32;
      group.add(ear);

      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), eyeMat);
      eye.position.set(side * 0.048, 0.61, 0.105);
      group.add(eye);

      const fang = new THREE.Mesh(new THREE.ConeGeometry(0.012, 0.042, 5), fangMat);
      fang.rotation.x = Math.PI;
      fang.position.set(side * 0.03, 0.535, 0.115);
      group.add(fang);

      // Wide membranous wings (2 panels + bone spar per side)
      const innerWing = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.19, 0.018), wingMat);
      innerWing.position.set(side * 0.2, 0.62, -0.02);
      innerWing.rotation.set(0.12, -side * 0.22, side * 0.24);
      group.add(innerWing);

      const outerWing = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.24, 4), wingMat);
      outerWing.position.set(side * 0.36, 0.66, -0.05);
      outerWing.rotation.set(0.1, 0, -side * 1.25);
      outerWing.scale.set(0.3, 1.0, 1.0);
      group.add(outerWing);

      const spar = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.34, 6), ribMat);
      spar.position.set(side * 0.24, 0.7, -0.01);
      spar.rotation.z = side * 1.32;
      group.add(spar);
    }

    addShadowMesh(group);
    return true;
  }

  if (monsterSubclass === 'eggyra') {
    const group = new THREE.Group();
    const shellMat = new THREE.MeshStandardMaterial({ color: 0xf5ecd7, roughness: 0.56, metalness: 0.06 });
    const shadowMat = new THREE.MeshStandardMaterial({
      color: 0x1e2952,
      emissive: 0x172554,
      emissiveIntensity: 0.45,
      roughness: 0.4,
      metalness: 0.1,
    });
    const eyeGlow = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xfacc15,
      emissiveIntensity: 0.9,
      roughness: 0.15,
    });

    // Small dark feet grounded at y = 0
    for (const fx of [-0.085, 0.085]) {
      const foot = new THREE.Mesh(new THREE.SphereGeometry(0.052, 8, 8), shadowMat);
      foot.scale.set(1.0, 0.65, 1.35);
      foot.position.set(fx, 0.035, 0.03);
      group.add(foot);
    }

    // Lower eggshell cup
    const bottomShell = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 16, 12, 0, Math.PI * 2, Math.PI * 0.52, Math.PI * 0.48),
      shellMat,
    );
    bottomShell.scale.set(1.0, 1.28, 1.0);
    bottomShell.position.y = 0.31;
    group.add(bottomShell);

    // Dark shadow core peeking in the middle crack
    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.17, 14), shadowMat);
    core.position.y = 0.35;
    group.add(core);

    // Upper tall eggshell dome tilted slightly
    const topShell = new THREE.Mesh(
      new THREE.SphereGeometry(0.215, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55),
      shellMat,
    );
    topShell.scale.set(0.98, 1.48, 0.98);
    topShell.position.set(0, 0.41, 0);
    topShell.rotation.z = 0.08;
    group.add(topShell);

    // Asymmetric glowing eyes + eyebrows
    const leftEye = new THREE.Mesh(new THREE.SphereGeometry(0.034, 8, 8), eyeGlow);
    leftEye.position.set(-0.068, 0.36, 0.185);
    group.add(leftEye);
    const rightEye = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 8), eyeGlow);
    rightEye.position.set(0.068, 0.345, 0.185);
    group.add(rightEye);

    const browL = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.016, 0.02), eyeBlackMat);
    browL.position.set(-0.068, 0.405, 0.195);
    browL.rotation.z = -0.25;
    group.add(browL);
    const browR = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.016, 0.02), eyeBlackMat);
    browR.position.set(0.068, 0.39, 0.195);
    browR.rotation.z = 0.32;
    group.add(browR);

    addShadowMesh(group);
    return true;
  }

  if (
    monsterSubclass === 'goblin_maca' ||
    monsterSubclass === 'goblin_machado' ||
    monsterSubclass === 'goblin_adaga'
  ) {
    const isAdaga = monsterSubclass === 'goblin_adaga';
    const isMaca = monsterSubclass === 'goblin_maca';
    const group = new THREE.Group();
    const skinMat = new THREE.MeshStandardMaterial({
      color: isAdaga ? 0x86425b : isMaca ? 0x7c8f3b : 0x5c7a38,
      roughness: 0.72,
      metalness: 0.05,
    });
    const tunicMat = new THREE.MeshStandardMaterial({
      color: isAdaga ? 0x3b2f4a : isMaca ? 0x7c2d12 : 0x334155,
      roughness: 0.84,
      metalness: 0.06,
    });
    const maskMat = new THREE.MeshStandardMaterial({ color: 0xe7d3b0, roughness: 0.65, metalness: 0.04 });

    for (const lx of [-0.08, 0.08]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.048, 0.18, 8), skinMat);
      leg.position.set(lx, 0.09, 0);
      group.add(leg);
    }
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.145, 0.24, 8), tunicMat);
    torso.position.y = 0.28;
    group.add(torso);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.125, 10, 10), skinMat);
    head.position.set(0, 0.48, 0.01);
    group.add(head);

    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.11, 5), skinMat);
      ear.position.set(side * 0.14, 0.49, 0);
      ear.rotation.z = -side * 1.25;
      group.add(ear);
    }

    // Beige mask plate
    const mask = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.1, 0.15, 10, 1, false, -1.1, 2.2), maskMat);
    mask.position.set(0, 0.48, 0.045);
    group.add(mask);

    // Distinct mask eyes
    if (isAdaga) {
      for (const ex of [-0.045, 0.045]) {
        const bar1 = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.012, 0.015), eyeBlackMat);
        bar1.position.set(ex, 0.5, 0.15);
        bar1.rotation.z = Math.PI / 4;
        group.add(bar1);
        const bar2 = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.012, 0.015), eyeBlackMat);
        bar2.position.set(ex, 0.5, 0.15);
        bar2.rotation.z = -Math.PI / 4;
        group.add(bar2);
      }
      const grin = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.025, 0.018), eyeBlackMat);
      grin.position.set(0, 0.44, 0.148);
      group.add(grin);
    } else if (isMaca) {
      for (const ex of [-0.045, 0.045]) {
        const eyeArc = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.014, 0.016), eyeBlackMat);
        eyeArc.position.set(ex, 0.5, 0.15);
        eyeArc.rotation.z = ex < 0 ? 0.25 : -0.25;
        group.add(eyeArc);
      }
    } else {
      for (const ex of [-0.045, 0.045]) {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), eyeBlackMat);
        eye.position.set(ex, 0.5, 0.146);
        group.add(eye);
      }
    }

    // Round wooden buckler on left
    const buckler = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.028, 12), woodMat);
    buckler.rotation.z = Math.PI / 2;
    buckler.position.set(-0.2, 0.3, 0.09);
    group.add(buckler);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.014, 6, 14), steelMat);
    rim.rotation.y = Math.PI / 2;
    rim.position.set(-0.21, 0.3, 0.09);
    group.add(rim);

    // Specific weapon in right hand
    if (isMaca) {
      const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.018, 0.24, 6), woodMat);
      handle.position.set(0.2, 0.32, 0.1);
      handle.rotation.x = 0.45;
      group.add(handle);
      const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.14, 6), steelMat);
      chain.position.set(0.21, 0.44, 0.18);
      chain.rotation.x = 0.85;
      group.add(chain);
      const ball = new THREE.Mesh(new THREE.IcosahedronGeometry(0.068, 0), steelMat);
      ball.position.set(0.22, 0.48, 0.25);
      group.add(ball);
    } else if (isAdaga) {
      const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.09, 6), woodMat);
      hilt.position.set(0.18, 0.3, 0.12);
      hilt.rotation.x = Math.PI / 2;
      group.add(hilt);
      const dagger = new THREE.Mesh(new THREE.ConeGeometry(0.026, 0.2, 4), steelMat);
      dagger.position.set(0.18, 0.3, 0.25);
      dagger.rotation.x = Math.PI / 2;
      group.add(dagger);
    } else {
      const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.02, 0.36, 6), woodMat);
      handle.position.set(0.21, 0.37, 0.1);
      handle.rotation.x = 0.3;
      group.add(handle);
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.13, 0.11), steelMat);
      blade.position.set(0.21, 0.5, 0.17);
      blade.rotation.x = 0.3;
      group.add(blade);
    }

    addShadowMesh(group);
    return true;
  }

  if (monsterSubclass === 'argos') {
    const group = new THREE.Group();
    const furMat = new THREE.MeshStandardMaterial({ color: 0x7c3424, roughness: 0.84, metalness: 0.05 });
    const stripeMat = new THREE.MeshStandardMaterial({ color: 0x2d1410, roughness: 0.82, metalness: 0.06 });
    const eyeGlow = new THREE.MeshStandardMaterial({
      color: 0xf97316,
      emissive: 0xef4444,
      emissiveIntensity: 0.9,
      roughness: 0.15,
    });

    // Patterned large abdomen
    const abdomen = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), furMat);
    abdomen.scale.set(1.05, 0.88, 1.25);
    abdomen.position.set(0, 0.26, -0.14);
    group.add(abdomen);
    const stripe = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.032, 6, 12), stripeMat);
    stripe.position.set(0, 0.29, -0.14);
    stripe.rotation.x = Math.PI / 2;
    group.add(stripe);

    // Cephalothorax
    const thorax = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 10), furMat);
    thorax.position.set(0, 0.22, 0.12);
    group.add(thorax);

    // Glowing spider eyes cluster & fangs
    for (const [ex, ey, ez, er] of [
      [-0.045, 0.25, 0.245, 0.022],
      [0.045, 0.25, 0.245, 0.022],
      [-0.085, 0.235, 0.22, 0.015],
      [0.085, 0.235, 0.22, 0.015],
    ] as const) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(er, 6, 6), eyeGlow);
      eye.position.set(ex, ey, ez);
      group.add(eye);
    }
    for (const fx of [-0.04, 0.04]) {
      const fang = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.08, 5), stripeMat);
      fang.rotation.x = Math.PI * 0.85;
      fang.position.set(fx, 0.16, 0.25);
      group.add(fang);
    }

    // 8 articulated legs grounded at y = 0
    const legZ = [0.16, 0.06, -0.05, -0.16];
    for (const side of [-1, 1]) {
      for (let i = 0; i < 4; i++) {
        const zOff = legZ[i];
        const femur = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.024, 0.22, 6), furMat);
        femur.position.set(side * 0.19, 0.27, zOff);
        femur.rotation.z = side * 0.95;
        group.add(femur);

        const tibia = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.012, 0.3, 6), stripeMat);
        tibia.position.set(side * 0.31, 0.14, zOff * 1.15);
        tibia.rotation.z = -side * 0.28;
        group.add(tibia);
      }
    }

    addShadowMesh(group);
    return true;
  }

  if (monsterSubclass === 'giro_goblin') {
    const group = new THREE.Group();
    const skinMat = new THREE.MeshStandardMaterial({ color: 0x65a30d, roughness: 0.72, metalness: 0.06 });
    const maskMat = new THREE.MeshStandardMaterial({ color: 0xe7d3b0, roughness: 0.62, metalness: 0.04 });
    const packMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.35, metalness: 0.82 });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.52, metalness: 0.12 });

    const hoverY = 0.26;
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.22, 8), skinMat);
    torso.position.y = hoverY + 0.18;
    group.add(torso);
    for (const lx of [-0.065, 0.065]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.032, 0.14, 6), skinMat);
      leg.position.set(lx, hoverY + 0.04, 0.02);
      leg.rotation.x = 0.25;
      group.add(leg);
    }
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.115, 10, 10), skinMat);
    head.position.set(0, hoverY + 0.36, 0.02);
    group.add(head);
    const mask = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.095, 0.13, 10, 1, false, -1.1, 2.2), maskMat);
    mask.position.set(0, hoverY + 0.36, 0.05);
    group.add(mask);
    for (const ex of [-0.04, 0.04]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 6), eyeBlackMat);
      eye.position.set(ex, hoverY + 0.38, 0.148);
      group.add(eye);
    }

    // Mechanical backpack + vertical rotor + 3 leaf-shaped propeller blades
    const pack = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.24, 0.14), packMat);
    pack.position.set(0, hoverY + 0.22, -0.14);
    group.add(pack);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.024, 0.36, 8), steelMat);
    mast.position.set(0, hoverY + 0.48, -0.1);
    group.add(mast);
    const hub = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 8), steelMat);
    hub.position.set(0, hoverY + 0.66, -0.1);
    group.add(hub);

    for (let b = 0; b < 3; b++) {
      const ang = (b * Math.PI * 2) / 3;
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.016, 0.09), leafMat);
      blade.position.set(Math.cos(ang) * 0.17, hoverY + 0.66, -0.1 + Math.sin(ang) * 0.17);
      blade.rotation.y = -ang;
      blade.rotation.x = 0.16;
      group.add(blade);
    }

    addShadowMesh(group);
    return true;
  }

  if (monsterSubclass === 'golem_bestiario') {
    const group = new THREE.Group();
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0x78716c, roughness: 0.9, metalness: 0.08 });
    const plateMat = new THREE.MeshStandardMaterial({ color: 0xa8a29e, roughness: 0.82, metalness: 0.12 });
    const tuskMat = new THREE.MeshStandardMaterial({ color: 0xe7e5e4, roughness: 0.55, metalness: 0.06 });
    const eyeGlow = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xd97706,
      emissiveIntensity: 0.9,
      roughness: 0.2,
    });

    // Heavy stone feet/legs grounded at y = 0
    for (const lx of [-0.15, 0.15]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.28, 0.2), stoneMat);
      leg.position.set(lx, 0.14, 0);
      group.add(leg);
    }
    // Massive plated torso
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.42, 0.3), stoneMat);
    torso.position.y = 0.48;
    group.add(torso);
    const chestPlate = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.26, 0.07), plateMat);
    chestPlate.position.set(0, 0.52, 0.15);
    group.add(chestPlate);

    // Stone head + rocky spikes + curved jaw tusks
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 0.24), stoneMat);
    head.position.set(0, 0.78, 0.04);
    group.add(head);
    for (const sx of [-0.08, 0, 0.08]) {
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.14, 5), plateMat);
      spike.position.set(sx, 0.94, 0.03);
      group.add(spike);
    }
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.025, 0.02), eyeGlow);
      eye.position.set(side * 0.06, 0.8, 0.162);
      group.add(eye);

      const tusk = new THREE.Mesh(new THREE.ConeGeometry(0.026, 0.11, 6), tuskMat);
      tusk.position.set(side * 0.075, 0.73, 0.175);
      tusk.rotation.z = -side * 0.28;
      group.add(tusk);

      // Thick pillar-like forearms
      const shoulder = new THREE.Mesh(new THREE.DodecahedronGeometry(0.13, 0), plateMat);
      shoulder.position.set(side * 0.3, 0.62, 0);
      group.add(shoulder);
      const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.115, 0.42, 7), stoneMat);
      forearm.position.set(side * 0.32, 0.34, 0.08);
      forearm.rotation.x = -0.22;
      group.add(forearm);
    }

    addShadowMesh(group);
    return true;
  }

  if (monsterSubclass === 'lobo_bestiario') {
    const group = new THREE.Group();
    const furMat = new THREE.MeshStandardMaterial({ color: 0x4f749c, roughness: 0.78, metalness: 0.06 });
    const bellyMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.82, metalness: 0.04 });
    const mouthMat = new THREE.MeshStandardMaterial({ color: 0xf472b6, roughness: 0.45, metalness: 0.05 });
    const eyeGlow = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xeab308,
      emissiveIntensity: 0.7,
      roughness: 0.15,
    });

    // Four legs grounded at y = 0
    for (const [lx, lz] of [
      [-0.1, 0.17],
      [0.1, 0.17],
      [-0.1, -0.17],
      [0.1, -0.17],
    ] as const) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.03, 0.24, 7), furMat);
      leg.position.set(lx, 0.12, lz);
      group.add(leg);
    }

    // Body + white belly
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.2, 0.46), furMat);
    body.position.set(0, 0.3, 0);
    group.add(body);
    const belly = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.08, 0.38), bellyMat);
    belly.position.set(0, 0.21, 0);
    group.add(belly);

    // Bristled neck ruff
    const ruff = new THREE.Mesh(new THREE.DodecahedronGeometry(0.16, 0), furMat);
    ruff.scale.set(1.05, 1.0, 0.9);
    ruff.position.set(0, 0.38, 0.18);
    group.add(ruff);

    // Head, snout, pink snarling mouth, ears
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.15, 0.18), furMat);
    head.position.set(0, 0.44, 0.28);
    group.add(head);
    const snout = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.075, 0.12), furMat);
    snout.position.set(0, 0.42, 0.39);
    group.add(snout);
    const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.035, 0.08), mouthMat);
    mouth.position.set(0, 0.38, 0.39);
    group.add(mouth);

    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.1, 5), furMat);
      ear.position.set(side * 0.068, 0.55, 0.25);
      group.add(ear);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 6), eyeGlow);
      eye.position.set(side * 0.055, 0.47, 0.365);
      group.add(eye);
    }

    // Bushy tail
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.24, 7), furMat);
    tail.position.set(0, 0.39, -0.3);
    tail.rotation.x = -0.85;
    group.add(tail);

    addShadowMesh(group);
    return true;
  }

  if (monsterSubclass === 'pe_grande') {
    const group = new THREE.Group();
    const furMat = new THREE.MeshStandardMaterial({ color: 0x6d4226, roughness: 0.85, metalness: 0.04 });
    const snoutMat = new THREE.MeshStandardMaterial({ color: 0xb08968, roughness: 0.78, metalness: 0.04 });
    const crescentMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.76, metalness: 0.03 });
    const scarMat = new THREE.MeshStandardMaterial({ color: 0xe11d48, roughness: 0.6, metalness: 0.05 });

    // Stout bipedal bear legs grounded at y = 0
    for (const lx of [-0.14, 0.14]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.095, 0.26, 9), furMat);
      leg.position.set(lx, 0.13, 0);
      group.add(leg);
    }

    // Large broad bear torso
    const torso = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 10), furMat);
    torso.scale.set(1.05, 1.15, 0.9);
    torso.position.set(0, 0.48, 0);
    group.add(torso);

    // Pale crescent mark on chest
    const crescent = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.022, 6, 12, Math.PI), crescentMat);
    crescent.rotation.z = Math.PI;
    crescent.position.set(0, 0.56, 0.235);
    group.add(crescent);

    // Head + round ears + snout
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.165, 12, 10), furMat);
    head.position.set(0, 0.81, 0.06);
    group.add(head);
    const snout = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 8), snoutMat);
    snout.scale.set(1.0, 0.8, 1.25);
    snout.position.set(0, 0.78, 0.2);
    group.add(snout);
    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.052, 8, 8), furMat);
      ear.position.set(side * 0.13, 0.94, 0.04);
      group.add(ear);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.02, 6, 6), eyeBlackMat);
      eye.position.set(side * 0.058, 0.84, 0.205);
      group.add(eye);

      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.085, 0.38, 8), furMat);
      arm.position.set(side * 0.3, 0.5, 0.08);
      arm.rotation.set(-0.4, 0, -side * 0.22);
      group.add(arm);
    }

    // X scar on right shoulder
    for (const rot of [Math.PI / 4, -Math.PI / 4]) {
      const scar = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.018, 0.02), scarMat);
      scar.position.set(0.28, 0.66, 0.1);
      scar.rotation.set(0, 0.6, rot);
      group.add(scar);
    }

    addShadowMesh(group);
    return true;
  }

  if (monsterSubclass === 'metaling') {
    const group = new THREE.Group();
    const metalShellMat = new THREE.MeshStandardMaterial({
      color: 0xb8c4d4,
      roughness: 0.24,
      metalness: 0.88,
    });
    const darkMetalMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.32,
      metalness: 0.82,
    });
    const springMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      roughness: 0.22,
      metalness: 0.92,
    });

    // Metallic Poring teardrop silhouette via LatheGeometry grounded at y = 0
    const pts = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.25, 0.0),
      new THREE.Vector2(0.32, 0.1),
      new THREE.Vector2(0.3, 0.24),
      new THREE.Vector2(0.22, 0.38),
      new THREE.Vector2(0.1, 0.48),
      new THREE.Vector2(0.0, 0.52),
    ];
    const body = new THREE.Mesh(new THREE.LatheGeometry(pts, 20), metalShellMat);
    group.add(body);

    // Armored riveted belt ring
    const belt = new THREE.Mesh(new THREE.TorusGeometry(0.305, 0.022, 8, 20), darkMetalMat);
    belt.rotation.x = Math.PI / 2;
    belt.position.y = 0.16;
    group.add(belt);

    // Screw-head eyes
    for (const ex of [-0.095, 0.095]) {
      const screw = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.024, 12), darkMetalMat);
      screw.rotation.x = Math.PI / 2;
      screw.position.set(ex, 0.26, 0.255);
      group.add(screw);
      const slot = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.012, 0.012), metalShellMat);
      slot.position.set(ex, 0.26, 0.27);
      slot.rotation.z = 0.35;
      group.add(slot);
    }

    // Vertical-slit grille mouth
    for (const mx of [-0.06, -0.02, 0.02, 0.06]) {
      const slit = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.068, 0.02), darkMetalMat);
      slit.position.set(mx, 0.15, 0.295);
      group.add(slit);
    }

    // Coiled spring on top
    const springPts: THREE.Vector3[] = [];
    for (let i = 0; i <= 24; i++) {
      const t = i / 24;
      const a = t * Math.PI * 6;
      const r = 0.055 * (1 - t * 0.25);
      springPts.push(new THREE.Vector3(Math.cos(a) * r, 0.51 + t * 0.22, Math.sin(a) * r));
    }
    const springCurve = new THREE.CatmullRomCurve3(springPts);
    const springMesh = new THREE.Mesh(new THREE.TubeGeometry(springCurve, 28, 0.013, 6, false), springMat);
    group.add(springMesh);
    const tipBall = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 8), darkMetalMat);
    tipBall.position.set(0, 0.74, 0);
    group.add(tipBall);

    addShadowMesh(group);
    return true;
  }

  if (monsterSubclass === 'orc_esqueleto') {
    const group = new THREE.Group();
    const darkBoneMat = new THREE.MeshStandardMaterial({ color: 0x78716c, roughness: 0.78, metalness: 0.12 });
    const helmMat = new THREE.MeshStandardMaterial({ color: 0x7e22ce, roughness: 0.42, metalness: 0.48 });
    const hornMat = new THREE.MeshStandardMaterial({ color: 0xe7e5e4, roughness: 0.55, metalness: 0.08 });
    const eyeGlow = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xdc2626,
      emissiveIntensity: 0.95,
      roughness: 0.15,
    });

    // Skeletal legs grounded at y = 0
    for (const lx of [-0.1, 0.1]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 0.26, 7), darkBoneMat);
      leg.position.set(lx, 0.13, 0);
      group.add(leg);
    }
    // Spine & ribcage
    const spine = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.34, 7), darkBoneMat);
    spine.position.y = 0.41;
    group.add(spine);
    for (const ry of [0.36, 0.43, 0.5]) {
      const rib = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.02, 6, 12), darkBoneMat);
      rib.rotation.x = Math.PI / 2;
      rib.scale.set(1.1, 0.75, 1.0);
      rib.position.y = ry;
      group.add(rib);
    }

    // Orc skull + purple horned helm
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 10), darkBoneMat);
    skull.position.set(0, 0.67, 0.02);
    group.add(skull);
    const helm = new THREE.Mesh(
      new THREE.SphereGeometry(0.142, 10, 10, 0, Math.PI * 2, 0, Math.PI * 0.56),
      helmMat,
    );
    helm.position.set(0, 0.69, 0.02);
    group.add(helm);
    for (const side of [-1, 1]) {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.16, 6), hornMat);
      horn.position.set(side * 0.15, 0.77, 0.02);
      horn.rotation.z = -side * 0.75;
      group.add(horn);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 6), eyeGlow);
      eye.position.set(side * 0.048, 0.66, 0.132);
      group.add(eye);
    }

    // Round iron shield on left + heavy cleaver on right
    const shield = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.028, 12), steelMat);
    shield.rotation.z = Math.PI / 2;
    shield.position.set(-0.24, 0.4, 0.1);
    group.add(shield);

    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.02, 0.42, 6), woodMat);
    handle.position.set(0.24, 0.44, 0.12);
    handle.rotation.x = 0.35;
    group.add(handle);
    const cleaver = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.2, 0.13), steelMat);
    cleaver.position.set(0.24, 0.6, 0.21);
    cleaver.rotation.x = 0.35;
    group.add(cleaver);

    addShadowMesh(group);
    return true;
  }

  if (monsterSubclass === 'esqueleto_soldado') {
    const group = new THREE.Group();
    const boneMat = new THREE.MeshStandardMaterial({ color: 0xe7e5e4, roughness: 0.68, metalness: 0.08 });
    const darkGearMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.78, metalness: 0.12 });
    const ribbonMat = new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      emissive: 0x991b1b,
      emissiveIntensity: 0.25,
      roughness: 0.55,
    });
    const eyeGlow = new THREE.MeshStandardMaterial({
      color: 0xf97316,
      emissive: 0xea580c,
      emissiveIntensity: 0.9,
      roughness: 0.15,
    });

    // Dark boots & shorts grounded in wide boxer stance
    for (const side of [-1, 1]) {
      const boot = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.056, 0.15, 8), darkGearMat);
      boot.position.set(side * 0.13, 0.075, side * 0.04);
      group.add(boot);
      const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.14, 7), boneMat);
      shin.position.set(side * 0.12, 0.2, side * 0.03);
      group.add(shin);
    }
    const shorts = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.145, 0.13, 8), darkGearMat);
    shorts.position.y = 0.31;
    group.add(shorts);

    // Ribcage & skull
    const spine = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.04, 0.26, 7), boneMat);
    spine.position.y = 0.48;
    group.add(spine);
    for (const ry of [0.44, 0.5, 0.56]) {
      const rib = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.017, 6, 12), boneMat);
      rib.rotation.x = Math.PI / 2;
      rib.scale.set(1.1, 0.72, 1.0);
      rib.position.y = ry;
      group.add(rib);
    }
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.115, 10, 10), boneMat);
    skull.position.set(0, 0.7, 0.02);
    group.add(skull);
    for (const ex of [-0.04, 0.04]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.02, 6, 6), eyeGlow);
      eye.position.set(ex, 0.7, 0.118);
      group.add(eye);
    }

    // Open boxer stance arms holding twin curved scimitars with red ribbons
    for (const side of [-1, 1]) {
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.022, 0.24, 7), boneMat);
      arm.position.set(side * 0.21, 0.53, 0.1);
      arm.rotation.set(-0.65, 0, -side * 0.55);
      group.add(arm);

      const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.1, 6), darkGearMat);
      hilt.position.set(side * 0.28, 0.48, 0.18);
      hilt.rotation.x = 0.4;
      group.add(hilt);

      const blade = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.016, 5, 12, Math.PI * 0.65), steelMat);
      blade.position.set(side * 0.28, 0.58, 0.24);
      blade.rotation.set(0.25, side * 0.4, side < 0 ? 0.4 : -1.4);
      group.add(blade);

      const ribbon = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.16, 0.012), ribbonMat);
      ribbon.position.set(side * 0.3, 0.42, 0.16);
      ribbon.rotation.z = side * 0.42;
      group.add(ribbon);
    }

    addShadowMesh(group);
    return true;
  }

  // =========================================================================
  // BESTIÁRIO LOTE 2 — 17 MODELOS 3D PROCEDURAIS COMPOSTOS
  // =========================================================================

  if (monsterSubclass === 'poeira') {
    const group = new THREE.Group();
    const hoverY = 0.44;
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0x785a46, roughness: 0.85, metalness: 0.04 });
    const furMat = new THREE.MeshStandardMaterial({ color: 0xa18068, roughness: 0.9, metalness: 0.02 });
    const purpleEyeMat = new THREE.MeshStandardMaterial({
      color: 0x9333ea,
      emissive: 0x6b21a8,
      emissiveIntensity: 0.45,
      roughness: 0.14,
      metalness: 0.18,
    });
    const wingMat = new THREE.MeshStandardMaterial({
      color: 0xd6b894,
      roughness: 0.55,
      metalness: 0.05,
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide,
    });
    const wingMarkMat = new THREE.MeshStandardMaterial({ color: 0x6b4f3a, roughness: 0.7 });

    const thorax = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), furMat);
    thorax.scale.set(0.95, 0.95, 1.15);
    thorax.position.set(0, hoverY, 0.02);
    group.add(thorax);

    const abdomen = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), bodyMat);
    abdomen.scale.set(0.85, 0.82, 1.45);
    abdomen.position.set(0, hoverY - 0.05, -0.14);
    group.add(abdomen);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 8), bodyMat);
    head.position.set(0, hoverY + 0.04, 0.13);
    group.add(head);

    for (const side of [-1, 1]) {
      // Big glossy purple compound eyes
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.052, 10, 8), purpleEyeMat);
      eye.position.set(side * 0.058, hoverY + 0.055, 0.175);
      group.add(eye);

      // Feathered moth antennae
      const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.012, 0.15, 5), furMat);
      ant.position.set(side * 0.05, hoverY + 0.15, 0.16);
      ant.rotation.set(0.4, 0, -side * 0.48);
      group.add(ant);

      // Upper & lower light-brown moth wings
      const upperWing = new THREE.Mesh(new THREE.CircleGeometry(0.24, 14), wingMat);
      upperWing.scale.set(1.22, 0.72, 1.0);
      upperWing.position.set(side * 0.25, hoverY + 0.11, -0.01);
      upperWing.rotation.set(0.18, -side * 0.28, side * 0.26);
      group.add(upperWing);

      const spot = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 6), wingMarkMat);
      spot.scale.set(1.1, 0.8, 0.2);
      spot.position.set(side * 0.27, hoverY + 0.12, 0.01);
      group.add(spot);

      const lowerWing = new THREE.Mesh(new THREE.CircleGeometry(0.15, 12), wingMat);
      lowerWing.scale.set(1.0, 0.85, 1.0);
      lowerWing.position.set(side * 0.17, hoverY - 0.05, -0.08);
      lowerWing.rotation.set(-0.1, -side * 0.25, -side * 0.36);
      group.add(lowerWing);
    }

    addShadowMesh(group);
    return true;
  }

  if (monsterSubclass === 'metaller') {
    const group = new THREE.Group();
    const chitinMat = new THREE.MeshStandardMaterial({ color: 0xb08968, roughness: 0.62, metalness: 0.1 });
    const bellyMat = new THREE.MeshStandardMaterial({ color: 0xdec09a, roughness: 0.78, metalness: 0.04 });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.45, metalness: 0.06, side: THREE.DoubleSide });
    const leafVeinMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.6 });
    const redEyeMat = new THREE.MeshStandardMaterial({
      color: 0xf97316,
      emissive: 0xc2410c,
      emissiveIntensity: 0.35,
      roughness: 0.2,
    });

    // Grounded bipedal insect legs
    for (const side of [-1, 1]) {
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.04, 0.12), chitinMat);
      foot.position.set(side * 0.1, 0.02, 0.03);
      group.add(foot);
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.022, 0.22, 7), chitinMat);
      leg.position.set(side * 0.095, 0.13, 0);
      group.add(leg);
    }

    // Upright brownish-beige cicada torso & thorax
    const abdomen = new THREE.Mesh(new THREE.SphereGeometry(0.145, 12, 10), chitinMat);
    abdomen.scale.set(0.95, 1.3, 0.92);
    abdomen.position.set(0, 0.36, -0.02);
    group.add(abdomen);

    const belly = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), bellyMat);
    belly.scale.set(0.9, 1.2, 0.6);
    belly.position.set(0, 0.35, 0.075);
    group.add(belly);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.115, 10, 8), chitinMat);
    head.scale.set(1.15, 0.88, 1.0);
    head.position.set(0, 0.56, 0.04);
    group.add(head);

    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 8), redEyeMat);
      eye.position.set(side * 0.085, 0.58, 0.11);
      group.add(eye);

      // Raised insect arms holding big green leaf overhead
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.018, 0.28, 6), chitinMat);
      arm.position.set(side * 0.14, 0.62, 0.04);
      arm.rotation.z = -side * 0.25;
      group.add(arm);

      const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.009, 0.14, 5), chitinMat);
      ant.position.set(side * 0.04, 0.67, 0.11);
      ant.rotation.set(0.45, 0, -side * 0.35);
      group.add(ant);
    }

    // Large green leaf held above head
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 8), leafMat);
    leaf.scale.set(1.25, 0.14, 0.88);
    leaf.position.set(0, 0.78, 0.02);
    leaf.rotation.x = 0.1;
    group.add(leaf);

    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.018, 0.44, 6), leafVeinMat);
    stem.rotation.z = Math.PI / 2;
    stem.position.set(0, 0.77, 0.02);
    group.add(stem);

    addShadowMesh(group);
    return true;
  }

  if (monsterSubclass === 'sapo_thara') {
    const group = new THREE.Group();
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xe15b75, roughness: 0.38, metalness: 0.08 });
    const bellyMat = new THREE.MeshStandardMaterial({ color: 0xfce7f3, roughness: 0.65, metalness: 0.03 });
    const crestMat = new THREE.MeshStandardMaterial({ color: 0x9f1239, roughness: 0.5, metalness: 0.08 });
    const eyeRingMat = new THREE.MeshStandardMaterial({ color: 0x4c0519, roughness: 0.6 });
    const eyeGoldMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, roughness: 0.18 });

    // Grounded frog haunches & webbed feet
    for (const side of [-1, 1]) {
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.032, 0.15), skinMat);
      foot.position.set(side * 0.2, 0.016, 0.05);
      group.add(foot);
      const haunch = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), skinMat);
      haunch.scale.set(0.85, 0.85, 1.2);
      haunch.position.set(side * 0.19, 0.12, -0.05);
      group.add(haunch);
      const foreLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.026, 0.16, 6), skinMat);
      foreLeg.position.set(side * 0.15, 0.09, 0.17);
      foreLeg.rotation.x = 0.25;
      group.add(foreLeg);
    }

    // Plump reddish-pink frog torso
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 12), skinMat);
    body.scale.set(1.12, 0.82, 1.18);
    body.position.set(0, 0.22, 0);
    group.add(body);

    const belly = new THREE.Mesh(new THREE.SphereGeometry(0.19, 10, 8), bellyMat);
    belly.scale.set(1.0, 0.65, 1.0);
    belly.position.set(0, 0.15, 0.09);
    group.add(belly);

    // Dorsal spiky crimson crest
    for (const [cz, cy, h] of [
      [0.06, 0.42, 0.1],
      [-0.04, 0.41, 0.12],
      [-0.14, 0.37, 0.095],
    ] as const) {
      const fin = new THREE.Mesh(new THREE.ConeGeometry(0.032, h, 5), crestMat);
      fin.position.set(0, cy, cz);
      fin.rotation.x = -0.25;
      group.add(fin);
    }

    // Bulging dark-marked eyes
    for (const side of [-1, 1]) {
      const mark = new THREE.Mesh(new THREE.SphereGeometry(0.068, 10, 8), eyeRingMat);
      mark.position.set(side * 0.125, 0.37, 0.15);
      group.add(mark);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 8), eyeGoldMat);
      eye.position.set(side * 0.13, 0.38, 0.185);
      group.add(eye);
      const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 6), eyeBlackMat);
      pupil.position.set(side * 0.135, 0.38, 0.225);
      group.add(pupil);
    }

    addShadowMesh(group);
    return true;
  }

  if (monsterSubclass === 'caramelo') {
    const group = new THREE.Group();
    const furMat = new THREE.MeshStandardMaterial({ color: 0x854d27, roughness: 0.86, metalness: 0.03 });
    const snoutMat = new THREE.MeshStandardMaterial({ color: 0xd6a679, roughness: 0.78, metalness: 0.03 });
    const spineMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.35, metalness: 0.08 });

    // 4 stubby paws grounded at y = 0
    for (const lx of [-0.14, 0.14]) {
      for (const lz of [-0.13, 0.13]) {
        const paw = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.052, 0.1, 8), furMat);
        paw.position.set(lx, 0.05, lz);
        group.add(paw);
      }
    }

    // Semi-square boxy brown body
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.28, 0.42), furMat);
    body.position.set(0, 0.22, 0);
    group.add(body);

    const snout = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), snoutMat);
    snout.scale.set(1.05, 0.78, 0.85);
    snout.position.set(0, 0.19, 0.22);
    group.add(snout);

    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), eyeBlackMat);
    nose.position.set(0, 0.21, 0.3);
    group.add(nose);

    // Big glossy dark eyes & small ears
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.048, 10, 8), eyeBlackMat);
      eye.position.set(side * 0.11, 0.28, 0.2);
      group.add(eye);
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.052, 8, 6), furMat);
      ear.scale.set(0.8, 1.0, 0.55);
      ear.position.set(side * 0.18, 0.35, 0.13);
      group.add(ear);
    }

    // Yellow conical spines along the back
    const spineCoords: Array<[number, number, number, number]> = [
      [0, 0.41, 0.08, 0.13],
      [-0.1, 0.4, 0.04, 0.12],
      [0.1, 0.4, 0.04, 0.12],
      [0, 0.42, -0.04, 0.15],
      [-0.12, 0.39, -0.08, 0.13],
      [0.12, 0.39, -0.08, 0.13],
      [0, 0.39, -0.15, 0.13],
    ];
    for (const [sx, sy, sz, sh] of spineCoords) {
      const quill = new THREE.Mesh(new THREE.ConeGeometry(0.036, sh, 6), spineMat);
      quill.position.set(sx, sy, sz);
      quill.rotation.set(-0.25, 0, -sx * 1.4);
      group.add(quill);
    }

    addShadowMesh(group);
    return true;
  }

  if (monsterSubclass === 'goblin_martelo') {
    const group = new THREE.Group();
    const skinMat = new THREE.MeshStandardMaterial({ color: 0x65a30d, roughness: 0.78, metalness: 0.04 });
    const tunicMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.85, metalness: 0.05 });
    const maskMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.45, metalness: 0.08 });
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.8, metalness: 0.05 });

    // Grounded boots & legs
    for (const side of [-1, 1]) {
      const boot = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.052, 0.14, 8), tunicMat);
      boot.position.set(side * 0.095, 0.07, 0);
      group.add(boot);
    }

    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.26, 8), tunicMat);
    torso.position.y = 0.27;
    group.add(torso);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.125, 10, 10), skinMat);
    head.position.set(0, 0.5, 0);
    group.add(head);

    // Pointy goblin ears
    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.14, 5), skinMat);
      ear.position.set(side * 0.15, 0.52, -0.01);
      ear.rotation.z = -side * 1.25;
      group.add(ear);
    }

    // Pale mask with horizontal-line eyes & serrated mouth
    const mask = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.1, 0.17, 10, 1, false, -1.1, 2.2), maskMat);
    mask.position.set(0, 0.5, 0.025);
    group.add(mask);
    for (const ex of [-0.045, 0.045]) {
      const slit = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.012, 0.015), eyeBlackMat);
      slit.position.set(ex, 0.53, 0.13);
      group.add(slit);
    }
    const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.022, 0.015), eyeBlackMat);
    mouth.position.set(0, 0.455, 0.128);
    group.add(mouth);

    // Left arm with round wooden shield
    const leftArm = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.028, 0.2, 6), skinMat);
    leftArm.position.set(-0.17, 0.32, 0.05);
    leftArm.rotation.z = 0.45;
    group.add(leftArm);
    const shield = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.032, 12), woodMat);
    shield.rotation.x = Math.PI / 2;
    shield.position.set(-0.22, 0.3, 0.13);
    group.add(shield);
    const boss = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 6), steelMat);
    boss.position.set(-0.22, 0.3, 0.155);
    group.add(boss);

    // Right arm with heavy warhammer
    const rightArm = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.028, 0.2, 6), skinMat);
    rightArm.position.set(0.17, 0.34, 0.06);
    rightArm.rotation.set(-0.4, 0, -0.45);
    group.add(rightArm);
    const haft = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.42, 6), woodMat);
    haft.position.set(0.24, 0.44, 0.14);
    haft.rotation.x = 0.25;
    group.add(haft);
    const hammerHead = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.12, 0.22), steelMat);
    hammerHead.position.set(0.24, 0.62, 0.18);
    hammerHead.rotation.x = 0.25;
    group.add(hammerHead);

    addShadowMesh(group);
    return true;
  }

  if (monsterSubclass === 'stapo') {
    const group = new THREE.Group();
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0x78716c, roughness: 0.9, metalness: 0.08 });
    const lightStoneMat = new THREE.MeshStandardMaterial({ color: 0xa8a29e, roughness: 0.82, metalness: 0.12 });
    const darkStoneMat = new THREE.MeshStandardMaterial({ color: 0x57534e, roughness: 0.92, metalness: 0.06 });

    // Amorphous Poring-like pile of grey stones grounded at y = 0
    const core = new THREE.Mesh(new THREE.DodecahedronGeometry(0.25, 0), stoneMat);
    core.scale.set(1.18, 0.9, 1.12);
    core.position.set(0, 0.21, 0);
    group.add(core);

    const boulders: Array<[number, number, number, number, THREE.Material]> = [
      [-0.18, 0.11, 0.09, 0.11, darkStoneMat],
      [0.19, 0.11, 0.07, 0.12, lightStoneMat],
      [-0.15, 0.12, -0.14, 0.12, lightStoneMat],
      [0.15, 0.12, -0.15, 0.11, darkStoneMat],
      [0, 0.34, -0.05, 0.12, lightStoneMat],
      [-0.11, 0.28, 0.04, 0.09, darkStoneMat],
      [0.12, 0.27, 0.05, 0.09, stoneMat],
    ];
    for (const [bx, by, bz, br, bMat] of boulders) {
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(br, 0), bMat);
      rock.position.set(bx, by, bz);
      rock.rotation.set(bx * 3, bz * 4, by * 2);
      group.add(rock);
    }

    // Dark eyes on front boulder face
    for (const ex of [-0.078, 0.078]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), eyeBlackMat);
      eye.scale.set(0.85, 1.15, 0.7);
      eye.position.set(ex, 0.23, 0.245);
      group.add(eye);
    }

    // Floating round pebble above the head
    const pebble = new THREE.Mesh(new THREE.DodecahedronGeometry(0.068, 1), lightStoneMat);
    pebble.position.set(0, 0.58, 0.02);
    group.add(pebble);

    addShadowMesh(group);
    return true;
  }

  if (monsterSubclass === 'escorpiao') {
    const group = new THREE.Group();
    const shellMat = new THREE.MeshStandardMaterial({ color: 0xc2410c, roughness: 0.34, metalness: 0.22 });
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0x9a3412, roughness: 0.42, metalness: 0.18 });
    const venomMat = new THREE.MeshStandardMaterial({
      color: 0xa855f7,
      emissive: 0x7e22ce,
      emissiveIntensity: 0.5,
      roughness: 0.2,
    });

    // Armored scorpion carapace
    const carapace = new THREE.Mesh(new THREE.SphereGeometry(0.19, 12, 8), shellMat);
    carapace.scale.set(1.05, 0.52, 1.38);
    carapace.position.set(0, 0.15, 0.02);
    group.add(carapace);

    // 8 grounded legs + 2 big pincer arms
    for (const side of [-1, 1]) {
      for (const lz of [-0.14, -0.04, 0.06, 0.16]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.011, 0.22, 5), bodyMat);
        leg.position.set(side * 0.22, 0.08, lz);
        leg.rotation.z = side * 0.72;
        group.add(leg);
      }
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.022, 0.2, 6), shellMat);
      arm.position.set(side * 0.16, 0.16, 0.24);
      arm.rotation.set(Math.PI / 2, 0, -side * 0.45);
      group.add(arm);
      const claw = new THREE.Mesh(new THREE.SphereGeometry(0.072, 8, 8), shellMat);
      claw.scale.set(0.75, 0.65, 1.35);
      claw.position.set(side * 0.19, 0.18, 0.36);
      claw.rotation.y = -side * 0.3;
      group.add(claw);

      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.02, 6, 6), eyeBlackMat);
      eye.position.set(side * 0.055, 0.21, 0.22);
      group.add(eye);
    }

    // Arched segmented tail curving overhead with purple-and-orange stinger
    const tailSegs: Array<[number, number, number]> = [
      [0.2, -0.22, 0.068],
      [0.32, -0.27, 0.06],
      [0.45, -0.23, 0.052],
      [0.54, -0.11, 0.046],
      [0.56, 0.04, 0.042],
    ];
    for (const [ty, tz, tr] of tailSegs) {
      const seg = new THREE.Mesh(new THREE.SphereGeometry(tr, 8, 8), bodyMat);
      seg.position.set(0, ty, tz);
      group.add(seg);
    }
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.052, 8, 8), venomMat);
    bulb.position.set(0, 0.54, 0.13);
    group.add(bulb);
    const stinger = new THREE.Mesh(new THREE.ConeGeometry(0.024, 0.14, 6), shellMat);
    stinger.position.set(0, 0.48, 0.21);
    stinger.rotation.x = Math.PI * 0.68;
    group.add(stinger);

    addShadowMesh(group);
    return true;
  }

  if (monsterSubclass === 'orc_guerreiro') {
    const group = new THREE.Group();
    const skinMat = new THREE.MeshStandardMaterial({ color: 0x3f8f3f, roughness: 0.78, metalness: 0.04 });
    const leatherMat = new THREE.MeshStandardMaterial({ color: 0x713f12, roughness: 0.86, metalness: 0.05 });
    const helmMat = new THREE.MeshStandardMaterial({ color: 0x701a45, roughness: 0.32, metalness: 0.58 });
    const hornMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.4, metalness: 0.06 });
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.82, metalness: 0.04 });

    for (const side of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.056, 0.24, 8), skinMat);
      leg.position.set(side * 0.11, 0.12, 0);
      group.add(leg);
    }
    const loincloth = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.16, 0.15, 8), leatherMat);
    loincloth.position.y = 0.27;
    group.add(loincloth);

    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.14, 0.28, 10), skinMat);
    torso.position.y = 0.46;
    group.add(torso);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 10), skinMat);
    head.position.set(0, 0.67, 0.02);
    group.add(head);

    // Reddish-purple horned war helm
    const helm = new THREE.Mesh(new THREE.SphereGeometry(0.132, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.62), helmMat);
    helm.position.set(0, 0.69, 0.01);
    group.add(helm);
    for (const side of [-1, 1]) {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.15, 6), hornMat);
      horn.position.set(side * 0.13, 0.78, 0.01);
      horn.rotation.z = -side * 0.65;
      group.add(horn);
      const tusk = new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.055, 5), hornMat);
      tusk.position.set(side * 0.045, 0.62, 0.125);
      group.add(tusk);
    }

    // Round wooden shield on left arm
    const leftArm = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.042, 0.24, 7), skinMat);
    leftArm.position.set(-0.22, 0.46, 0.04);
    leftArm.rotation.z = 0.35;
    group.add(leftArm);
    const shield = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.036, 12), woodMat);
    shield.rotation.x = Math.PI / 2;
    shield.position.set(-0.27, 0.44, 0.14);
    group.add(shield);

    // Wide steel cleaver/axe in right arm
    const rightArm = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.042, 0.24, 7), skinMat);
    rightArm.position.set(0.22, 0.47, 0.05);
    rightArm.rotation.set(-0.4, 0, -0.35);
    group.add(rightArm);
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.44, 6), woodMat);
    handle.position.set(0.28, 0.56, 0.15);
    handle.rotation.x = 0.25;
    group.add(handle);
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.22, 0.16), steelMat);
    blade.position.set(0.28, 0.72, 0.22);
    blade.rotation.x = 0.25;
    group.add(blade);

    addShadowMesh(group);
    return true;
  }

  if (monsterSubclass === 'orc_zumbi') {
    const group = new THREE.Group();
    const skinMat = new THREE.MeshStandardMaterial({ color: 0x4b5c4b, roughness: 0.9, metalness: 0.05 });
    const ragMat = new THREE.MeshStandardMaterial({ color: 0x3b2f2f, roughness: 0.92, metalness: 0.03 });
    const helmMat = new THREE.MeshStandardMaterial({ color: 0x3f2e3e, roughness: 0.65, metalness: 0.35 });
    const rustMat = new THREE.MeshStandardMaterial({ color: 0x7c2d12, roughness: 0.84, metalness: 0.38 });
    const eyeGlow = new THREE.MeshStandardMaterial({
      color: 0xa3e635,
      emissive: 0x65a30d,
      emissiveIntensity: 0.9,
      roughness: 0.18,
    });

    for (const side of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.05, 0.24, 8), skinMat);
      leg.position.set(side * 0.11, 0.12, side * 0.02);
      group.add(leg);
    }
    const rags = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.155, 0.16, 8), ragMat);
    rags.position.y = 0.27;
    group.add(rags);

    // Hunched decaying orc torso
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.135, 0.28, 10), skinMat);
    torso.position.set(0, 0.45, 0.03);
    torso.rotation.x = 0.18;
    group.add(torso);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.115, 10, 10), skinMat);
    head.position.set(0, 0.65, 0.08);
    group.add(head);

    // Crooked cracked horned helm
    const helm = new THREE.Mesh(new THREE.SphereGeometry(0.126, 9, 8, 0, Math.PI * 2, 0, Math.PI * 0.58), helmMat);
    helm.position.set(0.01, 0.68, 0.07);
    helm.rotation.z = -0.18;
    group.add(helm);
    const horn = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.13, 5), ragMat);
    horn.position.set(-0.12, 0.76, 0.07);
    horn.rotation.z = 0.72;
    group.add(horn);

    for (const ex of [-0.042, 0.042]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.02, 6, 6), eyeGlow);
      eye.position.set(ex, 0.65, 0.185);
      group.add(eye);
    }

    // Worn wooden shield & rusted cleaver
    const shield = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.032, 10), ragMat);
    shield.rotation.x = Math.PI / 2;
    shield.position.set(-0.24, 0.42, 0.16);
    group.add(shield);

    const cleaver = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.28, 0.14), rustMat);
    cleaver.position.set(0.25, 0.46, 0.2);
    cleaver.rotation.x = 0.55;
    group.add(cleaver);

    addShadowMesh(group);
    return true;
  }

  if (monsterSubclass === 'hode') {
    const group = new THREE.Group();
    const dirtMat = new THREE.MeshStandardMaterial({ color: 0x785535, roughness: 0.94, metalness: 0.02 });
    const wormMat = new THREE.MeshStandardMaterial({ color: 0xc29b6f, roughness: 0.58, metalness: 0.06 });
    const ringMat = new THREE.MeshStandardMaterial({ color: 0x926c44, roughness: 0.72, metalness: 0.05 });
    const mawMat = new THREE.MeshStandardMaterial({ color: 0x450a0a, roughness: 0.4 });
    const toothMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.35 });

    // Grounded cracked soil mound
    const mound = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.34, 0.12, 10), dirtMat);
    mound.position.y = 0.06;
    group.add(mound);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const clod = new THREE.Mesh(new THREE.DodecahedronGeometry(0.075, 0), dirtMat);
      clod.position.set(Math.cos(a) * 0.25, 0.06, Math.sin(a) * 0.25);
      group.add(clod);
    }

    // Segmented earthworm rising vertically & curving forward
    const segs: Array<[number, number, number]> = [
      [0.18, 0.0, 0.145],
      [0.31, 0.01, 0.138],
      [0.44, 0.04, 0.132],
      [0.56, 0.09, 0.125],
      [0.66, 0.16, 0.118],
    ];
    for (let i = 0; i < segs.length; i++) {
      const [sy, sz, sr] = segs[i];
      const seg = new THREE.Mesh(
        new THREE.SphereGeometry(sr, 12, 10),
        i % 2 === 0 ? wormMat : ringMat,
      );
      seg.scale.set(1.0, 0.85, 1.0);
      seg.position.set(0, sy, sz);
      group.add(seg);
    }

    // Circular toothed maw facing forward
    const maw = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.07, 0.06, 10), mawMat);
    maw.rotation.x = Math.PI / 2;
    maw.position.set(0, 0.67, 0.25);
    group.add(maw);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.016, 0.048, 4), toothMat);
      tooth.position.set(Math.cos(a) * 0.075, 0.67 + Math.sin(a) * 0.075, 0.27);
      tooth.rotation.x = Math.PI / 2;
      group.add(tooth);
    }

    addShadowMesh(group);
    return true;
  }

  if (monsterSubclass === 'louva_a_deus') {
    const group = new THREE.Group();
    const mantisMat = new THREE.MeshStandardMaterial({ color: 0x4d7c0f, roughness: 0.42, metalness: 0.16 });
    const lightGreenMat = new THREE.MeshStandardMaterial({ color: 0x84cc16, roughness: 0.36, metalness: 0.12 });
    const brownTrimMat = new THREE.MeshStandardMaterial({ color: 0x713f12, roughness: 0.55, metalness: 0.1 });

    // Tall upright hind legs grounded at y = 0
    for (const side of [-1, 1]) {
      const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.014, 0.32, 6), mantisMat);
      shin.position.set(side * 0.14, 0.15, -0.02);
      shin.rotation.z = side * 0.22;
      group.add(shin);
      const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.02, 0.22, 6), brownTrimMat);
      thigh.position.set(side * 0.11, 0.3, -0.06);
      thigh.rotation.set(0.45, 0, -side * 0.25);
      group.add(thigh);
    }

    // Elongated mantis abdomen & slender upright thorax
    const abdomen = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), brownTrimMat);
    abdomen.scale.set(0.85, 0.78, 1.75);
    abdomen.position.set(0, 0.33, -0.14);
    abdomen.rotation.x = -0.35;
    group.add(abdomen);

    const thorax = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.06, 0.34, 8), mantisMat);
    thorax.position.set(0, 0.54, 0.02);
    thorax.rotation.x = 0.18;
    group.add(thorax);

    // Triangular mantis head with wide side eyes & antennae
    const head = new THREE.Mesh(new THREE.ConeGeometry(0.088, 0.12, 3), lightGreenMat);
    head.rotation.x = Math.PI;
    head.position.set(0, 0.73, 0.08);
    group.add(head);

    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), eyeBlackMat);
      eye.position.set(side * 0.065, 0.76, 0.11);
      group.add(eye);

      const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.008, 0.22, 5), lightGreenMat);
      ant.position.set(side * 0.045, 0.85, 0.11);
      ant.rotation.set(0.3, 0, -side * 0.35);
      group.add(ant);

      // Scythe-shaped raptorial forelegs raised in guard
      const upperArm = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.02, 0.2, 6), mantisMat);
      upperArm.position.set(side * 0.12, 0.62, 0.12);
      upperArm.rotation.set(-0.9, 0, -side * 0.35);
      group.add(upperArm);

      const scythe = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.26, 5), lightGreenMat);
      scythe.position.set(side * 0.16, 0.53, 0.24);
      scythe.rotation.set(Math.PI * 0.78, 0, -side * 0.18);
      group.add(scythe);
    }

    addShadowMesh(group);
    return true;
  }

  if (monsterSubclass === 'magnolia') {
    const group = new THREE.Group();
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xfefce8, roughness: 0.24, metalness: 0.04 });
    const yolkMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xd97706,
      emissiveIntensity: 0.18,
      roughness: 0.15,
      metalness: 0.08,
    });
    const panMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.28, metalness: 0.74 });
    const handleMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.72, metalness: 0.12 });

    // Fried egg white resting flat at y = 0
    const eggWhite = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.34, 0.055, 16), whiteMat);
    eggWhite.scale.set(1.12, 1.0, 0.94);
    eggWhite.position.set(0, 0.028, 0);
    group.add(eggWhite);
    for (const [lx, lz, lr] of [
      [-0.2, 0.14, 0.14],
      [0.22, -0.1, 0.15],
      [-0.14, -0.18, 0.13],
    ] as const) {
      const lobe = new THREE.Mesh(new THREE.CylinderGeometry(lr, lr + 0.01, 0.05, 10), whiteMat);
      lobe.position.set(lx, 0.025, lz);
      group.add(lobe);
    }

    // Glossy golden yolk dome with mischievous eyes
    const yolk = new THREE.Mesh(new THREE.SphereGeometry(0.18, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.62), yolkMat);
    yolk.position.set(0, 0.045, 0.02);
    group.add(yolk);
    for (const ex of [-0.058, 0.058]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 8), eyeBlackMat);
      eye.position.set(ex, 0.15, 0.165);
      group.add(eye);
    }

    // Floating dark metallic frying pan hovering angled above the egg
    const panGroup = new THREE.Group();
    panGroup.position.set(0.06, 0.56, -0.02);
    panGroup.rotation.set(0.45, 0.2, -0.42);
    const panBody = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.2, 0.065, 16), panMat);
    panGroup.add(panBody);
    const panRim = new THREE.Mesh(new THREE.TorusGeometry(0.215, 0.018, 6, 16), panMat);
    panRim.rotation.x = Math.PI / 2;
    panRim.position.y = 0.03;
    panGroup.add(panRim);
    const panHandle = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.3, 8), handleMat);
    panHandle.rotation.z = Math.PI / 2;
    panHandle.position.set(0.32, 0.02, 0);
    panGroup.add(panHandle);
    group.add(panGroup);

    addShadowMesh(group);
    return true;
  }

  if (monsterSubclass === 'selvagem') {
    const group = new THREE.Group();
    const hideMat = new THREE.MeshStandardMaterial({ color: 0x6b4226, roughness: 0.88, metalness: 0.04 });
    const bristleMat = new THREE.MeshStandardMaterial({ color: 0xebd5b3, roughness: 0.85, metalness: 0.02 });
    const tuskMat = new THREE.MeshStandardMaterial({ color: 0xfef9c3, roughness: 0.32, metalness: 0.08 });
    const eyeRedMat = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xdc2626,
      emissiveIntensity: 0.85,
      roughness: 0.16,
    });

    // 4 cloven legs grounded at y = 0
    for (const lx of [-0.14, 0.14]) {
      for (const lz of [-0.18, 0.16]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.034, 0.18, 7), hideMat);
        leg.position.set(lx, 0.09, lz);
        group.add(leg);
      }
    }

    // Heavy wild boar barrel body
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), hideMat);
    body.scale.set(0.95, 0.88, 1.38);
    body.position.set(0, 0.28, -0.02);
    group.add(body);

    // Cream bristled dorsal mane ridge
    for (const [mz, my] of [
      [0.14, 0.5],
      [0.02, 0.51],
      [-0.1, 0.49],
      [-0.22, 0.44],
    ] as const) {
      const mane = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.14, 6), bristleMat);
      mane.position.set(0, my, mz);
      mane.rotation.x = -0.35;
      group.add(mane);
    }

    // Boar head, flat snout, glowing red eyes & curved ivory tusks
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.155, 10, 8), hideMat);
    head.scale.set(0.95, 0.9, 1.15);
    head.position.set(0, 0.31, 0.27);
    group.add(head);

    const snout = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.08, 0.1, 10), bristleMat);
    snout.rotation.x = Math.PI / 2;
    snout.position.set(0, 0.27, 0.43);
    group.add(snout);

    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 8), eyeRedMat);
      eye.position.set(side * 0.095, 0.36, 0.35);
      group.add(eye);
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.11, 5), hideMat);
      ear.position.set(side * 0.12, 0.44, 0.24);
      ear.rotation.z = -side * 0.4;
      group.add(ear);
      const tusk = new THREE.Mesh(new THREE.ConeGeometry(0.024, 0.16, 6), tuskMat);
      tusk.position.set(side * 0.1, 0.31, 0.44);
      tusk.rotation.set(0.35, 0, -side * 0.45);
      group.add(tusk);
    }

    addShadowMesh(group);
    return true;
  }

  if (monsterSubclass === 'lobo_deserto') {
    const group = new THREE.Group();
    const furMat = new THREE.MeshStandardMaterial({ color: 0xb47b47, roughness: 0.84, metalness: 0.03 });
    const creamMat = new THREE.MeshStandardMaterial({ color: 0xf3d7b3, roughness: 0.86, metalness: 0.02 });
    const ridgeMat = new THREE.MeshStandardMaterial({ color: 0x7c2d12, roughness: 0.82, metalness: 0.04 });
    const eyeAmberMat = new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xd97706,
      emissiveIntensity: 0.8,
      roughness: 0.16,
    });

    // 4 agile desert wolf legs grounded at y = 0
    for (const lx of [-0.11, 0.11]) {
      for (const lz of [-0.19, 0.16]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.026, 0.24, 7), creamMat);
        leg.position.set(lx, 0.12, lz);
        group.add(leg);
      }
    }

    // Lean wolf torso & cream underbelly
    const torso = new THREE.Mesh(new THREE.SphereGeometry(0.165, 12, 10), furMat);
    torso.scale.set(0.82, 0.85, 1.55);
    torso.position.set(0, 0.29, -0.02);
    group.add(torso);

    // Spiky dorsal fur ridge
    for (const [rz, ry] of [
      [0.14, 0.44],
      [0.02, 0.45],
      [-0.1, 0.43],
      [-0.2, 0.39],
    ] as const) {
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.12, 5), ridgeMat);
      spike.position.set(0, ry, rz);
      spike.rotation.x = -0.45;
      group.add(spike);
    }

    // Snarling wolf head, muzzle, ears & bushy tail
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), furMat);
    head.position.set(0, 0.39, 0.24);
    group.add(head);
    const muzzle = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.068, 0.14), creamMat);
    muzzle.position.set(0, 0.36, 0.35);
    group.add(muzzle);

    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.12, 5), ridgeMat);
      ear.position.set(side * 0.075, 0.51, 0.21);
      ear.rotation.z = -side * 0.2;
      group.add(ear);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 6), eyeAmberMat);
      eye.position.set(side * 0.062, 0.42, 0.32);
      group.add(eye);
    }

    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.28, 7), creamMat);
    tail.position.set(0, 0.34, -0.34);
    tail.rotation.x = -1.15;
    group.add(tail);

    addShadowMesh(group);
    return true;
  }

  if (monsterSubclass === 'goblin_arqueiro') {
    const group = new THREE.Group();
    const skinMat = new THREE.MeshStandardMaterial({ color: 0x7e4ea3, roughness: 0.78, metalness: 0.05 });
    const tunicMat = new THREE.MeshStandardMaterial({ color: 0x3b2f2f, roughness: 0.86, metalness: 0.04 });
    const maskMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.44, metalness: 0.08 });
    const bowMat = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.72, metalness: 0.06 });
    const fletchMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.5 });

    for (const side of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.048, 0.15, 7), tunicMat);
      leg.position.set(side * 0.095, 0.075, side * 0.03);
      group.add(leg);
    }
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.135, 0.25, 8), tunicMat);
    torso.position.y = 0.27;
    group.add(torso);

    // Quiver on back
    const quiver = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.036, 0.24, 7), bowMat);
    quiver.position.set(-0.07, 0.34, -0.14);
    quiver.rotation.z = -0.32;
    group.add(quiver);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 10), skinMat);
    head.position.set(0, 0.49, 0);
    group.add(head);

    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.13, 5), skinMat);
      ear.position.set(side * 0.145, 0.51, -0.01);
      ear.rotation.z = -side * 1.25;
      group.add(ear);
    }

    // Pale mask with 4-point star eyes & stitched grin
    const mask = new THREE.Mesh(new THREE.CylinderGeometry(0.106, 0.098, 0.165, 10, 1, false, -1.1, 2.2), maskMat);
    mask.position.set(0, 0.49, 0.025);
    group.add(mask);
    for (const ex of [-0.044, 0.044]) {
      const hBar = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.011, 0.012), eyeBlackMat);
      hBar.position.set(ex, 0.52, 0.128);
      group.add(hBar);
      const vBar = new THREE.Mesh(new THREE.BoxGeometry(0.011, 0.04, 0.012), eyeBlackMat);
      vBar.position.set(ex, 0.52, 0.128);
      group.add(vBar);
    }
    const grin = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.016, 0.012), eyeBlackMat);
    grin.position.set(0, 0.445, 0.125);
    group.add(grin);

    // Curved wooden bow & red-fletched arrow
    const bow = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.018, 6, 14, Math.PI * 1.15), bowMat);
    bow.position.set(-0.08, 0.36, 0.22);
    bow.rotation.set(0, Math.PI / 2, -Math.PI * 0.57);
    group.add(bow);

    const arrow = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.42, 6), bowMat);
    arrow.rotation.x = Math.PI / 2;
    arrow.position.set(-0.08, 0.36, 0.28);
    group.add(arrow);
    const arrowTip = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.06, 5), steelMat);
    arrowTip.rotation.x = Math.PI / 2;
    arrowTip.position.set(-0.08, 0.36, 0.5);
    group.add(arrowTip);
    const fletch = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.048, 0.07), fletchMat);
    fletch.position.set(-0.08, 0.36, 0.11);
    group.add(fletch);

    addShadowMesh(group);
    return true;
  }

  if (monsterSubclass === 'frilldora') {
    const group = new THREE.Group();
    const scaleMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.48, metalness: 0.1 });
    const darkGreenMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.56, metalness: 0.08 });
    const frillMat = new THREE.MeshStandardMaterial({ color: 0xf472b6, roughness: 0.42, metalness: 0.06, side: THREE.DoubleSide });
    const eyeMat = new THREE.MeshStandardMaterial({
      color: 0xf97316,
      emissive: 0xea580c,
      emissiveIntensity: 0.55,
      roughness: 0.15,
    });

    // Agile lizard legs grounded at y = 0
    for (const side of [-1, 1]) {
      const hind = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.026, 0.22, 7), darkGreenMat);
      hind.position.set(side * 0.13, 0.11, -0.08);
      hind.rotation.z = side * 0.28;
      group.add(hind);
      const fore = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.022, 0.17, 6), scaleMat);
      fore.position.set(side * 0.12, 0.085, 0.14);
      fore.rotation.z = side * 0.22;
      group.add(fore);
    }

    // Sleek green lizard body & long tapering tail
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), scaleMat);
    body.scale.set(0.85, 0.8, 1.55);
    body.position.set(0, 0.22, 0.02);
    body.rotation.x = -0.22;
    group.add(body);

    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.072, 0.46, 8), darkGreenMat);
    tail.rotation.x = -Math.PI / 2 - 0.15;
    tail.position.set(0, 0.14, -0.34);
    group.add(tail);

    // Wide pink-edged scalloped neck frill
    const frillOuter = new THREE.Mesh(new THREE.CircleGeometry(0.24, 14), frillMat);
    frillOuter.scale.set(1.25, 1.05, 1.0);
    frillOuter.position.set(0, 0.37, 0.17);
    frillOuter.rotation.x = -0.22;
    group.add(frillOuter);
    const frillInner = new THREE.Mesh(new THREE.CircleGeometry(0.17, 12), scaleMat);
    frillInner.scale.set(1.22, 1.0, 1.0);
    frillInner.position.set(0, 0.37, 0.185);
    frillInner.rotation.x = -0.22;
    group.add(frillInner);

    // Lizard head & oversized red-orange eyes
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.105, 10, 8), scaleMat);
    head.scale.set(0.95, 0.85, 1.3);
    head.position.set(0, 0.37, 0.26);
    group.add(head);

    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 8), eyeMat);
      eye.position.set(side * 0.072, 0.41, 0.3);
      group.add(eye);
      const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 6), eyeBlackMat);
      pupil.position.set(side * 0.08, 0.41, 0.335);
      group.add(pupil);
    }

    addShadowMesh(group);
    return true;
  }

  if (monsterSubclass === 'munak') {
    const group = new THREE.Group();
    const robeMat = new THREE.MeshStandardMaterial({ color: 0x6b2737, roughness: 0.82, metalness: 0.05 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0xe7d3b0, roughness: 0.72, metalness: 0.06 });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.76, metalness: 0.04 });
    const hairMat = new THREE.MeshStandardMaterial({ color: 0x1e1b2e, roughness: 0.85 });
    const talismanMat = new THREE.MeshStandardMaterial({
      color: 0xfde047,
      emissive: 0xca8a04,
      emissiveIntensity: 0.25,
      roughness: 0.55,
    });
    const runeMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.4 });

    // Grounded shoes & long maroon-brown Chinese robe
    for (const side of [-1, 1]) {
      const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.045, 0.12), hairMat);
      shoe.position.set(side * 0.075, 0.022, 0.02);
      group.add(shoe);
    }
    const robe = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.19, 0.46, 12), robeMat);
    robe.position.y = 0.27;
    group.add(robe);
    const hem = new THREE.Mesh(new THREE.TorusGeometry(0.188, 0.016, 6, 14), trimMat);
    hem.rotation.x = Math.PI / 2;
    hem.position.y = 0.05;
    group.add(hem);

    // Pale undead head & dark braided pigtails
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.115, 10, 10), skinMat);
    head.position.set(0, 0.61, 0);
    group.add(head);
    for (const side of [-1, 1]) {
      const braid = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.018, 0.26, 6), hairMat);
      braid.position.set(side * 0.11, 0.49, -0.05);
      braid.rotation.z = side * 0.15;
      group.add(braid);
    }

    // Traditional Qing hat with red bead
    const hatBrim = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.165, 0.032, 12), hairMat);
    hatBrim.position.set(0, 0.7, 0);
    group.add(hatBrim);
    const hatCrown = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.125, 0.09, 12), robeMat);
    hatCrown.position.set(0, 0.75, 0);
    group.add(hatCrown);
    const bead = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 8), runeMat);
    bead.position.set(0, 0.81, 0);
    group.add(bead);

    // Yellow paper talisman hanging over face
    const talisman = new THREE.Mesh(new THREE.BoxGeometry(0.078, 0.165, 0.01), talismanMat);
    talisman.position.set(0, 0.61, 0.125);
    group.add(talisman);
    const rune = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.1, 0.012), runeMat);
    rune.position.set(0, 0.61, 0.128);
    group.add(rune);

    // Outstretched jiangshi arms & pale clawed hands
    for (const side of [-1, 1]) {
      const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.058, 0.28, 8), robeMat);
      sleeve.rotation.x = Math.PI / 2;
      sleeve.position.set(side * 0.15, 0.44, 0.16);
      group.add(sleeve);
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 6), skinMat);
      hand.position.set(side * 0.15, 0.44, 0.31);
      group.add(hand);
    }

    addShadowMesh(group);
    return true;
  }

  // ==================== LOTE 3 (PARTE 1 — LV 31–40) ====================

  if (monsterSubclass === 'arenoso') {
    const group = new THREE.Group();
    const sandLightMat = new THREE.MeshStandardMaterial({
      color: 0xe6cb8f,
      roughness: 0.94,
      metalness: 0.02,
    });
    const sandMidMat = new THREE.MeshStandardMaterial({
      color: 0xcba865,
      roughness: 0.96,
      metalness: 0.02,
    });
    const sandGrainMat = new THREE.MeshStandardMaterial({
      color: 0xa68345,
      roughness: 0.9,
      metalness: 0.05,
    });
    const cavityMat = new THREE.MeshStandardMaterial({
      color: 0x160f0a,
      roughness: 0.95,
      metalness: 0.04,
    });
    const throatGlintMat = new THREE.MeshStandardMaterial({
      color: 0x451a03,
      emissive: 0x78350f,
      emissiveIntensity: 0.35,
      roughness: 0.4,
    });

    // Broad granular sand base grounded at y = 0
    const baseSkirt = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.34, 0.14, 14), sandMidMat);
    baseSkirt.position.y = 0.07;
    group.add(baseSkirt);

    // Main conical sand-mound torso
    const mainMound = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.56, 14), sandLightMat);
    mainMound.position.y = 0.32;
    group.add(mainMound);

    // Asymmetric secondary sand lobes for organic granular dune silhouette
    const lobes: Array<[number, number, number, number, number, number]> = [
      [-0.14, 0.17, -0.05, 0.15, 0.14, 0.14],
      [0.15, 0.15, -0.04, 0.14, 0.12, 0.13],
      [0.0, 0.24, -0.14, 0.17, 0.18, 0.15],
      [0.02, 0.52, -0.02, 0.1, 0.12, 0.09],
    ];
    for (const [lx, ly, lz, sx, sy, sz] of lobes) {
      const lobe = new THREE.Mesh(new THREE.DodecahedronGeometry(1, 1), sandMidMat);
      lobe.scale.set(sx, sy, sz);
      lobe.position.set(lx, ly, lz);
      group.add(lobe);
    }

    // Dark vertical front mouth cavity framed by sandy lip ridges
    const mouthCavity = new THREE.Mesh(new THREE.CapsuleGeometry(0.052, 0.18, 6, 10), cavityMat);
    mouthCavity.scale.set(0.85, 1.0, 0.55);
    mouthCavity.position.set(0, 0.26, 0.2);
    mouthCavity.rotation.x = -0.22;
    group.add(mouthCavity);

    const innerThroat = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 8), throatGlintMat);
    innerThroat.scale.set(0.75, 1.4, 0.5);
    innerThroat.position.set(0, 0.25, 0.212);
    group.add(innerThroat);

    for (const side of [-1, 1]) {
      const lipRidge = new THREE.Mesh(new THREE.CapsuleGeometry(0.026, 0.18, 5, 8), sandLightMat);
      lipRidge.position.set(side * 0.068, 0.26, 0.205);
      lipRidge.rotation.x = -0.24;
      lipRidge.rotation.z = side * -0.08;
      group.add(lipRidge);
    }

    // Scattered granular sand pebbles around the skirt
    for (let i = 0; i < 8; i++) {
      const angle = (i / 8) * Math.PI * 2 + 0.3;
      const r = 0.27 + (i % 2) * 0.045;
      const pebble = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.028 + (i % 3) * 0.008, 0),
        sandGrainMat,
      );
      pebble.position.set(Math.cos(angle) * r, 0.025 + (i % 2) * 0.015, Math.sin(angle) * r);
      group.add(pebble);
    }

    addShadowMesh(group);
    return true;
  }

  if (monsterSubclass === 'bongun') {
    const group = new THREE.Group();
    const robeMat = new THREE.MeshStandardMaterial({
      color: 0x3b4b96,
      roughness: 0.8,
      metalness: 0.06,
    });
    const pantsMat = new THREE.MeshStandardMaterial({
      color: 0x1e2235,
      roughness: 0.86,
      metalness: 0.04,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: 0x93c5fd,
      roughness: 0.45,
      metalness: 0.22,
    });
    const skinMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      roughness: 0.74,
      metalness: 0.04,
    });
    const pompomMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xa16207,
      emissiveIntensity: 0.2,
      roughness: 0.65,
    });
    const talismanMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xca8a04,
      emissiveIntensity: 0.25,
      roughness: 0.55,
    });
    const runeMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.4 });

    // Grounded dark shoes & trousers (y = 0)
    for (const side of [-1, 1]) {
      const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.048, 0.125), pantsMat);
      shoe.position.set(side * 0.075, 0.024, 0.02);
      group.add(shoe);
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.042, 0.22, 8), pantsMat);
      leg.position.set(side * 0.075, 0.14, 0);
      group.add(leg);
    }

    // Blue-purple traditional Chinese coat with trim
    const robe = new THREE.Mesh(new THREE.CylinderGeometry(0.118, 0.175, 0.34, 12), robeMat);
    robe.position.y = 0.36;
    group.add(robe);
    const hem = new THREE.Mesh(new THREE.TorusGeometry(0.172, 0.015, 6, 14), trimMat);
    hem.rotation.x = Math.PI / 2;
    hem.position.y = 0.2;
    group.add(hem);
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.016, 6, 12), trimMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 0.52;
    group.add(collar);

    // Pale undead head & dark hair queue at back
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.115, 10, 10), skinMat);
    head.position.set(0, 0.62, 0);
    group.add(head);
    const queueBraid = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.015, 0.28, 6), pantsMat);
    queueBraid.position.set(0, 0.46, -0.11);
    queueBraid.rotation.x = 0.18;
    group.add(queueBraid);

    // Matching blue-purple round Qing hat with yellow pompom on top
    const hatBrim = new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.16, 0.032, 12), pantsMat);
    hatBrim.position.set(0, 0.705, 0);
    group.add(hatBrim);
    const hatCrown = new THREE.Mesh(new THREE.SphereGeometry(0.125, 12, 8), robeMat);
    hatCrown.scale.set(1, 0.72, 1);
    hatCrown.position.set(0, 0.745, 0);
    group.add(hatCrown);
    const pompom = new THREE.Mesh(new THREE.SphereGeometry(0.038, 10, 8), pompomMat);
    pompom.position.set(0, 0.84, 0);
    group.add(pompom);

    // Small yellow paper talisman hanging from front of hat
    const talisman = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.14, 0.01), talismanMat);
    talisman.position.set(0, 0.63, 0.128);
    group.add(talisman);
    const rune = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.085, 0.012), runeMat);
    rune.position.set(0, 0.63, 0.131);
    group.add(rune);

    // Stiff outstretched jiangshi arms & pale hands
    for (const side of [-1, 1]) {
      const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.056, 0.28, 8), robeMat);
      sleeve.rotation.x = Math.PI / 2;
      sleeve.position.set(side * 0.155, 0.45, 0.15);
      group.add(sleeve);
      const cuff = new THREE.Mesh(new THREE.TorusGeometry(0.054, 0.01, 6, 10), trimMat);
      cuff.position.set(side * 0.155, 0.45, 0.28);
      group.add(cuff);
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 6), skinMat);
      hand.position.set(side * 0.155, 0.45, 0.31);
      group.add(hand);
    }

    addShadowMesh(group);
    return true;
  }

  if (monsterSubclass === 'carnical') {
    const group = new THREE.Group();
    const rotSkinMat = new THREE.MeshStandardMaterial({
      color: 0x7a8f72,
      roughness: 0.76,
      metalness: 0.05,
    });
    const darkRotMat = new THREE.MeshStandardMaterial({
      color: 0x52614d,
      roughness: 0.84,
      metalness: 0.04,
    });
    const ragsMat = new THREE.MeshStandardMaterial({
      color: 0x453a2f,
      roughness: 0.94,
      metalness: 0.02,
    });
    const mouthMat = new THREE.MeshStandardMaterial({ color: 0x26090c, roughness: 0.55 });
    const toothMat = new THREE.MeshStandardMaterial({ color: 0xe5e0c8, roughness: 0.35 });
    const eyeGlowMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xca8a04,
      emissiveIntensity: 0.9,
      roughness: 0.2,
    });
    const flyWingMat = new THREE.MeshStandardMaterial({
      color: 0xcbd5e1,
      transparent: true,
      opacity: 0.55,
      roughness: 0.2,
      side: THREE.DoubleSide,
    });

    // Bare undead feet & tattered ragged pants grounded at y = 0
    for (const side of [-1, 1]) {
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.032, 0.125), rotSkinMat);
      foot.position.set(side * 0.09, 0.016, 0.03);
      group.add(foot);
      const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.03, 0.18, 7), rotSkinMat);
      shin.position.set(side * 0.09, 0.11, 0);
      shin.rotation.x = -0.14;
      group.add(shin);
      const thighRag = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.044, 0.17, 7), ragsMat);
      thighRag.position.set(side * 0.085, 0.25, -0.02);
      thighRag.rotation.x = 0.24;
      group.add(thighRag);
    }

    const pelvisRag = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.11, 0.14), ragsMat);
    pelvisRag.position.set(0, 0.32, -0.03);
    group.add(pelvisRag);

    // Hunched decaying torso with protruding spine/ribs
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.2, 6, 10), rotSkinMat);
    torso.position.set(0, 0.48, 0.03);
    torso.rotation.x = 0.52;
    group.add(torso);

    for (let r = 0; r < 3; r++) {
      const rib = new THREE.Mesh(new THREE.TorusGeometry(0.095 - r * 0.008, 0.012, 5, 10), darkRotMat);
      rib.position.set(0, 0.43 + r * 0.055, 0.04 + r * 0.015);
      rib.rotation.x = Math.PI / 2 + 0.45;
      group.add(rib);
    }

    // Long clawing arms reaching forward
    for (const side of [-1, 1]) {
      const upperArm = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.028, 0.22, 7), darkRotMat);
      upperArm.position.set(side * 0.145, 0.49, 0.08);
      upperArm.rotation.x = 0.85;
      upperArm.rotation.z = side * -0.18;
      group.add(upperArm);
      const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.022, 0.22, 7), rotSkinMat);
      forearm.position.set(side * 0.16, 0.39, 0.22);
      forearm.rotation.x = 1.25;
      group.add(forearm);
      const claw = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.075, 5), darkRotMat);
      claw.position.set(side * 0.16, 0.35, 0.34);
      claw.rotation.x = Math.PI / 2 + 0.25;
      group.add(claw);
    }

    // Gaunt head with wide gaping mouth & uneven teeth
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.115, 10, 8), rotSkinMat);
    head.scale.set(0.92, 1.12, 1.02);
    head.position.set(0, 0.62, 0.15);
    group.add(head);

    const gapingMouth = new THREE.Mesh(new THREE.SphereGeometry(0.068, 8, 8), mouthMat);
    gapingMouth.scale.set(0.9, 1.25, 0.65);
    gapingMouth.position.set(0, 0.56, 0.235);
    group.add(gapingMouth);

    for (const tx of [-0.032, 0, 0.032]) {
      const tooth = new THREE.Mesh(new THREE.ConeGeometry(0.01, 0.028, 4), toothMat);
      tooth.rotation.x = Math.PI;
      tooth.position.set(tx, 0.605, 0.268);
      group.add(tooth);
    }

    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.02, 6, 6), eyeGlowMat);
      eye.position.set(side * 0.044, 0.655, 0.245);
      group.add(eye);
    }

    // Buzzing dark flies orbiting around head and shoulders
    const flyOffsets: Array<[number, number, number]> = [
      [-0.22, 0.74, 0.18],
      [0.24, 0.69, 0.12],
      [0.14, 0.82, -0.05],
      [-0.18, 0.56, 0.25],
      [0.04, 0.84, 0.22],
    ];
    for (const [fx, fy, fz] of flyOffsets) {
      const flyBody = new THREE.Mesh(new THREE.SphereGeometry(0.015, 6, 5), eyeBlackMat);
      flyBody.position.set(fx, fy, fz);
      group.add(flyBody);
      const wing = new THREE.Mesh(new THREE.CircleGeometry(0.02, 5), flyWingMat);
      wing.position.set(fx, fy + 0.015, fz);
      wing.rotation.x = 0.6;
      group.add(wing);
    }

    addShadowMesh(group);
    return true;
  }

  if (monsterSubclass === 'dokebi') {
    const group = new THREE.Group();
    const skinMat = new THREE.MeshStandardMaterial({
      color: 0x8f5d3e,
      roughness: 0.74,
      metalness: 0.05,
    });
    const hairMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      roughness: 0.68,
      metalness: 0.04,
    });
    const loinMat = new THREE.MeshStandardMaterial({
      color: 0xb45309,
      roughness: 0.88,
      metalness: 0.04,
    });
    const lipMat = new THREE.MeshStandardMaterial({
      color: 0xf472b6,
      roughness: 0.45,
      metalness: 0.05,
    });
    const hornMat = new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      roughness: 0.38,
      metalness: 0.18,
    });
    const clubPinkMat = new THREE.MeshStandardMaterial({
      color: 0xec4899,
      roughness: 0.42,
      metalness: 0.16,
    });
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.25 });

    // Grounded stout imp legs & feet (y = 0)
    for (const side of [-1, 1]) {
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.036, 0.105), skinMat);
      foot.position.set(side * 0.072, 0.018, 0.02);
      group.add(foot);
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.036, 0.16, 8), skinMat);
      leg.position.set(side * 0.072, 0.1, 0);
      group.add(leg);
    }

    // Compact imp torso & loincloth
    const loincloth = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.135, 0.12, 10), loinMat);
    loincloth.position.y = 0.21;
    group.add(loincloth);
    const torso = new THREE.Mesh(new THREE.SphereGeometry(0.125, 10, 10), skinMat);
    torso.scale.set(1.0, 1.08, 0.9);
    torso.position.y = 0.34;
    group.add(torso);

    // Arms
    for (const side of [-1, 1]) {
      const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.032, 0.14, 5, 8), skinMat);
      arm.position.set(side * 0.145, 0.33, 0.03);
      arm.rotation.z = side * 0.42;
      arm.rotation.x = 0.25;
      group.add(arm);
    }

    // Expressive imp head, pointed ears, wide pink lips, spiky blonde hair & spiral horn
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.135, 12, 10), skinMat);
    head.position.set(0, 0.54, 0.02);
    group.add(head);

    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.038, 0.14, 6), skinMat);
      ear.position.set(side * 0.175, 0.55, 0.01);
      ear.rotation.z = side * -1.15;
      group.add(ear);

      const eyeWhite = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 6), whiteMat);
      eyeWhite.position.set(side * 0.052, 0.565, 0.13);
      group.add(eyeWhite);
      const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.015, 6, 6), eyeBlackMat);
      pupil.position.set(side * 0.055, 0.565, 0.155);
      group.add(pupil);
    }

    // Wide pink lips
    const lips = new THREE.Mesh(new THREE.TorusGeometry(0.044, 0.016, 6, 12), lipMat);
    lips.scale.set(1.35, 0.65, 0.7);
    lips.position.set(0, 0.485, 0.135);
    group.add(lips);

    // Forehead spiral horn
    const horn = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.16, 8), hornMat);
    horn.position.set(0, 0.66, 0.115);
    horn.rotation.x = 0.55;
    group.add(horn);
    const hornRing = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.007, 5, 10), loinMat);
    hornRing.position.set(0, 0.65, 0.11);
    hornRing.rotation.x = Math.PI / 2 + 0.55;
    group.add(hornRing);

    // Spiky blonde hair crown
    const spikes: Array<[number, number, number, number, number]> = [
      [0, 0.71, 0.0, 0, 0],
      [-0.085, 0.68, 0.02, 0.45, 0.1],
      [0.085, 0.68, 0.02, -0.45, 0.1],
      [-0.06, 0.68, -0.075, 0.35, -0.45],
      [0.06, 0.68, -0.075, -0.35, -0.45],
      [0, 0.67, -0.105, 0, -0.7],
    ];
    for (const [sx, sy, sz, rz, rx] of spikes) {
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.15, 6), hairMat);
      spike.position.set(sx, sy, sz);
      spike.rotation.set(rx, 0, rz);
      group.add(spike);
    }

    // Spiky pink club strapped diagonally across its back
    const clubGroup = new THREE.Group();
    const clubShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.024, 0.54, 10), clubPinkMat);
    clubGroup.add(clubShaft);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const stud = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.05, 5), hornMat);
      const yOff = 0.08 + (i % 2) * 0.11;
      stud.position.set(Math.cos(a) * 0.058, yOff, Math.sin(a) * 0.058);
      stud.rotation.z = -Math.cos(a) * 1.3;
      stud.rotation.x = Math.sin(a) * 1.3;
      clubGroup.add(stud);
    }
    clubGroup.position.set(0.02, 0.42, -0.155);
    clubGroup.rotation.z = -0.52;
    group.add(clubGroup);

    addShadowMesh(group);
    return true;
  }

  if (monsterSubclass === 'encouracado') {
    const group = new THREE.Group();
    const carapaceMat = new THREE.MeshStandardMaterial({
      color: 0x3b241d,
      roughness: 0.28,
      metalness: 0.24,
    });
    const ridgeMat = new THREE.MeshStandardMaterial({
      color: 0x5c3a2e,
      roughness: 0.42,
      metalness: 0.15,
    });
    const underbellyMat = new THREE.MeshStandardMaterial({
      color: 0x6b4b3e,
      roughness: 0.86,
      metalness: 0.04,
    });
    const pincerMat = new THREE.MeshStandardMaterial({
      color: 0x1c120f,
      roughness: 0.24,
      metalness: 0.32,
    });
    const eyeMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xb45309,
      emissiveIntensity: 0.6,
      roughness: 0.2,
    });

    // 6 jointed armored beetle legs grounded at y = 0
    for (const side of [-1, 1]) {
      for (const zOff of [-0.14, 0.0, 0.14]) {
        const legUpper = new THREE.Mesh(
          new THREE.CylinderGeometry(0.024, 0.02, 0.17, 6),
          pincerMat,
        );
        legUpper.position.set(side * 0.21, 0.14, zOff);
        legUpper.rotation.z = side * -0.9;
        group.add(legUpper);

        const legLower = new THREE.Mesh(
          new THREE.CylinderGeometry(0.02, 0.014, 0.16, 6),
          pincerMat,
        );
        legLower.position.set(side * 0.29, 0.075, zOff);
        legLower.rotation.z = side * 0.22;
        group.add(legLower);
      }
    }

    // Matte underbelly & heavy furrowed domed carapace
    const belly = new THREE.Mesh(new THREE.SphereGeometry(0.19, 10, 8), underbellyMat);
    belly.scale.set(1.05, 0.55, 1.38);
    belly.position.set(0, 0.17, -0.02);
    group.add(belly);

    const carapace = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 10), carapaceMat);
    carapace.scale.set(1.08, 0.78, 1.38);
    carapace.position.set(0, 0.25, -0.04);
    group.add(carapace);

    // Dorsal furrow & raised armored ribs across carapace
    const dorsalSeam = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.04, 0.44), pincerMat);
    dorsalSeam.position.set(0, 0.4, -0.05);
    group.add(dorsalSeam);

    for (const rz of [-0.17, -0.04, 0.09]) {
      const rib = new THREE.Mesh(new THREE.TorusGeometry(0.205, 0.018, 6, 14, Math.PI), ridgeMat);
      rib.position.set(0, 0.23, rz);
      group.add(rib);
    }

    // Armored head shield & amber eyes
    const headShield = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.12, 0.16), carapaceMat);
    headShield.position.set(0, 0.21, 0.24);
    group.add(headShield);

    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.028, 7, 7), eyeMat);
      eye.position.set(side * 0.095, 0.23, 0.29);
      group.add(eye);

      // Large curved frontal mandibles / pincers
      const pincerBase = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.22, 7), pincerMat);
      pincerBase.rotation.x = Math.PI / 2;
      pincerBase.rotation.z = side * 0.35;
      pincerBase.position.set(side * 0.088, 0.18, 0.39);
      group.add(pincerBase);

      const pincerTip = new THREE.Mesh(new THREE.ConeGeometry(0.024, 0.13, 6), pincerMat);
      pincerTip.rotation.x = Math.PI / 2;
      pincerTip.rotation.z = side * -0.58;
      pincerTip.position.set(side * 0.068, 0.18, 0.49);
      group.add(pincerTip);
    }

    addShadowMesh(group);
    return true;
  }

  if (monsterSubclass === 'esqueleto_arqueiro') {
    const group = new THREE.Group();
    const boneMat = new THREE.MeshStandardMaterial({
      color: 0xe8e2d5,
      roughness: 0.62,
      metalness: 0.06,
    });
    const leatherMat = new THREE.MeshStandardMaterial({
      color: 0x6b4226,
      roughness: 0.86,
      metalness: 0.04,
    });
    const headbandMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 0.78,
      metalness: 0.02,
    });
    const woodMat = new THREE.MeshStandardMaterial({
      color: 0x7c4a21,
      roughness: 0.72,
      metalness: 0.06,
    });
    const eyeEmberMat = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xdc2626,
      emissiveIntensity: 1.0,
      roughness: 0.2,
    });

    // Brown boots grounded at y = 0 & skeletal leg bones
    for (const side of [-1, 1]) {
      const boot = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.11, 0.12), leatherMat);
      boot.position.set(side * 0.075, 0.055, 0.015);
      group.add(boot);
      const femur = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.02, 0.22, 6), boneMat);
      femur.position.set(side * 0.072, 0.21, 0);
      group.add(femur);
    }

    // Brown loincloth & spine/ribcage
    const loin = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.115, 0.12, 8), leatherMat);
    loin.position.y = 0.34;
    group.add(loin);

    const spine = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.28, 6), boneMat);
    spine.position.y = 0.49;
    group.add(spine);

    for (let r = 0; r < 3; r++) {
      const rib = new THREE.Mesh(new THREE.TorusGeometry(0.095 - r * 0.01, 0.014, 6, 12), boneMat);
      rib.rotation.x = Math.PI / 2;
      rib.position.y = 0.44 + r * 0.055;
      group.add(rib);
    }

    // Skull with white headband & trailing cloth tails
    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.112, 10, 10), boneMat);
    skull.position.set(0, 0.69, 0.01);
    group.add(skull);
    const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.05, 0.09), boneMat);
    jaw.position.set(0, 0.61, 0.045);
    group.add(jaw);

    for (const side of [-1, 1]) {
      const socket = new THREE.Mesh(new THREE.SphereGeometry(0.026, 7, 7), eyeBlackMat);
      socket.position.set(side * 0.042, 0.695, 0.098);
      group.add(socket);
      const ember = new THREE.Mesh(new THREE.SphereGeometry(0.012, 6, 6), eyeEmberMat);
      ember.position.set(side * 0.042, 0.695, 0.115);
      group.add(ember);
    }

    const headband = new THREE.Mesh(new THREE.TorusGeometry(0.112, 0.018, 6, 14), headbandMat);
    headband.rotation.x = Math.PI / 2;
    headband.position.set(0, 0.74, 0.01);
    group.add(headband);
    for (const side of [-1, 1]) {
      const tail = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.17, 0.01), headbandMat);
      tail.position.set(side * 0.035, 0.66, -0.115);
      tail.rotation.z = side * 0.25;
      tail.rotation.x = 0.22;
      group.add(tail);
    }

    // Quiver packed with arrows strapped on back
    const quiver = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.034, 0.28, 8), leatherMat);
    quiver.position.set(-0.04, 0.51, -0.12);
    quiver.rotation.z = -0.35;
    group.add(quiver);
    for (let i = 0; i < 3; i++) {
      const fletch = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.06, 4), headbandMat);
      fletch.position.set(-0.1 + i * 0.025, 0.66 + i * 0.01, -0.12);
      fletch.rotation.z = -0.35;
      group.add(fletch);
    }

    // Bony arms drawing a wooden bow with nocked arrow
    const leftArm = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.016, 0.26, 6), boneMat);
    leftArm.rotation.x = Math.PI / 2;
    leftArm.position.set(0.12, 0.53, 0.14);
    group.add(leftArm);

    const rightArm = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.016, 0.2, 6), boneMat);
    rightArm.rotation.x = Math.PI / 2 - 0.35;
    rightArm.position.set(-0.11, 0.53, 0.08);
    group.add(rightArm);

    const bow = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.018, 6, 14, Math.PI), woodMat);
    bow.rotation.y = Math.PI / 2;
    bow.rotation.z = -Math.PI / 2;
    bow.position.set(0.12, 0.53, 0.25);
    group.add(bow);

    const arrowShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.38, 6), woodMat);
    arrowShaft.rotation.x = Math.PI / 2;
    arrowShaft.position.set(0.1, 0.53, 0.32);
    group.add(arrowShaft);
    const arrowTip = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.055, 4), steelMat);
    arrowTip.rotation.x = Math.PI / 2;
    arrowTip.position.set(0.1, 0.53, 0.52);
    group.add(arrowTip);

    addShadowMesh(group);
    return true;
  }

  if (monsterSubclass === 'goblin_vapor') {
    const group = new THREE.Group();
    const goblinSkinMat = new THREE.MeshStandardMaterial({
      color: 0x5c8c42,
      roughness: 0.78,
      metalness: 0.04,
    });
    const tunicMat = new THREE.MeshStandardMaterial({
      color: 0x4b3621,
      roughness: 0.86,
      metalness: 0.05,
    });
    const maskMat = new THREE.MeshStandardMaterial({
      color: 0xf1e5cc,
      roughness: 0.55,
      metalness: 0.06,
    });
    const brassMat = new THREE.MeshStandardMaterial({
      color: 0xb47b38,
      roughness: 0.28,
      metalness: 0.75,
    });
    const jetIronMat = new THREE.MeshStandardMaterial({
      color: 0x334155,
      roughness: 0.34,
      metalness: 0.72,
    });
    const flameMat = new THREE.MeshStandardMaterial({
      color: 0xf97316,
      emissive: 0xea580c,
      emissiveIntensity: 1.25,
      roughness: 0.2,
    });
    const skullMarkMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45 });

    // Grounded boots & compact goblin legs (y = 0)
    for (const side of [-1, 1]) {
      const boot = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.065, 0.11), tunicMat);
      boot.position.set(side * 0.075, 0.032, 0.02);
      group.add(boot);
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.032, 0.13, 7), goblinSkinMat);
      leg.position.set(side * 0.075, 0.12, 0);
      group.add(leg);
    }

    // Goblin torso & strapped leather harness
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.125, 0.24, 10), tunicMat);
    torso.position.y = 0.29;
    group.add(torso);
    const belt = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.016, 6, 12), brassMat);
    belt.rotation.x = Math.PI / 2;
    belt.position.y = 0.23;
    group.add(belt);

    // Arms & green fists
    for (const side of [-1, 1]) {
      const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.032, 0.14, 5, 8), goblinSkinMat);
      arm.position.set(side * 0.15, 0.31, 0.05);
      arm.rotation.z = side * 0.32;
      arm.rotation.x = 0.35;
      group.add(arm);
    }

    // Goblin head with pointed ears & smiling mask with squinted >< eyes
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 10), goblinSkinMat);
    head.position.set(0, 0.49, 0.01);
    group.add(head);
    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.12, 5), goblinSkinMat);
      ear.position.set(side * 0.155, 0.5, -0.01);
      ear.rotation.z = side * -1.2;
      group.add(ear);
    }

    const mask = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.105, 0.17, 10), maskMat);
    mask.scale.set(1.0, 1.0, 0.45);
    mask.position.set(0, 0.49, 0.095);
    group.add(mask);

    // Squinted "> <" eye marks on mask
    for (const side of [-1, 1]) {
      const upperBar = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.012, 0.014), eyeBlackMat);
      upperBar.position.set(side * 0.042, 0.525, 0.145);
      upperBar.rotation.z = side * 0.42;
      group.add(upperBar);
      const lowerBar = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.012, 0.014), eyeBlackMat);
      lowerBar.position.set(side * 0.042, 0.502, 0.145);
      lowerBar.rotation.z = side * -0.42;
      group.add(lowerBar);
    }
    const grin = new THREE.Mesh(new THREE.TorusGeometry(0.044, 0.01, 5, 10, Math.PI), eyeBlackMat);
    grin.rotation.z = Math.PI;
    grin.position.set(0, 0.468, 0.145);
    group.add(grin);

    // Mechanical jetpack with twin exhaust pipes & skull-marked shoulder cylinders
    const packCore = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.26, 0.14), jetIronMat);
    packCore.position.set(0, 0.36, -0.15);
    group.add(packCore);

    for (const side of [-1, 1]) {
      // Shoulder cylinder
      const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.056, 0.28, 10), brassMat);
      tank.position.set(side * 0.135, 0.44, -0.13);
      group.add(tank);
      const tankCap = new THREE.Mesh(new THREE.SphereGeometry(0.056, 8, 6), jetIronMat);
      tankCap.position.set(side * 0.135, 0.58, -0.13);
      group.add(tankCap);
      // Skull emblem on front/outer face of cylinder
      const skullDot = new THREE.Mesh(new THREE.SphereGeometry(0.028, 7, 7), skullMarkMat);
      skullDot.scale.set(1, 1.15, 0.5);
      skullDot.position.set(side * 0.165, 0.47, -0.085);
      group.add(skullDot);

      // Exhaust pipe & glowing jet flame nozzle
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.036, 0.22, 8), jetIronMat);
      pipe.position.set(side * 0.085, 0.22, -0.22);
      pipe.rotation.x = 0.35;
      group.add(pipe);
      const jetFlame = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.12, 7), flameMat);
      jetFlame.rotation.x = Math.PI + 0.35;
      jetFlame.position.set(side * 0.085, 0.09, -0.26);
      group.add(jetFlame);
    }

    addShadowMesh(group);
    return true;
  }

  if (monsterSubclass === 'horong') {
    const group = new THREE.Group();
    const coreMat = new THREE.MeshStandardMaterial({
      color: 0xffe4ff,
      emissive: 0xf472b6,
      emissiveIntensity: 1.5,
      roughness: 0.12,
      metalness: 0.05,
    });
    const pinkFlameMat = new THREE.MeshStandardMaterial({
      color: 0xec4899,
      emissive: 0xdb2777,
      emissiveIntensity: 0.95,
      transparent: true,
      opacity: 0.85,
      roughness: 0.2,
    });
    const purpleFlameMat = new THREE.MeshStandardMaterial({
      color: 0x7e22ce,
      emissive: 0x6b21a8,
      emissiveIntensity: 0.8,
      transparent: true,
      opacity: 0.78,
      roughness: 0.25,
    });
    const auraRingMat = new THREE.MeshStandardMaterial({
      color: 0xc026d3,
      emissive: 0xa21caf,
      emissiveIntensity: 0.85,
      transparent: true,
      opacity: 0.5,
      roughness: 0.2,
    });

    // Subtle spectral ring hovering just above ground
    const groundAura = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.015, 6, 16), auraRingMat);
    groundAura.rotation.x = Math.PI / 2;
    groundAura.position.y = 0.05;
    group.add(groundAura);

    // Floating bright luminous core
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.135, 12, 12), coreMat);
    core.position.y = 0.42;
    group.add(core);

    // Layered purple & pink flame body and upward licking flame tongues
    const innerShell = new THREE.Mesh(new THREE.SphereGeometry(0.19, 12, 10), pinkFlameMat);
    innerShell.scale.set(1.0, 1.25, 1.0);
    innerShell.position.y = 0.46;
    group.add(innerShell);

    const centralTongue = new THREE.Mesh(new THREE.ConeGeometry(0.175, 0.42, 10), purpleFlameMat);
    centralTongue.position.y = 0.72;
    group.add(centralTongue);

    const sideTongues: Array<[number, number, number, number, number, boolean]> = [
      [-0.12, 0.62, 0.04, 0.28, 0.12, true],
      [0.12, 0.64, -0.02, -0.26, -0.1, false],
      [0.02, 0.66, -0.11, 0.08, -0.3, true],
      [-0.04, 0.6, 0.11, -0.1, 0.25, false],
    ];
    for (const [tx, ty, tz, rz, rx, usePink] of sideTongues) {
      const tongue = new THREE.Mesh(
        new THREE.ConeGeometry(0.085, 0.28, 7),
        usePink ? pinkFlameMat : purpleFlameMat,
      );
      tongue.position.set(tx, ty, tz);
      tongue.rotation.set(rx, 0, rz);
      group.add(tongue);
    }

    // Mischievous spectral eyes & orbiting ember motes
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.026, 7, 7), eyeBlackMat);
      eye.scale.set(0.8, 1.35, 0.6);
      eye.position.set(side * 0.056, 0.44, 0.175);
      group.add(eye);
    }

    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + 0.5;
      const mote = new THREE.Mesh(new THREE.SphereGeometry(0.026, 6, 6), coreMat);
      mote.position.set(Math.cos(a) * 0.24, 0.34 + (i % 2) * 0.2, Math.sin(a) * 0.24);
      group.add(mote);
    }

    addShadowMesh(group);
    return true;
  }

  if (monsterSubclass === 'marduk') {
    const group = new THREE.Group();
    const robeMat = new THREE.MeshStandardMaterial({
      color: 0x1e1b2e,
      roughness: 0.86,
      metalness: 0.06,
    });
    const innerRobeMat = new THREE.MeshStandardMaterial({
      color: 0x3b1d45,
      roughness: 0.78,
      metalness: 0.08,
    });
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xeab308,
      roughness: 0.24,
      metalness: 0.8,
    });
    const obsidianMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.3,
      metalness: 0.45,
    });
    const orbGlowMat = new THREE.MeshStandardMaterial({
      color: 0xfb923c,
      emissive: 0xea580c,
      emissiveIntensity: 1.4,
      roughness: 0.15,
    });
    const eyeRuneMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.3,
      roughness: 0.18,
    });

    // Tall sweeping Egyptian dark robes grounded at y = 0
    const robeBase = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.23, 0.68, 12), robeMat);
    robeBase.position.y = 0.34;
    group.add(robeBase);

    const frontPanel = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.62, 0.05), innerRobeMat);
    frontPanel.position.set(0, 0.33, 0.165);
    group.add(frontPanel);

    const hemGold = new THREE.Mesh(new THREE.TorusGeometry(0.228, 0.018, 6, 14), goldMat);
    hemGold.rotation.x = Math.PI / 2;
    hemGold.position.y = 0.03;
    group.add(hemGold);

    // Ornate golden Egyptian collar & broad shoulder mantle
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.22, 0.09, 12), goldMat);
    collar.position.y = 0.66;
    group.add(collar);

    // Ornate horned/winged ceremonial Egyptian mask with glowing forehead eye
    const maskHead = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.092, 0.2, 10), obsidianMat);
    maskHead.position.set(0, 0.8, 0);
    group.add(maskHead);

    const foreheadEye = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 8), eyeRuneMat);
    foreheadEye.scale.set(1.3, 0.85, 0.55);
    foreheadEye.position.set(0, 0.84, 0.1);
    group.add(foreheadEye);

    for (const side of [-1, 1]) {
      // Mask eyes
      const mEye = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.015, 0.016), eyeRuneMat);
      mEye.position.set(side * 0.044, 0.79, 0.1);
      group.add(mEye);

      // Sweeping golden headdress wings / horns
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.24, 6), goldMat);
      horn.position.set(side * 0.145, 0.91, -0.01);
      horn.rotation.z = side * -0.52;
      group.add(horn);

      const cheekWing = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.22, 0.032), goldMat);
      cheekWing.position.set(side * 0.125, 0.77, -0.02);
      cheekWing.rotation.z = side * 0.18;
      group.add(cheekWing);

      // Robed sleeves
      const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.068, 0.26, 8), robeMat);
      sleeve.position.set(side * 0.21, 0.57, 0.1);
      sleeve.rotation.x = 1.05;
      sleeve.rotation.z = side * -0.18;
      group.add(sleeve);
    }

    // Crooked ceremonial staff in right hand
    const staffShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.022, 0.9, 8), obsidianMat);
    staffShaft.position.set(-0.24, 0.45, 0.2);
    group.add(staffShaft);
    const staffCrook = new THREE.Mesh(new THREE.TorusGeometry(0.068, 0.02, 6, 12, Math.PI * 1.3), goldMat);
    staffCrook.position.set(-0.24, 0.94, 0.2);
    staffCrook.rotation.y = Math.PI / 2;
    group.add(staffCrook);

    // Floating glowing fire orb above left hand
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.072, 12, 12), orbGlowMat);
    orb.position.set(0.24, 0.64, 0.25);
    group.add(orb);
    const orbRing = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.01, 6, 14), goldMat);
    orbRing.position.set(0.24, 0.64, 0.25);
    orbRing.rotation.x = 0.85;
    orbRing.rotation.y = 0.4;
    group.add(orbRing);

    addShadowMesh(group);
    return true;
  }

  if (monsterSubclass === 'matyr') {
    const group = new THREE.Group();
    const furDarkMat = new THREE.MeshStandardMaterial({
      color: 0x1c1513,
      roughness: 0.68,
      metalness: 0.08,
    });
    const furMidMat = new THREE.MeshStandardMaterial({
      color: 0x33241f,
      roughness: 0.78,
      metalness: 0.05,
    });
    const eyeRedMat = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xdc2626,
      emissiveIntensity: 1.4,
      roughness: 0.15,
    });
    const fangMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3 });

    // Crouched agile canine legs & paws grounded at y = 0
    for (const side of [-1, 1]) {
      // Forelegs poised low
      const foreLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.024, 0.24, 7), furDarkMat);
      foreLeg.position.set(side * 0.1, 0.12, 0.17);
      foreLeg.rotation.x = 0.22;
      group.add(foreLeg);
      const forePaw = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.028, 0.08), furMidMat);
      forePaw.position.set(side * 0.1, 0.014, 0.21);
      group.add(forePaw);

      // Haunched hind legs
      const thigh = new THREE.Mesh(new THREE.SphereGeometry(0.068, 8, 8), furMidMat);
      thigh.scale.set(0.75, 1.15, 1.15);
      thigh.position.set(side * 0.105, 0.2, -0.15);
      group.add(thigh);
      const hindLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.022, 0.2, 7), furDarkMat);
      hindLeg.position.set(side * 0.105, 0.1, -0.19);
      hindLeg.rotation.x = -0.3;
      group.add(hindLeg);
      const hindPaw = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.028, 0.08), furMidMat);
      hindPaw.position.set(side * 0.105, 0.014, -0.15);
      group.add(hindPaw);
    }

    // Slender crouched hound torso
    const chest = new THREE.Mesh(new THREE.SphereGeometry(0.125, 10, 8), furDarkMat);
    chest.scale.set(0.88, 0.9, 1.25);
    chest.position.set(0, 0.25, 0.08);
    group.add(chest);
    const waist = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.095, 0.24, 8), furMidMat);
    waist.rotation.x = Math.PI / 2 - 0.1;
    waist.position.set(0, 0.23, -0.09);
    group.add(waist);

    // Jackal neck, head, elongated muzzle, fangs, glowing red eyes & tall pointed ears
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 8), furDarkMat);
    head.position.set(0, 0.34, 0.25);
    group.add(head);
    const muzzle = new THREE.Mesh(new THREE.ConeGeometry(0.058, 0.18, 7), furMidMat);
    muzzle.rotation.x = Math.PI / 2 + 0.1;
    muzzle.position.set(0, 0.315, 0.37);
    group.add(muzzle);

    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.034, 0.16, 5), furDarkMat);
      ear.position.set(side * 0.068, 0.45, 0.22);
      ear.rotation.z = side * -0.18;
      ear.rotation.x = -0.1;
      group.add(ear);

      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.02, 7, 7), eyeRedMat);
      eye.position.set(side * 0.048, 0.365, 0.32);
      group.add(eye);

      const fang = new THREE.Mesh(new THREE.ConeGeometry(0.009, 0.032, 4), fangMat);
      fang.rotation.x = Math.PI;
      fang.position.set(side * 0.028, 0.285, 0.41);
      group.add(fang);
    }

    // Arched whip-like tail ending in an arrow-shaped tip
    const tailStem = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.026, 0.34, 7), furDarkMat);
    tailStem.position.set(0, 0.32, -0.32);
    tailStem.rotation.x = -0.95;
    group.add(tailStem);
    const arrowTip = new THREE.Mesh(new THREE.ConeGeometry(0.054, 0.13, 4), furMidMat);
    arrowTip.scale.set(1.0, 1.0, 0.45);
    arrowTip.position.set(0, 0.44, -0.46);
    arrowTip.rotation.x = -0.95;
    group.add(arrowTip);

    addShadowMesh(group);
    return true;
  }

  if (monsterSubclass === 'mumia') {
    const group = new THREE.Group();
    const wrapLightMat = new THREE.MeshStandardMaterial({
      color: 0xd8c8a2,
      roughness: 0.92,
      metalness: 0.02,
    });
    const wrapAgedMat = new THREE.MeshStandardMaterial({
      color: 0xb59f75,
      roughness: 0.95,
      metalness: 0.02,
    });
    const gapDarkMat = new THREE.MeshStandardMaterial({
      color: 0x261d15,
      roughness: 0.9,
      metalness: 0.04,
    });
    const eyeGlowMat = new THREE.MeshStandardMaterial({
      color: 0xd9f99d,
      emissive: 0x84cc16,
      emissiveIntensity: 1.25,
      roughness: 0.18,
    });

    // Wrapped corpse legs & feet grounded at y = 0
    for (const side of [-1, 1]) {
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.048, 0.13), wrapAgedMat);
      foot.position.set(side * 0.08, 0.024, 0.025);
      group.add(foot);
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.048, 0.28, 8), wrapLightMat);
      leg.position.set(side * 0.08, 0.17, 0);
      group.add(leg);
      const legBand = new THREE.Mesh(new THREE.TorusGeometry(0.054, 0.012, 5, 10), wrapAgedMat);
      legBand.rotation.x = Math.PI / 2 + 0.15;
      legBand.position.set(side * 0.08, 0.19, 0);
      group.add(legBand);
    }

    // Hunched bandaged torso with layered linen wrap rings
    const torsoCore = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.115, 0.34, 10), gapDarkMat);
    torsoCore.position.set(0, 0.45, 0.02);
    torsoCore.rotation.x = 0.22;
    group.add(torsoCore);

    for (let i = 0; i < 5; i++) {
      const band = new THREE.Mesh(
        new THREE.TorusGeometry(0.122 + (i % 2) * 0.008, 0.026, 6, 12),
        i % 2 === 0 ? wrapLightMat : wrapAgedMat,
      );
      band.position.set(0, 0.32 + i * 0.068, 0.01 + i * 0.014);
      band.rotation.x = Math.PI / 2 + 0.22 + (i % 2 === 0 ? 0.08 : -0.08);
      group.add(band);
    }

    // Outstretched wrapped arms with dangling loose linen strips
    for (const side of [-1, 1]) {
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.038, 0.32, 8), wrapLightMat);
      arm.rotation.x = Math.PI / 2 + 0.12;
      arm.position.set(side * 0.155, 0.52, 0.18);
      group.add(arm);

      const hangStrip = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.22, 0.01), wrapAgedMat);
      hangStrip.position.set(side * 0.16, 0.39, 0.24);
      hangStrip.rotation.z = side * -0.14;
      group.add(hangStrip);
    }
    const waistStrip = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.24, 0.012), wrapLightMat);
    waistStrip.position.set(-0.04, 0.24, 0.145);
    waistStrip.rotation.z = 0.12;
    group.add(waistStrip);

    // Bandaged head with dark eye gap & glowing yellow-green eyes peering out
    const headBase = new THREE.Mesh(new THREE.SphereGeometry(0.118, 10, 10), gapDarkMat);
    headBase.position.set(0, 0.69, 0.09);
    group.add(headBase);

    const browWrap = new THREE.Mesh(new THREE.TorusGeometry(0.112, 0.028, 6, 12), wrapLightMat);
    browWrap.rotation.x = Math.PI / 2 + 0.1;
    browWrap.position.set(0, 0.745, 0.09);
    group.add(browWrap);
    const chinWrap = new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.028, 6, 12), wrapAgedMat);
    chinWrap.rotation.x = Math.PI / 2 - 0.08;
    chinWrap.position.set(0, 0.635, 0.09);
    group.add(chinWrap);
    const crownCap = new THREE.Mesh(new THREE.SphereGeometry(0.108, 10, 6), wrapLightMat);
    crownCap.scale.set(1, 0.62, 1);
    crownCap.position.set(0, 0.77, 0.085);
    group.add(crownCap);

    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.021, 7, 7), eyeGlowMat);
      eye.position.set(side * 0.042, 0.695, 0.195);
      group.add(eye);
    }

    addShadowMesh(group);
    return true;
  }

  // ==================== LOTE 4 — COMUNS (NV 31–40) + ESPECIAIS / MVPs ADAPTADOS ====================

  if (monsterSubclass === 'requiem') {
    const group = new THREE.Group();
    const skinMat = new THREE.MeshStandardMaterial({
      color: 0x4b5563,
      roughness: 0.82,
      metalness: 0.05,
    });
    const clothMat = new THREE.MeshStandardMaterial({
      color: 0x1f2937,
      roughness: 0.9,
      metalness: 0.04,
    });
    const coffinWoodMat = new THREE.MeshStandardMaterial({
      color: 0x6b2c1a,
      roughness: 0.86,
      metalness: 0.06,
    });
    const coffinTrimMat = new THREE.MeshStandardMaterial({
      color: 0x3b170d,
      roughness: 0.72,
      metalness: 0.25,
    });
    const inscriptionMat = new THREE.MeshStandardMaterial({
      color: 0xe6c794,
      emissive: 0x92400e,
      emissiveIntensity: 0.3,
      roughness: 0.45,
    });
    const eyeGlowMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      emissive: 0x94a3b8,
      emissiveIntensity: 0.9,
      roughness: 0.2,
    });

    // Crouched dark humanoid legs grounded at y = 0
    for (const side of [-1, 1]) {
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.036, 0.12), skinMat);
      foot.position.set(side * 0.095, 0.018, 0.05);
      group.add(foot);
      const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.032, 0.18, 7), skinMat);
      shin.position.set(side * 0.095, 0.11, 0.02);
      shin.rotation.x = -0.35;
      group.add(shin);
    }

    const loin = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.13, 9), clothMat);
    loin.position.set(0, 0.22, -0.02);
    group.add(loin);

    // Hunched torso & arms gripping coffin straps
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.105, 0.18, 6, 10), skinMat);
    torso.position.set(0, 0.36, 0.04);
    torso.rotation.x = 0.65;
    group.add(torso);

    for (const side of [-1, 1]) {
      const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.032, 0.19, 5, 8), skinMat);
      arm.position.set(side * 0.145, 0.38, 0.08);
      arm.rotation.x = -0.35;
      arm.rotation.z = side * 0.22;
      group.add(arm);
    }

    // Grim crouched head with glowing pale eyes
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.105, 10, 8), skinMat);
    head.position.set(0, 0.45, 0.18);
    group.add(head);
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.02, 6, 6), eyeGlowMat);
      eye.position.set(side * 0.04, 0.465, 0.27);
      group.add(eye);
    }

    // Large reddish-brown wooden coffin with engraved inscriptions strapped across back
    const coffinGroup = new THREE.Group();
    const coffinBody = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.62, 0.2), coffinWoodMat);
    coffinGroup.add(coffinBody);
    const lidBorder = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.65, 0.045), coffinTrimMat);
    lidBorder.position.z = -0.09;
    coffinGroup.add(lidBorder);
    // Inscribed vertical & cross rune bars on back of coffin
    const runeV = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.36, 0.02), inscriptionMat);
    runeV.position.set(0, 0.02, -0.115);
    coffinGroup.add(runeV);
    const runeH = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.036, 0.02), inscriptionMat);
    runeH.position.set(0, 0.12, -0.115);
    coffinGroup.add(runeH);
    const runeLow = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.028, 0.02), inscriptionMat);
    runeLow.position.set(0, -0.1, -0.115);
    coffinGroup.add(runeLow);

    coffinGroup.position.set(0, 0.56, -0.06);
    coffinGroup.rotation.x = 0.72;
    group.add(coffinGroup);

    addShadowMesh(group);
    return true;
  }

  if (monsterSubclass === 'senhora_orc') {
    const group = new THREE.Group();
    const orcSkinMat = new THREE.MeshStandardMaterial({
      color: 0x4f7f3e,
      roughness: 0.74,
      metalness: 0.05,
    });
    const apronMat = new THREE.MeshStandardMaterial({
      color: 0x734926,
      roughness: 0.9,
      metalness: 0.03,
    });
    const hairMat = new THREE.MeshStandardMaterial({ color: 0x1e1b18, roughness: 0.85 });
    const tuskMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.35 });
    const cleaverBladeMat = new THREE.MeshStandardMaterial({
      color: 0xd1d5db,
      roughness: 0.24,
      metalness: 0.84,
    });
    const eyeMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xca8a04,
      emissiveIntensity: 0.65,
      roughness: 0.2,
    });

    // Muscular legs & boots grounded at y = 0
    for (const side of [-1, 1]) {
      const boot = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.07, 0.13), apronMat);
      boot.position.set(side * 0.095, 0.035, 0.02);
      group.add(boot);
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.048, 0.22, 8), orcSkinMat);
      leg.position.set(side * 0.095, 0.16, 0);
      group.add(leg);
    }

    // Rustic brown skirt/apron & muscular green torso
    const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.205, 0.26, 10), apronMat);
    skirt.position.y = 0.29;
    group.add(skirt);
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.135, 0.26, 10), orcSkinMat);
    torso.position.y = 0.52;
    group.add(torso);
    const apronBib = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.22, 0.06), apronMat);
    apronBib.position.set(0, 0.49, 0.125);
    group.add(apronBib);

    // Muscular arms
    const leftArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.048, 0.2, 6, 8), orcSkinMat);
    leftArm.position.set(0.21, 0.49, 0.03);
    leftArm.rotation.z = -0.25;
    group.add(leftArm);
    const rightArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.05, 0.22, 6, 8), orcSkinMat);
    rightArm.position.set(-0.22, 0.5, 0.1);
    rightArm.rotation.x = 0.72;
    rightArm.rotation.z = 0.22;
    group.add(rightArm);

    // Large heavy butcher cleaver in right hand
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.18, 7), apronMat);
    handle.position.set(-0.25, 0.47, 0.24);
    handle.rotation.x = 0.35;
    group.add(handle);
    const blade = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.28, 0.17), cleaverBladeMat);
    blade.position.set(-0.25, 0.65, 0.29);
    blade.rotation.x = 0.2;
    group.add(blade);

    // Orc head, tusks, fierce eyes & dark hair bun
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.125, 10, 10), orcSkinMat);
    head.position.set(0, 0.73, 0.02);
    group.add(head);
    const hairBun = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 8), hairMat);
    hairBun.position.set(0, 0.83, -0.05);
    group.add(hairBun);
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 6), eyeMat);
      eye.position.set(side * 0.048, 0.75, 0.125);
      group.add(eye);
      const tusk = new THREE.Mesh(new THREE.ConeGeometry(0.016, 0.055, 5), tuskMat);
      tusk.position.set(side * 0.046, 0.68, 0.135);
      group.add(tusk);
    }

    addShadowMesh(group);
    return true;
  }

  if (monsterSubclass === 'sohee') {
    const group = new THREE.Group();
    const robePinkMat = new THREE.MeshStandardMaterial({
      color: 0xec4899,
      roughness: 0.78,
      metalness: 0.05,
    });
    const robeWineMat = new THREE.MeshStandardMaterial({
      color: 0x831843,
      roughness: 0.82,
      metalness: 0.06,
    });
    const ribbonMat = new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      emissive: 0x991b1b,
      emissiveIntensity: 0.3,
      roughness: 0.55,
    });
    const hairMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.65,
      metalness: 0.12,
    });
    const paleSkinMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.68,
      metalness: 0.04,
    });
    const mistMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.32,
      side: THREE.DoubleSide,
    });

    // Floating spirit mist halo near ground
    const mist = new THREE.Mesh(new THREE.RingGeometry(0.11, 0.24, 18), mistMat);
    mist.rotation.x = -Math.PI / 2;
    mist.position.y = 0.04;
    group.add(mist);

    // Floating traditional pink & burgundy hanbok/robe
    const lowerRobe = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.44, 12), robeWineMat);
    lowerRobe.position.y = 0.36;
    group.add(lowerRobe);
    const upperRobe = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.15, 0.24, 10), robePinkMat);
    upperRobe.position.y = 0.57;
    group.add(upperRobe);

    // Wide drifting sleeves & pale ghostly hands
    for (const side of [-1, 1]) {
      const sleeve = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.24, 8), robePinkMat);
      sleeve.position.set(side * 0.16, 0.54, 0.08);
      sleeve.rotation.z = side * 0.65;
      sleeve.rotation.x = 0.55;
      group.add(sleeve);
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.032, 7, 7), paleSkinMat);
      hand.position.set(side * 0.2, 0.47, 0.18);
      group.add(hand);

      // Floating crimson-red ribbons streaming out
      const ribbon = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.34, 0.012), ribbonMat);
      ribbon.position.set(side * 0.22, 0.45, -0.06);
      ribbon.rotation.z = side * -0.45;
      ribbon.rotation.x = -0.25;
      group.add(ribbon);
    }

    // Head with long flowing black hair shrouding the face and trailing down back
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.105, 10, 10), paleSkinMat);
    head.position.set(0, 0.74, 0);
    group.add(head);

    const hairCrown = new THREE.Mesh(new THREE.SphereGeometry(0.118, 10, 10), hairMat);
    hairCrown.position.set(0, 0.76, -0.01);
    group.add(hairCrown);
    const hairBack = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.54, 10), hairMat);
    hairBack.rotation.x = 0.14;
    hairBack.position.set(0, 0.5, -0.09);
    group.add(hairBack);
    // Hair curtains veiling the face
    for (const hx of [-0.048, 0, 0.048]) {
      const strand = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.24, 0.02), hairMat);
      strand.position.set(hx, 0.67, 0.105);
      group.add(strand);
    }

    addShadowMesh(group);
    return true;
  }

  if (monsterSubclass === 'talo_de_verme') {
    const group = new THREE.Group();
    const bulbMat = new THREE.MeshStandardMaterial({
      color: 0xc4bca8,
      roughness: 0.86,
      metalness: 0.04,
    });
    const darkBeigeMat = new THREE.MeshStandardMaterial({
      color: 0x8e8674,
      roughness: 0.9,
      metalness: 0.04,
    });
    const stalkMat = new THREE.MeshStandardMaterial({
      color: 0xa8a08e,
      roughness: 0.78,
      metalness: 0.05,
    });
    const tipMat = new THREE.MeshStandardMaterial({
      color: 0xe5dec9,
      roughness: 0.62,
      metalness: 0.06,
    });

    // Four short plant legs grounded at y = 0
    for (const side of [-1, 1]) {
      for (const zOff of [-0.11, 0.1]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.028, 0.13, 7), darkBeigeMat);
        leg.position.set(side * 0.13, 0.065, zOff);
        group.add(leg);
      }
    }

    // Bulbous beige-grey body
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.185, 12, 10), bulbMat);
    body.scale.set(1.02, 0.88, 1.18);
    body.position.set(0, 0.22, -0.01);
    group.add(body);

    // Small head & dark eyes at front
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 8), darkBeigeMat);
    head.position.set(0, 0.23, 0.21);
    group.add(head);
    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.02, 6, 6), eyeBlackMat);
      eye.position.set(side * 0.045, 0.255, 0.285);
      group.add(eye);
    }

    // Long slender vertical stalk rising straight up with curled tip
    const stalkBase = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.048, 0.38, 8), stalkMat);
    stalkBase.position.set(0, 0.46, -0.05);
    group.add(stalkBase);
    const stalkTop = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.026, 0.34, 8), stalkMat);
    stalkTop.position.set(0, 0.78, -0.03);
    stalkTop.rotation.x = 0.18;
    group.add(stalkTop);
    const bud = new THREE.Mesh(new THREE.SphereGeometry(0.046, 8, 8), tipMat);
    bud.scale.set(0.85, 1.35, 0.85);
    bud.position.set(0, 0.96, 0.01);
    group.add(bud);

    addShadowMesh(group);
    return true;
  }

  if (monsterSubclass === 'verit') {
    const group = new THREE.Group();
    const purpleSkinMat = new THREE.MeshStandardMaterial({
      color: 0x6b4c7d,
      roughness: 0.78,
      metalness: 0.05,
    });
    const darkPurpleMat = new THREE.MeshStandardMaterial({
      color: 0x472f56,
      roughness: 0.84,
      metalness: 0.04,
    });
    const bandageMat = new THREE.MeshStandardMaterial({
      color: 0xd6c7a1,
      roughness: 0.94,
      metalness: 0.02,
    });
    const tongueMat = new THREE.MeshStandardMaterial({
      color: 0xf472b6,
      roughness: 0.38,
      metalness: 0.05,
    });
    const fangMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.32 });
    const eyeMat = new THREE.MeshStandardMaterial({
      color: 0xfde047,
      emissive: 0xca8a04,
      emissiveIntensity: 0.95,
      roughness: 0.2,
    });

    // Sturdy undead hound legs grounded at y = 0
    for (const side of [-1, 1]) {
      for (const zOff of [-0.14, 0.13]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.038, 0.18, 8), darkPurpleMat);
        leg.position.set(side * 0.135, 0.09, zOff);
        group.add(leg);
      }
    }

    // Plump rotund torso partially wrapped in aged bandages
    const belly = new THREE.Mesh(new THREE.SphereGeometry(0.21, 12, 10), purpleSkinMat);
    belly.scale.set(1.05, 0.92, 1.28);
    belly.position.set(0, 0.27, -0.02);
    group.add(belly);

    for (const bz of [-0.08, 0.02, 0.1]) {
      const wrap = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.024, 6, 14), bandageMat);
      wrap.position.set(0, 0.27, bz);
      wrap.rotation.y = bz * 0.6;
      group.add(wrap);
    }

    // Canine head, tall ears, glowing eyes, large fangs & lolling pink tongue
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.135, 10, 10), purpleSkinMat);
    head.position.set(0, 0.39, 0.21);
    group.add(head);
    const snout = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.09, 0.14), darkPurpleMat);
    snout.position.set(0, 0.36, 0.33);
    group.add(snout);

    const tongue = new THREE.Mesh(new THREE.CapsuleGeometry(0.024, 0.08, 4, 6), tongueMat);
    tongue.position.set(0.015, 0.29, 0.39);
    tongue.rotation.x = 0.45;
    group.add(tongue);

    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.14, 5), darkPurpleMat);
      ear.position.set(side * 0.09, 0.52, 0.18);
      ear.rotation.z = side * -0.25;
      group.add(ear);

      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.024, 7, 7), eyeMat);
      eye.position.set(side * 0.056, 0.42, 0.31);
      group.add(eye);

      const fang = new THREE.Mesh(new THREE.ConeGeometry(0.016, 0.055, 5), fangMat);
      fang.rotation.x = Math.PI;
      fang.position.set(side * 0.04, 0.315, 0.38);
      group.add(fang);
    }

    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.16, 6), darkPurpleMat);
    tail.position.set(0, 0.29, -0.31);
    tail.rotation.x = -0.9;
    group.add(tail);

    addShadowMesh(group);
    return true;
  }

  if (monsterSubclass === 'zenorc') {
    const group = new THREE.Group();
    const skinMat = new THREE.MeshStandardMaterial({
      color: 0x4b4059,
      roughness: 0.76,
      metalness: 0.06,
    });
    const ragMat = new THREE.MeshStandardMaterial({
      color: 0x272030,
      roughness: 0.92,
      metalness: 0.04,
    });
    const clawMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.3,
      metalness: 0.32,
    });
    const eyeMat = new THREE.MeshStandardMaterial({
      color: 0xa3e635,
      emissive: 0x65a30d,
      emissiveIntensity: 1.0,
      roughness: 0.2,
    });

    // Lean crouched legs grounded at y = 0
    for (const side of [-1, 1]) {
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.054, 0.03, 0.115), skinMat);
      foot.position.set(side * 0.08, 0.015, 0.03);
      group.add(foot);
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.026, 0.24, 7), skinMat);
      leg.position.set(side * 0.08, 0.14, -0.01);
      leg.rotation.x = 0.18;
      group.add(leg);
    }

    const loin = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.105, 0.11, 8), ragMat);
    loin.position.set(0, 0.27, -0.02);
    group.add(loin);

    // Thin hunched torso
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.088, 0.22, 6, 8), skinMat);
    torso.position.set(0, 0.44, 0.03);
    torso.rotation.x = 0.48;
    group.add(torso);

    // Long gaunt arms with razor-sharp extended claws
    for (const side of [-1, 1]) {
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.022, 0.32, 7), skinMat);
      arm.position.set(side * 0.135, 0.41, 0.14);
      arm.rotation.x = 1.05;
      arm.rotation.z = side * -0.15;
      group.add(arm);
      for (const cOff of [-0.018, 0, 0.018]) {
        const claw = new THREE.Mesh(new THREE.ConeGeometry(0.01, 0.11, 4), clawMat);
        claw.rotation.x = Math.PI / 2 + 0.3;
        claw.position.set(side * 0.145 + cOff, 0.32, 0.32);
        group.add(claw);
      }
    }

    // Gaunt head, large pointed ears & piercing eyes
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.105, 10, 8), skinMat);
    head.position.set(0, 0.58, 0.14);
    group.add(head);
    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.034, 0.18, 5), skinMat);
      ear.position.set(side * 0.155, 0.61, 0.12);
      ear.rotation.z = side * -1.1;
      group.add(ear);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.021, 6, 6), eyeMat);
      eye.position.set(side * 0.042, 0.595, 0.23);
      group.add(eye);
    }

    addShadowMesh(group);
    return true;
  }

  if (monsterSubclass === 'nove_caldas') {
    const group = new THREE.Group();
    const furGoldMat = new THREE.MeshStandardMaterial({
      color: 0xea7a1f,
      roughness: 0.66,
      metalness: 0.06,
    });
    const furLightMat = new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xb45309,
      emissiveIntensity: 0.25,
      roughness: 0.58,
    });
    const creamTipMat = new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      emissive: 0xfde68a,
      emissiveIntensity: 0.35,
      roughness: 0.45,
    });
    const eyeMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.2,
      roughness: 0.18,
    });

    // Dynamic leaping fox legs (rear grounded at y = 0, front raised)
    for (const side of [-1, 1]) {
      const hindLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.024, 0.26, 7), furGoldMat);
      hindLeg.position.set(side * 0.09, 0.13, -0.14);
      hindLeg.rotation.x = -0.28;
      group.add(hindLeg);
      const foreLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.022, 0.24, 7), furGoldMat);
      foreLeg.position.set(side * 0.09, 0.25, 0.2);
      foreLeg.rotation.x = 0.85;
      group.add(foreLeg);
    }

    // Sleek poised fox body & cream chest ruff
    const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.095, 0.26, 6, 10), furGoldMat);
    torso.rotation.x = Math.PI / 2 - 0.35;
    torso.position.set(0, 0.3, 0.02);
    group.add(torso);
    const ruff = new THREE.Mesh(new THREE.SphereGeometry(0.115, 10, 8), creamTipMat);
    ruff.position.set(0, 0.37, 0.16);
    group.add(ruff);

    // Fox head, pointed snout & tall ears
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.092, 10, 8), furLightMat);
    head.position.set(0, 0.44, 0.24);
    group.add(head);
    const snout = new THREE.Mesh(new THREE.ConeGeometry(0.046, 0.15, 7), creamTipMat);
    snout.rotation.x = Math.PI / 2;
    snout.position.set(0, 0.42, 0.35);
    group.add(snout);
    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.034, 0.14, 5), furGoldMat);
      ear.position.set(side * 0.068, 0.55, 0.21);
      ear.rotation.z = side * -0.22;
      group.add(ear);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.019, 6, 6), eyeMat);
      eye.position.set(side * 0.044, 0.46, 0.315);
      group.add(eye);
    }

    // Dramatic upright fan of 7 voluminous golden tails with glowing cream tips
    const tailAngles = [-0.85, -0.56, -0.28, 0, 0.28, 0.56, 0.85];
    for (let i = 0; i < tailAngles.length; i++) {
      const ang = tailAngles[i];
      const tailGroup = new THREE.Group();
      const plume = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.046, 0.34, 5, 8),
        i % 2 === 0 ? furGoldMat : furLightMat,
      );
      plume.position.y = 0.22;
      tailGroup.add(plume);
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.14, 7), creamTipMat);
      tip.position.y = 0.45;
      tailGroup.add(tip);
      tailGroup.position.set(Math.sin(ang) * 0.08, 0.27, -0.17);
      tailGroup.rotation.z = -ang * 0.72;
      tailGroup.rotation.x = -0.35 - Math.abs(ang) * 0.15;
      group.add(tailGroup);
    }

    addShadowMesh(group);
    return true;
  }

  if (monsterSubclass === 'gato_nove_caudas') {
    const group = new THREE.Group();
    const silverCoatMat = new THREE.MeshStandardMaterial({
      color: 0x94a3b8,
      roughness: 0.68,
      metalness: 0.14,
    });
    const slateClothMat = new THREE.MeshStandardMaterial({
      color: 0x475569,
      roughness: 0.82,
      metalness: 0.08,
    });
    const paleSkinMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.6 });
    const pawFurMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.72 });
    const bellPurpleMat = new THREE.MeshStandardMaterial({
      color: 0xa855f7,
      emissive: 0x7e22ce,
      emissiveIntensity: 0.45,
      roughness: 0.22,
      metalness: 0.76,
    });
    const redEyeMat = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xdc2626,
      emissiveIntensity: 1.35,
      roughness: 0.15,
    });

    // Furry paw-boots grounded at y = 0 & slender legs
    for (const side of [-1, 1]) {
      const pawBoot = new THREE.Mesh(new THREE.SphereGeometry(0.068, 8, 8), pawFurMat);
      pawBoot.scale.set(0.9, 0.75, 1.35);
      pawBoot.position.set(side * 0.082, 0.05, 0.02);
      group.add(pawBoot);
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.036, 0.2, 8), slateClothMat);
      leg.position.set(side * 0.082, 0.17, 0);
      group.add(leg);
    }

    // Silver-blue tunic & silver fox tail
    const tunic = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.175, 0.34, 10), silverCoatMat);
    tunic.position.y = 0.4;
    group.add(tunic);
    const tail = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.3, 5, 8), pawFurMat);
    tail.position.set(0, 0.3, -0.22);
    tail.rotation.x = -0.85;
    group.add(tail);

    // Arms with fluffy paw-gloves
    for (const side of [-1, 1]) {
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.2, 7), slateClothMat);
      arm.position.set(side * 0.155, 0.47, 0.05);
      arm.rotation.z = side * 0.35;
      arm.rotation.x = 0.45;
      group.add(arm);
      const pawGlove = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), pawFurMat);
      pawGlove.position.set(side * 0.19, 0.42, 0.14);
      group.add(pawGlove);
    }

    // Feline humanoid head, glowing red eyes & fox-ear hood
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.112, 10, 10), paleSkinMat);
    head.position.set(0, 0.67, 0.01);
    group.add(head);
    const hood = new THREE.Mesh(new THREE.SphereGeometry(0.126, 10, 8), slateClothMat);
    hood.scale.set(1.04, 0.92, 1.02);
    hood.position.set(0, 0.7, -0.02);
    group.add(hood);
    for (const side of [-1, 1]) {
      const foxEar = new THREE.Mesh(new THREE.ConeGeometry(0.044, 0.16, 6), silverCoatMat);
      foxEar.position.set(side * 0.095, 0.84, -0.01);
      foxEar.rotation.z = side * -0.25;
      group.add(foxEar);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.022, 7, 7), redEyeMat);
      eye.position.set(side * 0.044, 0.675, 0.115);
      group.add(eye);
    }

    // Ceremonial staff topped with purple/silver bell
    const staff = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.9, 8), steelMat);
    staff.position.set(-0.23, 0.45, 0.16);
    group.add(staff);
    const bell = new THREE.Mesh(new THREE.SphereGeometry(0.088, 12, 10), bellPurpleMat);
    bell.position.set(-0.23, 0.92, 0.16);
    group.add(bell);
    const bellBand = new THREE.Mesh(new THREE.TorusGeometry(0.088, 0.014, 6, 14), steelMat);
    bellBand.rotation.x = Math.PI / 2;
    bellBand.position.set(-0.23, 0.92, 0.16);
    group.add(bellBand);

    addShadowMesh(group);
    return true;
  }

  if (monsterSubclass === 'flor_do_luar') {
    const group = new THREE.Group();
    const hoodBeigeMat = new THREE.MeshStandardMaterial({
      color: 0xe2954b,
      roughness: 0.72,
      metalness: 0.05,
    });
    const creamDressMat = new THREE.MeshStandardMaterial({
      color: 0xfef7e6,
      roughness: 0.8,
      metalness: 0.04,
    });
    const crimsonTrimMat = new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      roughness: 0.58,
      metalness: 0.1,
    });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xfde2cc, roughness: 0.64 });
    const goldBellMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xca8a04,
      emissiveIntensity: 0.4,
      roughness: 0.18,
      metalness: 0.86,
    });
    const eyeGoldMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xd97706,
      emissiveIntensity: 0.9,
      roughness: 0.18,
    });

    // Fluffy beige-orange paw-boots grounded at y = 0
    for (const side of [-1, 1]) {
      const pawBoot = new THREE.Mesh(new THREE.SphereGeometry(0.072, 8, 8), hoodBeigeMat);
      pawBoot.scale.set(0.92, 0.78, 1.32);
      pawBoot.position.set(side * 0.085, 0.054, 0.02);
      group.add(pawBoot);
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.036, 0.2, 8), skinMat);
      leg.position.set(side * 0.085, 0.18, 0);
      group.add(leg);
    }

    // Short light cream dress with red ribbon sash & fluffy fox tail
    const dress = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.185, 0.34, 12), creamDressMat);
    dress.position.y = 0.41;
    group.add(dress);
    const sash = new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.022, 6, 14), crimsonTrimMat);
    sash.rotation.x = Math.PI / 2;
    sash.position.y = 0.38;
    group.add(sash);
    const foxTail = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.3, 6, 8), hoodBeigeMat);
    foxTail.position.set(0, 0.32, -0.22);
    foxTail.rotation.x = -0.8;
    group.add(foxTail);

    // Arms with fluffy paw-gloves
    for (const side of [-1, 1]) {
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.18, 7), creamDressMat);
      arm.position.set(side * 0.155, 0.49, 0.04);
      arm.rotation.z = side * 0.38;
      arm.rotation.x = 0.4;
      group.add(arm);
      const pawGlove = new THREE.Mesh(new THREE.SphereGeometry(0.058, 8, 8), hoodBeigeMat);
      pawGlove.position.set(side * 0.195, 0.44, 0.12);
      group.add(pawGlove);
    }

    // Youthful face & beige-orange fox-ear hood
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.115, 10, 10), skinMat);
    head.position.set(0, 0.69, 0.01);
    group.add(head);
    const hood = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), hoodBeigeMat);
    hood.scale.set(1.05, 0.94, 1.02);
    hood.position.set(0, 0.72, -0.02);
    group.add(hood);
    for (const side of [-1, 1]) {
      const foxEar = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.175, 6), hoodBeigeMat);
      foxEar.position.set(side * 0.1, 0.87, -0.01);
      foxEar.rotation.z = side * -0.25;
      group.add(foxEar);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.023, 7, 7), eyeGoldMat);
      eye.position.set(side * 0.045, 0.695, 0.118);
      group.add(eye);
    }

    // Ceremonial staff with HUGE gleaming golden bell strapped diagonally across her back
    const bellStaffGroup = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.96, 8), crimsonTrimMat);
    bellStaffGroup.add(pole);
    const bigBell = new THREE.Mesh(new THREE.SphereGeometry(0.145, 14, 12), goldBellMat);
    bigBell.position.y = 0.44;
    bellStaffGroup.add(bigBell);
    const bellCollar = new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.02, 6, 16), crimsonTrimMat);
    bellCollar.rotation.x = Math.PI / 2;
    bellCollar.position.y = 0.44;
    bellStaffGroup.add(bellCollar);
    bellStaffGroup.position.set(0.02, 0.52, -0.17);
    bellStaffGroup.rotation.z = -0.52;
    group.add(bellStaffGroup);

    addShadowMesh(group);
    return true;
  }

  if (monsterSubclass === 'eddga') {
    const group = new THREE.Group();
    const tigerOrangeMat = new THREE.MeshStandardMaterial({
      color: 0xea6d18,
      roughness: 0.72,
      metalness: 0.05,
    });
    const creamBellyMat = new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      roughness: 0.78,
      metalness: 0.03,
    });
    const stripeBlackMat = new THREE.MeshStandardMaterial({
      color: 0x181312,
      roughness: 0.85,
      metalness: 0.04,
    });
    const sashMat = new THREE.MeshStandardMaterial({
      color: 0x991b1b,
      roughness: 0.82,
      metalness: 0.06,
    });
    const pipeWhiteMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 0.35,
      metalness: 0.12,
    });
    const emberMat = new THREE.MeshStandardMaterial({
      color: 0xf97316,
      emissive: 0xea580c,
      emissiveIntensity: 1.55,
      roughness: 0.15,
    });
    const eyeMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xd97706,
      emissiveIntensity: 1.0,
      roughness: 0.18,
    });

    // Massive grounded tiger paws & muscular legs (y = 0)
    for (const side of [-1, 1]) {
      const paw = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.065, 0.17), creamBellyMat);
      paw.position.set(side * 0.13, 0.032, 0.03);
      group.add(paw);
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.068, 0.28, 9), tigerOrangeMat);
      leg.position.set(side * 0.13, 0.19, 0);
      group.add(leg);
    }

    // Red waist sash & towering furry tiger torso with cream chest & black stripes
    const sash = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.21, 0.14, 12), sashMat);
    sash.position.y = 0.33;
    group.add(sash);

    const torso = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 12), tigerOrangeMat);
    torso.scale.set(1.08, 1.18, 0.95);
    torso.position.y = 0.56;
    group.add(torso);
    const chestCream = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 10), creamBellyMat);
    chestCream.scale.set(0.9, 1.15, 0.55);
    chestCream.position.set(0, 0.54, 0.155);
    group.add(chestCream);

    // Bold black tiger stripes on shoulders/back
    for (let s = 0; s < 3; s++) {
      const stripe = new THREE.Mesh(
        new THREE.TorusGeometry(0.22 - s * 0.015, 0.018, 5, 14, Math.PI * 1.15),
        stripeBlackMat,
      );
      stripe.rotation.x = Math.PI / 2;
      stripe.rotation.z = Math.PI * 0.42;
      stripe.position.set(0, 0.48 + s * 0.085, -0.02);
      group.add(stripe);
    }

    // Thick striped tiger tail
    const tail = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.36, 5, 8), tigerOrangeMat);
    tail.position.set(0, 0.32, -0.29);
    tail.rotation.x = -0.92;
    group.add(tail);

    // Massive tiger arms (right arm holding the lit white pipe!)
    const leftArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.072, 0.26, 6, 8), tigerOrangeMat);
    leftArm.position.set(0.29, 0.55, 0.04);
    leftArm.rotation.z = -0.25;
    group.add(leftArm);

    const rightArm = new THREE.Mesh(new THREE.CapsuleGeometry(0.072, 0.26, 6, 8), tigerOrangeMat);
    rightArm.position.set(-0.29, 0.58, 0.13);
    rightArm.rotation.x = 0.85;
    rightArm.rotation.z = 0.25;
    group.add(rightArm);

    // Long white pipe with glowing ember bowl in right hand
    const pipeStem = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.018, 0.38, 7), pipeWhiteMat);
    pipeStem.position.set(-0.33, 0.58, 0.36);
    pipeStem.rotation.x = Math.PI / 2 - 0.15;
    group.add(pipeStem);
    const pipeBowl = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.032, 0.09, 8), pipeWhiteMat);
    pipeBowl.position.set(-0.33, 0.64, 0.53);
    group.add(pipeBowl);
    const pipeEmber = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 8), emberMat);
    pipeEmber.position.set(-0.33, 0.69, 0.53);
    group.add(pipeEmber);

    // Fierce tiger head, whisker cheeks, fangs, round ears & dark topknot bun
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.165, 12, 10), tigerOrangeMat);
    head.position.set(0, 0.86, 0.04);
    group.add(head);
    const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 8), creamBellyMat);
    muzzle.scale.set(1.15, 0.85, 0.95);
    muzzle.position.set(0, 0.82, 0.175);
    group.add(muzzle);

    // Dark topknot bun on top of head
    const topknotBase = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.055, 0.06, 8), stripeBlackMat);
    topknotBase.position.set(0, 1.03, 0.02);
    group.add(topknotBase);
    const topknotBun = new THREE.Mesh(new THREE.SphereGeometry(0.068, 9, 8), stripeBlackMat);
    topknotBun.position.set(0, 1.09, 0.02);
    group.add(topknotBun);

    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 6), tigerOrangeMat);
      ear.position.set(side * 0.135, 0.98, 0.02);
      group.add(ear);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.026, 7, 7), eyeMat);
      eye.position.set(side * 0.064, 0.88, 0.175);
      group.add(eye);
      const fang = new THREE.Mesh(new THREE.ConeGeometry(0.015, 0.048, 5), pipeWhiteMat);
      fang.rotation.x = Math.PI;
      fang.position.set(side * 0.042, 0.77, 0.245);
      group.add(fang);
    }

    addShadowMesh(group);
    return true;
  }

  if (monsterSubclass === 'angeling') {
    const group = new THREE.Group();

    const jellyMat = new THREE.MeshStandardMaterial({
      color: 0xf9a8d4,
      emissive: 0xf472b6,
      emissiveIntensity: 0.26,
      transparent: true,
      opacity: 0.86,
      roughness: 0.12,
      metalness: 0.04,
    });
    const coreMat = new THREE.MeshStandardMaterial({
      color: 0xfff1f2,
      emissive: 0xfbcfe8,
      emissiveIntensity: 0.72,
      roughness: 0.2,
    });
    const glossMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xffffff,
      emissiveIntensity: 0.45,
      roughness: 0.08,
      transparent: true,
      opacity: 0.78,
    });
    const cheekMat = new THREE.MeshStandardMaterial({
      color: 0xfb7185,
      emissive: 0xf43f5e,
      emissiveIntensity: 0.25,
      roughness: 0.45,
      transparent: true,
      opacity: 0.72,
    });
    const featherWhiteMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      emissive: 0xe2e8f0,
      emissiveIntensity: 0.18,
      roughness: 0.74,
      metalness: 0.04,
    });
    const featherTrimMat = new THREE.MeshStandardMaterial({
      color: 0xfef9c3,
      emissive: 0xfde047,
      emissiveIntensity: 0.2,
      roughness: 0.65,
      metalness: 0.08,
    });
    const haloGoldMat = new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.05,
      roughness: 0.18,
      metalness: 0.85,
    });
    const haloGlowMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xfde047,
      emissiveIntensity: 0.85,
      transparent: true,
      opacity: 0.28,
      roughness: 0.2,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    // Plump giant Poring teardrop dome grounded at y = 0
    const dropPts = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.31, 0.0),
      new THREE.Vector2(0.38, 0.11),
      new THREE.Vector2(0.36, 0.28),
      new THREE.Vector2(0.26, 0.44),
      new THREE.Vector2(0.12, 0.58),
      new THREE.Vector2(0.032, 0.66),
      new THREE.Vector2(0.0, 0.69),
    ];
    const body = new THREE.Mesh(new THREE.LatheGeometry(dropPts, 24), jellyMat);
    group.add(body);

    const innerCore = new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 12), coreMat);
    innerCore.position.set(0, 0.23, 0);
    group.add(innerCore);

    // Specular gelatinous highlight on upper left dome
    const gloss = new THREE.Mesh(new THREE.SphereGeometry(0.068, 8, 8), glossMat);
    gloss.scale.set(0.68, 1.38, 0.68);
    gloss.position.set(-0.15, 0.42, 0.17);
    group.add(gloss);

    // Serene peaceful face: curved closed-smile eyes, rosy cheeks, tiny gentle smile
    for (const side of [-1, 1]) {
      const eyeArc = new THREE.Mesh(
        new THREE.TorusGeometry(0.044, 0.011, 6, 12, Math.PI),
        eyeBlackMat,
      );
      eyeArc.position.set(side * 0.115, 0.26, 0.335);
      eyeArc.rotation.y = side * 0.24;
      group.add(eyeArc);

      const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.038, 8, 6), cheekMat);
      cheek.scale.set(1.25, 0.68, 0.45);
      cheek.position.set(side * 0.185, 0.21, 0.315);
      group.add(cheek);
    }
    const smile = new THREE.Mesh(
      new THREE.TorusGeometry(0.038, 0.009, 6, 10, Math.PI),
      eyeBlackMat,
    );
    smile.rotation.z = Math.PI;
    smile.position.set(0, 0.215, 0.355);
    group.add(smile);

    // Pair of layered white feathered angel wings on back
    for (const side of [-1, 1]) {
      const wingRoot = new THREE.Group();
      wingRoot.position.set(side * 0.22, 0.36, -0.2);
      wingRoot.rotation.y = side * -0.42;
      wingRoot.rotation.z = side * 0.28;

      const wingArch = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.048, 0.26, 6, 8),
        featherWhiteMat,
      );
      wingArch.rotation.z = side * -1.05;
      wingArch.position.set(side * 0.15, 0.12, 0);
      wingRoot.add(wingArch);

      // 4 layered primary feathers fanning cleanly outward & upward
      const featherSpecs = [
        { len: 0.28, x: 0.26, y: 0.21, rz: -1.15, mat: featherWhiteMat },
        { len: 0.25, x: 0.24, y: 0.11, rz: -1.35, mat: featherWhiteMat },
        { len: 0.21, x: 0.2, y: 0.02, rz: -1.55, mat: featherTrimMat },
        { len: 0.16, x: 0.14, y: -0.05, rz: -1.75, mat: featherWhiteMat },
      ];
      for (const f of featherSpecs) {
        const feather = new THREE.Mesh(
          new THREE.CapsuleGeometry(0.032, f.len, 5, 8),
          f.mat,
        );
        feather.scale.set(1.0, 1.0, 0.36);
        feather.position.set(side * f.x, f.y, -0.02);
        feather.rotation.z = side * f.rz;
        wingRoot.add(feather);
      }
      group.add(wingRoot);
    }

    // Floating golden halo above the crown
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.185, 0.028, 10, 28), haloGoldMat);
    halo.rotation.x = Math.PI / 2;
    halo.position.set(0, 0.85, 0);
    group.add(halo);

    const haloGlow = new THREE.Mesh(new THREE.CircleGeometry(0.17, 20), haloGlowMat);
    haloGlow.rotation.x = -Math.PI / 2;
    haloGlow.position.set(0, 0.85, 0);
    group.add(haloGlow);

    addShadowMesh(group);
    return true;
  }

  if (monsterSubclass === 'deviling') {
    const group = new THREE.Group();

    const hoverY = 0.14;
    const darkJellyMat = new THREE.MeshStandardMaterial({
      color: 0x3b1d5e,
      emissive: 0x581c87,
      emissiveIntensity: 0.36,
      transparent: true,
      opacity: 0.9,
      roughness: 0.18,
      metalness: 0.08,
    });
    const shadowCoreMat = new THREE.MeshStandardMaterial({
      color: 0xa855f7,
      emissive: 0x9333ea,
      emissiveIntensity: 0.85,
      roughness: 0.22,
    });
    const hornEarMat = new THREE.MeshStandardMaterial({
      color: 0x24103a,
      emissive: 0x3b0764,
      emissiveIntensity: 0.25,
      roughness: 0.52,
      metalness: 0.14,
    });
    const wingMembraneMat = new THREE.MeshStandardMaterial({
      color: 0x1e1030,
      emissive: 0x4c1d95,
      emissiveIntensity: 0.22,
      roughness: 0.66,
      metalness: 0.1,
      side: THREE.DoubleSide,
    });
    const wingBoneMat = new THREE.MeshStandardMaterial({
      color: 0x0f071a,
      roughness: 0.48,
      metalness: 0.28,
    });
    const evilEyeMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xef4444,
      emissiveIntensity: 1.45,
      roughness: 0.15,
    });
    const fangMat = new THREE.MeshStandardMaterial({
      color: 0xf8fafc,
      roughness: 0.3,
      metalness: 0.05,
    });
    const tailTipMat = new THREE.MeshStandardMaterial({
      color: 0x7e22ce,
      emissive: 0xa21caf,
      emissiveIntensity: 0.75,
      roughness: 0.32,
      metalness: 0.24,
    });
    const groundAuraMat = new THREE.MeshStandardMaterial({
      color: 0x4c1d95,
      emissive: 0x6b21a8,
      emissiveIntensity: 0.8,
      transparent: true,
      opacity: 0.36,
      roughness: 0.5,
      depthWrite: false,
    });

    // Floating dark shadow ring on the floor to emphasize levitation
    const floatRing = new THREE.Mesh(new THREE.RingGeometry(0.22, 0.36, 24), groundAuraMat);
    floatRing.rotation.x = -Math.PI / 2;
    floatRing.position.y = 0.025;
    group.add(floatRing);

    // Floating sub-group holding Deviling's body, demonic ears, bat wings, and pointed tail
    const bodyGroup = new THREE.Group();
    bodyGroup.position.y = hoverY;

    const dropPts = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.3, 0.02),
      new THREE.Vector2(0.38, 0.12),
      new THREE.Vector2(0.36, 0.28),
      new THREE.Vector2(0.26, 0.44),
      new THREE.Vector2(0.12, 0.58),
      new THREE.Vector2(0.03, 0.66),
      new THREE.Vector2(0.0, 0.69),
    ];
    const body = new THREE.Mesh(new THREE.LatheGeometry(dropPts, 24), darkJellyMat);
    bodyGroup.add(body);

    const core = new THREE.Mesh(new THREE.SphereGeometry(0.145, 12, 12), shadowCoreMat);
    core.position.set(0, 0.24, 0);
    bodyGroup.add(core);

    // Pointed demonic ears/horns angled back on the upper sides
    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.068, 0.24, 7), hornEarMat);
      ear.position.set(side * 0.2, 0.56, -0.02);
      ear.rotation.z = side * -0.52;
      ear.rotation.x = -0.22;
      bodyGroup.add(ear);

      // Mischievous glowing eyes with angry inward-slanted brows
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.034, 8, 8), evilEyeMat);
      eye.scale.set(1.15, 0.85, 0.6);
      eye.position.set(side * 0.115, 0.28, 0.335);
      bodyGroup.add(eye);

      const brow = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.022, 0.026), wingBoneMat);
      brow.position.set(side * 0.115, 0.33, 0.345);
      brow.rotation.z = side * 0.36;
      brow.rotation.y = side * 0.22;
      bodyGroup.add(brow);

      // Little sharp white fangs on mischievous grin
      const fang = new THREE.Mesh(new THREE.ConeGeometry(0.015, 0.042, 5), fangMat);
      fang.rotation.x = Math.PI;
      fang.position.set(side * 0.06, 0.185, 0.355);
      bodyGroup.add(fang);
    }

    // Wide mischievous mouth
    const grin = new THREE.Mesh(
      new THREE.TorusGeometry(0.075, 0.014, 6, 12, Math.PI),
      wingBoneMat,
    );
    grin.rotation.z = Math.PI;
    grin.position.set(0, 0.215, 0.345);
    bodyGroup.add(grin);

    // Small membranous bat wings on both sides (ExtrudeGeometry membrane + bone struts)
    const batShape = new THREE.Shape();
    batShape.moveTo(0, 0);
    batShape.lineTo(0.26, 0.2);
    batShape.lineTo(0.36, 0.05);
    batShape.quadraticCurveTo(0.25, 0.02, 0.22, -0.1);
    batShape.quadraticCurveTo(0.14, -0.04, 0.08, -0.12);
    batShape.lineTo(0, -0.04);
    batShape.closePath();
    const batWingGeo = new THREE.ExtrudeGeometry(batShape, {
      depth: 0.016,
      bevelEnabled: true,
      bevelThickness: 0.005,
      bevelSize: 0.005,
      bevelSegments: 2,
    });

    for (const side of [-1, 1]) {
      const wingPivot = new THREE.Group();
      wingPivot.position.set(side * 0.24, 0.34, -0.16);
      wingPivot.rotation.y = side * -0.45;

      const membrane = new THREE.Mesh(batWingGeo, wingMembraneMat);
      membrane.scale.x = side;
      wingPivot.add(membrane);

      const upperStrut = new THREE.Mesh(
        new THREE.CylinderGeometry(0.014, 0.018, 0.32, 6),
        wingBoneMat,
      );
      upperStrut.position.set(side * 0.13, 0.11, 0.01);
      upperStrut.rotation.z = side * -0.92;
      wingPivot.add(upperStrut);

      bodyGroup.add(wingPivot);
    }

    // Pointed devil tail curving behind the body with spade arrow tip
    const tailCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.15, -0.32),
      new THREE.Vector3(0.04, 0.12, -0.48),
      new THREE.Vector3(-0.04, 0.24, -0.62),
      new THREE.Vector3(0, 0.36, -0.68),
    ]);
    const tailMesh = new THREE.Mesh(
      new THREE.TubeGeometry(tailCurve, 14, 0.02, 6, false),
      hornEarMat,
    );
    bodyGroup.add(tailMesh);

    const tailArrow = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.12, 4), tailTipMat);
    tailArrow.scale.set(1.2, 1.0, 0.45);
    tailArrow.position.set(0, 0.4, -0.7);
    tailArrow.rotation.x = -0.35;
    bodyGroup.add(tailArrow);

    group.add(bodyGroup);
    addShadowMesh(group);
    return true;
  }

  if (monsterSubclass === 'sasquatch') {
    const group = new THREE.Group();
    const blackFurMat = new THREE.MeshStandardMaterial({
      color: 0x1c1e24,
      roughness: 0.9,
      metalness: 0.04,
    });
    const shoulderManeMat = new THREE.MeshStandardMaterial({
      color: 0x262932,
      roughness: 0.86,
      metalness: 0.05,
    });
    const beigeBellyMat = new THREE.MeshStandardMaterial({
      color: 0xdec7a1,
      roughness: 0.82,
      metalness: 0.03,
    });
    const moonGrayMat = new THREE.MeshStandardMaterial({
      color: 0x7c8594,
      roughness: 0.56,
      metalness: 0.14,
    });
    const snoutMat = new THREE.MeshStandardMaterial({
      color: 0xd2b790,
      roughness: 0.78,
      metalness: 0.03,
    });
    const noseMat = new THREE.MeshStandardMaterial({
      color: 0x101216,
      roughness: 0.26,
      metalness: 0.12,
    });
    const clawMat = new THREE.MeshStandardMaterial({
      color: 0xe7e0d0,
      roughness: 0.34,
      metalness: 0.14,
    });
    const amberEyeMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xd97706,
      emissiveIntensity: 0.65,
      roughness: 0.22,
      metalness: 0.05,
    });

    // Heavy plantigrade bear legs & wide clawed paws grounded flush at y = 0
    for (const side of [-1, 1]) {
      const lx = side * 0.17;
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.115, 0.28, 10), blackFurMat);
      leg.position.set(lx, 0.14, 0.0);
      group.add(leg);

      const foot = new THREE.Mesh(new THREE.SphereGeometry(0.115, 10, 8), blackFurMat);
      foot.scale.set(1.05, 0.52, 1.38);
      foot.position.set(lx, 0.052, 0.055);
      group.add(foot);

      for (const cx of [-0.045, 0, 0.045]) {
        const toeClaw = new THREE.Mesh(new THREE.ConeGeometry(0.016, 0.065, 5), clawMat);
        toeClaw.rotation.x = Math.PI / 2.2;
        toeClaw.position.set(lx + cx, 0.032, 0.205);
        group.add(toeClaw);
      }
    }

    // Massive broad black bear torso + muscular alpha shoulder hump
    const torso = new THREE.Mesh(new THREE.SphereGeometry(0.32, 16, 12), blackFurMat);
    torso.scale.set(1.12, 1.18, 0.96);
    torso.position.set(0, 0.52, 0);
    group.add(torso);

    const shoulderHump = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 10), shoulderManeMat);
    shoulderHump.scale.set(1.25, 0.78, 0.9);
    shoulderHump.position.set(0, 0.76, -0.04);
    group.add(shoulderHump);

    // Warm beige belly patch sculpted cleanly onto the front abdomen
    const belly = new THREE.Mesh(new THREE.SphereGeometry(0.235, 14, 12), beigeBellyMat);
    belly.scale.set(0.95, 1.12, 0.44);
    belly.position.set(0, 0.49, 0.23);
    group.add(belly);

    // Gray waning crescent moon mark ("lua minguante cinza") centered on the beige belly
    const crescentShape = new THREE.Shape();
    const outerR = 0.092;
    const innerOffsetX = 0.042;
    const tipY = Math.sin(Math.PI * 0.34) * outerR;
    const tipX = Math.cos(Math.PI * 0.34) * outerR;
    const innerR = Math.hypot(tipX - innerOffsetX, tipY);
    // Outer C-arc (waning crescent)
    crescentShape.absarc(0, 0, outerR, Math.PI * 0.34, Math.PI * 1.66, false);
    // Inner cutout arc returning clockwise with exact mathematical continuity at both tips
    const innerStartAngle = Math.atan2(-tipY, tipX - innerOffsetX);
    const innerEndAngle = Math.atan2(tipY, tipX - innerOffsetX);
    crescentShape.absarc(innerOffsetX, 0, innerR, innerStartAngle, innerEndAngle, true);
    crescentShape.closePath();

    const crescentGeo = new THREE.ExtrudeGeometry(crescentShape, {
      depth: 0.018,
      bevelEnabled: true,
      bevelThickness: 0.005,
      bevelSize: 0.004,
      bevelSegments: 2,
      curveSegments: 16,
    });
    crescentGeo.center();
    const crescentMesh = new THREE.Mesh(crescentGeo, moonGrayMat);
    crescentMesh.position.set(0.01, 0.5, 0.338);
    crescentMesh.rotation.z = -0.15;
    group.add(crescentMesh);

    // Powerful bear forearms, wide paws, and curved ivory claws
    for (const side of [-1, 1]) {
      const armGroup = new THREE.Group();
      armGroup.position.set(side * 0.34, 0.67, 0.04);
      armGroup.rotation.set(-0.36, 0, -side * 0.24);

      const upperArm = new THREE.Mesh(
        new THREE.CylinderGeometry(0.095, 0.105, 0.36, 10),
        blackFurMat,
      );
      upperArm.position.set(0, -0.16, 0.04);
      armGroup.add(upperArm);

      const paw = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), blackFurMat);
      paw.scale.set(1.05, 0.85, 1.15);
      paw.position.set(0, -0.35, 0.08);
      armGroup.add(paw);

      for (const cx of [-0.045, 0, 0.045]) {
        const claw = new THREE.Mesh(new THREE.ConeGeometry(0.017, 0.085, 5), clawMat);
        claw.rotation.x = Math.PI * 0.72;
        claw.position.set(cx, -0.41, 0.145);
        armGroup.add(claw);
      }

      group.add(armGroup);
    }

    // Bear head, rounded ears, beige snout, glossy nose, glowing amber eyes & fangs
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.19, 14, 12), blackFurMat);
    head.scale.set(1.08, 0.96, 1.02);
    head.position.set(0, 0.9, 0.08);
    group.add(head);

    const snout = new THREE.Mesh(new THREE.SphereGeometry(0.092, 10, 8), snoutMat);
    snout.scale.set(1.02, 0.78, 1.24);
    snout.position.set(0, 0.855, 0.245);
    group.add(snout);

    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 8), noseMat);
    nose.scale.set(1.2, 0.82, 0.9);
    nose.position.set(0, 0.885, 0.348);
    group.add(nose);

    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), blackFurMat);
      ear.scale.set(1.0, 1.0, 0.65);
      ear.position.set(side * 0.155, 1.045, 0.055);
      group.add(ear);

      const innerEar = new THREE.Mesh(new THREE.SphereGeometry(0.032, 6, 6), snoutMat);
      innerEar.scale.set(1.0, 1.0, 0.45);
      innerEar.position.set(side * 0.155, 1.042, 0.085);
      group.add(innerEar);

      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 8), amberEyeMat);
      eye.position.set(side * 0.072, 0.935, 0.245);
      group.add(eye);

      const brow = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.024, 0.032), shoulderManeMat);
      brow.position.set(side * 0.074, 0.968, 0.242);
      brow.rotation.z = side * -0.26;
      group.add(brow);

      const fang = new THREE.Mesh(new THREE.ConeGeometry(0.015, 0.048, 5), clawMat);
      fang.rotation.x = Math.PI;
      fang.position.set(side * 0.045, 0.805, 0.31);
      group.add(fang);
    }

    // Short rounded bear tail on back
    const tail = new THREE.Mesh(new THREE.SphereGeometry(0.068, 8, 8), blackFurMat);
    tail.position.set(0, 0.29, -0.3);
    group.add(tail);

    addShadowMesh(group);
    return true;
  }

  // Besouro-Ladrão Dourado (MVP dos Esgotos · 2×2 · Fogo)
  if (monsterSubclass === 'besouro_ladrao_dourado') {
    const group = new THREE.Group();
    const goldShellMat = new THREE.MeshStandardMaterial({
      color: 0xd99b26,
      roughness: 0.28,
      metalness: 0.65,
      emissive: 0x452204,
      emissiveIntensity: 0.22,
    });
    const darkBronzeMat = new THREE.MeshStandardMaterial({
      color: 0x6b4212,
      roughness: 0.45,
      metalness: 0.48,
    });
    const mandibleMat = new THREE.MeshStandardMaterial({
      color: 0xfde047,
      roughness: 0.25,
      metalness: 0.72,
    });
    const emberEyeMat = new THREE.MeshStandardMaterial({
      color: 0xef4444,
      emissive: 0xf97316,
      emissiveIntensity: 0.9,
      roughness: 0.2,
    });

    // Armored golden carapace dome
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.42, 16, 12), goldShellMat);
    body.scale.set(1.15, 0.72, 1.48);
    body.position.set(0, 0.38, -0.04);
    body.castShadow = true;
    group.add(body);

    // Dorsal golden crest ridges
    for (let i = 0; i < 4; i++) {
      const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 0.12), mandibleMat);
      ridge.position.set(0, 0.66 - i * 0.025, 0.24 - i * 0.18);
      group.add(ridge);
    }

    // Pronounced head plate + glowing ember eyes + twin curved mandibles + antennae
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), darkBronzeMat);
    head.scale.set(1.1, 0.78, 1.0);
    head.position.set(0, 0.34, 0.56);
    group.add(head);

    for (const side of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), emberEyeMat);
      eye.position.set(side * 0.14, 0.39, 0.68);
      group.add(eye);

      const mandible = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.28, 6), mandibleMat);
      mandible.rotation.set(Math.PI * 0.46, 0, side * -0.35);
      mandible.position.set(side * 0.15, 0.27, 0.78);
      group.add(mandible);

      const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.018, 0.46, 6), darkBronzeMat);
      antenna.rotation.set(Math.PI * 0.36, 0, side * 0.32);
      antenna.position.set(side * 0.2, 0.46, 0.8);
      group.add(antenna);

      // 3 robust segmented legs per side
      for (const lz of [-0.28, 0.02, 0.3]) {
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.026, 0.44, 6), darkBronzeMat);
        leg.rotation.z = side * 0.68;
        leg.position.set(side * 0.48, 0.22, lz);
        group.add(leg);
      }
    }

    addShadowMesh(group);
    return true;
  }

  return false;
}

export function buildUnitTokenMesh(
  unitClass: UnitClassId,
  team: Team,
  textures: ProceduralTextures,
  monsterSubclass?: MonsterSubclassId,
  profession?: ProfessionId,
  loadout?: UnitLoadout,
  tempImbueElement?: ElementType,
): THREE.Group {
  const root = new THREE.Group();

  const teamColor = team === 'blue' ? 0x3b82f6 : 0xef4444;
  const teamEmissive = team === 'blue' ? 0x1d4ed8 : 0xb91c1c;

  // Ground contact shadow plane
  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(1.02, 1.02),
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      depthWrite: false,
      opacity: 0.58,
    }),
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.015;
  root.add(shadowPlane);

  // Sculpted tabletop miniature pedestal via LatheGeometry (dark bronze/obsidian stepped plinth)
  const basePts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.41, 0.0),
    new THREE.Vector2(0.41, 0.032),
    new THREE.Vector2(0.385, 0.048),
    new THREE.Vector2(0.352, 0.072),
    new THREE.Vector2(0.362, 0.102),
    new THREE.Vector2(0.335, 0.132),
    new THREE.Vector2(0.312, 0.142),
    new THREE.Vector2(0.0, 0.142),
  ];
  const baseGeo = new THREE.LatheGeometry(basePts, 28);
  const baseMat = new THREE.MeshStandardMaterial({
    color: 0x1c1917,
    roughness: 0.42,
    metalness: 0.68,
  });
  const baseMesh = new THREE.Mesh(baseGeo, baseMat);
  baseMesh.castShadow = true;
  baseMesh.receiveShadow = true;
  root.add(baseMesh);

  // Matte carved stone inlay disc on top of pedestal (roughness contrast vs metallic plinth)
  const topInlayMat = new THREE.MeshStandardMaterial({
    map: textures.floorDark,
    color: team === 'blue' ? 0x94a3b8 : 0xa8a29e,
    roughness: 0.86,
    metalness: 0.06,
  });
  const topInlay = new THREE.Mesh(new THREE.CylinderGeometry(0.298, 0.298, 0.008, 24), topInlayMat);
  topInlay.position.y = 0.142;
  topInlay.receiveShadow = true;
  root.add(topInlay);

  // Sculpted upper aged-bronze bevel ring framing the miniature's feet
  const bronzeTrimMat = new THREE.MeshStandardMaterial({
    color: 0xb48a54,
    roughness: 0.3,
    metalness: 0.82,
  });
  const topBevelRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.316, 0.014, 8, 28),
    bronzeTrimMat,
  );
  topBevelRing.rotation.x = Math.PI / 2;
  topBevelRing.position.y = 0.138;
  root.add(topBevelRing);

  // Team identity glowing ring embedded in pedestal groove
  const rimMat = new THREE.MeshStandardMaterial({
    color: teamColor,
    emissive: teamEmissive,
    emissiveIntensity: 0.82,
    roughness: 0.22,
    metalness: 0.45,
  });
  const rimMesh = new THREE.Mesh(new THREE.TorusGeometry(0.366, 0.024, 10, 32), rimMat);
  rimMesh.rotation.x = Math.PI / 2;
  rimMesh.position.y = 0.072;
  root.add(rimMesh);

  // Forward-facing directional chevron (+Z) on pedestal rim for unmistakable facing readout
  const chevronGroup = new THREE.Group();
  chevronGroup.position.set(0, 0.065, 0.39);
  const chevronHousing = new THREE.Mesh(
    new THREE.ConeGeometry(0.068, 0.105, 4),
    bronzeTrimMat,
  );
  chevronHousing.rotation.x = Math.PI / 2;
  chevronHousing.rotation.z = Math.PI / 4;
  chevronHousing.scale.set(1.15, 1.0, 0.42);
  chevronGroup.add(chevronHousing);

  const chevronGlow = new THREE.Mesh(new THREE.ConeGeometry(0.044, 0.088, 4), rimMat);
  chevronGlow.rotation.x = Math.PI / 2;
  chevronGlow.rotation.z = Math.PI / 4;
  chevronGlow.scale.set(1.0, 1.0, 0.46);
  chevronGlow.position.set(0, 0.012, 0.018);
  chevronGroup.add(chevronGlow);
  root.add(chevronGroup);

  // Figurine / Silhouette assembly (pivoted on top of pedestal y = 0.14)
  const figureGroup = new THREE.Group();
  figureGroup.position.y = 0.14;
  figureGroup.name = 'token_figure';

  const steelMat = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    roughness: 0.25,
    metalness: 0.88,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    roughness: 0.26,
    metalness: 0.86,
  });
  const woodMat = new THREE.MeshStandardMaterial({
    color: 0x92400e,
    roughness: 0.7,
    metalness: 0.1,
  });
  const leatherMat = new THREE.MeshStandardMaterial({
    color: 0x573b22,
    roughness: 0.78,
    metalness: 0.08,
  });

  if (unitClass === 'combatant') {
    buildHeroTokenFigure(
      figureGroup,
      team,
      profession,
      loadout,
      textures,
      tempImbueElement,
    );
  } else if (
    monsterSubclass &&
    buildStage1BestiaryModel(monsterSubclass, figureGroup, steelMat, woodMat)
  ) {
    // Stage 1 Bestiary bespoke procedural 3D model
  } else if (unitClass === 'goblin') {
    const skinMat = new THREE.MeshStandardMaterial({
      color: monsterSubclass === 'goblin_piromaniaco' ? 0x84cc16 : 0x65a30d,
      roughness: 0.68,
      metalness: 0.06,
    });
    const ragMat = new THREE.MeshStandardMaterial({
      color: monsterSubclass === 'goblin_piromaniaco' ? 0x9a3412 : 0x451a03,
      roughness: 0.85,
      metalness: 0.04,
    });

    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.17, 0.3, 8), ragMat);
    torso.position.y = 0.15;
    torso.castShadow = true;
    figureGroup.add(torso);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), skinMat);
    head.position.y = 0.37;
    head.castShadow = true;
    figureGroup.add(head);

    // Pointed goblin ears
    for (const sx of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.16, 6), skinMat);
      ear.position.set(sx * 0.16, 0.39, 0);
      ear.rotation.z = -sx * 1.15;
      figureGroup.add(ear);
    }

    if (monsterSubclass === 'goblin_piromaniaco') {
      const flaskMat = new THREE.MeshStandardMaterial({
        color: 0xf97316,
        emissive: 0xea580c,
        emissiveIntensity: 0.9,
        roughness: 0.2,
      });
      const flask = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 8), flaskMat);
      flask.position.set(0.2, 0.28, 0.12);
      figureGroup.add(flask);
    } else if (monsterSubclass === 'goblin_furtivo') {
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.42, 6), goldMat);
      pipe.rotation.x = Math.PI / 2;
      pipe.position.set(0.14, 0.3, 0.22);
      figureGroup.add(pipe);
    } else if (monsterSubclass === 'goblin_mineiro') {
      const helm = new THREE.Mesh(new THREE.SphereGeometry(0.135, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.55), goldMat);
      helm.position.y = 0.41;
      figureGroup.add(helm);
      const lamp = new THREE.Mesh(
        new THREE.SphereGeometry(0.035, 6, 6),
        new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfacc15, emissiveIntensity: 1.1 }),
      );
      lamp.position.set(0, 0.46, 0.13);
      figureGroup.add(lamp);
      const haft = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.42, 6), woodMat);
      haft.position.set(0.2, 0.26, 0.12);
      haft.rotation.x = 0.6;
      figureGroup.add(haft);
      const pick = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.035, 0.035), steelMat);
      pick.position.set(0.2, 0.4, 0.24);
      figureGroup.add(pick);
    } else if (monsterSubclass === 'goblin_emboscador') {
      const cloakMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.8 });
      const cloak = new THREE.Mesh(new THREE.ConeGeometry(0.19, 0.34, 8), cloakMat);
      cloak.position.set(0, 0.2, -0.03);
      figureGroup.add(cloak);
      for (const sx of [-0.18, 0.18]) {
        const blade = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.26, 4), steelMat);
        blade.position.set(sx, 0.26, 0.14);
        blade.rotation.x = 0.85;
        figureGroup.add(blade);
      }
    } else {
      const dagger = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.26, 4), steelMat);
      dagger.position.set(0.2, 0.26, 0.14);
      dagger.rotation.x = 0.8;
      figureGroup.add(dagger);
    }
  } else if (unitClass === 'orc_monster') {
    const isBossOrc = monsterSubclass === 'chefe_orc_furia';
    const isMagmaOrc = monsterSubclass === 'orc_magma';
    if (isBossOrc) {
      figureGroup.scale.setScalar(1.25);
    }
    const skinMat = new THREE.MeshStandardMaterial({
      color: isBossOrc ? 0x14532d : monsterSubclass === 'orc_guardiao' ? 0x166534 : 0x15803d,
      roughness: 0.72,
      metalness: 0.08,
    });
    const orcArmorMat = new THREE.MeshStandardMaterial({
      color: isBossOrc ? 0x7f1d1d : isMagmaOrc ? 0x9a3412 : 0x451a03,
      emissive: isBossOrc || isMagmaOrc ? 0xea580c : 0x000000,
      emissiveIntensity: isBossOrc ? 0.38 : isMagmaOrc ? 0.32 : 0,
      roughness: isBossOrc || isMagmaOrc ? 0.45 : 0.82,
      metalness: isBossOrc || isMagmaOrc ? 0.45 : 0.14,
    });

    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.48, 0.28), orcArmorMat);
    torso.position.y = 0.25;
    torso.castShadow = true;
    figureGroup.add(torso);

    for (const sx of [-0.25, 0.25]) {
      const shoulder = new THREE.Mesh(
        new THREE.SphereGeometry(0.12, 8, 8),
        isBossOrc ? goldMat : isMagmaOrc ? orcArmorMat : skinMat,
      );
      shoulder.position.set(sx, 0.44, 0);
      shoulder.castShadow = true;
      figureGroup.add(shoulder);
    }

    const head = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.22), skinMat);
    head.position.y = 0.6;
    head.castShadow = true;
    figureGroup.add(head);

    if (isBossOrc) {
      const crownRing = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.025, 6, 12), goldMat);
      crownRing.rotation.x = Math.PI / 2;
      crownRing.position.y = 0.72;
      figureGroup.add(crownRing);
      for (const cx of [-0.08, 0, 0.08]) {
        const spike = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.09, 5), goldMat);
        spike.position.set(cx, 0.77, 0.05);
        figureGroup.add(spike);
      }
    }

    // Tusks
    const tuskMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.35 });
    for (const tx of [-0.06, 0.06]) {
      const tusk = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.09, 5), tuskMat);
      tusk.position.set(tx, 0.56, 0.12);
      figureGroup.add(tusk);
    }

    if (monsterSubclass === 'orc_guardiao') {
      const towerShield = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.46, 0.07), steelMat);
      towerShield.position.set(-0.24, 0.3, 0.16);
      towerShield.rotation.y = -0.35;
      towerShield.castShadow = true;
      figureGroup.add(towerShield);
    } else if (monsterSubclass === 'orc_berserker' || isBossOrc) {
      for (const sx of [-0.24, 0.24]) {
        const axe = new THREE.Mesh(
          new THREE.BoxGeometry(0.05, isBossOrc ? 0.52 : 0.42, isBossOrc ? 0.18 : 0.14),
          isBossOrc ? goldMat : steelMat,
        );
        axe.position.set(sx, 0.38, 0.12);
        axe.rotation.x = 0.5;
        figureGroup.add(axe);
      }
    } else {
      const haft = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.65, 6), leatherMat);
      haft.position.set(0.26, 0.38, 0.1);
      haft.rotation.x = 0.35;
      figureGroup.add(haft);
      const headAxe = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.22, 0.22), steelMat);
      headAxe.position.set(0.26, 0.64, 0.22);
      headAxe.rotation.x = 0.35;
      figureGroup.add(headAxe);
    }
  } else if (unitClass === 'skeleton') {
    const isNecroMage =
      monsterSubclass === 'skeleton_necromante' ||
      monsterSubclass === 'esqueleto_mago_necrotico';
    const boneMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.55,
      metalness: 0.12,
    });
    const darkRobeMat = new THREE.MeshStandardMaterial({
      color: monsterSubclass === 'esqueleto_mago_necrotico' ? 0x3b0764 : 0x581c87,
      roughness: 0.78,
      metalness: 0.1,
    });

    const spine = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 0.42, 8), boneMat);
    spine.position.y = 0.22;
    figureGroup.add(spine);

    const ribs = new THREE.Mesh(
      new THREE.CylinderGeometry(0.16, 0.12, 0.24, 8),
      isNecroMage ? darkRobeMat : boneMat,
    );
    ribs.position.y = 0.36;
    ribs.castShadow = true;
    figureGroup.add(ribs);

    const skull = new THREE.Mesh(new THREE.SphereGeometry(0.125, 10, 8), boneMat);
    skull.position.y = 0.57;
    skull.castShadow = true;
    figureGroup.add(skull);

    if (monsterSubclass === 'esqueleto_mago_necrotico') {
      const circlet = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.018, 6, 12), goldMat);
      circlet.rotation.x = Math.PI / 2;
      circlet.position.y = 0.66;
      figureGroup.add(circlet);
    }

    if (isNecroMage) {
      const orbMat = new THREE.MeshStandardMaterial({
        color: 0xc084fc,
        emissive: 0x9333ea,
        emissiveIntensity: 1.25,
      });
      const staff = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.72, 6), darkRobeMat);
      staff.position.set(0.2, 0.36, 0.1);
      figureGroup.add(staff);
      const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.09, 0), orbMat);
      orb.position.set(0.2, 0.75, 0.1);
      orb.name = 'cleric_orb';
      figureGroup.add(orb);
    } else if (monsterSubclass === 'skeleton_arqueiro') {
      const bow = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.02, 6, 12, Math.PI), boneMat);
      bow.position.set(0.2, 0.36, 0.16);
      bow.rotation.z = -Math.PI / 2;
      figureGroup.add(bow);
    } else if (monsterSubclass === 'skeleton_guardiao') {
      const shield = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.42, 0.06), steelMat);
      shield.position.set(-0.22, 0.32, 0.16);
      shield.rotation.y = -0.3;
      shield.castShadow = true;
      figureGroup.add(shield);
      const helm = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.14, 0.14, 8), steelMat);
      helm.position.y = 0.61;
      figureGroup.add(helm);
      const spear = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.68, 6), steelMat);
      spear.position.set(0.22, 0.42, 0.12);
      spear.rotation.x = 0.3;
      figureGroup.add(spear);
    } else {
      const sword = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.42, 0.02), steelMat);
      sword.position.set(0.22, 0.42, 0.14);
      sword.rotation.x = 0.5;
      figureGroup.add(sword);
    }
  } else if (unitClass === 'golem') {
    const isBossCavern = monsterSubclass === 'chefe_caverna';
    const isEnt = monsterSubclass === 'golem_madeira';
    if (isBossCavern) {
      figureGroup.scale.setScalar(1.26);
    } else if (monsterSubclass === 'golem_granito' || isEnt) {
      figureGroup.scale.setScalar(1.08);
    }

    if (isEnt) {
      const barkMat = new THREE.MeshStandardMaterial({ color: 0x5c3a1e, roughness: 0.92, metalness: 0.04 });
      const leafMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.78, metalness: 0.05 });
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.29, 0.56, 8), barkMat);
      trunk.position.y = 0.28;
      trunk.castShadow = true;
      figureGroup.add(trunk);

      const canopy = new THREE.Mesh(new THREE.DodecahedronGeometry(0.3, 0), leafMat);
      canopy.position.y = 0.66;
      canopy.scale.set(1.15, 0.82, 1.15);
      canopy.castShadow = true;
      figureGroup.add(canopy);

      for (const sx of [-0.29, 0.29]) {
        const branchArm = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 0.42, 6), barkMat);
        branchArm.position.set(sx, 0.34, 0.08);
        branchArm.rotation.z = sx < 0 ? 0.4 : -0.4;
        branchArm.castShadow = true;
        figureGroup.add(branchArm);
      }
    } else {
      const bodyColor =
        monsterSubclass === 'golem_magma' || monsterSubclass === 'golem_vulcanico'
          ? 0x3b180c
          : monsterSubclass === 'golem_gelo'
            ? 0x0ea5e9
            : isBossCavern
              ? 0x1e1b2e
              : monsterSubclass === 'golem_granito'
                ? 0x94a3b8
                : 0x57534e;
      const coreColor =
        monsterSubclass === 'golem_magma' || monsterSubclass === 'golem_vulcanico'
          ? 0xf97316
          : monsterSubclass === 'golem_gelo'
            ? 0xbae6fd
            : isBossCavern
              ? 0xd97706
              : 0xa8a29e;
      const rockMat = new THREE.MeshStandardMaterial({
        color: bodyColor,
        roughness: monsterSubclass === 'golem_gelo' ? 0.25 : 0.9,
        metalness: monsterSubclass === 'golem_gelo' || isBossCavern ? 0.28 : 0.1,
      });
      const coreMat = new THREE.MeshStandardMaterial({
        color: coreColor,
        emissive: coreColor,
        emissiveIntensity:
          monsterSubclass === 'golem_basalto' || monsterSubclass === 'golem_granito' ? 0.2 : 0.9,
        roughness: 0.3,
      });

      const body = new THREE.Mesh(new THREE.DodecahedronGeometry(0.28, 0), rockMat);
      body.position.y = 0.32;
      body.scale.set(1.15, 1.25, 0.95);
      body.castShadow = true;
      figureGroup.add(body);

      const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), coreMat);
      core.position.set(0, 0.34, 0.19);
      figureGroup.add(core);

      for (const sx of [-0.29, 0.29]) {
        const fist = new THREE.Mesh(new THREE.DodecahedronGeometry(0.13, 0), rockMat);
        fist.position.set(sx, 0.28, 0.1);
        fist.castShadow = true;
        figureGroup.add(fist);
      }

      const head = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.18, 0.2), rockMat);
      head.position.y = 0.66;
      head.castShadow = true;
      figureGroup.add(head);

      if (isBossCavern) {
        const crown = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.18, 5), coreMat);
        crown.position.y = 0.82;
        figureGroup.add(crown);
      }
    }
  } else if (unitClass === 'harpy_specter') {
    const isSpecter = monsterSubclass === 'espectro_sombrio';
    const isBossHarpy = monsterSubclass === 'chefe_floresta';
    if (isBossHarpy) {
      figureGroup.scale.setScalar(1.22);
    }
    if (isSpecter) {
      const ghostMat = new THREE.MeshStandardMaterial({
        color: 0x7e22ce,
        emissive: 0x6b21a8,
        emissiveIntensity: 0.85,
        transparent: true,
        opacity: 0.82,
        roughness: 0.3,
      });
      const shroud = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.62, 10), ghostMat);
      shroud.position.y = 0.42;
      figureGroup.add(shroud);

      const cowl = new THREE.Mesh(new THREE.SphereGeometry(0.12, 10, 8), ghostMat);
      cowl.position.y = 0.72;
      figureGroup.add(cowl);

      for (const sx of [-0.2, 0.2]) {
        const claw = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.22, 5), ghostMat);
        claw.position.set(sx, 0.52, 0.14);
        claw.rotation.x = 1.0;
        figureGroup.add(claw);
      }
    } else {
      const featherMat = new THREE.MeshStandardMaterial({
        color: isBossHarpy
          ? 0x0d9488
          : monsterSubclass === 'harpia_vento_gelido'
            ? 0x38bdf8
            : monsterSubclass === 'harpia_voraz'
              ? 0x475569
              : 0x0284c7,
        roughness: 0.55,
        metalness: 0.18,
      });
      const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.38, 8), featherMat);
      torso.position.y = 0.38;
      torso.castShadow = true;
      figureGroup.add(torso);

      const head = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), isBossHarpy ? goldMat : steelMat);
      head.position.y = 0.64;
      figureGroup.add(head);

      if (isBossHarpy) {
        const crest = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.18, 5), goldMat);
        crest.position.y = 0.78;
        figureGroup.add(crest);
      }

      for (const sx of [-1, 1]) {
        const wing = new THREE.Mesh(
          new THREE.BoxGeometry(isBossHarpy ? 0.46 : 0.36, 0.18, 0.04),
          featherMat,
        );
        wing.position.set(sx * (isBossHarpy ? 0.28 : 0.24), 0.48, -0.06);
        wing.rotation.z = sx * 0.42;
        wing.castShadow = true;
        figureGroup.add(wing);
      }
    }
  } else if (unitClass === 'serpent') {
    const scaleMat = new THREE.MeshStandardMaterial({
      color: 0x854d0e,
      roughness: 0.48,
      metalness: 0.22,
    });
    const bellyMat = new THREE.MeshStandardMaterial({
      color: 0x4ade80,
      emissive: 0x16a34a,
      emissiveIntensity: 0.35,
      roughness: 0.4,
    });
    const coilBase = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.08, 8, 18), scaleMat);
    coilBase.rotation.x = Math.PI / 2;
    coilBase.position.y = 0.09;
    coilBase.castShadow = true;
    figureGroup.add(coilBase);

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 0.38, 8), scaleMat);
    neck.position.set(0, 0.28, 0.08);
    neck.rotation.x = 0.22;
    neck.castShadow = true;
    figureGroup.add(neck);

    const hood = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.06), bellyMat);
    hood.position.set(0, 0.42, 0.12);
    figureGroup.add(hood);

    const head = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.22, 6), scaleMat);
    head.rotation.x = Math.PI / 2;
    head.position.set(0, 0.49, 0.2);
    head.castShadow = true;
    figureGroup.add(head);
  } else if (unitClass === 'wolf') {
    const isBossWolf = monsterSubclass === 'chefe_nevasca';
    const isFrost = monsterSubclass === 'lobo_nevasca' || isBossWolf;
    if (isBossWolf) {
      figureGroup.scale.setScalar(1.26);
    }
    const furMat = new THREE.MeshStandardMaterial({
      color: isFrost ? 0xbae6fd : 0x57534e,
      emissive: isBossWolf ? 0x0284c7 : 0x000000,
      emissiveIntensity: isBossWolf ? 0.32 : 0,
      roughness: 0.72,
      metalness: 0.1,
    });
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.22, 0.52), furMat);
    body.position.set(0, 0.24, 0);
    body.castShadow = true;
    figureGroup.add(body);

    const mane = new THREE.Mesh(new THREE.DodecahedronGeometry(0.17, 0), furMat);
    mane.position.set(0, 0.32, 0.2);
    mane.castShadow = true;
    figureGroup.add(mane);

    const snout = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.2, 6), furMat);
    snout.rotation.x = Math.PI / 2;
    snout.position.set(0, 0.32, 0.36);
    figureGroup.add(snout);

    for (const sx of [-0.07, 0.07]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.12, 4), furMat);
      ear.position.set(sx, 0.46, 0.2);
      figureGroup.add(ear);
    }
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.24, 6), furMat);
    tail.rotation.x = -0.8;
    tail.position.set(0, 0.28, -0.32);
    figureGroup.add(tail);
  } else if (unitClass === 'salamander') {
    const scaleMat = new THREE.MeshStandardMaterial({
      color: 0xc2410c,
      emissive: 0x7c2d12,
      emissiveIntensity: 0.3,
      roughness: 0.55,
      metalness: 0.15,
    });
    const emberMat = new THREE.MeshStandardMaterial({
      color: 0xfde047,
      emissive: 0xf97316,
      emissiveIntensity: 1.0,
      roughness: 0.2,
    });
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.52, 8), scaleMat);
    body.rotation.x = Math.PI / 2;
    body.position.set(0, 0.16, 0);
    body.castShadow = true;
    figureGroup.add(body);

    const head = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.22, 6), scaleMat);
    head.rotation.x = Math.PI / 2;
    head.position.set(0, 0.24, 0.32);
    figureGroup.add(head);

    for (let i = 0; i < 3; i++) {
      const spike = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.13, 4), emberMat);
      spike.position.set(0, 0.3, -0.14 + i * 0.14);
      figureGroup.add(spike);
    }
    const tailOrb = new THREE.Mesh(new THREE.OctahedronGeometry(0.07, 0), emberMat);
    tailOrb.position.set(0, 0.18, -0.32);
    figureGroup.add(tailOrb);
  } else if (unitClass === 'nomad') {
    const coatMat = new THREE.MeshStandardMaterial({
      color: 0x475569,
      roughness: 0.8,
      metalness: 0.08,
    });
    const furTrimMat = new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      roughness: 0.9,
      metalness: 0.02,
    });
    const cloak = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.54, 10), coatMat);
    cloak.position.y = 0.27;
    cloak.castShadow = true;
    figureGroup.add(cloak);

    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.04, 6, 12), furTrimMat);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 0.48;
    figureGroup.add(collar);

    const hood = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.22, 8), coatMat);
    hood.position.y = 0.58;
    figureGroup.add(hood);

    const crossbow = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.04, 0.05), woodMat);
    crossbow.position.set(0.16, 0.36, 0.22);
    figureGroup.add(crossbow);
  } else {
    // Slime variants
    const slimeColor =
      monsterSubclass === 'slime_cauterizante'
        ? 0xf97316
        : monsterSubclass === 'slime_criogenico'
          ? 0x38bdf8
          : 0x22c55e;
    const slimeMat = new THREE.MeshStandardMaterial({
      color: slimeColor,
      emissive: slimeColor,
      emissiveIntensity: 0.35,
      transparent: true,
      opacity: 0.86,
      roughness: 0.18,
      metalness: 0.05,
    });
    const coreMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: slimeColor,
      emissiveIntensity: 0.9,
      roughness: 0.2,
    });

    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.3, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.6),
      slimeMat,
    );
    dome.scale.set(1.05, 1.35, 1.05);
    dome.position.y = 0.02;
    dome.castShadow = true;
    figureGroup.add(dome);

    const nucleus = new THREE.Mesh(new THREE.DodecahedronGeometry(0.12, 0), coreMat);
    nucleus.position.set(0, 0.2, 0);
    figureGroup.add(nucleus);

    for (const [bx, bz] of [
      [-0.16, 0.14],
      [0.18, -0.1],
    ] as const) {
      const bubble = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), slimeMat);
      bubble.position.set(bx, 0.07, bz);
      figureGroup.add(bubble);
    }
  }

  root.add(figureGroup);

  // Status Indicator Nodes (toggled dynamically per frame)
  const bulwarkRing = new THREE.Mesh(
    new THREE.RingGeometry(0.41, 0.47, 28),
    new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    }),
  );
  bulwarkRing.rotation.x = -Math.PI / 2;
  bulwarkRing.position.y = 0.035;
  bulwarkRing.name = 'status_bulwark';
  bulwarkRing.visible = false;
  root.add(bulwarkRing);

  const blessedRing = new THREE.Mesh(
    new THREE.RingGeometry(0.36, 0.4, 24),
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    }),
  );
  blessedRing.rotation.x = -Math.PI / 2;
  blessedRing.position.y = 0.04;
  blessedRing.name = 'status_blessed';
  blessedRing.visible = false;
  root.add(blessedRing);

  const markDiamond = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.11, 0),
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xd97706,
      emissiveIntensity: 1.0,
      roughness: 0.2,
    }),
  );
  markDiamond.position.y = 1.08;
  markDiamond.name = 'status_marked';
  markDiamond.visible = false;
  root.add(markDiamond);

  return root;
}
