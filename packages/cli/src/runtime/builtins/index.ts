import type { Module, Plugin } from '@tolva/core';
import { builtinModules, builtinPlugin } from '@tolva/modules';
import { claudePlugin } from '@tolva/plugin-agents-claude';
import { codexPlugin } from '@tolva/plugin-agents-codex';
import dependabot from '@tolva/plugin-bots-dependabot';
import renovate from '@tolva/plugin-bots-renovate';
import coderabbit from '@tolva/plugin-reviewers-coderabbit';
import { registryOf, type Registry } from '../registry.ts';
import { forgePlugin } from './forge.ts';
import { reportPlugins } from './reports.ts';

/** tolva's own plugins, loaded before any configured one; `modules` replaces the built-in modules. */
export function builtinPlugins(modules: Module[] = builtinModules): Plugin[] {
  return [
    { ...builtinPlugin, modules },
    forgePlugin,
    claudePlugin,
    codexPlugin,
    coderabbit,
    dependabot,
    renovate,
    ...reportPlugins,
  ];
}

/** The registry of built-ins alone, for call sites that do not load configured plugins yet. */
export const builtins: Registry = registryOf(builtinPlugins());
