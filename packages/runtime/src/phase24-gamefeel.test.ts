import type { PlatformerParams } from '@ai-game-factory/gdl';
import { describe, expect, it } from 'vitest';
import { ProceduralAudio } from './core/audio.js';
import { resolveCharacterAnimState } from './core/character-anim.js';
import { createPlatformerState, stepPlatformer } from './core/platformer-logic.js';

const COMBAT_PARAMS: PlatformerParams = {
  playerColor: '#38bdf8',
  enemyColor: '#ef4444',
  platformColor: '#334155',
  gravity: 900,
  jumpForce: 420,
  moveSpeed: 220,
  lives: 3,
  levels: 2,
  coinsPerLevel: 4,
  enemiesPerLevel: 2,
  spikesPerLevel: 1,
  movingPlatforms: false,
  difficulty: 'medium',
  seed: 777,
  checkpoints: true,
  combatEnabled: true,
  enemyBehavior: 'chase',
};

describe('Phase 2.4 Animation, Enemy AI, Combat & Audio', () => {
  it('resolves character animation states accurately from player physics and combat state', () => {
    expect(resolveCharacterAnimState({ grounded: true, vx: 0, vy: 0 })).toBe('idle');
    expect(resolveCharacterAnimState({ grounded: true, vx: 180, vy: 0 })).toBe('run');
    expect(resolveCharacterAnimState({ grounded: false, vx: 50, vy: -220 })).toBe('jump');
    expect(resolveCharacterAnimState({ grounded: false, vx: 50, vy: 140 })).toBe('fall');
    expect(resolveCharacterAnimState({ grounded: true, vx: 0, vy: 0, attacking: true })).toBe('attack');
    expect(resolveCharacterAnimState({ grounded: true, vx: 0, vy: 0, hurt: true })).toBe('hurt');
    expect(resolveCharacterAnimState({ grounded: false, vx: 0, vy: 0, dead: true })).toBe('death');
  });

  it('supports chase enemy AI clamped within patrol bounds', () => {
    const state = createPlatformerState(COMBAT_PARAMS, 1, 800, 450);
    const enemy = state.enemies[0]!;
    expect(enemy.behavior).toBe('chase');

    // Place player to the left of enemy within aggro range
    state.playerX = Math.max(20, enemy.minX - 20);
    state.playerY = enemy.y;
    enemy.vx = 60; // initially moving right
    stepPlatformer(state, { move: 0, jump: false }, 0.05, 800, 450);
    // Should turn left toward player and stay within [minX, maxX]
    expect(enemy.vx).toBeLessThan(0);
    expect(enemy.x).toBeGreaterThanOrEqual(enemy.minX);
  });

  it('handles attack input, enemy defeat, hurt invulnerability window, and game over', () => {
    const state = createPlatformerState(COMBAT_PARAMS, 1, 800, 450);
    const enemy = state.enemies[0]!;

    // Player attacks enemy in front
    state.playerX = enemy.x - 24;
    state.playerY = enemy.y;
    state.facing = 1;
    const atkEv = stepPlatformer(state, { move: 0, jump: false, attack: true }, 0.016, 800, 450);
    expect(atkEv.attacked).toBe(true);
    expect(atkEv.stompedEnemy).toBe(true);
    expect(enemy.alive).toBe(false);
    expect(state.score).toBe(100);

    // Invulnerability prevents rapid multi-hit drain
    const enemy2 = state.enemies[1]!;
    state.playerX = enemy2.x;
    state.playerY = enemy2.y;
    const hit1 = stepPlatformer(state, { move: 0, jump: false }, 0.016, 800, 450);
    expect(hit1.hurt).toBe(true);
    expect(state.lives).toBe(2);
    expect(state.invulnTimer).toBeGreaterThan(0);

    state.playerX = enemy2.x;
    state.playerY = enemy2.y;
    const hit2 = stepPlatformer(state, { move: 0, jump: false }, 0.016, 800, 450);
    expect(hit2.hurt).toBe(false);
    expect(state.lives).toBe(2);

    // Drain remaining lives -> game over
    state.invulnTimer = 0;
    state.playerX = enemy2.x;
    state.playerY = enemy2.y;
    stepPlatformer(state, { move: 0, jump: false }, 0.016, 800, 450);
    state.invulnTimer = 0;
    state.playerX = enemy2.x;
    state.playerY = enemy2.y;
    const overEv = stepPlatformer(state, { move: 0, jump: false }, 0.016, 800, 450);
    expect(overEv.finished).toBe(true);
    expect(overEv.won).toBe(false);
  });

  it('clamps and manages WebAudio SFX and music volumes safely without AudioContext', () => {
    const audio = new ProceduralAudio('arcade', false, 0.8, 0.3);
    expect(audio.getSfxVolume()).toBe(0.8);
    expect(audio.getMusicVolume()).toBe(0.3);

    audio.setSfxVolume(1.5);
    audio.setMusicVolume(-0.2);
    expect(audio.getSfxVolume()).toBe(1);
    expect(audio.getMusicVolume()).toBe(0);

    audio.setMuted(true);
    expect(audio.isMuted()).toBe(true);
    // Safe no-ops in headless/Node without AudioContext
    expect(() => {
      audio.play('jump');
      audio.play('collect');
      audio.play('attack');
      audio.play('hit');
      audio.play('defeat');
    }).not.toThrow();
  });
});

