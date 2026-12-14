import { describe, expect, it } from 'vitest';
import { getApiBaseUrl } from './api.js';

describe('web api client', () => {
  it('returns default API base URL', () => {
    expect(getApiBaseUrl()).toBe('http://localhost:8787');
  });
});

