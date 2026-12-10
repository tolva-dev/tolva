import type { CiArtifactSetup } from '@tolva/core';
import { configPath } from './run.ts';

/** The contract artifacts, each with an example of the report a step stores under its name. */
const examples: Record<string, string> = {
  'tolva-coverage': 'coverage/lcov.info',
  'tolva-tests': 'reports/junit.xml',
  'tolva-findings': 'reports/lint.sarif',
  'tolva-sbom': 'reports/sbom.cdx.json',
};

const archive = '"tolva-$BITBUCKET_COMMIT.zip"';
const downloads = 'https://api.bitbucket.org/2.0/repositories/$BITBUCKET_REPO_FULL_NAME/downloads';
const step = (command: string) => `          - ${command}`;

/** Copies each report under its artifact's name and uploads them to Downloads as one archive. */
export const artifactSetup: CiArtifactSetup = {
  path: configPath,
  snippet: [
    '# in the step that writes the reports; keep the lines whose report the step produces.',
    '# BITBUCKET_TOKEN is a secured repository variable holding a token that may write.',
    '        after-script:',
    ...Object.entries(examples).map(([name, report]) =>
      step(`mkdir -p ${name} && cp ${report} ${name}/ || true`),
    ),
    step(`zip -r ${archive} ${Object.keys(examples).join(' ')}`),
    step(`curl -sf -H "Authorization: Bearer $BITBUCKET_TOKEN" -F files=@${archive} ${downloads}`),
  ].join('\n'),
};
