import { describe, expect, it } from 'vitest';
import { ADAPTERS_PACKAGE_NAME } from './index.js';

describe('adapters package', () => {
  it('exports package metadata', () => {
    expect(ADAPTERS_PACKAGE_NAME).toBe('@ai-game-factory/adapters');
  });
});

