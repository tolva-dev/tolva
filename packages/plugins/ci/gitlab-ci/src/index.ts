import type { CiProvider, Ecosystem, Module, Plugin } from '@tolva/core';
import { artifacts } from './artifacts.ts';
import { gitlabCiConfig } from './config.ts';
import { gitlabUnpinnedInclude } from './includes.ts';
import { failedLogs } from './logs.ts';
import { gitlabOnlyExcept } from './only-except.ts';
import { configPath, detect, event } from './run.ts';
import { workflowPath } from './setup.ts';
import { workflow } from './workflow.ts';

export const gitlabCiModule: Module = {
  id: 'gitlab-ci',
  summary: 'GitLab CI includes that can change under the pipeline, and jobs still on only/except',
  appliesTo: (facts) => facts.ci.includes('gitlab-ci'),
  providers: [gitlabCiConfig],
  rules: [gitlabUnpinnedInclude, gitlabOnlyExcept],
};

export const gitlabCi: CiProvider = {
  id: 'gitlab-ci',
  detect,
  event,
  workflow,
  artifacts,
  failedLogs,
};

/** The configuration as a place that pins runtimes, in job images. */
export const gitlabCiConfigs: Ecosystem = {
  id: 'gitlab-ci',
  runtimeConfigs: [configPath, workflowPath],
};

export const gitlabCiPlugin: Plugin = {
  name: '@tolva/plugin-ci-gitlab-ci',
  ci: [gitlabCi],
  ecosystems: [gitlabCiConfigs],
  modules: [gitlabCiModule],
};

export { configPath };
export default gitlabCiPlugin;
