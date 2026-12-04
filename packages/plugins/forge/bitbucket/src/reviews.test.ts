import { describe, expect, it } from 'vitest';
import { api, page, pullRequest, recordedFetch, repo, type Recorded } from './api.fixtures.ts';
import { bitbucketForge } from './bitbucket.ts';

const open = (responses: Record<string, Recorded>) => {
  const fetch = recordedFetch(responses);
  return { fetch, forge: bitbucketForge({ repo, token: 't', fetch, quotas: new Map() }) };
};
const comments = `${api}/pullrequests/7/comments`;
const bodies = (fetch: ReturnType<typeof recordedFetch>) =>
  fetch.mock.calls
    .filter(([, init]) => init.method === 'POST')
    .map(([, init]) => JSON.parse(String(init.body)));

describe('reviews', () => {
  it('posts line comments inline and lists the ones Bitbucket refused in the body', async () => {
    let posted = 0;
    const fetch = recordedFetch({});
    fetch.mockImplementation(async (_url, init) => {
      posted += 1;
      const body = JSON.parse(String(init.body)) as { inline?: { path: string } };
      if (body.inline?.path === 'gone.ts') return new Response('{}', { status: 400 });
      return new Response(JSON.stringify({ id: 90 + posted }), { status: 201 });
    });
    const forge = bitbucketForge({ repo, token: 't', fetch, quotas: new Map() });
    const url = await forge.createReview(7, {
      commitId: 'x',
      body: 'Looks fine.',
      comments: [
        { path: 'a.ts', line: 3, body: 'Rename this.' },
        { path: 'gone.ts', line: 1, body: 'Drop this.' },
      ],
    });
    expect(bodies(fetch)).toEqual([
      { content: { raw: 'Rename this.' }, inline: { path: 'a.ts', to: 3 } },
      { content: { raw: 'Drop this.' }, inline: { path: 'gone.ts', to: 1 } },
      { content: { raw: 'Looks fine.\n- `gone.ts:1`: Drop this.' } },
    ]);
    expect(url).toBe('https://bitbucket.org/team/app/pull-requests/7#comment-93');
    expect(fetch.mock.calls[0]?.[0]).toBe(comments);
  });

  it('reads approvals and change requests of the participants', async () => {
    const participants = [
      { user: { nickname: 'bob' }, role: 'REVIEWER', approved: true, state: 'approved' },
      {
        user: { nickname: 'carol' },
        role: 'REVIEWER',
        approved: false,
        state: 'changes_requested',
      },
      { user: { nickname: 'dave' }, role: 'PARTICIPANT', approved: false, state: null },
    ];
    const { forge } = open({
      [`GET ${api}/pullrequests/7`]: { body: { ...pullRequest, participants } },
    });
    expect(await forge.submittedReviews(7)).toEqual([
      { author: 'bob', state: 'approved', commitId: '', body: '' },
      { author: 'carol', state: 'changes_requested', commitId: '', body: '' },
    ]);
  });

  it('reads inline comments with their resolution, an outdated one without a line', async () => {
    const values = [
      {
        id: 1,
        content: { raw: 'general' },
        user: { nickname: 'bob' },
        created_on: '2026-12-01T09:00:00+00:00',
      },
      {
        id: 2,
        content: { raw: 'fix' },
        user: { nickname: 'bob' },
        created_on: '2026-12-01T09:00:00+00:00',
        inline: { path: 'a.ts', from: null, to: 4 },
        resolution: { type: 'comment_resolution' },
      },
      {
        id: 3,
        content: { raw: 'old' },
        user: { nickname: 'bob' },
        created_on: '2026-12-01T09:00:00+00:00',
        inline: { path: 'b.ts', from: null, to: 9, outdated: true },
      },
    ];
    const { forge } = open({ [`GET ${comments}?pagelen=100`]: { body: page(values) } });
    expect(await forge.reviewComments(7)).toEqual([
      { author: 'bob', path: 'a.ts', line: 4, commitId: '', body: 'fix', resolved: true },
      { author: 'bob', path: 'b.ts', line: null, commitId: '', body: 'old', resolved: false },
    ]);
  });

  it('says who may write from the workspace permissions, false without access to them', async () => {
    const permissions = `https://api.bitbucket.org/2.0/workspaces/team/permissions/repositories/app?pagelen=100`;
    const { forge } = open({
      [`GET ${permissions}`]: {
        body: page([
          { permission: 'write', user: { nickname: 'bob' } },
          { permission: 'read', user: { nickname: 'eve' } },
        ]),
      },
    });
    expect(await forge.canWrite('bob')).toBe(true);
    expect(await forge.canWrite('eve')).toBe(false);
    expect(await open({}).forge.canWrite('bob')).toBe(false);
  });

  it('falls back to the token user own permission without workspace admin', async () => {
    const root = 'https://api.bitbucket.org/2.0';
    const own = `${root}/user/permissions/repositories?q=${encodeURIComponent('repository.full_name="team/app"')}`;
    const { forge } = open({
      [`GET ${root}/user`]: { body: { nickname: 'me' } },
      [`GET ${own}`]: { body: page([{ permission: 'admin' }]) },
    });
    expect(await forge.canWrite('me')).toBe(true);
    expect(await forge.canWrite('bob')).toBe(false);
  });
});
