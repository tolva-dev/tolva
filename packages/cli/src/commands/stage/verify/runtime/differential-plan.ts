import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import type { DifferentialCheck, FileSystem } from '@tolva/core';

/** One run of a differential check: on one input, or on none when it declares no `inputs`. */
export interface PlannedDifferential {
  check: DifferentialCheck;
  input?: string;
}

export interface PlannedDifferentials {
  runs: PlannedDifferential[];
  notes: string[];
}

export const maxInputsPerCheck = 50;

/** Every run of `checks`, their `inputs` expanded against the base branch in `fs`. */
export async function planDifferential(
  fs: FileSystem,
  checks: readonly DifferentialCheck[],
): Promise<PlannedDifferentials> {
  const planned = await Promise.all(checks.map((check) => planCheck(fs, check)));
  return { runs: planned.flatMap((p) => p.runs), notes: planned.flatMap((p) => p.notes) };
}

/**
 * Writes each input as the base branch has it into a scratch directory shared by both sides, so
 * base and head read the same bytes at the same path, then runs `use` with that directory.
 */
export async function withScratch<T>(
  fs: FileSystem,
  runs: readonly PlannedDifferential[],
  use: (scratch: string) => Promise<T>,
): Promise<T> {
  const scratch = await mkdtemp(join(tmpdir(), 'tolva-differential-'));
  try {
    const inputs = [...new Set(runs.flatMap((run) => (run.input ? [run.input] : [])))];
    await Promise.all(inputs.map((input) => copyInput(fs, scratch, input)));
    return await use(scratch);
  } finally {
    await rm(scratch, { recursive: true, force: true });
  }
}

/** Where an input lives in the scratch directory. */
export function inputPath(scratch: string, input: string): string {
  return join(scratch, 'inputs', input);
}

async function planCheck(fs: FileSystem, check: DifferentialCheck): Promise<PlannedDifferentials> {
  if (check.inputs === undefined) return { runs: [{ check }], notes: [] };
  const patterns = [check.inputs].flat();
  const matched = await Promise.all(patterns.map((pattern) => fs.glob(pattern)));
  const inputs = [...new Set(matched.flat())].sort();
  const named = patterns.map((pattern) => `\`${pattern}\``).join(', ');
  if (inputs.length === 0)
    return { runs: [], notes: [`\`${check.name}\`: no file on the base branch matches ${named}`] };
  const runs = inputs.slice(0, maxInputsPerCheck).map((input) => ({ check, input }));
  const left = inputs.length - runs.length;
  const notes =
    left > 0
      ? [`\`${check.name}\`: ${left} input(s) beyond the first ${maxInputsPerCheck} not run`]
      : [];
  return { runs, notes };
}

async function copyInput(fs: FileSystem, scratch: string, input: string): Promise<void> {
  const path = inputPath(scratch, input);
  await mkdir(dirname(path), { recursive: true });
  const content = fs.readBytes ? await fs.readBytes(input) : await fs.read(input);
  await writeFile(path, content ?? '');
}
