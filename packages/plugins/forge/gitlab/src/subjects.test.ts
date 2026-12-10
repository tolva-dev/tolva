import { describe, expect, it } from 'vitest';
import { api, issue, mergeRequest, recordedFetch, repo } from './api.fixtures.ts';
import { gitlabForge } from './gitlab.ts';

const note = (id: number, body: string, system = false) => ({
  id,
  body,
  system,
  author: { username: 'alice' },
  created_at: '2026-12-01T10:00:00.000Z',
});
const notes = 'notes?sort=asc&order_by=created_at&per_page=100';

describe('numbers shared by issues and merge requests', () => {
  it('means the merge request when one has the number, else the issue', async () => {
    const fetch = recordedFetch({
      [`GET ${api}/merge_requests/7`]: { body: mergeRequest },
      [`GET ${api}/issues/3`]: { body: issue },
      [`GET ${api}/merge_requests/7/${notes}`]: {
        body: [note(1, 'hi'), note(2, 'added label', true)],
      },
      [`POST ${api}/issues/3/notes`]: { status: 201, body: note(11, 'x') },
    });
    const forge = gitlabForge({ repo, token: 't', fetch });
    expect(await forge.issue(7)).toMatchObject({ number: 7, pull: true, state: 'open' });
    expect(await forge.issue(3)).toMatchObject({ number: 3, pull: false, labels: ['tolva:idea'] });
    expect(await forge.issueComments(7)).toEqual([
      { author: 'alice', body: 'hi', createdAt: '2026-12-01T10:00:00.000Z' },
    ]);
    expect(await forge.comment(3, 'x')).toBe(
      'https://gitlab.com/group/sub/proj/-/issues/3#note_11',
    );
  });

  it('means the issue once the forge has read it as one', async () => {
    const fetch = recordedFetch({
      [`GET ${api}/issues?state=opened&labels=tolva%3Aidea&order_by=created_at&sort=desc&per_page=100`]:
        { body: [{ ...issue, iid: 7 }] },
      [`PUT ${api}/issues/7`]: { body: { ...issue, iid: 7 } },
    });
    const forge = gitlabForge({ repo, token: 't', fetch });
    expect((await forge.openIssues('tolva:idea')).map((each) => each.number)).toEqual([7]);
    await forge.addLabels(7, ['a', 'b']);
    expect(fetch.mock.calls.at(-1)?.[0]).toBe(`${api}/issues/7`);
    expect(JSON.parse(String(fetch.mock.calls.at(-1)?.[1].body))).toEqual({ add_labels: 'a,b' });
  });

  it('addresses the kind the caller names, without probing and over what it saw before', async () => {
    const fetch = recordedFetch({
      [`GET ${api}/issues/7`]: { body: { ...issue, iid: 7 } },
      [`GET ${api}/merge_requests/7/${notes}`]: { body: [note(1, 'review')] },
      [`PUT ${api}/merge_requests/7`]: { body: mergeRequest },
    });
    const forge = gitlabForge({ repo, token: 't', fetch });
    expect(await forge.issue(7, 'issue')).toMatchObject({ number: 7, pull: false });
    expect(await forge.comments(7, 'pull')).toEqual(['review']);
    await forge.addLabels(7, ['a'], 'pull');
    expect(fetch.mock.calls.map((call) => call[0])).toEqual([
      `${api}/issues/7`,
      `${api}/merge_requests/7/${notes}`,
      `${api}/merge_requests/7`,
    ]);
  });

  it('updates the summary note in place, keyed by its marker', async () => {
    const fetch = recordedFetch({
      [`GET ${api}/merge_requests/7`]: { body: mergeRequest },
      [`GET ${api}/merge_requests/7/${notes}`]: { body: [note(4, '<!-- m -->\nold')] },
      [`PUT ${api}/merge_requests/7/notes/4`]: { body: note(4, '<!-- m -->\nnew') },
    });
    const forge = gitlabForge({ repo, token: 't', fetch });
    expect(await forge.upsertComment(7, '<!-- m -->', 'new')).toBe(
      'https://gitlab.com/group/sub/proj/-/merge_requests/7#note_4',
    );
    expect(JSON.parse(String(fetch.mock.calls.at(-1)?.[1].body))).toEqual({
      body: '<!-- m -->\nnew',
    });
  });

  it('creates and closes issues with GitLab fields, and keeps labels it has', async () => {
    const fetch = recordedFetch({
      [`POST ${api}/issues`]: { status: 201, body: issue },
      [`PUT ${api}/issues/3`]: { body: { ...issue, state: 'closed' } },
      [`POST ${api}/labels`]: { status: 409, body: { message: 'Label already exists' } },
    });
    const forge = gitlabForge({ repo, token: 't', fetch });
    await forge.createIssue({ title: 'T', body: 'B', labels: ['x', 'y'] });
    expect(JSON.parse(String(fetch.mock.calls[0]?.[1].body))).toEqual({
      title: 'T',
      description: 'B',
      labels: 'x,y',
    });
    expect((await forge.updateIssue(3, { state: 'closed' })).state).toBe('closed');
    expect(JSON.parse(String(fetch.mock.calls[1]?.[1].body))).toEqual({ state_event: 'close' });
    await forge.ensureLabels?.([{ name: 'tolva:hold', color: 'b60205', description: 'Stop' }]);
    expect(JSON.parse(String(fetch.mock.calls[2]?.[1].body))).toMatchObject({ color: '#b60205' });
  });
});
