import type { AgentKind, EditRound } from '@tolva/agents';
import { screenIntents, type EventDraft, type Subject } from '@tolva/core';
import type { AnyEdit } from './outcome.ts';

export interface EditScope {
  repo: string;
  subject: Subject;
  version: string | null;
  stage: string;
}

type ReportPayload = Extract<EventDraft, { kind: 'agent/report' }>['payload'];

/** One `agent/report` per reply with the checks that followed, and one for a runner failure. */
export function editEvents(scope: EditScope, edit: AnyEdit): EventDraft[] {
  const replies = edit.rounds.map((round) => draft(scope, reportPayload(scope.stage, round)));
  if (edit.status !== 'failed') return replies;
  const { agent, usage } = edit.run;
  const failed = { stage: scope.stage, agent, outcome: 'failed' as const, reason: edit.detail };
  return [...replies, draft(scope, { ...failed, usage })];
}

function reportPayload(stage: string, round: EditRound<AgentKind>): ReportPayload {
  const { report, checks, detail } = round;
  const { kept, dropped } = screenIntents(report.task.kind, report.intents);
  return {
    stage,
    agent: report.run.agent,
    outcome: 'ran',
    ...(detail !== undefined && { reason: detail }),
    usage: report.run.usage,
    task: report.task,
    status: report.status,
    summary: report.summary,
    blockers: report.blockers,
    intents: kept,
    dropped,
    checks,
  };
}

function draft({ repo, subject, version }: EditScope, payload: ReportPayload): EventDraft {
  return { repo, subject, version, kind: 'agent/report', payload };
}
