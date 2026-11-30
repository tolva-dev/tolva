import type { AgentPrompt } from './agent.ts';
import type { ProcessInput, ProcessOutput } from './process.ts';

const defaultTimeout = 10 * 60 * 1000;

/** The process an agent CLI runs as: the prompt on stdin, in the task's directory. */
export function agentProcess(
  command: string,
  args: string[],
  task: AgentPrompt,
  env: Record<string, string>,
): ProcessInput {
  return {
    command,
    args,
    cwd: task.cwd,
    stdin: task.prompt,
    timeoutMs: task.timeoutMs ?? defaultTimeout,
    env,
  };
}

/** Why the agent's process failed, or nothing when it exited cleanly in time. */
export function processFailure(output: ProcessOutput): string | undefined {
  if (output.timedOut) return 'timed out';
  if (output.exitCode !== 0)
    return `exited with ${output.exitCode}: ${output.stderr.trim().slice(0, 500)}`;
  return undefined;
}
