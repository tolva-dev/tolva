import type {
  CiProvider,
  CiRecipe,
  CiWorkflow,
  Ecosystem,
  FileSystem,
  RepoFacts,
} from '@tolva/core';
import type { Forge } from '@tolva/forge';
import type { FileChange } from '../../../runtime/git/git-commit.ts';
import { builtins } from '../../../runtime/builtins/index.ts';
import { pinActions } from './pins.ts';

export interface WorkflowInputs {
  defaultBranch: string;
  fs: FileSystem;
  facts: RepoFacts;
  /** The registered ecosystems, whose CI recipes supply the test steps. */
  ecosystems: readonly Ecosystem[];
}

/** The tolva workflow in the syntax of the first detected CI that has one, with its references pinned. */
export async function workflowFile(
  forge: Forge,
  inputs: WorkflowInputs,
  providers: readonly CiProvider[] = builtins.ci,
): Promise<FileChange | undefined> {
  const workflow = workflowOf(inputs.facts, providers);
  if (!workflow) return undefined;
  const recipe = await recipeFor(inputs);
  const uses = [...workflow.uses, ...(recipe?.actions ?? [])];
  const pins = await pinActions(forge, uses, workflow.pins);
  return { path: workflow.path, content: await renderWorkflow(workflow, { ...inputs, pins }) };
}

/** Renders the workflow around the steps of the repository's ecosystem recipe, if one applies. */
export async function renderWorkflow(
  workflow: CiWorkflow,
  inputs: WorkflowInputs & { pins: ReadonlyMap<string, string> },
): Promise<string> {
  const { defaultBranch, fs, facts, pins } = inputs;
  const recipe = await recipeFor(inputs);
  const pin = (action: string) => pins.get(action) ?? '';
  if (!recipe) return workflow.render({ defaultBranch, pins });
  const steps = await recipe.steps(fs, facts, pin);
  const reports = await recipe.reports(fs);
  return workflow.render({ defaultBranch, pins, recipe: { id: recipe.id, steps, reports } });
}

/** The first recipe of the registered ecosystems that applies to the repository, if any. */
async function recipeFor({ fs, facts, ecosystems }: WorkflowInputs): Promise<CiRecipe | undefined> {
  const recipes = ecosystems.flatMap((ecosystem) => ecosystem.ciRecipes ?? []);
  const applies = await Promise.all(recipes.map((recipe) => recipe.applies(facts, fs)));
  return recipes.find((_, index) => applies[index]);
}

function workflowOf(facts: RepoFacts, providers: readonly CiProvider[]): CiWorkflow | undefined {
  return providers.find((provider) => facts.ci.includes(provider.id) && provider.workflow)
    ?.workflow;
}
