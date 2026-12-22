import { callOf, type AgentKind, type TaskOutcome } from '@tolva/agents';
import { agentTaskEvents, screenIntents, type EventDraft, type IntentRules } from '@tolva/core';

/** Where one judgment call ran: its repository, issue (or pull request), version, and stage. */
export interface JudgmentWhere {
  repo: string;
  number: number;
  /** What `number` names; an issue when left out. */
  subject?: 'issue' | 'pull';
  /** The default branch commit the call judged at. */
  version: string;
  stage: string;
}

/** A usable call, or why not: `failed` for a runner failure, `skipped` for an unusable report. */
export type JudgmentVerdict =
  { ok: true } | { ok: false; outcome: 'failed' | 'skipped'; reason: string };

/**
 * The call's `agent/task`, then its `agent/report` with the report, its usage, and every intent
 * it proposed screened: a kind that allows none has each dropped with why.
 */
export function judgmentEvents<K extends AgentKind>(
  where: JudgmentWhere,
  outcome: TaskOutcome<K>,
  verdict: JudgmentVerdict,
  rules: IntentRules,
): EventDraft[] {
  const scope = {
    repo: where.repo,
    subject: { kind: where.subject ?? ('issue' as const), number: where.number },
    version: where.version,
  };
  const tasks = agentTaskEvents({ ...scope, stage: where.stage }, [callOf(outcome)]);
  const payload = reportPayload(where.stage, outcome, verdict, rules);
  return [...tasks, { ...scope, kind: 'agent/report', payload }];
}

function reportPayload<K extends AgentKind>(
  stage: string,
  outcome: TaskOutcome<K>,
  verdict: JudgmentVerdict,
  rules: IntentRules,
) {
  const run = outcome.ok ? outcome.report.run : outcome.run;
  const kind = outcome.task.kind;
  const dropped = outcome.ok ? screenIntents(kind, outcome.report.intents, rules).dropped : [];
  return {
    stage,
    agent: run.agent,
    outcome: reportOutcome(verdict),
    ...(!verdict.ok && { reason: verdict.reason }),
    ...callUsage(outcome),
    ...(dropped.length > 0 && { dropped }),
  };
}

/** What a call's `agent/report` carries of its run: its model, usage, billing, task, and report. */
export function callUsage<K extends AgentKind>(outcome: TaskOutcome<K>) {
  const run = outcome.ok ? outcome.report.run : outcome.run;
  return {
    ...(run.model !== undefined && { model: run.model }),
    usage: { calls: run.rounds, ...run.usage },
    ...(run.billing !== undefined && { billing: run.billing }),
    tasks: [outcome.task.id],
    ...(outcome.ok && { reports: [outcome.report] }),
  };
}

function reportOutcome(verdict: JudgmentVerdict): 'ran' | 'failed' | 'error' {
  if (verdict.ok) return 'ran';
  return verdict.outcome === 'failed' ? 'failed' : 'error';
}
