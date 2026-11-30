import { describe, expect, it, vi } from 'vitest';
import { fakeForge } from '../../../../runtime/forge/forge.fixtures.ts';
import { repositoryWithRemote, writeFiles } from '../../../../runtime/git/git.fixtures.ts';
import { fakeIo } from '../../../../runtime/cli/io.fixtures.ts';
import { run } from '../../../../runtime/cli/run.ts';
import { builtinModules } from '../../../../runtime/builtins/index.ts';
import { verifyCommand } from '../index.ts';

const feature = (status: string, claim: string) =>
  `---\nid: greet\nstatus: ${status}\n---\n\n# Greet\n\n## Claims\n\n- ${claim}\n`;
const cases = (claim: string, command: string, extra = '') =>
  `- claim: ${claim}\n  run: ${command}\n${extra}`;
const ownerConfig = '/home/user/.config/tolva/config.yml';

async function pullRequest(base: Record<string, string>, change: Record<string, string>) {
  const repo = await repositoryWithRemote({ 'README.md': '', ...base });
  repo.git('switch', '-q', '-c', 'feature');
  await writeFiles(repo.root, change);
  repo.git('add', '.');
  repo.git('commit', '-qm', 'change');
  repo.git('push', '-q', 'origin', 'HEAD:refs/pull/5/head');
  const head = repo.git('rev-parse', 'HEAD');
  repo.git('switch', '-q', 'main');
  return { ...repo, head };
}

function forgeFor(head: string) {
  return fakeForge({
    pullRequest: vi.fn(async () => ({
      ...{ number: 5, url: 'u', title: 'T', body: '', author: 'someone', headSha: head },
      ...{ headRef: 'feature', headRepo: 'o/r', baseRef: 'main', baseSha: 'b'.repeat(40) },
      ...{ draft: false, labels: [], mergeability: 'clean' as const },
    })),
    checks: vi.fn(async () => [{ name: 'ci', conclusion: 'success' as const }]),
  });
}

async function verify(root: string, head: string, owner = 'runtime:\n  local: true\n') {
  const env = { PATH: process.env.PATH };
  const io = fakeIo({ [ownerConfig]: owner }, { cwd: root, env });
  const command = verifyCommand(builtinModules, async () => forgeFor(head));
  const code = await run(['verify', '5'], [command] as never, io);
  return { code, out: io.out.join('\n') };
}

describe('stage:verify claim cases', () => {
  const invariant = {
    'greeting.txt': 'hello\n',
    '.tolva/features/greet.md': feature('invariant', 'Prints hello.'),
    '.tolva/features/greet.cases.yml': cases(
      'Prints hello.',
      'cat greeting.txt',
      '  stdout: hello\n',
    ),
  };

  it('fails a head that breaks an invariant claim, by the cases of the base branch', async () => {
    const { root, head } = await pullRequest(invariant, {
      'greeting.txt': 'bye\n',
      '.tolva/features/greet.cases.yml': cases('Prints hello.', 'true'),
    });
    const { code, out } = await verify(root, head);
    expect(code).toBe(1);
    expect(out).toContain('Claim of invariant `greet` fails: Prints hello.');
    expect(out).toContain('(`cat greeting.txt` stdout does not contain "hello")');
    expect(out).toContain(
      '<b>Claim cases</b> · 1 invariant claim(s) broken, 0 of 1 pass on the head',
    );
  });

  it('skips the cases on this machine without the owner opting in', async () => {
    const { root, head } = await pullRequest(invariant, { 'greeting.txt': 'bye\n' });
    const { code, out } = await verify(root, head, '');
    expect(code).toBe(0);
    expect(out).toContain('<b>Claim cases</b> · skipped');
    expect(out).toContain('`runtime.local: true`');
  });

  it('reports progress on a goal claim after running the setup on base and head', async () => {
    const { root, head } = await pullRequest(
      {
        '.tolva/config.yml': 'verify:\n  runtime:\n    setup: touch built\n',
        '.tolva/features/greet.md': feature('goal', 'Is done.'),
        '.tolva/features/greet.cases.yml': cases('Is done.', 'test -f built && test -f done'),
      },
      { done: '' },
    );
    const { code, out } = await verify(root, head);
    expect(code).toBe(0);
    expect(out).toContain('Claim of goal `greet` now passes: Is done.');
    expect(out).toContain('| pass | fail: exited with 1, expected 0 |');
  });
});
