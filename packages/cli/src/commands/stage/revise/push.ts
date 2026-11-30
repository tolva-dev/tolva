import { execFile } from 'node:child_process';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import type { Agent } from '@tolva/agents';
import type { IsTestFile } from '@tolva/core';
import type { GitAuthor, PullRequestDetails } from '@tolva/forge';
import { botIdentity, git } from '../../../runtime/git/git.ts';
import {
  askAgent,
  conflictPrompt,
  fixPrompt,
  leftoverMarkers,
  runTests,
  tampering,
} from './agent-repair.ts';

const sh = promisify(execFile);
const lockfiles =
  /(^|\/)(pnpm-lock\.yaml|package-lock\.json|yarn\.lock|Gemfile\.lock|Cargo\.lock|composer\.lock|poetry\.lock)$/;

export type PushMode = 'fix' | 'merge';

export interface PushSettings {
  fix: string[];
  lockfile: string | undefined;
  test: string | undefined;
  agent: Agent | undefined;
  author?: GitAuthor | undefined;
  /** Which paths are tests, so an agent's repair that weakens them is refused. */
  isTest: IsTestFile;
}

export interface PushOutcome {
  /** `ready`: a commit to push is in the repository's object store; the writer pushes it. */
  outcome: 'ready' | 'unchanged' | 'conflict' | 'moved' | 'unfixed';
  detail: string;
  sha?: string;
}

/** Prepares the repair in a temporary worktree and leaves the commit for the writer to push. */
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
    if ((await git(path, ['rev-parse', 'HEAD'])).trim() !== pull.headSha) {
      return { outcome: 'moved', detail: 'the branch moved' } satisfies PushOutcome;
    }
    const prepared =
      mode === 'merge'
        ? await mergeBase(path, pull.baseRef, settings)
        : await runFixes(path, settings);
    if (prepared) return prepared;
    const sha = (await git(path, ['rev-parse', 'HEAD'])).trim();
    const detail =
      mode === 'merge' ? 'merged the base and resolved its conflicts' : 'applied fixes';
    return { outcome: 'ready', detail, sha } satisfies PushOutcome;
  } finally {
    await git(root, ['worktree', 'remove', '--force', path]).catch(() => undefined);
  }
}

async function runFixes(path: string, settings: PushSettings): Promise<PushOutcome | undefined> {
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

async function repairTests(
  path: string,
  { test, agent, isTest }: PushSettings,
): Promise<PushOutcome | undefined> {
  if (!test) return undefined;
  const before = await runTests(path, test);
  if (before.ok) return undefined;
  if (!agent)
    return { outcome: 'unfixed', detail: 'the tests still fail and no agent is available' };
  const failed = await askAgent(agent, path, fixPrompt(before.output));
  if (failed) return { outcome: 'unfixed', detail: failed };
  return verifyAgentChange(path, test, isTest);
}

async function verifyAgentChange(
  path: string,
  test: string,
  isTest: IsTestFile,
): Promise<PushOutcome | undefined> {
  const weakened = await tampering(path, isTest);
  if (weakened)
    return { outcome: 'unfixed', detail: `refused a change that weakens tests (${weakened})` };
  const after = await runTests(path, test);
  return after.ok
    ? undefined
    : { outcome: 'unfixed', detail: 'the tests still fail after the agent’s change' };
}

async function mergeBase(
  path: string,
  baseRef: string,
  settings: PushSettings,
): Promise<PushOutcome | undefined> {
  const merged = await commit(
    path,
    settings.author,
    [],
    ['merge', '--no-edit', `origin/${baseRef}`],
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

async function resolveConflicts(path: string, conflicted: string[], settings: PushSettings) {
  const locks = conflicted.filter((file) => lockfiles.test(file));
  const sources = conflicted.filter((file) => !lockfiles.test(file));
  const unresolvable =
    (locks.length > 0 && !settings.lockfile) || (sources.length > 0 && !settings.agent);
  if (conflicted.length === 0 || unresolvable) {
    return {
      outcome: 'conflict',
      detail: `conflicts in ${conflicted.join(', ') || 'the merge'} need a person`,
    } as const;
  }
  if (sources.length > 0 && settings.agent) {
    const failed = await askAgent(settings.agent, path, conflictPrompt(sources));
    const left = failed ? sources : await leftoverMarkers(path, sources);
    if (left.length > 0)
      return {
        outcome: 'conflict',
        detail: `conflicts in ${left.join(', ')} need a person`,
      } as const;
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
