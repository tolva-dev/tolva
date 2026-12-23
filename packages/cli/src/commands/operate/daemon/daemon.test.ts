import { describe, expect, it, vi } from 'vitest';
import { exitCodes, type Command } from '@tolva/runtime/cli/command.ts';
import { fakeForge } from '@tolva/runtime/forge/forge.fixtures.ts';
import { fakeIo } from '@tolva/runtime/cli/io.fixtures.ts';
import { run } from '@tolva/runtime/cli/run.ts';
import { openRunLog } from '@tolva/runtime/history/run-log.ts';
import type { DaemonStatus } from '@tolva/runtime/daemon/status-file.ts';
import { daemonCommand } from './index.ts';
import { temporaryDirectory } from '@tolva/runtime/temporary.fixtures.ts';

describe('operate:daemon', () => {
  it('needs repositories in the owner configuration and known loops', async () => {
    const io = fakeIo();
    expect(await run(['operate:daemon', '--once'], [daemonCommand as Command], io)).toBe(2);
    expect(io.err[0]).toContain('no repositories');
    const configured = fakeIo({ '/home/user/.config/tolva/config.yml': 'repositories: [o/r]\n' });
    expect(
      await run(
        ['operate:daemon', '--once', '--loops', 'review,merge'],
        [daemonCommand as Command],
        configured,
      ),
    ).toBe(2);
    expect(configured.err[0]).toContain(
      'unknown loops: merge; use record, review, revise, land, learn, improve',
    );
    const jobs = fakeIo({ '/home/user/.config/tolva/config.yml': 'repositories: [o/r]\n' });
    expect(
      await run(['operate:daemon', '--once', '--jobs', '0'], [daemonCommand as Command], jobs),
    ).toBe(2);
    expect(jobs.err[0]).toContain('--jobs must be a positive integer');
  });

  it('refuses --webhook without a forge webhook secret, or with a bad address', async () => {
    const config = { '/home/user/.config/tolva/config.yml': 'repositories: [o/r]\n' };
    const missing = fakeIo(config);
    const args = ['operate:daemon', '--once', '--webhook'];
    expect(await run([...args, '8787'], [daemonCommand as Command], missing)).toBe(2);
    expect(missing.err[0]).toContain('--webhook needs a webhook secret');
    const bad = fakeIo(config);
    expect(await run([...args, 'nope'], [daemonCommand as Command], bad)).toBe(2);
    expect(bad.err[0]).toContain('--webhook must be a port or host:port');
  });
});

describe('invoke', () => {
  it('runs another command in another directory and captures its output', async () => {
    const probe: Command<string> = {
      name: 'repo:probe',
      aliases: [],
      scope: 'read',
      summary: 'Probe',
      options: {},
      run: async (ctx) => {
        if (ctx.positionals[0] === 'inner')
          return { result: ctx.cwd, effects: [], exitCode: exitCodes.ok };
        const inner = await ctx.invoke(['repo:probe', 'inner'], '/elsewhere');
        return { result: `${inner.code}:${inner.output}`, effects: [], exitCode: exitCodes.ok };
      },
      render: (result) => result,
    };
    const io = fakeIo();
    await run(['repo:probe'], [probe as Command], io);
    expect(io.out[0]).toBe('0:/elsewhere');
  });
});

describe('operate:daemon passes', () => {
  const config = { '/home/user/.config/tolva/config.yml': 'repositories: [o/r]\n' };

  it('runs one pass with --once through the injected clone and forge', async () => {
    const { daemonCommandWith } = await import('./index.ts');
    const forge = fakeForge({
      openPullRequests: vi.fn(async () => [
        { number: 7, headSha: 'a', headRef: 'x', draft: false },
      ]),
    });
    const clone = vi.fn(async (root: string, slug: string) => `${root}/${slug}`);
    const log = openRunLog(':memory:');
    const close = vi.spyOn(log, 'close').mockImplementation(() => undefined);
    const io = fakeIo(config, { env: { XDG_CACHE_HOME: '/cache' } });
    const statuses: DaemonStatus[] = [];
    const writeStatus = async (_: string, status: DaemonStatus) => void statuses.push(status);
    const command = daemonCommandWith({
      clone,
      forgeFor: async () => forge,
      openLog: () => log,
      writeStatus,
    });
    expect(
      await run(['operate:daemon', '--once', '--loops', 'land'], [command as Command], io),
    ).toBe(0);
    expect(clone).toHaveBeenCalledWith('/cache/tolva/clones', 'o/r', 'https://github.com/o/r.git');
    const lines = io.out.slice(0, -1).map((line) => JSON.parse(line));
    expect(lines.map((line) => line.event)).toEqual(['pass', 'command', 'exit']);
    expect(lines[1]).toMatchObject({ pull: 7, command: 'stage:land', code: 2 });
    expect(lines[2]).toMatchObject({ reason: 'once', pid: process.pid, passes: 1 });
    expect(io.out.at(-1)).toBe('Stopped after 1 pass(es)');
    expect(log.query({ kind: 'daemon/exit' })).toMatchObject([
      { repo: '*', payload: { reason: 'once', pid: process.pid } },
    ]);
    expect(log.query({ kind: 'command/run' })).toMatchObject([
      {
        repo: 'o/r',
        subject: { kind: 'pull', number: 7 },
        kind: 'command/run',
        payload: { command: 'stage:land', args: ['7', '--json'], code: 2 },
      },
    ]);
    expect(close).toHaveBeenCalled();
    expect(statuses.at(-1)).toMatchObject({ state: 'stopped', passes: 1, pid: process.pid });
  });

  it('records the events of the commands it runs under their command/run id', async () => {
    const { daemonCommandWith } = await import('./index.ts');
    const forge = fakeForge({
      openPullRequests: vi.fn(async () => [
        { number: 7, headSha: 'a', headRef: 'x', draft: false },
      ]),
    });
    const land: Command = {
      name: 'stage:land',
      aliases: [],
      scope: 'forge',
      summary: 'Land',
      options: {},
      run: async (ctx) => {
        ctx.events.record({
          repo: 'o/r',
          subject: { kind: 'pull', number: 7 },
          version: 'a',
          kind: 'verdict',
          payload: { status: 'tolva/verify', verdict: 'pass', findings: {} },
        });
        return { result: {}, effects: [], exitCode: exitCodes.ok };
      },
      render: () => '',
    };
    const log = openRunLog(':memory:');
    vi.spyOn(log, 'close').mockImplementation(() => undefined);
    const command = daemonCommandWith({
      clone: async () => '/clone',
      forgeFor: async () => forge,
      openLog: () => log,
      writeStatus: async () => undefined,
    });
    const io = fakeIo(config);
    await run(['operate:daemon', '--once', '--loops', 'land'], [command as Command, land], io);
    const [commandRun, verdict] = log.query({}).filter((event) => event.kind !== 'daemon/exit');
    expect(commandRun).toMatchObject({ kind: 'command/run', payload: { code: 0 } });
    expect(commandRun?.payload).toHaveProperty('durationMs');
    expect(verdict).toMatchObject({ kind: 'verdict', version: 'a' });
    expect(verdict?.run).toBe(commandRun?.run);
  });

  it('tells the owner about a decision a pass asked, once, through the configured channel', async () => {
    const { daemonCommandWith } = await import('./index.ts');
    const forge = fakeForge({
      openPullRequests: vi.fn(async () => [
        { number: 7, headSha: 'a', headRef: 'x', draft: false },
      ]),
    });
    const land: Command = {
      name: 'stage:land',
      aliases: [],
      scope: 'forge',
      summary: 'Land',
      options: {},
      run: async (ctx) => {
        ctx.events.record({
          ...{ repo: 'o/r', subject: { kind: 'pull', number: 7 }, version: 'a' },
          kind: 'decision/asked',
          payload: {
            ...{ id: '9f2c', topic: 'verdict', about: 'pull/7', question: 'Accept it?' },
            ...{ options: ['accept'], default: { verb: 'wait' }, where: 'pull/7' },
          },
        });
        return { result: {}, effects: [], exitCode: exitCodes.ok };
      },
      render: () => '',
    };
    const log = openRunLog(':memory:');
    vi.spyOn(log, 'close').mockImplementation(() => undefined);
    const fetch = vi.fn<typeof globalThis.fetch>(async () => new Response());
    const command = daemonCommandWith({
      clone: async () => '/clone',
      forgeFor: async () => forge,
      openLog: () => log,
      writeStatus: async () => undefined,
      fetch,
    });
    const owner =
      'repositories: [o/r]\nnotifications:\n  channels: [{ notifier: webhook, url: https://hooks.example/t }]\n';
    const io = fakeIo({ '/home/user/.config/tolva/config.yml': owner });
    await run(['operate:daemon', '--once', '--loops', 'land'], [command as Command, land], io);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(fetch.mock.calls[0]?.[0]).toBe('https://hooks.example/t');
    expect(log.query({ kind: 'notification' })).toMatchObject([
      { payload: { key: 'decision/9f2c/a', channel: 'webhook', outcome: 'sent' } },
    ]);
    expect(io.out.join('\n')).not.toContain('hooks.example');
  });

  it('refuses a notification channel whose notifier is not registered', async () => {
    const owner = 'repositories: [o/r]\nnotifications:\n  channels: [{ notifier: pager }]\n';
    const io = fakeIo({ '/home/user/.config/tolva/config.yml': owner });
    expect(await run(['operate:daemon', '--once'], [daemonCommand as Command], io)).toBe(2);
    expect(io.err[0]).toContain('no notifier pager');
  });

  it('waits between passes and stops on SIGTERM', async () => {
    const { daemonCommandWith } = await import('./index.ts');
    const forge = fakeForge();
    const io = fakeIo(config);
    const command = daemonCommandWith({
      clone: async () => '/clone',
      forgeFor: async () => forge,
      openLog: () => openRunLog(':memory:'),
      writeStatus: async () => undefined,
    });
    const running = run(['operate:daemon', '--interval', '3600'], [command as Command], io);
    await vi.waitFor(() => expect(forge.openPullRequests).toHaveBeenCalledTimes(1));
    process.emit('SIGTERM');
    expect(await running).toBe(0);
    expect(io.out.at(-1)).toBe('Stopped after 1 pass(es)');
  });
});

describe('ensureClone', () => {
  it('clones once, then fetches and resets to the remote default branch', async () => {
    const { ensureClone } = await import('./clone.ts');
    const { repositoryWithRemote } = await import('@tolva/runtime/git/git.fixtures.ts');
    const { join } = await import('node:path');
    const { remote, root: work, git } = await repositoryWithRemote({ 'a.txt': 'one' });
    const root = await temporaryDirectory('tolva-clones-');
    const path = await ensureClone(root, 'o/r', remote);
    expect(path).toBe(join(root, 'o/r'));
    const { writeFiles } = await import('@tolva/runtime/git/git.fixtures.ts');
    await writeFiles(work, { 'a.txt': 'two' });
    git('commit', '-qam', 'two');
    git('push', '-q', 'origin', 'main');
    await ensureClone(root, 'o/r', remote);
    const { readFile } = await import('node:fs/promises');
    expect(await readFile(join(path, 'a.txt'), 'utf8')).toBe('two');
  });

  it('removes worktrees a killed run left behind', async () => {
    const { ensureClone } = await import('./clone.ts');
    const { repositoryWithRemote, gitIn } = await import('@tolva/runtime/git/git.fixtures.ts');
    const { join } = await import('node:path');
    const { remote } = await repositoryWithRemote({ 'a.txt': 'one' });
    const root = await temporaryDirectory('tolva-clones-');
    const path = await ensureClone(root, 'o/r', remote);
    const { mkdir } = await import('node:fs/promises');
    const { runDir } = await import('@tolva/runtime/storage/temp.ts');
    vi.stubEnv('TOLVA_TMP', await temporaryDirectory('tolva-base-'));
    const run = runDir(process.env, 4_000_000);
    await mkdir(join(run, 'review-x'), { recursive: true });
    const stale = join(run, 'review-x', 'tree');
    gitIn(path)('worktree', 'add', '-q', '-b', 'tolva/improve/x', stale);
    await ensureClone(root, 'o/r', remote);
    expect(gitIn(path)('worktree', 'list').split('\n')).toHaveLength(1);
    vi.unstubAllEnvs();
  });
});
