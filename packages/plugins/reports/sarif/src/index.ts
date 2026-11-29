import { reportArtifacts, type Plugin, type ReportFormat, type ToolFinding } from '@tolva/plugin';
import { parseSarif } from './sarif.ts';

export const sarif: ReportFormat<ToolFinding> = {
  id: 'sarif',
  artifact: reportArtifacts.findings,
  sniff: (path) => path.endsWith('.sarif') || path.endsWith('.json'),
  parse: parseSarif,
};

export const plugin: Plugin = { name: '@tolva/plugin-reports-sarif', reports: [sarif] };

export default plugin;
