import { agentEnv, runProcess, type ProcessOutput, type RunProcess } from '@tolva/agents';
import {
  commandLine,
  type CommandOutcome,
  type FixCommand,
  type PlannedCommand,
} from '@tolva/core';

/** Runs one fix command at a repository root. */
export type CommandRunner = (root: string, command: FixCommand) => Promise<CommandOutcome>;

export interface RunnerOptions {
  env: Record<string, string | undefined>;
  commandExists(name: string): boolean;
  run?: RunProcess;
  timeoutMs?: number;
}

export const fixCommandTimeoutMs = 10 * 60_000;

/**
 * Runs fix commands without a shell, with a timeout, and with the environment an agent gets (no
 * forge credentials); a command whose executable is not installed is skipped with the reason.
 */
export function commandRunner(options: RunnerOptions): CommandRunner {
  const run = options.run ?? runProcess;
  const timeoutMs = options.timeoutMs ?? fixCommandTimeoutMs;
  const env = agentEnv(options.env);
  return async (root, command) => {
    if (!options.commandExists(command.command))
      return { status: 'skipped', detail: `${command.command} is not installed` };
    const { command: executable, args } = command;
    const output = await run({ command: executable, args, cwd: root, stdin: '', timeoutMs, env });
    return outcomeOf(command, output, timeoutMs);
  };
}

/** Runs the planned commands one after another, each after the previous one finished. */
export async function runCommands(
  root: string,
  commands: PlannedCommand[],
  runner: CommandRunner,
): Promise<{ command: PlannedCommand; outcome: CommandOutcome }[]> {
  return commands.reduce(
    async (done, command) => [...(await done), { command, outcome: await runner(root, command) }],
    Promise.resolve<{ command: PlannedCommand; outcome: CommandOutcome }[]>([]),
  );
}

function outcomeOf(command: FixCommand, output: ProcessOutput, timeoutMs: number): CommandOutcome {
  const line = commandLine(command);
  if (output.timedOut)
    return { status: 'failed', detail: `${line} timed out after ${timeoutMs / 1000}s` };
  if (output.exitCode === 0) return { status: 'ran' };
  const reason = lastLine(output.stderr) ?? lastLine(output.stdout);
  const suffix = reason ? `: ${reason}` : '';
  return { status: 'failed', detail: `${line} exited with ${output.exitCode}${suffix}` };
}

function lastLine(text: string): string | undefined {
  return text
    .split('\n')
    .map((line) => line.trim())
    .findLast(Boolean);
}
