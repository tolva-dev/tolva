import { outputOf, signalOf, type Rule, type Signal } from '@tolva/core';
import { gitlabCiConfig, type GitLabCiConfig } from './config.ts';

const topLevelKey = /^([^\s#][^:]*):/;
const onlyExcept = /^\s+(only|except):/;

export const gitlabOnlyExcept: Rule = {
  id: 'ci/gitlab-only-except',
  summary: 'GitLab CI jobs that choose when to run with only or except instead of rules',
  aspect: 'maintainability',
  severity: 'low',
  uses: [gitlabCiConfig.id],
  brief:
    'Replace `only` and `except` in the flagged GitLab CI job with equivalent `rules`, so the job runs in exactly the same pipelines (branches, tags, merge requests, changes, variables) as before.',
  detect: (input) => {
    const config = outputOf(input, gitlabCiConfig);
    return config ? jobsUsing(config) : [];
  },
};

function jobsUsing(config: GitLabCiConfig): Signal[] {
  const found = config.lines.flatMap((line, index) => {
    const key = onlyExcept.exec(line)?.[1];
    return key ? [{ job: jobAbove(config.lines, index), key, line: index + 1 }] : [];
  });
  return found.map(({ job, key, line }) =>
    signalOf(gitlabOnlyExcept, 'gitlab-ci', {
      target: { kind: 'file', id: config.path },
      location: { path: config.path, startLine: line },
      message: `${job} uses \`${key}\`, which GitLab no longer develops; use \`rules\``,
      value: { job, key },
      key: [config.path, job, key],
      fixable: 'agent',
    }),
  );
}

function jobAbove(lines: readonly string[], index: number): string {
  const above = lines.slice(0, index).findLast((line) => topLevelKey.test(line));
  return topLevelKey.exec(above ?? '')?.[1]?.trim() ?? 'a job';
}
