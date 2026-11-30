import { runTask, type Agent, type AgentReport, type AgentRun } from '@tolva/agents';
import type { ModelFinding, ReviewOutcome } from '@tolva/core';
import { refute, type Refutation } from './refute.ts';
import {
  modelFinding,
  reviewTask,
  stoppedReason,
  type ReviewKind,
  type ReviewTaskInput,
} from './review-task.ts';
import { usageOf } from './usage.ts';

const maxFindings = 10;

export interface ReviewInput extends ReviewTaskInput {
  reviewer: Agent;
  refuter: Agent;
  cwd: string;
  /** Findings established deterministically; they need no refutation. */
  confirmed?: ModelFinding[];
}

/**
 * Runs the review task and refutes its findings. A runner failure, or a reviewer that reports
 * itself blocked or declined, leaves the review unavailable with the reason; a partial review
 * keeps what it found.
 */
export async function runReview(input: ReviewInput): Promise<ReviewOutcome> {
  const outcome = await runTask(input.reviewer, reviewTask(input), { cwd: input.cwd });
  if (!outcome.ok) return unavailable(input, outcome.reason, [outcome.run], []);
  const { report } = outcome;
  if (report.status === 'blocked' || report.status === 'declined')
    return unavailable(input, stoppedReason(report), [report.run], [report]);
  return reviewed(input, report);
}

function unavailable(
  { reviewer, refuter }: ReviewInput,
  error: string,
  runs: AgentRun[],
  reports: AgentReport[],
): ReviewOutcome {
  const names = { reviewer: reviewer.name, refuter: refuter.name };
  const usage = usageOf(runs);
  return { status: 'error', ...names, findings: [], refuted: 0, usage, reports, error };
}

async function reviewed(
  input: ReviewInput,
  report: AgentReport<ReviewKind>,
): Promise<ReviewOutcome> {
  const candidates = report.result.findings.slice(0, maxFindings).map(modelFinding);
  const checked = await Promise.all(candidates.map((finding) => refute(finding, input)));
  const { summary, result } = report;
  return {
    status: 'ran',
    reviewer: input.reviewer.name,
    refuter: input.refuter.name,
    ...(summary && { summary }),
    ...(result.risk && { risk: result.risk }),
    ...('upstream' in result && { upstreamReview: result.upstream }),
    findings: [...(input.confirmed ?? []), ...candidates.filter((_, i) => isConfirmed(checked[i]))],
    ...counts(checked),
    usage: usageOf([report.run, ...checked.flatMap((check) => check.runs)]),
    reports: [report, ...checked.flatMap((check) => check.report ?? [])],
  };
}

function isConfirmed(check: Refutation | undefined): boolean {
  return check?.verdict === 'confirmed';
}

function counts(checked: Refutation[]) {
  const count = (verdict: Refutation['verdict']) =>
    checked.filter((check) => check.verdict === verdict).length;
  return { refuted: count('refuted'), unverified: count('unverified') };
}
