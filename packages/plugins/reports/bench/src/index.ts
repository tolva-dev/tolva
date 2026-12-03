import {
  benchResults,
  isBenchFile,
  reportArtifacts,
  type BenchmarkResult,
  type Plugin,
  type ReportFormat,
} from '@tolva/plugin';

/** tolva's own benchmark format: the head's benchmarks and the base's from the same runner. */
export const tolvaBench: ReportFormat<BenchmarkResult> = {
  id: 'tolva-bench',
  artifact: reportArtifacts.bench,
  sniff: (path, text) => path.endsWith('.json') && isBenchFile(text),
  parse: benchResults,
};

export const plugin: Plugin = { name: '@tolva/plugin-reports-bench', reports: [tolvaBench] };

export default plugin;
