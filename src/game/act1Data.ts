import {
  ArenaMissionCard,
  DistrictEventDefinition,
  DistrictId,
  DistrictStageNode,
  DistrictState,
} from './types';

export const DISTRICT_ORDER: DistrictId[] = [
  'cavern_depths',
  'snow_peaks',
  'volcanic_ridge',
  'wind_forest',
];

export const MAX_DISTRICT_THREAT = 6;
export const STAGES_PER_DISTRICT = 10;
export const TOTAL_ACT1_COMBATS = 24;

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

export const BIOME_EVENTS: Record<string, DistrictEventDefinition> = {
  cavern_crystal_vein: {
    id: 'cavern_crystal_vein',
    districtId: 'cavern_depths',
    title: 'Veio de Cristal Telúrico',
    narrative:
      'Entre galerias estreitas, um veio de minério reluz sob tochas antigas. A rocha ameaça ceder se for extraída sem precisão.',
    choices: [
      {
        id: 'mine_carefully',
        label: 'Extrair com Precisão (Teste DEX DC 12)',
        description:
          'Sucesso: +45 Ouro e +1 Poção de Cura. Falha: Desmoronamento causa 12 de dano em todos os heróis e rende +15 Ouro.',
        attrCheck: 'DEX',
        dc: 12,
        rewardKind: 'gold_and_risk',
        goldAmount: 45,
        hpCost: 12,
      },
      {
        id: 'absorb_earth_rune',
        label: 'Canalizar Runa da Rocha (Teste INT DC 11)',
        description:
          'Sucesso: Encanta a armadura do líder com Terra (ou concede 1 Tomo aleatório se já encantada). Falha: +1 Antídoto Purificador.',
        attrCheck: 'INT',
        dc: 11,
        rewardKind: 'imbue_armor',
      },
      {
        id: 'safe_passage',
        label: 'Contornar o Túnel em Segurança',
        description: 'Evita qualquer risco e coleta +20 Ouro nos destroços.',
        rewardKind: 'gold',
        goldAmount: 20,
      },
    ],
  },
  cavern_subterranean_spring: {
    id: 'cavern_subterranean_spring',
    districtId: 'cavern_depths',
    title: 'Nascente Subterrânea Mineral',
    narrative:
      'Uma fonte cristalina brota entre estalagmites antigas, cercada por ervas medicinais e velhos baús de mineradores.',
    choices: [
      {
        id: 'drink_spring',
        label: 'Descansar junto à Fonte',
        description: 'Restaura +40% PV de toda a reserva e remove Exaustão de um ferido.',
        rewardKind: 'heal_all',
      },
      {
        id: 'salvage_crates',
        label: 'Forçar Baú de Ferro Enferrujado (Teste FOR DC 12)',
        description:
          'Sucesso: +1 Tomo de Proficiência e +25 Ouro. Falha: +15 Ouro apenas.',
        attrCheck: 'FOR',
        dc: 12,
        rewardKind: 'tome',
        goldAmount: 25,
      },
    ],
  },

  snow_frozen_caravan: {
    id: 'snow_frozen_caravan',
    districtId: 'snow_peaks',
    title: 'Caravana Congelada na Encosta',
    narrative:
      'Sob o uivo da nevasca, uma caravana mercante ficou presa no gelo vivo. Suprimentos e peles térmicas ainda resistem dentro da carroça.',
    choices: [
      {
        id: 'pry_ice_chest',
        label: 'Romper o Gelo com Força Bruta (Teste FOR DC 12)',
        description:
          'Sucesso: +50 Ouro e +1 Poção. Falha: Frio intenso causa 12 de dano em todos os heróis, rendendo +20 Ouro.',
        attrCheck: 'FOR',
        dc: 12,
        rewardKind: 'gold_and_risk',
        goldAmount: 50,
        hpCost: 12,
      },
      {
        id: 'frost_ward_armor',
        label: 'Aplicar Óleo Glacial na Armadura (Teste INT DC 11)',
        description:
          'Sucesso: Encanta a armadura do líder com Água (+resistência elemental). Falha: +1 Poção de Cura.',
        attrCheck: 'INT',
        dc: 11,
        rewardKind: 'imbue_armor',
      },
      {
        id: 'gather_supplies',
        label: 'Recolher Suprimentos Rápidos',
        description: 'Garante +1 Poção de Cura e +1 Antídoto Purificador sem riscos.',
        rewardKind: 'potion',
      },
    ],
  },
  snow_ancestral_monolith: {
    id: 'snow_ancestral_monolith',
    districtId: 'snow_peaks',
    title: 'Monólito Rúnico dos Picos',
    narrative:
      'Inscrições antigas de caçadores da montanha pulsam em azul pálido contra o vento cortante.',
    choices: [
      {
        id: 'decipher_monolith',
        label: 'Decifrar Táticas de Caça (Teste INT DC 12)',
        description: 'Sucesso: Concede +1 Tomo de Proficiência. Falha: +20 Ouro.',
        attrCheck: 'INT',
        dc: 12,
        rewardKind: 'tome',
        goldAmount: 20,
      },
      {
        id: 'endure_blessing',
        label: 'Resistir ao Vento Ritual (Teste VIG DC 11)',
        description: 'Sucesso: Recupera +40% PV e PM de toda a reserva.',
        attrCheck: 'VIG',
        dc: 11,
        rewardKind: 'heal_all',
      },
    ],
  },

  volcanic_forge_shrine: {
    id: 'volcanic_forge_shrine',
    districtId: 'volcanic_ridge',
    title: 'Altar da Forja de Magma',
    narrative:
      'Bigornas vulcânicas abandonadas ainda guardam brasas vivas capazes de temperar aço com essência ígnea.',
    choices: [
      {
        id: 'temper_armor_fire',
        label: 'Temperar Armadura nas Brasas (Teste VIG DC 12)',
        description:
          'Sucesso: Encanta a armadura do líder com Fogo. Falha: Queimadura leve (-9 PV no grupo) mas concede +25 Ouro.',
        attrCheck: 'VIG',
        dc: 12,
        rewardKind: 'imbue_armor',
        goldAmount: 25,
        hpCost: 9,
      },
      {
        id: 'loot_obsidian',
        label: 'Coletar Fragmentos de Obsidiana (Teste AGI DC 11)',
        description:
          'Sucesso: +55 Ouro. Falha: Cinzas quentes causam 12 de dano e rendem +20 Ouro.',
        attrCheck: 'AGI',
        dc: 11,
        rewardKind: 'gold_and_risk',
        goldAmount: 55,
        hpCost: 12,
      },
      {
        id: 'quench_antidotes',
        label: 'Destilar Tônicos nas Fumarolas',
        description: 'Garante +2 Antídotos Purificadores para neutralizar Queimadura.',
        rewardKind: 'antidote',
      },
    ],
  },
  volcanic_war_stash: {
    id: 'volcanic_war_stash',
    districtId: 'volcanic_ridge',
    title: 'Arsenal Abandonado dos Orcs',
    narrative:
      'Caixotes de ferro marcados com brasões vulcânicos repousam atrás de uma fenda fumegante.',
    choices: [
      {
        id: 'study_war_scrolls',
        label: 'Estudar Pergaminhos de Combate',
        description: 'Concede +1 Tomo de Proficiência para evoluir o esquadrão.',
        rewardKind: 'tome',
      },
      {
        id: 'take_gold_pouch',
        label: 'Saque Rápido no Paiol',
        description: 'Ganha +35 Ouro imediatamente sem entrar na zona de calor.',
        rewardKind: 'gold',
        goldAmount: 35,
      },
    ],
  },

  forest_storm_totem: {
    id: 'forest_storm_totem',
    districtId: 'wind_forest',
    title: 'Totem da Tempestade Sussurrante',
    narrative:
      'Um totem de madeira viva canaliza correntes de vento entre galhos colossais, zunindo com relâmpagos distantes.',
    choices: [
      {
        id: 'attune_wind',
        label: 'Sintonizar Armadura ao Vendaval (Teste AGI DC 12)',
        description:
          'Sucesso: Encanta a armadura do líder com Vento. Falha: +20 Ouro.',
        attrCheck: 'AGI',
        dc: 12,
        rewardKind: 'imbue_armor',
        goldAmount: 20,
      },
      {
        id: 'scout_canopy',
        label: 'Escalar Copa para Mapear Emboscadas (Teste AGI DC 11)',
        description:
          'Sucesso: Concede +1 Tomo de Proficiência e +25 Ouro. Falha: +15 Ouro.',
        attrCheck: 'AGI',
        dc: 11,
        rewardKind: 'tome',
        goldAmount: 25,
      },
      {
        id: 'gather_herbs',
        label: 'Colher Ervas Anti-Veneno',
        description: 'Garante +1 Poção de Cura e +1 Antídoto Purificador.',
        rewardKind: 'potion',
      },
    ],
  },
  forest_ranger_cache: {
    id: 'forest_ranger_cache',
    districtId: 'wind_forest',
    title: 'Acampamento Oculto dos Patrulheiros',
    narrative:
      'Sob raízes cobertas de musgo, antigos batedores deixaram provisões e moedas escondidas da tempestade.',
    choices: [
      {
        id: 'rest_hollow',
        label: 'Refugiar-se sob as Raízes',
        description: 'Restaura +40% PV de toda a reserva e recupera fôlego.',
        rewardKind: 'heal_all',
      },
      {
        id: 'claim_bounty',
        label: 'Resgatar Saco de Moedas (Teste DEX DC 11)',
        description:
          'Sucesso: +45 Ouro. Falha: Armadilha de espinhos causa 9 de dano e rende +20 Ouro.',
        attrCheck: 'DEX',
        dc: 11,
        rewardKind: 'gold_and_risk',
        goldAmount: 45,
        hpCost: 9,
      },
    ],
  },
};

const BIOME_EVENT_IDS: Record<DistrictId, [string, string]> = {
  cavern_depths: ['cavern_crystal_vein', 'cavern_subterranean_spring'],
  snow_peaks: ['snow_frozen_caravan', 'snow_ancestral_monolith'],
  volcanic_ridge: ['volcanic_forge_shrine', 'volcanic_war_stash'],
  wind_forest: ['forest_storm_totem', 'forest_ranger_cache'],
};

function buildDistrictArenas(): Record<DistrictId, ArenaMissionCard[]> {
  return {
    cavern_depths: [
      {
        id: 'cavern_1',
        districtId: 'cavern_depths',
        indexInDistrict: 0,
        name: 'Galeria das Estalagmites',
        subtitle: 'Ameaça 1 · Caverna (-3 ESQ Geral)',
        description:
          'Corredores apertados de rocha reduzem a esquiva geral (-3 ESQ). Goblins Mineiros e Víboras guardam a entrada.',
        mapSize: 9,
        weather: 'cave',
        layoutId: 'cavern_entry',
        primaryObjective: 'Eliminar os batedores da galeria.',
        secondaryChallengeId: 'no_deaths',
        secondaryChallengeLabel: 'Nenhum herói aliado abatido durante a arena.',
        secondaryGoldBonus: 20,
        guaranteedGold: 30,
        guaranteedLootSlots: 1,
        enemies: [
          { family: 'goblin', subclass: 'goblin_mineiro', label: 'Goblin Mineiro' },
          { family: 'serpent', subclass: 'vibora_rochas', label: 'Víbora das Rochas' },
        ],
      },
      {
        id: 'cavern_2',
        districtId: 'cavern_depths',
        indexInDistrict: 1,
        name: 'Mina de Basalto & Veios',
        subtitle: 'Ameaça 2 · Constructos Telúricos',
        description:
          'Um Golem de Basalto bloqueia o estreito enquanto mineiros atacam entre pilares de pedra.',
        mapSize: 9,
        weather: 'cave',
        layoutId: 'cavern_mine',
        primaryObjective: 'Romper a formação rochosa dos invasores.',
        secondaryChallengeId: 'speed_5_rounds',
        secondaryChallengeLabel: 'Vencer o combate em até 5 rodadas.',
        secondaryGoldBonus: 25,
        guaranteedGold: 36,
        guaranteedLootSlots: 1,
        enemies: [
          { family: 'golem', subclass: 'golem_basalto', label: 'Golem de Basalto' },
          { family: 'goblin', subclass: 'goblin_mineiro', label: 'Goblin Mineiro' },
          { family: 'serpent', subclass: 'vibora_rochas', label: 'Víbora das Rochas' },
        ],
      },
      {
        id: 'cavern_3',
        districtId: 'cavern_depths',
        indexInDistrict: 2,
        name: 'Prisão do Abismo (Resgate)',
        subtitle: 'Ameaça 3 · Missão de Resgate',
        description:
          'Um mercenário sobrevivente foi encurralado por Esqueletos Guardiões e Goblins Emboscadores.',
        mapSize: 9,
        weather: 'cave',
        layoutId: 'cavern_mine',
        primaryObjective: 'Derrotar os carcereiros para recrutar um aliado.',
        secondaryChallengeId: 'no_deaths',
        secondaryChallengeLabel: 'Nenhum herói aliado abatido durante a arena.',
        secondaryGoldBonus: 30,
        rescueHeroReward: true,
        guaranteedGold: 42,
        guaranteedLootSlots: 1,
        enemies: [
          { family: 'skeleton', subclass: 'skeleton_guardiao', label: 'Esqueleto Guardião' },
          { family: 'goblin', subclass: 'goblin_emboscador', label: 'Goblin Emboscador' },
          { family: 'goblin', subclass: 'goblin_furtivo', label: 'Goblin Furtivo' },
        ],
      },
      {
        id: 'cavern_4',
        districtId: 'cavern_depths',
        indexInDistrict: 3,
        name: 'Salão do Granito Maciço',
        subtitle: 'Ameaça 4 · Arena 14×14 Subterrânea',
        description:
          'Grande câmara subterrânea com pilares de sustentação. Golens de Granito e Slimes Cáusticos protegem o núcleo.',
        mapSize: 14,
        weather: 'cave',
        layoutId: 'cavern_deep',
        primaryObjective: 'Quebrar a defesa de Granito e neutralizar o Slime.',
        secondaryChallengeId: 'pit_push_trigger',
        secondaryChallengeLabel: 'Empurrar ao menos 1 inimigo em um Fosso de Espinhos.',
        secondaryGoldBonus: 35,
        guaranteedGold: 50,
        guaranteedLootSlots: 2,
        enemies: [
          { family: 'golem', subclass: 'golem_granito', label: 'Golem de Granito' },
          { family: 'slime', subclass: 'slime_caustico', label: 'Slime Cáustico' },
          { family: 'serpent', subclass: 'vibora_rochas', label: 'Víbora das Rochas' },
        ],
      },
      {
        id: 'cavern_5',
        districtId: 'cavern_depths',
        indexInDistrict: 4,
        name: 'Fenda dos Túneis Profundos',
        subtitle: 'Ameaça 5 · Vanguarda da Caverna',
        description:
          'Mortos-vivos Sombrios reforçam o Golem de Granito antes da câmara do guardião.',
        mapSize: 14,
        weather: 'cave',
        layoutId: 'cavern_deep',
        primaryObjective: 'Eliminar a guarda mista da fenda.',
        secondaryChallengeId: 'speed_6_rounds',
        secondaryChallengeLabel: 'Vencer o combate em até 6 rodadas.',
        secondaryGoldBonus: 40,
        guaranteedGold: 58,
        guaranteedLootSlots: 2,
        enemies: [
          { family: 'golem', subclass: 'golem_granito', label: 'Golem de Granito' },
          { family: 'skeleton', subclass: 'skeleton_combatente', label: 'Esqueleto Combatente' },
          { family: 'skeleton', subclass: 'skeleton_arqueiro', label: 'Esqueleto Arqueiro' },
          { family: 'goblin', subclass: 'goblin_emboscador', label: 'Goblin Emboscador' },
        ],
      },
      {
        id: 'cavern_6',
        districtId: 'cavern_depths',
        indexInDistrict: 5,
        name: 'Câmara do Colosso de Obsidiana',
        subtitle: 'Ameaça 6 · Mini-Chefe das Profundezas',
        description:
          'O Colosso de Obsidiana e Terra esmaga o chão em 3×3 enquanto víboras e mineiros flanqueiam o grupo.',
        mapSize: 14,
        weather: 'cave',
        layoutId: 'cavern_boss',
        primaryObjective: 'Derrotar o Colosso de Obsidiana e conquistar as Cavernas!',
        secondaryChallengeId: 'no_deaths',
        secondaryChallengeLabel: 'Nenhum herói aliado abatido diante do Mini-Chefe.',
        secondaryGoldBonus: 65,
        guaranteedGold: 95,
        guaranteedLootSlots: 2,
        isBossArena: true,
        enemies: [
          {
            family: 'golem',
            subclass: 'chefe_caverna',
            label: 'Colosso de Obsidiana',
            isBoss: true,
            forcedPos: { x: 9, z: 7 },
          },
          { family: 'golem', subclass: 'golem_basalto', label: 'Sentinela de Basalto' },
          { family: 'serpent', subclass: 'vibora_rochas', label: 'Víbora da Câmara' },
          { family: 'goblin', subclass: 'goblin_mineiro', label: 'Goblin Capataz' },
        ],
      },
    ],

    snow_peaks: [
      {
        id: 'snow_1',
        districtId: 'snow_peaks',
        indexInDistrict: 0,
        name: 'Trilha da Geada Cortante',
        subtitle: 'Ameaça 1 · Nevasca (Passo 2×, -3 ESQ)',
        description:
          'Piso escorregadio e nevasca dobram o custo de passo terrestre. Lobos da Nevasca caçam ao lado de Nômades.',
        mapSize: 9,
        weather: 'blizzard',
        layoutId: 'snow_pass',
        primaryObjective: 'Sobreviver à patrulha da trilha congelada.',
        secondaryChallengeId: 'no_deaths',
        secondaryChallengeLabel: 'Nenhum herói aliado abatido durante a arena.',
        secondaryGoldBonus: 20,
        guaranteedGold: 30,
        guaranteedLootSlots: 1,
        enemies: [
          { family: 'wolf', subclass: 'lobo_nevasca', label: 'Lobo da Nevasca' },
          { family: 'nomad', subclass: 'nomade_geada', label: 'Nômade da Geada' },
        ],
      },
      {
        id: 'snow_2',
        districtId: 'snow_peaks',
        indexInDistrict: 1,
        name: 'Lago Congelado dos Ecos',
        subtitle: 'Ameaça 2 · Placas de Gelo & Viscosidade',
        description:
          'Placas de gelo derrubam quem falha em AGI, enquanto um Slime Criogênico drena velocidade e esquiva.',
        mapSize: 9,
        weather: 'blizzard',
        layoutId: 'snow_glacier',
        primaryObjective: 'Abater o Slime Criogênico e sua matilha.',
        secondaryChallengeId: 'speed_5_rounds',
        secondaryChallengeLabel: 'Vencer o combate em até 5 rodadas.',
        secondaryGoldBonus: 25,
        guaranteedGold: 36,
        guaranteedLootSlots: 1,
        enemies: [
          { family: 'slime', subclass: 'slime_criogenico', label: 'Slime Criogênico' },
          { family: 'wolf', subclass: 'lobo_nevasca', label: 'Lobo da Nevasca' },
          { family: 'nomad', subclass: 'nomade_geada', label: 'Nômade da Geada' },
        ],
      },
      {
        id: 'snow_3',
        districtId: 'snow_peaks',
        indexInDistrict: 2,
        name: 'Refúgio Soterrado (Resgate)',
        subtitle: 'Ameaça 3 · Missão de Resgate',
        description:
          'Um guerreiro perdido está cercado por Harpia Feiticeira e caçadores sob nevasca.',
        mapSize: 9,
        weather: 'blizzard',
        layoutId: 'snow_camp',
        primaryObjective: 'Eliminar os perseguidores e recrutar o aliado.',
        secondaryChallengeId: 'no_deaths',
        secondaryChallengeLabel: 'Nenhum herói aliado abatido durante a arena.',
        secondaryGoldBonus: 30,
        rescueHeroReward: true,
        guaranteedGold: 42,
        guaranteedLootSlots: 1,
        enemies: [
          { family: 'harpy_specter', subclass: 'harpia_vento_gelido', label: 'Harpia Feiticeira' },
          { family: 'wolf', subclass: 'lobo_cacador', label: 'Lobo Caçador' },
          { family: 'nomad', subclass: 'nomade_geada', label: 'Nômade Atirador' },
        ],
      },
      {
        id: 'snow_4',
        districtId: 'snow_peaks',
        indexInDistrict: 3,
        name: 'Desfiladeiro da Geleira Alta',
        subtitle: 'Ameaça 4 · Arena 14×14 Glacial',
        description:
          'Platôs congelados favorecem ataques de cima para baixo. Um Golem de Gelo comanda a encosta.',
        mapSize: 14,
        weather: 'blizzard',
        layoutId: 'snow_glacier',
        primaryObjective: 'Tomar o platô elevado e destruir o Golem de Gelo.',
        secondaryChallengeId: 'speed_6_rounds',
        secondaryChallengeLabel: 'Vencer o combate em até 6 rodadas.',
        secondaryGoldBonus: 35,
        guaranteedGold: 50,
        guaranteedLootSlots: 2,
        enemies: [
          { family: 'golem', subclass: 'golem_gelo', label: 'Golem de Gelo' },
          { family: 'wolf', subclass: 'lobo_nevasca', label: 'Lobo da Nevasca' },
          { family: 'harpy_specter', subclass: 'harpia_vento_gelido', label: 'Harpia Feiticeira' },
        ],
      },
      {
        id: 'snow_5',
        districtId: 'snow_peaks',
        indexInDistrict: 4,
        name: 'Bastião da Neve Eterna',
        subtitle: 'Ameaça 5 · Fogo -8, Água +6',
        description:
          'Guardas criogênicos e atiradores da geada defendem a subida final do cume.',
        mapSize: 14,
        weather: 'blizzard',
        layoutId: 'snow_camp',
        primaryObjective: 'Neutralizar a linha defensiva antes do cume.',
        secondaryChallengeId: 'no_deaths',
        secondaryChallengeLabel: 'Nenhum herói aliado abatido durante a arena.',
        secondaryGoldBonus: 40,
        guaranteedGold: 58,
        guaranteedLootSlots: 2,
        enemies: [
          { family: 'golem', subclass: 'golem_gelo', label: 'Golem de Gelo' },
          { family: 'slime', subclass: 'slime_criogenico', label: 'Slime Criogênico' },
          { family: 'skeleton', subclass: 'skeleton_arqueiro', label: 'Arqueiro de Ossos' },
          { family: 'nomad', subclass: 'nomade_geada', label: 'Nômade da Geada' },
        ],
      },
      {
        id: 'snow_6',
        districtId: 'snow_peaks',
        indexInDistrict: 5,
        name: 'Cume do Lobo Alfa Glacial',
        subtitle: 'Ameaça 6 · Mini-Chefe da Nevasca',
        description:
          'O Lobo Alfa Glacial uiva convocando força para sua matilha enquanto um Golem de Gelo sela o passo.',
        mapSize: 14,
        weather: 'blizzard',
        layoutId: 'snow_boss',
        primaryObjective: 'Abater o Lobo Alfa Glacial e dominar os Picos!',
        secondaryChallengeId: 'no_deaths',
        secondaryChallengeLabel: 'Nenhum herói aliado abatido diante do Mini-Chefe.',
        secondaryGoldBonus: 65,
        guaranteedGold: 95,
        guaranteedLootSlots: 2,
        isBossArena: true,
        enemies: [
          {
            family: 'wolf',
            subclass: 'chefe_nevasca',
            label: 'Lobo Alfa Glacial',
            isBoss: true,
            forcedPos: { x: 9, z: 6 },
          },
          { family: 'wolf', subclass: 'lobo_nevasca', label: 'Lobo Escolta' },
          { family: 'golem', subclass: 'golem_gelo', label: 'Sentinela Glacial' },
          { family: 'harpy_specter', subclass: 'harpia_vento_gelido', label: 'Harpia Feiticeira do Cume' },
        ],
      },
    ],

    volcanic_ridge: [
      {
        id: 'volcanic_1',
        districtId: 'volcanic_ridge',
        indexInDistrict: 0,
        name: 'Encosta das Cinzas Quentes',
        subtitle: 'Ameaça 1 · Ensolarado (+6 Fogo, -4 Água)',
        description:
          'Sol escaldante e vapor térmico amplificam chamas (+6 Fogo). Salamandras e Goblins atacam entre barris.',
        mapSize: 9,
        weather: 'sunny',
        layoutId: 'volcanic_rim',
        primaryObjective: 'Eliminar os batedores da encosta.',
        secondaryChallengeId: 'no_deaths',
        secondaryChallengeLabel: 'Nenhum herói aliado abatido durante a arena.',
        secondaryGoldBonus: 20,
        guaranteedGold: 30,
        guaranteedLootSlots: 1,
        enemies: [
          { family: 'salamander', subclass: 'salamandra_fogo', label: 'Salamandra de Fogo' },
          { family: 'goblin', subclass: 'goblin_salteador', label: 'Goblin Salteador' },
        ],
      },
      {
        id: 'volcanic_2',
        districtId: 'volcanic_ridge',
        indexInDistrict: 1,
        name: 'Fumarola dos Berserkers',
        subtitle: 'Ameaça 2 · Barris Explosivos & Combustão',
        description:
          'Orcs Berserkers avançam sem recuar ao lado de Salamandras e Slimes ígneos.',
        mapSize: 9,
        weather: 'sunny',
        layoutId: 'volcanic_rim',
        primaryObjective: 'Conter o avanço furioso nas fumarolas.',
        secondaryChallengeId: 'speed_5_rounds',
        secondaryChallengeLabel: 'Vencer o combate em até 5 rodadas.',
        secondaryGoldBonus: 25,
        guaranteedGold: 36,
        guaranteedLootSlots: 1,
        enemies: [
          { family: 'slime', subclass: 'slime_cauterizante', label: 'Slime Cauterizante' },
          { family: 'salamander', subclass: 'salamandra_fogo', label: 'Salamandra de Fogo' },
          { family: 'orc_monster', subclass: 'orc_berserker', label: 'Orc Berserker' },
        ],
      },
      {
        id: 'volcanic_3',
        districtId: 'volcanic_ridge',
        indexInDistrict: 2,
        name: 'Forja dos Prisioneiros (Resgate)',
        subtitle: 'Ameaça 3 · Missão de Resgate · Orcs com Armadura',
        description:
          'Um combatente capturado aguarda resgate diante de um Orc de Magma (Armadura Vulcânica) e sua guarda.',
        mapSize: 9,
        weather: 'sunny',
        layoutId: 'volcanic_bridge',
        primaryObjective: 'Derrotar os carcereiros e libertar o aliado.',
        secondaryChallengeId: 'no_deaths',
        secondaryChallengeLabel: 'Nenhum herói aliado abatido durante a arena.',
        secondaryGoldBonus: 30,
        rescueHeroReward: true,
        guaranteedGold: 42,
        guaranteedLootSlots: 1,
        enemies: [
          { family: 'orc_monster', subclass: 'orc_magma', label: 'Orc de Magma' },
          { family: 'orc_monster', subclass: 'orc_guardiao', label: 'Orc Guardião' },
          { family: 'goblin', subclass: 'goblin_piromaniaco', label: 'Goblin Piromaníaco' },
        ],
      },
      {
        id: 'volcanic_4',
        districtId: 'volcanic_ridge',
        indexInDistrict: 3,
        name: 'Ponte sobre a Fenda Ardente',
        subtitle: 'Ameaça 4 · Arena 14×14 & Fossos',
        description:
          'Passagem estreita sobre fossos de espinhos guardada por Golem de Magma e guerreiros de armadura vulcânica.',
        mapSize: 14,
        weather: 'sunny',
        layoutId: 'volcanic_bridge',
        primaryObjective: 'Atravessar a ponte e neutralizar os defensores.',
        secondaryChallengeId: 'pit_push_trigger',
        secondaryChallengeLabel: 'Empurrar ao menos 1 inimigo em um Fosso de Espinhos.',
        secondaryGoldBonus: 35,
        guaranteedGold: 50,
        guaranteedLootSlots: 2,
        enemies: [
          { family: 'golem', subclass: 'golem_magma', label: 'Golem de Magma' },
          { family: 'orc_monster', subclass: 'orc_magma', label: 'Orc de Magma' },
          { family: 'salamander', subclass: 'salamandra_fogo', label: 'Salamandra de Fogo' },
        ],
      },
      {
        id: 'volcanic_5',
        districtId: 'volcanic_ridge',
        indexInDistrict: 4,
        name: 'Caldeira da Guarda Ígnea',
        subtitle: 'Ameaça 5 · Golem Vulcânico Explosivo',
        description:
          'Cuidado ao abater o Golem Vulcânico: sua ruptura libera explosão térmica em 2×2.',
        mapSize: 14,
        weather: 'sunny',
        layoutId: 'volcanic_caldera',
        primaryObjective: 'Sobrepor a guarda da caldeira com posicionamento seguro.',
        secondaryChallengeId: 'speed_6_rounds',
        secondaryChallengeLabel: 'Vencer o combate em até 6 rodadas.',
        secondaryGoldBonus: 40,
        guaranteedGold: 58,
        guaranteedLootSlots: 2,
        enemies: [
          { family: 'golem', subclass: 'golem_vulcanico', label: 'Golem Vulcânico' },
          { family: 'slime', subclass: 'slime_cauterizante', label: 'Slime Cauterizante' },
          { family: 'orc_monster', subclass: 'orc_devastador', label: 'Orc Devastador' },
          { family: 'salamander', subclass: 'salamandra_fogo', label: 'Salamandra de Fogo' },
        ],
      },
      {
        id: 'volcanic_6',
        districtId: 'volcanic_ridge',
        indexInDistrict: 5,
        name: 'Trono do Chefe Orc da Fúria',
        subtitle: 'Ameaça 6 · Mini-Chefe da Serra Vulcânica',
        description:
          'Vestindo Armadura Vulcânica Profana, o Chefe Orc da Fúria contra-ataca acertos críticos no centro do altar.',
        mapSize: 14,
        weather: 'sunny',
        layoutId: 'volcanic_boss',
        primaryObjective: 'Derrotar o Chefe Orc da Fúria e conquistar a Serra!',
        secondaryChallengeId: 'denial_profane_throne',
        secondaryChallengeLabel: 'Impedir que o Chefe termine mais de 2 turnos sobre o Trono.',
        secondaryGoldBonus: 70,
        guaranteedGold: 100,
        guaranteedLootSlots: 2,
        isBossArena: true,
        enemies: [
          {
            family: 'orc_monster',
            subclass: 'chefe_orc_furia',
            label: 'Chefe Orc da Fúria',
            isBoss: true,
            forcedPos: { x: 8, z: 7 },
          },
          { family: 'orc_monster', subclass: 'orc_magma', label: 'Guarda de Magma' },
          { family: 'golem', subclass: 'golem_magma', label: 'Colosso de Magma' },
          { family: 'salamander', subclass: 'salamandra_fogo', label: 'Salamandra Real' },
        ],
      },
    ],

    wind_forest: [
      {
        id: 'forest_1',
        districtId: 'wind_forest',
        indexInDistrict: 0,
        name: 'Orla da Tempestade',
        subtitle: 'Ameaça 1 · Tempestade (-3 DC Distância, +4 Vento)',
        description:
          'Vendavais atrapalham disparos à distância (-3 DC) e potencializam rajadas de Vento (+4).',
        mapSize: 9,
        weather: 'storm',
        layoutId: 'forest_edge',
        primaryObjective: 'Neutralizar a vanguarda da floresta.',
        secondaryChallengeId: 'no_deaths',
        secondaryChallengeLabel: 'Nenhum herói aliado abatido durante a arena.',
        secondaryGoldBonus: 20,
        guaranteedGold: 30,
        guaranteedLootSlots: 1,
        enemies: [
          { family: 'harpy_specter', subclass: 'harpia_cacadora', label: 'Harpia Caçadora' },
          { family: 'wolf', subclass: 'lobo_cacador', label: 'Lobo Caçador' },
        ],
      },
      {
        id: 'forest_2',
        districtId: 'wind_forest',
        indexInDistrict: 1,
        name: 'Emboscada sob a Copa',
        subtitle: 'Ameaça 2 · Flanqueamento & Veneno',
        description:
          'Goblins Emboscadores punem alvos flanqueados ou envenenados enquanto Lobos fecham a fuga.',
        mapSize: 9,
        weather: 'storm',
        layoutId: 'forest_canopy',
        primaryObjective: 'Evitar o cerco e abater os emboscadores.',
        secondaryChallengeId: 'speed_5_rounds',
        secondaryChallengeLabel: 'Vencer o combate em até 5 rodadas.',
        secondaryGoldBonus: 25,
        guaranteedGold: 36,
        guaranteedLootSlots: 1,
        enemies: [
          { family: 'goblin', subclass: 'goblin_emboscador', label: 'Goblin Emboscador' },
          { family: 'goblin', subclass: 'goblin_furtivo', label: 'Goblin Furtivo' },
          { family: 'wolf', subclass: 'lobo_cacador', label: 'Lobo Caçador' },
        ],
      },
      {
        id: 'forest_3',
        districtId: 'wind_forest',
        indexInDistrict: 2,
        name: 'Clareira das Raízes (Resgate)',
        subtitle: 'Ameaça 3 · Missão de Resgate · Golem de Madeira',
        description:
          'Um batedor prisioneiro aguarda resgate protegido por um Ent de Madeira viva e Harpias.',
        mapSize: 9,
        weather: 'storm',
        layoutId: 'forest_glade',
        primaryObjective: 'Derrotar o Ent e libertar o aliado.',
        secondaryChallengeId: 'no_deaths',
        secondaryChallengeLabel: 'Nenhum herói aliado abatido durante a arena.',
        secondaryGoldBonus: 30,
        rescueHeroReward: true,
        guaranteedGold: 42,
        guaranteedLootSlots: 1,
        enemies: [
          { family: 'golem', subclass: 'golem_madeira', label: 'Ent Guardião' },
          { family: 'harpy_specter', subclass: 'harpia_voraz', label: 'Harpia Voraz' },
          { family: 'goblin', subclass: 'goblin_furtivo', label: 'Goblin Atirador' },
        ],
      },
      {
        id: 'forest_4',
        districtId: 'wind_forest',
        indexInDistrict: 3,
        name: 'Santuário das Sombras & Ventos',
        subtitle: 'Ameaça 4 · Arena 14×14 Incorpórea',
        description:
          'Espectros atravessam pilares da floresta antiga sob chuva torrencial e necromancia.',
        mapSize: 14,
        weather: 'storm',
        layoutId: 'forest_canopy',
        primaryObjective: 'Purgar o núcleo Sombrio da floresta.',
        secondaryChallengeId: 'speed_6_rounds',
        secondaryChallengeLabel: 'Vencer o combate em até 6 rodadas.',
        secondaryGoldBonus: 35,
        guaranteedGold: 50,
        guaranteedLootSlots: 2,
        enemies: [
          { family: 'harpy_specter', subclass: 'espectro_sombrio', label: 'Espectro da Mata' },
          { family: 'skeleton', subclass: 'skeleton_necromante', label: 'Necromante Antigo' },
          { family: 'harpy_specter', subclass: 'harpia_cacadora', label: 'Harpia Caçadora' },
        ],
      },
      {
        id: 'forest_5',
        districtId: 'wind_forest',
        indexInDistrict: 4,
        name: 'Anel dos Anciões da Tempestade',
        subtitle: 'Ameaça 5 · Alta Densidade Tática',
        description:
          'Um Ent de Madeira ancora o terreno enquanto harpias predadoras e caçadores atacam dos flancos.',
        mapSize: 14,
        weather: 'storm',
        layoutId: 'forest_glade',
        primaryObjective: 'Romper o círculo protetor antes do ninho final.',
        secondaryChallengeId: 'no_deaths',
        secondaryChallengeLabel: 'Nenhum herói aliado abatido durante a arena.',
        secondaryGoldBonus: 40,
        guaranteedGold: 58,
        guaranteedLootSlots: 2,
        enemies: [
          { family: 'golem', subclass: 'golem_madeira', label: 'Ent Ancião' },
          { family: 'harpy_specter', subclass: 'harpia_voraz', label: 'Harpia Voraz' },
          { family: 'goblin', subclass: 'goblin_emboscador', label: 'Goblin Emboscador' },
          { family: 'wolf', subclass: 'lobo_cacador', label: 'Lobo Caçador' },
        ],
      },
      {
        id: 'forest_6',
        districtId: 'wind_forest',
        indexInDistrict: 5,
        name: 'Ninho da Soberana Harpia',
        subtitle: 'Ameaça 6 · Mini-Chefe da Floresta',
        description:
          'A Soberana Harpia da Tempestade mergulha com garras letais e dispara Ciclones de Penas (Recarga 2t) sobre obstáculos.',
        mapSize: 14,
        weather: 'storm',
        layoutId: 'forest_boss',
        primaryObjective: 'Abater a Soberana Harpia e dominar os Ventos!',
        secondaryChallengeId: 'no_deaths',
        secondaryChallengeLabel: 'Nenhum herói aliado abatido diante do Mini-Chefe.',
        secondaryGoldBonus: 65,
        guaranteedGold: 95,
        guaranteedLootSlots: 2,
        isBossArena: true,
        enemies: [
          {
            family: 'harpy_specter',
            subclass: 'chefe_floresta',
            label: 'Soberana Harpia da Tempestade',
            isBoss: true,
            forcedPos: { x: 10, z: 7 },
          },
          { family: 'golem', subclass: 'golem_madeira', label: 'Ent Protetor' },
          { family: 'harpy_specter', subclass: 'harpia_cacadora', label: 'Harpia Real' },
          { family: 'wolf', subclass: 'lobo_cacador', label: 'Lobo da Guarda' },
        ],
      },
    ],
  };
}

function buildStagesForDistrict(
  districtId: DistrictId,
  arenas: ArenaMissionCard[],
  seed: number,
): DistrictStageNode[] {
  const rng = mulberry32(seed);
  const [evEarlyId, evLateId] = BIOME_EVENT_IDS[districtId];
  const evEarly = BIOME_EVENTS[evEarlyId];
  const evLate = BIOME_EVENTS[evLateId];

  // Stages 1..4: Stage 1 is Combat Threat 1; Stages 2..4 hold [Combat Threat 2, Combat Threat 3, Early Event]
  // with Combat Threat 2 always occurring before Combat Threat 3, and Event at random index 1, 2, or 3 (stages 2..4).
  const eventEarlySlot = 1 + Math.floor(rng() * 3); // 1, 2, or 3
  const earlyStages: DistrictStageNode[] = [];
  let earlyCombatPtr = 1; // points to arenas[1] (Threat 2) and arenas[2] (Threat 3)

  earlyStages.push({
    id: `${districtId}_stage_1`,
    stageNumber: 1,
    kind: 'combat',
    title: arenas[0].name,
    subtitle: 'Ato 1 · Combate · Ameaça 1',
    resolved: false,
    combatThreat: 1,
    arena: arenas[0],
  });

  for (let idx = 1; idx <= 3; idx++) {
    const stageNumber = idx + 1;
    if (idx === eventEarlySlot) {
      earlyStages.push({
        id: `${districtId}_stage_${stageNumber}`,
        stageNumber,
        kind: 'event',
        title: evEarly.title,
        subtitle: `Ato ${stageNumber} · Evento de Bioma`,
        resolved: false,
        eventId: evEarly.id,
      });
    } else {
      const arena = arenas[earlyCombatPtr];
      const threat = earlyCombatPtr + 1;
      earlyCombatPtr++;
      earlyStages.push({
        id: `${districtId}_stage_${stageNumber}`,
        stageNumber,
        kind: 'combat',
        title: arena.name,
        subtitle: `Ato ${stageNumber} · Combate · Ameaça ${threat}`,
        resolved: false,
        combatThreat: threat,
        arena,
      });
    }
  }

  // Stages 5..9: 2 Combats (Threat 4, Threat 5) + 1 Event + 1 Rest + 1 Market
  // Guaranteed NO Rest/Market before Stage 5!
  const midNonCombatKinds: Array<'event' | 'rest' | 'market'> = ['event', 'rest', 'market'];
  for (let i = midNonCombatKinds.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [midNonCombatKinds[i], midNonCombatKinds[j]] = [
      midNonCombatKinds[j],
      midNonCombatKinds[i],
    ];
  }

  // Pick 2 distinct positions out of [0,1,2,3,4] (stages 5..9) for Combat 4 & Combat 5, keeping 4 before 5
  const posPool = [0, 1, 2, 3, 4];
  for (let i = posPool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [posPool[i], posPool[j]] = [posPool[j], posPool[i]];
  }
  const combatSlots = [posPool[0], posPool[1]].sort((a, b) => a - b);

  const midStages: DistrictStageNode[] = [];
  let midCombatPtr = 3; // arenas[3] (Threat 4) and arenas[4] (Threat 5)
  let nonCombatPtr = 0;

  for (let offset = 0; offset < 5; offset++) {
    const stageNumber = 5 + offset;
    if (combatSlots.includes(offset)) {
      const arena = arenas[midCombatPtr];
      const threat = midCombatPtr + 1;
      midCombatPtr++;
      midStages.push({
        id: `${districtId}_stage_${stageNumber}`,
        stageNumber,
        kind: 'combat',
        title: arena.name,
        subtitle: `Ato ${stageNumber} · Combate · Ameaça ${threat}`,
        resolved: false,
        combatThreat: threat,
        arena,
      });
    } else {
      const kind = midNonCombatKinds[nonCombatPtr++];
      if (kind === 'event') {
        midStages.push({
          id: `${districtId}_stage_${stageNumber}`,
          stageNumber,
          kind: 'event',
          title: evLate.title,
          subtitle: `Ato ${stageNumber} · Evento de Bioma`,
          resolved: false,
          eventId: evLate.id,
        });
      } else if (kind === 'rest') {
        midStages.push({
          id: `${districtId}_stage_${stageNumber}`,
          stageNumber,
          kind: 'rest',
          title: 'Fogueira de Campanha',
          subtitle: `Ato ${stageNumber} · Descanso & Treino`,
          resolved: false,
        });
      } else {
        midStages.push({
          id: `${districtId}_stage_${stageNumber}`,
          stageNumber,
          kind: 'market',
          title: 'Comboio de Mercadores & Ferreiro',
          subtitle: `Ato ${stageNumber} · Mercador & Forja Elemental`,
          resolved: false,
        });
      }
    }
  }

  // Stage 10: Mini-Boss (Threat 6)
  const bossArena = arenas[5];
  const bossStage: DistrictStageNode = {
    id: `${districtId}_stage_10`,
    stageNumber: 10,
    kind: 'boss',
    title: bossArena.name,
    subtitle: 'Ato 10 · Mini-Chefe Regional · Ameaça 6',
    resolved: false,
    combatThreat: 6,
    arena: bossArena,
  };

  return [...earlyStages, ...midStages, bossStage];
}

export function createAct1Districts(seed = 101): Record<DistrictId, DistrictState> {
  const arenaMap = buildDistrictArenas();

  return {
    cavern_depths: {
      id: 'cavern_depths',
      name: 'Profundezas da Caverna',
      subtitle: 'Bioma Terra · Clima Caverna · 10 Atos',
      themeDesc:
        'Galerias estreitas reduzem a esquiva geral (-3 ESQ). Habitada por Víboras, Golens telúricos e Goblins Mineiros neutros.',
      biomeElement: 'Terra',
      weather: 'cave',
      weakTo: 'Fogo / Sagrado',
      difficultyRank: 1,
      threatLevel: 1,
      currentArenaIndex: 0,
      currentStageIndex: 0,
      completed: false,
      arenas: arenaMap.cavern_depths,
      stages: buildStagesForDistrict('cavern_depths', arenaMap.cavern_depths, seed ^ 0x11a1),
    },

    snow_peaks: {
      id: 'snow_peaks',
      name: 'Picos da Nevasca',
      subtitle: 'Bioma Água · Clima Nevasca · 10 Atos',
      themeDesc:
        'Nevasca dobra o custo de passo terrestre (2×), reduz -3 ESQ, enfraquece Fogo (-8) e fortalece Água (+6). Lobos, Golens de Gelo e Nômades neutros.',
      biomeElement: 'Água',
      weather: 'blizzard',
      weakTo: 'Vento',
      difficultyRank: 2,
      threatLevel: 1,
      currentArenaIndex: 0,
      currentStageIndex: 0,
      completed: false,
      arenas: arenaMap.snow_peaks,
      stages: buildStagesForDistrict('snow_peaks', arenaMap.snow_peaks, seed ^ 0x22b2),
    },

    volcanic_ridge: {
      id: 'volcanic_ridge',
      name: 'Serra Vulcânica',
      subtitle: 'Bioma Fogo · Clima Ensolarado · 10 Atos',
      themeDesc:
        'Calor solar intenso amplifica Fogo (+6) e enfraquece Água (-4). Salamandras, Golens ígneos e Orcs com Armaduras Vulcânicas.',
      biomeElement: 'Fogo',
      weather: 'sunny',
      weakTo: 'Água',
      difficultyRank: 3,
      threatLevel: 1,
      currentArenaIndex: 0,
      currentStageIndex: 0,
      completed: false,
      arenas: arenaMap.volcanic_ridge,
      stages: buildStagesForDistrict('volcanic_ridge', arenaMap.volcanic_ridge, seed ^ 0x33c3),
    },

    wind_forest: {
      id: 'wind_forest',
      name: 'Floresta dos Ventos',
      subtitle: 'Bioma Vento · Clima Tempestade · 10 Atos',
      themeDesc:
        'Tempestade penaliza ataques à distância (-3 DC) e potencializa golpes de Vento (+4). Harpias, Ents de Madeira, Lobos e Emboscadores.',
      biomeElement: 'Vento',
      weather: 'storm',
      weakTo: 'Terra',
      difficultyRank: 4,
      threatLevel: 1,
      currentArenaIndex: 0,
      currentStageIndex: 0,
      completed: false,
      arenas: arenaMap.wind_forest,
      stages: buildStagesForDistrict('wind_forest', arenaMap.wind_forest, seed ^ 0x44d4),
    },
  };
}
