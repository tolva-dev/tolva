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
    const open = [{ number: 4, headSha: 'a', headRef: 'tolva/release/next', draft: false }];
    const forge = fakeForge({ openPullRequests: vi.fn(async () => open) });
    expect(await releaseWork(root, forge, { policy: {}, ecosystems })).toBe(false);
  });
});
