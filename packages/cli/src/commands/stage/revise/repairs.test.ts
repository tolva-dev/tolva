import type { PullRequestDetails } from '@tolva/forge';
import { describe, expect, it } from 'vitest';
import { rebaseRequest, repairFor } from './repairs.ts';

const pull = (author: string, body = '') =>
  ({ author, body, headRef: 'x', headSha: 'h', mergeability: 'conflict' }) as PullRequestDetails;
const request = { kind: 'comment' as const, body: 'snyk rebase', reason: 'asked Snyk' };
const snyk = { id: 'snyk', owns: (p: { author: string }) => p.author === 'snyk-bot' };

describe('rebaseRequest', () => {
  it('asks the registered bot that owns the pull request', () => {
    expect(rebaseRequest(pull('snyk-bot'), [{ ...snyk, rebase: () => request }])).toEqual(request);
    expect(rebaseRequest(pull('someone'), [{ ...snyk, rebase: () => request }])).toBeUndefined();
    expect(rebaseRequest(pull('snyk-bot'), [snyk])).toBeUndefined();
  });
});

describe('repairFor', () => {
  it('repairs a conflicting pull request with its bot’s rebase request', () => {
    expect(repairFor(pull('snyk-bot'), undefined, request)).toEqual(request);
  });

  it('leaves a pull request alone when its bot cannot be asked', () => {
    expect(repairFor(pull('someone'), undefined, undefined)).toMatchObject({
      kind: 'none',
      reason: 'conflicts with its base; tolva does not push to this author’s branch',
    });
    expect(repairFor(pull('snyk-bot'), 'h', request).kind).toBe('none');
  });
});
