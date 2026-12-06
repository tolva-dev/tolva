import { reportArtifacts, type RecipeResult } from '@tolva/core';
import { evidenceBlock } from '../../../runtime/recipes/evidence/render.ts';
import type { Measurement } from './fix-outcome.ts';
import type { Candidate } from './select.ts';

const made = {
  deterministic: [
    'Made by `tolva stage:improve` with deterministic fixes, then checked with `tolva check`: these',
    'signals are gone and no test file changed.',
  ],
  agent: [
    'Made by `tolva stage:improve` with an agent following the rule’s brief, then checked with',
    '`tolva check`: these signals are gone and no test was weakened. Review the change as you would',
    'a contributor’s.',
  ],
};

export function improveTitle(candidate: Candidate): string {
  return `fix(${candidate.module}): ${candidate.summary.charAt(0).toLowerCase()}${candidate.summary.slice(1)}`;
}

export function improveBody(candidate: Candidate, after: number | string, notes = ''): string {
  const signals = candidate.signals.map((signal) => {
    const where = signal.location
      ? `${signal.location.path}:${signal.location.startLine ?? 1}`
      : signal.target.id;
    return `- \`${where}\` ${signal.message} (\`${signal.fingerprint}\`)`;
  });
  return [
    `Improves \`${candidate.rule}\`: ${candidate.summary}.`,
    '',
    `| Indicator | Before | After | Status before |`,
    '| --- | --- | --- | --- |',
    `| \`${candidate.rule}\` | ${candidate.value} | ${after} | ${candidate.status} |`,
    '',
    '### Signals fixed',
    '',
    ...signals,
    '',
    ...made[candidate.fixer],
    'Closing this pull request without merging keeps tolva from proposing the same improvement',
    'during the cool-down.',
    ...(notes ? ['', notes] : []),
  ].join('\n');
}

/** The indicator after the fix: re-measured, not re-measured, or less the resolved signals. */
export function afterValue(
  candidate: Candidate,
  fixed: { resolved: string[]; measurement?: Measurement | undefined },
): number | string {
  const measurement = fixed.measurement;
  if (measurement?.status === 'unmeasured') return 'not re-measured';
  if (measurement?.status === 'measured' && measurement.value !== undefined)
    return measurement.value;
  return candidate.value - fixed.resolved.length;
}

/**
 * The notes after how the fix was measured, when it reads a CI artifact, the behavior guard, and
 * the recipe's evidence when it proved more than the edit (several attempts).
 */
export function withMeasurement(
  fixed: { measurement?: Measurement | undefined; evidence?: RecipeResult | undefined },
  notes: string,
  guard?: string,
): string {
  const line = fixed.measurement && measurementLine(fixed.measurement);
  return [line, guard, evidenceBlock(fixed.evidence), notes].filter(Boolean).join('\n\n');
}

function measurementLine(measurement: Measurement): string {
  if (measurement.status === 'benchmarked')
    return `**Measurement**: benchmarked on one machine with \`${measurement.command}\`, every round against the one before; the recipe evidence has the samples.`;
  if (measurement.status === 'measured')
    return `**Measurement**: re-measured in the fix worktree with \`${measurement.command}\`, which ran the tests.`;
  const what =
    measurement.artifact === reportArtifacts.coverage ? 'Coverage' : `\`${measurement.artifact}\``;
  return `**Measurement**: ${what} not re-measured: ${measurement.reason}. Accepted because only test files changed.`;
}
