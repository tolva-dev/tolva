import { describe, expect, it, vi } from 'vitest';
import { exitCodes, type Command } from '../../../runtime/cli/command.ts';
import { fakeForge } from '../../../runtime/forge/forge.fixtures.ts';
import { fakeIo } from '../../../runtime/cli/io.fixtures.ts';
import { run } from '../../../runtime/cli/run.ts';
import { openRunLog } from '../../../runtime/history/run-log.ts';
import { daemonCommand } from './index.ts';
import { runPass, type PassDependencies } from './pass.ts';

function deps(overrides: Partial<PassDependencies> = {}) {
  const events: Record<string, unknown>[] = [];
  const forge = fakeForge({
    openPullRequests: vi.fn(async () => [
      { number: 1, headSha: 'a', headRef: 'x', draft: false },
      { number: 2, headSha: 'b', headRef: 'y', draft: true },
    ]),
  });
  const base: PassDependencies = {
    repositories: ['o/r'],
    loops: ['review', 'land'],
    jobs: 1,
    dryRun: false,
    clone: vi.fn(async (slug: string) => `/clones/${slug}`),
    forgeFor: vi.fn(async () => forge),
    runCommand: vi.fn(async (argv: string[]) => ({
      code: 0,
      output: JSON.stringify({ schema: argv[0] }),
    })),
    log: (event) => events.push(event),
    stopping: () => false,
    ...overrides,
  };
  return { deps: base, events };
}

describe('runPass', () => {
  it('reviews then lands each ready pull request of each repository, in its clone', async () => {
    const { deps: d, events } = deps();
    await runPass(d);
    expect(vi.mocked(d.runCommand).mock.calls).toEqual([
      [['stage:review', '1', '--json'], '/clones/o/r'],
      [['stage:land', '1', '--json'], '/clones/o/r'],
    ]);
    expect(events.map((e) => e.event)).toEqual(['pass', 'command', 'command']);
    expect(events[1]).toMatchObject({
      repo: 'o/r',
      pull: 1,
      command: 'stage:review',
      code: 0,
      envelope: { schema: 'stage:review' },
    });
  });

  it('keeps going after a repository fails, and stops between steps when asked', async () => {
    const failing = deps({
      repositories: ['o/broken', 'o/r'],
      clone: vi.fn(async (slug: string) =>
        slug === 'o/broken' ? Promise.reject(new Error('no access')) : `/clones/${slug}`,
      ),
    });
    await runPass(failing.deps);
    expect(failing.events[0]).toEqual({ event: 'error', repo: 'o/broken', message: 'no access' });
    expect(failing.deps.runCommand).toHaveBeenCalledTimes(2);
    let calls = 0;
    const stopping = deps({ stopping: () => calls++ > 1 });
    await runPass(stopping.deps);
    expect(stopping.deps.runCommand).toHaveBeenCalledTimes(1);
  });

  it('records the default branch once per repository before working on pull requests', async () => {
    const { deps: d } = deps({ loops: ['record', 'land'] });
    await runPass(d);
    expect(vi.mocked(d.runCommand).mock.calls.map(([argv]) => argv[0])).toEqual([
      'quality:record',
      'stage:land',
    ]);
  });

  it('works on several repositories at once with --jobs, one command at a time per repository', async () => {
    const running = new Map<string, number>();
    let peak = 0;
    const runCommand = vi.fn(async (_argv: string[], cwd: string) => {
      running.set(cwd, (running.get(cwd) ?? 0) + 1);
      peak = Math.max(
        peak,
        [...running.values()].reduce((sum, n) => sum + n, 0),
      );
      expect(running.get(cwd)).toBe(1);
      await new Promise((resolve) => setTimeout(resolve, 5));
      running.set(cwd, (running.get(cwd) ?? 1) - 1);
      return { code: 0, output: '{}' };
    });
    const { deps: d } = deps({
      repositories: ['o/a', 'o/b', 'o/c'],
      loops: ['review', 'land'],
      jobs: 2,
      runCommand,
    });
    await runPass(d);
    expect(runCommand).toHaveBeenCalledTimes(6);
    expect(peak).toBe(2);
  });

  it('runs improve once per repository after the pull request loops', async () => {
    const { deps: d } = deps({ loops: ['improve', 'learn', 'land'] });
    await runPass(d);
    expect(vi.mocked(d.runCommand).mock.calls.map(([argv]) => argv[0])).toEqual([
      'stage:land',
      'stage:learn',
      'stage:improve',
    ]);
  });

  it('passes --dry-run on to every command', async () => {
    const { deps: d } = deps({ loops: ['land'], dryRun: true });
    await runPass(d);
    expect(vi.mocked(d.runCommand).mock.calls[0]?.[0]).toEqual([
      'stage:land',
      '1',
      '--json',
      '--dry-run',
    ]);
  });

  it('logs raw output that is not JSON', async () => {
    const { deps: d, events } = deps({
      loops: ['land'],
      runCommand: vi.fn(async () => ({ code: 2, output: 'tolva: boom' })),
    });
    await runPass(d);
    expect(events[1]).toMatchObject({ code: 2, envelope: 'tolva: boom' });
  });
});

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
    const command = daemonCommandWith({ clone, forgeFor: async () => forge, openLog: () => log });
    expect(
      await run(['operate:daemon', '--once', '--loops', 'land'], [command as Command], io),
    ).toBe(0);
    expect(clone).toHaveBeenCalledWith('/cache/tolva/clones', 'o/r');
    const lines = io.out.slice(0, -1).map((line) => JSON.parse(line));
    expect(lines.map((line) => line.event)).toEqual(['pass', 'command']);
    expect(lines[1]).toMatchObject({ pull: 7, command: 'stage:land', code: 2 });
    expect(io.out.at(-1)).toBe('Stopped after 1 pass(es)');
    expect(log.query({})).toMatchObject([
      {
        repo: 'o/r',
        subject: { kind: 'pull', number: 7 },
        kind: 'command/run',
        payload: { command: 'stage:land', args: ['7', '--json'], code: 2 },
      },
    ]);
    expect(close).toHaveBeenCalled();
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
    });
    const io = fakeIo(config);
    await run(['operate:daemon', '--once', '--loops', 'land'], [command as Command, land], io);
    const [commandRun, verdict] = log.query({});
    expect(commandRun).toMatchObject({ kind: 'command/run', payload: { code: 0 } });
    expect(commandRun?.payload).toHaveProperty('durationMs');
    expect(verdict).toMatchObject({ kind: 'verdict', version: 'a' });
    expect(verdict?.run).toBe(commandRun?.run);
  });

  it('waits between passes and stops on SIGTERM', async () => {
    const { daemonCommandWith } = await import('./index.ts');
    const forge = fakeForge();
    const io = fakeIo(config);
    const command = daemonCommandWith({
      clone: async () => '/clone',
      forgeFor: async () => forge,
      openLog: () => openRunLog(':memory:'),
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
    const { repositoryWithRemote } = await import('../../../runtime/git/git.fixtures.ts');
    const { mkdtemp } = await import('node:fs/promises');
    const { tmpdir } = await import('node:os');
    const { join } = await import('node:path');
    const { remote, root: work, git } = await repositoryWithRemote({ 'a.txt': 'one' });
    const root = await mkdtemp(join(tmpdir(), 'tolva-clones-'));
    const path = await ensureClone(root, 'o/r', remote);
    expect(path).toBe(join(root, 'o/r'));
    const { writeFiles } = await import('../../../runtime/git/git.fixtures.ts');
    await writeFiles(work, { 'a.txt': 'two' });
    git('commit', '-qam', 'two');
    git('push', '-q', 'origin', 'main');
    await ensureClone(root, 'o/r', remote);
    const { readFile } = await import('node:fs/promises');
    expect(await readFile(join(path, 'a.txt'), 'utf8')).toBe('two');
  });

  it('removes worktrees a killed run left behind', async () => {
    const { ensureClone } = await import('./clone.ts');
    const { repositoryWithRemote, gitIn } = await import('../../../runtime/git/git.fixtures.ts');
    const { mkdtemp } = await import('node:fs/promises');
    const { tmpdir } = await import('node:os');
    const { join } = await import('node:path');
    const { remote } = await repositoryWithRemote({ 'a.txt': 'one' });
    const root = await mkdtemp(join(tmpdir(), 'tolva-clones-'));
    const path = await ensureClone(root, 'o/r', remote);
    const stale = join(await mkdtemp(join(tmpdir(), 'tolva-review-')), 'tree');
    gitIn(path)('worktree', 'add', '-q', '-b', 'tolva/improve/x', stale);
    await ensureClone(root, 'o/r', remote);
    expect(gitIn(path)('worktree', 'list').split('\n')).toHaveLength(1);
  });
});
