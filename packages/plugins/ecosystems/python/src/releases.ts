import { jsonField, jsonReleaseRegistry } from '@tolva/plugin';

/** PyPI, where `uvx` tools are fetched from. */
export const pypiReleases = jsonReleaseRegistry(
  {
    id: 'pypi',
    url: (name) => `https://pypi.org/pypi/${name}/json`,
    version: (body) => jsonField(jsonField(body, 'info'), 'version'),
  },
  'uvx',
);
