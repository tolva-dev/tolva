import { execFileSync } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parsePorcelain } from './blame.ts';
import { nodeFileSystem } from './filesystem.ts';
import { gitFileSystem } from './git-filesystem.ts';
import { temporaryDirectory } from '../temporary.fixtures.ts';

const a = 'a'.repeat(40);
const b = 'b'.repeat(40);
const identity = ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false'];

async function repository() {
  const root = await temporaryDirectory('tolva-blame-');
  const git = (date: string, ...args: string[]) =>
    execFileSync('git', [...identity, ...args], {
      cwd: root,
      stdio: 'ignore',
      env: { ...process.env, GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date },
    });
  git('2020-01-01T00:00:00Z', 'init', '-q', '-b', 'main');
  await writeFile(join(root, 'x.ts'), 'one\n');
  git('2020-01-01T00:00:00Z', 'add', '.');
  git('2020-01-01T00:00:00Z', 'commit', '-qm', 'one');
  await writeFile(join(root, 'x.ts'), 'one\ntwo\n');
  git('2022-01-01T00:00:00Z', 'commit', '-qam', 'two');
  await writeFile(join(root, 'x.ts'), 'one\ntwo\nthree\n');
  return root;
}

describe('parsePorcelain', () => {
  it.each([
    ['empty output', '', []],
    [
      'headers once per commit',
      `${a} 1 1 1\nauthor x\nauthor-time 100\n\tone\n${b} 1 2 2\nauthor-time 200\n\ttwo\n${a} 2 4\n\tfour\n${b} 2 3\n\tthree\n`,
      [
        { line: 1, time: 100 },
        { line: 2, time: 200 },
        { line: 4, time: 100 },
        { line: 3, time: 200 },
      ],
    ],
  ])('%s', (_, output, expected) => {
    expect(parsePorcelain(output)).toEqual(expected);
  });
});

describe('blame', () => {
  it('dates lines of a commit and of the working tree', async () => {
    const root = await repository();
    const committed = await gitFileSystem(root, 'main~1');
    expect(await committed.blame?.('x.ts')).toEqual([{ line: 1, time: 1577836800 }]);
    expect(await committed.blame?.('missing.ts')).toBeUndefined();
    const working = (await nodeFileSystem(root).blame?.('x.ts')) ?? [];
    expect(working.slice(0, 2)).toEqual([
      { line: 1, time: 1577836800 },
      { line: 2, time: 1640995200 },
    ]);
    expect(working[2]?.time).toBeGreaterThan(1640995200);
  });

  it('has no history for untracked files', async () => {
    const root = await repository();
    await writeFile(join(root, 'new.ts'), 'x\n');
    expect(await nodeFileSystem(root).blame?.('new.ts')).toBeUndefined();
  });
});
