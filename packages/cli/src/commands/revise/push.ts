import { execFile } from 'node:child_process';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import type { PullRequestDetails } from '@tolva/forge';
import { botIdentity, git } from '../../git.ts';

const sh = promisify(execFile);
const lockfiles =
  /(^|\/)(pnpm-lock\.yaml|package-lock\.json|yarn\.lock|Gemfile\.lock|Cargo\.lock|composer\.lock|poetry\.lock)$/;

export type PushMode = 'fix' | 'merge';

export interface PushSettings {
  fix: string[];
  lockfile: string | undefined;
}

export interface PushOutcome {
  outcome: 'pushed' | 'unchanged' | 'conflict' | 'moved';
  detail: string;
  sha?: string;
}

export async function pushRepair(
  root: string,
  pull: PullRequestDetails,
  mode: PushMode,
  settings: PushSettings,
) {
  const path = join(await mkdtemp(join(tmpdir(), 'tolva-revise-')), 'tree');
  const ref = `refs/tolva/revise/${pull.number}`;
  await git(root, [
    'fetch',
    '--quiet',
    'origin',
    `+refs/heads/${pull.headRef}:${ref}`,
    pull.baseRef,
  ]);
  await git(root, ['worktree', 'add', '--detach', '--quiet', path, ref]);
  try {
    if ((await git(path, ['rev-parse', 'HEAD'])).trim() !== pull.headSha)
      return { outcome: 'moved', detail: 'the branch moved' } as PushOutcome;
    const prepared =
      mode === 'merge'
        ? await mergeBase(path, pull.baseRef, settings)
        : await runFixes(path, settings);
    if (prepared) return prepared;
    await git(path, ['push', '--quiet', 'origin', `HEAD:refs/heads/${pull.headRef}`]);
    const sha = (await git(path, ['rev-parse', 'HEAD'])).trim();
    return {
      outcome: 'pushed',
      detail: mode === 'merge' ? 'merged the base and regenerated lockfiles' : 'applied fixes',
      sha,
    } as PushOutcome;
  } finally {
    await git(root, ['worktree', 'remove', '--force', path]).catch(() => undefined);
  }
}

async function runFixes(path: string, { fix }: PushSettings): Promise<PushOutcome | undefined> {
  for (const command of fix)
    await sh('sh', ['-c', command], { cwd: path, maxBuffer: 64 * 1024 * 1024 });
  if (!(await git(path, ['status', '--porcelain'])).trim())
    return { outcome: 'unchanged', detail: 'the fix commands changed nothing' };
  await git(path, ['add', '-A']);
  await commit(path, ['-m', 'fix: apply tolva revise fixes']);
  return undefined;
}

async function mergeBase(
  path: string,
  baseRef: string,
  { lockfile }: PushSettings,
): Promise<PushOutcome | undefined> {
  const merged = await commit(path, [], ['merge', '--no-edit', `origin/${baseRef}`]).then(
    () => true,
    () => false,
  );
  if (merged) return undefined;
  const conflicted = (await git(path, ['diff', '--name-only', '--diff-filter=U']))
    .split('\n')
    .filter(Boolean);
  if (!lockfile || conflicted.length === 0 || !conflicted.every((file) => lockfiles.test(file))) {
    await git(path, ['merge', '--abort']).catch(() => undefined);
    return {
      outcome: 'conflict',
      detail: `conflicts in ${conflicted.join(', ') || 'the merge'} need a person`,
    };
  }
  await git(path, ['checkout', '--ours', '--', ...conflicted]);
  await sh('sh', ['-c', lockfile], { cwd: path, maxBuffer: 64 * 1024 * 1024 });
  await git(path, ['add', '-A']);
  await commit(path, ['--no-edit']);
  return undefined;
}

function commit(path: string, args: string[], command: string[] = ['commit']) {
  return git(path, ['-c', 'commit.gpgsign=false', ...command, ...args], { env: botIdentity });
}
