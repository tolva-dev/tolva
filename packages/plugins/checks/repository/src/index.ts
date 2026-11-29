import type { Module, Plugin } from '@tolva/core';
import { repositoryFiles } from './files.ts';
import { missingLicense, missingReadme } from './rules.ts';
import { uncoveredEcosystem } from './uncovered.ts';

export const repository: Module = {
  id: 'repository',
  summary: 'Repository essentials: license, README, and dependency update coverage',
  appliesTo: () => true,
  providers: [repositoryFiles],
  rules: [missingLicense, missingReadme, uncoveredEcosystem],
};

export const plugin: Plugin = { name: '@tolva/plugin-checks-repository', modules: [repository] };

export default plugin;
