import type { EventDraft } from '@tolva/core';
import type { Draft } from './draft.ts';

/** The `agent/report` of a draft: used (`ran`), stopped (`error`), or a runner failure (`failed`). */
export function draftEvent(scope: { repo: string; base: string }, draft: Draft): EventDraft {
  const { outcome } = draft;
  const run = outcome.ok ? outcome.report.run : outcome.run;
  const reason = draft.error ?? draft.stopped;
  return {
    repo: scope.repo,
    subject: { kind: 'repository' },
    version: scope.base,
    kind: 'agent/report',
    payload: {
      stage: 'init',
      agent: run.agent,
      outcome: draft.error ? 'failed' : draft.stopped ? 'error' : 'ran',
      ...(reason !== undefined && { reason }),
      usage: { calls: run.rounds, ...run.usage },
      ...(outcome.ok && { reports: [outcome.report] }),
    },
  };
}
