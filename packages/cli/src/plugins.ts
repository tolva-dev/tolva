import { createRequire } from 'node:module';
import { isAbsolute, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { pluginIssues, type Ecosystem, type Module, type Plugin } from '@tolva/core';
import type { CommandContext } from './command.ts';
import { CliError } from './errors.ts';
import { builtinPlugins } from './runtime/builtins/index.ts';
import { localModule } from './runtime/local-rules.ts';
import { registryOf, type Registry } from './runtime/registry.ts';

type PluginContext = Pick<CommandContext, 'config' | 'cwd'>;

/** Built-ins first, then owner plugins, then repository plugins, then the repository's own rules. */
export async function loadRegistry(
  ctx: PluginContext,
  builtins: Plugin[] = builtinPlugins(),
): Promise<Registry> {
  const specifiers = [...(ctx.config.owner?.plugins ?? []), ...(ctx.config.repo?.plugins ?? [])];
  const plugins = await Promise.all(specifiers.map((specifier) => loadPlugin(specifier, ctx.cwd)));
  return registryOf([...builtins, ...plugins, ...repositoryRules(ctx)]);
}

/** The modules a command runs: the given ones in place of the built-in modules, then configured ones. */
export async function resolveModules(ctx: PluginContext, modules: Module[]): Promise<Module[]> {
  return (await loadRegistry(ctx, builtinPlugins(modules))).modules;
}

/** The ecosystems a command reads: the built-in ones, then those of configured plugins. */
export async function resolveEcosystems(ctx: PluginContext): Promise<Ecosystem[]> {
  return (await loadRegistry(ctx)).ecosystems;
}

export async function loadPlugin(specifier: string, root: string): Promise<Plugin> {
  const loaded = (await import(urlOf(specifier, root)).catch((error: unknown) => {
    throw new CliError(
      `cannot load plugin ${specifier}: ${error instanceof Error ? error.message : String(error)}`,
    );
  })) as { default?: unknown; plugin?: unknown };
  const plugin = loaded.default ?? loaded.plugin;
  const issues = pluginIssues(plugin);
  if (issues.length > 0) throw new CliError(`plugin ${specifier}: ${issues.join('; ')}`);
  return plugin as Plugin;
}

function repositoryRules(ctx: PluginContext): Plugin[] {
  const rules = ctx.config.repo?.rules ?? [];
  return rules.length ? [{ name: '.tolva/config.yml rules', modules: [localModule(rules)] }] : [];
}

/** Paths resolve from the repository root; package names from the repository's node_modules. */
function urlOf(specifier: string, root: string): string {
  if (specifier.startsWith('.') || isAbsolute(specifier))
    return pathToFileURL(isAbsolute(specifier) ? specifier : join(root, specifier)).href;
  return pathToFileURL(createRequire(join(root, 'package.json')).resolve(specifier)).href;
}
