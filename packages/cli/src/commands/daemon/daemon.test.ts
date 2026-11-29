import { describe, expect, it, vi } from 'vitest';
import { exitCodes, type Command } from '../../command.ts';
import { fakeForge } from '../../forge.fixtures.ts';
import { fakeIo } from '../../io.fixtures.ts';
import { run } from '../../run.ts';
import { daemonCommand } from './index.ts';
import { runPass, type PassDependencies } from './pass.ts';

function deps(overrides: Partial<PassDependencies> = {}) {
  const events: Record<string, unknown>[] = [];
  const forge = fakeForge({
    openPullRequests: vi.fn(async () => [
      { number: 1, headSha: 'a', draft: false },
      { number: 2, headSha: 'b', draft: true },
    ]),
  });
  const base: PassDependencies = {
    repositories: ['o/r'],
    loops: ['review', 'land'],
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
    expect(configured.err[0]).toContain('unknown loops: merge; use review, revise, land');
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
