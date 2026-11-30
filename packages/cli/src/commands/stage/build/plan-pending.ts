import { featuresGoalLabel, plannedLabel } from '@tolva/core';
import type { ForgeView, Issue } from '@tolva/forge';
import { goalIdeas } from './ideas.ts';
import { plannedIssues } from './plan-issues.ts';
import { recordedPlan } from './plan-step.ts';
import type { PlanItem } from './plan-summary.ts';

/** A goal idea's recorded plan items that have no issue yet. */
export interface PendingPlan {
  idea: Issue;
  items: PlanItem[];
}

/** The plans `stage:build` recorded whose items are not all opened as issues yet. */
export async function pendingPlans(forge: ForgeView): Promise<PendingPlan[]> {
  const plans = goalIdeas(await forge.openIssues(featuresGoalLabel)).flatMap((idea) => {
    const items = recordedPlan(idea.body);
    return Array.isArray(items) ? [{ idea, items }] : [];
  });
  if (plans.length === 0) return [];
  const labeled = await forge.labeledIssues(plannedLabel);
  return plans
    .map(({ idea, items }) => {
      const opened = plannedIssues(idea.number, labeled);
      return { idea, items: items.filter((item) => !opened.has(item.key)) };
    })
    .filter((plan) => plan.items.length > 0);
}
