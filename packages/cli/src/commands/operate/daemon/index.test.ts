import { spawn } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import type { Command } from '../../../runtime/cli/command.ts';
import { fakeIo } from '../../../runtime/cli/io.fixtures.ts';
import { run } from '../../../runtime/cli/run.ts';
import type { RunningItem } from '../../../runtime/daemon/status-file.ts';
import { temporaryDirectory } from '../../../runtime/temporary.fixtures.ts';
import { fakeForge } from '../../../runtime/forge/forge.fixtures.ts';
import { openRunLog } from '../../../runtime/history/run-log.ts';
import { daemonCommand, daemonCommandWith, type DaemonResult } from './index.ts';

const item: RunningItem = {
  ...{ repo: 'o/r', kind: 'review', subject: { kind: 'pull', number: 5 }, version: 'abc' },
  ...{ startedAt: '2026-12-01T00:00:00Z', deadlineAt: null },
};
const drained = { pid: 42, waitedMs: 2400, exited: true, stuck: [] };

describe('operate:daemon render', () => {
  it.each<[string, DaemonResult, string]>([
    ['a stopped daemon', { passes: 3 }, 'Stopped after 3 pass(es)'],
    ['stuck items', { passes: 1, stuck: [item] }, 'Stopped after 1 pass(es); stuck: review o/r#5'],
    ['no daemon', { passes: 0, drained: { ...drained, pid: null } }, 'No daemon is running'],
    ['a drained daemon', { passes: 0, drained }, 'Drained daemon 42 after 2s'],
    [
      'a timed out drain',
      { passes: 0, drained: { ...drained, exited: false, stuck: [item] } },
      'Gave up waiting for daemon 42 after 2s; stuck: review o/r#5',
    ],
  ])('renders %s', (_, result, expected) => {
    expect(daemonCommand.render?.(result)).toBe(expected);
  });
});

describe('operate:daemon --drain', () => {
  async function drain(status: string | undefined) {
    const dir = await temporaryDirectory('tolva-drain-');
    const path = join(dir, 'daemon.json');
    if (status !== undefined) await writeFile(path, status);
    const io = fakeIo({}, { env: { TOLVA_DAEMON_STATUS: path } });
    const code = await run(['operate:daemon', '--drain'], [daemonCommand as Command], io);
    return { code, out: io.out.join('\n') };
  }

  it('reports that no daemon runs without a status file', async () => {
    expect(await drain(undefined)).toEqual({ code: 0, out: 'No daemon is running' });
  });

  it('asks the running daemon to stop and waits until it has exited', async () => {
    const child = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 60000)'], {
      stdio: 'ignore',
    });
    const exited = new Promise((resolve) => child.once('exit', resolve));
    const status = { pid: child.pid, state: 'running', stuck: [item], running: [] };
    const { code, out } = await drain(JSON.stringify(status));
    await exited;
    expect(code).toBe(0);
    expect(out).toMatch(
      new RegExp(`^Drained daemon ${child.pid} after \\d+s; stuck: review o/r#5$`),
    );
  });
});

describe('operate:daemon dependencies', () => {
  const config = { '/home/user/.config/tolva/config.yml': 'repositories: [o/r]\n' };
  const pulls = [{ number: 7, headSha: 'a', headRef: 'x', draft: false }];

  async function once(fields: Partial<Parameters<typeof daemonCommandWith>[0]>) {
    const log = openRunLog(':memory:');
    vi.spyOn(log, 'close').mockImplementation(() => undefined);
    const command = daemonCommandWith({
      clone: async () => '/clone',
      forgeFor: async () => fakeForge({ openPullRequests: vi.fn(async () => pulls) }),
      openLog: () => log,
      writeStatus: async () => undefined,
      ...fields,
    });
    const io = fakeIo(config);
    await run(['operate:daemon', '--once', '--loops', 'land'], [command as Command], io);
    return { log, lines: io.out.slice(0, -1).map((line) => JSON.parse(line)) };
  }

  it('holds the subject of each item while it runs', async () => {
    const release = vi.fn(async () => undefined);
    const holdSubject = vi.fn(async () => release);
    await once({ holdSubject });
    expect(holdSubject).toHaveBeenCalledWith(expect.stringContaining('o/r'), {});
    expect(release).toHaveBeenCalled();
  });

  it('prints an error event when the run log refuses an event', async () => {
    const log = openRunLog(':memory:');
    vi.spyOn(log, 'close').mockImplementation(() => undefined);
    vi.spyOn(log, 'append').mockImplementation(() => {
      throw new Error('disk full');
    });
    const { lines } = await once({ openLog: () => log });
    expect(lines).toContainEqual(expect.objectContaining({ event: 'error' }));
    expect(JSON.stringify(lines)).toContain('disk full');
  });
});
