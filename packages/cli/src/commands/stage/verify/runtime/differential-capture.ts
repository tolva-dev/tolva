import { mkdir, readdir, readFile, rm } from 'node:fs/promises';
import { join, relative } from 'node:path';
import { differenceOf, type CapturedRun, type DifferentialResult } from '@tolva/core';
import { inputPath, type PlannedDifferential } from './differential-plan.ts';
import type { Shell } from './run.ts';

export interface CaptureContext {
  shell: Shell;
  tree: string;
  scratch: string;
  timeoutSeconds: number;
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
    const difference = differenceOf(run.check, base[index] ?? notRun, head[index] ?? notRun);
    if (!difference) return { ...named, status: 'same', diff: [] };
    return { ...named, status: 'changed', summary: difference.summary, diff: difference.diff };
  });
}

const notRun: CapturedRun = { exitCode: null, timedOut: false, stdout: '' };

async function capture(run: PlannedDifferential, context: CaptureContext): Promise<CapturedRun> {
  const out = join(context.scratch, 'out');
  await rm(out, { recursive: true, force: true });
  await mkdir(out, { recursive: true });
  const seconds = run.check.timeoutSeconds ?? context.timeoutSeconds;
  const output = await context.shell(commandOf(run, context.scratch, out), seconds);
  const masked = (text: string) => text.replaceAll(context.tree, '<worktree>');
  const files = run.check.compare === 'files' ? await filesIn(out, masked) : undefined;
  const { exitCode, timedOut } = output;
  return { exitCode, timedOut, stdout: masked(output.stdout), ...(files && { files }) };
}

function commandOf(run: PlannedDifferential, scratch: string, out: string): string {
  const input = run.input ? quoted(inputPath(scratch, run.input)) : '';
  return run.check.run.replaceAll('{input}', input).replaceAll('{out}', quoted(out));
}

function quoted(path: string): string {
  return `'${path.replaceAll("'", `'\\''`)}'`;
}

async function filesIn(dir: string, masked: (text: string) => string) {
  const entries = await readdir(dir, { recursive: true, withFileTypes: true });
  const files = entries.filter((entry) => entry.isFile()).map((e) => join(e.parentPath, e.name));
  const read = await Promise.all(
    files.map(async (path) => [relative(dir, path), masked(await readFile(path, 'utf8'))] as const),
  );
  return Object.fromEntries(read.sort(([a], [b]) => a.localeCompare(b)));
}
