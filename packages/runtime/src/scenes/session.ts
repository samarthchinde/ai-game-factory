import type { GdlSpec } from '@ai-game-factory/gdl';
import type { ProceduralAudio } from '../core/audio.js';
import type { EventBus } from '../core/events.js';
import type { InputBus } from '../core/input.js';
import type { PlatformAdapter } from '../core/platform.js';
import type { GameStorage } from '../core/storage.js';
import type { GameTestHooks } from '../mechanics/types.js';

export interface RuntimeSession {
  spec: GdlSpec;
  locale: string;
  storage: GameStorage;
  events: EventBus;
  audio: ProceduralAudio;
  input: InputBus;
  platform: PlatformAdapter;
  lastScore: number;
  lastCompleted?: boolean;
  bestScore: number;
  testMode: boolean;
}

declare global {
  interface Window {
    __GAME_TEST__?: GameTestHooks;
    __PLATFORM__?: Partial<PlatformAdapter>;
    GameFactory?: {
      version: string;
      start: (opts: {
        spec: GdlSpec;
        container: HTMLElement | string;
        analyticsUrl?: string;
        versionId?: string;
        platform?: Partial<PlatformAdapter>;
      }) => { destroy(): void };
    };
  }
}

export function setGlobalTestHooks(hooks: GameTestHooks | undefined): void {
  if (typeof globalThis.window !== 'undefined') {
    globalThis.window.__GAME_TEST__ = hooks;
  }
}

