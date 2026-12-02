import { describe, expect, it, vi } from 'vitest';
import { fakeForge } from '../../../runtime/forge/forge.fixtures.ts';
import { repositoryWithRemote } from '../../../runtime/git/git.fixtures.ts';
import { fakeIo } from '../../../runtime/cli/io.fixtures.ts';
import { run } from '../../../runtime/cli/run.ts';
import { builtinModules } from '../../../runtime/builtins/index.ts';
import { stampGenerated } from './generated.ts';
import { initCommand } from './index.ts';

const manifest = JSON.stringify({ name: 'orders', bin: './bin/orders.js' });
const owned = ['verify:', '  runtime:', '    setup: pnpm install --frozen-lockfile'];
const config = ['# tolva configuration', 'modules: {}', ...owned, ''].join('\n');

async function update(files: Record<string, string>, ...args: string[]) {
  const { root, git, remote } = await repositoryWithRemote(files);
  const target = { url: remote, username: 'x-access-token', password: 'token' };
  const forge = fakeForge({ pushTarget: vi.fn(async () => target) });
  const io = fakeIo({}, { cwd: root });
  const command = initCommand(builtinModules, async () => forge);
  const code = await run(['init', '--update', ...args], [command] as never, io);
  return { code, out: io.out.join('\n'), forge, git, err: io.err.join('\n') };
}

describe('repo:init --update', () => {
  it('opens a pull request adding new suggestions without touching enabled lines', async () => {
    const files = {
      '.tolva/config.yml': config,
      'package.json': manifest,
      'package-lock.json': '{}',
    };
    const { code, out, forge, git } = await update(files);
    expect(code).toBe(0);
    expect(out).toContain('Suggested in .tolva/config.yml, commented out: orders --help');
    git('fetch', '-q', 'origin');
    const next = git('show', 'origin/tolva/init-update:.tolva/config.yml');
    expect(next).toContain(owned.join('\n'));
    expect(next).toContain('#       - name: orders --help');
    expect(next).not.toContain('npm ci');
    const [input] = vi.mocked(forge.createPullRequest).mock.calls[0] ?? [];
    expect(input).toMatchObject({ head: 'tolva/init-update', base: 'main' });
    expect(input?.body).toContain('every line you uncommented is kept');
  });

  it('proposes nothing when the recorded setup is up to date', async () => {
    const files = { '.tolva/config.yml': config, '.tolva/knowledge.md': '# Mine\n' };
    const { out, forge } = await update(files);
    expect(out).toContain('The recorded setup on main is up to date.');
    expect(forge.createPullRequest).not.toHaveBeenCalled();
  });

  it('refreshes the marked facts of the knowledge and keeps the owner notes', async () => {
    const stale = [
      '# Mine',
      '<!-- tolva:knowledge:begin facts -->',
      'stale',
      '<!-- tolva:knowledge:end facts -->',
      'Owner notes.',
      '',
    ].join('\n');
    const files = { '.tolva/config.yml': config, '.tolva/knowledge.md': stale };
    const { out, forge, git } = await update(files);
    expect(out).toContain('Refreshed in .tolva/knowledge.md: facts');
    git('fetch', '-q', 'origin');
    const next = git('show', 'origin/tolva/init-update:.tolva/knowledge.md');
    expect(next).toMatch(/^# Mine\n<!-- tolva:knowledge:begin facts -->\n## Repository facts/);
    expect(next).toContain('<!-- tolva:knowledge:end facts -->\nOwner notes.');
    expect(next).not.toContain('stale');
    const [input] = vi.mocked(forge.createPullRequest).mock.calls[0] ?? [];
    expect(input?.body).toContain('text outside the markers is yours');
  });

  it('proposes the knowledge file to a repository set up before it existed', async () => {
    const { out, git } = await update({ '.tolva/config.yml': config });
    expect(out).toContain('Proposed .tolva/knowledge.md.');
    git('fetch', '-q', 'origin');
    expect(git('show', 'origin/tolva/init-update:.tolva/knowledge.md')).toContain('# Knowledge');
  });

  const ci = { '.github/workflows/ci.yml': 'on: push\njobs:\n  a:\n    steps: []\n' };
  const workflowPath = '.github/workflows/tolva.yml';

  it('rewrites the workflow tolva wrote while nobody edited it', async () => {
    const stale = stampGenerated({ path: workflowPath, content: 'name: old\n' }).content;
    const files = { '.tolva/config.yml': config, '.tolva/knowledge.md': '# Mine\n', ...ci };
    const { out, forge, git } = await update({ ...files, [workflowPath]: stale });
    expect(out).toContain(`Refreshed, nobody had edited them: ${workflowPath}`);
    git('fetch', '-q', 'origin');
    const next = git('show', `origin/tolva/init-update:${workflowPath}`);
    expect(next).not.toContain('name: old');
    expect(next).toMatch(/# tolva:generated [0-9a-f]{16}$/);
    const [input] = vi.mocked(forge.createPullRequest).mock.calls[0] ?? [];
    expect(input?.body).toContain('nobody had edited it');
  });

  it('leaves a workflow the owner edited, and one they removed, alone', async () => {
    const files = { '.tolva/config.yml': config, '.tolva/knowledge.md': '# Mine\n', ...ci };
    const edited = await update({ ...files, [workflowPath]: 'name: mine\n' });
    expect(edited.out).toContain(
      `Left to their owner, edited since tolva wrote them: ${workflowPath}`,
    );
    expect(edited.forge.createPullRequest).not.toHaveBeenCalled();
    const removed = await update(files);
    expect(removed.out).toContain('The recorded setup on main is up to date.');
  });

  it('refuses a repository that was never set up', async () => {
    const { code, err } = await update({ 'package.json': manifest });
    expect(code).not.toBe(0);
    expect(err).toContain('.tolva/config.yml is not on main; run repo:init first');
  });
});
