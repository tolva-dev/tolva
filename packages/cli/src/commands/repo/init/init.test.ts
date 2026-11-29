import type { Forge } from '@tolva/forge';
import { describe, expect, it, vi } from 'vitest';
import { fakeForge } from '../../../runtime/forge/forge.fixtures.ts';
import { repositoryWithRemote } from '../../../runtime/git/git.fixtures.ts';
import { fakeIo } from '../../../runtime/cli/io.fixtures.ts';
import { run } from '../../../runtime/cli/run.ts';
import { initCommand } from './index.ts';
import { builtinModules } from '../../../runtime/builtins/index.ts';

const readme = '# demo\n\n[![badge](x)](y)\n\nA tiny demo\nfor tests.\n\n## Usage\n';

function forgeWith(open?: { number: number; url: string }): Forge {
  return fakeForge({ findOpenPullRequest: vi.fn(async () => open) });
}

async function init(root: string, forge: Forge, ...args: string[]) {
  const io = fakeIo({}, { cwd: root });
  const code = await run(
    ['init', ...args],
    [initCommand(builtinModules, async () => forge)] as never,
    io,
  );
  return { code, out: io.out.join('\n') };
}

describe('repo:init', () => {
  it('pushes a setup branch without touching the checkout and opens a pull request', async () => {
    const { root, git } = await repositoryWithRemote({
      'README.md': readme,
      '.github/workflows/ci.yml': 'on: push\njobs:\n  a:\n    steps: []\n',
    });
    const forge = forgeWith();
    const { code, out } = await init(root, forge);
    expect(code).toBe(0);
    expect(out).toContain('  create  .tolva/purpose.md');
    expect(out).toContain('Opened https://github.com/o/r/pull/3');
    expect(git('branch', '--show-current')).toBe('main');
    expect(git('status', '--porcelain')).toBe('');
    const files = git('ls-tree', '-r', '--name-only', 'origin/tolva/init').split('\n');
    expect(files).toEqual(
      expect.arrayContaining([
        '.tolva/config.yml',
        '.tolva/purpose.md',
        '.github/workflows/tolva.yml',
      ]),
    );
    expect(git('show', 'origin/tolva/init:.tolva/purpose.md')).toContain('A tiny demo for tests.');
    expect(git('show', 'origin/tolva/init:.tolva/config.yml')).toContain(
      'apply to this repository: repository, features, coverage',
    );
    const [input] = vi.mocked(forge.createPullRequest).mock.calls[0] ?? [];
    expect(input).toMatchObject({ head: 'tolva/init', base: 'main', title: 'chore: set up tolva' });
    expect(git('show', 'origin/tolva/init:.tolva/config.yml')).toContain('licenses, actions, ci\n');
    expect(input?.body).toContain('| security | `actions/missing-permissions` | 1 |');
  });

  it('keeps existing files and skips the workflow without GitHub Actions', async () => {
    const { root } = await repositoryWithRemote({ '.tolva/purpose.md': '# Purpose\n' });
    const { out } = await init(root, forgeWith(), '--dry-run');
    expect(out).toContain('  keep    .tolva/purpose.md');
    expect(out).not.toContain('tolva.yml');
    expect(out).toContain('Would open a pull request from tolva/init');
  });

  it('does nothing when already set up or when a setup pull request is open', async () => {
    const { root } = await repositoryWithRemote({
      '.tolva/purpose.md': '',
      '.tolva/config.yml': '',
    });
    expect((await init(root, forgeWith())).out).toContain('Already set up:');
    const open = await init(root, forgeWith({ number: 9, url: 'https://github.com/o/r/pull/9' }));
    expect(open.out).toBe('A setup pull request is already open: https://github.com/o/r/pull/9');
  });

  it('plans effects on --dry-run without pushing', async () => {
    const { root, git } = await repositoryWithRemote({ 'a.txt': '' });
    const io = fakeIo({}, { cwd: root });
    await run(
      ['init', '--dry-run', '--json'],
      [initCommand(builtinModules, async () => forgeWith())] as never,
      io,
    );
    const effects = JSON.parse(io.out[0] as string).effects;
    expect(effects.map((e: { kind: string; applied: boolean }) => [e.kind, e.applied])).toEqual([
      ['commit', false],
      ['push', false],
      ['open-pr', false],
    ]);
    expect(git('ls-remote', 'origin', 'tolva/init')).toBe('');
  });
});
