import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { agentEnv, runProcess, type RunProcess } from '@tolva/agents';
import {
  commandLine,
  detectFacts,
  reportArtifacts,
  type ArtifactSource,
  type FixCommand,
} from '@tolva/core';
import type { CommandContext } from '../../../runtime/cli/command.ts';
import { directoryArtifacts } from '../../../runtime/forge/artifacts.ts';
import { nodeFileSystem } from '../../../runtime/git/filesystem.ts';
import { loadRegistry } from '../../../runtime/plugins.ts';
import { fixCommandTimeoutMs } from '../../../runtime/tools/commands.ts';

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
  const scratch = await mkdtemp(join(tmpdir(), 'tolva-remeasure-'));
  try {
    const commands = found.command.commands(join(scratch, artifact), found.facts);
    return await measureInto(path, { scratch, artifact, commands }, context);
  } finally {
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
  { scratch, artifact, commands }: { scratch: string; artifact: string; commands: FixCommand[] },
  context: RemeasureContext,
): Promise<Remeasured> {
  const executable = commands[0]?.command ?? '';
  if (!context.ctx.system.commandExists(executable))
    return { status: 'unavailable', reason: `${executable} is not installed` };
  const command = commands
    .map(commandLine)
    .join(' && ')
    .replaceAll(join(scratch, artifact), '<report-dir>');
  const failure = await runInOrder(path, commands, context);
  if (failure !== undefined) return { status: 'failed', command, output: failure };
  const files = await directoryArtifacts(scratch).get(artifact);
  if (!files || files.size === 0)
    return { status: 'unavailable', reason: `${command} wrote no coverage report` };
  const artifacts = { get: async (name: string) => (name === artifact ? files : undefined) };
  return { status: 'measured', artifacts, command };
}

/** Runs the commands one after another; the output of the first that fails, if one does. */
async function runInOrder(
  path: string,
  commands: FixCommand[],
  { ctx, run = runProcess }: RemeasureContext,
): Promise<string | undefined> {
  const env = agentEnv(ctx.env);
  return commands.reduce<Promise<string | undefined>>(async (failed, { command, args }) => {
    const earlier = await failed;
    if (earlier !== undefined) return earlier;
    const input = { command, args, cwd: path, stdin: '', timeoutMs: fixCommandTimeoutMs, env };
    const output = await run(input);
    if (output.exitCode === 0 && !output.timedOut) return undefined;
    const timedOut = output.timedOut ? `${command} timed out\n` : '';
    return `${timedOut}${output.stdout}${output.stderr}`;
  }, Promise.resolve(undefined));
}
