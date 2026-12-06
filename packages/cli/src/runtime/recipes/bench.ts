import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { benchResults, type BenchLimits, type BenchProbe } from '@tolva/core';
import { withWorktree } from '../git/worktree.ts';

/** Runs a shell command from the base branch's config in a tree; injected by tests. */
export type Shell = (command: string, cwd: string) => Promise<ShellOutput>;

export interface ShellOutput {
  ok: boolean;
  stdout: string;
  /** The tail of what it printed, stdout and stderr. */
  output: string;
}

export interface BenchSetup {
  /** The commit the work started from. */
  base: string;
  /** The repository's bench command (`revise.bench`), if any. */
  command: string | undefined;
  /** The repository's profile command (`revise.profile`), if any. */
  profile?: string | undefined;
  limits: BenchLimits;
  shell?: Shell | undefined;
}

/** The bench runs of one work: any tree, the base once, and the step context's probe. */
export interface BenchMeter {
  measure(tree: string): Promise<BenchProbe>;
  /** The base's benchmarks, measured once in a worktree of the base. */
  base(): Promise<BenchProbe>;
  /** The profile command's output, run once in a worktree of the base; undefined without one. */
  profile(): Promise<string | undefined>;
  /** `StepContext.bench` of the work's worktree at `path`. */
  probe(path: string): (at: 'base' | 'head') => Promise<BenchProbe>;
}

const timeoutMs = 30 * 60_000;
const outputTail = 8_000;
const sh = promisify(execFile);

export function benchMeter(root: string, setup: BenchSetup): BenchMeter {
  const shell = setup.shell ?? runShell;
  const measure = (tree: string) => benchIn(tree, setup, shell);
  const atBase = once(() => withWorktree(root, setup.base, measure));
  const profile = once(async () => {
    const command = setup.profile;
    if (!command) return undefined;
    return withWorktree(root, setup.base, async (tree) => (await shell(command, tree)).output);
  });
  return {
    measure,
    base: atBase,
    profile,
    probe: (path) => (at) => (at === 'base' ? atBase() : measure(path)),
  };
}

function once<T>(make: () => Promise<T>): () => Promise<T> {
  let made: Promise<T> | undefined;
  return () => (made ??= make());
}

async function benchIn(tree: string, setup: BenchSetup, shell: Shell): Promise<BenchProbe> {
  const { command, limits } = setup;
  if (!command) return { ran: false, ok: true, benchmarks: [], output: '', limits };
  const run = await shell(command, tree);
  const benchmarks = benchResults(run.stdout).filter((result) => result.run === 'head');
  const printed = run.ok && benchmarks.length === 0 ? '\nno tolva-bench file was printed' : '';
  const output = `${run.output}${printed}`;
  return { ran: true, ok: run.ok && !printed, benchmarks: benchmarks.map(plain), output, limits };
}

function plain({ name, unit, value, samples, stddev, better }: BenchProbe['benchmarks'][number]) {
  return { name, unit, value, samples, stddev, better };
}

const runShell: Shell = (command, cwd) =>
  sh('sh', ['-c', command], { cwd, maxBuffer: 64 * 1024 * 1024, timeout: timeoutMs }).then(
    ({ stdout, stderr }) => ({ ok: true, stdout, output: `${stdout}${stderr}`.slice(-outputTail) }),
    (error: { stdout?: string; stderr?: string; message: string }) => ({
      ok: false,
      stdout: error.stdout ?? '',
      output: (`${error.stdout ?? ''}${error.stderr ?? ''}` || error.message).slice(-outputTail),
    }),
  );
