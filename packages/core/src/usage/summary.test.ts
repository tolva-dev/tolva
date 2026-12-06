import { describe, expect, it } from 'vitest';
import type { RunEvent } from '../events/run-event.ts';
import { usageSummary } from './summary.ts';

const envelope = (run: string, at: string, repo = 'o/a', number = 1) => ({
  id: `${run}-${at}`,
  run,
  at,
  v: 1,
  repo,
  subject: { kind: 'pull' as const, number },
  version: 'h',
});

function report(run: string, at: string, stage: string, usage: object, more = {}): RunEvent {
  const payload = { stage, agent: 'claude', outcome: 'ran', usage, ...more };
  return { ...envelope(run, at), kind: 'agent/report', payload } as RunEvent;
}

const classified = (run: string, recipe: string) =>
  ({
    ...envelope(run, '2026-11-20T00:00:00.000Z'),
    kind: 'work/classified',
    payload: { workType: 'fix', source: 'rule', recipe },
  }) as RunEvent;

const merged = (at: string, origin = 'improve') =>
  ({
    ...envelope('m', '2026-11-30T00:00:00.000Z'),
    kind: 'pull/outcome',
    payload: { outcome: 'merged', origin, at },
  }) as RunEvent;

const tokens = { inputTokens: 100, outputTokens: 10, cacheReadTokens: 80, cacheWriteTokens: 5 };

const events = [
  report(
    'r1',
    '2026-11-20T09:00:00.000Z',
    'improve',
    { ...tokens, calls: 2, costUsd: 1 },
    {
      model: 'opus',
    },
  ),
  report('r2', '2026-11-21T09:00:00.000Z', 'review', { inputTokens: 50, outputTokens: 5 }),
  report('r3', '2026-11-21T10:00:00.000Z', 'improve', { ...tokens, costUsd: 3 }),
  report('old', '2026-10-01T00:00:00.000Z', 'improve', { ...tokens, costUsd: 99 }),
  classified('r1', 'fix-signals'),
  merged('2026-11-22T00:00:00Z'),
  merged('2026-11-23T00:00:00Z'),
  merged('2026-11-23T00:00:00Z', 'dependency'),
  merged('2026-09-01T00:00:00Z'),
];

describe('usageSummary', () => {
  const summary = usageSummary(events, '2026-11-01T00:00:00.000Z');

  it('sums the window, cache tokens and cost included', () => {
    expect(summary.totals).toEqual({
      calls: 4,
      inputTokens: 250,
      outputTokens: 25,
      cacheReadTokens: 160,
      cacheWriteTokens: 10,
      costUsd: 4,
    });
  });

  it('groups days oldest first and the rest by cost', () => {
    expect(summary.groups.day.map((row) => [row.key, row.costUsd])).toEqual([
      ['2026-11-20', 1],
      ['2026-11-21', 3],
    ]);
    expect(summary.groups.stage.map((row) => [row.key, row.calls])).toEqual([
      ['improve', 3],
      ['review', 1],
    ]);
  });

  it.each([
    ['recipe', ['none', 'fix-signals']],
    ['model', ['unknown', 'opus']],
    ['subject', ['o/a pull/1']],
    ['repo', ['o/a']],
  ] as const)('groups by %s', (dimension, keys) => {
    expect(summary.groups[dimension].map((row) => row.key)).toEqual(keys);
  });

  it("divides Improve's cost by the improvements merged in the window", () => {
    expect(summary.improvements).toEqual({ merged: 2, costUsd: 4, perMerged: 2 });
    expect(usageSummary([], '2026-11-01').improvements.perMerged).toBeNull();
  });

  it("takes the model from the call's report when the event does not name it", () => {
    const reports = [{ run: { model: 'gpt-5' } }];
    const event = report('r', '2026-11-25T00:00:00.000Z', 'verify', tokens, { reports });
    expect(usageSummary([event], '2026-11-01').groups.model[0]?.key).toBe('gpt-5');
  });
});
