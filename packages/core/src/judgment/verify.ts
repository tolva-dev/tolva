import type { AgentReport } from '@tolva/plugin';
import type { AgentCall } from '../agents/task-record.ts';
import { newSignals, type DiffReport } from '../signals/diff.ts';
import type { FeatureOutcome } from '../model/feature-diff.ts';
import type { RuntimeOutcome } from './runtime-findings.ts';
import type { SmokeOutcome } from './smoke-findings.ts';
import type { TransitionFinding } from './transition.ts';
import {
  judge,
  type EffectRule,
  type Judged,
  type Override,
  type Verdict,
  type VerdictContext,
} from './verdicts.ts';
import { verifyFindings } from './verify-findings.ts';

export type CheckConclusion = 'success' | 'failure' | 'pending' | 'neutral' | 'skipped';
export type VerifyVerdict = Verdict;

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
  /** The exact replacement for `line`, posted as a GitHub suggestion. */
  suggestion?: string;
}

/** What a refuter said about one finding of another reviewer. */
export interface CheckedFinding {
  finding: ModelFinding;
  verdict: 'confirmed' | 'refuted' | 'unverified';
  reason?: string;
}

/** A dependency update as the dependency review saw it upstream. */
export interface UpstreamSummary {
  name: string;
  ecosystem: string;
  from: string;
  to: string;
  notes: string[];
  /** Places in this repository that reference the dependency. */
  references: number;
  diffLines: number;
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
  /** Each finding the refuter checked, when it checked another reviewer's findings. */
  checked?: CheckedFinding[];
  upstream?: UpstreamSummary[];
  /** The dependency reviewer's own reading of the upstream changes. */
  upstreamReview?: { changes: string; touchesUsage: boolean };
  /** Every agent report behind this outcome: the review itself, then each refutation. */
  reports?: AgentReport[];
  /** Every agent call behind this outcome, for the run log's `agent/task` events. */
  calls?: AgentCall[];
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
  /** Claim cases from the base branch, run against the head. */
  runtime?: RuntimeOutcome;
  /** Smoke checks from the base branch's config, run against the head. */
  smoke?: SmokeOutcome;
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
}

const blocking = new Set(['medium', 'high']);

export function decideVerify(input: VerifyInput): VerifyOutcome {
  const { quality, checks, transition, review, features, patchCoverage, runtime, smoke } = input;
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
  const verdicts = input.verdicts ?? { context: { origin: 'human', areas: [] }, head: '' };
  const judged = judge(verifyFindings(input), { ...verdicts, pending: ci.status === 'pending' });
  const verdict = judged.verdict;
  const optional = {
    ...(reviewed && { review: reviewed }),
    ...(features && { features }),
    ...(patchCoverage && { patchCoverage }),
    ...(runtime && { runtime }),
    ...(smoke && { smoke }),
  };
  return { verdict, findings: judged.findings, ci, indicators, transition: moves, ...optional };
}
