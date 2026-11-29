import type { CiProvider, CiWorkflow, FileSystem, RepoFacts } from '@tolva/core';
import type { Forge } from '@tolva/forge';
import type { FileChange } from '../../git-commit.ts';
import { builtins } from '../../runtime/builtins/index.ts';
import { ciRecipes, type CiRecipe } from './ci-recipes.ts';
import { pinActions } from './pins.ts';

export interface WorkflowInputs {
  defaultBranch: string;
  fs: FileSystem;
  facts: RepoFacts;
}

/** The tolva workflow in the syntax of the first detected CI that has one, with its references pinned. */
export async function workflowFile(
  forge: Forge,
  inputs: WorkflowInputs,
  providers: readonly CiProvider[] = builtins.ci,
): Promise<FileChange | undefined> {
  const workflow = workflowOf(inputs.facts, providers);
  if (!workflow) return undefined;
  const recipe = await recipeFor(inputs.fs, inputs.facts);
  const uses = [...workflow.uses, ...(recipe?.actions ?? [])];
  const pins = await pinActions(forge, uses, workflow.pins);
  return { path: workflow.path, content: await renderWorkflow(workflow, { ...inputs, pins }) };
}

/** Renders the workflow around the steps of the repository's ecosystem recipe, if one applies. */
export async function renderWorkflow(
  workflow: CiWorkflow,
  { defaultBranch, fs, facts, pins }: WorkflowInputs & { pins: ReadonlyMap<string, string> },
): Promise<string> {
  const recipe = await recipeFor(fs, facts);
  const pin = (action: string) => pins.get(action) ?? '';
  if (!recipe) return workflow.render({ defaultBranch, pins });
  const steps = await recipe.steps(fs, facts, pin);
  const reports = await recipe.reports(fs);
  return workflow.render({ defaultBranch, pins, recipe: { id: recipe.id, steps, reports } });
}

/** The recipe for the repository's ecosystem, if any. */
async function recipeFor(fs: FileSystem, facts: RepoFacts): Promise<CiRecipe | undefined> {
  const applies = await Promise.all(ciRecipes.map((recipe) => recipe.applies(facts, fs)));
  return ciRecipes.find((_, index) => applies[index]);
}

function workflowOf(facts: RepoFacts, providers: readonly CiProvider[]): CiWorkflow | undefined {
  return providers.find((provider) => facts.ci.includes(provider.id) && provider.workflow)
    ?.workflow;
}
