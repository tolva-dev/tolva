import type { AgentStatus } from '@tolva/plugin';
import { describe, expect, it, vi } from 'vitest';
import type { Agent, AgentPrompt } from './agent.ts';
import { buildTask } from './build-task.ts';
import { runEdit, type EditCheck } from './edit.ts';

const task = buildTask('repair-tests', {
  goal: 'Make the failing tests pass.',
  instructions: 'The tests fail.',
  context: { repository: 'o/r', head: 'abc' },
});

function reply(status: AgentStatus, summary = status) {
  return JSON.stringify({
    status,
    summary,
    result: { cause: 'c' },
    changes: [],
    blockers: status === 'blocked' ? [{ kind: 'decision', detail: 'which rounding?' }] : [],
    intents: [],
  });
}

function scripted(statuses: AgentStatus[], session: string | null = 's-1') {
  const prompts: AgentPrompt[] = [];
  const agent: Agent = {
    name: 'fake',
    capabilities: { structuredOutput: true },
    run: async (prompt) => {
      prompts.push(prompt);
      const status = statuses[prompts.length - 1] ?? 'done';
      return { agent: 'fake', ok: true, message: reply(status), ...(session && { session }) };
    },
  };
  return { agent, prompts };
}

const passing = (): EditCheck<string> => ({ ok: true, value: 'fixed' });
const failing = (): EditCheck<string> => ({ ok: false, detail: 'tests fail', left: 'a.test' });

function checks(...results: (() => EditCheck<string>)[]) {
  return vi.fn(async () => (results.shift() ?? passing)());
}

describe('runEdit', () => {
  it('lets passing checks decide a done reply', async () => {
    const { agent, prompts } = scripted(['done']);
    const outcome = await runEdit(agent, task, { cwd: '/w', check: checks(passing) });
    expect(outcome).toMatchObject({ status: 'passed', value: 'fixed' });
    expect(outcome.rounds.map((round) => round.checks)).toEqual(['passed']);
    expect(prompts[0]).toMatchObject({ cwd: '/w', mode: 'write' });
  });

  it('treats a done reply with failing checks as partial and asks again in the same session', async () => {
    const { agent, prompts } = scripted(['done', 'done']);
    const outcome = await runEdit(agent, task, { cwd: '/w', check: checks(failing, passing) });
    expect(outcome).toMatchObject({ status: 'passed' });
    expect(outcome.rounds.map((round) => round.checks)).toEqual(['failed', 'passed']);
    expect(prompts[1]?.session).toBe('s-1');
    expect(prompts[1]?.prompt).toContain('left to do:\na.test');
  });

  it('rejects when the checks still fail after the last round', async () => {
    const { agent, prompts } = scripted(['done', 'done']);
    const outcome = await runEdit(agent, task, { cwd: '/w', check: checks(failing, failing) });
    expect(outcome).toMatchObject({ status: 'rejected', detail: 'tests fail', refused: false });
    expect(prompts).toHaveLength(2);
  });

  it('asks a partial reply again and keeps what passes once rounds run out', async () => {
    const { agent, prompts } = scripted(['partial', 'partial']);
    const outcome = await runEdit(agent, task, { cwd: '/w', check: checks(passing, passing) });
    expect(outcome).toMatchObject({ status: 'passed', value: 'fixed' });
    expect(prompts).toHaveLength(2);
    expect(prompts[1]?.prompt).toContain('You reported the task as partial.');
  });

  it('does not ask again without a session to continue', async () => {
    const { agent, prompts } = scripted(['partial'], null);
    expect(await runEdit(agent, task, { cwd: '/w', check: checks(failing) })).toMatchObject({
      status: 'rejected',
    });
    expect(prompts).toHaveLength(1);
  });

  it('refuses a change that weakens tests without asking again', async () => {
    const { agent, prompts } = scripted(['done']);
    const refused = (): EditCheck<string> => ({ ok: false, detail: 'weakened', refused: true });
    const outcome = await runEdit(agent, task, { cwd: '/w', check: checks(refused) });
    expect(outcome).toMatchObject({ status: 'rejected', refused: true });
    expect(outcome.rounds[0]?.checks).toBe('refused');
    expect(prompts).toHaveLength(1);
  });

  it.each(['blocked', 'declined'] as const)(
    'stops on %s without running the checks or spending rounds',
    async (status) => {
      const { agent, prompts } = scripted([status]);
      const check = checks();
      const outcome = await runEdit(agent, task, { cwd: '/w', check });
      expect(outcome).toMatchObject({ status, report: { status } });
      expect(outcome.rounds.map((round) => round.checks)).toEqual(['not-run']);
      expect(check).not.toHaveBeenCalled();
      expect(prompts).toHaveLength(1);
    },
  );

  it('fails with the runner’s reason', async () => {
    const agent: Agent = {
      name: 'fake',
      run: async () => ({ agent: 'fake', ok: false, message: '', error: 'timed out' }),
    };
    const outcome = await runEdit(agent, task, { cwd: '/w', check: checks() });
    expect(outcome).toMatchObject({ status: 'failed', detail: 'timed out', rounds: [] });
  });
});
