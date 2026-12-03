import type { Recipe } from '@tolva/plugin';

/** `stage:build --implement`: one edit task on a planned issue, decided by its checks. */
export const implement: Recipe = {
  id: 'implement',
  summary: 'Implement one planned issue in a single edit task',
  workTypes: ['feature-slice'],
  steps: [
    {
      id: 'implement',
      type: 'agent',
      summary: 'Implement the planned issue; the tests and the test-weakening refusal decide',
      taskKind: 'implement-plan',
    },
  ],
};

/** Improve's agent fix: one edit task on a rule's findings, decided by re-running the rule. */
export const improveFix: Recipe = {
  id: 'improve-fix',
  summary: 'Fix the findings of one rule in a single edit task',
  workTypes: ['signal-fix'],
  steps: [
    {
      id: 'fix',
      type: 'agent',
      summary: 'Fix the findings; the rule re-run, the tests, and the change limits decide',
      taskKind: 'fix-signals',
    },
  ],
};
