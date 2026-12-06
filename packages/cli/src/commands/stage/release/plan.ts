import {
  bumpOf,
  breakingKinds,
  plannedVersion,
  releaseEntry,
  type ReleaseEntry,
  type ReleasePolicy,
  type VersionPlan,
} from '@tolva/core';
import { slugOf, type ForgeView } from '@tolva/forge';
import type { CommandContext } from '@tolva/runtime/cli/command.ts';
import { gitFileSystem } from '@tolva/runtime/git/git-filesystem.ts';
import type { Registry } from '@tolva/runtime/registry.ts';
import { updateReaders } from '@tolva/runtime/dependencies/readers.ts';
import { breakingPulls, dependencyMajors, mergedPulls, type MergedPull } from './collect.ts';
import type { ReleaseHistory } from './history.ts';
import { declaredVersion, versionedManifests, type VersionedManifest } from './manifests.ts';

/** What a release candidate will propose, before any file is written. */
export interface CandidatePlan extends VersionPlan {
  tag: string;
  since?: string;
  head: string;
  entries: (ReleaseEntry & { body: string })[];
  manifests: VersionedManifest[];
}

export interface PlanInputs {
  forge: ForgeView;
  registry: Pick<Registry, 'ecosystems' | 'ci'>;
  policy: ReleasePolicy;
  prefix: string;
  history: ReleaseHistory;
  override?: string | undefined;
}

/** The next version from the changes since the last tag, and the pull requests the notes list. */
export async function planCandidate(ctx: CommandContext, inputs: PlanInputs) {
  const { forge, policy, prefix, history } = inputs;
  const pulls = await mergedPulls(forge, history.merged);
  const repo = slugOf(forge.repo);
  const breaking = breakingPulls(ctx.events.query, repo, pulls, breakingKinds(policy));
  const manifests = await versionedManifests(
    await gitFileSystem(ctx.cwd, history.head),
    inputs.registry.ecosystems,
  );
  const bump = bumpOf({
    messages: [...history.messages, ...pulls.map((pull) => pull.title)],
    breaking,
    dependencyMajors: await majorsSince(ctx.cwd, inputs),
  });
  const released = history.tag?.slice(prefix.length);
  const version = plannedVersion({
    released,
    declared: declaredVersion(manifests),
    bump,
    ...overrideOf(inputs),
  });
  return version && planOf(version, inputs, pulls, breaking, manifests);
}

function planOf(
  version: VersionPlan,
  { prefix, history }: PlanInputs,
  pulls: readonly MergedPull[],
  breaking: readonly number[],
  manifests: VersionedManifest[],
): CandidatePlan {
  const entries = pulls.map((pull) => ({
    ...releaseEntry(pull, breaking.includes(pull.number)),
    body: pull.body,
  }));
  const since = history.tag;
  return {
    ...version,
    tag: `${prefix}${version.version}`,
    ...(since && { since }),
    head: history.head,
    entries,
    manifests,
  };
}

async function majorsSince(root: string, { history, registry }: PlanInputs): Promise<string[]> {
  if (!history.tag) return [];
  const manifests = registry.ecosystems
    .flatMap((each) => each.manifestEdits ?? [])
    .map((edit) => edit.file);
  const sources = { manifests, readers: updateReaders(registry) };
  return dependencyMajors(root, { base: history.tag, head: history.head }, sources);
}

function overrideOf({ override }: PlanInputs) {
  return override ? { override } : {};
}
