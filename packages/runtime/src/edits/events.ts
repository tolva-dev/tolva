import type { AgentKind, EditRound } from '@tolva/agents';
import {
  agentTaskEvents,
  screenIntents,
  type AgentScope,
  type EventDraft,
  type IntentRules,
} from '@tolva/core';
import { editCalls, type AnyEdit } from './outcome.ts';

export interface EditScope extends AgentScope {
  rules: IntentRules;
}

type ReportPayload = Extract<EventDraft, { kind: 'agent/report' }>['payload'];

/**
 * One `agent/task` per call, then one `agent/report` per reply with the checks that followed and
 * the intents the rules dropped, and one for a runner failure; each names its task.
 */
export function editEvents(scope: EditScope, edit: AnyEdit): EventDraft[] {
  const tasks = agentTaskEvents(scope, editCalls(edit));
  const replies = edit.rounds.map((round) => draft(scope, reportPayload(scope, round)));
  if (edit.status !== 'failed') return [...tasks, ...replies];
  const { agent, usage, model, billing } = edit.run;
  const failed = {
    ...{ stage: scope.stage, agent, outcome: 'failed' as const, reason: edit.detail },
    ...(model !== undefined && { model }),
    ...(billing !== undefined && { billing }),
  };
  return [...tasks, ...replies, draft(scope, { ...failed, tasks: [edit.task.id], usage })];
}

function reportPayload({ stage, rules }: EditScope, round: EditRound<AgentKind>): ReportPayload {
  const { task, report, checks, detail } = round;
  return {
    stage,
    agent: report.run.agent,
    outcome: 'ran',
    ...(detail !== undefined && { reason: detail }),
    ...(report.run.model !== undefined && { model: report.run.model }),
    usage: report.run.usage,
    ...(report.run.billing !== undefined && { billing: report.run.billing }),
    tasks: [task.id],
    reports: [report],
    dropped: screenIntents(report.task.kind, report.intents, rules).dropped,
    checks,
  };
}

function draft({ repo, subject, version }: AgentScope, payload: ReportPayload): EventDraft {
  return { repo, subject, version, kind: 'agent/report', payload };
}
