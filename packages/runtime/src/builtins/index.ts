import {
  apiProducer,
  behaviorProducer,
  repositoryProducers,
  type Module,
  type Plugin,
} from '@tolva/core';
import { claudePlugin } from '@tolva/plugin-agents-claude';
import { codexPlugin } from '@tolva/plugin-agents-codex';
import dependabot from '@tolva/plugin-bots-dependabot';
import renovate from '@tolva/plugin-bots-renovate';
import { bitbucketPipelinesPlugin } from '@tolva/plugin-ci-bitbucket-pipelines';
import { circleciPlugin } from '@tolva/plugin-ci-circleci';
import { githubActionsPlugin } from '@tolva/plugin-ci-github-actions';
import { gitlabCiPlugin } from '@tolva/plugin-ci-gitlab-ci';
import bitbucketPlugin from '@tolva/plugin-forge-bitbucket';
import githubPlugin from '@tolva/plugin-forge-github';
import gitlabPlugin from '@tolva/plugin-forge-gitlab';
import recipes from '@tolva/plugin-recipes-builtin';
import desktop from '@tolva/plugin-notifiers-desktop';
import email from '@tolva/plugin-notifiers-email';
import slack from '@tolva/plugin-notifiers-slack';
import webhook from '@tolva/plugin-notifiers-webhook';
import coderabbit from '@tolva/plugin-reviewers-coderabbit';
import copilot from '@tolva/plugin-reviewers-copilot';
import greptile from '@tolva/plugin-reviewers-greptile';
import { registryOf, type Registry } from '../registry.ts';
import { checkPlugins } from './checks.ts';
import { ecosystemPlugins } from './ecosystems.ts';
import { reportPlugins } from './reports.ts';

const plugins: Plugin[] = [
  ...checkPlugins,
  githubPlugin,
  gitlabPlugin,
  bitbucketPlugin,
  claudePlugin,
  codexPlugin,
  coderabbit,
  copilot,
  greptile,
  dependabot,
  renovate,
  webhook,
  slack,
  email,
  desktop,
  ...reportPlugins,
  circleciPlugin,
  githubActionsPlugin,
  gitlabCiPlugin,
  bitbucketPipelinesPlugin,
  ...ecosystemPlugins,
  recipes,
  {
    name: 'tolva built-in producers',
    producers: [...repositoryProducers, apiProducer, behaviorProducer],
  },
];

/** The registry of built-ins alone, for call sites that do not load configured plugins yet. */
export const builtins: Registry = registryOf(plugins);

/** Every built-in module, whichever built-in plugin brings it. */
export const builtinModules: Module[] = builtins.modules;

/** tolva's own plugins, loaded before any configured one; `modules` replaces every built-in module. */
export function builtinPlugins(modules: Module[] = builtinModules): Plugin[] {
  if (modules === builtinModules) return plugins;
  const others = plugins.map((plugin) => ({ ...plugin, modules: [] }));
  return [{ name: 'tolva built-in modules', modules }, ...others];
}
