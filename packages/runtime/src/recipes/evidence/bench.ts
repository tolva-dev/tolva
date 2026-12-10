import type { BenchComparison, RecipeBenchmark } from '@tolva/core';
import { table } from '../../report/markdown.ts';

const outcomes = { improved: '✅ faster', regressed: '❌ slower', unchanged: '➖ unchanged' };

/** Pure: comparisons as the recipe result records them, each side with its samples. */
export function recordedBench(comparisons: readonly BenchComparison[]): RecipeBenchmark[] {
  return comparisons.map(({ name, unit, head, base, worse, outcome }) => ({
    ...{ name, unit, better: head.better, worse, outcome },
    base: sampledOf(base),
    head: sampledOf(head),
  }));
}

/** Pure: the before and after table of a recipe's benchmarks; none when it measured none. */
export function benchTable(bench: readonly RecipeBenchmark[] | undefined): string[] {
  const rows = (bench ?? []).map(({ name, unit, base, head, worse, outcome }) => [
    `\`${name}\``,
    sampleText(base, unit),
    sampleText(head, unit),
    `${worse > 0 ? '+' : ''}${worse}%`,
    outcomes[outcome],
  ]);
  return table(['Benchmark', 'Base', 'Head', 'Change', 'Outcome'], rows);
}

function sampledOf({ value, samples, stddev }: RecipeBenchmark['base']) {
  return { value, samples, stddev };
}

function sampleText({ value, samples, stddev }: RecipeBenchmark['base'], unit: string): string {
  return `${value} ${unit} ±${stddev} (n=${samples})`;
}
