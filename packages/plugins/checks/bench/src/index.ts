import { outputOf, reportArtifacts, type Module, type Plugin, type Rule } from '@tolva/core';
import { benchmarks } from './provider.ts';
import { regression } from './regression.ts';
import { slow } from './slow.ts';

export { benchmarks, regression, slow };

export const results: Rule = {
  id: 'bench/result',
  summary: 'Each benchmark of the tolva-bench CI artifact, one indicator per benchmark',
  aspect: 'performance-efficiency',
  severity: 'low',
  uses: [benchmarks.id],
  metric: {
    direction: 'down',
    unit: 'ms',
    informational: true,
    value: () => undefined,
    series: (input) =>
      outputOf(input, benchmarks)
        .filter((result) => result.run === 'head')
        .map(({ name, value, unit, better }) => ({
          key: name,
          value,
          unit,
          direction: better === 'lower' ? 'down' : 'up',
          summary: `Benchmark ${name}`,
        })),
  },
  detect: () => [],
};

export const bench: Module = {
  id: 'bench',
  summary: 'Benchmarks from the tolva-bench CI artifact, head against base on the same runner',
  appliesTo: () => true,
  requires: { artifacts: [reportArtifacts.bench] },
  providers: [benchmarks],
  rules: [results, regression, slow],
};

export const plugin: Plugin = { name: '@tolva/plugin-checks-bench', modules: [bench] };

export default plugin;
