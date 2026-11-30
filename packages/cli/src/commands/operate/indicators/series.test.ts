import { describe, expect, it } from 'vitest';
import { indicatorValue } from '../../../runtime/history/run-log.fixtures.ts';
import {
  indicatorSeries,
  pointsFromEvents,
  pointsFromHistory,
  type SourcedPoint,
} from './series.ts';

const point = (overrides: Partial<SourcedPoint>): SourcedPoint => ({
  repo: 'o/a',
  indicator: 'unused/export',
  at: '2026-11-01T00:00:00.000Z',
  commit: 'c1',
  value: 0,
  status: 'ok',
  source: 'run-log',
  ...overrides,
});

const down = () => 'down' as const;

describe('indicatorSeries', () => {
  it.each([
    {
      name: 'a count that rose from its low',
      values: [3, 1, 2],
      direction: 'down' as const,
      expected: { latest: 2, best: 1, drawdown: 1 },
    },
    {
      name: 'a percentage that fell from its high',
      values: [80, 90, 85],
      direction: 'up' as const,
      expected: { latest: 85, best: 90, drawdown: 5 },
    },
    {
      name: 'a single value',
      values: [4],
      direction: 'down' as const,
      expected: { latest: 4, best: 4, drawdown: 0, trend: null },
    },
  ])('gives the high-water mark and drawdown of $name', ({ values, direction, expected }) => {
    const points = values.map((value, index) =>
      point({ value, commit: `c${index}`, at: `2026-11-0${index + 1}T00:00:00.000Z` }),
    );
    const [series] = indicatorSeries(points, () => direction);
    expect(series).toMatchObject({ ...expected, direction });
    expect(series?.points.map((each) => each.value)).toEqual(values);
  });

  it('keeps one point per commit: the history value with the newest recorded status', () => {
    const [series] = indicatorSeries(
      [
        point({ value: 5, status: 'ok', at: '2026-11-01T00:00:00.000Z' }),
        point({ value: 6, status: 'dip', at: '2026-11-02T00:00:00.000Z' }),
        point({ value: 4, status: null, source: 'history', at: '2026-11-01T01:00:00.000Z' }),
      ],
      down,
    );
    expect(series?.points).toEqual([
      { at: '2026-11-01T01:00:00.000Z', commit: 'c1', value: 4, status: 'dip' },
    ]);
  });

  it('gives one series per repository and indicator, sorted', () => {
    const series = indicatorSeries(
      [point({ repo: 'o/b' }), point({ indicator: 'coverage/line' }), point({})],
      down,
    );
    expect(series.map((each) => `${each.repo} ${each.indicator}`)).toEqual([
      'o/a coverage/line',
      'o/a unused/export',
      'o/b unused/export',
    ]);
  });
});

describe('points', () => {
  it('reads repository indicator values and skips pull request heads', () => {
    const at = '2026-11-01T00:00:00.000Z';
    const base = { at, repo: 'o/a', commit: 'c1', indicator: 'i', value: 2 };
    expect(pointsFromEvents([indicatorValue(base), indicatorValue({ ...base, pull: 3 })])).toEqual([
      { ...base, status: 'ok', source: 'run-log' },
    ]);
  });

  it('reads every indicator of each history entry', () => {
    const entry = { commit: 'c1', recordedAt: '2026-11-01', values: { a: 1, b: 2 } };
    expect(pointsFromHistory('o/a', [entry]).map((each) => [each.indicator, each.value])).toEqual([
      ['a', 1],
      ['b', 2],
    ]);
  });
});
