import { repositorySubject } from '@tolva/core';
import { describe, expect, it, vi } from 'vitest';
import { repositoryWithRemote } from '../git/git.fixtures.ts';
import type { Registry } from '../registry.ts';
import { temporaryDirectory } from '../temporary.fixtures.ts';
import { repositoryScope } from './measurements.ts';

const forge = (owns: boolean): Registry['forges'][number] => ({
  id: 'fake',
  matches: (url) => (owns && url.endsWith('remote.git') ? { owner: 'o', name: 'r' } : undefined),
  open: vi.fn(),
});

describe('repositoryScope', () => {
  it('names the repository by origin at HEAD', async () => {
    const { root, git } = await repositoryWithRemote({ 'a.txt': 'a' });
    expect(await repositoryScope(root, [forge(true)])).toEqual({
      repo: 'o/r',
      subject: repositorySubject,
      version: git('rev-parse', 'HEAD'),
    });
  });

  it.each([
    ['origin matches no forge', async () => (await repositoryWithRemote({ a: 'a' })).root, false],
    ['outside a repository', () => temporaryDirectory('tolva-scope-'), true],
  ])('is undefined when %s', async (_case, rootOf, owns) => {
    expect(await repositoryScope(await rootOf(), [forge(owns)])).toBeUndefined();
  });
});
