import {
  Act1RouteBranch,
  ArenaEnemySpec,
  ArenaMissionCard,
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
    id: 1,
    title: 'Ato 1: A Expansão de Prontera',
    levelRange: 'Níveis 1 → 10',
    biomeSummary: 'Arredores de Prontera, Bosque de Payon & Esgotos de Prontera',
    blacksmithCap: 2,
    loreHook:
      '100 anos após Thanatos selar Morroc, Prontera expande suas fronteiras. Seu esquadrão limpa campos, bosques e galerias enquanto rumores sobre Glastheim e a Corporação Rekenber emergem.',
    threatsAndBoss:
      'Bestiário inicial (Nv 1–20): Porings, Besouros-Ladrões, Salgueiros, Esqueletos, Poporings e Esporos — culminando no Salgueiro Ancião ou na Matriarca dos Esgotos.',
    playableNow: true,
  },
  {
    id: 2,
    title: 'Ato 2: A Queda de Glastheim',
    levelRange: 'Níveis 10 → 20',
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
    biomeSummary: 'Parte A: Schwaltzwald (Lighthalzen & Biolab) → Parte B: Arunafeltz (Rachel, Caverna de Gelo & Vulcão de Thor)',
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

/**
 * Fixed Encounter Composition (team-size independent):
 * - Encounters keep fixed enemy count, HP, and damage regardless of how many heroes the player deploys (1–6).
 * - Still applies Boss Sabotage debuffs and assigns 2x2 (Elites/Large) and 3x3 (Bosses) footprints.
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

  // Apply Sabotage Contract debuffs to Boss arenas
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

  // Arena Contract ("Prova de Campeão") uses fixed elite sizing (Grande 2x2) regardless of party size
  if (options?.isArenaContract) {
    return enemies.map((e) => ({
      ...assignFootprint(e),
      footprintSize: e.footprintSize ?? 2,
    }));
  }

  // Rescue Contract keeps a fixed, fair mid-Act 1 garrison regardless of party size
  if (options?.isRescueContract) {
    const hpFactor = 0.82;
    const dmgFactor = 0.82;
    return enemies.map((e) =>
      assignFootprint({
        ...e,
        footprintSize: e.footprintSize ?? (e.isBoss ? 3 : 1),
        hpScale: Number(Math.max(0.45, (e.hpScale ?? 1) * hpFactor).toFixed(2)),
        damageScale: Number(Math.max(0.62, (e.damageScale ?? 1) * dmgFactor).toFixed(2)),
      }),
    );
  }

  // Standard & Boss Campaign Encounters: fixed horde composition independent of team size
  const bosses = enemies.filter((e) => e.isBoss);
  const regulars = enemies.filter((e) => !e.isBoss);
  const templates = regulars.length > 0 ? regulars : enemies;

  const baseHpFactor = 0.84;
  const bossHpFactor = 1.0;

  const scaled: ArenaEnemySpec[] = [
    ...bosses.map((e) =>
      assignFootprint({
        ...e,
        footprintSize: e.footprintSize ?? 3,
        hpScale: Number(((e.hpScale ?? 1) * bossHpFactor).toFixed(2)),
      }),
    ),
    ...regulars.map((e) => {
      const assigned = assignFootprint(e);
      const isLarge = (assigned.footprintSize ?? 1) >= 2;
      return {
        ...assigned,
        hpScale: Number(
          Math.max(0.34, (assigned.hpScale ?? 1) * (isLarge ? 0.98 : baseHpFactor)).toFixed(2),
        ),
        damageScale: Number(
          Math.max(0.66, (assigned.damageScale ?? 1) * (isLarge ? 0.96 : 0.84)).toFixed(2),
        ),
      };
    }),
  ];

  // Add fixed weaker horde swarm copies to populate 4x arenas consistently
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

export function buildAct1SideContracts(
  route: Act1RouteBranch | null,
): SideContractState[] {
  const isSewers = route === 'prontera_sewers';
  return [
    {
      id: 'contract_extraction',
      kind: 'extraction',
      title: 'Extração: Carga Pesada',
      subtitle: 'Coleta tática com peso de mochila · Reforços crescentes',
      description:
        'Colete até 4 pacotes de minérios de forja espalhados pelo mapa (2 slots cada na mochila) e recue pela Zona Segura. Quanto mais demorar, mais inimigos saqueadores chegam.',
      rewardSummary: 'Grande carga de Fragmentos de Forja (+3 a +8) + Ouro proporcional aos pacotes',
      unlockedAtNode: 2,
      minDeployed: 1,
      maxDeployed: 6,
      completed: false,
      arenaCard: {
        id: 'act1_contract_extraction',
        districtId: isSewers ? 'cavern_depths' : 'wind_forest',
        indexInDistrict: 0,
        name: 'Contrato de Extração — Carga Pesada',
        subtitle: 'Colete pacotes (2 slots/cada) e saia pela Zona Segura',
        description:
          'Pise nos pacotes de minério para colocá-los na mochila do herói. Exceder 4+FOR reduz movimento. Use o botão Recuar/Extrair quando decidir parar.',
        mapSize: 12,
        weather: isSewers ? 'cave' : 'clear',
        layoutId: isSewers ? 'cavern_mine' : 'forest_edge',
        primaryObjective: 'Extrair ao menos 1 pacote de minério pela Zona Segura.',
        secondaryChallengeId: 'no_deaths',
        secondaryChallengeLabel: 'Extrair sem nenhum herói abatido.',
        secondaryGoldBonus: 25,
        guaranteedGold: 40,
        guaranteedLootSlots: 1,
        enemies: isSewers
          ? [
              { family: 'esgotos_catacumbas', subclass: 'besouro_ladrao', label: 'Besouro Saqueador 1', hpScale: 0.85, damageScale: 0.85 },
              { family: 'esgotos_catacumbas', subclass: 'besouro_ladrao', label: 'Besouro Saqueador 2', hpScale: 0.85, damageScale: 0.85 },
              { family: 'esgotos_catacumbas', subclass: 'familiar', label: 'Familiar Vigia', hpScale: 0.85, damageScale: 0.85 },
            ]
          : [
              { family: 'campos_prontera', subclass: 'poring', label: 'Poring Saqueador 1', hpScale: 0.9, damageScale: 0.85 },
              { family: 'campos_prontera', subclass: 'lunatico', label: 'Lunático Batedor', hpScale: 0.9, damageScale: 0.88 },
              { family: 'campos_prontera', subclass: 'chonchon', label: 'ChonChon Ligeiro', hpScale: 0.85, damageScale: 0.88 },
            ],
      },
    },
    {
      id: 'contract_sabotage',
      kind: 'sabotage',
      title: 'Sabotagem: Ataque Cirúrgico',
      subtitle: 'Destruir 2 ninhadas/cristais em 5 rodadas e recuar',
      description:
        'Destrua 2 alvos de suprimento inimigos em até 5 rodadas e evacue pela Zona Segura antes que reforços cerquem o grupo. Favorece times pequenos e rápidos.',
      rewardSummary: 'Enfraquece o Chefe do Ato 1 (-15% PV do Chefe e -1 escolta) + Ouro & Fragmentos',
      unlockedAtNode: 2,
      minDeployed: 1,
      maxDeployed: 6,
      completed: false,
      sabotageBossHpPenaltyPct: 15,
      sabotageEscortReduction: 1,
      arenaCard: {
        id: 'act1_contract_sabotage',
        districtId: isSewers ? 'cavern_depths' : 'wind_forest',
        indexInDistrict: 1,
        name: 'Contrato de Sabotagem — Ataque Cirúrgico',
        subtitle: 'Destrua 2 alvos críticos em até 5 rodadas e recue',
        description:
          'Atacar e destruir os 2 alvos de sabotagem (Ovos / Cristais) enfraquece diretamente a luta final do Ato 1. Reforços surgem pelas bordas.',
        mapSize: 12,
        weather: isSewers ? 'cave' : 'clear',
        layoutId: isSewers ? 'cavern_entry' : 'forest_canopy',
        primaryObjective: 'Destruir os 2 alvos de sabotagem em até 5 rodadas.',
        secondaryChallengeId: 'speed_5_rounds',
        secondaryChallengeLabel: 'Concluir sabotagem dentro do limite de 5 rodadas.',
        secondaryGoldBonus: 30,
        guaranteedGold: 45,
        guaranteedLootSlots: 1,
        enemies: isSewers
          ? [
              { family: 'esgotos_catacumbas', subclass: 'besouro_ladrao', label: 'Patrulha Besouro 1', hpScale: 0.82, damageScale: 0.85 },
              { family: 'esgotos_catacumbas', subclass: 'poporing', label: 'Poporing Sentinela', hpScale: 0.82, damageScale: 0.85 },
            ]
          : [
              { family: 'floresta_pantano', subclass: 'salgueiro', label: 'Salgueiro Vigia', hpScale: 0.85, damageScale: 0.85 },
              { family: 'floresta_pantano', subclass: 'zangao', label: 'Zangão Patrulheiro', hpScale: 0.82, damageScale: 0.85 },
            ],
      },
    },
    {
      id: 'contract_escort',
      kind: 'escort',
      title: 'Escolta: Emissários de Prontera',
      subtitle: 'Proteja 2 NPCs IA (2 blocos/turno) até a zona de destino',
      description:
        'Dois emissários da Corte caminham 2 caselas por turno em direção à Zona Segura. Abra caminho e proteja ambos para recompensa máxima (falha se os 2 morrerem).',
      rewardSummary: '2 vivos: +85 Ouro + 3 Fragmentos + Capacete · 1 vivo: +45 Ouro + 1 Fragmento',
      unlockedAtNode: 4,
      minDeployed: 1,
      maxDeployed: 6,
      completed: false,
      arenaCard: {
        id: 'act1_contract_escort',
        districtId: 'wind_forest',
        indexInDistrict: 2,
        name: 'Contrato de Escolta — Emissários de Prontera',
        subtitle: 'Mantenha os 2 emissários vivos até o ponto de destino',
        description:
          'Os 2 emissários avançam automaticamente 2 caselas rumo à Zona Segura no final de cada rodada. Empurre ameaças e bloqueie emboscadas.',
        mapSize: 12,
        weather: 'clear',
        layoutId: 'forest_glade',
        primaryObjective: 'Escortar ao menos 1 Emissário até a Zona Segura.',
        secondaryChallengeId: 'no_deaths',
        secondaryChallengeLabel: 'Escortar ambos os emissários vivos sem baixas.',
        secondaryGoldBonus: 35,
        guaranteedGold: 50,
        guaranteedLootSlots: 1,
        enemies: [
          { family: 'floresta_pantano', subclass: 'sapo_rodda', label: 'Sapo de Rodda Emboscador', hpScale: 0.88, damageScale: 0.88 },
          { family: 'floresta_pantano', subclass: 'jiboia', label: 'Jiboia da Estrada', hpScale: 0.84, damageScale: 0.86 },
          { family: 'campos_prontera', subclass: 'rocker', label: 'Rocker Saqueador', hpScale: 0.85, damageScale: 0.85 },
        ],
      },
    },
    {
      id: 'contract_rescue',
      kind: 'rescue',
      title: 'Resgate: Batedor Aprisionado',
      subtitle: 'Rompa a guarnição, liberte o cativo e proteja-o até a saída',
      description:
        'Um batedor de Prontera está trancado atrás de uma guarnição concentrada em 3 camadas na metade inimiga do terreno. Os guardas permanecem em vigília até o esquadrão cruzar a linha de alerta (ou atacar a guarnição). Chegue a 1 casela para libertá-lo: após o resgate ele ganha turno próprio (5 casas/turno), torna-se alvejável e precisa ser protegido até a Zona Segura.',
      rewardSummary: '+75 Ouro + 2 Fragmentos + 1 Peça de Equipamento (Capacete/Arma) + XP',
      unlockedAtNode: 4,
      minDeployed: 1,
      maxDeployed: 6,
      completed: false,
      arenaCard: {
        id: 'act1_contract_rescue',
        districtId: isSewers ? 'cavern_depths' : 'snow_peaks',
        indexInDistrict: 3,
        name: 'Contrato de Resgate — Fortaleza dos Carcereiros',
        subtitle: 'Aproxime-se sem acionar o alarme, rompa a guarda e proteja a fuga do batedor',
        description:
          'A guarnição está agrupada na metade inimiga e só entra em alerta quando um herói cruza a metade do terreno (ou ataca um guarda). Chegue a 1 casela do Batedor Cativo para libertá-lo: após resgatado, ele anda 5 casas por turno rumo à Zona Segura e é focado pelos monstros se ninguém interceptar o caminho.',
        mapSize: 14,
        weather: isSewers ? 'cave' : 'clear',
        layoutId: 'rescue_stronghold',
        primaryObjective: 'Cruzar o perímetro de alerta, romper a guarda, libertar o Batedor e extraí-lo à Zona Segura.',
        secondaryChallengeId: 'no_deaths',
        secondaryChallengeLabel: 'Completar resgate sem perder nenhum herói.',
        secondaryGoldBonus: 30,
        guaranteedGold: 65,
        guaranteedLootSlots: 1,
        enemies: isSewers
          ? [
              { family: 'esgotos_catacumbas', subclass: 'esqueleto_bestiario', label: 'Esqueleto da Barricada', hpScale: 0.84, damageScale: 0.78, footprintSize: 1 },
              { family: 'esgotos_catacumbas', subclass: 'besouro_ladrao_femea', label: 'Besouro Fêmea do Flanco', hpScale: 0.85, damageScale: 0.82 },
              { family: 'esgotos_catacumbas', subclass: 'familiar', label: 'Familiar da Guarita Norte', hpScale: 0.82, damageScale: 0.82 },
              { family: 'esgotos_catacumbas', subclass: 'besouro_ladrao', label: 'Besouro-Ladrão da Guarita Sul', hpScale: 0.85, damageScale: 0.82 },
              { family: 'esgotos_catacumbas', subclass: 'besouro_ladrao_femea', label: 'Carcereira da Ninhada', hpScale: 0.9, damageScale: 0.84 },
            ]
          : [
              { family: 'floresta_pantano', subclass: 'salgueiro', label: 'Salgueiro da Barricada', hpScale: 0.86, damageScale: 0.82, footprintSize: 1 },
              { family: 'floresta_pantano', subclass: 'sapo_rodda', label: 'Sapo de Rodda do Flanco', hpScale: 0.84, damageScale: 0.82 },
              { family: 'campos_prontera', subclass: 'mandragora', label: 'Mandrágora da Guarita Norte', hpScale: 0.84, damageScale: 0.82 },
              { family: 'floresta_pantano', subclass: 'zangao', label: 'Zangão da Guarita Sul', hpScale: 0.82, damageScale: 0.8 },
              { family: 'campos_prontera', subclass: 'rocker', label: 'Rocker Carcereiro da Cela', hpScale: 0.9, damageScale: 0.84 },
            ],
      },
    },
    {
      id: 'contract_work',
      kind: 'work',
      title: 'Contrato de Trabalho: Expedição de Suprimentos',
      subtitle: 'Envie 1 reserva fora do Ato inteiro · Retorna no Checkpoint',
      description:
        'Designe 1 herói da reserva para trabalhar nas rotas logísticas de Prontera durante o Ato. Ele fica indisponível em combate, mas retorna no Checkpoint do Ato 2 trazendo Ouro, Fragmentos (por Nível/FOR) e +80% do XP do Ato.',
      rewardSummary: 'Ouro + Fragmentos proporcionais ao Nível/FOR + 80% do XP do Ato (sem risco)',
      unlockedAtNode: 4,
      completed: false,
    },
    {
      id: 'contract_defense',
      kind: 'defense',
      title: 'Resistência: Última Barricada',
      subtitle: 'Defenda 2 caixas de suprimentos por 4 rodadas contra ondas',
      description:
        'Mantenha pelo menos 1 caixa de suprimentos de pé por 4 rodadas enquanto ondas inimigas atacam a barricada. Recompensa consumíveis avançados de alto valor e forte injeção de XP.',
      rewardSummary: '+1 Poção Sup. + 1 Erva Azul + 1 Óleo Elem. + 1 Perg. Barreira + 2 Frag. + XP',
      unlockedAtNode: 6,
      minDeployed: 1,
      maxDeployed: 6,
      completed: false,
      arenaCard: {
        id: 'act1_contract_defense',
        districtId: isSewers ? 'cavern_depths' : 'wind_forest',
        indexInDistrict: 4,
        name: 'Contrato de Resistência — Última Barricada',
        subtitle: 'Sobreviva 4 rodadas defendendo os suprimentos de Prontera',
        description:
          'Use cobertura e escudos para segurar as ondas por 4 rodadas mantendo ao menos 1 caixa intacta.',
        mapSize: 12,
        weather: isSewers ? 'cave' : 'storm',
        layoutId: isSewers ? 'cavern_deep' : 'forest_glade',
        primaryObjective: 'Defender as caixas de suprimentos por 4 rodadas.',
        secondaryChallengeId: 'no_deaths',
        secondaryChallengeLabel: 'Segurar a barricada sem baixas.',
        secondaryGoldBonus: 30,
        guaranteedGold: 50,
        guaranteedLootSlots: 1,
        enemies: [
          { family: 'floresta_pantano', subclass: 'esporo', label: 'Esporo Invasor 1', hpScale: 0.88, damageScale: 0.88 },
          { family: 'esgotos_catacumbas', subclass: 'zumbi', label: 'Zumbi da Barricada', hpScale: 0.88, damageScale: 0.88 },
          { family: 'floresta_pantano', subclass: 'rabo_de_verme', label: 'Rabo de Verme', hpScale: 0.86, damageScale: 0.86 },
        ],
      },
    },
    {
      id: 'contract_arena',
      kind: 'arena',
      title: 'Arena: Prova de Campeão',
      subtitle: 'Duelo em Arena Fechada contra Dupla de Elites (esquadrão livre)',
      description:
        'Escolha quantos heróis levar para enfrentar uma dupla de Elites em arena fechada. Teste puro de build, capacete e sinergias antes do Chefe do Ato 1.',
      rewardSummary: 'Peça garantida de Conjunto de Sinergia (Rara) + Salto forte de XP',
      unlockedAtNode: 6,
      minDeployed: 1,
      maxDeployed: 6,
      completed: false,
      arenaCard: {
        id: 'act1_contract_arena',
        districtId: 'volcanic_ridge',
        indexInDistrict: 5,
        name: 'Arena Fechada — Prova de Campeão',
        subtitle: 'Arena de Elites · Esquadrão livre',
        description:
          'Vença a dupla de Elites na arena fechada para receber uma peça garantida de Conjunto de Sinergia e grande bônus de XP.',
        mapSize: 10,
        weather: 'clear',
        layoutId: 'volcanic_rim',
        primaryObjective: 'Derrotar a Dupla de Elites na Arena.',
        secondaryChallengeId: 'no_deaths',
        secondaryChallengeLabel: 'Vencer o duelo sem nenhum herói cair.',
        secondaryGoldBonus: 40,
        guaranteedGold: 65,
        guaranteedLootSlots: 1,
        enemies: [
          { family: 'floresta_pantano', subclass: 'besouro_chifre', label: 'Besouro-Chifre [Campeão]', hpScale: 1.05, damageScale: 0.94, rdBonus: 1 },
          { family: 'deserto_savana', subclass: 'pecopeco', label: 'PecoPeco [Elite]', hpScale: 0.98, damageScale: 0.92 },
        ],
      },
    },
  ];
}

export function buildAct1CampaignNodes(
  seed: number,
  route: Act1RouteBranch | null,
): CampaignNodeState[] {
  const isSewers = route === 'prontera_sewers';
  const routeLabel =
    route === null
      ? 'A definir no Nó 2 (Campos/Bosque ou Esgotos)'
      : isSewers
        ? 'Esgotos de Prontera'
        : 'Campos & Bosque de Prontera';

  const node1Arena: ArenaMissionCard = {
    id: 'act1_node_1',
    districtId: 'snow_peaks',
    indexInDistrict: 0,
    name: 'Nó 1 · Arredores dos Portões de Prontera',
    subtitle: 'Combate Introdutório · Nv 1–3',
    description:
      'Criaturas inquietas avançam contra as caravanas de expansão nos portões de Prontera. Primeiro contato com recuperação parcial (30% PV / 60% PM) e raio de visão de 6 caselas.',
    mapSize: 12,
    weather: 'clear',
    layoutId: 'forest_edge',
    primaryObjective: 'Limpar os arredores dos portões de Prontera.',
    secondaryChallengeId: 'no_deaths',
    secondaryChallengeLabel: 'Vencer sem nenhum herói cair a 0 PV.',
    secondaryGoldBonus: 20,
    guaranteedGold: 38,
    guaranteedLootSlots: 1,
    enemies: [
      { family: 'campos_prontera', subclass: 'poring', label: 'Poring 1', hpScale: 0.9, damageScale: 0.88 },
      { family: 'campos_prontera', subclass: 'fabre', label: 'Fabre 1', hpScale: 0.9, damageScale: 0.88 },
      { family: 'campos_prontera', subclass: 'lunatico', label: 'Lunático Territorial', hpScale: 0.95, damageScale: 0.9 },
    ],
  };

  const node3Arena: ArenaMissionCard = isSewers
    ? {
        id: 'act1_node_3_sewers',
        districtId: 'cavern_depths',
        indexInDistrict: 1,
        name: 'Nó 3 · Galerias Úmidas & Ninhadas',
        subtitle: 'Combate Intermediário · Esgotos de Prontera (Nv 4–7)',
        description:
          'Ovos de Besouro-Ladrão e Poporings bloqueiam os dutos principais. Quebre os ovos antes que eclodam e proteja heróis exaustos.',
        mapSize: 12,
        weather: 'cave',
        layoutId: 'cavern_entry',
        primaryObjective: 'Expurgar a ninhada dos Esgotos de Prontera.',
        secondaryChallengeId: 'speed_5_rounds',
        secondaryChallengeLabel: 'Concluir em até 5 rodadas.',
        secondaryGoldBonus: 25,
        guaranteedGold: 48,
        guaranteedLootSlots: 1,
        enemies: [
          { family: 'esgotos_catacumbas', subclass: 'besouro_ladrao', label: 'Besouro-Ladrão 1', hpScale: 0.94, damageScale: 0.92 },
          { family: 'esgotos_catacumbas', subclass: 'ovo_besouro_ladrao', label: 'Ovo de Besouro', hpScale: 0.9, damageScale: 0.9 },
          { family: 'esgotos_catacumbas', subclass: 'familiar', label: 'Familiar das Galerias', hpScale: 0.92, damageScale: 0.9 },
          { family: 'esgotos_catacumbas', subclass: 'poporing', label: 'Poporing Corrosivo', hpScale: 0.88, damageScale: 0.88 },
        ],
      }
    : {
        id: 'act1_node_3_woods',
        districtId: 'wind_forest',
        indexInDistrict: 1,
        name: 'Nó 3 · Clareira dos Casulos & Raízes',
        subtitle: 'Combate Intermediário · Campos & Bosque (Nv 4–7)',
        description:
          'Pupas prestes a liberar Creamys e Sapos de Rodda cercam a clareira. Controle o terreno antes que a metamorfose vire a batalha.',
        mapSize: 12,
        weather: 'clear',
        layoutId: 'forest_canopy',
        primaryObjective: 'Eliminar as ameaças e casulos da clareira.',
        secondaryChallengeId: 'speed_5_rounds',
        secondaryChallengeLabel: 'Concluir em até 5 rodadas.',
        secondaryGoldBonus: 25,
        guaranteedGold: 48,
        guaranteedLootSlots: 1,
        enemies: [
          { family: 'floresta_pantano', subclass: 'salgueiro', label: 'Salgueiro Vigia', hpScale: 0.95, damageScale: 0.92 },
          { family: 'campos_prontera', subclass: 'pupa', label: 'Pupa Suspensa', hpScale: 0.95, damageScale: 0.9 },
          { family: 'floresta_pantano', subclass: 'sapo_rodda', label: 'Sapo de Rodda', hpScale: 0.94, damageScale: 0.92 },
          { family: 'campos_prontera', subclass: 'rocker', label: 'Rocker do Bosque', hpScale: 0.92, damageScale: 0.9 },
        ],
      };

  const node5Arena: ArenaMissionCard = isSewers
    ? {
        id: 'act1_node_5_sewers',
        districtId: 'cavern_depths',
        indexInDistrict: 2,
        name: 'Nó 5 · Fossas Contaminadas',
        subtitle: 'Ameaça Tática · Esgotos de Prontera (Nv 7–10)',
        description:
          'Zumbis necróticos e Esporos Venenosos guardam o acesso ao núcleo dos esgotos. Rumores sobre Glastheim surgem em cartas de mercadores mortos.',
        mapSize: 14,
        weather: 'cave',
        layoutId: 'cavern_deep',
        primaryObjective: 'Romper a linha de mortos-vivos e esporos tóxicos.',
        secondaryChallengeId: 'no_deaths',
        secondaryChallengeLabel: 'Vencer sem nenhum herói abatido.',
        secondaryGoldBonus: 35,
        guaranteedGold: 62,
        guaranteedLootSlots: 1,
        enemies: [
          { family: 'esgotos_catacumbas', subclass: 'zumbi', label: 'Zumbi Putrefato 1', hpScale: 0.92, damageScale: 0.92 },
          { family: 'esgotos_catacumbas', subclass: 'esporo_venenoso', label: 'Esporo Venenoso 1', hpScale: 0.9, damageScale: 0.9 },
          { family: 'esgotos_catacumbas', subclass: 'esqueleto_bestiario', label: 'Esqueleto Armado', hpScale: 0.95, damageScale: 0.92 },
          { family: 'esgotos_catacumbas', subclass: 'poporing', label: 'Poporing Ácido', hpScale: 0.92, damageScale: 0.9 },
        ],
      }
    : {
        id: 'act1_node_5_woods',
        districtId: 'wind_forest',
        indexInDistrict: 2,
        name: 'Nó 5 · Pântano das Mandrágoras & Jiboias',
        subtitle: 'Ameaça Tática · Bosque de Payon (Nv 7–10)',
        description:
          'Mandrágoras enraizadas chicoteiam à distância enquanto Jiboias e Rabos de Verme reagem a qualquer conjuração mágica.',
        mapSize: 14,
        weather: 'storm',
        layoutId: 'forest_glade',
        primaryObjective: 'Derrotar os emboscadores do pântano.',
        secondaryChallengeId: 'no_deaths',
        secondaryChallengeLabel: 'Vencer sem nenhum herói abatido.',
        secondaryGoldBonus: 35,
        guaranteedGold: 62,
        guaranteedLootSlots: 1,
        enemies: [
          { family: 'campos_prontera', subclass: 'mandragora', label: 'Mandrágora Sentinela', hpScale: 0.94, damageScale: 0.9 },
          { family: 'floresta_pantano', subclass: 'jiboia', label: 'Jiboia Territorial', hpScale: 0.92, damageScale: 0.92 },
          { family: 'floresta_pantano', subclass: 'rabo_de_verme', label: 'Rabo de Verme Reativo', hpScale: 0.92, damageScale: 0.9 },
          { family: 'floresta_pantano', subclass: 'esporo', label: 'Esporo Saltador', hpScale: 0.92, damageScale: 0.9 },
        ],
      };

  const node6Arena: ArenaMissionCard = isSewers
    ? {
        id: 'act1_node_6_sewers',
        districtId: 'cavern_depths',
        indexInDistrict: 3,
        name: 'Nó 6 · Guarda da Matriarca (Elite)',
        subtitle: 'Pré-Chefe & Última Parada · Esgotos',
        description:
          'Besouros-Ladrões Fêmeas e um Zumbi Encouraçado protegem a câmara da Matriarca. Um batedor ferido pode ser resgatado após a vitória.',
        mapSize: 14,
        weather: 'cave',
        layoutId: 'cavern_mine',
        primaryObjective: 'Vencer a guarda de Elite dos Esgotos.',
        secondaryChallengeId: 'speed_6_rounds',
        secondaryChallengeLabel: 'Romper a guarda de Elite em até 6 rodadas.',
        secondaryGoldBonus: 40,
        guaranteedGold: 74,
        guaranteedLootSlots: 2,
        rescueHeroReward: true,
        enemies: [
          { family: 'esgotos_catacumbas', subclass: 'besouro_ladrao_femea', label: 'Besouro Fêmea [Elite]', hpScale: 2.35, damageScale: 0.96, rdBonus: 1 },
          { family: 'esgotos_catacumbas', subclass: 'zumbi', label: 'Zumbi Guardião [Elite]', hpScale: 1.4, damageScale: 0.94, rdBonus: 1 },
          { family: 'esgotos_catacumbas', subclass: 'esporo_venenoso', label: 'Esporo Venenoso', hpScale: 0.92, damageScale: 0.92 },
          { family: 'esgotos_catacumbas', subclass: 'poporing', label: 'Poporing Alfa', hpScale: 0.92, damageScale: 0.9 },
        ],
      }
    : {
        id: 'act1_node_6_woods',
        districtId: 'wind_forest',
        indexInDistrict: 3,
        name: 'Nó 6 · Bastião das Raízes (Elite)',
        subtitle: 'Pré-Chefe & Última Parada · Bosque de Payon',
        description:
          'Um Besouro-Chifre couraçado e um Creamy ilusório guardam o santuário do Salgueiro Ancião. Vitória abre oportunidade de recrutar reforço.',
        mapSize: 14,
        weather: 'clear',
        layoutId: 'forest_glade',
        primaryObjective: 'Derrotar os guardiões de Elite do bosque.',
        secondaryChallengeId: 'speed_6_rounds',
        secondaryChallengeLabel: 'Derrotar a elite em até 6 rodadas.',
        secondaryGoldBonus: 40,
        guaranteedGold: 74,
        guaranteedLootSlots: 2,
        rescueHeroReward: true,
        enemies: [
          { family: 'floresta_pantano', subclass: 'besouro_chifre', label: 'Besouro-Chifre [Elite]', hpScale: 1.02, damageScale: 0.96, rdBonus: 0 },
          { family: 'campos_prontera', subclass: 'creamy', label: 'Creamy Ilusória [Elite]', hpScale: 1.55, damageScale: 0.94 },
          { family: 'floresta_pantano', subclass: 'esporo', label: 'Esporo Guardião', hpScale: 0.94, damageScale: 0.9 },
          { family: 'campos_prontera', subclass: 'yoyo', label: 'Yoyo Ardiloso', hpScale: 0.92, damageScale: 0.92 },
        ],
      };

  const node7BossArena: ArenaMissionCard = isSewers
    ? {
        id: 'act1_node_7_boss_sewers',
        districtId: 'cavern_depths',
        indexInDistrict: 4,
        name: 'Nó 7 · Chefe do Ato 1: Matriarca dos Esgotos',
        subtitle: 'Clímax da Expansão de Prontera · Infestação Subterrânea',
        description:
          'A colossai Matriarca dos Esgotos comanda Besouros-Ladrões e Esporos Venenosos sob Prontera. Derrote-a para selar os dutos e destravar o Checkpoint do Ato 2 (Glastheim)!',
        mapSize: 14,
        weather: 'cave',
        layoutId: 'cavern_boss',
        primaryObjective: 'Derrotar a Matriarca dos Esgotos e concluir o Ato 1!',
        secondaryChallengeId: 'no_deaths',
        secondaryChallengeLabel: 'Derrotar o Chefe do Ato 1 sem nenhuma baixa.',
        secondaryGoldBonus: 70,
        guaranteedGold: 115,
        guaranteedLootSlots: 2,
        isBossArena: true,
        enemies: [
          {
            family: 'esgotos_catacumbas',
            subclass: 'besouro_ladrao_femea',
            label: 'Matriarca dos Esgotos',
            isBoss: true,
            hpScale: 3.3,
            damageScale: 1.05,
            rdBonus: 2,
            forcedPos: { x: 10, z: 7 },
          },
          { family: 'esgotos_catacumbas', subclass: 'esporo_venenoso', label: 'Esporo Venenoso 1', hpScale: 0.92, damageScale: 0.9 },
          { family: 'esgotos_catacumbas', subclass: 'zumbi', label: 'Guarda Necrótico', hpScale: 0.94, damageScale: 0.92 },
          { family: 'esgotos_catacumbas', subclass: 'poporing', label: 'Poporing Tóxico', hpScale: 0.9, damageScale: 0.88 },
        ],
      }
    : {
        id: 'act1_node_7_boss_woods',
        districtId: 'wind_forest',
        indexInDistrict: 4,
        name: 'Nó 7 · Chefe do Ato 1: Salgueiro Ancião',
        subtitle: 'Clímax da Expansão de Prontera · Coração do Bosque',
        description:
          'O ancestral Salgueiro Ancião incendeia o bosque com Bolas de Fogo, raízes aprisionadoras e Sifão de Mana. Vença-o para garantir a expansão de Prontera e gravar o Checkpoint do Ato 2 (Glastheim)!',
        mapSize: 14,
        weather: 'clear',
        layoutId: 'forest_boss',
        primaryObjective: 'Derrotar o Salgueiro Ancião e concluir o Ato 1!',
        secondaryChallengeId: 'no_deaths',
        secondaryChallengeLabel: 'Derrotar o Salgueiro Ancião sem nenhuma baixa.',
        secondaryGoldBonus: 70,
        guaranteedGold: 115,
        guaranteedLootSlots: 2,
        isBossArena: true,
        enemies: [
          {
            family: 'floresta_pantano',
            subclass: 'salgueiro_anciao',
            label: 'Salgueiro Ancião',
            isBoss: true,
            hpScale: 1.02,
            damageScale: 1.05,
            rdBonus: 1,
            forcedPos: { x: 10, z: 7 },
          },
          { family: 'floresta_pantano', subclass: 'esporo_venenoso', label: 'Esporo Venenoso', hpScale: 0.9, damageScale: 0.9 },
          { family: 'floresta_pantano', subclass: 'rabo_de_verme', label: 'Rabo de Verme', hpScale: 0.92, damageScale: 0.9 },
          { family: 'campos_prontera', subclass: 'mandragora', label: 'Mandrágora Raiz', hpScale: 0.92, damageScale: 0.9 },
        ],
      };

  // Suppress unused warning on deterministic seed hook for future route variation
  void mulberry32(seed);

  const node2ArenaSewers: ArenaMissionCard = {
    id: 'act1_node2_sewers',
    districtId: 'cavern_depths',
    indexInDistrict: 1,
    name: 'Nó 2 · Entrada dos Esgotos de Prontera',
    subtitle: 'Rota Revelada: Esgotos de Prontera (Nv 2–4)',
    description:
      'A encruzilhada levou o esquadrão diretamente para as grades subterrâneas dos Esgotos. Limpe a patrulha inicial para avançar na rota.',
    mapSize: 12,
    weather: 'cave',
    layoutId: 'cavern_entry',
    primaryObjective: 'Derrotar a patrulha na entrada dos Esgotos.',
    secondaryChallengeId: 'no_deaths',
    secondaryChallengeLabel: 'Vencer sem nenhum herói cair em Exaustão.',
    secondaryGoldBonus: 20,
    guaranteedGold: 42,
    guaranteedLootSlots: 1,
    enemies: [
      { family: 'esgotos_catacumbas', subclass: 'besouro_ladrao', label: 'Besouro-Ladrão da Grade 1', hpScale: 0.82, damageScale: 0.85 },
      { family: 'esgotos_catacumbas', subclass: 'besouro_ladrao', label: 'Besouro-Ladrão da Grade 2', hpScale: 0.82, damageScale: 0.85 },
      { family: 'esgotos_catacumbas', subclass: 'familiar', label: 'Familiar das Galerias', hpScale: 0.85, damageScale: 0.86 },
      { family: 'esgotos_catacumbas', subclass: 'ovo_besouro_ladrao', label: 'Ovo de Besouro', hpScale: 0.8, damageScale: 0.8 },
    ],
  };

  const node2ArenaWoods: ArenaMissionCard = {
    id: 'act1_node2_woods',
    districtId: 'wind_forest',
    indexInDistrict: 1,
    name: 'Nó 2 · Orla do Bosque de Prontera',
    subtitle: 'Rota Revelada: Campos & Bosque de Prontera (Nv 2–4)',
    description:
      'A encruzilhada conduziu o grupo pelas trilhas densas do Bosque de Prontera. Enfrente a fauna local para abrir caminho na rota.',
    mapSize: 12,
    weather: 'clear',
    layoutId: 'forest_edge',
    primaryObjective: 'Derrotar as criaturas na orla do Bosque.',
    secondaryChallengeId: 'no_deaths',
    secondaryChallengeLabel: 'Vencer sem nenhum herói cair em Exaustão.',
    secondaryGoldBonus: 20,
    guaranteedGold: 42,
    guaranteedLootSlots: 1,
    enemies: [
      { family: 'campos_prontera', subclass: 'chonchon', label: 'Chonchon da Orla 1', hpScale: 0.82, damageScale: 0.85 },
      { family: 'floresta_pantano', subclass: 'sapo_rodda', label: 'Sapo de Rodda', hpScale: 0.84, damageScale: 0.85 },
      { family: 'floresta_pantano', subclass: 'salgueiro', label: 'Salgueiro Jovem', hpScale: 0.86, damageScale: 0.86 },
      { family: 'campos_prontera', subclass: 'fabre', label: 'Fabre da Trilha', hpScale: 0.8, damageScale: 0.82 },
    ],
  };

  const node2Arena = route === null ? undefined : isSewers ? node2ArenaSewers : node2ArenaWoods;

  return [
    {
      index: 0,
      id: 'node_0_base',
      title: 'Ponto 0 · Base de Prontera',
      subtitle: 'Checkpoint Inicial · Baú Espiritual & Herança',
      description:
        'Quartel-general da Guilda de Aventureiros. Organize heranças da geração anterior, ajuste mochilas e parta para o Nó 1.',
      kind: 'base',
      completed: true,
    },
    {
      index: 1,
      id: 'node_1_gates',
      title: 'Nó 1 · Arredores dos Portões',
      subtitle: 'Combate Introdutório (Nv 1–3)',
      description:
        'Primeiro teste real do esquadrão contra a fauna nos arredores da capital.',
      kind: 'combat',
      completed: false,
      arenaCard: node1Arena,
    },
    {
      index: 2,
      id: 'node_2_bifurcation',
      title:
        route === null
          ? 'Nó 2 · Encruzilhada Desconhecida'
          : isSewers
            ? 'Nó 2 · Entrada dos Esgotos'
            : 'Nó 2 · Orla do Bosque',
      subtitle:
        route === null
          ? 'Combate de Rota Aleatória (revelada no combate) · Libera Contratos 1'
          : `Combate de Rota (${routeLabel}) · Libera Contratos 1`,
      description:
        route === null
          ? 'A rota (Campos/Bosque ou Esgotos de Prontera) é sorteada aleatoriamente ao iniciar o combate — você só descobre em qual território caiu ao entrar na batalha! Vença para liberar os Contratos de Extração e Sabotagem.'
          : 'Confronto inicial da rota sorteada. Vença para abrir os Contratos de Extração e Sabotagem no Quadro da Guilda.',
      kind: 'combat',
      completed: false,
      arenaCard: node2Arena,
      unlockedContractId: 'contract_extraction',
    },
    {
      index: 3,
      id: 'node_3_mid',
      title: isSewers ? 'Nó 3 · Galerias Úmidas' : 'Nó 3 · Clareira dos Casulos',
      subtitle: 'Combate Intermediário (Nv 4–7)',
      description:
        'Pressão crescente de terreno e casulos. Heróis abatidos em combate vencido entram em Exaustão (1 PV) até receberem cura ou poção.',
      kind: 'combat',
      completed: false,
      arenaCard: node3Arena,
    },
    {
      index: 4,
      id: 'node_4_outpost',
      title: 'Nó 4 · Posto Avançado da Expansão',
      subtitle: 'Ferreiro (+2) · Mercador · 1 Recruta · Contratos 2',
      description:
        'Pare no posto avançado para forjar até +2, contratar mercenários temporários no mercador, recrutar até 1 novo membro permanente e liberar os Contratos de Escolta, Resgate e Trabalho.',
      kind: 'outpost',
      completed: false,
      recruitmentAvailable: true,
      recruited: false,
      unlockedContractId: 'contract_escort',
    },
    {
      index: 5,
      id: 'node_5_tactical',
      title: isSewers ? 'Nó 5 · Fossas Contaminadas' : 'Nó 5 · Pântano das Mandrágoras',
      subtitle: 'Ameaça Tática (Nv 7–10)',
      description:
        'Salas táticas de alto risco com composição fixa de inimigos — escolha livremente quantos heróis levar. Pistas sobre Glastheim e a Rekenber surgem nos espólios.',
      kind: 'combat',
      completed: false,
      arenaCard: node5Arena,
    },
    {
      index: 6,
      id: 'node_6_elite',
      title: isSewers ? 'Nó 6 · Guarda da Matriarca' : 'Nó 6 · Bastião das Raízes',
      subtitle: 'Pré-Chefe / Elite · Resgate de Reforço · Contratos 3',
      description:
        'Enfrentamento de Elite que abre a chance de expandir até 6 heróis e libera os Contratos de Resistência e Prova de Campeão.',
      kind: 'elite',
      completed: false,
      arenaCard: node6Arena,
      unlockedContractId: 'contract_arena',
    },
    {
      index: 7,
      id: 'node_7_boss',
      title: isSewers
        ? 'Nó 7 · Chefe: Matriarca dos Esgotos'
        : 'Nó 7 · Chefe: Salgueiro Ancião',
      subtitle: 'Clímax do Ato 1 · Grava Checkpoint do Ato 2 (Glastheim)',
      description:
        'Confronto decisivo do Ato 1. Ao vencer, a companhia retorna a Prontera com acesso ao Baú Espiritual e o Checkpoint do Ato 2 (Glastheim) gravado.',
      kind: 'boss',
      completed: false,
      arenaCard: node7BossArena,
    },
  ];
}

// ============================================================================
// ACT 1 INTERACTIVE ROAD LORE EVENTS (Bridge to Acts 2, 3 & 4 + Recruit Event 1)
// ============================================================================

export const ACT1_ROAD_EVENTS: RoadEventDefinition[] = [
  {
    id: 'road_evt_geffen_scout',
    triggerAfterNode: 1,
    title: 'Batedor Sobrevivente & Rumores de Geffen',
    subtitle: 'Evento de Caminho · Após Nó 1 · Ponte para o Ato 2',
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
    triggerAfterNode: 3,
    title: 'Caravana da Corporação Rekenber',
    subtitle: 'Evento de Caminho · Após Nó 3 · Ponte para o Ato 3',
    narrative:
      'Uma escolta discreta ostentando o brasão prateado da Corporação Rekenber (República de Schwaltzwald) cruza o entroncamento comprando amostras biológicas e fragmentos estranhos das criaturas locais. Um emissário propõe uma troca rápida antes de seguir rumo ao norte.',
    clue: {
      id: 'clue_rekenber_interest',
      title: 'Interesse Oculto da Rekenber',
      regionTag: 'Rekenber',
      summary:
        'Agentes da Corporação Rekenber de Lighthalzen estão coletando amostras orgânicas ao redor de Prontera sob sigilo — muito além de simples comércio.',
      unlockedAtNode: 3,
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
    triggerAfterNode: 5,
    title: 'Crônicas de Morroc & O Selo de Thanatos',
    subtitle: 'Evento de Caminho · Após Nó 5 · Ponte para o Ato 4',
    narrative:
      'Num santuário antigo erguido cem anos após a batalha de Thanatos contra Morroc, um eremita alerta que tremores vindos do Deserto de Sograt ecoam sob as raízes e galerias de Prontera. Antes de enfrentar a guarda de Elite, ele oferece sua bênção ou relíquias de proteção.',
    clue: {
      id: 'clue_morroc_seal',
      title: 'Rachaduras no Selo de Morroc',
      regionTag: 'Morroc',
      summary:
        'Cem anos após Thanatos aprisionar o demônio Morroc sob o deserto, sinais subterrâneos sugerem que o selo ancestral começou a perder força.',
      unlockedAtNode: 5,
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
// ACT 1 MINI-ACT ("Expedição Relâmpago" — 2 Short Stages, 3–4 min each)
// ============================================================================

export function buildAct1MiniActArenas(route: Act1RouteBranch | null): {
  stage1: ArenaMissionCard;
  stage2: ArenaMissionCard;
} {
  const isSewers = route === 'prontera_sewers';

  const stage1: ArenaMissionCard = isSewers
    ? {
        id: 'act1_mini_act_stage_1_sewers',
        districtId: 'cavern_depths',
        indexInDistrict: 6,
        name: 'Mini-Ato (Etapa 1/2) · Túnel Relâmpago',
        subtitle: 'Combate Curto de Vanguarda · Esgotos de Prontera',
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
          { family: 'esgotos_catacumbas', subclass: 'poporing', label: 'Poporing Batedor', hpScale: 0.88, damageScale: 0.88 },
        ],
      }
    : {
        id: 'act1_mini_act_stage_1_woods',
        districtId: 'wind_forest',
        indexInDistrict: 6,
        name: 'Mini-Ato (Etapa 1/2) · Trilha Relâmpago',
        subtitle: 'Combate Curto de Vanguarda · Bosque de Payon',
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

  const stage2: ArenaMissionCard = isSewers
    ? {
        id: 'act1_mini_act_stage_2_sewers',
        districtId: 'cavern_depths',
        indexInDistrict: 7,
        name: 'Mini-Ato (Etapa 2/2) · Executor Esqueleto',
        subtitle: 'Mini-Chefe Rápido · Peça Rara/Conjunto Garantida',
        description:
          'O implacável Executor Esqueleto guarda um alçapão de relíquias nos esgotos. Vença-o para garantir uma Peça Rara de Conjunto, Fragmentos de Forja e XP extra!',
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

