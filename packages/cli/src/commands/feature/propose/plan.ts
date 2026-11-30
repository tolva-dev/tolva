import {
  featurePath,
  featureTitle,
  renderFeature,
  withFeatureClaims,
  type FeatureFile,
  type FeatureStatus,
} from '@tolva/core';
import type { FeaturePull } from '../pull.ts';

export interface Proposing {
  id: string;
  claims: readonly string[];
  title?: string | undefined;
}

/** A feature pull request's plan: the change, the status it gives, and the claims it adds. */
export interface ProposedFeature {
  pull: FeaturePull;
  status: FeatureStatus;
  claims: string[];
}

/** Pure: the branch a feature's proposal comes from, one per feature. */
export function proposeBranch(id: string): string {
  return `tolva/features/propose-${id}`;
}

/**
 * Pure: the pull request that proposes a feature, or undefined when it would change nothing. A new
 * feature is written as `goal`: merging the pull request is the owner's approval. An existing one
 * gains the claims it lacks; a `goal` or `invariant` one keeps its status, others become `goal`.
 */
export function proposedFeature(
  proposing: Proposing,
  existing: FeatureFile | undefined,
): ProposedFeature | undefined {
  const claims = [...new Set(proposing.claims)].filter((c) => !existing?.claims.includes(c));
  const kept = existing?.status === 'goal' || existing?.status === 'invariant';
  if (claims.length === 0 && kept) return undefined;
  const status = kept && existing ? existing.status : 'goal';
  const content = existing
    ? withFeatureClaims(existing.text, status, claims)
    : renderFeature({ ...newFeature(proposing), status });
  const path = existing?.path ?? featurePath(proposing.id);
  const pull = { branch: proposeBranch(proposing.id), changes: [{ path, content }] };
  return { pull: { ...pull, ...proposeText(proposing.id, status, claims) }, status, claims };
}

function newFeature({ id, claims, title }: Proposing) {
  return { id, title: title ?? featureTitle(id), description: '', claims };
}

function proposeText(id: string, status: FeatureStatus, claims: readonly string[]) {
  const body = [
    `This pull request proposes the feature \`${id}\` as \`${status}\`. **Merging it is the ` +
      'owner’s approval**; closing it leaves the feature as it is on the default branch.',
    claims.length === 0
      ? 'It adds no claims and only approves the ones the feature has.'
      : ['**Claims added**', '', ...claims.map((claim) => `- ${claim}`)].join('\n'),
    ...(status === 'invariant' ? [invariantNote] : []),
  ].join('\n\n');
  return { title: `feat(features): propose ${id}`, body };
}

const invariantNote =
  'The feature stays `invariant`: **once this is merged, the new claims are enforced like the ' +
  'others**, and a change that breaks one of their claim cases fails Verify.';
