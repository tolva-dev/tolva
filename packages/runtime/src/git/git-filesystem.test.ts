import { execFileSync } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { gitFileSystem } from './git-filesystem.ts';
import { temporaryDirectory } from '../temporary.fixtures.ts';
import { newlinePath, readsBoth, repositoryWithNewlinePath } from './git-filesystem.fixtures.ts';

const bigSize = 300_000;

async function repository() {
  const root = await temporaryDirectory('tolva-git-');
  const git = (...args: string[]) => execFileSync('git', args, { cwd: root, stdio: 'ignore' });
  git('init', '-q', '-b', 'main');
  await mkdir(join(root, 'a'));
  await writeFile(join(root, 'a', 'x.yml'), 'first');
  await writeFile(join(root, 'a', 'x.bin'), Buffer.from([0xff, 0x00, 0xfe]));
  await writeFile(join(root, 'big.txt'), 'x'.repeat(bigSize));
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
  await writeFile(join(root, 'a', 'x.yml'), 'second');
  return root;
}

describe('gitFileSystem', () => {
  it('reads files as they were at a revision', async () => {
    const root = await repository();
    const fs = await gitFileSystem(root, 'main');
    expect(await fs.read('a/x.yml')).toBe('first');
    expect(await fs.read('missing')).toBeUndefined();
    expect(await fs.glob('a/*.yml')).toEqual(['a/x.yml']);
  });

  it('reads bytes that are not text as they are stored', async () => {
    const root = await repository();
    const fs = await gitFileSystem(root, 'main');
    expect([...((await fs.readBytes?.('a/x.bin')) ?? [])]).toEqual([0xff, 0x00, 0xfe]);
    expect(await fs.readBytes?.('missing')).toBeUndefined();
  });

  it('reads many files at once and files larger than one pipe chunk', async () => {
    const root = await repository();
    const fs = await gitFileSystem(root, 'main');
    const reads = await Promise.all(Array.from({ length: 50 }, () => fs.read('a/x.yml')));
    expect(new Set(reads)).toEqual(new Set(['first']));
    expect((await fs.readBytes?.('big.txt'))?.length).toBe(bigSize);
  });

  it('reads paths relative to a subdirectory it is opened in', async () => {
    const root = await repository();
    const fs = await gitFileSystem(join(root, 'a'), 'main');
    expect(await fs.read('x.yml')).toBe('first');
    expect(await fs.glob('*.yml')).toEqual(['x.yml']);
  });

  it('reads a path with a newline as one file, not as two batch requests', async () => {
    const fs = await gitFileSystem(await repositoryWithNewlinePath(), 'main');
    expect(await fs.glob('*')).toEqual([newlinePath, 'other.txt'].sort());
    expect(await readsBoth(fs.read)).toEqual(['evil', 'other', 'evil']);
  });

  it('rejects revisions that do not exist', async () => {
    const root = await repository();
    await expect(gitFileSystem(root, 'nope')).rejects.toThrow('cannot resolve "nope" to a commit');
  });
});
