import { describe, expect, it } from 'vitest';
import type { Agent, AgentPrompt } from './agent.ts';
import { askTyped, type Validate } from './typed.ts';

const isCount: Validate<{ count: number }> = (value) =>
  typeof (value as { count?: unknown } | undefined)?.count === 'number'
    ? { value: value as { count: number } }
    : { error: 'count must be a number' };

function scripted(replies: string[], session?: string): Agent & { tasks: AgentPrompt[] } {
  const tasks: AgentPrompt[] = [];
  return {
    name: 'claude',
    tasks,
    run: async (task) => {
      tasks.push(task);
      return {
        agent: 'claude',
        ok: true,
        message: replies[tasks.length - 1] ?? '',
        ...(session && { session }),
      };
    },
  };
}

describe('askTyped', () => {
  it('sends violations back to the same session and returns the corrected value', async () => {
    const agent = scripted(['{"count":"two"}', '{"count":2}'], 's-1');
    const result = await askTyped(agent, { cwd: '/w', prompt: 'Count.' }, isCount);
    expect(result).toMatchObject({ ok: true, value: { count: 2 } });
    expect(agent.tasks[1]).toMatchObject({
      session: 's-1',
      prompt: expect.stringContaining('count must be a number'),
    });
  });

  it('repeats the original prompt without a session, and stops at the round limit', async () => {
    const agent = scripted(['nope', 'still nope']);
    const result = await askTyped(agent, { cwd: '/w', prompt: 'Count.' }, isCount);
    expect(result).toMatchObject({
      ok: false,
      error: 'the reply did not match the schema after 2 rounds: count must be a number',
    });
    expect(agent.tasks[1]?.prompt).toContain('Count.\n\nYour previous reply was:\nnope');
    expect(agent.tasks).toHaveLength(2);
  });

  it('does not ask again when the agent itself fails', async () => {
    const failing: Agent = {
      name: 'codex',
      run: async () => ({ agent: 'codex', ok: false, message: '', error: 'timed out' }),
    };
    expect(await askTyped(failing, { cwd: '/w', prompt: 'x' }, isCount)).toMatchObject({
      ok: false,
      error: 'timed out',
    });
  });
});
