import { describe, expect, it } from 'vitest';
import type { EventOf } from './pull-model.ts';
import { allStats, commandStats, durationText, quantile, runsPerDay } from './job-stats.ts';

const run = (command: string, code: number, at: string, durationMs?: number) =>
  ({
    kind: 'command/run',
    repo: 'o/r',
    at,
    subject: { kind: 'repository' },
    payload: {
      command,
      args: [],
      code,
      envelope: null,
      ...(durationMs !== undefined && { durationMs }),
    },
  }) as unknown as EventOf<'command/run'>;

const runs = [
  run('stage:land', 0, '2026-12-06T10:00:00Z', 1000),
  run('stage:review', 2, '2026-12-06T09:00:00Z', 4000),
  run('stage:land', 3, '2026-12-05T09:00:00Z', 3000),
  run('stage:land', 1, '2026-12-05T08:00:00Z'),
];

describe('commandStats', () => {
  it('counts outcomes and durations per command, busiest first', () => {
    const [land, review] = commandStats(runs);
    expect(land).toMatchObject({
      command: 'stage:land',
      runs: 3,
      outcomes: { ok: 1, negative: 1, error: 0, waiting: 1 },
      errorRate: 0,
      medianMs: 1000,
      lastAt: '2026-12-06T10:00:00Z',
    });
    expect(review).toMatchObject({ runs: 1, errorRate: 1, medianMs: 4000 });
  });

  it('sums every command', () => {
    expect(allStats(runs)).toMatchObject({ runs: 4, errorRate: 0.25, medianMs: 3000, p90Ms: 4000 });
  });
});

describe('runsPerDay', () => {
  it('counts runs and errors per day, oldest first', () => {
    expect(runsPerDay(runs)).toEqual([
      { day: '2026-12-05', runs: 2, errors: 0 },
      { day: '2026-12-06', runs: 2, errors: 1 },
    ]);
  });
});

describe('quantile and durationText', () => {
  it.each([
    { sorted: [], q: 0.5, value: null },
    { sorted: [1, 2, 3, 4], q: 0.5, value: 2 },
    { sorted: [1, 2, 3, 4], q: 0.9, value: 4 },
  ])('quantile $q of $sorted', ({ sorted, q, value }) => {
    expect(quantile(sorted, q)).toBe(value);
  });

  it.each([
    { ms: null, text: '-' },
    { ms: 850, text: '850 ms' },
    { ms: 12_400, text: '12.4 s' },
    { ms: 192_000, text: '3.2 m' },
  ])('$ms ms reads $text', ({ ms, text }) => {
    expect(durationText(ms)).toBe(text);
  });
});
