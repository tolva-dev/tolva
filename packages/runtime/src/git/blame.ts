import type { BlameLine } from '@tolva/core';
import { gitOrUndefined } from './git.ts';

type Blame = Promise<BlameLine[] | undefined>;

const maxCached = 4096;
const byTree = new Map<string, Blame>();

/** Blame of a file in a commit, shared by every tree with the same hash. */
export function committedBlame(root: string, commit: string, tree: string) {
  return (path: string): Blame => {
    const key = `${tree}:${path}`;
    const cached = byTree.get(key) ?? gitBlame(root, path, commit);
    if (!byTree.has(key)) remember(key, cached);
    return cached;
  };
}

/** Blame of the working tree as it is on disk; uncommitted lines are dated now. */
export function workingBlame(root: string) {
  const cache = new Map<string, Blame>();
  return (path: string): Blame => {
    const cached = cache.get(path) ?? gitBlame(root, path);
    cache.set(path, cached);
    return cached;
  };
}

/** Parses `git blame --porcelain`: commit headers come once per commit, then one tab line per line. */
export function parsePorcelain(output: string): BlameLine[] {
  const times = new Map<string, number>();
  let current = { commit: '', line: 0 };
  return output.split('\n').flatMap((text) => {
    const header = /^([0-9a-f]{40,64}) \d+ (\d+)/.exec(text);
    if (header) current = { commit: header[1] ?? '', line: Number(header[2]) };
    const time = /^author-time (\d+)$/.exec(text)?.[1];
    if (time) times.set(current.commit, Number(time));
    const at = times.get(current.commit);
    return text.startsWith('\t') && at !== undefined ? [{ line: current.line, time: at }] : [];
  });
}

async function gitBlame(root: string, path: string, commit?: string): Blame {
  const args = ['blame', '--porcelain', ...(commit ? [commit] : []), '--', path];
  const output = await gitOrUndefined(root, args);
  return output === undefined ? undefined : parsePorcelain(output);
}

function remember(key: string, blame: Blame) {
  if (byTree.size >= maxCached) byTree.delete(byTree.keys().next().value ?? '');
  byTree.set(key, blame);
}
