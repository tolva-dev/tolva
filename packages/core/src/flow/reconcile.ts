import { createHash } from 'node:crypto';

export type ActionKind =
  | 'verify'
  | 'review'
  | 'update-base'
  | 'regenerate'
  | 'merge'
  | 'close'
  | 'revise'
  | 'label'
  | 'comment'
  | 'escalate'
  | 'ledger';

/** The facts an action depends on; apply re-reads them and drops the action when any differs. */
export interface Expected {
  head?: string;
  base?: string;
  labels?: readonly string[];
}

export interface Action {
  kind: ActionKind;
  subject: string;
  expected: Expected;
  reason: string;
  /** What the apply step needs beyond the kind, such as the repair to make. */
  payload?: Record<string, string>;
}

/** What a reader reports about a subject; every field an action can expect is here. */
export interface Observed {
  head?: string;
  base?: string;
  labels?: readonly string[];
  /** Why writes are stopped, such as an open tolva:hold issue. */
  held?: string;
}

export type Step = { action: Action } | { action: undefined; reason: string };

/** Kinds that still run while a repository is held: they only report what is going on. */
const allowedWhileHeld: readonly ActionKind[] = ['label', 'comment', 'ledger', 'review'];

/** The hold rule: any other action becomes no action while the repository is held. */
export function holdGate(decision: Step, observed: Observed): Step {
  if (!decision.action || !observed.held || allowedWhileHeld.includes(decision.action.kind))
    return decision;
  return { action: undefined, reason: `held: ${observed.held}` };
}

/** The first expected fact that no longer holds, or undefined when the action may be applied. */
export function staleness(action: Action, current: Observed): string | undefined {
  return expectedStaleness(action.expected, current);
}

/** The first expected fact the current observation contradicts, or undefined when all hold. */
export function expectedStaleness(expected: Expected, current: Observed): string | undefined {
  const { head, base, labels } = expected;
  if (head !== undefined && current.head !== head)
    return `head moved to ${current.head?.slice(0, 7) ?? 'nothing'}`;
  if (base !== undefined && current.base !== base)
    return `base moved to ${current.base?.slice(0, 7) ?? 'nothing'}`;
  if (labels !== undefined && !sameSet(labels, current.labels ?? [])) return 'labels changed';
  return undefined;
}

/** A short, stable digest of a snapshot for the run log. */
export function digestOf(snapshot: unknown): string {
  return createHash('sha256').update(stableJson(snapshot)).digest('hex').slice(0, 16);
}

function sameSet(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((item) => b.includes(item));
}

function stableJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(',')}]`;
  if (value && typeof value === 'object')
    return `{${Object.keys(value)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${stableJson((value as Record<string, unknown>)[key])}`)
      .join(',')}}`;
  return JSON.stringify(value) ?? 'null';
}
