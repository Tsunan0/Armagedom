export type MapSize = number;

export type MapSizePreset = 'procedural' | 24 | 36;

export interface MapDimensions {
  width: number;
  height: number;
}

export type ArenaDensityType = 'open' | 'tactical' | 'mixed' | 'closed';

export type ArenaDensitySelection = 'random' | ArenaDensityType;

export type Team = 'blue' | 'red';

export type PlayableClassId = 'combatant';

export type ProfessionId =
  | 'swordsman'
  | 'archer'
  | 'thief'
  | 'gunslinger'
  | 'mage'
  | 'merchant'
  | 'acolyte'
  | 'taekwon';

export type WeaponCategory =
  | 'unarmed'
  | 'dagger_1h'
  | 'sword_1h'
  | 'sword_2h'
  | 'spear_1h'
  | 'spear_2h'
  | 'axe_1h'
  | 'axe_2h'
  | 'mace_1h'
  | 'hammer_2h'
  | 'longbow_2h'
  | 'crossbow_1h'
  | 'pistol_1h'
  | 'rifle_2h'
  | 'wand_1h'
  | 'staff_2h'
  | 'holy_symbol_1h';

export type OffHandCategory =
  | 'none'
  | 'shield'
  | 'dagger'
  | 'sword'
  | 'axe'
  | 'pistol'
  | 'tome'
  | 'wand';

export type MonsterFamilyId =
  | 'campos_prontera'
  | 'esgotos_catacumbas'
  | 'floresta_pantano'
  | 'deserto_savana'
  | 'adicionados'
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

export type MonsterAiProfile =
  | 'pack_cautious'
  | 'territorial'
  | 'static_incubator'
  | 'aggressive'
  | 'flanker'
  | 'sentinel'
  | 'aerial_predator'
  | 'shock_provoker';

export type MonsterSubclassId =
  | 'poring'
  | 'fabre'
  | 'pupa'
  | 'drops'
  | 'picky'
  | 'chonchon'
  | 'lunatico'
  | 'ovo_besouro_ladrao'
  | 'besouro_ladrao'
  | 'besouro_ladrao_femea'
  | 'familiar'
  | 'salgueiro'
  | 'sapo_rodda'
  | 'condor'
  | 'filhote_lobo_deserto'
  | 'rocker'
  | 'zangao'
  | 'esqueleto_bestiario'
  // Bestiário Nv 12–20 (14 novos monstros)
  | 'mandragora'
  | 'poporing'
  | 'rabo_de_verme'
  | 'zumbi'
  | 'jiboia'
  | 'creamy'
  | 'esporo'
  | 'andre'
  | 'muka'
  | 'besouro_chifre'
  | 'esporo_venenoso'
  | 'pecopeco'
  | 'yoyo'
  | 'salgueiro_anciao'
  // Bestiário Lote 1 — Nv 21–29 (16 monstros + 2 invocáveis exclusivos)
  | 'filhote_orc'
  | 'senhor_orc_guardiao'
  | 'senhora_orc_guardia'
  | 'anaconda'
  | 'zerom'
  | 'drainliar'
  | 'eggyra'
  | 'goblin_maca'
  | 'goblin_machado'
  | 'goblin_adaga'
  | 'argos'
  | 'giro_goblin'
  | 'golem_bestiario'
  | 'lobo_bestiario'
  | 'pe_grande'
  | 'metaling'
  | 'orc_esqueleto'
  | 'esqueleto_soldado'
  // Bestiário Lote 2 — Nv 21–30 (17 novos monstros)
  | 'poeira'
  | 'metaller'
  | 'sapo_thara'
  | 'caramelo'
  | 'goblin_martelo'
  | 'stapo'
  | 'escorpiao'
  | 'orc_guerreiro'
  | 'orc_zumbi'
  | 'hode'
  | 'louva_a_deus'
  | 'magnolia'
  | 'selvagem'
  | 'lobo_deserto'
  | 'goblin_arqueiro'
  | 'frilldora'
  | 'munak'
  // Bestiário Lote 3 (Parte 1) — Nv 31–40 (11 novos monstros)
  | 'arenoso'
  | 'bongun'
  | 'carnical'
  | 'dokebi'
  | 'encouracado'
  | 'esqueleto_arqueiro'
  | 'goblin_vapor'
  | 'horong'
  | 'marduk'
  | 'matyr'
  | 'mumia'
  // Bestiário Lote 4 — Nv 31–40 (Parte 2) + Especiais / MVPs Adaptados (10 novos monstros)
  | 'requiem'
  | 'senhora_orc'
  | 'sohee'
  | 'talo_de_verme'
  | 'verit'
  | 'zenorc'
  | 'nove_caldas'
  | 'gato_nove_caudas'
  | 'flor_do_luar'
  | 'eddga'
  // Chefes MVPs do Ato de Prontera (Angeling, Deviling, Sasquatch & Besouro-Ladrão Dourado)
  | 'angeling'
  | 'deviling'
  | 'sasquatch'
  | 'besouro_ladrao_dourado'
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

export type ItemRarity = 'normal' | 'rare' | 'epic';

export type RarePassiveBonus = 'flee_1' | 'dc_1' | 'hp_6';

export type EpicTriggerBonus =
  | 'bleed_20'
  | 'burn_20'
  | 'pm_discount_1'
  | 'range_1'
  | 'move_1';

export type EquipmentSetId =
  | 'iron_guard'
  | 'unyielding_bastion'
  | 'sylvan_tracker'
  | 'steppe_sharpshooter'
  | 'spectral_thief'
  | 'wind_dancer'
  | 'elemental_scholar'
  | 'primordial_spark'
  | 'radiant_devotion'
  | 'blessed_shepherd'
  | 'frontier_duel'
  | 'trench_regiment';

export type ArmorId =
  // Equipamentos Iniciais de Aprendiz (4)
  | 'apprentice_heavy_armor'
  | 'apprentice_medium_armor'
  | 'apprentice_jerkin'
  | 'apprentice_tunic'
  | 'iron_plate_armor'
  | 'iron_thorns_armor'
  | 'bastion_anti_projectile'
  | 'riveted_chainmail'
  | 'thermal_brigandine'
  | 'runic_vitality_jerkin'
  | 'reptile_leather_garb'
  | 'howling_wind_cloak'
  | 'barbed_thief_jacket'
  | 'ethereal_weaver_tunic'
  | 'sacred_channeler_habit'
  // Set Armors (10)
  | 'forged_steel_cuirass'
  | 'deerskin_jerkin'
  | 'steppe_camouflage_cloak'
  | 'black_canvas_vest'
  | 'zephyr_acrobat_garb'
  | 'silver_thread_tunic'
  | 'lesser_pyromancer_habit'
  | 'pure_linen_vestment'
  | 'riveted_reinforced_jacket';

export type MainHandId =
  | 'unarmed_fists'
  // Armas Iniciais de Aprendiz (13)
  | 'apprentice_sword_1h'
  | 'apprentice_greatsword_2h'
  | 'apprentice_dagger'
  | 'apprentice_axe_1h'
  | 'apprentice_axe_2h'
  | 'apprentice_mace_1h'
  | 'apprentice_bow'
  | 'apprentice_crossbow'
  | 'apprentice_pistol'
  | 'apprentice_rifle'
  | 'apprentice_staff'
  | 'apprentice_wand'
  | 'apprentice_holy_symbol'
  // 3.1 Lâminas 1M (Espadas)
  | 'gladius_militar'
  | 'trench_broadsword'
  | 'piercing_rapier'
  | 'executioner_sabre'
  | 'volcanic_blade'
  | 'eternal_frost_sword'
  // 3.2 Lâminas 2M (Montantes e Grandes Espadas)
  | 'heavy_steel_greatsword'
  | 'wide_claymore'
  | 'barbed_zweihander'
  | 'seismic_greatsword'
  // 3.3 Lâminas Curtas (Adagas)
  | 'pungent_stiletto'
  | 'crypt_poison_dagger'
  | 'wind_paralyzing_dagger'
  | 'dueling_main_gauche'
  // 3.4 Armas de Impacto e Contusão
  | 'lead_mace'
  | 'heavy_war_hammer'
  | 'crescent_battle_axe_1h'
  | 'crescent_battle_axe_2h'
  | 'radiant_liturgical_mace'
  // 3.5 Armas de Disparo e Pólvora
  | 'sylvan_longbow'
  | 'ashen_fire_bow'
  | 'heavy_hook_crossbow'
  | 'double_flintlock_pistol'
  | 'armor_piercing_rifle'
  // Focos Mágicos e Litúrgicos (Mago / Noviço)
  | 'elemental_wand'
  | 'arcane_staff'
  | 'storm_staff'
  | 'sacred_staff'
  | 'sacred_relic'
  | 'profane_symbol'
  // Set Weapons (12)
  | 'garrison_longsword'
  | 'fortified_vanguard_mace'
  | 'yew_composite_bow'
  | 'notched_heavy_crossbow'
  | 'double_edged_dagger'
  | 'silk_wrapped_gauntlets'
  | 'ash_runic_staff'
  | 'vulcanized_crystal_wand'
  | 'sacred_battle_mace'
  | 'providence_crozier'
  | 'reinforced_revolver_pistol'
  | 'rifled_infantry_carbine';

export type OffHandId =
  | 'none'
  // Secundárias Iniciais de Aprendiz (4)
  | 'apprentice_shield'
  | 'apprentice_offhand_dagger'
  | 'apprentice_offhand_pistol'
  | 'apprentice_tome'
  | 'buckler'
  | 'tower_shield'
  | 'silver_mirror_shield'
  | 'mystic_tome'
  | 'profane_censer'
  | 'parrying_dagger'
  | 'offhand_sword'
  | 'offhand_axe'
  | 'offhand_pistol'
  | 'offhand_wand'
  // Set Shield (1)
  | 'reinforced_tower_shield';

export type RingId =
  | 'none'
  | 'ring_centurion_iron'
  | 'ring_night_stealth'
  | 'ring_sharpshooter'
  | 'ring_merchant_seal'
  // Set Rings (6)
  | 'ring_centurion_set'
  | 'ring_perfect_aim'
  | 'ring_stealth_set'
  | 'ring_igneous_seal'
  | 'ring_restorative_grace'
  | 'ring_calibrated_trigger';

export type AmuletId =
  | 'none'
  | 'amulet_clear_mind'
  | 'amulet_blessed_rosary'
  | 'amulet_hawk_eye'
  | 'amulet_rustic_vigor'
  // Set Amulets (6)
  | 'amulet_living_rock'
  | 'amulet_raptor_eye'
  | 'amulet_whirlwind'
  | 'amulet_clear_mind_set'
  | 'gilded_oak_rosary'
  | 'treated_leather_bandolier';

export type HelmetId =
  | 'none'
  | 'simple_iron_helm'
  | 'closed_guard_helm'
  | 'hunter_hood'
  | 'scout_mask'
  | 'apprentice_tiara'
  | 'ritual_crown';

export interface PrimaryAttributes {
  FOR: number;
  DEX: number;
  AGI: number;
  INT: number;
  VIG: number;
}

export type AttributeKey = keyof PrimaryAttributes;

export interface EquipmentRequirements {
  minLevel: number;
  /** All specified attributes must be >= threshold */
  attrs?: Partial<Record<AttributeKey, number>>;
  /** At least one of the specified attributes must be >= threshold (e.g., AGI 2 or DEX 2) */
  anyAttr?: Partial<Record<AttributeKey, number>>;
}

export type EquipmentSlotKey = 'mainHand' | 'offHand' | 'armor' | 'helmet' | 'ring' | 'amulet';

export type RefineMaterialId = 'oridecon' | 'elunium';

export interface HeroBackpackEntry {
  id: string;
  kind: 'consumable' | 'item' | 'cargo';
  consumableId?: ConsumableId;
  quantity?: number;
  itemUid?: number;
  cargoId?: string;
  cargoLabel?: string;
}

export interface OwnedItemInstance {
  uid: number;
  slot: EquipmentSlotKey;
  itemId: string;
  rarity?: ItemRarity;
  rarePassive?: RarePassiveBonus;
  epicTrigger?: EpicTriggerBonus;
  refineLevel: number;
  imbuedElement?: ElementType;
}

export interface RefineAttemptResult {
  success: boolean;
  uid: number;
  itemLabel: string;
  prevLevel: number;
  nextLevel: number;
  chancePct: number;
  roll: number;
  material: RefineMaterialId;
  cost: number;
}

export interface UnitLoadout {
  armor: ArmorId;
  armorUid?: number;
  armorRefine?: number;
  armorRarity?: ItemRarity;
  armorRarePassive?: RarePassiveBonus;
  armorEpicTrigger?: EpicTriggerBonus;
  armorElement?: ElementType;
  helmet?: HelmetId;
  helmetUid?: number;
  helmetRefine?: number;
  helmetRarity?: ItemRarity;
  helmetRarePassive?: RarePassiveBonus;
  helmetEpicTrigger?: EpicTriggerBonus;
  mainHand: MainHandId;
  mainHandUid?: number;
  mainHandRefine?: number;
  mainHandRarity?: ItemRarity;
  mainHandRarePassive?: RarePassiveBonus;
  mainHandEpicTrigger?: EpicTriggerBonus;
  offHand: OffHandId;
  offHandUid?: number;
  offHandRefine?: number;
  offHandRarity?: ItemRarity;
  offHandRarePassive?: RarePassiveBonus;
  offHandEpicTrigger?: EpicTriggerBonus;
  ring: RingId;
  ringUid?: number;
  ringRefine?: number;
  ringRarity?: ItemRarity;
  ringRarePassive?: RarePassiveBonus;
  ringEpicTrigger?: EpicTriggerBonus;
  amulet: AmuletId;
  amuletUid?: number;
  amuletRefine?: number;
  amuletRarity?: ItemRarity;
  amuletRarePassive?: RarePassiveBonus;
  amuletEpicTrigger?: EpicTriggerBonus;
  imbuedElement?: ElementType;
}

export type HeroSkillMap = Record<string, number>;

export interface SkillTreeNode {
  id: string;
  profession: ProfessionId;
  name: string;
  kind: 'passive' | 'active';
  maxLevel: 1 | 3;
  tier: 1 | 2 | 3;
  prerequisite?: { skillId: string; level: number };
  paCost?: 0 | 1 | 2 | 3;
  pmCost?: number;
  goldCostInRun?: number;
  arenaPmCostOverride?: number;
  cooldown?: number;
  cooldownByLevel?: number[];
  requiresElementChoice?: Array<'Fogo' | 'Água' | 'Vento' | 'Terra'>;
  requiresWeaponCategories?: WeaponCategory[];
  summary: string;
  levelEffects: string[];
}

export type AiPersonaId =
  | 'prudent_sentinel'
  | 'bold_assaulter'
  | 'protective_bulwark'
  | 'relentless_fighter'
  | 'flank_predator'
  | 'tactical_controller'
  | 'area_bombardier'
  | 'elite_hunter'
  | 'pure_medic'
  | 'combat_supporter'
  | 'ally_follower';

export type HeroGender = 'male' | 'female';

export interface UnitCustomizationDraft {
  draftId: string;
  team: Team;
  unitClass: UnitClassId;
  isMonster: boolean;
  monsterSubclass?: MonsterSubclassId;
  profession: ProfessionId;
  gender?: HeroGender;
  headSpriteId?: string;
  label: string;
  race: RaceId;
  humanBonusAttrs: [AttributeKey, AttributeKey];
  baseAttributesOverride?: PrimaryAttributes;
  level: number;
  xp: number;
  skillPoints: number;
  attributePoints?: number;
  allocatedAttributes?: Partial<Record<AttributeKey, number>>;
  skills: HeroSkillMap;
  xpBonusMult?: number;
  exhausted?: boolean;
  element: ElementType;
  loadout: UnitLoadout;
  backpack?: HeroBackpackEntry[];
  startingHp?: number;
  startingPm?: number;
  hpScale?: number;
  rdBonus?: number;
  dcBonus?: number;
  damageScale?: number;
  monsterVariant?: 'armored' | 'colossal';
  visualScale?: number;
  footprintSize?: 1 | 2 | 3;
  isBoss?: boolean;
  isSabotageTarget?: boolean;
  forcedPos?: GridCoord;
  defaultAutoPersona?: AiPersonaId | null;
  defaultAutoPersonaTargetDraftId?: string | null;
  isTemporaryMercenary?: boolean;
  mercenaryCombatsLeft?: number;
  mercenaryOriginalUids?: number[];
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
  | 'pit'
  | 'water_canal';

export type TerrainEffect = 'normal' | 'ice' | 'profane_throne';

export type LegacyArenaBiome = 'default' | 'forest' | 'snow' | 'cavern' | 'volcanic';

export type ThematicArenaBiome =
  | 'prontera_meadow'
  | 'prontera_woods'
  | 'prontera_sewers'
  | 'climax_sanctuary'
  | 'climax_profane'
  | 'payon_fields'
  | 'payon_clearing'
  | 'payon_cave'
  | 'payon_temple';

export type ArenaBiome = LegacyArenaBiome | ThematicArenaBiome;

export type TilePropVariant =
  | 'bush'
  | 'fence'
  | 'stump'
  | 'rock_low'
  | 'tree_thick'
  | 'tree_2x2_origin'
  | 'tree_2x2_part'
  | 'fallen_log'
  | 'sewer_pillar'
  | 'sewer_wall'
  | 'rotten_crate'
  | 'rusted_barrel'
  | 'iron_grate'
  | 'broken_marble_pillar'
  | 'brazier_holy'
  | 'brazier_dark'
  | 'brazier_blue'
  | 'brazier_red'
  | 'low_statue'
  | 'bamboo'
  | 'pine_tree'
  | 'stone_lantern'
  | 'wood_marker'
  | 'moss_wall'
  | 'fern_bush'
  | 'stalagmite'
  | 'temple_pillar'
  | 'temple_wall'
  | 'sarcophagus'
  | 'ceramic_urn'
  | 'broken_minecart'
  | 'cobweb_fence'
  | 'wood_barricade'
  | 'rescue_cage';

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
  sacredBarrierTurns?: number;
  sacredBarrierTeam?: Team;
  magicNullifyZoneTurns?: number;
  magicNullifyZoneTeam?: Team;
  rotation: number;
  carGroupId?: string;
  carPart?: 'front' | 'back' | 'single';
  obstacleHp?: number;
  maxObstacleHp?: number;
  destroyed?: boolean;
  scorchMark?: boolean;
  propVariant?: TilePropVariant;
  isBridge?: boolean;
  isTrail?: boolean;
  isFlankSpawn?: boolean;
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
  | 'prone'
  | 'silenced'
  | 'asleep';

export type StatusResistances = Partial<Record<TacticalStatusId, number>>;

export type AssistMode = 'flee' | 'dc';

export interface SkillExecutionOptions {
  chosenElement?: ElementType;
  assistMode?: AssistMode;
  inRunMode?: boolean;
  runGold?: number;
  availablePotions?: number;
}

export interface SkillDefinition {
  id: string;
  name: string;
  category?: 'maneuver' | 'class_skill' | 'monster';
  skillLevel?: number;
  paCost: 0 | 1 | 2 | 3;
  pmCost: number;
  goldCostInRun?: number;
  arenaPmCostOverride?: number;
  targetType:
    | 'enemy_or_barrel'
    | 'ally'
    | 'self'
    | 'self_or_ally'
    | 'enemy'
    | 'enemy_or_ally'
    | 'area_2x2'
    | 'area_3x3'
    | 'area_3x3_self'
    | 'area_3x3_ally'
    | 'line'
    | 'cleave_2'
    | 'ground_pillars'
    | 'tile_barrier'
    | 'dash_tile';
  damageKind?: DamageKind;
  element?: ElementType;
  useWeaponRange?: boolean;
  range: number;
  cooldown: number;
  damageMultiplier?: number;
  bonusFlatDamage?: number;
  skillPowerBonus?: number;
  skillPrecisionBonus?: number;
  powerStatOverride?: AttributeKey;
  powerStatMultiplier?: number;
  flatMonsterDamage?: number;
  multiHitCount?: number;
  exclusiveWithBasicAttack?: boolean;
  lifestealPct?: number;
  ignoresPhysicalRd?: boolean;
  rdSubtraction?: number;
  ignoreRdPct?: number;
  shredPhysicalRd?: number;
  grantsMoveTiles?: number;
  grantsFullMove?: boolean;
  consumesAllMove?: boolean;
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
  // Universal maneuvers & new 1st-class skill mechanics
  isBasicAttack?: boolean;
  isStandUpAction?: boolean;
  isShoveManeuver?: boolean;
  isTripManeuver?: boolean;
  isAssistManeuver?: boolean;
  isPrepareAction?: boolean;
  isReloadAction?: 'pa' | 'move';
  requiresElementChoice?: Array<'Fogo' | 'Água' | 'Vento' | 'Terra'>;
  requiresWeaponCategories?: WeaponCategory[];
  requiresHpBelowPct?: number;
  stunChancePct?: number;
  freezeOrSlowSplit?: boolean;
  petrifyBaseChancePct?: number;
  proneBaseChancePct?: number;
  revealsHiddenRadius?: number;
  revealDamage?: number;
  appliesHiddenTurns?: number;
  coinFlipBuff?: { flee: number; dmg: number; turns: number };
  isBackwardLeap?: boolean;
  isDashCollision?: boolean;
  dashRange?: number;
  imbueElementTurns?: number;
  imbueBonusDamage?: number;
  placesSacredBarrierTurns?: number;
  guaranteedFollowupHit?: boolean;
  provokeRdPenalty?: number;
  vigorRdBonus?: number;
  magicShieldRdBonus?: number;
  concentrateBonus?: number;
  sandDcPenalty?: number;
  blessingStatBonus?: number;
  blessingUndeadDcPenalty?: number;
  blessingUndeadRdPenalty?: number;
  agiUpBonus?: number;
  agiDownMovePenalty?: number;
  agiDownFleePenalty?: number;
  warcryForBonus?: number;
  warcryDmgBonus?: number;
  gunslingerPanicFlee?: number;
  gunslingerPanicMove?: number;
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
    | 'paralyzed'
    | 'silenced'
    | 'asleep';
  statusTurns?: number;
  statusDamage?: number;
  statusChancePct?: number;
  blindDcPenalty?: number;
  cocoonLockMoveTurns?: number;
  passThroughBehindTiles?: number;
  diveLineMaxRange?: number;
  allySubclassBlessingFilter?: MonsterSubclassId[];
  preventSlowFreezeChain?: boolean;
  freezeIfTargetSlowed?: boolean;
  // Bestiary Stage 2 (Nv 12–20) skill properties
  cleaveFront3?: boolean;
  drainPmOnHit?: number;
  fleeDebuffAmount?: number;
  tempPhysicalRdDebuff?: number;
  appliesRotTurns?: number;
  leavesFireHazardTurns?: number;
  chargeLineMaxRange?: number;
  // Bestiary Batch 1 (Nv 21–29) skill properties
  minRoundToUse?: number;
  summonSubclasses?: MonsterSubclassId[];
  summonDurationTurns?: number;
  selfDestructHpPct?: number;
  reflectMeleePct?: number;
  reflectMeleeTurns?: number;
  blockRdBonus?: number;
  blockRdTurns?: number;
  blockPhysicalOnly?: boolean;
  // Bestiary Batch 2 (Nv 21–30) skill properties
  flatMonsterDamageMin?: number;
  flatMonsterDamageMax?: number;
  stealthAmbushDcBonus?: number;
  stealthAmbushDmgPct?: number;
  // Bestiary Batch 3 (Nv 31–40) skill properties
  isTeleportTile?: boolean;
  // Bestiary Batch 4 (Nv 31–40 Parte 2 & Especiais/MVPs) skill properties
  summonRandomPool?: MonsterSubclassId[][];
  summonSoloSubclasses?: MonsterSubclassId[];
  maxActiveSummons?: number;
  summonStatScale?: number;
  summonWeakenedLabel?: boolean;
  placesMagicNullifyZoneRadius?: number;
  placesMagicNullifyZoneTurns?: number;
  healMin?: number;
  healMax?: number;
  aiHealSelfBelowPct?: number;
  aiHealAllyBelowPct?: number;
  teleportWhenSurrounded?: boolean;
  // Prontera Act MVP Bosses (Angeling, Deviling, Sasquatch & Besouro-Ladrão Dourado) skill properties
  blessingRadius?: number;
  aiPreferLowRdOrRanged?: boolean;
  assumptioReductionPct?: number;
  assumptioTurns?: number;
  description: string;
  synergyHint: string;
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
  footprintSize?: 1 | 2 | 3;
  isBoss?: boolean;
  /** Custo de budget da criatura na composição procedural de salas (MVPs ficam fora do budget) */
  budget?: number;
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
  // Bestiary Stage 1 direct-stat & special mechanic properties
  useDirectStats?: boolean;
  bestiaryLevel?: number;
  monsterRace?: string;
  aiProfile?: MonsterAiProfile;
  metamorphosisTarget?: MonsterSubclassId;
  metamorphosisAfterRounds?: number;
  deathHatchSubclass?: MonsterSubclassId;
  acrobaticLeapReaction?: { distance: number; fleeBonus: number; cooldown: number };
  magicSenseRadius?: number;
  magicSenseMoveBonus?: number;
  magicSenseAgiUpTurns?: number;
  hallucinationTeleportReaction?: {
    maxDist: number;
    attackerDcPenalty: number;
    cooldown: number;
  };
  canWalkOnWater?: boolean;
  holyVulnerabilityMult?: number;
  assistWakeOnAllyAttacked?: boolean;
  switchTargetOnProximityOrAssist?: boolean;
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
  // New statuses for maneuvers & 1st-class skill trees
  hiddenTurns: number;
  vigorTurns: number;
  vigorRdBonus: number;
  magicShieldTurns: number;
  magicShieldRdBonus: number;
  concentrateTurns: number;
  concentrateBonus: number;
  blessingTurns: number;
  blessingBonus: number;
  blessingDebuffTurns: number;
  blessingDebuffDc: number;
  blessingDebuffRd: number;
  agiUpTurns: number;
  agiUpBonus: number;
  agiDownTurns: number;
  agiDownMove: number;
  agiDownFlee: number;
  warcryTurns: number;
  warcryForBonus: number;
  warcryDmgBonus: number;
  coinFlipTurns: number;
  coinFlipFlee: number;
  coinFlipDmg: number;
  gunslingerPanicTurns: number;
  gunslingerPanicFlee: number;
  gunslingerPanicMove: number;
  provokedRdPenalty: number;
  sandBlindTurns: number;
  sandDcPenalty: number;
  assistedFleeTurns: number;
  assistedFleeBonus: number;
  assistedDcBonus: number;
  tempImbueElement?: ElementType;
  tempImbueTurns: number;
  tempImbueBonusDmg: number;
  preparedReaction: boolean;
  zeroFleeTurns?: number;
  cocoonTurns?: number;
  cocoonRdBonus?: number;
  blindDcPenalty?: number;
  magicSenseBonusMove?: number;
  // Bestiary Stage 2 (Nv 12–20) statuses
  rotTurns?: number;
  corrodedRdTurns?: number;
  corrodedRdAmount?: number;
  evasionDebuffTurns?: number;
  evasionDebuffAmount?: number;
  wardBarrierTurns?: number;
  // Bestiary Batch 1 (Nv 21–29) statuses
  meleeReflectTurns?: number;
  meleeReflectPct?: number;
  blockRdTurns?: number;
  blockRdBonus?: number;
  blockPhysicalOnly?: boolean;
  assumptioTurns?: number;
  assumptioReductionPct?: number;
  // Bestiary Batch 2 (Nv 21–30) statuses
  silencedTurns?: number;
  asleepTurns?: number;
  stealthAmbushTurns?: number;
  stealthAmbushDcBonus?: number;
  stealthAmbushDmgPct?: number;
}

export interface DerivedUnitStats {
  attributes: PrimaryAttributes;
  maxHp: number;
  maxPm: number;
  maxPa: number;
  paRegen: number;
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
  spellPmDiscount: number;
  supportPmDiscount: number;
  healBonusPct: number;
  miracleRangeBonus: number;
  requiresReloadAfterShot: boolean;
  passiveHpRegenPerRound: number;
  setRangedRdBonus: number;
  setIgnorePhysicalRd: number;
  setFireMagicDamageBonus: number;
  setMagicDcBonus: number;
  setFlatHealBonus: number;
  setBlessingStatBonus: number;
  statusResistances?: Partial<Record<TacticalStatusId, number>>;
  backpackCapacity?: number;
}

export interface CombatUnit {
  id: string;
  draftId?: string;
  name: string;
  team: Team;
  unitClass: UnitClassId;
  profession?: ProfessionId;
  gender?: HeroGender;
  headSpriteId?: string;
  level: number;
  skills: HeroSkillMap;
  isMonster: boolean;
  monsterSubclass?: MonsterSubclassId;
  monsterVariant?: 'armored' | 'colossal';
  visualScale?: number;
  footprintSize?: 1 | 2 | 3;
  isBoss?: boolean;
  isSabotageTarget?: boolean;
  bossCounterOnCrit?: boolean;
  race: RaceId;
  humanBonusAttrs?: [AttributeKey, AttributeKey];
  element: ElementType;
  loadout: UnitLoadout;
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
  damageScale?: number;
  magicGearDamage: number;
  weaponRange: number;
  isRangedWeapon: boolean;
  shieldRd: number;
  hasDualWield: boolean;
  hasShield: boolean;
  hasFreeOffHand: boolean;
  isTwoHanded: boolean;
  spellPmDiscount?: number;
  supportPmDiscount?: number;
  healBonusPct?: number;
  miracleRangeBonus?: number;
  requiresReloadAfterShot?: boolean;
  needsReload?: boolean;
  passiveHpRegenPerRound?: number;
  setRangedRdBonus?: number;
  setIgnorePhysicalRd?: number;
  setFireMagicDamageBonus?: number;
  setMagicDcBonus?: number;
  setFlatHealBonus?: number;
  setBlessingStatBonus?: number;
  statusResistances?: Partial<Record<TacticalStatusId, number>>;
  backpack?: HeroBackpackEntry[];
  backpackCapacity?: number;
  cargoCarriedCount?: number;
  overloadMovePenalty?: number;
  isEscortNpc?: boolean;
  npcRescued?: boolean;
  npcEscaped?: boolean;
  untargetable?: boolean;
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
  // Bestiary Stage 1 special mechanic runtime fields
  bestiaryLevel?: number;
  monsterRace?: string;
  aiProfile?: MonsterAiProfile;
  metamorphosisTarget?: MonsterSubclassId;
  metamorphosisAfterRounds?: number;
  metamorphosisRoundsAlive?: number;
  deathHatchSubclass?: MonsterSubclassId;
  spawnAtQueueFrontNextRound?: boolean;
  acrobaticLeapReaction?: { distance: number; fleeBonus: number; cooldown: number };
  acrobaticLeapCooldownLeft?: number;
  magicSenseRadius?: number;
  magicSenseMoveBonus?: number;
  magicSenseAgiUpTurns?: number;
  hallucinationTeleportReaction?: {
    maxDist: number;
    attackerDcPenalty: number;
    cooldown: number;
  };
  hallucinationTeleportCooldownLeft?: number;
  canWalkOnWater?: boolean;
  holyVulnerabilityMult?: number;
  territorialEngaged?: boolean;
  assistWakeOnAllyAttacked?: boolean;
  switchTargetOnProximityOrAssist?: boolean;
  lastAllyAttackerId?: string | null;
  visionAlerted?: boolean;
  summonTurnsRemaining?: number;
  summonedByUnitId?: string;
  alive: boolean;
  pa: number;
  maxPa: number;
  paRegen: number;
  hasTakenFirstTurn?: boolean;
  moveTilesLeft: number;
  freeMoveAvailable: boolean;
  hasMovedThisTurn: boolean;
  movedTilesThisTurn: number;
  usedBasicAttackThisTurn?: boolean;
  usedSkillThisTurn?: boolean;
  usedMonsterSpecialSkillThisTurn?: boolean;
  usedMonsterActionThisTurn?: boolean;
  usedSprintThisTurn?: boolean;
  usedConsumableThisTurn?: boolean;
  lastAttackedEnemyId?: string;
  potionsLeft?: number;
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
  blockedBySacredBarrier?: boolean;
}

export type SoundEventType =
  // 19 original tactical & UI sound events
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
  | 'defeat'
  // Expanded combat, status & tactical SFX
  | 'unit_death'
  | 'ally_death'
  | 'summon'
  | 'dash_teleport'
  | 'reaction_trigger'
  | 'hazard_trigger'
  | 'debuff_apply'
  | 'reload_weapon'
  // Elemental & signature skill SFX
  | 'skill_fire'
  | 'skill_water_ice'
  | 'skill_wind'
  | 'skill_earth'
  | 'skill_holy'
  | 'skill_shadow_poison'
  | 'skill_bow_barrage'
  | 'skill_heavy_melee'
  // Items, economy, progression & UI SFX
  | 'use_potion'
  | 'equip_item'
  | 'shop_coin'
  | 'blacksmith_forge'
  | 'level_up'
  | 'reward_chest'
  | 'ui_click'
  | 'ui_error';

export type BgmTrackId =
  // Menus & Hubs
  | 'bgm_menu'
  | 'bgm_camp'
  | 'bgm_tower_hub'
  | 'bgm_village'
  // Thematic & legacy battle arenas
  | 'bgm_combat_default'
  | 'bgm_boss'
  | 'bgm_prontera_meadow'
  | 'bgm_prontera_woods'
  | 'bgm_prontera_sewers'
  | 'bgm_climax_sanctuary'
  | 'bgm_climax_profane'
  | 'bgm_payon_fields'
  | 'bgm_payon_clearing'
  | 'bgm_payon_cave'
  | 'bgm_payon_temple'
  | 'bgm_biome_forest'
  | 'bgm_biome_snow'
  | 'bgm_biome_cavern'
  | 'bgm_biome_volcanic'
  // Post-battle themes
  | 'bgm_victory_theme'
  | 'bgm_defeat_theme';

export type SoundCatalogKey = SoundEventType | BgmTrackId;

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
  delayMs?: number;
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
  profession?: ProfessionId;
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
  buffsApplied?: number;
  debuffsApplied?: number;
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
  goldSpentInCombat?: number;
  unitSummaries?: Record<string, UnitCombatSummary>;
}

export interface GameState {
  phase:
    | 'setup'
    | 'village'
    | 'recruit_draft'
    | 'act1_hub'
    | 'tower_setup'
    | 'tower_hub'
    | 'deployment'
    | 'customize'
    | 'combat'
    | 'gameover';
  mapSize: MapSize;
  mapWidth: number;
  mapHeight: number;
  mapSeed: number;
  biome?: ArenaBiome;
  weather: WeatherType;
  grid: TileData[][];
  units: CombatUnit[];
  initiativeOrder: string[];
  activeTurnIndex: number;
  round: number;
  winner: Team | null;
  logs: CombatLogEntry[];
  stats: MatchStats;
  contractRuntime?: CombatContractRuntime | null;
}

// =====================================================================
// Meta-Progression (Vila, Baú Espiritual & Herança) & 4-Act Campaign
// =====================================================================

export type CampaignActId = 0 | 1 | 2 | 3 | 4;

export type Act1RouteBranch =
  | 'prontera_woods'
  | 'prontera_sewers'
  | 'payon_cave'
  | 'payon_fields';

export type CampaignNodeKind =
  | 'base'
  | 'combat'
  | 'bifurcation'
  | 'outpost'
  | 'elite'
  | 'boss';

export type SideContractKind =
  | 'extraction'
  | 'sabotage'
  | 'escort'
  | 'defense'
  | 'arena'
  | 'work'
  | 'rescue'
  | 'mini_act';

export interface ContractCargoNode {
  id: string;
  x: number;
  z: number;
  pos?: GridCoord;
  label: string;
  collected: boolean;
  extracted?: boolean;
  carriedByUnitId?: string;
  destroyed?: boolean;
}

export interface ContractStructureTarget {
  id: string;
  x: number;
  z: number;
  pos?: GridCoord;
  label: string;
  name?: string;
  hp: number;
  maxHp: number;
  destroyed: boolean;
}

export interface CombatContractRuntime {
  contractId: string;
  kind: SideContractKind;
  title: string;
  objectiveText: string;
  objectiveLabel?: string;
  maxRounds?: number;
  surviveRounds?: number;
  safeZoneTiles: GridCoord[];
  cargoNodes?: ContractCargoNode[];
  cargoExtracted?: number;
  cargoTotal?: number;
  cargoTarget?: number;
  sabotageTargets?: ContractStructureTarget[];
  sabotageUnitMode?: boolean;
  sabotageTotalUnits?: number;
  defenseCrates?: ContractStructureTarget[];
  escortEscaped?: number;
  escortEscapedCount?: number;
  escortDied?: number;
  escortDeadCount?: number;
  escortTotal?: number;
  escortTotalNpcs?: number;
  rescuedNpcHpRatio?: number;
  rescueAlarmTriggered?: boolean;
  firstCargoCollectedRound?: number;
  canRetreat: boolean;
  retreated?: boolean;
  contractOutcome?: 'victory' | 'partial' | 'failed';
  reinforcementInterval?: number;
  reinforcementWave?: number;
  nextReinforcementRound?: number;
  reinforcementsSpawned?: number;
  reinforcementBudgetMin?: number;
  reinforcementBudgetMax?: number;
  reinforcementMaxPerWave?: number;
  reinforcementScheduledRounds?: number[];
  reinforcementTriggerMode?: 'after_first_cargo' | 'scheduled_rounds' | 'after_alarm' | 'periodic';
  reinforcementPool?: Array<{
    family: MonsterFamilyId;
    subclass: MonsterSubclassId;
    label: string;
    budget?: number;
    maxPerWave?: number;
  }>;
}

export interface CampaignNodeState {
  index: number; // 0..N
  id: string;
  stageCode?: string;
  title: string;
  subtitle: string;
  description: string;
  kind: CampaignNodeKind;
  completed: boolean;
  unlockedContractId?: string;
  arenaCard?: ArenaMissionCard;
  recruitmentAvailable?: boolean;
  recruited?: boolean;
}

export interface SideContractState {
  id: string;
  code?: string;
  kind: SideContractKind;
  title: string;
  subtitle: string;
  description: string;
  rewardSummary: string;
  unlockedAtNode: number;
  unlockStageLabel?: string;
  minDeployed?: number;
  maxDeployed?: number;
  completed: boolean;
  failed?: boolean;
  arenaCard?: ArenaMissionCard;
  sabotageBossHpPenaltyPct?: number;
  sabotageEscortReduction?: number;
  sabotageEscortBudgetHalved?: boolean;
  dualChoiceMode?: 'work_or_defense';
  chosenDualOption?: 'work' | 'defense';
}

export interface WorkContractAssignment {
  draftId: string;
  heroLabel: string;
  actId: CampaignActId;
  expectedGold: number;
  expectedForgeFragments: number;
  combatsRemaining: number;
  totalCombats: number;
  accumulatedXp: number;
}

export interface LoreClueEntry {
  id: string;
  title: string;
  regionTag: 'Glastheim' | 'Rekenber' | 'Morroc';
  summary: string;
  unlockedAtNode: number;
}

export interface RoadEventChoice {
  id: string;
  label: string;
  effectHint: string;
  kind:
    | 'recruit_hero'
    | 'supplies'
    | 'fragments_gold'
    | 'party_recovery'
    | 'tactical_xp';
  goldGain?: number;
  fragmentsGain?: number;
  xpGain?: number;
  hpRecoverPct?: number;
  pmRecoverPct?: number;
  consumables?: Partial<Record<ConsumableId, number>>;
}

export interface RoadEventDefinition {
  id: string;
  triggerAfterNode: number;
  title: string;
  subtitle: string;
  narrative: string;
  clue: LoreClueEntry;
  choices: RoadEventChoice[];
}

export interface MiniActProgressState {
  status: 'locked' | 'available' | 'between_stages' | 'completed';
  stage1Cleared: boolean;
  stage2Cleared: boolean;
  routeBranch: Act1RouteBranch;
  stage1GoldEarned?: number;
  stage1FragmentsEarned?: number;
}

export interface ActCheckpointSnapshot {
  actId: CampaignActId;
  savedAtLabel: string;
  gold: number;
  potions: number;
  antidotes: number;
  greaterPotions?: number;
  manaHerbs?: number;
  elementalOils?: number;
  wardScrolls?: number;
  skillManuals: number;
  forgeFragments: number;
  nextItemUid: number;
  itemInstances: OwnedItemInstance[];
  reserveSquad: UnitCustomizationDraft[];
  deployedIds: string[];
  act1Route: Act1RouteBranch | null;
  currentNodeIndex: number;
  campaignNodes: CampaignNodeState[];
  sideContracts: SideContractState[];
  resolvedRoadEventIds?: string[];
  loreClues?: LoreClueEntry[];
  miniActProgress?: MiniActProgressState | null;
}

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
  /** Persistent Spiritual Chest (accessible only outside active Acts) */
  spiritualChest?: OwnedItemInstance[];
  /** Equipment + backpack items left behind by the previous abandoned/fallen party */
  pendingLegacyItems?: OwnedItemInstance[];
  legacyGeneration?: number;
  nextMetaItemUid?: number;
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
  | 'forest_boss'
  | 'rescue_stronghold'
  | 'prontera_meadow'
  | 'prontera_woods'
  | 'prontera_sewers'
  | 'climax_sanctuary'
  | 'climax_profane'
  | 'payon_fields'
  | 'payon_fields_dense'
  | 'payon_clearing'
  | 'payon_cave'
  | 'payon_temple'
  | 'contract_extraction'
  | 'contract_sabotage'
  | 'contract_defense'
  | 'contract_rescue'
  | 'contract_arena';

export type SecondaryChallengeId =
  | 'no_deaths'
  | 'speed_4_rounds'
  | 'speed_5_rounds'
  | 'speed_6_rounds'
  | 'speed_7_rounds'
  | 'pit_push_trigger'
  | 'denial_profane_throne';

export interface ArenaEnemySpec {
  family: MonsterFamilyId;
  subclass: MonsterSubclassId;
  label: string;
  isBoss?: boolean;
  isSabotageTarget?: boolean;
  forcedPos?: GridCoord;
  hpScale?: number;
  damageScale?: number;
  rdBonus?: number;
  dcBonus?: number;
  footprintSize?: 1 | 2 | 3;
  visualScale?: number;
}

export interface BudgetPoolEntry {
  subclass: MonsterSubclassId;
  maxCount: number;
  budgetOverride?: number;
  labelOverride?: string;
  weight?: number;
  rareChancePct?: number;
  rareMinRemainingAfterMust?: number;
  onlyIfHeroesAtLeast?: number;
}

export interface BudgetMustGroup {
  pickOneOf: MonsterSubclassId[];
  count?: number;
  markSabotageTarget?: boolean;
  budgetOverrideMap?: Partial<Record<MonsterSubclassId, number>>;
  labelOverrideMap?: Partial<Record<MonsterSubclassId, string>>;
  optional?: boolean;
}

export type BudgetRoomRuleId =
  | 'act0_01_combat1'
  | 'act0_01_combat2'
  | 'act0_a1_max2_b3'
  | 'act0_a2_elite_lock_5_6'
  | 'act0_b1_egg_needs_2_mobile'
  | 'act0_b2_female_swarm_priority'
  | 'act0_mvp_angeling_or_deviling'
  | 'act1_11_combat1_wormtail_cap'
  | 'act1_a1_cave_rare_archer'
  | 'act1_a2_archer_sohee_cap2'
  | 'act1_a3_cat_caps_horong1'
  | 'act1_b1_wolf_pack_pair'
  | 'act1_b2_elder_bigfoot_cap'
  | 'act1_mvp_eddga_h6_ninetail'
  | 'contract_01_extraction'
  | 'contract_02_sabotage'
  | 'contract_11_defense'
  | 'contract_12_rescue'
  | 'contract_13_extermination';

export interface BudgetRoomConfig {
  stageKey: string;
  actId: CampaignActId;
  expectedHeroes: number;
  baseBudget: number;
  minPoolCost: number;
  mustGroups?: BudgetMustGroup[];
  pool: BudgetPoolEntry[];
  bossOutsideBudget?: {
    pickOneOf: MonsterSubclassId[];
    escortPoolByBoss?: Partial<Record<MonsterSubclassId, BudgetPoolEntry[]>>;
  };
  ruleIds?: BudgetRoomRuleId[];
  roomSeedOffset?: number;
  pendingSubclasses?: string[];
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
  biome?: ArenaBiome;
  contractArenaTheme?: 'extraction' | 'sabotage' | 'defense' | 'rescue' | 'arena';
  primaryObjective: string;
  secondaryChallengeId: SecondaryChallengeId;
  secondaryChallengeLabel: string;
  secondaryGoldBonus: number;
  enemies: ArenaEnemySpec[];
  budgetRoom?: BudgetRoomConfig;
  budgetSummaryText?: string;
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
    | 'skill_manual'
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

export type ConsumableId =
  | 'potion'
  | 'greater_potion'
  | 'mana_herb'
  | 'antidote'
  | 'elemental_oil'
  | 'ward_scroll';

export interface Act1MarketOffer {
  id: string;
  kind:
    | 'weapon'
    | 'offhand'
    | 'armor'
    | 'helmet'
    | 'ring'
    | 'amulet'
    | 'skill_manual'
    | 'potion'
    | 'greater_potion'
    | 'mana_herb'
    | 'antidote'
    | 'elemental_oil'
    | 'ward_scroll'
    | 'oridecon'
    | 'elunium'
    | 'forge_fragment'
    | 'mercenary';
  title: string;
  subtitle: string;
  price: number;
  quantity?: number;
  purchased?: boolean;
  mainHandId?: MainHandId;
  offHandId?: OffHandId;
  armorId?: ArmorId;
  helmetId?: HelmetId;
  ringId?: RingId;
  amuletId?: AmuletId;
  rarity?: ItemRarity;
  rarePassive?: RarePassiveBonus;
  epicTrigger?: EpicTriggerBonus;
  mercenaryDraft?: UnitCustomizationDraft;
  mercenaryLevel?: number;
  mercenaryDefaultCombats?: number;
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
  xpAdded: number;
  prevLevel: number;
  newLevel: number;
  skillPointsGained: number;
  currentXp: number;
  nextLevelXp: number | null;
  impactScore?: number;
  impactPct?: number;
  floorXp?: number;
  impactBonusXp?: number;
}

export interface RunRewardOption {
  id: string;
  kind:
    | 'gold'
    | 'weapon'
    | 'offhand'
    | 'armor'
    | 'helmet'
    | 'ring'
    | 'amulet'
    | 'skill_manual'
    | 'oridecon'
    | 'elunium'
    | 'forge_fragment';
  title: string;
  subtitle: string;
  goldAmount?: number;
  quantity?: number;
  mainHandId?: MainHandId;
  offHandId?: OffHandId;
  armorId?: ArmorId;
  helmetId?: HelmetId;
  ringId?: RingId;
  amuletId?: AmuletId;
  rarity?: ItemRarity;
  rarePassive?: RarePassiveBonus;
  epicTrigger?: EpicTriggerBonus;
}

export interface RunState {
  version: 4;
  active: boolean;
  seed: number;
  gold: number;
  lastGoldEarned?: number;
  potions: number;
  antidotes: number;
  greaterPotions?: number;
  manaHerbs?: number;
  elementalOils?: number;
  wardScrolls?: number;
  skillManuals: number;
  oridecon: number;
  elunium: number;
  forgeFragments?: number;
  lastOrideconEarned?: number;
  lastEluniumEarned?: number;
  lastForgeFragmentsEarned?: number;
  nextItemUid: number;
  itemInstances: OwnedItemInstance[];
  lastRefineResult?: RefineAttemptResult | null;
  campActionAvailable: boolean;
  reserveSquad: UnitCustomizationDraft[];
  deployedIds: string[];
  manualPositions: Record<string, GridCoord>;
  squad: UnitCustomizationDraft[];
  unlockedMainHands: MainHandId[];
  unlockedOffHands: OffHandId[];
  unlockedArmors: ArmorId[];
  unlockedHelmets?: HelmetId[];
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
    campaignNodeIndex?: number;
    contractId?: string;
    contractKind?: SideContractKind;
    miniActStage?: 1 | 2;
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
  // 4-Act Linear Campaign + Act 1 7-Node Route + Checkpoints + Contracts + Road Events + Mini-Act
  campaignMode?: boolean;
  currentAct?: CampaignActId;
  inActActive?: boolean;
  act1Route?: Act1RouteBranch | null;
  currentNodeIndex?: number;
  campaignNodes?: CampaignNodeState[];
  sideContracts?: SideContractState[];
  workContract?: WorkContractAssignment | null;
  workContractReturnLog?: string | null;
  bossSabotageHpPenaltyPct?: number;
  bossSabotageEscortReduction?: number;
  sabotageBossHpPenaltyPct?: number;
  sabotageEscortReduction?: number;
  sabotageEscortBudgetHalved?: boolean;
  actXpEarnedTotal?: number;
  actCheckpoint?: ActCheckpointSnapshot | null;
  act0Completed?: boolean;
  act1CheckpointUnlocked?: boolean;
  act2CheckpointReady?: boolean;
  act2CheckpointUnlocked?: boolean;
  lastContractSummary?: string | null;
  activeCampaignTarget?: { kind: 'node' | 'contract' | 'mini_act'; targetId: string };
  outpostRecruitCandidates?: UnitCustomizationDraft[];
  resolvedRoadEventIds?: string[];
  pendingRoadEventId?: string | null;
  loreClues?: LoreClueEntry[];
  miniActProgress?: MiniActProgressState | null;
}

// =====================================================================
// Endless Tower ("Subir a Torre") Types
// =====================================================================

export interface TowerFallenHero {
  draftId: string;
  label: string;
  profession: ProfessionId;
  level: number;
  floorDied: number;
}

export interface TowerEnemySpec {
  family: MonsterFamilyId;
  subclass: MonsterSubclassId;
  label: string;
  isBoss?: boolean;
  hpScale: number;
  rdBonus: number;
  dcBonus: number;
  damageScale: number;
  monsterVariant?: 'armored' | 'colossal';
  visualScale?: number;
  footprintSize?: 1 | 2 | 3;
}

export interface TowerFloorSpec {
  floor: number;
  seed: number;
  title: string;
  subtitle: string;
  biome: ArenaBiome;
  weather: WeatherType;
  mapSize: MapSize;
  mapWidth: number;
  mapHeight: number;
  density: ArenaDensityType;
  isBossFloor: boolean;
  roomArchetype?: 'horde' | 'pack_leader' | 'armored_vanguard' | 'elite' | 'boss';
  themeName?: string;
  threatRating: number;
  enemies: TowerEnemySpec[];
  rewardGold: number;
}

export interface TowerXpGainEntry extends RunXpGainSummary {
  participated: boolean;
}

export interface TowerFloorResult {
  floorCleared: number;
  floorTitle: string;
  wasBossFloor: boolean;
  goldEarned: number;
  goldSpentInCombat: number;
  lootLabel?: string;
  bonusPotions: number;
  bonusGreaterPotions?: number;
  bonusManaHerbs?: number;
  bonusAntidotes: number;
  bonusElementalOils?: number;
  bonusWardScrolls?: number;
  bonusSkillManuals: number;
  bonusOridecon: number;
  bonusElunium: number;
  xpGains: TowerXpGainEntry[];
  casualties: TowerFallenHero[];
  recruitedHero?: UnitCustomizationDraft | null;
  unlockedPause: boolean;
}

export interface TowerRecord {
  version: 1;
  highestFloorReached: number;
  highestFloorCleared: number;
  totalFloorsCleared: number;
  totalBossesDefeated: number;
  totalRunsAttempted: number;
}

export interface TowerState {
  version: 1;
  active: boolean;
  failed: boolean;
  seed: number;
  floor: number;
  highestFloorCleared: number;
  bossesDefeated: number;
  gold: number;
  potions: number;
  greaterPotions?: number;
  manaHerbs?: number;
  antidotes: number;
  elementalOils?: number;
  wardScrolls?: number;
  backpacksInitialized?: boolean;
  skillManuals: number;
  oridecon: number;
  elunium: number;
  nextItemUid: number;
  itemInstances: OwnedItemInstance[];
  lastRefineResult?: RefineAttemptResult | null;
  roster: UnitCustomizationDraft[];
  deployedIds: string[];
  fallenHeroes: TowerFallenHero[];
  unlockedMainHands: MainHandId[];
  unlockedOffHands: OffHandId[];
  unlockedArmors: ArmorId[];
  unlockedHelmets?: HelmetId[];
  unlockedRings: RingId[];
  unlockedAmulets: AmuletId[];
  imbuedMainHands: Partial<Record<MainHandId, ElementType>>;
  imbuedArmors: Partial<Record<ArmorId, ElementType>>;
  pauseActive: boolean;
  healerUsedThisPause: boolean;
  marketOffers: Act1MarketOffer[];
  currentFloorSpec: TowerFloorSpec;
  lastFloorResult?: TowerFloorResult | null;
  awaitingSummary: boolean;
}

