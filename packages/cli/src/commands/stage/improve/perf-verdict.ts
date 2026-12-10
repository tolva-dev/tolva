import {
  compareBenchmarks,
  comparisonText,
  type Benchmark,
  type BenchComparison,
  type BenchLimits,
} from '@tolva/core';

export interface ClimbInput {
  /** The benchmarks the work's signals name. */
  targets: readonly string[];
  head: readonly Benchmark[];
  /** The work as the last kept round left it; the base before any round. */
  kept: readonly Benchmark[];
  base: readonly Benchmark[];
  limits: BenchLimits;
}

export type ClimbVerdict =
  | { ok: true; faster: string[]; step: BenchComparison[] }
  | { ok: false; detail: string; step: BenchComparison[] };

/**
 * Pure: whether a round is kept: no benchmark slower than the round before and a target faster,
 * both beyond the noise. `faster` are the targets faster than the base, the round's own when the
 * gain over the base is still within the noise.
 */
export function climbVerdict({ targets, head, kept, base, limits }: ClimbInput): ClimbVerdict {
  const step = compareBenchmarks(head, kept, limits);
  const slower = step.filter((each) => each.outcome === 'regressed');
  if (slower.length > 0)
    return { ok: false, detail: `slower than before: ${listed(slower)}`, step };
  const gained = improvedTargets(step, targets);
  if (gained.length === 0) {
    const detail = `no target benchmark is faster than before beyond the noise (${listed(step)})`;
    return { ok: false, detail, step };
  }
  const overall = improvedTargets(compareBenchmarks(head, base, limits), targets);
  return { ok: true, faster: overall.length > 0 ? overall : gained, step };
}

function improvedTargets(compared: readonly BenchComparison[], targets: readonly string[]) {
  return compared
    .filter((each) => each.outcome === 'improved' && targets.includes(each.name))
    .map((each) => each.name);
}

function listed(compared: readonly BenchComparison[]): string {
  return compared.length === 0
    ? 'no benchmark to compare'
    : compared.map(comparisonText).join('; ');
}
