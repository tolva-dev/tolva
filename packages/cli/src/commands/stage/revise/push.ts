import { rm } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import type { Agent } from '@tolva/agents';
import type { IsTestFile } from '@tolva/core';
import type { GitAuthor, PullRequestDetails } from '@tolva/forge';
import type { FailedLog } from '@tolva/runtime/forge/ci-logs.ts';
import { fetchOrigin } from '@tolva/runtime/git/fetch.ts';
import { git } from '@tolva/runtime/git/git.ts';
import type { TaskBudgets } from '@tolva/runtime/limits/budget.ts';
import { tempDir } from '@tolva/runtime/storage/temp.ts';
import { resolveByAgent, type EditRecord, type Revision } from './agent-edits.ts';
import { runTests } from './agent-repair.ts';
import { runFixes } from './fix-repair.ts';
import { regenerateConfigs } from './regenerate-config.ts';
import { commit, shell } from './worktree-git.ts';

/** `update` merges the base into a branch that is behind it; `merge` into one that conflicts. */
export type PushMode = 'fix' | 'merge' | 'update';

export interface PushSettings {
  fix: string[];
  lockfile: string | undefined;
  /** The lockfile names the registered ecosystems declare; their conflicts go to `lockfile`. */
  lockfiles: readonly string[];
  test: string | undefined;
  agent: Agent | undefined;
  author?: GitAuthor | undefined;
  /** Which paths are tests, so an agent's repair that weakens them is refused. */
  isTest: IsTestFile;
  /** `owner/name`, for the agent's task. */
  repository: string;
  /** The agent tasks' budgets from the config; none without it. */
  budgets?: TaskBudgets | undefined;
  /** The command's environment, which says whether the daemon fetched the clone this pass. */
  env?: Record<string, string | undefined>;
  /** The names of the failing checks on the head. */
  checks: readonly string[];
  /** The failing checks' CI job logs, already redacted. */
  logs: readonly FailedLog[];
}

/** The settings plus what the agent's tasks are about, and where their records are collected. */
export interface Preparing extends PushSettings {
  revision: Revision;
  edits: EditRecord[];
  /** A scratch directory outside the worktree, removed with it. */
  scratch: string;
  /** The checks whose logs the agent was given. */
  read: string[];
}

export interface PushOutcome {
  /** `ready`: a commit to push is in the repository's object store; the writer pushes it. */
  outcome: 'ready' | 'unchanged' | 'conflict' | 'moved' | 'unfixed' | 'blocked' | 'declined';
  detail: string;
  sha?: string;
  /** The agent's edit call, when one ran. */
  edit?: EditRecord;
  /** The checks whose CI job logs the agent was given. */
  logs?: string[];
}

/** Prepares the repair in a temporary worktree and leaves the commit for the writer to push. */
export async function pushRepair(
  root: string,
  pull: PullRequestDetails,
  mode: PushMode,
  settings: PushSettings,
): Promise<PushOutcome> {
  const revision = { repository: settings.repository, head: pull.headSha, base: pull.baseSha };
  const scratch = await tempDir('revise-');
  const preparing: Preparing = { ...settings, revision, edits: [], scratch, read: [] };
  const outcome = await prepare(root, pull, mode, preparing);
  const [edit] = preparing.edits;
  const logs = preparing.read.length > 0 ? { logs: preparing.read } : {};
  return edit ? { ...outcome, edit, ...logs } : { ...outcome, ...logs };
}

async function prepare(
  root: string,
  pull: PullRequestDetails,
  mode: PushMode,
  settings: Preparing,
) {
  const path = join(settings.scratch, 'tree');
  const ref = `refs/tolva/revise/${pull.number}`;
  const refspecs = [`+refs/heads/${pull.headRef}:${ref}`, pull.baseRef];
  await fetchOrigin(root, refspecs, settings.env ? { env: settings.env } : {});
  const baseHead = (await git(root, ['rev-parse', '--verify', `origin/${pull.baseRef}`])).trim();
  await git(root, ['worktree', 'add', '--detach', '--quiet', path, ref]);
  try {
    if ((await git(path, ['rev-parse', 'HEAD'])).trim() !== pull.headSha) {
      return { outcome: 'moved', detail: 'the branch moved' } satisfies PushOutcome;
    }
    const prepared =
      mode === 'fix'
        ? await runFixes(path, settings)
        : await mergeBase(path, { ref: pull.baseRef, sha: baseHead }, settings);
    if (prepared) return prepared;
    const sha = (await git(path, ['rev-parse', 'HEAD'])).trim();
    return { outcome: 'ready', detail: readyDetail[mode], sha } satisfies PushOutcome;
  } finally {
    await git(root, ['worktree', 'remove', '--force', path]).catch(() => undefined);
    await rm(dirname(path), { recursive: true, force: true });
  }
}

const readyDetail: Record<PushMode, string> = {
  fix: 'applied fixes',
  merge: 'merged the base and resolved its conflicts',
  update: 'merged the base so the checks run against it',
};

async function mergeBase(
  path: string,
  base: { ref: string; sha: string },
  settings: Preparing,
): Promise<PushOutcome | undefined> {
  const merged = await commit(
    path,
    settings.author,
    [],
    ['merge', '--no-edit', '-m', `Merge remote-tracking branch 'origin/${base.ref}'`, base.sha],
  ).then(
    () => true,
    () => false,
  );
  if (merged) return undefined;
  const conflicted = (await git(path, ['diff', '--name-only', '--diff-filter=U']))
    .split('\n')
    .filter(Boolean);
  const failure = await resolveConflicts(path, conflicted, settings);
  if (failure) {
    await git(path, ['merge', '--abort']).catch(() => undefined);
    return failure;
  }
  await git(path, ['add', '-A']);
  await commit(path, settings.author, ['--no-edit']);
  return undefined;
}

async function resolveConflicts(
  path: string,
  conflicted: string[],
  settings: Preparing,
): Promise<PushOutcome | undefined> {
  const isLock = (file: string) => settings.lockfiles.includes(file.split('/').at(-1) ?? file);
  const regenerated = await regenerateConfigs(path, conflicted);
  const left = conflicted.filter((file) => !regenerated.includes(file));
  const locks = left.filter(isLock);
  const sources = left.filter((file) => !isLock(file));
  const unresolvable =
    (locks.length > 0 && !settings.lockfile) || (sources.length > 0 && !settings.agent);
  if (conflicted.length === 0 || unresolvable) {
    return {
      outcome: 'conflict',
      detail: `conflicts in ${left.join(', ') || 'the merge'} need a person`,
    } as const;
  }
  if (sources.length > 0 && settings.agent) {
    const { agent, revision, budgets } = settings;
    const resolved = await resolveByAgent(path, agent, sources, { revision, budgets });
    settings.edits.push(resolved.record);
    if (resolved.failure) return resolved.failure;
  }
  if (locks.length > 0 && settings.lockfile) {
    await git(path, ['checkout', '--ours', '--', ...locks]);
    await shell(path, settings.lockfile);
  }
  if (!settings.test) return undefined;
  return (await runTests(path, settings.test)).ok
    ? undefined
    : ({ outcome: 'conflict', detail: 'the tests fail after resolving the conflicts' } as const);
}
