import type { AgentKind, AgentReport, EditOutcome } from '@tolva/agents';

/** Any edit call's outcome, whatever its kind and checked value. */
export type AnyEdit = EditOutcome<AgentKind, unknown>;

/** The last report of an edit call: its final word on status, changes, and intents. */
export function finalReport(edit: AnyEdit): AgentReport | undefined {
  return edit.rounds.at(-1)?.report;
}
