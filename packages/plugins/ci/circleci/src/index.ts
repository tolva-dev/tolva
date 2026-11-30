import type { CiProvider, Module, Plugin } from '@tolva/core';
import { artifactSetup } from './artifact-setup.ts';
import { artifacts } from './artifacts.ts';
import { circleciConfig, configPath } from './config.ts';
import { circleciLegacyConfig } from './rules.ts';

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
  artifacts,
  artifactSetup,
};

export const circleciPlugin: Plugin = {
  name: '@tolva/plugin-ci-circleci',
  ci: [circleci],
  modules: [circleciModule],
};
