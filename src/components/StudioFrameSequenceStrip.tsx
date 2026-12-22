import React, { useEffect, useMemo, useRef } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  FlipHorizontal2,
  Pause,
  Play,
  RotateCcw,
} from 'lucide-react';
import {
  AnalyzedSpriteSheet,
  CameraDir8,
  cameraDir8ToResolved,
  getCachedLoadedImage,
  getSpriteSheetClip,
  getSpriteSheetEnvelope,
  SpriteAnimState,
  SpriteFrameBox,
} from '../game/spriteSheetAnalyzer';

interface StudioFrameSequenceStripProps {
  spriteName: string;
  sheet: AnalyzedSpriteSheet | null;
  sourceUrl: string | null;
  animState: SpriteAnimState;
  animLabel: string;
  dir8: CameraDir8;
  pixelated: boolean;
  liveFrameIndex: number;
  pinnedFrameIndex: number | null;
  flippedIndices: number[];
  totalSpriteFlippedCount: number;
  noticeText?: string | null;
  targetMode?: 'body' | 'head';
  hasEquippedHead?: boolean;
  equippedHeadName?: string;
  onChangeTargetMode?: (mode: 'body' | 'head') => void;
  onPinFrame: (frameIndex: number) => void;
  onTogglePlayPause: (currentIndex: number) => void;
  onStepFrame: (delta: -1 | 1, frameCount: number, currentIndex: number) => void;
  onToggleFlipFrame: (frameIndex: number) => void;
  onClearDirFlips: () => void;
}

const FrameThumbCanvas: React.FC<{
  sheet: AnalyzedSpriteSheet;
  sourceUrl: string;
  frame: SpriteFrameBox;
  flipX: boolean;
  pixelated: boolean;
}> = ({ sheet, sourceUrl, frame, flipX, pixelated }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const drawable: CanvasImageSource | null =
      sheet.processedCanvas ?? getCachedLoadedImage(sourceUrl);
    if (!drawable) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingEnabled = !pixelated;

    const envelope = getSpriteSheetEnvelope(sheet);
    const pad = 6;
    const availW = Math.max(8, canvas.width - pad * 2);
    const availH = Math.max(8, canvas.height - pad * 2);
    const scale = Math.min(
      availW / Math.max(1, envelope.maxWidthPx),
      availH / Math.max(1, envelope.maxHeightPx),
    );
    const drawW = frame.w * scale;
    const drawH = frame.h * scale;
    const drawX = (canvas.width - drawW) / 2;
    const drawY =
      sheet.mode === 'head'
        ? (canvas.height - drawH) / 2
        : canvas.height - pad - drawH;

    ctx.save();
    if (flipX) {
      ctx.translate(drawX + drawW / 2, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(drawable, frame.x, frame.y, frame.w, frame.h, -drawW / 2, drawY, drawW, drawH);
    } else {
      ctx.drawImage(drawable, frame.x, frame.y, frame.w, frame.h, drawX, drawY, drawW, drawH);
    }
    ctx.restore();
  }, [sheet, sourceUrl, frame, flipX, pixelated]);

  return (
    <canvas
      ref={canvasRef}
      width={68}
      height={68}
      className={`w-[68px] h-[68px] block mx-auto ${pixelated ? 'sprite-pixelated' : ''}`}
    />
  );
};

export const StudioFrameSequenceStrip: React.FC<StudioFrameSequenceStripProps> = ({
  spriteName,
  sheet,
  sourceUrl,
  animState,
  animLabel,
  dir8,
  pixelated,
  liveFrameIndex,
  pinnedFrameIndex,
  flippedIndices,
  totalSpriteFlippedCount,
  noticeText = null,
  targetMode = 'body',
  hasEquippedHead = false,
  equippedHeadName,
  onChangeTargetMode,
  onPinFrame,
  onTogglePlayPause,
  onStepFrame,
  onToggleFlipFrame,
  onClearDirFlips,
}) => {
  const clipInfo = useMemo(() => {
    if (!sheet) return null;
    return getSpriteSheetClip(sheet, animState, cameraDir8ToResolved(dir8));
  }, [sheet, animState, dir8]);

  const frames = clipInfo?.frames ?? [];
  const baseFlipX = clipInfo?.baseFlipX ?? false;
  const frameCount = frames.length;
  const isPaused = pinnedFrameIndex !== null;

  const activeIndex =
    frameCount === 0
      ? 0
      : isPaused
        ? Math.max(0, Math.min(frameCount - 1, pinnedFrameIndex))
        : Math.max(0, Math.min(frameCount - 1, liveFrameIndex));

  const flippedSet = useMemo(() => new Set(flippedIndices), [flippedIndices]);
  const isActiveFlipped = flippedSet.has(activeIndex);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (frameCount <= 1) return;
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      onStepFrame(-1, frameCount, activeIndex);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      onStepFrame(1, frameCount, activeIndex);
    }
  };

  return (
    <div
      className="border-t border-[#2c4570] pt-3 space-y-2.5"
      onKeyDown={handleKeyDown}
    >
      {/* Section Header + Unboxed Metadata + Optional Body/Head Target Switch */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs min-w-0">
          <span className="font-bold text-[#f7e7ba] whitespace-nowrap">
            Sequência de Quadros
          </span>
          <span className="text-[#4a6b9e]" aria-hidden="true">
            ·
          </span>
          <span className="text-[#c5daf5] whitespace-nowrap">{animLabel}</span>
          <span className="text-[#4a6b9e]" aria-hidden="true">
            ·
          </span>
          <span className="font-mono font-bold text-[#f4cc6c] whitespace-nowrap">
            {dir8}
          </span>
          {frameCount > 0 && (
            <>
              <span className="text-[#4a6b9e]" aria-hidden="true">
                ·
              </span>
              <span className="font-mono tabular-nums font-bold text-sky-300 whitespace-nowrap">
                {activeIndex + 1}/{frameCount}
              </span>
            </>
          )}
          {flippedIndices.length > 0 && (
            <>
              <span className="text-[#4a6b9e]" aria-hidden="true">
                ·
              </span>
              <span className="font-mono tabular-nums text-amber-300 whitespace-nowrap">
                {flippedIndices.length} invertido{flippedIndices.length > 1 ? 's' : ''} em {dir8}
              </span>
            </>
          )}
          {totalSpriteFlippedCount > flippedIndices.length && (
            <>
              <span className="text-[#4a6b9e]" aria-hidden="true">
                ·
              </span>
              <span className="font-mono tabular-nums text-[#8fadcf] whitespace-nowrap">
                {totalSpriteFlippedCount} no total
              </span>
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {hasEquippedHead && onChangeTargetMode && (
            <div className="flex items-center rounded-lg border border-[#355382] bg-[#0a1324] p-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => onChangeTargetMode('body')}
                className={`rounded-md px-2.5 py-1 font-semibold transition cursor-pointer whitespace-nowrap shrink-0 ${
                  targetMode === 'body'
                    ? 'bg-[#24447a] text-[#f7e7ba]'
                    : 'text-[#9ab4da] hover:text-white'
                }`}
              >
                Corpo
              </button>
              <button
                type="button"
                onClick={() => onChangeTargetMode('head')}
                title={equippedHeadName ? `Inspecionar quadros da cabeça: ${equippedHeadName}` : undefined}
                className={`rounded-md px-2.5 py-1 font-semibold transition cursor-pointer whitespace-nowrap shrink-0 ${
                  targetMode === 'head'
                    ? 'bg-[#24447a] text-[#f7e7ba]'
                    : 'text-[#9ab4da] hover:text-white'
                }`}
              >
                Cabeça
              </button>
            </div>
          )}

          {flippedIndices.length > 0 && (
            <button
              type="button"
              onClick={onClearDirFlips}
              className="flex items-center gap-1 rounded-md border border-[#3a598c] bg-[#142544] px-2.5 py-1 text-[11px] font-semibold text-[#dce9fc] hover:border-amber-300/70 hover:text-white transition cursor-pointer whitespace-nowrap shrink-0"
              title={`Remover todas as inversões horizontais de ${animLabel} na direção ${dir8}`}
            >
              <RotateCcw className="w-3 h-3" />
              Limpar {dir8}
            </button>
          )}
        </div>
      </div>

      {/* Playback Transport, Frame Counter & Horizontal Flip Primary Control */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            disabled={frameCount === 0}
            onClick={() => onTogglePlayPause(activeIndex)}
            className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-45 disabled:cursor-not-allowed ${
              isPaused
                ? 'border-sky-400/70 bg-sky-950/55 text-sky-100 hover:bg-sky-900/60'
                : 'border-[#355382] bg-[#12203a] text-[#dce9fc] hover:border-[#f4cc6c]/70'
            }`}
            title={isPaused ? 'Retomar reprodução da sequência' : 'Pausar e fixar o quadro atual'}
          >
            {isPaused ? (
              <>
                <Play className="w-3.5 h-3.5 text-sky-300" />
                Reproduzir
              </>
            ) : (
              <>
                <Pause className="w-3.5 h-3.5 text-[#f4cc6c]" />
                Pausar / Fixar
              </>
            )}
          </button>

          <div className="flex items-center rounded-lg border border-[#355382] bg-[#0a1324] overflow-hidden">
            <button
              type="button"
              disabled={frameCount <= 1}
              onClick={() => onStepFrame(-1, frameCount, activeIndex)}
              aria-label="Quadro anterior"
              title="Fixar quadro anterior"
              className="px-2 py-1.5 text-[#c8dcf7] hover:bg-[#1a3054] hover:text-white disabled:opacity-35 disabled:cursor-not-allowed transition cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="px-2.5 font-mono text-xs font-bold tabular-nums text-[#f7e7ba] select-none whitespace-nowrap">
              {frameCount > 0 ? `Quadro ${activeIndex + 1}/${frameCount}` : '0/0'}
            </span>
            <button
              type="button"
              disabled={frameCount <= 1}
              onClick={() => onStepFrame(1, frameCount, activeIndex)}
              aria-label="Próximo quadro"
              title="Fixar próximo quadro"
              className="px-2 py-1.5 text-[#c8dcf7] hover:bg-[#1a3054] hover:text-white disabled:opacity-35 disabled:cursor-not-allowed transition cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <button
            type="button"
            disabled={frameCount === 0}
            onClick={() => {
              if (!isPaused) {
                onPinFrame(activeIndex);
              }
              onToggleFlipFrame(activeIndex);
            }}
            className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold transition cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-45 disabled:cursor-not-allowed ${
              isActiveFlipped
                ? 'border-amber-300 bg-amber-500/20 text-amber-100 hover:bg-amber-500/30'
                : 'ro-btn-gold'
            }`}
            title={`Inverter horizontalmente apenas o quadro ${activeIndex + 1}/${frameCount} de ${animLabel} na direção ${dir8} (${spriteName})`}
          >
            <FlipHorizontal2 className="w-3.5 h-3.5 shrink-0" />
            {isActiveFlipped
              ? `Invertido (#${activeIndex + 1}) · Desfazer`
              : `Inverter Horizontal (#${activeIndex + 1})`}
          </button>
        </div>

        <div className="text-[11px] text-[#9ab4da] min-w-0">
          {noticeText ? (
            <span className="font-semibold text-emerald-300">{noticeText}</span>
          ) : (
            <span>
              Clique em uma miniatura para fixar o quadro; a inversão afeta somente{' '}
              <strong className="text-[#f4cc6c]">{dir8}</strong>.
            </span>
          )}
        </div>
      </div>

      {/* Clickable Frame Thumbnail Sequence */}
      {!sheet || !sourceUrl ? (
        <div className="flex gap-2 overflow-x-auto pb-1">
          {[0, 1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="w-[82px] h-[94px] shrink-0 rounded-lg border border-[#243b61] bg-[#0a1324] animate-pulse"
            />
          ))}
        </div>
      ) : (
        <div
          role="listbox"
          aria-label={`Quadros de ${animLabel} na direção ${dir8}`}
          className="flex gap-2 overflow-x-auto pb-1.5 tactical-scroll"
        >
          {frames.map((frame, idx) => {
            const isSelected = idx === activeIndex;
            const isFlipped = flippedSet.has(idx);
            const effectiveFlipX = isFlipped ? !baseFlipX : baseFlipX;

            return (
              <div
                key={`${animState}-${dir8}-${idx}`}
                className={`relative shrink-0 w-[84px] rounded-lg border transition ${
                  isSelected
                    ? isPaused
                      ? 'border-[#f4cc6c] bg-[#1a3054] ring-1 ring-[#f4cc6c]/45'
                      : 'border-sky-400/80 bg-[#14294a]'
                    : isFlipped
                      ? 'border-amber-400/55 bg-[#191d30] hover:border-amber-300'
                      : 'border-[#2c4670] bg-[#0a1324] hover:border-[#4c74b0]'
                }`}
              >
                <button
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  onClick={() => onPinFrame(idx)}
                  className="w-full p-1.5 text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f4cc6c] rounded-lg"
                  title={`Fixar quadro ${idx + 1}/${frameCount}${isFlipped ? ' (invertido horizontalmente)' : ''}`}
                >
                  <div className="rounded bg-[#081020]/70 overflow-hidden">
                    <FrameThumbCanvas
                      sheet={sheet}
                      sourceUrl={sourceUrl}
                      frame={frame}
                      flipX={effectiveFlipX}
                      pixelated={pixelated}
                    />
                  </div>
                  <div className="mt-1 flex items-center justify-between gap-1 px-0.5 font-mono text-[10px] tabular-nums">
                    <span
                      className={
                        isSelected
                          ? 'font-bold text-[#f7e7ba]'
                          : 'font-semibold text-[#9ab4da]'
                      }
                    >
                      #{idx + 1}
                    </span>
                    {isFlipped ? (
                      <span className="flex items-center gap-0.5 font-bold text-amber-300">
                        <FlipHorizontal2 className="w-2.5 h-2.5 shrink-0" />
                        Inv.
                      </span>
                    ) : (
                      <span className="text-[#5e7aa6]">{dir8}</span>
                    )}
                  </div>
                </button>

                {/* Quick flip button directly on the active pinned thumbnail */}
                {isSelected && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (!isPaused) onPinFrame(idx);
                      onToggleFlipFrame(idx);
                    }}
                    aria-label={
                      isFlipped
                        ? `Desfazer inversão horizontal do quadro ${idx + 1}`
                        : `Inverter horizontalmente o quadro ${idx + 1}`
                    }
                    title={
                      isFlipped
                        ? `Desfazer inversão do quadro ${idx + 1}`
                        : `Inverter horizontalmente o quadro ${idx + 1}`
                    }
                    className={`absolute top-1 right-1 rounded p-1 border transition cursor-pointer ${
                      isFlipped
                        ? 'border-amber-300 bg-amber-500/30 text-amber-100 hover:bg-amber-500/45'
                        : 'border-[#3a598c] bg-[#0d1b33]/90 text-[#d8e8ff] hover:border-[#f4cc6c] hover:text-[#f4cc6c]'
                    }`}
                  >
                    <FlipHorizontal2 className="w-3 h-3" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
