import { describe, expect, it } from 'vitest';
import { decidedTitle, decisionsOf } from './decision-note.ts';
import type { Judged } from './verdicts.ts';

const judged = (kind: string, effect: Judged['effect'], message: string): Judged => ({
  ...{ check: kind.split('/')[0] ?? '', kind, severity: 'medium', subject: kind, message },
  ...{ fingerprint: kind, effect },
});

describe('decidedTitle', () => {
  it('names each deciding finding by kind and message, and nothing else', () => {
    const findings = [
      judged('transition/over-budget', 'decide', '491 changed lines exceed the budget of 300'),
      judged('signals/new', 'inform', 'one new'),
      judged('review/unavailable', 'decide', 'the reviewer\nwas rate limited'),
    ];
    expect(decidedTitle(findings)).toBe(
      'tolva: needs a decision: transition/over-budget: 491 changed lines exceed the budget of 300; review/unavailable: the reviewer was rate limited',
    );
  });

  it('is the plain title without a deciding finding', () => {
    expect(decidedTitle([])).toBe('tolva: needs a decision');
  });
});

describe('decisionsOf', () => {
  it.each([
    [
      'tolva: needs a decision: transition/over-budget: 491 changed lines exceed the budget of 300',
      [{ kind: 'transition/over-budget', message: '491 changed lines exceed the budget of 300' }],
    ],
    ['tolva: needs a decision', []],
    ['tolva: pass', []],
    [undefined, []],
  ])('reads %s', (note, expected) => {
    expect(decisionsOf(note)).toEqual(expected);
  });
});
