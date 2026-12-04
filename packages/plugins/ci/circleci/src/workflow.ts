import type { CiWorkflow, WorkflowInput } from '@tolva/core';
import { recipeImage, tolvaNpx } from '@tolva/plugin';
import { workflowPath } from './config.ts';
import { images } from './images.ts';
import { setup } from './setup.ts';
import { measureJob, recordJob, testJob, verifyJob } from './workflow-jobs.ts';

/** tolva's repository; init pins it to a release, whose version the jobs run from npm. */
export const tolvaRepository = 'tolva-dev/tolva';

export const workflow: CiWorkflow = {
  path: workflowPath,
  uses: [tolvaRepository],
  pins: {},
  setup,
  render: workflowTemplate,
};

/**
 * tolva's jobs as an orb-free CircleCI config: test with the recipe when its runtime has an image,
 * measure every commit, verify pull requests from the bundle, record the default branch from it.
 */
export function workflowTemplate({ defaultBranch, pins, recipe }: WorkflowInput): string {
  const tolva = tolvaNpx(pins.get(tolvaRepository));
  const tested = recipe && recipeImage(recipe, images);
  return [
    ...header(tested ? recipe.id : undefined),
    'version: 2.1',
    '',
    'jobs:',
    ...(tested ? [...testJob(tested.recipe, tested.image), ''] : []),
    ...measureJob(tolva),
    '',
    ...verifyJob(tolva),
    '',
    ...recordJob(tolva),
    '',
    ...workflows(defaultBranch, Boolean(tested)),
    '',
  ].join('\n');
}

function header(recipe: string | undefined): string[] {
  const tested = recipe
    ? [`# test runs the tests with JUnit and coverage (${recipe}) and stores the reports; measure`]
    : [
        '# To include test results and coverage, store the reports from your own jobs as in',
        '# https://github.com/tolva-dev/tolva/blob/main/docs/support.md#ci-artifacts; measure',
      ];
  return [
    ...tested,
    '# runs tolva measure, then verify judges pull requests and record keeps the default branch,',
    '# both from its bundle. The jobs read the forge and CircleCI tokens from the `tolva` context.',
    '',
  ];
}

function workflows(defaultBranch: string, tested: boolean): string[] {
  const branches = (key: string) => [
    '          filters:',
    '            branches:',
    `              ${key}: ${defaultBranch}`,
  ];
  return [
    'workflows:',
    '  tolva:',
    '    jobs:',
    ...(tested ? ['      - test'] : []),
    '      - measure:',
    '          context: tolva',
    ...(tested ? ['          requires:', '            - test: [success, failed]'] : []),
    '      - verify:',
    '          context: tolva',
    '          requires: [measure]',
    ...branches('ignore'),
    '      - record:',
    '          context: tolva',
    '          requires: [measure]',
    '          serial-group: << pipeline.project.slug >>/tolva-history',
    ...branches('only'),
  ];
}
