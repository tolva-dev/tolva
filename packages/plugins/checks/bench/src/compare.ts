import type { Benchmark, BenchmarkResult } from '@tolva/core';

/** How far a head benchmark must fall behind its base to count as a regression. */
export interface Limits {
  /** Percent of the base value. */
  threshold: number;
  /** Standard deviations of the difference, from both runs' spread. */
  noise: number;
}

/** A head benchmark worse than the base benchmark of the same name beyond both limits. */
export interface Regression {
  head: Benchmark;
  base: Benchmark;
  /** How much worse, in percent of the base value. */
  percent: number;
}

/** The head's regressions against the base measured beside it; none without a base. */
export function regressions(results: readonly BenchmarkResult[], limits: Limits): Regression[] {
  const bases = new Map(
    results.filter((result) => result.run === 'base').map((base) => [base.name, base]),
  );
  return results
    .filter((result) => result.run === 'head')
    .flatMap((head) => {
      const base = bases.get(head.name);
      return base && base.unit === head.unit ? compared(head, base, limits) : [];
    });
}

function compared(head: Benchmark, base: Benchmark, limits: Limits): Regression[] {
  const worse = head.better === 'lower' ? head.value - base.value : base.value - head.value;
  const noise = limits.noise * Math.hypot(head.stddev, base.stddev);
  const percent = base.value === 0 ? 0 : (worse / Math.abs(base.value)) * 100;
  const regressed = worse > noise && percent > limits.threshold;
  return regressed ? [{ head, base, percent: Math.round(percent * 10) / 10 }] : [];
}
