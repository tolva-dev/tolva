import { buildTask } from '@tolva/agents';
import { defaultIntentRules, type EventDraft } from '@tolva/core';
import { describe, expect, it } from 'vitest';
import { editingAgent, editReply } from '../edits/edits.fixtures.ts';
import { bindAgent, stepEdit } from './agent.ts';
import { bestOf } from './attempts/best-of.ts';
import { runRecipe } from './run.ts';

const scope = {
  repo: 'o/r',
  subject: { kind: 'issue' as const, number: 3 },
  version: 'h',
  stage: 'build-implement',
  rules: defaultIntentRules,
};

const task = buildTask('implement-plan', {
  goal: 'g',
  instructions: 'i',
  context: { repository: 'o/r', head: 'h' },
});

const recipe = {
  id: 'implement',
  summary: 's',
  workTypes: [],
  steps: [{ id: 'implement', type: 'agent' as const, summary: 's', taskKind: 'implement-plan' }],
};

async function runWith(reply: string) {
  const events: EventDraft[] = [];
  const agent = editingAgent([{ reply }]);
  const check = async () => ({ ok: true as const, value: ['src/a.test.ts'] });
  const evidence = (paths: string[]) => [{ kind: 'failing-test', detail: 'd', paths }];
  const implement = bindAgent({ agent, task, cwd: '/w', check, scope, evidence });
  const run = { agents: { implement: () => implement }, record: (e: EventDraft) => events.push(e) };
  return { outcome: await runRecipe(recipe, run), events };
}

describe('bindAgent', () => {
  it('runs the edit, records its calls, and keeps the checked evidence', async () => {
    const { outcome, events } = await runWith(editReply('implement-plan'));
    expect(events.map((event) => event.kind)).toEqual(['agent/task', 'agent/report']);
    expect(outcome.steps[0]).toMatchObject({
      status: 'passed',
      evidence: [{ paths: ['src/a.test.ts'] }],
    });
    expect(stepEdit(outcome, 'implement')).toMatchObject({ status: 'passed' });
  });

  it('fails the step with why the agent stopped', async () => {
    const blockers = [{ kind: 'decision' as const, detail: 'which format?' }];
    const { outcome } = await runWith(editReply('implement-plan', 'blocked', { blockers }));
    expect(outcome).toMatchObject({ status: 'failed', stoppedAt: 'implement' });
    expect(outcome.steps[0]?.detail).toContain('the agent is blocked');
    expect(outcome.steps[0]?.evidence).toEqual([]);
  });

  it('refuses to read the edit of a step that did not run', async () => {
    const { outcome } = await runWith(editReply('implement-plan'));
    expect(() => stepEdit(outcome, 'fix')).toThrow('did not run its step fix');
  });
});

describe('bindAgent under best-of-N', () => {
  it('binds each attempt on its own, records its calls with its index, and the selection', async () => {
    const events: EventDraft[] = [];
    const record = (e: EventDraft) => events.push(e);
    const check = async () => ({ ok: true as const, value: [] as string[] });
    const bindings: number[] = [];
    const implement = (_steps: unknown, attempt?: { index: number }) => {
      bindings.push(attempt?.index ?? -1);
      const agent = editingAgent([{ reply: editReply('implement-plan') }]);
      return bindAgent({ agent, task, cwd: `/w${attempt?.index}`, check, scope });
    };
    const measure = async (_run: unknown, index: number) => ({
      newSignals: 0,
      diffLines: 9 - index,
    });
    const attempt = bestOf({ attempts: 2, scope, record, measure });
    const outcome = await runRecipe(recipe, { agents: { implement }, record, attempt });
    expect(bindings).toEqual([0, 1]);
    expect(outcome.steps[0]).toMatchObject({ status: 'passed', attempt: 1, agent: 'claude' });
    const stamped = events
      .filter((e) => e.kind.startsWith('agent/'))
      .map((e) => (e.payload as { attempt?: number }).attempt);
    expect(stamped).toEqual([0, 0, 1, 1]);
    expect(events.at(-1)).toMatchObject({ kind: 'attempt/result', payload: { chosen: 1 } });
  });

  it('records no attempt index for the single attempt', async () => {
    const { events } = await runWith(editReply('implement-plan'));
    expect(events.map((event) => 'attempt' in (event.payload as object))).toEqual([false, false]);
  });
});
