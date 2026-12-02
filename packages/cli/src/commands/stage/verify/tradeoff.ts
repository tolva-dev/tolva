import type {
  Aspect,
  PatchCoverageOutcome,
  TradeoffInput,
  TradeoffPolicy,
  Weight,
} from '@tolva/core';
import type { ChangeSummary } from './change-summary.ts';

export interface TradeoffSources {
  policy: TradeoffPolicy | undefined;
  weights: Partial<Record<Aspect, Weight>>;
  workType: string | undefined;
  summary: ChangeSummary;
  patch: PatchCoverageOutcome | undefined;
}

/** The trade-off's inputs: the base branch's policy and weights, the work type, the change's values. */
export function tradeoffInput(sources: TradeoffSources): TradeoffInput {
  const { policy = {}, weights, workType, summary, patch } = sources;
  return { policy, weights, workType, change: [productLines(summary), patchCoverage(patch)] };
}

function productLines({ files, budget }: ChangeSummary) {
  const counted = files.filter((file) => file.counted);
  const value = counted.reduce((sum, file) => sum + file.added + file.removed, 0);
  return { id: 'change/product-lines', unit: 'lines', value, limit: budget };
}

function patchCoverage(patch: PatchCoverageOutcome | undefined) {
  const value = patch?.percent ?? null;
  return { id: 'change/patch-coverage', unit: '%', value, limit: patch?.threshold ?? null };
}
