import { buildTask, runEdit, type EditCheck } from '@tolva/agents';
import { defaultIntentRules, eventPayloads } from '@tolva/core';
import { describe, expect, it } from 'vitest';
import { editingAgent, editReply } from './edits.fixtures.ts';
import { editEvents } from './events.ts';

const scope = {
  repo: 'o/r',
  subject: { kind: 'pull' as const, number: 3 },
  version: 'h',
  stage: 'revise',
  rules: defaultIntentRules,
};

const task = buildTask('repair-tests', {
  goal: 'g',
  instructions: 'secret prompt',
  context: { repository: 'o/r', head: 'h' },
  rounds: 3,
});

const comments = Array.from({ length: 2 }, () => ({ kind: 'comment', body: 'b' }));

describe('editEvents', () => {
  it('records each call as agent/task, linked to its agent/report and the checks after it', async () => {
    const checks: EditCheck<true>[] = [
      { ok: false, detail: 'still red', left: 'x' },
      { ok: true, value: true },
    ];
    const agent = editingAgent([
      { reply: editReply('repair-tests', 'done', { intents: comments as never }) },
      { reply: editReply('repair-tests', 'done') },
    ]);
    const check = async () => checks.shift() ?? { ok: true as const, value: true as const };
    const events = editEvents(scope, await runEdit(agent, task, { cwd: '/w', check }));
    expect(events.map((event) => event.kind)).toEqual([
      'agent/task',
      'agent/task',
      'agent/report',
      'agent/report',
    ]);
    events.forEach((event) => expect(eventPayloads[event.kind].parse(event.payload)).toBeTruthy());
    const [first, second, report] = events.map((event) => event.payload) as never as {
      task: { id: string; instructions: { size: number } };
      outcome: string;
      checks: string;
      tasks: string[];
      dropped: unknown[];
    }[];
    expect([first?.outcome, first?.checks, second?.checks]).toEqual(['done', 'failed', 'passed']);
    expect(JSON.stringify(events)).not.toContain('secret prompt');
    expect(report?.tasks).toEqual([first?.task.id]);
    expect(report?.dropped).toEqual([
      { kind: 'comment', reason: 'over the limit of 1 per report' },
    ]);
  });

  it('records a runner failure as a failed task and report', async () => {
    const agent = {
      ...editingAgent([]),
      run: async () => ({ agent: 'claude' as const, ok: false, message: '', error: 'timed out' }),
    };
    const check = async () => ({ ok: true as const, value: true });
    const events = editEvents(scope, await runEdit(agent, task, { cwd: '/w', check }));
    expect(events.map((event) => [event.kind, event.payload])).toMatchObject([
      ['agent/task', { outcome: 'failed', reason: 'timed out', task: { id: task.id } }],
      ['agent/report', { outcome: 'failed', tasks: [task.id] }],
    ]);
  });
});
