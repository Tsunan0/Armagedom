import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Crop,
  FlipHorizontal2,
  Layers,
  RotateCcw,
  Save,
  Scissors,
  SlidersHorizontal,
  Sparkles,
  Undo2,
} from 'lucide-react';
import {
  AnalyzedSpriteSheet,
  DEFAULT_MONSTER_SLICER_CONFIG,
  getCachedLoadedImage,
  MonsterFrontBackMode,
  MonsterSheetSlicerConfig,
  MonsterSlicerPreset,
  SpriteAnimState,
  SpriteFrameBox,
} from '../game/spriteSheetAnalyzer';

interface MonsterSheetSlicerPanelProps {
  spriteUrl: string;
  draft: MonsterSheetSlicerConfig;
  saved: MonsterSheetSlicerConfig;
  hasCustomSaved: boolean;
  previewSheet: AnalyzedSpriteSheet | null;
  activeAnim: SpriteAnimState;
  pixelated: boolean;
  saveNotice: string | null;
  onChangeDraft: (next: MonsterSheetSlicerConfig) => void;
  onSave: () => void;
  onDiscard: () => void;
  onResetAuto: () => void;
}

const PRESET_OPTIONS: Array<{ id: MonsterSlicerPreset; label: string; hint: string }> = [
  { id: 'auto', label: 'Automático', hint: 'Detecta layout RO ou 8 linhas rotuladas' },
  {
    id: 'ro_8row_labeled',
    label: '8 Linhas Rotuladas',
    hint: 'Idle/Walk/Atk (Baixo/Cima) · Cast&Hurt · Dead',
  },
  { id: 'ro_4row', label: 'RO 4 Linhas', hint: 'Parado · Andar · Ataque · Dano/Morte' },
  { id: 'ro_5row', label: 'RO 5 Linhas', hint: 'Parado · Andar · Ataque · Skill · Dano/Morte' },
  { id: 'ro_3row', label: 'RO 3 Linhas', hint: 'Parado/Andar · Ataque · Dano/Morte' },
  { id: 'ro_paired_fb', label: 'Pareadas (F/C)', hint: 'Linhas ímpares = Frente, pares = Costas' },
  { id: 'single_row', label: 'Linha Única', hint: 'Ovos, plantas ou 1 faixa horizontal' },
];

const FB_MODE_OPTIONS: Array<{ id: MonsterFrontBackMode; label: string }> = [
  { id: 'auto', label: 'Automático (detecção inteligente)' },
  { id: 'split_half', label: 'Dividir ao meio (Esq = Frente · Dir = Costas)' },
  { id: 'paired_rows', label: 'Linhas pareadas (ímpar = Frente · par = Costas)' },
  { id: 'single_dir', label: 'Direção única (mesmos quadros p/ Frente e Costas)' },
];

const ANIM_BOX_COLORS: Record<
  'idle' | 'walk' | 'attack' | 'skill' | 'hurtDead',
  { stroke: string; fill: string; label: string; dotClass: string }
> = {
  idle: {
    stroke: '#34d399',
    fill: 'rgba(52, 211, 153, 0.14)',
    label: 'Parado',
    dotClass: 'bg-emerald-400',
  },
  walk: {
    stroke: '#38bdf8',
    fill: 'rgba(56, 189, 248, 0.14)',
    label: 'Andando',
    dotClass: 'bg-sky-400',
  },
  attack: {
    stroke: '#fb7185',
    fill: 'rgba(251, 113, 133, 0.16)',
    label: 'Ataque',
    dotClass: 'bg-rose-400',
  },
  skill: {
    stroke: '#c084fc',
    fill: 'rgba(192, 132, 252, 0.15)',
    label: 'Skill',
    dotClass: 'bg-purple-400',
  },
  hurtDead: {
    stroke: '#fbbf24',
    fill: 'rgba(251, 191, 36, 0.16)',
    label: 'Dano / Caído',
    dotClass: 'bg-amber-400',
  },
};

function configsEqual(
  a: MonsterSheetSlicerConfig,
  b: MonsterSheetSlicerConfig,
): boolean {
  return (
    a.preset === b.preset &&
    a.frontBackMode === b.frontBackMode &&
    Boolean(a.swapFrontBack) === Boolean(b.swapFrontBack) &&
    Boolean(a.flipHorizontal) === Boolean(b.flipHorizontal) &&
    Boolean(a.removeSolidBg) === Boolean(b.removeSolidBg) &&
    (a.bgTolerance ?? 24) === (b.bgTolerance ?? 24) &&
    (a.maxRows ?? 0) === (b.maxRows ?? 0) &&
    (a.rowIdle ?? 0) === (b.rowIdle ?? 0) &&
    (a.rowWalk ?? 0) === (b.rowWalk ?? 0) &&
    (a.rowAttack ?? 0) === (b.rowAttack ?? 0) &&
    (a.rowSkill ?? 0) === (b.rowSkill ?? 0) &&
    (a.rowHurtDead ?? 0) === (b.rowHurtDead ?? 0) &&
    (a.cropTopPct ?? 0) === (b.cropTopPct ?? 0) &&
    (a.cropBottomPct ?? 0) === (b.cropBottomPct ?? 0) &&
    (a.cropLeftPct ?? 0) === (b.cropLeftPct ?? 0) &&
    (a.cropRightPct ?? 0) === (b.cropRightPct ?? 0)
  );
}

const MonsterSheetOverlayCanvas: React.FC<{
  spriteUrl: string;
  sheet: AnalyzedSpriteSheet | null;
  draft: MonsterSheetSlicerConfig;
  activeAnim: SpriteAnimState;
  pixelated: boolean;
}> = ({ spriteUrl, sheet, draft, activeAnim, pixelated }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !sheet) return;
    const source: CanvasImageSource | null =
      sheet.processedCanvas ?? getCachedLoadedImage(spriteUrl);
    if (!source) return;

    const imgW = Math.max(1, sheet.imgWidth);
    const imgH = Math.max(1, sheet.imgHeight);
    const maxW = 680;
    const maxH = 260;
    const scale = Math.min(maxW / imgW, maxH / imgH, 2.2);
    const padLeft = 28;
    const padTop = 8;
    const padRight = 8;
    const padBottom = 8;
    const drawW = Math.max(1, Math.round(imgW * scale));
    const drawH = Math.max(1, Math.round(imgH * scale));

    canvas.width = drawW + padLeft + padRight;
    canvas.height = drawH + padTop + padBottom;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Subtle transparency checkerboard behind the sheet
    const tile = 10;
    for (let y = 0; y < drawH; y += tile) {
      for (let x = 0; x < drawW; x += tile) {
        const dark = ((Math.floor(x / tile) + Math.floor(y / tile)) & 1) === 0;
        ctx.fillStyle = dark ? '#0c1628' : '#12213b';
        ctx.fillRect(
          padLeft + x,
          padTop + y,
          Math.min(tile, drawW - x),
          Math.min(tile, drawH - y),
        );
      }
    }

    ctx.imageSmoothingEnabled = !pixelated;
    ctx.drawImage(source, padLeft, padTop, drawW, drawH);

    // Dim cropped-out margins if sub-region crop is active
    const cropLeftPx = ((draft.cropLeftPct ?? 0) / 100) * drawW;
    const cropRightPx = ((draft.cropRightPct ?? 0) / 100) * drawW;
    const cropTopPx = ((draft.cropTopPct ?? 0) / 100) * drawH;
    const cropBottomPx = ((draft.cropBottomPct ?? 0) / 100) * drawH;

    ctx.fillStyle = 'rgba(4, 8, 18, 0.72)';
    if (cropTopPx > 0) ctx.fillRect(padLeft, padTop, drawW, cropTopPx);
    if (cropBottomPx > 0) {
      ctx.fillRect(padLeft, padTop + drawH - cropBottomPx, drawW, cropBottomPx);
    }
    if (cropLeftPx > 0) {
      ctx.fillRect(
        padLeft,
        padTop + cropTopPx,
        cropLeftPx,
        Math.max(0, drawH - cropTopPx - cropBottomPx),
      );
    }
    if (cropRightPx > 0) {
      ctx.fillRect(
        padLeft + drawW - cropRightPx,
        padTop + cropTopPx,
        cropRightPx,
        Math.max(0, drawH - cropTopPx - cropBottomPx),
      );
    }

    // Draw detected row bands and L1..LN labels on left margin
    const rows = sheet.detectedRows ?? [];
    ctx.font = 'bold 10px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textBaseline = 'middle';
    for (const row of rows) {
      const ry = padTop + row.y0 * scale;
      const rh = Math.max(8, (row.y1 - row.y0) * scale);
      ctx.strokeStyle = 'rgba(148, 179, 224, 0.25)';
      ctx.lineWidth = 1;
      ctx.strokeRect(padLeft + 0.5, ry + 0.5, drawW - 1, rh - 1);

      ctx.fillStyle = '#142544';
      ctx.fillRect(2, ry + rh / 2 - 7, padLeft - 5, 14);
      ctx.strokeStyle = '#36588c';
      ctx.strokeRect(2.5, ry + rh / 2 - 6.5, padLeft - 6, 13);
      ctx.fillStyle = '#f7e7ba';
      ctx.fillText(`L${row.index + 1}`, 6, ry + rh / 2 + 0.5);
    }

    // Deduplicate and draw color-coded boxes for each animation bucket
    const drawBucket = (
      frames: SpriteFrameBox[],
      bucketKey: keyof typeof ANIM_BOX_COLORS,
      isActive: boolean,
    ) => {
      const style = ANIM_BOX_COLORS[bucketKey];
      const seen = new Set<string>();
      for (const f of frames) {
        const k = `${f.x},${f.y},${f.w},${f.h}`;
        if (seen.has(k)) continue;
        seen.add(k);
        const rx = padLeft + f.x * scale;
        const ry = padTop + f.y * scale;
        const rw = Math.max(2, f.w * scale);
        const rh = Math.max(2, f.h * scale);
        ctx.fillStyle = style.fill;
        ctx.fillRect(rx, ry, rw, rh);
        ctx.strokeStyle = style.stroke;
        ctx.lineWidth = isActive ? 2 : 1;
        ctx.strokeRect(rx + 0.5, ry + 0.5, Math.max(1, rw - 1), Math.max(1, rh - 1));
      }
    };

    const idleFrames = sheet.idle.flat();
    const walkFrames = sheet.walk.flat();
    const attackFrames = [...sheet.attackFront, ...sheet.attackBack];
    const skillFrames = [...sheet.skillFront, ...sheet.skillBack];
    const hurtDeadFrames = [
      ...sheet.hitFront,
      ...sheet.hitBack,
      ...sheet.deadFront,
      ...sheet.deadBack,
    ];

    drawBucket(idleFrames, 'idle', activeAnim === 'idle');
    drawBucket(walkFrames, 'walk', activeAnim === 'walk');
    drawBucket(attackFrames, 'attack', activeAnim === 'attack');
    if ((draft.rowSkill ?? 0) > 0 || draft.preset === 'ro_5row') {
      drawBucket(skillFrames, 'skill', activeAnim === 'skill');
    }
    drawBucket(
      hurtDeadFrames,
      'hurtDead',
      activeAnim === 'hit' || activeAnim === 'dead',
    );
  }, [spriteUrl, sheet, draft, activeAnim, pixelated]);

  return (
    <div className="rounded-lg border border-[#2a436e] bg-[#081020] p-2 overflow-x-auto">
      <canvas
        ref={canvasRef}
        className="mx-auto block max-w-full h-auto rounded"
      />
    </div>
  );
};

export const MonsterSheetSlicerPanel: React.FC<MonsterSheetSlicerPanelProps> = ({
  spriteUrl,
  draft,
  saved,
  hasCustomSaved,
  previewSheet,
  activeAnim,
  pixelated,
  saveNotice,
  onChangeDraft,
  onSave,
  onDiscard,
  onResetAuto,
}) => {
  const [showAdvancedCrop, setShowAdvancedCrop] = useState<boolean>(
    () =>
      (draft.cropTopPct ?? 0) > 0 ||
      (draft.cropBottomPct ?? 0) > 0 ||
      (draft.cropLeftPct ?? 0) > 0 ||
      (draft.cropRightPct ?? 0) > 0,
  );

  const hasPending = useMemo(() => !configsEqual(draft, saved), [draft, saved]);
  const detectedRows = previewSheet?.detectedRows ?? [];
  const hasCrop =
    (draft.cropTopPct ?? 0) > 0 ||
    (draft.cropBottomPct ?? 0) > 0 ||
    (draft.cropLeftPct ?? 0) > 0 ||
    (draft.cropRightPct ?? 0) > 0;

  const update = (patch: Partial<MonsterSheetSlicerConfig>) => {
    onChangeDraft({ ...draft, ...patch });
  };

  const rowOptions = useMemo(() => {
    const count = Math.max(detectedRows.length, 8);
    const opts: Array<{ value: number; label: string }> = [];
    for (let i = 1; i <= count; i++) {
      const info = detectedRows.find((r) => r.index === i - 1);
      opts.push({
        value: i,
        label: info ? `L${i} (${info.frames.length}q)` : `L${i}`,
      });
    }
    return opts;
  }, [detectedRows]);

  const parseRowSelect = (val: string): number => {
    if (!val || val === 'auto') return 0;
    const n = Number(val);
    return Number.isFinite(n) && n >= 1 ? Math.round(n) : 0;
  };

  return (
    <div className="rounded-xl border border-[#325184] bg-[#0c162a] p-3.5 space-y-3">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#22395f] pb-2">
        <div className="flex flex-wrap items-center gap-2">
          <Scissors className="w-4 h-4 text-[#f4cc6c]" />
          <span className="text-xs font-bold uppercase tracking-wider text-[#f7e7ba]">
            Recorte da Folha de Monstro (RO)
          </span>
          {previewSheet?.detectedLayoutLabel && (
            <span className="font-mono text-[10px] font-semibold text-sky-200 bg-sky-500/15 border border-sky-400/35 rounded px-1.5 py-0.5">
              {previewSheet.detectedLayoutLabel}
            </span>
          )}
          {hasPending ? (
            <span className="font-mono text-[10px] font-bold text-amber-300 bg-amber-500/15 border border-amber-400/45 rounded px-1.5 py-0.5">
              Alterações pendentes
            </span>
          ) : hasCustomSaved ? (
            <span className="font-mono text-[10px] font-bold text-emerald-300 bg-emerald-500/15 border border-emerald-400/40 rounded px-1.5 py-0.5">
              Recorte calibrado
            </span>
          ) : (
            <span className="font-mono text-[10px] text-[#8fadcf] bg-[#152544] border border-[#2f4b7c] rounded px-1.5 py-0.5">
              Automático
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => setShowAdvancedCrop((v) => !v)}
          className={`flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold transition cursor-pointer ${
            showAdvancedCrop || hasCrop
              ? 'border-[#f4cc6c]/70 bg-[#253c66] text-[#f7e7ba]'
              : 'border-[#33507e] bg-[#12203a] text-[#9cb6db] hover:text-white'
          }`}
        >
          <Crop className="w-3 h-3" />
          Sub-região / Crop {hasCrop ? '(Ativo)' : ''}
        </button>
      </div>

      {/* Visual Sheet Overlay + Color Legend */}
      <div className="space-y-1.5">
        <MonsterSheetOverlayCanvas
          spriteUrl={spriteUrl}
          sheet={previewSheet}
          draft={draft}
          activeAnim={activeAnim}
          pixelated={pixelated}
        />
        <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-[#9cb6db]">
          <div className="flex flex-wrap items-center gap-3">
            {(
              ['idle', 'walk', 'attack', 'skill', 'hurtDead'] as Array<
                keyof typeof ANIM_BOX_COLORS
              >
            ).map((key) => (
              <span key={key} className="inline-flex items-center gap-1">
                <span
                  className={`inline-block w-2 h-2 rounded-sm ${ANIM_BOX_COLORS[key].dotClass}`}
                />
                {ANIM_BOX_COLORS[key].label}
              </span>
            ))}
          </div>
          {previewSheet && (
            <span className="font-mono tabular-nums text-[#8fadcf]">
              {detectedRows.length} linha(s) · {previewSheet.totalFrames} quadro(s)
            </span>
          )}
        </div>
      </div>

      {/* 1-Click Layout Presets */}
      <div className="space-y-1.5">
        <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#9db4d9]">
          <Layers className="w-3.5 h-3.5 text-[#f4cc6c]" />
          Layout da Folha
        </div>
        <div className="flex flex-wrap gap-1.5">
          {PRESET_OPTIONS.map((p) => (
            <button
              key={p.id}
              type="button"
              title={p.hint}
              onClick={() => update({ preset: p.id })}
              className={`rounded-md border px-2.5 py-1 text-[11px] font-bold transition cursor-pointer ${
                draft.preset === p.id
                  ? 'border-[#f4cc6c] bg-[#24447a] text-[#f7e7ba]'
                  : 'border-[#2f4975] bg-[#0f1b30] text-[#9cb6db] hover:text-white'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {/* Front / Back & Flip / Chroma-Key Row */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-center">
        <div className="md:col-span-5 space-y-1">
          <label className="block text-[10px] font-bold uppercase tracking-wider text-[#9db4d9]">
            Divisão Frente / Costas
          </label>
          <select
            value={draft.frontBackMode}
            onChange={(e) =>
              update({ frontBackMode: e.target.value as MonsterFrontBackMode })
            }
            className="w-full rounded-md border border-[#3a598c] bg-[#132442] px-2 py-1.5 text-xs text-[#e6f0ff] focus:outline-none focus:border-[#f4cc6c]"
          >
            {FB_MODE_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-7 flex flex-wrap gap-1.5 pt-3.5">
          <button
            type="button"
            onClick={() => update({ swapFrontBack: !draft.swapFrontBack })}
            className={`flex items-center gap-1 rounded-md border px-2.5 py-1.5 text-[11px] font-bold transition cursor-pointer ${
              draft.swapFrontBack
                ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                : 'border-[#2f4975] bg-[#0f1b30] text-[#9cb6db] hover:text-white'
            }`}
          >
            <RotateCcw className="w-3 h-3" />
            Inverter Frente ↔ Costas
          </button>

          <button
            type="button"
            onClick={() => update({ flipHorizontal: !draft.flipHorizontal })}
            className={`flex items-center gap-1 rounded-md border px-2.5 py-1.5 text-[11px] font-bold transition cursor-pointer ${
              draft.flipHorizontal
                ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                : 'border-[#2f4975] bg-[#0f1b30] text-[#9cb6db] hover:text-white'
            }`}
          >
            <FlipHorizontal2 className="w-3 h-3" />
            Espelhar Horizontal
          </button>

          <button
            type="button"
            onClick={() => update({ removeSolidBg: !draft.removeSolidBg })}
            className={`flex items-center gap-1 rounded-md border px-2.5 py-1.5 text-[11px] font-bold transition cursor-pointer ${
              draft.removeSolidBg
                ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                : 'border-[#2f4975] bg-[#0f1b30] text-[#9cb6db] hover:text-white'
            }`}
          >
            <Sparkles className="w-3 h-3" />
            Remover Fundo Sólido
          </button>
        </div>
      </div>

      {/* Chroma Tolerance Slider when Solid BG Removal is enabled */}
      {draft.removeSolidBg && (
        <div className="flex items-center gap-3 rounded-lg border border-emerald-500/30 bg-emerald-950/20 px-3 py-1.5">
          <span className="text-[11px] font-semibold text-emerald-200 whitespace-nowrap">
            Tolerância de cor do fundo:
          </span>
          <input
            type="range"
            min={6}
            max={90}
            step={2}
            value={draft.bgTolerance ?? 24}
            onChange={(e) => update({ bgTolerance: Number(e.target.value) })}
            className="flex-1 accent-emerald-400"
          />
          <span className="font-mono text-[11px] text-emerald-200 tabular-nums w-8 text-right">
            {draft.bgTolerance ?? 24}
          </span>
        </div>
      )}

      {/* Manual Row Assignment Selectors */}
      <div className="space-y-1.5">
        <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#9db4d9]">
          <SlidersHorizontal className="w-3.5 h-3.5 text-[#f4cc6c]" />
          Atribuição Manual de Linhas (opcional)
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
          {(
            [
              ['rowIdle', 'Parado', 'text-emerald-300'],
              ['rowWalk', 'Andando', 'text-sky-300'],
              ['rowAttack', 'Ataque', 'text-rose-300'],
              ['rowSkill', 'Skill', 'text-purple-300'],
              ['rowHurtDead', 'Dano / Caído', 'text-amber-300'],
              ['maxRows', 'Máx. linhas', 'text-[#c8dcf7]'],
            ] as Array<
              [
                'rowIdle' | 'rowWalk' | 'rowAttack' | 'rowSkill' | 'rowHurtDead' | 'maxRows',
                string,
                string,
              ]
            >
          ).map(([field, label, colorClass]) => {
            const currentVal = draft[field] ?? 0;
            return (
              <label key={field} className="space-y-0.5">
                <span className={`block text-[10px] font-bold ${colorClass}`}>
                  {label}
                </span>
                <select
                  value={currentVal > 0 ? String(currentVal) : 'auto'}
                  onChange={(e) =>
                    update({
                      [field]: parseRowSelect(e.target.value),
                    } as Partial<MonsterSheetSlicerConfig>)
                  }
                  className="w-full rounded border border-[#355485] bg-[#12223f] px-1.5 py-1 text-[11px] text-[#e6f0ff] font-mono focus:outline-none focus:border-[#f4cc6c]"
                >
                  <option value="auto">Auto</option>
                  {field === 'maxRows'
                    ? [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                        <option key={n} value={n}>
                          Até L{n}
                        </option>
                      ))
                    : rowOptions.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                </select>
              </label>
            );
          })}
        </div>
      </div>

      {/* Sub-Region Crop Sliders (for combo sheets or removing Pet/Parts/Xmas rows) */}
      {showAdvancedCrop && (
        <div className="rounded-lg border border-[#33507e] bg-[#0f1c34] p-2.5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-bold text-[#f7e7ba]">
              Recorte de Sub-região (útil para folhas combinadas ou remover seções extras)
            </span>
            {hasCrop && (
              <button
                type="button"
                onClick={() =>
                  update({
                    cropTopPct: 0,
                    cropBottomPct: 0,
                    cropLeftPct: 0,
                    cropRightPct: 0,
                  })
                }
                className="text-[10px] font-bold text-amber-300 hover:text-amber-200 underline cursor-pointer"
              >
                Zerar Crop
              </button>
            )}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {(
              [
                ['cropTopPct', 'Topo'],
                ['cropBottomPct', 'Base'],
                ['cropLeftPct', 'Esquerda'],
                ['cropRightPct', 'Direita'],
              ] as Array<
                ['cropTopPct' | 'cropBottomPct' | 'cropLeftPct' | 'cropRightPct', string]
              >
            ).map(([field, label]) => (
              <label key={field} className="space-y-0.5">
                <div className="flex justify-between font-mono text-[10px] text-[#9cb6db] tabular-nums">
                  <span>{label}</span>
                  <span className="text-[#f7e7ba]">{draft[field] ?? 0}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={85}
                  step={1}
                  value={draft[field] ?? 0}
                  onChange={(e) =>
                    update({ [field]: Number(e.target.value) } as Partial<MonsterSheetSlicerConfig>)
                  }
                  className="w-full accent-[#f4cc6c]"
                />
              </label>
            ))}
          </div>
        </div>
      )}

      {/* Action Footer */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#22395f]">
        <div className="text-[11px] text-emerald-300 font-semibold min-h-[16px]">
          {saveNotice ?? ''}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={onResetAuto}
            disabled={!hasCustomSaved && configsEqual(draft, DEFAULT_MONSTER_SLICER_CONFIG)}
            className="flex items-center gap-1 rounded-md border border-[#33507e] bg-[#12203a] px-2.5 py-1 text-[11px] font-semibold text-[#b9d0ef] hover:text-white disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            Restaurar Automático
          </button>
          <button
            type="button"
            onClick={onDiscard}
            disabled={!hasPending}
            className="flex items-center gap-1 rounded-md border border-[#33507e] bg-[#12203a] px-2.5 py-1 text-[11px] font-semibold text-[#b9d0ef] hover:text-white disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          >
            <Undo2 className="w-3 h-3" />
            Descartar
          </button>
          <button
            type="button"
            onClick={onSave}
            className={`flex items-center gap-1.5 rounded-md border px-3 py-1 text-xs font-bold transition cursor-pointer ${
              hasPending
                ? 'ro-btn-gold shadow-[0_0_12px_rgba(244,204,108,0.35)]'
                : 'border-emerald-500/50 bg-emerald-900/35 text-emerald-200 hover:bg-emerald-800/45'
            }`}
          >
            <Save className="w-3.5 h-3.5" />
            Salvar Recorte
          </button>
        </div>
      </div>
    </div>
  );
};
