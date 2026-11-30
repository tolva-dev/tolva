import { describe, expect, it, vi } from 'vitest';
import { httpFetcher } from './fetch.ts';

const respond = (body: string, init: ResponseInit = {}) =>
  vi.fn(async () => new Response(body, init)) as unknown as typeof fetch;

describe('httpFetcher', () => {
  it('returns the body and sends a user agent, a timeout, and the given headers', async () => {
    const request = respond('{"ok":true}');
    const body = await httpFetcher(request)('https://registry.test/a', { accept: 'x' });
    expect(new TextDecoder().decode(body)).toBe('{"ok":true}');
    const [, init] = vi.mocked(request).mock.calls[0] ?? [];
    expect(init?.headers).toMatchObject({
      accept: 'x',
      'user-agent': expect.stringContaining('tolva'),
    });
    expect(init?.signal).toBeInstanceOf(AbortSignal);
  });

  it.each([
    ['http://registry.test/a', respond('x'), 'not https'],
    ['https://registry.test/a', respond('x', { status: 404 }), '404'],
    [
      'https://registry.test/a',
      respond('x', { headers: { 'content-length': String(65 * 1024 * 1024) } }),
      'larger than',
    ],
  ])('rejects %s (case %#)', async (url, request, message) => {
    await expect(httpFetcher(request)(url)).rejects.toThrow(message);
  });
});
