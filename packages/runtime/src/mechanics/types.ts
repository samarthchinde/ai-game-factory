import type { GdlSpec, MechanicType } from '@ai-game-factory/gdl';
import type Phaser from 'phaser';
import type { ProceduralAudio } from '../core/audio.js';
import type { EventBus } from '../core/events.js';
import type { InputBus } from '../core/input.js';
import type { PlatformAdapter } from '../core/platform.js';
import type { GameStorage } from '../core/storage.js';

export interface GameTestHooks {
  getState(): Record<string, unknown>;
  act(name: string, arg?: unknown): void;
  solve(): void;
}

export interface MechanicFinishResult {
  score: number;
  completed: boolean;
  props?: Record<string, unknown>;
}

export interface MechanicContext {
  spec: GdlSpec;
  locale: string;
  storage: GameStorage;
  events: EventBus;
  audio: ProceduralAudio;
  input: InputBus;
  platform: PlatformAdapter;
  onFinish(result: MechanicFinishResult): void;
}

export interface MechanicInstance {
  id: MechanicType;
  create(scene: Phaser.Scene, ctx: MechanicContext): void;
  destroy(): void;
  getTestHooks(): GameTestHooks;
}

export type MechanicFactory = () => MechanicInstance;

