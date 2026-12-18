import type {
  AssetManifestEntry,
  AudioPreset,
  MechanicType,
  MusicGenre,
} from '@ai-game-factory/gdl';

export interface AudioAnimationOutput {
  preset: AudioPreset;
  sfxVolume: number;
  music: {
    enabled: boolean;
    genre: MusicGenre;
    volume: number;
  };
  assets: AssetManifestEntry[];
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
  if (lowerTone.includes('calm') || lowerTone.includes('relax')) {
    return { preset: 'calm', genre: 'ambient' };
  }
  return { preset: 'playful', genre: 'upbeat' };
}

export async function runAudioAndAnimationAgent(input: {
  mechanic: MechanicType;
  tone: string;
  audioEnabled: boolean;
}): Promise<AudioAnimationOutput> {
  if (!input.audioEnabled) {
    return {
      preset: 'none',
      sfxVolume: 0,
      music: { enabled: false, genre: 'none', volume: 0 },
      assets: [],
    };
  }

  const { preset, genre } = genreForMechanic(input.mechanic, input.tone);
  const assets: AssetManifestEntry[] = [
    {
      id: `bgm-${genre}`,
      name: `${genre} procedural background loop`,
      type: 'audio',
      format: 'webaudio',
      status: 'ready',
      provider: 'procedural-webaudio',
      modelId: 'parivestra-webaudio-v1',
      source: 'generated-procedural',
      licence: 'CC0-1.0',
      commercialSafe: 'yes',
      prompt: `Looping ${genre} music for ${input.mechanic}`,
    },
    {
      id: `sfx-${preset}`,
      name: `${preset} UI & gameplay SFX pack`,
      type: 'audio',
      format: 'webaudio',
      status: 'ready',
      provider: 'procedural-webaudio',
      modelId: 'parivestra-webaudio-v1',
      source: 'generated-procedural',
      licence: 'CC0-1.0',
      commercialSafe: 'yes',
    },
  ];

  return {
    preset,
    sfxVolume: 0.75,
    music: {
      enabled: true,
      genre,
      volume: 0.3,
    },
    assets,
  };
}

