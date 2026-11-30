import { reportArtifacts, type FileCoverage, type Plugin, type ReportFormat } from '@tolva/plugin';
import { parseLcov } from './lcov.ts';

export const lcov: ReportFormat<FileCoverage> = {
  id: 'lcov',
  artifact: reportArtifacts.coverage,
  sniff: (path) => path.endsWith('.info') || path.endsWith('.lcov'),
  parse: parseLcov,
};

export const plugin: Plugin = { name: '@tolva/plugin-reports-lcov', reports: [lcov] };

export default plugin;
