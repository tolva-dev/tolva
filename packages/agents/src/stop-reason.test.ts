import { describe, expect, it } from 'vitest';
import { stopReason } from './stop-reason.ts';

describe('stopReason', () => {
  it.each([
    [{ summary: 'Nothing to review. ', blockers: [] }, 'Nothing to review.'],
    [
      {
        summary: 'Cannot decide.',
        blockers: [
          { kind: 'access' as const, detail: 'src/ is unreadable' },
          { kind: 'decision' as const, detail: 'which rounding?' },
        ],
      },
      'Cannot decide. Blockers: access: src/ is unreadable; decision: which rounding?',
    ],
  ])('joins the summary and the blockers', (report, expected) => {
    expect(stopReason(report)).toBe(expected);
  });
});
