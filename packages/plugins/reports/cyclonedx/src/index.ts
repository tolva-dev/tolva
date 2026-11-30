import { reportArtifacts, type Plugin, type ReportFormat, type SbomComponent } from '@tolva/plugin';
import { parseCycloneDx } from './cyclonedx.ts';
import { writeCycloneDx } from './write.ts';

/** CycloneDX JSON: any JSON object file of the SBOM artifact is read as one, and tolva writes it. */
export const cyclonedx: ReportFormat<SbomComponent> = {
  id: 'cyclonedx',
  artifact: reportArtifacts.sbom,
  sniff: (_path, text) => text.trimStart().startsWith('{'),
  parse: parseCycloneDx,
  write: writeCycloneDx,
};

export const plugin: Plugin = { name: '@tolva/plugin-reports-cyclonedx', reports: [cyclonedx] };

export default plugin;
