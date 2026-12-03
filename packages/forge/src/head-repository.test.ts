import { describe, expect, it, vi } from 'vitest';
import { fromRepository, repositoryBranches, repositoryPulls } from './head-repository.ts';

const repo = { owner: 'o', name: 'r' };

describe('fromRepository', () => {
  it.each([
    ['the repository itself', 'o/r', true],
    ['the repository in another case', 'O/R', true],
    ['a fork', 'fork/r', false],
    ['a deleted fork', '', false],
    ['an unknown head repository', undefined, false],
  ])('is %s: %s', (_name, headRepo, expected) => {
    expect(fromRepository({ headRepo }, repo)).toBe(expected);
    expect(fromRepository({ headRepo }, 'o/r')).toBe(expected);
  });
});

describe('repositoryPulls', () => {
  it('leaves out the pull requests from forks', async () => {
    const pull = (number: number, headRepo?: string) => ({ number, headRef: 'tolva/x', headRepo });
    const open = [pull(1, 'o/r'), pull(2, 'fork/r'), pull(3)];
    const closed = [pull(4, 'fork/r'), pull(5, 'o/r')];
    const forge = {
      repo,
      openPullRequests: vi.fn(async () => open as never),
      closedPullRequests: vi.fn(async () => closed as never),
    };
    const pulls = await repositoryPulls(forge);
    expect(pulls.open.map(({ number }) => number)).toEqual([1]);
    expect(pulls.closed.map(({ number }) => number)).toEqual([5]);
    expect(repositoryBranches(open, 'o/r')).toEqual([open[0]]);
  });
});
