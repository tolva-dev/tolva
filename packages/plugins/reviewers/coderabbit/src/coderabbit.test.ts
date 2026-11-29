import type { Forge } from '@tolva/forge';
import { describe, expect, it, vi } from 'vitest';
import { coderabbitReview, findingOf } from './coderabbit.ts';

const fakeForge = (overrides: Partial<Forge> = {}) =>
  ({ checks: vi.fn(async () => []), reviewComments: vi.fn(async () => []), ...overrides }) as Forge;

const icon =
  '<picture><img src="https://storage.googleapis.com/coderabbit_public_assets/review-comment-icons-v1/amber-16.svg" width="16" height="16" align="absmiddle" alt=""></picture>';

/** Shape of a real CodeRabbit inline comment (unhappychoice/tapline#512). */
function commentBody(label: string) {
  return [
    '<!-- coderabbit-ai-generated:v1 -->',
    '',
    `**${icon} ${label}** · **Stability & Availability** · **Quick win**`,
    '',
    '**Hold `load_calls_test_lock()` in the invalid-source test.**',
    '',
    '`bank.prepare_crops` loads through the real `image_file::load`, which increments the process-wide counter.',
    '',
    '<details>',
    '<summary>Suggested fix</summary>',
  ].join('\n');
}

const comment = (label: string, line: number | null = 11) => ({
  author: 'coderabbitai[bot]',
  path: 'src/bga/image_file.rs',
  line,
  commitId: 'abc',
  body: commentBody(label),
  resolved: false,
});

describe('findingOf', () => {
  it('reads severity, title, and reasoning from a CodeRabbit comment', () => {
    expect(findingOf(comment('Minor'))).toEqual([
      {
        path: 'src/bga/image_file.rs',
        line: 11,
        severity: 'medium',
        title: 'Hold `load_calls_test_lock()` in the invalid-source test.',
        reasoning:
          '`bank.prepare_crops` loads through the real `image_file::load`, which increments the process-wide counter.',
      },
    ]);
    expect(findingOf(comment('Major'))[0]?.severity).toBe('high');
    expect(findingOf(comment('Trivial'))[0]?.severity).toBe('low');
    expect(findingOf({ ...comment('Minor'), body: 'Thanks!' })).toEqual([]);
  });
});

describe('coderabbitReview', () => {
  const check = (conclusion: string, title?: string) =>
    vi.fn(async () => [{ name: 'CodeRabbit', conclusion, ...(title && { title }) }]) as never;

  it('waits until the CodeRabbit check run finishes on the head', async () => {
    expect(await coderabbitReview(fakeForge(), 1, 'abc')).toBe('waiting');
    expect(await coderabbitReview(fakeForge({ checks: check('pending') }), 1, 'abc')).toBe(
      'waiting',
    );
  });

  it('reports a rate-limited run as an error', async () => {
    const outcome = await coderabbitReview(
      fakeForge({ checks: check('neutral', 'Review rate limited') }),
      1,
      'abc',
    );
    expect(outcome).toMatchObject({
      status: 'error',
      error: 'CodeRabbit did not review this head (Review rate limited)',
    });
  });

  it('takes the comments that are not outdated as findings', async () => {
    const reviewComments = vi.fn(async () => [
      comment('Major'),
      comment('Minor', null),
      { ...comment('Minor'), author: 'someone' },
      { ...comment('Critical'), resolved: true },
    ]);
    const outcome = await coderabbitReview(
      fakeForge({ checks: check('success', 'Finished'), reviewComments }),
      1,
      'abc',
    );
    expect(outcome).toMatchObject({
      status: 'ran',
      reviewer: 'coderabbit',
      findings: [{ severity: 'high' }],
    });
    expect(reviewComments).toHaveBeenCalledWith(1);
  });
});
