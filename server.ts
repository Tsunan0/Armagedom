import crypto from 'crypto';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import fs from 'fs';
import fsp from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

const PUBLIC_DIR = path.resolve(__dirname, 'public');
const SPRITES_DIR = path.resolve(PUBLIC_DIR, 'sprites');
const SOUNDS_DIR = path.resolve(PUBLIC_DIR, 'sounds');
const SPRITES_MANIFEST_PATH = path.resolve(SPRITES_DIR, 'manifest.json');
const SOUNDS_MANIFEST_PATH = path.resolve(SOUNDS_DIR, 'manifest.json');
const DIST_DIR = path.resolve(__dirname, 'dist');

const MAX_IMAGE_BYTES = 25 * 1024 * 1024; // 25 MB per sprite sheet
const MAX_AUDIO_BYTES = 30 * 1024 * 1024; // 30 MB per audio track

const SPRITE_KEY_RE = /^[a-z0-9:_-]{2,120}$/i;
const SPRITE_REL_PATH_RE = /^[a-z0-9_/-]{2,160}\.(png|webp|jpg|jpeg|gif)$/i;
const SOUND_KEY_RE = /^[a-z0-9_]{2,80}$/;

const IMAGE_DATA_URL_RE =
  /^data:(image\/(?:png|webp|jpeg|jpg|gif));base64,([A-Za-z0-9+/=\r\n]+)$/;
const AUDIO_DATA_URL_RE =
  /^data:(audio\/(?:mpeg|mp3|wav|x-wav|wave|ogg|webm|mp4|x-m4a|aac|flac|x-flac))(?:;[a-z0-9=._-]+)?;base64,([A-Za-z0-9+/=\r\n]+)$/i;

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const VALID_ANIM_STATES = new Set(['idle', 'walk', 'attack', 'skill', 'hit', 'dead']);
const VALID_CAMERA_DIRS = new Set(['S', 'SW', 'W', 'NW', 'N', 'NE', 'E', 'SE']);
const MAX_FRAME_FLIP_SPRITES = 500;
const MAX_FRAME_FLIP_INDEX = 64;

type ServerSpriteFrameFlips = Record<string, Record<string, number[]>>;

interface SpriteManifestFile {
  description: string;
  files: string[];
  filesByKey?: Record<string, string>;
  headOffsets?: Record<string, unknown>;
  monsterSlicerConfigs?: Record<string, unknown>;
  frameFlips?: Record<string, ServerSpriteFrameFlips>;
  updatedAt?: string;
}

interface PublishedSoundEntry {
  path: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  updatedAt: number;
}

interface SoundManifestFile {
  description: string;
  files: Record<string, PublishedSoundEntry>;
  prefs?: {
    masterSfxVolume: number;
    masterBgmVolume: number;
    bgmEnabled: boolean;
    volumesByKey: Record<string, number>;
  };
  updatedAt?: string;
}

let writeQueue: Promise<void> = Promise.resolve();
function withWriteLock<T>(task: () => Promise<T>): Promise<T> {
  const next = writeQueue.then(task, task);
  writeQueue = next.then(
    () => undefined,
    () => undefined,
  );
  return next;
}

function resolveConfinedPath(baseDir: string, relPath: string): string | null {
  if (!relPath || relPath.includes('\0') || relPath.includes('\\')) return null;
  const cleaned = relPath.replace(/^\/+/, '');
  if (!cleaned || cleaned.split('/').some((seg) => seg === '' || seg === '.' || seg === '..')) {
    return null;
  }
  const resolved = path.resolve(baseDir, cleaned);
  if (!resolved.startsWith(baseDir + path.sep)) return null;
  return resolved;
}

function hasValidImageMagicBytes(buf: Buffer, mime: string): boolean {
  if (buf.length < 12) return false;
  if (mime === 'image/png') {
    return (
      buf[0] === 0x89 &&
      buf[1] === 0x50 &&
      buf[2] === 0x4e &&
      buf[3] === 0x47
    );
  }
  if (mime === 'image/webp') {
    return (
      buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buf.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  if (mime === 'image/jpeg' || mime === 'image/jpg') {
    return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  }
  if (mime === 'image/gif') {
    const hdr = buf.subarray(0, 6).toString('ascii');
    return hdr === 'GIF87a' || hdr === 'GIF89a';
  }
  return false;
}

function mimeToImageExt(mime: string): string {
  switch (mime) {
    case 'image/webp':
      return '.webp';
    case 'image/jpeg':
    case 'image/jpg':
      return '.jpg';
    case 'image/gif':
      return '.gif';
    default:
      return '.png';
  }
}

function mimeToAudioExt(mime: string): string {
  switch (mime) {
    case 'audio/wav':
    case 'audio/x-wav':
    case 'audio/wave':
      return '.wav';
    case 'audio/ogg':
      return '.ogg';
    case 'audio/webm':
      return '.webm';
    case 'audio/mp4':
    case 'audio/x-m4a':
      return '.m4a';
    case 'audio/aac':
      return '.aac';
    case 'audio/flac':
    case 'audio/x-flac':
      return '.flac';
    default:
      return '.mp3';
  }
}

function normalizeAudioMime(mime: string): string {
  if (mime === 'audio/mp3') return 'audio/mpeg';
  if (mime === 'audio/x-wav' || mime === 'audio/wave') return 'audio/wav';
  if (mime === 'audio/x-m4a') return 'audio/mp4';
  if (mime === 'audio/x-flac') return 'audio/flac';
  return mime;
}

function stripForbiddenKeysDeep(value: unknown, depth = 0): unknown {
  if (depth > 8 || value === null || value === undefined) return value;
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : 0;
  }
  if (typeof value === 'boolean' || typeof value === 'string') {
    return value;
  }
  if (Array.isArray(value)) {
    return value.slice(0, 200).map((item) => stripForbiddenKeysDeep(item, depth + 1));
  }
  if (typeof value === 'object') {
    const clean: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (FORBIDDEN_KEYS.has(k) || k.length > 120) continue;
      clean[k] = stripForbiddenKeysDeep(v, depth + 1);
    }
    return clean;
  }
  return undefined;
}

function clampVolume(v: unknown, fallback: number): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) return fallback;
  return Math.round(Math.max(0, Math.min(1.5, v)) * 100) / 100;
}

function sanitizeFrameFlipsPayload(raw: unknown): Record<string, ServerSpriteFrameFlips> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const clean: Record<string, ServerSpriteFrameFlips> = {};
  let spriteCount = 0;

  for (const [spriteKey, animMapRaw] of Object.entries(raw as Record<string, unknown>)) {
    if (spriteCount >= MAX_FRAME_FLIP_SPRITES) break;
    if (FORBIDDEN_KEYS.has(spriteKey) || !SPRITE_KEY_RE.test(spriteKey)) continue;
    if (!animMapRaw || typeof animMapRaw !== 'object' || Array.isArray(animMapRaw)) continue;

    const cleanAnims: ServerSpriteFrameFlips = {};
    for (const [animKey, dirMapRaw] of Object.entries(animMapRaw as Record<string, unknown>)) {
      if (!VALID_ANIM_STATES.has(animKey)) continue;
      if (!dirMapRaw || typeof dirMapRaw !== 'object' || Array.isArray(dirMapRaw)) continue;

      const cleanDirs: Record<string, number[]> = {};
      for (const [dirKey, indicesRaw] of Object.entries(dirMapRaw as Record<string, unknown>)) {
        if (!VALID_CAMERA_DIRS.has(dirKey) || !Array.isArray(indicesRaw)) continue;
        const uniq = new Set<number>();
        for (const item of indicesRaw) {
          if (
            typeof item === 'number' &&
            Number.isInteger(item) &&
            item >= 0 &&
            item <= MAX_FRAME_FLIP_INDEX
          ) {
            uniq.add(item);
          }
        }
        if (uniq.size > 0) {
          cleanDirs[dirKey] = Array.from(uniq).sort((a, b) => a - b);
        }
      }

      if (Object.keys(cleanDirs).length > 0) {
        cleanAnims[animKey] = cleanDirs;
      }
    }

    if (Object.keys(cleanAnims).length > 0) {
      clean[spriteKey] = cleanAnims;
      spriteCount += 1;
    }
  }

  return clean;
}

async function atomicWriteFile(filePath: string, data: Buffer | string): Promise<void> {
  await fsp.mkdir(path.dirname(filePath), { recursive: true });
  const tmpPath = `${filePath}.tmp-${crypto.randomBytes(6).toString('hex')}`;
  await fsp.writeFile(tmpPath, data);
  await fsp.rename(tmpPath, filePath);
}

async function readSpriteManifest(): Promise<SpriteManifestFile> {
  try {
    const raw = await fsp.readFile(SPRITES_MANIFEST_PATH, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<SpriteManifestFile>;
    return {
      description:
        typeof parsed.description === 'string'
          ? parsed.description
          : 'Manifesto de sprites publicados na pasta public/sprites/.',
      files: Array.isArray(parsed.files)
        ? parsed.files.filter((f): f is string => typeof f === 'string' && f.trim().length > 0)
        : [],
      filesByKey:
        parsed.filesByKey && typeof parsed.filesByKey === 'object'
          ? { ...(parsed.filesByKey as Record<string, string>) }
          : {},
      headOffsets:
        parsed.headOffsets && typeof parsed.headOffsets === 'object'
          ? (parsed.headOffsets as Record<string, unknown>)
          : undefined,
      monsterSlicerConfigs:
        parsed.monsterSlicerConfigs && typeof parsed.monsterSlicerConfigs === 'object'
          ? (parsed.monsterSlicerConfigs as Record<string, unknown>)
          : undefined,
      frameFlips:
        parsed.frameFlips && typeof parsed.frameFlips === 'object'
          ? sanitizeFrameFlipsPayload(parsed.frameFlips)
          : undefined,
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : undefined,
    };
  } catch {
    return {
      description: 'Manifesto de sprites publicados na pasta public/sprites/.',
      files: [],
      filesByKey: {},
    };
  }
}

async function readSoundManifest(): Promise<SoundManifestFile> {
  try {
    const raw = await fsp.readFile(SOUNDS_MANIFEST_PATH, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<SoundManifestFile>;
    const cleanFiles: Record<string, PublishedSoundEntry> = {};
    if (parsed.files && typeof parsed.files === 'object') {
      for (const [k, v] of Object.entries(parsed.files)) {
        if (
          SOUND_KEY_RE.test(k) &&
          v &&
          typeof v === 'object' &&
          typeof (v as PublishedSoundEntry).path === 'string'
        ) {
          cleanFiles[k] = v as PublishedSoundEntry;
        }
      }
    }
    return {
      description:
        typeof parsed.description === 'string'
          ? parsed.description
          : 'Manifesto de sons e trilhas publicados na pasta public/sounds/.',
      files: cleanFiles,
      prefs: parsed.prefs,
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : undefined,
    };
  } catch {
    return {
      description: 'Manifesto de sons e trilhas publicados na pasta public/sounds/.',
      files: {},
    };
  }
}

async function checkPublicWritable(): Promise<boolean> {
  try {
    await fsp.mkdir(SPRITES_DIR, { recursive: true });
    await fsp.mkdir(SOUNDS_DIR, { recursive: true });
    await fsp.access(SPRITES_DIR, fs.constants.W_OK);
    await fsp.access(SOUNDS_DIR, fs.constants.W_OK);
    return true;
  } catch {
    return false;
  }
}

function requireSameOriginWrite(req: Request, res: Response, next: NextFunction): void {
  const requestedWith = req.get('x-requested-with');
  if (requestedWith !== 'BastionAssetSync') {
    res.status(403).json({ error: 'Cabeçalho de sincronização ausente ou inválido.' });
    return;
  }

  const origin = req.get('origin');
  if (origin) {
    try {
      const originHost = new URL(origin).host.toLowerCase();
      const forwardedHost = (req.get('x-forwarded-host') || '').split(',')[0].trim().toLowerCase();
      const directHost = (req.get('host') || '').toLowerCase();
      if (originHost !== forwardedHost && originHost !== directHost) {
        res.status(403).json({ error: 'Origem não autorizada para escrita de assets.' });
        return;
      }
    } catch {
      res.status(403).json({ error: 'Cabeçalho Origin inválido.' });
      return;
    }
  }

  next();
}

async function startServer(): Promise<void> {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  // Health & asset publishing status
  app.get('/api/assets/status', async (_req: Request, res: Response) => {
    try {
      const writable = await checkPublicWritable();
      const spriteManifest = await readSpriteManifest();
      const soundManifest = await readSoundManifest();

      // Count actual existing files referenced in the manifests
      let existingSprites = 0;
      for (const rel of spriteManifest.files) {
        const resolved = resolveConfinedPath(SPRITES_DIR, rel);
        if (resolved && fs.existsSync(resolved)) {
          existingSprites += 1;
        }
      }
      let existingSounds = 0;
      for (const entry of Object.values(soundManifest.files)) {
        const resolved = resolveConfinedPath(SOUNDS_DIR, entry.path);
        if (resolved && fs.existsSync(resolved)) {
          existingSounds += 1;
        }
      }

      res.setHeader('Cache-Control', 'no-store');
      res.json({
        writable,
        publicSpritesCount: existingSprites,
        publicSoundsCount: existingSounds,
        hasHeadOffsets: Boolean(
          spriteManifest.headOffsets && Object.keys(spriteManifest.headOffsets).length > 0,
        ),
        hasMonsterSlicerConfigs: Boolean(
          spriteManifest.monsterSlicerConfigs &&
            Object.keys(spriteManifest.monsterSlicerConfigs).length > 0,
        ),
        hasFrameFlips: Boolean(
          spriteManifest.frameFlips && Object.keys(spriteManifest.frameFlips).length > 0,
        ),
        hasSoundPrefs: Boolean(soundManifest.prefs),
      });
    } catch (err) {
      console.error('[AssetServer] status error:', err);
      res.status(500).json({ error: 'Falha ao consultar status do servidor de assets.' });
    }
  });

  // Publish a single sprite binary + update public/sprites/manifest.json
  app.post(
    '/api/assets/sprite',
    requireSameOriginWrite,
    express.json({ limit: '40mb' }),
    async (req: Request, res: Response) => {
      try {
        const body = req.body as {
          key?: unknown;
          relativePath?: unknown;
          dataUrl?: unknown;
        };

        if (
          typeof body?.key !== 'string' ||
          typeof body?.relativePath !== 'string' ||
          typeof body?.dataUrl !== 'string'
        ) {
          res.status(400).json({ error: 'Parâmetros obrigatórios ausentes (key, relativePath, dataUrl).' });
          return;
        }

        const key = body.key.trim();
        if (!SPRITE_KEY_RE.test(key)) {
          res.status(400).json({ error: 'Chave de sprite inválida.' });
          return;
        }

        // Normalize relative path (strip optional leading public/sprites/ or sprites/)
        const rawRel = body.relativePath
          .trim()
          .replace(/^\/+/, '')
          .replace(/^public\/sprites\//i, '')
          .replace(/^sprites\//i, '');
        if (!SPRITE_REL_PATH_RE.test(rawRel)) {
          res.status(400).json({ error: 'Caminho relativo de sprite inválido.' });
          return;
        }

        const dataMatch = IMAGE_DATA_URL_RE.exec(body.dataUrl.trim());
        if (!dataMatch) {
          res.status(400).json({ error: 'Formato de imagem não suportado. Use PNG, WebP, JPEG ou GIF.' });
          return;
        }

        const mime = dataMatch[1].toLowerCase();
        const base64Payload = dataMatch[2].replace(/\s+/g, '');
        const buffer = Buffer.from(base64Payload, 'base64');
        if (buffer.byteLength === 0 || buffer.byteLength > MAX_IMAGE_BYTES) {
          res.status(413).json({ error: 'Imagem vazia ou acima do limite de 25 MB.' });
          return;
        }

        if (!hasValidImageMagicBytes(buffer, mime)) {
          res.status(400).json({ error: 'Conteúdo binário da imagem não corresponde ao formato informado.' });
          return;
        }

        const finalExt = mimeToImageExt(mime);
        const finalRelPath = rawRel.replace(/\.(png|webp|jpg|jpeg|gif)$/i, finalExt);
        const targetAbsPath = resolveConfinedPath(SPRITES_DIR, finalRelPath);
        if (!targetAbsPath) {
          res.status(400).json({ error: 'Caminho de destino fora da pasta public/sprites/.' });
          return;
        }

        const result = await withWriteLock(async () => {
          const writable = await checkPublicWritable();
          if (!writable) {
            throw Object.assign(new Error('Pasta public/sprites/ está somente leitura neste ambiente.'), {
              statusCode: 503,
            });
          }

          const manifest = await readSpriteManifest();
          const prevRel = manifest.filesByKey?.[key];

          await atomicWriteFile(targetAbsPath, buffer);

          // Remove stale extension file for the same key if extension changed (e.g. .png -> .webp)
          if (prevRel && prevRel !== finalRelPath) {
            const prevAbs = resolveConfinedPath(SPRITES_DIR, prevRel);
            if (prevAbs && fs.existsSync(prevAbs)) {
              await fsp.unlink(prevAbs).catch(() => undefined);
            }
          }

          const fileSet = new Set(manifest.files);
          if (prevRel && prevRel !== finalRelPath) {
            fileSet.delete(prevRel);
          }
          // Prune entries in manifest.files that no longer exist on disk (e.g. placeholder sample paths)
          for (const existingRel of Array.from(fileSet)) {
            const existingAbs = resolveConfinedPath(SPRITES_DIR, existingRel);
            if (!existingAbs || !fs.existsSync(existingAbs)) {
              fileSet.delete(existingRel);
            }
          }
          fileSet.add(finalRelPath);

          const nextFilesByKey: Record<string, string> = {
            ...(manifest.filesByKey ?? {}),
            [key]: finalRelPath,
          };

          const nextManifest: SpriteManifestFile = {
            ...manifest,
            files: Array.from(fileSet).sort(),
            filesByKey: nextFilesByKey,
            updatedAt: new Date().toISOString(),
          };
          await atomicWriteFile(
            SPRITES_MANIFEST_PATH,
            `${JSON.stringify(nextManifest, null, 2)}\n`,
          );

          return {
            ok: true,
            key,
            relativePath: finalRelPath,
            publicUrl: `/sprites/${finalRelPath}`,
            sizeBytes: buffer.byteLength,
          };
        });

        res.json(result);
      } catch (err) {
        const statusCode =
          typeof (err as { statusCode?: unknown })?.statusCode === 'number'
            ? (err as { statusCode: number }).statusCode
            : 500;
        const message =
          err instanceof Error ? err.message : 'Erro interno ao gravar sprite no servidor.';
        if (statusCode >= 500) {
          console.error('[AssetServer] sprite write error:', err);
        }
        res.status(statusCode).json({ error: message });
      }
    },
  );

  // Publish a single audio binary + update public/sounds/manifest.json
  app.post(
    '/api/assets/sound',
    requireSameOriginWrite,
    express.json({ limit: '45mb' }),
    async (req: Request, res: Response) => {
      try {
        const body = req.body as {
          key?: unknown;
          kind?: unknown;
          dataUrl?: unknown;
          fileName?: unknown;
        };

        if (
          typeof body?.key !== 'string' ||
          (body?.kind !== 'sfx' && body?.kind !== 'bgm') ||
          typeof body?.dataUrl !== 'string'
        ) {
          res.status(400).json({ error: 'Parâmetros obrigatórios ausentes (key, kind, dataUrl).' });
          return;
        }

        const key = body.key.trim();
        if (!SOUND_KEY_RE.test(key)) {
          res.status(400).json({ error: 'Chave de áudio inválida.' });
          return;
        }

        const dataMatch = AUDIO_DATA_URL_RE.exec(body.dataUrl.trim());
        if (!dataMatch) {
          res.status(400).json({
            error: 'Formato de áudio não suportado. Use MP3, WAV, OGG, WebM, M4A, AAC ou FLAC.',
          });
          return;
        }

        const rawMime = dataMatch[1].toLowerCase();
        const mime = normalizeAudioMime(rawMime);
        const base64Payload = dataMatch[2].replace(/\s+/g, '');
        const buffer = Buffer.from(base64Payload, 'base64');
        if (buffer.byteLength === 0 || buffer.byteLength > MAX_AUDIO_BYTES) {
          res.status(413).json({ error: 'Arquivo de áudio vazio ou acima do limite de 30 MB.' });
          return;
        }

        const ext = mimeToAudioExt(rawMime);
        const relPath = `${body.kind}/${key}${ext}`;
        const targetAbsPath = resolveConfinedPath(SOUNDS_DIR, relPath);
        if (!targetAbsPath) {
          res.status(400).json({ error: 'Caminho de destino fora da pasta public/sounds/.' });
          return;
        }

        const rawFileName =
          typeof body.fileName === 'string' && body.fileName.trim().length > 0
            ? path.basename(body.fileName.trim()).slice(0, 140)
            : `${key}${ext}`;

        const result = await withWriteLock(async () => {
          const writable = await checkPublicWritable();
          if (!writable) {
            throw Object.assign(new Error('Pasta public/sounds/ está somente leitura neste ambiente.'), {
              statusCode: 503,
            });
          }

          const manifest = await readSoundManifest();
          const prevEntry = manifest.files[key];

          await atomicWriteFile(targetAbsPath, buffer);

          if (prevEntry && prevEntry.path !== relPath) {
            const prevAbs = resolveConfinedPath(SOUNDS_DIR, prevEntry.path);
            if (prevAbs && fs.existsSync(prevAbs)) {
              await fsp.unlink(prevAbs).catch(() => undefined);
            }
          }

          const updatedAt = Date.now();
          const publishedEntry: PublishedSoundEntry = {
            path: relPath,
            fileName: rawFileName,
            mimeType: mime,
            sizeBytes: buffer.byteLength,
            updatedAt,
          };

          const nextManifest: SoundManifestFile = {
            ...manifest,
            files: {
              ...manifest.files,
              [key]: publishedEntry,
            },
            updatedAt: new Date().toISOString(),
          };

          await atomicWriteFile(
            SOUNDS_MANIFEST_PATH,
            `${JSON.stringify(nextManifest, null, 2)}\n`,
          );

          return {
            ok: true,
            key,
            relativePath: relPath,
            publicUrl: `/sounds/${relPath}`,
            fileName: rawFileName,
            mimeType: mime,
            sizeBytes: buffer.byteLength,
            updatedAt,
          };
        });

        res.json(result);
      } catch (err) {
        const statusCode =
          typeof (err as { statusCode?: unknown })?.statusCode === 'number'
            ? (err as { statusCode: number }).statusCode
            : 500;
        const message =
          err instanceof Error ? err.message : 'Erro interno ao gravar áudio no servidor.';
        if (statusCode >= 500) {
          console.error('[AssetServer] sound write error:', err);
        }
        res.status(statusCode).json({ error: message });
      }
    },
  );

  // Publish local calibrations (head anchor offsets, monster slicer configs, sound volume/BGM prefs)
  app.post(
    '/api/assets/calibrations',
    requireSameOriginWrite,
    express.json({ limit: '2mb' }),
    async (req: Request, res: Response) => {
      try {
        const body = req.body as {
          headOffsets?: unknown;
          monsterSlicerConfigs?: unknown;
          frameFlips?: unknown;
          soundPrefs?: unknown;
        };

        const result = await withWriteLock(async () => {
          const writable = await checkPublicWritable();
          if (!writable) {
            throw Object.assign(new Error('Pasta public/ está somente leitura neste ambiente.'), {
              statusCode: 503,
            });
          }

          let savedHeadOffsetsCount = 0;
          let savedMonsterSlicerCount = 0;
          let savedFrameFlipsCount = 0;
          let savedSoundPrefs = false;

          const hasSpritePayload =
            (body.headOffsets && typeof body.headOffsets === 'object') ||
            (body.monsterSlicerConfigs && typeof body.monsterSlicerConfigs === 'object') ||
            (body.frameFlips && typeof body.frameFlips === 'object' && !Array.isArray(body.frameFlips));

          if (hasSpritePayload) {
            const manifest = await readSpriteManifest();
            if (body.headOffsets && typeof body.headOffsets === 'object') {
              const cleanHeads = stripForbiddenKeysDeep(body.headOffsets) as Record<
                string,
                unknown
              >;
              manifest.headOffsets = cleanHeads;
              savedHeadOffsetsCount = Object.keys(cleanHeads).length;
            }
            if (body.monsterSlicerConfigs && typeof body.monsterSlicerConfigs === 'object') {
              const cleanSlicers = stripForbiddenKeysDeep(body.monsterSlicerConfigs) as Record<
                string,
                unknown
              >;
              manifest.monsterSlicerConfigs = cleanSlicers;
              savedMonsterSlicerCount = Object.keys(cleanSlicers).length;
            }
            if (
              body.frameFlips &&
              typeof body.frameFlips === 'object' &&
              !Array.isArray(body.frameFlips)
            ) {
              const cleanFlips = sanitizeFrameFlipsPayload(body.frameFlips);
              manifest.frameFlips = cleanFlips;
              savedFrameFlipsCount = Object.keys(cleanFlips).length;
            }
            manifest.updatedAt = new Date().toISOString();
            await atomicWriteFile(
              SPRITES_MANIFEST_PATH,
              `${JSON.stringify(manifest, null, 2)}\n`,
            );
          }

          if (body.soundPrefs && typeof body.soundPrefs === 'object') {
            const rawPrefs = body.soundPrefs as {
              masterSfxVolume?: unknown;
              masterBgmVolume?: unknown;
              bgmEnabled?: unknown;
              volumesByKey?: unknown;
            };
            const cleanVols: Record<string, number> = {};
            if (rawPrefs.volumesByKey && typeof rawPrefs.volumesByKey === 'object') {
              for (const [k, v] of Object.entries(
                rawPrefs.volumesByKey as Record<string, unknown>,
              )) {
                if (SOUND_KEY_RE.test(k)) {
                  const clamped = clampVolume(v, 1.0);
                  if (Math.abs(clamped - 1.0) >= 0.005) {
                    cleanVols[k] = clamped;
                  }
                }
              }
            }
            const soundManifest = await readSoundManifest();
            soundManifest.prefs = {
              masterSfxVolume: clampVolume(rawPrefs.masterSfxVolume, 1.0),
              masterBgmVolume: clampVolume(rawPrefs.masterBgmVolume, 0.65),
              bgmEnabled: typeof rawPrefs.bgmEnabled === 'boolean' ? rawPrefs.bgmEnabled : true,
              volumesByKey: cleanVols,
            };
            soundManifest.updatedAt = new Date().toISOString();
            await atomicWriteFile(
              SOUNDS_MANIFEST_PATH,
              `${JSON.stringify(soundManifest, null, 2)}\n`,
            );
            savedSoundPrefs = true;
          }

          return {
            ok: true,
            savedHeadOffsetsCount,
            savedMonsterSlicerCount,
            savedFrameFlipsCount,
            savedSoundPrefs,
          };
        });

        res.json(result);
      } catch (err) {
        const statusCode =
          typeof (err as { statusCode?: unknown })?.statusCode === 'number'
            ? (err as { statusCode: number }).statusCode
            : 500;
        const message =
          err instanceof Error ? err.message : 'Erro interno ao gravar calibrações no servidor.';
        if (statusCode >= 500) {
          console.error('[AssetServer] calibrations write error:', err);
        }
        res.status(statusCode).json({ error: message });
      }
    },
  );

  // Serve newly published sprites & sounds directly from disk with no-cache on manifests
  app.use(
    '/sprites',
    express.static(SPRITES_DIR, {
      etag: true,
      setHeaders(res, filePath) {
        if (filePath.endsWith('manifest.json')) {
          res.setHeader('Cache-Control', 'no-store');
        }
      },
    }),
  );
  app.use(
    '/sounds',
    express.static(SOUNDS_DIR, {
      etag: true,
      setHeaders(res, filePath) {
        if (filePath.endsWith('manifest.json')) {
          res.setHeader('Cache-Control', 'no-store');
        }
      },
    }),
  );

  if (IS_PROD) {
    app.use(express.static(DIST_DIR));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(DIST_DIR, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[BastionServer] Listening on http://0.0.0.0:${PORT} (${IS_PROD ? 'prod' : 'dev'})`);
  });
}

void startServer();
