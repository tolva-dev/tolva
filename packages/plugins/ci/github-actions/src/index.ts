import type { CiProvider, Plugin } from '@tolva/core';
import { actions } from './actions/index.ts';
import { artifacts } from './artifacts.ts';
import { ci } from './ci/index.ts';
import { detect, event, summary } from './run.ts';
import { actionUpdates } from './updates.ts';
import { workflow } from './workflow.ts';

export const githubActions: CiProvider = {
  id: 'github-actions',
  ...{ detect, event, summary, workflow, artifacts },
  dependencyUpdates: [actionUpdates],
};

export const githubActionsPlugin: Plugin = {
  name: '@tolva/plugin-ci-github-actions',
  ci: [githubActions],
  modules: [actions, ci],
};
