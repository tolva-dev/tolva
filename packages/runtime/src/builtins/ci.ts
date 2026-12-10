import type { Plugin } from '@tolva/core';
import { bitbucketPipelinesPlugin } from '@tolva/plugin-ci-bitbucket-pipelines';
import { circleciPlugin } from '@tolva/plugin-ci-circleci';
import { githubActionsPlugin } from '@tolva/plugin-ci-github-actions';
import { gitlabCiPlugin } from '@tolva/plugin-ci-gitlab-ci';

/** The built-in CI plugins, in load order; light enough to read CI without every built-in module. */
export const ciPlugins: Plugin[] = [
  circleciPlugin,
  githubActionsPlugin,
  gitlabCiPlugin,
  bitbucketPipelinesPlugin,
];
