import type { RunProcess } from '@tolva/agents';
import { toolLabel, type ToolRequirement } from '@tolva/core';

/** The executable and leading arguments that start a tool; its own arguments follow. */
export interface Launch {
  command: string;
  prefix: string[];
}

export interface ResolveOptions {
  run: RunProcess;
  /** The tool environment: no forge credentials, no PATH entries inside the repository. */
  env: Record<string, string>;
  /** Whether the owner allows fetching a pinned package (`tools.fetch`). */
  fetch: boolean;
  /** A directory outside the repository, so no project configuration steers a launcher. */
  cwd: string;
}

const probeTimeoutMs = 30_000;

/**
 * How to start a tool: an installed executable whose version output names the pinned version, or
 * the pinned package through its launcher when fetching is allowed; otherwise why it cannot run.
 */
export async function resolveTool(
  tool: ToolRequirement,
  options: ResolveOptions,
): Promise<Launch | string> {
  if (!isExact(tool.version)) return `${toolLabel(tool)} is not pinned to an exact version`;
  const found = await versionOutput(tool.name, tool.versionArgs ?? ['--version'], options);
  if (found !== undefined && namesVersion(found, tool.version))
    return { command: tool.name, prefix: [] };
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

async function launcherReady(tool: ToolRequirement, launch: Launch, options: ResolveOptions) {
  const present = await versionOutput(launch.command, ['--version'], options);
  if (present !== undefined) return launch;
  return `${toolLabel(tool)} is not installed and ${launch.command} is not available to fetch it`;
}

async function versionOutput(command: string, args: string[], options: ResolveOptions) {
  const { run, env, cwd } = options;
  const output = await run({ command, args, cwd, env, stdin: '', timeoutMs: probeTimeoutMs });
  return output.exitCode === 0 ? `${output.stdout}\n${output.stderr}` : undefined;
}

function notInstalled(tool: ToolRequirement, found: string | undefined, fetchable: boolean) {
  const other = found?.match(/\d+\.\d+(\.\d+)?/)?.[0];
  const seen = other ? ` (found ${other})` : '';
  const hint = fetchable ? '; set tools.fetch: true in the owner config to fetch it' : '';
  return `${toolLabel(tool)} is not installed${seen}${hint}`;
}
