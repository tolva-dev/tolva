import { reportArtifacts, type Plugin, type ReportFormat, type SbomComponent } from '@tolva/plugin';
import { parseCycloneDx } from './cyclonedx.ts';

/** CycloneDX JSON; any file of the SBOM artifact that holds a JSON object is read as one. */
export const cyclonedx: ReportFormat<SbomComponent> = {
  id: 'cyclonedx',
  artifact: reportArtifacts.sbom,
  sniff: (_path, text) => text.trimStart().startsWith('{'),
  parse: parseCycloneDx,
};

export const plugin: Plugin = { name: '@tolva/plugin-reports-cyclonedx', reports: [cyclonedx] };

export default plugin;
