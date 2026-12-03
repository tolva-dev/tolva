import type { ProcessOutput } from '@tolva/agents';
import { mkdir, readdir, readFile, rm } from 'node:fs/promises';
import { join, relative } from 'node:path';
import {
  decodedOutput,
  differenceOf,
  runExcerpt,
  type CapturedRun,
  type DifferentialResult,
  type RunOutput,
} from '@tolva/core';
import { inputPath, type PlannedDifferential } from './differential-plan.ts';
import { withRecording, type Keep } from './keep.ts';
import type { Shell } from './run.ts';

export interface CaptureContext {
  shell: Shell;
  tree: string;
  scratch: string;
  timeoutSeconds: number;
  keep?: Keep;
}

/**
 * Runs each planned check one after another, with `{input}` and `{out}` at the same paths on both
 * sides, and captures its exit, stdout, and (for `files`) what it wrote, the worktree path masked.
 */
export function captureAll(
  runs: readonly PlannedDifferential[],
  context: CaptureContext,
): Promise<CapturedRun[]> {
  return runs.reduce(
    async (done, run) => [...(await done), await capture(run, context)],
    Promise.resolve<CapturedRun[]>([]),
  );
}

/** Each planned run compared between its base and head captures. */
export function differentialResults(
  runs: readonly PlannedDifferential[],
  head: readonly CapturedRun[],
  base: readonly CapturedRun[],
): DifferentialResult[] {
  return runs.map((run, index) => {
    const named = {
      name: run.check.name,
      run: run.check.run,
      ...(run.input && { input: run.input }),
    };
    const [from, to] = [base[index] ?? notRun, head[index] ?? notRun];
    const recordings = [base[index], head[index]].flatMap((side) => side?.recording ?? []);
    const kept = { ...named, ...(recordings.length > 0 && { recordings }) };
    const difference = differenceOf(run.check, from, to);
    if (!difference) return { ...kept, status: 'same', diff: [] };
    const outputs = { base: runExcerpt(run.check, from), head: runExcerpt(run.check, to) };
    const { summary, diff } = difference;
    return { ...kept, status: 'changed', summary, diff, outputs };
  });
}

const notRun: CapturedRun = { exitCode: null, timedOut: false, stdout: '' };

async function capture(run: PlannedDifferential, context: CaptureContext): Promise<CapturedRun> {
  const out = join(context.scratch, 'out');
  await rm(out, { recursive: true, force: true });
  await mkdir(out, { recursive: true });
  const seconds = run.check.timeoutSeconds ?? context.timeoutSeconds;
  const command = commandOf(run, context.scratch, out);
  const output = await context.shell(command, seconds);
  const masked = maskedIn(context.tree);
  const files = run.check.compare === 'files' ? await filesIn(out, masked) : undefined;
  const { exitCode, timedOut } = output;
  const stdout = output.stdoutBytes ? decodedOutput(output.stdoutBytes) : output.stdout;
  const captured = { exitCode, timedOut, stdout: masked(stdout), ...(files && { files }) };
  return withRecording(captured, await keepRun(run, { command, output, files }, context));
}

function keepRun(
  run: PlannedDifferential,
  ran: { command: string; output: ProcessOutput; files: Record<string, RunOutput> | undefined },
  context: CaptureContext,
): Promise<string | undefined> {
  const name = run.input ? `${run.check.name} ${run.input}` : run.check.name;
  const { command, output, files } = ran;
  const named = {
    method: 'differential' as const,
    name,
    command,
    ...(files && { written: files }),
  };
  return context.keep?.(named, output) ?? Promise.resolve(undefined);
}

/** Masks the worktree's path in text; bytes are compared as they are. */
function maskedIn(tree: string) {
  return (output: RunOutput) =>
    typeof output === 'string' ? output.replaceAll(tree, '<worktree>') : output;
}

function commandOf(run: PlannedDifferential, scratch: string, out: string): string {
  const input = run.input ? quoted(inputPath(scratch, run.input)) : '';
  return run.check.run.replaceAll('{input}', input).replaceAll('{out}', quoted(out));
}

function quoted(path: string): string {
  return `'${path.replaceAll("'", `'\\''`)}'`;
}

async function filesIn(dir: string, masked: (output: RunOutput) => RunOutput) {
  const entries = await readdir(dir, { recursive: true, withFileTypes: true });
  const files = entries.filter((entry) => entry.isFile()).map((e) => join(e.parentPath, e.name));
  const read = await Promise.all(
    files.map(
      async (path) => [relative(dir, path), masked(decodedOutput(await readFile(path)))] as const,
    ),
  );
  return Object.fromEntries(read.sort(([a], [b]) => a.localeCompare(b)));
}
