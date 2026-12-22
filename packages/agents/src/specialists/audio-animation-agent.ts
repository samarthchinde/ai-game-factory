import type {
  AnimationDesignSpec,
  ArtStyle,
  AssetManifestEntry,
  AudioDesignSpec,
  AudioPreset,
  MechanicType,
  MusicGenre,
} from '@ai-game-factory/gdl';
import { buildAudioAnimationPrompt, type LLMRouter } from '@ai-game-factory/llm';

export interface AudioAnimationOutput {
  preset: AudioPreset;
  sfxVolume: number;
  music: {
    enabled: boolean;
    genre: MusicGenre;
    volume: number;
  };
  design?: AudioDesignSpec;
  animationIntensity?: 'subtle' | 'normal' | 'juicy';
  animationDesign?: AnimationDesignSpec;
  usedFallback: boolean;
  attempts: number;
  assets: AssetManifestEntry[];
}

const VALID_PRESETS = new Set<AudioPreset>(['playful', 'calm', 'arcade', 'none']);
const VALID_GENRES = new Set<MusicGenre>(['upbeat', 'ambient', 'arcade', 'puzzle', 'none']);
const VALID_MOODS = new Set<AudioDesignSpec['mood']>(['calm', 'mysterious', 'energetic', 'heroic', 'tense', 'playful']);
const VALID_INTENSITIES = new Set<AudioDesignSpec['intensity']>(['low', 'medium', 'high']);
const VALID_SOUNDSCAPES = new Set<AudioDesignSpec['ambientSoundscape']>([
  'underwater', 'forest', 'cyber_city', 'dungeon', 'space', 'arcade', 'none',
]);
const VALID_SFX_STYLES = new Set<AudioDesignSpec['sfxStyle']>([
  'soft_sine', 'warm_triangle', 'crisp_chiptune', 'synth_pulse',
]);
const VALID_ANIM_INTENSITY = new Set<'subtle' | 'normal' | 'juicy'>(['subtle', 'normal', 'juicy']);
const VALID_IDLE = new Set<AnimationDesignSpec['idleStyle']>(['gentle_float', 'breathe', 'hover_bob', 'alert_pulse']);
const VALID_MOVE = new Set<AnimationDesignSpec['moveStyle']>(['glide', 'bouncy_run', 'snappy_dash', 'march']);
const VALID_COLLECT_FX = new Set<AnimationDesignSpec['collectFeedback']>(['sparkle_burst', 'gentle_ripple', 'neon_flash']);
const VALID_ENEMY_MOTION = new Set<AnimationDesignSpec['enemyMotion']>(['smooth_glide', 'erratic_dart', 'heavy_patrol']);
const VALID_TRANSITION = new Set<AnimationDesignSpec['transitionStyle']>(['fade', 'flash', 'slide']);

function clamp(n: unknown, min: number, max: number, fallback: number): number {
  return typeof n === 'number' && Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : fallback;
}

function genreForMechanic(mechanic: MechanicType, tone: string): { preset: AudioPreset; genre: MusicGenre } {
  if (
    mechanic === 'dodge' ||
    mechanic === 'race' ||
    mechanic === 'stack' ||
    mechanic === 'platformer' ||
    mechanic === 'tower-defense' ||
    mechanic === 'prototype3d'
  ) {
    return { preset: 'arcade', genre: 'arcade' };
  }
  if (mechanic === 'match' || mechanic === 'guess') {
    return { preset: 'playful', genre: 'puzzle' };
  }
  if (mechanic === 'draw') {
    return { preset: 'calm', genre: 'ambient' };
  }
  const lowerTone = tone.toLowerCase();
  if (lowerTone.includes('calm') || lowerTone.includes('relax') || lowerTone.includes('peace')) {
    return { preset: 'calm', genre: 'ambient' };
  }
  return { preset: 'playful', genre: 'upbeat' };
}

function buildFallbackDesign(input: {
  mechanic: MechanicType;
  tone: string;
  artStyle?: ArtStyle;
  preset: AudioPreset;
  genre: MusicGenre;
}): { audioDesign: AudioDesignSpec; animationIntensity: 'subtle' | 'normal' | 'juicy'; animationDesign: AnimationDesignSpec } {
  const isCalm = input.preset === 'calm' || input.genre === 'ambient';
  const isFuturistic = input.artStyle === 'futuristic';
  return {
    audioDesign: {
      mood: isCalm ? 'calm' : isFuturistic ? 'tense' : 'energetic',
      intensity: isCalm ? 'low' : 'medium',
      tempoBpm: isCalm ? 78 : isFuturistic ? 136 : 118,
      ambientSoundscape: isFuturistic ? 'cyber_city' : isCalm ? 'underwater' : 'arcade',
      sfxStyle: isCalm ? 'soft_sine' : isFuturistic ? 'synth_pulse' : 'warm_triangle',
      pitchShift: isCalm ? 0.88 : isFuturistic ? 1.15 : 1.0,
    },
    animationIntensity: isCalm ? 'subtle' : 'juicy',
    animationDesign: {
      idleStyle: isCalm ? 'gentle_float' : isFuturistic ? 'alert_pulse' : 'breathe',
      moveStyle: isCalm ? 'glide' : isFuturistic ? 'snappy_dash' : 'bouncy_run',
      jumpSquash: isCalm ? 0.06 : 0.12,
      collectFeedback: isCalm ? 'gentle_ripple' : isFuturistic ? 'neon_flash' : 'sparkle_burst',
      enemyMotion: isCalm ? 'smooth_glide' : isFuturistic ? 'erratic_dart' : 'heavy_patrol',
      transitionStyle: isCalm ? 'fade' : isFuturistic ? 'flash' : 'slide',
    },
  };
}

export async function runAudioAndAnimationAgent(input: {
  mechanic: MechanicType;
  tone: string;
  audioEnabled: boolean;
  title?: string;
  prompt?: string;
  artStyle?: ArtStyle;
  animationEnabled?: boolean;
  router?: LLMRouter;
  jobId?: string;
}): Promise<AudioAnimationOutput> {
  if (!input.audioEnabled) {
    return {
      preset: 'none',
      sfxVolume: 0,
      music: { enabled: false, genre: 'none', volume: 0 },
      usedFallback: false,
      attempts: 0,
      assets: [],
    };
  }

  const base = genreForMechanic(input.mechanic, input.tone);
  let preset = base.preset;
  let genre = base.genre;
  let sfxVolume = 0.75;
  let musicVolume = 0.3;
  const fb = buildFallbackDesign({ ...input, preset, genre });
  let design: AudioDesignSpec = fb.audioDesign;
  let animationIntensity: 'subtle' | 'normal' | 'juicy' = fb.animationIntensity;
  let animationDesign: AnimationDesignSpec = fb.animationDesign;
  let usedFallback = true;
  let attempts = 0;

  if (input.router) {
    try {
      const promptPair = buildAudioAnimationPrompt({
        title: input.title ?? `${input.mechanic} game`,
        prompt: input.prompt ?? input.tone,
        mechanic: input.mechanic,
        artStyle: input.artStyle ?? 'cartoon',
        tone: input.tone,
      });
      const res = await input.router.callJSON<{
        audio: Record<string, unknown>;
        animation: Record<string, unknown>;
      }>({
        jobId: input.jobId,
        task: 'audio_animation',
        system: promptPair.system,
        user: promptPair.user,
        maxTokens: promptPair.maxTokens,
        validate: (v) => {
          if (!v || typeof v !== 'object') return { ok: false, issues: ['Expected object'] };
          const obj = v as Record<string, unknown>;
          if (!obj.audio || typeof obj.audio !== 'object') return { ok: false, issues: ['Missing audio object'] };
          if (!obj.animation || typeof obj.animation !== 'object') return { ok: false, issues: ['Missing animation object'] };
          return { ok: true, data: obj as { audio: Record<string, unknown>; animation: Record<string, unknown> } };
        },
      });
      attempts = res.attempts;
      const a = res.data.audio;
      const anim = res.data.animation;

      if (typeof a.preset === 'string' && VALID_PRESETS.has(a.preset as AudioPreset) && a.preset !== 'none') {
        preset = a.preset as AudioPreset;
      }
      if (typeof a.musicGenre === 'string' && VALID_GENRES.has(a.musicGenre as MusicGenre) && a.musicGenre !== 'none') {
        genre = a.musicGenre as MusicGenre;
      }
      sfxVolume = clamp(a.sfxVolume, 0.2, 1, 0.75);
      musicVolume = clamp(a.musicVolume, 0.1, 0.6, 0.3);

      const rawCues = a.eventCues && typeof a.eventCues === 'object' ? (a.eventCues as Record<string, unknown>) : undefined;
      const cleanCue = (k: string) =>
        rawCues && typeof rawCues[k] === 'string' && rawCues[k].trim().length > 0
          ? rawCues[k].trim().slice(0, 60)
          : undefined;

      design = {
        mood: VALID_MOODS.has(a.mood as AudioDesignSpec['mood']) ? (a.mood as AudioDesignSpec['mood']) : fb.audioDesign.mood,
        intensity: VALID_INTENSITIES.has(a.intensity as AudioDesignSpec['intensity'])
          ? (a.intensity as AudioDesignSpec['intensity'])
          : fb.audioDesign.intensity,
        tempoBpm: Math.round(clamp(a.tempoBpm, 60, 180, fb.audioDesign.tempoBpm)),
        ambientSoundscape: VALID_SOUNDSCAPES.has(a.ambientSoundscape as AudioDesignSpec['ambientSoundscape'])
          ? (a.ambientSoundscape as AudioDesignSpec['ambientSoundscape'])
          : fb.audioDesign.ambientSoundscape,
        sfxStyle: VALID_SFX_STYLES.has(a.sfxStyle as AudioDesignSpec['sfxStyle'])
          ? (a.sfxStyle as AudioDesignSpec['sfxStyle'])
          : fb.audioDesign.sfxStyle,
        pitchShift: Number(clamp(a.pitchShift, 0.6, 1.5, fb.audioDesign.pitchShift).toFixed(2)),
        ...(rawCues
          ? {
              eventCues: {
                ...(cleanCue('jump') ? { jump: cleanCue('jump') } : {}),
                ...(cleanCue('collect') ? { collect: cleanCue('collect') } : {}),
                ...(cleanCue('hurt') ? { hurt: cleanCue('hurt') } : {}),
                ...(cleanCue('checkpoint') ? { checkpoint: cleanCue('checkpoint') } : {}),
                ...(cleanCue('victory') ? { victory: cleanCue('victory') } : {}),
                ...(cleanCue('gameOver') ? { gameOver: cleanCue('gameOver') } : {}),
              },
            }
          : {}),
      };

      animationIntensity = VALID_ANIM_INTENSITY.has(anim.intensity as 'subtle' | 'normal' | 'juicy')
        ? (anim.intensity as 'subtle' | 'normal' | 'juicy')
        : fb.animationIntensity;
      animationDesign = {
        idleStyle: VALID_IDLE.has(anim.idleStyle as AnimationDesignSpec['idleStyle'])
          ? (anim.idleStyle as AnimationDesignSpec['idleStyle'])
          : fb.animationDesign.idleStyle,
        moveStyle: VALID_MOVE.has(anim.moveStyle as AnimationDesignSpec['moveStyle'])
          ? (anim.moveStyle as AnimationDesignSpec['moveStyle'])
          : fb.animationDesign.moveStyle,
        jumpSquash: Number(clamp(anim.jumpSquash, 0.04, 0.28, fb.animationDesign.jumpSquash).toFixed(2)),
        collectFeedback: VALID_COLLECT_FX.has(anim.collectFeedback as AnimationDesignSpec['collectFeedback'])
          ? (anim.collectFeedback as AnimationDesignSpec['collectFeedback'])
          : fb.animationDesign.collectFeedback,
        enemyMotion: VALID_ENEMY_MOTION.has(anim.enemyMotion as AnimationDesignSpec['enemyMotion'])
          ? (anim.enemyMotion as AnimationDesignSpec['enemyMotion'])
          : fb.animationDesign.enemyMotion,
        transitionStyle: VALID_TRANSITION.has(anim.transitionStyle as AnimationDesignSpec['transitionStyle'])
          ? (anim.transitionStyle as AnimationDesignSpec['transitionStyle'])
          : fb.animationDesign.transitionStyle,
      };
      usedFallback = false;
    } catch {
      // Safe deterministic fallback preserved on LLM failure/invalid output
      usedFallback = true;
    }
  }

  const assets: AssetManifestEntry[] = [
    {
      id: `bgm-${genre}`,
      name: `${design.mood} ${genre} background loop (${design.tempoBpm} BPM)`,
      type: 'audio',
      format: 'webaudio',
      status: usedFallback ? 'fallback' : 'ready',
      provider: 'procedural-webaudio',
      modelId: 'parivestra-webaudio-v1',
      source: 'generated-procedural',
      licence: 'CC0-1.0',
      commercialSafe: 'yes',
      prompt: `Looping ${design.mood} ${genre} music (${design.ambientSoundscape}) for ${input.mechanic}`,
    },
    {
      id: `sfx-${preset}`,
      name: `${preset} ${design.sfxStyle} SFX pack`,
      type: 'audio',
      format: 'webaudio',
      status: usedFallback ? 'fallback' : 'ready',
      provider: 'procedural-webaudio',
      modelId: 'parivestra-webaudio-v1',
      source: 'generated-procedural',
      licence: 'CC0-1.0',
      commercialSafe: 'yes',
    },
  ];

  return {
    preset,
    sfxVolume,
    music: {
      enabled: true,
      genre,
      volume: musicVolume,
    },
    design,
    animationIntensity,
    animationDesign,
    usedFallback,
    attempts,
    assets,
  };
}

