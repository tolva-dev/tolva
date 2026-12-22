import { describe, expect, it, vi } from 'vitest';
import { fakeForge } from '@tolva/runtime/forge/forge.fixtures.ts';
import { repositoryWithRemote } from '@tolva/runtime/git/git.fixtures.ts';
import { fakeIo } from '@tolva/runtime/cli/io.fixtures.ts';
import { run } from '@tolva/runtime/cli/run.ts';
import { improveMarker, matchesQuery, type EventQuery, type RunEvent } from '@tolva/core';
import type { ClosedPullRequest } from '@tolva/forge';
import { lessonsFrom } from './compile.ts';
import { withIgnores } from './config-edit.ts';
import { learnCommand } from './index.ts';

function declined(
  number: number,
  rule: string,
  fingerprints: string[],
  closedAt = '2026-11-20T00:00:00Z',
  headRepo = 'o/r',
): ClosedPullRequest {
  const headRef = `tolva/improve/${rule.replace('/', '-')}`;
  return {
    number,
    headRef,
    headRepo,
    body: `${improveMarker({ rule, fingerprints })}\nImproves`,
    merged: false,
    closedAt,
  };
}

describe('lessonsFrom', () => {
  it('says why Verify rejected an improvement Land closed', () => {
    const rejected = new Map([
      [1, 'tolva/verify rejected it: `coverage/lines` before 99.2 %, after 99.2 %'],
    ]);
    expect(lessonsFrom([declined(1, 'a/one', ['f1'])], [], rejected)).toEqual([
      {
        rule: 'a/one',
        fingerprint: 'f1',
        reason:
          'improvement closed unmerged: #1 (tolva/verify rejected it: `coverage/lines` before 99.2 %, after 99.2 %)',
      },
    ]);
  });

  it('ignores the fingerprints of one declined improvement and the whole rule after two', () => {
    const closed = [
      declined(1, 'a/one', ['f1', 'f2']),
      declined(2, 'b/two', ['f3']),
      declined(3, 'b/two', ['f4']),
    ];
    expect(lessonsFrom(closed, [])).toEqual([
      { rule: 'a/one', fingerprint: 'f1', reason: 'improvement closed unmerged: #1' },
      { rule: 'a/one', fingerprint: 'f2', reason: 'improvement closed unmerged: #1' },
      { rule: 'b/two', reason: 'improvements closed unmerged: #2, #3' },
    ]);
  });

  it('skips merged, known, and already-decided improvements', () => {
    const learned = {
      number: 9,
      headRef: 'tolva/learn/improve',
      body: '',
      merged: false,
      closedAt: '2026-11-25T00:00:00Z',
    };
    const closed = [
      { ...declined(1, 'a/one', ['f1']), merged: true },
      declined(2, 'c/three', ['f5']),
      declined(4, 'd/four', ['f6'], '2026-11-24T00:00:00Z'),
      declined(5, 'e/five', ['f7'], '2026-11-26T00:00:00Z'),
      learned,
    ];
    expect(lessonsFrom(closed, [{ fingerprint: 'f5' }])).toEqual([
      { rule: 'e/five', fingerprint: 'f7', reason: 'improvement closed unmerged: #5' },
    ]);
  });
});

describe('withIgnores', () => {
  it('appends to an existing list and keeps the rest of the config', () => {
    const existing = '# tolva\nimprove:\n  wip: 1\n  ignore:\n    - rule: x/y\n';
    const updated = withIgnores(existing, [{ rule: 'a/b', fingerprint: 'f', reason: 'r' }]);
    expect(updated).toBe(
      '# tolva\nimprove:\n  wip: 1\n  ignore:\n    - rule: x/y\n    - rule: a/b\n      fingerprint: f\n      reason: r\n',
    );
    expect(withIgnores(undefined, [{ rule: 'a/b' }])).toBe(
      'improve:\n  ignore:\n    - rule: a/b\n',
    );
    expect(withIgnores('land: []\n', [{ rule: 'a/b' }])).toBe(
      'land: []\nimprove:\n  ignore:\n    - rule: a/b\n',
    );
  });
});

describe('stage:learn', () => {
  it('pushes the ignore entries to a learn branch and opens a pull request', async () => {
    const { root, git } = await repositoryWithRemote({
      '.tolva/config.yml': 'improve:\n  wip: 1\n',
    });
    const forge = fakeForge({
      closedPullRequests: vi.fn(async () => [declined(4, 'a/one', ['f1'])]),
      createPullRequest: vi.fn(async () => ({ number: 5, url: 'pull/5' })),
    });
    const io = fakeIo({}, { cwd: root });
    expect(
      await run(['stage:learn', '--json'], [learnCommand(async () => forge)] as never, io),
    ).toBe(0);
    const envelope = JSON.parse(io.out.join('\n'));
    expect(envelope.result).toMatchObject({ outcome: 'opened', url: 'pull/5' });
    expect(envelope.effects).toMatchObject([
      { kind: 'push', target: 'tolva/learn/improve', applied: true },
      { kind: 'pull-request', target: 'tolva/learn/improve', applied: true, ref: 'pull/5' },
    ]);
    expect(git('log', '-1', '--format=%an', 'origin/tolva/learn/improve')).toBe('tolva');
    expect(git('show', 'origin/tolva/learn/improve:.tolva/config.yml')).toContain(
      'fingerprint: f1',
    );
    expect(vi.mocked(forge.createPullRequest).mock.calls[0]?.[0].body).toContain('`f1` of `a/one`');
  });

  it('proposes ignoring the fingerprints of a candidate the fix agent declined', async () => {
    const { root, git } = await repositoryWithRemote({
      '.tolva/config.yml': 'improve:\n  wip: 1\n',
    });
    const forge = fakeForge({
      createPullRequest: vi.fn(async () => ({ number: 6, url: 'pull/6' })),
    });
    const payload = {
      rule: 'unused/file',
      fingerprints: ['u1'],
      outcome: 'declined' as const,
      reason: 'the agent declined: a test fixture read by walking the folder',
    };
    const declinedEvent: RunEvent = {
      ...{ id: '1', run: 'r', at: '2026-11-20T00:00:00.000Z', v: 1, repo: 'o/r' },
      ...{ subject: { kind: 'repository' }, version: 'c1', kind: 'improve/declined', payload },
    };
    const history = (query: EventQuery) => [declinedEvent].filter((e) => matchesQuery(e, query));
    const io = fakeIo({}, { cwd: root, history });
    await run(['stage:learn', '--json'], [learnCommand(async () => forge)] as never, io);
    expect(JSON.parse(io.out.join('\n')).result).toMatchObject({
      outcome: 'opened',
      entries: [{ rule: 'unused/file', fingerprint: 'u1', reason: payload.reason }],
    });
    expect(git('show', 'origin/tolva/learn/improve:.tolva/config.yml')).toContain(
      'fingerprint: u1',
    );
  });

  it('waits while a learn pull request is open, and plans on --dry-run', async () => {
    const learning = { number: 1, headSha: 'a', headRef: 'tolva/learn/improve', draft: false };
    const open = [{ ...learning, headRepo: 'o/r' }];
    const closedPullRequests = vi.fn(async () => [declined(4, 'a/one', ['f1'])]);
    const busy = fakeIo();
    await run(
      ['stage:learn', '--json'],
      [
        learnCommand(async () =>
          fakeForge({ openPullRequests: vi.fn(async () => open), closedPullRequests }),
        ),
      ] as never,
      busy,
    );
    expect(JSON.parse(busy.out.join('\n')).result.outcome).toBe('idle');
    const planned = fakeIo();
    await run(
      ['stage:learn', '--dry-run'],
      [learnCommand(async () => fakeForge({ closedPullRequests }))] as never,
      planned,
    );
    expect(planned.out.join('\n')).toContain('planned: would open a pull request\n`f1` of `a/one`');
  });

  it('learns nothing from an improvement closed to be split, and why one stayed undecided', async () => {
    const event = (pull: number, outcome: 'oversized' | 'undecided', fingerprints: string[]) => ({
      ...{ id: `${pull}`, run: 'r', at: '2026-11-20T00:00:00.000Z', v: 1, repo: 'o/r' },
      ...{ subject: { kind: 'repository' }, version: 'c1', kind: 'improve/declined' },
      payload: { rule: `a/${pull}`, fingerprints, outcome, reason: 'why', pull },
    });
    const events = [event(533, 'oversized', ['f1', 'f2']), event(490, 'undecided', ['f3'])];
    const history = (query: EventQuery) =>
      (events as RunEvent[]).filter((e) => matchesQuery(e, query));
    const closed = [declined(533, 'a/533', ['f1', 'f2']), declined(490, 'a/490', ['f3'])];
    const io = fakeIo({}, { history });
    await run(
      ['stage:learn', '--json', '--dry-run'],
      [
        learnCommand(async () => fakeForge({ closedPullRequests: vi.fn(async () => closed) })),
      ] as never,
      io,
    );
    expect(JSON.parse(io.out.join('\n')).result.entries).toEqual([
      {
        rule: 'a/490',
        fingerprint: 'f3',
        reason: 'improvement closed unmerged: #490 (closed undecided: why)',
      },
    ]);
  });

  it('learns nothing from fork pull requests named like improvements or a learn branch', async () => {
    const forked = declined(4, 'a/one', ['f1'], '2026-11-20T00:00:00Z', 'fork/r');
    const learning = { number: 1, headSha: 'a', headRef: 'tolva/learn/improve', draft: false };
    const open = vi.fn(async () => [{ ...learning, headRepo: 'fork/r' }]);
    const closed = vi.fn(async () => [forked]);
    const io = fakeIo();
    await run(
      ['stage:learn', '--json'],
      [
        learnCommand(async () => fakeForge({ openPullRequests: open, closedPullRequests: closed })),
      ] as never,
      io,
    );
    expect(JSON.parse(io.out.join('\n')).result).toMatchObject({
      outcome: 'idle',
      detail: 'no improvement was closed unmerged or declined since the last lesson',
    });
  });
});
