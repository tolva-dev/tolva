import { decideVerify, type DiffIndicatorReport } from '@tolva/core';
import { describe, expect, it } from 'vitest';
import { verifyReport } from './index.ts';
import { head, quality, sampleInput } from './report.fixtures.ts';

function raw(id: string, unit: string, base: number, value: number): DiffIndicatorReport {
  return {
    ...{ id, summary: id, direction: 'down', unit, value, tolerance: null, target: 0 },
    ...{ best: value, drawdown: 0, trend: null, status: 'ok', base, baseStatus: 'ok' },
    ...{ signals: [], informational: true },
  };
}

function reportWith(
  offsets: { finding: string; when: { improved: string[] } }[],
  cyclomatic = 100,
) {
  const measured = quality([
    raw('complexity/cyclomatic-total', 'cyclomatic', 120, cyclomatic),
    raw('metrics/code-lines', 'lines', 4000, 4130),
    raw('metrics/files', 'files', 40, 40),
  ]);
  const transition = [
    { check: 'diff-budget' as const, message: '412 changed lines exceed the budget of 300' },
  ];
  const change = [{ id: 'change/product-lines', unit: 'lines', value: 412, limit: 300 }];
  const outcome = decideVerify({
    ...{ quality: measured, checks: [], transition },
    verdicts: { context: { origin: 'improve', areas: [] }, head },
    tradeoff: { policy: { offsets }, weights: {}, change },
  });
  return { outcome, report: verifyReport({ ...sampleInput(), outcome, quality: measured }) };
}

describe('the trade-off section', () => {
  it('shows every moved indicator, the net, and the offset that lowered the budget finding', () => {
    const { outcome, report } = reportWith([
      { finding: 'transition/over-budget', when: { improved: ['complexity/cyclomatic-total'] } },
    ]);
    expect(outcome.verdict).toBe('pass');
    expect(report).toContain('<b>Trade-off</b> · improved (net +0.7)');
    expect(report).toContain(
      '| `complexity/cyclomatic-total` | 120 → 100 cyclomatic | -20 | 10 | normal | +2 better |',
    );
    expect(report).toContain(
      '| `metrics/code-lines` | 4000 → 4130 lines | +130 | 100 | normal | -1.3 worse |',
    );
    expect(report).toContain('| `change/product-lines` | 412 lines | — | limit 300 |');
    expect(report).not.toContain('`metrics/files`');
    expect(report).toContain(
      '**Up:** `complexity/cyclomatic-total`. **Down:** `metrics/code-lines`.',
    );
    expect(report).toContain('- Offset 1 (`transition/over-budget` → one step lower): applied');
  });

  it('says when the owner weighs a neutral trade-off no rule settles', () => {
    const { outcome, report } = reportWith([], 107);
    expect(outcome.verdict).toBe('needs-decision');
    expect(outcome.tradeoff).toMatchObject({ class: 'neutral', net: 0 });
    expect(report).toContain('<b>Trade-off</b> · neutral (net 0)');
    expect(report).toContain('No offsetting rule in `verify.tradeoff.offsets`.');
    expect(report).toContain('The trade-off is neutral and no rule settles 1 finding');
  });

  it('shows the functions that changed, the work type requirements, and the intent check', () => {
    const cyclomatic = {
      ...raw('complexity/cyclomatic-total', 'cyclomatic', 120, 125),
      partDeltas: [{ key: 'src/a.ts#parse', base: 10, head: 15, delta: 5 }],
    };
    const measured = quality([cyclomatic, raw('complexity/cognitive-total', 'cognitive', 50, 52)]);
    const outcome = decideVerify({
      ...{ quality: measured, checks: [], transition: [] },
      verdicts: { context: { origin: 'human', areas: [] }, head },
      tradeoff: { policy: {}, weights: {}, change: [], workType: 'refactor' },
    });
    const intent = { justified: 'yes' as const, reason: 'splits the parser', agent: 'claude' };
    const judged = {
      ...outcome,
      ...(outcome.tradeoff && { tradeoff: { ...outcome.tradeoff, intent } }),
    };
    const report = verifyReport({ ...sampleInput(), outcome: judged, quality: measured });
    expect(outcome.verdict).toBe('needs-decision');
    expect(report).toContain('- `complexity/cyclomatic-total`: `src/a.ts#parse` 10 → 15 (+5)');
    expect(report).toContain(
      '- Requirement 1 (refactor: `complexity/cognitive-total` not worse): not met, 50 → 52 cognitive',
    );
    expect(report).toContain('(refactor: `graph/cycles` not worse): not checked, not measured');
    expect(report).toContain(
      '**Intent check** (claude, evidence only): justified yes. splits the parser',
    );
  });

  it('shows size-like indicators against the change beside their absolute scores', () => {
    const sized = (id: string, unit: string, base: number, value: number) => ({
      ...raw(id, unit, base, value),
      kind: 'size' as const,
    });
    const measured = quality([
      sized('metrics/code-lines', 'lines', 4000, 4400),
      sized('complexity/cyclomatic-total', 'cyclomatic', 400, 445),
    ]);
    const outcome = decideVerify({
      ...{ quality: measured, checks: [], transition: [] },
      verdicts: { context: { origin: 'human', areas: [] }, head },
      tradeoff: { policy: {}, weights: {}, change: [] },
    });
    const report = verifyReport({ ...sampleInput(), outcome, quality: measured });
    expect(outcome.tradeoff).toMatchObject({ net: -0.5, class: 'worse' });
    expect(report).toContain(
      '| `complexity/cyclomatic-total` | 400 → 445 cyclomatic | +45 (+5 beyond growth) | 10 | normal | -0.5 worse (absolute -3) |',
    );
    expect(report).toContain(
      "Size-like indicators are scored against the change (an untyped human pull request is taken to add capability: its gains were not measured): each by its move beyond growing at the base's density, `metrics/code-lines` at 110% of the base. With absolute deltas the net would be -6, worse.",
    );
  });

  it('says when size-like indicators are scored by absolute deltas', () => {
    const { report } = reportWith([]);
    expect(report).toContain(
      'Size-like indicators are scored by their absolute deltas (an untyped improve pull request is not taken to add capability).',
    );
  });
});
