import { describe, expect, it } from 'vitest';
import type { CheckReport } from '../signals/check.ts';
import { entryFromReport, parseHistory, serializeHistory, seriesOf } from './history.ts';

const entries = [
  { commit: 'a', recordedAt: '2026-11-01', values: { x: 3, y: 1 } },
  { commit: 'b', recordedAt: '2026-11-02', values: { x: 2 } },
];

describe('history', () => {
  it('round-trips JSON Lines and skips invalid lines', () => {
    const text = `${serializeHistory(entries)}not json\n{"commit":1}\n\n`;
    expect(parseHistory(text)).toEqual(entries);
  });

  it('builds a series per indicator, skipping entries without a value', () => {
    expect(seriesOf(entries)).toEqual(
      new Map([
        ['x', [3, 2]],
        ['y', [1]],
      ]),
    );
  });

  it('records the value of every indicator in a report', () => {
    const report = {
      modules: [],
      aspects: [{ id: 'security', weight: 'normal', indicators: [{ id: 'x', value: 4 }] }],
    } as unknown as CheckReport;
    expect(entryFromReport(report, 'c', 'now')).toEqual({
      commit: 'c',
      recordedAt: 'now',
      values: { x: 4 },
    });
  });
});
