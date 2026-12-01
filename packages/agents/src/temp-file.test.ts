import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { withTempFile } from './temp-file.ts';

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
