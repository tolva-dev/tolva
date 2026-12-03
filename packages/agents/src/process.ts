import { spawn } from 'node:child_process';
import { groupsSupported, terminate } from './process-group.ts';

export interface ProcessInput {
  command: string;
  args: string[];
  cwd: string;
  stdin: string;
  timeoutMs: number;
  /** The whole environment of the child; nothing is inherited. */
  env: Record<string, string>;
  /**
   * Runs the command in its own process group (POSIX only): a timeout stops everything it started,
   * and processes it leaves running are stopped when it exits.
   */
  group?: boolean;
}

export interface ProcessOutput {
  stdout: string;
  /** stdout as it was written, for output that may not be text; absent from test doubles. */
  stdoutBytes?: Uint8Array;
  stderr: string;
  exitCode: number | null;
  timedOut: boolean;
}

export type RunProcess = (input: ProcessInput) => Promise<ProcessOutput>;

export const runProcess: RunProcess = (input) =>
  new Promise((resolve) => {
    const group = input.group === true && groupsSupported;
    const child = spawn(input.command, input.args, {
      cwd: input.cwd,
      env: input.env,
      stdio: ['pipe', 'pipe', 'pipe'],
      detached: group,
    });
    const out: Buffer[] = [];
    const err: Buffer[] = [];
    const cancels: (() => void)[] = [];
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      cancels.push(terminate(child, group));
    }, input.timeoutMs);
    // Background processes would otherwise hold the output open after the command is done.
    if (group) child.on('exit', () => cancels.push(terminate(child, true)));
    child.stdout.on('data', (chunk: Buffer) => out.push(chunk));
    child.stderr.on('data', (chunk: Buffer) => err.push(chunk));
    child.on('error', (error) => err.push(Buffer.from(error.message)));
    // A child that exits without reading its input closes the pipe; that is not a failure.
    child.stdin.on('error', () => undefined);
    child.on('close', (exitCode) => {
      clearTimeout(timer);
      cancels.forEach((cancel) => cancel());
      const stdoutBytes = Buffer.concat(out);
      resolve({
        stdout: stdoutBytes.toString(),
        stdoutBytes,
        stderr: Buffer.concat(err).toString(),
        exitCode,
        timedOut,
      });
    });
    child.stdin.end(input.stdin);
  });
