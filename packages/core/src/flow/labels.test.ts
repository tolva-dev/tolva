import { describe, expect, it } from 'vitest';
import { definitionsOf, progressChange, progressOn } from './labels.ts';

describe('progress labels', () => {
  it.each([
    ['adds the wanted label', ['bug'], 'tolva:queued', [], { add: ['tolva:queued'], remove: [] }],
    [
      'swaps the previous one',
      ['tolva:queued'],
      'tolva:updating',
      [],
      { add: ['tolva:updating'], remove: ['tolva:queued'] },
    ],
    [
      'removes every other one',
      ['tolva:queued', 'tolva:merging'],
      'tolva:merging',
      [],
      { add: [], remove: ['tolva:queued'] },
    ],
    [
      'removes all when none is wanted',
      ['tolva:merging', 'bug'],
      undefined,
      [],
      { add: [], remove: ['tolva:merging'] },
    ],
    [
      'adds extra labels',
      ['tolva:updating'],
      undefined,
      ['tolva:needs-human'],
      { add: ['tolva:needs-human'], remove: ['tolva:updating'] },
    ],
    ['changes nothing when already so', ['tolva:queued'], 'tolva:queued', [], undefined],
    ['changes nothing without labels', ['bug'], undefined, [], undefined],
  ] as const)('%s', (_name, labels, want, extra, expected) => {
    expect(progressChange(labels, want, extra)).toEqual(expected);
  });

  it('reads the progress label on a pull request', () => {
    expect(progressOn(['bug', 'tolva:updating'])).toBe('tolva:updating');
    expect(progressOn(['bug'])).toBeUndefined();
  });

  it('defines only the labels it knows', () => {
    expect(definitionsOf(['tolva:queued', 'bug']).map((each) => each.name)).toEqual([
      'tolva:queued',
    ]);
  });
});
