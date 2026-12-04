import { bumpsBreaking } from '../release/version.ts';
import { fingerprint } from '../signals/fingerprint.ts';
import { isBreaking, type ApiChange } from './api-diff.ts';
import type { ReleaseCheck } from './release-findings.ts';
import type { Finding } from './verdicts.ts';

/** The exported API of the head against the base (the last release tag for a release candidate). */
export interface ApiOutcome {
  status: 'measured' | 'skipped';
  changes: ApiChange[];
  /** Files the engine could not read or parse at the base or the head: not compared, not judged. */
  unmeasured?: string[];
  /** Why the API was not compared, such as a missing engine. */
  reason?: string;
}

export const apiBreakingKind = 'api/breaking-change';
export const apiInternalKind = 'api/internal-change';
export const apiAddedKind = 'api/added';
/** The change value the trade-off shows: breaking changes to the public API. */
export const apiBreakingIndicator = 'api/breaking-changes';

/**
 * One `api/breaking-change` per public export a change breaks, `high` (so it blocks) on a release
 * candidate whose version does not already make a breaking bump, else `medium`; one
 * `api/internal-change` per breaking change outside the public API; and one `api/added` per file
 * with new public exports.
 */
export function apiFindings(api: ApiOutcome | undefined, release?: ReleaseCheck): Finding[] {
  if (api?.status !== 'measured') return [];
  const blocks = release !== undefined && !bumpsBreaking(release.version, release.since);
  return [
    ...publicBreaking(api).map((change) => breakingFinding(change, blocks)),
    ...api.changes.filter((c) => isBreaking(c) && !c.public).map(internalFinding),
    ...addedFindings(api.changes.filter((c) => !isBreaking(c) && c.public)),
  ];
}

/** How many breaking changes to the public API the outcome has; null when it was not compared. */
export function breakingCount(api: ApiOutcome | undefined): number | null {
  return api?.status === 'measured' ? publicBreaking(api).length : null;
}

function publicBreaking(api: ApiOutcome): ApiChange[] {
  return api.changes.filter((change) => isBreaking(change) && change.public);
}

function breakingFinding(change: ApiChange, blocks: boolean): Finding {
  return changeFinding(change, apiBreakingKind, blocks ? 'high' : 'medium');
}

function internalFinding(change: ApiChange): Finding {
  return changeFinding(change, apiInternalKind, 'low');
}

function changeFinding(change: ApiChange, kind: string, severity: Finding['severity']): Finding {
  const { path, name, line, detail } = change;
  return {
    ...{ check: 'api', kind, severity, subject: `${path}#${name}` },
    message: `\`${path}:${line}\` \`${name}\` ${detail}`,
    evidence: { path, line },
    fingerprint: fingerprint(kind, path, name, change.kind),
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
