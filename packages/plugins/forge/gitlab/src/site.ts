import { slugOf, type ForgeSite, type RepoRef } from '@tolva/forge';

/** GitLab rejects note bodies longer than this. */
const commentChars = 1_000_000;

/** The project's web address on its instance. */
export function projectUrl(baseUrl: string, repo: RepoRef): string {
  return `${withoutTrailingSlashes(baseUrl)}/${slugOf(repo)}`;
}

/** The address without its trailing slashes, in linear time. */
export function withoutTrailingSlashes(url: string): string {
  const end = [...url].findLastIndex((char) => char !== '/');
  return url.slice(0, end + 1);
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
      issue: `${base}/-/issues/{number}`,
      run: `${base}/-/pipelines/{id}`,
    },
    limits: { commentChars },
  };
}
