import { conditionalReads, type Conditional } from '@tolva/forge';
import { apiBase, headers, projectPath, type GitLabOptions } from './client.ts';

/** Conditional GETs under the project, which GitLab answers with a 304 while nothing changed. */
export function conditional(options: GitLabOptions): Conditional {
  const prefix = `${apiBase(options)}${projectPath(options.repo)}`;
  return conditionalReads({
    fetch: options.fetch ?? globalThis.fetch,
    forge: 'GitLab',
    url: (path) => prefix + path,
    headers: () => headers(options.token),
  });
}
