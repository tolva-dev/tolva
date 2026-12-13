import { describe, expect, it } from 'vitest';
import { reviseMarker } from '@tolva/core';
import type { Gate } from '@tolva/forge';
import { rejectedBy, repairableFailures, reviseAttempts, reviseFirst } from './rejection.ts';

const verify = (conclusion: Gate['conclusion'], note: string): Gate => ({
  name: 'tolva/verify',
  conclusion,
  description: note,
});

describe('rejectedBy', () => {
  it.each([
    [
      'improve',
      [verify('failure', 'tolva: reject: `a` before 1 u, after 1 u')],
      '`a` before 1 u, after 1 u',
    ],
    ['build', [verify('failure', 'tolva: reject')], ''],
    ['human', [verify('failure', 'tolva: reject')], undefined],
    ['improve', [verify('failure', 'tolva: fail')], undefined],
    ['improve', [verify('pending', 'tolva: reject')], undefined],
    ['improve', [], undefined],
  ])('reads a %s change with %j as %j', (origin, checks, reason) => {
    expect(rejectedBy(checks, origin)).toBe(reason);
  });
});

describe('Revise’s one try', () => {
  it('counts only checks besides tolva’s verdicts as repairable', () => {
    const checks: Gate[] = [
      verify('failure', 'tolva: reject'),
      { name: 'tolva/review', conclusion: 'failure' },
      { name: 'build', conclusion: 'failure' },
      { name: 'lint', conclusion: 'success' },
    ];
    expect(repairableFailures(checks)).toEqual(['build']);
  });

  it('counts Revise’s attempts from its markers', () => {
    expect(reviseAttempts(['hello', `fixed ${reviseMarker('h1')}`])).toBe(1);
  });

  it.each([
    [['build'], 0, true],
    [['build'], 1, false],
    [[], 0, false],
  ])('with %j failing after %i attempts, tries first: %s', (failing, attempts, expected) => {
    expect(reviseFirst(failing, attempts)).toBe(expected);
  });
});
