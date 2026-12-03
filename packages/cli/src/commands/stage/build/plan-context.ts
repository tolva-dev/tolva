import {
  isOwn,
  readDiscussion,
  readFeatures,
  type DecisionComment,
  type FileSystem,
} from '@tolva/core';
import type { Issue } from '@tolva/forge';
import { namedFiles } from './context.ts';
import type { EarlierItems } from './plan-earlier.ts';
import type { SpecDraft } from './spec-draft.ts';

/** What a `plan-spec` call sees, all assembled by code from the default branch and the idea. */
export interface PlanContext {
  idea: Issue;
  spec: { draft: SpecDraft; revision: string };
  /** The goal features the spec touches, each with the claims it holds on the default branch. */
  features: { id: string; status: string; title: string; claims: string[] }[];
  /** Files named anywhere in the discussion that exist at the revision, cut to the limit. */
  files: { path: string; text: string }[];
  /** What the plan is held to besides the spec: the work types, the budget cap, an earlier plan. */
  bounds: PlanContextBounds;
}

export interface PlanContextBounds {
  /** The registered work types, each with the most lines an item of it may budget. */
  workTypes: readonly { id: string; summary: string; maxDiffBudget: number }[];
  earlier: EarlierItems;
}

/** Pure but for reading the features and the files the discussion names. */
export async function planContext(
  fs: FileSystem,
  idea: Issue,
  spec: PlanContext['spec'],
  comments: readonly DecisionComment[],
  bounds: PlanContextBounds,
): Promise<PlanContext> {
  const ids = new Set(spec.draft.acceptanceClaims.map(({ feature }) => feature));
  const features = (await readFeatures(fs))
    .filter((feature) => ids.has(feature.id))
    .map(({ id, status, title, claims }) => ({ id, status, title, claims }));
  const files = await namedFiles(fs, discussionText(idea, comments));
  return { idea, spec, features, files, bounds };
}

/** Pure: everything people and tolva wrote in the discussion, where code paths are named. */
function discussionText(idea: Issue, comments: readonly DecisionComment[]): string {
  const { summary, text } = readDiscussion(idea.body);
  const people = comments.filter((comment) => !isOwn(comment.body)).map(({ body }) => body);
  return [idea.title, text, summary, ...people].join('\n');
}
