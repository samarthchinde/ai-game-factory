import type { GdlSpec, Prototype3DSpec } from '@ai-game-factory/gdl';
import Phaser from 'phaser';
import { ProceduralAudio } from './core/audio.js';
import { EventBus } from './core/events.js';
import { InputBus } from './core/input.js';
import { createNoopPlatformAdapter, type PlatformAdapter } from './core/platform.js';
import { GameStorage } from './core/storage.js';
import { createDodgeMechanic } from './mechanics/dodge-mechanic.js';
import { createDrawMechanic } from './mechanics/draw-mechanic.js';
import { createGuessMechanic } from './mechanics/guess-mechanic.js';
import { createMatchMechanic } from './mechanics/match-mechanic.js';
import { createPlatformerMechanic } from './mechanics/platformer-mechanic.js';
import { createQuizMechanic } from './mechanics/quiz-mechanic.js';
import { createRaceMechanic } from './mechanics/race-mechanic.js';
import { createStackMechanic } from './mechanics/stack-mechanic.js';
import { createTowerDefenseMechanic } from './mechanics/tower-defense-mechanic.js';
import { registerMechanic } from './mechanics/registry.js';
import { BootScene } from './scenes/BootScene.js';
import { MenuScene } from './scenes/MenuScene.js';
import { PlayScene } from './scenes/PlayScene.js';
import { ResultsScene } from './scenes/ResultsScene.js';
import type { RuntimeSession } from './scenes/session.js';
import { startPrototype3D } from './three/prototype3d.js';

export const RUNTIME_VERSION = '0.1.0';

export interface StartGameOptions {
  spec: GdlSpec;
  container: HTMLElement | string;
  analyticsUrl?: string;
  versionId?: string;
  platform?: Partial<PlatformAdapter>;
}

let registered = false;
function ensureDefaultMechanics(): void {
  if (registered) return;
  registered = true;
  registerMechanic('quiz', createQuizMechanic);
  registerMechanic('guess', createGuessMechanic);
  registerMechanic('match', createMatchMechanic);
  registerMechanic('dodge', createDodgeMechanic);
  registerMechanic('race', createRaceMechanic);
  registerMechanic('stack', createStackMechanic);
  registerMechanic('draw', createDrawMechanic);
  registerMechanic('platformer', createPlatformerMechanic);
  registerMechanic('tower-defense', createTowerDefenseMechanic);
}

export function startGame(options: StartGameOptions): { destroy(): void } {
  if (options.spec.gameType === '3d-prototype' || options.spec.mechanic.type === 'prototype3d') {
    return startPrototype3D({
      spec: options.spec as Prototype3DSpec,
      container: options.container,
      analyticsUrl: options.analyticsUrl,
      versionId: options.versionId,
    });
  }

  ensureDefaultMechanics();

  const { spec, container, analyticsUrl, versionId, platform: platformOverride } = options;
  const gameId = spec.identity.id;
  const storage = new GameStorage(gameId);
  const savedLocale = storage.getLocale();
  const initialLocale =
    savedLocale && spec.identity.locales.includes(savedLocale)
      ? savedLocale
      : (spec.identity.locales[0] ?? 'en');

  const globalPlatform =
    typeof globalThis.window !== 'undefined' ? globalThis.window.__PLATFORM__ : undefined;
  const platform = createNoopPlatformAdapter({
    ...globalPlatform,
    ...platformOverride,
  });

  const testMode =
    typeof globalThis.window !== 'undefined' &&
    new URLSearchParams(globalThis.window.location.search).get('test') === '1';

  const events = new EventBus({
    gameId,
    versionId,
    platform: platform.id,
    analyticsUrl,
    debugConsole: typeof globalThis.window !== 'undefined' && globalThis.window.location.hostname === 'localhost',
  });

  const session: RuntimeSession = {
    spec,
    locale: initialLocale,
    storage,
    events,
    audio: new ProceduralAudio(
      spec.audio.preset,
      storage.isMuted(),
      spec.audio.sfxVolume ?? 0.75,
      spec.audio.music?.volume ?? 0.25,
      spec.audio.design,
    ),
    input: new InputBus(),
    platform,
    lastScore: 0,
    bestScore: storage.getBestScore(),
    testMode,
  };

  const parent =
    typeof container === 'string'
      ? (document.getElementById(container) ?? container)
      : container;

  const isLandscapeGame =
    (spec.mechanic.type === 'race' ||
      spec.mechanic.type === 'platformer' ||
      spec.mechanic.type === 'tower-defense') &&
    typeof globalThis.window !== 'undefined' &&
    globalThis.window.innerWidth >= 700;
  const gameWidth = isLandscapeGame ? 800 : 360;
  const gameHeight = isLandscapeGame ? 450 : 640;

  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent,
    width: gameWidth,
    height: gameHeight,
    backgroundColor: spec.theme.palette.background,
    scale: {
      mode: Phaser.Scale.FIT,
      autoCenter: Phaser.Scale.CENTER_BOTH,
    },
    scene: [BootScene, MenuScene, PlayScene, ResultsScene],
  });

  game.registry.set('session', session);

  return {
    destroy() {
      events.flush();
      game.destroy(true);
    },
  };
}

if (typeof globalThis.window !== 'undefined') {
  globalThis.window.GameFactory = {
    version: RUNTIME_VERSION,
    start: startGame,
  };
}

