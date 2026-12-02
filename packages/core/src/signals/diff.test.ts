import { describe, expect, it } from 'vitest';
import type { CheckReport } from './check.ts';
import { diffReports, newSignals } from './diff.ts';
import type { IndicatorReport } from './report.ts';
import type { Signal } from './signal.ts';

function signal(fingerprint: string): Signal {
  return {
    rule: 'r',
    module: 'm',
    severity: 'low',
    target: { kind: 'file', id: fingerprint },
    location: null,
    message: fingerprint,
    value: {},
    fingerprint,
    fixable: 'none',
  };
}

function report(
  id: string,
  fingerprints: string[],
  status: IndicatorReport['status'] = 'ok',
): CheckReport {
  const indicator: IndicatorReport = {
    id,
    summary: id,
    direction: 'down',
    unit: 'signals',
    value: fingerprints.length,
    tolerance: 3,
    target: 0,
    best: 0,
    drawdown: 0,
    trend: null,
    status,
    signals: fingerprints.map(signal),
  };
  return { aspects: [{ id: 'security', weight: 'normal', indicators: [indicator] }], modules: [] };
}

describe('diffReports', () => {
  it('marks new and unchanged signals, lists resolved ones, and carries base values', () => {
    const diff = diffReports(report('r', ['a', 'b'], 'dip'), report('r', ['b', 'c']), 'main');
    const indicator = diff.aspects[0]?.indicators[0];
    expect(diff.base).toBe('main');
    expect(indicator?.signals.map((s) => [s.fingerprint, s.diff])).toEqual([
      ['b', 'unchanged'],
      ['c', 'new'],
    ]);
    expect(indicator).toMatchObject({ base: 2, baseStatus: 'dip', value: 2 });
    expect(diff.resolved.map((s) => s.fingerprint)).toEqual(['a']);
    expect(newSignals(diff).map((s) => s.fingerprint)).toEqual(['c']);
  });

  it('treats signals of indicators the base could not measure as unknown', () => {
    const empty: CheckReport = { aspects: [], modules: [] };
    const indicator = diffReports(empty, report('r', ['a']), 'main').aspects[0]?.indicators[0];
    expect(indicator).toMatchObject({ base: null, baseStatus: null });
    expect(indicator?.signals[0]?.diff).toBe('unknown');
  });

  it('keeps the parts that changed when both revisions broke the value down', () => {
    const withParts = (parts: Record<string, number>) => {
      const each = report('r', []);
      Object.assign(each.aspects[0]?.indicators[0] ?? {}, { parts });
      return each;
    };
    const diff = diffReports(withParts({ a: 1, b: 2 }), withParts({ a: 1, b: 5 }), 'main');
    const indicator = diff.aspects[0]?.indicators[0];
    expect(indicator?.partDeltas).toEqual([{ key: 'b', base: 2, head: 5, delta: 3 }]);
    expect(indicator).not.toHaveProperty('parts');
    const unbroken = diffReports(report('r', []), withParts({ a: 1 }), 'main');
    expect(unbroken.aspects[0]?.indicators[0]).not.toHaveProperty('partDeltas');
  });
});
