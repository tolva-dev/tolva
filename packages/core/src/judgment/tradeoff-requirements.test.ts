import { describe, expect, it } from 'vitest';
import type { TradeoffDelta } from './tradeoff-deltas.ts';
import { evaluateRequirements, requirementFindings, ruleSlug } from './tradeoff-requirements.ts';
import type { Requirement } from './tradeoff-requirement-policy.ts';

function delta(id: string, base: number | null, head: number, scale = 10): TradeoffDelta {
  const normalized = base === null ? null : (base - head) / scale;
  return {
    ...{ id, aspect: 'maintainability', unit: 'u', direction: 'down', base, head, scale },
    ...{ delta: base === null ? null : head - base, weight: 'normal', normalized },
    score: normalized,
  };
}

const deltas = [
  delta('complexity/cognitive-total', 100, 104),
  delta('graph/cycles', 2, 2, 1),
  delta('knip/unused-file', 6, 2, 3),
];

describe('evaluateRequirements', () => {
  it.each([
    ['a worse indicator', [{ notWorse: 'complexity/cognitive-total' }], false, '100 → 104 u'],
    ['an unchanged indicator', [{ notWorse: 'graph/cycles' }], true, 'unchanged at 2 u'],
    ['a worsening within slack', [{ notWorse: 'complexity', slack: 0.5 }], true, 'slack 0.5'],
    ['an unmeasured indicator', [{ notWorse: 'duplicates/block' }], null, 'not measured'],
    ['an improved indicator', [{ improves: 'knip/unused-file' }], true, '6 → 2 u'],
    ['an indicator that did not improve', [{ improves: 'graph/cycles' }], false, 'unchanged'],
  ] as const)('judges %s', (_, specs, met, reason) => {
    const required = specs.map((spec) => ({ workType: 'refactor', ...spec })) as Requirement[];
    const [outcome] = evaluateRequirements(required, { deltas, workType: 'refactor' });
    expect(outcome?.met).toBe(met);
    expect(outcome?.reason).toContain(reason);
  });

  it('reads `rule` as the indicator of the Improve rule the branch names', () => {
    const outcomes = evaluateRequirements(undefined, {
      ...{ deltas, workType: 'signal-fix', rule: ruleSlug('knip/unused-file') },
    });
    expect(outcomes).toMatchObject([
      { requirement: 2, check: 'improves', indicator: 'knip/unused-file', met: true },
    ]);
  });

  it('cannot tell `rule` without an Improve rule', () => {
    const [outcome] = evaluateRequirements(undefined, { deltas, workType: 'signal-fix' });
    expect(outcome).toMatchObject({ met: null, reason: 'no Improve rule named' });
  });

  it('holds the built-in requirements only for their work types, and none when the policy says []', () => {
    expect(evaluateRequirements(undefined, { deltas, workType: 'bug-fix' })).toEqual([]);
    expect(evaluateRequirements(undefined, { deltas })).toEqual([]);
    expect(evaluateRequirements([], { deltas, workType: 'refactor' })).toEqual([]);
    expect(
      evaluateRequirements(undefined, { deltas, workType: 'refactor' }).map((each) => each.met),
    ).toEqual([false, true]);
  });
});

describe('requirementFindings', () => {
  it('raises one finding per unmet indicator, fingerprinted without the head', () => {
    const outcomes = evaluateRequirements(undefined, { deltas, workType: 'refactor' });
    const [finding, ...rest] = requirementFindings(outcomes);
    expect(rest).toEqual([]);
    expect(finding).toMatchObject({
      ...{ check: 'tradeoff', kind: 'tradeoff/requirement-unmet', severity: 'medium' },
      subject: 'complexity/cognitive-total',
      message: expect.stringContaining('A refactor must not worsen `complexity/cognitive-total`'),
    });
    const missed = requirementFindings(
      evaluateRequirements([{ workType: 'signal-fix', improves: 'graph/cycles' }], {
        ...{ deltas, workType: 'signal-fix' },
      }),
    );
    expect(missed).toMatchObject([{ kind: 'tradeoff/no-effect', subject: 'graph/cycles' }]);
    const later = [delta('complexity/cognitive-total', 90, 120)];
    const [again] = requirementFindings(
      evaluateRequirements(undefined, { deltas: later, workType: 'refactor' }),
    );
    expect(again?.fingerprint).toBe(finding?.fingerprint);
  });
});
