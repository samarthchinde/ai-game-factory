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

  // Lightweight procedural fallback preserving aspect ratio
  if (state === 'run') {
    const bob = Math.sin(timeSec * 18) * 0.06;
    sprite.setScale(baseScale.x * (1 + bob), baseScale.y * (1 - bob));
  } else if (state === 'jump') {
    sprite.setScale(baseScale.x * 0.92, baseScale.y * 1.08);
  } else if (state === 'fall') {
    sprite.setScale(baseScale.x * 1.05, baseScale.y * 0.95);
  } else if (state === 'attack') {
    sprite.setScale(baseScale.x * 1.15, baseScale.y * 0.92);
  } else if (state === 'hurt') {
    sprite.setScale(baseScale.x * 0.9, baseScale.y * 0.9);
  } else {
    const breathe = Math.sin(timeSec * 3.5) * 0.025;
    sprite.setScale(baseScale.x * (1 + breathe), baseScale.y * (1 - breathe));
  }
}

