import { configPath } from './run.ts';

/** tolva's steps and pipelines, beside the repository's config, which init keeps as it is. */
export const workflowPath = '.bitbucket/tolva-pipelines.yml';

/** What the owner sets up in Bitbucket before the steps run, for init's pull request body. */
export const setup: string[] = [
  `Bitbucket runs \`${configPath}\` only and cannot include another file. Copy the step`,
  `definitions of \`${workflowPath}\` under \`definitions: steps:\` in \`${configPath}\`, and`,
  'its steps into your `pull-requests` and default branch pipelines (or use the file as',
  `\`${configPath}\` when the repository has no pipeline of its own).`,
  '',
  'Then add a secured repository variable `BITBUCKET_TOKEN`: a repository access token with the',
  '*Repositories: Write* and *Pull requests: Write* scopes, which may post commit statuses and',
  'comments, push the `tolva/history` branch, and upload the reports to Downloads. Pipelines of',
  'pull requests from forks get no secured variables, so they are not verified. Bitbucket has no',
  'push option to skip CI, so pushes of `tolva/history` run your `default` pipeline, if you have',
  "one; tolva's own pipelines run only for pull requests and the default branch.",
  '',
  'tolva-test does not fail the pipeline when the tests fail, so tolva-measure still measures the',
  'commit; tolva/verify judges the failing tests.',
];
