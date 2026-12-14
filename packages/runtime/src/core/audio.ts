import type { AudioPreset } from '@ai-game-factory/gdl';

export type SoundEffect = 'correct' | 'wrong' | 'tap' | 'win' | 'lose' | 'tick';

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
  },
};

export class ProceduralAudio {
  private ctx: AudioContext | null = null;
  private muted: boolean;

  constructor(
    private readonly preset: AudioPreset,
    initialMuted = false,
  ) {
    this.muted = initialMuted;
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
  }

  isMuted(): boolean {
    return this.muted;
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
    let offset = this.ctx.currentTime;
    for (const step of steps) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = step.type;
      osc.frequency.setValueAtTime(step.freq, offset);
      gain.gain.setValueAtTime(step.gain, offset);
      gain.gain.exponentialRampToValueAtTime(0.001, offset + step.duration);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(offset);
      osc.stop(offset + step.duration);
      offset += step.duration;
    }
  }
}

