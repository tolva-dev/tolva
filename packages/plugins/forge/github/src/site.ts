import type { ForgeSite, RepoRef } from '@tolva/forge';

/** GitHub rejects comment bodies longer than this. */
const commentChars = 65_536;
/** GitHub takes at most this many annotations in one check run request. */
const annotations = 50;

/** How github.com shows the repository on the web, and the longest comment it takes. */
export function githubSite(repo: RepoRef): ForgeSite {
  const base = `https://github.com/${repo.owner}/${repo.name}`;
  return {
    name: 'GitHub',
    web: {
      blob: `${base}/blob/{ref}/{path}`,
      commit: `${base}/commit/{sha}`,
      line: '#L{start}',
      lines: '#L{start}-L{end}',
      pull: `${base}/pull/{number}`,
      issue: `${base}/issues/{number}`,
      run: `${base}/actions/runs/{id}`,
    },
    limits: { commentChars, annotations },
  };
}
