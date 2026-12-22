import {
  EnemyDoctrineArchetypeId,
  MonsterSubclassDefinition,
  MonsterSubclassId,
} from './types';

export const REVEALED_BESTIARY_STORAGE_KEY = 'bastion_grid_revealed_bestiary_v1';

export interface EnemyArchetypeMeta {
  id: EnemyDoctrineArchetypeId;
  name: string;
  canonicalExamples: string;
  summary: string;
  preferredTargetLabel: string;
  movementRuleLabel: string;
  triggers: string[];
  fleeTrait?: number;
}

// ============================================================================
// Seção 1.9 — 20 Arquétipos Canônicos de Doutrina Inimiga (Bíblia p. 8–9)
// ============================================================================

export const ENEMY_ARCHETYPE_CATALOG: Record<EnemyDoctrineArchetypeId, EnemyArchetypeMeta> = {
  cautious_pack: {
    id: 'cautious_pack',
    name: 'Cauteloso em Bando',
    canonicalExamples: 'Poring, Drops, Poporing',
    summary: 'Só engaja se houver 2 ou mais aliados vivos na luta.',
    preferredTargetLabel: 'Inimigo mais próximo (quando em bando)',
    movementRuleLabel: 'Avança com ≥2 aliados vivos; recua/mantém distância se isolado',
    triggers: [
      'SE aliados vivos < 2 → recua para distância segura sem perseguir',
      'SE aliados vivos ≥ 2 → engaja e ataca o alvo mais próximo',
    ],
  },
  defensive_cocoon: {
    id: 'defensive_cocoon',
    name: 'Casulo Defensivo',
    canonicalExamples: 'Fabre, Pupa',
    summary: 'Não persegue; entra em proteção após o primeiro dano recebido.',
    preferredTargetLabel: 'Alvo adjacente apenas',
    movementRuleLabel: 'Imóvel / não persegue alvos fora do alcance',
    triggers: [
      'SE sofreu o primeiro dano → entra em proteção defensiva (+RD/esquiva)',
      'SE inimigo fora de alcance → mantém posição sem perseguir',
    ],
  },
  acrobatic_reaction: {
    id: 'acrobatic_reaction',
    name: 'Reação Acrobática',
    canonicalExamples: 'Lunático, Picky',
    summary: 'Alterna ataque e recuo, nunca fica 2 golpes no mesmo lugar.',
    preferredTargetLabel: 'Alvo mais próximo',
    movementRuleLabel: 'Salta/recua 1–2 caselas após cada ataque efetuado',
    triggers: [
      'SE acabou de atacar nesta casela → recua imediatamente para outra casela',
      'SE em nova posição → avança e desfere próximo ataque',
    ],
  },
  agile_flier: {
    id: 'agile_flier',
    name: 'Voador Ágil',
    canonicalExamples: 'Chonchon, Creamy, Zangão, Familiar',
    summary: 'Mantém distância, ataca o alvo mais ferido e teleporta se encurralado.',
    preferredTargetLabel: 'Herói mais ferido (menor % de PV)',
    movementRuleLabel: 'Kita mantendo distância; teleporta se cercado por ≥2 ou adjacente',
    triggers: [
      'SE encurralado (≥2 adjacentes ou PV < 50% colado) → teleporta para casela livre distante',
      'SE em distância segura → foca o herói mais ferido',
    ],
    fleeTrait: 5,
  },
  area_shock: {
    id: 'area_shock',
    name: 'Choque em Área',
    canonicalExamples: 'Rocker, Esporo Venenoso',
    summary: 'Só usa a área 3x3 com 2 ou mais alvos agrupados.',
    preferredTargetLabel: 'Centro de maior densidade (≥2 heróis em 3x3)',
    movementRuleLabel: 'Avança até enquadrar agrupamento; usa básico contra alvo isolado',
    triggers: [
      'SE ≥2 heróis em área 3x3 → dispara habilidade em área',
      'SE nenhum agrupamento → economiza PM usando ataque básico no mais próximo',
    ],
  },
  immobile_sentinel: {
    id: 'immobile_sentinel',
    name: 'Sentinela Imóvel',
    canonicalExamples: 'Mandrágora, Salgueiro',
    summary: 'Nunca se move; ataca o alvo mais distante dentro do alcance.',
    preferredTargetLabel: 'Herói mais distante dentro do alcance',
    movementRuleLabel: 'Nunca se desloca (enraizado na casela)',
    triggers: [
      'SE qualquer herói no alcance → escolhe o mais distante no alcance',
      'SE nenhum herói no alcance → permanece imóvel vigiando',
    ],
    fleeTrait: -5,
  },
  agile_taunter: {
    id: 'agile_taunter',
    name: 'Provocador Ágil',
    canonicalExamples: 'Yoyo, Caramelo, Dokebi',
    summary: 'Provoca o alvo de maior dano e recua em seguida.',
    preferredTargetLabel: 'Herói com maior dano acumulado no combate',
    movementRuleLabel: 'Aproxima para provocar/atacar e recua logo em seguida',
    triggers: [
      'SE fora de recarga → provoca o herói de maior dano acumulado por 3 s',
      'SE acabou de provocar ou golpear → recua 1–2 caselas',
    ],
  },
  incubator: {
    id: 'incubator',
    name: 'Incubadora',
    canonicalExamples: 'Ovo de Besouro-Ladrão',
    summary: 'Não ataca; eclode depois de N segundos e vira unidade móvel.',
    preferredTargetLabel: 'Nenhum (passivo até eclodir)',
    movementRuleLabel: 'Imóvel até completar incubação (~12 s)',
    triggers: [
      'SE tempo em combate < 12 s → permanece imóvel incubando sem atacar',
      'SE tempo ≥ 12 s → eclode em criatura móvel engajada',
    ],
  },
  flanker: {
    id: 'flanker',
    name: 'Flanqueador',
    canonicalExamples: 'Besouro-Ladrão, Goblin Adaga',
    summary: 'Contorna a linha de frente e prioriza unidades à distância.',
    preferredTargetLabel: 'Heróis à distância / baixa RD',
    movementRuleLabel: 'Contorna tanques de linha de frente buscando retaguarda',
    triggers: [
      'SE existir herói à distância → ignora linha de frente e flanqueia',
      'SE sem alvos à distância → ataca o alvo de menor RD',
    ],
    fleeTrait: 3,
  },
  brood_leader: {
    id: 'brood_leader',
    name: 'Líder da Ninhada',
    canonicalExamples: 'Besouro-Ladrão Fêmea, Angeling, Deviling',
    summary: 'Permanece atrás e prioriza buff/suporte de aliados.',
    preferredTargetLabel: 'Aliados para buff; herói mais próximo se seguro',
    movementRuleLabel: 'Mantém-se na retaguarda atrás de aliados da linha de frente',
    triggers: [
      'SE habilidade de buff/suporte pronta → fortalece aliados primeiro',
      'SE herói se aproximar demais → recua para trás dos aliados',
    ],
  },
  magic_sensor: {
    id: 'magic_sensor',
    name: 'Sensor de Magia',
    canonicalExamples: 'Esqueleto, Rabo de Verme',
    summary: 'Prioriza conjuradores acima de qualquer outro alvo.',
    preferredTargetLabel: 'Quem está conjurando ou classes mágicas (Mago/Noviço)',
    movementRuleLabel: 'Avança direto sobre conjuradores ignorando outros alvos',
    triggers: [
      'SE algum herói conjurando → foca imediatamente para interromper',
      'SE sem conjuração ativa → prioriza Mago/Noviço ou maior INT',
    ],
  },
  anti_heal: {
    id: 'anti_heal',
    name: 'Anti-Cura',
    canonicalExamples: 'Zumbi, Carniçal, Múmia',
    summary: 'Prioriza quem já curou no combate.',
    preferredTargetLabel: 'Herói que realizou cura no combate (ou Noviço)',
    movementRuleLabel: 'Persegue obstinadamente o curandeiro identificado',
    triggers: [
      'SE algum herói já curou nesta luta → trava foco nele acima de todos',
      'SE ninguém curou ainda → prioriza Noviço ou alvo mais próximo',
    ],
  },
  armored_tank: {
    id: 'armored_tank',
    name: 'Tanque Blindado',
    canonicalExamples: 'Besouro-Chifre, Stapo, Pé-Grande',
    summary: 'Pressiona a linha de frente com alta defesa e persegue alvos fora de alcance.',
    preferredTargetLabel: 'Herói mais próximo',
    movementRuleLabel: 'Avança firmemente até engajar o alvo mais próximo (ou usa teleporte/investida)',
    triggers: [
      'SE herói no alcance → engaja com alta resistência e auras defensivas',
      'SE alvos fora de alcance → persegue continuamente sem ficar inerte sob fogo à distância',
    ],
    fleeTrait: -3,
  },
  ancestral_pyromancer: {
    id: 'ancestral_pyromancer',
    name: 'Piromante Ancestral',
    canonicalExamples: 'Salgueiro Ancião',
    summary: 'Usa a bola de fogo ancestral quando 2 alvos estão agrupados.',
    preferredTargetLabel: 'Agrupamento de ≥2 heróis em 3x3',
    movementRuleLabel: 'Mantém distância média de conjuração (3–5 caselas)',
    triggers: [
      'SE ≥2 heróis agrupados em área 3x3 → conjura magia de fogo em área',
      'SE alvos dispersos → ataca o alvo mais próximo à distância',
    ],
  },
  duelist: {
    id: 'duelist',
    name: 'Duelista',
    canonicalExamples: 'Louva-a-Deus, Esqueleto Soldado',
    summary: 'Fixa um alvo e não troca até ele morrer.',
    preferredTargetLabel: 'Primeiro alvo travado até o abate',
    movementRuleLabel: 'Persegue exclusivamente o alvo travado sem desviar',
    triggers: [
      'SE alvo travado ainda está vivo → ignora outros heróis e mantém perseguição',
      'SE alvo travado morrer → trava novo alvo mais próximo',
    ],
    fleeTrait: 2,
  },
  swift_pack: {
    id: 'swift_pack',
    name: 'Matilha Veloz',
    canonicalExamples: 'Lobo, Lobo do Deserto',
    summary: 'Foca em conjunto o alvo mais ferido.',
    preferredTargetLabel: 'Herói com menor % de PV (foco coordenado da matilha)',
    movementRuleLabel: 'Avança em alta velocidade convergindo no mesmo alvo ferido',
    triggers: [
      'SE sempre → coordena foco de toda a matilha no herói mais ferido',
      'SE aliado da matilha atacar um alvo ferido → converge para finalizar',
    ],
  },
  ambusher: {
    id: 'ambusher',
    name: 'Emboscador',
    canonicalExamples: 'Hode, Frilldora',
    summary: 'Fica oculto até um alvo entrar no raio de visão de 6 caselas.',
    preferredTargetLabel: 'Primeiro herói que entrar no raio de 6 caselas',
    movementRuleLabel: 'Permanece furtivo/imóvel até detectar alvo a ≤6 caselas',
    triggers: [
      'SE nenhum herói a ≤6 caselas → permanece oculto aguardando emboscada',
      'SE herói entrar em ≤6 caselas → revela-se e ataca com golpe surpresa',
    ],
  },
  kamikaze: {
    id: 'kamikaze',
    name: 'Kamikaze',
    canonicalExamples: 'Giro-Goblin, Goblin a Vapor',
    summary: 'Corre para o agrupamento e autodestrói uma vez.',
    preferredTargetLabel: 'Ponto de maior agrupamento de heróis',
    movementRuleLabel: 'Corre em linha direta para o centro do esquadrão inimigo',
    triggers: [
      'SE adjacente a ≥2 heróis (ou PV < 35% adjacente) → dispara autodestruição 3x3 uma vez',
      'SE longe do grupo → avança em velocidade máxima para o agrupamento',
    ],
  },
  elite_sniper: {
    id: 'elite_sniper',
    name: 'Atirador de Elite',
    canonicalExamples: 'Esqueleto Arqueiro, Goblin Arqueiro',
    summary: 'Mantém 4 ou mais caselas e prioriza conjuradores.',
    preferredTargetLabel: 'Conjuradores / classes à distância',
    movementRuleLabel: 'Recua sempre que algum herói ficar a menos de 4 caselas',
    triggers: [
      'SE herói a <4 caselas → recua para restabelecer distância segura (≥4 caselas)',
      'SE distância ≥4 caselas → dispara priorizando conjuradores',
    ],
  },
  boss_healer: {
    id: 'boss_healer',
    name: 'Curador de Chefe',
    canonicalExamples: 'Flor do Luar',
    summary: 'Cura a si ou a aliado abaixo de 55% PV e só troca de fase com zona de proteção.',
    preferredTargetLabel: 'Si mesmo / aliado ferido (<55% PV); heróis agrupados na ofensiva',
    movementRuleLabel: 'Alterna sustentação em retaguarda e ativação de zona de proteção na Fase 2',
    triggers: [
      'SE PV próprio ou de aliado < 55% → prioriza habilidade de cura',
      'SE PV ≤ 50% pela primeira vez → ativa zona de proteção e troca para Fase 2',
    ],
  },
};

export const ENEMY_ARCHETYPE_LIST: EnemyArchetypeMeta[] = Object.values(ENEMY_ARCHETYPE_CATALOG);

// Explicit species -> canonical 20-archetype mapping covering all MonsterSubclassIds
const SPECIES_ARCHETYPE_MAP: Partial<Record<MonsterSubclassId, EnemyDoctrineArchetypeId>> = {
  // 1. Cauteloso em Bando
  poring: 'cautious_pack',
  drops: 'cautious_pack',
  poporing: 'cautious_pack',
  slime_cauterizante: 'cautious_pack',
  slime_caustico: 'cautious_pack',
  slime_criogenico: 'cautious_pack',

  // 2. Casulo Defensivo
  fabre: 'defensive_cocoon',
  pupa: 'defensive_cocoon',

  // 3. Reação Acrobática
  lunatico: 'acrobatic_reaction',
  picky: 'acrobatic_reaction',

  // 4. Voador Ágil
  chonchon: 'agile_flier',
  creamy: 'agile_flier',
  familiar: 'agile_flier',
  zangao: 'agile_flier',
  condor: 'agile_flier',
  drainliar: 'agile_flier',
  poeira: 'agile_flier',
  harpia_cacadora: 'agile_flier',
  harpia_voraz: 'agile_flier',
  harpia_vento_gelido: 'agile_flier',

  // 5. Choque em Área
  rocker: 'area_shock',
  esporo: 'area_shock',
  esporo_venenoso: 'area_shock',
  sapo_rodda: 'area_shock',
  sapo_thara: 'area_shock',
  metaller: 'area_shock',

  // 6. Sentinela Imóvel
  mandragora: 'immobile_sentinel',
  salgueiro: 'immobile_sentinel',
  muka: 'immobile_sentinel',
  magnolia: 'immobile_sentinel',

  // 7. Provocador Ágil
  yoyo: 'agile_taunter',
  caramelo: 'agile_taunter',
  dokebi: 'agile_taunter',

  // 8. Incubadora
  ovo_besouro_ladrao: 'incubator',
  eggyra: 'incubator',

  // 9. Flanqueador
  besouro_ladrao: 'flanker',
  goblin_adaga: 'flanker',
  goblin_furtivo: 'flanker',
  goblin_salteador: 'flanker',
  andre: 'flanker',
  jiboia: 'flanker',
  anaconda: 'flanker',
  escorpiao: 'flanker',
  zerom: 'flanker',
  matyr: 'flanker',
  zenorc: 'flanker',
  nove_caldas: 'flanker',
  gato_nove_caudas: 'flanker',

  // 10. Líder da Ninhada
  besouro_ladrao_femea: 'brood_leader',
  senhora_orc: 'brood_leader',
  senhora_orc_guardia: 'brood_leader',
  angeling: 'brood_leader',
  deviling: 'brood_leader',

  // 11. Sensor de Magia
  esqueleto_bestiario: 'magic_sensor',
  rabo_de_verme: 'magic_sensor',
  talo_de_verme: 'magic_sensor',
  horong: 'magic_sensor',
  marduk: 'magic_sensor',
  requiem: 'magic_sensor',
  sohee: 'magic_sensor',
  skeleton_necromante: 'magic_sensor',
  esqueleto_mago_necrotico: 'magic_sensor',

  // 12. Anti-Cura
  zumbi: 'anti_heal',
  orc_zumbi: 'anti_heal',
  carnical: 'anti_heal',
  mumia: 'anti_heal',
  verit: 'anti_heal',
  munak: 'anti_heal',
  bongun: 'anti_heal',
  espectro_sombrio: 'anti_heal',

  // 13. Tanque Blindado
  besouro_chifre: 'armored_tank',
  stapo: 'armored_tank',
  golem_bestiario: 'armored_tank',
  pe_grande: 'armored_tank',
  encouracado: 'armored_tank',
  metaling: 'armored_tank',
  orc_guardiao: 'armored_tank',
  senhor_orc_guardiao: 'armored_tank',
  besouro_ladrao_dourado: 'armored_tank',
  sasquatch: 'armored_tank',
  eddga: 'armored_tank',
  golem_basalto: 'armored_tank',
  golem_granito: 'armored_tank',
  golem_magma: 'armored_tank',
  golem_vulcanico: 'armored_tank',
  golem_gelo: 'armored_tank',
  golem_madeira: 'armored_tank',
  chefe_caverna: 'armored_tank',
  chefe_nevasca: 'armored_tank',
  chefe_floresta: 'armored_tank',

  // 14. Piromante Ancestral
  salgueiro_anciao: 'ancestral_pyromancer',
  goblin_piromaniaco: 'ancestral_pyromancer',
  salamandra_fogo: 'ancestral_pyromancer',
  orc_magma: 'ancestral_pyromancer',

  // 15. Duelista
  louva_a_deus: 'duelist',
  esqueleto_soldado: 'duelist',
  orc_guerreiro: 'duelist',
  orc_esqueleto: 'duelist',
  orc_devastador: 'duelist',
  orc_berserker: 'duelist',
  chefe_orc_furia: 'duelist',
  goblin_maca: 'duelist',
  goblin_machado: 'duelist',
  goblin_martelo: 'duelist',
  goblin_mineiro: 'duelist',
  pecopeco: 'duelist',
  selvagem: 'duelist',
  argos: 'duelist',
  filhote_orc: 'duelist',
  arenoso: 'duelist',
  skeleton_combatente: 'duelist',
  skeleton_guardiao: 'duelist',

  // 16. Matilha Veloz
  lobo_bestiario: 'swift_pack',
  lobo_deserto: 'swift_pack',
  filhote_lobo_deserto: 'swift_pack',
  lobo_nevasca: 'swift_pack',
  lobo_cacador: 'swift_pack',

  // 17. Emboscador
  hode: 'ambusher',
  frilldora: 'ambusher',
  goblin_emboscador: 'ambusher',
  vibora_rochas: 'ambusher',

  // 18. Kamikaze
  giro_goblin: 'kamikaze',
  goblin_vapor: 'kamikaze',

  // 19. Atirador de Elite
  esqueleto_arqueiro: 'elite_sniper',
  goblin_arqueiro: 'elite_sniper',
  skeleton_arqueiro: 'elite_sniper',
  nomade_geada: 'elite_sniper',

  // 20. Curador de Chefe
  flor_do_luar: 'boss_healer',
};

export function getEnemyArchetypeIdForSpecies(
  subclassId?: MonsterSubclassId,
  subDef?: MonsterSubclassDefinition,
): EnemyDoctrineArchetypeId {
  if (subclassId && SPECIES_ARCHETYPE_MAP[subclassId]) {
    return SPECIES_ARCHETYPE_MAP[subclassId]!;
  }
  if (subDef) {
    if (subDef.aiProfile === 'static_incubator') return 'incubator';
    if (subDef.aiProfile === 'sentinel') return 'immobile_sentinel';
    if (subDef.aiProfile === 'flanker') return 'flanker';
    if (subDef.aiProfile === 'pack_cautious') return 'cautious_pack';
    if (subDef.aiProfile === 'shock_provoker') return 'agile_taunter';
    if (subDef.aiProfile === 'aerial_predator') return 'agile_flier';
    if (subDef.isRanged && subDef.range >= 4) return 'elite_sniper';
    if (subDef.canFly) return 'agile_flier';
    if (subDef.deathExplosionDamage) return 'kamikaze';
  }
  return 'duelist';
}

export function getEnemyArchetypeMeta(
  id: EnemyDoctrineArchetypeId,
): EnemyArchetypeMeta {
  return ENEMY_ARCHETYPE_CATALOG[id];
}

/**
 * Seção 6.5.7 — Traço aditivo de Esquiva por arquétipo inimigo.
 * Chefes/MVPs ignoram penalidades negativas (Tanque -3, Sentinela -5).
 */
export function getArchetypeFleeTrait(
  archetypeId: EnemyDoctrineArchetypeId,
  isBoss = false,
): number {
  const raw = ENEMY_ARCHETYPE_CATALOG[archetypeId]?.fleeTrait ?? 0;
  if (isBoss && raw < 0) return 0;
  return raw;
}

// ============================================================================
// Seção 1.9 — Bestiário Revela Scripts Após o 1º Encontro (localStorage)
// ============================================================================

export function loadRevealedBestiaryIds(): Set<MonsterSubclassId> {
  try {
    const raw = window.localStorage.getItem(REVEALED_BESTIARY_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.filter((x): x is MonsterSubclassId => typeof x === 'string'));
  } catch {
    return new Set();
  }
}

export function markMonsterSpeciesRevealed(
  subclassIds: Array<MonsterSubclassId | undefined>,
): Set<MonsterSubclassId> {
  const current = loadRevealedBestiaryIds();
  let changed = false;
  for (const id of subclassIds) {
    if (id && !current.has(id)) {
      current.add(id);
      changed = true;
    }
  }
  if (changed) {
    try {
      window.localStorage.setItem(
        REVEALED_BESTIARY_STORAGE_KEY,
        JSON.stringify(Array.from(current)),
      );
    } catch {
      // Ignore storage quota errors
    }
  }
  return current;
}

export function isMonsterSpeciesRevealed(subclassId?: MonsterSubclassId): boolean {
  if (!subclassId) return false;
  return loadRevealedBestiaryIds().has(subclassId);
}
