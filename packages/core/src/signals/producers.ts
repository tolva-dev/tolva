import type { CiRecipe, Producer, ProducerInput, ToolRequirement } from '../contracts/plugin.ts';
import { apiSurfaceTool, behaviorSurfaceTool, reportArtifacts } from '../contracts/plugin.ts';
import type { Module } from '../contracts/module.ts';
import { moduleTools, type ModuleSite } from './requirements.ts';

/** The bundle artifact that holds every tool run of the measurement. */
export const toolArtifact = 'tolva-tools';

/**
 * The repository-side producers of the CI contract artifacts: tests, coverage, and the SBOM come
 * from the steps of the first ecosystem CI recipe that applies; findings from whatever SARIF the
 * repository's own CI writes.
 */
export const repositoryProducers: Producer[] = [
  recipeProducer('tests', reportArtifacts.tests, 'JUnit XML', 'Test results', (recipe, input) =>
    recipe.reports(input.fs).then((reports) => reports.junit),
  ),
  {
    ...recipeProducer(
      'coverage',
      reportArtifacts.coverage,
      'lcov or Cobertura',
      'Line coverage',
      (recipe, input) => recipe.reports(input.fs).then((reports) => reports.lcov),
    ),
    local: localCoverage,
  },
  recipeProducer(
    'sbom',
    reportArtifacts.sbom,
    'CycloneDX or a license listing',
    'Installed packages and their licenses',
    async (recipe, input) => recipe.licenses?.(input.facts)?.path,
  ),
  {
    id: 'findings',
    summary: 'Lint, security, and analysis findings of the repository’s own CI',
    side: 'repository',
    artifact: { name: reportArtifacts.findings, format: 'SARIF' },
  },
  {
    id: 'bench',
    summary: 'Benchmarks of the head, with its merge base measured beside it on pull requests',
    side: 'repository',
    artifact: { name: reportArtifacts.bench, format: 'tolva-bench JSON' },
    reports: async () => [benchReport],
  },
];

/** Where a repository's benchmark harness leaves its tolva-bench file, by convention. */
export const benchReport = 'reports/bench.json';

/**
 * The engine's exported API of the tree, which Verify diffs between the base and the head; no
 * check module runs it, so it is a producer of its own and runs its one invocation.
 */
export const apiProducer: Producer = {
  id: producerOfTool(apiSurfaceTool),
  summary: 'The exported API, for the API diff of Verify',
  side: 'tolva',
  artifact: { name: toolArtifact, format: 'tolva tool output' },
  tools: [apiSurfaceTool],
  run: async ({ tools }) => {
    await tools.run(apiSurfaceTool);
    return new Map();
  },
};

/** The engine's entry points and test names of the tree, the gains Verify's trade-off weighs. */
export const behaviorProducer: Producer = {
  id: producerOfTool(behaviorSurfaceTool),
  summary: 'Entry points and test names, for the gains of the trade-off',
  side: 'tolva',
  artifact: { name: toolArtifact, format: 'tolva tool output' },
  tools: [behaviorSurfaceTool],
  run: async ({ tools }) => {
    await tools.run(behaviorSurfaceTool);
    return new Map();
  },
};

/**
 * One tolva-side producer per tool the modules would run here: one per subcommand for tolva's own
 * engine (a tool `builtFrom` this repository), one per tool otherwise. They have no `run`: their
 * tools run as the modules call them.
 */
export function moduleProducers(
  modules: readonly Module[],
  here: (module: Module) => ModuleSite,
): Producer[] {
  const tools = modules.flatMap((module) => {
    const site = here(module);
    return module.appliesTo(site.facts, site.ecosystems) ? moduleTools(module, site) : [];
  });
  const groups = Map.groupBy(tools, producerOfTool);
  return [...groups].map(([id, grouped]) => ({
    id,
    summary: `${grouped[0]?.feature ?? grouped[0]?.name} through the tool runner`,
    side: 'tolva' as const,
    artifact: { name: toolArtifact, format: 'tolva tool output' },
    tools: uniqueInvocations(grouped),
  }));
}

/** The id of the producer a tool invocation belongs to. */
export function producerOfTool(tool: ToolRequirement): string {
  const subcommand = tool.run[0];
  const named = tool.builtFrom && subcommand && /^[a-z][\w-]*$/.test(subcommand);
  return named ? `${tool.name}:${subcommand}` : tool.name;
}

type ReportOf = (recipe: CiRecipe, input: ProducerInput) => Promise<string | undefined>;

function recipeProducer(
  id: string,
  name: string,
  format: string,
  summary: string,
  report: ReportOf,
): Producer {
  return {
    ...{ id, summary, side: 'repository', artifact: { name, format } },
    reports: async (input) => {
      const recipe = await recipeFor(input);
      const path = recipe && (await report(recipe, input));
      return path ? [path] : [];
    },
    steps: async (input, pin) => {
      const recipe = await recipeFor(input);
      return recipe ? recipe.steps(input.fs, input.facts, pin) : [];
    },
  };
}

/** The first CI recipe of the ecosystems that applies to the repository. */
export async function recipeFor(input: ProducerInput): Promise<CiRecipe | undefined> {
  const recipes = input.ecosystems.flatMap((ecosystem) => ecosystem.ciRecipes ?? []);
  const applies = await Promise.all(recipes.map((recipe) => recipe.applies(input.facts, input.fs)));
  return recipes.find((_, index) => applies[index]);
}

async function localCoverage(input: ProducerInput) {
  const commands = input.ecosystems.flatMap((ecosystem) => ecosystem.coverage ?? []);
  const applies = await Promise.all(commands.map((each) => each.applies(input.facts, input.fs)));
  return commands.find((_, index) => applies[index]);
}

function uniqueInvocations(tools: readonly ToolRequirement[]): ToolRequirement[] {
  const keys = tools.map((tool) => JSON.stringify(tool));
  return tools.filter((_, index) => keys.indexOf(keys[index] ?? '') === index);
}
