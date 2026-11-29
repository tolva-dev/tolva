import type { ReviewOutcome } from '@tolva/core';
import { describe, expect, it } from 'vitest';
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
});
