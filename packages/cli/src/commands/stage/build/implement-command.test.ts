import { describe, expect, it } from 'vitest';
import { describeImplementation } from './implement-command.ts';
import type { ImplementRound } from './implement-run.ts';

const round: ImplementRound = { issue: 7, idea: 3, key: 'step-1', outcome: 'planned' };

describe('describeImplementation', () => {
  it.each<[string, Partial<ImplementRound>, string]>([
    ['the bare round', {}, 'planned #7 (3/step-1)'],
    ['the pull it opened', { outcome: 'opened', pull: 12 }, 'opened #7 (3/step-1) pull #12'],
    [
      'why it stopped',
      { outcome: 'blocked', reason: 'tests fail' },
      'blocked #7 (3/step-1): tests fail',
    ],
    [
      'both pull and reason',
      { outcome: 'failed', pull: 12, reason: 'checks red' },
      'failed #7 (3/step-1) pull #12: checks red',
    ],
  ])('shows %s', (_name, overrides, line) => {
    expect(describeImplementation({ ...round, ...overrides })).toBe(line);
  });
});
