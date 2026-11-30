import {
  featurePath,
  featureTitle,
  renderFeature,
  withFeatureClaims,
  type Feature,
} from '@tolva/core';
import type { FileChange } from '../../../runtime/git/git-commit.ts';
import type { SpecDraft } from './spec-draft.ts';

/** One feature the spec touches: new, or existing with the claims it gains. */
export interface TouchedFeature {
  id: string;
  kind: 'added' | 'changed';
  /** The claims the spec adds to it. */
  claims: string[];
}

/** An existing feature file as it is on the default branch. */
export type FeatureFile = Feature & { text: string };

/**
 * Pure: the feature file changes an approved spec makes. A new feature is written as `goal` with
 * the spec's claims; an existing one gains the claims it lacks and becomes `goal` when it gains
 * any or was not approved yet. Features the spec leaves as they are get no change.
 */
export function featureFiles(draft: SpecDraft, existing: readonly FeatureFile[]) {
  const touched = claimsByFeature(draft).flatMap(([id, claims]) => {
    const feature = existing.find((each) => each.id === id);
    return feature ? changed(feature, claims) : [added(id, claims, draft.goal)];
  });
  return {
    changes: touched.map(({ change }) => change),
    features: touched.map(({ feature }) => feature),
  };
}

type Touched = { change: FileChange; feature: TouchedFeature };

function added(id: string, claims: string[], goal: string): Touched {
  const draft = { id, status: 'goal' as const, title: featureTitle(id), description: goal, claims };
  return {
    change: { path: featurePath(id), content: renderFeature(draft) },
    feature: { id, kind: 'added', claims },
  };
}

function changed(feature: FeatureFile, claims: string[]): Touched[] {
  const missing = claims.filter((claim) => !feature.claims.includes(claim));
  const approved = feature.status === 'goal' || feature.status === 'invariant';
  if (missing.length === 0 && approved) return [];
  const content = withFeatureClaims(feature.text, 'goal', missing);
  return [
    {
      change: { path: feature.path, content },
      feature: { id: feature.id, kind: 'changed', claims: missing },
    },
  ];
}

function claimsByFeature(draft: SpecDraft): [string, string[]][] {
  const grouped = draft.acceptanceClaims.reduce((map, { feature, claim }) => {
    const claims = map.get(feature) ?? [];
    return map.set(feature, claims.includes(claim) ? claims : [...claims, claim]);
  }, new Map<string, string[]>());
  return [...grouped.entries()];
}
