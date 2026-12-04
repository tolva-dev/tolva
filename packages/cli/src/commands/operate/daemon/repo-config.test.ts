import { describe, expect, it } from 'vitest';
import type { Config, OwnerConfig } from '../../../runtime/config/config.ts';
import {
  commitOnMain,
  repositoryWithRemote,
  writeFiles,
} from '../../../runtime/git/git.fixtures.ts';
import { proposeClaims, recordRuntime, recordsRuntime, releasePolicy } from './repo-config.ts';

describe('recordsRuntime', () => {
  it.each<[string, Config['repo'], OwnerConfig | undefined, boolean]>([
    ['no config', undefined, undefined, false],
    ['the repository opts in', { record: { runtime: true } }, undefined, true],
    ['the repository opts out', { record: { runtime: false } }, undefined, false],
    ['the owner allows it', { record: { runtime: true } }, { runtime: { record: true } }, true],
    [
      'the owner allows runtime elsewhere',
      { record: { runtime: true } },
      { runtime: { local: true } },
      true,
    ],
    ['the owner vetoes it', { record: { runtime: true } }, { runtime: { record: false } }, false],
    ['the owner alone cannot opt in', {}, { runtime: { record: true } }, false],
  ])('%s', (_name, repo, owner, expected) => {
    expect(recordsRuntime(repo, owner)).toBe(expected);
  });
});

describe('recordRuntime', () => {
  const optIn = { '.tolva/config.yml': 'record:\n  runtime: true\n' };

  it('reads the opt-in from the default branch, not from what the clone has checked out', async () => {
    const { root, git } = await repositoryWithRemote({ 'a.txt': 'a\n' });
    git('remote', 'set-head', 'origin', 'main');
    git('checkout', '-qb', 'pull');
    await writeFiles(root, optIn);
    git('add', '.');
    git('commit', '-qm', 'opt in from a pull request');
    expect(await recordRuntime(root, undefined)).toBe(false);
    git('checkout', '-q', 'main');
    await commitOnMain(root, optIn);
    git('fetch', '-q', 'origin');
    expect(await recordRuntime(root, undefined)).toBe(true);
    expect(await recordRuntime(root, { runtime: { record: false } })).toBe(false);
  });
});

describe('default-branch opt-ins', () => {
  async function cloneWith(config?: string) {
    const files = config === undefined ? {} : { '.tolva/config.yml': config };
    const { root, git } = await repositoryWithRemote({ 'a.txt': 'a\n', ...files });
    git('remote', 'set-head', 'origin', 'main');
    return root;
  }

  it('reads the release policy and the claim proposals', async () => {
    const root = await cloneWith('release:\n  changes: 1\nfeatures:\n  propose: true\n');
    expect(await releasePolicy(root)).toMatchObject({ changes: 1 });
    expect(await proposeClaims(root)).toBe(true);
  });

  it('opts in to neither without a config', async () => {
    const root = await cloneWith();
    expect(await releasePolicy(root)).toBeUndefined();
    expect(await proposeClaims(root)).toBe(false);
  });
});
