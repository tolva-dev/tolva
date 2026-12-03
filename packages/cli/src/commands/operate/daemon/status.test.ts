import { workItem, type WorkItem } from '@tolva/core';
import { describe, expect, it, vi } from 'vitest';
import type { DaemonStatus } from '../../../runtime/daemon/status-file.ts';
import { startHeartbeat } from './heartbeat.ts';
import { statusTracker } from './status.ts';

const now = () => new Date('2026-12-01T00:00:00Z');
const settings = { pid: 7, loops: ['review'], jobs: 1, intervalMs: 300_000, pollMs: 60_000 };

function item(number: number, kind: WorkItem['kind'] = 'review'): WorkItem {
  const subject = { kind: 'pull' as const, number };
  return workItem({
    repo: 'o/r',
    subject,
    kind,
    version: 'h',
    facts: {},
    source: { trigger: 'sweep' },
  });
}

describe('statusTracker', () => {
  it('shows what runs, waits, is stuck, and is held back', () => {
    let stopping = false;
    const quota = { key: 'k', limit: 10, remaining: 0, resetAt: 'r', observedAt: 'o' };
    const tracker = statusTracker(settings, {
      now,
      quotas: () => [quota],
      stopping: () => stopping,
    });
    const watch = tracker.watch({});
    watch.pending?.([item(3)]);
    watch.started?.(item(1), 0, 60_000);
    watch.started?.(item(2), 0, Number.POSITIVE_INFINITY);
    watch.stuck?.({ item: item(1), startedAt: 0, deadlineAt: 60_000, release: () => undefined });
    const admit = tracker.admitting(() => 'quota');
    admit(item(3), { quota });
    stopping = true;
    const status = tracker.snapshot();
    expect(status).toMatchObject({ pid: 7, state: 'draining', quotas: [quota] });
    expect(status.queue).toEqual([
      { repo: 'o/r', kind: 'review', subject: { kind: 'pull', number: 3 }, version: 'h' },
    ]);
    expect(status.running).toMatchObject([{ subject: { number: 2 }, deadlineAt: null }]);
    expect(status.stuck).toMatchObject([
      {
        subject: { number: 1 },
        startedAt: '1970-01-01T00:00:00.000Z',
        deadlineAt: '1970-01-01T00:01:00.000Z',
      },
    ]);
    expect(status.limited).toMatchObject([{ subject: { number: 3 }, reason: 'quota', until: 'r' }]);
  });

  it('forgets a stuck item once it ends, and a limited one once admitted', () => {
    const tracker = statusTracker(settings, { now });
    const watch = tracker.watch({});
    watch.stuck?.({ item: item(1), startedAt: 0, deadlineAt: 1, release: () => undefined });
    watch.finished?.(item(1));
    let reason: string | undefined = 'over budget';
    const admit = tracker.admitting(() => reason);
    admit(item(1), {});
    reason = undefined;
    admit(item(1), {});
    expect(tracker.snapshot()).toMatchObject({ stuck: [], limited: [], state: 'running' });
  });
});

describe('startHeartbeat', () => {
  it('writes on start, on every change, and the final state on stop', async () => {
    const tracker = statusTracker(settings, { now });
    const write = vi.fn<(status: DaemonStatus) => Promise<void>>(async () => undefined);
    const beat = startHeartbeat(tracker, write, { everyMs: 60_000, failed: vi.fn() });
    await beat.flush();
    tracker.update({ passes: 1 });
    await beat.stop({ state: 'stopped' });
    const states = write.mock.calls.map(([status]) => [status.passes, status.state]);
    expect(states.at(0)).toEqual([0, 'running']);
    expect(states.at(-1)).toEqual([1, 'stopped']);
  });

  it('reports a failed write', async () => {
    const failed = vi.fn();
    const tracker = statusTracker(settings, { now });
    const beat = startHeartbeat(tracker, async () => Promise.reject(new Error('read-only')), {
      everyMs: 60_000,
      failed,
    });
    await beat.stop({ state: 'stopped' });
    expect(failed).toHaveBeenCalledWith('read-only');
  });
});
