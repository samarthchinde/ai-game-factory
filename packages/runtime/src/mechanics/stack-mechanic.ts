import type { StackSpec } from '@ai-game-factory/gdl';
import Phaser from 'phaser';
import { getUiString } from '../core/i18n.js';
import {
  createStackState,
  dropStackBlock,
  stepStackMover,
  type StackState,
} from '../core/stack-logic.js';
import {
  burstParticles,
  drawStyledPanel,
  hexToInt,
  shakeScreen,
  spawnScorePopup,
} from '../core/visuals.js';
import type { GameTestHooks, MechanicContext, MechanicInstance } from './types.js';

export function createStackMechanic(): MechanicInstance {
  let sceneRef: Phaser.Scene | null = null;
  let ctxRef: MechanicContext | null = null;
  let state: StackState | null = null;
  let container: Phaser.GameObjects.Container | null = null;
  let unsubInput: (() => void) | null = null;
  let tickTimer: Phaser.Time.TimerEvent | null = null;

  function render(): void {
    if (!sceneRef || !ctxRef || !state || !container) return;
    container.removeAll(true);

    const scene = sceneRef;
    const ctx = ctxRef;
    const spec = ctx.spec as StackSpec;
    const { width, height } = scene.scale;
    const palette = spec.theme.palette;
    const font = spec.theme.fontFamily;

    if (state.finished) {
      ctx.audio.play(state.won ? 'win' : 'lose');
      ctx.events.emit('level_completed', { level: state.level, score: state.score, won: state.won });
      ctx.onFinish({
        score: state.score,
        completed: state.won,
        props: { towerHeight: state.tower.length },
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
      scene.add.text(24, 76, `Level ${state.level}`, {
        fontFamily: font,
        fontSize: '15px',
        color: palette.text,
      }).setOrigin(0, 0.5),
      scene.add.text(width - 24, 76, `${scoreLabel}: ${state.score}`, {
        fontFamily: font,
        fontSize: '15px',
        fontStyle: 'bold',
        color: palette.accent,
      }).setOrigin(1, 0.5),
    ]);

    const blockH = 26;
    const baseY = height - 60;
    const visibleStart = Math.max(0, state.tower.length - 14);
    const visibleTower = state.tower.slice(visibleStart);

    const drawBeveledBlock = (bx: number, by: number, bw: number, colorInt: number) => {
      const g = scene.add.graphics();
      g.fillStyle(0x000000, 0.28);
      g.fillRoundedRect(bx + 2, by - blockH / 2 + 4, bw, blockH - 2, 5);
      g.fillStyle(colorInt, 1);
      g.fillRoundedRect(bx, by - blockH / 2, bw, blockH - 2, 5);
      g.fillStyle(0xffffff, 0.22);
      g.fillRoundedRect(bx + 3, by - blockH / 2 + 2, Math.max(4, bw - 6), 6, 3);
      return g;
    };

    visibleTower.forEach((b, idx) => {
      const y = baseY - idx * blockH;
      const colorInt = hexToInt(b.color, 0xf97316);
      container?.add(drawBeveledBlock(b.x, y, b.width, colorInt));
    });

    const moverY = baseY - visibleTower.length * blockH;
    const moverColor = hexToInt(
      spec.mechanic.params.blockColors[state.tower.length % spec.mechanic.params.blockColors.length] ?? '#f97316',
      0xf97316,
    );
    container.add(drawBeveledBlock(state.movingX, moverY, state.movingWidth, moverColor));
  }

  function handleDrop(): void {
    if (!state || !ctxRef || state.finished) return;
    const prevX = state.movingX + state.movingWidth / 2;
    const res = dropStackBlock(state, ctxRef.spec as StackSpec);
    state = res.state;
    if (res.missed) {
      ctxRef.audio.play('wrong');
      if (sceneRef) shakeScreen(sceneRef, 0.012, 160);
    } else if (res.perfect) {
      ctxRef.audio.play('correct');
      if (sceneRef) {
        burstParticles(sceneRef, prevX, sceneRef.scale.height * 0.55, ctxRef.spec.theme.palette.accent, 12);
        spawnScorePopup(sceneRef, prevX, sceneRef.scale.height * 0.5, 'PERFECT!', '#facc15');
      }
    } else {
      ctxRef.audio.play('tap');
    }
    render();
  }

  return {
    id: 'stack',
    create(scene, ctx) {
      sceneRef = scene;
      ctxRef = ctx;
      const spec = ctx.spec as StackSpec;
      state = createStackState(spec, scene.scale.width);
      container = scene.add.container(0, 0);
      ctx.events.emit('level_started', { level: 1 });
      render();

      unsubInput = ctx.input.subscribe((evt) => {
        if (evt.type === 'tap' || evt.type === 'action') {
          handleDrop();
        }
      });

      tickTimer = scene.time.addEvent({
        delay: 20,
        loop: true,
        callback: () => {
          if (!state || !sceneRef || sceneRef.scene.isPaused()) return;
          state = stepStackMover(state, 0.02, sceneRef.scale.width);
          render();
        },
      });
    },
    destroy() {
      unsubInput?.();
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
          mechanic: 'stack',
          level: state?.level ?? 1,
          score: state?.score ?? 0,
          finished: state?.finished ?? false,
        }),
        act: (name) => {
          if (name === 'drop') handleDrop();
        },
        solve: () => {
          if (!state || !ctxRef) return;
          const prev = state.tower[state.tower.length - 1]!;
          state = { ...state, movingX: prev.x };
          handleDrop();
        },
      };
    },
  };
}

