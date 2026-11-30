import type { Ecosystem, Plugin } from '@tolva/plugin';
import { dockerUpdates } from './updates.ts';
import { healthcheckHints } from './runtime-hints.ts';

/** Container images: not a language, but a package manager whose dependencies are base images. */
export const docker: Ecosystem = {
  id: 'docker',
  markers: [{ glob: '**/{Dockerfile,*.Dockerfile}', fact: 'packageManagers', value: 'docker' }],
  updateEcosystems: { docker: 'docker' },
  dependencyUpdates: [dockerUpdates],
  runtimeHints: [healthcheckHints],
};

export const plugin: Plugin = { name: '@tolva/plugin-ecosystems-docker', ecosystems: [docker] };

export default plugin;
