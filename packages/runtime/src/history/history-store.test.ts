import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { gitIn, repositoryWithRemote } from '../git/git.fixtures.ts';
import { appendHistory, fetchHistory, readHistory } from './history-store.ts';

const entry = (commit: string, value: number) => ({
  commit,
  recordedAt: 'now',
  values: { x: value },
});

describe('history store', () => {
  it('is empty before anything is recorded', async () => {
    const { root } = await repositoryWithRemote({ 'a.txt': 'a' });
    expect(await readHistory(root)).toEqual([]);
  });

  it('appends entries as commits on the history branch, authored by tolva', async () => {
    const { root, git } = await repositoryWithRemote({ 'a.txt': 'a' });
    await appendHistory(root, entry('c1', 3));
    await appendHistory(root, entry('c2', 2));
    expect(await readHistory(root)).toEqual([entry('c1', 3), entry('c2', 2)]);
    expect(git('log', '--format=%an %s', 'tolva/history')).toBe(
      'tolva Record indicators for c2\ntolva Record indicators for c1',
    );
    expect(git('status', '--porcelain')).toBe('');
  });

  it('shares history through the remote', async () => {
    const { root, remote } = await repositoryWithRemote({ 'a.txt': 'a' });
    await appendHistory(root, entry('c1', 3));
    execFileSync('git', ['push', '-q', 'origin', 'tolva/history'], { cwd: root });
    const other = join(root, '..', 'other');
    execFileSync('git', ['clone', '-q', remote, other], { stdio: 'ignore' });
    await fetchHistory(other);
    expect(await readHistory(other)).toEqual([entry('c1', 3)]);
    await appendHistory(other, entry('c2', 1));
    expect((await readHistory(other)).map((e) => e.commit)).toEqual(['c1', 'c2']);
    expect(gitIn(other)('rev-list', '--count', 'tolva/history')).toBe('2');
  });
});
