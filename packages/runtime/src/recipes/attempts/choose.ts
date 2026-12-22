import type { AttemptStrategy } from '../settings.ts';
import type { StepAttempt } from '../run.ts';
import { bestOf, type AttemptMeasure } from './best-of.ts';
import { retry } from './retry.ts';
import { singleAttempt, type AttemptOptions } from './strategy.ts';
import type { StepRun } from '../run.ts';

export interface EditAttemptOptions extends AttemptOptions {
  /** Measures a passing best-of-N attempt in its own worktree. */
  measure(run: StepRun, index: number): Promise<AttemptMeasure>;
}

/**
 * The attempt strategy an edit step runs with, from its task kind's configured strategy: `retry: N`
 * is N more tries, `bestOf: N` is N attempts kept in code, and none runs once. A panel is for
 * judgment kinds; an edit step configured with one runs once.
 */
export function editAttempt(
  strategy: AttemptStrategy | undefined,
  options: EditAttemptOptions,
): StepAttempt {
  if (strategy?.strategy === 'retry') return retry({ ...options, attempts: strategy.times + 1 });
  if (strategy?.strategy === 'bestOf') return bestOf({ ...options, attempts: strategy.n });
  return singleAttempt;
}
