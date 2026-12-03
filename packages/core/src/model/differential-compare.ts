import type { DifferentialCheck, Normalizer } from './differential-checks.ts';
import { isBinary, outputDiff, type RunOutput } from './differential-output.ts';

/**
 * What one run of a differential check produced: `files` are what it wrote to `{out}`, each output
 * its text when valid UTF-8 and its bytes otherwise.
 */
export interface CapturedRun {
  exitCode: number | null;
  timedOut: boolean;
  stdout: RunOutput;
  files?: Record<string, RunOutput>;
  /** Where its output was kept, relative to the recordings directory. */
  recording?: string;
}

export interface Difference {
  /** One line for the finding, such as `exit 0 → 1; stdout differs`. */
  summary: string;
  diff: string[];
}

interface Part {
  summary: string;
  diff: string[];
}

const maxDiffLines = 40;

/** How the head's run differs from the base's after normalizing both, or `undefined` if not at all. */
export function differenceOf(
  check: Pick<DifferentialCheck, 'compare' | 'normalize'>,
  base: CapturedRun,
  head: CapturedRun,
): Difference | undefined {
  const normalize = check.normalize ?? [];
  const output = check.compare === 'files' ? filesPart : stdoutPart;
  const parts = [exitPart(base, head), output(base, head, normalize)].filter(
    (part): part is Part => part !== undefined,
  );
  if (parts.length === 0) return undefined;
  const diff = parts.flatMap((part) => part.diff);
  return { summary: parts.map((part) => part.summary).join('; '), diff: capped(diff) };
}

function exitPart(base: CapturedRun, head: CapturedRun): Part | undefined {
  const [from, to] = [exitOf(base), exitOf(head)];
  if (from === to) return undefined;
  return { summary: `exit ${from} → ${to}`, diff: [`- exit ${from}`, `+ exit ${to}`] };
}

/** How a run ended: its exit code, `timed out`, or `by a signal`. */
export function exitOf(run: CapturedRun): string {
  if (run.timedOut) return 'timed out';
  return run.exitCode === null ? 'by a signal' : String(run.exitCode);
}

function stdoutPart(base: CapturedRun, head: CapturedRun, normalize: readonly Normalizer[]) {
  const diff = outputDiff(base.stdout, head.stdout, normalize);
  if (diff.length === 0) return undefined;
  const bytes = isBinary(base.stdout, head.stdout) ? ' (bytes)' : '';
  return { summary: `stdout differs${bytes}`, diff };
}

function filesPart(base: CapturedRun, head: CapturedRun, normalize: readonly Normalizer[]) {
  const [before, after] = [base.files ?? {}, head.files ?? {}];
  const paths = [...new Set([...Object.keys(before), ...Object.keys(after)])].sort();
  const changed = paths
    .map((path) => ({ path, diff: fileDiff(before[path], after[path], normalize) }))
    .filter((file) => file.diff.length > 0);
  if (changed.length === 0) return undefined;
  const names = changed.map((file) => `\`${file.path}\``);
  const listed = names.length > 3 ? [...names.slice(0, 3), `${names.length - 3} more`] : names;
  const diff = changed.flatMap((file) => [`@@ ${file.path} @@`, ...file.diff]);
  return { summary: `files differ: ${listed.join(', ')}`, diff };
}

function fileDiff(
  base: RunOutput | undefined,
  head: RunOutput | undefined,
  normalize: readonly Normalizer[],
) {
  if (base === undefined) return ['+ (only on the head)'];
  if (head === undefined) return ['- (only on the base)'];
  return outputDiff(base, head, normalize);
}

function capped(diff: readonly string[]): string[] {
  const left = diff.length - maxDiffLines;
  return left > 0 ? [...diff.slice(0, maxDiffLines), `… ${left} more line(s)`] : [...diff];
}
