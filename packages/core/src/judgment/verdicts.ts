import type { Severity } from '@tolva/plugin';

export type FindingEffect = 'reject' | 'block' | 'decide' | 'inform';
export type Verdict = 'pass' | 'needs-decision' | 'pending' | 'fail' | 'reject';

/** One observation of a check, normalized so every check speaks the same language. */
export interface Finding {
  check: string;
  kind: string;
  severity: Severity;
  subject: string;
  message: string;
  evidence?: { path?: string; line?: number; url?: string };
  /** Stable across heads, so overrides and reports can refer to it. */
  fingerprint: string;
  /** `model` findings without evidence can at most ask for a decision. */
  source?: 'check' | 'model';
}

type OneOrMany<T> = T | readonly T[];

export interface EffectRule {
  match: {
    check?: OneOrMany<string>;
    kind?: OneOrMany<string>;
    severity?: OneOrMany<Severity>;
    subject?: OneOrMany<string>;
    origin?: OneOrMany<string>;
    area?: OneOrMany<string>;
  };
  effect: FindingEffect;
}

/**
 * A lowering the trade-off justified: a finding it matches gets `effect` (one step lower when
 * omitted) if that is lower than the rule's, and says why. It never raises an effect.
 */
export interface EffectOffset {
  match: EffectRule['match'];
  effect?: FindingEffect;
  because: string;
}

/** What a rule may match besides the finding itself. */
export interface VerdictContext {
  origin: string;
  areas: readonly string[];
}

/** A person's decision for one head: accept findings (all, or one fingerprint) or reject the head. */
export interface Override {
  head: string;
  action: 'accept' | 'reject';
  fingerprint?: string;
  by: string;
  /** When the person gave it. */
  at?: string;
  reason?: string;
}

export interface Judged extends Finding {
  effect: FindingEffect;
  /** Why the effect differs from the rule's, such as an override or missing evidence. */
  because?: string;
}

export interface Judgment {
  verdict: Verdict;
  findings: Judged[];
}

/** The defaults from docs/design/interfaces/verdicts.md; repository rules come first. */
export const defaultEffects: readonly EffectRule[] = [
  { match: { kind: 'ci/failed' }, effect: 'block' },
  { match: { kind: 'features/claim-broken' }, effect: 'block' },
  { match: { kind: 'features/evidence-lost' }, effect: 'block' },
  { match: { kind: 'runtime/smoke-failed', severity: 'high' }, effect: 'block' },
  {
    match: { kind: 'runtime/behavior-changed', origin: ['improve', 'dependency'] },
    effect: 'decide',
  },
  { match: { kind: 'features/change-needs-owner' }, effect: 'decide' },
  { match: { kind: 'indicators/breach' }, effect: 'block' },
  { match: { kind: 'coverage/patch-below' }, effect: 'block' },
  { match: { kind: 'transition/over-budget' }, effect: 'decide' },
  { match: { kind: 'transition/ignores-added' }, effect: 'decide' },
  { match: { kind: 'tradeoff/requirement-unmet' }, effect: 'decide' },
  { match: { kind: 'tradeoff/no-effect', origin: 'improve' }, effect: 'reject' },
  { match: { kind: 'tradeoff/no-effect' }, effect: 'decide' },
  { match: { kind: 'release/approval' }, effect: 'decide' },
  { match: { kind: 'release/pack-failed' }, effect: 'block' },
  { match: { kind: 'release/tag-missing' }, effect: 'decide' },
  { match: { kind: 'bench/regression' }, effect: 'decide' },
  { match: { kind: 'api/breaking-change', severity: 'high' }, effect: 'block' },
  { match: { kind: 'api/breaking-change' }, effect: 'decide' },
  { match: { kind: 'review/finding', severity: 'high' }, effect: 'decide' },
  { match: { kind: 'review/disputed', severity: 'high' }, effect: 'decide' },
  { match: { kind: 'review/unavailable' }, effect: 'decide' },
];

export function effectOf(
  finding: Finding,
  rules: readonly EffectRule[],
  context: VerdictContext,
): FindingEffect {
  const rule = [...rules, ...defaultEffects].find((each) => matches(each, finding, context));
  return rule?.effect ?? 'inform';
}

/**
 * Gives every finding its effect (rules, then the evidence cap, then overrides for this head) and
 * derives the verdict: any reject closes the change, any block fails, any decide needs a decision,
 * running checks keep it pending.
 */
export function judge(
  findings: readonly Finding[],
  options: {
    rules?: readonly EffectRule[];
    context: VerdictContext;
    head: string;
    overrides?: readonly Override[];
    offsets?: readonly EffectOffset[];
    pending?: boolean;
  },
): Judgment {
  const overrides = (options.overrides ?? []).filter((override) => override.head === options.head);
  const offsets = options.offsets ?? [];
  const judged = findings.map((finding) => {
    const ruled = capped(finding, effectOf(finding, options.rules ?? [], options.context));
    return withOverrides(offset(ruled, offsets, options.context), overrides);
  });
  const rejected = overrides.some((override) => override.action === 'reject');
  const verdict = verdictOf(
    judged.map((finding) => finding.effect),
    rejected,
    options.pending,
  );
  return { verdict, findings: judged };
}

function verdictOf(effects: FindingEffect[], rejected: boolean, pending?: boolean): Verdict {
  if (effects.includes('reject')) return 'reject';
  if (rejected || effects.includes('block')) return 'fail';
  if (effects.includes('decide')) return 'needs-decision';
  return pending ? 'pending' : 'pass';
}

function capped(finding: Finding, effect: FindingEffect): Judged {
  const evidenced = Boolean(finding.evidence?.path ?? finding.evidence?.url);
  if (ranks[effect] >= ranks.block && finding.source === 'model' && !evidenced)
    return { ...finding, effect: 'decide', because: `no evidence to ${effect} on` };
  return { ...finding, effect };
}

const ranks: Record<FindingEffect, number> = { inform: 0, decide: 1, block: 2, reject: 3 };
/** A reject is never offset: a change that does not do what it claims has nothing to trade. */
const lower: Record<FindingEffect, FindingEffect> = {
  reject: 'reject',
  block: 'decide',
  decide: 'inform',
  inform: 'inform',
};

function offset(
  finding: Judged,
  offsets: readonly EffectOffset[],
  context: VerdictContext,
): Judged {
  const found = offsets.find((each) => matches(each, finding, context));
  const effect = found && (found.effect ?? lower[finding.effect]);
  if (!found || !effect || finding.effect === 'reject' || ranks[effect] >= ranks[finding.effect])
    return finding;
  return { ...finding, effect, because: `${finding.effect} → ${effect} by ${found.because}` };
}

const acceptedPrefix = 'accepted by ';

/** Whether a person's `/tolva accept` is what lowered the finding to `inform`. */
export function isAccepted(finding: Judged): boolean {
  return finding.because?.startsWith(acceptedPrefix) === true;
}

function withOverrides(finding: Judged, overrides: readonly Override[]): Judged {
  if (finding.effect === 'inform') return finding;
  const accepted = overrides.find(
    (override) =>
      override.action === 'accept' &&
      (override.fingerprint === undefined || override.fingerprint === finding.fingerprint),
  );
  return accepted
    ? { ...finding, effect: 'inform', because: `${acceptedPrefix}${accepted.by}` }
    : finding;
}

function matches(
  rule: Pick<EffectRule, 'match'>,
  finding: Finding,
  context: VerdictContext,
): boolean {
  const { check, kind, severity, subject, origin, area } = rule.match;
  return (
    within(check, finding.check) &&
    within(kind, finding.kind) &&
    within(severity, finding.severity) &&
    within(subject, finding.subject) &&
    within(origin, context.origin) &&
    (area === undefined || context.areas.some((each) => within(area, each)))
  );
}

function within<T>(expected: OneOrMany<T> | undefined, actual: T): boolean {
  if (expected === undefined) return true;
  return Array.isArray(expected) ? expected.includes(actual) : expected === actual;
}
