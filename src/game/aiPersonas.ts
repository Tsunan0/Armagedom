import { AiPersonaId, CombatUnit, ProfessionId } from './types';

export type { AiPersonaId };

export interface AiPersonaDefinition {
  id: AiPersonaId;
  order: number;
  name: string;
  shortName: string;
  focus: string;
  directive: string;
  retreatHpThreshold: number;
  recommendedProfessions: ProfessionId[];
}

export const AI_PERSONA_LIST: AiPersonaDefinition[] = [
  {
    id: 'prudent_sentinel',
    order: 1,
    name: 'A Sentinela Prudente',
    shortName: 'Sentinela',
    focus: 'Alcance Máximo & Preservação',
    directive:
      'Mantenha o inimigo o mais longe possível; se puder ser atacado corpo a corpo na próxima rodada, reposicione-se.',
    retreatHpThreshold: 0.35,
    recommendedProfessions: ['archer', 'gunslinger', 'mage'],
  },
  {
    id: 'bold_assaulter',
    order: 2,
    name: 'O Assaltante Ousado',
    shortName: 'Assaltante',
    focus: 'Agressão Frontal & Queima-Roupa',
    directive:
      'Aproxime-se rápido e cause o máximo de destruição antes que o oponente consiga reagir.',
    retreatHpThreshold: 0.1,
    recommendedProfessions: ['taekwon', 'swordsman', 'merchant'],
  },
  {
    id: 'protective_bulwark',
    order: 3,
    name: 'O Baluarte Protetor',
    shortName: 'Baluarte',
    focus: 'Escolta de Aliados & Bloqueio Físico',
    directive:
      'Nenhum adversário passará por mim em direção aos meus companheiros mais frágeis.',
    retreatHpThreshold: 0.12,
    recommendedProfessions: ['swordsman', 'merchant'],
  },
  {
    id: 'relentless_fighter',
    order: 4,
    name: 'O Combatente Implacável',
    shortName: 'Implacável',
    focus: 'Linha de Choque & Pressão Contínua',
    directive:
      'Engaje a vanguarda inimiga, mantenha a pressão e derrube o adversário no atrito.',
    retreatHpThreshold: 0.16,
    recommendedProfessions: ['swordsman', 'taekwon'],
  },
  {
    id: 'flank_predator',
    order: 5,
    name: 'O Predador de Flancos',
    shortName: 'Flanqueador',
    focus: 'Oportunista & Caçador de Ângulos',
    directive:
      'Nunca ataque de frente o que você pode golpear pelas costas ou pelos lados.',
    retreatHpThreshold: 0.5,
    recommendedProfessions: ['thief', 'taekwon'],
  },
  {
    id: 'tactical_controller',
    order: 6,
    name: 'O Controlador Tático',
    shortName: 'Controlador',
    focus: 'Manipulador de Espaço & Terreno',
    directive:
      'A vitória pertence a quem dita onde e como o adversário pode se mover.',
    retreatHpThreshold: 0.3,
    recommendedProfessions: ['mage', 'archer', 'merchant'],
  },
  {
    id: 'area_bombardier',
    order: 7,
    name: 'O Bombardeiro de Área',
    shortName: 'Bombardeiro',
    focus: 'Artilheiro de Cerco & Dano Coletivo',
    directive:
      'Encontre o ponto onde há mais inimigos reunidos e devaste a área por completo.',
    retreatHpThreshold: 0.32,
    recommendedProfessions: ['mage', 'archer', 'gunslinger'],
  },
  {
    id: 'elite_hunter',
    order: 8,
    name: 'O Caçador de Elites',
    shortName: 'Caçador',
    focus: 'Duelista Cirúrgico & Anti-Chefe',
    directive:
      'Identifique a ameaça central do combate e anule-a com golpes concentrados.',
    retreatHpThreshold: 0.22,
    recommendedProfessions: ['gunslinger', 'archer', 'thief'],
  },
  {
    id: 'pure_medic',
    order: 9,
    name: 'O Socorrista Puro',
    shortName: 'Socorrista',
    focus: 'Preservação Absoluta da Equipe',
    directive:
      'Nenhum companheiro cai enquanto eu tiver fôlego e energia.',
    retreatHpThreshold: 0.45,
    recommendedProfessions: ['acolyte'],
  },
  {
    id: 'combat_supporter',
    order: 10,
    name: 'O Apoiador Combatente',
    shortName: 'Apoiador',
    focus: 'Híbrido de Suporte Ofensivo',
    directive:
      'Fortaleça o grupo com uma mão e puna o adversário com a outra.',
    retreatHpThreshold: 0.25,
    recommendedProfessions: ['merchant', 'acolyte'],
  },
  {
    id: 'ally_follower',
    order: 11,
    name: 'O Seguidor',
    shortName: 'Seguidor',
    focus: 'Acompanhamento de Líder & Fogo Concentrado',
    directive:
      'Onde meu líder avançar, eu acompanho; adoto sua postura e concentro fogo no mesmo alvo.',
    retreatHpThreshold: 0.25,
    recommendedProfessions: [],
  },
];

export function personaSupportsTargetAlly(personaId?: AiPersonaId | null): boolean {
  return personaId === 'protective_bulwark' || personaId === 'ally_follower';
}

export function personaRequiresTargetAlly(personaId?: AiPersonaId | null): boolean {
  return personaId === 'ally_follower';
}

export const AI_PERSONAS: Record<AiPersonaId, AiPersonaDefinition> = AI_PERSONA_LIST.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<AiPersonaId, AiPersonaDefinition>,
);

export function getDefaultPersonaForUnit(
  unit: Pick<CombatUnit, 'profession' | 'hasShield'>,
): AiPersonaId {
  switch (unit.profession) {
    case 'swordsman':
      return unit.hasShield ? 'protective_bulwark' : 'relentless_fighter';
    case 'mage':
      return 'area_bombardier';
    case 'acolyte':
      return 'pure_medic';
    case 'archer':
      return 'prudent_sentinel';
    case 'thief':
      return 'flank_predator';
    case 'merchant':
      return 'combat_supporter';
    case 'taekwon':
      return 'bold_assaulter';
    case 'gunslinger':
      return 'elite_hunter';
    default:
      return 'relentless_fighter';
  }
}
