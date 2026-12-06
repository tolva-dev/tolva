import { workItem, type EventDraft, type RunEvent, type WorkKind } from '@tolva/core';
import { describe, expect, it } from 'vitest';
import { memoryReader } from '@tolva/runtime/history/events.ts';
import { createAdmit } from './admit.ts';

const reset = '2026-12-06T15:00:00.000Z';

function item(kind: WorkKind) {
  const subject = { kind: 'pull' as const, number: 1 };
  return workItem({
    repo: 'o/r',
    subject,
    kind,
    version: 'h',
    facts: {},
    source: { trigger: 'sweep' },
  });
}

const report = {
  ...{ id: 'i', run: 'r', at: '2026-12-06T11:00:00.000Z', v: 1, repo: 'o/r', version: 'h' },
  subject: { kind: 'pull', number: 1 },
  kind: 'agent/report',
  payload: {
    stage: 'review',
    agent: 'claude',
    outcome: 'ran',
    usage: { calls: 1, inputTokens: 1, outputTokens: 1, costUsd: 1 },
    billing: {
      mode: 'subscription',
      plan: 'max',
      windows: [{ name: 'session', usedPercent: 85, resetsAt: reset }],
    },
  },
} as RunEvent;

function admitAt(time: string, recorded: EventDraft[] = []) {
  const sources = {
    read: memoryReader([report]),
    subscription: { session: 80 },
    now: () => new Date(time),
  };
  return createAdmit(sources, { record: (draft) => recorded.push(draft), log: () => undefined });
}

describe('subscription admission', () => {
  it('holds agent work while a window is over its ceiling, until the window resets', () => {
    const recorded: EventDraft[] = [];
    const reason = admitAt('2026-12-06T12:00:00.000Z', recorded)(item('review'), {});
    expect(reason).toBe('claude max session window at 85%, at or over its 80% ceiling');
    expect(recorded[0]).toMatchObject({ kind: 'work/limited', payload: { until: reset } });
  });

  it.each([
    ['work that calls no model', 'merge', '2026-12-06T12:00:00.000Z'],
    ['agent work after the reset', 'review', '2026-12-06T15:00:01.000Z'],
  ] as const)('admits %s', (_, kind, time) => {
    expect(admitAt(time)(item(kind), {})).toBeUndefined();
  });
});
