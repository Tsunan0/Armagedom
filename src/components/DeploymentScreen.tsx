import React from 'react';
import {
  ArrowLeft,
  Compass,
  FlaskConical,
  RefreshCw,
  Shuffle,
  Swords,
  Users,
} from 'lucide-react';
import { resolveMissionCardEnemies } from '../game/campaignData';
import { computeDerivedUnitStats } from '../game/classes';
import { WEATHER_META } from '../game/elements';
import { MAIN_HAND_WEAPONS } from '../game/equipment';
import { getRelicSanctuaryBonuses } from '../game/metaProgression';
import { getUnitSkills } from '../game/monsters';
import { PROFESSION_DEFINITIONS, resolveProfessionId } from '../game/professions';
import {
  ArenaMissionCard,
  DistrictId,
  MetaProgressState,
  ProfessionId,
  RunState,
  TileData,
} from '../game/types';

interface DeploymentScreenProps {
  run: RunState;
  metaProgress: MetaProgressState;
  districtId: DistrictId;
  card: ArenaMissionCard;
  threatLevel: number;
  missionGrid: TileData[][];
  onToggleDeployHero: (draftId: string) => void;
  onUsePotionOutside: (draftId: string) => void;
  onRerollDeploymentMap: () => void;
  onBackToHub: () => void;
  onLaunchCombat: () => void;
}

export const DeploymentScreen: React.FC<DeploymentScreenProps> = ({
  run,
  metaProgress,
  districtId,
  card,
  threatLevel,
  missionGrid,
  onToggleDeployHero,
  onUsePotionOutside,
  onRerollDeploymentMap,
  onBackToHub,
  onLaunchCombat,
}) => {
  const deployedHeroes = run.reserveSquad.filter(
    (h) => run.deployedIds.includes(h.draftId) && !h.exhausted,
  );
  const deployCap = run.campaignMode ? 6 : 4;
  const isBossMission =
    card.enemies.some((e) => e.isBoss) || Boolean(card.budgetRoom?.bossOutsideBudget);
  const resolvedMission = resolveMissionCardEnemies(
    card,
    Math.max(1, deployedHeroes.length),
    run.seed,
    {
      bossHpPenaltyPct: isBossMission ? (run.sabotageBossHpPenaltyPct ?? 0) : 0,
      bossEscortReduction: isBossMission ? (run.sabotageEscortReduction ?? 0) : 0,
      bossEscortBudgetScale:
        isBossMission && run.sabotageEscortBudgetHalved ? 0.5 : undefined,
    },
  );
  const previewEnemies = resolvedMission.enemies;

  const sanctuary = getRelicSanctuaryBonuses(metaProgress);
  const mapSize = card.mapSize;
  const districtState = run.districts[districtId];
  const districtName = districtState.name;
  const stageNum = (districtState.currentStageIndex ?? 0) + 1;

  return (
    <div className="pointer-events-auto fixed inset-0 z-20 flex flex-col bg-[#0c0b0e]">
      {/* Header */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#4a3723] bg-[#16120e] px-4 sm:px-6 py-3 shadow-lg">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-sky-500/45 bg-sky-500/15 text-sky-300">
            <Compass className="w-5 h-5" />
          </div>
          <div>
            <h1 className="font-display text-base sm:text-lg font-bold tracking-wider text-[#f7f1e3]">
              PREPARAÇÃO TÁTICA — {card.name.toUpperCase()}
            </h1>
            <p className="text-xs text-[#b7ab98]">
              {districtName} · Ato {stageNum}/10 · Ameaça {threatLevel} · Nível Global {run.globalTier}/4 · {mapSize}×{mapSize} · Clima: {WEATHER_META[card.weather].name}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={onRerollDeploymentMap}
            title="Regerar seed tática mantendo as regras desta arena"
            className="flex items-center gap-1.5 rounded-lg border border-[#4a3723] bg-[#211a14] px-3 py-1.5 text-xs font-semibold text-amber-300 hover:bg-[#2d231a] transition cursor-pointer whitespace-nowrap shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Regerar Terreno
          </button>

          <button
            onClick={onBackToHub}
            className="flex items-center gap-1.5 rounded-lg border border-[#4a3723] bg-[#1e1813] px-3 py-1.5 text-xs font-semibold text-[#e7ded0] hover:bg-[#29211a] transition cursor-pointer whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-amber-400" />
            Voltar ao Acampamento
          </button>
        </div>
      </header>

      {/* Main Split */}
      <main className="flex-1 overflow-y-auto tactical-scroll p-4 sm:p-6">
        <div className="mx-auto max-w-7xl grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left Column: Mission Briefing & Hero Roster Selection */}
          <div className="lg:col-span-5 space-y-4">
            {/* Mission Card Briefing */}
            <div className="rounded-xl border border-[#4a3723] bg-[#17130f] p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
                  Objetivos da Missão
                </div>
                <span className="text-[10px] font-mono text-sky-300">
                  Bioma {districtState.biomeElement} · Fraqueza: {districtState.weakTo}
                </span>
              </div>
              <div className="text-xs text-[#f4efe6]">
                <strong>Principal:</strong> {card.primaryObjective}
              </div>
              <div className="rounded border border-sky-500/30 bg-sky-950/20 px-2.5 py-1.5 text-[11px] text-sky-200">
                <strong>Clima ({WEATHER_META[card.weather].name}):</strong> {WEATHER_META[card.weather].desc}
              </div>
              <div className="rounded border border-amber-600/35 bg-amber-950/25 px-2.5 py-1.5 text-xs text-amber-200">
                <strong>Desafio Secundário (+{card.secondaryGoldBonus}G · +10 Glória):</strong>{' '}
                {card.secondaryChallengeLabel}
              </div>
              {resolvedMission.budgetResult && (
                <div className="rounded border border-amber-500/40 bg-amber-950/20 px-2.5 py-1.5 text-[11px] font-mono text-amber-200">
                  Budget Procedural: {resolvedMission.budgetResult.spentBudget}/
                  {resolvedMission.budgetResult.targetBudget}
                  {resolvedMission.budgetResult.bossSubclass ? ' + MVP fora do budget' : ''} · Base{' '}
                  {card.budgetRoom?.baseBudget} (H_esp {card.budgetRoom?.expectedHeroes} · H={Math.max(1, deployedHeroes.length)})
                </div>
              )}
              <div className="text-[11px] text-[#b7ab98]">
                Inimigos ({previewEnemies.length}): {previewEnemies.map((e) => e.label).join(', ')}
              </div>
            </div>

            {/* Hero Escalation List */}
            <div className="rounded-xl border border-[#4a3723] bg-[#17130f] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-sky-300">
                  <Users className="w-4 h-4" />
                  Escalar até {deployCap} Heróis ({deployedHeroes.length}/{deployCap})
                </div>
                {run.potions > 0 && (
                  <span className="flex items-center gap-1 font-mono text-[11px] text-emerald-300">
                    <FlaskConical className="w-3.5 h-3.5" />
                    {run.potions} Poção
                  </span>
                )}
              </div>

              <div className="space-y-2">
                {run.reserveSquad.map((hero) => {
                  const isDeployed = run.deployedIds.includes(hero.draftId) && !hero.exhausted;
                  const derived = computeDerivedUnitStats(
                    resolveProfessionId(hero.profession),
                    hero.race,
                    hero.loadout,
                    hero.humanBonusAttrs,
                    hero.baseAttributesOverride,
                    sanctuary,
                    hero.skills,
                    hero.allocatedAttributes,
                    hero.level ?? 1,
                  );
                  const curHp = hero.exhausted ? 1 : hero.startingHp ?? derived.maxHp;
                  const heroSkills = getUnitSkills('combatant', undefined, hero, true).filter(
                    (s) => s.category === 'class_skill',
                  );
                  const mainWeapon = MAIN_HAND_WEAPONS[hero.loadout.mainHand];

                  return (
                    <div
                      key={hero.draftId}
                      className={`rounded-lg border p-3 transition space-y-2 ${
                        hero.exhausted
                          ? 'border-rose-600/45 bg-[#1c1213]'
                          : isDeployed
                            ? 'border-sky-500/60 bg-[#131922]'
                            : 'border-[#36281b] bg-[#110d0a]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <div className="text-xs font-bold text-[#f7f1e3]">
                            {hero.label}{' '}
                            <span className="font-mono text-[10px] text-amber-300">
                              Nv {hero.level ?? 1}
                            </span>
                          </div>
                          <div className="text-[11px] text-[#b7ab98] tabular-nums">
                            {PROFESSION_DEFINITIONS[resolveProfessionId(hero.profession)].name} · {hero.element} · {mainWeapon?.name ?? 'Arma'} · PV {curHp}/{derived.maxHp} · RD {derived.physicalRd}/{derived.magicRd} · ESQ {derived.baseFlee}
                          </div>
                          <div className="font-mono text-[10px] text-[#cbbfa9] tabular-nums mt-0.5">
                            FOR {derived.attributes.FOR} · DEX {derived.attributes.DEX} · AGI {derived.attributes.AGI} · INT {derived.attributes.INT} · VIG {derived.attributes.VIG}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5">
                          {hero.exhausted && run.potions > 0 && (
                            <button
                              onClick={() => onUsePotionOutside(hero.draftId)}
                              className="rounded border border-emerald-500/45 bg-emerald-950/40 px-2 py-1 text-[10px] font-bold text-emerald-300 hover:bg-emerald-900/50 cursor-pointer whitespace-nowrap shrink-0"
                            >
                              Curar (+36 PV)
                            </button>
                          )}
                          <button
                            onClick={() => onToggleDeployHero(hero.draftId)}
                            disabled={hero.exhausted || (!isDeployed && deployedHeroes.length >= deployCap)}
                            className={`rounded border px-2.5 py-1 text-[11px] font-bold transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap shrink-0 ${
                              isDeployed
                                ? 'border-sky-400 bg-sky-600/30 text-sky-200'
                                : 'border-[#4a3723] bg-[#211a14] text-[#d6cbb8]'
                            }`}
                          >
                            {hero.exhausted
                              ? 'Exausto'
                              : isDeployed
                                ? 'Escalado'
                                : 'Escalar'}
                          </button>
                        </div>
                      </div>

                      {heroSkills.length > 0 && (
                        <div className="flex flex-wrap gap-1 border-t border-[#281e15] pt-1.5">
                          {heroSkills.map((sk) => (
                            <span
                              key={sk.id}
                              title={sk.description}
                              className="rounded border border-[#3a2b1d] bg-[#16120e] px-1.5 py-0.5 text-[10px] text-[#d6cbb8]"
                            >
                              <span className="font-semibold text-amber-300">{sk.name}</span>{' '}
                              <span className="font-mono text-[#8b7d69]">
                                ({sk.paCost}PA{sk.pmCost > 0 ? `·${sk.pmCost}PM` : ''})
                              </span>
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <button
              onClick={onLaunchCombat}
              disabled={deployedHeroes.length === 0}
              className="w-full flex items-center justify-center gap-2 rounded-xl bg-amber-600 px-5 py-3.5 text-sm font-bold text-[#140e09] shadow-xl hover:bg-amber-500 disabled:opacity-40 transition cursor-pointer disabled:cursor-not-allowed"
            >
              <Swords className="w-5 h-5" />
              Iniciar Combate Tático ({deployedHeroes.length} Heróis)
            </button>
          </div>

          {/* Right Column: Arena Reconnaissance Preview (Fully Scattered Spawns) */}
          <div className="lg:col-span-7 rounded-xl border border-[#4a3723] bg-[#17130f] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-sm font-bold text-[#f7f1e3]">
                  Reconhecimento da Arena ({missionGrid[0]?.length ?? mapSize}×{missionGrid.length || mapSize}) — Emboscada Dispersa
                </h2>
                <p className="text-xs text-[#b7ab98]">
                  Todas as batalhas dos atos e distritos espalham aliados e inimigos em posições aleatórias por toda a arena.
                </p>
              </div>
              <span className="flex items-center gap-1.5 text-[11px] font-semibold text-amber-300">
                <Shuffle className="w-3.5 h-3.5" />
                Posições Aleatórias
              </span>
            </div>

            {/* Grid Container */}
            <div
              className="grid gap-1 mx-auto"
              style={{
                gridTemplateColumns: `repeat(${missionGrid[0]?.length ?? mapSize}, minmax(0, 1fr))`,
                maxWidth: (missionGrid[0]?.length ?? mapSize) >= 12 ? '620px' : '480px',
              }}
            >
              {missionGrid.map((row, z) =>
                row.map((tile, x) => {
                  const key = `${x},${z}`;
                  let cellBg = 'bg-[#1a1511] border-[#33261a]';
                  let label = '';

                  if (tile.obstacle === 'wall' || tile.obstacle === 'corner') {
                    cellBg = 'bg-[#3f3832] border-[#595048]';
                    label = 'M';
                  } else if (tile.obstacle === 'pillar') {
                    cellBg = 'bg-[#4b433b] border-[#6b6055]';
                    label = 'P';
                  } else if (tile.obstacle === 'pit') {
                    cellBg = 'bg-rose-950/75 border-rose-700/60 text-rose-300';
                    label = '▲';
                  } else if (tile.obstacle === 'explosive_barrel') {
                    cellBg = 'bg-orange-900/65 border-orange-500/70 text-orange-200';
                    label = 'B!';
                  } else if (tile.obstacle !== 'floor') {
                    cellBg = 'bg-[#4a3520] border-[#6e4f30] text-amber-200';
                    label = 'C';
                  } else if (tile.terrainEffect === 'profane_throne') {
                    cellBg = 'bg-purple-900/70 border-purple-400/80 text-purple-200';
                    label = 'T';
                  } else if (tile.terrainEffect === 'ice') {
                    const isForest = districtId === 'wind_forest';
                    cellBg = isForest
                      ? 'bg-emerald-950/70 border-emerald-500/50 text-emerald-200'
                      : 'bg-cyan-950/60 border-cyan-500/45 text-cyan-200';
                    label = isForest ? '♣' : '~';
                  } else if (tile.elevation >= 2) {
                    cellBg = 'bg-[#2e261f] border-amber-500/45 text-amber-300';
                    label = '+2';
                  } else if (tile.elevation === 1) {
                    cellBg = 'bg-[#251f19] border-[#5e4730] text-[#d6cbb8]';
                    label = '+1';
                  }

                  const hazardLabel =
                    tile.terrainEffect === 'ice'
                      ? districtId === 'wind_forest'
                        ? ' · Mato / Cipós (AGI 12 ou Caído)'
                        : ' · Gelo (AGI 12 ou Caído)'
                      : '';

                  return (
                    <div
                      key={key}
                      title={`(${x}, ${z}) · ${tile.obstacle}${tile.elevation > 0 ? ` · Elevação +${tile.elevation}` : ''}${hazardLabel}`}
                      className={`aspect-square rounded border flex items-center justify-center font-mono text-[10px] font-bold ${cellBg}`}
                    >
                      <span>{label}</span>
                    </div>
                  );
                }),
              )}
            </div>

            {/* Map Legend */}
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2 border-t border-[#2e2217] text-[11px] text-[#b7ab98]">
              <span className="flex items-center gap-1">
                <span className="inline-block w-3 h-3 rounded bg-[#3f3832]" /> Muro / Pilar (P/M)
              </span>
              <span className="flex items-center gap-1">
                <span className="inline-block w-3 h-3 rounded bg-[#4a3520]" /> Cobertura (C)
              </span>
              <span className="flex items-center gap-1">
                <span className="inline-block w-3 h-3 rounded bg-rose-950 border border-rose-600" /> Fosso de Espinhos (▲)
              </span>
              <span className="flex items-center gap-1">
                <span className="inline-block w-3 h-3 rounded bg-orange-900 border border-orange-500" /> Barril Explosivo (B!)
              </span>
              <span className="flex items-center gap-1">
                <span className="inline-block w-3 h-3 rounded bg-purple-900 border border-purple-400" /> Trono Profano (T)
              </span>
            </div>

            <div className="flex items-center gap-2 text-[11px] text-sky-300/90 justify-center">
              <Shuffle className="w-3.5 h-3.5" />
              Heróis e inimigos serão distribuídos aleatoriamente pelo terreno ao iniciar o combate.
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};
