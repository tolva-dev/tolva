import { baseCommit, fetchOrigin } from '@tolva/runtime/git/fetch.ts';
import { git } from '@tolva/runtime/git/git.ts';
import type { PullRequestDetails } from '@tolva/forge';

type Env = Record<string, string | undefined>;

/** The base branch's commit and how many of its commits the head lacks. */
export interface BaseDistance {
  base: string;
  behind: number;
}

/**
 * Reads, in the clone, the base branch's current commit and how far the head is behind it. Where
 * the clone cannot tell, the base the forge last computed stands, with nothing known behind it.
 */
export async function baseDistance(
  root: string,
  pull: PullRequestDetails,
  env: Env,
): Promise<BaseDistance> {
  return distance(root, pull, env).catch(() => ({ base: pull.baseSha, behind: 0 }));
}

async function distance(root: string, pull: PullRequestDetails, env: Env) {
  const base = await baseCommit(root, pull.baseRef, env);
  await ensureHead(root, pull, env);
  const count = await git(root, ['rev-list', '--count', `${pull.headSha}..${base}`]);
  return { base, behind: Number(count.trim()) };
}

async function ensureHead(root: string, pull: PullRequestDetails, env: Env): Promise<void> {
  const present = await git(root, ['cat-file', '-e', `${pull.headSha}^{commit}`]).then(
    () => true,
    () => false,
  );
  if (present) return;
  const ref = `+refs/heads/${pull.headRef}:refs/tolva/revise/${pull.number}`;
  await fetchOrigin(root, [ref], { env });
}
