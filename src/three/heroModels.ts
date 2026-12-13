import * as THREE from 'three';
import { ARMORS, MAIN_HAND_WEAPONS, OFF_HAND_ITEMS } from '../game/equipment';
import {
  ElementType,
  HelmetId,
  ProfessionId,
  Team,
  UnitLoadout,
} from '../game/types';
import { ProceduralTextures } from './textures';

interface ProfessionPalette {
  primary: number;
  secondary: number;
  accent: number;
  cape: number;
  leather: number;
  hair: number;
  skin: number;
  eye: number;
  metalTint: number;
}

const PROFESSION_PALETTES: Record<ProfessionId, ProfessionPalette> = {
  swordsman: {
    primary: 0x1d4ed8,
    secondary: 0xe2e8f0,
    accent: 0xf59e0b,
    cape: 0xb91c1c,
    leather: 0x5c3a21,
    hair: 0x6b3e26,
    skin: 0xf1c29b,
    eye: 0x1e3a8a,
    metalTint: 0xdbeafe,
  },
  mage: {
    primary: 0x312e81,
    secondary: 0x4f46e5,
    accent: 0xfbbf24,
    cape: 0x1e1b4b,
    leather: 0x4c1d95,
    hair: 0xcbd5e1,
    skin: 0xf5cfb0,
    eye: 0x38bdf8,
    metalTint: 0xfde68a,
  },
  acolyte: {
    primary: 0xf8fafc,
    secondary: 0x38bdf8,
    accent: 0xf59e0b,
    cape: 0xe0f2fe,
    leather: 0x92400e,
    hair: 0xeab308,
    skin: 0xf5cfb0,
    eye: 0x0284c7,
    metalTint: 0xfef08a,
  },
  archer: {
    primary: 0x166534,
    secondary: 0x4d7c0f,
    accent: 0xd97706,
    cape: 0x14532d,
    leather: 0x713f12,
    hair: 0x9a3412,
    skin: 0xeec099,
    eye: 0x15803d,
    metalTint: 0xd6d3d1,
  },
  thief: {
    primary: 0x1f2937,
    secondary: 0x581c87,
    accent: 0xc084fc,
    cape: 0x991b1b,
    leather: 0x292524,
    hair: 0x111827,
    skin: 0xe7b68e,
    eye: 0xa855f7,
    metalTint: 0x94a3b8,
  },
  merchant: {
    primary: 0x9f1239,
    secondary: 0xb45309,
    accent: 0xfbbf24,
    cape: 0x7c2d12,
    leather: 0x6b3e1f,
    hair: 0x78350f,
    skin: 0xebb98f,
    eye: 0x451a03,
    metalTint: 0xfcd34d,
  },
  taekwon: {
    primary: 0xf1f5f9,
    secondary: 0xb91c1c,
    accent: 0xf59e0b,
    cape: 0xdc2626,
    leather: 0x1e293b,
    hair: 0x0f172a,
    skin: 0xebb88c,
    eye: 0x1e293b,
    metalTint: 0xe2e8f0,
  },
  gunslinger: {
    primary: 0x27272a,
    secondary: 0x78350f,
    accent: 0xd97706,
    cape: 0x3f3f46,
    leather: 0x451a03,
    hair: 0x475569,
    skin: 0xedb990,
    eye: 0xd97706,
    metalTint: 0xcbd5e1,
  },
};

function getElementVisual(element?: ElementType): {
  color: number;
  emissive: number;
  intensity: number;
} | null {
  if (!element || element === 'Neutro') return null;
  switch (element) {
    case 'Fogo':
      return { color: 0xfb923c, emissive: 0xea580c, intensity: 0.72 };
    case 'Água':
      return { color: 0x7dd3fc, emissive: 0x0284c7, intensity: 0.65 };
    case 'Terra':
      return { color: 0xf59e0b, emissive: 0x92400e, intensity: 0.52 };
    case 'Vento':
      return { color: 0x6ee7b7, emissive: 0x059669, intensity: 0.66 };
    case 'Sagrado':
      return { color: 0xfef08a, emissive: 0xd97706, intensity: 0.72 };
    case 'Sombrio':
      return { color: 0xc084fc, emissive: 0x7e22ce, intensity: 0.72 };
    default:
      return null;
  }
}

function setShadow(mesh: THREE.Mesh, cast = true, receive = true): THREE.Mesh {
  mesh.castShadow = cast;
  mesh.receiveShadow = receive;
  return mesh;
}

/**
 * Builds an upgraded stylized chibi-tactical RPG hero miniature inside `figureGroup`.
 * Pedestal top sits at local y = 0. Total figure height ~ 0.80 - 0.94.
 * Forward direction is +Z.
 */
export function buildHeroTokenFigure(
  figureGroup: THREE.Group,
  team: Team,
  profession: ProfessionId | undefined,
  loadout: UnitLoadout | undefined,
  _textures: ProceduralTextures,
  tempImbueElement?: ElementType,
): void {
  const effProf: ProfessionId = profession ?? 'swordsman';
  const pal = PROFESSION_PALETTES[effProf];
  const armorId = loadout?.armor ?? 'riveted_chainmail';
  const mainHand = loadout?.mainHand ?? 'gladius_militar';
  const offHand = loadout?.offHand ?? 'none';
  const helmetId: HelmetId = loadout?.helmet ?? 'none';

  const armorDef = ARMORS[armorId];
  const mainDef = MAIN_HAND_WEAPONS[mainHand];
  const offDef = OFF_HAND_ITEMS[offHand];
  const armorTier = armorDef?.armorTier ?? 'medium';
  const mainCat = mainDef?.weaponCategory ?? 'sword_1h';

  const mainRefine = loadout?.mainHandRefine ?? 0;
  const armorRefine = loadout?.armorRefine ?? 0;
  const isRareOrEpicWeapon =
    loadout?.mainHandRarity === 'rare' || loadout?.mainHandRarity === 'epic';
  const isRareOrEpicArmor =
    loadout?.armorRarity === 'rare' || loadout?.armorRarity === 'epic';

  const activeElement: ElementType | undefined =
    tempImbueElement && tempImbueElement !== 'Neutro'
      ? tempImbueElement
      : loadout?.imbuedElement && loadout.imbuedElement !== 'Neutro'
        ? loadout.imbuedElement
        : mainDef?.innateElement;

  const teamAccentHex = team === 'blue' ? 0x3b82f6 : 0xef4444;
  const teamGlowHex = team === 'blue' ? 0x1d4ed8 : 0xb91c1c;

  // --- Shared PBR Material Palette (distinct roughness >= 0.25 contrast) ---
  const skinMat = new THREE.MeshStandardMaterial({
    color: pal.skin,
    roughness: 0.62,
    metalness: 0.02,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: pal.hair,
    roughness: 0.78,
    metalness: 0.06,
  });
  const clothPrimaryMat = new THREE.MeshStandardMaterial({
    color: team === 'red' ? new THREE.Color(pal.primary).lerp(new THREE.Color(0x991b1b), 0.32) : pal.primary,
    roughness: 0.84,
    metalness: 0.04,
  });
  const clothSecondaryMat = new THREE.MeshStandardMaterial({
    color: pal.secondary,
    roughness: 0.82,
    metalness: 0.06,
  });
  const capeMat = new THREE.MeshStandardMaterial({
    color: team === 'red' ? new THREE.Color(pal.cape).lerp(new THREE.Color(0x991b1b), 0.45) : pal.cape,
    roughness: 0.86,
    metalness: 0.03,
    side: THREE.DoubleSide,
  });
  const teamTrimMat = new THREE.MeshStandardMaterial({
    color: teamAccentHex,
    emissive: teamGlowHex,
    emissiveIntensity: 0.28,
    roughness: 0.45,
    metalness: 0.35,
  });
  const leatherMat = new THREE.MeshStandardMaterial({
    color: pal.leather,
    roughness: 0.76,
    metalness: 0.08,
  });
  const bootMat = new THREE.MeshStandardMaterial({
    color: effProf === 'taekwon' ? 0xf8fafc : 0x2c1d12,
    roughness: 0.72,
    metalness: 0.12,
  });
  const woodMat = new THREE.MeshStandardMaterial({
    color: 0x854d0e,
    roughness: 0.74,
    metalness: 0.08,
  });
  const steelMat = new THREE.MeshStandardMaterial({
    color: armorId === 'iron_thorns_armor' ? 0x475569 : pal.metalTint,
    emissive: armorRefine >= 6 ? 0x1e3a8a : 0x000000,
    emissiveIntensity: armorRefine >= 6 ? 0.16 : 0,
    roughness: 0.24,
    metalness: 0.88,
  });
  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.32,
    metalness: 0.84,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: isRareOrEpicArmor || isRareOrEpicWeapon ? 0xfcd34d : pal.accent,
    emissive: isRareOrEpicArmor || isRareOrEpicWeapon ? 0x92400e : 0x000000,
    emissiveIntensity: isRareOrEpicArmor || isRareOrEpicWeapon ? 0.22 : 0,
    roughness: 0.22,
    metalness: 0.9,
  });
  const eyeMat = new THREE.MeshStandardMaterial({
    color: 0x0f172a,
    roughness: 0.15,
    metalness: 0.1,
  });
  const eyeGlintMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xffffff,
    emissiveIntensity: 0.5,
    roughness: 0.1,
  });

  // =========================================================================
  // 1. LOWER BODY: Grounded Boots, Legs & Skirt/Robe Base (y = 0.0 -> 0.27)
  // =========================================================================
  const lowerGroup = new THREE.Group();
  lowerGroup.name = 'token_lower_body';
  figureGroup.add(lowerGroup);

  const legConfigs = [
    { x: -0.078, z: 0.022, rotY: 0.12 },
    { x: 0.078, z: -0.02, rotY: -0.1 },
  ];

  for (const leg of legConfigs) {
    const legG = new THREE.Group();
    legG.position.set(leg.x, 0, leg.z);
    legG.rotation.y = leg.rotY;

    // Boot sole
    const sole = setShadow(
      new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.028, 0.135), darkMetalMat),
    );
    sole.position.set(0, 0.014, 0.014);
    legG.add(sole);

    // Boot upper + rounded toe
    const bootUpper = setShadow(
      new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.048, 0.09, 10), bootMat),
    );
    bootUpper.position.set(0, 0.068, 0);
    legG.add(bootUpper);

    const toe = setShadow(
      new THREE.Mesh(new THREE.SphereGeometry(0.043, 8, 8), bootMat),
    );
    toe.scale.set(0.95, 0.62, 1.15);
    toe.position.set(0, 0.045, 0.045);
    legG.add(toe);

    // Boot cuff or heavy armored greave
    const shinMat = armorTier === 'heavy' ? steelMat : leatherMat;
    const shin = setShadow(
      new THREE.Mesh(new THREE.CylinderGeometry(0.049, 0.045, 0.085, 10), shinMat),
    );
    shin.position.set(0, 0.13, 0);
    legG.add(shin);

    if (armorTier === 'heavy') {
      const kneeGuard = setShadow(
        new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 6), goldMat),
      );
      kneeGuard.position.set(0, 0.17, 0.036);
      legG.add(kneeGuard);
    }

    // Thigh / trousers
    const thigh = setShadow(
      new THREE.Mesh(new THREE.CylinderGeometry(0.056, 0.048, 0.11, 10), clothSecondaryMat),
    );
    thigh.position.set(0, 0.215, 0);
    legG.add(thigh);

    lowerGroup.add(legG);
  }

  // Pelvis / Skirt / Robe lower drapery
  if (armorTier === 'mystic' || effProf === 'mage' || effProf === 'acolyte') {
    // Sculpted flared robe skirt with hem trim
    const robePts = [
      new THREE.Vector2(0.21, 0.035),
      new THREE.Vector2(0.195, 0.09),
      new THREE.Vector2(0.165, 0.19),
      new THREE.Vector2(0.145, 0.27),
    ];
    const skirt = setShadow(
      new THREE.Mesh(new THREE.LatheGeometry(robePts, 16), clothPrimaryMat),
    );
    lowerGroup.add(skirt);

    const hemTrim = new THREE.Mesh(new THREE.TorusGeometry(0.205, 0.015, 8, 20), goldMat);
    hemTrim.rotation.x = Math.PI / 2;
    hemTrim.position.y = 0.042;
    lowerGroup.add(hemTrim);

    // Front ornamental tabard panel
    const tabard = setShadow(
      new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.22, 0.025), clothSecondaryMat),
    );
    tabard.position.set(0, 0.155, 0.165);
    tabard.rotation.x = -0.14;
    lowerGroup.add(tabard);
  } else {
    const pelvis = setShadow(
      new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.145, 0.09, 12), clothPrimaryMat),
    );
    pelvis.position.y = 0.235;
    lowerGroup.add(pelvis);

    // Armored tassets or tunic front/back skirt flaps
    const flapMat = armorTier === 'heavy' ? steelMat : clothPrimaryMat;
    const frontFlap = setShadow(
      new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.13, 0.028), flapMat),
    );
    frontFlap.position.set(0, 0.17, 0.125);
    frontFlap.rotation.x = -0.14;
    lowerGroup.add(frontFlap);

    const frontFlapTrim = new THREE.Mesh(
      new THREE.BoxGeometry(0.04, 0.115, 0.032),
      teamTrimMat,
    );
    frontFlapTrim.position.set(0, 0.17, 0.127);
    frontFlapTrim.rotation.x = -0.14;
    lowerGroup.add(frontFlapTrim);

    for (const sx of [-0.125, 0.125]) {
      const sideTasset = setShadow(
        new THREE.Mesh(
          new THREE.BoxGeometry(0.032, 0.115, 0.11),
          armorTier === 'heavy' ? steelMat : leatherMat,
        ),
      );
      sideTasset.position.set(sx, 0.18, 0.0);
      sideTasset.rotation.z = sx < 0 ? 0.18 : -0.18;
      lowerGroup.add(sideTasset);
    }
  }

  // =========================================================================
  // 2. UPPER BODY GROUP (Pivoted at waist y = 0.26 for subtle breathing anim)
  // =========================================================================
  const upperBody = new THREE.Group();
  upperBody.name = 'token_upper_body';
  upperBody.position.y = 0.26;
  figureGroup.add(upperBody);

  // Waist belt + buckle + side utility pouch
  const belt = setShadow(
    new THREE.Mesh(new THREE.CylinderGeometry(0.142, 0.145, 0.052, 14), leatherMat),
  );
  belt.position.y = 0.01;
  upperBody.add(belt);

  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.046, 0.03), goldMat);
  buckle.position.set(0, 0.01, 0.136);
  upperBody.add(buckle);

  const beltPouch = setShadow(
    new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.068, 0.062), leatherMat),
  );
  beltPouch.position.set(-0.142, -0.01, 0.04);
  upperBody.add(beltPouch);

  // Sculpted Torso Core by Armor Tier & Profession
  const isHeavy = armorTier === 'heavy';
  const isMystic = armorTier === 'mystic';
  const torsoMainMat =
    isHeavy || armorId === 'iron_plate_armor' || armorId === 'bastion_anti_projectile'
      ? steelMat
      : armorTier === 'medium'
        ? clothPrimaryMat
        : effProf === 'taekwon' || effProf === 'acolyte' || effProf === 'mage'
          ? clothPrimaryMat
          : leatherMat;

  const chestMesh = setShadow(
    new THREE.Mesh(
      new THREE.CylinderGeometry(isHeavy ? 0.175 : 0.152, 0.132, 0.255, 12),
      torsoMainMat,
    ),
  );
  chestMesh.position.y = 0.145;
  chestMesh.scale.set(1.06, 1.0, 0.88);
  upperBody.add(chestMesh);

  // Chest detail overlays
  if (isHeavy) {
    // Raised armored breastplate + gorget + chest emblem
    const breastPlate = setShadow(
      new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.16, 0.08), steelMat),
    );
    breastPlate.position.set(0, 0.17, 0.095);
    upperBody.add(breastPlate);

    const chestCrest = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.042, 0),
      armorId === 'bastion_anti_projectile' ? goldMat : teamTrimMat,
    );
    chestCrest.scale.set(1.0, 1.25, 0.45);
    chestCrest.position.set(0, 0.175, 0.14);
    upperBody.add(chestCrest);

    const gorget = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.024, 8, 16), goldMat);
    gorget.rotation.x = Math.PI / 2;
    gorget.position.y = 0.265;
    upperBody.add(gorget);

    if (armorId === 'iron_thorns_armor') {
      for (const sx of [-0.14, 0.14]) {
        const thorn = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.08, 6), steelMat);
        thorn.position.set(sx, 0.26, 0.04);
        thorn.rotation.z = sx < 0 ? 0.65 : -0.65;
        upperBody.add(thorn);
      }
    }
  } else if (isMystic || effProf === 'mage' || effProf === 'acolyte') {
    // Ceremonial stole + glowing chest jewel + high collar
    const stole = new THREE.Mesh(new THREE.TorusGeometry(0.142, 0.028, 8, 18), goldMat);
    stole.rotation.x = Math.PI / 2;
    stole.position.y = 0.25;
    upperBody.add(stole);

    const brooch = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.036, 0),
      new THREE.MeshStandardMaterial({
        color: effProf === 'acolyte' ? 0xfde047 : 0x38bdf8,
        emissive: effProf === 'acolyte' ? 0xd97706 : 0x0284c7,
        emissiveIntensity: 0.85,
        roughness: 0.15,
        metalness: 0.2,
      }),
    );
    brooch.position.set(0, 0.22, 0.138);
    upperBody.add(brooch);

    const collar = setShadow(
      new THREE.Mesh(
        new THREE.CylinderGeometry(0.135, 0.125, 0.075, 12, 1, true, Math.PI * 0.25, Math.PI * 1.5),
        clothSecondaryMat,
      ),
    );
    collar.position.y = 0.285;
    collar.rotation.y = Math.PI;
    upperBody.add(collar);
  } else if (effProf === 'taekwon') {
    // Crossed martial gi lapels + knotted red sash
    for (const dir of [-1, 1]) {
      const lapel = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.24, 0.03), clothSecondaryMat);
      lapel.position.set(dir * 0.032, 0.145, 0.122);
      lapel.rotation.z = dir * 0.28;
      upperBody.add(lapel);
    }
    const sashKnot = new THREE.Mesh(new THREE.SphereGeometry(0.036, 8, 6), clothSecondaryMat);
    sashKnot.position.set(0.07, 0.01, 0.14);
    upperBody.add(sashKnot);
  } else if (effProf === 'gunslinger') {
    // Open duster coat lapels + brass buttons + diagonal ammo bandolier
    const bandolier = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.27, 0.035), leatherMat);
    bandolier.position.set(0, 0.145, 0.125);
    bandolier.rotation.z = -0.58;
    upperBody.add(bandolier);

    for (let i = -1; i <= 1; i++) {
      const bullet = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.032, 6), goldMat);
      bullet.position.set(i * 0.035, 0.145 + i * 0.045, 0.142);
      bullet.rotation.z = 0.95;
      upperBody.add(bullet);
    }
  } else {
    // Medium / Light adventurer vest + diagonal strap + team crest pin
    const chestVest = setShadow(
      new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.17, 0.06), clothSecondaryMat),
    );
    chestVest.position.set(0, 0.16, 0.095);
    upperBody.add(chestVest);

    const strap = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.25, 0.032), leatherMat);
    strap.position.set(0, 0.145, 0.128);
    strap.rotation.z = 0.52;
    upperBody.add(strap);

    const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.018, 10), teamTrimMat);
    pin.rotation.x = Math.PI / 2;
    pin.position.set(-0.045, 0.205, 0.135);
    upperBody.add(pin);
  }

  // =========================================================================
  // 3. CAPE / SCARF / BACKPACK GROUP (name = 'token_cape' for breeze sway)
  // =========================================================================
  const capeGroup = new THREE.Group();
  capeGroup.name = 'token_cape';
  capeGroup.position.set(0, 0.245, -0.105);
  upperBody.add(capeGroup);

  if (effProf === 'merchant') {
    // Adventurer expedition pack with bedroll & brass lantern
    const pack = setShadow(
      new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.24, 0.13), leatherMat),
    );
    pack.position.set(0, -0.1, -0.065);
    capeGroup.add(pack);

    const bedroll = setShadow(
      new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.24, 10), clothPrimaryMat),
    );
    bedroll.rotation.z = Math.PI / 2;
    bedroll.position.set(0, 0.03, -0.07);
    capeGroup.add(bedroll);

    const buckleL = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.04, 0.02), goldMat);
    buckleL.position.set(-0.06, -0.08, -0.132);
    capeGroup.add(buckleL);
    const buckleR = buckleL.clone();
    buckleR.position.x = 0.06;
    capeGroup.add(buckleR);
  } else if (effProf === 'thief' || effProf === 'taekwon') {
    // Dynamic twin windswept scarf / headband tails
    const scarfCollar = new THREE.Mesh(
      new THREE.TorusGeometry(0.115, 0.026, 8, 16),
      capeMat,
    );
    scarfCollar.rotation.x = Math.PI / 2;
    scarfCollar.position.set(0, 0.02, 0.105);
    capeGroup.add(scarfCollar);

    for (const dir of [-1, 1]) {
      const tail = setShadow(
        new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.28, 0.016), capeMat),
      );
      tail.position.set(dir * 0.045, -0.12, -0.075);
      tail.rotation.set(0.38, 0, dir * 0.18);
      capeGroup.add(tail);
    }
  } else {
    // Flowing sculpted heroic cape with team trim hem
    const capeTop = setShadow(
      new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.055, 0.035), capeMat),
    );
    capeTop.position.set(0, 0, -0.01);
    capeGroup.add(capeTop);

    const capeBody = setShadow(
      new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.21, 0.42, 8, 1, true, Math.PI * 0.72, Math.PI * 0.56), capeMat),
    );
    capeBody.position.set(0, -0.21, 0.05);
    capeBody.rotation.x = 0.18;
    capeGroup.add(capeBody);

    const capeTrim = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.032, 0.022),
      teamTrimMat,
    );
    capeTrim.position.set(0, -0.39, -0.135);
    capeTrim.rotation.x = 0.2;
    capeGroup.add(capeTrim);

    // Mantle clasp pins on front shoulders
    for (const sx of [-0.11, 0.11]) {
      const clasp = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), goldMat);
      clasp.position.set(sx, 0.01, 0.19);
      capeGroup.add(clasp);
    }
  }

  // Quiver with visible feathered arrows on back for bow/crossbow users
  if (mainCat === 'longbow_2h' || mainCat === 'crossbow_1h') {
    const quiverG = new THREE.Group();
    quiverG.position.set(-0.07, 0.16, -0.145);
    quiverG.rotation.z = -0.38;
    const quiverCyl = setShadow(
      new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.034, 0.26, 8), leatherMat),
    );
    quiverG.add(quiverCyl);

    const fletchMat = new THREE.MeshStandardMaterial({
      color: teamAccentHex,
      roughness: 0.75,
    });
    for (let i = -1; i <= 1; i++) {
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.11, 5), woodMat);
      shaft.position.set(i * 0.015, 0.16, (i % 2) * 0.012);
      quiverG.add(shaft);
      const fletch = new THREE.Mesh(new THREE.ConeGeometry(0.016, 0.04, 4), fletchMat);
      fletch.position.set(i * 0.015, 0.22, (i % 2) * 0.012);
      quiverG.add(fletch);
    }
    upperBody.add(quiverG);
  }

  // =========================================================================
  // 4. EXTRACTION CARGO PACK (name = 'token_cargo_pack', hidden until carrying)
  // =========================================================================
  const cargoPack = new THREE.Group();
  cargoPack.name = 'token_cargo_pack';
  cargoPack.position.set(0, 0.15, -0.19);
  cargoPack.visible = false;

  const crateMat = new THREE.MeshStandardMaterial({
    color: 0x92400e,
    roughness: 0.76,
    metalness: 0.1,
  });
  const crateMesh = setShadow(
    new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.2, 0.16), crateMat),
  );
  cargoPack.add(crateMesh);

  // Iron corner straps on crate
  for (const sx of [-0.095, 0.095]) {
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.21, 0.17), darkMetalMat);
    band.position.x = sx;
    cargoPack.add(band);
  }
  // Glowing golden ore chunks peeking out the top of the cargo crate
  const oreGlowMat = new THREE.MeshStandardMaterial({
    color: 0xfde047,
    emissive: 0xf59e0b,
    emissiveIntensity: 0.9,
    roughness: 0.22,
    metalness: 0.78,
  });
  for (const [ox, oy, oz] of [
    [-0.045, 0.125, 0.01],
    [0.04, 0.135, -0.015],
    [0.0, 0.115, 0.035],
  ]) {
    const ore = new THREE.Mesh(new THREE.DodecahedronGeometry(0.042, 0), oreGlowMat);
    ore.position.set(ox, oy, oz);
    cargoPack.add(ore);
  }
  upperBody.add(cargoPack);

  // =========================================================================
  // 5. ARTICULATED ARMS, PAULDRONS & GLOVED HANDS
  // =========================================================================
  const pauldronMat =
    armorId === 'bastion_anti_projectile'
      ? goldMat
      : isHeavy
        ? steelMat
        : armorTier === 'medium'
          ? leatherMat
          : clothSecondaryMat;

  const buildArm = (side: -1 | 1): { armGroup: THREE.Group; handAnchor: THREE.Group } => {
    const armGroup = new THREE.Group();
    armGroup.name = side === 1 ? 'token_right_arm' : 'token_left_arm';
    armGroup.position.set(side * 0.175, 0.22, 0.0);

    // Pauldron / Shoulder Cap
    const shoulder = setShadow(
      new THREE.Mesh(
        new THREE.SphereGeometry(isHeavy ? 0.092 : 0.068, 10, 8),
        pauldronMat,
      ),
    );
    shoulder.scale.set(1.12, 0.84, 1.04);
    armGroup.add(shoulder);

    if (isHeavy) {
      const shoulderRim = new THREE.Mesh(new THREE.TorusGeometry(0.082, 0.012, 6, 12), goldMat);
      shoulderRim.rotation.y = Math.PI / 2;
      shoulderRim.position.set(side * 0.02, -0.02, 0);
      armGroup.add(shoulderRim);
    }

    // Upper Arm
    const upperArm = setShadow(
      new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.038, 0.135, 8), clothPrimaryMat),
    );
    upperArm.position.set(side * 0.022, -0.075, 0.028);
    upperArm.rotation.x = -0.45;
    upperArm.rotation.z = side * 0.15;
    armGroup.add(upperArm);

    // Forearm / Bracer angled forward toward +Z
    const bracerMat = isHeavy ? steelMat : leatherMat;
    const forearm = setShadow(
      new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.034, 0.125, 8), bracerMat),
    );
    forearm.position.set(side * 0.038, -0.125, 0.105);
    forearm.rotation.x = Math.PI * 0.42;
    armGroup.add(forearm);

    // Gloved / Wrapped Hand Anchor (weapons & shields mount directly here!)
    const handAnchor = new THREE.Group();
    handAnchor.position.set(side * 0.042, -0.13, 0.168);

    const handMat =
      mainCat === 'unarmed'
        ? new THREE.MeshStandardMaterial({
            color: 0xfef3c7,
            emissive: activeElement ? getElementVisual(activeElement)?.emissive ?? 0xd97706 : 0xd97706,
            emissiveIntensity: 0.32,
            roughness: 0.65,
            metalness: 0.08,
          })
        : isHeavy
          ? steelMat
          : leatherMat;

    const hand = setShadow(
      new THREE.Mesh(
        new THREE.SphereGeometry(mainCat === 'unarmed' ? 0.056 : 0.044, 8, 8),
        handMat,
      ),
    );
    handAnchor.add(hand);

    if (mainCat === 'unarmed') {
      const wristWrap = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.04, 8), goldMat);
      wristWrap.rotation.x = Math.PI / 2;
      wristWrap.position.z = -0.045;
      handAnchor.add(wristWrap);
    }

    armGroup.add(handAnchor);
    upperBody.add(armGroup);
    return { armGroup, handAnchor };
  };

  const { handAnchor: leftHand } = buildArm(-1);
  const { handAnchor: rightHand } = buildArm(1);

  // =========================================================================
  // 6. WEAPON MATERIALS (Elemental Aura + Refine Glow + Rarity Trim)
  // =========================================================================
  const elemVis = getElementVisual(activeElement);
  const getWeaponBladeMat = (): THREE.MeshStandardMaterial => {
    if (elemVis) {
      return new THREE.MeshStandardMaterial({
        color: elemVis.color,
        emissive: elemVis.emissive,
        emissiveIntensity: elemVis.intensity + Math.min(0.45, mainRefine * 0.05),
        roughness: 0.2,
        metalness: 0.78,
      });
    }
    if (mainHand === 'crypt_poison_dagger') {
      return new THREE.MeshStandardMaterial({
        color: 0x4ade80,
        emissive: 0x16a34a,
        emissiveIntensity: 0.55,
        roughness: 0.22,
        metalness: 0.78,
      });
    }
    if (mainRefine >= 7) {
      return new THREE.MeshStandardMaterial({
        color: 0xf8fafc,
        emissive: 0x38bdf8,
        emissiveIntensity: 0.52,
        roughness: 0.16,
        metalness: 0.94,
      });
    }
    if (mainRefine >= 4) {
      return new THREE.MeshStandardMaterial({
        color: 0xe2e8f0,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.28,
        roughness: 0.2,
        metalness: 0.92,
      });
    }
    return steelMat;
  };

  const weaponBladeMat = getWeaponBladeMat();
  const weaponGuardMat = isRareOrEpicWeapon || mainRefine >= 4 ? goldMat : darkMetalMat;

  const addRefineRingIfNeeded = (parent: THREE.Group, yPos: number, radius = 0.052) => {
    if (mainRefine < 5 && !elemVis) return;
    const auraColor = elemVis ? elemVis.color : mainRefine >= 7 ? 0x38bdf8 : 0xfbbf24;
    const auraEmissive = elemVis ? elemVis.emissive : mainRefine >= 7 ? 0x0284c7 : 0xd97706;
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(radius, 0.009, 6, 14),
      new THREE.MeshStandardMaterial({
        color: auraColor,
        emissive: auraEmissive,
        emissiveIntensity: 1.0,
        roughness: 0.15,
      }),
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = yPos;
    parent.add(ring);
  };

  // =========================================================================
  // 7. MAIN-HAND WEAPON (Anchored directly into rightHand!)
  // =========================================================================
  const buildMainWeaponIntoHand = () => {
    if (mainCat === 'unarmed') {
      // Glowing martial ki aura ring on both fists when elemental or refined
      if (elemVis || mainRefine >= 4) {
        for (const hand of [leftHand, rightHand]) {
          addRefineRingIfNeeded(hand, 0, 0.068);
        }
      }
      return;
    }

    const wGroup = new THREE.Group();

    if (mainCat === 'dagger_1h') {
      wGroup.rotation.x = 0.58;
      const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.1, 8), leatherMat);
      wGroup.add(hilt);
      const pommel = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 6), goldMat);
      pommel.position.y = -0.055;
      wGroup.add(pommel);
      const guard = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.022, 0.028), weaponGuardMat);
      guard.position.y = 0.052;
      wGroup.add(guard);
      const blade = setShadow(
        new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.27, 4), weaponBladeMat),
      );
      blade.scale.set(1.0, 1.0, 0.42);
      blade.position.y = 0.19;
      wGroup.add(blade);
      addRefineRingIfNeeded(wGroup, 0.09, 0.042);
    } else if (mainCat === 'sword_2h') {
      wGroup.rotation.set(0.45, 0, -0.15);
      const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.2, 8), leatherMat);
      wGroup.add(hilt);
      const pommel = new THREE.Mesh(new THREE.OctahedronGeometry(0.032, 0), goldMat);
      pommel.position.y = -0.11;
      wGroup.add(pommel);
      const guard = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.038, 0.048), weaponGuardMat);
      guard.position.y = 0.105;
      wGroup.add(guard);
      const bladeLen = mainHand === 'barbed_zweihander' ? 0.68 : 0.6;
      const blade = setShadow(
        new THREE.Mesh(new THREE.BoxGeometry(0.078, bladeLen, 0.022), weaponBladeMat),
      );
      blade.position.y = 0.12 + bladeLen / 2;
      wGroup.add(blade);
      const tip = setShadow(
        new THREE.Mesh(new THREE.ConeGeometry(0.054, 0.13, 4), weaponBladeMat),
      );
      tip.scale.set(1.0, 1.0, 0.35);
      tip.position.y = 0.12 + bladeLen + 0.06;
      wGroup.add(tip);
      addRefineRingIfNeeded(wGroup, 0.28, 0.068);
    } else if (
      mainCat === 'axe_1h' ||
      mainCat === 'axe_2h' ||
      mainCat === 'mace_1h' ||
      mainCat === 'hammer_2h'
    ) {
      wGroup.rotation.x = 0.42;
      const isHeavy2H = mainCat === 'hammer_2h' || mainCat === 'axe_2h';
      const haftLen = isHeavy2H ? 0.66 : 0.46;
      const haft = setShadow(
        new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.022, haftLen, 8), woodMat),
      );
      haft.position.y = haftLen * 0.36;
      wGroup.add(haft);

      if (mainCat === 'mace_1h') {
        const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.026, 0.06, 8), goldMat);
        collar.position.y = 0.32;
        wGroup.add(collar);
        const head = setShadow(
          new THREE.Mesh(new THREE.DodecahedronGeometry(0.082, 0), weaponBladeMat),
        );
        head.position.y = 0.4;
        wGroup.add(head);
        addRefineRingIfNeeded(wGroup, 0.4, 0.095);
      } else if (mainCat === 'hammer_2h') {
        const hammerHead = setShadow(
          new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.135, 0.25), weaponBladeMat),
        );
        hammerHead.position.y = 0.54;
        wGroup.add(hammerHead);
        const capF = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.145, 0.03), goldMat);
        capF.position.set(0, 0.54, 0.125);
        wGroup.add(capF);
        const capB = capF.clone();
        capB.position.z = -0.125;
        wGroup.add(capB);
        addRefineRingIfNeeded(wGroup, 0.44, 0.065);
      } else if (mainCat === 'axe_2h') {
        const doubleAxe = setShadow(
          new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.21, 0.29), weaponBladeMat),
        );
        doubleAxe.position.set(0, 0.5, 0);
        wGroup.add(doubleAxe);
        const boss = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.08, 8), goldMat);
        boss.position.y = 0.5;
        wGroup.add(boss);
        addRefineRingIfNeeded(wGroup, 0.4, 0.065);
      } else {
        const axeHead = setShadow(
          new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.17, 0.17), weaponBladeMat),
        );
        axeHead.position.set(0, 0.35, 0.068);
        wGroup.add(axeHead);
        const boss = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.07, 8), goldMat);
        boss.position.y = 0.35;
        wGroup.add(boss);
        addRefineRingIfNeeded(wGroup, 0.35, 0.055);
      }
    } else if (mainCat === 'longbow_2h') {
      // Sculpted recurve bow held in left hand with bowstring & knocked arrow!
      const bowG = new THREE.Group();
      const bowCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, -0.28, -0.06),
        new THREE.Vector3(0, -0.14, 0.05),
        new THREE.Vector3(0, 0.0, 0.085),
        new THREE.Vector3(0, 0.14, 0.05),
        new THREE.Vector3(0, 0.28, -0.06),
      ]);
      const bowMesh = setShadow(
        new THREE.Mesh(
          new THREE.TubeGeometry(bowCurve, 16, 0.02, 7, false),
          elemVis ? weaponBladeMat : woodMat,
        ),
      );
      bowG.add(bowMesh);

      // Gold grip wrap + bowstring
      const gripWrap = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.09, 8), goldMat);
      gripWrap.position.set(0, 0, 0.085);
      bowG.add(gripWrap);

      const bowString = new THREE.Mesh(
        new THREE.CylinderGeometry(0.004, 0.004, 0.55, 5),
        new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.7 }),
      );
      bowString.position.set(0, 0, -0.055);
      bowG.add(bowString);

      // Knocked arrow with metallic arrowhead
      const arrowShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.34, 6), woodMat);
      arrowShaft.rotation.x = Math.PI / 2;
      arrowShaft.position.set(0.012, 0, 0.1);
      bowG.add(arrowShaft);
      const arrowTip = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.075, 4), weaponBladeMat);
      arrowTip.rotation.x = Math.PI / 2;
      arrowTip.position.set(0.012, 0, 0.29);
      bowG.add(arrowTip);

      // Mount bow in left hand (proper archer form!)
      leftHand.add(bowG);
      return;
    } else if (mainCat === 'crossbow_1h') {
      const stock = setShadow(
        new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.052, 0.34), woodMat),
      );
      stock.position.z = 0.08;
      wGroup.add(stock);
      const prod = setShadow(
        new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.028, 0.036), weaponBladeMat),
      );
      prod.position.set(0, 0.01, 0.21);
      wGroup.add(prod);
      const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.24, 6), goldMat);
      bolt.rotation.x = Math.PI / 2;
      bolt.position.set(0, 0.035, 0.16);
      wGroup.add(bolt);
    } else if (mainCat === 'pistol_1h') {
      const grip = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.1, 0.055), woodMat);
      grip.rotation.x = 0.28;
      grip.position.y = -0.02;
      wGroup.add(grip);
      const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.048, 0.14), goldMat);
      receiver.position.set(0, 0.032, 0.045);
      wGroup.add(receiver);
      const barrel = setShadow(
        new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.02, 0.24, 8), weaponBladeMat),
      );
      barrel.rotation.x = Math.PI / 2;
      barrel.position.set(0, 0.042, 0.16);
      wGroup.add(barrel);
      addRefineRingIfNeeded(wGroup, 0.04, 0.036);
    } else if (mainCat === 'rifle_2h') {
      wGroup.position.set(-0.04, 0.02, -0.02);
      const stock = setShadow(
        new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.082, 0.26), woodMat),
      );
      stock.position.set(0, -0.01, -0.08);
      wGroup.add(stock);
      const barrel = setShadow(
        new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.023, 0.56, 8), weaponBladeMat),
      );
      barrel.rotation.x = Math.PI / 2;
      barrel.position.set(0, 0.028, 0.22);
      wGroup.add(barrel);
      const scope = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.018, 0.16, 8), goldMat);
      scope.rotation.x = Math.PI / 2;
      scope.position.set(0, 0.068, 0.1);
      wGroup.add(scope);
      const muzzle = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.02, 0.05, 8), goldMat);
      muzzle.rotation.x = Math.PI / 2;
      muzzle.position.set(0, 0.028, 0.5);
      wGroup.add(muzzle);
    } else if (mainCat === 'wand_1h' || mainCat === 'staff_2h' || mainCat === 'holy_symbol_1h') {
      const isShort = mainCat === 'wand_1h';
      const isProfane = mainHand === 'profane_symbol';
      const isSacred = mainHand === 'sacred_relic' || mainHand === 'sacred_staff';
      const shaftMat = isSacred ? goldMat : isProfane ? darkMetalMat : woodMat;
      const shaftLen = isShort ? 0.36 : 0.72;

      wGroup.rotation.x = isShort ? 0.52 : 0.1;
      const shaft = setShadow(
        new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.023, shaftLen, 8), shaftMat),
      );
      shaft.position.y = isShort ? 0.14 : 0.16;
      wGroup.add(shaft);

      // Ornate staff cradle prongs
      const cradleY = isShort ? 0.33 : 0.53;
      const cradle = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.011, 6, 12), goldMat);
      cradle.position.y = cradleY;
      wGroup.add(cradle);

      const crystalColor = elemVis
        ? elemVis.color
        : isSacred
          ? 0xfde047
          : isProfane
            ? 0xc084fc
            : mainHand === 'storm_staff'
              ? 0x38bdf8
              : 0xfb923c;
      const crystalEmissive = elemVis
        ? elemVis.emissive
        : isSacred
          ? 0xd97706
          : isProfane
            ? 0x7e22ce
            : mainHand === 'storm_staff'
              ? 0x0284c7
              : 0xea580c;

      const crystalMat = new THREE.MeshStandardMaterial({
        color: crystalColor,
        emissive: crystalEmissive,
        emissiveIntensity: 1.25,
        roughness: 0.12,
        metalness: 0.2,
      });
      const orb = new THREE.Mesh(
        new THREE.OctahedronGeometry(isShort ? 0.048 : 0.068, 0),
        crystalMat,
      );
      orb.position.y = cradleY;
      orb.name = 'cleric_orb';
      wGroup.add(orb);
    } else {
      // 1H Swords (Gladius, Broadsword, Rapier, Sabre, Volcanic, Frost, etc.)
      wGroup.rotation.x = 0.48;
      const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.13, 8), leatherMat);
      wGroup.add(hilt);
      const pommel = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 6), goldMat);
      pommel.position.y = -0.07;
      wGroup.add(pommel);
      const guard = new THREE.Mesh(new THREE.BoxGeometry(0.165, 0.032, 0.04), weaponGuardMat);
      guard.position.y = 0.068;
      wGroup.add(guard);

      const isRapier = mainHand === 'piercing_rapier';
      const bladeLen = isRapier ? 0.56 : mainHand === 'trench_broadsword' ? 0.5 : 0.44;
      const bladeWidth = isRapier ? 0.028 : mainHand === 'trench_broadsword' ? 0.078 : 0.056;

      const blade = setShadow(
        new THREE.Mesh(new THREE.BoxGeometry(bladeWidth, bladeLen, 0.018), weaponBladeMat),
      );
      blade.position.y = 0.085 + bladeLen / 2;
      wGroup.add(blade);

      const tip = setShadow(
        new THREE.Mesh(new THREE.ConeGeometry(bladeWidth * 0.68, 0.1, 4), weaponBladeMat),
      );
      tip.scale.set(1.0, 1.0, 0.35);
      tip.position.y = 0.085 + bladeLen + 0.048;
      wGroup.add(tip);
      addRefineRingIfNeeded(wGroup, 0.22, 0.055);
    }

    rightHand.add(wGroup);
  };

  buildMainWeaponIntoHand();

  // =========================================================================
  // 8. OFF-HAND EQUIPMENT (Anchored directly into leftHand!)
  // =========================================================================
  if (offDef?.isShield) {
    const shieldGroup = new THREE.Group();
    shieldGroup.position.set(-0.04, 0.02, 0.045);
    shieldGroup.rotation.y = -0.32;

    if (offHand === 'buckler') {
      const buckler = setShadow(
        new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.036, 16), steelMat),
      );
      buckler.rotation.x = Math.PI / 2;
      shieldGroup.add(buckler);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.125, 0.016, 8, 18), goldMat);
      rim.position.z = 0.01;
      shieldGroup.add(rim);
      const boss = new THREE.Mesh(new THREE.SphereGeometry(0.038, 8, 6), goldMat);
      boss.position.z = 0.024;
      shieldGroup.add(boss);
    } else if (offHand === 'tower_shield') {
      const towerBody = setShadow(
        new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.44, 0.052), steelMat),
      );
      shieldGroup.add(towerBody);
      const borderV = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.42, 0.062), goldMat);
      shieldGroup.add(borderV);
      const borderH = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.05, 0.062), goldMat);
      borderH.position.y = 0.04;
      shieldGroup.add(borderH);
      const crest = new THREE.Mesh(new THREE.OctahedronGeometry(0.045, 0), teamTrimMat);
      crest.position.set(0, 0.04, 0.038);
      shieldGroup.add(crest);
    } else {
      // silver_mirror_shield / kite shield
      const mirrorMat = new THREE.MeshStandardMaterial({
        color: 0xe2e8f0,
        emissive: 0x38bdf8,
        emissiveIntensity: 0.3,
        roughness: 0.14,
        metalness: 0.96,
      });
      const shieldBody = setShadow(
        new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.34, 0.045), mirrorMat),
      );
      shieldGroup.add(shieldBody);
      const shieldTip = setShadow(
        new THREE.Mesh(new THREE.ConeGeometry(0.145, 0.11, 4), mirrorMat),
      );
      shieldTip.rotation.z = Math.PI;
      shieldTip.rotation.y = Math.PI / 4;
      shieldTip.scale.set(1.0, 1.0, 0.25);
      shieldTip.position.y = -0.22;
      shieldGroup.add(shieldTip);
      const shieldBoss = new THREE.Mesh(new THREE.OctahedronGeometry(0.048, 0), goldMat);
      shieldBoss.position.z = 0.034;
      shieldGroup.add(shieldBoss);
    }
    leftHand.add(shieldGroup);
  } else if (offHand === 'mystic_tome') {
    const tomeGroup = new THREE.Group();
    tomeGroup.rotation.set(0.42, 0.38, 0);
    const cover = setShadow(
      new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.19, 0.046), clothSecondaryMat),
    );
    tomeGroup.add(cover);
    const pages = new THREE.Mesh(
      new THREE.BoxGeometry(0.132, 0.172, 0.038),
      new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.85 }),
    );
    pages.position.x = 0.01;
    tomeGroup.add(pages);
    const rune = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.032, 0),
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0284c7,
        emissiveIntensity: 1.0,
        roughness: 0.15,
      }),
    );
    rune.position.z = 0.028;
    tomeGroup.add(rune);
    leftHand.add(tomeGroup);
  } else if (offHand === 'profane_censer') {
    const censerG = new THREE.Group();
    const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.11, 6), goldMat);
    chain.position.y = -0.05;
    censerG.add(chain);
    const censerMat = new THREE.MeshStandardMaterial({
      color: 0xc084fc,
      emissive: 0x7e22ce,
      emissiveIntensity: 0.95,
      roughness: 0.2,
      metalness: 0.4,
    });
    const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.062, 0), censerMat);
    orb.position.y = -0.12;
    censerG.add(orb);
    leftHand.add(censerG);
  } else if (offHand !== 'none') {
    const offGroup = new THREE.Group();
    offGroup.rotation.x = 0.48;
    if (offHand === 'offhand_pistol') {
      offGroup.rotation.x = 0;
      const grip = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.09, 0.048), woodMat);
      grip.rotation.x = 0.28;
      offGroup.add(grip);
      const barrel = setShadow(
        new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.018, 0.22, 8), steelMat),
      );
      barrel.rotation.x = Math.PI / 2;
      barrel.position.set(0, 0.036, 0.12);
      offGroup.add(barrel);
    } else if (offHand === 'offhand_wand') {
      const wand = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.017, 0.3, 6), woodMat);
      wand.position.y = 0.13;
      offGroup.add(wand);
      const tip = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.042, 0),
        new THREE.MeshStandardMaterial({
          color: 0x38bdf8,
          emissive: 0x0284c7,
          emissiveIntensity: 1.05,
        }),
      );
      tip.position.y = 0.29;
      offGroup.add(tip);
    } else if (offHand === 'offhand_axe') {
      const haft = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.018, 0.34, 6), woodMat);
      haft.position.y = 0.13;
      offGroup.add(haft);
      const axe = setShadow(
        new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.13, 0.13), steelMat),
      );
      axe.position.set(0, 0.26, 0.05);
      offGroup.add(axe);
    } else {
      const len = offHand === 'offhand_sword' ? 0.38 : 0.24;
      const guard = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.024, 0.03), goldMat);
      guard.position.y = 0.05;
      offGroup.add(guard);
      const blade = setShadow(
        new THREE.Mesh(new THREE.BoxGeometry(0.04, len, 0.016), steelMat),
      );
      blade.position.y = len / 2 + 0.06;
      offGroup.add(blade);
    }
    leftHand.add(offGroup);
  }

  // =========================================================================
  // 9. HEAD, EXPRESSIVE FACE, HAIR & EQUIPPED HELMET / PROFESSION HEADGEAR
  // =========================================================================
  const headGroup = new THREE.Group();
  headGroup.name = 'token_head';
  headGroup.position.y = 0.295;
  upperBody.add(headGroup);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.06, 0.055, 10), skinMat);
  neck.position.y = 0.01;
  headGroup.add(neck);

  const isClosedHelm = helmetId === 'closed_guard_helm';
  const isScoutMask = helmetId === 'scout_mask';
  const isHunterHood = helmetId === 'hunter_hood';

  // Head Sphere (warm stylized skin, unless completely encased by Closed Guard Helm)
  const headCenterY = 0.135;
  if (!isClosedHelm) {
    const headMesh = setShadow(
      new THREE.Mesh(new THREE.SphereGeometry(0.122, 14, 12), skinMat),
    );
    headMesh.scale.set(1.0, 1.05, 0.96);
    headMesh.position.y = headCenterY;
    headGroup.add(headMesh);

    // Subtle ear bumps (when not covered by deep hood/iron helm)
    if (!isHunterHood && helmetId !== 'simple_iron_helm') {
      for (const sx of [-0.118, 0.118]) {
        const ear = new THREE.Mesh(new THREE.SphereGeometry(0.024, 6, 6), skinMat);
        ear.position.set(sx, headCenterY - 0.008, 0.0);
        headGroup.add(ear);
      }
    }

    // Expressive eyes + white specular catchlights + eyebrows (+Z face)
    for (const sx of [-0.044, 0.044]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.017, 8, 6), eyeMat);
      eye.position.set(sx, headCenterY + 0.008, 0.108);
      headGroup.add(eye);

      const glint = new THREE.Mesh(new THREE.SphereGeometry(0.006, 6, 6), eyeGlintMat);
      glint.position.set(sx + 0.005, headCenterY + 0.014, 0.122);
      headGroup.add(glint);

      const brow = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.01, 0.012), hairMat);
      brow.position.set(sx, headCenterY + 0.036, 0.112);
      brow.rotation.z = sx < 0 ? -0.14 : 0.14;
      headGroup.add(brow);
    }

    // Profession beard for merchant (when not masked)
    if (effProf === 'merchant' && !isScoutMask) {
      const beard = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.065, 0.06), hairMat);
      beard.position.set(0, headCenterY - 0.072, 0.088);
      headGroup.add(beard);
    }

    // Hair cap & styled bangs (skipped when deep hood or full iron dome covers crown)
    if (!isHunterHood && helmetId !== 'simple_iron_helm') {
      const hairCrown = setShadow(
        new THREE.Mesh(
          new THREE.SphereGeometry(0.128, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.56),
          hairMat,
        ),
      );
      hairCrown.position.y = headCenterY + 0.012;
      headGroup.add(hairCrown);

      // Back hair drape
      const backHair = setShadow(
        new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.13, 0.075), hairMat),
      );
      backHair.position.set(0, headCenterY - 0.02, -0.095);
      headGroup.add(backHair);

      // Stylized front bangs / spikes
      const bangs = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.042, 0.042), hairMat);
      bangs.position.set(0, headCenterY + 0.072, 0.098);
      bangs.rotation.x = -0.25;
      headGroup.add(bangs);
    }
  }

  // --- Equipped Helmet Geometry OR Signature Profession Headgear ---
  const addHaloBehindHead = (yPos: number, zPos: number, radius = 0.155) => {
    const haloGroup = new THREE.Group();
    haloGroup.name = 'token_halo';
    haloGroup.position.set(0, yPos, zPos);

    const haloMat = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.95,
      roughness: 0.2,
      metalness: 0.85,
    });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(radius, 0.014, 8, 22), haloMat);
    haloGroup.add(ring);

    for (let i = 0; i < 4; i++) {
      const angle = (i * Math.PI) / 2;
      const spark = new THREE.Mesh(new THREE.OctahedronGeometry(0.022, 0), haloMat);
      spark.position.set(Math.cos(angle) * radius, Math.sin(angle) * radius, 0);
      haloGroup.add(spark);
    }
    headGroup.add(haloGroup);
  };

  if (helmetId === 'simple_iron_helm') {
    const dome = setShadow(
      new THREE.Mesh(
        new THREE.SphereGeometry(0.136, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.54),
        steelMat,
      ),
    );
    dome.position.y = headCenterY + 0.02;
    headGroup.add(dome);

    const browBand = new THREE.Mesh(new THREE.TorusGeometry(0.134, 0.016, 8, 18), darkMetalMat);
    browBand.rotation.x = Math.PI / 2;
    browBand.position.y = headCenterY + 0.032;
    headGroup.add(browBand);

    // Forged nasal guard
    const nasal = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.088, 0.022), steelMat);
    nasal.position.set(0, headCenterY - 0.005, 0.13);
    headGroup.add(nasal);

    const finial = new THREE.Mesh(new THREE.ConeGeometry(0.024, 0.06, 6), teamTrimMat);
    finial.position.y = headCenterY + 0.17;
    headGroup.add(finial);
  } else if (helmetId === 'closed_guard_helm') {
    // Full Knight Greathelm + glowing visor slit + gilded crest plume
    const helmBody = setShadow(
      new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.138, 0.25, 12), steelMat),
    );
    helmBody.position.y = headCenterY;
    headGroup.add(helmBody);

    const helmTop = setShadow(
      new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), steelMat),
    );
    helmTop.position.y = headCenterY + 0.12;
    headGroup.add(helmTop);

    const visorBand = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.036, 0.035),
      new THREE.MeshStandardMaterial({ color: 0x090d16, roughness: 0.4 }),
    );
    visorBand.position.set(0, headCenterY + 0.012, 0.125);
    headGroup.add(visorBand);

    // Glowing eyes inside visor slit
    const visorEyeMat = new THREE.MeshStandardMaterial({
      color: teamAccentHex,
      emissive: teamAccentHex,
      emissiveIntensity: 1.35,
      roughness: 0.1,
    });
    for (const sx of [-0.04, 0.04]) {
      const vEye = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.012, 0.01), visorEyeMat);
      vEye.position.set(sx, headCenterY + 0.012, 0.142);
      headGroup.add(vEye);
    }

    const goldRidge = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.08, 0.24), goldMat);
    goldRidge.position.set(0, headCenterY + 0.22, -0.01);
    headGroup.add(goldRidge);

    const plume = setShadow(
      new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.11, 0.22), teamTrimMat),
    );
    plume.position.set(0, headCenterY + 0.27, -0.055);
    plume.rotation.x = -0.22;
    headGroup.add(plume);
  } else if (helmetId === 'hunter_hood') {
    const hoodMat = new THREE.MeshStandardMaterial({
      color: 0x166534,
      roughness: 0.84,
      metalness: 0.04,
      side: THREE.DoubleSide,
    });
    const cowl = setShadow(
      new THREE.Mesh(
        new THREE.SphereGeometry(0.148, 12, 10, -Math.PI * 0.18, Math.PI * 1.36, 0, Math.PI * 0.78),
        hoodMat,
      ),
    );
    cowl.rotation.y = Math.PI * 0.5;
    cowl.position.set(0, headCenterY + 0.015, -0.012);
    headGroup.add(cowl);

    const hoodPeak = setShadow(
      new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.22, 10), hoodMat),
    );
    hoodPeak.position.set(0, headCenterY + 0.11, -0.095);
    hoodPeak.rotation.x = -0.78;
    headGroup.add(hoodPeak);

    const hoodTrim = new THREE.Mesh(new THREE.TorusGeometry(0.138, 0.014, 6, 16), goldMat);
    hoodTrim.position.set(0, headCenterY + 0.01, 0.068);
    headGroup.add(hoodTrim);
  } else if (helmetId === 'scout_mask') {
    const maskMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.8,
      metalness: 0.1,
    });
    // Lower face stealth wrap
    const faceWrap = new THREE.Mesh(new THREE.CylinderGeometry(0.126, 0.12, 0.095, 12), maskMat);
    faceWrap.position.set(0, headCenterY - 0.052, 0.008);
    headGroup.add(faceWrap);

    // Forehead bandana + tactical amber goggles
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.126, 0.018, 6, 16), maskMat);
    band.rotation.x = Math.PI / 2;
    band.position.y = headCenterY + 0.062;
    headGroup.add(band);

    const goggleGlassMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.8,
      roughness: 0.12,
      metalness: 0.5,
    });
    for (const sx of [-0.044, 0.044]) {
      const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.02, 10), goggleGlassMat);
      lens.rotation.x = Math.PI / 2;
      lens.position.set(sx, headCenterY + 0.072, 0.122);
      headGroup.add(lens);
    }
  } else if (helmetId === 'apprentice_tiara') {
    const circlet = new THREE.Mesh(new THREE.TorusGeometry(0.128, 0.013, 8, 18), steelMat);
    circlet.rotation.x = Math.PI / 2;
    circlet.position.y = headCenterY + 0.068;
    headGroup.add(circlet);

    const arch = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.075, 4), goldMat);
    arch.position.set(0, headCenterY + 0.105, 0.118);
    headGroup.add(arch);

    const gem = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.026, 0),
      new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0284c7,
        emissiveIntensity: 1.15,
        roughness: 0.1,
      }),
    );
    gem.position.set(0, headCenterY + 0.095, 0.132);
    headGroup.add(gem);
  } else if (helmetId === 'ritual_crown') {
    const crownBand = new THREE.Mesh(new THREE.CylinderGeometry(0.132, 0.126, 0.055, 14), goldMat);
    crownBand.position.y = headCenterY + 0.095;
    headGroup.add(crownBand);

    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const spire = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.095, 5), goldMat);
      spire.position.set(Math.sin(a) * 0.118, headCenterY + 0.16, Math.cos(a) * 0.118);
      headGroup.add(spire);
    }

    const crownGem = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.032, 0),
      new THREE.MeshStandardMaterial({
        color: 0xe879f9,
        emissive: 0xa21caf,
        emissiveIntensity: 1.15,
        roughness: 0.12,
      }),
    );
    crownGem.position.set(0, headCenterY + 0.115, 0.136);
    headGroup.add(crownGem);

    addHaloBehindHead(headCenterY + 0.08, -0.145, 0.165);
  } else {
    // helmetId === 'none' -> Iconic Ragnarok-inspired signature profession headgear!
    if (effProf === 'mage') {
      const hatBrim = setShadow(
        new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.245, 0.024, 18), clothPrimaryMat),
      );
      hatBrim.position.y = headCenterY + 0.085;
      headGroup.add(hatBrim);

      const hatBand = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.14, 0.035, 14), goldMat);
      hatBand.position.y = headCenterY + 0.105;
      headGroup.add(hatBand);

      const hatCone = setShadow(
        new THREE.Mesh(new THREE.ConeGeometry(0.135, 0.31, 14), clothPrimaryMat),
      );
      hatCone.position.set(0, headCenterY + 0.25, -0.025);
      hatCone.rotation.x = -0.18;
      headGroup.add(hatCone);

      const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.028, 0), goldMat);
      star.position.set(0, headCenterY + 0.12, 0.135);
      headGroup.add(star);
    } else if (effProf === 'acolyte') {
      const circlet = new THREE.Mesh(new THREE.TorusGeometry(0.126, 0.013, 8, 18), goldMat);
      circlet.rotation.x = Math.PI / 2;
      circlet.position.y = headCenterY + 0.072;
      headGroup.add(circlet);

      const frontCross = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.055, 0.018), goldMat);
      frontCross.position.set(0, headCenterY + 0.095, 0.128);
      headGroup.add(frontCross);

      addHaloBehindHead(headCenterY + 0.06, -0.135, 0.16);
    } else if (effProf === 'archer') {
      // Feathered Ranger Cap
      const cap = setShadow(
        new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.145, 0.1, 12), clothPrimaryMat),
      );
      cap.position.set(0, headCenterY + 0.1, -0.01);
      cap.rotation.x = -0.12;
      headGroup.add(cap);

      const feather = setShadow(
        new THREE.Mesh(
          new THREE.ConeGeometry(0.024, 0.18, 5),
          new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.65 }),
        ),
      );
      feather.position.set(0.11, headCenterY + 0.16, -0.02);
      feather.rotation.set(-0.35, 0, -0.45);
      headGroup.add(feather);
    } else if (effProf === 'thief') {
      // Sleek dark rogue mask wrap + swept bandana
      const mask = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.118, 0.082, 12), leatherMat);
      mask.position.set(0, headCenterY - 0.052, 0.008);
      headGroup.add(mask);

      const bandana = new THREE.Mesh(new THREE.TorusGeometry(0.126, 0.018, 6, 16), capeMat);
      bandana.rotation.x = Math.PI / 2;
      bandana.position.y = headCenterY + 0.065;
      headGroup.add(bandana);
    } else if (effProf === 'merchant') {
      // Adventurer beret + brass goggles on brim
      const beret = setShadow(
        new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.135, 0.085, 12), clothPrimaryMat),
      );
      beret.position.set(-0.015, headCenterY + 0.1, -0.01);
      beret.rotation.z = 0.14;
      headGroup.add(beret);

      for (const sx of [-0.042, 0.042]) {
        const goggleRim = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.024, 10), goldMat);
        goggleRim.rotation.x = Math.PI / 2;
        goggleRim.position.set(sx, headCenterY + 0.088, 0.122);
        headGroup.add(goggleRim);
      }
    } else if (effProf === 'taekwon') {
      // Iconic knotted martial headband
      const headband = new THREE.Mesh(new THREE.TorusGeometry(0.128, 0.02, 6, 18), clothSecondaryMat);
      headband.rotation.x = Math.PI / 2;
      headband.position.y = headCenterY + 0.062;
      headGroup.add(headband);

      const emblem = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.032, 0.018), goldMat);
      emblem.position.set(0, headCenterY + 0.062, 0.126);
      headGroup.add(emblem);
    } else if (effProf === 'gunslinger') {
      // Wide-brimmed Outlaw Frontier Hat
      const brim = setShadow(
        new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.225, 0.02, 16), leatherMat),
      );
      brim.position.set(0, headCenterY + 0.088, 0.005);
      brim.rotation.x = 0.06;
      headGroup.add(brim);

      const crown = setShadow(
        new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.128, 0.11, 12), leatherMat),
      );
      crown.position.y = headCenterY + 0.14;
      headGroup.add(crown);

      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.024, 12), goldMat);
      band.position.y = headCenterY + 0.102;
      headGroup.add(band);
    } else {
      // Swordsman: Open Knightly Brow Coronet + Winged Plume Crest
      const coronet = new THREE.Mesh(new THREE.TorusGeometry(0.128, 0.016, 8, 16), steelMat);
      coronet.rotation.x = Math.PI / 2;
      coronet.position.y = headCenterY + 0.068;
      headGroup.add(coronet);

      const crestGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.028, 0), teamTrimMat);
      crestGem.position.set(0, headCenterY + 0.082, 0.132);
      headGroup.add(crestGem);

      for (const sx of [-0.13, 0.13]) {
        const wing = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.095, 0.065), goldMat);
        wing.position.set(sx, headCenterY + 0.1, -0.02);
        wing.rotation.set(-0.35, 0, sx < 0 ? 0.35 : -0.35);
        headGroup.add(wing);
      }
    }
  }
}
