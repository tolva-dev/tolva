import type { CheckedFinding, ModelFinding, ReviewOutcome } from '@tolva/core';
import { refute, type RefuteInput, type Refutation } from '../refute.ts';
import { usageOf } from '../usage.ts';

const maxFindings = 10;

/** Drops external findings tolva's refuter disproves; findings it cannot check stay, as the reviewer reported them. */
export async function refuteExternal(
  outcome: ReviewOutcome,
  input: RefuteInput,
): Promise<ReviewOutcome> {
  if (outcome.status !== 'ran') return outcome;
  const candidates = outcome.findings.slice(0, maxFindings);
  const checked = await Promise.all(candidates.map((finding) => refute(finding, input)));
  const kept = candidates.filter((_, index) => checked[index]?.verdict !== 'refuted');
  const count = (verdict: string) => checked.filter((check) => check.verdict === verdict).length;
  return {
    ...outcome,
    refuter: input.refuter.name,
    findings: [...kept, ...outcome.findings.slice(maxFindings)],
    refuted: count('refuted'),
    unverified: count('unverified'),
    checked: candidates.map((finding, index) => checkedOf(finding, checked[index])),
    usage: usageOf(checked.flatMap((check) => check.runs)),
    reports: checked.flatMap((check) => check.report ?? []),
    calls: checked.flatMap((check) => check.calls),
  };
}

function checkedOf(finding: ModelFinding, check: Refutation | undefined): CheckedFinding {
  const verdict = check?.verdict ?? 'unverified';
  return { finding, verdict, ...(check && 'reason' in check && { reason: check.reason }) };
}
