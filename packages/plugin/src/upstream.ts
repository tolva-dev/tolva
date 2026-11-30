import type { UpstreamFinding, UpstreamTools } from './dependency-updates.ts';
import { changedPaths, treeDiff, type FileTree } from './tree-diff.ts';

/** The JSON body of a GET through the host's fetch. */
export async function fetchJson<T>(
  tools: Pick<UpstreamTools, 'fetch'>,
  url: string,
  headers?: Record<string, string>,
): Promise<T> {
  return JSON.parse(new TextDecoder().decode(await tools.fetch(url, headers))) as T;
}

export interface PublishedDiff {
  diff: string;
  /** Paths the new archive adds, and those whose content changes. */
  added: string[];
  changed: string[];
}

/**
 * Downloads the published archives of two versions, unpacks them with `unpack` (never running
 * anything inside), and diffs their files.
 */
export async function publishedDiff(
  tools: Pick<UpstreamTools, 'fetch'>,
  urls: { from: string; to: string },
  unpack: (archive: Uint8Array) => FileTree,
): Promise<PublishedDiff> {
  const [before, after] = await Promise.all(
    [urls.from, urls.to].map(async (url) => unpack(await tools.fetch(url))),
  );
  const trees = { before: before ?? new Map(), after: after ?? new Map() };
  return { diff: treeDiff(trees.before, trees.after), ...changedPaths(trees.before, trees.after) };
}

/** The message of a failed upstream step, for the diff or a note. */
export function failure(step: string, error: unknown): string {
  return `${step} failed: ${error instanceof Error ? error.message : String(error)}`;
}

/** A finding on a file in the new version that runs when the package is installed or built. */
export function installTimeFinding(
  name: string,
  path: string,
  title: string,
  reasoning: string,
): UpstreamFinding {
  return { path: `upstream:${name}/${path}`, severity: 'high', title, reasoning };
}
