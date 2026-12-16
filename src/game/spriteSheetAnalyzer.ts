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
    return { frame: sheet.previewFrame, flipX: dir.flipX };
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
        if (spread <= 14) {
          if (r < 42 && g < 42 && b < 42) monoDark++;
          else if (r > 235 && g > 235 && b > 235) monoWhite++;
        }
      }
    }
  }
  if (opaque === 0) return true;
  return monoDark / opaque >= 0.85 || monoWhite / opaque >= 0.92;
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
): AnalyzedSpriteSheet {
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

  // CLASSIC SPRITERS RESOURCE RO MONSTER SHEET (3–4 rows, often with English text labels on right)
  // Row 0: Stand & Walk (Front half + Back half)
  // Row 1: Attacking (Front half + Back half)
  // Row 2: Hurt & Dying ([hurtFront, deadFront, hurtBack, deadBack] or Front half + Back half)
  // Row 3 (optional): Special / Skill / Transform (Front half + Back half, e.g. Fabre -> Pupa)
  if (
    mode === 'monster' &&
    rowFrames.length >= 3 &&
    rowFrames.length <= 5 &&
    (hadTextLabels ||
      (rowFrames[0].length >= 6 &&
        rowFrames[2].length === 4 &&
        rowFrames[2][1].w > rowFrames[2][0].w * 1.25))
  ) {
    const splitHalf = (frames: SpriteFrameBox[], fallback: SpriteFrameBox[]) => {
      if (!frames || frames.length === 0) return { front: fallback, back: fallback };
      if (frames.length === 1) return { front: frames, back: frames };
      const splitIdx = Math.ceil(frames.length / 2);
      return {
        front: frames.slice(0, splitIdx),
        back: frames.slice(splitIdx),
      };
    };

    const standWalk = splitHalf(rowFrames[0], [rowFrames[0][0]]);
    const attack = splitHalf(rowFrames[1], standWalk.front);
    const hurtRow = rowFrames[2];
    const hasPairedHurtDead =
      hurtRow.length === 4 &&
      (hurtRow[1].w > hurtRow[0].w * 1.18 || hurtRow[3].w > hurtRow[2].w * 1.18);

    const hitFront = hasPairedHurtDead
      ? [hurtRow[0]]
      : [splitHalf(hurtRow, [standWalk.front[0]]).front[0]];
    const deadFront = hasPairedHurtDead
      ? [{ ...hurtRow[1], isFallenPose: true }]
      : [
          {
            ...splitHalf(hurtRow, [standWalk.front[0]]).front.slice(-1)[0],
            isFallenPose: true,
          },
        ];
    const hitBack = hasPairedHurtDead
      ? [hurtRow[2]]
      : [splitHalf(hurtRow, [standWalk.back[0]]).back[0]];
    const deadBack = hasPairedHurtDead
      ? [{ ...hurtRow[3], isFallenPose: true }]
      : [
          {
            ...splitHalf(hurtRow, [standWalk.back[0]]).back.slice(-1)[0],
            isFallenPose: true,
          },
        ];

    const skill =
      rowFrames.length >= 4 && rowFrames[3].length >= 2
        ? splitHalf(rowFrames[3], attack.front)
        : attack;

    const baseHeightPx = medianHeight(standWalk.front);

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
        standWalk.front,
        standWalk.front,
        standWalk.front,
        standWalk.back,
        standWalk.back,
      ],
      walk: [
        standWalk.front,
        standWalk.front,
        standWalk.front,
        standWalk.back,
        standWalk.back,
      ],
      attackFront: attack.front,
      attackBack: attack.back,
      skillFront: skill.front,
      skillBack: skill.back,
      hitFront,
      hitBack,
      deadFront,
      deadBack,
      previewFrame: standWalk.front[0],
    };
  }

  // COMPACT / GENERIC MULTI-ROW MONSTER OR CHARACTER SHEET (1–9 rows)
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

function makeSheetCacheKey(
  url: string,
  mode: SpriteSheetMode,
  rowIndex?: number,
): string {
  return mode === 'head' && rowIndex !== undefined
    ? `${mode}|${url}#row=${rowIndex}`
    : `${mode}|${url}`;
}

export function getCachedAnalyzedSheet(
  url: string,
  mode: SpriteSheetMode = 'body',
  rowIndex?: number,
): AnalyzedSpriteSheet | null {
  return analyzedCache.get(makeSheetCacheKey(url, mode, rowIndex)) ?? null;
}

export function getCachedLoadedImage(url: string): HTMLImageElement | null {
  return imageCache.get(url) ?? null;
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

  // Dedicated Poring & winged Angeling handler for the combo Spriters Resource sheet
  if (mode === 'monster' && url.includes(PORING_COMBO_MARKER)) {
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
  if (mode === 'monster' && url.includes(LUNATIC_SHEET_MARKER)) {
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
  if (mode === 'monster' && url.includes(PUPA_SHEET_MARKER)) {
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
  if (mode === 'monster' && url.includes(CHONCHON_SHEET_MARKER)) {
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
  if (mode === 'monster' && url.includes(ROCKER_SHEET_MARKER)) {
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

  const promise = loadImageCached(url).then((img) => {
    pendingCache.delete(cacheKey);
    if (!img) return null;
    const sheet = sliceImagePixels(url, img, mode, rowIndex);
    analyzedCache.set(cacheKey, sheet);
    return sheet;
  });

  pendingCache.set(cacheKey, promise);
  return promise;
}
