import type { Forge } from '@tolva/forge';
import { describe, expect, it, vi } from 'vitest';
import { copilotReview } from './copilot.ts';
import {
  bodies,
  copilotComment,
  copilotReviewOf,
  head,
  unreviewedBody,
} from './copilot.fixtures.ts';

// The review and comment payloads are fabricated from Copilot's public format; see copilot.fixtures.ts.

const fakeForge = (overrides: Partial<Forge> = {}) =>
  ({
    submittedReviews: vi.fn(async () => []),
    reviewComments: vi.fn(async () => []),
    ...overrides,
  }) as unknown as Forge;

const reviewed = (...reviews: ReturnType<typeof copilotReviewOf>[]) =>
  vi.fn(async () => reviews) as never;

describe('copilotReview', () => {
  it('waits until Copilot submits a review of the head', async () => {
    expect(await copilotReview(fakeForge(), 1, head)).toBe('waiting');
    const earlier = copilotReviewOf({ commitId: 'a'.repeat(40) });
    const person = copilotReviewOf({ author: 'someone' });
    expect(
      await copilotReview(fakeForge({ submittedReviews: reviewed(earlier, person) }), 1, head),
    ).toBe('waiting');
  });

  it('reports a review that covered no files as an error', async () => {
    const forge = fakeForge({
      submittedReviews: reviewed(copilotReviewOf({ body: unreviewedBody })),
    });
    expect(await copilotReview(forge, 1, head)).toMatchObject({
      status: 'error',
      reviewer: 'copilot',
      error: 'Copilot did not review this head (no reviewable files)',
    });
  });

  it('takes its open, current comments as findings', async () => {
    const reviewComments = vi.fn(async () => [
      copilotComment(bodies.bug),
      copilotComment(bodies.nitpick, { author: 'copilot-pull-request-reviewer[bot]' }),
      copilotComment(bodies.plain, { line: null }),
      copilotComment(bodies.plain, { resolved: true }),
      copilotComment(bodies.plain, { author: 'someone' }),
    ]);
    const forge = fakeForge({ submittedReviews: reviewed(copilotReviewOf()), reviewComments });
    expect(await copilotReview(forge, 1, head)).toMatchObject({
      status: 'ran',
      reviewer: 'copilot',
      findings: [{ severity: 'high' }, { severity: 'low' }],
      summary: 'Copilot left 2 open comment(s).',
    });
    expect(reviewComments).toHaveBeenCalledWith(1);
  });
});
