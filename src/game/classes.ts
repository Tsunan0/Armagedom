import {
  AMULETS,
  ARMORS,
  MAIN_HAND_WEAPONS,
  OFF_HAND_ITEMS,
  RINGS,
} from './equipment';
import { RACE_DEFINITIONS } from './races';
import {
  AptitudeId,
  AttributeKey,
  DerivedUnitStats,
  PrimaryAttributes,
  RaceId,
  UnitLoadout,
} from './types';

export interface AptitudeBaseProfile {
  baseHp: number;
  basePm: number;
  baseAttributes: PrimaryAttributes;
  individualSynergyName: string;
  individualSynergyDesc: string;
  collectiveSynergyName: string;
  collectiveSynergyDesc: string;
}

export const APTITUDE_COMBAT_PROFILES: Record<AptitudeId, AptitudeBaseProfile> = {
  vanguard: {
    baseHp: 66,
    basePm: 5,
    baseAttributes: { FOR: 3, DEX: 2, AGI: 1, INT: 1, VIG: 4 },
    individualSynergyName: 'Ímpeto & Baluarte',
    individualSynergyDesc:
      'Mover 3+ caselas no turno concede +2 DC e +6 Dano Bruto Melee. Escudos e Baluarte reforçam a RD própria e dos aliados adjacentes.',
    collectiveSynergyName: 'Falange & Golpe Coordenado',
    collectiveSynergyDesc:
      'Aliados que atacarem inimigos engajados por um combatente em Baluarte causam +6 de Dano extra.',
  },
  scout: {
    baseHp: 54,
    basePm: 6,
    baseAttributes: { FOR: 1, DEX: 4, AGI: 4, INT: 1, VIG: 1 },
    individualSynergyName: 'Posição Firme',
    individualSynergyDesc:
      'Atacar sem ter se movido no turno ou adjacente a cobertura concede +2 DC e +4 Dano Bruto.',
    collectiveSynergyName: 'Flanqueio Coordenado',
    collectiveSynergyDesc:
      'Inimigos flanqueados por 2+ aliados sofrem -3 Esquiva e -4 na Redução de Dano Física.',
  },
  sorcerer: {
    baseHp: 48,
    basePm: 8,
    baseAttributes: { FOR: 0, DEX: 3, AGI: 2, INT: 5, VIG: 1 },
    individualSynergyName: 'Canalização Elemental',
    individualSynergyDesc:
      'Após conjurar magia de suporte/cura ou ativar Empoderado, sua próxima magia recebe +8 Dano e +2 DC.',
    collectiveSynergyName: 'Ressonância Arcana',
    collectiveSynergyDesc:
      'A até 3 caselas de um aliado com Escudo/Baluarte, recebe +2 na DC mágica e potencializa combos elementais.',
  },
  priest: {
    baseHp: 54,
    basePm: 8,
    baseAttributes: { FOR: 1, DEX: 2, AGI: 2, INT: 4, VIG: 2 },
    individualSynergyName: 'Devoção Dual',
    individualSynergyDesc:
      'Ao curar ou abençoar um aliado, recebe Empoderado (+8 Dano e +2 DC na próxima canalização).',
    collectiveSynergyName: 'Luz & Sombra Coordenadas',
    collectiveSynergyDesc:
      'Magias sagradas destroem mortos-vivos/Sombrios (150%) e maldições profanas amplificam acertos do time.',
  },
  balanced: {
    baseHp: 60,
    basePm: 7,
    baseAttributes: { FOR: 2, DEX: 2, AGI: 2, INT: 2, VIG: 3 },
    individualSynergyName: 'Adaptação em Campo',
    individualSynergyDesc:
      'Pode alternar livremente entre 1H, 2H, Escudos e Catalisadores sem restrições.',
    collectiveSynergyName: 'Tática Versátil',
    collectiveSynergyDesc:
      'Preenche lacunas de flanqueamento, cobertura e suporte em qualquer formação.',
  },
};

export function computeDerivedUnitStats(
  aptitude: AptitudeId,
  raceId: RaceId,
  loadout: UnitLoadout,
  humanBonusAttrs?: [AttributeKey, AttributeKey],
  baseAttributesOverride?: PrimaryAttributes,
  metaBonus?: { hpBonus?: number; magicRdBonus?: number },
): DerivedUnitStats {
  const profile = APTITUDE_COMBAT_PROFILES[aptitude] ?? APTITUDE_COMBAT_PROFILES.balanced;
  const race = RACE_DEFINITIONS[raceId];
  const armor = ARMORS[loadout.armor];
  const mainHand = MAIN_HAND_WEAPONS[loadout.mainHand];
  const isTwoHanded = mainHand.hands === 2;
  const offHand = isTwoHanded ? OFF_HAND_ITEMS.none : OFF_HAND_ITEMS[loadout.offHand];
  const ring = RINGS[loadout.ring];
  const amulet = AMULETS[loadout.amulet];

  const attrs: PrimaryAttributes = baseAttributesOverride
    ? { ...baseAttributesOverride }
    : { ...profile.baseAttributes };
  for (const key of Object.keys(race.attrMods) as AttributeKey[]) {
    attrs[key] += race.attrMods[key] ?? 0;
  }
  if (raceId === 'human' && humanBonusAttrs) {
    const [a, b] = humanBonusAttrs;
    attrs[a] += 1;
    if (b !== a) attrs[b] += 1;
  }

  const maxHp = Math.max(
    24,
    profile.baseHp + attrs.VIG * 6 + ring.maxHpBonus + (metaBonus?.hpBonus ?? 0),
  );
  const maxPm = Math.max(
    4,
    profile.basePm +
      attrs.INT * 2 +
      armor.maxPmBonus +
      mainHand.maxPmBonus +
      offHand.maxPmBonus +
      ring.maxPmBonus,
  );
  const speed = Math.max(
    1,
    3 + Math.floor(attrs.AGI / 4) + race.speedBonus + armor.speedMod,
  );
  const initMod = attrs.AGI * 2 + attrs.DEX + amulet.initBonus;

  const hasShield = !isTwoHanded && Boolean(offHand.isShield);
  const hasDualWield = !isTwoHanded && Boolean(offHand.isWeapon);
  const hasFreeOffHand = !isTwoHanded && offHand.id === 'none';
  const shieldRd = hasShield ? offHand.physicalRd : 0;

  const physicalRd = Math.max(
    0,
    armor.physicalRd +
      offHand.physicalRd +
      attrs.VIG +
      race.physicalRdBonus,
  );
  const magicRd = Math.max(
    0,
    armor.magicRd +
      amulet.magicRdBonus +
      attrs.INT +
      (metaBonus?.magicRdBonus ?? 0),
  );
  const baseFlee =
    2 +
    attrs.AGI +
    race.fleeBonus +
    armor.fleeMod +
    mainHand.fleeMod +
    offHand.fleeMod +
    ring.fleeBonus;

  const attackDcBonus = attrs.DEX + mainHand.dcBonus + offHand.dcBonus + ring.dcBonus;
  const isRangedWeapon = mainHand.range > 1;
  const weaponDamage =
    mainHand.damage +
    (!isRangedWeapon && !mainHand.isMagic ? ring.meleeDamageBonus + offHand.meleeDamageBonus : 0) +
    (isRangedWeapon && offHand.id === 'offhand_pistol' ? offHand.meleeDamageBonus : 0);
  const magicGearDamage = mainHand.magicDamageBonus + offHand.magicDamageBonus;

  return {
    attributes: attrs,
    maxHp,
    maxPm,
    speed,
    initMod,
    physicalRd,
    magicRd,
    baseFlee,
    attackDcBonus,
    weaponDamage,
    magicGearDamage,
    weaponRange: mainHand.range,
    isRangedWeapon,
    shieldRd,
    hasDualWield,
    hasShield,
    hasFreeOffHand,
    isTwoHanded,
  };
}
