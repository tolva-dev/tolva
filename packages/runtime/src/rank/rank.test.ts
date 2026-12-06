import type { Agent } from '@tolva/agents';
import { describe, expect, it, vi } from 'vitest';
import { eventRecorder } from '../history/events.ts';
import type { Config } from '../config/config.ts';
import { rankFact, type RankRequest } from './rank.ts';

const request: RankRequest = {
  use: 'improve',
  repo: 'o/r',
  version: 'base1',
  purpose: 'A CLI for keeping repositories moving.',
  candidates: [
    { id: 'docs/readme', facts: { weight: 'high' } },
    { id: 'tests/flaky', facts: { weight: 'high' } },
  ],
};

function ranker(result: unknown, status = 'done'): Agent {
  const message = JSON.stringify({
    status,
    summary: 'ordered',
    result,
    changes: [],
    blockers: [],
    intents: [],
  });
  return {
    name: 'claude',
    capabilities: { structuredOutput: true },
    run: vi.fn(async () => ({ agent: 'claude', ok: true, message })),
  };
}

function context(agent: Agent | undefined, config: Partial<Config> = {}) {
  const events = eventRecorder(undefined);
  const ctx = { config: { repo: undefined, owner: undefined, issues: [], ...config }, events };
  return { ctx, agent, cwd: '/w' };
}

const valid = {
  order: ['tests/flaky', 'docs/readme'],
  reasons: [
    { id: 'tests/flaky', reason: 'reliability is critical' },
    { id: 'docs/readme', reason: 'less pressing' },
  ],
};

describe('rankFact', () => {
  it('asks once, records the result against the input digest, and reads it back next time', async () => {
    const agent = ranker(valid);
    const each = context(agent);
    const fact = await rankFact(request, each);
    expect(fact?.order).toEqual(['tests/flaky', 'docs/readme']);
    expect(await rankFact(request, each)).toEqual(fact);
    expect(agent.run).toHaveBeenCalledTimes(1);
    const kinds = each.ctx.events.query({}).map((event) => event.kind);
    expect(kinds.toReversed()).toEqual(['agent/task', 'agent/report', 'rank/result']);
    const prompt = vi.mocked(agent.run).mock.calls[0]?.[0].prompt ?? '';
    expect(prompt).toContain('- docs/readme: {"weight":"high"}');
  });

  it.each([
    ['an order that drops a candidate', ranker({ order: ['docs/readme'], reasons: [] })],
    ['an order that adds one', ranker({ order: [...valid.order, 'x'], reasons: [] })],
    ['a blocked report', ranker(valid, 'blocked')],
    [
      'a runner that fails',
      { ...ranker(valid), run: vi.fn(async () => Promise.reject(new Error('crashed'))) } as Agent,
    ],
  ])('keeps the deterministic order on %s', async (_name, agent) => {
    const each = context(agent);
    expect(await rankFact(request, each)).toBeUndefined();
    expect(each.ctx.events.query({ kind: 'rank/result' })).toEqual([]);
  });

  it('does not call without an agent or once the rank budget is spent', async () => {
    expect(await rankFact(request, context(undefined))).toBeUndefined();
    const agent = ranker(valid);
    const owner = { agents: { budget: { daily: { kinds: { rank: { calls: 0 } } } } } };
    expect(await rankFact(request, context(agent, { owner }))).toBeUndefined();
    expect(agent.run).not.toHaveBeenCalled();
  });
});
