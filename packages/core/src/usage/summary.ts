import type { RunEvent } from '../events/run-event.ts';
import type { BillingMode } from './billing.ts';
import { usageRecords, type UsageRecord, type UsageTotals } from './records.ts';

/** What usage is grouped by. */
export const usageDimensions = ['day', 'repo', 'stage', 'recipe', 'subject', 'model'] as const;

export type UsageDimension = (typeof usageDimensions)[number];

/** The usage of one group: a day, repository, stage, recipe, subject, or model. */
export interface UsageRow extends UsageTotals {
  key: string;
}

/** Improve's metered model cost against the improvements that merged in the same window. */
export interface ImprovementCost {
  merged: number;
  costUsd: number;
  /** Null while nothing merged. */
  perMerged: number | null;
}

export interface UsageSummary {
  totals: UsageTotals;
  /** The totals of the metered calls, priced in USD, and of the subscription ones, paid flat. */
  billing: Record<BillingMode, UsageTotals>;
  /** Days oldest first; every other dimension by cost, then calls, highest first. */
  groups: Record<UsageDimension, UsageRow[]>;
  improvements: ImprovementCost;
}

const zero: UsageTotals = {
  calls: 0,
  inputTokens: 0,
  outputTokens: 0,
  cacheReadTokens: 0,
  cacheWriteTokens: 0,
  costUsd: 0,
};

/** Pure: usage since `since`, in total and per group, and the cost of each merged improvement. */
export function usageSummary(events: readonly RunEvent[], since: string): UsageSummary {
  const records = usageRecords(events).filter((record) => record.at >= since);
  const groups = Object.fromEntries(
    usageDimensions.map((dimension) => [dimension, groupBy(records, dimension)]),
  ) as Record<UsageDimension, UsageRow[]>;
  const billing = {
    metered: sumOf(records.filter((record) => record.billing === 'metered')),
    subscription: sumOf(records.filter((record) => record.billing === 'subscription')),
  };
  const improvements = improvementCost(events, records, since);
  return { totals: sumOf(records), billing, groups, improvements };
}

const keyOf: Record<UsageDimension, (record: UsageRecord) => string> = {
  day: (record) => record.at.slice(0, 10),
  repo: (record) => record.repo,
  stage: (record) => record.stage,
  recipe: (record) => record.recipe,
  subject: (record) => `${record.repo} ${record.subject}`,
  model: (record) => record.model,
};

function groupBy(records: readonly UsageRecord[], dimension: UsageDimension): UsageRow[] {
  const keys = [...new Set(records.map(keyOf[dimension]))];
  const rows = keys.map((key) => ({
    key,
    ...sumOf(records.filter((record) => keyOf[dimension](record) === key)),
  }));
  return dimension === 'day'
    ? rows.toSorted((a, b) => a.key.localeCompare(b.key))
    : rows.toSorted((a, b) => b.costUsd - a.costUsd || b.calls - a.calls);
}

function sumOf(records: readonly UsageTotals[]): UsageTotals {
  return records.reduce(
    (total, record) => ({
      calls: total.calls + record.calls,
      inputTokens: total.inputTokens + record.inputTokens,
      outputTokens: total.outputTokens + record.outputTokens,
      cacheReadTokens: total.cacheReadTokens + record.cacheReadTokens,
      cacheWriteTokens: total.cacheWriteTokens + record.cacheWriteTokens,
      costUsd: total.costUsd + record.costUsd,
    }),
    zero,
  );
}

function improvementCost(
  events: readonly RunEvent[],
  records: readonly UsageRecord[],
  since: string,
): ImprovementCost {
  const merged = events.filter(
    (event) =>
      event.kind === 'pull/outcome' &&
      event.payload.outcome === 'merged' &&
      event.payload.origin === 'improve' &&
      event.payload.at >= since,
  ).length;
  const costUsd = sumOf(records.filter((record) => record.stage === 'improve')).costUsd;
  return { merged, costUsd, perMerged: merged === 0 ? null : costUsd / merged };
}
