import { describe, expect, it } from 'vitest';
import { api, head, page, recordedFetch, repo, type Recorded } from './api.fixtures.ts';
import { changeFeed } from './changes.ts';
import { conditional } from './conditional.ts';

const short = head.slice(0, 12);
const list = `${api}/pullrequests?state=OPEN&sort=-updated_on&pagelen=50`;
const statuses = `${api}/commit/${short}/statuses?pagelen=100`;
const activity = `${api}/pullrequests/activity?pagelen=50`;
const issues = `${api}/issues?q=${encodeURIComponent('updated_on > 2026-11-30')}&pagelen=50`;
const branch = `${api}/refs/branches/main`;
const now = () => new Date('2026-12-01T10:00:00.000Z');
const pull = (updated: string) => ({
  id: 7,
  updated_on: updated,
  draft: false,
  source: { commit: { hash: short } },
});
const comment = (raw: string, at: string) => ({ content: { raw }, created_on: at });

function feed(responses: Record<string, Recorded>) {
  return conditional({ repo, token: 't', fetch: recordedFetch(responses) });
}

describe('changeFeed', () => {
  const baseline: Record<string, Recorded> = {
    [`GET ${list}`]: { body: page([pull('2026-12-01T10:00:00+00:00')]), headers: { etag: '"l1"' } },
    [`GET ${statuses}`]: {
      body: page([{ key: 'p', state: 'INPROGRESS' }]),
      headers: { etag: '"s1"' },
    },
    [`GET ${activity}`]: { body: page([]), headers: { etag: '"a1"' } },
    [`GET ${issues}`]: { body: page([]) },
    [`GET ${api}`]: { body: { mainbranch: { name: 'main' } } },
    [`GET ${branch}`]: { body: { target: { hash: 'b'.repeat(40) } }, headers: { etag: '"b1"' } },
  };

  it('takes a baseline without triggers, then names what changed', async () => {
    const first = await changeFeed(feed(baseline), now)(undefined);
    expect(first.triggers).toEqual([]);
    const later = await changeFeed(
      feed({
        [`GET ${list}`]: { body: page([pull('2026-12-01T11:00:00+00:00')]) },
        [`GET ${statuses}`]: { body: page([{ key: 'p', state: 'SUCCESSFUL' }]) },
        [`GET ${activity}`]: {
          body: page([
            {
              pull_request: { id: 7 },
              comment: comment('/tolva retry', '2026-12-01T10:30:00.1+00:00'),
            },
            { pull_request: { id: 7 }, approval: { date: '2026-12-01T10:31:00+00:00' } },
            { pull_request: { id: 7 }, comment: comment('old', '2026-12-01T09:00:00+00:00') },
          ]),
        },
        [`GET ${issues}`]: { body: page([{ id: 3 }]) },
        [`GET ${api}/issues/3/comments?pagelen=100`]: {
          body: page([
            comment('yes', '2026-12-01T10:40:00+00:00'),
            comment('', '2026-12-01T10:41:00+00:00'),
          ]),
        },
        [`GET ${branch}`]: { body: { target: { hash: 'c'.repeat(40) } } },
      }),
      now,
    )(first.cursor);
    expect(later.triggers).toEqual([
      { kind: 'pull-updated', number: 7, head: false },
      { kind: 'checks-completed', number: 7 },
      { kind: 'comment', number: 7, body: '/tolva retry', at: '2026-12-01T10:30:00.100Z' },
      { kind: 'comment', number: 3, body: 'yes', at: '2026-12-01T10:40:00.000Z' },
      { kind: 'base-moved', sha: 'c'.repeat(40) },
    ]);
  });

  it('sends the ETags back and reports nothing for unchanged reads or without an issue tracker', async () => {
    const first = await changeFeed(feed(baseline), now)(undefined);
    const unchanged = Object.fromEntries(
      Object.keys(baseline)
        .filter((key) => key !== `GET ${issues}`)
        .map((key) => [key, { status: 304 }]),
    ) as Record<string, Recorded>;
    const fetch = recordedFetch(unchanged);
    const later = await changeFeed(conditional({ repo, token: 't', fetch }), now)(first.cursor);
    expect(later.triggers).toEqual([]);
    const sent = fetch.mock.calls.map(
      ([, init]) => (init.headers as Record<string, string>)['if-none-match'],
    );
    expect(sent).toEqual(['"l1"', '"s1"', '"a1"', undefined, '"b1"']);
  });
});
