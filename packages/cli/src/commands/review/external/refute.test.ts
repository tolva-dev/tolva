import type { Agent } from '@tolva/agents';
import type { ReviewOutcome } from '@tolva/core';
import { describe, expect, it } from 'vitest';
import { refuteExternal } from './refute.ts';

const finding = { path: 'a.ts', line: 1, severity: 'high' as const, title: 't', reasoning: 'r' };
const outcome: ReviewOutcome = {
  status: 'ran',
  reviewer: 'coderabbit',
  refuter: 'none',
  findings: [finding],
  refuted: 0,
};
const pull = { title: 'x', body: '', diff: '' };

describe('refuteExternal', () => {
  it('keeps findings the refuter cannot check, and leaves errors alone', async () => {
    const failing: Agent = {
      name: 'claude',
      run: async () => ({ agent: 'claude', ok: false, message: '', error: 'timed out' }),
    };
    const checked = await refuteExternal(outcome, { refuter: failing, cwd: '.', pull });
    expect(checked).toMatchObject({
      findings: [finding],
      refuted: 0,
      unverified: 1,
      refuter: 'claude',
    });
    const error: ReviewOutcome = { ...outcome, status: 'error', findings: [] };
    expect(await refuteExternal(error, { refuter: failing, cwd: '.', pull })).toBe(error);
  });
});
