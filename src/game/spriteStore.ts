import { useEffect, useMemo, useState } from 'react';
import {
  FEMALE_HEAD_STYLES,
  getFullSpriteCatalog,
  getHeroBodySpriteKey,
  getHeroHeadSpriteKey,
  getHeroPortraitKey,
  getSpriteCatalogEntry,
  MALE_HEAD_STYLES,
  matchFilenameToSpriteEntry,
  pickDeterministicHeroHeadId,
  SpriteCatalogEntry,
} from './spriteCatalog';
import {
  CAMERA_DIR8_ORDER,
  CameraDir8,
  DEFAULT_MONSTER_SLICER_CONFIG,
  getCachedHeadAtlasRowCount,
  isFrameFlippedInMap,
  MonsterFrontBackMode,
  MonsterSheetSlicerConfig,
  MonsterSlicerPreset,
  setFrameFlipsForSheet,
  setMonsterSlicerConfigForUrl,
  SpriteAnimState,
  SpriteFrameFlips,
  SpriteSheetMode,
} from './spriteSheetAnalyzer';
import { HeroGender, ProfessionId } from './types';

export type ArenaRenderMode = 'billboard_25d' | 'models_3d';
export type SpriteSmoothingMode = 'pixelated' | 'smooth';
export type SpriteAnimSpeed = 0.25 | 0.5 | 0.75 | 1 | 1.5 | 2;
export const SPRITE_ANIM_SPEED_OPTIONS: readonly SpriteAnimSpeed[] = [
  0.25, 0.5, 0.75, 1, 1.5, 2,
];
export type SpriteResolutionSource = 'local' | 'public' | 'builtin' | 'missing';

export interface ResolvedSprite {
  url: string | null;
  source: SpriteResolutionSource;
  /** Row index inside a multi-row head atlas (undefined for single-row / single-frame sprites) */
  atlasRow?: number;
}

export interface HeadAnchorOffset {
  /** Horizontal screen-space offset in normalized standing-body-height units (+ = right, - = left) */
  x: number;
  /** Vertical offset in normalized standing-body-height units (+ = up, - = down) */
  y: number;
  /** Relative head scale multiplier (default 1.0) */
  scale: number;
}

export type HeadDirectionOffsets = Partial<Record<CameraDir8, HeadAnchorOffset>>;
export type HeadAnimationOffsets = Partial<Record<SpriteAnimState, HeadDirectionOffsets>>;

export interface ResolvedHeroSpriteLayers {
  bodyUrl: string | null;
  bodySource: SpriteResolutionSource;
  bodyKey: string;
  headUrl: string | null;
  headKey: string | null;
  headAtlasRow?: number;
  portraitUrl: string | null;
  headOffset: HeadAnchorOffset;
  headOffsetsByAnim: HeadAnimationOffsets;
}

export const DEFAULT_HEAD_OFFSET: HeadAnchorOffset = { x: 0, y: 0, scale: 1 };
export const DEFAULT_FEMALE_HEAD_OFFSET: HeadAnchorOffset = {
  x: 0,
  y: 0,
  scale: 1.25,
};

export function getDefaultHeadOffsetForKey(
  headKey?: string | null,
): HeadAnchorOffset {
  if (headKey && headKey.startsWith('hero_head:female_')) {
    return DEFAULT_FEMALE_HEAD_OFFSET;
  }
  return DEFAULT_HEAD_OFFSET;
}

export function resolveHeadOffsetForAnim(
  offsetsByAnim: HeadAnimationOffsets | undefined,
  anim: SpriteAnimState,
  dir8: CameraDir8 = 'S',
  fallback: HeadAnchorOffset = DEFAULT_HEAD_OFFSET,
): HeadAnchorOffset {
  if (!offsetsByAnim) return fallback;
  return offsetsByAnim[anim]?.[dir8] ?? offsetsByAnim.idle?.[dir8] ?? fallback;
}

const IDB_NAME = 'bastion_sprites_v1';
const IDB_STORE = 'local_sprites';
const PREFS_STORAGE_KEY = 'bastion_visual_prefs_v1';
const PUBLIC_CACHE_STORAGE_KEY = 'bastion_public_sprites_cache_v1';
const HEAD_OFFSETS_LEGACY_V1_KEY = 'bastion_head_offsets_v1';
const HEAD_OFFSETS_LEGACY_V2_KEY = 'bastion_head_offsets_v2';
const HEAD_OFFSETS_STORAGE_KEY = 'bastion_head_offsets_v3';
const HEAD_M2_REPLICATE_FLAG_KEY = 'bastion_head_m2_replicate_v1';
const HEAD_FEMALE_SCALE_125_FLAG_KEY = 'bastion_head_female_scale_125_v1';
const MONSTER_SLICER_STORAGE_KEY = 'bastion_monster_slicer_v1';
const FRAME_FLIPS_STORAGE_KEY = 'bastion_sprite_frame_flips_v1';
const THARA_BUILTIN_MIGRATION_KEY = 'bastion_thara_builtin_v1';
const THIEF_BUG_BUILTIN_MIGRATION_KEY = 'bastion_thief_bug_builtin_v2';
const RODA_FROG_GTB_BUILTIN_MIGRATION_KEY = 'bastion_roda_gtb_builtin_v1';

const VALID_ANIM_STATES: ReadonlyArray<SpriteAnimState> = [
  'idle',
  'walk',
  'attack',
  'skill',
  'hit',
  'dead',
];

const FLIPPED_DIRS = new Set<CameraDir8>(['NE', 'E', 'SE']);

function sanitizeHeadOffset(raw: Partial<HeadAnchorOffset> | undefined): HeadAnchorOffset {
  const x = typeof raw?.x === 'number' && Number.isFinite(raw.x) ? raw.x : 0;
  const y = typeof raw?.y === 'number' && Number.isFinite(raw.y) ? raw.y : 0;
  const scale = typeof raw?.scale === 'number' && Number.isFinite(raw.scale) ? raw.scale : 1;
  return {
    x: Math.round(Math.max(-0.4, Math.min(0.4, x)) * 1000) / 1000,
    y: Math.round(Math.max(-0.4, Math.min(0.4, y)) * 1000) / 1000,
    scale: Math.round(Math.max(0.5, Math.min(1.8, scale)) * 1000) / 1000,
  };
}

function expandLegacyOffsetToAllDirs(
  offset: HeadAnchorOffset,
  sourceFlipped = false,
): HeadDirectionOffsets {
  const clean = sanitizeHeadOffset(offset);
  const dirs: HeadDirectionOffsets = {};
  for (const d of CAMERA_DIR8_ORDER) {
    const isFlipped = FLIPPED_DIRS.has(d);
    const shouldMirrorX =
      d !== 'S' && d !== 'N' && isFlipped !== sourceFlipped;
    dirs[d] = {
      x: shouldMirrorX ? -clean.x : clean.x,
      y: clean.y,
      scale: clean.scale,
    };
  }
  return dirs;
}

interface VisualPrefs {
  arenaRenderMode: ArenaRenderMode;
  spriteSmoothing: SpriteSmoothingMode;
  spriteAnimSpeed: SpriteAnimSpeed;
}

function sanitizeHeadOffsetsMap(
  raw: Record<string, unknown> | undefined | null,
): Record<string, HeadAnimationOffsets> {
  if (!raw || typeof raw !== 'object') return {};
  const clean: Record<string, HeadAnimationOffsets> = {};
  for (const [headKey, animMap] of Object.entries(raw)) {
    if (!animMap || typeof animMap !== 'object') continue;
    const animEntry: HeadAnimationOffsets = {};
    for (const st of VALID_ANIM_STATES) {
      const dirMap = (animMap as HeadAnimationOffsets)[st];
      if (!dirMap || typeof dirMap !== 'object') continue;
      const cleanDirs: HeadDirectionOffsets = {};
      for (const d of CAMERA_DIR8_ORDER) {
        if (dirMap[d]) {
          cleanDirs[d] = sanitizeHeadOffset(dirMap[d]);
        }
      }
      if (Object.keys(cleanDirs).length > 0) {
        animEntry[st] = cleanDirs;
      }
    }
    if (Object.keys(animEntry).length > 0) {
      clean[headKey] = animEntry;
    }
  }
  return clean;
}

export function sanitizeSpriteFrameFlips(raw: unknown): SpriteFrameFlips {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const clean: SpriteFrameFlips = {};
  for (const st of VALID_ANIM_STATES) {
    const dirMap = (raw as Record<string, unknown>)[st];
    if (!dirMap || typeof dirMap !== 'object' || Array.isArray(dirMap)) continue;
    const cleanDirs: Partial<Record<CameraDir8, number[]>> = {};
    for (const d of CAMERA_DIR8_ORDER) {
      const indices = (dirMap as Record<string, unknown>)[d];
      if (!Array.isArray(indices)) continue;
      const uniq = new Set<number>();
      for (const idx of indices) {
        if (typeof idx === 'number' && Number.isInteger(idx) && idx >= 0 && idx <= 64) {
          uniq.add(idx);
        }
      }
      if (uniq.size > 0) {
        cleanDirs[d] = Array.from(uniq).sort((a, b) => a - b);
      }
    }
    if (Object.keys(cleanDirs).length > 0) {
      clean[st] = cleanDirs;
    }
  }
  return clean;
}

function sanitizeFrameFlipsMap(
  raw: unknown,
  preserveEmptyEntries = false,
): Record<string, SpriteFrameFlips> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const clean: Record<string, SpriteFrameFlips> = {};
  for (const [spriteKey, flips] of Object.entries(raw as Record<string, unknown>)) {
    if (!spriteKey || spriteKey === '__proto__' || spriteKey === 'constructor' || spriteKey === 'prototype') {
      continue;
    }
    if (!flips || typeof flips !== 'object' || Array.isArray(flips)) continue;
    const sanitized = sanitizeSpriteFrameFlips(flips);
    if (preserveEmptyEntries || Object.keys(sanitized).length > 0) {
      clean[spriteKey] = sanitized;
    }
  }
  return clean;
}

function loadFrameFlips(): Record<string, SpriteFrameFlips> {
  try {
    const raw = localStorage.getItem(FRAME_FLIPS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    return sanitizeFrameFlipsMap(parsed, true);
  } catch {
    return {};
  }
}

function saveFrameFlips(map: Record<string, SpriteFrameFlips>): void {
  try {
    if (Object.keys(map).length === 0) {
      localStorage.removeItem(FRAME_FLIPS_STORAGE_KEY);
    } else {
      localStorage.setItem(FRAME_FLIPS_STORAGE_KEY, JSON.stringify(map));
    }
  } catch {
    // ignore storage quota errors
  }
}

function areSpriteFrameFlipsEqual(
  a: SpriteFrameFlips | undefined,
  b: SpriteFrameFlips | undefined,
): boolean {
  return JSON.stringify(a ?? {}) === JSON.stringify(b ?? {});
}

function estimateBase64DataUrlBytes(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx < 0) return dataUrl.length;
  const b64Len = dataUrl.length - commaIdx - 1;
  return Math.max(0, Math.floor((b64Len * 3) / 4));
}

function loadHeadOffsets(): Record<string, HeadAnimationOffsets> {
  try {
    const rawV3 = localStorage.getItem(HEAD_OFFSETS_STORAGE_KEY);
    if (rawV3) {
      const parsed = JSON.parse(rawV3) as Record<string, unknown>;
      if (parsed && typeof parsed === 'object') {
        const clean = sanitizeHeadOffsetsMap(parsed);
        return applyOneTimeFemaleScale125(applyOneTimeMaleM2Replication(clean));
      }
    }
    // One-time migration from v2 (per-anim flat offset -> all 8 dirs per anim)
    const rawV2 = localStorage.getItem(HEAD_OFFSETS_LEGACY_V2_KEY);
    if (rawV2) {
      const parsedV2 = JSON.parse(rawV2) as Record<
        string,
        Partial<Record<SpriteAnimState, HeadAnchorOffset>>
      >;
      if (parsedV2 && typeof parsedV2 === 'object') {
        const migrated: Record<string, HeadAnimationOffsets> = {};
        for (const [headKey, animMap] of Object.entries(parsedV2)) {
          if (!animMap || typeof animMap !== 'object') continue;
          const entry: HeadAnimationOffsets = {};
          for (const st of VALID_ANIM_STATES) {
            if (animMap[st]) {
              entry[st] = expandLegacyOffsetToAllDirs(animMap[st]!, false);
            }
          }
          if (Object.keys(entry).length > 0) {
            migrated[headKey] = entry;
          }
        }
        if (Object.keys(migrated).length > 0) {
          saveHeadOffsets(migrated);
        }
        return applyOneTimeFemaleScale125(applyOneTimeMaleM2Replication(migrated));
      }
    }
    // One-time migration from v1 (flat headKey or bodyKey|headKey -> idle slot across all 8 dirs)
    const rawV1 = localStorage.getItem(HEAD_OFFSETS_LEGACY_V1_KEY);
    if (rawV1) {
      const parsedV1 = JSON.parse(rawV1) as Record<string, HeadAnchorOffset>;
      if (parsedV1 && typeof parsedV1 === 'object') {
        const migrated: Record<string, HeadAnimationOffsets> = {};
        for (const [key, offset] of Object.entries(parsedV1)) {
          if (!offset || typeof offset !== 'object') continue;
          const headKey = key.includes('|') ? key.split('|')[1] : key;
          if (!headKey) continue;
          migrated[headKey] = {
            ...(migrated[headKey] ?? {}),
            idle: expandLegacyOffsetToAllDirs(offset, false),
          };
        }
        if (Object.keys(migrated).length > 0) {
          saveHeadOffsets(migrated);
        }
        return applyOneTimeFemaleScale125(applyOneTimeMaleM2Replication(migrated));
      }
    }
  } catch {
    // ignore
  }
  return {};
}

function countSavedHeadPresets(animMap?: HeadAnimationOffsets): number {
  if (!animMap) return 0;
  let total = 0;
  for (const st of VALID_ANIM_STATES) {
    const dirs = animMap[st];
    if (dirs) {
      total += Object.keys(dirs).length;
    }
  }
  return total;
}

function cloneHeadAnimationOffsets(
  source: HeadAnimationOffsets,
): HeadAnimationOffsets {
  const copy: HeadAnimationOffsets = {};
  for (const st of VALID_ANIM_STATES) {
    const srcDirs = source[st];
    if (!srcDirs) continue;
    const dstDirs: HeadDirectionOffsets = {};
    for (const d of CAMERA_DIR8_ORDER) {
      if (srcDirs[d]) {
        dstDirs[d] = { ...srcDirs[d]! };
      }
    }
    if (Object.keys(dstDirs).length > 0) {
      copy[st] = dstDirs;
    }
  }
  return copy;
}

/**
 * One-time browser migration: deep-copies all Cabeça M2 (male_02) saved presets
 * into every male head (M1-M19) that currently has 0/48 saved presets, leaving
 * already-configured heads untouched.
 */
function applyOneTimeMaleM2Replication(
  map: Record<string, HeadAnimationOffsets>,
): Record<string, HeadAnimationOffsets> {
  try {
    if (localStorage.getItem(HEAD_M2_REPLICATE_FLAG_KEY) === 'done') {
      return map;
    }
    const m2Key = getHeroHeadSpriteKey('male_02');
    const m2Config = map[m2Key];
    if (!m2Config || countSavedHeadPresets(m2Config) === 0) {
      return map;
    }

    const next: Record<string, HeadAnimationOffsets> = { ...map };
    let changed = false;
    for (const style of MALE_HEAD_STYLES) {
      const targetKey = getHeroHeadSpriteKey(style.id);
      if (targetKey === m2Key) continue;
      if (countSavedHeadPresets(next[targetKey]) > 0) continue;
      next[targetKey] = cloneHeadAnimationOffsets(m2Config);
      changed = true;
    }

    if (changed) {
      saveHeadOffsets(next);
    }
    localStorage.setItem(HEAD_M2_REPLICATE_FLAG_KEY, 'done');
    return next;
  } catch {
    return map;
  }
}

/**
 * One-time browser migration: updates scale to 125% (1.25) on any already-saved
 * Female Head presets (F1-F19) while preserving their calibrated X/Y offsets.
 * Unconfigured female heads automatically inherit 125% via getDefaultHeadOffsetForKey.
 */
function applyOneTimeFemaleScale125(
  map: Record<string, HeadAnimationOffsets>,
): Record<string, HeadAnimationOffsets> {
  try {
    if (localStorage.getItem(HEAD_FEMALE_SCALE_125_FLAG_KEY) === 'done') {
      return map;
    }
    const next: Record<string, HeadAnimationOffsets> = { ...map };
    let changed = false;
    for (const style of FEMALE_HEAD_STYLES) {
      const fKey = getHeroHeadSpriteKey(style.id);
      const existing = next[fKey];
      if (!existing) continue;
      const updatedHead: HeadAnimationOffsets = {};
      for (const st of VALID_ANIM_STATES) {
        const dirs = existing[st];
        if (!dirs) continue;
        const updatedDirs: HeadDirectionOffsets = {};
        for (const d of CAMERA_DIR8_ORDER) {
          if (dirs[d]) {
            updatedDirs[d] = { ...dirs[d]!, scale: 1.25 };
            changed = true;
          }
        }
        if (Object.keys(updatedDirs).length > 0) {
          updatedHead[st] = updatedDirs;
        }
      }
      if (Object.keys(updatedHead).length > 0) {
        next[fKey] = updatedHead;
      }
    }
    if (changed) {
      saveHeadOffsets(next);
    }
    localStorage.setItem(HEAD_FEMALE_SCALE_125_FLAG_KEY, 'done');
    return next;
  } catch {
    return map;
  }
}

function saveHeadOffsets(map: Record<string, HeadAnimationOffsets>): void {
  try {
    localStorage.setItem(HEAD_OFFSETS_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
}

const VALID_MONSTER_PRESETS: ReadonlySet<MonsterSlicerPreset> = new Set([
  'auto',
  'ro_8row_labeled',
  'ro_4row',
  'ro_5row',
  'ro_3row',
  'ro_paired_fb',
  'single_row',
]);

const VALID_FB_MODES: ReadonlySet<MonsterFrontBackMode> = new Set([
  'auto',
  'split_half',
  'paired_rows',
  'single_dir',
]);

function sanitizeOptionalRow(val: unknown): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return 0;
  const n = Math.round(val);
  return n >= 1 && n <= 24 ? n : 0;
}

function sanitizeCropPct(val: unknown): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return 0;
  return Math.max(0, Math.min(85, Math.round(val)));
}

export function sanitizeMonsterSlicerConfig(
  raw?: Partial<MonsterSheetSlicerConfig> | null,
): MonsterSheetSlicerConfig {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_MONSTER_SLICER_CONFIG };
  }
  const preset: MonsterSlicerPreset =
    raw.preset && VALID_MONSTER_PRESETS.has(raw.preset) ? raw.preset : 'auto';
  const frontBackMode: MonsterFrontBackMode =
    raw.frontBackMode && VALID_FB_MODES.has(raw.frontBackMode)
      ? raw.frontBackMode
      : 'auto';
  const bgTolerance =
    typeof raw.bgTolerance === 'number' && Number.isFinite(raw.bgTolerance)
      ? Math.max(6, Math.min(90, Math.round(raw.bgTolerance)))
      : (DEFAULT_MONSTER_SLICER_CONFIG.bgTolerance ?? 24);

  return {
    preset,
    frontBackMode,
    swapFrontBack: Boolean(raw.swapFrontBack),
    flipHorizontal: Boolean(raw.flipHorizontal),
    removeSolidBg: Boolean(raw.removeSolidBg),
    bgTolerance,
    maxRows: sanitizeOptionalRow(raw.maxRows),
    rowIdle: sanitizeOptionalRow(raw.rowIdle),
    rowWalk: sanitizeOptionalRow(raw.rowWalk),
    rowAttack: sanitizeOptionalRow(raw.rowAttack),
    rowSkill: sanitizeOptionalRow(raw.rowSkill),
    rowHurtDead: sanitizeOptionalRow(raw.rowHurtDead),
    cropTopPct: sanitizeCropPct(raw.cropTopPct),
    cropBottomPct: sanitizeCropPct(raw.cropBottomPct),
    cropLeftPct: sanitizeCropPct(raw.cropLeftPct),
    cropRightPct: sanitizeCropPct(raw.cropRightPct),
  };
}

function isDefaultMonsterSlicerConfig(cfg: MonsterSheetSlicerConfig): boolean {
  return (
    cfg.preset === DEFAULT_MONSTER_SLICER_CONFIG.preset &&
    cfg.frontBackMode === DEFAULT_MONSTER_SLICER_CONFIG.frontBackMode &&
    !cfg.swapFrontBack &&
    !cfg.flipHorizontal &&
    !cfg.removeSolidBg &&
    (cfg.bgTolerance ?? 24) === (DEFAULT_MONSTER_SLICER_CONFIG.bgTolerance ?? 24) &&
    !(cfg.maxRows ?? 0) &&
    !(cfg.rowIdle ?? 0) &&
    !(cfg.rowWalk ?? 0) &&
    !(cfg.rowAttack ?? 0) &&
    !(cfg.rowSkill ?? 0) &&
    !(cfg.rowHurtDead ?? 0) &&
    !(cfg.cropTopPct ?? 0) &&
    !(cfg.cropBottomPct ?? 0) &&
    !(cfg.cropLeftPct ?? 0) &&
    !(cfg.cropRightPct ?? 0)
  );
}

function loadMonsterSlicerConfigs(): Record<string, MonsterSheetSlicerConfig> {
  try {
    const raw = localStorage.getItem(MONSTER_SLICER_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, Partial<MonsterSheetSlicerConfig>>;
    if (!parsed || typeof parsed !== 'object') return {};
    const clean: Record<string, MonsterSheetSlicerConfig> = {};
    for (const [key, cfg] of Object.entries(parsed)) {
      const sanitized = sanitizeMonsterSlicerConfig(cfg);
      if (!isDefaultMonsterSlicerConfig(sanitized)) {
        clean[key] = sanitized;
      }
    }
    return clean;
  } catch {
    return {};
  }
}

function saveMonsterSlicerConfigs(
  map: Record<string, MonsterSheetSlicerConfig>,
): void {
  try {
    localStorage.setItem(MONSTER_SLICER_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
}

function sanitizeSpriteAnimSpeed(val: unknown): SpriteAnimSpeed {
  const num = Number(val);
  if (SPRITE_ANIM_SPEED_OPTIONS.includes(num as SpriteAnimSpeed)) {
    return num as SpriteAnimSpeed;
  }
  return 1;
}

function loadVisualPrefs(): VisualPrefs {
  try {
    const raw = localStorage.getItem(PREFS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<VisualPrefs>;
      return {
        arenaRenderMode:
          parsed.arenaRenderMode === 'models_3d' ? 'models_3d' : 'billboard_25d',
        spriteSmoothing:
          parsed.spriteSmoothing === 'smooth' ? 'smooth' : 'pixelated',
        spriteAnimSpeed: sanitizeSpriteAnimSpeed(parsed.spriteAnimSpeed),
      };
    }
  } catch {
    // ignore storage errors
  }
  return {
    arenaRenderMode: 'billboard_25d',
    spriteSmoothing: 'pixelated',
    spriteAnimSpeed: 1,
  };
}

function saveVisualPrefs(prefs: VisualPrefs): void {
  try {
    localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage errors
  }
}

function loadPublicPathCache(): Set<string> {
  try {
    const raw = localStorage.getItem(PUBLIC_CACHE_STORAGE_KEY);
    if (raw) {
      const arr = JSON.parse(raw) as string[];
      if (Array.isArray(arr)) return new Set(arr);
    }
  } catch {
    // ignore
  }
  return new Set();
}

function savePublicPathCache(keys: Set<string>): void {
  try {
    localStorage.setItem(
      PUBLIC_CACHE_STORAGE_KEY,
      JSON.stringify(Array.from(keys)),
    );
  } catch {
    // ignore
  }
}

function openSpriteDb(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    if (typeof indexedDB === 'undefined') {
      resolve(null);
      return;
    }
    try {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbGetAllSprites(): Promise<Record<string, string>> {
  const db = await openSpriteDb();
  if (!db) return {};
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const store = tx.objectStore(IDB_STORE);
      const result: Record<string, string> = {};
      const cursorReq = store.openCursor();
      cursorReq.onsuccess = () => {
        const cursor = cursorReq.result;
        if (cursor) {
          if (typeof cursor.key === 'string' && typeof cursor.value === 'string') {
            result[cursor.key] = cursor.value;
          }
          cursor.continue();
        } else {
          resolve(result);
        }
      };
      cursorReq.onerror = () => resolve(result);
    } catch {
      resolve({});
    }
  });
}

async function idbPutSprite(key: string, dataUrl: string): Promise<void> {
  const db = await openSpriteDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(dataUrl, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

async function idbDeleteSprite(key: string): Promise<void> {
  const db = await openSpriteDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

async function idbClearAllSprites(): Promise<void> {
  const db = await openSpriteDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Falha ao ler arquivo de imagem.'));
      }
    };
    reader.onerror = () => reject(new Error('Erro de leitura do arquivo.'));
    reader.readAsDataURL(file);
  });
}

async function probePublicImageExists(publicPath: string): Promise<boolean> {
  const url = `/${publicPath.replace(/^\/+/, '')}`;
  try {
    const res = await fetch(url, { method: 'HEAD', cache: 'no-cache' });
    if (!res.ok) return false;
    const ct = (res.headers.get('content-type') ?? '').toLowerCase();
    // Critical: reject Vite SPA HTML fallback
    if (ct.includes('text/html')) return false;
    if (ct.startsWith('image/')) return true;
  } catch {
    return false;
  }
  return false;
}

export interface LocalSpritePublishItem {
  key: string;
  name: string;
  category: string;
  targetRelativePath: string;
  dataUrl: string;
  sizeBytes: number;
}

export interface LocalSpriteCalibrationSummary {
  headOffsetKeys: number;
  monsterSlicerKeys: number;
  frameFlipKeys: number;
  hasAny: boolean;
  effectiveHeadOffsets: Record<string, HeadAnimationOffsets>;
  effectiveMonsterSlicerConfigs: Record<string, MonsterSheetSlicerConfig>;
  effectiveFrameFlips: Record<string, SpriteFrameFlips>;
}

class SpriteManager {
  private localSprites = new Map<string, string>();
  private publicAvailable = new Set<string>(loadPublicPathCache());
  private publicPathByKey = new Map<string, string>();
  private publicBustByKey = new Map<string, number>();
  private prefs: VisualPrefs = loadVisualPrefs();
  private headOffsets: Record<string, HeadAnimationOffsets> = loadHeadOffsets();
  private serverHeadOffsets: Record<string, HeadAnimationOffsets> = {};
  private monsterSlicerConfigs: Record<string, MonsterSheetSlicerConfig> =
    loadMonsterSlicerConfigs();
  private serverMonsterSlicerConfigs: Record<string, MonsterSheetSlicerConfig> = {};
  private frameFlips: Record<string, SpriteFrameFlips> = loadFrameFlips();
  private serverFrameFlips: Record<string, SpriteFrameFlips> = {};
  private listeners = new Set<() => void>();
  private version = 0;
  private initialized = false;
  private scanningPublic = false;
  private scanProgress = { checked: 0, total: 0 };

  public init(): void {
    if (this.initialized) return;
    this.initialized = true;
    this.syncAllMonsterSlicerOverrides();
    this.syncAllFrameFlipsOverrides();
    void this.hydrateFromIndexedDb();
    void this.loadPublicManifest();
  }

  private getSheetModeForKey(key: string): SpriteSheetMode {
    const entry = getSpriteCatalogEntry(key);
    if (entry?.sheetMode) return entry.sheetMode;
    if (key.startsWith('monster:')) return 'monster';
    if (key.startsWith('hero_head')) return 'head';
    return 'body';
  }

  private getEffectiveFrameFlipsForKey(key: string): SpriteFrameFlips {
    if (key in this.frameFlips) {
      return this.frameFlips[key] ?? {};
    }
    return this.serverFrameFlips[key] ?? {};
  }

  private syncFrameFlipsOverrideForKey(key: string): void {
    const res = this.resolveWithoutInit(key);
    if (!res.url) return;
    const flips = this.getEffectiveFrameFlipsForKey(key);
    setFrameFlipsForSheet(
      res.url,
      this.getSheetModeForKey(key),
      res.atlasRow,
      Object.keys(flips).length > 0 ? flips : null,
    );
  }

  private syncAllFrameFlipsOverrides(): void {
    const allKeys = new Set<string>([
      ...Object.keys(this.serverFrameFlips),
      ...Object.keys(this.frameFlips),
    ]);
    for (const key of allKeys) {
      this.syncFrameFlipsOverrideForKey(key);
    }
  }

  private getEffectiveMonsterSlicerConfig(key: string): MonsterSheetSlicerConfig | null {
    return this.monsterSlicerConfigs[key] ?? this.serverMonsterSlicerConfigs[key] ?? null;
  }

  private getEffectiveHeadOffsetsForKey(headKey: string): HeadAnimationOffsets | undefined {
    const srv = this.serverHeadOffsets[headKey];
    const loc = this.headOffsets[headKey];
    if (!srv && !loc) return undefined;
    if (!srv) return loc;
    if (!loc) return srv;
    const merged: HeadAnimationOffsets = {};
    for (const st of VALID_ANIM_STATES) {
      if (srv[st] || loc[st]) {
        merged[st] = {
          ...(srv[st] ?? {}),
          ...(loc[st] ?? {}),
        };
      }
    }
    return merged;
  }

  private syncMonsterSlicerOverrideForKey(key: string): void {
    const res = this.resolveWithoutInit(key);
    if (!res.url) return;
    const cfg = this.getEffectiveMonsterSlicerConfig(key);
    setMonsterSlicerConfigForUrl(res.url, cfg);
  }

  private syncAllMonsterSlicerOverrides(): void {
    const allKeys = new Set<string>([
      ...Object.keys(this.serverMonsterSlicerConfigs),
      ...Object.keys(this.monsterSlicerConfigs),
    ]);
    for (const key of allKeys) {
      const cfg = this.getEffectiveMonsterSlicerConfig(key);
      const res = this.resolveWithoutInit(key);
      if (res.url) {
        setMonsterSlicerConfigForUrl(res.url, cfg);
      }
    }
  }

  private emit(): void {
    this.version += 1;
    for (const fn of this.listeners) {
      fn();
    }
  }

  public subscribe(listener: () => void): () => void {
    this.init();
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  public getVersion(): number {
    return this.version;
  }

  public isScanningPublic(): boolean {
    return this.scanningPublic;
  }

  public getScanProgress(): { checked: number; total: number } {
    return this.scanProgress;
  }

  public getArenaRenderMode(): ArenaRenderMode {
    return this.prefs.arenaRenderMode;
  }

  public setArenaRenderMode(mode: ArenaRenderMode): void {
    if (this.prefs.arenaRenderMode === mode) return;
    this.prefs = { ...this.prefs, arenaRenderMode: mode };
    saveVisualPrefs(this.prefs);
    this.emit();
  }

  public toggleArenaRenderMode(): ArenaRenderMode {
    const next: ArenaRenderMode =
      this.prefs.arenaRenderMode === 'billboard_25d'
        ? 'models_3d'
        : 'billboard_25d';
    this.setArenaRenderMode(next);
    return next;
  }

  public getSpriteSmoothing(): SpriteSmoothingMode {
    return this.prefs.spriteSmoothing;
  }

  public setSpriteSmoothing(mode: SpriteSmoothingMode): void {
    if (this.prefs.spriteSmoothing === mode) return;
    this.prefs = { ...this.prefs, spriteSmoothing: mode };
    saveVisualPrefs(this.prefs);
    this.emit();
  }

  public getSpriteAnimSpeed(): SpriteAnimSpeed {
    return this.prefs.spriteAnimSpeed;
  }

  public setSpriteAnimSpeed(speed: SpriteAnimSpeed): void {
    const clean = sanitizeSpriteAnimSpeed(speed);
    if (this.prefs.spriteAnimSpeed === clean) return;
    this.prefs = { ...this.prefs, spriteAnimSpeed: clean };
    saveVisualPrefs(this.prefs);
    this.emit();
  }

  public cycleSpriteAnimSpeed(): SpriteAnimSpeed {
    const idx = SPRITE_ANIM_SPEED_OPTIONS.indexOf(this.prefs.spriteAnimSpeed);
    const next =
      SPRITE_ANIM_SPEED_OPTIONS[(idx + 1) % SPRITE_ANIM_SPEED_OPTIONS.length];
    this.setSpriteAnimSpeed(next);
    return next;
  }

  private async hydrateFromIndexedDb(): Promise<void> {
    const stored = await idbGetAllSprites();
    let changed = false;

    // One-time migration: clear any stale local upload / slicer override for Sapo de Thara
    // so the new built-in pixel-perfect crimson Thara Frog sprite activates immediately.
    let shouldClearOldThara = false;
    try {
      if (!localStorage.getItem(THARA_BUILTIN_MIGRATION_KEY)) {
        shouldClearOldThara = true;
        localStorage.setItem(THARA_BUILTIN_MIGRATION_KEY, '1');
      }
    } catch {
      // ignore storage errors
    }

    if (shouldClearOldThara) {
      const tharaKey = 'monster:sapo_thara';
      if (tharaKey in stored) {
        delete stored[tharaKey];
        await idbDeleteSprite(tharaKey);
        changed = true;
      }
      if (tharaKey in this.monsterSlicerConfigs) {
        const nextConfigs = { ...this.monsterSlicerConfigs };
        delete nextConfigs[tharaKey];
        this.monsterSlicerConfigs = nextConfigs;
        saveMonsterSlicerConfigs(this.monsterSlicerConfigs);
        const tharaRes = this.resolveWithoutInit(tharaKey);
        if (tharaRes.url) setMonsterSlicerConfigForUrl(tharaRes.url, null);
        changed = true;
      }
    }

    // One-time migration: clear any stale local upload / slicer override for Besouro-Ladrão
    // so the new built-in pixel-perfect Thief Bug sprite activates immediately.
    let shouldClearOldThiefBug = false;
    try {
      if (!localStorage.getItem(THIEF_BUG_BUILTIN_MIGRATION_KEY)) {
        shouldClearOldThiefBug = true;
        localStorage.setItem(THIEF_BUG_BUILTIN_MIGRATION_KEY, '1');
      }
    } catch {
      // ignore storage errors
    }

    if (shouldClearOldThiefBug) {
      const bugKey = 'monster:besouro_ladrao';
      if (bugKey in stored) {
        delete stored[bugKey];
        await idbDeleteSprite(bugKey);
        changed = true;
      }
      if (bugKey in this.monsterSlicerConfigs) {
        const nextConfigs = { ...this.monsterSlicerConfigs };
        delete nextConfigs[bugKey];
        this.monsterSlicerConfigs = nextConfigs;
        saveMonsterSlicerConfigs(this.monsterSlicerConfigs);
        const bugRes = this.resolveWithoutInit(bugKey);
        if (bugRes.url) setMonsterSlicerConfigForUrl(bugRes.url, null);
        changed = true;
      }
    }

    // One-time migration: clear any stale local test uploads / old slicer configs for
    // Sapo de Rodda and Besouro-Ladrão-Dourado so the new official 8-row sprites activate immediately.
    let shouldClearOldRodaGtb = false;
    try {
      if (!localStorage.getItem(RODA_FROG_GTB_BUILTIN_MIGRATION_KEY)) {
        shouldClearOldRodaGtb = true;
        localStorage.setItem(RODA_FROG_GTB_BUILTIN_MIGRATION_KEY, '1');
      }
    } catch {
      // ignore storage errors
    }

    if (shouldClearOldRodaGtb) {
      for (const mKey of ['monster:sapo_rodda', 'monster:besouro_ladrao_dourado']) {
        if (mKey in stored) {
          delete stored[mKey];
          await idbDeleteSprite(mKey);
          changed = true;
        }
        if (mKey in this.monsterSlicerConfigs) {
          const nextConfigs = { ...this.monsterSlicerConfigs };
          delete nextConfigs[mKey];
          this.monsterSlicerConfigs = nextConfigs;
          saveMonsterSlicerConfigs(this.monsterSlicerConfigs);
          const mRes = this.resolveWithoutInit(mKey);
          if (mRes.url) setMonsterSlicerConfigForUrl(mRes.url, null);
          changed = true;
        }
      }
    }

    for (const [key, dataUrl] of Object.entries(stored)) {
      if (this.localSprites.get(key) !== dataUrl) {
        this.localSprites.set(key, dataUrl);
        changed = true;
      }
    }
    this.syncAllMonsterSlicerOverrides();
    this.syncAllFrameFlipsOverrides();
    if (changed) this.emit();
  }

  public async loadPublicManifest(): Promise<number> {
    try {
      const res = await fetch('/sprites/manifest.json', { cache: 'no-cache' });
      if (!res.ok) return 0;
      const ct = (res.headers.get('content-type') ?? '').toLowerCase();
      if (!ct.includes('json')) return 0;
      const data = (await res.json()) as {
        files?: string[];
        filesByKey?: Record<string, string>;
        headOffsets?: Record<string, unknown>;
        monsterSlicerConfigs?: Record<string, Partial<MonsterSheetSlicerConfig>>;
        frameFlips?: Record<string, unknown>;
      };

      let added = 0;
      let changed = false;

      if (data.filesByKey && typeof data.filesByKey === 'object') {
        for (const [key, relPath] of Object.entries(data.filesByKey)) {
          if (typeof relPath !== 'string' || !relPath.trim()) continue;
          const cleanRel = relPath.replace(/^\/+/, '').replace(/^sprites\//i, '');
          if (this.publicPathByKey.get(key) !== cleanRel) {
            this.publicPathByKey.set(key, cleanRel);
            changed = true;
          }
          if (!this.publicAvailable.has(key)) {
            this.publicAvailable.add(key);
            added += 1;
            changed = true;
          }
        }
      }

      if (Array.isArray(data.files)) {
        for (const filePath of data.files) {
          if (typeof filePath !== 'string' || !filePath.trim()) continue;
          const cleanRel = filePath.replace(/^\/+/, '').replace(/^sprites\//i, '');
          const matched = matchFilenameToSpriteEntry(cleanRel);
          if (matched) {
            if (!this.publicPathByKey.has(matched.key)) {
              this.publicPathByKey.set(matched.key, cleanRel);
            }
            if (!this.publicAvailable.has(matched.key)) {
              this.publicAvailable.add(matched.key);
              added += 1;
              changed = true;
            }
          }
        }
      }

      if (data.headOffsets && typeof data.headOffsets === 'object') {
        const cleanHeads = sanitizeHeadOffsetsMap(data.headOffsets);
        this.serverHeadOffsets = cleanHeads;
        changed = true;
      }

      if (data.monsterSlicerConfigs && typeof data.monsterSlicerConfigs === 'object') {
        const cleanSlicers: Record<string, MonsterSheetSlicerConfig> = {};
        for (const [key, cfg] of Object.entries(data.monsterSlicerConfigs)) {
          const clean = sanitizeMonsterSlicerConfig(cfg);
          if (!isDefaultMonsterSlicerConfig(clean)) {
            cleanSlicers[key] = clean;
          }
        }
        this.serverMonsterSlicerConfigs = cleanSlicers;
        changed = true;
      }

      if (data.frameFlips && typeof data.frameFlips === 'object') {
        this.serverFrameFlips = sanitizeFrameFlipsMap(data.frameFlips, false);
        changed = true;
      }

      if (changed) {
        savePublicPathCache(this.publicAvailable);
        this.syncAllMonsterSlicerOverrides();
        this.syncAllFrameFlipsOverrides();
        this.emit();
      }
      return added;
    } catch {
      return 0;
    }
  }

  /**
   * Actively probes every catalog entry in /public/sprites/... in small parallel batches
   * so files placed directly in public/sprites/ are discovered even without updating manifest.json.
   */
  public async scanPublicFolder(): Promise<{ found: number; total: number }> {
    if (this.scanningPublic) {
      return { found: this.publicAvailable.size, total: getFullSpriteCatalog().length };
    }
    this.scanningPublic = true;
    const catalog = getFullSpriteCatalog();
    this.scanProgress = { checked: 0, total: catalog.length };
    this.emit();

    await this.loadPublicManifest();

    const nextAvailable = new Set<string>();
    const batchSize = 14;
    for (let i = 0; i < catalog.length; i += batchSize) {
      const slice = catalog.slice(i, i + batchSize);
      const results = await Promise.all(
        slice.map(async (entry) => ({
          key: entry.key,
          ok: await probePublicImageExists(entry.publicPath),
        })),
      );
      for (const r of results) {
        if (r.ok) nextAvailable.add(r.key);
      }
      this.scanProgress = {
        checked: Math.min(catalog.length, i + slice.length),
        total: catalog.length,
      };
      this.emit();
    }

    this.publicAvailable = nextAvailable;
    savePublicPathCache(this.publicAvailable);
    this.scanningPublic = false;
    this.emit();
    return { found: nextAvailable.size, total: catalog.length };
  }

  public resolve(key: string): ResolvedSprite {
    this.init();
    return this.resolveWithoutInit(key);
  }

  private resolveWithoutInit(key: string): ResolvedSprite {
    const entry = getSpriteCatalogEntry(key);
    const local = this.localSprites.get(key);
    if (local) {
      return {
        url: local,
        source: 'local',
        atlasRow: entry?.isAtlas ? 0 : undefined,
      };
    }
    if (this.publicAvailable.has(key) && entry) {
      const exactRel = this.publicPathByKey.get(key);
      const baseUrl = exactRel ? `/sprites/${exactRel}` : `/${entry.publicPath}`;
      const bust = this.publicBustByKey.get(key);
      return {
        url: bust ? `${baseUrl}?v=${bust}` : baseUrl,
        source: 'public',
        atlasRow: entry.isAtlas ? 0 : undefined,
      };
    }
    if (entry?.builtinUrl) {
      return {
        url: entry.builtinUrl,
        source: 'builtin',
        atlasRow: entry.isAtlas ? 0 : undefined,
      };
    }
    // Inherit from parent multi-row Head Atlas when no per-style override is uploaded
    if (entry?.atlasKey) {
      const atlasRes = this.resolve(entry.atlasKey);
      if (atlasRes.url) {
        const knownRows = getCachedHeadAtlasRowCount(atlasRes.url);
        if (
          knownRows > 0 &&
          entry.atlasRow !== undefined &&
          entry.atlasRow >= knownRows
        ) {
          return { url: null, source: 'missing' };
        }
        return {
          url: atlasRes.url,
          source: atlasRes.source,
          atlasRow: entry.atlasRow,
        };
      }
    }
    return { url: null, source: 'missing' };
  }

  public getHeadAnimationOffsets(headKey: string): HeadAnimationOffsets {
    const existing = this.getEffectiveHeadOffsetsForKey(headKey);
    if (!existing) return {};
    const clone: HeadAnimationOffsets = {};
    for (const st of VALID_ANIM_STATES) {
      if (existing[st]) {
        clone[st] = { ...existing[st] };
      }
    }
    return clone;
  }

  public getSavedHeadOffsetExact(
    headKey: string,
    anim: SpriteAnimState,
    dir8: CameraDir8,
  ): HeadAnchorOffset | null {
    return (
      this.headOffsets[headKey]?.[anim]?.[dir8] ??
      this.serverHeadOffsets[headKey]?.[anim]?.[dir8] ??
      null
    );
  }

  public getHeadOffset(
    headKey: string,
    anim: SpriteAnimState = 'idle',
    dir8: CameraDir8 = 'S',
  ): HeadAnchorOffset {
    return resolveHeadOffsetForAnim(
      this.getEffectiveHeadOffsetsForKey(headKey),
      anim,
      dir8,
      getDefaultHeadOffsetForKey(headKey),
    );
  }

  public setHeadOffset(
    headKey: string,
    anim: SpriteAnimState,
    dir8: CameraDir8,
    offset: HeadAnchorOffset,
  ): void {
    const existingHead = this.headOffsets[headKey] ?? {};
    const existingAnim = existingHead[anim] ?? {};
    this.headOffsets = {
      ...this.headOffsets,
      [headKey]: {
        ...existingHead,
        [anim]: {
          ...existingAnim,
          [dir8]: sanitizeHeadOffset(offset),
        },
      },
    };
    saveHeadOffsets(this.headOffsets);
    this.emit();
  }

  public setHeadOffsetAllDirections(
    headKey: string,
    anim: SpriteAnimState,
    sourceDir8: CameraDir8,
    offset: HeadAnchorOffset,
  ): void {
    const existingHead = this.headOffsets[headKey] ?? {};
    const expanded = expandLegacyOffsetToAllDirs(
      offset,
      FLIPPED_DIRS.has(sourceDir8),
    );
    // Preserve exact authored offset for the source direction itself
    expanded[sourceDir8] = sanitizeHeadOffset(offset);
    this.headOffsets = {
      ...this.headOffsets,
      [headKey]: {
        ...existingHead,
        [anim]: expanded,
      },
    };
    saveHeadOffsets(this.headOffsets);
    this.emit();
  }

  public resetHeadOffset(
    headKey: string,
    anim?: SpriteAnimState,
    dir8?: CameraDir8,
  ): void {
    const existingHead = this.headOffsets[headKey];
    if (!existingHead) return;
    if (!anim) {
      const next = { ...this.headOffsets };
      delete next[headKey];
      this.headOffsets = next;
    } else {
      const existingAnim = existingHead[anim];
      if (!existingAnim) return;
      const nextHead: HeadAnimationOffsets = { ...existingHead };
      if (!dir8) {
        delete nextHead[anim];
      } else {
        if (!(dir8 in existingAnim)) return;
        const nextAnim: HeadDirectionOffsets = { ...existingAnim };
        delete nextAnim[dir8];
        if (Object.keys(nextAnim).length === 0) {
          delete nextHead[anim];
        } else {
          nextHead[anim] = nextAnim;
        }
      }
      const next = { ...this.headOffsets };
      if (Object.keys(nextHead).length === 0) {
        delete next[headKey];
      } else {
        next[headKey] = nextHead;
      }
      this.headOffsets = next;
    }
    saveHeadOffsets(this.headOffsets);
    this.emit();
  }

  public getMonsterSlicerConfig(key: string): MonsterSheetSlicerConfig {
    this.init();
    const saved = this.getEffectiveMonsterSlicerConfig(key);
    return saved ? { ...saved } : { ...DEFAULT_MONSTER_SLICER_CONFIG };
  }

  public hasCustomMonsterSlicerConfig(key: string): boolean {
    this.init();
    return Boolean(this.getEffectiveMonsterSlicerConfig(key));
  }

  public setMonsterSlicerConfig(
    key: string,
    config: Partial<MonsterSheetSlicerConfig>,
  ): void {
    this.init();
    const clean = sanitizeMonsterSlicerConfig(config);
    const res = this.resolveWithoutInit(key);
    if (isDefaultMonsterSlicerConfig(clean)) {
      if (key in this.monsterSlicerConfigs) {
        const next = { ...this.monsterSlicerConfigs };
        delete next[key];
        this.monsterSlicerConfigs = next;
        saveMonsterSlicerConfigs(this.monsterSlicerConfigs);
      }
      if (res.url) setMonsterSlicerConfigForUrl(res.url, null);
    } else {
      this.monsterSlicerConfigs = {
        ...this.monsterSlicerConfigs,
        [key]: clean,
      };
      saveMonsterSlicerConfigs(this.monsterSlicerConfigs);
      if (res.url) setMonsterSlicerConfigForUrl(res.url, clean);
    }
    this.emit();
  }

  public resetMonsterSlicerConfig(key: string): void {
    this.init();
    const res = this.resolveWithoutInit(key);
    if (key in this.monsterSlicerConfigs) {
      const next = { ...this.monsterSlicerConfigs };
      delete next[key];
      this.monsterSlicerConfigs = next;
      saveMonsterSlicerConfigs(this.monsterSlicerConfigs);
    }
    if (res.url) setMonsterSlicerConfigForUrl(res.url, null);
    this.emit();
  }

  public getFrameFlips(key: string): SpriteFrameFlips {
    this.init();
    return this.getEffectiveFrameFlipsForKey(key);
  }

  public isFrameFlipped(
    key: string,
    anim: SpriteAnimState,
    dir8: CameraDir8,
    frameIndex: number,
  ): boolean {
    this.init();
    return isFrameFlippedInMap(this.getEffectiveFrameFlipsForKey(key), anim, dir8, frameIndex);
  }

  private commitFrameFlipsForKey(key: string, nextFlips: SpriteFrameFlips): void {
    const clean = sanitizeSpriteFrameFlips(nextFlips);
    const serverDefault = this.serverFrameFlips[key] ?? {};
    if (areSpriteFrameFlipsEqual(clean, serverDefault)) {
      if (key in this.frameFlips) {
        const nextMap = { ...this.frameFlips };
        delete nextMap[key];
        this.frameFlips = nextMap;
        saveFrameFlips(this.frameFlips);
      }
    } else {
      this.frameFlips = {
        ...this.frameFlips,
        [key]: clean,
      };
      saveFrameFlips(this.frameFlips);
    }
    this.syncFrameFlipsOverrideForKey(key);
    this.emit();
  }

  public toggleFrameFlip(
    key: string,
    anim: SpriteAnimState,
    dir8: CameraDir8,
    frameIndex: number,
  ): boolean {
    this.init();
    if (!Number.isInteger(frameIndex) || frameIndex < 0 || frameIndex > 64) {
      return false;
    }
    const current = this.getEffectiveFrameFlipsForKey(key);
    const existingList = current[anim]?.[dir8] ?? [];
    const wasFlipped = existingList.includes(frameIndex);
    const nextList = wasFlipped
      ? existingList.filter((i) => i !== frameIndex)
      : [...existingList, frameIndex].sort((a, b) => a - b);

    const nextDirs: Partial<Record<CameraDir8, number[]>> = {
      ...(current[anim] ?? {}),
    };
    if (nextList.length > 0) {
      nextDirs[dir8] = nextList;
    } else {
      delete nextDirs[dir8];
    }

    const nextFlips: SpriteFrameFlips = { ...current };
    if (Object.keys(nextDirs).length > 0) {
      nextFlips[anim] = nextDirs;
    } else {
      delete nextFlips[anim];
    }

    this.commitFrameFlipsForKey(key, nextFlips);
    return !wasFlipped;
  }

  public clearFrameFlips(
    key: string,
    anim?: SpriteAnimState,
    dir8?: CameraDir8,
  ): void {
    this.init();
    const current = this.getEffectiveFrameFlipsForKey(key);
    if (Object.keys(current).length === 0) return;

    if (!anim) {
      this.commitFrameFlipsForKey(key, {});
      return;
    }

    const nextFlips: SpriteFrameFlips = { ...current };
    if (!dir8) {
      delete nextFlips[anim];
      this.commitFrameFlipsForKey(key, nextFlips);
      return;
    }

    const existingDirs = current[anim];
    if (!existingDirs || !(dir8 in existingDirs)) return;
    const nextDirs = { ...existingDirs };
    delete nextDirs[dir8];
    if (Object.keys(nextDirs).length > 0) {
      nextFlips[anim] = nextDirs;
    } else {
      delete nextFlips[anim];
    }
    this.commitFrameFlipsForKey(key, nextFlips);
  }

  public resolveHeroLayers(
    profession: ProfessionId | string,
    gender: HeroGender = 'male',
    headSpriteId?: string,
    fallbackSeed?: string,
  ): ResolvedHeroSpriteLayers {
    const primaryBodyKey = getHeroBodySpriteKey(profession, gender);
    const altBodyKey = getHeroBodySpriteKey(
      profession,
      gender === 'male' ? 'female' : 'male',
    );
    const legacyKey = `hero_sprite:${profession}`;

    let bodyKey = primaryBodyKey;
    let bodyRes = this.resolve(primaryBodyKey);
    if (!bodyRes.url) {
      const legacyRes = this.resolve(legacyKey);
      if (legacyRes.url) {
        bodyKey = legacyKey;
        bodyRes = legacyRes;
      } else {
        const altRes = this.resolve(altBodyKey);
        if (altRes.url) {
          bodyKey = altBodyKey;
          bodyRes = altRes;
        }
      }
    }

    let headKey: string | null = null;
    let headRes: ResolvedSprite = { url: null, source: 'missing' };

    if (headSpriteId !== 'none') {
      const effectiveHeadId =
        headSpriteId ||
        pickDeterministicHeroHeadId(gender, fallbackSeed ?? String(profession));
      headKey = getHeroHeadSpriteKey(effectiveHeadId);
      headRes = this.resolve(headKey);
    }

    const portraitRes = this.resolve(getHeroPortraitKey(profession));
    const headOffsetsByAnim = headKey
      ? this.getHeadAnimationOffsets(headKey)
      : {};
    const headOffset = headKey
      ? this.getHeadOffset(headKey, 'idle')
      : DEFAULT_HEAD_OFFSET;

    return {
      bodyUrl: bodyRes.url,
      bodySource: bodyRes.source,
      bodyKey,
      headUrl: headRes.url,
      headKey: headRes.url ? headKey : null,
      headAtlasRow: headRes.atlasRow,
      portraitUrl: portraitRes.url,
      headOffset,
      headOffsetsByAnim,
    };
  }

  public hasSprite(key: string): boolean {
    return this.resolve(key).source !== 'missing';
  }

  public async uploadLocalSprite(key: string, file: File): Promise<string> {
    const prevRes = this.resolveWithoutInit(key);
    const prevUrl = prevRes.url;
    const mode = this.getSheetModeForKey(key);
    const dataUrl = await readFileAsDataUrl(file);
    this.localSprites.set(key, dataUrl);
    await idbPutSprite(key, dataUrl);
    if (prevUrl) {
      setFrameFlipsForSheet(prevUrl, mode, prevRes.atlasRow, null);
    }
    // Clear stale manual slicer overrides from a previous sheet layout so the new PNG auto-detects cleanly
    if (key.startsWith('monster:')) {
      if (prevUrl) setMonsterSlicerConfigForUrl(prevUrl, null);
      if (key in this.monsterSlicerConfigs) {
        const nextConfigs = { ...this.monsterSlicerConfigs };
        delete nextConfigs[key];
        this.monsterSlicerConfigs = nextConfigs;
        saveMonsterSlicerConfigs(this.monsterSlicerConfigs);
      }
      setMonsterSlicerConfigForUrl(dataUrl, null);
    } else {
      this.syncMonsterSlicerOverrideForKey(key);
    }
    this.syncFrameFlipsOverrideForKey(key);
    this.emit();
    return dataUrl;
  }

  public async uploadBatchFiles(files: FileList | File[]): Promise<{
    matched: Array<{ fileName: string; entry: SpriteCatalogEntry }>;
    unmatched: string[];
  }> {
    const fileArr = Array.from(files);
    const matched: Array<{ fileName: string; entry: SpriteCatalogEntry }> = [];
    const unmatched: string[] = [];

    for (const file of fileArr) {
      if (!file.type.startsWith('image/') && !/\.(png|webp|gif|jpe?g|svg)$/i.test(file.name)) {
        unmatched.push(file.name);
        continue;
      }
      const relPath =
        (file as File & { webkitRelativePath?: string }).webkitRelativePath ||
        file.name;
      const entry =
        matchFilenameToSpriteEntry(relPath) ??
        matchFilenameToSpriteEntry(file.name);
      if (!entry) {
        unmatched.push(file.name);
        continue;
      }
      try {
        const prevRes = this.resolveWithoutInit(entry.key);
        const prevUrl = prevRes.url;
        const mode = this.getSheetModeForKey(entry.key);
        const dataUrl = await readFileAsDataUrl(file);
        this.localSprites.set(entry.key, dataUrl);
        await idbPutSprite(entry.key, dataUrl);
        if (prevUrl) {
          setFrameFlipsForSheet(prevUrl, mode, prevRes.atlasRow, null);
        }
        if (entry.key.startsWith('monster:')) {
          if (prevUrl) setMonsterSlicerConfigForUrl(prevUrl, null);
          if (entry.key in this.monsterSlicerConfigs) {
            const nextConfigs = { ...this.monsterSlicerConfigs };
            delete nextConfigs[entry.key];
            this.monsterSlicerConfigs = nextConfigs;
            saveMonsterSlicerConfigs(this.monsterSlicerConfigs);
          }
          setMonsterSlicerConfigForUrl(dataUrl, null);
        } else {
          this.syncMonsterSlicerOverrideForKey(entry.key);
        }
        this.syncFrameFlipsOverrideForKey(entry.key);
        matched.push({ fileName: file.name, entry });
      } catch {
        unmatched.push(file.name);
      }
    }

    if (matched.length > 0) {
      this.emit();
    }
    return { matched, unmatched };
  }

  public async removeLocalSprite(key: string): Promise<void> {
    if (!this.localSprites.has(key)) return;
    const prevUrl = this.localSprites.get(key);
    const mode = this.getSheetModeForKey(key);
    this.localSprites.delete(key);
    await idbDeleteSprite(key);
    if (prevUrl) {
      setMonsterSlicerConfigForUrl(prevUrl, null);
      setFrameFlipsForSheet(prevUrl, mode, undefined, null);
    }
    this.syncMonsterSlicerOverrideForKey(key);
    this.syncFrameFlipsOverrideForKey(key);
    this.emit();
  }

  public async clearAllLocalSprites(): Promise<void> {
    for (const [key, prevUrl] of this.localSprites.entries()) {
      setMonsterSlicerConfigForUrl(prevUrl, null);
      setFrameFlipsForSheet(prevUrl, this.getSheetModeForKey(key), undefined, null);
    }
    this.localSprites.clear();
    await idbClearAllSprites();
    this.syncAllMonsterSlicerOverrides();
    this.syncAllFrameFlipsOverrides();
    this.emit();
  }

  public getStats(): {
    total: number;
    loaded: number;
    missing: number;
    localCount: number;
    publicCount: number;
    pct: number;
  } {
    this.init();
    const catalog = getFullSpriteCatalog();
    let loaded = 0;
    let localCount = 0;
    let publicCount = 0;
    for (const e of catalog) {
      const res = this.resolve(e.key);
      if (res.source === 'local') {
        loaded += 1;
        localCount += 1;
      } else if (res.source === 'public' || res.source === 'builtin') {
        loaded += 1;
        publicCount += 1;
      }
    }
    const total = catalog.length;
    return {
      total,
      loaded,
      missing: Math.max(0, total - loaded),
      localCount,
      publicCount,
      pct: total > 0 ? Math.round((loaded / total) * 100) : 0,
    };
  }

  public getLocalSpriteItems(): LocalSpritePublishItem[] {
    this.init();
    const items: LocalSpritePublishItem[] = [];
    for (const [key, dataUrl] of this.localSprites.entries()) {
      const entry = getSpriteCatalogEntry(key);
      const rawRel = entry
        ? entry.publicPath.replace(/^sprites\//i, '')
        : `custom/${key.replace(/[^a-z0-9_-]+/gi, '_')}.png`;
      items.push({
        key,
        name: entry?.name ?? key,
        category: entry?.subcategory ?? entry?.category ?? 'Sprite',
        targetRelativePath: rawRel,
        dataUrl,
        sizeBytes: estimateBase64DataUrlBytes(dataUrl),
      });
    }
    items.sort((a, b) => a.targetRelativePath.localeCompare(b.targetRelativePath));
    return items;
  }

  public getLocalCalibrationSummary(): LocalSpriteCalibrationSummary {
    this.init();
    const localHeadKeys = Object.keys(this.headOffsets);
    const localSlicerKeys = Object.keys(this.monsterSlicerConfigs);
    const localFrameFlipKeys = Object.keys(this.frameFlips);

    const allHeadKeys = new Set<string>([
      ...Object.keys(this.serverHeadOffsets),
      ...localHeadKeys,
    ]);
    const effectiveHeadOffsets: Record<string, HeadAnimationOffsets> = {};
    for (const hk of allHeadKeys) {
      const merged = this.getEffectiveHeadOffsetsForKey(hk);
      if (merged && Object.keys(merged).length > 0) {
        effectiveHeadOffsets[hk] = merged;
      }
    }

    const effectiveMonsterSlicerConfigs: Record<string, MonsterSheetSlicerConfig> = {
      ...this.serverMonsterSlicerConfigs,
      ...this.monsterSlicerConfigs,
    };

    const allFrameFlipKeys = new Set<string>([
      ...Object.keys(this.serverFrameFlips),
      ...localFrameFlipKeys,
    ]);
    const effectiveFrameFlips: Record<string, SpriteFrameFlips> = {};
    for (const fk of allFrameFlipKeys) {
      const eff = this.getEffectiveFrameFlipsForKey(fk);
      if (Object.keys(eff).length > 0) {
        effectiveFrameFlips[fk] = eff;
      }
    }

    const headChanged =
      localHeadKeys.length > 0 &&
      JSON.stringify(effectiveHeadOffsets) !== JSON.stringify(this.serverHeadOffsets);
    const slicerChanged =
      localSlicerKeys.length > 0 &&
      JSON.stringify(effectiveMonsterSlicerConfigs) !==
        JSON.stringify(this.serverMonsterSlicerConfigs);
    const frameFlipsChanged =
      localFrameFlipKeys.length > 0 &&
      JSON.stringify(effectiveFrameFlips) !== JSON.stringify(this.serverFrameFlips);

    return {
      headOffsetKeys: headChanged ? localHeadKeys.length : 0,
      monsterSlicerKeys: slicerChanged ? localSlicerKeys.length : 0,
      frameFlipKeys: frameFlipsChanged ? localFrameFlipKeys.length : 0,
      hasAny: headChanged || slicerChanged || frameFlipsChanged,
      effectiveHeadOffsets,
      effectiveMonsterSlicerConfigs,
      effectiveFrameFlips,
    };
  }

  public async markSpritePublishedAndClearLocal(
    key: string,
    relativePath: string,
  ): Promise<void> {
    const cleanRel = relativePath.replace(/^\/+/, '').replace(/^sprites\//i, '');
    const mode = this.getSheetModeForKey(key);
    this.publicAvailable.add(key);
    this.publicPathByKey.set(key, cleanRel);
    this.publicBustByKey.set(key, Date.now());
    savePublicPathCache(this.publicAvailable);

    const prevLocalUrl = this.localSprites.get(key);
    if (prevLocalUrl) {
      setMonsterSlicerConfigForUrl(prevLocalUrl, null);
      setFrameFlipsForSheet(prevLocalUrl, mode, undefined, null);
      this.localSprites.delete(key);
    }
    await idbDeleteSprite(key);
    this.syncMonsterSlicerOverrideForKey(key);
    this.syncFrameFlipsOverrideForKey(key);
    this.emit();
  }

  public markCalibrationsPublished(
    headOffsets: Record<string, HeadAnimationOffsets>,
    monsterSlicerConfigs: Record<string, MonsterSheetSlicerConfig>,
    frameFlips?: Record<string, SpriteFrameFlips>,
  ): void {
    this.serverHeadOffsets = sanitizeHeadOffsetsMap(headOffsets);
    const cleanSlicers: Record<string, MonsterSheetSlicerConfig> = {};
    for (const [key, cfg] of Object.entries(monsterSlicerConfigs)) {
      const clean = sanitizeMonsterSlicerConfig(cfg);
      if (!isDefaultMonsterSlicerConfig(clean)) {
        cleanSlicers[key] = clean;
      }
    }
    this.serverMonsterSlicerConfigs = cleanSlicers;
    if (frameFlips !== undefined) {
      this.serverFrameFlips = sanitizeFrameFlipsMap(frameFlips, false);
    }

    // Clear redundant local calibration overrides now that server defaults hold them
    this.headOffsets = {};
    this.monsterSlicerConfigs = {};
    this.frameFlips = {};
    saveHeadOffsets(this.headOffsets);
    saveMonsterSlicerConfigs(this.monsterSlicerConfigs);
    saveFrameFlips(this.frameFlips);

    this.syncAllMonsterSlicerOverrides();
    this.syncAllFrameFlipsOverrides();
    this.emit();
  }

  public exportLocalPackJson(): string {
    const payload = {
      schema: 'bastion_sprite_pack_v1',
      exportedAt: new Date().toISOString(),
      count: this.localSprites.size,
      sprites: Object.fromEntries(this.localSprites.entries()),
      monsterSlicerConfigs: this.monsterSlicerConfigs,
      frameFlips: this.frameFlips,
    };
    return JSON.stringify(payload, null, 2);
  }

  public async importLocalPackJson(jsonText: string): Promise<number> {
    const parsed = JSON.parse(jsonText) as {
      sprites?: Record<string, string>;
      monsterSlicerConfigs?: Record<string, Partial<MonsterSheetSlicerConfig>>;
      frameFlips?: Record<string, unknown>;
    };
    if (!parsed || typeof parsed.sprites !== 'object' || !parsed.sprites) {
      throw new Error('Arquivo JSON inválido (campo "sprites" não encontrado).');
    }
    let imported = 0;
    for (const [key, dataUrl] of Object.entries(parsed.sprites)) {
      if (typeof dataUrl === 'string' && dataUrl.startsWith('data:image/')) {
        this.localSprites.set(key, dataUrl);
        await idbPutSprite(key, dataUrl);
        imported += 1;
      }
    }
    let slicerChanged = false;
    if (
      parsed.monsterSlicerConfigs &&
      typeof parsed.monsterSlicerConfigs === 'object'
    ) {
      const nextConfigs = { ...this.monsterSlicerConfigs };
      for (const [key, cfg] of Object.entries(parsed.monsterSlicerConfigs)) {
        const clean = sanitizeMonsterSlicerConfig(cfg);
        if (!isDefaultMonsterSlicerConfig(clean)) {
          nextConfigs[key] = clean;
          slicerChanged = true;
        }
      }
      if (slicerChanged) {
        this.monsterSlicerConfigs = nextConfigs;
        saveMonsterSlicerConfigs(this.monsterSlicerConfigs);
      }
    }
    let flipsChanged = false;
    if (parsed.frameFlips && typeof parsed.frameFlips === 'object') {
      const cleanFlips = sanitizeFrameFlipsMap(parsed.frameFlips, true);
      if (Object.keys(cleanFlips).length > 0) {
        this.frameFlips = {
          ...this.frameFlips,
          ...cleanFlips,
        };
        saveFrameFlips(this.frameFlips);
        flipsChanged = true;
      }
    }
    this.syncAllMonsterSlicerOverrides();
    this.syncAllFrameFlipsOverrides();
    if (imported > 0 || slicerChanged || flipsChanged) this.emit();
    return imported;
  }

  public exportChecklistCsv(onlyMissing = true): string {
    const catalog = getFullSpriteCatalog();
    const rows: string[] = [
      'status,categoria,subcategoria,nome,key,caminho_publico,tamanho_recomendado,notas',
    ];
    const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
    for (const e of catalog) {
      const res = this.resolve(e.key);
      if (onlyMissing && res.source !== 'missing') continue;
      const statusLabel =
        res.source === 'local'
          ? 'UPLOAD_LOCAL'
          : res.source === 'builtin'
            ? 'INTEGRADO'
            : res.source === 'public'
              ? 'PASTA_PUBLICA'
              : 'EM_FALTA';
      rows.push(
        [
          esc(statusLabel),
          esc(e.category),
          esc(e.subcategory),
          esc(e.name),
          esc(e.key),
          esc(`public/${e.publicPath}`),
          esc(e.recommendedSize),
          esc(e.usageHint),
        ].join(','),
      );
    }
    return rows.join('\n');
  }
}

export const spriteManager = new SpriteManager();

export function useSpriteStoreVersion(): number {
  const [version, setVersion] = useState(() => spriteManager.getVersion());

  useEffect(() => {
    const current = spriteManager.getVersion();
    setVersion((prev) => (prev === current ? prev : current));
    return spriteManager.subscribe(() => {
      const next = spriteManager.getVersion();
      setVersion((prev) => (prev === next ? prev : next));
    });
  }, []);

  return version;
}

export function useSpriteStore() {
  const version = useSpriteStoreVersion();

  return useMemo(
    () => ({
      resolve: (key: string) => spriteManager.resolve(key),
      resolveHeroLayers: (
        profession: ProfessionId | string,
        gender: HeroGender = 'male',
        headSpriteId?: string,
        fallbackSeed?: string,
      ) =>
        spriteManager.resolveHeroLayers(profession, gender, headSpriteId, fallbackSeed),
      getHeadOffset: (
        headKey: string,
        anim: SpriteAnimState = 'idle',
        dir8: CameraDir8 = 'S',
      ) => spriteManager.getHeadOffset(headKey, anim, dir8),
      getSavedHeadOffsetExact: (
        headKey: string,
        anim: SpriteAnimState,
        dir8: CameraDir8,
      ) => spriteManager.getSavedHeadOffsetExact(headKey, anim, dir8),
      getHeadAnimationOffsets: (headKey: string) =>
        spriteManager.getHeadAnimationOffsets(headKey),
      setHeadOffset: (
        headKey: string,
        anim: SpriteAnimState,
        dir8: CameraDir8,
        offset: HeadAnchorOffset,
      ) => spriteManager.setHeadOffset(headKey, anim, dir8, offset),
      setHeadOffsetAllDirections: (
        headKey: string,
        anim: SpriteAnimState,
        sourceDir8: CameraDir8,
        offset: HeadAnchorOffset,
      ) =>
        spriteManager.setHeadOffsetAllDirections(headKey, anim, sourceDir8, offset),
      resetHeadOffset: (
        headKey: string,
        anim?: SpriteAnimState,
        dir8?: CameraDir8,
      ) => spriteManager.resetHeadOffset(headKey, anim, dir8),
      getMonsterSlicerConfig: (key: string) =>
        spriteManager.getMonsterSlicerConfig(key),
      hasCustomMonsterSlicerConfig: (key: string) =>
        spriteManager.hasCustomMonsterSlicerConfig(key),
      setMonsterSlicerConfig: (
        key: string,
        config: Partial<MonsterSheetSlicerConfig>,
      ) => spriteManager.setMonsterSlicerConfig(key, config),
      resetMonsterSlicerConfig: (key: string) =>
        spriteManager.resetMonsterSlicerConfig(key),
      getFrameFlips: (key: string) => spriteManager.getFrameFlips(key),
      isFrameFlipped: (
        key: string,
        anim: SpriteAnimState,
        dir8: CameraDir8,
        frameIndex: number,
      ) => spriteManager.isFrameFlipped(key, anim, dir8, frameIndex),
      toggleFrameFlip: (
        key: string,
        anim: SpriteAnimState,
        dir8: CameraDir8,
        frameIndex: number,
      ) => spriteManager.toggleFrameFlip(key, anim, dir8, frameIndex),
      clearFrameFlips: (
        key: string,
        anim?: SpriteAnimState,
        dir8?: CameraDir8,
      ) => spriteManager.clearFrameFlips(key, anim, dir8),
      hasSprite: (key: string) => spriteManager.hasSprite(key),
      arenaRenderMode: spriteManager.getArenaRenderMode(),
      setArenaRenderMode: (m: ArenaRenderMode) => spriteManager.setArenaRenderMode(m),
      toggleArenaRenderMode: () => spriteManager.toggleArenaRenderMode(),
      spriteSmoothing: spriteManager.getSpriteSmoothing(),
      setSpriteSmoothing: (m: SpriteSmoothingMode) => spriteManager.setSpriteSmoothing(m),
      spriteAnimSpeed: spriteManager.getSpriteAnimSpeed(),
      setSpriteAnimSpeed: (s: SpriteAnimSpeed) => spriteManager.setSpriteAnimSpeed(s),
      cycleSpriteAnimSpeed: () => spriteManager.cycleSpriteAnimSpeed(),
      isScanningPublic: spriteManager.isScanningPublic(),
      scanProgress: spriteManager.getScanProgress(),
      scanPublicFolder: () => spriteManager.scanPublicFolder(),
      uploadLocalSprite: (key: string, file: File) =>
        spriteManager.uploadLocalSprite(key, file),
      uploadBatchFiles: (files: FileList | File[]) =>
        spriteManager.uploadBatchFiles(files),
      removeLocalSprite: (key: string) => spriteManager.removeLocalSprite(key),
      clearAllLocalSprites: () => spriteManager.clearAllLocalSprites(),
      stats: spriteManager.getStats(),
      version,
    }),
    [version],
  );
}
