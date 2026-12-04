import type { Agent } from '@tolva/agents';
import type { Issue } from '@tolva/forge';
import { describe, expect, it, vi } from 'vitest';
import type { CommandContext } from '../../../runtime/cli/command.ts';
import { eventRecorder } from '../../../runtime/history/events.ts';
import { orderedIdeas } from './order.ts';

function idea(number: number, body = ''): Issue {
  return {
    number,
    url: `u/${number}`,
    title: `idea ${number}`,
    body,
    labels: ['tolva:idea'],
    state: 'open',
  };
}

function ranker(order: string[]): Agent {
  const reasons = order.map((id) => ({ id, reason: 'r' }));
  const message = JSON.stringify({
    status: 'done',
    summary: 's',
    result: { order, reasons },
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

async function order(ideas: Issue[], triage: boolean | undefined, agent: Agent) {
  const scheduler = triage === undefined ? undefined : { rank: { triage } };
  const ctx = {
    cwd: '/w',
    config: { repo: { scheduler }, owner: undefined, issues: [] },
    events: eventRecorder(undefined),
  } as unknown as CommandContext;
  const ordered = await orderedIdeas(ideas, {
    ctx,
    agent,
    repo: 'o/r',
    version: 'h',
    purpose: 'p',
  });
  return ordered.map((each) => each.number);
}

describe('orderedIdeas', () => {
  it.each([
    ['rank is off', undefined, [idea(1), idea(2)]],
    ['rank for triage is disabled', false, [idea(1), idea(2)]],
    ['there is only one idea', true, [idea(1)]],
  ])('keeps oldest first when %s', async (_name, triage, ideas) => {
    const agent = ranker(['2', '1']);
    expect(await order(ideas, triage, agent)).toEqual(ideas.map((each) => each.number));
    expect(agent.run).not.toHaveBeenCalled();
  });

  it('reorders the ideas by the ranker, showing it an excerpt of each body', async () => {
    const agent = ranker(['2', '1']);
    expect(await order([idea(1, 'x'.repeat(400)), idea(2)], true, agent)).toEqual([2, 1]);
    const prompt = vi.mocked(agent.run).mock.calls[0]?.[0].prompt ?? '';
    expect(prompt).toContain('x'.repeat(300));
    expect(prompt).not.toContain('x'.repeat(301));
  });
});
