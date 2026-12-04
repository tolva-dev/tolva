/** tolva's jobs, which the repository's `.gitlab-ci.yml` includes. */
export const workflowPath = '.gitlab/ci/tolva.yml';

/** What the owner sets up in GitLab before the jobs run, for init's pull request body. */
export const setup: string[] = [
  `GitLab runs \`.gitlab-ci.yml\` only. Include tolva's jobs from it, in a pipeline whose stages`,
  'keep the default `test` stage:',
  '',
  '```yaml',
  'include:',
  `  - local: ${workflowPath}`,
  '```',
  '',
  'Then add a masked CI/CD variable `GITLAB_TOKEN`: a project access token with the `api` scope',
  'and the Developer role that may post commit statuses and notes and push the `tolva/history`',
  'branch. Leave it unprotected so merge request pipelines get it; pipelines of merge requests',
  'from forks run in the fork and do not, so they are not verified.',
  '',
  'Pushes of `tolva/history` start a branch pipeline; to keep your jobs off it, add',
  '`- if: $CI_COMMIT_BRANCH == "tolva/history"` with `when: never` to your workflow rules.',
];
