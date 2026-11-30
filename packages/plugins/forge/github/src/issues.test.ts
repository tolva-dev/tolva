import { describe, expect, it, vi } from 'vitest';
import { githubForge, type Fetch } from './github.ts';

describe('githubForge issues', () => {
  it('creates an issue with its labels', async () => {
    const fetch = stub([issue(7)]);
    const created = await forgeWith(fetch).createIssue({ title: 't', body: 'b', labels: ['x'] });
    expect(created).toEqual(expected(7));
    expect(call(fetch)).toEqual(['POST', '/issues', { title: 't', body: 'b', labels: ['x'] }]);
  });

  it('updates the fields it is given, including the state', async () => {
    const fetch = stub([issue(7, { state: 'closed' })]);
    const updated = await forgeWith(fetch).updateIssue(7, { state: 'closed' });
    expect(updated.state).toBe('closed');
    expect(call(fetch)).toEqual(['PATCH', '/issues/7', { state: 'closed' }]);
  });

  it('reads an issue or a pull request by number and says which it is', async () => {
    const fetch = stub([issue(7), issue(8, { pull_request: {} })]);
    const forge = forgeWith(fetch);
    expect(await forge.issue(7)).toEqual({ ...expected(7), pull: false });
    expect((await forge.issue(8)).pull).toBe(true);
    expect(call(fetch)).toEqual(['GET', '/issues/7', undefined]);
  });

  it('lists open issues by label without pull requests', async () => {
    const fetch = stub([[issue(1), issue(2, { pull_request: {} }), issue(3, { body: null })]]);
    const open = await forgeWith(fetch).openIssues('tolva:report');
    expect(open.map((found) => found.number)).toEqual([1, 3]);
    expect(open[1]?.body).toBe('');
    expect(call(fetch)[1]).toBe('/issues?state=open&labels=tolva%3Areport&per_page=100');
  });

  it('lists issues by label in any state', async () => {
    const fetch = stub([[issue(1), issue(2, { state: 'closed' })]]);
    const all = await forgeWith(fetch).labeledIssues('tolva:decision');
    expect(all.map((found) => found.state)).toEqual(['open', 'closed']);
    expect(call(fetch)[1]).toBe('/issues?state=all&labels=tolva%3Adecision&per_page=100');
  });

  it('finds the issue whose body holds the marker, preferring an open one', async () => {
    const marker = '<!-- tolva:fingerprint abc -->';
    const fetch = stub([
      [
        issue(1, { body: 'other' }),
        issue(2, { body: marker, state: 'closed' }),
        issue(3, { body: `text\n${marker}` }),
      ],
    ]);
    expect((await forgeWith(fetch).findIssue(marker, 'tolva:report'))?.number).toBe(3);
    expect(call(fetch)[1]).toBe('/issues?state=all&labels=tolva%3Areport&per_page=100');
  });

  it('finds nothing when no body holds the marker', async () => {
    const fetch = stub([[issue(1)]]);
    expect(await forgeWith(fetch).findIssue('<!-- tolva:fingerprint x -->', 'l')).toBeUndefined();
  });

  it('removes a label and tolerates one that is already gone', async () => {
    const fetch = stub([[], [{ message: 'Label does not exist' }, 404]]);
    const forge = forgeWith(fetch);
    await forge.removeLabel(7, 'tolva:hold');
    await forge.removeLabel(7, 'tolva:hold');
    expect(call(fetch)).toEqual(['DELETE', '/issues/7/labels/tolva%3Ahold', undefined]);
  });

  it('reports other failures when removing a label', async () => {
    const fetch = stub([[{ message: 'Forbidden' }, 403]]);
    await expect(forgeWith(fetch).removeLabel(7, 'x')).rejects.toThrow('403');
  });
});

type Reply = unknown | [unknown, number];

const repo = { owner: 'o', name: 'r' };
const forgeWith = (fetch: Fetch) => githubForge({ repo, token: 't', fetch });

function stub(replies: Reply[]) {
  const queue = [...replies];
  return vi.fn<Fetch>(async () => {
    const reply = queue.shift();
    const [body, status] = isStatusReply(reply) ? reply : [reply, 200];
    return new Response(JSON.stringify(body), { status });
  });
}

function isStatusReply(reply: Reply): reply is [unknown, number] {
  return Array.isArray(reply) && reply.length === 2 && typeof reply[1] === 'number';
}

function call(fetch: ReturnType<typeof stub>): [string, string, unknown] {
  const [url, init] = fetch.mock.calls[0] ?? ['', {}];
  const body = typeof init.body === 'string' ? JSON.parse(init.body) : undefined;
  return [init.method ?? '', url.replace('https://api.github.com/repos/o/r', ''), body];
}

function issue(number: number, overrides: Record<string, unknown> = {}) {
  return {
    number,
    html_url: `https://github.com/o/r/issues/${number}`,
    title: `Issue ${number}`,
    body: 'body',
    labels: [{ name: 'tolva:report' }],
    state: 'open',
    ...overrides,
  };
}

function expected(number: number) {
  return {
    number,
    url: `https://github.com/o/r/issues/${number}`,
    title: `Issue ${number}`,
    body: 'body',
    labels: ['tolva:report'],
    state: 'open',
  };
}
