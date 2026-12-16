import type { QuizSpec } from '@ai-game-factory/gdl';
import Phaser from 'phaser';
import { getUiString, resolveLocalizedText } from '../core/i18n.js';
import {
  burstParticles,
  drawBeveledButton,
  drawStyledPanel,
  hexToInt,
  spawnScorePopup,
} from '../core/visuals.js';
import {
  advanceQuizQuestion,
  answerQuizQuestion,
  createQuizState,
  tickQuizTimer,
  type QuizState,
} from '../core/quiz-logic.js';
import type { GameTestHooks, MechanicContext, MechanicInstance } from './types.js';

export function createQuizMechanic(): MechanicInstance {
  let sceneRef: Phaser.Scene | null = null;
  let ctxRef: MechanicContext | null = null;
  let state: QuizState | null = null;
  let container: Phaser.GameObjects.Container | null = null;
  let timerFill: Phaser.GameObjects.Rectangle | null = null;
  let timerEvent: Phaser.Time.TimerEvent | null = null;
  let autoAdvanceTimer: Phaser.Time.TimerEvent | null = null;

  function renderQuestion(): void {
    if (!sceneRef || !ctxRef || !state || !container) return;
    container.removeAll(true);
    timerFill = null;

    const scene = sceneRef;
    const ctx = ctxRef;
    const spec = ctx.spec as QuizSpec;
    const { width } = scene.scale;
    const palette = spec.theme.palette;
    const font = spec.theme.fontFamily;
    const primaryInt = hexToInt(palette.primary, 0xf97316);
    const accentInt = hexToInt(palette.accent, 0xfacc15);

    if (state.phase === 'finished') {
      ctx.audio.play(state.correctCount > 0 ? 'win' : 'lose');
      ctx.onFinish({
        score: state.score,
        completed: true,
        props: {
          correctCount: state.correctCount,
          totalQuestions: state.questions.length,
          bestStreak: state.bestStreak,
        },
      });
      return;
    }

    const q = state.questions[state.currentIndex];
    if (!q) return;

    if (state.phase === 'question') {
      ctx.events.emit('level_started', {
        level: state.currentIndex + 1,
        questionId: q.id ?? `q-${state.currentIndex + 1}`,
      });
    }

    // Header: progress & score
    const qLabel = getUiString('question', ctx.locale, spec.strings);
    const scoreLabel = getUiString('score', ctx.locale, spec.strings);
    const headerText = scene.add
      .text(20, 62, `${qLabel} ${state.currentIndex + 1}/${state.questions.length}`, {
        fontFamily: font,
        fontSize: '14px',
        color: palette.text,
      })
      .setOrigin(0, 0.5);
    const scoreText = scene.add
      .text(width - 20, 62, `${scoreLabel}: ${state.score}`, {
        fontFamily: font,
        fontSize: '14px',
        fontStyle: 'bold',
        color: palette.accent,
      })
      .setOrigin(1, 0.5);
    container.add([headerText, scoreText]);

    // Timer bar
    const barWidth = width - 40;
    const timerBg = scene.add.rectangle(20, 86, barWidth, 8, 0x334155).setOrigin(0, 0.5);
    const ratio = state.secondsPerQuestion > 0 ? state.remainingSeconds / state.secondsPerQuestion : 0;
    timerFill = scene.add
      .rectangle(20, 86, Math.max(0, barWidth * ratio), 8, accentInt)
      .setOrigin(0, 0.5);
    container.add([timerBg, timerFill]);

    // Question card
    const promptStr = resolveLocalizedText(q.prompt, ctx.locale);
    const displayPrompt = q.emoji ? `${q.emoji}  ${promptStr}` : promptStr;
    const cardBg = drawStyledPanel(scene, width / 2, 168, width - 36, 128, {
      fill: 0x0f172a,
      border: primaryInt,
      alpha: 0.92,
      radius: 18,
    });
    const promptText = scene.add
      .text(width / 2, 168, displayPrompt, {
        fontFamily: font,
        fontSize: '17px',
        fontStyle: 'bold',
        color: palette.text,
        align: 'center',
        wordWrap: { width: width - 64 },
      })
      .setOrigin(0.5);
    container.add([cardBg, promptText]);

    // Answer buttons (>= 48px touch target)
    const startY = 266;
    const gap = 64;
    q.options.forEach((opt, idx) => {
      const y = startY + idx * gap;
      let fillColor = 0x1e293b;
      let strokeColor = 0x64748b;

      if (state?.phase === 'feedback' && state.lastResult) {
        if (idx === state.lastResult.correctIndex) {
          fillColor = 0x14532d;
          strokeColor = 0x22c55e;
        } else if (idx === state.lastResult.selectedIndex && !state.lastResult.correct) {
          fillColor = 0x7f1d1d;
          strokeColor = 0xef4444;
        }
      }

      const btn = drawBeveledButton(
        scene,
        width / 2,
        y,
        width - 36,
        52,
        resolveLocalizedText(opt, ctx.locale),
        {
          fill: fillColor,
          border: strokeColor,
          textColor: palette.text,
          fontFamily: font,
          fontSize: '15px',
          radius: 14,
          onClick: () => handleAnswer(idx),
        },
      );

      container?.add(btn.container);
    });

    // Feedback banner
    if (state.phase === 'feedback' && state.lastResult) {
      const fbKey = state.lastResult.timedOut
        ? 'timeUp'
        : state.lastResult.correct
          ? 'correct'
          : 'wrong';
      const fbTitle = getUiString(fbKey, ctx.locale, spec.strings);
      const explanation = q.explanation ? resolveLocalizedText(q.explanation, ctx.locale) : '';
      const fbLabel = explanation ? `${fbTitle} — ${explanation}` : fbTitle;

      const fbText = scene.add
        .text(width / 2, 540, fbLabel, {
          fontFamily: font,
          fontSize: '14px',
          color: state.lastResult.correct ? '#4ade80' : '#fca5a5',
          align: 'center',
          wordWrap: { width: width - 48 },
        })
        .setOrigin(0.5);
      container.add(fbText);
    }
  }

  function handleAnswer(optionIndex: number): void {
    if (!state || !ctxRef || !sceneRef || state.phase !== 'question') return;
    const spec = ctxRef.spec as QuizSpec;
    state = answerQuizQuestion(state, spec, optionIndex);

    const correct = state.lastResult?.correct ?? false;
    ctxRef.audio.play(correct ? 'correct' : 'wrong');
    if (correct && state.lastResult?.pointsEarned) {
      spawnScorePopup(
        sceneRef,
        sceneRef.scale.width / 2,
        235,
        `+${state.lastResult.pointsEarned}`,
        '#4ade80',
      );
      if (spec.theme.animations?.enabled !== false) {
        burstParticles(sceneRef, sceneRef.scale.width / 2, 235, spec.theme.palette.accent, 10);
      }
    }
    ctxRef.events.emit('level_completed', {
      level: state.currentIndex + 1,
      correct,
      pointsEarned: state.lastResult?.pointsEarned ?? 0,
    });

    renderQuestion();

    autoAdvanceTimer?.remove(false);
    autoAdvanceTimer = sceneRef.time.delayedCall(900, () => {
      advance();
    });
  }

  function advance(): void {
    if (!state || state.phase !== 'feedback') return;
    autoAdvanceTimer?.remove(false);
    autoAdvanceTimer = null;
    state = advanceQuizQuestion(state);
    renderQuestion();
  }

  return {
    id: 'quiz',
    create(scene, ctx) {
      sceneRef = scene;
      ctxRef = ctx;
      const spec = ctx.spec as QuizSpec;
      state = createQuizState(spec);
      container = scene.add.container(0, 0);

      renderQuestion();

      timerEvent = scene.time.addEvent({
        delay: 100,
        loop: true,
        callback: () => {
          if (!state || !ctxRef || !sceneRef || state.phase !== 'question') return;
          if (sceneRef.scene.isPaused()) return;
          const prevPhase = state.phase;
          state = tickQuizTimer(state, 0.1);
          if (timerFill && state.secondsPerQuestion > 0) {
            const barWidth = sceneRef.scale.width - 40;
            timerFill.width = Math.max(0, barWidth * (state.remainingSeconds / state.secondsPerQuestion));
          }
          if (prevPhase === 'question' && state.phase === 'feedback') {
            ctxRef.audio.play('wrong');
            ctxRef.events.emit('level_completed', {
              level: state.currentIndex + 1,
              correct: false,
              timedOut: true,
              pointsEarned: 0,
            });
            renderQuestion();
            autoAdvanceTimer = sceneRef.time.delayedCall(900, () => {
              advance();
            });
          }
        },
      });
    },
    destroy() {
      timerEvent?.remove(false);
      autoAdvanceTimer?.remove(false);
      container?.destroy(true);
      sceneRef = null;
      ctxRef = null;
      state = null;
      container = null;
    },
    getTestHooks(): GameTestHooks {
      return {
        getState() {
          return {
            mechanic: 'quiz',
            phase: state?.phase ?? 'uninitialized',
            currentIndex: state?.currentIndex ?? 0,
            totalQuestions: state?.questions.length ?? 0,
            score: state?.score ?? 0,
            correctCount: state?.correctCount ?? 0,
          };
        },
        act(name: string, arg?: unknown) {
          if (name === 'answer' && typeof arg === 'number') {
            handleAnswer(arg);
          } else if (name === 'next') {
            advance();
          }
        },
        solve() {
          if (!state) return;
          if (state.phase === 'question') {
            const q = state.questions[state.currentIndex];
            if (q) {
              handleAnswer(q.answerIndex);
            }
          }
          if (state && state.phase === 'feedback') {
            advance();
          }
        },
      };
    },
  };
}

