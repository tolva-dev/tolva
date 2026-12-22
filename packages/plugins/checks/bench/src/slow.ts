import { outputOf, signalOf, type BenchmarkResult, type Rule } from '@tolva/core';
import { benchmarks } from './provider.ts';
import { perfBrief, perfPolicy } from './perf.ts';

/** `modules.bench.targets`: the value each named benchmark should reach, in its own unit. */
export type BenchTargets = Readonly<Record<string, number>>;

export const slow: Rule = {
  id: 'bench/slow',
  summary: 'Benchmarks worse than the target the module config sets for them',
  aspect: 'performance-efficiency',
  severity: 'medium',
  uses: [benchmarks.id],
  metric: {
    direction: 'down',
    unit: 'benchmarks',
    informational: true,
    value: (input) => slowOf(input).length,
  },
  detect: (input) => slowOf(input).map(({ result, target }) => signalFor(result, target)),
  brief: perfBrief,
  agentFix: perfPolicy,
};

/** Pure: the targets of a module config, numbers only. */
export function targetsOf(config: unknown): BenchTargets {
  const targets = (config as { targets?: unknown } | undefined)?.targets;
  if (typeof targets !== 'object' || targets === null) return {};
  return Object.fromEntries(
    Object.entries(targets).filter(([, value]) => typeof value === 'number'),
  );
}

/** Pure: whether the benchmark is worse than its target, whichever way is better. */
export function missesTarget(result: BenchmarkResult, target: number): boolean {
  return result.better === 'lower' ? result.value > target : result.value < target;
}

function slowOf(input: Parameters<Rule['detect']>[0]) {
  const targets = targetsOf(input.config);
  return outputOf(input, benchmarks).flatMap((result) => {
    const target = targets[result.name];
    const missed = result.run === 'head' && target !== undefined && missesTarget(result, target);
    return missed ? [{ result, target }] : [];
  });
}

function signalFor(result: BenchmarkResult, target: number): ReturnType<typeof signalOf> {
  const { name, value, unit, stddev } = result;
  return signalOf(slow, 'bench', {
    target: { kind: 'benchmark', id: name },
    location: null,
    message: `is ${value} ${unit} (±${stddev}), worse than its target of ${target} ${unit}`,
    value: { head: value, target, unit },
    key: [name],
    fixable: 'agent',
  });
}
