/**
 * Cozy Jazz Café Background Music Engine
 * - Default volume: 30% (0.30)
 * - During Christmas theme (Dec 1 – Jan 5 or VITE_SEASONAL_THEME=christmas):
 *   1. Checks `/audio/christmas-cafe.mp3` first if provided in `public/audio/`.
 *   2. Otherwise synthesizes a 100% copyright-free (Public Domain) Cozy Christmas Jazz Café
 *      arrangement (Jingle Bells & We Wish You a Merry Christmas on warm Rhodes + Celesta bells + Soft Bass).
 * - Outside Christmas theme: uses `/audio/jazz-cafe.mp3` or warm Jazz Café Rhodes synth.
 */
import { isChristmasThemeActive } from '@/lib/seasonal-theme';

type Listener = (state: BgmState) => void;

export interface BgmState {
  isPlaying: boolean;
  isMuted: boolean;
  volume: number; // 0.0 to 1.0 (default 0.30)
  source: 'mp3' | 'synth';
  awaitingGesture: boolean;
}

const STORAGE_VOL_KEY = 'bear-cafe-bgm-volume';
const STORAGE_MUTED_KEY = 'bear-cafe-bgm-muted';
const DEFAULT_VOLUME = 0.3;
const MP3_GAIN_SCALE = 0.55; // Keeps mastered orchestral MP3 cozy & non-intrusive as web BGM
const MP3_FADE_IN_MS = 1200;
const MP3_LOOP_TAIL_FADE_SEC = 2.4; // Smooth fade-out over the final reverb tail before looping

// Warm Jazz Café chord progression (Dm9 -> G13 -> Cmaj9 -> A7#5 -> Fmaj9 -> E7b9 -> Am9 -> G13)
const JAZZ_PROGRESSION: { bass: number; chord: number[] }[] = [
  { bass: 73.42, chord: [261.63, 329.63, 392.0, 440.0, 587.33] }, // Dm9
  { bass: 98.0, chord: [246.94, 329.63, 349.23, 440.0, 523.25] }, // G13
  { bass: 65.41, chord: [246.94, 293.66, 329.63, 392.0, 493.88] }, // Cmaj9
  { bass: 55.0, chord: [207.65, 261.63, 329.63, 392.0, 466.16] }, // A7alt
  { bass: 87.31, chord: [261.63, 329.63, 392.0, 440.0, 523.25] }, // Fmaj9
  { bass: 82.41, chord: [246.94, 311.13, 349.23, 440.0, 493.88] }, // E7b9
  { bass: 55.0, chord: [246.94, 261.63, 329.63, 392.0, 493.88] }, // Am9
  { bass: 98.0, chord: [246.94, 329.63, 349.23, 440.0, 587.33] }, // G13
];

// Pure Cozy Christmas Music-Box & Harp 8-bar arrangement (100% Public Domain: Jingle Bells)
// Pure warm major triads (no jazz extensions), bright music-box celesta melody, gentle sleigh chimes.
const CHRISTMAS_PROGRESSION: {
  arp: number[]; // warm harp / music-box accompaniment arpeggio
  melody: [number, number, number][]; // [beatOffset (0..4), freqHz, durationSec]
}[] = [
  // Bar 1 (C major): E5 - E5 - E5
  {
    arp: [261.63, 329.63, 392.0, 523.25],
    melody: [
      [0.0, 659.25, 0.72],
      [1.0, 659.25, 0.72],
      [2.0, 659.25, 1.45],
    ],
  },
  // Bar 2 (C major): E5 - E5 - E5
  {
    arp: [261.63, 329.63, 392.0, 523.25],
    melody: [
      [0.0, 659.25, 0.72],
      [1.0, 659.25, 0.72],
      [2.0, 659.25, 1.45],
    ],
  },
  // Bar 3 (C major): E5 - G5 - C5 - D5
  {
    arp: [261.63, 329.63, 392.0, 523.25],
    melody: [
      [0.0, 659.25, 0.72],
      [1.0, 783.99, 0.72],
      [2.0, 523.25, 0.95],
      [3.2, 587.33, 0.65],
    ],
  },
  // Bar 4 (C major): E5 (warm chime)
  {
    arp: [261.63, 329.63, 392.0, 523.25],
    melody: [[0.0, 659.25, 2.5]],
  },
  // Bar 5 (F major): F5 - F5 - F5 - F5
  {
    arp: [174.61, 261.63, 349.23, 440.0],
    melody: [
      [0.0, 698.46, 0.72],
      [1.0, 698.46, 0.72],
      [2.0, 698.46, 0.95],
      [3.2, 698.46, 0.65],
    ],
  },
  // Bar 6 (C major): F5 - E5 - E5 - E5
  {
    arp: [261.63, 329.63, 392.0, 523.25],
    melody: [
      [0.0, 698.46, 0.72],
      [1.0, 659.25, 0.72],
      [2.0, 659.25, 0.72],
      [3.0, 659.25, 0.72],
    ],
  },
  // Bar 7 (G major): G5 - G5 - F5 - D5
  {
    arp: [196.0, 293.66, 392.0, 493.88],
    melody: [
      [0.0, 783.99, 0.72],
      [1.0, 783.99, 0.72],
      [2.0, 698.46, 0.72],
      [3.0, 587.33, 0.85],
    ],
  },
  // Bar 8 (C major): C5 + sparkling high C6 bell
  {
    arp: [261.63, 329.63, 392.0, 523.25],
    melody: [
      [0.0, 523.25, 2.3],
      [2.0, 1046.5, 1.3],
    ],
  },
];

class JazzCafeAudioEngine {
  private listeners = new Set<Listener>();
  private state: BgmState = {
    isPlaying: false,
    isMuted: false,
    volume: DEFAULT_VOLUME,
    source: 'synth',
    awaitingGesture: false,
  };

  private audioEl: HTMLAudioElement | null = null;
  private mp3Checked = false;
  private hasCustomMp3 = false;
  private mp3FadeRaf: number | null = null;
  private mp3FadeMultiplier = 1;
  private mp3WasInTailFade = false;

  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private vinylNode: AudioBufferSourceNode | null = null;
  private loopTimer: ReturnType<typeof setInterval> | null = null;
  private stepIdx = 0;
  private gestureBound = false;

  constructor() {
    if (typeof window !== 'undefined') {
      try {
        const savedVol = localStorage.getItem(STORAGE_VOL_KEY);
        const savedMuted = localStorage.getItem(STORAGE_MUTED_KEY);
        if (savedVol !== null) {
          const parsed = Number(savedVol);
          if (!Number.isNaN(parsed) && parsed >= 0 && parsed <= 1) {
            this.state.volume = parsed;
          }
        }
        if (savedMuted === 'true') {
          this.state.isMuted = true;
        }
      } catch {
        // Ignore storage errors
      }
    }
  }

  public getState(): BgmState {
    return { ...this.state };
  }

  public subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    listener(this.getState());
    return () => {
      this.listeners.delete(listener);
    };
  }

  private emit() {
    const snap = this.getState();
    this.listeners.forEach((fn) => fn(snap));
  }

  private getMp3Path(): string {
    return isChristmasThemeActive() ? '/audio/christmas-cafe.mp3' : '/audio/jazz-cafe.mp3';
  }

  private async checkCustomMp3(): Promise<boolean> {
    if (this.mp3Checked) return this.hasCustomMp3;
    this.mp3Checked = true;
    try {
      const res = await fetch(this.getMp3Path(), { method: 'HEAD' });
      const ct = res.headers.get('content-type') || '';
      this.hasCustomMp3 = res.ok && (ct.includes('audio') || ct.includes('octet-stream'));
    } catch {
      this.hasCustomMp3 = false;
    }
    this.state.source = this.hasCustomMp3 ? 'mp3' : 'synth';
    return this.hasCustomMp3;
  }

  /**
   * Call on app mount: starts automatically at 30% (unless previously muted),
   * or queues a one-time gesture listener if browser autoplay policy blocks it.
   */
  public async initAutoStart() {
    if (typeof window === 'undefined') return;
    if (window.location.pathname.startsWith('/exam')) {
      this.pause();
      return;
    }
    if (this.state.isMuted || this.state.isPlaying) return;

    await this.checkCustomMp3();

    const started = await this.tryStart();
    if (!started && !this.gestureBound) {
      this.state.awaitingGesture = true;
      this.emit();
      this.bindFirstGesture();
    }
  }

  private bindFirstGesture() {
    if (this.gestureBound || typeof window === 'undefined') return;
    this.gestureBound = true;

    const onGesture = async () => {
      window.removeEventListener('pointerdown', onGesture, true);
      window.removeEventListener('keydown', onGesture, true);
      this.gestureBound = false;

      if (window.location.pathname.startsWith('/exam')) return;
      if (!this.state.isMuted && !this.state.isPlaying) {
        await this.play();
      }
    };

    window.addEventListener('pointerdown', onGesture, { capture: true, passive: true });
    window.addEventListener('keydown', onGesture, { capture: true, passive: true });
  }

  private async tryStart(): Promise<boolean> {
    if (this.hasCustomMp3) {
      return this.startMp3();
    }
    return this.startSynth();
  }

  private getTargetMp3Volume(): number {
    const effective = this.state.isMuted ? 0 : this.state.volume;
    return Math.max(0, Math.min(1, effective * MP3_GAIN_SCALE));
  }

  private cancelMp3Fade() {
    if (this.mp3FadeRaf !== null && typeof cancelAnimationFrame !== 'undefined') {
      cancelAnimationFrame(this.mp3FadeRaf);
      this.mp3FadeRaf = null;
    }
  }

  private fadeMp3In(durationMs = MP3_FADE_IN_MS) {
    if (!this.audioEl || typeof requestAnimationFrame === 'undefined') return;
    this.cancelMp3Fade();
    this.mp3FadeMultiplier = 0;
    this.audioEl.volume = 0;
    const startTime = performance.now();

    const step = (now: number) => {
      if (!this.audioEl || this.audioEl.paused) {
        this.mp3FadeRaf = null;
        return;
      }
      const progress = Math.max(0, Math.min(1, (now - startTime) / durationMs));
      // Ease-out curve for gentle ambient entrance
      this.mp3FadeMultiplier = Math.max(0, Math.min(1, 1 - Math.pow(1 - progress, 2)));
      this.audioEl.volume = Math.max(0, Math.min(1, this.getTargetMp3Volume() * this.mp3FadeMultiplier));
      if (progress < 1) {
        this.mp3FadeRaf = requestAnimationFrame(step);
      } else {
        this.mp3FadeMultiplier = 1;
        this.mp3FadeRaf = null;
      }
    };

    this.mp3FadeRaf = requestAnimationFrame(step);
  }

  private async startMp3(): Promise<boolean> {
    try {
      if (!this.audioEl) {
        this.audioEl = new Audio(this.getMp3Path());
        this.audioEl.loop = true;
        this.audioEl.preload = 'auto';

        // Smoothly taper volume over the ending reverb tail & fade back in on loop wrap
        this.audioEl.addEventListener('timeupdate', () => {
          const el = this.audioEl;
          if (!el || el.paused || !Number.isFinite(el.duration) || el.duration <= MP3_LOOP_TAIL_FADE_SEC * 2) {
            return;
          }
          const remaining = el.duration - el.currentTime;
          if (remaining <= MP3_LOOP_TAIL_FADE_SEC) {
            this.cancelMp3Fade();
            this.mp3WasInTailFade = true;
            const tailRatio = Math.max(0, remaining / MP3_LOOP_TAIL_FADE_SEC);
            this.mp3FadeMultiplier = tailRatio;
            el.volume = this.getTargetMp3Volume() * tailRatio;
          } else if (this.mp3WasInTailFade && el.currentTime < 2) {
            this.mp3WasInTailFade = false;
            this.fadeMp3In(1000);
          }
        });
      }

      this.mp3WasInTailFade = false;
      this.audioEl.volume = 0;
      await this.audioEl.play();
      this.fadeMp3In(MP3_FADE_IN_MS);
      this.state.isPlaying = true;
      this.state.awaitingGesture = false;
      this.emit();
      return true;
    } catch {
      return false;
    }
  }

  private async startSynth(): Promise<boolean> {
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return false;

      if (!this.ctx) {
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = 0;
        this.masterGain.connect(this.ctx.destination);
      }

      if (this.ctx.state === 'suspended') {
        await this.ctx.resume();
      }

      if (this.ctx.state !== 'running') {
        return false;
      }

      // Smooth fade-in to target volume
      const now = this.ctx.currentTime;
      const target = this.state.isMuted ? 0 : this.state.volume * 0.45;
      this.masterGain!.gain.cancelScheduledValues(now);
      this.masterGain!.gain.setTargetAtTime(target, now, 0.35);

      if (!isChristmasThemeActive()) {
        this.startVinylCrackle();
      }

      if (!this.loopTimer) {
        this.playBar();
        // ~74 BPM (or gentle ~92 BPM Christmas music box = 2600ms/bar)
        const barMs = isChristmasThemeActive() ? 2600 : 3240;
        this.loopTimer = setInterval(() => this.playBar(), barMs);
      }

      this.state.isPlaying = true;
      this.state.awaitingGesture = false;
      this.emit();
      return true;
    } catch {
      return false;
    }
  }

  private startVinylCrackle() {
    if (!this.ctx || !this.masterGain || this.vinylNode) return;
    const sampleRate = this.ctx.sampleRate;
    const length = sampleRate * 4;
    const buffer = this.ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);

    for (let i = 0; i < length; i++) {
      // Very gentle warm café room air + rare soft vinyl ticks
      const white = (Math.random() * 2 - 1) * 0.006;
      const pop = Math.random() > 0.9996 ? (Math.random() * 2 - 1) * 0.09 : 0;
      data[i] = white + pop;
    }

    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1800;
    filter.Q.value = 0.7;

    const gain = this.ctx.createGain();
    gain.gain.value = 0.35;

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start();
    this.vinylNode = src;
  }

  private playBar() {
    if (!this.ctx || !this.masterGain || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime;

    if (isChristmasThemeActive()) {
      const bar = CHRISTMAS_PROGRESSION[this.stepIdx % CHRISTMAS_PROGRESSION.length];
      this.stepIdx += 1;
      const beatSec = 0.65; // ~92 BPM cheerful cozy Christmas music-box tempo

      // 1. Soft Harp / Music-Box Arpeggio accompaniment (pure major triads, no jazz)
      bar.arp.forEach((freq, idx) => {
        this.playCelestaNote(freq, now + idx * (beatSec * 0.5), 1.6, 0.045);
      });
      bar.arp.slice(1).forEach((freq, idx) => {
        this.playCelestaNote(freq, now + beatSec * 2 + idx * (beatSec * 0.5), 1.2, 0.032);
      });

      // 2. Bright Music-Box / Celesta Christmas melody (Public Domain)
      bar.melody.forEach(([beatOffset, freq, dur]) => {
        this.playCelestaNote(freq, now + beatOffset * beatSec, dur, 0.1);
      });

      // 3. Soft festive sleigh-bell sparkle on beats 1 & 3
      this.playSleighBell(now, 0.018);
      this.playSleighBell(now + beatSec * 2, 0.016);
      return;
    }

    const bar = JAZZ_PROGRESSION[this.stepIdx % JAZZ_PROGRESSION.length];
    this.stepIdx += 1;

    // 1. Warm Rhodes Electric Piano chord (gentle strum arpeggio)
    bar.chord.forEach((freq, idx) => {
      const start = now + idx * 0.045;
      this.playRhodesNote(freq, start, 2.9, 0.085);
    });

    // Subtle syncopated comping hit on beat 3.5
    bar.chord.slice(1, 4).forEach((freq, idx) => {
      const start = now + 2.02 + idx * 0.025;
      this.playRhodesNote(freq, start, 1.0, 0.04);
    });

    // 2. Soft Upright Jazz Bass (beat 1 & beat 3 walking feel)
    this.playBassNote(bar.bass, now, 1.45, 0.16);
    this.playBassNote(bar.bass * 1.498, now + 1.62, 1.25, 0.11); // fifth

    // 3. Soft Café Brush Pulse on beats 2 & 4
    this.playBrush(now + 0.81, 0.025);
    this.playBrush(now + 2.43, 0.025);
  }

  private playRhodesNote(freq: number, start: number, duration: number, peakGain: number) {
    if (!this.ctx || !this.masterGain) return;
    const osc = this.ctx.createOscillator();
    const tine = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const env = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, start);

    tine.type = 'triangle';
    tine.frequency.setValueAtTime(freq * 2, start);

    const tineGain = this.ctx.createGain();
    tineGain.gain.setValueAtTime(0.08, start);
    tineGain.gain.exponentialRampToValueAtTime(0.001, start + 0.35);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1150, start);
    filter.frequency.exponentialRampToValueAtTime(480, start + duration);

    env.gain.setValueAtTime(0.0001, start);
    env.gain.linearRampToValueAtTime(peakGain, start + 0.03);
    env.gain.exponentialRampToValueAtTime(0.0001, start + duration);

    osc.connect(filter);
    tine.connect(tineGain);
    tineGain.connect(filter);
    filter.connect(env);
    env.connect(this.masterGain);

    osc.start(start);
    tine.start(start);
    osc.stop(start + duration + 0.05);
    tine.stop(start + duration + 0.05);
  }

  private playCelestaNote(freq: number, start: number, duration: number, peakGain: number) {
    if (!this.ctx || !this.masterGain) return;
    const osc = this.ctx.createOscillator();
    const overtone = this.ctx.createOscillator();
    const overtoneGain = this.ctx.createGain();
    const env = this.ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, start);

    // Gentle glassy music-box harmonic (3rd partial)
    overtone.type = 'sine';
    overtone.frequency.setValueAtTime(freq * 3, start);
    overtoneGain.gain.setValueAtTime(0.14, start);
    overtoneGain.gain.exponentialRampToValueAtTime(0.001, start + Math.min(0.45, duration));

    env.gain.setValueAtTime(0.0001, start);
    env.gain.linearRampToValueAtTime(peakGain, start + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, start + duration);

    osc.connect(env);
    overtone.connect(overtoneGain);
    overtoneGain.connect(env);
    env.connect(this.masterGain);

    osc.start(start);
    overtone.start(start);
    osc.stop(start + duration + 0.05);
    overtone.stop(start + duration + 0.05);
  }

  private playSleighBell(start: number, peakGain: number) {
    if (!this.ctx || !this.masterGain) return;
    // Soft metallic high-bell cluster (sleigh bell jingle)
    const freqs = [2637, 3136, 3951];
    freqs.forEach((f, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const osc = this.ctx.createOscillator();
      const env = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, start + idx * 0.015);
      env.gain.setValueAtTime(0.0001, start + idx * 0.015);
      env.gain.linearRampToValueAtTime(peakGain, start + idx * 0.015 + 0.01);
      env.gain.exponentialRampToValueAtTime(0.0001, start + idx * 0.015 + 0.22);
      osc.connect(env);
      env.connect(this.masterGain);
      osc.start(start + idx * 0.015);
      osc.stop(start + idx * 0.015 + 0.25);
    });
  }

  private playBassNote(freq: number, start: number, duration: number, peakGain: number) {
    if (!this.ctx || !this.masterGain) return;
    const osc = this.ctx.createOscillator();
    const filter = this.ctx.createBiquadFilter();
    const env = this.ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, start);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(240, start);

    env.gain.setValueAtTime(0.0001, start);
    env.gain.linearRampToValueAtTime(peakGain, start + 0.04);
    env.gain.exponentialRampToValueAtTime(0.0001, start + duration);

    osc.connect(filter);
    filter.connect(env);
    env.connect(this.masterGain);

    osc.start(start);
    osc.stop(start + duration + 0.05);
  }

  private playBrush(start: number, peakGain: number) {
    if (!this.ctx || !this.masterGain) return;
    const len = Math.floor(this.ctx.sampleRate * 0.09);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const src = this.ctx.createBufferSource();
    src.buffer = buf;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 3500;

    const env = this.ctx.createGain();
    env.gain.setValueAtTime(0.0001, start);
    env.gain.linearRampToValueAtTime(peakGain, start + 0.015);
    env.gain.exponentialRampToValueAtTime(0.0001, start + 0.085);

    src.connect(filter);
    filter.connect(env);
    env.connect(this.masterGain);

    src.start(start);
  }

  public async play() {
    await this.checkCustomMp3();
    if (this.state.isMuted) {
      this.state.isMuted = false;
      this.savePrefs();
    }
    await this.tryStart();
  }

  public pause() {
    this.cancelMp3Fade();
    if (this.audioEl) {
      this.audioEl.pause();
    }
    if (this.loopTimer) {
      clearInterval(this.loopTimer);
      this.loopTimer = null;
    }
    if (this.vinylNode) {
      try {
        this.vinylNode.stop();
      } catch {
        // already stopped
      }
      this.vinylNode = null;
    }
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(0, now, 0.15);
    }
    this.state.isPlaying = false;
    this.state.awaitingGesture = false;
    this.emit();
  }

  public async togglePlay() {
    if (this.state.isPlaying) {
      this.pause();
    } else {
      await this.play();
    }
  }

  public setVolume(vol: number) {
    const clamped = Math.max(0, Math.min(1, vol));
    this.state.volume = clamped;
    if (clamped > 0 && this.state.isMuted) {
      this.state.isMuted = false;
    } else if (clamped === 0) {
      this.state.isMuted = true;
    }
    this.applyVolume();
    this.savePrefs();
    this.emit();
  }

  public async toggleMute() {
    this.state.isMuted = !this.state.isMuted;
    if (!this.state.isMuted && !this.state.isPlaying) {
      await this.play();
    } else {
      this.applyVolume();
    }
    this.savePrefs();
    this.emit();
  }

  private applyVolume() {
    const effective = this.state.isMuted ? 0 : this.state.volume;
    if (this.audioEl) {
      this.audioEl.volume = this.getTargetMp3Volume() * this.mp3FadeMultiplier;
    }
    if (this.ctx && this.masterGain) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(effective * 0.45, now, 0.08);
    }
  }

  private savePrefs() {
    try {
      localStorage.setItem(STORAGE_VOL_KEY, String(this.state.volume));
      localStorage.setItem(STORAGE_MUTED_KEY, String(this.state.isMuted));
    } catch {
      // Ignore storage errors
    }
  }
}

export const jazzCafeAudio = new JazzCafeAudioEngine();
