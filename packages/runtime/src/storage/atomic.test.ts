import { mkdir, readdir, readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { temporaryDirectory } from '../temporary.fixtures.ts';
import { writeFileAtomic } from './atomic.ts';

describe('writeFileAtomic', () => {
  it('leaves one whole version when writers race, and no temporary files', async () => {
    const dir = await temporaryDirectory('tolva-atomic-');
    const path = join(dir, 'nested', 'entry.json');
    const versions = ['a', 'b', 'c', 'd'].map((letter) => letter.repeat(100_000));
    await Promise.all(versions.map((content) => writeFileAtomic(path, content, { mode: 0o600 })));
    expect(versions).toContain(await readFile(path, 'utf8'));
    expect(await readdir(join(dir, 'nested'))).toEqual(['entry.json']);
    expect((await stat(path)).mode & 0o777).toBe(0o600);
  });

  it('removes its temporary file when the rename fails', async () => {
    const dir = await temporaryDirectory('tolva-atomic-');
    await mkdir(join(dir, 'taken'));
    await expect(writeFileAtomic(join(dir, 'taken'), 'x')).rejects.toThrow();
    expect(await readdir(dir)).toEqual(['taken']);
  });
});
