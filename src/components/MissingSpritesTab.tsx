import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Box,
  Check,
  CloudUpload,
  Copy,
  Download,
  FlipHorizontal2,
  FolderOpen,
  Gauge,
  ImagePlus,
  Layers,
  Play,
  RefreshCw,
  RotateCw,
  Save,
  Scissors,
  Search,
  Sparkles,
  Trash2,
  Undo2,
  Upload,
  X,
} from 'lucide-react';
import {
  getFullSpriteCatalog,
  getHeroBodySpriteKey,
  getHeroHeadAtlasKey,
  getHeroHeadSpriteKey,
  getMonsterSpriteKey,
  HERO_HEAD_STYLES,
  SPRITE_CATEGORY_META,
  SPRITE_CATEGORY_ORDER,
  SpriteCatalogEntry,
  SpriteCategoryId,
} from '../game/spriteCatalog';
import {
  AnalyzedSpriteSheet,
  analyzeHeadAtlasUrl,
  analyzeMonsterSheetPreview,
  CAMERA_DIR8_ORDER,
  CameraDir8,
  cameraDir8ToResolved,
  DEFAULT_MONSTER_SLICER_CONFIG,
  getSpriteSheetClip,
  MonsterSheetSlicerConfig,
  SpriteAnimState,
} from '../game/spriteSheetAnalyzer';
import { collectPendingLocalAssets } from '../game/assetServerPublisher';
import { useSoundStore } from '../game/soundStore';
import {
  DEFAULT_HEAD_OFFSET,
  HeadAnchorOffset,
  SPRITE_ANIM_SPEED_OPTIONS,
  spriteManager,
  useSpriteStore,
} from '../game/spriteStore';
import { MonsterSheetSlicerPanel } from './MonsterSheetSlicerPanel';
import { PublishAssetsModal } from './PublishAssetsModal';
import { CroppedSpriteCanvas, useAnalyzedSpriteSheet } from './SpriteVisuals';
import { StudioFrameSequenceStrip } from './StudioFrameSequenceStrip';

/** Redução de 50% na velocidade de transição dos sprites dentro da aba "Sprites em falta" */
const MISSING_SPRITES_TRANSITION_FACTOR = 0.5;

interface MissingSpritesTabProps {
  initialSearch?: string;
}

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

export const MissingSpritesTab: React.FC<MissingSpritesTabProps> = ({
  initialSearch = '',
}) => {
  const {
    resolve,
    getHeadOffset,
    getSavedHeadOffsetExact,
    getHeadAnimationOffsets,
    setHeadOffset,
    setHeadOffsetAllDirections,
    resetHeadOffset,
    hasCustomMonsterSlicerConfig,
    setMonsterSlicerConfig,
    resetMonsterSlicerConfig,
    getFrameFlips,
    toggleFrameFlip,
    clearFrameFlips,
    arenaRenderMode,
    setArenaRenderMode,
    spriteSmoothing,
    setSpriteSmoothing,
    spriteAnimSpeed,
    setSpriteAnimSpeed,
    isScanningPublic,
    scanProgress,
    scanPublicFolder,
    uploadLocalSprite,
    uploadBatchFiles,
    removeLocalSprite,
    clearAllLocalSprites,
    stats,
    version: spriteStoreVersion,
  } = useSpriteStore();

  const [categoryFilter, setCategoryFilter] = useState<'all' | SpriteCategoryId>('all');
  const [subcategoryFilter, setSubcategoryFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'missing' | 'loaded' | 'all'>('all');
  const [search, setSearch] = useState<string>(initialSearch);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [dragOverKey, setDragOverKey] = useState<string | null>(null);
  const [batchDragActive, setBatchDragActive] = useState(false);
  const [preview25dKey, setPreview25dKey] = useState<string | null>(null);
  const [studioEntryKey, setStudioEntryKey] = useState<string | null>(null);
  const [studioAnim, setStudioAnim] = useState<SpriteAnimState>('walk');
  const [studioDir, setStudioDir] = useState<CameraDir8>('SW');
  const [studioAutoSpin, setStudioAutoSpin] = useState<boolean>(false);
  const [studioPinnedFrame, setStudioPinnedFrame] = useState<number | null>(null);
  const [studioLiveFrame, setStudioLiveFrame] = useState<{ index: number; count: number }>({
    index: 0,
    count: 0,
  });
  const [studioFlipTarget, setStudioFlipTarget] = useState<'body' | 'head'>('body');
  const [studioFlipNotice, setStudioFlipNotice] = useState<string | null>(null);
  const flipNoticeTimerRef = useRef<number | null>(null);
  const [studioHeadId, setStudioHeadId] = useState<string>('');
  const [studioDraftOffset, setStudioDraftOffset] = useState<HeadAnchorOffset>(
    DEFAULT_HEAD_OFFSET,
  );
  const [studioSaveNotice, setStudioSaveNotice] = useState<string | null>(null);
  const [studioMonsterDraft, setStudioMonsterDraft] =
    useState<MonsterSheetSlicerConfig>({ ...DEFAULT_MONSTER_SLICER_CONFIG });
  const [studioMonsterPreviewSheet, setStudioMonsterPreviewSheet] =
    useState<AnalyzedSpriteSheet | null>(null);
  const [studioMonsterSaveNotice, setStudioMonsterSaveNotice] = useState<string | null>(
    null,
  );
  const { version: soundStoreVersion } = useSoundStore();
  const [publishModalOpen, setPublishModalOpen] = useState<boolean>(false);
  const [feedbackBanner, setFeedbackBanner] = useState<{
    kind: 'success' | 'info' | 'error';
    text: string;
  } | null>(null);

  const pendingServerCount = useMemo(
    () => collectPendingLocalAssets().totalPendingItems,
    [spriteStoreVersion, soundStoreVersion],
  );

  const scrollContainerRef = useRef<HTMLDivElement>(null);

  const tabPreviewAnimSpeed = spriteAnimSpeed * MISSING_SPRITES_TRANSITION_FACTOR;

  useEffect(() => {
    if (!studioEntryKey || !studioAutoSpin) return;
    const intervalMs = Math.max(
      260,
      Math.round(850 / Math.max(0.1, tabPreviewAnimSpeed)),
    );
    const id = window.setInterval(() => {
      setStudioDir((prev) => {
        const idx = CAMERA_DIR8_ORDER.indexOf(prev);
        return CAMERA_DIR8_ORDER[(idx + 1) % CAMERA_DIR8_ORDER.length];
      });
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [studioEntryKey, studioAutoSpin, tabPreviewAnimSpeed]);

  const batchInputRef = useRef<HTMLInputElement>(null);
  const packImportInputRef = useRef<HTMLInputElement>(null);

  const catalog = useMemo(() => getFullSpriteCatalog(), []);

  // Category counts
  const categoryCounts = useMemo(() => {
    const map: Record<
      SpriteCategoryId,
      { total: number; loaded: number; missing: number }
    > = {
      heroes_npcs: { total: 0, loaded: 0, missing: 0 },
      monsters: { total: 0, loaded: 0, missing: 0 },
      equipment: { total: 0, loaded: 0, missing: 0 },
      skills_world: { total: 0, loaded: 0, missing: 0 },
    };
    for (const e of catalog) {
      const bucket = map[e.category];
      bucket.total += 1;
      if (resolve(e.key).source !== 'missing') {
        bucket.loaded += 1;
      } else {
        bucket.missing += 1;
      }
    }
    return map;
  }, [catalog, resolve]);

  const subcategories = useMemo(() => {
    const set = new Set<string>();
    for (const e of catalog) {
      if (categoryFilter === 'all' || e.category === categoryFilter) {
        set.add(e.subcategory);
      }
    }
    return Array.from(set);
  }, [catalog, categoryFilter]);

  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return catalog.filter((entry) => {
      if (categoryFilter !== 'all' && entry.category !== categoryFilter) {
        return false;
      }
      if (subcategoryFilter !== 'all' && entry.subcategory !== subcategoryFilter) {
        return false;
      }
      const res = resolve(entry.key);
      if (statusFilter === 'missing' && res.source !== 'missing') return false;
      if (statusFilter === 'loaded' && res.source === 'missing') return false;
      if (q) {
        const hay =
          `${entry.name} ${entry.id} ${entry.publicPath} ${entry.subcategory} ${(entry.tags ?? []).join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [catalog, categoryFilter, subcategoryFilter, statusFilter, search, resolve]);

  const handleCopyPath = async (entry: SpriteCatalogEntry) => {
    const fullPath = `public/${entry.publicPath}`;
    try {
      await navigator.clipboard.writeText(fullPath);
      setCopiedKey(entry.key);
      window.setTimeout(() => {
        setCopiedKey((prev) => (prev === entry.key ? null : prev));
      }, 1500);
    } catch {
      setFeedbackBanner({
        kind: 'info',
        text: `Caminho do arquivo: ${fullPath}`,
      });
    }
  };

  const handleSingleUpload = async (entry: SpriteCatalogEntry, file?: File) => {
    if (!file) return;
    try {
      const dataUrl = await uploadLocalSprite(entry.key, file);
      if (entry.isAtlas && entry.sheetMode === 'head') {
        const rows = await analyzeHeadAtlasUrl(dataUrl);
        setFeedbackBanner({
          kind: 'success',
          text: `Atlas "${entry.name}" carregado (${file.name}): ${rows.length} estilo(s) de cabeça extraído(s) automaticamente e ativo(s) na galeria!`,
        });
      } else {
        setFeedbackBanner({
          kind: 'success',
          text: `Sprite carregado para "${entry.name}" (${file.name}). Já está ativo nos menus e na arena!`,
        });
      }
    } catch {
      setFeedbackBanner({
        kind: 'error',
        text: `Não foi possível ler o arquivo "${file.name}". Use PNG, WebP ou GIF.`,
      });
    }
  };

  const handleBatchFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const { matched, unmatched } = await uploadBatchFiles(files);
    if (matched.length === 0 && unmatched.length > 0) {
      setFeedbackBanner({
        kind: 'error',
        text: `Nenhum arquivo casou automaticamente (${unmatched.slice(0, 4).join(', ')}). Nomeie pelo ID (ex.: poring.png, swordsman.png, mage_fireball.png) ou envie diretamente no card.`,
      });
      return;
    }
    const extra =
      unmatched.length > 0
        ? ` · ${unmatched.length} sem correspondência (${unmatched.slice(0, 3).join(', ')}${unmatched.length > 3 ? '...' : ''}).`
        : '.';
    setFeedbackBanner({
      kind: 'success',
      text: `${matched.length} sprite(s) importado(s) em lote com sucesso${extra}`,
    });
  };

  const handleScanPublic = async () => {
    const res = await scanPublicFolder();
    setFeedbackBanner({
      kind: 'info',
      text:
        res.found > 0
          ? `Varredura concluída: ${res.found} sprite(s) encontrado(s) em public/sprites/.`
          : `Varredura concluída (${res.total} caminhos verificados). Nenhum arquivo encontrado ainda em public/sprites/.`,
    });
  };

  const handleImportPackJson = async (file?: File) => {
    if (!file) return;
    try {
      const text = await file.text();
      const count = await spriteManager.importLocalPackJson(text);
      setFeedbackBanner({
        kind: 'success',
        text: `Pacote restaurado: ${count} sprite(s) importado(s) no navegador.`,
      });
    } catch (err) {
      setFeedbackBanner({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Falha ao importar JSON.',
      });
    }
  };

  const handleExportMissingCsv = () => {
    const csv = spriteManager.exportChecklistCsv(true);
    triggerDownload(
      `bastion_sprites_em_falta_${stats.missing}.csv`,
      csv,
      'text/csv;charset=utf-8',
    );
    setFeedbackBanner({
      kind: 'info',
      text: `Checklist exportado com ${stats.missing} sprites em falta (CSV).`,
    });
  };

  const handleExportLocalPack = () => {
    const json = spriteManager.exportLocalPackJson();
    triggerDownload(
      `bastion_sprites_backup_${stats.localCount}.json`,
      json,
      'application/json;charset=utf-8',
    );
    setFeedbackBanner({
      kind: 'info',
      text: `Backup JSON gerado com ${stats.localCount} sprite(s) enviados localmente.`,
    });
  };

  const studioEntry = useMemo(
    () => (studioEntryKey ? catalog.find((e) => e.key === studioEntryKey) ?? null : null),
    [catalog, studioEntryKey],
  );
  const studioResolved = studioEntry ? resolve(studioEntry.key) : null;
  const studioAnalyzed = useAnalyzedSpriteSheet(
    studioResolved?.url ?? null,
    studioEntry?.sheetMode ?? 'body',
    studioResolved?.atlasRow,
  );
  const isStudioMonster = studioEntry?.sheetMode === 'monster';
  const studioSavedMonsterConfig = useMemo(
    () =>
      studioEntry && isStudioMonster
        ? spriteManager.getMonsterSlicerConfig(studioEntry.key)
        : { ...DEFAULT_MONSTER_SLICER_CONFIG },
    [studioEntry?.key, isStudioMonster, spriteStoreVersion],
  );
  const studioHasCustomMonsterConfig = Boolean(
    studioEntry && isStudioMonster && hasCustomMonsterSlicerConfig(studioEntry.key),
  );

  // Sync monster slicer draft whenever selected monster or saved config changes
  useEffect(() => {
    if (!studioEntry || !isStudioMonster) {
      setStudioMonsterPreviewSheet((prev) => (prev === null ? prev : null));
      return;
    }
    setStudioMonsterDraft((prev) => {
      const next = studioSavedMonsterConfig;
      if (
        prev.preset === next.preset &&
        prev.frontBackMode === next.frontBackMode &&
        Boolean(prev.swapFrontBack) === Boolean(next.swapFrontBack) &&
        Boolean(prev.flipHorizontal) === Boolean(next.flipHorizontal) &&
        Boolean(prev.removeSolidBg) === Boolean(next.removeSolidBg) &&
        (prev.bgTolerance ?? 24) === (next.bgTolerance ?? 24) &&
        (prev.maxRows ?? 0) === (next.maxRows ?? 0) &&
        (prev.rowIdle ?? 0) === (next.rowIdle ?? 0) &&
        (prev.rowWalk ?? 0) === (next.rowWalk ?? 0) &&
        (prev.rowAttack ?? 0) === (next.rowAttack ?? 0) &&
        (prev.rowSkill ?? 0) === (next.rowSkill ?? 0) &&
        (prev.rowHurtDead ?? 0) === (next.rowHurtDead ?? 0) &&
        (prev.cropTopPct ?? 0) === (next.cropTopPct ?? 0) &&
        (prev.cropBottomPct ?? 0) === (next.cropBottomPct ?? 0) &&
        (prev.cropLeftPct ?? 0) === (next.cropLeftPct ?? 0) &&
        (prev.cropRightPct ?? 0) === (next.cropRightPct ?? 0)
      ) {
        return prev;
      }
      return { ...next };
    });
  }, [studioEntry?.key, isStudioMonster, studioSavedMonsterConfig]);

  // Compute live preview sheet whenever draft slicer controls change
  useEffect(() => {
    if (!isStudioMonster || !studioResolved?.url) {
      setStudioMonsterPreviewSheet((prev) => (prev === null ? prev : null));
      return;
    }
    let alive = true;
    void analyzeMonsterSheetPreview(studioResolved.url, studioMonsterDraft).then(
      (sheet) => {
        if (alive) setStudioMonsterPreviewSheet((prev) => (prev === sheet ? prev : sheet));
      },
    );
    return () => {
      alive = false;
    };
  }, [isStudioMonster, studioResolved?.url, studioMonsterDraft]);

  const studioActiveAnalyzed =
    isStudioMonster && studioMonsterPreviewSheet
      ? studioMonsterPreviewSheet
      : studioAnalyzed;

  const handleSaveStudioMonsterSlicer = () => {
    if (!studioEntry || !isStudioMonster) return;
    setMonsterSlicerConfig(studioEntry.key, studioMonsterDraft);
    setStudioMonsterSaveNotice(
      `Recorte salvo para ${studioEntry.name} — ativo na galeria e na arena 3D!`,
    );
    window.setTimeout(() => {
      setStudioMonsterSaveNotice(null);
    }, 3000);
  };

  const handleDiscardStudioMonsterSlicer = () => {
    setStudioMonsterDraft({ ...studioSavedMonsterConfig });
    setStudioMonsterSaveNotice(null);
  };

  const handleResetStudioMonsterSlicer = () => {
    if (!studioEntry || !isStudioMonster) return;
    resetMonsterSlicerConfig(studioEntry.key);
    setStudioMonsterDraft({ ...DEFAULT_MONSTER_SLICER_CONFIG });
    setStudioMonsterSaveNotice(`Recorte automático restaurado para ${studioEntry.name}.`);
    window.setTimeout(() => {
      setStudioMonsterSaveNotice(null);
    }, 2600);
  };

  const openStudioForEntry = (entry: SpriteCatalogEntry) => {
    setStudioEntryKey(entry.key);
    setStudioAnim('walk');
    setStudioDir('SW');
    scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const loadedHeads = useMemo(
    () =>
      HERO_HEAD_STYLES.filter(
        (h) => resolve(getHeroHeadSpriteKey(h.id)).source !== 'missing',
      ),
    [resolve],
  );
  const studioHeadKey =
    studioEntry?.sheetMode === 'body' && studioHeadId
      ? getHeroHeadSpriteKey(studioHeadId)
      : null;
  const studioHeadResolved = studioHeadKey ? resolve(studioHeadKey) : null;
  const studioHeadAnalyzed = useAnalyzedSpriteSheet(
    studioHeadResolved?.url ?? null,
    'head',
    studioHeadResolved?.atlasRow,
  );
  const studioSavedEffectiveOffset = studioHeadKey
    ? getHeadOffset(studioHeadKey, studioAnim, studioDir)
    : DEFAULT_HEAD_OFFSET;
  const studioSavedExactOffset = studioHeadKey
    ? getSavedHeadOffsetExact(studioHeadKey, studioAnim, studioDir)
    : null;
  const studioHeadAllSavedAnims = studioHeadKey
    ? getHeadAnimationOffsets(studioHeadKey)
    : {};
  const studioAnimSavedDirs = studioHeadAllSavedAnims[studioAnim] ?? {};
  const studioInheritedFromIdle = Boolean(
    studioHeadKey &&
      !studioSavedExactOffset &&
      studioAnim !== 'idle' &&
      getSavedHeadOffsetExact(studioHeadKey, 'idle', studioDir),
  );

  const studioHasEquippedHead = Boolean(
    studioEntry?.sheetMode === 'body' && studioHeadKey && studioHeadResolved?.url,
  );
  const activeStudioFlipTarget: 'body' | 'head' =
    studioFlipTarget === 'head' && studioHasEquippedHead ? 'head' : 'body';
  const studioFlipTargetKey =
    activeStudioFlipTarget === 'head' && studioHeadKey
      ? studioHeadKey
      : (studioEntry?.key ?? '');
  const studioEquippedHeadName = studioHeadId
    ? HERO_HEAD_STYLES.find((h) => h.id === studioHeadId)?.name ?? studioHeadId
    : undefined;
  const studioFlipTargetName =
    activeStudioFlipTarget === 'head'
      ? (studioEquippedHeadName ?? 'Cabeça')
      : (studioEntry?.name ?? '');
  const studioFlipTargetSheet =
    activeStudioFlipTarget === 'head' ? studioHeadAnalyzed : studioActiveAnalyzed;
  const studioFlipTargetUrl =
    activeStudioFlipTarget === 'head'
      ? (studioHeadResolved?.url ?? null)
      : (studioResolved?.url ?? null);

  const studioTargetFrameFlips = useMemo(
    () => (studioFlipTargetKey ? getFrameFlips(studioFlipTargetKey) : {}),
    [studioFlipTargetKey, getFrameFlips, spriteStoreVersion],
  );
  const studioFlippedIndicesCurrentDir =
    studioTargetFrameFlips[studioAnim]?.[studioDir] ?? [];
  const studioTotalSpriteFlippedCount = useMemo(() => {
    let total = 0;
    for (const dirMap of Object.values(studioTargetFrameFlips)) {
      if (!dirMap) continue;
      for (const list of Object.values(dirMap)) {
        if (Array.isArray(list)) total += list.length;
      }
    }
    return total;
  }, [studioTargetFrameFlips]);

  // Reset frame pin & flip target when opening a different sprite
  useEffect(() => {
    setStudioPinnedFrame(null);
    setStudioFlipTarget('body');
    setStudioFlipNotice(null);
  }, [studioEntryKey]);

  // Reset flip target back to body if the equipped head is cleared
  useEffect(() => {
    if (!studioHasEquippedHead && studioFlipTarget === 'head') {
      setStudioFlipTarget('body');
    }
  }, [studioHasEquippedHead, studioFlipTarget]);

  // Clamp pinned frame index cleanly when switching animation, direction, or target sheet
  useEffect(() => {
    if (studioPinnedFrame === null || !studioFlipTargetSheet) return;
    const clip = getSpriteSheetClip(
      studioFlipTargetSheet,
      studioAnim,
      cameraDir8ToResolved(studioDir),
    );
    const maxIdx = Math.max(0, clip.frames.length - 1);
    if (studioPinnedFrame > maxIdx) {
      setStudioPinnedFrame(maxIdx);
    }
  }, [studioPinnedFrame, studioFlipTargetSheet, studioAnim, studioDir]);

  useEffect(() => {
    return () => {
      if (flipNoticeTimerRef.current !== null) {
        window.clearTimeout(flipNoticeTimerRef.current);
      }
    };
  }, []);

  // Sync draft sliders whenever the selected head, animation state, direction, or saved value changes
  useEffect(() => {
    setStudioDraftOffset((prev) =>
      prev.x === studioSavedEffectiveOffset.x &&
      prev.y === studioSavedEffectiveOffset.y &&
      prev.scale === studioSavedEffectiveOffset.scale
        ? prev
        : { ...studioSavedEffectiveOffset },
    );
  }, [
    studioHeadKey,
    studioAnim,
    studioDir,
    studioSavedEffectiveOffset.x,
    studioSavedEffectiveOffset.y,
    studioSavedEffectiveOffset.scale,
  ]);

  const studioHasPendingChanges = Boolean(
    studioHeadKey &&
      (Math.abs(studioDraftOffset.x - studioSavedEffectiveOffset.x) > 0.0005 ||
        Math.abs(studioDraftOffset.y - studioSavedEffectiveOffset.y) > 0.0005 ||
        Math.abs(studioDraftOffset.scale - studioSavedEffectiveOffset.scale) > 0.0005),
  );

  const STUDIO_ANIM_LABELS: Record<SpriteAnimState, string> = {
    idle: 'Parado',
    walk: 'Andando (8q)',
    attack: 'Atacando',
    skill: 'Skill / Cast',
    hit: 'Dano',
    dead: 'Caído',
  };

  const handleSaveStudioHeadOffset = () => {
    if (!studioHeadKey) return;
    setHeadOffset(studioHeadKey, studioAnim, studioDir, studioDraftOffset);
    const headName =
      HERO_HEAD_STYLES.find((h) => h.id === studioHeadId)?.name ?? studioHeadId;
    setStudioSaveNotice(
      `Salvo: ${headName} · ${STUDIO_ANIM_LABELS[studioAnim]} · ${studioDir}`,
    );
    window.setTimeout(() => {
      setStudioSaveNotice(null);
    }, 2600);
  };

  const handleApplyStudioOffsetAllDirs = () => {
    if (!studioHeadKey) return;
    setHeadOffsetAllDirections(studioHeadKey, studioAnim, studioDir, studioDraftOffset);
    const headName =
      HERO_HEAD_STYLES.find((h) => h.id === studioHeadId)?.name ?? studioHeadId;
    setStudioSaveNotice(
      `Aplicado nas 8 direções: ${headName} · ${STUDIO_ANIM_LABELS[studioAnim]}`,
    );
    window.setTimeout(() => {
      setStudioSaveNotice(null);
    }, 2600);
  };

  const handleDiscardStudioHeadOffset = () => {
    setStudioDraftOffset({ ...studioSavedEffectiveOffset });
    setStudioSaveNotice(null);
  };

  const handleResetStudioHeadOffsetDir = () => {
    if (!studioHeadKey) return;
    resetHeadOffset(studioHeadKey, studioAnim, studioDir);
    const nextEff = getHeadOffset(studioHeadKey, studioAnim, studioDir);
    setStudioDraftOffset({ ...nextEff });
    setStudioSaveNotice(
      `Direção ${studioDir} em "${STUDIO_ANIM_LABELS[studioAnim]}" restaurada`,
    );
    window.setTimeout(() => {
      setStudioSaveNotice(null);
    }, 2200);
  };

  const showStudioFlipNotice = (text: string) => {
    setStudioFlipNotice(text);
    if (flipNoticeTimerRef.current !== null) {
      window.clearTimeout(flipNoticeTimerRef.current);
    }
    flipNoticeTimerRef.current = window.setTimeout(() => {
      setStudioFlipNotice(null);
      flipNoticeTimerRef.current = null;
    }, 2800);
  };

  const handleStudioPinFrame = (frameIndex: number) => {
    setStudioAutoSpin(false);
    setStudioPinnedFrame(frameIndex);
  };

  const handleStudioTogglePlayPause = (currentIndex: number) => {
    setStudioAutoSpin(false);
    setStudioPinnedFrame((prev) => (prev === null ? currentIndex : null));
  };

  const handleStudioStepFrame = (
    delta: -1 | 1,
    frameCount: number,
    currentIndex: number,
  ) => {
    if (frameCount <= 0) return;
    setStudioAutoSpin(false);
    const nextIdx = (((currentIndex + delta) % frameCount) + frameCount) % frameCount;
    setStudioPinnedFrame(nextIdx);
  };

  const handleStudioToggleFlipFrame = (frameIndex: number) => {
    if (!studioFlipTargetKey) return;
    const nowFlipped = toggleFrameFlip(
      studioFlipTargetKey,
      studioAnim,
      studioDir,
      frameIndex,
    );
    showStudioFlipNotice(
      nowFlipped
        ? `Quadro #${frameIndex + 1} invertido em ${STUDIO_ANIM_LABELS[studioAnim]} · ${studioDir} (salvo localmente)`
        : `Quadro #${frameIndex + 1} restaurado ao normal em ${STUDIO_ANIM_LABELS[studioAnim]} · ${studioDir}`,
    );
  };

  const handleStudioClearDirFlips = () => {
    if (!studioFlipTargetKey) return;
    clearFrameFlips(studioFlipTargetKey, studioAnim, studioDir);
    showStudioFlipNotice(
      `Inversões limpas em ${STUDIO_ANIM_LABELS[studioAnim]} · ${studioDir}`,
    );
  };

  const swordsmanMaleKey = getHeroBodySpriteKey('swordsman', 'male');
  const swordsmanMaleReady = resolve(swordsmanMaleKey).source !== 'missing';
  const swordsmanFemaleKey = getHeroBodySpriteKey('swordsman', 'female');
  const swordsmanFemaleReady = resolve(swordsmanFemaleKey).source !== 'missing';
  const acolyteMaleKey = getHeroBodySpriteKey('acolyte', 'male');
  const acolyteMaleReady = resolve(acolyteMaleKey).source !== 'missing';
  const mageMaleKey = getHeroBodySpriteKey('mage', 'male');
  const mageMaleReady = resolve(mageMaleKey).source !== 'missing';
  const archerMaleKey = getHeroBodySpriteKey('archer', 'male');
  const archerMaleReady = resolve(archerMaleKey).source !== 'missing';
  const gunslingerMaleKey = getHeroBodySpriteKey('gunslinger', 'male');
  const gunslingerMaleReady = resolve(gunslingerMaleKey).source !== 'missing';
  const merchantMaleKey = getHeroBodySpriteKey('merchant', 'male');
  const merchantMaleReady = resolve(merchantMaleKey).source !== 'missing';
  const taekwonMaleKey = getHeroBodySpriteKey('taekwon', 'male');
  const taekwonMaleReady = resolve(taekwonMaleKey).source !== 'missing';
  const thiefMaleKey = getHeroBodySpriteKey('thief', 'male');
  const thiefMaleReady = resolve(thiefMaleKey).source !== 'missing';
  const fabreMonsterKey = getMonsterSpriteKey('fabre');
  const fabreMonsterReady = resolve(fabreMonsterKey).source !== 'missing';
  const poringMonsterKey = getMonsterSpriteKey('poring');
  const poringMonsterReady = resolve(poringMonsterKey).source !== 'missing';
  const angelingMonsterKey = getMonsterSpriteKey('angeling');
  const angelingMonsterReady = resolve(angelingMonsterKey).source !== 'missing';
  const lunaticoMonsterKey = getMonsterSpriteKey('lunatico');
  const lunaticoMonsterReady = resolve(lunaticoMonsterKey).source !== 'missing';
  const pupaMonsterKey = getMonsterSpriteKey('pupa');
  const pupaMonsterReady = resolve(pupaMonsterKey).source !== 'missing';
  const chonchonMonsterKey = getMonsterSpriteKey('chonchon');
  const chonchonMonsterReady = resolve(chonchonMonsterKey).source !== 'missing';
  const rockerMonsterKey = getMonsterSpriteKey('rocker');
  const rockerMonsterReady = resolve(rockerMonsterKey).source !== 'missing';
  const mandragoraMonsterKey = getMonsterSpriteKey('mandragora');
  const mandragoraMonsterReady = resolve(mandragoraMonsterKey).source !== 'missing';
  const femaleAtlasEntry = useMemo(
    () => catalog.find((e) => e.key === getHeroHeadAtlasKey('female')) ?? null,
    [catalog],
  );
  const femaleAtlasResolved = femaleAtlasEntry ? resolve(femaleAtlasEntry.key) : null;
  const femaleAtlasInputRef = useRef<HTMLInputElement>(null);

  return (
    <div
      ref={scrollContainerRef}
      className="p-5 space-y-4 max-h-[78vh] overflow-y-auto tactical-scroll"
    >
      {/* Interactive 2.5D Sprite Sheet Animation & Head-Anchor Studio */}
      {studioEntry && studioResolved?.url && (
        <div className="ro-window rounded-xl p-4 space-y-3 border-2 border-[#f4cc6c]/75">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#2c4570] pb-2.5">
            <div>
              <div className="flex items-center gap-2">
                <Play className="w-4 h-4 text-[#f4cc6c]" />
                <h3 className="font-display text-sm font-bold text-[#f7e7ba]">
                  Estúdio de Animação 2.5D · {studioEntry.name}
                </h3>
              </div>
              <p className="text-[11px] text-[#9cb6db] font-mono tabular-nums mt-0.5">
                {studioActiveAnalyzed
                  ? `${studioActiveAnalyzed.imgWidth}×${studioActiveAnalyzed.imgHeight}px · ${studioActiveAnalyzed.rowCount} linha(s) · ${studioActiveAnalyzed.totalFrames} quadros recortados (${
                      studioActiveAnalyzed.detectedLayoutLabel
                        ? studioActiveAnalyzed.detectedLayoutLabel
                        : studioActiveAnalyzed.kind === 'ro_full'
                          ? 'Folha Ragnarok Completa'
                          : studioActiveAnalyzed.kind === 'head_sheet'
                            ? 'Folha de Cabeça (5 ângulos)'
                            : studioActiveAnalyzed.kind === 'multi_row'
                              ? 'Folha Multi-Linha'
                              : 'Quadro Único'
                    })`
                  : 'Analisando quadros da sprite sheet...'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setStudioAutoSpin(false);
                setStudioEntryKey(null);
              }}
              className="flex items-center gap-1 rounded-lg border border-[#3a598c] bg-[#142544] px-2.5 py-1 text-xs font-semibold text-[#dce9fc] hover:border-[#f4cc6c] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              Fechar Estúdio
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
            {/* Live Stage */}
            <div className="lg:col-span-4 flex flex-col items-center justify-center rounded-xl border border-[#355485] bg-gradient-to-b from-[#172f56] via-[#173e44] to-[#213f2d] p-4 relative overflow-hidden">
              <div className="relative w-44 h-44 flex items-end justify-center">
                <div className="absolute bottom-2 w-24 h-6 rounded-full bg-black/50 blur-[2px]" />
                <CroppedSpriteCanvas
                  bodyUrl={studioResolved.url}
                  bodyMode={studioEntry.sheetMode ?? 'body'}
                  bodyRowIndex={studioResolved.atlasRow}
                  overrideSheet={isStudioMonster ? studioMonsterPreviewSheet : null}
                  headUrl={studioHeadResolved?.url ?? null}
                  headRowIndex={studioHeadResolved?.atlasRow}
                  headOffset={studioHeadKey ? studioDraftOffset : DEFAULT_HEAD_OFFSET}
                  animState={studioAnim}
                  dir8={studioDir}
                  animated
                  animSpeed={tabPreviewAnimSpeed}
                  pinnedFrameIndex={studioPinnedFrame}
                  pinTarget={activeStudioFlipTarget}
                  onFrameChange={(idx, count) =>
                    setStudioLiveFrame((prev) =>
                      prev.index === idx && prev.count === count
                        ? prev
                        : { index: idx, count },
                    )
                  }
                  pixelated={spriteSmoothing === 'pixelated'}
                  canvasSize={220}
                  className="relative z-10 w-44 h-44"
                />
              </div>
              <div className="mt-2 font-mono text-[11px] text-[#e6f0ff] tabular-nums text-center">
                Direção: <strong className="text-[#f4cc6c]">{studioDir}</strong> · Estado:{' '}
                <strong className="text-sky-300 uppercase">{studioAnim}</strong> · Vel.:{' '}
                <strong className="text-emerald-300">{spriteAnimSpeed}×</strong>
                {studioLiveFrame.count > 0 && (
                  <>
                    {' '}
                    · Quadro:{' '}
                    <strong className="text-[#f4cc6c]">
                      {(studioPinnedFrame !== null
                        ? Math.min(studioLiveFrame.count - 1, studioPinnedFrame)
                        : studioLiveFrame.index) + 1}
                      /{studioLiveFrame.count}
                    </strong>
                    {studioPinnedFrame !== null && (
                      <span className="text-sky-300"> (fixo)</span>
                    )}
                  </>
                )}
              </div>
            </div>

            {/* Controls: State + 8 Directions + Optional Head Composition */}
            <div className="lg:col-span-8 space-y-3">
              {/* Animation State Buttons */}
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#9db4d9]">
                    Animação
                  </span>
                  {studioHeadKey && (
                    <span className="text-[10px] text-[#8fadcf]">
                      <span className="inline-block w-1.5 h-1.5 rounded-full bg-emerald-400 mr-1 align-middle" />
                      Contagem de direções salvas (até 8 por animação)
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      ['idle', 'Parado'],
                      ['walk', 'Andando (8q)'],
                      ['attack', 'Atacando'],
                      ['skill', 'Skill / Cast'],
                      ['hit', 'Dano'],
                      ['dead', 'Caído'],
                    ] as Array<[SpriteAnimState, string]>
                  ).map(([st, label]) => {
                    const savedDirCount = Object.keys(
                      studioHeadAllSavedAnims[st] ?? {},
                    ).length;
                    const animFlipCount = Object.values(
                      studioTargetFrameFlips[st] ?? {},
                    ).reduce((acc, list) => acc + (list?.length ?? 0), 0);
                    return (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setStudioAnim(st)}
                        className={`relative flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold transition cursor-pointer whitespace-nowrap ${
                          studioAnim === st
                            ? 'ro-btn-gold'
                            : 'border-[#33507e] bg-[#12203a] text-[#d4e3fa] hover:border-[#f4cc6c]/60'
                        }`}
                      >
                        {label}
                        {animFlipCount > 0 && (
                          <span
                            title={`${animFlipCount} quadro(s) invertido(s) nesta animação`}
                            className={`flex items-center gap-0.5 font-mono text-[10px] tabular-nums ${
                              studioAnim === st ? 'text-[#241600]' : 'text-amber-300'
                            }`}
                          >
                            <FlipHorizontal2 className="w-3 h-3" />
                            {animFlipCount}
                          </span>
                        )}
                        {savedDirCount > 0 && (
                          <span
                            title={`${savedDirCount} de 8 direções salvas nesta animação`}
                            className={`font-mono text-[9px] px-1 rounded tabular-nums ${
                              studioAnim === st
                                ? 'bg-emerald-950/35 text-emerald-950'
                                : 'bg-emerald-500/20 text-emerald-300'
                            }`}
                          >
                            {savedDirCount}/8
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Sprite Movement Animation Speed Selector */}
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-[#9db4d9]">
                    <Gauge className="w-3.5 h-3.5 text-[#f4cc6c]" />
                    Velocidade de Movimentação do Sprite
                  </span>
                  <span className="font-mono text-[10px] text-[#8fadcf] tabular-nums">
                    Prévia na aba: -50% ({Number(tabPreviewAnimSpeed.toFixed(3))}× efetivo)
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {SPRITE_ANIM_SPEED_OPTIONS.map((spd) => (
                    <button
                      key={spd}
                      type="button"
                      onClick={() => setSpriteAnimSpeed(spd)}
                      className={`rounded-lg border px-2.5 py-1 font-mono text-xs font-bold tabular-nums transition cursor-pointer whitespace-nowrap ${
                        spriteAnimSpeed === spd
                          ? 'ro-btn-gold'
                          : 'border-[#33507e] bg-[#12203a] text-[#d4e3fa] hover:border-[#f4cc6c]/60'
                      }`}
                      title={`Define a velocidade da animação dos sprites para ${spd}× (na arena e no estúdio)`}
                    >
                      {spd}×
                    </button>
                  ))}
                </div>
              </div>

              {/* 8 Directions Compass */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#9db4d9]">
                    8 Direções (5 ângulos + espelho)
                  </span>
                  <button
                    type="button"
                    onClick={() => setStudioAutoSpin((v) => !v)}
                    className={`flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold transition cursor-pointer ${
                      studioAutoSpin
                        ? 'border-sky-400 bg-sky-500/25 text-sky-200'
                        : 'border-[#33507e] bg-[#12203a] text-[#9cb6db] hover:text-white'
                    }`}
                  >
                    <RotateCw className={`w-3 h-3 ${studioAutoSpin ? 'animate-spin' : ''}`} />
                    {studioAutoSpin ? 'Girando...' : 'Girar 360°'}
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {CAMERA_DIR8_ORDER.map((d) => {
                    const hasSavedForDir = Boolean(studioAnimSavedDirs[d]);
                    const dirFlipCount = studioTargetFrameFlips[studioAnim]?.[d]?.length ?? 0;
                    return (
                      <button
                        key={d}
                        type="button"
                        onClick={() => {
                          setStudioAutoSpin(false);
                          setStudioDir(d);
                        }}
                        className={`flex items-center gap-1 rounded-md border px-2.5 py-1 font-mono text-xs font-bold transition cursor-pointer ${
                          studioDir === d
                            ? 'border-[#f4cc6c] bg-[#24447a] text-[#f7e7ba]'
                            : 'border-[#2f4975] bg-[#0f1b30] text-[#9cb6db] hover:text-white'
                        }`}
                      >
                        {d}
                        {dirFlipCount > 0 && (
                          <span
                            title={`${dirFlipCount} quadro(s) invertido(s) em ${STUDIO_ANIM_LABELS[studioAnim]} · ${d}`}
                            className="inline-flex items-center text-amber-300"
                          >
                            <FlipHorizontal2 className="w-3 h-3" />
                          </span>
                        )}
                        {hasSavedForDir && (
                          <span
                            title={`Pre-set salvo para ${STUDIO_ANIM_LABELS[studioAnim]} · ${d}`}
                            className="w-1.5 h-1.5 rounded-full bg-emerald-400"
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Head/Hair Test & Explicit Per-Animation + Per-Direction Calibration */}
              {studioEntry.sheetMode === 'body' && (
                <div className="rounded-lg border border-[#2c4570] bg-[#0e192e] p-3 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-[#f4cc6c]">
                        Calibração · {STUDIO_ANIM_LABELS[studioAnim]} · {studioDir}
                      </span>
                      {studioHeadKey && (
                        studioHasPendingChanges ? (
                          <span className="font-mono text-[10px] font-bold text-amber-300 bg-amber-500/15 border border-amber-400/45 rounded px-1.5 py-0.5">
                            Alterações pendentes
                          </span>
                        ) : studioSavedExactOffset ? (
                          <span className="font-mono text-[10px] font-bold text-emerald-300 bg-emerald-500/15 border border-emerald-400/40 rounded px-1.5 py-0.5">
                            Salvo ({studioDir})
                          </span>
                        ) : studioInheritedFromIdle ? (
                          <span className="font-mono text-[10px] font-semibold text-sky-300 bg-sky-500/15 border border-sky-400/35 rounded px-1.5 py-0.5">
                            Herdado de Parado · {studioDir}
                          </span>
                        ) : (
                          <span className="font-mono text-[10px] text-[#8fadcf] bg-[#152544] border border-[#2f4b7c] rounded px-1.5 py-0.5">
                            Padrão
                          </span>
                        )
                      )}
                    </div>
                    <select
                      value={studioHeadId}
                      onChange={(e) => setStudioHeadId(e.target.value)}
                      className="rounded-md border border-[#355382] bg-[#0a1324] px-2.5 py-1 text-xs text-[#e6f0ff] focus:border-[#f4cc6c] focus:outline-none"
                    >
                      <option value="">Sem cabeça (apenas corpo)</option>
                      {loadedHeads.map((h) => {
                        const animMap = getHeadAnimationOffsets(
                          getHeroHeadSpriteKey(h.id),
                        );
                        const savedCount = Object.values(animMap).reduce(
                          (acc, dirMap) => acc + Object.keys(dirMap ?? {}).length,
                          0,
                        );
                        return (
                          <option key={h.id} value={h.id}>
                            {h.name}
                            {savedCount > 0 ? ` (${savedCount}/48)` : ''}
                          </option>
                        );
                      })}
                    </select>
                  </div>

                  {loadedHeads.length === 0 ? (
                    <p className="text-[11px] text-[#9ab4da]">
                      Nenhuma cabeça enviada ainda. Suba qualquer sprite na subcategoria{' '}
                      <strong className="text-[#f4cc6c]">Heróis · Cabeças &amp; Cabelos</strong> para testar o encaixe sobre este corpo!
                    </p>
                  ) : studioHeadKey ? (
                    <div className="space-y-2.5">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-center text-[11px]">
                        <label className="space-y-0.5 text-[#b5cae8]">
                          <div className="flex items-center justify-between font-mono tabular-nums">
                            <span>Offset X</span>
                            <span className="text-[#f7e7ba] font-semibold">
                              {studioDraftOffset.x >= 0 ? '+' : ''}
                              {Math.round(studioDraftOffset.x * 100)}%
                            </span>
                          </div>
                          <input
                            type="range"
                            min={-0.3}
                            max={0.3}
                            step={0.01}
                            value={studioDraftOffset.x}
                            onChange={(e) =>
                              setStudioDraftOffset((prev) => ({
                                ...prev,
                                x: Number(e.target.value),
                              }))
                            }
                            className="w-full accent-[#f4cc6c]"
                          />
                        </label>
                        <label className="space-y-0.5 text-[#b5cae8]">
                          <div className="flex items-center justify-between font-mono tabular-nums">
                            <span>Offset Y</span>
                            <span className="text-[#f7e7ba] font-semibold">
                              {studioDraftOffset.y >= 0 ? '+' : ''}
                              {Math.round(studioDraftOffset.y * 100)}%
                            </span>
                          </div>
                          <input
                            type="range"
                            min={-0.3}
                            max={0.3}
                            step={0.01}
                            value={studioDraftOffset.y}
                            onChange={(e) =>
                              setStudioDraftOffset((prev) => ({
                                ...prev,
                                y: Number(e.target.value),
                              }))
                            }
                            className="w-full accent-[#f4cc6c]"
                          />
                        </label>
                        <label className="space-y-0.5 text-[#b5cae8]">
                          <div className="flex items-center justify-between font-mono tabular-nums">
                            <span>Escala</span>
                            <span className="text-[#f7e7ba] font-semibold">
                              {Math.round(studioDraftOffset.scale * 100)}%
                            </span>
                          </div>
                          <input
                            type="range"
                            min={0.6}
                            max={1.5}
                            step={0.05}
                            value={studioDraftOffset.scale}
                            onChange={(e) =>
                              setStudioDraftOffset((prev) => ({
                                ...prev,
                                scale: Number(e.target.value),
                              }))
                            }
                            className="w-full accent-[#f4cc6c]"
                          />
                        </label>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[#1e3357]">
                        <div className="text-[10px] text-[#9ab4da]">
                          {studioSaveNotice ? (
                            <span className="font-semibold text-emerald-300">
                              ✓ {studioSaveNotice}
                            </span>
                          ) : (
                            <span>
                              Pre-set exclusivo para <strong className="text-[#f4cc6c]">{STUDIO_ANIM_LABELS[studioAnim]} · {studioDir}</strong> desta cabeça em todos os corpos.
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {studioHasPendingChanges && (
                            <button
                              type="button"
                              onClick={handleDiscardStudioHeadOffset}
                              className="flex items-center gap-1 rounded-md border border-[#3a598c] bg-[#162745] px-2.5 py-1 text-[11px] font-semibold text-[#dce9fc] hover:border-amber-300/70 transition cursor-pointer"
                            >
                              <Undo2 className="w-3 h-3" />
                              Descartar
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={handleResetStudioHeadOffsetDir}
                            disabled={!studioSavedExactOffset && !studioHasPendingChanges}
                            className="rounded-md border border-[#3a598c] bg-[#162745] px-2.5 py-1 text-[11px] font-semibold text-[#dce9fc] hover:border-[#f4cc6c] disabled:opacity-45 disabled:cursor-not-allowed transition cursor-pointer"
                          >
                            Resetar {studioDir}
                          </button>
                          <button
                            type="button"
                            onClick={handleApplyStudioOffsetAllDirs}
                            title="Salva este ajuste nas 8 direções desta animação (espelhando X automaticamente nos lados opostos)"
                            className="rounded-md border border-sky-500/50 bg-sky-950/45 px-2.5 py-1 text-[11px] font-semibold text-sky-200 hover:border-sky-300 transition cursor-pointer"
                          >
                            Aplicar nas 8 dir.
                          </button>
                          <button
                            type="button"
                            onClick={handleSaveStudioHeadOffset}
                            disabled={!studioHasPendingChanges && Boolean(studioSavedExactOffset)}
                            className={`flex items-center gap-1.5 rounded-md border px-3 py-1 text-[11px] font-bold transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                              studioHasPendingChanges
                                ? 'ro-btn-gold shadow-[0_0_12px_rgba(244,204,108,0.35)]'
                                : 'border-emerald-500/50 bg-emerald-900/35 text-emerald-200 hover:bg-emerald-800/45'
                            }`}
                          >
                            <Save className="w-3 h-3" />
                            Salvar ({studioDir})
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : null}
                </div>
              )}
            </div>
          </div>

          {/* Per-Frame Sequence Strip & Exact-Direction Horizontal Flip Controls */}
          <StudioFrameSequenceStrip
            spriteName={studioFlipTargetName}
            sheet={studioFlipTargetSheet}
            sourceUrl={studioFlipTargetUrl}
            animState={studioAnim}
            animLabel={STUDIO_ANIM_LABELS[studioAnim]}
            dir8={studioDir}
            pixelated={spriteSmoothing === 'pixelated'}
            liveFrameIndex={studioLiveFrame.index}
            pinnedFrameIndex={studioPinnedFrame}
            flippedIndices={studioFlippedIndicesCurrentDir}
            totalSpriteFlippedCount={studioTotalSpriteFlippedCount}
            noticeText={studioFlipNotice}
            targetMode={activeStudioFlipTarget}
            hasEquippedHead={studioHasEquippedHead}
            equippedHeadName={studioEquippedHeadName}
            onChangeTargetMode={(mode) => {
              setStudioFlipTarget(mode);
              setStudioPinnedFrame(null);
            }}
            onPinFrame={handleStudioPinFrame}
            onTogglePlayPause={handleStudioTogglePlayPause}
            onStepFrame={handleStudioStepFrame}
            onToggleFlipFrame={handleStudioToggleFlipFrame}
            onClearDirFlips={handleStudioClearDirFlips}
          />

          {/* Interactive Monster Sheet Slicer & Row-Mapper */}
          {isStudioMonster && (
            <MonsterSheetSlicerPanel
              spriteUrl={studioResolved.url}
              draft={studioMonsterDraft}
              saved={studioSavedMonsterConfig}
              hasCustomSaved={studioHasCustomMonsterConfig}
              previewSheet={studioMonsterPreviewSheet ?? studioAnalyzed}
              activeAnim={studioAnim}
              pixelated={spriteSmoothing === 'pixelated'}
              saveNotice={studioMonsterSaveNotice}
              onChangeDraft={setStudioMonsterDraft}
              onSave={handleSaveStudioMonsterSlicer}
              onDiscard={handleDiscardStudioMonsterSlicer}
              onResetAuto={handleResetStudioMonsterSlicer}
            />
          )}
        </div>
      )}

      {/* Top Overview + Visual Mode Controls */}
      <div className="ro-subpanel rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1 min-w-[260px] flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <ImagePlus className="w-4 h-4 text-[#f4cc6c] shrink-0" />
              <h2 className="font-display text-sm font-bold tracking-wide text-[#f7e7ba]">
                Catálogo de Sprites &amp; Pendências ({stats.missing} em falta)
              </h2>
              {swordsmanMaleReady && studioEntryKey !== swordsmanMaleKey && (
                <button
                  type="button"
                  onClick={() => {
                    setStudioEntryKey(swordsmanMaleKey);
                    setStudioAnim('walk');
                    setStudioDir('SW');
                    setStudioHeadId((prev) => prev || 'male_01');
                  }}
                  className="flex items-center gap-1 rounded-md border border-[#f4cc6c]/70 bg-[#1c3561] px-2 py-0.5 text-[11px] font-bold text-[#f7e7ba] hover:brightness-115 transition cursor-pointer whitespace-nowrap"
                >
                  <Play className="w-3 h-3 text-[#f4cc6c]" />
                  Testar Espadachim M (2.5D)
                </button>
              )}
              {swordsmanFemaleReady && studioEntryKey !== swordsmanFemaleKey && (
                <button
                  type="button"
                  onClick={() => {
                    setStudioEntryKey(swordsmanFemaleKey);
                    setStudioAnim('walk');
                    setStudioDir('SW');
                    const firstFemaleHead = loadedHeads.find((h) => h.gender === 'female');
                    setStudioHeadId((prev) => prev || firstFemaleHead?.id || 'male_01');
                  }}
                  className="flex items-center gap-1 rounded-md border border-pink-400/70 bg-[#2d1d42] px-2 py-0.5 text-[11px] font-bold text-pink-100 hover:brightness-115 transition cursor-pointer whitespace-nowrap"
                >
                  <Play className="w-3 h-3 text-pink-300" />
                  Testar Espadachim F (2.5D)
                </button>
              )}
              {acolyteMaleReady && studioEntryKey !== acolyteMaleKey && (
                <button
                  type="button"
                  onClick={() => {
                    setStudioEntryKey(acolyteMaleKey);
                    setStudioAnim('walk');
                    setStudioDir('SW');
                    setStudioHeadId((prev) => prev || 'male_01');
                  }}
                  className="flex items-center gap-1 rounded-md border border-emerald-400/70 bg-[#153533] px-2 py-0.5 text-[11px] font-bold text-emerald-100 hover:brightness-115 transition cursor-pointer whitespace-nowrap"
                >
                  <Play className="w-3 h-3 text-emerald-300" />
                  Testar Noviço M (2.5D)
                </button>
              )}
              {mageMaleReady && studioEntryKey !== mageMaleKey && (
                <button
                  type="button"
                  onClick={() => {
                    setStudioEntryKey(mageMaleKey);
                    setStudioAnim('walk');
                    setStudioDir('SW');
                    setStudioHeadId((prev) => prev || 'male_01');
                  }}
                  className="flex items-center gap-1 rounded-md border border-violet-400/70 bg-[#271b46] px-2 py-0.5 text-[11px] font-bold text-violet-100 hover:brightness-115 transition cursor-pointer whitespace-nowrap"
                >
                  <Play className="w-3 h-3 text-violet-300" />
                  Testar Mago M (2.5D)
                </button>
              )}
              {archerMaleReady && studioEntryKey !== archerMaleKey && (
                <button
                  type="button"
                  onClick={() => {
                    setStudioEntryKey(archerMaleKey);
                    setStudioAnim('walk');
                    setStudioDir('SW');
                    setStudioHeadId((prev) => prev || 'male_01');
                  }}
                  className="flex items-center gap-1 rounded-md border border-lime-400/70 bg-[#1d341c] px-2 py-0.5 text-[11px] font-bold text-lime-100 hover:brightness-115 transition cursor-pointer whitespace-nowrap"
                >
                  <Play className="w-3 h-3 text-lime-300" />
                  Testar Arqueiro M (2.5D)
                </button>
              )}
              {gunslingerMaleReady && studioEntryKey !== gunslingerMaleKey && (
                <button
                  type="button"
                  onClick={() => {
                    setStudioEntryKey(gunslingerMaleKey);
                    setStudioAnim('walk');
                    setStudioDir('SW');
                    setStudioHeadId((prev) => prev || 'male_01');
                  }}
                  className="flex items-center gap-1 rounded-md border border-amber-400/70 bg-[#36261a] px-2 py-0.5 text-[11px] font-bold text-amber-100 hover:brightness-115 transition cursor-pointer whitespace-nowrap"
                >
                  <Play className="w-3 h-3 text-amber-300" />
                  Testar Justiceiro M (2.5D)
                </button>
              )}
              {merchantMaleReady && studioEntryKey !== merchantMaleKey && (
                <button
                  type="button"
                  onClick={() => {
                    setStudioEntryKey(merchantMaleKey);
                    setStudioAnim('walk');
                    setStudioDir('SW');
                    setStudioHeadId((prev) => prev || 'male_01');
                  }}
                  className="flex items-center gap-1 rounded-md border border-orange-400/70 bg-[#3b2416] px-2 py-0.5 text-[11px] font-bold text-orange-100 hover:brightness-115 transition cursor-pointer whitespace-nowrap"
                >
                  <Play className="w-3 h-3 text-orange-300" />
                  Testar Mercador M (2.5D)
                </button>
              )}
              {taekwonMaleReady && studioEntryKey !== taekwonMaleKey && (
                <button
                  type="button"
                  onClick={() => {
                    setStudioEntryKey(taekwonMaleKey);
                    setStudioAnim('walk');
                    setStudioDir('SW');
                    setStudioHeadId((prev) => prev || 'male_01');
                  }}
                  className="flex items-center gap-1 rounded-md border border-rose-400/70 bg-[#3b1823] px-2 py-0.5 text-[11px] font-bold text-rose-100 hover:brightness-115 transition cursor-pointer whitespace-nowrap"
                >
                  <Play className="w-3 h-3 text-rose-300" />
                  Testar Taekwon M (2.5D)
                </button>
              )}
              {thiefMaleReady && studioEntryKey !== thiefMaleKey && (
                <button
                  type="button"
                  onClick={() => {
                    setStudioEntryKey(thiefMaleKey);
                    setStudioAnim('walk');
                    setStudioDir('SW');
                    setStudioHeadId((prev) => prev || 'male_01');
                  }}
                  className="flex items-center gap-1 rounded-md border border-indigo-400/70 bg-[#1e1d44] px-2 py-0.5 text-[11px] font-bold text-indigo-100 hover:brightness-115 transition cursor-pointer whitespace-nowrap"
                >
                  <Play className="w-3 h-3 text-indigo-300" />
                  Testar Gatuno M (2.5D)
                </button>
              )}
              {fabreMonsterReady && studioEntryKey !== fabreMonsterKey && (
                <button
                  type="button"
                  onClick={() => {
                    setStudioEntryKey(fabreMonsterKey);
                    setStudioAnim('walk');
                    setStudioDir('SW');
                  }}
                  className="flex items-center gap-1 rounded-md border border-green-400/70 bg-[#16361f] px-2 py-0.5 text-[11px] font-bold text-green-100 hover:brightness-115 transition cursor-pointer whitespace-nowrap"
                >
                  <Play className="w-3 h-3 text-green-300" />
                  Testar Fabre (2.5D)
                </button>
              )}
              {poringMonsterReady && studioEntryKey !== poringMonsterKey && (
                <button
                  type="button"
                  onClick={() => {
                    setStudioEntryKey(poringMonsterKey);
                    setStudioAnim('walk');
                    setStudioDir('SW');
                  }}
                  className="flex items-center gap-1 rounded-md border border-pink-300/75 bg-[#3e1c2e] px-2 py-0.5 text-[11px] font-bold text-pink-100 hover:brightness-115 transition cursor-pointer whitespace-nowrap"
                >
                  <Play className="w-3 h-3 text-pink-300" />
                  Testar Poring (2.5D)
                </button>
              )}
              {angelingMonsterReady && studioEntryKey !== angelingMonsterKey && (
                <button
                  type="button"
                  onClick={() => {
                    setStudioEntryKey(angelingMonsterKey);
                    setStudioAnim('walk');
                    setStudioDir('SW');
                  }}
                  className="flex items-center gap-1 rounded-md border border-amber-300/80 bg-[#3d2d14] px-2 py-0.5 text-[11px] font-bold text-amber-100 hover:brightness-115 transition cursor-pointer whitespace-nowrap"
                >
                  <Play className="w-3 h-3 text-amber-300" />
                  Testar Angeling 2×2 (2.5D)
                </button>
              )}
              {lunaticoMonsterReady && studioEntryKey !== lunaticoMonsterKey && (
                <button
                  type="button"
                  onClick={() => {
                    setStudioEntryKey(lunaticoMonsterKey);
                    setStudioAnim('walk');
                    setStudioDir('SW');
                  }}
                  className="flex items-center gap-1 rounded-md border border-slate-200/80 bg-[#2a3142] px-2 py-0.5 text-[11px] font-bold text-slate-100 hover:brightness-115 transition cursor-pointer whitespace-nowrap"
                >
                  <Play className="w-3 h-3 text-rose-200" />
                  Testar Lunático (2.5D)
                </button>
              )}
              {pupaMonsterReady && studioEntryKey !== pupaMonsterKey && (
                <button
                  type="button"
                  onClick={() => {
                    setStudioEntryKey(pupaMonsterKey);
                    setStudioAnim('idle');
                    setStudioDir('SW');
                  }}
                  className="flex items-center gap-1 rounded-md border border-amber-700/80 bg-[#362328] px-2 py-0.5 text-[11px] font-bold text-amber-100 hover:brightness-115 transition cursor-pointer whitespace-nowrap"
                >
                  <Play className="w-3 h-3 text-lime-300" />
                  Testar Pupa (2.5D)
                </button>
              )}
              {chonchonMonsterReady && studioEntryKey !== chonchonMonsterKey && (
                <button
                  type="button"
                  onClick={() => {
                    setStudioEntryKey(chonchonMonsterKey);
                    setStudioAnim('walk');
                    setStudioDir('SW');
                  }}
                  className="flex items-center gap-1 rounded-md border border-sky-300/75 bg-[#1e2d3b] px-2 py-0.5 text-[11px] font-bold text-sky-100 hover:brightness-115 transition cursor-pointer whitespace-nowrap"
                >
                  <Play className="w-3 h-3 text-amber-300" />
                  Testar Chonchon (2.5D)
                </button>
              )}
              {rockerMonsterReady && studioEntryKey !== rockerMonsterKey && (
                <button
                  type="button"
                  onClick={() => {
                    setStudioEntryKey(rockerMonsterKey);
                    setStudioAnim('idle');
                    setStudioDir('SW');
                  }}
                  className="flex items-center gap-1 rounded-md border border-lime-400/75 bg-[#1f331c] px-2 py-0.5 text-[11px] font-bold text-lime-100 hover:brightness-115 transition cursor-pointer whitespace-nowrap"
                >
                  <Play className="w-3 h-3 text-lime-300" />
                  Testar Rocker (2.5D)
                </button>
              )}
              {mandragoraMonsterReady && studioEntryKey !== mandragoraMonsterKey && (
                <button
                  type="button"
                  onClick={() => {
                    setStudioEntryKey(mandragoraMonsterKey);
                    setStudioAnim('attack');
                    setStudioDir('SW');
                  }}
                  className="flex items-center gap-1 rounded-md border border-rose-400/75 bg-[#361e26] px-2 py-0.5 text-[11px] font-bold text-rose-100 hover:brightness-115 transition cursor-pointer whitespace-nowrap"
                >
                  <Play className="w-3 h-3 text-emerald-300" />
                  Testar Mandrágora (2.5D)
                </button>
              )}
              {femaleAtlasEntry && (
                <>
                  <input
                    ref={femaleAtlasInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      void handleSingleUpload(femaleAtlasEntry, e.target.files?.[0]);
                      e.target.value = '';
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => femaleAtlasInputRef.current?.click()}
                    className="flex items-center gap-1 rounded-md border border-pink-400/55 bg-[#2d1838] px-2 py-0.5 text-[11px] font-bold text-pink-200 hover:brightness-115 transition cursor-pointer whitespace-nowrap"
                    title="Envie uma folha multi-linha de cabeças femininas estilo RO para extrair automaticamente todos os cabelos"
                  >
                    <Upload className="w-3 h-3 text-pink-300" />
                    {femaleAtlasResolved?.source !== 'missing'
                      ? 'Trocar Atlas Cabeças F'
                      : 'Enviar Atlas Cabeças F'}
                  </button>
                </>
              )}
            </div>
            <p className="text-xs text-[#b5cae8] leading-relaxed">
              Nenhum sprite é gerado automaticamente. Envie seus sprites diretamente aqui (salvos no navegador para teste imediato) ou coloque os arquivos PNG/WebP na pasta <code className="font-mono text-[#f4cc6c]">public/sprites/</code> usando o caminho indicado em cada card.
            </p>
          </div>

          {/* Global Visual Preferences: 2.5D vs 3D + Pixel Art vs Smooth */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center rounded-lg border border-[#355382] bg-[#0b1424] p-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => setArenaRenderMode('billboard_25d')}
                className={`flex items-center gap-1 rounded-md px-2.5 py-1 font-semibold transition cursor-pointer whitespace-nowrap ${
                  arenaRenderMode === 'billboard_25d'
                    ? 'bg-gradient-to-b from-[#3b72c9] to-[#265094] text-white shadow'
                    : 'text-[#9ab4da] hover:text-white'
                }`}
                title="Exibe sprites 2.5D estilo Ragnarok na arena 3D (usa modelo 3D quando o sprite estiver em falta)"
              >
                <Layers className="w-3 h-3" />
                Arena 2.5D
              </button>
              <button
                type="button"
                onClick={() => setArenaRenderMode('models_3d')}
                className={`flex items-center gap-1 rounded-md px-2.5 py-1 font-semibold transition cursor-pointer whitespace-nowrap ${
                  arenaRenderMode === 'models_3d'
                    ? 'bg-gradient-to-b from-[#3b72c9] to-[#265094] text-white shadow'
                    : 'text-[#9ab4da] hover:text-white'
                }`}
                title="Mantém todos os bonecos em 3D na arena, usando os sprites nos menus, retratos e HUD"
              >
                <Box className="w-3 h-3" />
                Modelos 3D
              </button>
            </div>

            <div className="flex items-center rounded-lg border border-[#355382] bg-[#0b1424] p-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => setSpriteSmoothing('pixelated')}
                className={`rounded-md px-2.5 py-1 font-semibold transition cursor-pointer whitespace-nowrap ${
                  spriteSmoothing === 'pixelated'
                    ? 'bg-[#e0b24c] text-[#171104]'
                    : 'text-[#9ab4da] hover:text-white'
                }`}
                title="Renderização nítida sem borrão (ideal para pixel art clássica)"
              >
                Pixel Art
              </button>
              <button
                type="button"
                onClick={() => setSpriteSmoothing('smooth')}
                className={`rounded-md px-2.5 py-1 font-semibold transition cursor-pointer whitespace-nowrap ${
                  spriteSmoothing === 'smooth'
                    ? 'bg-[#e0b24c] text-[#171104]'
                    : 'text-[#9ab4da] hover:text-white'
                }`}
                title="Renderização suavizada (ideal para ilustrações HD)"
              >
                Arte Suave
              </button>
            </div>

            <div
              className="flex items-center rounded-lg border border-[#355382] bg-[#0b1424] p-0.5 text-[11px]"
              title="Velocidade da animação/movimentação dos sprites na arena 2.5D e no estúdio (prévia desta aba roda 50% mais devagar)"
            >
              <span className="flex items-center gap-1 px-2 text-[#9ab4da] font-semibold whitespace-nowrap">
                <Gauge className="w-3 h-3 text-[#f4cc6c]" />
                Vel. Sprite
              </span>
              {SPRITE_ANIM_SPEED_OPTIONS.map((spd) => (
                <button
                  key={spd}
                  type="button"
                  onClick={() => setSpriteAnimSpeed(spd)}
                  className={`rounded-md px-2 py-1 font-mono font-bold tabular-nums transition cursor-pointer whitespace-nowrap ${
                    spriteAnimSpeed === spd
                      ? 'bg-[#e0b24c] text-[#171104]'
                      : 'text-[#9ab4da] hover:text-white'
                  }`}
                >
                  {spd}×
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Completion Progress Bar */}
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <span className="font-mono font-bold text-[#e6f0ff] tabular-nums">
              Progresso Geral: {stats.loaded}/{stats.total} ({stats.pct}%)
            </span>
            <span className="font-mono text-[#9ab4da] tabular-nums">
              Upload Local: {stats.localCount} · Pasta Pública: {stats.publicCount} · Em falta: {stats.missing}
            </span>
          </div>
          <div className="h-2 w-full rounded-full bg-[#0a1324] border border-[#2a436e] overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-[#38bdf8] via-[#60a5fa] to-[#f4cc6c] transition-all duration-300"
              style={{ width: `${stats.pct}%` }}
            />
          </div>
        </div>

        {/* Batch Upload Dropzone + Workflow Action Buttons */}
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
          className={`rounded-lg border-2 border-dashed p-3 flex flex-wrap items-center justify-between gap-3 transition ${
            batchDragActive
              ? 'border-[#f4cc6c] bg-[#1e3761]/80'
              : 'border-[#37588a] bg-[#0e1a2e]/75'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-[220px] flex-1">
            <Upload className="w-4 h-4 text-[#60a5fa] shrink-0" />
            <div className="text-xs text-[#c7d9f2]">
              <strong className="text-white">Importação em Lote:</strong> arraste vários PNGs/WebPs para cá (ex.:{' '}
              <code className="font-mono text-[#f4cc6c]">poring.png</code>,{' '}
              <code className="font-mono text-[#f4cc6c]">swordsman.png</code>,{' '}
              <code className="font-mono text-[#f4cc6c]">mage_fireball.png</code>) para vincular automaticamente.
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <input
              ref={batchInputRef}
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={(e) => {
                void handleBatchFiles(e.target.files);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => batchInputRef.current?.click()}
              className="flex items-center gap-1.5 rounded-lg bg-gradient-to-b from-[#3b72c9] to-[#265094] border border-[#6ca0f2]/60 px-3 py-1.5 text-xs font-bold text-white hover:brightness-110 transition cursor-pointer whitespace-nowrap shrink-0"
            >
              <Upload className="w-3.5 h-3.5" />
              Enviar em Lote
            </button>

            <button
              type="button"
              onClick={() => setPublishModalOpen(true)}
              className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold transition cursor-pointer whitespace-nowrap shrink-0 ${
                pendingServerCount > 0
                  ? 'border-emerald-400/70 bg-gradient-to-b from-emerald-600 to-emerald-700 text-white hover:brightness-110'
                  : 'border-emerald-400/40 bg-emerald-950/35 text-emerald-200 hover:bg-emerald-900/45'
              }`}
              title="Publicar todos os sprites, sons e calibrações salvos no navegador diretamente no servidor"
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
              onClick={() => void handleScanPublic()}
              disabled={isScanningPublic}
              className="flex items-center gap-1.5 rounded-lg border border-[#3d5f94] bg-[#162744] px-2.5 py-1.5 text-xs font-semibold text-[#d9e7fa] hover:bg-[#1e3459] disabled:opacity-60 transition cursor-pointer whitespace-nowrap shrink-0"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 text-sky-300 ${isScanningPublic ? 'animate-spin' : ''}`}
              />
              {isScanningPublic
                ? `Verificando ${scanProgress.checked}/${scanProgress.total}...`
                : 'Reescanear public/sprites'}
            </button>

            <button
              type="button"
              onClick={handleExportMissingCsv}
              className="flex items-center gap-1.5 rounded-lg border border-emerald-400/45 bg-emerald-950/40 px-2.5 py-1.5 text-xs font-semibold text-emerald-200 hover:bg-emerald-900/50 transition cursor-pointer whitespace-nowrap"
              title="Baixar planilha CSV com todos os sprites ainda em falta e seus caminhos exatos"
            >
              <Download className="w-3.5 h-3.5 text-emerald-300" />
              Checklist CSV
            </button>

            {stats.localCount > 0 && (
              <button
                type="button"
                onClick={handleExportLocalPack}
                className="flex items-center gap-1.5 rounded-lg border border-amber-400/45 bg-amber-950/35 px-2.5 py-1.5 text-xs font-semibold text-amber-200 hover:bg-amber-900/45 transition cursor-pointer whitespace-nowrap"
                title="Exportar todos os sprites enviados localmente em um arquivo JSON de backup"
              >
                <FolderOpen className="w-3.5 h-3.5 text-amber-300" />
                Backup ({stats.localCount})
              </button>
            )}

            <input
              ref={packImportInputRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={(e) => {
                void handleImportPackJson(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => packImportInputRef.current?.click()}
              className="flex items-center gap-1 rounded-lg border border-[#3d5f94] bg-[#162744] px-2.5 py-1.5 text-xs font-semibold text-[#c5d9f5] hover:bg-[#1e3459] transition cursor-pointer whitespace-nowrap"
              title="Restaurar pacote JSON de sprites"
            >
              Restaurar JSON
            </button>

            {stats.localCount > 0 && (
              <button
                type="button"
                onClick={() => {
                  void clearAllLocalSprites();
                  setFeedbackBanner({
                    kind: 'info',
                    text: 'Uploads locais removidos do navegador.',
                  });
                }}
                className="flex items-center gap-1 rounded-lg border border-rose-500/45 bg-rose-950/35 px-2 py-1.5 text-xs font-semibold text-rose-200 hover:bg-rose-900/45 transition cursor-pointer whitespace-nowrap"
                title="Limpar todos os uploads salvos no navegador"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {feedbackBanner && (
          <div
            className={`rounded-lg border px-3 py-2 text-xs flex items-center justify-between gap-2 ${
              feedbackBanner.kind === 'success'
                ? 'border-emerald-400/50 bg-emerald-950/45 text-emerald-200'
                : feedbackBanner.kind === 'error'
                  ? 'border-rose-400/50 bg-rose-950/45 text-rose-200'
                  : 'border-sky-400/45 bg-sky-950/45 text-sky-200'
            }`}
          >
            <span>{feedbackBanner.text}</span>
            <button
              type="button"
              onClick={() => setFeedbackBanner(null)}
              className="text-[11px] font-bold opacity-75 hover:opacity-100 cursor-pointer"
            >
              Fechar
            </button>
          </div>
        )}
      </div>

      {/* Category Cards & Filters */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-2">
        <button
          type="button"
          onClick={() => {
            setCategoryFilter('all');
            setSubcategoryFilter('all');
          }}
          className={`rounded-lg border p-2.5 text-left transition cursor-pointer ${
            categoryFilter === 'all'
              ? 'border-[#f4cc6c] bg-[#1d345c] text-white shadow'
              : 'border-[#2d4773] bg-[#111e36] text-[#a7c0e3] hover:border-[#4b72b0]'
          }`}
        >
          <div className="text-xs font-bold">Todas as Categorias</div>
          <div className="mt-0.5 font-mono text-[11px] text-[#f4cc6c] tabular-nums">
            {stats.missing} em falta · {stats.loaded}/{stats.total}
          </div>
        </button>

        {SPRITE_CATEGORY_ORDER.map((catId) => {
          const meta = SPRITE_CATEGORY_META[catId];
          const c = categoryCounts[catId];
          const isSelected = categoryFilter === catId;
          return (
            <button
              key={catId}
              type="button"
              onClick={() => {
                setCategoryFilter(catId);
                setSubcategoryFilter('all');
              }}
              className={`rounded-lg border p-2.5 text-left transition cursor-pointer ${
                isSelected
                  ? 'border-[#f4cc6c] bg-[#1d345c] text-white shadow'
                  : 'border-[#2d4773] bg-[#111e36] text-[#a7c0e3] hover:border-[#4b72b0]'
              }`}
            >
              <div className="flex items-center gap-1.5 text-xs font-bold">
                <span
                  className="w-2 h-2 rounded-full shrink-0"
                  style={{ backgroundColor: meta.accentHex }}
                />
                <span className="truncate">{meta.shortLabel}</span>
              </div>
              <div className="mt-0.5 font-mono text-[11px] text-[#9cb6db] tabular-nums">
                {c.missing} em falta · {c.loaded}/{c.total}
              </div>
            </button>
          );
        })}
      </div>

      {/* Filter Bar: Search + Subcategory + Status */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-3.5 h-3.5 text-[#7d9bc7] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por nome, ID, habilidade ou caminho (ex.: poring, espada, mage)..."
            className="w-full rounded-lg border border-[#355382] bg-[#0b1424] pl-8 pr-3 py-1.5 text-xs text-[#f0f6ff] placeholder:text-[#6f8ab5] focus:border-[#f4cc6c] focus:outline-none"
          />
        </div>

        <select
          value={subcategoryFilter}
          onChange={(e) => setSubcategoryFilter(e.target.value)}
          className="rounded-lg border border-[#355382] bg-[#0b1424] px-2.5 py-1.5 text-xs text-[#dce9fc] focus:border-[#f4cc6c] focus:outline-none"
        >
          <option value="all">Todas subcategorias ({subcategories.length})</option>
          {subcategories.map((sub) => (
            <option key={sub} value={sub}>
              {sub}
            </option>
          ))}
        </select>

        <div className="flex rounded-lg border border-[#355382] bg-[#0b1424] p-0.5 text-xs">
          {(
            [
              ['missing', 'Em falta'],
              ['loaded', 'Carregados'],
              ['all', 'Todos'],
            ] as const
          ).map(([val, label]) => (
            <button
              key={val}
              type="button"
              onClick={() => setStatusFilter(val)}
              className={`rounded-md px-2.5 py-1 font-semibold transition cursor-pointer whitespace-nowrap ${
                statusFilter === val
                  ? 'bg-[#e0b24c] text-[#171104]'
                  : 'text-[#9ab4da] hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <span className="font-mono text-[11px] text-[#9cb6db] tabular-nums">
          {filteredEntries.length} exibidos
        </span>
      </div>

      {/* Entries Grid */}
      {filteredEntries.length === 0 ? (
        <div className="ro-subpanel rounded-xl p-8 text-center space-y-1.5">
          <Sparkles className="w-6 h-6 text-[#f4cc6c] mx-auto" />
          <div className="font-display text-sm font-bold text-[#f7e7ba]">
            {statusFilter === 'missing' && search === ''
              ? 'Todos os sprites deste filtro já estão carregados!'
              : 'Nenhum sprite encontrado com os filtros atuais.'}
          </div>
          <p className="text-xs text-[#9cb6db]">
            Ajuste a busca ou alterne entre &ldquo;Em falta&rdquo;, &ldquo;Carregados&rdquo; e &ldquo;Todos&rdquo;.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5">
          {filteredEntries.map((entry) => {
            const resolved = resolve(entry.key);
            const isLoaded = resolved.source !== 'missing';
            const isDragOver = dragOverKey === entry.key;
            const show25d = preview25dKey === entry.key && isLoaded && entry.isBillboard;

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
                className={`rounded-xl border p-3 transition flex flex-col justify-between gap-2.5 ${
                  isDragOver
                    ? 'border-[#f4cc6c] bg-[#1e3864]'
                    : isLoaded
                      ? 'border-emerald-500/50 bg-[#12223d]'
                      : 'border-[#2f4a78] bg-[#101c33] hover:border-[#4d75b5]'
                }`}
              >
                <div className="flex items-start gap-3">
                  {/* Sprite Preview Box */}
                  <div
                    className={`relative shrink-0 rounded-lg border overflow-hidden flex items-center justify-center ${
                      entry.aspect === 'wide' ? 'w-24 h-14' : 'w-16 h-16'
                    } ${
                      isLoaded
                        ? 'border-emerald-400/60 ro-checkerboard'
                        : 'border-dashed border-[#44679e] bg-[#0b1526]'
                    }`}
                  >
                    {show25d && resolved.url ? (
                      <div className="relative w-full h-full bg-gradient-to-b from-[#1e3a63] via-[#1c4b47] to-[#274a32] flex items-end justify-center pb-1">
                        <div className="absolute bottom-1 w-10 h-2.5 rounded-full bg-black/45 blur-[1px]" />
                        {entry.sheetMode ? (
                          <CroppedSpriteCanvas
                            bodyUrl={resolved.url}
                            bodyMode={entry.sheetMode}
                            bodyRowIndex={resolved.atlasRow}
                            animState="walk"
                            dir8="SW"
                            animated
                            animSpeed={tabPreviewAnimSpeed}
                            pixelated={spriteSmoothing === 'pixelated'}
                            canvasSize={96}
                            className="relative z-10 w-full h-full"
                          />
                        ) : (
                          <img
                            src={resolved.url}
                            alt={entry.name}
                            className={`relative z-10 max-h-[90%] max-w-[90%] object-contain ${
                              spriteSmoothing === 'pixelated' ? 'sprite-pixelated' : ''
                            }`}
                          />
                        )}
                      </div>
                    ) : resolved.url ? (
                      entry.sheetMode ? (
                        <CroppedSpriteCanvas
                          bodyUrl={resolved.url}
                          bodyMode={entry.sheetMode}
                          bodyRowIndex={resolved.atlasRow}
                          animState="idle"
                          dir8="S"
                          pixelated={spriteSmoothing === 'pixelated'}
                          canvasSize={96}
                          className="w-full h-full p-0.5"
                        />
                      ) : (
                        <img
                          src={resolved.url}
                          alt={entry.name}
                          className={`w-full h-full object-contain p-1 ${
                            spriteSmoothing === 'pixelated' ? 'sprite-pixelated' : ''
                          }`}
                        />
                      )
                    ) : (
                      <div className="flex flex-col items-center justify-center text-center px-1">
                        <ImagePlus
                          className="w-4 h-4 mb-0.5 opacity-80"
                          style={{ color: entry.accentHex ?? '#60a5fa' }}
                        />
                        <span className="font-mono text-[9px] text-[#7fa4d8] tabular-nums">
                          {entry.recommendedSize}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Metadata */}
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-start justify-between gap-1.5">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <div className="font-semibold text-xs text-[#f2f7ff] leading-snug truncate">
                          {entry.name}
                        </div>
                        {entry.sheetMode === 'monster' &&
                          hasCustomMonsterSlicerConfig(entry.key) && (
                            <span
                              title="Recorte personalizado salvo para este monstro"
                              className="shrink-0 font-mono text-[9px] font-bold text-emerald-200 bg-emerald-500/20 border border-emerald-400/45 rounded px-1 py-0.2"
                            >
                              Calibrado
                            </span>
                          )}
                      </div>
                      <span
                        className={`font-mono text-[10px] font-bold shrink-0 ${
                          resolved.source === 'local'
                            ? 'text-sky-300'
                            : resolved.source === 'builtin'
                              ? 'text-[#f4cc6c]'
                              : resolved.source === 'public'
                                ? 'text-emerald-300'
                                : 'text-amber-300'
                        }`}
                      >
                        {resolved.source === 'local'
                          ? 'Upload'
                          : resolved.source === 'builtin'
                            ? 'Integrado'
                            : resolved.source === 'public'
                              ? 'Pasta'
                              : 'Em falta'}
                      </span>
                    </div>

                    <div className="text-[10px] text-[#8fadcf] leading-tight">
                      {entry.subcategory} ·{' '}
                      <span className="font-mono text-[#c8dcf7] tabular-nums">
                        {entry.recommendedSize}
                      </span>
                      {entry.tags && entry.tags.length > 0
                        ? ` · ${entry.tags.slice(0, 2).join(' · ')}`
                        : ''}
                    </div>

                    <p className="text-[10px] text-[#9cb6db] leading-snug line-clamp-2">
                      {entry.usageHint}
                    </p>
                  </div>
                </div>

                {/* Expected Public Path + Controls */}
                <div className="space-y-1.5 pt-1.5 border-t border-[#22385e]">
                  <div className="flex items-center justify-between gap-1.5 rounded bg-[#0a1324] border border-[#243b63] px-2 py-1">
                    <code className="font-mono text-[10px] text-[#b9d0ef] truncate">
                      public/{entry.publicPath}
                    </code>
                    <button
                      type="button"
                      onClick={() => void handleCopyPath(entry)}
                      title="Copiar caminho do arquivo"
                      className="text-[#8cb2e8] hover:text-[#f4cc6c] transition cursor-pointer shrink-0"
                    >
                      {copiedKey === entry.key ? (
                        <Check className="w-3.5 h-3.5 text-emerald-300" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-1.5">
                    <label className="flex-1 flex items-center justify-center gap-1.5 rounded-md border border-[#3d629c] bg-[#182d52] hover:bg-[#223e70] px-2.5 py-1 text-[11px] font-semibold text-[#e6f0ff] transition cursor-pointer">
                      <Upload className="w-3 h-3 text-[#f4cc6c]" />
                      {isLoaded ? 'Substituir PNG' : 'Enviar Sprite'}
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          void handleSingleUpload(entry, e.target.files?.[0]);
                          e.target.value = '';
                        }}
                      />
                    </label>

                    {isLoaded && entry.isBillboard && (
                      <>
                        <button
                          type="button"
                          onClick={() => openStudioForEntry(entry)}
                          title={
                            entry.sheetMode === 'monster'
                              ? 'Abrir Estúdio 2.5D e Recortador Visual da Folha'
                              : 'Abrir Estúdio de Animação 2.5D (8 direções + encaixe de cabeça)'
                          }
                          className={`flex items-center gap-1 rounded-md border px-2 py-1 text-[10px] font-bold transition cursor-pointer ${
                            studioEntryKey === entry.key
                              ? 'border-[#f4cc6c] bg-[#e0b24c] text-[#171104]'
                              : 'border-[#3d629c] bg-[#132442] text-[#f7e7ba] hover:border-[#f4cc6c]'
                          }`}
                        >
                          {entry.sheetMode === 'monster' ? (
                            <>
                              <Scissors className="w-2.5 h-2.5" />
                              Recortar
                            </>
                          ) : (
                            <>
                              <Play className="w-2.5 h-2.5" />
                              Testar
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setPreview25dKey((prev) =>
                              prev === entry.key ? null : entry.key,
                            )
                          }
                          title="Alternar prévia animada no card"
                          className={`rounded-md border px-2 py-1 text-[10px] font-bold transition cursor-pointer ${
                            show25d
                              ? 'border-sky-400 bg-sky-500/30 text-sky-100'
                              : 'border-[#3d629c] bg-[#132442] text-[#b9d0ef] hover:text-white'
                          }`}
                        >
                          2.5D
                        </button>
                      </>
                    )}

                    {resolved.source === 'local' && (
                      <button
                        type="button"
                        onClick={() => void removeLocalSprite(entry.key)}
                        title="Remover upload local"
                        className="rounded-md border border-rose-500/45 bg-rose-950/35 p-1 text-rose-300 hover:bg-rose-900/50 transition cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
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
