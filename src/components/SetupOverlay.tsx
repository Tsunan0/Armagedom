import React, { useState } from 'react';
import {
  BookOpen,
  Bot,
  Building2,
  Compass,
  Crosshair,
  Dices,
  Droplets,
  Eye,
  EyeOff,
  Feather,
  Flame,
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
import { APTITUDE_COMBAT_PROFILES } from '../game/classes';
import { WEATHER_META } from '../game/elements';
import { ARENA_DENSITY_META, ARENA_DENSITY_ORDER } from '../game/mapGenerator';
import {
  ALL_ARCHETYPE_ORDER,
  getArchetypeColorHex,
  getDefaultSubclassForFamily,
  isMonsterArchetype,
  MONSTER_FAMILIES,
  MONSTER_FAMILY_ORDER,
  MONSTER_SUBCLASSES,
} from '../game/monsters';
import {
  APTITUDE_DEFINITIONS,
  APTITUDE_ORDER,
  PROFICIENCY_CATEGORIES,
  PROFICIENCY_ORDER,
} from '../game/proficiencies';
import {
  AptitudeId,
  ArenaDensitySelection,
  MapSize,
  MetaProgressState,
  RunState,
  UnitClassId,
  WeatherType,
} from '../game/types';

interface SetupOverlayProps {
  mapSize: MapSize;
  arenaDensity: ArenaDensitySelection;
  weather: WeatherType;
  blueSlots: UnitClassId[];
  redSlots: UnitClassId[];
  muted: boolean;
  savedRun: RunState | null;
  metaProgress: MetaProgressState;
  onChangeMapSize: (size: MapSize) => void;
  onChangeArenaDensity: (density: ArenaDensitySelection) => void;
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
  onOpenVillage: () => void;
  onToggleMute: () => void;
}

export const AptitudeIcon: React.FC<{ aptitude: AptitudeId; className?: string }> = ({
  aptitude,
  className = 'w-4 h-4',
}) => {
  if (aptitude === 'vanguard') return <Shield className={className} />;
  if (aptitude === 'scout') return <Crosshair className={className} />;
  if (aptitude === 'sorcerer') return <Flame className={className} />;
  if (aptitude === 'priest') return <Sparkles className={className} />;
  return <Compass className={className} />;
};

export const ArchetypeIcon: React.FC<{
  classId: UnitClassId;
  aptitude?: AptitudeId;
  className?: string;
}> = ({ classId, aptitude, className = 'w-4 h-4' }) => {
  if (classId === 'combatant') {
    if (aptitude) return <AptitudeIcon aptitude={aptitude} className={className} />;
    return <Swords className={className} />;
  }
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
  return 'Combatente livre (Aptidão, Raça, Armas e Proficiências editáveis a seguir)';
}

export const SetupOverlay: React.FC<SetupOverlayProps> = ({
  mapSize,
  arenaDensity,
  weather,
  blueSlots,
  redSlots,
  muted,
  savedRun,
  metaProgress,
  onChangeMapSize,
  onChangeArenaDensity,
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
  onOpenVillage,
  onToggleMute,
}) => {
  const [tab, setTab] = useState<'setup' | 'proficiencies' | 'bestiary'>('setup');
  const [inspectArena, setInspectArena] = useState(false);
  const [showAutoPrompt, setShowAutoPrompt] = useState(false);

  const blueTotal = blueSlots.length;
  const redTotal = redSlots.length;
  const canStart = blueTotal >= 1 && redTotal >= 1;

  if (inspectArena) {
    return (
      <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-4">
        <div className="pointer-events-auto self-center flex items-center gap-3 rounded-lg border border-[#4a3723] bg-[#14100d]/95 px-4 py-2 shadow-xl">
          <span className="text-xs font-medium text-[#d6cbb8]">
            Arena {mapSize}x{mapSize} · Campo: {ARENA_DENSITY_META[arenaDensity].name} · Botão direito arrasta · Q/E gira · C centraliza
          </span>
          <button
            onClick={onRerollMap}
            className="flex items-center gap-1.5 rounded bg-[#211a14] px-3 py-1.5 text-xs font-semibold text-amber-300 border border-amber-600/40 hover:bg-[#2c221a] transition cursor-pointer whitespace-nowrap shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Novo Mapa
          </button>
          <button
            onClick={() => setInspectArena(false)}
            className="flex items-center gap-1.5 rounded bg-amber-600 px-3 py-1.5 text-xs font-semibold text-[#140e09] hover:bg-amber-500 transition cursor-pointer whitespace-nowrap shrink-0"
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
      <div className="pointer-events-auto w-full max-w-5xl rounded-xl border border-[#4a3723] bg-[#120f0d]/94 shadow-2xl overflow-hidden">
        {/* Header Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#36281b] bg-[#191410]/95 px-5 py-3.5">
          <div className="flex items-center gap-3">
            <svg
              width="34"
              height="34"
              viewBox="0 0 36 36"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              aria-hidden="true"
            >
              <polygon
                points="18,2 33,10 33,26 18,34 3,26 3,10"
                fill="#191410"
                stroke="#d97706"
                strokeWidth="2"
              />
              <polygon
                points="18,7 27,12 27,23 18,28 9,23 9,12"
                fill="#241c15"
                stroke="#f59e0b"
                strokeWidth="1.2"
              />
              <path d="M18 10L22 18L18 26L14 18L18 10Z" fill="#fbbf24" />
            </svg>
            <div>
              <h1 className="font-display text-lg font-bold tracking-wider text-[#f7f1e3]">
                BASTION GRID
              </h1>
              <p className="text-xs text-[#b7ab98]">
                Crônicas Táticas de Heróis, Magias Elementais, Feitos e Bestiário
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex rounded-lg border border-[#3a2b1d] bg-[#0e0b09] p-0.5 text-xs">
              <button
                onClick={() => setTab('setup')}
                className={`rounded-md px-3 py-1.5 font-semibold transition cursor-pointer whitespace-nowrap shrink-0 ${
                  tab === 'setup'
                    ? 'bg-amber-600 text-[#140e09]'
                    : 'text-[#b7ab98] hover:text-[#f4efe6]'
                }`}
              >
                Arena &amp; Grupos
              </button>
              <button
                onClick={() => setTab('proficiencies')}
                className={`rounded-md px-3 py-1.5 font-semibold transition cursor-pointer whitespace-nowrap shrink-0 ${
                  tab === 'proficiencies'
                    ? 'bg-amber-600 text-[#140e09]'
                    : 'text-[#b7ab98] hover:text-[#f4efe6]'
                }`}
              >
                Proficiências (8)
              </button>
              <button
                onClick={() => setTab('bestiary')}
                className={`rounded-md px-3 py-1.5 font-semibold transition cursor-pointer whitespace-nowrap shrink-0 ${
                  tab === 'bestiary'
                    ? 'bg-amber-600 text-[#140e09]'
                    : 'text-[#b7ab98] hover:text-[#f4efe6]'
                }`}
              >
                Bestiário
              </button>
            </div>

            <button
              onClick={() => setInspectArena(true)}
              title="Inspecionar Arena 3D"
              className="flex items-center gap-1.5 rounded-lg border border-[#4a3723] bg-[#1e1813] px-2.5 py-1.5 text-xs font-medium text-[#e7ded0] hover:bg-[#29211a] transition cursor-pointer whitespace-nowrap shrink-0"
            >
              <Eye className="w-3.5 h-3.5 text-amber-400" />
              Ver Mapa
            </button>

            <button
              onClick={onToggleMute}
              title={muted ? 'Ativar Efeitos Sonoros' : 'Silenciar Efeitos Sonoros'}
              className="rounded-lg border border-[#4a3723] bg-[#1e1813] p-1.5 text-[#e7ded0] hover:bg-[#29211a] transition cursor-pointer shrink-0"
            >
              {muted ? (
                <VolumeX className="w-4 h-4 text-rose-400" />
              ) : (
                <Volume2 className="w-4 h-4 text-emerald-400" />
              )}
            </button>
          </div>
        </div>

        {tab === 'setup' && (
          <div className="p-5 space-y-4 max-h-[78vh] overflow-y-auto tactical-scroll">
            {/* Ato 1: Campanha Roguelike Tática & Vila dos Fragmentos de Glória */}
            <div className="rounded-xl border border-amber-700/50 bg-[#1a140f] p-3.5 flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-0.5 min-w-[240px] flex-1">
                <div className="flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-amber-400 shrink-0" />
                  <span className="font-display text-sm font-bold tracking-wide text-amber-200">
                    Ato 1 · Campanha Roguelike Tática (4 Distritos)
                  </span>
                </div>
                {savedRun && savedRun.active && !savedRun.completedRun && !savedRun.failedRun ? (
                  <p className="text-xs text-[#d6cbb8]">
                    Expedição em curso: <strong className="text-amber-300">{savedRun.act1Stats.arenasCompleted}/24 Arenas</strong> · Distritos: {savedRun.clearedDistrictsCount}/4 (Nível Global {savedRun.globalTier}) · {savedRun.reserveSquad.length} heróis · {savedRun.gold} Ouro.
                  </p>
                ) : (
                  <p className="text-xs text-[#b7ab98]">
                    Começa com 2 heróis neutros aleatórios e bônus da Vila. Escolha 1 Distrito por vez (10 Atos até o Mini-Chefe) — vencer um distrito libera e fortalece os demais!
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={onOpenVillage}
                  title="Melhorar edifícios permanentes com Fragmentos de Glória"
                  className="flex items-center gap-1.5 rounded-lg border border-amber-500/45 bg-[#241b13] px-3 py-2 text-xs font-bold text-amber-200 hover:bg-[#312418] transition cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Building2 className="w-3.5 h-3.5 text-amber-300" />
                  Vila ({metaProgress.gloryShards} Frag.)
                </button>

                {savedRun && savedRun.active && !savedRun.completedRun && !savedRun.failedRun ? (
                  <>
                    <button
                      onClick={onContinueRun}
                      className="flex items-center gap-1.5 rounded-lg bg-amber-600 px-3.5 py-2 text-xs font-bold text-[#140e09] hover:bg-amber-500 transition cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Play className="w-3.5 h-3.5" />
                      {savedRun.awaitingReward
                        ? 'Abrir Recompensa da Arena'
                        : `Continuar Ato 1 (${savedRun.act1Stats.arenasCompleted}/24)`}
                    </button>
                    <button
                      onClick={onAbandonRun}
                      title="Abandonar Run salva"
                      className="flex items-center gap-1 rounded-lg border border-rose-500/40 bg-rose-950/30 px-2.5 py-2 text-xs font-semibold text-rose-300 hover:bg-rose-900/40 transition cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Abandonar
                    </button>
                  </>
                ) : (
                  <button
                    onClick={onStartNewRun}
                    className="flex items-center gap-1.5 rounded-lg bg-amber-600 px-4 py-2 text-xs font-bold text-[#140e09] hover:bg-amber-500 transition cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Compass className="w-3.5 h-3.5" />
                    Iniciar Nova Run (Ato 1)
                  </button>
                )}
              </div>
            </div>

            {/* Map Size, Field Density & Procedural Generator */}
            <div className="rounded-lg border border-[#3a2b1d] bg-[#18130f]/90 p-3.5 space-y-3">
              <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
                <div className="md:col-span-5">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[#b7ab98] mb-2">
                    Tamanho da Arena
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {([9, 14] as MapSize[]).map((sz) => (
                      <button
                        key={sz}
                        onClick={() => onChangeMapSize(sz)}
                        className={`rounded-lg border px-3 py-2 text-left transition cursor-pointer ${
                          mapSize === sz
                            ? 'border-amber-500 bg-amber-600/15 text-[#f7f1e3]'
                            : 'border-[#3a2b1d] bg-[#100d0b] text-[#b7ab98] hover:border-[#5e4730]'
                        }`}
                      >
                        <div className="text-sm font-bold font-mono tabular-nums">
                          {sz} x {sz}
                        </div>
                        <div className="text-[11px] text-[#9f917c]">
                          {sz === 9 ? 'Escaramuça Rápida' : 'Arena Ampla'}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="md:col-span-4">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[#b7ab98] mb-2">
                    Formações &amp; Clima
                  </div>
                  <div className="flex flex-wrap gap-1.5 mb-2">
                    <button
                      onClick={() => onApplyPreset('balanced')}
                      className="rounded border border-[#4a3723] bg-[#211a14] px-2.5 py-1 text-xs font-medium text-[#e7ded0] hover:bg-[#2d231a] cursor-pointer whitespace-nowrap shrink-0"
                    >
                      3v3 Clássico
                    </button>
                    <button
                      onClick={() => onApplyPreset('skirmish')}
                      className="rounded border border-[#4a3723] bg-[#211a14] px-2.5 py-1 text-xs font-medium text-[#e7ded0] hover:bg-[#2d231a] cursor-pointer whitespace-nowrap shrink-0"
                    >
                      Duelo 2v2
                    </button>
                    <button
                      onClick={() => onApplyPreset('siege')}
                      className="rounded border border-[#4a3723] bg-[#211a14] px-2.5 py-1 text-xs font-medium text-[#e7ded0] hover:bg-[#2d231a] cursor-pointer whitespace-nowrap shrink-0"
                    >
                      Cerco 4v4
                    </button>
                  </div>
                  <select
                    value={weather}
                    onChange={(e) => onChangeWeather(e.target.value as WeatherType)}
                    title={WEATHER_META[weather].desc}
                    className="w-full rounded border border-[#4a3723] bg-[#0f0c0a] px-2.5 py-1.5 text-xs font-semibold text-[#f4efe6]"
                  >
                    {(Object.keys(WEATHER_META) as WeatherType[]).map((w) => (
                      <option key={w} value={w}>
                        Clima: {WEATHER_META[w].name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="md:col-span-3 flex flex-col justify-end">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[#b7ab98] mb-2">
                    Terreno Procedural
                  </div>
                  <button
                    onClick={onRerollMap}
                    className="flex items-center justify-center gap-2 rounded-lg border border-amber-600/45 bg-[#241b13] px-3 py-2 text-xs font-semibold text-amber-300 hover:bg-[#302418] transition cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Gerar Novo Mapa
                  </button>
                </div>
              </div>

              {/* Field Density Type Selector */}
              <div className="border-t border-[#2d2217] pt-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#b7ab98]">
                    Tipo de Campo (Densidade de Obstáculos)
                  </span>
                  <span className="text-[11px] text-[#9f917c]">
                    {ARENA_DENSITY_META[arenaDensity].shortDesc}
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
                            ? 'border-amber-500 bg-amber-600/15 text-[#f7f1e3]'
                            : 'border-[#3a2b1d] bg-[#100d0b] text-[#b7ab98] hover:border-[#5e4730]'
                        }`}
                      >
                        <div className="text-xs font-bold">{meta.name}</div>
                        <div className="text-[10px] text-[#9f917c] truncate">
                          {meta.shortDesc}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Team Builders: Size Stepper (- N/6 +) + Numbered Dropdown Rows */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {(['blue', 'red'] as const).map((team) => {
                const isBlue = team === 'blue';
                const slots = isBlue ? blueSlots : redSlots;
                const total = slots.length;

                return (
                  <div
                    key={team}
                    className={`rounded-lg border p-4 ${
                      isBlue
                        ? 'border-sky-600/40 bg-sky-950/15'
                        : 'border-rose-600/40 bg-rose-950/15'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-3">
                      <div>
                        <h2
                          className={`font-display text-sm font-bold tracking-wide ${
                            isBlue ? 'text-sky-300' : 'text-rose-300'
                          }`}
                        >
                          {isBlue ? 'Companhia Azul — Heróis' : 'Hoste Vermelha — Adversários'}
                        </h2>
                        <p className="text-[11px] text-[#9f917c]">
                          Escolha o tamanho (1–6) e selecione Combatentes ou Monstros
                        </p>
                      </div>

                      <div className="flex items-center gap-1 shrink-0 rounded-lg border border-[#4a3723] bg-[#14100d] p-1">
                        <button
                          onClick={() => onChangeTeamSize(team, -1)}
                          disabled={total <= 1}
                          title="Diminuir tamanho do time"
                          className="h-6 w-6 rounded bg-[#231c15] text-xs font-bold text-[#f4efe6] hover:bg-[#31271e] disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
                        >
                          -
                        </button>
                        <span className="px-1.5 text-xs font-mono font-bold tabular-nums text-[#f7f1e3]">
                          {total}/6
                        </span>
                        <button
                          onClick={() => onChangeTeamSize(team, 1)}
                          disabled={total >= 6}
                          title="Aumentar tamanho do time"
                          className="h-6 w-6 rounded bg-[#231c15] text-xs font-bold text-[#f4efe6] hover:bg-[#31271e] disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
                        >
                          +
                        </button>
                      </div>
                    </div>

                    <div className="space-y-2">
                      {slots.map((slotClassId, idx) => {
                        const colorHex = getArchetypeColorHex(slotClassId);
                        const monsterFlag = isMonsterArchetype(slotClassId);
                        return (
                          <div
                            key={idx}
                            className="flex items-center justify-between gap-2.5 rounded-lg border border-[#36281b] bg-[#15110e] px-3 py-2"
                          >
                            <div className="flex items-center gap-2 min-w-0 flex-1">
                              <span className="w-5 text-xs font-mono font-bold tabular-nums text-[#8b7d69] shrink-0">
                                #{idx + 1}
                              </span>
                              <div
                                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-[#4a3723]"
                                style={{ backgroundColor: `${colorHex}22`, color: colorHex }}
                              >
                                <ArchetypeIcon classId={slotClassId} className="w-3.5 h-3.5" />
                              </div>
                              <div className="min-w-0 flex-1">
                                <select
                                  value={slotClassId}
                                  onChange={(e) =>
                                    onChangeTeamSlot(team, idx, e.target.value as UnitClassId)
                                  }
                                  className="w-full rounded border border-[#4a3723] bg-[#0e0b09] px-2.5 py-1 text-xs font-semibold text-[#f4efe6] cursor-pointer"
                                >
                                  <optgroup label="Herói / Combatente (Sem Classe Fixa)">
                                    <option value="combatant">
                                      Combatente (Livre: Raça, Aptidão &amp; Armas)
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
                                <div className="mt-0.5 text-[10px] text-[#9f917c] truncate">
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
              <div className="text-xs text-[#9f917c]">
                Muros = Cobertura Total · Carroças, Caixas, Feno &amp; Barris = Meia Cobertura (+4 ESQ) · Barris Laranja = Explosão 3x3
              </div>
              <div className="flex flex-wrap items-center gap-2 ml-auto">
                <button
                  onClick={onRandomCombat}
                  title="Gera times equilibrados, armas coerentes e posições aleatórias na arena"
                  className="flex items-center gap-2 rounded-lg border border-amber-600/55 bg-[#241b13] px-4 py-2.5 text-sm font-bold text-amber-300 shadow-lg hover:bg-[#312418] transition cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Shuffle className="w-4 h-4" />
                  Combate Aleatório
                </button>
                <button
                  onClick={() => setShowAutoPrompt(true)}
                  title="Executa combate de exibição com a IA comandando ambos os lados"
                  className="flex items-center gap-2 rounded-lg border border-emerald-600/50 bg-emerald-950/35 px-4 py-2.5 text-sm font-bold text-emerald-300 shadow-lg hover:bg-emerald-900/45 transition cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Bot className="w-4 h-4" />
                  Combate Automático
                </button>
                <button
                  onClick={onStartCombat}
                  disabled={!canStart}
                  className="flex items-center gap-2 rounded-lg bg-amber-600 px-5 py-2.5 text-sm font-bold text-[#140e09] shadow-lg hover:bg-amber-500 disabled:opacity-40 transition cursor-pointer disabled:cursor-not-allowed whitespace-nowrap shrink-0"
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
            {/* 5 Innate Aptitudes */}
            <div className="space-y-2.5">
              <h2 className="font-display text-sm font-bold tracking-wider uppercase text-amber-300">
                Aptidões Inatas (Bônus de XP sem Trava de Classe)
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
                {APTITUDE_ORDER.map((aid) => {
                  const apt = APTITUDE_DEFINITIONS[aid];
                  const profile = APTITUDE_COMBAT_PROFILES[aid];
                  return (
                    <div
                      key={aid}
                      className="rounded-lg border border-[#3a2b1d] bg-[#18130f] p-3 space-y-1.5 text-xs"
                    >
                      <div className="flex items-center gap-2">
                        <span style={{ color: apt.colorHex }}>
                          <AptitudeIcon aptitude={aid} className="w-4 h-4" />
                        </span>
                        <span className="font-display font-bold text-[#f4efe6]">{apt.name}</span>
                      </div>
                      <div className="text-[11px] font-semibold text-amber-300">
                        {apt.roleBadge}
                      </div>
                      <div className="text-[10px] font-mono text-[#9f917c] tabular-nums">
                        PV {profile.baseHp + profile.baseAttributes.VIG * 6} · PM{' '}
                        {profile.basePm + profile.baseAttributes.INT * 2} · +
                        {Math.round((apt.xpMultiplier - 1) * 100)}% XP
                      </div>
                      <p className="text-[11px] text-[#b7ab98] leading-snug">
                        {apt.description}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* All 8 Proficiency Trees */}
            <div className="space-y-2.5">
              <h2 className="font-display text-sm font-bold tracking-wider uppercase text-amber-300">
                As 8 Árvores de Proficiência (Níveis 1 a 5 &amp; Bifurcações A/B)
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {PROFICIENCY_ORDER.map((catId) => {
                  const cat = PROFICIENCY_CATEGORIES[catId];
                  return (
                    <div
                      key={catId}
                      className="rounded-xl border border-[#3a2b1d] bg-[#17120e] p-4 space-y-2.5 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2 border-b border-[#2e2217] pb-2">
                        <div>
                          <h3 className="font-display text-sm font-bold text-[#f7f1e3]">
                            {cat.name}
                          </h3>
                          <p className="text-[11px] text-[#9f917c]">
                            Atributos: {cat.keyStats} · Empunhadura: {cat.wieldingSummary} · {cat.tacticalFocus}
                          </p>
                        </div>
                      </div>

                      <div className="space-y-1 text-[11px]">
                        <div className="text-[#d6cbb8]">
                          <strong className="text-amber-300">Nv 1:</strong>{' '}
                          {cat.level1Skills.map((s) => s.name).join(' / ')}
                        </div>
                        <div className="text-[#d6cbb8]">
                          <strong className="text-amber-300">Nv 2:</strong> {cat.level2Skill.name} —{' '}
                          <span className="text-[#9f917c]">{cat.level2Skill.description}</span>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                        {([cat.branchA, cat.branchB] as const).map((br) => (
                          <div
                            key={br.id}
                            className="rounded-lg border border-[#36281b] bg-[#110d0a] p-2.5 space-y-1 text-[11px]"
                          >
                            <div className="font-bold text-amber-300">
                              Ramo {br.id}: {br.name}
                            </div>
                            <div className="text-[#e7ded0]">Nv 3: {br.level3Skill.name}</div>
                            <div className="text-emerald-300/90 text-[10px]">
                              Nv 4 Passiva: {br.level4PassiveName}
                            </div>
                            <div className="text-sky-300">Nv 5: {br.level5Skill.name}</div>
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
          <div className="p-5 grid grid-cols-1 md:grid-cols-2 gap-4 max-h-[78vh] overflow-y-auto tactical-scroll">
            {MONSTER_FAMILY_ORDER.map((fid) => {
              const fam = MONSTER_FAMILIES[fid];
              return (
                <div
                  key={fid}
                  className="rounded-lg border border-[#3a2b1d] bg-[#18130f] p-4 space-y-3"
                >
                  <div className="flex items-center gap-2.5">
                    <div
                      className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#4a3723]"
                      style={{ backgroundColor: `${fam.colorHex}25`, color: fam.colorHex }}
                    >
                      <ArchetypeIcon classId={fid} className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="font-display text-base font-bold text-[#f7f1e3]">
                        {fam.name}
                      </h3>
                      <p className="text-[11px] text-[#9f917c]">{fam.subtitle}</p>
                    </div>
                  </div>

                  <p className="text-xs text-[#d6cbb8]">{fam.description}</p>

                  <div className="space-y-2 border-t border-[#2e2217] pt-2.5">
                    {fam.subclasses.map((subId) => {
                      const sub = MONSTER_SUBCLASSES[subId];
                      return (
                        <div
                          key={subId}
                          className="rounded-md border border-[#322519] bg-[#110d0a] p-2.5 space-y-1 text-[11px]"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-[#f4efe6]">{sub.name}</span>
                            <span className="text-[10px] font-semibold text-amber-300">
                              {sub.element}
                            </span>
                          </div>
                          <div className="text-[10px] font-mono text-[#9f917c] tabular-nums">
                            PV {sub.maxHp} · PM {sub.maxPm} · RD {sub.physicalRd}/{sub.magicRd} · DC{' '}
                            {sub.attackDc} · ESQ +{sub.baseFlee} · Desloc {sub.speed}
                          </div>
                          {sub.skills
                            .filter((s) => s.id !== 'dodge')
                            .map((sk) => (
                              <div key={sk.id} className="text-[10px] text-[#d6cbb8]">
                                <span className="font-semibold text-amber-300">{sk.name}</span> ({sk.paCost} PA
                                {sk.pmCost > 0 ? ` · ${sk.pmCost} PM` : ''}): {sk.description}
                              </div>
                            ))}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Auto Combat Mode Choice Prompt */}
      {showAutoPrompt && (
        <div
          className="pointer-events-auto fixed inset-0 z-30 flex items-center justify-center bg-[#090706]/82 p-4"
          onClick={() => setShowAutoPrompt(false)}
        >
          <div
            className="w-full max-w-md rounded-xl border border-[#4a3723] bg-[#16110d] p-5 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-emerald-500/40 bg-emerald-500/15 text-emerald-300">
                  <Bot className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-display text-base font-bold text-[#f7f1e3]">
                    Combate Automático (IA vs. IA)
                  </h3>
                  <p className="text-xs text-[#b7ab98]">
                    Escolha como montar os times e o mapa para a exibição:
                  </p>
                </div>
              </div>
              <button
                onClick={() => setShowAutoPrompt(false)}
                aria-label="Fechar"
                className="rounded-lg p-1 text-[#b7ab98] hover:bg-[#241c15] hover:text-white transition cursor-pointer"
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
                className="w-full rounded-lg border border-sky-500/45 bg-sky-950/25 p-3.5 text-left hover:bg-sky-950/40 disabled:opacity-40 transition cursor-pointer disabled:cursor-not-allowed"
              >
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-2 text-sm font-bold text-sky-300">
                    <Dices className="w-4 h-4" />
                    Normal ({blueTotal}v{redTotal})
                  </span>
                  <span className="text-[10px] font-semibold text-[#b7ab98]">
                    Configuração Atual
                  </span>
                </div>
                <p className="mt-1 text-xs text-[#d6cbb8]">
                  Usa os times, heróis, monstros e mapa configurados na tela, com a IA no controle dos dois lados.
                </p>
              </button>

              <button
                onClick={() => {
                  setShowAutoPrompt(false);
                  onAutoCombat('random');
                }}
                className="w-full rounded-lg border border-amber-500/45 bg-amber-950/25 p-3.5 text-left hover:bg-amber-950/40 transition cursor-pointer"
              >
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-2 text-sm font-bold text-amber-300">
                    <Shuffle className="w-4 h-4" />
                    Aleatório
                  </span>
                  <span className="text-[10px] font-semibold text-[#b7ab98]">
                    Equilibrado &amp; Espalhado
                  </span>
                </div>
                <p className="mt-1 text-xs text-[#d6cbb8]">
                  Gera quantidades, heróis/monstros equilibrados, armas coerentes e posições aleatórias pela arena.
                </p>
              </button>
            </div>

            <div className="flex justify-end pt-1">
              <button
                onClick={() => setShowAutoPrompt(false)}
                className="rounded-lg border border-[#4a3723] bg-[#211a14] px-4 py-1.5 text-xs font-semibold text-[#e7ded0] hover:bg-[#2d231a] transition cursor-pointer"
              >
                Cancelar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
