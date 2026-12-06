import { createHash } from 'node:crypto';
import type { DependencyUpdate, UpstreamFinding, UpstreamTools } from './dependency-updates.ts';
import { changedPaths, treeDiff, type FileTree } from './tree-diff.ts';

/** The JSON body of a GET through the host's fetch. */
export async function fetchJson<T>(
  tools: Pick<UpstreamTools, 'fetch'>,
  url: string,
  headers?: Record<string, string>,
): Promise<T> {
  return JSON.parse(new TextDecoder().decode(await tools.fetch(url, headers))) as T;
}

/**
 * Notes on an update from the registry metadata of both versions, looked up together with
 * `versionOf`; a lookup that fails resolves to undefined, and `notes` says what that means.
 */
export async function registryNotes<T>(
  { name, from, to }: DependencyUpdate,
  tools: UpstreamTools,
  versionOf: (name: string, version: string, tools: UpstreamTools) => Promise<T | undefined>,
  notes: (before?: T, after?: T) => string[],
): Promise<string[]> {
  const [before, after] = await Promise.all(
    [from, to].map((version) => versionOf(name, version, tools)),
  );
  return notes(before, after);
}

/** The URLs of both versions' published archives, as `url` names them. */
export function archiveUrls(
  { name, from, to }: DependencyUpdate,
  url: (name: string, version: string) => string,
): { from: string; to: string } {
  return { from: url(name, from), to: url(name, to) };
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
  return archiveDiff(await fetchedArchives(tools, urls), unpack);
}

/** Both versions' archives, downloaded through the host's fetch. */
export async function fetchedArchives(
  tools: Pick<UpstreamTools, 'fetch'>,
  urls: { from: string; to: string },
): Promise<{ from: Uint8Array; to: Uint8Array }> {
  const [from, to] = await Promise.all([tools.fetch(urls.from), tools.fetch(urls.to)]);
  return { from, to };
}

/** The diff of two downloaded archives, unpacked with `unpack` and never run. */
export function archiveDiff(
  archives: { from: Uint8Array; to: Uint8Array },
  unpack: (archive: Uint8Array) => FileTree,
): PublishedDiff {
  const [before, after] = [unpack(archives.from), unpack(archives.to)];
  return { diff: treeDiff(before, after), ...changedPaths(before, after) };
}

/** The SHA-256 digest of downloaded bytes, in lowercase hex. */
export function sha256(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex');
}

/** A finding for a downloaded archive whose digest is not the one the registry or lockfile lists. */
export function checksumFinding(name: string, archive: string, listed: string): UpstreamFinding {
  return {
    path: `upstream:${name}/${archive}`,
    severity: 'high',
    title: 'Archive digest does not match',
    reasoning: `The downloaded ${archive} does not have the SHA-256 ${listed} that is listed for it. The archive may have been replaced after it was published; do not merge until the difference is explained.`,
  };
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
