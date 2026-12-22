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

/**
 * Sparse map of 0-based frame indices horizontally inverted for a specific
 * animation state and exact 8-way camera direction (e.g. `{ hit: { NW: [1] } }`).
 */
export type SpriteFrameFlips = Partial<
  Record<SpriteAnimState, Partial<Record<CameraDir8, number[]>>>
>;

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
  | 'ro_8row_labeled'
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

export const CANONICAL_DIR5_ORDER: readonly CameraDir8[] = [
  'S',
  'SW',
  'W',
  'NW',
  'N',
];

export interface SpriteSheetAnchors {
  /** Horizontal foot pivot inside frame [0..1] (0.5 = center) */
  footXNorm?: number;
  /** Vertical ground contact offset in world units (default -0.06 standing, -0.11 fallen) */
  footYOffset?: number;
  /** Horizontal neck anchor inside body frame [0..1] */
  neckXNorm?: number;
  /** Vertical neck attachment height measured from BOTTOM of body frame [0..1] */
  neckYFromBottomNorm?: number;
  /** Vertical neck attachment height measured from BOTTOM of head frame [0..1] */
  headNeckYFromBottomNorm?: number;
  /** Skull-top height ratio relative to standing body height (default 0.44) */
  skullTopRatio?: number;
  /** Fraction of skull height above neck anchor (default 0.80) */
  skullTopAboveNeckFactor?: number;
  /** Explicit head scale multiplier relative to body standing height */
  headScale?: number;
  /** Explicit fine horizontal head offset in standing-height normalized units */
  headOffsetX?: number;
  /** Explicit fine vertical head offset in standing-height normalized units */
  headOffsetY?: number;
}

export interface SpriteMetaClipRange {
  row: number;
  colStart: number;
  colCount: number;
}

export interface SpriteHeadStripSlots {
  idle?: number[];
  walk?: number[];
  sitHurtS?: number;
  hitFront?: number | number[];
  hitBack?: number | number[];
  sitHurtN?: number;
  combatS?: number;
  attackFront?: number | number[];
  attackBack?: number | number[];
  skillFront?: number | number[];
  skillBack?: number | number[];
  combatN?: number;
  deadFront?: number | number[];
  deadBack?: number | number[];
}

export interface ResolvedHeadStrip15Slots {
  idle: [number, number, number, number, number];
  walk: [number, number, number, number, number];
  sitHurtS: number;
  hitFront: number[];
  hitBack: number[];
  sitHurtN: number;
  combatS: number;
  attackFront: number[];
  attackBack: number[];
  skillFront: number[];
  skillBack: number[];
  combatN: number;
  deadFront: number[];
  deadBack: number[];
}

export interface SpriteSheetMeta {
  version?: number;
  /** Canonical asset mode (`hero_body` | `head` | `head_atlas` | `monster`) */
  sheetMode?: 'hero_body' | 'body' | 'head' | 'head_atlas' | 'monster';
  /** Alias for `sheetMode` */
  type?: 'hero_body' | 'body' | 'head' | 'head_atlas' | 'monster';
  layout?:
    | 'hero_8row'
    | 'directional_grid'
    | 'head_strip_15'
    | 'head_atlas'
    | 'head_grid'
    | 'monster_8row_labeled'
    | 'monster_4row'
    | 'monster_5row'
    | 'monster_paired_fb'
    | 'single';
  grid?: {
    cols?: number;
    rows?: number;
    cellWidth?: number;
    cellHeight?: number;
    marginX?: number;
    marginY?: number;
    spacingX?: number;
    spacingY?: number;
  };
  /** Top-level row/column grid definitions (when `cols` is omitted, slices `rows` fixed horizontal bands) */
  cols?: number;
  rows?: number;
  cellWidth?: number;
  cellHeight?: number;
  /** Strict direction order; canonical default `['S', 'SW', 'W', 'NW', 'N']` */
  directionOrder?: CameraDir8[];
  /** Alias for `directionOrder` */
  directions?: CameraDir8[];
  /** Mirror SE/E/NE from SW/W/NW via flipX (true for 5-dir sheets) */
  mirrorRightViaFlipX?: boolean;
  /** Alias for `mirrorRightViaFlipX` */
  mirrorRightFromLeft?: boolean;
  /** Global horizontal flip flag */
  flipHorizontal?: boolean;
  /** Trim transparent padding inside each fixed cell (default true) */
  trimCells?: boolean;
  /** Explicit standing reference height in pixels */
  baseHeightPx?: number;
  /** Minimum aspect ratio w/h for fallen/dead frames (canonical key, default 1.12) */
  fallenAspectRatioMin?: number;
  /** Alias for `fallenAspectRatioMin` */
  fallenAspectThreshold?: number;
  /** Explicit foot / neck / skull-top anchors */
  anchors?: SpriteSheetAnchors;
  /** Automatically strip embedded text header rows above animation bands (for `monster_8row_labeled`) */
  stripTextHeaders?: boolean;
  /** Canonical 0-based row indices for `hero_8row` and standardized sheets */
  idleRow?: number;
  idleFrontRow?: number;
  idleBackRow?: number;
  walkRows?: Partial<Record<CameraDir8, number>> | number[];
  walkFrontRow?: number;
  walkBackRow?: number;
  attackFrontRow?: number;
  attackBackRow?: number;
  skillFrontRow?: number;
  skillBackRow?: number;
  hurtDeadFrontRow?: number;
  hurtDeadBackRow?: number;
  castHurtRow?: number;
  deadRow?: number;
  /** Explicit [start, end) frame slice ranges inside `castHurtRow` for `monster_8row_labeled` */
  castHurtSplits?: {
    skillFront?: [number, number];
    skillBack?: [number, number];
    hitFront?: [number, number];
    hitBack?: [number, number];
  };
  /** Explicit [start, end) frame slice ranges inside `deadRow` for `monster_8row_labeled` */
  deadSplits?: {
    deadFront?: [number, number];
    deadBack?: [number, number];
  };
  /** Optional nested 0-based row mapping alias */
  rowMap?: {
    idle?: number;
    walk?: number | number[];
    attack?: number | { front: number; back: number };
    skill?: number | { front: number; back: number };
    hit?: number | { front: number; back: number };
    dead?: number | { front: number; back: number };
    hurtFront?: number;
    hurtBack?: number;
  };
  /** Explicit 0-based column slot indices for deterministic `head_strip_15` / 15-col head atlases */
  slots?: SpriteHeadStripSlots;
  /** Optional explicit cell ranges for custom sheets */
  clips?: {
    idle?: SpriteMetaClipRange;
    walk?: Partial<Record<CameraDir8, SpriteMetaClipRange>> | SpriteMetaClipRange[];
    hurtFront?: SpriteMetaClipRange;
    hurtBack?: SpriteMetaClipRange;
    deadFront?: SpriteMetaClipRange;
    deadBack?: SpriteMetaClipRange;
    attackFront?: SpriteMetaClipRange;
    attackBack?: SpriteMetaClipRange;
    skillFront?: SpriteMetaClipRange;
    skillBack?: SpriteMetaClipRange;
  };
}

export type SpriteSheetMetaSource =
  | 'meta_json'
  | 'regular_grid_auto'
  | 'ro_full_heuristic'
  | 'monster_heuristic'
  | 'head_heuristic'
  | 'single';

export interface SpriteSheetDiagnosticReport {
  url: string;
  metaUrl: string | null;
  metaFound: boolean;
  source: SpriteSheetMetaSource;
  layout: string;
  kind: AnalyzedSpriteSheet['kind'];
  dimensions: string;
  rowCount: number;
  totalFrames: number;
  directionOrder: CameraDir8[];
  mirrorRightViaFlipX: boolean;
  idleFramesPerDir: Record<'S' | 'SW' | 'W' | 'NW' | 'N', number>;
  walkFramesPerDir: Record<'S' | 'SW' | 'W' | 'NW' | 'N', number>;
  attackClipSummary: string;
  hitClipSummary: string;
  deadClipSummary: string;
  deadAspectRatios: {
    front: number;
    back: number;
    passesFallenRule_1_12: boolean;
  };
  baseHeightPx: number;
  anchors: {
    footXNorm: number;
    neckXNorm: number;
    neckYFromBottomNorm: number;
    overrides: SpriteSheetAnchors | null;
    bypassLegacy2xCompensation?: boolean;
  };
  headStripSlots?: ResolvedHeadStrip15Slots;
}

const explicitSpriteMetaAliases = new Map<string, string>([
  [
    '/assets/aistudio/THIEFBUG_5ffdaaca.png',
    '/sprites/monsters/besouro_ladrao.meta.json',
  ],
  [
    '/assets/aistudio/RODA_FROG_82c7de38.png',
    '/sprites/monsters/sapo_rodda.meta.json',
  ],
  [
    '/assets/aistudio/GOLDEN_THIEFBUG_f4d76509.png',
    '/sprites/monsters/besouro_ladrao_dourado.meta.json',
  ],
]);

/**
 * Registers an explicit `*.meta.json` contract URL for a specific image URL
 * (useful for bundled `/assets/aistudio/` assets that adopt an official contract
 * without triggering 404 probes on legacy sprites).
 */
export function registerSpriteMetaUrlAlias(
  imageUrl: string,
  metaUrl: string,
): void {
  const clean = imageUrl.split('#')[0].split('?')[0].trim();
  if (clean && metaUrl) {
    explicitSpriteMetaAliases.set(clean, metaUrl);
  }
}

/**
 * Derives the optional `*.meta.json` sidecar URL from a sprite image URL.
 * Checks explicit builtin aliases first, then derives `<stem>.meta.json` while
 * skipping inline `data:` / `blob:` URLs and legacy bundled `/assets/aistudio/` sprites.
 */
export function getSpriteMetaUrl(imageUrl: string): string | null {
  if (!imageUrl) return null;
  const clean = imageUrl.split('#')[0].split('?')[0].trim();
  if (!clean) return null;
  const aliased = explicitSpriteMetaAliases.get(clean);
  if (aliased) return aliased;
  if (
    clean.startsWith('data:') ||
    clean.startsWith('blob:') ||
    clean.startsWith('/assets/aistudio/') ||
    clean.startsWith('assets/aistudio/')
  ) {
    return null;
  }
  if (/\.meta\.json$/i.test(clean)) return clean;
  if (/\.(png|webp|gif|jpe?g)$/i.test(clean)) {
    return clean.replace(/\.(png|webp|gif|jpe?g)$/i, '.meta.json');
  }
  return null;
}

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
  /** Optional per-canonical-dir5 clips for regular directional grids [S, SW, W, NW, N] */
  attackByDir5?: [SpriteFrameBox[], SpriteFrameBox[], SpriteFrameBox[], SpriteFrameBox[], SpriteFrameBox[]];
  skillByDir5?: [SpriteFrameBox[], SpriteFrameBox[], SpriteFrameBox[], SpriteFrameBox[], SpriteFrameBox[]];
  hitByDir5?: [SpriteFrameBox[], SpriteFrameBox[], SpriteFrameBox[], SpriteFrameBox[], SpriteFrameBox[]];
  deadByDir5?: [SpriteFrameBox[], SpriteFrameBox[], SpriteFrameBox[], SpriteFrameBox[], SpriteFrameBox[]];
  /** Optional native 8-direction clips (when a regular grid supplies all 8 compass columns directly) */
  dir8Clips?: Partial<Record<SpriteAnimState, Partial<Record<CameraDir8, SpriteFrameBox[]>>>>;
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
  /** Loaded `*.meta.json` payload when present */
  meta?: SpriteSheetMeta | null;
  /** Resolved `*.meta.json` URL attempted for this sprite */
  metaUrl?: string | null;
  /** Parser strategy used to slice this sprite sheet */
  metaSource?: SpriteSheetMetaSource;
  /** Explicit foot/neck/skull-top anchors from `*.meta.json` */
  anchors?: SpriteSheetAnchors;
  /** Effective direction order parsed from the sheet */
  directionOrder?: CameraDir8[];
  /** Whether right-facing directions (SE, E, NE) mirror SW, W, NW via flipX */
  mirrorRightViaFlipX?: boolean;
  /** Row index inside a multi-row head atlas (undefined for standalone sheets) */
  atlasRowIndex?: number;
  /** Resolved deterministic slot mapping for `head_strip_15` / 15-col head sheets */
  headStripSlots?: ResolvedHeadStrip15Slots;
  /** Optional extra single-frame poses preserved from 15-frame head strip (5=sit/hurt_S, 8=sit/hurt_N, 9=combat_S, 12=combat_N) */
  headExtraPoses?: {
    sitHurtS?: SpriteFrameBox;
    sitHurtN?: SpriteFrameBox;
    combatS?: SpriteFrameBox;
    combatN?: SpriteFrameBox;
  };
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

export function isFrameFlippedInMap(
  flips: SpriteFrameFlips | null | undefined,
  state: SpriteAnimState,
  dir8: CameraDir8,
  frameIndex: number,
): boolean {
  if (!flips) return false;
  const list = flips[state]?.[dir8];
  if (!list || list.length === 0) return false;
  return list.includes(frameIndex);
}

/**
 * Resolves the ordered frame sequence, default base horizontal flip, and playback FPS
 * for a given animation state and 8-way camera direction.
 */
export function getSpriteSheetClip(
  sheet: AnalyzedSpriteSheet,
  state: SpriteAnimState,
  dir: ResolvedDirection8,
): { frames: SpriteFrameBox[]; baseFlipX: boolean; fps: number } {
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

  if (sheet.kind === 'single') {
    const baseFlipX = sheet.flipHorizontal ? !dir.flipX : dir.flipX;
    return { frames: [sheet.previewFrame], baseFlipX, fps };
  }

  let clip: SpriteFrameBox[] | undefined;
  let baseFlipX = sheet.mirrorRightViaFlipX === false ? false : dir.flipX;

  // 1. Native 8-direction clips (e.g. regular 5x8 directional sheets or 8-col head atlases)
  const nativeDir8Clip = sheet.dir8Clips?.[state]?.[dir.dir8];
  if (nativeDir8Clip && nativeDir8Clip.length > 0) {
    clip = nativeDir8Clip;
    baseFlipX = false;
  } else if (state === 'walk') {
    clip = sheet.walk[dir.dir5];
  } else if (state === 'attack') {
    if (sheet.attackByDir5) {
      clip = sheet.attackByDir5[dir.dir5];
    } else {
      clip = dir.isBack ? sheet.attackBack : sheet.attackFront;
      // Front/back diagonal attack clips face screen-left natively; mirror when facing right
      if (dir.dir8 === 'S' || dir.dir8 === 'N') {
        baseFlipX = false;
      }
    }
  } else if (state === 'skill') {
    if (sheet.skillByDir5) {
      clip = sheet.skillByDir5[dir.dir5];
    } else {
      clip = dir.isBack ? sheet.skillBack : sheet.skillFront;
      if (dir.dir8 === 'S' || dir.dir8 === 'N') {
        baseFlipX = false;
      }
    }
  } else if (state === 'hit') {
    clip = sheet.hitByDir5
      ? sheet.hitByDir5[dir.dir5]
      : dir.isBack
        ? sheet.hitBack
        : sheet.hitFront;
  } else if (state === 'dead') {
    clip = sheet.deadByDir5
      ? sheet.deadByDir5[dir.dir5]
      : dir.isBack
        ? sheet.deadBack
        : sheet.deadFront;
  } else {
    clip = sheet.idle[dir.dir5];
  }

  if (sheet.flipHorizontal) {
    baseFlipX = !baseFlipX;
  }

  if (!clip || clip.length === 0) {
    return { frames: [sheet.previewFrame], baseFlipX, fps };
  }

  return { frames: clip, baseFlipX, fps };
}

/**
 * Picks the exact frame box for a given animation state, 8-dir orientation, and time,
 * applying any exact-direction per-frame horizontal flip overrides.
 */
export function selectSpriteSheetFrame(
  sheet: AnalyzedSpriteSheet,
  state: SpriteAnimState,
  dir: ResolvedDirection8,
  animTimeSec: number,
  animProgress01?: number,
  options?: {
    forcedFrameIndex?: number;
    frameFlips?: SpriteFrameFlips | null;
  },
): {
  frame: SpriteFrameBox;
  flipX: boolean;
  frameIndex: number;
  frameCount: number;
  isCustomFlipped: boolean;
} {
  const { frames, baseFlipX, fps } = getSpriteSheetClip(sheet, state, dir);
  const frameCount = frames.length;

  let idx = 0;
  if (options?.forcedFrameIndex !== undefined && frameCount > 0) {
    const raw = Math.floor(options.forcedFrameIndex);
    idx = ((raw % frameCount) + frameCount) % frameCount;
  } else if (frameCount <= 1) {
    idx = 0;
  } else if (
    animProgress01 !== undefined &&
    (state === 'attack' || state === 'skill' || state === 'hit' || state === 'dead')
  ) {
    // Non-looping one-shot clips (attack, skill, hit, dead) use progress01 when provided
    const clamped = Math.max(0, Math.min(0.999, animProgress01));
    idx = Math.floor(clamped * frameCount);
  } else {
    idx =
      state === 'dead'
        ? frameCount - 1
        : Math.floor(Math.max(0, animTimeSec) * fps) % frameCount;
  }

  const effectiveFlips =
    options?.frameFlips !== undefined
      ? options.frameFlips
      : getFrameFlipsForSheet(sheet.url, sheet.mode, sheet.atlasRowIndex);
  const isCustomFlipped = isFrameFlippedInMap(effectiveFlips, state, dir.dir8, idx);
  const flipX = isCustomFlipped ? !baseFlipX : baseFlipX;

  return {
    frame: frames[idx] ?? sheet.previewFrame,
    flipX,
    frameIndex: idx,
    frameCount,
    isCustomFlipped,
  };
}

export interface SpriteSheetEnvelope {
  maxWidthPx: number;
  maxHeightPx: number;
}

const sheetEnvelopeCache = new WeakMap<AnalyzedSpriteSheet, SpriteSheetEnvelope>();

/**
 * Computes the global maximum frame bounding envelope across ALL animation clips
 * of an analyzed sprite sheet (cached per sheet object).
 * Used by 2D preview canvases so every frame of a sprite renders at the exact same
 * pixel scale without shrinking wide leap/lunge frames relative to idle frames.
 */
export function getSpriteSheetEnvelope(
  sheet: AnalyzedSpriteSheet,
): SpriteSheetEnvelope {
  const cached = sheetEnvelopeCache.get(sheet);
  if (cached) return cached;

  let maxW = Math.max(1, sheet.previewFrame?.w ?? 1);
  let maxH = Math.max(1, sheet.baseHeightPx || 1, sheet.previewFrame?.h ?? 1);

  const scanList = (frames?: SpriteFrameBox[]) => {
    if (!frames) return;
    for (let i = 0; i < frames.length; i++) {
      const f = frames[i];
      if (!f) continue;
      if (f.w > maxW) maxW = f.w;
      if (f.h > maxH) maxH = f.h;
    }
  };

  for (let d = 0; d < 5; d++) {
    scanList(sheet.idle[d]);
    scanList(sheet.walk[d]);
    if (sheet.attackByDir5) scanList(sheet.attackByDir5[d]);
    if (sheet.skillByDir5) scanList(sheet.skillByDir5[d]);
    if (sheet.hitByDir5) scanList(sheet.hitByDir5[d]);
    if (sheet.deadByDir5) scanList(sheet.deadByDir5[d]);
  }
  scanList(sheet.attackFront);
  scanList(sheet.attackBack);
  scanList(sheet.skillFront);
  scanList(sheet.skillBack);
  scanList(sheet.hitFront);
  scanList(sheet.hitBack);
  scanList(sheet.deadFront);
  scanList(sheet.deadBack);

  if (sheet.dir8Clips) {
    for (const dirMap of Object.values(sheet.dir8Clips)) {
      if (!dirMap) continue;
      for (const frames of Object.values(dirMap)) {
        scanList(frames);
      }
    }
  }

  const envelope: SpriteSheetEnvelope = {
    maxWidthPx: maxW,
    maxHeightPx: maxH,
  };
  sheetEnvelopeCache.set(sheet, envelope);
  return envelope;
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
  options?: {
    trimCells?: boolean;
    anchors?: SpriteSheetAnchors;
    fallenAspectThreshold?: number;
  },
): SpriteFrameBox {
  const shouldTrim = options?.trimCells !== false;
  let minY = y0;
  let maxY = y1;
  let minX = x0;
  let maxX = x1;

  if (shouldTrim) {
    // Trim tight bounds strictly inside [x0..x1, y0..y1]
    minY = y1;
    maxY = y0;
    minX = x1;
    maxX = x0;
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
  const computedFootXNorm = footCount > 0 ? footSumX / footCount / w : 0.5;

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
  const computedNeckXNorm = Math.max(0.22, Math.min(0.78, rawNeckX));
  // For headless body, place neck anchor right near top collar (~92% up from bottom)
  const computedNeckYFromBottomNorm =
    mode === 'head'
      ? 0.14
      : Math.max(0.72, Math.min(0.96, 1 - rawNeckYTop * 0.65));

  const anchors = options?.anchors;
  const footXNorm =
    typeof anchors?.footXNorm === 'number'
      ? Math.max(0.05, Math.min(0.95, anchors.footXNorm))
      : computedFootXNorm;
  const neckXNorm =
    typeof anchors?.neckXNorm === 'number'
      ? Math.max(0.05, Math.min(0.95, anchors.neckXNorm))
      : computedNeckXNorm;
  const neckYFromBottomNorm =
    mode === 'head'
      ? typeof anchors?.headNeckYFromBottomNorm === 'number'
        ? Math.max(0.0, Math.min(0.95, anchors.headNeckYFromBottomNorm))
        : computedNeckYFromBottomNorm
      : typeof anchors?.neckYFromBottomNorm === 'number'
        ? Math.max(0.45, Math.min(0.99, anchors.neckYFromBottomNorm))
        : computedNeckYFromBottomNorm;
  const fallenThreshold = options?.fallenAspectThreshold ?? 1.12;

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
    isFallenPose: w / h >= fallenThreshold,
  };
}

function buildHeadSheetFromRow(
  url: string,
  imgW: number,
  imgH: number,
  primaryRow: SpriteFrameBox[],
  totalRowsInFile: number,
  totalFramesInFile: number,
  extra?: {
    meta?: SpriteSheetMeta | null;
    metaUrl?: string | null;
    metaSource?: SpriteSheetMetaSource;
    directionOrder?: CameraDir8[];
    layoutLabel?: string;
  },
): AnalyzedSpriteSheet {
  const directions = extra?.directionOrder;
  let dir5Frames: [
    SpriteFrameBox,
    SpriteFrameBox,
    SpriteFrameBox,
    SpriteFrameBox,
    SpriteFrameBox,
  ];
  let dir8Clips: AnalyzedSpriteSheet['dir8Clips'] | undefined;
  let mirrorRightViaFlipX =
    (extra?.meta ? resolveMetaMirrorRight(extra.meta) : undefined) ?? true;
  let resolvedOrder: CameraDir8[] = [...CANONICAL_DIR5_ORDER];

  if (directions && directions.length >= 5) {
    // Map explicit direction order strictly onto canonical [S, SW, W, NW, N]
    const byDir8: Partial<Record<CameraDir8, SpriteFrameBox>> = {};
    directions.forEach((d, idx) => {
      if (primaryRow[idx]) byDir8[d] = primaryRow[idx];
    });
    const fallback0 = primaryRow[0];
    dir5Frames = [
      byDir8.S ?? primaryRow[0] ?? fallback0,
      byDir8.SW ?? primaryRow[1] ?? fallback0,
      byDir8.W ?? primaryRow[2] ?? fallback0,
      byDir8.NW ?? primaryRow[3] ?? fallback0,
      byDir8.N ?? primaryRow[4] ?? fallback0,
    ];
    resolvedOrder = [...directions];
    if (directions.length === 8 && byDir8.NE && byDir8.E && byDir8.SE) {
      mirrorRightViaFlipX = false;
      const d8Map: Partial<Record<CameraDir8, SpriteFrameBox[]>> = {};
      for (const d of CAMERA_DIR8_ORDER) {
        const f = byDir8[d];
        if (f) d8Map[d] = [f];
      }
      dir8Clips = {
        idle: d8Map,
        walk: d8Map,
        attack: d8Map,
        skill: d8Map,
        hit: d8Map,
        dead: d8Map,
      };
    }
  } else if (primaryRow.length === 8) {
    // Regular 8-direction head row in exact compass order [S, SW, W, NW, N, NE, E, SE]
    dir5Frames = [
      primaryRow[0],
      primaryRow[1],
      primaryRow[2],
      primaryRow[3],
      primaryRow[4],
    ];
    resolvedOrder = [...CAMERA_DIR8_ORDER];
    mirrorRightViaFlipX = false;
    const d8Map: Partial<Record<CameraDir8, SpriteFrameBox[]>> = {
      S: [primaryRow[0]],
      SW: [primaryRow[1]],
      W: [primaryRow[2]],
      NW: [primaryRow[3]],
      N: [primaryRow[4]],
      NE: [primaryRow[5]],
      E: [primaryRow[6]],
      SE: [primaryRow[7]],
    };
    dir8Clips = {
      idle: d8Map,
      walk: d8Map,
      attack: d8Map,
      skill: d8Map,
      hit: d8Map,
      dead: d8Map,
    };
  } else {
    // Strict [S, SW, W, NW, N] on cols 0..4 without shifting NW/N
    dir5Frames = mapFramesTo5Dirs(primaryRow);
  }

  const baseHeightPx = extra?.meta?.baseHeightPx ?? medianHeight(dir5Frames);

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

  const dir5Clips: [
    SpriteFrameBox[],
    SpriteFrameBox[],
    SpriteFrameBox[],
    SpriteFrameBox[],
    SpriteFrameBox[],
  ] = [
    [dir5Frames[0]],
    [dir5Frames[1]],
    [dir5Frames[2]],
    [dir5Frames[3]],
    [dir5Frames[4]],
  ];

  return {
    url,
    mode: 'head',
    imgWidth: imgW,
    imgHeight: imgH,
    kind: 'head_sheet',
    rowCount: totalRowsInFile,
    totalFrames: totalFramesInFile,
    baseHeightPx,
    idle: dir5Clips,
    walk: dir5Clips,
    attackFront,
    attackBack,
    skillFront,
    skillBack,
    hitFront,
    hitBack,
    deadFront,
    deadBack,
    // For 5-dir regular head grids (without 15-pose combat expressions), keep exact 5-dir orientation during actions too
    attackByDir5: has15PoseLayout ? undefined : dir5Clips,
    skillByDir5: has15PoseLayout ? undefined : dir5Clips,
    hitByDir5: has15PoseLayout ? undefined : dir5Clips,
    deadByDir5: has15PoseLayout ? undefined : dir5Clips,
    dir8Clips,
    previewFrame: dir5Frames[0],
    flipHorizontal: extra?.meta?.flipHorizontal,
    meta: extra?.meta ?? null,
    metaUrl: extra?.metaUrl ?? getSpriteMetaUrl(url),
    metaSource: extra?.metaSource ?? (primaryRow.length === 5 || primaryRow.length === 8 ? 'regular_grid_auto' : 'head_heuristic'),
    anchors: extra?.meta?.anchors,
    directionOrder: resolvedOrder,
    mirrorRightViaFlipX,
    detectedLayoutLabel:
      extra?.layoutLabel ??
      (has15PoseLayout
        ? 'Atlas Cabeça 15 Poses [S,SW,W,NW,N]'
        : primaryRow.length === 8
          ? 'Grade Regular Cabeça 8 Direções [S..SE]'
          : 'Grade Regular Cabeça 5 Direções [S,SW,W,NW,N]'),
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
 * Automatically detects and erases embedded black/dark-gray notation text headers
 * (e.g. "IDLE - DOWNWARD", "SKILL / CAST", "ATTACK", "HURT / DEAD") from monster
 * sprite sheet buffers so labels above rows can never bleed into tall Skill/Cast frames.
 *
 * Pass 1: Finds isolated small 8-connected monochrome-dark glyph components (<= 56x52px)
 *         and groups them into horizontal text lines (>= 3 glyphs on a shared baseline).
 *         Any dark pixel connected to a colored monster body is skipped automatically.
 * Pass 2: Along each confirmed text baseline [rMinY..rMaxY], also breaks translucent-aura
 *         bridges (alpha <= 80) so black letters sitting directly above a glowing Cast/Skill
 *         aura at 0px gap are cleanly removed while solid colored bodies stay untouched.
 */
function sanitizeBlackTextHeadersInBuffer(
  data: Uint8ClampedArray,
  imgW: number,
  imgH: number,
): number {
  const total = imgW * imgH;
  if (total <= 0) return 0;

  const visited = new Uint8Array(total);
  const queue = new Int32Array(total);

  interface DarkGlyphCandidate {
    minX: number;
    maxX: number;
    minY: number;
    maxY: number;
    w: number;
    h: number;
    yMid: number;
    count: number;
    lowSat: number;
    dark: number;
    pixels: number[];
  }

  const candidates: DarkGlyphCandidate[] = [];

  for (let y = 0; y < imgH; y++) {
    const rowOff = y * imgW;
    for (let x = 0; x < imgW; x++) {
      const startIdx = rowOff + x;
      if (visited[startIdx]) continue;
      if (data[startIdx * 4 + 3] <= 12) continue;

      visited[startIdx] = 1;
      let qHead = 0;
      let qTail = 0;
      queue[qTail++] = startIdx;

      let minX = x;
      let maxX = x;
      let minY = y;
      let maxY = y;
      let count = 0;
      let lowSat = 0;
      let dark = 0;
      let tooLarge = false;
      const compPixels: number[] = [];

      while (qHead < qTail) {
        const idx = queue[qHead++];
        const cx = idx % imgW;
        const cy = (idx - cx) / imgW;
        if (cx < minX) minX = cx;
        if (cx > maxX) maxX = cx;
        if (cy < minY) minY = cy;
        if (cy > maxY) maxY = cy;
        count++;

        if (!tooLarge) {
          if (count > 2400 || maxX - minX + 1 > 60 || maxY - minY + 1 > 54) {
            tooLarge = true;
            compPixels.length = 0;
          } else {
            compPixels.push(idx);
            const o = idx * 4;
            const r = data[o];
            const g = data[o + 1];
            const b = data[o + 2];
            const mx = Math.max(r, g, b);
            const mn = Math.min(r, g, b);
            if (mx - mn <= 22) {
              lowSat++;
              if (mx <= 128) dark++;
            }
          }
        }

        const x0 = cx > 0 ? cx - 1 : cx;
        const x1 = cx < imgW - 1 ? cx + 1 : cx;
        const y0 = cy > 0 ? cy - 1 : cy;
        const y1 = cy < imgH - 1 ? cy + 1 : cy;
        for (let ny = y0; ny <= y1; ny++) {
          const nRow = ny * imgW;
          for (let nx = x0; nx <= x1; nx++) {
            const nIdx = nRow + nx;
            if (!visited[nIdx] && data[nIdx * 4 + 3] > 12) {
              visited[nIdx] = 1;
              queue[qTail++] = nIdx;
            }
          }
        }
      }

      if (tooLarge || count < 3) continue;
      const w = maxX - minX + 1;
      const h = maxY - minY + 1;
      if (w > 56 || h > 52) continue;
      if (lowSat / count < 0.88) continue;
      if (dark / count < 0.65) continue;

      candidates.push({
        minX,
        maxX,
        minY,
        maxY,
        w,
        h,
        yMid: (minY + maxY) * 0.5,
        count,
        lowSat,
        dark,
        pixels: compPixels,
      });
    }
  }

  if (candidates.length < 3) return 0;

  // Group candidate glyphs into horizontal baseline bands
  candidates.sort((a, b) => a.yMid - b.yMid);
  interface YLineBucket {
    items: DarkGlyphCandidate[];
    minY: number;
    maxY: number;
    yMidSum: number;
    medH: number;
  }
  const yLines: YLineBucket[] = [];
  for (const c of candidates) {
    let placed = false;
    for (let i = yLines.length - 1; i >= 0; i--) {
      const line = yLines[i];
      const avgY = line.yMidSum / line.items.length;
      if (c.yMid - avgY > 60) break;
      const nextMinY = Math.min(line.minY, c.minY);
      const nextMaxY = Math.max(line.maxY, c.maxY);
      const tol = Math.max(14, line.medH * 0.8);
      if (Math.abs(c.yMid - avgY) <= tol && nextMaxY - nextMinY + 1 <= 58) {
        line.items.push(c);
        line.minY = nextMinY;
        line.maxY = nextMaxY;
        line.yMidSum += c.yMid;
        const hs = line.items.map((g) => g.h).sort((u, v) => u - v);
        line.medH = hs[Math.floor(hs.length / 2)] || c.h;
        placed = true;
        break;
      }
    }
    if (!placed) {
      yLines.push({
        items: [c],
        minY: c.minY,
        maxY: c.maxY,
        yMidSum: c.yMid,
        medH: c.h,
      });
    }
  }

  interface ConfirmedTextRun {
    minX: number;
    maxX: number;
    minY: number;
    maxY: number;
    h: number;
  }
  const confirmedRuns: ConfirmedTextRun[] = [];
  let erasedPixels = 0;

  for (const line of yLines) {
    const items = line.items.sort((a, b) => a.minX - b.minX);
    const runs: DarkGlyphCandidate[][] = [];
    for (const g of items) {
      const last = runs[runs.length - 1];
      if (!last) {
        runs.push([g]);
      } else {
        let prevMaxX = -1;
        for (const it of last) {
          if (it.maxX > prevMaxX) prevMaxX = it.maxX;
        }
        const maxGap = Math.max(54, line.medH * 3.5);
        if (g.minX - prevMaxX <= maxGap) {
          last.push(g);
        } else {
          runs.push([g]);
        }
      }
    }

    for (const run of runs) {
      const letters = run.filter((g) => g.h >= 5);
      if (letters.length < 3) continue;

      let rMinX = imgW;
      let rMaxX = -1;
      let rMinY = imgH;
      let rMaxY = -1;
      let totPx = 0;
      let totLowSat = 0;
      let totDark = 0;
      for (const g of run) {
        if (g.minX < rMinX) rMinX = g.minX;
        if (g.maxX > rMaxX) rMaxX = g.maxX;
        if (g.minY < rMinY) rMinY = g.minY;
        if (g.maxY > rMaxY) rMaxY = g.maxY;
        totPx += g.count;
        totLowSat += g.lowSat;
        totDark += g.dark;
      }

      const rW = rMaxX - rMinX + 1;
      const rH = rMaxY - rMinY + 1;
      if (rH < 6 || rH > 56) continue;
      if (rW < Math.max(18, rH * 1.2)) continue;
      if (totPx / Math.max(1, rW * rH) > 0.56) continue;
      if (totLowSat / totPx < 0.9 || totDark / totPx < 0.68) continue;

      const lHs = letters.map((g) => g.h).sort((a, b) => a - b);
      const medLH = lHs[Math.floor(lHs.length / 2)] || 0;
      if (medLH < 5 || medLH > 46) continue;
      const consistent = letters.filter(
        (g) => g.h >= medLH * 0.4 && g.h <= medLH * 1.6,
      ).length;
      if (consistent / letters.length < 0.6) continue;

      const hasBigSolid = letters.some(
        (g) => g.w > 34 && g.h > 34 && g.count / Math.max(1, g.w * g.h) > 0.55,
      );
      if (hasBigSolid) continue;

      confirmedRuns.push({
        minX: rMinX,
        maxX: rMaxX,
        minY: rMinY,
        maxY: rMaxY,
        h: rH,
      });

      for (const g of run) {
        for (const pIdx of g.pixels) {
          if (data[pIdx * 4 + 3] !== 0) {
            data[pIdx * 4 + 3] = 0;
            erasedPixels++;
          }
        }
      }
    }
  }

  // Pass 2: Break translucent-aura bridges on confirmed text baselines.
  // If a black letter next to/inside a confirmed header run was bridged to a tall Skill/Cast
  // sprite ONLY by a soft translucent aura (alpha <= 80), erase that solid dark glyph safely
  // without touching any dark outline connected to solid colored sprite pixels.
  if (confirmedRuns.length > 0) {
    const isSolidDarkGlyphPx = (o: number): boolean => {
      if (data[o + 3] <= 80) return false;
      const r = data[o];
      const g = data[o + 1];
      const b = data[o + 2];
      const mx = Math.max(r, g, b);
      const mn = Math.min(r, g, b);
      return mx - mn <= 22 && mx <= 120;
    };
    const isSolidColoredPx = (o: number): boolean => {
      if (data[o + 3] <= 80) return false;
      const r = data[o];
      const g = data[o + 1];
      const b = data[o + 2];
      return Math.max(r, g, b) - Math.min(r, g, b) > 26;
    };

    for (const run of confirmedRuns) {
      const sy0 = Math.max(0, run.minY - 2);
      const sy1 = Math.min(imgH - 1, run.maxY + 2);
      const sx0 = Math.max(0, run.minX - Math.max(64, run.h * 4));
      const sx1 = Math.min(imgW - 1, run.maxX + Math.max(64, run.h * 4));
      const bandW = sx1 - sx0 + 1;
      const bandH = sy1 - sy0 + 1;
      const subVis = new Uint8Array(bandW * bandH);
      const subQ = new Int32Array(bandW * bandH);

      for (let y = sy0; y <= sy1; y++) {
        for (let x = sx0; x <= sx1; x++) {
          const sIdx = (y - sy0) * bandW + (x - sx0);
          if (subVis[sIdx]) continue;
          if (!isSolidDarkGlyphPx((y * imgW + x) * 4)) continue;

          subVis[sIdx] = 1;
          let qH = 0;
          let qT = 0;
          subQ[qT++] = sIdx;
          let cMinX = x;
          let cMaxX = x;
          let cMinY = y;
          let cMaxY = y;
          let touchesColored = false;
          let overflowsBand = false;
          const glyphCoords: number[] = [];

          while (qH < qT) {
            const cur = subQ[qH++];
            const lx = cur % bandW;
            const ly = (cur - lx) / bandW;
            const gx = sx0 + lx;
            const gy = sy0 + ly;
            if (gx < cMinX) cMinX = gx;
            if (gx > cMaxX) cMaxX = gx;
            if (gy < cMinY) cMinY = gy;
            if (gy > cMaxY) cMaxY = gy;
            glyphCoords.push(gy * imgW + gx);

            if (gy === sy0 || gy === sy1) {
              // Check if dark stroke continues past the text baseline into a sprite body below
              const nextY = gy === sy1 ? gy + 1 : gy - 1;
              if (nextY >= 0 && nextY < imgH && isSolidDarkGlyphPx((nextY * imgW + gx) * 4)) {
                overflowsBand = true;
              }
            }

            for (let dy = -1; dy <= 1; dy++) {
              const ny = gy + dy;
              if (ny < 0 || ny >= imgH) continue;
              for (let dx = -1; dx <= 1; dx++) {
                const nx = gx + dx;
                if (nx < 0 || nx >= imgW) continue;
                const no = (ny * imgW + nx) * 4;
                if (isSolidColoredPx(no)) {
                  touchesColored = true;
                }
                if (ny >= sy0 && ny <= sy1 && nx >= sx0 && nx <= sx1) {
                  const nSub = (ny - sy0) * bandW + (nx - sx0);
                  if (!subVis[nSub] && isSolidDarkGlyphPx(no)) {
                    subVis[nSub] = 1;
                    subQ[qT++] = nSub;
                  }
                }
              }
            }
          }

          const cw = cMaxX - cMinX + 1;
          const ch = cMaxY - cMinY + 1;
          if (
            !touchesColored &&
            !overflowsBand &&
            glyphCoords.length >= 4 &&
            cw <= 52 &&
            ch <= run.h + 4
          ) {
            for (const gIdx of glyphCoords) {
              const gx = gIdx % imgW;
              const gy = (gIdx - gx) / imgW;
              if (data[gIdx * 4 + 3] !== 0) {
                data[gIdx * 4 + 3] = 0;
                erasedPixels++;
              }
              // Clean 1px monochrome dark anti-aliased fringe around the erased glyph
              for (let dy = -1; dy <= 1; dy++) {
                const ny = gy + dy;
                if (ny < sy0 || ny > sy1) continue;
                for (let dx = -1; dx <= 1; dx++) {
                  const nx = gx + dx;
                  if (nx < sx0 || nx > sx1) continue;
                  const fo = (ny * imgW + nx) * 4;
                  if (data[fo + 3] > 0) {
                    const fr = data[fo];
                    const fg = data[fo + 1];
                    const fb = data[fo + 2];
                    const fmx = Math.max(fr, fg, fb);
                    const fmn = Math.min(fr, fg, fb);
                    if (fmx - fmn <= 22 && fmx <= 145) {
                      data[fo + 3] = 0;
                      erasedPixels++;
                    }
                  }
                }
              }
            }
          }
        }
      }
    }
  }

  return erasedPixels;
}

/**
 * Checks whether a monster sheet has an opaque solid background and optionally keys it out
 * into a transparent canvas + pixel buffer, and automatically sanitizes embedded black text headers.
 */
function prepareMonsterPixelBuffer(
  img: HTMLImageElement,
  config?: MonsterSheetSlicerConfig,
  stripTextHeaders = true,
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

  let modified = false;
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
    modified = true;
  }

  if (stripTextHeaders) {
    const erasedTextPx = sanitizeBlackTextHeadersInBuffer(data, imgW, imgH);
    if (erasedTextPx > 0) {
      modified = true;
    }
  }

  if (modified) {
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

/**
 * Checks whether a horizontal band is a monochrome text header (e.g. "IDLE - DOWNWARD / PARA BAIXO").
 * Filters anti-aliased dark/gray/white text headers of any width cleanly before sprite row indexing.
 */
function isMonochromeTextHeaderBand(
  rgba: Uint8ClampedArray,
  imgW: number,
  cropX0: number,
  cropX1: number,
  y0: number,
  y1: number,
): boolean {
  const bandH = y1 - y0 + 1;
  if (bandH > 54) return false;
  let opaque = 0;
  let lowSat = 0;
  const stepX = Math.max(1, Math.floor((cropX1 - cropX0 + 1) / 1024));
  for (let y = y0; y <= y1; y++) {
    const rowOff = y * imgW;
    for (let x = cropX0; x <= cropX1; x += stepX) {
      const o = (rowOff + x) * 4;
      if (rgba[o + 3] > 16) {
        opaque++;
        const r = rgba[o];
        const g = rgba[o + 1];
        const b = rgba[o + 2];
        if (Math.max(r, g, b) - Math.min(r, g, b) <= 20) {
          lowSat++;
        }
      }
    }
  }
  if (opaque === 0) return true;
  return lowSat / opaque >= 0.85;
}

/**
 * Layer 1 (Strict 1px Pre-Merge Row Separation):
 * Detects atomic horizontal bands separated by even a single transparent scanline,
 * discards thin monochrome text header bands FIRST, and only then merges adjacent
 * sprite sub-bands within `minRowGap`. Prevents a black header 1–6px above a tall
 * Skill/Cast sprite from ever fusing with the animation row.
 */
function detectMonsterRowBands(
  rgba: Uint8ClampedArray,
  imgW: number,
  cropX0: number,
  cropX1: number,
  cropY0: number,
  cropY1: number,
  minRowGap: number,
  minRowHeight: number,
  stripHeaders: boolean,
): Array<[number, number]> {
  const cropH = Math.max(1, cropY1 - cropY0 + 1);
  const rowHas = new Uint8Array(cropH);
  for (let y = cropY0; y <= cropY1; y++) {
    const rowOff = y * imgW;
    for (let x = cropX0; x <= cropX1; x++) {
      if (rgba[(rowOff + x) * 4 + 3] > 12) {
        rowHas[y - cropY0] = 1;
        break;
      }
    }
  }

  // Step 1: Collect strict 0px-gap atomic vertical sub-bands
  const atomicBands: Array<[number, number]> = [];
  let inBand = false;
  let bStart = cropY0;
  for (let yi = 0; yi <= cropH; yi++) {
    const has = yi < cropH ? rowHas[yi] === 1 : false;
    const y = cropY0 + yi;
    if (has) {
      if (!inBand) {
        inBand = true;
        bStart = y;
      }
    } else if (inBand) {
      atomicBands.push([bStart, y - 1]);
      inBand = false;
    }
  }
  if (atomicBands.length === 0) return [];

  // Step 2: Strip monochrome text header sub-bands BEFORE merging adjacent sprite sub-bands
  const tallHeights = atomicBands
    .map(([y0, y1]) => y1 - y0 + 1)
    .filter((h) => h >= 48)
    .sort((a, b) => a - b);
  const medTallH =
    tallHeights.length >= 4
      ? tallHeights[Math.floor(tallHeights.length / 2)]
      : 0;

  const nonTextBands: Array<[number, number]> = [];
  for (const [y0, y1] of atomicBands) {
    const bh = y1 - y0 + 1;
    if (
      stripHeaders &&
      bh >= 5 &&
      bh <= 54 &&
      (medTallH === 0 ? bh <= 42 : bh < medTallH * 0.42 || bh <= 42) &&
      isMonochromeTextHeaderBand(rgba, imgW, cropX0, cropX1, y0, y1)
    ) {
      continue;
    }
    nonTextBands.push([y0, y1]);
  }
  if (nonTextBands.length === 0) return [];

  // Step 3: Merge remaining sprite sub-bands separated by <= minRowGap
  const merged: Array<[number, number]> = [];
  for (const [y0, y1] of nonTextBands) {
    const prev = merged[merged.length - 1];
    if (prev && y0 - prev[1] - 1 <= minRowGap) {
      prev[1] = y1;
    } else {
      merged.push([y0, y1]);
    }
  }

  return merged.filter(([y0, y1]) => y1 - y0 + 1 >= minRowHeight);
}

/**
 * Layer 3 (Per-Column Detached Monochrome Text-Cap Trimmer):
 * If a tall sprite in another column of the same row bridged the global vertical gap
 * to a header label, inspect `[c0..c1, y0..y1]` individually and trim any detached
 * monochrome dark text cap sitting at the top of the column above the monster body.
 */
function trimDetachedTextCapFromColumn(
  rgba: Uint8ClampedArray,
  imgW: number,
  c0: number,
  c1: number,
  y0: number,
  y1: number,
): number {
  const segs: Array<[number, number]> = [];
  let inSeg = false;
  let sStart = y0;
  for (let y = y0; y <= y1 + 1; y++) {
    let has = false;
    if (y <= y1) {
      const rowOff = y * imgW;
      for (let x = c0; x <= c1; x++) {
        if (rgba[(rowOff + x) * 4 + 3] > 12) {
          has = true;
          break;
        }
      }
    }
    if (has) {
      if (!inSeg) {
        inSeg = true;
        sStart = y;
      }
    } else if (inSeg) {
      segs.push([sStart, y - 1]);
      inSeg = false;
    }
  }

  if (segs.length < 2) return y0;

  let topIdx = 0;
  while (topIdx < segs.length - 1) {
    const [sy0, sy1] = segs[topIdx];
    const segH = sy1 - sy0 + 1;
    const remBodyH = segs[segs.length - 1][1] - segs[topIdx + 1][0] + 1;
    if (segH > 48 || remBodyH < Math.max(24, segH * 1.15)) break;

    let opaque = 0;
    let lowSat = 0;
    let dark = 0;
    for (let y = sy0; y <= sy1; y++) {
      const rowOff = y * imgW;
      for (let x = c0; x <= c1; x++) {
        const o = (rowOff + x) * 4;
        if (rgba[o + 3] > 12) {
          opaque++;
          const r = rgba[o];
          const g = rgba[o + 1];
          const b = rgba[o + 2];
          const mx = Math.max(r, g, b);
          const mn = Math.min(r, g, b);
          if (mx - mn <= 22) {
            lowSat++;
            if (mx <= 128) dark++;
          }
        }
      }
    }
    if (opaque > 0 && lowSat / opaque >= 0.88 && dark / opaque >= 0.7) {
      topIdx++;
    } else {
      break;
    }
  }

  return segs[topIdx][0];
}

function sliceRowRangeSafe(
  row: SpriteFrameBox[],
  range: [number, number] | undefined,
  fallback: SpriteFrameBox[],
): SpriteFrameBox[] {
  if (!row || row.length === 0) return fallback;
  if (!range) return fallback;
  const start = Math.max(0, Math.min(row.length - 1, Math.floor(range[0])));
  const end = Math.max(start + 1, Math.min(row.length, Math.floor(range[1])));
  const sliced = row.slice(start, end);
  return sliced.length > 0 ? sliced : fallback;
}

function splitCastAndHurtRow(
  row: SpriteFrameBox[],
  splits: SpriteSheetMeta['castHurtSplits'] | undefined,
  swapFrontBack: boolean,
  fallbackFront: SpriteFrameBox[],
  fallbackBack: SpriteFrameBox[],
): {
  skillFront: SpriteFrameBox[];
  skillBack: SpriteFrameBox[];
  hitFront: SpriteFrameBox[];
  hitBack: SpriteFrameBox[];
} {
  if (!row || row.length === 0) {
    return {
      skillFront: fallbackFront,
      skillBack: fallbackBack,
      hitFront: [fallbackFront[0]],
      hitBack: [fallbackBack[0]],
    };
  }

  let skillFront: SpriteFrameBox[];
  let skillBack: SpriteFrameBox[];
  let hitFront: SpriteFrameBox[];
  let hitBack: SpriteFrameBox[];

  if (
    splits &&
    (splits.skillFront || splits.skillBack || splits.hitFront || splits.hitBack)
  ) {
    skillFront = sliceRowRangeSafe(row, splits.skillFront, [row[0]]);
    skillBack = sliceRowRangeSafe(row, splits.skillBack, skillFront);
    hitFront = sliceRowRangeSafe(row, splits.hitFront, [row[row.length - 1]]);
    hitBack = sliceRowRangeSafe(row, splits.hitBack, hitFront);
  } else if (row.length === 9) {
    // Standard 9-frame Cast & Hurt row: 3 Cast Down + 2 Cast Up + 2 Hurt Down + 2 Hurt Up
    skillFront = row.slice(0, 3);
    skillBack = row.slice(3, 5);
    hitFront = row.slice(5, 7);
    hitBack = row.slice(7, 9);
  } else if (row.length >= 4) {
    const half = Math.ceil(row.length / 2);
    const castPart = row.slice(0, half);
    const hurtPart = row.slice(half);
    const castSplit = splitMonsterFrontBackFrames(castPart, 'split_half', false, castPart);
    const hurtSplit = splitMonsterFrontBackFrames(hurtPart, 'split_half', false, hurtPart);
    skillFront = castSplit.front;
    skillBack = castSplit.back;
    hitFront = hurtSplit.front;
    hitBack = hurtSplit.back;
  } else {
    skillFront = row;
    skillBack = row;
    hitFront = [row[0]];
    hitBack = [row[row.length - 1]];
  }

  if (swapFrontBack) {
    return {
      skillFront: skillBack,
      skillBack: skillFront,
      hitFront: hitBack,
      hitBack: hitFront,
    };
  }
  return { skillFront, skillBack, hitFront, hitBack };
}

function splitDeadRowLabeled(
  row: SpriteFrameBox[],
  splits: SpriteSheetMeta['deadSplits'] | undefined,
  swapFrontBack: boolean,
  fallbackFront: SpriteFrameBox[],
  fallbackBack: SpriteFrameBox[],
): { deadFront: SpriteFrameBox[]; deadBack: SpriteFrameBox[] } {
  const markLastFallen = (frames: SpriteFrameBox[]) =>
    frames.map((f, idx, arr) =>
      idx === arr.length - 1 ? { ...f, isFallenPose: true } : f,
    );

  if (!row || row.length === 0) {
    return {
      deadFront: markLastFallen(fallbackFront),
      deadBack: markLastFallen(fallbackBack),
    };
  }

  if (splits && (splits.deadFront || splits.deadBack)) {
    const front = sliceRowRangeSafe(row, splits.deadFront, [row[0]]);
    const back = sliceRowRangeSafe(row, splits.deadBack, front);
    return swapFrontBack
      ? { deadFront: markLastFallen(back), deadBack: markLastFallen(front) }
      : { deadFront: markLastFallen(front), deadBack: markLastFallen(back) };
  }

  const sp = splitMonsterFrontBackFrames(row, 'split_half', swapFrontBack, row);
  return {
    deadFront: markLastFallen(sp.front),
    deadBack: markLastFallen(sp.back),
  };
}

/**
 * Builds a monster sprite sheet following the reusable 8-row labeled contract (`monster_8row_labeled`):
 * Row 0: Idle Downward (Front)   | Row 1: Idle Upward (Back)
 * Row 2: Walk Downward (Front)   | Row 3: Walk Upward (Back)
 * Row 4: Attack Downward (Front) | Row 5: Attack Upward (Back)
 * Row 6: Cast & Hurt (Down/Up)   | Row 7: Dead (Downward & Upward)
 * All native sprites face left; right-facing directions (SE/E/NE) mirror via `flipX`.
 */
function buildLabeled8RowMonsterSheetFromRows(
  url: string,
  imgW: number,
  imgH: number,
  spriteRows: DetectedSheetRowInfo[],
  allDetectedRows: DetectedSheetRowInfo[],
  options: {
    meta?: SpriteSheetMeta | null;
    metaUrl?: string | null;
    metaSource: SpriteSheetMetaSource;
    layoutLabel: string;
    swapFrontBack?: boolean;
    flipHorizontal?: boolean;
    processedCanvas?: HTMLCanvasElement;
    anchors?: SpriteSheetAnchors;
  },
): AnalyzedSpriteSheet | null {
  if (spriteRows.length === 0) return null;
  const meta = options.meta ?? null;
  const swapFB = Boolean(options.swapFrontBack);
  const pickRow = (idx: number, fallback: SpriteFrameBox[]): SpriteFrameBox[] => {
    const clamped = Math.max(0, Math.min(spriteRows.length - 1, idx));
    const found = spriteRows[clamped]?.frames;
    return found && found.length > 0 ? found : fallback;
  };

  const firstFrames = spriteRows[0].frames;
  const rawIdleF = pickRow(meta?.idleFrontRow ?? 0, firstFrames);
  const rawIdleB = pickRow(meta?.idleBackRow ?? Math.min(1, spriteRows.length - 1), rawIdleF);
  const rawWalkF = pickRow(meta?.walkFrontRow ?? Math.min(2, spriteRows.length - 1), rawIdleF);
  const rawWalkB = pickRow(meta?.walkBackRow ?? Math.min(3, spriteRows.length - 1), rawIdleB);
  const rawAtkF = pickRow(meta?.attackFrontRow ?? Math.min(4, spriteRows.length - 1), rawWalkF);
  const rawAtkB = pickRow(meta?.attackBackRow ?? Math.min(5, spriteRows.length - 1), rawWalkB);
  const rawCastHurt = pickRow(meta?.castHurtRow ?? Math.min(6, spriteRows.length - 1), rawAtkF);
  const rawDead = pickRow(meta?.deadRow ?? Math.min(7, spriteRows.length - 1), rawCastHurt);

  const idleFront = swapFB ? rawIdleB : rawIdleF;
  const idleBack = swapFB ? rawIdleF : rawIdleB;
  const walkFront = synthesizeMonsterWalk(idleFront, swapFB ? rawWalkB : rawWalkF);
  const walkBack = synthesizeMonsterWalk(idleBack, swapFB ? rawWalkF : rawWalkB);
  const attackFront = swapFB ? rawAtkB : rawAtkF;
  const attackBack = swapFB ? rawAtkF : rawAtkB;

  const castHurt = splitCastAndHurtRow(
    rawCastHurt,
    meta?.castHurtSplits,
    swapFB,
    attackFront,
    attackBack,
  );
  const dead = splitDeadRowLabeled(
    rawDead,
    meta?.deadSplits,
    swapFB,
    castHurt.hitFront,
    castHurt.hitBack,
  );

  const totalFrames = spriteRows.reduce((sum, r) => sum + r.frames.length, 0);
  const baseHeightPx = meta?.baseHeightPx ?? medianHeight([...idleFront, ...idleBack]);
  const declaredMirrorRight = meta ? resolveMetaMirrorRight(meta) : true;

  return {
    url,
    mode: 'monster',
    imgWidth: imgW,
    imgHeight: imgH,
    kind: 'multi_row',
    rowCount: spriteRows.length,
    totalFrames,
    baseHeightPx,
    idle: [idleFront, idleFront, idleFront, idleBack, idleBack],
    walk: [walkFront, walkFront, walkFront, walkBack, walkBack],
    attackFront,
    attackBack,
    skillFront: castHurt.skillFront,
    skillBack: castHurt.skillBack,
    hitFront: castHurt.hitFront,
    hitBack: castHurt.hitBack,
    deadFront: dead.deadFront,
    deadBack: dead.deadBack,
    previewFrame: idleFront[0],
    detectedRows: allDetectedRows,
    detectedLayoutLabel: options.layoutLabel,
    flipHorizontal: options.flipHorizontal ?? meta?.flipHorizontal,
    processedCanvas: options.processedCanvas,
    meta,
    metaUrl: options.metaUrl ?? getSpriteMetaUrl(url),
    metaSource: options.metaSource,
    anchors: options.anchors ?? meta?.anchors,
    directionOrder: [...CANONICAL_DIR5_ORDER],
    mirrorRightViaFlipX: declaredMirrorRight !== false,
  };
}

function extractLabeledMonsterRows(
  img: HTMLImageElement,
  options?: {
    stripTextHeaders?: boolean;
    anchors?: SpriteSheetAnchors;
    fallenAspectThreshold?: number;
    config?: MonsterSheetSlicerConfig;
  },
): {
  imgW: number;
  imgH: number;
  rows: DetectedSheetRowInfo[];
  processedCanvas?: HTMLCanvasElement;
} {
  const stripHeaders = options?.stripTextHeaders !== false;
  const { imgW, imgH, data, processedCanvas } = prepareMonsterPixelBuffer(
    img,
    options?.config,
    stripHeaders,
  );
  if (!data) return { imgW, imgH, rows: [], processedCanvas };

  // Tight gap threshold (3..6px) with Layer 1 pre-merge header removal keeps embedded text headers cleanly separated
  const minRowGap = Math.max(3, Math.min(6, Math.floor(imgH * 0.0025)));
  const minRowHeight = Math.max(8, Math.floor(imgH * 0.008));
  const rawBands = detectMonsterRowBands(
    data,
    imgW,
    0,
    imgW - 1,
    0,
    imgH - 1,
    minRowGap,
    minRowHeight,
    stripHeaders,
  );

  const bandData: Array<{
    y0: number;
    y1: number;
    colSpans: Array<[number, number]>;
  }> = rawBands.map(([y0, y1]) => ({
    y0,
    y1,
    colSpans: scanMonsterBandColumnSpans(data, imgW, 0, imgW - 1, y0, y1, 8),
  }));
  const sheetRefW = computeCrossRowRefFrameWidth(bandData);

  const spriteRows: DetectedSheetRowInfo[] = [];
  for (const { y0, y1, colSpans } of bandData) {
    const refinedSpans = splitGlowBridgedColumnSpans(
      data,
      imgW,
      y0,
      y1,
      colSpans,
      sheetRefW,
    );

    let boxes = refinedSpans.map(([c0, c1]) => {
      const cleanY0 = stripHeaders
        ? trimDetachedTextCapFromColumn(data, imgW, c0, c1, y0, y1)
        : y0;
      return makeFrameBox(data, imgW, imgH, c0, cleanY0, c1, y1, 'monster', {
        trimCells: true,
        anchors: options?.anchors,
        fallenAspectThreshold: options?.fallenAspectThreshold,
      });
    });

    boxes = boxes.filter((b) => {
      if (b.w < 10 && b.h < 10) return false;
      if (stripHeaders && isMonochromeTextBox(data, imgW, b)) return false;
      return true;
    });

    if (boxes.length === 0) continue;
    spriteRows.push({
      index: spriteRows.length,
      y0,
      y1,
      frames: boxes,
    });
  }

  return { imgW, imgH, rows: spriteRows, processedCanvas };
}

/**
 * Scans initial horizontal column spans inside a detected monster row band [y0..y1].
 */
function scanMonsterBandColumnSpans(
  rgba: Uint8ClampedArray,
  imgW: number,
  cropX0: number,
  cropX1: number,
  y0: number,
  y1: number,
  minSpanW: number,
): Array<[number, number]> {
  const cropW = Math.max(1, cropX1 - cropX0 + 1);
  const colHas = new Uint8Array(cropW);
  for (let x = cropX0; x <= cropX1; x++) {
    for (let y = y0; y <= y1; y++) {
      if (rgba[(y * imgW + x) * 4 + 3] > 12) {
        colHas[x - cropX0] = 1;
        break;
      }
    }
  }

  const colSpans: Array<[number, number]> = [];
  let inCol = false;
  let cStart = cropX0;
  const bandH = Math.max(1, y1 - y0 + 1);
  const minColGap = Math.max(2, Math.floor(bandH * 0.03));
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
        if (cEnd - cStart + 1 >= minSpanW) {
          colSpans.push([cStart, cEnd]);
        }
        inCol = false;
        cGap = 0;
      }
    }
  }
  return colSpans;
}

/**
 * Estimates the typical single-frame horizontal width across all rows of a monster sheet.
 * Uses the 40th-percentile of substantial span widths across rows so even if multiple pairs
 * merged inside one Walk row (e.g. long slithering snakes), the remaining rows still supply
 * an accurate single-frame width reference.
 */
function computeCrossRowRefFrameWidth(
  bandData: Array<{ y0: number; y1: number; colSpans: Array<[number, number]> }>,
): number {
  const widths: number[] = [];
  for (const { y0, y1, colSpans } of bandData) {
    const bandH = Math.max(1, y1 - y0 + 1);
    if (bandH < 24) continue;
    const minValidW = Math.max(16, Math.floor(bandH * 0.35));
    for (const [c0, c1] of colSpans) {
      const w = c1 - c0 + 1;
      if (w >= minValidW) widths.push(w);
    }
  }
  if (widths.length < 3) return 0;
  widths.sort((a, b) => a - b);
  return widths[Math.floor(widths.length * 0.4)] ?? 0;
}

/**
 * 3-stage automatic horizontal splitter for abnormally wide monster column spans:
 *
 * Stage 1 (Strict 1px Transparent Column Split):
 *   Splits any suspect wide span along 1px+ completely transparent columns (alpha <= 12)
 *   whenever every resulting sub-span is a substantial full sprite body (fixes tight 1–6px
 *   gaps bridged by initial `minColGap`, e.g. elongated slithering snakes like Boa/Jiboia).
 * Stage 2 (Progressive Translucent Bridge Break):
 *   Re-scans suspect spans at higher alpha thresholds (48 -> 80 -> 128) with 1px gap
 *   sensitivity to separate frames bridged by soft translucent auras/shadows (e.g. GTB Cast).
 * Stage 3 (Direct Solid-Pixel Touch / Pinch-Point Valley Split):
 *   When two adjacent sprites literally touch by a few pixels (0px gap, e.g. tail tip
 *   grazing the next snake's head), locates the minimum vertical-thickness pinch valley
 *   near the expected frame boundary and splits only if vertical thickness drops to <= 28%
 *   of both adjacent bodies and every resulting partition is a full-sized sprite body.
 */
function splitGlowBridgedColumnSpans(
  rgba: Uint8ClampedArray,
  imgW: number,
  y0: number,
  y1: number,
  colSpans: Array<[number, number]>,
  sheetRefW = 0,
): Array<[number, number]> {
  if (colSpans.length === 0) return colSpans;
  const bandH = Math.max(1, y1 - y0 + 1);
  const computeRefWidth = (spans: Array<[number, number]>): number => {
    const widths = spans.map(([c0, c1]) => c1 - c0 + 1).sort((a, b) => a - b);
    const rowMedW =
      widths.length >= 2 ? widths[Math.floor(widths.length * 0.4)] : 0;
    return sheetRefW > 0 && rowMedW > 0
      ? Math.min(rowMedW, sheetRefW * 1.18)
      : sheetRefW > 0
        ? sheetRefW
        : rowMedW;
  };
  let refW = computeRefWidth(colSpans);
  const minBodySize = Math.max(24, Math.floor(bandH * 0.35));

  const measureBodyStats = (
    x0: number,
    x1: number,
    alphaThresh: number,
  ): { h: number; opaqueCount: number } => {
    let minY = y1;
    let maxY = y0;
    let opaqueCount = 0;
    for (let sy = y0; sy <= y1; sy++) {
      const rowOff = sy * imgW;
      for (let sx = x0; sx <= x1; sx++) {
        if (rgba[(rowOff + sx) * 4 + 3] > alphaThresh) {
          opaqueCount++;
          if (sy < minY) minY = sy;
          if (sy > maxY) maxY = sy;
        }
      }
    }
    return {
      h: opaqueCount > 0 ? maxY - minY + 1 : 0,
      opaqueCount,
    };
  };

  const tryThresholdGapSplit = (
    c0: number,
    c1: number,
    alphaThresh: number,
    minSubGap = 0,
  ): Array<[number, number]> | null => {
    const subSpans: Array<[number, number]> = [];
    let inSub = false;
    let sStart = c0;
    let gap = 0;

    for (let x = c0; x <= c1 + 1; x++) {
      let hasSolid = false;
      if (x <= c1) {
        for (let y = y0; y <= y1; y++) {
          if (rgba[(y * imgW + x) * 4 + 3] > alphaThresh) {
            hasSolid = true;
            break;
          }
        }
      }
      if (hasSolid) {
        if (!inSub) {
          inSub = true;
          sStart = x;
        }
        gap = 0;
      } else if (inSub) {
        gap++;
        if (gap > minSubGap || x > c1) {
          const sEnd = x - gap;
          if (sEnd - sStart + 1 >= minBodySize) {
            const stats = measureBodyStats(sStart, sEnd, alphaThresh);
            if (stats.h >= minBodySize) {
              subSpans.push([sStart, sEnd]);
            }
          }
          inSub = false;
          gap = 0;
        }
      }
    }

    if (subSpans.length < 2) return null;
    const partitions: Array<[number, number]> = [];
    for (let i = 0; i < subSpans.length; i++) {
      const leftBound =
        i === 0
          ? c0
          : Math.floor((subSpans[i - 1][1] + subSpans[i][0]) / 2) + 1;
      const rightBound =
        i === subSpans.length - 1
          ? c1
          : Math.floor((subSpans[i][1] + subSpans[i + 1][0]) / 2);
      if (rightBound >= leftBound) {
        partitions.push([leftBound, rightBound]);
      }
    }
    return partitions.length >= 2 ? partitions : null;
  };

  const tryPinchValleySplit = (
    c0: number,
    c1: number,
  ): Array<[number, number]> | null => {
    const spanW = c1 - c0 + 1;
    const baseRef = refW > 0 ? refW : bandH;
    const maxK = Math.max(2, Math.min(4, Math.round(spanW / Math.max(1, baseRef))));
    if (maxK < 2) return null;

    const colThick = new Int32Array(spanW);
    for (let xi = 0; xi < spanW; xi++) {
      const x = c0 + xi;
      let cnt = 0;
      for (let y = y0; y <= y1; y++) {
        if (rgba[(y * imgW + x) * 4 + 3] > 24) cnt++;
      }
      colThick[xi] = cnt;
    }

    const minPinchBodyH = Math.max(minBodySize, Math.floor(bandH * 0.52));

    for (let k = maxK; k >= 2; k--) {
      const expectedPartW = spanW / k;
      if (expectedPartW < minBodySize * 1.15) continue;
      const searchRadius = Math.max(6, Math.round(expectedPartW * 0.24));

      const cutXs: number[] = [];
      let validCuts = true;
      for (let i = 1; i < k; i++) {
        const targetXi = Math.round(i * expectedPartW);
        const s0 = Math.max(1, targetXi - searchRadius);
        const s1 = Math.min(spanW - 2, targetXi + searchRadius);
        let bestXi = -1;
        let bestThick = Infinity;
        let bestDist = Infinity;
        for (let xi = s0; xi <= s1; xi++) {
          const t = colThick[xi];
          const dist = Math.abs(xi - targetXi);
          if (t < bestThick || (t === bestThick && dist < bestDist)) {
            bestThick = t;
            bestDist = dist;
            bestXi = xi;
          }
        }
        if (bestXi < 0 || bestThick > bandH * 0.22) {
          validCuts = false;
          break;
        }
        cutXs.push(c0 + bestXi);
      }
      if (!validCuts || cutXs.length !== k - 1) continue;

      const partitions: Array<[number, number]> = [];
      for (let i = 0; i < k; i++) {
        const left = i === 0 ? c0 : cutXs[i - 1] + 1;
        const right = i === k - 1 ? c1 : cutXs[i];
        if (right - left + 1 < Math.max(minBodySize, expectedPartW * 0.52)) {
          validCuts = false;
          break;
        }
        partitions.push([left, right]);
      }
      if (!validCuts) continue;

      // Verify every cut sits in a genuine thin valley between two thick, full-sized sprite bodies
      const partPeaks: number[] = [];
      const partAreas: number[] = [];
      for (const [p0, p1] of partitions) {
        let peak = 0;
        for (let x = p0; x <= p1; x++) {
          const t = colThick[x - c0];
          if (t > peak) peak = t;
        }
        const stats = measureBodyStats(p0, p1, 24);
        if (stats.h < minPinchBodyH || peak < minBodySize * 0.6) {
          validCuts = false;
          break;
        }
        partPeaks.push(peak);
        partAreas.push(stats.opaqueCount);
      }
      if (!validCuts) continue;

      for (let i = 0; i < cutXs.length; i++) {
        const cutThick = colThick[cutXs[i] - c0];
        const minAdjPeak = Math.min(partPeaks[i], partPeaks[i + 1]);
        if (cutThick > minAdjPeak * 0.28) {
          validCuts = false;
          break;
        }
      }
      if (!validCuts) continue;

      const minArea = Math.min(...partAreas);
      const maxArea = Math.max(...partAreas);
      if (maxArea <= 0 || minArea / maxArea < 0.36) continue;

      return partitions;
    }

    return null;
  };

  const isSuspectWideSpan = (spanW: number): boolean =>
    spanW > bandH * 1.62 ||
    (refW > 0 && spanW >= refW * 1.52 && spanW > bandH * 1.15);

  // Pass 1 (Stage 1): Strict 1px transparent column split (separates tight 1–6px gaps cleanly)
  const afterStage1: Array<[number, number]> = [];
  for (const [c0, c1] of colSpans) {
    if (isSuspectWideSpan(c1 - c0 + 1)) {
      const splitParts = tryThresholdGapSplit(c0, c1, 12, 0);
      if (splitParts) {
        afterStage1.push(...splitParts);
        continue;
      }
    }
    afterStage1.push([c0, c1]);
  }
  refW = computeRefWidth(afterStage1);

  // Pass 2 (Stage 2): Progressive translucent aura/shadow bridge break on any span still suspect-wide
  const softSubGap = Math.max(2, Math.floor(bandH * 0.02));
  const afterStage2: Array<[number, number]> = [];
  for (const [c0, c1] of afterStage1) {
    if (isSuspectWideSpan(c1 - c0 + 1)) {
      let splitParts: Array<[number, number]> | null = null;
      for (const alphaThresh of [48, 80, 128]) {
        splitParts =
          tryThresholdGapSplit(c0, c1, alphaThresh, softSubGap) ??
          tryThresholdGapSplit(c0, c1, alphaThresh, 0);
        if (splitParts) break;
      }
      if (splitParts) {
        afterStage2.push(...splitParts);
        continue;
      }
    }
    afterStage2.push([c0, c1]);
  }
  refW = computeRefWidth(afterStage2);

  // Pass 3 (Stage 3): Direct solid-pixel touch / pinch-point valley split on any span still merged
  const out: Array<[number, number]> = [];
  for (const [c0, c1] of afterStage2) {
    const spanW = c1 - c0 + 1;
    const strongMergedCandidate =
      (refW > 0 && spanW >= refW * 1.68 && spanW > bandH * 1.45) ||
      (refW === 0 && spanW > bandH * 2.15);
    if (strongMergedCandidate) {
      const splitParts = tryPinchValleySplit(c0, c1);
      if (splitParts) {
        out.push(...splitParts);
        continue;
      }
    }
    out.push([c0, c1]);
  }
  return out;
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

  // Scan horizontal row bands inside [cropY0..cropY1] with Layer 1 strict 1px pre-merge text header removal
  const minRowGap = Math.max(3, Math.min(6, Math.floor(cropH * 0.003)));
  const minRowHeight = Math.max(8, Math.floor(cropH * 0.01));
  const rawBands = detectMonsterRowBands(
    scanData,
    imgW,
    cropX0,
    cropX1,
    cropY0,
    cropY1,
    minRowGap,
    minRowHeight,
    true,
  );

  // Pre-scan horizontal spans across all bands to compute a cross-row single-frame reference width
  const smartBandData: Array<{
    y0: number;
    y1: number;
    colSpans: Array<[number, number]>;
  }> = rawBands.map(([y0, y1]) => ({
    y0,
    y1,
    colSpans: scanMonsterBandColumnSpans(scanData, imgW, cropX0, cropX1, y0, y1, 6),
  }));
  const smartSheetRefW = computeCrossRowRefFrameWidth(smartBandData);

  // Extract frames per row band, discarding right-side & header text labels
  const detectedRowsAll: DetectedSheetRowInfo[] = [];
  for (const { y0, y1, colSpans } of smartBandData) {
    const refinedSpans = splitGlowBridgedColumnSpans(
      scanData,
      imgW,
      y0,
      y1,
      colSpans,
      smartSheetRefW,
    );

    let boxes = refinedSpans.map(([c0, c1]) => {
      const cleanY0 = trimDetachedTextCapFromColumn(scanData, imgW, c0, c1, y0, y1);
      return makeFrameBox(scanData, imgW, imgH, c0, cleanY0, c1, y1, 'monster');
    });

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

  const looksLikeLabeled8Row = (rows: DetectedSheetRowInfo[]): boolean => {
    if (rows.length !== 8) return false;
    const pairIdle = Math.abs(rows[0].frames.length - rows[1].frames.length) <= 1;
    const pairWalk = Math.abs(rows[2].frames.length - rows[3].frames.length) <= 1;
    const pairAtk = Math.abs(rows[4].frames.length - rows[5].frames.length) <= 1;
    const wideCastHurt = rows[6].frames.length >= 6;
    const wideDead = rows[7].frames.length >= 4;
    return pairIdle && pairWalk && pairAtk && wideCastHurt && wideDead;
  };

  let effectivePreset: Exclude<MonsterSlicerPreset, 'auto'>;
  if (preset !== 'auto') {
    effectivePreset = preset;
  } else if (fbMode === 'paired_rows') {
    effectivePreset = 'ro_paired_fb';
  } else if (activeRows.length === 1) {
    effectivePreset = 'single_row';
  } else if (looksLikeLabeled8Row(activeRows)) {
    effectivePreset = 'ro_8row_labeled';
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

  if (effectivePreset === 'ro_8row_labeled') {
    const labeled = buildLabeled8RowMonsterSheetFromRows(
      url,
      imgW,
      imgH,
      activeRows,
      detectedRowsAll,
      {
        meta: null,
        metaSource: 'monster_heuristic',
        layoutLabel:
          preset === 'auto'
            ? 'Monstro 8 Linhas Rotuladas (Auto)'
            : 'Monstro 8 Linhas Rotuladas',
        swapFrontBack: swapFB,
        flipHorizontal: flipH,
        processedCanvas,
      },
    );
    if (labeled) return labeled;
  }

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

function clusterBoxesIntoGroups(boxes: SpriteFrameBox[]): SpriteFrameBox[][] {
  if (boxes.length === 0) return [];
  const avgW = boxes.reduce((acc, b) => acc + b.w, 0) / boxes.length;
  const rowGaps: number[] = [];
  for (let gi = 1; gi < boxes.length; gi++) {
    rowGaps.push(boxes[gi].x - (boxes[gi - 1].x + boxes[gi - 1].w));
  }
  rowGaps.sort((a, b) => a - b);
  const medGap = rowGaps.length > 0 ? rowGaps[Math.floor(rowGaps.length / 2)] : 0;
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
  return groups;
}

function resolveMetaDirections(meta: SpriteSheetMeta): CameraDir8[] | undefined {
  const dirs = meta.directionOrder ?? meta.directions;
  return dirs && dirs.length >= 5 ? dirs : undefined;
}

function resolveMetaMirrorRight(meta: SpriteSheetMeta): boolean | undefined {
  if (typeof meta.mirrorRightViaFlipX === 'boolean') return meta.mirrorRightViaFlipX;
  if (typeof meta.mirrorRightFromLeft === 'boolean') return meta.mirrorRightFromLeft;
  return undefined;
}

function resolveMetaFallenMin(meta: SpriteSheetMeta): number {
  return meta.fallenAspectRatioMin ?? meta.fallenAspectThreshold ?? 1.12;
}

/**
 * Slices a sheet strictly using `*.meta.json`:
 * - When `cols`/`cellWidth` is provided: slices exact `(row, col)` fixed cells.
 * - When only `rows` (or `cellHeight`) is provided (standard `hero_8row` JSON):
 *   slices `rows` fixed horizontal bands (falling back to exact alpha row-bands if margins
 *   offset the uniform division) and extracts individual frames cleanly inside each row band.
 */
function extractFixedGridCells(
  img: HTMLImageElement,
  mode: SpriteSheetMode,
  meta: SpriteSheetMeta,
): {
  imgW: number;
  imgH: number;
  cols: number;
  rows: number;
  cells: Array<Array<SpriteFrameBox | null>>;
  rowGroups: SpriteFrameBox[][][];
  totalFrames: number;
} | null {
  const imgW = img.naturalWidth || img.width || 1;
  const imgH = img.naturalHeight || img.height || 1;
  const g = meta.grid;
  const marginX = Math.max(0, Math.round(g?.marginX ?? 0));
  const marginY = Math.max(0, Math.round(g?.marginY ?? 0));
  const spacingX = Math.max(0, Math.round(g?.spacingX ?? 0));
  const spacingY = Math.max(0, Math.round(g?.spacingY ?? 0));

  let cols = g?.cols ?? meta.cols ?? 0;
  let rows = g?.rows ?? meta.rows ?? 0;
  let cellW = g?.cellWidth ?? meta.cellWidth ?? 0;
  let cellH = g?.cellHeight ?? meta.cellHeight ?? 0;

  if (cols <= 0 && cellW > 0) {
    cols = Math.max(1, Math.floor((imgW - marginX + spacingX) / (cellW + spacingX)));
  }
  if (rows <= 0 && cellH > 0) {
    rows = Math.max(1, Math.floor((imgH - marginY + spacingY) / (cellH + spacingY)));
  }

  const canvas = document.createElement('canvas');
  canvas.width = imgW;
  canvas.height = imgH;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  ctx.clearRect(0, 0, imgW, imgH);
  ctx.drawImage(img, 0, 0);

  let data: Uint8ClampedArray;
  try {
    data = ctx.getImageData(0, 0, imgW, imgH).data;
  } catch {
    return null;
  }

  const boxOpts = {
    trimCells: meta.trimCells !== false,
    anchors: meta.anchors,
    fallenAspectThreshold: resolveMetaFallenMin(meta),
  };

  // CASE A: Explicit fixed columns AND rows (`cols > 0 && rows > 0`)
  if (cols > 0 && rows > 0) {
    if (cellW <= 0) {
      cellW = (imgW - marginX * 2 - spacingX * (cols - 1)) / cols;
    }
    if (cellH <= 0) {
      cellH = (imgH - marginY * 2 - spacingY * (rows - 1)) / rows;
    }
    if (cellW < 2 || cellH < 2) return null;

    const cells: Array<Array<SpriteFrameBox | null>> = [];
    const rowGroups: SpriteFrameBox[][][] = [];
    let totalFrames = 0;

    for (let r = 0; r < rows; r++) {
      const rowCells: Array<SpriteFrameBox | null> = [];
      const rowCompact: SpriteFrameBox[] = [];
      const y0 = Math.max(0, Math.min(imgH - 1, Math.floor(marginY + r * (cellH + spacingY))));
      const y1 = Math.max(
        y0,
        Math.min(imgH - 1, Math.floor(marginY + r * (cellH + spacingY) + cellH) - 1),
      );
      for (let c = 0; c < cols; c++) {
        const x0 = Math.max(0, Math.min(imgW - 1, Math.floor(marginX + c * (cellW + spacingX))));
        const x1 = Math.max(
          x0,
          Math.min(imgW - 1, Math.floor(marginX + c * (cellW + spacingX) + cellW) - 1),
        );
        let hasOpaque = false;
        for (let y = y0; y <= y1 && !hasOpaque; y++) {
          const rowOff = y * imgW;
          for (let x = x0; x <= x1; x++) {
            if (data[(rowOff + x) * 4 + 3] > 12) {
              hasOpaque = true;
              break;
            }
          }
        }
        if (!hasOpaque) {
          rowCells.push(null);
        } else {
          const box = makeFrameBox(data, imgW, imgH, x0, y0, x1, y1, mode, boxOpts);
          rowCells.push(box);
          rowCompact.push(box);
          totalFrames++;
        }
      }
      cells.push(rowCells);
      rowGroups.push(clusterBoxesIntoGroups(rowCompact));
    }

    return { imgW, imgH, cols, rows, cells, rowGroups, totalFrames };
  }

  // CASE B: Row-band standardized sheet (`rows` specified without fixed `cols`, e.g. official `hero_8row` JSON)
  const sliceFramesInBand = (y0: number, y1: number): SpriteFrameBox[] => {
    const colHas = new Uint8Array(imgW);
    for (let x = 0; x < imgW; x++) {
      for (let y = y0; y <= y1; y++) {
        if (data[(y * imgW + x) * 4 + 3] > 12) {
          colHas[x] = 1;
          break;
        }
      }
    }
    const spans: Array<[number, number]> = [];
    let inCol = false;
    let cStart = 0;
    const minColGap = Math.max(2, Math.floor((y1 - y0 + 1) * 0.025));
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
          if (cEnd - cStart + 1 >= 6) spans.push([cStart, cEnd]);
          inCol = false;
          cGap = 0;
        }
      }
    }
    return spans.map(([c0, c1]) =>
      makeFrameBox(data, imgW, imgH, c0, y0, c1, y1, mode, boxOpts),
    );
  };

  // Detect natural horizontal alpha bands first to verify whether margins offset uniform division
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
  const alphaBands: Array<[number, number]> = [];
  let inRow = false;
  let rStart = 0;
  let rGap = 0;
  for (let y = 0; y <= imgH; y++) {
    const has = y < imgH ? rowHas[y] === 1 : false;
    if (has) {
      if (!inRow) {
        inRow = true;
        rStart = y;
      }
      rGap = 0;
    } else if (inRow) {
      rGap++;
      if (rGap > 2 || y === imgH) {
        const rEnd = y - rGap;
        if (rEnd - rStart + 1 >= 6) alphaBands.push([rStart, rEnd]);
        inRow = false;
        rGap = 0;
      }
    }
  }

  let bands: Array<[number, number]> = [];
  if (rows > 0) {
    if (alphaBands.length === rows) {
      // Exact match between declared `rows` and clean alpha bands — zero risk of cutting tall sprites!
      bands = alphaBands;
    } else {
      const bandH =
        cellH > 0 ? cellH : (imgH - marginY * 2 - spacingY * (rows - 1)) / rows;
      if (bandH < 4) return null;
      for (let r = 0; r < rows; r++) {
        const y0 = Math.max(0, Math.min(imgH - 1, Math.floor(marginY + r * (bandH + spacingY))));
        const y1 = Math.max(
          y0,
          Math.min(imgH - 1, Math.floor(marginY + r * (bandH + spacingY) + bandH) - 1),
        );
        bands.push([y0, y1]);
      }
    }
  } else if (alphaBands.length > 0) {
    bands = alphaBands;
    rows = bands.length;
  } else {
    return null;
  }

  const cells: Array<Array<SpriteFrameBox | null>> = [];
  const rowGroups: SpriteFrameBox[][][] = [];
  let totalFrames = 0;
  let maxCols = 0;
  for (const [y0, y1] of bands) {
    const rowBoxes = sliceFramesInBand(y0, y1);
    cells.push(rowBoxes);
    rowGroups.push(clusterBoxesIntoGroups(rowBoxes));
    totalFrames += rowBoxes.length;
    if (rowBoxes.length > maxCols) maxCols = rowBoxes.length;
  }

  return { imgW, imgH, cols: maxCols, rows: bands.length, cells, rowGroups, totalFrames };
}

function readMetaRange(
  cells: Array<Array<SpriteFrameBox | null>>,
  range?: SpriteMetaClipRange,
): SpriteFrameBox[] {
  if (!range) return [];
  const row = cells[range.row];
  if (!row) return [];
  const out: SpriteFrameBox[] = [];
  for (let i = 0; i < range.colCount; i++) {
    const f = row[range.colStart + i];
    if (f) out.push(f);
  }
  return out;
}

function markFallenFrames(frames: SpriteFrameBox[]): SpriteFrameBox[] {
  return frames.map((f) => (f.isFallenPose ? f : { ...f, isFallenPose: true }));
}

function buildDirectionalBodySheet(
  url: string,
  imgW: number,
  imgH: number,
  mode: SpriteSheetMode,
  rowSlices: SpriteFrameBox[][],
  directions: CameraDir8[],
  options: {
    meta?: SpriteSheetMeta | null;
    metaUrl?: string | null;
    metaSource: SpriteSheetMetaSource;
    layoutLabel: string;
    totalFrames: number;
    rowMap?: SpriteSheetMeta['rowMap'];
  },
): AnalyzedSpriteSheet {
  const idleRowIdx = options.rowMap?.idle ?? 0;
  const walkRowSpec = options.rowMap?.walk ?? 1;
  const walkRowIndices = Array.isArray(walkRowSpec) ? walkRowSpec : [walkRowSpec];
  const attackRowIdx =
    typeof options.rowMap?.attack === 'number'
      ? options.rowMap.attack
      : options.rowMap?.attack?.front ?? 2;
  const skillRowIdx =
    typeof options.rowMap?.skill === 'number'
      ? options.rowMap.skill
      : options.rowMap?.skill?.front ?? attackRowIdx;
  const hitRowIdx =
    typeof options.rowMap?.hit === 'number'
      ? options.rowMap.hit
      : options.rowMap?.hit?.front ?? 3;
  const deadRowIdx =
    typeof options.rowMap?.dead === 'number'
      ? options.rowMap.dead
      : options.rowMap?.dead?.front ?? 4;

  const getRow = (idx: number): SpriteFrameBox[] =>
    rowSlices[Math.max(0, Math.min(rowSlices.length - 1, idx))] ?? rowSlices[0];

  const idleRow = getRow(idleRowIdx);
  const atkRow = getRow(attackRowIdx);
  const sklRow = getRow(skillRowIdx);
  const hitRow = getRow(hitRowIdx);
  const deadRowRaw = getRow(deadRowIdx);
  const deadRow = markFallenFrames(deadRowRaw);

  const mapRowByDir = (row: SpriteFrameBox[]): Partial<Record<CameraDir8, SpriteFrameBox>> => {
    const out: Partial<Record<CameraDir8, SpriteFrameBox>> = {};
    directions.forEach((d, idx) => {
      if (row[idx]) out[d] = row[idx];
    });
    return out;
  };

  const idleByDir = mapRowByDir(idleRow);
  const atkByDir = mapRowByDir(atkRow);
  const sklByDir = mapRowByDir(sklRow);
  const hitByDir = mapRowByDir(hitRow);
  const deadByDir = mapRowByDir(deadRow);
  const walkByDirMaps = walkRowIndices.map((rIdx) => mapRowByDir(getRow(rIdx)));

  const fallbackFrame = idleRow[0];
  const pick5 = (
    byDir: Partial<Record<CameraDir8, SpriteFrameBox>>,
    rowFallback: SpriteFrameBox[],
  ): [SpriteFrameBox, SpriteFrameBox, SpriteFrameBox, SpriteFrameBox, SpriteFrameBox] => [
    byDir.S ?? rowFallback[0] ?? fallbackFrame,
    byDir.SW ?? rowFallback[1] ?? fallbackFrame,
    byDir.W ?? rowFallback[2] ?? fallbackFrame,
    byDir.NW ?? rowFallback[3] ?? fallbackFrame,
    byDir.N ?? rowFallback[4] ?? fallbackFrame,
  ];

  const idle5 = pick5(idleByDir, idleRow);
  const atk5 = pick5(atkByDir, atkRow);
  const skl5 = pick5(sklByDir, sklRow);
  const hit5 = pick5(hitByDir, hitRow);
  const dead5 = pick5(deadByDir, deadRow);

  const buildWalkClipForDir = (d: CameraDir8, fallbackIdle: SpriteFrameBox): SpriteFrameBox[] => {
    const frames = walkByDirMaps
      .map((m) => m[d])
      .filter((f): f is SpriteFrameBox => Boolean(f));
    if (frames.length === 0) return [fallbackIdle];
    // Single-pose walk row alternates cleanly [stridePose, standingPose] in the SAME direction (never spins!)
    if (frames.length === 1) return [frames[0], fallbackIdle];
    return frames;
  };

  const walkTuple: [
    SpriteFrameBox[],
    SpriteFrameBox[],
    SpriteFrameBox[],
    SpriteFrameBox[],
    SpriteFrameBox[],
  ] = [
    buildWalkClipForDir('S', idle5[0]),
    buildWalkClipForDir('SW', idle5[1]),
    buildWalkClipForDir('W', idle5[2]),
    buildWalkClipForDir('NW', idle5[3]),
    buildWalkClipForDir('N', idle5[4]),
  ];

  const hasNative8Dirs =
    directions.length >= 8 &&
    Boolean(idleByDir.NE && idleByDir.E && idleByDir.SE);
  const declaredMirrorRight = options.meta
    ? resolveMetaMirrorRight(options.meta)
    : undefined;
  const mirrorRightViaFlipX =
    declaredMirrorRight !== undefined ? declaredMirrorRight : !hasNative8Dirs;

  let dir8Clips: AnalyzedSpriteSheet['dir8Clips'] | undefined;
  if (hasNative8Dirs && !mirrorRightViaFlipX) {
    const idle8: Partial<Record<CameraDir8, SpriteFrameBox[]>> = {};
    const walk8: Partial<Record<CameraDir8, SpriteFrameBox[]>> = {};
    const attack8: Partial<Record<CameraDir8, SpriteFrameBox[]>> = {};
    const skill8: Partial<Record<CameraDir8, SpriteFrameBox[]>> = {};
    const hit8: Partial<Record<CameraDir8, SpriteFrameBox[]>> = {};
    const dead8: Partial<Record<CameraDir8, SpriteFrameBox[]>> = {};
    for (const d of CAMERA_DIR8_ORDER) {
      const iF = idleByDir[d] ?? fallbackFrame;
      idle8[d] = [iF];
      walk8[d] = buildWalkClipForDir(d, iF);
      attack8[d] = [atkByDir[d] ?? iF];
      skill8[d] = [sklByDir[d] ?? atkByDir[d] ?? iF];
      hit8[d] = [hitByDir[d] ?? iF];
      dead8[d] = [deadByDir[d] ?? dead5[1]];
    }
    dir8Clips = {
      idle: idle8,
      walk: walk8,
      attack: attack8,
      skill: skill8,
      hit: hit8,
      dead: dead8,
    };
  }

  const baseHeightPx = options.meta?.baseHeightPx ?? medianHeight(idle5);

  return {
    url,
    mode,
    imgWidth: imgW,
    imgHeight: imgH,
    kind: 'ro_full',
    rowCount: rowSlices.length,
    totalFrames: options.totalFrames,
    baseHeightPx,
    idle: [[idle5[0]], [idle5[1]], [idle5[2]], [idle5[3]], [idle5[4]]],
    walk: walkTuple,
    attackFront: [atk5[1]],
    attackBack: [atk5[3]],
    skillFront: [skl5[1]],
    skillBack: [skl5[3]],
    hitFront: [hit5[1]],
    hitBack: [hit5[3]],
    deadFront: [dead5[1]],
    deadBack: [dead5[3]],
    attackByDir5: [[atk5[0]], [atk5[1]], [atk5[2]], [atk5[3]], [atk5[4]]],
    skillByDir5: [[skl5[0]], [skl5[1]], [skl5[2]], [skl5[3]], [skl5[4]]],
    hitByDir5: [[hit5[0]], [hit5[1]], [hit5[2]], [hit5[3]], [hit5[4]]],
    deadByDir5: [[dead5[0]], [dead5[1]], [dead5[2]], [dead5[3]], [dead5[4]]],
    dir8Clips,
    previewFrame: idle5[0],
    flipHorizontal: options.meta?.flipHorizontal,
    meta: options.meta ?? null,
    metaUrl: options.metaUrl ?? getSpriteMetaUrl(url),
    metaSource: options.metaSource,
    anchors: options.meta?.anchors,
    directionOrder: [...directions],
    mirrorRightViaFlipX,
    detectedLayoutLabel: options.layoutLabel,
  };
}

/**
 * Deterministic 15-frame head strip (`head_strip_15`, rows=1, cols=15) and 15-col multi-row
 * head atlas row builder driven strictly by `*.meta.json` fixed column indices 0..14:
 *   0=S, 1=SW, 2=W, 3=NW, 4=N
 *   5=sit/hurt_S, 6=hitFront, 7=hitBack, 8=sit/hurt_N
 *   9=combat_S, 10=attackFront/skillFront, 11=attackBack/skillBack, 12=combat_N
 *   13=deadFront, 14=deadBack
 * Mirrors SE/E/NE via flipX automatically when `mirrorRightViaFlipX: true`.
 */
function buildHeadStrip15FromGridRow(
  url: string,
  imgW: number,
  imgH: number,
  rawRowCells: Array<SpriteFrameBox | null>,
  totalRowsInFile: number,
  totalColsInFile: number,
  totalFramesInFile: number,
  meta: SpriteSheetMeta,
  metaUrl: string | null,
): AnalyzedSpriteSheet {
  const firstNonNull =
    rawRowCells.find((c): c is SpriteFrameBox => c !== null) ?? {
      x: 0,
      y: 0,
      w: Math.max(1, imgW),
      h: Math.max(1, imgH),
      u0: 0,
      u1: 1,
      vBottom: 0,
      vTop: 1,
      aspect: imgW / Math.max(1, imgH),
      footXNorm: 0.5,
      neckXNorm: 0.5,
      neckYFromBottomNorm: 0.25,
      isFallenPose: false,
    };

  const getCellAt = (slotIdx: number, fallback: SpriteFrameBox = firstNonNull): SpriteFrameBox =>
    rawRowCells[slotIdx] ?? fallback;

  const normalizeSlotIndices = (
    spec: number | number[] | undefined,
    defaultIdx: number,
  ): number[] => {
    if (Array.isArray(spec) && spec.length > 0) {
      return spec.map((n) => Math.max(0, Math.floor(n)));
    }
    if (typeof spec === 'number' && Number.isFinite(spec)) {
      return [Math.max(0, Math.floor(spec))];
    }
    return [defaultIdx];
  };

  const resolveClipByIndices = (
    indices: number[],
    fallback: SpriteFrameBox,
  ): SpriteFrameBox[] => {
    const boxes = indices
      .map((idx) => rawRowCells[idx])
      .filter((b): b is SpriteFrameBox => b !== null && b !== undefined);
    return boxes.length > 0 ? boxes : [fallback];
  };

  const dirOrder: CameraDir8[] =
    resolveMetaDirections(meta)?.slice(0, 5) ?? [...CANONICAL_DIR5_ORDER];
  const mirrorRightViaFlipX = resolveMetaMirrorRight(meta) !== false;

  const resolveDir5Tuple = (
    rawIndices: number[] | undefined,
    fallbackIndices: [number, number, number, number, number],
  ): {
    indices: [number, number, number, number, number];
    frames: [
      SpriteFrameBox,
      SpriteFrameBox,
      SpriteFrameBox,
      SpriteFrameBox,
      SpriteFrameBox,
    ];
  } => {
    const srcIndices: [number, number, number, number, number] = [
      rawIndices?.[0] ?? fallbackIndices[0],
      rawIndices?.[1] ?? fallbackIndices[1],
      rawIndices?.[2] ?? fallbackIndices[2],
      rawIndices?.[3] ?? fallbackIndices[3],
      rawIndices?.[4] ?? fallbackIndices[4],
    ];
    const byDir: Partial<Record<CameraDir8, { idx: number; box: SpriteFrameBox }>> = {};
    dirOrder.forEach((d, pos) => {
      const idx = srcIndices[pos] ?? fallbackIndices[pos];
      byDir[d] = { idx, box: getCellAt(idx) };
    });
    const indices: [number, number, number, number, number] = [
      byDir.S?.idx ?? srcIndices[0],
      byDir.SW?.idx ?? srcIndices[1],
      byDir.W?.idx ?? srcIndices[2],
      byDir.NW?.idx ?? srcIndices[3],
      byDir.N?.idx ?? srcIndices[4],
    ];
    const frames: [
      SpriteFrameBox,
      SpriteFrameBox,
      SpriteFrameBox,
      SpriteFrameBox,
      SpriteFrameBox,
    ] = [
      byDir.S?.box ?? getCellAt(indices[0]),
      byDir.SW?.box ?? getCellAt(indices[1]),
      byDir.W?.box ?? getCellAt(indices[2]),
      byDir.NW?.box ?? getCellAt(indices[3]),
      byDir.N?.box ?? getCellAt(indices[4]),
    ];
    return { indices, frames };
  };

  const slots = meta.slots;
  const idleResolved = resolveDir5Tuple(slots?.idle, [0, 1, 2, 3, 4]);
  const walkResolved = resolveDir5Tuple(slots?.walk, idleResolved.indices);

  const sitHurtSIdx = slots?.sitHurtS ?? 5;
  const hitFrontIndices = normalizeSlotIndices(slots?.hitFront, 6);
  const hitBackIndices = normalizeSlotIndices(slots?.hitBack, 7);
  const sitHurtNIdx = slots?.sitHurtN ?? 8;
  const combatSIdx = slots?.combatS ?? 9;
  const attackFrontIndices = normalizeSlotIndices(slots?.attackFront, 10);
  const attackBackIndices = normalizeSlotIndices(slots?.attackBack, 11);
  const skillFrontIndices = normalizeSlotIndices(
    slots?.skillFront ?? slots?.attackFront,
    10,
  );
  const skillBackIndices = normalizeSlotIndices(
    slots?.skillBack ?? slots?.attackBack,
    11,
  );
  const combatNIdx = slots?.combatN ?? 12;
  const deadFrontIndices = normalizeSlotIndices(slots?.deadFront, 13);
  const deadBackIndices = normalizeSlotIndices(slots?.deadBack, 14);

  const hitFront = resolveClipByIndices(hitFrontIndices, idleResolved.frames[1]);
  const hitBack = resolveClipByIndices(hitBackIndices, idleResolved.frames[3]);
  const attackFront = resolveClipByIndices(attackFrontIndices, idleResolved.frames[1]);
  const attackBack = resolveClipByIndices(attackBackIndices, idleResolved.frames[3]);
  const skillFront = resolveClipByIndices(skillFrontIndices, attackFront[0]);
  const skillBack = resolveClipByIndices(skillBackIndices, attackBack[0]);
  const deadFront = markFallenFrames(
    resolveClipByIndices(deadFrontIndices, idleResolved.frames[1]),
  );
  const deadBack = markFallenFrames(
    resolveClipByIndices(deadBackIndices, deadFront[0]),
  );

  const resolvedSlots: ResolvedHeadStrip15Slots = {
    idle: idleResolved.indices,
    walk: walkResolved.indices,
    sitHurtS: sitHurtSIdx,
    hitFront: hitFrontIndices,
    hitBack: hitBackIndices,
    sitHurtN: sitHurtNIdx,
    combatS: combatSIdx,
    attackFront: attackFrontIndices,
    attackBack: attackBackIndices,
    skillFront: skillFrontIndices,
    skillBack: skillBackIndices,
    combatN: combatNIdx,
    deadFront: deadFrontIndices,
    deadBack: deadBackIndices,
  };

  const baseHeightPx = meta.baseHeightPx ?? medianHeight(idleResolved.frames);
  const isSingleStrip = totalRowsInFile === 1;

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
      [idleResolved.frames[0]],
      [idleResolved.frames[1]],
      [idleResolved.frames[2]],
      [idleResolved.frames[3]],
      [idleResolved.frames[4]],
    ],
    walk: [
      [walkResolved.frames[0]],
      [walkResolved.frames[1]],
      [walkResolved.frames[2]],
      [walkResolved.frames[3]],
      [walkResolved.frames[4]],
    ],
    attackFront,
    attackBack,
    skillFront,
    skillBack,
    hitFront,
    hitBack,
    deadFront,
    deadBack,
    previewFrame: idleResolved.frames[0],
    flipHorizontal: meta.flipHorizontal,
    meta,
    metaUrl,
    metaSource: 'meta_json',
    anchors: meta.anchors,
    directionOrder: [...CANONICAL_DIR5_ORDER],
    mirrorRightViaFlipX,
    headStripSlots: resolvedSlots,
    headExtraPoses: {
      sitHurtS: rawRowCells[sitHurtSIdx] ?? undefined,
      sitHurtN: rawRowCells[sitHurtNIdx] ?? undefined,
      combatS: rawRowCells[combatSIdx] ?? undefined,
      combatN: rawRowCells[combatNIdx] ?? undefined,
    },
    detectedLayoutLabel: isSingleStrip
      ? `Contrato Oficial head_strip_15 1×${totalColsInFile} (meta.json)`
      : `Contrato Oficial Atlas Cabeça ${totalRowsInFile}×${totalColsInFile} (meta.json)`,
  };
}

/**
 * Deterministic `*.meta.json` fixed-grid builder.
 * Supports:
 * - `hero_8row` (official 8-row contract in strict [S, SW, W, NW, N] order)
 * - `directional_grid` (e.g. 5x8 or 5x5 directional body sheet)
 * - `head_strip_15` (official 1x15 deterministic head strip with fixed slots 0..14)
 * - `head_atlas` / `head_grid` (regular head grids with neck/skull-top anchors)
 * - `monster_4row` / `monster_5row` / `monster_paired_fb` / `single`
 */
function buildSheetFromMeta(
  url: string,
  img: HTMLImageElement,
  mode: SpriteSheetMode,
  meta: SpriteSheetMeta,
  metaUrl: string | null,
  rowIndex?: number,
): AnalyzedSpriteSheet | null {
  // PRIORITY MONSTER LABELED CONTRACT: 8-row labeled monster sheet (`monster_8row_labeled`)
  // Variable frame counts per row (e.g. 5/5/6/6/6/6/9/8) + automatic text header stripping.
  if (meta.layout === 'monster_8row_labeled') {
    const fallenThreshold = resolveMetaFallenMin(meta);
    const extracted = extractLabeledMonsterRows(img, {
      stripTextHeaders: meta.stripTextHeaders !== false,
      anchors: meta.anchors,
      fallenAspectThreshold: fallenThreshold,
    });
    if (extracted.rows.length > 0) {
      return buildLabeled8RowMonsterSheetFromRows(
        url,
        extracted.imgW,
        extracted.imgH,
        extracted.rows,
        extracted.rows,
        {
          meta,
          metaUrl,
          metaSource: 'meta_json',
          layoutLabel: `Contrato Oficial Monstro 8 Linhas Rotuladas (meta.json)`,
          flipHorizontal: meta.flipHorizontal,
          processedCanvas: extracted.processedCanvas,
          anchors: meta.anchors,
        },
      );
    }
  }

  const grid = extractFixedGridCells(img, mode, meta);
  if (!grid || grid.totalFrames === 0) return null;

  const { imgW, imgH, cols, rows, cells, rowGroups, totalFrames } = grid;
  const compactRows: SpriteFrameBox[][] = cells.map((row) =>
    row.filter((c): c is SpriteFrameBox => c !== null),
  );
  const nonEmptyRows = compactRows.filter((r) => r.length > 0);
  if (nonEmptyRows.length === 0) return null;

  const fallenThreshold = resolveMetaFallenMin(meta);
  const declaredMode = meta.sheetMode ?? meta.type;
  const declaredDirs = resolveMetaDirections(meta);
  const declaredMirrorRight = resolveMetaMirrorRight(meta);
  const resolvedLayout =
    meta.layout ??
    (mode === 'head' || declaredMode === 'head' || declaredMode === 'head_atlas'
      ? rows === 1 && cols === 15
        ? 'head_strip_15'
        : 'head_atlas'
      : mode === 'monster' || declaredMode === 'monster'
        ? rows >= 5
          ? 'monster_5row'
          : 'monster_4row'
        : rows >= 8
          ? 'hero_8row'
          : rows === 5 && (cols === 5 || cols === 8)
            ? 'directional_grid'
            : 'hero_8row');

  if (resolvedLayout === 'single') {
    const first = nonEmptyRows[0][0];
    return {
      ...buildSingleSheet(url, mode, imgW, imgH, first),
      flipHorizontal: meta.flipHorizontal,
      meta,
      metaUrl,
      metaSource: 'meta_json',
      anchors: meta.anchors,
      detectedLayoutLabel: 'Frame Único (meta.json)',
    };
  }

  // PRIORITY HEAD CONTRACT: Deterministic 15-frame head strip (`head_strip_15`) or 15-col head atlas
  // Runs strictly from fixed grid cells [0..14] BEFORE any island fallback or buildHeadSheetFromRow.
  if (
    resolvedLayout === 'head_strip_15' ||
    ((resolvedLayout === 'head_atlas' || resolvedLayout === 'head_grid' || mode === 'head') &&
      (cols === 15 || Boolean(meta.slots)))
  ) {
    const safeIdx =
      rowIndex !== undefined && rowIndex >= 0
        ? Math.min(cells.length - 1, rowIndex)
        : 0;
    const targetRawRow =
      cells[safeIdx]?.some((c) => c !== null)
        ? cells[safeIdx]
        : cells.find((r) => r.some((c) => c !== null));
    if (targetRawRow) {
      return buildHeadStrip15FromGridRow(
        url,
        imgW,
        imgH,
        targetRawRow,
        rows,
        cols,
        totalFrames,
        meta,
        metaUrl,
      );
    }
  }

  if (resolvedLayout === 'head_atlas' || resolvedLayout === 'head_grid' || mode === 'head') {
    const safeIdx =
      rowIndex !== undefined && rowIndex >= 0
        ? Math.min(compactRows.length - 1, rowIndex)
        : 0;
    const primaryRow =
      compactRows[safeIdx]?.length > 0 ? compactRows[safeIdx] : nonEmptyRows[0];
    const dirOrder: CameraDir8[] =
      declaredDirs ??
      (cols === 8 ? [...CAMERA_DIR8_ORDER] : [...CANONICAL_DIR5_ORDER]);
    return buildHeadSheetFromRow(
      url,
      imgW,
      imgH,
      primaryRow,
      nonEmptyRows.length,
      totalFrames,
      {
        meta,
        metaUrl,
        metaSource: 'meta_json',
        directionOrder: dirOrder,
        layoutLabel: `Grade Regular Cabeça ${cols}×${rows} (meta.json)`,
      },
    );
  }

  if (resolvedLayout === 'directional_grid') {
    const dirOrder: CameraDir8[] =
      declaredDirs ??
      (cols === 8 ? [...CAMERA_DIR8_ORDER] : [...CANONICAL_DIR5_ORDER]);
    return buildDirectionalBodySheet(url, imgW, imgH, mode, compactRows, dirOrder, {
      meta,
      metaUrl,
      metaSource: 'meta_json',
      layoutLabel: `Grade Fixa Direcional ${rows}×${cols} (meta.json)`,
      totalFrames,
      rowMap: meta.rowMap,
    });
  }

  if (resolvedLayout === 'hero_8row') {
    const dirOrder: CameraDir8[] =
      declaredDirs ? declaredDirs.slice(0, 5) : [...CANONICAL_DIR5_ORDER];
    const idleRowIdx = meta.idleRow ?? meta.rowMap?.idle ?? 0;
    const hurtDeadFrontRowIdx = meta.hurtDeadFrontRow ?? meta.rowMap?.hurtFront ?? idleRowIdx;
    const rIdle = compactRows[idleRowIdx] ?? nonEmptyRows[0];

    const idleRangeFrames = meta.clips?.idle
      ? readMetaRange(cells, meta.clips.idle)
      : rIdle.slice(0, 5);
    const idleByDir: Partial<Record<CameraDir8, SpriteFrameBox>> = {};
    dirOrder.forEach((d, idx) => {
      if (idleRangeFrames[idx]) idleByDir[d] = idleRangeFrames[idx];
    });
    const fb0 = idleRangeFrames[0] ?? rIdle[0];
    const idle5: [
      SpriteFrameBox,
      SpriteFrameBox,
      SpriteFrameBox,
      SpriteFrameBox,
      SpriteFrameBox,
    ] = [
      idleByDir.S ?? idleRangeFrames[0] ?? fb0,
      idleByDir.SW ?? idleRangeFrames[1] ?? fb0,
      idleByDir.W ?? idleRangeFrames[2] ?? fb0,
      idleByDir.NW ?? idleRangeFrames[3] ?? fb0,
      idleByDir.N ?? idleRangeFrames[4] ?? fb0,
    ];

    const resolveWalkRowIndices = (): [number, number, number, number, number] => {
      if (meta.walkRows) {
        if (Array.isArray(meta.walkRows)) {
          return [
            meta.walkRows[0] ?? 1,
            meta.walkRows[1] ?? 2,
            meta.walkRows[2] ?? 3,
            meta.walkRows[3] ?? 4,
            meta.walkRows[4] ?? 5,
          ];
        }
        return [
          meta.walkRows.S ?? 1,
          meta.walkRows.SW ?? 2,
          meta.walkRows.W ?? 3,
          meta.walkRows.NW ?? 4,
          meta.walkRows.N ?? 5,
        ];
      }
      if (Array.isArray(meta.rowMap?.walk)) {
        return [
          meta.rowMap.walk[0] ?? 1,
          meta.rowMap.walk[1] ?? 2,
          meta.rowMap.walk[2] ?? 3,
          meta.rowMap.walk[3] ?? 4,
          meta.rowMap.walk[4] ?? 5,
        ];
      }
      return [1, 2, 3, 4, 5];
    };

    const walkRowIndices = resolveWalkRowIndices();
    const hurtDeadBackRowIdx =
      meta.hurtDeadBackRow ?? meta.rowMap?.hurtBack ?? walkRowIndices[0];

    const rawWalkRows = walkRowIndices.map((rIdx, i) => {
      if (meta.clips?.walk) {
        if (Array.isArray(meta.clips.walk) && meta.clips.walk[i]) {
          const cf = readMetaRange(cells, meta.clips.walk[i]);
          if (cf.length > 0) return cf;
        } else if (!Array.isArray(meta.clips.walk)) {
          const dirKey = CANONICAL_DIR5_ORDER[i];
          const cf = readMetaRange(cells, meta.clips.walk[dirKey]);
          if (cf.length > 0) return cf;
        }
      }
      return compactRows[rIdx] ?? [idle5[i]];
    });

    const walkLengths2to5 = [
      rawWalkRows[1]?.length ?? 0,
      rawWalkRows[2]?.length ?? 0,
      rawWalkRows[3]?.length ?? 0,
      rawWalkRows[4]?.length ?? 0,
    ]
      .filter((n) => n > 0)
      .sort((a, b) => a - b);
    const typicalWalkCount =
      walkLengths2to5.length > 0
        ? walkLengths2to5[Math.floor(walkLengths2to5.length / 2)]
        : 6;

    // Hurt/Dead Front (shared with idleRow by default, or dedicated row if hurtDeadFrontRow !== idleRow)
    const hurtFrontSourceRow = compactRows[hurtDeadFrontRowIdx] ?? [];
    const hurtFrontGroup = meta.clips?.hurtFront
      ? readMetaRange(cells, meta.clips.hurtFront)
      : hurtDeadFrontRowIdx === idleRowIdx
        ? hurtFrontSourceRow.length > 5
          ? hurtFrontSourceRow.slice(5)
          : []
        : hurtFrontSourceRow;

    // Hurt/Dead Back (shared with walkRows.S by default, or dedicated row if hurtDeadBackRow !== walkRows.S)
    let walk0 = rawWalkRows[0] ?? [idle5[0]];
    let hurtBackGroup = meta.clips?.hurtBack
      ? readMetaRange(cells, meta.clips.hurtBack)
      : hurtDeadBackRowIdx !== walkRowIndices[0]
        ? compactRows[hurtDeadBackRowIdx] ?? []
        : [];
    if (
      hurtBackGroup.length === 0 &&
      hurtDeadBackRowIdx === walkRowIndices[0] &&
      !meta.clips?.walk
    ) {
      const r1Groups = rowGroups[hurtDeadBackRowIdx] ?? [];
      if (walk0.length >= typicalWalkCount + 2) {
        const candidateTrail = walk0.slice(typicalWalkCount);
        const lastTrail = candidateTrail[candidateTrail.length - 1];
        if (lastTrail && (lastTrail.isFallenPose || lastTrail.aspect >= fallenThreshold)) {
          hurtBackGroup = candidateTrail;
          walk0 = walk0.slice(0, typicalWalkCount);
        }
      }
      if (hurtBackGroup.length === 0 && r1Groups.length >= 2) {
        const lastGrp = r1Groups[r1Groups.length - 1];
        const lastFrame = lastGrp[lastGrp.length - 1];
        if (lastFrame && (lastFrame.isFallenPose || lastFrame.aspect >= fallenThreshold)) {
          walk0 = r1Groups[0];
          hurtBackGroup = lastGrp;
        }
      }
    }

    const hitFront =
      hurtFrontGroup.length >= 4
        ? [hurtFrontGroup[1], hurtFrontGroup[2]]
        : hurtFrontGroup.length === 3
          ? [hurtFrontGroup[0], hurtFrontGroup[1]]
          : hurtFrontGroup.length >= 1
            ? [hurtFrontGroup[0]]
            : [idle5[1]];
    const deadFrontRaw = meta.clips?.deadFront
      ? readMetaRange(cells, meta.clips.deadFront)
      : hurtFrontGroup.length >= 1
        ? [hurtFrontGroup[hurtFrontGroup.length - 1]]
        : [idle5[1]];
    const deadFront = markFallenFrames(deadFrontRaw);

    const hitBack =
      hurtBackGroup.length >= 4
        ? [hurtBackGroup[1], hurtBackGroup[2]]
        : hurtBackGroup.length === 3
          ? [hurtBackGroup[0], hurtBackGroup[1]]
          : hurtBackGroup.length >= 1
            ? [hurtBackGroup[0]]
            : [idle5[3]];
    const deadBackRaw = meta.clips?.deadBack
      ? readMetaRange(cells, meta.clips.deadBack)
      : hurtBackGroup.length >= 1
        ? [hurtBackGroup[hurtBackGroup.length - 1]]
        : deadFrontRaw;
    const deadBack = markFallenFrames(deadBackRaw);

    const walk1 = rawWalkRows[1]?.length ? rawWalkRows[1] : [idle5[1]];
    const walk2 = rawWalkRows[2]?.length ? rawWalkRows[2] : [idle5[2]];
    const walk3 = rawWalkRows[3]?.length ? rawWalkRows[3] : [idle5[3]];
    const walk4 = rawWalkRows[4]?.length ? rawWalkRows[4] : [idle5[4]];

    const atkFrontRowIdx =
      meta.attackFrontRow ??
      (typeof meta.rowMap?.attack === 'object'
        ? meta.rowMap.attack.front
        : meta.rowMap?.attack) ??
      6;
    const atkBackRowIdx =
      meta.attackBackRow ??
      (typeof meta.rowMap?.attack === 'object' ? meta.rowMap.attack.back : undefined) ??
      7;
    const sklFrontRowIdx =
      meta.skillFrontRow ??
      (typeof meta.rowMap?.skill === 'object'
        ? meta.rowMap.skill.front
        : meta.rowMap?.skill);
    const sklBackRowIdx =
      meta.skillBackRow ??
      (typeof meta.rowMap?.skill === 'object' ? meta.rowMap.skill.back : undefined);

    const rAtkF = compactRows[atkFrontRowIdx] ?? [];
    const rAtkB = compactRows[atkBackRowIdx] ?? [];
    const splitActionRow = (
      row: SpriteFrameBox[],
      groups: SpriteFrameBox[][] | undefined,
      fallback: SpriteFrameBox[],
    ) => {
      if (row.length === 0) return { primary: fallback, secondary: fallback };
      if (groups && groups.length >= 2 && groups[0].length >= 2 && groups[1].length >= 2) {
        return { primary: groups[0], secondary: groups[1] };
      }
      if (row.length >= 8 && row.length % 2 === 0) {
        const half = row.length / 2;
        return { primary: row.slice(0, half), secondary: row.slice(half) };
      }
      return { primary: row, secondary: row };
    };
    const r6Split = splitActionRow(rAtkF, rowGroups[atkFrontRowIdx], walk1.slice(0, 4));
    const r7Split = splitActionRow(rAtkB, rowGroups[atkBackRowIdx], walk3.slice(0, 4));

    const attackFront = meta.clips?.attackFront
      ? readMetaRange(cells, meta.clips.attackFront)
      : r6Split.primary;
    const attackBack = meta.clips?.attackBack
      ? readMetaRange(cells, meta.clips.attackBack)
      : r7Split.primary;
    const skillFront = meta.clips?.skillFront
      ? readMetaRange(cells, meta.clips.skillFront)
      : sklFrontRowIdx !== undefined && compactRows[sklFrontRowIdx]?.length
        ? compactRows[sklFrontRowIdx]
        : r6Split.secondary;
    const skillBack = meta.clips?.skillBack
      ? readMetaRange(cells, meta.clips.skillBack)
      : sklBackRowIdx !== undefined && compactRows[sklBackRowIdx]?.length
        ? compactRows[sklBackRowIdx]
        : r7Split.secondary;

    const baseHeightPx = meta.baseHeightPx ?? medianHeight(idle5);

    return {
      url,
      mode,
      imgWidth: imgW,
      imgHeight: imgH,
      kind: 'ro_full',
      rowCount: rows,
      totalFrames,
      baseHeightPx,
      idle: [[idle5[0]], [idle5[1]], [idle5[2]], [idle5[3]], [idle5[4]]],
      walk: [walk0, walk1, walk2, walk3, walk4],
      attackFront: attackFront.length ? attackFront : walk1.slice(0, 4),
      attackBack: attackBack.length ? attackBack : walk3.slice(0, 4),
      skillFront: skillFront.length ? skillFront : attackFront,
      skillBack: skillBack.length ? skillBack : attackBack,
      hitFront,
      hitBack,
      deadFront,
      deadBack,
      previewFrame: idle5[0],
      flipHorizontal: meta.flipHorizontal,
      meta,
      metaUrl,
      metaSource: 'meta_json',
      anchors: meta.anchors,
      directionOrder: [...CANONICAL_DIR5_ORDER],
      mirrorRightViaFlipX: declaredMirrorRight !== false,
      detectedLayoutLabel: `Contrato Oficial hero_body ${rows} Linhas (meta.json)`,
    };
  }

  // Monster fixed-grid layouts (monster_4row / monster_5row / monster_paired_fb)
  const splitRowHalf = (row: SpriteFrameBox[], fallback: SpriteFrameBox[]) => {
    if (!row || row.length === 0) return { front: fallback, back: fallback };
    if (row.length >= 4 && row.length % 2 === 0) {
      const half = row.length / 2;
      return { front: row.slice(0, half), back: row.slice(half) };
    }
    return { front: row, back: row };
  };

  const idleR = splitRowHalf(compactRows[0] ?? nonEmptyRows[0], nonEmptyRows[0]);
  const walkR = splitRowHalf(compactRows[1] ?? idleR.front, idleR.front);
  const atkR = splitRowHalf(compactRows[2] ?? walkR.front, walkR.front);
  const hitR = splitRowHalf(compactRows[3] ?? [idleR.front[0]], [idleR.front[0]]);
  const deadR =
    compactRows.length >= 5 && compactRows[4].length > 0
      ? splitRowHalf(markFallenFrames(compactRows[4]), markFallenFrames([hitR.front[hitR.front.length - 1]]))
      : {
          front: markFallenFrames([hitR.front[hitR.front.length - 1]]),
          back: markFallenFrames([hitR.back[hitR.back.length - 1]]),
        };

  return {
    url,
    mode,
    imgWidth: imgW,
    imgHeight: imgH,
    kind: 'multi_row',
    rowCount: rows,
    totalFrames,
    baseHeightPx: meta.baseHeightPx ?? medianHeight(idleR.front),
    idle: [idleR.front, idleR.front, idleR.front, idleR.back, idleR.back],
    walk: [walkR.front, walkR.front, walkR.front, walkR.back, walkR.back],
    attackFront: atkR.front,
    attackBack: atkR.back,
    skillFront: atkR.front,
    skillBack: atkR.back,
    hitFront: [hitR.front[0]],
    hitBack: [hitR.back[0]],
    deadFront: deadR.front,
    deadBack: deadR.back,
    previewFrame: idleR.front[0],
    flipHorizontal: meta.flipHorizontal,
    meta,
    metaUrl,
    metaSource: 'meta_json',
    anchors: meta.anchors,
    directionOrder: [...CANONICAL_DIR5_ORDER],
    mirrorRightViaFlipX: declaredMirrorRight !== false,
    detectedLayoutLabel: `Grade Fixa Monstro ${cols}×${rows} (meta.json)`,
  };
}

/**
 * Automatic detector for regular 5×8 or 5×5 directional `hero_body` grids
 * (e.g. `/sprites/heroes/swordsman_male.png` = 2304×1728, 5 rows × 8 compass columns:
 * Idle / Walk / Attack / Hit / Dead × [S, SW, W, NW, N, NE, E, SE]).
 * Prevents falling into the legacy monster fallback that spun Idle continuously across all 8 dirs.
 */
function tryBuildRegularDirectionalHeroSheet(
  url: string,
  imgW: number,
  imgH: number,
  mode: SpriteSheetMode,
  rowFrames: SpriteFrameBox[][],
  totalFrames: number,
  metaUrl: string | null,
): AnalyzedSpriteSheet | null {
  if (mode !== 'body' || rowFrames.length !== 5) return null;
  const cols = rowFrames[0]?.length ?? 0;
  if (cols !== 8 && cols !== 5) return null;
  if (!rowFrames.every((r) => r.length === cols)) return null;

  // Confirm cells align along regular vertical column centers across all 5 rows
  const expectedCellW = imgW / cols;
  const maxDrift = expectedCellW * 0.3;
  for (let c = 0; c < cols; c++) {
    const refCx = rowFrames[0][c].x + rowFrames[0][c].w * 0.5;
    for (let r = 1; r < 5; r++) {
      const cx = rowFrames[r][c].x + rowFrames[r][c].w * 0.5;
      if (Math.abs(cx - refCx) > maxDrift) {
        return null;
      }
    }
  }

  const directions: CameraDir8[] =
    cols === 8 ? [...CAMERA_DIR8_ORDER] : [...CANONICAL_DIR5_ORDER];
  return buildDirectionalBodySheet(url, imgW, imgH, mode, rowFrames, directions, {
    meta: null,
    metaUrl,
    metaSource: 'regular_grid_auto',
    layoutLabel:
      cols === 8
        ? 'Grade Regular Direcional 5×8 [S,SW,W,NW,N,NE,E,SE] (auto)'
        : 'Grade Regular Direcional 5×5 [S,SW,W,NW,N] (auto)',
    totalFrames,
  });
}

/**
 * Automatic detector for the official 8-row `hero_body` regular grid when delivered
 * WITHOUT `*.meta.json` and WITHOUT wide 48px horizontal gaps between Idle and Hurt/Dead.
 * Enforces strict [S, SW, W, NW, N] order without shifting NW/N or triggering legacy bow/mage heuristics.
 */
function tryBuildRegular8RowHeroSheet(
  url: string,
  imgW: number,
  imgH: number,
  mode: SpriteSheetMode,
  rowFrames: SpriteFrameBox[][],
  rowGroups: SpriteFrameBox[][][],
  totalFrames: number,
  metaUrl: string | null,
): AnalyzedSpriteSheet | null {
  if (mode !== 'body' || rowFrames.length !== 8) return null;
  const r0 = rowFrames[0];
  const r1 = rowFrames[1];
  const r2 = rowFrames[2];
  const r3 = rowFrames[3];
  const r4 = rowFrames[4];
  const r5 = rowFrames[5];
  const r6 = rowFrames[6];
  const r7 = rowFrames[7];

  if (!r0 || r0.length < 8) return null;
  if (!r1 || !r2 || !r3 || !r4 || !r5) return null;
  if (r2.length < 4 || r3.length < 4 || r4.length < 4 || r5.length < 4) return null;

  // Reject classic Ragnarok 8-row sheets (e.g. Acolyte Male) that have multiple horizontal
  // pose islands on walk rows 2..5 (walk + right-side cast/attack clips) or classic Row 0/1
  // idle+sit+pickup+hurt blocks (3+ groups or 12+ frames on Row 0). Those must fall through
  // to Priority Three (Legacy RO multi-group slicer) so walk[1..4] only use rowGroups[2..5][0].
  const hasMultiGroupWalkRows = [2, 3, 4, 5].some(
    (idx) => (rowGroups[idx]?.length ?? 0) >= 2,
  );
  const hasClassicRow01Layout =
    r0.length >= 12 ||
    (rowGroups[0]?.length ?? 0) >= 3 ||
    (rowGroups[1]?.length ?? 0) >= 3;
  if (hasMultiGroupWalkRows || hasClassicRow01Layout) return null;

  // Verify Row 0 ends with a fallen/dead pose (w/h >= 1.12)
  const r0Last = r0[r0.length - 1];
  if (!r0Last || (!r0Last.isFallenPose && r0Last.aspect < 1.12)) return null;

  // Strict [S, SW, W, NW, N] Idle on cols 0..4
  const idle5: [
    SpriteFrameBox,
    SpriteFrameBox,
    SpriteFrameBox,
    SpriteFrameBox,
    SpriteFrameBox,
  ] = [r0[0], r0[1], r0[2], r0[3], r0[4]];
  const baseHeightPx = medianHeight(idle5);

  const hurtFrontGroup = r0.slice(5);
  const walkLengths2to5 = [r2.length, r3.length, r4.length, r5.length].sort((a, b) => a - b);
  const walkCount = walkLengths2to5[Math.floor(walkLengths2to5.length / 2)];

  let walk0 = r1;
  let hurtBackGroup: SpriteFrameBox[] = [];
  if (r1.length >= walkCount + 2) {
    const tail = r1.slice(walkCount);
    const tailLast = tail[tail.length - 1];
    if (tailLast && (tailLast.isFallenPose || tailLast.aspect >= 1.12)) {
      walk0 = r1.slice(0, walkCount);
      hurtBackGroup = tail;
    }
  }
  if (hurtBackGroup.length === 0 && (rowGroups[1]?.length ?? 0) >= 2) {
    walk0 = rowGroups[1][0];
    hurtBackGroup = rowGroups[1][rowGroups[1].length - 1];
  }

  const hitFront =
    hurtFrontGroup.length >= 4
      ? [hurtFrontGroup[1], hurtFrontGroup[2]]
      : hurtFrontGroup.length === 3
        ? [hurtFrontGroup[0], hurtFrontGroup[1]]
        : [hurtFrontGroup[0]];
  const deadFront = markFallenFrames([hurtFrontGroup[hurtFrontGroup.length - 1]]);

  const hitBack =
    hurtBackGroup.length >= 4
      ? [hurtBackGroup[1], hurtBackGroup[2]]
      : hurtBackGroup.length === 3
        ? [hurtBackGroup[0], hurtBackGroup[1]]
        : hurtBackGroup.length >= 1
          ? [hurtBackGroup[0]]
          : [idle5[3]];
  const deadBack = markFallenFrames(
    hurtBackGroup.length >= 1
      ? [hurtBackGroup[hurtBackGroup.length - 1]]
      : [hurtFrontGroup[hurtFrontGroup.length - 1]],
  );

  const splitAction = (
    row: SpriteFrameBox[],
    groups: SpriteFrameBox[][] | undefined,
    fallback: SpriteFrameBox[],
  ) => {
    if (groups && groups.length >= 2 && groups[0].length >= 2 && groups[1].length >= 2) {
      return { atk: groups[0], skl: groups[1] };
    }
    if (row.length >= 8 && row.length % 2 === 0) {
      const half = row.length / 2;
      return { atk: row.slice(0, half), skl: row.slice(half) };
    }
    if (row.length > 0) return { atk: row, skl: row };
    return { atk: fallback, skl: fallback };
  };

  const r6Split = splitAction(r6, rowGroups[6], r2.slice(0, 4));
  const r7Split = splitAction(r7, rowGroups[7], r4.slice(0, 4));

  return {
    url,
    mode,
    imgWidth: imgW,
    imgHeight: imgH,
    kind: 'ro_full',
    rowCount: 8,
    totalFrames,
    baseHeightPx,
    idle: [[idle5[0]], [idle5[1]], [idle5[2]], [idle5[3]], [idle5[4]]],
    walk: [walk0, r2, r3, r4, r5],
    attackFront: r6Split.atk,
    attackBack: r7Split.atk,
    skillFront: r6Split.skl,
    skillBack: r7Split.skl,
    hitFront,
    hitBack,
    deadFront,
    deadBack,
    previewFrame: idle5[0],
    meta: null,
    metaUrl,
    metaSource: 'regular_grid_auto',
    directionOrder: [...CANONICAL_DIR5_ORDER],
    mirrorRightViaFlipX: true,
    detectedLayoutLabel: 'Grade Regular Oficial 8 Linhas [S,SW,W,NW,N] (auto)',
  };
}

function sliceImagePixels(
  url: string,
  img: HTMLImageElement,
  mode: SpriteSheetMode,
  rowIndex?: number,
  monsterConfig?: MonsterSheetSlicerConfig,
  meta?: SpriteSheetMeta | null,
  metaUrl?: string | null,
): AnalyzedSpriteSheet {
  // 1. PRIORITY ONE: Explicit `*.meta.json` sidecar (fixed grid & explicit anchors)
  if (meta && !monsterConfig) {
    const metaSheet = buildSheetFromMeta(url, img, mode, meta, metaUrl ?? null, rowIndex);
    if (metaSheet) return metaSheet;
  }

  // Smart Spriters Resource / RO monster sheet auto-slicer with full override support
  if (mode === 'monster') {
    const mSheet = buildSmartMonsterSheet(url, img, monsterConfig);
    return {
      ...mSheet,
      meta: meta ?? null,
      metaUrl: metaUrl ?? getSpriteMetaUrl(url),
      metaSource: mSheet.metaSource ?? 'monster_heuristic',
    };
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
          if (boxSheet) {
            return {
              ...boxSheet,
              meta: null,
              metaUrl: metaUrl ?? getSpriteMetaUrl(url),
              metaSource: 'ro_full_heuristic',
              directionOrder: [...CANONICAL_DIR5_ORDER],
              mirrorRightViaFlipX: true,
              detectedLayoutLabel: 'RO Box-Divided 10 Linhas [S,SW,W,NW,N]',
            };
          }
        }
      } catch {
        // Fall through to standard row slicer
      }
    }
  }

  const { imgW, imgH, fullBox, rowFrames, rowGroups, totalFrames } =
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
      { meta: null, metaUrl: metaUrl ?? getSpriteMetaUrl(url) },
    );
  }

  // 2. PRIORITY TWO: Regular fixed-grid auto-detectors (BEFORE legacy RO island heuristics!)
  // 2A. Regular 5×8 or 5×5 directional hero_body grid (e.g. /sprites/heroes/swordsman_male.png)
  const directionalGridSheet = tryBuildRegularDirectionalHeroSheet(
    url,
    imgW,
    imgH,
    mode,
    rowFrames,
    totalFrames,
    metaUrl ?? getSpriteMetaUrl(url),
  );
  if (directionalGridSheet) {
    return directionalGridSheet;
  }

  // 2B. Regular 8-row official hero_body contract (even without wide 48px gaps)
  const regular8RowSheet = tryBuildRegular8RowHeroSheet(
    url,
    imgW,
    imgH,
    mode,
    rowFrames,
    rowGroups,
    totalFrames,
    metaUrl ?? getSpriteMetaUrl(url),
  );
  if (regular8RowSheet) {
    return regular8RowSheet;
  }

  // 3. PRIORITY THREE (Legacy Fallback): FULL RAGNAROK 10-ROW CHARACTER SHEET DETECTION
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
        ? markFallenFrames([hurtFrontGroup[hurtFrontGroup.length - 1]])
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
        ? markFallenFrames([hurtBackGroup[hurtBackGroup.length - 1]])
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
      meta: null,
      metaUrl: metaUrl ?? getSpriteMetaUrl(url),
      metaSource: 'ro_full_heuristic',
      directionOrder: [...CANONICAL_DIR5_ORDER],
      mirrorRightViaFlipX: true,
      detectedLayoutLabel: `RO Legado ${rowFrames.length} Linhas [S,SW,W,NW,N]`,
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
    meta: null,
    metaUrl: metaUrl ?? getSpriteMetaUrl(url),
    metaSource: 'monster_heuristic',
    directionOrder: [...CANONICAL_DIR5_ORDER],
    mirrorRightViaFlipX: true,
    detectedLayoutLabel: `Multi-linha Genérico ${rowFrames.length} Linhas`,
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
    meta: null,
    metaUrl: getSpriteMetaUrl(url),
    metaSource: 'single',
    directionOrder: [...CANONICAL_DIR5_ORDER],
    mirrorRightViaFlipX: true,
    detectedLayoutLabel: 'Frame Único',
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
const metaCache = new Map<string, SpriteSheetMeta | null>();
const metaPendingCache = new Map<string, Promise<SpriteSheetMeta | null>>();
const loggedDiagnosticKeys = new Set<string>();
const headAtlasRowsCache = new Map<string, AnalyzedSpriteSheet[]>();
const headAtlasPendingCache = new Map<string, Promise<AnalyzedSpriteSheet[]>>();
const monsterSlicerOverrides = new Map<string, MonsterSheetSlicerConfig>();
const frameFlipsOverrides = new Map<string, SpriteFrameFlips>();

function makeSheetCacheKey(
  url: string,
  mode: SpriteSheetMode,
  rowIndex?: number,
): string {
  return mode === 'head' && rowIndex !== undefined
    ? `${mode}|${url}#row=${rowIndex}`
    : `${mode}|${url}`;
}

export function setFrameFlipsForSheet(
  url: string,
  mode: SpriteSheetMode,
  rowIndex: number | undefined,
  flips: SpriteFrameFlips | null,
): void {
  if (!url) return;
  const key = makeSheetCacheKey(url, mode, rowIndex);
  if (!flips || Object.keys(flips).length === 0) {
    frameFlipsOverrides.delete(key);
    return;
  }
  frameFlipsOverrides.set(key, flips);
}

export function getFrameFlipsForSheet(
  url: string,
  mode: SpriteSheetMode,
  rowIndex?: number,
): SpriteFrameFlips | undefined {
  if (!url) return undefined;
  return frameFlipsOverrides.get(makeSheetCacheKey(url, mode, rowIndex));
}

export function clearAnalyzedCacheForUrl(url: string): void {
  analyzedCache.delete(makeSheetCacheKey(url, 'monster'));
  pendingCache.delete(makeSheetCacheKey(url, 'monster'));
  analyzedCache.delete(makeSheetCacheKey(url, 'body'));
  pendingCache.delete(makeSheetCacheKey(url, 'body'));
  analyzedCache.delete(makeSheetCacheKey(url, 'head'));
  pendingCache.delete(makeSheetCacheKey(url, 'head'));
  headAtlasRowsCache.delete(url);
  headAtlasPendingCache.delete(url);
  const metaUrl = getSpriteMetaUrl(url);
  if (metaUrl) {
    metaCache.delete(metaUrl);
    metaPendingCache.delete(metaUrl);
  }
  for (const k of Array.from(loggedDiagnosticKeys)) {
    if (k.includes(url)) loggedDiagnosticKeys.delete(k);
  }
}

/**
 * Loads the optional `*.meta.json` sidecar for a sprite URL (cached for both hit & 404).
 * Rejects SPA HTML fallbacks by verifying JSON content-type.
 */
export function fetchSpriteSheetMeta(imageUrl: string): Promise<{
  metaUrl: string | null;
  meta: SpriteSheetMeta | null;
}> {
  const metaUrl = getSpriteMetaUrl(imageUrl);
  if (!metaUrl) {
    return Promise.resolve({ metaUrl: null, meta: null });
  }
  if (metaCache.has(metaUrl)) {
    return Promise.resolve({ metaUrl, meta: metaCache.get(metaUrl) ?? null });
  }
  const existingPending = metaPendingCache.get(metaUrl);
  if (existingPending) {
    return existingPending.then((meta) => ({ metaUrl, meta }));
  }

  const req = (async (): Promise<SpriteSheetMeta | null> => {
    try {
      if (typeof fetch !== 'function') return null;
      const res = await fetch(metaUrl, { cache: 'no-cache' });
      if (!res.ok) return null;
      const contentType = res.headers.get('content-type') ?? '';
      if (!contentType.toLowerCase().includes('json')) {
        return null;
      }
      const parsed: unknown = await res.json();
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        return null;
      }
      return parsed as SpriteSheetMeta;
    } catch {
      return null;
    }
  })().then((meta) => {
    metaPendingCache.delete(metaUrl);
    metaCache.set(metaUrl, meta);
    return meta;
  });

  metaPendingCache.set(metaUrl, req);
  return req.then((meta) => ({ metaUrl, meta }));
}

export function buildSpriteSheetDiagnosticReport(
  sheet: AnalyzedSpriteSheet,
): SpriteSheetDiagnosticReport {
  const deadFrontLast = sheet.deadFront[sheet.deadFront.length - 1];
  const deadBackLast = sheet.deadBack[sheet.deadBack.length - 1];
  const frontAspect = Number((deadFrontLast?.aspect ?? 0).toFixed(2));
  const backAspect = Number((deadBackLast?.aspect ?? 0).toFixed(2));
  const pf = sheet.previewFrame;
  return {
    url: sheet.url,
    metaUrl: sheet.metaUrl ?? getSpriteMetaUrl(sheet.url),
    metaFound: Boolean(sheet.meta),
    source: sheet.metaSource ?? 'ro_full_heuristic',
    layout: sheet.detectedLayoutLabel ?? sheet.kind,
    kind: sheet.kind,
    dimensions: `${sheet.imgWidth}x${sheet.imgHeight}`,
    rowCount: sheet.rowCount,
    totalFrames: sheet.totalFrames,
    directionOrder: sheet.directionOrder ?? [...CANONICAL_DIR5_ORDER],
    mirrorRightViaFlipX: sheet.mirrorRightViaFlipX ?? true,
    idleFramesPerDir: {
      S: sheet.idle[0].length,
      SW: sheet.idle[1].length,
      W: sheet.idle[2].length,
      NW: sheet.idle[3].length,
      N: sheet.idle[4].length,
    },
    walkFramesPerDir: {
      S: sheet.walk[0].length,
      SW: sheet.walk[1].length,
      W: sheet.walk[2].length,
      NW: sheet.walk[3].length,
      N: sheet.walk[4].length,
    },
    attackClipSummary: sheet.dir8Clips?.attack
      ? '8 dirs nativas (1f/dir)'
      : sheet.attackByDir5
        ? '5 dirs [S,SW,W,NW,N]'
        : `front=${sheet.attackFront.length}f, back=${sheet.attackBack.length}f`,
    hitClipSummary: sheet.dir8Clips?.hit
      ? '8 dirs nativas (1f/dir)'
      : sheet.hitByDir5
        ? '5 dirs [S,SW,W,NW,N]'
        : `front=${sheet.hitFront.length}f, back=${sheet.hitBack.length}f`,
    deadClipSummary: sheet.dir8Clips?.dead
      ? '8 dirs nativas (isFallenPose=true)'
      : sheet.deadByDir5
        ? '5 dirs [S,SW,W,NW,N] (isFallenPose=true)'
        : `front=${sheet.deadFront.length}f, back=${sheet.deadBack.length}f`,
    deadAspectRatios: {
      front: frontAspect,
      back: backAspect,
      passesFallenRule_1_12: frontAspect >= 1.12 && backAspect >= 1.12,
    },
    baseHeightPx: Math.round(sheet.baseHeightPx),
    anchors: {
      footXNorm: Number(pf.footXNorm.toFixed(3)),
      neckXNorm: Number(pf.neckXNorm.toFixed(3)),
      neckYFromBottomNorm: Number(pf.neckYFromBottomNorm.toFixed(3)),
      overrides: sheet.anchors ?? null,
      ...(sheet.mode === 'head'
        ? {
            bypassLegacy2xCompensation:
              sheet.metaSource === 'meta_json' ||
              typeof sheet.anchors?.headScale === 'number' ||
              typeof sheet.anchors?.skullTopRatio === 'number',
          }
        : {}),
    },
    ...(sheet.headStripSlots ? { headStripSlots: sheet.headStripSlots } : {}),
  };
}

function logSpriteSheetDiagnosticsIfRelevant(sheet: AnalyzedSpriteSheet): void {
  const isTargetSprite =
    sheet.url.includes('heroes/swordsman_male.png') ||
    sheet.url.includes('heads/male_01.png') ||
    sheet.url.includes('THIEFBUG_5ffdaaca.png') ||
    sheet.url.includes('RODA_FROG_82c7de38.png') ||
    sheet.url.includes('GOLDEN_THIEFBUG_f4d76509.png') ||
    sheet.url.includes('besouro_ladrao') ||
    sheet.url.includes('sapo_rodda') ||
    sheet.url.includes('/sprites/') ||
    sheet.metaSource === 'meta_json' ||
    sheet.metaSource === 'regular_grid_auto';
  if (!isTargetSprite) return;

  const diagKey = `${sheet.mode}|${sheet.url}`;
  if (loggedDiagnosticKeys.has(diagKey)) return;
  loggedDiagnosticKeys.add(diagKey);

  const report = buildSpriteSheetDiagnosticReport(sheet);
  console.info(`[SpriteSheetDiagnostic] ${sheet.url}`, report);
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
  if (isDefaultCfg) {
    const { meta, metaUrl } = await fetchSpriteSheetMeta(baseUrl);
    if (meta) {
      const metaSheet = buildSheetFromMeta(url, img, 'monster', meta, metaUrl);
      if (metaSheet) return metaSheet;
    }
  }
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

  const promise = Promise.all([loadImageCached(url), fetchSpriteSheetMeta(url)]).then(
    ([img, { meta, metaUrl }]) => {
      headAtlasPendingCache.delete(url);
      if (!img) return [];

      let sheets: AnalyzedSpriteSheet[] = [];

      // 1. PRIORITY ONE: Explicit `*.meta.json` fixed regular grid BEFORE any island fallback or buildHeadSheetFromRow
      if (meta) {
        const grid = extractFixedGridCells(img, 'head', meta);
        if (grid && grid.totalFrames > 0) {
          const isDeterministic15Strip =
            meta.layout === 'head_strip_15' ||
            grid.cols === 15 ||
            Boolean(meta.slots);
          if (isDeterministic15Strip) {
            const firstPopulatedRow = grid.cells.find((r) => r.some((c) => c !== null));
            if (firstPopulatedRow) {
              sheets = grid.cells.map((rawRow) =>
                buildHeadStrip15FromGridRow(
                  url,
                  grid.imgW,
                  grid.imgH,
                  rawRow.some((c) => c !== null) ? rawRow : firstPopulatedRow,
                  grid.rows,
                  grid.cols,
                  grid.totalFrames,
                  meta,
                  metaUrl,
                ),
              );
            }
          } else {
            const dirOrder: CameraDir8[] =
              resolveMetaDirections(meta) ??
              (grid.cols === 8 ? [...CAMERA_DIR8_ORDER] : [...CANONICAL_DIR5_ORDER]);
            const nonEmptyRows = grid.cells
              .map((r) => r.filter((c): c is SpriteFrameBox => c !== null))
              .filter((r) => r.length > 0);
            sheets = nonEmptyRows.map((row) =>
              buildHeadSheetFromRow(
                url,
                grid.imgW,
                grid.imgH,
                row,
                nonEmptyRows.length,
                grid.totalFrames,
                {
                  meta,
                  metaUrl,
                  metaSource: 'meta_json',
                  directionOrder: dirOrder,
                  layoutLabel: `Atlas Regular Cabeça ${grid.cols}×${grid.rows} (meta.json)`,
                },
              ),
            );
          }
        }
      }

      // 2. Fallback to row extraction (preserving strict [S, SW, W, NW, N] order)
      if (sheets.length === 0) {
        const { imgW, imgH, fullBox, rowFrames, totalFrames } =
          extractRawRowsFromImage(img, 'head');

        sheets =
          rowFrames.length === 0
            ? [buildSingleSheet(url, 'head', imgW, imgH, fullBox)]
            : rowFrames.map((row) =>
                buildHeadSheetFromRow(
                  url,
                  imgW,
                  imgH,
                  row,
                  rowFrames.length,
                  totalFrames,
                  { meta: null, metaUrl },
                ),
              );
      }

      headAtlasRowsCache.set(url, sheets);
      sheets.forEach((sheet, idx) => {
        sheet.atlasRowIndex = idx;
        analyzedCache.set(makeSheetCacheKey(url, 'head', idx), sheet);
      });
      if (sheets[0]) {
        analyzedCache.set(makeSheetCacheKey(url, 'head'), sheets[0]);
        logSpriteSheetDiagnosticsIfRelevant(sheets[0]);
      }
      return sheets;
    },
  );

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
  const promise = Promise.all([
    loadImageCached(baseUrl),
    fetchSpriteSheetMeta(baseUrl),
  ]).then(([img, { meta, metaUrl }]) => {
    pendingCache.delete(cacheKey);
    if (!img) return null;
    const sheet = sliceImagePixels(
      url,
      img,
      mode,
      rowIndex,
      customMonsterConfig,
      meta,
      metaUrl,
    );
    analyzedCache.set(cacheKey, sheet);
    logSpriteSheetDiagnosticsIfRelevant(sheet);
    return sheet;
  });

  pendingCache.set(cacheKey, promise);
  return promise;
}
