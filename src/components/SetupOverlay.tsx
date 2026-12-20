import React, { useState } from 'react';
import {
  BookOpen,
  Bot,
  Box,
  Building2,
  Compass,
  Crosshair,
  Dices,
  Droplets,
  Eye,
  EyeOff,
  Feather,
  FileSpreadsheet,
  Flame,
  FlaskConical,
  ImagePlus,
  Layers,
  Mountain,
  Play,
  RefreshCw,
  Shield,
  Shuffle,
  Skull,
  Sparkles,
  Swords,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { ArsenalSheetsModal } from './ArsenalSheetsModal';
import { HeadlessBalanceLabModal } from './HeadlessBalanceLabModal';
import { ExportCatalogKind } from '../game/arsenalExport';
import { MissingSpritesTab } from './MissingSpritesTab';
import { SoundsTab } from './SoundsTab';
import { SkillIconTile, UnitAvatarFrame } from './SpriteVisuals';
import { BOSS_RD_MULTIPLIER } from '../game/combatEngine';
import {
  getArchetypeFleeTrait,
  getEnemyArchetypeIdForSpecies,
  getEnemyArchetypeMeta,
} from '../game/enemyArchetypes';
import { ELEMENT_META, WEATHER_META } from '../game/elements';
import { ARENA_DENSITY_META, ARENA_DENSITY_ORDER } from '../game/mapGenerator';
import {
  getThematicBiomeDisplayName,
  QUICK_BATTLE_BIOME_OPTIONS,
} from '../game/thematicMapGenerator';
import {
  getArchetypeColorHex,
  getDefaultSubclassForFamily,
  isMonsterArchetype,
  MONSTER_FAMILIES,
  MONSTER_FAMILY_ORDER,
  MONSTER_SUBCLASSES,
} from '../game/monsters';
import { PROFESSION_DEFINITIONS, PROFESSION_ORDER } from '../game/professions';
import { SKILL_TREES } from '../game/skillTree';
import {
  getBiomeSpriteKey,
  getHeroSpriteKey,
  getMonsterSpriteKey,
} from '../game/spriteCatalog';
import { useSoundStore } from '../game/soundStore';
import { useSpriteStore } from '../game/spriteStore';
import {
  ArenaBiome,
  ArenaDensitySelection,
  MapDimensions,
  MapSizePreset,
  MetaProgressState,
  ProfessionId,
  RunState,
  TowerRecord,
  TowerState,
  UnitClassId,
  WeatherType,
} from '../game/types';

interface SetupOverlayProps {
  mapSizePreset: MapSizePreset;
  mapDimensions: MapDimensions;
  arenaBiome: ArenaBiome;
  arenaDensity: ArenaDensitySelection;
  arenaSpawnMode: 'standard' | 'scattered';
  weather: WeatherType;
  blueSlots: UnitClassId[];
  redSlots: UnitClassId[];
  muted: boolean;
  savedRun: RunState | null;
  savedTower: TowerState | null;
  towerRecord: TowerRecord;
  metaProgress: MetaProgressState;
  onChangeMapSizePreset: (preset: MapSizePreset) => void;
  onChangeArenaBiome: (biome: ArenaBiome) => void;
  onChangeArenaDensity: (density: ArenaDensitySelection) => void;
  onChangeArenaSpawnMode: (mode: 'standard' | 'scattered') => void;
  onChangeWeather: (weather: WeatherType) => void;
  onRerollMap: () => void;
  onChangeTeamSize: (team: 'blue' | 'red', delta: number) => void;
  onChangeTeamSlot: (team: 'blue' | 'red', slotIndex: number, classId: UnitClassId) => void;
  onApplyPreset: (preset: 'balanced' | 'skirmish' | 'siege') => void;
  onStartCombat: () => void;
  onRandomCombat: () => void;
  onAutoCombat: (mode: 'normal' | 'random') => void;
  onStartNewRun: () => void;
  onContinueRun: () => void;
  onAbandonRun: () => void;
  onStartNewTower: () => void;
  onContinueTower: () => void;
  onAbandonTower: () => void;
  onOpenVillage: () => void;
  onToggleMute: () => void;
}

export const AptitudeIcon: React.FC<{ aptitude: ProfessionId | string; className?: string }> = ({
  aptitude,
  className = 'w-4 h-4',
}) => {
  if (aptitude === 'swordsman') return <Shield className={className} />;
  if (aptitude === 'archer' || aptitude === 'gunslinger') return <Crosshair className={className} />;
  if (aptitude === 'mage') return <Flame className={className} />;
  if (aptitude === 'acolyte') return <Sparkles className={className} />;
  if (aptitude === 'thief') return <Crosshair className={className} />;
  if (aptitude === 'merchant') return <Compass className={className} />;
  if (aptitude === 'taekwon') return <Swords className={className} />;
  return <Compass className={className} />;
};

export const ArchetypeIcon: React.FC<{
  classId: UnitClassId;
  aptitude?: ProfessionId | string;
  className?: string;
}> = ({ classId, aptitude, className = 'w-4 h-4' }) => {
  if (classId === 'combatant') {
    if (aptitude) return <AptitudeIcon aptitude={aptitude} className={className} />;
    return <Swords className={className} />;
  }
  if (classId === 'campos_prontera') return <Droplets className={className} />;
  if (classId === 'esgotos_catacumbas') return <Skull className={className} />;
  if (classId === 'floresta_pantano') return <Mountain className={className} />;
  if (classId === 'deserto_savana') return <Flame className={className} />;
  if (classId === 'adicionados') return <Sparkles className={className} />;
  if (classId === 'goblin') return <Swords className={className} />;
  if (classId === 'orc_monster') return <Swords className={className} />;
  if (classId === 'skeleton') return <Skull className={className} />;
  if (classId === 'golem') return <Mountain className={className} />;
  if (classId === 'harpy_specter') return <Feather className={className} />;
  if (classId === 'serpent') return <Compass className={className} />;
  if (classId === 'wolf') return <Swords className={className} />;
  if (classId === 'salamander') return <Flame className={className} />;
  if (classId === 'nomad') return <Crosshair className={className} />;
  return <Droplets className={className} />;
};

function getArchetypeQuickStats(classId: UnitClassId): string {
  if (isMonsterArchetype(classId)) {
    const fam = MONSTER_FAMILIES[classId];
    const defSub = MONSTER_SUBCLASSES[getDefaultSubclassForFamily(classId)];
    const skillNames = defSub.skills
      .filter((s) => s.id !== 'dodge')
      .map((s) => s.name)
      .join(', ');
    return `${fam.subclasses.length} sub. · PV ~${defSub.maxHp} · RD ${defSub.physicalRd}/${defSub.magicRd} · Ações: ${skillNames}`;
  }
  return 'Combatente Humano (Profissão da 1ª Classe, Armas e Árvore de Habilidades editáveis a seguir)';
}

export const SetupOverlay: React.FC<SetupOverlayProps> = ({
  mapSizePreset,
  mapDimensions,
  arenaBiome,
  arenaDensity,
  arenaSpawnMode,
  weather,
  blueSlots,
  redSlots,
  muted,
  savedRun,
  savedTower,
  towerRecord,
  metaProgress,
  onChangeMapSizePreset,
  onChangeArenaBiome,
  onChangeArenaDensity,
  onChangeArenaSpawnMode,
  onChangeWeather,
  onRerollMap,
  onChangeTeamSize,
  onChangeTeamSlot,
  onApplyPreset,
  onStartCombat,
  onRandomCombat,
  onAutoCombat,
  onStartNewRun,
  onContinueRun,
  onAbandonRun,
  onStartNewTower,
  onContinueTower,
  onAbandonTower,
  onOpenVillage,
  onToggleMute,
}) => {
  const [tab, setTab] = useState<
    'setup' | 'proficiencies' | 'bestiary' | 'missing_sprites' | 'sounds'
  >('setup');
  const [missingSpriteJumpQuery, setMissingSpriteJumpQuery] = useState<string>('');
  const [inspectArena, setInspectArena] = useState(false);
  const [showAutoPrompt, setShowAutoPrompt] = useState(false);
  const [sheetsModalCatalog, setSheetsModalCatalog] = useState<ExportCatalogKind | null>(null);
  const [showBalanceLab, setShowBalanceLab] = useState(false);

  const {
    stats: spriteStats,
    arenaRenderMode,
    toggleArenaRenderMode,
    hasSprite,
    resolve: resolveSprite,
  } = useSpriteStore();
  const { stats: soundStats } = useSoundStore();

  const blueTotal = blueSlots.length;
  const redTotal = redSlots.length;
  const canStart = blueTotal >= 1 && redTotal >= 1;

  const jumpToMissingSprite = (searchQuery: string) => {
    setMissingSpriteJumpQuery(searchQuery);
    setTab('missing_sprites');
  };

  if (inspectArena) {
    return (
      <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-4">
        <div className="pointer-events-auto self-center flex items-center gap-3 rounded-xl ro-hud-bar px-4 py-2">
          <span className="text-xs font-medium text-[#d8e7ff]">
            Arena {mapDimensions.width}×{mapDimensions.height} ·{' '}
            {getThematicBiomeDisplayName(arenaBiome)}
            {arenaBiome === 'default'
              ? ` (${ARENA_DENSITY_META[arenaDensity].name})`
              : ''}{' '}
            · Botão direito arrasta · Q/E gira · C centraliza
          </span>
          <button
            onClick={onRerollMap}
            className="flex items-center gap-1.5 rounded-lg border border-[#4c73b0] bg-[#16284a] px-3 py-1.5 text-xs font-semibold text-[#f4cc6c] hover:bg-[#1f3763] transition cursor-pointer whitespace-nowrap shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Novo Mapa
          </button>
          <button
            onClick={() => setInspectArena(false)}
            className="flex items-center gap-1.5 rounded-lg ro-btn-gold px-3 py-1.5 text-xs font-bold transition cursor-pointer whitespace-nowrap shrink-0"
          >
            <EyeOff className="w-3.5 h-3.5" />
            Voltar ao Painel
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex items-center justify-center p-4">
      <div className="pointer-events-auto w-full max-w-6xl rounded-2xl ro-window overflow-hidden">
        {/* Classic Ragnarok Royal-Cobalt Header Bar */}
        <div className="ro-header flex flex-wrap items-center justify-between gap-3 px-5 py-3.5">
          <div className="flex items-center gap-3">
            <svg
              width="36"
              height="36"
              viewBox="0 0 36 36"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              aria-hidden="true"
            >
              <polygon
                points="18,2 33,10 33,26 18,34 3,26 3,10"
                fill="#112447"
                stroke="#f4cc6c"
                strokeWidth="2"
              />
              <polygon
                points="18,7 27,12 27,23 18,28 9,23 9,12"
                fill="#1d3b73"
                stroke="#7cb2ff"
                strokeWidth="1.2"
              />
              <path d="M18 9.5L22.5 18L18 26.5L13.5 18L18 9.5Z" fill="#f6d378" />
            </svg>
            <div>
              <h1 className="font-display text-lg font-bold tracking-wider text-[#fff7e0] drop-shadow-sm">
                BASTION GRID
              </h1>
              <p className="text-xs text-[#c7dcf7]">
                Crônicas Táticas de Midgard · 8 Profissões, Conjuntos, Bestiário &amp; Sprites 2.5D
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Segmented Classic RPG Tabs — "Sprites em falta" directly after "Bestiário" */}
            <div className="flex flex-wrap rounded-xl border border-[#5d87c9]/70 bg-[#0d1a33]/90 p-0.5 text-xs shadow-inner">
              <button
                onClick={() => setTab('setup')}
                className={`rounded-lg px-3 py-1.5 font-semibold transition cursor-pointer whitespace-nowrap shrink-0 ${
                  tab === 'setup'
                    ? 'ro-btn-gold'
                    : 'text-[#c2d7f5] hover:text-white'
                }`}
              >
                Arena &amp; Grupos
              </button>
              <button
                onClick={() => setTab('proficiencies')}
                className={`rounded-lg px-3 py-1.5 font-semibold transition cursor-pointer whitespace-nowrap shrink-0 ${
                  tab === 'proficiencies'
                    ? 'ro-btn-gold'
                    : 'text-[#c2d7f5] hover:text-white'
                }`}
              >
                Profissões &amp; Habilidades (8)
              </button>
              <button
                onClick={() => setTab('bestiary')}
                className={`rounded-lg px-3 py-1.5 font-semibold transition cursor-pointer whitespace-nowrap shrink-0 ${
                  tab === 'bestiary'
                    ? 'ro-btn-gold'
                    : 'text-[#c2d7f5] hover:text-white'
                }`}
              >
                Bestiário
              </button>
              <button
                onClick={() => {
                  setMissingSpriteJumpQuery('');
                  setTab('missing_sprites');
                }}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-semibold transition cursor-pointer whitespace-nowrap shrink-0 ${
                  tab === 'missing_sprites'
                    ? 'ro-btn-gold'
                    : 'text-[#c2d7f5] hover:text-white'
                }`}
              >
                <ImagePlus className="w-3.5 h-3.5" />
                Sprites em falta
                <span
                  className={`font-mono text-[10px] font-bold tabular-nums ${
                    tab === 'missing_sprites' ? 'text-[#2b1c03]' : 'text-[#f4cc6c]'
                  }`}
                >
                  ({spriteStats.missing})
                </span>
              </button>
              <button
                onClick={() => setTab('sounds')}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-semibold transition cursor-pointer whitespace-nowrap shrink-0 ${
                  tab === 'sounds'
                    ? 'ro-btn-gold'
                    : 'text-[#c2d7f5] hover:text-white'
                }`}
              >
                <Volume2 className="w-3.5 h-3.5" />
                Sons
                <span
                  className={`font-mono text-[10px] font-bold tabular-nums ${
                    tab === 'sounds' ? 'text-[#2b1c03]' : 'text-[#f4cc6c]'
                  }`}
                >
                  ({soundStats.customCount}/{soundStats.total})
                </span>
              </button>
            </div>

            <button
              onClick={toggleArenaRenderMode}
              title={
                arenaRenderMode === 'billboard_25d'
                  ? 'Modo Arena 2.5D ativo (sprites estilo Ragnarok com fallback 3D). Clique para alternar para Modelos 3D.'
                  : 'Modo Modelos 3D ativo. Clique para alternar para Billboard 2.5D.'
              }
              className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-bold transition cursor-pointer whitespace-nowrap shrink-0 ${
                arenaRenderMode === 'billboard_25d'
                  ? 'border-[#f4cc6c]/75 bg-[#203c70] text-[#fde8a8] hover:bg-[#294c8c]'
                  : 'border-[#547bb8] bg-[#132547] text-[#cfe1fa] hover:bg-[#1b3361]'
              }`}
            >
              {arenaRenderMode === 'billboard_25d' ? (
                <Layers className="w-3.5 h-3.5 text-[#f4cc6c]" />
              ) : (
                <Box className="w-3.5 h-3.5 text-sky-300" />
              )}
              {arenaRenderMode === 'billboard_25d' ? '2.5D' : '3D'}
            </button>

            <button
              onClick={() => setSheetsModalCatalog('arsenal')}
              title="Abrir Catálogo do Arsenal e exportar para Google Sheets, CSV ou JSON"
              className="flex items-center gap-1.5 rounded-lg border border-emerald-400/55 bg-emerald-950/45 px-2.5 py-1.5 text-xs font-semibold text-emerald-200 hover:bg-emerald-900/55 transition cursor-pointer whitespace-nowrap shrink-0"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-300" />
              Arsenal
            </button>

            <button
              onClick={() => setShowBalanceLab(true)}
              title="Abrir Laboratório Headless de Balanceamento 20 Hz (Atos 0 e 1)"
              className="flex items-center gap-1.5 rounded-lg border border-[#f4cc6c]/55 bg-[#2a2414]/80 px-2.5 py-1.5 text-xs font-semibold text-[#fde8a8] hover:bg-[#3d331a] transition cursor-pointer whitespace-nowrap shrink-0"
            >
              <FlaskConical className="w-3.5 h-3.5 text-[#f4cc6c]" />
              Balanceamento
            </button>

            <button
              onClick={() => setSheetsModalCatalog('classes')}
              title="Abrir Catálogo de Classes e Habilidades e exportar para Google Sheets, CSV ou JSON"
              className="flex items-center gap-1.5 rounded-lg border border-emerald-400/55 bg-emerald-950/45 px-2.5 py-1.5 text-xs font-semibold text-emerald-200 hover:bg-emerald-900/55 transition cursor-pointer whitespace-nowrap shrink-0"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-300" />
              Classes
            </button>

            <button
              onClick={() => setSheetsModalCatalog('monsters')}
              title="Abrir Bestiário de Monstros e exportar para Google Sheets, CSV ou JSON"
              className="flex items-center gap-1.5 rounded-lg border border-emerald-400/55 bg-emerald-950/45 px-2.5 py-1.5 text-xs font-semibold text-emerald-200 hover:bg-emerald-900/55 transition cursor-pointer whitespace-nowrap shrink-0"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-300" />
              Monstros
            </button>

            <button
              onClick={() => setInspectArena(true)}
              title="Inspecionar Arena 3D"
              className="flex items-center gap-1.5 rounded-lg border border-[#567dba] bg-[#14274a] px-2.5 py-1.5 text-xs font-medium text-[#e4f0ff] hover:bg-[#1e396b] transition cursor-pointer whitespace-nowrap shrink-0"
            >
              <Eye className="w-3.5 h-3.5 text-[#f4cc6c]" />
              Mapa
            </button>

            <button
              onClick={onToggleMute}
              title={muted ? 'Ativar Efeitos Sonoros' : 'Silenciar Efeitos Sonoros'}
              className="rounded-lg border border-[#567dba] bg-[#14274a] p-1.5 text-[#e4f0ff] hover:bg-[#1e396b] transition cursor-pointer shrink-0"
            >
              {muted ? (
                <VolumeX className="w-4 h-4 text-rose-300" />
              ) : (
                <Volume2 className="w-4 h-4 text-emerald-300" />
              )}
            </button>
          </div>
        </div>

        {tab === 'setup' && (
          <div className="p-5 space-y-4 max-h-[78vh] overflow-y-auto tactical-scroll">
            {/* Primary Campaign & Endless Cards Side-by-Side / Stacked */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              {/* Ato 1: Campanha Roguelike Tática */}
              <div className="rounded-xl border border-[#e0b24c]/65 bg-gradient-to-br from-[#1c3259] via-[#152645] to-[#111e38] p-4 flex flex-col justify-between gap-3 shadow-lg">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <BookOpen className="w-4 h-4 text-[#f4cc6c] shrink-0" />
                    <span className="font-display text-sm font-bold tracking-wide text-[#fff2cc]">
                      Ato 1 · Campanha de Midgard (4 Distritos)
                    </span>
                  </div>
                  {savedRun && savedRun.active && !savedRun.completedRun && !savedRun.failedRun ? (
                    <p className="text-xs text-[#d6e6ff]">
                      Expedição em curso:{' '}
                      <strong className="text-[#f4cc6c] font-mono tabular-nums">
                        {savedRun.act1Stats.arenasCompleted}/24 Arenas
                      </strong>{' '}
                      · Distritos: {savedRun.clearedDistrictsCount}/4 (Nível Global{' '}
                      {savedRun.globalTier}) · {savedRun.reserveSquad.length} heróis ·{' '}
                      {savedRun.gold} Ouro.
                    </p>
                  ) : (
                    <p className="text-xs text-[#b7cde8] leading-relaxed">
                      Inicie com 2 heróis e bônus permanentes da Vila. Avance pelos 4 Distritos até os Mini-Chefes, recrutando aliados e forjando conjuntos raros.
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    onClick={onOpenVillage}
                    title="Melhorar edifícios permanentes com Fragmentos de Glória"
                    className="flex items-center gap-1.5 rounded-lg border border-[#e0b24c]/60 bg-[#1a2f57] px-3 py-2 text-xs font-bold text-[#fae09e] hover:bg-[#233f73] transition cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Building2 className="w-3.5 h-3.5 text-[#f4cc6c]" />
                    Vila ({metaProgress.gloryShards} Frag.)
                  </button>

                  {savedRun && savedRun.active && !savedRun.completedRun && !savedRun.failedRun ? (
                    <>
                      <button
                        onClick={onContinueRun}
                        className="flex items-center gap-1.5 rounded-lg ro-btn-gold px-3.5 py-2 text-xs font-bold transition cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <Play className="w-3.5 h-3.5" />
                        {savedRun.awaitingReward
                          ? 'Abrir Recompensa'
                          : `Continuar (${savedRun.act1Stats.arenasCompleted}/24)`}
                      </button>
                      <button
                        onClick={onAbandonRun}
                        title="Abandonar Run salva"
                        className="flex items-center gap-1 rounded-lg border border-rose-400/50 bg-rose-950/40 px-2.5 py-2 text-xs font-semibold text-rose-200 hover:bg-rose-900/55 transition cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Abandonar
                      </button>
                    </>
                  ) : (
                    <button
                      onClick={onStartNewRun}
                      className="flex items-center gap-1.5 rounded-lg ro-btn-gold px-4 py-2 text-xs font-bold transition cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Compass className="w-3.5 h-3.5" />
                      Iniciar Nova Run (Ato 1)
                    </button>
                  )}
                </div>
              </div>

              {/* Torre Infinita · Modo Endless */}
              <div className="rounded-xl border border-sky-400/55 bg-gradient-to-br from-[#192b54] via-[#142245] to-[#111b36] p-4 flex flex-col justify-between gap-3 shadow-lg">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Layers className="w-4 h-4 text-sky-300 shrink-0" />
                      <span className="font-display text-sm font-bold tracking-wide text-sky-100">
                        Torre Infinita · Modo Endless
                      </span>
                    </div>
                    {towerRecord.highestFloorCleared > 0 && (
                      <span className="text-[11px] font-mono font-semibold text-sky-300 tabular-nums">
                        Recorde: Andar {towerRecord.highestFloorCleared} ·{' '}
                        {towerRecord.totalBossesDefeated} chefes
                      </span>
                    )}
                  </div>
                  {savedTower && savedTower.active && !savedTower.failed ? (
                    <p className="text-xs text-[#d6e6ff]">
                      Escalada em curso:{' '}
                      <strong className="text-sky-300 font-mono tabular-nums">
                        Andar {savedTower.floor}
                      </strong>{' '}
                      · {savedTower.roster.length} heróis vivos ({savedTower.fallenHeroes.length}{' '}
                      caídos) · {savedTower.gold} Ouro · {savedTower.potions} Poções
                      {savedTower.pauseActive ? ' · Pausa ativa' : ''}.
                    </p>
                  ) : (
                    <p className="text-xs text-[#b7cde8] leading-relaxed">
                      Subida procedural com 3 heróis iniciais, permadeath, PV persistente, pausas de Mercador/Ferreiro a cada 3 andares e Chefes a cada 5 andares.
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {savedTower && savedTower.active && !savedTower.failed ? (
                    <>
                      <button
                        onClick={onContinueTower}
                        className="flex items-center gap-1.5 rounded-lg ro-btn-royal px-3.5 py-2 text-xs font-bold transition cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <Play className="w-3.5 h-3.5" />
                        {savedTower.awaitingSummary
                          ? `Resumo do Andar ${savedTower.floor - 1}`
                          : `Continuar Andar ${savedTower.floor}`}
                      </button>
                      <button
                        onClick={onAbandonTower}
                        title="Abandonar escalada salva da Torre"
                        className="flex items-center gap-1 rounded-lg border border-rose-400/50 bg-rose-950/40 px-2.5 py-2 text-xs font-semibold text-rose-200 hover:bg-rose-900/55 transition cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Abandonar
                      </button>
                    </>
                  ) : (
                    <button
                      onClick={onStartNewTower}
                      className="flex items-center gap-1.5 rounded-lg ro-btn-royal px-4 py-2 text-xs font-bold transition cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Layers className="w-3.5 h-3.5" />
                      Subir a Torre
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Map Size, Field Density & Procedural Generator */}
            <div className="ro-subpanel rounded-xl p-4 space-y-3">
              <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
                <div className="md:col-span-5">
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[#9bb6de]">
                      Tamanho da Arena
                    </span>
                    <span className="text-[11px] font-mono font-semibold text-[#f4cc6c] tabular-nums">
                      Atual: {mapDimensions.width} × {mapDimensions.height}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(['procedural', 24, 36] as MapSizePreset[]).map((preset) => (
                      <button
                        key={String(preset)}
                        onClick={() => onChangeMapSizePreset(preset)}
                        className={`rounded-lg border px-2.5 py-2 text-left transition cursor-pointer ${
                          mapSizePreset === preset
                            ? 'border-[#f4cc6c] bg-[#1e396b] text-white shadow'
                            : 'border-[#2f4b7a] bg-[#0e1a30] text-[#b4cbe9] hover:border-[#4f78bd]'
                        }`}
                      >
                        <div className="text-xs font-bold font-mono tabular-nums whitespace-nowrap">
                          {preset === 'procedural' ? 'Procedural' : `${preset} × ${preset}`}
                        </div>
                        <div className="text-[10px] text-[#8ba8d1] truncate">
                          {preset === 'procedural'
                            ? 'Retangular Auto'
                            : preset === 24
                              ? 'Escaramuça'
                              : 'Arena Ampla'}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="md:col-span-4">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[#9bb6de] mb-2">
                    Formações &amp; Clima
                  </div>
                  <div className="flex flex-wrap gap-1.5 mb-2">
                    <button
                      onClick={() => onApplyPreset('balanced')}
                      className="rounded-md border border-[#3e6099] bg-[#162a4f] px-2.5 py-1 text-xs font-medium text-[#e4efff] hover:bg-[#203b6e] cursor-pointer whitespace-nowrap shrink-0"
                    >
                      3v3 Clássico
                    </button>
                    <button
                      onClick={() => onApplyPreset('skirmish')}
                      className="rounded-md border border-[#3e6099] bg-[#162a4f] px-2.5 py-1 text-xs font-medium text-[#e4efff] hover:bg-[#203b6e] cursor-pointer whitespace-nowrap shrink-0"
                    >
                      Duelo 2v2
                    </button>
                    <button
                      onClick={() => onApplyPreset('siege')}
                      className="rounded-md border border-[#3e6099] bg-[#162a4f] px-2.5 py-1 text-xs font-medium text-[#e4efff] hover:bg-[#203b6e] cursor-pointer whitespace-nowrap shrink-0"
                    >
                      Cerco 4v4
                    </button>
                  </div>
                  <select
                    value={weather}
                    onChange={(e) => onChangeWeather(e.target.value as WeatherType)}
                    title={WEATHER_META[weather].desc}
                    className="w-full rounded-lg border border-[#3e6099] bg-[#0b1526] px-2.5 py-1.5 text-xs font-semibold text-[#eef4ff]"
                  >
                    {(Object.keys(WEATHER_META) as WeatherType[]).map((w) => (
                      <option key={w} value={w}>
                        Clima: {WEATHER_META[w].name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="md:col-span-3 flex flex-col justify-end gap-2">
                  <div>
                    <div className="text-[11px] font-bold uppercase tracking-wider text-[#9bb6de] mb-1.5">
                      Posicionamento
                    </div>
                    <div className="grid grid-cols-2 gap-1 rounded-lg border border-[#355382] bg-[#0b1526] p-0.5 text-[11px]">
                      <button
                        type="button"
                        onClick={() => onChangeArenaSpawnMode('standard')}
                        className={`rounded-md px-2 py-1 font-semibold transition cursor-pointer whitespace-nowrap ${
                          arenaSpawnMode === 'standard'
                            ? 'ro-btn-gold'
                            : 'text-[#a3bde0] hover:text-white'
                        }`}
                      >
                        Padrão
                      </button>
                      <button
                        type="button"
                        onClick={() => onChangeArenaSpawnMode('scattered')}
                        className={`rounded-md px-2 py-1 font-semibold transition cursor-pointer whitespace-nowrap ${
                          arenaSpawnMode === 'scattered'
                            ? 'ro-btn-gold'
                            : 'text-[#a3bde0] hover:text-white'
                        }`}
                      >
                        Aleatório
                      </button>
                    </div>
                  </div>
                  <button
                    onClick={onRerollMap}
                    className="flex items-center justify-center gap-2 rounded-lg border border-[#e0b24c]/55 bg-[#182d52] px-3 py-1.5 text-xs font-semibold text-[#f7d883] hover:bg-[#213d6e] transition cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Gerar Novo Mapa
                  </button>
                </div>
              </div>

              {/* Thematic Environment Selector (Clássico + Prontera & Payon) */}
              <div className="border-t border-[#294470] pt-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#9bb6de]">
                    Ambiente da Arena (Prontera &amp; Payon)
                  </span>
                  <span className="text-[11px] text-[#f4cc6c] font-medium">
                    {QUICK_BATTLE_BIOME_OPTIONS.find((b) => b.id === arenaBiome)?.shortDesc ??
                      'Padrão clássico'}
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-1.5">
                  {QUICK_BATTLE_BIOME_OPTIONS.map((opt) => {
                    const active = arenaBiome === opt.id;
                    const biomeBanner = resolveSprite(getBiomeSpriteKey(opt.id)).url;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => onChangeArenaBiome(opt.id)}
                        title={`${opt.name} (${opt.group}) — ${opt.shortDesc}`}
                        className={`relative overflow-hidden rounded-lg border px-2.5 py-1.5 text-left transition cursor-pointer ${
                          active
                            ? 'border-[#f4cc6c] bg-[#1e3a6e] text-white shadow'
                            : 'border-[#2f4b7a] bg-[#0e1a30] text-[#b4cbe9] hover:border-[#4f78bd]'
                        }`}
                      >
                        {biomeBanner && (
                          <img
                            src={biomeBanner}
                            alt=""
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-0 w-full h-full object-cover opacity-25"
                          />
                        )}
                        <div className="relative z-10 flex items-center justify-between gap-1">
                          <span className="text-xs font-bold truncate">{opt.name}</span>
                          <span className="text-[9px] font-mono text-[#9bb6de] shrink-0">
                            {opt.densityLabel}
                          </span>
                        </div>
                        <div className="relative z-10 text-[10px] text-[#8ba8d1] truncate">
                          {opt.group}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Field Density Type Selector */}
              <div
                className={`border-t border-[#294470] pt-2.5 ${
                  arenaBiome !== 'default' ? 'opacity-65' : ''
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#9bb6de]">
                    Tipo de Campo (Densidade de Obstáculos)
                  </span>
                  <span className="text-[11px] text-[#8ba8d1]">
                    {arenaBiome !== 'default'
                      ? 'Densidade automática no bioma temático (selecione Arena Clássica p/ personalizar)'
                      : ARENA_DENSITY_META[arenaDensity].shortDesc}
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5">
                  {ARENA_DENSITY_ORDER.map((dens) => {
                    const meta = ARENA_DENSITY_META[dens];
                    const active = arenaDensity === dens;
                    return (
                      <button
                        key={dens}
                        onClick={() => onChangeArenaDensity(dens)}
                        title={meta.shortDesc}
                        className={`rounded-lg border px-2.5 py-1.5 text-left transition cursor-pointer ${
                          active
                            ? 'border-[#f4cc6c] bg-[#1e3a6e] text-white'
                            : 'border-[#2f4b7a] bg-[#0e1a30] text-[#b4cbe9] hover:border-[#4f78bd]'
                        }`}
                      >
                        <div className="text-xs font-bold">{meta.name}</div>
                        <div className="text-[10px] text-[#8ba8d1] truncate">
                          {meta.shortDesc}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Team Builders */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {(['blue', 'red'] as const).map((team) => {
                const isBlue = team === 'blue';
                const slots = isBlue ? blueSlots : redSlots;
                const total = slots.length;

                return (
                  <div
                    key={team}
                    className={`rounded-xl border p-4 ${
                      isBlue
                        ? 'border-sky-400/50 bg-gradient-to-b from-[#13294d]/90 to-[#0e1c36]/95'
                        : 'border-rose-400/50 bg-gradient-to-b from-[#30192b]/85 to-[#1a1120]/95'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-3">
                      <div>
                        <h2
                          className={`font-display text-sm font-bold tracking-wide ${
                            isBlue ? 'text-sky-200' : 'text-rose-200'
                          }`}
                        >
                          {isBlue ? 'Companhia Azul — Heróis' : 'Hoste Vermelha — Adversários'}
                        </h2>
                        <p className="text-[11px] text-[#9ab4da]">
                          Escolha o tamanho (1–6) e selecione Combatentes ou Monstros
                        </p>
                      </div>

                      <div className="flex items-center gap-1 shrink-0 rounded-lg border border-[#4568a1] bg-[#0c172b] p-1">
                        <button
                          onClick={() => onChangeTeamSize(team, -1)}
                          disabled={total <= 1}
                          title="Diminuir tamanho do time"
                          className="h-6 w-6 rounded bg-[#1a3057] text-xs font-bold text-white hover:bg-[#26457a] disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
                        >
                          -
                        </button>
                        <span className="px-1.5 text-xs font-mono font-bold tabular-nums text-[#fff5d6]">
                          {total}/6
                        </span>
                        <button
                          onClick={() => onChangeTeamSize(team, 1)}
                          disabled={total >= 6}
                          title="Aumentar tamanho do time"
                          className="h-6 w-6 rounded bg-[#1a3057] text-xs font-bold text-white hover:bg-[#26457a] disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
                        >
                          +
                        </button>
                      </div>
                    </div>

                    <div className="space-y-2">
                      {slots.map((slotClassId, idx) => {
                        const colorHex = getArchetypeColorHex(slotClassId);
                        const monsterFlag = isMonsterArchetype(slotClassId);
                        const defaultSub = monsterFlag
                          ? getDefaultSubclassForFamily(slotClassId)
                          : undefined;
                        return (
                          <div
                            key={idx}
                            className="flex items-center justify-between gap-2.5 rounded-lg border border-[#314f80]/75 bg-[#0e192e]/90 px-3 py-2"
                          >
                            <div className="flex items-center gap-2.5 min-w-0 flex-1">
                              <span className="w-5 text-xs font-mono font-bold tabular-nums text-[#7fa0cf] shrink-0">
                                #{idx + 1}
                              </span>
                              {monsterFlag && defaultSub ? (
                                <UnitAvatarFrame
                                  isMonster
                                  monsterSubclass={defaultSub}
                                  team={team}
                                  size="xs"
                                />
                              ) : (
                                <div
                                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-[#4d75b5]"
                                  style={{
                                    backgroundColor: `${colorHex}26`,
                                    color: colorHex,
                                  }}
                                >
                                  <ArchetypeIcon classId={slotClassId} className="w-3.5 h-3.5" />
                                </div>
                              )}
                              <div className="min-w-0 flex-1">
                                <select
                                  value={slotClassId}
                                  onChange={(e) =>
                                    onChangeTeamSlot(team, idx, e.target.value as UnitClassId)
                                  }
                                  className="w-full rounded border border-[#3d6099] bg-[#0a1426] px-2.5 py-1 text-xs font-semibold text-[#eef4ff] cursor-pointer"
                                >
                                  <optgroup label="Herói / Combatente (1ª Classe)">
                                    <option value="combatant">
                                      Combatente Humano (Profissão, Armas &amp; Habilidades)
                                    </option>
                                  </optgroup>
                                  <optgroup label="Bestiário (Criaturas)">
                                    {MONSTER_FAMILY_ORDER.map((mid) => (
                                      <option key={mid} value={mid}>
                                        {MONSTER_FAMILIES[mid].name}
                                      </option>
                                    ))}
                                  </optgroup>
                                </select>
                                <div className="mt-0.5 text-[10px] text-[#8fadcf] truncate">
                                  {monsterFlag ? 'Bestiário · ' : ''}
                                  {getArchetypeQuickStats(slotClassId)}
                                </div>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Footer / Start CTA */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="text-xs text-[#8fadcf]">
                Muros = Cobertura Total · Carroças, Caixas, Feno &amp; Barris = Meia Cobertura (+4 ESQ) · Barris Laranja = Explosão 3×3
              </div>
              <div className="flex flex-wrap items-center gap-2 ml-auto">
                <button
                  onClick={onRandomCombat}
                  title="Gera times equilibrados com níveis sorteados, pontos de habilidade distribuídos, armas coerentes e posições aleatórias"
                  className="flex items-center gap-2 rounded-lg border border-[#e0b24c]/60 bg-[#182d54] px-4 py-2.5 text-sm font-bold text-[#fae09e] shadow-lg hover:bg-[#223f73] transition cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Shuffle className="w-4 h-4" />
                  Combate Aleatório
                </button>
                <button
                  onClick={() => setShowAutoPrompt(true)}
                  title="Executa combate de exibição com a IA comandando ambos os lados"
                  className="flex items-center gap-2 rounded-lg border border-emerald-400/55 bg-emerald-950/45 px-4 py-2.5 text-sm font-bold text-emerald-200 shadow-lg hover:bg-emerald-900/55 transition cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Bot className="w-4 h-4" />
                  Combate Automático
                </button>
                <button
                  onClick={onStartCombat}
                  disabled={!canStart}
                  className="flex items-center gap-2 rounded-lg ro-btn-gold px-5 py-2.5 text-sm font-bold shadow-lg disabled:opacity-40 transition cursor-pointer disabled:cursor-not-allowed whitespace-nowrap shrink-0"
                >
                  <Dices className="w-4 h-4" />
                  Preparar &amp; Combater ({blueTotal}v{redTotal})
                </button>
              </div>
            </div>
          </div>
        )}

        {tab === 'proficiencies' && (
          <div className="p-5 space-y-5 max-h-[78vh] overflow-y-auto tactical-scroll">
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-sm font-bold tracking-wider uppercase text-[#f4cc6c]">
                    Profissões da 1ª Classe &amp; Árvores de Habilidades
                  </h2>
                  <p className="text-xs text-[#b7cde8] mt-0.5">
                    Todo combatente inicia no Nv 1 com 1 Ponto de Habilidade e ganha +1 ponto por nível para distribuir livremente respeitando os pré-requisitos da profissão.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSheetsModalCatalog('classes')}
                  className="flex items-center gap-1.5 rounded-lg border border-emerald-400/55 bg-emerald-950/50 px-3 py-1.5 text-xs font-semibold text-emerald-200 hover:bg-emerald-900/60 transition cursor-pointer whitespace-nowrap shrink-0"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-300" />
                  Exportar Classes &amp; Habilidades
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {PROFESSION_ORDER.map((pid) => {
                  const prof = PROFESSION_DEFINITIONS[pid];
                  const tree = SKILL_TREES[pid] ?? [];
                  const hasHeroArt = hasSprite(getHeroSpriteKey(pid));
                  return (
                    <div
                      key={pid}
                      className="ro-subpanel rounded-xl p-4 space-y-2.5 text-xs"
                    >
                      <div className="flex items-start justify-between gap-2.5 border-b border-[#2b4570] pb-2.5">
                        <div className="flex items-center gap-3">
                          <UnitAvatarFrame
                            profession={pid}
                            team="blue"
                            size="md"
                            name={prof.name}
                          />
                          <div>
                            <div className="font-display text-sm font-bold text-[#fff5d6]">
                              {prof.name}
                            </div>
                            <div className="text-[11px] font-semibold text-sky-300">
                              {prof.roleBadge}
                            </div>
                            {!hasHeroArt && (
                              <button
                                type="button"
                                onClick={() => jumpToMissingSprite(pid)}
                                className="mt-1 inline-flex items-center gap-1 text-[10px] font-semibold text-[#f4cc6c] hover:underline cursor-pointer"
                              >
                                <ImagePlus className="w-3 h-3" />
                                Adicionar sprite
                              </button>
                            )}
                          </div>
                        </div>
                        <div className="text-right font-mono text-[10px] text-[#cde0fa] tabular-nums">
                          <div>
                            PV {prof.baseHp + prof.baseAttributes.VIG * 6} · PM {prof.basePm}
                          </div>
                          <div className="text-[#8fadcf]">
                            FOR {prof.baseAttributes.FOR} DEX {prof.baseAttributes.DEX} AGI{' '}
                            {prof.baseAttributes.AGI} INT {prof.baseAttributes.INT} VIG{' '}
                            {prof.baseAttributes.VIG}
                          </div>
                        </div>
                      </div>

                      <p className="text-[11px] text-[#b9d0ef] leading-snug">
                        {prof.description}
                      </p>
                      <div className="text-[10px] font-medium text-sky-300">
                        Armas: {prof.weaponRuleSummary}
                      </div>

                      <div className="space-y-1.5 border-t border-[#253c63] pt-2">
                        {tree.map((node) => (
                          <div
                            key={node.id}
                            className="flex items-start gap-2 text-[11px] text-[#d6e6ff]"
                          >
                            <SkillIconTile
                              skillId={node.id}
                              name={node.name}
                              accentHex={prof.colorHex}
                              isPassive={node.kind === 'passive'}
                              size="sm"
                            />
                            <div className="min-w-0 flex-1 leading-snug">
                              <span className="font-semibold text-[#fae09e]">{node.name}</span>{' '}
                              <span className="font-mono text-[10px] text-[#8fadcf]">
                                ({node.kind === 'passive' ? 'Passiva' : `${node.paCost ?? 1}PA`}, máx Nv
                                {node.maxLevel})
                              </span>
                              <div className="text-[10px] text-[#9eb8db]">{node.summary}</div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {tab === 'bestiary' && (
          <div className="p-5 space-y-4 max-h-[78vh] overflow-y-auto tactical-scroll">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-sm font-bold tracking-wider uppercase text-[#f4cc6c]">
                  Bestiário de Midgard &amp; Famílias de Monstros
                </h2>
                <p className="text-xs text-[#b7cde8] mt-0.5">
                  Consulte atributos, resistências, passivas e habilidades de todas as criaturas ou exporte a tabela completa.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSheetsModalCatalog('monsters')}
                className="flex items-center gap-1.5 rounded-lg border border-emerald-400/55 bg-emerald-950/50 px-3 py-1.5 text-xs font-semibold text-emerald-200 hover:bg-emerald-900/60 transition cursor-pointer whitespace-nowrap shrink-0"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-300" />
                Exportar Monstros
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {MONSTER_FAMILY_ORDER.map((fid) => {
              const fam = MONSTER_FAMILIES[fid];
              return (
                <div
                  key={fid}
                  className="ro-subpanel rounded-xl p-4 space-y-3"
                >
                  <div className="flex items-center gap-2.5">
                    <div
                      className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#4a6ea6]"
                      style={{ backgroundColor: `${fam.colorHex}26`, color: fam.colorHex }}
                    >
                      <ArchetypeIcon classId={fid} className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="font-display text-base font-bold text-[#fff5d6]">
                        {fam.name}
                      </h3>
                      <p className="text-[11px] text-[#9bb6de]">{fam.subtitle}</p>
                    </div>
                  </div>

                  <p className="text-xs text-[#c7daf5]">{fam.description}</p>

                  <div className="space-y-2 border-t border-[#294470] pt-2.5">
                    {fam.subclasses.map((subId) => {
                      const sub = MONSTER_SUBCLASSES[subId];
                      const hasArt = hasSprite(getMonsterSpriteKey(subId));
                      const elColor = ELEMENT_META[sub.element]?.colorHex ?? '#f4cc6c';
                      return (
                        <div
                          key={subId}
                          className="rounded-lg border border-[#2d4875] bg-[#0e1a30]/90 p-2.5 flex items-start gap-2.5 text-[11px]"
                        >
                          <UnitAvatarFrame
                            isMonster
                            monsterSubclass={subId}
                            team="red"
                            size="sm"
                            isBoss={Boolean(sub.isBoss)}
                            name={sub.name}
                          />
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-bold text-[#f2f7ff] truncate">
                                {sub.name}
                                {sub.bestiaryLevel ? (
                                  <span className="ml-1.5 text-[10px] font-mono font-normal text-[#9bb6de]">
                                    Nv {sub.bestiaryLevel}
                                    {sub.monsterRace ? ` · ${sub.monsterRace}` : ''}
                                  </span>
                                ) : null}
                                {typeof sub.budget === 'number' ? (
                                  <span className="ml-1.5 text-[10px] font-mono font-semibold text-sky-300">
                                    · Budget {sub.budget}
                                  </span>
                                ) : sub.isBoss ? (
                                  <span className="ml-1.5 text-[10px] font-mono font-semibold text-[#f4cc6c]">
                                    · MVP
                                  </span>
                                ) : null}
                              </span>
                              <div className="flex items-center gap-2 shrink-0">
                                <span
                                  className="text-[10px] font-bold"
                                  style={{ color: elColor }}
                                >
                                  {sub.element}
                                </span>
                                {!hasArt && (
                                  <button
                                    type="button"
                                    onClick={() => jumpToMissingSprite(subId)}
                                    title="Ir para Sprites em falta para enviar o sprite desta criatura"
                                    className="text-[#f4cc6c] hover:text-white transition cursor-pointer"
                                  >
                                    <ImagePlus className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            </div>
                            <div className="text-[10px] font-mono text-[#8fadcf] tabular-nums">
                              PV {sub.maxHp} · PM {sub.maxPm} · RD{' '}
                              {sub.isBoss
                                ? Math.round(sub.physicalRd * BOSS_RD_MULTIPLIER)
                                : sub.physicalRd}
                              /
                              {sub.isBoss
                                ? Math.round(sub.magicRd * BOSS_RD_MULTIPLIER)
                                : sub.magicRd}{' '}
                              · DC {sub.attackDc} · ESQ +{sub.baseFlee} · Desloc {sub.speed}
                            </div>
                            {(() => {
                              const archId = getEnemyArchetypeIdForSpecies(subId, sub);
                              const archMeta = getEnemyArchetypeMeta(archId);
                              const rawTrait = archMeta.fleeTrait ?? 0;
                              if (rawTrait === 0) return null;
                              const effTrait = getArchetypeFleeTrait(archId, Boolean(sub.isBoss));
                              const isIgnoredBossPenalty = Boolean(sub.isBoss) && rawTrait < 0;
                              return (
                                <div className="text-[10px] font-mono tabular-nums">
                                  <span
                                    className={`inline-block rounded border px-1.5 py-0.5 ${
                                      effTrait > 0
                                        ? 'border-cyan-400/45 bg-cyan-950/40 text-cyan-200'
                                        : isIgnoredBossPenalty
                                          ? 'border-amber-400/45 bg-amber-950/40 text-amber-200'
                                          : 'border-rose-400/45 bg-rose-950/40 text-rose-200'
                                    }`}
                                  >
                                    {isIgnoredBossPenalty
                                      ? `Esq. Arquétipo: 0 (${archMeta.name} ${rawTrait} ignorado em chefe)`
                                      : `Esq. Arquétipo: ${effTrait > 0 ? `+${effTrait}` : `−${Math.abs(effTrait)}`} ${archMeta.name}`}
                                  </span>
                                </div>
                              );
                            })()}
                            {sub.passives && sub.passives.length > 0 && (
                              <div className="text-[10px] text-emerald-300">
                                <span className="font-semibold">Passivas:</span>{' '}
                                {sub.passives.join(' · ')}
                              </div>
                            )}
                            {sub.skills
                              .filter((s) => s.id !== 'dodge')
                              .map((sk) => (
                                <div key={sk.id} className="text-[10px] text-[#c7daf5]">
                                  <span className="font-semibold text-[#f4cc6c]">{sk.name}</span> (
                                  {sk.paCost} PA
                                  {sk.pmCost > 0 ? ` · ${sk.pmCost} PM` : ''}
                                  {sk.cooldown > 0 ? ` · CD ${sk.cooldown}r` : ''}): {sk.description}
                                </div>
                              ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
            </div>
          </div>
        )}

        {tab === 'missing_sprites' && (
          <MissingSpritesTab
            key={missingSpriteJumpQuery}
            initialSearch={missingSpriteJumpQuery}
          />
        )}

        {tab === 'sounds' && <SoundsTab />}
      </div>

      {/* Auto Combat Mode Choice Prompt */}
      {showAutoPrompt && (
        <div
          className="pointer-events-auto fixed inset-0 z-30 flex items-center justify-center bg-[#060c18]/82 p-4"
          onClick={() => setShowAutoPrompt(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl ro-window p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-emerald-400/50 bg-emerald-500/15 text-emerald-300">
                  <Bot className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-display text-base font-bold text-[#fff5d6]">
                    Combate Automático (IA vs. IA)
                  </h3>
                  <p className="text-xs text-[#a5bfe0]">
                    Escolha como montar os times e o mapa para a exibição:
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowAutoPrompt(false)}
                aria-label="Fechar"
                className="rounded-lg p-1 text-[#a5bfe0] hover:bg-[#1e355e] hover:text-white transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2.5">
              <button
                onClick={() => {
                  setShowAutoPrompt(false);
                  onAutoCombat('normal');
                }}
                disabled={!canStart}
                className="w-full rounded-xl border border-sky-400/55 bg-sky-950/35 p-3.5 text-left hover:bg-sky-900/45 disabled:opacity-40 transition cursor-pointer disabled:cursor-not-allowed"
              >
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-2 text-sm font-bold text-sky-200">
                    <Dices className="w-4 h-4" />
                    Normal ({blueTotal}v{redTotal})
                  </span>
                  <span className="text-[10px] font-semibold text-[#a5bfe0]">
                    Configuração Atual
                  </span>
                </div>
                <p className="mt-1 text-xs text-[#cde0fa]">
                  Usa os times, heróis, monstros e mapa configurados na tela, com a IA no controle dos dois lados.
                </p>
              </button>

              <button
                onClick={() => {
                  setShowAutoPrompt(false);
                  onAutoCombat('random');
                }}
                className="w-full rounded-xl border border-[#e0b24c]/55 bg-[#1b2f54]/75 p-3.5 text-left hover:bg-[#243e6e] transition cursor-pointer"
              >
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-2 text-sm font-bold text-[#f4cc6c]">
                    <Shuffle className="w-4 h-4" />
                    Aleatório
                  </span>
                  <span className="text-[10px] font-semibold text-[#a5bfe0]">
                    Equilibrado &amp; Espalhado
                  </span>
                </div>
                <p className="mt-1 text-xs text-[#cde0fa]">
                  Gera quantidades, heróis/monstros equilibrados, armas coerentes e posições aleatórias pela arena.
                </p>
              </button>
            </div>

            <div className="flex justify-end pt-1">
              <button
                onClick={() => setShowAutoPrompt(false)}
                className="rounded-lg border border-[#42649c] bg-[#16294a] px-4 py-1.5 text-xs font-semibold text-[#dce9fc] hover:bg-[#203b6b] transition cursor-pointer"
              >
                Cancelar
              </button>
            </div>
          </div>
        </div>
      )}

      {sheetsModalCatalog && (
        <ArsenalSheetsModal
          key={sheetsModalCatalog}
          initialCatalog={sheetsModalCatalog}
          onClose={() => setSheetsModalCatalog(null)}
        />
      )}

      {showBalanceLab && (
        <HeadlessBalanceLabModal onClose={() => setShowBalanceLab(false)} />
      )}
    </div>
  );
};
