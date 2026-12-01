import type { Recipe } from '@tolva/plugin';
import { redGreen } from './gates.ts';

/** A bug fix: a failing test first, then the fix, then proof the test fails on the base only. */
export const bugfix: Recipe = {
  id: 'bugfix',
  summary:
    'Reproduce the bug with a failing test, fix it, and show red on the base, green on the head',
  workTypes: ['bug-fix'],
  steps: [
    {
      id: 'reproduce',
      type: 'agent',
      summary: 'Write a test that fails because of the bug, without fixing it',
      taskKind: 'reproduce-bug',
      evidence: { kind: 'failing-test', summary: 'the test files the reproduction added' },
    },
    {
      id: 'fix',
      type: 'agent',
      summary: 'Fix the bug so the reproduction passes, without weakening any test',
      taskKind: 'implement-plan',
      when: [{ step: 'reproduce', status: ['passed'] }],
    },
    redGreen('reproduce'),
  ],
};
