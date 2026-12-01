import { hashComments, type Ecosystem, type Plugin } from '@tolva/plugin';
import { container } from './container/index.ts';
import { dockerfilePattern } from './container/dockerfiles.ts';
import { dockerUpdates } from './updates.ts';
import { healthcheckHints } from './runtime-hints.ts';

/** Container images: not a language, but a package manager whose dependencies are base images. */
export const docker: Ecosystem = {
  id: 'docker',
  commentMarkers: [{ ...hashComments, names: ['Dockerfile'] }],
  markers: [{ glob: '**/{Dockerfile,*.Dockerfile}', fact: 'packageManagers', value: 'docker' }],
  runtimeConfigs: [dockerfilePattern],
  updateEcosystems: { docker: 'docker' },
  dependencyUpdates: [dockerUpdates],
  runtimeHints: [healthcheckHints],
};

export const plugin: Plugin = {
  name: '@tolva/plugin-ecosystems-docker',
  ecosystems: [docker],
  modules: [container],
};

export default plugin;
