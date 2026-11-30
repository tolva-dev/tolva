import { describe, expect, it } from 'vitest';
import type { RunEvent } from '../events/run-event.ts';
import { costSpent, estimateCost } from './cost.ts';

const envelope = { id: 'i', at: '2026-11-30T09:00:00.000Z', v: 1, repo: 'o/r', version: 'h' };
const subject = { kind: 'pull' as const, number: 1 };

function ran(command: string, durationMs?: number): RunEvent {
  return {
    ...envelope,
    run: 'r',
    subject,
    kind: 'command/run',
    payload: { command, args: [], code: 0, envelope: {}, ...(durationMs && { durationMs }) },
  };
}

function report(run: string, stage: string, costUsd: number, calls = 1): RunEvent {
  return {
    ...envelope,
    run,
    subject,
    kind: 'agent/report',
    payload: {
      stage,
      agent: 'claude',
      outcome: 'ran',
      usage: { calls, inputTokens: 1, outputTokens: 1, costUsd },
    },
  };
}

const review = { command: 'stage:review', stage: 'review' };

describe('estimateCost', () => {
  it.each<[string, RunEvent[], ReturnType<typeof estimateCost>]>([
    ['nothing without records', [], undefined],
    [
      'the median minutes of the command',
      [ran('stage:review', 60_000), ran('stage:review', 180_000), ran('stage:review', 600_000)],
      { minutes: 3 },
    ],
    [
      'an even sample as the mean of its middle two',
      [ran('stage:review', 60_000), ran('stage:review', 180_000)],
      { minutes: 2 },
    ],
    [
      'only the same command',
      [ran('stage:land', 60_000), ran('stage:review', 120_000)],
      { minutes: 2 },
    ],
    [
      'calls and cost summed per run, then the median',
      [
        report('r1', 'review', 0.25),
        report('r1', 'review', 0.25),
        report('r2', 'review', 1, 3),
        report('r3', 'review', 0.1),
        report('r4', 'revise', 9, 9),
      ],
      { agentCalls: 2, usd: 0.5 },
    ],
  ])('gives %s', (_name, events, cost) => {
    expect(estimateCost(review, events)).toEqual(cost);
  });

  it('counts an estimate against the budgets, and nothing without one', () => {
    expect(costSpent({ agentCalls: 2, usd: 0.5, minutes: 3 })).toEqual({ calls: 2, costUsd: 0.5 });
    expect(costSpent(undefined)).toEqual({ calls: 0, costUsd: 0 });
  });
});
