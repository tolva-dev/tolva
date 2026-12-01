import { describe, expect, it, vi } from 'vitest';
import type { AgentPrompt } from './agent.ts';
import { buildTask } from './build-task.ts';
import { runEdit } from './edit.ts';

const task = buildTask('repair-tests', {
  goal: 'Make the failing tests pass.',
  instructions: 'Fix the code, not the tests.',
  context: { repository: 'o/r', head: 'abc' },
});

const reply = JSON.stringify({
  status: 'done',
  summary: 's',
  result: { cause: 'c' },
  changes: [],
  blockers: [],
  intents: [],
});

describe('runEdit continuation', () => {
  it('keeps the kind instructions in the system prompt and sends what is left as user text', async () => {
    const prompts: AgentPrompt[] = [];
    const agent = {
      name: 'fake',
      capabilities: { structuredOutput: true, systemPrompt: true },
      run: async (prompt: AgentPrompt) => {
        prompts.push(prompt);
        return { agent: 'fake', ok: true, message: reply, session: 's-1' };
      },
    };
    const check = vi
      .fn()
      .mockResolvedValueOnce({ ok: false, detail: 'd', left: 'LEFT-OUTPUT' })
      .mockResolvedValue({ ok: true, value: true });
    await runEdit(agent, task, { cwd: '/w', check });
    expect(prompts[1]?.system).toContain('Fix the code, not the tests.');
    expect(prompts[1]?.system).not.toContain('LEFT-OUTPUT');
    expect(prompts[1]?.prompt).toContain('Continue:\nThe checks after your change found this');
    expect(prompts[1]?.prompt).toContain('LEFT-OUTPUT');
  });
});
