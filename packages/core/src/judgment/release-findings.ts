import { fingerprint } from '../signals/fingerprint.ts';
import type { Finding } from './verdicts.ts';

/** A pack → install → load smoke of the package a release candidate would publish. */
export interface PackOutcome {
  id: string;
  status: 'pass' | 'fail' | 'skipped';
  /** The failing step and its output, or why it was skipped. */
  reason?: string;
}

/** What Verify checks only on a release candidate, compared with the last release tag. */
export interface ReleaseCheck {
  version: string;
  /** The tag the candidate is compared with; none for a first release. */
  since?: string;
  /** `since` could not be resolved, so the candidate was compared with the merge base instead. */
  tagMissing?: boolean;
  pack: PackOutcome[];
}

export const releaseApprovalKind = 'release/approval';
export const packFailedKind = 'release/pack-failed';
export const tagMissingKind = 'release/tag-missing';

/**
 * A release candidate's findings: the owner's approval of the version, always asked, every
 * package smoke that failed, and a last release tag that could not be resolved. The approval is
 * fingerprinted by the version, so it survives new heads.
 */
export function releaseFindings(release: ReleaseCheck | undefined): Finding[] {
  if (!release) return [];
  return [
    approval(release),
    ...release.pack.filter((p) => p.status === 'fail').map(packFailed),
    ...(release.tagMissing && release.since ? [tagMissing(release.since)] : []),
  ];
}

function approval({ version, since }: ReleaseCheck): Finding {
  return {
    ...{ check: 'release', kind: releaseApprovalKind, severity: 'medium', subject: version },
    message: `Release ${version}${since ? ` (since ${since})` : ''} needs the owner's approval`,
    fingerprint: fingerprint(releaseApprovalKind, version),
  };
}

function tagMissing(since: string): Finding {
  return {
    ...{ check: 'release', kind: tagMissingKind, severity: 'medium', subject: since },
    message: `The last release tag \`${since}\` could not be resolved, so the candidate was compared with the merge base, not the last release: decide whether to release on that comparison`,
    fingerprint: fingerprint(tagMissingKind, since),
  };
}

function packFailed(pack: PackOutcome): Finding {
  return {
    ...{ check: 'release', kind: packFailedKind, severity: 'high', subject: pack.id },
    message: `The built package did not install and load (\`${pack.id}\`): ${pack.reason ?? ''}`,
    fingerprint: fingerprint(packFailedKind, pack.id),
  };
}
