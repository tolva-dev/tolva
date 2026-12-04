import type { WorkflowRecipe } from '@tolva/core';
import { imageSetup, images } from './images.ts';
import { asRoot, scriptItem, scripts } from './script.ts';

/** Where tolva's jobs keep the bundle: a job artifact, which verify reads back for the base. */
const bundle = 'tolva-measure';

const mergeRequest = `'$CI_PIPELINE_SOURCE == "merge_request_event"'`;
const defaultBranch = `'$CI_COMMIT_BRANCH == $CI_DEFAULT_BRANCH'`;

/** The recipe's tests in its runtime's image; the reports are kept under the contract's names. */
export function testJob(recipe: WorkflowRecipe & { runtime: { name: string } }, image: string) {
  const { runtime, reports, licenses } = recipe;
  const { script, after } = scripts([...recipe.steps, ...(licenses?.steps ?? [])]);
  const kept = [
    ...keptAs(reports.lcov, 'tolva-coverage'),
    ...keptAs(reports.junit, 'tolva-tests'),
    ...keptAs(licenses?.path, 'tolva-sbom'),
  ];
  const afterScript = [...after, ...kept.map(({ copy }) => copy).flatMap(scriptItem)];
  return [
    'tolva-test:',
    `  image: ${image}`,
    '  stage: test',
    '  needs: []',
    ...rules([mergeRequest, defaultBranch]),
    ...section('before_script', setupOf(runtime).flatMap(scriptItem)),
    ...section('script', script),
    ...section('after_script', afterScript),
    '  artifacts:',
    '    when: always',
    ...(reports.junit ? ['    reports:', `      junit: ${reports.junit}`] : []),
    '    paths:',
    ...kept.map(({ artifact }) => `      - ${artifact}/`),
  ];
}

/** `tolva measure` of the head, reading the test job's reports when there is one. */
export function measureJob(tolva: string, tested: boolean): string[] {
  const head = '"${CI_MERGE_REQUEST_SOURCE_BRANCH_SHA:-$CI_COMMIT_SHA}"';
  const reports = tested ? ' --ci --artifacts .' : '';
  return [
    'tolva-measure:',
    ...tolvaJob(tested ? ['tolva-test'] : []),
    ...rules([mergeRequest, defaultBranch], 'always'),
    '  script:',
    ...scriptItem(`${tolva} quality:measure --rev ${head}${reports} --out ${bundle}`),
    '  artifacts:',
    '    paths:',
    `      - ${bundle}/`,
  ];
}

/** Judges the merge request head from the bundle and posts the tolva/verify status and report. */
export function verifyJob(tolva: string): string[] {
  return [
    'tolva-verify:',
    ...tolvaJob(['tolva-measure']),
    ...rules([mergeRequest]),
    '  script:',
    ...scriptItem(`${tolva} stage:verify --ci --bundle ${bundle}`),
  ];
}

/** Records the default branch head in tolva/history from the bundle, one job at a time. */
export function recordJob(tolva: string): string[] {
  return [
    'tolva-record:',
    ...tolvaJob(['tolva-measure']),
    ...rules([defaultBranch]),
    '  resource_group: tolva-history',
    '  script:',
    ...scriptItem(`${tolva} quality:record --bundle ${bundle}`),
  ];
}

/** A job running tolva: the node image, the whole history, and the instance's host as known. */
function tolvaJob(needs: string[]): string[] {
  return [
    `  image: ${images.node ?? ''}`,
    '  stage: test',
    `  needs: [${needs.join(', ')}]`,
    '  variables:',
    "    GIT_DEPTH: '0'",
    '    GITLAB_HOST: $CI_SERVER_HOST',
  ];
}

function rules(conditions: string[], when?: string): string[] {
  const item = (condition: string) => [
    `    - if: ${condition}`,
    ...(when ? [`      when: ${when}`] : []),
  ];
  return ['  rules:', ...conditions.flatMap(item)];
}

function keptAs(path: string | undefined, artifact: string) {
  if (!path) return [];
  return [{ artifact, copy: `mkdir -p ${artifact} && cp ${path} ${artifact}/ || true` }];
}

function section(key: string, lines: string[]): string[] {
  return lines.length ? [`  ${key}:`, ...lines] : [];
}

function setupOf(runtime: { name: string; setup?: string[] }): string[] {
  return [...(imageSetup[runtime.name] ?? []), ...asRoot(runtime.setup ?? [])];
}
