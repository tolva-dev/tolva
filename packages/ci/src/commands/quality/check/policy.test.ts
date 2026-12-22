import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkCommand } from './index.ts';
import { fakeIo } from '@tolva/runtime/cli/io.fixtures.ts';
import { run } from '@tolva/runtime/cli/run.ts';
import { commitOnMain, repositoryWithRemote, writeFiles } from '@tolva/runtime/git/git.fixtures.ts';
import { basePolicy, defaultPolicy, revisionPolicy } from '@tolva/runtime/config/policy.ts';
import { temporaryDirectory } from '@tolva/runtime/temporary.fixtures.ts';

const marker = `
import { writeFileSync } from 'node:fs';
writeFileSync(new URL('./ran', import.meta.url), '');
export default { name: 'head', agents: [{ id: 'head', command: 'head', create: () => ({}) }] };
`;
const optIn = 'modules:\n  unused:\n    runRepositoryConfigs: true\n';
const withPlugin = `plugins: [./plugin.mjs]\n${optIn}`;

/** A branch whose own head adds a plugin and opts in, checked out over a default branch without either. */
async function changeAddingPlugin() {
  const repo = await repositoryWithRemote({ 'README.md': '' });
  repo.git('switch', '-q', '-c', 'feature');
  await writeFiles(repo.root, { 'plugin.mjs': marker, '.tolva/config.yml': withPlugin });
  repo.git('add', '.');
  repo.git('commit', '-qm', 'opt in');
  return repo;
}

async function checkIn(root: string, ...argv: string[]) {
  const config = await readFile(join(root, '.tolva/config.yml'), 'utf8');
  const io = fakeIo({ [join(root, '.tolva/config.yml')]: config }, { cwd: root });
  return run(['check', ...argv], [checkCommand([])] as never, io);
}

describe('policy of a change', () => {
  it('does not load a plugin or an opt-in a change adds in its own head', async () => {
    const { root } = await changeAddingPlugin();
    expect(await checkIn(root, '--diff', 'main')).toBe(0);
    expect(existsSync(join(root, 'ran'))).toBe(false);
    await checkIn(root);
    expect(existsSync(join(root, 'ran'))).toBe(true);
  });

  it('reads the base branch config, not the working tree one', async () => {
    const { root } = await changeAddingPlugin();
    const ctx = { cwd: root, config: { repo: { plugins: ['./plugin.mjs'] } } } as never;
    expect((await basePolicy(ctx, 'main')).config.repo).toBeUndefined();
    expect((await revisionPolicy(ctx, 'HEAD')).config.repo?.plugins).toEqual(['./plugin.mjs']);
    const forge = { defaultBranch: async () => 'main' };
    expect((await defaultPolicy(ctx, forge)).config.repo).toBeUndefined();
    await commitOnMain(root, { '.tolva/config.yml': optIn });
    const merged = await defaultPolicy(ctx, forge);
    expect(merged.config.repo?.modules).toEqual({ unused: { runRepositoryConfigs: true } });
  });

  it('keeps the working tree config outside a git repository', async () => {
    const ctx = { cwd: await temporaryDirectory('tolva-policy-'), config: {} } as never;
    expect(await basePolicy(ctx, 'main')).toBe(ctx);
    expect(await revisionPolicy(ctx, 'main')).toBe(ctx);
  });
});
