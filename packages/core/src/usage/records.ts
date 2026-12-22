import { subjectText } from '../decisions/decisions.ts';
import type { RunEvent } from '../events/run-event.ts';
import { billingModeOf, meteredCostUsd, type BillingMode } from './billing.ts';

/**
 * What model calls used: calls, tokens (cache reads and writes are part of the input), and the
 * cost of the metered ones; a subscription call costs nothing per call.
 */
export interface UsageTotals {
  calls: number;
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
  costUsd: number;
}

/** One `agent/report`'s usage with everything it is grouped by. */
export interface UsageRecord extends UsageTotals {
  at: string;
  repo: string;
  /** As text: `pull/154`, `issue/9`, or `repository`. */
  subject: string;
  stage: string;
  /** The recipe the run's `work/classified` named, `none` for work no recipe ran. */
  recipe: string;
  agent: string;
  /** The model that answered, `unknown` when the runner did not say. */
  model: string;
  billing: BillingMode;
}

/** The event kinds a usage summary reads. */
export const usageKinds = ['agent/report', 'work/classified', 'pull/outcome'] as const;

type Report = Extract<RunEvent, { kind: 'agent/report' }>;

/** Pure: one record per `agent/report`, each with the recipe its run was classified to. */
export function usageRecords(events: readonly RunEvent[]): UsageRecord[] {
  const recipes = recipesByRun(events);
  return events.flatMap((event) =>
    event.kind === 'agent/report' ? [recordOf(event, recipes.get(event.run) ?? 'none')] : [],
  );
}

/** Counted as the budgets count: a report without usage stands for one call. */
export function totalsOf(usage: Report['payload']['usage']): UsageTotals {
  return {
    calls: usage?.calls ?? 1,
    inputTokens: usage?.inputTokens ?? 0,
    outputTokens: usage?.outputTokens ?? 0,
    cacheReadTokens: usage?.cacheReadTokens ?? 0,
    cacheWriteTokens: usage?.cacheWriteTokens ?? 0,
    costUsd: usage?.costUsd ?? 0,
  };
}

function recordOf(event: Report, recipe: string): UsageRecord {
  const { stage, agent, usage } = event.payload;
  return {
    ...{ at: event.at, repo: event.repo, subject: subjectText(event.subject) },
    ...{ stage, recipe, agent, model: modelOf(event.payload) },
    ...totalsOf(usage),
    costUsd: meteredCostUsd(event.payload),
    billing: billingModeOf(event.payload),
  };
}

function modelOf({ model, reports = [] }: Report['payload']): string {
  return model ?? reports.find((report) => report.run.model)?.run.model ?? 'unknown';
}

function recipesByRun(events: readonly RunEvent[]): Map<string, string> {
  return new Map(
    events.flatMap((event) =>
      event.kind === 'work/classified' ? [[event.run, event.payload.recipe] as const] : [],
    ),
  );
}
