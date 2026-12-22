import { slugOf, type ForgeSite, type RepoRef } from '@tolva/forge';

/** Bitbucket documents no comment limit; this keeps comments well within what it is known to take. */
const commentChars = 32_768;

const bitbucketWeb = 'https://bitbucket.org';

/** The repository's web address. */
export function repositoryUrl(repo: RepoRef): string {
  return `${bitbucketWeb}/${slugOf(repo)}`;
}

/** How Bitbucket shows the repository on the web, and the longest comment it takes. */
export function bitbucketSite(repo: RepoRef): ForgeSite {
  const base = repositoryUrl(repo);
  return {
    name: 'Bitbucket',
    web: {
      blob: `${base}/src/{ref}/{path}`,
      commit: `${base}/commits/{sha}`,
      line: '#lines-{start}',
      lines: '#lines-{start}:{end}',
      pull: `${base}/pull-requests/{number}`,
      issue: `${base}/issues/{number}`,
      run: `${base}/pipelines/results/{id}`,
    },
    limits: { commentChars },
  };
}
