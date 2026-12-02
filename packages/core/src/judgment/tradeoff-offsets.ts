import type { TradeoffDelta } from './tradeoff-deltas.ts';
import { builtInNever, type OffsetRule, type TradeoffPolicy } from './tradeoff-policy.ts';
import type { EffectOffset, Finding } from './verdicts.ts';

export type NetClass = 'improved' | 'neutral' | 'worse';

/** One offsetting rule of the policy and whether this change meets it, with why. */
export interface OffsetOutcome {
  rule: number;
  finding: string[];
  effect?: 'decide' | 'inform';
  applied: boolean;
  reason: string;
}

export interface OffsetContext {
  deltas: readonly TradeoffDelta[];
  net: NetClass;
  workType?: string | undefined;
}

/** Every offsetting rule against the deltas, the net class, and the work type. */
export function evaluateOffsets(policy: TradeoffPolicy, context: OffsetContext): OffsetOutcome[] {
  const never = neverList(policy);
  const blocker = context.deltas.find((delta) => (delta.score ?? 0) < 0 && isNever(never, delta));
  return (policy.offsets ?? []).map((rule, index) => {
    const reason = blocker
      ? { applied: false, reason: `\`${blocker.id}\` got worse and is never offset` }
      : meets(rule, context);
    const effect = rule.effect && { effect: rule.effect };
    return { rule: index + 1, finding: listOf(rule.finding), ...effect, ...reason };
  });
}

/** Lowerings for the judge: each applied rule for the findings it names that may be offset. */
export function effectOffsets(
  outcomes: readonly OffsetOutcome[],
  findings: readonly Finding[],
  policy: TradeoffPolicy,
  deltas: readonly TradeoffDelta[],
): EffectOffset[] {
  const offsettable = findings.filter((finding) => mayOffset(finding, policy, deltas));
  return outcomes
    .filter((outcome) => outcome.applied)
    .flatMap((outcome) =>
      offsettable
        .filter((finding) => outcome.finding.includes(finding.kind))
        .map((finding) => ({
          match: { kind: finding.kind, subject: finding.subject },
          ...(outcome.effect && { effect: outcome.effect }),
          because: `trade-off offset ${outcome.rule}: ${outcome.reason}`,
        })),
    );
}

/** A finding no `never` entry names by its check, kind, subject, or the subject's aspect. */
export function mayOffset(
  finding: Finding,
  policy: TradeoffPolicy,
  deltas: readonly TradeoffDelta[],
): boolean {
  const aspect = deltas.find((delta) => delta.id === finding.subject)?.aspect;
  const names = [finding.check, finding.kind, finding.subject, ...(aspect ? [aspect] : [])];
  return !neverList(policy).some((entry) => names.some((name) => named(entry, name)));
}

function meets(rule: OffsetRule, { deltas, net, workType }: OffsetContext) {
  const types = rule.workType && listOf(rule.workType);
  if (types && !(workType && types.includes(workType)))
    return { applied: false, reason: `only for ${types.join(', ')}` };
  const least = rule.when?.net ?? 'neutral';
  if (net === 'worse' || (least === 'improved' && net !== 'improved'))
    return { applied: false, reason: `the net is ${net}` };
  return improvedEnough(rule, deltas, net);
}

function improvedEnough(rule: OffsetRule, deltas: readonly TradeoffDelta[], net: NetClass) {
  const listed = rule.when?.improved && listOf(rule.when.improved);
  if (!listed) return { applied: true, reason: `the net is ${net}` };
  const min = rule.when?.min ?? 1;
  const best = deltas.find((delta) => listed.includes(delta.id) && (delta.normalized ?? 0) >= min);
  return best
    ? {
        applied: true,
        reason: `\`${best.id}\` improved by ${round(best.normalized ?? 0)}× its scale (min ${min})`,
      }
    : { applied: false, reason: `none of ${listed.join(', ')} improved by ${min}× its scale` };
}

function neverList(policy: TradeoffPolicy): string[] {
  return [...builtInNever, ...(policy.never ?? [])];
}

function isNever(never: readonly string[], delta: TradeoffDelta): boolean {
  return never.some((entry) => named(entry, delta.id) || entry === delta.aspect);
}

/** `entry` names `name` itself or the group it belongs to (`coverage` names `coverage/lines`). */
export function named(entry: string, name: string): boolean {
  return name === entry || name.startsWith(`${entry}/`);
}

export function listOf(value: string | readonly string[]): string[] {
  return typeof value === 'string' ? [value] : [...value];
}

export function round(value: number): number {
  return Math.round(value * 100) / 100;
}
