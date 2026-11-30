import type { Agent } from '@tolva/agents';
import type { Signal } from '@tolva/core';
import { describe, expect, it, vi } from 'vitest';
import type { CommandContext } from '../../../runtime/cli/command.ts';
import { repositoryWithRemote } from '../../../runtime/git/git.fixtures.ts';
import { eventRecorder } from '../../../runtime/history/events.ts';
import { rankedCandidates } from './rank.ts';
import type { Candidate } from './select.ts';

function candidate(rule: string, overrides: Partial<Candidate> = {}): Candidate {
  return {
    rule,
    summary: rule,
    module: 'm',
    weight: 'high',
    status: 'near',
    value: 1,
    signals: [{ fingerprint: rule, severity: 'medium' } as Signal],
    fixer: 'agent',
    ...overrides,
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

async function rank(eligible: Candidate[], improve: boolean | undefined, agent: Agent) {
  const { root } = await repositoryWithRemote({ 'README.md': '# r\n' });
  const scheduler = improve === undefined ? undefined : { rank: { improve } };
  const ctx = {
    config: { repo: { scheduler }, owner: undefined, issues: [] },
    events: eventRecorder(undefined),
  } as unknown as CommandContext;
  const context = { ctx, agent, repo: 'o/r', path: root, purpose: undefined };
  return (await rankedCandidates(eligible, context)).map((each) => each.rule);
}

const tied = [candidate('a'), candidate('b'), candidate('c', { status: 'dip' })];

describe('rankedCandidates', () => {
  it('keeps Improve’s order while scheduler.rank.improve is off', async () => {
    const agent = ranker(['b', 'a']);
    expect(await rank(tied, undefined, agent)).toEqual(['a', 'b', 'c']);
    expect(await rank(tied, false, agent)).toEqual(['a', 'b', 'c']);
    expect(agent.run).not.toHaveBeenCalled();
  });

  it('asks only about the candidates tied on pressure at the top', async () => {
    const agent = ranker(['b', 'a']);
    expect(await rank(tied, true, agent)).toEqual(['b', 'a', 'c']);
    const prompt = vi.mocked(agent.run).mock.calls[0]?.[0].prompt ?? '';
    expect(prompt).toContain('- a: ');
    expect(prompt).not.toContain('- c: ');
  });

  it('does not call when nothing ties', async () => {
    const agent = ranker(['b', 'a']);
    expect(await rank([candidate('a'), candidate('c', { status: 'dip' })], true, agent)).toEqual([
      'a',
      'c',
    ]);
    expect(agent.run).not.toHaveBeenCalled();
  });
});
