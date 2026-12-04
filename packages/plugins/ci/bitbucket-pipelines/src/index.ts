import type { CiProvider, Plugin } from '@tolva/core';
import { artifactSetup } from './artifact-setup.ts';
import { artifacts } from './artifacts.ts';
import { configPath, detect, event } from './run.ts';

export const bitbucketPipelines: CiProvider = {
  id: 'bitbucket-pipelines',
  detect,
  event,
  artifacts,
  artifactSetup,
};

export const bitbucketPipelinesPlugin: Plugin = {
  name: '@tolva/plugin-ci-bitbucket-pipelines',
  ci: [bitbucketPipelines],
};

export { configPath };
export default bitbucketPipelinesPlugin;
