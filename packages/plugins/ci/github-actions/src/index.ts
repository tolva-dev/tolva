import type { CiProvider, Plugin } from '@tolva/core';
import { actions } from './actions/index.ts';
import { ci } from './ci/index.ts';
import { detect, event, summary } from './run.ts';
import { workflow } from './workflow.ts';

export const githubActions: CiProvider = { id: 'github-actions', detect, event, summary, workflow };

export const githubActionsPlugin: Plugin = {
  name: '@tolva/plugin-ci-github-actions',
  ci: [githubActions],
  modules: [actions, ci],
};
