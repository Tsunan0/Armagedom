import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  CloudUpload,
  Copy,
  Download,
  FileSpreadsheet,
  FolderOpen,
  Music,
  Play,
  RotateCcw,
  Search,
  Square,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { collectPendingLocalAssets } from '../game/assetServerPublisher';
import { audioEngine } from '../game/audioEngine';
import {
  SOUND_CATALOG,
  SOUND_CATEGORY_META,
  SOUND_CATEGORY_ORDER,
  SoundCatalogEntry,
  SoundCategoryId,
} from '../game/soundCatalog';
import { soundManager, useSoundStore } from '../game/soundStore';
import { useSpriteStoreVersion } from '../game/spriteStore';
import { SoundCatalogKey } from '../game/types';
import { PublishAssetsModal } from './PublishAssetsModal';

function triggerDownload(filename: string, content: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const SoundsTab: React.FC = () => {
  const {
    getCustomSound,
    getSoundSource,
    hasCustomSound,
    getSoundVolume,
    setSoundVolume,
    masterSfxVolume,
    setMasterSfxVolume,
    masterBgmVolume,
    setMasterBgmVolume,
    bgmEnabled,
    setBgmEnabled,
    uploadLocalSound,
    uploadBatchFiles,
    removeLocalSound,
    clearAllLocalSounds,
    stats,
    version: soundStoreVersion,
  } = useSoundStore();
  const spriteStoreVersion = useSpriteStoreVersion();

  const [categoryFilter, setCategoryFilter] = useState<'all' | SoundCategoryId>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'custom' | 'original'>('all');
  const [search, setSearch] = useState<string>('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [dragOverKey, setDragOverKey] = useState<string | null>(null);
  const [batchDragActive, setBatchDragActive] = useState<boolean>(false);
  const [publishModalOpen, setPublishModalOpen] = useState<boolean>(false);
  const [previewingKey, setPreviewingKey] = useState<SoundCatalogKey | null>(() =>
    audioEngine.getPreviewingKey(),
  );
  const [confirmClearAll, setConfirmClearAll] = useState<boolean>(false);
  const [feedbackBanner, setFeedbackBanner] = useState<{
    kind: 'success' | 'info' | 'error';
    text: string;
  } | null>(null);

  const pendingServerCount = useMemo(
    () => collectPendingLocalAssets().totalPendingItems,
    [spriteStoreVersion, soundStoreVersion],
  );

  const batchInputRef = useRef<HTMLInputElement>(null);
  const packImportInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const unsub = audioEngine.subscribePreview(() => {
      setPreviewingKey(audioEngine.getPreviewingKey());
    });
    return () => {
      unsub();
      audioEngine.stopPreview();
    };
  }, []);

  const categoryCounts = useMemo(() => {
    const map: Record<SoundCategoryId, { total: number; custom: number }> = {
      combat_weapons: { total: 0, custom: 0 },
      magic_skills: { total: 0, custom: 0 },
      items_progression: { total: 0, custom: 0 },
      ui_turns: { total: 0, custom: 0 },
      bgm_menus: { total: 0, custom: 0 },
      bgm_arenas: { total: 0, custom: 0 },
    };
    for (const entry of SOUND_CATALOG) {
      map[entry.category].total += 1;
      if (hasCustomSound(entry.key)) {
        map[entry.category].custom += 1;
      }
    }
    return map;
  }, [hasCustomSound, stats.customCount]);

  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return SOUND_CATALOG.filter((entry) => {
      if (categoryFilter !== 'all' && entry.category !== categoryFilter) return false;
      const isCustom = hasCustomSound(entry.key);
      if (statusFilter === 'custom' && !isCustom) return false;
      if (statusFilter === 'original' && isCustom) return false;
      if (!q) return true;
      return (
        entry.name.toLowerCase().includes(q) ||
        entry.key.toLowerCase().includes(q) ||
        entry.whenItPlays.toLowerCase().includes(q) ||
        entry.expectedFilename.toLowerCase().includes(q) ||
        entry.aliases.some((a) => a.toLowerCase().includes(q))
      );
    });
  }, [categoryFilter, statusFilter, search, hasCustomSound, stats.customCount]);

  const handleSingleUpload = async (entry: SoundCatalogEntry, file?: File) => {
    if (!file) return;
    try {
      const rec = await uploadLocalSound(entry.key, file);
      setFeedbackBanner({
        kind: 'success',
        text: `Áudio personalizado aplicado em "${entry.name}" (${rec.fileName} · ${formatBytes(rec.sizeBytes)}).`,
      });
    } catch (err) {
      audioEngine.play('ui_error', { ignoreMute: true });
      setFeedbackBanner({
        kind: 'error',
        text:
          err instanceof Error
            ? err.message
            : `Não foi possível ler "${file.name}". Use MP3, WAV, OGG, WebM ou M4A.`,
      });
    }
  };

  const handleBatchFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const { matched, unmatched } = await uploadBatchFiles(files);
    if (matched.length === 0 && unmatched.length > 0) {
      audioEngine.play('ui_error', { ignoreMute: true });
      setFeedbackBanner({
        kind: 'error',
        text: `Nenhum arquivo casou automaticamente (${unmatched.slice(0, 4).join(', ')}). Nomeie pela chave do som (ex.: sword.mp3, skill_fire.wav, bgm_boss.mp3) ou arraste direto no card.`,
      });
      return;
    }
    const extra =
      unmatched.length > 0
        ? ` · ${unmatched.length} sem correspondência (${unmatched.slice(0, 3).join(', ')}${unmatched.length > 3 ? '...' : ''}).`
        : '.';
    setFeedbackBanner({
      kind: 'success',
      text: `${matched.length} som(ns) importado(s) em lote com sucesso${extra}`,
    });
  };

  const handleExportPack = () => {
    const json = soundManager.exportLocalPackJson();
    triggerDownload(
      `bastion_sons_pacote_${stats.customCount}.json`,
      json,
      'application/json;charset=utf-8',
    );
    setFeedbackBanner({
      kind: 'info',
      text: `Pacote JSON exportado com ${stats.customCount} som(ns) personalizado(s) e ajustes de volume.`,
    });
  };

  const handleImportPack = async (file?: File) => {
    if (!file) return;
    try {
      const text = await file.text();
      const imported = await soundManager.importLocalPackJson(text);
      setFeedbackBanner({
        kind: 'success',
        text: `Pacote restaurado: ${imported} áudio(s) personalizado(s) e volumes aplicados.`,
      });
    } catch (err) {
      audioEngine.play('ui_error', { ignoreMute: true });
      setFeedbackBanner({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Falha ao importar pacote JSON de sons.',
      });
    }
  };

  const handleExportChecklistCsv = () => {
    const csv = soundManager.exportChecklistCsv();
    triggerDownload(
      `bastion_catalogo_sons_${SOUND_CATALOG.length}.csv`,
      csv,
      'text/csv;charset=utf-8',
    );
    setFeedbackBanner({
      kind: 'info',
      text: `Checklist CSV exportado com todos os ${SOUND_CATALOG.length} momentos sonoros e nomes sugeridos.`,
    });
  };

  const handleCopyFilename = (entry: SoundCatalogEntry) => {
    void navigator.clipboard?.writeText(entry.expectedFilename);
    setCopiedKey(entry.key);
    window.setTimeout(() => {
      setCopiedKey((prev) => (prev === entry.key ? null : prev));
    }, 1500);
  };

  const handlePreview = (entry: SoundCatalogEntry) => {
    const res = audioEngine.previewSound(entry.key);
    if (!res.played && res.reason) {
      setFeedbackBanner({
        kind: 'info',
        text: res.reason,
      });
    }
  };

  const handleRestoreSingle = async (entry: SoundCatalogEntry) => {
    if (previewingKey === entry.key) {
      audioEngine.stopPreview();
    }
    await removeLocalSound(entry.key);
    setFeedbackBanner({
      kind: 'info',
      text: `"${entry.name}" restaurado para o ${entry.hasOriginalProcedural ? 'som original do jogo' : 'silêncio padrão'}.`,
    });
  };

  const handleClearAllConfirmed = async () => {
    audioEngine.stopPreview();
    await clearAllLocalSounds();
    setConfirmClearAll(false);
    setFeedbackBanner({
      kind: 'info',
      text: 'Todos os sons personalizados e volumes foram restaurados para o padrão original.',
    });
  };

  return (
    <div className="p-5 space-y-4 max-h-[78vh] overflow-y-auto tactical-scroll">
      {/* Header Summary & Master Controls */}
      <div className="ro-window rounded-xl p-4 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#2c4570] pb-3.5">
          <div className="space-y-1">
            <h2 className="font-display text-base font-bold text-[#fff4d4]">
              Personalização de Sons &amp; Trilhas Musicais
            </h2>
            <p className="text-xs text-[#b5cde8] max-w-2xl leading-relaxed">
              Substitua qualquer efeito de combate, magia elemental, item ou trilha de mapa por arquivos próprios (MP3, WAV, OGG, WebM ou M4A) ou mantenha o som original do jogo. Envie no navegador para testar e clique em Publicar no Servidor para gravar permanentemente em <code className="font-mono text-[#f4cc6c]">public/sounds/</code>.
            </p>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-[#9ab7dc] font-mono tabular-nums pt-0.5">
              <span>{stats.total} momentos mapeados</span>
              <span aria-hidden="true">·</span>
              <span className="text-emerald-300 font-semibold">
                {stats.customCount} ativo(s)
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Local: {stats.localCount} · Servidor: {stats.publicCount}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                SFX: {stats.sfxCustom}/{stats.sfxTotal}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Trilhas BGM: {stats.bgmCustom}/{stats.bgmTotal}
              </span>
              {stats.totalBytes > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>Tamanho: {formatBytes(stats.totalBytes)}</span>
                </>
              )}
            </div>
          </div>

          {/* Pack Export / Import / CSV / Publish / Clear Actions */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setPublishModalOpen(true)}
              className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold transition cursor-pointer whitespace-nowrap shrink-0 ${
                pendingServerCount > 0
                  ? 'border-emerald-400/70 bg-gradient-to-b from-emerald-600 to-emerald-700 text-white hover:brightness-110'
                  : 'border-emerald-400/40 bg-emerald-950/35 text-emerald-200 hover:bg-emerald-900/45'
              }`}
              title="Publicar todos os sons, sprites e calibrações salvos no navegador diretamente no servidor"
            >
              <CloudUpload className="w-3.5 h-3.5" />
              <span className="font-mono tabular-nums">
                {pendingServerCount > 0
                  ? `Publicar no Servidor (${pendingServerCount})`
                  : 'Publicar no Servidor'}
              </span>
            </button>
            <button
              type="button"
              onClick={handleExportPack}
              className="flex items-center gap-1.5 rounded-lg border border-[#4a6da6] bg-[#142544] px-3 py-1.5 text-xs font-semibold text-[#dce9fc] hover:border-[#f4cc6c] hover:text-white transition cursor-pointer whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5 text-[#f4cc6c]" />
              Exportar Pacote
            </button>
            <button
              type="button"
              onClick={() => packImportInputRef.current?.click()}
              className="flex items-center gap-1.5 rounded-lg border border-[#4a6da6] bg-[#142544] px-3 py-1.5 text-xs font-semibold text-[#dce9fc] hover:border-[#f4cc6c] hover:text-white transition cursor-pointer whitespace-nowrap shrink-0"
            >
              <FolderOpen className="w-3.5 h-3.5 text-sky-300" />
              Importar Pacote
            </button>
            <input
              ref={packImportInputRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={(e) => {
                void handleImportPack(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={handleExportChecklistCsv}
              className="flex items-center gap-1.5 rounded-lg border border-[#3a5787] bg-[#11203b] px-3 py-1.5 text-xs font-semibold text-[#c5d9f5] hover:border-[#f4cc6c] hover:text-white transition cursor-pointer whitespace-nowrap shrink-0"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-300" />
              Checklist CSV
            </button>

            {stats.customCount > 0 && !confirmClearAll && (
              <button
                type="button"
                onClick={() => setConfirmClearAll(true)}
                className="flex items-center gap-1.5 rounded-lg border border-rose-500/45 bg-rose-950/35 px-3 py-1.5 text-xs font-semibold text-rose-200 hover:border-rose-400 hover:bg-rose-900/45 transition cursor-pointer whitespace-nowrap shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Restaurar Todos
              </button>
            )}
            {confirmClearAll && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void handleClearAllConfirmed()}
                  className="rounded-lg border border-rose-400 bg-rose-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-rose-500 transition cursor-pointer whitespace-nowrap"
                >
                  Confirmar Reset
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClearAll(false)}
                  className="rounded-lg border border-[#45669c] bg-[#142544] px-2.5 py-1.5 text-xs font-semibold text-[#cfe0f8] hover:text-white transition cursor-pointer whitespace-nowrap"
                >
                  Cancelar
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Master Volume Controls + Batch Upload Drop Zone */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
          {/* Master Mixer */}
          <div className="lg:col-span-7 rounded-xl border border-[#2d4875] bg-[#0e1b33]/80 p-3.5 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="flex items-center gap-1.5 font-semibold text-[#e6f0ff]">
                    <Volume2 className="w-3.5 h-3.5 text-[#f4cc6c]" />
                    Volume Mestre SFX
                  </span>
                  <span className="font-mono text-[11px] font-bold text-[#f4cc6c] tabular-nums">
                    {Math.round(masterSfxVolume * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={150}
                  step={5}
                  value={Math.round(masterSfxVolume * 100)}
                  onChange={(e) => setMasterSfxVolume(Number(e.target.value) / 100)}
                  aria-label="Volume Mestre de Efeitos Sonoros"
                  className="w-full accent-[#f4cc6c] cursor-pointer"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="flex items-center gap-1.5 font-semibold text-[#e6f0ff]">
                    <Music className="w-3.5 h-3.5 text-sky-300" />
                    Volume Mestre Música (BGM)
                  </span>
                  <span className="font-mono text-[11px] font-bold text-sky-300 tabular-nums">
                    {Math.round(masterBgmVolume * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={150}
                  step={5}
                  value={Math.round(masterBgmVolume * 100)}
                  onChange={(e) => setMasterBgmVolume(Number(e.target.value) / 100)}
                  aria-label="Volume Mestre de Trilhas Musicais"
                  className="w-full accent-sky-400 cursor-pointer"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#233a60] pt-2.5 text-xs">
              <span className="text-[#9cb8de]">
                Trilhas musicais só tocam nos mapas/menus em que você enviar áudio.
              </span>
              <button
                type="button"
                onClick={() => setBgmEnabled(!bgmEnabled)}
                className={`flex items-center gap-1.5 rounded-lg border px-3 py-1 text-xs font-semibold transition cursor-pointer whitespace-nowrap shrink-0 ${
                  bgmEnabled
                    ? 'border-sky-400/60 bg-sky-500/15 text-sky-200 hover:bg-sky-500/25'
                    : 'border-[#3e5b8c] bg-[#111f38] text-[#9ab4d6] hover:text-white'
                }`}
              >
                {bgmEnabled ? (
                  <Music className="w-3.5 h-3.5" />
                ) : (
                  <VolumeX className="w-3.5 h-3.5" />
                )}
                {bgmEnabled ? 'Trilhas BGM Ativas' : 'Trilhas BGM Pausadas'}
              </button>
            </div>
          </div>

          {/* Batch Upload Drop Zone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setBatchDragActive(true);
            }}
            onDragLeave={() => setBatchDragActive(false)}
            onDrop={(e) => {
              e.preventDefault();
              setBatchDragActive(false);
              void handleBatchFiles(e.dataTransfer.files);
            }}
            onClick={() => batchInputRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                batchInputRef.current?.click();
              }
            }}
            className={`lg:col-span-5 flex flex-col justify-center rounded-xl border-2 border-dashed p-3.5 transition cursor-pointer ${
              batchDragActive
                ? 'border-[#f4cc6c] bg-[#243e6e]/65'
                : 'border-[#3d6099] bg-[#0e1b33]/70 hover:border-[#f4cc6c]/75 hover:bg-[#15284a]/75'
            }`}
          >
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[#4a6fa8] bg-[#162a4d] text-[#f4cc6c]">
                <Upload className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold text-[#fff4d4]">
                  Upload em Lote (Arraste ou Clique)
                </div>
                <p className="text-[11px] text-[#9eb9de] leading-snug mt-0.5">
                  Envie vários arquivos de uma vez. O casamento é automático pelo nome (ex.:{' '}
                  <span className="font-mono text-[#e0edff]">sword.mp3</span>,{' '}
                  <span className="font-mono text-[#e0edff]">skill_fire.wav</span>,{' '}
                  <span className="font-mono text-[#e0edff]">bgm_boss.ogg</span>).
                </p>
              </div>
            </div>
            <input
              ref={batchInputRef}
              type="file"
              multiple
              accept="audio/*,.mp3,.wav,.ogg,.webm,.m4a"
              className="hidden"
              onChange={(e) => {
                void handleBatchFiles(e.target.files);
                e.target.value = '';
              }}
            />
          </div>
        </div>
      </div>

      {/* Feedback Banner */}
      {feedbackBanner && (
        <div
          className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
            feedbackBanner.kind === 'success'
              ? 'border-emerald-400/50 bg-emerald-950/45 text-emerald-100'
              : feedbackBanner.kind === 'error'
                ? 'border-rose-400/50 bg-rose-950/45 text-rose-100'
                : 'border-sky-400/45 bg-sky-950/45 text-sky-100'
          }`}
        >
          <span>{feedbackBanner.text}</span>
          <button
            type="button"
            onClick={() => setFeedbackBanner(null)}
            className="text-current opacity-75 hover:opacity-100 font-bold px-1.5 cursor-pointer"
          >
            Fechar
          </button>
        </div>
      )}

      {/* Search, Category Filter & Status Filter */}
      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Category Segmented Tabs */}
          <div className="flex flex-wrap items-center gap-1 rounded-xl border border-[#355382] bg-[#0c182e]/90 p-1 text-xs">
            <button
              type="button"
              onClick={() => setCategoryFilter('all')}
              className={`rounded-lg px-2.5 py-1.5 font-semibold transition cursor-pointer whitespace-nowrap shrink-0 ${
                categoryFilter === 'all'
                  ? 'ro-btn-gold'
                  : 'text-[#bed4f4] hover:text-white'
              }`}
            >
              Todos ({SOUND_CATALOG.length})
            </button>
            {SOUND_CATEGORY_ORDER.map((catId) => {
              const meta = SOUND_CATEGORY_META[catId];
              const counts = categoryCounts[catId];
              const active = categoryFilter === catId;
              return (
                <button
                  key={catId}
                  type="button"
                  onClick={() => setCategoryFilter(catId)}
                  className={`rounded-lg px-2.5 py-1.5 font-semibold transition cursor-pointer whitespace-nowrap shrink-0 ${
                    active ? 'ro-btn-gold' : 'text-[#bed4f4] hover:text-white'
                  }`}
                >
                  {meta.shortLabel}{' '}
                  <span
                    className={`font-mono text-[10px] tabular-nums ${
                      active ? 'text-[#2b1c03]' : 'text-[#8eaad0]'
                    }`}
                  >
                    ({counts.custom}/{counts.total})
                  </span>
                </button>
              );
            })}
          </div>

          {/* Search & Status Filter */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[#8ba7cf]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar som, magia ou mapa..."
                className="w-56 rounded-lg border border-[#3a598c] bg-[#0c182e] pl-8 pr-3 py-1.5 text-xs text-[#edf5ff] placeholder:text-[#7c98be] focus:border-[#f4cc6c] focus:outline-none"
              />
            </div>

            <div className="flex rounded-lg border border-[#355382] bg-[#0c182e] p-0.5 text-xs">
              {(
                [
                  ['all', 'Todos'],
                  ['custom', 'Personalizados'],
                  ['original', 'Originais'],
                ] as const
              ).map(([st, label]) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`rounded-md px-2.5 py-1 font-semibold transition cursor-pointer whitespace-nowrap ${
                    statusFilter === st
                      ? 'bg-[#223e70] text-[#fff3cf]'
                      : 'text-[#9fb9dd] hover:text-white'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {categoryFilter !== 'all' && (
          <p className="text-xs text-[#9eb9de]">
            <strong className="text-[#f4cc6c]">
              {SOUND_CATEGORY_META[categoryFilter].label}:
            </strong>{' '}
            {SOUND_CATEGORY_META[categoryFilter].description}
          </p>
        )}
      </div>

      {/* Sound Cards Grid */}
      {filteredEntries.length === 0 ? (
        <div className="ro-window rounded-xl p-8 text-center space-y-2">
          <div className="font-display text-sm font-bold text-[#e8f1ff]">
            Nenhum momento sonoro encontrado com este filtro
          </div>
          <p className="text-xs text-[#99b5da]">
            Limpe a busca ou altere a categoria para visualizar todos os {SOUND_CATALOG.length} eventos.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {filteredEntries.map((entry) => {
            const custom = getCustomSound(entry.key);
            const soundSource = getSoundSource(entry.key);
            const isCustom = Boolean(custom);
            const vol = getSoundVolume(entry.key);
            const volPct = Math.round(vol * 100);
            const isPlaying = previewingKey === entry.key;
            const isDragOver = dragOverKey === entry.key;
            const catMeta = SOUND_CATEGORY_META[entry.category];
            const canPreview = isCustom || entry.hasOriginalProcedural;

            return (
              <div
                key={entry.key}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOverKey(entry.key);
                }}
                onDragLeave={() =>
                  setDragOverKey((prev) => (prev === entry.key ? null : prev))
                }
                onDrop={(e) => {
                  e.preventDefault();
                  setDragOverKey(null);
                  const file = e.dataTransfer.files?.[0];
                  void handleSingleUpload(entry, file);
                }}
                className={`rounded-xl border p-3.5 flex flex-col justify-between gap-3 transition ${
                  isDragOver
                    ? 'border-[#f4cc6c] bg-[#1e3766]'
                    : soundSource === 'public'
                      ? 'border-sky-400/50 bg-[#10223d]/92'
                      : soundSource === 'local'
                        ? 'border-emerald-400/50 bg-[#10243d]/92'
                        : 'border-[#2f4b7a] bg-[#0e1c36]/90 hover:border-[#496ea8]'
                }`}
              >
                {/* Top: Title, Unboxed Metadata & Description */}
                <div className="space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-sm font-bold text-[#fff7e2] leading-snug">
                      {entry.name}
                    </h3>
                    <button
                      type="button"
                      onClick={() => handleCopyFilename(entry)}
                      title={`Copiar nome sugerido: ${entry.expectedFilename}`}
                      className="flex items-center gap-1 rounded-md border border-[#34507e] bg-[#122342] px-1.5 py-0.5 font-mono text-[10px] text-[#a7c2e6] hover:border-[#f4cc6c] hover:text-white transition cursor-pointer shrink-0"
                    >
                      {copiedKey === entry.key ? (
                        <Check className="w-3 h-3 text-emerald-300" />
                      ) : (
                        <Copy className="w-3 h-3" />
                      )}
                      {entry.expectedFilename}
                    </button>
                  </div>

                  {/* Clean Zero-Pill Metadata Line */}
                  <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-[#93b0d6]">
                    <span>{catMeta.shortLabel}</span>
                    <span aria-hidden="true">·</span>
                    <span>{entry.kind === 'bgm' ? 'Música em loop' : 'Efeito SFX'}</span>
                    <span aria-hidden="true">·</span>
                    <span
                      className={
                        soundSource === 'public'
                          ? 'text-sky-300 font-semibold'
                          : soundSource === 'local'
                            ? 'text-emerald-300 font-semibold'
                            : entry.hasOriginalProcedural
                              ? 'text-[#f4cc6c]'
                              : 'text-[#8ba6ca]'
                      }
                    >
                      {soundSource === 'public'
                        ? 'Servidor (público)'
                        : soundSource === 'local'
                          ? 'Local (navegador)'
                          : entry.hasOriginalProcedural
                            ? 'Original'
                            : 'Silêncio padrão'}
                    </span>
                  </div>

                  <p className="text-[11px] text-[#bcd2ee] leading-relaxed">
                    {entry.whenItPlays}
                  </p>

                  {custom && (
                    <div className="truncate font-mono text-[10px] text-emerald-200/90 tabular-nums">
                      Arquivo: {custom.fileName} · {formatBytes(custom.sizeBytes)}
                    </div>
                  )}
                </div>

                {/* Middle: Per-Sound Volume Slider */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-[#9cb8de]">Volume individual</span>
                    <span className="font-mono font-bold text-[#e7f1ff] tabular-nums">
                      {volPct}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={150}
                    step={5}
                    value={volPct}
                    onChange={(e) =>
                      setSoundVolume(entry.key, Number(e.target.value) / 100)
                    }
                    aria-label={`Volume de ${entry.name}`}
                    className={`w-full cursor-pointer ${
                      entry.kind === 'bgm' ? 'accent-sky-400' : 'accent-[#f4cc6c]'
                    }`}
                  />
                </div>

                {/* Bottom: Action Controls (Play/Stop, Upload, Restore) */}
                <div className="flex items-center gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={() => handlePreview(entry)}
                    disabled={!canPreview}
                    title={
                      canPreview
                        ? isPlaying
                          ? 'Parar prévia'
                          : 'Ouvir prévia'
                        : 'Envie um arquivo de áudio para ouvir esta trilha'
                    }
                    className={`flex items-center justify-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold transition whitespace-nowrap shrink-0 ${
                      !canPreview
                        ? 'border-[#273d63] bg-[#0c162b] text-[#5e789c] cursor-not-allowed'
                        : isPlaying
                          ? 'border-sky-300 bg-sky-500/25 text-sky-100 cursor-pointer'
                          : 'border-[#4a6ea8] bg-[#162b4f] text-[#e8f2ff] hover:border-[#f4cc6c] hover:text-white cursor-pointer'
                    }`}
                  >
                    {isPlaying ? (
                      <>
                        <Square className="w-3.5 h-3.5 fill-current" />
                        Parar
                      </>
                    ) : (
                      <>
                        <Play className="w-3.5 h-3.5 fill-current" />
                        Ouvir
                      </>
                    )}
                  </button>

                  <label className="flex-1 flex items-center justify-center gap-1.5 rounded-lg border border-[#4a6ea8] bg-[#142544] px-3 py-1.5 text-xs font-semibold text-[#dceaff] hover:border-[#f4cc6c] hover:text-white transition cursor-pointer whitespace-nowrap">
                    <Upload className="w-3.5 h-3.5 text-[#f4cc6c]" />
                    {isCustom ? 'Trocar áudio' : 'Enviar áudio'}
                    <input
                      type="file"
                      accept="audio/*,.mp3,.wav,.ogg,.webm,.m4a"
                      className="hidden"
                      onChange={(e) => {
                        void handleSingleUpload(entry, e.target.files?.[0]);
                        e.target.value = '';
                      }}
                    />
                  </label>

                  {(isCustom || volPct !== 100) && (
                    <button
                      type="button"
                      onClick={() => void handleRestoreSingle(entry)}
                      title="Restaurar som e volume originais"
                      className="flex items-center justify-center gap-1 rounded-lg border border-amber-400/45 bg-amber-950/35 px-2.5 py-1.5 text-xs font-semibold text-amber-200 hover:border-amber-300 hover:bg-amber-900/45 transition cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Original
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <PublishAssetsModal
        open={publishModalOpen}
        onClose={() => setPublishModalOpen(false)}
        onPublished={(summary) => {
          if (summary.succeededCount > 0) {
            setFeedbackBanner({
              kind: summary.failedCount === 0 ? 'success' : 'info',
              text:
                summary.failedCount === 0
                  ? `Publicado no servidor: ${summary.spritesPublished} sprite(s), ${summary.soundsPublished} som(ns)${summary.calibrationsPublished ? ' e calibrações' : ''}. Cópias locais limpas.`
                  : `Publicação parcial: ${summary.succeededCount} enviado(s) e ${summary.failedCount} mantido(s) localmente.`,
            });
          }
        }}
      />
    </div>
  );
};
