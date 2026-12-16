import type { GuessItem, GuessSpec } from '@ai-game-factory/gdl';
import { resolveLocalizedText } from './i18n.js';

export type GuessPhase = 'playing' | 'feedback' | 'finished';

export interface GuessState {
  items: GuessItem[];
  currentIndex: number;
  revealedClues: number;
  attemptsLeft: number;
  maxAttempts: number;
  pointsDecayPerClue: number;
  score: number;
  solvedCount: number;
  streak: number;
  phase: GuessPhase;
  lastCorrect: boolean | null;
}

export function createGuessState(spec: GuessSpec): GuessState {
  return {
    items: [...spec.content.items],
    currentIndex: 0,
    revealedClues: 1,
    attemptsLeft: spec.mechanic.params.maxAttempts,
    maxAttempts: spec.mechanic.params.maxAttempts,
    pointsDecayPerClue: spec.mechanic.params.pointsDecayPerClue,
    score: 0,
    solvedCount: 0,
    streak: 0,
    phase: spec.content.items.length === 0 ? 'finished' : 'playing',
    lastCorrect: null,
  };
}

export function revealNextClue(state: GuessState): GuessState {
  if (state.phase !== 'playing') return state;
  const item = state.items[state.currentIndex];
  if (!item) return state;
  if (state.revealedClues >= item.clues.length) return state;
  return {
    ...state,
    revealedClues: state.revealedClues + 1,
  };
}

export function submitGuessOption(
  state: GuessState,
  spec: GuessSpec,
  optionIndex: number,
  locale = 'en',
): GuessState {
  if (state.phase !== 'playing') return state;
  const item = state.items[state.currentIndex];
  if (!item) return { ...state, phase: 'finished' };

  const chosen = resolveLocalizedText(item.options[optionIndex], locale).trim().toLowerCase();
  const answer = resolveLocalizedText(item.answer, locale).trim().toLowerCase();
  const isCorrect = chosen.length > 0 && chosen === answer;

  if (isCorrect) {
    const decay = Math.max(0, (state.revealedClues - 1) * state.pointsDecayPerClue);
    const earned = Math.max(10, spec.scoring.pointsPerCorrect - decay) + state.streak * spec.scoring.streakBonus;
    return {
      ...state,
      score: state.score + earned,
      solvedCount: state.solvedCount + 1,
      streak: state.streak + 1,
      phase: 'feedback',
      lastCorrect: true,
    };
  }

  const nextAttempts = state.attemptsLeft - 1;
  if (nextAttempts <= 0) {
    return {
      ...state,
      attemptsLeft: 0,
      streak: 0,
      phase: 'feedback',
      lastCorrect: false,
    };
  }

  return {
    ...state,
    attemptsLeft: nextAttempts,
    revealedClues: Math.min(item.clues.length, state.revealedClues + 1),
  };
}

export function advanceGuessItem(state: GuessState): GuessState {
  if (state.phase !== 'feedback') return state;
  const nextIndex = state.currentIndex + 1;
  if (nextIndex >= state.items.length) {
    return { ...state, phase: 'finished' };
  }
  return {
    ...state,
    currentIndex: nextIndex,
    revealedClues: 1,
    attemptsLeft: state.maxAttempts,
    phase: 'playing',
    lastCorrect: null,
  };
}

