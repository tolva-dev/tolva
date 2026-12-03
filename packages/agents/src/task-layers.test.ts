import { describe, expect, it } from 'vitest';
import type { AgentPrompt } from './agent.ts';
import { buildTask } from './build-task.ts';
import { guidedAgent } from './guidance.ts';
import { runTask } from './task.ts';

const reply = {
  status: 'done',
  summary: 's',
  result: { verdict: 'refuted', reason: 'r' },
  changes: [],
  blockers: [],
  intents: [],
};
const task = buildTask('refute', {
  goal: 'Disprove it.',
  instructions: 'Finding at a.ts:1.',
  context: { repository: 'o/r', head: 'abc' },
  guidance: { workType: 'Bug fixes need a reproduction.' },
});

function recording(systemPrompt: boolean) {
  const prompts: AgentPrompt[] = [];
  const agent = {
    name: 'fake',
    capabilities: { structuredOutput: true, systemPrompt },
    run: async (prompt: AgentPrompt) => {
      prompts.push(prompt);
      return { agent: 'fake', ok: true, message: JSON.stringify(reply) };
    },
  };
  return { prompts, agent: guidedAgent(agent, { knowledge: 'Uses pnpm.', owner: 'Be brief.' }) };
}

describe('runTask prompt layers', () => {
  it('sends the layers as the system prompt and the task as the user prompt', async () => {
    const { prompts, agent } = recording(true);
    await runTask(agent, task, { cwd: '/w' });
    const [prompt] = prompts;
    expect(prompt?.system).toContain('Finding at a.ts:1.');
    expect(prompt?.system).toContain('Uses pnpm.');
    expect(prompt?.prompt).toMatch(/^Goal: Disprove it\./);
    expect(prompt?.prompt).not.toContain('Uses pnpm.');
  });

  it('prepends the layers for runners without a system prompt', async () => {
    const { prompts, agent } = recording(false);
    await runTask(agent, task, { cwd: '/w' });
    expect(prompts[0]).not.toHaveProperty('system');
    expect(prompts[0]?.prompt).toMatch(/^<tolva-contract>[\s\S]*Be brief\.[\s\S]*Goal: Disprove/);
  });

  it('records a digest per layer and the guidance the agent added', async () => {
    const outcome = await runTask(recording(true).agent, task, { cwd: '/w' });
    expect(outcome.task.layers?.map((layer) => layer.name)).toEqual([
      'contract',
      'kind',
      'work-type',
      'repository',
      'owner',
    ]);
    expect(outcome.task.layers?.every(({ digest }) => /^[0-9a-f]{16}$/.test(digest))).toBe(true);
    expect(JSON.stringify(outcome.task)).not.toContain('Uses pnpm.');
  });
});
