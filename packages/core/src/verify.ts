import { newSignals, type DiffReport } from './diff.ts';
import type { FeatureOutcome } from './feature-diff.ts';
import type { TransitionFinding } from './transition.ts';

export type CheckConclusion = 'success' | 'failure' | 'pending' | 'neutral' | 'skipped';
export type VerifyVerdict = 'pass' | 'fail' | 'pending';

export interface ExternalCheck {
  name: string;
  conclusion: CheckConclusion;
  url?: string;
}

export interface ModelFinding {
  path: string;
  line?: number;
  severity: 'low' | 'medium' | 'high';
  title: string;
  reasoning: string;
  reproduction?: string;
}

export interface RiskAssessment {
  level: 'low' | 'medium' | 'high';
  riskiest: { path: string; why: string }[];
}

export interface ReviewOutcome {
  status: 'ran' | 'error' | 'skipped';
  summary?: string;
  risk?: RiskAssessment;
  reviewer: string;
  refuter: string;
  findings: ModelFinding[];
  refuted: number;
  unverified?: number;
  usage?: ReviewUsage;
  error?: string;
  reason?: string;
}

export interface ReviewUsage {
  calls: number;
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
}

export interface PatchCoverageOutcome {
  status: 'pass' | 'fail' | 'unknown';
  percent: number | null;
  covered: number;
  total: number;
  threshold: number | null;
  uncovered: { path: string; lines: number[] }[];
}

export interface VerifyInput {
  quality: DiffReport;
  checks: ExternalCheck[];
  transition: TransitionFinding[];
  review?: ReviewOutcome;
  features?: FeatureOutcome;
  patchCoverage?: PatchCoverageOutcome;
  /** In CI the gate is one of the checks, so CI results are left to the checks themselves. */
  skipChecks?: boolean;
}

export interface VerifyOutcome {
  verdict: VerifyVerdict;
  ci: {
    status: 'pass' | 'fail' | 'pending' | 'skipped';
    failing: ExternalCheck[];
    pending: ExternalCheck[];
  };
  indicators: {
    status: 'pass' | 'fail';
    newSignals: number;
    breaches: { id: string; from: string | null; to: string }[];
  };
  transition: { status: 'pass' | 'fail'; findings: TransitionFinding[] };
  review?: ReviewOutcome & { verdict: 'pass' | 'fail' };
  features?: FeatureOutcome;
  patchCoverage?: PatchCoverageOutcome;
}

const blocking = new Set(['medium', 'high']);

export function decideVerify(input: VerifyInput): VerifyOutcome {
  const { quality, checks, transition, review, features, patchCoverage } = input;
  const failing = checks.filter((check) => check.conclusion === 'failure');
  const pending = checks.filter((check) => check.conclusion === 'pending');
  const ciStatus = input.skipChecks
    ? 'skipped'
    : failing.length > 0
      ? 'fail'
      : pending.length > 0
        ? 'pending'
        : 'pass';
  const ci = { status: ciStatus, failing, pending } as const;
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
  const reviewed = review && {
    ...review,
    verdict: review.findings.some((finding) => blocking.has(finding.severity))
      ? ('fail' as const)
      : ('pass' as const),
  };
  const failed = [
    ci.status,
    indicators.status,
    moves.status,
    reviewed?.verdict,
    features?.status,
    patchCoverage?.status,
  ].includes('fail');
  const verdict = failed ? 'fail' : ci.status === 'pending' ? 'pending' : 'pass';
  const optional = {
    ...(reviewed && { review: reviewed }),
    ...(features && { features }),
    ...(patchCoverage && { patchCoverage }),
  };
  return { verdict, ci, indicators, transition: moves, ...optional };
}
