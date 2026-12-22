import { describe, expect, it, vi } from 'vitest';
import { cachingFetch, type EtagStore } from './etags.ts';
import type { Fetch } from './http.ts';

const json = (body: unknown, etag?: string) =>
  Response.json(body, { headers: { ...(etag && { etag }) } });

/** A forge that answers 304 to the ETag it last gave, and the body otherwise. */
function forge(body: unknown, etag = '"v1"') {
  return vi.fn<Fetch>(async (_url, init) =>
    new Headers(init.headers).get('if-none-match') === etag
      ? new Response(null, { status: 304 })
      : json(body, etag),
  );
}

describe('cachingFetch', () => {
  it('asks a read it answered before conditionally and serves the 304 from the kept body', async () => {
    const raw = forge([1, 2]);
    const fetch = cachingFetch(raw, new Map(), 'cred');
    const read = (accept: string) => fetch('u', { method: 'GET', headers: { accept } });
    expect(await (await read('a')).json()).toEqual([1, 2]);
    expect(await (await read('b')).json()).toEqual([1, 2]);
    const served = await read('a');
    expect([served.status, await served.json()]).toEqual([200, [1, 2]]);
    expect(
      raw.mock.calls.map(([, init]) => new Headers(init.headers).get('if-none-match')),
    ).toEqual([null, null, '"v1"']);
  });

  it('keeps answers per credential', async () => {
    const raw = forge({ a: 1 });
    const store: EtagStore = new Map();
    await cachingFetch(raw, store, 'one')('u', {});
    await cachingFetch(raw, store, 'two')('u', {});
    expect(
      raw.mock.calls.map(([, init]) => new Headers(init.headers).has('if-none-match')),
    ).toEqual([false, false]);
  });

  it.each([
    ['a write', { method: 'POST' }, json({}, '"e"')],
    ['a read with its own ETag', { headers: { 'if-none-match': '"x"' } }, json({}, '"e"')],
    ['an answer without an ETag', {}, json({})],
    ['a non-JSON answer', {}, new Response('bytes', { headers: { etag: '"e"' } })],
    ['a failure', {}, new Response('no', { status: 500, headers: { etag: '"e"' } })],
  ])('passes %s through without keeping it', async (_name, init: RequestInit, response) => {
    const store: EtagStore = new Map();
    await cachingFetch(async () => response, store, 'cred')('u', init);
    expect(store.size).toBe(0);
  });

  it('serves a fresh body when the forge answers with a new one', async () => {
    const store: EtagStore = new Map();
    await cachingFetch(forge([1], '"v1"'), store, 'cred')('u', {});
    const changed = await cachingFetch(forge([2], '"v2"'), store, 'cred')('u', {});
    expect(await changed.json()).toEqual([2]);
    expect([...store.values()].map((read) => read.etag)).toEqual(['"v2"']);
  });
});
