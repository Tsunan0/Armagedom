import { getElementMultiplier } from './elements';
import {
  CombatUnit,
  CreatureTag,
  DamageKind,
  ElementType,
  MonsterSubclassDefinition,
  PrimaryAttributes,
  SkillDefinition,
  WeaponCategory,
} from './types';

export interface DerivedWeaponInput {
  weaponCategory: WeaponCategory;
  requirements?: { minLevel?: number };
  inherentElement?: ElementType;
  isMagic?: boolean;
  magicDamageBonus?: number;
}

// ============================================================================
// Bíblia de Modificação — Núcleo Matemático Canônico (Seções 3, 4.1 e 6)
// ============================================================================

/**
 * Arredondamento canônico (Seção 3.4): apenas no Passo 12, metade para cima.
 */
export function roundHalfUp(value: number): number {
  return Math.floor(value + 0.5);
}

/**
 * Seção 4.1 — Fórmula do Grid por Densidade-Alvo de 20%:
 * lado = round(sqrt(entidades / 0.20))
 * Ex: 14 entidades -> round(sqrt(70)) = 8 (8x8).
 */
export function computeCanonicalGridSide(entityCount: number): number {
  const safeCount = Math.max(2, entityCount);
  const rawSide = Math.round(Math.sqrt(safeCount / 0.2));
  return Math.max(7, Math.min(18, rawSide));
}

// ============================================================================
// Seção 6.1 — Valores iniciais de SOR por profissão (eixo adicional)
// ============================================================================

export const PROFESSION_STARTING_SOR: Record<string, number> = {
  thief: 4,
  gunslinger: 3,
  acolyte: 3,
  taekwon: 3,
  swordsman: 2,
  archer: 2,
  mage: 2,
  merchant: 2,
};

export function getStartingSorForProfession(profession?: string): number {
  if (!profession) return 2;
  return PROFESSION_STARTING_SOR[profession] ?? 2;
}

// ============================================================================
// Seção 6.2 — Armas Derivadas (4 Faixas por Requisito de Nível)
// ============================================================================

const WEAPON_CATEGORY_BASE_POWER: Record<WeaponCategory, { base: number; isMagic: boolean }> = {
  dagger_1h: { base: 8, isMagic: false },
  sword_1h: { base: 12, isMagic: false },
  spear_1h: { base: 12, isMagic: false },
  sword_2h: { base: 18, isMagic: false },
  spear_2h: { base: 18, isMagic: false },
  axe_1h: { base: 15, isMagic: false },
  axe_2h: { base: 15, isMagic: false },
  mace_1h: { base: 15, isMagic: false },
  hammer_2h: { base: 15, isMagic: false },
  unarmed: { base: 6, isMagic: false },
  longbow_2h: { base: 11, isMagic: false },
  crossbow_1h: { base: 14, isMagic: false },
  pistol_1h: { base: 10, isMagic: false },
  rifle_2h: { base: 16, isMagic: false },
  staff_2h: { base: 14, isMagic: true },
  wand_1h: { base: 14, isMagic: true },
  holy_symbol_1h: { base: 10, isMagic: true },
};

export function getWeaponTierBand(minLevel?: number): 1 | 2 | 3 | 4 {
  const lv = minLevel ?? 1;
  if (lv <= 1) return 1;
  if (lv <= 3) return 2;
  if (lv <= 5) return 3;
  return 4;
}

/**
 * ATQ/MATQ derivado da arma (Seção 6.2):
 * base * (1 + 0.40 * (faixa - 1))
 * Arma elemental inata recebe +25% de ataque adicional.
 */
export function computeDerivedWeaponPower(weapon: DerivedWeaponInput): {
  atk: number;
  matk: number;
  tierBand: 1 | 2 | 3 | 4;
  isInnateElemental: boolean;
} {
  const meta = WEAPON_CATEGORY_BASE_POWER[weapon.weaponCategory] ?? { base: 10, isMagic: false };
  const tierBand = getWeaponTierBand(weapon.requirements?.minLevel);
  const rawPower = meta.base * (1 + 0.4 * (tierBand - 1));
  const isInnateElemental = Boolean(
    weapon.inherentElement && weapon.inherentElement !== 'Neutro',
  );
  const withElement = isInnateElemental ? rawPower * 1.25 : rawPower;
  const derived = Math.round(withElement);

  if (meta.isMagic || weapon.isMagic) {
    return {
      atk: Math.max(4, Math.round(derived * 0.45)),
      matk: derived,
      tierBand,
      isInnateElemental,
    };
  }
  return {
    atk: derived,
    matk: (weapon.magicDamageBonus ?? 0) > 0 ? Math.round(weapon.magicDamageBonus ?? 0) : 0,
    tierBand,
    isInnateElemental,
  };
}

// ============================================================================
// Seção 3.3 — Fórmulas Canônicas de Atributos & Tempo
// ============================================================================

/**
 * ATQ = ATQ_arma + FOR + floor(FOR/10)^2 + floor(DEX/5) + floor(SOR/3)
 */
export function computeCanonicalPhysicalAtk(
  weaponAtk: number,
  attrs: Pick<PrimaryAttributes, 'FOR' | 'DEX' | 'SOR'>,
): number {
  const forFloor = Math.floor(Math.max(0, attrs.FOR) / 10);
  const dexFloor = Math.floor(Math.max(0, attrs.DEX) / 5);
  const sorFloor = Math.floor(Math.max(0, attrs.SOR ?? 0) / 3);
  return weaponAtk + Math.max(0, attrs.FOR) + forFloor * forFloor + dexFloor + sorFloor;
}

/**
 * MATQ = MATQ_arma + INT + floor(INT/10)^2 + floor(DEX/5)
 */
export function computeCanonicalMagicAtk(
  weaponMatk: number,
  attrs: Pick<PrimaryAttributes, 'INT' | 'DEX'>,
): number {
  const intFloor = Math.floor(Math.max(0, attrs.INT) / 10);
  const dexFloor = Math.floor(Math.max(0, attrs.DEX) / 5);
  return weaponMatk + Math.max(0, attrs.INT) + intFloor * intFloor + dexFloor;
}

/**
 * Seção 6.5.1 — Teto individual de atributo: 10 + Nível
 */
export function computeCanonicalAttributeCap(level: number): number {
  return 10 + Math.max(1, Math.floor(level));
}

/**
 * Seção 6.5.3 — PV Máximo: PV_base + 6*VIG + (Nível - 1) * (2 + VIG)
 */
export function computeCanonicalMaxHp(baseHp: number, vig: number, level = 1): number {
  const safeVig = Math.max(0, vig);
  const safeLv = Math.max(1, Math.floor(level));
  return Math.max(1, Math.round(baseHp + 6 * safeVig + (safeLv - 1) * (2 + safeVig)));
}

/**
 * Seção 6.5.3 — PM Máximo: 6 + 2*INT + (Nível - 1) * (1 + 0.5*INT)
 */
export function computeCanonicalMaxPm(intVal: number, level = 1): number {
  const safeInt = Math.max(0, intVal);
  const safeLv = Math.max(1, Math.floor(level));
  return Math.max(1, Math.floor(6 + 2 * safeInt + (safeLv - 1) * (1 + 0.5 * safeInt)));
}

/**
 * Seção 6.5.3 — Precisão base: 5 + floor(DEX * 1.2)
 */
export function computeCanonicalAccuracy(dex: number): number {
  return 5 + Math.floor(Math.max(0, dex) * 1.2);
}

/**
 * Seção 6.5.3 — Esquiva base: floor(AGI * 0.8) + floor(Nível * 0.25)
 */
export function computeCanonicalFlee(agi: number, level = 1): number {
  return Math.floor(Math.max(0, agi) * 0.8) + Math.floor(Math.max(1, Math.floor(level)) * 0.25);
}

/**
 * Seção 6.5.3 — Cura por habilidade: base * (1 + INT / 40)
 */
export function computeCanonicalHealSkillAmount(baseHeal: number, intVal: number): number {
  return Math.max(0, baseHeal * (1 + Math.max(0, intVal) / 40));
}

/**
 * Seção 6.5.3 — Cura de poção: base * (1 + VIG / 50)
 */
export function computeCanonicalPotionHealAmount(baseHeal: number, vig: number): number {
  return Math.max(0, baseHeal * (1 + Math.max(0, vig) / 50));
}

/**
 * Seção 6.5.3 — Resistência a status vinda de VIG: min(50, floor(VIG * 1.5))
 */
export function computeCanonicalStatusResistFromVig(vig: number): number {
  return Math.min(50, Math.floor(Math.max(0, vig) * 1.5));
}

/**
 * Seção 6.5.3 — Chance de proc: min(25, 5 + floor(SOR / 5))
 */
export function computeCanonicalProcChancePct(sor: number): number {
  return Math.min(25, 5 + Math.floor(Math.max(0, sor) / 5));
}

/**
 * Seção 6.5.6 — Patamar quadrático para FOR e INT: floor(valor / 10)^2
 */
export function computeQuadraticTierBonus(value: number): number {
  const step = Math.floor(Math.max(0, value) / 10);
  return step * step;
}

/**
 * Fator de defesa (Seção 3.3 / 6.5.5): 1 - DEF / (DEF + 50)
 */
export function computeCanonicalDefenseFactor(def: number): number {
  const safeDef = Math.max(0, def);
  return 1 - safeDef / (safeDef + 50);
}

/**
 * Chance de acerto (Seção 3.3 / 6.5.5): clamp(95 + Precisão - Esquiva, 5, 100)
 */
export function computeCanonicalHitChancePct(accuracy: number, flee: number): number {
  return Math.max(5, Math.min(100, 95 + accuracy - flee));
}

/**
 * Seção 6.5.3 / 6.5.4 — Tempo de conjuração (revisado):
 * t_conj = 0.5 * PA * (1 - min(0.75, DEX / 60))
 */
export function computeCanonicalCastTimeSec(paCost: number, dex: number): number {
  if (paCost <= 0) return 0;
  const dexFactor = 1 - Math.min(0.75, Math.max(0, dex) / 60);
  return Number((0.5 * paCost * dexFactor).toFixed(3));
}

/**
 * Fator de redução de conjuração (0.25..1.0) com divisor 60 (Seção 6.5.4)
 */
export function computeCanonicalCastTimeFactor(dex: number): number {
  return 1 - Math.min(0.75, Math.max(0, dex) / 60);
}

/**
 * Intervalo de ataque básico (Seção 6.5.3): max(0.30s, 1.0s / (1 + AGI / 100))
 */
export function computeCanonicalAttackIntervalSec(agi: number): number {
  const safeAgi = Math.max(0, agi);
  return Math.max(0.3, 1.0 / (1 + safeAgi / 100));
}

/**
 * RD derivada canônica (Decisão 20 / Seção 6.4): round(0.75 * DEF)
 */
export function computeCanonicalRdFromDef(def: number): number {
  return Math.max(0, Math.round(0.75 * Math.max(0, def)));
}

/**
 * Seção 6.5.3 / 6.5.5 — Esquiva Perfeita:
 * floor(SOR / 10)% + gearBonus (teto de 30% fora de buff temporário)
 */
export function computeCanonicalPerfectDodgePct(
  sor: number,
  gearBonus = 0,
  tempBuffBonus = 0,
): number {
  const baseCapped = Math.min(
    30,
    Math.max(0, Math.floor(Math.max(0, sor) / 10) + Math.max(0, Math.floor(gearBonus))),
  );
  return Math.min(60, baseCapped + Math.max(0, tempBuffBonus));
}

/**
 * Seção 6.5.3 / 6.5.5 — Chance de crítico:
 * 1 + floor(SOR / 2) - floor(SOR_alvo / 4), entre 0% e 75%
 */
export function computeCanonicalCritChancePct(
  attackerSor: number,
  defenderSor: number,
  gearCritBonus = 0,
): number {
  const raw =
    1 +
    Math.floor(Math.max(0, attackerSor) / 2) -
    Math.floor(Math.max(0, defenderSor) / 4) +
    gearCritBonus;
  return Math.max(0, Math.min(75, raw));
}

/**
 * Multiplicador de dano crítico (Seção 6.5.3 / 6.5.5): min(2.00, 1.40 + bonusSet)
 */
export function computeCanonicalCritMultiplier(setCritDamageBonus = 0): number {
  return Math.min(2.0, 1.4 + Math.max(0, setCritDamageBonus));
}

// ============================================================================
// Seção 6.3 — Multiplicadores de Habilidade
// ============================================================================

export function inferSkillTier(skill: SkillDefinition): 1 | 2 | 3 {
  if (skill.category === 'maneuver' || skill.isBasicAttack) return 1;
  const cd = skill.cooldown ?? 0;
  const pm = skill.pmCost ?? 0;
  const pa = skill.paCost ?? 1;
  if (cd >= 3 || pm >= 7 || pa >= 3) return 3;
  if (cd >= 2 || pm >= 4 || pa >= 2) return 2;
  return 1;
}

/**
 * Habilidades de classe: 1.00 + 0.20*Tier + 0.10*(Nv-1) + 0.05*Tier*(Nv-1)
 * Habilidades de monstro: 1.00 se recarga == 0, senão min(2.50, 1.00 + 0.30*(PA-1) + 0.10*floor(Nv/10))
 * Área 3x3: ×0.70
 * Múltiplos golpes (hits > 1): ×(1 + 0.15*(hits-1)) / hits por golpe
 */
export function computeCanonicalSkillMultiplier(
  skill: SkillDefinition,
  actor: Pick<CombatUnit, 'isMonster' | 'level' | 'bestiaryLevel'>,
): { perHitMult: number; totalMult: number; hits: number } {
  const hits = Math.max(1, skill.multiHitCount ?? 1);
  let baseMult = 1.0;

  if (skill.isBasicAttack) {
    baseMult = 1.0;
  } else if (actor.isMonster || skill.category === 'monster') {
    if ((skill.cooldown ?? 0) === 0 && !skill.pmCost) {
      baseMult = 1.0;
    } else {
      const lv = actor.bestiaryLevel ?? actor.level ?? 1;
      baseMult = Math.min(
        2.5,
        1.0 + 0.3 * Math.max(0, (skill.paCost ?? 1) - 1) + 0.1 * Math.floor(lv / 10),
      );
    }
  } else {
    const tier = inferSkillTier(skill);
    const skLvl = Math.max(1, Math.min(3, skill.skillLevel ?? 1));
    baseMult = 1.0 + 0.2 * tier + 0.1 * (skLvl - 1) + 0.05 * tier * (skLvl - 1);
  }

  // Área 3x3 / 2x2 multiplica por 0.70
  const isArea3x3 =
    skill.targetType === 'area_3x3' ||
    skill.targetType === 'area_3x3_self' ||
    skill.targetType === 'area_2x2';
  if (isArea3x3) {
    baseMult *= 0.7;
  }

  if (hits > 1) {
    const totalMult = baseMult * (1 + 0.15 * (hits - 1));
    return { perHitMult: totalMult / hits, totalMult, hits };
  }

  return { perHitMult: baseMult, totalMult: baseMult, hits: 1 };
}

// ============================================================================
// Seção 6.4 — Derivação Canônica de Valores do Bestiário
// ============================================================================

const MONSTER_RACE_DEF_FACTOR: Record<string, number> = {
  inseto: 1.15,
  amorfo: 1.1,
  humanoide: 1.0,
  anjo: 1.0,
  bruto: 0.95,
  'morto-vivo': 0.95,
  morto_vivo: 0.95,
  demônio: 0.95,
  demonio: 0.95,
  planta: 0.9,
  peixe: 0.9,
};

function normalizeRaceKey(race?: string): string {
  return (race ?? 'humanoide').trim().toLowerCase();
}

export interface DerivedBestiaryStats {
  def: number;
  defm: number;
  flee: number;
  accuracy: number;
  rd: number;
  sor: number;
  speed: number;
  range: number;
  atk: number;
  matk: number;
  creatureTags: CreatureTag[];
}

export function deriveBestiaryCanonicalStats(
  sub: MonsterSubclassDefinition,
): DerivedBestiaryStats {
  const budget = Math.max(1, sub.budget ?? (sub.isBoss ? 10 : 2));
  const level = Math.max(1, sub.bestiaryLevel ?? Math.max(1, budget * 4));
  const raceKey = normalizeRaceKey(sub.monsterRace);
  const raceFactor = MONSTER_RACE_DEF_FACTOR[raceKey] ?? 1.0;

  const hasMagicOrAreaSkill = sub.skills.some(
    (s) =>
      s.damageKind === 'magic' ||
      s.targetType === 'area_3x3' ||
      s.targetType === 'area_3x3_self' ||
      s.targetType === 'area_2x2',
  );
  const isHighDefmRace =
    raceKey === 'demônio' || raceKey === 'demonio' || raceKey === 'amorfo' || hasMagicOrAreaSkill;

  const def = Math.max(1, Math.round((2 + 2 * budget) * raceFactor));
  const defm = Math.max(1, Math.round(def * (isHighDefmRace ? 1.15 : 0.85)));
  const flee = Math.max(1, Math.round(0.45 * level));
  const accuracy = Math.max(1, Math.round(2 + 0.2 * level));
  const rd = computeCanonicalRdFromDef(def);

  const sorMod = raceKey === 'inseto' ? 1 : raceKey === 'amorfo' ? -1 : 0;
  const sor = Math.max(1, Math.round(1 + 0.1 * level) + sorMod);

  let speed = 4;
  if (sub.aiProfile === 'sentinel' || sub.aiProfile === 'static_incubator' || sub.speed === 0) {
    speed = 0;
  } else if (sub.canFly) {
    speed = 5;
  } else if (
    raceKey === 'morto-vivo' ||
    raceKey === 'morto_vivo' ||
    raceKey === 'amorfo' ||
    raceKey === 'planta'
  ) {
    speed = 3;
  }

  let range = sub.range ?? 1;
  if (sub.id === 'esqueleto_arqueiro') range = 6;
  else if (sub.id === 'rabo_de_verme') range = 2;
  else if (sub.aiProfile === 'sentinel') range = Math.max(4, range);
  else if (sub.isRanged) range = Math.max(4, range);

  // Monster ATQ / MATQ derived cleanly from Budget + attributes so damage matches the canonical DEF/RD curve
  const baseWeaponAtk = Math.round(6 + budget * 2.4 + Math.floor(level / 8));
  const baseWeaponMatk = Math.round(6 + budget * 2.2 + Math.floor(level / 8));
  const atk = computeCanonicalPhysicalAtk(baseWeaponAtk, {
    FOR: sub.attributes.FOR,
    DEX: sub.attributes.DEX,
    SOR: sor,
  });
  const matk = computeCanonicalMagicAtk(baseWeaponMatk, {
    INT: sub.attributes.INT,
    DEX: sub.attributes.DEX,
  });

  const creatureTags: CreatureTag[] = [];
  if (raceKey === 'morto-vivo' || raceKey === 'morto_vivo') creatureTags.push('Morto-Vivo');
  if (sub.incorporeal) {
    creatureTags.push('Incorpóreo');
    creatureTags.push('Fantasma');
  }
  if (sub.element !== 'Neutro' && raceKey === 'amorfo') creatureTags.push('Elemental');

  return {
    def,
    defm,
    flee,
    accuracy,
    rd,
    sor,
    speed,
    range,
    atk,
    matk,
    creatureTags,
  };
}

// ============================================================================
// Seção 3.6 — PRNG Determinístico + Shuffle Bag por Unidade e Canal
// ============================================================================

export type ShuffleChannel = 'perfect_dodge' | 'crit' | 'hit' | 'status_resist' | 'proc';

export interface ShuffleBagEntry {
  probBucket: number; // integer 0..100
  cards: boolean[];
  cursor: number;
}

export interface DeterministicRngState {
  seed: number;
  state: number;
  bags: Record<string, ShuffleBagEntry>;
}

/**
 * FNV-1a 32-bit hash para gerar semente determinística da batalha (Seção 3.6).
 */
export function hashStringToSeed(input: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0) || 0x1337beef;
}

export function createDeterministicRngState(seed: number): DeterministicRngState {
  const safeSeed = (seed >>> 0) || 0x1337beef;
  return {
    seed: safeSeed,
    state: safeSeed,
    bags: {},
  };
}

export function cloneDeterministicRngState(
  rng?: DeterministicRngState,
  fallbackSeed = 0x1337beef,
): DeterministicRngState {
  if (!rng) return createDeterministicRngState(fallbackSeed);
  const bags: Record<string, ShuffleBagEntry> = {};
  for (const [k, v] of Object.entries(rng.bags)) {
    bags[k] = {
      probBucket: v.probBucket,
      cards: [...v.cards],
      cursor: v.cursor,
    };
  }
  return {
    seed: rng.seed,
    state: rng.state,
    bags,
  };
}

/**
 * Próximo float determinístico em [0, 1) (Mulberry32).
 */
export function nextDeterministicFloat(rng: DeterministicRngState): number {
  let t = (rng.state = (rng.state + 0x6d2b79f5) | 0);
  t = Math.imul(t ^ (t >>> 15), 1 | t);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function buildShuffledBag(probPct: number, rng: DeterministicRngState): ShuffleBagEntry {
  const clamped = Math.max(0, Math.min(100, Math.round(probPct)));
  const p = clamped / 100;
  // Tamanho = clamp(round(1 / min(p, 1-p)), 10, 20) — Seção 3.6
  const effectiveP = p > 0 && p < 1 ? Math.min(p, 1 - p) : 0.1;
  const size = Math.max(10, Math.min(20, Math.round(1 / effectiveP)));
  const trueCount = Math.max(0, Math.min(size, Math.round(p * size)));
  const cards: boolean[] = [];
  for (let i = 0; i < size; i++) {
    cards.push(i < trueCount);
  }
  // Fisher-Yates determinístico
  for (let i = cards.length - 1; i > 0; i--) {
    const j = Math.floor(nextDeterministicFloat(rng) * (i + 1));
    const tmp = cards[i];
    cards[i] = cards[j];
    cards[j] = tmp;
  }
  return {
    probBucket: clamped,
    cards,
    cursor: 0,
  };
}

/**
 * Seção 6.5.8 (revisado) — Consome 1 bolinha do Shuffle Bag da unidade/canal.
 * Probabilidade < 5% usa rolagem determinística independente (sem saco).
 * Probabilidade >= 5% usa saco embaralhado de tamanho clamp(10, 20, round(1/p)).
 */
export function drawFromShuffleBag(
  rng: DeterministicRngState,
  unitId: string,
  channel: ShuffleChannel,
  probPct: number,
): boolean {
  const safePct = Math.max(0, Math.min(100, probPct));
  if (safePct <= 0) return false;
  if (safePct >= 100) return true;
  if (safePct < 5) {
    return nextDeterministicFloat(rng) * 100 < safePct;
  }

  const clamped = Math.max(5, Math.min(99, Math.round(safePct)));
  const key = `${unitId}:${channel}`;
  let bag = rng.bags[key];
  // Remonta saco ao iniciar, ao esvaziar ou se a probabilidade mudou significativamente (> 4pp)
  if (!bag || bag.cursor >= bag.cards.length || Math.abs(bag.probBucket - clamped) > 4) {
    bag = buildShuffledBag(clamped, rng);
    rng.bags[key] = bag;
  }
  const result = bag.cards[bag.cursor];
  bag.cursor += 1;
  return result;
}

// ============================================================================
// Seção 3.2 — Pipeline Canônico de 13 Etapas
// ============================================================================

export interface CanonicalDamageInput {
  attacker: CombatUnit;
  defender: CombatUnit;
  skill: SkillDefinition;
  damageKind: DamageKind;
  attackElement: ElementType;
  isBasicAttack: boolean;
  /** Multiplicador de tamanho (Passo 7) */
  sizeMult?: number;
  /** Multiplicador de terreno: elevação / cobertura (Passo 8) */
  terrainMult?: number;
  /** Bônus extra de dano base da habilidade (passivas, sinergias) */
  extraFlatBase?: number;
  /** Bônus extra de chance de acerto/esquiva/crítico de buffs */
  accuracyBonus?: number;
  fleeBonus?: number;
  perfectDodgeBonus?: number;
  critChanceBonus?: number;
  critDamageBonus?: number;
  /** Modificador extra de DEF / RD por buffs/debuffs */
  defBonus?: number;
  rdBonus?: number;
  rng: DeterministicRngState;
}

export interface CanonicalDamageResult {
  outcome: 'perfect_dodge' | 'miss' | 'immune' | 'absorb' | 'hit' | 'crit';
  finalDamage: number;
  absorbedHeal: number;
  isCrit: boolean;
  hitChancePct: number;
  perfectDodgePct: number;
  critChancePct: number;
  baseDamage: number;
  elementMult: number;
  sizeMult: number;
  terrainMult: number;
  defenseValue: number;
  defenseFactor: number;
  critMult: number;
  rdValue: number;
  effectiveRd: number;
  skillMult: number;
}

/**
 * Executa exatamente os Passos 2 a 12 do Pipeline Canônico (Seção 3.2).
 * Passo 1 (Elegibilidade) deve ser validado antes; Passo 13 (Condições) é executado após o acerto.
 */
export function resolveCanonicalDamagePipeline(
  input: CanonicalDamageInput,
): CanonicalDamageResult {
  const {
    attacker,
    defender,
    skill,
    damageKind,
    attackElement,
    isBasicAttack,
    rng,
  } = input;

  const sizeMult = input.sizeMult ?? 1.0;
  const terrainMult = input.terrainMult ?? 1.0;
  const isMagic = damageKind === 'magic';

  const attackerSor = attacker.attributes.SOR ?? 2;
  const defenderSor = defender.attributes.SOR ?? 2;

  const accuracy =
    (attacker.accuracy ??
      (computeCanonicalAccuracy(attacker.attributes.DEX) +
        Math.max(0, attacker.attackDcBonus - attacker.attributes.DEX))) +
    (input.accuracyBonus ?? 0);
  const flee = (defender.baseFlee ?? 1) + (input.fleeBonus ?? 0);
  const hitChancePct = computeCanonicalHitChancePct(accuracy, flee);

  // Separação limpa: floor(SOR/10)% calculado aqui + bônus de equipamento (sem dupla contagem)
  const perfectDodgePct =
    !isMagic && isBasicAttack
      ? computeCanonicalPerfectDodgePct(
          defenderSor,
          defender.perfectDodgeGearBonus ?? 0,
          input.perfectDodgeBonus ?? 0,
        )
      : 0;

  const critChancePct = !isMagic
    ? computeCanonicalCritChancePct(
        attackerSor,
        defenderSor,
        (attacker.critChanceBonus ?? 0) + (input.critChanceBonus ?? 0),
      )
    : 0;

  // Passo 2 — Esquiva Perfeita (só via física + ataque básico)
  if (!isMagic && isBasicAttack && perfectDodgePct > 0) {
    const dodgedPerfect = drawFromShuffleBag(rng, defender.id, 'perfect_dodge', perfectDodgePct);
    if (dodgedPerfect) {
      return {
        outcome: 'perfect_dodge',
        finalDamage: 0,
        absorbedHeal: 0,
        isCrit: false,
        hitChancePct,
        perfectDodgePct,
        critChancePct,
        baseDamage: 0,
        elementMult: 1,
        sizeMult,
        terrainMult,
        defenseValue: 0,
        defenseFactor: 1,
        critMult: 1,
        rdValue: 0,
        effectiveRd: 0,
        skillMult: 1,
      };
    }
  }

  // Passo 3 — Crítico (só via física)
  let isCrit = false;
  if (!isMagic && critChancePct > 0) {
    isCrit = drawFromShuffleBag(rng, attacker.id, 'crit', critChancePct);
  }

  // Passo 4 — Esquiva Normal (só via física; pulado em Crítico)
  if (!isMagic && !isCrit) {
    const didHit = drawFromShuffleBag(rng, attacker.id, 'hit', hitChancePct);
    if (!didHit) {
      return {
        outcome: 'miss',
        finalDamage: 0,
        absorbedHeal: 0,
        isCrit: false,
        hitChancePct,
        perfectDodgePct,
        critChancePct,
        baseDamage: 0,
        elementMult: 1,
        sizeMult,
        terrainMult,
        defenseValue: 0,
        defenseFactor: 1,
        critMult: 1,
        rdValue: 0,
        effectiveRd: 0,
        skillMult: 1,
      };
    }
  }

  // Passo 5 — Dano base: ATQ (ou MATQ) × multiplicador da habilidade
  const { perHitMult } = computeCanonicalSkillMultiplier(skill, attacker);
  const atkStat = isMagic
    ? (attacker.matk ?? computeCanonicalMagicAtk(attacker.magicGearDamage, attacker.attributes))
    : (attacker.atk ?? computeCanonicalPhysicalAtk(attacker.weaponDamage, attacker.attributes));
  const baseDamage = (atkStat + (input.extraFlatBase ?? 0)) * perHitMult;

  // Passo 6 — Elemento (Matriz de 7 elementos + exceções de Imunidade / Absorção)
  if (defender.immuneElements?.includes(attackElement)) {
    return {
      outcome: 'immune',
      finalDamage: 0,
      absorbedHeal: 0,
      isCrit,
      hitChancePct,
      perfectDodgePct,
      critChancePct,
      baseDamage,
      elementMult: 0,
      sizeMult,
      terrainMult,
      defenseValue: 0,
      defenseFactor: 1,
      critMult: 1,
      rdValue: 0,
      effectiveRd: 0,
      skillMult: perHitMult,
    };
  }

  const isAbsorbed = Boolean(defender.absorbElements?.includes(attackElement));
  const elementMult = isAbsorbed ? 1.0 : getElementMultiplier(attackElement, defender.element);

  let current = baseDamage * elementMult;

  // Passo 7 — Tamanho
  current *= sizeMult;

  // Passo 8 — Terreno (elevação / cobertura)
  current *= terrainMult;

  // Passo 9 — Defesa (pulado quando Passo 3 deu Crítico)
  const defenseValue = Math.max(
    0,
    (isMagic
      ? (defender.defm ?? defender.magicRd)
      : (defender.def ?? defender.physicalRd)) + (input.defBonus ?? 0),
  );
  const defenseFactor = isCrit ? 1.0 : computeCanonicalDefenseFactor(defenseValue);
  current *= defenseFactor;

  // Passo 10 — Crítico (só no caminho crítico)
  const critMult = isCrit
    ? computeCanonicalCritMultiplier(
        (attacker.critDamageBonus ?? 0) + (input.critDamageBonus ?? 0),
      )
    : 1.0;
  current *= critMult;

  // Passo 11 — RD: subtrai min(RD, metade do dano corrente) — vale sempre, inclusive em crítico
  const rawRd = isMagic
    ? (defender.magicRd ?? computeCanonicalRdFromDef(defenseValue))
    : (defender.physicalRd ?? computeCanonicalRdFromDef(defenseValue));
  const rdValue = Math.max(0, rawRd + (input.rdBonus ?? 0));
  const effectiveRd = Math.min(rdValue, current * 0.5);
  current -= effectiveRd;

  // Passo 12 — Piso mínimo 1 + arredondamento metade para cima (apenas aqui!)
  const rounded = Math.max(1, roundHalfUp(current));

  if (isAbsorbed) {
    return {
      outcome: 'absorb',
      finalDamage: 0,
      absorbedHeal: rounded,
      isCrit: false,
      hitChancePct,
      perfectDodgePct,
      critChancePct,
      baseDamage,
      elementMult: -1,
      sizeMult,
      terrainMult,
      defenseValue,
      defenseFactor,
      critMult: 1,
      rdValue,
      effectiveRd,
      skillMult: perHitMult,
    };
  }

  return {
    outcome: isCrit ? 'crit' : 'hit',
    finalDamage: rounded,
    absorbedHeal: 0,
    isCrit,
    hitChancePct,
    perfectDodgePct,
    critChancePct,
    baseDamage,
    elementMult,
    sizeMult,
    terrainMult,
    defenseValue,
    defenseFactor,
    critMult,
    rdValue,
    effectiveRd,
    skillMult: perHitMult,
  };
}
