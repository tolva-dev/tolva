import { createHmac } from 'node:crypto';
import type { Notification } from '@tolva/plugin';
import { describe, expect, it, vi } from 'vitest';
import { signatureOf, webhook, webhookSchema } from './index.ts';

const notification: Notification = {
  title: 'o/r pull/7 needs a decision',
  digest: false,
  items: [
    {
      key: 'decision/9f2c/abc',
      reason: 'decision',
      repo: 'o/r',
      subject: 'pull/7',
      text: 'Accept 2,428 changed lines over 1,000?',
      where: 'pull/7',
      at: '2026-11-30T09:00:00.000Z',
    },
  ],
};

const fakeFetch = (status = 200) =>
  vi.fn<typeof globalThis.fetch>(async () => new Response(null, { status }));

describe('webhook notifier', () => {
  it('posts the notification as JSON with its schema', async () => {
    const fetch = fakeFetch();
    await webhook.send(notification, { config: { url: 'https://hooks.example/t' }, fetch });
    const [url, init] = fetch.mock.calls[0] ?? [];
    expect(url).toBe('https://hooks.example/t');
    expect(init?.method).toBe('POST');
    expect(JSON.parse(String(init?.body))).toEqual({ schema: webhookSchema, ...notification });
    expect(init?.headers).not.toHaveProperty('x-tolva-signature');
  });

  it('signs the body with the secret', async () => {
    const fetch = fakeFetch();
    const config = { url: 'https://hooks.example/t', secret: 's3cret' };
    await webhook.send(notification, { config, fetch });
    const init = fetch.mock.calls[0]?.[1];
    const expected = createHmac('sha256', 's3cret').update(String(init?.body)).digest('hex');
    expect(init?.headers).toMatchObject({ 'x-tolva-signature': `sha256=${expected}` });
  });

  it('fails with the status only, never the URL or the secret', async () => {
    const config = { url: 'https://hooks.example/token-123', secret: 's3cret' };
    const sent = webhook.send(notification, { config, fetch: fakeFetch(500) });
    await expect(sent).rejects.toThrow('webhook answered 500');
    const failing = vi.fn(async () => {
      throw new TypeError('fetch failed: https://hooks.example/token-123');
    });
    const error = await webhook.send(notification, { config, fetch: failing }).catch((e) => e);
    expect(String(error)).not.toContain('token-123');
  });

  it('needs a url', async () => {
    const sent = webhook.send(notification, { config: {}, fetch: fakeFetch() });
    await expect(sent).rejects.toThrow('webhook channel needs url');
  });

  it.each([
    ['no secret', undefined, {}],
    ['an empty secret', '', {}],
  ])('adds no signature with %s', (_name, secret, expected) => {
    expect(signatureOf('{}', secret)).toEqual(expected);
  });
});
