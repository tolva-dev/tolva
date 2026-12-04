import { slugOf, type ForgeSite, type RepoRef } from '@tolva/forge';

/** GitLab rejects note bodies longer than this. */
const commentChars = 1_000_000;

/** The project's web address on its instance. */
export function projectUrl(baseUrl: string, repo: RepoRef): string {
  return `${baseUrl.replace(/\/+$/, '')}/${slugOf(repo)}`;
}

/** How the instance shows the project on the web, and the longest note it takes. */
export function gitlabSite(baseUrl: string, repo: RepoRef): ForgeSite {
  const base = projectUrl(baseUrl, repo);
  return {
    name: 'GitLab',
    web: {
      blob: `${base}/-/blob/{ref}/{path}`,
      commit: `${base}/-/commit/{sha}`,
      line: '#L{start}',
      lines: '#L{start}-{end}',
      pull: `${base}/-/merge_requests/{number}`,
    },
    limits: { commentChars },
  };
}
