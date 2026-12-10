import { reportArtifacts, type AgentFixPolicy } from '@tolva/core';

/** How an agent makes a benchmark faster; the perf recipe measures every change it keeps. */
export const perfBrief = [
  'Make the named benchmarks faster without changing behavior. Read the code they exercise and the',
  'attached baseline and profile, find the hot path, and make it do less work: repeated allocation,',
  'repeated traversal, quadratic loops, or work done for results nobody reads. Keep every output',
  'byte-identical and the public interfaces as they are; do not touch benchmarks, tests, or the',
  'bench harness. Each change is benchmarked on one machine against the code before it, and only a',
  'gain beyond the noise is kept.',
].join('\n');

/** One benchmark per pull request, re-measured with the repository's bench command. */
export const perfPolicy: AgentFixPolicy = { batch: 1, remeasure: reportArtifacts.bench };
