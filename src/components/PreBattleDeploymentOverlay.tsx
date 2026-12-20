import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Brain,
  CheckCircle2,
  Compass,
  FlaskConical,
  MapPin,
  Play,
  RefreshCw,
  Shuffle,
  Square,
  Swords,
  Trash2,
} from 'lucide-react';
import { computeDerivedUnitStats } from '../game/classes';
import {
  buildRandomPlacementInUnlockedTiles,
  generateRandomPlayerDeploymentTiles,
} from '../game/deployment';
import { computeDoctrineDiff, resolveDoctrineForDraft } from '../game/doctrine';
import { WEATHER_META } from '../game/elements';
import { MAIN_HAND_WEAPONS } from '../game/equipment';
import { OBJECTIVE_CATALOG, RESTRICTION_CATALOG } from '../game/objectives';
import { PROFESSION_DEFINITIONS, resolveProfessionId } from '../game/professions';
import {
  HeadlessBatchReport,
  HeadlessCombatScenario,
  runHeadlessBatchChunked,
} from '../game/headlessSimulator';
import {
  CombatContractRuntime,
  CombatObjectiveConfig,
  DoctrineProfile,
  DoctrineStanceIndex,
  GridCoord,
  MapSize,
  TileData,
  UnitCustomizationDraft,
  WeatherType,
} from '../game/types';
import { DoctrineEditorModal } from './DoctrineEditorModal';

interface PreBattleDeploymentOverlayProps {
  title: string;
  subtitle: string;
  weather: WeatherType;
  grid: TileData[][];
  seed: number;
  blueDrafts: UnitCustomizationDraft[];
  redDrafts: UnitCustomizationDraft[];
  contractRuntime?: CombatContractRuntime | null;
  objectiveConfig?: CombatObjectiveConfig | null;
  predefinedPlayerTiles?: GridCoord[];
  onUpdateHeroDoctrine: (draftId: string, doctrine: DoctrineProfile) => void;
  onRerollDeploymentTiles: () => void;
  onBack: () => void;
  onLaunchCombat: (manualPositions: Record<string, GridCoord>) => void;
}

export const PreBattleDeploymentOverlay: React.FC<PreBattleDeploymentOverlayProps> = ({
  title,
  subtitle,
  weather,
  grid,
  seed,
  blueDrafts,
  redDrafts,
  contractRuntime,
  objectiveConfig,
  predefinedPlayerTiles,
  onUpdateHeroDoctrine,
  onRerollDeploymentTiles,
  onBack,
  onLaunchCombat,
}) => {
  const deploymentZone = useMemo(
    () =>
      generateRandomPlayerDeploymentTiles(
        grid,
        blueDrafts.length,
        seed,
        predefinedPlayerTiles,
      ),
    [grid, blueDrafts.length, seed, predefinedPlayerTiles],
  );

  // Starting positions are NOT automatic (except explicit forcedPos rules)
  const [positions, setPositions] = useState<Record<string, GridCoord>>(() => {
    const initial: Record<string, GridCoord> = {};
    for (const hero of blueDrafts) {
      if (hero.forcedPos) {
        initial[hero.draftId] = { ...hero.forcedPos };
      }
    }
    return initial;
  });

  const [selectedHeroId, setSelectedHeroId] = useState<string>(
    () => blueDrafts[0]?.draftId ?? '',
  );
  const [editingDoctrineHeroId, setEditingDoctrineHeroId] = useState<string | null>(null);

  const mapHeight = grid.length;
  const mapWidth = grid[0]?.length ?? 9;

  // Seção 8 — Cenário atual de implantação para Previsão Monte Carlo e Editor de Doutrina
  const currentScenario = useMemo<HeadlessCombatScenario>(() => {
    const maxSide = Math.max(mapWidth, mapHeight);
    const mapSize: MapSize = maxSide <= 9 ? 1 : maxSide <= 12 ? 2 : 3;
    const objMeta = objectiveConfig ? OBJECTIVE_CATALOG[objectiveConfig.id] : null;
    return {
      id: `prebattle_${seed}`,
      label: title,
      subtitle,
      objectiveId: objectiveConfig?.id,
      objectiveName: objMeta?.name,
      mapSize,
      seed,
      weather,
      grid,
      drafts: [...blueDrafts, ...redDrafts],
      spawnMode: Object.keys(positions).length > 0 ? 'manual_deployment' : 'standard',
      manualPositions: Object.keys(positions).length > 0 ? positions : undefined,
      contractRuntime: contractRuntime ?? null,
      objectiveConfig: objectiveConfig ?? null,
    };
  }, [
    title,
    subtitle,
    seed,
    weather,
    grid,
    mapWidth,
    mapHeight,
    blueDrafts,
    redDrafts,
    positions,
    contractRuntime,
    objectiveConfig,
  ]);

  const [mcRunning, setMcRunning] = useState(false);
  const [mcProgress, setMcProgress] = useState<{ done: number; total: number }>({
    done: 0,
    total: 0,
  });
  const [mcReport, setMcReport] = useState<HeadlessBatchReport | null>(null);
  const mcCancelRef = useRef(false);

  useEffect(() => {
    return () => {
      mcCancelRef.current = true;
    };
  }, []);

  const handleRunMonteCarlo = async (iterations: number) => {
    if (mcRunning) return;
    mcCancelRef.current = false;
    setMcRunning(true);
    setMcProgress({ done: 0, total: iterations });
    const report = await runHeadlessBatchChunked(currentScenario, iterations, {
      baseSeedSalt: `prebattle_mc_${seed}_${Object.keys(positions).length}`,
      chunkSize: 6,
      onProgress: (done, total) => {
        if (!mcCancelRef.current) setMcProgress({ done, total });
      },
      shouldCancel: () => mcCancelRef.current,
    });
    if (!mcCancelRef.current && report) {
      setMcReport(report);
    }
    setMcRunning(false);
  };

  const handleCancelMonteCarlo = () => {
    mcCancelRef.current = true;
    setMcRunning(false);
  };

  // Map "x,z" -> placed hero draft
  const heroAtTile = useMemo(() => {
    const map = new Map<string, UnitCustomizationDraft>();
    for (const h of blueDrafts) {
      const pos = positions[h.draftId];
      if (pos) {
        map.set(`${pos.x},${pos.z}`, h);
      }
    }
    return map;
  }, [blueDrafts, positions]);

  const placedCount = blueDrafts.filter((h) => Boolean(positions[h.draftId])).length;
  const allPlaced = blueDrafts.length > 0 && placedCount === blueDrafts.length;

  const handleTileClick = (x: number, z: number) => {
    const key = `${x},${z}`;
    const occupant = heroAtTile.get(key);

    // If tile is not unlocked and has no forced occupant, ignore
    if (!deploymentZone.unlockedKeySet.has(key) && !occupant) return;

    // Clicking an occupied tile when another hero is selected swaps or selects
    if (occupant) {
      if (selectedHeroId && selectedHeroId !== occupant.draftId) {
        const selectedPos = positions[selectedHeroId];
        setPositions((prev) => {
          const next = { ...prev, [selectedHeroId]: { x, z } };
          if (selectedPos) {
            next[occupant.draftId] = selectedPos;
          } else {
            delete next[occupant.draftId];
          }
          return next;
        });
        // Auto-select next unplaced hero if any
        const nextUnplaced = blueDrafts.find(
          (h) => h.draftId !== selectedHeroId && h.draftId !== occupant.draftId && !positions[h.draftId],
        );
        if (nextUnplaced) setSelectedHeroId(nextUnplaced.draftId);
      } else {
        setSelectedHeroId(occupant.draftId);
      }
      return;
    }

    // Place currently selected hero onto this unlocked tile
    const targetHeroId =
      selectedHeroId && blueDrafts.some((h) => h.draftId === selectedHeroId)
        ? selectedHeroId
        : blueDrafts.find((h) => !positions[h.draftId])?.draftId;
    if (!targetHeroId) return;

    const nextPositions = { ...positions, [targetHeroId]: { x, z } };
    setPositions(nextPositions);

    // Advance selection automatically to the next unplaced hero for rapid placement
    const nextUnplaced = blueDrafts.find(
      (h) => h.draftId !== targetHeroId && !nextPositions[h.draftId],
    );
    if (nextUnplaced) {
      setSelectedHeroId(nextUnplaced.draftId);
    }
  };

  const handleClearPosition = (draftId: string) => {
    setPositions((prev) => {
      const next = { ...prev };
      delete next[draftId];
      return next;
    });
    setSelectedHeroId(draftId);
  };

  const handleQuickRandomizePositions = () => {
    const next = buildRandomPlacementInUnlockedTiles(
      blueDrafts,
      deploymentZone.unlockedTiles,
      seed + Math.floor(Math.random() * 997),
    );
    setPositions(next);
  };

  const handleRerollTiles = () => {
    setPositions(() => {
      const initial: Record<string, GridCoord> = {};
      for (const hero of blueDrafts) {
        if (hero.forcedPos) initial[hero.draftId] = { ...hero.forcedPos };
      }
      return initial;
    });
    onRerollDeploymentTiles();
  };

  const editingHero = editingDoctrineHeroId
    ? blueDrafts.find((h) => h.draftId === editingDoctrineHeroId) ?? null
    : null;

  const sideLabel = deploymentZone.splitVertical
    ? '3 primeiras linhas superiores (z = 0..2)'
    : '3 primeiras linhas do lado do Jogador (x = 0..2)';

  return (
    <div className="pointer-events-auto fixed inset-0 z-30 flex flex-col bg-[#0c0b0e]">
      {/* Header */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#4a3723] bg-[#16120e] px-4 sm:px-6 py-3 shadow-lg">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-sky-500/45 bg-sky-500/15 text-sky-300">
            <Compass className="w-5 h-5" />
          </div>
          <div>
            <h1 className="font-display text-base sm:text-lg font-bold tracking-wider text-[#f7f1e3]">
              IMPLANTAR ESQUADRÃO & DOUTRINA — {title.toUpperCase()}
            </h1>
            <p className="text-xs text-[#b7ab98] tabular-nums">
              {subtitle} · {mapWidth}×{mapHeight} · Clima: {WEATHER_META[weather].name} · Simulação 20 Hz (4s/ciclo)
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleRerollTiles}
            className="flex items-center gap-1.5 rounded-lg border border-[#4a3723] bg-[#211a14] px-3 py-1.5 text-xs font-semibold text-amber-300 hover:bg-[#2d231a] transition cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Resortear Casas
          </button>
          <button
            type="button"
            onClick={handleQuickRandomizePositions}
            className="flex items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-950/35 px-3 py-1.5 text-xs font-semibold text-sky-200 hover:bg-sky-900/45 transition cursor-pointer whitespace-nowrap"
          >
            <Shuffle className="w-3.5 h-3.5" />
            Posicionar Aleatório
          </button>
          <button
            type="button"
            onClick={onBack}
            className="flex items-center gap-1.5 rounded-lg border border-[#4a3723] bg-[#1e1813] px-3 py-1.5 text-xs font-semibold text-[#e7ded0] hover:bg-[#29211a] transition cursor-pointer whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-amber-400" />
            Voltar
          </button>
        </div>
      </header>

      {/* Main Split */}
      <main className="flex-1 overflow-y-auto tactical-scroll p-4 sm:p-6">
        <div className="mx-auto max-w-7xl grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left Column: Heroes + Doctrine Configuration */}
          <div className="lg:col-span-5 space-y-4">
            {(objectiveConfig || contractRuntime) && (
              <div className="rounded-xl border border-[#f4cc6c]/45 bg-[#0e1729] p-3.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#f4cc6c]">
                    {objectiveConfig
                      ? `Objetivo · ${OBJECTIVE_CATALOG[objectiveConfig.id]?.name ?? objectiveConfig.title}`
                      : contractRuntime?.title}
                  </span>
                  {objectiveConfig?.timeLimitSec ? (
                    <span className="font-mono text-[10px] font-bold text-rose-300 tabular-nums">
                      Prazo {objectiveConfig.timeLimitSec} s
                    </span>
                  ) : objectiveConfig?.surviveTargetSec ? (
                    <span className="font-mono text-[10px] font-bold text-sky-300 tabular-nums">
                      Meta {objectiveConfig.surviveTargetSec} s
                    </span>
                  ) : null}
                </div>
                <p className="text-xs text-[#e6edf7] leading-snug">
                  {objectiveConfig?.winConditionText ?? contractRuntime?.objectiveText}
                </p>
                {objectiveConfig?.teachesText && (
                  <p className="text-[11px] text-[#9eb2cc] leading-snug">
                    Dica de Doutrina: {objectiveConfig.teachesText}
                  </p>
                )}
                {objectiveConfig && (
                  <div className="pt-1 border-t border-[#1e3150] flex flex-wrap items-center gap-1.5 text-[10px]">
                    <span className="uppercase tracking-wider text-[#8fa5c4] font-semibold">
                      Restrições de Recompensa:
                    </span>
                    {objectiveConfig.restrictions.length === 0 ? (
                      <span className="text-[#94a3b8]">Nenhuma (foco total no objetivo)</span>
                    ) : (
                      objectiveConfig.restrictions.map((rid) => (
                        <span
                          key={rid}
                          title={RESTRICTION_CATALOG[rid]?.description}
                          className="rounded border border-amber-400/40 bg-amber-950/35 px-1.5 py-0.5 font-semibold text-amber-200"
                        >
                          {RESTRICTION_CATALOG[rid]?.name ?? rid}
                        </span>
                      ))
                    )}
                    {objectiveConfig.restrictions.length > 0 && (
                      <span className="text-[9px] text-[#7e95b5]">
                        (bônus de ouro · não altera vitória)
                      </span>
                    )}
                  </div>
                )}
              </div>
            )}

            <div className="rounded-xl border border-[#4a3723] bg-[#17130f] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-sky-300">
                  <MapPin className="w-4 h-4" />
                  Posicionar Heróis ({placedCount}/{blueDrafts.length})
                </div>
                <span className="font-mono text-[11px] text-amber-300 tabular-nums">
                  {deploymentZone.unlockedTiles.length} casas liberadas
                </span>
              </div>

              <p className="text-[11px] text-[#b7ab98] leading-relaxed">
                Clique em um herói abaixo e depois em uma das{' '}
                <strong className="text-sky-300">
                  {deploymentZone.unlockedTiles.length} casas azuis liberadas aleatoriamente
                </strong>{' '}
                nas {sideLabel}.
              </p>

              <div className="space-y-2">
                {blueDrafts.map((hero, idx) => {
                  const pos = positions[hero.draftId];
                  const isSelected = selectedHeroId === hero.draftId;
                  const doctrine = resolveDoctrineForDraft(hero);
                  const profId = resolveProfessionId(hero.profession);
                  const diff = computeDoctrineDiff(doctrine, profId);
                  const initStanceIdx = doctrine.initialStanceIndex ?? 0;
                  const stances = doctrine.stances!;
                  const activeRulesCount = stances[initStanceIdx].rules.filter((r) => r.enabled).length;
                  const derived = computeDerivedUnitStats(
                    profId,
                    hero.race,
                    hero.loadout,
                    hero.humanBonusAttrs,
                    hero.baseAttributesOverride,
                    undefined,
                    hero.skills,
                    hero.allocatedAttributes,
                    hero.level ?? 1,
                  );
                  const weapon = MAIN_HAND_WEAPONS[hero.loadout.mainHand];

                  return (
                    <div
                      key={hero.draftId}
                      onClick={() => setSelectedHeroId(hero.draftId)}
                      className={`rounded-lg border p-3 transition cursor-pointer space-y-2 ${
                        isSelected
                          ? 'border-amber-400 bg-[#211a12]'
                          : pos
                            ? 'border-sky-500/50 bg-[#131922]'
                            : 'border-[#3a2b1d] bg-[#120e0b] hover:border-[#5a422b]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono text-[10px] font-bold text-sky-300">
                              H{idx + 1}
                            </span>
                            <span className="text-xs font-bold text-[#f7f1e3] truncate">
                              {hero.label}
                            </span>
                            <span className="font-mono text-[10px] text-amber-300">
                              Nv {hero.level ?? 1}
                            </span>
                          </div>
                          <div className="text-[11px] text-[#b7ab98] tabular-nums truncate">
                            {PROFESSION_DEFINITIONS[profId].name} · {weapon?.name ?? 'Arma'} · PV{' '}
                            {hero.startingHp ?? derived.maxHp}/{derived.maxHp} · AGI {derived.attributes.AGI}
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {pos ? (
                            <>
                              <span className="flex items-center gap-1 font-mono text-[10px] font-bold text-emerald-300 tabular-nums">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                ({pos.x},{pos.z})
                              </span>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleClearPosition(hero.draftId);
                                }}
                                title="Remover posição"
                                className="p-1 text-[#9b8d79] hover:text-rose-400 transition cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          ) : (
                            <span className="font-mono text-[10px] font-semibold text-amber-300">
                              Sem posição
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#292017] pt-2">
                        <div className="flex items-center gap-1.5 min-w-0 text-[11px] text-[#cbbfa9]">
                          <span
                            className={`rounded border px-1 py-0.2 font-mono text-[10px] font-bold shrink-0 ${
                              diff.overrideCount === 0
                                ? 'border-emerald-400/40 bg-emerald-950/50 text-emerald-300'
                                : 'border-amber-400/60 bg-amber-950/50 text-amber-300'
                            }`}
                          >
                            {diff.badge}
                          </span>
                          <select
                            value={String(initStanceIdx)}
                            onClick={(e) => e.stopPropagation()}
                            onChange={(e) => {
                              e.stopPropagation();
                              const nextIdx = Number(e.target.value) as DoctrineStanceIndex;
                              const nextSt = stances[nextIdx];
                              onUpdateHeroDoctrine(hero.draftId, {
                                ...doctrine,
                                initialStanceIndex: nextIdx,
                                name: nextSt.name,
                                rules: nextSt.rules.map((r) => ({ ...r })),
                              });
                            }}
                            title="Postura inicial do herói nesta sala"
                            className="rounded border border-[#4a3723] bg-[#0e0b09] px-1.5 py-0.5 text-[11px] font-semibold text-amber-200 focus:border-amber-400 focus:outline-none cursor-pointer"
                          >
                            {stances.map((st) => (
                              <option key={st.index} value={String(st.index)}>
                                {st.index + 1}. {st.name}
                              </option>
                            ))}
                          </select>
                          <span className="font-mono text-[10px] text-[#8e806c] shrink-0">
                            ({activeRulesCount}r)
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setEditingDoctrineHeroId(hero.draftId);
                          }}
                          className="flex items-center gap-1 rounded border border-amber-500/45 bg-amber-500/15 px-2.5 py-1 text-[11px] font-bold text-amber-200 hover:bg-amber-500/25 transition cursor-pointer whitespace-nowrap shrink-0"
                        >
                          <Brain className="w-3.5 h-3.5" />
                          Editar Doutrina
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="rounded-lg border border-[#302419] bg-[#120e0b] px-3 py-2 text-[11px] text-[#b7ab98]">
                <strong className="text-rose-300">Inimigos ({redDrafts.length}):</strong>{' '}
                {redDrafts.map((e) => e.label).join(', ')}
              </div>
            </div>

            <button
              type="button"
              disabled={!allPlaced}
              onClick={() => onLaunchCombat(positions)}
              className="w-full flex items-center justify-center gap-2 rounded-xl bg-amber-600 px-5 py-3.5 text-sm font-bold text-[#140e09] shadow-xl hover:bg-amber-500 disabled:opacity-40 transition cursor-pointer disabled:cursor-not-allowed"
            >
              <Swords className="w-5 h-5" />
              {allPlaced
                ? `Iniciar Combate em Tempo Real (${blueDrafts.length} Heróis)`
                : `Posicione todos os heróis (${placedCount}/${blueDrafts.length})`}
            </button>

            {/* Seção 8 — Previsão Pré-Combate Monte Carlo (distribuição, nunca número único) */}
            <div className="rounded-xl border border-[#4a3723] bg-[#17130f] p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <FlaskConical className="w-4 h-4 text-amber-300" />
                  <h3 className="font-display text-xs font-bold text-[#f7f1e3]">
                    Previsão Monte Carlo (Pré-Combate)
                  </h3>
                </div>
                <div className="flex items-center gap-1.5">
                  {mcRunning ? (
                    <button
                      type="button"
                      onClick={handleCancelMonteCarlo}
                      className="flex items-center gap-1 rounded border border-rose-500/60 bg-rose-950/60 px-2.5 py-1 text-[10px] font-bold text-rose-200 hover:bg-rose-900/70 transition cursor-pointer"
                    >
                      <Square className="w-2.5 h-2.5 fill-current" />
                      Parar ({mcProgress.done}/{mcProgress.total})
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => handleRunMonteCarlo(30)}
                        className="flex items-center gap-1 rounded bg-amber-500/20 border border-amber-400/50 px-2.5 py-1 text-[10px] font-bold text-amber-200 hover:bg-amber-500/30 transition cursor-pointer"
                      >
                        <Play className="w-2.5 h-2.5 fill-current" />
                        Simular 30×
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRunMonteCarlo(100)}
                        className="rounded border border-[#4a3723] bg-[#120e0b] px-2.5 py-1 text-[10px] font-semibold text-[#d5c8b5] hover:border-amber-400/60 transition cursor-pointer"
                      >
                        100×
                      </button>
                    </>
                  )}
                </div>
              </div>

              {!mcReport && !mcRunning && (
                <p className="text-[11px] text-[#a79986] leading-relaxed">
                  Roda as Doutrinas e posições atuais em várias sementes determinísticas para mostrar a faixa de resultados possíveis (vitória, baixas, duração e PM).
                </p>
              )}

              {mcRunning && mcProgress.total > 0 && (
                <div className="space-y-1">
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#0e0b09]">
                    <div
                      className="h-full bg-amber-400 transition-all duration-100"
                      style={{
                        width: `${Math.round((mcProgress.done / mcProgress.total) * 100)}%`,
                      }}
                    />
                  </div>
                  <div className="text-right font-mono text-[10px] tabular-nums text-[#a79986]">
                    Simulando {mcProgress.done}/{mcProgress.total} sementes...
                  </div>
                </div>
              )}

              {mcReport && !mcRunning && (
                <div className="space-y-2.5 pt-1 border-t border-[#302419]">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px] font-bold">
                      <span className="text-emerald-300 tabular-nums">
                        Vitória {mcReport.winRatePct.toFixed(1)}%
                      </span>
                      <span className="font-mono text-[10px] tabular-nums text-[#b7ab98]">
                        {mcReport.wins}V · {mcReport.losses}D
                        {mcReport.timeouts > 0 ? ` · ${mcReport.timeouts}T` : ''} ({mcReport.iterations} sementes)
                      </span>
                    </div>
                    <div className="flex h-2 w-full overflow-hidden rounded-full bg-[#0e0b09]">
                      <div className="h-full bg-emerald-400" style={{ width: `${mcReport.winRatePct}%` }} />
                      <div className="h-full bg-rose-500" style={{ width: `${mcReport.lossRatePct}%` }} />
                      <div className="h-full bg-amber-400" style={{ width: `${mcReport.timeoutRatePct}%` }} />
                    </div>
                  </div>

                  {/* Distribuição de duração (histograma compacto) */}
                  {mcReport.durationHistogram.length > 0 && (() => {
                    const maxBucket = Math.max(...mcReport.durationHistogram.map((b) => b.total), 1);
                    return (
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[10px] text-[#b7ab98] font-mono tabular-nums">
                          <span>Distribuição de duração</span>
                          <span>
                            {mcReport.minDurationSec.toFixed(0)}s – {mcReport.maxDurationSec.toFixed(0)}s (±{mcReport.durationStdDevSec.toFixed(1)}s)
                          </span>
                        </div>
                        <div className="grid grid-cols-6 gap-1 items-end h-11 rounded border border-[#302419] bg-[#100d0a] px-1.5 py-1">
                          {mcReport.durationHistogram.map((b) => {
                            const hPct = Math.max(14, Math.round((b.total / maxBucket) * 100));
                            const winShare = b.total > 0 ? Math.round((b.wins / b.total) * 100) : 0;
                            return (
                              <div
                                key={b.label}
                                title={`${b.label}: ${b.wins}V / ${b.losses}D`}
                                className="flex flex-col items-center justify-end h-full gap-0.5"
                              >
                                <div className="w-full flex flex-col justify-end overflow-hidden rounded-sm bg-[#1f1913]" style={{ height: `${hPct}%` }}>
                                  <div className="w-full bg-rose-500/80" style={{ height: `${100 - winShare}%` }} />
                                  <div className="w-full bg-emerald-400/90" style={{ height: `${winShare}%` }} />
                                </div>
                                <span className="text-[8px] font-mono text-[#8e806c] leading-none">
                                  {b.minSec}s
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })()}

                  <div className="grid grid-cols-4 gap-1.5 text-[10px] font-mono tabular-nums">
                    <div className="rounded border border-[#302419] bg-[#120e0b] px-2 py-1">
                      <div className="text-[9px] text-[#8e806c]">Baixas</div>
                      <div className="font-bold text-[#f7f1e3]">{mcReport.avgDeaths.toFixed(2)}</div>
                    </div>
                    <div className="rounded border border-[#302419] bg-[#120e0b] px-2 py-1">
                      <div className="text-[9px] text-[#8e806c]">Duração</div>
                      <div className="font-bold text-[#f7f1e3]">{mcReport.avgDurationSec.toFixed(1)}s</div>
                    </div>
                    <div className="rounded border border-[#302419] bg-[#120e0b] px-2 py-1">
                      <div className="text-[9px] text-[#8e806c]">PM rest.</div>
                      <div className="font-bold text-sky-300">{mcReport.avgRemainingPmPct.toFixed(0)}%</div>
                    </div>
                    <div className="rounded border border-[#302419] bg-[#120e0b] px-2 py-1">
                      <div className="text-[9px] text-[#8e806c]">Transiç.</div>
                      <div className="font-bold text-amber-300">{mcReport.avgStanceTransitions.toFixed(1)}</div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Right Column: Interactive Grid with 2xN Randomly Unlocked Tiles */}
          <div className="lg:col-span-7 rounded-xl border border-[#4a3723] bg-[#17130f] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-sm font-bold text-[#f7f1e3]">
                  Mapa de Implantação ({mapWidth}×{mapHeight})
                </h2>
                <p className="text-xs text-[#b7ab98]">
                  Casas azuis brilhantes = {deploymentZone.unlockedTiles.length} posições liberadas aleatoriamente nas 3 primeiras linhas ({blueDrafts.length} × 2).
                </p>
              </div>
              {selectedHeroId && (
                <span className="font-mono text-[11px] font-bold text-amber-300">
                  Selecionado: {blueDrafts.find((h) => h.draftId === selectedHeroId)?.label ?? '-'}
                </span>
              )}
            </div>

            <div
              className="grid gap-1 mx-auto"
              style={{
                gridTemplateColumns: `repeat(${mapWidth}, minmax(0, 1fr))`,
                maxWidth: mapWidth >= 14 ? '660px' : '540px',
              }}
            >
              {grid.map((row, z) =>
                row.map((tile, x) => {
                  const key = `${x},${z}`;
                  const isUnlocked = deploymentZone.unlockedKeySet.has(key);
                  const placedHero = heroAtTile.get(key);
                  const placedIndex = placedHero
                    ? blueDrafts.findIndex((h) => h.draftId === placedHero.draftId)
                    : -1;
                  const isInPlayerBand = deploymentZone.splitVertical ? z < 3 : x < 3;

                  let cellBg = 'bg-[#1a1511] border-[#2e2318] text-[#6d6254]';
                  let label = '';

                  if (placedHero) {
                    const isSel = placedHero.draftId === selectedHeroId;
                    cellBg = isSel
                      ? 'bg-amber-500 border-amber-200 text-[#120d08] shadow-[0_0_12px_rgba(251,191,36,0.6)]'
                      : 'bg-sky-500 border-sky-200 text-[#07111d]';
                    label = `H${placedIndex + 1}`;
                  } else if (isUnlocked) {
                    cellBg =
                      'bg-sky-900/65 border-sky-400/90 text-sky-200 hover:bg-sky-700/75 hover:border-amber-300 cursor-pointer';
                    label = '+';
                  } else if (tile.obstacle === 'wall' || tile.obstacle === 'corner') {
                    cellBg = 'bg-[#3f3832] border-[#595048] text-[#9b9084]';
                    label = 'M';
                  } else if (tile.obstacle === 'pillar') {
                    cellBg = 'bg-[#4b433b] border-[#6b6055] text-[#b4a99b]';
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
                  } else if (isInPlayerBand) {
                    cellBg = 'bg-[#171a22] border-[#2a3346] text-[#4c5b75]';
                  } else if (tile.elevation >= 1) {
                    cellBg = 'bg-[#251f19] border-[#503c29] text-[#b9ae9c]';
                    label = `+${tile.elevation}`;
                  }

                  return (
                    <button
                      key={key}
                      type="button"
                      disabled={!isUnlocked && !placedHero}
                      onClick={() => handleTileClick(x, z)}
                      title={
                        placedHero
                          ? `${placedHero.label} em (${x}, ${z}) — Clique para selecionar ou trocar`
                          : isUnlocked
                            ? `Casa liberada (${x}, ${z}) — Clique para posicionar herói`
                            : `(${x}, ${z}) · ${tile.obstacle}`
                      }
                      className={`aspect-square rounded border flex items-center justify-center font-mono text-[10px] font-bold transition ${cellBg} disabled:cursor-default`}
                    >
                      <span>{label}</span>
                    </button>
                  );
                }),
              )}
            </div>

            {/* Legend */}
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2 border-t border-[#2e2217] text-[11px] text-[#b7ab98]">
              <span className="flex items-center gap-1.5">
                <span className="inline-block w-3 h-3 rounded bg-sky-900 border border-sky-400" />
                Casa Liberada ({deploymentZone.unlockedTiles.length})
              </span>
              <span className="flex items-center gap-1.5">
                <span className="inline-block w-3 h-3 rounded bg-sky-500 border border-sky-200" />
                Herói Posicionado
              </span>
              <span className="flex items-center gap-1.5">
                <span className="inline-block w-3 h-3 rounded bg-[#171a22] border border-[#2a3346]" />
                Faixa das 3 Linhas do Jogador
              </span>
              <span className="flex items-center gap-1.5">
                <span className="inline-block w-3 h-3 rounded bg-[#3f3832]" />
                Obstáculo
              </span>
            </div>
          </div>
        </div>
      </main>

      {editingHero && (
        <DoctrineEditorModal
          hero={editingHero}
          allies={blueDrafts}
          lastCombatScenario={currentScenario}
          onSave={(nextDoctrine) => {
            onUpdateHeroDoctrine(editingHero.draftId, nextDoctrine);
            setEditingDoctrineHeroId(null);
          }}
          onSaveForHero={(draftId, nextDoctrine) => {
            onUpdateHeroDoctrine(draftId, nextDoctrine);
          }}
          onClose={() => setEditingDoctrineHeroId(null)}
        />
      )}
    </div>
  );
};
