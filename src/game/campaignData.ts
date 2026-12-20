import {
  GeneratedBudgetRoomResult,
  generateBudgetRoomEnemies,
} from './budgetRoomGenerator';
import {
  Act1RouteBranch,
  ArenaEnemySpec,
  ArenaMissionCard,
  BudgetRoomConfig,
  CampaignActId,
  CampaignNodeState,
  RoadEventDefinition,
  SideContractState,
} from './types';

export interface CampaignActOverview {
  id: CampaignActId;
  title: string;
  levelRange: string;
  biomeSummary: string;
  blacksmithCap: number;
  loreHook: string;
  threatsAndBoss: string;
  playableNow: boolean;
}

export const CAMPAIGN_ACTS: CampaignActOverview[] = [
  {
    id: 0,
    title: 'Ato 0: Prontera — Campos & Esgotos',
    levelRange: 'Níveis 1 → 6',
    biomeSummary: 'Portões de Prontera, Bosque & Campos Extras ou Esgotos de Prontera',
    blacksmithCap: 2,
    loreHook:
      '100 anos após Thanatos selar Morroc, Prontera expande suas fronteiras. Seu esquadrão desbrava os campos iniciais e escolhe (por sorteio de rota) os bosques extras ou os esgotos sob a capital.',
    threatsAndBoss:
      '23 criaturas de Prontera (Budget 1–6) culminando na Arena do MVP contra Angeling (Sagrado) ou Deviling (Sombrio).',
    playableNow: true,
  },
  {
    id: 1,
    title: 'Ato 1: Payon — Caverna & Campos',
    levelRange: 'Níveis 6 → 12',
    biomeSummary: 'Arredores de Payon, Acampamento & Caverna de Payon ou Campos de Payon',
    blacksmithCap: 2,
    loreHook:
      'Com Prontera assegurada, a expedição marcha para leste rumo a Payon. Após o Acampamento de Aventureiros, a trilha se divide entre as catacumbas amaldiçoadas e as florestas ancestrais.',
    threatsAndBoss:
      '25 criaturas de Payon (Budget 1–8), incluindo Nove Caldas e Gato de Nove Caudas, culminando em Flor do Luar (Caverna) ou Eddga (Campos).',
    playableNow: true,
  },
  {
    id: 2,
    title: 'Ato 2: A Queda de Glastheim',
    levelRange: 'Níveis 12 → 20',
    biomeSummary: 'Arredores de Geffen & Ruínas Amaldiçoadas de Glastheim',
    blacksmithCap: 4,
    loreHook:
      'A oeste de Geffen, a maldição deixada pela valquíria Himmelmez na busca pelo Coração de Ymir ecoa no presente político de Prontera.',
    threatsAndBoss:
      'Cavaleiros Abissais, Cruzados de Khalitzburg e Raydrics aprisionados — culminando no Orbe Negro e no Lorde das Trevas (Rei Schmitz).',
    playableNow: false,
  },
  {
    id: 3,
    title: 'Ato 3: A Crise das Nações & 2ª Classe',
    levelRange: 'Níveis 20 → 30',
    biomeSummary:
      'Parte A: Schwaltzwald (Lighthalzen & Biolab) → Parte B: Arunafeltz (Rachel, Caverna de Gelo & Vulcão de Thor)',
    blacksmithCap: 5,
    loreHook:
      'Após o desaparecimento do Rei Tristão III, a Corte investiga a clonagem da Corporação Rekenber no Biolab e impede uma Guerra Santa nos Terrenos Sagrados de Arunafeltz.',
    threatsAndBoss:
      'Guardiões robóticos, clones da equipe de elite de Prontera, Kulanox na Caverna de Gelo e forças do Vulcão de Thor.',
    playableNow: false,
  },
  {
    id: 4,
    title: 'Ato 4: O Dia do Ragnarok',
    levelRange: 'Endgame',
    biomeSummary: 'Deserto de Sograt, Morroc em Ruínas & Torre de Thanatos',
    blacksmithCap: 5,
    loreHook:
      'Ryan Moore engana a Guilda dos Assassinos e rompe o selo da Torre de Thanatos. Midgard, Arunafeltz e Schwaltzwald formam a Guarda Continental contra o despertar de Surt.',
    threatsAndBoss:
      'Anjos e Fragmentos de Sentimento na Torre de Thanatos (Tristeza, Ódio, Mágoa e Desespero) até o confronto final contra Satan Morroc.',
    playableNow: false,
  },
];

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

function rollStageCombatCount(seed: number, salt: number): 1 | 2 {
  const rng = mulberry32((seed ^ (salt * 2654435761)) >>> 0);
  return rng() < 0.5 ? 1 : 2;
}

export function getRouteDisplayLabel(
  actId: CampaignActId,
  route: Act1RouteBranch | null,
): string {
  if (actId === 0) {
    if (route === 'prontera_woods') return 'Rota A · Campos Extras & Bosque de Prontera';
    if (route === 'prontera_sewers') return 'Rota B · Esgotos de Prontera';
    return 'A sortear na Bifurcação do Ato 0';
  }
  if (actId === 1) {
    if (route === 'payon_cave') return 'Rota A · Caverna de Payon (MVP: Flor do Luar)';
    if (route === 'payon_fields') return 'Rota B · Campos de Payon (MVP: Eddga)';
    return 'A sortear no Acampamento de Aventureiros';
  }
  return 'Ato em Preparação';
}

/**
 * Resolve inimigos de uma carta de missão:
 * - Se a carta possuir `budgetRoom`, usa o motor procedural de Budget escalável por H (heróis escalados).
 * - Caso contrário, mantém o escalonamento legado (Mini-Ato / Distritos).
 */
export function resolveMissionCardEnemies(
  card: ArenaMissionCard,
  deployedCount: number,
  runSeed: number,
  options?: {
    bossHpPenaltyPct?: number;
    bossEscortReduction?: number;
    bossEscortBudgetScale?: number;
    isArenaContract?: boolean;
    isRescueContract?: boolean;
  },
): {
  enemies: ArenaEnemySpec[];
  budgetSummaryText?: string;
  budgetResult?: GeneratedBudgetRoomResult;
} {
  if (card.budgetRoom) {
    const generated = generateBudgetRoomEnemies(card.budgetRoom, deployedCount, runSeed, {
      bossHpPenaltyPct: options?.bossHpPenaltyPct,
      bossEscortReduction: options?.bossEscortReduction,
      bossEscortBudgetScale: options?.bossEscortBudgetScale,
    });
    return {
      enemies: generated.enemies,
      budgetSummaryText: generated.summaryText,
      budgetResult: generated,
    };
  }
  return {
    enemies: scaleEnemiesProportionally(card.enemies, deployedCount, options),
    budgetSummaryText: card.budgetSummaryText,
  };
}

/**
 * Legacy fallback scaling for non-budget arenas (Mini-Act / Legacy District cards).
 */
export function scaleEnemiesProportionally(
  baseEnemies: ArenaEnemySpec[],
  _deployedCount: number,
  options?: {
    bossHpPenaltyPct?: number;
    bossEscortReduction?: number;
    isArenaContract?: boolean;
    isRescueContract?: boolean;
  },
): ArenaEnemySpec[] {
  let enemies = baseEnemies.map((e) => ({ ...e }));

  const hasBoss = enemies.some((e) => e.isBoss);
  if (hasBoss && (options?.bossEscortReduction ?? 0) > 0) {
    let toRemove = options!.bossEscortReduction!;
    enemies = enemies.filter((e) => {
      if (!e.isBoss && toRemove > 0) {
        toRemove--;
        return false;
      }
      return true;
    });
  }
  if (hasBoss && (options?.bossHpPenaltyPct ?? 0) > 0) {
    const mult = Math.max(0.65, 1 - options!.bossHpPenaltyPct! / 100);
    enemies = enemies.map((e) =>
      e.isBoss ? { ...e, hpScale: Number(((e.hpScale ?? 1) * mult).toFixed(2)) } : e,
    );
  }

  const assignFootprint = (e: ArenaEnemySpec): ArenaEnemySpec => {
    if (e.footprintSize) return e;
    if (e.isBoss) return { ...e, footprintSize: 3 };
    if (/elite|alfa|minichefe|guardi|capit|colossal|blindado/i.test(e.label)) {
      return { ...e, footprintSize: 2 };
    }
    return e;
  };

  if (options?.isArenaContract) {
    return enemies.map((e) => ({
      ...assignFootprint(e),
      footprintSize: e.footprintSize ?? 2,
    }));
  }

  if (options?.isRescueContract) {
    return enemies.map((e) =>
      assignFootprint({
        ...e,
        footprintSize: e.footprintSize ?? (e.isBoss ? 3 : 1),
        hpScale: Number(Math.max(0.45, (e.hpScale ?? 1) * 0.82).toFixed(2)),
        damageScale: Number(Math.max(0.62, (e.damageScale ?? 1) * 0.82).toFixed(2)),
      }),
    );
  }

  const bosses = enemies.filter((e) => e.isBoss);
  const regulars = enemies.filter((e) => !e.isBoss);
  const templates = regulars.length > 0 ? regulars : enemies;

  const scaled: ArenaEnemySpec[] = [
    ...bosses.map((e) =>
      assignFootprint({
        ...e,
        footprintSize: e.footprintSize ?? 3,
      }),
    ),
    ...regulars.map((e) => {
      const assigned = assignFootprint(e);
      const isLarge = (assigned.footprintSize ?? 1) >= 2;
      return {
        ...assigned,
        hpScale: Number(
          Math.max(0.34, (assigned.hpScale ?? 1) * (isLarge ? 0.98 : 0.84)).toFixed(2),
        ),
        damageScale: Number(
          Math.max(0.66, (assigned.damageScale ?? 1) * (isLarge ? 0.96 : 0.84)).toFixed(2),
        ),
      };
    }),
  ];

  const extraSwarm = hasBoss ? 3 : 4;
  for (let i = 0; i < extraSwarm; i++) {
    const src = templates[i % Math.max(1, templates.length)];
    if (src && !src.isBoss) {
      scaled.push({
        ...src,
        forcedPos: undefined,
        footprintSize: 1,
        label: `${src.label.replace(/\s*\d+$/, '')} [Horda ${i + 1}]`,
        hpScale: Number(Math.max(0.3, (src.hpScale ?? 1) * 0.42).toFixed(2)),
        damageScale: Number(Math.max(0.62, (src.damageScale ?? 1) * 0.72).toFixed(2)),
        rdBonus: 0,
      });
    }
  }
  return scaled;
}

function buildBudgetArenaCard(
  base: Omit<ArenaMissionCard, 'enemies' | 'budgetSummaryText'> & {
    budgetRoom: BudgetRoomConfig;
  },
  seed: number,
): ArenaMissionCard {
  const preview = generateBudgetRoomEnemies(
    base.budgetRoom,
    base.budgetRoom.expectedHeroes,
    seed,
  );
  return {
    ...base,
    enemies: preview.enemies,
    budgetSummaryText: preview.summaryText,
  };
}

// ============================================================================
// ATO 0: PRONTERA — CAMPOS & ESGOTOS (23 MONSTROS + 2 MVPs)
// ============================================================================

export function buildAct0CampaignNodes(
  seed: number,
  route: Act1RouteBranch | null,
): CampaignNodeState[] {
  const isSewers = route === 'prontera_sewers';
  const isWoods = route === 'prontera_woods';
  const nodes: CampaignNodeState[] = [];
  let idx = 0;

  // Ponto 0 — Base de Prontera
  nodes.push({
    index: idx++,
    id: 'act0_node_0_base',
    stageCode: 'Ponto 0',
    title: 'Ponto 0 · Base de Prontera',
    subtitle: 'Checkpoint Inicial · Baú Espiritual & Herança',
    description:
      'Quartel-general da Guilda de Aventureiros. Organize heranças da geração anterior, ajuste mochilas e parta para os Portões de Prontera.',
    kind: 'base',
    completed: true,
  });

  // Etapa 0.1 — Combate 1 (Fixo: 2 combates na Etapa 0.1)
  const stage01Combat1Card = buildBudgetArenaCard(
    {
      id: 'act0_01_combat_1',
      districtId: 'wind_forest',
      indexInDistrict: 0,
      name: 'Etapa 0.1 · Portões e Prado Inicial (Combate 1)',
      subtitle: 'Entrada Comum · H_esp = 3 · B_base = 4 · Budget 1–2',
      description:
        'Primeiro contato fora dos portões de Prontera. Criaturas de Budget 3+ ficam bloqueadas para garantir uma largada justa.',
      mapSize: 12,
      weather: 'clear',
      layoutId: 'prontera_meadow',
      biome: 'prontera_meadow',
      primaryObjective: 'Eliminação total: derrotar todas as unidades inimigas.',
      objectiveConfig: {
        id: 'total_elimination',
        title: 'Eliminação Total',
        winConditionText: 'Todas as unidades inimigas derrotadas.',
        teachesText: 'O básico: escolher alvo e não morrer; primeiro combate sem restrição.',
        restrictions: [],
        restrictionBonusGold: 0,
      },
      secondaryChallengeId: 'no_deaths',
      secondaryChallengeLabel: 'Nenhuma restrição adicional (combate introdutório).',
      secondaryGoldBonus: 0,
      guaranteedGold: 36,
      guaranteedLootSlots: 1,
      budgetRoom: {
        stageKey: 'act0_01_combat_1',
        actId: 0,
        expectedHeroes: 3,
        baseBudget: 4,
        minPoolCost: 1,
        mustGroups: [{ pickOneOf: ['poring', 'lunatico', 'fabre'] }],
        pool: [
          { subclass: 'poring', maxCount: 3 },
          { subclass: 'lunatico', maxCount: 2 },
          { subclass: 'fabre', maxCount: 2 },
          { subclass: 'zangao', maxCount: 2 },
          { subclass: 'sapo_rodda', maxCount: 2 },
        ],
        ruleIds: ['act0_01_combat1'],
        roomSeedOffset: 11,
      },
    },
    seed,
  );

  nodes.push({
    index: idx++,
    id: 'act0_node_01_1',
    stageCode: '0.1 (1/2)',
    title: 'Etapa 0.1 · Prado Inicial (Combate 1)',
    subtitle: 'Entrada Comum · H_esp 3 · Budget Base 4',
    description:
      'Fauna inicial de Prontera (Poring, Lunático, Fabre, Zangão, Sapo de Rodda). Monstros de Budget 3+ bloqueados.',
    kind: 'combat',
    completed: false,
    arenaCard: stage01Combat1Card,
  });

  // Etapa 0.1 — Combate 2
  const stage01Combat2Card = buildBudgetArenaCard(
    {
      id: 'act0_01_combat_2',
      districtId: 'wind_forest',
      indexInDistrict: 1,
      name: 'Etapa 0.1 · Portões e Prado Inicial (Combate 2)',
      subtitle: 'Entrada Comum · H_esp = 3 · B_base = 6 · Opcional Pupa (2)',
      description:
        'Segundo encontro nos campos iniciais. Pupa (Budget 2, máx. 1) pode surgir; criaturas de Budget 3+ continuam bloqueadas.',
      mapSize: 12,
      weather: 'clear',
      layoutId: 'prontera_meadow',
      biome: 'prontera_meadow',
      primaryObjective: 'Eliminação com prazo: vencer em até 45 s.',
      objectiveConfig: {
        id: 'timed_elimination',
        title: 'Eliminação com Prazo (45 s)',
        winConditionText: 'Vencer em até 45 s.',
        teachesText: 'Que existe objetivo de tempo e que trocar dano passivamente é perda.',
        timeLimitSec: 45,
        restrictions: ['no_casualties'],
        restrictionBonusGold: 22,
      },
      secondaryChallengeId: 'no_deaths',
      secondaryChallengeLabel: 'Restrição: Sem baixas (+22 Ouro).',
      secondaryGoldBonus: 22,
      guaranteedGold: 44,
      guaranteedLootSlots: 1,
      budgetRoom: {
        stageKey: 'act0_01_combat_2',
        actId: 0,
        expectedHeroes: 3,
        baseBudget: 6,
        minPoolCost: 1,
        mustGroups: [{ pickOneOf: ['pupa'], optional: true }],
        pool: [
          { subclass: 'poring', maxCount: 3 },
          { subclass: 'lunatico', maxCount: 2 },
          { subclass: 'fabre', maxCount: 2 },
          { subclass: 'zangao', maxCount: 2 },
          { subclass: 'sapo_rodda', maxCount: 2 },
          { subclass: 'pupa', maxCount: 1 },
        ],
        ruleIds: ['act0_01_combat2'],
        roomSeedOffset: 12,
      },
    },
    seed,
  );

  nodes.push({
    index: idx++,
    id: 'act0_node_01_2',
    stageCode: '0.1 (2/2)',
    title: 'Etapa 0.1 · Prado Inicial (Combate 2)',
    subtitle: 'Entrada Comum · H_esp 3 · Budget Base 6 · Libera Contratos 1',
    description:
      'Segundo combate da entrada comum. Vença para liberar os Contratos de Extração e Sabotagem no Quadro da Guilda.',
    kind: 'combat',
    completed: false,
    arenaCard: stage01Combat2Card,
    unlockedContractId: 'contract_extraction',
  });

  // Bifurcação Aleatória do Ato 0
  nodes.push({
    index: idx++,
    id: 'act0_bifurcation',
    stageCode: 'Bifurcação',
    title:
      route === null
        ? 'Bifurcação do Ato 0 · Rota Aleatória'
        : isSewers
          ? 'Bifurcação · Rota B: Esgotos de Prontera'
          : 'Bifurcação · Rota A: Campos & Bosque',
    subtitle:
      route === null
        ? 'Sorteio 50/50: Campos Extras & Bosque vs. Esgotos de Prontera'
        : `Rota sorteada: ${getRouteDisplayLabel(0, route)}`,
    description:
      'Sorteie a rota do Ato 0 entre os Campos Extras & Bosque de Prontera (Rota A) ou os Esgotos de Prontera (Rota B).',
    kind: 'bifurcation',
    completed: Boolean(isWoods || isSewers),
  });

  // Seção 5.1 regra 2: 1 sala por etapa garante sequência sem repetição de objetivo na mesma rota
  const stage1Count = 1;
  const stage2Count = 1;

  if (route === null) {
    nodes.push(
      {
        index: idx++,
        id: 'act0_pending_stage1',
        stageCode: 'Etapa A1/B1',
        title: 'Etapa A1 / B1 · Território a Revelar',
        subtitle: '1 a 2 combates · H_esp 3 · Budget Base 8',
        description: 'Salas reveladas assim que a Bifurcação do Ato 0 for sorteada.',
        kind: 'combat',
        completed: false,
      },
      {
        index: idx++,
        id: 'act0_outpost',
        stageCode: 'Posto',
        title: 'Posto Avançado de Prontera',
        subtitle: 'Ferreiro (+2) · Mercador · 1 Recruta · Descanso',
        description:
          'Recupere forças, forje até +2, contrate até 1 recruta permanente e libere o Contrato de Resgate/Arena.',
        kind: 'outpost',
        completed: false,
        recruitmentAvailable: true,
        recruited: false,
      },
      {
        index: idx++,
        id: 'act0_pending_stage2',
        stageCode: 'Etapa A2/B2',
        title: 'Etapa A2 / B2 · Elite a Revelar',
        subtitle: '1 a 2 combates Elite · H_esp 4 · Budget Base 12',
        description: 'Confrontos de Elite revelados após a Bifurcação do Ato 0.',
        kind: 'elite',
        completed: false,
      },
    );
  } else if (isWoods) {
    // ROTA A — Campos Extras & Bosque de Prontera
    for (let c = 1; c <= stage1Count; c++) {
      const a1Card = buildBudgetArenaCard(
        {
          id: `act0_a1_combat_${c}`,
          districtId: 'wind_forest',
          indexInDistrict: 2 + c,
          name:
            stage1Count > 1
              ? `Etapa A1 · Planície e Bosque (${c}/${stage1Count})`
              : 'Etapa A1 · Planície e Bosque',
          subtitle: 'Rota A · H_esp = 3 · B_base = 8 · Máx. 2 Budget 3',
          description:
            'Planícies e bosques de Prontera liderados por Creamy (3) ou Rocker (3), com limite máximo de 2 criaturas de Budget 3 somadas.',
          mapSize: 12,
          weather: c === 2 ? 'storm' : 'clear',
          layoutId: 'prontera_meadow',
          biome: 'prontera_meadow',
          primaryObjective: 'Caçada: derrotar o alvo fugitivo antes que escape em 60 s.',
          objectiveConfig: {
            id: 'hunt',
            title: 'Caçada (60 s)',
            winConditionText: 'Alvo fugitivo derrotado antes de sair do mapa em 60 s.',
            teachesText: 'Seletor de alvo e mobilidade contra Creamy que teleporta.',
            timeLimitSec: 60,
            restrictions: ['within_time'],
            restrictionBonusGold: 26,
          },
          secondaryChallengeId: 'speed_5_rounds',
          secondaryChallengeLabel: 'Restrição: Dentro do tempo (≥10 s de folga · +26 Ouro).',
          secondaryGoldBonus: 26,
          guaranteedGold: 52,
          guaranteedLootSlots: 1,
          budgetRoom: {
            stageKey: `act0_a1_combat_${c}`,
            actId: 0,
            expectedHeroes: 3,
            baseBudget: 8,
            minPoolCost: 1,
            mustGroups: [{ pickOneOf: ['creamy', 'rocker'] }],
            pool: [
              { subclass: 'poring', maxCount: 2 },
              { subclass: 'fabre', maxCount: 2 },
              { subclass: 'zangao', maxCount: 2 },
              { subclass: 'pupa', maxCount: 2 },
              { subclass: 'sapo_rodda', maxCount: 2 },
              { subclass: 'poeira', maxCount: 2 },
              { subclass: 'caramelo', maxCount: 2 },
              { subclass: 'creamy', maxCount: 2 },
              { subclass: 'rocker', maxCount: 1 },
            ],
            ruleIds: ['act0_a1_max2_b3'],
            roomSeedOffset: 20 + c,
          },
        },
        seed,
      );

      nodes.push({
        index: idx++,
        id: `act0_node_a1_${c}`,
        stageCode: stage1Count > 1 ? `A1 (${c}/${stage1Count})` : 'Etapa A1',
        title: a1Card.name,
        subtitle: 'Rota A · H_esp 3 · Budget Base 8',
        description: a1Card.description,
        kind: 'combat',
        completed: false,
        arenaCard: a1Card,
      });
    }

    // Posto Avançado entre A1 e A2
    nodes.push({
      index: idx++,
      id: 'act0_outpost',
      stageCode: 'Posto',
      title: 'Posto Avançado do Bosque',
      subtitle: 'Ferreiro (+2) · Mercador · 1 Recruta · Contratos 2',
      description:
        'Pare no posto avançado antes da Mata Fechada para forjar até +2, descansar (+40% PV / +60% PM), recrutar 1 herói e liberar os contratos de Elite.',
      kind: 'outpost',
      completed: false,
      recruitmentAvailable: true,
      recruited: false,
      unlockedContractId: 'contract_rescue',
    });

    // Etapa A2 — Mata Fechada e Encostas (1 a 2 combates Elite)
    for (let c = 1; c <= stage2Count; c++) {
      const a2Card = buildBudgetArenaCard(
        {
          id: `act0_a2_elite_${c}`,
          districtId: 'wind_forest',
          indexInDistrict: 5 + c,
          name:
            stage2Count > 1
              ? `Etapa A2 · Mata Fechada e Encostas [Elite] (${c}/${stage2Count})`
              : 'Etapa A2 · Mata Fechada e Encostas [Elite]',
          subtitle: 'Rota A Elite · H_esp = 4 · B_base = 12 · DEVE Budget 4+',
          description:
            'Encostas fechadas guardadas por criaturas de Budget 4–5 (Mandrágora, Selvagem, Louva-a-Deus ou Besouro-Chifre). Caso Besouro-Chifre (5) entre como DEVE, o restante usa apenas Budget 2–3.',
          mapSize: 12,
          weather: 'storm',
          layoutId: 'prontera_woods',
          biome: 'prontera_woods',
          primaryObjective: 'Resistência: sobreviver 60 s a ondas contínuas.',
          objectiveConfig: {
            id: 'endurance',
            title: 'Resistência (60 s)',
            winConditionText: 'Sobreviver 60 s a ondas contínuas.',
            teachesText: 'Ancoragem atrás de cobertura total contra Mandrágora imóvel de alcance 4.',
            surviveTargetSec: 60,
            reinforcementIntervalSec: 16,
            restrictions: ['terrain_intact'],
            restrictionBonusGold: 34,
          },
          secondaryChallengeId: 'no_deaths',
          secondaryChallengeLabel: 'Restrição: Intacto no terreno (+34 Ouro).',
          secondaryGoldBonus: 34,
          guaranteedGold: 68,
          guaranteedLootSlots: 2,
          rescueHeroReward: c === stage2Count,
          budgetRoom: {
            stageKey: `act0_a2_elite_${c}`,
            actId: 0,
            expectedHeroes: 4,
            baseBudget: 12,
            minPoolCost: 2,
            mustGroups: [
              {
                pickOneOf: [
                  'mandragora',
                  'selvagem',
                  'louva_a_deus',
                  'besouro_chifre',
                ],
              },
            ],
            pool: [
              { subclass: 'poeira', maxCount: 2 },
              { subclass: 'caramelo', maxCount: 2 },
              { subclass: 'creamy', maxCount: 1 },
              { subclass: 'yoyo', maxCount: 2 },
              { subclass: 'metaling', maxCount: 2 },
              { subclass: 'mandragora', maxCount: 1 },
              { subclass: 'selvagem', maxCount: 2 },
              { subclass: 'louva_a_deus', maxCount: 2 },
              { subclass: 'stapo', maxCount: 2 },
              { subclass: 'besouro_chifre', maxCount: 1 },
            ],
            ruleIds: ['act0_a2_elite_lock_5_6'],
            roomSeedOffset: 30 + c,
          },
        },
        seed,
      );

      nodes.push({
        index: idx++,
        id: `act0_node_a2_${c}`,
        stageCode: stage2Count > 1 ? `A2 (${c}/${stage2Count})` : 'Etapa A2',
        title: a2Card.name,
        subtitle: 'Rota A Elite · H_esp 4 · Budget Base 12',
        description: a2Card.description,
        kind: 'elite',
        completed: false,
        arenaCard: a2Card,
        unlockedContractId: c === stage2Count ? 'contract_arena' : undefined,
      });
    }
  } else {
    // ROTA B — Esgotos de Prontera
    for (let c = 1; c <= stage1Count; c++) {
      const b1Card = buildBudgetArenaCard(
        {
          id: `act0_b1_combat_${c}`,
          districtId: 'cavern_depths',
          indexInDistrict: 2 + c,
          name:
            stage1Count > 1
              ? `Etapa B1 · Galerias Superiores (${c}/${stage1Count})`
              : 'Etapa B1 · Galerias Superiores',
          subtitle: 'Rota B · H_esp = 3 · B_base = 8 · Proteção de Eclosão',
          description:
            'Galerias superiores dos Esgotos de Prontera com Besouros-Ladrões e Ovos. Quando houver Ovo, pelo menos 2 criaturas móveis protegem a eclosão.',
          mapSize: 12,
          weather: 'cave',
          layoutId: 'prontera_sewers',
          biome: 'prontera_sewers',
          primaryObjective: 'Defesa de ponto: manter a zona central por 40 s.',
          objectiveConfig: {
            id: 'point_defense',
            title: 'Defesa de Ponto (40 s)',
            winConditionText: 'Manter a zona de controle por 40 s.',
            teachesText: 'Presença física em corredor contra enxame de besouros.',
            surviveTargetSec: 40,
            restrictions: ['no_consumables'],
            restrictionBonusGold: 26,
          },
          secondaryChallengeId: 'no_deaths',
          secondaryChallengeLabel: 'Restrição: Sem consumíveis (+26 Ouro).',
          secondaryGoldBonus: 26,
          guaranteedGold: 52,
          guaranteedLootSlots: 1,
          budgetRoom: {
            stageKey: `act0_b1_combat_${c}`,
            actId: 0,
            expectedHeroes: 3,
            baseBudget: 8,
            minPoolCost: 1,
            mustGroups: [{ pickOneOf: ['besouro_ladrao', 'ovo_besouro_ladrao'] }],
            pool: [
              { subclass: 'ovo_besouro_ladrao', maxCount: 2 },
              { subclass: 'zangao', maxCount: 2 },
              { subclass: 'poring', maxCount: 2 },
              { subclass: 'besouro_ladrao', maxCount: 3 },
              { subclass: 'sapo_rodda', maxCount: 2 },
              { subclass: 'poeira', maxCount: 1 },
              { subclass: 'sapo_thara', maxCount: 1 },
            ],
            ruleIds: ['act0_b1_egg_needs_2_mobile'],
            roomSeedOffset: 40 + c,
          },
        },
        seed,
      );

      nodes.push({
        index: idx++,
        id: `act0_node_b1_${c}`,
        stageCode: stage1Count > 1 ? `B1 (${c}/${stage1Count})` : 'Etapa B1',
        title: b1Card.name,
        subtitle: 'Rota B · H_esp 3 · Budget Base 8',
        description: b1Card.description,
        kind: 'combat',
        completed: false,
        arenaCard: b1Card,
      });
    }

    // Posto Avançado entre B1 e B2
    nodes.push({
      index: idx++,
      id: 'act0_outpost',
      stageCode: 'Posto',
      title: 'Posto Avançado dos Esgotos',
      subtitle: 'Ferreiro (+2) · Mercador · 1 Recruta · Contratos 2',
      description:
        'Refúgio fortificado antes do Fosso Profundo. Forje até +2, descanse (+40% PV / +60% PM), recrute 1 herói e libere os contratos de Elite.',
      kind: 'outpost',
      completed: false,
      recruitmentAvailable: true,
      recruited: false,
      unlockedContractId: 'contract_rescue',
    });

    // Etapa B2 — Fosso Profundo (1 a 2 combates Elite)
    for (let c = 1; c <= stage2Count; c++) {
      const b2Card = buildBudgetArenaCard(
        {
          id: `act0_b2_elite_${c}`,
          districtId: 'cavern_depths',
          indexInDistrict: 5 + c,
          name:
            stage2Count > 1
              ? `Etapa B2 · Fosso Profundo [Elite] (${c}/${stage2Count})`
              : 'Etapa B2 · Fosso Profundo [Elite]',
          subtitle: 'Rota B Elite · H_esp = 4 · B_base = 12 · Temática de Enxame',
          description:
            'Fosso profundo comandado por Besouro-Ladrão Fêmea (5) ou Argos (4). Se a Fêmea surgir, o preenchimento prioriza Besouros-Ladrões e Ovos.',
          mapSize: 12,
          weather: 'cave',
          layoutId: 'prontera_sewers',
          biome: 'prontera_sewers',
          primaryObjective: 'Retirada em ordem: sair com todos os heróis acima de 50% PV em 50 s.',
          objectiveConfig: {
            id: 'ordered_retreat',
            title: 'Retirada em Ordem (50 s)',
            winConditionText: 'Sair pela borda com todos os heróis acima de 50% de PV em 50 s.',
            teachesText: 'Que sobreviver vale mais que matar; a lição mais difícil do ato.',
            timeLimitSec: 50,
            minHpPctForRetreat: 50,
            restrictions: ['pm_economy'],
            restrictionBonusGold: 34,
          },
          secondaryChallengeId: 'no_deaths',
          secondaryChallengeLabel: 'Restrição: Economia de PM (+34 Ouro).',
          secondaryGoldBonus: 34,
          guaranteedGold: 68,
          guaranteedLootSlots: 2,
          rescueHeroReward: c === stage2Count,
          budgetRoom: {
            stageKey: `act0_b2_elite_${c}`,
            actId: 0,
            expectedHeroes: 4,
            baseBudget: 12,
            minPoolCost: 1,
            mustGroups: [{ pickOneOf: ['besouro_ladrao_femea', 'argos'] }],
            pool: [
              { subclass: 'ovo_besouro_ladrao', maxCount: 2 },
              { subclass: 'besouro_ladrao', maxCount: 3 },
              { subclass: 'sapo_rodda', maxCount: 2 },
              { subclass: 'sapo_thara', maxCount: 2 },
              { subclass: 'metaling', maxCount: 2 },
              { subclass: 'argos', maxCount: 2 },
              { subclass: 'stapo', maxCount: 1 },
              { subclass: 'besouro_ladrao_femea', maxCount: 1 },
            ],
            ruleIds: ['act0_b2_female_swarm_priority'],
            roomSeedOffset: 50 + c,
          },
        },
        seed,
      );

      nodes.push({
        index: idx++,
        id: `act0_node_b2_${c}`,
        stageCode: stage2Count > 1 ? `B2 (${c}/${stage2Count})` : 'Etapa B2',
        title: b2Card.name,
        subtitle: 'Rota B Elite · H_esp 4 · Budget Base 12',
        description: b2Card.description,
        kind: 'elite',
        completed: false,
        arenaCard: b2Card,
        unlockedContractId: c === stage2Count ? 'contract_arena' : undefined,
      });
    }
  }

  // Clímax do Ato 0 — Arena do MVP (Rota A Campos: Angeling ou Deviling aleatório · Rota B Esgotos: Besouro-Ladrão Dourado)
  const act0MvpCard = buildBudgetArenaCard(
    {
      id: 'act0_mvp_arena',
      districtId: isSewers ? 'cavern_depths' : 'wind_forest',
      indexInDistrict: 9,
      name: isSewers
        ? 'Clímax do Ato 0 · Covil do Besouro-Ladrão Dourado (Esgotos)'
        : isWoods
          ? 'Clímax do Ato 0 · Arena do MVP dos Campos de Prontera'
          : 'Clímax do Ato 0 · Arena do MVP de Prontera',
      subtitle: isSewers
        ? 'MVP Exclusivo dos Esgotos (Besouro-Ladrão Dourado) · H_esp = 4 · Escolta B_base = 4'
        : isWoods
          ? 'MVP Aleatório dos Campos (Angeling ou Deviling) · H_esp = 4 · Escolta B_base = 4'
          : 'MVP do Ato 0 (definido pela bifurcação) · H_esp = 4 · Escolta B_base = 4',
      description: isSewers
        ? 'Confronto decisivo nos Esgotos de Prontera contra o encouraçado Besouro-Ladrão Dourado (Fogo · 2×2) e sua escolta de enxame. Vença para abrir a passagem ao Ato 1: Payon!'
        : isWoods
          ? 'Confronto decisivo nos Campos de Prontera contra Angeling ou Deviling (sorteado aleatoriamente) e sua escolta temática. Vença para abrir a passagem ao Ato 1: Payon!'
          : 'Confronto decisivo do Ato 0 contra o MVP da rota sorteada (Angeling ou Deviling nos Campos; Besouro-Ladrão Dourado nos Esgotos) e sua escolta temática. Vença para abrir a passagem ao Ato 1: Payon!',
      mapSize: 12,
      weather: isSewers ? 'cave' : 'clear',
      layoutId: isSewers ? 'prontera_sewers' : 'climax_sanctuary',
      biome: isSewers ? 'prontera_sewers' : 'climax_sanctuary',
      primaryObjective: 'Eliminação seletiva: apenas o MVP conta; lacaios invocados não contam.',
      objectiveConfig: {
        id: 'selective_elimination',
        title: 'Eliminação Seletiva (MVP)',
        winConditionText: 'Apenas o MVP conta; lacaios invocados não contam.',
        teachesText: 'Que lacaios infinitos não são objetivo; foco no corpo do chefe.',
        restrictions: ['no_casualties'],
        restrictionBonusGold: 55,
      },
      secondaryChallengeId: 'no_deaths',
      secondaryChallengeLabel: 'Restrição: Sem baixas (+55 Ouro).',
      secondaryGoldBonus: 55,
      guaranteedGold: 105,
      guaranteedLootSlots: 3,
      isBossArena: true,
      budgetRoom: {
        stageKey: 'act0_mvp_arena',
        actId: 0,
        expectedHeroes: 4,
        baseBudget: 4,
        minPoolCost: 1,
        bossOutsideBudget: {
          pickOneOf: isSewers ? ['besouro_ladrao_dourado'] : ['angeling', 'deviling'],
          escortPoolByBoss: {
            besouro_ladrao_dourado: [
              { subclass: 'besouro_ladrao', maxCount: 2 },
              { subclass: 'ovo_besouro_ladrao', maxCount: 2 },
              { subclass: 'sapo_rodda', maxCount: 2 },
              { subclass: 'sapo_thara', maxCount: 1 },
            ],
            angeling: [
              { subclass: 'poring', maxCount: 2 },
              { subclass: 'lunatico', maxCount: 2 },
              { subclass: 'pupa', maxCount: 1 },
              { subclass: 'creamy', maxCount: 1 },
            ],
            deviling: [
              { subclass: 'zangao', maxCount: 2 },
              { subclass: 'caramelo', maxCount: 2 },
              { subclass: 'creamy', maxCount: 1 },
              { subclass: 'yoyo', maxCount: 1 },
            ],
          },
        },
        pool: isSewers
          ? [
              { subclass: 'besouro_ladrao', maxCount: 2 },
              { subclass: 'ovo_besouro_ladrao', maxCount: 2 },
            ]
          : [
              { subclass: 'poring', maxCount: 2 },
              { subclass: 'lunatico', maxCount: 2 },
            ],
        ruleIds: ['act0_mvp_angeling_or_deviling'],
        roomSeedOffset: 77,
      },
    },
    seed,
  );

  const act0IsGoldenBug = act0MvpCard.enemies.some(
    (e) => e.subclass === 'besouro_ladrao_dourado',
  );
  const act0IsDeviling = act0MvpCard.enemies.some((e) => e.subclass === 'deviling');
  if (act0IsGoldenBug) {
    act0MvpCard.biome = 'prontera_sewers';
    act0MvpCard.layoutId = 'prontera_sewers';
    act0MvpCard.weather = 'cave';
  } else {
    act0MvpCard.biome = act0IsDeviling ? 'climax_profane' : 'climax_sanctuary';
    act0MvpCard.layoutId = act0IsDeviling ? 'climax_profane' : 'climax_sanctuary';
    act0MvpCard.weather = act0IsDeviling ? 'darkness' : 'clear';
  }

  const act0BossName =
    route === null
      ? 'A Revelar na Bifurcação'
      : act0MvpCard.enemies.find((e) => e.isBoss)?.label.replace(/\s*\[MVP\]$/, '') ??
        (isSewers ? 'Besouro-Ladrão Dourado' : 'Angeling / Deviling');

  nodes.push({
    index: idx++,
    id: 'act0_node_mvp',
    stageCode: 'MVP Ato 0',
    title: `Clímax · Arena do MVP (${act0BossName})`,
    subtitle: 'Chefe do Ato 0 · Libera Checkpoint do Ato 1 (Payon)',
    description: isSewers
      ? 'Derrote o MVP exclusivo dos Esgotos de Prontera (Besouro-Ladrão Dourado) e sua escolta para concluir o Ato 0, reabrir o Baú Espiritual e desbloquear o Ato 1: Payon!'
      : route === null
        ? 'O MVP final será revelado pela bifurcação do Ato 0 (Angeling ou Deviling nos Campos de Prontera; Besouro-Ladrão Dourado nos Esgotos). Vença para desbloquear o Ato 1: Payon!'
        : 'Derrote o MVP dos Campos de Prontera (Angeling ou Deviling) e sua escolta para concluir o Ato 0, reabrir o Baú Espiritual e desbloquear o Ato 1: Payon!',
    kind: 'boss',
    completed: false,
    arenaCard: act0MvpCard,
  });

  return nodes;
}

/**
 * Contratos Secundários do Ato 0 — Prontera (2 Contratos):
 * - Contrato 0.1 — Extração (libera na Bifurcação do Ato 0)
 * - Contrato 0.2 — Sabotagem (libera ao entrar na Etapa 2 da rota escolhida)
 */
export function buildAct0SideContracts(
  seed: number,
  route: Act1RouteBranch | null,
): SideContractState[] {
  const act0Nodes = buildAct0CampaignNodes(seed, route);
  const bifurcationNodeIdx =
    act0Nodes.find((n) => n.id === 'act0_bifurcation')?.index ?? 3;
  const stage2NodeIdx =
    act0Nodes.find(
      (n) =>
        n.id === 'act0_pending_stage2' ||
        n.stageCode === 'Etapa A2' ||
        n.stageCode === 'Etapa B2' ||
        n.stageCode?.startsWith('A2 ') ||
        n.stageCode?.startsWith('B2 '),
    )?.index ?? 6;

  const isSewers = route === 'prontera_sewers';

  // Contrato 0.1 — Extração
  const extractionCard = buildBudgetArenaCard(
    {
      id: 'act0_contract_01_extraction',
      districtId: isSewers ? 'wind_forest' : 'cavern_depths',
      indexInDistrict: 10,
      name: 'Contrato 0.1 — Extração de Minério Bruto',
      subtitle: 'H_esp 3 · B_base 5 + 1 Reforço leve (Budget 1–2) a cada 8 s após o 1º pacote',
      description:
        'Colete até 4 pacotes de minério bruto (2 espaços na mochila cada; carregar aplica -1 AGI e -1 Esquiva) e acione o recuo na Zona Segura. Reforços surgem a cada 8 s.',
      mapSize: 12,
      weather: isSewers ? 'clear' : 'cave',
      layoutId: 'contract_extraction',
      biome: isSewers ? 'prontera_meadow' : 'prontera_sewers',
      contractArenaTheme: 'extraction',
      primaryObjective: 'Extração: 4 pacotes coletados e recuo pela zona de fuga (reforços a cada 8 s).',
      objectiveConfig: {
        id: 'extraction',
        title: 'Extração — Veio de Minério',
        winConditionText: '4 pacotes coletados e recuo pela zona de fuga (reforços a cada 8 s).',
        reinforcementIntervalSec: 8,
        restrictions: ['no_casualties'],
        restrictionBonusGold: 25,
      },
      secondaryChallengeId: 'no_deaths',
      secondaryChallengeLabel: 'Restrição: Sem baixas (+25 Ouro).',
      secondaryGoldBonus: 25,
      guaranteedGold: 55,
      guaranteedLootSlots: 1,
      budgetRoom: {
        stageKey: 'act0_contract_01_extraction',
        actId: 0,
        expectedHeroes: 3,
        baseBudget: 5,
        minPoolCost: 1,
        mustGroups: [{ pickOneOf: ['besouro_ladrao'] }],
        pool: [
          { subclass: 'poring', maxCount: 2 },
          { subclass: 'lunatico', maxCount: 2 },
          { subclass: 'fabre', maxCount: 2 },
          { subclass: 'zangao', maxCount: 2 },
          { subclass: 'sapo_rodda', maxCount: 1 },
          { subclass: 'poeira', maxCount: 1 },
          { subclass: 'besouro_ladrao', maxCount: 2 },
        ],
        ruleIds: ['contract_01_extraction'],
        roomSeedOffset: 101,
      },
    },
    seed,
  );

  // Contrato 0.2 — Sabotagem (Seção 5.4: 3 alvos destruídos em 20 s e recuo para borda segura)
  const sabotageTargetSubclass = isSewers ? 'ovo_besouro_ladrao' : 'pupa';
  const sabotageCard = buildBudgetArenaCard(
    {
      id: 'act0_contract_02_sabotage',
      districtId: isSewers ? 'cavern_depths' : 'wind_forest',
      indexInDistrict: 11,
      name: 'Contrato 0.2 — Sabotagem: Corte de Ninhadas',
      subtitle: 'H_esp 4 · B_base 10 · Destrua 3 alvos em 20 s + recuo para borda segura',
      description:
        'Destrua 3 alvos reais (Ovos de Besouro-Ladrão ou Pupas fortificadas) em 20 s e recue para a borda segura para enfraquecer o MVP do Ato 0 (-50% Escolta e -15% PV máx.).',
      mapSize: 12,
      weather: isSewers ? 'cave' : 'storm',
      layoutId: 'contract_sabotage',
      biome: isSewers ? 'prontera_sewers' : 'prontera_woods',
      contractArenaTheme: 'sabotage',
      primaryObjective: 'Sabotagem: 3 alvos destruídos em 20 s e recuo para a borda segura.',
      objectiveConfig: {
        id: 'sabotage',
        title: 'Sabotagem (20 s)',
        winConditionText: '3 alvos destruídos em 20 s e recuo para a borda segura.',
        timeLimitSec: 20,
        restrictions: ['no_casualties'],
        restrictionBonusGold: 30,
      },
      secondaryChallengeId: 'no_deaths',
      secondaryChallengeLabel: 'Restrição: Sem baixas (+30 Ouro).',
      secondaryGoldBonus: 30,
      guaranteedGold: 65,
      guaranteedLootSlots: 1,
      budgetRoom: {
        stageKey: 'act0_contract_02_sabotage',
        actId: 0,
        expectedHeroes: 4,
        baseBudget: 10,
        minPoolCost: 1,
        mustGroups: [
          {
            pickOneOf: [sabotageTargetSubclass],
            count: 3,
            markSabotageTarget: true,
            labelOverrideMap: {
              ovo_besouro_ladrao: 'Ovo de Besouro-Ladrão',
              pupa: 'Pupa Fortificada',
            },
          },
          {
            pickOneOf: ['argos', 'louva_a_deus', 'selvagem', 'besouro_chifre'],
          },
        ],
        pool: [
          { subclass: 'zangao', maxCount: 2 },
          { subclass: 'poeira', maxCount: 2 },
          { subclass: 'yoyo', maxCount: 2 },
          { subclass: 'rocker', maxCount: 1 },
          { subclass: 'sapo_thara', maxCount: 2 },
          { subclass: 'louva_a_deus', maxCount: 1 },
          { subclass: 'selvagem', maxCount: 1 },
          { subclass: 'argos', maxCount: 1 },
        ],
        ruleIds: ['contract_02_sabotage'],
        roomSeedOffset: 102,
      },
    },
    seed,
  );

  return [
    {
      id: 'contract_01_extraction',
      code: '0.1',
      kind: 'extraction',
      title: 'Extração: Veio de Minério',
      subtitle: '4 pacotes + recuo pela zona de fuga · reforços a cada 8 s',
      description:
        'Colete 4 pacotes de minério bruto (2 espaços na mochila cada, aplicando -1 AGI e -1 Esquiva) e acione o recuo pela Zona Segura. Reforços surgem a cada 8 s.',
      rewardSummary: 'Fragmentos de Forja (refinos +1 garantidos) + Ouro por pacote',
      unlockedAtNode: bifurcationNodeIdx,
      unlockStageLabel: 'Bifurcação do Ato 0',
      completed: false,
      arenaCard: extractionCard,
    },
    {
      id: 'contract_02_sabotage',
      code: '0.2',
      kind: 'sabotage',
      title: 'Sabotagem: Corte de Ninhadas',
      subtitle: 'Destrua 3 alvos em 20 s e recue para a borda segura',
      description:
        'Abata os 3 Ovos de Besouro-Ladrão ou Pupas fortificadas em 20 s e recue para a borda segura enfrentando guarda de Budget 4+.',
      rewardSummary: 'MVP do Ato 0: Escolta pela metade (4→2) + -15% PV máx. + Ouro',
      unlockedAtNode: stage2NodeIdx,
      unlockStageLabel: 'Etapa 2 da Rota',
      completed: false,
      sabotageBossHpPenaltyPct: 15,
      sabotageEscortBudgetHalved: true,
      arenaCard: sabotageCard,
    },
  ];
}

// ============================================================================
// ATO 1: PAYON — ARREDORES, ACAMPAMENTO, CAVERNA & CAMPOS (25 MONSTROS + 2 MVPs)
// ============================================================================

export function buildAct1PayonCampaignNodes(
  seed: number,
  route: Act1RouteBranch | null,
): CampaignNodeState[] {
  const isCave = route === 'payon_cave';
  const isFields = route === 'payon_fields';
  const nodes: CampaignNodeState[] = [];
  let idx = 0;

  // Ponto 0 — Base / Entrada de Payon
  nodes.push({
    index: idx++,
    id: 'act1_node_0_base',
    stageCode: 'Ponto 0',
    title: 'Ponto 0 · Posto de Payon',
    subtitle: 'Checkpoint do Ato 1 · Baú Espiritual & Preparação',
    description:
      'Acampamento base às portas de Payon. Ajuste equipamentos, use o Baú Espiritual e inicie a marcha pelos Arredores de Payon.',
    kind: 'base',
    completed: true,
  });

  // Etapa 1.1 — Arredores de Payon (Seção 5.3: 1 sala canônica com Eliminação com Prazo 45 s)
  const stage11Count = 1;
  for (let c = 1; c <= stage11Count; c++) {
    const isFirst = c === 1;
    const card11 = buildBudgetArenaCard(
      {
        id: `act1_11_combat_${c}`,
        districtId: 'wind_forest',
        indexInDistrict: c - 1,
        name: 'Etapa 1.1 · Arredores de Payon',
        subtitle: `Entrada Comum · H_esp = 4 · B_base = 11 · Prazo 45 s`,
        description:
          'Trilhas arborizadas nos arredores de Payon com Esporos, Salgueiros, Rabos de Verme e Jiboias. Pressa contra acúmulo de Veneno para guardar recursos ao Acampamento.',
        mapSize: 12,
        weather: 'clear',
        layoutId: 'payon_fields',
        biome: 'payon_fields',
        primaryObjective: 'Eliminação com prazo: vencer em até 45 s.',
        objectiveConfig: {
          id: 'timed_elimination',
          title: 'Eliminação com Prazo (45 s)',
          winConditionText: 'Vencer em até 45 s.',
          teachesText: 'Pressa contra acúmulo de Veneno; guardar recurso para o Acampamento.',
          timeLimitSec: 45,
          restrictions: ['no_consumables'],
          restrictionBonusGold: 28,
        },
        secondaryChallengeId: 'no_deaths',
        secondaryChallengeLabel: 'Restrição: Sem consumíveis (+28 Ouro).',
        secondaryGoldBonus: 28,
        guaranteedGold: 62,
        guaranteedLootSlots: 1,
        budgetRoom: {
          stageKey: `act1_11_combat_${c}`,
          actId: 1,
          expectedHeroes: 4,
          baseBudget: 11,
          minPoolCost: 1,
          mustGroups: [{ pickOneOf: ['salgueiro', 'jiboia'] }],
          pool: [
            { subclass: 'esporo', maxCount: 3 },
            { subclass: 'salgueiro', maxCount: 3 },
            { subclass: 'rabo_de_verme', maxCount: isFirst ? 1 : 2 },
            { subclass: 'jiboia', maxCount: 2 },
          ],
          ruleIds: isFirst ? ['act1_11_combat1_wormtail_cap'] : [],
          roomSeedOffset: 200 + c,
        },
      },
      seed,
    );

    nodes.push({
      index: idx++,
      id: `act1_node_11_${c}`,
      stageCode: stage11Count > 1 ? `1.1 (${c}/${stage11Count})` : 'Etapa 1.1',
      title: card11.name,
      subtitle: 'Entrada Comum · H_esp 4 · Budget Base 11',
      description: card11.description,
      kind: 'combat',
      completed: false,
      arenaCard: card11,
      unlockedContractId: c === stage11Count ? 'contract_extraction' : undefined,
    });
  }

  // Ponto Central — Acampamento de Aventureiros (Sem Combate + Bifurcação Aleatória ao sair!)
  nodes.push({
    index: idx++,
    id: 'act1_payon_camp',
    stageCode: 'Acampamento',
    title: 'Acampamento de Aventureiros',
    subtitle:
      route === null
        ? 'Mercador · Ferreiro (+2) · Recruta · Sorteia Rota (Caverna vs. Campos)'
        : `Mercador · Ferreiro (+2) · Rota definida: ${isCave ? 'Caverna de Payon' : 'Campos de Payon'}`,
    description:
      'Encontro único com o grupo retornando: negocie com o Mercador, refine até +2 no Ferreiro, recrute reforços e descanse. Ao partir, a Bifurcação Aleatória decide entre a Caverna de Payon (Rota A) e os Campos de Payon (Rota B).',
    kind: 'outpost',
    completed: Boolean(isCave || isFields),
    recruitmentAvailable: true,
    recruited: false,
    unlockedContractId: 'contract_rescue',
  });

  // Seção 5.1 regra 2: 1 sala por etapa no Ato 1 (sem repetição consecutiva de objetivo)
  const a1Count = 1;
  const a2Count = 1;
  const b1Count = 1;
  const b2Count = 1;

  if (route === null || (!isCave && !isFields)) {
    nodes.push(
      {
        index: idx++,
        id: 'act1_pending_stage1',
        stageCode: 'Etapa A1/B1',
        title: 'Etapa A1 / B1 · Rota Secreta de Payon',
        subtitle: '1 a 2 combates · H_esp 4 · Budget Base 13',
        description: 'Revelada ao partir do Acampamento de Aventureiros (50/50 Caverna vs. Campos).',
        kind: 'combat',
        completed: false,
      },
      {
        index: idx++,
        id: 'act1_pending_stage2',
        stageCode: 'Etapa A2/B2',
        title: 'Etapa A2 / B2 · Profundezas de Payon',
        subtitle: '1 a 2 combates · H_esp 5 · Budget Base 17',
        description: 'Confrontos intermediários da rota sorteada de Payon.',
        kind: 'combat',
        completed: false,
      },
      {
        index: idx++,
        id: 'act1_pending_stage3',
        stageCode: 'Pré-Chefe',
        title: 'Etapa A3 / B3 · Pré-Chefe / Elite',
        subtitle: 'H_esp 5 · Budget Base 19–20 · Nove Caldas / Gato de Nove Caudas',
        description: 'Guarda ancestral antes da Arena do MVP de Payon.',
        kind: 'elite',
        completed: false,
      },
      {
        index: idx++,
        id: 'act1_pending_mvp',
        stageCode: 'MVP Ato 1',
        title: 'Clímax do Ato 1 · Arena do MVP (Flor do Luar ou Eddga)',
        subtitle: 'Chefe do Ato 1 · Grava Checkpoint do Ato 2 (Glastheim)',
        description: 'O MVP correspondente à rota sorteada aguarda no final do Ato 1.',
        kind: 'boss',
        completed: false,
      },
    );
    return nodes;
  }

  if (isCave) {
    // ROTA A — CAVERNA DE PAYON (3 Etapas + MVP Flor do Luar)
    for (let c = 1; c <= a1Count; c++) {
      const cardA1 = buildBudgetArenaCard(
        {
          id: `act1_a1_cave_${c}`,
          districtId: 'cavern_depths',
          indexInDistrict: 2 + c,
          name:
            a1Count > 1
              ? `Etapa A1 · Galerias Superiores (${c}/${a1Count})`
              : 'Etapa A1 · Galerias Superiores',
          subtitle: 'Caverna de Payon · H_esp = 4 · B_base = 13 · Min_pool = 2',
          description:
            'Galerias fúnebres lideradas por Esqueletos ou Zumbis, com Familiares, Poporings, Drainliars, Eggyras e aparições raras de Esqueleto Soldado/Arqueiro.',
          mapSize: 12,
          weather: 'cave',
          layoutId: 'payon_cave',
          biome: 'payon_cave',
          primaryObjective: 'Defesa de ponto: manter a zona por 40 s.',
          objectiveConfig: {
            id: 'point_defense',
            title: 'Defesa de Ponto (40 s)',
            winConditionText: 'Manter a zona de controle por 40 s.',
            teachesText: 'Sobrepor defesa a corredor com Esqueleto Arqueiro de alcance 6.',
            surviveTargetSec: 40,
            restrictions: ['terrain_intact'],
            restrictionBonusGold: 32,
          },
          secondaryChallengeId: 'no_deaths',
          secondaryChallengeLabel: 'Restrição: Intacto no terreno (+32 Ouro).',
          secondaryGoldBonus: 32,
          guaranteedGold: 72,
          guaranteedLootSlots: 1,
          budgetRoom: {
            stageKey: `act1_a1_cave_${c}`,
            actId: 1,
            expectedHeroes: 4,
            baseBudget: 13,
            minPoolCost: 2,
            mustGroups: [{ pickOneOf: ['esqueleto_bestiario', 'zumbi'] }],
            pool: [
              { subclass: 'familiar', maxCount: 2 },
              { subclass: 'zumbi', maxCount: 3 },
              { subclass: 'esqueleto_bestiario', maxCount: 3 },
              { subclass: 'poporing', maxCount: 2 },
              { subclass: 'drainliar', maxCount: 2 },
              { subclass: 'eggyra', maxCount: 2 },
              { subclass: 'esqueleto_soldado', maxCount: 1, weight: 0.4 },
              {
                subclass: 'esqueleto_arqueiro',
                maxCount: 1,
                rareChancePct: 20,
                rareMinRemainingAfterMust: 4,
              },
            ],
            ruleIds: ['act1_a1_cave_rare_archer'],
            roomSeedOffset: 220 + c,
          },
        },
        seed,
      );

      nodes.push({
        index: idx++,
        id: `act1_node_a1_${c}`,
        stageCode: a1Count > 1 ? `A1 (${c}/${a1Count})` : 'Etapa A1',
        title: cardA1.name,
        subtitle: 'Caverna de Payon · H_esp 4 · Budget Base 13',
        description: cardA1.description,
        kind: 'combat',
        completed: false,
        arenaCard: cardA1,
      });
    }

    for (let c = 1; c <= a2Count; c++) {
      const cardA2 = buildBudgetArenaCard(
        {
          id: `act1_a2_cave_${c}`,
          districtId: 'cavern_depths',
          indexInDistrict: 4 + c,
          name:
            a2Count > 1
              ? `Etapa A2 · Salões Profundos (${c}/${a2Count})`
              : 'Etapa A2 · Salões Profundos',
          subtitle: 'Caverna de Payon · H_esp = 5 · B_base = 17 · Arqueiro+Sohee ≤ 2',
          description:
            'Salões profundos sob pressão de Munak, Bongun ou Sohee. A soma de Esqueleto Arqueiro e Sohee é limitada a 2 unidades.',
          mapSize: 12,
          weather: 'cave',
          layoutId: 'payon_temple',
          biome: 'payon_temple',
          primaryObjective: 'Resistência: sobreviver 60 s sob pressão de Munak e Sohee.',
          objectiveConfig: {
            id: 'endurance',
            title: 'Resistência (60 s)',
            winConditionText: 'Sobreviver 60 s sob pressão contínua.',
            teachesText: 'Sustentação sob pressão de Budget 17, com Sohee e Munak.',
            surviveTargetSec: 60,
            reinforcementIntervalSec: 16,
            restrictions: ['no_casualties'],
            restrictionBonusGold: 38,
          },
          secondaryChallengeId: 'no_deaths',
          secondaryChallengeLabel: 'Restrição: Sem baixas (+38 Ouro).',
          secondaryGoldBonus: 38,
          guaranteedGold: 84,
          guaranteedLootSlots: 2,
          budgetRoom: {
            stageKey: `act1_a2_cave_${c}`,
            actId: 1,
            expectedHeroes: 5,
            baseBudget: 17,
            minPoolCost: 3,
            mustGroups: [{ pickOneOf: ['munak', 'bongun', 'sohee'] }],
            pool: [
              { subclass: 'poporing', maxCount: 2 },
              { subclass: 'drainliar', maxCount: 1 },
              { subclass: 'eggyra', maxCount: 1 },
              { subclass: 'esqueleto_soldado', maxCount: 2 },
              { subclass: 'esqueleto_arqueiro', maxCount: 2 },
              { subclass: 'munak', maxCount: 2 },
              { subclass: 'bongun', maxCount: 2 },
              { subclass: 'sohee', maxCount: 1 },
            ],
            ruleIds: ['act1_a2_archer_sohee_cap2'],
            roomSeedOffset: 230 + c,
          },
        },
        seed,
      );

      nodes.push({
        index: idx++,
        id: `act1_node_a2_${c}`,
        stageCode: a2Count > 1 ? `A2 (${c}/${a2Count})` : 'Etapa A2',
        title: cardA2.name,
        subtitle: 'Caverna de Payon · H_esp 5 · Budget Base 17',
        description: cardA2.description,
        kind: 'combat',
        completed: false,
        arenaCard: cardA2,
      });
    }

    // Etapa A3 — Pré-Chefe / Elite
    const cardA3Elite = buildBudgetArenaCard(
      {
        id: 'act1_a3_cave_elite',
        districtId: 'cavern_depths',
        indexInDistrict: 8,
        name: 'Etapa A3 · Câmara do Altar [Pré-Chefe / Elite]',
        subtitle: 'Caverna de Payon · H_esp = 5 · B_base = 20 · Nove Caldas / Gato de Nove Caudas',
        description:
          'Guarda espiritual da Câmara do Altar comandada por Nove Caldas (7) ou Gato de Nove Caudas (8). Quando o Gato de Nove Caudas lidera, Horong limita-se a no máximo 1.',
        mapSize: 12,
        weather: 'cave',
        layoutId: 'payon_temple',
        biome: 'payon_temple',
        primaryObjective: 'Caçada: derrotar a Elite antes de sair do mapa em 60 s.',
        objectiveConfig: {
          id: 'hunt',
          title: 'Caçada (60 s)',
          winConditionText: 'Elite derrotada antes de sair do mapa em 60 s.',
          teachesText: 'Perseguição a alvo que teleporta, com Nove Caldas ou Gato de Nove Caudas.',
          timeLimitSec: 60,
          restrictions: ['within_time'],
          restrictionBonusGold: 48,
        },
        secondaryChallengeId: 'no_deaths',
        secondaryChallengeLabel: 'Restrição: Dentro do tempo (≥10 s de folga · +48 Ouro).',
        secondaryGoldBonus: 48,
        guaranteedGold: 98,
        guaranteedLootSlots: 2,
        rescueHeroReward: true,
        budgetRoom: {
          stageKey: 'act1_a3_cave_elite',
          actId: 1,
          expectedHeroes: 5,
          baseBudget: 20,
          minPoolCost: 4,
          mustGroups: [{ pickOneOf: ['nove_caldas', 'gato_nove_caudas'] }],
          pool: [
            { subclass: 'esqueleto_arqueiro', maxCount: 2 },
            { subclass: 'munak', maxCount: 1 },
            { subclass: 'bongun', maxCount: 1 },
            { subclass: 'dokebi', maxCount: 2 },
            { subclass: 'horong', maxCount: 2 },
          ],
          ruleIds: ['act1_a3_cat_caps_horong1'],
          roomSeedOffset: 240,
        },
      },
      seed,
    );

    nodes.push({
      index: idx++,
      id: 'act1_node_a3_elite',
      stageCode: 'Etapa A3',
      title: cardA3Elite.name,
      subtitle: 'Pré-Chefe Elite · H_esp 5 · Budget Base 20',
      description: cardA3Elite.description,
      kind: 'elite',
      completed: false,
      arenaCard: cardA3Elite,
      unlockedContractId: 'contract_arena',
    });

    // Sala do MVP — Flor do Luar
    const cardMvpMoonlight = buildBudgetArenaCard(
      {
        id: 'act1_mvp_flor_do_luar',
        districtId: 'cavern_depths',
        indexInDistrict: 9,
        name: 'Clímax · Sala do MVP: Flor do Luar',
        subtitle: 'Caverna de Payon · H_esp = 5 · Escolta B_base = 11 (MVP fora do budget)',
        description:
          'Flor do Luar conjura Escudo Sagrado 3×3 que anula magias e dispara Bolas de Fogo acompanhada por Esqueleto Arqueiro, Dokebi e Horong. Derrote-a para concluir o Ato 1!',
        mapSize: 12,
        weather: 'cave',
        layoutId: 'payon_temple',
        biome: 'payon_temple',
        primaryObjective: 'Eliminação seletiva: apenas a Flor do Luar conta.',
        objectiveConfig: {
          id: 'selective_elimination',
          title: 'Eliminação Seletiva (Flor do Luar)',
          winConditionText: 'Apenas a Flor do Luar conta.',
          teachesText: 'Foco contra chefe que se cura e anula magia de área.',
          restrictions: ['pm_economy'],
          restrictionBonusGold: 65,
        },
        secondaryChallengeId: 'no_deaths',
        secondaryChallengeLabel: 'Restrição: Economia de PM (+65 Ouro).',
        secondaryGoldBonus: 65,
        guaranteedGold: 135,
        guaranteedLootSlots: 3,
        isBossArena: true,
        budgetRoom: {
          stageKey: 'act1_mvp_flor_do_luar',
          actId: 1,
          expectedHeroes: 5,
          baseBudget: 11,
          minPoolCost: 4,
          bossOutsideBudget: {
            pickOneOf: ['flor_do_luar'],
          },
          pool: [
            { subclass: 'esqueleto_arqueiro', maxCount: 1 },
            { subclass: 'dokebi', maxCount: 2 },
            { subclass: 'horong', maxCount: 1 },
          ],
          roomSeedOffset: 250,
        },
      },
      seed,
    );

    nodes.push({
      index: idx++,
      id: 'act1_node_mvp',
      stageCode: 'MVP Ato 1',
      title: 'Clímax · MVP: Flor do Luar',
      subtitle: 'Caverna de Payon · Grava Checkpoint do Ato 2 (Glastheim)',
      description: cardMvpMoonlight.description,
      kind: 'boss',
      completed: false,
      arenaCard: cardMvpMoonlight,
    });
  } else {
    // ROTA B — CAMPOS DE PAYON (3 Etapas + MVP Eddga)
    for (let c = 1; c <= b1Count; c++) {
      const cardB1 = buildBudgetArenaCard(
        {
          id: `act1_b1_fields_${c}`,
          districtId: 'wind_forest',
          indexInDistrict: 2 + c,
          name:
            b1Count > 1
              ? `Etapa B1 · Bosque Exterior (${c}/${b1Count})`
              : 'Etapa B1 · Bosque Exterior',
          subtitle: 'Campos de Payon · H_esp = 4 · B_base = 13 · Sinergia de Alcateia',
          description:
            'Bosque exterior habitado por Esporos Venenosos, Lobos e Creamys (slot reservado para Fumacento). Quando Lobo surge, tenta parear com outro Lobo para ativar horda.',
          mapSize: 12,
          weather: 'fog',
          layoutId: 'payon_fields',
          biome: 'payon_fields',
          primaryObjective: 'Evacuação: levar a maioria (4 de 6 heróis) à zona de fuga antes de 70 s.',
          objectiveConfig: {
            id: 'evacuation',
            title: 'Evacuação (70 s)',
            winConditionText: '4 de 6 heróis (ou 2/3 do esquadrão) na zona de fuga antes de 70 s.',
            teachesText: 'Que abandonar o campo é vitória contra matilha de Lobos.',
            timeLimitSec: 70,
            evacuationRequiredFraction: 4 / 6,
            restrictions: ['high_hp'],
            restrictionBonusGold: 32,
          },
          secondaryChallengeId: 'no_deaths',
          secondaryChallengeLabel: 'Restrição: Terminar com PV alto (+32 Ouro).',
          secondaryGoldBonus: 32,
          guaranteedGold: 72,
          guaranteedLootSlots: 1,
          budgetRoom: {
            stageKey: `act1_b1_fields_${c}`,
            actId: 1,
            expectedHeroes: 4,
            baseBudget: 13,
            minPoolCost: 2,
            mustGroups: [{ pickOneOf: ['esporo_venenoso', 'lobo_bestiario'] }],
            pool: [
              { subclass: 'lobo_bestiario', maxCount: 3 },
              { subclass: 'creamy', maxCount: 2 },
              { subclass: 'esporo_venenoso', maxCount: 2 },
            ],
            pendingSubclasses: ['fumacento'],
            ruleIds: ['act1_b1_wolf_pack_pair'],
            roomSeedOffset: 260 + c,
          },
        },
        seed,
      );

      nodes.push({
        index: idx++,
        id: `act1_node_b1_${c}`,
        stageCode: b1Count > 1 ? `B1 (${c}/${b1Count})` : 'Etapa B1',
        title: cardB1.name,
        subtitle: 'Campos de Payon · H_esp 4 · Budget Base 13',
        description: cardB1.description,
        kind: 'combat',
        completed: false,
        arenaCard: cardB1,
      });
    }

    for (let c = 1; c <= b2Count; c++) {
      const cardB2 = buildBudgetArenaCard(
        {
          id: `act1_b2_fields_${c}`,
          districtId: 'wind_forest',
          indexInDistrict: 4 + c,
          name:
            b2Count > 1
              ? `Etapa B2 · Floresta Densa (${c}/${b2Count})`
              : 'Etapa B2 · Floresta Densa',
          subtitle: 'Campos de Payon · H_esp = 5 · B_base = 17 · Máx. 1 Salgueiro Ancião',
          description:
            'Floresta densa liderada por Salgueiro Ancião (6) ou Pé-Grande (5). Máximo 1 Salgueiro Ancião por sala — e, se presente, no máximo 1 Pé-Grande.',
          mapSize: 12,
          weather: 'fog',
          layoutId: 'payon_fields_dense',
          biome: 'payon_fields',
          primaryObjective: 'Retirada em ordem: sair com todos acima de 50% de PV em 50 s.',
          objectiveConfig: {
            id: 'ordered_retreat',
            title: 'Retirada em Ordem (50 s)',
            winConditionText: 'Sair com todos os heróis acima de 50% de PV em 50 s.',
            teachesText: 'Que tanque alto não se mata, se contorna, contra Salgueiro Ancião e Pé-Grande.',
            timeLimitSec: 50,
            minHpPctForRetreat: 50,
            restrictions: ['no_casualties'],
            restrictionBonusGold: 38,
          },
          secondaryChallengeId: 'no_deaths',
          secondaryChallengeLabel: 'Restrição: Sem baixas (+38 Ouro).',
          secondaryGoldBonus: 38,
          guaranteedGold: 84,
          guaranteedLootSlots: 2,
          budgetRoom: {
            stageKey: `act1_b2_fields_${c}`,
            actId: 1,
            expectedHeroes: 5,
            baseBudget: 17,
            minPoolCost: 2,
            mustGroups: [{ pickOneOf: ['salgueiro_anciao', 'pe_grande'] }],
            pool: [
              { subclass: 'lobo_bestiario', maxCount: 2 },
              { subclass: 'eggyra', maxCount: 2 },
              { subclass: 'esporo_venenoso', maxCount: 1 },
              { subclass: 'pe_grande', maxCount: 2 },
              { subclass: 'salgueiro_anciao', maxCount: 1 },
            ],
            pendingSubclasses: ['fumacento'],
            ruleIds: ['act1_b2_elder_bigfoot_cap'],
            roomSeedOffset: 270 + c,
          },
        },
        seed,
      );

      nodes.push({
        index: idx++,
        id: `act1_node_b2_${c}`,
        stageCode: b2Count > 1 ? `B2 (${c}/${b2Count})` : 'Etapa B2',
        title: cardB2.name,
        subtitle: 'Campos de Payon · H_esp 5 · Budget Base 17',
        description: cardB2.description,
        kind: 'combat',
        completed: false,
        arenaCard: cardB2,
      });
    }

    // Etapa B3 — Clareira Ancestral (Pré-Chefe / Elite)
    const cardB3Elite = buildBudgetArenaCard(
      {
        id: 'act1_b3_fields_elite',
        districtId: 'wind_forest',
        indexInDistrict: 8,
        name: 'Etapa B3 · Clareira Ancestral [Pré-Chefe / Elite]',
        subtitle: 'Campos de Payon · H_esp = 5 · B_base = 19 · DEVE Nove Caldas (7)',
        description:
          'Clareira sagrada guardada por Nove Caldas (7), Eggyra, Esporo Venenoso, Pé-Grande e Dokebis antes do território de Eddga.',
        mapSize: 12,
        weather: 'clear',
        layoutId: 'payon_clearing',
        biome: 'payon_clearing',
        primaryObjective: 'Caçada: derrotar o Nove Caldas antes de sair do mapa em 60 s.',
        objectiveConfig: {
          id: 'hunt',
          title: 'Caçada (60 s)',
          winConditionText: 'Nove Caldas derrotado antes de sair do mapa em 60 s.',
          teachesText: 'Perseguição sob veneno em área.',
          timeLimitSec: 60,
          restrictions: ['within_time'],
          restrictionBonusGold: 48,
        },
        secondaryChallengeId: 'no_deaths',
        secondaryChallengeLabel: 'Restrição: Dentro do tempo (≥10 s de folga · +48 Ouro).',
        secondaryGoldBonus: 48,
        guaranteedGold: 98,
        guaranteedLootSlots: 2,
        rescueHeroReward: true,
        budgetRoom: {
          stageKey: 'act1_b3_fields_elite',
          actId: 1,
          expectedHeroes: 5,
          baseBudget: 19,
          minPoolCost: 3,
          mustGroups: [{ pickOneOf: ['nove_caldas'] }],
          pool: [
            { subclass: 'eggyra', maxCount: 1 },
            { subclass: 'esporo_venenoso', maxCount: 1 },
            { subclass: 'pe_grande', maxCount: 1 },
            { subclass: 'dokebi', maxCount: 2 },
          ],
          roomSeedOffset: 280,
        },
      },
      seed,
    );

    nodes.push({
      index: idx++,
      id: 'act1_node_b3_elite',
      stageCode: 'Etapa B3',
      title: cardB3Elite.name,
      subtitle: 'Pré-Chefe Elite · H_esp 5 · Budget Base 19',
      description: cardB3Elite.description,
      kind: 'elite',
      completed: false,
      arenaCard: cardB3Elite,
      unlockedContractId: 'contract_arena',
    });

    // Sala do MVP — Eddga
    const cardMvpEddga = buildBudgetArenaCard(
      {
        id: 'act1_mvp_eddga',
        districtId: 'wind_forest',
        indexInDistrict: 9,
        name: 'Clímax · Sala do MVP: Eddga',
        subtitle: 'Campos de Payon · H_esp = 5 · Escolta B_base = 10 (MVP fora do budget)',
        description:
          'O colossal tigre Eddga (2×2) domina a clareira com Lanças de Fogo e convocações de feras, escoltado por Lobos, Dokebis (e Nove Caldas se H = 6). Derrote-o para concluir o Ato 1!',
        mapSize: 12,
        weather: 'clear',
        layoutId: 'payon_clearing',
        biome: 'payon_clearing',
        primaryObjective: 'Eliminação seletiva: apenas o Eddga conta.',
        objectiveConfig: {
          id: 'selective_elimination',
          title: 'Eliminação Seletiva (Eddga)',
          winConditionText: 'Apenas o Eddga conta; alcateia invocada não conta.',
          teachesText: 'Foco contra chefe que convoca alcateia até 2 ativos.',
          restrictions: ['pm_economy'],
          restrictionBonusGold: 65,
        },
        secondaryChallengeId: 'no_deaths',
        secondaryChallengeLabel: 'Restrição: Economia de PM (+65 Ouro).',
        secondaryGoldBonus: 65,
        guaranteedGold: 135,
        guaranteedLootSlots: 3,
        isBossArena: true,
        budgetRoom: {
          stageKey: 'act1_mvp_eddga',
          actId: 1,
          expectedHeroes: 5,
          baseBudget: 10,
          minPoolCost: 2,
          bossOutsideBudget: {
            pickOneOf: ['eddga'],
          },
          pool: [
            { subclass: 'lobo_bestiario', maxCount: 2 },
            { subclass: 'dokebi', maxCount: 2 },
            { subclass: 'nove_caldas', maxCount: 1, onlyIfHeroesAtLeast: 6 },
          ],
          ruleIds: ['act1_mvp_eddga_h6_ninetail'],
          roomSeedOffset: 290,
        },
      },
      seed,
    );

    nodes.push({
      index: idx++,
      id: 'act1_node_mvp',
      stageCode: 'MVP Ato 1',
      title: 'Clímax · MVP: Eddga',
      subtitle: 'Campos de Payon · Grava Checkpoint do Ato 2 (Glastheim)',
      description: cardMvpEddga.description,
      kind: 'boss',
      completed: false,
      arenaCard: cardMvpEddga,
    });
  }

  return nodes;
}

/**
 * Contratos Secundários do Ato 1 — Payon (3 Contratos Progressivos):
 * - Contrato 1.1 — Guarnição da Encosta: Trabalho (2 combates) OU Resistência ("Última Barricada", 7 rodadas) — escolha exclusiva
 * - Contrato 1.2 — Resgate ("Batedores Perdidos"): libera após Etapa 1 da rota
 * - Contrato 1.3 — Extermínio ("Prova de Campeão"): libera antes da Etapa 3 / Clímax
 */
export function buildAct1PayonSideContracts(
  seed: number,
  route: Act1RouteBranch | null,
): SideContractState[] {
  const act1Nodes = buildAct1PayonCampaignNodes(seed, route);
  const campNodeIdx =
    act1Nodes.find((n) => n.id === 'act1_payon_camp')?.index ?? 2;
  const afterStage1NodeIdx =
    act1Nodes.find(
      (n) =>
        n.id === 'act1_pending_stage2' ||
        n.stageCode === 'Etapa A2' ||
        n.stageCode === 'Etapa B2' ||
        n.stageCode?.startsWith('A2 ') ||
        n.stageCode?.startsWith('B2 '),
    )?.index ?? 4;
  const beforeStage3NodeIdx =
    act1Nodes.find(
      (n) =>
        n.id === 'act1_node_a3_elite' ||
        n.id === 'act1_node_b3_elite' ||
        n.id === 'act1_pending_stage3',
    )?.index ?? 6;

  const isCave = route === 'payon_cave';

  // Contrato 1.1 (Opção B) — Resistência: "Última Barricada"
  const defenseCard = buildBudgetArenaCard(
    {
      id: 'act1_contract_11_defense',
      districtId: 'wind_forest',
      indexInDistrict: 10,
      name: 'Resistência — Guarnição da Encosta',
      subtitle: 'H_esp 4 · B_base 11 · Defender caixas por 20 s · Ondas em 8 s e 16 s',
      description:
        'Defenda as 3 caixas de suprimentos atrás da barricada de madeira por 20 s contra ondas em 8 s e 16 s.',
      mapSize: 12,
      weather: 'fog',
      layoutId: 'contract_defense',
      biome: 'payon_fields',
      contractArenaTheme: 'defense',
      primaryObjective: 'Resistência: defender as caixas por 20 s (ondas em 8 s e 16 s).',
      objectiveConfig: {
        id: 'endurance',
        title: 'Resistência — Guarnição (20 s)',
        winConditionText: 'Defender as caixas por 20 s (ondas em 8 s e 16 s).',
        surviveTargetSec: 20,
        reinforcementTimesSec: [8, 16],
        restrictions: ['no_casualties'],
        restrictionBonusGold: 36,
      },
      secondaryChallengeId: 'no_deaths',
      secondaryChallengeLabel: 'Restrição: Sem baixas (+36 Ouro).',
      secondaryGoldBonus: 36,
      guaranteedGold: 70,
      guaranteedLootSlots: 1,
      budgetRoom: {
        stageKey: 'act1_contract_11_defense',
        actId: 1,
        expectedHeroes: 4,
        baseBudget: 11,
        minPoolCost: 1,
        mustGroups: [{ pickOneOf: ['salgueiro', 'esporo_venenoso'] }],
        pool: [
          { subclass: 'esporo', maxCount: 3 },
          { subclass: 'salgueiro', maxCount: 2 },
          { subclass: 'rabo_de_verme', maxCount: 2 },
          { subclass: 'lobo_bestiario', maxCount: 3 },
          { subclass: 'jiboia', maxCount: 2 },
          { subclass: 'esporo_venenoso', maxCount: 1 },
        ],
        pendingSubclasses: ['fumacento'],
        ruleIds: ['contract_11_defense'],
        roomSeedOffset: 301,
      },
    },
    seed,
  );

  // Contrato 1.2 — Resgate: "Batedores Perdidos"
  const rescueMustChoices = isCave
    ? (['esqueleto_soldado', 'munak'] as const)
    : (['pe_grande', 'esporo_venenoso'] as const);

  const rescueCard = buildBudgetArenaCard(
    {
      id: 'act1_contract_12_rescue',
      districtId: isCave ? 'cavern_depths' : 'wind_forest',
      indexInDistrict: 11,
      name: 'Contrato 1.2 — Resgate: Batedores Perdidos',
      subtitle: 'H_esp 4 · B_base 10 · Libertar (0,5 s adjacente) + reforços a cada 8 s após alerta',
      description:
        'Alcance o batedor preso no fundo do mapa, liberte-o (0,5 s adjacente) e escolte-o até a saída com PV > 0. Sem danos = Épico; >50% PV = Raro.',
      mapSize: 12,
      weather: isCave ? 'cave' : 'fog',
      layoutId: 'contract_rescue',
      biome: isCave ? 'payon_cave' : 'payon_fields',
      contractArenaTheme: 'rescue',
      primaryObjective: 'Escolta: NPC libertado (0,5 s adjacente) chega à saída com PV > 0.',
      objectiveConfig: {
        id: 'escort',
        title: 'Escolta — Batedores Perdidos',
        winConditionText: 'NPC libertado (0,5 s adjacente) chega à saída com PV acima de zero.',
        reinforcementIntervalSec: 8,
        restrictions: ['no_casualties'],
        restrictionBonusGold: 42,
      },
      secondaryChallengeId: 'no_deaths',
      secondaryChallengeLabel: 'Restrição: Sem baixas (+42 Ouro).',
      secondaryGoldBonus: 42,
      guaranteedGold: 88,
      guaranteedLootSlots: 1,
      budgetRoom: {
        stageKey: 'act1_contract_12_rescue',
        actId: 1,
        expectedHeroes: 4,
        baseBudget: 10,
        minPoolCost: 2,
        mustGroups: [{ pickOneOf: [...rescueMustChoices] }],
        pool: [
          { subclass: 'familiar', maxCount: 2 },
          { subclass: 'zumbi', maxCount: 2 },
          { subclass: 'esqueleto_bestiario', maxCount: 2 },
          { subclass: 'lobo_bestiario', maxCount: 2 },
          { subclass: 'poporing', maxCount: 2 },
          { subclass: 'drainliar', maxCount: 2 },
          { subclass: 'eggyra', maxCount: 2 },
          { subclass: 'bongun', maxCount: 1 },
          { subclass: 'esqueleto_arqueiro', maxCount: 1 },
        ],
        pendingSubclasses: ['fumacento'],
        ruleIds: ['contract_12_rescue'],
        roomSeedOffset: 302,
      },
    },
    seed,
  );

  // Contrato 1.3 — Extermínio: "Prova de Campeão" (1 a 3 heróis, H_esp = 2, B_base = 10)
  const exterminationCard = buildBudgetArenaCard(
    {
      id: 'act1_contract_13_extermination',
      districtId: isCave ? 'cavern_depths' : 'wind_forest',
      indexInDistrict: 12,
      name: 'Contrato 1.3 — Arena: Prova de Campeão',
      subtitle: '1 ou 2 Heróis · H_esp 2 · B_base 10 · Prazo 90 s',
      description:
        'Envie 1 ou 2 heróis em arena fechada para derrotar a Elite de Payon em até 90 s (H=1 remove apoio menor).',
      mapSize: 10,
      weather: isCave ? 'cave' : 'clear',
      layoutId: 'contract_arena',
      biome: isCave ? 'payon_temple' : 'payon_clearing',
      contractArenaTheme: 'arena',
      primaryObjective: 'Duelo de arena: 1 ou 2 heróis derrotam a elite em até 90 s.',
      objectiveConfig: {
        id: 'arena_duel',
        title: 'Duelo de Arena (90 s)',
        winConditionText: '1 ou 2 heróis derrotam a elite em até 90 s.',
        timeLimitSec: 90,
        restrictions: ['no_casualties'],
        restrictionBonusGold: 55,
      },
      secondaryChallengeId: 'no_deaths',
      secondaryChallengeLabel: 'Restrição: Sem baixas (+55 Ouro).',
      secondaryGoldBonus: 55,
      guaranteedGold: 110,
      guaranteedLootSlots: 2,
      budgetRoom: {
        stageKey: 'act1_contract_13_extermination',
        actId: 1,
        expectedHeroes: 2,
        baseBudget: 10,
        minPoolCost: 2,
        mustGroups: [
          {
            pickOneOf: ['horong', 'salgueiro_anciao', 'nove_caldas', 'gato_nove_caudas'],
          },
        ],
        pool: [
          { subclass: 'familiar', maxCount: 1 },
          { subclass: 'zumbi', maxCount: 1 },
          { subclass: 'eggyra', maxCount: 1 },
          { subclass: 'poporing', maxCount: 1 },
          { subclass: 'esqueleto_arqueiro', maxCount: 1 },
        ],
        ruleIds: ['contract_13_extermination'],
        roomSeedOffset: 303,
      },
    },
    seed,
  );

  return [
    {
      id: 'contract_11_garrison',
      code: '1.1',
      kind: 'defense',
      dualChoiceMode: 'work_or_defense',
      title: 'Resistência: Guarnição da Encosta',
      subtitle: 'Trabalho (2 combates) OU Defender caixas por 20 s (ondas em 8 s e 16 s)',
      description:
        'Opção A (Trabalho): delegue 1 reserva por 2 combates para retornar com Ouro, Fragmentos e 80% do XP. Opção B (Resistência): defenda as caixas por 20 s contra ondas em 8 s e 16 s.',
      rewardSummary:
        'Opção A: Ouro + Fragmentos + 80% XP (2 comb.) · Opção B: Consumíveis superiores + Antídotos + XP',
      unlockedAtNode: campNodeIdx,
      unlockStageLabel: 'Acampamento de Payon',
      completed: false,
      arenaCard: defenseCard,
    },
    {
      id: 'contract_12_rescue',
      code: '1.2',
      kind: 'rescue',
      title: 'Resgate: Batedores Perdidos',
      subtitle: 'Libertar consome 0,5 s adjacente · NPC chega à saída com PV > 0',
      description:
        'Alcance o batedor no fundo do mapa, liberte-o em 0,5 s adjacente e proteja-o até a saída contra reforços a cada 8 s após o alerta.',
      rewardSummary: 'Ouro + Item Épico (100% PV) ou Item Raro (>50% PV)',
      unlockedAtNode: afterStage1NodeIdx,
      unlockStageLabel: 'Após Etapa 1 da Rota',
      completed: false,
      arenaCard: rescueCard,
    },
    {
      id: 'contract_13_extermination',
      code: '1.3',
      kind: 'arena',
      title: 'Arena: Prova de Campeão',
      subtitle: '1 ou 2 Heróis · Derrotar a elite em até 90 s',
      description:
        'Envie 1 ou 2 heróis contra Horong, Salgueiro Ancião, Nove Caldas ou Gato de Nove Caudas em arena fechada com prazo de 90 s.',
      rewardSummary: 'Peça garantida de Conjunto de Sinergia (Rara) + Salto forte de XP',
      unlockedAtNode: beforeStage3NodeIdx,
      unlockStageLabel: 'Pré-Etapa 3 / Clímax',
      minDeployed: 1,
      maxDeployed: 2,
      completed: false,
      arenaCard: exterminationCard,
    },
  ];
}

// ============================================================================
// UNIFIED ACT BUILDERS (Ato 0 Prontera + Ato 1 Payon)
// ============================================================================

export function buildCampaignNodesForAct(
  actId: CampaignActId,
  seed: number,
  route: Act1RouteBranch | null,
): CampaignNodeState[] {
  if (actId === 0) return buildAct0CampaignNodes(seed, route);
  return buildAct1PayonCampaignNodes(seed, route);
}

export function buildSideContractsForAct(
  actId: CampaignActId,
  seed: number,
  route: Act1RouteBranch | null,
): SideContractState[] {
  if (actId === 0) return buildAct0SideContracts(seed, route);
  return buildAct1PayonSideContracts(seed, route);
}

/** Backward-compatible exports used across runManager */
export function buildAct1CampaignNodes(
  seed: number,
  route: Act1RouteBranch | null,
): CampaignNodeState[] {
  return buildAct0CampaignNodes(seed, route);
}

export function buildAct1SideContracts(
  route: Act1RouteBranch | null,
  seed = 1337,
): SideContractState[] {
  return buildAct0SideContracts(seed, route);
}

// ============================================================================
// INTERACTIVE ROAD LORE EVENTS (Bridge to Acts 2, 3 & 4 + Recruit Event 1)
// ============================================================================

export const ACT1_ROAD_EVENTS: RoadEventDefinition[] = [
  {
    id: 'road_evt_geffen_scout',
    triggerAfterNode: 1,
    title: 'Batedor Sobrevivente & Rumores de Geffen',
    subtitle: 'Evento de Caminho · Ponte para o Ato 2',
    narrative:
      'À beira da estrada oeste, um batedor ferido de Prontera carrega cartas lacradas vindas de Geffen. Entre tosses, ele alerta que a névoa sombria das ruínas proibidas de Glastheim voltou a avançar sobre os campos — e oferece juntar-se ao seu esquadrão se receber socorro imediato.',
    clue: {
      id: 'clue_glastheim_ruins',
      title: 'A Névoa de Glastheim',
      regionTag: 'Glastheim',
      summary:
        'Relatos de Geffen indicam que a maldição deixada pela valquíria Himmelmez na antiga capital voltou a despertar antigos cavaleiros e armaduras vazias.',
      unlockedAtNode: 1,
    },
    choices: [
      {
        id: 'recruit_wounded_scout',
        label: 'Acolher Batedor no Esquadrão (Recrutamento 1)',
        effectHint: 'Recruta um 4º herói Nv 1 ferido (60% PV) gratuitamente se houver vaga (até 6)',
        kind: 'recruit_hero',
      },
      {
        id: 'salvage_road_cache',
        label: 'Recolher Provisões de Estrada e Seguir Marcha',
        effectHint: '+1 Óleo Elemental, +1 Poção de Cura e +2 Fragmentos de Forja',
        kind: 'supplies',
        fragmentsGain: 2,
        consumables: { elemental_oil: 1, potion: 1 },
      },
    ],
  },
  {
    id: 'road_evt_rekenber_caravan',
    triggerAfterNode: 4,
    title: 'Caravana da Corporação Rekenber',
    subtitle: 'Evento de Caminho · Ponte para o Ato 3',
    narrative:
      'Uma escolta discreta ostentando o brasão prateado da Corporação Rekenber (República de Schwaltzwald) cruza o entroncamento comprando amostras biológicas e fragmentos estranhos das criaturas locais. Um emissário propõe uma troca rápida antes de seguir rumo ao norte.',
    clue: {
      id: 'clue_rekenber_interest',
      title: 'Interesse Oculto da Rekenber',
      regionTag: 'Rekenber',
      summary:
        'Agentes da Corporação Rekenber de Lighthalzen estão coletando amostras orgânicas ao redor de Prontera e Payon sob sigilo — muito além de simples comércio.',
      unlockedAtNode: 4,
    },
    choices: [
      {
        id: 'trade_forge_metals',
        label: 'Negociar Metais e Licenças de Forja',
        effectHint: '+3 Fragmentos de Forja e +30 Ouro',
        kind: 'fragments_gold',
        fragmentsGain: 3,
        goldGain: 30,
      },
      {
        id: 'acquire_alchemy_stock',
        label: 'Trocar Relatórios por Estoque Alquímico',
        effectHint: '+1 Poção Superior (+72 PV) e +2 Ervas Azuis (+8 PM)',
        kind: 'supplies',
        consumables: { greater_potion: 1, mana_herb: 2 },
      },
      {
        id: 'study_field_dossiers',
        label: 'Analisar Dossiês Táticos da Caravana',
        effectHint: '+35 XP para todos os heróis ativos do esquadrão',
        kind: 'tactical_xp',
        xpGain: 35,
      },
    ],
  },
  {
    id: 'road_evt_morroc_hermit',
    triggerAfterNode: 6,
    title: 'Crônicas de Morroc & O Selo de Thanatos',
    subtitle: 'Evento de Caminho · Ponte para o Ato 4',
    narrative:
      'Num santuário antigo erguido cem anos após a batalha de Thanatos contra Morroc, um eremita alerta que tremores vindos do Deserto de Sograt ecoam sob as raízes e galerias. Antes de enfrentar a guarda de Elite, ele oferece sua bênção ou relíquias de proteção.',
    clue: {
      id: 'clue_morroc_seal',
      title: 'Rachaduras no Selo de Morroc',
      regionTag: 'Morroc',
      summary:
        'Cem anos após Thanatos aprisionar o demônio Morroc sob o deserto, sinais subterrâneos sugerem que o selo ancestral começou a perder força.',
      unlockedAtNode: 6,
    },
    choices: [
      {
        id: 'hermit_blessing',
        label: 'Receber Bênção da Vigília Antiga',
        effectHint: 'Recupera +25% PV e +25% PM de todo o esquadrão antes da Elite',
        kind: 'party_recovery',
        hpRecoverPct: 0.25,
        pmRecoverPct: 0.25,
      },
      {
        id: 'hermit_scrolls',
        label: 'Aceitar Pergaminhos e Óleos Protetores',
        effectHint: '+1 Pergaminho de Barreira, +1 Erva Azul e +1 Óleo Elemental',
        kind: 'supplies',
        consumables: { ward_scroll: 1, mana_herb: 1, elemental_oil: 1 },
      },
      {
        id: 'sealed_offerings',
        label: 'Recolher Oferendas Seladas do Altar',
        effectHint: '+35 Ouro e +2 Fragmentos de Forja',
        kind: 'fragments_gold',
        goldGain: 35,
        fragmentsGain: 2,
      },
    ],
  },
];

export function getRoadEventById(eventId: string): RoadEventDefinition | undefined {
  return ACT1_ROAD_EVENTS.find((ev) => ev.id === eventId);
}

export function getRoadEventAfterNode(nodeIndex: number): RoadEventDefinition | undefined {
  return ACT1_ROAD_EVENTS.find((ev) => ev.triggerAfterNode === nodeIndex);
}

// ============================================================================
// MINI-ACT ("Expedição Relâmpago" — 2 Short Stages, 3–4 min each)
// ============================================================================

export function buildAct1MiniActArenas(route: Act1RouteBranch | null): {
  stage1: ArenaMissionCard;
  stage2: ArenaMissionCard;
} {
  const isUnderground = route === 'prontera_sewers' || route === 'payon_cave';

  const stage1: ArenaMissionCard = isUnderground
    ? {
        id: 'act1_mini_act_stage_1_sewers',
        districtId: 'cavern_depths',
        indexInDistrict: 6,
        name: 'Mini-Ato (Etapa 1/2) · Túnel Relâmpago',
        subtitle: 'Combate Curto de Vanguarda · Galerias Subterrâneas',
        description:
          'Batalha rápida (3–4 min) contra batedores subterrâneos. Após a vitória, o grupo recupera 30% PV / 60% PM e escolhe enfrentar o Mini-Chefe ou encerrar com o espólio.',
        mapSize: 10,
        weather: 'cave',
        layoutId: 'cavern_entry',
        primaryObjective: 'Romper a vanguarda subterrânea rapidamente.',
        secondaryChallengeId: 'speed_4_rounds',
        secondaryChallengeLabel: 'Vencer a Etapa 1 em até 4 rodadas.',
        secondaryGoldBonus: 25,
        guaranteedGold: 42,
        guaranteedLootSlots: 1,
        enemies: [
          { family: 'esgotos_catacumbas', subclass: 'besouro_ladrao', label: 'Besouro Relâmpago', hpScale: 0.9, damageScale: 0.9 },
          { family: 'esgotos_catacumbas', subclass: 'familiar', label: 'Familiar Veloz', hpScale: 0.88, damageScale: 0.9 },
          { family: 'campos_prontera', subclass: 'poporing', label: 'Poporing Batedor', hpScale: 0.88, damageScale: 0.88 },
        ],
      }
    : {
        id: 'act1_mini_act_stage_1_woods',
        districtId: 'wind_forest',
        indexInDistrict: 6,
        name: 'Mini-Ato (Etapa 1/2) · Trilha Relâmpago',
        subtitle: 'Combate Curto de Vanguarda · Bosque',
        description:
          'Batalha rápida (3–4 min) na trilha oculta do bosque. Após a vitória, o grupo recupera 30% PV / 60% PM e escolhe enfrentar o Mini-Chefe ou encerrar com o espólio.',
        mapSize: 10,
        weather: 'clear',
        layoutId: 'forest_edge',
        primaryObjective: 'Limpar a trilha da vanguarda rapidamente.',
        secondaryChallengeId: 'speed_4_rounds',
        secondaryChallengeLabel: 'Vencer a Etapa 1 em até 4 rodadas.',
        secondaryGoldBonus: 25,
        guaranteedGold: 42,
        guaranteedLootSlots: 1,
        enemies: [
          { family: 'campos_prontera', subclass: 'yoyo', label: 'Yoyo Batedor', hpScale: 0.9, damageScale: 0.9 },
          { family: 'floresta_pantano', subclass: 'zangao', label: 'Zangão Rápido', hpScale: 0.88, damageScale: 0.9 },
          { family: 'floresta_pantano', subclass: 'sapo_rodda', label: 'Sapo de Rodda Ágil', hpScale: 0.9, damageScale: 0.88 },
        ],
      };

  const stage2: ArenaMissionCard = isUnderground
    ? {
        id: 'act1_mini_act_stage_2_sewers',
        districtId: 'cavern_depths',
        indexInDistrict: 7,
        name: 'Mini-Ato (Etapa 2/2) · Executor Esqueleto',
        subtitle: 'Mini-Chefe Rápido · Peça Rara/Conjunto Garantida',
        description:
          'O implacável Executor Esqueleto guarda um alçapão de relíquias nas galerias. Vença-o para garantir uma Peça Rara de Conjunto, Fragmentos de Forja e XP extra!',
        mapSize: 12,
        weather: 'cave',
        layoutId: 'cavern_mine',
        primaryObjective: 'Derrotar o Mini-Chefe Executor Esqueleto.',
        secondaryChallengeId: 'no_deaths',
        secondaryChallengeLabel: 'Vencer o Mini-Chefe sem nenhum herói cair.',
        secondaryGoldBonus: 40,
        guaranteedGold: 70,
        guaranteedLootSlots: 2,
        isBossArena: true,
        enemies: [
          {
            family: 'esgotos_catacumbas',
            subclass: 'esqueleto_bestiario',
            label: 'Executor Esqueleto [Mini-Chefe]',
            isBoss: true,
            hpScale: 1.62,
            damageScale: 1.0,
            rdBonus: 1,
            forcedPos: { x: 9, z: 6 },
          },
          { family: 'esgotos_catacumbas', subclass: 'zumbi', label: 'Escolta Zumbi', hpScale: 0.9, damageScale: 0.88 },
          { family: 'esgotos_catacumbas', subclass: 'esporo_venenoso', label: 'Esporo Tático', hpScale: 0.88, damageScale: 0.88 },
        ],
      }
    : {
        id: 'act1_mini_act_stage_2_woods',
        districtId: 'wind_forest',
        indexInDistrict: 7,
        name: 'Mini-Ato (Etapa 2/2) · Líder Besouro-Chifre',
        subtitle: 'Mini-Chefe Rápido · Peça Rara/Conjunto Garantida',
        description:
          'O couraçado Líder Besouro-Chifre domina a clareira oculta. Vença-o para garantir uma Peça Rara de Conjunto, Fragmentos de Forja e XP extra!',
        mapSize: 12,
        weather: 'clear',
        layoutId: 'forest_glade',
        primaryObjective: 'Derrotar o Mini-Chefe Líder Besouro-Chifre.',
        secondaryChallengeId: 'no_deaths',
        secondaryChallengeLabel: 'Vencer o Mini-Chefe sem nenhum herói cair.',
        secondaryGoldBonus: 40,
        guaranteedGold: 70,
        guaranteedLootSlots: 2,
        isBossArena: true,
        enemies: [
          {
            family: 'floresta_pantano',
            subclass: 'besouro_chifre',
            label: 'Líder Besouro-Chifre [Mini-Chefe]',
            isBoss: true,
            hpScale: 1.0,
            damageScale: 1.0,
            rdBonus: 0,
            forcedPos: { x: 9, z: 6 },
          },
          { family: 'floresta_pantano', subclass: 'esporo', label: 'Esporo Escolta', hpScale: 0.9, damageScale: 0.88 },
          { family: 'campos_prontera', subclass: 'creamy', label: 'Creamy Ágil', hpScale: 0.88, damageScale: 0.88 },
        ],
      };

  return { stage1, stage2 };
}
