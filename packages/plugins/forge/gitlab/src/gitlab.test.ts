import { describe, expect, it } from 'vitest';
import { api, head, mergeRequest, recordedFetch, repo, type Recorded } from './api.fixtures.ts';
import { gitlabForge } from './gitlab.ts';
import type { QuotaStore } from './quota.ts';

const open = (responses: Record<string, Recorded>, quotas: QuotaStore = new Map()) => {
  const fetch = recordedFetch(responses);
  return { fetch, forge: gitlabForge({ repo, token: 'glpat-x', fetch, quotas }) };
};

describe('gitlabForge', () => {
  it('reads the project with the token, its path encoded, and keeps the rate limit', async () => {
    const headers = {
      'ratelimit-limit': '2000',
      'ratelimit-remaining': '1990',
      'ratelimit-reset': '1764936000',
    };
    const { fetch, forge } = open({
      [`GET ${api}`]: { body: { default_branch: 'main' }, headers },
    });
    expect(await forge.defaultBranch()).toBe('main');
    expect(fetch.mock.calls[0]?.[1].headers).toMatchObject({ authorization: 'Bearer glpat-x' });
    expect(forge.quota?.()).toMatchObject({
      key: 'gitlab:gitlab.com:token',
      limit: 2000,
      remaining: 1990,
      resetAt: '2025-12-05T12:00:00.000Z',
    });
  });

  it('reads a merge request from a fork with the fork path', async () => {
    const fork = { ...mergeRequest, source_project_id: 99 };
    const { forge } = open({
      [`GET ${api}/merge_requests/7`]: { body: fork },
      'GET https://gitlab.com/api/v4/projects/99': { body: { path_with_namespace: 'alice/proj' } },
    });
    expect(await forge.pullRequest(7)).toMatchObject({
      number: 7,
      headRepo: 'alice/proj',
      mergeability: 'clean',
    });
  });

  it('finds, creates, and lists merge requests', async () => {
    const { fetch, forge } = open({
      [`GET ${api}/merge_requests?state=opened&source_branch=tolva%2Fparser&per_page=1`]: {
        body: [mergeRequest],
      },
      [`POST ${api}/merge_requests`]: { status: 201, body: mergeRequest },
      [`GET ${api}/merge_requests?state=opened&per_page=100`]: { body: [mergeRequest] },
    });
    const pull = { number: 7, url: mergeRequest.web_url };
    expect(await forge.findOpenPullRequest('tolva/parser')).toEqual(pull);
    const input = { head: 'tolva/parser', base: 'main', title: 'T', body: 'B' };
    expect(await forge.createPullRequest(input)).toEqual(pull);
    const posted = fetch.mock.calls.find(([, init]) => init.method === 'POST')?.[1].body;
    expect(JSON.parse(String(posted))).toEqual({
      source_branch: 'tolva/parser',
      target_branch: 'main',
      title: 'T',
      description: 'B',
    });
    expect(await forge.openPullRequests()).toEqual([
      {
        number: 7,
        headSha: head,
        headRef: 'tolva/parser',
        headRepo: 'group/sub/proj',
        draft: false,
        createdAt: mergeRequest.created_at,
      },
    ]);
  });

  it('merges only at the expected head', async () => {
    const merged = { ...mergeRequest, state: 'merged', merge_commit_sha: 'e'.repeat(40) };
    const { fetch, forge } = open({ [`PUT ${api}/merge_requests/7/merge`]: { body: merged } });
    expect(await forge.merge(7, head, 'Merge !7')).toEqual({
      merged: true,
      sha: 'e'.repeat(40),
      message: 'merged',
    });
    expect(JSON.parse(String(fetch.mock.calls[0]?.[1].body))).toEqual({
      sha: head,
      merge_commit_message: 'Merge !7',
    });
    const moved = open({
      [`PUT ${api}/merge_requests/7/merge`]: {
        status: 409,
        body: { message: 'SHA does not match HEAD of source branch' },
      },
    });
    expect(await moved.forge.merge(7, head, 'x')).toMatchObject({
      merged: false,
      message: expect.stringContaining('409'),
    });
  });

  it('rebases only from the expected head', async () => {
    const { fetch, forge } = open({
      [`GET ${api}/merge_requests/7`]: { body: mergeRequest },
      [`PUT ${api}/merge_requests/7/rebase`]: { status: 202, body: { rebase_in_progress: true } },
    });
    await forge.updateBranch(7, head);
    expect(fetch.mock.calls.at(-1)?.[0]).toBe(`${api}/merge_requests/7/rebase`);
    await expect(forge.updateBranch(7, 'f'.repeat(40))).rejects.toThrow('not the expected');
  });

  it('reads commit statuses as gates and posts one, tolerating an unchanged state', async () => {
    const statuses = [
      {
        name: 'test',
        status: 'success',
        target_url: 'https://gitlab.com/j/1',
        description: null,
        allow_failure: false,
      },
      { name: 'lint', status: 'failed', target_url: null, description: null, allow_failure: true },
      {
        name: 'tolva/verify',
        status: 'pending',
        target_url: null,
        description: 'tolva: verifying',
      },
    ];
    const { fetch, forge } = open({
      [`GET ${api}/repository/commits/${head}/statuses?per_page=100`]: { body: statuses },
      [`POST ${api}/statuses/${head}`]: {
        status: 400,
        body: { message: 'Cannot transition status via :enqueue from :pending' },
      },
    });
    expect(await forge.checks(head)).toEqual([
      { name: 'test', conclusion: 'success', url: 'https://gitlab.com/j/1' },
      { name: 'lint', conclusion: 'neutral' },
      { name: 'tolva/verify', conclusion: 'pending', description: 'tolva: verifying' },
    ]);
    await forge.setStatus(head, 'tolva/verify', 'pending', 'tolva: verifying');
    expect(JSON.parse(String(fetch.mock.calls.at(-1)?.[1].body))).toEqual({
      name: 'tolva/verify',
      state: 'pending',
      description: 'tolva: verifying',
    });
  });

  it('pushes over HTTPS as oauth2 with the same token, kept out of the URL, and can skip CI', async () => {
    const forge = gitlabForge({
      repo,
      token: async () => 'fresh',
      baseUrl: 'https://gitlab.example.com/',
    });
    expect(await forge.pushTarget?.()).toEqual({
      url: 'https://gitlab.example.com/group/sub/proj.git',
      username: 'oauth2',
      password: 'fresh',
      skipCiOptions: ['ci.skip'],
    });
    expect(forge.web.pull).toBe(
      'https://gitlab.example.com/group/sub/proj/-/merge_requests/{number}',
    );
    expect(forge.web.issue).toBe('https://gitlab.example.com/group/sub/proj/-/issues/{number}');
    expect(forge.web.run).toBe('https://gitlab.example.com/group/sub/proj/-/pipelines/{id}');
  });

  it('offers GETs under the project to CI plugins', async () => {
    const { forge } = open({
      [`GET ${api}/pipelines?sha=${head}`]: { body: [{ id: 1 }] },
      [`GET ${api}/jobs/5/artifacts`]: { body: 'PK' },
    });
    expect(forge.api?.forge).toBe('gitlab');
    expect(await forge.api?.json(`/pipelines?sha=${head}`)).toEqual([{ id: 1 }]);
    expect(new TextDecoder().decode(await forge.api?.bytes('/jobs/5/artifacts'))).toBe('PK');
  });

  it('surfaces API errors with status and body, never the token', async () => {
    const { forge } = open({});
    const failure = forge.defaultBranch();
    await expect(failure).rejects.toThrow('GitLab GET  failed: 404 {"message":"404 Not Found"}');
    await expect(failure).rejects.not.toThrow('glpat-x');
  });

  it('replaces a merge request description', async () => {
    const { fetch, forge } = open({ [`PUT ${api}/merge_requests/7`]: { body: mergeRequest } });
    await forge.updateBody(7, 'New body');
    expect(JSON.parse(fetch.mock.calls[0]?.[1].body as string)).toEqual({
      description: 'New body',
    });
  });

  it('reads the changes feed through the forge, surfacing a failed read', async () => {
    const { forge } = open({});
    await expect(forge.changes?.(undefined)).rejects.toThrow('404');
  });
});
