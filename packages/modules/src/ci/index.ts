import type { Module } from '@tolva/core';
import { workflows } from '../shared/github-workflows.ts';
import { circleciConfig } from './circleci.ts';
import { circleciLegacyConfig, deprecatedWorkflowCommand, retiredRunner } from './rules.ts';

export const ci: Module = {
  id: 'ci',
  summary: 'CI configuration that no longer runs or soon will not',
  appliesTo: (facts) => facts.ci.length > 0,
  providers: [workflows, circleciConfig],
  rules: [circleciLegacyConfig, deprecatedWorkflowCommand, retiredRunner],
};
