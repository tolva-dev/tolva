import type { RunEvent } from '@tolva/core';
import { describe, expect, it } from 'vitest';
import { commandRun } from '../../../../runtime/history/run-log.fixtures.ts';
import { byOwner, catalogOf, splitRepo } from './repo-catalog.ts';

const now = new Date('2026-12-06T12:00:00.000Z');

function asked(repo: string, number: number, at: string): RunEvent {
  const where = `pull/${number}`;
  return {
    ...{ id: `a${number}`, run: 'r', v: 1, at, repo, version: null, kind: 'decision/asked' },
    subject: { kind: 'pull', number },
    payload: {
      ...{ id: `verdict-${where}`, topic: 'verdict', about: where, question: '?', where },
      ...{ options: ['accept'], default: { verb: 'wait' } },
    },
  } as RunEvent;
}

function merged(repo: string, number: number): RunEvent {
  return {
    ...{ id: `o${number}`, run: 'r', v: 1, at: '2026-12-06T11:00:00.000Z', repo, version: 'h' },
    ...{ kind: 'pull/outcome', subject: { kind: 'pull', number } },
    payload: { outcome: 'merged', origin: 'human', at: '2026-12-06T11:00:00Z', commit: 'h' },
  } as RunEvent;
}

const events: RunEvent[] = [
  commandRun({
    at: '2026-12-06T11:30:00.000Z',
    repo: 'o/r',
    pull: 3,
    command: 'stage:land',
    code: 3,
  }),
  commandRun({
    at: '2026-12-06T10:00:00.000Z',
    repo: 'o/r',
    pull: 2,
    command: 'stage:verify',
    code: 0,
  }),
  commandRun({
    at: '2026-12-05T10:00:00.000Z',
    repo: 'o/r',
    pull: 1,
    command: 'stage:verify',
    code: 0,
  }),
  commandRun({
    at: '2026-11-01T10:00:00.000Z',
    repo: 'o/r',
    pull: 9,
    command: 'stage:verify',
    code: 0,
  }),
  commandRun({
    at: '2026-12-01T10:00:00.000Z',
    repo: 'g/sub/p',
    command: 'quality:record',
    code: 0,
  }),
  merged('o/r', 1),
  asked('o/r', 3, '2026-12-06T11:31:00.000Z'),
];

describe('the repository catalog', () => {
  const catalog = catalogOf(events, now);

  it('counts recent pull requests with no outcome, waiting decisions, and the last run', () => {
    expect(catalog.find((entry) => entry.repo === 'o/r')).toEqual({
      ...{ repo: 'o/r', owner: 'o', name: 'r', open: 2, decisions: 1, lastVerdict: undefined },
      lastRun: { command: 'stage:land', code: 3, at: '2026-12-06T11:30:00.000Z' },
    });
  });

  it('groups repositories under their owner, a nested group path included', () => {
    expect(byOwner(catalog).map((group) => [group.owner, group.repos.map((e) => e.name)])).toEqual([
      ['g/sub', ['p']],
      ['o', ['r']],
    ]);
  });

  it.each([
    ['o/r', 'o', 'r'],
    ['g/sub/p', 'g/sub', 'p'],
  ])('splits %s into owner and name', (repo, owner, name) => {
    expect(splitRepo(repo)).toEqual({ repo, owner, name });
  });
});
