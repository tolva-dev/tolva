import { execFileSync } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { temporaryDirectory } from '../temporary.fixtures.ts';

const identity = ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false'];

export function gitIn(root: string) {
  return (...args: string[]) =>
    execFileSync('git', [...identity, ...args], {
      cwd: root,
      encoding: 'utf8',
      stdio: 'pipe',
    }).trim();
}

export async function repositoryWithRemote(files: Record<string, string>) {
  const base = await temporaryDirectory('tolva-repo-');
  const remote = join(base, 'remote.git');
  const root = join(base, 'work');
  execFileSync('git', ['init', '-q', '--bare', '-b', 'main', remote]);
  execFileSync('git', ['clone', '-q', remote, root], { stdio: 'ignore' });
  const git = gitIn(root);
  git('config', 'user.name', 't');
  git('config', 'user.email', 't@t');
  git('config', 'commit.gpgsign', 'false');
  await writeFiles(root, files);
  git('add', '.');
  git('commit', '-qm', 'initial');
  git('push', '-q', 'origin', 'main');
  return { root, remote, git };
}

export async function writeFiles(root: string, files: Record<string, string>) {
  for (const [path, content] of Object.entries(files)) {
    await mkdir(dirname(join(root, path)), { recursive: true });
    await writeFile(join(root, path), content);
  }
}

/**
 * Commits `change` on a `feature` branch and pushes it as the head of pull request 5, then
 * switches back to main: the head commit.
 */
export async function pushPullRequest(root: string, change: Record<string, string>) {
  const git = gitIn(root);
  git('switch', '-q', '-c', 'feature');
  await writeFiles(root, change);
  git('add', '.');
  git('commit', '-qm', 'change');
  git('push', '-q', 'origin', 'HEAD:refs/pull/5/head');
  const head = git('rev-parse', 'HEAD');
  git('switch', '-q', 'main');
  return head;
}

/** Commits files on main and pushes them, as policy changes merged on the default branch. */
export async function commitOnMain(root: string, files: Record<string, string>) {
  const git = gitIn(root);
  await writeFiles(root, files);
  git('add', ...Object.keys(files));
  git('commit', '-q', '--allow-empty', '-m', 'policy');
  git('push', '-q', 'origin', 'HEAD:main');
}
