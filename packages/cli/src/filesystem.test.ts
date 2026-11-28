import { mkdtemp, mkdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { nodeFileSystem } from './filesystem.ts';

describe('nodeFileSystem', () => {
  it('reads files, returns undefined for missing ones, and globs relative paths', async () => {
    const root = await mkdtemp(join(tmpdir(), 'tolva-'));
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
