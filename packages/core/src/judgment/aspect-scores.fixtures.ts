import type { Module, Rule } from '../contracts/module.ts';
import type { HistoryEntry } from '../model/history.ts';

const rule = (id: string, aspect: Rule['aspect'], metric?: Rule['metric']): Rule => ({
  ...{ id, aspect, summary: id, severity: 'low', uses: [], detect: () => [] },
  ...(metric && { metric }),
});

/** A module with a signal count and a raw line count in maintainability, and one in performance. */
export const scoredModules: Module[] = [
  {
    ...{ id: 'm', summary: 'M', appliesTo: () => true, providers: [] },
    rules: [
      rule('lint/x', 'maintainability'),
      rule('metrics/code-lines', 'maintainability', {
        ...{ direction: 'down', unit: 'lines', informational: true, value: () => undefined },
      }),
      rule('coverage/lines', 'maintainability', {
        ...{ direction: 'up', unit: 'percent', value: () => undefined },
      }),
      rule('perf/slow', 'performance-efficiency'),
    ],
  },
];

const entry = (commit: string, values: Record<string, number>): HistoryEntry => ({
  ...{ commit, recordedAt: `2026-11-0${commit.slice(1)}T00:00:00.000Z`, values },
});

/** Maintainability gains while performance pays, with an indicator no rule describes. */
export const scoredHistory: HistoryEntry[] = [
  entry('c1', { 'lint/x': 10, 'perf/slow': 3, 'metrics/code-lines': 1000 }),
  entry('c2', { 'lint/x': 8, 'perf/slow': 6, 'metrics/code-lines': 1100 }),
  entry('c3', { 'lint/x': 7, 'perf/slow': 6, 'metrics/code-lines': 1100 }),
  entry('c4', { 'lint/x': 7, 'perf/slow': 9, 'metrics/code-lines': 1200, unknown: 5 }),
];
