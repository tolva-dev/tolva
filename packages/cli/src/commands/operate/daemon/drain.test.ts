import { describe, expect, it, vi } from 'vitest';
import type { DaemonStatus } from '../../../runtime/daemon/status-file.ts';
import { drainDaemon, processAlive, type DrainDependencies } from './drain.ts';

const status = (state: DaemonStatus['state']) => ({ pid: 42, state }) as DaemonStatus;

function deps(given: DaemonStatus | undefined, aliveFor: number): DrainDependencies {
  let now = 0;
  let checks = 0;
  return {
    read: async () => given,
    signal: vi.fn(),
    alive: () => (checks += 1) <= aliveFor,
    wait: async (ms) => void (now += ms),
    now: () => now,
  };
}

describe('drainDaemon', () => {
  it('signals the running daemon and waits until it exits', async () => {
    const d = deps(status('running'), 4);
    expect(await drainDaemon(d)).toEqual({ pid: 42, waitedMs: 3000 });
    expect(d.signal).toHaveBeenCalledWith(42);
  });

  it.each<[string, DaemonStatus | undefined, number]>([
    ['no status file', undefined, 1],
    ['a stopped daemon', status('stopped'), 1],
    ['a pid that no longer runs', status('running'), 0],
  ])('does nothing for %s', async (_, given, aliveFor) => {
    const d = deps(given, aliveFor);
    expect(await drainDaemon(d)).toEqual({ pid: null, waitedMs: 0 });
    expect(d.signal).not.toHaveBeenCalled();
  });
});

describe('processAlive', () => {
  it('sees this process and not an unused pid', () => {
    expect(processAlive(process.pid)).toBe(true);
    expect(processAlive(2 ** 22 + 1)).toBe(false);
  });
});
