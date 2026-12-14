import { describe, expect, it } from 'vitest';
import { QA_PACKAGE_NAME } from './index.js';

describe('qa package', () => {
  it('exports package metadata', () => {
    expect(QA_PACKAGE_NAME).toBe('@ai-game-factory/qa');
  });
});

