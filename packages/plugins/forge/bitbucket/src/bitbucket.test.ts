import { describe, expect, it } from 'vitest';
import {
  api,
  base,
  commitLookups,
  head,
  page,
  pullRequest,
  recordedFetch,
  repo,
  type Recorded,
} from './api.fixtures.ts';
import { bitbucketForge, pushUser } from './bitbucket.ts';
import type { QuotaStore } from './quota.ts';

const open = (responses: Record<string, Recorded>, quotas: QuotaStore = new Map()) => {
  const fetch = recordedFetch({ ...commitLookups, ...responses });
  return { fetch, forge: bitbucketForge({ repo, token: 'bb-x', fetch, quotas }) };
};
const q = (bbql: string) => `q=${encodeURIComponent(bbql)}`;
const sent = (fetch: ReturnType<typeof recordedFetch>, method: string) =>
  JSON.parse(String(fetch.mock.calls.findLast(([, init]) => init.method === method)?.[1].body));

describe('bitbucketForge', () => {
  it('reads the repository with a Bearer token and keeps the rate limit', async () => {
    const headers = { 'x-ratelimit-limit': '1000', 'x-ratelimit-nearlimit': 'false' };
    const { fetch, forge } = open({
      [`GET ${api}`]: { body: { mainbranch: { name: 'main' } }, headers },
    });
    expect(await forge.defaultBranch()).toBe('main');
    expect(fetch.mock.calls[0]?.[1].headers).toMatchObject({ authorization: 'Bearer bb-x' });
    expect(forge.quota?.()).toMatchObject({ key: 'bitbucket:token', limit: 1000, remaining: 1000 });
  });

  it('sends an API token as Basic auth with its account', async () => {
    const fetch = recordedFetch({ [`GET ${api}`]: { body: { mainbranch: { name: 'main' } } } });
    await bitbucketForge({ repo, token: 'tok', username: 'me@example.com', fetch }).defaultBranch();
    const basic = `Basic ${Buffer.from('me@example.com:tok').toString('base64')}`;
    expect(fetch.mock.calls[0]?.[1].headers).toMatchObject({ authorization: basic });
  });

  it('reads a pull request with full hashes, its labels, and a conflict from the diffstat', async () => {
    const { forge } = open({
      [`GET ${api}/pullrequests/7`]: { body: pullRequest },
      [`GET ${api}/pullrequests/7/diffstat?pagelen=100`]: {
        body: page([{ status: 'merge conflict', new: { path: 'a.ts' }, old: { path: 'a.ts' } }]),
      },
    });
    expect(await forge.pullRequest(7)).toEqual({
      number: 7,
      url: pullRequest.links.html.href,
      title: 'Add parser',
      body: 'Closes #3',
      author: 'alice',
      headSha: head,
      headRef: 'tolva/parser',
      headRepo: 'team/app',
      baseRef: 'main',
      baseSha: base,
      draft: false,
      labels: ['tolva:verified'],
      mergeability: 'conflict',
      state: 'open',
      createdAt: '2026-11-30T09:00:00.123Z',
    });
  });

  it('finds, creates, and lists pull requests, following the next page', async () => {
    const second = `${api}/pullrequests?state=OPEN&pagelen=50&page=2`;
    const fork = {
      ...pullRequest,
      id: 8,
      source: { ...pullRequest.source, repository: { full_name: 'alice/app' } },
    };
    const { fetch, forge } = open({
      [`GET ${api}/pullrequests?${q('state="OPEN" AND source.branch.name="tolva/parser"')}&pagelen=1`]:
        {
          body: page([pullRequest]),
        },
      [`POST ${api}/pullrequests`]: { status: 201, body: pullRequest },
      [`GET ${api}/pullrequests?state=OPEN&pagelen=50`]: { body: page([pullRequest], second) },
      [`GET ${second}`]: { body: page([fork]) },
    });
    const pull = { number: 7, url: pullRequest.links.html.href };
    expect(await forge.findOpenPullRequest('tolva/parser')).toEqual(pull);
    expect(
      await forge.createPullRequest({ head: 'tolva/parser', base: 'main', title: 'T', body: 'B' }),
    ).toEqual(pull);
    expect(sent(fetch, 'POST')).toEqual({
      title: 'T',
      description: 'B',
      source: { branch: { name: 'tolva/parser' } },
      destination: { branch: { name: 'main' } },
    });
    const listed = await forge.openPullRequests();
    expect(listed.map((each) => [each.number, each.headSha, each.headRepo])).toEqual([
      [7, head, 'team/app'],
      [8, head, undefined],
    ]);
  });

  it('merges only while the head is the expected one', async () => {
    const merged = { ...pullRequest, state: 'MERGED', merge_commit: { hash: 'e'.repeat(12) } };
    const { fetch, forge } = open({
      [`GET ${api}/pullrequests/7`]: { body: pullRequest },
      [`POST ${api}/pullrequests/7/merge`]: { body: merged },
      [`GET ${api}/commit/${'e'.repeat(12)}?fields=hash`]: { body: { hash: 'e'.repeat(40) } },
    });
    expect(await forge.merge(7, head, 'Merge #7')).toEqual({
      merged: true,
      sha: 'e'.repeat(40),
      message: 'merged',
    });
    expect(sent(fetch, 'POST')).toEqual({ type: 'pullrequest', message: 'Merge #7' });
    const moved = await forge.merge(7, 'f'.repeat(40), 'x');
    expect(moved).toMatchObject({
      merged: false,
      message: expect.stringContaining('not the expected'),
    });
    expect(fetch.mock.calls.filter(([, init]) => init.method === 'POST')).toHaveLength(1);
  });

  it('cannot update a branch, and says so only for the expected head', async () => {
    const { forge } = open({ [`GET ${api}/pullrequests/7`]: { body: pullRequest } });
    await expect(forge.updateBranch(7, head)).rejects.toThrow('cannot update');
    await expect(forge.updateBranch(7, 'f'.repeat(40))).rejects.toThrow('not the expected');
  });

  it('reads commit statuses as gates and posts a build status keyed by its name', async () => {
    const statuses = [
      {
        key: 'a9f1',
        name: 'Pipeline #12 for main',
        state: 'SUCCESSFUL',
        url: 'https://bitbucket.org/p/12',
        description: null,
      },
      {
        key: 'tolva/verify',
        name: 'tolva/verify',
        state: 'INPROGRESS',
        url: null,
        description: 'verifying',
      },
      { key: 'ext', name: null, state: 'STOPPED', url: null, description: null },
    ];
    const { fetch, forge } = open({
      [`GET ${api}/commit/${head}/statuses?pagelen=100`]: { body: page(statuses) },
      [`POST ${api}/commit/${head}/statuses/build`]: { status: 201, body: statuses[1] },
    });
    expect(await forge.checks(head)).toEqual([
      { name: 'Pipeline #12 for main', conclusion: 'success', url: 'https://bitbucket.org/p/12' },
      { name: 'tolva/verify', conclusion: 'pending', description: 'verifying' },
      { name: 'ext', conclusion: 'failure' },
    ]);
    await forge.setStatus(head, 'tolva/verify', 'failure', 'tolva: 2 failing');
    expect(sent(fetch, 'POST')).toEqual({
      key: 'tolva/verify',
      name: 'tolva/verify',
      state: 'FAILED',
      description: 'tolva: 2 failing',
      url: `https://bitbucket.org/team/app/commits/${head}`,
    });
  });

  it('keeps labels in the description when labeling or rewriting a pull request', async () => {
    const { fetch, forge } = open({
      [`GET ${api}/pullrequests/7`]: { body: pullRequest },
      [`PUT ${api}/pullrequests/7`]: { body: pullRequest },
    });
    await forge.addLabels(7, ['tolva:landing']);
    expect(sent(fetch, 'PUT')).toEqual({
      title: 'Add parser',
      description: 'Closes #3\n\n[//]: # (tolva-labels: tolva:verified, tolva:landing)',
    });
    await forge.removeLabel(7, 'tolva:verified');
    expect(sent(fetch, 'PUT').description).toBe('Closes #3');
    await forge.updateBody(7, 'New body');
    expect(sent(fetch, 'PUT').description).toBe(
      'New body\n\n[//]: # (tolva-labels: tolva:verified)',
    );
  });

  it('pushes as x-token-auth with the same token, kept out of the URL', async () => {
    const forge = bitbucketForge({ repo, token: async () => 'fresh' });
    expect(await forge.pushTarget?.()).toEqual({
      url: 'https://bitbucket.org/team/app.git',
      username: 'x-token-auth',
      password: 'fresh',
    });
    expect(forge.web.pull).toBe('https://bitbucket.org/team/app/pull-requests/{number}');
    expect(forge.web.issue).toBe('https://bitbucket.org/team/app/issues/{number}');
    expect(forge.web.run).toBe('https://bitbucket.org/team/app/pipelines/results/{id}');
  });

  it.each([
    [undefined, 'x-token-auth'],
    ['me@example.com', 'x-bitbucket-api-token-auth'],
    ['alice', 'alice'],
  ])('pushes with %s as %s', (username, expected) => {
    expect(pushUser(username)).toBe(expected);
  });

  it('offers GETs under the repository to CI plugins', async () => {
    const { forge } = open({
      [`GET ${api}/pipelines/?pagelen=1`]: { body: page([{ uuid: '{1}' }]) },
      [`GET ${api}/downloads/tolva-${head}.zip`]: { body: 'PK' },
    });
    expect(forge.api?.forge).toBe('bitbucket');
    expect(await forge.api?.json('/pipelines/?pagelen=1')).toEqual(page([{ uuid: '{1}' }]));
    const bytes = await forge.api?.bytes(`/downloads/tolva-${head}.zip`);
    expect(new TextDecoder().decode(bytes)).toBe('PK');
  });

  it('surfaces API errors with status and body, never the token', async () => {
    const { forge } = open({});
    const failure = forge.defaultBranch();
    await expect(failure).rejects.toThrow('Bitbucket GET  failed: 404');
    await expect(failure).rejects.not.toThrow('bb-x');
  });

  it('follows no next page outside the API', async () => {
    const { fetch, forge } = open({
      [`GET ${api}/pullrequests?state=OPEN&pagelen=50`]: {
        body: page([], 'https://evil.example.com/x'),
      },
    });
    expect(await forge.openPullRequests()).toEqual([]);
    expect(fetch.mock.calls.map(([url]) => url)).not.toContain('https://evil.example.com/x');
  });
});
