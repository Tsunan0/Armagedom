import { SoundEventType } from './types';

/**
 * 100% Procedural Web Audio API SFX Engine.
 * Strictly combat/tactical sound effects ONLY — zero ambient/background music.
 */
class ProceduralAudioEngine {
  private ctx: AudioContext | null = null;
  private muted = false;

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(mute: boolean): void {
    this.muted = mute;
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    return this.muted;
  }

  private getContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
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

  public play(event: SoundEventType): void {
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime;

    switch (event) {
      case 'select': {
        this.playTone(ctx, now, 580, 740, 0.06, 'triangle', 0.08);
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
        src.connect(filter).connect(gain).connect(ctx.destination);
        src.start(now);
        break;
      }
      case 'dice': {
        // Quick wooden/ivory clatter ticks
        for (let i = 0; i < 4; i++) {
          const t = now + i * 0.045;
          this.playTone(ctx, t, 900 + i * 130, 500, 0.035, 'square', 0.04);
        }
        break;
      }
      case 'sword': {
        // Metallic whoosh + clang
        const noise = ctx.createBufferSource();
        noise.buffer = this.createNoiseBuffer(ctx, 0.18);
        const bp = ctx.createBiquadFilter();
        bp.type = 'highpass';
        bp.frequency.setValueAtTime(1600, now);
        bp.frequency.exponentialRampToValueAtTime(4200, now + 0.14);
        const nGain = ctx.createGain();
        nGain.gain.setValueAtTime(0.14, now);
        nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
        noise.connect(bp).connect(nGain).connect(ctx.destination);
        noise.start(now);

        this.playTone(ctx, now + 0.04, 1450, 480, 0.18, 'sawtooth', 0.12);
        this.playTone(ctx, now + 0.04, 2180, 1200, 0.14, 'triangle', 0.08);
        break;
      }
      case 'shield_bash': {
        // Heavy low thud + metallic resonance
        this.playTone(ctx, now, 150, 48, 0.24, 'sine', 0.28);
        this.playTone(ctx, now, 280, 110, 0.18, 'triangle', 0.18);
        const noise = ctx.createBufferSource();
        noise.buffer = this.createNoiseBuffer(ctx, 0.14);
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(900, now);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.18, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
        noise.connect(lp).connect(g).connect(ctx.destination);
        noise.start(now);
        break;
      }
      case 'bow': {
        // Bowstring twang + arrow whistle
        this.playTone(ctx, now, 340, 160, 0.14, 'triangle', 0.15);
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
        noise.connect(bp).connect(g).connect(ctx.destination);
        noise.start(now + 0.03);
        break;
      }
      case 'gunshot': {
        // Sharp black-powder crack + low punch + short smoky hiss
        this.playTone(ctx, now, 220, 52, 0.14, 'sawtooth', 0.24);
        this.playTone(ctx, now, 140, 40, 0.18, 'sine', 0.28);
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
        crack.connect(bp).connect(g).connect(ctx.destination);
        crack.start(now);
        break;
      }
      case 'arrow_hit': {
        this.playTone(ctx, now, 240, 90, 0.09, 'sine', 0.18);
        const noise = ctx.createBufferSource();
        noise.buffer = this.createNoiseBuffer(ctx, 0.07);
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(1500, now);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.16, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
        noise.connect(bp).connect(g).connect(ctx.destination);
        noise.start(now);
        break;
      }
      case 'bullet_hit': {
        // Punchy ballistic impact + metallic ping
        this.playTone(ctx, now, 190, 62, 0.11, 'sine', 0.24);
        this.playTone(ctx, now + 0.01, 1850, 920, 0.08, 'triangle', 0.11);
        const noise = ctx.createBufferSource();
        noise.buffer = this.createNoiseBuffer(ctx, 0.09);
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(2100, now);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.18, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
        noise.connect(lp).connect(g).connect(ctx.destination);
        noise.start(now);
        break;
      }
      case 'magic': {
        // Radiant arcane bolt shimmer
        this.playTone(ctx, now, 520, 1040, 0.22, 'sine', 0.12);
        this.playTone(ctx, now + 0.03, 780, 1560, 0.24, 'triangle', 0.08);
        this.playTone(ctx, now + 0.14, 420, 210, 0.18, 'sine', 0.11);
        break;
      }
      case 'magic_hit': {
        // Elemental ranged burst on target hit
        this.playTone(ctx, now, 620, 180, 0.16, 'triangle', 0.16);
        this.playTone(ctx, now + 0.02, 980, 340, 0.14, 'sine', 0.12);
        const noise = ctx.createBufferSource();
        noise.buffer = this.createNoiseBuffer(ctx, 0.11);
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(1900, now);
        bp.Q.value = 1.8;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.13, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
        noise.connect(bp).connect(g).connect(ctx.destination);
        noise.start(now);
        break;
      }
      case 'heal': {
        // Warm ascending triad chime (short SFX)
        this.playTone(ctx, now, 523.25, 523.25, 0.18, 'sine', 0.1);
        this.playTone(ctx, now + 0.07, 659.25, 659.25, 0.2, 'sine', 0.1);
        this.playTone(ctx, now + 0.14, 783.99, 783.99, 0.26, 'triangle', 0.09);
        break;
      }
      case 'buff': {
        this.playTone(ctx, now, 440, 660, 0.15, 'triangle', 0.11);
        this.playTone(ctx, now + 0.06, 660, 880, 0.18, 'sine', 0.09);
        break;
      }
      case 'explosion': {
        // Deep sub-boom + crackling lowpass noise burst
        this.playTone(ctx, now, 130, 32, 0.55, 'sine', 0.34);
        this.playTone(ctx, now, 95, 28, 0.48, 'sawtooth', 0.16);
        const noise = ctx.createBufferSource();
        noise.buffer = this.createNoiseBuffer(ctx, 0.55);
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(2200, now);
        lp.frequency.exponentialRampToValueAtTime(160, now + 0.52);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.32, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
        noise.connect(lp).connect(g).connect(ctx.destination);
        noise.start(now);
        break;
      }
      case 'crit': {
        this.playTone(ctx, now, 880, 1320, 0.12, 'sawtooth', 0.12);
        this.playTone(ctx, now + 0.06, 1320, 1760, 0.22, 'triangle', 0.14);
        break;
      }
      case 'miss': {
        // Crisp dodge air-whoosh + swift evade tone
        this.playTone(ctx, now, 460, 210, 0.14, 'sine', 0.11);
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
        whoosh.connect(bp).connect(g).connect(ctx.destination);
        whoosh.start(now);
        break;
      }
      case 'turn_start': {
        this.playTone(ctx, now, 480, 640, 0.1, 'sine', 0.07);
        break;
      }
      case 'victory': {
        const notes = [523.25, 659.25, 783.99, 1046.5];
        notes.forEach((n, idx) => {
          this.playTone(ctx, now + idx * 0.09, n, n, 0.28, 'triangle', 0.12);
        });
        break;
      }
      case 'defeat': {
        const notes = [392.0, 349.23, 311.13, 261.63];
        notes.forEach((n, idx) => {
          this.playTone(ctx, now + idx * 0.12, n, n * 0.96, 0.3, 'sawtooth', 0.08);
        });
        break;
      }
    }
  }

  private playTone(
    ctx: AudioContext,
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
    osc.connect(gain).connect(ctx.destination);
    osc.start(startTime);
    osc.stop(startTime + duration + 0.02);
  }
}

export const audioEngine = new ProceduralAudioEngine();
