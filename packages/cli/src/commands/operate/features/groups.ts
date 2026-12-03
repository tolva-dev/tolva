import { featureStatuses, type FeatureStatus, type RuntimeResult } from '@tolva/core';
import type { FeatureView } from '../../feature/views.ts';

export interface ClaimRow {
  text: string;
  /** The newest default-branch result of the claim's cases; null while none is recorded. */
  result: RuntimeResult | null;
}

export interface FeatureRow {
  id: string;
  title: string;
  path: string;
  claims: ClaimRow[];
  /** Claims passing, or null when no claim has a recorded result. */
  passing: number | null;
  evidence: number;
  issues: string[];
}

export type FeaturesByStatus = Record<FeatureStatus, FeatureRow[]>;

/** Recorded claim results by feature id, in claim order. */
export type ClaimResults = ReadonlyMap<string, readonly (RuntimeResult | null)[]>;

/** Features grouped by lifecycle status, in lifecycle order, each sorted by id. */
export function featuresByStatus(
  views: readonly FeatureView[],
  results: ClaimResults = new Map(),
): FeaturesByStatus {
  const rows = views.toSorted((a, b) => a.id.localeCompare(b.id));
  const entries = featureStatuses.map((status) => [
    status,
    rows.filter((view) => view.status === status).map((view) => rowOf(view, results)),
  ]);
  return Object.fromEntries(entries) as FeaturesByStatus;
}

function rowOf(view: FeatureView, results: ClaimResults): FeatureRow {
  const recorded = results.get(view.id) ?? [];
  const claims = view.claims.map((text, index) => ({ text, result: recorded[index] ?? null }));
  const judged = claims.filter((claim) => claim.result !== null);
  const passing = judged.length === 0 ? null : judged.filter((c) => c.result === 'pass').length;
  const { id, title, path, issues } = view;
  return { id, title, path, claims, passing, evidence: view.evidence.length, issues };
}
