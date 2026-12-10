import { describe, expect, it } from 'vitest';
import {
  api,
  issue,
  page,
  pullRequest,
  recordedFetch,
  repo,
  type Recorded,
} from './api.fixtures.ts';
import { bitbucketForge } from './bitbucket.ts';

const open = (responses: Record<string, Recorded>) => {
  const fetch = recordedFetch(responses);
  return { fetch, forge: bitbucketForge({ repo, token: 't', fetch, quotas: new Map() }) };
};
const q = (bbql: string) => `q=${encodeURIComponent(bbql)}`;
const states = 'state="new" OR state="open" OR state="submitted" OR state="on hold"';
const openIdeas = `${api}/issues?${q(`content.raw ~ "tolva:idea" AND (${states})`)}&sort=-created_on&pagelen=50`;
const sent = (fetch: ReturnType<typeof recordedFetch>, method: string) =>
  JSON.parse(String(fetch.mock.calls.findLast(([, init]) => init.method === method)?.[1].body));

describe('issues', () => {
  it('lists open issues carrying the label, not ones that only mention it', async () => {
    const mentions = { ...issue, id: 4, content: { raw: 'see tolva:idea' } };
    const { forge } = open({ [`GET ${openIdeas}`]: { body: page([issue, mentions]) } });
    expect(await forge.openIssues('tolva:idea')).toEqual([
      {
        number: 3,
        url: issue.links.html.href,
        title: 'Parser idea',
        body: 'Parse things <!-- tolva:idea -->',
        labels: ['tolva:idea'],
        state: 'open',
      },
    ]);
  });

  it('reads no issues where the repository has no issue tracker', async () => {
    const { forge } = open({});
    expect(await forge.openIssues('tolva:idea')).toEqual([]);
    expect(await forge.findIssue('<!-- m -->', 'tolva:idea')).toBeUndefined();
  });

  it('creates an issue with its labels and keeps them when the body changes', async () => {
    const { fetch, forge } = open({
      [`POST ${api}/issues`]: { status: 201, body: issue },
      [`GET ${api}/issues/3`]: { body: issue },
      [`PUT ${api}/issues/3`]: { body: { ...issue, state: 'resolved' } },
    });
    await forge.createIssue({ title: 'T', body: 'B', labels: ['tolva:idea'] });
    expect(sent(fetch, 'POST')).toEqual({
      title: 'T',
      content: { raw: 'B\n\n[//]: # (tolva-labels: tolva:idea)' },
    });
    const closed = await forge.updateIssue(3, { body: 'New', state: 'closed' });
    expect(sent(fetch, 'PUT')).toEqual({
      content: { raw: 'New\n\n[//]: # (tolva-labels: tolva:idea)' },
      state: 'resolved',
    });
    expect(closed.state).toBe('closed');
  });

  it('addresses a shared number as the pull request, else the issue', async () => {
    const { fetch, forge } = open({
      [`GET ${api}/pullrequests/7`]: { body: pullRequest },
      [`GET ${api}/issues/3`]: { body: issue },
      [`POST ${api}/issues/3/comments`]: {
        status: 201,
        body: {
          id: 50,
          content: { raw: 'hi' },
          links: { html: { href: 'https://bitbucket.org/team/app/issues/3#comment-50' } },
        },
      },
    });
    expect(await forge.issue(7)).toMatchObject({
      number: 7,
      pull: true,
      labels: ['tolva:verified'],
    });
    expect(await forge.issue(3)).toMatchObject({ number: 3, pull: false });
    expect(await forge.comment(3, 'hi')).toBe('https://bitbucket.org/team/app/issues/3#comment-50');
    expect(fetch.mock.calls.map(([url]) => url)).toContain(`${api}/pullrequests/3`);
  });

  it('addresses the kind the caller names, without probing and over what it saw before', async () => {
    const { fetch, forge } = open({
      [`GET ${api}/issues/7`]: { body: { ...issue, id: 7 } },
      [`GET ${api}/pullrequests/7/comments?sort=created_on&pagelen=100`]: {
        body: page([
          {
            id: 1,
            content: { raw: 'review' },
            user: null,
            created_on: '2026-12-01T09:00:00+00:00',
          },
        ]),
      },
      [`GET ${api}/pullrequests/7`]: { body: pullRequest },
      [`PUT ${api}/pullrequests/7`]: { body: pullRequest },
    });
    expect(await forge.issue(7, 'issue')).toMatchObject({ number: 7, pull: false });
    expect(await forge.comments(7, 'pull')).toEqual(['review']);
    await forge.addLabels(7, ['a'], 'pull');
    expect(fetch.mock.calls.map(([url, init]) => `${init.method ?? 'GET'} ${url}`)).toEqual([
      `GET ${api}/issues/7`,
      `GET ${api}/pullrequests/7/comments?sort=created_on&pagelen=100`,
      `GET ${api}/pullrequests/7`,
      `PUT ${api}/pullrequests/7`,
    ]);
  });

  it('updates the comment carrying the marker, people comments only', async () => {
    const comments = [
      {
        id: 1,
        content: { raw: '' },
        user: { nickname: 'bot' },
        created_on: '2026-12-01T09:00:00+00:00',
      },
      {
        id: 2,
        content: { raw: 'gone' },
        deleted: true,
        user: null,
        created_on: '2026-12-01T09:00:00+00:00',
      },
      {
        id: 3,
        content: { raw: '<!-- m -->\nold' },
        user: { nickname: 'tolva' },
        created_on: '2026-12-01T09:30:00.5+00:00',
      },
    ];
    const { fetch, forge } = open({
      [`GET ${api}/pullrequests/7`]: { body: pullRequest },
      [`GET ${api}/pullrequests/7/comments?sort=created_on&pagelen=100`]: { body: page(comments) },
      [`PUT ${api}/pullrequests/7/comments/3`]: { body: comments[2] },
    });
    expect(await forge.issueComments(7)).toEqual([
      { author: 'tolva', body: '<!-- m -->\nold', createdAt: '2026-12-01T09:30:00.500Z' },
    ]);
    expect(await forge.upsertComment(7, '<!-- m -->', 'new')).toBe(
      'https://bitbucket.org/team/app/pull-requests/7#comment-3',
    );
    expect(sent(fetch, 'PUT')).toEqual({ content: { raw: '<!-- m -->\nnew' } });
  });

  it('finds the hold switch on an open issue, else an open pull request', async () => {
    const holding = { ...pullRequest, description: '[//]: # (tolva-labels: tolva:hold)' };
    const { forge } = open({
      [`GET ${api}/issues?${q(`content.raw ~ "tolva:hold" AND (${states})`)}&pagelen=50`]: {
        body: page([issue]),
      },
      [`GET ${api}/pullrequests?${q('state="OPEN" AND description ~ "tolva:hold"')}&pagelen=50`]: {
        body: page([holding]),
      },
    });
    expect(await forge.hold()).toBe(7);
  });
});
