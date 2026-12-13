import {
  apiBreakingIndicator,
  breakingCount,
  type ApiOutcome,
  type Aspect,
  type ClaimedFix,
  type GainsOutcome,
  type PatchCoverageOutcome,
  type TradeoffInput,
  type TradeoffPolicy,
  type Weight,
} from '@tolva/core';
import type { ChangeSummary } from './change-summary.ts';

export interface TradeoffSources {
  policy: TradeoffPolicy | undefined;
  weights: Partial<Record<Aspect, Weight>>;
  workType: string | undefined;
  /** The Improve rule the pull request's branch names. */
  rule: string | undefined;
  /** The signals an Improve pull request's marker says it fixes. */
  claimed?: ClaimedFix | undefined;
  summary: ChangeSummary;
  patch: PatchCoverageOutcome | undefined;
  /** The exported API against the base; the trade-off shows its breaking changes. */
  api?: ApiOutcome;
  /** Entry points, behavior tests, and claims the change adds or removes. */
  gains?: GainsOutcome;
}

/** The trade-off's inputs: the base branch's policy and weights, the work type, the change's values. */
export function tradeoffInput(sources: TradeoffSources): TradeoffInput {
  const { policy = {}, weights, workType, rule, claimed, summary, patch, api, gains } = sources;
  const change = [productLines(summary), patchCoverage(patch), apiBreaking(api)];
  return {
    ...{ policy, weights, workType, change },
    ...(rule && { rule }),
    ...(claimed && { claimed }),
    ...(gains && { gains }),
  };
}

function productLines({ files, budget }: ChangeSummary) {
  const counted = files.filter((file) => file.counted);
  const value = counted.reduce((sum, file) => sum + file.added + file.removed, 0);
  return { id: 'change/product-lines', unit: 'lines', value, limit: budget };
}

function apiBreaking(api: ApiOutcome | undefined) {
  return { id: apiBreakingIndicator, unit: 'changes', value: breakingCount(api), limit: null };
}

function patchCoverage(patch: PatchCoverageOutcome | undefined) {
  const value = patch?.percent ?? null;
  return { id: 'change/patch-coverage', unit: '%', value, limit: patch?.threshold ?? null };
}
