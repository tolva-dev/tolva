import { execFile } from 'node:child_process';
import { rm } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { promisify } from 'node:util';
import type { Agent } from '@tolva/agents';
import type { IsTestFile } from '@tolva/core';
import type { GitAuthor, PullRequestDetails } from '@tolva/forge';
import { fetchOrigin } from '../../../runtime/git/fetch.ts';
import { botIdentity, git } from '../../../runtime/git/git.ts';
import type { TaskBudgets } from '../../../runtime/limits/budget.ts';
import { repairByAgent, resolveByAgent, type EditRecord, type Revision } from './agent-edits.ts';
import { runTests } from './agent-repair.ts';
import { tempDir } from '../../../runtime/storage/temp.ts';

const sh = promisify(execFile);

export type PushMode = 'fix' | 'merge';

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
}

/** The settings plus what the agent's tasks are about, and where their records are collected. */
interface Preparing extends PushSettings {
  revision: Revision;
  edits: EditRecord[];
}

export interface PushOutcome {
  /** `ready`: a commit to push is in the repository's object store; the writer pushes it. */
  outcome: 'ready' | 'unchanged' | 'conflict' | 'moved' | 'unfixed' | 'blocked' | 'declined';
  detail: string;
  sha?: string;
  /** The agent's edit call, when one ran. */
  edit?: EditRecord;
}

/** Prepares the repair in a temporary worktree and leaves the commit for the writer to push. */
export async function pushRepair(
  root: string,
  pull: PullRequestDetails,
  mode: PushMode,
  settings: PushSettings,
): Promise<PushOutcome> {
  const revision = { repository: settings.repository, head: pull.headSha, base: pull.baseSha };
  const preparing: Preparing = { ...settings, revision, edits: [] };
  const outcome = await prepare(root, pull, mode, preparing);
  const [edit] = preparing.edits;
  return edit ? { ...outcome, edit } : outcome;
}

async function prepare(
  root: string,
  pull: PullRequestDetails,
  mode: PushMode,
  settings: Preparing,
) {
  const path = join(await tempDir('revise-'), 'tree');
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
      mode === 'merge'
        ? await mergeBase(path, { ref: pull.baseRef, sha: baseHead }, settings)
        : await runFixes(path, settings);
    if (prepared) return prepared;
    const sha = (await git(path, ['rev-parse', 'HEAD'])).trim();
    const detail =
      mode === 'merge' ? 'merged the base and resolved its conflicts' : 'applied fixes';
    return { outcome: 'ready', detail, sha } satisfies PushOutcome;
  } finally {
    await git(root, ['worktree', 'remove', '--force', path]).catch(() => undefined);
    await rm(dirname(path), { recursive: true, force: true });
  }
}

async function runFixes(path: string, settings: Preparing): Promise<PushOutcome | undefined> {
  const start = (await git(path, ['rev-parse', 'HEAD'])).trim();
  for (const command of settings.fix) await shell(path, command);
  await commitChanges(path, 'fix: apply tolva revise fixes', settings.author);
  const failure = await repairTests(path, settings);
  if (failure) return failure;
  await commitChanges(path, 'fix: repair failing tests', settings.author);
  if ((await git(path, ['rev-parse', 'HEAD'])).trim() === start) {
    return { outcome: 'unchanged', detail: 'the fixes changed nothing' };
  }
  return undefined;
}

async function commitChanges(path: string, message: string, author: GitAuthor | undefined) {
  if (!(await git(path, ['status', '--porcelain'])).trim()) return;
  await git(path, ['add', '-A']);
  await commit(path, author, ['-m', message]);
}

async function repairTests(path: string, settings: Preparing): Promise<PushOutcome | undefined> {
  const { test, agent } = settings;
  if (!test) return undefined;
  const before = await runTests(path, test);
  if (before.ok) return undefined;
  if (!agent)
    return { outcome: 'unfixed', detail: 'the tests still fail and no agent is available' };
  const repaired = await repairByAgent(path, agent, { ...settings, test }, before.output);
  settings.edits.push(repaired.record);
  return repaired.failure;
}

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
  const locks = conflicted.filter(isLock);
  const sources = conflicted.filter((file) => !isLock(file));
  const unresolvable =
    (locks.length > 0 && !settings.lockfile) || (sources.length > 0 && !settings.agent);
  if (conflicted.length === 0 || unresolvable) {
    return {
      outcome: 'conflict',
      detail: `conflicts in ${conflicted.join(', ') || 'the merge'} need a person`,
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

function shell(path: string, command: string) {
  return sh('sh', ['-c', command], { cwd: path, maxBuffer: 64 * 1024 * 1024 });
}

function commit(
  path: string,
  author: GitAuthor | undefined,
  args: string[],
  command: string[] = ['commit'],
) {
  const env = botIdentity(author);
  return git(path, ['-c', 'commit.gpgsign=false', ...command, ...args], { env });
}
