import { CONSUMABLE_CATALOG, CONSUMABLE_MAX_STACK, CONSUMABLE_ORDER } from './backpack';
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
import { PROFESSION_DEFINITIONS } from './professions';
import {
  AmuletId,
  ArmorId,
  AttributeKey,
  DistrictId,
  EquipmentSetId,
  EquipmentSlotKey,
  HelmetId,
  MainHandId,
  OffHandId,
  ProfessionId,
  RingId,
  TacticalStatusId,
} from './types';

export type ArsenalTabKey =
  | 'mainHand'
  | 'offHand'
  | 'armor'
  | 'helmet'
  | 'ring'
  | 'amulet'
  | 'sets'
  | 'consumables';

export interface ArsenalSheetTab {
  key: ArsenalTabKey;
  title: string;
  shortTitle: string;
  headers: string[];
  numericColumnIndices: number[];
  rows: (string | number)[][];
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

export function getTotalArsenalEntries(tabs: ArsenalSheetTab[]): number {
  return tabs.reduce((sum, t) => sum + t.rows.length, 0);
}
