import { describe, expect, it, vi } from 'vitest';
import { conditionalReads, observingFetch, tokenOf, type Fetch } from './http.ts';

describe('tokenOf', () => {
  it('reads a fixed token or a fresh one', async () => {
    expect(await tokenOf('t')).toBe('t');
    expect(await tokenOf(async () => 'fresh')).toBe('fresh');
  });
});

describe('observingFetch', () => {
  it('hands every answer its headers and passes it on', async () => {
    const seen: string[] = [];
    const fetch = observingFetch(
      async () => new Response('ok', { headers: { 'x-limit': '5' } }),
      (headers) => seen.push(headers.get('x-limit') ?? ''),
    );
    expect(await (await fetch('u', {})).text()).toBe('ok');
    expect(seen).toEqual(['5']);
  });
});

describe('conditionalReads', () => {
  const read = (fetch: Fetch) =>
    conditionalReads({
      fetch,
      forge: 'Forge',
      url: (path) => `https://x${path}`,
      headers: async () => ({ a: 'b' }),
    });

  it('sends the ETag and reads 304 as unchanged', async () => {
    const fetch = vi.fn<Fetch>(async () => new Response(null, { status: 304 }));
    expect(await read(fetch)('/p', '"e"')).toEqual({ changed: false });
    expect(fetch.mock.calls[0]?.[1].headers).toEqual({ a: 'b', 'if-none-match': '"e"' });
  });

  it('returns a changed body with its ETag, and names the forge on failure', async () => {
    const changed = vi.fn<Fetch>(async () => Response.json([1], { headers: { etag: '"f"' } }));
    expect(await read(changed)('/p', undefined)).toEqual({ changed: true, etag: '"f"', body: [1] });
    const failing = vi.fn<Fetch>(async () => new Response('no', { status: 500 }));
    await expect(read(failing)('/p', undefined)).rejects.toThrow('Forge GET /p failed: 500');
  });
});
