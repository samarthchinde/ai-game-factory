import { describe, expect, it } from 'vitest';
import { GDL_PACKAGE_NAME, GDL_SPEC_VERSION } from './index.js';

describe('gdl package', () => {
  it('exports package metadata', () => {
    expect(GDL_PACKAGE_NAME).toBe('@ai-game-factory/gdl');
    expect(GDL_SPEC_VERSION).toBe('1.0.0');
  });
});

