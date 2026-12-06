import { callOf, type AgentKind, type AgentReport, type EditOutcome } from '@tolva/agents';
import {
  renderReport,
  screenIntents,
  type AgentCall,
  type IntentRules,
  type ScreenedIntents,
} from '@tolva/core';

/** Any edit call's outcome, whatever its kind and checked value. */
export type AnyEdit = EditOutcome<AgentKind, unknown>;

/** The last report of an edit call: its final word on status, changes, and intents. */
export function finalReport(edit: AnyEdit): AgentReport | undefined {
  return edit.rounds.at(-1)?.report;
}

/** The final report as people may read it, every model-written field rendered. */
export function shownReport(edit: AnyEdit): AgentReport | undefined {
  const report = finalReport(edit);
  return report && renderReport(report);
}

/** The final report's intents, rendered and screened by the repository's rules. */
export function screenedIntents(edit: AnyEdit, rules: IntentRules): ScreenedIntents {
  const report = shownReport(edit);
  return report
    ? screenIntents(report.task.kind, report.intents, rules)
    : { perform: [], record: [], dropped: [] };
}

/** Every call of the edit, each with the checks that followed it, a runner failure last. */
export function editCalls(edit: AnyEdit): AgentCall[] {
  const replies = edit.rounds.map(({ task, report, checks }) =>
    callOf({ ok: true, task, report }, checks),
  );
  if (edit.status !== 'failed') return replies;
  const failure = { ok: false as const, task: edit.task, reason: edit.detail, run: edit.run };
  return [...replies, callOf(failure)];
}
