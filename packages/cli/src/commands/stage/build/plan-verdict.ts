import { stopReason, type TaskOutcome } from '@tolva/agents';
import { renderReport } from '@tolva/core';
import type { PlanItem } from './plan-summary.ts';
import type { SpecDraft } from './spec-draft.ts';

/** A usable plan, rendered, or why there is none. */
export type PlanVerdict =
  { ok: true; items: PlanItem[] } | { ok: false; outcome: 'failed' | 'skipped'; reason: string };

/**
 * Pure: the rendered plan of a `plan-spec` call, kept only when it holds together against the
 * spec. A runner failure fails; a blocked or declined report, or a plan that does not hold, skips.
 */
export function planVerdict(outcome: TaskOutcome<'plan-spec'>, spec: SpecDraft): PlanVerdict {
  if (!outcome.ok) return { ok: false, outcome: 'failed', reason: outcome.reason };
  const { report } = outcome;
  if (report.status === 'blocked' || report.status === 'declined')
    return { ok: false, outcome: 'skipped', reason: `${report.status}: ${stopReason(report)}` };
  const { items } = renderReport(report).result;
  const flaw = planFlaw(items, spec);
  return flaw ? { ok: false, outcome: 'skipped', reason: flaw } : { ok: true, items };
}

/** Pure: why a plan does not hold together, or undefined when it does. */
export function planFlaw(items: readonly PlanItem[], spec: SpecDraft): string | undefined {
  const keys = items.map((item) => item.key);
  const twice = keys.find((key, index) => keys.indexOf(key) !== index);
  if (twice) return `the plan names \`${twice}\` twice`;
  const early = items.find((item, index) =>
    item.dependsOn.some((key) => !keys.slice(0, index).includes(key)),
  );
  if (early) return `\`${early.key}\` depends on an item that does not come before it`;
  const claims = new Set(spec.acceptanceClaims.map(claimText));
  const stray = items
    .flatMap((item) => item.featureClaims)
    .find((each) => !claims.has(claimText(each)));
  if (stray) return `\`${stray.feature}\` claim "${stray.claim}" is not in the approved spec`;
  return undefined;
}

function claimText({ feature, claim }: { feature: string; claim: string }): string {
  return `${feature}\u0000${claim}`;
}
