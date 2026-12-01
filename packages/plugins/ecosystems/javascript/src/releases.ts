import { jsonField, jsonReleaseRegistry } from '@tolva/plugin';

/** The npm registry, where `npx` tools are fetched from. */
export const npmReleases = jsonReleaseRegistry(
  {
    id: 'npm',
    url: (name) => `https://registry.npmjs.org/${name}/latest`,
    version: (body) => jsonField(body, 'version'),
  },
  'npx',
);
