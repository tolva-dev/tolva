import type { RunProcess } from '@tolva/agents';
import { toolLabel, type ToolRequirement } from '@tolva/core';
import { pathLaunch } from './executable.ts';
import type { Launch } from './launch.ts';
import type { ProbeCache } from './probes.ts';
import { prebuiltLaunch, type BuildKind, type PackageLookup } from './prebuilt.ts';

export interface ResolveOptions {
  run: RunProcess;
  /** The tool environment: no forge credentials, no PATH entries inside the repository. */
  env: Record<string, string>;
  /** Whether the owner allows fetching a pinned package (`tools.fetch`). */
  fetch: boolean;
  /** A directory outside the repository, so no project configuration steers a launcher. */
  cwd: string;
  /** Where the packages of a tool's `prebuilt` builds are installed; none are looked up when absent. */
  packages?: PackageLookup;
  /** Version probes kept from earlier processes; every probe runs when absent. */
  probes?: ProbeCache;
}

const probeTimeoutMs = 30_000;

/**
 * How to start a tool, the first that runs and names the pinned version: its package for this
 * platform, an installed executable, its WebAssembly package, or the pinned package through its
 * launcher when fetching is allowed; otherwise why it cannot run, including a package refused for
 * not having the SHA-256 embedded at release.
 */
export async function resolveTool(
  tool: ToolRequirement,
  options: ResolveOptions,
): Promise<Launch | string> {
  if (!isExact(tool.version)) return `${toolLabel(tool)} is not pinned to an exact version`;
  const platform = await prebuilt(tool, 'platform', options);
  if (platform) return platform;
  const installed = { command: tool.name, prefix: [] };
  const found = await versionOutput(installed, versionArgs(tool), options);
  if (found !== undefined && namesVersion(found, tool.version))
    return pathLaunch(tool.name, options.env);
  const wasm = await prebuilt(tool, 'wasm', options);
  if (wasm) return wasm;
  const fetched = tool.launcher === 'binary' ? undefined : fetchLaunch(tool);
  if (fetched && options.fetch) return launcherReady(tool, fetched, options);
  return notInstalled(tool, found, fetched !== undefined);
}

/** Whether a version is one release, not a range or a tag such as `latest`. */
export function isExact(version: string): boolean {
  return /^v?\d+(\.\d+)*([-+][0-9A-Za-z.-]+)?$/.test(version);
}

export function namesVersion(output: string, version: string): boolean {
  const escaped = version.replace(/^v/, '').replaceAll('.', '\\.').replaceAll('+', '\\+');
  return new RegExp(`(^|[^\\d.])v?${escaped}($|[^\\d.])`).test(output);
}

export function fetchLaunch(tool: ToolRequirement): Launch {
  const name = tool.package ?? tool.name;
  if (tool.launcher === 'npx')
    return {
      command: 'npx',
      prefix: ['--yes', `--package=${name}@${tool.version}`, '--', tool.name],
    };
  return { command: 'uvx', prefix: ['--from', `${name}==${tool.version}`, tool.name] };
}

async function prebuilt(tool: ToolRequirement, kind: BuildKind, options: ResolveOptions) {
  if (!tool.prebuilt || !options.packages) return undefined;
  const launch = await prebuiltLaunch(tool, kind, options.packages);
  if (typeof launch !== 'object') return launch;
  const output = await versionOutput(launch, versionArgs(tool), options);
  return output !== undefined && namesVersion(output, tool.version) ? launch : undefined;
}

async function launcherReady(tool: ToolRequirement, launch: Launch, options: ResolveOptions) {
  const present = await versionOutput(
    { command: launch.command, prefix: [] },
    ['--version'],
    options,
  );
  if (present !== undefined) return launch;
  return `${toolLabel(tool)} is not installed and ${launch.command} is not available to fetch it`;
}

function versionArgs(tool: ToolRequirement): string[] {
  return tool.versionArgs ?? ['--version'];
}

async function versionOutput(launch: Launch, args: string[], options: ResolveOptions) {
  const probe = () => probeOutput(launch, args, options);
  return options.probes
    ? options.probes.output({ launch, args, env: options.env }, probe)
    : probe();
}

async function probeOutput(launch: Launch, args: string[], options: ResolveOptions) {
  const { run, env, cwd } = options;
  const { command, prefix } = launch;
  const input = { command, args: [...prefix, ...args], cwd, env, stdin: '' };
  const output = await run({ ...input, timeoutMs: probeTimeoutMs });
  return output.exitCode === 0 ? `${output.stdout}\n${output.stderr}` : undefined;
}

function notInstalled(tool: ToolRequirement, found: string | undefined, fetchable: boolean) {
  const other = found?.match(/\d+\.\d+(\.\d+)?/)?.[0];
  const seen = other ? ` (found ${other})` : '';
  const hint = fetchable ? '; set tools.fetch: true in the owner config to fetch it' : '';
  return `${toolLabel(tool)} is not installed${noWasm(tool)}${seen}${hint}`;
}

/** A tool with platform packages but no WebAssembly build runs nowhere else, such as on WASI. */
function noWasm(tool: ToolRequirement): string {
  return tool.prebuilt && !tool.prebuilt.wasm
    ? ' for this platform and has no WebAssembly build'
    : '';
}
