import { describe, expect, it } from 'vitest';
import { AGENTS_PACKAGE_NAME } from './index.js';

describe('agents package', () => {
  it('exports package metadata', () => {
    expect(AGENTS_PACKAGE_NAME).toBe('@ai-game-factory/agents');
  });
});

