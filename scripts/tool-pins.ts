import { readFile } from 'node:fs/promises';
import type {
  Module,
  Plugin,
  Provider,
  ReleaseRegistry,
  ToolRequirement,
} from '../packages/plugin/src/index.ts';
import { releasesOf } from '../packages/plugin/src/index.ts';
import { latestRelease, type ReleaseOptions } from './tool-releases.ts';

/** One pinned tool and the latest release its registry lists, or why it could not be looked up. */
export interface PinStatus {
  tool: ToolRequirement;
  source: string;
  latest?: string;
  error?: string;
}

/**
 * Every tool the plugins' modules and providers require, with the providers ecosystems add to
 * modules, once per name, by name.
 */
export function toolPins(plugins: readonly Plugin[]): ToolRequirement[] {
  const tools = plugins
    .flatMap((plugin) => [...(plugin.modules ?? []).flatMap(ownersOf), ...addedProviders(plugin)])
    .flatMap((owner) => owner.requires?.tools ?? []);
  const byName = new Map(tools.map((tool) => [tool.name, tool]));
  return [...byName.values()].toSorted((a, b) => a.name.localeCompare(b.name));
}

function ownersOf(module: Module): (Module | Provider)[] {
  return [module, ...module.providers];
}

function addedProviders(plugin: Plugin): Provider[] {
  const additions = (plugin.ecosystems ?? []).flatMap((ecosystem) => ecosystem.moduleRules ?? []);
  return additions.flatMap((addition) => addition.providers ?? []);
}

/** Each pin with the latest release of its tool. */
export async function pinStatuses(
  tools: readonly ToolRequirement[],
  registries: readonly ReleaseRegistry[],
  options: ReleaseOptions = {},
): Promise<PinStatus[]> {
  return Promise.all(tools.map((tool) => statusOf(tool, registries, options)));
}

/** Every release registry the plugins contribute. */
export function releaseRegistries(plugins: readonly Plugin[]): ReleaseRegistry[] {
  return plugins.flatMap((plugin) => plugin.releaseRegistries ?? []);
}

/** Whether a newer release than the pin exists. */
export function outdated(status: PinStatus): boolean {
  return status.latest !== undefined && status.latest !== status.tool.version.replace(/^v/, '');
}

/** The pins as a markdown table, newer releases and failed lookups first. */
export function pinTable(statuses: readonly PinStatus[]): string {
  const rank = (status: PinStatus) => (outdated(status) ? 0 : status.error ? 1 : 2);
  const rows = statuses
    .toSorted((a, b) => rank(a) - rank(b))
    .map((status) => {
      const { name, version, launcher } = status.tool;
      const latest = status.error ? `lookup failed: ${status.error}` : (status.latest ?? '');
      const mark = outdated(status) ? 'newer release' : status.error ? 'unknown' : 'current';
      return `| ${name} | ${version} | ${launcher} | ${status.source} | ${latest} | ${mark} |`;
    });
  const header = [
    '| Tool | Pin | Launcher | Releases | Latest | Status |',
    '| --- | --- | --- | --- | --- | --- |',
  ];
  return [...header, ...rows].join('\n');
}

/** 1 when a newer release exists, 2 when a lookup failed, 0 when every pin is current. */
export function exitCodeOf(statuses: readonly PinStatus[]): number {
  if (statuses.some(outdated)) return 1;
  return statuses.some((status) => status.error) ? 2 : 0;
}

async function statusOf(
  tool: ToolRequirement,
  registries: readonly ReleaseRegistry[],
  options: ReleaseOptions,
): Promise<PinStatus> {
  if (tool.builtFrom) return builtStatus(tool, tool.builtFrom);
  const releases = releasesOf(tool, registries);
  if (!releases) return { tool, source: '', error: 'no release source declared' };
  const source = `${releases.registry}:${releases.name}`;
  return latestRelease(releases, registries, options).then(
    (latest) => ({ tool, source, latest }),
    (error: unknown) => ({
      tool,
      source,
      error: error instanceof Error ? error.message : String(error),
    }),
  );
}

/** A tool built from a crate of this repository: the latest is the crate's version here. */
export async function builtStatus(tool: ToolRequirement, crate: string): Promise<PinStatus> {
  const source = `repository:${crate}`;
  const manifest = await readFile(new URL(`../${crate}/Cargo.toml`, import.meta.url), 'utf8');
  const latest = /^version = "([^"]+)"/m.exec(manifest)?.[1];
  return latest ? { tool, source, latest } : { tool, source, error: 'no version in Cargo.toml' };
}

if (import.meta.main) {
  const { builtinPlugins } = await import('../packages/cli/src/runtime/builtins/index.ts');
  const plugins = builtinPlugins();
  const statuses = await pinStatuses(toolPins(plugins), releaseRegistries(plugins), {
    env: process.env,
  });
  console.log(pinTable(statuses));
  process.exitCode = exitCodeOf(statuses);
}
