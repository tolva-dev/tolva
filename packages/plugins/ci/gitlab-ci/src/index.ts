import type { CiProvider, Plugin } from '@tolva/core';
import { artifactSetup } from './artifact-setup.ts';
import { artifacts } from './artifacts.ts';
import { configPath, detect, event } from './run.ts';

export const gitlabCi: CiProvider = {
  id: 'gitlab-ci',
  detect,
  event,
  artifacts,
  artifactSetup,
};

export const gitlabCiPlugin: Plugin = {
  name: '@tolva/plugin-ci-gitlab-ci',
  ci: [gitlabCi],
};

export { configPath };
export default gitlabCiPlugin;
