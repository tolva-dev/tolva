import type { Forge, ForgeSite, PullRequestDetails } from '@tolva/forge';
import { vi } from 'vitest';

/** A GitHub-shaped site for `o/r`, so report links read as they do on github.com. */
export const fakeSite: ForgeSite = {
  name: 'GitHub',
  web: {
    blob: 'https://github.com/o/r/blob/{ref}/{path}',
    commit: 'https://github.com/o/r/commit/{sha}',
    line: '#L{start}',
    lines: '#L{start}-L{end}',
  },
  limits: { commentChars: 65_536 },
};

export function fakeForge(overrides: Partial<Forge> = {}): Forge {
  return {
    repo: { owner: 'o', name: 'r' },
    ...fakeSite,
    defaultBranch: async () => 'main',
    findOpenPullRequest: vi.fn(async () => undefined),
    createPullRequest: vi.fn(async () => ({ number: 3, url: 'https://github.com/o/r/pull/3' })),
    pullRequest: vi.fn(async () => {
      throw new Error('pullRequest not stubbed');
    }),
    checks: vi.fn(async () => []),
    setStatus: vi.fn(async () => undefined),
    upsertComment: vi.fn(async () => 'https://github.com/o/r/pull/1#issuecomment-1'),
    artifact: vi.fn(async () => undefined),
    updateBranch: vi.fn(async () => undefined),
    merge: vi.fn(async () => ({ merged: true, sha: 'm'.repeat(40), message: 'merged' })),
    addLabels: vi.fn(async () => undefined),
    removeLabel: vi.fn(async () => undefined),
    ensureLabels: vi.fn(async () => undefined),
    createIssue: vi.fn(async (input) => ({
      number: 9,
      url: 'https://github.com/o/r/issues/9',
      ...input,
      state: 'open' as const,
    })),
    updateIssue: vi.fn(async (number, changes) => ({
      number,
      url: `https://github.com/o/r/issues/${number}`,
      title: '',
      body: '',
      labels: [],
      state: 'open' as const,
      ...changes,
    })),
    issue: vi.fn(async (number) => ({
      number,
      url: `https://github.com/o/r/issues/${number}`,
      title: '',
      body: '',
      labels: [],
      state: 'open' as const,
      pull: false,
    })),
    openIssues: vi.fn(async () => []),
    labeledIssues: vi.fn(async () => []),
    findIssue: vi.fn(async () => undefined),
    createReview: vi.fn(async () => 'https://github.com/o/r/pull/5#pullrequestreview-1'),
    compare: vi.fn(async () => []),
    resolveRef: vi.fn(async () => 'c'.repeat(40)),
    latestRelease: vi.fn(async () => 'v9.9.9'),
    openPullRequests: vi.fn(async () => []),
    hold: vi.fn(async () => undefined),
    closedPullRequests: vi.fn(async () => []),
    comment: vi.fn(async () => 'https://github.com/o/r/pull/5#issuecomment-2'),
    updateBody: vi.fn(async () => undefined),
    comments: vi.fn(async () => []),
    issueComments: vi.fn(async () => []),
    canWrite: vi.fn(async () => false),
    commitDate: vi.fn(async () => undefined),
    changedFiles: vi.fn(async () => []),
    reviews: vi.fn(async () => []),
    reviewComments: vi.fn(async () => []),
    ...overrides,
  };
}

export function pullDetails(overrides: Partial<PullRequestDetails> = {}): PullRequestDetails {
  return {
    number: 5,
    url: 'https://github.com/o/r/pull/5',
    title: 'Bump vite from 7.4.1 to 7.4.2',
    body: '',
    author: 'dependabot[bot]',
    headSha: 'h'.repeat(40),
    headRef: 'dependabot/npm_and_yarn/vite-7.4.2',
    headRepo: 'o/r',
    baseRef: 'main',
    baseSha: 'b'.repeat(40),
    draft: false,
    labels: [],
    mergeability: 'clean',
    ...overrides,
  };
}
