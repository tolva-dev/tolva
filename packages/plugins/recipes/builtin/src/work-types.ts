import type { WorkType } from '@tolva/plugin';

/** The kinds of work the built-in recipes do; classification picks one per work (#318). */
export const workTypes: WorkType[] = [
  { id: 'feature-slice', summary: 'One planned pull request of an approved spec' },
  { id: 'signal-fix', summary: 'Findings of one rule, fixed without changing behavior' },
  { id: 'bug-fix', summary: 'A reported bug: reproduced by a failing test first, then fixed' },
  { id: 'refactor', summary: 'A change of structure whose tests behave the same before and after' },
];
