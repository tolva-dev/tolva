import type { Module } from '@tolva/core';
import { expressionInjection } from './expression-injection.ts';
import { missingPermissions } from './missing-permissions.ts';
import { missingTimeout } from './missing-timeout.ts';
import { pullRequestTargetCheckout } from './pull-request-target.ts';
import { unpinnedAction } from './unpinned-action.ts';
import { workflows } from '../shared/github-workflows.ts';

export const actions: Module = {
  id: 'actions',
  summary: 'Hardening of GitHub Actions workflows',
  appliesTo: (facts) => facts.ci.includes('github-actions'),
  providers: [workflows],
  rules: [
    unpinnedAction,
    missingPermissions,
    pullRequestTargetCheckout,
    expressionInjection,
    missingTimeout,
  ],
};
