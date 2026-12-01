import type { AgentTask } from '@tolva/agents';
import type { IsTestFile, Recipe, WorkType } from '@tolva/core';
import type { EditScope } from '../../../runtime/edits/events.ts';
import { bindAgent, withWorkType, type BoundAgent } from '../../../runtime/recipes/agent.ts';
import { reproduceTask } from '../../../runtime/recipes/reproduce-task.ts';
import type { RecipeRun } from '../../../runtime/recipes/run.ts';
import { checkImplementation, checkReproduction } from './implement-checks.ts';
import type { ImplementContext } from './implement-context.ts';
import { plannedText } from './planned-issue.ts';
import { implementTask } from './implement-task.ts';

/** The task kinds whose steps Build binds; a recipe with any other agent step is not Build's. */
export const buildKinds: readonly string[] = ['implement-plan', 'reproduce-bug'];

/** Pure: whether Build can bind every agent step of the recipe. */
export function canBuild(recipe: Recipe): boolean {
  return recipe.steps.every((step) => step.type !== 'agent' || buildKinds.includes(step.taskKind));
}

/** What every agent step of one implementation shares. */
export interface BindingRun {
  agent: Parameters<typeof bindAgent>[0]['agent'];
  path: string;
  revision: { repository: string; head: string };
  budget: (kind: 'implement-plan' | 'reproduce-bug') => AgentTask['budget'];
  test: string | undefined;
  isTest: IsTestFile;
  scope: EditScope;
  workType: WorkType;
}

/** Each agent step of the recipe bound to its task kind's task, guidance, and checks. */
export function bindSteps(
  recipe: Recipe,
  context: ImplementContext,
  run: BindingRun,
): RecipeRun['agents'] {
  const steps = recipe.steps.flatMap((step) => (step.type === 'agent' ? [step] : []));
  return Object.fromEntries(
    steps.map((step) => [step.id, () => bindKind(step.taskKind, context, run)]),
  );
}

function bindKind(kind: string, context: ImplementContext, run: BindingRun): BoundAgent {
  const { agent, path, scope, isTest } = run;
  if (kind === 'reproduce-bug') {
    const task = withWorkType(
      reproduceTask(bugOf(context), run.revision, run.budget(kind)),
      run.workType,
    );
    const check = () => checkReproduction(path, isTest);
    return bindAgent({ agent, task, cwd: path, check, scope, evidence: reproduced }) as BoundAgent;
  }
  const task = withWorkType(
    implementTask(context, run.revision, run.budget('implement-plan')),
    run.workType,
  );
  const check = () => checkImplementation(path, { test: run.test, isTest });
  return bindAgent({ agent, task, cwd: path, check, scope }) as BoundAgent;
}

function bugOf({ planned }: ImplementContext) {
  const { number, title } = planned.issue;
  return { number, title, body: plannedText(planned.issue) };
}

function reproduced({ tests }: { tests: string[] }) {
  return [{ kind: 'failing-test', detail: 'the tests the reproduction wrote', paths: tests }];
}
