export interface TestHookHandle {
  getState(): Promise<Record<string, unknown>>;
  act(name: string, arg?: unknown): Promise<void>;
  solve(): Promise<void>;
}

export async function runQuizBot(hook: TestHookHandle): Promise<void> {
  for (let step = 0; step < 50; step++) {
    const state = await hook.getState();
    if (state.screen === 'results') {
      return;
    }
    await hook.solve();
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error('Quiz bot did not reach results screen within 50 steps');
}

