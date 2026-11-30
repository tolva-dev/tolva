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

export type CaseRuns =
  { status: 'ran'; results: CaseResult[] } | { status: 'setup-failed'; reason: string };

export const setupTimeoutSeconds = 600;

type Shell = (command: string, seconds: number) => Promise<ProcessOutput>;

/** Runs the setup, then each case one after another, in a fresh worktree of `revision`. */
export function runCasesAt(
  root: string,
  revision: string,
  cases: readonly RunnableCase[],
  options: RunOptions,
): Promise<CaseRuns> {
  return withWorktree(root, revision, async (tree) => {
    const shell = shellIn(tree, options);
    const setup = options.setup ? await setUp(shell, options.setup) : undefined;
    if (setup) return { status: 'setup-failed', reason: setup };
    return { status: 'ran', results: await sequentially(cases, shell, options.timeoutSeconds) };
  });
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

function sequentially(cases: readonly RunnableCase[], shell: Shell, timeout: number) {
  return cases.reduce(async (done, claimCase) => {
    const earlier = await done;
    const seconds = claimCase.timeoutSeconds ?? timeout;
    const output = await shell(claimCase.run, seconds);
    return [...earlier, judgeCase(claimCase, output, seconds)];
  }, Promise.resolve<CaseResult[]>([]));
}
