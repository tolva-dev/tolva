import { jsonOf } from './reports.ts';

/** One benchmark of a `tolva-bench` file: a summary of `samples` measurements. */
export interface Benchmark {
  name: string;
  unit: string;
  value: number;
  samples: number;
  stddev: number;
  better: 'lower' | 'higher';
}

/** One benchmark as read: of the head, or of the base CI measured beside it on the same runner. */
export interface BenchmarkResult extends Benchmark {
  run: 'head' | 'base';
}

export interface BenchRun {
  commit?: string;
  benchmarks: Benchmark[];
}

/** A `tolva-bench` file: the head's benchmarks and, optionally, the base's from the same runner. */
export interface BenchFile extends BenchRun {
  version: 1;
  base?: BenchRun;
}

/** The results of a `tolva-bench` file, the head's first; none when it is not one. */
export function benchResults(text: string): BenchmarkResult[] {
  const file = benchFileOf(text);
  if (!file) return [];
  return [...resultsOf(file, 'head'), ...(file.base ? resultsOf(file.base, 'base') : [])];
}

/**
 * The file as its base would have published it: the base's benchmarks as the head's, without a
 * base of their own; undefined without a base.
 */
export function benchBaseline(text: string): string | undefined {
  const base = benchFileOf(text)?.base;
  return base && JSON.stringify({ version: 1, ...base } satisfies BenchFile);
}

/** Whether `text` is a `tolva-bench` file. */
export function isBenchFile(text: string): boolean {
  return benchFileOf(text) !== undefined;
}

function benchFileOf(text: string): BenchFile | undefined {
  const value = jsonOf(text) as Partial<BenchFile> | undefined;
  const base = value?.base;
  if (value?.version !== 1 || !isRun(value)) return undefined;
  if (base !== undefined && !isRun(base)) return undefined;
  return value as BenchFile;
}

function isRun(value: Partial<BenchRun>): value is BenchRun {
  return (
    Array.isArray(value.benchmarks) &&
    value.benchmarks.every(isBenchmark) &&
    (value.commit === undefined || typeof value.commit === 'string')
  );
}

function isBenchmark(value: Partial<Benchmark>): boolean {
  return (
    typeof value.name === 'string' &&
    typeof value.unit === 'string' &&
    [value.value, value.samples, value.stddev].every(Number.isFinite) &&
    (value.better === 'lower' || value.better === 'higher')
  );
}

function resultsOf(run: BenchRun, role: BenchmarkResult['run']): BenchmarkResult[] {
  return run.benchmarks.map(({ name, unit, value, samples, stddev, better }) => ({
    ...{ name, unit, value, samples, stddev, better },
    run: role,
  }));
}
