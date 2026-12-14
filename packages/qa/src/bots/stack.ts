import type { TestHookHandle } from './quiz.js';

export async function runStackBot(hook: TestHookHandle): Promise<void> {
  for (let i = 0; i < 30; i++) {
    const state = await hook.getState();
    if (state.screen === 'results') return;
    await hook.solve();
    await new Promise((r) => setTimeout(r, 80));
  }
  throw new Error('Stack bot did not reach results screen');
}

