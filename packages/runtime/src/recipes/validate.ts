import type { AgentKind } from '@tolva/agents';
import { agentKindNames, agentKinds, type AgentStep, type Recipe } from '@tolva/core';
import { CliError } from '../cli/errors.ts';
import type { BoundAgent } from './agent.ts';
import type { RecipeRun } from './run.ts';

/**
 * A recipe the runner can run: unique step ids, conditions on earlier steps only, edit task kinds of
 * the agent contract each with a binding, and probes when a deterministic step needs them.
 */
export function assertRunnable(recipe: Recipe, run: RecipeRun): void {
  const problems = recipe.steps.flatMap((step, index) => {
    const earlier = recipe.steps.slice(0, index).map((other) => other.id);
    return [
      ...(earlier.includes(step.id) ? [`two steps share the id ${step.id}`] : []),
      ...(step.when ?? [])
        .filter((condition) => !earlier.includes(condition.step))
        .map((condition) => `${step.id} waits on ${condition.step}, which does not run before it`),
      ...(step.type === 'agent' ? agentProblems(step, run) : []),
      ...(step.type === 'deterministic' && !run.probes ? [`${step.id} needs probes`] : []),
    ];
  });
  if (problems.length > 0)
    throw new CliError(`the recipe ${recipe.id} cannot run: ${problems.join('; ')}`);
}

/** The binding answers the step's task kind. */
export function assertBound(step: AgentStep, bound: BoundAgent): void {
  if (bound.kind === step.taskKind) return;
  throw new CliError(`the step ${step.id} runs ${step.taskKind}, but its binding is ${bound.kind}`);
}

function agentProblems(step: AgentStep, run: RecipeRun): string[] {
  const kind = step.taskKind as AgentKind;
  if (!agentKindNames.includes(kind)) return [`${step.id} names the unknown task kind ${kind}`];
  return [
    ...(agentKinds[kind].mode === 'edit' ? [] : [`${step.id} is a judgment task, not run yet`]),
    ...(run.agents[step.id] ? [] : [`${step.id} has no binding`]),
  ];
}
