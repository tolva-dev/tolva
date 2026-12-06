import { execFileSync } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { temporaryDirectory } from '../temporary.fixtures.ts';

/** A path with a newline that, read as two batch requests, would name `other.txt`. */
export const newlinePath = 'evil\nother.txt';

/** A committed repository holding `other.txt` and a file whose name contains a newline. */
export async function repositoryWithNewlinePath(): Promise<string> {
  const root = await temporaryDirectory('tolva-git-newline-');
  const git = (...args: string[]) => execFileSync('git', args, { cwd: root, stdio: 'ignore' });
  git('init', '-q', '-b', 'main');
  await writeFile(join(root, 'other.txt'), 'other');
  await writeFile(join(root, newlinePath), 'evil');
  git('add', '.');
  git(
    '-c',
    'user.name=t',
    '-c',
    'user.email=t@t',
    '-c',
    'commit.gpgsign=false',
    'commit',
    '-qm',
    'one',
  );
  return root;
}

/** Reads both files; each must come back with its own content. */
export async function readsBoth(read: (path: string) => Promise<string | undefined>) {
  return Promise.all([read(newlinePath), read('other.txt'), read(newlinePath)]);
}
