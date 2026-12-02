import type { Aspect } from '../model/aspect.ts';
import type { Weight } from '../model/indicator.ts';
import type { DiffReport } from '../signals/diff.ts';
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
import { judge, type Finding, type Judged, type Judgment } from './verdicts.ts';

export type { ChangeValue, TradeoffDelta } from './tradeoff-deltas.ts';
export type { NetClass, OffsetOutcome } from './tradeoff-offsets.ts';
export * from './tradeoff-policy.ts';

export interface TradeoffInput {
  /** `verify.tradeoff` of the base branch's config. */
  policy: TradeoffPolicy;
  /** The aspect weights of the base branch's purpose. */
  weights: Partial<Record<Aspect, Weight>>;
  workType?: string | undefined;
  /** Values of the change itself: product lines against the budget, patch coverage. */
  change: ChangeValue[];
}

export interface TradeoffOutcome {
  net: number;
  class: NetClass;
  band: number;
  deltas: TradeoffDelta[];
  change: ChangeValue[];
  offsets: OffsetOutcome[];
  /** Findings an offset lowered, with the effect they got. */
  lowered: { fingerprint: string; kind: string; effect: Judged['effect']; because: string }[];
  /** Neutral, and trade-off findings still ask for a decision or block: the owner weighs it. */
  decision?: { findings: string[] };
}

type JudgeOptions = Parameters<typeof judge>[1];

/** The verdict with the trade-off's offsets applied, and the trade-off it rests on. */
export function judgeTradeoff(
  findings: readonly Finding[],
  options: JudgeOptions,
  quality: DiffReport,
  input: TradeoffInput,
): { judgment: Judgment; tradeoff: TradeoffOutcome } {
  const { policy } = input;
  const deltas = tradeoffDeltas(quality, input.weights, policy);
  const { net, netClass, band } = netOf(deltas, policy);
  const offsets = evaluateOffsets(policy, { deltas, net: netClass, workType: input.workType });
  const withOffsets = { ...options, offsets: effectOffsets(offsets, findings, policy, deltas) };
  const unanswered = judge(findings, { ...withOffsets, overrides: [] }).findings;
  const open = openFindings(unanswered, policy, deltas);
  const decision = netClass === 'neutral' && open.length > 0 && { decision: { findings: open } };
  return {
    judgment: judge(findings, withOffsets),
    tradeoff: {
      ...{ net, class: netClass, band, deltas, change: input.change, offsets },
      lowered: unanswered.flatMap(loweredOf),
      ...decision,
    },
  };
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
