import type { AgentRun } from '@tolva/plugin';
import { describe, expect, it } from 'vitest';
import type { Agent } from './agent.ts';
import { budgetLeft } from './budget-left.ts';
import { buildTask } from './build-task.ts';
import { runEdit } from './edit.ts';

const run = (durationMs: number, costUsd?: number): AgentRun => ({
  agent: 'fake',
  rounds: 1,
  durationMs,
  usage: { inputTokens: 1, outputTokens: 1, ...(costUsd !== undefined && { costUsd }) },
});

describe('budgetLeft', () => {
  it.each<[string, { timeoutMs?: number; maxCostUsd?: number }, AgentRun[], object | undefined]>([
    ['an open budget stays open', {}, [run(500, 3)], {}],
    [
      'time and cost less what was spent',
      { timeoutMs: 1000, maxCostUsd: 1 },
      [run(300, 0.25), run(200, 0.25)],
      { timeoutMs: 500, maxCostUsd: 0.5 },
    ],
    ['nothing once the time is spent', { timeoutMs: 1000 }, [run(1000)], undefined],
    ['nothing once the cost is spent', { maxCostUsd: 1 }, [run(1, 1.5)], undefined],
    ['a cost budget with calls that report none', { maxCostUsd: 1 }, [run(1)], { maxCostUsd: 1 }],
  ])('%s', (_, budget, runs, left) => {
    expect(budgetLeft(budget, runs)).toEqual(left);
  });
});

describe('runEdit budgets', () => {
  it('asks a partial reply again only while the cost budget lasts', async () => {
    const prompts: string[] = [];
    const agent: Agent = {
      name: 'fake',
      capabilities: { structuredOutput: true },
      run: async (prompt) => {
        prompts.push(prompt.prompt);
        const message = JSON.stringify({
          status: 'partial',
          summary: 'half',
          result: { cause: 'c' },
          changes: [],
          blockers: [],
          intents: [],
        });
        const usage = { inputTokens: 1, outputTokens: 1, costUsd: 1 };
        return { agent: 'fake', ok: true, message, session: 's-1', usage };
      },
    };
    const task = buildTask('repair-tests', {
      goal: 'Fix.',
      instructions: 'The tests fail.',
      context: { repository: 'o/r', head: 'h' },
      budget: { maxCostUsd: 1 },
      rounds: 3,
    });
    const check = async () => ({ ok: false as const, detail: 'tests fail' });
    const outcome = await runEdit(agent, task, { cwd: '/w', check });
    expect(prompts).toHaveLength(1);
    expect(outcome).toMatchObject({ status: 'rejected', detail: 'tests fail' });
  });
});
