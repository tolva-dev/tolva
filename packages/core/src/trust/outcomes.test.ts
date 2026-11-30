import { describe, expect, it } from 'vitest';
import { outcomeEvents, type ClosedPull } from './outcomes.ts';
import { revertedShas, type BranchCommit } from './reverts.ts';
import { outcome } from './trust.fixtures.ts';

const merged: ClosedPull = {
  number: 5,
  merged: true,
  closedAt: '2026-11-10T00:00:00Z',
  origin: 'improve',
  rule: 'unused/export',
  mergeCommit: 'abcdef1234567890',
};
const closed: ClosedPull = {
  number: 6,
  merged: false,
  closedAt: '2026-11-11T00:00:00Z',
  origin: 'dependency',
};
const revertCommit: BranchCommit = {
  sha: 'ffff',
  at: '2026-11-12T00:00:00Z',
  message: 'Revert "Remove unused export"\n\nThis reverts commit abcdef1234567890.',
};
const revertPull: ClosedPull = {
  number: 7,
  merged: true,
  closedAt: '2026-11-13T00:00:00Z',
  origin: 'human',
  reverts: 5,
};

const summary = (pulls: ClosedPull[], commits: BranchCommit[] = [], recorded = []) =>
  outcomeEvents('o/r', pulls, commits, recorded).map((event) =>
    event.kind === 'pull/outcome'
      ? `${event.subject.number} ${event.payload.outcome} ${JSON.stringify(event.payload.by ?? {})}`
      : '',
  );

describe('outcomeEvents', () => {
  it.each<[string, ClosedPull[], BranchCommit[], string[]]>([
    ['a merge and a close', [merged, closed], [], ['5 merged {}', '6 closed {}']],
    [
      'a revert by a commit trailer',
      [merged],
      [revertCommit],
      ['5 merged {}', '5 reverted {"commit":"ffff"}'],
    ],
    [
      'a revert by a revert pull request',
      [merged, revertPull],
      [],
      ['5 merged {}', '7 merged {}', '5 reverted {"pull":7}'],
    ],
    [
      'both signs of one revert, once',
      [merged, revertPull],
      [revertCommit],
      ['5 merged {}', '7 merged {}', '5 reverted {"commit":"ffff"}'],
    ],
    [
      'a trailer naming a commit no pull request merged',
      [merged],
      [{ ...revertCommit, message: 'This reverts commit 1234567.' }],
      ['5 merged {}'],
    ],
    [
      'a revert of a pull request closed unmerged',
      [closed, { ...revertPull, reverts: 6 }],
      [],
      ['6 closed {}', '7 merged {}'],
    ],
  ])('records %s', (_, pulls, commits, expected) => {
    expect(summary(pulls, commits)).toEqual(expected);
  });

  it('skips outcomes already recorded', () => {
    const recorded = [outcome('o/r', 5, { outcome: 'merged', origin: 'improve', at: 't' })];
    const events = outcomeEvents('o/r', [merged], [revertCommit], recorded);
    expect(events.map((event) => event.payload)).toEqual([
      {
        outcome: 'reverted',
        origin: 'improve',
        rule: 'unused/export',
        at: '2026-11-12T00:00:00Z',
        commit: 'abcdef1234567890',
        by: { commit: 'ffff' },
      },
    ]);
  });

  it('binds a merge to its commit', () => {
    expect(outcomeEvents('o/r', [merged], [], [])[0]).toMatchObject({
      subject: { kind: 'pull', number: 5 },
      version: 'abcdef1234567890',
      payload: { outcome: 'merged', rule: 'unused/export', at: '2026-11-10T00:00:00Z' },
    });
  });
});

describe('revertedShas', () => {
  it.each<[string, string[]]>([
    ['This reverts commit abcdef1.', ['abcdef1']],
    ['This reverts commit abcdef1, reversing\nchanges made to 1234567.', ['abcdef1']],
    ['This reverts commit abc.', []],
    ['This reverts commit 1111111.\nThis reverts commit 2222222.', ['1111111', '2222222']],
    ['Revert "x"', []],
  ])('reads %j', (message, expected) => {
    expect(revertedShas(message)).toEqual(expected);
  });
});
