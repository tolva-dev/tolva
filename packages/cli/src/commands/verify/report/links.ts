import type { RepoRef } from '@tolva/forge';

/** What every link needs: the repository and the head commit it points into. */
export interface Links {
  repo: RepoRef;
  head: string;
}

export type LineRange = readonly [number, number];

export function blobUrl({ repo, head }: Links, path: string, range?: LineRange): string {
  const encoded = path.split('/').map(encodeURIComponent).join('/');
  return `${repoUrl(repo)}/blob/${head}/${encoded}${range ? anchor(range) : ''}`;
}

export function commitUrl(repo: RepoRef, sha: string): string {
  return `${repoUrl(repo)}/commit/${sha}`;
}

/** `` [`path:line`](blob) ``, pointing at the head. */
export function at(links: Links, path: string, line?: number): string {
  const label = line === undefined ? path : `${path}:${line}`;
  return `[\`${label}\`](${blobUrl(links, path, line === undefined ? undefined : [line, line])})`;
}

/** Sorted line numbers folded into contiguous ranges: 1,2,3,7 → [1,3],[7,7]. */
export function ranges(lines: readonly number[]): LineRange[] {
  return [...lines]
    .sort((a, b) => a - b)
    .reduce<LineRange[]>((folded, line) => {
      const last = folded.at(-1);
      return last && line <= last[1] + 1
        ? [...folded.slice(0, -1), [last[0], Math.max(last[1], line)]]
        : [...folded, [line, line]];
    }, []);
}

export function rangeLabel([start, end]: LineRange): string {
  return start === end ? `${start}` : `${start}-${end}`;
}

function anchor([start, end]: LineRange): string {
  return start === end ? `#L${start}` : `#L${start}-L${end}`;
}

function repoUrl(repo: RepoRef): string {
  return `https://github.com/${repo.owner}/${repo.name}`;
}
