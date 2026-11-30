import { stopReason, type AgentReport, type TaskOutcome } from '@tolva/agents';
import { renderReport } from '@tolva/core';

export type TriageResult = AgentReport<'triage-idea'>['result'];

/** A usable triage, or why there is none: the idea then stays untriaged for a later run. */
export type TriageVerdict =
  { ok: true; result: TriageResult } | { ok: false; outcome: 'failed' | 'skipped'; reason: string };

/**
 * Pure: the rendered result of a call, normalized so only its class's field is set. A runner
 * failure fails; a blocked or declined report, or a duplicate of an issue that is not another
 * open idea, is skipped.
 */
export function triageVerdict(
  outcome: TaskOutcome<'triage-idea'>,
  number: number,
  openIdeas: ReadonlySet<number>,
): TriageVerdict {
  if (!outcome.ok) return { ok: false, outcome: 'failed', reason: outcome.reason };
  const { report } = outcome;
  if (report.status === 'blocked' || report.status === 'declined')
    return { ok: false, outcome: 'skipped', reason: `${report.status}: ${stopReason(report)}` };
  const result = normalized(renderReport(report).result);
  const target = result.duplicateOf;
  if (result.classification === 'duplicate' && !validTarget(target, number, openIdeas))
    return { ok: false, outcome: 'skipped', reason: `duplicate of #${target}, not an open idea` };
  return { ok: true, result };
}

function normalized(result: TriageResult): TriageResult {
  const { classification } = result;
  return {
    ...result,
    duplicateOf: classification === 'duplicate' ? result.duplicateOf : null,
    reproduction: classification === 'bug' ? result.reproduction : null,
  };
}

function validTarget(target: number | null, number: number, openIdeas: ReadonlySet<number>) {
  return target !== null && target !== number && openIdeas.has(target);
}
