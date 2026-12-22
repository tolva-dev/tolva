import type { AgentStep, DeterministicStep, Recipe, RecipeStep, StepResult } from '@tolva/core';
import { describe, expect, it } from 'vitest';
import type { BoundAgent } from './agent.ts';
import { runRecipe, type RecipeRun, type StepProbes } from './run.ts';

const probes: StepProbes = {
  changed: async () => [],
  isTest: () => false,
  tests: async () => ({ ran: true, ok: true, output: '' }),
};

const agentStep = (id: string, extra: Partial<AgentStep> = {}): AgentStep => ({
  id,
  type: 'agent',
  summary: id,
  taskKind: 'implement-plan',
  ...extra,
});

const gate = (id: string, result: StepResult, extra: Partial<DeterministicStep> = {}) =>
  ({ id, type: 'deterministic', summary: id, run: async () => result, ...extra }) as RecipeStep;

const bound = (status: 'passed' | 'failed', kind = 'implement-plan'): BoundAgent =>
  ({
    kind,
    run: async () => ({ status, evidence: [], output: { status } }),
  }) as unknown as BoundAgent;

const recipeOf = (...steps: RecipeStep[]): Recipe => ({
  id: 'r',
  summary: 'r',
  workTypes: [],
  steps,
});

const runOf = (agents: Record<string, BoundAgent>, extra: Partial<RecipeRun> = {}): RecipeRun => ({
  agents: Object.fromEntries(Object.entries(agents).map(([id, agent]) => [id, () => agent])),
  probes,
  record: () => undefined,
  ...extra,
});

const statuses = (outcome: Awaited<ReturnType<typeof runRecipe>>) =>
  outcome.steps.map((step) => `${step.step}:${step.status}`);

describe('runRecipe', () => {
  it('runs the steps in order and passes when every gate passes', async () => {
    const recipe = recipeOf(agentStep('a'), gate('g', { status: 'passed' }));
    const outcome = await runRecipe(recipe, runOf({ a: bound('passed') }));
    expect(outcome.status).toBe('passed');
    expect(statuses(outcome)).toEqual(['a:passed', 'g:passed']);
    expect(outcome.steps[0]?.output).toEqual({ status: 'passed' });
  });

  it('stops at a failing gate and names it', async () => {
    const recipe = recipeOf(agentStep('a'), gate('g', { status: 'passed' }));
    const outcome = await runRecipe(recipe, runOf({ a: bound('failed') }));
    expect(outcome).toMatchObject({ status: 'failed', stoppedAt: 'a' });
    expect(statuses(outcome)).toEqual(['a:failed']);
  });

  it('goes on past a failing step that is not a gate', async () => {
    const soft = gate('soft', { status: 'failed', detail: 'x' }, { gate: false });
    const outcome = await runRecipe(recipeOf(soft, agentStep('a')), runOf({ a: bound('passed') }));
    expect(outcome.status).toBe('passed');
    expect(statuses(outcome)).toEqual(['soft:failed', 'a:passed']);
  });

  it('skips a step whose condition on an earlier step does not hold', async () => {
    const soft = gate('soft', { status: 'failed' }, { gate: false });
    const when = [{ step: 'soft', status: ['passed'] as const }];
    const never = { ...bound('passed'), run: () => Promise.reject(new Error('ran')) };
    const recipe = recipeOf(soft, agentStep('a', { when }));
    const outcome = await runRecipe(recipe, runOf({ a: never }));
    expect(statuses(outcome)).toEqual(['soft:failed', 'a:skipped']);
  });

  it('fails a passing step that lacks the evidence it requires', async () => {
    const evidence = { kind: 'failing-test', summary: 'the test' };
    const outcome = await runRecipe(
      recipeOf(gate('g', { status: 'passed' }, { evidence })),
      runOf({}),
    );
    expect(outcome).toMatchObject({ status: 'failed', stoppedAt: 'g' });
    expect(outcome.steps[0]?.detail).toBe('no failing-test evidence: the test');
  });

  it('hands deterministic steps the earlier records and the probes', async () => {
    const seen: string[] = [];
    const probe: DeterministicStep = {
      id: 'p',
      type: 'deterministic',
      summary: 'p',
      run: async (context) => {
        seen.push(...context.steps.map((step) => step.step), ...(await context.changed()));
        return { status: 'passed' };
      },
    };
    const changed = async () => ['src/a.ts'];
    await runRecipe(
      recipeOf(agentStep('a'), probe),
      runOf({ a: bound('passed') }, { probes: { ...probes, changed } }),
    );
    expect(seen).toEqual(['a', 'src/a.ts']);
  });

  it('runs each step through the attempt wrapper', async () => {
    const wrapped: string[] = [];
    const attempt: RecipeRun['attempt'] = async (step, execute) => {
      wrapped.push(step.id);
      return execute();
    };
    await runRecipe(recipeOf(agentStep('a')), runOf({ a: bound('passed') }, { attempt }));
    expect(wrapped).toEqual(['a']);
  });

  it.each([
    [
      'an unknown task kind',
      recipeOf(agentStep('a', { taskKind: 'nope' })),
      'unknown task kind nope',
    ],
    ['a judgment task kind', recipeOf(agentStep('a', { taskKind: 'review' })), 'a judgment task'],
    ['a missing binding', recipeOf(agentStep('b')), 'b has no binding'],
    ['a repeated step id', recipeOf(agentStep('a'), agentStep('a')), 'two steps share the id a'],
    [
      'a condition on a later step',
      recipeOf(
        agentStep('a', { when: [{ step: 'g', status: ['passed'] }] }),
        gate('g', { status: 'passed' }),
      ),
      'a waits on g',
    ],
  ])('refuses a recipe with %s', async (_name, recipe, message) => {
    await expect(runRecipe(recipe, runOf({ a: bound('passed') }))).rejects.toThrow(message);
  });

  it('refuses a deterministic step without probes', async () => {
    const run = { agents: {}, record: () => undefined };
    await expect(runRecipe(recipeOf(gate('g', { status: 'passed' })), run)).rejects.toThrow(
      'g needs probes',
    );
  });

  it('refuses a binding of another task kind', async () => {
    const run = runOf({ a: bound('passed', 'fix-signals') });
    await expect(runRecipe(recipeOf(agentStep('a')), run)).rejects.toThrow(
      'runs implement-plan, but its binding is fix-signals',
    );
  });
});
