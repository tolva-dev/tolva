import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { RunEvent } from '@tolva/core';
import type { Command } from '@tolva/runtime/cli/command.ts';
import { fakeIo } from '@tolva/runtime/cli/io.fixtures.ts';
import { run } from '@tolva/runtime/cli/run.ts';
import { writeDaemonStatus, type DaemonStatus } from '@tolva/runtime/daemon/status-file.ts';
import { openRunLog } from '@tolva/runtime/history/run-log.ts';
import { ulid } from '@tolva/runtime/history/ulid.ts';
import { daemonStatusCommand } from './index.ts';
import { renderStatus } from './render.ts';
import { temporaryDirectory } from '@tolva/runtime/temporary.fixtures.ts';

const now = new Date('2026-12-01T12:00:00.000Z');
const storage = async () => ({
  stores: [{ store: 'tools' as const, path: '/c/tools', bytes: 2048, maxBytes: 1024 }],
  lastPrune: null,
});
const config = {
  '/home/user/.config/tolva/config.yml': [
    'repositories: [o/r]',
    'scheduler: { budget: { calls: 50, monthly: { costUsd: 300 } } }',
    'agents: { budget: { daily: { costUsd: 5 } } }',
  ].join('\n'),
};

const report: RunEvent = {
  id: ulid(now.getTime() - 60_000),
  run: 'r',
  at: '2026-12-01T11:59:00.000Z',
  v: 1,
  repo: 'o/r',
  subject: { kind: 'pull', number: 1 },
  version: 'h',
  kind: 'agent/report',
  payload: {
    stage: 'review',
    agent: 'claude',
    outcome: 'ran',
    usage: { calls: 2, inputTokens: 1, outputTokens: 1, costUsd: 1.5 },
  },
} as RunEvent;

const status: DaemonStatus = {
  pid: 42,
  startedAt: '2026-12-01T10:00:00.000Z',
  heartbeatAt: '2026-12-01T11:59:40.000Z',
  state: 'running',
  ...{ loops: ['review', 'land'], jobs: 1, intervalMs: 300_000, pollMs: 60_000 },
  ...{ passes: 3, lastPassAt: '2026-12-01T11:58:00.000Z', errors: 0 },
  queue: [],
  running: [
    {
      repo: 'o/r',
      kind: 'review',
      subject: { kind: 'pull', number: 1 },
      version: 'h',
      startedAt: '2026-12-01T11:58:10.000Z',
      deadlineAt: '2026-12-01T13:58:10.000Z',
    },
  ],
  stuck: [],
  limited: [
    {
      repo: 'o/r',
      kind: 'improve',
      subject: { kind: 'repository' },
      version: 'c',
      reason: 'quota',
      until: '2026-12-01T12:30:00.000Z',
    },
  ],
  quotas: [
    {
      key: 'github:user:gh',
      limit: 5000,
      remaining: 100,
      resetAt: '2026-12-01T12:30:00.000Z',
      observedAt: '2026-12-01T11:59:00.000Z',
    },
  ],
};

async function statusOf(written: DaemonStatus | undefined, alive = true, events: RunEvent[] = []) {
  const path = join(await temporaryDirectory('status-test-'), 'daemon.json');
  if (written) await writeDaemonStatus(path, written);
  const log = openRunLog(':memory:');
  [report, ...events].forEach(log.append);
  const command = daemonStatusCommand({
    openLog: () => log,
    alive: () => alive,
    now: () => now,
    storage,
  });
  const io = fakeIo(config, { env: { TOLVA_DAEMON_STATUS: path } });
  const code = await run(['operate:status', '--json'], [command as Command], io);
  return { code, result: JSON.parse(io.out.join('')).result };
}

describe('operate:status', () => {
  it('reports the running daemon with its queue, quotas, and budgets', async () => {
    const { code, result } = await statusOf(status);
    expect(code).toBe(0);
    expect(result.daemon).toMatchObject({ pid: 42, alive: true, passes: 3, quotas: status.quotas });
    expect(result.daemon.limited[0]).toMatchObject({ reason: 'quota' });
    expect(result.storage.stores).toEqual([
      { store: 'tools', path: '/c/tools', bytes: 2048, maxBytes: 1024 },
    ]);
    expect(result.budgets).toEqual([
      {
        scope: 'machine',
        period: 'day',
        spent: { calls: 2, costUsd: 1.5 },
        limit: { calls: 50, costUsd: null },
      },
      {
        scope: 'o/r',
        period: 'day',
        spent: { calls: 2, costUsd: 1.5 },
        limit: { calls: null, costUsd: 5 },
      },
      {
        scope: 'machine',
        period: 'month',
        spent: { calls: 2, costUsd: 1.5 },
        limit: { calls: null, costUsd: 300 },
      },
    ]);
  });

  it.each<[string, DaemonStatus, boolean]>([
    ['a stopped daemon', { ...status, state: 'stopped' }, true],
    ['a stale heartbeat', { ...status, heartbeatAt: '2026-12-01T11:50:00.000Z' }, true],
    ['a pid that is gone', status, false],
  ])('is not alive for %s', async (_, written, alive) => {
    expect((await statusOf(written, alive)).result.daemon.alive).toBe(false);
  });

  it('says when no daemon ever ran', async () => {
    const { result } = await statusOf(undefined);
    expect(result.daemon).toBeNull();
  });

  it('lists the pull requests waiting for a person, with what to do', async () => {
    const landed: RunEvent = {
      ...report,
      id: ulid(now.getTime() - 30_000),
      subject: { kind: 'pull', number: 546 },
      kind: 'command/run',
      payload: {
        ...{ command: 'stage:land', args: ['546'], code: 3 },
        envelope: {
          result: {
            head: 'h',
            origin: 'learn',
            step: { state: 'manual', reason: 'no land rule allows tolva to merge this change' },
          },
        },
      },
    } as RunEvent;
    const { result } = await statusOf(undefined, true, [landed]);
    expect(result.waiting).toEqual([
      expect.objectContaining({ repo: 'o/r', number: 546, reason: 'manual', head: 'h' }),
    ]);
    const text = renderStatus(result);
    expect(text).toContain('Waiting for you (1):\n  No land rule lets tolva merge it:\n');
    expect(text).toContain(
      '    o/r#546 since 2026-12-01T11:59:00.000Z: no land rule allows tolva to merge this change\n      review and merge it',
    );
  });

  it('renders the status as text', async () => {
    const path = join(await temporaryDirectory('status-test-'), 'daemon.json');
    await writeDaemonStatus(path, status);
    const log = openRunLog(':memory:');
    const command = daemonStatusCommand({
      openLog: () => log,
      alive: () => true,
      now: () => now,
      storage,
    });
    const io = fakeIo(config, { env: { TOLVA_DAEMON_STATUS: path } });
    await run(['operate:status'], [command as Command], io);
    const text = io.out.join('\n');
    expect(text).toContain('Daemon 42 running');
    expect(text).toContain('No supervisor restarts it');
    expect(text).toContain('review o/r#1 since');
    expect(text).toContain('improve o/r: quota');
    expect(text).toContain('github:user:gh 100/5000');
    expect(text).toContain('machine 0/50 calls, $0.00');
    expect(text).toContain('Disk:\n  tools 2.0 KB of 1.0 KB (over the limit)\n  last prune: none');
  });

  it('names the supervisor and the update a daemon drains for', async () => {
    const path = join(await temporaryDirectory('status-test-'), 'daemon.json');
    await writeDaemonStatus(path, { ...status, supervisor: 'systemd', updating: 'abc123' });
    const command = daemonStatusCommand({
      openLog: () => openRunLog(':memory:'),
      alive: () => true,
      now: () => now,
      storage,
    });
    const io = fakeIo(config, { env: { TOLVA_DAEMON_STATUS: path } });
    await run(['operate:status'], [command as Command], io);
    expect(io.out.join('\n')).toContain('Supervised by systemd; draining to update to abc123');
  });
});
