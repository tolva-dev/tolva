import type { CaseResult } from '../model/claim-cases.ts';
import { fingerprint } from '../signals/fingerprint.ts';
import type { Finding } from './verdicts.ts';

/** One smoke check run on the head, and on the base when it failed on the head. */
export interface SmokeResult {
  name: string;
  run: string;
  head: CaseResult;
  base?: CaseResult;
}

export interface SmokeOutcome {
  status: 'ran' | 'skipped';
  /** Why the smoke checks did not run, shown in the report instead of skipping silently. */
  reason?: string;
  checks: SmokeResult[];
}

/** Where smoke checks are declared, on the base branch. */
export const smokeConfigPath = '.tolva/config.yml';

/**
 * A smoke check failing on the head: `high` when it passed on the base (the change broke it),
 * `low` when the base already failed it.
 */
export function smokeFindings(smoke: SmokeOutcome | undefined): Finding[] {
  return (smoke?.checks ?? []).filter((check) => check.head.status === 'fail').map(smokeFinding);
}

/** The head fails a check the base passed. */
export function isSmokeRegression(check: SmokeResult): boolean {
  return check.head.status === 'fail' && check.base?.status !== 'fail';
}

function smokeFinding(check: SmokeResult): Finding {
  const regression = isSmokeRegression(check);
  const since = regression ? '' : ', as on the base';
  return {
    check: 'runtime',
    kind: 'runtime/smoke-failed',
    severity: regression ? 'high' : 'low',
    subject: check.name,
    message: `Smoke check \`${check.name}\` fails${since} (\`${check.run}\` ${check.head.reason ?? 'failed'})`,
    evidence: { path: smokeConfigPath },
    fingerprint: fingerprint('runtime/smoke-failed', check.name),
  };
}
