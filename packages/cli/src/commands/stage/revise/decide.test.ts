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
  revisedThisHead: false,
  blockedThisHead: false,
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
    [
      'tolva/verify rejected this head; Land closes it',
      snapshot({ rejected: true, failing: ['tolva/verify'], repairable: [] }),
    ],
    [
      'tolva/verify rejected this head; Land closes it',
      snapshot({ rejected: true, failing: ['tolva/verify', 'test'], attempts: 1 }),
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
