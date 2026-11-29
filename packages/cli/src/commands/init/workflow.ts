import type { CiRecipe, Ecosystem, FileSystem, RepoFacts } from '@tolva/core';

export interface WorkflowInputs {
  defaultBranch: string;
  fs: FileSystem;
  facts: RepoFacts;
  ecosystems: readonly Ecosystem[];
  pins: Map<string, string>;
}

/** The first recipe of the registered ecosystems that applies to the repository, if any. */
export async function recipeFor(
  fs: FileSystem,
  facts: RepoFacts,
  ecosystems: readonly Ecosystem[],
): Promise<CiRecipe | undefined> {
  const recipes = ecosystems.flatMap((ecosystem) => ecosystem.ciRecipes ?? []);
  const applies = await Promise.all(recipes.map((recipe) => recipe.applies(facts, fs)));
  return recipes.find((_, index) => applies[index]);
}

export async function workflowTemplate({
  defaultBranch,
  fs,
  facts,
  ecosystems,
  pins,
}: WorkflowInputs): Promise<string> {
  const pin = (action: string) => pins.get(action) ?? '';
  const recipe = await recipeFor(fs, facts, ecosystems);
  const usable =
    recipe &&
    (await recipe.steps(fs, facts, pin)).every((line) => !line.trimEnd().endsWith('uses:'));
  const steps = recipe && usable ? await recipe.steps(fs, facts, pin) : [];
  const reports = recipe && usable ? await recipe.reports(fs) : undefined;
  return [
    'name: tolva',
    '',
    reports
      ? `# The tolva gate: tests with JUnit and coverage (${recipe?.id}), an SBOM, then tolva's checks.`
      : '# The tolva gate. To include test results and coverage, add the steps for your ecosystem from\n# https://github.com/tolva-dev/tolva/blob/main/docs/plan/modules-and-tools.md#ci-artifacts',
    '# If your CI already runs the tests, you can instead add the tolva step at the end of that job.',
    'on:',
    '  pull_request:',
    '  push:',
    `    branches: [${defaultBranch}] # keeps reports of the default branch to compare against`,
    '',
    'permissions:',
    '  contents: read',
    '',
    'jobs:',
    '  gate:',
    '    runs-on: ubuntu-latest',
    '    timeout-minutes: 30',
    '    permissions:',
    '      contents: read',
    '      statuses: write # post the tolva/verify status',
    '      pull-requests: write # post the report comment',
    '    steps:',
    `      - uses: ${pin('actions/checkout')}`,
    '        with:',
    '          fetch-depth: 0',
    ...steps,
    ...(reports ? sbom(pin) : []),
    `      - uses: ${pins.get('tolva-dev/tolva') ?? 'tolva-dev/tolva@v0'}`,
    ...(reports ? actionInputs(reports) : []),
    '',
  ].join('\n');
}

function sbom(pin: (action: string) => string): string[] {
  return [
    '      - name: SBOM from the installed packages',
    `        uses: ${pin('anchore/sbom-action')}`,
    '        with:',
    '          format: cyclonedx-json',
    '          artifact-name: tolva-sbom',
  ];
}

function actionInputs(reports: { lcov?: string; junit?: string }): string[] {
  const inputs = [
    reports.lcov && `          lcov: ${reports.lcov}`,
    reports.junit && `          junit: ${reports.junit}`,
  ].filter((line): line is string => Boolean(line));
  return [
    '        if: ${{ !cancelled() }}',
    ...(inputs.length > 0 ? ['        with:', ...inputs] : []),
  ];
}
