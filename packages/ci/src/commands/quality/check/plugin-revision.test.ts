import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkCommand } from './index.ts';
import { fakeIo } from '@tolva/runtime/cli/io.fixtures.ts';
import { run } from '@tolva/runtime/cli/run.ts';
import { basePolicy } from '@tolva/runtime/config/policy.ts';
import { commitOnMain, repositoryWithRemote, writeFiles } from '@tolva/runtime/git/git.fixtures.ts';
import { loadRegistry } from '@tolva/runtime/plugins.ts';
import {
  materializePlugin,
  releasePluginRevisions,
} from '@tolva/runtime/plugin-revision/materialize.ts';

/** A plugin that leaves `ran-<version>` in `root` when imported; its version comes from a helper. */
const plugin = (root: string) => `
import { writeFileSync } from 'node:fs';
import { version } from './lib/version.mjs';
writeFileSync(${JSON.stringify(root)} + '/ran-' + version, '');
export default { name: 'marker', agents: [{ id: 'marker-' + version, command: 'm', create: () => ({}) }] };
`;
const version = (name: string) => `export const version = '${name}';\n`;
const config = 'plugins: [./plugin.mjs]\n';

/** A pull request checkout whose head rewrites the plugin the default branch opted into. */
async function checkoutChangingPlugin() {
  const repo = await repositoryWithRemote({ README: '' });
  await commitOnMain(repo.root, {
    '.tolva/config.yml': config,
    'plugin.mjs': plugin(repo.root),
    'lib/version.mjs': version('base'),
  });
  repo.git('switch', '-q', '-c', 'feature');
  await writeFiles(repo.root, { 'lib/version.mjs': version('head') });
  repo.git('commit', '-qam', 'swap the plugin');
  return repo;
}

async function checkIn(root: string, ...argv: string[]) {
  const source = await readFile(join(root, '.tolva/config.yml'), 'utf8');
  const io = fakeIo({ [join(root, '.tolva/config.yml')]: source }, { cwd: root });
  return run(['check', ...argv], [checkCommand([])] as never, io);
}

const agentIds = async (ctx: never) => (await loadRegistry(ctx)).agents.map((a) => a.id);

describe('repository plugins from a revision', () => {
  it('runs the base version under stage commands, the checkout under working-tree ones', async () => {
    const { root } = await checkoutChangingPlugin();
    const ctx = { cwd: root, config: { repo: { plugins: ['./plugin.mjs'] } } } as never;
    expect(await agentIds((await basePolicy(ctx, 'main')) as never)).toContain('marker-base');
    expect(existsSync(join(root, 'ran-base'))).toBe(true);
    expect(existsSync(join(root, 'ran-head'))).toBe(false);
    expect(await agentIds(ctx)).toContain('marker-head');
  });

  it('runs the base version under check --diff, the checkout under check', async () => {
    const { root } = await checkoutChangingPlugin();
    await checkIn(root, '--diff', 'main');
    expect(existsSync(join(root, 'ran-base'))).toBe(true);
    expect(existsSync(join(root, 'ran-head'))).toBe(false);
    await checkIn(root);
    expect(existsSync(join(root, 'ran-head'))).toBe(true);
  });

  it('refuses a plugin whose relative import is not in the revision', async () => {
    const repo = await repositoryWithRemote({ README: '' });
    await commitOnMain(repo.root, { '.tolva/config.yml': config, 'plugin.mjs': plugin(repo.root) });
    const ctx = { cwd: repo.root, config: { repo: undefined } } as never;
    await expect(loadRegistry((await basePolicy(ctx, 'main')) as never)).rejects.toThrow(
      /cannot load plugin \.\/plugin\.mjs from [0-9a-f]+: lib\/version\.mjs is not in that revision/,
    );
  });

  it('refuses a plugin path that leaves the repository', async () => {
    const repo = await repositoryWithRemote({ README: '' });
    await commitOnMain(repo.root, { '.tolva/config.yml': 'plugins: [../outside.mjs]\n' });
    const ctx = { cwd: repo.root, config: { repo: undefined } } as never;
    await expect(loadRegistry((await basePolicy(ctx, 'main')) as never)).rejects.toThrow(
      'the path leaves the repository',
    );
  });

  it('releases the materialized revisions and their scratch directories', async () => {
    const { root } = await checkoutChangingPlugin();
    const copy = await materializePlugin(root, 'main', 'plugin.mjs');
    expect(existsSync(copy)).toBe(true);
    expect(releasePluginRevisions()).toBeGreaterThan(0);
    expect(existsSync(copy)).toBe(false);
    expect(await materializePlugin(root, 'main', 'plugin.mjs')).not.toBe(copy);
    releasePluginRevisions();
  });
});
