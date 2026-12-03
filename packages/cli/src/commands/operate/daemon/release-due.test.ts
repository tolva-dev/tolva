import { releaseMarker } from '@tolva/core';
import { describe, expect, it, vi } from 'vitest';
import { fakeForge } from '../../../runtime/forge/forge.fixtures.ts';
import { repositoryWithRemote, writeFiles } from '../../../runtime/git/git.fixtures.ts';
import { releaseWork } from './release-due.ts';

async function clone() {
  const repo = await repositoryWithRemote({ 'src/a.ts': 'export const a = 1;\n' });
  repo.git('-c', 'tag.gpgSign=false', 'tag', 'v1.0.0');
  await writeFiles(repo.root, { 'src/a.ts': 'export const a = 2;\n', 'docs/a.md': 'x\ny\nz\n' });
  repo.git('add', '.');
  repo.git('commit', '-qm', 'fix(security): escape names');
  repo.git('push', '-q', '--tags', 'origin', 'main');
  repo.git('remote', 'set-head', 'origin', 'main');
  return repo;
}

const ecosystems: never[] = [];

describe('releaseWork', () => {
  it('is due for a security fix, but not while the default branch is red', async () => {
    const { root } = await clone();
    expect(await releaseWork(root, fakeForge(), { policy: {}, ecosystems })).toBe(true);
    const failing = [{ name: 'ci', conclusion: 'failure' as const }];
    const red = fakeForge({ checks: vi.fn(async () => failing) });
    expect(await releaseWork(root, red, { policy: {}, ecosystems })).toBe(false);
  });

  it('counts product lines against the threshold and never runs without a policy', async () => {
    const { root } = await clone();
    const quiet = { security: false, lines: 3 };
    expect(await releaseWork(root, fakeForge(), { policy: quiet, ecosystems })).toBe(false);
    expect(
      await releaseWork(root, fakeForge(), { policy: { ...quiet, lines: 2 }, ecosystems }),
    ).toBe(true);
    expect(await releaseWork(root, fakeForge(), { policy: undefined, ecosystems })).toBe(false);
  });

  it('waits while a candidate is open', async () => {
    const { root } = await clone();
    const next = { number: 4, headSha: 'a', headRef: 'tolva/release/next', draft: false };
    const open = (headRepo: string) => vi.fn(async () => [{ ...next, headRepo }]);
    const forge = fakeForge({ openPullRequests: open('o/r') });
    expect(await releaseWork(root, forge, { policy: {}, ecosystems })).toBe(false);
    const fork = fakeForge({ openPullRequests: open('fork/r') });
    expect(await releaseWork(root, fork, { policy: {}, ecosystems })).toBe(true);
  });

  it('tags a merged candidate only from the repository’s own release branch', async () => {
    const { root, git } = await clone();
    const quiet = { security: false, lines: 100 };
    const body = releaseMarker({ version: '1.1.0', since: 'v1.0.0' });
    const merged = (headRepo: string) =>
      vi.fn(async () => [
        {
          ...{ number: 8, headRef: 'tolva/release/next', headRepo, body, merged: true },
          ...{ closedAt: '2026-12-01T00:00:00Z', mergeCommit: git('rev-parse', 'HEAD') },
        },
      ]);
    const own = fakeForge({ closedPullRequests: merged('o/r') });
    expect(await releaseWork(root, own, { policy: quiet, ecosystems })).toBe(true);
    const fork = fakeForge({ closedPullRequests: merged('fork/r') });
    expect(await releaseWork(root, fork, { policy: quiet, ecosystems })).toBe(false);
  });
});
