import { describe, expect, it } from 'vitest';
import { LLM_PACKAGE_NAME } from './index.js';

describe('llm package', () => {
  it('exports package metadata', () => {
    expect(LLM_PACKAGE_NAME).toBe('@ai-game-factory/llm');
  });
});

