import type { RaceParams } from '@ai-game-factory/gdl';

export interface RaceOpponent {
  id: number;
  x: number; // -0.75..0.75 normalized lane position
  distance: number;
  baseSpeed: number;
  targetX: number;
  colorIndex: number;
}

export interface RaceHazard {
  id: number;
  x: number;
  distance: number;
  kind: 'barrier' | 'oil';
}

export interface RacePad {
  id: number;
  x: number;
  distance: number;
  consumed: boolean;
}

export interface RaceInput {
  accelerate: boolean;
  brake: boolean;
  steer: -1 | 0 | 1;
  drift: boolean;
  nitro: boolean;
}

export interface RaceStepEvents {
  lapCompleted: boolean;
  trackCompleted: boolean;
  collided: boolean;
  collectedPad: boolean;
  nitroTriggered: boolean;
  driftReleasedBoost: boolean;
  finished: boolean;
  won: boolean;
}

export interface RaceState {
  params: RaceParams;
  speed: number;
  playerX: number; // -1..1
  carTilt: number;
  distance: number;
  lapLength: number;
  currentLap: number;
  trackIndex: number;
  lives: number;
  invulnTimer: number;
  drifting: boolean;
  driftCharge: number;
  nitro: number;
  nitroActive: boolean;
  nitroTimer: number;
  score: number;
  position: number;
  curve: number;
  opponents: RaceOpponent[];
  hazards: RaceHazard[];
  pads: RacePad[];
  finished: boolean;
  won: boolean;
  nextEntityId: number;
}

export function createRaceState(params: RaceParams): RaceState {
  const lapLength = 1400;
  const opponents: RaceOpponent[] = [];
  for (let i = 0; i < params.opponents; i++) {
    const lane = -0.55 + (i / Math.max(1, params.opponents - 1)) * 1.1;
    opponents.push({
      id: i + 1,
      x: lane,
      distance: 140 + i * 95,
      baseSpeed: params.maxSpeed * (0.68 + (i % 3) * 0.08),
      targetX: lane,
      colorIndex: i,
    });
  }

  const state: RaceState = {
    params,
    speed: 0,
    playerX: 0,
    carTilt: 0,
    distance: 0,
    lapLength,
    currentLap: 1,
    trackIndex: 0,
    lives: params.lives,
    invulnTimer: 0,
    drifting: false,
    driftCharge: 0,
    nitro: 60,
    nitroActive: false,
    nitroTimer: 0,
    score: 0,
    position: params.opponents + 1,
    curve: 0,
    opponents,
    hazards: [],
    pads: [],
    finished: false,
    won: false,
    nextEntityId: 100,
  };

  seedTrackEntities(state);
  return state;
}

function seedTrackEntities(state: RaceState): void {
  state.hazards = [];
  state.pads = [];
  const totalDist = state.lapLength * state.params.laps;
  for (let d = 260; d < totalDist - 160; d += 210) {
    const id = state.nextEntityId++;
    const lane = ((id * 37) % 130) / 100 - 0.65;
    state.hazards.push({
      id,
      x: lane,
      distance: d,
      kind: id % 2 === 0 ? 'barrier' : 'oil',
    });
    if (id % 3 === 0) {
      state.pads.push({
        id: state.nextEntityId++,
        x: Math.max(-0.65, Math.min(0.65, -lane)),
        distance: d + 95,
        consumed: false,
      });
    }
  }
}

export function stepRace(state: RaceState, input: RaceInput, dt: number, pointsPerLap = 150): RaceStepEvents {
  const events: RaceStepEvents = {
    lapCompleted: false,
    trackCompleted: false,
    collided: false,
    collectedPad: false,
    nitroTriggered: false,
    driftReleasedBoost: false,
    finished: false,
    won: false,
  };
  if (state.finished) return events;

  const track = state.params.tracks[state.trackIndex] ?? state.params.tracks[0]!;
  const curveIntensity = track?.curveIntensity ?? 0.35;
  state.curve = Math.sin(state.distance * 0.0045) * curveIntensity;

  state.invulnTimer = Math.max(0, state.invulnTimer - dt);

  // Nitro activation
  if (input.nitro && !state.nitroActive && state.nitro >= 25) {
    state.nitroActive = true;
    state.nitroTimer = 1.6;
    state.nitro = Math.max(0, state.nitro - 25);
    events.nitroTriggered = true;
  }
  if (state.nitroActive) {
    state.nitroTimer -= dt;
    if (state.nitroTimer <= 0) {
      state.nitroActive = false;
    }
  }

  // Acceleration & braking
  const offRoad = Math.abs(state.playerX) > 0.82;
  const targetMax =
    (state.nitroActive ? state.params.maxSpeed + state.params.nitroPower : state.params.maxSpeed) *
    (offRoad ? 0.58 : 1);

  if (input.accelerate) {
    state.speed = Math.min(targetMax, state.speed + state.params.acceleration * (state.nitroActive ? 1.8 : 1) * dt);
  } else if (input.brake) {
    state.speed = Math.max(0, state.speed - state.params.acceleration * 1.9 * dt);
  } else {
    // Gentle coasting drag
    state.speed = Math.max(0, state.speed - state.params.acceleration * 0.42 * dt);
  }
  if (state.speed > targetMax) {
    state.speed = Math.max(targetMax, state.speed - state.params.acceleration * 1.2 * dt);
  }

  // Steering & Drift
  const steerNorm = state.params.handling / 260;
  const canDrift = input.drift && state.speed > 90;
  if (canDrift) {
    state.drifting = true;
    const steerFactor = input.steer !== 0 ? input.steer : Math.sign(state.carTilt) || 1;
    state.playerX += steerFactor * steerNorm * 1.35 * dt;
    state.driftCharge = Math.min(100, state.driftCharge + 48 * dt);
    state.nitro = Math.min(100, state.nitro + 18 * dt);
    state.carTilt = steerFactor * 0.34;
  } else {
    if (state.drifting && state.driftCharge >= 35) {
      state.speed = Math.min(state.params.maxSpeed + state.params.driftBoost, state.speed + state.params.driftBoost);
      state.score += 35;
      events.driftReleasedBoost = true;
    }
    state.drifting = false;
    state.driftCharge = 0;
    state.playerX += input.steer * steerNorm * 1.05 * dt;
    state.carTilt = input.steer * 0.16;
  }

  // Centrifugal curve pull + track boundary clamp
  if (state.speed > 40) {
    state.playerX -= state.curve * (state.speed / state.params.maxSpeed) * 0.28 * dt;
  }
  state.playerX = Math.max(-0.98, Math.min(0.98, state.playerX));

  // Distance & score progression
  const prevDist = state.distance;
  state.distance += state.speed * dt;
  state.score += Math.floor((state.distance - prevDist) * 0.08);

  // Opponent AI updates
  for (const opp of state.opponents) {
    const trackScale = 1 + state.trackIndex * 0.08;
    const targetSpeed = opp.baseSpeed * trackScale;
    opp.distance += targetSpeed * dt;
    // Gentle lane weaving
    if (Math.abs(opp.x - opp.targetX) < 0.03) {
      const seed = Math.sin(opp.distance * 0.01 + opp.id * 2.1);
      opp.targetX = Math.max(-0.68, Math.min(0.68, seed * 0.65));
    }
    opp.x += (opp.targetX - opp.x) * 1.6 * dt;

    // Collision check with player
    if (
      state.invulnTimer <= 0 &&
      Math.abs(opp.distance - state.distance) < 28 &&
      Math.abs(opp.x - state.playerX) < 0.22
    ) {
      state.lives = Math.max(0, state.lives - 1);
      state.invulnTimer = 1.25;
      state.speed *= 0.55;
      events.collided = true;
    }
  }

  // Hazard collisions
  for (const h of state.hazards) {
    if (
      state.invulnTimer <= 0 &&
      Math.abs(h.distance - state.distance) < 22 &&
      Math.abs(h.x - state.playerX) < 0.2
    ) {
      state.lives = Math.max(0, state.lives - 1);
      state.invulnTimer = 1.2;
      state.speed *= 0.5;
      events.collided = true;
      break;
    }
  }

  // Boost pad pickups
  for (const pad of state.pads) {
    if (!pad.consumed && Math.abs(pad.distance - state.distance) < 26 && Math.abs(pad.x - state.playerX) < 0.24) {
      pad.consumed = true;
      state.nitro = Math.min(100, state.nitro + 35);
      state.speed = Math.min(state.params.maxSpeed + state.params.nitroPower, state.speed + 85);
      state.score += 50;
      events.collectedPad = true;
    }
  }

  // Compute live race position
  const aheadCount = state.opponents.filter((o) => o.distance > state.distance).length;
  state.position = aheadCount + 1;

  // Check wreck
  if (state.lives <= 0) {
    state.finished = true;
    state.won = false;
    events.finished = true;
    events.won = false;
    return events;
  }

  // Check lap & track progression
  const totalTrackLength = state.lapLength * state.params.laps;
  const newLap = Math.min(state.params.laps, Math.floor(state.distance / state.lapLength) + 1);
  if (newLap > state.currentLap) {
    state.currentLap = newLap;
    state.score += pointsPerLap;
    events.lapCompleted = true;
  }

  if (state.distance >= totalTrackLength) {
    state.score += pointsPerLap + (state.opponents.length + 2 - state.position) * 75;
    if (state.trackIndex + 1 < Math.min(state.params.trackCount, state.params.tracks.length)) {
      state.trackIndex += 1;
      state.distance = 0;
      state.currentLap = 1;
      state.lives = Math.min(state.params.lives, state.lives + 1);
      for (const opp of state.opponents) {
        opp.distance = 120 + opp.id * 70;
      }
      seedTrackEntities(state);
      events.trackCompleted = true;
    } else {
      state.finished = true;
      state.won = true;
      events.finished = true;
      events.won = true;
    }
  }

  return events;
}

