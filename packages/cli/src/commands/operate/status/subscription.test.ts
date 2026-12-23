import type { RunEvent } from '@tolva/core';
import { memoryReader } from '@tolva/runtime/history/events.ts';
import { describe, expect, it } from 'vitest';
import { renderStatus } from './render.ts';
import { subscriptionStatus } from './subscription.ts';

const now = new Date('2026-12-06T12:00:00.000Z');

const report = {
  ...{ id: 'i', run: 'r', at: '2026-12-06T11:00:00.000Z', v: 1, repo: 'o/r', version: 'h' },
  subject: { kind: 'pull', number: 1 },
  kind: 'agent/report',
  payload: {
    stage: 'review',
    agent: 'codex',
    outcome: 'ran',
    usage: { calls: 1, inputTokens: 21_284, outputTokens: 5 },
    billing: {
      mode: 'subscription',
      plan: 'pro',
      windows: [{ name: 'weekly', usedPercent: 54, resetsAt: '2026-12-10T07:33:05.000Z' }],
    },
  },
} as RunEvent;

describe('subscription status', () => {
  const subscription = subscriptionStatus(memoryReader([report]), now, { weekly: 90 });

  it('reads each window with its ceiling', () => {
    expect(subscription).toMatchObject([
      { agent: 'codex', plan: 'pro', name: 'weekly', usedPercent: 54, ceiling: 90, current: true },
    ]);
  });

  it('renders the windows before the money budgets', () => {
    const storage = { stores: [], lastPrune: null };
    const text = renderStatus({ daemon: null, budgets: [], subscription, storage, waiting: [] });
    expect(text).toContain(
      'Subscription windows:\n  codex pro weekly 54% of 90% ceiling, resets 2026-12-10T07:33:05.000Z; tolva 1 calls, 21.3k in, 5 out',
    );
  });
});
