import { callOf } from '@tolva/agents';
import { agentTaskEvents, type EventDraft } from '@tolva/core';
import type { Draft } from './draft.ts';

/**
 * The `agent/task` of a draft, then its `agent/report`: used (`ran`), stopped (`error`), or a
 * runner failure (`failed`).
 */
export function draftEvents(scope: { repo: string; base: string }, draft: Draft): EventDraft[] {
  const where = { repo: scope.repo, subject: { kind: 'repository' as const }, version: scope.base };
  const task = agentTaskEvents({ ...where, stage: 'init' }, [callOf(draft.outcome)]);
  return [...task, reportEvent(where, draft)];
}

type Where = Pick<EventDraft, 'repo' | 'subject' | 'version'>;

function reportEvent(where: Where, draft: Draft): EventDraft {
  const { outcome } = draft;
  const run = outcome.ok ? outcome.report.run : outcome.run;
  const reason = draft.error ?? draft.stopped;
  return {
    ...where,
    kind: 'agent/report',
    payload: {
      stage: 'init',
      agent: run.agent,
      outcome: draft.error ? 'failed' : draft.stopped ? 'error' : 'ran',
      ...(reason !== undefined && { reason }),
      usage: { calls: run.rounds, ...run.usage },
      tasks: [outcome.task.id],
      ...(outcome.ok && { reports: [outcome.report] }),
    },
  };
}
