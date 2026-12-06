import type { DiffReport } from '../signals/diff.ts';
import type { GainsOutcome } from './gains.ts';
import { named, round } from './tradeoff-offsets.ts';
import {
  defaultNormalizedOrigins,
  defaultNormalizedWorkTypes,
  sizeReference,
} from './tradeoff-normalize-policy.ts';
import { explainedScoring } from './tradeoff-gains.ts';
import type { TradeoffPolicy } from './tradeoff-policy.ts';

/** Whether size-like indicators were scored against the change's growth, and why. */
export interface SizeScoring {
  relative: boolean;
  reason: string;
  /** Head over base of `metrics/code-lines`, when relative. */
  growth?: number;
  /** The net had every delta been scored absolute, when relative. */
  absoluteNet?: number;
  /** For an untyped pull request: the added lines its measured gains explain, of those added. */
  explained?: { lines: number; of: number; gains: number };
}

/** A size-like delta scored against the change: the head it would have had at the base's density. */
export interface RelativeMove {
  expected: number;
  /** Head minus expected: the move beyond the change's growth, which is what is scored. */
  excess: number;
  /** The score the absolute delta would have had. */
  absolute: number;
}

export interface SizingContext {
  workType?: string | undefined;
  origin?: string | undefined;
  /** What the change measurably added: an untyped pull request's growth is explained by it. */
  gains?: GainsOutcome | undefined;
}

/**
 * Relative for work that adds capability, when the base and head both measured lines of code: by
 * the whole growth for a typed one, by the growth its measured gains explain for an untyped one.
 */
export function sizeScoring(
  policy: TradeoffPolicy,
  context: SizingContext,
  quality: DiffReport,
): SizeScoring {
  const intent = sizingIntent(policy, context);
  if (!intent.relative) return intent;
  const reference = quality.aspects
    .flatMap((aspect) => aspect.indicators)
    .find((indicator) => indicator.id === sizeReference);
  const growth = growthOf(reference?.base, reference?.value);
  if (growth === undefined || !reference?.base)
    return { relative: false, reason: `\`${sizeReference}\` was not measured on both revisions` };
  const proportional = !context.workType && context.gains?.status === 'measured';
  if (!proportional) return { ...intent, growth };
  const lines = { base: reference.base, head: reference.value };
  const untyped = untypedLabel(context.origin);
  return explainedScoring(untyped, lines, context.gains, policy.normalize?.linesPerGain);
}

/** Head over base of the size reference; none when either is missing or the base is empty. */
export function growthOf(
  base: number | null | undefined,
  head: number | null | undefined,
): number | undefined {
  if (base === null || base === undefined || head === null || head === undefined) return undefined;
  return base > 0 ? head / base : undefined;
}

/** The policy's size-like indicators, else those whose metric is `kind: size`. */
export function isSizeLike(indicator: { id: string; kind?: 'size' }, policy: TradeoffPolicy) {
  const listed = policy.normalize?.indicators;
  return listed ? listed.some((entry) => named(entry, indicator.id)) : indicator.kind === 'size';
}

/** The move of a size-like indicator beyond what growing at the base's density explains. */
export function relativeMove(base: number, head: number, growth: number) {
  const expected = round(base * growth);
  return { expected, excess: round(head - base * growth) };
}

function sizingIntent(policy: TradeoffPolicy, context: SizingContext): SizeScoring {
  const { workType, origin } = context;
  const types = policy.normalize?.workTypes ?? defaultNormalizedWorkTypes;
  const origins = policy.normalize?.origins ?? defaultNormalizedOrigins;
  if (workType)
    return types.includes(workType)
      ? { relative: true, reason: `work type \`${workType}\` adds capability` }
      : { relative: false, reason: `work type \`${workType}\` is not one that adds capability` };
  const untyped = untypedLabel(origin);
  const unmeasured = context.gains?.status === 'measured' ? '' : ': its gains were not measured';
  return origin && origins.includes(origin)
    ? { relative: true, reason: `${untyped} is taken to add capability${unmeasured}` }
    : { relative: false, reason: `${untyped} is not taken to add capability` };
}

const untypedLabel = (origin: string | undefined) =>
  `an untyped ${origin ?? 'unknown'} pull request`;
