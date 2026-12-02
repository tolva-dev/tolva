import { existsSync } from 'node:fs';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { gitIn, writeFiles } from '../git/git.fixtures.ts';
import { worktreeProbes } from './probes.ts';

const test = 'test -f bug.test && grep -q fixed code.txt';

async function work() {
  const root = await mkdtemp(join(tmpdir(), 'tolva-probes-'));
  const git = gitIn(root);
  git('init', '-q', '-b', 'main');
  await writeFiles(root, { 'code.txt': 'broken\n' });
  git('add', '.');
  git('commit', '-qm', 'base');
  const base = git('rev-parse', 'HEAD');
  await writeFiles(root, { 'code.txt': 'fixed\n', 'bug.test': 'red\n' });
  return { root, base };
}

describe('worktreeProbes', () => {
  it('lists changed and new files since the base', async () => {
    const { root, base } = await work();
    const probes = worktreeProbes(root, { base, test, isTest: (path) => path.endsWith('.test') });
    expect(await probes.changed()).toEqual(['bug.test', 'code.txt']);
    expect(probes.isTest('bug.test')).toBe(true);
  });

  it('runs the tests on the head, and on the base with files copied over it', async () => {
    const { root, base } = await work();
    const probes = worktreeProbes(root, { base, test, isTest: () => false });
    expect(await probes.tests('head')).toMatchObject({ ran: true, ok: true });
    expect(await probes.tests('base', ['bug.test', '../escape'])).toMatchObject({
      ran: true,
      ok: false,
    });
  });

  it("runs the tests with the checkout's dependencies linked in for the run only", async () => {
    const { root, base } = await work();
    const checkout = await mkdtemp(join(tmpdir(), 'tolva-checkout-'));
    gitIn(checkout)('init', '-q', '-b', 'main');
    await writeFiles(checkout, { '.gitignore': 'node_modules/\n', 'node_modules/dep/x': 'd\n' });
    await writeFiles(root, { '.gitignore': 'node_modules/\n' });
    const linked = 'test -f node_modules/dep/x';
    const probes = worktreeProbes(root, { base, test: linked, isTest: () => false, checkout });
    expect(await probes.tests('head')).toMatchObject({ ran: true, ok: true });
    expect(await probes.tests('base', ['.gitignore'])).toMatchObject({ ran: true, ok: true });
    expect(existsSync(join(root, 'node_modules'))).toBe(false);
  });

  it('reports tests as not run without a test command', async () => {
    const { root, base } = await work();
    const probes = worktreeProbes(root, { base, test: undefined, isTest: () => false });
    expect(await probes.tests('base')).toEqual({ ran: false, ok: true, output: '' });
    expect(await probes.tests('head')).toEqual({ ran: false, ok: true, output: '' });
  });
});
