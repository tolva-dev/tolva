import type { Module } from '@tolva/core';
import { repositoryFiles } from './files.ts';
import { missingLicense, missingReadme, uncoveredEcosystem } from './rules.ts';

export const repository: Module = {
  id: 'repository',
  summary: 'Repository essentials: license, README, and dependency update coverage',
  appliesTo: () => true,
  providers: [repositoryFiles],
  rules: [missingLicense, missingReadme, uncoveredEcosystem],
};
