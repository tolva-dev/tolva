import type { ReviewOutcome } from '@tolva/plugin';
import { newSignals, type DiffReport } from '../signals/diff.ts';
import type { FeatureOutcome } from '../model/feature-diff.ts';
import type { ApiOutcome } from './api-findings.ts';
import type { DifferentialOutcome } from './differential-findings.ts';
import type { ReleaseCheck } from './release-findings.ts';
import type { RuntimeOutcome } from './runtime-findings.ts';
import type { SmokeOutcome } from './smoke-findings.ts';
import type { TransitionFinding } from './transition.ts';
import { judgeTradeoff, type TradeoffInput, type TradeoffOutcome } from './tradeoff.ts';
import {
  judge,
  type EffectRule,
  type Judged,
  type Override,
  type Verdict,
  type VerdictContext,
} from './verdicts.ts';
import { verifyFindings } from './verify-findings.ts';

export type {
  CheckedFinding,
  ModelFinding,
  ReviewOutcome,
  ReviewUsage,
  RiskAssessment,
  UpstreamSummary,
} from '@tolva/plugin';

export type CheckConclusion = 'success' | 'failure' | 'pending' | 'neutral' | 'skipped';
export type VerifyVerdict = Verdict;

export interface ExternalCheck {
  name: string;
  conclusion: CheckConclusion;
  url?: string;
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
  /** Claim cases from the base branch, run against the head. */
  runtime?: RuntimeOutcome;
  /** Smoke checks from the base branch's config, run against the head. */
  smoke?: SmokeOutcome;
  /** Differential checks from the base branch's config, run on base and head. */
  differential?: DifferentialOutcome;
  /** A release candidate's approval and package smoke, compared with the last release tag. */
  release?: ReleaseCheck;
  /** The exported API of the head against the base, or the last release tag for a candidate. */
  api?: ApiOutcome;
  /** The base branch's trade-off policy and weights; without it no trade-off is judged. */
  tradeoff?: TradeoffInput;
  /** In CI the gate is one of the checks, so CI results are left to the checks themselves. */
  skipChecks?: boolean;
  /** Effect rules from the default branch, what they may match, and overrides for this head. */
  verdicts?: {
    rules?: readonly EffectRule[];
    context: VerdictContext;
    head: string;
    overrides?: readonly Override[];
  };
}

export interface VerifyOutcome {
  verdict: VerifyVerdict;
  /** Every finding with the effect that decided the verdict. */
  findings: Judged[];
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
  runtime?: RuntimeOutcome;
  smoke?: SmokeOutcome;
  differential?: DifferentialOutcome;
  release?: ReleaseCheck;
  api?: ApiOutcome;
  tradeoff?: TradeoffOutcome;
}

const blocking = new Set(['medium', 'high']);

export function decideVerify(input: VerifyInput): VerifyOutcome {
  const { quality, checks, transition } = input;
  const ci = ciOf(checks, input.skipChecks);
  const indicators = indicatorsOf(quality);
  const moves = { status: transition.length > 0 ? 'fail' : 'pass', findings: transition } as const;
  const verdicts = input.verdicts ?? { context: { origin: 'human', areas: [] }, head: '' };
  const { judged, tradeoff } = judgeFindings(input, {
    ...verdicts,
    pending: ci.status === 'pending',
  });
  const verdict = judged.verdict;
  const optional = optionalOf(input, tradeoff);
  return { verdict, findings: judged.findings, ci, indicators, transition: moves, ...optional };
}

function ciOf(checks: ExternalCheck[], skipChecks: boolean | undefined): VerifyOutcome['ci'] {
  const failing = checks.filter((check) => check.conclusion === 'failure');
  const pending = checks.filter((check) => check.conclusion === 'pending');
  const status = skipChecks
    ? 'skipped'
    : failing.length > 0
      ? 'fail'
      : pending.length > 0
        ? 'pending'
        : 'pass';
  return { status, failing, pending };
}

function indicatorsOf(quality: DiffReport): VerifyOutcome['indicators'] {
  const breaches = quality.aspects
    .flatMap((aspect) => aspect.indicators)
    .filter((indicator) => indicator.status === 'breach' && indicator.baseStatus !== 'breach')
    .map((indicator) => ({ id: indicator.id, from: indicator.baseStatus, to: indicator.status }));
  const introduced = newSignals(quality).length;
  return {
    status: introduced > 0 || breaches.length > 0 ? 'fail' : 'pass',
    newSignals: introduced,
    breaches,
  };
}

function reviewedOf(review: ReviewOutcome | undefined): VerifyOutcome['review'] {
  return (
    review && {
      ...review,
      verdict: review.findings.some((finding) => blocking.has(finding.severity))
        ? ('fail' as const)
        : ('pass' as const),
    }
  );
}

/** The outcomes that only appear when their check ran. */
function optionalOf(input: VerifyInput, tradeoff: TradeoffOutcome | undefined) {
  const { features, patchCoverage, runtime, smoke, differential, release, api } = input;
  const reviewed = reviewedOf(input.review);
  return {
    ...(reviewed && { review: reviewed }),
    ...(features && { features }),
    ...(patchCoverage && { patchCoverage }),
    ...(runtime && { runtime }),
    ...(smoke && { smoke }),
    ...(differential && { differential }),
    ...(release && { release }),
    ...(api && { api }),
    ...(tradeoff && { tradeoff }),
  };
}

function judgeFindings(input: VerifyInput, options: Parameters<typeof judge>[1]) {
  const findings = verifyFindings(input);
  if (!input.tradeoff) return { judged: judge(findings, options) };
  const { judgment, tradeoff } = judgeTradeoff(findings, options, input.quality, input.tradeoff);
  return { judged: judgment, tradeoff };
}
