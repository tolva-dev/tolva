import type { WorkflowInput } from '@tolva/core';
import { dockerImages, recipeImage, tolvaNpx } from '@tolva/plugin';
import { measureStep, recordStep, testStep, verifyStep } from './steps.ts';

/** tolva's repository; init pins it to a release, whose version the steps run from npm. */
export const tolvaRepository = 'tolva-dev/tolva';

/**
 * tolva's steps as a Bitbucket Pipelines config: test with the recipe when its runtime has an
 * image, measure every pull request and default branch commit, verify pull requests, record the
 * default branch.
 */
export function workflowTemplate({ defaultBranch, pins, recipe }: WorkflowInput): string {
  const tested = recipe && recipeImage(recipe, dockerImages);
  const tolva = tolvaNpx(pins.get(tolvaRepository));
  const test = tested ? testStep(tested) : [];
  return [
    ...header(tested ? recipe.id : undefined),
    'definitions:',
    '  steps:',
    ...test,
    ...measureStep(tolva, Boolean(tested)),
    ...verifyStep(tolva),
    ...recordStep(tolva),
    '',
    ...pipelines(defaultBranch, Boolean(tested)),
    '',
  ].join('\n');
}

function header(recipe: string | undefined): string[] {
  const tested = recipe
    ? [`# tolva-test runs the tests with JUnit and coverage (${recipe}) and keeps the reports;`]
    : [
        '# To include test results and coverage, keep the reports in your own steps as in',
        '# https://github.com/tolva-dev/tolva/blob/main/docs/support.md#ci-artifacts;',
      ];
  return [
    ...tested,
    '# tolva-measure runs tolva measure and uploads the reports and its bundle to Downloads, then',
    '# tolva-verify judges pull requests and tolva-record keeps the default branch, both from the',
    '# bundle. Copy these into bitbucket-pipelines.yml; the steps read the forge token from the',
    '# BITBUCKET_TOKEN repository variable.',
    '',
  ];
}

function pipelines(defaultBranch: string, tested: boolean): string[] {
  const steps = (last: string) =>
    [...(tested ? ['tolva-test'] : []), 'tolva-measure', last].map(
      (name) => `      - step: *${name}`,
    );
  return [
    'pipelines:',
    '  pull-requests:',
    "    '**':",
    ...steps('tolva-verify'),
    '  branches:',
    `    ${defaultBranch}:`,
    ...steps('tolva-record'),
  ];
}
