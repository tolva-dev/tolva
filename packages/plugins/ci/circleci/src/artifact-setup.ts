import type { CiArtifactSetup } from '@tolva/core';
import { configPath } from './config.ts';

/** Example report paths, by the contract artifact each one is stored under. */
const reports = [
  ['coverage/lcov.info', 'tolva-coverage'],
  ['reports/junit.xml', 'tolva-tests'],
  ['reports/lint.sarif', 'tolva-findings'],
  ['reports/sbom.cdx.json', 'tolva-sbom'],
] as const;

const storeStep = ([path, artifact]: (typeof reports)[number]) =>
  [
    '- store_artifacts:',
    `    path: ${path}`,
    `    destination: ${artifact}/${path.split('/').at(-1)}`,
  ].join('\n');

/** `store_artifacts` steps for the job that writes the reports; tolva reads them by destination. */
export const artifactSetup: CiArtifactSetup = {
  path: configPath,
  snippet: [
    '# steps of the job that writes the reports, after the steps that write them;',
    '# keep the ones whose report the job produces and point `path` at it',
    ...reports.map(storeStep),
  ].join('\n'),
};
