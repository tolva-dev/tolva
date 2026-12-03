import { describe, expect, it } from 'vitest';
import type { RunEvent } from '@tolva/core';
import type { CommandContext } from '../../../runtime/cli/command.ts';
import { fakeForge } from '../../../runtime/forge/forge.fixtures.ts';
import { repositoryWithRemote } from '../../../runtime/git/git.fixtures.ts';
import { eventRecorder, memoryReader } from '../../../runtime/history/events.ts';
import { recordOutcomes } from './outcomes.ts';

const improveBody = '<!-- tolva:improve rule=unused/export fingerprints=a -->';

async function recorded(closed: unknown[], earlier: RunEvent[] = []) {
  const { root, git } = await repositoryWithRemote({ 'a.txt': 'a' });
  const merge = git('rev-parse', 'HEAD');
  git('commit', '-q', '--allow-empty', '-m', `Revert "x"\n\nThis reverts commit ${merge}.`);
  const events: RunEvent[] = [];
  const recorder = eventRecorder(
    (event) => events.push(event),
    'r',
    undefined,
    memoryReader(earlier),
  );
  const forge = fakeForge({
    closedPullRequests: async () =>
      closed.map((each) => ({ ...(each as object), mergeCommit: merge })) as never,
  });
  await recordOutcomes({ cwd: root, events: recorder } as CommandContext, forge, []);
  return events.flatMap((event) =>
    event.kind === 'pull/outcome' ? [[event.subject.number, event.payload] as const] : [],
  );
}

const pull = (
  number: number,
  merged: boolean,
  headRef = 'feature',
  body = '',
  headRepo = 'o/r',
) => ({
  number,
  headRef,
  headRepo,
  body,
  merged,
  closedAt: '2000-01-01T00:00:00Z',
  author: 'someone',
});

describe('recordOutcomes', () => {
  it('records merges with their origin and rule, closes, and reverts by a commit on HEAD', async () => {
    const events = await recorded([
      pull(5, true, 'tolva/improve/unused-export', improveBody),
      pull(6, false),
    ]);
    expect(events).toMatchObject([
      [5, { outcome: 'merged', origin: 'improve', rule: 'unused/export' }],
      [6, { outcome: 'closed', origin: 'human' }],
      [5, { outcome: 'reverted', origin: 'improve', by: { commit: expect.any(String) } }],
    ]);
  });

  it('records a fork pull request named like an improvement as a person’s, without its rule', async () => {
    const events = await recorded([
      pull(7, false, 'tolva/improve/unused-export', improveBody, 'fork/r'),
      pull(8, false, 'tolva/build/x', '', 'fork/r'),
    ]);
    expect(events).toEqual([
      [7, expect.objectContaining({ outcome: 'closed', origin: 'human' })],
      [8, expect.objectContaining({ outcome: 'closed', origin: 'human' })],
    ]);
    expect(events[0]?.[1]).not.toHaveProperty('rule');
  });

  it('records nothing it recorded before', async () => {
    const first = await recorded([pull(6, false)]);
    const earlier = first.map(([number, payload]) => ({
      repo: 'o/r',
      subject: { kind: 'pull', number },
      kind: 'pull/outcome',
      payload,
    })) as unknown as RunEvent[];
    expect(await recorded([pull(6, false)], earlier)).toEqual([]);
  });
});
