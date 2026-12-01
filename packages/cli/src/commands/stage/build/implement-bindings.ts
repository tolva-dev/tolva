import type { AgentTask } from '@tolva/agents';
import type { Agent } from '@tolva/agents';
import type { IsTestFile, Recipe } from '@tolva/core';
import type { EditScope } from '../../../runtime/edits/events.ts';
import { bindAgent, type BoundAgent } from '../../../runtime/recipes/agent.ts';
import { reproduceTask } from '../../../runtime/recipes/reproduce-task.ts';
import type { Attempt, RecipeRun } from '../../../runtime/recipes/run.ts';
import { withWorkType, type RecipeSettings } from '../../../runtime/recipes/settings.ts';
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
  /** The agent of a task kind: the one the work type's settings name, else the picked one. */
  agent: (kind: string) => Agent;
  /** Where an attempt works: its own worktree under a strategy, else the work's. */
  cwd: (attempt: Attempt | undefined) => Promise<string>;
  revision: { repository: string; head: string };
  budget: (kind: 'implement-plan' | 'reproduce-bug') => AgentTask['budget'];
  test: string | undefined;
  isTest: IsTestFile;
  scope: EditScope;
  settings: RecipeSettings;
}

/** Each agent step of the recipe bound to its task kind's task, guidance, and checks. */
export function bindSteps(
  recipe: Recipe,
  context: ImplementContext,
  run: BindingRun,
): RecipeRun['agents'] {
  const steps = recipe.steps.flatMap((step) => (step.type === 'agent' ? [step] : []));
  return Object.fromEntries(
    steps.map((step) => [
      step.id,
      async (_steps: unknown, attempt?: Attempt) =>
        bindKind(step.taskKind, context, run, await run.cwd(attempt)),
    ]),
  );
}

function bindKind(
  kind: string,
  context: ImplementContext,
  run: BindingRun,
  path: string,
): BoundAgent {
  const { scope, isTest } = run;
  const agent = run.agent(kind);
  if (kind === 'reproduce-bug') {
    const task = withWorkType(
      reproduceTask(bugOf(context), run.revision, run.budget(kind)),
      run.settings,
    );
    const check = () => checkReproduction(path, isTest);
    return bindAgent({ agent, task, cwd: path, check, scope, evidence: reproduced }) as BoundAgent;
  }
  const task = withWorkType(
    implementTask(context, run.revision, run.budget('implement-plan')),
    run.settings,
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
