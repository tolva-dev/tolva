import { stopReason, type TaskOutcome } from '@tolva/agents';
import { renderReport } from '@tolva/core';
import { planFlaw, type PlanBounds } from './plan-checks.ts';
import type { PlanItem } from './plan-summary.ts';
import type { SpecDraft } from './spec-draft.ts';

/** A usable plan, rendered, or why there is none. */
export type PlanVerdict =
  { ok: true; items: PlanItem[] } | { ok: false; outcome: 'failed' | 'skipped'; reason: string };

/**
 * Pure: the rendered plan of a `plan-spec` call, kept only when it holds together against the
 * spec and its bounds. A runner failure fails; a blocked or declined report, or a plan that does
 * not hold, skips.
 */
export function planVerdict(
  outcome: TaskOutcome<'plan-spec'>,
  spec: SpecDraft,
  bounds: PlanBounds,
): PlanVerdict {
  if (!outcome.ok) return { ok: false, outcome: 'failed', reason: outcome.reason };
  const { report } = outcome;
  if (report.status === 'blocked' || report.status === 'declined')
    return { ok: false, outcome: 'skipped', reason: `${report.status}: ${stopReason(report)}` };
  const { items } = renderReport(report).result;
  const flaw = planFlaw(items, spec, bounds);
  return flaw ? { ok: false, outcome: 'skipped', reason: flaw } : { ok: true, items };
}
