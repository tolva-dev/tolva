import { reportArtifacts, type Plugin, type ReportFormat, type TestCase } from '@tolva/plugin';
import { parseJunit } from './junit.ts';

export const junit: ReportFormat<TestCase> = {
  id: 'junit',
  artifact: reportArtifacts.tests,
  sniff: (path) => path.endsWith('.xml'),
  parse: parseJunit,
};

export const plugin: Plugin = { name: '@tolva/plugin-reports-junit', reports: [junit] };

export default plugin;
