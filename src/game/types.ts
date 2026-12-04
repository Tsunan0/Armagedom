export type MapSize = 9 | 14;

export type ArenaDensityType = 'open' | 'tactical' | 'mixed' | 'closed';

export type ArenaDensitySelection = 'random' | ArenaDensityType;

export type Team = 'blue' | 'red';

export type PlayableClassId = 'combatant';

export type AptitudeId = 'vanguard' | 'scout' | 'sorcerer' | 'priest' | 'balanced';

export type ProficiencyCategoryId =
  | 'light_blades'
  | 'medium_blades'
  | 'heavy_blades'
  | 'polearms_blunt'
  | 'ranged_weapons'
  | 'elemental_arcana'
  | 'esoteric_channeling'
  | 'shield_protection';

export type ProficiencyBranch = 'A' | 'B';

export interface ProficiencyProgress {
  level: 1 | 2 | 3 | 4 | 5;
  xp: number;
  branch?: ProficiencyBranch;
}

export type ProficiencyMap = Partial<Record<ProficiencyCategoryId, ProficiencyProgress>>;

export type MonsterFamilyId =
  | 'goblin'
  | 'orc_monster'
  | 'skeleton'
  | 'golem'
  | 'harpy_specter'
  | 'slime'
  | 'serpent'
  | 'wolf'
  | 'salamander'
  | 'nomad';

export type UnitClassId = PlayableClassId | MonsterFamilyId;

export type MonsterSubclassId =
  | 'goblin_salteador'
  | 'goblin_furtivo'
  | 'goblin_piromaniaco'
  | 'goblin_mineiro'
  | 'goblin_emboscador'
  | 'orc_devastador'
  | 'orc_berserker'
  | 'orc_guardiao'
  | 'orc_magma'
  | 'chefe_orc_furia'
  | 'skeleton_combatente'
  | 'skeleton_guardiao'
  | 'skeleton_arqueiro'
  | 'skeleton_necromante'
  | 'esqueleto_mago_necrotico'
  | 'golem_basalto'
  | 'golem_granito'
  | 'golem_magma'
  | 'golem_vulcanico'
  | 'golem_gelo'
  | 'golem_madeira'
  | 'harpia_cacadora'
  | 'harpia_voraz'
  | 'harpia_vento_gelido'
  | 'espectro_sombrio'
  | 'slime_cauterizante'
  | 'slime_caustico'
  | 'slime_criogenico'
  | 'vibora_rochas'
  | 'lobo_nevasca'
  | 'lobo_cacador'
  | 'salamandra_fogo'
  | 'nomade_geada'
  | 'chefe_caverna'
  | 'chefe_nevasca'
  | 'chefe_floresta';

export type RaceId = 'human' | 'elf' | 'dwarf' | 'orc' | 'gnome';

export type ElementType =
  | 'Neutro'
  | 'Fogo'
  | 'Água'
  | 'Vento'
  | 'Terra'
  | 'Sagrado'
  | 'Sombrio';

export type WeatherType = 'clear' | 'fog' | 'darkness' | 'blizzard' | 'cave' | 'storm' | 'sunny';

export type ArmorId =
  | 'tunic_apprentice'
  | 'scout_garb'
  | 'studded_leather'
  | 'chainmail'
  | 'bronze_plate';

export type MainHandId =
  | 'steel_dagger'
  | 'venom_stiletto'
  | 'short_sword'
  | 'bastard_sword'
  | 'steel_greatsword'
  | 'executioner_blade'
  | 'war_axe'
  | 'morningstar'
  | 'war_hammer'
  | 'recurve_bow'
  | 'heavy_crossbow'
  | 'flintlock_pistol'
  | 'elemental_wand'
  | 'arcane_staff'
  | 'storm_staff'
  | 'sacred_relic'
  | 'profane_symbol';

export type OffHandId =
  | 'none'
  | 'wooden_shield'
  | 'tower_shield'
  | 'buckler'
  | 'mystic_tome'
  | 'profane_censer'
  | 'parrying_dagger'
  | 'offhand_sword'
  | 'offhand_axe'
  | 'offhand_pistol'
  | 'offhand_wand';

export type RingId =
  | 'none'
  | 'ring_vitality'
  | 'ring_focus'
  | 'ring_reflexes'
  | 'ring_precision'
  | 'ring_bruteforce';

export type AmuletId =
  | 'none'
  | 'amulet_arcane_ward'
  | 'pendant_readiness'
  | 'collar_firmness'
  | 'amulet_fire'
  | 'amulet_water'
  | 'amulet_wind'
  | 'amulet_earth';

export interface PrimaryAttributes {
  FOR: number;
  DEX: number;
  AGI: number;
  INT: number;
  VIG: number;
}

export type AttributeKey = keyof PrimaryAttributes;

export interface UnitLoadout {
  armor: ArmorId;
  armorElement?: ElementType;
  mainHand: MainHandId;
  offHand: OffHandId;
  ring: RingId;
  amulet: AmuletId;
  imbuedElement?: ElementType;
}

export interface UnitCustomizationDraft {
  draftId: string;
  team: Team;
  unitClass: UnitClassId;
  isMonster: boolean;
  monsterSubclass?: MonsterSubclassId;
  aptitude: AptitudeId;
  label: string;
  race: RaceId;
  humanBonusAttrs: [AttributeKey, AttributeKey];
  baseAttributesOverride?: PrimaryAttributes;
  xpBonusMult?: number;
  isRareAptitude?: boolean;
  exhausted?: boolean;
  element: ElementType;
  loadout: UnitLoadout;
  proficiencies: ProficiencyMap;
  startingHp?: number;
  startingPm?: number;
  hpScale?: number;
  rdBonus?: number;
  forcedPos?: GridCoord;
}

export type ObstacleType =
  | 'floor'
  | 'wall'
  | 'corner'
  | 'pillar'
  | 'barrel'
  | 'explosive_barrel'
  | 'car'
  | 'hay_bale'
  | 'crate'
  | 'pit';

export type TerrainEffect = 'normal' | 'ice' | 'profane_throne';

export type ArenaBiome = 'default' | 'forest' | 'snow' | 'cavern' | 'volcanic';

export type SpawnMode = 'standard' | 'scattered' | 'split_random' | 'manual_deployment';

export type CoverLevel = 'none' | 'half' | 'full';

export type DamageKind = 'physical' | 'magic';

export interface GridCoord {
  x: number;
  z: number;
}

export interface TileData {
  x: number;
  z: number;
  obstacle: ObstacleType;
  elevation: 0 | 1 | 2;
  terrainEffect: TerrainEffect;
  fireTurns?: number;
  tempPillarTurns?: number;
  rotation: number;
  carGroupId?: string;
  carPart?: 'front' | 'back' | 'single';
  obstacleHp?: number;
  maxObstacleHp?: number;
  destroyed?: boolean;
  scorchMark?: boolean;
}

export type TacticalStatusId =
  | 'paralyzed'
  | 'petrified'
  | 'stunned'
  | 'blind'
  | 'rooted'
  | 'slowed'
  | 'poisoned'
  | 'bleeding'
  | 'feared'
  | 'prone';

export interface SkillDefinition {
  id: string;
  name: string;
  paCost: 1 | 2;
  pmCost: number;
  targetType:
    | 'enemy_or_barrel'
    | 'ally'
    | 'self'
    | 'enemy'
    | 'area_2x2'
    | 'area_3x3'
    | 'area_3x3_self'
    | 'area_3x3_ally'
    | 'line'
    | 'cleave_2'
    | 'ground_pillars';
  damageKind?: DamageKind;
  element?: ElementType;
  proficiencyCategory?: ProficiencyCategoryId;
  useWeaponRange?: boolean;
  range: number;
  cooldown: number;
  skillPowerBonus?: number;
  skillPrecisionBonus?: number;
  powerStatOverride?: AttributeKey;
  powerStatMultiplier?: number;
  flatMonsterDamage?: number;
  multiHitCount?: number;
  lifestealPct?: number;
  ignoresPhysicalRd?: boolean;
  rdSubtraction?: number;
  ignoreRdPct?: number;
  shredPhysicalRd?: number;
  grantsMoveTiles?: number;
  grantsFullMove?: boolean;
  selfFleeBonus?: number;
  requiresEnemyDistGt3ForCamo?: boolean;
  selfAndAdjRdBonus?: number;
  selfRdBonus?: number;
  selfMagicRdBonus?: number;
  proneOnDodgeMargin?: number;
  leavesFireHazard?: boolean;
  healBase?: number;
  healIntScale?: number;
  healCanDamageUndeadOrShadow?: boolean;
  cleanseNegativeCount?: number;
  ignoresHalfCover?: boolean;
  parabolicIgnoreObstacles?: boolean;
  noMeleeRangedPenalty?: boolean;
  pushDistance?: number;
  pushAndFollow?: boolean;
  chargeAndPush?: boolean;
  flankOrStatusDoubleDamage?: boolean;
  flankOrStatusFlatBonus?: number;
  killRestorePa?: number;
  doubleBelowHalfHp?: boolean;
  sacrificeHpCost?: number;
  nextAttackBonusDamage?: number;
  riposteStance?: boolean;
  disarmDcPenalty?: number;
  vigSaveOrStun?: boolean;
  stripShieldsAndStances?: boolean;
  tauntRadius?: number;
  knockbackStunImmune?: boolean;
  slamWallBonusStun?: boolean;
  lineLength?: number;
  pierceMaxTargets?: number;
  statDebuffAmount?: number;
  createsPillarsCount?: number;
  appliesStatus?:
    | 'marked'
    | 'blessed'
    | 'bulwark'
    | 'dodge'
    | 'bleeding'
    | 'poisoned'
    | 'burning'
    | 'stunned'
    | 'slowed'
    | 'rooted'
    | 'blind'
    | 'feared'
    | 'prone'
    | 'paralyzed';
  statusTurns?: number;
  statusDamage?: number;
  preventSlowFreezeChain?: boolean;
  freezeIfTargetSlowed?: boolean;
  description: string;
  synergyHint: string;
}

export interface AptitudeDefinition {
  id: AptitudeId;
  name: string;
  subtitle: string;
  roleBadge: string;
  colorHex: string;
  accentHex: string;
  favoredCategories: ProficiencyCategoryId[];
  xpMultiplier: number;
  defaultElement: ElementType;
  description: string;
}

export interface MonsterFamilyDefinition {
  id: MonsterFamilyId;
  name: string;
  subtitle: string;
  colorHex: string;
  accentHex: string;
  description: string;
  subclasses: MonsterSubclassId[];
}

export interface MonsterSubclassDefinition {
  id: MonsterSubclassId;
  familyId: MonsterFamilyId;
  name: string;
  roleBadge: string;
  element: ElementType;
  equippedArmorName?: string;
  attributes: PrimaryAttributes;
  maxHp: number;
  maxPm: number;
  physicalRd: number;
  magicRd: number;
  speed: number;
  initMod: number;
  baseFlee: number;
  attackDc: number;
  isRanged: boolean;
  range: number;
  isBoss?: boolean;
  bossCounterOnCrit?: boolean;
  passives: string[];
  canFly?: boolean;
  incorporeal?: boolean;
  ignoresDimLight?: boolean;
  knockbackImmune?: boolean;
  metabolicImmune?: boolean;
  bleedImmune?: boolean;
  viscousSlimeDebuff?: boolean;
  retaliationFireDamage?: number;
  deathFirePool?: boolean;
  deathExplosionDamage?: number;
  deathExplosionElement?: ElementType;
  berserkerPassive?: boolean;
  skills: SkillDefinition[];
}

export interface UnitStatus {
  markedByUnitId: string | null;
  markedTurns: number;
  blessedTurns: number;
  blessedMagicRd: number;
  bulwarkTurns: number;
  unyieldingTurns: number;
  dodgingTurns: number;
  dodgeFleeAmount: number;
  camouflagedTurns: number;
  empowered: boolean;
  guardStanceTurns: number;
  shieldBlockActive: boolean;
  fortressTurns: number;
  riposteTurns: number;
  furiousBonusDamage: number;
  agileRetreatTurns: number;
  disarmedTurns: number;
  disarmDcAmount: number;
  tauntedByUnitId: string | null;
  tauntTurns: number;
  shieldStrippedTurns: number;
  statDebuffTurns: number;
  statDebuffAmount: number;
  viscousTurns: number;
  bleedTurns: number;
  bleedDamage: number;
  poisonTurns: number;
  poisonDamage: number;
  burnTurns: number;
  burnDamage: number;
  stunnedTurns: number;
  paralyzedTurns: number;
  petrifiedTurns: number;
  blindTurns: number;
  rootedTurns: number;
  slowedTurns: number;
  fearedTurns: number;
  prone: boolean;
}

export interface DerivedUnitStats {
  attributes: PrimaryAttributes;
  maxHp: number;
  maxPm: number;
  speed: number;
  initMod: number;
  physicalRd: number;
  magicRd: number;
  baseFlee: number;
  attackDcBonus: number;
  weaponDamage: number;
  magicGearDamage: number;
  weaponRange: number;
  isRangedWeapon: boolean;
  shieldRd: number;
  hasDualWield: boolean;
  hasShield: boolean;
  hasFreeOffHand: boolean;
  isTwoHanded: boolean;
}

export interface CombatUnit {
  id: string;
  draftId?: string;
  name: string;
  team: Team;
  unitClass: UnitClassId;
  aptitude?: AptitudeId;
  isMonster: boolean;
  monsterSubclass?: MonsterSubclassId;
  isBoss?: boolean;
  bossCounterOnCrit?: boolean;
  race: RaceId;
  humanBonusAttrs?: [AttributeKey, AttributeKey];
  element: ElementType;
  loadout: UnitLoadout;
  proficiencies: ProficiencyMap;
  usedProficiencies: ProficiencyCategoryId[];
  attributes: PrimaryAttributes;
  x: number;
  z: number;
  facing: number;
  hp: number;
  maxHp: number;
  pm: number;
  maxPm: number;
  physicalRd: number;
  physicalRdShred: number;
  magicRd: number;
  baseFlee: number;
  speed: number;
  initMod: number;
  initiative: number;
  initiativeRoll: number;
  attackDcBonus: number;
  weaponDamage: number;
  magicGearDamage: number;
  weaponRange: number;
  isRangedWeapon: boolean;
  shieldRd: number;
  hasDualWield: boolean;
  hasShield: boolean;
  hasFreeOffHand: boolean;
  isTwoHanded: boolean;
  canFly?: boolean;
  incorporeal?: boolean;
  ignoresDimLight?: boolean;
  knockbackImmune?: boolean;
  metabolicImmune?: boolean;
  bleedImmune?: boolean;
  viscousSlimeDebuff?: boolean;
  retaliationFireDamage?: number;
  deathFirePool?: boolean;
  deathExplosionDamage?: number;
  deathExplosionElement?: ElementType;
  berserkerPassive?: boolean;
  equippedArmorName?: string;
  alive: boolean;
  pa: number;
  maxPa: number;
  moveTilesLeft: number;
  freeMoveAvailable: boolean;
  hasMovedThisTurn: boolean;
  movedTilesThisTurn: number;
  usedConsumableThisTurn?: boolean;
  cooldowns: Record<string, number>;
  status: UnitStatus;
}

export interface InvertedDodgeBreakdown {
  attackerDc: number;
  dcParts: string[];
  d20Roll: number;
  defenderFleeBase: number;
  situationalFleeMod: number;
  totalDodge: number;
  autoFailReason?: string;
  isHit: boolean;
  isCrit: boolean;
  dodgeMargin?: number;
  dodgeDamageMult?: number;
  dodgeTierLabel?: string;
  reasons: string[];
}

export interface DamagePart {
  label: string;
  formulaText: string;
  amount: number;
  element: ElementType;
  damageKind: DamageKind;
  isSynergy?: boolean;
}

export interface CombatLogEntry {
  id: string;
  timestamp: string;
  round: number;
  actorId?: string;
  actorName: string;
  actorTeam?: Team;
  actorClass?: UnitClassId;
  category: 'damage' | 'heal' | 'synergy' | 'move' | 'status' | 'system';
  title: string;
  summary: string;
  dodgeRoll?: InvertedDodgeBreakdown;
  damageParts?: DamagePart[];
  rawDamage?: number;
  elementMultiplier?: number;
  rdAbsorbed?: number;
  totalDamage?: number;
  healAmount?: number;
  hpBefore?: number;
  hpAfter?: number;
  maxHp?: number;
  synergiesTriggered?: string[];
}

export interface SkillPreview {
  valid: boolean;
  reasonIfInvalid?: string;
  targetUnit?: CombatUnit;
  targetTile?: TileData;
  aoeTiles?: GridCoord[];
  distance: number;
  coverLevel: CoverLevel;
  coverFleeBonus: number;
  attackerDc: number;
  defenderFleeTotal: number;
  hitChancePct: number;
  effectiveRd: number;
  elementMultiplier: number;
  isFlanking: boolean;
  situationalNotes: string[];
  synergies: string[];
  expectedDamageText: string;
  expectedDamageAvg?: number;
  expectedDamageMin?: number;
  expectedDamageMax?: number;
  minFloorApplied?: boolean;
  willExplodeBarrel?: boolean;
}

export type SoundEventType =
  | 'select'
  | 'dice'
  | 'footstep'
  | 'sword'
  | 'shield_bash'
  | 'bow'
  | 'gunshot'
  | 'arrow_hit'
  | 'bullet_hit'
  | 'magic'
  | 'magic_hit'
  | 'heal'
  | 'buff'
  | 'explosion'
  | 'crit'
  | 'miss'
  | 'turn_start'
  | 'victory'
  | 'defeat';

export interface VisualEvent {
  id: string;
  type:
    | 'projectile'
    | 'slash'
    | 'heal_ring'
    | 'buff_ring'
    | 'explosion'
    | 'hit_flash'
    | 'hit_reaction'
    | 'floating_text';
  from?: GridCoord;
  to: GridCoord;
  targetUnitId?: string;
  attackerUnitId?: string;
  isHit?: boolean;
  color: string;
  text?: string;
  subtext?: string;
  isCrit?: boolean;
  style?:
    | 'arrow'
    | 'bullet'
    | 'dart'
    | 'radiant'
    | 'melee'
    | 'shield'
    | 'heal'
    | 'buff'
    | 'fire';
}

export interface DiceBonusItem {
  label: string;
  value: string;
}

export interface DicePopupEvent {
  id: string;
  kind: 'initiative' | 'dodge' | 'save' | 'heal';
  title: string;
  subtitle: string;
  team: Team | 'system';
  diceLabel: string;
  rolledValues: number[];
  chosenValue: number;
  bonuses: DiceBonusItem[];
  totalValue: number;
  defenseLabel?: string;
  defenseValue?: number;
  defenseDetail?: string;
  outcome: 'hit' | 'crit' | 'miss' | 'save_pass' | 'save_fail' | 'heal' | 'initiative';
  outcomeText: string;
  damageSummary?: string;
  initiativeEntries?: Array<{
    name: string;
    team: Team;
    roll: number;
    mod: number;
    total: number;
  }>;
}

export interface UnitCombatSummary {
  unitId: string;
  draftId?: string;
  name: string;
  team: Team;
  aptitude?: AptitudeId;
  race: RaceId;
  unitClass: UnitClassId;
  monsterSubclass?: MonsterSubclassId;
  damageDealt: number;
  hpLost: number;
  healingDone: number;
  healingReceived: number;
  physicalMitigated: number;
  magicMitigated: number;
  pmSpent: number;
  kills: number;
  dodges: number;
  alive: boolean;
}

export interface MatchStats {
  rounds: number;
  blueDamageDealt: number;
  redDamageDealt: number;
  blueHealingDone: number;
  redHealingDone: number;
  synergiesTriggered: number;
  barrelsDetonated: number;
  critsLanded: number;
  pitHazardsTriggered?: number;
  blueDeaths?: number;
  bossTurnsOnThrone?: number;
  unitSummaries?: Record<string, UnitCombatSummary>;
}

export interface GameState {
  phase: 'setup' | 'village' | 'act1_hub' | 'deployment' | 'customize' | 'combat' | 'gameover';
  mapSize: MapSize;
  mapSeed: number;
  weather: WeatherType;
  grid: TileData[][];
  units: CombatUnit[];
  initiativeOrder: string[];
  activeTurnIndex: number;
  round: number;
  winner: Team | null;
  logs: CombatLogEntry[];
  stats: MatchStats;
}

// =====================================================================
// Meta-Progression (Vila dos Fragmentos de Glória) & Ato 1 Roguelike
// =====================================================================

export type VillageBuildingId =
  | 'ancestralArsenal'
  | 'mercenaryTavern'
  | 'scholarGarden'
  | 'relicSanctuary';

export interface MetaProgressState {
  version: 1;
  gloryShards: number;
  buildings: Record<VillageBuildingId, number>;
  totalRunsAttempted: number;
  totalRunsCompleted: number;
  totalBossesDefeated: number;
  totalArenasCleared: number;
}

export type DistrictId =
  | 'cavern_depths'
  | 'snow_peaks'
  | 'volcanic_ridge'
  | 'wind_forest';

export type ArenaPresetLayoutId =
  | 'cavern_entry'
  | 'cavern_mine'
  | 'cavern_deep'
  | 'cavern_boss'
  | 'snow_pass'
  | 'snow_glacier'
  | 'snow_camp'
  | 'snow_boss'
  | 'volcanic_rim'
  | 'volcanic_bridge'
  | 'volcanic_caldera'
  | 'volcanic_boss'
  | 'forest_edge'
  | 'forest_canopy'
  | 'forest_glade'
  | 'forest_boss';

export type SecondaryChallengeId =
  | 'no_deaths'
  | 'speed_4_rounds'
  | 'speed_5_rounds'
  | 'speed_6_rounds'
  | 'pit_push_trigger'
  | 'denial_profane_throne';

export interface ArenaEnemySpec {
  family: MonsterFamilyId;
  subclass: MonsterSubclassId;
  label: string;
  isBoss?: boolean;
  forcedPos?: GridCoord;
}

export interface ArenaMissionCard {
  id: string;
  districtId: DistrictId;
  indexInDistrict: number;
  name: string;
  subtitle: string;
  description: string;
  mapSize: MapSize;
  weather: WeatherType;
  layoutId: ArenaPresetLayoutId;
  primaryObjective: string;
  secondaryChallengeId: SecondaryChallengeId;
  secondaryChallengeLabel: string;
  secondaryGoldBonus: number;
  enemies: ArenaEnemySpec[];
  rescueHeroReward?: boolean;
  guaranteedGold: number;
  guaranteedLootSlots: number;
  isBossArena?: boolean;
}

export type DistrictStageKind = 'combat' | 'event' | 'rest' | 'market' | 'boss';

export interface DistrictStageNode {
  id: string;
  stageNumber: number; // 1..10
  kind: DistrictStageKind;
  title: string;
  subtitle: string;
  resolved: boolean;
  combatThreat?: number; // 1..6
  arena?: ArenaMissionCard;
  eventId?: string;
}

export interface DistrictEventChoice {
  id: string;
  label: string;
  description: string;
  attrCheck?: AttributeKey;
  dc?: number;
  rewardKind:
    | 'gold'
    | 'potion'
    | 'antidote'
    | 'tome'
    | 'heal_all'
    | 'imbue_armor'
    | 'xp_all'
    | 'gold_and_risk';
  goldAmount?: number;
  hpCost?: number;
}

export interface DistrictEventDefinition {
  id: string;
  districtId: DistrictId;
  title: string;
  narrative: string;
  choices: DistrictEventChoice[];
}

export interface DistrictState {
  id: DistrictId;
  name: string;
  subtitle: string;
  themeDesc: string;
  biomeElement: ElementType;
  weather: WeatherType;
  weakTo: string;
  difficultyRank: number;
  threatLevel: number;
  currentArenaIndex: number;
  currentStageIndex: number;
  completed: boolean;
  arenas: ArenaMissionCard[];
  stages: DistrictStageNode[];
}

export type ConsumableId = 'potion' | 'antidote';

export interface Act1MarketOffer {
  id: string;
  kind:
    | 'weapon'
    | 'offhand'
    | 'armor'
    | 'ring'
    | 'amulet'
    | 'tome'
    | 'potion'
    | 'antidote'
    | 'mercenary';
  title: string;
  subtitle: string;
  price: number;
  purchased?: boolean;
  mainHandId?: MainHandId;
  offHandId?: OffHandId;
  armorId?: ArmorId;
  ringId?: RingId;
  amuletId?: AmuletId;
  tomeCategory?: ProficiencyCategoryId;
  mercenaryDraft?: UnitCustomizationDraft;
}

export interface Act1RunStats {
  arenasCompleted: number;
  bossesDefeated: number;
  secondaryChallengesCompleted: number;
  gloryAwarded: number;
  gloryClaimed?: boolean;
}

export interface RunXpGainSummary {
  draftId: string;
  unitName: string;
  category: ProficiencyCategoryId;
  xpAdded: number;
  prevLevel: number;
  newLevel: number;
  needsBranchChoice: boolean;
}

export interface RunRewardOption {
  id: string;
  kind: 'gold' | 'weapon' | 'offhand' | 'armor' | 'ring' | 'amulet' | 'tome';
  title: string;
  subtitle: string;
  goldAmount?: number;
  mainHandId?: MainHandId;
  offHandId?: OffHandId;
  armorId?: ArmorId;
  ringId?: RingId;
  amuletId?: AmuletId;
  tomeCategory?: ProficiencyCategoryId;
}

export interface RunState {
  version: 3;
  active: boolean;
  seed: number;
  gold: number;
  lastGoldEarned?: number;
  potions: number;
  antidotes: number;
  campActionAvailable: boolean;
  reserveSquad: UnitCustomizationDraft[];
  deployedIds: string[];
  manualPositions: Record<string, GridCoord>;
  /** Mirror of deployed heroes (or active party) for UI compatibility */
  squad: UnitCustomizationDraft[];
  tomes: Partial<Record<ProficiencyCategoryId, number>>;
  unlockedMainHands: MainHandId[];
  unlockedOffHands: OffHandId[];
  unlockedArmors: ArmorId[];
  unlockedRings: RingId[];
  unlockedAmulets: AmuletId[];
  imbuedMainHands: Partial<Record<MainHandId, ElementType>>;
  imbuedArmors: Partial<Record<ArmorId, ElementType>>;
  districtOrder: DistrictId[];
  lockedDistrictId: DistrictId | null;
  clearedDistrictsCount: number;
  globalTier: 1 | 2 | 3 | 4;
  activeEventId?: string | null;
  activeEventResultText?: string | null;
  stageRestUnlocked?: boolean;
  stageMarketUnlocked?: boolean;
  districts: Record<DistrictId, DistrictState>;
  activeMission?: {
    districtId: DistrictId;
    stageIndex: number;
    arenaId: string;
    mapSeed: number;
  };
  marketOffers: Act1MarketOffer[];
  lastXpGains: RunXpGainSummary[];
  rewardChoices: RunRewardOption[];
  lastRescuedHero?: UnitCustomizationDraft | null;
  lastSecondaryCompleted?: boolean;
  lastSecondaryBonusGold?: number;
  lastMissionName?: string;
  awaitingReward: boolean;
  completedRun: boolean;
  failedRun?: boolean;
  act1Stats: Act1RunStats;
}
