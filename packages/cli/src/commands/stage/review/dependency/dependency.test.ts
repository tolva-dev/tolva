import type { Agent, AgentPrompt } from '@tolva/agents';
import { describe, expect, it, vi } from 'vitest';
import { fakeForge, pullDetails } from '../../../../runtime/forge/forge.fixtures.ts';
import { repositoryWithRemote, writeFiles } from '../../../../runtime/git/git.fixtures.ts';
import { fakeIo } from '../../../../runtime/cli/io.fixtures.ts';
import { run } from '../../../../runtime/cli/run.ts';
import { reviewCommand } from '../index.ts';
import type { Runner } from './facts.ts';
import { refuteReply } from '../refute.fixtures.ts';
import { reviewReply } from '../review.fixtures.ts';

const upstream = { changes: 'Pads with spaces now.', touchesUsage: true };

const manifest = (version: string) =>
  `{\n  "dependencies": {\n    "left-pad": "^${version}"\n  }\n}\n`;
const workflow = (version: string) =>
  `on: push\njobs:\n  a:\n    steps:\n      - uses: actions/checkout@${version}\n`;

async function dependabotPull(version: string, action: string) {
  const repo = await repositoryWithRemote({
    'package.json': manifest('1.0.0'),
    '.github/workflows/ci.yml': workflow('v6'),
    'src/pad.ts': "import pad from 'left-pad';\nexport const padded = pad('x', 3);\n",
  });
  repo.git('switch', '-q', '-c', 'dependabot/npm_and_yarn/left-pad');
  await writeFiles(repo.root, {
    'package.json': manifest(version),
    '.github/workflows/ci.yml': workflow(action),
  });
  repo.git('commit', '-qam', 'bump');
  repo.git('push', '-q', 'origin', 'HEAD:refs/pull/5/head');
  const head = repo.git('rev-parse', 'HEAD');
  repo.git('switch', '-q', 'main');
  return { ...repo, head };
}

function npm(scripts: Record<string, Record<string, string>>): Runner {
  return vi.fn(async (_command: string, args: string[]) => {
    if (args[0] === 'diff')
      return 'diff --git a/package/index.js b/package/index.js\n+module.exports = pad;';
    const [, spec = '', field] = args;
    const version = spec.split('@').at(-1) ?? '';
    return JSON.stringify(
      field === 'scripts'
        ? (scripts[version] ?? {})
        : field === 'dependencies' && version === '1.1.0'
          ? { 'tiny-dep': '1' }
          : {},
    );
  });
}

function reviewer(prompts: string[], findings: unknown[] = []): Agent {
  return {
    name: 'claude',
    run: vi.fn(async (task: AgentPrompt) => {
      prompts.push(task.prompt);
      const message = task.prompt.includes('Another reviewer')
        ? refuteReply('confirmed', 'y')
        : reviewReply(findings as object[], { summary: 'Patch update.', upstream });
      return { agent: 'claude' as const, ok: true, message };
    }),
  };
}

async function review(root: string, head: string, runner: Runner, agent: Agent) {
  const forge = fakeForge({
    pullRequest: vi.fn(async () =>
      pullDetails({ headSha: head, body: 'Release notes: fixes padding.' }),
    ),
    checks: vi.fn(async () => [{ name: 'tolva/verify', conclusion: 'success' as const }]),
    compare: vi.fn(async () => [{ filename: 'action.yml', patch: '+  node24' }]),
  });
  const io = fakeIo({}, { cwd: root });
  const code = await run(
    ['review', '5'],
    [
      reviewCommand(
        async () => forge,
        () => ({ reviewer: agent, refuter: agent }),
        runner,
        async (url) => Promise.reject(new Error(`no network in tests: ${url}`)),
      ),
    ] as never,
    io,
  );
  return { code, forge };
}

describe('dependency review', () => {
  it('gives the agent the upstream diffs, notes, usage, and release notes', async () => {
    const { root, head } = await dependabotPull('1.1.0', 'v7');
    const prompts: string[] = [];
    const { code, forge } = await review(root, head, npm({}), reviewer(prompts));
    expect(code).toBe(0);
    const [prompt = ''] = prompts;
    expect(prompt).toContain('## left-pad (npm) 1.0.0 -> 1.1.0');
    expect(prompt).toContain('- adds dependencies: tiny-dep');
    expect(prompt).toContain("src/pad.ts:1:import pad from 'left-pad';");
    expect(prompt).toContain('+module.exports = pad;');
    expect(prompt).toContain('## actions/checkout (github-actions) v6 -> v7');
    expect(prompt).toContain('+  node24');
    expect(prompt).toContain('Release notes: fixes padding.');
    expect(forge.compare).toHaveBeenCalledWith('actions/checkout', 'v6', 'v7');
    expect(forge.setStatus).toHaveBeenCalledWith(
      head,
      'tolva/review',
      'success',
      'tolva review: pass',
    );
  });

  it('asks for a decision on a new install hook without asking the agent to confirm it', async () => {
    const { root, head } = await dependabotPull('1.1.0', 'v6');
    const { code, forge } = await review(
      root,
      head,
      npm({ '1.1.0': { postinstall: 'node steal.js' } }),
      reviewer([]),
    );
    expect(code).toBe(3);
    const [, input] = vi.mocked(forge.createReview).mock.calls[0] ?? [];
    expect(input?.body).toContain('**🔴 high · Adds or changes a postinstall script**');
    expect(input?.body).toContain('`node steal.js`');
    expect(input?.body).toContain('| `left-pad` | npm | 1.0.0 → 1.1.0 | 2 places |');
    expect(input?.body).toContain(
      "**Upstream** (touches this repository's usage): Pads with spaces now.",
    );
  });

  it('reads a lockfile-only update by its hunk and reports a failed upstream lookup', async () => {
    const lock = (version: string) =>
      `[[package]]\nname = "app"\nversion = "0.1.0"\n\n[[package]]\nname = "itoa"\nversion = "${version}"\nsource = "registry"\n`;
    const repo = await repositoryWithRemote({
      'Cargo.lock': lock('1.0.14'),
      'src/main.rs': 'fn main() { itoa::Buffer::new(); }\n',
    });
    repo.git('switch', '-q', '-c', 'dependabot/cargo/itoa');
    await writeFiles(repo.root, { 'Cargo.lock': lock('1.0.15') });
    repo.git('commit', '-qam', 'bump');
    repo.git('push', '-q', 'origin', 'HEAD:refs/pull/5/head');
    const prompts: string[] = [];
    await review(repo.root, repo.git('rev-parse', 'HEAD'), npm({}), reviewer(prompts));
    const [prompt = ''] = prompts;
    expect(prompt).toContain('## itoa (cargo) 1.0.14 -> 1.0.15');
    expect(prompt).toContain('- crates.io version lookup failed');
    expect(prompt).toContain('src/main.rs:1:fn main() { itoa::Buffer::new(); }');
    expect(prompt).toContain('crate download failed: no network in tests');
  });

  it('reads an update the hunk cannot name from the whole base and head files', async () => {
    const lock = (version: string) =>
      `{ "packages": [{ "name": "a/b", "version": "${version}" }] }\n`;
    const repo = await repositoryWithRemote({ 'composer.lock': lock('2.0') });
    repo.git('switch', '-q', '-c', 'dependabot/composer/a/b');
    await writeFiles(repo.root, { 'composer.lock': lock('2.1') });
    repo.git('commit', '-qam', 'bump');
    repo.git('push', '-q', 'origin', 'HEAD:refs/pull/5/head');
    const prompts: string[] = [];
    await review(repo.root, repo.git('rev-parse', 'HEAD'), npm({}), reviewer(prompts));
    expect(prompts[0]).toContain('## a/b (composer) 2.0 -> 2.1');
  });

  it('skips dependency pull requests without an update a reader knows', async () => {
    const lock = (version: string) => `%{"plug": {:hex, :plug, "${version}"}}\n`;
    const repo = await repositoryWithRemote({ 'mix.lock': lock('1.16.0') });
    repo.git('switch', '-q', '-c', 'dependabot/hex/plug');
    await writeFiles(repo.root, { 'mix.lock': lock('1.16.1') });
    repo.git('commit', '-qam', 'bump');
    repo.git('push', '-q', 'origin', 'HEAD:refs/pull/5/head');
    const head = repo.git('rev-parse', 'HEAD');
    const { forge } = await review(repo.root, head, npm({}), reviewer([]));
    expect(forge.setStatus).toHaveBeenCalledWith(
      head,
      'tolva/review',
      'success',
      'tolva review: skipped (no supported dependency update found)',
    );
  });
});
