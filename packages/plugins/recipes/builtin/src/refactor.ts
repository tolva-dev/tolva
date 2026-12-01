import type { Recipe } from '@tolva/plugin';
import { differential } from './gates.ts';

/** A refactor: the change, then proof the unchanged tests behave the same on the base and the head. */
export const refactor: Recipe = {
  id: 'refactor',
  summary: 'Change the structure, then require the same test outcome on the base and the head',
  workTypes: ['refactor'],
  steps: [
    {
      id: 'refactor',
      type: 'agent',
      summary: 'Restructure the code without changing behavior or tests',
      taskKind: 'implement-plan',
    },
    differential(),
  ],
};
