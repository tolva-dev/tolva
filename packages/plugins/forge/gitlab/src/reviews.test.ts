import { describe, expect, it, vi } from 'vitest';
import type { Fetch } from './client.ts';
import { api, head, mergeRequest, recordedFetch, repo } from './api.fixtures.ts';
import { gitlabForge } from './gitlab.ts';

describe('reviews', () => {
  it('places line comments on the latest diff and lists the rest in the body', async () => {
    const recorded = recordedFetch({
      [`GET ${api}/merge_requests/7`]: { body: mergeRequest },
      [`POST ${api}/merge_requests/7/discussions`]: { status: 201, body: { id: 'd1' } },
      [`POST ${api}/merge_requests/7/notes`]: { status: 201, body: { id: 21 } },
    });
    const fetch = rejectLine(recorded, 900);
    const outside = { path: 'b.ts', line: 900, body: 'far away' };
    const forge = gitlabForge({ repo, token: 't', fetch });
    const url = await forge.createReview(7, {
      commitId: head,
      body: 'Looks fine',
      comments: [{ path: 'a.ts', line: 3, body: 'nit' }, outside],
    });
    expect(url).toBe('https://gitlab.com/group/sub/proj/-/merge_requests/7#note_21');
    const bodies = fetch.mock.calls.map(([, init]) => init.body && JSON.parse(String(init.body)));
    expect(bodies).toContainEqual({
      body: 'nit',
      position: { position_type: 'text', ...mergeRequest.diff_refs, new_path: 'a.ts', new_line: 3 },
    });
    expect(bodies.at(-1)).toEqual({ body: 'Looks fine\n- `b.ts:900`: far away' });
  });

  it('reads diff notes with their resolution, and approvals', async () => {
    const position = { new_path: 'a.ts', new_line: 3, head_sha: head };
    const fetch = recordedFetch({
      [`GET ${api}/merge_requests/7/discussions?per_page=100`]: {
        body: [
          {
            notes: [
              {
                type: 'DiffNote',
                body: 'nit',
                author: { username: 'bob' },
                resolved: true,
                position,
              },
            ],
          },
          { notes: [{ type: null, body: 'general', author: { username: 'bob' } }] },
        ],
      },
      [`GET ${api}/merge_requests/7/approvals`]: {
        body: { approved_by: [{ user: { username: 'carol' } }] },
      },
    });
    const forge = gitlabForge({ repo, token: 't', fetch });
    expect(await forge.reviewComments(7)).toEqual([
      { author: 'bob', path: 'a.ts', line: 3, commitId: head, body: 'nit', resolved: true },
    ]);
    expect(await forge.submittedReviews(7)).toEqual([
      { author: 'carol', state: 'approved', commitId: '', body: '' },
    ]);
  });
});

/** Answers a line comment on the line as GitLab does for a line outside the diff. */
function rejectLine(recorded: Fetch, line: number) {
  return vi.fn<Fetch>(async (url, init) => {
    const body = init.body
      ? (JSON.parse(String(init.body)) as { position?: { new_line: number } })
      : {};
    if (body.position?.new_line !== line) return recorded(url, init);
    return new Response(
      '{"message":"400 Bad request - Note {:line_code=>[\\"can\'t be blank\\"]}"}',
      { status: 400 },
    );
  });
}
