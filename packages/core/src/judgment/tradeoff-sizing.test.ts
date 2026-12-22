import { describe, expect, it } from 'vitest';
import { growthOf, isSizeLike } from './tradeoff-sizing.ts';
import { run, type Spec } from './tradeoff.fixtures.ts';

const sized = (id: string, unit: string, base: number, head: number): Spec => ({
  ...{ id, unit, base, head, informational: true, kind: 'size' },
});

/** A new web UI of 2.5k lines, everything growing at the base's density (as on #408). */
const featureAtDensity = (cyclomatic = 8500): Spec[] => [
  sized('metrics/code-lines', 'lines', 40_000, 42_500),
  sized('metrics/files', 'files', 400, 425),
  sized('metrics/churn-files', 'files', 320, 340),
  sized('complexity/cyclomatic-total', 'cyclomatic', 8000, cyclomatic),
  sized('complexity/cognitive-total', 'cognitive', 6000, 6375),
  sized('api/exported-count', 'functions', 1200, 1275),
  { id: 'complexity/cyclomatic-max', base: 20, head: 20, unit: 'cyclomatic', informational: true },
];

const noGains = { status: 'measured' as const, added: [], removed: [] };

describe('size-like indicators of work that adds capability', () => {
  it('does not judge a big feature worse for its size alone, and keeps the absolute net', () => {
    const { tradeoff } = run(featureAtDensity(), {}, { workType: 'feature-slice' });
    expect(tradeoff).toMatchObject({ net: 0, class: 'neutral' });
    expect(tradeoff.sizing).toMatchObject({ relative: true, growth: 1.0625 });
    expect(tradeoff.sizing?.absoluteNet).toBeLessThanOrEqual(-15);
    const cyclomatic = tradeoff.deltas.find((d) => d.id === 'complexity/cyclomatic-total');
    expect(cyclomatic).toMatchObject({ delta: 500, score: expect.closeTo(0) });
    expect(cyclomatic?.relative).toEqual({ expected: 8500, excess: 0, absolute: -3 });
  });

  it('still counts complexity denser than the base', () => {
    const { tradeoff } = run(featureAtDensity(8530), {}, { workType: 'feature-slice' });
    const cyclomatic = tradeoff.deltas.find((d) => d.id === 'complexity/cyclomatic-total');
    expect(cyclomatic).toMatchObject({ score: -3, relative: { excess: 30 } });
    expect(tradeoff.class).toBe('worse');
  });

  it.each([
    ['a refactor', { workType: 'refactor' }, 'improve', false, 'work type `refactor`'],
    ['a signal fix', { workType: 'signal-fix' }, 'improve', false, 'work type `signal-fix`'],
    ['an untyped human pull request', {}, 'human', true, 'gains were not measured'],
    ['an untyped human pull request without gains', { gains: noGains }, 'human', false, 'adds no'],
    ['an untyped Build pull request', {}, 'build', true, 'an untyped build pull request'],
    ['an untyped Improve pull request', {}, 'improve', false, 'an untyped improve pull request'],
  ] as const)('scores %s by the right view', (_, extra, origin, relative, reason) => {
    const { tradeoff } = run(featureAtDensity(), {}, extra, origin);
    expect(tradeoff.sizing).toMatchObject({ relative });
    expect(tradeoff.sizing?.reason).toContain(reason);
    expect(tradeoff.class).toBe(relative ? 'neutral' : 'worse');
  });

  it('follows the policy work types and indicators', () => {
    const off = run(
      featureAtDensity(),
      { normalize: { workTypes: [] } },
      { workType: 'feature-slice' },
    );
    expect(off.tradeoff.sizing).toMatchObject({ relative: false });
    const only = { normalize: { indicators: ['complexity/cyclomatic-total', 'api'] } };
    const { tradeoff } = run(featureAtDensity(), only, { workType: 'feature-slice' });
    const relative = tradeoff.deltas.filter((delta) => delta.relative).map((delta) => delta.id);
    expect(relative).toEqual(['complexity/cyclomatic-total', 'api/exported-count']);
  });

  it('falls back to absolute deltas when lines of code were not measured on both revisions', () => {
    const specs = featureAtDensity().filter((spec) => spec.id !== 'metrics/code-lines');
    const { tradeoff } = run(specs, {}, { workType: 'feature-slice' });
    expect(tradeoff.sizing).toEqual({
      relative: false,
      reason: '`metrics/code-lines` was not measured on both revisions',
    });
  });
});

describe('growthOf', () => {
  it.each([
    [1000, 1100, 1.1],
    [0, 100, undefined],
    [null, 100, undefined],
    [100, undefined, undefined],
  ] as const)('of %s → %s is %s', (base, head, growth) => {
    expect(growthOf(base, head)).toBe(growth);
  });
});

describe('isSizeLike', () => {
  it.each([
    [{ id: 'metrics/files', kind: 'size' as const }, {}, true],
    [{ id: 'graph/cycles' }, {}, false],
    [{ id: 'graph/cycles' }, { normalize: { indicators: ['graph'] } }, true],
    [{ id: 'metrics/files', kind: 'size' as const }, { normalize: { indicators: [] } }, false],
  ])('%o under %o is %s', (indicator, policy, expected) => {
    expect(isSizeLike(indicator, policy)).toBe(expected);
  });
});
