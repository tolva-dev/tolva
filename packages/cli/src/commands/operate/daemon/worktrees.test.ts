import { describe, expect, it } from 'vitest';
import { staleWorktrees } from './worktrees.ts';

const listing = [
  'worktree /cache/o/r\nHEAD abc\nbranch refs/heads/main',
  'worktree /tmp/tolva-review-a1/tree\nHEAD abc\ndetached',
  'worktree /tmp/tolva-review-b2/tree\nHEAD abc\ndetached\nlocked by the owner',
  'worktree /home/me/scratch\nHEAD abc\ndetached',
  'worktree /gone/tree\nHEAD abc\ndetached\nprunable gitdir file points to non-existent location',
  'worktree /tmp/other-x/tree\nHEAD abc\ndetached',
].join('\n\n');

describe('staleWorktrees', () => {
  it("keeps the clone, locked trees, and checkouts that are not tolva's", () => {
    expect(staleWorktrees(`${listing}\n`, '/tmp')).toEqual([
      '/tmp/tolva-review-a1/tree',
      '/gone/tree',
    ]);
  });

  it('finds nothing in a clone without worktrees', () => {
    expect(
      staleWorktrees('worktree /cache/o/r\nHEAD abc\nbranch refs/heads/main\n', '/tmp'),
    ).toEqual([]);
  });
});
