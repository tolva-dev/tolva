import { describe, expect, it } from 'vitest';
import { repositoryWithRemote } from '../../../runtime/git/git.fixtures.ts';
import { pruneCloneRefs } from './refs.ts';

describe('pruneCloneRefs', () => {
  it('removes refs of closed pull requests and merged tolva branches only', async () => {
    const { root, git } = await repositoryWithRemote({ 'a.txt': 'a' });
    [
      'refs/tolva/pull/1',
      'refs/tolva/pull/2',
      'refs/tolva/revise/2',
      'refs/tolva/revise/3',
    ].forEach((ref) => git('update-ref', ref, 'HEAD'));
    git('branch', 'tolva/merged');
    git('branch', 'tolva/history');
    git('checkout', '-q', '-b', 'tolva/ahead');
    git('commit', '-q', '--allow-empty', '-m', 'ahead');
    git('checkout', '-q', 'main');
    const removed = await pruneCloneRefs(root, [2]);
    expect(removed.toSorted()).toEqual([
      'refs/tolva/pull/1',
      'refs/tolva/revise/3',
      'tolva/merged',
    ]);
    const left = git('for-each-ref', '--format=%(refname)', 'refs/tolva', 'refs/heads/tolva');
    expect(left.split('\n').toSorted()).toEqual([
      'refs/heads/tolva/ahead',
      'refs/heads/tolva/history',
      'refs/tolva/pull/2',
      'refs/tolva/revise/2',
    ]);
    expect(await pruneCloneRefs(root, [2])).toEqual([]);
  });
});
