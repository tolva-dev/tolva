import type { Module, Plugin } from '@tolva/core';
import { builtinModules, builtinPlugin } from '@tolva/modules';
import { claudePlugin } from '@tolva/plugin-agents-claude';
import { codexPlugin } from '@tolva/plugin-agents-codex';
import { registryOf, type Registry } from '../registry.ts';
import { cliPlugin } from './cli.ts';
import { forgePlugin } from './forge.ts';

/** tolva's own plugins, loaded before any configured one; `modules` replaces the built-in modules. */
export function builtinPlugins(modules: Module[] = builtinModules): Plugin[] {
  return [{ ...builtinPlugin, modules }, forgePlugin, claudePlugin, codexPlugin, cliPlugin];
}

/** The registry of built-ins alone, for call sites that do not load configured plugins yet. */
export const builtins: Registry = registryOf(builtinPlugins());
