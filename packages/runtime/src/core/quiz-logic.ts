import type { QuizQuestion, QuizSpec } from '@ai-game-factory/gdl';
import { calculateScore } from './scoring.js';

export type QuizPhase = 'question' | 'feedback' | 'finished';

export interface QuizAnswerResult {
  correct: boolean;
  timedOut: boolean;
  selectedIndex: number | null;
  correctIndex: number;
  pointsEarned: number;
}

export interface QuizState {
  questions: QuizQuestion[];
  secondsPerQuestion: number;
  currentIndex: number;
  remainingSeconds: number;
  score: number;
  correctCount: number;
  streak: number;
  bestStreak: number;
  phase: QuizPhase;
  lastResult: QuizAnswerResult | null;
}

function shuffleArray<T>(items: readonly T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = copy[i]!;
    copy[i] = copy[j]!;
    copy[j] = tmp;
  }
  return copy;
}

export function createQuizState(spec: QuizSpec): QuizState {
  const questions = spec.mechanic.params.shuffle
    ? shuffleArray(spec.content.questions)
    : [...spec.content.questions];

  return {
    questions,
    secondsPerQuestion: spec.mechanic.params.secondsPerQuestion,
    currentIndex: 0,
    remainingSeconds: spec.mechanic.params.secondsPerQuestion,
    score: 0,
    correctCount: 0,
    streak: 0,
    bestStreak: 0,
    phase: questions.length === 0 ? 'finished' : 'question',
    lastResult: null,
  };
}

export function answerQuizQuestion(
  state: QuizState,
  spec: QuizSpec,
  selectedIndex: number,
): QuizState {
  if (state.phase !== 'question') {
    return state;
  }
  const q = state.questions[state.currentIndex];
  if (!q) {
    return { ...state, phase: 'finished' };
  }

  const correct = selectedIndex === q.answerIndex;
  const remainingRatio =
    state.secondsPerQuestion > 0 ? state.remainingSeconds / state.secondsPerQuestion : 0;

  const { pointsEarned, nextStreak } = calculateScore({
    scoring: spec.scoring,
    correct,
    remainingRatio,
    currentStreak: state.streak,
  });

  return {
    ...state,
    score: state.score + pointsEarned,
    correctCount: state.correctCount + (correct ? 1 : 0),
    streak: nextStreak,
    bestStreak: Math.max(state.bestStreak, nextStreak),
    phase: 'feedback',
    lastResult: {
      correct,
      timedOut: false,
      selectedIndex,
      correctIndex: q.answerIndex,
      pointsEarned,
    },
  };
}

export function timeoutQuizQuestion(state: QuizState): QuizState {
  if (state.phase !== 'question') {
    return state;
  }
  const q = state.questions[state.currentIndex];
  if (!q) {
    return { ...state, phase: 'finished' };
  }

  return {
    ...state,
    remainingSeconds: 0,
    streak: 0,
    phase: 'feedback',
    lastResult: {
      correct: false,
      timedOut: true,
      selectedIndex: null,
      correctIndex: q.answerIndex,
      pointsEarned: 0,
    },
  };
}

export function tickQuizTimer(state: QuizState, deltaSeconds: number): QuizState {
  if (state.phase !== 'question') {
    return state;
  }
  const nextRemaining = Math.max(0, state.remainingSeconds - deltaSeconds);
  if (nextRemaining <= 0) {
    return timeoutQuizQuestion(state);
  }
  return {
    ...state,
    remainingSeconds: nextRemaining,
  };
}

export function advanceQuizQuestion(state: QuizState): QuizState {
  if (state.phase !== 'feedback') {
    return state;
  }
  const nextIndex = state.currentIndex + 1;
  if (nextIndex >= state.questions.length) {
    return {
      ...state,
      phase: 'finished',
    };
  }
  return {
    ...state,
    currentIndex: nextIndex,
    remainingSeconds: state.secondsPerQuestion,
    phase: 'question',
    lastResult: null,
  };
}

