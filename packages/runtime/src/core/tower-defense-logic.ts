import type { TowerDefenseParams } from '@ai-game-factory/gdl';

export interface TdPoint {
  x: number;
  y: number;
}

export interface TdSlot {
  id: number;
  x: number;
  y: number;
  hasTower: boolean;
  cooldown: number;
}

export interface TdEnemy {
  id: number;
  waypointIndex: number;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  speed: number;
  alive: boolean;
}

export interface TowerDefenseState {
  params: TowerDefenseParams;
  path: TdPoint[];
  slots: TdSlot[];
  enemies: TdEnemy[];
  gold: number;
  lives: number;
  wave: number;
  spawnedInWave: number;
  spawnTimer: number;
  score: number;
  finished: boolean;
  won: boolean;
  nextId: number;
}

export function createTowerDefenseState(params: TowerDefenseParams, width = 800, height = 450): TowerDefenseState {
  const path: TdPoint[] = [
    { x: 20, y: height * 0.28 },
    { x: width * 0.34, y: height * 0.28 },
    { x: width * 0.34, y: height * 0.72 },
    { x: width * 0.68, y: height * 0.72 },
    { x: width * 0.68, y: height * 0.34 },
    { x: width - 30, y: height * 0.34 },
  ];

  const slots: TdSlot[] = [
    { id: 1, x: width * 0.2, y: height * 0.44, hasTower: true, cooldown: 0 },
    { id: 2, x: width * 0.48, y: height * 0.52, hasTower: false, cooldown: 0 },
    { id: 3, x: width * 0.54, y: height * 0.26, hasTower: false, cooldown: 0 },
    { id: 4, x: width * 0.82, y: height * 0.52, hasTower: false, cooldown: 0 },
    { id: 5, x: width * 0.2, y: height * 0.16, hasTower: false, cooldown: 0 },
  ];

  return {
    params,
    path,
    slots,
    enemies: [],
    gold: params.startingGold,
    lives: params.lives,
    wave: 1,
    spawnedInWave: 0,
    spawnTimer: 0.4,
    score: 0,
    finished: false,
    won: false,
    nextId: 1,
  };
}

export function placeTowerOnSlot(state: TowerDefenseState, slotId: number): boolean {
  const slot = state.slots.find((s) => s.id === slotId);
  if (!slot || slot.hasTower || state.gold < state.params.towerCost) return false;
  state.gold -= state.params.towerCost;
  slot.hasTower = true;
  slot.cooldown = 0;
  return true;
}

export function stepTowerDefense(
  state: TowerDefenseState,
  dt: number,
): { shotsFired: Array<{ from: TdPoint; to: TdPoint }>; enemyDefeated: boolean; baseHit: boolean; finished: boolean; won: boolean } {
  const out: { shotsFired: Array<{ from: TdPoint; to: TdPoint }>; enemyDefeated: boolean; baseHit: boolean; finished: boolean; won: boolean } = {
    shotsFired: [],
    enemyDefeated: false,
    baseHit: false,
    finished: false,
    won: false,
  };
  if (state.finished) return out;

  // Spawn enemies
  if (state.spawnedInWave < state.params.enemiesPerWave) {
    state.spawnTimer -= dt;
    if (state.spawnTimer <= 0) {
      state.spawnTimer = Math.max(0.45, 1.15 - state.wave * 0.1);
      state.spawnedInWave += 1;
      const start = state.path[0]!;
      const hp = 40 + state.wave * 22;
      state.enemies.push({
        id: state.nextId++,
        waypointIndex: 1,
        x: start.x,
        y: start.y,
        hp,
        maxHp: hp,
        speed: 68 + state.wave * 10,
        alive: true,
      });
    }
  }

  // Move enemies
  for (const e of state.enemies) {
    if (!e.alive) continue;
    const target = state.path[e.waypointIndex];
    if (!target) {
      e.alive = false;
      state.lives = Math.max(0, state.lives - 1);
      out.baseHit = true;
      continue;
    }
    const dx = target.x - e.x;
    const dy = target.y - e.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 6) {
      e.waypointIndex += 1;
    } else {
      e.x += (dx / dist) * e.speed * dt;
      e.y += (dy / dist) * e.speed * dt;
    }
  }

  // Tower firing
  for (const slot of state.slots) {
    if (!slot.hasTower) continue;
    slot.cooldown = Math.max(0, slot.cooldown - dt);
    if (slot.cooldown > 0) continue;
    const target = state.enemies.find((e) => e.alive && Math.hypot(e.x - slot.x, e.y - slot.y) <= 170);
    if (target) {
      slot.cooldown = 0.55;
      target.hp -= 28;
      out.shotsFired.push({ from: { x: slot.x, y: slot.y }, to: { x: target.x, y: target.y } });
      if (target.hp <= 0) {
        target.alive = false;
        state.gold += 20;
        state.score += 60;
        out.enemyDefeated = true;
      }
    }
  }

  state.enemies = state.enemies.filter((e) => e.alive);

  if (state.lives <= 0) {
    state.finished = true;
    state.won = false;
    out.finished = true;
    out.won = false;
    return out;
  }

  if (state.spawnedInWave >= state.params.enemiesPerWave && state.enemies.length === 0) {
    if (state.wave < state.params.waves) {
      state.wave += 1;
      state.spawnedInWave = 0;
      state.gold += 40;
      state.score += 120;
    } else {
      state.finished = true;
      state.won = true;
      state.score += state.lives * 50;
      out.finished = true;
      out.won = true;
    }
  }

  return out;
}

