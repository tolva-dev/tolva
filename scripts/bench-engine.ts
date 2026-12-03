import { spawnSync } from 'node:child_process';
import { parseArgs } from 'node:util';
import type { Benchmark, BenchFile, BenchRun } from '../packages/plugin/src/index.ts';

/** The engine's subcommands, each timed end to end; one a build does not have is left out. */
export const subcommands: Record<string, string[]> = {
  'engine/metrics': [],
  'engine/duplicates': ['duplicates'],
  'engine/graph': ['graph'],
  'engine/history': ['history'],
  'engine/api': ['api'],
};

export interface Engine {
  command: string;
  commit?: string | undefined;
}

/** A benchmark of `values`, wall times in milliseconds: their median and sample deviation. */
export function benchmarkOf(name: string, values: readonly number[]): Benchmark {
  const round = (value: number) => Math.round(value * 100) / 100;
  return {
    ...{ name, unit: 'ms', value: round(median(values)), samples: values.length },
    ...{ stddev: round(deviation(values)), better: 'lower' },
  };
}

function median(values: readonly number[]): number {
  const sorted = values.toSorted((a, b) => a - b);
  const upper = Math.floor(sorted.length / 2);
  const lower = sorted.length % 2 ? upper : upper - 1;
  return ((sorted[lower] ?? 0) + (sorted[upper] ?? 0)) / 2;
}

function deviation(values: readonly number[]): number {
  const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
  const squares = values.reduce((sum, value) => sum + (value - mean) ** 2, 0);
  return Math.sqrt(squares / Math.max(values.length - 1, 1));
}

/** The file of the head's runs and, when there is a base, the base's beside them. */
export function benchFile(
  head: Engine,
  heads: Benchmark[],
  base?: Engine,
  bases?: Benchmark[],
): BenchFile {
  const run = (engine: Engine, benchmarks: Benchmark[]): BenchRun => ({
    ...(engine.commit && { commit: engine.commit }),
    benchmarks,
  });
  return { version: 1, ...run(head, heads), ...(base && bases && { base: run(base, bases) }) };
}

/** Whether the build's `--help` lists the subcommand; a path argument would take an unknown one. */
export function lists(help: string, args: readonly string[]): boolean {
  return args.every((command) => new RegExp(`^ {2}${command}\\b`, 'm').test(help));
}

function supports(engine: Engine, args: string[]): boolean {
  return lists(spawnSync(engine.command, ['--help'], { encoding: 'utf8' }).stdout, args);
}

function timed(engine: Engine, args: string[], corpus: string): number {
  const start = process.hrtime.bigint();
  const run = spawnSync(engine.command, [...args, '--root', corpus], {
    stdio: ['ignore', 'ignore', 'inherit'],
  });
  if (run.status !== 0)
    throw new Error(`${engine.command} ${args.join(' ')} exited with ${run.status}`);
  return Number(process.hrtime.bigint() - start) / 1e6;
}

/**
 * Every engine's samples of one subcommand after `warmup` untimed runs, the engines taking turns
 * within each sample in alternating order, so drift of the runner reaches all of them alike.
 */
function sampled(
  engines: Engine[],
  args: string[],
  corpus: string,
  counts: { samples: number; warmup: number },
) {
  engines.forEach((engine) =>
    Array.from({ length: counts.warmup }, () => timed(engine, args, corpus)),
  );
  const rounds = Array.from({ length: counts.samples }, (_, round) => {
    const turns = engines.map((engine, index) => ({ engine, index }));
    const ordered = round % 2 ? turns.toReversed() : turns;
    const times = new Map(ordered.map(({ engine, index }) => [index, timed(engine, args, corpus)]));
    return engines.map((_, index) => times.get(index) ?? 0);
  });
  return engines.map((_, index) => rounds.map((round) => round[index] ?? 0));
}

// Times tolva-metrics builds over the pinned corpus (crates/tolva-metrics/scripts/bench-corpus.sh)
// and writes a tolva-bench file to stdout:
//   bench-engine.ts --corpus <dir> --head <binary> [--base <binary>] [--head-commit <sha>]
//                   [--base-commit <sha>] [--samples 10] [--warmup 2]
if (import.meta.main) {
  const { values } = parseArgs({
    options: {
      corpus: { type: 'string' },
      head: { type: 'string' },
      base: { type: 'string' },
      'head-commit': { type: 'string' },
      'base-commit': { type: 'string' },
      samples: { type: 'string', default: '10' },
      warmup: { type: 'string', default: '2' },
    },
  });
  const corpus = values.corpus;
  if (!corpus || !values.head)
    throw new Error('usage: bench-engine.ts --corpus <dir> --head <binary> [--base <binary>]');
  const head = { command: values.head, commit: values['head-commit'] };
  const base = values.base ? { command: values.base, commit: values['base-commit'] } : undefined;
  const engines = base ? [head, base] : [head];
  const counts = { samples: Number(values.samples), warmup: Number(values.warmup) };
  const measured = Object.entries(subcommands)
    .filter(([, args]) => engines.every((engine) => supports(engine, args)))
    .map(([name, args]) => ({ name, samples: sampled(engines, args, corpus, counts) }));
  const of = (index: number) =>
    measured.map(({ name, samples }) => benchmarkOf(name, samples[index] ?? []));
  process.stdout.write(`${JSON.stringify(benchFile(head, of(0), base, base && of(1)), null, 2)}\n`);
}
