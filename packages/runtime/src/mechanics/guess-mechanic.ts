import type { GuessSpec } from '@ai-game-factory/gdl';
import Phaser from 'phaser';
import {
  advanceGuessItem,
  createGuessState,
  revealNextClue,
  submitGuessOption,
  type GuessState,
} from '../core/guess-logic.js';
import { getUiString, resolveLocalizedText } from '../core/i18n.js';
import type { GameTestHooks, MechanicContext, MechanicInstance } from './types.js';

export function createGuessMechanic(): MechanicInstance {
  let sceneRef: Phaser.Scene | null = null;
  let ctxRef: MechanicContext | null = null;
  let state: GuessState | null = null;
  let container: Phaser.GameObjects.Container | null = null;
  let advanceTimer: Phaser.Time.TimerEvent | null = null;

  function render(): void {
    if (!sceneRef || !ctxRef || !state || !container) return;
    container.removeAll(true);

    const scene = sceneRef;
    const ctx = ctxRef;
    const spec = ctx.spec as GuessSpec;
    const { width } = scene.scale;
    const palette = spec.theme.palette;
    const font = spec.theme.fontFamily;
    const primaryInt = Phaser.Display.Color.HexStringToColor(palette.primary).color;
    const accentInt = Phaser.Display.Color.HexStringToColor(palette.accent).color;

    if (state.phase === 'finished') {
      ctx.audio.play(state.solvedCount > 0 ? 'win' : 'lose');
      ctx.onFinish({
        score: state.score,
        completed: true,
        props: { solvedCount: state.solvedCount, totalItems: state.items.length },
      });
      return;
    }

    const item = state.items[state.currentIndex];
    if (!item) return;

    if (state.revealedClues === 1 && state.attemptsLeft === state.maxAttempts && state.phase === 'playing') {
      ctx.events.emit('level_started', { level: state.currentIndex + 1, itemId: item.id ?? `g-${state.currentIndex + 1}` });
    }

    const scoreLabel = getUiString('score', ctx.locale, spec.strings);
    container.add([
      scene.add.text(20, 62, `${state.currentIndex + 1}/${state.items.length}  ·  ❤️ ${state.attemptsLeft}`, {
        fontFamily: font,
        fontSize: '14px',
        color: palette.text,
      }).setOrigin(0, 0.5),
      scene.add.text(width - 20, 62, `${scoreLabel}: ${state.score}`, {
        fontFamily: font,
        fontSize: '14px',
        fontStyle: 'bold',
        color: palette.accent,
      }).setOrigin(1, 0.5),
    ]);

    // Clues card
    const clueTexts = item.clues
      .slice(0, state.revealedClues)
      .map((c, idx) => `${idx + 1}. ${resolveLocalizedText(c, ctx.locale)}`)
      .join('\n');
    const headerEmoji = item.emoji ? `${item.emoji} ` : '';
    const cardBg = scene.add.rectangle(width / 2, 162, width - 32, 148, 0x1e293b, 0.92).setStrokeStyle(2, primaryInt);
    const clueDisplay = scene.add.text(width / 2, 162, `${headerEmoji}${clueTexts}`, {
      fontFamily: font,
      fontSize: '14px',
      color: palette.text,
      align: 'left',
      wordWrap: { width: width - 56 },
    }).setOrigin(0.5);
    container.add([cardBg, clueDisplay]);

    // Reveal next clue button
    if (state.phase === 'playing' && state.revealedClues < item.clues.length) {
      const clueBtn = scene.add
        .rectangle(width / 2, 260, 200, 48, 0x334155)
        .setStrokeStyle(1, accentInt)
        .setInteractive({ useHandCursor: true });
      const clueBtnTxt = scene.add.text(width / 2, 260, `Reveal Clue (${state.revealedClues}/${item.clues.length})`, {
        fontFamily: font,
        fontSize: '13px',
        color: palette.text,
      }).setOrigin(0.5);
      clueBtn.on('pointerdown', () => {
        if (!state) return;
        ctx.audio.play('tap');
        state = revealNextClue(state);
        render();
      });
      container.add([clueBtn, clueBtnTxt]);
    }

    // Options (>= 48px touch target)
    const startY = 320;
    const gap = 58;
    item.options.forEach((opt, idx) => {
      const y = startY + idx * gap;
      const optLabel = resolveLocalizedText(opt, ctx.locale);
      const btn = scene.add
        .rectangle(width / 2, y, width - 36, 48, 0x1e293b)
        .setStrokeStyle(2, 0x475569)
        .setInteractive({ useHandCursor: true });
      const txt = scene.add.text(width / 2, y, optLabel, {
        fontFamily: font,
        fontSize: '15px',
        color: palette.text,
      }).setOrigin(0.5);
      btn.on('pointerdown', () => handleGuess(idx));
      container?.add([btn, txt]);
    });

    if (state.phase === 'feedback') {
      const ans = resolveLocalizedText(item.answer, ctx.locale);
      const msg = state.lastCorrect ? `✅ ${ans}` : `❌ ${ans}`;
      container.add(
        scene.add.text(width / 2, 595, msg, {
          fontFamily: font,
          fontSize: '16px',
          fontStyle: 'bold',
          color: state.lastCorrect ? '#4ade80' : '#fca5a5',
        }).setOrigin(0.5),
      );
    }
  }

  function handleGuess(optionIndex: number): void {
    if (!state || !ctxRef || !sceneRef || state.phase !== 'playing') return;
    const spec = ctxRef.spec as GuessSpec;
    state = submitGuessOption(state, spec, optionIndex, ctxRef.locale);
    if (state.phase === 'feedback') {
      ctxRef.audio.play(state.lastCorrect ? 'correct' : 'wrong');
      ctxRef.events.emit('level_completed', {
        level: state.currentIndex + 1,
        correct: Boolean(state.lastCorrect),
      });
      render();
      advanceTimer?.remove(false);
      advanceTimer = sceneRef.time.delayedCall(900, () => {
        if (!state) return;
        state = advanceGuessItem(state);
        render();
      });
    } else {
      ctxRef.audio.play('wrong');
      render();
    }
  }

  return {
    id: 'guess',
    create(scene, ctx) {
      sceneRef = scene;
      ctxRef = ctx;
      state = createGuessState(ctx.spec as GuessSpec);
      container = scene.add.container(0, 0);
      render();
    },
    destroy() {
      advanceTimer?.remove(false);
      container?.destroy(true);
      sceneRef = null;
      ctxRef = null;
      state = null;
      container = null;
    },
    getTestHooks(): GameTestHooks {
      return {
        getState: () => ({
          mechanic: 'guess',
          phase: state?.phase ?? 'uninitialized',
          currentIndex: state?.currentIndex ?? 0,
          score: state?.score ?? 0,
        }),
        act: (name, arg) => {
          if (name === 'guess' && typeof arg === 'number') handleGuess(arg);
          if (name === 'clue' && state) {
            state = revealNextClue(state);
            render();
          }
          if (name === 'next' && state) {
            state = advanceGuessItem(state);
            render();
          }
        },
        solve: () => {
          if (!state || !ctxRef) return;
          if (state.phase === 'playing') {
            const item = state.items[state.currentIndex];
            if (item) {
              const ans = resolveLocalizedText(item.answer, ctxRef.locale).toLowerCase();
              const idx = item.options.findIndex(
                (o) => resolveLocalizedText(o, ctxRef!.locale).toLowerCase() === ans,
              );
              handleGuess(idx >= 0 ? idx : 0);
            }
          }
          if (state && state.phase === 'feedback') {
            advanceTimer?.remove(false);
            state = advanceGuessItem(state);
            render();
          }
        },
      };
    },
  };
}

