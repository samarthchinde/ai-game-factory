import type { AnimationDesignSpec } from '@ai-game-factory/gdl';
import type Phaser from 'phaser';

export type CharacterAnimState = 'idle' | 'run' | 'jump' | 'fall' | 'attack' | 'hurt' | 'death';

export interface CharacterAnimInput {
  grounded: boolean;
  vx: number;
  vy: number;
  attacking?: boolean;
  hurt?: boolean;
  dead?: boolean;
}

export function resolveCharacterAnimState(input: CharacterAnimInput): CharacterAnimState {
  if (input.dead) return 'death';
  if (input.hurt) return 'hurt';
  if (input.attacking) return 'attack';
  if (!input.grounded) {
    return input.vy < -15 ? 'jump' : 'fall';
  }
  if (Math.abs(input.vx) > 8) return 'run';
  return 'idle';
}

export function applyCharacterAnimation(
  scene: Phaser.Scene,
  sprite: Phaser.GameObjects.Sprite,
  animPrefix: string,
  state: CharacterAnimState,
  baseScale: { x: number; y: number },
  timeSec = 0,
  design?: AnimationDesignSpec,
): void {
  const candidates: string[] = [
    `${animPrefix}_${state}`,
    ...(state === 'fall' ? [`${animPrefix}_jump`] : []),
    `${animPrefix}_idle`,
  ];

  const match = candidates.find((k) => scene.anims.exists(k));
  if (match) {
    if (sprite.anims.currentAnim?.key !== match) {
      sprite.play(match);
    }
    sprite.setScale(baseScale.x, baseScale.y);
    return;
  }

  const squash = design?.jumpSquash ?? 0.08;
  // Lightweight procedural fallback preserving aspect ratio
  if (state === 'run') {
    const freq = design?.moveStyle === 'snappy_dash' ? 24 : design?.moveStyle === 'glide' ? 10 : 18;
    const amp = design?.moveStyle === 'glide' ? 0.03 : 0.06;
    const bob = Math.sin(timeSec * freq) * amp;
    sprite.setScale(baseScale.x * (1 + bob), baseScale.y * (1 - bob));
  } else if (state === 'jump') {
    sprite.setScale(baseScale.x * (1 - squash), baseScale.y * (1 + squash));
  } else if (state === 'fall') {
    sprite.setScale(baseScale.x * (1 + squash * 0.65), baseScale.y * (1 - squash * 0.65));
  } else if (state === 'attack') {
    sprite.setScale(baseScale.x * 1.15, baseScale.y * 0.92);
  } else if (state === 'hurt') {
    sprite.setScale(baseScale.x * 0.9, baseScale.y * 0.9);
  } else {
    const idleFreq =
      design?.idleStyle === 'alert_pulse' ? 7 : design?.idleStyle === 'gentle_float' ? 2.2 : 3.5;
    const idleAmp = design?.idleStyle === 'alert_pulse' ? 0.04 : 0.025;
    const breathe = Math.sin(timeSec * idleFreq) * idleAmp;
    sprite.setScale(baseScale.x * (1 + breathe), baseScale.y * (1 - breathe));
  }
}

