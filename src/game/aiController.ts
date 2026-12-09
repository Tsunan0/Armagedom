import {
  filterReachableTilesForTaunt,
  getActiveTaunter,
  getAvailableMoveTiles,
  getEffectiveSkillPmCost,
  getEffectiveSkillRange,
  getEffectiveSpeed,
  getSkillPreview,
} from './combatEngine';
import { getElementMultiplier } from './elements';
import { AMULETS } from './equipment';
import { getUnitSkillById, getUnitSkillsForCombatUnit } from './monsters';
import {
  chebyshevDistance,
  computeReachableTiles,
  evaluateLineOfSightAndCover,
  gridDistance,
  isAdjacentToCover,
  isFlankingTarget,
  isTileFlyableOver,
  isTilePassable,
} from './pathfinding';
import {
  CombatUnit,
  ConsumableId,
  ElementType,
  GameState,
  GridCoord,
  SkillDefinition,
  SkillExecutionOptions,
  WeatherType,
} from './types';

export const AI_LOW_HP_POTION_THRESHOLD = 0.3;
export const AI_CRITICAL_HP_FLEE_THRESHOLD = 0.1;

export type ChoosableElement = 'Fogo' | 'Água' | 'Vento' | 'Terra';

export type AiStep =
  | { type: 'skill'; skillId: string; tx: number; tz: number; chosenElement?: ChoosableElement }
  | { type: 'move'; x: number; z: number }
  | { type: 'consumable'; item: ConsumableId; targetId?: string }
  | { type: 'end_turn' };

function evaluateElementMatchup(
  attackElement: ElementType,
  target: CombatUnit,
  weather: WeatherType,
  attacker: CombatUnit,
): number {
  let mult = getElementMultiplier(attackElement, target.element);
  if (!target.isMonster && AMULETS[target.loadout.amulet]?.elementalAffinity === attackElement) {
    mult *= 0.75;
  }
  if (mult === 0) return 0;

  let weatherFactor = 1.0;
  if (weather === 'blizzard') {
    if (attackElement === 'Água') weatherFactor = 1.15;
    else if (attackElement === 'Fogo') weatherFactor = 0.8;
  } else if (weather === 'sunny') {
    if (attackElement === 'Fogo') weatherFactor = 1.15;
    else if (attackElement === 'Água') weatherFactor = 0.88;
  } else if (weather === 'storm') {
    if (attackElement === 'Vento') weatherFactor = 1.12;
  }

  let amuletFactor = 1.0;
  if (!attacker.isMonster && AMULETS[attacker.loadout.amulet]?.elementalAffinity === attackElement) {
    amuletFactor = 1.12;
  }

  return mult * weatherFactor * amuletFactor;
}

function getCurrentUnitPhysicalElement(unit: CombatUnit): ElementType {
  if (unit.status.tempImbueTurns > 0 && unit.status.tempImbueElement) {
    return unit.status.tempImbueElement;
  }
  if (!unit.isMonster && unit.loadout.imbuedElement && unit.loadout.imbuedElement !== 'Neutro') {
    return unit.loadout.imbuedElement;
  }
  return 'Neutro';
}

function resolveSkillAttackElement(
  attacker: CombatUnit,
  skill: SkillDefinition,
  chosenElement?: ChoosableElement,
): ElementType {
  if (chosenElement) return chosenElement;
  if (skill.requiresElementChoice && skill.requiresElementChoice.length > 0) {
    return skill.requiresElementChoice[0];
  }
  if (skill.element && skill.element !== 'Neutro') return skill.element;
  return getCurrentUnitPhysicalElement(attacker);
}

function pickBestElementForImbueSkill(
  state: GameState,
  aiUnit: CombatUnit,
  skill: SkillDefinition,
  enemies: CombatUnit[],
  availMove: number,
): {
  bestElement: ChoosableElement;
  bestAvgMult: number;
  currentAvgMult: number;
  gain: number;
} | null {
  const choices = skill.requiresElementChoice;
  if (!choices || choices.length === 0 || enemies.length === 0) return null;

  const engageRange = Math.max(1, aiUnit.weaponRange) + availMove + 2;
  const nearEnemies = enemies.filter((e) => gridDistance(aiUnit, e) <= engageRange);
  const pool = nearEnemies.length > 0 ? nearEnemies : enemies;

  const scoreElement = (elem: ElementType): number => {
    let weightedSum = 0;
    let totalWeight = 0;
    for (const e of pool) {
      const dist = gridDistance(aiUnit, e);
      const weight = (dist <= Math.max(1, aiUnit.weaponRange) + 1 ? 2.0 : 1.0) * (e.isBoss ? 1.8 : 1.0);
      weightedSum += evaluateElementMatchup(elem, e, state.weather, aiUnit) * weight;
      totalWeight += weight;
    }
    return totalWeight > 0 ? weightedSum / totalWeight : 1.0;
  };

  const currentElem = getCurrentUnitPhysicalElement(aiUnit);
  const currentAvgMult = scoreElement(currentElem);

  let bestElement: ChoosableElement = choices[0];
  let bestAvgMult = -Infinity;
  for (const cand of choices) {
    const avg = scoreElement(cand);
    if (avg > bestAvgMult) {
      bestAvgMult = avg;
      bestElement = cand;
    }
  }

  return {
    bestElement,
    bestAvgMult,
    currentAvgMult,
    gain: bestAvgMult - currentAvgMult,
  };
}

function getElementalScoreAdjustment(mult: number, hasUtilityCc: boolean): number {
  if (mult <= 0) return hasUtilityCc ? -55 : -120;
  if (mult >= 1.9) return 32;
  if (mult >= 1.4) return 22;
  if (mult >= 1.12) return 9;
  if (mult <= 0.55) return -26;
  if (mult <= 0.8) return -12;
  return 0;
}

function buildBfsDistanceFromEnemies(
  state: GameState,
  aiUnit: CombatUnit,
  enemies: CombatUnit[],
): number[][] {
  const width = state.mapWidth ?? state.grid[0]?.length ?? state.mapSize;
  const height = state.mapHeight ?? state.grid.length ?? state.mapSize;
  const distGrid: number[][] = Array.from({ length: height }, () =>
    Array(width).fill(Infinity),
  );
  const queue: GridCoord[] = [];

  for (const e of enemies) {
    if (e.z >= 0 && e.z < height && e.x >= 0 && e.x < width) {
      distGrid[e.z][e.x] = 0;
      queue.push({ x: e.x, z: e.z });
    }
  }

  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];
  let head = 0;
  while (head < queue.length) {
    const cur = queue[head++];
    const curD = distGrid[cur.z][cur.x];
    for (const [dx, dz] of dirs) {
      const nx = cur.x + dx;
      const nz = cur.z + dz;
      if (nx < 0 || nx >= width || nz < 0 || nz >= height) continue;
      if (distGrid[nz][nx] <= curD + 1) continue;

      const tile = state.grid[nz][nx];
      const passable =
        aiUnit.incorporeal ||
        (aiUnit.canFly ? isTileFlyableOver(tile) : isTilePassable(tile));
      if (!passable) continue;

      const blockingUnit = state.units.find(
        (u) =>
          u.alive &&
          u.id !== aiUnit.id &&
          u.x === nx &&
          u.z === nz &&
          u.team === aiUnit.team,
      );
      if (blockingUnit && !aiUnit.incorporeal) continue;

      distGrid[nz][nx] = curD + 1;
      queue.push({ x: nx, z: nz });
    }
  }

  return distGrid;
}

function canAiAffordSkillGold(
  skill: SkillDefinition,
  options?: SkillExecutionOptions,
): boolean {
  if (!options?.inRunMode || !skill.goldCostInRun) return true;
  return (options.runGold ?? 0) >= skill.goldCostInRun;
}

function isUnitPrimarilyRanged(unit: CombatUnit, inRunMode = false): boolean {
  if (!unit.isMonster) {
    return Boolean(
      unit.isRangedWeapon ||
        unit.profession === 'archer' ||
        unit.profession === 'gunslinger' ||
        unit.profession === 'mage' ||
        unit.profession === 'acolyte',
    );
  }
  if (unit.isRangedWeapon) return true;
  const skills = getUnitSkillsForCombatUnit(unit, inRunMode).filter(
    (s) =>
      s.id !== 'dodge' &&
      s.id !== 'sprint' &&
      s.category !== 'maneuver' &&
      s.targetType !== 'dash_tile' &&
      !s.chargeAndPush &&
      Boolean(s.damageKind || s.healBase),
  );
  return skills.some((s) => s.cooldown <= 1 && getEffectiveSkillRange(unit, s) >= 3);
}

function canEnemyActOrMoveNextTurn(
  state: GameState,
  enemy: CombatUnit,
  aiTeam: CombatUnit['team'],
): { canAct: boolean; moveBudget: number } {
  if (!enemy.alive || enemy.status.hiddenTurns > 0) {
    return { canAct: false, moveBudget: 0 };
  }
  if (enemy.aiProfile === 'static_incubator') {
    return { canAct: false, moveBudget: 0 };
  }
  if (
    enemy.status.stunnedTurns > 0 ||
    enemy.status.paralyzedTurns > 0 ||
    enemy.status.petrifiedTurns > 0
  ) {
    return { canAct: false, moveBudget: 0 };
  }
  // Unengaged territorial/passive monsters sit still unless an opposing unit is already within 6 tiles
  if (enemy.aiProfile === 'territorial' && !enemy.territorialEngaged) {
    const intruderNear = state.units.some(
      (u) => u.alive && u.team === aiTeam && !u.isEscortNpc && gridDistance(u, enemy) <= 6,
    );
    if (!intruderNear) {
      return { canAct: false, moveBudget: 0 };
    }
  }
  const immobilized =
    enemy.status.rootedTurns > 0 ||
    (enemy.status.cocoonTurns ?? 0) > 0 ||
    enemy.status.crouching ||
    enemy.speed <= 0;
  const moveBudget = immobilized ? 0 : Math.max(0, getEffectiveSpeed(enemy));
  return { canAct: true, moveBudget };
}

/**
 * Evaluates whether PREPARADO (Overwatch Reaction) can realistically trigger before aiUnit's next turn.
 * PREPARADO only triggers when a living enemy moves from a non-threatened tile INTO a tile within
 * aiUnit's basic attack range (with valid Line of Sight when range > 1).
 * Returns false whenever triggering is impossible so the AI preserves PA.
 */
function canPreparePossiblyTrigger(
  state: GameState,
  aiUnit: CombatUnit,
  enemies: CombatUnit[],
  inRunMode: boolean,
): boolean {
  if (aiUnit.needsReload && aiUnit.isRangedWeapon) return false;
  const basicAttack = getUnitSkillsForCombatUnit(aiUnit, inRunMode).find(
    (s) => s.isBasicAttack,
  );
  if (!basicAttack) return false;

  const effRange = getEffectiveSkillRange(aiUnit, basicAttack);
  const threatensCoord = (tx: number, tz: number): boolean => {
    const dist = gridDistance(aiUnit, { x: tx, z: tz });
    if (dist > effRange) return false;
    if (effRange > 1) {
      return evaluateLineOfSightAndCover(
        state.grid,
        state.mapSize,
        state.units,
        aiUnit.x,
        aiUnit.z,
        tx,
        tz,
        false,
      ).hasLoS;
    }
    return true;
  };

  for (const enemy of enemies) {
    const { canAct, moveBudget } = canEnemyActOrMoveNextTurn(state, enemy, aiUnit.team);
    if (!canAct || moveBudget <= 0) continue;

    // If enemy is ALREADY inside our threat zone, PREPARADO only triggers on entering from outside (!wasInThreat && nowThreat)
    if (threatensCoord(enemy.x, enemy.z)) continue;

    // Purely ranged enemies have no reason to walk into melee-only overwatch unless provoked by us
    if (
      effRange <= 2 &&
      isUnitPrimarilyRanged(enemy, inRunMode) &&
      !(enemy.status.tauntTurns > 0 && enemy.status.tauntedByUnitId === aiUnit.id)
    ) {
      continue;
    }

    // Distance lower bound: impossible to step into effRange within enemy's movement budget
    if (gridDistance(aiUnit, enemy) > moveBudget + effRange) continue;

    // Verify at least one actual reachable destination tile enters our threat zone with valid LoS
    const reachable = computeReachableTiles(
      state.grid,
      state.mapSize,
      state.units,
      enemy,
      moveBudget,
      state.weather,
    );
    for (const key of reachable.keys()) {
      const [tx, tz] = key.split(',').map(Number);
      if (tx === enemy.x && tz === enemy.z) continue;
      if (threatensCoord(tx, tz)) {
        return true;
      }
    }
  }

  return false;
}

function canAnyEnemyThreatenUnitNextTurn(
  state: GameState,
  aiUnit: CombatUnit,
  enemies: CombatUnit[],
  inRunMode: boolean,
): boolean {
  for (const enemy of enemies) {
    const { canAct, moveBudget } = canEnemyActOrMoveNextTurn(state, enemy, aiUnit.team);
    if (!canAct) continue;
    const enemySkills = getUnitSkillsForCombatUnit(enemy, inRunMode).filter(
      (s) => Boolean(s.damageKind) && s.id !== 'dodge' && s.id !== 'sprint',
    );
    const maxAttackRange = enemySkills.reduce(
      (m, s) => Math.max(m, getEffectiveSkillRange(enemy, s)),
      Math.max(1, enemy.weaponRange),
    );
    if (gridDistance(aiUnit, enemy) <= moveBudget + maxAttackRange) {
      return true;
    }
  }
  return false;
}

const NON_OFFENSIVE_SELF_IDS = new Set([
  'dodge',
  'sprint',
  'maneuver_crouch',
  'maneuver_stand_up',
  'maneuver_reload_pa',
  'maneuver_shove',
  'maneuver_trip',
  'maneuver_assist',
  'maneuver_prepare',
  'orc_unyielding_stance',
  'goblin_evasive_retreat',
  'goblin_shadow_hide',
  'archer_concentrate',
  'archer_craft_arrows',
  'swordsman_endure',
  'thief_hiding',
  'gunslinger_coin_flip',
  'gunslinger_panic',
  'mage_magic_shield',
  'mage_sight',
  'merchant_warcry',
  'acolyte_ruwach',
  'taekwon_mild_wind',
  'fabre_protective_cocoon',
  'thief_bug_increase_agi',
  'female_bug_brood_frenzy',
]);

export function decideNextAiStep(
  state: GameState,
  aiUnit: CombatUnit,
  options?: SkillExecutionOptions,
): AiStep {
  if (aiUnit.aiProfile === 'static_incubator') {
    return { type: 'end_turn' };
  }
  if (aiUnit.pa <= 0 && getAvailableMoveTiles(aiUnit) <= 0) {
    return { type: 'end_turn' };
  }

  const inRunMode = Boolean(options?.inRunMode);

  // Hero-specific posture & reload management
  if (!aiUnit.isMonster) {
    if (aiUnit.status.hiddenTurns > 0) {
      return { type: 'end_turn' };
    }
    if (aiUnit.status.crouching || aiUnit.status.prone) {
      const standUp = getUnitSkillById(aiUnit, 'maneuver_stand_up', inRunMode);
      if (standUp && getSkillPreview(state, aiUnit, standUp, aiUnit.x, aiUnit.z, options).valid) {
        return { type: 'skill', skillId: standUp.id, tx: aiUnit.x, tz: aiUnit.z };
      }
    }
    if (aiUnit.needsReload) {
      const reloadPa = getUnitSkillById(aiUnit, 'maneuver_reload_pa', inRunMode);
      if (reloadPa && getSkillPreview(state, aiUnit, reloadPa, aiUnit.x, aiUnit.z, options).valid) {
        return { type: 'skill', skillId: reloadPa.id, tx: aiUnit.x, tz: aiUnit.z };
      }
    }
  }

  const rawEnemies = state.units.filter((u) => u.alive && u.team !== aiUnit.team);
  const allEnemies = rawEnemies.filter((u) => u.status.hiddenTurns === 0);
  const hiddenEnemies = rawEnemies.filter((u) => u.status.hiddenTurns > 0);
  const allies = state.units.filter((u) => u.alive && u.team === aiUnit.team);

  const skills = getUnitSkillsForCombatUnit(aiUnit, inRunMode);

  // Respect Provocação (Taunt) strictly: when provoked, unit can ONLY attack or advance toward taunter
  const taunter = getActiveTaunter(state, aiUnit);

  // If hidden enemies exist nearby and NOT provoked, try reveal skill
  if (!taunter && hiddenEnemies.length > 0) {
    const revealSkill = skills.find(
      (s) =>
        (s.revealsHiddenRadius ?? 0) > 0 &&
        canAiAffordSkillGold(s, options) &&
        getSkillPreview(state, aiUnit, s, aiUnit.x, aiUnit.z, options).valid &&
        hiddenEnemies.some(
          (he) => gridDistance(aiUnit, he) <= (s.revealsHiddenRadius ?? 0),
        ),
    );
    if (revealSkill) {
      return { type: 'skill', skillId: revealSkill.id, tx: aiUnit.x, tz: aiUnit.z };
    }
  }

  if (allEnemies.length === 0) return { type: 'end_turn' };

  const focusEnemies = taunter ? [taunter] : allEnemies;

  const isRanged = isUnitPrimarilyRanged(aiUnit, inRunMode);
  const minEnemyDist = focusEnemies.reduce(
    (m, e) => Math.min(m, gridDistance(aiUnit, e)),
    Infinity,
  );
  const availMove = getAvailableMoveTiles(aiUnit);
  const hpRatio = aiUnit.hp / Math.max(1, aiUnit.maxHp);

  // Territorial & Passive monsters hold their ground until an intruder comes within 6 tiles or attacks them
  if (
    aiUnit.isMonster &&
    aiUnit.aiProfile === 'territorial' &&
    !aiUnit.territorialEngaged &&
    !taunter &&
    minEnemyDist > 6
  ) {
    if (aiUnit.pa >= 1 && aiUnit.status.dodgingTurns === 0) {
      const dodgeSkill = getUnitSkillById(aiUnit, 'dodge', inRunMode);
      if (dodgeSkill && getSkillPreview(state, aiUnit, dodgeSkill, aiUnit.x, aiUnit.z, options).valid) {
        return { type: 'skill', skillId: dodgeSkill.id, tx: aiUnit.x, tz: aiUnit.z };
      }
    }
    return { type: 'end_turn' };
  }

  // UNIVERSAL AI RULE 1: Low HP (<= 30%) -> Drink Potion if available (blocked while Provoked)
  const hasPotionAvailable =
    inRunMode && aiUnit.team === 'blue'
      ? (options?.availablePotions ?? 0) > 0
      : (aiUnit.potionsLeft ?? 0) > 0;
  if (
    !taunter &&
    hpRatio <= AI_LOW_HP_POTION_THRESHOLD &&
    hasPotionAvailable &&
    aiUnit.pa >= 1 &&
    !aiUnit.usedConsumableThisTurn &&
    !aiUnit.status.crouching &&
    aiUnit.status.hiddenTurns === 0 &&
    aiUnit.hp < aiUnit.maxHp
  ) {
    return { type: 'consumable', item: 'potion', targetId: aiUnit.id };
  }

  // UNIVERSAL AI RULE 2: Critical HP (<= 10%) -> Flee & Survival Priority (blocked while Provoked)
  if (!taunter && hpRatio <= AI_CRITICAL_HP_FLEE_THRESHOLD) {
    // 2a. Move maximally away from enemies (seeking cover & safe tiles)
    if (availMove > 0) {
      const fleeDest = findRetreatDestination(state, aiUnit, allEnemies, availMove, true);
      if (fleeDest) {
        return { type: 'move', x: fleeDest.x, z: fleeDest.z };
      }
    }

    // 2b. Use Thief Back Slide / leap escape away from enemies if available
    const backSlide = skills.find(
      (s) => s.targetType === 'dash_tile' && s.isBackwardLeap && canAiAffordSkillGold(s, options),
    );
    if (backSlide) {
      const bestLeap = findBestEscapeDashTile(state, aiUnit, backSlide, allEnemies, options);
      if (bestLeap) {
        return { type: 'skill', skillId: backSlide.id, tx: bestLeap.x, tz: bestLeap.z };
      }
    }

    // 2c. Use stealth / evasive retreat / sprint-to-flee skills
    const escapeSelfIds = [
      'goblin_evasive_retreat',
      'thief_hiding',
      'goblin_shadow_hide',
      'gunslinger_panic',
    ];
    for (const escId of escapeSelfIds) {
      const escSkill = getUnitSkillById(aiUnit, escId, inRunMode);
      if (escSkill && getSkillPreview(state, aiUnit, escSkill, aiUnit.x, aiUnit.z, options).valid) {
        return { type: 'skill', skillId: escSkill.id, tx: aiUnit.x, tz: aiUnit.z };
      }
    }

    if (availMove <= 0 && aiUnit.pa >= 1) {
      const sprintSkill = getUnitSkillById(aiUnit, 'sprint', inRunMode);
      if (
        sprintSkill &&
        getSkillPreview(state, aiUnit, sprintSkill, aiUnit.x, aiUnit.z, options).valid
      ) {
        const postSprintFlee = findRetreatDestination(
          state,
          aiUnit,
          allEnemies,
          getEffectiveSpeed(aiUnit),
          true,
        );
        if (postSprintFlee) {
          return { type: 'skill', skillId: sprintSkill.id, tx: aiUnit.x, tz: aiUnit.z };
        }
      }
    }

    // 2d. Self-heal skill if available
    for (const s of skills) {
      if (
        s.healBase &&
        (s.targetType === 'self' ||
          s.targetType === 'self_or_ally' ||
          s.targetType === 'enemy_or_ally' ||
          s.targetType === 'area_3x3_ally') &&
        canAiAffordSkillGold(s, options) &&
        getSkillPreview(state, aiUnit, s, aiUnit.x, aiUnit.z, options).valid
      ) {
        return { type: 'skill', skillId: s.id, tx: aiUnit.x, tz: aiUnit.z };
      }
    }

    // 2e. Defensive survival buff / Dodge / Crouch instead of marching toward danger
    const defenseSelfIds = ['mage_magic_shield', 'swordsman_endure', 'orc_unyielding_stance', 'dodge'];
    for (const defId of defenseSelfIds) {
      const defSkill = getUnitSkillById(aiUnit, defId, inRunMode);
      if (
        defSkill &&
        aiUnit.status.dodgingTurns === 0 &&
        getSkillPreview(state, aiUnit, defSkill, aiUnit.x, aiUnit.z, options).valid
      ) {
        return { type: 'skill', skillId: defSkill.id, tx: aiUnit.x, tz: aiUnit.z };
      }
    }
    if (minEnemyDist >= 2 && !aiUnit.status.crouching) {
      const crouchSkill = getUnitSkillById(aiUnit, 'maneuver_crouch', inRunMode);
      if (
        crouchSkill &&
        getSkillPreview(state, aiUnit, crouchSkill, aiUnit.x, aiUnit.z, options).valid
      ) {
        return { type: 'skill', skillId: crouchSkill.id, tx: aiUnit.x, tz: aiUnit.z };
      }
    }

    return { type: 'end_turn' };
  }

  // UNIVERSAL CONTRACT OBJECTIVE AI (Red team when not provoked):
  // - Extraction ("Carga Pesada"): actively pursue and loot/destroy uncollected cargo nodes.
  // - Defense ("Última Barricada"): prioritize attacking and advancing toward standing supply crates.
  if (aiUnit.team === 'red' && !taunter && state.contractRuntime) {
    const basicSkill = getUnitSkillById(aiUnit, 'basic_attack', inRunMode);

    if (
      state.contractRuntime.kind === 'extraction' &&
      state.contractRuntime.cargoNodes &&
      minEnemyDist > 1
    ) {
      const intactCargo = state.contractRuntime.cargoNodes.filter(
        (n) => !n.collected && !n.destroyed,
      );
      if (intactCargo.length > 0) {
        intactCargo.sort(
          (a, b) =>
            gridDistance(aiUnit, { x: a.x, z: a.z }) -
            gridDistance(aiUnit, { x: b.x, z: b.z }),
        );
        const targetCargo = intactCargo[0];
        if (basicSkill && aiUnit.pa >= basicSkill.paCost) {
          const prev = getSkillPreview(
            state,
            aiUnit,
            basicSkill,
            targetCargo.x,
            targetCargo.z,
            options,
          );
          if (prev.valid) {
            return {
              type: 'skill',
              skillId: basicSkill.id,
              tx: targetCargo.x,
              tz: targetCargo.z,
            };
          }
        }
        if (availMove > 0) {
          const reachable = computeReachableTiles(
            state.grid,
            state.mapSize,
            state.units,
            aiUnit,
            availMove,
          );
          const curDist = gridDistance(aiUnit, { x: targetCargo.x, z: targetCargo.z });
          if (reachable.has(`${targetCargo.x},${targetCargo.z}`)) {
            return { type: 'move', x: targetCargo.x, z: targetCargo.z };
          }
          let bestTile: { x: number; z: number } | null = null;
          let bestDist = curDist;
          for (const key of reachable.keys()) {
            const [tx, tz] = key.split(',').map(Number);
            if (tx === aiUnit.x && tz === aiUnit.z) continue;
            const d = gridDistance({ x: tx, z: tz }, { x: targetCargo.x, z: targetCargo.z });
            if (d < bestDist) {
              bestDist = d;
              bestTile = { x: tx, z: tz };
            }
          }
          if (bestTile) {
            return { type: 'move', x: bestTile.x, z: bestTile.z };
          }
        }
      }
    }

    if (
      state.contractRuntime.kind === 'defense' &&
      state.contractRuntime.defenseCrates
    ) {
      const standingCrates = state.contractRuntime.defenseCrates.filter(
        (c) => !c.destroyed && c.hp > 0,
      );
      if (standingCrates.length > 0) {
        standingCrates.sort(
          (a, b) =>
            gridDistance(aiUnit, { x: a.x, z: a.z }) -
            gridDistance(aiUnit, { x: b.x, z: b.z }),
        );
        const targetCrate = standingCrates[0];
        if (basicSkill && aiUnit.pa >= basicSkill.paCost) {
          const prev = getSkillPreview(
            state,
            aiUnit,
            basicSkill,
            targetCrate.x,
            targetCrate.z,
            options,
          );
          if (prev.valid) {
            return {
              type: 'skill',
              skillId: basicSkill.id,
              tx: targetCrate.x,
              tz: targetCrate.z,
            };
          }
        }
        const heroInBasicRange = focusEnemies.some(
          (e) =>
            basicSkill &&
            getSkillPreview(state, aiUnit, basicSkill, e.x, e.z, options).valid,
        );
        if (availMove > 0 && !heroInBasicRange) {
          const reachable = computeReachableTiles(
            state.grid,
            state.mapSize,
            state.units,
            aiUnit,
            availMove,
          );
          const curDist = gridDistance(aiUnit, { x: targetCrate.x, z: targetCrate.z });
          let bestTile: { x: number; z: number } | null = null;
          let bestDist = curDist;
          for (const key of reachable.keys()) {
            const [tx, tz] = key.split(',').map(Number);
            if (tx === aiUnit.x && tz === aiUnit.z) continue;
            const d = gridDistance({ x: tx, z: tz }, { x: targetCrate.x, z: targetCrate.z });
            if (d < bestDist) {
              bestDist = d;
              bestTile = { x: tx, z: tz };
            }
          }
          if (bestTile) {
            return { type: 'move', x: bestTile.x, z: bestTile.z };
          }
        }
      }
    }
  }

  const immediateAct = findBestAction(state, aiUnit, focusEnemies, allies, skills, options);

  // 0. Goblin Salteador kite away with leftover move (blocked while Provoked)
  if (
    !taunter &&
    aiUnit.monsterSubclass === 'goblin_salteador' &&
    aiUnit.moveTilesLeft > 0 &&
    aiUnit.pa === 0
  ) {
    const kiteDest = findRetreatDestination(state, aiUnit, allEnemies, availMove);
    if (kiteDest) {
      return { type: 'move', x: kiteDest.x, z: kiteDest.z };
    }
  }

  // 1. Free (0-PA) tactical self buffs & smart elemental imbue (Taekwon Brisa Leve) before attacking
  if (!taunter) {
    for (const s of skills) {
      if (s.targetType !== 'self' || s.paCost !== 0) continue;
      if (s.isCrouchAction || s.isStandUpAction || s.isReloadAction || s.isPrepareAction) continue;
      if (!canAiAffordSkillGold(s, options)) continue;

      if (s.imbueElementTurns && s.requiresElementChoice && s.requiresElementChoice.length > 0) {
        if (aiUnit.pa < 1) continue;
        const imbueEval = pickBestElementForImbueSkill(state, aiUnit, s, focusEnemies, availMove);
        if (
          imbueEval &&
          minEnemyDist <= availMove + Math.max(2, aiUnit.weaponRange + 1) &&
          (imbueEval.gain >= 0.35 ||
            (aiUnit.status.tempImbueTurns === 0 && imbueEval.bestAvgMult >= 1.25)) &&
          imbueEval.bestAvgMult >= 1.0
        ) {
          const prev = getSkillPreview(state, aiUnit, s, aiUnit.x, aiUnit.z, {
            ...options,
            chosenElement: imbueEval.bestElement,
          });
          if (prev.valid) {
            return {
              type: 'skill',
              skillId: s.id,
              tx: aiUnit.x,
              tz: aiUnit.z,
              chosenElement: imbueEval.bestElement,
            };
          }
        }
        continue;
      }

      if (!getSkillPreview(state, aiUnit, s, aiUnit.x, aiUnit.z, options).valid) continue;

      if (s.concentrateBonus && aiUnit.status.concentrateTurns === 0) {
        return { type: 'skill', skillId: s.id, tx: aiUnit.x, tz: aiUnit.z };
      }
      if (s.vigorRdBonus && aiUnit.status.vigorTurns === 0 && minEnemyDist <= 4) {
        return { type: 'skill', skillId: s.id, tx: aiUnit.x, tz: aiUnit.z };
      }
      if (s.magicShieldRdBonus && aiUnit.status.magicShieldTurns === 0 && minEnemyDist <= 6) {
        return { type: 'skill', skillId: s.id, tx: aiUnit.x, tz: aiUnit.z };
      }
      if (s.warcryForBonus && aiUnit.status.warcryTurns === 0 && minEnemyDist <= 4) {
        return { type: 'skill', skillId: s.id, tx: aiUnit.x, tz: aiUnit.z };
      }
      if (s.coinFlipBuff && aiUnit.status.coinFlipTurns === 0) {
        return { type: 'skill', skillId: s.id, tx: aiUnit.x, tz: aiUnit.z };
      }
      if (s.gunslingerPanicFlee && aiUnit.status.gunslingerPanicTurns === 0 && minEnemyDist <= 2) {
        return { type: 'skill', skillId: s.id, tx: aiUnit.x, tz: aiUnit.z };
      }
      if (s.agiUpBonus && aiUnit.status.agiUpTurns === 0 && minEnemyDist > 1) {
        return { type: 'skill', skillId: s.id, tx: aiUnit.x, tz: aiUnit.z };
      }
    }

    // 1a. Smart 1-PA Elemental Imbue (Archer Flecha Elemental): switch element when it unlocks weakness or removes resistance
    if (aiUnit.pa >= 2) {
      for (const s of skills) {
        if (
          s.targetType !== 'self' ||
          s.paCost !== 1 ||
          !s.imbueElementTurns ||
          !s.requiresElementChoice ||
          s.requiresElementChoice.length === 0
        ) {
          continue;
        }
        if (!canAiAffordSkillGold(s, options)) continue;
        const imbueEval = pickBestElementForImbueSkill(state, aiUnit, s, focusEnemies, availMove);
        if (
          imbueEval &&
          minEnemyDist <= Math.max(2, aiUnit.weaponRange) + availMove + 1 &&
          imbueEval.bestAvgMult >= 1.1 &&
          (imbueEval.gain >= 0.4 ||
            (aiUnit.status.tempImbueTurns === 0 && imbueEval.bestAvgMult >= 1.35))
        ) {
          // Do not spend PA crafting arrows if an immediate kill is already lined up
          const immediateCanKill = Boolean(immediateAct && immediateAct.score >= 88);
          if (!immediateCanKill) {
            const prev = getSkillPreview(state, aiUnit, s, aiUnit.x, aiUnit.z, {
              ...options,
              chosenElement: imbueEval.bestElement,
            });
            if (prev.valid) {
              return {
                type: 'skill',
                skillId: s.id,
                tx: aiUnit.x,
                tz: aiUnit.z,
                chosenElement: imbueEval.bestElement,
              };
            }
          }
        }
      }
    }

    // 1b. Monster 1-PA setup skills when 2+ PA remain (or Brood Frenzy / Protective Cocoon)
    if (aiUnit.pa >= 2) {
      if (aiUnit.monsterSubclass === 'orc_guardiao' && aiUnit.status.unyieldingTurns === 0) {
        const stance = getUnitSkillById(aiUnit, 'orc_unyielding_stance', inRunMode);
        if (stance && getSkillPreview(state, aiUnit, stance, aiUnit.x, aiUnit.z, options).valid) {
          const nearAction =
            minEnemyDist <= 2 ||
            allies.some((a) => a.id !== aiUnit.id && gridDistance(aiUnit, a) <= 1);
          if (nearAction && (!immediateAct || immediateAct.score < 55)) {
            return { type: 'skill', skillId: stance.id, tx: aiUnit.x, tz: aiUnit.z };
          }
        }
      }

      const broodFrenzy = skills.find((s) => Boolean(s.allySubclassBlessingFilter));
      if (
        broodFrenzy &&
        getSkillPreview(state, aiUnit, broodFrenzy, aiUnit.x, aiUnit.z, options).valid
      ) {
        const unbuffedAllies = allies.filter(
          (a) =>
            a.id !== aiUnit.id &&
            a.monsterSubclass &&
            broodFrenzy.allySubclassBlessingFilter!.includes(a.monsterSubclass) &&
            a.status.blessingTurns === 0,
        );
        if (unbuffedAllies.length >= 1) {
          return { type: 'skill', skillId: broodFrenzy.id, tx: aiUnit.x, tz: aiUnit.z };
        }
      }
    }

    // 2. Cautious Ranged positioning: if threatened at close quarters (dist <= 1, or melee threat at dist <= 2 without cover),
    // prefer repositioning to safe distance/cover before attacking (unless guaranteed kill shot)
    const minMeleeThreatDist = allEnemies
      .filter((e) => !e.isRangedWeapon && e.weaponRange <= 2)
      .reduce((m, e) => Math.min(m, gridDistance(aiUnit, e)), Infinity);
    const inCoverNow = isAdjacentToCover(state.grid, state.mapSize, aiUnit.x, aiUnit.z);
    const rangedEndangered =
      isRanged &&
      (minEnemyDist <= 1 || (minMeleeThreatDist <= 2 && !inCoverNow));

    if (
      rangedEndangered &&
      availMove > 0 &&
      aiUnit.pa >= 1 &&
      (!immediateAct || immediateAct.score < 86)
    ) {
      const bestKite = findBestMoveDestination(
        state,
        aiUnit,
        focusEnemies,
        allies,
        availMove,
        immediateAct,
        options,
      );
      if (bestKite) {
        return { type: 'move', x: bestKite.x, z: bestKite.z };
      }
      const retreatTile = findRetreatDestination(state, aiUnit, allEnemies, availMove, false);
      if (retreatTile) {
        return { type: 'move', x: retreatTile.x, z: retreatTile.z };
      }
    }
  }

  // 3. Fire immediate high-value action (cautious ranged units avoid point-blank trades if they can still reposition)
  const inCover = isAdjacentToCover(state.grid, state.mapSize, aiUnit.x, aiUnit.z);
  const rangedShouldMoveFirst =
    !taunter &&
    isRanged &&
    minEnemyDist <= 1 &&
    availMove > 0 &&
    (!immediateAct || immediateAct.score < 86);
  if (
    immediateAct &&
    !rangedShouldMoveFirst &&
    (availMove === 0 ||
      immediateAct.score >= 48 ||
      (isRanged &&
        minEnemyDist >= 2 &&
        (!aiUnit.hasMovedThisTurn || inCover || minEnemyDist >= 3) &&
        immediateAct.score >= 28))
  ) {
    return immediateAct.step;
  }

  // 4. Move toward tactical goal (0 PA)
  if (availMove > 0) {
    const bestMove = findBestMoveDestination(
      state,
      aiUnit,
      focusEnemies,
      allies,
      availMove,
      immediateAct,
      options,
    );
    if (bestMove) {
      return { type: 'move', x: bestMove.x, z: bestMove.z };
    }
  }

  // 4b. Use offensive dash (Corrida & Salto) to close distance if still out of melee range
  if (!isRanged && minEnemyDist > 1) {
    const dashSkill = skills.find(
      (s) =>
        s.targetType === 'dash_tile' &&
        s.isDashCollision &&
        canAiAffordSkillGold(s, options) &&
        (aiUnit.cooldowns[s.id] ?? 0) === 0 &&
        s.paCost <= aiUnit.pa &&
        getEffectiveSkillPmCost(aiUnit, s, inRunMode) <= aiUnit.pm,
    );
    if (dashSkill) {
      const gapCloseTile = findBestApproachDashTile(state, aiUnit, dashSkill, focusEnemies, options);
      if (gapCloseTile) {
        return { type: 'skill', skillId: dashSkill.id, tx: gapCloseTile.x, tz: gapCloseTile.z };
      }
    }
  }

  // 4c. Activate Correr (1 PA) for monsters if free walk was spent and unit needs to close distance
  if (availMove <= 0 && !immediateAct && aiUnit.pa >= 1) {
    const sprintSkill = getUnitSkillById(aiUnit, 'sprint', inRunMode);
    if (
      sprintSkill &&
      getSkillPreview(state, aiUnit, sprintSkill, aiUnit.x, aiUnit.z, options).valid
    ) {
      const hasSpecialFollowUp =
        aiUnit.pa >= 2 &&
        skills.some(
          (s) =>
            !s.isBasicAttack &&
            Boolean(s.damageKind) &&
            s.paCost <= aiUnit.pa - 1 &&
            (aiUnit.cooldowns[s.id] ?? 0) === 0 &&
            getEffectiveSkillPmCost(aiUnit, s, inRunMode) <= aiUnit.pm,
        );
      const meleeClosingGap = !isRanged && minEnemyDist > 1;
      const rangedClosingGap = isRanged && minEnemyDist > Math.max(2, aiUnit.weaponRange);
      if (meleeClosingGap || rangedClosingGap || hasSpecialFollowUp) {
        const postSprintMove = findBestMoveDestination(
          state,
          aiUnit,
          focusEnemies,
          allies,
          getEffectiveSpeed(aiUnit),
          null,
          options,
        );
        if (postSprintMove) {
          return { type: 'skill', skillId: sprintSkill.id, tx: aiUnit.x, tz: aiUnit.z };
        }
      }
    }
  }

  // 5. Any remaining offensive/heal action
  if (immediateAct) {
    return immediateAct.step;
  }

  // 6. Monster Defensive / Retreat skills & Hero Preparar (Reação) when no target is in reach (blocked while Provoked)
  if (!taunter && aiUnit.pa >= 1) {
    if (
      aiUnit.monsterSubclass === 'goblin_salteador' &&
      minEnemyDist <= 2 &&
      aiUnit.status.dodgingTurns === 0
    ) {
      const retreat = getUnitSkillById(aiUnit, 'goblin_evasive_retreat');
      if (retreat && getSkillPreview(state, aiUnit, retreat, aiUnit.x, aiUnit.z).valid) {
        return { type: 'skill', skillId: retreat.id, tx: aiUnit.x, tz: aiUnit.z };
      }
    }

    if (
      aiUnit.monsterSubclass === 'goblin_furtivo' &&
      minEnemyDist > 3 &&
      aiUnit.status.dodgingTurns === 0
    ) {
      const hide = getUnitSkillById(aiUnit, 'goblin_shadow_hide');
      if (hide && getSkillPreview(state, aiUnit, hide, aiUnit.x, aiUnit.z).valid) {
        return { type: 'skill', skillId: hide.id, tx: aiUnit.x, tz: aiUnit.z };
      }
    }

    // Fabre: Casulo Protetor (+12 RD Física) when injured or holding ground with leftover PA
    const cocoonSkill = skills.find((s) => Boolean(s.cocoonLockMoveTurns));
    if (
      cocoonSkill &&
      (aiUnit.status.cocoonTurns ?? 0) === 0 &&
      (hpRatio < 0.78 || minEnemyDist <= 2) &&
      getSkillPreview(state, aiUnit, cocoonSkill, aiUnit.x, aiUnit.z, options).valid
    ) {
      return { type: 'skill', skillId: cocoonSkill.id, tx: aiUnit.x, tz: aiUnit.z };
    }

    // Cautious Ranged units (both heroes AND ranged monsters) & heroes with spare PA use Preparar
    // ONLY when an enemy can actually step into trigger range before the next turn — otherwise preserve PA!
    if (
      (!aiUnit.isMonster || isRanged) &&
      !aiUnit.status.preparedReaction &&
      !(aiUnit.needsReload && aiUnit.isRangedWeapon) &&
      canPreparePossiblyTrigger(state, aiUnit, allEnemies, inRunMode)
    ) {
      const prepareSkill = getUnitSkillById(aiUnit, 'maneuver_prepare', inRunMode);
      if (
        prepareSkill &&
        getSkillPreview(state, aiUnit, prepareSkill, aiUnit.x, aiUnit.z, options).valid
      ) {
        return { type: 'skill', skillId: prepareSkill.id, tx: aiUnit.x, tz: aiUnit.z };
      }
    }

    // Only spend leftover PA on Dodge if an enemy can genuinely threaten this unit next turn (otherwise preserve PA)
    if (
      aiUnit.status.dodgingTurns === 0 &&
      canAnyEnemyThreatenUnitNextTurn(state, aiUnit, allEnemies, inRunMode)
    ) {
      const dodge = skills.find((s) => s.id === 'dodge');
      if (dodge && getSkillPreview(state, aiUnit, dodge, aiUnit.x, aiUnit.z).valid) {
        return { type: 'skill', skillId: dodge.id, tx: aiUnit.x, tz: aiUnit.z };
      }
    }
  }

  return { type: 'end_turn' };
}

function findBestAction(
  state: GameState,
  aiUnit: CombatUnit,
  enemies: CombatUnit[],
  allies: CombatUnit[],
  allSkills: SkillDefinition[],
  options?: SkillExecutionOptions,
): { step: AiStep; score: number } | null {
  const skills = allSkills.filter(
    (s) => !NON_OFFENSIVE_SELF_IDS.has(s.id) && canAiAffordSkillGold(s, options),
  );

  let bestStep: AiStep | null = null;
  let bestScore = -Infinity;

  // A. Ally Sanctuary 3x3 Heal
  for (const skill of skills) {
    if (skill.targetType !== 'area_3x3_ally') continue;
    for (const anchor of allies) {
      const prev = getSkillPreview(state, aiUnit, skill, anchor.x, anchor.z, options);
      if (!prev.valid || !prev.aoeTiles) continue;
      const injured = allies.filter(
        (a) =>
          prev.aoeTiles!.some((c) => c.x === a.x && c.z === a.z) &&
          (a.hp < a.maxHp * 0.78 ||
            a.status.poisonTurns > 0 ||
            a.status.bleedTurns > 0 ||
            a.status.burnTurns > 0),
      );
      if (injured.length === 0) continue;
      const score = injured.reduce((s, a) => s + (a.maxHp - a.hp) * 3.0 + 18, 0);
      if (score > bestScore) {
        bestScore = score;
        bestStep = { type: 'skill', skillId: skill.id, tx: anchor.x, tz: anchor.z };
      }
    }
  }

  // B. Single Ally Heal / Buff / Cleanse (ally, self_or_ally, enemy_or_ally)
  for (const skill of skills) {
    if (
      skill.targetType !== 'ally' &&
      skill.targetType !== 'self_or_ally' &&
      skill.targetType !== 'enemy_or_ally'
    ) {
      continue;
    }
    for (const ally of allies) {
      const hpRatio = ally.hp / ally.maxHp;
      const hasDebuff =
        ally.status.bleedTurns > 0 ||
        ally.status.poisonTurns > 0 ||
        ally.status.slowedTurns > 0 ||
        ally.status.blindTurns > 0 ||
        ally.status.rootedTurns > 0;
      const healThreshold = ally.isBoss ? 0.9 : 0.72;

      if (skill.healBase && !skill.cleanseNegativeCount) {
        if (hpRatio > healThreshold && !hasDebuff) continue;
      } else if (skill.cleanseNegativeCount && !skill.healBase) {
        if (!hasDebuff) continue;
      } else if (skill.blessingStatBonus) {
        if (ally.status.blessingTurns > 0) continue;
      } else if (skill.agiUpBonus) {
        if (ally.status.agiUpTurns > 0 && ally.status.slowedTurns === 0) continue;
      } else if (!skill.healBase) {
        if (ally.status.blessedTurns > 0 || ally.hp === ally.maxHp) continue;
      }

      const prev = getSkillPreview(state, aiUnit, skill, ally.x, ally.z, options);
      if (!prev.valid) continue;

      const missing = ally.maxHp - ally.hp;
      const bossPriority = ally.isBoss ? 48 : 0;
      let score = 26;
      if (skill.healBase) {
        score = missing * 3.1 + (hpRatio < 0.45 ? 42 : 16) + (hasDebuff ? 12 : 0) + bossPriority;
      } else if (skill.cleanseNegativeCount) {
        score = hasDebuff ? 48 : 0;
      } else if (skill.blessingStatBonus || skill.agiUpBonus) {
        score = skill.paCost === 0 ? 54 : 34;
      } else {
        score = 28 + (ally.hasShield ? 10 : 4);
      }

      if (score > bestScore) {
        bestScore = score;
        bestStep = { type: 'skill', skillId: skill.id, tx: ally.x, tz: ally.z };
      }
    }
  }

  // C. AoE 3x3 Self (Golems, Impacto Explosivo, Chute do Tornado)
  for (const skill of skills) {
    if (skill.targetType !== 'area_3x3_self') continue;
    const elemChoices: Array<ChoosableElement | undefined> =
      skill.requiresElementChoice && skill.requiresElementChoice.length > 0
        ? skill.requiresElementChoice
        : [undefined];
    for (const candElem of elemChoices) {
      const evalOpts = candElem ? { ...options, chosenElement: candElem } : options;
      const prev = getSkillPreview(state, aiUnit, skill, aiUnit.x, aiUnit.z, evalOpts);
      if (!prev.valid || !prev.aoeTiles) continue;
      const hitEnemies = enemies.filter((e) =>
        prev.aoeTiles!.some((c) => c.x === e.x && c.z === e.z),
      );
      if (hitEnemies.length === 0) continue;
      if (!skill.damageKind && skill.stunChancePct) {
        const unstunnedCount = hitEnemies.filter(
          (e) => e.status.stunnedTurns === 0 && e.status.fortressTurns === 0 && e.status.vigorTurns === 0,
        ).length;
        if (unstunnedCount === 0) continue;
        const score = unstunnedCount * 48 + (unstunnedCount >= 2 ? 28 : 0);
        if (score > bestScore) {
          bestScore = score;
          bestStep = {
            type: 'skill',
            skillId: skill.id,
            tx: aiUnit.x,
            tz: aiUnit.z,
            chosenElement: candElem,
          };
        }
        continue;
      }
      const atkElem = resolveSkillAttackElement(aiUnit, skill, candElem);
      const baseEstDmg = prev.expectedDamageAvg ?? 22;
      const sampleMult = Math.max(0.25, prev.elementMultiplier || 1);
      const ccBonus =
        skill.appliesStatus === 'stunned' || skill.appliesStatus === 'paralyzed' ? 16 : 6;
      const hasCc = Boolean(skill.appliesStatus || skill.stunChancePct || skill.pushDistance);
      let score = 0;
      for (const he of hitEnemies) {
        const m = evaluateElementMatchup(atkElem, he, state.weather, aiUnit);
        const scaledDmg = (baseEstDmg / sampleMult) * m;
        score += scaledDmg * 2.5 + ccBonus + getElementalScoreAdjustment(m, hasCc) * 0.65;
      }
      if (score > bestScore) {
        bestScore = score;
        bestStep = {
          type: 'skill',
          skillId: skill.id,
          tx: aiUnit.x,
          tz: aiUnit.z,
          chosenElement: candElem,
        };
      }
    }
  }

  // D. AoE 2x2 / 3x3 Offensive (Chuva de Flechas, Tempestade de Raios, Bolas de Fogo, etc.)
  for (const skill of skills) {
    if (skill.targetType !== 'area_2x2' && skill.targetType !== 'area_3x3') continue;
    const mapH = state.mapHeight ?? state.grid.length;
    const mapW = state.mapWidth ?? state.grid[0]?.length ?? state.mapSize;
    const elemChoices: Array<ChoosableElement | undefined> =
      skill.requiresElementChoice && skill.requiresElementChoice.length > 0
        ? skill.requiresElementChoice
        : [undefined];
    for (let z = 0; z < mapH; z++) {
      for (let x = 0; x < mapW; x++) {
        for (const candElem of elemChoices) {
          const evalOpts = candElem ? { ...options, chosenElement: candElem } : options;
          const prev = getSkillPreview(state, aiUnit, skill, x, z, evalOpts);
          if (!prev.valid || !prev.aoeTiles) continue;
          const hitEnemies = enemies.filter((e) =>
            prev.aoeTiles!.some((c) => c.x === e.x && c.z === e.z),
          );
          const hitAllies = allies.filter((a) =>
            prev.aoeTiles!.some((c) => c.x === a.x && c.z === a.z),
          );
          if (hitEnemies.length === 0 || hitAllies.length > 0) continue;

          const atkElem = resolveSkillAttackElement(aiUnit, skill, candElem);
          const baseEstDmg = prev.expectedDamageAvg ?? 22;
          const sampleMult = Math.max(0.25, prev.elementMultiplier || 1);
          const hasCc = Boolean(skill.appliesStatus || skill.freezeOrSlowSplit || skill.stunChancePct);
          let score = 0;
          for (const he of hitEnemies) {
            const m = evaluateElementMatchup(atkElem, he, state.weather, aiUnit);
            const scaledDmg = (baseEstDmg / sampleMult) * m;
            score += scaledDmg * 2.6 + 16 + getElementalScoreAdjustment(m, hasCc) * 0.7;
          }
          if (skill.leavesFireHazard) {
            score += 10 * hitEnemies.length;
          }
          if (score > bestScore) {
            bestScore = score;
            bestStep = {
              type: 'skill',
              skillId: skill.id,
              tx: x,
              tz: z,
              chosenElement: candElem,
            };
          }
        }
      }
    }
  }

  // E. Line Skills (Rajada Certeira, Relâmpago, etc.)
  for (const skill of skills) {
    if (skill.targetType !== 'line') continue;
    const elemChoices: Array<ChoosableElement | undefined> =
      skill.requiresElementChoice && skill.requiresElementChoice.length > 0
        ? skill.requiresElementChoice
        : [undefined];
    for (const enemy of enemies) {
      for (const candElem of elemChoices) {
        const evalOpts = candElem ? { ...options, chosenElement: candElem } : options;
        const prev = getSkillPreview(state, aiUnit, skill, enemy.x, enemy.z, evalOpts);
        if (!prev.valid || !prev.aoeTiles) continue;
        const hitEnemies = enemies.filter((e) =>
          prev.aoeTiles!.some((c) => c.x === e.x && c.z === e.z),
        );
        if (hitEnemies.length === 0) continue;
        const atkElem = resolveSkillAttackElement(aiUnit, skill, candElem);
        const hasCc = Boolean(skill.appliesStatus || skill.stunChancePct);
        let score = 0;
        for (const he of hitEnemies) {
          const m = evaluateElementMatchup(atkElem, he, state.weather, aiUnit);
          score += 36 * Math.max(0.15, m) + getElementalScoreAdjustment(m, hasCc) * 0.65;
        }
        if (score > bestScore) {
          bestScore = score;
          bestStep = {
            type: 'skill',
            skillId: skill.id,
            tx: enemy.x,
            tz: enemy.z,
            chosenElement: candElem,
          };
        }
      }
    }
  }

  // F. Prisão Terrestre (ground_pillars) to block melee threat
  for (const skill of skills) {
    if (skill.targetType !== 'ground_pillars') continue;
    for (const enemy of enemies) {
      if (gridDistance(aiUnit, enemy) < 2 || gridDistance(aiUnit, enemy) > 5) continue;
      const midX = Math.round((aiUnit.x + enemy.x) / 2);
      const midZ = Math.round((aiUnit.z + enemy.z) / 2);
      const prev = getSkillPreview(state, aiUnit, skill, midX, midZ, options);
      if (!prev.valid) continue;
      const score = 40;
      if (score > bestScore) {
        bestScore = score;
        bestStep = { type: 'skill', skillId: skill.id, tx: midX, tz: midZ };
      }
    }
  }

  // F2. Escudo Sagrado (tile_barrier) against ranged enemies
  for (const skill of skills) {
    if (skill.targetType !== 'tile_barrier') continue;
    const hasRangedEnemy = enemies.some((e) => e.isRangedWeapon || e.weaponRange >= 3);
    if (!hasRangedEnemy) continue;
    const targetAlly = allies.find((a) => a.hp < a.maxHp * 0.85) ?? aiUnit;
    const prev = getSkillPreview(state, aiUnit, skill, targetAlly.x, targetAlly.z, options);
    if (!prev.valid) continue;
    const tile = state.grid[targetAlly.z][targetAlly.x];
    if ((tile.sacredBarrierTurns ?? 0) > 0) continue;
    const score = 36;
    if (score > bestScore) {
      bestScore = score;
      bestStep = { type: 'skill', skillId: skill.id, tx: targetAlly.x, tz: targetAlly.z };
    }
  }

  // G. Explosive Barrels
  const barrelH = state.mapHeight ?? state.grid.length;
  const barrelW = state.mapWidth ?? state.grid[0]?.length ?? state.mapSize;
  for (let z = 0; z < barrelH; z++) {
    for (let x = 0; x < barrelW; x++) {
      const tile = state.grid[z][x];
      if (tile.obstacle !== 'explosive_barrel' || tile.destroyed) continue;
      const enemyVictims = enemies.filter((e) => chebyshevDistance(e, { x, z }) <= 1).length;
      const allyRisk = allies.filter((u) => chebyshevDistance(u, { x, z }) <= 1).length;
      if (enemyVictims === 0 || allyRisk > 0) continue;

      for (const skill of skills) {
        if (skill.targetType !== 'enemy_or_barrel') continue;
        // Never waste Mammonita on barrels
        if (skill.id === 'merchant_mammonite') continue;
        const prev = getSkillPreview(state, aiUnit, skill, x, z, options);
        if (!prev.valid) continue;
        const score = enemyVictims * 48;
        if (score > bestScore) {
          bestScore = score;
          bestStep = { type: 'skill', skillId: skill.id, tx: x, tz: z };
        }
      }
    }
  }

  // G2. Defense Contract Supply Crates (Red team tries to smash crates when in range)
  if (aiUnit.team === 'red' && state.contractRuntime?.kind === 'defense' && state.contractRuntime.defenseCrates) {
    for (const crate of state.contractRuntime.defenseCrates) {
      if (crate.destroyed) continue;
      for (const skill of skills) {
        if (!skill.damageKind) continue;
        if (
          skill.targetType !== 'enemy' &&
          skill.targetType !== 'enemy_or_barrel' &&
          skill.targetType !== 'cleave_2'
        ) {
          continue;
        }
        const prev = getSkillPreview(state, aiUnit, skill, crate.x, crate.z, options);
        if (!prev.valid) continue;
        const score = 58;
        if (score > bestScore) {
          bestScore = score;
          bestStep = { type: 'skill', skillId: skill.id, tx: crate.x, tz: crate.z };
        }
      }
    }
  }

  // H. Single Enemy Targets (includes cleave_2, enemy_or_ally vs Undead/Sombrio, and 0-PA debuffs)
  for (const skill of skills) {
    if (
      skill.targetType !== 'enemy' &&
      skill.targetType !== 'enemy_or_barrel' &&
      skill.targetType !== 'cleave_2' &&
      skill.targetType !== 'enemy_or_ally'
    ) {
      continue;
    }
    const elemChoices: Array<ChoosableElement | undefined> =
      skill.requiresElementChoice && skill.requiresElementChoice.length > 0
        ? skill.requiresElementChoice
        : [undefined];

    for (const enemy of enemies) {
      // AI reserves Mammonita exclusively for Boss enemies so it never drains party gold on regular mobs
      if (skill.id === 'merchant_mammonite' && !enemy.isBoss) {
        continue;
      }

      for (const candElem of elemChoices) {
        const evalOpts = candElem ? { ...options, chosenElement: candElem } : options;
        const prev = getSkillPreview(state, aiUnit, skill, enemy.x, enemy.z, evalOpts);
        if (!prev.valid) continue;

        // Pure debuffs (Provocar, Diminuir Agilidade, Bênção vs Sombrio, Chutar Areia, Gesto Zombeteiro)
        if (!skill.damageKind && !skill.healCanDamageUndeadOrShadow) {
          if (skill.provokeRdPenalty && enemy.status.tauntTurns > 0) continue;
          if (skill.agiDownMovePenalty && enemy.status.agiDownTurns > 0) continue;
          if (skill.appliesStatus === 'slowed' && enemy.status.slowedTurns > 0) continue;
          if (skill.blessingUndeadDcPenalty && enemy.status.blessingDebuffTurns > 0) continue;
          if (skill.sandDcPenalty && enemy.status.sandBlindTurns > 0) continue;
          if (skill.fleeDebuffAmount && (enemy.status.evasionDebuffTurns ?? 0) > 0) continue;
          const debuffScore =
            skill.paCost === 0
              ? 68
              : skill.sandDcPenalty
                ? 42
                : 30;
          if (debuffScore > bestScore) {
            bestScore = debuffScore;
            bestStep = { type: 'skill', skillId: skill.id, tx: enemy.x, tz: enemy.z };
          }
          continue;
        }

        const avgDmg = prev.expectedDamageAvg ?? 12;
        const hitFactor = prev.hitChancePct / 100;
        const killBonus = enemy.hp <= avgDmg ? 44 : 0;
        const flankBonus = prev.isFlanking ? 9 : 0;
        const armorPierceBonus =
          (skill.ignoresPhysicalRd || skill.rdSubtraction || skill.ignoreRdPct) &&
          enemy.physicalRd >= 6
            ? 14
            : 0;
        const cleaveExtra = prev.aoeTiles && prev.aoeTiles.length > 1 ? 22 : 0;
        const hasCc = Boolean(
          skill.appliesStatus ||
            skill.vigSaveOrStun ||
            skill.stripShieldsAndStances ||
            skill.stunChancePct ||
            skill.freezeOrSlowSplit ||
            skill.petrifyBaseChancePct ||
            skill.proneBaseChancePct,
        );
        const statusBonus = hasCc ? 9 : 0;
        const packFreezeBonus = skill.freezeIfTargetSlowed
          ? enemy.status.slowedTurns > 0
            ? 34
            : -16
          : 0;
        const priorityTargetBonus =
          enemy.profession === 'mage' ||
          enemy.profession === 'acolyte' ||
          enemy.monsterSubclass === 'skeleton_necromante'
            ? 8
            : 0;

        const atkElem = resolveSkillAttackElement(aiUnit, skill, candElem);
        const elemMatchup = evaluateElementMatchup(atkElem, enemy, state.weather, aiUnit);
        const elemAdjust = getElementalScoreAdjustment(elemMatchup, hasCc);
        const crouchDiveBonus =
          skill.crouchDamageMultiplier && enemy.status.crouching ? 28 : 0;
        const swoopBonus = skill.passThroughBehindTiles || skill.chargeLineMaxRange ? 14 : 0;
        const specialDebuffBonus =
          (skill.appliesRotTurns && (enemy.status.rotTurns ?? 0) === 0 ? 12 : 0) +
          (skill.tempPhysicalRdDebuff && (enemy.status.corrodedRdTurns ?? 0) === 0 ? 10 : 0) +
          (skill.drainPmOnHit && enemy.pm > 0 ? 10 : 0) +
          (skill.cleaveFront3 ? 12 : 0);

        const score =
          avgDmg * hitFactor * 3.2 +
          killBonus +
          flankBonus +
          armorPierceBonus +
          cleaveExtra +
          statusBonus +
          packFreezeBonus +
          crouchDiveBonus +
          swoopBonus +
          specialDebuffBonus +
          prev.synergies.length * 7 +
          priorityTargetBonus +
          elemAdjust;

        if (score > bestScore) {
          bestScore = score;
          bestStep = {
            type: 'skill',
            skillId: skill.id,
            tx: enemy.x,
            tz: enemy.z,
            chosenElement: candElem,
          };
        }
      }
    }
  }

  // I. Offensive Dash Collision (Corrida & Salto — 0 PA collision + push)
  for (const skill of skills) {
    if (skill.targetType !== 'dash_tile' || !skill.isDashCollision) continue;
    for (const enemy of enemies) {
      const prev = getSkillPreview(state, aiUnit, skill, enemy.x, enemy.z, options);
      if (!prev.valid) continue;
      const avgDmg = prev.expectedDamageAvg ?? 12;
      const hitFactor = prev.hitChancePct / 100;
      const killBonus = enemy.hp <= avgDmg ? 44 : 0;
      const freePaBonus = skill.paCost === 0 ? 28 : 0;
      const score = avgDmg * hitFactor * 3.0 + killBonus + freePaBonus + 10;
      if (score > bestScore) {
        bestScore = score;
        bestStep = { type: 'skill', skillId: skill.id, tx: enemy.x, tz: enemy.z };
      }
    }
  }

  return bestStep ? { step: bestStep, score: bestScore } : null;
}

function findBestApproachDashTile(
  state: GameState,
  aiUnit: CombatUnit,
  skill: SkillDefinition,
  enemies: CombatUnit[],
  options?: SkillExecutionOptions,
): GridCoord | null {
  const mapW = state.mapWidth ?? state.grid[0]?.length ?? state.mapSize;
  const mapH = state.mapHeight ?? state.grid.length ?? state.mapSize;
  const maxDash = skill.dashRange ?? getEffectiveSkillRange(aiUnit, skill);
  const bfsMap = buildBfsDistanceFromEnemies(state, aiUnit, enemies);
  const curDist = bfsMap[aiUnit.z]?.[aiUnit.x] ?? enemies.reduce((m, e) => Math.min(m, gridDistance(aiUnit, e)), Infinity);
  let bestCoord: GridCoord | null = null;
  let bestDist = curDist;

  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];
  for (const [dx, dz] of dirs) {
    for (let step = 1; step <= maxDash; step++) {
      const tx = aiUnit.x + dx * step;
      const tz = aiUnit.z + dz * step;
      if (tx < 0 || tx >= mapW || tz < 0 || tz >= mapH) break;
      if ((state.grid[tz][tx].fireTurns ?? 0) > 0 && !aiUnit.canFly) continue;
      const prev = getSkillPreview(state, aiUnit, skill, tx, tz, options);
      if (!prev.valid) continue;
      const nextDist = bfsMap[tz]?.[tx] ?? enemies.reduce((m, e) => Math.min(m, gridDistance({ x: tx, z: tz }, e)), Infinity);
      if (nextDist < bestDist) {
        bestDist = nextDist;
        bestCoord = { x: tx, z: tz };
      }
    }
  }
  return bestCoord;
}

function findBestEscapeDashTile(
  state: GameState,
  aiUnit: CombatUnit,
  skill: SkillDefinition,
  enemies: CombatUnit[],
  options?: SkillExecutionOptions,
): GridCoord | null {
  const mapW = state.mapWidth ?? state.grid[0]?.length ?? state.mapSize;
  const mapH = state.mapHeight ?? state.grid.length ?? state.mapSize;
  const maxDash = skill.dashRange ?? getEffectiveSkillRange(aiUnit, skill);
  const curMinDist = enemies.reduce((m, e) => Math.min(m, gridDistance(aiUnit, e)), Infinity);
  let bestCoord: GridCoord | null = null;
  let bestScore = curMinDist * 10 + 1;

  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];
  for (const [dx, dz] of dirs) {
    for (let step = 1; step <= maxDash; step++) {
      const tx = aiUnit.x + dx * step;
      const tz = aiUnit.z + dz * step;
      if (tx < 0 || tx >= mapW || tz < 0 || tz >= mapH) break;
      if ((state.grid[tz][tx].fireTurns ?? 0) > 0 && !aiUnit.canFly) continue;
      const prev = getSkillPreview(state, aiUnit, skill, tx, tz, options);
      if (!prev.valid) continue;
      const minDist = enemies.reduce((m, e) => Math.min(m, gridDistance({ x: tx, z: tz }, e)), Infinity);
      let score = minDist * 10;
      if (isAdjacentToCover(state.grid, state.mapSize, tx, tz)) score += 6;
      if (score > bestScore) {
        bestScore = score;
        bestCoord = { x: tx, z: tz };
      }
    }
  }
  return bestCoord;
}

function findRetreatDestination(
  state: GameState,
  aiUnit: CombatUnit,
  enemies: CombatUnit[],
  availMove: number,
  urgentFlee = false,
): GridCoord | null {
  const reachable = computeReachableTiles(
    state.grid,
    state.mapSize,
    state.units,
    aiUnit,
    availMove,
    state.weather,
  );
  if (reachable.size === 0) return null;

  const currentMinDist = enemies.reduce(
    (m, e) => Math.min(m, gridDistance(aiUnit, e)),
    Infinity,
  );
  const curCoverBonus = isAdjacentToCover(state.grid, state.mapSize, aiUnit.x, aiUnit.z) ? 6 : 0;
  let bestCoord: GridCoord | null = null;
  let bestScore = currentMinDist * 10 + (urgentFlee ? curCoverBonus + 1 : 4);

  for (const [key] of reachable.entries()) {
    const [xs, zs] = key.split(',').map(Number);
    if ((state.grid[zs][xs].fireTurns ?? 0) > 0 && !aiUnit.canFly) continue;
    const minDist = enemies.reduce(
      (m, e) => Math.min(m, gridDistance({ x: xs, z: zs }, e)),
      Infinity,
    );
    let score = minDist * 10;
    if (isAdjacentToCover(state.grid, state.mapSize, xs, zs)) score += 6;
    if (state.grid[zs][xs].elevation === 1) score += 4;
    if (urgentFlee) {
      // Bonus for breaking direct Line of Sight from enemies when fleeing at <= 10% HP
      const exposedCount = enemies.filter(
        (e) =>
          evaluateLineOfSightAndCover(
            state.grid,
            state.mapSize,
            state.units,
            e.x,
            e.z,
            xs,
            zs,
          ).hasLoS,
      ).length;
      score -= exposedCount * 4;
    }
    if (score > bestScore) {
      bestScore = score;
      bestCoord = { x: xs, z: zs };
    }
  }
  return bestCoord;
}

function findBestMoveDestination(
  state: GameState,
  aiUnit: CombatUnit,
  enemies: CombatUnit[],
  allies: CombatUnit[],
  availMove: number,
  immediateAct: { step: AiStep; score: number } | null,
  options?: SkillExecutionOptions,
): GridCoord | null {
  const rawReachable = computeReachableTiles(
    state.grid,
    state.mapSize,
    state.units,
    aiUnit,
    availMove,
    state.weather,
  );
  const reachable = filterReachableTilesForTaunt(state, aiUnit, rawReachable);
  if (reachable.size === 0) return null;

  const taunter = getActiveTaunter(state, aiUnit);

  const inRunMode = Boolean(options?.inRunMode);
  const hasBossTarget = enemies.some((e) => e.isBoss);
  const bfsMap = buildBfsDistanceFromEnemies(state, aiUnit, enemies);
  const skills = getUnitSkillsForCombatUnit(aiUnit, inRunMode).filter(
    (s) =>
      !NON_OFFENSIVE_SELF_IDS.has(s.id) &&
      canAiAffordSkillGold(s, options) &&
      (s.id !== 'merchant_mammonite' || hasBossTarget),
  );
  const isRanged = isUnitPrimarilyRanged(aiUnit, inRunMode);
  const isMelee = !isRanged;
  const offensiveRangeSkills = skills.filter(
    (s) => s.targetType !== 'dash_tile' && Boolean(s.damageKind || s.healBase),
  );
  const maxSkillRange = Math.max(
    aiUnit.weaponRange,
    ...offensiveRangeSkills.map((s) => getEffectiveSkillRange(aiUnit, s)),
  );
  const idealDist = isMelee ? 1 : Math.min(5, Math.max(3, maxSkillRange - 1));

  const paAfterMove = aiUnit.pa;
  const affordableAttackRange = Math.max(
    0,
    ...offensiveRangeSkills
      .filter(
        (s) =>
          s.paCost <= paAfterMove &&
          getEffectiveSkillPmCost(aiUnit, s, inRunMode) <= aiUnit.pm &&
          canAiAffordSkillGold(s, options) &&
          (aiUnit.cooldowns[s.id] ?? 0) === 0,
      )
      .map((s) => getEffectiveSkillRange(aiUnit, s)),
  );

  const scoreTile = (tx: number, tz: number, distMoved: number): number => {
    let score = 0;

    if ((state.grid[tz][tx].fireTurns ?? 0) > 0 && !aiUnit.canFly) {
      score -= 40;
    }

    let minEnemyDist = Infinity;
    let bestTarget: CombatUnit | null = null;
    for (const e of enemies) {
      const d = gridDistance({ x: tx, z: tz }, e);
      if (d < minEnemyDist) {
        minEnemyDist = d;
        bestTarget = e;
      }
    }

    const bfsDist = bfsMap[tz]?.[tx] ?? minEnemyDist;
    const effectivePathDist = Number.isFinite(bfsDist) ? bfsDist : minEnemyDist + 4;

    if (isMelee || taunter) {
      if (isMelee) {
        score -= Math.abs(effectivePathDist - 1) * 16;
        if (minEnemyDist <= 1) score += 30;
        if (
          (aiUnit.profession === 'swordsman' || aiUnit.profession === 'taekwon') &&
          distMoved >= 3 &&
          minEnemyDist <= 1
        ) {
          score += 14;
        }
      } else {
        // Ranged while provoked: prioritize getting into attack range & LoS of taunter
        score -= Math.max(0, effectivePathDist - maxSkillRange) * 18;
        if (minEnemyDist <= maxSkillRange) score += 24;
      }
    } else {
      // Cautious Ranged spatial scoring: strongly refuse face-to-face melee exposure and favor safe firing/overwatch lanes
      const minMeleeDist = enemies
        .filter((e) => !e.isRangedWeapon && e.weaponRange <= 2)
        .reduce((m, e) => Math.min(m, gridDistance({ x: tx, z: tz }, e)), Infinity);
      const inMeleeChargeZone = enemies.some(
        (e) =>
          !e.isRangedWeapon &&
          e.weaponRange <= 2 &&
          gridDistance({ x: tx, z: tz }, e) <= Math.max(2, getEffectiveSpeed(e) + 1),
      );
      score -= Math.abs(minEnemyDist - idealDist) * 8;
      if (minEnemyDist <= 1) score -= 64;
      else if (minMeleeDist === 2) score -= 28;
      else if (inMeleeChargeZone) score -= 12;
      else if (minEnemyDist >= 3 && minEnemyDist <= Math.max(4, maxSkillRange) + 2) {
        // Safe overwatch/reposition pocket: ideal for firing or holding Preparar
        score += 18;
      }
      score -= Math.max(0, effectivePathDist - minEnemyDist) * 2;
    }

    const tileHere = state.grid[tz][tx];
    if (tileHere.elevation > 0) {
      score += tileHere.elevation * (isRanged ? 14 : 10);
    }
    if (tileHere.terrainEffect === 'profane_throne' && aiUnit.element === 'Sombrio') {
      score += aiUnit.isBoss ? 22 : 10;
    }

    if (tileHere.terrainEffect === 'ice' && !aiUnit.canFly && !aiUnit.canWalkOnWater) {
      score -= 8;
    }

    let canHitSomeone = false;
    let bestPositionalCombatBonus = 0;
    const checkRange = affordableAttackRange > 0 ? affordableAttackRange : maxSkillRange;

    for (const e of enemies) {
      const d = gridDistance({ x: tx, z: tz }, e);
      if (d <= checkRange) {
        const los = evaluateLineOfSightAndCover(
          state.grid,
          state.mapSize,
          state.units,
          tx,
          tz,
          e.x,
          e.z,
        );
        if (los.hasLoS) {
          canHitSomeone = true;
          let bonus = affordableAttackRange > 0 ? 28 : 14;
          if (los.cover === 'none') bonus += 6;
          // Ranged units discount point-blank shots so they never walk face-to-face just to shoot
          if (isRanged && !taunter && d <= 1) {
            bonus = Math.max(0, bonus - 24);
          } else if (isRanged && !taunter && d === 2 && !e.isRangedWeapon) {
            bonus = Math.max(4, bonus - 12);
          }
          if (d <= 1 && isMelee) {
            const simUnit = { ...aiUnit, x: tx, z: tz };
            if (isFlankingTarget(simUnit, e, state.units)) {
              bonus += aiUnit.aiProfile === 'flanker' ? 18 : 10;
            }
          }
          if (
            aiUnit.aiProfile === 'flanker' &&
            (e.profession === 'mage' || e.profession === 'acolyte' || e.profession === 'archer' || e.profession === 'gunslinger')
          ) {
            bonus += 10;
          }
          if (bonus > bestPositionalCombatBonus) bestPositionalCombatBonus = bonus;
        }
      }
    }
    score += bestPositionalCombatBonus;

    // Bestiary AI profile spatial preferences
    if (aiUnit.aiProfile === 'pack_cautious' && allies.length > 1) {
      const nearestAllyDist = allies
        .filter((a) => a.id !== aiUnit.id)
        .reduce((m, a) => Math.min(m, gridDistance({ x: tx, z: tz }, a)), Infinity);
      if (nearestAllyDist <= 2) {
        score += 14;
      } else if (nearestAllyDist > 3 && !canHitSomeone) {
        score -= 14;
      }
    }
    if (aiUnit.aiProfile === 'shock_provoker') {
      const adjEnemyCount = enemies.filter((e) => gridDistance({ x: tx, z: tz }, e) <= 1).length;
      if (adjEnemyCount >= 2) {
        score += adjEnemyCount * 16;
      }
    }

    if (!canHitSomeone && bestTarget) {
      // Ranged units prefer holding a safe Overwatch/Preparar line rather than blindly rushing forward
      if (isRanged && !taunter && minEnemyDist <= Math.max(4, maxSkillRange) + 4) {
        score += 10;
      } else {
        score -= effectivePathDist * (isRanged ? 2 : 4);
      }
    }

    if (isAdjacentToCover(state.grid, state.mapSize, tx, tz)) {
      score += isMelee ? 4 : 18;
    }

    const nearTank = allies.find(
      (a) =>
        a.id !== aiUnit.id &&
        (a.hasShield ||
          a.profession === 'swordsman' ||
          a.monsterSubclass === 'orc_guardiao') &&
        gridDistance({ x: tx, z: tz }, a) <= (isRanged ? 3 : 2),
    );
    if (nearTank) {
      score += isRanged ? 10 : 5;
    }

    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        const bt = state.grid[tz + dz]?.[tx + dx];
        if (!bt) continue;
        if (bt.obstacle === 'explosive_barrel' && !bt.destroyed) {
          score -= 14;
        } else if (bt.obstacle === 'pit' && !aiUnit.knockbackImmune) {
          score -= 5;
        }
      }
    }

    return score;
  };

  const currentTileScore = scoreTile(aiUnit.x, aiUnit.z, 0);
  const inertiaThreshold = currentTileScore + (immediateAct ? 2.5 : 1.2);

  let bestCoord: GridCoord | null = null;
  let bestScore = inertiaThreshold;

  for (const [key, info] of reachable.entries()) {
    const [xs, zs] = key.split(',').map(Number);
    const s = scoreTile(xs, zs, info.cost);
    if (s > bestScore) {
      bestScore = s;
      bestCoord = { x: xs, z: zs };
    }
  }

  return bestCoord;
}
