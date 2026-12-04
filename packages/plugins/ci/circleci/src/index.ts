import type { CiProvider, Ecosystem, Module, Plugin } from '@tolva/core';
import { artifacts } from './artifacts.ts';
import { circleciConfig, configPath, workflowPath } from './config.ts';
import { event } from './event.ts';
import { circleciLegacyConfig } from './rules.ts';
import { workflow } from './workflow.ts';

export const circleciModule: Module = {
  id: 'circleci',
  summary: 'CircleCI configuration that no longer runs',
  appliesTo: (facts) => facts.ci.includes('circleci'),
  providers: [circleciConfig],
  rules: [circleciLegacyConfig],
};

export const circleci: CiProvider = {
  id: 'circleci',
  detect: async (fs) => (await fs.read(configPath)) !== undefined,
  event,
  workflow,
  artifacts,
};

/** The configuration as a place that pins runtimes, in job images. */
export const circleciConfigs: Ecosystem = {
  id: 'circleci',
  runtimeConfigs: [configPath, workflowPath],
};

export const circleciPlugin: Plugin = {
  name: '@tolva/plugin-ci-circleci',
  ci: [circleci],
  ecosystems: [circleciConfigs],
  modules: [circleciModule],
};
