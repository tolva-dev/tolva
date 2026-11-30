import { callOf, type TaskOutcome } from '@tolva/agents';
import { agentTaskEvents, type EventDraft } from '@tolva/core';

/** A drafting call: its outcome, and why nothing from it was used when nothing was. */
export interface DraftCall {
  outcome: TaskOutcome;
  error?: string;
  stopped?: string;
}

interface DraftScope {
  repo: string;
  base: string;
  /** The stage the run log files the call under; `init` when left out. */
  stage?: string;
}

/**
 * The `agent/task` of a draft, then its `agent/report`: used (`ran`), stopped (`error`), or a
 * runner failure (`failed`).
 */
export function draftEvents(scope: DraftScope, draft: DraftCall): EventDraft[] {
  const where = { repo: scope.repo, subject: { kind: 'repository' as const }, version: scope.base };
  const stage = scope.stage ?? 'init';
  const task = agentTaskEvents({ ...where, stage }, [callOf(draft.outcome)]);
  return [...task, reportEvent(where, stage, draft)];
}

type Where = Pick<EventDraft, 'repo' | 'subject' | 'version'>;

function reportEvent(where: Where, stage: string, draft: DraftCall): EventDraft {
  const { outcome } = draft;
  const run = outcome.ok ? outcome.report.run : outcome.run;
  const reason = draft.error ?? draft.stopped;
  return {
    ...where,
    kind: 'agent/report',
    payload: {
      stage,
      agent: run.agent,
      outcome: draft.error ? 'failed' : draft.stopped ? 'error' : 'ran',
      ...(reason !== undefined && { reason }),
      usage: { calls: run.rounds, ...run.usage },
      tasks: [outcome.task.id],
      ...(outcome.ok && { reports: [outcome.report] }),
    },
  };
}
