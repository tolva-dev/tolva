import { reportArtifacts, type BenchmarkResult, type Provider } from '@tolva/core';

export const benchmarks: Provider<BenchmarkResult[]> = {
  id: 'tolva-bench',
  run: ({ reports }) => reports.read(reportArtifacts.bench),
};
