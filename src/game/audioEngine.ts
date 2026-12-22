import { getSoundCatalogEntry } from './soundCatalog';
import { soundManager } from './soundStore';
import { BgmTrackId, SoundCatalogKey, SoundEventType } from './types';

function dataUrlToArrayBuffer(dataUrl: string): ArrayBuffer {
  const commaIdx = dataUrl.indexOf(',');
  const base64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
  const binary = window.atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

/**
 * Hybrid Web Audio API (SFX) + HTMLAudioElement (Looping BGM) Engine.
 * Supports custom user-uploaded audio per event/track (with individual & master volumes),
 * smart fallback chains (elemental -> magic, biome -> combat default), and preserves all
 * built-in procedural combat SFX as the original default.
 */
class TacticalAudioEngine {
  private ctx: AudioContext | null = null;
  private muted = false;

  // Decoded AudioBuffer cache for near-zero-latency custom SFX playback
  private bufferCache = new Map<string, AudioBuffer>();
  private decodingPromises = new Map<string, Promise<AudioBuffer | null>>();

  // Looping BGM state
  private desiredBgmTrack: BgmTrackId | null = null;
  private activeBgmUrl: string | null = null;
  private activeBgmResolvedKey: SoundCatalogKey | null = null;
  private bgmAudio: HTMLAudioElement | null = null;
  private bgmFadeTimer: number | null = null;
  private bgmUnlockBound = false;

  // Live preview state (for the Sounds customization tab)
  private previewKey: SoundCatalogKey | null = null;
  private previewAudio: HTMLAudioElement | null = null;
  private previewSfxTimer: number | null = null;
  private previewListeners = new Set<() => void>();

  constructor() {
    soundManager.onSoundChange((changedKey) => {
      if (changedKey === '*') {
        this.bufferCache.clear();
        this.decodingPromises.clear();
      } else {
        this.bufferCache.delete(changedKey);
        this.decodingPromises.delete(changedKey);
      }
      this.syncActiveBgm(true);
      this.syncPreviewVolume();
    });
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(mute: boolean): void {
    this.muted = mute;
    if (mute) {
      this.stopPreview();
    }
    this.syncActiveBgm(false);
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  public subscribePreview(listener: () => void): () => void {
    this.previewListeners.add(listener);
    return () => {
      this.previewListeners.delete(listener);
    };
  }

  public getPreviewingKey(): SoundCatalogKey | null {
    return this.previewKey;
  }

  private emitPreview(): void {
    for (const fn of this.previewListeners) {
      fn();
    }
  }

  private bindAutoplayUnlock(): void {
    if (this.bgmUnlockBound || typeof window === 'undefined') return;
    this.bgmUnlockBound = true;
    const unlock = () => {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      if (this.bgmAudio && this.bgmAudio.paused && !this.previewAudio && this.shouldBgmBeAudible()) {
        void this.bgmAudio.play().catch(() => {});
      }
    };
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
  }

  private getContext(ignoreMute = false): AudioContext | null {
    if ((!ignoreMute && this.muted) || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private createNoiseBuffer(ctx: AudioContext, durationSec: number): AudioBuffer {
    const sampleRate = ctx.sampleRate;
    const length = Math.max(1, Math.floor(sampleRate * durationSec));
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  private buildAudioCacheId(key: SoundCatalogKey, audioUrl: string): string {
    if (audioUrl.startsWith('data:')) {
      return `${key}:${audioUrl.length}:${audioUrl.slice(-16)}`;
    }
    return `${key}:${audioUrl}`;
  }

  private async decodeCustomSfx(
    ctx: AudioContext,
    key: SoundCatalogKey,
    audioUrl: string,
  ): Promise<AudioBuffer | null> {
    const cacheId = this.buildAudioCacheId(key, audioUrl);
    const cached = this.bufferCache.get(cacheId);
    if (cached) return cached;

    const inflight = this.decodingPromises.get(cacheId);
    if (inflight) return inflight;

    const promise = (async () => {
      try {
        let arrBuf: ArrayBuffer;
        if (audioUrl.startsWith('data:')) {
          arrBuf = dataUrlToArrayBuffer(audioUrl);
        } else {
          const res = await fetch(audioUrl);
          if (!res.ok) return null;
          arrBuf = await res.arrayBuffer();
        }
        const decoded = await ctx.decodeAudioData(arrBuf.slice(0));
        this.bufferCache.set(cacheId, decoded);
        return decoded;
      } catch {
        return null;
      } finally {
        this.decodingPromises.delete(cacheId);
      }
    })();

    this.decodingPromises.set(cacheId, promise);
    return promise;
  }

  private playCustomSfxAudio(
    ctx: AudioContext,
    resolvedKey: SoundCatalogKey,
    audioUrl: string,
    gainLevel: number,
  ): void {
    const clampedGain = Math.max(0, Math.min(2.0, gainLevel));
    if (clampedGain <= 0.001) return;

    const cacheId = this.buildAudioCacheId(resolvedKey, audioUrl);
    const cached = this.bufferCache.get(cacheId);
    if (cached) {
      const src = ctx.createBufferSource();
      src.buffer = cached;
      const gainNode = ctx.createGain();
      gainNode.gain.setValueAtTime(clampedGain, ctx.currentTime);
      src.connect(gainNode).connect(ctx.destination);
      src.start(ctx.currentTime);
      return;
    }

    void this.decodeCustomSfx(ctx, resolvedKey, audioUrl).then((decoded) => {
      if (decoded) {
        const src = ctx.createBufferSource();
        src.buffer = decoded;
        const gainNode = ctx.createGain();
        gainNode.gain.setValueAtTime(clampedGain, ctx.currentTime);
        src.connect(gainNode).connect(ctx.destination);
        src.start(ctx.currentTime);
      } else {
        // Fallback to HTMLAudioElement if Web Audio decodeAudioData fails on a codec
        const el = new Audio(audioUrl);
        el.volume = Math.max(0, Math.min(1, clampedGain));
        void el.play().catch(() => {});
      }
    });
  }

  public play(event: SoundEventType, options?: { ignoreMute?: boolean; directOnly?: boolean }): void {
    const ignoreMute = Boolean(options?.ignoreMute);
    const ctx = this.getContext(ignoreMute);
    if (!ctx) return;

    const masterVol = soundManager.getMasterSfxVolume();
    const directVol = soundManager.getSoundVolume(event);
    const customMatch = options?.directOnly
      ? (() => {
          const direct = soundManager.getCustomSound(event);
          return direct ? { key: event as SoundCatalogKey, sound: direct } : null;
        })()
      : soundManager.resolveCustomWithFallback(event);

    if (customMatch) {
      const resolvedVol = soundManager.getSoundVolume(customMatch.key);
      // If event itself has a custom volume tweak, respect it; otherwise use the matched key's volume
      const itemVol =
        customMatch.key === event
          ? directVol
          : directVol !== 1.0
            ? directVol
            : resolvedVol;
      this.playCustomSfxAudio(ctx, customMatch.key, customMatch.sound.dataUrl, masterVol * itemVol);
      return;
    }

    const proceduralGain = Math.max(0, Math.min(2.0, masterVol * directVol));
    if (proceduralGain <= 0.001) return;

    const out = ctx.createGain();
    out.gain.setValueAtTime(proceduralGain, ctx.currentTime);
    out.connect(ctx.destination);

    this.playProcedural(ctx, out, event);
  }

  // =========================================================================
  // BGM (LOOPING BACKGROUND MUSIC WITH SMOOTH CROSSFADE)
  // =========================================================================

  private shouldBgmBeAudible(): boolean {
    return !this.muted && soundManager.isBgmEnabled();
  }

  private computeBgmTargetVolume(): number {
    if (!this.shouldBgmBeAudible() || !this.activeBgmResolvedKey) return 0;
    const master = soundManager.getMasterBgmVolume();
    const trackVol = this.desiredBgmTrack
      ? soundManager.getSoundVolume(this.desiredBgmTrack)
      : 1.0;
    const resolvedVol = soundManager.getSoundVolume(this.activeBgmResolvedKey);
    const itemVol = trackVol !== 1.0 ? trackVol : resolvedVol;
    return Math.max(0, Math.min(1, master * itemVol));
  }

  private clearBgmFade(): void {
    if (this.bgmFadeTimer !== null) {
      window.clearInterval(this.bgmFadeTimer);
      this.bgmFadeTimer = null;
    }
  }

  private fadeBgmTo(audio: HTMLAudioElement, targetVol: number, durationMs = 420, onDone?: () => void): void {
    this.clearBgmFade();
    const clampedTarget = Math.max(0, Math.min(1, targetVol));
    const startVol = audio.volume;
    const steps = Math.max(1, Math.round(durationMs / 30));
    let step = 0;

    if (Math.abs(clampedTarget - startVol) < 0.01) {
      audio.volume = clampedTarget;
      onDone?.();
      return;
    }

    this.bgmFadeTimer = window.setInterval(() => {
      step += 1;
      const t = Math.min(1, step / steps);
      audio.volume = Math.max(0, Math.min(1, startVol + (clampedTarget - startVol) * t));
      if (t >= 1) {
        this.clearBgmFade();
        onDone?.();
      }
    }, 30);
  }

  public setActiveBgmTrack(trackId: BgmTrackId | null): void {
    this.desiredBgmTrack = trackId;
    this.bindAutoplayUnlock();
    this.syncActiveBgm(false);
  }

  private syncActiveBgm(forceReloadIfChanged: boolean): void {
    if (typeof window === 'undefined') return;

    // While previewing a BGM in the Sounds tab, keep background BGM paused
    if (this.previewAudio) {
      if (this.bgmAudio && !this.bgmAudio.paused) {
        this.bgmAudio.pause();
      }
      return;
    }

    if (!this.desiredBgmTrack || !this.shouldBgmBeAudible()) {
      if (this.bgmAudio) {
        const audioToStop = this.bgmAudio;
        this.fadeBgmTo(audioToStop, 0, 260, () => {
          audioToStop.pause();
        });
      }
      return;
    }

    const resolved = soundManager.resolveCustomWithFallback(this.desiredBgmTrack);
    if (!resolved) {
      // No custom music uploaded for this track or its fallback -> original silence
      if (this.bgmAudio) {
        const audioToStop = this.bgmAudio;
        this.fadeBgmTo(audioToStop, 0, 260, () => {
          audioToStop.pause();
          audioToStop.src = '';
        });
        this.bgmAudio = null;
        this.activeBgmUrl = null;
        this.activeBgmResolvedKey = null;
      }
      return;
    }

    const nextUrl = resolved.sound.dataUrl;
    const sameTrack =
      !forceReloadIfChanged &&
      this.bgmAudio &&
      this.activeBgmUrl === nextUrl;

    this.activeBgmResolvedKey = resolved.key;
    const targetVol = this.computeBgmTargetVolume();

    if (sameTrack && this.bgmAudio) {
      if (this.bgmAudio.paused) {
        void this.bgmAudio.play().catch(() => {});
      }
      this.fadeBgmTo(this.bgmAudio, targetVol, 220);
      return;
    }

    // Crossfade out previous BGM cleanly
    if (this.bgmAudio) {
      const oldAudio = this.bgmAudio;
      this.clearBgmFade();
      const startVol = oldAudio.volume;
      let fadeStep = 0;
      const timer = window.setInterval(() => {
        fadeStep += 1;
        oldAudio.volume = Math.max(0, startVol * (1 - fadeStep / 8));
        if (fadeStep >= 8) {
          window.clearInterval(timer);
          oldAudio.pause();
          oldAudio.src = '';
        }
      }, 30);
    }

    const nextAudio = new Audio(nextUrl);
    nextAudio.loop = true;
    nextAudio.volume = 0;
    this.bgmAudio = nextAudio;
    this.activeBgmUrl = nextUrl;

    void nextAudio
      .play()
      .then(() => {
        if (this.bgmAudio === nextAudio) {
          this.fadeBgmTo(nextAudio, targetVol, 480);
        }
      })
      .catch(() => {
        // Browser autoplay blocked until next click/keypress; unlock handler will resume
        nextAudio.volume = targetVol;
      });
  }

  // =========================================================================
  // LIVE PREVIEW FOR THE SOUNDS CUSTOMIZATION TAB
  // =========================================================================

  public stopPreview(): void {
    if (this.previewSfxTimer !== null) {
      window.clearTimeout(this.previewSfxTimer);
      this.previewSfxTimer = null;
    }
    if (this.previewAudio) {
      this.previewAudio.pause();
      this.previewAudio.src = '';
      this.previewAudio = null;
    }
    if (this.previewKey !== null) {
      this.previewKey = null;
      this.emitPreview();
      // Resume background BGM if appropriate
      this.syncActiveBgm(false);
    }
  }

  private syncPreviewVolume(): void {
    if (!this.previewAudio || !this.previewKey) return;
    const entry = getSoundCatalogEntry(this.previewKey);
    const master =
      entry?.kind === 'bgm'
        ? soundManager.getMasterBgmVolume()
        : soundManager.getMasterSfxVolume();
    const vol = soundManager.getSoundVolume(this.previewKey);
    this.previewAudio.volume = Math.max(0, Math.min(1, master * vol));
  }

  public previewSound(key: SoundCatalogKey): { played: boolean; reason?: string } {
    if (this.previewKey === key) {
      this.stopPreview();
      return { played: false };
    }
    this.stopPreview();

    const entry = getSoundCatalogEntry(key);
    if (!entry) return { played: false, reason: 'Evento sonoro não encontrado.' };

    if (entry.kind === 'bgm') {
      const custom = soundManager.getCustomSound(key);
      if (!custom) {
        return {
          played: false,
          reason: 'Esta trilha está em silêncio original. Envie um arquivo de áudio para ouvir a prévia.',
        };
      }
      if (this.bgmAudio && !this.bgmAudio.paused) {
        this.bgmAudio.pause();
      }
      const el = new Audio(custom.dataUrl);
      el.loop = true;
      el.volume = Math.max(
        0,
        Math.min(1, soundManager.getMasterBgmVolume() * soundManager.getSoundVolume(key)),
      );
      this.previewAudio = el;
      this.previewKey = key;
      this.emitPreview();
      void el.play().catch(() => {
        this.stopPreview();
      });
      return { played: true };
    }

    // SFX preview: play directly (ignoring mute if user explicitly clicks "Ouvir" in Sounds tab)
    this.previewKey = key;
    this.emitPreview();
    this.play(key as SoundEventType, { ignoreMute: true, directOnly: true });
    this.previewSfxTimer = window.setTimeout(() => {
      if (this.previewKey === key) {
        this.previewKey = null;
        this.previewSfxTimer = null;
        this.emitPreview();
      }
    }, 650);
    return { played: true };
  }

  // =========================================================================
  // BUILT-IN PROCEDURAL WEB AUDIO SYNTHESIS (ORIGINAL SOUNDS + EXPANDED SFX)
  // =========================================================================

  private playProcedural(ctx: AudioContext, dest: AudioNode, event: SoundEventType): void {
    const now = ctx.currentTime;

    switch (event) {
      case 'select': {
        this.playTone(ctx, dest, now, 580, 740, 0.06, 'triangle', 0.08);
        break;
      }
      case 'ui_click': {
        this.playTone(ctx, dest, now, 660, 820, 0.045, 'triangle', 0.06);
        break;
      }
      case 'ui_error': {
        this.playTone(ctx, dest, now, 260, 175, 0.14, 'sawtooth', 0.09);
        this.playTone(ctx, dest, now + 0.08, 195, 130, 0.14, 'square', 0.06);
        break;
      }
      case 'footstep': {
        const src = ctx.createBufferSource();
        src.buffer = this.createNoiseBuffer(ctx, 0.06);
        const filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.setValueAtTime(320 + Math.random() * 90, now);
        filter.Q.value = 1.6;
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.09, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
        src.connect(filter).connect(gain).connect(dest);
        src.start(now);
        break;
      }
      case 'dice': {
        for (let i = 0; i < 4; i++) {
          const t = now + i * 0.045;
          this.playTone(ctx, dest, t, 900 + i * 130, 500, 0.035, 'square', 0.04);
        }
        break;
      }
      case 'sword': {
        const noise = ctx.createBufferSource();
        noise.buffer = this.createNoiseBuffer(ctx, 0.18);
        const bp = ctx.createBiquadFilter();
        bp.type = 'highpass';
        bp.frequency.setValueAtTime(1600, now);
        bp.frequency.exponentialRampToValueAtTime(4200, now + 0.14);
        const nGain = ctx.createGain();
        nGain.gain.setValueAtTime(0.14, now);
        nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
        noise.connect(bp).connect(nGain).connect(dest);
        noise.start(now);

        this.playTone(ctx, dest, now + 0.04, 1450, 480, 0.18, 'sawtooth', 0.12);
        this.playTone(ctx, dest, now + 0.04, 2180, 1200, 0.14, 'triangle', 0.08);
        break;
      }
      case 'skill_heavy_melee': {
        this.playTone(ctx, dest, now, 180, 55, 0.22, 'sine', 0.26);
        this.playTone(ctx, dest, now + 0.03, 1250, 360, 0.22, 'sawtooth', 0.14);
        const noise = ctx.createBufferSource();
        noise.buffer = this.createNoiseBuffer(ctx, 0.2);
        const bp = ctx.createBiquadFilter();
        bp.type = 'highpass';
        bp.frequency.setValueAtTime(1200, now);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.16, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
        noise.connect(bp).connect(g).connect(dest);
        noise.start(now);
        break;
      }
      case 'shield_bash': {
        this.playTone(ctx, dest, now, 150, 48, 0.24, 'sine', 0.28);
        this.playTone(ctx, dest, now, 280, 110, 0.18, 'triangle', 0.18);
        const noise = ctx.createBufferSource();
        noise.buffer = this.createNoiseBuffer(ctx, 0.14);
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(900, now);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.18, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
        noise.connect(lp).connect(g).connect(dest);
        noise.start(now);
        break;
      }
      case 'bow': {
        this.playTone(ctx, dest, now, 340, 160, 0.14, 'triangle', 0.15);
        const noise = ctx.createBufferSource();
        noise.buffer = this.createNoiseBuffer(ctx, 0.16);
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(2800, now + 0.03);
        bp.frequency.exponentialRampToValueAtTime(1200, now + 0.16);
        bp.Q.value = 3;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.09, now + 0.03);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
        noise.connect(bp).connect(g).connect(dest);
        noise.start(now + 0.03);
        break;
      }
      case 'skill_bow_barrage': {
        this.playTone(ctx, dest, now, 390, 175, 0.14, 'triangle', 0.16);
        this.playTone(ctx, dest, now + 0.07, 460, 195, 0.14, 'triangle', 0.14);
        const noise = ctx.createBufferSource();
        noise.buffer = this.createNoiseBuffer(ctx, 0.2);
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(3200, now + 0.02);
        bp.frequency.exponentialRampToValueAtTime(1100, now + 0.2);
        bp.Q.value = 2.6;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.11, now + 0.02);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
        noise.connect(bp).connect(g).connect(dest);
        noise.start(now + 0.02);
        break;
      }
      case 'gunshot': {
        this.playTone(ctx, dest, now, 220, 52, 0.14, 'sawtooth', 0.24);
        this.playTone(ctx, dest, now, 140, 40, 0.18, 'sine', 0.28);
        const crack = ctx.createBufferSource();
        crack.buffer = this.createNoiseBuffer(ctx, 0.22);
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(2400, now);
        bp.frequency.exponentialRampToValueAtTime(480, now + 0.2);
        bp.Q.value = 0.9;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.3, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
        crack.connect(bp).connect(g).connect(dest);
        crack.start(now);
        break;
      }
      case 'reload_weapon': {
        this.playTone(ctx, dest, now, 880, 1240, 0.05, 'square', 0.06);
        this.playTone(ctx, dest, now + 0.08, 620, 960, 0.06, 'triangle', 0.08);
        this.playTone(ctx, dest, now + 0.15, 1320, 1080, 0.05, 'square', 0.05);
        break;
      }
      case 'arrow_hit': {
        this.playTone(ctx, dest, now, 240, 90, 0.09, 'sine', 0.18);
        const noise = ctx.createBufferSource();
        noise.buffer = this.createNoiseBuffer(ctx, 0.07);
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(1500, now);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.16, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
        noise.connect(bp).connect(g).connect(dest);
        noise.start(now);
        break;
      }
      case 'bullet_hit': {
        this.playTone(ctx, dest, now, 190, 62, 0.11, 'sine', 0.24);
        this.playTone(ctx, dest, now + 0.01, 1850, 920, 0.08, 'triangle', 0.11);
        const noise = ctx.createBufferSource();
        noise.buffer = this.createNoiseBuffer(ctx, 0.09);
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(2100, now);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.18, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
        noise.connect(lp).connect(g).connect(dest);
        noise.start(now);
        break;
      }
      case 'magic': {
        this.playTone(ctx, dest, now, 520, 1040, 0.22, 'sine', 0.12);
        this.playTone(ctx, dest, now + 0.03, 780, 1560, 0.24, 'triangle', 0.08);
        this.playTone(ctx, dest, now + 0.14, 420, 210, 0.18, 'sine', 0.11);
        break;
      }
      case 'skill_fire': {
        this.playTone(ctx, dest, now, 320, 740, 0.2, 'sawtooth', 0.11);
        const noise = ctx.createBufferSource();
        noise.buffer = this.createNoiseBuffer(ctx, 0.26);
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(900, now);
        bp.frequency.exponentialRampToValueAtTime(320, now + 0.24);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.18, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
        noise.connect(bp).connect(g).connect(dest);
        noise.start(now);
        break;
      }
      case 'skill_water_ice': {
        this.playTone(ctx, dest, now, 980, 1760, 0.18, 'sine', 0.1);
        this.playTone(ctx, dest, now + 0.05, 1320, 2100, 0.2, 'triangle', 0.09);
        break;
      }
      case 'skill_wind': {
        this.playTone(ctx, dest, now, 1100, 380, 0.14, 'sawtooth', 0.1);
        this.playTone(ctx, dest, now + 0.06, 1650, 520, 0.16, 'square', 0.07);
        break;
      }
      case 'skill_earth': {
        this.playTone(ctx, dest, now, 140, 58, 0.28, 'triangle', 0.24);
        this.playTone(ctx, dest, now + 0.04, 210, 82, 0.22, 'sawtooth', 0.11);
        break;
      }
      case 'skill_holy': {
        this.playTone(ctx, dest, now, 659.25, 987.77, 0.24, 'sine', 0.11);
        this.playTone(ctx, dest, now + 0.05, 1046.5, 1318.5, 0.26, 'triangle', 0.09);
        break;
      }
      case 'skill_shadow_poison': {
        this.playTone(ctx, dest, now, 360, 140, 0.24, 'sawtooth', 0.1);
        this.playTone(ctx, dest, now + 0.06, 290, 110, 0.22, 'sine', 0.12);
        break;
      }
      case 'magic_hit': {
        this.playTone(ctx, dest, now, 620, 180, 0.16, 'triangle', 0.16);
        this.playTone(ctx, dest, now + 0.02, 980, 340, 0.14, 'sine', 0.12);
        const noise = ctx.createBufferSource();
        noise.buffer = this.createNoiseBuffer(ctx, 0.11);
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(1900, now);
        bp.Q.value = 1.8;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.13, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
        noise.connect(bp).connect(g).connect(dest);
        noise.start(now);
        break;
      }
      case 'heal': {
        this.playTone(ctx, dest, now, 523.25, 523.25, 0.18, 'sine', 0.1);
        this.playTone(ctx, dest, now + 0.07, 659.25, 659.25, 0.2, 'sine', 0.1);
        this.playTone(ctx, dest, now + 0.14, 783.99, 783.99, 0.26, 'triangle', 0.09);
        break;
      }
      case 'use_potion': {
        this.playTone(ctx, dest, now, 420, 680, 0.1, 'sine', 0.1);
        this.playTone(ctx, dest, now + 0.08, 620, 940, 0.14, 'triangle', 0.1);
        break;
      }
      case 'buff': {
        this.playTone(ctx, dest, now, 440, 660, 0.15, 'triangle', 0.11);
        this.playTone(ctx, dest, now + 0.06, 660, 880, 0.18, 'sine', 0.09);
        break;
      }
      case 'debuff_apply': {
        this.playTone(ctx, dest, now, 480, 240, 0.18, 'sawtooth', 0.09);
        this.playTone(ctx, dest, now + 0.07, 360, 180, 0.2, 'triangle', 0.09);
        break;
      }
      case 'summon': {
        this.playTone(ctx, dest, now, 220, 520, 0.32, 'triangle', 0.14);
        this.playTone(ctx, dest, now + 0.08, 330, 740, 0.28, 'sine', 0.12);
        break;
      }
      case 'dash_teleport': {
        this.playTone(ctx, dest, now, 320, 1180, 0.14, 'sine', 0.11);
        const noise = ctx.createBufferSource();
        noise.buffer = this.createNoiseBuffer(ctx, 0.14);
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(1600, now);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.1, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
        noise.connect(bp).connect(g).connect(dest);
        noise.start(now);
        break;
      }
      case 'reaction_trigger': {
        this.playTone(ctx, dest, now, 740, 1120, 0.09, 'triangle', 0.12);
        this.playTone(ctx, dest, now + 0.06, 1120, 1480, 0.12, 'sine', 0.1);
        break;
      }
      case 'hazard_trigger': {
        this.playTone(ctx, dest, now, 190, 72, 0.22, 'sawtooth', 0.18);
        this.playTone(ctx, dest, now + 0.04, 120, 48, 0.26, 'sine', 0.22);
        break;
      }
      case 'explosion': {
        this.playTone(ctx, dest, now, 130, 32, 0.55, 'sine', 0.34);
        this.playTone(ctx, dest, now, 95, 28, 0.48, 'sawtooth', 0.16);
        const noise = ctx.createBufferSource();
        noise.buffer = this.createNoiseBuffer(ctx, 0.55);
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(2200, now);
        lp.frequency.exponentialRampToValueAtTime(160, now + 0.52);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.32, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
        noise.connect(lp).connect(g).connect(dest);
        noise.start(now);
        break;
      }
      case 'crit': {
        this.playTone(ctx, dest, now, 880, 1320, 0.12, 'sawtooth', 0.12);
        this.playTone(ctx, dest, now + 0.06, 1320, 1760, 0.22, 'triangle', 0.14);
        break;
      }
      case 'miss': {
        this.playTone(ctx, dest, now, 460, 210, 0.14, 'sine', 0.11);
        const whoosh = ctx.createBufferSource();
        whoosh.buffer = this.createNoiseBuffer(ctx, 0.15);
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(1400, now);
        bp.frequency.exponentialRampToValueAtTime(420, now + 0.14);
        bp.Q.value = 2.2;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.14, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
        whoosh.connect(bp).connect(g).connect(dest);
        whoosh.start(now);
        break;
      }
      case 'unit_death': {
        this.playTone(ctx, dest, now, 320, 95, 0.26, 'sawtooth', 0.11);
        this.playTone(ctx, dest, now + 0.06, 210, 62, 0.3, 'triangle', 0.14);
        break;
      }
      case 'ally_death': {
        this.playTone(ctx, dest, now, 349.23, 261.63, 0.22, 'triangle', 0.14);
        this.playTone(ctx, dest, now + 0.12, 261.63, 174.61, 0.32, 'sine', 0.15);
        break;
      }
      case 'equip_item': {
        this.playTone(ctx, dest, now, 480, 720, 0.07, 'triangle', 0.09);
        this.playTone(ctx, dest, now + 0.05, 860, 1080, 0.08, 'sine', 0.07);
        break;
      }
      case 'shop_coin': {
        this.playTone(ctx, dest, now, 1318.5, 1318.5, 0.08, 'sine', 0.1);
        this.playTone(ctx, dest, now + 0.06, 1760, 1760, 0.14, 'triangle', 0.1);
        break;
      }
      case 'blacksmith_forge': {
        this.playTone(ctx, dest, now, 1680, 1180, 0.18, 'triangle', 0.16);
        this.playTone(ctx, dest, now, 2540, 1920, 0.14, 'sine', 0.1);
        this.playTone(ctx, dest, now + 0.01, 210, 88, 0.12, 'sine', 0.18);
        break;
      }
      case 'level_up': {
        const notes = [523.25, 659.25, 783.99, 1046.5];
        notes.forEach((n, idx) => {
          this.playTone(ctx, dest, now + idx * 0.065, n, n, 0.2, 'triangle', 0.11);
        });
        break;
      }
      case 'reward_chest': {
        const notes = [587.33, 739.99, 880, 1174.66];
        notes.forEach((n, idx) => {
          this.playTone(ctx, dest, now + idx * 0.07, n, n, 0.22, 'sine', 0.1);
        });
        break;
      }
      case 'turn_start': {
        this.playTone(ctx, dest, now, 480, 640, 0.1, 'sine', 0.07);
        break;
      }
      case 'victory': {
        const notes = [523.25, 659.25, 783.99, 1046.5];
        notes.forEach((n, idx) => {
          this.playTone(ctx, dest, now + idx * 0.09, n, n, 0.28, 'triangle', 0.12);
        });
        break;
      }
      case 'defeat': {
        const notes = [392.0, 349.23, 311.13, 261.63];
        notes.forEach((n, idx) => {
          this.playTone(ctx, dest, now + idx * 0.12, n, n * 0.96, 0.3, 'sawtooth', 0.08);
        });
        break;
      }
    }
  }

  private playTone(
    ctx: AudioContext,
    dest: AudioNode,
    startTime: number,
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType,
    volume: number,
  ): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, startTime);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), startTime + duration);
    }
    gain.gain.setValueAtTime(volume, startTime);
    gain.gain.exponentialRampToValueAtTime(0.001, startTime + duration);
    osc.connect(gain).connect(dest);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }
}

export const audioEngine = new TacticalAudioEngine();
