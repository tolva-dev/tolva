import { workflowPath } from './config.ts';

/** What the owner sets up in CircleCI before the jobs run, for init's pull request body. */
export const setup: string[] = [
  `CircleCI reads \`.circleci/config.yml\` unless a pipeline names another file. Add a pipeline in`,
  `the project settings whose config file is \`${workflowPath}\`, triggered by pushes and pull`,
  `requests, or copy its jobs and workflow into \`.circleci/config.yml\`. Then:`,
  '',
  '- Create a context named `tolva` with `GH_TOKEN`, a forge token that may post commit statuses',
  '  and comments and push the `tolva/history` branch, and `CIRCLE_TOKEN`, a CircleCI API token',
  '  that reads the jobs’ artifacts of a private project.',
  '- Turn on *Only build pull requests*, so a branch is verified once its pull request opens.',
  '  Builds of pull requests from forks get no context, so they are not verified.',
];
