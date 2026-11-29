import { rm } from 'node:fs/promises';
import { join, matchesGlob } from 'node:path';
import { isTestFile } from '@tolva/modules';
import { git } from './git.ts';

const lockfile =
  /(^|\/)(pnpm-lock\.yaml|package-lock\.json|yarn\.lock|Gemfile\.lock|Cargo\.lock|composer\.lock|poetry\.lock|uv\.lock|go\.sum)$/;
const protectedPrefixes = ['.tolva/', '.github/workflows/', '.circleci/'];

export interface EditScope {
  /** Files the work is about, such as the signals' files; always allowed. */
  subjects: string[];
  /** Further globs; a protected file needs a glob narrower than a catch-all. */
  edits: string[];
}

export interface Enforced {
  kept: string[];
  reverted: string[];
}

/** Files a bounded edit may never change unless its scope names them: tests, tolva's config, CI, lockfiles. */
export function isProtected(file: string): boolean {
  return (
    isTestFile(file) ||
    lockfile.test(file) ||
    protectedPrefixes.some((prefix) => file.startsWith(prefix))
  );
}

export function allows(scope: EditScope, file: string): boolean {
  if (scope.subjects.includes(file)) return true;
  return scope.edits.some(
    (glob) => matchesGlob(file, glob) && (!isProtected(file) || !['**', '**/*'].includes(glob)),
  );
}

/** Reverts every change outside the scope in the worktree, and says what stayed and what was reverted. */
export async function enforceScope(path: string, scope: EditScope): Promise<Enforced> {
  const changes = await changesIn(path);
  const reverted = changes.filter((change) => !allows(scope, change.file));
  await Promise.all(reverted.map((change) => revert(path, change)));
  return {
    kept: changes.filter((change) => allows(scope, change.file)).map((c) => c.file),
    reverted: reverted.map((c) => c.file),
  };
}

async function changesIn(path: string): Promise<{ file: string; untracked: boolean }[]> {
  const status = await git(path, ['status', '--porcelain', '--untracked-files=all', '-z']);
  return status
    .split('\0')
    .filter(Boolean)
    .map((entry) => ({ file: entry.slice(3), untracked: entry.startsWith('??') }));
}

async function revert(path: string, change: { file: string; untracked: boolean }) {
  if (change.untracked) await rm(join(path, change.file), { force: true });
  else await git(path, ['checkout', 'HEAD', '--', change.file]);
}
