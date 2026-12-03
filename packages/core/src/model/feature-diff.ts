import type { Origin } from '../flow/change.ts';
import type { FeatureEvidence } from './evidence.ts';
import type { Feature } from './features.ts';

export interface FeatureState {
  features: Feature[];
  evidence: FeatureEvidence[];
}

export interface FeatureChange {
  id: string;
  kind: 'added' | 'removed' | 'status' | 'claims';
  from?: string;
  to?: string;
}

export interface LostEvidence {
  feature: string;
  path: string;
  removed: number;
}

/**
 * `fail` when an `invariant` feature lost evidence; `decide` when a change not by a person adds,
 * removes, or edits a feature, which the owner decides by merging; else `pass`.
 */
export interface FeatureOutcome {
  status: 'pass' | 'decide' | 'fail';
  changes: FeatureChange[];
  lostEvidence: LostEvidence[];
  /** Changes beyond a promotion, which the owner should look at whoever made them. */
  needsOwner: boolean;
  /** Whether those changes wait for the owner: they are not a person's. */
  gated: boolean;
}

export function compareFeatures(
  base: FeatureState,
  head: FeatureState,
  origin: Origin,
): FeatureOutcome {
  const changes = featureChanges(base.features, head.features);
  const lostEvidence = lostInvariantEvidence(base, head);
  const needsOwner = changes.some((change) => !isPromotion(change));
  const gated = origin !== 'human' && needsOwner;
  const status = lostEvidence.length > 0 ? 'fail' : gated ? 'decide' : 'pass';
  return { status, changes, lostEvidence, needsOwner, gated };
}

function featureChanges(base: Feature[], head: Feature[]): FeatureChange[] {
  const before = new Map(base.map((feature) => [feature.id, feature]));
  const after = new Map(head.map((feature) => [feature.id, feature]));
  const removed = base
    .filter((f) => !after.has(f.id))
    .map((f) => ({ id: f.id, kind: 'removed' as const }));
  return [...head.flatMap((feature) => changesOf(before.get(feature.id), feature)), ...removed];
}

function changesOf(before: Feature | undefined, after: Feature): FeatureChange[] {
  if (!before) return [{ id: after.id, kind: 'added', to: after.status }];
  const status =
    before.status !== after.status
      ? [{ id: after.id, kind: 'status' as const, from: before.status, to: after.status }]
      : [];
  const claims =
    before.claims.join('\n') !== after.claims.join('\n')
      ? [{ id: after.id, kind: 'claims' as const }]
      : [];
  return [...status, ...claims];
}

function isPromotion(change: FeatureChange): boolean {
  return change.kind === 'status' && change.from === 'goal' && change.to === 'invariant';
}

function lostInvariantEvidence(base: FeatureState, head: FeatureState): LostEvidence[] {
  const invariant = new Set(base.features.filter((f) => f.status === 'invariant').map((f) => f.id));
  const count = (evidence: FeatureEvidence[]) =>
    evidence.reduce(
      (map, e) =>
        map.set(`${e.feature}\u0000${e.path}`, (map.get(`${e.feature}\u0000${e.path}`) ?? 0) + 1),
      new Map<string, number>(),
    );
  const [before, after] = [count(base.evidence), count(head.evidence)];
  return [...before.entries()].flatMap(([key, n]) => {
    const [feature = '', path = ''] = key.split('\u0000');
    const removed = n - (after.get(key) ?? 0);
    return invariant.has(feature) && removed > 0 ? [{ feature, path, removed }] : [];
  });
}
