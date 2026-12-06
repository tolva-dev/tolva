import { chmod, mkdir, writeFile } from 'node:fs/promises';
import { delimiter, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { onPath, pathLaunch } from './executable.ts';
import { contentSha256 } from './prebuilt.fixtures.ts';
import { temporaryDirectory } from '../temporary.fixtures.ts';

async function bin(files: Record<string, number>): Promise<string> {
  const dir = await temporaryDirectory('tolva-path-');
  await Promise.all(
    Object.entries(files).map(async ([name, mode]) => {
      await mkdir(join(dir, name, '..'), { recursive: true });
      await writeFile(join(dir, name), name);
      await chmod(join(dir, name), mode);
    }),
  );
  return dir;
}

describe('pathLaunch', () => {
  it('starts the name and records the SHA-256 of the first executable on the PATH', async () => {
    const [first, second] = [await bin({ a: 0o644 }), await bin({ a: 0o755 })];
    const env = { PATH: [first, second].join(delimiter) };
    expect(await onPath('a', env)).toBe(join(second, 'a'));
    expect(await pathLaunch('a', env)).toEqual({
      command: 'a',
      prefix: [],
      sha256: contentSha256('', 'a'),
    });
  });

  it('has no SHA-256 when the PATH has no such executable', async () => {
    expect(await pathLaunch('absent', { PATH: await bin({}) })).toEqual({
      command: 'absent',
      prefix: [],
    });
  });
});
