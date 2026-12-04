import type { ClosedPullRequest, Issue, OpenPullRequest } from '@tolva/forge';
import { describe, expect, it, vi } from 'vitest';
import { fakeIo } from '../../../runtime/cli/io.fixtures.ts';
import { run } from '../../../runtime/cli/run.ts';
import { fakeForge } from '../../../runtime/forge/forge.fixtures.ts';
import { repositoryWithRemote } from '../../../runtime/git/git.fixtures.ts';
import { approvedBody } from './build.fixtures.ts';
import { discussionsDue } from './due.ts';
import { buildCommand } from './index.ts';

const files = {
  '.tolva/features/order-cancel.md':
    '---\nid: order-cancel\nstatus: invariant\n---\n# Cancel an order\n\n## Claims\n\n- cancels\n',
};

const branch = 'tolva/build/features-5';
const closed = {
  number: 8,
  headRef: branch,
  headRepo: 'o/r',
  body: '',
  merged: false,
  closedAt: '',
};

function idea(extra: string[] = [], body = approvedBody()): Issue {
  const labels = ['tolva:idea', 'tolva:discussing', 'tolva:spec-approved', ...extra];
  return { number: 5, url: 'u/5', title: 'Export orders', body, labels, state: 'open' };
}

function forgeWith(issue: Issue, open: OpenPullRequest[] = [], closed: ClosedPullRequest[] = []) {
  return fakeForge({
    openIssues: vi.fn(async (label: string) => (label === 'tolva:spec-approved' ? [issue] : [])),
    issue: vi.fn(async () => ({ ...issue, pull: false })),
    openPullRequests: vi.fn(async () => open),
    closedPullRequests: vi.fn(async () => closed),
    createPullRequest: vi.fn(async () => ({ number: 8, url: 'pull/8' })),
  });
}

describe('stage:build on an approved idea', () => {
  it('opens a pull request adding the spec’s features, then labels the idea', async () => {
    const forge = forgeWith(idea());
    const { envelope, git } = await build(forge);
    expect(envelope.result.ideas).toEqual([
      {
        number: 5,
        outcome: 'features-proposed',
        pull: 8,
        spec: expect.stringMatching(/^[0-9a-f]{12}$/),
      },
    ]);
    expect(envelope.effects.map((effect: { kind: string }) => effect.kind)).toEqual([
      'push',
      'pull-request',
      'label',
    ]);
    expect(git('log', '-1', '--format=%an%n%s', `origin/${branch}`)).toBe(
      'tolva\nfeat(tolva): goal features for #5',
    );
    expect(git('show', `origin/${branch}:.tolva/features/order-export.md`)).toContain(
      'status: goal',
    );
    const cancel = git('show', `origin/${branch}:.tolva/features/order-cancel.md`);
    expect(cancel).toContain('status: invariant');
    expect(cancel).toContain('- cancels\n- emails the owner');
    const input = vi.mocked(forge.createPullRequest).mock.calls[0]?.[0];
    expect(input).toMatchObject({ head: branch, base: 'main' });
    expect(input?.body).toContain('**Scope**: The orders list.');
    expect(input?.body).toContain('Refs #5');
    expect(forge.addLabels).toHaveBeenCalledWith(5, ['tolva:features-proposed'], 'issue');
  });

  it('labels the idea when its pull request is open but unlabeled, and waits once labeled', async () => {
    const open = [{ number: 8, headSha: 'a', headRef: branch, headRepo: 'o/r', draft: false }];
    const unlabeled = forgeWith(idea(), open);
    expect((await build(unlabeled)).envelope.result.ideas).toEqual([
      { number: 5, outcome: 'features-proposed', pull: 8 },
    ]);
    expect(unlabeled.createPullRequest).not.toHaveBeenCalled();
    const labeled = forgeWith(idea(['tolva:features-proposed']), open);
    expect((await build(labeled)).envelope.result.ideas[0]).toMatchObject({
      outcome: 'waiting',
      pull: 8,
    });
    expect(labeled.addLabels).not.toHaveBeenCalled();
  });

  it('comments on the idea once its pull request merged', async () => {
    const merged = [{ ...closed, merged: true }];
    const forge = forgeWith(idea(['tolva:features-proposed']), [], merged);
    const { envelope } = await build(forge);
    expect(envelope.result.ideas).toEqual([{ number: 5, outcome: 'features-merged', pull: 8 }]);
    expect(forge.addLabels).toHaveBeenCalledWith(5, ['tolva:features-goal'], 'issue');
    expect(forge.removeLabel).toHaveBeenCalledWith(5, 'tolva:features-proposed', 'issue');
    const comment = vi.mocked(forge.comment).mock.calls[0]?.[1] ?? '';
    expect(comment).toContain('#8 merged');
    expect(comment).toContain('`order-export`, `order-cancel`');
    expect(comment).toContain('Planning the spec into issues comes next');
  });

  it('proposes again over a fork pull request named like its branch, open or merged', async () => {
    const open = [{ number: 9, headSha: 'a', headRef: branch, headRepo: 'fork/r', draft: false }];
    const merged = [{ ...closed, number: 9, headRepo: 'fork/r', merged: true }];
    const forge = forgeWith(idea(['tolva:features-proposed']), open, merged);
    expect((await build(forge)).envelope.result.ideas[0]).toMatchObject({
      number: 5,
      outcome: 'features-proposed',
    });
    expect(forge.addLabels).not.toHaveBeenCalledWith(5, ['tolva:features-goal']);
    expect(await discussionsDue(forgeWith(idea(['tolva:features-proposed']), open))).toBe(1);
  });

  it('plans on --dry-run and skips a summary edited since the approval', async () => {
    const planned = forgeWith(idea());
    const { envelope } = await build(planned, '--dry-run');
    expect(envelope.result.ideas[0]).toMatchObject({ outcome: 'planned' });
    expect(envelope.effects).toMatchObject([
      { kind: 'push', applied: false },
      { kind: 'pull-request', applied: false },
    ]);
    expect(planned.createPullRequest).not.toHaveBeenCalled();
    const edited = forgeWith(idea([], approvedBody().replace('exports CSV', 'exports PDF')));
    expect((await build(edited)).envelope.result.ideas[0]).toMatchObject({
      outcome: 'skipped',
      reason: 'the spec draft in the body does not match its revision',
    });
  });

  it('counts approved ideas due a step for the daemon', async () => {
    const open = [{ number: 8, headSha: 'a', headRef: branch, headRepo: 'o/r', draft: false }];
    expect(await discussionsDue(forgeWith(idea()))).toBe(1);
    expect(await discussionsDue(forgeWith(idea(['tolva:features-proposed']), open))).toBe(0);
  });
});

async function build(forge: ReturnType<typeof fakeForge>, ...argv: string[]) {
  const { root, git } = await repositoryWithRemote(files);
  const io = fakeIo({}, { cwd: root });
  const command = buildCommand(async () => forge, (() => ({})) as never);
  const code = await run(['stage:build', '--json', ...argv], [command] as never, io);
  expect(code).toBe(0);
  return { envelope: JSON.parse(io.out.join('\n')), git };
}
