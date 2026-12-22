import { useEffect, useMemo, useState } from 'react';
import {
  getSoundCatalogEntry,
  matchFilenameToSoundEntry,
  SOUND_CATALOG,
  SoundCatalogEntry,
} from './soundCatalog';
import { SoundCatalogKey } from './types';

export type SoundResolutionSource = 'local' | 'public' | 'none';

export interface StoredCustomSound {
  dataUrl: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  updatedAt: number;
  source?: 'local' | 'public';
}

export interface LocalSoundPublishItem {
  key: SoundCatalogKey;
  name: string;
  kind: 'sfx' | 'bgm';
  category: string;
  targetRelativePath: string;
  record: StoredCustomSound;
}

export interface LocalSoundPrefsSummary {
  hasChanges: boolean;
  customVolumeKeysCount: number;
  effectivePrefs: SoundPrefs;
}

export interface SoundPrefs {
  masterSfxVolume: number; // 0..1.5 (default 1.0)
  masterBgmVolume: number; // 0..1.5 (default 0.65)
  bgmEnabled: boolean;
  volumesByKey: Partial<Record<SoundCatalogKey, number>>; // 0..1.5 (default 1.0)
}

const IDB_NAME = 'bastion_sounds_v1';
const IDB_STORE = 'custom_sounds';
const PREFS_STORAGE_KEY = 'bastion_sound_prefs_v1';

const DEFAULT_PREFS: SoundPrefs = {
  masterSfxVolume: 1.0,
  masterBgmVolume: 0.65,
  bgmEnabled: true,
  volumesByKey: {},
};

function clampVolume(v: unknown, fallback = 1.0): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) return fallback;
  return Math.round(Math.max(0, Math.min(1.5, v)) * 100) / 100;
}

function sanitizeSoundPrefs(parsed?: Partial<SoundPrefs> | null): SoundPrefs {
  if (!parsed || typeof parsed !== 'object') {
    return { ...DEFAULT_PREFS, volumesByKey: {} };
  }
  const cleanVols: Partial<Record<SoundCatalogKey, number>> = {};
  if (parsed.volumesByKey && typeof parsed.volumesByKey === 'object') {
    for (const [k, val] of Object.entries(parsed.volumesByKey)) {
      const clamped = clampVolume(val, 1.0);
      if (Math.abs(clamped - 1.0) >= 0.005) {
        cleanVols[k as SoundCatalogKey] = clamped;
      }
    }
  }
  return {
    masterSfxVolume: clampVolume(parsed.masterSfxVolume, DEFAULT_PREFS.masterSfxVolume),
    masterBgmVolume: clampVolume(parsed.masterBgmVolume, DEFAULT_PREFS.masterBgmVolume),
    bgmEnabled: typeof parsed.bgmEnabled === 'boolean' ? parsed.bgmEnabled : true,
    volumesByKey: cleanVols,
  };
}

function areSoundPrefsEqual(a: SoundPrefs, b: SoundPrefs): boolean {
  if (
    Math.abs(a.masterSfxVolume - b.masterSfxVolume) >= 0.005 ||
    Math.abs(a.masterBgmVolume - b.masterBgmVolume) >= 0.005 ||
    a.bgmEnabled !== b.bgmEnabled
  ) {
    return false;
  }
  const keysA = Object.keys(a.volumesByKey);
  const keysB = Object.keys(b.volumesByKey);
  if (keysA.length !== keysB.length) return false;
  for (const k of keysA) {
    const va = a.volumesByKey[k as SoundCatalogKey] ?? 1.0;
    const vb = b.volumesByKey[k as SoundCatalogKey] ?? 1.0;
    if (Math.abs(va - vb) >= 0.005) return false;
  }
  return true;
}

function hasStoredLocalSoundPrefs(): boolean {
  try {
    return Boolean(localStorage.getItem(PREFS_STORAGE_KEY));
  } catch {
    return false;
  }
}

function loadSoundPrefs(): SoundPrefs {
  try {
    const raw = localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PREFS, volumesByKey: {} };
    const parsed = JSON.parse(raw) as Partial<SoundPrefs>;
    return sanitizeSoundPrefs(parsed);
  } catch {
    return { ...DEFAULT_PREFS, volumesByKey: {} };
  }
}

function saveSoundPrefs(prefs: SoundPrefs): void {
  try {
    localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage errors
  }
}

function clearStoredLocalSoundPrefs(): void {
  try {
    localStorage.removeItem(PREFS_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

function openSoundDb(): Promise<IDBDatabase | null> {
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

async function idbGetAllSounds(): Promise<Record<string, StoredCustomSound>> {
  const db = await openSoundDb();
  if (!db) return {};
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const store = tx.objectStore(IDB_STORE);
      const result: Record<string, StoredCustomSound> = {};
      const cursorReq = store.openCursor();
      cursorReq.onsuccess = () => {
        const cursor = cursorReq.result;
        if (cursor) {
          if (typeof cursor.key === 'string' && cursor.value && typeof cursor.value === 'object') {
            const val = cursor.value as Partial<StoredCustomSound>;
            if (typeof val.dataUrl === 'string' && val.dataUrl.startsWith('data:audio/')) {
              result[cursor.key] = {
                dataUrl: val.dataUrl,
                fileName: typeof val.fileName === 'string' ? val.fileName : `${cursor.key}.mp3`,
                mimeType: typeof val.mimeType === 'string' ? val.mimeType : 'audio/mpeg',
                sizeBytes: typeof val.sizeBytes === 'number' ? val.sizeBytes : val.dataUrl.length,
                updatedAt: typeof val.updatedAt === 'number' ? val.updatedAt : Date.now(),
              };
            }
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

async function idbPutSound(key: string, record: StoredCustomSound): Promise<void> {
  const db = await openSoundDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(record, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

async function idbDeleteSound(key: string): Promise<void> {
  const db = await openSoundDb();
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

async function idbClearAllSounds(): Promise<void> {
  const db = await openSoundDb();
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

function isSupportedAudioFile(file: File): boolean {
  if (file.type.startsWith('audio/')) return true;
  return /\.(mp3|wav|ogg|webm|m4a|aac|flac)$/i.test(file.name);
}

function readAudioFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        let dataUrl = reader.result;
        // Normalize octet-stream fallback when browser lacks MIME for .ogg/.m4a
        if (dataUrl.startsWith('data:application/octet-stream')) {
          const ext = file.name.split('.').pop()?.toLowerCase();
          const mime =
            ext === 'wav'
              ? 'audio/wav'
              : ext === 'ogg'
                ? 'audio/ogg'
                : ext === 'webm'
                  ? 'audio/webm'
                  : ext === 'm4a'
                    ? 'audio/mp4'
                    : 'audio/mpeg';
          dataUrl = dataUrl.replace('data:application/octet-stream', `data:${mime}`);
        }
        resolve(dataUrl);
      } else {
        reject(new Error('Falha ao ler arquivo de áudio.'));
      }
    };
    reader.onerror = () => reject(new Error('Erro de leitura do arquivo de áudio.'));
    reader.readAsDataURL(file);
  });
}

class SoundManager {
  private customSounds = new Map<SoundCatalogKey, StoredCustomSound>();
  private publicSounds = new Map<SoundCatalogKey, StoredCustomSound>();
  private prefs: SoundPrefs = loadSoundPrefs();
  private serverPrefs: SoundPrefs | null = null;
  private hasLocalPrefsOverride = hasStoredLocalSoundPrefs();
  private listeners = new Set<() => void>();
  private keyChangeListeners = new Set<(key: SoundCatalogKey | '*') => void>();
  private version = 0;
  private initialized = false;

  public init(): void {
    if (this.initialized) return;
    this.initialized = true;
    void this.hydrateFromIndexedDb();
    void this.loadPublicManifest();
  }

  private emit(changedKey: SoundCatalogKey | '*' = '*'): void {
    this.version += 1;
    for (const fn of this.keyChangeListeners) {
      fn(changedKey);
    }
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

  public onSoundChange(listener: (key: SoundCatalogKey | '*') => void): () => void {
    this.init();
    this.keyChangeListeners.add(listener);
    return () => {
      this.keyChangeListeners.delete(listener);
    };
  }

  public getVersion(): number {
    return this.version;
  }

  private async hydrateFromIndexedDb(): Promise<void> {
    const stored = await idbGetAllSounds();
    let changed = false;
    for (const [key, rec] of Object.entries(stored)) {
      const k = key as SoundCatalogKey;
      const withSource: StoredCustomSound = { ...rec, source: 'local' };
      if (this.customSounds.get(k)?.dataUrl !== withSource.dataUrl) {
        this.customSounds.set(k, withSource);
        changed = true;
      }
    }
    if (changed) this.emit('*');
  }

  public async loadPublicManifest(): Promise<number> {
    try {
      const res = await fetch('/sounds/manifest.json', { cache: 'no-cache' });
      if (!res.ok) return 0;
      const ct = (res.headers.get('content-type') ?? '').toLowerCase();
      if (!ct.includes('json')) return 0;
      const data = (await res.json()) as {
        files?: Record<
          string,
          {
            path?: string;
            fileName?: string;
            mimeType?: string;
            sizeBytes?: number;
            updatedAt?: number;
          }
        >;
        prefs?: Partial<SoundPrefs>;
      };

      let added = 0;
      let changed = false;

      if (data.files && typeof data.files === 'object') {
        for (const [rawKey, entry] of Object.entries(data.files)) {
          const key = rawKey as SoundCatalogKey;
          if (!getSoundCatalogEntry(key)) continue;
          if (!entry || typeof entry.path !== 'string' || !entry.path.trim()) continue;
          const cleanRel = entry.path.replace(/^\/+/, '').replace(/^sounds\//i, '');
          const publicUrl = `/sounds/${cleanRel}`;
          const rec: StoredCustomSound = {
            dataUrl: publicUrl,
            fileName:
              typeof entry.fileName === 'string' && entry.fileName.trim()
                ? entry.fileName
                : cleanRel.split('/').pop() ?? `${key}.mp3`,
            mimeType: typeof entry.mimeType === 'string' ? entry.mimeType : 'audio/mpeg',
            sizeBytes: typeof entry.sizeBytes === 'number' ? entry.sizeBytes : 0,
            updatedAt: typeof entry.updatedAt === 'number' ? entry.updatedAt : Date.now(),
            source: 'public',
          };
          const prev = this.publicSounds.get(key);
          if (!prev || prev.dataUrl !== rec.dataUrl || prev.updatedAt !== rec.updatedAt) {
            this.publicSounds.set(key, rec);
            added += 1;
            changed = true;
          }
        }
      }

      if (data.prefs && typeof data.prefs === 'object') {
        const cleanServerPrefs = sanitizeSoundPrefs(data.prefs);
        this.serverPrefs = cleanServerPrefs;
        if (!this.hasLocalPrefsOverride) {
          this.prefs = sanitizeSoundPrefs(cleanServerPrefs);
          changed = true;
        }
      }

      if (changed) this.emit('*');
      return added;
    } catch {
      return 0;
    }
  }

  public getSoundSource(key: SoundCatalogKey): SoundResolutionSource {
    this.init();
    if (this.customSounds.has(key)) return 'local';
    if (this.publicSounds.has(key)) return 'public';
    return 'none';
  }

  public getCustomSound(key: SoundCatalogKey): StoredCustomSound | null {
    this.init();
    return this.customSounds.get(key) ?? this.publicSounds.get(key) ?? null;
  }

  public hasCustomSound(key: SoundCatalogKey): boolean {
    this.init();
    return this.customSounds.has(key) || this.publicSounds.has(key);
  }

  /**
   * Resolves a sound key with optional fallback chain (e.g. skill_fire -> magic, bgm_prontera_meadow -> bgm_combat_default).
   * Returns the custom sound record & matched key if one exists, else null.
   */
  public resolveCustomWithFallback(
    key: SoundCatalogKey,
  ): { key: SoundCatalogKey; sound: StoredCustomSound } | null {
    this.init();
    const direct = this.getCustomSound(key);
    if (direct) return { key, sound: direct };

    const visited = new Set<SoundCatalogKey>([key]);
    let cursor = getSoundCatalogEntry(key)?.fallbackKey;
    while (cursor && !visited.has(cursor)) {
      visited.add(cursor);
      const found = this.getCustomSound(cursor);
      if (found) return { key: cursor, sound: found };
      cursor = getSoundCatalogEntry(cursor)?.fallbackKey;
    }
    return null;
  }

  public getSoundVolume(key: SoundCatalogKey): number {
    return this.prefs.volumesByKey[key] ?? 1.0;
  }

  public setSoundVolume(key: SoundCatalogKey, volume: number): void {
    const clamped = clampVolume(volume, 1.0);
    if ((this.prefs.volumesByKey[key] ?? 1.0) === clamped) return;
    const nextVols = { ...this.prefs.volumesByKey };
    if (Math.abs(clamped - 1.0) < 0.005) {
      delete nextVols[key];
    } else {
      nextVols[key] = clamped;
    }
    this.prefs = { ...this.prefs, volumesByKey: nextVols };
    this.hasLocalPrefsOverride = true;
    saveSoundPrefs(this.prefs);
    this.emit(key);
  }

  public resetSoundVolume(key: SoundCatalogKey): void {
    if (!(key in this.prefs.volumesByKey)) return;
    const nextVols = { ...this.prefs.volumesByKey };
    delete nextVols[key];
    this.prefs = { ...this.prefs, volumesByKey: nextVols };
    this.hasLocalPrefsOverride = true;
    saveSoundPrefs(this.prefs);
    this.emit(key);
  }

  public getMasterSfxVolume(): number {
    return this.prefs.masterSfxVolume;
  }

  public setMasterSfxVolume(volume: number): void {
    const clamped = clampVolume(volume, 1.0);
    if (this.prefs.masterSfxVolume === clamped) return;
    this.prefs = { ...this.prefs, masterSfxVolume: clamped };
    this.hasLocalPrefsOverride = true;
    saveSoundPrefs(this.prefs);
    this.emit('*');
  }

  public getMasterBgmVolume(): number {
    return this.prefs.masterBgmVolume;
  }

  public setMasterBgmVolume(volume: number): void {
    const clamped = clampVolume(volume, 0.65);
    if (this.prefs.masterBgmVolume === clamped) return;
    this.prefs = { ...this.prefs, masterBgmVolume: clamped };
    this.hasLocalPrefsOverride = true;
    saveSoundPrefs(this.prefs);
    this.emit('*');
  }

  public isBgmEnabled(): boolean {
    return this.prefs.bgmEnabled;
  }

  public setBgmEnabled(enabled: boolean): void {
    if (this.prefs.bgmEnabled === enabled) return;
    this.prefs = { ...this.prefs, bgmEnabled: enabled };
    this.hasLocalPrefsOverride = true;
    saveSoundPrefs(this.prefs);
    this.emit('*');
  }

  public async uploadLocalSound(
    key: SoundCatalogKey,
    file: File,
  ): Promise<StoredCustomSound> {
    if (!isSupportedAudioFile(file)) {
      throw new Error(`Formato não suportado (${file.name}). Use MP3, WAV, OGG, WebM ou M4A.`);
    }
    const dataUrl = await readAudioFileAsDataUrl(file);
    const record: StoredCustomSound = {
      dataUrl,
      fileName: file.name,
      mimeType: file.type || 'audio/mpeg',
      sizeBytes: file.size,
      updatedAt: Date.now(),
      source: 'local',
    };
    this.customSounds.set(key, record);
    await idbPutSound(key, record);
    this.emit(key);
    return record;
  }

  public async uploadBatchFiles(files: FileList | File[]): Promise<{
    matched: Array<{ fileName: string; entry: SoundCatalogEntry }>;
    unmatched: string[];
  }> {
    const fileArr = Array.from(files);
    const matched: Array<{ fileName: string; entry: SoundCatalogEntry }> = [];
    const unmatched: string[] = [];

    for (const file of fileArr) {
      if (!isSupportedAudioFile(file)) {
        unmatched.push(file.name);
        continue;
      }
      const entry = matchFilenameToSoundEntry(file.name);
      if (!entry) {
        unmatched.push(file.name);
        continue;
      }
      try {
        const dataUrl = await readAudioFileAsDataUrl(file);
        const record: StoredCustomSound = {
          dataUrl,
          fileName: file.name,
          mimeType: file.type || 'audio/mpeg',
          sizeBytes: file.size,
          updatedAt: Date.now(),
          source: 'local',
        };
        this.customSounds.set(entry.key, record);
        await idbPutSound(entry.key, record);
        matched.push({ fileName: file.name, entry });
      } catch {
        unmatched.push(file.name);
      }
    }

    if (matched.length > 0) {
      this.emit('*');
    }
    return { matched, unmatched };
  }

  public async removeLocalSound(key: SoundCatalogKey): Promise<void> {
    const hadCustom = this.customSounds.has(key);
    const hadVol = key in this.prefs.volumesByKey;
    if (!hadCustom && !hadVol) return;
    if (hadCustom) {
      this.customSounds.delete(key);
      await idbDeleteSound(key);
    }
    if (hadVol) {
      const nextVols = { ...this.prefs.volumesByKey };
      delete nextVols[key];
      this.prefs = { ...this.prefs, volumesByKey: nextVols };
      this.hasLocalPrefsOverride = true;
      saveSoundPrefs(this.prefs);
    }
    this.emit(key);
  }

  public async clearAllLocalSounds(): Promise<void> {
    this.customSounds.clear();
    this.prefs = this.serverPrefs
      ? sanitizeSoundPrefs(this.serverPrefs)
      : { ...DEFAULT_PREFS, volumesByKey: {} };
    this.hasLocalPrefsOverride = false;
    clearStoredLocalSoundPrefs();
    await idbClearAllSounds();
    this.emit('*');
  }

  public getLocalSoundItems(): LocalSoundPublishItem[] {
    this.init();
    const items: LocalSoundPublishItem[] = [];
    for (const [key, record] of this.customSounds.entries()) {
      const entry = getSoundCatalogEntry(key);
      if (!entry) continue;
      const extMatch = record.fileName.match(/\.([a-z0-9]+)$/i);
      const ext = extMatch ? `.${extMatch[1].toLowerCase()}` : '.mp3';
      items.push({
        key,
        name: entry.name,
        kind: entry.kind,
        category: entry.category,
        targetRelativePath: `${entry.kind}/${key}${ext}`,
        record,
      });
    }
    items.sort((a, b) => a.targetRelativePath.localeCompare(b.targetRelativePath));
    return items;
  }

  public getLocalSoundPrefsSummary(): LocalSoundPrefsSummary {
    this.init();
    const baseline = this.serverPrefs ?? DEFAULT_PREFS;
    const hasChanges = !areSoundPrefsEqual(this.prefs, baseline);
    return {
      hasChanges,
      customVolumeKeysCount: Object.keys(this.prefs.volumesByKey).length,
      effectivePrefs: sanitizeSoundPrefs(this.prefs),
    };
  }

  public async markSoundPublishedAndClearLocal(
    key: SoundCatalogKey,
    published: {
      publicUrl: string;
      fileName: string;
      mimeType: string;
      sizeBytes: number;
      updatedAt: number;
    },
  ): Promise<void> {
    this.publicSounds.set(key, {
      dataUrl: `${published.publicUrl}?v=${published.updatedAt}`,
      fileName: published.fileName,
      mimeType: published.mimeType,
      sizeBytes: published.sizeBytes,
      updatedAt: published.updatedAt,
      source: 'public',
    });
    this.customSounds.delete(key);
    await idbDeleteSound(key);
    this.emit(key);
  }

  public markSoundPrefsPublished(prefs: SoundPrefs): void {
    const clean = sanitizeSoundPrefs(prefs);
    this.serverPrefs = clean;
    this.prefs = sanitizeSoundPrefs(clean);
    this.hasLocalPrefsOverride = false;
    clearStoredLocalSoundPrefs();
    this.emit('*');
  }

  public getStats(): {
    total: number;
    customCount: number;
    localCount: number;
    publicCount: number;
    sfxTotal: number;
    sfxCustom: number;
    bgmTotal: number;
    bgmCustom: number;
    totalBytes: number;
    localBytes: number;
  } {
    this.init();
    let sfxTotal = 0;
    let sfxCustom = 0;
    let bgmTotal = 0;
    let bgmCustom = 0;
    let localCount = 0;
    let publicCount = 0;
    let totalBytes = 0;
    let localBytes = 0;

    for (const entry of SOUND_CATALOG) {
      const localRec = this.customSounds.get(entry.key);
      const publicRec = this.publicSounds.get(entry.key);
      const activeRec = localRec ?? publicRec;
      if (localRec) {
        localCount += 1;
        localBytes += localRec.sizeBytes;
      } else if (publicRec) {
        publicCount += 1;
      }
      if (entry.kind === 'bgm') {
        bgmTotal += 1;
        if (activeRec) {
          bgmCustom += 1;
          totalBytes += activeRec.sizeBytes;
        }
      } else {
        sfxTotal += 1;
        if (activeRec) {
          sfxCustom += 1;
          totalBytes += activeRec.sizeBytes;
        }
      }
    }

    return {
      total: SOUND_CATALOG.length,
      customCount: sfxCustom + bgmCustom,
      localCount,
      publicCount,
      sfxTotal,
      sfxCustom,
      bgmTotal,
      bgmCustom,
      totalBytes,
      localBytes,
    };
  }

  public exportLocalPackJson(): string {
    const payload = {
      schema: 'bastion_sound_pack_v1',
      exportedAt: new Date().toISOString(),
      count: this.customSounds.size,
      prefs: this.prefs,
      sounds: Object.fromEntries(this.customSounds.entries()),
    };
    return JSON.stringify(payload, null, 2);
  }

  public async importLocalPackJson(jsonText: string): Promise<number> {
    const parsed = JSON.parse(jsonText) as {
      prefs?: Partial<SoundPrefs>;
      sounds?: Record<string, StoredCustomSound | string>;
    };
    if (!parsed || typeof parsed.sounds !== 'object' || !parsed.sounds) {
      throw new Error('Arquivo JSON inválido (campo "sounds" não encontrado).');
    }

    let imported = 0;
    for (const [rawKey, rawVal] of Object.entries(parsed.sounds)) {
      const key = rawKey as SoundCatalogKey;
      if (!getSoundCatalogEntry(key)) continue;

      if (typeof rawVal === 'string' && rawVal.startsWith('data:audio/')) {
        const rec: StoredCustomSound = {
          dataUrl: rawVal,
          fileName: `${key}.mp3`,
          mimeType: 'audio/mpeg',
          sizeBytes: rawVal.length,
          updatedAt: Date.now(),
        };
        this.customSounds.set(key, rec);
        await idbPutSound(key, rec);
        imported += 1;
      } else if (
        rawVal &&
        typeof rawVal === 'object' &&
        typeof rawVal.dataUrl === 'string' &&
        rawVal.dataUrl.startsWith('data:audio/')
      ) {
        const rec: StoredCustomSound = {
          dataUrl: rawVal.dataUrl,
          fileName: typeof rawVal.fileName === 'string' ? rawVal.fileName : `${key}.mp3`,
          mimeType: typeof rawVal.mimeType === 'string' ? rawVal.mimeType : 'audio/mpeg',
          sizeBytes: typeof rawVal.sizeBytes === 'number' ? rawVal.sizeBytes : rawVal.dataUrl.length,
          updatedAt: typeof rawVal.updatedAt === 'number' ? rawVal.updatedAt : Date.now(),
        };
        this.customSounds.set(key, rec);
        await idbPutSound(key, rec);
        imported += 1;
      }
    }

    if (parsed.prefs && typeof parsed.prefs === 'object') {
      const mergedVols = { ...this.prefs.volumesByKey };
      if (parsed.prefs.volumesByKey && typeof parsed.prefs.volumesByKey === 'object') {
        for (const [k, v] of Object.entries(parsed.prefs.volumesByKey)) {
          mergedVols[k as SoundCatalogKey] = clampVolume(v, 1.0);
        }
      }
      this.prefs = {
        masterSfxVolume: clampVolume(parsed.prefs.masterSfxVolume, this.prefs.masterSfxVolume),
        masterBgmVolume: clampVolume(parsed.prefs.masterBgmVolume, this.prefs.masterBgmVolume),
        bgmEnabled:
          typeof parsed.prefs.bgmEnabled === 'boolean'
            ? parsed.prefs.bgmEnabled
            : this.prefs.bgmEnabled,
        volumesByKey: mergedVols,
      };
      saveSoundPrefs(this.prefs);
    }

    this.emit('*');
    return imported;
  }

  public exportChecklistCsv(): string {
    const rows: string[] = [
      'status,tipo,categoria,nome,chave,arquivo_sugerido,volume_pct,quando_toca',
    ];
    const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
    for (const entry of SOUND_CATALOG) {
      const custom = this.customSounds.get(entry.key);
      const volPct = Math.round(this.getSoundVolume(entry.key) * 100);
      const status = custom
        ? 'PERSONALIZADO'
        : entry.hasOriginalProcedural
          ? 'ORIGINAL'
          : 'SILENCIO_PADRAO';
      rows.push(
        [
          esc(status),
          esc(entry.kind === 'bgm' ? 'TRILHA_BGM' : 'EFEITO_SFX'),
          esc(entry.category),
          esc(entry.name),
          esc(entry.key),
          esc(entry.expectedFilename),
          esc(`${volPct}%`),
          esc(entry.whenItPlays),
        ].join(','),
      );
    }
    return rows.join('\n');
  }
}

export const soundManager = new SoundManager();

export function useSoundStore() {
  const [version, setVersion] = useState(() => soundManager.getVersion());

  useEffect(() => {
    const current = soundManager.getVersion();
    setVersion((prev) => (prev === current ? prev : current));
    return soundManager.subscribe(() => {
      setVersion(soundManager.getVersion());
    });
  }, []);

  return useMemo(
    () => ({
      getCustomSound: (key: SoundCatalogKey) => soundManager.getCustomSound(key),
      getSoundSource: (key: SoundCatalogKey) => soundManager.getSoundSource(key),
      hasCustomSound: (key: SoundCatalogKey) => soundManager.hasCustomSound(key),
      getSoundVolume: (key: SoundCatalogKey) => soundManager.getSoundVolume(key),
      setSoundVolume: (key: SoundCatalogKey, vol: number) => soundManager.setSoundVolume(key, vol),
      resetSoundVolume: (key: SoundCatalogKey) => soundManager.resetSoundVolume(key),
      masterSfxVolume: soundManager.getMasterSfxVolume(),
      setMasterSfxVolume: (v: number) => soundManager.setMasterSfxVolume(v),
      masterBgmVolume: soundManager.getMasterBgmVolume(),
      setMasterBgmVolume: (v: number) => soundManager.setMasterBgmVolume(v),
      bgmEnabled: soundManager.isBgmEnabled(),
      setBgmEnabled: (b: boolean) => soundManager.setBgmEnabled(b),
      uploadLocalSound: (key: SoundCatalogKey, file: File) =>
        soundManager.uploadLocalSound(key, file),
      uploadBatchFiles: (files: FileList | File[]) => soundManager.uploadBatchFiles(files),
      removeLocalSound: (key: SoundCatalogKey) => soundManager.removeLocalSound(key),
      clearAllLocalSounds: () => soundManager.clearAllLocalSounds(),
      stats: soundManager.getStats(),
      version,
    }),
    [version],
  );
}
