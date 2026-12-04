import { vi } from 'vitest';
import type { Fetch } from './client.ts';

export const api = 'https://api.bitbucket.org/2.0/repositories/team/app';
export const repo = { owner: 'team', name: 'app' };
export const head = 'a1b2c3d4e5f60718293a4b5c6d7e8f9012345678';
export const base = 'c'.repeat(40);

/** One recorded answer: a JSON body, or a status with a text body, and its headers. */
export interface Recorded {
  status?: number;
  body?: unknown;
  headers?: Record<string, string>;
}

const notFound = '{"type":"error","error":{"message":"Not found"}}';

/** A fetch answering `METHOD url` from recorded Bitbucket responses; anything else is a 404. */
export function recordedFetch(responses: Record<string, Recorded>) {
  const answers = new Map(Object.entries(responses));
  return vi.fn<Fetch>(async (url, { method = 'GET' }) => {
    const answer = answers.get(`${method} ${url}`) ?? { status: 404, body: notFound };
    return replay(answer);
  });
}

function replay({ status = 200, body, headers = {} }: Recorded): Response {
  const empty = [204, 304].includes(status);
  const text = typeof body === 'string' ? body : JSON.stringify(body ?? null);
  return new Response(empty ? null : text, { status, headers });
}

/** One page of a Bitbucket list. */
export const page = <T>(values: T[], next?: string) => ({
  values,
  pagelen: 50,
  ...(next && { next }),
});

/** Full hashes of the abbreviated ones pull requests carry. */
export const commitLookups: Record<string, Recorded> = {
  [`GET ${api}/commit/${head.slice(0, 12)}?fields=hash`]: { body: { hash: head } },
  [`GET ${api}/commit/${base.slice(0, 12)}?fields=hash`]: { body: { hash: base } },
};

/** A pull request as Bitbucket Cloud answers it, trimmed to the fields tolva reads and a few more. */
export const pullRequest = {
  type: 'pullrequest',
  id: 7,
  title: 'Add parser',
  description: 'Closes #3\n\n[//]: # (tolva-labels: tolva:verified)',
  state: 'OPEN',
  draft: false,
  author: { type: 'user', display_name: 'Alice', nickname: 'alice', account_id: '5b1' },
  source: {
    branch: { name: 'tolva/parser' },
    commit: { type: 'commit', hash: head.slice(0, 12) },
    repository: { type: 'repository', full_name: 'team/app' },
  },
  destination: {
    branch: { name: 'main' },
    commit: { type: 'commit', hash: base.slice(0, 12) },
    repository: { type: 'repository', full_name: 'team/app' },
  },
  merge_commit: null,
  created_on: '2026-11-30T09:00:00.123456+00:00',
  updated_on: '2026-12-01T10:00:00.654321+00:00',
  links: { html: { href: 'https://bitbucket.org/team/app/pull-requests/7' } },
  participants: [],
};

/** An issue as Bitbucket Cloud's issue tracker answers it, trimmed. */
export const issue = {
  type: 'issue',
  id: 3,
  title: 'Parser idea',
  content: { raw: 'Parse things <!-- tolva:idea -->\n\n[//]: # (tolva-labels: tolva:idea)' },
  state: 'new',
  kind: 'proposal',
  links: { html: { href: 'https://bitbucket.org/team/app/issues/3' } },
};
