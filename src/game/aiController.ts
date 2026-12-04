import {
  getAvailableMoveTiles,
  getEffectiveSkillRange,
  getEffectiveSpeed,
  getSkillPreview,
} from './combatEngine';
import { getUnitSkillById, getUnitSkillsForCombatUnit } from './monsters';
import {
  computeReachableTiles,
  evaluateLineOfSightAndCover,
  gridDistance,
  isAdjacentToCover,
  isFlankingTarget,
  isTileFlyableOver,
  isTilePassable,
} from './pathfinding';
import { CombatUnit, GameState, GridCoord, SkillDefinition } from './types';

export type AiStep =
  | { type: 'skill'; skillId: string; tx: number; tz: number }
  | { type: 'move'; x: number; z: number }
  | { type: 'end_turn' };

function buildBfsDistanceFromEnemies(
  state: GameState,
  aiUnit: CombatUnit,
  enemies: CombatUnit[],
): number[][] {
  const size = state.mapSize;
  const distGrid: number[][] = Array.from({ length: size }, () =>
    Array(size).fill(Infinity),
  );
  const queue: GridCoord[] = [];

  for (const e of enemies) {
    distGrid[e.z][e.x] = 0;
    queue.push({ x: e.x, z: e.z });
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
      if (nx < 0 || nx >= size || nz < 0 || nz >= size) continue;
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

function isUnitPrimarilyRanged(unit: CombatUnit): boolean {
  if (
    unit.isRangedWeapon ||
    unit.aptitude === 'sorcerer' ||
    unit.aptitude === 'priest'
  ) {
    return true;
  }
  const skills = getUnitSkillsForCombatUnit(unit).filter(
    (s) => s.id !== 'dodge' && s.id !== 'sprint',
  );
  return skills.some((s) => s.cooldown === 0 && getEffectiveSkillRange(unit, s) >= 3);
}

const SETUP_SELF_IDS = new Set([
  'dodge',
  'sprint',
  'orc_unyielding_stance',
  'goblin_evasive_retreat',
  'goblin_shadow_hide',
  'sp_shield_block',
  'sp_taunt_cry',
  'sp_impregnable_fortress',
  'mb_guardian_stance',
  'lb_parry_riposte',
  'hb_uncontrolled_fury',
]);

export function decideNextAiStep(state: GameState, aiUnit: CombatUnit): AiStep {
  if (aiUnit.pa <= 0 && getAvailableMoveTiles(aiUnit) <= 0) {
    return { type: 'end_turn' };
  }

  const allEnemies = state.units.filter((u) => u.alive && u.team !== aiUnit.team);
  const allies = state.units.filter((u) => u.alive && u.team === aiUnit.team);
  if (allEnemies.length === 0) return { type: 'end_turn' };

  // Respect Provocação (Taunt) if the taunter is alive
  const taunter = aiUnit.status.tauntedByUnitId
    ? allEnemies.find((e) => e.id === aiUnit.status.tauntedByUnitId)
    : undefined;
  const focusEnemies = taunter ? [taunter] : allEnemies;

  const skills = getUnitSkillsForCombatUnit(aiUnit);
  const isRanged = isUnitPrimarilyRanged(aiUnit);
  const minEnemyDist = allEnemies.reduce(
    (m, e) => Math.min(m, gridDistance(aiUnit, e)),
    Infinity,
  );
  const availMove = getAvailableMoveTiles(aiUnit);
  const immediateAct = findBestAction(state, aiUnit, focusEnemies, allies, skills);

  // 0. Goblin Salteador kite away with leftover move
  if (
    aiUnit.monsterSubclass === 'goblin_salteador' &&
    aiUnit.moveTilesLeft > 0 &&
    aiUnit.pa === 0
  ) {
    const kiteDest = findRetreatDestination(state, aiUnit, allEnemies, availMove);
    if (kiteDest) {
      return { type: 'move', x: kiteDest.x, z: kiteDest.z };
    }
  }

  // 1. Tactical 1-PA Setup skills when 2+ PA remain
  if (aiUnit.pa >= 2) {
    // Shield Taunt / Fortress when enemies nearby
    const taunt = getUnitSkillById(aiUnit, 'sp_taunt_cry');
    if (
      taunt &&
      minEnemyDist <= 3 &&
      getSkillPreview(state, aiUnit, taunt, aiUnit.x, aiUnit.z).valid &&
      (!immediateAct || immediateAct.score < 64)
    ) {
      return { type: 'skill', skillId: taunt.id, tx: aiUnit.x, tz: aiUnit.z };
    }

    // Fúria Descontrolada before melee hit
    const fury = getUnitSkillById(aiUnit, 'hb_uncontrolled_fury');
    if (
      fury &&
      minEnemyDist <= 1 &&
      aiUnit.hp > 20 &&
      getSkillPreview(state, aiUnit, fury, aiUnit.x, aiUnit.z).valid
    ) {
      return { type: 'skill', skillId: fury.id, tx: aiUnit.x, tz: aiUnit.z };
    }

    // Orc Guardião Postura Inabalável
    if (aiUnit.monsterSubclass === 'orc_guardiao' && aiUnit.status.unyieldingTurns === 0) {
      const stance = getUnitSkillById(aiUnit, 'orc_unyielding_stance');
      if (stance && getSkillPreview(state, aiUnit, stance, aiUnit.x, aiUnit.z).valid) {
        const nearAction =
          minEnemyDist <= 2 ||
          allies.some((a) => a.id !== aiUnit.id && gridDistance(aiUnit, a) <= 1);
        if (nearAction && (!immediateAct || immediateAct.score < 55)) {
          return { type: 'skill', skillId: stance.id, tx: aiUnit.x, tz: aiUnit.z };
        }
      }
    }
  }

  // 2. Ranged unit threatened in melee (dist <= 1) and can kite away (0 PA move)
  const hasPointBlank = Boolean(getUnitSkillById(aiUnit, 'rw_point_blank'));
  if (
    isRanged &&
    !hasPointBlank &&
    minEnemyDist <= 1 &&
    availMove > 0 &&
    aiUnit.pa >= 1 &&
    (!immediateAct || immediateAct.score < 72)
  ) {
    const bestKite = findBestMoveDestination(
      state,
      aiUnit,
      focusEnemies,
      allies,
      availMove,
      immediateAct,
    );
    if (bestKite) {
      return { type: 'move', x: bestKite.x, z: bestKite.z };
    }
  }

  // 3. Fire immediate high-value action
  const inCover = isAdjacentToCover(state.grid, state.mapSize, aiUnit.x, aiUnit.z);
  if (
    immediateAct &&
    (availMove === 0 ||
      immediateAct.score >= 46 ||
      (isRanged &&
        (minEnemyDist > 1 || hasPointBlank) &&
        (!aiUnit.hasMovedThisTurn || inCover) &&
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
    );
    if (bestMove) {
      return { type: 'move', x: bestMove.x, z: bestMove.z };
    }
  }

  // 4b. Activate Correr (1 PA) if free walk was spent and unit needs to close distance / gain LoS
  if (availMove <= 0 && !immediateAct && aiUnit.pa >= 1) {
    const sprintSkill = getUnitSkillById(aiUnit, 'sprint');
    if (
      sprintSkill &&
      getSkillPreview(state, aiUnit, sprintSkill, aiUnit.x, aiUnit.z).valid
    ) {
      const canFollowWithAttack = aiUnit.pa >= 2;
      const meleeClosingGap = !isRanged && minEnemyDist > 1;
      if (canFollowWithAttack || meleeClosingGap) {
        const postSprintMove = findBestMoveDestination(
          state,
          aiUnit,
          focusEnemies,
          allies,
          getEffectiveSpeed(aiUnit),
          null,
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

  // 6. 1-PA Defensive / Stance / Retreat skills
  if (aiUnit.pa >= 1) {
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

    const riposte = getUnitSkillById(aiUnit, 'lb_parry_riposte');
    if (
      riposte &&
      minEnemyDist <= 2 &&
      aiUnit.status.riposteTurns === 0 &&
      aiUnit.status.dodgingTurns === 0 &&
      getSkillPreview(state, aiUnit, riposte, aiUnit.x, aiUnit.z).valid
    ) {
      return { type: 'skill', skillId: riposte.id, tx: aiUnit.x, tz: aiUnit.z };
    }

    const guard = getUnitSkillById(aiUnit, 'mb_guardian_stance');
    if (
      guard &&
      minEnemyDist <= 3 &&
      aiUnit.status.guardStanceTurns === 0 &&
      getSkillPreview(state, aiUnit, guard, aiUnit.x, aiUnit.z).valid
    ) {
      return { type: 'skill', skillId: guard.id, tx: aiUnit.x, tz: aiUnit.z };
    }

    const shieldBlock = getUnitSkillById(aiUnit, 'sp_shield_block');
    if (
      shieldBlock &&
      minEnemyDist <= 3 &&
      !aiUnit.status.shieldBlockActive &&
      getSkillPreview(state, aiUnit, shieldBlock, aiUnit.x, aiUnit.z).valid
    ) {
      return { type: 'skill', skillId: shieldBlock.id, tx: aiUnit.x, tz: aiUnit.z };
    }

    if (minEnemyDist <= 7 && aiUnit.status.dodgingTurns === 0) {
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
): { step: AiStep; score: number } | null {
  const skills = allSkills.filter((s) => !SETUP_SELF_IDS.has(s.id));

  let bestStep: AiStep | null = null;
  let bestScore = -Infinity;

  // A. Ally Sanctuary 3x3 Heal (Santuário Divino)
  for (const skill of skills) {
    if (skill.targetType !== 'area_3x3_ally') continue;
    for (const anchor of allies) {
      const prev = getSkillPreview(state, aiUnit, skill, anchor.x, anchor.z);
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

  // B. Single Ally Heal / Blessing (Luz Curativa / Bênção de Proteção / Reconstrução Profana)
  for (const skill of skills) {
    if (skill.targetType !== 'ally') continue;
    for (const ally of allies) {
      const hpRatio = ally.hp / ally.maxHp;
      const hasDebuff =
        ally.status.bleedTurns > 0 ||
        ally.status.poisonTurns > 0 ||
        ally.status.slowedTurns > 0;
      const healThreshold = ally.isBoss ? 0.9 : 0.7;
      if (skill.healBase) {
        if (hpRatio > healThreshold && !hasDebuff) continue;
      } else {
        if (ally.status.blessedTurns > 0 || ally.hp === ally.maxHp) continue;
      }
      const prev = getSkillPreview(state, aiUnit, skill, ally.x, ally.z);
      if (!prev.valid) continue;
      const missing = ally.maxHp - ally.hp;
      const bossPriority = ally.isBoss ? 48 : 0;
      const score = skill.healBase
        ? missing * 3.1 + (hpRatio < 0.45 ? 42 : 16) + (hasDebuff ? 12 : 0) + bossPriority
        : 28 + (ally.hasShield ? 10 : 4);
      if (score > bestScore) {
        bestScore = score;
        bestStep = { type: 'skill', skillId: skill.id, tx: ally.x, tz: ally.z };
      }
    }
  }

  // C. AoE 3x3 Self (Golems)
  for (const skill of skills) {
    if (skill.targetType !== 'area_3x3_self') continue;
    const prev = getSkillPreview(state, aiUnit, skill, aiUnit.x, aiUnit.z);
    if (!prev.valid || !prev.aoeTiles) continue;
    const hitEnemies = enemies.filter((e) =>
      prev.aoeTiles!.some((c) => c.x === e.x && c.z === e.z),
    );
    if (hitEnemies.length === 0) continue;
    const estDmg = prev.expectedDamageAvg ?? 24;
    const ccBonus = skill.appliesStatus === 'stunned' || skill.appliesStatus === 'paralyzed' ? 16 : 6;
    const score = hitEnemies.length * (estDmg * 2.5 + ccBonus);
    if (score > bestScore) {
      bestScore = score;
      bestStep = { type: 'skill', skillId: skill.id, tx: aiUnit.x, tz: aiUnit.z };
    }
  }

  // D. AoE 2x2 / 3x3 Offensive
  for (const skill of skills) {
    if (skill.targetType !== 'area_2x2' && skill.targetType !== 'area_3x3') continue;
    for (let z = 0; z < state.mapSize; z++) {
      for (let x = 0; x < state.mapSize; x++) {
        const prev = getSkillPreview(state, aiUnit, skill, x, z);
        if (!prev.valid || !prev.aoeTiles) continue;
        const hitEnemies = enemies.filter((e) =>
          prev.aoeTiles!.some((c) => c.x === e.x && c.z === e.z),
        );
        const hitAllies = allies.filter((a) =>
          prev.aoeTiles!.some((c) => c.x === a.x && c.z === a.z),
        );
        if (hitEnemies.length === 0 || hitAllies.length > 0) continue;

        const estDmg = prev.expectedDamageAvg ?? 24;
        const score = hitEnemies.length * (estDmg * 2.6 + 18);
        if (score > bestScore) {
          bestScore = score;
          bestStep = { type: 'skill', skillId: skill.id, tx: x, tz: z };
        }
      }
    }
  }

  // E. Line Skills (Onda de Choque / Tiro Perfurante)
  for (const skill of skills) {
    if (skill.targetType !== 'line') continue;
    for (const enemy of enemies) {
      const prev = getSkillPreview(state, aiUnit, skill, enemy.x, enemy.z);
      if (!prev.valid || !prev.aoeTiles) continue;
      const hitCount = enemies.filter((e) =>
        prev.aoeTiles!.some((c) => c.x === e.x && c.z === e.z),
      ).length;
      const score = hitCount * 38;
      if (score > bestScore) {
        bestScore = score;
        bestStep = { type: 'skill', skillId: skill.id, tx: enemy.x, tz: enemy.z };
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
      const prev = getSkillPreview(state, aiUnit, skill, midX, midZ);
      if (!prev.valid) continue;
      const score = 40;
      if (score > bestScore) {
        bestScore = score;
        bestStep = { type: 'skill', skillId: skill.id, tx: midX, tz: midZ };
      }
    }
  }

  // G. Explosive Barrels
  for (let z = 0; z < state.mapSize; z++) {
    for (let x = 0; x < state.mapSize; x++) {
      const tile = state.grid[z][x];
      if (tile.obstacle !== 'explosive_barrel' || tile.destroyed) continue;
      const enemyVictims = enemies.filter((e) => gridDistance(e, { x, z }) <= 1).length;
      const allyRisk = allies.filter((u) => gridDistance(u, { x, z }) <= 1).length;
      if (enemyVictims === 0 || allyRisk > 0) continue;

      for (const skill of skills) {
        if (skill.targetType !== 'enemy_or_barrel') continue;
        const prev = getSkillPreview(state, aiUnit, skill, x, z);
        if (!prev.valid) continue;
        const score = enemyVictims * 48;
        if (score > bestScore) {
          bestScore = score;
          bestStep = { type: 'skill', skillId: skill.id, tx: x, tz: z };
        }
      }
    }
  }

  // H. Single Enemy Targets (includes cleave_2 & Luz Curativa vs Sombrio!)
  for (const skill of skills) {
    if (
      skill.targetType !== 'enemy' &&
      skill.targetType !== 'enemy_or_barrel' &&
      skill.targetType !== 'cleave_2' &&
      !(skill.targetType === 'ally' && skill.healCanDamageUndeadOrShadow)
    ) {
      continue;
    }
    for (const enemy of enemies) {
      const prev = getSkillPreview(state, aiUnit, skill, enemy.x, enemy.z);
      if (!prev.valid) continue;

      const avgDmg = prev.expectedDamageAvg ?? 12;
      const hitFactor = prev.hitChancePct / 100;
      const killBonus = enemy.hp <= avgDmg ? 44 : 0;
      const flankBonus = prev.isFlanking ? 9 : 0;
      const armorPierceBonus =
        (skill.ignoresPhysicalRd || skill.rdSubtraction) && enemy.physicalRd >= 6 ? 14 : 0;
      const cleaveExtra = prev.aoeTiles && prev.aoeTiles.length > 1 ? 22 : 0;
      const statusBonus = skill.appliesStatus || skill.vigSaveOrStun || skill.stripShieldsAndStances ? 8 : 0;
      const packFreezeBonus = skill.freezeIfTargetSlowed
        ? enemy.status.slowedTurns > 0
          ? 34
          : -16
        : 0;
      const priorityTargetBonus =
        enemy.aptitude === 'sorcerer' ||
        enemy.aptitude === 'priest' ||
        enemy.monsterSubclass === 'skeleton_necromante'
          ? 8
          : 0;

      const score =
        avgDmg * hitFactor * 3.2 +
        killBonus +
        flankBonus +
        armorPierceBonus +
        cleaveExtra +
        statusBonus +
        packFreezeBonus +
        prev.synergies.length * 7 +
        priorityTargetBonus;

      if (score > bestScore) {
        bestScore = score;
        bestStep = { type: 'skill', skillId: skill.id, tx: enemy.x, tz: enemy.z };
      }
    }
  }

  return bestStep ? { step: bestStep, score: bestScore } : null;
}

function findRetreatDestination(
  state: GameState,
  aiUnit: CombatUnit,
  enemies: CombatUnit[],
  availMove: number,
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
  let bestCoord: GridCoord | null = null;
  let bestScore = currentMinDist * 10 + 4;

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

  const bfsMap = buildBfsDistanceFromEnemies(state, aiUnit, enemies);
  const skills = getUnitSkillsForCombatUnit(aiUnit).filter(
    (s) => s.id !== 'dodge' && s.id !== 'sprint',
  );
  const isRanged = isUnitPrimarilyRanged(aiUnit);
  const isMelee = !isRanged;
  const maxSkillRange = Math.max(
    aiUnit.weaponRange,
    ...skills.map((s) => getEffectiveSkillRange(aiUnit, s)),
  );
  const idealDist = isMelee ? 1 : Math.min(5, Math.max(3, maxSkillRange - 1));

  const paAfterMove = aiUnit.pa;
  const affordableAttackRange = Math.max(
    0,
    ...skills
      .filter(
        (s) =>
          !SETUP_SELF_IDS.has(s.id) &&
          s.paCost <= paAfterMove &&
          s.pmCost <= aiUnit.pm &&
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

    if (isMelee) {
      score -= Math.abs(effectivePathDist - 1) * 16;
      if (minEnemyDist <= 1) score += 30;
      if (aiUnit.aptitude === 'vanguard' && distMoved >= 3 && minEnemyDist <= 1) score += 14;
    } else {
      score -= Math.abs(minEnemyDist - idealDist) * 7;
      if (minEnemyDist <= 1) score -= 28;
      score -= Math.max(0, effectivePathDist - minEnemyDist) * 3;
    }

    const tileHere = state.grid[tz][tx];
    if (tileHere.elevation > 0) {
      score += tileHere.elevation * 10;
    }
    if (tileHere.terrainEffect === 'profane_throne' && aiUnit.element === 'Sombrio') {
      score += aiUnit.isBoss ? 22 : 10;
    }

    if (tileHere.terrainEffect === 'ice' && !aiUnit.canFly) {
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
          if (d <= 1) {
            const simUnit = { ...aiUnit, x: tx, z: tz };
            if (isFlankingTarget(simUnit, e, state.units)) bonus += 10;
          }
          if (bonus > bestPositionalCombatBonus) bestPositionalCombatBonus = bonus;
        }
      }
    }
    score += bestPositionalCombatBonus;

    if (!canHitSomeone && bestTarget) {
      score -= effectivePathDist * 4;
    }

    if (isAdjacentToCover(state.grid, state.mapSize, tx, tz)) {
      score += isMelee ? 4 : 13;
    }

    const nearTank = allies.find(
      (a) =>
        a.id !== aiUnit.id &&
        (a.hasShield || a.aptitude === 'vanguard' || a.monsterSubclass === 'orc_guardiao') &&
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
  const inertiaThreshold = currentTileScore + 1.2;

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
