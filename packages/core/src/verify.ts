import { newSignals, type DiffReport } from './diff.ts';
import type { TransitionFinding } from './transition.ts';

export type CheckConclusion = 'success' | 'failure' | 'pending' | 'neutral' | 'skipped';
export type VerifyVerdict = 'pass' | 'fail' | 'pending';

export interface ExternalCheck {
  name: string;
  conclusion: CheckConclusion;
  url?: string;
}

export interface VerifyInput {
  quality: DiffReport;
  checks: ExternalCheck[];
  transition: TransitionFinding[];
}

export interface VerifyOutcome {
  verdict: VerifyVerdict;
  ci: { status: 'pass' | 'fail' | 'pending'; failing: ExternalCheck[]; pending: ExternalCheck[] };
  indicators: {
    status: 'pass' | 'fail';
    newSignals: number;
    breaches: { id: string; from: string | null; to: string }[];
  };
  transition: { status: 'pass' | 'fail'; findings: TransitionFinding[] };
}

export function decideVerify({ quality, checks, transition }: VerifyInput): VerifyOutcome {
  const failing = checks.filter((check) => check.conclusion === 'failure');
  const pending = checks.filter((check) => check.conclusion === 'pending');
  const ci = {
    status: failing.length > 0 ? 'fail' : pending.length > 0 ? 'pending' : 'pass',
    failing,
    pending,
  } as const;
  const breaches = quality.aspects
    .flatMap((aspect) => aspect.indicators)
    .filter((indicator) => indicator.status === 'breach' && indicator.baseStatus !== 'breach')
    .map((indicator) => ({ id: indicator.id, from: indicator.baseStatus, to: indicator.status }));
  const introduced = newSignals(quality).length;
  const indicators = {
    status: introduced > 0 || breaches.length > 0 ? 'fail' : 'pass',
    newSignals: introduced,
    breaches,
  } as const;
  const moves = { status: transition.length > 0 ? 'fail' : 'pass', findings: transition } as const;
  const failed = [ci.status, indicators.status, moves.status].includes('fail');
  const verdict = failed ? 'fail' : ci.status === 'pending' ? 'pending' : 'pass';
  return { verdict, ci, indicators, transition: moves };
}
