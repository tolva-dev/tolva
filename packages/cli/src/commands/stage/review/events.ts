import type { EventDraft, ReviewOutcome } from '@tolva/core';

interface ReviewScope {
  repo: string;
  pull: number;
  head: string;
}

/** One `agent/report` per reviewer outcome, with its usage for the cost report and its full reports. */
export function agentReportEvents(scope: ReviewScope, outcomes: ReviewOutcome[]): EventDraft[] {
  return outcomes.map(({ reviewer, status, usage, error, reason, reports = [] }) => {
    const why = error ?? reason;
    return {
      repo: scope.repo,
      subject: { kind: 'pull', number: scope.pull },
      version: scope.head,
      kind: 'agent/report',
      payload: {
        stage: 'review',
        agent: reviewer,
        outcome: status,
        ...(why !== undefined && { reason: why }),
        ...(usage && { usage }),
        ...(reports.length > 0 && { reports }),
      },
    };
  });
}
