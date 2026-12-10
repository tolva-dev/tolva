import type { Recipe, RecipeResult, RecipeStep } from '@tolva/core';
import { CliError } from '../cli/errors.ts';
import { runRecipe, type RecipeOutcome, type StepProbes, type StepRun } from './run.ts';

/**
 * Why the recipe's gates cannot run again from `recorded`: no gate, gates that benchmark (a re-run
 * has no bench probe and no time for one), or an agent step it lacks.
 */
export function rerunProblem(recipe: Recipe, recorded: RecipeResult): string | undefined {
  if (!recipe.steps.some((step) => step.type === 'deterministic'))
    return `the recipe ${recipe.id} has no gate to re-run`;
  if (recorded.bench !== undefined)
    return `the recipe ${recipe.id} benchmarks its changes, which a re-run does not do`;
  const missing = recipe.steps.filter((step) => step.type === 'agent' && !recordOf(recorded, step));
  if (missing.length === 0) return undefined;
  return `the recorded result lacks the step ${missing.map((step) => step.id).join(', ')}`;
}

/**
 * Runs the recipe's deterministic steps again with `probes`, each agent step replayed from the
 * recorded result, so no agent runs; conditions and required evidence apply as on the first run.
 */
export function rerunGates(
  recipe: Recipe,
  recorded: RecipeResult,
  probes: StepProbes,
): Promise<RecipeOutcome> {
  const agentSteps = recipe.steps.filter((step) => step.type === 'agent');
  return runRecipe(recipe, {
    agents: Object.fromEntries(agentSteps.map((step) => [step.id, noAgent])),
    probes,
    record: () => undefined,
    attempt: async (step, execute) =>
      step.type === 'deterministic' ? execute() : replayed(recorded, step),
  });
}

function replayed(recorded: RecipeResult, step: RecipeStep): StepRun {
  const record = recordOf(recorded, step);
  if (!record) throw new CliError(`the recorded result lacks the step ${step.id}`);
  return record as StepRun;
}

function recordOf(recorded: RecipeResult, step: RecipeStep) {
  return recorded.steps.find((record) => record.step === step.id);
}

function noAgent(): never {
  throw new CliError('re-running gates never runs an agent');
}
