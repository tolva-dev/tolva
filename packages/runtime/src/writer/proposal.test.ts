import type { Write, WriteOutcome } from '@tolva/core';
import { describe, expect, it } from 'vitest';
import { proposalWrites, proposedBy } from './proposal.ts';
import type { Written } from './writer.ts';

const proposal = {
  branch: 'tolva/learn/improve',
  commit: 'c1',
  remote: null,
  base: 'main',
  title: 'T',
  body: 'B',
};
const writes = proposalWrites(proposal, { command: 'stage:test' });
const [push, open] = writes;

function records(...outcomes: [WriteOutcome, Partial<Written>?][]): Written[] {
  return outcomes.map(([outcome, rest], index) => ({
    write: writes[index] as Write,
    outcome,
    ...rest,
  }));
}

describe('proposalWrites', () => {
  it('pushes with a lease on the remote branch, then opens the pull request', () => {
    expect(push).toMatchObject({ kind: 'push', expected: { ref: null } });
    expect(open).toMatchObject({ kind: 'pull-open', payload: { branch: proposal.branch } });
  });
});

describe('proposedBy', () => {
  it.each([
    [
      'opened',
      records(['applied'], ['applied', { number: 4, ref: 'pull/4' }]),
      { outcome: 'opened', number: 4, url: 'pull/4' },
    ],
    ['held', records(['held', { reason: 'hold #1' }]), { outcome: 'held', reason: 'hold #1' }],
    ['moved', records(['stale', { reason: 'moved' }]), { outcome: 'stale', reason: 'moved' }],
    ['refused', records(['refused', { reason: 'no' }]), { outcome: 'refused', reason: 'no' }],
  ])('reads a proposal that was %s', (_, made, expected) => {
    expect(proposedBy(made)).toEqual(expected);
  });

  it('throws the error a failed write carries', () => {
    const error = new Error('502');
    expect(() => proposedBy(records(['failed', { error, reason: '502' }]))).toThrow('502');
  });
});
