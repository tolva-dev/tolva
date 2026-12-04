import { join } from 'node:path';
import { outputOf, parseImproveMarker, type Module, type ProviderContext } from '@tolva/core';
import { describe, expect, it, vi } from 'vitest';
import { fakeForge } from '../../../runtime/forge/forge.fixtures.ts';
import {
  commitOnMain,
  repositoryWithRemote,
  writeFiles,
} from '../../../runtime/git/git.fixtures.ts';
import { fakeIo } from '../../../runtime/cli/io.fixtures.ts';
import { run } from '../../../runtime/cli/run.ts';
import { recordingTools, toy, toyModule } from '../../../runtime/tools/tools.fixtures.ts';
import { improveCommand } from './index.ts';
import { builtinModules } from '../../../runtime/builtins/index.ts';

const files = {
  '.github/workflows/ci.yml':
    'on: push\npermissions: {}\njobs:\n  a:\n    runs-on: ubuntu-24.04\n    steps:\n      - uses: actions/checkout@v7\n      - uses: actions/setup-node@v6\n',
  LICENSE: '',
  'README.md': '',
  '.github/dependabot.yml':
    'version: 2\nupdates:\n  - package-ecosystem: github-actions\n    directory: /\n    schedule:\n      interval: weekly\n',
};

const testFile = { id: 'test-file', run: async ({ fs }: ProviderContext) => fs.read('a.test.ts') };

const testWriter: Module = {
  id: 'tests',
  summary: 'Rewrites a test',
  appliesTo: () => true,
  providers: [testFile],
  rules: [
    {
      id: 'tests/rewrite',
      summary: 'Tests to rewrite',
      aspect: 'reliability',
      severity: 'high',
      uses: [testFile.id],
      detect: (input) =>
        outputOf(input, testFile) === 'gone'
          ? []
          : [
              {
                rule: 'tests/rewrite',
                module: 'tests',
                severity: 'high',
                target: { kind: 'file', id: 'a.test.ts' },
                location: null,
                message: 'rewrite',
                value: {},
                fingerprint: 'f1',
                fixable: 'deterministic',
              },
            ],
      fix: async () => [{ path: 'a.test.ts', content: 'gone' }],
    },
  ],
};

async function improve(root: string, forge: ReturnType<typeof fakeForge>, ...argv: string[]) {
  return improveWith(builtinModules, root, forge, ...argv);
}

async function improveWith(
  modules: Module[],
  root: string,
  forge: ReturnType<typeof fakeForge>,
  ...argv: string[]
) {
  const io = fakeIo({}, { cwd: root });
  const code = await run(
    ['improve', '--json', ...argv],
    [
      improveCommand(
        modules,
        async () => forge,
        () => undefined,
      ),
    ] as never,
    io,
  );
  return { code, envelope: JSON.parse(io.out.join('\n')) };
}

function forgeWith(overrides: Parameters<typeof fakeForge>[0] = {}) {
  return fakeForge({
    defaultBranch: vi.fn(async () => 'main'),
    createPullRequest: vi.fn(async () => ({ number: 7, url: 'pull/7' })),
    ...overrides,
  });
}

describe('stage:improve', () => {
  it('fixes the chosen rule on a branch from the default branch and opens a pull request', async () => {
    const { root, git } = await repositoryWithRemote(files);
    git('branch', 'tolva/improve/actions-unpinned-action');
    const forge = forgeWith();
    const { code, envelope } = await improve(root, forge);
    expect(code).toBe(0);
    expect(envelope.result).toMatchObject({
      outcome: 'opened',
      rule: 'actions/unpinned-action',
      branch: 'tolva/improve/actions-unpinned-action',
    });
    const pinned = git(
      'show',
      'origin/tolva/improve/actions-unpinned-action:.github/workflows/ci.yml',
    );
    expect(pinned).toContain(`actions/checkout@${'c'.repeat(40)} # v7`);
    const input = vi.mocked(forge.createPullRequest).mock.calls[0]?.[0];
    expect(input).toMatchObject({
      head: 'tolva/improve/actions-unpinned-action',
      base: 'main',
      title: 'fix(actions): actions referenced by a tag or branch instead of a commit SHA',
    });
    expect(input?.body).toContain('| `actions/unpinned-action` | 2 | 0 |');
    expect(parseImproveMarker(input?.body ?? '')).toMatchObject({
      rule: 'actions/unpinned-action',
    });
    expect(envelope.effects.map((effect: { kind: string }) => effect.kind)).toEqual([
      'push',
      'pull-request',
    ]);
    expect(git('status', '--porcelain')).toBe('');
  });

  it('stops without opening a pull request when the branch moved before the push', async () => {
    const { root, git } = await repositoryWithRemote(files);
    git('push', '-q', 'origin', 'HEAD:refs/heads/tolva/improve/actions-unpinned-action');
    git('commit', '-q', '--allow-empty', '-m', 'moved');
    const head = git('rev-parse', 'HEAD');
    const forge = forgeWith({
      pushTarget: vi.fn(async () => {
        git('push', '-q', 'origin', `${head}:refs/heads/tolva/improve/actions-unpinned-action`);
        return { url: 'origin', username: 'x', password: 'y' };
      }),
    });
    const { code, envelope } = await improve(root, forge);
    expect(code).toBe(3);
    expect(envelope.result.outcome).toBe('stale');
    expect(forge.createPullRequest).not.toHaveBeenCalled();
  });

  it('plans without pushing on --dry-run', async () => {
    const { root, git } = await repositoryWithRemote(files);
    const forge = forgeWith();
    const { envelope } = await improve(root, forge, '--dry-run');
    expect(envelope.result.outcome).toBe('planned');
    expect(envelope.result.signals).toHaveLength(2);
    expect(forge.createPullRequest).not.toHaveBeenCalled();
    expect(git('ls-remote', 'origin', 'tolva/improve/*')).toBe('');
  });

  it('stays idle when the WIP limit is reached or the improvement was recently declined', async () => {
    const { root } = await repositoryWithRemote(files);
    const open = [1, 2].map((number) => ({
      number,
      headSha: 'a',
      headRef: `tolva/improve/x${number}`,
      headRepo: 'o/r',
      draft: false,
    }));
    const busy = await improve(root, forgeWith({ openPullRequests: vi.fn(async () => open) }));
    expect(busy.envelope.result).toMatchObject({
      outcome: 'idle',
      detail: expect.stringContaining('WIP limit of 2'),
    });
    const closedAt = new Date().toISOString();
    const declined = [
      {
        number: 3,
        headRef: 'tolva/improve/actions-unpinned-action',
        headRepo: 'o/r',
        body: '',
        merged: false,
        closedAt,
      },
    ];
    const cooled = await improve(
      root,
      forgeWith({ closedPullRequests: vi.fn(async () => declined) }),
      '--dry-run',
    );
    expect(cooled.envelope.result.outcome).toBe('idle');
  });

  it('counts no fork pull request named like an improvement toward the WIP or cooldown', async () => {
    const { root } = await repositoryWithRemote(files);
    const fork = { headSha: 'a', headRepo: 'fork/r', draft: false };
    const open = [1, 2].map((number) => ({ number, headRef: `tolva/improve/x${number}`, ...fork }));
    const headRef = 'tolva/improve/actions-unpinned-action';
    const closedAt = new Date().toISOString();
    const declined = [
      { number: 3, headRef, headRepo: 'fork/r', body: '', merged: false, closedAt },
    ];
    const forge = forgeWith({
      openPullRequests: vi.fn(async () => open),
      closedPullRequests: vi.fn(async () => declined),
    });
    expect((await improve(root, forge, '--dry-run')).envelope.result.outcome).toBe('planned');
  });

  it('leaves out rules the default branch ignores, not those a branch ignores', async () => {
    const { root, git } = await repositoryWithRemote(files);
    const config = 'improve:\n  ignore:\n    - rule: actions/unpinned-action\n';
    git('switch', '-q', '-c', 'feature');
    await writeFiles(root, { '.tolva/config.yml': config });
    const outcome = async () => {
      const io = fakeIo({ [join(root, '.tolva/config.yml')]: config }, { cwd: root });
      const command = improveCommand(
        builtinModules,
        async () => forgeWith(),
        () => undefined,
      );
      await run(['improve', '--json', '--dry-run'], [command] as never, io);
      return JSON.parse(io.out.join('\n')).result.outcome;
    };
    expect(await outcome()).toBe('planned');
    git('switch', '-q', 'main');
    await commitOnMain(root, { '.tolva/config.yml': config });
    git('switch', '-q', 'feature');
    expect(await outcome()).toBe('idle');
  });

  it('plans a deterministic fix with no agent on the PATH', async () => {
    const { root } = await repositoryWithRemote(files);
    const system = { ...fakeIo().system, commandExists: () => false };
    const io = fakeIo({}, { cwd: root, system });
    const command = improveCommand(builtinModules, async () => forgeWith());
    await run(['improve', '--json', '--dry-run'], [command] as never, io);
    expect(JSON.parse(io.out.join('\n')).result).toMatchObject({
      outcome: 'planned',
      rule: 'actions/unpinned-action',
    });
  });

  it('refuses fixes that touch tests', async () => {
    const { root } = await repositoryWithRemote({ 'a.test.ts': 'test' });
    const forge = forgeWith();
    const refused = await improveWith([testWriter], root, forge);
    expect(refused.code).toBe(1);
    expect(refused.envelope.result).toMatchObject({
      outcome: 'refused',
      detail: expect.stringContaining('a.test.ts'),
    });
    expect(forge.createPullRequest).not.toHaveBeenCalled();
  });
});

describe('stage:improve tools', () => {
  it('runs tools at the worktree it plans in', async () => {
    const { root } = await repositoryWithRemote(files);
    const { system, calls } = recordingTools();
    const io = fakeIo({}, { cwd: root, system });
    const command = improveCommand(
      [toyModule],
      async () => forgeWith(),
      () => undefined,
    );
    await run(['improve', '--dry-run'], [command] as never, io);
    expect(calls[0]).toMatchObject({ revision: undefined, runs: ['toy 1.2.3'] });
  });

  it('runs an opt-in module only when the default branch opts in, not the working tree', async () => {
    const { root } = await repositoryWithRemote(files);
    const optIn = { ...toyModule, requires: { tools: [toy], optIn: 'runRepositoryConfigs' } };
    const config = 'modules:\n  toy:\n    runRepositoryConfigs: true\n';
    const runs = async () => {
      const { system, calls } = recordingTools();
      const io = fakeIo({ [join(root, '.tolva/config.yml')]: config }, { cwd: root, system });
      const command = improveCommand(
        [optIn],
        async () => forgeWith(),
        () => undefined,
      );
      await run(['improve', '--dry-run'], [command] as never, io);
      return calls.flatMap((call) => call.runs);
    };
    expect(await runs()).toEqual([]);
    await commitOnMain(root, { '.tolva/config.yml': config });
    expect(await runs()).toEqual(['toy 1.2.3']);
  });
});
