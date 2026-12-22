import { describe, expect, it } from 'vitest';
import { workTypeLine } from './work-type.ts';

describe('workTypeLine', () => {
  it.each([
    [undefined, '**Work type** none · `/tolva type <work-type>` on this pull request sets one'],
    [
      {
        classification: { workType: 'bug-fix', source: 'rule' as const, reason: 'rule bug-label' },
        recipe: 'bugfix',
      },
      '**Work type** `bug-fix` (rule: rule bug-label) · `/tolva type <work-type>` on this pull request changes it',
    ],
  ])('shows %j', (typed, expected) => {
    expect(workTypeLine(typed)).toBe(expected);
  });
});
