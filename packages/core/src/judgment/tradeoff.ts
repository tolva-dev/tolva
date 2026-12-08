import type { Aspect } from '../model/aspect.ts';
import type { Weight } from '../model/indicator.ts';
import type { DiffReport } from '../signals/diff.ts';
import type { GainsOutcome } from './gains.ts';
import { tradeoffDeltas, type ChangeValue, type TradeoffDelta } from './tradeoff-deltas.ts';
import {
  effectOffsets,
  evaluateOffsets,
  mayOffset,
  round,
  type NetClass,
  type OffsetOutcome,
} from './tradeoff-offsets.ts';
import { defaultNeutralBand, type TradeoffPolicy } from './tradeoff-policy.ts';
import {
  evaluateRequirements,
  requirementFindings,
  type RequirementOutcome,
} from './tradeoff-requirements.ts';
import { claimFindings, type ClaimedFix } from './tradeoff-claims.ts';
import { sizeScoring, type SizeScoring } from './tradeoff-sizing.ts';
import { judge, type Finding, type Judged, type Judgment } from './verdicts.ts';

export type { ChangeValue, TradeoffDelta } from './tradeoff-deltas.ts';
export type { NetClass, OffsetOutcome } from './tradeoff-offsets.ts';
export * from './tradeoff-policy.ts';
export * from './tradeoff-normalize-policy.ts';
export * from './tradeoff-requirement-policy.ts';
export type { RelativeMove, SizeScoring } from './tradeoff-sizing.ts';
export {
  noEffectKind,
  requirementKind,
  ruleSlug,
  type RequirementOutcome,
} from './tradeoff-requirements.ts';
export type { ClaimedFix } from './tradeoff-claims.ts';

export interface TradeoffInput {
  /** `verify.tradeoff` of the base branch's config. */
  policy: TradeoffPolicy;
  /** The aspect weights of the base branch's purpose. */
  weights: Partial<Record<Aspect, Weight>>;
  workType?: string | undefined;
  /** The Improve rule the pull request fixes, as its branch names it. */
  rule?: string | undefined;
  /** The signals an Improve pull request's marker says it fixes. */
  claimed?: ClaimedFix | undefined;
  /** Values of the change itself: product lines against the budget, patch coverage. */
  change: ChangeValue[];
  /** Entry points, behavior tests, and claims the change adds or removes. */
  gains?: GainsOutcome;
}

export interface TradeoffOutcome {
  net: number;
  class: NetClass;
  band: number;
  deltas: TradeoffDelta[];
  /** Whether size-like indicators were scored against the change's growth, and the absolute net. */
  sizing?: SizeScoring;
  change: ChangeValue[];
  /** Entry points, behavior tests, and claims the change adds or removes, beside the deltas. */
  gains?: GainsOutcome;
  offsets: OffsetOutcome[];
  /** The work type's requirements, each indicator met or not. */
  requirements: RequirementOutcome[];
  /** Findings an offset lowered, with the effect they got. */
  lowered: { fingerprint: string; kind: string; effect: Judged['effect']; because: string }[];
  /** Neutral, and trade-off findings still ask for a decision or block: the owner weighs it. */
  decision?: { findings: string[] };
  /** What a bounded `judge-tradeoff` call said of a neutral trade-off; evidence only. */
  intent?: IntentJudgment;
}

/** Whether the stated intent justifies a neutral trade-off; never changes a number or an effect. */
export interface IntentJudgment {
  justified: 'yes' | 'no' | 'unclear';
  reason: string;
  agent: string;
}

type JudgeOptions = Parameters<typeof judge>[1];

/** The verdict with the trade-off's offsets applied, and the trade-off it rests on. */
export function judgeTradeoff(
  checked: readonly Finding[],
  options: JudgeOptions,
  quality: DiffReport,
  input: TradeoffInput,
): { judgment: Judgment; tradeoff: TradeoffOutcome } {
  const { policy, workType, rule } = input;
  const { deltas, sizing } = scoredDeltas(quality, input, options.context.origin);
  const { net, netClass, band } = netOf(deltas, policy);
  const requirements = evaluateRequirements(policy.require, { deltas, workType, rule });
  const findings = [
    ...checked,
    ...requirementFindings(requirements),
    ...claimFindings(quality, input.claimed),
  ];
  const offsets = evaluateOffsets(policy, { deltas, net: netClass, workType: input.workType });
  const withOffsets = { ...options, offsets: effectOffsets(offsets, findings, policy, deltas) };
  const unanswered = judge(findings, { ...withOffsets, overrides: [] }).findings;
  const open = openFindings(unanswered, policy, deltas);
  const decision = netClass === 'neutral' && open.length > 0 && { decision: { findings: open } };
  return {
    judgment: judge(findings, withOffsets),
    tradeoff: {
      ...{ net, class: netClass, band, deltas, sizing, change: input.change, offsets },
      ...(input.gains && { gains: input.gains }),
      requirements,
      lowered: unanswered.flatMap(loweredOf),
      ...decision,
    },
  };
}

/** The deltas, size-like ones relative to the change for work that adds capability. */
function scoredDeltas(quality: DiffReport, input: TradeoffInput, origin: string) {
  const { policy, workType, gains } = input;
  const sizing = sizeScoring(policy, { workType, origin, gains }, quality);
  const deltas = tradeoffDeltas(quality, input.weights, policy, sizing.growth);
  if (!sizing.relative) return { deltas, sizing };
  const absolute = deltas.reduce(
    (sum, delta) => sum + (delta.relative?.absolute ?? delta.score ?? 0),
    0,
  );
  return { deltas, sizing: { ...sizing, absoluteNet: round(absolute) } };
}

function netOf(deltas: readonly TradeoffDelta[], policy: TradeoffPolicy) {
  const band = policy.neutral ?? defaultNeutralBand;
  const net = round(deltas.reduce((sum, delta) => sum + (delta.score ?? 0), 0));
  const netClass: NetClass = net >= band ? 'improved' : net <= -band ? 'worse' : 'neutral';
  return { net, netClass, band };
}

/** Trade-off findings no offset settled that still block or ask for a decision. */
function openFindings(
  judged: readonly Judged[],
  policy: TradeoffPolicy,
  deltas: readonly TradeoffDelta[],
): string[] {
  return judged
    .filter(
      (finding) => finding.effect !== 'inform' && tradeoffKinds(policy).includes(finding.kind),
    )
    .filter((finding) => mayOffset(finding, policy, deltas))
    .map((finding) => finding.fingerprint);
}

function loweredOf({ fingerprint, kind, effect, because }: Judged): TradeoffOutcome['lowered'] {
  return because?.includes(offsetMark) ? [{ fingerprint, kind, effect, because }] : [];
}

const offsetMark = 'trade-off offset';

/** Findings a trade-off can settle: the size and indicator kinds, and every kind an offset names. */
function tradeoffKinds(policy: TradeoffPolicy): string[] {
  const named = (policy.offsets ?? []).flatMap((rule) =>
    typeof rule.finding === 'string' ? [rule.finding] : rule.finding,
  );
  return ['transition/over-budget', 'indicators/breach', ...named];
}
