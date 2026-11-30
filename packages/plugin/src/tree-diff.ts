import { lineDiff, unifiedHunks } from './line-diff.ts';

export type FileTree = ReadonlyMap<string, Uint8Array>;

/** A unified diff between two file trees, such as two published archives; binary files by name. */
export function treeDiff(before: FileTree, after: FileTree): string {
  const paths = [...new Set([...before.keys(), ...after.keys()])].sort();
  return paths.flatMap((path) => fileDiff(path, before.get(path), after.get(path))).join('\n');
}

/** The paths a tree adds and those whose content changes. */
export function changedPaths(
  before: FileTree,
  after: FileTree,
): { added: string[]; changed: string[] } {
  const paths = [...after.keys()];
  return {
    added: paths.filter((path) => !before.has(path)),
    changed: paths.filter((path) => before.has(path) && !same(before.get(path), after.get(path))),
  };
}

function fileDiff(path: string, before?: Uint8Array, after?: Uint8Array): string[] {
  if (same(before, after)) return [];
  const header = `diff --git a/${path} b/${path}`;
  if ([before, after].some((bytes) => bytes && binary(bytes)))
    return [header, `Binary file ${path} ${before ? (after ? 'differs' : 'removed') : 'added'}`];
  const hunks = unifiedHunks(lineDiff(lines(before), lines(after)));
  const from = before ? `--- a/${path}` : '--- /dev/null';
  const to = after ? `+++ b/${path}` : '+++ /dev/null';
  return [header, from, to, ...hunks];
}

function same(a?: Uint8Array, b?: Uint8Array): boolean {
  return !!a && !!b && a.length === b.length && a.every((byte, index) => byte === b[index]);
}

function binary(bytes: Uint8Array): boolean {
  return bytes.subarray(0, 8000).includes(0);
}

function lines(bytes?: Uint8Array): string[] {
  if (!bytes || bytes.length === 0) return [];
  return new TextDecoder().decode(bytes).replace(/\n$/, '').split('\n');
}
