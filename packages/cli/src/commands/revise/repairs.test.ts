import type { PullRequestDetails } from '@tolva/forge';
import { describe, expect, it } from 'vitest';
import { repairFor } from './repairs.ts';

const pull = (author: string, body = '') =>
  ({ author, body, headRef: 'x', headSha: 'h', mergeableState: 'dirty' }) as PullRequestDetails;

describe('repairFor', () => {
  it('asks the registered bot that owns the pull request to rebase', () => {
    const bot = {
      id: 'snyk',
      owns: (p: { author: string }) => p.author === 'snyk-bot',
      rebase: () => ({ kind: 'comment' as const, body: 'snyk rebase', reason: 'asked Snyk' }),
    };
    expect(repairFor(pull('snyk-bot'), undefined, [bot])).toEqual({
      kind: 'comment',
      body: 'snyk rebase',
      reason: 'asked Snyk',
    });
    expect(repairFor(pull('dependabot[bot]'), undefined, [bot]).kind).toBe('none');
  });

  it('leaves a pull request alone when its bot cannot be asked', () => {
    expect(repairFor(pull('renovate[bot]', 'no checkbox'), undefined)).toMatchObject({
      kind: 'none',
      reason: 'conflicts with its base; tolva does not push to this author’s branch',
    });
    expect(repairFor(pull('dependabot[bot]'), 'h').kind).toBe('none');
  });
});
