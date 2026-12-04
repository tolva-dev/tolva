import { existsSync, readFileSync } from 'node:fs';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { useTempDirs, withTempFile } from './temp-file.ts';

describe('withTempFile', () => {
  it('passes a file with the content and removes it afterwards', async () => {
    let seen = '';
    const path = await withTempFile('s.md', 'hello', async (file) => {
      seen = readFileSync(file ?? '', 'utf8');
      return file;
    });
    expect(seen).toBe('hello');
    expect(existsSync(path ?? '')).toBe(false);
  });

  it('passes no path without content', async () => {
    expect(await withTempFile('s.md', undefined, async (file) => file)).toBeUndefined();
  });
});

describe('useTempDirs', () => {
  it('puts the files in the directories the factory makes', async () => {
    const made: string[] = [];
    useTempDirs(async (prefix) => {
      const dir = await mkdtemp(join(tmpdir(), `factory-${prefix}`));
      made.push(dir);
      return dir;
    });
    const path = await withTempFile('s.md', 'x', async (file) => file);
    expect(path?.startsWith(made[0] ?? '-')).toBe(true);
    expect(existsSync(made[0] ?? '')).toBe(false);
  });
});
