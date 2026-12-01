import { buildTask } from '@tolva/agents';
import { defaultIntentRules, type EventDraft } from '@tolva/core';
import { describe, expect, it } from 'vitest';
import { editingAgent, editReply } from '../edits/edits.fixtures.ts';
import { bindAgent, stepEdit, withWorkType } from './agent.ts';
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

describe('withWorkType', () => {
  it('fills the work-type layer from the work type’s guidance', () => {
    expect(withWorkType(task, { guidance: 'Fix the bug.' }).guidance).toEqual({
      workType: 'Fix the bug.',
    });
  });

  it('leaves a task alone when the work type gives no guidance', () => {
    expect(withWorkType(task, {})).toBe(task);
  });
});
