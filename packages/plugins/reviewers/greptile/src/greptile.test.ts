import type { Forge, Gate } from '@tolva/forge';
import { describe, expect, it, vi } from 'vitest';
import { greptileReview } from './greptile.ts';
import {
  bodies,
  greptileComment,
  head,
  summaryComment,
  summaryReview,
} from './greptile.fixtures.ts';

// The summary and comment payloads are fabricated from Greptile's public format; see greptile.fixtures.ts.

const fakeForge = (overrides: Partial<Forge> = {}) =>
  ({
    checks: vi.fn(async () => []),
    submittedReviews: vi.fn(async () => []),
    issueComments: vi.fn(async () => []),
    reviewComments: vi.fn(async () => []),
    ...overrides,
  }) as unknown as Forge;

const gate = (conclusion: Gate['conclusion'], title?: string) =>
  vi.fn(async () => [{ name: 'Greptile Review', conclusion, ...(title && { title }) }]) as never;

const returning = <T>(...items: T[]) => vi.fn(async () => items) as never;

describe('greptileReview', () => {
  it('waits while its status check is pending', async () => {
    expect(await greptileReview(fakeForge({ checks: gate('pending') }), 1, head)).toBe('waiting');
  });

  it('reports a skipped check as an error', async () => {
    const forge = fakeForge({ checks: gate('neutral', 'Review skipped') });
    expect(await greptileReview(forge, 1, head)).toMatchObject({
      status: 'error',
      reviewer: 'greptile',
      error: 'Greptile did not review this head (Review skipped)',
    });
  });

  it('waits without a check until its summary names the head', async () => {
    const stale = summaryComment('a'.repeat(40));
    const person = summaryComment(head, { author: 'someone' });
    const forge = fakeForge({ issueComments: returning(stale, person) });
    expect(await greptileReview(forge, 1, head)).toBe('waiting');
  });

  it.each([
    ['a summary comment naming the head', { issueComments: returning(summaryComment()) }],
    ['a summary review of the head', { submittedReviews: returning(summaryReview()) }],
    ['a finished status check', { checks: gate('failure') }],
  ])('finishes on %s', async (_, overrides) => {
    expect(await greptileReview(fakeForge(overrides), 1, head)).toMatchObject({ status: 'ran' });
  });

  it('takes its open, current comments as findings', async () => {
    const reviewComments = returning(
      greptileComment(bodies.p1),
      greptileComment(bodies.p3),
      greptileComment(bodies.p2, { line: null }),
      greptileComment(bodies.p2, { resolved: true }),
      greptileComment(bodies.p2, { author: 'someone' }),
    );
    const forge = fakeForge({ checks: gate('success'), reviewComments });
    expect(await greptileReview(forge, 1, head)).toMatchObject({
      status: 'ran',
      findings: [{ severity: 'high' }, { severity: 'low' }],
      summary: 'Greptile left 2 open comment(s).',
    });
  });
});
