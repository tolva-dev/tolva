import { runProcess, type ProcessOutput, type RunProcess } from '@tolva/agents';
import { judgeCase, unjudgedResult, type CaseResult, type RunnableCase } from '@tolva/core';
import { withWorktree } from '../../../../runtime/git/worktree.ts';
import type { Recorder } from '../../../../runtime/recordings/recorder.ts';
import { withRecording } from './keep.ts';

export interface RunOptions {
  /** The whole environment of every command; nothing else is inherited. */
  env: Record<string, string>;
  setup?: string;
  timeoutSeconds: number;
  run?: RunProcess;
  /** Judges the output of a case with a `judge` expectation; such cases error without one. */
  judge?: CaseJudge;
  /** Keeps each run's output with its result; nothing is kept without one. */
  recorder?: Recorder;
}

/** A case as the runner sees it: claim cases carry their claim, smoke checks none. */
export type JudgedCase = RunnableCase & { claim?: string };

/** An agent's verdict on what a case printed, once its exact expectations held. */
export type CaseJudge = (claimCase: JudgedCase, output: ProcessOutput) => Promise<CaseResult>;

/** Keeps the output of the case at `index`, returning where it went. */
export type KeepAt = (index: number, output: ProcessOutput) => Promise<string | undefined>;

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

/**
 * Each case one after another, judged against what it must exit with and print, then by `judge`
 * when the case has an expectation no exact text states.
 */
export function runCases(
  cases: readonly JudgedCase[],
  shell: Shell,
  timeout: number,
  judge?: CaseJudge,
  keep?: KeepAt,
): Promise<CaseResult[]> {
  return cases.reduce(async (done, claimCase, index) => {
    const earlier = await done;
    const seconds = claimCase.timeoutSeconds ?? timeout;
    const output = await shell(claimCase.run, seconds);
    const result = await resultOf(claimCase, output, seconds, judge);
    return [...earlier, withRecording(result, await keep?.(index, output))];
  }, Promise.resolve<CaseResult[]>([]));
}

async function resultOf(
  claimCase: JudgedCase,
  output: ProcessOutput,
  seconds: number,
  judge: CaseJudge | undefined,
): Promise<CaseResult> {
  const exact = judgeCase(claimCase, output, seconds);
  if (exact.status === 'fail' || claimCase.judge === undefined) return exact;
  return judge ? judge(claimCase, output) : unjudgedResult('no agent judges cases here');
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
