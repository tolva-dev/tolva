import { execFile } from 'node:child_process';
import type { DesktopCommand } from './commands.ts';

/** How a command ended: shown, not installed, or failed with its exit code. */
export type RunOutcome =
  { status: 'ok' } | { status: 'missing' } | { status: 'failed'; code: string };

/** Runs one command; injected, so tests pass a fake that records what would run. */
export type RunCommand = (command: DesktopCommand) => Promise<RunOutcome>;

const timeoutMs = 15_000;

/** Runs the command without a shell, with a time limit and no window on Windows. */
export const runCommand: RunCommand = ({ command, args }) =>
  new Promise((resolve) => {
    execFile(command, args, { timeout: timeoutMs, windowsHide: true }, (error) =>
      resolve(outcomeOf(error)),
    );
  });

function outcomeOf(error: (Error & { code?: unknown; killed?: boolean }) | null): RunOutcome {
  if (!error) return { status: 'ok' };
  if (error.code === 'ENOENT') return { status: 'missing' };
  return { status: 'failed', code: error.killed ? 'timeout' : String(error.code ?? 'error') };
}
