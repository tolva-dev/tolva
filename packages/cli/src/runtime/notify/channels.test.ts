import type { Notifier } from '@tolva/core';
import { describe, expect, it } from 'vitest';
import { channelsOf } from './channels.ts';

const notifiers: Notifier[] = [
  { id: 'webhook', send: async () => {} },
  { id: 'slack', send: async () => {} },
];

describe('channelsOf', () => {
  it('binds each channel to its notifier and keeps the rest as its settings', () => {
    const channels = channelsOf(
      {
        channels: [
          { notifier: 'webhook', url: 'https://hooks.example/a', secret: 's' },
          { notifier: 'slack', name: 'team', url: 'https://hooks.slack.example/x' },
        ],
      },
      notifiers,
    );
    expect(channels.map((c) => [c.name, c.notifier.id, c.config])).toEqual([
      ['webhook', 'webhook', { url: 'https://hooks.example/a', secret: 's' }],
      ['team', 'slack', { url: 'https://hooks.slack.example/x' }],
    ]);
  });

  it('has none without a notifications section', () => {
    expect(channelsOf(undefined, notifiers)).toEqual([]);
  });

  it('refuses an unknown notifier and two channels with one name', () => {
    expect(() => channelsOf({ channels: [{ notifier: 'email' }] }, notifiers)).toThrow(
      'no notifier email; use webhook, slack',
    );
    const twice = { channels: [{ notifier: 'webhook' }, { notifier: 'webhook' }] };
    expect(() => channelsOf(twice, notifiers)).toThrow(
      'two notification channels are named webhook',
    );
  });
});
