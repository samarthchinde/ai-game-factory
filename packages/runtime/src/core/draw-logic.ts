import type { DrawPrompt, DrawSpec } from '@ai-game-factory/gdl';

export interface DrawStrokePoint {
  x: number;
  y: number;
}

export interface DrawStroke {
  color: string;
  size: number;
  points: DrawStrokePoint[];
}

export interface DrawEntry {
  word: string;
  strokes: DrawStroke[];
  dataUrl?: string;
}

export interface DrawState {
  prompts: DrawPrompt[];
  currentIndex: number;
  secondsPerPrompt: number;
  remainingSeconds: number;
  activeColor: string;
  activeSize: number;
  currentStrokes: DrawStroke[];
  completedEntries: DrawEntry[];
  finished: boolean;
}

export function createDrawState(spec: DrawSpec): DrawState {
  return {
    prompts: [...spec.content.prompts],
    currentIndex: 0,
    secondsPerPrompt: spec.mechanic.params.secondsPerPrompt,
    remainingSeconds: spec.mechanic.params.secondsPerPrompt,
    activeColor: spec.mechanic.params.brushColors[0] ?? '#0f172a',
    activeSize: spec.mechanic.params.brushSizes[0] ?? 6,
    currentStrokes: [],
    completedEntries: [],
    finished: spec.content.prompts.length === 0,
  };
}

export function addDrawStroke(state: DrawState, stroke: DrawStroke): DrawState {
  return {
    ...state,
    currentStrokes: [...state.currentStrokes, stroke],
  };
}

export function undoDrawStroke(state: DrawState): DrawState {
  if (state.currentStrokes.length === 0) return state;
  return {
    ...state,
    currentStrokes: state.currentStrokes.slice(0, -1),
  };
}

export function clearDrawStrokes(state: DrawState): DrawState {
  return {
    ...state,
    currentStrokes: [],
  };
}

export function finishCurrentDrawPrompt(
  state: DrawState,
  word: string,
  dataUrl?: string,
): DrawState {
  const nextEntries: DrawEntry[] = [
    ...state.completedEntries,
    { word, strokes: state.currentStrokes, dataUrl },
  ];
  const nextIndex = state.currentIndex + 1;
  const finished = nextIndex >= state.prompts.length;
  return {
    ...state,
    currentIndex: nextIndex,
    remainingSeconds: state.secondsPerPrompt,
    currentStrokes: [],
    completedEntries: nextEntries,
    finished,
  };
}

