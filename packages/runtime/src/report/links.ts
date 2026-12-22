import type { ForgeSite, RepoWeb } from '@tolva/forge';

/** What every link needs: the forge that shows the repository and the head commit it points into. */
export interface Links {
  forge: ForgeSite;
  head: string;
}

export type LineRange = readonly [number, number];

export function blobUrl({ forge, head }: Links, path: string, range?: LineRange): string {
  const encoded = path.split('/').map(encodeURIComponent).join('/');
  const url = filled(forge.web.blob, { ref: head, path: encoded });
  return range ? url + anchor(forge.web, range) : url;
}

export function commitUrl(forge: ForgeSite, sha: string): string {
  return filled(forge.web.commit, { sha });
}

/** A pull request, an issue, or a CI run, when the forge has a template for it. */
export function pageUrl(
  forge: ForgeSite,
  page: 'pull' | 'issue' | 'run',
  key: number | string,
): string | undefined {
  const template = forge.web[page];
  return template && filled(template, { number: key, id: key });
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

function anchor(web: RepoWeb, [start, end]: LineRange): string {
  return filled(start === end ? web.line : web.lines, { start, end });
}

function filled(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (whole, key: string) => `${values[key] ?? whole}`);
}
