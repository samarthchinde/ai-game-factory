import {
  getTemplateById,
  type DodgeSpec,
  type DrawSpec,
  type GuessSpec,
  type MatchSpec,
  type QuizSpec,
  type RaceSpec,
  type StackSpec,
} from '@ai-game-factory/gdl';
import { describe, expect, it, vi } from 'vitest';
import {
  addDrawStroke,
  advanceGuessItem,
  advanceQuizQuestion,
  answerQuizQuestion,
  applyTiledMapToPlatformerState,
  calculateScore,
  clearDrawStrokes,
  clearMismatchedSelection,
  createDodgeState,
  createDrawState,
  createGuessState,
  createMatchState,
  createPlatformerState,
  createQuizState,
  createRaceState,
  createStackState,
  dropStackBlock,
  EventBus,
  finishCurrentDrawPrompt,
  GameStorage,
  getUiString,
  InputBus,
  MemoryStorage,
  moveDodgePlayer,
  resolveLocalizedText,
  revealNextClue,
  selectMatchCard,
  spawnDodgeItem,
  stepDodgeState,
  stepPlatformer,
  stepRace,
  stepStackMover,
  submitGuessOption,
  tickQuizTimer,
  undoDrawStroke,
} from './index.js';

describe('@ai-game-factory/runtime pure core', () => {
  it('emits events in order and delivers via postMessage and sendBeacon', () => {
    const posted: unknown[] = [];
    const beacons: Array<{ url: string; data: string }> = [];

    const bus = new EventBus({
      gameId: 'quiz-test',
      versionId: 'v1',
      analyticsUrl: 'http://localhost:8787/api/events',
      sendBeacon: (url, data) => {
        beacons.push({ url, data });
        return true;
      },
      postMessage: (msg) => {
        posted.push(msg);
      },
    });

    bus.emit('game_started', { mechanic: 'quiz' });
    bus.emit('level_started', { level: 1 });
    bus.emit('level_completed', { level: 1, correct: true });
    bus.emit('game_finished', { score: 120 });

    const names = bus.getHistory().map((e) => e.name);
    expect(names).toEqual(['game_started', 'level_started', 'level_completed', 'game_finished']);
    expect(posted).toHaveLength(4);
    expect(beacons).toHaveLength(1);
    const parsedBeacon = JSON.parse(beacons[0]!.data) as { events: Array<{ name: string }> };
    expect(parsedBeacon.events).toHaveLength(4);
  });

  it('maps pointer and keyboard inputs to tap, move, and action events', () => {
    const input = new InputBus();
    const received: string[] = [];
    const unsub = input.subscribe((e) => received.push(`${e.type}:${e.dx ?? 0},${e.dy ?? 0}`));

    input.mapPointerTap(10, 20);
    input.mapPointerMove(15, 25, 5, 5);
    input.mapKeyboardKey('ArrowLeft');
    input.mapKeyboardKey(' ');
    expect(input.mapKeyboardKey('Escape')).toBeNull();
    unsub();

    expect(received).toEqual(['tap:0,0', 'move:5,5', 'move:-1,0', 'action:0,0']);
  });

  it('falls back to MemoryStorage when localStorage is unavailable and namespaces keys', () => {
    const mem = new MemoryStorage();
    const storage = new GameStorage('my-game', mem);

    expect(storage.getBestScore()).toBe(0);
    expect(storage.setBestScore(150)).toBe(150);
    expect(storage.setBestScore(90)).toBe(150);
    expect(mem.getItem('gf:my-game:bestScore')).toBe('150');

    storage.setLocale('hi');
    expect(storage.getLocale()).toBe('hi');

    expect(storage.isMuted()).toBe(false);
    storage.setMuted(true);
    expect(storage.isMuted()).toBe(true);
  });

  it('resolves i18n UI strings (with spec overrides) and localized content', () => {
    const overrides = { hi: { start: 'चलो खेलें' } };
    expect(getUiString('start', 'en', overrides)).toBe('Start Game');
    expect(getUiString('start', 'hi', overrides)).toBe('चलो खेलें');
    expect(getUiString('paused', 'hi', overrides)).toBe('रुका हुआ');

    expect(resolveLocalizedText({ en: 'Hello', hi: 'नमस्ते' }, 'hi')).toBe('नमस्ते');
    expect(resolveLocalizedText({ en: 'Only English' }, 'hi')).toBe('Only English');
  });

  it('calculates scoring and runs quiz state machine through completion', () => {
    const score1 = calculateScore({
      scoring: { pointsPerCorrect: 100, timeBonus: 20, streakBonus: 25 },
      correct: true,
      remainingRatio: 0.5,
      currentStreak: 1,
    });
    expect(score1).toEqual({ pointsEarned: 135, nextStreak: 2 });

    const tpl = getTemplateById('quiz');
    expect(tpl).not.toBeNull();
    const spec = tpl!.spec as QuizSpec;
    spec.mechanic.params.shuffle = false;

    let state = createQuizState(spec);
    expect(state.phase).toBe('question');

    // Answer first question correctly
    state = answerQuizQuestion(state, spec, spec.content.questions[0]!.answerIndex);
    expect(state.phase).toBe('feedback');
    expect(state.lastResult?.correct).toBe(true);
    expect(state.score).toBeGreaterThan(0);

    // Advance and let second question time out
    state = advanceQuizQuestion(state);
    expect(state.currentIndex).toBe(1);
    state = tickQuizTimer(state, spec.mechanic.params.secondsPerQuestion + 1);
    expect(state.phase).toBe('feedback');
    expect(state.lastResult?.timedOut).toBe(true);
    expect(state.streak).toBe(0);

    // Finish remaining questions
    const spy = vi.fn();
    spy(state.questions.length);
    for (let i = 1; i < state.questions.length; i++) {
      state = advanceQuizQuestion(state);
      if (state.phase === 'question') {
        state = answerQuizQuestion(state, spec, state.questions[state.currentIndex]!.answerIndex);
      }
    }
    state = advanceQuizQuestion(state);
    expect(state.phase).toBe('finished');
  });

  it('runs guess state machine with progressive clues, points decay, and completion', () => {
    const tpl = getTemplateById('guess')!;
    const spec = tpl.spec as GuessSpec;
    let state = createGuessState(spec);
    expect(state.revealedClues).toBe(1);

    state = revealNextClue(state);
    expect(state.revealedClues).toBe(2);

    const item0 = state.items[0]!;
    const ansText = resolveLocalizedText(item0.answer, 'en').toLowerCase();
    const ansIdx = item0.options.findIndex((o) => resolveLocalizedText(o, 'en').toLowerCase() === ansText);
    state = submitGuessOption(state, spec, ansIdx, 'en');
    expect(state.phase).toBe('feedback');
    expect(state.lastCorrect).toBe(true);
    expect(state.score).toBeLessThan(spec.scoring.pointsPerCorrect);

    state = advanceGuessItem(state);
    expect(state.currentIndex).toBe(1);
    expect(state.phase).toBe('playing');
  });

  it('runs match state machine for memory and pairs modes', () => {
    const tpl = getTemplateById('match')!;
    const spec = tpl.spec as MatchSpec;
    let state = createMatchState(spec, 'en', false);
    expect(state.cards).toHaveLength(spec.content.pairs.length * 2);

    // Mismatch first two from different pairs
    const c0 = state.cards[0]!;
    const c2 = state.cards[2]!;
    state = selectMatchCard(state, spec, c0.uid).state;
    const mismatchRes = selectMatchCard(state, spec, c2.uid);
    expect(mismatchRes.mismatchNow).toBe(true);
    state = clearMismatchedSelection(mismatchRes.state);
    expect(state.selectedUids).toEqual([]);

    // Match all pairs
    for (let p = 0; p < spec.content.pairs.length; p++) {
      const pairCards = state.cards.filter((c) => c.pairIndex === p);
      state = selectMatchCard(state, spec, pairCards[0]!.uid).state;
      state = selectMatchCard(state, spec, pairCards[1]!.uid).state;
    }
    expect(state.finished).toBe(true);
    expect(state.matchedPairs).toBe(spec.content.pairs.length);
  });

  it('runs dodge, stack, and draw pure state machines', () => {
    // Dodge
    const dodgeSpec = getTemplateById('dodge')!.spec as DodgeSpec;
    let dState = createDodgeState(dodgeSpec);
    dState = moveDodgePlayer(dState, 120);
    dState = spawnDodgeItem(dState, dodgeSpec, 120, false);
    const dStep = stepDodgeState(dState, dodgeSpec, 2.5, 560, 640);
    expect(dStep.state.elapsedSeconds).toBeCloseTo(2.5);

    // Stack
    const stackSpec = getTemplateById('stack')!.spec as StackSpec;
    let sState = createStackState(stackSpec, 360);
    sState = stepStackMover(sState, 0.1, 360);
    sState = { ...sState, movingX: sState.tower[0]!.x };
    const dropPerfect = dropStackBlock(sState, stackSpec);
    expect(dropPerfect.perfect).toBe(true);
    expect(dropPerfect.state.level).toBe(2);

    // Draw
    const drawSpec = getTemplateById('draw')!.spec as DrawSpec;
    let drState = createDrawState(drawSpec);
    drState = addDrawStroke(drState, { color: '#0f172a', size: 4, points: [{ x: 10, y: 10 }, { x: 20, y: 20 }] });
    expect(drState.currentStrokes).toHaveLength(1);
    drState = undoDrawStroke(drState);
    expect(drState.currentStrokes).toHaveLength(0);
    drState = clearDrawStrokes(drState);
    drState = finishCurrentDrawPrompt(drState, 'Rocket');
    expect(drState.currentIndex).toBe(1);

    // Race
    const raceSpec = getTemplateById('arcade-racing')!.spec as RaceSpec;
    const rState = createRaceState(raceSpec.mechanic.params);
    expect(rState.opponents.length).toBeGreaterThanOrEqual(1);
    for (let i = 0; i < 30; i++) {
      stepRace(rState, { accelerate: true, brake: false, steer: 1, drift: i > 10, nitro: i === 25 }, 0.05);
    }
    expect(rState.speed).toBeGreaterThan(100);
    expect(rState.distance).toBeGreaterThan(10);
    expect(rState.playerX).not.toBe(0);
  });

  it('runs 2D platformer coin collection, enemy stomp combat, moving platforms, and spike obstacles', () => {
    const pState = createPlatformerState({
      playerColor: '#22c55e',
      enemyColor: '#ef4444',
      platformColor: '#334155',
      gravity: 760,
      jumpForce: 390,
      moveSpeed: 220,
      lives: 3,
      levels: 3,
      coinsPerLevel: 6,
      enemiesPerLevel: 2,
      spikesPerLevel: 2,
      movingPlatforms: true,
    });

    // Moving platform moves on step
    const movingPlat = pState.platforms.find((p) => typeof p.vx === 'number');
    expect(movingPlat).toBeDefined();
    const startPlatX = movingPlat!.x;
    stepPlatformer(pState, { move: 0, jump: false }, 0.1);
    expect(movingPlat!.x).not.toBe(startPlatX);

    // Coin collection
    pState.playerX = pState.coins[0]!.x;
    pState.playerY = pState.coins[0]!.y;
    const coinEv = stepPlatformer(pState, { move: 0, jump: false }, 0.016);
    expect(coinEv.collectedCoin).toBe(true);
    expect(pState.score).toBeGreaterThanOrEqual(50);

    // Enemy stomp combat
    const enemy = pState.enemies[0]!;
    pState.playerX = enemy.x;
    pState.playerY = enemy.y - 14;
    pState.vy = 120;
    const stompEv = stepPlatformer(pState, { move: 0, jump: false }, 0.016);
    expect(stompEv.stompedEnemy).toBe(true);
    expect(enemy.alive).toBe(false);

    // Spike obstacle damage
    expect(pState.spikes.length).toBe(2);
    const livesBeforeSpike = pState.lives;
    pState.invulnTimer = 0;
    pState.vy = 0;
    pState.playerX = pState.spikes[0]!.x;
    pState.playerY = pState.spikes[0]!.y;
    const spikeEv = stepPlatformer(pState, { move: 0, jump: false }, 0.016);
    expect(spikeEv.hurt).toBe(true);
    expect(pState.lives).toBe(livesBeforeSpike - 1);
  });

  it('applies Tiled .tmj tile layers, collisions, and object spawns to platformer state', () => {
    const pState = createPlatformerState({
      playerColor: '#38bdf8',
      enemyColor: '#ef4444',
      platformColor: '#334155',
      gravity: 900,
      jumpForce: 390,
      moveSpeed: 220,
      lives: 3,
      levels: 2,
      coinsPerLevel: 4,
      enemiesPerLevel: 1,
      spikesPerLevel: 1,
      movingPlatforms: false,
    });
    const res = applyTiledMapToPlatformerState(
      pState,
      {
        width: 5,
        height: 4,
        tilewidth: 32,
        tileheight: 32,
        layers: [
          {
            name: 'Decor',
            type: 'tilelayer',
            data: [0, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
          },
          {
            name: 'GroundCollision',
            type: 'tilelayer',
            properties: [{ name: 'collision', value: true }],
            data: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 0, 0, 1, 1, 1, 1, 1],
          },
          {
            name: 'Entities',
            type: 'objectgroup',
            objects: [
              { name: 'player_spawn', x: 16, y: 80 },
              { name: 'goal', x: 144, y: 80 },
              { name: 'coin', x: 48, y: 48 },
              { name: 'enemy', x: 96, y: 80 },
            ],
          },
        ],
      },
      800,
      450,
    );
    expect(res.applied).toBe(true);
    expect(res.tiles.length).toBeGreaterThanOrEqual(8);
    expect(pState.platforms).toHaveLength(2);
    expect(pState.coins).toHaveLength(1);
    expect(pState.enemies).toHaveLength(1);
    expect(pState.playerX).toBe(80);
  });
});
