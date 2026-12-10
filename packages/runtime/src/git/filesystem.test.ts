import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { nodeFileSystem } from './filesystem.ts';
import { temporaryDirectory } from '../temporary.fixtures.ts';

describe('nodeFileSystem', () => {
  it('reads files, returns undefined for missing ones, and globs relative paths', async () => {
    const root = await temporaryDirectory('tolva-');
    await mkdir(join(root, 'a'));
    await writeFile(join(root, 'a', 'x.yml'), 'x');
    await writeFile(join(root, 'a', 'y.yaml'), 'y');
    const fs = nodeFileSystem(root);
    expect(await fs.read('a/x.yml')).toBe('x');
    expect(await fs.read('missing')).toBeUndefined();
    expect(await fs.read('a')).toBeUndefined();
    expect(await fs.glob('a/*.{yml,yaml}')).toEqual(['a/x.yml', 'a/y.yaml']);
  });
});

describe('nodeFileSystem in a git repository', () => {
  it('globs what git would commit: tracked and untracked files, not ignored ones', async () => {
    const { repositoryWithRemote, writeFiles } = await import('./git.fixtures.ts');
    const { root } = await repositoryWithRemote({
      '.gitignore': '.env\ntarget/\n',
      'src/a.ts': '',
    });
    await writeFiles(root, {
      'src/b.ts': '',
      '.env': 'SECRET=1',
      'target/out.ts': '',
      '.github/ci.yml': '',
    });
    const fs = nodeFileSystem(root);
    expect(await fs.glob('**/*.ts')).toEqual(['src/a.ts', 'src/b.ts']);
    expect(await fs.glob('**/.*')).toEqual(['.gitignore']);
    expect(await fs.glob('.*/**/*')).toEqual(['.github/ci.yml']);
    expect(await fs.read('.env')).toBe('SECRET=1');
  });
});
