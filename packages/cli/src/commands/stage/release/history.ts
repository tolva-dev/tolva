import { git, gitOrUndefined } from '../../../runtime/git/git.ts';

/** The default branch since its last release tag, as git tells it. */
export interface ReleaseHistory {
  /** The commit the release would be cut from. */
  head: string;
  /** The last release tag reachable from the head; none before the first release. */
  tag?: string;
  /** When that tag's commit was made, as an ISO date. */
  taggedAt?: string;
  /** Every commit message since the tag, merges included. */
  messages: string[];
  /** The first-parent commits since the tag: one per change merged into the branch. */
  merged: string[];
}

/** Reads the history of `ref` since its last tag that starts with `prefix` and a digit. */
export async function releaseHistory(root: string, ref: string, prefix: string) {
  const head = (await git(root, ['rev-parse', ref])).trim();
  const tag = (await gitOrUndefined(root, describe(ref, prefix)))?.trim() || undefined;
  const range = tag ? `${tag}..${head}` : head;
  const [log, merged, taggedAt] = await Promise.all([
    git(root, ['log', '--format=%B%x1e', range]),
    git(root, ['rev-list', '--first-parent', range]),
    tag ? git(root, ['log', '-1', '--format=%cI', tag]) : Promise.resolve(''),
  ]);
  return {
    head,
    ...(tag && { tag, taggedAt: taggedAt.trim() }),
    messages: recordsOf(log),
    merged: linesOf(merged),
  } satisfies ReleaseHistory;
}

/** Whether the tag already exists on the origin remote. */
export async function tagExists(root: string, tag: string): Promise<boolean> {
  const listed = await git(root, ['ls-remote', '--tags', 'origin', `refs/tags/${tag}`]);
  return listed.trim().length > 0;
}

/** Days from `since` to `now`; undefined without a date. */
export function daysSince(since: string | undefined, now: Date): number | undefined {
  const at = since === undefined ? Number.NaN : Date.parse(since);
  return Number.isNaN(at) ? undefined : (now.getTime() - at) / 86_400_000;
}

function describe(ref: string, prefix: string): string[] {
  return ['describe', '--tags', '--abbrev=0', '--match', `${prefix}[0-9]*`, ref];
}

function recordsOf(text: string): string[] {
  return text
    .split('\x1e')
    .map((record) => record.trim())
    .filter(Boolean);
}

function linesOf(text: string): string[] {
  return text.split('\n').filter(Boolean);
}
