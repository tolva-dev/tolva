import { describe, expect, it } from 'vitest';
import { acceptedDifferences, differenceIdeas } from './difference-ideas.ts';
import { differenceFingerprint, type DifferentialResult } from './differential-findings.ts';
import type { Judged } from './verdicts.ts';

const changed: DifferentialResult = {
  name: 'upper',
  run: 'sh upper.sh {input}',
  input: 'fixtures/a.txt',
  status: 'changed',
  summary: 'stdout differs',
  diff: ['@@ line 1 @@', '- ABC', '+ abc'],
  outputs: { base: 'exit 0\nABC', head: 'exit 0\n```abc' },
};
const same: DifferentialResult = { ...changed, input: 'fixtures/b.txt', status: 'same', diff: [] };

const finding = (result: DifferentialResult, because?: string): Judged => ({
  check: 'runtime',
  kind: 'runtime/behavior-changed',
  severity: 'medium',
  subject: 'upper',
  message: 'm',
  fingerprint: differenceFingerprint(result),
  effect: 'inform',
  ...(because && { because }),
});

describe('acceptedDifferences', () => {
  it.each([
    ['accepted by a person', [finding(changed, 'accepted by owner')], [changed]],
    ['informed by default', [finding(changed)], []],
    ['lowered by a trade-off', [finding(changed, 'decide → inform by a trade-off')], []],
    ['not found', [], []],
  ])('keeps a change %s', (_, findings, expected) => {
    expect(acceptedDifferences([changed, same], findings)).toEqual(expected);
  });
});

describe('differenceIdeas', () => {
  const [idea] = differenceIdeas([changed, same], { kind: 'accepted', pull: 5 });

  it('files one idea per changed result', () => {
    expect(differenceIdeas([changed, same], { kind: 'guard', rule: 'complexity' })).toHaveLength(1);
    expect(idea?.title).toBe('Explain the behavior change of upper on fixtures/a.txt');
  });

  it('carries the input, both outputs, and the diff as fenced data', () => {
    expect(idea?.body).toContain('#5 was accepted with it');
    expect(idea?.body).toContain('- Input: `fixtures/a.txt`');
    expect(idea?.body).toContain('### Base\n\n```text\nexit 0\nABC\n```');
    expect(idea?.body).toContain('### Head\n\n````text\nexit 0\n```abc\n````');
    expect(idea?.body).toContain('### Diff\n\n```diff\n@@ line 1 @@\n- ABC\n+ abc\n```');
  });

  it('names the same difference with the same fingerprint, and another with another', () => {
    const [again] = differenceIdeas([changed], { kind: 'guard', rule: 'complexity' });
    const [other] = differenceIdeas([{ ...changed, diff: ['+ x'] }], { kind: 'accepted', pull: 5 });
    expect(again?.fingerprint).toBe(idea?.fingerprint);
    expect(other?.fingerprint).not.toBe(idea?.fingerprint);
  });

  it('describes Improve refusing a fix', () => {
    const [refused] = differenceIdeas([changed], { kind: 'guard', rule: 'complexity' });
    expect(refused?.body).toContain("Improve's behavior guard refused a `complexity` fix over it");
  });
});
