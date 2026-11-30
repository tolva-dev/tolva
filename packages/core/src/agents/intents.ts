import { agentKinds, type AgentKind, type Intent, type IntentKind } from '@tolva/plugin';
import { intent as intentSchema } from './agent-report.ts';

/** What a report's intents come to: performed by the stage, recorded only, or dropped with why. */
export interface ScreenedIntents {
  perform: Intent[];
  record: Intent[];
  dropped: DroppedIntent[];
}

export interface DroppedIntent {
  /** The intent's kind, or `unknown` when it has none the contract names. */
  kind: string;
  reason: string;
}

/** How far tolva trusts an intent kind: write it, keep it in the run log only, or drop it. */
export type IntentTrust = 'perform' | 'record' | 'drop';
export type IntentPolicy = Record<IntentKind, IntentTrust>;

/** The most tolva grants: comments are posted, everything else is recorded until it is built. */
export const defaultIntentPolicy: IntentPolicy = {
  comment: 'perform',
  suppress: 'record',
  decision: 'record',
  followup: 'record',
};

/** The most intents of a kind one report may propose; the rest are dropped. */
export const defaultIntentLimits: Record<IntentKind, number> = {
  comment: 1,
  suppress: 10,
  decision: 1,
  followup: 5,
};

export interface IntentRules {
  policy: IntentPolicy;
  limits: Record<IntentKind, number>;
}

export const defaultIntentRules: IntentRules = {
  policy: defaultIntentPolicy,
  limits: defaultIntentLimits,
};

const trustRank: Record<IntentTrust, number> = { drop: 0, record: 1, perform: 2 };

/** The repository's intent trust, which may lower the default and never raise it. */
export function intentPolicy(
  overrides: { [K in IntentKind]?: IntentTrust | undefined } = {},
): IntentPolicy {
  const lowered = (kind: IntentKind): IntentTrust => {
    const wanted = overrides[kind] ?? defaultIntentPolicy[kind];
    const ceiling = defaultIntentPolicy[kind];
    return trustRank[wanted] < trustRank[ceiling] ? wanted : ceiling;
  };
  return Object.fromEntries(
    Object.keys(defaultIntentPolicy).map((kind) => [kind, lowered(kind as IntentKind)]),
  ) as IntentPolicy;
}

/**
 * Pure: the one place intents are judged. Each is checked against the intent schema, the kinds
 * `agentKinds` allows for the task's kind, the per-report limit, and the trust the policy grants.
 */
export function screenIntents(
  kind: AgentKind,
  intents: readonly unknown[],
  rules: IntentRules = defaultIntentRules,
): ScreenedIntents {
  const judged = intents.reduce<Judged[]>(
    (all, each) => [...all, judge(kind, each, all, rules)],
    [],
  );
  return {
    perform: judged.flatMap((each) => (each.to === 'perform' ? [each.intent] : [])),
    record: judged.flatMap((each) => (each.to === 'record' ? [each.intent] : [])),
    dropped: judged.flatMap((each) => (each.to === 'drop' ? [each.dropped] : [])),
  };
}

type Judged =
  | { to: 'perform' | 'record'; intent: Intent }
  | { to: 'drop'; dropped: DroppedIntent; intent?: Intent };

function judge(kind: AgentKind, value: unknown, earlier: Judged[], rules: IntentRules): Judged {
  const parsed = intentSchema.safeParse(value);
  if (!parsed.success) return drop(kindOf(value), 'does not match the intent schema');
  const intent = parsed.data;
  const allowed: readonly IntentKind[] = agentKinds[kind].intents;
  if (!allowed.includes(intent.kind)) return drop(intent.kind, `not allowed for ${kind}`, intent);
  const trust = rules.policy[intent.kind];
  if (trust === 'drop') return drop(intent.kind, 'dropped by the intent policy', intent);
  const limit = rules.limits[intent.kind];
  if (kept(earlier, intent.kind) >= limit)
    return drop(intent.kind, `over the limit of ${limit} per report`, intent);
  return { to: trust, intent };
}

function kept(earlier: Judged[], kind: IntentKind): number {
  return earlier.filter((each) => each.to !== 'drop' && each.intent.kind === kind).length;
}

function drop(kind: string, reason: string, intent?: Intent): Judged {
  return { to: 'drop', dropped: { kind, reason }, ...(intent && { intent }) };
}

function kindOf(value: unknown): string {
  const kind = (value as { kind?: unknown } | null)?.kind;
  return typeof kind === 'string' ? kind : 'unknown';
}
