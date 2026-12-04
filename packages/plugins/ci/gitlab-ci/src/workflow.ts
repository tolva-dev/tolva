import type { CiWorkflow, WorkflowInput } from '@tolva/core';
import { recipeImage, tolvaNpx } from '@tolva/plugin';
import { images } from './images.ts';
import { measureJob, recordJob, testJob, verifyJob } from './jobs.ts';
import { setup, workflowPath } from './setup.ts';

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
 * tolva's jobs for `.gitlab-ci.yml` to include: test with the recipe when its runtime has an image,
 * measure merge requests and the default branch, verify merge requests, record the default branch.
 */
export function workflowTemplate({ pins, recipe }: WorkflowInput): string {
  const tested = recipe && recipeImage(recipe, images);
  const tolva = tolvaNpx(pins.get(tolvaRepository));
  const test = tested ? [...testJob(tested.recipe, tested.image), ''] : [];
  return [
    ...header(tested ? recipe.id : undefined),
    ...test,
    ...measureJob(tolva, Boolean(tested)),
    '',
    ...verifyJob(tolva),
    '',
    ...recordJob(tolva),
    '',
  ].join('\n');
}

function header(recipe: string | undefined): string[] {
  const tested = recipe
    ? [`# tolva-test runs the tests with JUnit and coverage (${recipe}) and keeps the reports;`]
    : [
        '# To include test results and coverage, keep the reports in your own jobs as in',
        '# https://github.com/tolva-dev/tolva/blob/main/docs/support.md#ci-artifacts and add',
        '# those jobs to the needs of tolva-measure;',
      ];
  return [
    ...tested,
    '# tolva-measure runs tolva measure, then tolva-verify judges merge requests and tolva-record',
    '# keeps the default branch, both from its bundle. Include this file from .gitlab-ci.yml; the',
    '# jobs read the forge token from the GITLAB_TOKEN CI/CD variable.',
    '',
  ];
}
