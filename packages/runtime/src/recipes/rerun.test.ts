import { describe, expect, it } from 'vitest';
import type { Recipe, RecipeResult } from '@tolva/core';
import { rerunGates, rerunProblem } from './rerun.ts';
import type { StepProbes } from './run.ts';

const recipe: Recipe = {
  id: 'r',
  summary: 'r',
  workTypes: ['w'],
  steps: [
    { id: 'write', type: 'agent', summary: 'w', taskKind: 'implement-plan' },
    {
      id: 'gate',
      type: 'deterministic',
      summary: 'g',
      when: [{ step: 'write', status: ['passed'] }],
      run: async ({ steps, changed }) => ({
        status: (await changed()).length > 0 ? 'passed' : 'failed',
        detail: `after ${steps.map((step) => step.step).join(', ')}`,
      }),
    },
  ],
};

const recorded: RecipeResult = {
  stage: 'improve',
  recipe: 'r',
  calls: 'repository',
  steps: [
    { step: 'write', status: 'passed', agent: 'claude', evidence: [] },
    { step: 'gate', status: 'passed', evidence: [] },
  ],
  attempts: [],
};

function probes(changed: string[]): StepProbes {
  return {
    changed: async () => changed,
    isTest: () => false,
    tests: async () => ({ ran: true, ok: true, output: '' }),
  };
}

describe('rerunProblem', () => {
  it.each([
    ['a recorded recipe with a gate', recipe, recorded, undefined],
    [
      'no gate',
      { ...recipe, steps: recipe.steps.slice(0, 1) },
      recorded,
      'the recipe r has no gate to re-run',
    ],
    [
      'gates that benchmark',
      recipe,
      { ...recorded, bench: [] },
      'the recipe r benchmarks its changes, which a re-run does not do',
    ],
    [
      'an agent step not recorded',
      recipe,
      { ...recorded, steps: [] },
      'the recorded result lacks the step write',
    ],
  ])('%s', (_name, each, result, problem) => {
    expect(rerunProblem(each, result)).toBe(problem);
  });
});

describe('rerunGates', () => {
  it('replays the agent steps and runs the gates again with the probes', async () => {
    const outcome = await rerunGates(recipe, recorded, probes(['a.ts']));
    expect(outcome).toMatchObject({ status: 'passed' });
    expect(outcome.steps).toEqual([
      recorded.steps[0],
      { step: 'gate', status: 'passed', detail: 'after write', evidence: [] },
    ]);
  });

  it('stops at a gate that fails now', async () => {
    const outcome = await rerunGates(recipe, recorded, probes([]));
    expect(outcome).toMatchObject({ status: 'failed', stoppedAt: 'gate' });
  });
});
