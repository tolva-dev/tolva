import type { Notification, NotificationItem } from '@tolva/plugin';
import { describe, expect, it, vi } from 'vitest';
import { slack } from './index.ts';
import { slackMessage } from './message.ts';

const item = (n: number, text = 'needs a person'): NotificationItem => ({
  key: `escalation/o/r/pull/${n}/h`,
  reason: 'escalation',
  repo: 'o/r',
  subject: `pull/${n}`,
  text,
  at: '2026-11-30T09:00:00.000Z',
});

const digest = (items: NotificationItem[]): Notification => ({
  title: 'tolva: things need you',
  digest: true,
  items,
});

describe('slack notifier', () => {
  it('posts the formatted message to the incoming webhook', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async () => new Response('ok'));
    const config = { url: 'https://hooks.slack.example/services/T/B/x' };
    await slack.send(digest([item(1)]), { config, fetch });
    const [url, init] = fetch.mock.calls[0] ?? [];
    expect(url).toBe(config.url);
    expect(JSON.parse(String(init?.body))).toEqual(slackMessage(digest([item(1)])));
  });

  it('fails with the status only, keeping the webhook URL out', async () => {
    const fetch = vi.fn(async () => new Response('no_service', { status: 404 }));
    const config = { url: 'https://hooks.slack.example/services/T/B/secret' };
    const error = await slack.send(digest([item(1)]), { config, fetch }).catch((e) => e);
    expect(String(error)).toBe('Error: slack answered 404');
  });

  it('lists each item with where to answer, escaping mrkdwn', () => {
    const decision = {
      ...item(2, 'Accept <all> & more?'),
      reason: 'decision' as const,
      where: 'pull/2',
    };
    const message = slackMessage(digest([decision]));
    expect(message.text).toBe('tolva: things need you');
    expect(message.blocks[1]?.text.text).toBe(
      '• *o/r* pull/2: Accept &lt;all&gt; &amp; more? (answer on pull/2)',
    );
  });

  it('counts the items past twenty', () => {
    const items = Array.from({ length: 23 }, (_, index) => item(index + 1));
    const lines = slackMessage(digest(items)).blocks[1]?.text.text.split('\n') ?? [];
    expect(lines).toHaveLength(21);
    expect(lines.at(-1)).toBe('…and 3 more');
  });
});
