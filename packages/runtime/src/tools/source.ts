import { mkdir, realpath, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { runProcess, type RunProcess } from '@tolva/agents';
import { toolLabel, type ToolOutput, type ToolRequirement, type ToolSource } from '@tolva/core';
import type { GitTree } from '../git/tree.ts';
import { invocationKey, type ToolCache } from './cache.ts';
import type { PackageLookup } from './prebuilt.ts';
import type { ProbeCache } from './probes.ts';
import { argumentsFor, collectOutput, readsHistory, writeInputs, type ToolDirs } from './output.ts';
import type { Launch } from './launch.ts';
import { sharedLaunches } from './launches.ts';
import { resolveTool } from './resolve.ts';
import { tempDir } from '../storage/temp.ts';

export interface LocalToolsOptions {
  tree: GitTree;
  cache: ToolCache;
  /** The tool environment (`toolEnv`): no forge credentials, no PATH entries in the repository. */
  env: Record<string, string>;
  fetch: boolean;
  /** Where the packages of tools' `prebuilt` builds are installed. */
  packages?: PackageLookup;
  /** Version probes kept from earlier processes (`fileProbeCache`). */
  probes?: ProbeCache;
  run?: RunProcess;
  timeoutMs?: number;
}

export const toolTimeoutMs = 10 * 60_000;

/**
 * Runs tools at one tree: each in a fresh checkout of it, from a scratch directory outside the
 * repository, with a timeout; outputs are cached by tool, version, invocation, tree hash, and the
 * SHA-256 of the build when known, so another build of the same version does not reuse them.
 */
export function localTools(options: LocalToolsOptions): ToolSource {
  const run = options.run ?? runProcess;
  const launches = new Map<string, Promise<Launch | string>>();
  const runs = new Map<string, Promise<ToolOutput>>();
  const shared = sharedLaunches(run, options.env, options.fetch);
  const launch = (tool: ToolRequirement) =>
    memo(launches, launchKey(tool), () =>
      shared(launchKey(tool), () => resolveIn(tool, { ...options, run })),
    );
  return {
    missing: async (tool) => {
      const resolved = await launch(tool);
      return typeof resolved === 'string' ? resolved : undefined;
    },
    run: (declared) => {
      const tool = withEnv(declared, options.fetch);
      return memo(runs, invocationKey(tool), () => cachedRun(tool, launch, { ...options, run }));
    },
  };
}

/** The tool with the environment it runs with here: its `env`, and `offlineEnv` unless fetching. */
export function withEnv(tool: ToolRequirement, fetch: boolean): ToolRequirement {
  const { offlineEnv, ...rest } = tool;
  const env = { ...tool.env, ...(fetch ? {} : offlineEnv) };
  return Object.keys(env).length > 0 ? { ...rest, env } : rest;
}

type Resolved = (tool: ToolRequirement) => Promise<Launch | string>;
type Options = LocalToolsOptions & { run: RunProcess };

async function cachedRun(tool: ToolRequirement, launch: Resolved, options: Options) {
  const resolved = await launch(tool);
  if (typeof resolved === 'string') throw new Error(resolved);
  const tree = await cacheKey(tool, options.tree, resolved);
  const cached = await options.cache.get(tool, tree);
  if (cached) return cached;
  return options.cache.once(tool, tree, () =>
    withScratch((dir) => runOnce(tool, resolved, dir, options)),
  );
}

async function runOnce(tool: ToolRequirement, launch: Launch, dir: string, options: Options) {
  const dirs = await prepare(tool, dir, options.tree);
  const timeoutMs = tool.timeoutMs ?? options.timeoutMs ?? toolTimeoutMs;
  const args = [...launch.prefix, ...argumentsFor(tool, dirs)];
  const env = { ...options.env, ...tool.env };
  const result = await options.run({
    command: launch.command,
    args,
    cwd: startIn(tool, dirs),
    env,
    stdin: '',
    timeoutMs,
  });
  if (result.timedOut) throw new Error(`${toolLabel(tool)} timed out after ${timeoutMs / 1000}s`);
  if (result.exitCode === null || result.exitCode < 0)
    throw new Error(`${toolLabel(tool)} could not start: ${result.stderr.trim()}`);
  const { exitCode, stdout, stderr } = result;
  return collectOutput({ exitCode, stdout, ...(exitCode !== 0 && { stderr }) }, dirs);
}

/**
 * The tree hash, or `commit:<sha>` for a tool that reads the history of the commit, followed by
 * the SHA-256 of the build when it is known.
 */
async function cacheKey(tool: ToolRequirement, tree: GitTree, launch: Launch): Promise<string> {
  const at = readsHistory(tool) ? `commit:${await tree.commit()}` : await tree.hash();
  return launch.sha256 === undefined ? at : `${at} build:${launch.sha256}`;
}

/** The output directory, or the checkout for a binary tool that asks for it (`cwd: 'root'`). */
function startIn(tool: ToolRequirement, dirs: ToolDirs): string {
  if (tool.cwd !== 'root') return dirs.output;
  if (tool.launcher !== 'binary')
    throw new Error(`${toolLabel(tool)} cannot start in the checkout: only binary tools can`);
  return dirs.root;
}

/**
 * The checkout, the output directory, and the tool's `files`, side by side in the scratch
 * directory; a tool that reads history gets the repository and the commit instead of a checkout.
 */
async function prepare(tool: ToolRequirement, dir: string, tree: GitTree): Promise<ToolDirs> {
  const dirs = { root: join(dir, 'tree'), output: join(dir, 'output'), input: join(dir, 'input') };
  await Promise.all(Object.values(dirs).map((path) => mkdir(path)));
  if (readsHistory(tool)) {
    await writeInputs(tool, dirs.input);
    return { ...dirs, repository: tree.repository, revision: await tree.commit() };
  }
  await Promise.all([tree.checkout(dirs.root), writeInputs(tool, dirs.input)]);
  return dirs;
}

async function resolveIn(tool: ToolRequirement, options: Options) {
  return withScratch((cwd) => resolveTool(tool, { ...options, cwd }));
}

async function withScratch<T>(use: (dir: string) => Promise<T>): Promise<T> {
  const dir = await realpath(await tempDir('tool-'));
  try {
    return await use(dir);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

/** Tools resolve alike when they share a name, a version, and prebuilt builds. */
function launchKey(tool: ToolRequirement): string {
  return JSON.stringify([toolLabel(tool), tool.prebuilt ?? null]);
}

function memo<T>(cache: Map<string, Promise<T>>, key: string, make: () => Promise<T>) {
  const existing = cache.get(key);
  if (existing) return existing;
  const made = make();
  cache.set(key, made);
  return made;
}
