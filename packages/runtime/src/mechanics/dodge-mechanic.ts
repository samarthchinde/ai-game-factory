import type { DodgeSpec } from '@ai-game-factory/gdl';
import Phaser from 'phaser';
import {
  createDodgeState,
  moveDodgePlayer,
  spawnDodgeItem,
  stepDodgeState,
  type DodgeState,
} from '../core/dodge-logic.js';
import { getUiString } from '../core/i18n.js';
import { burstParticles, drawStyledPanel, hexToInt, shakeScreen, spawnScorePopup } from '../core/visuals.js';
import type { GameTestHooks, MechanicContext, MechanicInstance } from './types.js';

export function createDodgeMechanic(): MechanicInstance {
  let sceneRef: Phaser.Scene | null = null;
  let ctxRef: MechanicContext | null = null;
  let state: DodgeState | null = null;
  let container: Phaser.GameObjects.Container | null = null;
  let unsubInput: (() => void) | null = null;
  let spawnTimer: Phaser.Time.TimerEvent | null = null;
  let tickTimer: Phaser.Time.TimerEvent | null = null;

  function render(): void {
    if (!sceneRef || !ctxRef || !state || !container) return;
    container.removeAll(true);

    const scene = sceneRef;
    const ctx = ctxRef;
    const spec = ctx.spec as DodgeSpec;
    const { width } = scene.scale;
    const palette = spec.theme.palette;
    const font = spec.theme.fontFamily;

    if (state.finished) {
      ctx.audio.play(state.won ? 'win' : 'lose');
      ctx.events.emit('level_completed', { level: 1, score: state.score, won: state.won });
      ctx.onFinish({
        score: state.score,
        completed: state.won,
        props: { livesLeft: state.lives },
      });
      return;
    }

    const scoreLabel = getUiString('score', ctx.locale, spec.strings);
    const primaryInt = hexToInt(palette.primary, 0xf97316);
    container.add(
      drawStyledPanel(scene, width / 2, 76, width - 24, 38, {
        fill: 0x0f172a,
        border: primaryInt,
        alpha: 0.85,
        radius: 14,
        shadow: false,
      }),
    );
    container.add([
      scene.add.text(24, 76, `❤️ ${state.lives}`, {
        fontFamily: font,
        fontSize: '15px',
        color: '#f8fafc',
      }).setOrigin(0, 0.5),
      scene.add.text(width - 24, 76, `${scoreLabel}: ${state.score}`, {
        fontFamily: font,
        fontSize: '15px',
        fontStyle: 'bold',
        color: palette.accent,
      }).setOrigin(1, 0.5),
    ]);

    for (const item of state.items) {
      const texKey =
        item.kind === 'collectible'
          ? scene.textures.exists('gf_asset_collectible')
            ? 'gf_asset_collectible'
            : 'gf_asset_collectible-sprite'
          : scene.textures.exists('gf_asset_enemy')
            ? 'gf_asset_enemy'
            : 'gf_asset_obstacle-sprite';
      if (scene.textures.exists(texKey)) {
        container.add(scene.add.image(item.x, item.y, texKey).setDisplaySize(32, 32));
      } else {
        container.add(scene.add.text(item.x, item.y, item.emoji, { fontSize: '28px' }).setOrigin(0.5));
      }
    }

    const heroTex = scene.textures.exists('gf_asset_player') ? 'gf_asset_player' : 'gf_asset_hero-sprite';
    if (scene.textures.exists(heroTex)) {
      container.add(scene.add.image(state.playerX, 560, heroTex).setDisplaySize(44, 44));
    } else {
      container.add(
        scene.add.text(state.playerX, 560, spec.mechanic.params.playerEmoji, { fontSize: '36px' }).setOrigin(0.5),
      );
    }
  }

  return {
    id: 'dodge',
    create(scene, ctx) {
      sceneRef = scene;
      ctxRef = ctx;
      const spec = ctx.spec as DodgeSpec;
      state = createDodgeState(spec);
      container = scene.add.container(0, 0);
      ctx.events.emit('level_started', { level: 1 });
      render();

      unsubInput = ctx.input.subscribe((evt) => {
        if (!state || !sceneRef) return;
        if (evt.type === 'move') {
          if (typeof evt.x === 'number') {
            state = moveDodgePlayer(state, evt.x, sceneRef.scale.width);
          } else if (typeof evt.dx === 'number') {
            state = moveDodgePlayer(state, state.playerX + evt.dx * 28, sceneRef.scale.width);
          }
          render();
        }
      });

      spawnTimer = scene.time.addEvent({
        delay: spec.mechanic.params.spawnEveryMs,
        loop: true,
        callback: () => {
          if (!state || !sceneRef || sceneRef.scene.isPaused()) return;
          const x = 32 + Math.random() * (sceneRef.scale.width - 64);
          const isCollectible = Math.random() < 0.3;
          state = spawnDodgeItem(state, spec, x, isCollectible);
        },
      });

      tickTimer = scene.time.addEvent({
        delay: 50,
        loop: true,
        callback: () => {
          if (!state || !ctxRef || !sceneRef || sceneRef.scene.isPaused()) return;
          const stepRes = stepDodgeState(state, spec, 0.05, 560, sceneRef.scale.height);
          state = stepRes.state;
          if (stepRes.hitObstacle) {
            ctxRef.audio.play('wrong');
            shakeScreen(sceneRef, 0.012, 160);
            burstParticles(sceneRef, state.playerX, 550, '#ef4444', 10);
          }
          if (stepRes.collected) {
            ctxRef.audio.play('correct');
            burstParticles(sceneRef, state.playerX, 550, spec.theme.palette.accent, 10);
            spawnScorePopup(sceneRef, state.playerX, 520, '+10', '#4ade80');
          }
          render();
        },
      });
    },
    destroy() {
      unsubInput?.();
      spawnTimer?.remove(false);
      tickTimer?.remove(false);
      container?.destroy(true);
      sceneRef = null;
      ctxRef = null;
      state = null;
      container = null;
    },
    getTestHooks(): GameTestHooks {
      return {
        getState: () => ({
          mechanic: 'dodge',
          score: state?.score ?? 0,
          lives: state?.lives ?? 0,
          finished: state?.finished ?? false,
        }),
        act: (name, arg) => {
          if (!state || !sceneRef) return;
          if (name === 'move' && typeof arg === 'number') {
            state = moveDodgePlayer(state, arg, sceneRef.scale.width);
            render();
          }
        },
        solve: () => {
          if (!state || !ctxRef) return;
          state = { ...state, score: state.goalScore, won: true, finished: true };
          render();
        },
      };
    },
  };
}

