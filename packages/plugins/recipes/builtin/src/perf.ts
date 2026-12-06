import type { Recipe } from '@tolva/plugin';
import { benchGate, profile } from './bench-gates.ts';
import { differential } from './gates.ts';

/**
 * Improve's perf recipe: the base is benchmarked, an agent makes it faster in rounds that build on
 * each other (a round is kept only when its benchmarks beat the round before beyond the noise),
 * then the tests and the benchmarks of the head against the base decide.
 */
export const perf: Recipe = {
  id: 'perf',
  summary: 'Benchmark the base, climb to a faster head, and require the same tests and no slowdown',
  workTypes: ['perf-improve'],
  steps: [
    profile(),
    {
      id: 'climb',
      type: 'agent',
      summary: 'Make the benchmarks faster; each round is benchmarked against the one before',
      taskKind: 'fix-signals',
    },
    differential(),
    benchGate(),
  ],
};
