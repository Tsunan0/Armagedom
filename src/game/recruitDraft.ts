import {
  AMULETS,
  ARMORS,
  createDefaultUnitDraft,
  generateApprenticeLoadout,
  inferElementForDraft,
  MAIN_HAND_WEAPONS,
  OFF_HAND_ITEMS,
  RARITY_LABELS,
  RINGS,
  sanitizeLoadoutForCombatant,
} from './equipment';
import {
  canImbueElementOnItem,
  formatRefinedName,
  rollRarityBonuses,
} from './itemInstances';
import { PROFESSION_DEFINITIONS, PROFESSION_ORDER } from './professions';
import { getDefaultHumanAttrsForProfession } from './races';
import {
  canInvestSkillPoint,
  getTotalSkillPointsForLevel,
  HERO_XP_THRESHOLDS,
  investSkillPointInDraft,
  SKILL_TREES,
} from './skillTree';
import {
  AmuletId,
  AttributeKey,
  ElementType,
  ItemRarity,
  MetaProgressState,
  PrimaryAttributes,
  ProfessionId,
  RingId,
  UnitCustomizationDraft,
} from './types';

export const RECRUIT_STARTING_GOLD = 200;
export const CAMPAIGN_RECRUIT_CONTRACT_POINTS = 4;
export const CAMPAIGN_MAX_INITIAL_HEROES = 3;
export const GOLD_PER_LEFTOVER_CONTRACT_POINT = 45;

export type RecruitTier = 'low' | 'mid' | 'high';

export interface RecruitCandidate {
  id: string;
  tier: RecruitTier;
  tierLabel: string;
  cost: number;
  draft: UnitCustomizationDraft;
  learnedSkillNames: string[];
  equipmentLines: string[];
}

const RECRUIT_HERO_NAMES = [
  'Aldric',
  'Kaelen',
  'Lyra',
  'Soren',
  'Isolde',
  'Bram',
  'Vesper',
  'Talia',
  'Dorian',
  'Freya',
  'Garrick',
  'Mirella',
  'Rowan',
  'Cedric',
  'Nadia',
  'Orin',
  'Selene',
  'Cassian',
  'Elowen',
  'Ragnar',
  'Helena',
  'Valen',
  'Astrid',
  'Lucian',
];

const IMBUE_ELEMENTS: ElementType[] = ['Fogo', 'Água', 'Vento', 'Terra', 'Sagrado', 'Sombrio'];

const ATTR_KEYS: AttributeKey[] = ['FOR', 'DEX', 'AGI', 'INT', 'VIG', 'SOR'];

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

function pickRng<T>(arr: T[], rng: () => number): T {
  return arr[Math.floor(rng() * arr.length)];
}

function shuffleRng<T>(arr: T[], rng: () => number): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function rollAttributesForRecruit(
  profession: ProfessionId,
  level: number,
  rng: () => number,
): { base: PrimaryAttributes; allocated: Partial<Record<AttributeKey, number>> } {
  const base = { ...PROFESSION_DEFINITIONS[profession].baseAttributes };
  const primary: AttributeKey[] = [...getDefaultHumanAttrsForProfession(profession)];

  // Mild natural variation across recruits (+/- 1)
  for (let i = 0; i < 2; i++) {
    const up = pickRng(ATTR_KEYS, rng);
    const down = pickRng(ATTR_KEYS, rng);
    if (up !== down && base[down] > 2) {
      base[up] += 1;
      base[down] -= 1;
    }
  }

  // Level growth: higher-level recruits arrive with (level - 1) attribute points pre-distributed
  // in allocatedAttributes so Respec refunds them cleanly alongside skill points.
  const allocated: Partial<Record<AttributeKey, number>> = {};
  const levelBonusPoints = Math.max(0, (level - 1) *2);
  for (let i = 0; i < levelBonusPoints; i++) {
    const stat: AttributeKey =
      rng() < 0.72
        ? pickRng(primary, rng)
        : rng() < 0.65
          ? 'VIG'
          : pickRng(ATTR_KEYS, rng);
    allocated[stat] = (allocated[stat] ?? 0) + 1;
  }

  return { base, allocated };
}

function autoInvestAllSkillPoints(
  draft: UnitCustomizationDraft,
  rng: () => number,
): { draft: UnitCustomizationDraft; learnedSkillNames: string[] } {
  const tree = SKILL_TREES[draft.profession] ?? [];
  let cur = { ...draft, skills: { ...(draft.skills ?? {}) } };

  let safety = 0;
  while ((cur.skillPoints ?? 0) > 0 && safety < 24) {
    safety++;
    const available = tree.filter(
      (n) => canInvestSkillPoint(cur.profession, cur.skills, cur.skillPoints ?? 0, n.id).ok,
    );
    if (available.length === 0) break;

    // Prefer learning at least 1 active skill first so every recruit has an active kit
    const hasAnyActive = tree.some(
      (n) => n.kind === 'active' && (cur.skills?.[n.id] ?? 0) > 0,
    );
    const activePool = available.filter((n) => n.kind === 'active');
    const pool = !hasAnyActive && activePool.length > 0 ? activePool : available;

    // Slightly favor unlocking new skills / higher tiers over dumping all points into one node
    const unlearned = pool.filter((n) => (cur.skills?.[n.id] ?? 0) === 0);
    const picked =
      unlearned.length > 0 && rng() < 0.72
        ? pickRng(unlearned, rng)
        : pickRng(pool, rng);

    cur = investSkillPointInDraft(cur, picked.id);
  }

  const learnedSkillNames: string[] = [];
  for (const node of tree) {
    const lvl = cur.skills?.[node.id] ?? 0;
    if (lvl > 0) {
      learnedSkillNames.push(node.maxLevel > 1 ? `${node.name} Nv${lvl}` : node.name);
    }
  }

  return { draft: cur, learnedSkillNames };
}

/**
 * Generates 8 randomized, fully built recruitable heroes (distinct classes) for the 200g starting draft:
 * - 4 Low-tier (Lv 1–2, 60–80g each; 3 cheapest guaranteed <= 200g total)
 * - 2 Mid-tier (Lv 2–3, 90–110g each; both together guaranteed <= 200g total)
 * - 2 High-tier (Lv 3–4, 120–140g each; cheapest High + cheapest Low guaranteed <= 200g total)
 */
export function generateInitialRecruitPool(
  seed: number,
  mode: 'act1' | 'tower',
  meta?: MetaProgressState,
): RecruitCandidate[] {
  const rng = mulberry32((seed ^ (mode === 'tower' ? 0x51a9c3d7 : 0x2b8f71e5)) >>> 0);
  const professions = shuffleRng([...PROFESSION_ORDER], rng);
  const names = shuffleRng([...RECRUIT_HERO_NAMES], rng);

  // Pre-roll guaranteed budget-compatible slot specs (4 low, 2 mid, 2 high)
  const lowCost1 = 60 + Math.floor(rng() * 5); // 60–64
  const lowCost2 = 64 + Math.floor(rng() * 5); // 64–68
  const lowCost3 = Math.min(200 - lowCost1 - lowCost2, 68 + Math.floor(rng() * 5)); // guarantees low1+low2+low3 <= 200
  const lowCost4 = 72 + Math.floor(rng() * 9); // 72–80

  const midCost1 = 90 + Math.floor(rng() * 9); // 90–98
  const midCost2 = Math.min(200 - midCost1, 98 + Math.floor(rng() * 11)); // 98–108, guarantees mid1+mid2 <= 200

  const highCost1 = 120 + Math.floor(rng() * 11); // 120–130 (high1 + low1 <= 194 <= 200)
  const highCost2 = Math.min(200 - lowCost1, 130 + Math.floor(rng() * 11)); // 130–140 (high2 + low1 <= 200)

  const slotSpecs: Array<{
    tier: RecruitTier;
    tierLabel: string;
    level: number;
    cost: number;
  }> =
    mode === 'act1'
      ? [
          // Confirmed Campaign Ponto 0 Budget: 4 Contract Points, max 3 heroes (Nv1=1pt, Nv2=2pts, Nv3=3pts)
          { tier: 'low', tierLabel: 'Recruta Nv 1', level: 1, cost: 1 },
          { tier: 'low', tierLabel: 'Recruta Nv 1', level: 1, cost: 1 },
          { tier: 'low', tierLabel: 'Recruta Nv 1', level: 1, cost: 1 },
          { tier: 'low', tierLabel: 'Recruta Nv 1', level: 1, cost: 1 },
          { tier: 'mid', tierLabel: 'Veterano Nv 2', level: 2, cost: 2 },
          { tier: 'mid', tierLabel: 'Veterano Nv 2', level: 2, cost: 2 },
          { tier: 'high', tierLabel: 'Campeão Nv 3', level: 3, cost: 3 },
          { tier: 'high', tierLabel: 'Campeão Nv 3', level: 3, cost: 3 },
        ]
      : [
          { tier: 'low', tierLabel: 'Recruta', level: 1, cost: lowCost1 },
          { tier: 'low', tierLabel: 'Recruta', level: rng() < 0.45 ? 2 : 1, cost: lowCost2 },
          { tier: 'low', tierLabel: 'Recruta', level: 2, cost: Math.max(60, lowCost3) },
          { tier: 'low', tierLabel: 'Recruta', level: 2, cost: Math.min(80, lowCost4) },
          { tier: 'mid', tierLabel: 'Veterano', level: rng() < 0.4 ? 2 : 3, cost: midCost1 },
          { tier: 'mid', tierLabel: 'Veterano', level: 3, cost: Math.max(90, Math.min(110, midCost2)) },
          { tier: 'high', tierLabel: 'Campeão', level: rng() < 0.35 ? 3 : 4, cost: highCost1 },
          { tier: 'high', tierLabel: 'Campeão', level: 4, cost: Math.max(120, Math.min(140, highCost2)) },
        ];

  const tavernLvl = meta?.buildings.mercenaryTavern ?? 0;
  const xpBonusMult = mode === 'act1' && tavernLvl >= 2 ? 1.15 : 1.0;

  const candidates: RecruitCandidate[] = [];

  for (let i = 0; i < 8; i++) {
    const spec = slotSpecs[i];
    const prof = professions[i % professions.length];
    const firstName = names[i % names.length];
    const profLabel = PROFESSION_DEFINITIONS[prof].name;

    // 1–4. Super-basic "de Aprendiz" starter equipment coherent with class, always NO ring & NO amulet
    const apprenticeLoadout = generateApprenticeLoadout(prof, rng, true);
    const mainHand = apprenticeLoadout.mainHand;
    const offHand = apprenticeLoadout.offHand;
    const armor = apprenticeLoadout.armor;
    const ring: RingId = 'none';
    const amulet: AmuletId = 'none';

    // 5. Refinements & Elemental Imbue for Mid/High tiers
    const mainHandRefine =
      mainHand === 'unarmed_fists'
        ? 0
        : spec.tier === 'high'
          ? rng() < 0.55
            ? 2
            : 1
          : spec.tier === 'mid' && rng() < 0.55
            ? 1
            : 0;
    const armorRefine =
      spec.tier === 'high'
        ? rng() < 0.5
          ? 2
          : 1
        : spec.tier === 'mid' && rng() < 0.45
          ? 1
          : 0;
    const offHandRefine =
      offHand !== 'none' &&
      Boolean(OFF_HAND_ITEMS[offHand]?.isShield) &&
      spec.tier === 'high' &&
      rng() < 0.5
        ? 1
        : 0;

    const rollRecruitSlotRarity = (): ItemRarity => {
      if (spec.tier === 'high') {
        const r = rng();
        if (r < 0.25) return 'epic';
        if (r < 0.75) return 'rare';
        return 'normal';
      }
      if (spec.tier === 'mid') {
        return rng() < 0.4 ? 'rare' : 'normal';
      }
      return 'normal';
    };

    const mainHandRarity: ItemRarity =
      mainHand === 'unarmed_fists' ? 'normal' : rollRecruitSlotRarity();
    const mainHandBonuses = rollRarityBonuses(mainHandRarity, 'mainHand', mainHand, rng);
    const armorRarity: ItemRarity = rollRecruitSlotRarity();
    const armorBonuses = rollRarityBonuses(armorRarity, 'armor', armor, rng);
    const offHandRarity: ItemRarity =
      offHand === 'none' ? 'normal' : spec.tier === 'high' && rng() < 0.4 ? 'rare' : 'normal';
    const offHandBonuses = rollRarityBonuses(offHandRarity, 'offHand', offHand, rng);
    const ringRarity: ItemRarity =
      ring === 'none' ? 'normal' : spec.tier === 'high' && rng() < 0.35 ? 'rare' : 'normal';
    const ringBonuses = rollRarityBonuses(ringRarity, 'ring', ring, rng);
    const amuletRarity: ItemRarity =
      amulet === 'none' ? 'normal' : spec.tier === 'high' && rng() < 0.35 ? 'rare' : 'normal';
    const amuletBonuses = rollRarityBonuses(amuletRarity, 'amulet', amulet, rng);

    const imbuedElement: ElementType | undefined =
      spec.tier === 'high' &&
      canImbueElementOnItem('mainHand', mainHand) &&
      rng() < 0.45
        ? pickRng(IMBUE_ELEMENTS, rng)
        : undefined;
    const armorElement: ElementType | undefined =
      spec.tier === 'high' && rng() < 0.35 ? pickRng(IMBUE_ELEMENTS, rng) : undefined;

    const cleanLoadout = sanitizeLoadoutForCombatant(
      {
        mainHand,
        mainHandRefine,
        mainHandRarity,
        mainHandRarePassive: mainHandBonuses.rarePassive,
        mainHandEpicTrigger: mainHandBonuses.epicTrigger,
        offHand,
        offHandRefine,
        offHandRarity,
        offHandRarePassive: offHandBonuses.rarePassive,
        offHandEpicTrigger: offHandBonuses.epicTrigger,
        armor,
        armorRefine,
        armorRarity,
        armorRarePassive: armorBonuses.rarePassive,
        armorEpicTrigger: armorBonuses.epicTrigger,
        ring,
        ringRarity,
        ringRarePassive: ringBonuses.rarePassive,
        ringEpicTrigger: ringBonuses.epicTrigger,
        amulet,
        amuletRarity,
        amuletRarePassive: amuletBonuses.rarePassive,
        amuletEpicTrigger: amuletBonuses.epicTrigger,
        ...(imbuedElement ? { imbuedElement } : {}),
        ...(armorElement ? { armorElement } : {}),
      },
      prof,
    );

    const baseDraft = createDefaultUnitDraft(
      'blue',
      'combatant',
      `${firstName}, ${profLabel}`,
      false,
      { profession: prof },
    );
    baseDraft.draftId = `${mode}_rec_${i + 1}_${Math.floor(rng() * 8999 + 1000)}`;
    const rolledAttrs = rollAttributesForRecruit(prof, spec.level, rng);
    baseDraft.baseAttributesOverride = rolledAttrs.base;
    baseDraft.allocatedAttributes = rolledAttrs.allocated;
    baseDraft.attributePoints = 0;
    baseDraft.humanBonusAttrs = getDefaultHumanAttrsForProfession(prof);
    baseDraft.loadout = cleanLoadout;
    baseDraft.element = inferElementForDraft(cleanLoadout.armorElement);
    baseDraft.level = spec.level;
    baseDraft.xp = HERO_XP_THRESHOLDS[spec.level] ?? 0;
    baseDraft.skillPoints = getTotalSkillPointsForLevel(spec.level);
    baseDraft.skills = {};
    baseDraft.xpBonusMult = xpBonusMult;
    baseDraft.exhausted = false;

    const { draft: finalizedDraft, learnedSkillNames } = autoInvestAllSkillPoints(baseDraft, rng);

    const equipmentLines: string[] = [];
    const mhDef = MAIN_HAND_WEAPONS[cleanLoadout.mainHand];
    const mhName = formatRefinedName(mhDef.name, cleanLoadout.mainHandRefine);
    const mhElem = mhDef.innateElement ?? cleanLoadout.imbuedElement;
    const mhRarityTag =
      cleanLoadout.mainHandRarity && cleanLoadout.mainHandRarity !== 'normal'
        ? ` · ${RARITY_LABELS[cleanLoadout.mainHandRarity]}`
        : '';
    equipmentLines.push(
      `${mhName}${mhRarityTag}${mhElem && mhElem !== 'Neutro' ? ` (${mhElem})` : ''}`,
    );
    if (cleanLoadout.offHand !== 'none') {
      const ohDef = OFF_HAND_ITEMS[cleanLoadout.offHand];
      const ohRarityTag =
        cleanLoadout.offHandRarity && cleanLoadout.offHandRarity !== 'normal'
          ? ` · ${RARITY_LABELS[cleanLoadout.offHandRarity]}`
          : '';
      equipmentLines.push(`${formatRefinedName(ohDef.name, cleanLoadout.offHandRefine)}${ohRarityTag}`);
    }
    const arDef = ARMORS[cleanLoadout.armor];
    const arName = formatRefinedName(arDef.name, cleanLoadout.armorRefine);
    const arRarityTag =
      cleanLoadout.armorRarity && cleanLoadout.armorRarity !== 'normal'
        ? ` · ${RARITY_LABELS[cleanLoadout.armorRarity]}`
        : '';
    equipmentLines.push(
      `${arName}${arRarityTag}${
        cleanLoadout.armorElement && cleanLoadout.armorElement !== 'Neutro'
          ? ` (${cleanLoadout.armorElement})`
          : ''
      }`,
    );
    if (cleanLoadout.ring !== 'none') {
      const rgRarityTag =
        cleanLoadout.ringRarity && cleanLoadout.ringRarity !== 'normal'
          ? ` · ${RARITY_LABELS[cleanLoadout.ringRarity]}`
          : '';
      equipmentLines.push(`${RINGS[cleanLoadout.ring].name}${rgRarityTag}`);
    }
    if (cleanLoadout.amulet !== 'none') {
      const amRarityTag =
        cleanLoadout.amuletRarity && cleanLoadout.amuletRarity !== 'normal'
          ? ` · ${RARITY_LABELS[cleanLoadout.amuletRarity]}`
          : '';
      equipmentLines.push(`${AMULETS[cleanLoadout.amulet].name}${amRarityTag}`);
    }

    candidates.push({
      id: finalizedDraft.draftId,
      tier: spec.tier,
      tierLabel: spec.tierLabel,
      cost: spec.cost,
      draft: finalizedDraft,
      learnedSkillNames,
      equipmentLines,
    });
  }

  return candidates;
}
