import { createRequire } from 'node:module';
import { isAbsolute, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { pluginIssues, type Module, type Plugin } from '@tolva/core';
import { localModule } from '@tolva/modules';
import type { CommandContext } from './command.ts';
import { CliError } from './errors.ts';

/** The modules a command runs: the given ones, then configured plugins, then the repository's own rules. */
export async function resolveModules(ctx: CommandContext, modules: Module[]): Promise<Module[]> {
  const specifiers = [...(ctx.config.owner?.plugins ?? []), ...(ctx.config.repo?.plugins ?? [])];
  const plugins = await Promise.all(specifiers.map((specifier) => loadPlugin(specifier, ctx.cwd)));
  const local = ctx.config.repo?.rules?.length ? [localModule(ctx.config.repo.rules)] : [];
  const all = [...modules, ...plugins.flatMap((plugin) => plugin.modules), ...local];
  const duplicate = all.find(
    (module, index) => all.findIndex((other) => other.id === module.id) !== index,
  );
  if (duplicate)
    throw new CliError(`two modules share the id ${duplicate.id}; rename one in its plugin`);
  return all;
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

/** Paths resolve from the repository root; package names from the repository's node_modules. */
function urlOf(specifier: string, root: string): string {
  if (specifier.startsWith('.') || isAbsolute(specifier))
    return pathToFileURL(isAbsolute(specifier) ? specifier : join(root, specifier)).href;
  return pathToFileURL(createRequire(join(root, 'package.json')).resolve(specifier)).href;
}
