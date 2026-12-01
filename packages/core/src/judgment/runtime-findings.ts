import type { CaseResult } from '../model/claim-cases.ts';
import { fingerprint } from '../signals/fingerprint.ts';
import type { Finding } from './verdicts.ts';

/** One claim case run on the head, and on the base for `goal` features. */
export interface ClaimCheck {
  feature: string;
  status: 'goal' | 'invariant';
  claim: string;
  run: string;
  /** The cases file on the base branch that declared it. */
  path: string;
  head: CaseResult;
  base?: CaseResult;
}

export interface RuntimeOutcome {
  status: 'ran' | 'skipped';
  /** Why runtime methods did not run, shown in the report instead of skipping silently. */
  reason?: string;
  claims: ClaimCheck[];
  /** Cases files that could not be read and cases naming no claim of their feature. */
  notes: string[];
}

/** Broken `invariant` claims and `goal` claims whose state the change moved, as findings. */
export function runtimeFindings(runtime: RuntimeOutcome | undefined): Finding[] {
  const claims = runtime?.claims ?? [];
  return [
    ...claims.filter(isBroken).map(brokenFinding),
    ...claims.filter(isProgress).map(progressFinding),
  ];
}

function isBroken(check: ClaimCheck): boolean {
  return check.status === 'invariant' && check.head.status === 'fail';
}

function isProgress(check: ClaimCheck): boolean {
  const { base, head } = check;
  const decided = base !== undefined && base.status !== 'error' && head.status !== 'error';
  return check.status === 'goal' && decided && base.status !== head.status;
}

function brokenFinding(check: ClaimCheck): Finding {
  return {
    check: 'features',
    kind: 'features/claim-broken',
    severity: 'high',
    subject: check.feature,
    message: `Claim of invariant \`${check.feature}\` fails: ${check.claim} (\`${check.run}\` ${check.head.reason ?? 'failed'})`,
    evidence: { path: check.path },
    ...(check.head.judgedBy && { source: 'model' as const }),
    fingerprint: fingerprint('features/claim-broken', check.feature, check.claim),
  };
}

function progressFinding(check: ClaimCheck): Finding {
  const moved = check.head.status === 'pass' ? 'now passes' : 'no longer passes';
  return {
    check: 'features',
    kind: 'features/claim-progress',
    severity: 'low',
    subject: check.feature,
    message: `Claim of goal \`${check.feature}\` ${moved}: ${check.claim}`,
    evidence: { path: check.path },
    fingerprint: fingerprint('features/claim-progress', check.feature, check.claim),
  };
}
