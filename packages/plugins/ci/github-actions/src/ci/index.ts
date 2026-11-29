import type { Module } from '@tolva/core';
import { workflows } from '../workflows.ts';
import { deprecatedWorkflowCommand, retiredRunner } from './rules.ts';

export const ci: Module = {
  id: 'ci',
  summary: 'CI configuration that no longer runs or soon will not',
  appliesTo: (facts) => facts.ci.includes('github-actions'),
  providers: [workflows],
  rules: [deprecatedWorkflowCommand, retiredRunner],
};
