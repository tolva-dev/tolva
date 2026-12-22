import type { CiLogStep } from '@tolva/core';

const stepStart = /^(?:\S+Z )?##\[group\]Run /;
const errorLine = /^(?:\S+Z )?##\[error\]/;

/**
 * The failing steps with the line range of the first one: from the `##[group]Run` line that
 * starts the step holding the first `##[error]` to the line before the next step starts.
 */
export function failingSteps(text: string, names: readonly string[]): CiLogStep[] {
  const lines = text.split('\n');
  const range = failingRange(lines);
  const named = names.length === 0 && range ? ['the step with the first error'] : names;
  return named.map((name, index) => (index === 0 && range ? { name, lines: range } : { name }));
}

function failingRange(lines: string[]) {
  const error = lines.findIndex((line) => errorLine.test(line));
  if (error < 0) return undefined;
  const starts = lines.flatMap((line, index) => (stepStart.test(line) ? [index] : []));
  const start = starts.findLast((index) => index <= error) ?? 0;
  const next = starts.find((index) => index > error) ?? lines.length;
  return { start: start + 1, end: Math.max(next, error + 1) };
}
