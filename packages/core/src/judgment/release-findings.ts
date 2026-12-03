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
  pack: PackOutcome[];
}

export const releaseApprovalKind = 'release/approval';
export const packFailedKind = 'release/pack-failed';

/**
 * A release candidate's findings: the owner's approval of the version, always asked, and every
 * package smoke that failed. The approval is fingerprinted by the version, so it survives new heads.
 */
export function releaseFindings(release: ReleaseCheck | undefined): Finding[] {
  if (!release) return [];
  return [approval(release), ...release.pack.filter((p) => p.status === 'fail').map(packFailed)];
}

function approval({ version, since }: ReleaseCheck): Finding {
  return {
    ...{ check: 'release', kind: releaseApprovalKind, severity: 'medium', subject: version },
    message: `Release ${version}${since ? ` (since ${since})` : ''} needs the owner's approval`,
    fingerprint: fingerprint(releaseApprovalKind, version),
  };
}

function packFailed(pack: PackOutcome): Finding {
  return {
    ...{ check: 'release', kind: packFailedKind, severity: 'high', subject: pack.id },
    message: `The built package did not install and load (\`${pack.id}\`): ${pack.reason ?? ''}`,
    fingerprint: fingerprint(packFailedKind, pack.id),
  };
}
