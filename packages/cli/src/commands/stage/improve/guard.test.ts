import { outputOf, type DifferentialOutcome, type Module, type ProviderContext } from '@tolva/core';
import { describe, expect, it, vi } from 'vitest';
import { fakeForge } from '../../../runtime/forge/forge.fixtures.ts';
import { repositoryWithRemote } from '../../../runtime/git/git.fixtures.ts';
import { fakeIo } from '../../../runtime/cli/io.fixtures.ts';
import { run } from '../../../runtime/cli/run.ts';
import { guarded } from './guard.ts';
import { improveCommand } from './index.ts';

const script = { id: 'script', run: async ({ fs }: ProviderContext) => fs.read('upper.sh') };

const rewriter = (content: string, rule = 'complexity/long-function'): Module => ({
  id: rule.split('/')[0] ?? rule,
  summary: 'Rewrites a script',
  appliesTo: () => true,
  providers: [script],
  rules: [
    {
      id: rule,
      summary: 'Scripts to rewrite',
      aspect: 'maintainability',
      severity: 'low',
      uses: [script.id],
      detect: (input) =>
        outputOf(input, script) === content
          ? []
          : [
              {
                ...{ rule, module: rule.split('/')[0] ?? rule, severity: 'low' as const },
                ...{ target: { kind: 'file' as const, id: 'upper.sh' }, location: null },
                ...{ message: 'rewrite', value: {}, fingerprint: 'f1' },
                fixable: 'deterministic' as const,
              },
            ],
      fix: async () => [{ path: 'upper.sh', content }],
    },
  ],
});

const files = {
  'upper.sh': 'tr a-z A-Z < "$1"\n',
  'fixtures/a.txt': 'abc\n',
  '.tolva/config.yml': [
    'verify:',
    '  runtime:',
    '    differential:',
    "      - { name: upper, run: 'sh upper.sh {input}', inputs: 'fixtures/*.txt', compare: stdout }",
    '',
  ].join('\n'),
};

const optedIn = { '/home/user/.config/tolva/config.yml': 'runtime:\n  local: true\n' };

async function improveWith(
  module: Module,
  owner: Record<string, string> = optedIn,
  repo: Record<string, string> = files,
) {
  const { root } = await repositoryWithRemote(repo);
  const forge = fakeForge({
    defaultBranch: vi.fn(async () => 'main'),
    createPullRequest: vi.fn(async () => ({ number: 7, url: 'pull/7' })),
  });
  const io = fakeIo(owner, { cwd: root, env: { PATH: process.env.PATH ?? '' } });
  const command = improveCommand(
    [module],
    async () => forge,
    () => undefined,
  );
  const code = await run(['improve', '--json'], [command] as never, io);
  if (io.out.length === 0) throw new Error(io.err.join('\n'));
  return { code, result: JSON.parse(io.out.join('\n')).result, forge };
}

describe('stage:improve behavior guard', () => {
  it('refuses a fix whose differential output differs from the base', async () => {
    const { code, result, forge } = await improveWith(rewriter('cat "$1"\n'));
    expect(code).toBe(1);
    expect(result).toMatchObject({
      outcome: 'refused',
      detail: 'the fix changes behavior: `upper` on `fixtures/a.txt` (stdout differs)',
    });
    expect(forge.createPullRequest).not.toHaveBeenCalled();
  });

  it('files the difference of a refused fix as a Build idea when the owner asks', async () => {
    const config = files['.tolva/config.yml'].replace(
      '  runtime:\n',
      '  runtime:\n    fileDifferences: true\n',
    );
    const repo = { ...files, '.tolva/config.yml': config };
    const { result, forge } = await improveWith(rewriter('cat "$1"\n'), optedIn, repo);
    expect(result.outcome).toBe('refused');
    const [issue] = vi.mocked(forge.createIssue).mock.calls[0] ?? [];
    expect(issue).toMatchObject({ labels: ['tolva:idea'] });
    expect(issue?.body).toContain(
      "Improve's behavior guard refused a `complexity/long-function` fix",
    );
  });

  it('opens a pull request saying the outputs matched', async () => {
    const { result, forge } = await improveWith(rewriter('tr "a-z" "A-Z" < "$1"\n'));
    expect(result.outcome).toBe('opened');
    const body = vi.mocked(forge.createPullRequest).mock.calls[0]?.[0].body;
    expect(body).toContain('**Behavior guard**: 1 differential run(s) same as the base.');
  });

  it('opens with the guard skipped when the owner has not opted in', async () => {
    const { result, forge } = await improveWith(rewriter('cat "$1"\n'), {});
    expect(result.outcome).toBe('opened');
    const body = vi.mocked(forge.createPullRequest).mock.calls[0]?.[0].body;
    expect(body).toContain('differential checks skipped: running pull request code');
  });

  it('opens with the guard skipped for a rule that is not a refactoring', async () => {
    const { result, forge } = await improveWith(rewriter('cat "$1"\n', 'notes/aging'));
    expect(result.outcome).toBe('opened');
    const body = vi.mocked(forge.createPullRequest).mock.calls[0]?.[0].body;
    expect(body).toContain(
      'differential checks skipped: differential checks run for improve (complexity, duplicates, metrics, bench rules)',
    );
  });
});

describe('guarded', () => {
  const outcome = (statuses: ('same' | 'changed')[]): DifferentialOutcome => ({
    status: 'ran',
    notes: [],
    results: statuses.map((status) => ({ name: 'n', run: 'r', status, diff: [] })),
  });

  it.each([
    { name: 'no checks', given: undefined, ok: true },
    { name: 'every run same', given: outcome(['same', 'same']), ok: true },
    { name: 'one run changed', given: outcome(['same', 'changed']), ok: false },
    {
      name: 'skipped',
      given: { status: 'skipped', reason: 'r', results: [], notes: [] },
      ok: true,
    },
  ] as const)('$name', ({ given, ok }) => {
    expect(guarded(given as DifferentialOutcome | undefined).ok).toBe(ok);
  });
});
