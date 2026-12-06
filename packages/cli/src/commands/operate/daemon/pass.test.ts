import type { RunEvent } from '@tolva/core';
import { describe, expect, it, vi } from 'vitest';
import { attemptVersion } from '../../stage/build/implement-attempts.ts';
import { memoryReader } from '../../../runtime/history/events.ts';
import { fakeForge } from '../../../runtime/forge/forge.fixtures.ts';
import { commandRun, pull } from './daemon.fixtures.ts';
import { SubjectBusy } from '../../../runtime/locks/subject.ts';
import { runPass, type PassDependencies } from './pass.ts';
import { settledItems } from './settled.ts';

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
    agentRunners: [],
    clone: vi.fn(async (slug: string) => `/clones/${slug}`),
    forgeFor: vi.fn(async () => forge),
    readPolicy: vi.fn(async () => ({})),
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

const commandsOf = (d: PassDependencies) =>
  vi.mocked(d.runCommand).mock.calls.map(([argv, cwd]) => `${cwd}:${argv.slice(0, 2).join(' ')}`);

/** A runCommand that takes a moment and records the most commands running at once, per key. */
function concurrency(keyOf: (argv: string[], cwd: string) => string) {
  const running = new Map<string, number>();
  const peaks = new Map<string, number>();
  const bump = (key: string, by: number) => running.set(key, (running.get(key) ?? 0) + by);
  const runCommand = vi.fn(async (argv: string[], cwd: string) => {
    const keys = ['all', keyOf(argv, cwd)];
    keys.forEach((key) => bump(key, 1));
    keys.forEach((key) => peaks.set(key, Math.max(peaks.get(key) ?? 0, running.get(key) ?? 0)));
    await new Promise((resolve) => setTimeout(resolve, 5));
    keys.forEach((key) => bump(key, -1));
    return { code: 0, output: '{}' };
  });
  return { runCommand, peaks };
}

describe('runPass', () => {
  it('holds each item subject while it runs and leaves a subject another process holds', async () => {
    const held: string[] = [];
    const holdSubject = vi.fn(async (key: string) => {
      if (key === 'o/r#1' && held.length > 0) throw new SubjectBusy(`${key} is being worked on`);
      held.push(key);
      return async () => void held.push(`released ${key}`);
    });
    const { deps: d, events } = deps({ holdSubject });
    await runPass(d);
    expect(held).toEqual(['o/r#1', 'released o/r#1']);
    expect(commandsOf(d)).toEqual(['/clones/o/r:stage:review 1']);
    expect(events).toContainEqual({
      event: 'busy',
      repo: 'o/r',
      pull: 1,
      message: 'o/r#1 is being worked on',
    });
  });

  it('prunes the clone refs of every pull request no longer open, drafts kept', async () => {
    const pruneRefs = vi.fn(async () => ['refs/tolva/pull/9']);
    const { deps: d, events } = deps({ pruneRefs });
    await runPass(d);
    expect(pruneRefs).toHaveBeenCalledWith('/clones/o/r', [1, 2]);
    expect(events).toContainEqual({ event: 'pruned', repo: 'o/r', refs: ['refs/tolva/pull/9'] });
  });

  it('records from the bundle quality:measure wrote, or measures in record when it failed', async () => {
    const recordArgs = async (code: number) => {
      const runCommand = vi.fn(async () => ({ code, output: '{}' }));
      const { deps: d, events } = deps({ loops: ['record'], runCommand });
      await runPass(d);
      return events.find((event) => event.command === 'quality:record')?.args;
    };
    expect(await recordArgs(0)).toEqual(['--json', '--bundle', '/clones/o/r/.git/tolva-measure']);
    expect(await recordArgs(1)).toEqual(['--json']);
  });

  it('reviews then lands each ready pull request of each repository, in its clone', async () => {
    const { deps: d, events } = deps();
    await runPass(d);
    expect(commandsOf(d)).toEqual(['/clones/o/r:stage:review 1', '/clones/o/r:stage:land 1']);
    expect(d.readPolicy).toHaveBeenCalledWith('/clones/o/r');
    expect(events.map((e) => e.event)).toEqual(['pass', 'command', 'command']);
    expect(events[1]).toMatchObject({
      repo: 'o/r',
      pull: 1,
      command: 'stage:review',
      args: ['1', '--json'],
      code: 0,
      envelope: { schema: 'stage:review' },
    });
  });

  it('logs the run id and duration of every item it runs, for its command/run event', async () => {
    const { deps: d, events } = deps({
      loops: ['record'],
      runCommand: vi.fn(async () => ({ code: 0, output: '{}', run: 'r1', durationMs: 4 })),
    });
    await runPass(d);
    expect(events[1]).toMatchObject({ command: 'quality:measure', run: 'r1' });
    expect(events[2]).toMatchObject({
      command: 'quality:record',
      args: ['--json', '--bundle', '/clones/o/r/.git/tolva-measure'],
      run: 'r1',
      durationMs: 4,
    });
  });

  it('records the runtime results only for a repository whose default branch opts in', async () => {
    const recordArgs = async (readRecordRuntime?: PassDependencies['readRecordRuntime']) => {
      const { deps: d, events } = deps({
        loops: ['record'],
        ...(readRecordRuntime && { readRecordRuntime }),
      });
      await runPass(d);
      return events.find((event) => event.command === 'quality:record')?.args;
    };
    const bundle = ['--bundle', '/clones/o/r/.git/tolva-measure'];
    expect(await recordArgs()).toEqual(['--json', ...bundle]);
    expect(await recordArgs(async () => false)).toEqual(['--json', ...bundle]);
    const optedIn = vi.fn(async () => true);
    expect(await recordArgs(optedIn)).toEqual(['--json', '--runtime', ...bundle]);
    expect(optedIn).toHaveBeenCalledWith('/clones/o/r');
  });

  it('keeps going after a repository or a command fails, and stops starting work when asked', async () => {
    const failing = deps({
      repositories: ['o/broken', 'o/r'],
      clone: vi.fn(async (slug: string) =>
        slug === 'o/broken' ? Promise.reject(new Error('no access')) : `/clones/${slug}`,
      ),
      runCommand: vi.fn(async (argv: string[]) =>
        argv[0] === 'stage:review' ? Promise.reject(new Error('boom')) : { code: 0, output: '' },
      ),
    });
    await runPass(failing.deps);
    expect(failing.events[0]).toEqual({ event: 'error', repo: 'o/broken', message: 'no access' });
    expect(failing.events[2]).toEqual({ event: 'error', repo: 'o/r', pull: 1, message: 'boom' });
    expect(failing.deps.runCommand).toHaveBeenCalledTimes(2);
    let calls = 0;
    const stopping = deps({ stopping: () => calls++ > 1 });
    await runPass(stopping.deps);
    expect(stopping.deps.runCommand).toHaveBeenCalledTimes(1);
  });

  it('runs higher tiers first: merges before the record of the default branch', async () => {
    const { deps: d } = deps({ loops: ['record', 'land'] });
    await runPass(d);
    expect(commandsOf(d)).toEqual([
      '/clones/o/r:stage:land 1',
      '/clones/o/r:quality:measure --json',
      '/clones/o/r:quality:record --json',
    ]);
  });

  it('keeps the loop order within a subject: learn before improve, after nothing else', async () => {
    const { deps: d } = deps({ loops: ['improve', 'learn', 'land'] });
    await runPass(d);
    expect(vi.mocked(d.runCommand).mock.calls.map(([argv]) => argv[0])).toEqual([
      'stage:land',
      'stage:learn',
      'stage:improve',
    ]);
  });

  it('runs forge-only items of every repository at once, but merges serially per repository', async () => {
    const { runCommand, peaks } = concurrency((_argv, cwd) => cwd);
    const forge = fakeForge({
      openPullRequests: vi.fn(async () => [
        { number: 1, headSha: 'a', headRef: 'x', draft: false },
        { number: 2, headSha: 'b', headRef: 'y', draft: false },
      ]),
    });
    const repositories = ['o/a', 'o/b', 'o/c'];
    const { deps: d } = deps({
      repositories,
      loops: ['land'],
      runCommand,
      forgeFor: async () => forge,
    });
    await runPass(d);
    expect(runCommand).toHaveBeenCalledTimes(6);
    expect(peaks.get('all')).toBe(3);
    expect(peaks.get('/clones/o/a')).toBe(1);
  });

  it.each([
    ['two agent calls per machine without known runners', 'review', [], 1, 2],
    ['one agent call per runner', 'review', ['claude'], 1, 1],
    ['--jobs worktrees', 'revise', ['claude', 'codex'], 3, 1],
    ['--jobs worktrees, above one', 'improve', [], 2, 2],
  ] as const)('limits %s', async (_name, loop, agentRunners, jobs, peak) => {
    const { runCommand, peaks } = concurrency((argv) => argv[0] ?? '');
    const { deps: d } = deps({
      repositories: ['o/a', 'o/b', 'o/c'],
      loops: [loop],
      agentRunners: [...agentRunners],
      jobs,
      runCommand,
    });
    await runPass(d);
    expect(runCommand).toHaveBeenCalledTimes(3);
    expect(peaks.get('all')).toBe(peak);
  });

  it('runs one item per subject at a time', async () => {
    const { runCommand, peaks } = concurrency((argv, cwd) => `${cwd}#${argv[1]}`);
    const { deps: d } = deps({ loops: ['review', 'revise', 'land'], agentRunners: [], runCommand });
    await runPass(d);
    expect(peaks.get('/clones/o/r#1')).toBe(1);
  });

  it('skips the items admission holds back and runs the rest', async () => {
    const admit = vi.fn((item: { kind: string }) =>
      item.kind === 'review' ? 'over budget' : undefined,
    );
    const { deps: d } = deps({ admit });
    await runPass(d);
    expect(commandsOf(d)).toEqual(['/clones/o/r:stage:land 1']);
    expect(admit).toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'review' }),
      expect.objectContaining({ held: undefined, quota: undefined }),
    );
  });

  it('runs a triggered pass over only the repositories and subjects the triggers name', async () => {
    const forge = fakeForge({
      openPullRequests: vi.fn(async () => [
        { number: 1, headSha: 'a', headRef: 'x', draft: false },
        { number: 3, headSha: 'c', headRef: 'z', draft: false },
      ]),
    });
    const { deps: d } = deps({
      repositories: ['o/r', 'o/other'],
      loops: ['record', 'review', 'land'],
      forgeFor: async () => forge,
    });
    const triggered = new Map([['o/r', [{ kind: 'checks-completed' as const, number: 3 }]]]);
    expect(await runPass(d, triggered)).toEqual([{ slug: 'o/r', path: '/clones/o/r' }]);
    expect(commandsOf(d)).toEqual(['/clones/o/r:stage:review 3', '/clones/o/r:stage:land 3']);
  });

  it('puts the merge-train head that others wait on before other reviews, from the run log', async () => {
    const forge = fakeForge({
      openPullRequests: vi.fn(async () => [
        { number: 1, headSha: 'a', headRef: 'x', draft: false },
        { number: 3, headSha: 'c', headRef: 'z', draft: false },
      ]),
    });
    const read = memoryReader([commandRun('stage:land', pull(1), 't1', { ahead: 3 })]);
    const { deps: d } = deps({ loops: ['review'], forgeFor: async () => forge, read });
    await runPass(d);
    expect(commandsOf(d)).toEqual(['/clones/o/r:stage:review 3', '/clones/o/r:stage:review 1']);
  });

  it('tells admission when the repository is held', async () => {
    const admit = vi.fn(() => undefined);
    const forge = fakeForge({
      hold: vi.fn(async () => 9),
      openPullRequests: vi.fn(async () => [
        { number: 1, headSha: 'a', headRef: 'x', draft: false },
      ]),
    });
    const { deps: d } = deps({ admit, forgeFor: async () => forge });
    await runPass(d);
    expect(admit).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ held: 'held by #9 (tolva:hold)' }),
    );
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

  it.each([
    ['an untriaged idea', [idea(3, [])], [], true],
    ['only ideas that wait for an answer', [idea(3, ['tolva:triage:bug'])], [], false],
    [
      'a person’s command on an idea',
      [idea(3, ['tolva:triage:bug'])],
      [{ kind: 'comment' as const, number: 3, body: '/tolva park', at: '2026-11-30T10:00:00Z' }],
      true,
    ],
    ['no ideas', [], [], false],
  ])('runs triage for %s', async (_name, ideas, comments, runs) => {
    const forge = fakeForge({ openIssues: vi.fn(async () => ideas) });
    const { deps: d } = deps({
      loops: ['triage'],
      triage: true,
      forgeFor: async () => forge,
      comments: () => comments,
    });
    await runPass(d);
    expect(commandsOf(d)).toEqual(runs ? ['/clones/o/r:repo:triage --json'] : []);
  });

  const discussed = '<!-- tolva:discussion round=1 -->\ns\n<!-- tolva:discussion-end -->\n\nIdea';
  const round = { author: 'tolva', body: 'Round 1\n\n<!-- tolva:own -->', createdAt: '2026-11-02' };
  const reply = (author: string) => ({ author, body: 'CSV', createdAt: '2026-11-03' });

  it.each([
    ['a discussion without a round yet', '', [], true],
    ['a discussion waiting for the owners', discussed, [round], false],
    ['an owner’s reply since the last round', discussed, [round, reply('owner')], true],
    ['a reply from someone without write access', discussed, [round, reply('guest')], false],
  ])('runs a Build round for %s', async (_name, body, comments, runs) => {
    const forge = fakeForge({
      openIssues: vi.fn(async () => [idea(5, ['tolva:discussing'], body)]),
      issueComments: vi.fn(async () => comments),
      canWrite: vi.fn(async (who: string) => who === 'owner'),
    });
    const { deps: d } = deps({ loops: ['build'], build: true, forgeFor: async () => forge });
    await runPass(d);
    expect(commandsOf(d)).toEqual(runs ? ['/clones/o/r:stage:build --json'] : []);
  });

  const planned = (state: 'open' | 'closed' = 'open') => ({
    number: 21,
    url: 'u',
    title: 't',
    body: 'x\n<!-- tolva:fingerprint plan/5/csv-writer -->',
    labels: ['tolva:planned'],
    state,
  });

  it.each([
    ['a planned issue ready to implement', [planned()], true],
    ['only closed planned issues', [planned('closed')], false],
  ])('implements for %s', async (_name, labeled, runs) => {
    const forge = fakeForge({ labeledIssues: vi.fn(async () => labeled) });
    const { deps: d } = deps({ loops: ['build'], build: true, forgeFor: async () => forge });
    await runPass(d);
    const argv = vi.mocked(d.runCommand).mock.calls.map(([each]) => each.join(' '));
    expect(argv).toEqual(runs ? ['stage:build --json --implement'] : []);
  });

  const tried = (outcome: string, head: string) =>
    ({
      ...{ id: 'i', run: 'OLD', at: '2026-11-30T09:00:00.000Z', v: 1, repo: 'o/r' },
      ...{ subject: { kind: 'issue', number: 21 }, kind: 'agent/task' },
      version: attemptVersion(planned(), head),
      payload: { stage: 'build-implement', outcome },
    }) as RunEvent;
  const branch = { number: 30, headSha: 'b', headRef: 'tolva/build/5-csv-writer', draft: false };
  const own = { ...branch, headRepo: 'o/r' };
  const fork = { ...branch, headRepo: 'fork/r' };
  const wip = { buildWip: 2 };

  it.each([
    ['an issue tried at its text and the head', [tried('failed', 'h1')], [], false],
    ['an issue tried on an older head', [tried('failed', 'h0')], [], true],
    ['an issue blocked on an older head', [tried('blocked', 'h0')], [], false],
    ['an issue with an open pull request', [], [own], false],
    ['an issue only a fork named a pull request like', [], [fork], true],
    ['an issue only a forge without head repositories names', [], [branch], true],
  ])('proposes no stale implementation for %s', async (_name, events, open, runs) => {
    const forge = fakeForge({
      labeledIssues: vi.fn(async () => [planned()]),
      openPullRequests: vi.fn(async () => open),
    });
    const { deps: d } = deps({
      ...{ loops: ['build'], build: true, forgeFor: async () => forge },
      ...{ read: memoryReader(events), readHead: async () => 'h1', readLimits: async () => wip },
    });
    await runPass(d);
    const argv = vi.mocked(d.runCommand).mock.calls.map(([each]) => each.join(' '));
    expect(argv).toEqual(runs ? ['stage:build --json --implement'] : []);
  });

  const casesRun = (head: string) => commandRun('feature:cases', pull(1), 'T', { head });
  const named = { headSha: 'p', headRef: 'tolva/claim-cases-pr-1', draft: false };
  const proposal = { number: 9, ...named, headRepo: 'o/r' };
  const forked = { number: 10, ...named, headRepo: 'fork/r' };
  const feature = { number: 1, headSha: 'a', headRef: 'x', draft: false };

  it.each([
    ['a pull request while claims have no case', 1, [], [feature], ['1']],
    ['no uncovered claim', 0, [], [feature], []],
    ['a head already checked', 1, [casesRun('a')], [feature], []],
    ['a new head', 1, [casesRun('old')], [feature], ['1']],
    ['it, never a branch named like a proposal', 1, [], [feature, proposal], ['1']],
    ['a fork branch named like a proposal', 1, [], [feature, forked], ['1', '10']],
    ['a pull request when claims are proposed', 0, [], [feature], ['1'], true],
  ])(
    'drafts claim cases for %s',
    async (_name, uncovered, events, open, pulls, propose = false) => {
      const forge = fakeForge({ openPullRequests: vi.fn(async () => open) });
      const { deps: d } = deps({
        ...{ loops: ['cases'], forgeFor: async () => forge, read: memoryReader(events) },
        readUncovered: async () => uncovered,
        readProposeClaims: async () => propose,
      });
      await runPass(d);
      const argv = vi.mocked(d.runCommand).mock.calls.map(([each]) => each.join(' '));
      expect(argv).toEqual(pulls.map((number) => `feature:cases --pr ${number} --json`));
    },
  );
});

function idea(number: number, labels: string[], body = '') {
  const all = ['tolva:idea', ...labels];
  return { number, url: 'u', title: 't', body, labels: all, state: 'open' as const };
}

describe('runPass with settled items', () => {
  const settledDeps = (base: { head: string }) =>
    deps({ settled: settledItems(), readHead: async () => base.head });

  it('leaves pull items answered on the same head and base in a sweep, not in a triggered pass', async () => {
    const base = { head: 'b1' };
    const { deps: d, events } = settledDeps(base);
    await runPass(d);
    await runPass(d);
    expect(commandsOf(d)).toEqual(['/clones/o/r:stage:review 1', '/clones/o/r:stage:land 1']);
    expect(events).toContainEqual({ event: 'settled', repo: 'o/r', items: 2 });
    const pullUpdated = { kind: 'pull-updated' as const, number: 1, head: true };
    await runPass(d, new Map([['o/r', [pullUpdated]]]));
    expect(vi.mocked(d.runCommand)).toHaveBeenCalledTimes(4);
  });

  it('runs the items again once the default branch moved', async () => {
    const base = { head: 'b1' };
    const { deps: d } = settledDeps(base);
    await runPass(d);
    base.head = 'b2';
    await runPass(d);
    expect(vi.mocked(d.runCommand)).toHaveBeenCalledTimes(4);
  });
});
