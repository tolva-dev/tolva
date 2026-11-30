import { describe, expect, it } from 'vitest';
import { buildTask } from './build-task.ts';
import { correctionPrompt, taskPrompt } from './task-prompt.ts';

const task = buildTask(
  'repair-tests',
  {
    goal: 'Make the failing tests pass.',
    instructions: 'Fix the code, not the tests.',
    context: {
      repository: 'o/r',
      head: 'abc',
      base: 'def',
      files: [{ path: 'src/a.ts', why: 'named in the failure' }],
      attachments: [{ name: 'test-output', text: 'expected 2, got 3' }],
    },
    constraints: ['no-test-weakening'],
    session: 's-0',
  },
  't-1',
);

describe('buildTask', () => {
  it('takes the mode from the kind and defaults the lists and rounds', () => {
    const minimal = buildTask('refute', {
      goal: 'g',
      instructions: 'i',
      context: { repository: 'o/r', head: 'abc' },
    });
    expect(minimal).toMatchObject({
      schema: 'tolva.agent-task/v1',
      kind: 'refute',
      mode: 'judgment',
      context: { files: [], attachments: [] },
      constraints: [],
      budget: {},
      rounds: 2,
    });
    expect(minimal.id).not.toBe('');
    expect(task).toMatchObject({ mode: 'edit', session: 's-0' });
  });
});

describe('taskPrompt', () => {
  it.each([
    ['goal', 'Goal: Make the failing tests pass.'],
    ['instructions', 'Fix the code, not the tests.'],
    ['revisions', 'Repository: o/r\nHead: abc\nBase: def'],
    ['files', 'Files:\n- src/a.ts: named in the failure'],
    ['attachments', 'test-output:\nexpected 2, got 3'],
    ['constraints', 'Constraints:\n- no-test-weakening'],
  ])('includes the %s', (_, text) => {
    expect(taskPrompt(task)).toContain(text);
  });

  it('adds the schema only when it is given', () => {
    expect(taskPrompt(task)).not.toContain('JSON Schema');
    expect(taskPrompt(task, { type: 'object' })).toContain('JSON Schema');
    expect(taskPrompt(task, { type: 'object' })).toContain('{"type":"object"}');
  });

  it('asks for the corrected JSON with the violations', () => {
    expect(correctionPrompt('✖ bad')).toContain('✖ bad');
  });
});
