import type { CheckReport, DiffReport, IndicatorReport } from '@tolva/core';
import { describe, expect, it } from 'vitest';
import { renderPackages } from './render-packages.ts';

function indicator(id: string, value: number, status: IndicatorReport['status']): IndicatorReport {
  return {
    ...{ id, summary: id, direction: 'down', unit: 'signals', value, tolerance: 3, target: 0 },
    ...{ best: 0, drawdown: value, trend: null, status, signals: [] },
  };
}

const aspects = (indicators: IndicatorReport[]) => [
  { id: 'maintainability' as const, weight: 'normal' as const, indicators },
];

describe('renderPackages', () => {
  it('summarizes each package and lists its indicators that are not ok', () => {
    const report: CheckReport = {
      aspects: [],
      modules: [],
      packages: [
        {
          name: '@x/a',
          path: 'packages/a',
          dependsOn: [],
          aspects: aspects([indicator('r/one', 5, 'breach'), indicator('r/two', 0, 'ok')]),
        },
      ],
    };
    expect(renderPackages(report).split('\n')).toEqual([
      'Packages (1)',
      '  @x/a (packages/a): 0 signals, 1 of 2 indicators not ok',
      '    r/one                                      5  drawdown 5/3    breach',
    ]);
  });

  it('lists moved indicators and new signals against the base', () => {
    const moved = {
      ...indicator('r/one', 2, 'ok'),
      base: 1,
      baseStatus: 'ok' as const,
      signals: [],
    };
    const report: DiffReport = {
      base: 'b',
      aspects: [],
      modules: [],
      resolved: [],
      packages: [
        {
          name: 'a',
          path: 'a',
          dependsOn: [],
          resolved: [],
          aspects: [{ id: 'maintainability', weight: 'normal', indicators: [moved] }],
        },
      ],
    };
    expect(renderPackages(report)).toContain('r/one');
    expect(renderPackages({ aspects: [], modules: [] })).toBe('');
  });
});
