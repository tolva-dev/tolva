import { withDiscussion } from '@tolva/core';
import type { SpecDraft } from './spec-draft.ts';
import { runningSummary } from './summary.ts';
import { specRevision } from './verdict.ts';

export const draft: SpecDraft = {
  goal: 'Export orders.\n\nAs CSV first.',
  scope: 'The orders list.',
  nonGoals: 'Imports.',
  acceptanceClaims: [
    { feature: 'order-export', claim: 'exports CSV' },
    { feature: 'order-cancel', claim: 'cancels' },
    { feature: 'order-cancel', claim: 'emails the owner' },
    { feature: 'order-export', claim: 'exports CSV' },
  ],
};

/** An approved idea's body: the running summary tolva wrote for `spec`, then the person's text. */
export function approvedBody(spec: SpecDraft = draft): string {
  const revision = specRevision(spec) ?? '';
  const result = { summary: '', questions: [], specDraft: spec, decisionsRecorded: [] };
  const summary = runningSummary(2, ['CSV first'], result, revision);
  return withDiscussion('Export orders.', { round: 2, spec: revision }, summary);
}
