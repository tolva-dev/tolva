import { holdGate } from '@tolva/core';
import { describe, expect, it } from 'vitest';
import { pullDetails } from '../../../runtime/forge/forge.fixtures.ts';
import { alreadyReviewed, decideReview, type ReviewSnapshot } from './decide.ts';

const snapshot = (overrides: Partial<ReviewSnapshot> = {}): ReviewSnapshot => ({
  pull: pullDetails(),
  head: 'h1',
  reviewed: false,
  gated: true,
  ...overrides,
});

describe('decideReview', () => {
  it('reviews a gated head once, expecting that head', () => {
    expect(decideReview(snapshot(), false).action).toMatchObject({
      kind: 'review',
      expected: { head: 'h1' },
    });
    expect(decideReview(snapshot({ reviewed: true }), false)).toEqual({
      action: undefined,
      reason: alreadyReviewed,
    });
    expect(decideReview(snapshot({ gated: false }), false).action).toBeUndefined();
    expect(decideReview(snapshot({ reviewed: true, gated: false }), true).action).toMatchObject({
      kind: 'review',
    });
  });

  it('keeps reviewing while the repository is held, since a review only reports', () => {
    const decision = decideReview(snapshot({ held: 'held by #1' }), false);
    expect(holdGate(decision, { held: 'held by #1' }).action).toMatchObject({ kind: 'review' });
  });
});
