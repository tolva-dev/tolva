import { describe, expect, it } from 'vitest';
import { workItem, type WorkKind } from '@tolva/core';
import { admits, claimsOf } from './limits.ts';
import { propose } from './propose.ts';

const item = (kind: WorkKind) =>
  workItem({
    repo: 'o/r',
    subject: { kind: 'pull', number: 1 },
    kind,
    version: 'h',
    facts: {},
    source: { trigger: 'sweep' },
  });

const limits = { agents: 2, perRunner: 1, worktrees: 1 };

describe('claimsOf', () => {
  it.each([
    ['merge', ['train:o/r']],
    ['review', ['agent', 'agent:claude', 'agent:codex']],
    ['revise', ['worktree', 'agent', 'agent:claude']],
    ['improve', ['worktree', 'agent', 'agent:claude']],
    ['record', []],
  ] as const)('%s claims %j', (kind, claims) => {
    expect(claimsOf(item(kind), ['claude', 'codex'])).toEqual(claims);
  });
});

describe('admits', () => {
  it.each([
    [['train:o/r'], [], true],
    [['train:o/r'], [['train:o/r', 1]], false],
    [['train:o/r'], [['train:o/q', 1]], true],
    [['agent', 'agent:claude'], [['agent', 1]], true],
    [['agent', 'agent:claude'], [['agent', 2]], false],
    [['agent', 'agent:claude'], [['agent:claude', 1]], false],
    [['worktree'], [['worktree', 1]], false],
    [[], [['worktree', 9]], true],
  ] as const)('%j with %j in use: %s', (claims, usage, admitted) => {
    const inUse = new Map(usage.map(([key, count]) => [key, count] as [string, number]));
    expect(admits(claims, inUse, limits)).toBe(admitted);
  });
});

describe('propose', () => {
  it('proposes the repository loops once and the pull request loops per pull request', () => {
    const swept = {
      slug: 'o/r',
      path: '/clone',
      pulls: [{ number: 4, headSha: 'h', headRef: 'x', draft: false, createdAt: '2026-11-01' }],
    };
    const items = propose(swept, ['record', 'review', 'land', 'promote']);
    expect(items.map((each) => [each.kind, each.subject, each.facts])).toEqual([
      ['record', { kind: 'repository' }, {}],
      ['promote', { kind: 'repository' }, {}],
      ['review', { kind: 'pull', number: 4 }, { since: '2026-11-01' }],
      ['merge', { kind: 'pull', number: 4 }, { since: '2026-11-01' }],
    ]);
  });

  it('proposes a release only while the sweep found release work', () => {
    const swept = { slug: 'o/r', path: '/clone', pulls: [] };
    expect(propose(swept, ['release'])).toEqual([]);
    expect(propose({ ...swept, release: true }, ['release'])).toMatchObject([
      { kind: 'release', subject: { kind: 'repository' } },
    ]);
  });
});
