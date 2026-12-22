import type { EventDraft } from '@tolva/core';
import { describe, expect, it } from 'vitest';
import type { RecipeOutcome } from '../run.ts';
import { collectAttempts, recipeResultEvent, recipeResultOf } from './collect.ts';

const attempt = {
  repo: 'o/r',
  subject: { kind: 'issue' as const, number: 21 },
  version: 'h',
  kind: 'attempt/result' as const,
  payload: {
    stage: 'build-implement',
    step: 'fix',
    strategy: 'retry' as const,
    attempts: [{ index: 0, agent: 'claude', status: 'passed' as const }],
    chosen: 0,
  },
};

const outcome: RecipeOutcome = {
  recipe: 'refactor',
  status: 'passed',
  steps: [
    { step: 'refactor', status: 'passed', agent: 'claude', output: { rounds: [] }, evidence: [] },
    {
      step: 'differential',
      status: 'passed',
      evidence: [{ kind: 'differential', detail: 'same', paths: [] }],
    },
  ],
};

describe('collectAttempts', () => {
  it('passes every event on and keeps the attempt results without their stage', () => {
    const passed: EventDraft[] = [];
    const collector = collectAttempts((event) => passed.push(event));
    const other = { ...attempt, kind: 'work/limited', payload: { kind: 'k', reason: 'r' } };
    collector.record(attempt);
    collector.record(other as EventDraft);
    expect(passed).toHaveLength(2);
    expect(collector.attempts()).toEqual([
      { step: 'fix', strategy: 'retry', attempts: attempt.payload.attempts, chosen: 0 },
    ]);
  });
});

describe('recipeResultOf', () => {
  it('keeps each step’s gate and evidence, not its edit outcome', () => {
    const meta = { stage: 'build-implement', test: undefined, calls: 'issue/21' };
    expect(recipeResultOf(outcome, [], meta)).toEqual({
      stage: 'build-implement',
      calls: 'issue/21',
      recipe: 'refactor',
      attempts: [],
      steps: [
        { step: 'refactor', status: 'passed', agent: 'claude', evidence: [] },
        {
          step: 'differential',
          status: 'passed',
          evidence: [{ kind: 'differential', detail: 'same', paths: [] }],
        },
      ],
    });
  });

  it('is recorded on the pull request at the commit tolva opened', () => {
    const result = recipeResultOf(outcome, [], { stage: 's', calls: 'repository' });
    expect(recipeResultEvent('o/r', { pull: 30, commit: 'c1' }, result)).toEqual({
      repo: 'o/r',
      subject: { kind: 'pull', number: 30 },
      version: 'c1',
      kind: 'recipe/result',
      payload: result,
    });
  });
});
