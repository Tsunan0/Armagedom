import { MONSTER_SUBCLASSES, getMonsterBudget } from './monsters';
import {
  ArenaEnemySpec,
  BudgetPoolEntry,
  BudgetRoomConfig,
  BudgetRoomRuleId,
  MonsterFamilyId,
  MonsterSubclassId,
} from './types';

interface SelectedMonsterEntry {
  subclass: MonsterSubclassId;
  cost: number;
  isMust: boolean;
  isBoss: boolean;
  isSabotageTarget?: boolean;
  hpScale?: number;
  damageScale?: number;
  labelOverride?: string;
}

export interface GeneratedBudgetRoomResult {
  enemies: ArenaEnemySpec[];
  heroCount: number;
  expectedHeroes: number;
  baseBudget: number;
  rawBudget: number;
  targetBudget: number;
  spentBudget: number;
  bossSubclass?: MonsterSubclassId;
  summaryText: string;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function resolveCost(subclass: MonsterSubclassId, override?: number): number {
  if (override !== undefined) return override;
  const sub = MONSTER_SUBCLASSES[subclass];
  return sub?.budget ?? getMonsterBudget(subclass) ?? 2;
}

function isImmobile(subclass: MonsterSubclassId): boolean {
  const sub = MONSTER_SUBCLASSES[subclass];
  return !sub || sub.speed <= 0;
}

function isRanged(subclass: MonsterSubclassId): boolean {
  const sub = MONSTER_SUBCLASSES[subclass];
  if (!sub) return false;
  return Boolean(sub.isRanged || sub.range > 1);
}

function isImmobileOrRanged(subclass: MonsterSubclassId): boolean {
  return isImmobile(subclass) || isRanged(subclass);
}

function isMobileMelee(subclass: MonsterSubclassId): boolean {
  const sub = MONSTER_SUBCLASSES[subclass];
  if (!sub) return false;
  return sub.speed > 0 && !isRanged(subclass);
}

function pickWeighted<T>(items: Array<{ item: T; weight: number }>, rng: () => number): T | null {
  if (items.length === 0) return null;
  const total = items.reduce((s, x) => s + Math.max(0.01, x.weight), 0);
  let r = rng() * total;
  for (const x of items) {
    r -= Math.max(0.01, x.weight);
    if (r <= 0) return x.item;
  }
  return items[items.length - 1].item;
}

/**
 * Gera deterministicamente a composição de monstros de uma sala procedural com base no Budget:
 *   B_bruto = B_base * (1 + 0.15 * (H - H_esp))
 * - H > H_esp: arredonda para cima; se sobrar budget positivo menor que Min_pool, completa até caber +1 monstro de menor budget.
 * - H < H_esp: arredonda para baixo e remove monstros de menor budget primeiro (preservando os DEVE).
 * - Trava Universal (B >= 4): mínimo 1 unidade corpo a corpo móvel e imóveis/à distância <= 50% do total.
 */
export function generateBudgetRoomEnemies(
  config: BudgetRoomConfig,
  deployedHeroes: number,
  runSeed: number,
  options?: {
    bossHpPenaltyPct?: number;
    bossEscortReduction?: number;
    bossEscortBudgetScale?: number;
  },
): GeneratedBudgetRoomResult {
  const H = Math.max(1, Math.min(6, Math.round(deployedHeroes || config.expectedHeroes)));
  const H_esp = config.expectedHeroes;
  const isBossArena = Boolean(config.bossOutsideBudget?.pickOneOf?.length);
  const B_base =
    isBossArena && options?.bossEscortBudgetScale && options.bossEscortBudgetScale < 1
      ? Math.max(1, Math.round(config.baseBudget * options.bossEscortBudgetScale))
      : config.baseBudget;
  const rawBudget = B_base * (1 + 0.15 * (H - H_esp));

  let targetBudget: number;
  if (H > H_esp) {
    targetBudget = Math.max(1, Math.ceil(rawBudget));
  } else if (H < H_esp) {
    targetBudget = Math.max(1, Math.floor(rawBudget));
  } else {
    targetBudget = B_base;
  }

  const ruleSet = new Set<BudgetRoomRuleId>(config.ruleIds ?? []);
  const soloExterminationNoSupport = ruleSet.has('contract_13_extermination') && H <= 1;
  const combinedSeed =
    (runSeed ^ hashString(config.stageKey) ^ ((config.roomSeedOffset ?? 0) * 2654435761)) >>> 0;
  // Separate RNG for boss/DEVE selection so the boss & core DEVE stay stable when the player toggles H in Deployment!
  const coreRng = mulberry32(combinedSeed);
  const fillRng = mulberry32((combinedSeed ^ (H * 374761393)) >>> 0);

  const selected: SelectedMonsterEntry[] = [];
  let bossSubclass: MonsterSubclassId | undefined;
  let activePool: BudgetPoolEntry[] = [...config.pool];

  // 1. MVP / Boss outside budget
  if (config.bossOutsideBudget && config.bossOutsideBudget.pickOneOf.length > 0) {
    const bossCandidates = config.bossOutsideBudget.pickOneOf.filter(
      (id) => Boolean(MONSTER_SUBCLASSES[id]),
    );
    if (bossCandidates.length > 0) {
      bossSubclass = bossCandidates[Math.floor(coreRng() * bossCandidates.length)];
      selected.push({
        subclass: bossSubclass,
        cost: 0,
        isMust: true,
        isBoss: true,
      });
      if (config.bossOutsideBudget.escortPoolByBoss?.[bossSubclass]) {
        activePool = [...config.bossOutsideBudget.escortPoolByBoss[bossSubclass]!];
      }
    }
  }

  // Filter pool to only existing subclasses and hero-count gated entries
  activePool = activePool.filter(
    (entry) =>
      Boolean(MONSTER_SUBCLASSES[entry.subclass]) &&
      (entry.onlyIfHeroesAtLeast === undefined || H >= entry.onlyIfHeroesAtLeast),
  );

  // Helper to look up pool entry
  const getPoolEntry = (subId: MonsterSubclassId): BudgetPoolEntry | undefined =>
    activePool.find((p) => p.subclass === subId);

  // 2. DEVE (mustGroups)
  const mustPickedIds: MonsterSubclassId[] = [];
  for (const grp of config.mustGroups ?? []) {
    const validChoices = grp.pickOneOf.filter((id) => Boolean(MONSTER_SUBCLASSES[id]));
    if (validChoices.length === 0) continue;
    if (grp.optional) {
      if (coreRng() < 0.5) continue;
    }
    const repeatCount = Math.max(1, grp.count ?? 1);
    const chosen = validChoices[Math.floor(coreRng() * validChoices.length)];
    const poolMatch = getPoolEntry(chosen);
    const cost = resolveCost(
      chosen,
      grp.budgetOverrideMap?.[chosen] ?? poolMatch?.budgetOverride,
    );
    if (grp.optional && cost * repeatCount > targetBudget) continue;

    // Proportional Elite calibration in Contract 1.3 ("Prova de Campeão") for 1–3 heroes
    let eliteHpScale: number | undefined;
    let eliteDamageScale: number | undefined;
    if (ruleSet.has('contract_13_extermination')) {
      if (H <= 1) {
        eliteHpScale = 0.72;
        eliteDamageScale = 0.85;
      } else if (H === 2) {
        eliteHpScale = 0.86;
        eliteDamageScale = 0.92;
      }
    }

    for (let r = 0; r < repeatCount; r++) {
      selected.push({
        subclass: chosen,
        cost,
        isMust: !grp.optional,
        isBoss: false,
        isSabotageTarget: grp.markSabotageTarget ? true : undefined,
        hpScale: eliteHpScale,
        damageScale: eliteDamageScale,
        labelOverride: grp.labelOverrideMap?.[chosen] ?? poolMatch?.labelOverride,
      });
      mustPickedIds.push(chosen);
    }
  }

  const countOf = (subId: MonsterSubclassId): number =>
    selected.filter((s) => !s.isBoss && s.subclass === subId).length;

  const spentBudgetNow = (): number =>
    selected.reduce((sum, s) => sum + (s.isBoss ? 0 : s.cost), 0);

  // Stage-specific pre-fill flags
  const mustHasCost5Or6 =
    ruleSet.has('act0_a2_elite_lock_5_6') &&
    selected.some((s) => s.isMust && !s.isBoss && s.cost >= 5);

  const hasFemaleBug = selected.some((s) => s.subclass === 'besouro_ladrao_femea');
  const mustIsNineTailCat =
    ruleSet.has('act1_a3_cat_caps_horong1') &&
    selected.some((s) => s.isMust && s.subclass === 'gato_nove_caudas');

  // Payon A1 rare archer check: max 20% chance only if remaining >= 4 after DEVE
  let rareArcherAllowed = true;
  if (ruleSet.has('act1_a1_cave_rare_archer')) {
    const remAfterMust = targetBudget - spentBudgetNow();
    rareArcherAllowed = remAfterMust >= 4 && fillRng() < 0.2;
  }

  const getEffectiveMaxCount = (entry: BudgetPoolEntry): number => {
    let cap = entry.maxCount;
    if (ruleSet.has('act1_11_combat1_wormtail_cap') && entry.subclass === 'rabo_de_verme') {
      cap = Math.min(cap, 1);
    }
    if (mustIsNineTailCat && entry.subclass === 'horong') {
      cap = Math.min(cap, 1);
    }
    if (
      ruleSet.has('act1_b2_elder_bigfoot_cap') &&
      entry.subclass === 'pe_grande' &&
      countOf('salgueiro_anciao') >= 1
    ) {
      cap = Math.min(cap, 1);
    }
    if (ruleSet.has('act1_b2_elder_bigfoot_cap') && entry.subclass === 'salgueiro_anciao') {
      cap = Math.min(cap, 1);
    }
    return cap;
  };

  const canPickEntry = (entry: BudgetPoolEntry, remaining: number): boolean => {
    const cost = resolveCost(entry.subclass, entry.budgetOverride);
    if (cost > remaining) return false;
    if (countOf(entry.subclass) >= getEffectiveMaxCount(entry)) return false;

    // Etapa 0.1 blocks Budget 3+
    if ((ruleSet.has('act0_01_combat1') || ruleSet.has('act0_01_combat2')) && cost >= 3) {
      return false;
    }

    // Etapa A1 (Ato 0): sum of all Budget 3 monsters <= 2
    if (ruleSet.has('act0_a1_max2_b3') && cost === 3) {
      const b3Count = selected.filter((s) => !s.isBoss && s.cost === 3).length;
      if (b3Count >= 2) return false;
    }

    // Etapa A2 (Ato 0): if Sasquatch(6) or Besouro-Chifre(5) was DEVE, block 5-6 and allow only Budget 2-3
    if (mustHasCost5Or6) {
      if (cost >= 5 || cost < 2 || cost > 3) return false;
    }

    // Etapa A1 (Ato 1 Caverna): Esqueleto Arqueiro rare gate
    if (ruleSet.has('act1_a1_cave_rare_archer') && entry.subclass === 'esqueleto_arqueiro') {
      if (!rareArcherAllowed) return false;
    }

    // Etapa A2 (Ato 1 Caverna): Esqueleto Arqueiro + Sohee <= 2
    if (
      ruleSet.has('act1_a2_archer_sohee_cap2') &&
      (entry.subclass === 'esqueleto_arqueiro' || entry.subclass === 'sohee')
    ) {
      if (countOf('esqueleto_arqueiro') + countOf('sohee') >= 2) return false;
    }

    // Etapa B2 (Ato 1 Campos): if Pe-Grande already >= 2, don't add Salgueiro Anciao
    if (
      ruleSet.has('act1_b2_elder_bigfoot_cap') &&
      entry.subclass === 'salgueiro_anciao' &&
      countOf('pe_grande') >= 2
    ) {
      return false;
    }

    // Contrato 1.3 (Prova de Campeão):
    // - H = 1 removes all minor support (leaving only the Elite)
    // - Esqueleto Arqueiro (4) is ONLY allowed if the rolled Elite has Budget 6
    if (ruleSet.has('contract_13_extermination')) {
      if (soloExterminationNoSupport) return false;
      if (entry.subclass === 'esqueleto_arqueiro') {
        const eliteMust = selected.find((s) => s.isMust && !s.isBoss);
        if (!eliteMust || eliteMust.cost !== 6) return false;
      }
    }

    return true;
  };

  const getEntryWeight = (entry: BudgetPoolEntry): number => {
    let w = entry.weight ?? 1;
    // Etapa B2 (Ato 0): Female Thief Bug prioritizes Thief Bug & Egg swarm
    if (ruleSet.has('act0_b2_female_swarm_priority') && hasFemaleBug) {
      if (entry.subclass === 'besouro_ladrao' || entry.subclass === 'ovo_besouro_ladrao') {
        w *= 3.2;
      }
    }
    // Etapa B1 (Ato 0): If Egg present and < 2 mobile units, heavily prioritize mobile units
    if (ruleSet.has('act0_b1_egg_needs_2_mobile') && countOf('ovo_besouro_ladrao') > 0) {
      const mobileCount = selected.filter((s) => !s.isBoss && !isImmobile(s.subclass)).length;
      if (mobileCount < 2) {
        w = isImmobile(entry.subclass) ? 0.05 : w * 4.0;
      }
    }
    // Etapa B1 (Ato 1 Campos): If 1 Wolf already present, strongly prefer pairing with a 2nd Wolf
    if (
      ruleSet.has('act1_b1_wolf_pack_pair') &&
      entry.subclass === 'lobo_bestiario' &&
      countOf('lobo_bestiario') === 1
    ) {
      w *= 6.0;
    }
    return w;
  };

  // 3. Fill remaining budget
  const extractionInitialCap = ruleSet.has('contract_01_extraction')
    ? Math.max(2, H)
    : Infinity;
  let guard = 0;
  while (guard++ < 28) {
    if (selected.filter((s) => !s.isBoss).length >= extractionInitialCap) break;
    const remaining = targetBudget - spentBudgetNow();
    if (remaining <= 0) break;

    const candidates = activePool.filter((e) => canPickEntry(e, remaining));
    if (candidates.length === 0) break;

    // Prioritize mobile melee if room is close to violating 50% immobile/ranged lock
    const nonBosses = selected.filter((s) => !s.isBoss);
    const immRangedNow = nonBosses.filter((s) => isImmobileOrRanged(s.subclass)).length;
    const weighted = candidates.map((e) => {
      let weight = getEntryWeight(e);
      if (targetBudget >= 4 && immRangedNow * 2 >= nonBosses.length && isMobileMelee(e.subclass)) {
        weight *= 2.5;
      }
      return { item: e, weight };
    });

    const picked = pickWeighted(weighted, fillRng);
    if (!picked) break;
    selected.push({
      subclass: picked.subclass,
      cost: resolveCost(picked.subclass, picked.budgetOverride),
      isMust: false,
      isBoss: false,
      labelOverride: picked.labelOverride,
    });
  }

  // 4. H > H_esp Top-Up Rule:
  // "Se H > H_esp: Arredonda para cima; se na montagem sobrar budget menor que o menor custo do pool (Min_pool),
  // completa até caber mais 1 monstro de menor budget."
  let effectiveBudgetCap = targetBudget;
  if (H > H_esp && selected.filter((s) => !s.isBoss).length < extractionInitialCap) {
    const leftover = targetBudget - spentBudgetNow();
    if (leftover > 0 && leftover < config.minPoolCost) {
      const minCostEligible = activePool
        .filter((e) => canPickEntry(e, 999))
        .sort(
          (a, b) =>
            resolveCost(a.subclass, a.budgetOverride) -
            resolveCost(b.subclass, b.budgetOverride),
        );
      if (minCostEligible.length > 0) {
        const minCost = resolveCost(
          minCostEligible[0].subclass,
          minCostEligible[0].budgetOverride,
        );
        const cheapestGroup = minCostEligible.filter(
          (e) => resolveCost(e.subclass, e.budgetOverride) === minCost,
        );
        const chosen = cheapestGroup[Math.floor(fillRng() * cheapestGroup.length)];
        effectiveBudgetCap = spentBudgetNow() + minCost;
        selected.push({
          subclass: chosen.subclass,
          cost: minCost,
          isMust: false,
          isBoss: false,
          labelOverride: chosen.labelOverride,
        });
      }
    }
  }

  // 5. H < H_esp Trim Rule:
  // "Se H < H_esp: Arredonda para baixo e remove os monstros de menor budget primeiro (preservando os DEVE)."
  if (H < H_esp && spentBudgetNow() > targetBudget) {
    while (spentBudgetNow() > targetBudget) {
      let lowestIdx = -1;
      let lowestCost = Infinity;
      for (let i = 0; i < selected.length; i++) {
        if (selected[i].isMust || selected[i].isBoss) continue;
        if (selected[i].cost < lowestCost) {
          lowestCost = selected[i].cost;
          lowestIdx = i;
        }
      }
      if (lowestIdx === -1) break;
      selected.splice(lowestIdx, 1);
    }
  }

  // 6. Stage Rule Guarantee: Act 0 B1 Egg needs at least 2 mobile units
  if (ruleSet.has('act0_b1_egg_needs_2_mobile') && countOf('ovo_besouro_ladrao') > 0) {
    let mobileCount = selected.filter((s) => !s.isBoss && !isImmobile(s.subclass)).length;
    let safety = 0;
    while (mobileCount < 2 && safety++ < 4) {
      const mobileCandidates = activePool.filter(
        (e) => !isImmobile(e.subclass) && canPickEntry(e, 999),
      );
      if (mobileCandidates.length === 0) break;
      mobileCandidates.sort(
        (a, b) =>
          resolveCost(a.subclass, a.budgetOverride) - resolveCost(b.subclass, b.budgetOverride),
      );
      const mobPick = mobileCandidates[0];
      const mobCost = resolveCost(mobPick.subclass, mobPick.budgetOverride);
      // Try swapping out an optional immobile unit first, else add if under budget
      const optImmIdx = selected.findIndex(
        (s) => !s.isBoss && !s.isMust && isImmobile(s.subclass),
      );
      if (optImmIdx >= 0) {
        selected[optImmIdx] = {
          subclass: mobPick.subclass,
          cost: mobCost,
          isMust: false,
          isBoss: false,
          labelOverride: mobPick.labelOverride,
        };
      } else {
        selected.push({
          subclass: mobPick.subclass,
          cost: mobCost,
          isMust: false,
          isBoss: false,
          labelOverride: mobPick.labelOverride,
        });
      }
      mobileCount = selected.filter((s) => !s.isBoss && !isImmobile(s.subclass)).length;
    }
  }

  // 7. Universal Lock (every room with B >= 4):
  // - Requires at least 1 mobile melee unit
  // - Immobile / ranged units can NEVER exceed 50% of total monsters in the room
  if (effectiveBudgetCap >= 4 && !soloExterminationNoSupport) {
    const findMobileMeleeReplacement = (maxAllowedCost?: number): BudgetPoolEntry | null => {
      const strict = activePool.filter(
        (e) =>
          isMobileMelee(e.subclass) &&
          canPickEntry(e, maxAllowedCost ?? 999),
      );
      if (strict.length > 0) {
        strict.sort(
          (a, b) =>
            resolveCost(a.subclass, a.budgetOverride) -
            resolveCost(b.subclass, b.budgetOverride),
        );
        return strict[0];
      }
      // Fallback: any mobile melee in pool even if hitting maxCount
      const relaxed = activePool.filter((e) => isMobileMelee(e.subclass));
      if (relaxed.length > 0) {
        relaxed.sort(
          (a, b) =>
            resolveCost(a.subclass, a.budgetOverride) -
            resolveCost(b.subclass, b.budgetOverride),
        );
        return relaxed[0];
      }
      return null;
    };

    // 7a. Ensure at least 1 mobile melee unit in room
    const hasMobileMelee = selected.some((s) => isMobileMelee(s.subclass));
    if (!hasMobileMelee) {
      const repl = findMobileMeleeReplacement();
      if (repl) {
        const replCost = resolveCost(repl.subclass, repl.budgetOverride);
        const swapIdx = selected.findIndex((s) => !s.isBoss && !s.isMust);
        if (swapIdx >= 0) {
          selected[swapIdx] = {
            subclass: repl.subclass,
            cost: replCost,
            isMust: false,
            isBoss: false,
            labelOverride: repl.labelOverride,
          };
        } else {
          selected.push({
            subclass: repl.subclass,
            cost: replCost,
            isMust: false,
            isBoss: false,
            labelOverride: repl.labelOverride,
          });
        }
      }
    }

    // 7b. Ensure immobile + ranged <= 50% of total combat monsters
    // (In Contract 0.2 Sabotage, the 3 objective Eggs/Pupas are targets, so evaluate lock on guards only.)
    let lockGuard = 0;
    while (lockGuard++ < 8) {
      if (soloExterminationNoSupport) break;
      const combatUnitsForLock = ruleSet.has('contract_02_sabotage')
        ? selected.filter((s) => !s.isSabotageTarget)
        : selected;
      const total = combatUnitsForLock.length;
      if (total === 0) break;
      const immOrRangedCount = combatUnitsForLock.filter((s) => isImmobileOrRanged(s.subclass)).length;
      if (immOrRangedCount * 2 <= total) break;

      const repl = findMobileMeleeReplacement();
      if (!repl) break;
      const replCost = resolveCost(repl.subclass, repl.budgetOverride);

      // Prefer replacing an optional immobile/ranged unit
      const optIdx = selected.findIndex(
        (s) => !s.isBoss && !s.isMust && !s.isSabotageTarget && isImmobileOrRanged(s.subclass),
      );
      if (optIdx >= 0) {
        selected[optIdx] = {
          subclass: repl.subclass,
          cost: replCost,
          isMust: false,
          isBoss: false,
          labelOverride: repl.labelOverride,
        };
      } else {
        // All immobile/ranged units are DEVE — add a mobile melee companion so ratio <= 50%
        selected.push({
          subclass: repl.subclass,
          cost: replCost,
          isMust: false,
          isBoss: false,
          labelOverride: repl.labelOverride,
        });
      }
    }
  }

  // 8. Sabotage Contract Debuffs on Boss Arenas (remove escort & reduce boss HP)
  let finalEntries = [...selected];
  const hasBoss = finalEntries.some((s) => s.isBoss);
  if (hasBoss && (options?.bossEscortReduction ?? 0) > 0) {
    let toRemove = options!.bossEscortReduction!;
    while (toRemove > 0) {
      const idx = finalEntries.findIndex((s) => !s.isBoss);
      if (idx === -1) break;
      finalEntries.splice(idx, 1);
      toRemove--;
    }
  }

  // Sort: Boss first, then higher-cost elites, then regular minions
  finalEntries.sort((a, b) => {
    if (a.isBoss !== b.isBoss) return a.isBoss ? -1 : 1;
    if (a.cost !== b.cost) return b.cost - a.cost;
    return a.subclass.localeCompare(b.subclass);
  });

  // Build numbered ArenaEnemySpec array
  const nameTotals = new Map<string, number>();
  for (const entry of finalEntries) {
    const sub = MONSTER_SUBCLASSES[entry.subclass];
    const baseName = entry.labelOverride ?? sub?.name ?? entry.subclass;
    nameTotals.set(baseName, (nameTotals.get(baseName) ?? 0) + 1);
  }
  const nameRunning = new Map<string, number>();

  const bossHpMult =
    hasBoss && (options?.bossHpPenaltyPct ?? 0) > 0
      ? Math.max(0.65, 1 - options!.bossHpPenaltyPct! / 100)
      : 1;

  const enemies: ArenaEnemySpec[] = finalEntries.map((entry) => {
    const sub = MONSTER_SUBCLASSES[entry.subclass];
    const baseName = entry.labelOverride ?? sub?.name ?? entry.subclass;
    const totalSame = nameTotals.get(baseName) ?? 1;
    const idxSame = (nameRunning.get(baseName) ?? 0) + 1;
    nameRunning.set(baseName, idxSame);
    const label = entry.isBoss
      ? `${baseName} [MVP]`
      : entry.isSabotageTarget
        ? `${baseName} [Alvo ${idxSame}]`
        : totalSame > 1
          ? `${baseName} ${idxSame}`
          : baseName;

    const finalHpScale =
      entry.isBoss && bossHpMult < 1
        ? Number(bossHpMult.toFixed(2))
        : (entry.hpScale ?? 1);

    return {
      family: sub.familyId,
      subclass: entry.subclass,
      label,
      isBoss: entry.isBoss || sub.isBoss ? true : undefined,
      isSabotageTarget: entry.isSabotageTarget ? true : undefined,
      footprintSize: sub.footprintSize ?? (entry.isBoss ? 2 : 1),
      hpScale: finalHpScale,
      damageScale: entry.damageScale ?? 1,
    };
  });

  const spentBudget = finalEntries.reduce((s, e) => s + (e.isBoss ? 0 : e.cost), 0);
  const summaryText = hasBoss
    ? `MVP + Escolta Budget ${spentBudget}/${effectiveBudgetCap} (H=${H}, H_esp=${H_esp}, B_base=${B_base})`
    : `Budget ${spentBudget}/${effectiveBudgetCap} (H=${H}, H_esp=${H_esp}, B_base=${B_base})`;

  return {
    enemies,
    heroCount: H,
    expectedHeroes: H_esp,
    baseBudget: B_base,
    rawBudget: Number(rawBudget.toFixed(2)),
    targetBudget: effectiveBudgetCap,
    spentBudget,
    bossSubclass,
    summaryText,
  };
}

/**
 * Generates a budget-bounded reinforcement wave (e.g. Budget 3–4, 4–5, or 5–6)
 * for side contracts from a contract's reinforcementPool.
 */
export function generateContractWaveEntries(
  pool: Array<{
    family: MonsterFamilyId;
    subclass: MonsterSubclassId;
    label: string;
    budget?: number;
    maxPerWave?: number;
  }>,
  minBudget: number,
  maxBudget: number,
  seed: number,
  maxUnits = 3,
): Array<{
  family: MonsterFamilyId;
  subclass: MonsterSubclassId;
  label: string;
  cost: number;
}> {
  const validPool = pool
    .filter((p) => Boolean(MONSTER_SUBCLASSES[p.subclass]))
    .map((p) => ({
      ...p,
      cost: Math.max(1, p.budget ?? getMonsterBudget(p.subclass) ?? 2),
      cap: Math.max(1, p.maxPerWave ?? 2),
    }));
  if (validPool.length === 0 || maxUnits <= 0) return [];

  const rng = mulberry32(seed >>> 0);
  const targetBudget =
    minBudget >= maxBudget
      ? minBudget
      : minBudget + Math.floor(rng() * (maxBudget - minBudget + 1));

  const picked: Array<{
    family: MonsterFamilyId;
    subclass: MonsterSubclassId;
    label: string;
    cost: number;
  }> = [];
  const counts = new Map<MonsterSubclassId, number>();
  let spent = 0;

  let guard = 0;
  while (guard++ < 12 && picked.length < maxUnits && spent < targetBudget) {
    const remaining = targetBudget - spent;
    const eligible = validPool.filter(
      (entry) => entry.cost <= remaining && (counts.get(entry.subclass) ?? 0) < entry.cap,
    );
    if (eligible.length === 0) break;
    // Prefer mobile units for reinforcement waves entering from the map edges
    const weighted = eligible.map((entry) => ({
      item: entry,
      weight: isImmobile(entry.subclass) ? 0.05 : 1,
    }));
    const choice = pickWeighted(weighted, rng);
    if (!choice) break;
    picked.push({
      family: choice.family,
      subclass: choice.subclass,
      label: choice.label,
      cost: choice.cost,
    });
    counts.set(choice.subclass, (counts.get(choice.subclass) ?? 0) + 1);
    spent += choice.cost;
  }

  // Fallback: ensure at least 1 enemy enters if budget was tight
  if (picked.length === 0) {
    const cheapest = [...validPool].sort((a, b) => a.cost - b.cost)[0];
    picked.push({
      family: cheapest.family,
      subclass: cheapest.subclass,
      label: cheapest.label,
      cost: cheapest.cost,
    });
  }
  return picked;
}
