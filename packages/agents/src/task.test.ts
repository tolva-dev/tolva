import { agentReplySchema, taskRecord } from '@tolva/core';
import { describe, expect, it } from 'vitest';
import type { Agent, AgentPrompt, AgentResult } from './agent.ts';
import { firstPrompt } from './agent-prompt.ts';
import { buildTask } from './build-task.ts';
import { callOf, runTask } from './task.ts';

const reply = {
  status: 'done',
  summary: 'The guard above makes the null case unreachable.',
  result: { verdict: 'refuted', reason: 'guarded above' },
  changes: [],
  blockers: [],
  intents: [],
};
const task = buildTask(
  'refute',
  {
    goal: 'Try to prove the finding wrong.',
    instructions: 'Finding at a.ts:1: null dereference.',
    context: { repository: 'o/r', head: 'abc' },
    budget: { timeoutMs: 60_000 },
  },
  't-1',
);

type Reply = Partial<AgentResult> & { message: string };

function scripted(replies: Reply[], structuredOutput = false): Agent & { prompts: AgentPrompt[] } {
  const prompts: AgentPrompt[] = [];
  return {
    name: 'fake',
    capabilities: { structuredOutput },
    prompts,
    run: async (prompt) => {
      prompts.push(prompt);
      return { agent: 'fake', ok: true, message: '', ...replies[prompts.length - 1] };
    },
  };
}

const recordOf = (agent: Agent) => taskRecord(task, firstPrompt(agent, task, '/w').layers);

const ticking = () => {
  let now = 0;
  return () => (now += 100);
};

describe('runTask', () => {
  it('passes the reply schema natively and returns the report with the run', async () => {
    const usage = { inputTokens: 10, outputTokens: 2, costUsd: 0.01 };
    const agent = scripted(
      [{ message: JSON.stringify(reply), session: 's-1', model: 'm-1', usage }],
      true,
    );
    const outcome = await runTask(agent, task, { cwd: '/w', clock: ticking() });
    expect(outcome).toEqual({
      ok: true,
      report: {
        schema: 'tolva.agent-report/v1',
        task: { id: 't-1', kind: 'refute' },
        ...reply,
        run: { agent: 'fake', model: 'm-1', session: 's-1', rounds: 1, durationMs: 200, usage },
      },
      task: recordOf(agent),
    });
    expect(agent.prompts[0]).toMatchObject({
      cwd: '/w',
      mode: 'read',
      schema: agentReplySchema('refute'),
    });
    expect(agent.prompts[0]?.prompt).not.toContain('JSON Schema');
    expect(agent.prompts[0]?.timeoutMs).toBeLessThanOrEqual(60_000);
  });

  it('puts the schema in the prompt and extracts the JSON for runners without native support', async () => {
    const agent = scripted([
      { message: `Here it is:\n\`\`\`json\n${JSON.stringify(reply)}\n\`\`\`` },
    ]);
    const outcome = await runTask(agent, task, { cwd: '/w' });
    expect(outcome).toMatchObject({ ok: true, report: { result: reply.result } });
    expect(agent.prompts[0]).not.toHaveProperty('schema');
    expect(agent.prompts[0]?.prompt).toContain(JSON.stringify(agentReplySchema('refute')));
  });

  it('sends violations back to the same session once and takes the corrected reply', async () => {
    const wrong = { ...reply, result: { verdict: 'maybe' } };
    const agent = scripted(
      [
        {
          message: JSON.stringify(wrong),
          session: 's-1',
          usage: { inputTokens: 5, outputTokens: 1 },
        },
        {
          message: JSON.stringify(reply),
          session: 's-1',
          usage: { inputTokens: 7, outputTokens: 2 },
        },
      ],
      true,
    );
    const outcome = await runTask(agent, task, { cwd: '/w' });
    expect(outcome).toMatchObject({
      ok: true,
      report: { run: { rounds: 2, session: 's-1', usage: { inputTokens: 12, outputTokens: 3 } } },
    });
    expect(agent.prompts[1]).toMatchObject({
      session: 's-1',
      schema: agentReplySchema('refute'),
      prompt: expect.stringContaining('result.verdict'),
    });
  });

  it('fails with the violations when the corrected reply still breaks the schema', async () => {
    const agent = scripted([{ message: 'no json' }, { message: '{"status":"done"}' }]);
    const outcome = await runTask(agent, task, { cwd: '/w' });
    expect(outcome).toMatchObject({
      ok: false,
      reason: expect.stringContaining('did not match the schema after 2 rounds'),
      run: { agent: 'fake', rounds: 2 },
    });
    expect(agent.prompts[1]?.prompt).toContain('Your previous reply was:\nno json');
  });

  it('stops after one reply when the task allows one round', async () => {
    const agent = scripted([{ message: 'no json' }]);
    const outcome = await runTask(agent, { ...task, rounds: 1 }, { cwd: '/w' });
    expect(outcome).toMatchObject({ ok: false, run: { rounds: 1 } });
    expect(agent.prompts).toHaveLength(1);
  });

  it('ends as failed with the runner reason when the agent fails', async () => {
    const agent = scripted([{ message: '', ok: false, error: 'timed out' }]);
    expect(await runTask(agent, task, { cwd: '/w' })).toMatchObject({
      ok: false,
      reason: 'timed out',
    });
  });
});

describe('callOf', () => {
  it('records the task with the report status and the checks that followed', async () => {
    const agent = scripted([{ message: JSON.stringify(reply) }]);
    const outcome = await runTask(agent, task, { cwd: '/w' });
    expect(callOf(outcome, 'passed')).toEqual({
      task: recordOf(agent),
      outcome: 'done',
      checks: 'passed',
    });
  });

  it('records a runner failure with its reason', async () => {
    const agent = scripted([{ message: '', ok: false, error: 'timed out' }]);
    const outcome = await runTask(agent, task, { cwd: '/w' });
    expect(callOf(outcome)).toEqual({
      task: recordOf(agent),
      outcome: 'failed',
      reason: 'timed out',
    });
  });
});
