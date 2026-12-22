import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  CloudUpload,
  Image as ImageIcon,
  Loader2,
  Music,
  RefreshCw,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import {
  AssetServerStatus,
  collectPendingLocalAssets,
  fetchAssetServerStatus,
  publishLocalAssetsToServer,
  PublishProgressUpdate,
  PublishRunSummary,
} from '../game/assetServerPublisher';
import { useSoundStore } from '../game/soundStore';
import { useSpriteStoreVersion } from '../game/spriteStore';

interface PublishAssetsModalProps {
  open: boolean;
  onClose: () => void;
  onPublished?: (summary: PublishRunSummary) => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const PublishAssetsModal: React.FC<PublishAssetsModalProps> = ({
  open,
  onClose,
  onPublished,
}) => {
  const spriteVersion = useSpriteStoreVersion();
  const { version: soundVersion } = useSoundStore();

  const [serverStatus, setServerStatus] = useState<AssetServerStatus | null>(null);
  const [loadingStatus, setLoadingStatus] = useState<boolean>(false);

  const [includeSprites, setIncludeSprites] = useState<boolean>(true);
  const [includeSounds, setIncludeSounds] = useState<boolean>(true);
  const [includeCalibrations, setIncludeCalibrations] = useState<boolean>(true);

  const [showSpritesList, setShowSpritesList] = useState<boolean>(false);
  const [showSoundsList, setShowSoundsList] = useState<boolean>(false);

  const [publishing, setPublishing] = useState<boolean>(false);
  const [progress, setProgress] = useState<PublishProgressUpdate | null>(null);
  const [runSummary, setRunSummary] = useState<PublishRunSummary | null>(null);

  const snapshot = useMemo(
    () => collectPendingLocalAssets(),
    [spriteVersion, soundVersion, open],
  );

  const loadStatus = async () => {
    setLoadingStatus(true);
    const status = await fetchAssetServerStatus();
    setServerStatus(status);
    setLoadingStatus(false);
  };

  useEffect(() => {
    if (!open) return;
    setRunSummary(null);
    setProgress(null);
    setIncludeSprites(true);
    setIncludeSounds(true);
    setIncludeCalibrations(true);
    void loadStatus();
  }, [open]);

  if (!open) return null;

  const selectedSpritesCount = includeSprites ? snapshot.sprites.length : 0;
  const selectedSoundsCount = includeSounds ? snapshot.sounds.length : 0;
  const selectedCalibrationsCount =
    includeCalibrations && snapshot.hasAnyCalibrationChanges ? 1 : 0;
  const totalSelectedSteps =
    selectedSpritesCount + selectedSoundsCount + selectedCalibrationsCount;
  const totalSelectedBytes =
    (includeSprites ? snapshot.spritesTotalBytes : 0) +
    (includeSounds ? snapshot.soundsTotalBytes : 0);

  const canPublish =
    !publishing &&
    Boolean(serverStatus?.writable) &&
    totalSelectedSteps > 0;

  const progressPct =
    progress && progress.total > 0
      ? Math.min(100, Math.round((progress.completed / progress.total) * 100))
      : 0;

  const handlePublish = async () => {
    if (!canPublish) return;
    setPublishing(true);
    setRunSummary(null);
    setProgress({
      completed: 0,
      total: totalSelectedSteps,
      currentLabel: 'Preparando envio...',
      currentKind: 'sprite',
    });

    const summary = await publishLocalAssetsToServer(
      {
        includeSprites,
        includeSounds,
        includeCalibrations,
      },
      (update) => {
        setProgress(update);
      },
    );

    setPublishing(false);
    setRunSummary(summary);
    onPublished?.(summary);
    void loadStatus();
  };

  const handleBackdropClick = () => {
    if (publishing) return;
    onClose();
  };

  return (
    <div
      className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-[#060c18]/85 p-4"
      onClick={handleBackdropClick}
    >
      <div
        className="ro-window w-full max-w-2xl rounded-2xl border border-[#3a5c91] bg-[#0c1629] text-[#e6f0ff] shadow-2xl overflow-hidden flex flex-col max-h-[86vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="flex items-start justify-between gap-4 border-b border-[#284068] px-5 py-4">
          <div className="space-y-1 min-w-0">
            <h3 className="font-display text-base font-bold text-[#fff5d6]">
              Publicar Arquivos Locais no Servidor
            </h3>
            <p className="text-xs text-[#9cb8de] leading-relaxed">
              Grava seus sprites, áudios e calibrações do navegador diretamente em{' '}
              <code className="font-mono text-[#f4cc6c]">public/sprites/</code> e{' '}
              <code className="font-mono text-[#f4cc6c]">public/sounds/</code>, removendo a cópia local após confirmação.
            </p>
          </div>
          <button
            type="button"
            disabled={publishing}
            onClick={onClose}
            aria-label="Fechar janela de publicação"
            className="rounded-lg border border-[#33507f] bg-[#13223c] p-1.5 text-[#a8c2e6] hover:text-white disabled:opacity-40 transition cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="px-5 py-4 space-y-4 overflow-y-auto tactical-scroll">
          {/* Server Status Row */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#21375c] pb-3 text-xs">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 font-mono tabular-nums text-[#9db8dd]">
              {loadingStatus && !serverStatus ? (
                <span className="flex items-center gap-1.5 text-sky-300">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Verificando servidor...
                </span>
              ) : serverStatus?.writable ? (
                <>
                  <span className="text-emerald-300 font-semibold">
                    Servidor pronto para gravação
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    Já publicados: {serverStatus.publicSpritesCount} sprite(s) e{' '}
                    {serverStatus.publicSoundsCount} som(ns)
                  </span>
                </>
              ) : (
                <span className="flex items-center gap-1.5 text-amber-300 font-semibold">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  {serverStatus?.error ||
                    'Este ambiente está em modo somente leitura. Abra no modo de desenvolvimento do AI Studio para gravar no projeto.'}
                </span>
              )}
            </div>
            <button
              type="button"
              disabled={loadingStatus || publishing}
              onClick={() => void loadStatus()}
              className="flex items-center gap-1 text-[11px] font-semibold text-[#9ab8e0] hover:text-white disabled:opacity-40 transition cursor-pointer whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`w-3 h-3 ${loadingStatus ? 'animate-spin' : ''}`} />
              Atualizar
            </button>
          </div>

          {/* Pending Categories Selection */}
          {snapshot.totalPendingItems === 0 && !runSummary ? (
            <div className="rounded-xl border border-emerald-500/35 bg-emerald-950/20 px-4 py-6 text-center space-y-2">
              <CheckCircle2 className="w-7 h-7 text-emerald-400 mx-auto" />
              <div className="text-sm font-semibold text-emerald-200">
                Tudo já está sincronizado no servidor
              </div>
              <p className="text-xs text-[#a5c1e5] max-w-md mx-auto">
                Não há sprites, áudios ou calibrações pendentes no armazenamento local deste navegador.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {/* Sprites Category Row */}
              <div className="rounded-xl border border-[#2a4570] bg-[#101e36] overflow-hidden">
                <div className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                  <label className="flex items-center gap-2.5 cursor-pointer min-w-0 flex-1">
                    <input
                      type="checkbox"
                      checked={includeSprites && snapshot.sprites.length > 0}
                      disabled={publishing || snapshot.sprites.length === 0}
                      onChange={(e) => setIncludeSprites(e.target.checked)}
                      className="h-4 w-4 rounded accent-[#f4cc6c] cursor-pointer"
                    />
                    <ImageIcon className="w-4 h-4 text-sky-300 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-[#f0f6ff]">
                        Sprites salvos no navegador
                      </div>
                      <div className="text-[11px] font-mono tabular-nums text-[#8eabcf]">
                        {snapshot.sprites.length} arquivo(s) ·{' '}
                        {formatBytes(snapshot.spritesTotalBytes)} · destino{' '}
                        <span className="text-[#f4cc6c]">public/sprites/</span>
                      </div>
                    </div>
                  </label>

                  {snapshot.sprites.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setShowSpritesList((prev) => !prev)}
                      className="flex items-center gap-1 text-[11px] font-semibold text-[#9ab8e0] hover:text-white transition cursor-pointer whitespace-nowrap shrink-0"
                    >
                      {showSpritesList ? (
                        <>
                          Ocultar
                          <ChevronDown className="w-3.5 h-3.5" />
                        </>
                      ) : (
                        <>
                          Ver lista
                          <ChevronRight className="w-3.5 h-3.5" />
                        </>
                      )}
                    </button>
                  )}
                </div>

                {showSpritesList && snapshot.sprites.length > 0 && (
                  <div className="border-t border-[#22395e] bg-[#0b1526] max-h-40 overflow-y-auto tactical-scroll divide-y divide-[#1a2d4c]">
                    {snapshot.sprites.map((item) => (
                      <div
                        key={item.key}
                        className="flex items-center justify-between gap-3 px-3.5 py-1.5 text-[11px]"
                      >
                        <span className="text-[#dce9fc] truncate">{item.name}</span>
                        <span className="font-mono tabular-nums text-[#8aa8ce] shrink-0">
                          {item.targetRelativePath} · {formatBytes(item.sizeBytes)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Sounds Category Row */}
              <div className="rounded-xl border border-[#2a4570] bg-[#101e36] overflow-hidden">
                <div className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                  <label className="flex items-center gap-2.5 cursor-pointer min-w-0 flex-1">
                    <input
                      type="checkbox"
                      checked={includeSounds && snapshot.sounds.length > 0}
                      disabled={publishing || snapshot.sounds.length === 0}
                      onChange={(e) => setIncludeSounds(e.target.checked)}
                      className="h-4 w-4 rounded accent-[#f4cc6c] cursor-pointer"
                    />
                    <Music className="w-4 h-4 text-emerald-300 shrink-0" />
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-[#f0f6ff]">
                        Sons e trilhas salvos no navegador
                      </div>
                      <div className="text-[11px] font-mono tabular-nums text-[#8eabcf]">
                        {snapshot.sounds.length} arquivo(s) ·{' '}
                        {formatBytes(snapshot.soundsTotalBytes)} · destino{' '}
                        <span className="text-[#f4cc6c]">public/sounds/</span>
                      </div>
                    </div>
                  </label>

                  {snapshot.sounds.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setShowSoundsList((prev) => !prev)}
                      className="flex items-center gap-1 text-[11px] font-semibold text-[#9ab8e0] hover:text-white transition cursor-pointer whitespace-nowrap shrink-0"
                    >
                      {showSoundsList ? (
                        <>
                          Ocultar
                          <ChevronDown className="w-3.5 h-3.5" />
                        </>
                      ) : (
                        <>
                          Ver lista
                          <ChevronRight className="w-3.5 h-3.5" />
                        </>
                      )}
                    </button>
                  )}
                </div>

                {showSoundsList && snapshot.sounds.length > 0 && (
                  <div className="border-t border-[#22395e] bg-[#0b1526] max-h-40 overflow-y-auto tactical-scroll divide-y divide-[#1a2d4c]">
                    {snapshot.sounds.map((item) => (
                      <div
                        key={item.key}
                        className="flex items-center justify-between gap-3 px-3.5 py-1.5 text-[11px]"
                      >
                        <span className="text-[#dce9fc] truncate">{item.name}</span>
                        <span className="font-mono tabular-nums text-[#8aa8ce] shrink-0">
                          {item.targetRelativePath} · {formatBytes(item.record.sizeBytes)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Calibrations Category Row */}
              <div className="rounded-xl border border-[#2a4570] bg-[#101e36] px-3.5 py-2.5">
                <label className="flex items-center gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeCalibrations && snapshot.hasAnyCalibrationChanges}
                    disabled={publishing || !snapshot.hasAnyCalibrationChanges}
                    onChange={(e) => setIncludeCalibrations(e.target.checked)}
                    className="h-4 w-4 rounded accent-[#f4cc6c] cursor-pointer"
                  />
                  <SlidersHorizontal className="w-4 h-4 text-[#f4cc6c] shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[#f0f6ff]">
                      Calibrações locais (âncoras, fatiador, inversões e volumes)
                    </div>
                    <div className="text-[11px] font-mono tabular-nums text-[#8eabcf]">
                      {snapshot.hasAnyCalibrationChanges ? (
                        <>
                          Âncoras de cabeça: {snapshot.spriteCalibrations.headOffsetKeys} ·
                          Fatiador: {snapshot.spriteCalibrations.monsterSlicerKeys} ·
                          Inversões de quadro: {snapshot.spriteCalibrations.frameFlipKeys} ·
                          Volumes/BGM: {snapshot.soundPrefs.hasChanges ? 'modificados' : 'padrão'}
                        </>
                      ) : (
                        'Nenhuma alteração local pendente'
                      )}
                    </div>
                  </div>
                </label>
              </div>
            </div>
          )}

          {/* Live Publishing Progress */}
          {publishing && progress && (
            <div className="rounded-xl border border-sky-400/45 bg-sky-950/30 p-3.5 space-y-2">
              <div className="flex items-center justify-between gap-3 text-xs">
                <span className="flex items-center gap-2 font-semibold text-sky-200 truncate">
                  <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                  <span className="truncate">Enviando: {progress.currentLabel}</span>
                </span>
                <span className="font-mono font-bold tabular-nums text-sky-200 shrink-0">
                  {progress.completed}/{progress.total} ({progressPct}%)
                </span>
              </div>
              <div className="h-2 w-full rounded-full bg-[#091224] border border-[#25406b] overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-sky-400 to-emerald-400 transition-all duration-150"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>
          )}

          {/* Completion Summary */}
          {runSummary && !publishing && (
            <div
              className={`rounded-xl border p-3.5 space-y-2.5 ${
                runSummary.failedCount === 0
                  ? 'border-emerald-500/45 bg-emerald-950/25'
                  : 'border-amber-500/45 bg-amber-950/25'
              }`}
            >
              <div className="flex items-center gap-2 text-xs font-bold">
                {runSummary.failedCount === 0 ? (
                  <>
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span className="text-emerald-200">
                      Publicação concluída com sucesso ({runSummary.succeededCount}/
                      {runSummary.totalAttempted})
                    </span>
                  </>
                ) : (
                  <>
                    <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0" />
                    <span className="text-amber-200">
                      Publicação parcial: {runSummary.succeededCount} enviado(s),{' '}
                      {runSummary.failedCount} com erro (mantidos localmente para retentativa)
                    </span>
                  </>
                )}
              </div>

              <div className="text-[11px] font-mono tabular-nums text-[#bdd3f0]">
                Sprites gravados: {runSummary.spritesPublished} · Sons gravados:{' '}
                {runSummary.soundsPublished} · Calibrações:{' '}
                {runSummary.calibrationsPublished ? 'atualizadas' : 'inalteradas'}
              </div>

              {runSummary.failedCount > 0 && (
                <div className="max-h-32 overflow-y-auto tactical-scroll rounded-lg border border-rose-500/35 bg-[#120b14] divide-y divide-rose-500/20 text-[11px]">
                  {runSummary.results
                    .filter((r) => !r.ok)
                    .map((r) => (
                      <div key={`${r.kind}:${r.key}`} className="px-2.5 py-1.5 text-rose-200">
                        <span className="font-semibold">{r.label}:</span>{' '}
                        {r.error || 'Falha no envio.'}
                      </div>
                    ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#284068] bg-[#0a1324] px-5 py-3.5">
          <div className="text-[11px] font-mono tabular-nums text-[#8eabcf]">
            {totalSelectedSteps > 0 ? (
              <>
                Selecionado: {totalSelectedSteps} item(ns)
                {totalSelectedBytes > 0 ? ` · ${formatBytes(totalSelectedBytes)}` : ''}
              </>
            ) : (
              'Nenhum item pendente selecionado'
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={publishing}
              onClick={onClose}
              className="rounded-lg border border-[#3a598b] bg-[#142544] px-3.5 py-2 text-xs font-semibold text-[#d3e3f8] hover:text-white disabled:opacity-40 transition cursor-pointer whitespace-nowrap shrink-0"
            >
              {runSummary && snapshot.totalPendingItems === 0 ? 'Concluir' : 'Fechar'}
            </button>
            {snapshot.totalPendingItems > 0 && (
              <button
                type="button"
                disabled={!canPublish}
                onClick={() => void handlePublish()}
                className="flex items-center gap-1.5 rounded-lg border border-emerald-400/60 bg-gradient-to-b from-emerald-600 to-emerald-700 px-4 py-2 text-xs font-bold text-white hover:brightness-110 disabled:opacity-45 transition cursor-pointer whitespace-nowrap shrink-0"
              >
                {publishing ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <CloudUpload className="w-3.5 h-3.5" />
                )}
                {publishing
                  ? 'Publicando...'
                  : runSummary && runSummary.failedCount > 0
                    ? `Tentar Novamente (${totalSelectedSteps})`
                    : `Publicar no Servidor (${totalSelectedSteps})`}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
