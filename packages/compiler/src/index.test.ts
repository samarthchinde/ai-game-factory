import { describe, expect, it } from 'vitest';
import { COMPILER_PACKAGE_NAME } from './index.js';

describe('compiler package', () => {
  it('exports package metadata', () => {
    expect(COMPILER_PACKAGE_NAME).toBe('@ai-game-factory/compiler');
  });
});

