import { callOf, type TaskOutcome } from '@tolva/agents';
import { agentTaskEvents, screenIntents, type EventDraft, type IntentRules } from '@tolva/core';
import type { TriageVerdict } from './verdict.ts';

export interface TriageWhere {
  repo: string;
  number: number;
  /** The default branch commit the idea was judged at. */
  version: string;
}

/**
 * The call's `agent/task`, then its `agent/report` with the report, its usage, and every intent
 * it proposed screened: `triage-idea` allows none, so each is dropped with why.
 */
export function triageEvents(
  where: TriageWhere,
  outcome: TaskOutcome<'triage-idea'>,
  verdict: TriageVerdict,
  rules: IntentRules,
): EventDraft[] {
  const scope = {
    repo: where.repo,
    subject: { kind: 'issue' as const, number: where.number },
    version: where.version,
  };
  const tasks = agentTaskEvents({ ...scope, stage: 'triage' }, [callOf(outcome)]);
  return [...tasks, { ...scope, kind: 'agent/report', payload: payload(outcome, verdict, rules) }];
}

function payload(outcome: TaskOutcome<'triage-idea'>, verdict: TriageVerdict, rules: IntentRules) {
  const run = outcome.ok ? outcome.report.run : outcome.run;
  const dropped = outcome.ok
    ? screenIntents('triage-idea', outcome.report.intents, rules).dropped
    : [];
  return {
    stage: 'triage',
    agent: run.agent,
    outcome: reportOutcome(verdict),
    ...(!verdict.ok && { reason: verdict.reason }),
    usage: { calls: run.rounds, ...run.usage },
    tasks: [outcome.task.id],
    ...(outcome.ok && { reports: [outcome.report] }),
    ...(dropped.length > 0 && { dropped }),
  };
}

function reportOutcome(verdict: TriageVerdict): 'ran' | 'failed' | 'error' {
  if (verdict.ok) return 'ran';
  return verdict.outcome === 'failed' ? 'failed' : 'error';
}
