import type { ReviewOutcome } from '@tolva/core';
import { describe, expect, it } from 'vitest';
import { fakeForge } from '../../../runtime/forge/forge.fixtures.ts';
import { builtins } from '../../../runtime/builtins/index.ts';
import { codeReviews } from './reviewers.ts';

const outcome = { status: 'ok', reviewer: 'bugbot', refuter: 'none', refuted: 0, findings: [] };
const request = { ctx: { config: { repo: {} } }, forge: 'forge', head: 'h' } as never;

describe('codeReviews', () => {
  it('dispatches external reviewers from the registry', async () => {
    const calls: unknown[][] = [];
    const bugbot = {
      id: 'bugbot',
      read: async (...args: unknown[]) => (calls.push(args), outcome as ReviewOutcome),
    };
    expect(await codeReviews(request, 7, ['bugbot'], [bugbot])).toEqual({ external: [outcome] });
    expect(calls).toEqual([['forge', 7, 'h']]);
  });

  it('waits for a running reviewer and rejects one no plugin registers', async () => {
    const pending = { id: 'slow', read: async () => 'waiting' as const };
    expect(await codeReviews(request, 7, ['slow'], [pending])).toBe('waiting');
    await expect(codeReviews(request, 7, ['nobody'], [])).rejects.toThrow(
      'review.code names nobody, but no plugin registers that reviewer',
    );
  });

  it('accepts the built-in copilot and greptile reviewers', async () => {
    const forge = fakeForge();
    const builtin = { ...(request as object), forge } as never;
    expect(await codeReviews(builtin, 7, ['copilot', 'greptile'], builtins.reviewers)).toBe(
      'waiting',
    );
    expect(forge.submittedReviews).toHaveBeenCalledWith(7);
  });
});
