import { describe, expect, it } from 'vitest';
import { pullDetails } from '@tolva/runtime/forge/forge.fixtures.ts';
import { decideRevise } from './decide.ts';
import type { ReviseSnapshot } from './snapshot.ts';

const snapshot = (overrides: Partial<ReviseSnapshot> = {}): ReviseSnapshot => ({
  pull: pullDetails({ author: 'tolva', mergeability: 'clean' }),
  head: 'h1',
  base: 'b1',
  labels: [],
  pushable: true,
  owned: true,
  behind: 0,
  revisedThisHead: false,
  blockedThisHead: false,
  updatedThisHead: false,
  attempts: 0,
  attemptLimit: 3,
  failing: ['test'],
  rejected: false,
  repairable: ['test'],
  configured: true,
  agent: false,
  ...overrides,
});

describe('decideRevise', () => {
  it.each([
    ['fixes failing checks', snapshot(), 'revise', { push: 'fix' }],
    [
      'lets the agent fix failing checks without fix or test commands',
      snapshot({ configured: false, agent: true }),
      'revise',
      { push: 'fix' },
    ],
    [
      'merges a conflicting base',
      snapshot({ pull: pullDetails({ mergeability: 'conflict' }) }),
      'revise',
      { push: 'merge' },
    ],
    ['escalates at the attempt limit', snapshot({ attempts: 3 }), 'escalate', undefined],
    [
      'takes its one try at a rejected head whose other checks failed',
      snapshot({ rejected: true, failing: ['tolva/verify', 'test'] }),
      'revise',
      { push: 'fix' },
    ],
    [
      'brings the base into its failing pull request behind the base first',
      snapshot({ behind: 4, revisedThisHead: true, blockedThisHead: true, attempts: 3 }),
      'revise',
      { push: 'update' },
    ],
    [
      'repairs once the base is in for this head and base',
      snapshot({ behind: 4, updatedThisHead: true }),
      'revise',
      { push: 'fix' },
    ],
    [
      'repairs a pull request tolva does not own instead of updating it',
      snapshot({ behind: 4, owned: false }),
      'revise',
      { push: 'fix' },
    ],
    [
      'merges a conflicting base behind it',
      snapshot({ behind: 4, pull: pullDetails({ mergeability: 'conflict' }) }),
      'revise',
      { push: 'merge' },
    ],
    [
      'refreshes a green pull request past revise.refreshBehind',
      snapshot({ failing: [], behind: 30, refreshBehind: 30 }),
      'revise',
      { push: 'update' },
    ],
    [
      'brings the base into a rejected head behind it whose other checks failed first',
      snapshot({ rejected: true, failing: ['tolva/verify', 'test'], behind: 4 }),
      'revise',
      { push: 'update' },
    ],
    [
      'asks the owning bot to rebase',
      snapshot({
        pushable: false,
        pull: pullDetails({ mergeability: 'conflict' }),
        rebase: { kind: 'comment', body: 'bot rebase', reason: 'asked the bot' },
      }),
      'revise',
      { repair: 'comment', body: 'bot rebase' },
    ],
  ])('%s, expecting the head it saw', (_name, input, kind, payload) => {
    const decision = decideRevise(input);
    expect(decision.action).toMatchObject({
      kind,
      expected: { head: 'h1' },
      ...(payload && { payload }),
    });
  });

  it.each([
    ['already revised this head', snapshot({ revisedThisHead: true })],
    ['the agent is blocked on this head', snapshot({ blockedThisHead: true, attempts: 3 })],
    ['nothing to repair', snapshot({ failing: [] })],
    ['nothing to repair', snapshot({ failing: [], behind: 30 })],
    ['nothing to repair', snapshot({ failing: [], behind: 29, refreshBehind: 30 })],
    [
      'tolva/verify rejected this head; Land closes it',
      snapshot({ rejected: true, failing: ['tolva/verify'], repairable: [] }),
    ],
    [
      'tolva/verify rejected this head; Land closes it',
      snapshot({ rejected: true, failing: ['tolva/verify', 'test'], attempts: 1 }),
    ],
    [
      'tolva/verify rejected this head; Land closes it',
      snapshot({ rejected: true, failing: ['tolva/verify'], repairable: [], behind: 4 }),
    ],
    [
      'tolva/verify rejected this head; Land closes it',
      snapshot({
        rejected: true,
        failing: ['tolva/verify'],
        repairable: [],
        behind: 30,
        refreshBehind: 30,
      }),
    ],
    [
      'neither revise.fix, revise.test, nor a repair agent is configured',
      snapshot({ configured: false }),
    ],
    [
      'a rebase was already requested for this head',
      snapshot({
        pushable: false,
        revisedThisHead: true,
        head: 'h'.repeat(40),
        pull: pullDetails({ mergeability: 'conflict' }),
      }),
    ],
  ])('does nothing when %s', (reason, input) => {
    expect(decideRevise(input)).toEqual({ action: undefined, reason });
  });
});

describe('decideRevise reasons for an update', () => {
  it.each([
    [
      snapshot({ behind: 1 }),
      'would update: the checks fail and the branch is 1 commit behind its base',
    ],
    [
      snapshot({ failing: [], behind: 31, refreshBehind: 30 }),
      'would update: the branch is 31 commits behind its base (revise.refreshBehind 30)',
    ],
  ])('names how far behind the branch is', (input, reason) => {
    expect(decideRevise(input).action?.reason).toBe(reason);
  });
});
