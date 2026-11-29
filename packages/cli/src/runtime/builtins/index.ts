import type { Module, Plugin } from '@tolva/core';
import { builtinPlugin } from '@tolva/modules';
import { claudePlugin } from '@tolva/plugin-agents-claude';
import { codexPlugin } from '@tolva/plugin-agents-codex';
import dependabot from '@tolva/plugin-bots-dependabot';
import renovate from '@tolva/plugin-bots-renovate';
import { circleciPlugin } from '@tolva/plugin-ci-circleci';
import { githubActionsPlugin } from '@tolva/plugin-ci-github-actions';
import githubPlugin from '@tolva/plugin-forge-github';
import coderabbit from '@tolva/plugin-reviewers-coderabbit';
import { registryOf, type Registry } from '../registry.ts';
import { ecosystemPlugins } from './ecosystems.ts';
import { reportPlugins } from './reports.ts';

const plugins: Plugin[] = [
  builtinPlugin,
  githubPlugin,
  claudePlugin,
  codexPlugin,
  coderabbit,
  dependabot,
  renovate,
  ...reportPlugins,
  circleciPlugin,
  githubActionsPlugin,
  ...ecosystemPlugins,
];

/** The registry of built-ins alone, for call sites that do not load configured plugins yet. */
export const builtins: Registry = registryOf(plugins);

/** Every built-in module, whichever built-in plugin brings it. */
export const builtinModules: Module[] = builtins.modules;

/** tolva's own plugins, loaded before any configured one; `modules` replaces every built-in module. */
export function builtinPlugins(modules: Module[] = builtinModules): Plugin[] {
  const others = plugins.slice(1).map((plugin) => ({ ...plugin, modules: [] }));
  return [{ ...builtinPlugin, modules }, ...others];
}
