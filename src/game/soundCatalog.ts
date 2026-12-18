import { ArenaBiome, BgmTrackId, SoundCatalogKey, SoundEventType } from './types';

export type SoundCategoryId =
  | 'combat_weapons'
  | 'magic_skills'
  | 'items_progression'
  | 'ui_turns'
  | 'bgm_menus'
  | 'bgm_arenas';

export interface SoundCategoryMeta {
  id: SoundCategoryId;
  label: string;
  shortLabel: string;
  description: string;
  isBgm: boolean;
}

export interface SoundCatalogEntry {
  key: SoundCatalogKey;
  kind: 'sfx' | 'bgm';
  category: SoundCategoryId;
  name: string;
  whenItPlays: string;
  /** True when the game ships with a built-in Web Audio procedural sound for this event */
  hasOriginalProcedural: boolean;
  /** Optional fallback sound key used if no custom audio is uploaded for this slot */
  fallbackKey?: SoundCatalogKey;
  /** Suggested filename for batch auto-matching */
  expectedFilename: string;
  /** Additional normalized tokens accepted during batch drag-and-drop upload */
  aliases: string[];
}

export const SOUND_CATEGORY_ORDER: SoundCategoryId[] = [
  'combat_weapons',
  'magic_skills',
  'items_progression',
  'ui_turns',
  'bgm_menus',
  'bgm_arenas',
];

export const SOUND_CATEGORY_META: Record<SoundCategoryId, SoundCategoryMeta> = {
  combat_weapons: {
    id: 'combat_weapons',
    label: 'Combate & Armas',
    shortLabel: 'Combate',
    description: 'Golpes corpo a corpo, projéteis, críticos, esquivas, recargas e abates.',
    isBgm: false,
  },
  magic_skills: {
    id: 'magic_skills',
    label: 'Magias & Habilidades',
    shortLabel: 'Magias',
    description: 'Lançamentos elementais, curas, buffs, debuffs, explosões, invocações e reações.',
    isBgm: false,
  },
  items_progression: {
    id: 'items_progression',
    label: 'Itens, Vila & Progressão',
    shortLabel: 'Itens & Vila',
    description: 'Poções, equipamentos, compras no mercado, forja, subida de nível e baús.',
    isBgm: false,
  },
  ui_turns: {
    id: 'ui_turns',
    label: 'Interface & Turnos',
    shortLabel: 'Interface',
    description: 'Seleção, passos no tabuleiro, rolagem de dados, início de turno, vitória e derrota.',
    isBgm: false,
  },
  bgm_menus: {
    id: 'bgm_menus',
    label: 'Trilhas de Menus & Hubs',
    shortLabel: 'BGM Menus',
    description: 'Músicas ambientes em loop para o menu inicial, acampamento, torre e vila.',
    isBgm: true,
  },
  bgm_arenas: {
    id: 'bgm_arenas',
    label: 'Trilhas de Mapas & Chefes',
    shortLabel: 'BGM Mapas',
    description: 'Trilhas de batalha por bioma, confrontos contra MVPs e temas pós-combate.',
    isBgm: true,
  },
};

export const SOUND_CATALOG: SoundCatalogEntry[] = [
  // =========================================================================
  // 1. COMBATE & ARMAS
  // =========================================================================
  {
    key: 'sword',
    kind: 'sfx',
    category: 'combat_weapons',
    name: 'Corte de Espada / Corpo a Corpo',
    whenItPlays: 'Ao desferir ataques físicos corpo a corpo (espadas, adagas, machados, garras e ataques básicos de monstros).',
    hasOriginalProcedural: true,
    expectedFilename: 'sword.mp3',
    aliases: ['espada', 'melee', 'slash', 'corte', 'ataque_fisico'],
  },
  {
    key: 'skill_heavy_melee',
    kind: 'sfx',
    category: 'combat_weapons',
    name: 'Golpe Pesado / Impacto de Habilidade Física',
    whenItPlays: 'Ao executar golpes físicos pesados de classe (Golpe Fulminante, Impacto Explosivo, Fúria, Golpe de Machado).',
    hasOriginalProcedural: true,
    fallbackKey: 'sword',
    expectedFilename: 'skill_heavy_melee.mp3',
    aliases: ['heavy_melee', 'golpe_pesado', 'bash', 'golpe_fulminante'],
  },
  {
    key: 'shield_bash',
    kind: 'sfx',
    category: 'combat_weapons',
    name: 'Escudada / Empurrão',
    whenItPlays: 'Ao usar golpes de escudo, manobras de Empurrar/Rasteira e investidas pesadas.',
    hasOriginalProcedural: true,
    expectedFilename: 'shield_bash.mp3',
    aliases: ['escudo', 'empurrao', 'shove', 'shield'],
  },
  {
    key: 'bow',
    kind: 'sfx',
    category: 'combat_weapons',
    name: 'Disparo de Arco / Besta',
    whenItPlays: 'Ao disparar flechas, virotes ou dardos de atacantes à distância.',
    hasOriginalProcedural: true,
    expectedFilename: 'bow.mp3',
    aliases: ['arco', 'flecha', 'arrow', 'besta', 'crossbow'],
  },
  {
    key: 'skill_bow_barrage',
    kind: 'sfx',
    category: 'combat_weapons',
    name: 'Rajada de Flechas / Disparo Especial',
    whenItPlays: 'Ao usar habilidades especiais de arqueiro (Rajada de Flechas, Chuva de Flechas, Disparo Violento).',
    hasOriginalProcedural: true,
    fallbackKey: 'bow',
    expectedFilename: 'skill_bow_barrage.mp3',
    aliases: ['rajada', 'double_strafe', 'bow_barrage', 'chuva_flechas'],
  },
  {
    key: 'arrow_hit',
    kind: 'sfx',
    category: 'combat_weapons',
    name: 'Impacto de Flecha / Dardo',
    whenItPlays: 'No instante em que uma flecha ou dardo acerta o alvo.',
    hasOriginalProcedural: true,
    expectedFilename: 'arrow_hit.mp3',
    aliases: ['acerto_flecha', 'flecha_hit', 'dart_hit'],
  },
  {
    key: 'gunshot',
    kind: 'sfx',
    category: 'combat_weapons',
    name: 'Disparo de Arma de Fogo',
    whenItPlays: 'Ao atirar com pistolas ou rifles do Justiceiro.',
    hasOriginalProcedural: true,
    expectedFilename: 'gunshot.mp3',
    aliases: ['tiro', 'pistola', 'rifle', 'gun', 'disparo'],
  },
  {
    key: 'bullet_hit',
    kind: 'sfx',
    category: 'combat_weapons',
    name: 'Impacto de Projétil Balístico',
    whenItPlays: 'No momento em que um tiro de pistola ou rifle atinge o inimigo.',
    hasOriginalProcedural: true,
    expectedFilename: 'bullet_hit.mp3',
    aliases: ['acerto_bala', 'bala_hit', 'tiro_hit'],
  },
  {
    key: 'reload_weapon',
    kind: 'sfx',
    category: 'combat_weapons',
    name: 'Recarregar Arma',
    whenItPlays: 'Ao usar a ação de recarregar besta, pistola ou rifle.',
    hasOriginalProcedural: true,
    expectedFilename: 'reload_weapon.mp3',
    aliases: ['reload', 'recarregar', 'recarga'],
  },
  {
    key: 'crit',
    kind: 'sfx',
    category: 'combat_weapons',
    name: 'Acerto Crítico',
    whenItPlays: 'Quando um ataque causa Dano Crítico (rolagem 1 na esquiva inimiga ou crítico garantido).',
    hasOriginalProcedural: true,
    expectedFilename: 'crit.mp3',
    aliases: ['critico', 'critical', 'crítico'],
  },
  {
    key: 'miss',
    kind: 'sfx',
    category: 'combat_weapons',
    name: 'Esquiva / Ataque Errado',
    whenItPlays: 'Quando o defensor esquiva do ataque ou resiste a uma manobra.',
    hasOriginalProcedural: true,
    expectedFilename: 'miss.mp3',
    aliases: ['esquiva', 'dodge', 'evade', 'erro', 'esquivou'],
  },
  {
    key: 'unit_death',
    kind: 'sfx',
    category: 'combat_weapons',
    name: 'Abate de Inimigo / Monstro',
    whenItPlays: 'Quando um inimigo ou monstro é derrotado (PV chega a 0).',
    hasOriginalProcedural: true,
    expectedFilename: 'unit_death.mp3',
    aliases: ['death', 'morte', 'abate', 'enemy_death', 'monster_death'],
  },
  {
    key: 'ally_death',
    kind: 'sfx',
    category: 'combat_weapons',
    name: 'Herói Aliado Caído',
    whenItPlays: 'Quando um personagem do seu grupo cai em combate.',
    hasOriginalProcedural: true,
    fallbackKey: 'unit_death',
    expectedFilename: 'ally_death.mp3',
    aliases: ['morte_aliado', 'hero_death', 'aliado_caido'],
  },

  // =========================================================================
  // 2. MAGIAS & HABILIDADES
  // =========================================================================
  {
    key: 'magic',
    kind: 'sfx',
    category: 'magic_skills',
    name: 'Lançamento de Magia (Padrão)',
    whenItPlays: 'Ao conjurar feitiços arcanos genéricos (ou como fallback para magias elementais sem som próprio).',
    hasOriginalProcedural: true,
    expectedFilename: 'magic.mp3',
    aliases: ['magia', 'cast', 'spell', 'feitico', 'arcano'],
  },
  {
    key: 'magic_hit',
    kind: 'sfx',
    category: 'magic_skills',
    name: 'Impacto Mágico',
    whenItPlays: 'Quando um projétil mágico acerta o alvo ou é refletido por escudo.',
    hasOriginalProcedural: true,
    expectedFilename: 'magic_hit.mp3',
    aliases: ['acerto_magia', 'spell_hit', 'impacto_magico'],
  },
  {
    key: 'skill_fire',
    kind: 'sfx',
    category: 'magic_skills',
    name: 'Magia de Fogo',
    whenItPlays: 'Ao lançar Lanças de Fogo, Bola de Fogo ou ataques mágicos do elemento Fogo.',
    hasOriginalProcedural: true,
    fallbackKey: 'magic',
    expectedFilename: 'skill_fire.mp3',
    aliases: ['fogo', 'fire', 'fireball', 'bola_de_fogo', 'lancas_fogo'],
  },
  {
    key: 'skill_water_ice',
    kind: 'sfx',
    category: 'magic_skills',
    name: 'Magia de Água / Gelo',
    whenItPlays: 'Ao lançar Lanças de Gelo, Rajada Congelante ou feitiços de Água.',
    hasOriginalProcedural: true,
    fallbackKey: 'magic',
    expectedFilename: 'skill_water_ice.mp3',
    aliases: ['agua', 'gelo', 'ice', 'water', 'frost', 'congelar'],
  },
  {
    key: 'skill_wind',
    kind: 'sfx',
    category: 'magic_skills',
    name: 'Magia de Vento / Relâmpago',
    whenItPlays: 'Ao lançar Relâmpago, Tempestade ou feitiços do elemento Vento.',
    hasOriginalProcedural: true,
    fallbackKey: 'magic',
    expectedFilename: 'skill_wind.mp3',
    aliases: ['vento', 'raio', 'relampago', 'wind', 'lightning', 'thunder'],
  },
  {
    key: 'skill_earth',
    kind: 'sfx',
    category: 'magic_skills',
    name: 'Magia de Terra / Petrificar',
    whenItPlays: 'Ao lançar Petrificar, Coluna de Pedra ou magias do elemento Terra.',
    hasOriginalProcedural: true,
    fallbackKey: 'magic',
    expectedFilename: 'skill_earth.mp3',
    aliases: ['terra', 'pedra', 'earth', 'stone', 'petrificar'],
  },
  {
    key: 'skill_holy',
    kind: 'sfx',
    category: 'magic_skills',
    name: 'Magia Sagrada / Luz Divina',
    whenItPlays: 'Ao conjurar Luz Divina, Revelação ou magias do elemento Sagrado.',
    hasOriginalProcedural: true,
    fallbackKey: 'magic',
    expectedFilename: 'skill_holy.mp3',
    aliases: ['sagrado', 'luz', 'holy', 'holy_light', 'divino'],
  },
  {
    key: 'skill_shadow_poison',
    kind: 'sfx',
    category: 'magic_skills',
    name: 'Magia Sombria / Veneno',
    whenItPlays: 'Ao usar Envenenar, Toque Necrótico ou habilidades Sombrias/Malditas.',
    hasOriginalProcedural: true,
    fallbackKey: 'magic',
    expectedFilename: 'skill_shadow_poison.mp3',
    aliases: ['sombrio', 'veneno', 'poison', 'shadow', 'maldito', 'dark'],
  },
  {
    key: 'heal',
    kind: 'sfx',
    category: 'magic_skills',
    name: 'Cura / Medicar',
    whenItPlays: 'Ao conjurar Curar, Medicar, recuperação em acampamento ou regeneração divina.',
    hasOriginalProcedural: true,
    expectedFilename: 'heal.mp3',
    aliases: ['cura', 'curar', 'medicar', 'healing', 'restaurar'],
  },
  {
    key: 'buff',
    kind: 'sfx',
    category: 'magic_skills',
    name: 'Buff / Postura Defensiva',
    whenItPlays: 'Ao ativar Bênção, Aumentar Agilidade, Escudo Sagrado, Vigor ou posturas de proteção.',
    hasOriginalProcedural: true,
    expectedFilename: 'buff.mp3',
    aliases: ['bencao', 'agilidade', 'aura', 'postura', 'protecao'],
  },
  {
    key: 'debuff_apply',
    kind: 'sfx',
    category: 'magic_skills',
    name: 'Debuff / Maldição / Provocar',
    whenItPlays: 'Ao usar Provocar, Diminuir Agilidade, Areia nos Olhos ou Gesto Zombeteiro.',
    hasOriginalProcedural: true,
    fallbackKey: 'buff',
    expectedFilename: 'debuff_apply.mp3',
    aliases: ['debuff', 'provocar', 'maldicao', 'curse', 'status_negativo'],
  },
  {
    key: 'explosion',
    kind: 'sfx',
    category: 'magic_skills',
    name: 'Explosão / Barril / Área de Fogo',
    whenItPlays: 'Quando um Barril Explosivo detona, Bola de Fogo explode em área ou monstro se autodestrói.',
    hasOriginalProcedural: true,
    expectedFilename: 'explosion.mp3',
    aliases: ['explosao', 'barril', 'boom', 'detonacao'],
  },
  {
    key: 'summon',
    kind: 'sfx',
    category: 'magic_skills',
    name: 'Invocação de Lacaios / MVP',
    whenItPlays: 'Quando um chefe MVP ou necromante invoca lacaios na arena.',
    hasOriginalProcedural: true,
    fallbackKey: 'magic',
    expectedFilename: 'summon.mp3',
    aliases: ['invocar', 'invocacao', 'lacaios', 'spawn', 'chamado'],
  },
  {
    key: 'dash_teleport',
    kind: 'sfx',
    category: 'magic_skills',
    name: 'Teleporte / Investida / Voo',
    whenItPlays: 'Ao usar Teleporte, Corrida & Salto, Mergulho Predatório ou habilidades de avanço rápido.',
    hasOriginalProcedural: true,
    fallbackKey: 'footstep',
    expectedFilename: 'dash_teleport.mp3',
    aliases: ['teleporte', 'teleport', 'dash', 'investida', 'salto'],
  },
  {
    key: 'reaction_trigger',
    kind: 'sfx',
    category: 'magic_skills',
    name: 'Reação / Preparar / Contra-Ataque',
    whenItPlays: 'Quando uma unidade armada em Preparar ou de reação intercepta um movimento inimigo.',
    hasOriginalProcedural: true,
    fallbackKey: 'turn_start',
    expectedFilename: 'reaction_trigger.mp3',
    aliases: ['reacao', 'preparar', 'overwatch', 'contra_ataque', 'alerta'],
  },
  {
    key: 'hazard_trigger',
    kind: 'sfx',
    category: 'magic_skills',
    name: 'Armadilha / Fosso / Perigo de Terreno',
    whenItPlays: 'Quando uma unidade cai em fosso, pisa em fogo ou escorrega no gelo.',
    hasOriginalProcedural: true,
    fallbackKey: 'shield_bash',
    expectedFilename: 'hazard_trigger.mp3',
    aliases: ['armadilha', 'fosso', 'trap', 'pit', 'perigo'],
  },

  // =========================================================================
  // 3. ITENS, VILA & PROGRESSÃO
  // =========================================================================
  {
    key: 'use_potion',
    kind: 'sfx',
    category: 'items_progression',
    name: 'Usar Poção / Consumível',
    whenItPlays: 'Ao beber Poção Vermelha, Azul, Antídoto ou consumível em combate, acampamento ou torre.',
    hasOriginalProcedural: true,
    fallbackKey: 'heal',
    expectedFilename: 'use_potion.mp3',
    aliases: ['pocao', 'potion', 'consumivel', 'beber', 'elixir'],
  },
  {
    key: 'equip_item',
    kind: 'sfx',
    category: 'items_progression',
    name: 'Equipar Arma / Armadura',
    whenItPlays: 'Ao equipar ou trocar armas, escudos, armaduras e acessórios nos heróis.',
    hasOriginalProcedural: true,
    expectedFilename: 'equip_item.mp3',
    aliases: ['equipar', 'equip', 'armadura', 'inventario'],
  },
  {
    key: 'shop_coin',
    kind: 'sfx',
    category: 'items_progression',
    name: 'Moedas / Compra e Venda no Mercado',
    whenItPlays: 'Ao comprar ou vender itens no Mercado, recrutar heróis ou aprimorar prédios da Vila.',
    hasOriginalProcedural: true,
    expectedFilename: 'shop_coin.mp3',
    aliases: ['moeda', 'coin', 'zeny', 'ouro', 'mercado', 'compra', 'venda', 'shop'],
  },
  {
    key: 'blacksmith_forge',
    kind: 'sfx',
    category: 'items_progression',
    name: 'Forja / Refino no Ferreiro',
    whenItPlays: 'Ao refinar equipamentos ou imbuir propriedades elementais no Ferreiro.',
    hasOriginalProcedural: true,
    expectedFilename: 'blacksmith_forge.mp3',
    aliases: ['ferreiro', 'forja', 'refino', 'bigorna', 'anvil', 'forge', 'refine'],
  },
  {
    key: 'level_up',
    kind: 'sfx',
    category: 'items_progression',
    name: 'Subir de Nível / Aprendizado',
    whenItPlays: 'Ao investir pontos de atributo, desbloquear/evoluir habilidades ou treinar no acampamento.',
    hasOriginalProcedural: true,
    expectedFilename: 'level_up.mp3',
    aliases: ['levelup', 'nivel', 'evoluir', 'habilidade', 'atributo'],
  },
  {
    key: 'reward_chest',
    kind: 'sfx',
    category: 'items_progression',
    name: 'Baú / Recompensa / Relíquia',
    whenItPlays: 'Ao abrir recompensas de batalha, coletar espólios ou resgatar itens do Baú Espiritual.',
    hasOriginalProcedural: true,
    expectedFilename: 'reward_chest.mp3',
    aliases: ['bau', 'chest', 'recompensa', 'loot', 'tesouro', 'reliquia'],
  },

  // =========================================================================
  // 4. INTERFACE & TURNOS
  // =========================================================================
  {
    key: 'select',
    kind: 'sfx',
    category: 'ui_turns',
    name: 'Selecionar Unidade / Habilidade',
    whenItPlays: 'Ao clicar em unidades no tabuleiro, habilidades da barra de ações ou caselas de alvo.',
    hasOriginalProcedural: true,
    expectedFilename: 'select.mp3',
    aliases: ['selecionar', 'cursor', 'hover', 'foco'],
  },
  {
    key: 'ui_click',
    kind: 'sfx',
    category: 'ui_turns',
    name: 'Clique de Botão / Navegação de Aba',
    whenItPlays: 'Ao alternar abas do menu principal, abrir modais ou confirmar opções da interface.',
    hasOriginalProcedural: true,
    fallbackKey: 'select',
    expectedFilename: 'ui_click.mp3',
    aliases: ['click', 'clique', 'botao', 'menu_click', 'aba'],
  },
  {
    key: 'ui_error',
    kind: 'sfx',
    category: 'ui_turns',
    name: 'Ação Inválida / Aviso',
    whenItPlays: 'Quando uma ação é bloqueada (sem PA/PM, fora de alcance, recarga ativa ou arquivo inválido).',
    hasOriginalProcedural: true,
    expectedFilename: 'ui_error.mp3',
    aliases: ['error', 'erro', 'invalido', 'bloqueado', 'cancel'],
  },
  {
    key: 'footstep',
    kind: 'sfx',
    category: 'ui_turns',
    name: 'Passos no Tabuleiro',
    whenItPlays: 'A cada casela percorrida durante a animação de movimento de heróis e monstros.',
    hasOriginalProcedural: true,
    expectedFilename: 'footstep.mp3',
    aliases: ['passos', 'passo', 'walk', 'andar', 'step'],
  },
  {
    key: 'dice',
    kind: 'sfx',
    category: 'ui_turns',
    name: 'Rolagem de Dados (d20)',
    whenItPlays: 'Quando o popup central de Esquiva Invertida ou rolagem de ataque gira o d20.',
    hasOriginalProcedural: true,
    expectedFilename: 'dice.mp3',
    aliases: ['dado', 'dados', 'd20', 'roll'],
  },
  {
    key: 'turn_start',
    kind: 'sfx',
    category: 'ui_turns',
    name: 'Início de Turno',
    whenItPlays: 'Ao passar a vez para a próxima unidade na barra de iniciativa.',
    hasOriginalProcedural: true,
    expectedFilename: 'turn_start.mp3',
    aliases: ['turno', 'vez', 'next_turn', 'iniciativa'],
  },
  {
    key: 'victory',
    kind: 'sfx',
    category: 'ui_turns',
    name: 'Fanfarra de Vitória',
    whenItPlays: 'No instante em que o grupo vence a batalha.',
    hasOriginalProcedural: true,
    expectedFilename: 'victory.mp3',
    aliases: ['vitoria', 'win', 'triunfo', 'fanfarra_vitoria'],
  },
  {
    key: 'defeat',
    kind: 'sfx',
    category: 'ui_turns',
    name: 'Acorde de Derrota',
    whenItPlays: 'No instante em que o grupo é derrotado em combate.',
    hasOriginalProcedural: true,
    expectedFilename: 'defeat.mp3',
    aliases: ['derrota', 'lose', 'game_over', 'fim_de_jogo'],
  },

  // =========================================================================
  // 5. TRILHAS DE MENUS & HUBS (BGM)
  // =========================================================================
  {
    key: 'bgm_menu',
    kind: 'bgm',
    category: 'bgm_menus',
    name: 'Tema do Menu Principal / Setup',
    whenItPlays: 'Em loop na tela inicial de montagem da arena, profissões, bestiário e sprites.',
    hasOriginalProcedural: false,
    expectedFilename: 'bgm_menu.mp3',
    aliases: ['menu_bgm', 'musica_menu', 'title', 'tema_principal', 'login'],
  },
  {
    key: 'bgm_camp',
    kind: 'bgm',
    category: 'bgm_menus',
    name: 'Tema do Acampamento / Hub da Campanha',
    whenItPlays: 'Em loop no hub da Campanha (Ato 1 — Prontera / Payon) entre combates.',
    hasOriginalProcedural: false,
    fallbackKey: 'bgm_menu',
    expectedFilename: 'bgm_camp.mp3',
    aliases: ['camp', 'acampamento', 'prontera_town', 'hub_campanha', 'cidade'],
  },
  {
    key: 'bgm_tower_hub',
    kind: 'bgm',
    category: 'bgm_menus',
    name: 'Tema da Torre Sem Fim (Hub)',
    whenItPlays: 'Em loop nas pausas entre andares da Torre Sem Fim.',
    hasOriginalProcedural: false,
    fallbackKey: 'bgm_camp',
    expectedFilename: 'bgm_tower_hub.mp3',
    aliases: ['torre', 'tower', 'endless_tower', 'torre_hub'],
  },
  {
    key: 'bgm_village',
    kind: 'bgm',
    category: 'bgm_menus',
    name: 'Tema da Vila / Mercado / Ferreiro',
    whenItPlays: 'Em loop ao abrir a Vila (edifícios permanentes, Santuário, Baú Espiritual e Mercado).',
    hasOriginalProcedural: false,
    fallbackKey: 'bgm_camp',
    expectedFilename: 'bgm_village.mp3',
    aliases: ['vila', 'village', 'mercado_bgm', 'taverna'],
  },

  // =========================================================================
  // 6. TRILHAS DE MAPAS, BIOMAS & CHEFES (BGM)
  // =========================================================================
  {
    key: 'bgm_combat_default',
    kind: 'bgm',
    category: 'bgm_arenas',
    name: 'Combate Padrão (Fallback de Batalha)',
    whenItPlays: 'Em loop durante qualquer batalha cujo bioma ainda não tenha música própria enviada.',
    hasOriginalProcedural: false,
    expectedFilename: 'bgm_combat_default.mp3',
    aliases: ['combat', 'battle', 'batalha', 'combate', 'arena_default'],
  },
  {
    key: 'bgm_boss',
    kind: 'bgm',
    category: 'bgm_arenas',
    name: 'Batalha contra MVP / Chefe',
    whenItPlays: 'Em loop automaticamente sempre que houver um Chefe/MVP vivo na arena (prioridade máxima).',
    hasOriginalProcedural: false,
    fallbackKey: 'bgm_combat_default',
    expectedFilename: 'bgm_boss.mp3',
    aliases: ['boss', 'mvp', 'chefe', 'batalha_chefe', 'angeling_boss'],
  },
  {
    key: 'bgm_prontera_meadow',
    kind: 'bgm',
    category: 'bgm_arenas',
    name: 'Campos de Prontera (Prado)',
    whenItPlays: 'Em loop nas batalhas do bioma Campos de Prontera.',
    hasOriginalProcedural: false,
    fallbackKey: 'bgm_combat_default',
    expectedFilename: 'bgm_prontera_meadow.mp3',
    aliases: ['prontera_meadow', 'campos_prontera', 'prado'],
  },
  {
    key: 'bgm_prontera_woods',
    kind: 'bgm',
    category: 'bgm_arenas',
    name: 'Bosque de Prontera',
    whenItPlays: 'Em loop nas batalhas do bioma Bosque de Prontera.',
    hasOriginalProcedural: false,
    fallbackKey: 'bgm_combat_default',
    expectedFilename: 'bgm_prontera_woods.mp3',
    aliases: ['prontera_woods', 'bosque_prontera', 'bosque'],
  },
  {
    key: 'bgm_prontera_sewers',
    kind: 'bgm',
    category: 'bgm_arenas',
    name: 'Esgotos de Prontera',
    whenItPlays: 'Em loop nas batalhas dos Esgotos de Prontera (Besouros-Ladrões e subsolo).',
    hasOriginalProcedural: false,
    fallbackKey: 'bgm_combat_default',
    expectedFilename: 'bgm_prontera_sewers.mp3',
    aliases: ['prontera_sewers', 'esgotos', 'esgoto', 'sewers', 'culvert'],
  },
  {
    key: 'bgm_climax_sanctuary',
    kind: 'bgm',
    category: 'bgm_arenas',
    name: 'Santuário do Clímax',
    whenItPlays: 'Em loop no bioma Santuário Sagrado.',
    hasOriginalProcedural: false,
    fallbackKey: 'bgm_combat_default',
    expectedFilename: 'bgm_climax_sanctuary.mp3',
    aliases: ['climax_sanctuary', 'santuario', 'sanctuary'],
  },
  {
    key: 'bgm_climax_profane',
    kind: 'bgm',
    category: 'bgm_arenas',
    name: 'Trono Profano / Ruínas Sombrias',
    whenItPlays: 'Em loop no bioma Trono Profano.',
    hasOriginalProcedural: false,
    fallbackKey: 'bgm_combat_default',
    expectedFilename: 'bgm_climax_profane.mp3',
    aliases: ['climax_profane', 'profano', 'trono_profano'],
  },
  {
    key: 'bgm_payon_fields',
    kind: 'bgm',
    category: 'bgm_arenas',
    name: 'Campos de Payon',
    whenItPlays: 'Em loop nas batalhas dos Campos de Payon.',
    hasOriginalProcedural: false,
    fallbackKey: 'bgm_combat_default',
    expectedFilename: 'bgm_payon_fields.mp3',
    aliases: ['payon_fields', 'campos_payon', 'payon'],
  },
  {
    key: 'bgm_payon_clearing',
    kind: 'bgm',
    category: 'bgm_arenas',
    name: 'Clareira de Payon',
    whenItPlays: 'Em loop nas batalhas da Clareira de Payon.',
    hasOriginalProcedural: false,
    fallbackKey: 'bgm_combat_default',
    expectedFilename: 'bgm_payon_clearing.mp3',
    aliases: ['payon_clearing', 'clareira_payon'],
  },
  {
    key: 'bgm_payon_cave',
    kind: 'bgm',
    category: 'bgm_arenas',
    name: 'Caverna de Payon',
    whenItPlays: 'Em loop nas batalhas da Caverna de Payon (mortos-vivos e subsolo).',
    hasOriginalProcedural: false,
    fallbackKey: 'bgm_combat_default',
    expectedFilename: 'bgm_payon_cave.mp3',
    aliases: ['payon_cave', 'caverna_payon'],
  },
  {
    key: 'bgm_payon_temple',
    kind: 'bgm',
    category: 'bgm_arenas',
    name: 'Templo de Payon',
    whenItPlays: 'Em loop nas batalhas do Templo de Payon.',
    hasOriginalProcedural: false,
    fallbackKey: 'bgm_combat_default',
    expectedFilename: 'bgm_payon_temple.mp3',
    aliases: ['payon_temple', 'templo_payon'],
  },
  {
    key: 'bgm_biome_forest',
    kind: 'bgm',
    category: 'bgm_arenas',
    name: 'Bioma Floresta (Arena Livre)',
    whenItPlays: 'Em loop nas batalhas livres do bioma Floresta.',
    hasOriginalProcedural: false,
    fallbackKey: 'bgm_combat_default',
    expectedFilename: 'bgm_biome_forest.mp3',
    aliases: ['forest', 'floresta'],
  },
  {
    key: 'bgm_biome_snow',
    kind: 'bgm',
    category: 'bgm_arenas',
    name: 'Bioma Neve / Montanha Gelada',
    whenItPlays: 'Em loop nas batalhas livres do bioma Neve.',
    hasOriginalProcedural: false,
    fallbackKey: 'bgm_combat_default',
    expectedFilename: 'bgm_biome_snow.mp3',
    aliases: ['snow', 'neve', 'gelo_mapa', 'lutie'],
  },
  {
    key: 'bgm_biome_cavern',
    kind: 'bgm',
    category: 'bgm_arenas',
    name: 'Bioma Caverna / Masmorra',
    whenItPlays: 'Em loop nas batalhas livres do bioma Caverna.',
    hasOriginalProcedural: false,
    fallbackKey: 'bgm_combat_default',
    expectedFilename: 'bgm_biome_cavern.mp3',
    aliases: ['cavern', 'caverna', 'dungeon', 'masmorra'],
  },
  {
    key: 'bgm_biome_volcanic',
    kind: 'bgm',
    category: 'bgm_arenas',
    name: 'Bioma Vulcânico / Lava',
    whenItPlays: 'Em loop nas batalhas livres do bioma Vulcânico.',
    hasOriginalProcedural: false,
    fallbackKey: 'bgm_combat_default',
    expectedFilename: 'bgm_biome_volcanic.mp3',
    aliases: ['volcanic', 'vulcao', 'vulcanico', 'lava'],
  },
  {
    key: 'bgm_victory_theme',
    kind: 'bgm',
    category: 'bgm_arenas',
    name: 'Música de Tela de Vitória',
    whenItPlays: 'Em loop na tela de resumo de vitória e escolha de recompensas pós-batalha.',
    hasOriginalProcedural: false,
    expectedFilename: 'bgm_victory_theme.mp3',
    aliases: ['victory_bgm', 'musica_vitoria', 'victory_theme'],
  },
  {
    key: 'bgm_defeat_theme',
    kind: 'bgm',
    category: 'bgm_arenas',
    name: 'Música de Tela de Derrota',
    whenItPlays: 'Em loop quando o modal de derrota aparece ao final da batalha.',
    hasOriginalProcedural: false,
    expectedFilename: 'bgm_defeat_theme.mp3',
    aliases: ['defeat_bgm', 'musica_derrota', 'defeat_theme'],
  },
];

const ENTRY_BY_KEY = new Map<SoundCatalogKey, SoundCatalogEntry>(
  SOUND_CATALOG.map((entry) => [entry.key, entry]),
);

export function getSoundCatalogEntry(key: SoundCatalogKey): SoundCatalogEntry | undefined {
  return ENTRY_BY_KEY.get(key);
}

export function getBgmTrackForArenaBiome(biome: ArenaBiome): BgmTrackId {
  switch (biome) {
    case 'prontera_meadow':
      return 'bgm_prontera_meadow';
    case 'prontera_woods':
      return 'bgm_prontera_woods';
    case 'prontera_sewers':
      return 'bgm_prontera_sewers';
    case 'climax_sanctuary':
      return 'bgm_climax_sanctuary';
    case 'climax_profane':
      return 'bgm_climax_profane';
    case 'payon_fields':
      return 'bgm_payon_fields';
    case 'payon_clearing':
      return 'bgm_payon_clearing';
    case 'payon_cave':
      return 'bgm_payon_cave';
    case 'payon_temple':
      return 'bgm_payon_temple';
    case 'forest':
      return 'bgm_biome_forest';
    case 'snow':
      return 'bgm_biome_snow';
    case 'cavern':
      return 'bgm_biome_cavern';
    case 'volcanic':
      return 'bgm_biome_volcanic';
    case 'default':
    default:
      return 'bgm_combat_default';
  }
}

export function getElementalMagicSoundEvent(element?: string): SoundEventType {
  switch (element) {
    case 'Fogo':
      return 'skill_fire';
    case 'Água':
      return 'skill_water_ice';
    case 'Vento':
      return 'skill_wind';
    case 'Terra':
      return 'skill_earth';
    case 'Sagrado':
      return 'skill_holy';
    case 'Sombrio':
    case 'Veneno':
    case 'Maldito':
      return 'skill_shadow_poison';
    default:
      return 'magic';
  }
}

function normalizeSoundToken(raw: string): string {
  const base = raw
    .replace(/^.*[\\/]/, '')
    .replace(/\.(mp3|wav|ogg|webm|m4a|flac|aac)$/i, '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return base;
}

export function matchFilenameToSoundEntry(fileName: string): SoundCatalogEntry | null {
  const norm = normalizeSoundToken(fileName);
  if (!norm) return null;

  // 1. Exact key match (highest priority)
  for (const entry of SOUND_CATALOG) {
    if (normalizeSoundToken(entry.key) === norm) {
      return entry;
    }
  }
  // 2. Exact alias or normalized display name match
  for (const entry of SOUND_CATALOG) {
    if (normalizeSoundToken(entry.name) === norm) return entry;
    for (const alias of entry.aliases) {
      if (normalizeSoundToken(alias) === norm) return entry;
    }
  }
  // 3. Stripped prefix (e.g., sfx_sword -> sword)
  const withoutPrefix = norm.replace(/^(sfx|sound|som|audio|track)_/, '');
  if (withoutPrefix && withoutPrefix !== norm) {
    for (const entry of SOUND_CATALOG) {
      if (normalizeSoundToken(entry.key) === withoutPrefix) return entry;
      for (const alias of entry.aliases) {
        if (normalizeSoundToken(alias) === withoutPrefix) return entry;
      }
    }
  }
  return null;
}
