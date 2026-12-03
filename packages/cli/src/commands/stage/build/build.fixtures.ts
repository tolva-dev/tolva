import { readDiscussion, withDiscussion } from '@tolva/core';
import { planRevision, withPlan, type PlanItem } from './plan-summary.ts';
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

/** A plan of the spec above: two pull requests, the second after the first. */
export const items: PlanItem[] = [
  {
    key: 'csv-writer',
    title: 'Add a CSV writer',
    body: 'Write rows in src/csv.ts.\n\nTest it with  a fixture.',
    featureClaims: [{ feature: 'order-export', claim: 'exports CSV' }],
    dependsOn: [],
    workType: 'feature-slice',
    diffBudget: 200,
  },
  {
    key: 'cancel-mail',
    title: 'Email the owner on cancel',
    body: '',
    featureClaims: [
      { feature: 'order-cancel', claim: 'cancels' },
      { feature: 'order-cancel', claim: 'emails the owner' },
    ],
    dependsOn: ['csv-writer'],
    workType: 'feature-slice',
    diffBudget: 300,
  },
];

/** A goal idea's body once `plan` is recorded in its running summary. */
export function plannedBody(plan: PlanItem[] = items): string {
  const body = approvedBody();
  const { mark, summary } = readDiscussion(body);
  const recorded = { round: mark?.round ?? 0, spec: mark?.spec ?? '', plan: planRevision(plan) };
  return withDiscussion(body, recorded, withPlan(summary, plan));
}

/** A plan item as plans recorded it before items had a work type and a diff budget. */
export function untyped({ key, title, body, featureClaims, dependsOn }: PlanItem): PlanItem {
  return { key, title, body, featureClaims, dependsOn };
}
