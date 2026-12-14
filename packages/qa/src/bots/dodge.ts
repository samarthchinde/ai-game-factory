import type { TestHookHandle } from './quiz.js';

export async function runDodgeBot(hook: TestHookHandle): Promise<void> {
  await hook.solve();
  await new Promise((r) => setTimeout(r, 150));
  const state = await hook.getState();
  if (state.screen !== 'results') {
    throw new Error('Dodge bot did not reach results screen');
  }
}

