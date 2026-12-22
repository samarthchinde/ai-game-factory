interface GameTestHook {
  getState(): Promise<Record<string, unknown>>;
  act(name: string, arg?: unknown): Promise<void>;
  solve(): Promise<void>;
}

export async function runRaceBot(hook: GameTestHook): Promise<void> {
  const initial = await hook.getState();
  if (initial.mechanic !== 'race') {
    throw new Error(`Expected race mechanic, got ${String(initial.mechanic)}`);
  }
  const opponentsCount = Number(initial.opponentsCount ?? 0);
  if (opponentsCount < 1) {
    throw new Error('Race mechanic missing opponent vehicles');
  }

  const startX = Number(initial.playerX ?? 0);
  await hook.act('accelerate', true);
  await new Promise((r) => setTimeout(r, 550));
  const afterAccel = await hook.getState();
  if (Number(afterAccel.speed ?? 0) <= 90) {
    throw new Error(`Race acceleration insufficient (speed=${String(afterAccel.speed)})`);
  }

  await hook.act('steer', -1);
  await hook.act('drift', true);
  await new Promise((r) => setTimeout(r, 150));
  const afterSteer = await hook.getState();
  if (Number(afterSteer.playerX ?? 0) === startX) {
    throw new Error('Race steering did not move vehicle');
  }
  if (afterSteer.drifting !== true) {
    throw new Error('Race drift mechanic did not activate');
  }

  await hook.act('drift', false);
  await hook.act('nitro', true);
  await hook.solve();

  const endState = await hook.getState();
  if (endState.screen !== 'results' && endState.finished !== true) {
    throw new Error('Race bot did not reach results screen');
  }
}

