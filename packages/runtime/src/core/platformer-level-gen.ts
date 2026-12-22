import type { PlatformerParams } from '@ai-game-factory/gdl';
import type { PlatformCoin, PlatformEnemy, PlatformRect, PlatformSpike } from './platformer-logic.js';

export type DifficultyTier = 'easy' | 'medium' | 'hard';
export type LevelArchetype = 'ascending' | 'valley' | 'towers' | 'gauntlet';

export interface DifficultyProfile {
  tier: DifficultyTier;
  level: number;
  archetype: LevelArchetype;
  platformCount: number;
  minPlatformWidth: number;
  maxPlatformWidth: number;
  gapRatio: number;
  heightStepRatio: number;
  movingPlatformCount: number;
  enemyCount: number;
  enemySpeedMultiplier: number;
  spikeCount: number;
  coinCount: number;
}

export interface GeneratedPlatformerLevel {
  seed: number;
  level: number;
  profile: DifficultyProfile;
  playerStartX: number;
  playerStartY: number;
  checkpointX?: number;
  checkpointY?: number;
  goalX: number;
  goalY: number;
  platforms: PlatformRect[];
  spikes: PlatformSpike[];
  coins: PlatformCoin[];
  enemies: PlatformEnemy[];
}

export interface LevelValidationResult {
  ok: boolean;
  issues: string[];
  reachablePlatformIndices: number[];
}

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function computePhysicsLimits(gravity: number, jumpForce: number, moveSpeed: number): {
  maxJumpHeight: number;
  airTimeFlat: number;
  maxHorizontalFlat: number;
} {
  const g = Math.max(100, gravity);
  const v = Math.max(100, jumpForce);
  const s = Math.max(60, moveSpeed);
  const maxJumpHeight = (v * v) / (2 * g);
  const airTimeFlat = (2 * v) / g;
  return {
    maxJumpHeight,
    airTimeFlat,
    maxHorizontalFlat: s * airTimeFlat,
  };
}

/**
 * Checks whether a player standing anywhere on `from` can physically jump onto `to`.
 * `dy` is positive when `to` is higher up (smaller Y coordinate) than `from`.
 */
export function canJumpBetween(
  from: PlatformRect,
  to: PlatformRect,
  gravity: number,
  jumpForce: number,
  moveSpeed: number,
): boolean {
  const g = Math.max(100, gravity);
  const v = Math.max(100, jumpForce);
  const s = Math.max(60, moveSpeed);
  const maxH = (v * v) / (2 * g);

  const dy = from.y - to.y;
  // Need slight clearance margin so player feet (bottom) clear platform top
  if (dy > maxH * 0.94) return false;

  const discriminant = v * v - 2 * g * dy;
  if (discriminant < 0) return false;
  const airTime = (v + Math.sqrt(discriminant)) / g;
  const maxDx = s * airTime * 0.92;

  const fromMinX = from.minX ?? from.x;
  const fromMaxX = (from.maxX ?? from.x) + from.w;
  const toMinX = to.minX ?? to.x;
  const toMaxX = (to.maxX ?? to.x) + to.w;

  let dx = 0;
  if (toMinX > fromMaxX) dx = toMinX - fromMaxX;
  else if (fromMinX > toMaxX) dx = fromMinX - toMaxX;

  return dx <= maxDx;
}

const ARCHETYPES: LevelArchetype[] = ['ascending', 'valley', 'towers', 'gauntlet'];

export function computeDifficultyProfile(
  params: PlatformerParams,
  level: number,
): DifficultyProfile {
  const tier: DifficultyTier = params.difficulty ?? 'medium';
  const lvOffset = Math.max(0, level - 1);
  const archetype = ARCHETYPES[(level - 1) % ARCHETYPES.length]!;

  if (tier === 'easy') {
    return {
      tier,
      level,
      archetype,
      platformCount: Math.min(6, 4 + Math.floor(lvOffset / 2)),
      minPlatformWidth: 115,
      maxPlatformWidth: 155,
      gapRatio: Math.min(0.62, 0.36 + lvOffset * 0.06),
      heightStepRatio: Math.min(0.65, 0.45 + lvOffset * 0.05),
      movingPlatformCount: params.movingPlatforms === false ? 0 : lvOffset >= 1 ? 1 : 0,
      enemyCount: Math.max(1, Math.min(3, Math.max(1, params.enemiesPerLevel - 1) + Math.floor(lvOffset / 2))),
      enemySpeedMultiplier: 0.8 + lvOffset * 0.12,
      spikeCount: Math.min(2, Math.max(0, (params.spikesPerLevel ?? 1) - 1 + Math.floor(lvOffset / 2))),
      coinCount: Math.max(3, params.coinsPerLevel),
    };
  }

  if (tier === 'hard') {
    return {
      tier,
      level,
      archetype,
      platformCount: Math.min(8, 5 + lvOffset),
      minPlatformWidth: 78,
      maxPlatformWidth: 118,
      gapRatio: Math.min(0.82, 0.58 + lvOffset * 0.06),
      heightStepRatio: Math.min(0.84, 0.66 + lvOffset * 0.05),
      movingPlatformCount: params.movingPlatforms === false ? 0 : Math.min(3, 1 + lvOffset),
      enemyCount: Math.min(6, Math.max(2, params.enemiesPerLevel) + lvOffset),
      enemySpeedMultiplier: 1.25 + lvOffset * 0.16,
      spikeCount: Math.min(5, Math.max(2, params.spikesPerLevel ?? 2) + lvOffset),
      coinCount: Math.max(4, params.coinsPerLevel + lvOffset),
    };
  }

  return {
    tier: 'medium',
    level,
    archetype,
    platformCount: Math.min(7, 4 + Math.min(3, lvOffset)),
    minPlatformWidth: 96,
    maxPlatformWidth: 138,
    gapRatio: Math.min(0.72, 0.46 + lvOffset * 0.06),
    heightStepRatio: Math.min(0.76, 0.56 + lvOffset * 0.05),
    movingPlatformCount: params.movingPlatforms === false ? 0 : Math.min(2, 1 + Math.floor(lvOffset / 2)),
    enemyCount: Math.min(5, Math.max(1, params.enemiesPerLevel) + Math.floor(lvOffset / 2)),
    enemySpeedMultiplier: 1.0 + lvOffset * 0.14,
    spikeCount: Math.min(4, (params.spikesPerLevel ?? 2) + Math.floor(lvOffset / 2)),
    coinCount: Math.max(3, params.coinsPerLevel),
  };
}

export function generatePlatformerLevel(input: {
  params: PlatformerParams;
  level: number;
  width: number;
  height: number;
  seed?: number;
}): GeneratedPlatformerLevel {
  const { params, level, width, height } = input;
  const baseSeed = (input.seed ?? params.seed ?? 1337) + level * 7919;
  const rng = mulberry32(baseSeed);
  const profile = computeDifficultyProfile(params, level);
  const physics = computePhysicsLimits(params.gravity, params.jumpForce, params.moveSpeed);
  const groundY = height - 42;
  const scaleW = Math.max(0.55, width / 800);

  // Safe ground base spanning playable width
  const platforms: PlatformRect[] = [{ x: 0, y: groundY, w: width, h: 42 }];

  const count = profile.platformCount;
  const maxStepH = Math.min(82, physics.maxJumpHeight * profile.heightStepRatio);
  const usableW = width - 80;
  const xStep = usableW / (count + 0.35);

  let movingAssigned = 0;
  for (let i = 0; i < count; i++) {
    const rawW = profile.minPlatformWidth + rng() * (profile.maxPlatformWidth - profile.minPlatformWidth);
    const pw = Math.round(Math.max(66, Math.min(width * 0.28, rawW * scaleW)));

    const t = (i + 1) / (count + 1);
    let targetOffsetFromGround = 78;
    if (profile.archetype === 'ascending') {
      targetOffsetFromGround = 72 + t * Math.min(185, maxStepH * 2.5);
    } else if (profile.archetype === 'valley') {
      const wave = Math.sin(t * Math.PI);
      targetOffsetFromGround = 85 + wave * Math.min(170, maxStepH * 2.2);
    } else if (profile.archetype === 'towers') {
      targetOffsetFromGround = i % 2 === 0 ? 80 + t * 90 : 145 + t * 95;
    } else {
      targetOffsetFromGround = 80 + ((i % 3) * 0.35 + 0.25) * Math.min(165, maxStepH * 2.1);
    }

    const prev = platforms[platforms.length - 1]!;
    const minReachY = prev.y - maxStepH;
    const clampedY = Math.round(
      Math.max(105, Math.min(groundY - 46, Math.max(minReachY, groundY - targetOffsetFromGround))),
    );

    const idealX = Math.round(50 + i * xStep + (rng() - 0.35) * 18);
    const px = Math.max(30, Math.min(width - pw - 24, idealX));

    const shouldMove =
      movingAssigned < profile.movingPlatformCount &&
      i > 0 &&
      i < count - 1 &&
      (i === Math.floor(count / 2) || rng() > 0.45);

    if (shouldMove) {
      movingAssigned += 1;
      const travel = Math.min(48, Math.max(20, Math.round(32 * scaleW)));
      const minX = Math.max(20, px - travel);
      const maxX = Math.min(width - pw - 20, px + travel);
      platforms.push({
        x: px,
        y: clampedY,
        w: pw,
        h: 18,
        vx: (48 + level * 10) * profile.enemySpeedMultiplier,
        minX,
        maxX,
      });
    } else {
      platforms.push({ x: px, y: clampedY, w: pw, h: 18 });
    }
  }

  // Goal on final elevated platform
  const goalPlat = platforms[platforms.length - 1]!;
  const goalX = Math.round(goalPlat.x + goalPlat.w / 2);
  const goalY = Math.round(goalPlat.y - 28);

  // Mid-level checkpoint on a stable non-moving elevated platform
  let checkpointX: number | undefined;
  let checkpointY: number | undefined;
  if (params.checkpoints !== false && platforms.length >= 4) {
    const midIdx = Math.floor(platforms.length / 2);
    const cpPlat = platforms.slice(1, -1).find((p, idx) => idx + 1 >= midIdx && !p.vx) ?? platforms[1]!;
    checkpointX = Math.round(cpPlat.x + cpPlat.w / 2);
    checkpointY = Math.round(cpPlat.y - 20);
  }

  // Safe spawn on left ground
  const playerStartX = 48;
  const playerStartY = groundY - 24;

  // Spikes: keep >= 135px away from start, >= 60px from goal
  const spikes: PlatformSpike[] = [];
  const safeSpikeMinX = 145;
  const safeSpikeMaxX = width - 70;
  if (profile.spikeCount > 0 && safeSpikeMaxX > safeSpikeMinX) {
    const span = safeSpikeMaxX - safeSpikeMinX;
    for (let i = 0; i < profile.spikeCount; i++) {
      const sx = Math.round(safeSpikeMinX + ((i + 0.5) / profile.spikeCount) * span + (rng() - 0.5) * 24);
      const sy = groundY - 8;
      if (Math.abs(sx - playerStartX) >= 130 && Math.hypot(sx - goalX, sy - goalY) >= 55) {
        spikes.push({ id: i + 1, x: sx, y: sy });
      }
    }
  }

  // Coins & key collectibles: distributed across elevated platforms
  const keyObj = (params.objectives ?? []).find((o) => o.type === 'collect_key_items');
  const keyCount = keyObj ? Math.max(1, keyObj.requiredCount) : 0;
  const totalCollectibles = Math.max(profile.coinCount, keyCount);
  const coins: PlatformCoin[] = [];
  const elevated = platforms.slice(1);
  for (let i = 0; i < totalCollectibles; i++) {
    const plat = elevated[i % elevated.length] ?? platforms[0]!;
    const slot = Math.floor(i / elevated.length);
    const cx = Math.round(plat.x + 20 + ((slot * 28 + 14) % Math.max(20, plat.w - 40)));
    const isKeyItem = i < keyCount;
    coins.push({
      id: i + 1,
      x: cx,
      y: Math.round(plat.y - 24),
      collected: false,
      itemType: isKeyItem
        ? (keyObj?.itemType && keyObj.itemType !== 'enemy' && keyObj.itemType !== 'checkpoint' && keyObj.itemType !== 'exit'
            ? keyObj.itemType
            : params.collectibleType ?? 'crystal')
        : params.collectibleType ?? 'coin',
      isKeyItem,
    });
  }

  // Enemies: support ground_patrol, flying, and chase archetypes
  const enemies: PlatformEnemy[] = [];
  const archetypes = params.enemyArchetypes?.length ? params.enemyArchetypes : null;
  for (let i = 0; i < profile.enemyCount; i++) {
    const usePlatform = i > 0 && elevated.length > 2 && i % 2 === 1;
    const host = usePlatform
      ? elevated.slice(1).find((p) => p.w >= 95 && Math.abs(p.x + p.w / 2 - goalX) > 40) ?? platforms[0]!
      : platforms[0]!;

    const isGround = host === platforms[0];
    const minX = isGround
      ? Math.min(width - 120, Math.round(165 + (i * (width - 240)) / Math.max(1, profile.enemyCount)))
      : Math.round(host.x + 14);
    const maxX = isGround
      ? Math.min(width - 45, minX + Math.round(120 * scaleW))
      : Math.round(host.x + host.w - 14);

    if (maxX - minX < 28) continue;
    const archetype = archetypes ? archetypes[i % archetypes.length]! : undefined;
    const mode = params.enemyBehavior ?? 'patrol';
    const behavior: 'patrol' | 'chase' =
      archetype === 'chase'
        ? 'chase'
        : archetype === 'flying' || archetype === 'ground_patrol'
          ? 'patrol'
          : mode === 'chase'
            ? 'chase'
            : mode === 'mixed' && i % 2 === 1
              ? 'chase'
              : 'patrol';
    const maxHp = params.combatEnabled && profile.tier === 'hard' && i % 2 === 1 ? 2 : 1;
    const baseY = archetype === 'flying' ? Math.max(76, Math.round(host.y - 54)) : Math.round(host.y - 16);
    enemies.push({
      id: i + 1,
      x: Math.round((minX + maxX) / 2),
      y: baseY,
      vx: Math.round((62 + level * 14) * profile.enemySpeedMultiplier) * (i % 2 === 0 ? 1 : -1),
      minX,
      maxX,
      alive: true,
      behavior,
      archetype: archetype ?? (behavior === 'chase' ? 'chase' : 'ground_patrol'),
      baseY,
      phase: i * 1.4,
      hp: maxHp,
      maxHp,
      hitTimer: 0,
    });
  }

  return {
    seed: baseSeed,
    level,
    profile,
    playerStartX,
    playerStartY,
    checkpointX,
    checkpointY,
    goalX,
    goalY,
    platforms,
    spikes,
    coins,
    enemies,
  };
}

export function validatePlatformerLevel(
  layout: GeneratedPlatformerLevel,
  params: PlatformerParams,
  width: number,
  height: number,
): LevelValidationResult {
  const issues: string[] = [];
  if (layout.platforms.length === 0) {
    return { ok: false, issues: ['Level has no platforms'], reachablePlatformIndices: [] };
  }

  // 1. Bounds & start/exit safety checks
  if (layout.playerStartX < 16 || layout.playerStartX > width - 16 || layout.playerStartY > height) {
    issues.push('Player start position is out of level bounds');
  }
  if (layout.goalX < 16 || layout.goalX > width - 16 || layout.goalY < 16 || layout.goalY > height) {
    issues.push('Goal exit position is out of level bounds');
  }

  for (const s of layout.spikes) {
    if (Math.hypot(s.x - layout.playerStartX, s.y - layout.playerStartY) < 100) {
      issues.push(`Spike ${s.id} is too close to player start (${s.x}, ${s.y})`);
    }
    if (Math.hypot(s.x - layout.goalX, s.y - layout.goalY) < 48) {
      issues.push(`Spike ${s.id} blocks goal exit`);
    }
  }
  for (const e of layout.enemies) {
    if (e.minX < layout.playerStartX + 75 && e.maxX > layout.playerStartX - 40 && Math.abs(e.y - layout.playerStartY) < 30) {
      issues.push(`Enemy ${e.id} patrols too close to player start`);
    }
  }

  // 2. BFS reachability graph from start platform (index 0 or platform under playerStart)
  const startPlatIdx = Math.max(
    0,
    layout.platforms.findIndex(
      (p) =>
        layout.playerStartX >= p.x &&
        layout.playerStartX <= p.x + p.w &&
        Math.abs(p.y - (layout.playerStartY + 24)) <= 36,
    ),
  );

  const visited = new Set<number>([startPlatIdx]);
  const queue: number[] = [startPlatIdx];
  while (queue.length > 0) {
    const curIdx = queue.shift()!;
    const cur = layout.platforms[curIdx]!;
    for (let nextIdx = 0; nextIdx < layout.platforms.length; nextIdx++) {
      if (visited.has(nextIdx)) continue;
      const next = layout.platforms[nextIdx]!;
      if (canJumpBetween(cur, next, params.gravity, params.jumpForce, params.moveSpeed)) {
        visited.add(nextIdx);
        queue.push(nextIdx);
      }
    }
  }

  // Verify goal is reachable from at least one visited platform
  const goalReachable = Array.from(visited).some((idx) => {
    const p = layout.platforms[idx]!;
    const goalDummy: PlatformRect = { x: layout.goalX - 12, y: layout.goalY + 24, w: 24, h: 12 };
    return (
      (layout.goalX >= p.x - 24 && layout.goalX <= p.x + p.w + 24 && Math.abs(p.y - layout.goalY) <= 60) ||
      canJumpBetween(p, goalDummy, params.gravity, params.jumpForce, params.moveSpeed)
    );
  });
  if (!goalReachable) {
    issues.push('Goal exit is unreachable with current gravity/jumpForce/moveSpeed physics');
  }

  // Verify every coin is near a reachable platform
  for (const c of layout.coins) {
    const coinDummy: PlatformRect = { x: c.x - 8, y: c.y + 18, w: 16, h: 8 };
    const coinReachable = Array.from(visited).some((idx) => {
      const p = layout.platforms[idx]!;
      return (
        (c.x >= p.x - 20 && c.x <= p.x + p.w + 20 && Math.abs(p.y - c.y) <= 55) ||
        canJumpBetween(p, coinDummy, params.gravity, params.jumpForce, params.moveSpeed)
      );
    });
    if (!coinReachable) {
      issues.push(`Collectible coin ${c.id} at (${c.x}, ${c.y}) is unreachable`);
    }
  }

  return {
    ok: issues.length === 0,
    issues,
    reachablePlatformIndices: Array.from(visited).sort((a, b) => a - b),
  };
}

export function generateValidatedPlatformerLevel(input: {
  params: PlatformerParams;
  level: number;
  width: number;
  height: number;
  seed?: number;
  maxAttempts?: number;
}): { level: GeneratedPlatformerLevel; validation: LevelValidationResult } {
  const attempts = input.maxAttempts ?? 5;
  const baseSeed = input.seed ?? input.params.seed ?? 1337;
  let lastVal!: LevelValidationResult;

  for (let i = 0; i < attempts; i++) {
    const candidate = generatePlatformerLevel({
      ...input,
      seed: baseSeed + i * 101,
    });
    const val = validatePlatformerLevel(candidate, input.params, input.width, input.height);
    lastVal = val;
    if (val.ok) {
      return { level: candidate, validation: val };
    }
  }

  throw new Error(
    `Failed to generate valid platformer level ${input.level} after ${attempts} attempts: ${lastVal.issues.join('; ')}`,
  );
}

