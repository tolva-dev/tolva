import { describe, expect, it } from 'vitest';
import { api, head, mergeRequest, recordedFetch, repo, type Recorded } from './api.fixtures.ts';
import { changesSince } from './changes.ts';
import { conditional } from './conditional.ts';

const list = `${api}/merge_requests?state=opened&order_by=updated_at&sort=desc&per_page=100`;
const statuses = `${api}/repository/commits/${head}/statuses?per_page=100`;
const branch = `${api}/repository/branches/main`;
const events = (after: string) =>
  `${api}/events?action=commented&after=${after}&sort=asc&per_page=100`;
const now = () => new Date('2026-12-01T10:00:00.000Z');

function feed(responses: Record<string, Recorded>) {
  return conditional({ repo, token: 't', fetch: recordedFetch(responses) });
}

describe('changesSince', () => {
  const baseline: Record<string, Recorded> = {
    [`GET ${list}`]: { body: [mergeRequest], headers: { etag: 'W/"l1"' } },
    [`GET ${statuses}`]: {
      body: [{ name: 'test', status: 'running' }],
      headers: { etag: 'W/"s1"' },
    },
    [`GET ${events('2026-11-30')}`]: { body: [] },
    [`GET ${api}`]: { body: { default_branch: 'main' } },
    [`GET ${branch}`]: { body: { commit: { id: 'b'.repeat(40) } }, headers: { etag: 'W/"b1"' } },
  };

  it('takes a baseline without triggers, then names what changed', async () => {
    const first = await changesSince(feed(baseline), undefined, now);
    expect(first.triggers).toEqual([]);
    const later = await changesSince(
      feed({
        [`GET ${list}`]: { body: [{ ...mergeRequest, updated_at: '2026-12-01T11:00:00.000Z' }] },
        [`GET ${statuses}`]: { body: [{ name: 'test', status: 'success' }] },
        [`GET ${events('2026-11-30')}`]: {
          body: [
            { created_at: '2026-12-01T09:00:00.000Z', note: { body: 'old', noteable_iid: 7 } },
            {
              created_at: '2026-12-01T10:30:00.000Z',
              note: { body: '/tolva retry', noteable_iid: 7 },
            },
          ],
        },
        [`GET ${branch}`]: { body: { commit: { id: 'c'.repeat(40) } } },
      }),
      first.cursor,
      now,
    );
    expect(later.triggers).toEqual([
      { kind: 'pull-updated', number: 7, head: false },
      { kind: 'checks-completed', number: 7 },
      { kind: 'comment', number: 7, body: '/tolva retry', at: '2026-12-01T10:30:00.000Z' },
      { kind: 'base-moved', sha: 'c'.repeat(40) },
    ]);
  });

  it('sends the ETags back and reports nothing for unchanged reads', async () => {
    const first = await changesSince(feed(baseline), undefined, now);
    const unchanged = Object.fromEntries(
      Object.keys(baseline).map((key) => [key, { status: 304 }]),
    ) as Record<string, Recorded>;
    const fetch = recordedFetch(unchanged);
    const later = await changesSince(conditional({ repo, token: 't', fetch }), first.cursor, now);
    expect(later.triggers).toEqual([]);
    const sent = fetch.mock.calls.map(
      ([, init]) => (init.headers as Record<string, string>)['if-none-match'],
    );
    expect(sent).toEqual(['W/"l1"', 'W/"s1"', undefined, 'W/"b1"']);
  });
});
