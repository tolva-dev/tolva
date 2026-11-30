import { stopReason, type AgentReport, type TaskOutcome } from '@tolva/agents';
import { renderReport, revisionOf } from '@tolva/core';

export type RoundResult = AgentReport<'build-round'>['result'];

/** A usable round, with its rendered result and spec revision, or why there is none. */
export type RoundVerdict =
  | { ok: true; result: RoundResult; spec?: string }
  | { ok: false; outcome: 'failed' | 'skipped'; reason: string };

/**
 * Pure: the rendered result of a call: model text is shaped for its field before anything shows
 * it. A runner failure fails; a blocked or declined report is skipped and the idea waits.
 */
export function roundVerdict(outcome: TaskOutcome<'build-round'>): RoundVerdict {
  if (!outcome.ok) return { ok: false, outcome: 'failed', reason: outcome.reason };
  const { report } = outcome;
  if (report.status === 'blocked' || report.status === 'declined')
    return { ok: false, outcome: 'skipped', reason: `${report.status}: ${stopReason(report)}` };
  const result = renderReport(report).result;
  const spec = specRevision(result.specDraft);
  return { ok: true, result, ...(spec && { spec }) };
}

/** Pure: the digest that names a spec draft, which `/tolva approve` is bound to. */
export function specRevision(draft: RoundResult['specDraft']): string | undefined {
  return draft === null ? undefined : revisionOf(JSON.stringify(draft)).slice(0, 12);
}
