import type { RecipeResult } from '@tolva/core';

/** A bugfix recipe whose fix step ran best of 3, one attempt skipped by the budget. */
export const bugfix: RecipeResult = {
  stage: 'build-implement',
  recipe: 'bugfix',
  workType: 'bug-fix',
  test: 'pnpm test',
  calls: 'issue/21',
  steps: [
    {
      step: 'reproduce',
      status: 'passed',
      agent: 'claude',
      evidence: [{ kind: 'failing-test', detail: 'the tests', paths: ['src/a.test.ts'] }],
    },
    { step: 'fix', status: 'passed', agent: 'codex', attempt: 1, evidence: [] },
    {
      step: 'red-green',
      status: 'passed',
      evidence: [{ kind: 'red-green', detail: 'red, then green', paths: ['src/a.test.ts'] }],
    },
  ],
  attempts: [
    {
      step: 'fix',
      strategy: 'best-of',
      attempts: [
        { index: 0, agent: 'claude', status: 'passed', newSignals: 2, diffLines: 40 },
        { index: 1, agent: 'codex', status: 'passed', newSignals: 0, diffLines: 12 },
      ],
      chosen: 1,
      skipped: { attempts: 1, reason: 'over budget' },
    },
  ],
};

/** The single `implement` edit: nothing beyond the edit to show. */
export const single: RecipeResult = {
  stage: 'build-implement',
  recipe: 'implement',
  calls: 'issue/21',
  steps: [{ step: 'implement', status: 'passed', agent: 'claude', evidence: [] }],
  attempts: [],
};

/** A perf recipe that climbed two rounds, with the benchmarks it measured on the base and head. */
export const perf: RecipeResult = {
  stage: 'improve',
  recipe: 'perf',
  workType: 'perf-improve',
  test: 'pnpm test',
  calls: 'repository',
  steps: [
    { step: 'climb', status: 'passed', agent: 'claude', attempt: 1, evidence: [] },
    {
      step: 'bench',
      status: 'passed',
      evidence: [{ kind: 'bench', detail: 'a 100 → 80 ms (-20%)', paths: [] }],
    },
  ],
  attempts: [
    {
      step: 'climb',
      strategy: 'climb',
      attempts: [
        { index: 0, agent: 'claude', status: 'passed' },
        { index: 1, agent: 'claude', status: 'passed' },
        { index: 2, agent: 'claude', status: 'failed', detail: 'no gain' },
      ],
      chosen: 1,
    },
  ],
  bench: [
    {
      name: 'a',
      unit: 'ms',
      better: 'lower',
      base: { value: 100, samples: 10, stddev: 1 },
      head: { value: 80, samples: 10, stddev: 1.5 },
      worse: -20,
      outcome: 'improved',
    },
  ],
};
