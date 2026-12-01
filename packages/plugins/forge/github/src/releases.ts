import { jsonField, jsonReleaseRegistry } from '@tolva/plugin';

/** A repository's latest GitHub release, as `owner/name`; a token raises the rate limit. */
export const githubReleases = jsonReleaseRegistry({
  id: 'github',
  url: (name) => `https://api.github.com/repos/${name}/releases/latest`,
  version: (body) => jsonField(body, 'tag_name'),
  headers: (env) => {
    const token = env.GITHUB_TOKEN ?? env.GH_TOKEN;
    return token ? { authorization: `Bearer ${token}` } : {};
  },
});
