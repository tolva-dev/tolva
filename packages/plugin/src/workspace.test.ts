import { describe, expect, it } from 'vitest';
import { memoryFs } from './testing/fs.ts';
import { memberDirectories } from './workspace.ts';

const fs = memoryFs({
  'package.json': '{}',
  'packages/a/package.json': '{}',
  'packages/b/package.json': '{}',
  'packages/b/src/index.ts': '',
  'packages/legacy/package.json': '{}',
  'tools/x/README.md': '',
});

describe('memberDirectories', () => {
  it.each([
    { globs: ['packages/*'], expected: ['packages/a', 'packages/b', 'packages/legacy'] },
    { globs: ['./packages/*/', '!packages/legacy'], expected: ['packages/a', 'packages/b'] },
    { globs: ['.', 'tools/*'], expected: [] },
    { globs: [], expected: [] },
  ])('finds $expected for $globs', async ({ globs, expected }) => {
    expect(await memberDirectories(fs, globs, 'package.json')).toEqual(expected);
  });
});
