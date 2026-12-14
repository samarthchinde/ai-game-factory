import { getTemplateById, type GuessSpec, type MatchSpec, type QuizSpec } from '@ai-game-factory/gdl';
import { describe, expect, it, vi } from 'vitest';
import {
  advanceGuessItem,
  advanceQuizQuestion,
  answerQuizQuestion,
  calculateScore,
  clearMismatchedSelection,
  createGuessState,
  createMatchState,
  createQuizState,
  EventBus,
  GameStorage,
  getUiString,
  InputBus,
  MemoryStorage,
  resolveLocalizedText,
  revealNextClue,
  selectMatchCard,
  submitGuessOption,
  tickQuizTimer,
} from './index.js';

describe('@ai-game-factory/runtime pure core', () => {
  it('emits events in order and delivers via postMessage and sendBeacon', () => {
    const posted: unknown[] = [];
    const beacons: Array<{ url: string; data: string }> = [];

    const bus = new EventBus({
      gameId: 'quiz-test',
      versionId: 'v1',
      analyticsUrl: 'http://localhost:8787/api/events',
      sendBeacon: (url, data) => {
        beacons.push({ url, data });
        return true;
      },
      postMessage: (msg) => {
        posted.push(msg);
      },
    });

    bus.emit('game_started', { mechanic: 'quiz' });
    bus.emit('level_started', { level: 1 });
    bus.emit('level_completed', { level: 1, correct: true });
    bus.emit('game_finished', { score: 120 });

    const names = bus.getHistory().map((e) => e.name);
    expect(names).toEqual(['game_started', 'level_started', 'level_completed', 'game_finished']);
    expect(posted).toHaveLength(4);
    expect(beacons).toHaveLength(1);
    const parsedBeacon = JSON.parse(beacons[0]!.data) as { events: Array<{ name: string }> };
    expect(parsedBeacon.events).toHaveLength(4);
  });

  it('maps pointer and keyboard inputs to tap, move, and action events', () => {
    const input = new InputBus();
    const received: string[] = [];
    const unsub = input.subscribe((e) => received.push(`${e.type}:${e.dx ?? 0},${e.dy ?? 0}`));

    input.mapPointerTap(10, 20);
    input.mapPointerMove(15, 25, 5, 5);
    input.mapKeyboardKey('ArrowLeft');
    input.mapKeyboardKey(' ');
    expect(input.mapKeyboardKey('Escape')).toBeNull();
    unsub();

    expect(received).toEqual(['tap:0,0', 'move:5,5', 'move:-1,0', 'action:0,0']);
  });

  it('falls back to MemoryStorage when localStorage is unavailable and namespaces keys', () => {
    const mem = new MemoryStorage();
    const storage = new GameStorage('my-game', mem);

    expect(storage.getBestScore()).toBe(0);
    expect(storage.setBestScore(150)).toBe(150);
    expect(storage.setBestScore(90)).toBe(150);
    expect(mem.getItem('gf:my-game:bestScore')).toBe('150');

    storage.setLocale('hi');
    expect(storage.getLocale()).toBe('hi');

    expect(storage.isMuted()).toBe(false);
    storage.setMuted(true);
    expect(storage.isMuted()).toBe(true);
  });

  it('resolves i18n UI strings (with spec overrides) and localized content', () => {
    const overrides = { hi: { start: 'चलो खेलें' } };
    expect(getUiString('start', 'en', overrides)).toBe('Start Game');
    expect(getUiString('start', 'hi', overrides)).toBe('चलो खेलें');
    expect(getUiString('paused', 'hi', overrides)).toBe('रुका हुआ');

    expect(resolveLocalizedText({ en: 'Hello', hi: 'नमस्ते' }, 'hi')).toBe('नमस्ते');
    expect(resolveLocalizedText({ en: 'Only English' }, 'hi')).toBe('Only English');
  });

  it('calculates scoring and runs quiz state machine through completion', () => {
    const score1 = calculateScore({
      scoring: { pointsPerCorrect: 100, timeBonus: 20, streakBonus: 25 },
      correct: true,
      remainingRatio: 0.5,
      currentStreak: 1,
    });
    expect(score1).toEqual({ pointsEarned: 135, nextStreak: 2 });

    const tpl = getTemplateById('quiz');
    expect(tpl).not.toBeNull();
    const spec = tpl!.spec as QuizSpec;
    spec.mechanic.params.shuffle = false;

    let state = createQuizState(spec);
    expect(state.phase).toBe('question');

    // Answer first question correctly
    state = answerQuizQuestion(state, spec, spec.content.questions[0]!.answerIndex);
    expect(state.phase).toBe('feedback');
    expect(state.lastResult?.correct).toBe(true);
    expect(state.score).toBeGreaterThan(0);

    // Advance and let second question time out
    state = advanceQuizQuestion(state);
    expect(state.currentIndex).toBe(1);
    state = tickQuizTimer(state, spec.mechanic.params.secondsPerQuestion + 1);
    expect(state.phase).toBe('feedback');
    expect(state.lastResult?.timedOut).toBe(true);
    expect(state.streak).toBe(0);

    // Finish remaining questions
    const spy = vi.fn();
    spy(state.questions.length);
    for (let i = 1; i < state.questions.length; i++) {
      state = advanceQuizQuestion(state);
      if (state.phase === 'question') {
        state = answerQuizQuestion(state, spec, state.questions[state.currentIndex]!.answerIndex);
      }
    }
    state = advanceQuizQuestion(state);
    expect(state.phase).toBe('finished');
  });

  it('runs guess state machine with progressive clues, points decay, and completion', () => {
    const tpl = getTemplateById('guess')!;
    const spec = tpl.spec as GuessSpec;
    let state = createGuessState(spec);
    expect(state.revealedClues).toBe(1);

    state = revealNextClue(state);
    expect(state.revealedClues).toBe(2);

    const item0 = state.items[0]!;
    const ansText = resolveLocalizedText(item0.answer, 'en').toLowerCase();
    const ansIdx = item0.options.findIndex((o) => resolveLocalizedText(o, 'en').toLowerCase() === ansText);
    state = submitGuessOption(state, spec, ansIdx, 'en');
    expect(state.phase).toBe('feedback');
    expect(state.lastCorrect).toBe(true);
    expect(state.score).toBeLessThan(spec.scoring.pointsPerCorrect);

    state = advanceGuessItem(state);
    expect(state.currentIndex).toBe(1);
    expect(state.phase).toBe('playing');
  });

  it('runs match state machine for memory and pairs modes', () => {
    const tpl = getTemplateById('match')!;
    const spec = tpl.spec as MatchSpec;
    let state = createMatchState(spec, 'en', false);
    expect(state.cards).toHaveLength(spec.content.pairs.length * 2);

    // Mismatch first two from different pairs
    const c0 = state.cards[0]!;
    const c2 = state.cards[2]!;
    state = selectMatchCard(state, spec, c0.uid).state;
    const mismatchRes = selectMatchCard(state, spec, c2.uid);
    expect(mismatchRes.mismatchNow).toBe(true);
    state = clearMismatchedSelection(mismatchRes.state);
    expect(state.selectedUids).toEqual([]);

    // Match all pairs
    for (let p = 0; p < spec.content.pairs.length; p++) {
      const pairCards = state.cards.filter((c) => c.pairIndex === p);
      state = selectMatchCard(state, spec, pairCards[0]!.uid).state;
      state = selectMatchCard(state, spec, pairCards[1]!.uid).state;
    }
    expect(state.finished).toBe(true);
    expect(state.matchedPairs).toBe(spec.content.pairs.length);
  });
});
