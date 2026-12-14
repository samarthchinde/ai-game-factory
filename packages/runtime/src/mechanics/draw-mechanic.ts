import type { DrawSpec } from '@ai-game-factory/gdl';
import Phaser from 'phaser';
import {
  addDrawStroke,
  clearDrawStrokes,
  createDrawState,
  finishCurrentDrawPrompt,
  undoDrawStroke,
  type DrawState,
  type DrawStrokePoint,
} from '../core/draw-logic.js';
import { resolveLocalizedText } from '../core/i18n.js';
import type { GameTestHooks, MechanicContext, MechanicInstance } from './types.js';

export function createDrawMechanic(): MechanicInstance {
  let sceneRef: Phaser.Scene | null = null;
  let ctxRef: MechanicContext | null = null;
  let state: DrawState | null = null;
  let uiContainer: Phaser.GameObjects.Container | null = null;
  let gfx: Phaser.GameObjects.Graphics | null = null;
  let activePoints: DrawStrokePoint[] | null = null;
  let timerEvent: Phaser.Time.TimerEvent | null = null;

  function redrawStrokes(): void {
    if (!gfx || !state) return;
    gfx.clear();
    gfx.fillStyle(0xffffff, 1);
    gfx.fillRoundedRect(18, 126, 324, 340, 10);

    const drawList = activePoints
      ? [
          ...state.currentStrokes,
          { color: state.activeColor, size: state.activeSize, points: activePoints },
        ]
      : state.currentStrokes;

    for (const stroke of drawList) {
      if (stroke.points.length < 2) continue;
      const colorInt = Phaser.Display.Color.HexStringToColor(stroke.color).color;
      gfx.lineStyle(stroke.size, colorInt, 1);
      gfx.beginPath();
      gfx.moveTo(stroke.points[0]!.x, stroke.points[0]!.y);
      for (let i = 1; i < stroke.points.length; i++) {
        gfx.lineTo(stroke.points[i]!.x, stroke.points[i]!.y);
      }
      gfx.strokePath();
    }
  }

  function renderUI(): void {
    if (!sceneRef || !ctxRef || !state || !uiContainer) return;
    uiContainer.removeAll(true);

    const scene = sceneRef;
    const ctx = ctxRef;
    const spec = ctx.spec as DrawSpec;
    const { width } = scene.scale;
    const palette = spec.theme.palette;
    const font = spec.theme.fontFamily;

    if (state.finished) {
      ctx.audio.play('win');
      ctx.onFinish({
        score: state.completedEntries.length * spec.scoring.pointsPerCorrect,
        completed: true,
        props: {
          sketchesCount: state.completedEntries.length,
          note: 'Solo sketch challenge (no AI judging in v1)',
        },
      });
      return;
    }

    const prompt = state.prompts[state.currentIndex];
    if (!prompt) return;

    const word = resolveLocalizedText(prompt.word, ctx.locale);
    const hint = prompt.hint ? resolveLocalizedText(prompt.hint, ctx.locale) : '';

    uiContainer.add([
      scene.add.text(20, 62, `Prompt ${state.currentIndex + 1}/${state.prompts.length} · ${Math.ceil(state.remainingSeconds)}s`, {
        fontFamily: font,
        fontSize: '13px',
        color: palette.text,
      }).setOrigin(0, 0.5),
      scene.add.text(width / 2, 96, hint ? `Draw: ${word} (${hint})` : `Draw: ${word}`, {
        fontFamily: font,
        fontSize: '17px',
        fontStyle: 'bold',
        color: palette.primary,
      }).setOrigin(0.5),
    ]);

    // Color swatches (>= 48px touch target)
    spec.mechanic.params.brushColors.slice(0, 5).forEach((hex, idx) => {
      const x = 44 + idx * 54;
      const colorInt = Phaser.Display.Color.HexStringToColor(hex).color;
      const swatch = scene.add
        .rectangle(x, 494, 44, 44, colorInt)
        .setStrokeStyle(state?.activeColor === hex ? 3 : 1, 0xffffff)
        .setInteractive({ useHandCursor: true });
      swatch.on('pointerdown', () => {
        if (!state) return;
        state = { ...state, activeColor: hex };
        renderUI();
      });
      uiContainer?.add(swatch);
    });

    // Undo / Clear / Next buttons (>= 48px height)
    const undoBtn = scene.add
      .rectangle(70, 558, 96, 48, 0x334155)
      .setInteractive({ useHandCursor: true });
    const undoTxt = scene.add.text(70, 558, 'Undo', { fontFamily: font, fontSize: '14px', color: '#ffffff' }).setOrigin(0.5);
    undoBtn.on('pointerdown', () => {
      if (!state) return;
      state = undoDrawStroke(state);
      redrawStrokes();
    });

    const clearBtn = scene.add
      .rectangle(176, 558, 96, 48, 0x334155)
      .setInteractive({ useHandCursor: true });
    const clearTxt = scene.add.text(176, 558, 'Clear', { fontFamily: font, fontSize: '14px', color: '#ffffff' }).setOrigin(0.5);
    clearBtn.on('pointerdown', () => {
      if (!state) return;
      state = clearDrawStrokes(state);
      redrawStrokes();
    });

    const primaryInt = Phaser.Display.Color.HexStringToColor(palette.primary).color;
    const nextBtn = scene.add
      .rectangle(286, 558, 108, 48, primaryInt)
      .setInteractive({ useHandCursor: true });
    const nextTxt = scene.add.text(286, 558, 'Next →', { fontFamily: font, fontSize: '14px', fontStyle: 'bold', color: '#ffffff' }).setOrigin(0.5);
    nextBtn.on('pointerdown', () => handleNextPrompt());

    uiContainer.add([undoBtn, undoTxt, clearBtn, clearTxt, nextBtn, nextTxt]);
    uiContainer.add(
      scene.add.text(width / 2, 608, 'Solo sketch mode — no AI judging in v1', {
        fontFamily: font,
        fontSize: '11px',
        color: palette.text,
      }).setOrigin(0.5).setAlpha(0.75),
    );
  }

  function handleNextPrompt(): void {
    if (!state || !ctxRef || state.finished) return;
    const prompt = state.prompts[state.currentIndex];
    const word = prompt ? resolveLocalizedText(prompt.word, ctxRef.locale) : 'sketch';
    ctxRef.events.emit('level_completed', { level: state.currentIndex + 1, word });
    state = finishCurrentDrawPrompt(state, word);
    ctxRef.audio.play('tap');
    redrawStrokes();
    renderUI();
  }

  return {
    id: 'draw',
    create(scene, ctx) {
      sceneRef = scene;
      ctxRef = ctx;
      state = createDrawState(ctx.spec as DrawSpec);
      gfx = scene.add.graphics();
      uiContainer = scene.add.container(0, 0);
      ctx.events.emit('level_started', { level: 1 });

      scene.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
        if (p.x >= 18 && p.x <= 342 && p.y >= 126 && p.y <= 466) {
          activePoints = [{ x: p.x, y: p.y }];
        }
      });
      scene.input.on('pointermove', (p: Phaser.Input.Pointer) => {
        if (p.isDown && activePoints && p.x >= 18 && p.x <= 342 && p.y >= 126 && p.y <= 466) {
          activePoints.push({ x: p.x, y: p.y });
          redrawStrokes();
        }
      });
      scene.input.on('pointerup', () => {
        if (activePoints && state) {
          state = addDrawStroke(state, {
            color: state.activeColor,
            size: state.activeSize,
            points: activePoints,
          });
          activePoints = null;
          redrawStrokes();
        }
      });

      timerEvent = scene.time.addEvent({
        delay: 250,
        loop: true,
        callback: () => {
          if (!state || !sceneRef || sceneRef.scene.isPaused() || state.finished) return;
          const next = Math.max(0, state.remainingSeconds - 0.25);
          state = { ...state, remainingSeconds: next };
          if (next <= 0) {
            handleNextPrompt();
          }
        },
      });

      redrawStrokes();
      renderUI();
    },
    destroy() {
      timerEvent?.remove(false);
      gfx?.destroy();
      uiContainer?.destroy(true);
      sceneRef = null;
      ctxRef = null;
      state = null;
      uiContainer = null;
      gfx = null;
    },
    getTestHooks(): GameTestHooks {
      return {
        getState: () => ({
          mechanic: 'draw',
          currentIndex: state?.currentIndex ?? 0,
          strokes: state?.currentStrokes.length ?? 0,
          finished: state?.finished ?? false,
        }),
        act: (name) => {
          if (name === 'next') handleNextPrompt();
        },
        solve: () => {
          handleNextPrompt();
        },
      };
    },
  };
}

