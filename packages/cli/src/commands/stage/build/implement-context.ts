import { readFeatures, type FileSystem } from '@tolva/core';
import type { Issue } from '@tolva/forge';
import { readClaimCases } from '@tolva/ci/commands/stage/verify/runtime/cases.ts';
import { namedFiles } from './context.ts';
import type { PlanContext } from './plan-context.ts';
import { plannedText, type PlannedIssue } from './planned-issue.ts';
import { recordedSpec, type SpecDraft } from './spec-draft.ts';

/** What an `implement-plan` call sees, all assembled by code from the default branch and issues. */
export interface ImplementContext {
  planned: PlannedIssue;
  /** The idea's approved spec, when its running summary still reads back as approved. */
  spec: { draft: SpecDraft; spec: string } | undefined;
  /** The goal features its claims belong to, with the claims each holds on the default branch. */
  features: PlanContext['features'];
  /** Files the planned issue names that exist on the default branch, cut to the limits. */
  files: PlanContext['files'];
  /** The claim cases its claims already have, which Verify runs on the pull request. */
  cases: { feature: string; claim: string; path: string }[];
}

/** Pure but for reading the features, claim cases, and named files at the default branch. */
export async function implementContext(
  fs: FileSystem,
  planned: PlannedIssue,
  idea: Issue,
): Promise<ImplementContext> {
  const ids = new Set(planned.claims.map(({ feature }) => feature));
  const features = (await readFeatures(fs))
    .filter((feature) => ids.has(feature.id))
    .map(({ id, status, title, claims }) => ({ id, status, title, claims }));
  const files = await namedFiles(fs, plannedText(planned.issue));
  const cases = (await readClaimCases(fs)).cases
    .filter((each) => planned.claims.some((c) => sameClaim(c, each.feature, each.case.claim)))
    .map((each) => ({ feature: each.feature, claim: each.case.claim, path: each.path }));
  return { planned, spec: recordedSpec(idea.body), features, files, cases };
}

/** Pure: whether a claim of the planned issue is the feature's `claim`. */
export function sameClaim(
  { feature, claim }: { feature: string; claim: string },
  id: string,
  text: string,
): boolean {
  return feature === id && claim === text;
}
