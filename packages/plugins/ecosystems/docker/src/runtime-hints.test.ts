import { describe, expect, it } from 'vitest';
import { healthcheckOf } from './runtime-hints.ts';

describe('healthcheckOf', () => {
  it.each([
    [
      'HEALTHCHECK CMD curl -f http://localhost:3000/health || exit 1',
      'curl -f http://localhost:3000/health',
    ],
    [
      'HEALTHCHECK --interval=5s \\\n  CMD wget -qO- http://127.0.0.1/ok',
      'wget -qO- http://127.0.0.1/ok',
    ],
    [
      'HEALTHCHECK CMD ["CMD", "curl", "-f", "http://localhost/health"]',
      'curl -f http://localhost/health',
    ],
    [
      'HEALTHCHECK CMD ["CMD-SHELL", "curl -f http://localhost/up || exit 1"]',
      'curl -f http://localhost/up',
    ],
    ['HEALTHCHECK CMD curl -f http://db.internal/health', undefined],
    ['HEALTHCHECK NONE', undefined],
    ['HEALTHCHECK CMD ["CMD", 1]', undefined],
    ['FROM node', undefined],
  ])('%s', (dockerfile, expected) => {
    expect(healthcheckOf(`FROM node:24\n${dockerfile}\n`)).toBe(expected);
  });
});
