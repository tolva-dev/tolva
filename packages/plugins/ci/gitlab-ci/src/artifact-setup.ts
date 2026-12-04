import type { CiArtifactSetup } from '@tolva/core';
import { configPath } from './run.ts';

/** Example report paths, by the contract artifact each one is stored under. */
const reports = [
  ['coverage/lcov.info', 'tolva-coverage'],
  ['reports/junit.xml', 'tolva-tests'],
  ['reports/lint.sarif', 'tolva-findings'],
  ['reports/sbom.cdx.json', 'tolva-sbom'],
] as const;

const copy = ([path, artifact]: (typeof reports)[number]) =>
  `    - mkdir -p ${artifact} && cp ${path} ${artifact}/`;

/** Copies each report under its artifact's name and keeps those directories as job artifacts. */
export const artifactSetup: CiArtifactSetup = {
  path: configPath,
  snippet: [
    '# in the job that writes the reports; keep the lines whose report the job produces',
    '  after_script:',
    ...reports.map(copy),
    '  artifacts:',
    '    when: always',
    '    paths:',
    ...reports.map(([, artifact]) => `      - ${artifact}/`),
  ].join('\n'),
};
