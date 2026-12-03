import { fingerprint } from '../signals/fingerprint.ts';
import { isBreaking, type ApiChange } from './api-diff.ts';
import type { Finding } from './verdicts.ts';

/** The exported API of the head against the base (the last release tag for a release candidate). */
export interface ApiOutcome {
  status: 'measured' | 'skipped';
  changes: ApiChange[];
  /** Why the API was not compared, such as a missing engine. */
  reason?: string;
}

export const apiBreakingKind = 'api/breaking-change';
export const apiAddedKind = 'api/added';
/** The change value the trade-off shows: breaking changes to the exported API. */
export const apiBreakingIndicator = 'api/breaking-changes';

/**
 * One `api/breaking-change` per export a change breaks, `high` on a release candidate so it blocks
 * there, else `medium`; and one `api/added` per file with new exports.
 */
export function apiFindings(api: ApiOutcome | undefined, candidate: boolean): Finding[] {
  if (api?.status !== 'measured') return [];
  const breaking = api.changes.filter(isBreaking);
  const added = api.changes.filter((change) => !isBreaking(change));
  return [...breaking.map((change) => breakingFinding(change, candidate)), ...addedFindings(added)];
}

/** How many breaking changes the API outcome has; null when it was not compared. */
export function breakingCount(api: ApiOutcome | undefined): number | null {
  return api?.status === 'measured' ? api.changes.filter(isBreaking).length : null;
}

function breakingFinding(change: ApiChange, candidate: boolean): Finding {
  const { path, name, line, detail } = change;
  return {
    ...{ check: 'api', kind: apiBreakingKind, severity: candidate ? 'high' : 'medium' },
    subject: `${path}#${name}`,
    message: `\`${path}:${line}\` \`${name}\` ${detail}`,
    evidence: { path, line },
    fingerprint: fingerprint(apiBreakingKind, path, name, change.kind),
  };
}

function addedFindings(added: readonly ApiChange[]): Finding[] {
  const paths = [...new Set(added.map((change) => change.path))];
  return paths.map((path) => {
    const names = added.filter((change) => change.path === path).map((change) => change.name);
    return {
      ...{ check: 'api', kind: apiAddedKind, severity: 'low', subject: path },
      message: `\`${path}\` exports ${names.map((name) => `\`${name}\``).join(', ')}`,
      evidence: { path },
      fingerprint: fingerprint(apiAddedKind, path),
    };
  });
}
