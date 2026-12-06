import { existsSync } from 'node:fs';
import { mkdir, readFile, readlink, symlink } from 'node:fs/promises';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { gitIn, repositoryWithRemote, writeFiles } from './git.fixtures.ts';
import { withDependencies } from './dependencies.ts';
import { withWorktree } from './worktree.ts';

describe('withDependencies', () => {
  it('links the checkout installed dependencies while it runs, then unlinks them', async () => {
    const { root } = await installedRepository();
    await withWorktree(root, 'HEAD', async (tree) => {
      const status = await withDependencies(root, tree, async () => {
        expect(await readFile(join(tree, 'node_modules/dep/index.js'), 'utf8')).toBe('dep\n');
        expect(await readFile(join(tree, 'node_modules/@s/pkg/index.js'), 'utf8')).toBe('s\n');
        expect(await readlink(join(tree, 'node_modules/ws'))).toBe('../packages/ws');
        expect(await readlink(join(tree, 'packages/ws/node_modules/dep'))).toBe(
          '../../../node_modules/dep',
        );
        return gitIn(tree)('status', '--porcelain');
      });
      expect(status).toBe('');
      expect(existsSync(join(tree, 'node_modules'))).toBe(false);
      expect(existsSync(join(tree, 'packages/ws/node_modules'))).toBe(false);
    });
    expect(await readFile(join(root, 'node_modules/dep/index.js'), 'utf8')).toBe('dep\n');
  });

  it('leaves a node_modules the tree already has alone', async () => {
    const { root } = await installedRepository();
    const ran = await withDependencies(root, root, async () => 'ran');
    expect(ran).toBe('ran');
    expect(await readFile(join(root, 'node_modules/dep/index.js'), 'utf8')).toBe('dep\n');
  });
});

async function installedRepository() {
  const repository = await repositoryWithRemote({
    '.gitignore': 'node_modules/\n',
    'packages/ws/index.js': 'ws\n',
  });
  const { root } = repository;
  await writeFiles(root, {
    'node_modules/dep/index.js': 'dep\n',
    'node_modules/@s/pkg/index.js': 's\n',
  });
  await symlink('../packages/ws', join(root, 'node_modules/ws'));
  await mkdir(join(root, 'packages/ws/node_modules'));
  await symlink('../../../node_modules/dep', join(root, 'packages/ws/node_modules/dep'));
  return repository;
}
