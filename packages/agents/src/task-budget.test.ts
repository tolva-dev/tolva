import { describe, expect, it } from 'vitest';
import type { Agent, AgentPrompt, AgentResult } from './agent.ts';
import { buildTask } from './build-task.ts';
import { runTask } from './task.ts';

const reply = JSON.stringify({
  status: 'done',
  summary: 'Refuted.',
  result: { verdict: 'refuted', reason: 'guarded above' },
  changes: [],
  blockers: [],
  intents: [],
});

interface Round {
  /** Milliseconds the round takes on the fake clock. */
  takes: number;
  result: Partial<AgentResult>;
}

/** An agent on a fake clock: each round moves the clock on by its `takes`. */
function timed(rounds: Round[]) {
  let now = 0;
  const prompts: AgentPrompt[] = [];
  const agent: Agent = {
    name: 'fake',
    run: async (prompt) => {
      prompts.push(prompt);
      const round = rounds[prompts.length - 1] ?? { takes: 0, result: {} };
      now += round.takes;
      return { agent: 'fake', ok: true, message: reply, ...round.result };
    },
  };
  return { agent, prompts, clock: () => now };
}

const taskWith = (budget: { timeoutMs?: number; maxCostUsd?: number }) =>
  buildTask('refute', {
    goal: 'Refute.',
    instructions: 'Finding.',
    context: { repository: 'o/r', head: 'h' },
    budget,
  });

const usage = (costUsd: number) => ({ inputTokens: 1, outputTokens: 1, costUsd });

describe('runTask budgets', () => {
  it.each<[string, { timeoutMs?: number; maxCostUsd?: number }, Round[], object]>([
    [
      'keeps a reply that arrives within the time budget',
      { timeoutMs: 1000 },
      [{ takes: 999, result: {} }],
      { ok: true },
    ],
    [
      'fails a reply that arrives past the time budget',
      { timeoutMs: 1000 },
      [{ takes: 1000, result: {} }],
      { ok: false, reason: 'over the time budget of 1000 ms', run: { durationMs: 1000 } },
    ],
    [
      'names the time budget when the runner was killed at the deadline',
      { timeoutMs: 1000 },
      [{ takes: 1200, result: { ok: false, error: 'killed' } }],
      { ok: false, reason: 'over the time budget of 1000 ms: killed' },
    ],
    [
      'keeps a fitting reply even when its round went over the cost budget',
      { maxCostUsd: 0.5 },
      [{ takes: 1, result: { usage: usage(0.8) } }],
      { ok: true, report: { run: { usage: { costUsd: 0.8 } } } },
    ],
    [
      'starts no correction round once the cost budget is spent',
      { maxCostUsd: 0.5 },
      [{ takes: 1, result: { message: 'no json', usage: usage(0.5) } }],
      { ok: false, reason: expect.stringContaining('cost budget of $0.5'), run: { rounds: 1 } },
    ],
    [
      'corrects a reply while the cost budget lasts',
      { maxCostUsd: 0.5 },
      [
        { takes: 1, result: { message: 'no json', usage: usage(0.2) } },
        { takes: 1, result: { usage: usage(0.2) } },
      ],
      { ok: true, report: { run: { rounds: 2, usage: { costUsd: 0.4 } } } },
    ],
  ])('%s', async (_, budget, rounds, expected) => {
    const { agent, clock } = timed(rounds);
    expect(await runTask(agent, taskWith(budget), { cwd: '/w', clock })).toMatchObject(expected);
  });

  it('gives each round only the time the budget has left', async () => {
    const { agent, prompts, clock } = timed([
      { takes: 300, result: { message: 'no json' } },
      { takes: 100, result: {} },
    ]);
    await runTask(agent, taskWith({ timeoutMs: 1000 }), { cwd: '/w', clock });
    expect(prompts.map((prompt) => prompt.timeoutMs)).toEqual([1000, 700]);
  });

  it('fails a correction that runs past the time budget', async () => {
    const { agent, clock } = timed([
      { takes: 600, result: { message: 'no json' } },
      { takes: 600, result: {} },
    ]);
    const outcome = await runTask(agent, taskWith({ timeoutMs: 1000 }), { cwd: '/w', clock });
    expect(outcome).toMatchObject({ ok: false, reason: 'over the time budget of 1000 ms' });
  });
});
