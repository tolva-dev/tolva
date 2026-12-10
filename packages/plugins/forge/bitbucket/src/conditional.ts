import { conditionalReads, type Conditional } from '@tolva/forge';
import { apiBase, headers, repositoryPath, type BitbucketOptions } from './client.ts';

/** Conditional GETs under the repository, answered with a 304 while nothing changed. */
export function conditional(options: BitbucketOptions): Conditional {
  const prefix = `${apiBase}${repositoryPath(options.repo)}`;
  return conditionalReads({
    fetch: options.fetch ?? globalThis.fetch,
    forge: 'Bitbucket',
    url: (path) => prefix + path,
    headers: () => headers(options),
  });
}
