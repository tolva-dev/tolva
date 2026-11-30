import type { Agent } from '@tolva/agents';
import type { ReviewOutcome } from '@tolva/core';
import { describe, expect, it } from 'vitest';
import { refuteExternal } from './refute.ts';
import { refuteReply } from '../refute.fixtures.ts';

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
      checked: [{ finding, verdict: 'unverified' }],
    });
    const error: ReviewOutcome = { ...outcome, status: 'error', findings: [] };
    expect(await refuteExternal(error, { refuter: failing, cwd: '.', pull })).toBe(error);
  });

  it('records what the refuter said about each finding and why', async () => {
    const refuting: Agent = {
      name: 'codex',
      run: async () => ({
        agent: 'codex',
        ok: true,
        message: refuteReply('refuted', 'guarded above'),
      }),
    };
    const checked = await refuteExternal(outcome, { refuter: refuting, cwd: '.', pull });
    expect(checked).toMatchObject({
      findings: [],
      refuted: 1,
      checked: [{ finding, verdict: 'refuted', reason: 'guarded above' }],
    });
  });
});
