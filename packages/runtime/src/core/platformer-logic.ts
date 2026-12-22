import type {
  PlatformerCollectibleType,
  PlatformerEnemyArchetype,
  PlatformerObjectiveType,
  PlatformerParams,
} from '@ai-game-factory/gdl';
import { generateValidatedPlatformerLevel } from './platformer-level-gen.js';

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
  itemType?: PlatformerCollectibleType;
  isKeyItem?: boolean;
}

export interface PlatformEnemy {
  id: number;
  x: number;
  y: number;
  vx: number;
  minX: number;
  maxX: number;
  alive: boolean;
  behavior?: 'patrol' | 'chase';
  archetype?: PlatformerEnemyArchetype;
  baseY?: number;
  phase?: number;
  hp?: number;
  maxHp?: number;
  hitTimer?: number;
}

export interface PlatformerObjectiveProgress {
  id: string;
  name: string;
  description: string;
  type: PlatformerObjectiveType;
  itemType?: PlatformerCollectibleType | 'enemy' | 'checkpoint' | 'exit';
  requiredCount: number;
  currentCount: number;
  completed: boolean;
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
  hurtTimer?: number;
  attackTimer?: number;
  attackCooldown?: number;
  score: number;
  enemiesDefeated: number;
  platforms: PlatformRect[];
  spikes: PlatformSpike[];
  coins: PlatformCoin[];
  enemies: PlatformEnemy[];
  objectives: PlatformerObjectiveProgress[];
  exitUnlocked: boolean;
  checkpointX?: number;
  checkpointY?: number;
  checkpointReached?: boolean;
  goalX: number;
  goalY: number;
  finished: boolean;
  won: boolean;
}

export interface TiledRenderTile {
  x: number;
  y: number;
  w: number;
  h: number;
  gid: number;
  collision: boolean;
  layerName: string;
}

function isTiledCollisionLayer(layer: Record<string, unknown>): boolean {
  const name = String(layer.name ?? '').toLowerCase();
  if (
    name.includes('collision') ||
    name.includes('solid') ||
    name.includes('ground') ||
    name.includes('platform')
  ) {
    return true;
  }
  const props = Array.isArray(layer.properties) ? layer.properties : [];
  return props.some((p) => {
    if (!p || typeof p !== 'object') return false;
    const rec = p as Record<string, unknown>;
    return (rec.name === 'collision' || rec.name === 'collides' || rec.name === 'solid') && rec.value === true;
  });
}

export function applyTiledMapToPlatformerState(
  state: PlatformerState,
  tmjData: Record<string, unknown>,
  canvasWidth: number,
  canvasHeight: number,
): { applied: boolean; tiles: TiledRenderTile[] } {
  const mapW = Number(tmjData.width ?? 0);
  const mapH = Number(tmjData.height ?? 0);
  const tileW = Number(tmjData.tilewidth ?? 0);
  const tileH = Number(tmjData.tileheight ?? 0);
  const layers = Array.isArray(tmjData.layers) ? tmjData.layers : [];
  if (mapW <= 0 || mapH <= 0 || tileW <= 0 || tileH <= 0 || layers.length === 0) {
    return { applied: false, tiles: [] };
  }

  const scaleX = canvasWidth / (mapW * tileW);
  const scaleY = canvasHeight / (mapH * tileH);
  const outW = tileW * scaleX;
  const outH = tileH * scaleY;

  const tiles: TiledRenderTile[] = [];
  const tiledPlatforms: PlatformRect[] = [];
  const tiledCoins: PlatformCoin[] = [];
  const tiledEnemies: PlatformEnemy[] = [];
  const tiledSpikes: PlatformSpike[] = [];

  for (const rawLayer of layers) {
    if (!rawLayer || typeof rawLayer !== 'object') continue;
    const layer = rawLayer as Record<string, unknown>;
    const layerName = String(layer.name ?? 'layer');
    const type = String(layer.type ?? '');
    const collision = isTiledCollisionLayer(layer);

    if (type === 'tilelayer' && Array.isArray(layer.data)) {
      const data = layer.data as unknown[];
      for (let row = 0; row < mapH; row++) {
        let runStartCol = -1;
        for (let col = 0; col <= mapW; col++) {
          const gid = col < mapW ? Number(data[row * mapW + col] ?? 0) : 0;
          if (gid > 0) {
            tiles.push({
              x: col * outW,
              y: row * outH,
              w: outW,
              h: outH,
              gid,
              collision,
              layerName,
            });
            if (collision && runStartCol === -1) {
              runStartCol = col;
            }
          } else if (collision && runStartCol !== -1) {
            tiledPlatforms.push({
              x: runStartCol * outW,
              y: row * outH,
              w: (col - runStartCol) * outW,
              h: outH,
            });
            runStartCol = -1;
          }
        }
      }
    } else if (type === 'objectgroup' && Array.isArray(layer.objects)) {
      for (const rawObj of layer.objects) {
        if (!rawObj || typeof rawObj !== 'object') continue;
        const obj = rawObj as Record<string, unknown>;
        const name = String(obj.name ?? obj.type ?? '').toLowerCase();
        const ox = Number(obj.x ?? 0) * scaleX;
        const oy = Number(obj.y ?? 0) * scaleY;
        const ow = Number(obj.width ?? 0) * scaleX;
        const oh = Number(obj.height ?? 0) * scaleY;

        if (name.includes('player') || name.includes('spawn')) {
          state.playerX = ox;
          state.playerY = oy;
        } else if (name.includes('goal') || name.includes('exit') || name.includes('portal')) {
          state.goalX = ox;
          state.goalY = oy;
        } else if (name.includes('coin') || name.includes('collectible')) {
          tiledCoins.push({ id: tiledCoins.length + 1, x: ox, y: oy, collected: false });
        } else if (name.includes('enemy')) {
          tiledEnemies.push({
            id: tiledEnemies.length + 1,
            x: ox,
            y: oy,
            vx: 65 + state.level * 12,
            minX: Math.max(20, ox - 70),
            maxX: Math.min(canvasWidth - 20, ox + 70),
            alive: true,
          });
        } else if (name.includes('spike') || name.includes('hazard')) {
          tiledSpikes.push({ id: tiledSpikes.length + 1, x: ox, y: oy });
        } else if (collision && ow > 0 && oh > 0) {
          tiledPlatforms.push({ x: ox, y: oy, w: ow, h: oh });
        }
      }
    }
  }

  if (tiledPlatforms.length > 0) state.platforms = tiledPlatforms;
  if (tiledCoins.length > 0) state.coins = tiledCoins;
  if (tiledEnemies.length > 0) state.enemies = tiledEnemies;
  if (tiledSpikes.length > 0) state.spikes = tiledSpikes;

  return { applied: tiles.length > 0 || tiledPlatforms.length > 0, tiles };
}

export function syncPlatformerObjectives(state: PlatformerState): void {
  const keyItemsCollected = state.coins.filter((c) => c.isKeyItem && c.collected).length;
  const totalCollected = state.coins.filter((c) => c.collected).length;

  for (const obj of state.objectives) {
    if (obj.type === 'collect_key_items') {
      obj.currentCount = Math.min(obj.requiredCount, keyItemsCollected);
      obj.completed = keyItemsCollected >= obj.requiredCount;
    } else if (obj.type === 'collect_items') {
      obj.currentCount = Math.min(obj.requiredCount, totalCollected);
      obj.completed = totalCollected >= obj.requiredCount;
    } else if (obj.type === 'activate_checkpoint') {
      const done = Boolean(state.checkpointReached);
      obj.currentCount = done ? 1 : 0;
      obj.completed = done;
    } else if (obj.type === 'defeat_enemies') {
      obj.currentCount = Math.min(obj.requiredCount, state.enemiesDefeated);
      obj.completed = state.enemiesDefeated >= obj.requiredCount;
    }
  }

  if (state.objectives.length === 0) {
    state.exitUnlocked = true;
    return;
  }

  state.exitUnlocked = state.objectives
    .filter((o) => o.type !== 'reach_exit')
    .every((o) => o.completed);
}

export function createPlatformerState(params: PlatformerParams, level = 1, width = 800, height = 450): PlatformerState {
  const { level: generated } = generateValidatedPlatformerLevel({
    params,
    level,
    width,
    height,
  });

  const objectives: PlatformerObjectiveProgress[] = (params.objectives ?? []).map((o) => ({
    id: o.id,
    name: o.name,
    description: o.description,
    type: o.type,
    itemType: o.itemType,
    requiredCount: o.requiredCount,
    currentCount: 0,
    completed: false,
  }));

  const state: PlatformerState = {
    params,
    level,
    playerX: generated.playerStartX,
    playerY: generated.playerStartY,
    vx: 0,
    vy: 0,
    grounded: true,
    facing: 1,
    lives: params.lives,
    invulnTimer: 0,
    hurtTimer: 0,
    attackTimer: 0,
    attackCooldown: 0,
    score: 0,
    enemiesDefeated: 0,
    platforms: generated.platforms,
    spikes: generated.spikes,
    coins: generated.coins,
    enemies: generated.enemies,
    objectives,
    exitUnlocked: objectives.length === 0,
    checkpointX: generated.checkpointX,
    checkpointY: generated.checkpointY,
    checkpointReached: false,
    goalX: generated.goalX,
    goalY: generated.goalY,
    finished: false,
    won: false,
  };
  syncPlatformerObjectives(state);
  return state;
}

export function stepPlatformer(
  state: PlatformerState,
  input: { move: -1 | 0 | 1; jump: boolean; attack?: boolean },
  dt: number,
  width = 800,
  height = 450,
): {
  collectedCoin: boolean;
  stompedEnemy: boolean;
  attacked: boolean;
  jumped: boolean;
  landed: boolean;
  hurt: boolean;
  levelCleared: boolean;
  finished: boolean;
  won: boolean;
} {
  const out = {
    collectedCoin: false,
    stompedEnemy: false,
    attacked: false,
    jumped: false,
    landed: false,
    hurt: false,
    levelCleared: false,
    finished: false,
    won: false,
  };
  if (state.finished) return out;

  const wasGrounded = state.grounded;
  state.invulnTimer = Math.max(0, state.invulnTimer - dt);
  state.hurtTimer = Math.max(0, (state.hurtTimer ?? 0) - dt);
  state.attackTimer = Math.max(0, (state.attackTimer ?? 0) - dt);
  state.attackCooldown = Math.max(0, (state.attackCooldown ?? 0) - dt);

  // Optional player attack when combatEnabled
  if (state.params.combatEnabled && input.attack && state.attackCooldown <= 0) {
    state.attackTimer = 0.22;
    state.attackCooldown = 0.38;
    out.attacked = true;
    const hitCenterX = state.playerX + state.facing * 26;
    for (const e of state.enemies) {
      if (!e.alive) continue;
      if (Math.abs(e.x - hitCenterX) <= 30 && Math.abs(e.y - state.playerY) <= 34) {
        const nextHp = (e.hp ?? 1) - 1;
        e.hp = nextHp;
        e.hitTimer = 0.25;
        if (nextHp <= 0) {
          e.alive = false;
          state.score += 100;
          out.stompedEnemy = true;
        }
      }
    }
  }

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
    out.jumped = true;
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
      if (!wasGrounded) out.landed = true;
      break;
    }
  }

  if (
    state.checkpointX !== undefined &&
    state.checkpointY !== undefined &&
    !state.checkpointReached &&
    Math.hypot(state.checkpointX - state.playerX, state.checkpointY - state.playerY) < 34
  ) {
    state.checkpointReached = true;
  }

  if (state.playerY > height + 40) {
    state.lives = Math.max(0, state.lives - 1);
    if (state.checkpointReached && state.checkpointX !== undefined && state.checkpointY !== undefined) {
      state.playerX = state.checkpointX;
      state.playerY = state.checkpointY - 12;
    } else {
      state.playerX = 48;
      state.playerY = height - 80;
    }
    state.vy = 0;
    out.hurt = true;
  }

  for (const c of state.coins) {
    if (!c.collected && Math.hypot(c.x - state.playerX, c.y - state.playerY) < 28) {
      c.collected = true;
      state.score += c.isKeyItem ? 100 : 50;
      out.collectedCoin = true;
    }
  }

  for (const s of state.spikes) {
    if (state.invulnTimer <= 0 && Math.hypot(s.x - state.playerX, s.y - state.playerY) < 22) {
      state.lives = Math.max(0, state.lives - 1);
      state.invulnTimer = 1.2;
      state.hurtTimer = 0.35;
      state.vy = -240;
      out.hurt = true;
      break;
    }
  }

  for (const e of state.enemies) {
    if (!e.alive) continue;
    e.hitTimer = Math.max(0, (e.hitTimer ?? 0) - dt);
    const speedMag = Math.abs(e.vx);
    if (e.archetype === 'flying') {
      e.phase = (e.phase ?? 0) + dt * 3.2;
      e.y = (e.baseY ?? e.y) + Math.sin(e.phase) * 20;
    } else if (
      (e.behavior === 'chase' || e.archetype === 'chase') &&
      Math.abs(state.playerX - e.x) < 145 &&
      Math.abs(state.playerY - e.y) < 65
    ) {
      e.vx = state.playerX >= e.x ? speedMag : -speedMag;
    }
    e.x = Math.max(e.minX, Math.min(e.maxX, e.x + e.vx * dt));
    if (e.x <= e.minX || e.x >= e.maxX) e.vx *= -1;
    if (Math.hypot(e.x - state.playerX, e.y - state.playerY) < 28) {
      if (state.vy > 40 && state.playerY < e.y - 6) {
        const nextHp = (e.hp ?? 1) - 1;
        e.hp = nextHp;
        e.hitTimer = 0.25;
        state.vy = -state.params.jumpForce * 0.65;
        if (nextHp <= 0) {
          e.alive = false;
          state.enemiesDefeated += 1;
          state.score += 100;
          out.stompedEnemy = true;
        }
      } else if (state.invulnTimer <= 0) {
        state.lives = Math.max(0, state.lives - 1);
        state.invulnTimer = 1.2;
        state.hurtTimer = 0.35;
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

  syncPlatformerObjectives(state);

  const reachedGoal = Math.hypot(state.goalX - state.playerX, state.goalY - state.playerY) < 34;
  const allCoins = state.coins.every((c) => c.collected);
  const canClearLevel =
    state.objectives.length > 0 ? state.exitUnlocked && reachedGoal : allCoins || reachedGoal;

  if (canClearLevel) {
    for (const obj of state.objectives) {
      if (obj.type === 'reach_exit') {
        obj.currentCount = 1;
        obj.completed = true;
      }
    }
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

