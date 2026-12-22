import { describe, expect, it } from 'vitest';
import { effectOf, judge, type Finding } from './verdicts.ts';

const noEffect: Finding = {
  ...{
    check: 'tradeoff',
    kind: 'tradeoff/no-effect',
    severity: 'medium',
    subject: 'coverage/lines',
  },
  ...{
    message: 'A signal-fix must improve `coverage/lines`: unchanged at 99.2 %',
    fingerprint: 'n1',
  },
};
const blocking: Finding = { ...noEffect, kind: 'ci/failed', fingerprint: 'c1' };
const improve = { origin: 'improve', areas: [] };
const human = { origin: 'human', areas: [] };

describe('a change that does not do what it claims', () => {
  it.each([
    ['improve', 'reject'],
    ['build', 'decide'],
    ['human', 'decide'],
  ] as const)('gives no-effect findings of %s changes the effect %s', (origin, effect) => {
    expect(effectOf(noEffect, [], { origin, areas: [] })).toBe(effect);
  });

  it('rejects tolva’s own change over any block, and leaves a person’s to a decision', () => {
    expect(judge([blocking, noEffect], { context: improve, head: 'h' }).verdict).toBe('reject');
    expect(judge([noEffect], { context: human, head: 'h' }).verdict).toBe('needs-decision');
  });

  it('never offsets a reject, while a person can still accept it on the head', () => {
    const offsets = [
      { match: { kind: 'tradeoff/no-effect' }, effect: 'inform' as const, because: 'x' },
    ];
    expect(judge([noEffect], { context: improve, head: 'h', offsets }).verdict).toBe('reject');
    const overrides = [{ head: 'h', action: 'accept' as const, by: 'owner' }];
    expect(judge([noEffect], { context: improve, head: 'h', overrides }).verdict).toBe('pass');
  });

  it('caps a model finding without evidence at a decision, even when a rule rejects it', () => {
    const rules = [{ match: { kind: 'review/finding' }, effect: 'reject' as const }];
    const model: Finding = { ...noEffect, kind: 'review/finding', source: 'model' };
    const [judged] = judge([model], { rules, context: improve, head: 'h' }).findings;
    expect(judged).toMatchObject({ effect: 'decide', because: 'no evidence to reject on' });
  });
});
