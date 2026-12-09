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
          'Sucesso: +27 Ouro e +1 Poção de Cura. Falha: Desmoronamento causa 12 de dano em todos os heróis e rende +9 Ouro.',
        attrCheck: 'DEX',
        dc: 12,
        rewardKind: 'gold_and_risk',
        goldAmount: 27,
        hpCost: 12,
      },
      {
        id: 'absorb_earth_rune',
        label: 'Canalizar Runa da Rocha (Teste INT DC 11)',
        description:
          'Sucesso: Encanta a armadura do líder com Terra (ou concede +1 Manual de Técnica se já encantada). Falha: +1 Antídoto Purificador.',
        attrCheck: 'INT',
        dc: 11,
        rewardKind: 'imbue_armor',
      },
      {
        id: 'safe_passage',
        label: 'Contornar o Túnel em Segurança',
        description: 'Evita qualquer risco e coleta +12 Ouro nos destroços.',
        rewardKind: 'gold',
        goldAmount: 12,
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
          'Sucesso: +1 Manual de Técnica (+1 Ponto de Habilidade) e +15 Ouro. Falha: +9 Ouro apenas.',
        attrCheck: 'FOR',
        dc: 12,
        rewardKind: 'skill_manual',
        goldAmount: 15,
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
          'Sucesso: +30 Ouro e +1 Poção. Falha: Frio intenso causa 12 de dano em todos os heróis, rendendo +9 Ouro.',
        attrCheck: 'FOR',
        dc: 12,
        rewardKind: 'gold_and_risk',
        goldAmount: 30,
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
        description: 'Sucesso: Concede +1 Manual de Técnica (+1 Ponto de Habilidade). Falha: +9 Ouro.',
        attrCheck: 'INT',
        dc: 12,
        rewardKind: 'skill_manual',
        goldAmount: 12,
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
          'Sucesso: Encanta a armadura do líder com Fogo. Falha: Queimadura leve (-9 PV no grupo) mas concede +15 Ouro.',
        attrCheck: 'VIG',
        dc: 12,
        rewardKind: 'imbue_armor',
        goldAmount: 15,
        hpCost: 9,
      },
      {
        id: 'loot_obsidian',
        label: 'Coletar Fragmentos de Obsidiana (Teste AGI DC 11)',
        description:
          'Sucesso: +33 Ouro. Falha: Cinzas quentes causam 12 de dano e rendem +9 Ouro.',
        attrCheck: 'AGI',
        dc: 11,
        rewardKind: 'gold_and_risk',
        goldAmount: 33,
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
        description: 'Concede +1 Manual de Técnica (+1 Ponto de Habilidade) para evoluir o esquadrão.',
        rewardKind: 'skill_manual',
      },
      {
        id: 'take_gold_pouch',
        label: 'Saque Rápido no Paiol',
        description: 'Ganha +21 Ouro imediatamente sem entrar na zona de calor.',
        rewardKind: 'gold',
        goldAmount: 21,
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
          'Sucesso: Encanta a armadura do líder com Vento. Falha: +12 Ouro.',
        attrCheck: 'AGI',
        dc: 12,
        rewardKind: 'imbue_armor',
        goldAmount: 12,
      },
      {
        id: 'scout_canopy',
        label: 'Escalar Copa para Mapear Emboscadas (Teste AGI DC 11)',
        description:
          'Sucesso: Concede +1 Manual de Técnica (+1 Ponto de Habilidade) e +15 Ouro. Falha: +9 Ouro.',
        attrCheck: 'AGI',
        dc: 11,
        rewardKind: 'skill_manual',
        goldAmount: 15,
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
          'Sucesso: +27 Ouro. Falha: Armadilha de espinhos causa 9 de dano e rende +9 Ouro.',
        attrCheck: 'DEX',
        dc: 11,
        rewardKind: 'gold_and_risk',
        goldAmount: 27,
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
  const raw: Record<DistrictId, ArenaMissionCard[]> = {
    cavern_depths: [
      {
        id: 'cavern_1',
        districtId: 'cavern_depths',
        indexInDistrict: 0,
        name: 'Galeria da Ninhada de Besouros',
        subtitle: 'Ameaça 1 · Esgotos · Caverna (-3 ESQ)',
        description:
          'Corredores apertados de rocha reduzem a esquiva geral (-3 ESQ). Besouros-Ladrões velozes protegem ovos prestes a eclodir.',
        mapSize: 10,
        weather: 'cave',
        layoutId: 'cavern_entry',
        primaryObjective: 'Eliminar a ninhada de besouros-ladrões da galeria.',
        secondaryChallengeId: 'no_deaths',
        secondaryChallengeLabel: 'Nenhum herói aliado abatido durante a arena.',
        secondaryGoldBonus: 20,
        guaranteedGold: 30,
        guaranteedLootSlots: 1,
        enemies: [
          { family: 'esgotos_catacumbas', subclass: 'besouro_ladrao', label: 'Besouro-Ladrão 1', hpScale: 0.78, damageScale: 0.85 },
          { family: 'esgotos_catacumbas', subclass: 'besouro_ladrao', label: 'Besouro-Ladrão 2', hpScale: 0.78, damageScale: 0.85 },
          { family: 'esgotos_catacumbas', subclass: 'ovo_besouro_ladrao', label: 'Ovo de Besouro 1', hpScale: 0.85, damageScale: 0.85 },
          { family: 'esgotos_catacumbas', subclass: 'ovo_besouro_ladrao', label: 'Ovo de Besouro 2', hpScale: 0.85, damageScale: 0.85 },
        ],
      },
      {
        id: 'cavern_2',
        districtId: 'cavern_depths',
        indexInDistrict: 1,
        name: 'Câmara dos Casulos & Fabres',
        subtitle: 'Ameaça 2 · Metamorfose Latente · Caverna',
        description:
          'Pupas imóveis incubam Creamys enquanto Fabres formam casulos protetores para atrasar o avanço do grupo.',
        mapSize: 10,
        weather: 'cave',
        layoutId: 'cavern_mine',
        primaryObjective: 'Destruir os casulos antes da 5ª rodada e limpar a galeria.',
        secondaryChallengeId: 'speed_5_rounds',
        secondaryChallengeLabel: 'Vencer o combate em até 5 rodadas.',
        secondaryGoldBonus: 25,
        guaranteedGold: 36,
        guaranteedLootSlots: 1,
        enemies: [
          { family: 'campos_prontera', subclass: 'pupa', label: 'Pupa Incubadora 1', hpScale: 0.9, damageScale: 0.9 },
          { family: 'campos_prontera', subclass: 'pupa', label: 'Pupa Incubadora 2', hpScale: 0.9, damageScale: 0.9 },
          { family: 'campos_prontera', subclass: 'fabre', label: 'Fabre Guardião 1', hpScale: 0.85, damageScale: 0.85 },
          { family: 'campos_prontera', subclass: 'fabre', label: 'Fabre Guardião 2', hpScale: 0.85, damageScale: 0.85 },
          { family: 'campos_prontera', subclass: 'chonchon', label: 'Chonchon Batedor', hpScale: 0.85, damageScale: 0.88 },
        ],
      },
      {
        id: 'cavern_3',
        districtId: 'cavern_depths',
        indexInDistrict: 2,
        name: 'Esgoto Ácido dos Poporings (Resgate)',
        subtitle: 'Ameaça 3 · Missão de Resgate · Geleia Corrosiva',
        description:
          'Um mercenário sobrevivente foi cercado por Poporings que corroem armaduras (-2 RD Fís) ao lado de uma Matriarca Besouro.',
        mapSize: 12,
        weather: 'cave',
        layoutId: 'cavern_mine',
        primaryObjective: 'Derrotar os Poporings e a Matriarca para recrutar um aliado.',
        secondaryChallengeId: 'no_deaths',
        secondaryChallengeLabel: 'Nenhum herói aliado abatido durante a arena.',
        secondaryGoldBonus: 30,
        rescueHeroReward: true,
        guaranteedGold: 42,
        guaranteedLootSlots: 1,
        enemies: [
          { family: 'esgotos_catacumbas', subclass: 'besouro_ladrao_femea', label: 'Besouro Fêmea [Alfa]', hpScale: 1.0, damageScale: 0.96, rdBonus: 1 },
          { family: 'esgotos_catacumbas', subclass: 'poporing', label: 'Poporing Ácido 1', hpScale: 0.86, damageScale: 0.88 },
          { family: 'esgotos_catacumbas', subclass: 'poporing', label: 'Poporing Ácido 2', hpScale: 0.86, damageScale: 0.88 },
          { family: 'esgotos_catacumbas', subclass: 'besouro_ladrao', label: 'Besouro-Ladrão 1', hpScale: 0.82, damageScale: 0.86 },
          { family: 'esgotos_catacumbas', subclass: 'familiar', label: 'Familiar das Sombras', hpScale: 0.82, damageScale: 0.86 },
        ],
      },
      {
        id: 'cavern_4',
        districtId: 'cavern_depths',
        indexInDistrict: 3,
        name: 'Cripta dos Zumbis Pútridos',
        subtitle: 'Ameaça 4 · Status Podre (-50% Cura) · Arena 14×14',
        description:
          'Zumbis implacáveis espalham Podre reduzindo toda cura recebida pela metade enquanto Poporings dissolvem armaduras.',
        mapSize: 14,
        weather: 'cave',
        layoutId: 'cavern_deep',
        primaryObjective: 'Purgar os Zumbis e Poporings da cripta subterrânea.',
        secondaryChallengeId: 'pit_push_trigger',
        secondaryChallengeLabel: 'Empurrar ao menos 1 inimigo em um Fosso de Espinhos.',
        secondaryGoldBonus: 35,
        guaranteedGold: 50,
        guaranteedLootSlots: 2,
        enemies: [
          { family: 'esgotos_catacumbas', subclass: 'zumbi', label: 'Zumbi Pútrido [Alfa]', hpScale: 1.04, damageScale: 0.96, rdBonus: 1 },
          { family: 'esgotos_catacumbas', subclass: 'zumbi', label: 'Zumbi 1', hpScale: 0.88, damageScale: 0.88 },
          { family: 'esgotos_catacumbas', subclass: 'zumbi', label: 'Zumbi 2', hpScale: 0.88, damageScale: 0.88 },
          { family: 'esgotos_catacumbas', subclass: 'poporing', label: 'Poporing 1', hpScale: 0.86, damageScale: 0.86 },
          { family: 'esgotos_catacumbas', subclass: 'familiar', label: 'Familiar Sombrio', hpScale: 0.82, damageScale: 0.85 },
        ],
      },
      {
        id: 'cavern_5',
        districtId: 'cavern_depths',
        indexInDistrict: 4,
        name: 'Catacumba dos Esporos Venenosos',
        subtitle: 'Ameaça 5 · Erupção Tóxica 3×3 · Mortos-Vivos',
        description:
          'Esporos Venenosos detonam nuvens tóxicas ao redor de Zumbis e Esqueletos vigias. Ataques Sagrados brilham contra os mortos-vivos.',
        mapSize: 14,
        weather: 'cave',
        layoutId: 'cavern_deep',
        primaryObjective: 'Neutralizar os Esporos Venenosos e a guarda necromântica.',
        secondaryChallengeId: 'speed_6_rounds',
        secondaryChallengeLabel: 'Vencer o combate em até 6 rodadas.',
        secondaryGoldBonus: 40,
        guaranteedGold: 58,
        guaranteedLootSlots: 2,
        enemies: [
          { family: 'esgotos_catacumbas', subclass: 'esporo_venenoso', label: 'Esporo Venenoso [Alfa]', hpScale: 1.02, damageScale: 0.96, rdBonus: 1 },
          { family: 'esgotos_catacumbas', subclass: 'esporo_venenoso', label: 'Esporo Venenoso 1', hpScale: 0.88, damageScale: 0.88 },
          { family: 'esgotos_catacumbas', subclass: 'zumbi', label: 'Zumbi da Cripta 1', hpScale: 0.9, damageScale: 0.88 },
          { family: 'esgotos_catacumbas', subclass: 'esqueleto_bestiario', label: 'Esqueleto Vigia', hpScale: 0.88, damageScale: 0.88 },
          { family: 'esgotos_catacumbas', subclass: 'poporing', label: 'Poporing Cáustico', hpScale: 0.86, damageScale: 0.86 },
        ],
      },
      {
        id: 'cavern_6',
        districtId: 'cavern_depths',
        indexInDistrict: 5,
        name: 'Câmara do Senhor Zumbi & Miasma',
        subtitle: 'Ameaça 6 · Mini-Chefe dos Esgotos + Esporos Tóxicos',
        description:
          'O Senhor Zumbi dos Esgotos avança cercado por Esporos Venenosos, Poporings e Esqueletos nas profundezas.',
        mapSize: 14,
        weather: 'cave',
        layoutId: 'cavern_boss',
        primaryObjective: 'Derrotar o Senhor Zumbi e conquistar os Esgotos de Prontera!',
        secondaryChallengeId: 'no_deaths',
        secondaryChallengeLabel: 'Nenhum herói aliado abatido diante do Mini-Chefe.',
        secondaryGoldBonus: 65,
        guaranteedGold: 95,
        guaranteedLootSlots: 2,
        isBossArena: true,
        enemies: [
          {
            family: 'esgotos_catacumbas',
            subclass: 'zumbi',
            label: 'Senhor Zumbi dos Esgotos',
            isBoss: true,
            hpScale: 1.75,
            damageScale: 1.04,
            rdBonus: 3,
            forcedPos: { x: 9, z: 7 },
          },
          { family: 'esgotos_catacumbas', subclass: 'esporo_venenoso', label: 'Esporo Venenoso 1', hpScale: 0.88, damageScale: 0.88 },
          { family: 'esgotos_catacumbas', subclass: 'esporo_venenoso', label: 'Esporo Venenoso 2', hpScale: 0.88, damageScale: 0.88 },
          { family: 'esgotos_catacumbas', subclass: 'poporing', label: 'Poporing Guardião', hpScale: 0.86, damageScale: 0.86 },
          { family: 'esgotos_catacumbas', subclass: 'esqueleto_bestiario', label: 'Esqueleto da Escolta', hpScale: 0.86, damageScale: 0.86 },
        ],
      },
    ],

    snow_peaks: [
      {
        id: 'snow_1',
        districtId: 'snow_peaks',
        indexInDistrict: 0,
        name: 'Trilha dos Lunáticos & Porings',
        subtitle: 'Ameaça 1 · Bando Ágil · Nevasca',
        description:
          'Piso escorregadio e nevasca dificultam o passo enquanto Lunáticos saltam para longe de ataques corpo a corpo.',
        mapSize: 10,
        weather: 'blizzard',
        layoutId: 'snow_pass',
        primaryObjective: 'Superar o bando ágil da trilha congelada.',
        secondaryChallengeId: 'no_deaths',
        secondaryChallengeLabel: 'Nenhum herói aliado abatido durante a arena.',
        secondaryGoldBonus: 20,
        guaranteedGold: 30,
        guaranteedLootSlots: 1,
        enemies: [
          { family: 'campos_prontera', subclass: 'lunatico', label: 'Lunático Alfa [Alfa]', hpScale: 0.95, damageScale: 0.92 },
          { family: 'campos_prontera', subclass: 'lunatico', label: 'Lunático 1', hpScale: 0.78, damageScale: 0.82 },
          { family: 'campos_prontera', subclass: 'poring', label: 'Poring Gélido 1', hpScale: 0.85, damageScale: 0.82 },
          { family: 'campos_prontera', subclass: 'poring', label: 'Poring Gélido 2', hpScale: 0.85, damageScale: 0.82 },
          { family: 'campos_prontera', subclass: 'poring', label: 'Poring Gélido 3', hpScale: 0.85, damageScale: 0.82 },
        ],
      },
      {
        id: 'snow_2',
        districtId: 'snow_peaks',
        indexInDistrict: 1,
        name: 'Lagoa Congelada dos Sapos de Rodda',
        subtitle: 'Ameaça 2 · Anfíbios Territoriais · Nevasca',
        description:
          'Sapos de Rodda ignoram terreno escorregadio, pressionam corpo a corpo e disparam Jatos de Água em linha reta.',
        mapSize: 12,
        weather: 'blizzard',
        layoutId: 'snow_glacier',
        primaryObjective: 'Limpar a lagoa congelada dos Sapos de Rodda.',
        secondaryChallengeId: 'speed_5_rounds',
        secondaryChallengeLabel: 'Vencer o combate em até 5 rodadas.',
        secondaryGoldBonus: 25,
        guaranteedGold: 36,
        guaranteedLootSlots: 1,
        enemies: [
          { family: 'floresta_pantano', subclass: 'sapo_rodda', label: 'Sapo de Rodda [Alfa]', hpScale: 1.02, damageScale: 0.94 },
          { family: 'floresta_pantano', subclass: 'sapo_rodda', label: 'Sapo de Rodda 1', hpScale: 0.8, damageScale: 0.84 },
          { family: 'floresta_pantano', subclass: 'sapo_rodda', label: 'Sapo de Rodda 2', hpScale: 0.8, damageScale: 0.84 },
          { family: 'campos_prontera', subclass: 'poring', label: 'Poring 1', hpScale: 0.85, damageScale: 0.82 },
          { family: 'campos_prontera', subclass: 'poring', label: 'Poring 2', hpScale: 0.85, damageScale: 0.82 },
        ],
      },
      {
        id: 'snow_3',
        districtId: 'snow_peaks',
        indexInDistrict: 2,
        name: 'Clareira das Mandrágoras (Resgate)',
        subtitle: 'Ameaça 3 · Missão de Resgate · Sentinelas Alc 4',
        description:
          'Um guerreiro perdido está encurralado por Mandrágoras enraizadas de longo alcance e Poporings corrosivos.',
        mapSize: 12,
        weather: 'blizzard',
        layoutId: 'snow_camp',
        primaryObjective: 'Eliminar as Mandrágoras e recrutar o aliado.',
        secondaryChallengeId: 'no_deaths',
        secondaryChallengeLabel: 'Nenhum herói aliado abatido durante a arena.',
        secondaryGoldBonus: 30,
        rescueHeroReward: true,
        guaranteedGold: 42,
        guaranteedLootSlots: 1,
        enemies: [
          { family: 'campos_prontera', subclass: 'mandragora', label: 'Mandrágora Sentinela 1', hpScale: 0.96, damageScale: 0.92 },
          { family: 'campos_prontera', subclass: 'mandragora', label: 'Mandrágora Sentinela 2', hpScale: 0.92, damageScale: 0.9 },
          { family: 'campos_prontera', subclass: 'poporing', label: 'Poporing 1', hpScale: 0.86, damageScale: 0.86 },
          { family: 'campos_prontera', subclass: 'poporing', label: 'Poporing 2', hpScale: 0.86, damageScale: 0.86 },
          { family: 'campos_prontera', subclass: 'lunatico', label: 'Lunático Batedor', hpScale: 0.82, damageScale: 0.85 },
        ],
      },
      {
        id: 'snow_4',
        districtId: 'snow_peaks',
        indexInDistrict: 3,
        name: 'Desfiladeiro das Creamys & Pupas',
        subtitle: 'Ameaça 4 · Teleporte de Emergência · Arena 14×14',
        description:
          'Creamys voadoras teleportam e espalham Pó Alucinógeno ao sofrer dano físico, enquanto Pupas ameaçam eclodir em novas Creamys.',
        mapSize: 14,
        weather: 'blizzard',
        layoutId: 'snow_glacier',
        primaryObjective: 'Interceptar as Creamys e destruir as Pupas no platô.',
        secondaryChallengeId: 'speed_6_rounds',
        secondaryChallengeLabel: 'Vencer o combate em até 6 rodadas.',
        secondaryGoldBonus: 35,
        guaranteedGold: 50,
        guaranteedLootSlots: 2,
        enemies: [
          { family: 'campos_prontera', subclass: 'creamy', label: 'Creamy Encantada 1', hpScale: 0.96, damageScale: 0.92 },
          { family: 'campos_prontera', subclass: 'creamy', label: 'Creamy Encantada 2', hpScale: 0.92, damageScale: 0.9 },
          { family: 'campos_prontera', subclass: 'mandragora', label: 'Mandrágora da Encosta', hpScale: 0.92, damageScale: 0.9 },
          { family: 'campos_prontera', subclass: 'pupa', label: 'Pupa Glacial 1', hpScale: 0.95, damageScale: 0.9 },
          { family: 'campos_prontera', subclass: 'pupa', label: 'Pupa Glacial 2', hpScale: 0.95, damageScale: 0.9 },
        ],
      },
      {
        id: 'snow_5',
        districtId: 'snow_peaks',
        indexInDistrict: 4,
        name: 'Bastião dos Yoyos & Creamys',
        subtitle: 'Ameaça 5 · Provocação & Dreno de PM · Nevasca',
        description:
          'Yoyos drenam PM à distância e derrubam a esquiva sem gastar PA enquanto Creamys e Mandrágoras dominam os flancos.',
        mapSize: 14,
        weather: 'blizzard',
        layoutId: 'snow_camp',
        primaryObjective: 'Sobreviver à emboscada dos Yoyos e Creamys.',
        secondaryChallengeId: 'no_deaths',
        secondaryChallengeLabel: 'Nenhum herói aliado abatido durante a arena.',
        secondaryGoldBonus: 40,
        guaranteedGold: 58,
        guaranteedLootSlots: 2,
        enemies: [
          { family: 'campos_prontera', subclass: 'yoyo', label: 'Yoyo Provocador [Alfa]', hpScale: 1.0, damageScale: 0.96, rdBonus: 1 },
          { family: 'campos_prontera', subclass: 'yoyo', label: 'Yoyo 1', hpScale: 0.88, damageScale: 0.88 },
          { family: 'campos_prontera', subclass: 'creamy', label: 'Creamy 1', hpScale: 0.9, damageScale: 0.9 },
          { family: 'campos_prontera', subclass: 'mandragora', label: 'Mandrágora', hpScale: 0.92, damageScale: 0.9 },
          { family: 'campos_prontera', subclass: 'poporing', label: 'Poporing Ácido', hpScale: 0.88, damageScale: 0.88 },
        ],
      },
      {
        id: 'snow_6',
        districtId: 'snow_peaks',
        indexInDistrict: 5,
        name: 'Corte do Yoyo Rei & Creamys',
        subtitle: 'Ameaça 6 · Mini-Chefe de Prontera + Creamys & Mandrágoras',
        description:
          'O Yoyo Rei lidera sua corte de Creamys teleportadoras, Mandrágoras sentinelas e Poporings nos arredores nevados de Prontera.',
        mapSize: 14,
        weather: 'blizzard',
        layoutId: 'snow_boss',
        primaryObjective: 'Abater o Yoyo Rei e dominar os Arredores de Prontera!',
        secondaryChallengeId: 'no_deaths',
        secondaryChallengeLabel: 'Nenhum herói aliado abatido diante do Mini-Chefe.',
        secondaryGoldBonus: 65,
        guaranteedGold: 95,
        guaranteedLootSlots: 2,
        isBossArena: true,
        enemies: [
          {
            family: 'campos_prontera',
            subclass: 'yoyo',
            label: 'Yoyo Rei de Prontera',
            isBoss: true,
            hpScale: 1.75,
            damageScale: 1.04,
            rdBonus: 3,
            forcedPos: { x: 9, z: 6 },
          },
          { family: 'campos_prontera', subclass: 'creamy', label: 'Creamy Real 1', hpScale: 0.9, damageScale: 0.9 },
          { family: 'campos_prontera', subclass: 'creamy', label: 'Creamy Real 2', hpScale: 0.9, damageScale: 0.9 },
          { family: 'campos_prontera', subclass: 'mandragora', label: 'Mandrágora Guardiã', hpScale: 0.92, damageScale: 0.9 },
          { family: 'campos_prontera', subclass: 'poporing', label: 'Poporing da Escolta', hpScale: 0.86, damageScale: 0.86 },
        ],
      },
    ],

    volcanic_ridge: [
      {
        id: 'volcanic_1',
        districtId: 'volcanic_ridge',
        indexInDistrict: 0,
        name: 'Encosta dos Drops & Pickys',
        subtitle: 'Ameaça 1 · Savana Ígnea · Ensolarado (+6 Fogo)',
        description:
          'Sol escaldante amplifica chamas (+6 Fogo). Drops lançam Faíscas Térmicas enquanto Pickys defendem seu território.',
        mapSize: 12,
        weather: 'sunny',
        layoutId: 'volcanic_rim',
        primaryObjective: 'Dispersar os Drops e Pickys da encosta.',
        secondaryChallengeId: 'no_deaths',
        secondaryChallengeLabel: 'Nenhum herói aliado abatido durante a arena.',
        secondaryGoldBonus: 20,
        guaranteedGold: 30,
        guaranteedLootSlots: 1,
        enemies: [
          { family: 'deserto_savana', subclass: 'drops', label: 'Drops 1', hpScale: 0.82, damageScale: 0.84 },
          { family: 'deserto_savana', subclass: 'drops', label: 'Drops 2', hpScale: 0.82, damageScale: 0.84 },
          { family: 'deserto_savana', subclass: 'drops', label: 'Drops 3', hpScale: 0.82, damageScale: 0.84 },
          { family: 'deserto_savana', subclass: 'picky', label: 'Picky Territorial 1', hpScale: 0.82, damageScale: 0.84 },
          { family: 'deserto_savana', subclass: 'picky', label: 'Picky Territorial 2', hpScale: 0.82, damageScale: 0.84 },
        ],
      },
      {
        id: 'volcanic_2',
        districtId: 'volcanic_ridge',
        indexInDistrict: 1,
        name: 'Fumarola dos Pickys Frenéticos',
        subtitle: 'Ameaça 2 · Bicada Frenética · Combustão',
        description:
          'Um bando territorial de Pickys desfere sequências rápidas de bicadas apoiado por Drops incandescentes.',
        mapSize: 12,
        weather: 'sunny',
        layoutId: 'volcanic_rim',
        primaryObjective: 'Conter os Pickys e Drops nas fumarolas.',
        secondaryChallengeId: 'speed_5_rounds',
        secondaryChallengeLabel: 'Vencer o combate em até 5 rodadas.',
        secondaryGoldBonus: 25,
        guaranteedGold: 36,
        guaranteedLootSlots: 1,
        enemies: [
          { family: 'deserto_savana', subclass: 'picky', label: 'Picky Alfa [Alfa]', hpScale: 1.04, damageScale: 0.96, rdBonus: 1 },
          { family: 'deserto_savana', subclass: 'picky', label: 'Picky 1', hpScale: 0.8, damageScale: 0.84 },
          { family: 'deserto_savana', subclass: 'picky', label: 'Picky 2', hpScale: 0.8, damageScale: 0.84 },
          { family: 'deserto_savana', subclass: 'drops', label: 'Drops 1', hpScale: 0.8, damageScale: 0.84 },
          { family: 'deserto_savana', subclass: 'drops', label: 'Drops 2', hpScale: 0.8, damageScale: 0.84 },
        ],
      },
      {
        id: 'volcanic_3',
        districtId: 'volcanic_ridge',
        indexInDistrict: 2,
        name: 'Formigueiro de Andre em Sograt (Resgate)',
        subtitle: 'Ameaça 3 · Missão de Resgate · Enxame & Chutar Areia',
        description:
          'Um combatente capturado aguarda resgate cercado por um enxame de formigas gigantes Andre que chutam areia nos olhos (-3 DC).',
        mapSize: 12,
        weather: 'sunny',
        layoutId: 'volcanic_bridge',
        primaryObjective: 'Derrotar o enxame de Andres e libertar o aliado.',
        secondaryChallengeId: 'no_deaths',
        secondaryChallengeLabel: 'Nenhum herói aliado abatido durante a arena.',
        secondaryGoldBonus: 30,
        rescueHeroReward: true,
        guaranteedGold: 42,
        guaranteedLootSlots: 1,
        enemies: [
          { family: 'deserto_savana', subclass: 'andre', label: 'Andre Soldado [Alfa]', hpScale: 0.98, damageScale: 0.94, rdBonus: 1 },
          { family: 'deserto_savana', subclass: 'andre', label: 'Andre 1', hpScale: 0.86, damageScale: 0.86 },
          { family: 'deserto_savana', subclass: 'andre', label: 'Andre 2', hpScale: 0.86, damageScale: 0.86 },
          { family: 'deserto_savana', subclass: 'filhote_lobo_deserto', label: 'Lobo das Dunas', hpScale: 0.84, damageScale: 0.86 },
          { family: 'deserto_savana', subclass: 'drops', label: 'Drops Ígneo', hpScale: 0.82, damageScale: 0.85 },
        ],
      },
      {
        id: 'volcanic_4',
        districtId: 'volcanic_ridge',
        indexInDistrict: 3,
        name: 'Cactal dos Mukas & Andres',
        subtitle: 'Ameaça 4 · Varredura de Espinhos · Deserto de Sograt',
        description:
          'Mukas varrem 3 caselas frontais com espinhos e disparam agulhas à distância enquanto Andres fecham a ponte.',
        mapSize: 14,
        weather: 'sunny',
        layoutId: 'volcanic_bridge',
        primaryObjective: 'Atravessar o cactal e neutralizar os Mukas e Andres.',
        secondaryChallengeId: 'pit_push_trigger',
        secondaryChallengeLabel: 'Empurrar ao menos 1 inimigo em um Fosso de Espinhos.',
        secondaryGoldBonus: 35,
        guaranteedGold: 50,
        guaranteedLootSlots: 2,
        enemies: [
          { family: 'deserto_savana', subclass: 'muka', label: 'Muka Espinhoso [Alfa]', hpScale: 1.0, damageScale: 0.96, rdBonus: 1 },
          { family: 'deserto_savana', subclass: 'muka', label: 'Muka 1', hpScale: 0.88, damageScale: 0.88 },
          { family: 'deserto_savana', subclass: 'andre', label: 'Andre 1', hpScale: 0.86, damageScale: 0.86 },
          { family: 'deserto_savana', subclass: 'andre', label: 'Andre 2', hpScale: 0.86, damageScale: 0.86 },
          { family: 'deserto_savana', subclass: 'condor', label: 'Condor de Sograt', hpScale: 0.86, damageScale: 0.88 },
        ],
      },
      {
        id: 'volcanic_5',
        districtId: 'volcanic_ridge',
        indexInDistrict: 4,
        name: 'Estouro dos PecoPecos & Mukas',
        subtitle: 'Ameaça 5 · Carga Veloz (Mov 5) · Deserto de Sograt',
        description:
          'PecoPecos atravessam corredores retos em carga flamejante enquanto Mukas cobrem a retaguarda com agulhas perfurantes.',
        mapSize: 14,
        weather: 'sunny',
        layoutId: 'volcanic_caldera',
        primaryObjective: 'Conter o estouro dos PecoPecos e Mukas na caldeira.',
        secondaryChallengeId: 'speed_6_rounds',
        secondaryChallengeLabel: 'Vencer o combate em até 6 rodadas.',
        secondaryGoldBonus: 40,
        guaranteedGold: 58,
        guaranteedLootSlots: 2,
        enemies: [
          { family: 'deserto_savana', subclass: 'pecopeco', label: 'PecoPeco Corredor 1', hpScale: 0.98, damageScale: 0.94, rdBonus: 1 },
          { family: 'deserto_savana', subclass: 'pecopeco', label: 'PecoPeco Corredor 2', hpScale: 0.92, damageScale: 0.92 },
          { family: 'deserto_savana', subclass: 'muka', label: 'Muka Guardião', hpScale: 0.92, damageScale: 0.92 },
          { family: 'deserto_savana', subclass: 'andre', label: 'Andre Batedor 1', hpScale: 0.88, damageScale: 0.88 },
          { family: 'deserto_savana', subclass: 'andre', label: 'Andre Batedor 2', hpScale: 0.88, damageScale: 0.88 },
        ],
      },
      {
        id: 'volcanic_6',
        districtId: 'volcanic_ridge',
        indexInDistrict: 5,
        name: 'Trono do PecoPeco Alfa de Sograt',
        subtitle: 'Ameaça 6 · Mini-Chefe de Sograt + Mukas & Andres',
        description:
          'O PecoPeco Alfa governa as dunas escaldantes cercado por Mukas espinhosos, formigas Andre e um Condor predador.',
        mapSize: 14,
        weather: 'sunny',
        layoutId: 'volcanic_boss',
        primaryObjective: 'Derrotar o PecoPeco Alfa e conquistar o Deserto de Sograt!',
        secondaryChallengeId: 'denial_profane_throne',
        secondaryChallengeLabel: 'Impedir que o Chefe termine mais de 2 turnos sobre o Trono.',
        secondaryGoldBonus: 70,
        guaranteedGold: 100,
        guaranteedLootSlots: 2,
        isBossArena: true,
        enemies: [
          {
            family: 'deserto_savana',
            subclass: 'pecopeco',
            label: 'PecoPeco Alfa de Sograt',
            isBoss: true,
            hpScale: 1.75,
            damageScale: 1.04,
            rdBonus: 3,
            forcedPos: { x: 8, z: 7 },
          },
          { family: 'deserto_savana', subclass: 'muka', label: 'Muka da Escolta 1', hpScale: 0.9, damageScale: 0.88 },
          { family: 'deserto_savana', subclass: 'muka', label: 'Muka da Escolta 2', hpScale: 0.9, damageScale: 0.88 },
          { family: 'deserto_savana', subclass: 'andre', label: 'Andre da Escolta 1', hpScale: 0.86, damageScale: 0.86 },
          { family: 'deserto_savana', subclass: 'andre', label: 'Andre da Escolta 2', hpScale: 0.86, damageScale: 0.86 },
          { family: 'deserto_savana', subclass: 'condor', label: 'Condor Vigia', hpScale: 0.86, damageScale: 0.88 },
        ],
      },
    ],

    wind_forest: [
      {
        id: 'forest_1',
        districtId: 'wind_forest',
        indexInDistrict: 0,
        name: 'Orla dos Porings & Lunáticos',
        subtitle: 'Ameaça 1 · Campos da Orla · Tempestade',
        description:
          'Vendavais atrapalham disparos à distância (-3 DC) enquanto Porings, Fabres e Lunáticos defendem a entrada da mata.',
        mapSize: 10,
        weather: 'storm',
        layoutId: 'forest_edge',
        primaryObjective: 'Neutralizar o bando da orla da floresta.',
        secondaryChallengeId: 'no_deaths',
        secondaryChallengeLabel: 'Nenhum herói aliado abatido durante a arena.',
        secondaryGoldBonus: 20,
        guaranteedGold: 30,
        guaranteedLootSlots: 1,
        enemies: [
          { family: 'campos_prontera', subclass: 'lunatico', label: 'Lunático [Alfa]', hpScale: 0.94, damageScale: 0.92 },
          { family: 'campos_prontera', subclass: 'poring', label: 'Poring 1', hpScale: 0.82, damageScale: 0.82 },
          { family: 'campos_prontera', subclass: 'poring', label: 'Poring 2', hpScale: 0.82, damageScale: 0.82 },
          { family: 'campos_prontera', subclass: 'fabre', label: 'Fabre 1', hpScale: 0.82, damageScale: 0.82 },
          { family: 'campos_prontera', subclass: 'fabre', label: 'Fabre 2', hpScale: 0.82, damageScale: 0.82 },
        ],
      },
      {
        id: 'forest_2',
        districtId: 'wind_forest',
        indexInDistrict: 1,
        name: 'Enxame de Chonchons & Pupas',
        subtitle: 'Ameaça 2 · Voo Rasante · Metamorfose',
        description:
          'Chonchons atravessam as linhas com Voo Rasante sem sofrer reações enquanto Pupas amadurecem na copa.',
        mapSize: 12,
        weather: 'storm',
        layoutId: 'forest_canopy',
        primaryObjective: 'Eliminar os Chonchons e impedir a eclosão das Pupas.',
        secondaryChallengeId: 'speed_5_rounds',
        secondaryChallengeLabel: 'Vencer o combate em até 5 rodadas.',
        secondaryGoldBonus: 25,
        guaranteedGold: 36,
        guaranteedLootSlots: 1,
        enemies: [
          { family: 'campos_prontera', subclass: 'chonchon', label: 'Chonchon Alfa [Alfa]', hpScale: 1.0, damageScale: 0.95, rdBonus: 1 },
          { family: 'campos_prontera', subclass: 'chonchon', label: 'Chonchon 1', hpScale: 0.8, damageScale: 0.84 },
          { family: 'campos_prontera', subclass: 'chonchon', label: 'Chonchon 2', hpScale: 0.8, damageScale: 0.84 },
          { family: 'campos_prontera', subclass: 'pupa', label: 'Pupa da Copa 1', hpScale: 0.9, damageScale: 0.9 },
          { family: 'campos_prontera', subclass: 'pupa', label: 'Pupa da Copa 2', hpScale: 0.9, damageScale: 0.9 },
        ],
      },
      {
        id: 'forest_3',
        districtId: 'wind_forest',
        indexInDistrict: 2,
        name: 'Maré de Esporos em Payon (Resgate)',
        subtitle: 'Ameaça 3 · Missão de Resgate · Muitos Esporos & Rabos de Verme',
        description:
          'Um batedor prisioneiro está cercado por numerosos Esporos soníferos e Rabos de Verme que aceleram ao sentir qualquer magia.',
        mapSize: 12,
        weather: 'storm',
        layoutId: 'forest_glade',
        primaryObjective: 'Romper o cerco dos Esporos e libertar o aliado.',
        secondaryChallengeId: 'no_deaths',
        secondaryChallengeLabel: 'Nenhum herói aliado abatido durante a arena.',
        secondaryGoldBonus: 30,
        rescueHeroReward: true,
        guaranteedGold: 42,
        guaranteedLootSlots: 1,
        enemies: [
          { family: 'floresta_pantano', subclass: 'esporo', label: 'Esporo 1', hpScale: 0.84, damageScale: 0.86 },
          { family: 'floresta_pantano', subclass: 'esporo', label: 'Esporo 2', hpScale: 0.84, damageScale: 0.86 },
          { family: 'floresta_pantano', subclass: 'esporo', label: 'Esporo 3', hpScale: 0.84, damageScale: 0.86 },
          { family: 'floresta_pantano', subclass: 'esporo', label: 'Esporo 4', hpScale: 0.84, damageScale: 0.86 },
          { family: 'floresta_pantano', subclass: 'rabo_de_verme', label: 'Rabo de Verme 1', hpScale: 0.88, damageScale: 0.88 },
          { family: 'floresta_pantano', subclass: 'rabo_de_verme', label: 'Rabo de Verme 2', hpScale: 0.88, damageScale: 0.88 },
        ],
      },
      {
        id: 'forest_4',
        districtId: 'wind_forest',
        indexInDistrict: 3,
        name: 'Emboscada de Jiboias & Esporos',
        subtitle: 'Ameaça 4 · Veneno & Constrição · Arredores de Payon',
        description:
          'Jiboias peçonhentas enraízam heróis enquanto um grande bando de Esporos e Rabos de Verme fecham a clareira.',
        mapSize: 14,
        weather: 'storm',
        layoutId: 'forest_canopy',
        primaryObjective: 'Sobreviver à emboscada das Jiboias e Esporos.',
        secondaryChallengeId: 'speed_6_rounds',
        secondaryChallengeLabel: 'Vencer o combate em até 6 rodadas.',
        secondaryGoldBonus: 35,
        guaranteedGold: 50,
        guaranteedLootSlots: 2,
        enemies: [
          { family: 'floresta_pantano', subclass: 'jiboia', label: 'Jiboia Caçadora [Alfa]', hpScale: 1.0, damageScale: 0.94, rdBonus: 1 },
          { family: 'floresta_pantano', subclass: 'jiboia', label: 'Jiboia 1', hpScale: 0.88, damageScale: 0.88 },
          { family: 'floresta_pantano', subclass: 'esporo', label: 'Esporo 1', hpScale: 0.84, damageScale: 0.86 },
          { family: 'floresta_pantano', subclass: 'esporo', label: 'Esporo 2', hpScale: 0.84, damageScale: 0.86 },
          { family: 'floresta_pantano', subclass: 'esporo', label: 'Esporo 3', hpScale: 0.84, damageScale: 0.86 },
          { family: 'floresta_pantano', subclass: 'rabo_de_verme', label: 'Rabo de Verme', hpScale: 0.88, damageScale: 0.88 },
        ],
      },
      {
        id: 'forest_5',
        districtId: 'wind_forest',
        indexInDistrict: 4,
        name: 'Vanguarda de Besouros-Chifre & Miasma',
        subtitle: 'Ameaça 5 · Tanques RD 16 & Esporos Venenosos',
        description:
          'Besouros-Chifre blindados investem em linha reta apoiados por Esporos Venenosos e Jiboias nos Arredores de Payon.',
        mapSize: 14,
        weather: 'storm',
        layoutId: 'forest_glade',
        primaryObjective: 'Romper a muralha de Besouros-Chifre e Esporos Venenosos.',
        secondaryChallengeId: 'no_deaths',
        secondaryChallengeLabel: 'Nenhum herói aliado abatido durante a arena.',
        secondaryGoldBonus: 40,
        guaranteedGold: 58,
        guaranteedLootSlots: 2,
        enemies: [
          { family: 'floresta_pantano', subclass: 'besouro_chifre', label: 'Besouro-Chifre 1', hpScale: 0.98, damageScale: 0.94, rdBonus: 1 },
          { family: 'floresta_pantano', subclass: 'besouro_chifre', label: 'Besouro-Chifre 2', hpScale: 0.92, damageScale: 0.92 },
          { family: 'floresta_pantano', subclass: 'esporo_venenoso', label: 'Esporo Venenoso 1', hpScale: 0.9, damageScale: 0.9 },
          { family: 'floresta_pantano', subclass: 'esporo', label: 'Esporo 1', hpScale: 0.86, damageScale: 0.86 },
          { family: 'floresta_pantano', subclass: 'jiboia', label: 'Jiboia Emboscadora', hpScale: 0.9, damageScale: 0.9 },
        ],
      },
      {
        id: 'forest_6',
        districtId: 'wind_forest',
        indexInDistrict: 5,
        name: 'Santuário do Salgueiro Ancião',
        subtitle: 'Ameaça 6 · Mini-Chefe Piromante (Nv 20) + Payon',
        description:
          'O Salgueiro Ancião incendeia áreas 3×3 por 2 rodadas e arremessa rochas telecinéticas escoltado por Besouro-Chifre, Esporos Venenosos e Esporos.',
        mapSize: 14,
        weather: 'storm',
        layoutId: 'forest_boss',
        primaryObjective: 'Abater o Salgueiro Ancião e dominar os Arredores de Payon!',
        secondaryChallengeId: 'no_deaths',
        secondaryChallengeLabel: 'Nenhum herói aliado abatido diante do Mini-Chefe.',
        secondaryGoldBonus: 65,
        guaranteedGold: 95,
        guaranteedLootSlots: 2,
        isBossArena: true,
        enemies: [
          {
            family: 'floresta_pantano',
            subclass: 'salgueiro_anciao',
            label: 'Salgueiro Ancião de Payon',
            isBoss: true,
            hpScale: 1.4,
            damageScale: 1.0,
            rdBonus: 2,
            forcedPos: { x: 10, z: 7 },
          },
          { family: 'floresta_pantano', subclass: 'besouro_chifre', label: 'Besouro-Chifre Guardião', hpScale: 0.9, damageScale: 0.88 },
          { family: 'floresta_pantano', subclass: 'esporo_venenoso', label: 'Esporo Venenoso', hpScale: 0.88, damageScale: 0.88 },
          { family: 'floresta_pantano', subclass: 'esporo', label: 'Esporo 1', hpScale: 0.85, damageScale: 0.85 },
          { family: 'floresta_pantano', subclass: 'esporo', label: 'Esporo 2', hpScale: 0.85, damageScale: 0.85 },
          { family: 'floresta_pantano', subclass: 'rabo_de_verme', label: 'Rabo de Verme Sentinela', hpScale: 0.88, damageScale: 0.88 },
        ],
      },
    ],
  };

  // Apply -40% gold reward tuning across all Act 1 mission cards
  const scaleGold = (amt: number) => Math.max(1, Math.round(amt * 0.6));
  return Object.fromEntries(
    (Object.entries(raw) as Array<[DistrictId, ArenaMissionCard[]]>).map(([id, cards]) => [
      id,
      cards.map((c) => ({
        ...c,
        guaranteedGold: scaleGold(c.guaranteedGold),
        secondaryGoldBonus: scaleGold(c.secondaryGoldBonus),
      })),
    ]),
  ) as Record<DistrictId, ArenaMissionCard[]>;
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
      name: 'Esgotos de Prontera',
      subtitle: 'Bioma Terra/Sombrio · Clima Caverna · 10 Atos',
      themeDesc:
        'Galerias estreitas reduzem a esquiva geral (-3 ESQ). Habitada por Besouros-Ladrões, Poporings ácidos, Zumbis pútridos e Esporos Venenosos.',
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
      name: 'Arredores de Prontera',
      subtitle: 'Bioma Água/Vento · Clima Nevasca · 10 Atos',
      themeDesc:
        'Nevasca reduz -3 ESQ e fortalece Água (+6). Lar de Porings, Lunáticos, Mandrágoras sentinelas, Creamys teleportadoras e Yoyos.',
      biomeElement: 'Água',
      weather: 'blizzard',
      weakTo: 'Fogo / Vento',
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
      name: 'Deserto de Sograt',
      subtitle: 'Bioma Fogo/Terra · Clima Ensolarado · 10 Atos',
      themeDesc:
        'Calor solar intenso amplifica Fogo (+6). Habitada por Drops, Pickys, formigas Andre, cactos Muka e PecoPecos em carga veloz.',
      biomeElement: 'Fogo',
      weather: 'sunny',
      weakTo: 'Água / Fogo',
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
      name: 'Arredores de Payon',
      subtitle: 'Bioma Terra/Planta · Clima Tempestade · 10 Atos',
      themeDesc:
        'Florestas densas repletas de Esporos, Rabos de Verme, Jiboias, Besouros-Chifre blindados, Esporos Venenosos e o temível Salgueiro Ancião.',
      biomeElement: 'Vento',
      weather: 'storm',
      weakTo: 'Fogo / Vento',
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
