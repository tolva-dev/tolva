import type { Agent, AgentReport } from '@tolva/agents';
import {
  mergeFindings,
  renderReport,
  type ModelFinding,
  type ReviewOutcome,
  type Spent,
} from '@tolva/core';
import { refuteByPanel, reportersOf, type PanelRefutation } from './panel-refute.ts';
import {
  askedOf,
  callsOf,
  candidateLists,
  namesOf,
  plus,
  reportsOf,
  spentOf,
  sumUsage,
  unavailable,
  usagesOf,
  type PanelReviewed,
} from './panel-reviews.ts';
import { askReviewer, type ReviewInput } from './review.ts';
import type { ReviewKind } from './review-task.ts';
import { usageOf } from './usage.ts';

export interface PanelInput extends Omit<ReviewInput, 'reviewer' | 'refuter'> {
  /** Two or more agents; each reviews, then refutes the findings it did not report. */
  panel: Agent[];
  /** Why spending `cost` more today would exceed the budget, or undefined while it fits. */
  budget?: ((cost: Spent) => string | undefined) | undefined;
}

/** The combined outcome, and every review and refutation behind it, for the run log. */
export interface PanelReview {
  outcome: ReviewOutcome;
  panel: Agent[];
  reviews: PanelReviewed[];
  refutations: PanelRefutation[];
  skipped?: { attempts: number; reason: string } | undefined;
}

type Judged = Awaited<ReturnType<typeof refuteByPanel>>;

/**
 * A panel review: every member reviews (the first always, the others while the budget has room),
 * their findings are merged, and the members refute what they did not report. A finding counts
 * only when the panel confirms it; a split panel makes it disputed, which asks a person.
 */
export async function runPanelReview(input: PanelInput): Promise<PanelReview> {
  const reviews = await reviewFrom(input, []);
  const base = { panel: input.panel, reviews };
  if (!askedOf(reviews).some(({ asked }) => asked.ok))
    return { ...base, outcome: unavailable(reviews), refutations: [] };
  const lists = candidateLists(reviews, input.panel.length);
  const reported = reportersOf(mergeFindings(lists), lists);
  const spent = spentOf(usagesOf(reviews));
  const judged = await refuteByPanel(reported, {
    ...input,
    allows: (cost) => input.budget?.(plus(spent, cost)),
  });
  const findings = reported.map((each) => each.finding);
  return { ...base, outcome: combined(input, reviews, findings, judged), ...judged };
}

async function reviewFrom(input: PanelInput, done: PanelReviewed[]): Promise<PanelReviewed[]> {
  const member = done.length;
  if (member >= input.panel.length) return done;
  const stop =
    member > 0 ? input.budget?.(plus(spentOf(usagesOf(done)), nextReview(done))) : undefined;
  if (stop)
    return [
      ...done,
      ...input.panel.slice(member).map((_, i) => ({ member: member + i, skipped: stop })),
    ];
  const agent = input.panel[member] as Agent;
  const asked = await askReviewer({ ...input, reviewer: agent, refuter: agent });
  return reviewFrom(input, [...done, { member, asked }]);
}

function firstReport(reviews: PanelReviewed[]): AgentReport<ReviewKind> {
  const ran = askedOf(reviews).flatMap(({ asked }) => (asked.ok ? [asked.report] : []));
  return ran[0] as AgentReport<ReviewKind>;
}

/** Another review is expected to cost as much as the costliest one so far. */
function nextReview(done: PanelReviewed[]): Spent {
  return { calls: 1, costUsd: Math.max(0, ...usagesOf(done).map((usage) => usage.costUsd)) };
}

function combined(
  input: PanelInput,
  reviews: PanelReviewed[],
  findings: ModelFinding[],
  judged: Judged,
): ReviewOutcome {
  const reports = reportsOf(reviews);
  const first = renderReport(firstReport(reviews));
  const pick = (verdict: string) => findings.filter((_, i) => judged.verdicts[i] === verdict);
  const refutations = judged.refutations.map((each) => each.refutation);
  const disputed = pick('disputed');
  const refuters = [...new Set(judged.refutations.map((each) => each.member))];
  return {
    status: 'ran',
    reviewer: namesOf(
      input.panel,
      askedOf(reviews).map((each) => each.member),
    ),
    refuter: namesOf(input.panel, refuters),
    ...(first.summary && { summary: first.summary }),
    ...(first.result.risk && { risk: first.result.risk }),
    findings: [...(input.confirmed ?? []), ...pick('confirmed')],
    ...(disputed.length > 0 && { disputed }),
    refuted: pick('refuted').length,
    unverified: pick('unverified').length,
    usage: sumUsage([...usagesOf(reviews), usageOf(refutations.flatMap((each) => each.runs))]),
    reports: [...reports, ...refutations.flatMap((each) => each.report ?? [])],
    calls: [...callsOf(reviews), ...refutations.flatMap((each) => each.calls)],
  };
}
