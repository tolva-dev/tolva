import { withFeatureStatus, type FeatureEvidence, type FeatureFile } from '@tolva/core';
import type { FeaturePull } from '../pull.ts';

/** What backs a feature on the default branch: tests naming it, and its claim cases file. */
export interface RetiredEvidence {
  tests: readonly FeatureEvidence[];
  cases?: string | undefined;
}

/** Pure: the branch a feature's retirement comes from, one per feature. */
export function retireBranch(id: string): string {
  return `tolva/features/retire-${id}`;
}

/**
 * Pure: the pull request that marks a feature `retired`. Its body gives the reason and lists the
 * evidence to delete with it once merged; tolva deletes no test itself.
 */
export function retiredFeature(
  feature: FeatureFile,
  evidence: RetiredEvidence,
  reason?: string,
): FeaturePull {
  const body = [
    `This pull request retires the feature \`${feature.id}\` (${feature.title}), now ` +
      `\`${feature.status}\`. **Merging it is the owner’s approval**: Verify stops checking its ` +
      'claims and no longer protects its evidence.',
    ...(reason ? [`**Reason**: ${reason}`] : []),
    ['**Claims retired**', '', ...feature.claims.map((claim) => `- ${claim}`)].join('\n'),
    evidenceText(evidence),
  ].join('\n\n');
  return {
    branch: retireBranch(feature.id),
    title: `feat(features): retire ${feature.id}`,
    body,
    changes: [{ path: feature.path, content: withFeatureStatus(feature.text, 'retired') }],
  };
}

function evidenceText({ tests, cases }: RetiredEvidence): string {
  const lines = [
    ...tests.map(({ path, line }) => `- \`${path}:${line}\``),
    ...(cases ? [`- \`${cases}\` (claim cases)`] : []),
  ];
  if (lines.length === 0) return 'No test or claim case backs it, so no evidence goes with it.';
  return [
    '**Evidence to delete with it once merged** (in this pull request or right after it):',
    '',
    ...lines,
  ].join('\n');
}
