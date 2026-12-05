import type {
  CiArtifactSetup,
  CiProvider,
  CiRecipe,
  CiWorkflow,
  Ecosystem,
  FileSystem,
  PackageReleaseLookup,
  RepoFacts,
  WorkflowSecret,
} from '@tolva/core';
import type { ForgeView } from '@tolva/forge';
import type { FileChange } from '../../../runtime/git/git-commit.ts';
import { pinActions } from './pins.ts';
import { publishedVersion } from './published.ts';

export interface WorkflowInputs {
  defaultBranch: string;
  fs: FileSystem;
  facts: RepoFacts;
  /** The registered ecosystems, whose CI recipes supply the test steps. */
  ecosystems: readonly Ecosystem[];
  /** Whether the workflow posts as the forge app, when the CI can. */
  app?: boolean;
  /** Registry releases, for references the forge cannot pin; none when lookups are off. */
  releases?: PackageReleaseLookup;
}

/** The tolva workflow in the syntax of the first detected CI that has one, with its references pinned. */
export async function workflowFile(
  forge: ForgeView,
  inputs: WorkflowInputs,
  providers: readonly CiProvider[],
): Promise<FileChange | undefined> {
  const workflow = workflowOf(inputs.facts, providers);
  if (!workflow) return undefined;
  const recipe = await recipeFor(inputs);
  const appUses = (inputs.app && workflow.app?.uses) || [];
  const uses = [...workflow.uses, ...appUses, ...(recipe?.actions ?? [])];
  const published = publishedVersion(workflow, inputs);
  const pins = await pinActions(forge, uses, workflow.pins, published);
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
  const app = Boolean(inputs.app && workflow.app);
  if (!recipe) return workflow.render({ defaultBranch, pins, app });
  const steps = await recipe.steps(fs, facts, pin);
  const reports = await recipe.reports(fs);
  const licenses = recipe.licenses?.(facts);
  const runtime = recipe.runtime?.(facts);
  const rendered = {
    id: recipe.id,
    steps,
    reports,
    ...(licenses && { licenses }),
    ...(runtime && { runtime }),
  };
  return workflow.render({ defaultBranch, pins, app, recipe: rendered });
}

/** The secrets the workflow reads to post as the forge app; none when the CI cannot. */
export function appSecrets(facts: RepoFacts, providers: readonly CiProvider[]): WorkflowSecret[] {
  return workflowOf(facts, providers)?.app?.secrets ?? [];
}

/** What the owner sets up in the detected CI before its workflow runs; nothing for most CIs. */
export function workflowSetupOf(facts: RepoFacts, providers: readonly CiProvider[]): string[] {
  return workflowOf(facts, providers)?.setup ?? [];
}

/** How to publish the CI contract artifacts in the detected CI's own configuration, when it has no workflow. */
export function artifactSetupOf(
  facts: RepoFacts,
  providers: readonly CiProvider[],
): CiArtifactSetup | undefined {
  if (workflowOf(facts, providers)) return undefined;
  return providers.find((provider) => facts.ci.includes(provider.id) && provider.artifactSetup)
    ?.artifactSetup;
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
