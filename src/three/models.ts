import * as THREE from 'three';
import { AptitudeId, MonsterSubclassId, Team, UnitClassId, UnitLoadout } from '../game/types';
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

export function buildUnitTokenMesh(
  unitClass: UnitClassId,
  team: Team,
  textures: ProceduralTextures,
  monsterSubclass?: MonsterSubclassId,
  aptitude?: AptitudeId,
  loadout?: UnitLoadout,
): THREE.Group {
  const root = new THREE.Group();

  const teamColor = team === 'blue' ? 0x3b82f6 : 0xef4444;
  const teamEmissive = team === 'blue' ? 0x1d4ed8 : 0xb91c1c;

  // Ground contact shadow plane
  const shadowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(0.95, 0.95),
    new THREE.MeshBasicMaterial({
      map: textures.contactShadow,
      transparent: true,
      depthWrite: false,
      opacity: 0.55,
    }),
  );
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = 0.015;
  root.add(shadowPlane);

  // Weighted chamfered token pedestal via LatheGeometry
  const basePts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.39, 0.0),
    new THREE.Vector2(0.39, 0.05),
    new THREE.Vector2(0.34, 0.12),
    new THREE.Vector2(0.31, 0.14),
    new THREE.Vector2(0.0, 0.14),
  ];
  const baseGeo = new THREE.LatheGeometry(basePts, 24);
  const baseMat = new THREE.MeshStandardMaterial({
    color: 0x1c1917,
    roughness: 0.45,
    metalness: 0.6,
  });
  const baseMesh = new THREE.Mesh(baseGeo, baseMat);
  baseMesh.castShadow = true;
  baseMesh.receiveShadow = true;
  root.add(baseMesh);

  // Team identity glowing ring embedded on pedestal
  const rimMat = new THREE.MeshStandardMaterial({
    color: teamColor,
    emissive: teamEmissive,
    emissiveIntensity: 0.75,
    roughness: 0.25,
    metalness: 0.4,
  });
  const rimMesh = new THREE.Mesh(new THREE.TorusGeometry(0.355, 0.028, 10, 28), rimMat);
  rimMesh.rotation.x = Math.PI / 2;
  rimMesh.position.y = 0.07;
  root.add(rimMesh);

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
  const armorMat = new THREE.MeshStandardMaterial({
    color: team === 'blue' ? 0x2563eb : 0xdc2626,
    roughness: 0.48,
    metalness: 0.35,
  });

  if (unitClass === 'combatant') {
    const effAptitude: AptitudeId = aptitude ?? 'vanguard';
    const armorId = loadout?.armor ?? 'studded_leather';
    const mainHand = loadout?.mainHand ?? 'short_sword';
    const offHand = loadout?.offHand ?? 'none';

    const robeMat = new THREE.MeshStandardMaterial({
      color:
        team === 'blue'
          ? effAptitude === 'priest'
            ? 0x4338ca
            : 0x1d4ed8
          : effAptitude === 'priest'
            ? 0x881337
            : 0x991b1b,
      roughness: 0.68,
      metalness: 0.14,
    });

    // 1. Torso & Pauldrons based on armor weight / robe
    if (armorId === 'tunic_apprentice') {
      const robe = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.24, 0.52, 12), robeMat);
      robe.position.y = 0.26;
      robe.castShadow = true;
      figureGroup.add(robe);

      const stole = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.038, 8, 16), goldMat);
      stole.rotation.x = Math.PI / 2;
      stole.position.y = 0.48;
      figureGroup.add(stole);
    } else if (armorId === 'scout_garb') {
      const cloak = new THREE.Mesh(new THREE.ConeGeometry(0.21, 0.52, 12), robeMat);
      cloak.position.y = 0.26;
      cloak.castShadow = true;
      figureGroup.add(cloak);

      const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, 0.26, 10), leatherMat);
      chest.position.y = 0.34;
      figureGroup.add(chest);
    } else {
      const isHeavy = armorId === 'chainmail' || armorId === 'bronze_plate';
      const torsoMat =
        armorId === 'bronze_plate'
          ? new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.35, metalness: 0.78 })
          : armorMat;
      const torso = new THREE.Mesh(
        new THREE.CylinderGeometry(isHeavy ? 0.19 : 0.16, isHeavy ? 0.23 : 0.2, 0.45, 8),
        torsoMat,
      );
      torso.position.y = 0.225;
      torso.castShadow = true;
      figureGroup.add(torso);

      const pauldronMat = armorId === 'bronze_plate' ? goldMat : isHeavy ? steelMat : leatherMat;
      for (const sx of [-0.21, 0.21]) {
        const pauldron = new THREE.Mesh(new THREE.SphereGeometry(isHeavy ? 0.11 : 0.085, 10, 8), pauldronMat);
        pauldron.position.set(sx, 0.41, 0);
        pauldron.scale.set(1.1, 0.75, 1.0);
        pauldron.castShadow = true;
        figureGroup.add(pauldron);
      }
    }

    // 2. Head & Silhouette Headgear by Aptitude
    if (effAptitude === 'sorcerer') {
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.105, 10, 8), steelMat);
      head.position.y = 0.56;
      head.castShadow = true;
      figureGroup.add(head);

      const hatBrim = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.025, 14), robeMat);
      hatBrim.position.y = 0.63;
      hatBrim.castShadow = true;
      figureGroup.add(hatBrim);

      const hatCone = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.3, 12), robeMat);
      hatCone.position.set(0, 0.77, -0.02);
      hatCone.rotation.x = -0.14;
      hatCone.castShadow = true;
      figureGroup.add(hatCone);
    } else if (effAptitude === 'priest') {
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), steelMat);
      head.position.y = 0.57;
      head.castShadow = true;
      figureGroup.add(head);

      const halo = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.018, 8, 20), goldMat);
      halo.position.set(0, 0.62, -0.1);
      figureGroup.add(halo);
    } else if (effAptitude === 'scout') {
      const hood = new THREE.Mesh(new THREE.ConeGeometry(0.145, 0.25, 10), robeMat);
      hood.position.y = 0.58;
      hood.castShadow = true;
      figureGroup.add(hood);
    } else {
      const helm = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.13, 0.22, 8), steelMat);
      helm.position.y = 0.56;
      helm.castShadow = true;
      figureGroup.add(helm);

      const crest = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.13, 0.22), goldMat);
      crest.position.set(0, 0.67, -0.02);
      figureGroup.add(crest);
    }

    // Quiver on back if ranged bow/crossbow
    if (mainHand === 'recurve_bow' || mainHand === 'heavy_crossbow') {
      const quiver = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.04, 0.28, 8), leatherMat);
      quiver.position.set(-0.08, 0.42, -0.16);
      quiver.rotation.z = -0.35;
      figureGroup.add(quiver);
    }

    // 3. Main-Hand Weapon Mesh (Right side x = +0.23)
    const buildMainWeapon = () => {
      if (mainHand === 'steel_dagger' || mainHand === 'venom_stiletto') {
        const g = new THREE.Group();
        g.position.set(0.22, 0.34, 0.1);
        g.rotation.x = 0.55;
        const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.1, 8), goldMat);
        g.add(hilt);
        const bladeMat =
          mainHand === 'venom_stiletto'
            ? new THREE.MeshStandardMaterial({
                color: 0x4ade80,
                emissive: 0x16a34a,
                emissiveIntensity: 0.45,
                roughness: 0.25,
                metalness: 0.75,
              })
            : steelMat;
        const blade = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.26, 4), bladeMat);
        blade.position.y = 0.18;
        blade.castShadow = true;
        g.add(blade);
        return g;
      }
      if (mainHand === 'steel_greatsword' || mainHand === 'executioner_blade') {
        const g = new THREE.Group();
        g.position.set(0.24, 0.38, 0.06);
        g.rotation.x = 0.42;
        g.rotation.z = -0.18;
        const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.2, 8), leatherMat);
        g.add(hilt);
        const guard = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.04, 0.045), goldMat);
        guard.position.y = 0.1;
        g.add(guard);
        const bladeMat =
          mainHand === 'executioner_blade'
            ? new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.25, metalness: 0.92 })
            : steelMat;
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.66, 0.025), bladeMat);
        blade.position.y = 0.44;
        blade.castShadow = true;
        g.add(blade);
        return g;
      }
      if (mainHand === 'war_axe' || mainHand === 'morningstar' || mainHand === 'war_hammer') {
        const g = new THREE.Group();
        g.position.set(0.24, 0.36, 0.08);
        g.rotation.x = 0.35;
        const isTwoHandHammer = mainHand === 'war_hammer';
        const haft = new THREE.Mesh(
          new THREE.CylinderGeometry(0.022, 0.022, isTwoHandHammer ? 0.68 : 0.46, 8),
          woodMat,
        );
        haft.position.y = isTwoHandHammer ? 0.24 : 0.16;
        g.add(haft);
        if (mainHand === 'morningstar') {
          const head = new THREE.Mesh(new THREE.DodecahedronGeometry(0.085, 0), steelMat);
          head.position.y = 0.4;
          head.castShadow = true;
          g.add(head);
        } else if (isTwoHandHammer) {
          const hammerHead = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.26), steelMat);
          hammerHead.position.y = 0.56;
          hammerHead.castShadow = true;
          g.add(hammerHead);
        } else {
          const axeHead = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.18, 0.18), steelMat);
          axeHead.position.set(0, 0.36, 0.07);
          axeHead.castShadow = true;
          g.add(axeHead);
        }
        return g;
      }
      if (mainHand === 'recurve_bow') {
        const g = new THREE.Group();
        const bowCurve = new THREE.CatmullRomCurve3([
          new THREE.Vector3(0.18, 0.14, 0.14),
          new THREE.Vector3(0.22, 0.36, 0.26),
          new THREE.Vector3(0.18, 0.6, 0.14),
        ]);
        const bowMesh = new THREE.Mesh(
          new THREE.TubeGeometry(bowCurve, 14, 0.022, 6, false),
          woodMat,
        );
        bowMesh.castShadow = true;
        g.add(bowMesh);
        const arrow = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.36, 6), steelMat);
        arrow.rotation.x = Math.PI / 2;
        arrow.position.set(0.2, 0.37, 0.24);
        g.add(arrow);
        return g;
      }
      if (mainHand === 'heavy_crossbow') {
        const g = new THREE.Group();
        g.position.set(0.2, 0.36, 0.16);
        const stock = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.06, 0.4), woodMat);
        g.add(stock);
        const prod = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.035, 0.045), steelMat);
        prod.position.z = 0.16;
        g.add(prod);
        return g;
      }
      if (mainHand === 'flintlock_pistol') {
        const g = new THREE.Group();
        g.position.set(0.22, 0.36, 0.16);
        const grip = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.11, 0.06), woodMat);
        grip.rotation.x = 0.3;
        g.add(grip);
        const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.024, 0.26, 8), steelMat);
        barrel.rotation.x = Math.PI / 2;
        barrel.position.set(0, 0.04, 0.12);
        g.add(barrel);
        return g;
      }
      if (
        mainHand === 'elemental_wand' ||
        mainHand === 'arcane_staff' ||
        mainHand === 'storm_staff' ||
        mainHand === 'sacred_relic' ||
        mainHand === 'profane_symbol'
      ) {
        const g = new THREE.Group();
        const isShort = mainHand === 'elemental_wand';
        const isProfane = mainHand === 'profane_symbol';
        const isSacred = mainHand === 'sacred_relic';
        const shaftMat = isSacred ? goldMat : isProfane ? steelMat : woodMat;
        const shaftLen = isShort ? 0.36 : 0.72;
        const shaft = new THREE.Mesh(
          new THREE.CylinderGeometry(0.018, 0.024, shaftLen, 8),
          shaftMat,
        );
        shaft.position.set(0.22, isShort ? 0.32 : 0.36, 0.12);
        shaft.rotation.x = isShort ? 0.45 : 0;
        shaft.castShadow = true;
        g.add(shaft);

        const crystalColor = isSacred
          ? 0xfde047
          : isProfane
            ? 0xc084fc
            : mainHand === 'storm_staff'
              ? 0x38bdf8
              : 0xfb923c;
        const crystalEmissive = isSacred
          ? 0xd97706
          : isProfane
            ? 0x7e22ce
            : mainHand === 'storm_staff'
              ? 0x0284c7
              : 0xea580c;
        const crystalMat = new THREE.MeshStandardMaterial({
          color: crystalColor,
          emissive: crystalEmissive,
          emissiveIntensity: 1.15,
          roughness: 0.15,
          metalness: 0.2,
        });
        const orb = new THREE.Mesh(new THREE.OctahedronGeometry(isShort ? 0.055 : 0.082, 0), crystalMat);
        orb.position.set(0.22, isShort ? 0.49 : 0.76, isShort ? 0.22 : 0.12);
        orb.name = 'cleric_orb';
        g.add(orb);
        return g;
      }

      // Default 1H Sword (short_sword / bastard_sword)
      const swordGroup = new THREE.Group();
      swordGroup.position.set(0.24, 0.38, 0.08);
      swordGroup.rotation.x = 0.35;
      const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.14, 8), goldMat);
      swordGroup.add(hilt);
      const guard = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.035, 0.04), goldMat);
      guard.position.y = 0.07;
      swordGroup.add(guard);
      const bladeLen = mainHand === 'bastard_sword' ? 0.56 : 0.46;
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.06, bladeLen, 0.02), steelMat);
      blade.position.y = 0.09 + bladeLen / 2;
      blade.castShadow = true;
      swordGroup.add(blade);
      return swordGroup;
    };

    figureGroup.add(buildMainWeapon());

    // 4. Off-hand Mesh (Left side x = -0.22)
    if (offHand === 'wooden_shield' || offHand === 'tower_shield' || offHand === 'buckler') {
      const shieldGroup = new THREE.Group();
      shieldGroup.position.set(-0.22, 0.32, 0.16);
      shieldGroup.rotation.y = -0.35;
      if (offHand === 'buckler') {
        const buckler = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.04, 14), goldMat);
        buckler.rotation.x = Math.PI / 2;
        buckler.castShadow = true;
        shieldGroup.add(buckler);
      } else if (offHand === 'tower_shield') {
        const towerBody = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.46, 0.065), steelMat);
        towerBody.castShadow = true;
        shieldGroup.add(towerBody);
        const towerCross = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.44, 0.075), goldMat);
        shieldGroup.add(towerCross);
      } else {
        const shieldBody = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.36, 0.06), woodMat);
        shieldBody.castShadow = true;
        shieldGroup.add(shieldBody);
        const shieldBoss = new THREE.Mesh(new THREE.OctahedronGeometry(0.05, 0), goldMat);
        shieldBoss.position.z = 0.04;
        shieldGroup.add(shieldBoss);
      }
      figureGroup.add(shieldGroup);
    } else if (offHand === 'mystic_tome' || offHand === 'profane_censer') {
      if (offHand === 'mystic_tome') {
        const tome = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.2, 0.05), goldMat);
        tome.position.set(-0.22, 0.35, 0.14);
        tome.rotation.set(0.35, 0.4, 0);
        figureGroup.add(tome);
      } else {
        const censerMat = new THREE.MeshStandardMaterial({
          color: 0xc084fc,
          emissive: 0x7e22ce,
          emissiveIntensity: 0.9,
          roughness: 0.25,
        });
        const censer = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 8), censerMat);
        censer.position.set(-0.22, 0.3, 0.14);
        figureGroup.add(censer);
      }
    } else if (offHand !== 'none') {
      // Secondary 1H dual-wield weapon (parrying_dagger / offhand_sword / offhand_axe / offhand_pistol / offhand_wand)
      const offGroup = new THREE.Group();
      offGroup.position.set(-0.23, 0.36, 0.1);
      offGroup.rotation.x = 0.42;
      if (offHand === 'offhand_pistol') {
        const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.24, 8), steelMat);
        barrel.rotation.x = Math.PI / 2;
        offGroup.add(barrel);
      } else if (offHand === 'offhand_wand') {
        const wand = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.018, 0.32, 6), woodMat);
        wand.position.y = 0.14;
        offGroup.add(wand);
        const tip = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.045, 0),
          new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 1.0 }),
        );
        tip.position.y = 0.31;
        offGroup.add(tip);
      } else if (offHand === 'offhand_axe') {
        const haft = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.36, 6), woodMat);
        haft.position.y = 0.14;
        offGroup.add(haft);
        const axe = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.14, 0.14), steelMat);
        axe.position.set(0, 0.28, 0.05);
        offGroup.add(axe);
      } else {
        const len = offHand === 'offhand_sword' ? 0.4 : 0.24;
        const blade = new THREE.Mesh(new THREE.BoxGeometry(0.045, len, 0.018), steelMat);
        blade.position.y = len / 2 + 0.04;
        offGroup.add(blade);
      }
      figureGroup.add(offGroup);
    }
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
