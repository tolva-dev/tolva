import type { CiProvider, Ecosystem, Plugin } from '@tolva/core';
import { actions } from './actions/index.ts';
import { artifacts, running } from './artifacts.ts';
import { ci } from './ci/index.ts';
import { failedLogs } from './logs.ts';
import { detect, event, summary } from './run.ts';
import { actionUpdates } from './updates.ts';
import { workflow } from './workflow.ts';
import { workflows } from './workflows/index.ts';
import { workflowGlob } from './workflows.ts';

export const githubActions: CiProvider = {
  id: 'github-actions',
  ...{ detect, event, summary, workflow, artifacts, running, failedLogs },
  dependencyUpdates: [actionUpdates],
};

/**
 * Workflow actions as an update ecosystem, named as update bots name it, under the CI fact; the
 * workflows also pin runtimes in setup steps and job images.
 */
export const githubActionsUpdates: Ecosystem = {
  id: 'github-actions',
  runtimeConfigs: [workflowGlob],
  updateEcosystems: { 'github-actions': 'github-actions' },
};

export const githubActionsPlugin: Plugin = {
  name: '@tolva/plugin-ci-github-actions',
  ci: [githubActions],
  ecosystems: [githubActionsUpdates],
  modules: [actions, ci, workflows],
};
