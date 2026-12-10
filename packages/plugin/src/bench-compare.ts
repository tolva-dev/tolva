import type { Benchmark } from './bench.ts';

/** How far a benchmark must move from its base to count as changed. */
export interface BenchLimits {
  /** Percent of the base value. */
  threshold: number;
  /** Standard deviations of the difference, `sqrt(stddev_head² + stddev_base²)`. */
  noise: number;
}

export const defaultBenchLimits: BenchLimits = { threshold: 10, noise: 2 };

/** The limits from a `bench` module config, each its default unless a positive number. */
export function benchLimitsOf(config: unknown): BenchLimits {
  const section = config as Record<string, unknown> | undefined;
  const option = (key: keyof BenchLimits) => {
    const value = section?.[key];
    return typeof value === 'number' && value > 0 ? value : defaultBenchLimits[key];
  };
  return { threshold: option('threshold'), noise: option('noise') };
}

/**
 * One benchmark of the head against the base benchmark of the same name and unit. `worse` is in
 * percent of the base, positive when the head is worse whichever way is better; `outcome` is
 * `regressed` or `improved` only when the move passes both limits.
 */
export interface BenchComparison {
  name: string;
  unit: string;
  head: Benchmark;
  base: Benchmark;
  worse: number;
  outcome: 'regressed' | 'improved' | 'unchanged';
}

/**
 * Every head benchmark with a base of the same name and unit, compared beyond the noise: the
 * gate for runs measured on one machine, such as CI's `tolva-bench` or a recipe's own runs.
 */
export function compareBenchmarks(
  head: readonly Benchmark[],
  base: readonly Benchmark[],
  limits: BenchLimits = defaultBenchLimits,
): BenchComparison[] {
  const bases = new Map(base.map((each) => [each.name, each]));
  return head.flatMap((each) => {
    const before = bases.get(each.name);
    return before?.unit === each.unit ? [compared(each, before, limits)] : [];
  });
}

/** Pure: how one comparison reads, such as `engine/metrics 812 → 650 ms (-20%)`. */
export function comparisonText({ name, unit, base, head, worse }: BenchComparison): string {
  const sign = worse > 0 ? '+' : '';
  return `${name} ${base.value} → ${head.value} ${unit} (${sign}${worse}%)`;
}

function compared(head: Benchmark, base: Benchmark, limits: BenchLimits): BenchComparison {
  const difference = head.better === 'lower' ? head.value - base.value : base.value - head.value;
  const percent = base.value === 0 ? 0 : (difference / Math.abs(base.value)) * 100;
  const beyond =
    Math.abs(difference) > limits.noise * Math.hypot(head.stddev, base.stddev) &&
    Math.abs(percent) > limits.threshold;
  const outcome = !beyond ? 'unchanged' : difference > 0 ? 'regressed' : 'improved';
  const { name, unit } = head;
  return { name, unit, head, base, worse: Math.round(percent * 10) / 10, outcome };
}
