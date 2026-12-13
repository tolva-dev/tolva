import { describe, expect, it } from 'vitest';
import type { TradeoffDelta } from './tradeoff-deltas.ts';
import { rejectNote, rejectedTitle, rejectionOf } from './rejection.ts';
import type { Judged } from './verdicts.ts';

const judged = (subject: string, effect: Judged['effect'], message = 'm'): Judged => ({
  ...{ check: 'tradeoff', kind: 'tradeoff/no-effect', severity: 'medium', subject, message },
  ...{ fingerprint: subject, effect },
});
const coverage = {
  ...{ id: 'coverage/lines', aspect: 'maintainability', unit: '%', direction: 'up', base: 99.2 },
  ...{ head: 99.2, scale: 1, delta: 0, weight: 'normal', normalized: 0, score: 0 },
} as TradeoffDelta;

describe('rejectNote', () => {
  it('shows each rejecting indicator before and after, else the finding, and nothing else', () => {
    const findings = [
      judged('coverage/lines', 'reject'),
      judged('unused/file', 'reject', 'all 2 claimed signals remain'),
      judged('graph/cycles', 'decide'),
    ];
    expect(rejectNote(findings, [coverage])).toBe(
      '`coverage/lines` before 99.2 %, after 99.2 %; all 2 claimed signals remain',
    );
  });
});

describe('rejectionOf', () => {
  it.each([
    [rejectedTitle('`a` before 1 u, after 1 u'), '`a` before 1 u, after 1 u'],
    [rejectedTitle(''), ''],
    ['tolva: fail', undefined],
    [undefined, undefined],
  ])('reads %s as %s', (note, reason) => {
    expect(rejectionOf(note)).toBe(reason);
  });
});
