import { describe, expect, it } from 'vitest';
import { smokeCase, smokeChecksSchema } from './smoke-checks.ts';

describe('smokeCase', () => {
  it.each([
    [{ name: 'help', run: 'cli --help' }, { run: 'cli --help' }],
    [
      { name: 'health', run: 'curl -f localhost', expect: { exit: 0, stdout: 'ok' } },
      { run: 'curl -f localhost', exit: 0, stdout: 'ok' },
    ],
    [
      { name: 'start', run: 'app', expect: { exit: 3 }, timeoutSeconds: 5 },
      { run: 'app', exit: 3, timeoutSeconds: 5 },
    ],
  ])('runs %j as %j', (check, expected) => {
    expect(smokeCase(check)).toEqual(expected);
  });
});

describe('smokeChecksSchema', () => {
  it('accepts declared checks and rejects unknown keys', () => {
    expect(smokeChecksSchema.safeParse([{ name: 'help', run: 'cli --help' }]).success).toBe(true);
    expect(smokeChecksSchema.safeParse([{ name: 'h', run: 'x', stderr: 'y' }]).success).toBe(false);
    expect(smokeChecksSchema.safeParse([{ run: 'x' }]).success).toBe(false);
  });
});
