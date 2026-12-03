import type { ReleasePolicy } from './policy.ts';

/** What the default branch says about a release, read by code from git and the forge. */
export interface ReleaseFacts {
  /** Changes merged since the last release tag (first-parent commits). */
  changes: number;
  /** Changed lines of product code since the last release tag. */
  lines: number;
  /** Days since the last release tag; undefined when there is none. */
  days: number | undefined;
  /** Features that went from `goal` to `invariant` since the last release tag. */
  features: readonly string[];
  /** Merged changes that fix a security issue. */
  security: number;
  /** Whether a gate on the default branch head failed. */
  red: boolean;
}

export interface ReleaseDue {
  due: boolean;
  reasons: string[];
}

/**
 * Pure: whether a release is due, and why: any threshold of the policy met by changes not released
 * yet. Never while the default branch is red or nothing changed since the last release.
 */
export function releaseDue(facts: ReleaseFacts, policy: ReleasePolicy): ReleaseDue {
  if (facts.changes === 0)
    return { due: false, reasons: ['nothing merged since the last release'] };
  if (facts.red) return { due: false, reasons: ['the default branch is red'] };
  const reasons = thresholds(facts, policy);
  return { due: reasons.length > 0, reasons };
}

function thresholds(facts: ReleaseFacts, policy: ReleasePolicy): string[] {
  const { lines, changes, days } = policy;
  return [
    ...(policy.security !== false && facts.security > 0
      ? [`${facts.security} security fix(es)`]
      : []),
    ...(policy.features !== false ? facts.features.map((id) => `feature ${id} completed`) : []),
    ...(changes !== undefined && facts.changes >= changes ? [`${facts.changes} changes`] : []),
    ...(lines !== undefined && facts.lines >= lines ? [`${facts.lines} product lines`] : []),
    ...(days !== undefined && (facts.days ?? Infinity) >= days ? [daysReason(facts.days)] : []),
  ];
}

function daysReason(days: number | undefined): string {
  return days === undefined ? 'never released' : `${Math.floor(days)} days since the last release`;
}

/** Whether a commit message says it fixes a security issue: a `security` type or scope, or a CVE. */
export function isSecurityFix(message: string): boolean {
  const head = message.split('\n')[0] ?? '';
  return /^(security|\w+\(security\))!?: /i.test(head) || /\bCVE-\d{4}-\d{4,}\b/.test(head);
}
