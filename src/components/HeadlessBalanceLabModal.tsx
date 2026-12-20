import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Download,
  FlaskConical,
  Play,
  Scale,
  Square,
  X,
} from 'lucide-react';
import {
  buildActBalanceScenarios,
  HeadlessBatchReport,
  HeadlessCombatScenario,
  runHeadlessBatchChunked,
} from '../game/headlessSimulator';
import { Act1RouteBranch, CampaignActId } from '../game/types';

interface HeadlessBalanceLabModalProps {
  onClose: () => void;
}

interface LabRowResult {
  scenario: HeadlessCombatScenario;
  report: HeadlessBatchReport;
}

export const HeadlessBalanceLabModal: React.FC<HeadlessBalanceLabModalProps> = ({
  onClose,
}) => {
  const [actId, setActId] = useState<CampaignActId>(0);
  const [routeChoice, setRouteChoice] = useState<'A' | 'B'>('A');
  const [iterations, setIterations] = useState<number>(30);
  const [squadLevel, setSquadLevel] = useState<number>(3);
  const [angelingHpMode, setAngelingHpMode] = useState<'720' | '240'>('720');
  const [bossHpMult, setBossHpMult] = useState<number>(1.0);

  const [running, setRunning] = useState(false);
  const [currentRoomIdx, setCurrentRoomIdx] = useState(0);
  const [currentRoomTotal, setCurrentRoomTotal] = useState(0);
  const [roomProgress, setRoomProgress] = useState<{ done: number; total: number }>({
    done: 0,
    total: 0,
  });
  const [results, setResults] = useState<LabRowResult[]>([]);
  const [bossCompareSummary, setBossCompareSummary] = useState<{
    hp720?: HeadlessBatchReport;
    hp240?: HeadlessBatchReport;
  } | null>(null);
  const cancelRef = useRef(false);

  const activeRoute: Act1RouteBranch = useMemo(() => {
    if (actId === 0) return routeChoice === 'A' ? 'prontera_woods' : 'prontera_sewers';
    return routeChoice === 'A' ? 'payon_cave' : 'payon_fields';
  }, [actId, routeChoice]);

  useEffect(() => {
    setSquadLevel(actId === 0 ? 3 : 7);
    setResults([]);
    setBossCompareSummary(null);
  }, [actId]);

  useEffect(() => {
    return () => {
      cancelRef.current = true;
    };
  }, []);

  const handleStop = () => {
    cancelRef.current = true;
    setRunning(false);
  };

  const handleRunSweep = async () => {
    if (running) return;
    cancelRef.current = false;
    setRunning(true);
    setResults([]);
    setBossCompareSummary(null);

    const scenarios = buildActBalanceScenarios({
      actId,
      route: activeRoute,
      seed: 2026 + actId * 100,
      squadLevel,
      angelingHpOverride: angelingHpMode === '240' ? 240 : 720,
      bossHpMultiplier: bossHpMult,
    });

    setCurrentRoomTotal(scenarios.length);
    const collected: LabRowResult[] = [];

    for (let i = 0; i < scenarios.length; i++) {
      if (cancelRef.current) break;
      setCurrentRoomIdx(i + 1);
      setRoomProgress({ done: 0, total: iterations });
      const scenario = scenarios[i];
      const report = await runHeadlessBatchChunked(scenario, iterations, {
        baseSeedSalt: `lab_${scenario.id}_${squadLevel}_${angelingHpMode}_${bossHpMult}`,
        chunkSize: 5,
        captureSampleSnapshot: i === 0,
        onProgress: (done, total) => {
          if (!cancelRef.current) setRoomProgress({ done, total });
        },
        shouldCancel: () => cancelRef.current,
      });
      if (!report || cancelRef.current) break;
      collected.push({ scenario, report });
      setResults([...collected]);
    }

    setRunning(false);
  };

  /**
   * Pendência p. 21 — Compara diretamente Angeling 720 PV (planilha atual) vs 240 PV (guia).
   */
  const handleCompareAngeling = async () => {
    if (running) return;
    cancelRef.current = false;
    setRunning(true);
    setBossCompareSummary(null);
    setCurrentRoomTotal(2);

    const makeBossScenario = (hp: 240 | 720) => {
      const list = buildActBalanceScenarios({
        actId: 0,
        route: 'prontera_woods',
        seed: 2026,
        squadLevel: 6,
        angelingHpOverride: hp,
        bossHpMultiplier: bossHpMult,
      });
      return list[list.length - 1];
    };

    const s720 = makeBossScenario(720);
    const s240 = makeBossScenario(240);

    setCurrentRoomIdx(1);
    setRoomProgress({ done: 0, total: iterations });
    const rep720 = await runHeadlessBatchChunked(s720, iterations, {
      baseSeedSalt: 'angeling_cmp_720',
      chunkSize: 5,
      onProgress: (done, total) => {
        if (!cancelRef.current) setRoomProgress({ done, total });
      },
      shouldCancel: () => cancelRef.current,
    });
    if (!rep720 || cancelRef.current) {
      setRunning(false);
      return;
    }

    setCurrentRoomIdx(2);
    setRoomProgress({ done: 0, total: iterations });
    const rep240 = await runHeadlessBatchChunked(s240, iterations, {
      baseSeedSalt: 'angeling_cmp_240',
      chunkSize: 5,
      onProgress: (done, total) => {
        if (!cancelRef.current) setRoomProgress({ done, total });
      },
      shouldCancel: () => cancelRef.current,
    });

    if (rep240 && !cancelRef.current) {
      setBossCompareSummary({ hp720: rep720, hp240: rep240 });
    }
    setRunning(false);
  };

  const handleExportJson = () => {
    const payload = {
      exportedAt: new Date().toISOString(),
      actId,
      route: activeRoute,
      squadLevel,
      iterations,
      angelingHpMode,
      bossHpMult,
      rooms: results.map(({ scenario, report }) => ({
        stageCode: scenario.stageCode ?? scenario.id,
        label: scenario.label,
        objective: scenario.objectiveName ?? scenario.objectiveId ?? 'total_elimination',
        winRatePct: report.winRatePct,
        avgDeaths: report.avgDeaths,
        avgDurationSec: report.avgDurationSec,
        durationStdDevSec: report.durationStdDevSec,
        avgRemainingPmPct: report.avgRemainingPmPct,
        avgStanceTransitions: report.avgStanceTransitions,
        topRules: report.topRules,
      })),
      angelingComparison: bossCompareSummary,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bastion-grid-balance-ato${actId}-${activeRoute}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const getStatusBadge = (winRatePct: number) => {
    if (winRatePct >= 85) {
      return {
        label: 'Fácil',
        cls: 'border-sky-500/50 bg-sky-950/55 text-sky-200',
      };
    }
    if (winRatePct >= 45) {
      return {
        label: 'Alvo',
        cls: 'border-emerald-500/50 bg-emerald-950/55 text-emerald-200',
      };
    }
    return {
      label: 'Difícil',
      cls: 'border-rose-500/50 bg-rose-950/55 text-rose-200',
    };
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#060b14]/88 p-4">
      <div className="flex max-h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-[#3a5a8f] bg-[#0e1729] text-[#e2e8f0] shadow-2xl">
        {/* Header */}
        <header className="flex items-center justify-between gap-4 border-b border-[#243b63] bg-[#13223c] px-5 py-3.5">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#f4cc6c]/55 bg-[#2a2414]">
              <FlaskConical className="h-5 w-5 text-[#f4cc6c]" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-base font-bold text-[#f8fafc] truncate">
                Laboratório Headless de Balanceamento (20 Hz)
              </h2>
              <p className="text-[11px] text-[#9fb8de] truncate">
                Varredura determinística dos Atos 0 e 1 sem renderização — validação de Budget, objetivos e chefes (Seção 8).
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#304d7c] bg-[#162745] text-[#cbd5e1] hover:bg-[#1e345c] transition cursor-pointer shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        {/* Controls */}
        <div className="flex flex-wrap items-center gap-3 border-b border-[#243b63] bg-[#101c33] px-5 py-3 text-xs">
          <div className="flex items-center gap-1 rounded-lg border border-[#2a4570] bg-[#0c1526] p-1">
            {([0, 1] as CampaignActId[]).map((id) => (
              <button
                key={id}
                type="button"
                disabled={running}
                onClick={() => setActId(id)}
                className={`rounded px-3 py-1 font-bold transition cursor-pointer ${
                  actId === id
                    ? 'bg-[#f4cc6c] text-[#0c1424]'
                    : 'text-[#9fb8de] hover:text-white'
                }`}
              >
                Ato {id}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1 rounded-lg border border-[#2a4570] bg-[#0c1526] p-1">
            <button
              type="button"
              disabled={running}
              onClick={() => setRouteChoice('A')}
              className={`rounded px-2.5 py-1 font-semibold transition cursor-pointer ${
                routeChoice === 'A'
                  ? 'bg-[#203c70] text-[#fde8a8]'
                  : 'text-[#9fb8de] hover:text-white'
              }`}
            >
              {actId === 0 ? 'Rota A · Bosque' : 'Rota A · Caverna'}
            </button>
            <button
              type="button"
              disabled={running}
              onClick={() => setRouteChoice('B')}
              className={`rounded px-2.5 py-1 font-semibold transition cursor-pointer ${
                routeChoice === 'B'
                  ? 'bg-[#203c70] text-[#fde8a8]'
                  : 'text-[#9fb8de] hover:text-white'
              }`}
            >
              {actId === 0 ? 'Rota B · Esgotos' : 'Rota B · Campos'}
            </button>
          </div>

          <label className="flex items-center gap-1.5 text-[11px] text-[#cbd5e1]">
            Nv Esquadrão
            <select
              value={squadLevel}
              disabled={running}
              onChange={(e) => setSquadLevel(Number(e.target.value))}
              className="rounded border border-[#304d7c] bg-[#0c1526] px-2 py-1 font-mono text-[11px] text-[#f4cc6c]"
            >
              {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((lv) => (
                <option key={lv} value={lv}>
                  Nv {lv}
                </option>
              ))}
            </select>
          </label>

          <label className="flex items-center gap-1.5 text-[11px] text-[#cbd5e1]">
            Lutas/sala
            <select
              value={iterations}
              disabled={running}
              onChange={(e) => setIterations(Number(e.target.value))}
              className="rounded border border-[#304d7c] bg-[#0c1526] px-2 py-1 font-mono text-[11px] text-[#f4cc6c]"
            >
              <option value={20}>20×</option>
              <option value={30}>30×</option>
              <option value={50}>50×</option>
              <option value={100}>100×</option>
            </select>
          </label>

          <label className="flex items-center gap-1.5 text-[11px] text-[#cbd5e1]">
            Angeling
            <select
              value={angelingHpMode}
              disabled={running}
              onChange={(e) => setAngelingHpMode(e.target.value as '720' | '240')}
              className="rounded border border-[#304d7c] bg-[#0c1526] px-2 py-1 font-mono text-[11px] text-[#f4cc6c]"
            >
              <option value="720">720 PV (Planilha)</option>
              <option value="240">240 PV (Guia)</option>
            </select>
          </label>

          <label className="flex items-center gap-1.5 text-[11px] text-[#cbd5e1]">
            PV Chefe
            <span className="font-mono text-[11px] tabular-nums text-[#f4cc6c] w-9">
              {bossHpMult.toFixed(1)}×
            </span>
            <input
              type="range"
              min={0.5}
              max={1.5}
              step={0.1}
              value={bossHpMult}
              disabled={running}
              onChange={(e) => setBossHpMult(Number(e.target.value))}
              className="w-20 accent-[#f4cc6c]"
            />
          </label>

          <div className="ml-auto flex items-center gap-2">
            {running ? (
              <button
                type="button"
                onClick={handleStop}
                className="flex items-center gap-1.5 rounded-lg border border-rose-500/60 bg-rose-950/60 px-3.5 py-1.5 font-bold text-rose-200 hover:bg-rose-900/70 transition cursor-pointer"
              >
                <Square className="h-3.5 w-3.5 fill-current" />
                Parar ({currentRoomIdx}/{currentRoomTotal} · {roomProgress.done}/{roomProgress.total})
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={handleCompareAngeling}
                  title="Compara Angeling 720 PV (Planilha atual) vs 240 PV (Guia) — Pendência p. 21"
                  className="flex items-center gap-1.5 rounded-lg border border-[#3a5a8f] bg-[#162745] px-3 py-1.5 font-semibold text-[#cfe1fa] hover:bg-[#1e345c] transition cursor-pointer"
                >
                  <Scale className="h-3.5 w-3.5 text-[#f4cc6c]" />
                  240 vs 720 PV
                </button>
                <button
                  type="button"
                  onClick={handleRunSweep}
                  className="flex items-center gap-1.5 rounded-lg bg-[#f4cc6c] px-4 py-1.5 font-bold text-[#0c1424] hover:bg-[#fae09e] transition cursor-pointer"
                >
                  <Play className="h-3.5 w-3.5 fill-current" />
                  Simular Ato {actId}
                </button>
                {results.length > 0 && (
                  <button
                    type="button"
                    onClick={handleExportJson}
                    className="flex items-center gap-1.5 rounded-lg border border-emerald-500/50 bg-emerald-950/45 px-3 py-1.5 font-semibold text-emerald-200 hover:bg-emerald-900/55 transition cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" />
                    JSON
                  </button>
                )}
              </>
            )}
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {bossCompareSummary?.hp720 && bossCompareSummary?.hp240 && (
            <div className="rounded-xl border border-[#f4cc6c]/45 bg-[#152038] p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <h3 className="flex items-center gap-2 text-sm font-bold text-[#f4cc6c]">
                  <Scale className="h-4 w-4" />
                  Comparação Canônica · Angeling (Pendência p. 21) — Esquadrão Nv 6
                </h3>
                <span className="font-mono text-[10px] text-[#9fb8de]">
                  {iterations} combates por variante
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs font-mono tabular-nums">
                {[
                  { title: 'Planilha atual (720 PV)', rep: bossCompareSummary.hp720 },
                  { title: 'Guia da Run (240 PV)', rep: bossCompareSummary.hp240 },
                ].map(({ title, rep }) => (
                  <div
                    key={title}
                    className="rounded-lg border border-[#2a4570] bg-[#0e1729] p-3 space-y-1.5"
                  >
                    <div className="flex items-center justify-between font-sans font-bold text-[#f1f5f9]">
                      <span>{title}</span>
                      <span className="text-emerald-300 tabular-nums">
                        Vitória {rep.winRatePct.toFixed(1)}%
                      </span>
                    </div>
                    <div className="flex h-2 w-full overflow-hidden rounded-full bg-[#070c16]">
                      <div className="h-full bg-emerald-400" style={{ width: `${rep.winRatePct}%` }} />
                      <div className="h-full bg-rose-500" style={{ width: `${rep.lossRatePct}%` }} />
                      <div className="h-full bg-amber-400" style={{ width: `${rep.timeoutRatePct}%` }} />
                    </div>
                    <div className="flex flex-wrap justify-between gap-2 text-[11px] text-[#9fb8de]">
                      <span>Baixas: {rep.avgDeaths.toFixed(2)}</span>
                      <span>
                        Duração: {rep.avgDurationSec.toFixed(1)}s ±{rep.durationStdDevSec.toFixed(1)}
                      </span>
                      <span>PM rest.: {rep.avgRemainingPmPct.toFixed(0)}%</span>
                      <span>Trans.: {rep.avgStanceTransitions.toFixed(1)}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {results.length === 0 && !running && !bossCompareSummary && (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#2f4b78] bg-[#101c33]/60 py-14 text-center px-6">
              <FlaskConical className="h-9 w-9 text-[#f4cc6c]/70 mb-3" />
              <p className="text-sm font-bold text-[#f1f5f9]">
                Pronto para varredura determinística do Ato {actId}
              </p>
              <p className="mt-1 max-w-lg text-xs text-[#8fa9d1] leading-relaxed">
                Clique em <strong className="text-[#f4cc6c]">Simular Ato {actId}</strong> para medir taxa de vitória, baixas médias, duração ± desvio, PM restante, transições de postura e top regras em cada sala, ou use <strong className="text-[#cfe1fa]">240 vs 720 PV</strong> para comparar a ficha do Angeling.
              </p>
            </div>
          )}

          {results.length > 0 && (
            <div className="overflow-x-auto rounded-xl border border-[#243b63] bg-[#111d34]">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#243b63] bg-[#152542] text-[10px] uppercase tracking-wider text-[#9fb8de]">
                  <tr>
                    <th className="px-3 py-2.5">Sala</th>
                    <th className="px-3 py-2.5">Objetivo</th>
                    <th className="px-3 py-2.5 text-right">Vitória</th>
                    <th className="px-3 py-2.5 text-right">Baixas</th>
                    <th className="px-3 py-2.5 text-right">Duração ± σ</th>
                    <th className="px-3 py-2.5 text-right">PM rest.</th>
                    <th className="px-3 py-2.5 text-right">Trans./luta</th>
                    <th className="px-3 py-2.5">Regra principal</th>
                    <th className="px-3 py-2.5 text-center">Leitura</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1d3154] font-mono tabular-nums">
                  {results.map(({ scenario, report }) => {
                    const badge = getStatusBadge(report.winRatePct);
                    const topRule = report.topRules[0];
                    return (
                      <tr key={scenario.id} className="hover:bg-[#172847]/65 transition">
                        <td className="px-3 py-2.5 font-sans">
                          <div className="font-bold text-[#f1f5f9]">{scenario.label}</div>
                          <div className="text-[10px] text-[#8fa9d1]">
                            {scenario.stageCode ?? scenario.subtitle ?? '-'}
                          </div>
                        </td>
                        <td className="px-3 py-2.5 font-sans text-[11px] text-[#cfe1fa]">
                          {scenario.objectiveName ?? 'Eliminação Total'}
                        </td>
                        <td className="px-3 py-2.5 text-right font-bold text-emerald-300">
                          {report.winRatePct.toFixed(1)}%
                        </td>
                        <td className="px-3 py-2.5 text-right text-[#f1f5f9]">
                          {report.avgDeaths.toFixed(2)}
                        </td>
                        <td className="px-3 py-2.5 text-right text-[#cbd5e1]">
                          {report.avgDurationSec.toFixed(1)}s ±{report.durationStdDevSec.toFixed(1)}
                        </td>
                        <td className="px-3 py-2.5 text-right text-sky-300">
                          {report.avgRemainingPmPct.toFixed(0)}%
                        </td>
                        <td className="px-3 py-2.5 text-right text-[#f4cc6c]">
                          {report.avgStanceTransitions.toFixed(1)}
                        </td>
                        <td
                          className="px-3 py-2.5 font-sans text-[10px] text-[#9fb8de] max-w-[210px] truncate"
                          title={topRule?.label ?? ''}
                        >
                          {topRule ? `${topRule.stanceName}: ${topRule.label}` : '—'}
                        </td>
                        <td className="px-3 py-2.5 text-center font-sans">
                          <span
                            className={`inline-block rounded border px-2 py-0.5 text-[10px] font-bold ${badge.cls}`}
                          >
                            {badge.label}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          <p className="text-[11px] text-[#7f97be] italic">
            Nota (Seção 8): a simulação mede matemática, não sensação — use os resultados como bússola de balanceamento.
          </p>
        </div>
      </div>
    </div>
  );
};
