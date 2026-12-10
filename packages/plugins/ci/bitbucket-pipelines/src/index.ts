import type { CiProvider, Ecosystem, Module, Plugin } from '@tolva/core';
import { tolvaReferences } from '@tolva/plugin';
import { artifactSetup } from './artifact-setup.ts';
import { artifacts } from './artifacts.ts';
import { pipelinesConfig } from './config.ts';
import { bitbucketUnpinnedImage, bitbucketUnpinnedPipe } from './pinning.ts';
import { configPath, detect, event } from './run.ts';
import { setup, workflowPath } from './setup.ts';
import { workflowTemplate } from './workflow.ts';

export const bitbucketPipelinesModule: Module = {
  id: 'bitbucket-pipelines',
  summary: 'Bitbucket Pipelines images and pipes that can change under the pipeline',
  appliesTo: (facts) => facts.ci.includes('bitbucket-pipelines'),
  providers: [pipelinesConfig],
  rules: [bitbucketUnpinnedImage, bitbucketUnpinnedPipe],
};

export const bitbucketPipelines: CiProvider = {
  id: 'bitbucket-pipelines',
  detect,
  event,
  workflow: {
    path: workflowPath,
    ...tolvaReferences,
    setup,
    render: workflowTemplate,
  },
  artifacts,
  artifactSetup,
};

/** The configuration as a place that pins runtimes, in step images. */
export const bitbucketPipelinesConfigs: Ecosystem = {
  id: 'bitbucket-pipelines',
  runtimeConfigs: [configPath, workflowPath],
};

export const bitbucketPipelinesPlugin: Plugin = {
  name: '@tolva/plugin-ci-bitbucket-pipelines',
  ci: [bitbucketPipelines],
  ecosystems: [bitbucketPipelinesConfigs],
  modules: [bitbucketPipelinesModule],
};

export { configPath };
export default bitbucketPipelinesPlugin;
