import type { Agent, AgentPrompt } from '@tolva/agents';
import { reviewOutcomeFindings } from '@tolva/core';
import { describe, expect, it, vi } from 'vitest';
import { refuteReply } from './refute.fixtures.ts';
import { reviewReply } from './review.fixtures.ts';
import { runReview } from './review.ts';

const pull = { title: 'Add sum', body: '', diff: '+x', repository: 'o/r', head: 'abc' };
const finding = { path: 'src/sum.ts', severity: 'high', title: 'Subtracts', reasoning: 'uses -' };

function replying(name: string, reply: (prompt: AgentPrompt) => string): Agent {
  return {
    name,
    capabilities: { structuredOutput: true },
    run: vi.fn(async (prompt: AgentPrompt) => ({ agent: name, ok: true, message: reply(prompt) })),
  };
}

const confirming = replying('codex', () => refuteReply('confirmed', 'it does'));

describe('runReview reports', () => {
  it('sends the review task with its schema and keeps every report', async () => {
    const reviewer = replying('claude', () => reviewReply([{ ...finding, suggestion: 'a + b' }]));
    const outcome = await runReview({ reviewer, refuter: confirming, cwd: '/w', pull });
    const prompt = vi.mocked(reviewer.run).mock.calls[0]?.[0];
    expect(prompt?.schema).toMatchObject({
      properties: { result: { title: 'tolva.agent-result.review/v1' } },
    });
    expect(prompt?.prompt).toContain('Repository: o/r');
    expect(outcome.findings).toEqual([{ ...finding, suggestion: 'a + b' }]);
    expect(outcome.reports?.map((report) => report.task.kind)).toEqual(['review', 'refute']);
  });

  it.each([
    ['blocked', 'the reviewer is blocked: Cannot read src. Blockers: access: src/ is missing'],
    [
      'declined',
      'the reviewer declined the review: Cannot read src. Blockers: access: src/ is missing',
    ],
  ] as const)(
    'shows a %s reviewer as an unavailable review with the reason',
    async (status, error) => {
      const blockers = [{ kind: 'access', detail: 'src/ is missing' }];
      const reply = reviewReply([finding], { status, summary: 'Cannot read src.', blockers });
      const refuter = replying('codex', () => refuteReply('confirmed', 'it does'));
      const reviewer = replying('claude', () => reply);
      const outcome = await runReview({ reviewer, refuter, cwd: '/w', pull });
      expect(outcome).toMatchObject({ status: 'error', findings: [], error });
      expect(outcome.reports?.[0]?.status).toBe(status);
      expect(reviewOutcomeFindings(outcome)).toMatchObject([
        { kind: 'review/unavailable', message: `The review did not run: ${error}` },
      ]);
      expect(refuter.run).not.toHaveBeenCalled();
    },
  );

  it('keeps what a partial review found', async () => {
    const reply = reviewReply([finding], { status: 'partial', summary: 'Read half.' });
    const outcome = await runReview({
      reviewer: replying('claude', () => reply),
      refuter: confirming,
      cwd: '/w',
      pull,
    });
    expect(outcome).toMatchObject({ status: 'ran', summary: 'Read half.', findings: [finding] });
  });

  it('asks a dependency review for the upstream reading and keeps it', async () => {
    const upstream = { changes: 'Drops Node 18.', touchesUsage: false };
    const reviewer = replying('claude', () => reviewReply([], { upstream }));
    const input = {
      reviewer,
      refuter: confirming,
      cwd: '/w',
      pull,
      kind: 'dependency-review' as const,
      attachments: [{ name: 'Update left-pad', text: 'Judge it.' }],
    };
    const outcome = await runReview(input);
    expect(vi.mocked(reviewer.run).mock.calls[0]?.[0].prompt).toContain('Judge it.');
    expect(outcome).toMatchObject({ status: 'ran', upstreamReview: upstream });
    expect(outcome.reports?.[0]?.task.kind).toBe('dependency-review');
  });

  it('fails a dependency review that leaves out the upstream reading', async () => {
    const reviewer = replying('claude', () => reviewReply([]));
    const outcome = await runReview({
      reviewer,
      refuter: confirming,
      cwd: '/w',
      pull,
      kind: 'dependency-review',
    });
    expect(outcome).toMatchObject({ status: 'error', reports: [] });
    expect(outcome.error).toContain('did not match the schema');
  });
});
