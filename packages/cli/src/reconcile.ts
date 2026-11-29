import {
  digestOf,
  holdGate,
  staleness,
  type Action,
  type Decision,
  type Observed,
} from '@tolva/core';

export interface Pass<Snapshot extends Observed, Result> {
  /** Reads one subject's snapshot from GitHub and the run log. */
  read(): Promise<Snapshot>;
  /** Pure: no I/O, no clock beyond `now`, no model calls. */
  decide(snapshot: Snapshot, now: Date): Decision;
  apply(action: Action, snapshot: Snapshot): Promise<Result>;
  record?(entry: PassRecord<Result>): void;
  now?: () => Date;
  dryRun?: boolean;
}

export interface PassRecord<Result> {
  digest: string;
  action: Action | undefined;
  outcome: 'none' | 'planned' | 'stale' | 'applied';
  reason: string;
  result?: Result;
}

/**
 * One reconcile pass: read, decide at most one action, re-read and drop it if the world moved,
 * apply it, and record what happened. Running two passes at once never writes on stale facts.
 */
export async function reconcileOnce<Snapshot extends Observed, Result>(
  pass: Pass<Snapshot, Result>,
): Promise<PassRecord<Result>> {
  const snapshot = await pass.read();
  const decision = holdGate(pass.decide(snapshot, (pass.now ?? (() => new Date()))()), snapshot);
  const digest = digestOf(snapshot);
  const done = (entry: PassRecord<Result>) => (pass.record?.(entry), entry);
  if (!decision.action)
    return done({ digest, action: undefined, outcome: 'none', reason: decision.reason });
  if (pass.dryRun)
    return done({
      digest,
      action: decision.action,
      outcome: 'planned',
      reason: decision.action.reason,
    });
  const current = await pass.read();
  const stale = staleness(decision.action, current);
  if (stale) return done({ digest, action: decision.action, outcome: 'stale', reason: stale });
  const result = await pass.apply(decision.action, current);
  return done({
    digest,
    action: decision.action,
    outcome: 'applied',
    reason: decision.action.reason,
    result,
  });
}
