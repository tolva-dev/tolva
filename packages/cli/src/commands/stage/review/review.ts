import { callOf, runTask, type Agent, type AgentReport, type AgentRun } from '@tolva/agents';
import { renderReport, type AgentCall, type ModelFinding, type ReviewOutcome } from '@tolva/core';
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
  /** The most calls the review may make (`budget.calls` of its work type), the review's own first. */
  maxCalls?: number | undefined;
}

/**
 * Runs the review task and refutes its findings. A runner failure, or a reviewer that reports
 * itself blocked or declined, leaves the review unavailable with the reason; a partial review
 * keeps what it found. What people read comes from the rendered report; `reports` keep it as it
 * came, for the run log.
 */
export async function runReview(input: ReviewInput): Promise<ReviewOutcome> {
  const asked = await askReviewer(input);
  return asked.ok ? reviewed(input, asked.report, asked.call) : asked.outcome;
}

/** The reviewer's report, or the outcome of a review that is unavailable. */
export type Asked =
  | { ok: true; report: AgentReport<ReviewKind>; call: AgentCall }
  | { ok: false; outcome: ReviewOutcome };

/** Runs the review task alone, without refuting what it found. */
export async function askReviewer(input: ReviewInput): Promise<Asked> {
  const outcome = await runTask(input.reviewer, reviewTask(input), { cwd: input.cwd });
  const call = callOf(outcome);
  if (!outcome.ok) {
    const failed = unavailable(input, outcome.reason, [outcome.run], { call, reports: [] });
    return { ok: false, outcome: failed };
  }
  const { report } = outcome;
  if (report.status === 'blocked' || report.status === 'declined') {
    const reason = stoppedReason(renderReport(report));
    return {
      ok: false,
      outcome: unavailable(input, reason, [report.run], { call, reports: [report] }),
    };
  }
  return { ok: true, report, call };
}

/** The findings of a report the refuter checks, at most ten. */
export function candidatesOf(report: AgentReport<ReviewKind>): ModelFinding[] {
  return renderReport(report).result.findings.slice(0, maxFindings).map(modelFinding);
}

function unavailable(
  { reviewer, refuter }: ReviewInput,
  error: string,
  runs: AgentRun[],
  { call, reports }: { call: AgentCall; reports: AgentReport[] },
): ReviewOutcome {
  const names = { reviewer: reviewer.name, refuter: refuter.name };
  const usage = usageOf(runs);
  const calls = [call];
  return { status: 'error', ...names, findings: [], refuted: 0, usage, reports, calls, error };
}

async function reviewed(
  input: ReviewInput,
  report: AgentReport<ReviewKind>,
  call: AgentCall,
): Promise<ReviewOutcome> {
  const { summary, result } = renderReport(report);
  const candidates = candidatesOf(report);
  const room = refutable(input.maxCalls);
  const checked = await Promise.all(
    candidates.map((finding, index) => (index < room ? refute(finding, input) : overBudget)),
  );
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
    calls: [call, ...checked.flatMap((check) => check.calls)],
  };
}

/** Pure: how many findings the refuter may check within the calls left after the review's own. */
export function refutable(maxCalls: number | undefined): number {
  return maxCalls === undefined ? Number.POSITIVE_INFINITY : Math.max(0, maxCalls - 1);
}

/** A finding the work's call budget leaves no refutation for: unverified, so it does not count. */
const overBudget: Refutation = { verdict: 'unverified', runs: [], calls: [] };

function isConfirmed(check: Refutation | undefined): boolean {
  return check?.verdict === 'confirmed';
}

function counts(checked: Refutation[]) {
  const count = (verdict: Refutation['verdict']) =>
    checked.filter((check) => check.verdict === verdict).length;
  return { refuted: count('refuted'), unverified: count('unverified') };
}
