import { access } from 'node:fs/promises';
import { join } from 'node:path';
import { agentEnv, runProcess } from '@tolva/agents';
import type { FixCommand } from '@tolva/core';
import type { CommandContext } from '../../../runtime/cli/command.ts';
import { fixCommandTimeoutMs } from '../../../runtime/tools/commands.ts';
import type { RemeasureContext } from './remeasure.ts';

/** Whether the first executable runs: a repository script (`./mvnw`) exists, or a command is on PATH. */
export async function executableAvailable(
  path: string,
  executable: string,
  ctx: CommandContext,
): Promise<boolean> {
  if (!executable.includes('/')) return ctx.system.commandExists(executable);
  return access(join(path, executable)).then(
    () => true,
    () => false,
  );
}

/** Runs the commands one after another; the output of the first that fails, if one does. */
export async function runInOrder(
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
