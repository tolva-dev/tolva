import type { ReleasePolicy, SchedulerPolicy } from '@tolva/core';
import { parseRepoConfig, type Config, type OwnerConfig } from '../../../runtime/config/config.ts';
import { gitOrUndefined } from '../../../runtime/git/git.ts';
import type { RepoLimits } from './admission.ts';

type RepoConfig = Config['repo'];

export async function schedulerPolicy(path: string): Promise<SchedulerPolicy> {
  return (await repoConfigIn(path))?.scheduler ?? {};
}

export async function repoLimits(path: string): Promise<RepoLimits> {
  const config = await repoConfigIn(path);
  return {
    budget: config?.agents?.budget,
    writes: config?.writes?.limits,
    buildWip: config?.build?.wip,
  };
}

/** The clone's default-branch `release:` policy; none when the repository has not opted in. */
export async function releasePolicy(path: string): Promise<ReleasePolicy | undefined> {
  return (await repoConfigIn(path))?.release;
}

/** Whether the record item runs the default branch's runtime checks in the clone at `path`. */
export async function recordRuntime(path: string, owner: OwnerConfig | undefined) {
  return recordsRuntime(await repoConfigIn(path), owner);
}

/**
 * Pure: the repository opts in with `record.runtime: true` on its default branch, and the owner's
 * `runtime.record: false` vetoes it, as the owner's trust outranks the repository's.
 */
export function recordsRuntime(repo: RepoConfig, owner: OwnerConfig | undefined): boolean {
  return repo?.record?.runtime === true && owner?.runtime?.record !== false;
}

/** Whether the clone's default branch opts in to proposed claims (`features.propose: true`). */
export async function proposeClaims(path: string): Promise<boolean> {
  return (await repoConfigIn(path))?.features?.propose === true;
}

/** The clone's default-branch config, whatever its working tree holds. */
async function repoConfigIn(path: string): Promise<RepoConfig> {
  const revision = 'origin/HEAD:.tolva/config.yml';
  return parseRepoConfig(await gitOrUndefined(path, ['show', revision]), revision).value;
}
