import { describe, expect, it } from 'vitest';
import { remoteBranch } from './remote-branch.ts';

describe('remoteBranch', () => {
  it.each(['--upload-pack=touch x', '-x', 'a..b', 'a b', ''])('refuses %j', async (branch) => {
    await expect(remoteBranch('.', branch)).rejects.toThrow('Not a branch tolva pushes');
  });
});
