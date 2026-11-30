import { createRequire } from 'node:module';
import { isAbsolute, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { pluginIssues, type Module, type Plugin } from '@tolva/core';
import type { CommandContext } from './cli/command.ts';
import { CliError } from './cli/errors.ts';
import { builtinPlugins } from './builtins/index.ts';
import { localModule } from './local-rules.ts';
import { materializePlugin } from './plugin-revision/materialize.ts';
import { registryOf, type Registry } from './registry.ts';

type PluginContext = Pick<CommandContext, 'config' | 'cwd'>;

/** Built-ins first, then owner plugins, then repository plugins, then the repository's own rules. */
export async function loadRegistry(
  ctx: PluginContext,
  builtins: Plugin[] = builtinPlugins(),
): Promise<Registry> {
  const owner = (ctx.config.owner?.plugins ?? []).map((s) => loadPlugin(s, ctx.cwd));
  const repo = (ctx.config.repo?.plugins ?? []).map((s) => loadRepositoryPlugin(s, ctx));
  const plugins = await Promise.all([...owner, ...repo]);
  return registryOf([...builtins, ...plugins, ...repositoryRules(ctx)]);
}

/** Built-ins and owner plugins only: for what spans repositories, or runs before a base is known. */
export function ownerRegistry(ctx: PluginContext): Promise<Registry> {
  return loadRegistry({ cwd: ctx.cwd, config: { ...ctx.config, repo: undefined } });
}

/** The modules a command runs: the given ones in place of the built-in modules, then configured ones. */
export async function resolveModules(ctx: PluginContext, modules: Module[]): Promise<Module[]> {
  return (await loadRegistry(ctx, builtinPlugins(modules))).modules;
}

export async function loadPlugin(specifier: string, root: string): Promise<Plugin> {
  return importPlugin(specifier, urlOf(specifier, root));
}

/**
 * A relative repository plugin comes from the commit the repository config was read from, so a
 * checkout cannot swap the code its base branch opted into; packages still resolve from the machine.
 */
async function loadRepositoryPlugin(specifier: string, ctx: PluginContext): Promise<Plugin> {
  const revision = ctx.config.repoRevision;
  if (!revision || !isRelative(specifier)) return loadPlugin(specifier, ctx.cwd);
  const path = await materializePlugin(ctx.cwd, revision, specifier);
  return importPlugin(specifier, pathToFileURL(path).href);
}

async function importPlugin(specifier: string, url: string): Promise<Plugin> {
  const loaded = (await import(url).catch((error: unknown) => {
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
  if (isRelative(specifier) || isAbsolute(specifier))
    return pathToFileURL(isAbsolute(specifier) ? specifier : join(root, specifier)).href;
  return pathToFileURL(createRequire(join(root, 'package.json')).resolve(specifier)).href;
}

function isRelative(specifier: string): boolean {
  return specifier.startsWith('.');
}
