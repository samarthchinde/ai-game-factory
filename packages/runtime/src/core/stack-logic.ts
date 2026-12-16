import type { StackSpec } from '@ai-game-factory/gdl';

export interface StackBlock {
  x: number;
  width: number;
  color: string;
}

export interface StackState {
  tower: StackBlock[];
  movingX: number;
  movingWidth: number;
  direction: 1 | -1;
  speed: number;
  level: number;
  score: number;
  perfectStreak: number;
  finished: boolean;
  won: boolean;
}

export function createStackState(spec: StackSpec, arenaWidth = 360): StackState {
  const startW = spec.mechanic.params.startWidth;
  const colors = spec.mechanic.params.blockColors;
  return {
    tower: [{ x: (arenaWidth - startW) / 2, width: startW, color: colors[0] ?? '#f97316' }],
    movingX: 0,
    movingWidth: startW,
    direction: 1,
    speed: spec.mechanic.params.speed,
    level: 1,
    score: 0,
    perfectStreak: 0,
    finished: false,
    won: false,
  };
}

export function stepStackMover(state: StackState, dtSeconds: number, arenaWidth = 360): StackState {
  if (state.finished) return state;
  let nextX = state.movingX + state.direction * state.speed * dtSeconds;
  let nextDir = state.direction;
  if (nextX <= 0) {
    nextX = 0;
    nextDir = 1;
  } else if (nextX + state.movingWidth >= arenaWidth) {
    nextX = Math.max(0, arenaWidth - state.movingWidth);
    nextDir = -1;
  }
  return { ...state, movingX: nextX, direction: nextDir };
}

export function dropStackBlock(
  state: StackState,
  spec: StackSpec,
): { state: StackState; perfect: boolean; missed: boolean } {
  if (state.finished) return { state, perfect: false, missed: false };

  const prev = state.tower[state.tower.length - 1]!;
  const delta = state.movingX - prev.x;
  const absDelta = Math.abs(delta);
  const tolerance = spec.mechanic.params.perfectTolerancePx;

  let placedX: number;
  let placedWidth: number;
  let perfect = false;

  if (absDelta <= tolerance) {
    placedX = prev.x;
    placedWidth = prev.width;
    perfect = true;
  } else {
    const overlapLeft = Math.max(prev.x, state.movingX);
    const overlapRight = Math.min(prev.x + prev.width, state.movingX + state.movingWidth);
    const overlap = overlapRight - overlapLeft;

    if (overlap <= 0) {
      return {
        state: { ...state, finished: true, won: false },
        perfect: false,
        missed: true,
      };
    }
    placedX = overlapLeft;
    placedWidth = overlap;
  }

  const nextStreak = perfect ? state.perfectStreak + 1 : 0;
  const bonus = perfect ? spec.scoring.streakBonus * nextStreak : 0;
  const nextScore = state.score + spec.scoring.pointsPerCorrect + bonus;
  const colors = spec.mechanic.params.blockColors;
  const nextColor = colors[state.tower.length % colors.length] ?? '#f97316';
  const nextLevel = state.level + 1;
  const target = spec.mechanic.params.targetLevel ?? 15;
  const won = nextLevel > target;

  return {
    state: {
      ...state,
      tower: [...state.tower, { x: placedX, width: placedWidth, color: nextColor }],
      movingX: 0,
      movingWidth: placedWidth,
      direction: 1,
      speed: state.speed + spec.mechanic.params.speedRamp,
      level: nextLevel,
      score: nextScore,
      perfectStreak: nextStreak,
      finished: won,
      won,
    },
    perfect,
    missed: false,
  };
}

