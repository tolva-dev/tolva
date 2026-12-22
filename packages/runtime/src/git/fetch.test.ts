import { chmod, mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { concurrently } from '../locks/processes.fixtures.ts';
import { baseCommit, fetchIfPresent, fetchOrigin, passFetchedVariable } from './fetch.ts';
import { startGate } from './fetch.fixtures.ts';
import { gitIn, repositoryWithRemote } from './git.fixtures.ts';

const processes = 8;

async function cloneWithBranches() {
  const repo = await repositoryWithRemote({ 'a.txt': 'a' });
  const branches = Array.from({ length: processes }, (_, index) => `HEAD:b${index}`);
  repo.git('push', '-q', 'origin', ...branches);
  return repo;
}

/**
 * Every process fetches at once through a slow upload-pack after origin's default branch moved:
 * each still holds the old `origin/main`, so all but the first fail on git's ref lock unless they
 * take turns. The processes wait at a gate until all have started, not for a moment on the clock.
 */
async function racedFetches(locked: boolean) {
  const { root, remote, git } = await cloneWithBranches();
  const slow = join(root, '..', 'slow-upload-pack');
  await writeFile(slow, '#!/bin/sh\nsleep 0.4\nexec git-upload-pack "$@"\n');
  await chmod(slow, 0o755);
  git('config', 'remote.origin.uploadpack', slow);
  // Holds each fetch's ref locks long enough that unserialized fetches always overlap.
  const hooks = join(root, '..', 'hooks');
  await mkdir(hooks);
  const hook = '#!/bin/sh\ncat >/dev/null\nif [ "$1" = prepared ]; then sleep 0.4; fi\n';
  await writeFile(join(hooks, 'reference-transaction'), hook, { mode: 0o755 });
  git('config', 'core.hooksPath', hooks);
  const gateDir = join(root, '..', 'gate');
  const gate = await startGate(gateDir, processes);
  const module = new URL('./fetch.fixtures.ts', import.meta.url);
  const exits = concurrently(processes, module, 'fetchPull', [root, locked, gateDir]);
  await Promise.race([gate.allReady(), exits]);
  moveMain(remote, root);
  await gate.open();
  return { exits: await exits, git };
}

function moveMain(remote: string, root: string) {
  const other = join(root, '..', 'other');
  gitIn(join(root, '..'))('clone', '-q', remote, other);
  const git = gitIn(other);
  git('-c', 'commit.gpgsign=false', 'commit', '-q', '--allow-empty', '-m', 'moved');
  git('push', '-q', 'origin', 'HEAD:main');
}

describe('fetchOrigin', () => {
  it('reproduces: concurrent unlocked fetches into one clone fail on ref locks', async () => {
    const { exits } = await racedFetches(false);
    const failed = exits.filter((each) => each.code !== 0);
    expect(failed.length).toBeGreaterThan(0);
    expect(failed[0]?.stderr).toContain('cannot lock ref');
  }, 30_000);

  it('lets concurrent processes fetch into one clone without failing on ref locks', async () => {
    const { exits, git } = await racedFetches(true);
    expect(exits.filter((each) => each.code !== 0).map((each) => each.stderr)).toEqual([]);
    const fetched = git('for-each-ref', '--format=%(refname)', 'refs/tolva/pull/');
    expect(fetched.split('\n')).toHaveLength(processes);
  }, 30_000);

  it('fetches only mapped refspecs in a clone the daemon fetched this pass', async () => {
    const { root, git } = await cloneWithBranches();
    git('commit', '-q', '--allow-empty', '-m', 'two');
    git('push', '-q', 'origin', 'HEAD:main');
    git('update-ref', 'refs/remotes/origin/main', 'HEAD~1');
    const env = { [passFetchedVariable]: '1' };
    await fetchOrigin(root, ['main'], { env });
    expect(git('rev-parse', 'origin/main')).toBe(git('rev-parse', 'HEAD~1'));
    await fetchOrigin(root, ['+refs/heads/b0:refs/tolva/pull/0', 'main'], { env });
    expect(git('rev-parse', 'refs/tolva/pull/0')).toBe(git('rev-parse', 'HEAD~1'));
    expect(await baseCommit(root, 'main')).toBe(git('rev-parse', 'HEAD'));
  });

  it('throws a failed fetch; only a ref origin lacks is no error', async () => {
    const { root } = await cloneWithBranches();
    expect(await fetchIfPresent(root, ['+refs/heads/missing:refs/tolva/missing'])).toBe(false);
    expect(await fetchIfPresent(root, ['+refs/heads/b0:refs/tolva/b0'])).toBe(true);
    await expect(fetchOrigin(root, ['bad..ref'])).rejects.toThrow();
  });
});
