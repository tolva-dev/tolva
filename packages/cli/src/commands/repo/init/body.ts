import { agentText, type CheckReport, type CiArtifactSetup } from '@tolva/core';
import { identitySection } from './identity-body.ts';
import type { InitIdentity } from './identity.ts';
import type { InitInvestigation } from './render.ts';

export interface PlannedFile {
  path: string;
  action: 'create' | 'exists';
}

/** What the detected CI needs: its artifact steps without a workflow, or the workflow's setup. */
export interface InitCi {
  artifacts?: CiArtifactSetup | undefined;
  setup?: string[];
}

export function initBody(
  files: PlannedFile[],
  report: CheckReport,
  identity: InitIdentity,
  ci: InitCi = {},
  investigation?: InitInvestigation,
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
    ...artifactSection(ci.artifacts),
    ...setupSection(ci.setup ?? []),
    ...investigationSection(investigation),
    '## Before merging',
    '',
    'Edit `.tolva/purpose.md`: the summary, users, non-goals, and above all the quality weights.',
    'Feature files under `.tolva/features/` start as `proposed`: correct them, then mark each one',
    '`goal` or `invariant`, and annotate the tests that back an invariant with `@feature <id>`.',
    'The weights decide how much each quality may dip before tolva treats it as a breach.',
    '`.tolva/knowledge.md` goes into every agent prompt: correct the architecture notes and',
    'conventions, and add your own outside the `tolva:knowledge` markers, which only tolva rewrites.',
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

/** A dropped reason quotes the agent's command, so it is shaped like any model line going out. */
export function investigationSection(investigation: InitInvestigation | undefined): string[] {
  if (!investigation || (investigation.added.length === 0 && investigation.rejected.length === 0))
    return [];
  const added = investigation.added.map((name) => `- \`${name}\``);
  const dropped = investigation.rejected.map((reason) => `- Dropped ${agentText(reason, 'line')}`);
  return [
    '## Investigated setup',
    '',
    `${investigation.agent} read the code for what the files do not declare; its commands are in`,
    '`verify.runtime` in `.tolva/config.yml`, commented out like the rest. Read them before enabling.',
    '',
    ...added,
    ...dropped,
    '',
  ];
}

function setupSection(setup: string[]): string[] {
  return setup.length === 0 ? [] : ['## CI setup', '', ...setup, ''];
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
