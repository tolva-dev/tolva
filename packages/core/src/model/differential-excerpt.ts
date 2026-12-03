import type { DifferentialCheck } from './differential-checks.ts';
import { exitOf, type CapturedRun } from './differential-compare.ts';
import { describeBytes, type RunOutput } from './differential-output.ts';

const excerptLimit = 2000;

/**
 * What a run printed or wrote, for a person to read: how it ended, then stdout or each file, bytes
 * described rather than shown, and the whole capped at `limit` characters.
 */
export function runExcerpt(
  check: Pick<DifferentialCheck, 'compare'>,
  run: CapturedRun,
  limit = excerptLimit,
): string {
  const files = Object.entries(run.files ?? {}).map(
    ([path, out]) => `== ${path} ==\n${shown(out)}`,
  );
  const output = check.compare === 'files' ? files.join('\n') : shown(run.stdout);
  return capped(`exit ${exitOf(run)}\n${output}`, limit);
}

function shown(output: RunOutput): string {
  return typeof output === 'string' ? output : `(binary: ${describeBytes(output)})`;
}

function capped(text: string, limit: number): string {
  const left = text.length - limit;
  return left > 0 ? `${text.slice(0, limit)}\n… ${left} more character(s)` : text;
}
