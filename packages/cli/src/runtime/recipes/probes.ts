import { execFile } from 'node:child_process';
import { copyFile, mkdir } from 'node:fs/promises';
import { dirname, isAbsolute, join, normalize } from 'node:path';
import { promisify } from 'node:util';
import type { IsTestFile, TestRun } from '@tolva/core';
import { git } from '../git/git.ts';
import { withDependencies } from '../git/dependencies.ts';
import { withWorktree } from '../git/worktree.ts';
import type { StepProbes } from './run.ts';

export interface ProbeSetup {
  /** The commit the work started from. */
  base: string;
  /** The repository's test command (`revise.test`), if any. */
  test: string | undefined;
  isTest: IsTestFile;
  /** The checkout whose installed dependencies the test runs get, linked for the run only. */
  checkout?: string | undefined;
}

const sh = promisify(execFile);
const outputTail = 30_000;
const notRun: TestRun = { ran: false, ok: true, output: '' };

/** Probes of the work's worktree at `path`: its changes since the base, and test runs on either side. */
export function worktreeProbes(path: string, setup: ProbeSetup): StepProbes {
  return {
    changed: () => changedSince(path, setup.base),
    isTest: setup.isTest,
    tests: (at, overlay = []) =>
      at === 'head' ? testsWith(path, setup) : testsOnBase(path, setup, overlay),
  };
}

async function changedSince(path: string, base: string): Promise<string[]> {
  const tracked = await git(path, ['diff', '--name-only', base]);
  const untracked = await git(path, ['ls-files', '--others', '--exclude-standard']);
  const files = `${tracked}\n${untracked}`.split('\n').filter(Boolean);
  return [...new Set(files)].sort();
}

async function testsOnBase(path: string, setup: ProbeSetup, overlay: readonly string[]) {
  if (!setup.test) return notRun;
  return withWorktree(path, setup.base, async (tree) => {
    await Promise.all(overlay.filter(inside).map((file) => copyInto(path, tree, file)));
    return testsWith(tree, setup);
  });
}

function testsWith(path: string, setup: ProbeSetup): Promise<TestRun> {
  if (!setup.checkout) return testsIn(path, setup.test);
  return withDependencies(setup.checkout, path, () => testsIn(path, setup.test));
}

async function testsIn(path: string, test: string | undefined): Promise<TestRun> {
  if (!test) return notRun;
  return sh('sh', ['-c', test], { cwd: path, maxBuffer: 64 * 1024 * 1024 }).then(
    ({ stdout, stderr }) => ({
      ran: true,
      ok: true,
      output: `${stdout}${stderr}`.slice(-outputTail),
    }),
    (error: { stdout?: string; stderr?: string; message: string }) => ({
      ran: true,
      ok: false,
      output: (`${error.stdout ?? ''}${error.stderr ?? ''}` || error.message).slice(-outputTail),
    }),
  );
}

async function copyInto(from: string, to: string, file: string): Promise<void> {
  await mkdir(dirname(join(to, file)), { recursive: true });
  await copyFile(join(from, file), join(to, file));
}

function inside(file: string): boolean {
  const normal = normalize(file);
  return !isAbsolute(normal) && normal !== '..' && !normal.startsWith('../');
}
