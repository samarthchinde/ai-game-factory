import { validateSpec, type DodgeSpec, type GdlSpec, type PlatformerSpec } from '@ai-game-factory/gdl';
import { describe, expect, it } from 'vitest';
import { getUiString } from './core/i18n.js';
import { GameStorage, MemoryStorage } from './core/storage.js';
import {
  computeResponsiveLayout,
  defaultControlsHintForMechanic,
  formatHudText,
  resolveUiConfig,
} from './core/ui-config.js';

const PLAT_SPEC: PlatformerSpec = {
  gdlVersion: '1.0',
  identity: {
    id: 'ui-plat',
    title: { en: 'UI Plat' },
    description: { en: 'Test' },
    locales: ['en'],
    ageRating: 'all',
  },
  mechanic: {
    type: 'platformer',
    params: {
      playerColor: '#38bdf8',
      enemyColor: '#ef4444',
      platformColor: '#334155',
      gravity: 900,
      jumpForce: 400,
      moveSpeed: 220,
      lives: 3,
      levels: 3,
      coinsPerLevel: 5,
      enemiesPerLevel: 2,
      combatEnabled: true,
    },
  },
  scoring: { pointsPerCorrect: 50, timeBonus: 0, streakBonus: 0 },
  input: ['tap'],
  theme: {
    palette: { primary: '#22c55e', accent: '#facc15', background: '#0f172a', text: '#f8fafc' },
    fontFamily: '"Trebuchet MS", sans-serif',
    emoji: { icon: '⚔️' },
  },
  audio: { preset: 'arcade' },
  strings: {},
  social: { scorecard: true, shareText: { en: 'Play!' } },
  monetisation: { adMoments: [] },
  distribution: { targets: ['web'] },
};

describe('Phase 2.5 Reusable 2D UI/UX System', () => {
  it('resolves mechanic-appropriate HUD and controls defaults and honors custom GDL ui config', () => {
    const ui = resolveUiConfig(PLAT_SPEC);
    expect(ui.hud.showLives).toBe(true);
    expect(ui.hud.showCollectibles).toBe(true);
    expect(ui.hud.showTimer).toBe(false);
    expect(defaultControlsHintForMechanic(PLAT_SPEC)).toContain('ATK');

    const hudStr = formatHudText(ui.hud, {
      level: 2,
      maxLevels: 3,
      lives: 3,
      coinsCollected: 4,
      coinsTotal: 5,
      score: 250,
    });
    expect(hudStr).toBe('LVL 2/3 · ♥ 3 · 🪙 4/5 · SCORE 250');

    const dodgeSpec: DodgeSpec = {
      ...PLAT_SPEC,
      mechanic: {
        type: 'dodge',
        params: {
          playerEmoji: '🐒',
          obstacleEmojis: ['🪨'],
          collectibleEmojis: ['🍎'],
          lives: 3,
          baseSpeed: 160,
          speedRamp: 10,
          spawnEveryMs: 900,
        },
      },
    };
    const dodgeUi = resolveUiConfig(dodgeSpec);
    expect(dodgeUi.hud.showLevel).toBe(false);
    expect(dodgeUi.hud.showLives).toBe(true);
  });

  it('computes non-overlapping responsive layouts for desktop (800x450) and mobile (360x640)', () => {
    const desktop = computeResponsiveLayout(800, 450);
    expect(desktop.compact).toBe(true);
    expect(desktop.buttonHeight).toBeGreaterThanOrEqual(44);
    expect(desktop.firstButtonY + desktop.buttonHeight * 2 + desktop.buttonGap).toBeLessThanOrEqual(450);

    const mobile = computeResponsiveLayout(360, 640);
    expect(mobile.compact).toBe(false);
    expect(mobile.cardWidth).toBeLessThanOrEqual(360 - 28);
    expect(mobile.buttonHeight).toBeGreaterThanOrEqual(44);
    expect(mobile.firstButtonY + mobile.buttonHeight * 3 + mobile.buttonGap * 2).toBeLessThanOrEqual(640);
  });

  it('persists clamped audio volumes in GameStorage and resolves en/hi UI strings', () => {
    const storage = new GameStorage('ui-test', new MemoryStorage());
    storage.setSfxVolume(1.4);
    storage.setMusicVolume(-0.5);
    expect(storage.getSfxVolume()).toBe(1);
    expect(storage.getMusicVolume()).toBe(0);

    expect(getUiString('howToPlay', 'en')).toBe('How to Play');
    expect(getUiString('settings', 'en')).toBe('Settings');
    expect(getUiString('gameOver', 'en')).toBe('Game Over');
    expect(getUiString('restart', 'hi')).toBe('पुनः शुरू करें');
  });

  it('validates GDL ui configuration in validateSpec', () => {
    const base = structuredClone(PLAT_SPEC) as GdlSpec;
    base.ui = {
      subtitle: 'PLATFORMER · CARTOON',
      controlsHint: 'Use arrows to move and Space to jump',
      hud: { showScore: true, showLives: true, showTimer: false },
    };
    const res = validateSpec(base);
    expect(res.issues).toEqual([]);
    expect(res.ok).toBe(true);

    const bad = structuredClone(base) as unknown as Record<string, unknown>;
    bad.ui = { unknownField: 123 };
    expect(validateSpec(bad).ok).toBe(false);
  });
});
