import type { WorkflowRecipe } from '@tolva/core';
import { docker, images } from './images.ts';
import { commandStep, runSteps } from './steps.ts';

/** Where tolva's jobs keep the bundle: persisted to the workspace and stored as an artifact. */
const bundle = '/tmp/tolva/tolva-measure';

/** The recipe's tests in its runtime's image; the reports are stored under the contract's names. */
export function testJob(recipe: WorkflowRecipe & { runtime: { name: string } }, image: string) {
  const { runtime, reports, licenses } = recipe;
  const setup = runtime.setup ?? [];
  return [
    '  test:',
    ...docker(image),
    '    steps:',
    '      - checkout',
    ...(setup.length ? commandStep(`Set up ${runtime.name}`, setup) : []),
    ...runSteps([...recipe.steps, ...(licenses?.steps ?? [])]),
    ...(reports.junit ? ['      - store_test_results:', `          path: ${reports.junit}`] : []),
    ...stored(reports.lcov, 'tolva-coverage'),
    ...stored(reports.junit, 'tolva-tests'),
    ...stored(licenses?.path, 'tolva-sbom'),
  ];
}

/** `tolva measure` of the commit, reading the test job's reports from its stored artifacts. */
export function measureJob(tolva: string): string[] {
  return [
    '  measure:',
    ...docker(images.node ?? ''),
    '    steps:',
    '      - checkout',
    ...commandStep('Measure with tolva', [
      `${tolva} quality:measure --rev "$CIRCLE_SHA1" --out ${bundle}`,
    ]),
    '      - store_artifacts:',
    `          path: ${bundle}`,
    '          destination: tolva-measure',
    '      - persist_to_workspace:',
    `          root: ${parent(bundle)}`,
    '          paths: [tolva-measure]',
  ];
}

/** Judges the pull request head from the bundle and posts the tolva/verify status and report. */
export function verifyJob(tolva: string): string[] {
  return fromBundle('verify', 'Verify the pull request', [
    'if [ -z "${CIRCLE_PULL_REQUEST:-}${CIRCLE_PR_NUMBER:-}" ]; then',
    '  echo "tolva: no pull request for this branch yet"; exit 0',
    'fi',
    `${tolva} stage:verify --ci --bundle ${bundle}`,
  ]);
}

/** Records the default branch head in tolva/history from the bundle. */
export function recordJob(tolva: string): string[] {
  return fromBundle('record', 'Record the indicators in tolva/history', [
    `${tolva} quality:record --bundle ${bundle}`,
  ]);
}

function fromBundle(job: string, name: string, commands: string[]): string[] {
  return [
    `  ${job}:`,
    ...docker(images.node ?? ''),
    '    steps:',
    '      - checkout',
    '      - attach_workspace:',
    `          at: ${parent(bundle)}`,
    ...commandStep(name, commands),
  ];
}

function stored(path: string | undefined, artifact: string): string[] {
  if (!path) return [];
  const destination = `${artifact}/${path.split('/').at(-1)}`;
  return [
    '      - store_artifacts:',
    `          path: ${path}`,
    `          destination: ${destination}`,
  ];
}

function parent(path: string): string {
  return path.slice(0, path.lastIndexOf('/'));
}
