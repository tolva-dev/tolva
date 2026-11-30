import type { CiProvider, Ecosystem, Plugin } from '@tolva/core';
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

/** Workflow actions as an update ecosystem, named as update bots name it, under the CI fact. */
export const githubActionsUpdates: Ecosystem = {
  id: 'github-actions',
  updateEcosystems: { 'github-actions': 'github-actions' },
};

export const githubActionsPlugin: Plugin = {
  name: '@tolva/plugin-ci-github-actions',
  ci: [githubActions],
  ecosystems: [githubActionsUpdates],
  modules: [actions, ci],
};
