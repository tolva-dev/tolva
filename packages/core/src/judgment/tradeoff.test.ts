import { describe, expect, it } from 'vitest';
import type { DiffReport } from '../signals/diff.ts';
import { tradeoffDeltas } from './tradeoff-deltas.ts';
import { judgeTradeoff, type TradeoffInput, type TradeoffPolicy } from './tradeoff.ts';
import type { Finding } from './verdicts.ts';

interface Spec {
  id: string;
  aspect?: string;
  base: number | null;
  head: number;
  unit?: string;
  direction?: 'up' | 'down';
  tolerance?: number | null;
  informational?: true;
}

function quality(specs: Spec[]): DiffReport {
  const indicator = ({ id, base, head, unit = 'signals', direction = 'down', ...rest }: Spec) => ({
    ...{ id, summary: '', direction, unit, value: head, base, baseStatus: 'ok', status: 'ok' },
    ...{ tolerance: rest.tolerance === undefined ? 3 : rest.tolerance, target: 0, best: head },
    ...{ drawdown: 0, trend: null, signals: [] },
    ...(rest.informational && { informational: true }),
  });
  const aspects = [...new Set(specs.map((spec) => spec.aspect ?? 'maintainability'))];
  return {
    base: 'main',
    modules: [],
    resolved: [],
    aspects: aspects.map((id) => ({
      id,
      weight: 'normal',
      indicators: specs.filter((spec) => (spec.aspect ?? 'maintainability') === id).map(indicator),
    })),
  } as unknown as DiffReport;
}

const lines = (base: number, head: number): Spec => ({
  ...{ id: 'metrics/code-lines', base, head, unit: 'lines', informational: true },
});
const cyclomatic = (base: number, head: number): Spec => ({
  ...{ id: 'complexity/cyclomatic-total', base, head, unit: 'cyclomatic', informational: true },
});

const overBudget: Finding = {
  ...{ check: 'transition', kind: 'transition/over-budget', severity: 'medium' },
  ...{ subject: 'the change', message: '412 lines over 300', fingerprint: 'budget' },
};

const offsetRule = {
  finding: 'transition/over-budget',
  when: { improved: ['complexity/cyclomatic-total'], min: 1 },
};

function run(specs: Spec[], policy: TradeoffPolicy = {}, extra: Partial<TradeoffInput> = {}) {
  const input = { policy, weights: {}, change: [], ...extra };
  const options = { context: { origin: 'improve', areas: [] }, head: 'h' };
  return judgeTradeoff([overBudget], options, quality(specs), input);
}

describe('tradeoffDeltas', () => {
  it.each([
    ['an informational metric by its unit default', lines(1000, 1200), 100, -2],
    ['a judged indicator by its tolerance', { id: 'r', base: 2, head: 5, tolerance: 3 }, 3, -1],
    ['a critical indicator by at least 1', { id: 'r', base: 2, head: 4, tolerance: 0 }, 1, -2],
    ['an up indicator the other way', { id: 'c', base: 80, head: 82, direction: 'up' }, 3, 0.67],
    ['a change beyond the cap', lines(0, 5000), 100, -3],
  ] as const)('scales %s', (_, spec, scale, normalized) => {
    const [delta] = tradeoffDeltas(quality([spec as Spec]), {}, {});
    expect(delta?.scale).toBe(scale);
    expect(delta?.normalized).toBeCloseTo(normalized, 2);
  });

  it('weights a delta by the base purpose and takes a configured scale', () => {
    const [delta] = tradeoffDeltas(
      quality([cyclomatic(100, 80)]),
      { maintainability: 'high' },
      { scales: { 'complexity/cyclomatic-total': 20 } },
    );
    expect(delta).toMatchObject({ scale: 20, weight: 'high', normalized: 1, score: 2 });
  });

  it('scores nothing the base did not measure', () => {
    const [delta] = tradeoffDeltas(quality([{ ...lines(0, 10), base: null }]), {}, {});
    expect(delta).toMatchObject({ delta: null, normalized: null, score: null });
  });
});

describe('judgeTradeoff', () => {
  it.each([
    ['improved', [cyclomatic(100, 70), lines(1000, 1100)], 2],
    ['neutral', [cyclomatic(100, 90), lines(1000, 1100)], 0],
    ['worse', [cyclomatic(100, 100), lines(1000, 1200)], -2],
  ] as const)('classifies a %s net', (netClass, specs, net) => {
    const { tradeoff } = run([...specs]);
    expect(tradeoff).toMatchObject({ class: netClass, net, band: 0.5 });
  });

  it('lowers an over-budget finding when complexity improved enough, and says why', () => {
    const { judgment, tradeoff } = run([cyclomatic(100, 80), lines(1000, 1150)], {
      offsets: [offsetRule],
    });
    expect(judgment.verdict).toBe('pass');
    expect(judgment.findings[0]).toMatchObject({ effect: 'inform' });
    expect(judgment.findings[0]?.because).toContain('decide → inform by trade-off offset 1');
    expect(tradeoff.offsets[0]).toMatchObject({ applied: true });
    expect(tradeoff.lowered).toMatchObject([{ fingerprint: 'budget', effect: 'inform' }]);
    expect(tradeoff.decision).toBeUndefined();
  });

  it.each([
    ['the listed indicator did not improve enough', [cyclomatic(100, 95)], {}, 'none of'],
    ['the net is worse', [cyclomatic(100, 80), lines(1000, 1500)], {}, 'the net is worse'],
    [
      'the rule needs an improved net',
      [cyclomatic(100, 90), lines(1000, 1080)],
      { net: 'improved' },
      'the net is neutral',
    ],
    [
      'coverage dropped',
      [cyclomatic(100, 70), { id: 'coverage/lines', base: 90, head: 80, direction: 'up' }],
      {},
      '`coverage/lines` got worse and is never offset',
    ],
  ] as const)('keeps the finding when %s', (_, specs, when, reason) => {
    const rule = { ...offsetRule, when: { ...offsetRule.when, ...when } };
    const { judgment, tradeoff } = run([...specs] as Spec[], { offsets: [rule] });
    expect(judgment.findings[0]?.effect).toBe('decide');
    expect(tradeoff.offsets[0]).toMatchObject({ applied: false });
    expect(tradeoff.offsets[0]?.reason).toContain(reason);
  });

  it('applies a rule only for its work types', () => {
    const rule = { ...offsetRule, workType: 'refactor' };
    const specs = [cyclomatic(100, 80)];
    expect(
      run(specs, { offsets: [rule] }, { workType: 'bug-fix' }).tradeoff.offsets[0],
    ).toMatchObject({
      applied: false,
      reason: 'only for refactor',
    });
    expect(run(specs, { offsets: [rule] }, { workType: 'refactor' }).judgment.verdict).toBe('pass');
  });

  it('never offsets a finding the policy says never', () => {
    const { judgment } = run([cyclomatic(100, 80)], {
      offsets: [offsetRule],
      never: ['transition/over-budget'],
    });
    expect(judgment.findings[0]?.effect).toBe('decide');
  });

  it('asks the owner when the net is neutral and no rule settles a finding', () => {
    const neutral = [cyclomatic(100, 90), lines(1000, 1100)];
    expect(run(neutral).tradeoff.decision).toEqual({ findings: ['budget'] });
    expect(run([cyclomatic(100, 60)]).tradeoff.decision).toBeUndefined();
  });

  it('never raises an effect', () => {
    const rule = { finding: 'transition/over-budget', effect: 'decide' as const };
    const options = { context: { origin: 'improve', areas: [] }, head: 'h' };
    const informed = { ...overBudget, kind: 'transition/over-budget' };
    const { judgment } = judgeTradeoff(
      [informed],
      { ...options, rules: [{ match: { kind: 'transition/over-budget' }, effect: 'inform' }] },
      quality([cyclomatic(100, 80)]),
      { policy: { offsets: [rule] }, weights: {}, change: [] },
    );
    expect(judgment.findings[0]).toMatchObject({ effect: 'inform' });
    expect(judgment.findings[0]?.because).toBeUndefined();
  });

  it('raises an unmet requirement of the work type as a decision no offset lowers', () => {
    const cognitive: Spec = {
      ...{ id: 'complexity/cognitive-total', base: 50, head: 60, unit: 'cognitive' },
      informational: true,
    };
    const rule = { finding: 'tradeoff/requirement-unmet', effect: 'inform' as const };
    const { judgment, tradeoff } = run(
      [cyclomatic(100, 60), cognitive],
      { offsets: [rule] },
      { workType: 'refactor' },
    );
    const raised = judgment.findings.find((each) => each.kind === 'tradeoff/requirement-unmet');
    expect(raised).toMatchObject({ effect: 'decide', subject: 'complexity/cognitive-total' });
    expect(raised?.because).toBeUndefined();
    expect(tradeoff.requirements).toMatchObject([{ met: false }, { met: null }]);
  });
});

describe('tradeoffDeltas parts', () => {
  it('keeps the functions that changed most', () => {
    const report = quality([cyclomatic(10, 12)]);
    const parts = [1, 2, 3, 4, 5, 6].map((n) => ({ key: `f${n}`, base: 0, head: n, delta: n }));
    Object.assign(report.aspects[0]?.indicators[0] ?? {}, { partDeltas: parts });
    const [delta] = tradeoffDeltas(report, {}, {});
    expect(delta?.parts?.map((part) => part.key)).toEqual(['f1', 'f2', 'f3', 'f4', 'f5']);
  });
});
