import {
  defaultTagPrefix,
  releaseDue,
  testFiles,
  type Ecosystem,
  type ReleasePolicy,
} from '@tolva/core';
import type { ForgeView } from '@tolva/forge';
import { releaseFacts } from '../../stage/release/facts.ts';
import { isReleaseBranch } from '@tolva/runtime/stage/release-branch.ts';
import { releaseHistory } from '../../stage/release/history.ts';
import { pendingRelease } from '../../stage/release/publish.ts';

/**
 * Whether the release loop has work in the clone at `path`, deterministically: a merged candidate
 * to tag, or, with no candidate open, a release the base branch's `release:` thresholds call due.
 * Never without `release:` on the default branch.
 */
export async function releaseWork(
  path: string,
  forge: ForgeView,
  sources: { policy: ReleasePolicy | undefined; ecosystems: readonly Ecosystem[] },
): Promise<boolean> {
  const { policy } = sources;
  if (!policy) return false;
  const prefix = policy.tagPrefix ?? defaultTagPrefix;
  const base = await forge.defaultBranch();
  if (await pendingRelease(path, forge, { base, prefix })) return true;
  if ((await forge.openPullRequests()).some((pull) => isReleaseBranch(pull, forge.repo)))
    return false;
  const history = await releaseHistory(path, `origin/${base}`, prefix);
  const isTest = testFiles(sources.ecosystems);
  const facts = await releaseFacts(path, history, { forge, isTest, now: new Date() });
  return releaseDue(facts, policy).due;
}
