import { execFileSync } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { parseUnifiedDiff, type Module } from '@tolva/core';
import { describe, expect, it } from 'vitest';
import { ignoreFindings } from './ignores.ts';
import { temporaryDirectory } from '../../../runtime/temporary.fixtures.ts';

const module: Module = {
  id: 'tool',
  summary: 'a tool',
  appliesTo: () => true,
  providers: [],
  rules: [],
  ignoreFiles: [
    { tool: 'tool', paths: ['.toolignore'], entries: (text) => text.split('\n').filter(Boolean) },
  ],
};

async function change(files: Record<string, [string, string]>) {
  const root = await temporaryDirectory('tolva-ignores-');
  const git = (...args: string[]) =>
    execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], {
      cwd: root,
      encoding: 'utf8',
    });
  const commit = async (side: 0 | 1) => {
    await Promise.all(
      Object.entries(files).map(([path, texts]) => writeFile(join(root, path), texts[side])),
    );
    git('add', '.');
    git('-c', 'commit.gpgsign=false', 'commit', '-qm', String(side));
    return git('rev-parse', 'HEAD').trim();
  };
  git('init', '-q', '-b', 'main');
  const base = await commit(0);
  const head = await commit(1);
  return { root, base, head, files: parseUnifiedDiff(git('diff', '--no-color', base, head)) };
}

describe('ignoreFindings', () => {
  it('reads changed ignore files at base and head', async () => {
    const { root, base, head, files } = await change({
      '.toolignore': ['a\n', 'a\nb\n'],
      'src.ts': ['1\n', '2\n'],
    });
    expect(await ignoreFindings(root, { base, head }, files, { modules: [module] })).toEqual([
      { check: 'ignores-added', path: '.toolignore', message: 'adds tool ignores: `b`' },
    ]);
  });
});
