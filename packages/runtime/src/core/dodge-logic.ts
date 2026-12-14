import type { DodgeSpec } from '@ai-game-factory/gdl';

export interface FallingItem {
  id: number;
  kind: 'obstacle' | 'collectible';
  emoji: string;
  x: number;
  y: number;
  speed: number;
}

export interface DodgeState {
  playerX: number;
  lives: number;
  score: number;
  elapsedSeconds: number;
  items: FallingItem[];
  nextId: number;
  finished: boolean;
  won: boolean;
  goalScore: number;
}

export function createDodgeState(spec: DodgeSpec): DodgeState {
  return {
    playerX: 180,
    lives: spec.mechanic.params.lives,
    score: 0,
    elapsedSeconds: 0,
    items: [],
    nextId: 1,
    finished: false,
    won: false,
    goalScore: spec.mechanic.params.goalScore ?? 500,
  };
}

export function moveDodgePlayer(state: DodgeState, nextX: number, width = 360): DodgeState {
  if (state.finished) return state;
  const clamped = Math.max(24, Math.min(width - 24, nextX));
  return { ...state, playerX: clamped };
}

export function spawnDodgeItem(
  state: DodgeState,
  spec: DodgeSpec,
  x: number,
  isCollectible: boolean,
): DodgeState {
  if (state.finished) return state;
  const params = spec.mechanic.params;
  const pool =
    isCollectible && params.collectibleEmojis.length > 0
      ? params.collectibleEmojis
      : params.obstacleEmojis;
  const emoji = pool[state.nextId % pool.length] ?? '🔥';
  const speed = params.baseSpeed + state.elapsedSeconds * params.speedRamp;

  return {
    ...state,
    nextId: state.nextId + 1,
    items: [
      ...state.items,
      {
        id: state.nextId,
        kind: isCollectible && params.collectibleEmojis.length > 0 ? 'collectible' : 'obstacle',
        emoji,
        x,
        y: 60,
        speed,
      },
    ],
  };
}

export function stepDodgeState(
  state: DodgeState,
  spec: DodgeSpec,
  dtSeconds: number,
  playerY = 560,
  height = 640,
): { state: DodgeState; hitObstacle: boolean; collected: boolean } {
  if (state.finished) return { state, hitObstacle: false, collected: false };

  let lives = state.lives;
  let score = state.score + Math.round(dtSeconds * 10);
  let hitObstacle = false;
  let collected = false;
  const remaining: FallingItem[] = [];

  for (const item of state.items) {
    const ny = item.y + item.speed * dtSeconds;
    const hitPlayer = Math.abs(item.x - state.playerX) < 28 && Math.abs(ny - playerY) < 28;

    if (hitPlayer) {
      if (item.kind === 'collectible') {
        score += spec.scoring.pointsPerCorrect;
        collected = true;
      } else {
        lives -= 1;
        hitObstacle = true;
      }
      continue;
    }

    if (ny < height + 30) {
      remaining.push({ ...item, y: ny });
    }
  }

  const won = score >= state.goalScore;
  const finished = lives <= 0 || won;

  return {
    state: {
      ...state,
      lives: Math.max(0, lives),
      score,
      elapsedSeconds: state.elapsedSeconds + dtSeconds,
      items: remaining,
      finished,
      won,
    },
    hitObstacle,
    collected,
  };
}

