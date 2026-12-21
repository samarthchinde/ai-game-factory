import type { PlatformerParams } from '@ai-game-factory/gdl';
import { describe, expect, it } from 'vitest';
import {
  canJumpBetween,
  computeDifficultyProfile,
  generatePlatformerLevel,
  generateValidatedPlatformerLevel,
  validatePlatformerLevel,
} from './core/platformer-level-gen.js';
import { createPlatformerState, stepPlatformer } from './core/platformer-logic.js';

const BASE_PARAMS: PlatformerParams = {
  playerColor: '#38bdf8',
  enemyColor: '#ef4444',
  platformColor: '#334155',
  gravity: 920,
  jumpForce: 430,
  moveSpeed: 230,
  lives: 3,
  levels: 3,
  coinsPerLevel: 5,
  enemiesPerLevel: 2,
  spikesPerLevel: 2,
  movingPlatforms: true,
  difficulty: 'medium',
  seed: 4242,
  checkpoints: true,
};

describe('Platformer Level Generation, Difficulty & Validation', () => {
  it('generates deterministic layouts for the same seed and varied layouts across levels 1, 2, 3', () => {
    const lv1a = generateValidatedPlatformerLevel({ params: BASE_PARAMS, level: 1, width: 800, height: 450 });
    const lv1b = generateValidatedPlatformerLevel({ params: BASE_PARAMS, level: 1, width: 800, height: 450 });
    expect(lv1a.level).toEqual(lv1b.level);
    expect(lv1a.validation.ok).toBe(true);

    const lv2 = generateValidatedPlatformerLevel({ params: BASE_PARAMS, level: 2, width: 800, height: 450 });
    const lv3 = generateValidatedPlatformerLevel({ params: BASE_PARAMS, level: 3, width: 800, height: 450 });

    expect(lv1a.level.profile.archetype).not.toBe(lv2.level.profile.archetype);
    expect(lv2.level.profile.archetype).not.toBe(lv3.level.profile.archetype);
    expect(lv1a.level.platforms).not.toEqual(lv2.level.platforms);
    expect(lv2.level.platforms).not.toEqual(lv3.level.platforms);
    expect(lv1a.level.checkpointX).toBeDefined();
  });

  it('scales difficulty measurably across easy, medium, and hard tiers', () => {
    const easy = computeDifficultyProfile({ ...BASE_PARAMS, difficulty: 'easy' }, 1);
    const med = computeDifficultyProfile({ ...BASE_PARAMS, difficulty: 'medium' }, 1);
    const hard = computeDifficultyProfile({ ...BASE_PARAMS, difficulty: 'hard' }, 1);

    expect(easy.minPlatformWidth).toBeGreaterThan(med.minPlatformWidth);
    expect(med.minPlatformWidth).toBeGreaterThan(hard.minPlatformWidth);
    expect(easy.gapRatio).toBeLessThan(med.gapRatio);
    expect(med.gapRatio).toBeLessThan(hard.gapRatio);
    expect(easy.enemySpeedMultiplier).toBeLessThan(med.enemySpeedMultiplier);
    expect(med.enemySpeedMultiplier).toBeLessThan(hard.enemySpeedMultiplier);
    expect(hard.spikeCount).toBeGreaterThanOrEqual(med.spikeCount);
  });

  it('verifies jump reachability using actual physics constants', () => {
    const from = { x: 100, y: 380, w: 120, h: 18 };
    const reachable = { x: 260, y: 320, w: 100, h: 18 };
    const tooHigh = { x: 200, y: 120, w: 100, h: 18 };
    const tooFar = { x: 680, y: 380, w: 80, h: 18 };

    expect(canJumpBetween(from, reachable, 920, 430, 230)).toBe(true);
    expect(canJumpBetween(from, tooHigh, 920, 430, 230)).toBe(false);
    expect(canJumpBetween(from, tooFar, 920, 430, 230)).toBe(false);
  });

  it('rejects invalid levels with unreachable goals, unreachable coins, or spawn hazards', () => {
    const valid = generatePlatformerLevel({ params: BASE_PARAMS, level: 1, width: 800, height: 450 });

    // Unreachable goal
    const badGoal = structuredClone(valid);
    badGoal.goalY = 30;
    const resGoal = validatePlatformerLevel(badGoal, { ...BASE_PARAMS, jumpForce: 260 }, 800, 450);
    expect(resGoal.ok).toBe(false);
    expect(resGoal.issues.some((i) => i.includes('Goal'))).toBe(true);

    // Unreachable coin
    const badCoin = structuredClone(valid);
    badCoin.coins[0]!.y = 20;
    const resCoin = validatePlatformerLevel(badCoin, { ...BASE_PARAMS, jumpForce: 260 }, 800, 450);
    expect(resCoin.ok).toBe(false);
    expect(resCoin.issues.some((i) => i.includes('Collectible'))).toBe(true);

    // Spike right on spawn
    const badSpike = structuredClone(valid);
    badSpike.spikes.push({ id: 99, x: valid.playerStartX + 10, y: valid.playerStartY });
    const resSpike = validatePlatformerLevel(badSpike, BASE_PARAMS, 800, 450);
    expect(resSpike.ok).toBe(false);
    expect(resSpike.issues.some((i) => i.includes('Spike'))).toBe(true);
  });

  it('advances across 3 levels to victory and respawns at checkpoint on fall', () => {
    const state = createPlatformerState(BASE_PARAMS, 1, 800, 450);
    expect(state.level).toBe(1);
    expect(state.checkpointX).toBeDefined();

    // Activate checkpoint
    state.playerX = state.checkpointX!;
    state.playerY = state.checkpointY!;
    stepPlatformer(state, { move: 0, jump: false }, 0.016, 800, 450);
    expect(state.checkpointReached).toBe(true);

    // Fall off map -> respawn at checkpoint
    state.playerY = 520;
    const hurtEv = stepPlatformer(state, { move: 0, jump: false }, 0.016, 800, 450);
    expect(hurtEv.hurt).toBe(true);
    expect(state.playerX).toBe(state.checkpointX);

    // Reach goal on level 1 -> 2 -> 3 -> win
    state.playerX = state.goalX;
    state.playerY = state.goalY;
    const ev1 = stepPlatformer(state, { move: 0, jump: false }, 0.016, 800, 450);
    expect(ev1.levelCleared).toBe(true);
    expect(state.level).toBe(2);

    state.playerX = state.goalX;
    state.playerY = state.goalY;
    const ev2 = stepPlatformer(state, { move: 0, jump: false }, 0.016, 800, 450);
    expect(ev2.levelCleared).toBe(true);
    expect(state.level).toBe(3);

    state.playerX = state.goalX;
    state.playerY = state.goalY;
    const ev3 = stepPlatformer(state, { move: 0, jump: false }, 0.016, 800, 450);
    expect(ev3.finished).toBe(true);
    expect(ev3.won).toBe(true);
  });

  it('enforces crystal key-item objectives, locked/unlocked exit, flying enemy archetypes, and game over', () => {
    const state = createPlatformerState(
      {
        ...BASE_PARAMS,
        levels: 1,
        lives: 2,
        enemiesPerLevel: 4,
        collectibleType: 'crystal',
        enemyArchetypes: ['ground_patrol', 'flying'],
        objectives: [
          {
            id: 'crystals',
            name: 'Magic Crystals',
            description: 'Collect 3 magical crystals',
            type: 'collect_key_items',
            itemType: 'crystal',
            requiredCount: 3,
          },
          {
            id: 'checkpoint',
            name: 'Checkpoint',
            description: 'Activate the temple checkpoint',
            type: 'activate_checkpoint',
            itemType: 'checkpoint',
            requiredCount: 1,
          },
          {
            id: 'exit',
            name: 'Temple Gate',
            description: 'Reach the unlocked exit',
            type: 'reach_exit',
            itemType: 'exit',
            requiredCount: 1,
          },
        ],
      },
      1,
      800,
      450,
    );

    const keyItems = state.coins.filter((c) => c.isKeyItem);
    expect(keyItems.length).toBe(3);
    expect(keyItems.every((c) => c.itemType === 'crystal')).toBe(true);
    expect(state.enemies.some((e) => e.archetype === 'flying')).toBe(true);
    expect(state.enemies.some((e) => e.archetype === 'ground_patrol')).toBe(true);
    expect(state.exitUnlocked).toBe(false);

    // Flying enemy oscillates vertically
    const flyer = state.enemies.find((e) => e.archetype === 'flying')!;
    const y0 = flyer.y;
    stepPlatformer(state, { move: 0, jump: false }, 0.25, 800, 450);
    expect(flyer.y).not.toBe(y0);

    // Reaching goal while exit is locked must NOT clear the level
    state.playerX = state.goalX;
    state.playerY = state.goalY;
    const lockedEv = stepPlatformer(state, { move: 0, jump: false }, 0.016, 800, 450);
    expect(lockedEv.finished).toBe(false);
    expect(state.exitUnlocked).toBe(false);

    // Collect 3 crystals and activate checkpoint -> exit unlocks
    for (const c of keyItems) {
      state.playerX = c.x;
      state.playerY = c.y;
      stepPlatformer(state, { move: 0, jump: false }, 0.016, 800, 450);
    }
    state.playerX = state.checkpointX!;
    state.playerY = state.checkpointY!;
    stepPlatformer(state, { move: 0, jump: false }, 0.016, 800, 450);
    expect(state.exitUnlocked).toBe(true);

    // Reaching unlocked goal -> victory
    state.playerX = state.goalX;
    state.playerY = state.goalY;
    const winEv = stepPlatformer(state, { move: 0, jump: false }, 0.016, 800, 450);
    expect(winEv.finished).toBe(true);
    expect(winEv.won).toBe(true);

    // Game Over when lives reach 0
    const loseState = createPlatformerState({ ...BASE_PARAMS, lives: 1 }, 1, 800, 450);
    loseState.playerY = 600;
    const loseEv = stepPlatformer(loseState, { move: 0, jump: false }, 0.016, 800, 450);
    expect(loseEv.finished).toBe(true);
    expect(loseEv.won).toBe(false);
  });
});

