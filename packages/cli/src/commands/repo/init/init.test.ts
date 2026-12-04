import type { Forge, Identity } from '@tolva/forge';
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
    const { root, git, remote } = await repositoryWithRemote({
      'README.md': readme,
      '.github/workflows/ci.yml': 'on: push\njobs:\n  a:\n    steps: []\n',
    });
    git('remote', 'set-url', '--push', 'origin', '/nowhere');
    const target = { url: remote, username: 'x-access-token', password: 'token' };
    const forge = fakeForge({ pushTarget: vi.fn(async () => target) });
    const { code, out } = await init(root, forge);
    git('fetch', '-q', 'origin');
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
        '.tolva/knowledge.md',
        '.github/workflows/tolva.yml',
      ]),
    );
    const knowledge = git('show', 'origin/tolva/init:.tolva/knowledge.md');
    expect(knowledge).toContain('<!-- tolva:knowledge:begin facts -->');
    expect(knowledge).toContain('- CI: github-actions');
    expect(knowledge).toContain('## Architecture\n\nHow the code is organised');
    const purpose = git('show', 'origin/tolva/init:.tolva/purpose.md');
    expect(purpose).toContain('A tiny demo for tests.');
    expect(purpose).toMatch(/<!-- tolva:generated [0-9a-f]{16} -->$/);
    expect(git('show', 'origin/tolva/init:.github/workflows/tolva.yml')).toMatch(
      /# tolva:generated [0-9a-f]{16}$/,
    );
    expect(git('show', 'origin/tolva/init:.tolva/config.yml')).toContain(
      'apply to this repository: repository, features, coverage',
    );
    const [input] = vi.mocked(forge.createPullRequest).mock.calls[0] ?? [];
    expect(input).toMatchObject({ head: 'tolva/init', base: 'main', title: 'chore: set up tolva' });
    expect(git('show', 'origin/tolva/init:.tolva/config.yml')).toContain(
      'licenses, actions, ci, workflows, container\n',
    );
    expect(input?.body).toContain('| security | `actions/missing-permissions` | 1 |');
  });

  it('keeps existing files and skips the workflow without GitHub Actions', async () => {
    const { root } = await repositoryWithRemote({ '.tolva/purpose.md': '# Purpose\n' });
    const { out } = await init(root, forgeWith(), '--dry-run');
    expect(out).toContain('  keep    .tolva/purpose.md');
    expect(out).not.toContain('tolva.yml');
    expect(out).toContain('Would open a pull request from tolva/init');
  });

  it('writes the CircleCI jobs beside the existing config and says what to set up', async () => {
    const { root, git, remote } = await repositoryWithRemote({
      'README.md': readme,
      '.circleci/config.yml': 'version: 2.1\njobs: {}\n',
    });
    const target = { url: remote, username: 'x-access-token', password: 'token' };
    const forge = fakeForge({ pushTarget: vi.fn(async () => target) });
    expect((await init(root, forge)).out).toContain('  create  .circleci/tolva.yml');
    git('fetch', '-q', 'origin');
    const config = git('show', 'origin/tolva/init:.circleci/tolva.yml');
    expect(config).toContain('quality:measure --rev "$CIRCLE_SHA1"');
    expect(config).toMatch(/# tolva:generated [0-9a-f]{16}$/);
    expect(git('show', 'origin/tolva/init:.circleci/config.yml')).toBe('version: 2.1\njobs: {}');
    const body = vi.mocked(forge.createPullRequest).mock.calls[0]?.[0].body ?? '';
    expect(body).toContain('## CI setup');
    expect(body).toContain('context named `tolva`');
    expect(body).not.toContain('## CI artifacts');
  });

  it('does nothing when already set up or when a setup pull request is open', async () => {
    const { root } = await repositoryWithRemote({
      '.tolva/purpose.md': '',
      '.tolva/config.yml': '',
      '.tolva/knowledge.md': '',
    });
    expect((await init(root, forgeWith())).out).toContain('Already set up:');
    const open = await init(root, forgeWith({ number: 9, url: 'https://github.com/o/r/pull/9' }));
    expect(open.out).toBe('A setup pull request is already open: https://github.com/o/r/pull/9');
  });

  describe('identity', () => {
    const bot = { name: 'tolva-o[bot]', email: '1+tolva-o[bot]@users.noreply.github.com' };
    const ci = { '.github/workflows/ci.yml': 'on: push\njobs:\n  a:\n    steps: []\n' };
    const installUrl = async () => (app: string) => `https://forge.test/apps/${app}/install`;

    async function initAs(identity: Identity) {
      const { root, git } = await repositoryWithRemote({ 'README.md': readme, ...ci });
      const forge = fakeForge({ identity });
      const io = fakeIo({}, { cwd: root });
      const command = initCommand(builtinModules, async () => forge, undefined, installUrl);
      await run(['init'], [command] as never, io);
      const body = vi.mocked(forge.createPullRequest).mock.calls[0]?.[0].body ?? '';
      const workflow = git('show', 'origin/tolva/init:.github/workflows/tolva.yml');
      const author = git('log', '-1', '--format=%an <%ae>', 'origin/tolva/init');
      return { out: io.out.join('\n'), body, workflow, author };
    }

    it('mints an app token in the workflow and lists the secrets when the app is installed', async () => {
      const { out, body, workflow, author } = await initAs({
        kind: 'app',
        slug: 'tolva-o',
        installationId: 7,
        bot,
      });
      expect(author).toBe(`${bot.name} <${bot.email}>`);
      expect(out).toContain('Acting as the app tolva-o (tolva-o[bot]).');
      expect(out).toContain(
        'Add these repository secrets before merging: TOLVA_APP_ID, TOLVA_APP_PRIVATE_KEY',
      );
      expect(body).toContain('- `TOLVA_APP_PRIVATE_KEY`: the contents of the GitHub App');
      expect(workflow).toContain('token: ${{ steps.app-token.outputs.token }}');
    });

    it('warns with the install link when the app is configured but not installed', async () => {
      const identity = { kind: 'user', source: 'GH_TOKEN', uninstalledApp: 'tolva-o' } as const;
      const { out, body, workflow } = await initAs(identity);
      expect(out).toContain(
        'Warning: the app tolva-o is configured but not installed on o/r; acting as the user token from GH_TOKEN.',
      );
      expect(out).toContain('Install it on o/r: https://forge.test/apps/tolva-o/install');
      expect(body).toContain('installed on this repository');
      expect(workflow).not.toContain('app-token');
    });

    it('writes nothing identity-specific for a user token', async () => {
      const { out, body, workflow } = await initAs({ kind: 'user', source: 'gh auth token' });
      expect(out).toContain('Acting as the user token from gh auth token.');
      expect(body).toContain('as the user token from gh auth token');
      expect(body).not.toContain('repository secrets');
      expect(workflow).not.toContain('app-token');
      expect(workflow).not.toContain('token:');
    });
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
      ['pull-request', false],
    ]);
    expect(git('ls-remote', 'origin', 'tolva/init')).toBe('');
  });
});
