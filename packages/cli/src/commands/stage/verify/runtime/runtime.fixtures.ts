import { vi } from 'vitest';
import { fakeForge } from '../../../../runtime/forge/forge.fixtures.ts';
import { repositoryWithRemote, writeFiles } from '../../../../runtime/git/git.fixtures.ts';
import { fakeIo } from '../../../../runtime/cli/io.fixtures.ts';
import { run } from '../../../../runtime/cli/run.ts';
import { builtinModules } from '../../../../runtime/builtins/index.ts';
import { verifyCommand } from '../index.ts';

const ownerConfig = '/home/user/.config/tolva/config.yml';

export const optedIn = 'runtime:\n  local: true\n';

/** A real repository whose pull request 5 makes `change` on top of `base`. */
export async function pullRequest(base: Record<string, string>, change: Record<string, string>) {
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

/** Runs `stage:verify 5` with the given owner config and returns its exit code and output. */
export async function verify(root: string, head: string, owner = optedIn, headRef = 'feature') {
  const env = { PATH: process.env.PATH };
  const io = fakeIo({ [ownerConfig]: owner }, { cwd: root, env });
  const command = verifyCommand(builtinModules, async () => forgeFor(head, headRef));
  const code = await run(['verify', '5'], [command] as never, io);
  return { code, out: io.out.join('\n') };
}

function forgeFor(head: string, headRef: string) {
  return fakeForge({
    pullRequest: vi.fn(async () => ({
      ...{ number: 5, url: 'u', title: 'T', body: '', author: 'someone', headSha: head },
      ...{ headRef, headRepo: 'o/r', baseRef: 'main', baseSha: 'b'.repeat(40) },
      ...{ draft: false, labels: [], mergeability: 'clean' as const },
    })),
    checks: vi.fn(async () => [{ name: 'ci', conclusion: 'success' as const }]),
  });
}
