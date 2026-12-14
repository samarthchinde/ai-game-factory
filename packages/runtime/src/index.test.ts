import { describe, expect, it } from 'vitest';
import { RUNTIME_PACKAGE_NAME } from './index.js';

describe('runtime package', () => {
  it('exports package metadata', () => {
    expect(RUNTIME_PACKAGE_NAME).toBe('@ai-game-factory/runtime');
  });
});

