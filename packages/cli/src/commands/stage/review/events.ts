import type { AgentReport } from '@tolva/agents';
import {
  agentTaskEvents,
  screenIntents,
  taskIds,
  type EventDraft,
  type IntentRules,
  type ReviewOutcome,
} from '@tolva/core';

export interface ReviewScope {
  repo: string;
  pull: number;
  head: string;
}

/**
 * Per reviewer outcome, one `agent/task` per call it made, then one `agent/report` with its usage
 * for the cost report, its full reports, and the intents dropped. The review posts nothing from
 * intents; the ones kept are recorded in the reports.
 */
export function agentReportEvents(
  scope: ReviewScope,
  outcomes: ReviewOutcome[],
  rules: IntentRules,
): EventDraft[] {
  const where = {
    repo: scope.repo,
    subject: { kind: 'pull' as const, number: scope.pull },
    version: scope.head,
  };
  return outcomes.flatMap((outcome) => [
    ...agentTaskEvents({ ...where, stage: 'review' }, outcome.calls ?? []),
    { ...where, kind: 'agent/report' as const, payload: reportPayload(outcome, rules) },
  ]);
}

function reportPayload(outcome: ReviewOutcome, rules: IntentRules) {
  const { reviewer, status, usage, error, reason, reports = [], calls = [] } = outcome;
  const why = error ?? reason;
  const model = reports.find((report) => report.run.model !== undefined)?.run.model;
  const billing = reports.findLast((report) => report.run.billing !== undefined)?.run.billing;
  const dropped = reports.flatMap((report) => droppedIntents(report, rules));
  return {
    stage: 'review',
    agent: reviewer,
    outcome: status,
    ...(why !== undefined && { reason: why }),
    ...(model !== undefined && { model }),
    ...(usage && { usage }),
    ...(billing !== undefined && { billing }),
    ...(calls.length > 0 && { tasks: taskIds(calls) }),
    ...(reports.length > 0 && { reports }),
    ...(dropped.length > 0 && { dropped }),
  };
}

function droppedIntents(report: AgentReport, rules: IntentRules) {
  return screenIntents(report.task.kind, report.intents, rules).dropped;
}
