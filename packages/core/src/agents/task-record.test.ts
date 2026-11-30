import type { AgentTask } from '@tolva/plugin';
import { describe, expect, it } from 'vitest';
import { eventPayloads } from '../events/event-payloads.ts';
import { agentTaskRecord, taskRecord } from './task-record.ts';

const task: AgentTask = {
  schema: 'tolva.agent-task/v1',
  id: 't-1',
  kind: 'repair-tests',
  mode: 'edit',
  goal: 'Make the failing tests pass.',
  instructions: 'secret prompt',
  context: {
    repository: 'o/r',
    head: 'h',
    base: 'b',
    files: [{ path: 'a.ts', why: 'named in the failing test' }],
    attachments: [{ name: 'test-output', text: 'secret output' }],
  },
  constraints: ['no-shell'],
  budget: { timeoutMs: 1000 },
  rounds: 2,
};

describe('taskRecord', () => {
  it('keeps everything but the prompt and attachment text, which become digests and sizes', () => {
    const record = taskRecord(task);
    expect(JSON.stringify(record)).not.toContain('secret');
    expect(record).toMatchObject({
      id: 't-1',
      kind: 'repair-tests',
      mode: 'edit',
      base: 'b',
      files: task.context.files,
      constraints: ['no-shell'],
      budget: { timeoutMs: 1000 },
      instructions: { size: 13 },
      attachments: [{ name: 'test-output', size: 13 }],
    });
    expect(record.instructions.digest).toMatch(/^[0-9a-f]{16}$/);
    expect(record.attachments[0]?.digest).not.toBe(record.instructions.digest);
    expect(agentTaskRecord.parse(record)).toEqual(record);
  });

  it('is a valid agent/task payload', () => {
    const payload = { stage: 'revise', task: taskRecord(task), outcome: 'done', checks: 'passed' };
    expect(eventPayloads['agent/task'].safeParse(payload).success).toBe(true);
  });
});
