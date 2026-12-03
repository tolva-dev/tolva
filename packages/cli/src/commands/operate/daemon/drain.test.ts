import { describe, expect, it, vi } from 'vitest';
import type { DaemonStatus, RunningItem } from '../../../runtime/daemon/status-file.ts';
import { processAlive } from '../../../runtime/daemon/process.ts';
import { drainDaemon, type DrainDependencies } from './drain.ts';

const stuckItem = {
  repo: 'o/r',
  kind: 'revise',
  subject: { kind: 'pull', number: 1 },
  version: 'h',
  startedAt: '2026-12-01T00:00:00.000Z',
  deadlineAt: '2026-12-01T02:00:00.000Z',
} as RunningItem;
const runningItem = { ...stuckItem, subject: { kind: 'pull', number: 2 } } as RunningItem;

const status = (state: DaemonStatus['state'], stuck: RunningItem[] = []) =>
  ({ pid: 42, state, stuck, running: [runningItem] }) as unknown as DaemonStatus;

function deps(given: DaemonStatus[], aliveFor: number): DrainDependencies {
  let now = 0;
  let checks = 0;
  const reads = [...given];
  return {
    read: async () => (reads.length > 1 ? reads.shift() : reads[0]),
    signal: vi.fn(),
    alive: () => (checks += 1) <= aliveFor,
    wait: async (ms) => void (now += ms),
    now: () => now,
  };
}

describe('drainDaemon', () => {
  it('signals the running daemon and waits until it exits', async () => {
    const d = deps([status('running'), status('stopped')], 4);
    expect(await drainDaemon(d)).toEqual({ pid: 42, waitedMs: 3000, exited: true, stuck: [] });
    expect(d.signal).toHaveBeenCalledWith(42);
  });

  it('reports the stuck items the daemon left when it exited', async () => {
    const d = deps([status('running'), status('stopped', [stuckItem])], 2);
    expect(await drainDaemon(d)).toMatchObject({ exited: true, stuck: [stuckItem] });
  });

  it('stops waiting after the timeout and reports what still runs', async () => {
    const d = deps([status('draining', [stuckItem])], Number.POSITIVE_INFINITY);
    expect(await drainDaemon(d, 5000)).toEqual({
      pid: 42,
      waitedMs: 5000,
      exited: false,
      stuck: [stuckItem, runningItem],
    });
  });

  it.each<[string, DaemonStatus | undefined, number]>([
    ['no status file', undefined, 1],
    ['a stopped daemon', status('stopped'), 1],
    ['a pid that no longer runs', status('running'), 0],
  ])('does nothing for %s', async (_, given, aliveFor) => {
    const d = deps(given ? [given] : [], aliveFor);
    expect(await drainDaemon(d)).toEqual({ pid: null, waitedMs: 0, exited: true, stuck: [] });
    expect(d.signal).not.toHaveBeenCalled();
  });
});

describe('processAlive', () => {
  it('sees this process and not an unused pid', () => {
    expect(processAlive(process.pid)).toBe(true);
    expect(processAlive(2 ** 22 + 1)).toBe(false);
  });
});
