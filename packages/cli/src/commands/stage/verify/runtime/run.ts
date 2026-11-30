import { runProcess, type ProcessOutput, type RunProcess } from '@tolva/agents';
import { judgeCase, type CaseResult, type RunnableCase } from '@tolva/core';
import { withWorktree } from '../../../../runtime/git/worktree.ts';

export interface RunOptions {
  /** The whole environment of every command; nothing else is inherited. */
  env: Record<string, string>;
  setup?: string;
  timeoutSeconds: number;
  run?: RunProcess;
}

/** Runs a command at the worktree root, in its own process group, with the given timeout. */
export type Shell = (command: string, seconds: number) => Promise<ProcessOutput>;

export type Ran<T> = { status: 'ran'; result: T } | { status: 'setup-failed'; reason: string };

export const setupTimeoutSeconds = 600;

/** Runs the setup in a fresh worktree of `revision`, then `work` with a shell in it. */
export function inWorktree<T>(
  root: string,
  revision: string,
  options: RunOptions,
  work: (shell: Shell, tree: string) => Promise<T>,
): Promise<Ran<T>> {
  return withWorktree(root, revision, async (tree) => {
    const shell = shellIn(tree, options);
    const setup = options.setup ? await setUp(shell, options.setup) : undefined;
    if (setup) return { status: 'setup-failed', reason: setup };
    return { status: 'ran', result: await work(shell, tree) };
  });
}

/** Each case one after another, judged against what it must exit with and print. */
export function runCases(
  cases: readonly RunnableCase[],
  shell: Shell,
  timeout: number,
): Promise<CaseResult[]> {
  return cases.reduce(async (done, claimCase) => {
    const earlier = await done;
    const seconds = claimCase.timeoutSeconds ?? timeout;
    const output = await shell(claimCase.run, seconds);
    return [...earlier, judgeCase(claimCase, output, seconds)];
  }, Promise.resolve<CaseResult[]>([]));
}

function shellIn(tree: string, options: RunOptions): Shell {
  const run = options.run ?? runProcess;
  return (command, seconds) =>
    run({
      command: 'sh',
      args: ['-c', command],
      cwd: tree,
      stdin: '',
      timeoutMs: seconds * 1000,
      env: options.env,
      group: true,
    });
}

async function setUp(shell: Shell, setup: string): Promise<string | undefined> {
  const output = await shell(setup, setupTimeoutSeconds);
  if (output.timedOut) return `setup \`${setup}\` timed out after ${setupTimeoutSeconds}s`;
  return output.exitCode === 0 ? undefined : `setup \`${setup}\` exited with ${output.exitCode}`;
}
