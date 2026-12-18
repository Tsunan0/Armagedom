/**
 * Universal Ragnarok-style Sprite Sheet Auto-Slicer & 8-Direction Animation Resolver.
 *
 * Automatically slices transparent RGBA PNG sprite sheets into individual frame
 * bounding boxes by scanning alpha islands row-by-row, then maps them cleanly to:
 * - Full Ragnarok 10-row character/monster sheets (Idle 5-dir, Walk 5-dir x 8f,
 *   Attack/Skill Front+Back, Hit/Hurt Front+Back, Dead Front+Back)
 * - Compact multi-row monster sheets (2–7 rows)
 * - Head/Hair sheets (5 canonical directions or single-frame head)
 * - Single-frame sprites (1 island)
 */

export type SpriteAnimState = 'idle' | 'walk' | 'attack' | 'skill' | 'hit' | 'dead';

/** 0 = South, 1 = South-West, 2 = West, 3 = North-West, 4 = North */
export type CanonicalDir5 = 0 | 1 | 2 | 3 | 4;

/** 8 compass directions relative to the isometric camera */
export type CameraDir8 = 'S' | 'SW' | 'W' | 'NW' | 'N' | 'NE' | 'E' | 'SE';

export type SpriteSheetMode = 'body' | 'monster' | 'head';

export interface SpriteFrameBox {
  x: number;
  y: number;
  w: number;
  h: number;
  /** Normalized UV bounds (with 0.25px inset to eliminate neighbor bleed) */
  u0: number;
  u1: number;
  vBottom: number;
  vTop: number;
  aspect: number;
  /** Horizontal center of mass at the bottom feet [0..1] */
  footXNorm: number;
  /** Horizontal center of the upper collar/neck region [0..1] */
  neckXNorm: number;
  /** Vertical neck attachment height measured from BOTTOM of frame [0..1] */
  neckYFromBottomNorm: number;
  /** True when frame is wide/reclining (e.g. fallen/dead pose) */
  isFallenPose: boolean;
}

export type MonsterSlicerPreset =
  | 'auto'
  | 'ro_4row'
  | 'ro_5row'
  | 'ro_3row'
  | 'ro_paired_fb'
  | 'single_row';

export type MonsterFrontBackMode =
  | 'auto'
  | 'split_half'
  | 'paired_rows'
  | 'single_dir';

export interface MonsterSheetSlicerConfig {
  preset: MonsterSlicerPreset;
  frontBackMode: MonsterFrontBackMode;
  swapFrontBack?: boolean;
  flipHorizontal?: boolean;
  /** 0 or undefined = automatic */
  maxRows?: number;
  /** 1-based row overrides (0 or undefined = automatic by preset) */
  rowIdle?: number;
  rowWalk?: number;
  rowAttack?: number;
  rowSkill?: number;
  rowHurtDead?: number;
  /** Sub-region crop percentages (0..90) to isolate one monster in combo sheets */
  cropTopPct?: number;
  cropBottomPct?: number;
  cropLeftPct?: number;
  cropRightPct?: number;
  /** Strip solid corner background color (chroma key) */
  removeSolidBg?: boolean;
  /** RGB tolerance for solid background removal (default 24) */
  bgTolerance?: number;
}

export const DEFAULT_MONSTER_SLICER_CONFIG: MonsterSheetSlicerConfig = {
  preset: 'auto',
  frontBackMode: 'auto',
  swapFrontBack: false,
  flipHorizontal: false,
  maxRows: 0,
  rowIdle: 0,
  rowWalk: 0,
  rowAttack: 0,
  rowSkill: 0,
  rowHurtDead: 0,
  cropTopPct: 0,
  cropBottomPct: 0,
  cropLeftPct: 0,
  cropRightPct: 0,
  removeSolidBg: false,
  bgTolerance: 24,
};

export interface DetectedSheetRowInfo {
  index: number;
  y0: number;
  y1: number;
  frames: SpriteFrameBox[];
}

export interface AnalyzedSpriteSheet {
  url: string;
  mode: SpriteSheetMode;
  imgWidth: number;
  imgHeight: number;
  kind: 'ro_full' | 'multi_row' | 'head_sheet' | 'single';
  rowCount: number;
  totalFrames: number;
  /** Median standing frame height in pixels (used so crouch/dead poses keep natural scale!) */
  baseHeightPx: number;
  /** Idle frames for the 5 canonical directions [S, SW, W, NW, N] */
  idle: [SpriteFrameBox[], SpriteFrameBox[], SpriteFrameBox[], SpriteFrameBox[], SpriteFrameBox[]];
  /** Walk frames for the 5 canonical directions [S, SW, W, NW, N] */
  walk: [SpriteFrameBox[], SpriteFrameBox[], SpriteFrameBox[], SpriteFrameBox[], SpriteFrameBox[]];
  /** Attack clips: front-facing and back-facing */
  attackFront: SpriteFrameBox[];
  attackBack: SpriteFrameBox[];
  /** Skill / Cast clips: front-facing and back-facing */
  skillFront: SpriteFrameBox[];
  skillBack: SpriteFrameBox[];
  /** Hit / Flinch frames */
  hitFront: SpriteFrameBox[];
  hitBack: SpriteFrameBox[];
  /** Dead / Fallen frames */
  deadFront: SpriteFrameBox[];
  deadBack: SpriteFrameBox[];
  /** Primary preview frame (clean front-facing Idle South) */
  previewFrame: SpriteFrameBox;
  /** Optional detected rows metadata for visual slicer editor */
  detectedRows?: DetectedSheetRowInfo[];
  /** Human-readable detected layout label */
  detectedLayoutLabel?: string;
  /** Optional horizontal flip flag (for sheets drawn facing right instead of RO left) */
  flipHorizontal?: boolean;
  /** Optional chroma-keyed transparent canvas when original PNG had an opaque background */
  processedCanvas?: HTMLCanvasElement;
}

export interface ResolvedDirection8 {
  dir8: CameraDir8;
  dir5: CanonicalDir5;
  flipX: boolean;
  isBack: boolean;
}

export const CAMERA_DIR8_ORDER: CameraDir8[] = [
  'S',
  'SW',
  'W',
  'NW',
  'N',
  'NE',
  'E',
  'SE',
];

export function cameraDir8ToResolved(dir8: CameraDir8): ResolvedDirection8 {
  switch (dir8) {
    case 'S':
      return { dir8: 'S', dir5: 0, flipX: false, isBack: false };
    case 'SW':
      return { dir8: 'SW', dir5: 1, flipX: false, isBack: false };
    case 'W':
      return { dir8: 'W', dir5: 2, flipX: false, isBack: false };
    case 'NW':
      return { dir8: 'NW', dir5: 3, flipX: false, isBack: true };
    case 'N':
      return { dir8: 'N', dir5: 4, flipX: false, isBack: true };
    case 'NE':
      return { dir8: 'NE', dir5: 3, flipX: true, isBack: true };
    case 'E':
      return { dir8: 'E', dir5: 2, flipX: true, isBack: false };
    case 'SE':
      return { dir8: 'SE', dir5: 1, flipX: true, isBack: false };
  }
}

/**
 * Computes classic 8-direction Ragnarok sprite orientation relative to the
 * isometric camera yaw (`camYaw`).
 *
 * Camera sits at `(+sin(camYaw), +H, +cos(camYaw))` looking toward origin, so:
 * - `rel = 0` → facing directly toward camera (South)
 * - `rel = -PI/2` → facing camera-left (West, native in RO sheets)
 * - `rel = +PI/2` → facing camera-right (East, horizontally mirrored)
 * - `|rel| = PI` → facing directly away from camera (North)
 */
export function resolveDirectionFromAngles(
  unitFacing: number,
  camYaw: number,
): ResolvedDirection8 {
  let rel = unitFacing - camYaw;
  while (rel <= -Math.PI) rel += Math.PI * 2;
  while (rel > Math.PI) rel -= Math.PI * 2;

  const deg = (rel * 180) / Math.PI; // (-180, +180]
  if (deg >= -22.5 && deg < 22.5) return cameraDir8ToResolved('S');
  if (deg >= -67.5 && deg < -22.5) return cameraDir8ToResolved('SW');
  if (deg >= -112.5 && deg < -67.5) return cameraDir8ToResolved('W');
  if (deg >= -157.5 && deg < -112.5) return cameraDir8ToResolved('NW');
  if (deg >= 157.5 || deg < -157.5) return cameraDir8ToResolved('N');
  if (deg >= 112.5 && deg < 157.5) return cameraDir8ToResolved('NE');
  if (deg >= 67.5 && deg < 112.5) return cameraDir8ToResolved('E');
  return cameraDir8ToResolved('SE');
}

/**
 * Picks the exact frame box for a given animation state, 8-dir orientation, and time.
 */
export function selectSpriteSheetFrame(
  sheet: AnalyzedSpriteSheet,
  state: SpriteAnimState,
  dir: ResolvedDirection8,
  animTimeSec: number,
  animProgress01?: number,
): { frame: SpriteFrameBox; flipX: boolean } {
  if (sheet.kind === 'single') {
    const flip = sheet.flipHorizontal ? !dir.flipX : dir.flipX;
    return { frame: sheet.previewFrame, flipX: flip };
  }

  let clip: SpriteFrameBox[];
  let flipX = dir.flipX;

  if (state === 'walk') {
    clip = sheet.walk[dir.dir5];
  } else if (state === 'attack') {
    clip = dir.isBack ? sheet.attackBack : sheet.attackFront;
    // Front/back diagonal attack clips face screen-left natively; mirror when facing right
    if (dir.dir8 === 'S' || dir.dir8 === 'N') {
      flipX = false;
    }
  } else if (state === 'skill') {
    clip = dir.isBack ? sheet.skillBack : sheet.skillFront;
    if (dir.dir8 === 'S' || dir.dir8 === 'N') {
      flipX = false;
    }
  } else if (state === 'hit') {
    clip = dir.isBack ? sheet.hitBack : sheet.hitFront;
  } else if (state === 'dead') {
    clip = dir.isBack ? sheet.deadBack : sheet.deadFront;
  } else {
    clip = sheet.idle[dir.dir5];
  }

  if (sheet.flipHorizontal) {
    flipX = !flipX;
  }

  if (!clip || clip.length === 0) {
    return { frame: sheet.previewFrame, flipX };
  }

  if (clip.length === 1) {
    return { frame: clip[0], flipX };
  }

  // Non-looping one-shot clips (attack, skill, hit, dead) use progress01 when provided
  if (
    animProgress01 !== undefined &&
    (state === 'attack' || state === 'skill' || state === 'hit' || state === 'dead')
  ) {
    const clamped = Math.max(0, Math.min(0.999, animProgress01));
    const idx = Math.floor(clamped * clip.length);
    return { frame: clip[idx], flipX };
  }

  const fps =
    state === 'walk'
      ? 11
      : state === 'attack'
        ? 11
        : state === 'skill'
          ? 10
          : state === 'hit'
            ? 8
            : state === 'dead'
              ? 4
              : 4;
  const idx =
    state === 'dead'
      ? clip.length - 1
      : Math.floor(Math.max(0, animTimeSec) * fps) % clip.length;
  return { frame: clip[idx], flipX };
}

function makeFrameBox(
  rgba: Uint8ClampedArray,
  imgW: number,
  imgH: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  mode: SpriteSheetMode,
): SpriteFrameBox {
  // Trim tight vertical bounds within the column slice
  let minY = y1;
  let maxY = y0;
  let minX = x1;
  let maxX = x0;
  for (let y = y0; y <= y1; y++) {
    const rowOff = y * imgW;
    for (let x = x0; x <= x1; x++) {
      if (rgba[(rowOff + x) * 4 + 3] > 12) {
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
      }
    }
  }
  if (minX > maxX || minY > maxY) {
    minX = x0;
    maxX = x1;
    minY = y0;
    maxY = y1;
  }

  const w = Math.max(1, maxX - minX + 1);
  const h = Math.max(1, maxY - minY + 1);
  const insetX = w > 4 ? 0.25 : 0;
  const insetY = h > 4 ? 0.25 : 0;

  // Estimate foot horizontal center from bottom 16% of pixels
  const footBandStart = Math.max(minY, maxY - Math.max(3, Math.floor(h * 0.16)));
  let footSumX = 0;
  let footCount = 0;
  for (let y = footBandStart; y <= maxY; y++) {
    const rowOff = y * imgW;
    for (let x = minX; x <= maxX; x++) {
      if (rgba[(rowOff + x) * 4 + 3] > 24) {
        footSumX += x - minX;
        footCount++;
      }
    }
  }
  const footXNorm = footCount > 0 ? footSumX / footCount / w : 0.5;

  // Estimate upper collar / neck anchor from top 18% of opaque pixels
  const neckBandEnd = Math.min(maxY, minY + Math.max(4, Math.floor(h * 0.18)));
  let neckSumX = 0;
  let neckSumY = 0;
  let neckCount = 0;
  for (let y = minY; y <= neckBandEnd; y++) {
    const rowOff = y * imgW;
    for (let x = minX; x <= maxX; x++) {
      if (rgba[(rowOff + x) * 4 + 3] > 28) {
        neckSumX += x - minX;
        neckSumY += y - minY;
        neckCount++;
      }
    }
  }
  const rawNeckX = neckCount > 0 ? neckSumX / neckCount / w : 0.5;
  const rawNeckYTop = neckCount > 0 ? neckSumY / neckCount / h : 0.08;
  const neckXNorm = Math.max(0.22, Math.min(0.78, rawNeckX));
  // For headless body, place neck anchor right near top collar (~92% up from bottom)
  const neckYFromBottomNorm =
    mode === 'head'
      ? 0.14
      : Math.max(0.72, Math.min(0.96, 1 - rawNeckYTop * 0.65));

  return {
    x: minX,
    y: minY,
    w,
    h,
    u0: (minX + insetX) / imgW,
    u1: (minX + w - insetX) / imgW,
    vTop: 1 - (minY + insetY) / imgH,
    vBottom: 1 - (minY + h - insetY) / imgH,
    aspect: w / h,
    footXNorm,
    neckXNorm,
    neckYFromBottomNorm,
    isFallenPose: w > h * 1.12,
  };
}

function buildHeadSheetFromRow(
  url: string,
  imgW: number,
  imgH: number,
  primaryRow: SpriteFrameBox[],
  totalRowsInFile: number,
  totalFramesInFile: number,
): AnalyzedSpriteSheet {
  const dir5Frames = mapFramesTo5Dirs(primaryRow);
  const baseHeightPx = medianHeight(primaryRow.slice(0, 5));

  // Classic RO 15-frame head row:
  // 0..4 = Idle/Walk (S, SW, W, NW, N)
  // 5..8 = Sit / Hurt / Flinch (S, SW, NW, N)
  // 9..12 = Combat / Fierce Attack & Skill (S, SW, NW, N)
  // 13..14 = Fallen / Dead (Front, Back)
  const has15PoseLayout = primaryRow.length >= 14;
  const attackFront = has15PoseLayout ? [primaryRow[10]] : [dir5Frames[1]];
  const attackBack = has15PoseLayout ? [primaryRow[11]] : [dir5Frames[3]];
  const skillFront = has15PoseLayout ? [primaryRow[10]] : [dir5Frames[1]];
  const skillBack = has15PoseLayout ? [primaryRow[11]] : [dir5Frames[3]];
  const hitFront = has15PoseLayout ? [primaryRow[6]] : [dir5Frames[1]];
  const hitBack = has15PoseLayout ? [primaryRow[7]] : [dir5Frames[3]];
  const deadFront = has15PoseLayout ? [primaryRow[13]] : [dir5Frames[1]];
  const deadBack =
    primaryRow.length >= 15
      ? [primaryRow[14]]
      : has15PoseLayout
        ? [primaryRow[13]]
        : [dir5Frames[3]];

  return {
    url,
    mode: 'head',
    imgWidth: imgW,
    imgHeight: imgH,
    kind: 'head_sheet',
    rowCount: totalRowsInFile,
    totalFrames: totalFramesInFile,
    baseHeightPx,
    idle: [
      [dir5Frames[0]],
      [dir5Frames[1]],
      [dir5Frames[2]],
      [dir5Frames[3]],
      [dir5Frames[4]],
    ],
    walk: [
      [dir5Frames[0]],
      [dir5Frames[1]],
      [dir5Frames[2]],
      [dir5Frames[3]],
      [dir5Frames[4]],
    ],
    attackFront,
    attackBack,
    skillFront,
    skillBack,
    hitFront,
    hitBack,
    deadFront,
    deadBack,
    previewFrame: dir5Frames[0],
  };
}

function isMonochromeTextBox(
  rgba: Uint8ClampedArray,
  imgW: number,
  box: SpriteFrameBox,
): boolean {
  let opaque = 0;
  let monoDark = 0;
  let monoWhite = 0;
  let lowSat = 0;
  const xEnd = box.x + box.w - 1;
  const yEnd = box.y + box.h - 1;
  for (let y = box.y; y <= yEnd; y++) {
    const rowOff = y * imgW;
    for (let x = box.x; x <= xEnd; x++) {
      const o = (rowOff + x) * 4;
      if (rgba[o + 3] > 12) {
        opaque++;
        const r = rgba[o];
        const g = rgba[o + 1];
        const b = rgba[o + 2];
        const spread = Math.max(r, g, b) - Math.min(r, g, b);
        if (spread <= 16) {
          lowSat++;
          if (r < 64 && g < 64 && b < 64) monoDark++;
          else if (r > 225 && g > 225 && b > 225) monoWhite++;
        }
      }
    }
  }
  if (opaque === 0) return true;
  if (monoDark / opaque >= 0.82 || monoWhite / opaque >= 0.9) return true;
  // Anti-aliased gray/black Spriters Resource text glyphs (thin strokes, small height, low saturation)
  const fillRatio = opaque / Math.max(1, box.w * box.h);
  if (
    box.h <= 34 &&
    box.w <= 180 &&
    lowSat / opaque >= 0.88 &&
    fillRatio <= 0.45 &&
    (box.w <= 22 || box.w / Math.max(1, box.h) >= 1.6)
  ) {
    return true;
  }
  return false;
}

/**
 * Checks whether a monster sheet has an opaque solid background and optionally keys it out
 * into a transparent canvas + pixel buffer.
 */
function prepareMonsterPixelBuffer(
  img: HTMLImageElement,
  config?: MonsterSheetSlicerConfig,
): {
  imgW: number;
  imgH: number;
  data: Uint8ClampedArray | null;
  processedCanvas?: HTMLCanvasElement;
} {
  const imgW = img.naturalWidth || img.width || 1;
  const imgH = img.naturalHeight || img.height || 1;
  const canvas = document.createElement('canvas');
  canvas.width = imgW;
  canvas.height = imgH;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return { imgW, imgH, data: null };
  ctx.clearRect(0, 0, imgW, imgH);
  ctx.drawImage(img, 0, 0);

  let imgData: ImageData;
  try {
    imgData = ctx.getImageData(0, 0, imgW, imgH);
  } catch {
    return { imgW, imgH, data: null };
  }
  const data = imgData.data;

  // Detect opaque solid background from corners (either explicitly enabled or auto-detected)
  const cornerCoords: Array<[number, number]> = [
    [0, 0],
    [Math.max(0, imgW - 1), 0],
    [0, Math.max(0, imgH - 1)],
    [Math.max(0, imgW - 1), Math.max(0, imgH - 1)],
  ];
  const corners = cornerCoords.map(([cx, cy]) => {
    const o = (cy * imgW + cx) * 4;
    return [data[o], data[o + 1], data[o + 2], data[o + 3]] as const;
  });
  const allCornersOpaque = corners.every((c) => c[3] > 235);
  const bg = corners[0];
  const tol = Math.max(6, Math.min(80, config?.bgTolerance ?? 24));
  const cornersAgree =
    allCornersOpaque &&
    corners.every(
      (c) =>
        Math.abs(c[0] - bg[0]) <= tol &&
        Math.abs(c[1] - bg[1]) <= tol &&
        Math.abs(c[2] - bg[2]) <= tol,
    );

  let shouldKeyBg = Boolean(config?.removeSolidBg && corners[0][3] > 200);
  if (!shouldKeyBg && cornersAgree) {
    // Auto-detect opaque PNGs (almost zero transparent pixels)
    let sampled = 0;
    let transparent = 0;
    const step = Math.max(1, Math.floor((imgW * imgH) / 4000));
    for (let i = 0; i < imgW * imgH; i += step) {
      sampled++;
      if (data[i * 4 + 3] <= 12) transparent++;
    }
    if (sampled > 0 && transparent / sampled < 0.02) {
      shouldKeyBg = true;
    }
  }

  if (shouldKeyBg) {
    for (let i = 0; i < imgW * imgH; i++) {
      const o = i * 4;
      if (data[o + 3] <= 12) continue;
      if (
        Math.abs(data[o] - bg[0]) <= tol &&
        Math.abs(data[o + 1] - bg[1]) <= tol &&
        Math.abs(data[o + 2] - bg[2]) <= tol
      ) {
        data[o + 3] = 0;
      }
    }
    ctx.putImageData(imgData, 0, 0);
    return { imgW, imgH, data, processedCanvas: canvas };
  }

  return { imgW, imgH, data };
}

function splitMonsterFrontBackFrames(
  frames: SpriteFrameBox[],
  fbMode: MonsterFrontBackMode,
  swapFrontBack: boolean,
  fallback: SpriteFrameBox[],
): { front: SpriteFrameBox[]; back: SpriteFrameBox[] } {
  if (!frames || frames.length === 0) {
    return { front: fallback, back: fallback };
  }
  if (fbMode === 'single_dir' || frames.length === 1) {
    return { front: frames, back: frames };
  }

  // Look for a clear single horizontal cluster separator near the middle of the row
  let splitIdx = Math.ceil(frames.length / 2);
  if (frames.length >= 4) {
    const gaps: number[] = [];
    for (let i = 0; i < frames.length - 1; i++) {
      gaps.push(frames[i + 1].x - (frames[i].x + frames[i].w));
    }
    const sortedGaps = [...gaps].sort((a, b) => a - b);
    const medGap = sortedGaps[Math.floor(sortedGaps.length / 2)] ?? 0;
    const minIdx = Math.max(1, Math.floor(frames.length * 0.34));
    const maxIdx = Math.min(frames.length - 1, Math.ceil(frames.length * 0.66));
    let bestGap = -1;
    let bestSplit = -1;
    for (let i = minIdx; i <= maxIdx; i++) {
      const g = gaps[i - 1];
      if (g > bestGap) {
        bestGap = g;
        bestSplit = i;
      }
    }
    if (bestSplit > 0 && bestGap > Math.max(20, medGap * 1.55)) {
      splitIdx = bestSplit;
    }
  }

  const left = frames.slice(0, splitIdx);
  const right = frames.slice(splitIdx);
  if (right.length === 0) {
    return { front: left, back: left };
  }
  return swapFrontBack
    ? { front: right, back: left }
    : { front: left, back: right };
}

function extractHurtAndDeadClips(
  frontFrames: SpriteFrameBox[],
  backFrames: SpriteFrameBox[],
  fallbackFront: SpriteFrameBox[],
  fallbackBack: SpriteFrameBox[],
): {
  hitFront: SpriteFrameBox[];
  hitBack: SpriteFrameBox[];
  deadFront: SpriteFrameBox[];
  deadBack: SpriteFrameBox[];
} {
  const splitOneSide = (list: SpriteFrameBox[], fb: SpriteFrameBox[]) => {
    const src = list.length > 0 ? list : fb;
    if (src.length === 1) {
      return {
        hit: [src[0]],
        dead: [{ ...src[0], isFallenPose: true }],
      };
    }
    if (src.length === 2) {
      return {
        hit: [src[0]],
        dead: [{ ...src[1], isFallenPose: true }],
      };
    }
    return {
      hit: [src[0]],
      dead: src.slice(1).map((f, idx, arr) =>
        idx === arr.length - 1 ? { ...f, isFallenPose: true } : f,
      ),
    };
  };

  const f = splitOneSide(frontFrames, fallbackFront);
  const b = splitOneSide(backFrames, fallbackBack);
  return {
    hitFront: f.hit,
    hitBack: b.hit,
    deadFront: f.dead,
    deadBack: b.dead,
  };
}

function synthesizeMonsterWalk(
  idleFrames: SpriteFrameBox[],
  walkFrames: SpriteFrameBox[],
): SpriteFrameBox[] {
  if (walkFrames.length === 0) return idleFrames;
  if (walkFrames.length === 1 && idleFrames.length >= 2) {
    return [idleFrames[0], walkFrames[0], idleFrames[1], walkFrames[0]];
  }
  if (walkFrames.length === 1 && idleFrames.length === 1) {
    return [idleFrames[0], walkFrames[0]];
  }
  return walkFrames;
}

function buildSmartMonsterSheet(
  url: string,
  img: HTMLImageElement,
  config?: MonsterSheetSlicerConfig,
): AnalyzedSpriteSheet {
  const { imgW, imgH, data, processedCanvas } = prepareMonsterPixelBuffer(img, config);
  const fullBox: SpriteFrameBox = {
    x: 0,
    y: 0,
    w: imgW,
    h: imgH,
    u0: 0,
    u1: 1,
    vBottom: 0,
    vTop: 1,
    aspect: imgW / imgH,
    footXNorm: 0.5,
    neckXNorm: 0.5,
    neckYFromBottomNorm: 0.9,
    isFallenPose: false,
  };
  if (!data) {
    return buildSingleSheet(url, 'monster', imgW, imgH, fullBox);
  }

  const cropLeftPct = Math.max(0, Math.min(85, config?.cropLeftPct ?? 0));
  const cropRightPct = Math.max(0, Math.min(85, config?.cropRightPct ?? 0));
  const cropTopPct = Math.max(0, Math.min(85, config?.cropTopPct ?? 0));
  const cropBottomPct = Math.max(0, Math.min(85, config?.cropBottomPct ?? 0));

  const cropX0 = Math.floor((imgW * cropLeftPct) / 100);
  const cropX1 = Math.max(cropX0 + 8, Math.ceil((imgW * (100 - cropRightPct)) / 100) - 1);
  const cropY0 = Math.floor((imgH * cropTopPct) / 100);
  const cropY1 = Math.max(cropY0 + 8, Math.ceil((imgH * (100 - cropBottomPct)) / 100) - 1);
  const cropW = Math.max(1, cropX1 - cropX0 + 1);
  const cropH = Math.max(1, cropY1 - cropY0 + 1);

  // Detect wide horizontal divider lines (separating banner headers or Pet/Parts/Xmas lower sections)
  const minDividerSpan = Math.max(80, Math.floor(cropW * 0.45));
  const dividerYs: number[] = [];
  for (let y = cropY0; y <= cropY1; y++) {
    const rowOff = y * imgW;
    let run = 0;
    let refR = 0;
    let refG = 0;
    let refB = 0;
    let foundLine = false;
    for (let x = cropX0; x <= cropX1; x++) {
      const o = (rowOff + x) * 4;
      if (data[o + 3] > 128) {
        if (run === 0) {
          refR = data[o];
          refG = data[o + 1];
          refB = data[o + 2];
          run = 1;
        } else if (
          Math.abs(data[o] - refR) <= 14 &&
          Math.abs(data[o + 1] - refG) <= 14 &&
          Math.abs(data[o + 2] - refB) <= 14
        ) {
          run++;
          if (run >= minDividerSpan) {
            foundLine = true;
            break;
          }
        } else {
          refR = data[o];
          refG = data[o + 1];
          refB = data[o + 2];
          run = 1;
        }
      } else {
        run = 0;
      }
    }
    if (foundLine) {
      dividerYs.push(y);
    }
  }

  // Strip detected horizontal divider pixels from scan buffer so they don't glue rows together
  const scanData = new Uint8ClampedArray(data);
  for (const dy of dividerYs) {
    const rowOff = dy * imgW;
    for (let x = cropX0; x <= cropX1; x++) {
      scanData[(rowOff + x) * 4 + 3] = 0;
    }
  }

  // Scan horizontal row bands inside [cropY0..cropY1]
  const rowHas = new Uint8Array(cropH);
  for (let y = cropY0; y <= cropY1; y++) {
    const rowOff = y * imgW;
    for (let x = cropX0; x <= cropX1; x++) {
      if (scanData[(rowOff + x) * 4 + 3] > 12) {
        rowHas[y - cropY0] = 1;
        break;
      }
    }
  }

  const rawBands: Array<[number, number]> = [];
  let inRow = false;
  let rStart = cropY0;
  const minRowGap = Math.max(3, Math.floor(cropH * 0.004));
  const minRowHeight = Math.max(8, Math.floor(cropH * 0.014));
  let gapCount = 0;
  for (let yi = 0; yi <= cropH; yi++) {
    const has = yi < cropH ? rowHas[yi] === 1 : false;
    const y = cropY0 + yi;
    if (has) {
      if (!inRow) {
        inRow = true;
        rStart = y;
      }
      gapCount = 0;
    } else if (inRow) {
      gapCount++;
      if (gapCount > minRowGap || yi === cropH) {
        const rEnd = y - gapCount;
        if (rEnd - rStart + 1 >= minRowHeight) {
          rawBands.push([rStart, rEnd]);
        }
        inRow = false;
        gapCount = 0;
      }
    }
  }

  // Extract frames per row band, discarding right-side & header text labels
  const detectedRowsAll: DetectedSheetRowInfo[] = [];
  for (const [y0, y1] of rawBands) {
    const colHas = new Uint8Array(cropW);
    for (let x = cropX0; x <= cropX1; x++) {
      for (let y = y0; y <= y1; y++) {
        if (scanData[(y * imgW + x) * 4 + 3] > 12) {
          colHas[x - cropX0] = 1;
          break;
        }
      }
    }

    const colSpans: Array<[number, number]> = [];
    let inCol = false;
    let cStart = cropX0;
    const minColGap = Math.max(2, Math.floor((y1 - y0 + 1) * 0.03));
    let cGap = 0;
    for (let xi = 0; xi <= cropW; xi++) {
      const has = xi < cropW ? colHas[xi] === 1 : false;
      const x = cropX0 + xi;
      if (has) {
        if (!inCol) {
          inCol = true;
          cStart = x;
        }
        cGap = 0;
      } else if (inCol) {
        cGap++;
        if (cGap > minColGap || xi === cropW) {
          const cEnd = x - cGap;
          if (cEnd - cStart + 1 >= 6) {
            colSpans.push([cStart, cEnd]);
          }
          inCol = false;
          cGap = 0;
        }
      }
    }

    let boxes = colSpans.map(([c0, c1]) =>
      makeFrameBox(scanData, imgW, imgH, c0, y0, c1, y1, 'monster'),
    );

    // Filter out tiny specks and Spriters Resource text labels
    boxes = boxes.filter((b) => {
      if (b.w < 10 && b.h < 10) return false;
      if (b.w < 7 && b.h < 18) return false;
      if (isMonochromeTextBox(scanData, imgW, b)) return false;
      return true;
    });

    // Skip single wide Spriters Resource banner headers at the very top of the image
    if (
      detectedRowsAll.length === 0 &&
      boxes.length === 1 &&
      boxes[0].w > cropW * 0.62 &&
      boxes[0].h < cropH * 0.16 &&
      boxes[0].aspect > 4.0
    ) {
      continue;
    }

    // Drop trailing isolated tiny text-like fragments on the far right of a sprite row
    if (boxes.length >= 2) {
      const heights = boxes.map((b) => b.h).sort((a, b) => a - b);
      const medH = heights[Math.floor(heights.length / 2)] || 1;
      const widths = boxes.map((b) => b.w).sort((a, b) => a - b);
      const medW = widths[Math.floor(widths.length / 2)] || 1;
      boxes = boxes.filter((b) => !(b.h < medH * 0.42 && b.w < medW * 0.48));
    }

    if (boxes.length === 0) continue;

    detectedRowsAll.push({
      index: detectedRowsAll.length,
      y0,
      y1,
      frames: boxes,
    });
  }

  if (detectedRowsAll.length === 0) {
    const single = buildSingleSheet(url, 'monster', imgW, imgH, fullBox);
    single.processedCanvas = processedCanvas;
    single.detectedRows = [];
    single.detectedLayoutLabel = 'Quadro Único';
    return single;
  }

  // Auto-stop above a horizontal section divider (e.g., Pet / Parts / Xmas) when maxRows isn't explicitly overriding
  const userMaxRows = config?.maxRows ?? 0;
  let activeRows = detectedRowsAll;
  if (userMaxRows > 0) {
    activeRows = detectedRowsAll.slice(0, userMaxRows);
  } else if (dividerYs.length > 0 && detectedRowsAll.length >= 4) {
    // Find first horizontal divider sitting below at least 3 valid enemy rows
    const afterRow2Y = detectedRowsAll[2].y1;
    const sectionDividerY = dividerYs.find(
      (dy) => dy > afterRow2Y && dy < detectedRowsAll[detectedRowsAll.length - 1].y0,
    );
    if (sectionDividerY !== undefined) {
      const above = detectedRowsAll.filter((r) => r.y1 <= sectionDividerY);
      if (above.length >= 3) {
        activeRows = above;
      }
    }
  }

  const totalFrames = activeRows.reduce((acc, r) => acc + r.frames.length, 0);
  if (activeRows.length === 1 && totalFrames <= 1) {
    const single = buildSingleSheet(url, 'monster', imgW, imgH, activeRows[0].frames[0]);
    single.processedCanvas = processedCanvas;
    single.detectedRows = detectedRowsAll;
    single.detectedLayoutLabel = 'Quadro Único';
    single.flipHorizontal = Boolean(config?.flipHorizontal);
    return single;
  }

  const preset: MonsterSlicerPreset = config?.preset ?? 'auto';
  const fbMode: MonsterFrontBackMode = config?.frontBackMode ?? 'auto';
  const swapFB = Boolean(config?.swapFrontBack);
  const flipH = Boolean(config?.flipHorizontal);
  const hasManualRowOverride = Boolean(
    (config?.rowIdle ?? 0) > 0 ||
      (config?.rowWalk ?? 0) > 0 ||
      (config?.rowAttack ?? 0) > 0 ||
      (config?.rowSkill ?? 0) > 0 ||
      (config?.rowHurtDead ?? 0) > 0,
  );

  // Detect whether rows are paired consecutive [Front row, Back row] (e.g. 6–10 row RO sheets)
  const looksLikePairedRows = (rows: DetectedSheetRowInfo[]): boolean => {
    if (rows.length < 6) return false;
    const pairCount = Math.min(3, Math.floor(rows.length / 2));
    let matchingPairs = 0;
    for (let p = 0; p < pairCount; p++) {
      const a = rows[p * 2].frames;
      const b = rows[p * 2 + 1].frames;
      const countClose = Math.abs(a.length - b.length) <= 1;
      const hA = medianHeight(a);
      const hB = medianHeight(b);
      const heightClose = Math.abs(hA - hB) <= Math.max(hA, hB) * 0.35;
      if (countClose && heightClose) matchingPairs++;
    }
    return matchingPairs >= pairCount;
  };

  let effectivePreset: Exclude<MonsterSlicerPreset, 'auto'>;
  if (preset !== 'auto') {
    effectivePreset = preset;
  } else if (fbMode === 'paired_rows') {
    effectivePreset = 'ro_paired_fb';
  } else if (activeRows.length === 1) {
    effectivePreset = 'single_row';
  } else if (looksLikePairedRows(activeRows)) {
    effectivePreset = 'ro_paired_fb';
  } else if (activeRows.length >= 5) {
    effectivePreset = 'ro_5row';
  } else if (activeRows.length === 4) {
    // Distinguish 4-row standard RO (Stand/Walk/Attack/HurtDead) from Fabre 3+1 (Stand+Walk/Attack/HurtDead/Transform)
    const r0 = activeRows[0].frames;
    const r2 = activeRows[2].frames;
    const r3 = activeRows[3].frames;
    const r2LooksLikePairedHurtDead =
      r2.length === 4 &&
      (r2[1].w > r2[0].w * 1.25 || r2[3].w > r2[2].w * 1.25);
    const r3LooksLikeHurtDead =
      r3.length >= 4 &&
      (r3[1].w > r3[0].w * 1.2 || r3[r3.length - 1].aspect > r0[0].aspect * 1.18);
    if (r0.length >= 6 && r2LooksLikePairedHurtDead && !r3LooksLikeHurtDead) {
      effectivePreset = 'ro_3row';
    } else {
      effectivePreset = 'ro_4row';
    }
  } else if (activeRows.length === 3) {
    effectivePreset = 'ro_3row';
  } else {
    // 2 rows
    effectivePreset = 'ro_4row';
  }

  const getRowBy1Based = (
    oneBased: number | undefined,
    defaultZeroBased: number,
  ): SpriteFrameBox[] => {
    const idx =
      oneBased && oneBased > 0
        ? Math.min(detectedRowsAll.length - 1, oneBased - 1)
        : Math.min(activeRows.length - 1, Math.max(0, defaultZeroBased));
    const source = oneBased && oneBased > 0 ? detectedRowsAll : activeRows;
    return source[idx]?.frames ?? activeRows[0].frames;
  };

  const splitRow = (frames: SpriteFrameBox[], fallback: SpriteFrameBox[]) =>
    splitMonsterFrontBackFrames(frames, fbMode, swapFB, fallback);

  let idleFront: SpriteFrameBox[];
  let idleBack: SpriteFrameBox[];
  let walkFront: SpriteFrameBox[];
  let walkBack: SpriteFrameBox[];
  let attackFront: SpriteFrameBox[];
  let attackBack: SpriteFrameBox[];
  let skillFront: SpriteFrameBox[];
  let skillBack: SpriteFrameBox[];
  let hitFront: SpriteFrameBox[];
  let hitBack: SpriteFrameBox[];
  let deadFront: SpriteFrameBox[];
  let deadBack: SpriteFrameBox[];
  let layoutLabel: string;

  if (effectivePreset === 'single_row') {
    const row0 = getRowBy1Based(config?.rowIdle, 0);
    const modeForSingle: MonsterFrontBackMode =
      fbMode === 'auto' ? 'single_dir' : fbMode;
    const sp = splitMonsterFrontBackFrames(row0, modeForSingle, swapFB, row0);
    idleFront = sp.front;
    idleBack = sp.back;
    walkFront = sp.front;
    walkBack = sp.back;
    attackFront = sp.front;
    attackBack = sp.back;
    skillFront = sp.front;
    skillBack = sp.back;
    hitFront = [sp.front[0]];
    hitBack = [sp.back[0]];
    deadFront = [{ ...sp.front[sp.front.length - 1], isFallenPose: true }];
    deadBack = [{ ...sp.back[sp.back.length - 1], isFallenPose: true }];
    layoutLabel = hasManualRowOverride
      ? 'Linha Única (Calibrado)'
      : 'Linha Única / Estático';
  } else if (effectivePreset === 'ro_paired_fb') {
    const pairFB = (
      manualRow1Based: number | undefined,
      pairStartZeroBased: number,
      fallbackF: SpriteFrameBox[],
      fallbackB: SpriteFrameBox[],
    ) => {
      if (manualRow1Based && manualRow1Based > 0) {
        const start = Math.min(detectedRowsAll.length - 1, manualRow1Based - 1);
        const f = detectedRowsAll[start]?.frames ?? fallbackF;
        const b = detectedRowsAll[start + 1]?.frames ?? f;
        return swapFB ? { front: b, back: f } : { front: f, back: b };
      }
      if (pairStartZeroBased >= activeRows.length) {
        return { front: fallbackF, back: fallbackB };
      }
      const f = activeRows[pairStartZeroBased].frames;
      const b = activeRows[pairStartZeroBased + 1]?.frames;
      if (!b) {
        // Odd final row (e.g. Row 7 shared Hurt/Dead) -> split horizontally
        return splitRow(f, fallbackF);
      }
      return swapFB ? { front: b, back: f } : { front: f, back: b };
    };

    const hasWalkPair = activeRows.length >= 7;
    const standP = pairFB(config?.rowIdle, 0, activeRows[0].frames, activeRows[0].frames);
    const walkP = hasWalkPair
      ? pairFB(config?.rowWalk, 2, standP.front, standP.back)
      : config?.rowWalk && config.rowWalk > 0
        ? pairFB(config.rowWalk, 2, standP.front, standP.back)
        : standP;
    const atkPairIdx = hasWalkPair ? 4 : 2;
    const hurtPairIdx = hasWalkPair ? 6 : 4;
    const skillPairIdx = hasWalkPair ? 8 : 6;
    const atkP = pairFB(config?.rowAttack, atkPairIdx, walkP.front, walkP.back);
    const hurtP = pairFB(config?.rowHurtDead, hurtPairIdx, [standP.front[0]], [standP.back[0]]);
    const skillP =
      (config?.rowSkill && config.rowSkill > 0) || activeRows.length > skillPairIdx
        ? pairFB(config?.rowSkill, skillPairIdx, atkP.front, atkP.back)
        : atkP;

    idleFront = standP.front;
    idleBack = standP.back;
    walkFront = synthesizeMonsterWalk(idleFront, walkP.front);
    walkBack = synthesizeMonsterWalk(idleBack, walkP.back);
    attackFront = atkP.front;
    attackBack = atkP.back;
    skillFront = skillP.front;
    skillBack = skillP.back;
    const hd = extractHurtAndDeadClips(hurtP.front, hurtP.back, [idleFront[0]], [idleBack[0]]);
    hitFront = hd.hitFront;
    hitBack = hd.hitBack;
    deadFront = hd.deadFront;
    deadBack = hd.deadBack;
    layoutLabel =
      preset === 'auto'
        ? 'RO Linhas Pareadas F/C (Auto)'
        : 'RO Linhas Pareadas F/C';
  } else if (effectivePreset === 'ro_3row') {
    const r0 = splitRow(getRowBy1Based(config?.rowIdle, 0), activeRows[0].frames);
    const rWalk =
      config?.rowWalk && config.rowWalk > 0
        ? splitRow(getRowBy1Based(config.rowWalk, 0), r0.front)
        : r0;
    const rAtk = splitRow(
      getRowBy1Based(config?.rowAttack, Math.min(1, activeRows.length - 1)),
      r0.front,
    );
    const rHurt = splitRow(
      getRowBy1Based(config?.rowHurtDead, Math.min(2, activeRows.length - 1)),
      [r0.front[0]],
    );
    const rSkill =
      (config?.rowSkill && config.rowSkill > 0) || activeRows.length >= 4
        ? splitRow(getRowBy1Based(config?.rowSkill, 3), rAtk.front)
        : rAtk;

    idleFront = r0.front;
    idleBack = r0.back;
    walkFront = rWalk.front;
    walkBack = rWalk.back;
    attackFront = rAtk.front;
    attackBack = rAtk.back;
    skillFront = rSkill.front;
    skillBack = rSkill.back;
    const hd = extractHurtAndDeadClips(rHurt.front, rHurt.back, [idleFront[0]], [idleBack[0]]);
    hitFront = hd.hitFront;
    hitBack = hd.hitBack;
    deadFront = hd.deadFront;
    deadBack = hd.deadBack;
    layoutLabel =
      preset === 'auto' ? 'RO 3 Linhas Compacta (Auto)' : 'RO 3 Linhas Compacta';
  } else if (effectivePreset === 'ro_5row') {
    const rStand = splitRow(getRowBy1Based(config?.rowIdle, 0), activeRows[0].frames);
    const rWalkRaw = splitRow(
      getRowBy1Based(config?.rowWalk, Math.min(1, activeRows.length - 1)),
      rStand.front,
    );
    const rAtk = splitRow(
      getRowBy1Based(config?.rowAttack, Math.min(2, activeRows.length - 1)),
      rStand.front,
    );

    // Auto-detect whether Row 3 or Row 4 holds Hurt & Dying (fallen poses are wider)
    let defaultHurtIdx = Math.min(3, activeRows.length - 1);
    let defaultSkillIdx = Math.min(4, activeRows.length - 1);
    if (activeRows.length >= 5 && !config?.rowHurtDead && !config?.rowSkill) {
      const avgAspect = (list: SpriteFrameBox[]) =>
        list.reduce((s, f) => s + f.aspect, 0) / Math.max(1, list.length);
      const a3 = avgAspect(activeRows[3].frames);
      const a4 = avgAspect(activeRows[4].frames);
      if (a4 > a3 * 1.18 && activeRows[3].frames.length >= 4) {
        defaultHurtIdx = 4;
        defaultSkillIdx = 3;
      }
    }

    const rHurt = splitRow(
      getRowBy1Based(config?.rowHurtDead, defaultHurtIdx),
      [rStand.front[0]],
    );
    const rSkill = splitRow(
      getRowBy1Based(config?.rowSkill, defaultSkillIdx),
      rAtk.front,
    );

    idleFront = rStand.front;
    idleBack = rStand.back;
    walkFront = synthesizeMonsterWalk(idleFront, rWalkRaw.front);
    walkBack = synthesizeMonsterWalk(idleBack, rWalkRaw.back);
    attackFront = rAtk.front;
    attackBack = rAtk.back;
    skillFront = rSkill.front;
    skillBack = rSkill.back;
    const hd = extractHurtAndDeadClips(rHurt.front, rHurt.back, [idleFront[0]], [idleBack[0]]);
    hitFront = hd.hitFront;
    hitBack = hd.hitBack;
    deadFront = hd.deadFront;
    deadBack = hd.deadBack;
    layoutLabel =
      preset === 'auto' ? 'RO 5 Linhas + Skill (Auto)' : 'RO 5 Linhas + Skill';
  } else {
    // Standard RO 4-Row (Stand / Walk / Attack / Hurt & Dying) — also handles 2-row fallback cleanly
    const rStand = splitRow(getRowBy1Based(config?.rowIdle, 0), activeRows[0].frames);
    const rWalkRaw =
      activeRows.length >= 2
        ? splitRow(getRowBy1Based(config?.rowWalk, 1), rStand.front)
        : rStand;
    const rAtk =
      activeRows.length >= 3
        ? splitRow(getRowBy1Based(config?.rowAttack, 2), rWalkRaw.front)
        : config?.rowAttack && config.rowAttack > 0
          ? splitRow(getRowBy1Based(config.rowAttack, 1), rWalkRaw.front)
          : rWalkRaw;
    const rHurt =
      activeRows.length >= 4
        ? splitRow(getRowBy1Based(config?.rowHurtDead, 3), [rStand.front[0]])
        : config?.rowHurtDead && config.rowHurtDead > 0
          ? splitRow(getRowBy1Based(config.rowHurtDead, activeRows.length - 1), [rStand.front[0]])
          : { front: [rStand.front[0]], back: [rStand.back[0]] };
    const rSkill =
      config?.rowSkill && config.rowSkill > 0
        ? splitRow(getRowBy1Based(config.rowSkill, 2), rAtk.front)
        : rAtk;

    idleFront = rStand.front;
    idleBack = rStand.back;
    walkFront = synthesizeMonsterWalk(idleFront, rWalkRaw.front);
    walkBack = synthesizeMonsterWalk(idleBack, rWalkRaw.back);
    attackFront = rAtk.front;
    attackBack = rAtk.back;
    skillFront = rSkill.front;
    skillBack = rSkill.back;
    const hd = extractHurtAndDeadClips(rHurt.front, rHurt.back, [idleFront[0]], [idleBack[0]]);
    hitFront = hd.hitFront;
    hitBack = hd.hitBack;
    deadFront = hd.deadFront;
    deadBack = hd.deadBack;
    layoutLabel =
      preset === 'auto' ? 'RO 4 Linhas Padrão (Auto)' : 'RO 4 Linhas Padrão';
  }

  if (hasManualRowOverride) {
    layoutLabel = `${layoutLabel} · Manual`;
  }

  const baseHeightPx = medianHeight(idleFront);

  return {
    url,
    mode: 'monster',
    imgWidth: imgW,
    imgHeight: imgH,
    kind: 'multi_row',
    rowCount: activeRows.length,
    totalFrames,
    baseHeightPx,
    idle: [idleFront, idleFront, idleFront, idleBack, idleBack],
    walk: [walkFront, walkFront, walkFront, walkBack, walkBack],
    attackFront,
    attackBack,
    skillFront,
    skillBack,
    hitFront,
    hitBack,
    deadFront,
    deadBack,
    previewFrame: idleFront[0],
    detectedRows: detectedRowsAll,
    detectedLayoutLabel: layoutLabel,
    flipHorizontal: flipH,
    processedCanvas,
  };
}

function extractRawRowsFromImage(
  img: HTMLImageElement,
  mode: SpriteSheetMode,
): {
  imgW: number;
  imgH: number;
  fullBox: SpriteFrameBox;
  rowFrames: SpriteFrameBox[][];
  rowGroups: SpriteFrameBox[][][];
  totalFrames: number;
  hadTextLabels: boolean;
} {
  const imgW = img.naturalWidth || img.width || 1;
  const imgH = img.naturalHeight || img.height || 1;

  const canvas = document.createElement('canvas');
  canvas.width = imgW;
  canvas.height = imgH;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });

  const fullBox: SpriteFrameBox = {
    x: 0,
    y: 0,
    w: imgW,
    h: imgH,
    u0: 0,
    u1: 1,
    vBottom: 0,
    vTop: 1,
    aspect: imgW / imgH,
    footXNorm: 0.5,
    neckXNorm: 0.5,
    neckYFromBottomNorm: 0.9,
    isFallenPose: false,
  };

  if (!ctx) {
    return {
      imgW,
      imgH,
      fullBox,
      rowFrames: [],
      rowGroups: [],
      totalFrames: 0,
      hadTextLabels: false,
    };
  }

  ctx.clearRect(0, 0, imgW, imgH);
  ctx.drawImage(img, 0, 0);

  let data: Uint8ClampedArray;
  try {
    data = ctx.getImageData(0, 0, imgW, imgH).data;
  } catch {
    return {
      imgW,
      imgH,
      fullBox,
      rowFrames: [],
      rowGroups: [],
      totalFrames: 0,
      hadTextLabels: false,
    };
  }

  // 1. Detect horizontal row bands where alpha > 12
  const rowHas = new Uint8Array(imgH);
  for (let y = 0; y < imgH; y++) {
    const rowOff = y * imgW;
    for (let x = 0; x < imgW; x++) {
      if (data[(rowOff + x) * 4 + 3] > 12) {
        rowHas[y] = 1;
        break;
      }
    }
  }

  const rawRows: Array<[number, number]> = [];
  let inRow = false;
  let rStart = 0;
  const minRowGap = Math.max(3, Math.floor(imgH * (mode === 'head' ? 0.0025 : 0.004)));
  const minRowHeight = Math.max(6, Math.floor(imgH * (mode === 'head' ? 0.009 : 0.015)));
  let gapCount = 0;
  for (let y = 0; y <= imgH; y++) {
    const has = y < imgH ? rowHas[y] === 1 : false;
    if (has) {
      if (!inRow) {
        inRow = true;
        rStart = y;
      }
      gapCount = 0;
    } else if (inRow) {
      gapCount++;
      if (gapCount > minRowGap || y === imgH) {
        const rEnd = y - gapCount;
        if (rEnd - rStart + 1 >= minRowHeight) {
          rawRows.push([rStart, rEnd]);
        }
        inRow = false;
        gapCount = 0;
      }
    }
  }

  if (rawRows.length === 0) {
    return {
      imgW,
      imgH,
      fullBox,
      rowFrames: [],
      rowGroups: [],
      totalFrames: 0,
      hadTextLabels: false,
    };
  }

  // Detect vertically merged bands caused by staggered middle pickup/crouch sprites
  // (common in Ragnarok Female & job sheets like Swordsman_-_Female)
  if (mode !== 'head' && rawRows.length >= 2) {
    const heights = rawRows
      .map(([y0, y1]) => y1 - y0 + 1)
      .sort((a, b) => a - b);
    const medBandH = heights[Math.floor(heights.length / 2)] || 1;
    const hasMergedBand = heights.some((bh) => bh > medBandH * 1.75);
    if (hasMergedBand) {
      const ccResult = extractConnectedComponentRows(data, imgW, imgH, mode);
      if (ccResult && ccResult.rowFrames.length >= 6) {
        return { imgW, imgH, fullBox, ...ccResult, hadTextLabels: false };
      }
    }
  }

  // 2. For each horizontal row band, slice individual frames and cluster into groups
  const rowFrames: SpriteFrameBox[][] = [];
  const rowGroups: SpriteFrameBox[][][] = [];
  let totalFrames = 0;
  let hadTextLabels = false;

  for (const [y0, y1] of rawRows) {
    const colHas = new Uint8Array(imgW);
    for (let x = 0; x < imgW; x++) {
      for (let y = y0; y <= y1; y++) {
        if (data[(y * imgW + x) * 4 + 3] > 12) {
          colHas[x] = 1;
          break;
        }
      }
    }

    const colSpans: Array<[number, number]> = [];
    let inCol = false;
    let cStart = 0;
    const minColGap = Math.max(2, Math.floor((y1 - y0 + 1) * 0.03));
    let cGap = 0;
    for (let x = 0; x <= imgW; x++) {
      const has = x < imgW ? colHas[x] === 1 : false;
      if (has) {
        if (!inCol) {
          inCol = true;
          cStart = x;
        }
        cGap = 0;
      } else if (inCol) {
        cGap++;
        if (cGap > minColGap || x === imgW) {
          const cEnd = x - cGap;
          if (cEnd - cStart + 1 >= 6) {
            colSpans.push([cStart, cEnd]);
          }
          inCol = false;
          cGap = 0;
        }
      }
    }

    let boxes = colSpans.map(([c0, c1]) =>
      makeFrameBox(data, imgW, imgH, c0, y0, c1, y1, mode),
    );
    if (mode === 'monster') {
      const before = boxes.length;
      boxes = boxes.filter((b) => {
        if (b.w < 10 && b.h < 10) return false;
        if (isMonochromeTextBox(data, imgW, b)) {
          hadTextLabels = true;
          return false;
        }
        return true;
      });
      if (boxes.length < before) {
        hadTextLabels = true;
      }
    }
    if (boxes.length === 0) continue;

    const avgW = boxes.reduce((acc, b) => acc + b.w, 0) / boxes.length;
    const rowGaps: number[] = [];
    for (let gi = 1; gi < boxes.length; gi++) {
      rowGaps.push(boxes[gi].x - (boxes[gi - 1].x + boxes[gi - 1].w));
    }
    rowGaps.sort((a, b) => a - b);
    const medGap =
      rowGaps.length > 0 ? rowGaps[Math.floor(rowGaps.length / 2)] : 0;
    const groupGapThreshold = Math.max(28, avgW * 0.58, medGap * 1.75);
    const groups: SpriteFrameBox[][] = [];
    for (const box of boxes) {
      const lastGroup = groups[groups.length - 1];
      if (!lastGroup) {
        groups.push([box]);
      } else {
        const prev = lastGroup[lastGroup.length - 1];
        const gap = box.x - (prev.x + prev.w);
        if (gap > groupGapThreshold) {
          groups.push([box]);
        } else {
          lastGroup.push(box);
        }
      }
    }

    rowFrames.push(boxes);
    rowGroups.push(groups);
    totalFrames += boxes.length;
  }

  return { imgW, imgH, fullBox, rowFrames, rowGroups, totalFrames, hadTextLabels };
}

/**
 * 2D connected-component row slicer for Ragnarok character sheets where staggered
 * middle poses (e.g. pickup/crouch) bridge the vertical alpha gap between walk rows.
 */
function extractConnectedComponentRows(
  data: Uint8ClampedArray,
  imgW: number,
  imgH: number,
  mode: SpriteSheetMode,
): {
  rowFrames: SpriteFrameBox[][];
  rowGroups: SpriteFrameBox[][][];
  totalFrames: number;
} | null {
  const scale = 2;
  const mw = Math.ceil(imgW / scale);
  const mh = Math.ceil(imgH / scale);
  const mask = new Uint8Array(mw * mh);

  for (let y = 0; y < imgH; y++) {
    const my = y >> 1;
    const rowOff = y * imgW;
    const maskRowOff = my * mw;
    for (let x = 0; x < imgW; x++) {
      if (data[(rowOff + x) * 4 + 3] > 12) {
        mask[maskRowOff + (x >> 1)] = 1;
      }
    }
  }

  // Dilate mask by 1 cell (~2px) so detached sprite pixels stay within their character blob
  const dil = new Uint8Array(mw * mh);
  for (let y = 0; y < mh; y++) {
    const y0 = Math.max(0, y - 1);
    const y1 = Math.min(mh - 1, y + 1);
    for (let x = 0; x < mw; x++) {
      if (!mask[y * mw + x]) continue;
      const x0 = Math.max(0, x - 1);
      const x1 = Math.min(mw - 1, x + 1);
      for (let ny = y0; ny <= y1; ny++) {
        const nOff = ny * mw;
        for (let nx = x0; nx <= x1; nx++) {
          dil[nOff + nx] = 1;
        }
      }
    }
  }

  interface BlobBox {
    x0: number;
    x1: number;
    y0: number;
    y1: number;
    cy: number;
    h: number;
  }

  const vis = new Uint8Array(mw * mh);
  const queue = new Int32Array(mw * mh);
  const blobs: BlobBox[] = [];

  for (let i = 0; i < mw * mh; i++) {
    if (!dil[i] || vis[i]) continue;
    let qHead = 0;
    let qTail = 0;
    queue[qTail++] = i;
    vis[i] = 1;
    let minX = mw;
    let maxX = 0;
    let minY = mh;
    let maxY = 0;

    while (qHead < qTail) {
      const cur = queue[qHead++];
      const cx = cur % mw;
      const cy = (cur / mw) | 0;
      if (cx < minX) minX = cx;
      if (cx > maxX) maxX = cx;
      if (cy < minY) minY = cy;
      if (cy > maxY) maxY = cy;

      if (cx > 0 && dil[cur - 1] && !vis[cur - 1]) {
        vis[cur - 1] = 1;
        queue[qTail++] = cur - 1;
      }
      if (cx + 1 < mw && dil[cur + 1] && !vis[cur + 1]) {
        vis[cur + 1] = 1;
        queue[qTail++] = cur + 1;
      }
      if (cy > 0 && dil[cur - mw] && !vis[cur - mw]) {
        vis[cur - mw] = 1;
        queue[qTail++] = cur - mw;
      }
      if (cy + 1 < mh && dil[cur + mw] && !vis[cur + mw]) {
        vis[cur + mw] = 1;
        queue[qTail++] = cur + mw;
      }
    }

    const bx0 = Math.max(0, minX * scale);
    const bx1 = Math.min(imgW - 1, (maxX + 1) * scale);
    const by0 = Math.max(0, minY * scale);
    const by1 = Math.min(imgH - 1, (maxY + 1) * scale);
    if (bx1 - bx0 >= 12 && by1 - by0 >= 12) {
      blobs.push({
        x0: bx0,
        x1: bx1,
        y0: by0,
        y1: by1,
        cy: (by0 + by1) / 2,
        h: by1 - by0 + 1,
      });
    }
  }

  if (blobs.length < 12) return null;

  const sortedH = blobs.map((b) => b.h).sort((a, b) => a - b);
  const medH = sortedH[sortedH.length >> 1] || 100;

  // Cluster primary rows from the left-half idle/walk/attack columns (x0 < 48% width)
  const leftBlobs = blobs
    .filter((b) => b.x0 < imgW * 0.48)
    .sort((a, b) => a.cy - b.cy);
  const clusters: Array<{ cy: number; items: BlobBox[] }> = [];
  for (const b of leftBlobs) {
    const match = clusters.find((r) => Math.abs(b.cy - r.cy) < medH * 0.48);
    if (match) {
      match.items.push(b);
      match.cy =
        match.items.reduce((acc, it) => acc + it.cy, 0) / match.items.length;
    } else {
      clusters.push({ cy: b.cy, items: [b] });
    }
  }
  clusters.sort((a, b) => a.cy - b.cy);

  // Assign right-side blobs aligned to their matching row; collect leftover multi-frame right rows (e.g. Taekwon kicks)
  const rightBlobs = blobs.filter((b) => b.x0 >= imgW * 0.48);
  const unmatchedRight: BlobBox[] = [];
  for (const b of rightBlobs) {
    let best: { cy: number; items: BlobBox[] } | null = null;
    let bestDist = Infinity;
    for (const r of clusters) {
      const dist = Math.abs(b.cy - r.cy);
      if (dist < bestDist) {
        bestDist = dist;
        best = r;
      }
    }
    if (best && bestDist < medH * 0.52) {
      best.items.push(b);
    } else {
      unmatchedRight.push(b);
    }
  }

  // Cluster any substantial unmatched right-side animation rows (>= 4 frames), skipping 2-frame staggered pickups
  if (unmatchedRight.length >= 4) {
    unmatchedRight.sort((a, b) => a.cy - b.cy);
    const extraRightClusters: Array<{ cy: number; items: BlobBox[] }> = [];
    for (const b of unmatchedRight) {
      const match = extraRightClusters.find((r) => Math.abs(b.cy - r.cy) < medH * 0.5);
      if (match) {
        match.items.push(b);
        match.cy =
          match.items.reduce((acc, it) => acc + it.cy, 0) / match.items.length;
      } else {
        extraRightClusters.push({ cy: b.cy, items: [b] });
      }
    }
    for (const er of extraRightClusters) {
      if (er.items.length >= 4) {
        clusters.push(er);
      }
    }
  }

  const rowFrames: SpriteFrameBox[][] = [];
  const rowGroups: SpriteFrameBox[][][] = [];
  let totalFrames = 0;

  for (const r of clusters) {
    r.items.sort((a, b) => a.x0 - b.x0);
    const boxes = r.items.map((b) =>
      makeFrameBox(data, imgW, imgH, b.x0, b.y0, b.x1, b.y1, mode),
    );
    if (boxes.length === 0) continue;

    const avgW = boxes.reduce((acc, b) => acc + b.w, 0) / boxes.length;
    const rowGaps: number[] = [];
    for (let gi = 1; gi < boxes.length; gi++) {
      rowGaps.push(boxes[gi].x - (boxes[gi - 1].x + boxes[gi - 1].w));
    }
    rowGaps.sort((a, b) => a - b);
    const medGap =
      rowGaps.length > 0 ? rowGaps[Math.floor(rowGaps.length / 2)] : 0;
    const groupGapThreshold = Math.max(28, avgW * 0.58, medGap * 1.75);
    const groups: SpriteFrameBox[][] = [];
    for (const box of boxes) {
      const lastGroup = groups[groups.length - 1];
      if (!lastGroup) {
        groups.push([box]);
      } else {
        const prev = lastGroup[lastGroup.length - 1];
        const gap = box.x - (prev.x + prev.w);
        if (gap > groupGapThreshold) {
          groups.push([box]);
        } else {
          lastGroup.push(box);
        }
      }
    }

    rowFrames.push(boxes);
    rowGroups.push(groups);
    totalFrames += boxes.length;
  }

  return { rowFrames, rowGroups, totalFrames };
}

interface DividerLineH {
  y: number;
  x0: number;
  x1: number;
}

interface DividerLineV {
  x: number;
  y0: number;
  y1: number;
}

/**
 * Detects straight 1px dark box divider lines (common on Spriters Resource RO sheets
 * like Gunslinger) and clears their alpha on the analysis buffer so sprites slice cleanly.
 */
function stripStraightDividerLines(
  data: Uint8ClampedArray,
  imgW: number,
  imgH: number,
): { hLines: DividerLineH[]; vLines: DividerLineV[] } {
  const minHRun = Math.max(90, Math.floor(imgW * 0.22));
  const minVRun = Math.max(90, Math.floor(imgH * 0.09));

  const isDarkOpaque = (x: number, y: number): boolean => {
    const o = (y * imgW + x) * 4;
    return data[o + 3] > 128 && data[o] < 24 && data[o + 1] < 24 && data[o + 2] < 24;
  };

  const hLines: DividerLineH[] = [];
  const vLines: DividerLineV[] = [];

  for (let y = 0; y < imgH; y++) {
    let run = 0;
    for (let x = 0; x <= imgW; x++) {
      if (x < imgW && isDarkOpaque(x, y)) {
        run++;
      } else {
        if (run >= minHRun) {
          hLines.push({ y, x0: x - run, x1: x - 1 });
        }
        run = 0;
      }
    }
  }

  for (let x = 0; x < imgW; x++) {
    let run = 0;
    for (let y = 0; y <= imgH; y++) {
      if (y < imgH && isDarkOpaque(x, y)) {
        run++;
      } else {
        if (run >= minVRun) {
          vLines.push({ x, y0: y - run, y1: y - 1 });
        }
        run = 0;
      }
    }
  }

  if (hLines.length >= 2 && vLines.length >= 2) {
    for (const hl of hLines) {
      for (let x = hl.x0; x <= hl.x1; x++) {
        data[(hl.y * imgW + x) * 4 + 3] = 0;
      }
    }
    for (const vl of vLines) {
      for (let y = vl.y0; y <= vl.y1; y++) {
        data[(y * imgW + vl.x) * 4 + 3] = 0;
      }
    }
  }

  return { hLines, vLines };
}

/**
 * Slices box-divided Ragnarok sheets (e.g. Gunslinger Male) where 1px dark lines
 * partition a top Idle/Sit strip from independent left (Walk + Special) and right
 * (Hurt/Dead + Attack) column layouts.
 */
function analyzeBoxDividedRoSheet(
  url: string,
  mode: SpriteSheetMode,
  data: Uint8ClampedArray,
  imgW: number,
  imgH: number,
  hLines: DividerLineH[],
  vLines: DividerLineV[],
): AnalyzedSpriteSheet | null {
  // Find the topmost wide horizontal divider separating Idle/Sit strip from body grid
  const topLine = hLines
    .filter((l) => l.x1 - l.x0 + 1 >= imgW * 0.72 && l.y > 40 && l.y < imgH * 0.35)
    .sort((a, b) => a.y - b.y)[0];
  if (!topLine) return null;

  const topLineY = topLine.y;

  // Vertical center dividers below topLineY (handles shifted split lines like x=534 / x=583)
  const centerVLines = vLines.filter(
    (vl) =>
      vl.x >= imgW * 0.35 &&
      vl.x <= imgW * 0.68 &&
      vl.y1 > topLineY + 20,
  );
  if (centerVLines.length === 0) return null;

  const getSplitX = (cy: number): number => {
    const covering = centerVLines.find((vl) => cy >= vl.y0 - 12 && cy <= vl.y1 + 12);
    if (covering) return covering.x;
    let nearest = centerVLines[0];
    let bestD = Infinity;
    for (const vl of centerVLines) {
      const midY = (vl.y0 + vl.y1) * 0.5;
      const d = Math.abs(cy - midY);
      if (d < bestD) {
        bestD = d;
        nearest = vl;
      }
    }
    return nearest.x;
  };

  // Extract 1x connected components (with 1px dilation so detached weapon/outline pixels stay attached)
  const totalPx = imgW * imgH;
  const dil = new Uint8Array(totalPx);
  for (let y = 0; y < imgH; y++) {
    const rowOff = y * imgW;
    for (let x = 0; x < imgW; x++) {
      if (data[(rowOff + x) * 4 + 3] > 12) {
        const y0 = Math.max(0, y - 1);
        const y1 = Math.min(imgH - 1, y + 1);
        const x0 = Math.max(0, x - 1);
        const x1 = Math.min(imgW - 1, x + 1);
        for (let ny = y0; ny <= y1; ny++) {
          const nOff = ny * imgW;
          for (let nx = x0; nx <= x1; nx++) {
            dil[nOff + nx] = 1;
          }
        }
      }
    }
  }

  const vis = new Uint8Array(totalPx);
  const queue = new Int32Array(totalPx);
  const boxes: SpriteFrameBox[] = [];

  for (let i = 0; i < totalPx; i++) {
    if (!dil[i] || vis[i]) continue;
    let qHead = 0;
    let qTail = 0;
    queue[qTail++] = i;
    vis[i] = 1;
    let minX = imgW;
    let maxX = 0;
    let minY = imgH;
    let maxY = 0;

    while (qHead < qTail) {
      const cur = queue[qHead++];
      const cx = cur % imgW;
      const cy = (cur / imgW) | 0;
      if (cx < minX) minX = cx;
      if (cx > maxX) maxX = cx;
      if (cy < minY) minY = cy;
      if (cy > maxY) maxY = cy;

      if (cx > 0 && dil[cur - 1] && !vis[cur - 1]) {
        vis[cur - 1] = 1;
        queue[qTail++] = cur - 1;
      }
      if (cx + 1 < imgW && dil[cur + 1] && !vis[cur + 1]) {
        vis[cur + 1] = 1;
        queue[qTail++] = cur + 1;
      }
      if (cy > 0 && dil[cur - imgW] && !vis[cur - imgW]) {
        vis[cur - imgW] = 1;
        queue[qTail++] = cur - imgW;
      }
      if (cy + 1 < imgH && dil[cur + imgW] && !vis[cur + imgW]) {
        vis[cur + imgW] = 1;
        queue[qTail++] = cur + imgW;
      }
    }

    if (maxX - minX >= 12 && maxY - minY >= 12) {
      boxes.push(makeFrameBox(data, imgW, imgH, minX, minY, maxX, maxY, mode));
    }
  }

  if (boxes.length < 40) return null;

  const medH = medianHeight(boxes);
  const clusterRows = (list: SpriteFrameBox[]): SpriteFrameBox[][] => {
    const sorted = [...list].sort((a, b) => a.y + a.h * 0.5 - (b.y + b.h * 0.5));
    const clusters: Array<{ cy: number; items: SpriteFrameBox[] }> = [];
    for (const b of sorted) {
      const cy = b.y + b.h * 0.5;
      const match = clusters.find((r) => Math.abs(cy - r.cy) < medH * 0.5);
      if (match) {
        match.items.push(b);
        match.cy =
          match.items.reduce((acc, it) => acc + it.y + it.h * 0.5, 0) /
          match.items.length;
      } else {
        clusters.push({ cy, items: [b] });
      }
    }
    clusters.sort((a, b) => a.cy - b.cy);
    return clusters.map((c) => c.items.sort((a, b) => a.x - b.x));
  };

  const topBoxes = boxes
    .filter((b) => b.y + b.h * 0.5 < topLineY)
    .sort((a, b) => a.x - b.x);
  if (topBoxes.length < 5) return null;

  const belowBoxes = boxes.filter((b) => b.y + b.h * 0.5 > topLineY);
  const leftBoxes = belowBoxes.filter((b) => b.x + b.w * 0.5 < getSplitX(b.y + b.h * 0.5));
  const rightBoxes = belowBoxes.filter((b) => b.x + b.w * 0.5 >= getSplitX(b.y + b.h * 0.5));

  const leftRows = clusterRows(leftBoxes);
  const rightRows = clusterRows(rightBoxes);

  // Need 5 walk rows of >= 6 frames each on the left half
  if (leftRows.length < 5 || leftRows.slice(0, 5).some((r) => r.length < 6)) {
    return null;
  }

  const idle5 = mapFramesTo5Dirs(topBoxes.slice(0, 5));
  const baseHeightPx = medianHeight(idle5);

  const walk0 = leftRows[0];
  const walk1 = leftRows[1];
  const walk2 = leftRows[2];
  const walk3 = leftRows[3];
  const walk4 = leftRows[4];

  // Hurt / Dead front & back: top 2 short rows (2–4 frames) on the right half
  const hurtFrontRow =
    rightRows[0] && rightRows[0].length >= 2 && rightRows[0].length <= 4
      ? rightRows[0]
      : [];
  const hurtBackRow =
    rightRows[1] && rightRows[1].length >= 2 && rightRows[1].length <= 4
      ? rightRows[1]
      : [];

  const markFallen = (frame: SpriteFrameBox): SpriteFrameBox =>
    frame.aspect >= 1.02 ? { ...frame, isFallenPose: true } : frame;

  const hitFront =
    hurtFrontRow.length >= 3
      ? [hurtFrontRow[0], hurtFrontRow[1]]
      : hurtFrontRow.length >= 1
        ? [hurtFrontRow[0]]
        : [idle5[1]];
  const deadFront =
    hurtFrontRow.length >= 1
      ? [markFallen(hurtFrontRow[hurtFrontRow.length - 1])]
      : [idle5[1]];

  const hitBack =
    hurtBackRow.length >= 3
      ? [hurtBackRow[0], hurtBackRow[1]]
      : hurtBackRow.length >= 1
        ? [hurtBackRow[0]]
        : [idle5[3]];
  const deadBack =
    hurtBackRow.length >= 1
      ? [markFallen(hurtBackRow[hurtBackRow.length - 1])]
      : [idle5[3]];

  const rightActionRows = rightRows.slice(hurtFrontRow.length > 0 ? 2 : 0);
  const leftExtraRows = leftRows.slice(5);

  // Attack: clean upright directional firearm aim & shoot (Right action rows 0 & 1)
  const attackFront =
    rightActionRows[0]?.length >= 3
      ? rightActionRows[0]
      : leftExtraRows[1]?.length >= 3
        ? leftExtraRows[1]
        : walk1.slice(0, 4);
  const attackBack =
    rightActionRows[1]?.length >= 3
      ? rightActionRows[1]
      : leftExtraRows[2]?.length >= 3
        ? leftExtraRows[2]
        : walk3.slice(0, 4);

  // Skill: flashy Dual Pistols Desperado (Left extra rows 1 & 2) or secondary Right action rows
  const skillFront =
    leftExtraRows.length >= 3 && leftExtraRows[1].length >= 4
      ? leftExtraRows[1]
      : rightActionRows[2]?.length >= 3
        ? rightActionRows[2]
        : attackFront;
  const skillBack =
    leftExtraRows.length >= 3 && leftExtraRows[2].length >= 4
      ? leftExtraRows[2]
      : rightActionRows[3]?.length >= 3
        ? rightActionRows[3]
        : attackBack;

  return {
    url,
    mode,
    imgWidth: imgW,
    imgHeight: imgH,
    kind: 'ro_full',
    rowCount: 1 + leftRows.length + rightRows.length,
    totalFrames: boxes.length,
    baseHeightPx,
    idle: [[idle5[0]], [idle5[1]], [idle5[2]], [idle5[3]], [idle5[4]]],
    walk: [walk0, walk1, walk2, walk3, walk4],
    attackFront,
    attackBack,
    skillFront,
    skillBack,
    hitFront,
    hitBack,
    deadFront,
    deadBack,
    previewFrame: idle5[0],
  };
}

function sliceImagePixels(
  url: string,
  img: HTMLImageElement,
  mode: SpriteSheetMode,
  rowIndex?: number,
  monsterConfig?: MonsterSheetSlicerConfig,
): AnalyzedSpriteSheet {
  // Smart Spriters Resource / RO monster sheet auto-slicer with full override support
  if (mode === 'monster') {
    return buildSmartMonsterSheet(url, img, monsterConfig);
  }

  // Check for box-divided RO sheets (1px dark border grid, e.g. Gunslinger Male) first
  if (mode !== 'head') {
    const imgW = img.naturalWidth || img.width || 1;
    const imgH = img.naturalHeight || img.height || 1;
    const canvas = document.createElement('canvas');
    canvas.width = imgW;
    canvas.height = imgH;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (ctx) {
      ctx.clearRect(0, 0, imgW, imgH);
      ctx.drawImage(img, 0, 0);
      try {
        const data = ctx.getImageData(0, 0, imgW, imgH).data;
        const { hLines, vLines } = stripStraightDividerLines(data, imgW, imgH);
        if (hLines.length >= 2 && vLines.length >= 2) {
          const boxSheet = analyzeBoxDividedRoSheet(
            url,
            mode,
            data,
            imgW,
            imgH,
            hLines,
            vLines,
          );
          if (boxSheet) return boxSheet;
        }
      } catch {
        // Fall through to standard row slicer
      }
    }
  }

  const { imgW, imgH, fullBox, rowFrames, rowGroups, totalFrames, hadTextLabels } =
    extractRawRowsFromImage(img, mode);

  if (rowFrames.length === 0) {
    return buildSingleSheet(url, mode, imgW, imgH, fullBox);
  }

  // Single-frame image (or trimmed single sprite)
  if (totalFrames <= 1) {
    const single = rowFrames[0]?.[0] ?? fullBox;
    return buildSingleSheet(url, mode, imgW, imgH, single);
  }

  // HEAD SHEET MODE: supports both single-row head sheets and multi-row head atlases
  if (mode === 'head') {
    const safeIdx =
      rowIndex !== undefined && rowIndex >= 0
        ? Math.min(rowFrames.length - 1, rowIndex)
        : 0;
    const primaryRow = rowFrames[safeIdx] ?? rowFrames[0];
    return buildHeadSheetFromRow(
      url,
      imgW,
      imgH,
      primaryRow,
      rowFrames.length,
      totalFrames,
    );
  }

  // FULL RAGNAROK 10-ROW CHARACTER SHEET DETECTION
  // Matches Swordsman_-_Male (10 rows: Row 0 Idle+Sit+HurtFront, Rows 1-5 Walk 5 dirs, Rows 6-9 Attack/Skill)
  if (
    rowFrames.length >= 6 &&
    rowFrames[0].length >= 5 &&
    rowGroups[1]?.[0]?.length >= 6 &&
    rowGroups[2]?.[0]?.length >= 6 &&
    rowGroups[3]?.[0]?.length >= 6 &&
    rowGroups[4]?.[0]?.length >= 6 &&
    rowGroups[5]?.[0]?.length >= 6
  ) {
    const row0Left = rowGroups[0][0];
    const idle5 = mapFramesTo5Dirs(row0Left.slice(0, 5));
    const baseHeightPx = medianHeight(idle5);

    const row0Right = rowGroups[0].length > 1 ? rowGroups[0][rowGroups[0].length - 1] : [];
    const row1Right = rowGroups[1].length > 1 ? rowGroups[1][rowGroups[1].length - 1] : [];
    const row2Right = rowGroups[2].length > 1 ? rowGroups[2][rowGroups[2].length - 1] : [];
    const row3Right = rowGroups[3].length > 1 ? rowGroups[3][rowGroups[3].length - 1] : [];
    const row4Right = rowGroups[4].length > 1 ? rowGroups[4][rowGroups[4].length - 1] : [];
    const row5Right = rowGroups[5].length > 1 ? rowGroups[5][rowGroups[5].length - 1] : [];

    // Some RO sheets (Swordsman/Acolyte/Archer/Merchant) put Hurt/Dead on Row 0-1 right,
    // Taekwon puts them on Row 1-2 right, and Mage puts them on Row 2-3 right.
    const endsWithFallen = (grp: SpriteFrameBox[]): boolean => {
      const last = grp[grp.length - 1];
      return Boolean(last && (last.isFallenPose || last.aspect >= 1.12));
    };
    const isTaekwonHurtLayout =
      !endsWithFallen(row0Right) &&
      endsWithFallen(row1Right) &&
      endsWithFallen(row2Right);
    const isMageHurtLayout =
      !endsWithFallen(row0Right) &&
      !isTaekwonHurtLayout &&
      endsWithFallen(row2Right);
    const hurtFrontGroup = isTaekwonHurtLayout
      ? row1Right
      : isMageHurtLayout
        ? row2Right
        : row0Right;
    const hurtBackGroup = isTaekwonHurtLayout
      ? row2Right
      : isMageHurtLayout
        ? row3Right
        : row1Right;

    const hitFront =
      hurtFrontGroup.length >= 4
        ? [hurtFrontGroup[1], hurtFrontGroup[2]]
        : hurtFrontGroup.length === 3
          ? [hurtFrontGroup[0], hurtFrontGroup[1]]
          : hurtFrontGroup.length >= 1
            ? [hurtFrontGroup[0]]
            : [idle5[1]];
    const deadFront =
      hurtFrontGroup.length >= 1
        ? [hurtFrontGroup[hurtFrontGroup.length - 1]]
        : [idle5[1]];

    const hitBack =
      hurtBackGroup.length >= 4
        ? [hurtBackGroup[1], hurtBackGroup[2]]
        : hurtBackGroup.length === 3
          ? [hurtBackGroup[0], hurtBackGroup[1]]
          : hurtBackGroup.length >= 1
            ? [hurtBackGroup[0]]
            : [idle5[3]];
    const deadBack =
      hurtBackGroup.length >= 1
        ? [hurtBackGroup[hurtBackGroup.length - 1]]
        : [idle5[3]];

    const walk0 = rowGroups[1][0];
    const walk1 = rowGroups[2][0];
    const walk2 = rowGroups[3][0];
    const walk3 = rowGroups[4][0];
    const walk4 = rowGroups[5][0];

    // Attack & Skill rows (Rows 6–10, plus Row 4-5 right for Archer/Mage/Merchant)
    const row6Groups = rowGroups[6] ?? [];
    const row7Groups = rowGroups[7] ?? [];
    const row8Groups = rowGroups[8] ?? [];
    const row9Groups = rowGroups[9] ?? [];

    // Archer/Merchant/Thief/Acolyte sheets place 5-7f front / 5-6f back attack clips on Row 4-5 right
    const hasBowDrawRows =
      !isMageHurtLayout &&
      !isTaekwonHurtLayout &&
      row4Right.length >= 5 &&
      row5Right.length >= 5;

    const attackFront =
      isTaekwonHurtLayout && (rowFrames[7]?.length ?? 0) >= 10
        ? rowFrames[7].slice(6)
        : hasBowDrawRows
          ? row4Right
          : isMageHurtLayout && row6Groups.length > 1 && row6Groups[1].length >= 3
            ? row6Groups[1]
            : row6Groups[0]?.length >= 3
              ? row6Groups[0]
              : row8Groups[0]?.length >= 3
                ? row8Groups[0]
                : row2Right.length >= 2
                  ? row2Right
                  : walk1.slice(0, 4);

    const attackBack =
      isTaekwonHurtLayout && (rowFrames[9]?.length ?? 0) >= 4
        ? rowFrames[9]
        : hasBowDrawRows
          ? row5Right
          : isMageHurtLayout && row7Groups.length > 1 && row7Groups[1].length >= 3
            ? row7Groups[1]
            : row7Groups[0]?.length >= 3
              ? row7Groups[0]
              : row9Groups[0]?.length >= 3
                ? row9Groups[0]
                : row3Right.length >= 2
                  ? row3Right
                  : walk3.slice(0, 4);

    const skillFront =
      isTaekwonHurtLayout && (rowFrames[10]?.length ?? 0) >= 4
        ? rowFrames[10]
        : isMageHurtLayout && row4Right.length >= 3
          ? row4Right
          : row6Groups.length > 1 && row6Groups[1].length >= 3
            ? row6Groups[1]
            : row8Groups.length > 1 && row8Groups[1].length >= 3
              ? row8Groups[1]
              : row2Right.length >= 2
                ? row2Right
                : attackFront;

    const skillBack =
      isTaekwonHurtLayout && (rowFrames[8]?.length ?? 0) >= 4
        ? rowFrames[8]
        : isMageHurtLayout && row5Right.length >= 3
          ? row5Right
          : row7Groups.length > 1 && row7Groups[1].length >= 3
            ? row7Groups[1]
            : row9Groups.length > 1 && row9Groups[1].length >= 3
              ? row9Groups[1]
              : row3Right.length >= 2
                ? row3Right
                : attackBack;

    return {
      url,
      mode,
      imgWidth: imgW,
      imgHeight: imgH,
      kind: 'ro_full',
      rowCount: rowFrames.length,
      totalFrames,
      baseHeightPx,
      idle: [[idle5[0]], [idle5[1]], [idle5[2]], [idle5[3]], [idle5[4]]],
      walk: [walk0, walk1, walk2, walk3, walk4],
      attackFront,
      attackBack,
      skillFront,
      skillBack,
      hitFront,
      hitBack,
      deadFront,
      deadBack,
      previewFrame: idle5[0],
    };
  }

  // COMPACT / GENERIC MULTI-ROW CHARACTER SHEET (1–9 rows)
  // Typical RO monster sheets have:
  // - Row 0: Idle (front + back or animated loop)
  // - Row 1: Walk (front + back or loop)
  // - Row 2: Attack (front + back or loop)
  // - Row 3: Hit / Dead (front + back or loop)
  const splitFrontBack = (rowIdx: number, fallback: SpriteFrameBox[]) => {
    const groups = rowGroups[rowIdx];
    const all = rowFrames[rowIdx];
    if (!all || all.length === 0) return { front: fallback, back: fallback };
    if (groups && groups.length >= 2) {
      return { front: groups[0], back: groups[1] };
    }
    return { front: all, back: all };
  };

  const idleRow = splitFrontBack(0, [rowFrames[0][0]]);
  const walkRow =
    rowFrames.length >= 2
      ? splitFrontBack(1, idleRow.front)
      : { front: idleRow.front, back: idleRow.back };
  const attackRow =
    rowFrames.length >= 3
      ? splitFrontBack(2, walkRow.front)
      : { front: walkRow.front, back: walkRow.back };
  const hitDeadRow =
    rowFrames.length >= 4
      ? splitFrontBack(3, [idleRow.front[0]])
      : { front: [idleRow.front[0]], back: [idleRow.back[0]] };
  const deadRow =
    rowFrames.length >= 5
      ? splitFrontBack(4, [hitDeadRow.front[hitDeadRow.front.length - 1]])
      : {
          front: [hitDeadRow.front[hitDeadRow.front.length - 1]],
          back: [hitDeadRow.back[hitDeadRow.back.length - 1]],
        };

  const baseHeightPx = medianHeight(idleRow.front);

  return {
    url,
    mode,
    imgWidth: imgW,
    imgHeight: imgH,
    kind: 'multi_row',
    rowCount: rowFrames.length,
    totalFrames,
    baseHeightPx,
    idle: [
      idleRow.front,
      idleRow.front,
      idleRow.front,
      idleRow.back,
      idleRow.back,
    ],
    walk: [
      walkRow.front,
      walkRow.front,
      walkRow.front,
      walkRow.back,
      walkRow.back,
    ],
    attackFront: attackRow.front,
    attackBack: attackRow.back,
    skillFront: attackRow.front,
    skillBack: attackRow.back,
    hitFront: [hitDeadRow.front[0]],
    hitBack: [hitDeadRow.back[0]],
    deadFront: deadRow.front,
    deadBack: deadRow.back,
    previewFrame: idleRow.front[0],
  };
}

function buildSingleSheet(
  url: string,
  mode: SpriteSheetMode,
  imgWidth: number,
  imgHeight: number,
  box: SpriteFrameBox,
): AnalyzedSpriteSheet {
  return {
    url,
    mode,
    imgWidth,
    imgHeight,
    kind: 'single',
    rowCount: 1,
    totalFrames: 1,
    baseHeightPx: box.h,
    idle: [[box], [box], [box], [box], [box]],
    walk: [[box], [box], [box], [box], [box]],
    attackFront: [box],
    attackBack: [box],
    skillFront: [box],
    skillBack: [box],
    hitFront: [box],
    hitBack: [box],
    deadFront: [box],
    deadBack: [box],
    previewFrame: box,
  };
}

function mapFramesTo5Dirs(
  frames: SpriteFrameBox[],
): [SpriteFrameBox, SpriteFrameBox, SpriteFrameBox, SpriteFrameBox, SpriteFrameBox] {
  const n = frames.length;
  if (n >= 5) {
    return [frames[0], frames[1], frames[2], frames[3], frames[4]];
  }
  if (n === 4) {
    return [frames[0], frames[1], frames[2], frames[3], frames[3]];
  }
  if (n === 3) {
    return [frames[0], frames[0], frames[1], frames[2], frames[2]];
  }
  if (n === 2) {
    return [frames[0], frames[0], frames[0], frames[1], frames[1]];
  }
  const f = frames[0];
  return [f, f, f, f, f];
}

function medianHeight(frames: SpriteFrameBox[]): number {
  if (!frames.length) return 100;
  const sorted = frames.map((f) => f.h).sort((a, b) => a - b);
  return Math.max(1, sorted[Math.floor(sorted.length / 2)]);
}

// ============================================================================
// Promise-deduped global cache (keyed by `${mode}|${url}` or `head|${url}#row=${n}`)
// ============================================================================

const analyzedCache = new Map<string, AnalyzedSpriteSheet>();
const pendingCache = new Map<string, Promise<AnalyzedSpriteSheet | null>>();
const imageCache = new Map<string, HTMLImageElement>();
const headAtlasRowsCache = new Map<string, AnalyzedSpriteSheet[]>();
const headAtlasPendingCache = new Map<string, Promise<AnalyzedSpriteSheet[]>>();
const monsterSlicerOverrides = new Map<string, MonsterSheetSlicerConfig>();

function makeSheetCacheKey(
  url: string,
  mode: SpriteSheetMode,
  rowIndex?: number,
): string {
  return mode === 'head' && rowIndex !== undefined
    ? `${mode}|${url}#row=${rowIndex}`
    : `${mode}|${url}`;
}

export function clearAnalyzedCacheForUrl(url: string): void {
  analyzedCache.delete(makeSheetCacheKey(url, 'monster'));
  pendingCache.delete(makeSheetCacheKey(url, 'monster'));
  analyzedCache.delete(makeSheetCacheKey(url, 'body'));
  pendingCache.delete(makeSheetCacheKey(url, 'body'));
}

export function setMonsterSlicerConfigForUrl(
  url: string,
  config: MonsterSheetSlicerConfig | null,
): void {
  if (!url) return;
  if (!config) {
    if (!monsterSlicerOverrides.has(url)) return;
    monsterSlicerOverrides.delete(url);
  } else {
    monsterSlicerOverrides.set(url, { ...config });
  }
  clearAnalyzedCacheForUrl(url);
}

export function getMonsterSlicerConfigForUrl(
  url: string,
): MonsterSheetSlicerConfig | undefined {
  return monsterSlicerOverrides.get(url);
}

/**
 * Live preview analyzer used inside the Sprites tab visual slicer editor
 * (does not mutate global caches until the user clicks Save).
 */
export async function analyzeMonsterSheetPreview(
  url: string,
  config: MonsterSheetSlicerConfig,
): Promise<AnalyzedSpriteSheet | null> {
  const baseUrl = url.split('#')[0];
  const img = await loadImageCached(baseUrl);
  if (!img) return null;
  const isDefaultCfg =
    config.preset === 'auto' &&
    config.frontBackMode === 'auto' &&
    !config.swapFrontBack &&
    !config.flipHorizontal &&
    !config.maxRows &&
    !config.rowIdle &&
    !config.rowWalk &&
    !config.rowAttack &&
    !config.rowSkill &&
    !config.rowHurtDead &&
    !config.cropTopPct &&
    !config.cropBottomPct &&
    !config.cropLeftPct &&
    !config.cropRightPct &&
    !config.removeSolidBg;
  if (isDefaultCfg && url.includes(RODA_FROG_SHEET_MARKER)) {
    return buildRodaOrTharaFrogSheetFromImage(url, img);
  }
  if (isDefaultCfg && url.includes(THIEF_BUG_SHEET_MARKER)) {
    return buildThiefBugSheetFromImage(url, img);
  }
  return buildSmartMonsterSheet(url, img, config);
}

export function getCachedAnalyzedSheet(
  url: string,
  mode: SpriteSheetMode = 'body',
  rowIndex?: number,
): AnalyzedSpriteSheet | null {
  return analyzedCache.get(makeSheetCacheKey(url, mode, rowIndex)) ?? null;
}

export function getCachedLoadedImage(url: string): HTMLImageElement | null {
  return imageCache.get(url) ?? imageCache.get(url.split('#')[0]) ?? null;
}

export function getCachedHeadAtlasRowCount(url: string): number {
  return headAtlasRowsCache.get(url)?.length ?? 0;
}

function loadImageCached(url: string): Promise<HTMLImageElement | null> {
  const cachedImg = imageCache.get(url);
  if (cachedImg && cachedImg.complete && cachedImg.naturalWidth > 0) {
    return Promise.resolve(cachedImg);
  }
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      imageCache.set(url, img);
      resolve(img);
    };
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

/**
 * Slices EVERY row of a multi-row Head Atlas PNG in a single pass and warms
 * the per-row cache so all 19+ hairstyles resolve instantaneously with 1 GPU texture.
 */
export function analyzeHeadAtlasUrl(url: string): Promise<AnalyzedSpriteSheet[]> {
  const existing = headAtlasRowsCache.get(url);
  if (existing) return Promise.resolve(existing);

  const inFlight = headAtlasPendingCache.get(url);
  if (inFlight) return inFlight;

  const promise = loadImageCached(url).then((img) => {
    headAtlasPendingCache.delete(url);
    if (!img) return [];
    const { imgW, imgH, fullBox, rowFrames, totalFrames } =
      extractRawRowsFromImage(img, 'head');

    const sheets: AnalyzedSpriteSheet[] =
      rowFrames.length === 0
        ? [buildSingleSheet(url, 'head', imgW, imgH, fullBox)]
        : rowFrames.map((row) =>
            buildHeadSheetFromRow(url, imgW, imgH, row, rowFrames.length, totalFrames),
          );

    headAtlasRowsCache.set(url, sheets);
    sheets.forEach((sheet, idx) => {
      analyzedCache.set(makeSheetCacheKey(url, 'head', idx), sheet);
    });
    if (sheets[0]) {
      analyzedCache.set(makeSheetCacheKey(url, 'head'), sheets[0]);
    }
    return sheets;
  });

  headAtlasPendingCache.set(url, promise);
  return promise;
}

const PORING_COMBO_MARKER = 'Poring__Santa_Poring____Angeling';

type Rect4 = readonly [number, number, number, number];

const PORING_IDLE_FRONT: Rect4[] = [
  [7, 11, 37, 36],
  [63, 10, 39, 37],
  [122, 9, 41, 39],
  [189, 14, 39, 33],
];
const PORING_IDLE_BACK: Rect4[] = [
  [251, 12, 37, 36],
  [310, 12, 39, 37],
  [371, 10, 41, 39],
  [438, 16, 39, 33],
];
const PORING_WALK_FRONT: Rect4[] = [
  [8, 73, 37, 31],
  [59, 74, 39, 30],
  [110, 74, 41, 30],
  [165, 74, 35, 31],
  [213, 70, 34, 34],
  [265, 73, 36, 31],
  [319, 74, 37, 31],
  [373, 74, 35, 31],
];
const PORING_WALK_BACK: Rect4[] = [
  [8, 132, 37, 31],
  [55, 133, 39, 30],
  [106, 133, 41, 30],
  [159, 131, 35, 31],
  [209, 129, 34, 34],
  [258, 132, 36, 31],
  [310, 132, 37, 31],
  [362, 133, 35, 31],
];
const PORING_HURT_DEAD_FRONT: Rect4[] = [
  [12, 213, 37, 36],
  [59, 216, 39, 32],
  [128, 201, 62, 48],
  [226, 190, 80, 66],
  [339, 195, 85, 66],
  [459, 230, 84, 29],
];
const PORING_HURT_DEAD_BACK: Rect4[] = [
  [11, 316, 37, 36],
  [58, 322, 38, 31],
  [124, 313, 62, 48],
  [225, 308, 80, 58],
  [353, 306, 85, 60],
  [461, 339, 84, 29],
];

// Angel wings extracted from the combo sheet's "Wings" box (y=473..495)
const ANGELING_WINGS_FRONT: Array<{ left: Rect4; right: Rect4 }> = [
  { left: [232, 474, 14, 19], right: [278, 476, 18, 19] },
  { left: [255, 473, 14, 19], right: [301, 476, 15, 20] },
];
const ANGELING_WINGS_BACK: Array<{ left: Rect4; right: Rect4 }> = [
  { left: [349, 475, 18, 19], right: [397, 476, 14, 19] },
  { left: [376, 476, 15, 20], right: [417, 478, 14, 18] },
];

function makeFixedRectFrameBox(
  imgW: number,
  imgH: number,
  [x, y, w, h]: Rect4,
  isFallenPose = false,
): SpriteFrameBox {
  const insetX = w > 4 ? 0.25 : 0;
  const insetY = h > 4 ? 0.25 : 0;
  return {
    x,
    y,
    w,
    h,
    u0: (x + insetX) / imgW,
    u1: (x + w - insetX) / imgW,
    vTop: 1 - (y + insetY) / imgH,
    vBottom: 1 - (y + h - insetY) / imgH,
    aspect: w / Math.max(1, h),
    footXNorm: 0.5,
    neckXNorm: 0.5,
    neckYFromBottomNorm: 0.85,
    isFallenPose,
  };
}

function buildPoringSheetFromComboImage(
  url: string,
  img: HTMLImageElement,
): AnalyzedSpriteSheet {
  const imgW = img.naturalWidth || img.width || 629;
  const imgH = img.naturalHeight || img.height || 558;
  const idleFront = PORING_IDLE_FRONT.map((r) => makeFixedRectFrameBox(imgW, imgH, r));
  const idleBack = PORING_IDLE_BACK.map((r) => makeFixedRectFrameBox(imgW, imgH, r));
  const walkFront = PORING_WALK_FRONT.map((r) => makeFixedRectFrameBox(imgW, imgH, r));
  const walkBack = PORING_WALK_BACK.map((r) => makeFixedRectFrameBox(imgW, imgH, r));
  const hurtDeadFront = PORING_HURT_DEAD_FRONT.map((r, i) =>
    makeFixedRectFrameBox(imgW, imgH, r, i >= 2),
  );
  const hurtDeadBack = PORING_HURT_DEAD_BACK.map((r, i) =>
    makeFixedRectFrameBox(imgW, imgH, r, i >= 2),
  );

  // Use the energetic hop/lunge frames of Walk for Attack & Skill
  const attackFront = [walkFront[2], walkFront[3], walkFront[4], walkFront[5], walkFront[6]];
  const attackBack = [walkBack[2], walkBack[3], walkBack[4], walkBack[5], walkBack[6]];

  return {
    url,
    mode: 'monster',
    imgWidth: imgW,
    imgHeight: imgH,
    kind: 'multi_row',
    rowCount: 5,
    totalFrames:
      idleFront.length +
      idleBack.length +
      walkFront.length +
      walkBack.length +
      hurtDeadFront.length +
      hurtDeadBack.length,
    baseHeightPx: 36,
    idle: [idleFront, idleFront, idleFront, idleBack, idleBack],
    walk: [walkFront, walkFront, walkFront, walkBack, walkBack],
    attackFront,
    attackBack,
    skillFront: attackFront,
    skillBack: attackBack,
    hitFront: [hurtDeadFront[0]],
    hitBack: [hurtDeadBack[0]],
    deadFront: hurtDeadFront.slice(1),
    deadBack: hurtDeadBack.slice(1),
    previewFrame: idleFront[0],
  };
}

/**
 * Composites Poring body frames + flapping angel wings from the combo sprite sheet
 * onto a clean pixel-art canvas for Angeling (2x2 winged Poring boss).
 */
function buildAngelingSheetFromComboImage(
  url: string,
  srcImg: HTMLImageElement,
): Promise<AnalyzedSpriteSheet | null> {
  const cellW = 92;
  const cellH = 74;
  const cols = 8;
  const rows = 6;
  const canvasW = cols * cellW;
  const canvasH = rows * cellH;

  const canvas = document.createElement('canvas');
  canvas.width = canvasW;
  canvas.height = canvasH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return Promise.resolve(null);
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, canvasW, canvasH);

  const drawWingedCell = (
    col: number,
    row: number,
    body: Rect4,
    isBack: boolean,
    flapIdx: number,
    includeWings: boolean,
  ): SpriteFrameBox => {
    const [bx, by, bw, bh] = body;
    const cellX = col * cellW;
    const cellY = row * cellH;
    const drawBodyX = Math.round(cellX + (cellW - bw) / 2);
    const drawBodyY = Math.round(cellY + cellH - bh - 4);

    let minX = drawBodyX;
    let maxX = drawBodyX + bw;
    let minY = drawBodyY;
    let maxY = drawBodyY + bh;

    if (includeWings) {
      const pair = isBack
        ? ANGELING_WINGS_BACK[flapIdx % ANGELING_WINGS_BACK.length]
        : ANGELING_WINGS_FRONT[flapIdx % ANGELING_WINGS_FRONT.length];
      const [lx, ly, lw, lh] = pair.left;
      const [rx, ry, rw, rh] = pair.right;
      const flapBob = flapIdx % 2 === 0 ? 0 : 2;

      // Exact pixel offsets measured from the artist's Angeling reference in the top-right corner
      const leftDestX = isBack ? drawBodyX - lw + 2 : drawBodyX - 13;
      const leftDestY = isBack ? drawBodyY + 1 + flapBob : drawBodyY - 11 + flapBob;
      const rightDestX = isBack ? drawBodyX + bw - 2 : drawBodyX + bw + 1;
      const rightDestY = isBack ? drawBodyY - 10 + flapBob : drawBodyY + 1 + flapBob;

      if (!isBack) {
        // Front: left wing slightly behind body, right wing flanking front-right
        ctx.drawImage(srcImg, lx, ly, lw, lh, leftDestX, leftDestY, lw, lh);
        ctx.drawImage(srcImg, bx, by, bw, bh, drawBodyX, drawBodyY, bw, bh);
        ctx.drawImage(srcImg, rx, ry, rw, rh, rightDestX, rightDestY, rw, rh);
      } else {
        // Back: both wings attached visibly on the back of the body
        ctx.drawImage(srcImg, bx, by, bw, bh, drawBodyX, drawBodyY, bw, bh);
        ctx.drawImage(srcImg, lx, ly, lw, lh, leftDestX, leftDestY, lw, lh);
        ctx.drawImage(srcImg, rx, ry, rw, rh, rightDestX, rightDestY, rw, rh);
      }

      minX = Math.min(minX, leftDestX, rightDestX);
      maxX = Math.max(maxX, leftDestX + lw, rightDestX + rw);
      minY = Math.min(minY, leftDestY, rightDestY);
      maxY = Math.max(maxY, leftDestY + lh, rightDestY + rh);
    } else {
      ctx.drawImage(srcImg, bx, by, bw, bh, drawBodyX, drawBodyY, bw, bh);
    }

    const clampedX = Math.max(0, minX);
    const clampedY = Math.max(0, minY);
    const clampedW = Math.min(canvasW - clampedX, maxX - clampedX);
    const clampedH = Math.min(canvasH - clampedY, maxY - clampedY);
    return makeFixedRectFrameBox(
      canvasW,
      canvasH,
      [clampedX, clampedY, clampedW, clampedH],
      !includeWings,
    );
  };

  // Row 0: Idle Front (0..3) & Idle Back (4..7)
  const idleFront = PORING_IDLE_FRONT.map((r, i) =>
    drawWingedCell(i, 0, r, false, i, true),
  );
  const idleBack = PORING_IDLE_BACK.map((r, i) =>
    drawWingedCell(4 + i, 0, r, true, i, true),
  );
  // Row 1: Walk / Attack Front (0..7)
  const walkFront = PORING_WALK_FRONT.map((r, i) =>
    drawWingedCell(i, 1, r, false, i, true),
  );
  // Row 2: Walk / Attack Back (0..7)
  const walkBack = PORING_WALK_BACK.map((r, i) =>
    drawWingedCell(i, 2, r, true, i, true),
  );
  // Row 3: Hurt & Dying Front (wings on hit + squish, jelly pop on death)
  const hurtDeadFront = PORING_HURT_DEAD_FRONT.map((r, i) =>
    drawWingedCell(i, 3, r, false, i, i <= 1),
  );
  // Row 4: Hurt & Dying Back
  const hurtDeadBack = PORING_HURT_DEAD_BACK.map((r, i) =>
    drawWingedCell(i, 4, r, true, i, i <= 1),
  );

  const attackFront = [walkFront[2], walkFront[3], walkFront[4], walkFront[5], walkFront[6]];
  const attackBack = [walkBack[2], walkBack[3], walkBack[4], walkBack[5], walkBack[6]];

  const sheet: AnalyzedSpriteSheet = {
    url,
    mode: 'monster',
    imgWidth: canvasW,
    imgHeight: canvasH,
    kind: 'multi_row',
    rowCount: 5,
    totalFrames:
      idleFront.length +
      idleBack.length +
      walkFront.length +
      walkBack.length +
      hurtDeadFront.length +
      hurtDeadBack.length,
    baseHeightPx: medianHeight(idleFront),
    idle: [idleFront, idleFront, idleFront, idleBack, idleBack],
    walk: [walkFront, walkFront, walkFront, walkBack, walkBack],
    attackFront,
    attackBack,
    skillFront: attackFront,
    skillBack: attackBack,
    hitFront: [hurtDeadFront[0]],
    hitBack: [hurtDeadBack[0]],
    deadFront: hurtDeadFront.slice(1),
    deadBack: hurtDeadBack.slice(1),
    previewFrame: idleFront[0],
  };

  return new Promise((resolve) => {
    const outImg = new Image();
    outImg.onload = () => {
      imageCache.set(url, outImg);
      resolve(sheet);
    };
    outImg.onerror = () => resolve(null);
    outImg.src = canvas.toDataURL('image/png');
  });
}

const LUNATIC_SHEET_MARKER = 'Enemies_-_Lunatic';

const LUNATIC_IDLE_FRONT: Rect4[] = [
  [11, 18, 29, 26],
  [55, 18, 30, 25],
  [98, 20, 33, 22],
  [142, 18, 30, 25],
];
const LUNATIC_IDLE_BACK: Rect4[] = [
  [186, 19, 31, 27],
  [233, 20, 33, 26],
  [282, 20, 36, 26],
  [333, 20, 33, 26],
];
const LUNATIC_WALK_FRONT: Rect4[] = [
  [11, 68, 27, 29],
  [55, 65, 28, 33],
  [101, 68, 27, 29],
  [145, 72, 31, 24],
];
const LUNATIC_WALK_BACK: Rect4[] = [
  [196, 67, 27, 36],
  [242, 70, 29, 28],
  [292, 70, 31, 31],
  [338, 75, 36, 26],
];
const LUNATIC_ATTACK_FRONT: Rect4[] = [
  [9, 126, 31, 29],
  [56, 121, 29, 33],
  [105, 124, 27, 29],
  [151, 128, 31, 24],
];
const LUNATIC_ATTACK_BACK: Rect4[] = [
  [203, 125, 26, 33],
  [249, 126, 30, 31],
  [300, 128, 29, 27],
  [348, 129, 36, 26],
];
const LUNATIC_HURT_DEAD_FRONT: Rect4[] = [
  [15, 177, 34, 25],
  [68, 177, 36, 25],
  [121, 178, 39, 24],
  [174, 179, 37, 29],
];
const LUNATIC_HURT_DEAD_BACK: Rect4[] = [
  [229, 179, 36, 26],
  [281, 181, 39, 24],
  [331, 182, 39, 23],
  [382, 180, 39, 26],
];

function buildLunaticSheetFromImage(
  url: string,
  img: HTMLImageElement,
): AnalyzedSpriteSheet {
  const imgW = img.naturalWidth || img.width || 471;
  const imgH = img.naturalHeight || img.height || 391;
  const idleFront = LUNATIC_IDLE_FRONT.map((r) => makeFixedRectFrameBox(imgW, imgH, r));
  const idleBack = LUNATIC_IDLE_BACK.map((r) => makeFixedRectFrameBox(imgW, imgH, r));
  const walkFront = LUNATIC_WALK_FRONT.map((r) => makeFixedRectFrameBox(imgW, imgH, r));
  const walkBack = LUNATIC_WALK_BACK.map((r) => makeFixedRectFrameBox(imgW, imgH, r));
  const attackFront = LUNATIC_ATTACK_FRONT.map((r) => makeFixedRectFrameBox(imgW, imgH, r));
  const attackBack = LUNATIC_ATTACK_BACK.map((r) => makeFixedRectFrameBox(imgW, imgH, r));
  const hurtDeadFront = LUNATIC_HURT_DEAD_FRONT.map((r, i) =>
    makeFixedRectFrameBox(imgW, imgH, r, i >= 2),
  );
  const hurtDeadBack = LUNATIC_HURT_DEAD_BACK.map((r, i) =>
    makeFixedRectFrameBox(imgW, imgH, r, i >= 2),
  );

  return {
    url,
    mode: 'monster',
    imgWidth: imgW,
    imgHeight: imgH,
    kind: 'multi_row',
    rowCount: 4,
    totalFrames:
      idleFront.length +
      idleBack.length +
      walkFront.length +
      walkBack.length +
      attackFront.length +
      attackBack.length +
      hurtDeadFront.length +
      hurtDeadBack.length,
    baseHeightPx: 26,
    idle: [idleFront, idleFront, idleFront, idleBack, idleBack],
    walk: [walkFront, walkFront, walkFront, walkBack, walkBack],
    attackFront,
    attackBack,
    skillFront: attackFront,
    skillBack: attackBack,
    hitFront: [hurtDeadFront[0]],
    hitBack: [hurtDeadBack[0]],
    deadFront: hurtDeadFront.slice(1),
    deadBack: hurtDeadBack.slice(1),
    previewFrame: idleFront[0],
  };
}

const PUPA_SHEET_MARKER = 'Enemies_-_Pupa';

// 13-frame single-row Pupa strip:
// 0..2 pulsing cocoon, 3..4 cracking open, 5 recoil hurt,
// 6..7 empty split shell, 8 flat green ooze puddle, 9..12 oozing death sequence
const PUPA_FRAMES: Rect4[] = [
  [6, 8, 28, 36],
  [45, 7, 29, 37],
  [87, 6, 30, 39],
  [127, 6, 29, 40],
  [166, 8, 35, 36],
  [211, 8, 19, 36],
  [241, 17, 34, 18],
  [285, 15, 30, 22],
  [325, 16, 58, 20],
  [394, 6, 42, 40],
  [447, 6, 45, 40],
  [505, 7, 48, 38],
  [565, 7, 50, 38],
];

function buildPupaSheetFromImage(
  url: string,
  img: HTMLImageElement,
): AnalyzedSpriteSheet {
  const imgW = img.naturalWidth || img.width || 618;
  const imgH = img.naturalHeight || img.height || 52;
  const frames = PUPA_FRAMES.map((r, i) =>
    makeFixedRectFrameBox(imgW, imgH, r, i === 6 || i === 7 || i === 8),
  );

  const idleLoop = [frames[0], frames[1], frames[2], frames[1]];
  const hatchSkill = [
    frames[0],
    frames[1],
    frames[2],
    frames[3],
    frames[4],
    frames[6],
    frames[7],
  ];
  const attackShake = [frames[1], frames[2], frames[3], frames[4]];
  const hitFrame = [frames[5]];
  const deadSequence = [frames[9], frames[10], frames[11], frames[12], frames[8]];

  return {
    url,
    mode: 'monster',
    imgWidth: imgW,
    imgHeight: imgH,
    kind: 'multi_row',
    rowCount: 1,
    totalFrames: frames.length,
    baseHeightPx: 37,
    idle: [idleLoop, idleLoop, idleLoop, idleLoop, idleLoop],
    walk: [idleLoop, idleLoop, idleLoop, idleLoop, idleLoop],
    attackFront: attackShake,
    attackBack: attackShake,
    skillFront: hatchSkill,
    skillBack: hatchSkill,
    hitFront: hitFrame,
    hitBack: hitFrame,
    deadFront: deadSequence,
    deadBack: deadSequence,
    previewFrame: frames[0],
  };
}

const CHONCHON_SHEET_MARKER = 'Enemies_-_Chonchon';

const CHONCHON_IDLE_FRONT: Rect4 = [12, 10, 19, 26];
const CHONCHON_IDLE_BACK: Rect4 = [48, 10, 20, 25];
const CHONCHON_ATTACK_FRONT: Rect4[] = [
  [11, 47, 19, 26],
  [44, 47, 26, 26],
  [88, 48, 26, 26],
  [134, 51, 36, 23],
];
const CHONCHON_ATTACK_BACK: Rect4[] = [
  [8, 91, 20, 25],
  [42, 92, 23, 24],
  [85, 93, 23, 24],
  [126, 93, 26, 28],
];
const CHONCHON_HURT_DEAD_FRONT: Rect4[] = [
  [8, 141, 20, 25],
  [42, 141, 24, 26],
  [78, 143, 26, 22],
];
const CHONCHON_HURT_DEAD_BACK: Rect4[] = [
  [117, 141, 20, 25],
  [151, 142, 23, 24],
  [187, 142, 24, 23],
];

// Insect wings extracted from Chonchon's "Wings" box (y=201..266)
const CHONCHON_WINGS_FRONT: Array<{ left: Rect4 | null; right: Rect4 }> = [
  { left: [13, 211, 9, 6], right: [33, 210, 14, 8] },
  { left: null, right: [73, 210, 12, 8] },
];
const CHONCHON_WINGS_BACK: Array<{ left: Rect4; right: Rect4 }> = [
  { left: [13, 258, 17, 8], right: [33, 250, 14, 9] },
  { left: [77, 256, 14, 9], right: [95, 250, 14, 5] },
];

/**
 * Composites Chonchon body frames + fast-flapping insect wings from the "Wings" box
 * onto a clean pixel-art canvas (excluding text labels and Pet accessories).
 */
function buildChonchonSheetFromImage(
  url: string,
  srcImg: HTMLImageElement,
): Promise<AnalyzedSpriteSheet | null> {
  const cellW = 60;
  const cellH = 44;
  const cols = 4;
  const rows = 6;
  const canvasW = cols * cellW;
  const canvasH = rows * cellH;

  const canvas = document.createElement('canvas');
  canvas.width = canvasW;
  canvas.height = canvasH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return Promise.resolve(null);
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, canvasW, canvasH);

  const drawChonchonCell = (
    col: number,
    row: number,
    body: Rect4,
    isBack: boolean,
    flapIdx: number,
    includeWings: boolean,
    hoverBobY = 0,
    isFallen = false,
  ): SpriteFrameBox => {
    const [bx, by, bw, bh] = body;
    const cellX = col * cellW;
    const cellY = row * cellH;
    const drawBodyX = Math.round(cellX + (cellW - bw) / 2);
    const drawBodyY = Math.round(cellY + cellH - bh - (isFallen ? 2 : 6) + hoverBobY);

    let minX = drawBodyX;
    let maxX = drawBodyX + bw;
    let minY = drawBodyY;
    let maxY = drawBodyY + bh;

    if (includeWings) {
      if (!isBack) {
        const flap = CHONCHON_WINGS_FRONT[flapIdx % CHONCHON_WINGS_FRONT.length];
        const [rx, ry, rw, rh] = flap.right;
        const rightDestX = drawBodyX + bw - (flapIdx % 2 === 0 ? 5 : 4);
        const rightDestY = drawBodyY + (flapIdx % 2 === 0 ? -1 : 4);

        if (flap.left) {
          const [lx, ly, lw, lh] = flap.left;
          const leftDestX = drawBodyX - 5;
          const leftDestY = drawBodyY + 1;
          ctx.drawImage(srcImg, lx, ly, lw, lh, leftDestX, leftDestY, lw, lh);
          minX = Math.min(minX, leftDestX);
          maxX = Math.max(maxX, leftDestX + lw);
          minY = Math.min(minY, leftDestY);
          maxY = Math.max(maxY, leftDestY + lh);
        }

        ctx.drawImage(srcImg, bx, by, bw, bh, drawBodyX, drawBodyY, bw, bh);
        ctx.drawImage(srcImg, rx, ry, rw, rh, rightDestX, rightDestY, rw, rh);

        minX = Math.min(minX, rightDestX);
        maxX = Math.max(maxX, rightDestX + rw);
        minY = Math.min(minY, rightDestY);
        maxY = Math.max(maxY, rightDestY + rh);
      } else {
        const flap = CHONCHON_WINGS_BACK[flapIdx % CHONCHON_WINGS_BACK.length];
        const [lx, ly, lw, lh] = flap.left;
        const [rx, ry, rw, rh] = flap.right;
        const leftDestX = drawBodyX - (flapIdx % 2 === 0 ? 11 : 8);
        const leftDestY = drawBodyY + (flapIdx % 2 === 0 ? 6 : 3);
        const rightDestX = drawBodyX + bw - (flapIdx % 2 === 0 ? 6 : 5);
        const rightDestY = drawBodyY + (flapIdx % 2 === 0 ? -2 : -1);

        ctx.drawImage(srcImg, bx, by, bw, bh, drawBodyX, drawBodyY, bw, bh);
        ctx.drawImage(srcImg, lx, ly, lw, lh, leftDestX, leftDestY, lw, lh);
        ctx.drawImage(srcImg, rx, ry, rw, rh, rightDestX, rightDestY, rw, rh);

        minX = Math.min(minX, leftDestX, rightDestX);
        maxX = Math.max(maxX, leftDestX + lw, rightDestX + rw);
        minY = Math.min(minY, leftDestY, rightDestY);
        maxY = Math.max(maxY, leftDestY + lh, rightDestY + rh);
      }
    } else {
      ctx.drawImage(srcImg, bx, by, bw, bh, drawBodyX, drawBodyY, bw, bh);
    }

    const clampedX = Math.max(0, minX);
    const clampedY = Math.max(0, minY);
    const clampedW = Math.min(canvasW - clampedX, maxX - clampedX);
    const clampedH = Math.min(canvasH - clampedY, maxY - clampedY);
    return makeFixedRectFrameBox(
      canvasW,
      canvasH,
      [clampedX, clampedY, clampedW, clampedH],
      isFallen,
    );
  };

  const hoverBobs = [0, -2, -1, 1];
  // Row 0 & 1: 4 buzzing hover frames (Front & Back)
  const idleFront = hoverBobs.map((bob, i) =>
    drawChonchonCell(i, 0, CHONCHON_IDLE_FRONT, false, i, true, bob),
  );
  const idleBack = hoverBobs.map((bob, i) =>
    drawChonchonCell(i, 1, CHONCHON_IDLE_BACK, true, i, true, bob),
  );
  // Row 2 & 3: Attacking (frames 0..2 with flapping wings, frame 3 already has dart motion streaks)
  const attackFront = CHONCHON_ATTACK_FRONT.map((r, i) =>
    drawChonchonCell(i, 2, r, false, i, i < 3, i === 2 ? -2 : 0),
  );
  const attackBack = CHONCHON_ATTACK_BACK.map((r, i) =>
    drawChonchonCell(i, 3, r, true, i, i < 3, i === 2 ? -2 : 0),
  );
  // Row 4 & 5: Hurt & Dying (wings on hit/tumble, no wings on dead upside-down frame)
  const hurtDeadFront = CHONCHON_HURT_DEAD_FRONT.map((r, i) =>
    drawChonchonCell(i, 4, r, false, i, i < 2, 0, i === 2),
  );
  const hurtDeadBack = CHONCHON_HURT_DEAD_BACK.map((r, i) =>
    drawChonchonCell(i, 5, r, true, i, i < 2, 0, i === 2),
  );

  const sheet: AnalyzedSpriteSheet = {
    url,
    mode: 'monster',
    imgWidth: canvasW,
    imgHeight: canvasH,
    kind: 'multi_row',
    rowCount: 6,
    totalFrames:
      idleFront.length +
      idleBack.length +
      attackFront.length +
      attackBack.length +
      hurtDeadFront.length +
      hurtDeadBack.length,
    baseHeightPx: 28,
    idle: [idleFront, idleFront, idleFront, idleBack, idleBack],
    walk: [idleFront, idleFront, idleFront, idleBack, idleBack],
    attackFront,
    attackBack,
    skillFront: attackFront,
    skillBack: attackBack,
    hitFront: [hurtDeadFront[0]],
    hitBack: [hurtDeadBack[0]],
    deadFront: hurtDeadFront.slice(1),
    deadBack: hurtDeadBack.slice(1),
    previewFrame: idleFront[0],
  };

  return new Promise((resolve) => {
    const outImg = new Image();
    outImg.onload = () => {
      imageCache.set(url, outImg);
      resolve(sheet);
    };
    outImg.onerror = () => resolve(null);
    outImg.src = canvas.toDataURL('image/png');
  });
}

const ROCKER_SHEET_MARKER = 'Enemies_-_Rocker';

const ROCKER_IDLE_FRONT: Rect4[] = [
  [17, 17, 57, 105],
  [98, 24, 58, 96],
  [187, 23, 55, 98],
  [270, 24, 57, 95],
  [356, 23, 58, 97],
  [442, 22, 58, 101],
];
const ROCKER_IDLE_BACK: Rect4[] = [
  [10, 155, 52, 100],
  [86, 156, 62, 95],
  [173, 155, 58, 96],
  [258, 158, 55, 91],
  [339, 158, 62, 91],
  [424, 157, 58, 94],
];
const ROCKER_WALK_FRONT: Rect4[] = [
  [11, 299, 65, 98],
  [101, 303, 65, 89],
  [191, 298, 77, 106],
];
const ROCKER_WALK_BACK: Rect4[] = [
  [296, 305, 57, 96],
  [377, 308, 62, 89],
  [466, 293, 73, 114],
];
const ROCKER_ATTACK_FRONT: Rect4[] = [
  [10, 455, 70, 97],
  [105, 456, 71, 98],
  [204, 450, 112, 106],
];
const ROCKER_ATTACK_BACK: Rect4[] = [
  [345, 455, 56, 95],
  [423, 455, 57, 96],
  [507, 451, 106, 102],
];
const ROCKER_HURT_DEAD_FRONT: Rect4[] = [
  [11, 603, 96, 93],
  [130, 623, 64, 70],
  [214, 634, 67, 48],
];
const ROCKER_HURT_DEAD_BACK: Rect4[] = [
  [315, 604, 84, 96],
  [419, 630, 54, 62],
  [499, 632, 76, 54],
];

function buildRockerSheetFromImage(
  url: string,
  img: HTMLImageElement,
): AnalyzedSpriteSheet {
  const imgW = img.naturalWidth || img.width || 695;
  const imgH = img.naturalHeight || img.height || 1621;
  const idleFront = ROCKER_IDLE_FRONT.map((r) => makeFixedRectFrameBox(imgW, imgH, r));
  const idleBack = ROCKER_IDLE_BACK.map((r) => makeFixedRectFrameBox(imgW, imgH, r));
  const walkFront = ROCKER_WALK_FRONT.map((r) => makeFixedRectFrameBox(imgW, imgH, r));
  const walkBack = ROCKER_WALK_BACK.map((r) => makeFixedRectFrameBox(imgW, imgH, r));
  const attackFront = ROCKER_ATTACK_FRONT.map((r) => makeFixedRectFrameBox(imgW, imgH, r));
  const attackBack = ROCKER_ATTACK_BACK.map((r) => makeFixedRectFrameBox(imgW, imgH, r));
  const hurtDeadFront = ROCKER_HURT_DEAD_FRONT.map((r, i) =>
    makeFixedRectFrameBox(imgW, imgH, r, i === 2),
  );
  const hurtDeadBack = ROCKER_HURT_DEAD_BACK.map((r, i) =>
    makeFixedRectFrameBox(imgW, imgH, r, i === 2),
  );

  return {
    url,
    mode: 'monster',
    imgWidth: imgW,
    imgHeight: imgH,
    kind: 'multi_row',
    rowCount: 5,
    totalFrames:
      idleFront.length +
      idleBack.length +
      walkFront.length +
      walkBack.length +
      attackFront.length +
      attackBack.length +
      hurtDeadFront.length +
      hurtDeadBack.length,
    baseHeightPx: 97,
    idle: [idleFront, idleFront, idleFront, idleBack, idleBack],
    walk: [walkFront, walkFront, walkFront, walkBack, walkBack],
    attackFront,
    attackBack,
    skillFront: attackFront,
    skillBack: attackBack,
    hitFront: [hurtDeadFront[0]],
    hitBack: [hurtDeadBack[0]],
    deadFront: hurtDeadFront.slice(1),
    deadBack: hurtDeadBack.slice(1),
    previewFrame: idleFront[0],
  };
}

const MANDRAGORA_SHEET_MARKER = 'Enemies_-_Mandragora';

const MANDRAGORA_IDLE_FRONT: Rect4[] = [
  [9, 12, 84, 63],
  [119, 17, 80, 62],
  [232, 19, 75, 57],
  [340, 19, 75, 59],
  [445, 18, 78, 57],
  [553, 18, 79, 59],
];
const MANDRAGORA_IDLE_BACK: Rect4[] = [
  [8, 105, 84, 63],
  [120, 104, 82, 65],
  [231, 102, 79, 64],
  [339, 101, 76, 63],
  [441, 99, 83, 60],
  [554, 102, 82, 57],
];
const MANDRAGORA_ATTACK_FRONT: Rect4[] = [
  [14, 193, 75, 55],
  [121, 196, 76, 53],
  [229, 196, 80, 55],
  [341, 196, 78, 61],
  [447, 194, 81, 61],
  [559, 193, 82, 62],
];
const MANDRAGORA_ATTACK_BACK: Rect4[] = [
  [12, 277, 82, 64],
  [121, 279, 73, 57],
  [226, 275, 74, 56],
  [337, 281, 63, 62],
  [434, 277, 76, 63],
  [540, 280, 77, 63],
];
const MANDRAGORA_HURT_DEAD_FRONT: Rect4[] = [
  [4, 388, 84, 65],
  [117, 379, 91, 66],
  [233, 399, 97, 50],
];
const MANDRAGORA_HURT_DEAD_BACK: Rect4[] = [
  [357, 380, 81, 66],
  [467, 372, 78, 75],
  [578, 389, 87, 46],
];

function buildMandragoraSheetFromImage(
  url: string,
  img: HTMLImageElement,
): AnalyzedSpriteSheet {
  const imgW = img.naturalWidth || img.width || 741;
  const imgH = img.naturalHeight || img.height || 571;
  const idleFront = MANDRAGORA_IDLE_FRONT.map((r) => makeFixedRectFrameBox(imgW, imgH, r));
  const idleBack = MANDRAGORA_IDLE_BACK.map((r) => makeFixedRectFrameBox(imgW, imgH, r));
  const attackFront = MANDRAGORA_ATTACK_FRONT.map((r) => makeFixedRectFrameBox(imgW, imgH, r));
  const attackBack = MANDRAGORA_ATTACK_BACK.map((r) => makeFixedRectFrameBox(imgW, imgH, r));
  const hurtDeadFront = MANDRAGORA_HURT_DEAD_FRONT.map((r, i) =>
    makeFixedRectFrameBox(imgW, imgH, r, i === 2),
  );
  const hurtDeadBack = MANDRAGORA_HURT_DEAD_BACK.map((r, i) =>
    makeFixedRectFrameBox(imgW, imgH, r, i === 2),
  );

  return {
    url,
    mode: 'monster',
    imgWidth: imgW,
    imgHeight: imgH,
    kind: 'multi_row',
    rowCount: 5,
    totalFrames:
      idleFront.length +
      idleBack.length +
      attackFront.length +
      attackBack.length +
      hurtDeadFront.length +
      hurtDeadBack.length,
    baseHeightPx: 54,
    idle: [idleFront, idleFront, idleFront, idleBack, idleBack],
    walk: [idleFront, idleFront, idleFront, idleBack, idleBack],
    attackFront,
    attackBack,
    skillFront: attackFront,
    skillBack: attackBack,
    hitFront: [hurtDeadFront[0]],
    hitBack: [hurtDeadBack[0]],
    deadFront: hurtDeadFront.slice(1),
    deadBack: hurtDeadBack.slice(1),
    previewFrame: idleFront[0],
  };
}

const GOLDEN_THIEF_BUG_SHEET_MARKER = 'Enemies_-_Golden_Thiefbug';

const GOLDEN_BUG_STANDING_FRONT: Rect4[] = [
  [11, 12, 50, 38],
  [80, 12, 53, 38],
];
const GOLDEN_BUG_STANDING_BACK: Rect4[] = [
  [151, 10, 49, 41],
  [217, 9, 52, 43],
];
const GOLDEN_BUG_WALK_FRONT: Rect4 = [13, 71, 45, 37];
const GOLDEN_BUG_WALK_BACK: Rect4 = [76, 70, 46, 40];
const GOLDEN_BUG_ATTACK_FRONT: Rect4[] = [
  [12, 130, 50, 41],
  [84, 126, 65, 48],
  [169, 124, 67, 51],
];
const GOLDEN_BUG_ATTACK_BACK: Rect4[] = [
  [257, 130, 45, 38],
  [320, 125, 58, 48],
  [396, 124, 57, 50],
];
const GOLDEN_BUG_HURT_DEAD_FRONT: Rect4[] = [
  [12, 202, 43, 51],
  [72, 210, 52, 39],
  [142, 213, 55, 41],
];
const GOLDEN_BUG_HURT_DEAD_BACK: Rect4[] = [
  [218, 200, 41, 61],
  [276, 216, 58, 40],
  [345, 215, 63, 41],
];
const GOLDEN_BUG_SKILL_FRONT: Rect4[] = [
  [9, 290, 50, 38],
  [75, 287, 52, 41],
];
const GOLDEN_BUG_SKILL_BACK: Rect4[] = [
  [144, 287, 49, 41],
  [210, 287, 50, 41],
];

function buildGoldenThiefBugSheetFromImage(
  url: string,
  img: HTMLImageElement,
): AnalyzedSpriteSheet {
  const imgW = img.naturalWidth || img.width || 518;
  const imgH = img.naturalHeight || img.height || 340;
  const idleFront = GOLDEN_BUG_STANDING_FRONT.map((r) => makeFixedRectFrameBox(imgW, imgH, r));
  const idleBack = GOLDEN_BUG_STANDING_BACK.map((r) => makeFixedRectFrameBox(imgW, imgH, r));
  const walkStepFront = makeFixedRectFrameBox(imgW, imgH, GOLDEN_BUG_WALK_FRONT);
  const walkStepBack = makeFixedRectFrameBox(imgW, imgH, GOLDEN_BUG_WALK_BACK);
  const walkFront = [idleFront[0], walkStepFront, idleFront[1], walkStepFront];
  const walkBack = [idleBack[0], walkStepBack, idleBack[1], walkStepBack];
  const attackFront = GOLDEN_BUG_ATTACK_FRONT.map((r) => makeFixedRectFrameBox(imgW, imgH, r));
  const attackBack = GOLDEN_BUG_ATTACK_BACK.map((r) => makeFixedRectFrameBox(imgW, imgH, r));
  const hurtDeadFront = GOLDEN_BUG_HURT_DEAD_FRONT.map((r, i) =>
    makeFixedRectFrameBox(imgW, imgH, r, i === 2),
  );
  const hurtDeadBack = GOLDEN_BUG_HURT_DEAD_BACK.map((r, i) =>
    makeFixedRectFrameBox(imgW, imgH, r, i === 2),
  );
  const skillFront = GOLDEN_BUG_SKILL_FRONT.map((r) => makeFixedRectFrameBox(imgW, imgH, r));
  const skillBack = GOLDEN_BUG_SKILL_BACK.map((r) => makeFixedRectFrameBox(imgW, imgH, r));

  return {
    url,
    mode: 'monster',
    imgWidth: imgW,
    imgHeight: imgH,
    kind: 'multi_row',
    rowCount: 5,
    totalFrames:
      idleFront.length +
      idleBack.length +
      2 +
      attackFront.length +
      attackBack.length +
      hurtDeadFront.length +
      hurtDeadBack.length +
      skillFront.length +
      skillBack.length,
    baseHeightPx: 41,
    idle: [idleFront, idleFront, idleFront, idleBack, idleBack],
    walk: [walkFront, walkFront, walkFront, walkBack, walkBack],
    attackFront,
    attackBack,
    skillFront,
    skillBack,
    hitFront: [hurtDeadFront[0]],
    hitBack: [hurtDeadBack[0]],
    deadFront: hurtDeadFront.slice(1),
    deadBack: hurtDeadBack.slice(1),
    previewFrame: idleFront[0],
  };
}

const RODA_FROG_SHEET_MARKER = 'Enemies_-_Roda_Frog';

// Pixel-verified bounding boxes for the 895x383 Spriters Resource Roda Frog / Thara Frog sheet:
// Row 0 (10f): 0..2 Idle Front, 3..4 Hop Front, 5..7 Idle Back, 8..9 Hop Back
// Row 1 (7f):  ALL Attack/Skill Front (belly puff & roar)
// Row 2 (7f):  ALL Attack/Skill Back
// Row 3 (4f):  0 Hit Front, 1 Dead Front, 2 Hit Back, 3 Dead Back
const FROG_ROW0_FRONT: Rect4[] = [
  [23, 19, 44, 52],
  [113, 20, 43, 49],
  [203, 18, 44, 53],
  [286, 12, 57, 65],
  [379, 18, 51, 54],
];
const FROG_ROW0_BACK: Rect4[] = [
  [473, 19, 44, 51],
  [563, 20, 44, 49],
  [653, 19, 44, 51],
  [743, 5, 44, 79],
  [821, 15, 49, 59],
];
const FROG_ATTACK_FRONT: Rect4[] = [
  [12, 121, 51, 54],
  [106, 117, 44, 61],
  [195, 112, 46, 72],
  [285, 110, 46, 75],
  [373, 110, 50, 75],
  [457, 114, 62, 67],
  [547, 116, 62, 63],
];
const FROG_ATTACK_BACK: Rect4[] = [
  [16, 218, 49, 59],
  [102, 218, 44, 60],
  [188, 214, 51, 67],
  [280, 214, 48, 67],
  [370, 214, 47, 67],
  [461, 218, 46, 59],
  [551, 219, 46, 58],
];
const FROG_HURT_DEAD_FRONT: Rect4[] = [
  [12, 318, 51, 54],
  [103, 318, 49, 53],
];
const FROG_HURT_DEAD_BACK: Rect4[] = [
  [193, 315, 49, 59],
  [282, 318, 54, 51],
];

// Authentic 9-color Ragnarok Online palette map: Roda Frog (olive green) -> Thara Frog (ruby crimson)
const THARA_PALETTE_MAP: ReadonlyArray<
  readonly [readonly [number, number, number], readonly [number, number, number]]
> = [
  [[255, 255, 192], [255, 224, 220]], // brightest belly/fin specular
  [[222, 230, 171], [244, 178, 182]], // light belly highlight
  [[182, 198, 153], [222, 108, 120]], // light skin / upper back
  [[142, 166, 135], [192, 64, 82]],   // primary Thara crimson body
  [[102, 134, 116], [144, 40, 58]],   // mid-shadow skin
  [[76, 104, 100], [102, 28, 44]],    // dark spots / fin shadow
  [[49, 74, 84], [68, 20, 34]],       // dark wine outline
  [[22, 43, 67], [42, 14, 26]],       // deep inner shade
  [[0, 0, 0], [0, 0, 0]],             // pure black pupils/mouth
];

function buildTharaFrogRecoloredCanvas(
  img: HTMLImageElement,
): HTMLCanvasElement | undefined {
  if (typeof document === 'undefined') return undefined;
  const imgW = img.naturalWidth || img.width || 895;
  const imgH = img.naturalHeight || img.height || 383;
  const canvas = document.createElement('canvas');
  canvas.width = imgW;
  canvas.height = imgH;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return undefined;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, 0, 0, imgW, imgH);
  try {
    const imgData = ctx.getImageData(0, 0, imgW, imgH);
    const data = imgData.data;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] < 16) continue;
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      let bestDist = Infinity;
      let bestDst = THARA_PALETTE_MAP[0][1];
      for (let p = 0; p < THARA_PALETTE_MAP.length; p++) {
        const src = THARA_PALETTE_MAP[p][0];
        const dr = r - src[0];
        const dg = g - src[1];
        const db = b - src[2];
        const d = dr * dr + dg * dg + db * db;
        if (d < bestDist) {
          bestDist = d;
          bestDst = THARA_PALETTE_MAP[p][1];
          if (d === 0) break;
        }
      }
      data[i] = bestDst[0];
      data[i + 1] = bestDst[1];
      data[i + 2] = bestDst[2];
    }
    ctx.putImageData(imgData, 0, 0);
    return canvas;
  } catch {
    return undefined;
  }
}

function buildRodaOrTharaFrogSheetFromImage(
  url: string,
  img: HTMLImageElement,
): AnalyzedSpriteSheet {
  const imgW = img.naturalWidth || img.width || 895;
  const imgH = img.naturalHeight || img.height || 383;
  const isThara = url.endsWith('#thara');
  const processedCanvas = isThara ? buildTharaFrogRecoloredCanvas(img) : undefined;

  const row0FrontBoxes = FROG_ROW0_FRONT.map((r) => makeFixedRectFrameBox(imgW, imgH, r));
  const row0BackBoxes = FROG_ROW0_BACK.map((r) => makeFixedRectFrameBox(imgW, imgH, r));

  // Idle: gentle 3-frame breathing crouch; Walk: energetic 4-frame hop cycle (crouch -> coil -> leap -> land)
  const idleFront = [row0FrontBoxes[0], row0FrontBoxes[1], row0FrontBoxes[2]];
  const idleBack = [row0BackBoxes[0], row0BackBoxes[1], row0BackBoxes[2]];
  const walkFront = [
    row0FrontBoxes[0],
    row0FrontBoxes[2],
    row0FrontBoxes[3],
    row0FrontBoxes[4],
  ];
  const walkBack = [
    row0BackBoxes[0],
    row0BackBoxes[2],
    row0BackBoxes[3],
    row0BackBoxes[4],
  ];

  const attackFront = FROG_ATTACK_FRONT.map((r) => makeFixedRectFrameBox(imgW, imgH, r));
  const attackBack = FROG_ATTACK_BACK.map((r) => makeFixedRectFrameBox(imgW, imgH, r));

  const hurtDeadFront = FROG_HURT_DEAD_FRONT.map((r, i) =>
    makeFixedRectFrameBox(imgW, imgH, r, i === 1),
  );
  const hurtDeadBack = FROG_HURT_DEAD_BACK.map((r, i) =>
    makeFixedRectFrameBox(imgW, imgH, r, i === 1),
  );

  const detectedRows: DetectedSheetRowInfo[] = [
    { index: 0, y0: 5, y1: 83, frames: [...row0FrontBoxes, ...row0BackBoxes] },
    { index: 1, y0: 110, y1: 184, frames: attackFront },
    { index: 2, y0: 214, y1: 280, frames: attackBack },
    { index: 3, y0: 315, y1: 373, frames: [...hurtDeadFront, ...hurtDeadBack] },
  ];

  return {
    url,
    mode: 'monster',
    imgWidth: imgW,
    imgHeight: imgH,
    kind: 'multi_row',
    rowCount: 4,
    totalFrames:
      row0FrontBoxes.length +
      row0BackBoxes.length +
      attackFront.length +
      attackBack.length +
      hurtDeadFront.length +
      hurtDeadBack.length,
    baseHeightPx: 52,
    idle: [idleFront, idleFront, idleFront, idleBack, idleBack],
    walk: [walkFront, walkFront, walkFront, walkBack, walkBack],
    attackFront,
    attackBack,
    skillFront: attackFront,
    skillBack: attackBack,
    hitFront: [hurtDeadFront[0]],
    hitBack: [hurtDeadBack[0]],
    deadFront: [hurtDeadFront[1]],
    deadBack: [hurtDeadBack[1]],
    previewFrame: idleFront[0],
    processedCanvas,
    detectedRows,
  };
}

const THIEF_BUG_SHEET_MARKER = 'Enemies_-_Thief_Bug';

// Pixel-verified bounding boxes for the 333x139 Spriters Resource Thief Bug sheet:
// Row 0 (6f): 0..1 Standing Front, 2..3 Standing Back, 4 Walk Front, 5 Walk Back
// Row 1 (6f): 0..2 Attack Front, 3..5 Attack Back (merged with 1px detached antenna tips)
// Row 2 (6f): 0 Hit Front, 1..2 Dead Front, 3 Hit Back, 4..5 Dead Back
const THIEF_BUG_STANDING_FRONT: Rect4[] = [
  [7, 7, 34, 26],
  [53, 8, 36, 26],
];
const THIEF_BUG_STANDING_BACK: Rect4[] = [
  [98, 4, 34, 29],
  [145, 5, 36, 30],
];
const THIEF_BUG_WALK_FRONT: Rect4 = [195, 9, 31, 25];
const THIEF_BUG_WALK_BACK: Rect4 = [244, 9, 32, 28];
const THIEF_BUG_ATTACK_FRONT: Rect4[] = [
  [9, 49, 34, 27],
  [58, 46, 45, 30],
  [118, 44, 47, 35],
];
const THIEF_BUG_ATTACK_BACK: Rect4[] = [
  [181, 51, 31, 26],
  [230, 49, 38, 33],
  [278, 47, 40, 35],
];
const THIEF_BUG_HURT_DEAD_FRONT: Rect4[] = [
  [11, 91, 30, 36],
  [61, 98, 36, 25],
  [114, 99, 39, 25],
];
const THIEF_BUG_HURT_DEAD_BACK: Rect4[] = [
  [172, 91, 29, 43],
  [217, 101, 40, 28],
  [272, 101, 44, 29],
];

function buildThiefBugSheetFromImage(
  url: string,
  img: HTMLImageElement,
): AnalyzedSpriteSheet {
  const imgW = img.naturalWidth || img.width || 333;
  const imgH = img.naturalHeight || img.height || 139;

  const idleFront = THIEF_BUG_STANDING_FRONT.map((r) => makeFixedRectFrameBox(imgW, imgH, r));
  const idleBack = THIEF_BUG_STANDING_BACK.map((r) => makeFixedRectFrameBox(imgW, imgH, r));
  const walkStepFront = makeFixedRectFrameBox(imgW, imgH, THIEF_BUG_WALK_FRONT);
  const walkStepBack = makeFixedRectFrameBox(imgW, imgH, THIEF_BUG_WALK_BACK);
  const walkFront = [idleFront[0], walkStepFront, idleFront[1], walkStepFront];
  const walkBack = [idleBack[0], walkStepBack, idleBack[1], walkStepBack];

  const attackFront = THIEF_BUG_ATTACK_FRONT.map((r) => makeFixedRectFrameBox(imgW, imgH, r));
  const attackBack = THIEF_BUG_ATTACK_BACK.map((r) => makeFixedRectFrameBox(imgW, imgH, r));

  const hurtDeadFront = THIEF_BUG_HURT_DEAD_FRONT.map((r, i) =>
    makeFixedRectFrameBox(imgW, imgH, r, i >= 1),
  );
  const hurtDeadBack = THIEF_BUG_HURT_DEAD_BACK.map((r, i) =>
    makeFixedRectFrameBox(imgW, imgH, r, i >= 1),
  );

  const detectedRows: DetectedSheetRowInfo[] = [
    {
      index: 0,
      y0: 4,
      y1: 36,
      frames: [...idleFront, ...idleBack, walkStepFront, walkStepBack],
    },
    { index: 1, y0: 44, y1: 81, frames: [...attackFront, ...attackBack] },
    { index: 2, y0: 91, y1: 133, frames: [...hurtDeadFront, ...hurtDeadBack] },
  ];

  return {
    url,
    mode: 'monster',
    imgWidth: imgW,
    imgHeight: imgH,
    kind: 'multi_row',
    rowCount: 3,
    totalFrames: 18,
    baseHeightPx: 29,
    idle: [idleFront, idleFront, idleFront, idleBack, idleBack],
    walk: [walkFront, walkFront, walkFront, walkBack, walkBack],
    attackFront,
    attackBack,
    skillFront: attackFront,
    skillBack: attackBack,
    hitFront: [hurtDeadFront[0]],
    hitBack: [hurtDeadBack[0]],
    deadFront: hurtDeadFront.slice(1),
    deadBack: hurtDeadBack.slice(1),
    previewFrame: idleFront[0],
    detectedRows,
  };
}

export function analyzeSpriteSheetUrl(
  url: string,
  mode: SpriteSheetMode = 'body',
  rowIndex?: number,
): Promise<AnalyzedSpriteSheet | null> {
  const cacheKey = makeSheetCacheKey(url, mode, rowIndex);
  const existing = analyzedCache.get(cacheKey);
  if (existing) return Promise.resolve(existing);

  // When requesting a specific row from a head atlas, slice the whole atlas once
  if (mode === 'head' && rowIndex !== undefined) {
    return analyzeHeadAtlasUrl(url).then((rows) => {
      if (rows.length === 0) return null;
      const clamped = Math.max(0, Math.min(rows.length - 1, rowIndex));
      return rows[clamped] ?? rows[0] ?? null;
    });
  }

  const inFlight = pendingCache.get(cacheKey);
  if (inFlight) return inFlight;

  const customMonsterConfig =
    mode === 'monster' ? monsterSlicerOverrides.get(url) : undefined;

  // Dedicated Poring & winged Angeling handler for the combo Spriters Resource sheet
  if (mode === 'monster' && !customMonsterConfig && url.includes(PORING_COMBO_MARKER)) {
    const baseUrl = url.split('#')[0];
    const isAngeling = url.endsWith('#angeling');
    const promise = loadImageCached(baseUrl).then(async (srcImg) => {
      pendingCache.delete(cacheKey);
      if (!srcImg) return null;
      const sheet = isAngeling
        ? await buildAngelingSheetFromComboImage(url, srcImg)
        : buildPoringSheetFromComboImage(url, srcImg);
      if (sheet) {
        if (!isAngeling) imageCache.set(url, srcImg);
        analyzedCache.set(cacheKey, sheet);
      }
      return sheet;
    });
    pendingCache.set(cacheKey, promise);
    return promise;
  }

  // Dedicated Lunatic handler (slices only the 4 enemy rows above the Pet/Xmas divider)
  if (mode === 'monster' && !customMonsterConfig && url.includes(LUNATIC_SHEET_MARKER)) {
    const promise = loadImageCached(url).then((srcImg) => {
      pendingCache.delete(cacheKey);
      if (!srcImg) return null;
      const sheet = buildLunaticSheetFromImage(url, srcImg);
      analyzedCache.set(cacheKey, sheet);
      return sheet;
    });
    pendingCache.set(cacheKey, promise);
    return promise;
  }

  // Dedicated Pupa handler (13-frame single-row cocoon strip)
  if (mode === 'monster' && !customMonsterConfig && url.includes(PUPA_SHEET_MARKER)) {
    const promise = loadImageCached(url).then((srcImg) => {
      pendingCache.delete(cacheKey);
      if (!srcImg) return null;
      const sheet = buildPupaSheetFromImage(url, srcImg);
      analyzedCache.set(cacheKey, sheet);
      return sheet;
    });
    pendingCache.set(cacheKey, promise);
    return promise;
  }

  // Dedicated Chonchon handler (composites flapping insect wings onto body frames)
  if (mode === 'monster' && !customMonsterConfig && url.includes(CHONCHON_SHEET_MARKER)) {
    const baseUrl = url.split('#')[0];
    const promise = loadImageCached(baseUrl).then(async (srcImg) => {
      pendingCache.delete(cacheKey);
      if (!srcImg) return null;
      const sheet = await buildChonchonSheetFromImage(url, srcImg);
      if (sheet) {
        analyzedCache.set(cacheKey, sheet);
      }
      return sheet;
    });
    pendingCache.set(cacheKey, promise);
    return promise;
  }

  // Dedicated Rocker handler (slices only the 5 enemy rows above Parts/Pet sections)
  if (mode === 'monster' && !customMonsterConfig && url.includes(ROCKER_SHEET_MARKER)) {
    const promise = loadImageCached(url).then((srcImg) => {
      pendingCache.delete(cacheKey);
      if (!srcImg) return null;
      const sheet = buildRockerSheetFromImage(url, srcImg);
      analyzedCache.set(cacheKey, sheet);
      return sheet;
    });
    pendingCache.set(cacheKey, promise);
    return promise;
  }

  // Dedicated Mandragora handler (slices Standing, Attacking, and Hurt/Dying rows only)
  if (mode === 'monster' && !customMonsterConfig && url.includes(MANDRAGORA_SHEET_MARKER)) {
    const promise = loadImageCached(url).then((srcImg) => {
      pendingCache.delete(cacheKey);
      if (!srcImg) return null;
      const sheet = buildMandragoraSheetFromImage(url, srcImg);
      analyzedCache.set(cacheKey, sheet);
      return sheet;
    });
    pendingCache.set(cacheKey, promise);
    return promise;
  }

  // Dedicated Golden Thief Bug MVP handler (slices all 5 enemy rows cleanly without labels)
  if (mode === 'monster' && !customMonsterConfig && url.includes(GOLDEN_THIEF_BUG_SHEET_MARKER)) {
    const promise = loadImageCached(url).then((srcImg) => {
      pendingCache.delete(cacheKey);
      if (!srcImg) return null;
      const sheet = buildGoldenThiefBugSheetFromImage(url, srcImg);
      analyzedCache.set(cacheKey, sheet);
      return sheet;
    });
    pendingCache.set(cacheKey, promise);
    return promise;
  }

  // Dedicated Roda Frog & Thara Frog (#thara crimson recolor) handler for hybrid 4-row sheet
  if (mode === 'monster' && !customMonsterConfig && url.includes(RODA_FROG_SHEET_MARKER)) {
    const frogBaseUrl = url.split('#')[0];
    const promise = loadImageCached(frogBaseUrl).then((srcImg) => {
      pendingCache.delete(cacheKey);
      if (!srcImg) return null;
      const sheet = buildRodaOrTharaFrogSheetFromImage(url, srcImg);
      analyzedCache.set(cacheKey, sheet);
      return sheet;
    });
    pendingCache.set(cacheKey, promise);
    return promise;
  }

  // Dedicated Thief Bug handler (merged Standing+Walk row & detached antenna tip boxes)
  if (mode === 'monster' && !customMonsterConfig && url.includes(THIEF_BUG_SHEET_MARKER)) {
    const promise = loadImageCached(url).then((srcImg) => {
      pendingCache.delete(cacheKey);
      if (!srcImg) return null;
      const sheet = buildThiefBugSheetFromImage(url, srcImg);
      analyzedCache.set(cacheKey, sheet);
      return sheet;
    });
    pendingCache.set(cacheKey, promise);
    return promise;
  }

  const baseUrl = url.split('#')[0];
  const promise = loadImageCached(baseUrl).then((img) => {
    pendingCache.delete(cacheKey);
    if (!img) return null;
    const sheet = sliceImagePixels(url, img, mode, rowIndex, customMonsterConfig);
    analyzedCache.set(cacheKey, sheet);
    return sheet;
  });

  pendingCache.set(cacheKey, promise);
  return promise;
}
