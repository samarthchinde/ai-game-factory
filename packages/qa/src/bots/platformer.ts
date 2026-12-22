import type { TestHookHandle } from './quiz.js';

export async function runPlatformerBot(hook: TestHookHandle): Promise<void> {
  const before = await hook.getState();
  const startX = Number(before.playerX ?? 0);

  // Move right & jump
  await hook.act('move', 1);
  await new Promise((r) => setTimeout(r, 140));
  await hook.act('jump', true);
  await new Promise((r) => setTimeout(r, 120));
  await hook.act('jump', false);
  await hook.act('move', 0);

  const moved = await hook.getState();
  if (Number(moved.playerX ?? 0) <= startX) {
    throw new Error(`Platformer player did not move right (before=${startX}, after=${String(moved.playerX)})`);
  }

  // Verify pause and resume
  await hook.act('pause');
  await new Promise((r) => setTimeout(r, 60));
  const paused = await hook.getState();
  if (paused.paused !== true) {
    throw new Error('Platformer pause did not set paused=true');
  }
  await hook.act('resume');
  await new Promise((r) => setTimeout(r, 60));
  const resumed = await hook.getState();
  if (resumed.paused !== false) {
    throw new Error('Platformer resume did not clear paused=false');
  }

  await hook.solve();
  await new Promise((r) => setTimeout(r, 180));
  const end = await hook.getState();
  if (end.screen !== 'results') {
    throw new Error(`Expected results screen after platformer solve, got ${String(end.screen)}`);
  }
}
