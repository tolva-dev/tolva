import { reportArtifacts, type FileCoverage, type Plugin, type ReportFormat } from '@tolva/plugin';
import { parseCobertura } from './cobertura.ts';

export const cobertura: ReportFormat<FileCoverage> = {
  id: 'cobertura',
  artifact: reportArtifacts.coverage,
  sniff: (path, text) => path.endsWith('.xml') && text.includes('<coverage'),
  parse: parseCobertura,
};

export const plugin: Plugin = { name: '@tolva/plugin-reports-cobertura', reports: [cobertura] };

export default plugin;
