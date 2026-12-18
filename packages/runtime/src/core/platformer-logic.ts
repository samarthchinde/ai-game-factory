import type { PlatformerParams } from '@ai-game-factory/gdl';

export interface PlatformRect {
  x: number;
  y: number;
  w: number;
  h: number;
  vx?: number;
  minX?: number;
  maxX?: number;
}

export interface PlatformSpike {
  id: number;
  x: number;
  y: number;
}

export interface PlatformCoin {
  id: number;
  x: number;
  y: number;
  collected: boolean;
}

export interface PlatformEnemy {
  id: number;
  x: number;
  y: number;
  vx: number;
  minX: number;
  maxX: number;
  alive: boolean;
}

export interface PlatformerState {
  params: PlatformerParams;
  level: number;
  playerX: number;
  playerY: number;
  vx: number;
  vy: number;
  grounded: boolean;
  facing: 1 | -1;
  lives: number;
  invulnTimer: number;
  score: number;
  platforms: PlatformRect[];
  spikes: PlatformSpike[];
  coins: PlatformCoin[];
  enemies: PlatformEnemy[];
  goalX: number;
  goalY: number;
  finished: boolean;
  won: boolean;
}

export function createPlatformerState(params: PlatformerParams, level = 1, width = 800, height = 450): PlatformerState {
  const groundY = height - 42;
  const movingEnabled = params.movingPlatforms !== false;
  const platforms: PlatformRect[] = [
    { x: 0, y: groundY, w: width, h: 42 },
    { x: width * 0.16, y: groundY - 95, w: 130, h: 18 },
    {
      x: width * 0.42,
      y: groundY - 165,
      w: 140,
      h: 18,
      ...(movingEnabled ? { vx: 55 + level * 12, minX: width * 0.3, maxX: width * 0.56 } : {}),
    },
    { x: width * 0.68, y: groundY - 110, w: 130, h: 18 },
    { x: width * 0.82, y: groundY - 210, w: 110, h: 18 },
  ];

  const spikeCount = params.spikesPerLevel ?? 2;
  const spikes: PlatformSpike[] = [];
  for (let i = 0; i < spikeCount; i++) {
    spikes.push({
      id: i + 1,
      x: 210 + i * 150,
      y: groundY - 8,
    });
  }

  const coins: PlatformCoin[] = [];
  for (let i = 0; i < params.coinsPerLevel; i++) {
    const plat = platforms[(i % (platforms.length - 1)) + 1]!;
    coins.push({
      id: i + 1,
      x: plat.x + 24 + ((i * 29) % Math.max(24, plat.w - 48)),
      y: plat.y - 24,
      collected: false,
    });
  }

  const enemies: PlatformEnemy[] = [];
  for (let i = 0; i < params.enemiesPerLevel; i++) {
    const minX = 160 + i * 160;
    const maxX = Math.min(width - 60, minX + 140);
    enemies.push({
      id: i + 1,
      x: (minX + maxX) / 2,
      y: groundY - 18,
      vx: (70 + level * 18) * (i % 2 === 0 ? 1 : -1),
      minX,
      maxX,
      alive: true,
    });
  }

  return {
    params,
    level,
    playerX: 48,
    playerY: groundY - 24,
    vx: 0,
    vy: 0,
    grounded: true,
    facing: 1,
    lives: params.lives,
    invulnTimer: 0,
    score: 0,
    platforms,
    spikes,
    coins,
    enemies,
    goalX: width * 0.88,
    goalY: groundY - 245,
    finished: false,
    won: false,
  };
}

export function stepPlatformer(
  state: PlatformerState,
  input: { move: -1 | 0 | 1; jump: boolean },
  dt: number,
  width = 800,
  height = 450,
): { collectedCoin: boolean; stompedEnemy: boolean; hurt: boolean; levelCleared: boolean; finished: boolean; won: boolean } {
  const out = { collectedCoin: false, stompedEnemy: false, hurt: false, levelCleared: false, finished: false, won: false };
  if (state.finished) return out;

  state.invulnTimer = Math.max(0, state.invulnTimer - dt);

  // Move moving platforms
  let carriedVx = 0;
  for (const p of state.platforms) {
    if (p.vx && p.minX !== undefined && p.maxX !== undefined) {
      p.x += p.vx * dt;
      if (p.x <= p.minX || p.x >= p.maxX) p.vx *= -1;
      if (state.grounded && state.playerX + 12 > p.x && state.playerX - 12 < p.x + p.w && Math.abs(state.playerY + 18 - p.y) <= 8) {
        carriedVx = p.vx;
      }
    }
  }

  state.vx = input.move * state.params.moveSpeed + carriedVx;
  if (input.move !== 0) state.facing = input.move;

  if (input.jump && state.grounded) {
    state.vy = -state.params.jumpForce;
    state.grounded = false;
  }

  state.vy += state.params.gravity * dt;
  const prevBottom = state.playerY + 18;
  state.playerX = Math.max(20, Math.min(width - 20, state.playerX + state.vx * dt));
  state.playerY += state.vy * dt;
  state.grounded = false;

  for (const p of state.platforms) {
    const withinX = state.playerX + 12 > p.x && state.playerX - 12 < p.x + p.w;
    const nextBottom = state.playerY + 18;
    if (withinX && state.vy >= 0 && prevBottom <= p.y + 8 && nextBottom >= p.y) {
      state.playerY = p.y - 18;
      state.vy = 0;
      state.grounded = true;
      break;
    }
  }

  if (state.playerY > height + 40) {
    state.lives = Math.max(0, state.lives - 1);
    state.playerX = 48;
    state.playerY = height - 80;
    state.vy = 0;
    out.hurt = true;
  }

  for (const c of state.coins) {
    if (!c.collected && Math.hypot(c.x - state.playerX, c.y - state.playerY) < 28) {
      c.collected = true;
      state.score += 50;
      out.collectedCoin = true;
    }
  }

  for (const s of state.spikes) {
    if (state.invulnTimer <= 0 && Math.hypot(s.x - state.playerX, s.y - state.playerY) < 22) {
      state.lives = Math.max(0, state.lives - 1);
      state.invulnTimer = 1.2;
      state.vy = -240;
      out.hurt = true;
      break;
    }
  }

  for (const e of state.enemies) {
    if (!e.alive) continue;
    e.x += e.vx * dt;
    if (e.x <= e.minX || e.x >= e.maxX) e.vx *= -1;
    if (Math.hypot(e.x - state.playerX, e.y - state.playerY) < 28) {
      if (state.vy > 40 && state.playerY < e.y - 6) {
        e.alive = false;
        state.vy = -state.params.jumpForce * 0.65;
        state.score += 100;
        out.stompedEnemy = true;
      } else if (state.invulnTimer <= 0) {
        state.lives = Math.max(0, state.lives - 1);
        state.invulnTimer = 1.2;
        state.vy = -220;
        out.hurt = true;
      }
    }
  }

  if (state.lives <= 0) {
    state.finished = true;
    state.won = false;
    out.finished = true;
    out.won = false;
    return out;
  }

  const allCoins = state.coins.every((c) => c.collected);
  if (allCoins || Math.hypot(state.goalX - state.playerX, state.goalY - state.playerY) < 34) {
    state.score += 200;
    if (state.level < state.params.levels) {
      const next = createPlatformerState(state.params, state.level + 1, width, height);
      next.score = state.score;
      next.lives = state.lives;
      Object.assign(state, next);
      out.levelCleared = true;
    } else {
      state.finished = true;
      state.won = true;
      out.finished = true;
      out.won = true;
    }
  }

  return out;
}

