import { CONSUMABLE_CATALOG, CONSUMABLE_MAX_STACK, CONSUMABLE_ORDER } from './backpack';
import { deriveBestiaryCanonicalStats } from './canonicalCombat';
import { BOSS_RD_MULTIPLIER } from './combatEngine';
import {
  ENEMY_ARCHETYPE_CATALOG,
  getEnemyArchetypeIdForSpecies,
  getEnemyArchetypeMeta,
  loadRevealedBestiaryIds,
} from './enemyArchetypes';
import {
  AMULETS,
  ARMORS,
  EQUIPMENT_SETS,
  formatEquipmentRequirements,
  getEquipmentRequirements,
  HELMETS,
  MAIN_HAND_WEAPONS,
  OFF_HAND_ITEMS,
  RINGS,
} from './equipment';
import { MONSTER_FAMILIES, MONSTER_FAMILY_ORDER, MONSTER_SUBCLASSES } from './monsters';
import { PROFESSION_DEFINITIONS, PROFESSION_ORDER } from './professions';
import {
  buildActiveSkillDefinitionsForHero,
  getScaledSkillPmCost,
  RELOAD_PA_SKILL,
  SKILL_TREES,
  UNIVERSAL_MANEUVERS,
} from './skillTree';
import {
  AmuletId,
  ArmorId,
  AttributeKey,
  DistrictId,
  EquipmentSetId,
  EquipmentSlotKey,
  HelmetId,
  HeroSkillMap,
  MainHandId,
  MonsterSubclassId,
  OffHandCategory,
  OffHandId,
  ProfessionId,
  RingId,
  SkillDefinition,
  TacticalStatusId,
  WeaponCategory,
} from './types';

export type ExportCatalogKind = 'arsenal' | 'classes' | 'monsters';

export type ArsenalTabKey =
  | 'mainHand'
  | 'offHand'
  | 'armor'
  | 'helmet'
  | 'ring'
  | 'amulet'
  | 'sets'
  | 'consumables';

export interface CatalogSheetTab<TKey extends string = string> {
  key: TKey;
  title: string;
  shortTitle: string;
  headers: string[];
  numericColumnIndices: number[];
  rows: (string | number)[][];
}

export type ArsenalSheetTab = CatalogSheetTab<ArsenalTabKey>;

export interface CatalogExportMeta {
  kind: ExportCatalogKind;
  shortLabel: string;
  modalTitle: string;
  defaultSheetTitle: string;
  syncNoun: string;
  footerDescription: string;
  csvFilePrefix: string;
  buildTabs: () => CatalogSheetTab[];
}

const DISTRICT_LABELS: Record<DistrictId, string> = {
  wind_forest: 'Bosques de Prontera',
  snow_peaks: 'Arredores de Prontera',
  cavern_depths: 'Esgotos de Prontera',
  volcanic_ridge: 'Fenda Vulcânica',
};

const ARMOR_TIER_LABELS: Record<'heavy' | 'medium' | 'light' | 'mystic', string> = {
  heavy: 'Pesada',
  medium: 'Média',
  light: 'Leve',
  mystic: 'Mística',
};

const STATUS_LABELS: Record<TacticalStatusId, string> = {
  paralyzed: 'Paralisado',
  petrified: 'Petrificado',
  stunned: 'Atordoado',
  blind: 'Cegueira',
  rooted: 'Enraizado',
  slowed: 'Lentidão',
  poisoned: 'Veneno',
  bleeding: 'Sangramento',
  feared: 'Medo',
  prone: 'Derrubado',
  asleep: 'Sono',
  silenced: 'Silêncio',
};

const SLOT_SHORT_LABELS: Record<EquipmentSlotKey, string> = {
  mainHand: 'Arma',
  offHand: 'Mão Sec.',
  armor: 'Armadura',
  helmet: 'Capacete',
  ring: 'Anel',
  amulet: 'Amuleto',
};

const WEAPON_CATEGORY_LABELS: Record<WeaponCategory, string> = {
  sword_1h: 'Espada 1M',
  sword_2h: 'Espada 2M',
  dagger_1h: 'Adaga 1M',
  spear_1h: 'Lança 1M',
  spear_2h: 'Lança 2M',
  axe_1h: 'Machado 1M',
  axe_2h: 'Machado 2M',
  mace_1h: 'Maça 1M',
  hammer_2h: 'Martelo 2M',
  longbow_2h: 'Arco Longo 2M',
  crossbow_1h: 'Besta 1M',
  pistol_1h: 'Pistola 1M',
  rifle_2h: 'Rifle 2M',
  staff_2h: 'Cajado 2M',
  wand_1h: 'Varinha 1M',
  holy_symbol_1h: 'Símbolo Sagrado 1M',
  unarmed: 'Desarmado',
};

const OFFHAND_CATEGORY_LABELS: Record<OffHandCategory, string> = {
  none: 'Nenhuma',
  shield: 'Escudo',
  dagger: 'Adaga',
  sword: 'Espada',
  axe: 'Machado',
  pistol: 'Pistola',
  tome: 'Tomo',
  wand: 'Varinha',
};

const TARGET_TYPE_LABELS: Record<SkillDefinition['targetType'], string> = {
  enemy: 'Inimigo',
  enemy_or_barrel: 'Inimigo / Barril',
  enemy_or_ally: 'Inimigo ou Aliado',
  ally: 'Aliado',
  self: 'Próprio',
  self_or_ally: 'Próprio ou Aliado',
  area_2x2: 'Área 2×2',
  area_3x3: 'Área 3×3',
  area_3x3_self: 'Área 3×3 ao Redor',
  area_3x3_ally: 'Área 3×3 (Aliados)',
  line: 'Linha',
  cleave_2: 'Corte 2 Alvos',
  ground_pillars: 'Pilares no Solo',
  tile_barrier: 'Barreira / Casela',
  dash_tile: 'Avanço / Casela',
};

const AI_PROFILE_LABELS: Record<string, string> = {
  standard: 'Padrão',
  opportunist_looter: 'Oportunista',
  melee_defensive: 'Defensivo Melee',
  stationary_hatcher: 'Casulo Imóvel',
  agile_skirmisher: 'Escaramuçador Ágil',
  flying_flanker: 'Flanqueador Voador',
  support_buffer: 'Suporte / Buffer',
  stationary_artillery: 'Artilharia Imóvel',
  toxic_zone: 'Zona Tóxica',
  blink_harasser: 'Teleporte / Assédio',
  taunter_acrobat: 'Provocador Acrobata',
  boss_mvp: 'Chefe MVP',
};

function formatProfessions(profs: ProfessionId[]): string {
  if (!profs || profs.length === 0) return 'Todas';
  return profs.map((p) => PROFESSION_DEFINITIONS[p]?.name ?? p).join(', ');
}

function formatAttrBonus(attrBonus?: Partial<Record<AttributeKey, number>>): string {
  if (!attrBonus) return '—';
  const parts = Object.entries(attrBonus)
    .filter(([, val]) => typeof val === 'number' && val !== 0)
    .map(([k, val]) => `${(val as number) > 0 ? `+${val}` : val} ${k}`);
  return parts.length > 0 ? parts.join(', ') : '—';
}

function formatStatusResistances(res?: Partial<Record<TacticalStatusId, number>>): string {
  if (!res) return '—';
  const parts = Object.entries(res)
    .filter(([, val]) => typeof val === 'number' && val > 0)
    .map(([k, val]) => `${val}% ${STATUS_LABELS[k as TacticalStatusId] ?? k}`);
  return parts.length > 0 ? parts.join(', ') : '—';
}

function formatSetName(setId?: EquipmentSetId): string {
  if (!setId) return '—';
  return EQUIPMENT_SETS[setId]?.name ?? setId;
}

function resolvePieceDisplayName(slot: EquipmentSlotKey, itemId: string): string {
  if (slot === 'mainHand') return MAIN_HAND_WEAPONS[itemId as MainHandId]?.name ?? itemId;
  if (slot === 'offHand') return OFF_HAND_ITEMS[itemId as OffHandId]?.name ?? itemId;
  if (slot === 'armor') return ARMORS[itemId as ArmorId]?.name ?? itemId;
  if (slot === 'helmet') return HELMETS[itemId as HelmetId]?.name ?? itemId;
  if (slot === 'ring') return RINGS[itemId as RingId]?.name ?? itemId;
  return AMULETS[itemId as AmuletId]?.name ?? itemId;
}

function formatWeaponCategories(cats?: WeaponCategory[]): string {
  if (!cats || cats.length === 0) return 'Qualquer';
  return cats.map((c) => WEAPON_CATEGORY_LABELS[c] ?? c).join(', ');
}

function formatOffHandCategories(cats?: OffHandCategory[]): string {
  if (!cats || cats.length === 0) return 'Nenhuma';
  return cats.map((c) => OFFHAND_CATEGORY_LABELS[c] ?? c).join(', ');
}

function formatSkillRange(skill?: SkillDefinition): string {
  if (!skill) return '—';
  const targetLabel = TARGET_TYPE_LABELS[skill.targetType] ?? skill.targetType;
  if (skill.useWeaponRange) {
    return `Arma · ${targetLabel}`;
  }
  if (skill.range <= 0) {
    return targetLabel;
  }
  return `Alc ${skill.range} · ${targetLabel}`;
}

export function buildArsenalSheetTabs(): ArsenalSheetTab[] {
  const mainHandRows = Object.values(MAIN_HAND_WEAPONS)
    .filter((item) => item.id !== 'unarmed_fists')
    .map((item): (string | number)[] => {
      const origin = item.isApprentice
        ? 'Aprendiz'
        : item.setId
          ? 'Conjunto'
          : item.rarity === 'rare'
            ? 'Rara'
            : 'Padrão';
      const req = formatEquipmentRequirements(getEquipmentRequirements('mainHand', item.id));
      return [
        item.id,
        item.name,
        item.weaponCategory,
        item.hands,
        item.damageTypeLabel,
        origin,
        item.damage,
        item.magicDamageBonus,
        item.dcBonus,
        item.range,
        item.fleeMod,
        item.maxPmBonus,
        item.innateElement ?? '—',
        req,
        formatSetName(item.setId),
        formatProfessions(item.recommendedProfessions),
        item.effectText,
      ];
    });

  const offHandRows = Object.values(OFF_HAND_ITEMS)
    .filter((item) => item.id !== 'none')
    .map((item): (string | number)[] => {
      const role = item.isShield ? 'Escudo' : item.isWeapon ? 'Arma Secundária' : 'Foco / Tomo';
      const origin = item.isApprentice
        ? 'Aprendiz'
        : item.setId
          ? 'Conjunto'
          : item.rarity === 'rare'
            ? 'Rara'
            : 'Padrão';
      const req = formatEquipmentRequirements(getEquipmentRequirements('offHand', item.id));
      return [
        item.id,
        item.name,
        item.category,
        role,
        origin,
        item.physicalRd,
        item.magicRd ?? 0,
        item.rangedRdBonus ?? 0,
        item.fleeMod,
        item.fleeVsMeleeBonus,
        item.meleeDamageBonus,
        item.magicDamageBonus,
        item.dcBonus,
        item.maxPmBonus,
        item.speedMod ?? 0,
        req,
        formatSetName(item.setId),
        formatProfessions(item.recommendedProfessions),
        item.effectText,
      ];
    });

  const armorRows = Object.values(ARMORS).map((item): (string | number)[] => {
    const req = formatEquipmentRequirements(getEquipmentRequirements('armor', item.id));
    return [
      item.id,
      item.name,
      item.category,
      ARMOR_TIER_LABELS[item.armorTier],
      item.isHeavy ? 'Sim' : 'Não',
      item.physicalRd,
      item.magicRd,
      item.rangedRdBonus ?? 0,
      item.fleeMod,
      item.maxPmBonus,
      item.speedMod,
      req,
      formatSetName(item.setId),
      formatProfessions(item.recommendedProfessions),
      item.effectText,
    ];
  });

  const helmetRows = Object.values(HELMETS)
    .filter((item) => item.id !== 'none')
    .map((item): (string | number)[] => {
      const req = formatEquipmentRequirements(item.requirements);
      return [
        item.id,
        item.name,
        item.category,
        item.physicalRd,
        item.magicRd,
        item.fleeMod,
        item.maxPmBonus,
        formatAttrBonus(item.attrBonus),
        formatStatusResistances(item.statusResistances),
        req,
        formatProfessions(item.recommendedProfessions),
        item.effectText,
      ];
    });

  const ringRows = Object.values(RINGS)
    .filter((item) => item.id !== 'none')
    .map((item): (string | number)[] => {
      const req = formatEquipmentRequirements(getEquipmentRequirements('ring', item.id));
      return [
        item.id,
        item.name,
        formatAttrBonus(item.attrBonus),
        item.maxHpBonus,
        item.maxPmBonus,
        item.fleeBonus,
        item.dcBonus,
        item.rangedDcBonus ?? 0,
        item.meleeDamageBonus,
        req,
        formatSetName(item.setId),
        formatProfessions(item.recommendedProfessions),
        item.effectText,
      ];
    });

  const amuletRows = Object.values(AMULETS)
    .filter((item) => item.id !== 'none')
    .map((item): (string | number)[] => {
      const req = formatEquipmentRequirements(getEquipmentRequirements('amulet', item.id));
      const elemSummary = item.elementalAffinity
        ? `+${item.elementalDamageBonus} Dano / ${item.elementalResistPct}% Res.`
        : '—';
      return [
        item.id,
        item.name,
        formatAttrBonus(item.attrBonus),
        item.physicalRdBonus ?? 0,
        item.magicRdBonus,
        item.maxPmBonus ?? 0,
        item.initBonus,
        item.statusPenaltyReduction,
        item.elementalAffinity ?? '—',
        elemSummary,
        req,
        formatSetName(item.setId),
        formatProfessions(item.recommendedProfessions),
        item.effectText,
      ];
    });

  const setRows = Object.values(EQUIPMENT_SETS).map((setDef): (string | number)[] => {
    const biomes = setDef.biomes.map((b) => DISTRICT_LABELS[b] ?? b).join(', ');
    const pieces = setDef.pieces
      .map((p) => `${SLOT_SHORT_LABELS[p.slot]}: ${resolvePieceDisplayName(p.slot, p.itemId)}`)
      .join(' | ');
    return [
      setDef.id,
      setDef.name,
      setDef.family,
      setDef.totalPieces,
      biomes,
      pieces,
      setDef.tier2Label,
      setDef.tier3Label ?? '—',
    ];
  });

  const consumableRows = CONSUMABLE_ORDER.map((cId): (string | number)[] => {
    const item = CONSUMABLE_CATALOG[cId];
    return [
      item.id,
      item.name,
      item.shortName,
      item.marketPrice,
      item.usableOutOfCombat ? 'Sim' : 'Não',
      item.needsElement ? 'Sim' : 'Não',
      `${CONSUMABLE_MAX_STACK} por espaço`,
      item.effectText,
    ];
  });

  return [
    {
      key: 'mainHand',
      title: 'Armas Principais',
      shortTitle: 'Armas',
      headers: [
        'ID',
        'Nome',
        'Categoria',
        'Mãos',
        'Tipo Dano',
        'Origem',
        'Dano Base',
        'Bônus Mág',
        'DC',
        'Alcance',
        'ESQ',
        'PM Máx',
        'Elemento',
        'Requisitos',
        'Conjunto',
        'Profissões',
        'Efeito Especial',
      ],
      numericColumnIndices: [3, 6, 7, 8, 9, 10, 11],
      rows: mainHandRows,
    },
    {
      key: 'offHand',
      title: 'Mão Secundária',
      shortTitle: 'Mão Sec.',
      headers: [
        'ID',
        'Nome',
        'Categoria',
        'Papel',
        'Origem',
        'RD Fís',
        'RD Mág',
        'RD Dist',
        'ESQ',
        'ESQ Melee',
        'Dano Melee',
        'Bônus Mág',
        'DC',
        'PM Máx',
        'Mov',
        'Requisitos',
        'Conjunto',
        'Profissões',
        'Efeito Especial',
      ],
      numericColumnIndices: [5, 6, 7, 8, 9, 10, 11, 12, 13, 14],
      rows: offHandRows,
    },
    {
      key: 'armor',
      title: 'Armaduras',
      shortTitle: 'Armaduras',
      headers: [
        'ID',
        'Nome',
        'Categoria',
        'Classe Peso',
        'Pesada',
        'RD Fís',
        'RD Mág',
        'RD Dist',
        'ESQ',
        'PM Máx',
        'Mov',
        'Requisitos',
        'Conjunto',
        'Profissões',
        'Efeito Especial',
      ],
      numericColumnIndices: [5, 6, 7, 8, 9, 10],
      rows: armorRows,
    },
    {
      key: 'helmet',
      title: 'Capacetes',
      shortTitle: 'Capacetes',
      headers: [
        'ID',
        'Nome',
        'Categoria',
        'RD Fís',
        'RD Mág',
        'ESQ',
        'PM Máx',
        'Atributos',
        'Resist. Status',
        'Requisitos',
        'Profissões',
        'Efeito Especial',
      ],
      numericColumnIndices: [3, 4, 5, 6],
      rows: helmetRows,
    },
    {
      key: 'ring',
      title: 'Anéis',
      shortTitle: 'Anéis',
      headers: [
        'ID',
        'Nome',
        'Atributos',
        'PV Máx',
        'PM Máx',
        'ESQ',
        'DC',
        'DC Dist',
        'Dano Melee',
        'Requisitos',
        'Conjunto',
        'Profissões',
        'Efeito Especial',
      ],
      numericColumnIndices: [3, 4, 5, 6, 7, 8],
      rows: ringRows,
    },
    {
      key: 'amulet',
      title: 'Amuletos',
      shortTitle: 'Amuletos',
      headers: [
        'ID',
        'Nome',
        'Atributos',
        'RD Fís',
        'RD Mág',
        'PM Máx',
        'Iniciativa',
        'Red. Status',
        'Afinidade',
        'Bônus/Res. Elem.',
        'Requisitos',
        'Conjunto',
        'Profissões',
        'Efeito Especial',
      ],
      numericColumnIndices: [3, 4, 5, 6, 7],
      rows: amuletRows,
    },
    {
      key: 'sets',
      title: 'Conjuntos',
      shortTitle: 'Conjuntos',
      headers: [
        'ID',
        'Nome do Conjunto',
        'Família',
        'Peças',
        'Biomas',
        'Itens do Conjunto',
        'Bônus 2 Peças',
        'Bônus 3 Peças',
      ],
      numericColumnIndices: [3],
      rows: setRows,
    },
    {
      key: 'consumables',
      title: 'Consumíveis',
      shortTitle: 'Consumíveis',
      headers: [
        'ID',
        'Nome',
        'Nome Curto',
        'Preço (G)',
        'Fora Combate',
        'Escolha Elem.',
        'Empilhamento',
        'Efeito',
      ],
      numericColumnIndices: [3],
      rows: consumableRows,
    },
  ];
}

export function buildClassesSheetTabs(): CatalogSheetTab[] {
  const professionRows = PROFESSION_ORDER.map((pid): (string | number)[] => {
    const prof = PROFESSION_DEFINITIONS[pid];
    const tree = SKILL_TREES[pid] ?? [];
    const initialHp = prof.baseHp + prof.baseAttributes.VIG * 6;
    const passiveCount = tree.filter((n) => n.kind === 'passive').length;
    const activeCount = tree.filter((n) => n.kind === 'active').length;
    return [
      prof.id,
      prof.name,
      prof.subtitle,
      prof.roleBadge,
      prof.defaultElement,
      prof.baseHp,
      initialHp,
      prof.basePm,
      prof.baseAttributes.FOR,
      prof.baseAttributes.AGI,
      prof.baseAttributes.VIG,
      prof.baseAttributes.INT,
      prof.baseAttributes.DEX,
      `${tree.length} (${activeCount}A / ${passiveCount}P)`,
      formatWeaponCategories(prof.allowedMainWeaponCategories),
      formatOffHandCategories(prof.allowedOffHandCategories),
      prof.weaponRuleSummary,
      prof.description,
    ];
  });

  const classSkillRows: (string | number)[][] = [];
  for (const pid of PROFESSION_ORDER) {
    const prof = PROFESSION_DEFINITIONS[pid];
    const tree = SKILL_TREES[pid] ?? [];
    const nodeById = new Map(tree.map((n) => [n.id, n]));

    // Build runtime definitions at level 1 and max level to read exact runtime flags (damageKind, exclusiveWithBasicAttack, range, etc.)
    const lv1Map: HeroSkillMap = {};
    const maxMap: HeroSkillMap = {};
    for (const node of tree) {
      lv1Map[node.id] = 1;
      maxMap[node.id] = node.maxLevel;
    }
    const activeLv1 = new Map(
      buildActiveSkillDefinitionsForHero(pid, lv1Map, true).map((sk) => [sk.id, sk]),
    );
    const activeMax = new Map(
      buildActiveSkillDefinitionsForHero(pid, maxMap, true).map((sk) => [sk.id, sk]),
    );

    for (const node of tree) {
      const sk1 = activeLv1.get(node.id);
      const skMax = activeMax.get(node.id);
      const prereqText = node.prerequisite
        ? `${nodeById.get(node.prerequisite.skillId)?.name ?? node.prerequisite.skillId} Nv ${node.prerequisite.level}`
        : 'Nenhum';

      const basePm = node.pmCost ?? sk1?.pmCost ?? 0;
      let pmText = '—';
      if (node.kind === 'active') {
        if (basePm <= 0) {
          pmText = '0';
        } else if (node.maxLevel > 1) {
          const scaled = Array.from({ length: node.maxLevel }, (_, idx) =>
            getScaledSkillPmCost(basePm, idx + 1),
          );
          pmText = scaled.join(' / ');
        } else {
          pmText = String(basePm);
        }
      }

      const extraCostParts: string[] = [];
      if (node.goldCostInRun) extraCostParts.push(`${node.goldCostInRun} Ouro (Campanha)`);
      if (node.arenaPmCostOverride) {
        const arenaScaled =
          node.maxLevel > 1
            ? Array.from({ length: node.maxLevel }, (_, idx) =>
                getScaledSkillPmCost(node.arenaPmCostOverride!, idx + 1),
              ).join('/')
            : String(node.arenaPmCostOverride);
        extraCostParts.push(`${arenaScaled} PM (Arena)`);
      }

      const cdText =
        node.kind === 'passive'
          ? '—'
          : node.cooldownByLevel && node.cooldownByLevel.length > 0
            ? node.cooldownByLevel.join(' / ')
            : String(node.cooldown ?? sk1?.cooldown ?? 0);

      const damageRole =
        node.kind === 'passive'
          ? 'Passiva'
          : sk1?.healBase && sk1?.damageKind
            ? 'Cura / Dano Mágico'
            : sk1?.damageKind === 'physical'
              ? 'Dano Físico'
              : sk1?.damageKind === 'magic'
                ? 'Dano Mágico'
                : 'Utilidade / Suporte';

      const exclusiveLabel =
        node.kind === 'passive'
          ? '—'
          : sk1?.exclusiveWithBasicAttack
            ? 'Sim (1 dano/turno)'
            : sk1?.healCanDamageUndeadOrShadow
              ? 'Sim se ofensivo'
              : 'Não';

      const elemChoices = node.requiresElementChoice
        ? node.requiresElementChoice.join(', ')
        : sk1?.element ?? '—';

      classSkillRows.push([
        node.id,
        prof.name,
        node.name,
        node.kind === 'passive' ? 'Passiva' : 'Ativa',
        node.tier,
        node.maxLevel,
        prereqText,
        node.kind === 'passive' ? 0 : (node.paCost ?? sk1?.paCost ?? 1),
        pmText,
        extraCostParts.length > 0 ? extraCostParts.join(' · ') : '—',
        cdText,
        damageRole,
        exclusiveLabel,
        node.kind === 'passive' ? 'Passiva' : formatSkillRange(sk1),
        formatWeaponCategories(node.requiresWeaponCategories),
        elemChoices,
        node.summary,
        node.levelEffects[0] ?? '—',
        node.levelEffects[1] ?? '—',
        node.levelEffects[2] ?? '—',
        skMax?.description ?? node.summary,
      ]);
    }
  }

  const maneuverRows = [...UNIVERSAL_MANEUVERS, RELOAD_PA_SKILL].map(
    (sk): (string | number)[] => [
      sk.id,
      sk.name,
      sk.paCost,
      sk.pmCost,
      sk.cooldown,
      TARGET_TYPE_LABELS[sk.targetType] ?? sk.targetType,
      formatSkillRange(sk),
      sk.description,
      sk.synergyHint,
    ],
  );

  return [
    {
      key: 'professions',
      title: 'Classes (Profissões)',
      shortTitle: 'Classes',
      headers: [
        'ID',
        'Classe',
        'Subtítulo',
        'Papel',
        'Elemento',
        'PV Base',
        'PV Nv 1',
        'PM Base',
        'FOR',
        'AGI',
        'VIG',
        'INT',
        'DEX',
        'Qtd. Skills',
        'Armas Permitidas',
        'Mão Sec. Permitida',
        'Regra de Armas',
        'Descrição',
      ],
      numericColumnIndices: [5, 6, 7, 8, 9, 10, 11, 12],
      rows: professionRows,
    },
    {
      key: 'classSkills',
      title: 'Habilidades de Classe',
      shortTitle: 'Habilidades',
      headers: [
        'ID',
        'Classe',
        'Nome',
        'Tipo',
        'Tier',
        'Nv Máx',
        'Pré-requisito',
        'PA',
        'PM (Nv 1–3)',
        'Custo Extra',
        'Recarga (t)',
        'Papel / Dano',
        'Exclusiva c/ Básico',
        'Alcance / Alvo',
        'Armas Exigidas',
        'Elemento',
        'Resumo',
        'Efeito Nv 1',
        'Efeito Nv 2',
        'Efeito Nv 3',
        'Descrição Detalhada',
      ],
      numericColumnIndices: [4, 5, 7],
      rows: classSkillRows,
    },
    {
      key: 'universalManeuvers',
      title: 'Manobras Universais',
      shortTitle: 'Manobras',
      headers: [
        'ID',
        'Nome',
        'PA',
        'PM',
        'Recarga',
        'Alvo',
        'Alcance',
        'Descrição',
        'Dica de Sinergia',
      ],
      numericColumnIndices: [2, 3, 4],
      rows: maneuverRows,
    },
  ];
}

export function buildMonstersSheetTabs(): CatalogSheetTab[] {
  // Collect unique active bestiary monsters in catalog order while preserving all families where each appears
  const familiesByMonster = new Map<MonsterSubclassId, string[]>();
  const orderedMonsterIds: MonsterSubclassId[] = [];
  const revealedBestiary = loadRevealedBestiaryIds();

  for (const fid of MONSTER_FAMILY_ORDER) {
    const fam = MONSTER_FAMILIES[fid];
    if (!fam) continue;
    for (const subId of fam.subclasses) {
      const existing = familiesByMonster.get(subId);
      if (existing) {
        if (!existing.includes(fam.name)) existing.push(fam.name);
      } else {
        familiesByMonster.set(subId, [fam.name]);
        orderedMonsterIds.push(subId);
      }
    }
  }

  const monsterRows: (string | number)[][] = [];
  const monsterSkillRows: (string | number)[][] = [];

  for (const subId of orderedMonsterIds) {
    const sub = MONSTER_SUBCLASSES[subId];
    if (!sub) continue;

    const famNames = (familiesByMonster.get(subId) ?? []).join(', ');
    const canonical = deriveBestiaryCanonicalStats(sub);
    const effPhysRd = sub.isBoss ? Math.round(sub.physicalRd * BOSS_RD_MULTIPLIER) : canonical.rd;
    const effMagRd = sub.isBoss ? Math.round(sub.magicRd * BOSS_RD_MULTIPLIER) : canonical.defm;
    const size = sub.footprintSize ?? 1;
    const archId = getEnemyArchetypeIdForSpecies(sub.id, sub);
    const archMeta = getEnemyArchetypeMeta(archId);
    const isRevealed = revealedBestiary.has(sub.id);
    const scriptText = isRevealed
      ? `[Revelado] ${archMeta.summary} · Gatilhos: ${archMeta.triggers.join(' ; ')}`
      : 'Oculto até o 1º encontro em combate';

    const activeSkills = sub.skills.filter((s) => s.id !== 'dodge');
    const skillsSummary =
      activeSkills.length > 0
        ? activeSkills
            .map(
              (sk) =>
                `${sk.name} (${sk.paCost}PA${sk.pmCost > 0 ? `/${sk.pmCost}PM` : ''}${
                  sk.cooldown > 0 ? `/CD ${sk.cooldown * 4}s` : ''
                }): ${sk.description}`,
            )
            .join(' | ')
        : '—';

    // Seção 7: Raça, Elemento e Comportamento de IA separados em três colunas + Seção 6.4 derivados
    monsterRows.push([
      sub.id,
      sub.name,
      famNames,
      sub.bestiaryLevel ?? '—',
      sub.monsterRace ?? '—',
      sub.element,
      archMeta.name,
      sub.isBoss ? 'MVP / Chefe' : 'Comum',
      typeof sub.budget === 'number' ? sub.budget : sub.isBoss ? 'MVP' : '—',
      `${size}×${size}`,
      sub.maxHp,
      sub.maxPm,
      canonical.def,
      effMagRd,
      effPhysRd,
      canonical.accuracy,
      canonical.flee,
      canonical.sor,
      canonical.speed,
      canonical.range,
      sub.attributes.FOR,
      sub.attributes.AGI,
      sub.attributes.VIG,
      sub.attributes.INT,
      sub.attributes.DEX,
      AI_PROFILE_LABELS[sub.aiProfile ?? 'standard'] ?? sub.aiProfile ?? 'Padrão',
      scriptText,
      sub.passives.length > 0 ? sub.passives.join(' | ') : '—',
      skillsSummary,
    ]);

    for (const sk of activeSkills) {
      monsterSkillRows.push([
        sub.id,
        sub.name,
        famNames,
        sub.isBoss ? 'MVP / Chefe' : 'Comum',
        sk.id,
        sk.name,
        sk.paCost,
        sk.pmCost,
        sk.cooldown * 4,
        TARGET_TYPE_LABELS[sk.targetType] ?? sk.targetType,
        formatSkillRange(sk),
        sk.damageKind === 'physical'
          ? 'Físico'
          : sk.damageKind === 'magic'
            ? 'Mágico'
            : 'Utilidade / Suporte',
        sk.element ?? sub.element,
        sk.description,
        sk.synergyHint,
      ]);
    }
  }

  const archetypeRows: (string | number)[][] = Object.values(ENEMY_ARCHETYPE_CATALOG).map(
    (arch, idx) => [
      idx + 1,
      arch.name,
      arch.canonicalExamples,
      arch.summary,
      arch.preferredTargetLabel,
      arch.movementRuleLabel,
      arch.triggers.join(' | '),
    ],
  );

  const familyRows = MONSTER_FAMILY_ORDER.map((fid): (string | number)[] => {
    const fam = MONSTER_FAMILIES[fid];
    const names = fam.subclasses
      .map((subId) => MONSTER_SUBCLASSES[subId]?.name ?? subId)
      .join(', ');
    return [
      fam.id,
      fam.name,
      fam.subtitle,
      fam.subclasses.length,
      names,
      fam.description,
    ];
  });

  return [
    {
      key: 'monsters',
      title: 'Monstros (Bestiário Canônico)',
      shortTitle: 'Monstros',
      headers: [
        'ID',
        'Nome',
        'Famílias / Biomas',
        'Nível',
        'Raça',
        'Elemento',
        'Comportamento IA',
        'Categoria',
        'Budget',
        'Tamanho',
        'PV Máx',
        'PM Máx',
        'DEF',
        'DEFM',
        'RD',
        'Precisão',
        'Esquiva',
        'SOR',
        'Desloc',
        'Alcance',
        'FOR',
        'AGI',
        'VIG',
        'INT',
        'DEX',
        'Territorialidade',
        'Script (Bestiário)',
        'Passivas',
        'Habilidades (Resumo)',
      ],
      numericColumnIndices: [3, 8, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24],
      rows: monsterRows,
    },
    {
      key: 'enemyArchetypes',
      title: 'Arquétipos de Doutrina Inimiga (20)',
      shortTitle: 'Arquétipos (20)',
      headers: [
        '#',
        'Arquétipo',
        'Exemplos Canônicos',
        'Comportamento em uma linha',
        'Alvo Preferencial',
        'Regra de Movimento',
        'Gatilhos de Script',
      ],
      numericColumnIndices: [0],
      rows: archetypeRows,
    },
    {
      key: 'monsterSkills',
      title: 'Habilidades de Monstros',
      shortTitle: 'Habilidades',
      headers: [
        'ID Monstro',
        'Monstro',
        'Famílias / Biomas',
        'Categoria',
        'ID Habilidade',
        'Habilidade',
        'PA',
        'PM',
        'Recarga (s)',
        'Alvo',
        'Alcance',
        'Tipo Dano',
        'Elemento',
        'Descrição',
        'Dica de Sinergia',
      ],
      numericColumnIndices: [6, 7, 8],
      rows: monsterSkillRows,
    },
    {
      key: 'monsterFamilies',
      title: 'Famílias do Bestiário',
      shortTitle: 'Famílias',
      headers: [
        'ID',
        'Família / Região',
        'Subtítulo',
        'Criaturas',
        'Lista de Monstros',
        'Descrição',
      ],
      numericColumnIndices: [3],
      rows: familyRows,
    },
  ];
}

export const EXPORT_CATALOG_CONFIGS: Record<ExportCatalogKind, CatalogExportMeta> = {
  arsenal: {
    kind: 'arsenal',
    shortLabel: 'Arsenal',
    modalTitle: 'Catálogo do Arsenal & Google Sheets',
    defaultSheetTitle: 'Bastion Grid — Arsenal Atual',
    syncNoun: 'do Arsenal',
    footerDescription:
      'Todas as abas refletem os dados exatos de equipamentos, requisitos, conjuntos e consumíveis do código atual.',
    csvFilePrefix: 'bastion-grid-arsenal',
    buildTabs: buildArsenalSheetTabs,
  },
  classes: {
    kind: 'classes',
    shortLabel: 'Classes & Habilidades',
    modalTitle: 'Classes, Habilidades & Google Sheets',
    defaultSheetTitle: 'Bastion Grid — Classes e Habilidades',
    syncNoun: 'de Classes e Habilidades',
    footerDescription:
      'Todas as abas refletem as 8 profissões jogáveis, suas árvores de habilidades completas (Nv 1–3) e manobras universais.',
    csvFilePrefix: 'bastion-grid-classes-habilidades',
    buildTabs: buildClassesSheetTabs,
  },
  monsters: {
    kind: 'monsters',
    shortLabel: 'Monstros (Bestiário)',
    modalTitle: 'Bestiário de Monstros & Doutrina Inimiga',
    defaultSheetTitle: 'Bastion Grid — Bestiário de Monstros',
    syncNoun: 'do Bestiário de Monstros',
    footerDescription:
      'Colunas separadas de Raça, Elemento e Comportamento IA, atributos derivados (Seção 6.4) e scripts revelados após o 1º encontro em combate.',
    csvFilePrefix: 'bastion-grid-monstros',
    buildTabs: buildMonstersSheetTabs,
  },
};

export function getTotalArsenalEntries(tabs: CatalogSheetTab[]): number {
  return tabs.reduce((sum, t) => sum + t.rows.length, 0);
}

function escapeCsvCell(value: string | number): string {
  const str = String(value ?? '');
  if (/[",\r\n;]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function triggerFileDownload(content: string, mimeType: string, filename: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadCatalogTabCsv(prefix: string, tab: CatalogSheetTab): void {
  const lines = [
    tab.headers.map(escapeCsvCell).join(','),
    ...tab.rows.map((row) => row.map(escapeCsvCell).join(',')),
  ];
  const bom = '\uFEFF';
  const safeKey = tab.key.replace(/[^a-z0-9_-]/gi, '-').toLowerCase();
  triggerFileDownload(
    `${bom}${lines.join('\r\n')}`,
    'text/csv;charset=utf-8;',
    `${prefix}-${safeKey}.csv`,
  );
}

export function downloadFullCatalogJson(
  meta: CatalogExportMeta,
  tabs: CatalogSheetTab[],
): void {
  const payload = {
    catalog: meta.kind,
    title: meta.defaultSheetTitle,
    exportedAt: new Date().toISOString(),
    tabs: tabs.map((t) => ({
      key: t.key,
      title: t.title,
      count: t.rows.length,
      items: t.rows.map((row) => {
        const obj: Record<string, string | number> = {};
        t.headers.forEach((h, idx) => {
          obj[h] = row[idx] ?? '';
        });
        return obj;
      }),
    })),
  };
  triggerFileDownload(
    JSON.stringify(payload, null, 2),
    'application/json;charset=utf-8;',
    `${meta.csvFilePrefix}.json`,
  );
}
