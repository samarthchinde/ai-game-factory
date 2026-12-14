import type { TestHookHandle } from './quiz.js';

export async function runMatchBot(hook: TestHookHandle): Promise<void> {
  for (let step = 0; step < 30; step++) {
    const state = await hook.getState();
    if (state.screen === 'results') return;
    await hook.solve();
    await new Promise((r) => setTimeout(r, 120));
  }
  throw new Error('Match bot did not reach results screen');
}

