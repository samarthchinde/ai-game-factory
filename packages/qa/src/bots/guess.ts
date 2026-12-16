import type { TestHookHandle } from './quiz.js';

export async function runGuessBot(hook: TestHookHandle): Promise<void> {
  for (let step = 0; step < 40; step++) {
    const state = await hook.getState();
    if (state.screen === 'results') return;
    await hook.solve();
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error('Guess bot did not reach results screen');
}

