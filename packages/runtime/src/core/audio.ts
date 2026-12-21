import type { AudioDesignSpec, AudioPreset, MusicGenre } from '@ai-game-factory/gdl';

export type SoundEffect =
  | 'correct'
  | 'wrong'
  | 'tap'
  | 'win'
  | 'lose'
  | 'tick'
  | 'jump'
  | 'collect'
  | 'attack'
  | 'hit'
  | 'defeat';

interface ToneStep {
  freq: number;
  duration: number;
  type: OscillatorType;
  gain: number;
}

const PRESET_TONES: Record<Exclude<AudioPreset, 'none'>, Record<SoundEffect, ToneStep[]>> = {
  playful: {
    tap: [{ freq: 520, duration: 0.05, type: 'sine', gain: 0.12 }],
    correct: [
      { freq: 523, duration: 0.08, type: 'triangle', gain: 0.16 },
      { freq: 659, duration: 0.12, type: 'triangle', gain: 0.16 },
    ],
    wrong: [{ freq: 220, duration: 0.16, type: 'sawtooth', gain: 0.12 }],
    win: [
      { freq: 523, duration: 0.09, type: 'triangle', gain: 0.16 },
      { freq: 659, duration: 0.09, type: 'triangle', gain: 0.16 },
      { freq: 784, duration: 0.18, type: 'triangle', gain: 0.18 },
    ],
    lose: [
      { freq: 330, duration: 0.12, type: 'sawtooth', gain: 0.12 },
      { freq: 220, duration: 0.2, type: 'sawtooth', gain: 0.12 },
    ],
    tick: [{ freq: 880, duration: 0.03, type: 'sine', gain: 0.05 }],
    jump: [
      { freq: 320, duration: 0.05, type: 'triangle', gain: 0.14 },
      { freq: 520, duration: 0.08, type: 'triangle', gain: 0.12 },
    ],
    collect: [
      { freq: 659, duration: 0.05, type: 'triangle', gain: 0.15 },
      { freq: 988, duration: 0.09, type: 'triangle', gain: 0.15 },
    ],
    attack: [{ freq: 280, duration: 0.06, type: 'sawtooth', gain: 0.1 }],
    hit: [{ freq: 180, duration: 0.14, type: 'sawtooth', gain: 0.14 }],
    defeat: [
      { freq: 440, duration: 0.05, type: 'triangle', gain: 0.14 },
      { freq: 660, duration: 0.08, type: 'triangle', gain: 0.14 },
    ],
  },
  calm: {
    tap: [{ freq: 440, duration: 0.05, type: 'sine', gain: 0.08 }],
    correct: [{ freq: 587, duration: 0.14, type: 'sine', gain: 0.1 }],
    wrong: [{ freq: 261, duration: 0.14, type: 'sine', gain: 0.08 }],
    win: [
      { freq: 440, duration: 0.12, type: 'sine', gain: 0.1 },
      { freq: 554, duration: 0.18, type: 'sine', gain: 0.1 },
    ],
    lose: [{ freq: 247, duration: 0.2, type: 'sine', gain: 0.08 }],
    tick: [{ freq: 660, duration: 0.02, type: 'sine', gain: 0.04 }],
    jump: [{ freq: 380, duration: 0.08, type: 'sine', gain: 0.09 }],
    collect: [{ freq: 660, duration: 0.1, type: 'sine', gain: 0.1 }],
    attack: [{ freq: 260, duration: 0.06, type: 'sine', gain: 0.08 }],
    hit: [{ freq: 200, duration: 0.12, type: 'sine', gain: 0.09 }],
    defeat: [{ freq: 520, duration: 0.1, type: 'sine', gain: 0.09 }],
  },
  arcade: {
    tap: [{ freq: 660, duration: 0.04, type: 'square', gain: 0.08 }],
    correct: [
      { freq: 587, duration: 0.06, type: 'square', gain: 0.1 },
      { freq: 880, duration: 0.1, type: 'square', gain: 0.1 },
    ],
    wrong: [{ freq: 180, duration: 0.18, type: 'square', gain: 0.1 }],
    win: [
      { freq: 523, duration: 0.07, type: 'square', gain: 0.1 },
      { freq: 659, duration: 0.07, type: 'square', gain: 0.1 },
      { freq: 1046, duration: 0.16, type: 'square', gain: 0.1 },
    ],
    lose: [
      { freq: 294, duration: 0.1, type: 'square', gain: 0.1 },
      { freq: 165, duration: 0.22, type: 'square', gain: 0.1 },
    ],
    tick: [{ freq: 988, duration: 0.02, type: 'square', gain: 0.04 }],
    jump: [
      { freq: 294, duration: 0.04, type: 'square', gain: 0.08 },
      { freq: 587, duration: 0.07, type: 'square', gain: 0.08 },
    ],
    collect: [
      { freq: 784, duration: 0.05, type: 'square', gain: 0.09 },
      { freq: 1175, duration: 0.09, type: 'square', gain: 0.09 },
    ],
    attack: [{ freq: 240, duration: 0.05, type: 'sawtooth', gain: 0.09 }],
    hit: [{ freq: 150, duration: 0.14, type: 'square', gain: 0.1 }],
    defeat: [
      { freq: 392, duration: 0.05, type: 'square', gain: 0.09 },
      { freq: 784, duration: 0.09, type: 'square', gain: 0.09 },
    ],
  },
};

const MUSIC_PATTERNS: Record<Exclude<MusicGenre, 'none'>, { notes: number[]; tempoMs: number; wave: OscillatorType }> = {
  upbeat: { notes: [262, 330, 392, 523, 392, 330, 294, 392], tempoMs: 280, wave: 'triangle' },
  ambient: { notes: [220, 262, 330, 294, 220, 196, 262, 247], tempoMs: 520, wave: 'sine' },
  arcade: { notes: [330, 392, 440, 523, 440, 392, 330, 294], tempoMs: 210, wave: 'square' },
  puzzle: { notes: [294, 349, 440, 392, 349, 330, 294, 262], tempoMs: 360, wave: 'sine' },
};

export class ProceduralAudio {
  private ctx: AudioContext | null = null;
  private muted: boolean;
  private sfxVolume: number;
  private musicVolume: number;
  private musicTimer: ReturnType<typeof setInterval> | null = null;
  private activeGenre: MusicGenre = 'none';
  private musicStep = 0;

  constructor(
    private readonly preset: AudioPreset,
    initialMuted = false,
    sfxVolume = 0.75,
    musicVolume = 0.25,
    private readonly design?: AudioDesignSpec,
  ) {
    this.muted = initialMuted;
    this.sfxVolume = Math.max(0, Math.min(1, sfxVolume));
    this.musicVolume = Math.max(0, Math.min(1, musicVolume));
  }

  getDesignSummary(): AudioDesignSpec | null {
    return this.design ?? null;
  }

  getSfxVolume(): number {
    return this.sfxVolume;
  }

  setSfxVolume(vol: number): void {
    this.sfxVolume = Math.max(0, Math.min(1, vol));
  }

  getMusicVolume(): number {
    return this.musicVolume;
  }

  setMusicVolume(vol: number): void {
    this.musicVolume = Math.max(0, Math.min(1, vol));
  }

  unlock(): void {
    if (this.preset === 'none' || typeof globalThis.AudioContext === 'undefined') {
      return;
    }
    if (!this.ctx) {
      this.ctx = new globalThis.AudioContext();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) {
      this.stopMusic();
    }
  }

  isMuted(): boolean {
    return this.muted;
  }

  startMusic(genre: MusicGenre): void {
    if (this.muted || genre === 'none' || this.preset === 'none') {
      this.stopMusic();
      return;
    }
    if (this.activeGenre === genre && this.musicTimer !== null) {
      return; // Prevent duplicate overlapping music tracks
    }
    this.stopMusic();
    this.unlock();
    if (!this.ctx) return;

    this.activeGenre = genre;
    this.musicStep = 0;
    const pat = MUSIC_PATTERNS[genre];
    const tempoMs = this.design?.tempoBpm
      ? Math.max(120, Math.min(800, Math.round(60_000 / (this.design.tempoBpm * 2))))
      : pat.tempoMs;
    const pitchShift = this.design?.pitchShift ?? 1;
    const waveMap: Record<NonNullable<AudioDesignSpec['sfxStyle']>, OscillatorType> = {
      soft_sine: 'sine',
      warm_triangle: 'triangle',
      crisp_chiptune: 'square',
      synth_pulse: 'sawtooth',
    };
    const musicWave = this.design?.sfxStyle ? waveMap[this.design.sfxStyle] : pat.wave;

    this.musicTimer = setInterval(() => {
      if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
      const baseFreq = pat.notes[this.musicStep % pat.notes.length] ?? 262;
      const freq = Math.max(80, Math.min(2000, baseFreq * pitchShift));
      this.musicStep += 1;

      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = musicWave;
      osc.frequency.setValueAtTime(freq, now);
      const peak = 0.06 * this.musicVolume;
      gain.gain.setValueAtTime(Math.max(0.001, peak), now);
      gain.gain.exponentialRampToValueAtTime(0.0005, now + (tempoMs / 1000) * 0.85);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + (tempoMs / 1000) * 0.9);
    }, tempoMs);
  }

  stopMusic(): void {
    if (this.musicTimer !== null) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
    this.activeGenre = 'none';
  }

  play(effect: SoundEffect): void {
    if (this.muted || this.preset === 'none') {
      return;
    }
    this.unlock();
    if (!this.ctx) {
      return;
    }

    const steps = PRESET_TONES[this.preset][effect];
    const pitchShift = this.design?.pitchShift ?? 1;
    const waveMap: Record<NonNullable<AudioDesignSpec['sfxStyle']>, OscillatorType> = {
      soft_sine: 'sine',
      warm_triangle: 'triangle',
      crisp_chiptune: 'square',
      synth_pulse: 'sawtooth',
    };
    const overrideWave = this.design?.sfxStyle ? waveMap[this.design.sfxStyle] : undefined;
    let offset = this.ctx.currentTime;
    for (const step of steps) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = overrideWave ?? step.type;
      osc.frequency.setValueAtTime(Math.max(60, Math.min(3000, step.freq * pitchShift)), offset);
      gain.gain.setValueAtTime(Math.max(0.001, step.gain * this.sfxVolume), offset);
      gain.gain.exponentialRampToValueAtTime(0.001, offset + step.duration);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(offset);
      osc.stop(offset + step.duration);
      offset += step.duration;
    }
  }
}
