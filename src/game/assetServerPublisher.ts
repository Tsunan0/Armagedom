import {
  LocalSoundPrefsSummary,
  LocalSoundPublishItem,
  soundManager,
} from './soundStore';
import {
  LocalSpriteCalibrationSummary,
  LocalSpritePublishItem,
  spriteManager,
} from './spriteStore';

export interface AssetServerStatus {
  available: boolean;
  writable: boolean;
  publicSpritesCount: number;
  publicSoundsCount: number;
  hasHeadOffsets: boolean;
  hasMonsterSlicerConfigs: boolean;
  hasFrameFlips: boolean;
  hasSoundPrefs: boolean;
  error?: string;
}

export interface PendingLocalAssetsSnapshot {
  sprites: LocalSpritePublishItem[];
  spritesTotalBytes: number;
  sounds: LocalSoundPublishItem[];
  soundsTotalBytes: number;
  spriteCalibrations: LocalSpriteCalibrationSummary;
  soundPrefs: LocalSoundPrefsSummary;
  totalPendingItems: number;
  hasAnyCalibrationChanges: boolean;
}

export interface PublishItemResult {
  kind: 'sprite' | 'sound' | 'calibration';
  key: string;
  label: string;
  targetPath: string;
  ok: boolean;
  error?: string;
}

export interface PublishProgressUpdate {
  completed: number;
  total: number;
  currentLabel: string;
  currentKind: 'sprite' | 'sound' | 'calibration';
  lastResult?: PublishItemResult;
}

export interface PublishRunSummary {
  totalAttempted: number;
  succeededCount: number;
  failedCount: number;
  spritesPublished: number;
  soundsPublished: number;
  calibrationsPublished: boolean;
  results: PublishItemResult[];
}

export interface PublishSelectionOptions {
  includeSprites: boolean;
  includeSounds: boolean;
  includeCalibrations: boolean;
}

const SYNC_HEADERS = {
  'Content-Type': 'application/json',
  'X-Requested-With': 'BastionAssetSync',
};

export function collectPendingLocalAssets(): PendingLocalAssetsSnapshot {
  const sprites = spriteManager.getLocalSpriteItems();
  const sounds = soundManager.getLocalSoundItems();
  const spriteCalibrations = spriteManager.getLocalCalibrationSummary();
  const soundPrefs = soundManager.getLocalSoundPrefsSummary();

  const spritesTotalBytes = sprites.reduce((acc, s) => acc + s.sizeBytes, 0);
  const soundsTotalBytes = sounds.reduce((acc, s) => acc + s.record.sizeBytes, 0);
  const hasAnyCalibrationChanges = spriteCalibrations.hasAny || soundPrefs.hasChanges;
  const totalPendingItems =
    sprites.length + sounds.length + (hasAnyCalibrationChanges ? 1 : 0);

  return {
    sprites,
    spritesTotalBytes,
    sounds,
    soundsTotalBytes,
    spriteCalibrations,
    soundPrefs,
    totalPendingItems,
    hasAnyCalibrationChanges,
  };
}

export async function fetchAssetServerStatus(): Promise<AssetServerStatus> {
  try {
    const res = await fetch('/api/assets/status', { cache: 'no-store' });
    const ct = (res.headers.get('content-type') ?? '').toLowerCase();
    if (!res.ok || !ct.includes('json')) {
      return {
        available: false,
        writable: false,
        publicSpritesCount: 0,
        publicSoundsCount: 0,
        hasHeadOffsets: false,
        hasMonsterSlicerConfigs: false,
        hasFrameFlips: false,
        hasSoundPrefs: false,
        error: 'Endpoint de publicação indisponível neste ambiente.',
      };
    }
    const data = (await res.json()) as {
      writable?: boolean;
      publicSpritesCount?: number;
      publicSoundsCount?: number;
      hasHeadOffsets?: boolean;
      hasMonsterSlicerConfigs?: boolean;
      hasFrameFlips?: boolean;
      hasSoundPrefs?: boolean;
    };
    return {
      available: true,
      writable: Boolean(data.writable),
      publicSpritesCount: Number(data.publicSpritesCount ?? 0),
      publicSoundsCount: Number(data.publicSoundsCount ?? 0),
      hasHeadOffsets: Boolean(data.hasHeadOffsets),
      hasMonsterSlicerConfigs: Boolean(data.hasMonsterSlicerConfigs),
      hasFrameFlips: Boolean(data.hasFrameFlips),
      hasSoundPrefs: Boolean(data.hasSoundPrefs),
    };
  } catch (err) {
    return {
      available: false,
      writable: false,
      publicSpritesCount: 0,
      publicSoundsCount: 0,
      hasHeadOffsets: false,
      hasMonsterSlicerConfigs: false,
      hasFrameFlips: false,
      hasSoundPrefs: false,
      error:
        err instanceof Error
          ? err.message
          : 'Não foi possível conectar ao servidor de assets.',
    };
  }
}

async function parseErrorMessage(res: Response, fallback: string): Promise<string> {
  try {
    const data = (await res.json()) as { error?: unknown };
    if (typeof data?.error === 'string' && data.error.trim().length > 0) {
      return data.error;
    }
  } catch {
    // ignore non-json body
  }
  return `${fallback} (HTTP ${res.status})`;
}

export async function publishLocalAssetsToServer(
  options: PublishSelectionOptions,
  onProgress?: (update: PublishProgressUpdate) => void,
): Promise<PublishRunSummary> {
  const snapshot = collectPendingLocalAssets();
  const spritesQueue = options.includeSprites ? snapshot.sprites : [];
  const soundsQueue = options.includeSounds ? snapshot.sounds : [];
  const shouldPublishCalibrations =
    options.includeCalibrations && snapshot.hasAnyCalibrationChanges;

  const totalSteps =
    spritesQueue.length + soundsQueue.length + (shouldPublishCalibrations ? 1 : 0);

  const results: PublishItemResult[] = [];
  let completed = 0;
  let spritesPublished = 0;
  let soundsPublished = 0;
  let calibrationsPublished = false;

  // 1. Publish sprites sequentially so each confirmed file is cleared from IndexedDB immediately
  for (const item of spritesQueue) {
    onProgress?.({
      completed,
      total: totalSteps,
      currentLabel: item.name,
      currentKind: 'sprite',
    });

    try {
      const res = await fetch('/api/assets/sprite', {
        method: 'POST',
        headers: SYNC_HEADERS,
        body: JSON.stringify({
          key: item.key,
          relativePath: item.targetRelativePath,
          dataUrl: item.dataUrl,
        }),
      });

      if (!res.ok) {
        const errorMsg = await parseErrorMessage(res, `Falha ao enviar sprite "${item.name}"`);
        const failedResult: PublishItemResult = {
          kind: 'sprite',
          key: item.key,
          label: item.name,
          targetPath: `public/sprites/${item.targetRelativePath}`,
          ok: false,
          error: errorMsg,
        };
        results.push(failedResult);
        completed += 1;
        onProgress?.({
          completed,
          total: totalSteps,
          currentLabel: item.name,
          currentKind: 'sprite',
          lastResult: failedResult,
        });
        continue;
      }

      const payload = (await res.json()) as {
        relativePath: string;
        publicUrl: string;
      };

      await spriteManager.markSpritePublishedAndClearLocal(
        item.key,
        payload.relativePath || item.targetRelativePath,
      );
      spritesPublished += 1;

      const okResult: PublishItemResult = {
        kind: 'sprite',
        key: item.key,
        label: item.name,
        targetPath: `public/sprites/${payload.relativePath || item.targetRelativePath}`,
        ok: true,
      };
      results.push(okResult);
      completed += 1;
      onProgress?.({
        completed,
        total: totalSteps,
        currentLabel: item.name,
        currentKind: 'sprite',
        lastResult: okResult,
      });
    } catch (err) {
      const failedResult: PublishItemResult = {
        kind: 'sprite',
        key: item.key,
        label: item.name,
        targetPath: `public/sprites/${item.targetRelativePath}`,
        ok: false,
        error: err instanceof Error ? err.message : 'Erro de rede ao enviar sprite.',
      };
      results.push(failedResult);
      completed += 1;
      onProgress?.({
        completed,
        total: totalSteps,
        currentLabel: item.name,
        currentKind: 'sprite',
        lastResult: failedResult,
      });
    }
  }

  // 2. Publish custom sounds sequentially
  for (const item of soundsQueue) {
    onProgress?.({
      completed,
      total: totalSteps,
      currentLabel: item.name,
      currentKind: 'sound',
    });

    try {
      const res = await fetch('/api/assets/sound', {
        method: 'POST',
        headers: SYNC_HEADERS,
        body: JSON.stringify({
          key: item.key,
          kind: item.kind,
          dataUrl: item.record.dataUrl,
          fileName: item.record.fileName,
        }),
      });

      if (!res.ok) {
        const errorMsg = await parseErrorMessage(res, `Falha ao enviar áudio "${item.name}"`);
        const failedResult: PublishItemResult = {
          kind: 'sound',
          key: item.key,
          label: item.name,
          targetPath: `public/sounds/${item.targetRelativePath}`,
          ok: false,
          error: errorMsg,
        };
        results.push(failedResult);
        completed += 1;
        onProgress?.({
          completed,
          total: totalSteps,
          currentLabel: item.name,
          currentKind: 'sound',
          lastResult: failedResult,
        });
        continue;
      }

      const payload = (await res.json()) as {
        relativePath: string;
        publicUrl: string;
        fileName: string;
        mimeType: string;
        sizeBytes: number;
        updatedAt: number;
      };

      await soundManager.markSoundPublishedAndClearLocal(item.key, {
        publicUrl: payload.publicUrl,
        fileName: payload.fileName,
        mimeType: payload.mimeType,
        sizeBytes: payload.sizeBytes,
        updatedAt: payload.updatedAt,
      });
      soundsPublished += 1;

      const okResult: PublishItemResult = {
        kind: 'sound',
        key: item.key,
        label: item.name,
        targetPath: `public/sounds/${payload.relativePath}`,
        ok: true,
      };
      results.push(okResult);
      completed += 1;
      onProgress?.({
        completed,
        total: totalSteps,
        currentLabel: item.name,
        currentKind: 'sound',
        lastResult: okResult,
      });
    } catch (err) {
      const failedResult: PublishItemResult = {
        kind: 'sound',
        key: item.key,
        label: item.name,
        targetPath: `public/sounds/${item.targetRelativePath}`,
        ok: false,
        error: err instanceof Error ? err.message : 'Erro de rede ao enviar áudio.',
      };
      results.push(failedResult);
      completed += 1;
      onProgress?.({
        completed,
        total: totalSteps,
        currentLabel: item.name,
        currentKind: 'sound',
        lastResult: failedResult,
      });
    }
  }

  // 3. Publish calibrations (head offsets, monster slicer configs, frame flips, sound prefs)
  if (shouldPublishCalibrations) {
    const label = 'Calibrações locais (âncoras, fatiador, inversões e volumes)';
    onProgress?.({
      completed,
      total: totalSteps,
      currentLabel: label,
      currentKind: 'calibration',
    });

    try {
      const bodyPayload: Record<string, unknown> = {};
      if (snapshot.spriteCalibrations.hasAny) {
        bodyPayload.headOffsets = snapshot.spriteCalibrations.effectiveHeadOffsets;
        bodyPayload.monsterSlicerConfigs =
          snapshot.spriteCalibrations.effectiveMonsterSlicerConfigs;
        bodyPayload.frameFlips = snapshot.spriteCalibrations.effectiveFrameFlips;
      }
      if (snapshot.soundPrefs.hasChanges) {
        bodyPayload.soundPrefs = snapshot.soundPrefs.effectivePrefs;
      }

      const res = await fetch('/api/assets/calibrations', {
        method: 'POST',
        headers: SYNC_HEADERS,
        body: JSON.stringify(bodyPayload),
      });

      if (!res.ok) {
        const errorMsg = await parseErrorMessage(res, 'Falha ao gravar calibrações locais');
        const failedResult: PublishItemResult = {
          kind: 'calibration',
          key: 'calibrations',
          label,
          targetPath: 'public/sprites/manifest.json · public/sounds/manifest.json',
          ok: false,
          error: errorMsg,
        };
        results.push(failedResult);
        completed += 1;
        onProgress?.({
          completed,
          total: totalSteps,
          currentLabel: label,
          currentKind: 'calibration',
          lastResult: failedResult,
        });
      } else {
        if (snapshot.spriteCalibrations.hasAny) {
          spriteManager.markCalibrationsPublished(
            snapshot.spriteCalibrations.effectiveHeadOffsets,
            snapshot.spriteCalibrations.effectiveMonsterSlicerConfigs,
            snapshot.spriteCalibrations.effectiveFrameFlips,
          );
        }
        if (snapshot.soundPrefs.hasChanges) {
          soundManager.markSoundPrefsPublished(snapshot.soundPrefs.effectivePrefs);
        }
        calibrationsPublished = true;

        const okResult: PublishItemResult = {
          kind: 'calibration',
          key: 'calibrations',
          label,
          targetPath: 'public/sprites/manifest.json · public/sounds/manifest.json',
          ok: true,
        };
        results.push(okResult);
        completed += 1;
        onProgress?.({
          completed,
          total: totalSteps,
          currentLabel: label,
          currentKind: 'calibration',
          lastResult: okResult,
        });
      }
    } catch (err) {
      const failedResult: PublishItemResult = {
        kind: 'calibration',
        key: 'calibrations',
        label,
        targetPath: 'public/sprites/manifest.json · public/sounds/manifest.json',
        ok: false,
        error: err instanceof Error ? err.message : 'Erro de rede ao salvar calibrações.',
      };
      results.push(failedResult);
      completed += 1;
      onProgress?.({
        completed,
        total: totalSteps,
        currentLabel: label,
        currentKind: 'calibration',
        lastResult: failedResult,
      });
    }
  }

  const succeededCount = results.filter((r) => r.ok).length;
  const failedCount = results.length - succeededCount;

  return {
    totalAttempted: results.length,
    succeededCount,
    failedCount,
    spritesPublished,
    soundsPublished,
    calibrationsPublished,
    results,
  };
}
