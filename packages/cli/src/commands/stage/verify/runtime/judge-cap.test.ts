import { describe, expect, it } from 'vitest';
import type { Config } from '../../../../runtime/config/config.ts';
import { callAllowance, defaultJudgeCalls, judgeCallCap } from './judge-cap.ts';

function config(owner?: number, repo?: number): Config {
  return {
    owner: owner === undefined ? undefined : { runtime: { judgeCalls: owner } },
    repo: repo === undefined ? undefined : { verify: { runtime: { judgeCalls: repo } } },
    issues: [],
  };
}

describe('judgeCallCap', () => {
  it.each([
    { owner: undefined, repo: undefined, cap: defaultJudgeCalls },
    { owner: 4, repo: undefined, cap: 4 },
    { owner: undefined, repo: 3, cap: 3 },
    { owner: 4, repo: 7, cap: 4 },
    { owner: 4, repo: 0, cap: 0 },
  ])('is $cap for owner $owner and repository $repo', ({ owner, repo, cap }) => {
    expect(judgeCallCap(config(owner, repo))).toBe(cap);
  });
});

describe('callAllowance', () => {
  it('allows calls up to the cap, then says why not', () => {
    const allowance = callAllowance(2);
    expect([allowance(), allowance(), allowance()]).toEqual([
      undefined,
      undefined,
      'the run already made its 2 judge-case calls (judgeCalls)',
    ]);
  });
});
