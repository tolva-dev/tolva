import type { ForgeApi } from '@tolva/core';
import { zipOf } from '@tolva/core/testing';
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
    pull: 'https://github.com/o/r/pull/{number}',
    issue: 'https://github.com/o/r/issues/{number}',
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
    updateBranch: vi.fn(async () => undefined),
    merge: vi.fn(async () => ({ merged: true, sha: 'm'.repeat(40), message: 'merged' })),
    closePullRequest: vi.fn(async () => undefined),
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
    createRelease: vi.fn(async (release) => `https://github.com/o/r/releases/tag/${release.tag}`),
    comments: vi.fn(async () => []),
    issueComments: vi.fn(async () => []),
    canWrite: vi.fn(async () => false),
    commitDate: vi.fn(async () => undefined),
    changedFiles: vi.fn(async () => []),
    reviews: vi.fn(async () => []),
    submittedReviews: vi.fn(async () => []),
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

/** A GitHub API serving one completed Actions run of any commit with these artifacts, zipped. */
export function actionsApi(artifacts: Record<string, Record<string, string>>): ForgeApi {
  const names = Object.keys(artifacts);
  const listed = names.map((name, id) => ({ id, name, expired: false }));
  const json = async (path: string) =>
    path.startsWith('/actions/runs?')
      ? { workflow_runs: [{ id: 1, status: 'completed' }] }
      : { artifacts: listed };
  const bytes = async (path: string) => {
    const id = Number(/\/actions\/artifacts\/(\d+)\/zip$/.exec(path)?.[1]);
    return zipOf(artifacts[names[id] ?? ''] ?? {});
  };
  return { forge: 'github', json: vi.fn(json) as ForgeApi['json'], bytes: vi.fn(bytes) };
}

/** A workflow file, so the repository detects GitHub Actions as its CI. */
export const actionsWorkflow = { '.github/workflows/ci.yml': 'on: push\njobs: {}\n' };
