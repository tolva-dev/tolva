import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { RunProcess } from '@tolva/agents';
import {
  commandLine,
  detectFacts,
  reportArtifacts,
  type ArtifactSource,
  type CoverageCommand,
  type RepoFacts,
} from '@tolva/core';
import type { CommandContext } from '../../../runtime/cli/command.ts';
import { nodeFileSystem } from '../../../runtime/git/filesystem.ts';
import { loadRegistry } from '../../../runtime/plugins.ts';
import { prepareDirectory, reportFiles } from './remeasure-files.ts';
import { executableAvailable, runInOrder } from './remeasure-run.ts';
import { snapshotWorktree } from './worktree-snapshot.ts';

/** How a fix's CI artifact was produced again in the worktree, or why it was not. */
export type Remeasured =
  | { status: 'measured'; artifacts: ArtifactSource; command: string }
  | { status: 'failed'; command: string; output: string }
  | { status: 'unavailable'; reason: string };

export interface RemeasureContext {
  ctx: CommandContext;
  /** Runs the ecosystem's commands; the real process runner when omitted. */
  run?: RunProcess | undefined;
}

/** A coverage command that applies to the worktree, with the facts it was chosen on. */
export interface FoundCommand {
  command: CoverageCommand;
  facts: RepoFacts;
}

/** Runs an ecosystem's coverage command in the worktree and reads the report it wrote. */
export async function remeasure(
  path: string,
  artifact: string,
  context: RemeasureContext,
): Promise<Remeasured> {
  if (artifact !== reportArtifacts.coverage)
    return { status: 'unavailable', reason: `no local command writes ${artifact}` };
  const found = await coverageCommand(path, context.ctx);
  if (!found)
    return { status: 'unavailable', reason: 'no ecosystem command runs the tests with coverage' };
  return measureWith(path, found, context);
}

/** Runs one coverage command; files it leaves in the worktree are removed afterwards. */
export async function measureWith(
  path: string,
  found: FoundCommand,
  context: RemeasureContext,
): Promise<Remeasured> {
  const scratch = await mkdtemp(join(tmpdir(), 'tolva-remeasure-'));
  const restore = await snapshotWorktree(path);
  try {
    return await measureInto(path, join(scratch, reportArtifacts.coverage), found, context);
  } finally {
    await restore();
    await rm(scratch, { recursive: true, force: true });
  }
}

async function coverageCommand(path: string, ctx: CommandContext) {
  const fs = nodeFileSystem(path);
  const { ecosystems, ci } = await loadRegistry(ctx);
  const facts = await detectFacts(fs, { ecosystems, ci });
  const commands = ecosystems.flatMap((ecosystem) => ecosystem.coverage ?? []);
  const applying = await Promise.all(commands.map((command) => command.applies(facts, fs)));
  const command = commands.find((_, index) => applying[index]);
  return command && { command, facts };
}

async function measureInto(
  path: string,
  directory: string,
  { command, facts }: FoundCommand,
  context: RemeasureContext,
): Promise<Remeasured> {
  const commands = command.commands(directory, facts);
  const executable = commands[0]?.command ?? '';
  if (!(await executableAvailable(path, executable, context.ctx)))
    return { status: 'unavailable', reason: `${executable} is not installed` };
  const line = commands.map(commandLine).join(' && ').replaceAll(directory, '<report-dir>');
  const support = await prepareDirectory(directory, command);
  const failure = await runInOrder(path, commands, context);
  if (failure !== undefined) return { status: 'failed', command: line, output: failure };
  const files = await reportFiles(path, directory, { command, support });
  if (files.size === 0)
    return { status: 'unavailable', reason: `${line} wrote no coverage report` };
  const artifacts = {
    get: async (name: string) => (name === reportArtifacts.coverage ? files : undefined),
  };
  return { status: 'measured', artifacts, command: line };
}
