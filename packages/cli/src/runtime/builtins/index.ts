import type { Module, Plugin } from '@tolva/core';
import { builtinPlugin } from '@tolva/modules';
import { claudePlugin } from '@tolva/plugin-agents-claude';
import { codexPlugin } from '@tolva/plugin-agents-codex';
import { circleciPlugin } from '@tolva/plugin-ci-circleci';
import { githubActionsPlugin } from '@tolva/plugin-ci-github-actions';
import { registryOf, type Registry } from '../registry.ts';
import { cliPlugin } from './cli.ts';
import { forgePlugin } from './forge.ts';

const plugins: Plugin[] = [
  builtinPlugin,
  forgePlugin,
  claudePlugin,
  codexPlugin,
  cliPlugin,
  circleciPlugin,
  githubActionsPlugin,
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
