import { describe, expect, it, vi } from 'vitest';
import { gitFileSystem } from './git-filesystem.ts';
import { readsBoth, repositoryWithNewlinePath } from './git-filesystem.fixtures.ts';

vi.mock('./git-version.ts', () => ({ batchTakesNul: async () => false }));

describe('gitFileSystem with a git older than 2.41', () => {
  it('reads a path with a newline through its own git show', async () => {
    const fs = await gitFileSystem(await repositoryWithNewlinePath(), 'main');
    expect(await readsBoth(fs.read)).toEqual(['evil', 'other', 'evil']);
  });
});
