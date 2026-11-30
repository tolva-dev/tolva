import { describe, expect, it, vi } from 'vitest';
import { fakeForge } from '../../../runtime/forge/forge.fixtures.ts';
import { repositoryWithRemote, writeFiles } from '../../../runtime/git/git.fixtures.ts';
import { fakeIo } from '../../../runtime/cli/io.fixtures.ts';
import { run } from '../../../runtime/cli/run.ts';
import { recordingTools, toyModule } from '../../../runtime/tools/tools.fixtures.ts';
import { verifyCommand } from './index.ts';

describe('stage:verify tools', () => {
  it('runs tools at the head and at the merge base, by revision', async () => {
    const { root, git } = await repositoryWithRemote({ 'a.txt': 'a' });
    const base = git('rev-parse', 'HEAD');
    git('switch', '-q', '-c', 'feature');
    await writeFiles(root, { 'b.txt': 'b' });
    git('add', '.');
    git('commit', '-qm', 'change');
    git('push', '-q', 'origin', 'HEAD:refs/pull/5/head');
    const head = git('rev-parse', 'HEAD');
    git('switch', '-q', 'main');
    const { system, calls } = recordingTools();
    const io = fakeIo({}, { cwd: root, system });
    const command = verifyCommand([toyModule], async () => forgeFor(head));
    await run(['verify', '5', '--dry-run'], [command] as never, io);
    expect(calls).toEqual([
      { root, revision: head, runs: ['toy 1.2.3'] },
      { root, revision: base, runs: ['toy 1.2.3'] },
    ]);
  });
});

function forgeFor(head: string) {
  return fakeForge({
    pullRequest: vi.fn(async () => ({
      number: 5,
      url: 'u',
      title: 'T',
      body: '',
      author: 'someone',
      headSha: head,
      headRef: 'feature',
      headRepo: 'o/r',
      baseRef: 'main',
      baseSha: 'b'.repeat(40),
      draft: false,
      labels: [],
      mergeability: 'clean' as const,
    })),
    checks: vi.fn(async () => [{ name: 'ci', conclusion: 'success' as const }]),
  });
}
