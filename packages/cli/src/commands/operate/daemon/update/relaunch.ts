import { spawn } from 'node:child_process';
import { exitCodes, type ExitCode } from '@tolva/runtime/cli/command.ts';
import type { Supervisor } from '@tolva/runtime/daemon/status-file.ts';

/** How to start the daemon again: the same program, arguments, directory, and environment. */
export interface RestartPlan {
  supervisor: Supervisor | null;
  execPath: string;
  args: string[];
  cwd: string;
  env: Record<string, string | undefined>;
}

export type Spawn = (
  file: string,
  args: string[],
  options: {
    cwd: string;
    env: Record<string, string | undefined>;
    detached: true;
    stdio: 'inherit';
  },
) => { unref(): void };

/**
 * Starts the daemon again on its new code: a supervisor does it when the process exits with
 * `restart`; without one, the process starts its successor, detached on the same output, first.
 */
export function relaunch(plan: RestartPlan, start: Spawn = spawn): ExitCode {
  if (plan.supervisor) return exitCodes.restart;
  const options = {
    cwd: plan.cwd,
    env: plan.env,
    detached: true as const,
    stdio: 'inherit' as const,
  };
  start(plan.execPath, plan.args, options).unref();
  return exitCodes.ok;
}
