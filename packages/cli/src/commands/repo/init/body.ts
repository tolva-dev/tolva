import type { CheckReport, CiArtifactSetup } from '@tolva/core';
import { identitySection } from './identity-body.ts';
import type { InitIdentity } from './identity.ts';

export interface PlannedFile {
  path: string;
  action: 'create' | 'exists';
}

export function initBody(
  files: PlannedFile[],
  report: CheckReport,
  identity: InitIdentity,
  artifacts?: CiArtifactSetup,
): string {
  const created = files
    .filter((file) => file.action === 'create')
    .map((file) => `- \`${file.path}\``);
  const kept = files
    .filter((file) => file.action === 'exists')
    .map((file) => `- \`${file.path}\` (kept)`);
  const rows = report.aspects.flatMap((aspect) =>
    aspect.indicators.map(
      (indicator) => `| ${aspect.id} | \`${indicator.id}\` | ${indicator.value} |`,
    ),
  );
  return [
    'Sets this repository up for [tolva](https://github.com/tolva-dev/tolva).',
    '',
    '## Files',
    '',
    ...created,
    ...kept,
    '',
    ...identitySection(identity),
    ...artifactSection(artifacts),
    '## Before merging',
    '',
    'Edit `.tolva/purpose.md`: the summary, users, non-goals, and above all the quality weights.',
    'Feature files under `.tolva/features/` start as `proposed`: correct them, then mark each one',
    '`goal` or `invariant`, and annotate the tests that back an invariant with `@feature <id>`.',
    'The weights decide how much each quality may dip before tolva treats it as a breach.',
    '',
    '## Baseline',
    '',
    '| Aspect | Indicator | Value |',
    '| --- | --- | --- |',
    ...rows,
    '',
    'After merging, pull requests are gated by tolva and fail only on signals they introduce. Run',
    '`tolva quality:record` on the default branch to record these values as the first high-water marks.',
  ].join('\n');
}

function artifactSection(setup: CiArtifactSetup | undefined): string[] {
  if (!setup) return [];
  return [
    '## CI artifacts',
    '',
    `tolva reads coverage, tests, findings, and the SBOM from CI artifacts. Add to \`${setup.path}\`:`,
    '',
    '```yaml',
    setup.snippet,
    '```',
    '',
  ];
}
